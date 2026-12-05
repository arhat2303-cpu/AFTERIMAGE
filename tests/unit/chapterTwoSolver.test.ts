import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/data/achievements';
import {
  CHAPTER_DEFINITIONS,
  WORLD_DEFINITIONS,
  getChapterProgress,
  getOverallCampaignProgress,
  getWorldProgress,
  isChapterUnlocked,
  isLevelUnlocked,
  type ChapterDefinition,
  type WorldDefinition,
} from '@/data/campaignRegistry';
import { COSMETIC_ITEMS } from '@/data/cosmetics';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { InputState, LevelDefinition } from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { CHAPTER_TWO_LEVELS } from '@/game/levels/chapterTwoLevels';
import { baseLevel } from '@/game/levels/schema';
import {
  createDefaultSaveData,
  evaluateAchievements,
  sanitizeSaveData,
} from '@/storage/saveSystem';

function getLevel(id: string): LevelDefinition {
  const lvl = CAMPAIGN_LEVELS.find((l) => l.id === id);
  if (!lvl) throw new Error(`Missing level ${id}`);
  return lvl;
}

function walkTo(
  sim: WorldSimulation,
  tx: number,
  tz: number,
  opts: {
    maxTicks?: number;
    tol?: number;
    sprint?: boolean;
    jump?: boolean;
    stopIf?: () => boolean;
  } = {}
): boolean {
  const maxTicks = opts.maxTicks ?? 1100;
  const tol = opts.tol ?? 0.42;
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
      jumpPressed: Boolean(opts.jump && i === 0),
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

function walkPath(sim: WorldSimulation, points: Array<[number, number]>, tol = 0.48): void {
  for (const [x, z] of points) {
    if (sim.completed) return;
    const ok = walkTo(sim, x, z, { tol });
    expect(
      ok,
      `Failed walking to (${x}, ${z}) from (${sim.player.position.x.toFixed(2)}, ${sim.player.position.y.toFixed(2)}, ${sim.player.position.z.toFixed(2)}) at tick ${sim.tick}`
    ).toBe(true);
  }
}

function pressInteract(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), interactPressed: true });
  sim.step(createIdleInput());
}

function pressGrab(sim: WorldSimulation): void {
  sim.step({ ...createIdleInput(), grabPressed: true });
  sim.step(createIdleInput());
}

function waitTicks(sim: WorldSimulation, ticks: number): void {
  const idle = createIdleInput();
  for (let i = 0; i < ticks; i++) {
    if (sim.completed) return;
    sim.step(idle);
  }
}

function waitUntil(
  sim: WorldSimulation,
  pred: () => boolean,
  maxTicks = 1200,
  label = 'condition'
): void {
  const idle = createIdleInput();
  for (let i = 0; i < maxTicks; i++) {
    if (pred() || sim.completed) return;
    sim.step(idle);
  }
  expect(pred(), `Timed out waiting for ${label} at tick ${sim.tick}`).toBe(true);
}

// ===========================================================================
// 1. REAL 60 HZ HEADLESS SOLVER FOR ALL 20 CHAPTER II CHAMBERS (21–40)
// ===========================================================================
describe('Chapter II — Beyond the Loop: 60 Hz Headless Solver (Chambers 21–40)', () => {
  it('registers exactly 20 Chapter II chambers (21–40) appended to 20 preserved Chapter I chambers', () => {
    expect(CHAPTER_TWO_LEVELS).toHaveLength(20);
    expect(CAMPAIGN_LEVELS).toHaveLength(40);
    expect(CAMPAIGN_LEVELS.map((l) => l.number)).toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1)
    );
    const ids = new Set(CAMPAIGN_LEVELS.map((l) => l.id));
    expect(ids.size).toBe(40);
    // Chamber 40 must NOT carry permanent-ending labels
    const ch40 = getLevel('lvl_40_the_nexus_beyond');
    const combined = `${ch40.name} ${ch40.subtitle} ${ch40.objective}`.toLowerCase();
    expect(combined).not.toContain('ultimate level');
    expect(combined).not.toContain('final level');
    expect(combined).not.toContain('final afterimage');
  });

  // --- WORLD VI: THE GRAVITY NEXUS (Chambers 21–24) ---
  it('Chamber 21 (Gravity Shift) solves via gravity updraft lift + Afterimage', () => {
    const sim = new WorldSimulation(getLevel('lvl_21_gravity_shift'), { mode: 'campaign' });
    // Loop 1: Echo 01 holds south gravity field plate
    walkPath(sim, [[-5.5, 5.5]]);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 2: Step into central violet updraft, wait until above y = 4.0, press upper relay, exit!
    waitUntil(sim, () => sim.getSignal('plate_21_base'), 600, 'plate_21_base');
    walkPath(sim, [[0, 2.6]]);
    waitUntil(sim, () => sim.player.position.y >= 4.05, 400, 'lift to y=4');
    walkPath(sim, [[0, -2.5], [4.8, -5.2]], 0.8);
    pressInteract(sim);
    expect(sim.getSignal('sw_21_upper')).toBe(true);
    walkPath(sim, [[0, -9.8]], 0.8);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 22 (Suspended Reality) solves via Low-G + suspended moving platform + 2 Echoes', () => {
    const sim = new WorldSimulation(getLevel('lvl_22_suspended_reality'), { mode: 'campaign' });
    // Loop 1: Flip Low-G switch, cross bridge, jump onto mid + west step + Anchor West plate
    walkPath(sim, [[-4.2, 7.2]], 0.8);
    pressInteract(sim);
    waitTicks(sim, 35);
    walkPath(sim, [[0, 5.4], [0, 4.7]]);
    walkTo(sim, 0, 1.5, { jump: true, tol: 0.7 });
    waitUntil(sim, () => sim.player.grounded, 120, 'land mid');
    walkTo(sim, -3.9, -0.6, { jump: true, tol: 0.8 });
    waitUntil(sim, () => sim.player.grounded, 120, 'land step w');
    walkTo(sim, -7.5, -2.0, { jump: true, tol: 0.55 });
    waitUntil(sim, () => sim.getSignal('plate_22_w'), 180, 'plate_22_w');
    waitTicks(sim, 900);
    sim.finishLoopAndReset();

    // Loop 2: Wait for Echo 01 to flip Low-G switch, go hold Anchor East plate
    waitUntil(sim, () => sim.getSignal('sw_22_lowg'), 600, 'sw_22_lowg');
    waitTicks(sim, 35);
    walkPath(sim, [[0, 5.4], [0, 4.7]]);
    walkTo(sim, 0, 1.5, { jump: true, tol: 0.7 });
    waitUntil(sim, () => sim.player.grounded, 120, 'land mid 2');
    walkTo(sim, 3.9, -0.6, { jump: true, tol: 0.8 });
    waitUntil(sim, () => sim.player.grounded, 120, 'land step e');
    walkTo(sim, 7.5, -2.0, { jump: true, tol: 0.55 });
    waitUntil(sim, () => sim.getSignal('plate_22_e'), 180, 'plate_22_e');
    waitTicks(sim, 900);
    sim.finishLoopAndReset();

    // Loop 3: Cross onto moving shuttle -> north exit portal once both anchors hold!
    waitUntil(sim, () => sim.getSignal('sw_22_lowg'), 600, 'sw_22_lowg');
    waitTicks(sim, 35);
    walkPath(sim, [[0, 5.4], [0, 4.7]]);
    walkTo(sim, 0, 1.5, { jump: true, tol: 0.7 });
    waitUntil(
      sim,
      () => Math.abs((sim.movingPlatforms.get('mp_22_n')?.position.z ?? -9) - -2.4) < 0.7,
      600,
      'shuttle south'
    );
    walkTo(sim, 0, -2.2, { jump: true, tol: 0.8 });
    waitUntil(
      sim,
      () => (sim.movingPlatforms.get('mp_22_n')?.position.z ?? 0) <= -5.0,
      600,
      'shuttle north'
    );
    walkTo(sim, 0, -7.2, { tol: 0.8 });
    waitUntil(sim, () => sim.exitUnlocked, 900, 'exit_22 unlocked');
    walkPath(sim, [[0, -10.5]], 0.8);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 23 (Inverted Protocol) solves via real upside-down inverted ceiling walk', () => {
    const sim = new WorldSimulation(getLevel('lvl_23_inverted_protocol'), { mode: 'campaign' });
    // Loop 1: Flip inversion switch, walk into inverted field, rise to ceiling (y=6.0), hold inverted ceiling plate!
    walkPath(sim, [[5.8, 6.5]], 0.8);
    pressInteract(sim);
    expect(sim.getSignal('sw_23_inv')).toBe(true);
    walkPath(sim, [[0, 3.5]], 0.8);
    waitUntil(sim, () => sim.player.gravityFlipped && sim.player.position.y >= 4.0, 400, 'inverted ceiling snap');
    walkPath(sim, [[0, -2.8]], 0.25);
    waitUntil(sim, () => sim.getSignal('plate_23_ceil'), 120, 'plate_23_ceil');
    waitTicks(sim, 30);
    expect(sim.getSignal('plate_23_ceil')).toBe(true);
    expect(sim.player.gravityFlipped).toBe(true);
    waitTicks(sim, 540);
    sim.finishLoopAndReset();

    // Loop 2: Hold floor anchor plate on west side
    walkPath(sim, [[-6.8, 2.5]], 0.5);
    waitTicks(sim, 660);
    sim.finishLoopAndReset();

    // Loop 3: Wait for ceiling plate & door open progress, skirt around inverted zone to north exit!
    waitUntil(sim, () => sim.getSignal('plate_23_ceil') && sim.exitUnlocked, 900, 'exit_23');
    waitUntil(sim, () => (sim.doors.get('door_23')?.progress ?? 0) > 0.85, 300, 'door_23 open');
    walkPath(sim, [[6.2, 5.5], [6.2, -5.0], [0, -5.6], [0, -10.4]], 0.8);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 24 (Gravity Convergence) solves combining inversion + lift + cube socket', () => {
    const sim = new WorldSimulation(getLevel('lvl_24_gravity_convergence'), { mode: 'campaign' });
    // Loop 1: Echo 01 toggles West Invert and holds west inverted ceiling plate
    walkPath(sim, [[-4.2, 7.8]], 0.8);
    pressInteract(sim);
    walkPath(sim, [[-7.2, 4.0]], 0.8);
    waitUntil(sim, () => sim.player.gravityFlipped && sim.player.position.y >= 3.5, 400, 'west ceiling snap');
    walkPath(sim, [[-7.2, -1.8]], 0.55);
    waitUntil(sim, () => sim.getSignal('plate_24_ceil'), 120, 'plate_24_ceil');
    sim.finishLoopAndReset();

    // Loop 2: Live player inserts cube -> activates East Updraft -> rides up -> hits apex relay -> exits!
    walkPath(sim, [[3.2, 8.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, -1.0]], 1.0);
    pressInteract(sim);
    expect(sim.getSignal('rec_24_cube')).toBe(true);
    walkPath(sim, [[7.4, 2.8]], 0.7);
    waitUntil(sim, () => sim.player.position.y >= 3.65, 400, 'east lift y=3.6');
    walkPath(sim, [[7.4, -1.5], [7.4, -5.4]], 0.8);
    pressInteract(sim);
    expect(sim.getSignal('sw_24_high')).toBe(true);
    walkPath(sim, [[5.2, -7.8], [0, -8.5]], 0.9);
    waitUntil(sim, () => sim.exitUnlocked, 900, 'exit_24');
    walkPath(sim, [[0, -11.2]], 0.9);
    expect(sim.completed).toBe(true);
  });

  // --- WORLD VII: THE CHRONO REACTOR (Chambers 25–28) ---
  it('Chamber 25 (Energy Transfer) solves with two movable Energy Cells + bridge', () => {
    const sim = new WorldSimulation(getLevel('lvl_25_energy_transfer'), { mode: 'campaign' });
    walkPath(sim, [[-6.2, 7.5]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[-6.2, 4.0]], 1.0);
    pressInteract(sim);
    expect(sim.getSignal('rec_25_w')).toBe(true);
    waitTicks(sim, 35);
    walkPath(sim, [[6.2, 7.5]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 3.0], [0, -4.5], [6.2, -5.8]], 1.0);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -10.8]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 26 (Reactor Sequence) solves with Energy Cell + SEQUENTIAL Δ→Ω→Σ ignition', () => {
    const sim = new WorldSimulation(getLevel('lvl_26_reactor_sequence'), { mode: 'campaign' });
    walkPath(sim, [[-6.5, 7.5]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 5.4]], 1.0);
    pressInteract(sim);
    expect(sim.getSignal('rec_26_cap')).toBe(true);
    walkPath(sim, [[-7.5, -0.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[-7.5, 2.5], [0, 2.5], [0, -0.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[0, 2.5], [7.5, 2.5], [7.5, -0.4]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('gate_seq_26')).toBe(true);
    expect(sim.exitUnlocked).toBe(true);
    waitTicks(sim, 35);
    walkPath(sim, [[0, -10.5]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 27 (Temporal Assembly) solves by dispensing, refining raw→energy_cell, socketing 2 spires', () => {
    const sim = new WorldSimulation(getLevel('lvl_27_temporal_assembly'), { mode: 'campaign' });
    // First module
    walkPath(sim, [[-6.8, 6.4]], 0.9);
    pressInteract(sim);
    waitTicks(sim, 25);
    const grabNearestKind = (kind: string) => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const it = Array.from(sim.items.values()).find(
          (x) => x.kind === kind && !x.lockedInId && !x.ownerId && x.visible
        );
        expect(it, `Expected item of kind ${kind}`).toBeDefined();
        walkTo(sim, it!.position.x, it!.position.z, { tol: 0.9, maxTicks: 160 });
        pressGrab(sim);
        if (sim.player.carryingId) return;
      }
      expect(sim.player.carryingId, `Failed grabbing ${kind}`).not.toBeNull();
    };
    grabNearestKind('raw_material');
    walkPath(sim, [[0, 3.8]], 1.1);
    pressInteract(sim);
    waitUntil(
      sim,
      () => Array.from(sim.items.values()).some((x) => x.kind === 'energy_cell' && !x.lockedInId && x.visible),
      300,
      'cell 1 refined'
    );
    grabNearestKind('energy_cell');
    walkPath(sim, [[-5.8, -5.2]], 1.1);
    pressInteract(sim);
    expect(sim.getSignal('sock_27_w')).toBe(true);

    // Second module
    walkPath(sim, [[-6.8, 6.4]], 0.9);
    pressInteract(sim);
    waitTicks(sim, 25);
    grabNearestKind('raw_material');
    walkPath(sim, [[0, 3.8]], 1.1);
    pressInteract(sim);
    waitUntil(
      sim,
      () => Array.from(sim.items.values()).some((x) => x.kind === 'energy_cell' && !x.lockedInId && x.visible),
      300,
      'cell 2 refined'
    );
    grabNearestKind('energy_cell');
    walkPath(sim, [[5.8, -5.2]], 1.1);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -10.8]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 28 (Critical Synchronization) solves with dual cells + dual timed switches', () => {
    const sim = new WorldSimulation(getLevel('lvl_28_critical_synchronization'), { mode: 'campaign' });
    // Loop 1: Seat Cell West & hit Sync Lever West
    walkPath(sim, [[-7.8, 8.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[-7.8, 2.8]], 1.1);
    pressInteract(sim);
    sim.finishLoopAndReset();

    // Loop 2: Seat Cell East, hit Sync Lever E, run hit Sync Lever W, sprint across open door & bridge!
    walkPath(sim, [[7.8, 8.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[7.8, 2.8]], 1.1);
    pressInteract(sim);
    walkPath(sim, [[4.8, -0.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[-4.8, -0.4]], 0.9);
    pressInteract(sim);
    waitUntil(sim, () => sim.getSignal('rec_28_w') && sim.exitUnlocked, 400, 'exit_28');
    waitTicks(sim, 30);
    walkPath(sim, [[0, -1.8], [0, -11.2]], 0.9);
    expect(sim.completed).toBe(true);
  });

  // --- WORLD VIII: THE QUANTUM MIRAGE (Chambers 29–32) ---
  it('Chamber 29 (Mirror Circuit) solves via live XZ laser reflection + glass passthrough', () => {
    const sim = new WorldSimulation(getLevel('lvl_29_mirror_circuit'), { mode: 'campaign' });
    expect(sim.exitUnlocked).toBe(false);
    // Rotate A (0->1: 135°), B (0->1: 135°), C (3->0: 45°), D (3->0: 45°)
    walkPath(sim, [[-6, 1.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[-2, 1.4]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('brec_29_c')).toBe(true);
    walkPath(sim, [[6, 3.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[2, 3.4]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('brec_29_m')).toBe(true);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, 3.4], [0, -10.8]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 30 (Phase Walker) solves with Echo toggling Phase A / Phase B alternating span', () => {
    const sim = new WorldSimulation(getLevel('lvl_30_phase_walker'), { mode: 'campaign' });
    // Loop 1: Echo walks to phase switch, waits for live runner to cross A1 to rest1, flips B ON, waits for crossing B1 to rest2, flips A back ON!
    walkPath(sim, [[-4.4, 8.8]], 0.8);
    waitTicks(sim, 160);
    pressInteract(sim); // Phase B solid!
    waitTicks(sim, 180);
    pressInteract(sim); // Phase A solid again!
    waitTicks(sim, 60);
    sim.finishLoopAndReset();

    // Loop 2: Walk across A1 -> rest1 -> wait B -> cross B1 -> rest2 -> wait A -> cross A2 -> portal!
    walkPath(sim, [[0, 2.8]], 0.55);
    waitUntil(sim, () => Boolean(sim.phaseBlocks.get('pb_30_b1')?.solid), 500, 'Phase B solid');
    walkPath(sim, [[0, -4.2]], 0.55);
    waitUntil(sim, () => Boolean(sim.phaseBlocks.get('pb_30_a2')?.solid), 500, 'Phase A2 solid');
    walkPath(sim, [[0, -9.2], [0, -11.4]], 0.7);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 31 (Parallel Pathways) solves across twin Cyan/Magenta mirrored realms', () => {
    const sim = new WorldSimulation(getLevel('lvl_31_parallel_pathways'), { mode: 'campaign' });
    // Loop 1: Hold West Cyan plate to build East Magenta bridge
    walkPath(sim, [[-7.6, 3.2]], 0.5);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 2: Warp to East Magenta realm, cross Magenta bridge, toggle Magenta relay to build West bridge!
    walkTo(sim, -2.4, 8.2, { tol: 0.4, stopIf: () => sim.player.position.x > 0 });
    expect(sim.player.position.x).toBeGreaterThan(0);
    waitUntil(sim, () => Boolean(sim.phaseBlocks.get('pb_31_ebr')?.solid), 400, 'east bridge solid');
    walkPath(sim, [[5.8, 3.0], [5.8, -5.8]], 0.8);
    pressInteract(sim);
    expect(sim.getSignal('sw_31_e')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 3: Stay in West Cyan realm, wait for West bridge + exit, walk straight north to exit!
    waitUntil(sim, () => sim.exitUnlocked && Boolean(sim.phaseBlocks.get('pb_31_wbr')?.solid), 900, 'west bridge');
    walkPath(sim, [[-5.8, 2.0], [-5.8, -10.2]], 0.8);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 32 (Quantum Entanglement) solves via sliding powered mirror + phase shutter + dual lasers', () => {
    const sim = new WorldSimulation(getLevel('lvl_32_quantum_entanglement'), { mode: 'campaign' });
    // Loop 1: Hold West Rail Plate so Mirror S slides to (0, -2)
    walkPath(sim, [[-7.8, 5.5]], 0.5);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 2: Flip Phase Shutter, rotate Mirror E & Mirror M, exit!
    walkPath(sim, [[7.5, 5.5]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[6.0, -0.6]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[-3.5, -4.1]], 0.9);
    pressInteract(sim);
    waitUntil(sim, () => sim.exitUnlocked, 400, 'exit_32 dual beam');
    walkPath(sim, [[0, -11.0]], 0.9);
    expect(sim.completed).toBe(true);
  });

  // --- WORLD IX: THE FRACTURED ARCHIVE (Chambers 33–36) ---
  it('Chamber 33 (Lost Memory) solves recovering all 3 emerald Memory Fragments', () => {
    const sim = new WorldSimulation(getLevel('lvl_33_lost_memory'), { mode: 'campaign' });
    // Open both barriers
    walkPath(sim, [[-4.2, 7.2]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[4.2, 7.2]], 0.9);
    pressInteract(sim);
    waitTicks(sim, 25);
    // Shard II (center)
    walkPath(sim, [[0, 2.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, -5.0]], 1.1);
    pressInteract(sim);
    // Shard I (west)
    walkPath(sim, [[-3.5, 1.2], [-8.6, 1.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[-3.5, 1.2], [-5.2, -5.0]], 1.1);
    pressInteract(sim);
    // Shard III (east)
    walkPath(sim, [[3.5, 1.2], [8.6, 1.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[3.5, 1.2], [5.2, -5.0]], 1.1);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -11.2]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 34 (Reconstruction) solves via dual Reconstruction stations + emerald stairs', () => {
    const sim = new WorldSimulation(getLevel('lvl_34_reconstruction'), { mode: 'campaign' });
    // Loop 1: Hold Plate Alpha to rebuild south causeway
    walkPath(sim, [[-5.2, 8.2]], 0.5);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 2: Cross causeway, hold Plate Beta to rebuild stepped emerald stairs
    waitUntil(sim, () => (sim.reconstructions.get('rc_34_causeway')?.progress ?? 0) >= 0.95, 400, 'causeway');
    walkPath(sim, [[0, 6.2], [0, 0.2], [4.2, 0.2]], 0.55);
    waitTicks(sim, 40);
    sim.finishLoopAndReset();

    // Loop 3: Cross causeway, grab Vault Shard, ascend reconstructed stairs, socket & exit!
    waitUntil(sim, () => (sim.reconstructions.get('rc_34_causeway')?.progress ?? 0) >= 0.95, 400, 'causeway');
    walkPath(sim, [[0, 6.2], [0, 0.2], [-4.2, 0.2]], 0.9);
    pressGrab(sim);
    waitUntil(sim, () => (sim.reconstructions.get('rc_34_stairs')?.progress ?? 0) >= 0.95, 600, 'stairs');
    walkPath(sim, [[0, -1.6], [0, -7.2]], 0.9);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -11.0]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 35 (The Forgotten Sequence) solves via 4-rune SEQUENTIAL cipher Φ→Δ→Ψ→Ω', () => {
    const sim = new WorldSimulation(getLevel('lvl_35_the_forgotten_sequence'), { mode: 'campaign' });
    walkPath(sim, [[6.8, -2.4]], 0.9);
    pressInteract(sim); // Φ
    walkPath(sim, [[-6.8, 2.8]], 0.9);
    pressInteract(sim); // Δ
    walkPath(sim, [[6.8, 2.8]], 0.9);
    pressInteract(sim); // Ψ
    walkPath(sim, [[-6.8, -2.4]], 0.9);
    pressInteract(sim); // Ω
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -10.8]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 36 (Archive Restoration) solves combining mirror beam + reconstruction + 2 shards + 3-rune triad', () => {
    const sim = new WorldSimulation(getLevel('lvl_36_archive_restoration'), { mode: 'campaign' });
    // Rotate archive mirror -> emerald beam hits receptor -> reconstructs Grand Bridge!
    walkPath(sim, [[-6, 3.4]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('brec_36')).toBe(true);
    waitUntil(sim, () => (sim.reconstructions.get('rc_36_bridge')?.progress ?? 0) >= 0.95, 300, 'grand bridge');
    // Deliver Chronicle W
    walkPath(sim, [[-8.6, 6.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 1.0], [0, -4.5], [-4.8, -4.8]], 1.1);
    pressInteract(sim);
    // Deliver Chronicle E
    walkPath(sim, [[0, -4.5], [0, 1.0], [8.6, 6.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 1.0], [0, -4.5], [4.8, -4.8]], 1.1);
    pressInteract(sim);
    // 3-rune sequence Δ -> Φ -> Ψ
    walkPath(sim, [[-7.5, -7.2]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[0, -6.2]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[7.5, -7.2]], 0.9);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -11.4]], 0.9);
    expect(sim.completed).toBe(true);
  });

  // --- WORLD X: THE TEMPORAL FRONTIER (Chambers 37–40) ---
  it('Chamber 37 (Temporal Lock) freezes a 5s timed gate/bridge for 16s in golden stasis', () => {
    const sim = new WorldSimulation(getLevel('lvl_37_temporal_lock'), { mode: 'campaign' });
    // Hit 6s timed switch, immediately freeze it with Golden Temporal Lock (16s)!
    walkPath(sim, [[-4.4, 6.2]], 0.6);
    pressInteract(sim);
    expect(sim.getSignal('sw_37_timed')).toBe(true);
    walkPath(sim, [[0.8, 6.2]], 0.6);
    pressInteract(sim);
    expect(sim.getSignal('tl_37_main')).toBe(true);
    // Wait 7 full seconds (> 6s normal switch duration!) to prove Temporal Lock truly froze it!
    waitTicks(sim, 420);
    expect(sim.getSignal('sw_37_timed')).toBe(true);
    // Grab Chrono Cell & cross frozen bridge + frozen door!
    walkPath(sim, [[5.8, 6.8]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 2.0], [0, -6.6]], 1.1);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -11.2]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 38 (Echo Network) solves via 4 cardinal relays + teleporters + mirror + temporal lock', () => {
    const sim = new WorldSimulation(getLevel('lvl_38_echo_network'), { mode: 'campaign' });
    // Loop 1: Echo 01 warps West & holds IX plate
    walkPath(sim, [[-5.2, 7.2]], 0.6);
    waitUntil(sim, () => sim.player.position.x < -7.5, 120, 'warp west');
    walkPath(sim, [[-8.8, 0]], 0.55);
    sim.finishLoopAndReset();

    // Loop 2: Echo 02 warps East & holds III plate
    walkPath(sim, [[5.2, 7.2]], 0.6);
    waitUntil(sim, () => sim.player.position.x > 7.5, 120, 'warp east');
    walkPath(sim, [[8.8, 0]], 0.55);
    sim.finishLoopAndReset();

    // Loop 3: Rotate Solar Mirror, hit Center Chime, freeze with Temporal Lock, exit!
    walkPath(sim, [[3.0, -4.1]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('brec_38')).toBe(true);
    walkPath(sim, [[-1.6, 3.4]], 0.9);
    pressInteract(sim);
    walkPath(sim, [[1.6, 3.4]], 0.9);
    pressInteract(sim);
    waitUntil(sim, () => sim.exitUnlocked, 400, 'exit_38');
    walkPath(sim, [[0, -11.4]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 39 (Reality Collapse) freezes deterministic transforming spans with Temporal Locks', () => {
    const sim = new WorldSimulation(getLevel('lvl_39_reality_collapse'), { mode: 'campaign' });
    // Lock Span I while solid (tick 0..360 starts solid)
    walkPath(sim, [[3.6, 7.4]], 0.9);
    pressInteract(sim);
    expect(sim.transformingBlocks.get('tb_39_1')?.locked).toBe(true);
    // Grab Continuum Shard & cross frozen Span I to mid platform
    walkPath(sim, [[-3.8, 8.6]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[0, 6.2], [0, 0]], 0.8);
    // Wait until Span II is solid, lock it, then cross to north sanctuary!
    walkPath(sim, [[3.6, -0.6]], 0.9);
    waitUntil(sim, () => Boolean(sim.transformingBlocks.get('tb_39_2')?.solid), 600, 'span II solid');
    pressInteract(sim);
    expect(sim.transformingBlocks.get('tb_39_2')?.locked).toBe(true);
    walkPath(sim, [[0, -1.5], [0, -7.2], [-3.2, -7.8]], 1.1);
    pressInteract(sim);
    walkPath(sim, [[3.4, -7.8]], 0.9);
    pressInteract(sim);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -11.4]], 0.9);
    expect(sim.completed).toBe(true);
  });

  it('Chamber 40 (The Nexus Beyond) solves combining all 11 mechanics + multi-Afterimage coordination', () => {
    const sim = new WorldSimulation(getLevel('lvl_40_the_nexus_beyond'), { mode: 'campaign' });
    // Verify all 11 required mechanics exist in Chamber 40
    expect(sim.level.plates.length).toBeGreaterThanOrEqual(2);
    expect(sim.level.switches.some((s) => s.kind === 'timed')).toBe(true);
    expect(sim.level.movingPlatforms.length).toBeGreaterThanOrEqual(1);
    expect(sim.level.items.some((i) => i.kind === 'energy_cell')).toBe(true);
    expect((sim.level.gravityZones ?? []).length).toBeGreaterThanOrEqual(1);
    expect((sim.level.mirrors ?? []).length).toBeGreaterThanOrEqual(1);
    expect((sim.level.phaseBlocks ?? []).length).toBeGreaterThanOrEqual(1);
    expect(sim.level.teleporters.length).toBeGreaterThanOrEqual(2);
    expect((sim.level.reconstructions ?? []).length).toBeGreaterThanOrEqual(1);
    expect((sim.level.temporalLocks ?? []).length).toBeGreaterThanOrEqual(1);
    expect((sim.level.transformingBlocks ?? []).length).toBeGreaterThanOrEqual(1);

    // Loop 1: Echo 01 holds East Gravity Lift pad so Echo 02 can ascend to Orbital Seal
    walkPath(sim, [[9.8, 7.4]], 0.55);
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 2: Echo 02 holds Horizon Plate after toggling Phase Bridge & rotating Nexus Mirror
    walkPath(sim, [[-6.0, 6.4]], 0.9);
    pressInteract(sim); // Rotate Nexus Mirror -> brec_40 active!
    walkPath(sim, [[-9.8, 7.4]], 0.9);
    pressInteract(sim); // Toggle Phase Bridge A/B -> pb_40_west solid!
    walkPath(sim, [[-3.2, -2.2]], 0.55); // Hold Horizon Plate!
    waitTicks(sim, 30);
    sim.finishLoopAndReset();

    // Loop 3: Echo 03 delivers Reactor Energy Cell across West Phase Bridge -> rec_40_cell!
    walkPath(sim, [[-8.2, 10.2]], 0.9);
    pressGrab(sim);
    waitUntil(sim, () => Boolean(sim.phaseBlocks.get('pb_40_west')?.solid), 600, 'west phase bridge');
    walkPath(sim, [[-10.0, 2.0], [-10.0, -5.5]], 1.1);
    pressInteract(sim);
    expect(sim.getSignal('rec_40_cell')).toBe(true);
    sim.finishLoopAndReset();

    // Loop 4 (Live runner): Deliver Origin Memory -> rebuild Causeway -> ride East Updraft -> flip Orbital Seal -> hit Timed Switch + Temporal Lock -> enter Nexus Beyond!
    walkPath(sim, [[8.2, 10.2]], 0.9);
    pressGrab(sim);
    walkPath(sim, [[4.8, 1.5]], 1.1);
    pressInteract(sim);
    expect(sim.getSignal('rec_40_mem')).toBe(true);
    waitUntil(sim, () => sim.getSignal('plate_40_grav'), 500, 'gravity lift pad');
    walkPath(sim, [[9.8, 3.4]], 0.7);
    waitUntil(sim, () => sim.player.position.y >= 3.25, 400, 'east observatory lift');
    walkPath(sim, [[9.8, -2.0]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('sw_40_grav_high')).toBe(true);
    // Step back down to main deck, trigger Timed Pulse + Golden Stasis Lock while final transforming span is solid!
    walkPath(sim, [[6.0, -2.0], [3.2, -1.2]], 0.6);
    pressInteract(sim);
    walkPath(sim, [[-0.8, -1.2]], 0.6);
    waitUntil(sim, () => Boolean(sim.transformingBlocks.get('tb_40_span')?.solid), 600, 'final span solid');
    pressInteract(sim);
    waitUntil(
      sim,
      () => sim.exitUnlocked && (sim.reconstructions.get('rc_40_causeway')?.progress ?? 0) >= 0.95,
      800,
      'exit_40 unlocked'
    );
    walkPath(sim, [[0, -13.2]], 0.9);
    expect(sim.completed).toBe(true);
  });
});

// ===========================================================================
// 2. DETERMINISM, RESET INTEGRITY, EXTENSIBLE REGISTRY, REWARDS & CINEMATIC
// ===========================================================================
describe('Chapter II Architecture, Determinism, Progression & Rewards', () => {
  it('resets all Chapter II mechanics cleanly back to tick-0 defaults on resetWorld()', () => {
    const sim = new WorldSimulation(getLevel('lvl_40_the_nexus_beyond'), { mode: 'campaign' });
    walkPath(sim, [[-6.0, 6.4]], 0.9);
    pressInteract(sim);
    expect(sim.getSignal('brec_40')).toBe(true);
    walkPath(sim, [[-0.8, -1.2]], 0.6);
    pressInteract(sim);
    expect(sim.getSignal('tl_40_core')).toBe(true);

    sim.resetWorld(true);
    expect(sim.tick).toBe(0);
    expect(sim.getSignal('brec_40')).toBe(false);
    expect(sim.getSignal('tl_40_core')).toBe(false);
    expect(sim.mirrors.get('mir_40_a')?.angleIndex).toBe(0);
    expect(sim.reconstructions.get('rc_40_causeway')?.progress).toBe(0);
    expect(sim.exitUnlocked).toBe(false);
  });

  it('automatically unlocks Chapter II & Chamber 21 when existing save completed Chamber 20 without resetting progress', () => {
    const legacy = sanitizeSaveData({
      schemaVersion: 1,
      glitchCoins: 777,
      xp: 1234,
      levelProgress: {
        lvl_20_second_sixty_one: {
          levelId: 'lvl_20_second_sixty_one',
          completed: true,
          stars: 3,
          bestTimelines: 3,
          bestTimeSeconds: 41.2,
          completions: 1,
          noConflictClear: true,
          terminalsRead: [],
          lastCompletedAt: 1700000000000,
        },
      },
      ownedCosmetics: ['skin_original', 'skin_neon'],
    });
    expect(legacy.glitchCoins).toBe(777);
    expect(legacy.xp).toBe(1234);
    expect(legacy.ownedCosmetics).toContain('skin_neon');

    const ch2 = CHAPTER_DEFINITIONS.find((c) => c.id === 'ch_2')!;
    const lvl21 = getLevel('lvl_21_gravity_shift');
    expect(isChapterUnlocked(ch2, {})).toBe(false);
    expect(isLevelUnlocked(lvl21, {})).toBe(false);
    expect(isChapterUnlocked(ch2, legacy.levelProgress)).toBe(true);
    expect(isLevelUnlocked(lvl21, legacy.levelProgress)).toBe(true);
  });

  it('supports unlimited future chapters (synthetic Chapter III) with zero hardcoded max limits', () => {
    const syntheticWorlds: WorldDefinition[] = [
      ...WORLD_DEFINITIONS,
      {
        id: 'vault', // reuse valid theme type for synthetic test
        chapterId: 'ch_3',
        orderInChapter: 1,
        globalOrder: 13,
        romanNumeral: 'XI',
        name: 'Synthetic Horizon',
        subtitle: 'Future Chapter Probe',
        accentHex: '#FFFFFF',
        secondaryHex: '#38BDF8',
        bgGradient: 'linear-gradient(#000, #111)',
        mechanicsHighlights: ['Probe'],
      },
    ];
    const syntheticChapters: ChapterDefinition[] = [
      ...CHAPTER_DEFINITIONS,
      {
        id: 'ch_3',
        number: 3,
        romanNumeral: 'III',
        title: 'Echoes Unbound',
        subtitle: 'Synthetic Future Test',
        description: 'Validates dynamic campaign math.',
        accentHex: '#38BDF8',
        secondaryHex: '#FFFFFF',
        bgGradient: 'linear-gradient(#000, #111)',
        worldIds: ['vault'],
        unlockAfterChapterId: 'ch_2',
        unlockAfterLevelId: 'lvl_40_the_nexus_beyond',
        released: true,
      },
    ];
    const syntheticLevels: LevelDefinition[] = [
      ...CAMPAIGN_LEVELS,
      ...[41, 42, 43, 44].map((n) =>
        baseLevel({
          id: `lvl_${n}_probe`,
          number: n,
          chapterId: 'ch_3',
          name: `Probe ${n}`,
          worldId: 'vault',
          worldName: 'Synthetic Horizon',
          subtitle: 'Probe',
          objective: 'Test',
          spawn: { x: 0, y: 0, z: 0 },
          exit: { id: `exit_${n}`, position: { x: 0, y: 0, z: -5 }, condition: { op: 'SIGNAL', targetId: 'x' } },
        })
      ),
    ];

    const summary = getOverallCampaignProgress({}, syntheticLevels, syntheticChapters, syntheticWorlds);
    expect(summary.totalChapters).toBe(3);
    expect(summary.totalLevels).toBe(44);
    expect(summary.maxStars).toBe(132);

    const ch3Summary = getChapterProgress(syntheticChapters[2], {}, syntheticLevels, syntheticChapters);
    expect(ch3Summary.unlocked).toBe(false);
    expect(ch3Summary.totalLevels).toBe(4);
    const unlockedCh3 = getChapterProgress(
      syntheticChapters[2],
      {
        lvl_40_the_nexus_beyond: {
          levelId: 'lvl_40_the_nexus_beyond',
          completed: true,
          stars: 2,
          bestTimelines: 4,
          bestTimeSeconds: 48,
          completions: 1,
          noConflictClear: true,
          terminalsRead: [],
          lastCompletedAt: Date.now(),
        },
      },
      syntheticLevels,
      syntheticChapters
    );
    expect(unlockedCh3.unlocked).toBe(true);
  });

  it('ships 47 achievements & 48 cosmetics, grants exclusive world/chapter rewards once only, and keeps base migration immutable', () => {
    expect(ACHIEVEMENTS).toHaveLength(47);
    expect(COSMETIC_ITEMS).toHaveLength(48);

    const save = createDefaultSaveData();
    for (const lvl of CAMPAIGN_LEVELS) {
      save.levelProgress[lvl.id] = {
        levelId: lvl.id,
        completed: true,
        stars: 3,
        bestTimelines: lvl.parTimelines,
        bestTimeSeconds: lvl.parSeconds,
        completions: 1,
        noConflictClear: true,
        terminalsRead: [],
        lastCompletedAt: Date.now(),
      };
    }
    save.stats.totalMemoryFragmentsDelivered = 6;
    save.stats.totalTemporalLocks = 6;
    save.stats.totalMirrorsRotated = 10;

    const first = evaluateAchievements(save, {
      activeAfterimages: 4,
      justCompleted: {
        levelId: 'lvl_40_the_nexus_beyond',
        stars: 3,
        timelinesUsed: 4,
        parTimelines: 4,
        secondsRemaining: 12,
        conflicts: 0,
        mode: 'campaign',
      },
    });
    expect(first.nextSave.ownedCosmetics).toContain('skin_gravity_phantom');
    expect(first.nextSave.ownedCosmetics).toContain('skin_reactor_core');
    expect(first.nextSave.ownedCosmetics).toContain('skin_quantum_mirage');
    expect(first.nextSave.ownedCosmetics).toContain('skin_archive_guardian');
    expect(first.nextSave.ownedCosmetics).toContain('trail_golden_timeline');
    expect(first.nextSave.ownedCosmetics).toContain('skin_eternal_echo');
    expect(first.nextSave.unlockedAchievements.beyond_the_loop).toBeDefined();
    expect(first.nextSave.unlockedAchievements.forty_chambers).toBeDefined();
    expect(first.nextSave.unlockedAchievements.nexus_discovered).toBeDefined();
    expect(first.nextSave.unlockedAchievements.chrono_legend).toBeDefined();

    // Second pass must grant ZERO duplicate coins, XP, achievements, or cosmetics!
    const second = evaluateAchievements(first.nextSave);
    expect(second.newlyUnlocked).toHaveLength(0);
    expect(second.newlyUnlockedCosmetics).toHaveLength(0);
    expect(second.nextSave.glitchCoins).toBe(first.nextSave.glitchCoins);
    expect(second.nextSave.xp).toBe(first.nextSave.xp);

    // Verify all 5 world progress cards report 100% completion
    for (const w of WORLD_DEFINITIONS) {
      expect(getWorldProgress(w, save.levelProgress).completed).toBe(true);
    }

    // Verify Chapter II completion cinematic contains exact verbatim required lines
    const cineSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/screens/ChapterCompletionScreen.tsx'),
      'utf8'
    );
    expect(cineSrc).toContain('AFTERIMAGE');
    expect(cineSrc).toContain('CHAPTER II COMPLETE');
    expect(cineSrc).toContain('BEYOND THE LOOP');
    expect(cineSrc).toContain('40 CHAMBERS COMPLETED');
    expect(cineSrc).toContain('THE TIMELINE CONTINUES...');
  });
});
