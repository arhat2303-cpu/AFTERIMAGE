import type { LevelDefinition } from '@/game/core/types';
import { baseLevel } from './schema';

/**
 * Expansion Campaign Worlds 06 & 07 (Levels 11–20).
 * Keeps Worlds 01–05 (Levels 01–10) completely untouched.
 */
export const EXPANSION_CAMPAIGN_LEVELS: LevelDefinition[] = [
  // =========================================================================
  // LEVEL 11 — PARITY SHIFT (World 06: The Mirror Spire)
  // =========================================================================
  baseLevel({
    id: 'lvl_11_parity_shift',
    number: 11,
    name: 'Parity Shift',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Spire 01 · Exclusive-OR Glass Lock',
    objective: 'Engage the XOR parity gate (exactly ONE plate pressed) and carry the Energy Cube to the north receiver.',
    optionalObjective: 'Clear with only 1 Afterimage using the weighted crate.',
    hints: [
      'The outer glass door uses an XOR gate: pressing BOTH Parity L and Parity R turns the gate OFF.',
      'Drop the crate on Parity L (or leave Echo 01 there), leave Parity R empty, and deliver the Energy Cube into the inner receiver.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 24,
    spawn: { x: 0, y: 0, z: 9.2 },
    exit: {
      id: 'exit_11',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'AND', inputs: ['gate_xor_11', 'rec_11'] },
    },
    blocks: [
      { id: 'f11', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'porcelain' },
      { id: 'w11_l', kind: 'glass', position: { x: -7.0, y: 2.1, z: -2.6 }, size: { x: 10.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'w11_r', kind: 'glass', position: { x: 7.0, y: 2.1, z: -2.6 }, size: { x: 10.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'w11_nl', kind: 'glass', position: { x: -7.0, y: 2.1, z: -7.8 }, size: { x: 10.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'w11_nr', kind: 'glass', position: { x: 7.0, y: 2.1, z: -7.8 }, size: { x: 10.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'p11_1', kind: 'pillar', position: { x: -10.5, y: 3.4, z: -11.2 }, size: { x: 1.0, y: 6.8, z: 1.0 }, material: 'porcelain' },
      { id: 'p11_2', kind: 'pillar', position: { x: 10.5, y: 3.4, z: -11.2 }, size: { x: 1.0, y: 6.8, z: 1.0 }, material: 'porcelain' },
      { id: 'a11_1', kind: 'accent', position: { x: 0, y: 4.5, z: -2.6 }, size: { x: 16, y: 0.14, z: 0.14 }, emissive: '#38BDF8' },
    ],
    plates: [
      { id: 'plate_11_l', position: { x: -7.0, y: 0, z: 3.2 }, size: 2.2, label: 'XOR Left', color: '#38BDF8' },
      { id: 'plate_11_r', position: { x: 7.0, y: 0, z: 3.2 }, size: 2.2, label: 'XOR Right', color: '#818CF8' },
    ],
    items: [
      { id: 'cube_11', kind: 'energy_cube', position: { x: 4.5, y: 0.5, z: 7.4 }, label: 'Prism Cube' },
      { id: 'crate_11', kind: 'crate', position: { x: -6.8, y: 0.5, z: 7.4 }, label: 'Glass Crate' },
    ],
    receivers: [
      { id: 'rec_11', position: { x: -4.2, y: 0, z: -5.2 }, label: 'Mirror Socket', color: '#38BDF8' },
    ],
    logicGates: [
      { id: 'gate_xor_11', label: 'XOR Parity', condition: { op: 'XOR', inputs: ['plate_11_l', 'plate_11_r'] } },
    ],
    doors: [
      { id: 'door_11_a', position: { x: 0, y: 1.95, z: -2.6 }, size: { x: 4.0, y: 3.9, z: 0.45 }, condition: { op: 'SIGNAL', targetId: 'gate_xor_11' }, label: 'Parity Gate', color: '#38BDF8' },
      { id: 'door_11_b', position: { x: 0, y: 1.95, z: -7.8 }, size: { x: 4.0, y: 3.9, z: 0.45 }, condition: { op: 'AND', inputs: ['gate_xor_11', 'rec_11'] }, label: 'Spire Gate', color: '#818CF8' },
    ],
    terminals: [
      {
        id: 'term_11',
        position: { x: 8.6, y: 0, z: 8.4 },
        rotationY: -0.6,
        code: 'LOG 011',
        title: 'Second Sixty-One',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Stepping through the Origin Portal did not end CHRONOS Institute—it unlocked the Mirror Spire above the horizon.',
          'Here, logic circuits invert, balance parity, and reward restraint as much as duplication.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_11_l', toId: 'door_11_a', color: '#38BDF8' },
      { fromId: 'plate_11_r', toId: 'door_11_a', color: '#818CF8' },
      { fromId: 'rec_11', toId: 'door_11_b', color: '#38BDF8' },
    ],
    auraBeats: [
      {
        id: 'b11_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Welcome to the Mirror Spire. Keep exactly one parity plate engaged to hold the XOR gate open.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 12 — VERTICAL ECHO (World 06: The Mirror Spire)
  // =========================================================================
  baseLevel({
    id: 'lvl_12_vertical_echo',
    number: 12,
    name: 'Vertical Echo',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Spire 02 · Multi-Tier Elevators',
    objective: 'Operate both vertical elevators in sequence to ascend two terraces and unlock the summit portal.',
    optionalObjective: 'Reach the summit with 2 Afterimages.',
    hints: [
      'Wait briefly on the Tier-1 Elevator while Echo 01 steps onto Elevator Plate A so you rise smoothly to Tier 2 (y = 2.6m).',
      'Have Echo 02 ride up to Tier 2 and hold Elevator Plate B so the second elevator lifts you to the Summit (y = 5.2m)!',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 34,
    spawn: { x: 0, y: 0, z: 9.2 },
    exit: {
      id: 'exit_12',
      position: { x: 0, y: 5.2, z: -12.6 },
      condition: { op: 'AND', inputs: ['plate_12_a', 'plate_12_b'] },
    },
    blocks: [
      // Tier 1 ground (top y = 0, z: 2.2..12.2)
      { id: 'f12_1', kind: 'floor', position: { x: 0, y: -0.6, z: 7.2 }, size: { x: 20, y: 1.2, z: 10.0 }, material: 'porcelain' },
      // Tier 2 terrace (top y = 2.6, z: -6.2..-0.8)
      { id: 'f12_2', kind: 'platform', position: { x: 0, y: 1.3, z: -3.5 }, size: { x: 18, y: 2.6, z: 5.4 }, material: 'porcelain' },
      // Tier 3 summit (top y = 5.2, z: -15.6..-9.2)
      { id: 'f12_3', kind: 'platform', position: { x: 0, y: 2.6, z: -12.4 }, size: { x: 16, y: 5.2, z: 6.4 }, material: 'stone' },
      { id: 'a12_l', kind: 'pillar', position: { x: -6.5, y: 7.4, z: -14.8 }, size: { x: 0.9, y: 4.5, z: 0.9 }, material: 'porcelain' },
      { id: 'a12_r', kind: 'pillar', position: { x: 6.5, y: 7.4, z: -14.8 }, size: { x: 0.9, y: 4.5, z: 0.9 }, material: 'porcelain' },
      { id: 'a12_t', kind: 'arch', position: { x: 0, y: 9.6, z: -14.8 }, size: { x: 14.0, y: 0.55, z: 0.9 }, material: 'glass' },
    ],
    plates: [
      { id: 'plate_12_a', position: { x: -6.4, y: 0, z: 6.0 }, size: 2.2, label: 'Lift A Power', color: '#38BDF8' },
      { id: 'plate_12_b', position: { x: 6.0, y: 2.6, z: -3.5 }, size: 2.2, label: 'Lift B Power', color: '#818CF8' },
    ],
    elevators: [
      {
        id: 'elev_12_a',
        position: { x: 0, y: -0.22, z: 0.7 },
        topY: 2.38,
        size: { x: 4.2, y: 0.44, z: 3.0 },
        speed: 2.6,
        condition: { op: 'SIGNAL', targetId: 'plate_12_a' },
        color: '#38BDF8',
      },
      {
        id: 'elev_12_b',
        position: { x: 0, y: 2.38, z: -7.7 },
        topY: 4.98,
        size: { x: 4.2, y: 0.44, z: 3.0 },
        speed: 2.6,
        condition: { op: 'SIGNAL', targetId: 'plate_12_b' },
        color: '#818CF8',
      },
    ],
    wires: [
      { fromId: 'plate_12_a', toId: 'elev_12_a', color: '#38BDF8' },
      { fromId: 'plate_12_b', toId: 'elev_12_b', color: '#818CF8' },
      { fromId: 'plate_12_b', toId: 'exit_12', color: '#818CF8' },
    ],
  }),

  // =========================================================================
  // LEVEL 13 — RESONANCE LOCK (World 06: The Mirror Spire)
  // =========================================================================
  baseLevel({
    id: 'lvl_13_resonance_lock',
    number: 13,
    name: 'Resonance Lock',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Spire 03 · Sustained Timed Hold',
    objective: 'Sustain both harmonic plates simultaneously for 2.0 seconds while disabling the prism barrier.',
    optionalObjective: 'Clear with zero timeline conflicts.',
    hints: [
      'Echo 01 holds the West Harmonic Plate; Echo 02 holds the East Harmonic Plate.',
      'Trigger the central Timed Switch (26s) to drop the energy barrier guarding the exit sanctuary.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 26,
    spawn: { x: 0, y: 0, z: 9.5 },
    exit: {
      id: 'exit_13',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'AND', inputs: ['gate_hold_13', 'sw_13_bar'] },
    },
    blocks: [
      { id: 'f13', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'porcelain' },
      { id: 'g13_l', kind: 'glass', position: { x: -7.5, y: 2.1, z: -6.5 }, size: { x: 11.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'g13_r', kind: 'glass', position: { x: 7.5, y: 2.1, z: -6.5 }, size: { x: 11.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'p13_1', kind: 'pillar', position: { x: -4.2, y: 2.2, z: 0.5 }, size: { x: 0.9, y: 4.4, z: 0.9 }, material: 'glass' },
      { id: 'p13_2', kind: 'pillar', position: { x: 4.2, y: 2.2, z: 0.5 }, size: { x: 0.9, y: 4.4, z: 0.9 }, material: 'glass' },
    ],
    plates: [
      { id: 'plate_13_w', position: { x: -8.2, y: 0, z: 1.5 }, size: 2.3, label: 'Harmonic W', color: '#38BDF8' },
      { id: 'plate_13_e', position: { x: 8.2, y: 0, z: 1.5 }, size: 2.3, label: 'Harmonic E', color: '#818CF8' },
    ],
    switches: [
      { id: 'sw_13_bar', kind: 'timed', position: { x: 0, y: 0, z: 2.2 }, durationSeconds: 26, label: 'Prism Shield (26s)', color: '#F472B6' },
    ],
    barriers: [
      { id: 'bar_13', position: { x: 0, y: 1.95, z: -6.5 }, size: { x: 4.0, y: 3.9, z: 0.38 }, deactivateCondition: { op: 'SIGNAL', targetId: 'sw_13_bar' }, color: '#F472B6' },
    ],
    logicGates: [
      { id: 'gate_hold_13', label: 'Hold 2.0s', condition: { op: 'TIMED_HOLD', inputs: ['plate_13_w', 'plate_13_e'], holdSeconds: 2.0 } },
    ],
    wires: [
      { fromId: 'plate_13_w', toId: 'exit_13', color: '#38BDF8' },
      { fromId: 'plate_13_e', toId: 'exit_13', color: '#818CF8' },
      { fromId: 'sw_13_bar', toId: 'bar_13', color: '#F472B6' },
    ],
  }),

  // =========================================================================
  // LEVEL 14 — INVERTED VAULT (World 06: The Mirror Spire)
  // =========================================================================
  baseLevel({
    id: 'lvl_14_inverted_vault',
    number: 14,
    name: 'Inverted Vault',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Spire 04 · NOT-Inverted Circuits',
    objective: 'Deactivate the pre-active alarm switch, keep the guard plate clear, and deliver both cubes across the bridge.',
    optionalObjective: 'Clear using 2 Afterimages.',
    hints: [
      'The center Toggle Switch starts ON and locks the exit via a NOT gate — press E to turn it OFF!',
      'Hold the Bridge Plate (Echo 01) while avoiding the red NOT-Guard plate right beside it.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_14',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['not_14_sw', 'not_14_guard', 'rec_14_a', 'rec_14_b'] },
    },
    blocks: [
      { id: 'f14_s', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 22, y: 1, z: 9.4 }, material: 'porcelain' },
      { id: 'f14_n', kind: 'floor', position: { x: 0, y: -0.5, z: -8.2 }, size: { x: 22, y: 1, z: 9.8 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'plate_14_br', position: { x: -7.5, y: 0, z: 5.5 }, size: 2.2, label: 'Bridge Plate', color: '#38BDF8' },
      { id: 'plate_14_guard', position: { x: 7.5, y: 0, z: 5.5 }, size: 2.2, label: 'NOT Guard', color: '#F472B6' },
    ],
    switches: [
      { id: 'sw_14_alarm', kind: 'toggle', position: { x: 0, y: 0, z: 5.5 }, label: 'Alarm Lock (Starts ON)', color: '#F472B6', initialState: true },
    ],
    bridges: [
      { id: 'br_14', position: { x: 0, y: -0.22, z: -0.3 }, size: { x: 4.4, y: 0.44, z: 6.4 }, condition: { op: 'SIGNAL', targetId: 'plate_14_br' }, color: '#38BDF8' },
    ],
    items: [
      { id: 'cube_14_a', kind: 'energy_cube', position: { x: -4.2, y: 0.5, z: 8.6 }, label: 'Cube A' },
      { id: 'cube_14_b', kind: 'energy_cube', position: { x: 4.2, y: 0.5, z: 8.6 }, label: 'Cube B' },
    ],
    receivers: [
      { id: 'rec_14_a', position: { x: -5.5, y: 0, z: -8.0 }, label: 'Receiver A', color: '#38BDF8' },
      { id: 'rec_14_b', position: { x: 5.5, y: 0, z: -8.0 }, label: 'Receiver B', color: '#818CF8' },
    ],
    logicGates: [
      { id: 'not_14_sw', label: 'NOT Alarm', condition: { op: 'NOT', inputs: ['sw_14_alarm'] } },
      { id: 'not_14_guard', label: 'NOT Guard', condition: { op: 'NOT', inputs: ['plate_14_guard'] } },
    ],
    terminals: [
      {
        id: 'term_14',
        position: { x: -8.6, y: 0, z: 10.2 },
        rotationY: 0.4,
        code: 'LOG 014',
        title: 'The Power of Absence',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Not every echo must linger. Knowing when to step off a circuit—or set a timeline to Vanish—separates noise from harmony.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_14_br', toId: 'br_14', color: '#38BDF8' },
      { fromId: 'sw_14_alarm', toId: 'exit_14', color: '#F472B6' },
      { fromId: 'rec_14_a', toId: 'exit_14', color: '#38BDF8' },
      { fromId: 'rec_14_b', toId: 'exit_14', color: '#818CF8' },
    ],
  }),

  // =========================================================================
  // LEVEL 15 — PRISM CROSSING (World 06: The Mirror Spire)
  // =========================================================================
  baseLevel({
    id: 'lvl_15_prism_crossing',
    number: 15,
    name: 'Prism Crossing',
    worldId: 'mirror',
    worldName: 'The Mirror Spire',
    subtitle: 'Spire 05 · Quantum Pairs & Turntable',
    objective: 'Link both quantum teleporter wings, power the East prism receiver, and cross the rotating cross to the exit.',
    optionalObjective: 'Clear with 2 Afterimages.',
    hints: [
      'Echo 01 holds the West Pad Power plate so you can warp to the isolated West island and flip the West toggle.',
      'Echo 02 holds the East Pad Power plate (or carries the cube over the rotating cross) to power the East receiver.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 34,
    spawn: { x: 0, y: 0, z: 9.2 },
    exit: {
      id: 'exit_15',
      position: { x: 0, y: 0, z: -10.4 },
      condition: { op: 'AND', inputs: ['sw_15_w', 'rec_15_e'] },
    },
    blocks: [
      { id: 'f15_s', kind: 'floor', position: { x: 0, y: -0.5, z: 8.2 }, size: { x: 20, y: 1, z: 6.6 }, material: 'porcelain' },
      { id: 'f15_w', kind: 'floor', position: { x: -11.5, y: -0.5, z: -2.0 }, size: { x: 6.2, y: 1, z: 6.2 }, material: 'porcelain' },
      { id: 'f15_e', kind: 'floor', position: { x: 8.6, y: -0.5, z: 0 }, size: { x: 6.6, y: 1, z: 6.6 }, material: 'porcelain' },
      { id: 'f15_n', kind: 'floor', position: { x: 0, y: -0.5, z: -9.2 }, size: { x: 10.0, y: 1, z: 7.4 }, material: 'porcelain' },
    ],
    rotatingPlatforms: [
      { id: 'rot_15_a', position: { x: 0, y: -0.22, z: 0 }, size: { x: 11.4, y: 0.44, z: 3.2 }, angularSpeed: 0.48, color: '#38BDF8' },
      { id: 'rot_15_b', position: { x: 0, y: -0.24, z: 0 }, size: { x: 3.2, y: 0.44, z: 11.4 }, angularSpeed: 0.48, color: '#818CF8' },
    ],
    plates: [
      { id: 'plate_15_tp', position: { x: 5.8, y: 0, z: 8.2 }, size: 2.2, label: 'Warp Power', color: '#818CF8' },
    ],
    teleporters: [
      { id: 'tp_15_a', position: { x: -6.2, y: 0, z: 8.2 }, targetId: 'tp_15_b', color: '#818CF8', condition: { op: 'SIGNAL', targetId: 'plate_15_tp' } },
      { id: 'tp_15_b', position: { x: -10.5, y: 0, z: -0.6 }, targetId: 'tp_15_a', color: '#818CF8' },
    ],
    switches: [
      { id: 'sw_15_w', kind: 'toggle', position: { x: -12.6, y: 0, z: -3.4 }, label: 'Prism Toggle', color: '#818CF8' },
    ],
    items: [
      { id: 'cube_15', kind: 'energy_cube', position: { x: 2.6, y: 0.5, z: 8.6 }, label: 'East Prism Cube' },
    ],
    receivers: [
      { id: 'rec_15_e', position: { x: 9.6, y: 0, z: 0 }, label: 'East Receiver', color: '#38BDF8' },
    ],
    wires: [
      { fromId: 'plate_15_tp', toId: 'tp_15_a', color: '#818CF8' },
      { fromId: 'sw_15_w', toId: 'exit_15', color: '#818CF8' },
      { fromId: 'rec_15_e', toId: 'exit_15', color: '#38BDF8' },
    ],
  }),

  // =========================================================================
  // LEVEL 16 — TWIN REFINERS (World 07: The Chrono Foundry)
  // =========================================================================
  baseLevel({
    id: 'lvl_16_twin_refiners',
    number: 16,
    name: 'Twin Refiners',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Foundry 01 · Dual-Processor Automation',
    objective: 'Power BOTH parallel Processor Machines and deliver their two Refined Cores to the vault receivers.',
    optionalObjective: 'Finish with zero timeline conflicts.',
    hints: [
      'A starter Raw Module rides automatically along BOTH the West and East conveyor lines!',
      'Echo 01 holds the West Refiner Plate, Echo 02 holds the East Refiner Plate (or uses the toggle & single core handoff).',
      'Grab the golden Refined Cores from each processor output and insert them into Bay W and Bay E.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 10.6 },
    exit: {
      id: 'exit_16',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['rec_16_w', 'rec_16_e'] },
    },
    blocks: [
      { id: 'f16', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 28, y: 1, z: 27 }, material: 'metal' },
      { id: 'g16_l', kind: 'glass', position: { x: -8.0, y: 2.1, z: -8.8 }, size: { x: 12.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'g16_r', kind: 'glass', position: { x: 8.0, y: 2.1, z: -8.8 }, size: { x: 12.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 's16_w', kind: 'wall', position: { x: -7.5, y: 0.55, z: -4.4 }, size: { x: 2.6, y: 1.1, z: 0.45 }, material: 'dark' },
      { id: 's16_e', kind: 'wall', position: { x: 7.5, y: 0.55, z: -4.4 }, size: { x: 2.6, y: 1.1, z: 0.45 }, material: 'dark' },
      { id: 'a16', kind: 'accent', position: { x: 0, y: 5.0, z: -12.8 }, size: { x: 18, y: 0.16, z: 0.16 }, emissive: '#F59E0B' },
    ],
    plates: [
      { id: 'plate_16_w', position: { x: -3.2, y: 0, z: 1.0 }, size: 2.2, label: 'West Power', color: '#F59E0B' },
      { id: 'plate_16_e', position: { x: 3.2, y: 0, z: 1.0 }, size: 2.2, label: 'East Power', color: '#22D3EE' },
    ],
    conveyors: [
      { id: 'conv_16_w', position: { x: -7.5, y: -0.05, z: 5.5 }, size: { x: 2.2, y: 0.25, z: 6.4 }, direction: { x: 0, z: -1 }, speed: 3.0 },
      { id: 'conv_16_e', position: { x: 7.5, y: -0.05, z: 5.5 }, size: { x: 2.2, y: 0.25, z: 6.4 }, direction: { x: 0, z: -1 }, speed: 3.0 },
    ],
    processors: [
      {
        id: 'proc_16_w',
        position: { x: -7.5, y: 0, z: 1.0 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 0, y: 0.65, z: -2.4 },
        processSeconds: 2.2,
        powerCondition: { op: 'SIGNAL', targetId: 'plate_16_w' },
        label: 'West Refiner',
      },
      {
        id: 'proc_16_e',
        position: { x: 7.5, y: 0, z: 1.0 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 0, y: 0.65, z: -2.4 },
        processSeconds: 2.2,
        powerCondition: { op: 'SIGNAL', targetId: 'plate_16_e' },
        label: 'East Refiner',
      },
    ],
    items: [
      { id: 'raw_16_w', kind: 'raw_material', position: { x: -7.5, y: 0.65, z: 7.6 }, label: 'Raw West' },
      { id: 'raw_16_e', kind: 'raw_material', position: { x: 7.5, y: 0.65, z: 7.6 }, label: 'Raw East' },
    ],
    receivers: [
      { id: 'rec_16_w', position: { x: -3.6, y: 0, z: -6.2 }, accepts: ['refined_core'], label: 'Bay W', color: '#F59E0B' },
      { id: 'rec_16_e', position: { x: 3.6, y: 0, z: -6.2 }, accepts: ['refined_core'], label: 'Bay E', color: '#22D3EE' },
    ],
    doors: [
      { id: 'door_16', position: { x: 0, y: 1.95, z: -8.8 }, size: { x: 4.0, y: 3.9, z: 0.45 }, condition: { op: 'AND', inputs: ['rec_16_w', 'rec_16_e'] }, color: '#F59E0B' },
    ],
    terminals: [
      {
        id: 'term_16',
        position: { x: 0, y: 0, z: 6.5 },
        rotationY: 0,
        code: 'LOG 016',
        title: 'Heart of Bronze',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'The Chrono Foundry forged the ring-anchors holding this entire pocket-minute intact.',
          'Run both refineries concurrently—your echoes were built for industry.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_16_w', toId: 'proc_16_w', color: '#F59E0B' },
      { fromId: 'plate_16_e', toId: 'proc_16_e', color: '#22D3EE' },
      { fromId: 'rec_16_w', toId: 'door_16', color: '#F59E0B' },
      { fromId: 'rec_16_e', toId: 'door_16', color: '#22D3EE' },
    ],
  }),

  // =========================================================================
  // LEVEL 17 — SPLIT RELAY (World 07: The Chrono Foundry)
  // =========================================================================
  baseLevel({
    id: 'lvl_17_split_relay',
    number: 17,
    name: 'Split Relay',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Foundry 02 · Twin Bridges & Sequence',
    objective: 'Extend West & East light bridges, fill both island sockets, and fire switches 1 → 2 in exact order.',
    optionalObjective: 'Clear with 3 Afterimages.',
    hints: [
      'Hold Bridge W and Bridge E plates using Echo 01 and Echo 02 (or crates!).',
      'Trigger Alpha (1) on the West bank BEFORE Beta (2) on the East bank.',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_17',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['rec_17_w', 'rec_17_e', 'gate_seq_17'] },
    },
    blocks: [
      { id: 'f17_s', kind: 'floor', position: { x: 0, y: -0.5, z: 7.4 }, size: { x: 24, y: 1, z: 9.2 }, material: 'metal' },
      { id: 'f17_n', kind: 'floor', position: { x: 0, y: -0.5, z: -8.2 }, size: { x: 24, y: 1, z: 9.8 }, material: 'metal' },
    ],
    plates: [
      { id: 'plate_17_w', position: { x: -9.8, y: 0, z: 5.5 }, size: 2.2, label: 'West Bridge', color: '#F59E0B' },
      { id: 'plate_17_e', position: { x: 9.8, y: 0, z: 5.5 }, size: 2.2, label: 'East Bridge', color: '#22D3EE' },
    ],
    bridges: [
      { id: 'br_17_w', position: { x: -5.2, y: -0.22, z: -0.3 }, size: { x: 3.8, y: 0.44, z: 6.4 }, condition: { op: 'SIGNAL', targetId: 'plate_17_w' }, color: '#F59E0B' },
      { id: 'br_17_e', position: { x: 5.2, y: -0.22, z: -0.3 }, size: { x: 3.8, y: 0.44, z: 6.4 }, condition: { op: 'SIGNAL', targetId: 'plate_17_e' }, color: '#22D3EE' },
    ],
    items: [
      { id: 'cube_17_w', kind: 'energy_cube', position: { x: -5.2, y: 0.5, z: 8.4 }, label: 'Cube W' },
      { id: 'cube_17_e', kind: 'energy_cube', position: { x: 5.2, y: 0.5, z: 8.4 }, label: 'Cube E' },
    ],
    receivers: [
      { id: 'rec_17_w', position: { x: -5.2, y: 0, z: -6.8 }, label: 'Socket W', color: '#F59E0B' },
      { id: 'rec_17_e', position: { x: 5.2, y: 0, z: -6.8 }, label: 'Socket E', color: '#22D3EE' },
    ],
    switches: [
      { id: 'sw_17_1', kind: 'timed', position: { x: -8.8, y: 0, z: -6.8 }, durationSeconds: 28, label: '1 · ALPHA', color: '#F59E0B' },
      { id: 'sw_17_2', kind: 'timed', position: { x: 8.8, y: 0, z: -6.8 }, durationSeconds: 28, label: '2 · BETA', color: '#34D399' },
    ],
    logicGates: [
      { id: 'gate_seq_17', label: '1→2', condition: { op: 'SEQUENTIAL', inputs: ['sw_17_1', 'sw_17_2'] } },
    ],
    wires: [
      { fromId: 'plate_17_w', toId: 'br_17_w', color: '#F59E0B' },
      { fromId: 'plate_17_e', toId: 'br_17_e', color: '#22D3EE' },
      { fromId: 'rec_17_w', toId: 'exit_17', color: '#F59E0B' },
      { fromId: 'rec_17_e', toId: 'exit_17', color: '#22D3EE' },
    ],
  }),

  // =========================================================================
  // LEVEL 18 — SKYLINE EXPANSION (World 07: The Chrono Foundry)
  // =========================================================================
  baseLevel({
    id: 'lvl_18_skyline_expansion',
    number: 18,
    name: 'Skyline Expansion',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Foundry 03 · 4-Socket Citadel',
    objective: 'Construct the bridge span plus all three monuments (Solar Spire, Hydro Dome, Chrono Tower) inside one loop.',
    optionalObjective: 'Watch the four-piece foundry skyline rise in Replay Theatre.',
    hints: [
      'Use the starter cube near spawn to build Bridge Span 1 straight across the north gap.',
      'Hold the west Dispenser Plate to auto-spawn Energy Cubes, and refine one Raw Module in the east Refiner for the Chrono Tower!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 5,
    parSeconds: 44,
    spawn: { x: 0, y: 0, z: 11.2 },
    exit: {
      id: 'exit_18',
      position: { x: 0, y: 0, z: -13.6 },
      condition: { op: 'AND', inputs: ['sk_18_br', 'sk_18_sol', 'sk_18_hyd', 'sk_18_chr'] },
    },
    blocks: [
      { id: 'f18_s', kind: 'floor', position: { x: 0, y: -0.6, z: 7.4 }, size: { x: 26, y: 1.2, z: 10.6 }, material: 'metal' },
      { id: 'f18_n', kind: 'floor', position: { x: 0, y: -0.6, z: -9.8 }, size: { x: 24, y: 1.2, z: 10.8 }, material: 'obsidian' },
    ],
    plates: [
      { id: 'plate_18_gen', position: { x: -9.8, y: 0, z: 5.5 }, size: 2.2, label: 'Cube Dispenser', color: '#22D3EE' },
    ],
    generators: [
      {
        id: 'gen_18',
        position: { x: -9.8, y: 0, z: 9.2 },
        spawnOffset: { x: 2.1, y: 0.65, z: 0 },
        itemKind: 'energy_cube',
        maxSpawn: 4,
        cooldownSeconds: 1.6,
        autoSpawn: true,
        condition: { op: 'SIGNAL', targetId: 'plate_18_gen' },
        label: 'Energy Cube',
      },
    ],
    switches: [
      { id: 'sw_18_proc', kind: 'toggle', position: { x: 9.8, y: 0, z: 6.2 }, label: 'Refiner Power', color: '#F59E0B', initialState: true },
    ],
    processors: [
      {
        id: 'proc_18',
        position: { x: 6.8, y: 0, z: 6.2 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 0, y: 0.65, z: -2.2 },
        processSeconds: 2.0,
        powerCondition: { op: 'SIGNAL', targetId: 'sw_18_proc' },
        label: 'Tower Refiner',
      },
    ],
    items: [
      { id: 'cube_18_br', kind: 'energy_cube', position: { x: -2.5, y: 0.5, z: 8.0 }, label: 'Span Cube' },
      { id: 'raw_18', kind: 'raw_material', position: { x: 6.8, y: 0.65, z: 9.2 }, label: 'Raw Spire Core' },
    ],
    sockets: [
      {
        id: 'sk_18_br',
        position: { x: 0, y: 0, z: 2.1 },
        accepts: ['energy_cube'],
        structureKind: 'bridge_segment',
        structureOffset: { x: 0, y: -0.22, z: -3.3 },
        structureSize: { x: 5.2, y: 0.44, z: 6.8 },
        label: 'Bridge Span',
        color: '#F59E0B',
      },
      { id: 'sk_18_sol', position: { x: -7.2, y: 0, z: -8.2 }, accepts: ['energy_cube', 'refined_core'], structureKind: 'solar_spire', label: 'Solar Spire', color: '#22D3EE' },
      { id: 'sk_18_chr', position: { x: 0, y: 0, z: -8.2 }, accepts: ['refined_core'], structureKind: 'chrono_tower', label: 'Chrono Tower', color: '#F59E0B' },
      { id: 'sk_18_hyd', position: { x: 7.2, y: 0, z: -8.2 }, accepts: ['energy_cube', 'refined_core'], structureKind: 'hydro_dome', label: 'Hydro Dome', color: '#34D399' },
    ],
    wires: [
      { fromId: 'plate_18_gen', toId: 'gen_18', color: '#22D3EE' },
      { fromId: 'sw_18_proc', toId: 'proc_18', color: '#F59E0B' },
      { fromId: 'sk_18_sol', toId: 'exit_18', color: '#22D3EE' },
      { fromId: 'sk_18_chr', toId: 'exit_18', color: '#F59E0B' },
      { fromId: 'sk_18_hyd', toId: 'exit_18', color: '#34D399' },
    ],
  }),

  // =========================================================================
  // LEVEL 19 — HARMONIC CASCADE (World 07: The Chrono Foundry)
  // =========================================================================
  baseLevel({
    id: 'lvl_19_harmonic_cascade',
    number: 19,
    name: 'Harmonic Cascade',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Foundry 04 · Triple Simultaneous Sync',
    objective: 'Synchronize all 3 Foundry plates simultaneously (within 2.5s), lower the barrier, and ascend the lift.',
    optionalObjective: 'Fine-tune echo start delays in the Timeline Editor (Q) to lock all three plates on the same beat.',
    hints: [
      'Assign West, Center, and East resonance plates to 3 Afterimages.',
      'Step onto your final loop, trigger the Timed Switch (28s) to start the north lift, and ascend to the Foundry Crown!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 34,
    spawn: { x: 0, y: 0, z: 10.6 },
    exit: {
      id: 'exit_19',
      position: { x: 0, y: 2.8, z: -13.4 },
      condition: { op: 'AND', inputs: ['gate_tri_19', 'sw_19_lift'] },
    },
    blocks: [
      { id: 'f19_m', kind: 'floor', position: { x: 0, y: -0.6, z: 2.0 }, size: { x: 26, y: 1.2, z: 20.0 }, material: 'metal' },
      { id: 'f19_u', kind: 'platform', position: { x: 0, y: 1.4, z: -13.2 }, size: { x: 16, y: 2.8, z: 5.6 }, material: 'obsidian' },
    ],
    plates: [
      { id: 'p19_a', position: { x: -8.8, y: 0, z: 4.5 }, size: 2.3, label: 'Triad I', color: '#F59E0B' },
      { id: 'p19_b', position: { x: 0, y: 0, z: 1.5 }, size: 2.3, label: 'Triad II', color: '#22D3EE' },
      { id: 'p19_c', position: { x: 8.8, y: 0, z: 4.5 }, size: 2.3, label: 'Triad III', color: '#F472B6' },
    ],
    switches: [
      { id: 'sw_19_lift', kind: 'timed', position: { x: 0, y: 0, z: -5.2 }, durationSeconds: 28, label: 'Crown Lift (28s)', color: '#34D399' },
    ],
    movingPlatforms: [
      {
        id: 'lift_19',
        start: { x: 0, y: -0.22, z: -9.2 },
        end: { x: 0, y: 2.58, z: -9.2 },
        size: { x: 4.2, y: 0.44, z: 2.6 },
        speed: 2.6,
        pauseSeconds: 2.0,
        mode: 'pingpong',
        condition: { op: 'SIGNAL', targetId: 'sw_19_lift' },
        color: '#34D399',
      },
    ],
    logicGates: [
      { id: 'gate_tri_19', label: 'Triad Sync (2.5s)', condition: { op: 'SIMULTANEOUS', inputs: ['p19_a', 'p19_b', 'p19_c'], windowSeconds: 2.5 } },
    ],
    wires: [
      { fromId: 'p19_a', toId: 'exit_19', color: '#F59E0B' },
      { fromId: 'p19_b', toId: 'exit_19', color: '#22D3EE' },
      { fromId: 'p19_c', toId: 'exit_19', color: '#F472B6' },
      { fromId: 'sw_19_lift', toId: 'lift_19', color: '#34D399' },
    ],
  }),

  // =========================================================================
  // LEVEL 20 — SECOND SIXTY-ONE (World 07: The Chrono Foundry — Expansion Finale)
  // =========================================================================
  baseLevel({
    id: 'lvl_20_second_sixty_one',
    number: 20,
    name: 'Second Sixty-One',
    worldId: 'foundry',
    worldName: 'The Chrono Foundry',
    subtitle: 'Foundry 05 · Grand Symphony Finale',
    objective: 'Power the twin void bridge, refine the Sovereign Core, raise the summit elevator, and activate the warp seal.',
    optionalObjective: 'Conduct 4 harmonized Afterimages across every discipline in AFTERIMAGE.',
    hints: [
      'Echo 01 holds the West Bridge Plate; Echo 02 holds the East Bridge Plate (this also powers the Quantum Warp Pad!).',
      'Echo 03 warps to the isolated East Pod to flip the Sovereign Toggle switch.',
      'Echo 04 refines the Raw Module in the south Refiner and delivers the Refined Core to the north Chrono Tower socket — then ride the final elevator yourself!',
    ],
    parTimelines: 4,
    maxTimelinesTwoStar: 6,
    parSeconds: 48,
    spawn: { x: 0, y: 0, z: 12.0 },
    exit: {
      id: 'exit_20',
      position: { x: 0, y: 2.6, z: -17.0 },
      condition: { op: 'AND', inputs: ['plate_20_w', 'plate_20_e', 'sw_20_pod', 'sock_20_crown'] },
    },
    cameraPreset: { yaw: 0, pitch: 0.42, distance: 10.8 },
    blocks: [
      // South staging hall (z: 4.5..15.0)
      { id: 'f20_s', kind: 'floor', position: { x: 0, y: -0.6, z: 9.75 }, size: { x: 26, y: 1.2, z: 10.5 }, material: 'metal' },
      // Middle nexus (z: -10.0..-2.0)
      { id: 'f20_m', kind: 'floor', position: { x: 0, y: -0.6, z: -6.0 }, size: { x: 22, y: 1.2, z: 8.0 }, material: 'obsidian' },
      // Isolated East quantum pod
      { id: 'f20_pod', kind: 'floor', position: { x: 17.0, y: -0.6, z: -6.0 }, size: { x: 6.0, y: 1.2, z: 6.0 }, material: 'obsidian' },
      // Elevated summit (top y = 2.6, z: -20.0..-13.0)
      { id: 'f20_n', kind: 'platform', position: { x: 0, y: 1.3, z: -16.5 }, size: { x: 16, y: 2.6, z: 7.0 }, material: 'porcelain' },
      // Grand bronze & gold foundry arches
      { id: 'p20_l', kind: 'pillar', position: { x: -6.8, y: 5.8, z: -19.2 }, size: { x: 1.1, y: 6.8, z: 1.1 }, material: 'obsidian' },
      { id: 'p20_r', kind: 'pillar', position: { x: 6.8, y: 5.8, z: -19.2 }, size: { x: 1.1, y: 6.8, z: 1.1 }, material: 'obsidian' },
      { id: 'p20_t', kind: 'arch', position: { x: 0, y: 9.2, z: -19.2 }, size: { x: 14.8, y: 0.75, z: 1.1 }, material: 'gold' },
      { id: 'a20_1', kind: 'accent', position: { x: 0, y: 8.7, z: -19.2 }, size: { x: 12, y: 0.18, z: 0.18 }, emissive: '#F59E0B' },
    ],
    plates: [
      { id: 'plate_20_w', position: { x: -9.2, y: 0, z: 7.5 }, size: 2.3, label: 'West Anchor', color: '#F59E0B' },
      { id: 'plate_20_e', position: { x: 9.2, y: 0, z: 7.5 }, size: 2.3, label: 'East Anchor', color: '#22D3EE' },
    ],
    bridges: [
      { id: 'br_20', position: { x: 0, y: -0.22, z: 1.25 }, size: { x: 4.8, y: 0.44, z: 6.8 }, condition: { op: 'AND', inputs: ['plate_20_w', 'plate_20_e'] }, color: '#F59E0B' },
    ],
    teleporters: [
      { id: 'tp_20_in', position: { x: 7.8, y: 0, z: 11.8 }, targetId: 'tp_20_out', color: '#22D3EE', condition: { op: 'SIGNAL', targetId: 'plate_20_e' } },
      { id: 'tp_20_out', position: { x: 16.0, y: 0, z: -4.8 }, targetId: 'tp_20_in', color: '#22D3EE' },
    ],
    switches: [
      { id: 'sw_20_pod', kind: 'toggle', position: { x: 18.0, y: 0, z: -7.2 }, label: 'Sovereign Seal', color: '#22D3EE' },
    ],
    processors: [
      {
        id: 'proc_20',
        position: { x: -4.8, y: 0, z: 9.8 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 0, y: 0.65, z: -2.2 },
        processSeconds: 2.0,
        powerCondition: { op: 'SIGNAL', targetId: 'plate_20_w' },
        label: 'Sovereign Refiner',
      },
    ],
    items: [
      { id: 'raw_20', kind: 'raw_material', position: { x: -4.8, y: 0.65, z: 12.6 }, label: 'Raw Sovereign' },
    ],
    sockets: [
      { id: 'sock_20_crown', position: { x: -5.8, y: 0, z: -6.0 }, accepts: ['refined_core'], structureKind: 'chrono_tower', label: 'Sovereign Tower', color: '#F59E0B' },
    ],
    movingPlatforms: [
      {
        id: 'lift_20',
        start: { x: 0, y: -0.22, z: -11.5 },
        end: { x: 0, y: 2.38, z: -11.5 },
        size: { x: 4.4, y: 0.44, z: 3.1 },
        speed: 2.8,
        pauseSeconds: 2.0,
        mode: 'pingpong',
        condition: { op: 'SIGNAL', targetId: 'sock_20_crown' },
        color: '#F59E0B',
      },
    ],
    terminals: [
      {
        id: 'term_20',
        position: { x: 5.8, y: 0, z: -6.0 },
        rotationY: -0.4,
        code: 'EPILOGUE 061',
        title: 'Beyond the Loop',
        speaker: 'ARCHITECT-001 & AURA',
        lines: [
          'Every timeline you refined, delayed, silenced, and aligned stands as proof that cooperation begins within.',
          'The sixty-second wall is gone. The foundry hums forward into open time. Thank you for playing AFTERIMAGE.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_20_w', toId: 'br_20', color: '#F59E0B' },
      { fromId: 'plate_20_e', toId: 'br_20', color: '#22D3EE' },
      { fromId: 'plate_20_w', toId: 'proc_20', color: '#F59E0B' },
      { fromId: 'plate_20_e', toId: 'tp_20_in', color: '#22D3EE' },
      { fromId: 'sock_20_crown', toId: 'lift_20', color: '#F59E0B' },
      { fromId: 'sw_20_pod', toId: 'exit_20', color: '#22D3EE' },
    ],
    auraBeats: [
      {
        id: 'b20_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Final Foundry chamber. Every skill across twenty chambers converges here.',
      },
      {
        id: 'b20_done',
        trigger: 'complete',
        speaker: 'AURA',
        text: 'Horizon unlocked. All twenty chambers synchronized. Welcome to open time, Infinite Entity.',
      },
    ],
  }),
];
