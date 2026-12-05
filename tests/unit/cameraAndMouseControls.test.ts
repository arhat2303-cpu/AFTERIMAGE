import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CAMERA_DISTANCE_PRESETS,
  CAMERA_MAX_DISTANCE,
  CAMERA_MAX_PITCH,
  CAMERA_MIN_DISTANCE,
  CAMERA_MIN_PITCH,
  CameraController,
} from '@/game/camera/cameraController';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { ActiveInputMode, CameraControlStatus, InputState } from '@/game/core/types';
import { InputManager } from '@/game/input/inputManager';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { raycastCameraDistance, type SolidBoxCollider } from '@/game/physics/collision';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  createDefaultSettings,
  sanitizeSettingsData,
} from '@/storage/saveSystem';

/**
 * Helper to mock `document.pointerLockElement` and `document.exitPointerLock` cleanly in jsdom.
 */
function setupPointerLockMock(canvas: HTMLElement, mode: 'allow' | 'reject-sandbox' | 'reject-cooldown' | 'throw' | 'missing' = 'allow') {
  let lockedEl: Element | null = null;
  const origDesc = Object.getOwnPropertyDescriptor(document, 'pointerLockElement');
  const origExit = document.exitPointerLock;

  Object.defineProperty(document, 'pointerLockElement', {
    configurable: true,
    get: () => lockedEl,
  });

  const exitSpy = vi.fn(() => {
    if (lockedEl !== null) {
      lockedEl = null;
      document.dispatchEvent(new Event('pointerlockchange'));
    }
  });
  document.exitPointerLock = exitSpy;

  const requestSpy = vi.fn(() => {
    if (mode === 'allow') {
      lockedEl = canvas;
      document.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    }
    if (mode === 'reject-sandbox') {
      return Promise.reject(new DOMException('Blocked by iframe sandbox', 'SecurityError'));
    }
    if (mode === 'reject-cooldown') {
      return Promise.reject(
        new DOMException(
          'The user has exited the lock before this request was completed.',
          'SecurityError'
        )
      );
    }
    if (mode === 'throw') {
      throw new Error('Pointer lock not allowed');
    }
    return undefined;
  });

  if (mode === 'missing') {
    Object.defineProperty(canvas, 'requestPointerLock', {
      configurable: true,
      value: undefined,
    });
  } else {
    Object.defineProperty(canvas, 'requestPointerLock', {
      configurable: true,
      value: requestSpy,
    });
  }

  return {
    requestSpy,
    exitSpy,
    simulateBrowserEscUnlock() {
      lockedEl = null;
      document.dispatchEvent(new Event('pointerlockchange'));
    },
    restore() {
      if (origDesc) {
        Object.defineProperty(document, 'pointerLockElement', origDesc);
      } else {
        delete (document as unknown as Record<string, unknown>).pointerLockElement;
      }
      document.exitPointerLock = origExit;
    },
  };
}

function makeMouseMove(opts: { clientX?: number; clientY?: number; movementX?: number; movementY?: number; buttons?: number }): MouseEvent {
  const ev = new MouseEvent('mousemove', {
    bubbles: true,
    clientX: opts.clientX ?? 0,
    clientY: opts.clientY ?? 0,
    buttons: opts.buttons ?? 0,
  });
  Object.defineProperty(ev, 'movementX', { value: opts.movementX ?? 0 });
  Object.defineProperty(ev, 'movementY', { value: opts.movementY ?? 0 });
  return ev;
}

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

describe('Third-Person Mouse Look, Pointer Lock & Camera System', () => {
  it('1 & 2. Horizontal and vertical mouse look orient the camera accurately and clamp pitch safely', () => {
    const cam = new CameraController();
    cam.setSmoothing(0); // Raw deterministic angle check
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const player = { x: 0, y: 0, z: 0 };
    cam.reset(player, { yaw: 0, pitch: 0.4, distance: 9 });
    cam.updateFollow(threeCam, player, [], 0.016);

    const lookDir = () => {
      const v = new THREE.Vector3();
      threeCam.getWorldDirection(v);
      return v;
    };

    // Initial yaw=0 looks along -Z
    expect(lookDir().z).toBeLessThan(-0.8);

    // Move mouse RIGHT (dx > 0) -> view turns RIGHT (+X)
    cam.applyLookDelta(120, 0, { sensitivityX: 1, sensitivityY: 1 });
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(lookDir().x).toBeGreaterThan(0.35);

    // Move mouse LEFT (dx < 0) past center -> view turns LEFT (-X)
    cam.applyLookDelta(-240, 0, { sensitivityX: 1, sensitivityY: 1 });
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(lookDir().x).toBeLessThan(-0.35);

    // Move mouse UP (dy < 0) -> viewing angle tilts UPWARD (dir.y increases)
    const dirBeforeUp = lookDir().y;
    cam.applyLookDelta(0, -140, { sensitivityX: 1, sensitivityY: 1 });
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(lookDir().y).toBeGreaterThan(dirBeforeUp + 0.2);

    // Move mouse DOWN (dy > 0) -> viewing angle tilts DOWNWARD (dir.y decreases)
    const dirBeforeDown = lookDir().y;
    cam.applyLookDelta(0, 220, { sensitivityX: 1, sensitivityY: 1 });
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(lookDir().y).toBeLessThan(dirBeforeDown - 0.3);

    // Extreme vertical deltas clamp cleanly and never flip camera upside-down
    cam.applyLookDelta(0, -99999, 1);
    expect(cam.targetPitch).toBe(CAMERA_MIN_PITCH);
    cam.applyLookDelta(0, 99999, 1);
    expect(cam.targetPitch).toBe(CAMERA_MAX_PITCH);
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(threeCam.up.y).toBe(1);
    expect(cam.pitch).toBeLessThan(Math.PI / 2 - 0.15);
  });

  it('3. Supports unlimited 360-degree horizontal rotation orbiting around the actual player character', () => {
    const cam = new CameraController();
    cam.setSmoothing(0);
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const farPlayer = { x: 18, y: 4, z: -12 };
    cam.reset(farPlayer, { yaw: 0, pitch: 0.3, distance: 8 });

    // Spin 3 full 360° revolutions (~5000px right)
    for (let i = 0; i < 50; i++) {
      cam.applyLookDelta(100, 0, 1);
      cam.updateFollow(threeCam, farPlayer, [], 0.016);
      const pivot = new THREE.Vector3(farPlayer.x, farPlayer.y + 1.38, farPlayer.z);
      expect(threeCam.position.distanceTo(pivot)).toBeCloseTo(8, 3);
    }
    expect(Math.abs(cam.yaw)).toBeGreaterThan(Math.PI * 5);

    // Confirm camera is looking directly at the player, NOT world origin (0,0,0)
    const forward = new THREE.Vector3();
    threeCam.getWorldDirection(forward);
    const toPlayer = new THREE.Vector3(farPlayer.x, farPlayer.y + 1.38, farPlayer.z)
      .sub(threeCam.position)
      .normalize();
    expect(forward.dot(toPlayer)).toBeGreaterThan(0.999);
  });

  it('4 & 5. WASD and Arrow keys move strictly camera-relative with normalized diagonals, works while jumping, and ignores vertical pitch', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager();
    input.attach(canvas, {});
    cleanups.push(() => input.detach());

    // Diagonal W + D normalized to unit length
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    const diag = input.consumeTickInput(0);
    expect(Math.hypot(diag.moveX, diag.moveZ)).toBeCloseTo(1, 5);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));

    // Arrow keys behave identically to WASD
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
    const arrowUp = input.consumeTickInput(0);
    expect(arrowUp.moveZ).toBe(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' }));

    // Run real 60 Hz simulation facing 90° right (cameraYaw = -PI/2 -> forward = +X, right = +Z)
    const lvl = CAMPAIGN_LEVELS[0];
    const sim = new WorldSimulation(lvl, { mode: 'campaign' });
    const startX = sim.player.position.x;
    const startY = sim.player.position.y;
    const startZ = sim.player.position.z;

    for (let i = 0; i < 20; i++) {
      const stepIn: InputState = { ...createIdleInput(), moveZ: 1, cameraYaw: -Math.PI / 2 };
      sim.step(stepIn);
    }
    expect(sim.player.position.x).toBeGreaterThan(startX + 1.0);
    expect(Math.abs(sim.player.position.z - startZ)).toBeLessThan(0.05);
    // Vertical position unaffected by camera orientation while grounded
    expect(sim.player.position.y).toBeCloseTo(startY, 4);
    // Character yaw smoothly turned toward +X (+PI/2)
    expect(Math.sin(sim.player.yaw)).toBeGreaterThan(0.85);

    // Camera rotation continues smoothly while sprinting and jumping
    const cam = new CameraController();
    cam.reset(sim.player.position);
    sim.step({ ...createIdleInput(), moveZ: 1, sprint: true, jumpPressed: true, jumpHeld: true, cameraYaw: cam.yaw });
    expect(sim.player.velocity.y).toBeGreaterThan(5);
    cam.applyLookDelta(90, -40, 1);
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    cam.updateFollow(threeCam, sim.player.position, sim.colliders, 0.016);
    expect(cam.yaw).not.toBe(0);
    expect(cam.pitch).toBeLessThan(0.42);
  });

  it('6. Mouse scroll wheel zooms closer/farther smoothly, respects min/max clamps, and blocks page scroll only during gameplay', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager();
    input.attach(canvas, {});
    cleanups.push(() => input.detach());

    const cam = new CameraController();
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    cam.reset({ x: 0, y: 0, z: 0 }, { yaw: 0, pitch: 0.4, distance: 9.2 });

    // Scroll forward (deltaY < 0) zooms closer & prevents default page scroll
    const wheelIn = new WheelEvent('wheel', { deltaY: -120, cancelable: true });
    canvas.dispatchEvent(wheelIn);
    expect(wheelIn.defaultPrevented).toBe(true);
    cam.applyZoomDelta(input.consumeLookDelta().wheel);
    expect(cam.targetDistance).toBeLessThan(9.2);

    // Smooth interpolation: single frame moves partway toward targetDistance
    cam.updateFollow(threeCam, { x: 0, y: 0, z: 0 }, [], 0.016);
    const firstDist = cam.targetDistance;
    cam.applyZoomDelta(240);
    expect(cam.targetDistance).toBeGreaterThan(firstDist);
    cam.updateFollow(threeCam, { x: 0, y: 0, z: 0 }, [], 0.016);
    expect(cam.distance).toBeLessThan(cam.targetDistance);

    // Extreme scroll never zooms through player or past max
    for (let i = 0; i < 40; i++) cam.applyZoomDelta(-300);
    expect(cam.targetDistance).toBe(CAMERA_MIN_DISTANCE);
    for (let i = 0; i < 40; i++) cam.applyZoomDelta(300);
    expect(cam.targetDistance).toBe(CAMERA_MAX_DISTANCE);

    // Line-mode delta normalization (Firefox mice)
    const lineWheel = new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, cancelable: true });
    canvas.dispatchEvent(lineWheel);
    expect(input.consumeLookDelta().wheel).toBe(48);

    // In menus / modals (captureAllowed=false), wheel does NOT block normal scrolling
    input.configurePointer({ captureAllowed: false, allowDragWhenUncapturable: false });
    const menuWheel = new WheelEvent('wheel', { deltaY: 120, cancelable: true });
    canvas.dispatchEvent(menuWheel);
    expect(menuWheel.defaultPrevented).toBe(false);
  });

  it('7. Swept camera collision prevents clipping through walls, floors, ceilings, doors, and platforms, then smoothly restores distance', () => {
    const cam = new CameraController();
    cam.setSmoothing(0);
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const player = { x: 0, y: 0, z: 0 };
    cam.reset(player, { yaw: 0, pitch: 0.1, distance: 10 });
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(cam.distance).toBeCloseTo(10, 2);

    // Place a solid wall 4m behind the player (+Z)
    const wall: SolidBoxCollider = {
      id: 'w1',
      cx: 0,
      cy: 2,
      cz: 4.5,
      hx: 6,
      hy: 3,
      hz: 0.5,
      rotationY: 0,
      kind: 'static',
      blocksCamera: true,
    };
    for (let i = 0; i < 20; i++) cam.updateFollow(threeCam, player, [wall], 0.016);
    // Camera stays strictly in front of wall front face (z = 4.0) with padding
    expect(threeCam.position.z).toBeLessThan(3.85);
    expect(cam.distance).toBeGreaterThanOrEqual(1.55);

    // Remove obstruction -> camera smoothly restores back toward 10m without instant jump
    const distBeforeRestore = cam.distance;
    cam.updateFollow(threeCam, player, [], 0.016);
    expect(cam.distance).toBeGreaterThan(distBeforeRestore);
    expect(cam.distance).toBeLessThan(9.5); // smooth, not sudden snap
    for (let i = 0; i < 60; i++) cam.updateFollow(threeCam, player, [], 0.016);
    expect(cam.distance).toBeGreaterThan(9.8);

    // Floor collision when looking upward (negative pitch)
    const floor: SolidBoxCollider = {
      id: 'fl',
      cx: 0,
      cy: -0.5,
      cz: 0,
      hx: 20,
      hy: 0.5,
      hz: 20,
      rotationY: 0,
      kind: 'static',
      blocksCamera: true,
    };
    cam.reset(player, { yaw: 0, pitch: CAMERA_MIN_PITCH, distance: 12 });
    cam.updateFollow(threeCam, player, [floor], 0.016);
    expect(threeCam.position.y).toBeGreaterThan(0.05); // never clips beneath floor y=0!

    // Ceiling collision when pitched up steeply
    const ceiling: SolidBoxCollider = {
      id: 'ceil',
      cx: 0,
      cy: 4.2,
      cz: 0,
      hx: 20,
      hy: 0.4,
      hz: 20,
      rotationY: 0,
      kind: 'static',
      blocksCamera: true,
    };
    cam.reset(player, { yaw: 0, pitch: 1.2, distance: 12 });
    cam.updateFollow(threeCam, player, [ceiling], 0.016);
    expect(threeCam.position.y).toBeLessThan(3.75);

    // Verify closed door & floor/platform/elevator colliders carry blocksCamera=true in WorldSimulation
    const sim = new WorldSimulation(CAMPAIGN_LEVELS[0], { mode: 'campaign' });
    const floorIds = new Set(sim.level.blocks.filter((b) => b.kind === 'floor').map((b) => b.id));
    expect(floorIds.size).toBeGreaterThan(0);
    expect(sim.colliders.some((c) => c.kind === 'door' && c.blocksCamera)).toBe(true);
    expect(sim.colliders.some((c) => floorIds.has(c.id) && c.blocksCamera)).toBe(true);
    const elevSim = new WorldSimulation(CAMPAIGN_LEVELS[11], { mode: 'campaign' });
    expect(elevSim.colliders.some((c) => c.kind === 'elevator' && c.blocksCamera)).toBe(true);

    // Direct raycast test
    const frac = raycastCameraDistance({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 1.4, z: 10 }, [wall]);
    expect(frac).toBeLessThan(0.4);
  });

  it('8, 9 & 10. Pointer Lock capture on click, free look without holding button, Escape unlock pauses once, Resume re-locks, Timeline Editor releases cursor', () => {
    const canvas = document.createElement('canvas');
    const mock = setupPointerLockMock(canvas, 'allow');
    cleanups.push(() => mock.restore());

    const onPause = vi.fn();
    const onLost = vi.fn();
    const statuses: CameraControlStatus[] = [];

    const input = new InputManager();
    input.attach(canvas, {
      onPauseToggle: onPause,
      onPointerLockLost: onLost,
      onControlStateChange: (s) => statuses.push(s),
    });
    cleanups.push(() => input.detach());

    expect(input.getCameraStatus()).toBe('click_to_lock');

    // Click canvas -> requests pointer lock & hides cursor
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
    expect(mock.requestSpy).toHaveBeenCalledTimes(1);
    expect(input.isPointerLocked()).toBe(true);
    expect(canvas.style.cursor).toBe('none');
    expect(input.getCameraStatus()).toBe('locked');

    // Free mouse look with NO button held using movementX/movementY
    window.dispatchEvent(makeMouseMove({ movementX: 45, movementY: -18, buttons: 0 }));
    const look = input.consumeLookDelta();
    expect(look.mouseDx).toBe(45);
    expect(look.mouseDy).toBe(-18);

    // First-frame pointer-lock spike clamp
    window.dispatchEvent(makeMouseMove({ movementX: 1200, movementY: -999, buttons: 0 }));
    const clamped = input.consumeLookDelta();
    expect(clamped.mouseDx).toBe(240);
    expect(clamped.mouseDy).toBe(-240);

    // Browser exits pointer lock via Escape -> triggers onPointerLockLost, ignores duplicate Esc keydown right after
    mock.simulateBrowserEscUnlock();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(canvas.style.cursor).not.toBe('none');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(onPause).toHaveBeenCalledTimes(0); // no double-toggle flicker!

    // Resume user gesture re-requests pointer lock
    input.configurePointer({ captureAllowed: true });
    input.requestPointerLock(true);
    expect(input.isPointerLocked()).toBe(true);

    // Opening Timeline Editor releases cursor programmatically WITHOUT triggering unexpected-loss pause
    input.configurePointer({ captureAllowed: false, allowDragWhenUncapturable: true });
    expect(input.isPointerLocked()).toBe(false);
    expect(onLost).toHaveBeenCalledTimes(1); // still 1!

    // Clicking canvas inside Timeline Editor does NOT re-lock cursor, but allows drag orbit
    mock.requestSpy.mockClear();
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 100, clientY: 100 }));
    expect(mock.requestSpy).not.toHaveBeenCalled();
    window.dispatchEvent(makeMouseMove({ clientX: 140, clientY: 110, buttons: 1 }));
    expect(input.consumeLookDelta().mouseDx).toBeCloseTo(50, 4);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  });

  it('11. Camera settings (10–200% sens, vertical sens, invert X/Y, smoothing, distance, FOV, modes, reset, persistence) genuinely affect camera math', () => {
    const defaults = createDefaultSettings();
    expect(defaults.cameraSensitivity).toBe(1.0);
    expect(defaults.cameraVerticalSensitivity).toBe(0.85);
    expect(defaults.invertCameraX).toBe(false);
    expect(defaults.invertCameraY).toBe(false);
    expect(defaults.cameraSmoothing).toBe(0.35);
    expect(defaults.cameraFov).toBe(56);
    expect(defaults.pointerLockMode).toBe('auto');
    expect(defaults.mouseDragMode).toBe('both');
    expect(defaults.keyBindings.cameraDistance).toBe('KeyV');

    // Sensitivity scaling
    const lowCam = new CameraController();
    const highCam = new CameraController();
    lowCam.setSmoothing(0);
    highCam.setSmoothing(0);
    lowCam.applyLookDelta(100, 100, { sensitivityX: 0.1, sensitivityY: 0.5 });
    highCam.applyLookDelta(100, 100, { sensitivityX: 2.0, sensitivityY: 2.0 });
    expect(Math.abs(highCam.targetYaw)).toBeCloseTo(Math.abs(lowCam.targetYaw) * 20, 5);
    expect(highCam.targetPitch - 0.42).toBeCloseTo((lowCam.targetPitch - 0.42) * 4, 5);

    // Axis inversion
    const normCam = new CameraController();
    const invCam = new CameraController();
    normCam.applyLookDelta(80, 60, { sensitivityX: 1, sensitivityY: 1, invertX: false, invertY: false });
    invCam.applyLookDelta(80, 60, { sensitivityX: 1, sensitivityY: 1, invertX: true, invertY: true });
    expect(invCam.targetYaw).toBeCloseTo(-normCam.targetYaw, 5);
    expect(invCam.targetPitch - 0.42).toBeCloseTo(-(normCam.targetPitch - 0.42), 5);

    // Smoothing difference (0% raw vs 100% soft)
    const threeA = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const threeB = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const rawCam = new CameraController();
    const softCam = new CameraController();
    rawCam.setSmoothing(0);
    softCam.setSmoothing(1);
    rawCam.updateFollow(threeA, { x: 0, y: 0, z: 0 }, [], 0.016);
    softCam.updateFollow(threeB, { x: 0, y: 0, z: 0 }, [], 0.016);
    rawCam.applyLookDelta(150, 0, 1);
    softCam.applyLookDelta(150, 0, 1);
    rawCam.updateFollow(threeA, { x: 0, y: 0, z: 0 }, [], 0.016);
    softCam.updateFollow(threeB, { x: 0, y: 0, z: 0 }, [], 0.016);
    expect(Math.abs(rawCam.yaw)).toBeGreaterThan(Math.abs(softCam.yaw) * 3);

    // FOV updates PerspectiveCamera & clamps to [50, 100]
    rawCam.applyFov(threeA, 88);
    expect(threeA.fov).toBe(88);
    rawCam.applyFov(threeA, 140);
    expect(threeA.fov).toBe(100);
    rawCam.applyFov(threeA, 20);
    expect(threeA.fov).toBe(50);

    // Legacy save sanitization clamps out-of-range values and keeps cameraDistance default
    const sanitized = sanitizeSettingsData({
      cameraSensitivity: 99,
      cameraVerticalSensitivity: 0.01,
      cameraFov: 180,
      cameraSmoothing: -5,
      cameraZoom: 0.5,
      pointerLockMode: 'bogus' as never,
      mouseDragMode: 'bogus' as never,
      invertCameraX: true,
      keyBindings: { forward: 'KeyI' } as never,
    });
    expect(sanitized.cameraSensitivity).toBe(2.0);
    expect(sanitized.cameraVerticalSensitivity).toBe(0.1);
    expect(sanitized.cameraFov).toBe(100);
    expect(sanitized.cameraSmoothing).toBe(0);
    expect(sanitized.cameraZoom).toBe(3.0);
    expect(sanitized.pointerLockMode).toBe(DEFAULT_CAMERA_SETTINGS.pointerLockMode);
    expect(sanitized.mouseDragMode).toBe(DEFAULT_CAMERA_SETTINGS.mouseDragMode);
    expect(sanitized.invertCameraX).toBe(true);
    expect(sanitized.keyBindings.forward).toBe('KeyI');
    expect(sanitized.keyBindings.cameraDistance).toBe(DEFAULT_KEY_BINDINGS.cameraDistance);
  });

  it('12. Mouse drag fallback activates gracefully on iframe sandbox block, right/left modes & context menu work, and post-Esc cooldown does not permanently disable lock', async () => {
    // 12a. Sandbox iframe rejection
    const canvas = document.createElement('canvas');
    const mock = setupPointerLockMock(canvas, 'reject-sandbox');
    cleanups.push(() => mock.restore());

    const input = new InputManager();
    input.attach(canvas, {});
    cleanups.push(() => input.detach());

    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 50, clientY: 50 }));
    await Promise.resolve();
    await Promise.resolve();
    expect(input.getCameraStatus()).toBe('drag_fallback');

    // That very same click-drag already rotates the camera smoothly!
    window.dispatchEvent(makeMouseMove({ clientX: 90, clientY: 70, buttons: 1 }));
    const d1 = input.consumeLookDelta();
    expect(d1.mouseDx).toBeGreaterThan(0);
    expect(d1.mouseDy).toBeGreaterThan(0);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));

    // Right-drag mode blocks left-drag & blocks contextmenu on canvas
    input.configurePointer({ pointerLockMode: 'off', mouseDragMode: 'right', captureAllowed: true });
    expect(input.getCameraStatus()).toBe('drag_only');
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 10 }));
    window.dispatchEvent(makeMouseMove({ clientX: 80, clientY: 10, buttons: 1 }));
    expect(input.consumeLookDelta().mouseDx).toBe(0);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));

    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: 10, clientY: 10 }));
    window.dispatchEvent(makeMouseMove({ clientX: 60, clientY: 30, buttons: 2 }));
    expect(input.consumeLookDelta().mouseDx).toBeGreaterThan(0);
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));

    const ctxMenu = new MouseEvent('contextmenu', { cancelable: true });
    canvas.dispatchEvent(ctxMenu);
    expect(ctxMenu.defaultPrevented).toBe(true);

    // Left-drag mode preserves normal right-click context menu!
    input.configurePointer({ mouseDragMode: 'left' });
    const ctxAllowed = new MouseEvent('contextmenu', { cancelable: true });
    canvas.dispatchEvent(ctxAllowed);
    expect(ctxAllowed.defaultPrevented).toBe(false);

    // Menus/modals preserve normal context menu even in right-drag mode
    input.configurePointer({ mouseDragMode: 'right', captureAllowed: false, allowDragWhenUncapturable: false });
    const ctxInMenu = new MouseEvent('contextmenu', { cancelable: true });
    canvas.dispatchEvent(ctxInMenu);
    expect(ctxInMenu.defaultPrevented).toBe(false);

    input.detach();
    mock.restore();

    // 12b. Post-Esc Chrome cooldown error does NOT mark pointer lock permanently blocked
    const c2 = document.createElement('canvas');
    const cooldownMock = setupPointerLockMock(c2, 'reject-cooldown');
    cleanups.push(() => cooldownMock.restore());
    const in2 = new InputManager();
    in2.attach(c2, {});
    cleanups.push(() => in2.detach());
    in2.requestPointerLock();
    await Promise.resolve();
    await Promise.resolve();
    expect(in2.isPointerLockBlocked()).toBe(false);
  });

  it('Additional controls: V cycles third-person camera distances and Middle Mouse Button resets behind player along shortest arc', () => {
    const canvas = document.createElement('canvas');
    const onCycle = vi.fn();
    const onReset = vi.fn();
    const input = new InputManager();
    input.attach(canvas, { onCycleCameraDistance: onCycle, onCameraReset: onReset });
    cleanups.push(() => input.detach());

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
    expect(onCycle).toHaveBeenCalledTimes(1);

    const mmb = new MouseEvent('mousedown', { button: 1, cancelable: true });
    canvas.dispatchEvent(mmb);
    expect(mmb.defaultPrevented).toBe(true);
    expect(onReset).toHaveBeenCalledTimes(1);

    // Cycle presets full loop
    const cam = new CameraController();
    cam.setBaseZoom(CAMERA_DISTANCE_PRESETS[0]);
    expect(cam.cycleDistancePreset()).toBe(CAMERA_DISTANCE_PRESETS[1]);
    expect(cam.cycleDistancePreset()).toBe(CAMERA_DISTANCE_PRESETS[2]);
    expect(cam.cycleDistancePreset()).toBe(CAMERA_DISTANCE_PRESETS[3]);
    expect(cam.cycleDistancePreset()).toBe(CAMERA_DISTANCE_PRESETS[0]);

    // Reset behind player facing +X (actorYaw = PI/2 -> camera yaw should match -PI/2 mod 2PI)
    cam.targetYaw = Math.PI * 6 + 0.1; // spun 3 full revolutions
    cam.resetBehindActor(Math.PI / 2, 0.42);
    const angleDiff = Math.abs(cam.targetYaw - (Math.PI * 6 + 0.1));
    expect(angleDiff).toBeLessThanOrEqual(Math.PI + 1e-4); // took shortest arc, didn't unwind 3 spins!
    expect(Math.sin(cam.targetYaw)).toBeCloseTo(-1, 5); // camera looks (-sin, -cos) = (+1, 0) = +X!
  });

  it('13. Mobile touch controls allow simultaneous movement + look and auto-switch cleanly between touch & mouse', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager();
    const modes: ActiveInputMode[] = [];
    input.attach(canvas, { onControlStateChange: (_s, m) => modes.push(m) });
    cleanups.push(() => input.detach());

    // Simultaneous virtual joystick + right-side look delta
    input.touchMoveX = 0.6;
    input.touchMoveZ = 0.8;
    input.addTouchLookDelta(32, -14);
    expect(input.getActiveInputMode()).toBe('touch');
    expect(input.getCameraStatus()).toBe('touch');

    const tick = input.consumeTickInput(0.5);
    expect(tick.moveX).toBeCloseTo(0.6, 5);
    expect(tick.moveZ).toBeCloseTo(0.8, 5);
    const look = input.consumeLookDelta();
    expect(look.touchDx).toBe(32);
    expect(look.touchDy).toBe(-14);
    expect(look.mouseDx).toBe(0);

    // Using external mouse switches dynamically back to mouse without permanently disabling touch
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, clientX: 0, clientY: 0 }));
    expect(input.getActiveInputMode()).toBe('mouse');
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));

    input.triggerTouchJump(true);
    expect(input.getActiveInputMode()).toBe('touch');
    expect(input.consumeTickInput(0).jumpPressed).toBe(true);
  });

  it('14. Rotating the camera never corrupts recorded player orientation or previously recorded Afterimages', () => {
    const sim = new WorldSimulation(CAMPAIGN_LEVELS[0], { mode: 'campaign' });
    const initialYaw = sim.player.yaw;

    // Spin camera 360° while standing still -> character yaw MUST remain unchanged
    for (let t = 0; t < 30; t++) {
      sim.step({ ...createIdleInput(), cameraYaw: (t / 30) * Math.PI * 2 });
    }
    expect(sim.player.yaw).toBeCloseTo(initialYaw, 5);

    // Now walk straight north (-Z) at cameraYaw=0 and finish Loop 1 to create Afterimage 1
    for (let t = 0; t < 36; t++) {
      sim.step({ ...createIdleInput(), moveZ: 1, cameraYaw: 0 });
    }
    sim.finishLoopAndReset();
    const rec = sim.timelineManager.getAll()[0];
    expect(rec).toBeDefined();
    const recordedEndPos = { ...rec.frames[rec.frames.length - 1] };

    // Loop 2: spin the live camera aggressively while idle -> Afterimage 1 replays identically!
    for (let t = 0; t < 66; t++) {
      sim.step({ ...createIdleInput(), cameraYaw: t * 0.45 });
    }
    const ghost = Array.from(sim.afterimages.values())[0];
    expect(ghost.position.x).toBeCloseTo(recordedEndPos.x, 3);
    expect(ghost.position.z).toBeCloseTo(recordedEndPos.z, 3);
    expect(ghost.yaw).toBeCloseTo(recordedEndPos.yaw, 3);
  });

  it('16. Repeated attach/detach cycles across 15 level restarts leave zero duplicated event listeners', () => {
    const canvas = document.createElement('canvas');
    const mock = setupPointerLockMock(canvas, 'allow');
    cleanups.push(() => mock.restore());

    const winAdd = vi.spyOn(window, 'addEventListener');
    const winRem = vi.spyOn(window, 'removeEventListener');
    const docAdd = vi.spyOn(document, 'addEventListener');
    const docRem = vi.spyOn(document, 'removeEventListener');
    const elAdd = vi.spyOn(canvas, 'addEventListener');
    const elRem = vi.spyOn(canvas, 'removeEventListener');

    const onCycle = vi.fn();
    const input = new InputManager();
    for (let i = 0; i < 15; i++) {
      input.attach(canvas, { onCycleCameraDistance: onCycle });
      input.detach();
    }

    expect(winAdd.mock.calls.length).toBe(winRem.mock.calls.length);
    expect(docAdd.mock.calls.length).toBe(docRem.mock.calls.length);
    expect(elAdd.mock.calls.length).toBe(elRem.mock.calls.length);
    expect(canvas.style.cursor).toBe('');

    // Re-attach once and confirm hotkey fires EXACTLY once (never 16 times)
    input.attach(canvas, { onCycleCameraDistance: onCycle });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' }));
    expect(onCycle).toHaveBeenCalledTimes(1);
    input.detach();

    winAdd.mockRestore();
    winRem.mockRestore();
    docAdd.mockRestore();
    docRem.mockRestore();
    elAdd.mockRestore();
    elRem.mockRestore();
  });
});
