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
 * Unified desktop (WASD/Arrows + Pointer Lock + Mouse Drag fallback + Wheel)
 * and multi-touch (virtual joystick + right camera drag + action buttons) input manager.
 */
export class InputManager {
  private keysHeld = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private grabQueued = false;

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
   * Produces a clean InputState for one fixed 60 Hz simulation tick and drains edge triggers.
   */
  public consumeTickInput(cameraYaw: number): InputState {
    const b = this.bindings;
    const fwd = this.keysHeld.has(b.forward) || this.keysHeld.has('ArrowUp');
    const back = this.keysHeld.has(b.backward) || this.keysHeld.has('ArrowDown');
    const left = this.keysHeld.has(b.left) || this.keysHeld.has('ArrowLeft');
    const right = this.keysHeld.has(b.right) || this.keysHeld.has('ArrowRight');

    let mx = (right ? 1 : 0) - (left ? 1 : 0) + this.touchMoveX;
    let mz = (fwd ? 1 : 0) - (back ? 1 : 0) + this.touchMoveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const sprint =
      this.keysHeld.has(b.sprint) ||
      this.keysHeld.has('ShiftRight') ||
      this.touchSprint;

    const state: InputState = {
      moveX: mx,
      moveZ: mz,
      sprint,
      jumpPressed: this.jumpQueued,
      jumpHeld: this.keysHeld.has(b.jump) || this.touchJumpHeld,
      interactPressed: this.interactQueued,
      interactHeld: this.keysHeld.has(b.interact) || this.touchInteractHeld,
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
