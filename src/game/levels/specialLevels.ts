import { AFTERIMAGE_COLORS } from '@/game/core/constants';
import type { LevelDefinition, RecordedFrame, TimelineRecording, WorldThemeId } from '@/game/core/types';
import { WORLD_THEMES } from '@/data/worlds';
import { createSeededRng, getUtcDateKey, hashString } from '@/utils/math';
import { buildExtendedDailyTemplate } from './dailyTemplates';
import { EXPANSION_PARADOX_LEVELS } from './paradoxExpansion';
import { baseLevel } from './schema';

export const DAILY_TEMPLATE_COUNT = 10;

/**
 * Generates a deterministic, mathematically guaranteed solvable Daily Loop puzzle
 * seeded solely by the UTC date string (`YYYY-MM-DD`) across 10 distinct templates.
 */
export function generateDailyLoopLevel(dateKey: string = getUtcDateKey()): LevelDefinition {
  const seed = hashString(`AFTERIMAGE_DAILY_V1_${dateKey}`);
  const rng = createSeededRng(seed);

  const themes: WorldThemeId[] = ['vault', 'sky', 'factory', 'city', 'void', 'mirror', 'foundry'];
  const worldId = themes[Math.floor(rng() * themes.length)];
  const world = WORLD_THEMES[worldId];
  const template = Math.floor(rng() * DAILY_TEMPLATE_COUNT); // 10 validated templates

  const mirror: 1 | -1 = rng() > 0.5 ? 1 : -1;
  const plateOffset = 5.5 + Math.round(rng() * 30) / 10; // 5.5..8.5
  const timedDur = 20 + Math.floor(rng() * 10); // 20..29s

  if (template >= 3) {
    return buildExtendedDailyTemplate(template, {
      dateKey,
      seed,
      seedLabel: (seed % 99999).toString().padStart(5, '0'),
      worldId,
      world,
      mirror,
      plateOffset,
      timedDur,
      rng,
    });
  }

  if (template === 0) {
    // Template A: Dual Pressure Plates + Weighted Crate + Optional Timed Switch
    return baseLevel({
      id: `daily_${dateKey}`,
      name: `Daily Loop · ${dateKey}`,
      worldId,
      worldName: world.name,
      subtitle: `Seed #${(seed % 99999).toString().padStart(5, '0')} · Twin Relay`,
      objective: 'Hold both relay plates and trigger the timed core switch simultaneously.',
      hints: [
        'Use the crate (F) on one relay plate to cut down on timelines.',
        `Trigger the timed switch (${timedDur}s) last or assign it to Echo 02.`,
      ],
      parTimelines: 2,
      maxTimelinesTwoStar: 3,
      parSeconds: 28,
      spawn: { x: 0, y: 0, z: 9.2 },
      spawnYaw: Math.PI,
      isDaily: true,
      exit: {
        id: 'daily_exit',
        position: { x: 0, y: 0, z: -9.8 },
        condition: { op: 'AND', inputs: ['dp_a', 'dp_b', 'dsw_1'] },
      },
      blocks: [
        { id: 'df', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: worldId === 'sky' ? 'stone' : worldId === 'factory' ? 'metal' : 'porcelain' },
        { id: 'dw_l', kind: 'glass', position: { x: -7.0, y: 2.0, z: -5.5 }, size: { x: 10, y: 4.0, z: 0.35 }, material: 'glass' },
        { id: 'dw_r', kind: 'glass', position: { x: 7.0, y: 2.0, z: -5.5 }, size: { x: 10, y: 4.0, z: 0.35 }, material: 'glass' },
        { id: 'dw_n', kind: 'wall', position: { x: 0, y: 2.6, z: -12.2 }, size: { x: 24.4, y: 5.2, z: 0.6 }, material: worldId === 'void' ? 'obsidian' : 'porcelain' },
        { id: 'dpil_1', kind: 'pillar', position: { x: -10.5, y: 2.8, z: 10.5 }, size: { x: 1.0, y: 5.6, z: 1.0 }, material: worldId === 'void' ? 'obsidian' : 'porcelain' },
        { id: 'dpil_2', kind: 'pillar', position: { x: 10.5, y: 2.8, z: 10.5 }, size: { x: 1.0, y: 5.6, z: 1.0 }, material: worldId === 'void' ? 'obsidian' : 'porcelain' },
      ],
      plates: [
        { id: 'dp_a', position: { x: -plateOffset * mirror, y: 0, z: 2.2 }, size: 2.2, label: 'Relay Alpha', color: world.accentHex },
        { id: 'dp_b', position: { x: plateOffset * mirror, y: 0, z: -0.8 }, size: 2.2, label: 'Relay Beta', color: world.secondaryHex },
      ],
      switches: [
        { id: 'dsw_1', kind: 'timed', position: { x: -plateOffset * 0.65 * mirror, y: 0, z: -2.8 }, durationSeconds: timedDur, label: `Core Switch (${timedDur}s)`, color: '#F472B6' },
      ],
      items: [
        { id: 'dcrate_1', kind: 'crate', position: { x: plateOffset * 0.85 * mirror, y: 0.5, z: 7.6 }, label: 'Crate' },
      ],
      doors: [
        {
          id: 'ddoor_1',
          position: { x: 0, y: 1.9, z: -5.5 },
          size: { x: 4.0, y: 3.8, z: 0.45 },
          condition: { op: 'AND', inputs: ['dp_a', 'dp_b', 'dsw_1'] },
          label: 'Daily Gate',
          color: world.accentHex,
        },
      ],
      wires: [
        { fromId: 'dp_a', toId: 'ddoor_1', color: world.accentHex },
        { fromId: 'dp_b', toId: 'ddoor_1', color: world.secondaryHex },
        { fromId: 'dsw_1', toId: 'ddoor_1', color: '#F472B6' },
        { fromId: 'ddoor_1', toId: 'daily_exit', color: '#34D399' },
      ],
    });
  }

  if (template === 1) {
    // Template B: Light Bridge + Energy Cube Courier
    return baseLevel({
      id: `daily_${dateKey}`,
      name: `Daily Loop · ${dateKey}`,
      worldId,
      worldName: world.name,
      subtitle: `Seed #${(seed % 99999).toString().padStart(5, '0')} · Courier Span`,
      objective: 'Hold the bridge plate while delivering the Energy Cube into the north receiver.',
      hints: [
        'Echo 01 keeps the light bridge active from the south deck.',
        'Echo 02 carries the Energy Cube across into the receiver while you trigger the side plate or rush the exit!',
      ],
      parTimelines: 2,
      maxTimelinesTwoStar: 3,
      parSeconds: 30,
      spawn: { x: 0, y: 0, z: 9.2 },
      spawnYaw: Math.PI,
      isDaily: true,
      exit: {
        id: 'daily_exit',
        position: { x: 0, y: 0, z: -10.8 },
        condition: { op: 'AND', inputs: ['drec_1', 'dp_br'] },
      },
      blocks: [
        { id: 'df_s', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 20, y: 1, z: 8.6 }, material: worldId === 'sky' ? 'stone' : 'porcelain' },
        { id: 'df_n', kind: 'floor', position: { x: 0, y: -0.5, z: -8.6 }, size: { x: 20, y: 1, z: 8.2 }, material: worldId === 'void' ? 'obsidian' : 'porcelain' },
        { id: 'darch_l', kind: 'pillar', position: { x: -4.5, y: 2.5, z: -12.2 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
        { id: 'darch_r', kind: 'pillar', position: { x: 4.5, y: 2.5, z: -12.2 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
        { id: 'darch_t', kind: 'arch', position: { x: 0, y: 5.0, z: -12.2 }, size: { x: 10, y: 0.6, z: 0.9 }, material: 'gold' },
      ],
      plates: [
        { id: 'dp_br', position: { x: -plateOffset * mirror, y: 0, z: 5.4 }, size: 2.2, label: 'Bridge Plate', color: world.accentHex },
      ],
      bridges: [
        {
          id: 'dbridge',
          position: { x: 0, y: -0.2, z: -0.7 },
          size: { x: 4.2, y: 0.4, z: 7.8 },
          condition: { op: 'SIGNAL', targetId: 'dp_br' },
          color: world.accentHex,
        },
      ],
      items: [
        { id: 'dcube_1', kind: 'energy_cube', position: { x: plateOffset * 0.75 * mirror, y: 0.5, z: 7.6 }, label: 'Energy Cube' },
      ],
      receivers: [
        { id: 'drec_1', position: { x: 5.2 * mirror, y: 0, z: -7.5 }, label: 'North Receiver', color: world.secondaryHex },
      ],
      wires: [
        { fromId: 'dp_br', toId: 'dbridge', color: world.accentHex },
        { fromId: 'drec_1', toId: 'daily_exit', color: world.secondaryHex },
      ],
    });
  }

  // Template C: Sequential 3-Switch Harmonic Trial
  return baseLevel({
    id: `daily_${dateKey}`,
    name: `Daily Loop · ${dateKey}`,
    worldId,
    worldName: world.name,
    subtitle: `Seed #${(seed % 99999).toString().padStart(5, '0')} · Harmonic Sequence`,
    objective: 'Activate switches 1, 2, and 3 in strict ascending order while keeping the barrier plate down.',
    hints: [
      'Flip 1 → 2 → 3 in exact sequence. Each switch stays latched for over 20 seconds.',
      'Hold the side plate with an Afterimage to lower the barrier blocking Switch 3.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 9.4 },
    spawnYaw: Math.PI,
    isDaily: true,
    exit: {
      id: 'daily_exit',
      position: { x: 0, y: 0, z: -9.8 },
      condition: { op: 'SIGNAL', targetId: 'dgate_seq' },
    },
    blocks: [
      { id: 'dfc', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: worldId === 'factory' ? 'metal' : 'porcelain' },
      { id: 'dwc_n', kind: 'wall', position: { x: 0, y: 2.5, z: -12.2 }, size: { x: 24.4, y: 5.0, z: 0.6 }, material: worldId === 'void' ? 'obsidian' : 'porcelain' },
      { id: 'dwc_gl', kind: 'glass', position: { x: 5.5 * mirror, y: 1.8, z: -3.2 }, size: { x: 0.35, y: 3.6, z: 5.5 }, material: 'glass' },
      { id: 'dwc_gr', kind: 'wall', position: { x: 11.8 * mirror, y: 1.8, z: -3.2 }, size: { x: 0.5, y: 3.6, z: 5.5 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'dp_bar', position: { x: -7.5 * mirror, y: 0, z: 5.2 }, size: 2.2, label: 'Shield Plate', color: '#8B5CF6' },
    ],
    barriers: [
      {
        id: 'dbar_3',
        position: { x: 8.6 * mirror, y: 1.8, z: -0.4 },
        size: { x: 6.1, y: 3.6, z: 0.38 },
        deactivateCondition: { op: 'SIGNAL', targetId: 'dp_bar' },
        color: '#8B5CF6',
      },
    ],
    switches: [
      { id: 'ds1', kind: 'timed', position: { x: -7.5 * mirror, y: 0, z: -1.8 }, durationSeconds: timedDur, label: '1 · FIRST', color: '#22D3EE' },
      { id: 'ds2', kind: 'timed', position: { x: 0, y: 0, z: 2.0 }, durationSeconds: timedDur, label: '2 · SECOND', color: '#FBBF24' },
      { id: 'ds3', kind: 'timed', position: { x: 8.6 * mirror, y: 0, z: -4.2 }, durationSeconds: timedDur, label: '3 · THIRD', color: '#34D399' },
    ],
    logicGates: [
      { id: 'dgate_seq', condition: { op: 'SEQUENTIAL', inputs: ['ds1', 'ds2', 'ds3'] }, label: 'Order 1→2→3' },
    ],
    wires: [
      { fromId: 'dp_bar', toId: 'dbar_3', color: '#8B5CF6' },
      { fromId: 'ds1', toId: 'daily_exit', color: '#22D3EE' },
      { fromId: 'ds2', toId: 'daily_exit', color: '#FBBF24' },
      { fromId: 'ds3', toId: 'daily_exit', color: '#34D399' },
    ],
  });
}

// =========================================================================
// SANDBOX COURTYARD
// =========================================================================
export const SANDBOX_LEVEL: LevelDefinition = baseLevel({
  id: 'mode_sandbox',
  name: 'Chronos Courtyard',
  worldId: 'vault',
  worldName: 'Sandbox Mode',
  subtitle: 'Open Playground · Every Mechanism Unlocked',
  objective: 'Experiment freely with Afterimages, plates, cubes, conveyors, teleporters, rotating bridges, and the Timeline Editor (Q).',
  parTimelines: 1,
  maxTimelinesTwoStar: 12,
  parSeconds: 60,
  spawn: { x: 0, y: 0, z: 10 },
  spawnYaw: Math.PI,
  isSandbox: true,
  exit: {
    id: 'sb_exit',
    position: { x: 0, y: 0, z: -13.5 },
    condition: { op: 'AND', inputs: ['sb_p1', 'sb_p2'] },
  },
  blocks: [
    { id: 'sbf', kind: 'floor', position: { x: 0, y: -0.6, z: 0 }, size: { x: 34, y: 1.2, z: 34 }, material: 'porcelain' },
    { id: 'sbu', kind: 'platform', position: { x: 11, y: 1.3, z: -11 }, size: { x: 8, y: 2.6, z: 8 }, material: 'stone' },
    { id: 'sbp1', kind: 'pillar', position: { x: -15, y: 3.5, z: -15 }, size: { x: 1.2, y: 7.0, z: 1.2 }, material: 'porcelain' },
    { id: 'sbp2', kind: 'pillar', position: { x: 15, y: 3.5, z: -15 }, size: { x: 1.2, y: 7.0, z: 1.2 }, material: 'porcelain' },
    { id: 'sbpl1', kind: 'planter', position: { x: -12, y: 0.3, z: 10 }, size: { x: 3, y: 0.6, z: 3 }, material: 'emerald' },
    { id: 'sbpl2', kind: 'planter', position: { x: 12, y: 0.3, z: 10 }, size: { x: 3, y: 0.6, z: 3 }, material: 'emerald' },
  ],
  plates: [
    { id: 'sb_p1', position: { x: -6, y: 0, z: 4 }, size: 2.2, label: 'Plate 1', color: '#22D3EE' },
    { id: 'sb_p2', position: { x: 6, y: 0, z: 4 }, size: 2.2, label: 'Plate 2', color: '#8B5CF6' },
    { id: 'sb_p3', position: { x: 0, y: 0, z: 4 }, size: 2.2, label: 'Door Plate', color: '#34D399' },
  ],
  switches: [
    { id: 'sb_sw1', kind: 'toggle', position: { x: -10, y: 0, z: 0 }, label: 'Toggle', color: '#FBBF24' },
    { id: 'sb_sw2', kind: 'timed', position: { x: -10, y: 0, z: -4 }, durationSeconds: 10, label: 'Timed (10s)', color: '#F472B6' },
  ],
  doors: [
    { id: 'sb_door', position: { x: 0, y: 1.9, z: -7 }, size: { x: 4, y: 3.8, z: 0.45 }, condition: { op: 'OR', inputs: ['sb_p3', 'sb_sw1'] }, color: '#34D399' },
  ],
  conveyors: [
    { id: 'sb_conv', position: { x: -7, y: -0.04, z: -10 }, size: { x: 8, y: 0.25, z: 2.4 }, direction: { x: 1, z: 0 }, speed: 3.2 },
  ],
  rotatingPlatforms: [
    { id: 'sb_rot', position: { x: 0, y: 0.08, z: -1.5 }, size: { x: 6.4, y: 0.22, z: 2.4 }, angularSpeed: 0.65, color: '#22D3EE' },
  ],
  elevators: [
    { id: 'sb_el', position: { x: 5.5, y: -0.2, z: -11 }, topY: 2.4, size: { x: 3.0, y: 0.4, z: 3.0 }, speed: 2.6, condition: { op: 'OR', inputs: ['sb_sw1', 'sb_p2'] }, color: '#FBBF24' },
  ],
  teleporters: [
    { id: 'sb_t1', position: { x: -12, y: 0, z: 4 }, targetId: 'sb_t2', color: '#8B5CF6' },
    { id: 'sb_t2', position: { x: 11, y: 2.6, z: -11 }, targetId: 'sb_t1', color: '#8B5CF6' },
  ],
  generators: [
    { id: 'sb_gen', position: { x: -12.5, y: 0, z: -10 }, spawnOffset: { x: 2.0, y: 0.65, z: 0 }, itemKind: 'raw_material', maxSpawn: 8, cooldownSeconds: 1.5, label: 'Raw Cube' },
  ],
  processors: [
    { id: 'sb_proc', position: { x: -2.0, y: 0, z: -10 }, inputKind: 'raw_material', outputKind: 'refined_core', outputOffset: { x: 2.2, y: 0.65, z: 0 }, processSeconds: 2.0, label: 'Refiner' },
  ],
  sockets: [
    { id: 'sb_sock', position: { x: 11, y: 0, z: 2 }, accepts: ['energy_cube', 'refined_core'], structureKind: 'solar_spire', label: 'Demo Spire', color: '#22D3EE' },
  ],
  items: [
    { id: 'sb_c1', kind: 'crate', position: { x: -4, y: 0.5, z: 8 } },
    { id: 'sb_c2', kind: 'crate', position: { x: 4, y: 0.5, z: 8 } },
    { id: 'sb_e1', kind: 'energy_cube', position: { x: 8, y: 0.5, z: 7 } },
    { id: 'sb_e2', kind: 'energy_cube', position: { x: -8, y: 0.5, z: 7 } },
  ],
  wires: [
    { fromId: 'sb_p1', toId: 'sb_exit', color: '#22D3EE' },
    { fromId: 'sb_p2', toId: 'sb_exit', color: '#8B5CF6' },
    { fromId: 'sb_p3', toId: 'sb_door', color: '#34D399' },
  ],
});

// =========================================================================
// INFINITE FACTORY MODE
// =========================================================================
export const INFINITE_FACTORY_LEVEL: LevelDefinition = baseLevel({
  id: 'mode_infinite_factory',
  name: 'Infinite Factory',
  worldId: 'factory',
  worldName: 'Infinite Factory',
  subtitle: 'Automated Production Arena · Escalating Quotas',
  objective: 'Automate raw (1 pt) and refined (2 pts) deliveries to the North Chute inside each 60-second cycle to climb tiers!',
  hints: [
    'Dispense Raw Modules from West & East generators (E) and guide them through the dual Refiners for double points!',
    'Stack multiple courier Afterimages so every loop automatically beats higher production quotas.',
  ],
  parTimelines: 4,
  maxTimelinesTwoStar: 12,
  parSeconds: 60,
  spawn: { x: 0, y: 0, z: 9.5 },
  spawnYaw: Math.PI,
  isInfiniteFactory: true,
  exit: {
    id: 'inf_exit',
    position: { x: 0, y: -50, z: 0 },
    condition: { op: 'SIGNAL', targetId: 'never' },
  },
  blocks: [
    { id: 'inff', kind: 'floor', position: { x: 0, y: -0.6, z: 0 }, size: { x: 30, y: 1.2, z: 26 }, material: 'metal' },
    { id: 'infw_n', kind: 'wall', position: { x: 0, y: 2.6, z: -13.2 }, size: { x: 30.6, y: 5.2, z: 0.6 }, material: 'porcelain' },
    { id: 'infg_l', kind: 'pillar', position: { x: -13.5, y: 3.5, z: 0 }, size: { x: 1.1, y: 7.0, z: 1.1 }, material: 'dark' },
    { id: 'infg_r', kind: 'pillar', position: { x: 13.5, y: 3.5, z: 0 }, size: { x: 1.1, y: 7.0, z: 1.1 }, material: 'dark' },
    { id: 'infg_t', kind: 'arch', position: { x: 0, y: 6.8, z: 0 }, size: { x: 28.2, y: 0.7, z: 1.0 }, material: 'dark' },
    { id: 'inf_acc', kind: 'accent', position: { x: 0, y: 6.4, z: 0 }, size: { x: 24, y: 0.16, z: 0.16 }, emissive: '#22D3EE' },
  ],
  conveyors: [
    { id: 'inf_c1', position: { x: -7.0, y: -0.04, z: 2.0 }, size: { x: 7.0, y: 0.25, z: 2.2 }, direction: { x: 1, z: 0 }, speed: 3.4 },
    { id: 'inf_c2', position: { x: 7.0, y: -0.04, z: 2.0 }, size: { x: 7.0, y: 0.25, z: 2.2 }, direction: { x: -1, z: 0 }, speed: 3.4 },
  ],
  generators: [
    { id: 'inf_g1', position: { x: -12.0, y: 0, z: 2.0 }, spawnOffset: { x: 2.2, y: 0.65, z: 0 }, itemKind: 'raw_material', maxSpawn: 10, cooldownSeconds: 2.0, autoSpawn: true, label: 'West Feed' },
    { id: 'inf_g2', position: { x: 12.0, y: 0, z: 2.0 }, spawnOffset: { x: -2.2, y: 0.65, z: 0 }, itemKind: 'raw_material', maxSpawn: 10, cooldownSeconds: 2.0, label: 'East Feed' },
  ],
  processors: [
    { id: 'inf_p1', position: { x: -2.6, y: 0, z: 2.0 }, inputKind: 'raw_material', outputKind: 'refined_core', outputOffset: { x: 0, y: 0.65, z: -2.4 }, processSeconds: 2.2, label: 'Refiner West' },
    { id: 'inf_p2', position: { x: 2.6, y: 0, z: 2.0 }, inputKind: 'raw_material', outputKind: 'refined_core', outputOffset: { x: 0, y: 0.65, z: -2.4 }, processSeconds: 2.2, label: 'Refiner East' },
  ],
  receivers: [
    { id: 'inf_chute', position: { x: 0, y: 0, z: -8.5 }, accepts: ['raw_material', 'refined_core', 'energy_cube'], label: 'Delivery Chute', color: '#34D399' },
  ],
  wires: [
    { fromId: 'inf_p1', toId: 'inf_chute', color: '#22D3EE' },
    { fromId: 'inf_p2', toId: 'inf_chute', color: '#F472B6' },
  ],
});

// =========================================================================
// PARADOX MODE LEVELS (Conflict Resolution & Delay Mastery)
// =========================================================================
export const PARADOX_LEVELS: LevelDefinition[] = [
  baseLevel({
    id: 'px_01_shared_cube',
    name: 'Paradox I · Shared Core',
    worldId: 'void',
    worldName: 'Paradox Mode',
    subtitle: 'Single Object Ownership Trial',
    objective: 'Only ONE Energy Cube exists: pass it from Echo 01 (drops on mid pad) to Echo 02 (inserts into Receiver) without grab conflicts!',
    hints: [
      'Loop 1: Grab the Energy Cube, stand on Plate A briefly to drop it at the handoff zone (x=0, z=0), then walk to Plate B.',
      'Loop 2: Grab the cube AFTER Echo 01 drops it (shift your timeline delay in Q if a conflict triggers!) and insert it into the Receiver.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 9.0 },
    spawnYaw: Math.PI,
    isParadox: true,
    exit: {
      id: 'px1_exit',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'AND', inputs: ['px1_rec', 'px1_plate'] },
    },
    blocks: [
      { id: 'px1_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 22, y: 1, z: 24 }, material: 'porcelain' },
      { id: 'px1_gl', kind: 'glass', position: { x: -6.5, y: 2.0, z: -4.5 }, size: { x: 9, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px1_gr', kind: 'glass', position: { x: 6.5, y: 2.0, z: -4.5 }, size: { x: 9, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px1_acc', kind: 'accent', position: { x: 0, y: 0.03, z: 1.5 }, size: { x: 2.2, y: 0.06, z: 2.2 }, emissive: '#FBBF24' },
    ],
    plates: [
      { id: 'px1_plate', position: { x: -6.8, y: 0, z: 4.0 }, size: 2.2, label: 'Vault Plate', color: '#C4B5FD' },
    ],
    items: [
      { id: 'px1_cube', kind: 'energy_cube', position: { x: 6.8, y: 0.5, z: 6.0 }, label: 'Singular Core' },
    ],
    receivers: [
      { id: 'px1_rec', position: { x: 5.2, y: 0, z: -8.0 }, label: 'Origin Socket', color: '#FBBF24' },
    ],
    doors: [
      { id: 'px1_door', position: { x: 0, y: 1.9, z: -4.5 }, size: { x: 4, y: 3.8, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'px1_plate' }, color: '#C4B5FD' },
    ],
    wires: [
      { fromId: 'px1_plate', toId: 'px1_door', color: '#C4B5FD' },
      { fromId: 'px1_rec', toId: 'px1_exit', color: '#FBBF24' },
    ],
  }),
  baseLevel({
    id: 'px_02_toggle_trap',
    name: 'Paradox II · Toggle Inversion',
    worldId: 'void',
    worldName: 'Paradox Mode',
    subtitle: 'XOR & NOT Logic Trial',
    objective: 'Master inverted logic gates: Gate A requires Switch 1 ON while Gate B requires Switch 1 OFF!',
    hints: [
      'Flip Switch 1 ON so you pass the first barrier, then have a second Echo toggle Switch 1 OFF right after you cross to drop the second barrier!',
      'Press Q (Timeline Editor) to shift Echo 02’s delay if both echoes flip the switch at the same tick.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 26,
    spawn: { x: 0, y: 0, z: 9.5 },
    spawnYaw: Math.PI,
    isParadox: true,
    exit: {
      id: 'px2_exit',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'NOT', targetId: 'px2_sw' },
    },
    blocks: [
      { id: 'px2_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 18, y: 1, z: 25 }, material: 'obsidian' },
      { id: 'px2_w1l', kind: 'glass', position: { x: -5.5, y: 2.0, z: 0.5 }, size: { x: 7, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px2_w1r', kind: 'glass', position: { x: 5.5, y: 2.0, z: 0.5 }, size: { x: 7, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px2_w2l', kind: 'glass', position: { x: -5.5, y: 2.0, z: -6.0 }, size: { x: 7, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px2_w2r', kind: 'glass', position: { x: 5.5, y: 2.0, z: -6.0 }, size: { x: 7, y: 4.0, z: 0.35 }, material: 'glass' },
    ],
    switches: [
      { id: 'px2_sw', kind: 'toggle', position: { x: -4.8, y: 0, z: 5.2 }, label: 'Phase Toggle', color: '#22D3EE' },
    ],
    barriers: [
      {
        id: 'px2_b1',
        position: { x: 0, y: 1.9, z: 0.5 },
        size: { x: 4.0, y: 3.8, z: 0.4 },
        deactivateCondition: { op: 'SIGNAL', targetId: 'px2_sw' },
        color: '#22D3EE',
      },
      {
        id: 'px2_b2',
        position: { x: 0, y: 1.9, z: -6.0 },
        size: { x: 4.0, y: 3.8, z: 0.4 },
        deactivateCondition: { op: 'NOT', targetId: 'px2_sw' },
        color: '#F472B6',
      },
    ],
    wires: [
      { fromId: 'px2_sw', toId: 'px2_b1', color: '#22D3EE' },
      { fromId: 'px2_sw', toId: 'px2_b2', color: '#F472B6' },
    ],
  }),
  baseLevel({
    id: 'px_03_echo_cascade',
    name: 'Paradox III · 4-Echo Cascade',
    worldId: 'void',
    worldName: 'Paradox Mode',
    subtitle: 'Full Ensemble Hold Gate',
    objective: 'Hold all four quadrant plates continuously for 1.5 seconds to unseal the center portal.',
    hints: [
      'A TIMED HOLD logic gate requires all 4 plates pressed simultaneously for 1.5s.',
      'Place 3 Afterimages on three plates, then finish on the fourth plate—wait for the chime, or record all 4 echoes and sprint cleanly through!',
    ],
    parTimelines: 4,
    maxTimelinesTwoStar: 5,
    parSeconds: 30,
    spawn: { x: 0, y: 0, z: 10.5 },
    spawnYaw: Math.PI,
    isParadox: true,
    exit: {
      id: 'px3_exit',
      position: { x: 0, y: 0, z: -10.2 },
      condition: { op: 'SIGNAL', targetId: 'px3_hold' },
    },
    blocks: [
      { id: 'px3_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'porcelain' },
      { id: 'px3_p1', kind: 'pillar', position: { x: -10, y: 4, z: -10 }, size: { x: 1.2, y: 8, z: 1.2 }, material: 'obsidian' },
      { id: 'px3_p2', kind: 'pillar', position: { x: 10, y: 4, z: -10 }, size: { x: 1.2, y: 8, z: 1.2 }, material: 'obsidian' },
      { id: 'px3_arch', kind: 'arch', position: { x: 0, y: 8, z: -10 }, size: { x: 21.2, y: 0.7, z: 1.2 }, material: 'gold' },
    ],
    plates: [
      { id: 'px3_a', position: { x: -7.5, y: 0, z: 4.5 }, size: 2.1, label: 'NW', color: '#8B5CF6' },
      { id: 'px3_b', position: { x: 7.5, y: 0, z: 4.5 }, size: 2.1, label: 'NE', color: '#F472B6' },
      { id: 'px3_c', position: { x: -7.5, y: 0, z: -4.5 }, size: 2.1, label: 'SW', color: '#FBBF24' },
      { id: 'px3_d', position: { x: 7.5, y: 0, z: -4.5 }, size: 2.1, label: 'SE', color: '#34D399' },
    ],
    logicGates: [
      {
        id: 'px3_hold',
        label: '4-Echo Hold (1.5s)',
        condition: { op: 'TIMED_HOLD', inputs: ['px3_a', 'px3_b', 'px3_c', 'px3_d'], holdSeconds: 1.5 },
      },
    ],
    wires: [
      { fromId: 'px3_a', toId: 'px3_exit', color: '#8B5CF6' },
      { fromId: 'px3_b', toId: 'px3_exit', color: '#F472B6' },
      { fromId: 'px3_c', toId: 'px3_exit', color: '#FBBF24' },
      { fromId: 'px3_d', toId: 'px3_exit', color: '#34D399' },
    ],
  }),

  // 7 Pre-Seeded Broken-Timeline Paradox Trials (Paradox IV–X)
  ...EXPANSION_PARADOX_LEVELS,
];

// =========================================================================
// ANIMATED 3D MAIN MENU SHOWCASE + BUILT-IN REPLAY DEMO
// =========================================================================
export const MENU_SHOWCASE_LEVEL: LevelDefinition = baseLevel({
  id: 'showcase_atrium',
  name: 'Chronos Grand Atrium',
  worldId: 'vault',
  worldName: 'The Impossible Vault',
  subtitle: 'Live Temporal Choreography',
  objective: 'Live 3D showcase.',
  loopSeconds: 24,
  spawn: { x: 0, y: 0, z: 7 },
  exit: {
    id: 'sc_exit',
    position: { x: 0, y: 0, z: -7.8 },
    condition: { op: 'AND', inputs: ['sc_p1', 'sc_p2', 'sc_p3'] },
  },
  blocks: [
    { id: 'scf', kind: 'floor', position: { x: 0, y: -0.6, z: 0 }, size: { x: 26, y: 1.2, z: 24 }, material: 'porcelain' },
    { id: 'sc_step', kind: 'platform', position: { x: 0, y: -0.1, z: -7.8 }, size: { x: 7.5, y: 0.2, z: 4.5 }, material: 'porcelain' },
    { id: 'sc_gl', kind: 'glass', position: { x: -7.2, y: 2.2, z: -3.2 }, size: { x: 10.2, y: 4.4, z: 0.35 }, material: 'glass' },
    { id: 'sc_gr', kind: 'glass', position: { x: 7.2, y: 2.2, z: -3.2 }, size: { x: 10.2, y: 4.4, z: 0.35 }, material: 'glass' },
    { id: 'sc_p1', kind: 'pillar', position: { x: -11.5, y: 3.8, z: -10.5 }, size: { x: 1.2, y: 7.6, z: 1.2 }, material: 'porcelain' },
    { id: 'sc_p2', kind: 'pillar', position: { x: 11.5, y: 3.8, z: -10.5 }, size: { x: 1.2, y: 7.6, z: 1.2 }, material: 'porcelain' },
    { id: 'sc_p3', kind: 'pillar', position: { x: -11.5, y: 3.8, z: 10.5 }, size: { x: 1.2, y: 7.6, z: 1.2 }, material: 'porcelain' },
    { id: 'sc_p4', kind: 'pillar', position: { x: 11.5, y: 3.8, z: 10.5 }, size: { x: 1.2, y: 7.6, z: 1.2 }, material: 'porcelain' },
    { id: 'sc_arch', kind: 'arch', position: { x: 0, y: 7.2, z: -10.5 }, size: { x: 24.2, y: 0.75, z: 1.2 }, material: 'porcelain' },
    { id: 'sc_acc1', kind: 'accent', position: { x: 0, y: 6.7, z: -10.5 }, size: { x: 18, y: 0.16, z: 0.16 }, emissive: '#22D3EE' },
    { id: 'sc_acc2', kind: 'accent', position: { x: -11.5, y: 5.5, z: 0 }, size: { x: 0.16, y: 0.16, z: 18 }, emissive: '#8B5CF6' },
    { id: 'sc_acc3', kind: 'accent', position: { x: 11.5, y: 5.5, z: 0 }, size: { x: 0.16, y: 0.16, z: 18 }, emissive: '#F472B6' },
  ],
  plates: [
    { id: 'sc_p1', position: { x: -6.8, y: 0, z: 2.2 }, size: 2.3, color: '#8B5CF6' },
    { id: 'sc_p2', position: { x: 6.8, y: 0, z: 2.2 }, size: 2.3, color: '#F472B6' },
    { id: 'sc_p3', position: { x: 0, y: 0, z: 5.4 }, size: 2.3, color: '#FBBF24' },
  ],
  doors: [
    {
      id: 'sc_door',
      position: { x: 0, y: 2.0, z: -3.2 },
      size: { x: 4.0, y: 4.0, z: 0.45 },
      condition: { op: 'AND', inputs: ['sc_p1', 'sc_p2', 'sc_p3'] },
      color: '#22D3EE',
    },
  ],
  wires: [
    { fromId: 'sc_p1', toId: 'sc_door', color: '#8B5CF6' },
    { fromId: 'sc_p2', toId: 'sc_door', color: '#F472B6' },
    { fromId: 'sc_p3', toId: 'sc_door', color: '#FBBF24' },
    { fromId: 'sc_door', toId: 'sc_exit', color: '#22D3EE' },
  ],
});

function buildWaypointRecording(
  id: string,
  order: number,
  name: string,
  waypoints: Array<{ t: number; x: number; z: number; jump?: boolean }>,
  totalTicks: number
): TimelineRecording {
  const preset = AFTERIMAGE_COLORS[(order - 1) % AFTERIMAGE_COLORS.length];
  const frames: RecordedFrame[] = [];
  let phase = 0;

  for (let tick = 0; tick <= totalTicks; tick += 2) {
    let seg = 0;
    while (seg < waypoints.length - 2 && waypoints[seg + 1].t < tick) seg++;
    const a = waypoints[seg];
    const b = waypoints[Math.min(seg + 1, waypoints.length - 1)];
    const span = Math.max(1, b.t - a.t);
    const alpha = Math.max(0, Math.min(1, (tick - a.t) / span));
    const smooth = alpha * alpha * (3 - 2 * alpha);
    const x = a.x + (b.x - a.x) * smooth;
    const z = a.z + (b.z - a.z) * smooth;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const moving = Math.hypot(dx, dz) > 0.15 && tick >= a.t && tick < b.t;
    const yaw = moving ? Math.atan2(dx, dz) : Math.PI;
    const y = b.jump && moving ? Math.sin(alpha * Math.PI) * 1.15 : 0;
    phase += moving ? 0.34 : 0.06;

    frames.push({
      tick,
      x,
      y,
      z,
      yaw,
      animState: y > 0.1 ? 'jump' : moving ? 'run' : 'idle',
      animPhase: phase,
      grounded: y <= 0.05,
      carryingId: null,
    });
  }

  return {
    id,
    order,
    name,
    color: preset.hex,
    shape: preset.shape,
    enabled: true,
    groupId: 'none',
    delayTicks: 0,
    originalDelayTicks: 0,
    durationTicks: totalTicks,
    afterEndBehavior: 'hold',
    frames,
    events: [],
    createdAt: Date.now(),
  };
}

export function createMenuShowcaseTimelines(): TimelineRecording[] {
  const total = 24 * 60; // 1440 ticks
  return [
    buildWaypointRecording(
      'sc_tl_1',
      1,
      'Echo 01',
      [
        { t: 0, x: 0, z: 8.5 },
        { t: 90, x: -4.2, z: 6.2 },
        { t: 190, x: -6.8, z: 2.2 },
        { t: 1100, x: -6.8, z: 2.2 },
        { t: 1320, x: -2.0, z: 8.0 },
      ],
      total
    ),
    buildWaypointRecording(
      'sc_tl_2',
      2,
      'Echo 02',
      [
        { t: 0, x: 0, z: 8.5 },
        { t: 60, x: 0, z: 8.5 },
        { t: 170, x: 4.5, z: 6.0, jump: true },
        { t: 290, x: 6.8, z: 2.2 },
        { t: 1140, x: 6.8, z: 2.2 },
        { t: 1360, x: 2.0, z: 8.0 },
      ],
      total
    ),
    buildWaypointRecording(
      'sc_tl_3',
      3,
      'Echo 03',
      [
        { t: 0, x: 0, z: 8.5 },
        { t: 180, x: 0, z: 8.5 },
        { t: 310, x: 0, z: 5.4 },
        { t: 1180, x: 0, z: 5.4 },
        { t: 1380, x: 0, z: 8.5 },
      ],
      total
    ),
    buildWaypointRecording(
      'sc_tl_4',
      4,
      'Echo 04',
      [
        { t: 0, x: 0, z: 8.5 },
        { t: 320, x: 0, z: 8.5 },
        { t: 480, x: 0, z: 1.2 },
        { t: 620, x: 0, z: -7.8, jump: true },
        { t: 920, x: 0, z: -7.8 },
        { t: 1200, x: -5.5, z: -6.8 },
        { t: 1400, x: 0, z: -7.8 },
      ],
      total
    ),
    buildWaypointRecording(
      'sc_tl_5',
      5,
      'Echo 05',
      [
        { t: 0, x: -7.5, z: 8.5 },
        { t: 260, x: -9.2, z: 0.5 },
        { t: 540, x: 9.2, z: 0.5 },
        { t: 880, x: 9.2, z: 7.5 },
        { t: 1200, x: -7.5, z: 8.5 },
      ],
      total
    ),
  ];
}
