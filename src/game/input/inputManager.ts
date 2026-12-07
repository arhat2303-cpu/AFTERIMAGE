import type {
  ActiveInputMode,
  CameraControlStatus,
  InputState,
  KeyBindings,
  MouseDragMode,
  PointerLockMode,
} from '@/game/core/types';
import { DEFAULT_KEY_BINDINGS } from '@/storage/saveSystem';
import { clamp } from '@/utils/math';

export interface InputHotkeys {
  onTimelineToggle?: () => void;
  onFinishReset?: () => void;
  onDiscardRetry?: () => void;
  onObjectivesToggle?: () => void;
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
  onCycleCameraDistance?: () => void;
  onCameraReset?: () => void;
  onPointerLockLost?: () => void;
  onControlStateChange?: (status: CameraControlStatus, inputMode: ActiveInputMode) => void;
}

export interface PointerConfig {
  pointerLockMode: PointerLockMode;
  mouseDragMode: MouseDragMode;
  captureAllowed: boolean;
  /** Allows mouse drag orbiting (without pointer lock) while e.g. Timeline Editor is open */
  allowDragWhenUncapturable?: boolean;
}

export interface ConsumedLookDeltas {
  mouseDx: number;
  mouseDy: number;
  touchDx: number;
  touchDy: number;
  padDx: number;
  padDy: number;
  /** Combined deltas preserved for lightweight consumers such as Replay Theatre */
  dx: number;
  dy: number;
  wheel: number;
}

// Guard against Chromium first-frame pointer-lock movement spikes
const MAX_MOUSE_EVENT_DELTA = 240;
// Chrome enforces a ~1.25s cooldown after Escape exits pointer lock
const ESC_LOCK_COOLDOWN_MS = 1400;

/**
 * Radial/axis deadzone normalization for analog gamepad sticks.
 */
export function applyStickDeadzone(value: number, deadzone = 0.16): number {
  if (Math.abs(value) <= deadzone) return 0;
  const sign = value < 0 ? -1 : 1;
  return sign * ((Math.abs(value) - deadzone) / (1 - deadzone));
}

export function detectInitialInputMode(): ActiveInputMode {
  if (typeof window === 'undefined') return 'mouse';
  const coarsePrimary = window.matchMedia?.('(pointer: coarse)').matches === true;
  const fineAvailable = window.matchMedia?.('(any-pointer: fine)').matches === true;
  const hasTouchCap =
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0);
  if (coarsePrimary && !fineAvailable) return 'touch';
  if (coarsePrimary && hasTouchCap) return 'touch';
  return 'mouse';
}

/**
 * Unified desktop (WASD/Arrows + Pointer Lock + Mouse Drag fallback + Wheel + MMB + V),
 * native Gamepad API (standard mapping + haptic rumble),
 * and multi-touch (virtual joystick + right camera drag + action buttons) input manager.
 *
 * All listeners are strictly detached in `detach()` so repeated level resets never duplicate handlers.
 */
export class InputManager {
  private keysHeld = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private grabQueued = false;

  // Gamepad polling state (edge detection for standard mapping buttons)
  private padMoveX = 0;
  private padMoveZ = 0;
  private padSprint = false;
  private padJumpHeld = false;
  private padInteractHeld = false;
  private prevPadButtons: boolean[] = [];

  // Virtual touch controls state
  public touchMoveX = 0;
  public touchMoveZ = 0;
  public touchFreeUp = 0;
  public touchSprint = false;
  public touchJumpHeld = false;
  public touchInteractHeld = false;

  // Pending camera deltas separated by input source (consumed once per render frame)
  private mouseDx = 0;
  private mouseDy = 0;
  private touchDx = 0;
  private touchDy = 0;
  private padDx = 0;
  private padDy = 0;
  private wheelDy = 0;

  private bindings: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  private hotkeys: InputHotkeys = {};
  private element: HTMLElement | null = null;
  private attached = false;

  // Pointer lock & mouse-drag fallback state
  private pointerLockMode: PointerLockMode = 'auto';
  private mouseDragMode: MouseDragMode = 'both';
  private captureAllowed = true;
  private allowDragWhenUncapturable = false;
  private pointerLockBlocked = false;
  private wasPointerLocked = false;
  private programmaticUnlock = false;
  private lastUnlockTime = 0;
  private lastUnexpectedUnlockTime = 0;
  private lastLockAttemptTime = 0;

  private dragging = false;
  private dragButton = -1;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private canvasTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private pinchTouchIds: [number, number] | null = null;
  private lastPinchDist = 0;
  private ignoreHotkeys = false;

  // Dynamic input method detection (never permanently disables touch or mouse)
  private activeInputMode: ActiveInputMode = detectInitialInputMode();
  private lastEmittedStatus: CameraControlStatus | null = null;
  private lastEmittedInputMode: ActiveInputMode | null = null;

  public attach(element: HTMLElement, hotkeys: InputHotkeys): void {
    this.detach();
    this.element = element;
    this.hotkeys = hotkeys;
    this.attached = true;
    this.wasPointerLocked = this.isPointerLocked();
    this.programmaticUnlock = false;

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('pointerdown', this.onGlobalPointerDown, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);

    element.addEventListener('mousedown', this.onMouseDown);
    element.addEventListener('auxclick', this.onAuxClick);
    element.addEventListener('wheel', this.onWheel, { passive: false });
    element.addEventListener('contextmenu', this.onContextMenu);
    element.addEventListener('touchstart', this.onCanvasTouchStart, { passive: false });
    element.addEventListener('touchmove', this.onCanvasTouchMove, { passive: false });
    element.addEventListener('touchend', this.onCanvasTouchEnd);
    element.addEventListener('touchcancel', this.onCanvasTouchEnd);

    this.updateCursor();
    this.emitControlState(true);
  }

  public detach(): void {
    if (!this.attached && !this.element) return;

    const lockedHere = this.isPointerLocked();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('pointerdown', this.onGlobalPointerDown);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);

    if (this.element) {
      this.element.removeEventListener('mousedown', this.onMouseDown);
      this.element.removeEventListener('auxclick', this.onAuxClick);
      this.element.removeEventListener('wheel', this.onWheel);
      this.element.removeEventListener('contextmenu', this.onContextMenu);
      this.element.removeEventListener('touchstart', this.onCanvasTouchStart);
      this.element.removeEventListener('touchmove', this.onCanvasTouchMove);
      this.element.removeEventListener('touchend', this.onCanvasTouchEnd);
      this.element.removeEventListener('touchcancel', this.onCanvasTouchEnd);
      this.element.style.cursor = '';
    }

    if (lockedHere) {
      this.programmaticUnlock = true;
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }

    this.element = null;
    this.attached = false;
    this.keysHeld.clear();
    this.dragging = false;
    this.dragButton = -1;
    this.canvasTouchId = null;
    this.pinchTouchIds = null;
    this.lastPinchDist = 0;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchFreeUp = 0;
    this.touchJumpHeld = false;
    this.touchInteractHeld = false;
    this.wasPointerLocked = false;
    this.programmaticUnlock = false;
    this.mouseDx = 0;
    this.mouseDy = 0;
    this.touchDx = 0;
    this.touchDy = 0;
    this.padDx = 0;
    this.padDy = 0;
    this.wheelDy = 0;
    this.lastEmittedStatus = null;
    this.lastEmittedInputMode = null;
  }

  public isAttached(): boolean {
    return this.attached;
  }

  public setBindings(bindings: KeyBindings): void {
    this.bindings = { ...DEFAULT_KEY_BINDINGS, ...bindings };
  }

  public setIgnoreHotkeys(flag: boolean): void {
    this.ignoreHotkeys = flag;
  }

  public configurePointer(config: Partial<PointerConfig>): void {
    const prevMode = this.pointerLockMode;
    if (config.pointerLockMode !== undefined) {
      this.pointerLockMode = config.pointerLockMode;
      // Allow re-trying pointer lock if the user explicitly switched mode back on
      if (prevMode === 'off' && config.pointerLockMode !== 'off') {
        this.pointerLockBlocked = false;
      }
    }
    if (config.mouseDragMode !== undefined) {
      this.mouseDragMode = config.mouseDragMode;
    }
    if (config.captureAllowed !== undefined) {
      this.captureAllowed = config.captureAllowed;
      if (!this.captureAllowed) {
        if (this.isPointerLocked()) {
          this.exitPointerLock();
        }
        if (!this.allowDragWhenUncapturable) {
          this.dragging = false;
          this.dragButton = -1;
        }
      }
    }
    if (config.allowDragWhenUncapturable !== undefined) {
      this.allowDragWhenUncapturable = config.allowDragWhenUncapturable;
      if (!this.captureAllowed && !this.allowDragWhenUncapturable) {
        this.dragging = false;
        this.dragButton = -1;
      }
    }
    if (this.pointerLockMode === 'off' && this.isPointerLocked()) {
      this.exitPointerLock();
    }
    this.updateCursor();
    this.emitControlState();
  }

  public supportsPointerLock(): boolean {
    return Boolean(this.element && typeof this.element.requestPointerLock === 'function');
  }

  public isPointerLockBlocked(): boolean {
    return this.pointerLockBlocked || !this.supportsPointerLock();
  }

  public getActiveInputMode(): ActiveInputMode {
    return this.activeInputMode;
  }

  public getCameraStatus(): CameraControlStatus {
    if (this.activeInputMode === 'touch') return 'touch';
    if (this.isPointerLocked()) return 'locked';
    if (this.pointerLockMode === 'off') return 'drag_only';
    if (this.pointerLockBlocked || !this.supportsPointerLock()) return 'drag_fallback';
    if (this.pointerLockMode === 'manual') return 'drag_manual';
    return 'click_to_lock';
  }

  /**
   * Requests Pointer Lock on the gameplay canvas safely.
   * Must be called inside a valid user gesture (click / Resume).
   * Handles both synchronous throws and async Promise rejections (Chromium 120+).
   */
  public requestPointerLock(force = false): boolean {
    if (!this.element) return false;
    if (!this.captureAllowed && !force) return false;
    if (this.pointerLockMode === 'off' && !force) return false;
    if (this.isPointerLocked()) return true;

    if (!this.supportsPointerLock()) {
      this.pointerLockBlocked = true;
      this.updateCursor();
      this.emitControlState();
      return false;
    }

    this.lastLockAttemptTime = performance.now();
    try {
      const maybePromise = this.element.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err ?? '');
          const withinEscCooldown = performance.now() - this.lastUnlockTime < ESC_LOCK_COOLDOWN_MS;
          const isCooldownError =
            /exited the lock before|too quickly|wrongDocument/i.test(msg) ||
            (withinEscCooldown && !/sandbox|not allowed|permission/i.test(msg));
          if (!isCooldownError) {
            this.pointerLockBlocked = true;
          }
          this.updateCursor();
          this.emitControlState();
        });
      }
      return true;
    } catch {
      this.pointerLockBlocked = true;
      this.updateCursor();
      this.emitControlState();
      return false;
    }
  }

  /**
   * Programmatically releases Pointer Lock without triggering an unexpected-loss pause.
   */
  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        this.programmaticUnlock = true;
        document.exitPointerLock?.();
      }
    } catch {
      this.programmaticUnlock = false;
    }
    this.dragging = false;
    this.dragButton = -1;
    this.updateCursor();
    this.emitControlState();
  }

  public isPointerLocked(): boolean {
    return Boolean(this.element && document.pointerLockElement === this.element);
  }

  public setActiveInputMode(mode: ActiveInputMode): void {
    if (this.activeInputMode === mode) return;
    this.activeInputMode = mode;
    this.updateCursor();
    this.emitControlState();
  }

  // Called by touch control buttons
  public triggerTouchJump(down: boolean): void {
    this.setActiveInputMode('touch');
    if (down && !this.touchJumpHeld) this.jumpQueued = true;
    this.touchJumpHeld = down;
  }

  public triggerTouchInteract(down: boolean): void {
    this.setActiveInputMode('touch');
    if (down && !this.touchInteractHeld) this.interactQueued = true;
    this.touchInteractHeld = down;
  }

  public triggerTouchGrab(): void {
    this.setActiveInputMode('touch');
    this.grabQueued = true;
  }

  public setTouchMove(x: number, z: number): void {
    let nx = Number.isFinite(x) ? clamp(x, -1, 1) : 0;
    let nz = Number.isFinite(z) ? clamp(z, -1, 1) : 0;
    const mag = Math.hypot(nx, nz);
    if (mag > 1) {
      nx /= mag;
      nz /= mag;
    }
    this.touchMoveX = nx;
    this.touchMoveZ = nz;
  }

  public setTouchFreeUp(up: number): void {
    this.touchFreeUp = Number.isFinite(up) ? clamp(up, -1, 1) : 0;
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    this.setActiveInputMode('touch');
    this.touchDx += clamp(dx, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
    this.touchDy += clamp(dy, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
  }

  public addTouchZoomDelta(deltaY: number): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    this.setActiveInputMode('touch');
    this.wheelDy += clamp(deltaY, -320, 320);
  }

  public consumeLookDelta(): ConsumedLookDeltas {
    const out: ConsumedLookDeltas = {
      mouseDx: this.mouseDx,
      mouseDy: this.mouseDy,
      touchDx: this.touchDx,
      touchDy: this.touchDy,
      padDx: this.padDx,
      padDy: this.padDy,
      dx: this.mouseDx + this.touchDx + this.padDx,
      dy: this.mouseDy + this.touchDy + this.padDy,
      wheel: this.wheelDy,
    };
    this.mouseDx = 0;
    this.mouseDy = 0;
    this.touchDx = 0;
    this.touchDy = 0;
    this.padDx = 0;
    this.padDy = 0;
    this.wheelDy = 0;
    return out;
  }

  public clearMovement(): void {
    this.keysHeld.clear();
    this.jumpQueued = false;
    this.interactQueued = false;
    this.grabQueued = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchFreeUp = 0;
    this.touchJumpHeld = false;
    this.touchInteractHeld = false;
  }

  /**
   * Polls the first connected standard Gamepad (if any).
   * Standard mapping: Left stick move, Right stick camera look,
   * A(0) jump, B(1) grab, X(2) interact, Y(3) finish & reset,
   * LB(4)/L3(10) sprint, RB(5) discard, Back(8) timeline editor,
   * Start(9) pause, D-pad up(12)/down(13) zoom, R3(11) reset camera behind player.
   */
  public pollGamepad(dtSeconds: number): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected) {
        pad = pads[i];
        break;
      }
    }
    if (!pad) {
      this.padMoveX = 0;
      this.padMoveZ = 0;
      this.padSprint = false;
      this.padJumpHeld = false;
      this.padInteractHeld = false;
      this.prevPadButtons = [];
      return;
    }

    this.padMoveX = applyStickDeadzone(pad.axes[0] ?? 0);
    this.padMoveZ = -applyStickDeadzone(pad.axes[1] ?? 0);

    const rx = applyStickDeadzone(pad.axes[2] ?? 0, 0.18);
    const ry = applyStickDeadzone(pad.axes[3] ?? 0, 0.18);
    if (rx !== 0 || ry !== 0) {
      const rate = 560 * Math.min(0.05, Math.max(0.001, dtSeconds));
      this.padDx += rx * rate;
      this.padDy += ry * rate * 0.72;
      this.setActiveInputMode('gamepad');
    } else if (this.padMoveX !== 0 || this.padMoveZ !== 0) {
      this.setActiveInputMode('gamepad');
    }

    const pressed = (idx: number) => Boolean(pad!.buttons[idx]?.pressed);
    const justPressed = (idx: number) => pressed(idx) && !this.prevPadButtons[idx];

    if (justPressed(9)) this.hotkeys.onPauseToggle?.();

    if (!this.ignoreHotkeys) {
      if (justPressed(8)) this.hotkeys.onTimelineToggle?.();
      if (justPressed(3)) this.hotkeys.onFinishReset?.();
      if (justPressed(5)) this.hotkeys.onDiscardRetry?.();
      if (justPressed(0)) this.jumpQueued = true;
      if (justPressed(2)) this.interactQueued = true;
      if (justPressed(1)) this.grabQueued = true;
      if (justPressed(11)) this.hotkeys.onCameraReset?.();
      if (pressed(12)) this.wheelDy -= 320 * dtSeconds;
      if (pressed(13)) this.wheelDy += 320 * dtSeconds;
    }

    this.padJumpHeld = pressed(0);
    this.padInteractHeld = pressed(2);
    this.padSprint = pressed(4) || pressed(10) || (pad.buttons[6]?.value ?? 0) > 0.4;
    this.prevPadButtons = pad.buttons.map((b) => Boolean(b?.pressed));
  }

  /**
   * Subtle optional dual-rumble haptic pulse when a connected gamepad supports vibration.
   */
  public vibrateGamepad(intensity = 0.28, durationMs = 110): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    try {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad?.connected) continue;
        const act = (
          pad as Gamepad & {
            vibrationActuator?: {
              playEffect?: (
                type: string,
                opts: { duration: number; strongMagnitude: number; weakMagnitude: number }
              ) => Promise<void>;
            };
          }
        ).vibrationActuator;
        if (act?.playEffect) {
          void act.playEffect('dual-rumble', {
            duration: durationMs,
            strongMagnitude: Math.min(1, intensity),
            weakMagnitude: Math.min(1, intensity * 0.65),
          });
          break;
        }
      }
    } catch {
      // ignore unsupported vibration errors
    }
  }

  /**
   * Produces a clean InputState for one fixed 60 Hz simulation tick and drains edge triggers.
   */
  public consumeTickInput(cameraYaw: number): InputState {
    const b = this.bindings;
    const fwd = this.keysHeld.has(b.forward) || this.keysHeld.has('ArrowUp');
    const back = this.keysHeld.has(b.backward) || this.keysHeld.has('ArrowDown');
    const left = this.keysHeld.has(b.left) || this.keysHeld.has('ArrowLeft');
    const right = this.keysHeld.has(b.right) || this.keysHeld.has('ArrowRight');

    let mx = (right ? 1 : 0) - (left ? 1 : 0) + this.touchMoveX + this.padMoveX;
    let mz = (fwd ? 1 : 0) - (back ? 1 : 0) + this.touchMoveZ + this.padMoveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const sprint =
      this.keysHeld.has(b.sprint) ||
      this.keysHeld.has('ShiftRight') ||
      this.touchSprint ||
      this.padSprint;

    const state: InputState = {
      moveX: mx,
      moveZ: mz,
      sprint,
      jumpPressed: this.jumpQueued,
      jumpHeld: this.keysHeld.has(b.jump) || this.touchJumpHeld || this.padJumpHeld,
      interactPressed: this.interactQueued,
      interactHeld: this.keysHeld.has(b.interact) || this.touchInteractHeld || this.padInteractHeld,
      grabPressed: this.grabQueued,
      cameraYaw,
    };

    this.jumpQueued = false;
    this.interactQueued = false;
    this.grabQueued = false;
    return state;
  }

  public getFreeCamMove(): { x: number; z: number; up: number } {
    const b = this.bindings;
    let x =
      (this.keysHeld.has(b.right) || this.keysHeld.has('ArrowRight') ? 1 : 0) -
      (this.keysHeld.has(b.left) || this.keysHeld.has('ArrowLeft') ? 1 : 0) +
      this.touchMoveX +
      this.padMoveX;
    let z =
      (this.keysHeld.has(b.forward) || this.keysHeld.has('ArrowUp') ? 1 : 0) -
      (this.keysHeld.has(b.backward) || this.keysHeld.has('ArrowDown') ? 1 : 0) +
      this.touchMoveZ +
      this.padMoveZ;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    const keyUp =
      (this.keysHeld.has('Space') ? 1 : 0) -
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') ? 1 : 0);
    const up = clamp(keyUp + this.touchFreeUp, -1, 1);
    return { x, z, up };
  }

  private isRightDragEnabled(): boolean {
    if (!this.captureAllowed && !this.allowDragWhenUncapturable) return false;
    return this.mouseDragMode === 'right' || this.mouseDragMode === 'both';
  }

  private isLeftDragEnabled(): boolean {
    if (!this.captureAllowed && !this.allowDragWhenUncapturable) return false;
    return this.mouseDragMode === 'left' || this.mouseDragMode === 'both';
  }

  private updateCursor(): void {
    if (!this.element) return;
    if (this.isPointerLocked()) {
      this.element.style.cursor = 'none';
    } else if (this.dragging) {
      this.element.style.cursor = 'grabbing';
    } else if (!this.captureAllowed && !this.allowDragWhenUncapturable) {
      this.element.style.cursor = '';
    } else if (this.activeInputMode === 'touch') {
      this.element.style.cursor = '';
    } else if (
      this.pointerLockMode === 'off' ||
      this.pointerLockMode === 'manual' ||
      this.isPointerLockBlocked() ||
      (!this.captureAllowed && this.allowDragWhenUncapturable)
    ) {
      this.element.style.cursor = 'grab';
    } else {
      this.element.style.cursor = 'crosshair';
    }
  }

  private emitControlState(force = false): void {
    const status = this.getCameraStatus();
    const mode = this.activeInputMode;
    if (!force && status === this.lastEmittedStatus && mode === this.lastEmittedInputMode) {
      return;
    }
    this.lastEmittedStatus = status;
    this.lastEmittedInputMode = mode;
    this.hotkeys.onControlStateChange?.(status, mode);
  }

  private onGlobalPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      this.setActiveInputMode('touch');
    } else if (e.pointerType === 'mouse') {
      this.setActiveInputMode('mouse');
    }
  };

  private onPointerLockChange = (): void => {
    const locked = this.isPointerLocked();
    if (locked) {
      this.wasPointerLocked = true;
      this.programmaticUnlock = false;
      this.pointerLockBlocked = false;
      this.dragging = false;
      this.dragButton = -1;
      this.activeInputMode = 'mouse';
      this.updateCursor();
      this.emitControlState();
    } else if (this.wasPointerLocked) {
      this.wasPointerLocked = false;
      const now = performance.now();
      this.lastUnlockTime = now;
      const wasIntentional = this.programmaticUnlock;
      this.programmaticUnlock = false;
      this.dragging = false;
      this.dragButton = -1;
      this.updateCursor();
      this.emitControlState();
      if (!wasIntentional && this.captureAllowed) {
        this.lastUnexpectedUnlockTime = now;
        this.hotkeys.onPointerLockLost?.();
      }
    } else {
      this.programmaticUnlock = false;
      this.updateCursor();
      this.emitControlState();
    }
  };

  private onPointerLockError = (): void => {
    const now = performance.now();
    const withinEscCooldown = now - this.lastUnlockTime < ESC_LOCK_COOLDOWN_MS;
    const recentAttempt = now - this.lastLockAttemptTime < 1500;
    if (recentAttempt && !withinEscCooldown) {
      this.pointerLockBlocked = true;
    }
    this.updateCursor();
    this.emitControlState();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    const b = this.bindings;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    if (code === 'Escape') {
      // Avoid double-toggling pause when pointerlockchange already handled the same Esc press
      if (performance.now() - this.lastUnexpectedUnlockTime < 160) {
        return;
      }
      this.hotkeys.onPauseToggle?.();
      return;
    }

    if (this.ignoreHotkeys) return;

    const fresh = !this.keysHeld.has(code);
    this.keysHeld.add(code);

    if (!fresh) return;

    if (code === b.jump) this.jumpQueued = true;
    else if (code === b.interact) this.interactQueued = true;
    else if (code === b.grab) this.grabQueued = true;
    else if (code === b.timeline) this.hotkeys.onTimelineToggle?.();
    else if (code === b.reset) this.hotkeys.onFinishReset?.();
    else if (code === b.discard) this.hotkeys.onDiscardRetry?.();
    else if (code === b.objectives) this.hotkeys.onObjectivesToggle?.();
    else if (code === b.mute) this.hotkeys.onMuteToggle?.();
    else if (code === b.cameraDistance) this.hotkeys.onCycleCameraDistance?.();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchFreeUp = 0;
    this.touchJumpHeld = false;
    this.touchInteractHeld = false;
    this.canvasTouchId = null;
    this.pinchTouchIds = null;
    this.lastPinchDist = 0;
    this.dragging = false;
    this.dragButton = -1;
    this.updateCursor();
  };

  private onMouseDown = (e: MouseEvent): void => {
    // Ignore touch-emulated mouse events on touch devices
    const anyEv = e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } };
    if (anyEv.sourceCapabilities?.firesTouchEvents) return;

    this.setActiveInputMode('mouse');

    // Middle mouse button: reset camera smoothly behind player (prevent browser auto-scroll)
    if (e.button === 1) {
      if (this.captureAllowed) {
        e.preventDefault();
        this.hotkeys.onCameraReset?.();
      }
      return;
    }

    const canInteract = this.captureAllowed || this.allowDragWhenUncapturable;
    if (!canInteract) return;

    // Right-click drag: rotates camera without capturing cursor
    if (e.button === 2) {
      if (this.isRightDragEnabled()) {
        e.preventDefault();
        this.dragging = true;
        this.dragButton = 2;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.updateCursor();
      }
      return;
    }

    // Left-click: request Pointer Lock in 'auto' mode; also engage drag seamlessly if allowed/fallback
    if (e.button === 0) {
      const shouldTryLock =
        this.captureAllowed &&
        this.pointerLockMode === 'auto' &&
        !this.isPointerLocked() &&
        !this.isPointerLockBlocked();

      if (shouldTryLock) {
        this.requestPointerLock();
      }

      if (
        !this.isPointerLocked() &&
        (this.isLeftDragEnabled() || (!this.captureAllowed && this.allowDragWhenUncapturable))
      ) {
        this.dragging = true;
        this.dragButton = 0;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.updateCursor();
      }
    }
  };

  private onAuxClick = (e: MouseEvent): void => {
    if (e.button === 1 && this.captureAllowed) {
      e.preventDefault();
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.isPointerLocked()) {
      const mx = clamp(e.movementX || 0, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
      const my = clamp(e.movementY || 0, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
      if (mx !== 0 || my !== 0) {
        this.mouseDx += mx;
        this.mouseDy += my;
      }
      return;
    }

    if (this.dragging) {
      // Stop drag if buttons were released outside viewport
      if (typeof e.buttons === 'number' && e.buttons === 0) {
        this.dragging = false;
        this.dragButton = -1;
        this.updateCursor();
        return;
      }
      const rawDx = e.clientX - this.lastMouseX;
      const rawDy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.mouseDx += clamp(rawDx * 1.25, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
      this.mouseDy += clamp(rawDy * 1.25, -MAX_MOUSE_EVENT_DELTA, MAX_MOUSE_EVENT_DELTA);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (!this.dragging) return;
    if (this.dragButton === -1 || e.button === this.dragButton) {
      this.dragging = false;
      this.dragButton = -1;
      this.updateCursor();
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.captureAllowed && !this.allowDragWhenUncapturable) return;
    e.preventDefault();
    // Normalize deltaMode across mice, trackpads, Chrome, Firefox, and Safari
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; // DOM_DELTA_LINE
    else if (e.deltaMode === 2) dy *= 120; // DOM_DELTA_PAGE
    this.wheelDy += dy;
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.isRightDragEnabled()) {
      e.preventDefault();
    }
  };

  /**
   * Direct canvas touch drag & two-finger pinch-to-zoom ensure seamless first-swipe
   * camera control on hybrid iPad/touch-laptop devices and in Timeline Editor view.
   * Ignores touches handled by TouchControls overlay elements (`e.target !== this.element`).
   */
  private onCanvasTouchStart = (e: TouchEvent): void => {
    this.setActiveInputMode('touch');
    if (e.target !== this.element) return;
    if (!this.captureAllowed && !this.allowDragWhenUncapturable) return;
    e.preventDefault();

    // Collect active touches whose target is directly on the 3D canvas
    const canvasTouches: Touch[] = [];
    for (let i = 0; i < e.touches.length; i++) {
      const t = e.touches[i];
      if (t.target === this.element) canvasTouches.push(t);
    }

    if (canvasTouches.length >= 2) {
      const a = canvasTouches[0];
      const b = canvasTouches[1];
      this.pinchTouchIds = [a.identifier, b.identifier];
      this.lastPinchDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
      this.canvasTouchId = null;
      return;
    }

    if (this.canvasTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    this.canvasTouchId = t.identifier;
    this.lastTouchX = t.clientX;
    this.lastTouchY = t.clientY;
  };

  private onCanvasTouchMove = (e: TouchEvent): void => {
    if (this.pinchTouchIds !== null) {
      const [idA, idB] = this.pinchTouchIds;
      let a: Touch | null = null;
      let b: Touch | null = null;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === idA) a = t;
        else if (t.identifier === idB) b = t;
      }
      if (a && b) {
        e.preventDefault();
        const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
        const delta = this.lastPinchDist - dist;
        this.lastPinchDist = dist;
        if (Math.abs(delta) > 0.25) {
          this.addTouchZoomDelta(delta * 2.4);
        }
        return;
      }
    }

    if (this.canvasTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.canvasTouchId) {
        e.preventDefault();
        const dx = t.clientX - this.lastTouchX;
        const dy = t.clientY - this.lastTouchY;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
        this.addTouchLookDelta(dx, dy);
        break;
      }
    }
  };

  private onCanvasTouchEnd = (e: TouchEvent): void => {
    if (this.pinchTouchIds !== null) {
      const [idA, idB] = this.pinchTouchIds;
      let endedPinch = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === idA || id === idB) endedPinch = true;
      }
      if (endedPinch) {
        this.pinchTouchIds = null;
        this.lastPinchDist = 0;
        // Re-anchor any single remaining canvas touch to avoid a camera jump
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          if (t.target === this.element) {
            this.canvasTouchId = t.identifier;
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
            break;
          }
        }
        return;
      }
    }

    if (this.canvasTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.canvasTouchId) {
        this.canvasTouchId = null;
        break;
      }
    }
  };
}
