import { describe, expect, it, vi } from 'vitest';
import { WORLD_ORDER, WORLD_THEMES } from '@/data/worlds';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { InputState, LevelDefinition, LocalLeaderboardEntry } from '@/game/core/types';
import { applyStickDeadzone } from '@/game/input/inputManager';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { baseLevel, parseAndValidateLevelJson } from '@/game/levels/schema';
import {
  buildShareableLevelUrl,
  decodeLevelShareCode,
  encodeLevelShareCode,
  extractLevelCodeFromInput,
} from '@/game/levels/shareCode';
import {
  DAILY_TEMPLATE_COUNT,
  PARADOX_LEVELS,
  generateDailyLoopLevel,
} from '@/game/levels/specialLevels';
import {
  HttpLeaderboardAdapter,
  LocalLeaderboardAdapter,
  applyGraphicsPreset,
  createDefaultSaveData,
  createDefaultSettings,
  createLeaderboardAdapter,
  sanitizeSettingsData,
} from '@/storage/saveSystem';

// ---------------------------------------------------------------------------
// Shared 60 Hz headless playthrough helpers (identical to campaignSolver.test)
// ---------------------------------------------------------------------------
function walkTo(
  sim: WorldSimulation,
  tx: number,
  tz: number,
  opts: { maxTicks?: number; tol?: number; sprint?: boolean; stopIf?: () => boolean } = {}
): boolean {
  const maxTicks = opts.maxTicks ?? 1100;
  const tol = opts.tol ?? 0.32;
  const sprint = opts.sprint ?? true;
  for (let i = 0; i < maxTicks; i++) {
    if (opts.stopIf?.() || sim.completed) return true;
    const dx = tx - sim.player.position.x;
    const dz = tz - sim.player.position.z;
    const d = Math.hypot(dx, dz);
    if (d <= tol) return true;
    const input: InputState = {
      ...createIdleInput(),
      moveX: dx / d,
      moveZ: -dz / d,
      sprint: sprint && d > 1.2,
    };
    sim.step(input);
    if (opts.stopIf?.() || sim.completed) return true;
  }
  return (
    Boolean(opts.stopIf?.()) ||
    sim.completed ||
    Math.hypot(tx - sim.player.position.x, tz - sim.player.position.z) <= tol
  );
}

function walkPath(sim: WorldSimulation, points: Array<[number, number]>, tol = 0.38): void {
  for (const [x, z] of points) {
    if (sim.completed) return;
    const ok = walkTo(sim, x, z, { tol });
    expect(
      ok,
      `Failed walking to (${x}, ${z}) from (${sim.player.position.x.toFixed(2)}, ${sim.player.position.y.toFixed(2)}, ${sim.player.position.z.toFixed(2)}) at tick ${sim.tick}`
    ).toBe(true);
  }
}

function waitUntil(
  sim: WorldSimulation,
  predicate: () => boolean,
  maxTicks = 1500,
  label = 'condition'
): void {
  const idle = createIdleInput();
  for (let i = 0; i < maxTicks; i++) {
    if (predicate() || sim.completed) return;
    sim.step(idle);
  }
  expect(predicate(), `Timed out waiting for ${label} at tick ${sim.tick}`).toBe(true);
}

function waitTicks(sim: WorldSimulation, n: number): void {
  const idle = createIdleInput();
  for (let i = 0; i < n; i++) {
    sim.step(idle);
    if (sim.completed) return;
  }
}

function interact(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), interactPressed: true, interactHeld: true });
}

function grab(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), grabPressed: true });
}

function getCampaignLevel(id: string): LevelDefinition {
  const lvl = CAMPAIGN_LEVELS.find((l) => l.id === id);
  expect(lvl, `Campaign level ${id} should exist`).toBeDefined();
  return lvl!;
}

function getParadoxLevel(id: string): LevelDefinition {
  const lvl = PARADOX_LEVELS.find((l) => l.id === id);
  expect(lvl, `Paradox level ${id} should exist`).toBeDefined();
  return lvl!;
}

// ===========================================================================
// 1. WORLDS 06 & 07 — 100% HEADLESS 60 HZ SOLVER FOR LEVELS 11–20
// ===========================================================================
describe('Campaign Expansion: Worlds 06 & 07 (Levels 11–20) headless 60 Hz solver', () => {
  it('registers all 12 worlds (7 Ch.I + 5 Ch.II) and 40 sequential campaign levels', () => {
    expect(WORLD_ORDER).toEqual([
      'vault',
      'sky',
      'factory',
      'city',
      'void',
      'mirror',
      'foundry',
      'gravity_nexus',
      'chrono_reactor',
      'quantum_mirage',
      'fractured_archive',
      'temporal_frontier',
    ]);
    expect(Object.keys(WORLD_THEMES)).toHaveLength(12);
    expect(CAMPAIGN_LEVELS).toHaveLength(40);
    expect(CAMPAIGN_LEVELS.map((l) => l.number)).toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1)
    );
  });

  it('Level 11 (Parity Shift — XOR lock + cube delivery) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_11_parity_shift'), { mode: 'campaign' });
    // Loop 1: Hold XOR Left plate (leave XOR Right empty so XOR is ON)
    walkPath(sim, [[-7.0, 3.2]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Grab Prism Cube, pass Parity Gate, insert in Mirror Socket, exit
    walkPath(sim, [[4.5, 7.4]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_11');
    waitUntil(sim, () => sim.getSignal('gate_xor_11'), 600, 'gate_xor_11');
    walkPath(sim, [
      [0, -1.0],
      [0, -5.2],
      [-4.0, -5.2],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_11')).toBe(true);
    walkPath(sim, [
      [0, -5.2],
      [0, -10.5],
    ]);
    expect(sim.completed).toBe(true);
  });

  it('Level 12 (Vertical Echo — stacked twin elevators) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_12_vertical_echo'), { mode: 'campaign' });
    // Loop 1: Power Lift A
    walkPath(sim, [[-6.4, 6.0]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Ride Lift A to middle terrace and hold Lift B plate
    walkPath(sim, [[0, 0.7]]);
    waitUntil(sim, () => sim.player.position.y >= 2.3, 900, 'lift A ascent');
    walkPath(sim, [
      [0, -3.5],
      [6.0, -3.5],
    ]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Ride Lift A, cross terrace, ride Lift B to crown exit
    walkPath(sim, [[0, 0.7]]);
    waitUntil(sim, () => sim.player.position.y >= 2.3, 900, 'lift A ascent loop 3');
    walkPath(sim, [
      [0, -3.5],
      [0, -7.7],
    ]);
    waitUntil(sim, () => sim.player.position.y >= 4.9, 1100, 'lift B ascent');
    walkPath(sim, [[0, -12.6]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 13 (Resonance Lock — 2s TIMED_HOLD + barrier switch) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_13_resonance_lock'), { mode: 'campaign' });
    // Loop 1: Hold Harmonic W plate
    walkPath(sim, [[-8.2, 1.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Hold Harmonic E plate
    walkPath(sim, [[8.2, 1.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Hit timed Prism Shield switch, wait for TIMED_HOLD, enter exit
    walkPath(sim, [[0, 2.2]]);
    interact(sim);
    expect(sim.getSignal('sw_13_bar')).toBe(true);
    walkPath(sim, [[0, -9.0]]);
    waitUntil(sim, () => sim.getSignal('gate_hold_13'), 900, 'gate_hold_13');
    walkPath(sim, [[0, -10.5]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 14 (Inverted Vault — NOT alarm toggle + NOT plate + dual cubes) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_14_inverted_vault'), { mode: 'campaign' });
    // Loop 1: Hold bridge plate
    walkPath(sim, [[-7.5, 5.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Turn OFF alarm toggle (starts ON), carry Cube A across bridge to Receiver A
    walkPath(sim, [[0, 5.5]]);
    interact(sim);
    expect(sim.getSignal('sw_14_alarm')).toBe(false);
    walkPath(sim, [[-4.2, 8.6]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_14_a');
    waitUntil(sim, () => sim.getSignal('plate_14_br'), 600, 'bridge plate');
    walkPath(sim, [
      [0, 3.0],
      [0, -4.5],
      [-5.5, -8.0],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_14_a')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 3: Carry Cube B across bridge to Receiver B and exit (never touch NOT Guard plate!)
    walkPath(sim, [[4.2, 8.6]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_14_b');
    waitUntil(sim, () => sim.getSignal('plate_14_br'), 600, 'bridge plate loop 3');
    walkPath(sim, [
      [0, 3.0],
      [0, -4.5],
      [5.5, -8.0],
    ]);
    interact(sim);
    waitUntil(sim, () => sim.getSignal('rec_14_a') && !sim.getSignal('sw_14_alarm'), 1200, 'echo A & alarm off');
    walkPath(sim, [[0, -11.4]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 15 (Prism Crossing — rotating cross + powered teleporter) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_15_prism_crossing'), { mode: 'campaign' });
    // Loop 1: Hold Warp Power plate
    walkPath(sim, [[5.8, 8.2]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Warp from tp_15_a to west island, flip sw_15_w
    waitUntil(sim, () => sim.getSignal('plate_15_tp'), 600, 'warp plate');
    walkTo(sim, -6.2, 8.2, { stopIf: () => sim.player.position.x < -8.0 });
    expect(sim.player.position.x).toBeLessThan(-8.0);
    walkPath(sim, [[-12.4, -3.2]]);
    interact(sim);
    expect(sim.getSignal('sw_15_w')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 3: Carry cube_15 over rotating cross to east island receiver, return & reach north exit
    walkPath(sim, [[2.6, 8.6]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_15');
    walkPath(sim, [[0, 5.2]]);
    // Cross is orthogonal (4 arms spaced PI/2); step onto center just before arm passes cardinal axis
    const armReady = () => {
      const rp = sim.rotatingPlatforms.get('rot_15_a');
      const ang = rp?.angle ?? 0;
      const mod = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
      return mod > Math.PI / 2 - 0.14 || mod < 0.06;
    };
    walkPath(sim, [[0, 5.1]]);
    waitUntil(sim, armReady, 600, 'rot cross align S->C');
    walkPath(sim, [[0, 0]], 0.45);
    waitUntil(sim, armReady, 600, 'rot cross align C->E');
    walkPath(sim, [
      [5.9, 0],
      [9.4, 0],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_15_e')).toBe(true);
    walkPath(sim, [[5.6, 0]]);
    waitUntil(sim, armReady, 600, 'rot cross align E->C');
    walkPath(sim, [[0, 0]], 0.45);
    waitUntil(sim, armReady, 600, 'rot cross align C->N');
    walkPath(sim, [[0, -6.2]]);
    waitUntil(sim, () => sim.getSignal('sw_15_w'), 1200, 'west toggle');
    walkPath(sim, [[0, -10.4]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 16 (Twin Refiners — dual conveyors + dual processors) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_16_twin_refiners'), { mode: 'campaign' });
    // Loop 1: Hold West Power plate so raw_16_w refines on proc_16_w
    walkPath(sim, [[-3.2, 1.0]]);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 2: Hold East Power plate so raw_16_e refines on proc_16_e
    walkPath(sim, [[3.2, 1.0]]);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 3: Wait for both refined_cores, deliver both into Bay W and Bay E, exit
    const findCore = (side: 'w' | 'e') =>
      Array.from(sim.items.values()).find(
        (it) =>
          it.kind === 'refined_core' &&
          it.visible &&
          !it.lockedInId &&
          (side === 'w' ? it.position.x < 0 : it.position.x > 0)
      );
    waitUntil(sim, () => Boolean(findCore('w')), 900, 'west refined core');
    const coreW = findCore('w')!;
    walkPath(sim, [
      [0, -2.5],
      [coreW.position.x, coreW.position.z],
    ]);
    grab(sim);
    expect(sim.player.carryingId).toBe(coreW.id);
    walkPath(sim, [
      [-4.5, -2.5],
      [-3.6, -6.0],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_16_w')).toBe(true);

    waitUntil(sim, () => Boolean(findCore('e')), 900, 'east refined core');
    const coreE = findCore('e')!;
    walkPath(sim, [
      [4.5, -2.5],
      [coreE.position.x, coreE.position.z],
    ]);
    grab(sim);
    expect(sim.player.carryingId).toBe(coreE.id);
    walkPath(sim, [
      [4.5, -2.5],
      [3.6, -6.0],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_16_e')).toBe(true);

    walkPath(sim, [
      [0, -6.5],
      [0, -11.4],
    ]);
    expect(sim.completed).toBe(true);
  });

  it('Level 17 (Split Relay — dual bridges + SEQUENTIAL 1→2 + dual cubes) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_17_split_relay'), { mode: 'campaign' });
    // Loop 1: Hold West Bridge plate
    walkPath(sim, [[-9.8, 5.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Hold East Bridge plate
    walkPath(sim, [[9.8, 5.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Carry Cube W across West Bridge -> Socket W, hit 1·ALPHA, cross north deck
    walkPath(sim, [[-5.2, 8.4]]);
    grab(sim);
    waitUntil(sim, () => sim.getSignal('plate_17_w'), 600, 'west bridge');
    walkPath(sim, [
      [-5.2, 3.0],
      [-5.2, -6.6],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_17_w')).toBe(true);
    walkPath(sim, [[-8.6, -6.8]]);
    interact(sim);
    expect(sim.getSignal('sw_17_1')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 4: Carry Cube E across East Bridge -> Socket E, wait for ALPHA, hit BETA, exit
    walkPath(sim, [[5.2, 8.4]]);
    grab(sim);
    waitUntil(sim, () => sim.getSignal('plate_17_e'), 600, 'east bridge');
    walkPath(sim, [
      [5.2, 3.0],
      [5.2, -6.6],
    ]);
    interact(sim);
    expect(sim.getSignal('rec_17_e')).toBe(true);
    walkPath(sim, [[8.6, -6.8]]);
    waitUntil(sim, () => sim.getSignal('sw_17_1'), 1200, 'alpha timed switch');
    interact(sim);
    expect(sim.getSignal('sw_17_2')).toBe(true);
    walkPath(sim, [[0, -11.4]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 18 (Skyline Expansion — bridge socket + generator + refiner + 3 monuments) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_18_skyline_expansion'), { mode: 'campaign' });
    // Loop 1: Insert Span Cube into bridge socket (builds hard-light bridge!)
    walkPath(sim, [[-2.5, 8.0]]);
    grab(sim);
    walkPath(sim, [[0, 2.3]]);
    interact(sim);
    expect(sim.getSignal('sk_18_br')).toBe(true);
    // Feed raw_18 into proc_18 (refiner starts powered ON)
    walkPath(sim, [[6.8, 9.2]]);
    grab(sim);
    walkPath(sim, [[6.8, 6.8]]);
    interact(sim);
    // Wait for refined_core and place in Chrono Tower socket
    const findRefined = () =>
      Array.from(sim.items.values()).find(
        (it) => it.kind === 'refined_core' && it.visible && !it.lockedInId
      );
    waitUntil(sim, () => Boolean(findRefined()), 900, 'refined spire core');
    const refCore = findRefined()!;
    walkPath(sim, [[refCore.position.x, refCore.position.z]]);
    grab(sim);
    walkPath(sim, [
      [0, 2.0],
      [0, -8.0],
    ]);
    interact(sim);
    expect(sim.getSignal('sk_18_chr')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 2: Stand on Cube Dispenser plate to trigger gen_18
    walkPath(sim, [[-9.8, 5.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Wait for dispensed cubes and fill Solar Spire & Hydro Dome sockets, then exit
    const findGenCube = () =>
      Array.from(sim.items.values()).find(
        (it) => it.spawnedRuntime && it.kind === 'energy_cube' && it.visible && !it.lockedInId
      );
    waitUntil(sim, () => Boolean(findGenCube()), 900, 'first generated cube');
    const c1 = findGenCube()!;
    walkPath(sim, [[c1.position.x, c1.position.z]]);
    grab(sim);
    waitUntil(sim, () => sim.getSignal('sk_18_br'), 900, 'hard-light bridge socket');
    walkPath(sim, [
      [0, 2.0],
      [0, -5.0],
      [-7.0, -8.0],
    ]);
    interact(sim);
    expect(sim.getSignal('sk_18_sol')).toBe(true);

    // Activate gen_18 directly for second cube (or grab existing second cube)
    walkPath(sim, [
      [0, -5.0],
      [0, 4.0],
      [-9.0, 9.2],
    ]);
    if (!findGenCube()) {
      interact(sim);
      waitUntil(sim, () => Boolean(findGenCube()), 900, 'second generated cube');
    }
    const c2 = findGenCube()!;
    walkPath(sim, [[c2.position.x, c2.position.z]]);
    grab(sim);
    walkPath(sim, [
      [0, 2.0],
      [0, -5.0],
      [7.0, -8.0],
    ]);
    interact(sim);
    expect(sim.getSignal('sk_18_hyd')).toBe(true);
    waitUntil(sim, () => sim.getSignal('sk_18_chr'), 1400, 'chrono tower echo');
    walkPath(sim, [[0, -13.6]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 19 (Harmonic Cascade — 3-plate SIMULTANEOUS 2.5s + lift) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_19_harmonic_cascade'), { mode: 'campaign' });
    // Loop 1: Step on Triad I (-8.8, 4.5)
    walkPath(sim, [[-8.8, 4.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Step on Triad II (0, 1.5)
    walkPath(sim, [[0, 1.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Step on Triad III (8.8, 4.5) at roughly the same arrival time as Triad I
    walkPath(sim, [[8.8, 4.5]]);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 4: Hit Crown Lift switch, ride lift up, enter exit
    walkPath(sim, [[0, -5.2]]);
    interact(sim);
    expect(sim.getSignal('sw_19_lift')).toBe(true);
    walkPath(sim, [[0, -7.6]]);
    waitUntil(
      sim,
      () => (sim.movingPlatforms.get('lift_19')?.position.y ?? 9) <= -0.1,
      900,
      'crown lift at bottom'
    );
    walkPath(sim, [[0, -9.2]]);
    waitUntil(sim, () => sim.player.position.y >= 2.5, 900, 'crown lift ascent');
    walkPath(sim, [[0, -13.4]]);
    expect(sim.completed).toBe(true);
  });

  it('Level 20 (The Second Beyond Sixty — grand foundry finale) is genuinely solvable', () => {
    const sim = new WorldSimulation(getCampaignLevel('lvl_20_second_sixty_one'), { mode: 'campaign' });
    // Loop 1: Hold West Anchor plate (also powers proc_20!)
    walkPath(sim, [[-9.2, 7.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Hold East Anchor plate (powers bridge + teleporter!)
    walkPath(sim, [[9.2, 7.5]]);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Warp to eastern Sovereign pod and toggle sw_20_pod
    waitUntil(sim, () => sim.getSignal('plate_20_e'), 600, 'east anchor');
    walkTo(sim, 7.8, 11.8, { stopIf: () => sim.player.position.x > 13.0 });
    expect(sim.player.position.x).toBeGreaterThan(13.0);
    walkPath(sim, [[17.8, -7.0]]);
    interact(sim);
    expect(sim.getSignal('sw_20_pod')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 4: Refine raw_20, carry refined_core across main bridge into Sovereign Tower, ride lift to exit!
    walkPath(sim, [[-4.8, 12.6]]);
    grab(sim);
    walkPath(sim, [[-4.8, 10.4]]);
    interact(sim);
    const findCore = () =>
      Array.from(sim.items.values()).find(
        (it) => it.kind === 'refined_core' && it.visible && !it.lockedInId
      );
    waitUntil(sim, () => Boolean(findCore()), 1000, 'sovereign refined core');
    const core = findCore()!;
    walkPath(sim, [[core.position.x, core.position.z]]);
    grab(sim);
    waitUntil(
      sim,
      () => sim.getSignal('plate_20_w') && sim.getSignal('plate_20_e'),
      800,
      'both anchors'
    );
    walkPath(sim, [
      [0, 5.2],
      [0, -3.5],
      [-5.6, -6.0],
    ]);
    interact(sim);
    expect(sim.getSignal('sock_20_crown')).toBe(true);

    // Wait for Sovereign Seal toggle & board finale lift when at bottom
    waitUntil(sim, () => sim.getSignal('sw_20_pod'), 1000, 'sovereign seal');
    walkPath(sim, [
      [0, -6.0],
      [0, -9.6],
    ]);
    waitUntil(
      sim,
      () => (sim.movingPlatforms.get('lift_20')?.position.y ?? 9) <= -0.1,
      900,
      'finale lift at bottom'
    );
    walkPath(sim, [[0, -11.5]]);
    waitUntil(sim, () => sim.player.position.y >= 2.35, 1000, 'finale lift ascent');
    walkPath(sim, [[0, -17.0]]);
    expect(sim.completed).toBe(true);
  });
});

// ===========================================================================
// 2. PRE-SEEDED PARADOX EXPANSION (PARADOX IV–X)
// ===========================================================================
describe('Paradox Expansion (px_04 – px_10) pre-seeded broken timelines & NLE resolution', () => {
  it('registers 10 total Paradox Mode trials with 7 pre-seeded broken timelines', () => {
    expect(PARADOX_LEVELS).toHaveLength(10);
    const seeded = PARADOX_LEVELS.filter((l) => (l.initialTimelines?.length ?? 0) > 0);
    expect(seeded).toHaveLength(7);
  });

  it('px_04_double_flip: fails untouched, solves when px4_e2 is muted, restores on full restart', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_04_double_flip'), { mode: 'paradox' });
    expect(sim.timelineManager.getAll()).toHaveLength(2);
    waitTicks(sim, 240);
    expect(sim.getSignal('px4_sw')).toBe(false); // double-flip cancels toggle!

    // Fix: mute Echo 2 in Timeline Editor
    sim.timelineManager.setEnabled('px4_e2', false);
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px4_sw'), 300, 'px4_sw on');
    walkPath(sim, [[0, -8.8]]);
    expect(sim.completed).toBe(true);

    // Full restart cleanly restores the broken seeded timelines
    sim.restartLevelCompletely();
    expect(sim.timelineManager.getById('px4_e2')?.enabled).toBe(true);
  });

  it('px_05_stolen_core: fails untouched, solves when px5_hoarder is muted', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_05_stolen_core'), { mode: 'paradox' });
    waitTicks(sim, 260);
    expect(sim.getSignal('px5_rec')).toBe(false);

    sim.timelineManager.setEnabled('px5_hoarder', false);
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px5_rec'), 420, 'px5_rec powered');
    walkPath(sim, [[0, -9.5]]);
    expect(sim.completed).toBe(true);
  });

  it('px_06_out_of_order: fails untouched, solves by delaying Beta & Gamma after Alpha', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_06_out_of_order'), { mode: 'paradox' });
    waitTicks(sim, 320);
    expect(sim.getSignal('px6_seq')).toBe(false);

    sim.timelineManager.setDelayTicks('px6_beta', 120); // fires at 210 (after Alpha @ 180)
    sim.timelineManager.setDelayTicks('px6_gamma', 210); // fires at 240 (after Beta @ 210)
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px6_seq'), 600, 'px6_seq ordered');
    walkPath(sim, [[0, -9.8]]);
    expect(sim.completed).toBe(true);
  });

  it('px_07_desynced_relays: fails untouched, solves by delaying px7_e1 to match px7_e2', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_07_desynced_relays'), { mode: 'paradox' });
    waitTicks(sim, 500);
    expect(sim.getSignal('px7_sync')).toBe(false);

    sim.timelineManager.setDelayTicks('px7_e1', 300); // align with px7_e2 (+5.0s)
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px7_sync'), 700, 'px7_sync simultaneous');
    walkPath(sim, [[0, -9.5]]);
    expect(sim.completed).toBe(true);
  });

  it('px_08_xor_overload: fails untouched, solves by muting one XOR echo', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_08_xor_overload'), { mode: 'paradox' });
    waitTicks(sim, 220);
    expect(sim.getSignal('px8_xor')).toBe(false);

    sim.timelineManager.setEnabled('px8_e2', false);
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px8_xor') && sim.getSignal('px8_pb'), 400, 'px8 bridge+xor');
    walkPath(sim, [[0, -9.8]]);
    expect(sim.completed).toBe(true);
  });

  it('px_09_overstaying_ghost: fails untouched, solves by changing px9_spark to vanish', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_09_overstaying_ghost'), { mode: 'paradox' });
    waitTicks(sim, 260);
    expect(sim.getSignal('px9_not')).toBe(false); // ghost holds alarm plate!

    sim.timelineManager.setAfterEndBehavior('px9_spark', 'vanish');
    sim.resetWorld(false);
    waitUntil(sim, () => sim.getSignal('px9_sw') && sim.getSignal('px9_not'), 420, 'px9 clear');
    walkPath(sim, [[0, -9.2]]);
    expect(sim.completed).toBe(true);
  });

  it('px_10_grand_desync: fails untouched, solves via mute + delay + vanish combo', () => {
    const sim = new WorldSimulation(getParadoxLevel('px_10_grand_desync'), { mode: 'paradox' });
    waitTicks(sim, 320);
    expect(sim.getSignal('px10_rec') && sim.getSignal('px10_seq') && sim.getSignal('px10_not')).toBe(
      false
    );

    sim.timelineManager.setEnabled('px10_thief', false);
    sim.timelineManager.setAfterEndBehavior('px10_alpha', 'vanish');
    sim.timelineManager.setDelayTicks('px10_beta', 180);
    sim.resetWorld(false);
    waitUntil(
      sim,
      () => sim.getSignal('px10_rec') && sim.getSignal('px10_seq') && sim.getSignal('px10_not'),
      600,
      'px10 all signals resolved'
    );
    walkPath(sim, [[0, -10.5]]);
    expect(sim.completed).toBe(true);
  });
});

// ===========================================================================
// 3. DAILY LOOP — 10 TEMPLATES ACROSS 7 WORLDS + SCHEMA VALIDATION
// ===========================================================================
describe('Daily Loop 10-template expansion', () => {
  it('reaches all 7 world themes & diverse templates with strict schema validity and determinism', () => {
    expect(DAILY_TEMPLATE_COUNT).toBe(10);
    const seenWorlds = new Set<string>();
    const seenTitles = new Set<string>();

    for (let day = 1; day <= 90; day++) {
      const m = String(Math.floor((day - 1) / 28) + 1).padStart(2, '0');
      const d = String(((day - 1) % 28) + 1).padStart(2, '0');
      const key = `2026-${m}-${d}`;
      const lvl = generateDailyLoopLevel(key);
      const again = generateDailyLoopLevel(key);
      expect(JSON.stringify(lvl)).toBe(JSON.stringify(again));

      seenWorlds.add(lvl.worldId);
      seenTitles.add(lvl.subtitle ?? lvl.name);

      const validation = parseAndValidateLevelJson(JSON.stringify(lvl));
      expect(validation.valid, `Daily ${key} failed schema: ${validation.errors.join('; ')}`).toBe(
        true
      );
    }

    expect(seenWorlds.size).toBe(7);
    expect(seenTitles.size).toBeGreaterThanOrEqual(8);
  });
});

// ===========================================================================
// 4. SHAREABLE LEVEL CODES, GAMEPAD DEADZONE, SETTINGS & LEADERBOARD ADAPTER
// ===========================================================================
describe('Shareable level codes, gamepad deadzone, bloom settings & optional leaderboard adapter', () => {
  it('round-trips a complex mirror-world custom level through compact share codes & URLs', async () => {
    const custom = baseLevel({
      id: 'custom_test_share',
      name: 'Mirror Gate Test',
      worldId: 'mirror',
      spawn: { x: 0, y: 0, z: 6 },
      exit: { id: 'ex', position: { x: 0, y: 0, z: -6 }, condition: { op: 'SIGNAL', targetId: 'g1' } },
      blocks: [
        { id: 'fl', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 16, y: 1, z: 16 } },
      ],
      plates: [
        { id: 'p1', position: { x: -3, y: 0, z: 2 }, size: 2 },
        { id: 'p2', position: { x: 3, y: 0, z: 2 }, size: 2 },
      ],
      logicGates: [{ id: 'g1', condition: { op: 'XOR', inputs: ['p1', 'p2'] }, label: 'XOR' }],
      isCustom: true,
    });

    const code = await encodeLevelShareCode(custom);
    expect(code.startsWith('AI1_') || code.startsWith('AI0_')).toBe(true);

    const url = buildShareableLevelUrl(code, 'https://afterimage.example/play');
    expect(url).toContain(`#level=${code}`);
    expect(extractLevelCodeFromInput(url)).toBe(code);

    const decoded = await decodeLevelShareCode(url);
    expect(decoded.valid).toBe(true);
    expect(decoded.level?.name).toBe('Mirror Gate Test');
    expect(decoded.level?.worldId).toBe('mirror');
    expect(decoded.level?.logicGates).toHaveLength(1);
    expect(decoded.level?.logicGates[0].condition.op).toBe('XOR');
  });

  it('rejects malformed, corrupt, oversized, and out-of-bounds share codes safely', async () => {
    const bad1 = await decodeLevelShareCode('not_a_code');
    expect(bad1.valid).toBe(false);

    const bad2 = await decodeLevelShareCode('AI1_!!!corrupt!!!');
    expect(bad2.valid).toBe(false);

    const bad3 = await decodeLevelShareCode('AI0_' + 'A'.repeat(190_000));
    expect(bad3.valid).toBe(false);

    // Valid base64url JSON with prototype/script noise and invalid worldId
    const malicious = btoa(JSON.stringify({ schemaVersion: 1, name: '<script>', worldId: 'hacked' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const bad4 = await decodeLevelShareCode(`AI0_${malicious}`);
    expect(bad4.valid).toBe(false);
  });

  it('normalizes analog gamepad stick deadzone cleanly', () => {
    expect(applyStickDeadzone(0)).toBe(0);
    expect(applyStickDeadzone(0.15)).toBe(0);
    expect(applyStickDeadzone(-0.16)).toBe(0);
    expect(applyStickDeadzone(1)).toBeCloseTo(1, 5);
    expect(applyStickDeadzone(-1)).toBeCloseTo(-1, 5);
    expect(applyStickDeadzone(0.58)).toBeCloseTo(0.5, 5);
  });

  it('defaults postProcessing to false, enables on ultra, and safely migrates legacy saves', () => {
    const def = createDefaultSettings();
    expect(def.postProcessing).toBe(false);
    expect(applyGraphicsPreset(def, 'ultra').postProcessing).toBe(true);
    expect(applyGraphicsPreset(applyGraphicsPreset(def, 'ultra'), 'low').postProcessing).toBe(false);
    // Legacy save lacking postProcessing field
    const legacy = sanitizeSettingsData({ shadows: true, resolutionScale: 1.1 });
    expect(legacy.postProcessing).toBe(false);
  });

  it('createLeaderboardAdapter defaults to local-only and HttpLeaderboardAdapter falls back cleanly offline', async () => {
    let save = createDefaultSaveData();
    const localOnly = createLeaderboardAdapter(
      () => save,
      (next) => {
        save = next;
      }
    );
    expect(localOnly.isLocal).toBe(true);

    const entry: LocalLeaderboardEntry = {
      id: 'lb_1',
      levelId: 'lvl_11_parity_shift',
      levelName: 'Parity Shift',
      mode: 'campaign',
      afterimagesUsed: 1,
      timeSeconds: 18.4,
      stars: 3,
      createdAt: Date.now(),
    };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const fallback = new LocalLeaderboardAdapter(
      () => save,
      (next) => {
        save = next;
      }
    );
    const http = new HttpLeaderboardAdapter('https://api.example.com/lb/', fallback);
    expect(http.isLocal).toBe(false);
    await http.submitEntry(entry);
    const list = await http.getEntries('lvl_11_parity_shift');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('lb_1');
    fetchSpy.mockRestore();
  });
});
