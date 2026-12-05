import { RECORD_INTERVAL, type PatternShape } from '@/game/core/constants';
import type {
  LevelDefinition,
  RecordedEvent,
  RecordedFrame,
  TimelineRecording,
} from '@/game/core/types';
import { EVENT_PRIORITY } from '@/game/recording/recorder';
import { baseLevel } from './schema';

interface Waypoint {
  tick: number;
  x: number;
  y?: number;
  z: number;
  carrying?: boolean;
}

/**
 * Generates clean 30 Hz interpolated kinematic frames & exact-tick interaction events
 * for pre-seeded broken-timeline Paradox trials.
 */
function buildSeededTimeline(params: {
  id: string;
  order: number;
  name: string;
  color: string;
  shape: PatternShape;
  waypoints: Waypoint[];
  events?: Array<{
    tick: number;
    type: RecordedEvent['type'];
    targetId?: string;
    x?: number;
    y?: number;
    z?: number;
  }>;
  delayTicks?: number;
  afterEndBehavior?: 'hold' | 'vanish';
}): TimelineRecording {
  const wps = params.waypoints;
  const endTick = wps[wps.length - 1].tick;
  const frames: RecordedFrame[] = [];

  for (let tick = 0; tick <= endTick; tick += RECORD_INTERVAL) {
    let a = wps[0];
    let b = wps[wps.length - 1];
    for (let i = 0; i < wps.length - 1; i++) {
      if (tick >= wps[i].tick && tick <= wps[i + 1].tick) {
        a = wps[i];
        b = wps[i + 1];
        break;
      }
    }
    const span = Math.max(1, b.tick - a.tick);
    const t = Math.max(0, Math.min(1, (tick - a.tick) / span));
    const x = a.x + (b.x - a.x) * t;
    const y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t;
    const z = a.z + (b.z - a.z) * t;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const moving = Math.hypot(dx, dz) > 0.08 && t < 0.999;
    const yaw = moving ? Math.atan2(dx, dz) : Math.PI;
    const carrying = Boolean(a.carrying);

    frames.push({
      tick,
      x,
      y,
      z,
      yaw,
      grounded: true,
      animState: carrying ? (moving ? 'carry_run' : 'carry_idle') : moving ? 'run' : 'idle',
      animPhase: moving ? (t * 0.18) % (Math.PI * 2) : 0,
      carryingId: null,
    });
  }

  // Ensure exact final frame at endTick
  const lastWp = wps[wps.length - 1];
  if (frames[frames.length - 1]?.tick !== endTick) {
    frames.push({
      tick: endTick,
      x: lastWp.x,
      y: lastWp.y ?? 0,
      z: lastWp.z,
      yaw: Math.PI,
      grounded: true,
      animState: lastWp.carrying ? 'carry_idle' : 'idle',
      animPhase: 0,
      carryingId: null,
    });
  }

  const events: RecordedEvent[] = (params.events ?? []).map((e, idx) => ({
    id: `${params.id}_ev_${idx}`,
    tick: e.tick,
    type: e.type,
    targetId: e.targetId,
    position: e.x !== undefined && e.z !== undefined ? { x: e.x, y: e.y ?? 0, z: e.z } : undefined,
    priority: EVENT_PRIORITY[e.type],
  }));

  const delay = params.delayTicks ?? 0;
  return {
    id: params.id,
    order: params.order,
    name: params.name,
    color: params.color,
    shape: params.shape,
    enabled: true,
    groupId: 'none',
    delayTicks: delay,
    originalDelayTicks: delay,
    durationTicks: endTick,
    afterEndBehavior: params.afterEndBehavior ?? 'hold',
    frames,
    events,
    createdAt: 1700000000000 + params.order,
  };
}

/**
 * 7 pre-seeded broken-timeline Paradox trials (expanding Paradox Mode from 3 to 10 total levels!).
 * Players start with live conflicting/desynced Afterimages and fix them inside the Timeline Editor (Q).
 */
export const EXPANSION_PARADOX_LEVELS: LevelDefinition[] = [
  // PARADOX 04 — DOUBLE FLIP
  baseLevel({
    id: 'px_04_double_flip',
    name: 'Paradox IV · Double Flip',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Pre-Seeded Trial · Cancelling Toggles',
    objective: 'Two pre-recorded echoes cancel each other out on the toggle switch. Press Q to fix the timeline and exit!',
    hints: [
      'Open the Timeline Editor (Q). Both Echo 01 and Echo 02 flip the vault toggle switch at different times, turning it ON then immediately OFF.',
      'Disable (mute) Echo 02 inside the Timeline Editor so the vault stays open!',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 16,
    spawn: { x: 0, y: 0, z: 8.5 },
    isParadox: true,
    exit: { id: 'px4_exit', position: { x: 0, y: 0, z: -8.8 }, condition: { op: 'SIGNAL', targetId: 'px4_sw' } },
    blocks: [
      { id: 'px4_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 22, y: 1, z: 22 }, material: 'porcelain' },
      { id: 'px4_gl', kind: 'glass', position: { x: -6.5, y: 2.0, z: -4.2 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px4_gr', kind: 'glass', position: { x: 6.5, y: 2.0, z: -4.2 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px4_box', kind: 'glass', position: { x: -5.5, y: 1.8, z: 0.2 }, size: { x: 4.8, y: 3.6, z: 0.35 }, material: 'glass' },
    ],
    switches: [
      { id: 'px4_sw', kind: 'toggle', position: { x: -5.5, y: 0, z: 2.2 }, label: 'Vault Toggle', color: '#22D3EE' },
    ],
    doors: [
      { id: 'px4_door', position: { x: 0, y: 1.9, z: -4.2 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'px4_sw' }, color: '#22D3EE' },
    ],
    wires: [{ fromId: 'px4_sw', toId: 'px4_door', color: '#22D3EE' }],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px4_e1',
        order: 1,
        name: 'Opener',
        color: '#22D3EE',
        shape: 'circle',
        waypoints: [
          { tick: 0, x: 0, z: 8.5 },
          { tick: 60, x: -5.5, z: 3.1 },
          { tick: 90, x: -5.5, z: 3.1 },
        ],
        events: [{ tick: 66, type: 'interact_switch', targetId: 'px4_sw', x: -5.5, z: 3.1 }],
      }),
      buildSeededTimeline({
        id: 'px4_e2',
        order: 2,
        name: 'Saboteur',
        color: '#F472B6',
        shape: 'triangle',
        waypoints: [
          { tick: 0, x: 0, z: 8.5 },
          { tick: 96, x: -5.5, z: 3.1 },
          { tick: 120, x: -5.5, z: 3.1 },
        ],
        events: [{ tick: 102, type: 'interact_switch', targetId: 'px4_sw', x: -5.5, z: 3.1 }],
      }),
    ],
  }),

  // PARADOX 05 — STOLEN CORE
  baseLevel({
    id: 'px_05_stolen_core',
    name: 'Paradox V · Stolen Core',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Pre-Seeded Trial · Ownership Conflict',
    objective: 'Echo 01 hijacks the Energy Cube before Echo 02 can deliver it! Resolve the OBJECT_ALREADY_HELD conflict.',
    hints: [
      'Open the Timeline Editor (Q) and inspect the conflict marker on Echo 02 ("Courier").',
      'Disable Echo 01 ("Hoarder") so Echo 02 grabs the Energy Cube and inserts it into the north Receiver!',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 18,
    spawn: { x: 0, y: 0, z: 9.0 },
    isParadox: true,
    exit: { id: 'px5_exit', position: { x: 0, y: 0, z: -9.5 }, condition: { op: 'SIGNAL', targetId: 'px5_rec' } },
    blocks: [
      { id: 'px5_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 22, y: 1, z: 22 }, material: 'porcelain' },
      { id: 'px5_gl', kind: 'glass', position: { x: -6.5, y: 2.0, z: -5.8 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px5_gr', kind: 'glass', position: { x: 6.5, y: 2.0, z: -5.8 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
    ],
    items: [{ id: 'px5_cube', kind: 'energy_cube', position: { x: 0, y: 0.5, z: 4.5 }, label: 'Origin Cell' }],
    receivers: [{ id: 'px5_rec', position: { x: 0, y: 0, z: -3.2 }, label: 'Core Socket', color: '#34D399' }],
    doors: [{ id: 'px5_door', position: { x: 0, y: 1.9, z: -5.8 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'px5_rec' }, color: '#34D399' }],
    wires: [{ fromId: 'px5_rec', toId: 'px5_door', color: '#34D399' }],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px5_hoarder',
        order: 1,
        name: 'Hoarder',
        color: '#F472B6',
        shape: 'diamond',
        waypoints: [
          { tick: 0, x: 0, z: 9.0 },
          { tick: 46, x: 0, z: 5.3 },
          { tick: 120, x: -8.5, z: 7.5, carrying: true },
        ],
        events: [{ tick: 46, type: 'grab', targetId: 'px5_cube', x: 0, z: 5.3 }],
      }),
      buildSeededTimeline({
        id: 'px5_courier',
        order: 2,
        name: 'Courier',
        color: '#34D399',
        shape: 'circle',
        waypoints: [
          { tick: 0, x: 0, z: 9.0 },
          { tick: 46, x: 0, z: 5.3 },
          { tick: 118, x: 0, z: -2.2, carrying: true },
          { tick: 140, x: 2.2, z: -2.2 },
        ],
        events: [
          { tick: 46, type: 'grab', targetId: 'px5_cube', x: 0, z: 5.3 },
          { tick: 120, type: 'insert_socket', targetId: 'px5_rec', x: 0, z: -2.2 },
        ],
      }),
    ],
  }),

  // PARADOX 06 — BROKEN SEQUENCE (Fix via delay shifting!)
  baseLevel({
    id: 'px_06_out_of_order',
    name: 'Paradox VI · Broken Sequence',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Pre-Seeded Trial · Delay Shifting',
    objective: 'Three pre-recorded echoes fire Gamma → Beta → Alpha backwards! Shift their start delays (Q) to trigger 1 → 2 → 3.',
    hints: [
      'Echo 01 ("Alpha") fires at 1.0s, Echo 02 ("Beta") fires at 0.8s, and Echo 03 ("Gamma") fires at 0.6s — completely reversed!',
      'Open Timeline Editor (Q): keep Alpha at 0s delay, shift Beta to +2.0s delay, and shift Gamma to +4.0s delay!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 20,
    spawn: { x: 0, y: 0, z: 9.2 },
    isParadox: true,
    exit: { id: 'px6_exit', position: { x: 0, y: 0, z: -9.8 }, condition: { op: 'SIGNAL', targetId: 'px6_seq' } },
    blocks: [
      { id: 'px6_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'metal' },
      { id: 'px6_gl', kind: 'glass', position: { x: -7.0, y: 2.0, z: -6.0 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px6_gr', kind: 'glass', position: { x: 7.0, y: 2.0, z: -6.0 }, size: { x: 10.0, y: 4.0, z: 0.35 }, material: 'glass' },
    ],
    switches: [
      { id: 'px6_s1', kind: 'timed', position: { x: -7.0, y: 0, z: 2.0 }, durationSeconds: 1.4, label: '1 · ALPHA', color: '#22D3EE' },
      { id: 'px6_s2', kind: 'timed', position: { x: 0, y: 0, z: 2.0 }, durationSeconds: 1.4, label: '2 · BETA', color: '#FBBF24' },
      { id: 'px6_s3', kind: 'timed', position: { x: 7.0, y: 0, z: 2.0 }, durationSeconds: 1.4, label: '3 · GAMMA', color: '#34D399' },
    ],
    logicGates: [{ id: 'px6_seq', label: '1→2→3', condition: { op: 'SEQUENTIAL', inputs: ['px6_s1', 'px6_s2', 'px6_s3'] } }],
    doors: [{ id: 'px6_door', position: { x: 0, y: 1.9, z: -6.0 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'px6_seq' }, color: '#34D399' }],
    wires: [
      { fromId: 'px6_s1', toId: 'px6_door', color: '#22D3EE' },
      { fromId: 'px6_s2', toId: 'px6_door', color: '#FBBF24' },
      { fromId: 'px6_s3', toId: 'px6_door', color: '#34D399' },
    ],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px6_alpha',
        order: 1,
        name: 'Alpha (1)',
        color: '#22D3EE',
        shape: 'circle',
        waypoints: [
          { tick: 0, x: -7.0, z: 6.0 },
          { tick: 180, x: -7.0, z: 2.9 },
          { tick: 186, x: -7.0, z: 2.9 },
        ],
        events: [{ tick: 180, type: 'interact_switch', targetId: 'px6_s1', x: -7.0, z: 2.9 }],
      }),
      buildSeededTimeline({
        id: 'px6_beta',
        order: 2,
        name: 'Beta (2)',
        color: '#FBBF24',
        shape: 'square',
        waypoints: [
          { tick: 0, x: 0, z: 6.0 },
          { tick: 90, x: 0, z: 2.9 },
          { tick: 96, x: 0, z: 2.9 },
        ],
        events: [{ tick: 90, type: 'interact_switch', targetId: 'px6_s2', x: 0, z: 2.9 }],
      }),
      buildSeededTimeline({
        id: 'px6_gamma',
        order: 3,
        name: 'Gamma (3)',
        color: '#34D399',
        shape: 'triangle',
        waypoints: [
          { tick: 0, x: 7.0, z: 6.0 },
          { tick: 30, x: 7.0, z: 2.9 },
          { tick: 36, x: 7.0, z: 2.9 },
        ],
        events: [{ tick: 30, type: 'interact_switch', targetId: 'px6_s3', x: 7.0, z: 2.9 }],
      }),
    ],
  }),

  // PARADOX 07 — DESYNCED RELAYS (SIMULTANEOUS window via delay shift!)
  baseLevel({
    id: 'px_07_desynced_relays',
    name: 'Paradox VII · Desynced Relays',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Pre-Seeded Trial · Simultaneous Sync',
    objective: 'Both echoes vanish right after stepping on their plates, 5 seconds apart! Align their delays (Q) within 1.5s.',
    hints: [
      'Open the Timeline Editor (Q). West Runner triggers at 1.0s and vanishes; East Runner triggers at 6.0s and vanishes.',
      'Shift West Runner’s start delay by +5.0s (or toggle both to Hold) so the SIMULTANEOUS gate unlocks!',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 20,
    spawn: { x: 0, y: 0, z: 9.0 },
    isParadox: true,
    exit: { id: 'px7_exit', position: { x: 0, y: 0, z: -9.5 }, condition: { op: 'SIGNAL', targetId: 'px7_sync' } },
    blocks: [
      { id: 'px7_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'px7_w', position: { x: -7.2, y: 0, z: 0 }, size: 2.3, label: 'West Sync', color: '#22D3EE' },
      { id: 'px7_e', position: { x: 7.2, y: 0, z: 0 }, size: 2.3, label: 'East Sync', color: '#8B5CF6' },
    ],
    logicGates: [
      { id: 'px7_sync', label: 'Sync (1.5s)', condition: { op: 'SIMULTANEOUS', inputs: ['px7_w', 'px7_e'], windowSeconds: 1.5 } },
    ],
    wires: [
      { fromId: 'px7_w', toId: 'px7_exit', color: '#22D3EE' },
      { fromId: 'px7_e', toId: 'px7_exit', color: '#8B5CF6' },
    ],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px7_e1',
        order: 1,
        name: 'West Runner',
        color: '#22D3EE',
        shape: 'circle',
        afterEndBehavior: 'vanish',
        waypoints: [
          { tick: 0, x: -7.2, z: 5.5 },
          { tick: 60, x: -7.2, z: 0 },
          { tick: 90, x: -7.2, z: 0 },
        ],
      }),
      buildSeededTimeline({
        id: 'px7_e2',
        order: 2,
        name: 'East Runner',
        color: '#8B5CF6',
        shape: 'hexagon',
        afterEndBehavior: 'vanish',
        delayTicks: 300, // 5.0s delayed
        waypoints: [
          { tick: 0, x: 7.2, z: 5.5 },
          { tick: 60, x: 7.2, z: 0 },
          { tick: 90, x: 7.2, z: 0 },
        ],
      }),
    ],
  }),

  // PARADOX 08 — PARITY OVERLOAD (XOR gate)
  baseLevel({
    id: 'px_08_xor_overload',
    name: 'Paradox VIII · Parity Overload',
    worldId: 'void',
    worldName: 'The Final Loop',
    subtitle: 'Pre-Seeded Trial · XOR Cancellation',
    objective: 'Two pre-recorded echoes hold BOTH sides of an XOR lock, cancelling it to OFF. Restore odd parity!',
    hints: [
      'An XOR gate opens only when EXACTLY ONE of its two plates is active.',
      'Disable either Echo 01 or Echo 02 inside the Timeline Editor (Q) — while keeping Echo 03 on the Bridge Plate!',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 18,
    spawn: { x: 0, y: 0, z: 9.2 },
    isParadox: true,
    exit: { id: 'px8_exit', position: { x: 0, y: 0, z: -9.8 }, condition: { op: 'AND', inputs: ['px8_xor', 'px8_pb'] } },
    blocks: [
      { id: 'px8_fs', kind: 'floor', position: { x: 0, y: -0.5, z: 6.4 }, size: { x: 22, y: 1, z: 10.0 }, material: 'obsidian' },
      { id: 'px8_fn', kind: 'floor', position: { x: 0, y: -0.5, z: -8.2 }, size: { x: 18, y: 1, z: 7.6 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'px8_xa', position: { x: -7.5, y: 0, z: 5.0 }, size: 2.2, label: 'XOR A', color: '#C4B5FD' },
      { id: 'px8_xb', position: { x: 7.5, y: 0, z: 5.0 }, size: 2.2, label: 'XOR B', color: '#F472B6' },
      { id: 'px8_pb', position: { x: -4.2, y: 0, z: 8.8 }, size: 2.2, label: 'Bridge Plate', color: '#FBBF24' },
    ],
    bridges: [
      { id: 'px8_br', position: { x: 0, y: -0.22, z: -1.5 }, size: { x: 4.4, y: 0.44, z: 6.2 }, condition: { op: 'SIGNAL', targetId: 'px8_pb' }, color: '#FBBF24' },
    ],
    logicGates: [
      { id: 'px8_xor', label: 'XOR Lock', condition: { op: 'XOR', inputs: ['px8_xa', 'px8_xb'] } },
    ],
    wires: [
      { fromId: 'px8_pb', toId: 'px8_br', color: '#FBBF24' },
      { fromId: 'px8_xa', toId: 'px8_exit', color: '#C4B5FD' },
      { fromId: 'px8_xb', toId: 'px8_exit', color: '#F472B6' },
    ],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px8_e1',
        order: 1,
        name: 'Parity Left',
        color: '#C4B5FD',
        shape: 'circle',
        waypoints: [{ tick: 0, x: -7.5, z: 8.0 }, { tick: 40, x: -7.5, z: 5.0 }],
      }),
      buildSeededTimeline({
        id: 'px8_e2',
        order: 2,
        name: 'Parity Right',
        color: '#F472B6',
        shape: 'diamond',
        waypoints: [{ tick: 0, x: 7.5, z: 8.0 }, { tick: 40, x: 7.5, z: 5.0 }],
      }),
      buildSeededTimeline({
        id: 'px8_e3',
        order: 3,
        name: 'Bridge Keeper',
        color: '#FBBF24',
        shape: 'square',
        waypoints: [{ tick: 0, x: -4.2, z: 10.2 }, { tick: 36, x: -4.2, z: 8.8 }],
      }),
    ],
  }),

  // PARADOX 09 — OVERSTAYING GHOST (Hold vs Vanish after-end behavior!)
  baseLevel({
    id: 'px_09_overstaying_ghost',
    name: 'Paradox IX · Overstaying Ghost',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Pre-Seeded Trial · Hold vs Vanish',
    objective: 'Echo 01 triggers the timed lock, then stays standing on a NOT-inverted alarm plate! Set it to VANISH after finishing.',
    hints: [
      'Open the Timeline Editor (Q) and select Echo 01 ("Spark").',
      'Toggle Echo 01’s after-end behavior from HOLD to VANISH so it disappears right after flipping the timed switch!',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 18,
    spawn: { x: 0, y: 0, z: 8.8 },
    isParadox: true,
    exit: { id: 'px9_exit', position: { x: 0, y: 0, z: -9.2 }, condition: { op: 'AND', inputs: ['px9_sw', 'px9_not'] } },
    blocks: [
      { id: 'px9_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 22, y: 1, z: 22 }, material: 'porcelain' },
      { id: 'px9_gl', kind: 'glass', position: { x: -6.5, y: 2.0, z: -4.8 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px9_gr', kind: 'glass', position: { x: 6.5, y: 2.0, z: -4.8 }, size: { x: 9.0, y: 4.0, z: 0.35 }, material: 'glass' },
    ],
    plates: [
      { id: 'px9_alarm', position: { x: -5.8, y: 0, z: 2.8 }, size: 2.4, label: 'NOT Alarm', color: '#F472B6' },
    ],
    switches: [
      { id: 'px9_sw', kind: 'timed', position: { x: -5.8, y: 0, z: 1.2 }, durationSeconds: 28, label: 'Timed Vault (28s)', color: '#22D3EE' },
    ],
    logicGates: [
      { id: 'px9_not', label: 'NOT Alarm', condition: { op: 'NOT', inputs: ['px9_alarm'] } },
    ],
    doors: [
      { id: 'px9_door', position: { x: 0, y: 1.9, z: -4.8 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'AND', inputs: ['px9_sw', 'px9_not'] }, color: '#22D3EE' },
    ],
    wires: [
      { fromId: 'px9_sw', toId: 'px9_door', color: '#22D3EE' },
      { fromId: 'px9_alarm', toId: 'px9_door', color: '#F472B6' },
    ],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px9_spark',
        order: 1,
        name: 'Spark',
        color: '#22D3EE',
        shape: 'star',
        afterEndBehavior: 'hold',
        waypoints: [
          { tick: 0, x: 0, z: 8.8 },
          { tick: 60, x: -5.8, z: 2.4 },
        ],
        events: [{ tick: 58, type: 'interact_switch', targetId: 'px9_sw', x: -5.8, z: 2.4 }],
      }),
    ],
  }),

  // PARADOX 10 — GRAND DESYNC (Combine mute + delay shift + vanish!)
  baseLevel({
    id: 'px_10_grand_desync',
    name: 'Paradox X · Grand Desync',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Pre-Seeded Finale · Master Conductor',
    objective: 'Re-conduct 4 fractured timelines: mute the cube thief, vanish the alarm ghost, and reorder Beta after Alpha!',
    hints: [
      '1) Disable "Thief" so "Courier" delivers the Energy Cube to the Receiver.',
      '2) Shift "Beta (2)" delay to +2.0s so it fires AFTER "Alpha (1)".',
      '3) Set "Alpha (1)" after-end behavior to VANISH so it steps off the NOT-inverted alarm plate!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 26,
    spawn: { x: 0, y: 0, z: 10.2 },
    isParadox: true,
    exit: {
      id: 'px10_exit',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'AND', inputs: ['px10_rec', 'px10_seq', 'px10_not'] },
    },
    blocks: [
      { id: 'px10_f', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'metal' },
      { id: 'px10_gl', kind: 'glass', position: { x: -7.5, y: 2.0, z: -6.5 }, size: { x: 11.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'px10_gr', kind: 'glass', position: { x: 7.5, y: 2.0, z: -6.5 }, size: { x: 11.0, y: 4.0, z: 0.35 }, material: 'glass' },
    ],
    plates: [
      { id: 'px10_alarm', position: { x: -7.8, y: 0, z: 2.6 }, size: 2.3, label: 'NOT Alarm', color: '#F472B6' },
    ],
    switches: [
      { id: 'px10_s1', kind: 'timed', position: { x: -7.8, y: 0, z: 1.0 }, durationSeconds: 1.5, label: '1 · ALPHA', color: '#22D3EE' },
      { id: 'px10_s2', kind: 'timed', position: { x: 7.8, y: 0, z: 1.0 }, durationSeconds: 1.5, label: '2 · BETA', color: '#FBBF24' },
    ],
    items: [{ id: 'px10_cube', kind: 'energy_cube', position: { x: 0, y: 0.5, z: 5.5 }, label: 'Master Core' }],
    receivers: [{ id: 'px10_rec', position: { x: 0, y: 0, z: -3.2 }, label: 'Nexus Socket', color: '#34D399' }],
    logicGates: [
      { id: 'px10_seq', label: '1→2', condition: { op: 'SEQUENTIAL', inputs: ['px10_s1', 'px10_s2'] } },
      { id: 'px10_not', label: 'NOT Alarm', condition: { op: 'NOT', inputs: ['px10_alarm'] } },
    ],
    doors: [
      { id: 'px10_door', position: { x: 0, y: 1.9, z: -6.5 }, size: { x: 4.0, y: 3.8, z: 0.45 }, condition: { op: 'AND', inputs: ['px10_rec', 'px10_seq', 'px10_not'] }, color: '#34D399' },
    ],
    wires: [
      { fromId: 'px10_s1', toId: 'px10_door', color: '#22D3EE' },
      { fromId: 'px10_s2', toId: 'px10_door', color: '#FBBF24' },
      { fromId: 'px10_rec', toId: 'px10_door', color: '#34D399' },
      { fromId: 'px10_alarm', toId: 'px10_door', color: '#F472B6' },
    ],
    initialTimelines: [
      buildSeededTimeline({
        id: 'px10_thief',
        order: 1,
        name: 'Thief',
        color: '#F472B6',
        shape: 'diamond',
        waypoints: [
          { tick: 0, x: 0, z: 9.2 },
          { tick: 40, x: 0, z: 6.2 },
          { tick: 100, x: 8.5, z: 8.5, carrying: true },
        ],
        events: [{ tick: 40, type: 'grab', targetId: 'px10_cube', x: 0, z: 6.2 }],
      }),
      buildSeededTimeline({
        id: 'px10_courier',
        order: 2,
        name: 'Courier',
        color: '#34D399',
        shape: 'circle',
        waypoints: [
          { tick: 0, x: 0, z: 9.2 },
          { tick: 40, x: 0, z: 6.2 },
          { tick: 120, x: 0, z: -2.2, carrying: true },
        ],
        events: [
          { tick: 40, type: 'grab', targetId: 'px10_cube', x: 0, z: 6.2 },
          { tick: 120, type: 'insert_socket', targetId: 'px10_rec', x: 0, z: -2.2 },
        ],
      }),
      buildSeededTimeline({
        id: 'px10_alpha',
        order: 3,
        name: 'Alpha (1)',
        color: '#22D3EE',
        shape: 'square',
        afterEndBehavior: 'hold',
        waypoints: [
          { tick: 0, x: -7.8, z: 7.0 },
          { tick: 136, x: -7.8, z: 2.2 },
          { tick: 146, x: -7.8, z: 2.2 },
        ],
        events: [{ tick: 136, type: 'interact_switch', targetId: 'px10_s1', x: -7.8, z: 2.2 }],
      }),
      buildSeededTimeline({
        id: 'px10_beta',
        order: 4,
        name: 'Beta (2)',
        color: '#FBBF24',
        shape: 'triangle',
        waypoints: [
          { tick: 0, x: 7.8, z: 7.0 },
          { tick: 32, x: 7.8, z: 2.2 },
          { tick: 40, x: 7.8, z: 2.2 },
        ],
        events: [{ tick: 32, type: 'interact_switch', targetId: 'px10_s2', x: 7.8, z: 2.2 }],
      }),
    ],
  }),
];
