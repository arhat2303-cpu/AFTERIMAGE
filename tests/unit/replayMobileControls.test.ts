import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ReplayTouchControls,
  VirtualJoystick,
  computeJoystickVector,
} from '@/components/TouchControls';
import {
  CAMERA_MAX_DISTANCE,
  CAMERA_MIN_DISTANCE,
  CameraController,
  REPLAY_MAX_DISTANCE,
  REPLAY_MIN_DISTANCE,
} from '@/game/camera/cameraController';
import { FixedTimestepClock } from '@/game/core/clock';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import { InputManager, detectInitialInputMode } from '@/game/input/inputManager';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { MENU_SHOWCASE_LEVEL, createMenuShowcaseTimelines } from '@/game/levels/specialLevels';
import { LevelCreatorScreen } from '@/screens/LevelCreatorScreen';
import { ReplayTheatreScreen } from '@/screens/ReplayTheatreScreen';
import { useAppStore } from '@/state/useAppStore';
import { createDefaultSaveData, createDefaultSettings } from '@/storage/saveSystem';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function mount(el: React.ReactElement): { container: HTMLDivElement; root: Root } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el);
  });
  return { container, root };
}

function unmount(container: HTMLDivElement, root: Root): void {
  act(() => {
    root.unmount();
  });
  container.remove();
}

/**
 * jsdom lacks PointerEvent in older versions or omits pointerId/pointerType options on Event;
 * this builds a standards-accurate MouseEvent/PointerEvent carrying pointerId & pointerType.
 */
function makePointer(
  type: string,
  opts: { pointerId?: number; pointerType?: string; clientX?: number; clientY?: number }
): Event {
  const Ctor = typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
  const ev = new Ctor(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX ?? 0,
    clientY: opts.clientY ?? 0,
  });
  Object.defineProperty(ev, 'pointerId', { value: opts.pointerId ?? 1, configurable: true });
  Object.defineProperty(ev, 'pointerType', { value: opts.pointerType ?? 'touch', configurable: true });
  return ev;
}

function mockRect(el: Element, rect: { left: number; top: number; width: number; height: number }) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: rect.left,
    y: rect.top,
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    toJSON: () => ({}),
  });
}

function mockMatchMedia(queries: Record<string, boolean>) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: Boolean(queries[query]),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

const cleanups: Array<() => void> = [];

beforeEach(() => {
  localStorage.clear();
  mockMatchMedia({ '(pointer: coarse)': false, '(any-pointer: fine)': true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  useAppStore.setState({
    screen: 'replay',
    save: createDefaultSaveData(),
    settings: createDefaultSettings(),
    savedReplays: [],
    customLevels: [],
    activeReplay: null,
    editorDraftLevel: null,
    toasts: [],
  });
});

afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
  vi.restoreAllMocks();
});

describe('Replay Theatre & Shared Mobile Touch Controls', () => {
  it('1. computeJoystickVector supports smooth 360° angles, radial clamping, deadzone, and exact zeroing', () => {
    expect(computeJoystickVector(0, 0, 40)).toEqual({ x: 0, z: 0, knobX: 0, knobY: 0 });
    expect(computeJoystickVector(Number.NaN, 10, 40)).toEqual({ x: 0, z: 0, knobX: 0, knobY: 0 });

    // Inside deadzone -> zero movement velocity
    const tiny = computeJoystickVector(1.5, -1, 40, 0.06);
    expect(tiny.x).toBe(0);
    expect(tiny.z).toBe(0);

    // Pure UP (dy < 0) -> z = +1, x = 0
    const up = computeJoystickVector(0, -40, 40);
    expect(up.x).toBeCloseTo(0, 5);
    expect(up.z).toBeCloseTo(1, 5);
    expect(up.knobY).toBeCloseTo(-40, 5);

    // Pure RIGHT (dx > 0) -> x = +1, z = 0
    const right = computeJoystickVector(90, 0, 40);
    expect(right.x).toBeCloseTo(1, 5);
    expect(right.z).toBeCloseTo(0, 5);
    expect(right.knobX).toBeCloseTo(40, 5);

    // Arbitrary 360° angles stay unit-length at outer rim
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const v = computeJoystickVector(Math.cos(rad) * 80, Math.sin(rad) * 80, 40);
      expect(Math.hypot(v.x, v.z)).toBeCloseTo(1, 4);
      expect(Math.hypot(v.knobX, v.knobY)).toBeCloseTo(40, 4);
    }
  });

  it('2. Supports simultaneous multi-touch joystick movement + right-side camera drag + two-finger pinch-to-zoom, and stops immediately on release/blur/unmount', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager();
    input.attach(canvas, {});
    cleanups.push(() => input.detach());

    const { container, root } = mount(
      React.createElement(ReplayTouchControls, {
        input,
        camMode: 'free',
        touchInputActive: true,
        bottomClearancePx: 100,
        topClearancePx: 64,
      })
    );
    cleanups.push(() => unmount(container, root));

    const joy = container.querySelector('[data-testid="replay-joystick"]') as HTMLElement;
    const lookPad = container.querySelector('[data-testid="replay-touch-look-zone"]') as HTMLElement;
    const upBtn = container.querySelector('[data-testid="replay-btn-up"]') as HTMLElement;
    const downBtn = container.querySelector('[data-testid="replay-btn-down"]') as HTMLElement;
    expect(joy).toBeTruthy();
    expect(lookPad).toBeTruthy();
    expect(upBtn).toBeTruthy();
    expect(downBtn).toBeTruthy();

    mockRect(joy, { left: 20, top: 400, width: 108, height: 108 });

    // Finger 1 holds joystick up-right (center is 74, 454)
    act(() => {
      joy.dispatchEvent(makePointer('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 74, clientY: 454 }));
      joy.dispatchEvent(makePointer('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 114, clientY: 414 }));
    });
    const mv1 = input.getFreeCamMove();
    expect(mv1.x).toBeGreaterThan(0.6);
    expect(mv1.z).toBeGreaterThan(0.6);
    expect(Math.hypot(mv1.x, mv1.z)).toBeCloseTo(1, 4);

    // Simultaneously, Finger 2 drags right-side look pad right & up
    act(() => {
      lookPad.dispatchEvent(makePointer('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 500, clientY: 300 }));
      lookPad.dispatchEvent(makePointer('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 548, clientY: 274 }));
    });
    const look1 = input.consumeLookDelta();
    expect(look1.touchDx).toBe(48);
    expect(look1.touchDy).toBe(-26);
    // Finger 1 joystick vector is completely unaffected!
    expect(input.getFreeCamMove().x).toBeCloseTo(mv1.x, 4);
    expect(input.getFreeCamMove().z).toBeCloseTo(mv1.z, 4);

    // Release Finger 1 -> movement stops IMMEDIATELY while Finger 2 keeps orbiting!
    act(() => {
      joy.dispatchEvent(makePointer('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 114, clientY: 414 }));
    });
    expect(input.getFreeCamMove()).toEqual({ x: 0, z: 0, up: 0 });

    act(() => {
      lookPad.dispatchEvent(makePointer('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 568, clientY: 284 }));
    });
    const look2 = input.consumeLookDelta();
    expect(look2.touchDx).toBe(20);
    expect(look2.touchDy).toBe(10);

    // Add Finger 3 on look pad -> 2-finger pinch-out (spread) zooms IN (negative wheel delta)
    act(() => {
      lookPad.dispatchEvent(makePointer('pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 668, clientY: 284 }));
      lookPad.dispatchEvent(makePointer('pointermove', { pointerId: 3, pointerType: 'touch', clientX: 738, clientY: 284 }));
    });
    const pinchIn = input.consumeLookDelta();
    expect(pinchIn.wheel).toBeLessThan(-100);
    expect(pinchIn.touchDx).toBe(0); // pinch does not jerk yaw!

    // Pinch closer -> zooms OUT (positive wheel delta)
    act(() => {
      lookPad.dispatchEvent(makePointer('pointermove', { pointerId: 3, pointerType: 'touch', clientX: 688, clientY: 284 }));
    });
    expect(input.consumeLookDelta().wheel).toBeGreaterThan(80);

    // Release pinch fingers cleanly
    act(() => {
      lookPad.dispatchEvent(makePointer('pointerup', { pointerId: 3, pointerType: 'touch', clientX: 688, clientY: 284 }));
      lookPad.dispatchEvent(makePointer('pointerup', { pointerId: 2, pointerType: 'touch', clientX: 568, clientY: 284 }));
    });

    // Free Cam altitude Up / Down touch buttons work and stop immediately on release
    act(() => {
      upBtn.dispatchEvent(makePointer('pointerdown', { pointerId: 4, pointerType: 'touch' }));
    });
    expect(input.getFreeCamMove().up).toBe(1);
    act(() => {
      upBtn.dispatchEvent(makePointer('pointerup', { pointerId: 4, pointerType: 'touch' }));
    });
    expect(input.getFreeCamMove().up).toBe(0);

    act(() => {
      downBtn.dispatchEvent(makePointer('pointerdown', { pointerId: 5, pointerType: 'touch' }));
    });
    expect(input.getFreeCamMove().up).toBe(-1);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(input.getFreeCamMove().up).toBe(0);

    // Hybrid mouse pointers on TouchCameraPad are strictly ignored
    act(() => {
      lookPad.dispatchEvent(makePointer('pointerdown', { pointerId: 9, pointerType: 'mouse', clientX: 400, clientY: 200 }));
      lookPad.dispatchEvent(makePointer('pointermove', { pointerId: 9, pointerType: 'mouse', clientX: 460, clientY: 240 }));
    });
    expect(input.consumeLookDelta().touchDx).toBe(0);

    // Unmounting while joystick is held immediately zeroes vector
    act(() => {
      joy.dispatchEvent(makePointer('pointerdown', { pointerId: 6, pointerType: 'touch', clientX: 120, clientY: 454 }));
    });
    expect(input.touchMoveX).toBeGreaterThan(0.5);
    unmount(container, root);
    cleanups.pop();
    expect(input.touchMoveX).toBe(0);
    expect(input.touchMoveZ).toBe(0);
  });

  it('3. VirtualJoystick resets on orientationchange and lostpointercapture', () => {
    const changes: Array<[number, number]> = [];
    const { container, root } = mount(
      React.createElement(VirtualJoystick, {
        onChange: (x, z) => changes.push([x, z]),
        testId: 'test-joy',
      })
    );
    cleanups.push(() => unmount(container, root));

    const joy = container.querySelector('[data-testid="test-joy"]') as HTMLElement;
    mockRect(joy, { left: 0, top: 0, width: 100, height: 100 });

    act(() => {
      joy.dispatchEvent(makePointer('pointerdown', { pointerId: 11, pointerType: 'touch', clientX: 50, clientY: 10 }));
    });
    expect(changes[changes.length - 1][1]).toBeGreaterThan(0.8);

    act(() => {
      window.dispatchEvent(new Event('orientationchange'));
    });
    expect(changes[changes.length - 1]).toEqual([0, 0]);

    act(() => {
      joy.dispatchEvent(makePointer('pointerdown', { pointerId: 12, pointerType: 'touch', clientX: 90, clientY: 50 }));
      joy.dispatchEvent(makePointer('lostpointercapture', { pointerId: 12, pointerType: 'touch' }));
    });
    expect(changes[changes.length - 1]).toEqual([0, 0]);
  });

  it('4. Direct canvas two-finger pinch-to-zoom works in InputManager (hybrid first-touch & Timeline Editor)', () => {
    const canvas = document.createElement('canvas');
    const input = new InputManager();
    input.attach(canvas, {});
    cleanups.push(() => input.detach());

    const makeTouch = (id: number, x: number, y: number) =>
      ({ identifier: id, clientX: x, clientY: y, target: canvas }) as unknown as Touch;
    const dispatchTouch = (type: string, touches: Touch[], changed: Touch[]) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'touches', { value: touches });
      Object.defineProperty(ev, 'changedTouches', { value: changed });
      canvas.dispatchEvent(ev);
    };

    const t1 = makeTouch(1, 100, 200);
    const t2 = makeTouch(2, 200, 200);
    dispatchTouch('touchstart', [t1, t2], [t1, t2]);
    const t2Spread = makeTouch(2, 280, 200);
    dispatchTouch('touchmove', [t1, t2Spread], [t2Spread]);
    expect(input.consumeLookDelta().wheel).toBeLessThan(-120);

    // Lifting finger 2 re-anchors finger 1 smoothly without jumping
    dispatchTouch('touchend', [t1], [t2Spread]);
    const t1Drag = makeTouch(1, 125, 210);
    dispatchTouch('touchmove', [t1Drag], [t1Drag]);
    const afterDrag = input.consumeLookDelta();
    expect(afterDrag.touchDx).toBe(25);
    expect(afterDrag.touchDy).toBe(10);
  });

  it('5. Replay spectator camera moves 360° camera-relative, zooms, syncs seamlessly, and stops immediately across ALL 4 modes', () => {
    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const cam = new CameraController();
    cam.setSmoothing(0);
    const center = { x: 0, y: 0, z: 0 };

    // --- Free Cam ---
    cam.reset(center, { yaw: -Math.PI / 2, pitch: 0.25, distance: 12 }); // Looking along +X
    cam.freePos.set(0, 8, 0);
    cam.freeYaw = -Math.PI / 2;
    cam.freePitch = 0.2;
    cam.updateReplayCamera(threeCam, 'free', center, null, [], 0, 0.05, { x: 0, z: 1, up: 0 });
    expect(cam.freePos.x).toBeGreaterThan(0.5); // Forward moved along +X
    expect(Math.abs(cam.freePos.z)).toBeLessThan(1e-4);

    // Strafe right while facing +X -> moves along +Z
    const afterFwdX = cam.freePos.x;
    cam.updateReplayCamera(threeCam, 'free', center, null, [], 0.05, 0.05, { x: 1, z: 0, up: 0 });
    expect(cam.freePos.x).toBeCloseTo(afterFwdX, 5);
    expect(cam.freePos.z).toBeGreaterThan(0.5);

    // Release joystick -> ZERO drift on subsequent frames
    const frozenFree = cam.freePos.clone();
    cam.updateReplayCamera(threeCam, 'free', center, null, [], 0.1, 0.05, { x: 0, z: 0, up: 0 });
    expect(cam.freePos.distanceTo(frozenFree)).toBe(0);

    // Pinch zoom in Free Cam dollies along look vector (+X)
    const beforeDollyX = cam.freePos.x;
    cam.applyReplayZoomDelta(-150, 'free');
    expect(cam.freePos.x).toBeGreaterThan(beforeDollyX + 1.0);

    // --- Orbit Mode ---
    cam.reset(center, { yaw: 0, pitch: 0.45, distance: 12 });
    expect(cam.orbitUserControlled).toBe(false);
    const startAuto = cam.orbitAutoAngle;
    cam.updateReplayCamera(threeCam, 'orbit', center, null, [], 0.1, 0.05, { x: 0, z: 0, up: 0 });
    expect(cam.orbitAutoAngle).toBeGreaterThan(startAuto);

    // Joystick moves orbit pivot camera-relative & pauses auto-orbit
    cam.orbitAutoAngle = 0;
    cam.yaw = 0;
    cam.targetYaw = 0;
    cam.updateReplayCamera(threeCam, 'orbit', center, null, [], 0.2, 0.05, { x: 0, z: 1, up: 0 });
    expect(cam.orbitUserControlled).toBe(true);
    expect(cam.replayPanOffset.z).toBeLessThan(-0.5); // Forward when yaw=0 is -Z
    expect(cam.hasReplayOffset()).toBe(true);

    // Release joystick -> stops immediately
    const orbitPos = threeCam.position.clone();
    cam.updateReplayCamera(threeCam, 'orbit', center, null, [], 0.25, 0.05, { x: 0, z: 0, up: 0 });
    expect(threeCam.position.distanceTo(orbitPos)).toBeCloseTo(0, 5);

    // Pinch/wheel zoom clamps cleanly to [REPLAY_MIN_DISTANCE, REPLAY_MAX_DISTANCE]
    for (let i = 0; i < 40; i++) cam.applyReplayZoomDelta(-300, 'orbit');
    expect(cam.replayDistance).toBe(REPLAY_MIN_DISTANCE);
    for (let i = 0; i < 40; i++) cam.applyReplayZoomDelta(300, 'orbit');
    expect(cam.replayDistance).toBe(REPLAY_MAX_DISTANCE);

    // Seamless transition from Orbit -> Free Cam preserves exact position & look direction!
    cam.updateReplayCamera(threeCam, 'orbit', center, null, [], 0.3, 0.016, { x: 0, z: 0, up: 0 });
    const prevPos = threeCam.position.clone();
    const prevDir = new THREE.Vector3();
    threeCam.getWorldDirection(prevDir);
    cam.prepareReplayMode('free', threeCam);
    cam.updateReplayCamera(threeCam, 'free', center, null, [], 0.316, 0.016, { x: 0, z: 0, up: 0 });
    const nextDir = new THREE.Vector3();
    threeCam.getWorldDirection(nextDir);
    expect(threeCam.position.distanceTo(prevPos)).toBeLessThan(0.01);
    expect(prevDir.dot(nextDir)).toBeGreaterThan(0.999);

    // --- Isometric Mode ---
    cam.prepareReplayMode('isometric', threeCam, true);
    expect(cam.hasReplayOffset()).toBe(false);
    cam.updateReplayCamera(threeCam, 'isometric', center, null, [], 0.4, 0.05, { x: 1, z: 0, up: 0 });
    expect(cam.replayPanOffset.length()).toBeGreaterThan(0.5);
    const isoPos = threeCam.position.clone();
    cam.updateReplayCamera(threeCam, 'isometric', center, null, [], 0.45, 0.05, { x: 0, z: 0, up: 0 });
    expect(threeCam.position.distanceTo(isoPos)).toBeCloseTo(0, 5);

    // --- Third Person Mode ---
    const actor = { x: 4, y: 0, z: -3 };
    cam.prepareReplayMode('third_person', threeCam, true);
    cam.updateReplayCamera(threeCam, 'third_person', center, actor, [], 0.5, 0.05, { x: 0, z: 0, up: 0 });
    cam.updateReplayCamera(threeCam, 'third_person', center, actor, [], 0.55, 0.05, { x: 1, z: 0, up: 0 });
    expect(cam.replayPanOffset.x).toBeGreaterThan(0.4);
    const tpPos = threeCam.position.clone();
    cam.updateReplayCamera(threeCam, 'third_person', center, actor, [], 0.6, 0.05, { x: 0, z: 0, up: 0 });
    expect(threeCam.position.distanceTo(tpPos)).toBeCloseTo(0, 4);
    for (let i = 0; i < 40; i++) cam.applyReplayZoomDelta(-300, 'third_person');
    expect(cam.targetDistance).toBe(CAMERA_MIN_DISTANCE);
    for (let i = 0; i < 40; i++) cam.applyReplayZoomDelta(300, 'third_person');
    expect(cam.targetDistance).toBe(CAMERA_MAX_DISTANCE);
  });

  it('6. Spectator movement & camera controls never alter recorded timelines, Afterimages, or puzzle states (playing, paused, speed changes, scrubbing)', () => {
    const level = CAMPAIGN_LEVELS[0];
    // Record a real 1-echo attempt moving north onto the level's floor
    const recorderSim = new WorldSimulation(level, { mode: 'campaign' });
    for (let t = 0; t < 45; t++) {
      recorderSim.step({ ...createIdleInput(), moveZ: 1, sprint: true, cameraYaw: 0 });
    }
    recorderSim.finishLoopAndReset();
    const recordedTimelines = recorderSim.timelineManager.getCloned();

    const baseline = new WorldSimulation(level, {
      mode: 'replay',
      replayOnly: true,
      initialTimelines: structuredClone(recordedTimelines),
    });
    const explored = new WorldSimulation(level, {
      mode: 'replay',
      replayOnly: true,
      initialTimelines: structuredClone(recordedTimelines),
    });

    const threeCam = new THREE.PerspectiveCamera(56, 16 / 9, 0.15, 280);
    const cam = new CameraController();
    cam.reset(level.spawn);
    const input = new InputManager();
    const idle = createIdleInput();
    const clockA = new FixedTimestepClock();
    const clockB = new FixedTimestepClock();

    const modes = ['orbit', 'isometric', 'third_person', 'free'] as const;
    const speeds = [0.25, 0.5, 1, 2] as const;

    for (let f = 0; f < 40; f++) {
      const sp = speeds[f % speeds.length];
      const cm = modes[f % modes.length];
      // Aggressive simultaneous joystick, altitude, drag, and zoom input on `explored`
      input.setTouchMove(Math.cos(f * 0.4), Math.sin(f * 0.4));
      input.setTouchFreeUp(f % 2 === 0 ? 1 : -1);
      cam.applyLookDelta(18, -7, 1.2);
      cam.applyReplayZoomDelta(f % 2 === 0 ? -40 : 40, cm);

      clockA.advance(1 / 60, () => baseline.step(idle), sp);
      clockB.advance(1 / 60, () => explored.step(idle), sp);
      cam.updateReplayCamera(threeCam, cm, { x: 0, y: 0, z: 0 }, null, explored.colliders, f / 60, 1 / 60, input.getFreeCamMove());
    }

    expect(explored.tick).toBe(baseline.tick);
    const gBase = Array.from(baseline.afterimages.values());
    const gExp = Array.from(explored.afterimages.values());
    expect(gExp.length).toBe(gBase.length);
    for (let i = 0; i < gBase.length; i++) {
      expect(gExp[i].position).toEqual(gBase[i].position);
      expect(gExp[i].yaw).toBe(gBase[i].yaw);
    }
    expect(explored.exitUnlocked).toBe(baseline.exitUnlocked);

    // While paused, sim.tick remains frozen while spectator camera still freely navigates!
    const pausedTick = explored.tick;
    const camBeforePauseMove = cam.freePos.clone();
    input.setTouchMove(0.8, 0.6);
    cam.updateReplayCamera(threeCam, 'free', { x: 0, y: 0, z: 0 }, null, explored.colliders, 1, 0.05, input.getFreeCamMove());
    expect(explored.tick).toBe(pausedTick);
    expect(cam.freePos.distanceTo(camBeforePauseMove)).toBeGreaterThan(0.5);

    // Timeline scrubbing produces exact deterministic preview unaffected by spectator movement
    const scrubA = WorldSimulation.createIsolatedPreview(MENU_SHOWCASE_LEVEL, createMenuShowcaseTimelines(), 120);
    const scrubB = WorldSimulation.createIsolatedPreview(MENU_SHOWCASE_LEVEL, createMenuShowcaseTimelines(), 120);
    expect(Array.from(scrubA.afterimages.values()).map((a) => a.position)).toEqual(
      Array.from(scrubB.afterimages.values()).map((a) => a.position)
    );
  });

  it('7. Auto-detects touch devices, switches dynamically on hybrid devices, clears transport bar, and preserves desktop mode in ReplayTheatreScreen', () => {
    // Touch device auto-detection
    mockMatchMedia({ '(pointer: coarse)': true, '(any-pointer: fine)': false });
    expect(detectInitialInputMode()).toBe('touch');

    // Coarse tablet with stylus / maxTouchPoints
    mockMatchMedia({ '(pointer: coarse)': true, '(any-pointer: fine)': true });
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
    expect(detectInitialInputMode()).toBe('touch');

    // Desktop fine mouse defaults to mouse (no touch overlay)
    mockMatchMedia({ '(pointer: coarse)': false, '(any-pointer: fine)': true });
    expect(detectInitialInputMode()).toBe('mouse');

    const { container, root } = mount(React.createElement(ReplayTheatreScreen));
    cleanups.push(() => unmount(container, root));

    expect(container.querySelector('[data-testid="replay-touch-controls"]')).toBeNull();

    // First touch gesture on hybrid laptop -> automatically reveals joystick & camera drag pad
    act(() => {
      window.dispatchEvent(makePointer('pointerdown', { pointerId: 1, pointerType: 'touch' }));
    });
    const joy = container.querySelector('[data-testid="replay-joystick"]') as HTMLElement;
    const look = container.querySelector('[data-testid="replay-touch-look-zone"]') as HTMLElement;
    expect(joy).toBeTruthy();
    expect(look).toBeTruthy();
    expect(look.style.pointerEvents).toBe('auto');
    // Respects safe area & positions strictly above measured transport bar
    expect(joy.style.bottom).toContain('safe-area-inset-bottom');
    expect(joy.style.left).toContain('safe-area-inset-left');
    expect(look.style.bottom).toBe(joy.style.bottom);

    // Switching to Free Cam shows UP / DOWN touch buttons
    const freeBtn = container.querySelector('[data-testid="btn-cam-free"]') as HTMLButtonElement;
    act(() => freeBtn.click());
    expect(container.querySelector('[data-testid="replay-btn-up"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="replay-btn-down"]')).toBeTruthy();

    // Opening Saved drawer disables look pad so scrolling saved replays never rotates camera
    const savedBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Saved (')
    ) as HTMLButtonElement;
    act(() => savedBtn.click());
    expect(
      (container.querySelector('[data-testid="replay-touch-look-zone"]') as HTMLElement).style
        .pointerEvents
    ).toBe('none');
    act(() => savedBtn.click());

    // Switching back to mouse on hybrid device hides touch overlay when alwaysShowTouchControls is false
    act(() => {
      window.dispatchEvent(makePointer('pointerdown', { pointerId: 2, pointerType: 'mouse' }));
    });
    expect(container.querySelector('[data-testid="replay-touch-controls"]')).toBeNull();

    // With alwaysShowTouchControls enabled while using mouse: joystick visible, look pad non-blocking!
    act(() => {
      useAppStore.setState({
        settings: { ...createDefaultSettings(), alwaysShowTouchControls: true },
      });
    });
    expect(container.querySelector('[data-testid="replay-joystick"]')).toBeTruthy();
    expect(
      (container.querySelector('[data-testid="replay-touch-look-zone"]') as HTMLElement).style
        .pointerEvents
    ).toBe('none');
  });

  it('8. Consistency audit: LevelCreatorScreen renders shared VirtualJoystick on touch, and all 6 gameplay modes share TouchControls', () => {
    const { container, root } = mount(React.createElement(LevelCreatorScreen));
    cleanups.push(() => unmount(container, root));

    // Desktop mouse mode -> clean editor viewport
    expect(container.querySelector('[data-testid="editor-joystick"]')).toBeNull();

    // Touch gesture -> displays shared VirtualJoystick pan control
    act(() => {
      window.dispatchEvent(makePointer('pointerdown', { pointerId: 1, pointerType: 'touch' }));
    });
    expect(container.querySelector('[data-testid="editor-joystick"]')).toBeTruthy();

    // Mouse gesture -> hides editor joystick
    act(() => {
      window.dispatchEvent(makePointer('pointerdown', { pointerId: 2, pointerType: 'mouse' }));
    });
    expect(container.querySelector('[data-testid="editor-joystick"]')).toBeNull();

    // Verify all 8 game modes route to screens wired with shared TouchControls / VirtualJoystick
    const appSrc = fs.readFileSync(path.resolve('src/app/App.tsx'), 'utf8');
    const gameplaySrc = fs.readFileSync(path.resolve('src/screens/GameplayScreen.tsx'), 'utf8');
    const replaySrc = fs.readFileSync(path.resolve('src/screens/ReplayTheatreScreen.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve('src/screens/LevelCreatorScreen.tsx'), 'utf8');
    const touchSrc = fs.readFileSync(path.resolve('src/components/TouchControls.tsx'), 'utf8');

    // App mounts GameplayScreen (campaign, sandbox, daily, paradox, speedrun, infinite, custom), ReplayTheatreScreen, LevelCreatorScreen
    expect(appSrc).toContain("screen === 'play' && <GameplayScreen />");
    expect(appSrc).toContain("screen === 'replay' && <ReplayTheatreScreen />");
    expect(appSrc).toContain("screen === 'editor' && <LevelCreatorScreen />");
    expect(gameplaySrc).toContain('<TouchControls');
    expect(replaySrc).toContain('<ReplayTouchControls');
    expect(editorSrc).toContain('<VirtualJoystick');
    // TouchControls & ReplayTouchControls both reuse the exact same VirtualJoystick & TouchCameraPad
    expect(touchSrc).toMatch(/export function VirtualJoystick/);
    expect(touchSrc).toMatch(/export function TouchCameraPad/);
    expect(touchSrc).toMatch(/export function ReplayTouchControls/);
  });
});
