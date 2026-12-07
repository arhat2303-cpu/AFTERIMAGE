import type {
  ChamberSolutionPlan,
  SolutionCondition,
  SolutionStep,
} from '@/game/assistance/solutionPlanner';
import type { WorldSimulation } from '@/game/core/simulation';

/**
 * AFTERIMAGE — TEMPORAL ASSISTANCE SOLUTION LIBRARY (all 40 campaign chambers)
 *
 * Each entry ships:
 *  - a chamber-specific written Temporal Hint (mechanic-focused, non-spoiling),
 *  - a staged, deterministic Echo Guide solution plan that is executed at 60 Hz by the
 *    *real* WorldSimulation in `tests/unit/temporalAssistance.test.ts`, plus
 *  - the interaction targets highlighted in cyan per guided stage.
 *
 * The plans below are faithful transcriptions of the proven headless solver routes in
 * `tests/unit/campaignSolver.test.ts`, `tests/unit/chapterTwoSolver.test.ts` and
 * `tests/unit/expansionVerification.test.ts`. If a plan ever stops clearing its chamber
 * (e.g. after a chamber rebalance), the test suite fails and the guild registry refuses to
 * publish the guide — an unverified guide can never be sold.
 */

export interface ChamberHintEntry {
  levelId: string;
  hint: string;
  followUpHint: string;
  highlightIds: string[];
}

// ---------------------------------------------------------------------------
// Plan DSL helpers
// ---------------------------------------------------------------------------
const w = (
  points: Array<[number, number]>,
  tol?: number,
  extra: Partial<SolutionStep> = {}
): SolutionStep[] =>
  points.map(([x, z]) => ({ at: [x, z], ...(tol !== undefined ? { tol } : {}), ...extra }));

const go = (
  x: number,
  z: number,
  tol?: number,
  extra: Partial<SolutionStep> = {}
): SolutionStep => ({ at: [x, z], ...(tol !== undefined ? { tol } : {}), ...extra });

const hold = (holdTicks: number): SolutionStep => ({ holdTicks });

const act = (action: 'interact' | 'grab' = 'interact'): SolutionStep => ({ action });

const when = (until: SolutionCondition, untilTicks = 1200): SolutionStep => ({
  until,
  untilTicks,
});

const P = {
  door01: (s: WorldSimulation) => (s.doors.get('door_01')?.progress ?? 0) > 0.85,
  doorOuter: (s: WorldSimulation) => (s.doors.get('door_outer')?.progress ?? 0) > 0.85,
  doorInner: (s: WorldSimulation) => (s.doors.get('door_inner')?.progress ?? 0) > 0.85,
  door06: (s: WorldSimulation) => (s.doors.get('door_06')?.progress ?? 0) > 0.85,
  door08: (s: WorldSimulation) => (s.doors.get('door_08')?.progress ?? 0) > 0.85,
  door23: (s: WorldSimulation) => (s.doors.get('door_23')?.progress ?? 0) > 0.85,
  chasmSouth: (s: WorldSimulation) => {
    const mp = s.movingPlatforms.get('mp_chasm_03');
    return Boolean(mp && Math.abs(mp.position.z - 1.3) < 0.45 && s.getSignal('plate_drive_03'));
  },
  chasmNorth: (s: WorldSimulation) => (s.movingPlatforms.get('mp_chasm_03')?.position.z ?? 0) <= -3.7,
  bar03Off: (s: WorldSimulation) => !s.barriers.get('bar_03')?.active,
  bridge04: (s: WorldSimulation) => s.bridges.get('bridge_04')?.extended === true,
  lift04Bottom: (s: WorldSimulation) => (s.movingPlatforms.get('lift_04')?.position.y ?? 99) < 0.05,
  lift04Top: (s: WorldSimulation) => (s.movingPlatforms.get('lift_04')?.position.y ?? 0) > 2.35,
  gen05Item1: (s: WorldSimulation) => s.items.has('gen_05_item_1'),
  gen05Item2: (s: WorldSimulation) => s.items.has('gen_05_item_2'),
  sock051: (s: WorldSimulation) => s.getSignal('sock_05_1'),
  sock052: (s: WorldSimulation) => s.getSignal('sock_05_2'),
  core06Out1East: (s: WorldSimulation) => (s.items.get('proc_06_out_1')?.position.x ?? 0) > 8.0,
  core06Out1Cleared: (s: WorldSimulation) => {
    const it = s.items.get('proc_06_out_1');
    return Boolean(it && (it.ownerId !== null || it.lockedInId !== null));
  },
  core06Out2Free: (s: WorldSimulation) => {
    const c2 = s.items.get('proc_06_out_2');
    return Boolean(c2 && c2.position.x > 7.6 && !c2.ownerId && !c2.lockedInId);
  },
  rot07Aligned: (s: WorldSimulation) => {
    const ang = s.rotatingPlatforms.get('rot_07_a')?.angle ?? 0;
    const mod = Math.abs(((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
    return mod < 0.08 || mod > Math.PI / 2 - 0.08;
  },
  rot15Ready: (s: WorldSimulation) => {
    const ang = s.rotatingPlatforms.get('rot_15_a')?.angle ?? 0;
    const mod = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    return mod > Math.PI / 2 - 0.14 || mod < 0.06;
  },
  tick650: (s: WorldSimulation) => s.tick >= 650,
  bar08eDropped: (s: WorldSimulation) => !s.barriers.get('bar_08_e')?.active,
  gen09Item1: (s: WorldSimulation) => s.items.has('gen_09_item_1'),
  proc09Out1: (s: WorldSimulation) => s.items.has('proc_09_out_1'),
  bridge10: (s: WorldSimulation) => s.bridges.get('bridge_10_void')?.extended === true,
  ascendStart: (s: WorldSimulation) => (s.movingPlatforms.get('mp_10_ascend')?.position.y ?? 99) < 0.05,
  ascendCrown: (s: WorldSimulation) => (s.movingPlatforms.get('mp_10_ascend')?.position.y ?? 0) > 1.35,
  exitUnlocked: (s: WorldSimulation) => s.exitUnlocked,
  gateXor11: (s: WorldSimulation) => s.getSignal('gate_xor_11'),
  elevATop: (s: WorldSimulation) => s.player.position.y >= 2.3,
  elevBTop: (s: WorldSimulation) => s.player.position.y >= 4.9,
  gateHold13: (s: WorldSimulation) => s.getSignal('gate_hold_13'),
  plate14Bridge: (s: WorldSimulation) => s.getSignal('plate_14_br'),
  alarmOff: (s: WorldSimulation) => !s.getSignal('sw_14_alarm'),
  rec14a: (s: WorldSimulation) => s.getSignal('rec_14_a'),
  plate15Tp: (s: WorldSimulation) => s.getSignal('plate_15_tp'),
  sw15w: (s: WorldSimulation) => s.getSignal('sw_15_w'),
  westTeleported: (s: WorldSimulation) => s.player.position.x < -8.0,
  core16W: (s: WorldSimulation) =>
    Array.from(s.items.values()).some(
      (x) => x.kind === 'refined_core' && x.visible && !x.lockedInId && x.position.x < 0
    ),
  core16E: (s: WorldSimulation) =>
    Array.from(s.items.values()).some(
      (x) => x.kind === 'refined_core' && x.visible && !x.lockedInId && x.position.x > 0
    ),
  plate17w: (s: WorldSimulation) => s.getSignal('plate_17_w'),
  plate17e: (s: WorldSimulation) => s.getSignal('plate_17_e'),
  sw171: (s: WorldSimulation) => s.getSignal('sw_17_1'),
  gen18Cube: (s: WorldSimulation) =>
    Array.from(s.items.values()).some(
      (x) => x.spawnedRuntime && x.kind === 'energy_cube' && x.visible && !x.lockedInId
    ),
  proc18Core: (s: WorldSimulation) =>
    Array.from(s.items.values()).some(
      (x) => x.kind === 'refined_core' && x.visible && !x.lockedInId
    ),
  sk18Bridge: (s: WorldSimulation) => s.getSignal('sk_18_br'),
  sk18Chrono: (s: WorldSimulation) => s.getSignal('sk_18_chr'),
  lift19Bottom: (s: WorldSimulation) => (s.movingPlatforms.get('lift_19')?.position.y ?? 99) <= -0.1,
  lift19Top: (s: WorldSimulation) => s.player.position.y >= 2.5,
  plate20e: (s: WorldSimulation) => s.getSignal('plate_20_e'),
  teleportedPod: (s: WorldSimulation) => s.player.position.x > 13.0,
  bothAnchors20: (s: WorldSimulation) => s.getSignal('plate_20_w') && s.getSignal('plate_20_e'),
  sovereignSeal: (s: WorldSimulation) => s.getSignal('sw_20_pod'),
  lift20Bottom: (s: WorldSimulation) => (s.movingPlatforms.get('lift_20')?.position.y ?? 99) <= -0.1,
  lift20Top: (s: WorldSimulation) => s.player.position.y >= 2.35,
  plate21Base: (s: WorldSimulation) => s.getSignal('plate_21_base'),
  lift21Top: (s: WorldSimulation) => s.player.position.y >= 4.05,
  grounded: (s: WorldSimulation) => s.player.grounded,
  sw22Lowg: (s: WorldSimulation) => s.getSignal('sw_22_lowg'),
  plate22w: (s: WorldSimulation) => s.getSignal('plate_22_w'),
  plate22e: (s: WorldSimulation) => s.getSignal('plate_22_e'),
  shuttle22South: (s: WorldSimulation) =>
    Math.abs((s.movingPlatforms.get('mp_22_n')?.position.z ?? -9) - -2.4) < 0.7,
  shuttle22North: (s: WorldSimulation) => (s.movingPlatforms.get('mp_22_n')?.position.z ?? 0) <= -5.0,
  ceilingSnap23: (s: WorldSimulation) => Boolean(s.player.gravityFlipped) && s.player.position.y >= 4.0,
  plate23Ceil: (s: WorldSimulation) => s.getSignal('plate_23_ceil'),
  ceilingSnap24: (s: WorldSimulation) => Boolean(s.player.gravityFlipped) && s.player.position.y >= 3.5,
  plate24Ceil: (s: WorldSimulation) => s.getSignal('plate_24_ceil'),
  eastLift24: (s: WorldSimulation) => s.player.position.y >= 3.65,
  causeway34: (s: WorldSimulation) => (s.reconstructions.get('rc_34_causeway')?.progress ?? 0) >= 0.95,
  stairs34: (s: WorldSimulation) => (s.reconstructions.get('rc_34_stairs')?.progress ?? 0) >= 0.95,
  bridge36: (s: WorldSimulation) => (s.reconstructions.get('rc_36_bridge')?.progress ?? 0) >= 0.95,
  eastTeleport38: (s: WorldSimulation) => s.player.position.x > 7.5,
  westTeleport38: (s: WorldSimulation) => s.player.position.x < -7.5,
  span2Solid39: (s: WorldSimulation) => Boolean(s.transformingBlocks.get('tb_39_2')?.solid),
  westPhaseBridge40: (s: WorldSimulation) => Boolean(s.phaseBlocks.get('pb_40_west')?.solid),
  phaseB30: (s: WorldSimulation) => Boolean(s.phaseBlocks.get('pb_30_b1')?.solid),
  phaseA2_30: (s: WorldSimulation) => Boolean(s.phaseBlocks.get('pb_30_a2')?.solid),
  eastBridge31: (s: WorldSimulation) => Boolean(s.phaseBlocks.get('pb_31_ebr')?.solid),
  westBridge31: (s: WorldSimulation) => Boolean(s.phaseBlocks.get('pb_31_wbr')?.solid),
  rec28wExit: (s: WorldSimulation) => Boolean(s.getSignal('rec_28_w') && s.exitUnlocked),
  sealed23: (s: WorldSimulation) => Boolean(s.getSignal('plate_23_ceil') && s.exitUnlocked),
  plate40Grav: (s: WorldSimulation) => s.getSignal('plate_40_grav'),
  orbitLift40: (s: WorldSimulation) => s.player.position.y >= 3.25,
  span40Solid: (s: WorldSimulation) => Boolean(s.transformingBlocks.get('tb_40_span')?.solid),
  exit40: (s: WorldSimulation) =>
    Boolean(
      s.exitUnlocked && (s.reconstructions.get('rc_40_causeway')?.progress ?? 0) >= 0.95
    ),
};

// ---------------------------------------------------------------------------
// TEMPORAL HINTS — one precise mechanic nudge per chamber
// ---------------------------------------------------------------------------
export const CHAMBER_HINTS: Record<string, ChamberHintEntry> = {
  lvl_01_first_echo: {
    levelId: 'lvl_01_first_echo',
    hint: 'Your first Afterimage is the key: stand on the cyan Plate A on the west side, then finish the loop with R. Your past self will hold the plate and keep the vault door open while you walk through.',
    followUpHint:
      'On your second loop nothing can press Plate A for you — it has to be held by the echo recorded in loop 1.',
    highlightIds: ['plate_a', 'door_01'],
  },
  lvl_02_double_take: {
    levelId: 'lvl_02_double_take',
    hint: 'Plate L and Plate R must be pressed together to open the outer vault door, and Plate M is added inside the airlock for the inner door. A weighted crate sits in the back-left corner — drop it on Plate L with F so you only need two echoes.',
    followUpHint: 'Echo 01 holds both outer plates; Echo 02 waits for the outer door, then stands on Plate M.',
    highlightIds: ['crate_02', 'plate_left', 'plate_right', 'plate_mid'],
  },
  lvl_03_perfect_timing: {
    levelId: 'lvl_03_perfect_timing',
    hint: 'Two separate mechanics run this chasm: the west Drive Plate powers the moving platform, while the east Timed Switch lowers the north barrier for 26 seconds. Record them as two different echoes, then ride the platform yourself.',
    followUpHint: 'If the barrier closes before you arrive, delay the echo that hits the Timed Switch in the Timeline Editor.',
    highlightIds: ['plate_drive_03', 'sw_timed_03', 'mp_chasm_03', 'bar_03'],
  },
  lvl_04_the_courier: {
    levelId: 'lvl_04_the_courier',
    hint: 'The light bridge only exists while the south Bridge Plate is held, and the sky lift only moves while the Lift Power toggle is ON. Each north receiver takes exactly one Energy Cube — an echo can deliver the first while you handle the second.',
    followUpHint: 'Both receivers sit on the upper tier, so every cube must ride lift_04 to the top before it can be inserted.',
    highlightIds: ['plate_bridge_04', 'sw_lift_04', 'bridge_04', 'lift_04'],
  },
  lvl_05_sky_bridge: {
    levelId: 'lvl_05_sky_bridge',
    hint: 'Each of the three bridge sockets builds one segment of the hovering pathway. The starter cube already sits on the right side, and the left Dispenser produces a new cube every time its generator cycle finishes.',
    followUpHint: 'Expect three separate insertion trips: starter cube, first dispensed cube, second dispensed cube.',
    highlightIds: ['cube_05_starter', 'gen_05', 'sock_05_1', 'sock_05_2', 'sock_05_3'],
  },
  lvl_06_assembly_line: {
    levelId: 'lvl_06_assembly_line',
    hint: 'The Processor only refines while its centre plate is held, and each finished Refined Core rides the east conveyor to the stopper. Two cores must reach the two north receivers — one carried by an echo, one by you.',
    followUpHint: 'Start the west generator early so the second raw module is already in the machine when you need it.',
    highlightIds: ['plate_proc_06', 'gen_06', 'proc_06', 'rec_06_a', 'rec_06_b'],
  },
  lvl_07_synchronization: {
    levelId: 'lvl_07_synchronization',
    hint: 'Alpha, Beta and Gamma must fire in that strict order. The rotating turntable is your only bridge to the west and east islands, and Gamma sits on an isolated pod that needs the Teleporter Power Plate held.',
    followUpHint: 'Time each crossing so you step onto the turntable when an arm lines up with the platform you are leaving.',
    highlightIds: ['sw_seq_1', 'sw_seq_2', 'sw_seq_3', 'plate_tp_07', 'tp_07_in', 'rot_07_a'],
  },
  lvl_08_power_grid: {
    levelId: 'lvl_08_power_grid',
    hint: 'Both receivers fill independently, but the exit also needs the West and East relay plates pressed inside one 2.5-second window. The emerald barrier in front of the East receiver only drops while the central East Shield switch is active.',
    followUpHint: 'Give both relay plates one fixed loop tick — arriving at the same moment in the recording is what satisfies SIMULTANEOUS.',
    highlightIds: ['plate_08_w', 'plate_08_e', 'sw_08_gate', 'bar_08_e', 'gate_sync_08'],
  },
  lvl_09_city_within: {
    levelId: 'lvl_09_city_within',
    hint: 'Three monuments must rise inside one loop. The two Energy Cubes on the east deck cover the Solar Spire and the Hydro Dome, but the central Chrono Tower needs a Refined Core from the west Fabricator and central Refiner.',
    followUpHint: 'Check the Refiner toggle is ON before the raw module arrives.',
    highlightIds: ['sock_solar', 'sock_hydro', 'sock_chrono', 'gen_09', 'proc_09'],
  },
  lvl_10_final_loop: {
    levelId: 'lvl_10_final_loop',
    hint: 'Four conditions unlock the Origin Portal at once: both Monolith Plates sustained, the Origin Cube delivered to its receiver, and the east Omega resonance switch active. The omega shuttle only ascends while that switch is live.',
    followUpHint: 'The Omega timed switch lasts 32 seconds — fire it after the bridge and the cube are already handled.',
    highlightIds: ['plate_10_w', 'plate_10_e', 'cube_10_origin', 'rec_10_origin', 'sw_10_omega'],
  },
  lvl_11_parity_shift: {
    levelId: 'lvl_11_parity_shift',
    hint: 'This chamber runs an XOR gate: exactly one parity plate may be pressed, because pressing both cancels the signal. Leave one plate empty on purpose, then walk the Energy Cube through the glass doors into the inner receiver.',
    followUpHint: 'The crate beside Parity L is a portable weight — dropping it there satisfies XOR without spending a second echo.',
    highlightIds: ['plate_11_l', 'plate_11_r', 'gate_xor_11', 'cube_11', 'rec_11'],
  },
  lvl_12_vertical_echo: {
    levelId: 'lvl_12_vertical_echo',
    hint: 'The two elevators climb only while their own plates are held, and Lift B\u2019s plate waits on the middle terrace. That means one echo has to ride up before it can hold the second plate.',
    followUpHint: 'Elevator A leaves from the south platform; Elevator B starts only once you are standing on tier 2.',
    highlightIds: ['plate_12_a', 'plate_12_b', 'elev_12_a', 'elev_12_b'],
  },
  lvl_13_resonance_lock: {
    levelId: 'lvl_13_resonance_lock',
    hint: 'Both harmonic plates must stay pressed together for a full two seconds — this is a TIMED_HOLD gate, not an instant one. The central Prism Shield switch is what removes the energy barrier in front of the exit.',
    followUpHint: 'Press the shield switch last so its 26-second timer covers your final approach.',
    highlightIds: ['plate_13_w', 'plate_13_e', 'gate_hold_13', 'sw_13_bar', 'bar_13'],
  },
  lvl_14_inverted_vault: {
    levelId: 'lvl_14_inverted_vault',
    hint: 'Two NOT gates guard this vault: the alarm toggle starts ON and must be switched OFF, and the red NOT Guard plate must stay completely empty. Two cubes still need to cross the bridge into the north receivers.',
    followUpHint: 'Keep your bridge-plate echo clear of the guard plate — stepping on it even once relocks the exit.',
    highlightIds: ['sw_14_alarm', 'plate_14_br', 'plate_14_guard', 'not_14_sw', 'not_14_guard'],
  },
  lvl_15_prism_crossing: {
    levelId: 'lvl_15_prism_crossing',
    hint: 'The Warp Power plate energises the teleporter that reaches the isolated west island, where the Prism Toggle lives. The east receiver needs an Energy Cube carried over the rotating cross.',
    followUpHint: 'The rotating cross has a continuous gap — cross its centre only when an arm lines up with the platform you are leaving.',
    highlightIds: ['plate_15_tp', 'sw_15_w', 'tp_15_a', 'cube_15', 'rec_15_e'],
  },
  lvl_16_twin_refiners: {
    levelId: 'lvl_16_twin_refiners',
    hint: 'Two parallel refiner lines exist, each needing its own power plate. Raw modules already ride both conveyors, so no generator interaction is required — hold both plates and deliver two Refined Cores.',
    followUpHint: 'The West and East plates are close together; one echo per side is enough.',
    highlightIds: ['plate_16_w', 'plate_16_e', 'proc_16_w', 'proc_16_e', 'rec_16_w', 'rec_16_e'],
  },
  lvl_17_split_relay: {
    levelId: 'lvl_17_split_relay',
    hint: 'Two light bridges need two held plates before anything can cross. Then the twin island sockets must be filled, and Alpha must fire before Beta.',
    followUpHint: 'Trigger Alpha on the west bank first, then reach Beta on the east bank while Alpha is still active.',
    highlightIds: ['plate_17_w', 'plate_17_e', 'br_17_w', 'br_17_e', 'sw_17_1', 'sw_17_2'],
  },
  lvl_18_skyline_expansion: {
    levelId: 'lvl_18_skyline_expansion',
    hint: 'Four structures must exist at once: the north bridge span plus all three monuments. The starter cube builds the span, the dispenser plate produces cubes for the Solar Spire and Hydro Dome, and the east Refiner makes the Chrono Tower core.',
    followUpHint: 'The Refiner is already powered ON here — only the cube dispenser plate needs to be held.',
    highlightIds: ['sk_18_br', 'sk_18_sol', 'sk_18_hyd', 'sk_18_chr', 'gen_18', 'proc_18'],
  },
  lvl_19_harmonic_cascade: {
    levelId: 'lvl_19_harmonic_cascade',
    hint: 'Three Foundry plates must be pressed inside one 2.5-second SIMULTANEOUS window, which is exactly three echoes. The Crown Lift then needs its own timed switch fired before you can ascend.',
    followUpHint: 'Line the three plate arrivals up to the same loop second, and fire the lift switch afterwards.',
    highlightIds: ['p19_a', 'p19_b', 'p19_c', 'gate_tri_19', 'sw_19_lift', 'lift_19'],
  },
  lvl_20_second_sixty_one: {
    levelId: 'lvl_20_second_sixty_one',
    hint: 'Four conditions: both void bridge anchors held (which also powers the warp pad), the Sovereign Seal toggled on the isolated east pod, and a Refined Core seated in the Chrono Tower socket. The summit elevator only rises while that socket is filled.',
    followUpHint: 'The west anchor also powers the south Refiner, so it must be held before the raw module can process.',
    highlightIds: ['plate_20_w', 'plate_20_e', 'sw_20_pod', 'sock_20_crown', 'proc_20', 'lift_20'],
  },
  lvl_21_gravity_shift: {
    levelId: 'lvl_21_gravity_shift',
    hint: 'The violet column in the centre is a gravity updraft, not a wall. It lifts only while the south Field Plate is held, so record that plate first, then float straight up to the suspended deck and press the upper relay.',
    followUpHint: 'Step into the middle of the updraft column and stop steering — the lift carries you without input.',
    highlightIds: ['plate_21_base', 'gz_21_lift', 'sw_21_upper'],
  },
  lvl_22_suspended_reality: {
    levelId: 'lvl_22_suspended_reality',
    hint: 'Flip the Low-G Field switch to make the chasm jumpable, then land on the two suspended side platforms holding Anchor West and Anchor East. A moving shuttle crosses the north gap once both anchors are active.',
    followUpHint: 'Under low gravity a single jump clears each gap — jump, do not walk, between tiers.',
    highlightIds: ['sw_22_lowg', 'plate_22_w', 'plate_22_e', 'mp_22_n'],
  },
  lvl_23_inverted_protocol: {
    levelId: 'lvl_23_inverted_protocol',
    hint: 'The Gravity Invert switch flips you onto the ceiling underside, where a ceiling-mounted plate waits. The exit also needs the west floor anchor, so one echo must stay on the floor while another walks upside-down.',
    followUpHint: 'Walk into the purple corridor after toggling the switch — gravity resolves you onto the ceiling automatically.',
    highlightIds: ['sw_23_inv', 'plate_23_ceil', 'plate_23_floor', 'gz_23_inv'],
  },
  lvl_24_gravity_convergence: {
    levelId: 'lvl_24_gravity_convergence',
    hint: 'Three mechanics coexist here: an inverted ceiling plate above the west wing, the Gravity Cube seated in the central receiver, and the high East Apex Relay reached by riding the east updraft.',
    followUpHint: 'The west inversion field and the east updraft are separate gravity zones with their own approaches.',
    highlightIds: ['plate_24_ceil', 'rec_24_cube', 'sw_24_high', 'gz_24_lift'],
  },
  lvl_25_energy_transfer: {
    levelId: 'lvl_25_energy_transfer',
    hint: 'Both Power Distribution Nodes accept Energy Cells, and the west node also extends the central reactor bridge. The east node is across the gap, so the bridge is the delivery route.',
    followUpHint: 'Energy Cells are movable items — grab with F, insert with E inside the glowing node.',
    highlightIds: ['cell_25_a', 'cell_25_b', 'rec_25_w', 'rec_25_e', 'br_25_mid'],
  },
  lvl_26_reactor_sequence: {
    levelId: 'lvl_26_reactor_sequence',
    hint: 'The three Coolant Switches are a strict SEQUENTIAL gate: Δ (west), then Ω (centre), then Σ (east). Before that the Capacitor Cell must sit in the central socket to drop the manifold barrier.',
    followUpHint: 'The rune plaques along the north manifold repeat the order if you need a reminder.',
    highlightIds: ['rec_26_cap', 'sw_26_1', 'sw_26_2', 'sw_26_3', 'gate_seq_26'],
  },
  lvl_27_temporal_assembly: {
    levelId: 'lvl_27_temporal_assembly',
    hint: 'The west dispenser produces raw alloy modules, the central Plasma Charger converts them into charged Energy Cells, and both Turbine Spires need one cell each. Two complete dispense, charge and install cycles are required.',
    followUpHint: 'Charging takes about 1.8 seconds — start the next dispense while the previous cell is still inside.',
    highlightIds: ['gen_27_raw', 'proc_27_chg', 'sock_27_w', 'sock_27_e'],
  },
  lvl_28_critical_synchronization: {
    levelId: 'lvl_28_critical_synchronization',
    hint: 'Both Turbine Bays need cells, and both timed Core Switches last 12 seconds each. The plasma door opens only while the two timers overlap, so the second switch must be fired while the first is still running.',
    followUpHint: 'Seat both cells first, then move fast: seat East, hit East, run to West, hit West, sprint north.',
    highlightIds: ['rec_28_w', 'rec_28_e', 'sw_28_w', 'sw_28_e', 'door_28'],
  },
  lvl_29_mirror_circuit: {
    levelId: 'lvl_29_mirror_circuit',
    hint: 'Each mirror rotates through four exact angles. Cyan fires north into Mirror A and must bounce east into Mirror B, which sends it north again. The magenta beam passes through glass, so it needs its own two reflections.',
    followUpHint: 'Rotate A and C once, then B and D once — each receiver lights the moment its second mirror aligns.',
    highlightIds: ['mir_29_a', 'mir_29_b', 'mir_29_c', 'mir_29_d', 'brec_29_c', 'brec_29_m'],
  },
  lvl_30_phase_walker: {
    levelId: 'lvl_30_phase_walker',
    hint: 'Phase A spans are solid while the Phase Switch is OFF, and Phase B spans are solid while it is ON. Only an Afterimage can cycle the switch for you mid-crossing, and the obsidian rest platform is the safe place to wait.',
    followUpHint: 'Record an echo that waits, toggles ON, waits again, then toggles OFF — it becomes your bridge.',
    highlightIds: ['sw_30_phase', 'pb_30_a1', 'pb_30_b1', 'pb_30_a2', 'plate_30_n'],
  },
  lvl_31_parallel_pathways: {
    levelId: 'lvl_31_parallel_pathways',
    hint: 'The room is split into two mirrored realms joined by a rift teleporter, and each realm powers the other realm\u2019s bridge. Hold the Cyan plate in the west realm so the Magenta bridge exists, then warp east to the Magenta Relay.',
    followUpHint: 'The Magenta Relay builds the west realm\u2019s bridge — you must return to the west side before you can walk north.',
    highlightIds: ['plate_31_w', 'sw_31_e', 'pb_31_ebr', 'pb_31_wbr', 'tp_31_w'],
  },
  lvl_32_quantum_entanglement: {
    levelId: 'lvl_32_quantum_entanglement',
    hint: 'Mirror S rides a powered rail: holding the West Rail Plate slides it east into the cyan beam line. The phase shutter must also be cleared for the magenta beam, and both rotating mirrors need one interaction each.',
    followUpHint: 'Rail first, shutter second, then the two rotatable mirrors — both beams resolve on the last turn.',
    highlightIds: ['plate_32_rail', 'mir_32_slide', 'sw_32_phase', 'pb_32_shutter', 'mir_32_e', 'mir_32_m'],
  },
  lvl_33_lost_memory: {
    levelId: 'lvl_33_lost_memory',
    hint: 'Three Memory Fragments wait behind two ally-barriers opened by opposite switches, and each fragment must be carried into its matching Reliquary. Every shard needs its own grab-and-deliver trip.',
    followUpHint: 'The centre fragment is reachable from the start — open both alcoves before you begin carrying.',
    highlightIds: ['sw_33_w', 'sw_33_e', 'mem_33_1', 'mem_33_2', 'mem_33_3', 'rec_33_2'],
  },
  lvl_34_reconstruction: {
    levelId: 'lvl_34_reconstruction',
    hint: 'Two Reconstruction Stations rebuild collapsed geometry only while their plates are held: Plate Alpha materialises the south causeway, Plate Beta the stepped stairs. Both must be sustained before the shard can be carried up.',
    followUpHint: 'Plate Beta sits on the mid island, which only becomes reachable once the causeway exists.',
    highlightIds: ['plate_34_a', 'plate_34_b', 'rc_34_causeway', 'rc_34_stairs', 'rec_34_mem'],
  },
  lvl_35_the_forgotten_sequence: {
    levelId: 'lvl_35_the_forgotten_sequence',
    hint: 'A four-rune cipher locks the exit: Φ, then Δ, then Ψ, then Ω. The reveal plate (or a crate resting on it) illuminates the tablets that display that order, and all four rune pillars must fire in sequence inside one loop.',
    followUpHint: 'Triggering a rune out of order resets the sequence gate — read the tablets first.',
    highlightIds: ['plate_35_reveal', 'sw_35_phi', 'sw_35_delta', 'sw_35_psi', 'sw_35_omega'],
  },
  lvl_36_archive_restoration: {
    levelId: 'lvl_36_archive_restoration',
    hint: 'Four systems run at once: the mirror beam reconstructs the north bridge, two Memory Shards fill the inner reliquaries, and the Sanctuary Seals must fire Δ → Φ → Ψ. The archive mirror needs a single rotation to start the beam.',
    followUpHint: 'Rotate the mirror first so the bridge exists, deliver both shards, and save the rune triad for last.',
    highlightIds: ['mir_36_a', 'brec_36', 'rc_36_bridge', 'rec_36_w', 'rec_36_e', 'gate_seq_36'],
  },
  lvl_37_temporal_lock: {
    levelId: 'lvl_37_temporal_lock',
    hint: 'The Pulse Gate lasts only 6 seconds — far too short to cross the chamber. The Golden Temporal Lock beside it freezes the gate, bridge and door for 16 seconds, which is the actual solution.',
    followUpHint: 'Trigger the timed switch, then press the lock pedestal immediately, before the six seconds expire.',
    highlightIds: ['sw_37_timed', 'tl_37_main', 'bridge_37', 'door_37'],
  },
  lvl_38_echo_network: {
    levelId: 'lvl_38_echo_network',
    hint: 'Four cardinal relays must be active at once: the West and East clock plates, the beam receiver fed by the Solar Mirror, and the Centre Chime. The chime lasts only 6 seconds, so it has to be frozen with the Temporal Lock.',
    followUpHint: 'The rift teleporters are the fastest route between the cardinal islands and need no power here.',
    highlightIds: ['plate_38_w', 'plate_38_e', 'mir_38', 'brec_38', 'sw_38_hub', 'tl_38_hub'],
  },
  lvl_39_reality_collapse: {
    levelId: 'lvl_39_reality_collapse',
    hint: 'Both bridge spans phase in and out on a fixed six-second cycle. Golden Temporal Locks freeze them solid — lock Span I from the south pedestal and Span II from the mid platform while each is present.',
    followUpHint: 'Watch for the warm rose warning flash and interact with a lock while the span is still solid.',
    highlightIds: ['tl_39_s', 'tl_39_m', 'tb_39_1', 'tb_39_2', 'mem_39', 'rec_39_mem'],
  },
  lvl_40_the_nexus_beyond: {
    levelId: 'lvl_40_the_nexus_beyond',
    hint: 'The final chamber combines every sector: the west reactor socket and phase bridge, the south mirror beam, the east gravity lift and memory reconstruction, and the centre timed pulse frozen by the Golden Temporal Lock. Plan them as separate echoed loops before your final run.',
    followUpHint: 'The Horizon Plate is only half the centre requirement — the Nexus Pulse must still be frozen solid when you step into the exit.',
    highlightIds: [
      'plate_40_horizon',
      'sw_40_timed',
      'rec_40_cell',
      'brec_40',
      'rec_40_mem',
      'sw_40_grav_high',
    ],
  },
};

// ---------------------------------------------------------------------------
// VERIFIED SOLUTION PLANS
// ---------------------------------------------------------------------------
export const CHAMBER_SOLUTIONS: Record<string, ChamberSolutionPlan> = {
  // ===== CHAPTER I — THE IMPOSSIBLE VAULT (Chambers 1–10) =====
  lvl_01_first_echo: {
    levelId: 'lvl_01_first_echo',
    attempts: [
      [...w([[-6.2, 3.2]], 0.35), hold(10)],
      [...w([[0, -1.2]], 0.35), when(P.door01, 400), ...w([[0, -8.0]], 0.35)],
    ],
    stageTitles: ['Record Plate A', 'Cross the Held Vault Door'],
    stageDetails: [
      'Step onto Plate A on the west side, then finish the loop with R so your echo holds it down.',
      'Your echo keeps door_01 open — walk through it to the exit portal.',
    ],
    stageTargets: [['plate_a'], ['door_01', 'plate_a']],
    stageFocus: [
      [-6.2, 0.8, 3.2],
      [0, 1.6, -3.0],
    ],
  },

  lvl_02_double_take: {
    levelId: 'lvl_02_double_take',
    attempts: [
      [...w([[-7.2, 8.2]], 0.35), act('grab'), ...w([[-7.5, 3.2]], 0.35), act('grab'), ...w([[-4.0, 7.2], [4.0, 7.2], [7.5, 2.5]], 0.35), hold(10)],
      [...w([[2.0, 6.0], [2.0, -1.5], [0, -1.5]], 0.35), when(P.doorOuter, 900), ...w([[0, -6.0]], 0.35), hold(10)],
      [...w([[2.0, 6.0], [2.0, -1.5], [0, -1.5]], 0.35), when(P.doorInner, 1100), ...w([[0, -11.0]], 0.35)],
    ],
    stageTitles: ['Crate on Plate L, Echo on Plate R', 'Echo on Plate M', 'Walk Through Both Vault Doors'],
    stageDetails: [
      'Drop the weighted crate on Plate L, then stand on Plate R so the outer vault opens.',
      'While the outer door is open, record an echo on Plate M inside the airlock.',
      'All three plates are held simultaneously — pass through both doors to the exit.',
    ],
    stageTargets: [['crate_02', 'plate_left', 'plate_right'], ['plate_mid'], ['door_outer', 'door_inner']],
    stageFocus: [
      [0, 1.4, 2.5],
      [0, 1.2, -6.0],
      [0, 1.6, -8.5],
    ],
  },

  lvl_03_perfect_timing: {
    levelId: 'lvl_03_perfect_timing',
    attempts: [
      [...w([[-6.8, 6.2]], 0.35), hold(10)],
      [...w([[6.0, 6.8]], 0.35), act('interact')],
      [
        ...w([[0, 3.0]], 0.35),
        when(P.chasmSouth, 600),
        ...w([[0, 1.3]], 0.35),
        when(P.chasmNorth, 600),
        ...w([[0, -6.4]], 0.35),
        when(P.bar03Off, 300),
        ...w([[0, -10.8]], 0.35),
      ],
    ],
    stageTitles: ['Hold the Drive Plate', 'Arm the Timed Switch', 'Ride the Platform North'],
    stageDetails: [
      'Echo 01 stands on the Drive Plate so the chasm platform starts shuttling.',
      'Echo 02 triggers the 26-second Timed Lock, which lowers the north barrier.',
      'Ride the shuttle across the chasm and walk through the lowered barrier to the exit.',
    ],
    stageTargets: [['plate_drive_03'], ['sw_timed_03'], ['mp_chasm_03', 'bar_03']],
    stageFocus: [
      [-6.8, 0.8, 6.2],
      [6.0, 0.8, 6.8],
      [0, 0.9, 1.3],
    ],
  },

  lvl_04_the_courier: {
    levelId: 'lvl_04_the_courier',
    attempts: [
      [...w([[-6.2, 4.8]], 0.35), hold(10)],
      [
        ...w([[-3.5, 8.4]], 0.35),
        act('grab'),
        ...w([[0, 3.2]], 0.35),
        when(P.bridge04, 400),
        ...w([[0, -8.5]], 0.35),
        when(P.lift04Bottom, 600),
        ...w([[0, -10.2]], 0.35),
        when(P.lift04Top, 600),
        ...w([[0, -12.6], [-3.8, -13.0]], 0.35),
        act('interact'),
      ],
      [
        ...w([[3.5, 8.4]], 0.35),
        act('grab'),
        ...w([[0, 3.2]], 0.35),
        when(P.bridge04, 400),
        ...w([[0, -8.5]], 0.35),
        when(P.lift04Bottom, 700),
        ...w([[0, -10.2]], 0.35),
        when(P.lift04Top, 700),
        ...w([[0, -12.6], [3.8, -13.0]], 0.35),
        act('interact'),
        when(P.exitUnlocked, 900),
        ...w([[0, -14.8]], 0.35),
      ],
    ],
    stageTitles: ['Hold the Bridge Plate', 'Echo Delivers Cube A', 'You Deliver Cube B'],
    stageDetails: [
      'Echo 01 holds the Bridge Plate so the golden light bridge stays extended.',
      'Echo 02 carries Cube A over the bridge, rides the sky lift, and fills Receiver A.',
      'Carry the second cube up the same route into Receiver B, then step into the exit.',
    ],
    stageTargets: [['plate_bridge_04'], ['cube_04_a', 'rec_04_a', 'lift_04'], ['cube_04_b', 'rec_04_b']],
    stageFocus: [
      [-6.2, 0.8, 4.8],
      [0, 2.6, -13.0],
      [3.8, 2.6, -13.0],
    ],
  },

  lvl_05_sky_bridge: {
    levelId: 'lvl_05_sky_bridge',
    attempts: [
      [...w([[6.2, 5.0]], 0.35), hold(10)],
      [...w([[3.5, 8.4]], 0.35), act('grab'), ...w([[0, 3.0]], 0.35), act('interact')],
      [
        ...w([[-3.5, 6.2]], 0.35),
        when(P.gen05Item1, 600),
        { grabKind: 'energy_cube' },
        ...w([[0, 2.8]], 0.35),
        when(P.sock051, 600),
        ...w([[0, -1.0]], 0.35),
        act('interact'),
      ],
      [
        ...w([[-3.5, 6.2]], 0.35),
        when(P.gen05Item2, 900),
        { grabKind: 'energy_cube' },
        ...w([[0, 2.8]], 0.35),
        when(P.sock052, 900),
        ...w([[0, -5.1]], 0.35),
        act('interact'),
        ...w([[0, -13.6]], 0.35),
      ],
    ],
    stageTitles: ['Power the Dispenser', 'Starter Cube into Socket 1', 'Dispensed Cube into Socket 2', 'Final Cube into Socket 3'],
    stageDetails: [
      'Echo 01 stands on the Dispenser Power plate so the west generator cycles.',
      'Insert the starter cube into Bridge Socket 1 to build the first span.',
      'A dispensed cube fills Bridge Socket 2, extending the path further north.',
      'Fill the last socket and walk the completed sky bridge to the spire exit.',
    ],
    stageTargets: [['plate_gen_05'], ['cube_05_starter', 'sock_05_1'], ['gen_05', 'sock_05_2'], ['sock_05_3']],
    stageFocus: [
      [6.2, 0.8, 5.0],
      [0, 1.0, 3.0],
      [0, 1.0, -1.0],
      [0, 1.2, -6.1],
    ],
  },

  lvl_06_assembly_line: {
    levelId: 'lvl_06_assembly_line',
    attempts: [
      [...w([[0, -2.2]], 0.35), hold(10)],
      [
        ...w([[-8.6, 4.0]], 0.35),
        act('interact'),
        ...w([[8.4, 3.8]], 0.35),
        when(P.core06Out1East, 900),
        act('grab'),
        ...w([[7.0, -4.5], [-3.6, -5.2]], 0.35),
        act('interact'),
      ],
      [
        ...w([[8.4, 3.8]], 0.35),
        when(P.core06Out2Free, 1500),
        when(P.core06Out1Cleared, 600),
        { grabKind: 'refined_core' },
        ...w([[7.0, -4.5], [3.6, -5.2]], 0.35),
        act('interact'),
        when(P.door06, 600),
        ...w([[0, -10.8]], 0.35),
      ],
    ],
    stageTitles: ['Hold the Processor Plate', 'Echo Delivers Core A', 'You Deliver Core B'],
    stageDetails: [
      'Echo 01 holds the Processor Power plate while a dispensed module is refined.',
      'Echo 02 collects the first Refined Core from the east conveyor and fills Receiver A.',
      'Collect the second core yourself, fill Receiver B, and walk through the opened door.',
    ],
    stageTargets: [['plate_proc_06'], ['gen_06', 'rec_06_a'], ['rec_06_b', 'door_06']],
    stageFocus: [
      [0, 0.8, -2.2],
      [8.4, 1.4, 3.8],
      [3.6, 1.4, -5.2],
    ],
  },

  lvl_07_synchronization: {
    levelId: 'lvl_07_synchronization',
    attempts: [
      [...w([[5.2, 7.8]], 0.35), hold(10)],
      [
        ...w([[0, 5.2]], 0.35),
        when(P.rot07Aligned, 400),
        ...w([[0, 0]], 0.45),
        when(P.rot07Aligned, 400),
        ...w([[-6.2, 0], [-8.4, 0]], 0.35),
        act('interact'),
        ...w([[-5.6, 0]], 0.35),
        when(P.rot07Aligned, 400),
        ...w([[0, 0]], 0.45),
        when(P.rot07Aligned, 400),
        ...w([[6.2, 0], [8.4, 0]], 0.35),
        act('interact'),
      ],
      [
        ...w([[-4.0, 7.8]], 0.35),
        when((s) => s.getSignal('plate_tp_07'), 400),
        go(-6.2, 7.8, 0.35, { stopWhen: (s) => s.player.position.z < -5.0 }),
        ...w([[-10.8, -9.8]], 0.35),
        when((s) => s.getSignal('sw_seq_2'), 1500),
        hold(10),
        act('interact'),
      ],
      [
        ...w([[0, 5.2]], 0.35),
        when(P.rot07Aligned, 400),
        ...w([[0, 0]], 0.45),
        when(P.rot07Aligned, 400),
        ...w([[0, -6.2], [0, -10.4]], 0.35),
        when((s) => s.completed, 1800),
      ],
    ],
    stageTitles: ['Power the Teleporter', 'Alpha then Beta', 'Gamma via the Teleporter Pod', 'Cross the Turntable'],
    stageDetails: [
      'Echo 01 holds the Teleporter Power plate so the warp pad stays live.',
      'Echo 02 crosses the rotating turntable to fire 1 · ALPHA and then 2 · BETA in order.',
      'Warp to the north-west pod and fire 3 · GAMMA while Beta is still active.',
      'Cross the turntable north to reach the three-key exit portal.',
    ],
    stageTargets: [['plate_tp_07'], ['sw_seq_1', 'sw_seq_2'], ['tp_07_in', 'sw_seq_3'], ['rot_07_a']],
    stageFocus: [
      [5.2, 0.8, 7.8],
      [-8.4, 0.9, 0],
      [-10.8, 0.9, -9.8],
      [0, 1.0, -6.2],
    ],
  },

  lvl_08_power_grid: {
    levelId: 'lvl_08_power_grid',
    attempts: [
      [
        ...w([[-9.5, 8.6]], 0.35),
        act('grab'),
        ...w([[-10.2, -4.0]], 0.35),
        act('interact'),
        ...w([[-7.2, 2.8], [-0.8, 2.8]], 0.35),
        act('interact'),
        ...w([[-7.2, 1.8]], 0.35),
        when(P.tick650, 800),
        ...w([[-10.2, 1.8]], 0.35),
        hold(10),
      ],
      [
        ...w([[9.5, 8.6]], 0.35),
        act('grab'),
        ...w([[10.2, -0.4]], 0.35),
        when(P.bar08eDropped, 700),
        ...w([[10.2, -4.0]], 0.35),
        act('interact'),
        ...w([[8.2, 1.8]], 0.35),
        when(P.tick650, 800),
        ...w([[10.2, 1.8]], 0.35),
        hold(10),
      ],
      [
        ...w([[0, 4.5], [1.8, 2.8], [0, -5.8]], 0.35),
        when(P.door08, 1100),
        ...w([[0, -11.0]], 0.35),
      ],
    ],
    stageTitles: ['West Cube, Shield Switch, Sync Plate', 'East Cube, Dropped Barrier, Sync Plate', 'Enter the Solar Sanctuary'],
    stageDetails: [
      'Echo 01 fills Receiver W, triggers the East Shield, and stands on the West Relay.',
      'Echo 02 fills Receiver E behind the dropped barrier and joins the East Relay on the same tick.',
      'With both relays synchronised the northern door opens — walk through to the exit.',
    ],
    stageTargets: [['cube_08_w', 'rec_08_w', 'plate_08_w'], ['cube_08_e', 'rec_08_e', 'plate_08_e'], ['door_08']],
    stageFocus: [
      [-10.2, 0.9, 1.8],
      [10.2, 0.9, 1.8],
      [0, 1.2, -5.8],
    ],
  },

  lvl_09_city_within: {
    levelId: 'lvl_09_city_within',
    attempts: [
      [...w([[-9.8, 1.8]], 0.35), hold(10)],
      [
        ...w([[8.8, 7.5]], 0.35),
        act('grab'),
        ...w([[-7.0, -4.5]], 0.35),
        act('interact'),
        ...w([[8.8, 3.0]], 0.35),
        act('grab'),
        ...w([[7.0, -4.5]], 0.35),
        act('interact'),
      ],
      [
        ...w([[-7.0, 6.2]], 0.35),
        when(P.gen09Item1, 600),
        act('grab'),
        ...w([[-1.0, 5.2]], 0.35),
        act('interact'),
        when(P.proc09Out1, 400),
        ...w([[0, 1.8]], 0.35),
        act('grab'),
        ...w([[0, -4.4]], 0.35),
        act('interact'),
        when(P.exitUnlocked, 900),
        ...w([[0, -11.6]], 0.35),
      ],
    ],
    stageTitles: ['Hold the Fabricator', 'Echo Builds Two Monuments', 'You Refine the Chrono Core'],
    stageDetails: [
      'Echo 01 powers the Fabricator so raw modules keep dispensing.',
      'Echo 02 builds the Solar Spire and Hydro Dome with the two east Energy Cubes.',
      'Refine a raw module into a Refined Core and build the central Chrono Tower.',
    ],
    stageTargets: [['plate_09_gen'], ['cube_09_a', 'cube_09_b', 'sock_solar', 'sock_hydro'], ['proc_09', 'sock_chrono']],
    stageFocus: [
      [-9.8, 0.8, 1.8],
      [8.8, 1.2, -4.5],
      [0, 1.2, -4.4],
    ],
  },

  lvl_10_final_loop: {
    levelId: 'lvl_10_final_loop',
    attempts: [
      [...w([[-7.8, 8.4]], 0.35), hold(10)],
      [...w([[7.8, 8.4]], 0.35), hold(10)],
      [
        ...w([[-3.5, 11.4]], 0.35),
        act('grab'),
        ...w([[0, 5.2]], 0.35),
        when(P.bridge10, 500),
        ...w([[0, -3.5], [-6.6, -5.2]], 0.35),
        act('interact'),
      ],
      [
        ...w([[0, 5.2]], 0.35),
        when(P.bridge10, 500),
        ...w([[0, -3.5], [6.6, -5.2]], 0.35),
        act('interact'),
        ...w([[0, -8.5]], 0.35),
        when(P.ascendStart, 600),
        ...w([[0, -10.3]], 0.35),
        when(P.ascendCrown, 600),
        ...w([[0, -14.8]], 0.35),
        when(P.exitUnlocked, 900),
        ...w([[0, -17.6]], 0.35),
      ],
    ],
    stageTitles: ['West Monolith', 'East Monolith', 'Origin Cube Delivery', 'Omega Resonance and the Crown'],
    stageDetails: [
      'Echo 01 holds the West Monolith Plate to keep half the void bridge alive.',
      'Echo 02 holds the East Monolith Plate so the bridge fully extends.',
      'Echo 03 carries the Origin Cube across the void bridge into the Origin Receiver.',
      'Trigger Omega resonance, ride the shuttle up, and step into the Origin Portal.',
    ],
    stageTargets: [['plate_10_w'], ['plate_10_e'], ['cube_10_origin', 'rec_10_origin'], ['sw_10_omega', 'mp_10_ascend']],
    stageFocus: [
      [-7.8, 0.8, 8.4],
      [7.8, 0.8, 8.4],
      [-6.6, 1.0, -5.2],
      [6.6, 0.9, -5.2],
    ],
  },

  // ===== WORLD V EXPANSION — PARADOX (Chambers 11–20) =====
  lvl_11_parity_shift: {
    levelId: 'lvl_11_parity_shift',
    attempts: [
      [...w([[-7.0, 3.2]], 0.48), hold(30)],
      [
        ...w([[4.5, 7.4]], 0.48),
        act('grab'),
        when(P.gateXor11, 600),
        ...w([[0, -1.0], [0, -5.2], [-4.0, -5.2]], 0.48),
        act('interact'),
        ...w([[0, -5.2], [0, -10.5]], 0.48),
      ],
    ],
    stageTitles: ['Exactly One Parity Plate', 'Deliver the Energy Cube'],
    stageDetails: [
      'Leave XOR Right empty and hold only XOR Left, so the parity gate stays open.',
      'With the gate open, carry the Energy Cube through both doors into the north receiver.',
    ],
    stageTargets: [['plate_11_l', 'gate_xor_11'], ['cube_11', 'rec_11']],
    stageFocus: [
      [-7.0, 0.8, 3.2],
      [-4.0, 1.0, -5.2],
    ],
  },

  lvl_12_vertical_echo: {
    levelId: 'lvl_12_vertical_echo',
    attempts: [
      [...w([[-6.4, 6.0]], 0.48), hold(30)],
      [...w([[0, 0.7]], 0.48), when(P.elevATop, 900), ...w([[0, -3.5], [6.0, -3.5]], 0.48), hold(30)],
      [
        ...w([[0, 0.7]], 0.48),
        when(P.elevATop, 900),
        ...w([[0, -3.5], [0, -7.7]], 0.48),
        when(P.elevBTop, 1100),
        ...w([[0, -12.6]], 0.48),
      ],
    ],
    stageTitles: ['Power Lift A', 'Ride Up and Hold Lift B', 'Ascend to the Summit'],
    stageDetails: [
      'Echo 01 stands on Lift A Power so the first elevator keeps cycling.',
      'Ride to tier 2 and record an echo on Lift B Power on the east terrace.',
      'With both lifts powered, ride A then B all the way to the crown exit.',
    ],
    stageTargets: [['plate_12_a'], ['elev_12_a', 'plate_12_b'], ['elev_12_b']],
    stageFocus: [
      [-6.4, 0.8, 6.0],
      [6.0, 2.9, -3.5],
      [0, 5.4, -7.7],
    ],
  },

  lvl_13_resonance_lock: {
    levelId: 'lvl_13_resonance_lock',
    attempts: [
      [...w([[-8.2, 1.5]], 0.48), hold(30)],
      [...w([[8.2, 1.5]], 0.48), hold(30)],
      [
        ...w([[0, 2.2]], 0.48),
        act('interact'),
        ...w([[0, -9.0]], 0.48),
        when(P.gateHold13, 900),
        ...w([[0, -10.5]], 0.48),
      ],
    ],
    stageTitles: ['West Harmonic', 'East Harmonic', 'Timed Hold and the Barrier'],
    stageDetails: [
      'Echo 01 holds the West Harmonic Plate.',
      'Echo 02 holds the East Harmonic Plate so the two-second resonance can complete.',
      'Trigger the Prism Shield, let the barrier drop, and enter the exit sanctuary.',
    ],
    stageTargets: [['plate_13_w'], ['plate_13_e'], ['sw_13_bar', 'bar_13', 'gate_hold_13']],
    stageFocus: [
      [-8.2, 0.8, 1.5],
      [8.2, 0.8, 1.5],
      [0, 1.0, -10.5],
    ],
  },

  lvl_14_inverted_vault: {
    levelId: 'lvl_14_inverted_vault',
    attempts: [
      [...w([[-7.5, 5.5]], 0.48), hold(30)],
      [
        ...w([[0, 5.5]], 0.48),
        act('interact'),
        ...w([[-4.2, 8.6]], 0.48),
        act('grab'),
        when(P.plate14Bridge, 600),
        ...w([[0, 3.0], [0, -4.5], [-5.5, -8.0]], 0.48),
        act('interact'),
      ],
      [
        ...w([[4.2, 8.6]], 0.48),
        act('grab'),
        when(P.plate14Bridge, 600),
        ...w([[0, 3.0], [0, -4.5], [5.5, -8.0]], 0.48),
        act('interact'),
        when((s) => P.rec14a(s) && P.alarmOff(s), 1200),
        ...w([[0, -11.4]], 0.48),
      ],
    ],
    stageTitles: ['Hold the Bridge Plate', 'Alarm OFF, Deliver Cube A', 'Deliver Cube B — Never Touch Guard'],
    stageDetails: [
      'Echo 01 holds the Bridge Plate so the obsidian bridge stays materialised.',
      'Turn the pre-active alarm OFF, then deliver Cube A into Receiver A.',
      'Deliver Cube B while the red NOT Guard plate stays completely empty.',
    ],
    stageTargets: [['plate_14_br'], ['sw_14_alarm', 'cube_14_a', 'rec_14_a'], ['plate_14_guard', 'rec_14_b']],
    stageFocus: [
      [-7.5, 0.8, 5.5],
      [-4.2, 1.2, -8.0],
      [4.2, 1.2, -8.0],
    ],
  },

  lvl_15_prism_crossing: {
    levelId: 'lvl_15_prism_crossing',
    attempts: [
      [...w([[5.8, 8.2]], 0.48), hold(30)],
      [
        when(P.plate15Tp, 600),
        go(-6.2, 8.2, 0.48, { stopWhen: P.westTeleported }),
        ...w([[-12.4, -3.2]], 0.48),
        act('interact'),
      ],
      [
        ...w([[2.6, 8.6]], 0.48),
        act('grab'),
        ...w([[0, 5.1]], 0.48),
        when(P.rot15Ready, 600),
        ...w([[0, 0]], 0.45),
        when(P.rot15Ready, 600),
        ...w([[5.9, 0], [9.4, 0]], 0.48),
        act('interact'),
        ...w([[5.6, 0]], 0.48),
        when(P.rot15Ready, 600),
        ...w([[0, 0]], 0.45),
        when(P.rot15Ready, 600),
        ...w([[0, -6.2]], 0.48),
        when(P.sw15w, 1200),
        ...w([[0, -10.4]], 0.48),
      ],
    ],
    stageTitles: ['Power the Warp Pad', 'West Island Toggle', 'Cube Delivery Across the Cross'],
    stageDetails: [
      'Echo 01 holds the Warp Power plate so the teleporter stays energised.',
      'Warp to the isolated west island and flip the Prism Toggle.',
      'Carry the Energy Cube across the rotating cross into the east prism receiver, then exit north.',
    ],
    stageTargets: [['plate_15_tp'], ['sw_15_w', 'tp_15_a'], ['cube_15', 'rec_15_e', 'rot_15_a']],
    stageFocus: [
      [5.8, 0.8, 8.2],
      [-12.4, 0.9, -3.2],
      [9.4, 1.0, 0],
    ],
  },

  lvl_16_twin_refiners: {
    levelId: 'lvl_16_twin_refiners',
    attempts: [
      [...w([[-3.2, 1.0]], 0.48), hold(40)],
      [...w([[3.2, 1.0]], 0.48), hold(40)],
      [
        when(P.core16W, 900),
        { grabKind: 'refined_core' },
        ...w([[-4.5, -2.5], [-3.6, -6.0]], 0.48),
        act('interact'),
        when(P.core16E, 900),
        { grabKind: 'refined_core' },
        ...w([[4.5, -2.5], [3.6, -6.0]], 0.48),
        act('interact'),
        ...w([[0, -6.5], [0, -11.4]], 0.48),
      ],
    ],
    stageTitles: ['Power Refiner West', 'Power Refiner East', 'Deliver Both Cores'],
    stageDetails: [
      'Echo 01 holds the West Power plate so the west conveyor refines its module.',
      'Echo 02 holds the East Power plate for the east line.',
      'With both cores produced, deliver them into Bay W and Bay E and walk to the exit.',
    ],
    stageTargets: [['plate_16_w', 'proc_16_w'], ['plate_16_e', 'proc_16_e'], ['rec_16_w', 'rec_16_e']],
    stageFocus: [
      [-3.2, 0.8, 1.0],
      [3.2, 0.8, 1.0],
      [0, 1.0, -6.0],
    ],
  },

  lvl_17_split_relay: {
    levelId: 'lvl_17_split_relay',
    attempts: [
      [...w([[-9.8, 5.5]], 0.48), hold(30)],
      [...w([[9.8, 5.5]], 0.48), hold(30)],
      [
        ...w([[-5.2, 8.4]], 0.48),
        act('grab'),
        when(P.plate17w, 600),
        ...w([[-5.2, 3.0], [-5.2, -6.6]], 0.48),
        act('interact'),
        ...w([[-8.6, -6.8]], 0.48),
        act('interact'),
      ],
      [
        ...w([[5.2, 8.4]], 0.48),
        act('grab'),
        when(P.plate17e, 600),
        ...w([[5.2, 3.0], [5.2, -6.6]], 0.48),
        act('interact'),
        ...w([[8.6, -6.8]], 0.48),
        when(P.sw171, 1200),
        act('interact'),
        ...w([[0, -11.4]], 0.48),
      ],
    ],
    stageTitles: ['West Bridge Plate', 'East Bridge Plate', 'Cube W and ALPHA', 'Cube E and BETA'],
    stageDetails: [
      'Echo 01 holds the West Bridge plate.',
      'Echo 02 holds the East Bridge plate.',
      'Carry Cube W across the west bridge, fill Socket W, and fire 1 · ALPHA.',
      'Carry Cube E across the east bridge, fill Socket E, and fire 2 · BETA after Alpha.',
    ],
    stageTargets: [['plate_17_w'], ['plate_17_e'], ['cube_17_w', 'rec_17_w', 'sw_17_1'], ['cube_17_e', 'rec_17_e', 'sw_17_2']],
    stageFocus: [
      [-9.8, 0.8, 5.5],
      [9.8, 0.8, 5.5],
      [-8.6, 0.9, -6.8],
      [8.6, 0.9, -6.8],
    ],
  },

  lvl_18_skyline_expansion: {
    levelId: 'lvl_18_skyline_expansion',
    attempts: [
      [
        ...w([[-2.5, 8.0]], 0.48),
        act('grab'),
        ...w([[0, 2.3]], 0.48),
        act('interact'),
        ...w([[6.8, 9.2]], 0.48),
        act('grab'),
        ...w([[6.8, 6.8]], 0.48),
        act('interact'),
        when(P.proc18Core, 900),
        ...w([[0, 2.0], [0, -8.0]], 0.48),
        { grabKind: 'refined_core' },
        ...w([[0, -8.0]], 0.48),
        act('interact'),
      ],
      [...w([[-9.8, 5.5]], 0.48), hold(30)],
      [
        when(P.gen18Cube, 900),
        { grabKind: 'energy_cube' },
        when(P.sk18Bridge, 900),
        ...w([[0, 2.0], [0, -5.0], [-7.0, -8.0]], 0.48),
        act('interact'),
        ...w([[0, -5.0], [0, 4.0], [-9.0, 9.2]], 0.48),
        when(P.gen18Cube, 900),
        { grabKind: 'energy_cube' },
        ...w([[0, 2.0], [0, -5.0], [7.0, -8.0]], 0.48),
        act('interact'),
        when(P.sk18Chrono, 1400),
        ...w([[0, -13.6]], 0.48),
      ],
    ],
    stageTitles: ['Bridge Span and Chrono Core', 'Hold the Dispenser', 'Solar Spire then Hydro Dome'],
    stageDetails: [
      'Build the north bridge span with the starter cube, then refine the raw module for the Chrono Tower.',
      'Echo 01 holds the Cube Dispenser plate so generator cubes keep spawning.',
      'Use two dispensed cubes to raise the Solar Spire and Hydro Dome, then exit.',
    ],
    stageTargets: [['sk_18_br', 'sk_18_chr', 'proc_18'], ['plate_18_gen', 'gen_18'], ['sk_18_sol', 'sk_18_hyd']],
    stageFocus: [
      [0, 1.2, -8.0],
      [-9.8, 0.8, 5.5],
      [7.0, 1.2, -8.0],
    ],
  },

  lvl_19_harmonic_cascade: {
    levelId: 'lvl_19_harmonic_cascade',
    attempts: [
      [...w([[-8.8, 4.5]], 0.48), hold(30)],
      [...w([[0, 1.5]], 0.48), hold(30)],
      [...w([[8.8, 4.5]], 0.48), hold(40)],
      [
        ...w([[0, -5.2]], 0.48),
        act('interact'),
        ...w([[0, -7.6]], 0.48),
        when(P.lift19Bottom, 900),
        ...w([[0, -9.2]], 0.48),
        when(P.lift19Top, 900),
        ...w([[0, -13.4]], 0.48),
      ],
    ],
    stageTitles: ['Triad I', 'Triad II', 'Triad III', 'Crown Lift'],
    stageDetails: [
      'Echo 01 presses Triad I on the west wing.',
      'Echo 02 presses Triad II in the centre.',
      'Echo 03 presses Triad III inside the 2.5-second simultaneous window.',
      'Fire the Crown Lift switch, ride the lift, and enter the Foundry Crown exit.',
    ],
    stageTargets: [['p19_a'], ['p19_b'], ['p19_c', 'gate_tri_19'], ['sw_19_lift', 'lift_19']],
    stageFocus: [
      [-8.8, 0.8, 4.5],
      [0, 0.8, 1.5],
      [8.8, 0.8, 4.5],
      [0, 1.2, -9.2],
    ],
  },

  lvl_20_second_sixty_one: {
    levelId: 'lvl_20_second_sixty_one',
    attempts: [
      [...w([[-9.2, 7.5]], 0.48), hold(30)],
      [...w([[9.2, 7.5]], 0.48), hold(30)],
      [
        when(P.plate20e, 600),
        go(7.8, 11.8, 0.48, { stopWhen: P.teleportedPod }),
        ...w([[17.8, -7.0]], 0.48),
        act('interact'),
      ],
      [
        ...w([[-4.8, 12.6]], 0.48),
        act('grab'),
        ...w([[-4.8, 10.4]], 0.48),
        act('interact'),
        when(P.proc18Core, 1000),
        { grabKind: 'refined_core' },
        when(P.bothAnchors20, 800),
        ...w([[0, 5.2], [0, -3.5], [-5.6, -6.0]], 0.48),
        act('interact'),
        when(P.sovereignSeal, 1000),
        ...w([[0, -6.0], [0, -9.6]], 0.48),
        when(P.lift20Bottom, 900),
        ...w([[0, -11.5]], 0.48),
        when(P.lift20Top, 1000),
        ...w([[0, -17.0]], 0.48),
      ],
    ],
    stageTitles: ['West Anchor', 'East Anchor', 'Sovereign Seal', 'Refine, Socket, Ascend'],
    stageDetails: [
      'Echo 01 holds the West Anchor plate — that also powers the south Refiner.',
      'Echo 02 holds the East Anchor plate, which keeps the warp pad live.',
      'Echo 03 warps to the isolated east pod and flips the Sovereign Seal.',
      'Refine the raw module, socket the Sovereign Core, and ride the summit elevator to the exit.',
    ],
    stageTargets: [['plate_20_w'], ['plate_20_e'], ['sw_20_pod', 'tp_20_in'], ['proc_20', 'sock_20_crown', 'lift_20']],
    stageFocus: [
      [-9.2, 0.8, 7.5],
      [9.2, 0.8, 7.5],
      [17.8, 0.9, -7.0],
      [0, 2.6, -11.5],
    ],
  },

  // ===== CHAPTER II — WORLD VI: THE GRAVITY NEXUS (Chambers 21–24) =====
  lvl_21_gravity_shift: {
    levelId: 'lvl_21_gravity_shift',
    attempts: [
      [...w([[-5.5, 5.5]], 0.42), hold(40)],
      [
        when(P.plate21Base, 600),
        ...w([[0, 2.6]], 0.42),
        when(P.lift21Top, 400),
        ...w([[0, -2.5], [4.8, -5.2]], 0.8),
        act('interact'),
        ...w([[0, -9.8]], 0.8),
      ],
    ],
    stageTitles: ['Hold the Field Plate', 'Ride the Updraft to the Deck Relay'],
    stageDetails: [
      'Echo 01 stands on the south Field Plate so the violet updraft stays energised.',
      'Step into the column, float to the suspended deck, press the Deck Relay, and exit.',
    ],
    stageTargets: [['plate_21_base'], ['gz_21_lift', 'sw_21_upper']],
    stageFocus: [
      [-5.5, 0.8, 5.5],
      [4.8, 3.2, -5.2],
    ],
  },

  lvl_22_suspended_reality: {
    levelId: 'lvl_22_suspended_reality',
    attempts: [
      [
        ...w([[-4.2, 7.2]], 0.8),
        act('interact'),
        hold(35),
        ...w([[0, 5.4], [0, 4.7]], 0.42),
        go(0, 1.5, 0.7, { jump: true }),
        when(P.grounded, 120),
        go(-3.9, -0.6, 0.8, { jump: true }),
        when(P.grounded, 120),
        go(-7.5, -2.0, 0.55, { jump: true }),
        when(P.plate22w, 180),
        hold(900),
      ],
      [
        when(P.sw22Lowg, 600),
        hold(35),
        ...w([[0, 5.4], [0, 4.7]], 0.42),
        go(0, 1.5, 0.7, { jump: true }),
        when(P.grounded, 120),
        go(3.9, -0.6, 0.8, { jump: true }),
        when(P.grounded, 120),
        go(7.5, -2.0, 0.55, { jump: true }),
        when(P.plate22e, 180),
        hold(900),
      ],
      [
        when(P.sw22Lowg, 600),
        hold(35),
        ...w([[0, 5.4], [0, 4.7]], 0.42),
        go(0, 1.5, 0.7, { jump: true }),
        when(P.shuttle22South, 600),
        go(0, -2.2, 0.8, { jump: true }),
        when(P.shuttle22North, 600),
        go(0, -7.2, 0.8),
        when(P.exitUnlocked, 900),
        ...w([[0, -10.5]], 0.8),
      ],
    ],
    stageTitles: ['Low-G Switch and Anchor West', 'Anchor East', 'Ride the Shuttle Out'],
    stageDetails: [
      'Flip the Low-G Field, hop the suspended tiers, and hold Anchor West.',
      'Jump the mirrored route to the east and hold Anchor East.',
      'With both anchors stabilised, board the moving shuttle and reach the north nexus exit.',
    ],
    stageTargets: [['sw_22_lowg', 'plate_22_w'], ['plate_22_e'], ['mp_22_n', 'exit']],
    stageFocus: [
      [-7.5, 1.4, -2.0],
      [7.5, 1.4, -2.0],
      [0, 1.2, -7.2],
    ],
  },

  lvl_23_inverted_protocol: {
    levelId: 'lvl_23_inverted_protocol',
    attempts: [
      [
        ...w([[5.8, 6.5]], 0.8),
        act('interact'),
        ...w([[0, 3.5]], 0.8),
        when(P.ceilingSnap23, 400),
        ...w([[0, -2.8]], 0.25),
        when(P.plate23Ceil, 120),
        hold(30),
        hold(540),
      ],
      [...w([[-6.8, 2.5]], 0.5), hold(660)],
      [
        when(P.sealed23, 900),
        when(P.door23, 300),
        ...w([[6.2, 5.5], [6.2, -5.0], [0, -5.6], [0, -10.4]], 0.8),
      ],
    ],
    stageTitles: ['Invert and Walk the Ceiling', 'Floor Anchor West', 'Skirt the Inversion Zone'],
    stageDetails: [
      'Toggle the Gravity Invert, float onto the ceiling, and press the inverted ceiling plate.',
      'Echo 02 holds the west floor anchor while you are upside-down.',
      'Drop back to the floor and skirt around the inversion corridor to the north exit.',
    ],
    stageTargets: [['sw_23_inv', 'plate_23_ceil'], ['plate_23_floor'], ['door_23', 'gz_23_inv']],
    stageFocus: [
      [0, 5.6, -2.8],
      [-6.8, 0.8, 2.5],
      [6.2, 1.2, -5.0],
    ],
  },

  lvl_24_gravity_convergence: {
    levelId: 'lvl_24_gravity_convergence',
    attempts: [
      [
        ...w([[-4.2, 7.8]], 0.8),
        act('interact'),
        ...w([[-7.2, 4.0]], 0.8),
        when(P.ceilingSnap24, 400),
        ...w([[-7.2, -1.8]], 0.55),
        when(P.plate24Ceil, 120),
      ],
      [
        ...w([[3.2, 8.2]], 0.9),
        act('grab'),
        ...w([[0, -1.0]], 1.0),
        act('interact'),
        ...w([[7.4, 2.8]], 0.7),
        when(P.eastLift24, 400),
        ...w([[7.4, -1.5], [7.4, -5.4]], 0.8),
        act('interact'),
        ...w([[5.2, -7.8], [0, -8.5]], 0.9),
        when(P.exitUnlocked, 900),
        ...w([[0, -11.2]], 0.9),
      ],
    ],
    stageTitles: ['West Inversion and Ceiling Plate', 'Cube, East Updraft, Apex Relay'],
    stageDetails: [
      'Turn on the West Invert field and hold the inverted ceiling plate above the west wing.',
      'Seat the Gravity Cube, ride the east updraft, flip the East Apex Relay, and exit.',
    ],
    stageTargets: [['sw_24_inv', 'plate_24_ceil'], ['rec_24_cube', 'gz_24_lift', 'sw_24_high']],
    stageFocus: [
      [-7.2, 5.4, -1.8],
      [7.4, 3.2, -5.4],
    ],
  },

  // ===== WORLD VII: THE CHRONO REACTOR (Chambers 25–28) =====
  lvl_25_energy_transfer: {
    levelId: 'lvl_25_energy_transfer',
    attempts: [
      [
        ...w([[-6.2, 7.5]], 0.9),
        act('grab'),
        ...w([[-6.2, 4.0]], 1.0),
        act('interact'),
        hold(35),
        ...w([[6.2, 7.5]], 0.9),
        act('grab'),
        ...w([[0, 3.0], [0, -4.5], [6.2, -5.8]], 1.0),
        act('interact'),
        ...w([[0, -10.8]], 0.9),
      ],
    ],
    stageTitles: ['Both Power Distribution Nodes'],
    stageDetails: [
      'Insert Cell Alpha into Power Node West to extend the reactor bridge, then route Cell Beta across to Power Node East.',
    ],
    stageTargets: [['rec_25_w', 'rec_25_e', 'br_25_mid']],
    stageFocus: [[0, 1.0, -4.5]],
  },

  lvl_26_reactor_sequence: {
    levelId: 'lvl_26_reactor_sequence',
    attempts: [
      [
        ...w([[-6.5, 7.5]], 0.9),
        act('grab'),
        ...w([[0, 5.4]], 1.0),
        act('interact'),
        ...w([[-7.5, -0.4]], 0.9),
        act('interact'),
        ...w([[-7.5, 2.5], [0, 2.5], [0, -0.4]], 0.9),
        act('interact'),
        ...w([[0, 2.5], [7.5, 2.5], [7.5, -0.4]], 0.9),
        act('interact'),
        hold(35),
        ...w([[0, -10.5]], 0.9),
      ],
    ],
    stageTitles: ['Capacitor Cell then Δ → Ω → Σ'],
    stageDetails: [
      'Seat the Capacitor Cell to drop the manifold barrier, then trigger Coolant I (Δ), II (Ω) and III (Σ) in that exact order.',
    ],
    stageTargets: [['rec_26_cap', 'sw_26_1', 'sw_26_2', 'sw_26_3']],
    stageFocus: [[0, 1.0, -0.4]],
  },

  lvl_27_temporal_assembly: {
    levelId: 'lvl_27_temporal_assembly',
    attempts: [
      [
        ...w([[-6.8, 6.4]], 0.9),
        act('interact'),
        hold(25),
        { grabKind: 'raw_material' },
        ...w([[0, 3.8]], 1.1),
        act('interact'),
        when(
          (s) => Array.from(s.items.values()).some((x) => x.kind === 'energy_cell' && !x.lockedInId && x.visible),
          300
        ),
        { grabKind: 'energy_cell' },
        ...w([[-5.8, -5.2]], 1.1),
        act('interact'),
        ...w([[-6.8, 6.4]], 0.9),
        act('interact'),
        hold(25),
        { grabKind: 'raw_material' },
        ...w([[0, 3.8]], 1.1),
        act('interact'),
        when(
          (s) => Array.from(s.items.values()).some((x) => x.kind === 'energy_cell' && !x.lockedInId && x.visible),
          300
        ),
        { grabKind: 'energy_cell' },
        ...w([[5.8, -5.2]], 1.1),
        act('interact'),
        ...w([[0, -10.8]], 0.9),
      ],
    ],
    stageTitles: ['Dispense → Charge → Install ×2'],
    stageDetails: [
      'Run two full dispense, charge and install cycles so Turbine West and Turbine East each receive a charged Energy Cell.',
    ],
    stageTargets: [['gen_27_raw', 'proc_27_chg', 'sock_27_w', 'sock_27_e']],
    stageFocus: [[0, 1.2, 3.8]],
  },

  lvl_28_critical_synchronization: {
    levelId: 'lvl_28_critical_synchronization',
    attempts: [
      [...w([[-7.8, 8.2]], 0.9), act('grab'), ...w([[-7.8, 2.8]], 1.1), act('interact')],
      [
        ...w([[7.8, 8.2]], 0.9),
        act('grab'),
        ...w([[7.8, 2.8]], 1.1),
        act('interact'),
        ...w([[4.8, -0.4]], 0.9),
        act('interact'),
        ...w([[-4.8, -0.4]], 0.9),
        act('interact'),
        when(P.rec28wExit, 400),
        hold(30),
        ...w([[0, -1.8], [0, -11.2]], 0.9),
      ],
    ],
    stageTitles: ['Seat Cell West', 'Seat East, Fire Both Levers'],
    stageDetails: [
      'Echo 01 seats Cell West so the west turbine bay is charged.',
      'Seat Cell East, fire Sync Lever East, then sprint to Sync Lever West while the first timer still runs.',
    ],
    stageTargets: [['rec_28_w'], ['rec_28_e', 'sw_28_e', 'sw_28_w', 'door_28']],
    stageFocus: [
      [-7.8, 0.9, 2.8],
      [-4.8, 0.9, -0.4],
    ],
  },

  // ===== WORLD VIII: THE QUANTUM MIRAGE (Chambers 29–32) =====
  lvl_29_mirror_circuit: {
    levelId: 'lvl_29_mirror_circuit',
    attempts: [
      [
        ...w([[-6, 1.4]], 0.9),
        act('interact'),
        ...w([[-2, 1.4]], 0.9),
        act('interact'),
        ...w([[6, 3.4]], 0.9),
        act('interact'),
        ...w([[2, 3.4]], 0.9),
        act('interact'),
        ...w([[0, 3.4], [0, -10.8]], 0.9),
      ],
    ],
    stageTitles: ['Rotate All Four Mirrors'],
    stageDetails: [
      'Rotate Mirror A then Mirror B to route the cyan beam into Receiver Cyan. Then rotate Mirror C and Mirror D for the magenta beam.',
    ],
    stageTargets: [['mir_29_a', 'mir_29_b', 'brec_29_c', 'mir_29_c', 'mir_29_d', 'brec_29_m']],
    stageFocus: [[0, 1.2, 1.4]],
  },

  lvl_30_phase_walker: {
    levelId: 'lvl_30_phase_walker',
    attempts: [
      [
        ...w([[-4.4, 8.8]], 0.8),
        hold(160),
        act('interact'),
        hold(180),
        act('interact'),
        hold(60),
      ],
      [
        ...w([[0, 2.8]], 0.55),
        when(P.phaseB30, 500),
        ...w([[0, -4.2]], 0.55),
        when(P.phaseA2_30, 500),
        ...w([[0, -9.2], [0, -11.4]], 0.7),
      ],
    ],
    stageTitles: ['Record the Phase Cycler', 'Cross the Alternating Spans'],
    stageDetails: [
      'Record an echo that waits on the Phase Switch, toggles it ON, waits, then toggles it back OFF.',
      'Cross Span A, wait on the obsidian rest platform for Span B, then continue across Span A2 to the portal seal.',
    ],
    stageTargets: [['sw_30_phase', 'pb_30_a1'], ['pb_30_b1', 'pb_30_a2', 'plate_30_n']],
    stageFocus: [
      [-4.4, 0.8, 8.8],
      [0, 0.9, -4.2],
    ],
  },

  lvl_31_parallel_pathways: {
    levelId: 'lvl_31_parallel_pathways',
    attempts: [
      [...w([[-7.6, 3.2]], 0.5), hold(40)],
      [
        go(-2.4, 8.2, 0.4, { stopWhen: (s) => s.player.position.x > 0 }),
        when(P.eastBridge31, 400),
        ...w([[5.8, 3.0], [5.8, -5.8]], 0.8),
        act('interact'),
      ],
      [
        when((s) => s.exitUnlocked && P.westBridge31(s), 900),
        ...w([[-5.8, 2.0], [-5.8, -10.2]], 0.8),
      ],
    ],
    stageTitles: ['Hold the Cyan Plate', 'Warp East and Fire the Magenta Relay', 'Cross the West Bridge'],
    stageDetails: [
      'Echo 01 holds the Cyan plate in the west realm so the east realm bridge exists.',
      'Warp through the south rift, cross the Magenta bridge, and press the Magenta Relay to build the west bridge.',
      'Back in the west realm, walk the newly built bridge north to the exit.',
    ],
    stageTargets: [['plate_31_w', 'pb_31_ebr'], ['tp_31_w', 'sw_31_e', 'pb_31_wbr'], ['exit_31']],
    stageFocus: [
      [-7.6, 0.8, 3.2],
      [5.8, 0.9, -5.8],
      [-5.8, 0.9, -10.2],
    ],
  },

  lvl_32_quantum_entanglement: {
    levelId: 'lvl_32_quantum_entanglement',
    attempts: [
      [...w([[-7.8, 5.5]], 0.5), hold(40)],
      [
        ...w([[7.5, 5.5]], 0.9),
        act('interact'),
        ...w([[6.0, -0.6]], 0.9),
        act('interact'),
        ...w([[-3.5, -4.1]], 0.9),
        act('interact'),
        when(P.exitUnlocked, 400),
        ...w([[0, -11.0]], 0.9),
      ],
    ],
    stageTitles: ['Slide the Rail Mirror', 'Align Both Mirrors'],
    stageDetails: [
      'Echo 01 holds the West Rail Plate so Rail Mirror S slides into the cyan beam line.',
      'Flip the Phase Shutter, rotate Mirror E and Mirror M, and the twin beams resolve the exit.',
    ],
    stageTargets: [['plate_32_rail', 'mir_32_slide'], ['sw_32_phase', 'mir_32_e', 'mir_32_m', 'brec_32_c']],
    stageFocus: [
      [-7.8, 0.8, 5.5],
      [6.0, 0.9, -0.6],
    ],
  },

  // ===== WORLD IX: THE FRACTURED ARCHIVE (Chambers 33–36) =====
  lvl_33_lost_memory: {
    levelId: 'lvl_33_lost_memory',
    attempts: [
      [
        ...w([[-4.2, 7.2]], 0.9),
        act('interact'),
        ...w([[4.2, 7.2]], 0.9),
        act('interact'),
        hold(25),
        ...w([[0, 2.2]], 0.9),
        act('grab'),
        ...w([[0, -5.0]], 1.1),
        act('interact'),
        ...w([[-3.5, 1.2], [-8.6, 1.2]], 0.9),
        act('grab'),
        ...w([[-3.5, 1.2], [-5.2, -5.0]], 1.1),
        act('interact'),
        ...w([[3.5, 1.2], [8.6, 1.2]], 0.9),
        act('grab'),
        ...w([[3.5, 1.2], [5.2, -5.0]], 1.1),
        act('interact'),
        ...w([[0, -11.2]], 0.9),
      ],
    ],
    stageTitles: ['Open Both Alcoves, Recover Three Shards'],
    stageDetails: [
      'Open the west and east alcoves, then recover the centre, west and east Memory Fragments into their matching Reliquaries.',
    ],
    stageTargets: [['sw_33_w', 'sw_33_e', 'mem_33_2', 'mem_33_1', 'mem_33_3', 'rec_33_1']],
    stageFocus: [[0, 1.0, -5.0]],
  },

  lvl_34_reconstruction: {
    levelId: 'lvl_34_reconstruction',
    attempts: [
      [...w([[-5.2, 8.2]], 0.5), hold(40)],
      [
        when(P.causeway34, 400),
        ...w([[0, 6.2], [0, 0.2], [4.2, 0.2]], 0.55),
        hold(40),
      ],
      [
        when(P.causeway34, 400),
        ...w([[0, 6.2], [0, 0.2], [-4.2, 0.2]], 0.9),
        act('grab'),
        when(P.stairs34, 600),
        ...w([[0, -1.6], [0, -7.2]], 0.9),
        act('interact'),
        ...w([[0, -11.0]], 0.9),
      ],
    ],
    stageTitles: ['Rebuild the Causeway', 'Rebuild the Stairs', 'Carry the Shard Up'],
    stageDetails: [
      'Echo 01 holds Plate Alpha so the south causeway reconstructs.',
      'Echo 02 crosses the causeway and holds Plate Beta to rebuild the emerald stairs.',
      'Grab the Vault Shard, climb the reconstructed stairs, and seat it in the Sanctuary Pedestal.',
    ],
    stageTargets: [['plate_34_a', 'rc_34_causeway'], ['plate_34_b', 'rc_34_stairs'], ['mem_34', 'rec_34_mem']],
    stageFocus: [
      [-5.2, 0.8, 8.2],
      [4.2, 0.8, 0.2],
      [0, 1.4, -7.2],
    ],
  },

  lvl_35_the_forgotten_sequence: {
    levelId: 'lvl_35_the_forgotten_sequence',
    attempts: [
      [
        ...w([[6.8, -2.4]], 0.9),
        act('interact'),
        ...w([[-6.8, 2.8]], 0.9),
        act('interact'),
        ...w([[6.8, 2.8]], 0.9),
        act('interact'),
        ...w([[-6.8, -2.4]], 0.9),
        act('interact'),
        ...w([[0, -10.8]], 0.9),
      ],
    ],
    stageTitles: ['The Four-Rune Cipher'],
    stageDetails: [
      'Trigger the rune pillars in cipher order: Φ (north-east), Δ (south-west), Ψ (south-east), Ω (north-west).',
    ],
    stageTargets: [['sw_35_phi', 'sw_35_delta', 'sw_35_psi', 'sw_35_omega', 'gate_seq_35']],
    stageFocus: [[0, 1.0, 0]],
  },

  lvl_36_archive_restoration: {
    levelId: 'lvl_36_archive_restoration',
    attempts: [
      [
        ...w([[-6, 3.4]], 0.9),
        act('interact'),
        when(P.bridge36, 300),
        ...w([[-8.6, 6.2]], 0.9),
        act('grab'),
        ...w([[0, 1.0], [0, -4.5], [-4.8, -4.8]], 1.1),
        act('interact'),
        ...w([[0, -4.5], [0, 1.0], [8.6, 6.2]], 0.9),
        act('grab'),
        ...w([[0, 1.0], [0, -4.5], [4.8, -4.8]], 1.1),
        act('interact'),
        ...w([[-7.5, -7.2]], 0.9),
        act('interact'),
        ...w([[0, -6.2]], 0.9),
        act('interact'),
        ...w([[7.5, -7.2]], 0.9),
        act('interact'),
        ...w([[0, -11.4]], 0.9),
      ],
    ],
    stageTitles: ['Mirror Beam, Two Shards, Rune Triad'],
    stageDetails: [
      'Rotate the archive mirror so the emerald beam reconstructs the Grand Bridge, deliver both Memory Shards, then fire the seals Δ → Φ → Ψ.',
    ],
    stageTargets: [['mir_36_a', 'brec_36', 'rec_36_w', 'rec_36_e', 'sw_36_1', 'sw_36_2', 'sw_36_3']],
    stageFocus: [[0, 1.0, -4.5]],
  },

  // ===== WORLD X: THE TEMPORAL FRONTIER (Chambers 37–40) =====
  lvl_37_temporal_lock: {
    levelId: 'lvl_37_temporal_lock',
    attempts: [
      [
        ...w([[-4.4, 6.2]], 0.6),
        act('interact'),
        ...w([[0.8, 6.2]], 0.6),
        act('interact'),
        hold(420),
        ...w([[5.8, 6.8]], 0.9),
        act('grab'),
        ...w([[0, 2.0], [0, -6.6]], 1.1),
        act('interact'),
        ...w([[0, -11.2]], 0.9),
      ],
    ],
    stageTitles: ['Freeze the Pulse Gate'],
    stageDetails: [
      'Trigger the six-second Pulse Gate, then immediately engage the Golden Temporal Lock to freeze the gate, bridge and door for sixteen seconds while you carry the cell across.',
    ],
    stageTargets: [['sw_37_timed', 'tl_37_main', 'br_37', 'door_37']],
    stageFocus: [[0, 1.2, 6.2]],
  },

  lvl_38_echo_network: {
    levelId: 'lvl_38_echo_network',
    attempts: [
      [...w([[-5.2, 7.2]], 0.6), when(P.westTeleport38, 120), ...w([[-8.8, 0]], 0.55)],
      [...w([[5.2, 7.2]], 0.6), when(P.eastTeleport38, 120), ...w([[8.8, 0]], 0.55)],
      [
        ...w([[3.0, -4.1]], 0.9),
        act('interact'),
        ...w([[-1.6, 3.4]], 0.9),
        act('interact'),
        ...w([[1.6, 3.4]], 0.9),
        act('interact'),
        when(P.exitUnlocked, 400),
        ...w([[0, -11.4]], 0.9),
      ],
    ],
    stageTitles: ['West Cardinal Relay', 'East Cardinal Relay', 'Beam, Chime, Lock'],
    stageDetails: [
      'Echo 01 warps to the west island and holds the IX clock plate.',
      'Echo 02 warps to the east island and holds the III clock plate.',
      'Rotate the Solar Mirror into the golden beam, hit the Centre Chime, freeze it with the Temporal Lock, and exit.',
    ],
    stageTargets: [['tp_38_s', 'plate_38_w'], ['tp_38_se', 'plate_38_e'], ['mir_38', 'brec_38', 'sw_38_hub', 'tl_38_hub']],
    stageFocus: [
      [-8.8, 0.8, 0],
      [8.8, 0.8, 0],
      [-1.6, 0.9, 3.4],
    ],
  },

  lvl_39_reality_collapse: {
    levelId: 'lvl_39_reality_collapse',
    attempts: [
      [
        ...w([[3.6, 7.4]], 0.9),
        act('interact'),
        ...w([[-3.8, 8.6]], 0.9),
        act('grab'),
        ...w([[0, 6.2], [0, 0]], 0.8),
        ...w([[3.6, -0.6]], 0.9),
        when(P.span2Solid39, 600),
        act('interact'),
        ...w([[0, -1.5], [0, -7.2], [-3.2, -7.8]], 1.1),
        act('interact'),
        ...w([[3.4, -7.8]], 0.9),
        act('interact'),
        ...w([[0, -11.4]], 0.9),
      ],
    ],
    stageTitles: ['Lock Both Transforming Spans'],
    stageDetails: [
      'Lock Span I while it is solid, cross with the Continuum Shard, then lock Span II from the mid pedestal and finish in the north sanctuary.',
    ],
    stageTargets: [['tl_39_s', 'tb_39_1', 'tl_39_m', 'tb_39_2', 'rec_39_mem']],
    stageFocus: [[0, 1.0, 0]],
  },

  lvl_40_the_nexus_beyond: {
    levelId: 'lvl_40_the_nexus_beyond',
    attempts: [
      [...w([[9.8, 7.4]], 0.55), hold(30)],
      [
        ...w([[-6.0, 6.4]], 0.9),
        act('interact'),
        ...w([[-9.8, 7.4]], 0.9),
        act('interact'),
        ...w([[-3.2, -2.2]], 0.55),
        hold(30),
      ],
      [
        ...w([[-8.2, 10.2]], 0.9),
        act('grab'),
        when(P.westPhaseBridge40, 600),
        ...w([[-10.0, 2.0], [-10.0, -5.5]], 1.1),
        act('interact'),
      ],
      [
        ...w([[8.2, 10.2]], 0.9),
        act('grab'),
        ...w([[4.8, 1.5]], 1.1),
        act('interact'),
        when(P.plate40Grav, 500),
        ...w([[9.8, 3.4]], 0.7),
        when(P.orbitLift40, 400),
        ...w([[9.8, -2.0]], 0.9),
        act('interact'),
        ...w([[6.0, -2.0], [3.2, -1.2]], 0.6),
        act('interact'),
        ...w([[-0.8, -1.2]], 0.6),
        when(P.span40Solid, 600),
        act('interact'),
        when(P.exit40, 800),
        ...w([[0, -13.2]], 0.9),
      ],
    ],
    stageTitles: [
      'Gravity Lift Pad',
      'Mirror, Phase Bridge, Horizon Plate',
      'Reactor Cell Across the West Phase Bridge',
      'Full Nexus Convergence',
    ],
    stageDetails: [
      'Echo 01 holds the Gravity Lift Pad so the east observatory stays reachable.',
      'Echo 02 rotates the Nexus Mirror, toggles the phase bridge, and holds the Horizon Plate.',
      'Echo 03 carries the Reactor Energy Cell across the western phase bridge into Power Socket West.',
      'Deliver the Origin Memory, ride the east updraft, flip the Orbital Seal, fire and freeze the Nexus Pulse, then ascend.',
    ],
    stageTargets: [
      ['plate_40_grav'],
      ['mir_40_a', 'sw_40_phase', 'plate_40_horizon'],
      ['cell_40', 'pb_40_west', 'rec_40_cell'],
      ['rec_40_mem', 'gz_40_lift', 'sw_40_grav_high', 'sw_40_timed', 'tl_40_core'],
    ],
    stageFocus: [
      [9.8, 3.2, 3.4],
      [-9.8, 0.9, 7.4],
      [-10.0, 1.4, -5.5],
      [9.8, 3.2, -2.0],
    ],
  },
};

export const VERIFIED_SOLUTION_LEVEL_IDS = Object.keys(CHAMBER_SOLUTIONS);
