import { describe, expect, it } from 'vitest';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { InputState } from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';

/**
 * Genuine 60 Hz headless playthrough driver.
 * Walks the real player capsule using normalized camera-relative InputState,
 * invokes real grab/interact presses, finishes real loops to record Afterimages,
 * and asserts every single one of the 10 Campaign Levels solves genuinely!
 */
function walkTo(
  sim: WorldSimulation,
  tx: number,
  tz: number,
  opts: { maxTicks?: number; tol?: number; sprint?: boolean; stopIf?: () => boolean } = {}
): boolean {
  const maxTicks = opts.maxTicks ?? 900;
  const tol = opts.tol ?? 0.28;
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

function walkPath(sim: WorldSimulation, points: Array<[number, number]>, tol = 0.35): void {
  for (const [x, z] of points) {
    if (sim.completed) return;
    const ok = walkTo(sim, x, z, { tol });
    expect(
      ok,
      `Failed walking to (${x}, ${z}) from (${sim.player.position.x.toFixed(2)}, ${sim.player.position.z.toFixed(2)}) at tick ${sim.tick}`
    ).toBe(true);
  }
}

function waitUntil(sim: WorldSimulation, predicate: () => boolean, maxTicks = 1200, label = 'condition'): void {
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

function byId(id: string) {
  const lvl = CAMPAIGN_LEVELS.find((l) => l.id === id);
  if (!lvl) throw new Error(`Missing level ${id}`);
  return lvl;
}

describe('Headless 60 Hz Campaign Solver — All 10 Campaign Levels', () => {
  it('Level 01 — First Echo (1 Afterimage, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_01_first_echo'), { mode: 'campaign' });
    walkPath(sim, [[-6.2, 3.2]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    walkPath(sim, [[0, -1.2]]);
    waitUntil(sim, () => (sim.doors.get('door_01')?.progress ?? 0) > 0.85, 400, 'door_01 open');
    walkPath(sim, [[0, -8.0]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(1);
    expect(sim.conflicts).toHaveLength(0);
  });

  it('Level 02 — Double Take (2 Afterimages using crate, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_02_double_take'), { mode: 'campaign' });
    // Echo 1 grabs crate (-8.2, 8.2), drops on plate_left (-7.5, 2.5), then holds plate_right (7.5, 2.5)
    walkPath(sim, [[-7.2, 8.2]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('crate_02');
    walkPath(sim, [[-7.5, 3.2]]);
    grab(sim);
    expect(sim.player.carryingId).toBeNull();
    walkPath(sim, [[-4.0, 7.2], [4.0, 7.2], [7.5, 2.5]]);
    waitTicks(sim, 10);
    expect(sim.getSignal('plate_left')).toBe(true);
    expect(sim.getSignal('plate_right')).toBe(true);
    sim.finishLoopAndReset();

    // Echo 2 waits for outer door, walks onto plate_mid (0, -6.0)
    walkPath(sim, [[2.0, 6.0], [2.0, -1.5], [0, -1.5]]);
    waitUntil(sim, () => (sim.doors.get('door_outer')?.progress ?? 0) > 0.85, 900, 'door_outer open');
    walkPath(sim, [[0, -6.0]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Live walks through both doors to exit (0, -11.0)
    walkPath(sim, [[2.0, 6.0], [2.0, -1.5], [0, -1.5]]);
    waitUntil(sim, () => (sim.doors.get('door_inner')?.progress ?? 0) > 0.85, 1100, 'door_inner open');
    walkPath(sim, [[0, -11.0]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
    expect(sim.conflicts).toHaveLength(0);
  });

  it('Level 03 — Perfect Timing (2 Afterimages, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_03_perfect_timing'), { mode: 'campaign' });
    walkPath(sim, [[-6.8, 6.2]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    walkPath(sim, [[6.0, 6.8]]);
    interact(sim);
    expect(sim.getSignal('sw_timed_03')).toBe(true);
    sim.finishLoopAndReset();

    walkPath(sim, [[0, 3.0]]);
    waitUntil(sim, () => {
      const mp = sim.movingPlatforms.get('mp_chasm_03')!;
      return Math.abs(mp.position.z - 1.3) < 0.45 && sim.getSignal('plate_drive_03');
    }, 600, 'mp_chasm_03 at south');
    walkPath(sim, [[0, 1.3]]);
    waitUntil(sim, () => sim.movingPlatforms.get('mp_chasm_03')!.position.z <= -3.7, 600, 'mp_chasm_03 at north');
    walkPath(sim, [[0, -6.4]]);
    waitUntil(sim, () => !sim.barriers.get('bar_03')?.active, 300, 'bar_03 inactive');
    walkPath(sim, [[0, -10.8]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
  });

  it('Level 04 — The Courier (2 Afterimages, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_04_the_courier'), { mode: 'campaign' });
    walkPath(sim, [[-6.2, 4.8]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2 grabs cube_04_a (-4.2, 8.2), crosses bridge, rides lift_04 up, inserts into rec_04_a (-4.5, -13.2)
    walkPath(sim, [[-3.5, 8.4]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_04_a');
    walkPath(sim, [[0, 3.2]]);
    waitUntil(sim, () => sim.bridges.get('bridge_04')?.extended === true, 400, 'bridge_04 extended');
    walkPath(sim, [[0, -8.5]]);
    waitUntil(sim, () => sim.movingPlatforms.get('lift_04')!.position.y < 0.05, 600, 'lift_04 bottom');
    walkPath(sim, [[0, -10.2]]);
    waitUntil(sim, () => sim.movingPlatforms.get('lift_04')!.position.y > 2.35, 600, 'lift_04 top');
    walkPath(sim, [[0, -12.6], [-3.8, -13.0]]);
    interact(sim);
    expect(sim.getSignal('rec_04_a')).toBe(true);
    sim.finishLoopAndReset();

    // Live grabs cube_04_b (4.2, 8.2), crosses bridge, rides lift up, inserts into rec_04_b (4.5, -13.2), enters exit
    walkPath(sim, [[3.5, 8.4]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_04_b');
    walkPath(sim, [[0, 3.2]]);
    waitUntil(sim, () => sim.bridges.get('bridge_04')?.extended === true, 400, 'bridge_04 extended');
    walkPath(sim, [[0, -8.5]]);
    waitUntil(sim, () => sim.movingPlatforms.get('lift_04')!.position.y < 0.05, 700, 'lift_04 bottom');
    walkPath(sim, [[0, -10.2]]);
    waitUntil(sim, () => sim.movingPlatforms.get('lift_04')!.position.y > 2.35, 700, 'lift_04 top');
    walkPath(sim, [[0, -12.6], [3.8, -13.0]]);
    interact(sim);
    expect(sim.getSignal('rec_04_b')).toBe(true);
    waitUntil(sim, () => sim.exitUnlocked, 900, 'exit_04 unlocked');
    walkPath(sim, [[0, -14.8]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
  });

  it('Level 05 — Sky Bridge (3 Afterimages, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_05_sky_bridge'), { mode: 'campaign' });
    walkPath(sim, [[6.2, 5.0]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2 grabs starter cube -> sock_05_1 (0, 2.1)
    walkPath(sim, [[3.5, 8.4]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_05_starter');
    walkPath(sim, [[0, 3.0]]);
    interact(sim);
    expect(sim.getSignal('sock_05_1')).toBe(true);
    sim.finishLoopAndReset();

    // Echo 3 waits for gen_05_item_1 -> sock_05_2 (0, -2.0)
    walkPath(sim, [[-3.5, 6.2]]);
    waitUntil(sim, () => sim.items.has('gen_05_item_1'), 600, 'gen_05_item_1 spawned');
    grab(sim);
    expect(sim.player.carryingId).toBe('gen_05_item_1');
    walkPath(sim, [[0, 2.8]]);
    waitUntil(sim, () => sim.getSignal('sock_05_1'), 600, 'sock_05_1 built');
    walkPath(sim, [[0, -1.0]]);
    interact(sim);
    expect(sim.getSignal('sock_05_2')).toBe(true);
    sim.finishLoopAndReset();

    // Live waits for gen_05_item_2 -> sock_05_3 (0, -6.1) -> exit (0, -13.6)
    walkPath(sim, [[-3.5, 6.2]]);
    waitUntil(sim, () => sim.items.has('gen_05_item_2'), 900, 'gen_05_item_2 spawned');
    const item2 = sim.items.get('gen_05_item_2')!;
    walkPath(sim, [[item2.position.x + 0.7, item2.position.z + 0.5]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('gen_05_item_2');
    walkPath(sim, [[0, 2.8]]);
    waitUntil(sim, () => sim.getSignal('sock_05_2'), 900, 'sock_05_2 built');
    walkPath(sim, [[0, -5.1]]);
    interact(sim);
    expect(sim.getSignal('sock_05_3')).toBe(true);
    expect(sim.exitUnlocked).toBe(true);
    walkPath(sim, [[0, -13.6]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(3);
  });

  it('Level 06 — Assembly Line (2 Afterimages, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_06_assembly_line'), { mode: 'campaign' });
    walkPath(sim, [[0, -2.2]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2 dispenses 2nd raw module at gen_06, grabs a refined core at the east stopper -> rec_06_a
    walkPath(sim, [[-8.6, 4.0]]);
    interact(sim);
    walkPath(sim, [[8.4, 3.8]]);
    waitUntil(
      sim,
      () => (sim.items.get('proc_06_out_1')?.position.x ?? 0) > 8.0,
      900,
      'proc_06_out_1 at east stopper'
    );
    grab(sim);
    const echoCoreId = sim.player.carryingId;
    expect(echoCoreId).toBe('proc_06_out_1');
    walkPath(sim, [[7.0, -4.5], [-3.6, -5.2]]);
    interact(sim);
    expect(sim.getSignal('rec_06_a')).toBe(true);
    sim.finishLoopAndReset();

    // Live waits for 2nd refined core at the east stopper -> rec_06_b -> exit
    walkPath(sim, [[8.4, 3.8]]);
    waitUntil(
      sim,
      () => {
        const c2 = sim.items.get('proc_06_out_2');
        return Boolean(c2 && c2.position.x > 7.6 && !c2.ownerId && !c2.lockedInId);
      },
      1500,
      'proc_06_out_2 at east stopper'
    );
    // Walk slightly next to proc_06_out_2 after Echo 2 has grabbed proc_06_out_1
    waitUntil(
      sim,
      () => sim.items.get('proc_06_out_1')?.ownerId !== null || sim.items.get('proc_06_out_1')?.lockedInId !== null,
      600,
      'Echo 2 cleared core 1'
    );
    const core2 = sim.items.get('proc_06_out_2')!;
    walkPath(sim, [[core2.position.x, 3.8]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('proc_06_out_2');
    walkPath(sim, [[7.0, -4.5], [3.6, -5.2]]);
    interact(sim);
    expect(sim.getSignal('rec_06_b')).toBe(true);
    waitUntil(sim, () => (sim.doors.get('door_06')?.progress ?? 0) > 0.85, 600, 'door_06 open');
    walkPath(sim, [[0, -10.8]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
  });

  it('Level 07 — Synchronization (Sequential 1→2→3 + rotating cross + teleporter)', () => {
    const sim = new WorldSimulation(byId('lvl_07_synchronization'), { mode: 'campaign' });

    const waitAligned = (label: string) => {
      waitUntil(
        sim,
        () => {
          const ang = sim.rotatingPlatforms.get('rot_07_a')!.angle;
          const mod = Math.abs(((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
          return mod < 0.08 || mod > Math.PI / 2 - 0.08;
        },
        400,
        label
      );
    };

    // Echo 1 holds Teleporter Power Plate (5.2, 7.8)
    walkPath(sim, [[5.2, 7.8]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2 crosses rotating cross to Alpha (1) then Beta (2)
    walkPath(sim, [[0, 5.2]]);
    waitAligned('rot align S');
    walkPath(sim, [[0, 0]], 0.45);
    waitAligned('rot align W');
    walkPath(sim, [[-6.2, 0], [-8.4, 0]]);
    interact(sim);
    expect(sim.getSignal('sw_seq_1')).toBe(true);

    walkPath(sim, [[-5.6, 0]]);
    waitAligned('rot align center');
    walkPath(sim, [[0, 0]], 0.45);
    waitAligned('rot align E');
    walkPath(sim, [[6.2, 0], [8.4, 0]]);
    interact(sim);
    expect(sim.getSignal('sw_seq_2')).toBe(true);
    sim.finishLoopAndReset();

    // Echo 3 steps onto tp_07_in (-6.2, 7.8) — stop walk as soon as teleport occurs!
    walkPath(sim, [[-4.0, 7.8]]);
    waitUntil(sim, () => sim.getSignal('plate_tp_07'), 400, 'teleporter powered');
    expect(
      walkTo(sim, -6.2, 7.8, { stopIf: () => sim.player.position.z < -5.0 })
    ).toBe(true);
    expect(sim.player.position.z).toBeLessThan(-5.0);
    walkPath(sim, [[-10.8, -9.8]]);
    waitUntil(sim, () => sim.getSignal('sw_seq_2'), 1500, 'sw_seq_2 active before gamma');
    waitTicks(sim, 10);
    interact(sim);
    expect(sim.getSignal('sw_seq_3')).toBe(true);
    expect(sim.getSignal('gate_seq_07')).toBe(true);
    sim.finishLoopAndReset();

    // Live crosses rotating cross north to exit (0, -10.4)
    walkPath(sim, [[0, 5.2]]);
    waitAligned('rot align S live');
    walkPath(sim, [[0, 0]], 0.45);
    waitAligned('rot align N live');
    walkPath(sim, [[0, -6.2], [0, -10.4]]);
    waitUntil(sim, () => sim.completed, 1800, 'exit_07 completed');
    expect(sim.completed).toBe(true);
  });

  it('Level 08 — Power Grid (Solar cubes + barrier + SIMULTANEOUS twin relays, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_08_power_grid'), { mode: 'campaign' });

    // Echo 1: cube_08_w -> rec_08_w, triggers sw_08_gate, steps onto plate_08_w at tick 650
    walkPath(sim, [[-9.5, 8.6]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_08_w');
    walkPath(sim, [[-10.2, -4.0]]);
    interact(sim);
    expect(sim.getSignal('rec_08_w')).toBe(true);
    walkPath(sim, [[-7.2, 2.8], [-0.8, 2.8]]);
    interact(sim);
    expect(sim.getSignal('sw_08_gate')).toBe(true);
    walkPath(sim, [[-7.2, 1.8]]);
    waitUntil(sim, () => sim.tick >= 650, 800, 'sync tick 650');
    walkPath(sim, [[-10.2, 1.8]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2: cube_08_e -> rec_08_e, steps onto plate_08_e at tick 650
    walkPath(sim, [[9.5, 8.6]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_08_e');
    walkPath(sim, [[10.2, -0.4]]);
    waitUntil(sim, () => !sim.barriers.get('bar_08_e')?.active, 700, 'bar_08_e dropped');
    walkPath(sim, [[10.2, -4.0]]);
    interact(sim);
    expect(sim.getSignal('rec_08_e')).toBe(true);
    walkPath(sim, [[8.2, 1.8]]);
    waitUntil(sim, () => sim.tick >= 650, 800, 'sync tick 650 east');
    walkPath(sim, [[10.2, 1.8]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Live enters Sanctuary Gate -> exit
    walkPath(sim, [[0, 4.5], [1.8, 2.8], [0, -5.8]]);
    waitUntil(sim, () => (sim.doors.get('door_08')?.progress ?? 0) > 0.85, 1100, 'door_08 open');
    walkPath(sim, [[0, -11.0]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
  });

  it('Level 09 — The City Within (Construct all 3 rising monuments, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_09_city_within'), { mode: 'campaign' });

    walkPath(sim, [[-9.8, 1.8]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 2 builds Solar Spire & Hydro Dome
    walkPath(sim, [[8.8, 7.5]]);
    grab(sim);
    walkPath(sim, [[-7.0, -4.5]]);
    interact(sim);
    expect(sim.getSignal('sock_solar')).toBe(true);

    walkPath(sim, [[8.8, 3.0]]);
    grab(sim);
    walkPath(sim, [[7.0, -4.5]]);
    interact(sim);
    expect(sim.getSignal('sock_hydro')).toBe(true);
    sim.finishLoopAndReset();

    // Live refines raw module -> builds Chrono Tower -> exit
    walkPath(sim, [[-7.0, 6.2]]);
    waitUntil(sim, () => sim.items.has('gen_09_item_1'), 600, 'gen_09_item_1 spawned');
    grab(sim);
    expect(sim.player.carryingId).toBe('gen_09_item_1');
    walkPath(sim, [[-1.0, 5.2]]);
    interact(sim);
    waitUntil(sim, () => sim.items.has('proc_09_out_1'), 400, 'refined core emitted');
    walkPath(sim, [[0, 1.8]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('proc_09_out_1');
    walkPath(sim, [[0, -4.4]]);
    interact(sim);
    expect(sim.getSignal('sock_chrono')).toBe(true);
    waitUntil(sim, () => sim.exitUnlocked, 900, 'all 3 monuments built');
    walkPath(sim, [[0, -11.6]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(2);
  });

  it('Level 10 — The Final Loop (3 Afterimages, 3★ par)', () => {
    const sim = new WorldSimulation(byId('lvl_10_final_loop'), { mode: 'campaign' });

    walkPath(sim, [[-7.8, 8.4]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    walkPath(sim, [[7.8, 8.4]]);
    waitTicks(sim, 10);
    sim.finishLoopAndReset();

    // Echo 3 carries Origin Cube across Void Bridge -> Origin Receiver
    walkPath(sim, [[-3.5, 11.4]]);
    grab(sim);
    expect(sim.player.carryingId).toBe('cube_10_origin');
    walkPath(sim, [[0, 5.2]]);
    waitUntil(sim, () => sim.bridges.get('bridge_10_void')?.extended === true, 500, 'bridge_10_void extended');
    walkPath(sim, [[0, -3.5], [-6.6, -5.2]]);
    interact(sim);
    expect(sim.getSignal('rec_10_origin')).toBe(true);
    sim.finishLoopAndReset();

    // Live crosses Void Bridge, hits Omega Switch, rides ascending shuttle to Origin Portal
    walkPath(sim, [[0, 5.2]]);
    waitUntil(sim, () => sim.bridges.get('bridge_10_void')?.extended === true, 500, 'bridge_10_void extended');
    walkPath(sim, [[0, -3.5], [6.6, -5.2]]);
    interact(sim);
    expect(sim.getSignal('sw_10_omega')).toBe(true);
    walkPath(sim, [[0, -8.5]]);
    waitUntil(sim, () => sim.movingPlatforms.get('mp_10_ascend')!.position.y < 0.05, 600, 'mp_10_ascend at start');
    walkPath(sim, [[0, -10.3]]);
    waitUntil(sim, () => sim.movingPlatforms.get('mp_10_ascend')!.position.y > 1.35, 600, 'mp_10_ascend at crown');
    walkPath(sim, [[0, -14.8]]);
    waitUntil(sim, () => sim.exitUnlocked, 900, 'exit_10 unlocked');
    walkPath(sim, [[0, -17.6]]);
    expect(sim.completed).toBe(true);
    expect(sim.timelineManager.getAll()).toHaveLength(3);
    expect(sim.conflicts).toHaveLength(0);
  });
});
