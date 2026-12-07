import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowUp, Box, Crosshair, Hand, Zap } from 'lucide-react';
import type { ReplayCameraMode } from '@/game/camera/cameraController';
import type { GameEngineController } from '@/game/core/engineController';
import type { InputManager } from '@/game/input/inputManager';
import { useAppStore } from '@/state/useAppStore';

export interface JoystickVector {
  /** Normalized horizontal axis: -1 (left) to +1 (right) */
  x: number;
  /** Normalized forward axis: -1 (down/back) to +1 (up/forward) */
  z: number;
  /** Clamped visual knob X offset in CSS pixels */
  knobX: number;
  /** Clamped visual knob Y offset in CSS pixels */
  knobY: number;
}

/**
 * Pure 360-degree radial joystick normalization with gentle deadzone remapping.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.06
): JoystickVector {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || maxRadius <= 0) {
    return { x: 0, z: 0, knobX: 0, knobY: 0 };
  }
  const dist = Math.hypot(dx, dy);
  if (dist <= 1e-6) {
    return { x: 0, z: 0, knobX: 0, knobY: 0 };
  }
  const clamped = Math.min(dist, maxRadius);
  const ux = dx / dist;
  const uy = dy / dist;
  const knobX = ux * clamped;
  const knobY = uy * clamped;
  const rawMag = clamped / maxRadius;
  if (rawMag <= deadzone) {
    return { x: 0, z: 0, knobX, knobY };
  }
  const normMag = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
  return {
    x: ux * normMag,
    z: -uy * normMag,
    knobX,
    knobY,
  };
}

/**
 * Computes a responsive base diameter that respects user joystickSize while fitting
 * comfortably on compact phones (portrait and short landscape) and iPads.
 */
function useResponsiveJoystickSize(basePx: number, scale: number, compact = false): number {
  const compute = useCallback(() => {
    const raw = Math.round(basePx * scale);
    if (typeof window === 'undefined') return raw;
    const minDim = Math.min(window.innerWidth, window.innerHeight);
    const shortLandscape = window.innerHeight <= 440;
    const maxAllowed = compact
      ? Math.round(Math.min(116, Math.max(76, minDim * 0.25)))
      : shortLandscape
        ? Math.round(Math.min(106, Math.max(78, window.innerHeight * 0.27)))
        : Math.round(Math.min(160, Math.max(88, minDim * 0.32)));
    return Math.max(72, Math.min(raw, maxAllowed));
  }, [basePx, scale, compact]);

  const [size, setSize] = useState<number>(compute);

  useEffect(() => {
    const update = () => setSize(compute());
    update();
    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [compute]);

  return size;
}

export interface VirtualJoystickProps {
  /** Called with normalized camera-relative movement vector (x: right, z: forward). Guaranteed (0, 0) on release/cancel/unmount. */
  onChange: (x: number, z: number) => void;
  /** Optional base diameter before settings.joystickSize scaling (defaults to 118px). */
  basePx?: number;
  /** Tighter max clamping for docked overlays such as Replay Theatre or Level Creator. */
  compact?: boolean;
  /** Optional subtle caption beneath the center ticks (e.g. "MOVE" or "PAN"). */
  label?: string;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  testId?: string;
}

/**
 * Shared AFTERIMAGE 360° glassmorphic virtual movement joystick.
 * Reused across Campaign/Special modes, Replay Theatre, and 3D Level Creator.
 */
export function VirtualJoystick({
  onChange,
  basePx = 118,
  compact = false,
  label,
  className = '',
  style,
  ariaLabel = 'Virtual movement joystick',
  testId = 'virtual-joystick',
}: VirtualJoystickProps) {
  const joyScale = useAppStore((s) => s.settings.joystickSize);
  const baseSize = useResponsiveJoystickSize(basePx, joyScale, compact);
  const maxRadius = baseSize * 0.36;

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const reset = useCallback(() => {
    const wasActive = pointerIdRef.current !== null;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    setActive(false);
    if (wasActive) {
      onChangeRef.current(0, 0);
    }
  }, []);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const vec = computeJoystickVector(
        clientX - centerRef.current.x,
        clientY - centerRef.current.y,
        maxRadius
      );
      setKnob({ x: vec.knobX, y: vec.knobY });
      onChangeRef.current(vec.x, vec.z);
    },
    [maxRadius]
  );

  // Immediately stop movement if window loses focus, tab hides, orientation rotates, or component unmounts
  useEffect(() => {
    const handleStop = () => reset();
    const handleVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', handleStop);
    window.addEventListener('orientationchange', handleStop);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleStop);
      window.removeEventListener('orientationchange', handleStop);
      document.removeEventListener('visibilitychange', handleVisibility);
      pointerIdRef.current = null;
      onChangeRef.current(0, 0);
    };
  }, [reset]);

  return (
    <div
      className={`touch-joystick-base ${active ? 'is-active' : ''} ${className}`.trim()}
      style={{ width: baseSize, height: baseSize, ...style }}
      role="slider"
      aria-label={ariaLabel}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={0}
      data-testid={testId}
      data-active={active ? 'true' : 'false'}
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        e.preventDefault();
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        const rect = e.currentTarget.getBoundingClientRect();
        centerRef.current = {
          x: rect.left + rect.width * 0.5,
          y: rect.top + rect.height * 0.5,
        };
        setActive(true);
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore synthetic pointer events in headless tests
        }
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          }
        } catch {
          // ignore
        }
        reset();
      }}
      onPointerCancel={(e) => {
        if (e.pointerId === pointerIdRef.current) reset();
      }}
      onLostPointerCapture={(e) => {
        if (e.pointerId === pointerIdRef.current) reset();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="touch-joystick-ring" aria-hidden="true" />
      <span className="touch-joystick-tick tick-n" aria-hidden="true" />
      <span className="touch-joystick-tick tick-s" aria-hidden="true" />
      <span className="touch-joystick-tick tick-w" aria-hidden="true" />
      <span className="touch-joystick-tick tick-e" aria-hidden="true" />
      {label && !active && (
        <span className="touch-joystick-label" aria-hidden="true">
          {label}
        </span>
      )}
      <div
        className="touch-joystick-knob"
        data-testid={`${testId}-knob`}
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}

export interface TouchCameraPadProps {
  onLookDelta: (dx: number, dy: number) => void;
  onZoomDelta?: (deltaY: number) => void;
  /** When false (e.g. mouse user on hybrid laptop or drawer open), passes all pointer events through to canvas/UI. */
  enabled: boolean;
  className?: string;
  style?: CSSProperties;
  testId?: string;
}

/**
 * Shared multi-touch camera drag (1 finger) and pinch-to-zoom (2 fingers) pad.
 * Strictly ignores mouse pointers so hybrid laptop / iPad trackpad users are never blocked.
 */
export function TouchCameraPad({
  onLookDelta,
  onZoomDelta,
  enabled,
  className = '',
  style,
  testId = 'touch-look-zone',
}: TouchCameraPadProps) {
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const lookRef = useRef(onLookDelta);
  const zoomRef = useRef(onZoomDelta);
  lookRef.current = onLookDelta;
  zoomRef.current = onZoomDelta;

  const clearPointers = useCallback(() => {
    pointersRef.current.clear();
    lastPinchDistRef.current = null;
  }, []);

  useEffect(() => {
    if (!enabled) clearPointers();
  }, [enabled, clearPointers]);

  useEffect(() => {
    window.addEventListener('blur', clearPointers);
    window.addEventListener('orientationchange', clearPointers);
    return () => {
      window.removeEventListener('blur', clearPointers);
      window.removeEventListener('orientationchange', clearPointers);
      clearPointers();
    };
  }, [clearPointers]);

  const removePointer = (pointerId: number) => {
    const map = pointersRef.current;
    if (!map.has(pointerId)) return;
    map.delete(pointerId);
    if (map.size < 2) {
      lastPinchDistRef.current = null;
    } else {
      const vals = Array.from(map.values());
      lastPinchDistRef.current = Math.hypot(vals[1].x - vals[0].x, vals[1].y - vals[0].y);
    }
  };

  return (
    <div
      className={`touch-look-zone ${className}`.trim()}
      style={{ pointerEvents: enabled ? 'auto' : 'none', ...style }}
      data-testid={testId}
      aria-hidden="true"
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        e.preventDefault();
        const map = pointersRef.current;
        if (map.size >= 2 && !map.has(e.pointerId)) return;
        map.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore synthetic pointer events
        }
        if (map.size === 2) {
          const vals = Array.from(map.values());
          lastPinchDistRef.current = Math.hypot(vals[1].x - vals[0].x, vals[1].y - vals[0].y);
        } else {
          lastPinchDistRef.current = null;
        }
      }}
      onPointerMove={(e) => {
        const map = pointersRef.current;
        const prev = map.get(e.pointerId);
        if (!prev) return;
        e.preventDefault();
        const next = { x: e.clientX, y: e.clientY };

        if (map.size >= 2) {
          map.set(e.pointerId, next);
          const vals = Array.from(map.values());
          const dist = Math.hypot(vals[1].x - vals[0].x, vals[1].y - vals[0].y);
          if (lastPinchDistRef.current !== null && zoomRef.current) {
            const delta = lastPinchDistRef.current - dist;
            if (Math.abs(delta) > 0.25) {
              zoomRef.current(delta * 2.4);
            }
          }
          lastPinchDistRef.current = dist;
          return;
        }

        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        map.set(e.pointerId, next);
        if (dx !== 0 || dy !== 0) {
          // Sensitivity is applied once inside engine/screen camera loops (prevents double scaling)
          lookRef.current(dx, dy);
        }
      }}
      onPointerUp={(e) => removePointer(e.pointerId)}
      onPointerCancel={(e) => removePointer(e.pointerId)}
      onLostPointerCapture={(e) => removePointer(e.pointerId)}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}

interface GameplayTouchProps {
  controller: GameEngineController | null;
  touchInputActive?: boolean;
}

/**
 * Multi-touch virtual controls for all active gameplay modes
 * (Campaign, Sandbox, Daily Loop, Paradox Mode, Speedrun Mode, Infinite Factory, Custom Play).
 * Supports simultaneous joystick movement, right-side camera drag, pinch-to-zoom,
 * jump, sprint, interact, and grab. Non-blocking for desktop mouse / trackpad users.
 */
export function TouchControls({ controller, touchInputActive = true }: GameplayTouchProps) {
  const opacity = useAppStore((s) => s.settings.controlOpacity);
  const [sprintOn, setSprintOn] = useState(false);

  const handleMove = useCallback(
    (x: number, z: number) => {
      controller?.input.setTouchMove(x, z);
    },
    [controller]
  );

  const handleLook = useCallback(
    (dx: number, dy: number) => {
      controller?.input.addTouchLookDelta(dx, dy);
    },
    [controller]
  );

  const handleZoom = useCallback(
    (deltaY: number) => {
      controller?.input.addTouchZoomDelta(deltaY);
    },
    [controller]
  );

  useEffect(() => {
    return () => {
      if (!controller) return;
      controller.input.setTouchMove(0, 0);
      controller.input.touchJumpHeld = false;
      controller.input.touchInteractHeld = false;
    };
  }, [controller]);

  return (
    <div className="touch-layer" style={{ opacity }} data-testid="touch-controls">
      {/* Right-side invisible camera orbit drag + pinch-to-zoom surface */}
      <TouchCameraPad
        enabled={touchInputActive}
        onLookDelta={handleLook}
        onZoomDelta={handleZoom}
      />

      {/* Left Virtual Movement Joystick */}
      <VirtualJoystick
        onChange={handleMove}
        ariaLabel="Move character"
        testId="virtual-joystick"
      />

      {/* Right Action Cluster */}
      <div className="touch-buttons-cluster">
        <button
          type="button"
          className={`touch-btn ${sprintOn ? 'active' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const next = !sprintOn;
            setSprintOn(next);
            if (controller) controller.input.touchSprint = next;
          }}
        >
          <Zap size={18} />
          SPRINT
        </button>

        <button
          type="button"
          className="touch-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            controller?.input.triggerTouchGrab();
          }}
        >
          <Box size={18} />
          GRAB
        </button>

        <button
          type="button"
          className="touch-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            controller?.input.triggerTouchInteract(true);
          }}
          onPointerUp={() => controller?.input.triggerTouchInteract(false)}
          onPointerCancel={() => controller?.input.triggerTouchInteract(false)}
          onLostPointerCapture={() => controller?.input.triggerTouchInteract(false)}
        >
          <Hand size={18} />
          USE
        </button>

        <button
          type="button"
          className="touch-btn primary"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            controller?.input.triggerTouchJump(true);
          }}
          onPointerUp={() => controller?.input.triggerTouchJump(false)}
          onPointerCancel={() => controller?.input.triggerTouchJump(false)}
          onLostPointerCapture={() => controller?.input.triggerTouchJump(false)}
        >
          <ArrowUp size={20} />
          JUMP
        </button>
      </div>
    </div>
  );
}

export interface ReplayTouchControlsProps {
  input: InputManager | null;
  camMode: ReplayCameraMode;
  /** Enables touch camera drag/pinch pad on touch devices while leaving mouse/trackpad clicks free on hybrid devices. */
  touchInputActive?: boolean;
  /** Disables the camera look pad while overlays (such as the Saved Replays drawer) are open. */
  lookPadDisabled?: boolean;
  /** Measured height in px of the bottom transport bar so controls never overlap playback or timeline scrubbing. */
  bottomClearancePx?: number;
  /** Measured height in px of the top bar so the right look pad never blocks top camera buttons. */
  topClearancePx?: number;
  /** Shows subtle Re-center pill when the spectator camera has panned away from focus in orbit/iso/3rd-person modes. */
  hasOffset?: boolean;
  onRecenter?: () => void;
}

/**
 * Multi-touch spectator controls for Replay Theatre.
 * Directly reuses VirtualJoystick and TouchCameraPad so movement, rotation, and pinch-to-zoom
 * match the campaign aesthetic and work simultaneously without ever touching recorded timelines.
 */
export function ReplayTouchControls({
  input,
  camMode,
  touchInputActive = true,
  lookPadDisabled = false,
  bottomClearancePx = 112,
  topClearancePx = 74,
  hasOffset = false,
  onRecenter,
}: ReplayTouchControlsProps) {
  const opacity = useAppStore((s) => s.settings.controlOpacity);
  const [elevateDir, setElevateDir] = useState<-1 | 0 | 1>(0);
  const elevPointerRef = useRef<number | null>(null);

  const handleMove = useCallback(
    (x: number, z: number) => {
      input?.setTouchMove(x, z);
    },
    [input]
  );

  const handleLook = useCallback(
    (dx: number, dy: number) => {
      input?.addTouchLookDelta(dx, dy);
    },
    [input]
  );

  const handleZoom = useCallback(
    (deltaY: number) => {
      input?.addTouchZoomDelta(deltaY);
    },
    [input]
  );

  const stopElevate = useCallback(() => {
    elevPointerRef.current = null;
    setElevateDir(0);
    input?.setTouchFreeUp(0);
  }, [input]);

  // Clear altitude flight whenever leaving Free Cam or unmounting
  useEffect(() => {
    if (camMode !== 'free') {
      stopElevate();
    }
  }, [camMode, stopElevate]);

  useEffect(() => {
    window.addEventListener('blur', stopElevate);
    return () => {
      window.removeEventListener('blur', stopElevate);
      input?.setTouchMove(0, 0);
      input?.setTouchFreeUp(0);
    };
  }, [input, stopElevate]);

  const safeBottom = `calc(max(12px, env(safe-area-inset-bottom)) + ${Math.max(52, Math.round(bottomClearancePx))}px + 12px)`;
  const safeTop = `calc(max(10px, env(safe-area-inset-top)) + ${Math.max(40, Math.round(topClearancePx))}px + 6px)`;

  const startElevate = (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    elevPointerRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    setElevateDir(dir);
    input?.setTouchFreeUp(dir);
  };

  const endElevate = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId === elevPointerRef.current) {
      e.stopPropagation();
      stopElevate();
    }
  };

  return (
    <div
      className="touch-layer replay-touch-layer"
      style={{ opacity }}
      data-testid="replay-touch-controls"
    >
      {/* Right-side spectator camera drag (1 finger) & pinch-to-zoom (2 fingers), strictly between top & bottom bars */}
      <TouchCameraPad
        enabled={touchInputActive && !lookPadDisabled}
        onLookDelta={handleLook}
        onZoomDelta={handleZoom}
        testId="replay-touch-look-zone"
        style={{
          top: safeTop,
          bottom: safeBottom,
          width: '58%',
        }}
      />

      {/* Bottom-left shared Virtual Movement Joystick positioned strictly above transport bar */}
      <VirtualJoystick
        onChange={handleMove}
        basePx={108}
        compact
        label={camMode === 'free' ? 'FLY' : 'MOVE'}
        ariaLabel="Move replay spectator camera"
        testId="replay-joystick"
        style={{
          left: 'max(16px, calc(env(safe-area-inset-left) + 12px))',
          bottom: safeBottom,
        }}
      />

      {/* Compact right-side vertical altitude buttons in Free Cam, or subtle Re-center when panned */}
      {(camMode === 'free' || (hasOffset && onRecenter)) && (
        <div
          className="replay-touch-actions"
          style={{
            right: 'max(16px, calc(env(safe-area-inset-right) + 12px))',
            bottom: safeBottom,
          }}
        >
          {camMode === 'free' && (
            <>
              <button
                type="button"
                className={`touch-btn touch-btn-compact ${elevateDir === 1 ? 'active' : ''}`}
                aria-label="Ascend free camera"
                data-testid="replay-btn-up"
                onPointerDown={startElevate(1)}
                onPointerUp={endElevate}
                onPointerCancel={stopElevate}
                onLostPointerCapture={stopElevate}
              >
                <ArrowUp size={17} />
                UP
              </button>
              <button
                type="button"
                className={`touch-btn touch-btn-compact ${elevateDir === -1 ? 'active' : ''}`}
                aria-label="Descend free camera"
                data-testid="replay-btn-down"
                onPointerDown={startElevate(-1)}
                onPointerUp={endElevate}
                onPointerCancel={stopElevate}
                onLostPointerCapture={stopElevate}
              >
                <ArrowDown size={17} />
                DOWN
              </button>
            </>
          )}
          {camMode !== 'free' && hasOffset && onRecenter && (
            <button
              type="button"
              className="touch-btn touch-btn-compact"
              aria-label="Re-center replay camera"
              data-testid="replay-btn-recenter"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onRecenter();
              }}
            >
              <Crosshair size={16} />
              CENTER
            </button>
          )}
        </div>
      )}
    </div>
  );
}
