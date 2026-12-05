import type { WorldTheme } from '@/data/worlds';
import type { LevelDefinition, WorldThemeId } from '@/game/core/types';
import { baseLevel } from './schema';

export interface DailyTemplateContext {
  dateKey: string;
  seed: number;
  seedLabel: string;
  worldId: WorldThemeId;
  world: WorldTheme;
  mirror: 1 | -1;
  plateOffset: number;
  timedDur: number;
  rng: () => number;
}

/**
 * Templates 3..9 expanding Daily Loop from 3 to 10 distinct deterministic UTC puzzle archetypes.
 * Every generated level is strictly schema-valid and generously timed for reliable solvability.
 */
export function buildExtendedDailyTemplate(
  templateIndex: number,
  ctx: DailyTemplateContext
): LevelDefinition {
  const { dateKey, seedLabel, worldId, world, mirror, plateOffset, timedDur } = ctx;
  const px = plateOffset * mirror;
  const baseId = `daily_${dateKey}`;
  const baseName = `Daily Loop · ${dateKey}`;

  switch (templateIndex) {
    case 3:
      // Template D: Chasm Shuttle & Timed Barrier
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Chasm Shuttle`,
        objective: 'Power the moving shuttle across the void and drop the north timed barrier.',
        hints: [
          'Echo 01 holds the Drive Plate to keep the shuttle moving.',
          `Echo 02 presses the timed barrier switch (${timedDur}s).`,
        ],
        parTimelines: 2,
        maxTimelinesTwoStar: 3,
        parSeconds: 30,
        spawn: { x: 0, y: 0, z: 9.2 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -10.5 }, condition: { op: 'SIGNAL', targetId: 'd_sw' } },
        blocks: [
          { id: 'd_fs', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 22, y: 1, z: 9.0 }, material: 'porcelain' },
          { id: 'd_fn', kind: 'floor', position: { x: 0, y: -0.5, z: -9.4 }, size: { x: 20, y: 1, z: 7.6 }, material: 'porcelain' },
          { id: 'd_gl', kind: 'glass', position: { x: -6.0, y: 2.0, z: -7.8 }, size: { x: 8.0, y: 4.0, z: 0.35 }, material: 'glass' },
          { id: 'd_gr', kind: 'glass', position: { x: 6.0, y: 2.0, z: -7.8 }, size: { x: 8.0, y: 4.0, z: 0.35 }, material: 'glass' },
        ],
        plates: [{ id: 'd_p1', position: { x: -px, y: 0, z: 6.0 }, size: 2.2, label: 'Drive Plate', color: world.accentHex }],
        switches: [{ id: 'd_sw', kind: 'timed', position: { x: px, y: 0, z: 6.0 }, durationSeconds: Math.max(24, timedDur), label: 'Barrier Lock', color: world.secondaryHex }],
        movingPlatforms: [{
          id: 'd_mp',
          start: { x: 0, y: -0.25, z: 1.2 },
          end: { x: 0, y: -0.25, z: -4.0 },
          size: { x: 4.2, y: 0.5, z: 3.2 },
          speed: 3.6,
          pauseSeconds: 1.5,
          mode: 'pingpong',
          condition: { op: 'SIGNAL', targetId: 'd_p1' },
          color: world.accentHex,
        }],
        barriers: [{ id: 'd_bar', position: { x: 0, y: 1.9, z: -7.8 }, size: { x: 4.0, y: 3.8, z: 0.4 }, deactivateCondition: { op: 'SIGNAL', targetId: 'd_sw' }, color: world.secondaryHex }],
        wires: [
          { fromId: 'd_p1', toId: 'd_mp', color: world.accentHex },
          { fromId: 'd_sw', toId: 'd_bar', color: world.secondaryHex },
        ],
      });

    case 4:
      // Template E: Light Bridge & Dual Receivers
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Bridge Relay`,
        objective: 'Hold the light bridge extended and deliver both Energy Cubes to the north receivers.',
        hints: ['Echo 01 sustains the light bridge while Echo 02 and you carry the two cubes.'],
        parTimelines: 2,
        maxTimelinesTwoStar: 4,
        parSeconds: 32,
        spawn: { x: 0, y: 0, z: 9.5 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -11.0 }, condition: { op: 'AND', inputs: ['d_rec_a', 'd_rec_b'] } },
        blocks: [
          { id: 'd_fs', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 20, y: 1, z: 9.0 }, material: 'stone' },
          { id: 'd_fn', kind: 'floor', position: { x: 0, y: -0.5, z: -8.0 }, size: { x: 20, y: 1, z: 9.8 }, material: 'stone' },
        ],
        plates: [{ id: 'd_p1', position: { x: px, y: 0, z: 5.2 }, size: 2.2, label: 'Bridge Plate', color: world.accentHex }],
        bridges: [{ id: 'd_br', position: { x: 0, y: -0.22, z: -0.1 }, size: { x: 4.4, y: 0.44, z: 6.4 }, condition: { op: 'SIGNAL', targetId: 'd_p1' }, color: world.accentHex }],
        items: [
          { id: 'd_c1', kind: 'energy_cube', position: { x: -3.8 * mirror, y: 0.5, z: 8.2 }, label: 'Cube A' },
          { id: 'd_c2', kind: 'energy_cube', position: { x: 3.8 * mirror, y: 0.5, z: 8.2 }, label: 'Cube B' },
        ],
        receivers: [
          { id: 'd_rec_a', position: { x: -5.2, y: 0, z: -7.5 }, label: 'Receiver A', color: world.accentHex },
          { id: 'd_rec_b', position: { x: 5.2, y: 0, z: -7.5 }, label: 'Receiver B', color: world.secondaryHex },
        ],
        wires: [
          { fromId: 'd_p1', toId: 'd_br', color: world.accentHex },
          { fromId: 'd_rec_a', toId: 'daily_exit', color: world.accentHex },
          { fromId: 'd_rec_b', toId: 'daily_exit', color: world.secondaryHex },
        ],
      });

    case 5:
      // Template F: Express Conveyor Refiner
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Express Foundry`,
        objective: 'Power the Core Refiner and deliver the Refined Core into the north socket.',
        hints: ['A Raw Module rides straight into the Refiner once an Afterimage holds the power plate.'],
        parTimelines: 1,
        maxTimelinesTwoStar: 3,
        parSeconds: 26,
        spawn: { x: 0, y: 0, z: 9.0 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -9.8 }, condition: { op: 'AND', inputs: ['d_rec', 'd_p1'] } },
        blocks: [
          { id: 'd_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'metal' },
          { id: 'd_stop', kind: 'wall', position: { x: 9.2, y: 0.55, z: 1.5 }, size: { x: 0.45, y: 1.1, z: 2.6 }, material: 'dark' },
        ],
        plates: [{ id: 'd_p1', position: { x: 0, y: 0, z: -3.2 }, size: 2.2, label: 'Refiner Power', color: world.secondaryHex }],
        conveyors: [
          { id: 'd_ci', position: { x: -4.6, y: -0.05, z: 1.5 }, size: { x: 6.8, y: 0.25, z: 2.2 }, direction: { x: 1, z: 0 }, speed: 3.2 },
          { id: 'd_co', position: { x: 5.0, y: -0.05, z: 1.5 }, size: { x: 6.8, y: 0.25, z: 2.2 }, direction: { x: 1, z: 0 }, speed: 3.0 },
        ],
        processors: [{
          id: 'd_proc',
          position: { x: 0.1, y: 0, z: 1.5 },
          inputKind: 'raw_material',
          outputKind: 'refined_core',
          outputOffset: { x: 2.1, y: 0.65, z: 0 },
          processSeconds: 2.2,
          powerCondition: { op: 'SIGNAL', targetId: 'd_p1' },
          label: 'Core Refiner',
        }],
        items: [{ id: 'd_raw', kind: 'raw_material', position: { x: -6.8, y: 0.65, z: 1.5 }, label: 'Raw Module' }],
        receivers: [{ id: 'd_rec', position: { x: px * 0.55, y: 0, z: -6.2 }, accepts: ['refined_core'], label: 'Core Bay', color: world.accentHex }],
        wires: [
          { fromId: 'd_p1', toId: 'd_proc', color: world.secondaryHex },
          { fromId: 'd_rec', toId: 'daily_exit', color: world.accentHex },
        ],
      });

    case 6:
      // Template G: Sequential 1 -> 2 -> 3 Vault
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Harmonic Sequence`,
        objective: 'Activate Alpha (1), Beta (2), then Gamma (3) switches in exact order.',
        hints: ['Adjust echo delays in the Timeline Editor (Q) if they trigger out of order.'],
        parTimelines: 2,
        maxTimelinesTwoStar: 3,
        parSeconds: 26,
        spawn: { x: 0, y: 0, z: 9.2 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -9.8 }, condition: { op: 'SIGNAL', targetId: 'd_seq' } },
        blocks: [
          { id: 'd_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'porcelain' },
          { id: 'd_gl', kind: 'glass', position: { x: -7.0, y: 2.0, z: -6.2 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
          { id: 'd_gr', kind: 'glass', position: { x: 7.0, y: 2.0, z: -6.2 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
        ],
        switches: [
          { id: 'd_s1', kind: 'timed', position: { x: -px, y: 0, z: 3.5 }, durationSeconds: 26, label: '1 · ALPHA', color: '#22D3EE' },
          { id: 'd_s2', kind: 'timed', position: { x: 0, y: 0, z: 0.5 }, durationSeconds: 26, label: '2 · BETA', color: '#F472B6' },
          { id: 'd_s3', kind: 'timed', position: { x: px, y: 0, z: -2.5 }, durationSeconds: 26, label: '3 · GAMMA', color: '#34D399' },
        ],
        logicGates: [{ id: 'd_seq', label: '1→2→3', condition: { op: 'SEQUENTIAL', inputs: ['d_s1', 'd_s2', 'd_s3'] } }],
        doors: [{ id: 'd_door', position: { x: 0, y: 1.9, z: -6.2 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'd_seq' }, color: '#34D399' }],
        wires: [
          { fromId: 'd_s1', toId: 'd_door', color: '#22D3EE' },
          { fromId: 'd_s2', toId: 'd_door', color: '#F472B6' },
          { fromId: 'd_s3', toId: 'd_door', color: '#34D399' },
        ],
      });

    case 7:
      // Template H: XOR Parity Gate + Plate
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Parity Chamber`,
        objective: 'Keep EXACTLY ONE parity plate pressed (XOR) while powering the north lock plate.',
        hints: ['Pressing both parity plates cancels the XOR gate back to OFF.'],
        parTimelines: 2,
        maxTimelinesTwoStar: 3,
        parSeconds: 22,
        spawn: { x: 0, y: 0, z: 8.8 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -9.5 }, condition: { op: 'AND', inputs: ['d_xor', 'd_pn'] } },
        blocks: [
          { id: 'd_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'porcelain' },
          { id: 'd_gl', kind: 'glass', position: { x: -7.0, y: 2.0, z: -5.2 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
          { id: 'd_gr', kind: 'glass', position: { x: 7.0, y: 2.0, z: -5.2 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
        ],
        plates: [
          { id: 'd_xa', position: { x: -px, y: 0, z: 3.2 }, size: 2.2, label: 'XOR A', color: '#8B5CF6' },
          { id: 'd_xb', position: { x: px, y: 0, z: 3.2 }, size: 2.2, label: 'XOR B', color: '#F472B6' },
          { id: 'd_pn', position: { x: px * 0.45, y: 0, z: -1.8 }, size: 2.2, label: 'North Lock', color: '#22D3EE' },
        ],
        items: [{ id: 'd_cr', kind: 'crate', position: { x: -px * 0.6, y: 0.5, z: 7.4 }, label: 'Crate' }],
        logicGates: [{ id: 'd_xor', label: 'XOR Gate', condition: { op: 'XOR', inputs: ['d_xa', 'd_xb'] } }],
        doors: [{ id: 'd_door', position: { x: 0, y: 1.9, z: -5.2 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'AND', inputs: ['d_xor', 'd_pn'] }, color: '#22D3EE' }],
        wires: [
          { fromId: 'd_xa', toId: 'd_door', color: '#8B5CF6' },
          { fromId: 'd_xb', toId: 'd_door', color: '#F472B6' },
          { fromId: 'd_pn', toId: 'd_door', color: '#22D3EE' },
        ],
      });

    case 8:
      // Template I: Quantum Teleporter Vault
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Quantum Leap`,
        objective: 'Power the teleporter pad, warp to the north island, and unlock the spire exit.',
        hints: ['Echo 01 holds the Teleporter Power plate; Echo 02 warps north and flips the toggle switch.'],
        parTimelines: 2,
        maxTimelinesTwoStar: 3,
        parSeconds: 25,
        spawn: { x: 0, y: 0, z: 9.0 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -10.5 }, condition: { op: 'AND', inputs: ['d_tp_p', 'd_n_sw'] } },
        blocks: [
          { id: 'd_fs', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 20, y: 1, z: 8.6 }, material: 'obsidian' },
          { id: 'd_fn', kind: 'floor', position: { x: 0, y: -0.5, z: -8.6 }, size: { x: 18, y: 1, z: 9.2 }, material: 'porcelain' },
        ],
        plates: [{ id: 'd_tp_p', position: { x: px, y: 0, z: 6.2 }, size: 2.2, label: 'Pad Power', color: world.accentHex }],
        switches: [{ id: 'd_n_sw', kind: 'toggle', position: { x: -px * 0.65, y: 0, z: -8.2 }, label: 'Spire Switch', color: world.secondaryHex }],
        teleporters: [
          { id: 'd_tp_a', position: { x: -px, y: 0, z: 6.2 }, targetId: 'd_tp_b', color: world.accentHex, condition: { op: 'SIGNAL', targetId: 'd_tp_p' } },
          { id: 'd_tp_b', position: { x: 0, y: 0, z: -5.8 }, targetId: 'd_tp_a', color: world.accentHex },
        ],
        wires: [
          { fromId: 'd_tp_p', toId: 'd_tp_a', color: world.accentHex },
          { fromId: 'd_n_sw', toId: 'daily_exit', color: world.secondaryHex },
        ],
      });

    default:
      // Template J (9): Rising Skyline Monument + Timed Hold
      return baseLevel({
        id: baseId,
        name: baseName,
        worldId,
        worldName: world.name,
        subtitle: `Seed #${seedLabel} · Rising Spire`,
        objective: 'Construct both monuments and sustain the dual resonance plates for 1.2 seconds.',
        hints: ['Insert both Energy Cubes into the sockets, then synchronize on the twin plates.'],
        parTimelines: 2,
        maxTimelinesTwoStar: 4,
        parSeconds: 32,
        spawn: { x: 0, y: 0, z: 10.2 },
        isDaily: true,
        exit: { id: 'daily_exit', position: { x: 0, y: 0, z: -10.8 }, condition: { op: 'AND', inputs: ['d_sk_a', 'd_sk_b', 'd_hold'] } },
        blocks: [
          { id: 'd_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'porcelain' },
        ],
        plates: [
          { id: 'd_pa', position: { x: -px, y: 0, z: 2.5 }, size: 2.2, label: 'Resonance A', color: '#22D3EE' },
          { id: 'd_pb', position: { x: px, y: 0, z: 2.5 }, size: 2.2, label: 'Resonance B', color: '#34D399' },
        ],
        items: [
          { id: 'd_ca', kind: 'energy_cube', position: { x: -5.0, y: 0.5, z: 8.2 }, label: 'Cube A' },
          { id: 'd_cb', kind: 'energy_cube', position: { x: 5.0, y: 0.5, z: 8.2 }, label: 'Cube B' },
        ],
        sockets: [
          { id: 'd_sk_a', position: { x: -5.8, y: 0, z: -4.8 }, accepts: ['energy_cube'], structureKind: 'solar_spire', label: 'Solar Spire', color: '#22D3EE' },
          { id: 'd_sk_b', position: { x: 5.8, y: 0, z: -4.8 }, accepts: ['energy_cube'], structureKind: 'hydro_dome', label: 'Hydro Dome', color: '#34D399' },
        ],
        logicGates: [{ id: 'd_hold', label: 'Resonance Hold', condition: { op: 'TIMED_HOLD', inputs: ['d_pa', 'd_pb'], holdSeconds: 1.2 } }],
        wires: [
          { fromId: 'd_sk_a', toId: 'daily_exit', color: '#22D3EE' },
          { fromId: 'd_sk_b', toId: 'daily_exit', color: '#34D399' },
        ],
      });
  }
}
