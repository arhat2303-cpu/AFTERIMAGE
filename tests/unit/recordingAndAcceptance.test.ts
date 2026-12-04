import { describe, expect, it } from 'vitest';
import { FixedTimestepClock } from '@/game/core/clock';
import { SIM_HZ } from '@/game/core/constants';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { InputState, LevelDefinition } from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { baseLevel } from '@/game/levels/schema';

function walkTo(
  sim: WorldSimulation,
  tx: number,
  tz: number,
  options: { maxTicks?: number; sprint?: boolean; tolerance?: number } = {}
): boolean {
  const maxTicks = options.maxTicks ?? 600;
  const sprint = options.sprint ?? true;
  const tol = options.tolerance ?? 0.25;

  for (let i = 0; i < maxTicks; i++) {
    const dx = tx - sim.player.position.x;
    const dz = tz - sim.player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= tol) return true;

    const input: InputState = {
      ...createIdleInput(),
      moveX: dx / dist,
      moveZ: -dz / dist,
      sprint: sprint && dist > 1.2,
    };
    sim.step(input);
    if (sim.completed) return true;
  }
  return Math.hypot(tx - sim.player.position.x, tz - sim.player.position.z) <= tol;
}

function waitTicks(sim: WorldSimulation, ticks: number): void {
  const idle = createIdleInput();
  for (let i = 0; i < ticks; i++) {
    sim.step(idle);
    if (sim.completed) return;
  }
}

function pressInteract(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), interactPressed: true, interactHeld: true });
}

function pressGrab(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), grabPressed: true });
}

describe('AFTERIMAGE Critical Acceptance Tests (A–G)', () => {
  // ---------------------------------------------------------------------------
  // TEST A: Pressure plate hold by Afterimage opens door for live player
  // ---------------------------------------------------------------------------
  it('Test A: Single Afterimage holds pressure plate, unlocks door, and live player solves Level 01', () => {
    const lvl1 = CAMPAIGN_LEVELS[0];
    const sim = new WorldSimulation(lvl1, { mode: 'campaign' });

    expect(sim.getSignal('plate_a')).toBe(false);
    expect(sim.exitUnlocked).toBe(false);

    // Loop 1: walk onto Plate A (-6.2, 3.2) and finish recording
    expect(walkTo(sim, -6.2, 3.2)).toBe(true);
    waitTicks(sim, 15);
    expect(sim.getSignal('plate_a')).toBe(true);

    const { saved } = sim.finishLoopAndReset();
    expect(saved).not.toBeNull();
    expect(sim.timelineManager.getAll()).toHaveLength(1);
    expect(sim.tick).toBe(0);
    expect(sim.getSignal('plate_a')).toBe(false);

    // Loop 2: walk near door, wait for Echo 01 to hold plate, then enter exit portal
    expect(walkTo(sim, 0, -1.0)).toBe(true);
    let doorOpened = false;
    for (let t = 0; t < 400; t++) {
      sim.step(createIdleInput());
      if (sim.getSignal('plate_a') && (sim.doors.get('door_01')?.progress ?? 0) > 0.85) {
        doorOpened = true;
        break;
      }
    }
    expect(doorOpened).toBe(true);
    expect(sim.exitUnlocked).toBe(true);

    expect(walkTo(sim, 0, -8.0)).toBe(true);
    expect(sim.completed).toBe(true);
    expect(sim.conflicts).toHaveLength(0);
  });

  // ---------------------------------------------------------------------------
  // TEST B: Overlapping Afterimages are non-blocking and share exact positions
  // ---------------------------------------------------------------------------
  it('Test B: Overlapping Afterimages occupy the same plate simultaneously without blocking each other or live player', () => {
    const level: LevelDefinition = baseLevel({
      id: 'test_overlap',
      name: 'Overlap Arena',
      worldId: 'vault',
      worldName: 'Vault',
      subtitle: 'Test',
      objective: 'Overlap',
      spawn: { x: 0, y: 0, z: 5 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -8 }, condition: { op: 'SIGNAL', targetId: 'p1' } },
      blocks: [
        { id: 'f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 18, y: 1, z: 18 }, material: 'porcelain' },
      ],
      plates: [
        { id: 'p1', position: { x: 0, y: 0, z: 0 }, size: 2.2, color: '#22D3EE' },
      ],
    });

    const sim = new WorldSimulation(level, { mode: 'campaign' });

    // Record 3 identical timelines walking to (0, 0) and stopping to settle
    for (let i = 0; i < 3; i++) {
      expect(walkTo(sim, 0, 0, { tolerance: 0.12, sprint: false })).toBe(true);
      waitTicks(sim, 25);
      sim.finishLoopAndReset();
    }

    // In Loop 4, live player also walks directly onto (0, 0) where all 3 ghosts converge
    expect(walkTo(sim, 0, 0, { tolerance: 0.12, sprint: false })).toBe(true);
    waitTicks(sim, 200);

    const actors = Array.from(sim.afterimages.values());
    expect(actors).toHaveLength(3);
    // All 3 echoes settle on the exact same overlapping coordinates without pushing each other apart
    for (const a of actors) {
      expect(a.position.x).toBeCloseTo(actors[0].position.x, 2);
      expect(a.position.z).toBeCloseTo(actors[0].position.z, 2);
      expect(Math.hypot(a.position.x, a.position.z)).toBeLessThan(0.9);
    }
    expect(sim.plates.get('p1')?.occupants).toBe(4);
    expect(sim.getSignal('p1')).toBe(true);

    // Live player passes smoothly right through the stacked ghosts to exit
    expect(walkTo(sim, 0, -8.0)).toBe(true);
    expect(sim.completed).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // TEST C: Exact-tick interaction event replay fires once per loop
  // ---------------------------------------------------------------------------
  it('Test C: Recorded toggle switch fires strictly once per loop at its exact recorded tick without double-toggling', () => {
    const level: LevelDefinition = baseLevel({
      id: 'test_switch_once',
      name: 'Toggle Precision',
      worldId: 'vault',
      worldName: 'Vault',
      subtitle: 'Test',
      objective: 'Toggle once',
      spawn: { x: 0, y: 0, z: 3 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -8 }, condition: { op: 'SIGNAL', targetId: 'sw1' } },
      blocks: [
        { id: 'f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 18, y: 1, z: 18 }, material: 'porcelain' },
      ],
      switches: [
        { id: 'sw1', kind: 'toggle', position: { x: 0, y: 0, z: 1 }, color: '#8B5CF6', initialState: false },
      ],
    });

    const sim = new WorldSimulation(level, { mode: 'campaign' });
    expect(walkTo(sim, 0, 1.8)).toBe(true);
    pressInteract(sim);
    const recordedTick = sim.tick;
    expect(sim.getSignal('sw1')).toBe(true);
    waitTicks(sim, 20);

    const { saved } = sim.finishLoopAndReset();
    expect(saved?.events.filter((e) => e.type === 'interact_switch')).toHaveLength(1);
    expect(saved?.events.find((e) => e.type === 'interact_switch')?.tick).toBe(recordedTick);

    for (let loop = 0; loop < 5; loop++) {
      let toggleTransitions = 0;
      let flippedTick = -1;
      let prev = sim.getSignal('sw1');
      expect(prev).toBe(false);

      for (let t = 1; t <= recordedTick + 60; t++) {
        sim.step(createIdleInput());
        const cur = sim.getSignal('sw1');
        if (cur !== prev) {
          toggleTransitions++;
          flippedTick = sim.tick;
          prev = cur;
        }
      }
      expect(toggleTransitions).toBe(1);
      expect(flippedTick).toBe(recordedTick);
      expect(sim.getSignal('sw1')).toBe(true);
      sim.resetWorld(false);
    }
  });

  // ---------------------------------------------------------------------------
  // TEST D: Delay-shifting moves pose & interaction events together
  // ---------------------------------------------------------------------------
  it('Test D: Shifting timeline start delay shifts both movement and switch events together and keeps pre-delay echo in standby', () => {
    const level: LevelDefinition = baseLevel({
      id: 'test_delay',
      name: 'Delay Lab',
      worldId: 'vault',
      worldName: 'Vault',
      subtitle: 'Test',
      objective: 'Delay shift',
      spawn: { x: 0, y: 0, z: 4 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -8 }, condition: { op: 'AND', inputs: ['p1', 'sw1'] } },
      blocks: [
        { id: 'f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 18, y: 1, z: 18 }, material: 'porcelain' },
      ],
      plates: [{ id: 'p1', position: { x: 0, y: 0, z: 4 }, size: 2.2 }],
      switches: [{ id: 'sw1', kind: 'toggle', position: { x: 0, y: 0, z: 2.8 } }],
    });

    const sim = new WorldSimulation(level, { mode: 'campaign' });
    waitTicks(sim, 10);
    pressInteract(sim);
    const origEventTick = sim.tick;
    waitTicks(sim, 10);

    const { saved } = sim.finishLoopAndReset();
    expect(saved).not.toBeNull();

    const delayTicks = 120;
    sim.timelineManager.setDelayTicks(saved!.id, delayTicks);
    sim.resetWorld(false);

    // Move live player off spawn plate so only Afterimage can trigger p1
    expect(walkTo(sim, 5.5, 4.0, { maxTicks: 80 })).toBe(true);
    expect(sim.tick).toBeLessThan(delayTicks);

    // Before delay elapses: Afterimage is in standby and does NOT trigger plate or switch
    const actorBefore = sim.afterimages.get(saved!.id);
    expect(actorBefore?.standby).toBe(true);
    expect(sim.getSignal('p1')).toBe(false);
    expect(sim.getSignal('sw1')).toBe(false);

    while (sim.tick < delayTicks + origEventTick - 1) {
      sim.step(createIdleInput());
    }
    expect(sim.afterimages.get(saved!.id)?.standby).toBe(false);
    expect(sim.getSignal('p1')).toBe(true);
    expect(sim.getSignal('sw1')).toBe(false);

    sim.step(createIdleInput());
    expect(sim.tick).toBe(delayTicks + origEventTick);
    expect(sim.getSignal('sw1')).toBe(true);

    sim.timelineManager.restoreOriginalTiming(saved!.id);
    expect(sim.timelineManager.getById(saved!.id)?.delayTicks).toBe(0);
  });

  // ---------------------------------------------------------------------------
  // TEST E: Deterministic conflict handling without teleporting objects
  // ---------------------------------------------------------------------------
  it('Test E: Simultaneous object grab logs OBJECT_ALREADY_HELD conflict without teleporting object from owner', () => {
    const level: LevelDefinition = baseLevel({
      id: 'test_conflict_cube',
      name: 'Single Owner',
      worldId: 'vault',
      worldName: 'Vault',
      subtitle: 'Test',
      objective: 'Conflict',
      spawn: { x: 0, y: 0, z: 4 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -8 }, condition: { op: 'AND', inputs: [] } },
      blocks: [
        { id: 'f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 18, y: 1, z: 18 }, material: 'porcelain' },
      ],
      items: [{ id: 'cube_shared', kind: 'energy_cube', position: { x: 0, y: 0.5, z: 2.5 } }],
    });

    const sim = new WorldSimulation(level, { mode: 'campaign' });

    // Loop 1: Echo 1 grabs cube_shared and carries it to (-6, 2.5)
    expect(walkTo(sim, 0, 3.3)).toBe(true);
    pressGrab(sim);
    expect(sim.player.carryingId).toBe('cube_shared');
    expect(walkTo(sim, -6, 2.5)).toBe(true);
    const { saved: tl1 } = sim.finishLoopAndReset();

    // Disable Echo 1 temporarily so Echo 2 also records grabbing cube_shared at the exact same tick
    sim.timelineManager.setEnabled(tl1!.id, false);
    sim.resetWorld(false);
    expect(walkTo(sim, 0, 3.3)).toBe(true);
    pressGrab(sim);
    expect(sim.player.carryingId).toBe('cube_shared');
    expect(walkTo(sim, 6, 2.5)).toBe(true);
    const { saved: tl2 } = sim.finishLoopAndReset();

    // Enable BOTH timelines — deterministic priority gives ownership to Echo 1
    sim.timelineManager.setEnabled(tl1!.id, true);
    sim.resetWorld(false);
    waitTicks(sim, 240);

    const cube = sim.items.get('cube_shared')!;
    expect(cube.ownerId).toBe(tl1!.id);
    expect(cube.position.x).toBeLessThan(-4.5);

    const conflict = sim.conflicts.find((c) => c.code === 'OBJECT_ALREADY_HELD');
    expect(conflict).toBeDefined();
    expect(conflict?.timelineId).toBe(tl2!.id);

    const scanned = WorldSimulation.scanTimelineConflicts(level, sim.timelineManager.getAll());
    expect(scanned.some((c) => c.code === 'OBJECT_ALREADY_HELD')).toBe(true);
  });

  it('Test E2: Simultaneous toggle on the same switch at the same tick logs SIMULTANEOUS_TOGGLE deterministically', () => {
    const level: LevelDefinition = baseLevel({
      id: 'test_conflict_toggle',
      name: 'Toggle Conflict',
      worldId: 'vault',
      worldName: 'Vault',
      subtitle: 'Test',
      objective: 'Toggle conflict',
      spawn: { x: 0, y: 0, z: 2.2 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -8 }, condition: { op: 'SIGNAL', targetId: 'sw' } },
      blocks: [
        { id: 'f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 16, y: 1, z: 16 }, material: 'porcelain' },
      ],
      switches: [{ id: 'sw', kind: 'toggle', position: { x: 0, y: 0, z: 1.0 } }],
    });

    const sim = new WorldSimulation(level, { mode: 'campaign' });
    waitTicks(sim, 10);
    pressInteract(sim);
    const { saved: t1 } = sim.finishLoopAndReset();

    sim.timelineManager.setEnabled(t1!.id, false);
    sim.resetWorld(false);
    waitTicks(sim, 10);
    pressInteract(sim);
    sim.finishLoopAndReset();

    sim.timelineManager.setEnabled(t1!.id, true);
    sim.resetWorld(false);
    waitTicks(sim, 25);

    expect(sim.conflicts.some((c) => c.code === 'SIMULTANEOUS_TOGGLE')).toBe(true);
    expect(sim.getSignal('sw')).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // TEST F: Deterministic resets across 25 consecutive loops
  // ---------------------------------------------------------------------------
  it('Test F: 25 consecutive resets restore identical world state while preserving recorded timelines', () => {
    const lvl6 = CAMPAIGN_LEVELS[5];
    const sim = new WorldSimulation(lvl6, { mode: 'campaign' });

    expect(walkTo(sim, 0, -2.2)).toBe(true);
    sim.finishLoopAndReset();

    const snapshotAtTick240 = () => {
      waitTicks(sim, 240);
      const raw = sim.items.get('raw_06_starter');
      const proc = sim.processors.get('proc_06');
      const echo = Array.from(sim.afterimages.values())[0];
      return JSON.stringify({
        tick: sim.tick,
        plate: sim.getSignal('plate_proc_06'),
        player: sim.player.position,
        echo: echo?.position,
        rawPos: raw?.position,
        rawConsumed: raw?.consumed,
        procBusy: proc?.processing,
        procTicks: proc?.progressTicks,
        itemCount: sim.items.size,
      });
    };

    const baseline = snapshotAtTick240();
    for (let i = 0; i < 25; i++) {
      sim.resetWorld(false);
      expect(sim.tick).toBe(0);
      expect(sim.timelineManager.getAll()).toHaveLength(1);
      expect(sim.items.size).toBe(1);
      expect(snapshotAtTick240()).toBe(baseline);
    }
  });

  // ---------------------------------------------------------------------------
  // TEST G: Early finish hold/vanish, discard retry, isolated preview & clock pause
  // ---------------------------------------------------------------------------
  it('Test G: Hold vs vanish after early finish, discard retry leaves no ghost, isolated preview does not mutate live sim', () => {
    const lvl1 = CAMPAIGN_LEVELS[0];
    const sim = new WorldSimulation(lvl1, { mode: 'campaign' });

    walkTo(sim, -6.2, 3.2);
    sim.discardLoopAndReset();
    expect(sim.timelineManager.getAll()).toHaveLength(0);
    expect(sim.tick).toBe(0);
    expect(sim.player.position.x).toBeCloseTo(lvl1.spawn.x, 4);
    expect(sim.player.position.z).toBeCloseTo(lvl1.spawn.z, 4);

    expect(walkTo(sim, -6.2, 3.2)).toBe(true);
    waitTicks(sim, 10);
    const endTick = sim.tick;
    const { saved } = sim.finishLoopAndReset();
    expect(saved?.afterEndBehavior).toBe('hold');

    waitTicks(sim, endTick + 120);
    expect(sim.getSignal('plate_a')).toBe(true);

    const liveTickBefore = sim.tick;
    const livePlayerBefore = { ...sim.player.position };
    const preview = WorldSimulation.createIsolatedPreview(
      lvl1,
      sim.timelineManager.getAll(),
      15
    );
    expect(preview.tick).toBe(15);
    expect(preview.getSignal('plate_a')).toBe(false);
    expect(sim.tick).toBe(liveTickBefore);
    expect(sim.player.position).toEqual(livePlayerBefore);
    expect(sim.getSignal('plate_a')).toBe(true);

    sim.timelineManager.setAfterEndBehavior(saved!.id, 'vanish');
    sim.resetWorld(false);
    waitTicks(sim, endTick + 30);
    expect(sim.afterimages.get(saved!.id)?.visible).toBe(false);
    expect(sim.getSignal('plate_a')).toBe(false);
  });

  it('Test G2: FixedTimestepClock enforces 60 Hz ticks, clamps delta spikes, and respects pause reasons', () => {
    const clock = new FixedTimestepClock();
    let ticks = 0;

    for (let i = 0; i < 60; i++) {
      clock.advance(1 / SIM_HZ, () => {
        ticks++;
      });
    }
    expect(ticks).toBe(60);

    clock.setPauseReason('timelineEditor', true);
    expect(clock.isPaused).toBe(true);
    clock.advance(0.5, () => {
      ticks++;
    });
    expect(ticks).toBe(60);

    clock.setPauseReason('tabHidden', true);
    clock.setPauseReason('timelineEditor', false);
    expect(clock.isPaused).toBe(true);
    clock.advance(0.1, () => {
      ticks++;
    });
    expect(ticks).toBe(60);

    clock.setPauseReason('tabHidden', false);
    expect(clock.isPaused).toBe(false);

    let spikeTicks = 0;
    clock.advance(10.0, () => {
      spikeTicks++;
    });
    expect(spikeTicks).toBeGreaterThan(0);
    expect(spikeTicks).toBeLessThanOrEqual(8);
  });
});
