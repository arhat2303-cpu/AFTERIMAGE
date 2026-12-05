import { useRef, useState } from 'react';
import { ArrowUp, Box, Hand, Zap } from 'lucide-react';
import type { GameEngineController } from '@/game/core/engineController';
import { useAppStore } from '@/state/useAppStore';

interface Props {
  controller: GameEngineController | null;
  touchInputActive?: boolean;
}

/**
 * Multi-touch virtual controls optimized for iPad and mobile Safari.
 * Supports simultaneous joystick movement, right-side camera drag, jump, sprint, interact, and grab.
 * Non-blocking for desktop mouse / external trackpad users on hybrid touch devices.
 */
export function TouchControls({ controller, touchInputActive = true }: Props) {
  const opacity = useAppStore((s) => s.settings.controlOpacity);
  const joyScale = useAppStore((s) => s.settings.joystickSize);

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprintOn, setSprintOn] = useState(false);

  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const baseSize = Math.round(118 * joyScale);
  const maxRadius = baseSize * 0.36;

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;
    setKnob({ x: kx, y: ky });
    if (controller) {
      controller.input.touchMoveX = kx / maxRadius;
      controller.input.touchMoveZ = -ky / maxRadius;
    }
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    if (controller) {
      controller.input.touchMoveX = 0;
      controller.input.touchMoveZ = 0;
    }
  };

  return (
    <div className="touch-layer" style={{ opacity }} data-testid="touch-controls">
      {/* Right-side invisible camera orbit drag surface (passes mouse clicks through on hybrid devices) */}
      <div
        className="touch-look-zone"
        style={{ pointerEvents: touchInputActive ? 'auto' : 'none' }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          if (lookPointerId.current !== null) return;
          e.preventDefault();
          lookPointerId.current = e.pointerId;
          lookLast.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== lookPointerId.current) return;
          e.preventDefault();
          const dx = e.clientX - lookLast.current.x;
          const dy = e.clientY - lookLast.current.y;
          lookLast.current = { x: e.clientX, y: e.clientY };
          // Sensitivity is applied once inside GameEngineController (prevents double scaling)
          controller?.input.addTouchLookDelta(dx, dy);
        }}
        onPointerUp={(e) => {
          if (e.pointerId === lookPointerId.current) lookPointerId.current = null;
        }}
        onPointerCancel={() => {
          lookPointerId.current = null;
        }}
      />

      {/* Left Virtual Movement Joystick */}
      <div
        className="touch-joystick-base"
        style={{ width: baseSize, height: baseSize }}
        onPointerDown={(e) => {
          e.preventDefault();
          joyPointerId.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          joyCenter.current = {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          };
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== joyPointerId.current) return;
          e.preventDefault();
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerId === joyPointerId.current) resetJoystick();
        }}
        onPointerCancel={resetJoystick}
      >
        <div
          className="touch-joystick-knob"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right Action Cluster */}
      <div className="touch-buttons-cluster">
        <button
          className={`touch-btn ${sprintOn ? 'active' : ''}`}
          onPointerDown={(e) => {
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
          className="touch-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            controller?.input.triggerTouchGrab();
          }}
        >
          <Box size={18} />
          GRAB
        </button>

        <button
          className="touch-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            controller?.input.triggerTouchInteract(true);
          }}
          onPointerUp={() => controller?.input.triggerTouchInteract(false)}
          onPointerCancel={() => controller?.input.triggerTouchInteract(false)}
        >
          <Hand size={18} />
          USE
        </button>

        <button
          className="touch-btn primary"
          onPointerDown={(e) => {
            e.stopPropagation();
            controller?.input.triggerTouchJump(true);
          }}
          onPointerUp={() => controller?.input.triggerTouchJump(false)}
          onPointerCancel={() => controller?.input.triggerTouchJump(false)}
        >
          <ArrowUp size={20} />
          JUMP
        </button>
      </div>
    </div>
  );
}
