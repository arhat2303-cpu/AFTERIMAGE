import type { InputState, KeyBindings } from '@/game/core/types';
import { DEFAULT_KEY_BINDINGS } from '@/storage/saveSystem';

export interface InputHotkeys {
  onTimelineToggle?: () => void;
  onFinishReset?: () => void;
  onDiscardRetry?: () => void;
  onObjectivesToggle?: () => void;
  onPauseToggle?: () => void;
  onMuteToggle?: () => void;
}

/**
 * Radial/axis deadzone normalization for analog gamepad sticks.
 */
export function applyStickDeadzone(value: number, deadzone = 0.16): number {
  if (Math.abs(value) <= deadzone) return 0;
  const sign = value < 0 ? -1 : 1;
  return sign * ((Math.abs(value) - deadzone) / (1 - deadzone));
}

/**
 * Unified desktop (WASD/Arrows + Pointer Lock + Mouse Drag fallback + Wheel),
 * native Gamepad API (standard mapping + haptic rumble),
 * and multi-touch (virtual joystick + right camera drag + action buttons) input manager.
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
  public touchSprint = false;
  public touchJumpHeld = false;
  public touchInteractHeld = false;

  // Pending camera deltas consumed per render frame
  private lookDx = 0;
  private lookDy = 0;
  private wheelDy = 0;

  private bindings: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  private hotkeys: InputHotkeys = {};
  private element: HTMLElement | null = null;
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private ignoreHotkeys = false;

  public attach(element: HTMLElement, hotkeys: InputHotkeys): void {
    this.detach();
    this.element = element;
    this.hotkeys = hotkeys;

    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    element.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    element.addEventListener('wheel', this.onWheel, { passive: false });
    element.addEventListener('contextmenu', this.onContextMenu);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    if (this.element) {
      this.element.removeEventListener('mousedown', this.onMouseDown);
      this.element.removeEventListener('wheel', this.onWheel);
      this.element.removeEventListener('contextmenu', this.onContextMenu);
    }
    this.element = null;
    this.keysHeld.clear();
    this.dragging = false;
  }

  public setBindings(bindings: KeyBindings): void {
    this.bindings = { ...bindings };
  }

  public setIgnoreHotkeys(flag: boolean): void {
    this.ignoreHotkeys = flag;
  }

  public requestPointerLock(): void {
    try {
      this.element?.requestPointerLock?.();
    } catch {
      // Gracefully fall back to mouse-drag orbit when pointer lock is unavailable
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } catch {
      // ignore
    }
  }

  public isPointerLocked(): boolean {
    return Boolean(this.element && document.pointerLockElement === this.element);
  }

  // Called by touch control buttons
  public triggerTouchJump(down: boolean): void {
    if (down && !this.touchJumpHeld) this.jumpQueued = true;
    this.touchJumpHeld = down;
  }

  public triggerTouchInteract(down: boolean): void {
    if (down && !this.touchInteractHeld) this.interactQueued = true;
    this.touchInteractHeld = down;
  }

  public triggerTouchGrab(): void {
    this.grabQueued = true;
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    this.lookDx += dx;
    this.lookDy += dy;
  }

  public consumeLookDelta(): { dx: number; dy: number; wheel: number } {
    const out = { dx: this.lookDx, dy: this.lookDy, wheel: this.wheelDy };
    this.lookDx = 0;
    this.lookDy = 0;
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
    this.touchJumpHeld = false;
    this.touchInteractHeld = false;
  }

  /**
   * Polls the first connected standard Gamepad (if any).
   * Standard mapping: Left stick move, Right stick camera look,
   * A(0) jump, B(1) grab, X(2) interact, Y(3) finish & reset,
   * LB(4)/L3(10) sprint, RB(5) discard, Back(8) timeline editor,
   * Start(9) pause, D-pad up(12)/down(13) zoom.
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
      this.lookDx += rx * rate;
      this.lookDy += ry * rate * 0.72;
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
    const x =
      (this.keysHeld.has(b.right) || this.keysHeld.has('ArrowRight') ? 1 : 0) -
      (this.keysHeld.has(b.left) || this.keysHeld.has('ArrowLeft') ? 1 : 0) +
      this.touchMoveX;
    const z =
      (this.keysHeld.has(b.forward) || this.keysHeld.has('ArrowUp') ? 1 : 0) -
      (this.keysHeld.has(b.backward) || this.keysHeld.has('ArrowDown') ? 1 : 0) +
      this.touchMoveZ;
    const up = (this.keysHeld.has('Space') ? 1 : 0) - (this.keysHeld.has('ShiftLeft') ? 1 : 0);
    return { x, z, up };
  }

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
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
    this.dragging = false;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    this.dragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.isPointerLocked()) {
      this.lookDx += e.movementX;
      this.lookDy += e.movementY;
    } else if (this.dragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.lookDx += dx * 1.25;
      this.lookDy += dy * 1.25;
    }
  };

  private onMouseUp = (): void => {
    this.dragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.wheelDy += e.deltaY;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };
}
