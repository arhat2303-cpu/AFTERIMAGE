import type { LevelDefinition } from '@/game/core/types';
import { baseLevel } from './schema';

/**
 * Chapter II — Beyond the Loop (Part B: Chambers 31–40)
 * - World VIII: The Quantum Mirage (Chambers 31–32)
 * - World IX: The Fractured Archive (Chambers 33–36)
 * - World X: The Temporal Frontier (Chambers 37–40 — Finale: The Nexus Beyond)
 */
export const CHAPTER_TWO_PART_B: LevelDefinition[] = [
  // =========================================================================
  // CHAMBER 31 — PARALLEL PATHWAYS (World VIII: The Quantum Mirage · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_31_parallel_pathways',
    number: 31,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Parallel Pathways',
    worldId: 'quantum_mirage',
    worldName: 'The Quantum Mirage',
    subtitle: 'Chapter II · Mirage 03 · Twin Mirrored Realms',
    objective: 'Split across Cyan Realm (West) and Magenta Realm (East) using the quantum teleporter so actions in each chamber unlock the other.',
    optionalObjective: 'Synchronize both parallel chambers in 2 timelines.',
    hints: [
      'A full-height holographic glass divider splits the room into two parallel chambers: West (Cyan) and East (Magenta).',
      'Echo 01 holds the Cyan Plate in West Realm to solidify the Magenta phase bridge inside East Realm.',
      'Step through the south Rift Teleporter into East Realm, press the Magenta Switch (opening West’s gate), grab the parallel lock, and unlock the portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 34,
    spawn: { x: -5.6, y: 0, z: 9.2 },
    exit: {
      id: 'exit_31',
      position: { x: -5.6, y: 0, z: -10.2 },
      condition: { op: 'AND', inputs: ['plate_31_w', 'sw_31_e'] },
    },
    blocks: [
      // West (Cyan) parallel chamber
      { id: 'f31_ws', kind: 'floor', position: { x: -5.8, y: -0.5, z: 5.5 }, size: { x: 9.6, y: 1, z: 11 }, material: 'obsidian' },
      { id: 'f31_wn', kind: 'floor', position: { x: -5.8, y: -0.5, z: -7.5 }, size: { x: 9.6, y: 1, z: 9 }, material: 'obsidian' },
      // East (Magenta) parallel chamber
      { id: 'f31_es', kind: 'floor', position: { x: 5.8, y: -0.5, z: 5.5 }, size: { x: 9.6, y: 1, z: 11 }, material: 'obsidian' },
      { id: 'f31_en', kind: 'floor', position: { x: 5.8, y: -0.5, z: -7.5 }, size: { x: 9.6, y: 1, z: 9 }, material: 'obsidian' },
      // Central translucent divider separating both parallel states
      { id: 'w31_div', kind: 'glass', position: { x: 0, y: 2.6, z: 0 }, size: { x: 0.35, y: 5.2, z: 24 }, material: 'glass' },
      { id: 'a31_c', kind: 'accent', position: { x: -5.8, y: 0.08, z: 0 }, size: { x: 8.8, y: 0.12, z: 0.14 }, emissive: '#06B6D4' },
      { id: 'a31_m', kind: 'accent', position: { x: 5.8, y: 0.08, z: 0 }, size: { x: 8.8, y: 0.12, z: 0.14 }, emissive: '#EC4899' },
    ],
    teleporters: [
      { id: 'tp_31_w', position: { x: -2.4, y: 0, z: 8.2 }, targetId: 'tp_31_e', color: '#06B6D4' },
      { id: 'tp_31_e', position: { x: 2.4, y: 0, z: 8.2 }, targetId: 'tp_31_w', color: '#EC4899' },
    ],
    plates: [
      { id: 'plate_31_w', position: { x: -7.6, y: 0, z: 3.2 }, size: 2.3, label: 'Cyan Bridge Plate', color: '#06B6D4' },
    ],
    switches: [
      { id: 'sw_31_e', position: { x: 5.8, y: 0, z: -6.8 }, kind: 'toggle', label: 'Magenta Relay', color: '#EC4899' },
    ],
    phaseBlocks: [
      // West plate builds East bridge
      {
        id: 'pb_31_ebr',
        position: { x: 5.8, y: -0.25, z: -1.5 },
        size: { x: 4.4, y: 0.5, z: 4.0 },
        phaseGroup: 'B',
        condition: { op: 'SIGNAL', targetId: 'plate_31_w' },
        color: '#EC4899',
      },
      // East switch builds West bridge
      {
        id: 'pb_31_wbr',
        position: { x: -5.8, y: -0.25, z: -1.5 },
        size: { x: 4.4, y: 0.5, z: 4.0 },
        phaseGroup: 'A',
        condition: { op: 'SIGNAL', targetId: 'sw_31_e' },
        color: '#06B6D4',
      },
    ],
    wires: [
      { fromId: 'plate_31_w', toId: 'pb_31_ebr', color: '#06B6D4' },
      { fromId: 'sw_31_e', toId: 'pb_31_wbr', color: '#EC4899' },
      { fromId: 'plate_31_w', toId: 'exit_31', color: '#06B6D4' },
      { fromId: 'sw_31_e', toId: 'exit_31', color: '#EC4899' },
    ],
  }),

  // =========================================================================
  // CHAMBER 32 — QUANTUM ENTANGLEMENT (World VIII Climax · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_32_quantum_entanglement',
    number: 32,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Quantum Entanglement',
    worldId: 'quantum_mirage',
    worldName: 'The Quantum Mirage',
    subtitle: 'Chapter II · Mirage 04 · Sliding Mirror Convergence',
    objective: 'Slide the powered Mirror S into the beam line while aligning the phase gate and both rotating mirrors.',
    optionalObjective: 'Finish World VIII in 2 timelines.',
    hints: [
      'Hold the West Rail Plate so Mirror S slides from (-6, -2) to (0, -2), intercepting the Cyan beam shooting north from (0, 7).',
      'Mirror S is fixed at 135° (-Z → +X) and bounces the cyan laser straight into Mirror E at (6, -2).',
      'Rotate Mirror E to 135° (+X → -Z) to strike Receiver Cyan at (6, -8) — wait: flip the Phase Switch so the magenta beam isn’t blocked by the solid Phase Wall!',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_32',
      position: { x: 0, y: 0, z: -11.0 },
      condition: { op: 'AND', inputs: ['brec_32_c', 'brec_32_m'] },
    },
    blocks: [
      { id: 'f32', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'obsidian' },
      { id: 'a32_1', kind: 'accent', position: { x: 0, y: 0.08, z: -2 }, size: { x: 16, y: 0.1, z: 0.12 }, emissive: '#06B6D4' },
      { id: 'a32_2', kind: 'accent', position: { x: -6, y: 0.08, z: -5 }, size: { x: 0.12, y: 0.1, z: 10 }, emissive: '#EC4899' },
    ],
    plates: [
      { id: 'plate_32_rail', position: { x: -7.8, y: 0, z: 5.5 }, size: 2.3, label: 'Mirror Rail Plate', color: '#06B6D4' },
    ],
    switches: [
      { id: 'sw_32_phase', position: { x: 7.5, y: 0, z: 5.5 }, kind: 'toggle', label: 'Phase Shutter', color: '#EC4899' },
    ],
    beamEmitters: [
      { id: 'em_32_c', position: { x: 0, y: 0, z: 6.5 }, direction: { x: 0, z: -1 }, color: '#06B6D4' },
      { id: 'em_32_m', position: { x: -9.5, y: 0, z: -5.5 }, direction: { x: 1, z: 0 }, color: '#EC4899' },
    ],
    mirrors: [
      // Sliding mirror starts at (-4.5, -2) out of the x=0 beam; slides to (0, -2) when plate_32_rail is pressed!
      {
        id: 'mir_32_slide',
        position: { x: -4.5, y: 0, z: -2 },
        slideEnd: { x: 0, y: 0, z: -2 },
        slideSpeed: 5.2,
        slideCondition: { op: 'SIGNAL', targetId: 'plate_32_rail' },
        initialAngleIndex: 1, // 135° (-Z -> +X)
        rotatable: false,
        label: 'Rail Mirror S',
        color: '#06B6D4',
      },
      // Needs 135° (+X -> -Z), starts at 45° (index 0) => 1 rotate!
      { id: 'mir_32_e', position: { x: 6, y: 0, z: -2 }, initialAngleIndex: 0, label: 'Mirror E', color: '#06B6D4' },
      // Magenta hits (-3.5, -5.5) going +X -> needs 135° (+X -> -Z), starts at 0 (45°) => 1 rotate!
      { id: 'mir_32_m', position: { x: -3.5, y: 0, z: -5.5 }, initialAngleIndex: 0, label: 'Mirror M', color: '#EC4899' },
    ],
    phaseBlocks: [
      // Blocks magenta beam between -9.5 and -3.5 while sw_32_phase is OFF
      {
        id: 'pb_32_shutter',
        position: { x: -6.5, y: 1.4, z: -5.5 },
        size: { x: 0.45, y: 2.8, z: 3.2 },
        phaseGroup: 'A',
        condition: { op: 'NOT', targetId: 'sw_32_phase' },
        color: '#EC4899',
      },
    ],
    beamReceivers: [
      { id: 'brec_32_c', position: { x: 6, y: 0, z: -8.5 }, color: '#06B6D4', label: 'Cyan Node' },
      { id: 'brec_32_m', position: { x: -3.5, y: 0, z: -9.5 }, color: '#EC4899', label: 'Magenta Node' },
    ],
    wires: [
      { fromId: 'plate_32_rail', toId: 'mir_32_slide', color: '#06B6D4' },
      { fromId: 'sw_32_phase', toId: 'pb_32_shutter', color: '#EC4899' },
      { fromId: 'brec_32_c', toId: 'exit_32', color: '#06B6D4' },
      { fromId: 'brec_32_m', toId: 'exit_32', color: '#EC4899' },
    ],
  }),

  // =========================================================================
  // CHAMBER 33 — LOST MEMORY (World IX: The Fractured Archive · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_33_lost_memory',
    number: 33,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Lost Memory',
    worldId: 'fractured_archive',
    worldName: 'The Fractured Archive',
    subtitle: 'Chapter II · Archive 01 · Fragment Recovery',
    objective: 'Recover three floating emerald Memory Fragments from the digital ruins and deposit them into the Archive Reliquaries.',
    optionalObjective: 'Restore all three memories using 2 timelines.',
    hints: [
      'Fragment West and Fragment East rest in gated alcoves opened by opposite floor pressure plates.',
      'Fragment Center rests beyond the archive courtyard.',
      'Deposit all three emerald crystals into the three north Reliquary sockets to restore the fractured exit bridge.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 40,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_33',
      position: { x: 0, y: 0, z: -11.2 },
      condition: { op: 'AND', inputs: ['rec_33_1', 'rec_33_2', 'rec_33_3'] },
    },
    blocks: [
      { id: 'f33', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'obsidian' },
      { id: 'w33_wl', kind: 'wall', position: { x: -8.0, y: 1.9, z: 4.5 }, size: { x: 5.5, y: 3.8, z: 0.45 }, material: 'obsidian' },
      { id: 'w33_el', kind: 'wall', position: { x: 8.0, y: 1.9, z: 4.5 }, size: { x: 5.5, y: 3.8, z: 0.45 }, material: 'obsidian' },
      { id: 'p33_1', kind: 'pillar', position: { x: -4.2, y: 3.2, z: -9.5 }, size: { x: 1.0, y: 6.4, z: 1.0 }, material: 'metal' },
      { id: 'p33_2', kind: 'pillar', position: { x: 4.2, y: 3.2, z: -9.5 }, size: { x: 1.0, y: 6.4, z: 1.0 }, material: 'metal' },
      { id: 'a33_1', kind: 'accent', position: { x: 0, y: 0.08, z: -5.8 }, size: { x: 16, y: 0.12, z: 0.14 }, emissive: '#10B981' },
    ],
    items: [
      { id: 'mem_33_1', kind: 'memory_fragment', position: { x: -8.6, y: 0.55, z: 1.2 }, label: 'Memory Shard I' },
      { id: 'mem_33_2', kind: 'memory_fragment', position: { x: 0, y: 0.55, z: 2.2 }, label: 'Memory Shard II' },
      { id: 'mem_33_3', kind: 'memory_fragment', position: { x: 8.6, y: 0.55, z: 1.2 }, label: 'Memory Shard III' },
    ],
    receivers: [
      { id: 'rec_33_1', position: { x: -5.2, y: 0, z: -6.2 }, accepts: ['memory_fragment'], label: 'Reliquary I', color: '#10B981' },
      { id: 'rec_33_2', position: { x: 0, y: 0, z: -6.2 }, accepts: ['memory_fragment'], label: 'Reliquary II', color: '#2DD4BF' },
      { id: 'rec_33_3', position: { x: 5.2, y: 0, z: -6.2 }, accepts: ['memory_fragment'], label: 'Reliquary III', color: '#34D399' },
    ],
    switches: [
      { id: 'sw_33_w', position: { x: 4.2, y: 0, z: 7.2 }, kind: 'toggle', label: 'West Alcove Seal', color: '#10B981' },
      { id: 'sw_33_e', position: { x: -4.2, y: 0, z: 7.2 }, kind: 'toggle', label: 'East Alcove Seal', color: '#2DD4BF' },
    ],
    barriers: [
      { id: 'bar_33_w', position: { x: -5.4, y: 1.9, z: 1.6 }, size: { x: 0.35, y: 3.8, z: 5.8 }, deactivateCondition: { op: 'SIGNAL', targetId: 'sw_33_w' }, color: '#10B981' },
      { id: 'bar_33_e', position: { x: 5.4, y: 1.9, z: 1.6 }, size: { x: 0.35, y: 3.8, z: 5.8 }, deactivateCondition: { op: 'SIGNAL', targetId: 'sw_33_e' }, color: '#2DD4BF' },
    ],
    terminals: [
      {
        id: 'term_33',
        code: 'AURA-33',
        title: 'Echoes of Before',
        speaker: 'AURA',
        lines: ['Long before the first loop closed, architects stored entire worlds inside emerald memory crystals. Gather what survived.'],
        position: { x: -9.2, y: 0, z: 9.2 },
        rotationY: 0.6,
      },
    ],
    wires: [
      { fromId: 'sw_33_w', toId: 'bar_33_w', color: '#10B981' },
      { fromId: 'sw_33_e', toId: 'bar_33_e', color: '#2DD4BF' },
      { fromId: 'rec_33_1', toId: 'exit_33', color: '#10B981' },
      { fromId: 'rec_33_2', toId: 'exit_33', color: '#2DD4BF' },
      { fromId: 'rec_33_3', toId: 'exit_33', color: '#34D399' },
    ],
  }),

  // =========================================================================
  // CHAMBER 34 — RECONSTRUCTION (World IX: The Fractured Archive · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_34_reconstruction',
    number: 34,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Reconstruction',
    worldId: 'fractured_archive',
    worldName: 'The Fractured Archive',
    subtitle: 'Chapter II · Archive 02 · Shattered Causeway',
    objective: 'Activate the Reconstruction Stations to rebuild the collapsed emerald bridge and stairways, then claim the upper Memory Shard.',
    optionalObjective: 'Complete reconstruction with 2 timelines.',
    hints: [
      'Hold Plate Alpha to power Reconstruction Station Alpha — materializing the broken south causeway.',
      'Hold Plate Beta on the mid island (or leave Echo 02 there) to rebuild the stepped emerald stairs to the upper sanctuary (y = 2.4).',
      'Carry the upper Memory Shard into the Sanctuary Pedestal to open the portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 10.6 },
    exit: {
      id: 'exit_34',
      position: { x: 0, y: 2.4, z: -11.0 },
      condition: { op: 'SIGNAL', targetId: 'rec_34_mem' },
    },
    blocks: [
      { id: 'f34_s', kind: 'floor', position: { x: 0, y: -0.5, z: 8.8 }, size: { x: 16, y: 1, z: 6.5 }, material: 'obsidian' },
      { id: 'f34_m', kind: 'platform', position: { x: 0, y: -0.5, z: 0.2 }, size: { x: 12, y: 1, z: 5.0 }, material: 'obsidian' },
      { id: 'f34_n', kind: 'platform', position: { x: 0, y: 1.9, z: -9.2 }, size: { x: 14, y: 1, z: 6.4 }, material: 'obsidian' },
      { id: 'a34_1', kind: 'accent', position: { x: 0, y: 2.48, z: -6.1 }, size: { x: 13, y: 0.12, z: 0.14 }, emissive: '#10B981' },
    ],
    plates: [
      { id: 'plate_34_a', position: { x: -5.2, y: 0, z: 8.2 }, size: 2.3, label: 'Rebuild Causeway', color: '#10B981' },
      { id: 'plate_34_b', position: { x: 4.2, y: 0, z: 0.2 }, size: 2.3, label: 'Rebuild Stairs', color: '#2DD4BF' },
    ],
    items: [
      { id: 'mem_34', kind: 'memory_fragment', position: { x: -4.2, y: 0.55, z: 0.2 }, label: 'Vault Shard' },
    ],
    receivers: [
      { id: 'rec_34_mem', position: { x: 0, y: 2.4, z: -7.8 }, accepts: ['memory_fragment'], label: 'Sanctuary Socket', color: '#10B981' },
    ],
    reconstructions: [
      {
        id: 'rc_34_causeway',
        position: { x: -2.8, y: 0, z: 6.2 },
        condition: { op: 'SIGNAL', targetId: 'plate_34_a' },
        color: '#10B981',
        label: 'Causeway Emitter',
        pieces: [
          { id: 'rp_1', kind: 'bridge', position: { x: 0, y: -0.25, z: 4.2 }, size: { x: 4.6, y: 0.5, z: 3.4 } },
        ],
      },
      {
        id: 'rc_34_stairs',
        position: { x: 2.4, y: 0, z: -1.8 },
        condition: { op: 'SIGNAL', targetId: 'plate_34_b' },
        color: '#2DD4BF',
        label: 'Stairway Emitter',
        pieces: [
          // Smooth climbable steps (each +0.60 height? No, use 0.28m step-up increments or generous ramp blocks!)
          { id: 'rp_2', kind: 'bridge', position: { x: 0, y: 0.15, z: -2.8 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_3', kind: 'bridge', position: { x: 0, y: 0.45, z: -3.4 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_4', kind: 'bridge', position: { x: 0, y: 0.75, z: -4.0 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_5', kind: 'bridge', position: { x: 0, y: 1.05, z: -4.6 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_6', kind: 'bridge', position: { x: 0, y: 1.35, z: -5.2 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_7', kind: 'bridge', position: { x: 0, y: 1.65, z: -5.6 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_8', kind: 'bridge', position: { x: 0, y: 1.95, z: -6.0 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
          { id: 'rp_9', kind: 'bridge', position: { x: 0, y: 2.25, z: -6.4 }, size: { x: 4.4, y: 0.3, z: 1.2 } },
        ],
      },
    ],
    wires: [
      { fromId: 'plate_34_a', toId: 'rc_34_causeway', color: '#10B981' },
      { fromId: 'plate_34_b', toId: 'rc_34_stairs', color: '#2DD4BF' },
      { fromId: 'rec_34_mem', toId: 'exit_34', color: '#10B981' },
    ],
  }),

  // =========================================================================
  // CHAMBER 35 — THE FORGOTTEN SEQUENCE (World IX: The Fractured Archive · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_35_the_forgotten_sequence',
    number: 35,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'The Forgotten Sequence',
    worldId: 'fractured_archive',
    worldName: 'The Fractured Archive',
    subtitle: 'Chapter II · Archive 03 · Four-Rune Cipher',
    objective: 'Reveal the hidden holographic tablets with the cipher plate and trigger the four rune pillars in exact order: I (Φ) → II (Δ) → III (Ψ) → IV (Ω).',
    optionalObjective: 'Input the complete cipher inside 25 seconds.',
    hints: [
      'Hold the central Archive Reveal Plate (or seat the Crate on it) to illuminate the 4 glowing rune tablets along the perimeter.',
      'Order shown on the tablets: I = Φ (NE), II = Δ (SW), III = Ψ (SE), IV = Ω (NW).',
      'Trigger all four rune switches in order to unseal the Forgotten Vault.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_35',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'SIGNAL', targetId: 'gate_seq_35' },
    },
    blocks: [
      { id: 'f35', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'obsidian' },
      { id: 'p35_1', kind: 'pillar', position: { x: -9.8, y: 3.4, z: -9.8 }, size: { x: 1.2, y: 6.8, z: 1.2 }, material: 'metal' },
      { id: 'p35_2', kind: 'pillar', position: { x: 9.8, y: 3.4, z: -9.8 }, size: { x: 1.2, y: 6.8, z: 1.2 }, material: 'metal' },
      { id: 'a35_1', kind: 'accent', position: { x: 0, y: 0.08, z: 0 }, size: { x: 14, y: 0.08, z: 0.1 }, emissive: '#2DD4BF' },
    ],
    items: [
      { id: 'crate_35', kind: 'crate', position: { x: -3.2, y: 0.5, z: 7.4 }, label: 'Archive Block' },
    ],
    plates: [
      { id: 'plate_35_reveal', position: { x: 0, y: 0, z: 4.2 }, size: 2.4, label: 'Reveal Cipher', color: '#2DD4BF' },
    ],
    switches: [
      { id: 'sw_35_phi', position: { x: 6.8, y: 0, z: -3.6 }, kind: 'toggle', symbol: 'phi', label: 'Rune Φ', color: '#10B981' },
      { id: 'sw_35_delta', position: { x: -6.8, y: 0, z: 2.8 }, kind: 'toggle', symbol: 'delta', label: 'Rune Δ', color: '#2DD4BF' },
      { id: 'sw_35_psi', position: { x: 6.8, y: 0, z: 2.8 }, kind: 'toggle', symbol: 'psi', label: 'Rune Ψ', color: '#34D399' },
      { id: 'sw_35_omega', position: { x: -6.8, y: 0, z: -3.6 }, kind: 'toggle', symbol: 'omega', label: 'Rune Ω', color: '#FDE68A' },
    ],
    symbolClues: [
      { id: 'clue_35_1', position: { x: -4.5, y: 0, z: -7.5 }, symbol: 'phi', orderNumber: 1, revealCondition: { op: 'SIGNAL', targetId: 'plate_35_reveal' }, color: '#10B981' },
      { id: 'clue_35_2', position: { x: -1.5, y: 0, z: -7.5 }, symbol: 'delta', orderNumber: 2, revealCondition: { op: 'SIGNAL', targetId: 'plate_35_reveal' }, color: '#2DD4BF' },
      { id: 'clue_35_3', position: { x: 1.5, y: 0, z: -7.5 }, symbol: 'psi', orderNumber: 3, revealCondition: { op: 'SIGNAL', targetId: 'plate_35_reveal' }, color: '#34D399' },
      { id: 'clue_35_4', position: { x: 4.5, y: 0, z: -7.5 }, symbol: 'omega', orderNumber: 4, revealCondition: { op: 'SIGNAL', targetId: 'plate_35_reveal' }, color: '#FDE68A' },
    ],
    logicGates: [
      { id: 'gate_seq_35', condition: { op: 'SEQUENTIAL', inputs: ['sw_35_phi', 'sw_35_delta', 'sw_35_psi', 'sw_35_omega'], windowSeconds: 50 } },
    ],
    wires: [
      { fromId: 'sw_35_phi', toId: 'exit_35', color: '#10B981' },
      { fromId: 'sw_35_delta', toId: 'exit_35', color: '#2DD4BF' },
      { fromId: 'sw_35_psi', toId: 'exit_35', color: '#34D399' },
      { fromId: 'sw_35_omega', toId: 'exit_35', color: '#FDE68A' },
    ],
  }),

  // =========================================================================
  // CHAMBER 36 — ARCHIVE RESTORATION (World IX Climax · Master)
  // =========================================================================
  baseLevel({
    id: 'lvl_36_archive_restoration',
    number: 36,
    chapterId: 'ch_2',
    difficulty: 'master',
    name: 'Archive Restoration',
    worldId: 'fractured_archive',
    worldName: 'The Fractured Archive',
    subtitle: 'Chapter II · Archive 04 · Grand Sanctuary',
    objective: 'Reconstruct the broken data bridge, seat two Memory Shards, align the emerald mirror beam, and enter the 3-rune triad (Δ → Φ → Ψ).',
    optionalObjective: 'Restore the entire Archive inside 3 timelines.',
    hints: [
      'Rotate Mirror A at (-6, 2) to 135° (-Z → +X) so the emerald data beam activates Receiver East at (6, 2) — reconstructing the Grand North Bridge!',
      'Deposit Memory Shard West and Memory Shard East into the two inner reliquaries.',
      'Trigger the three Sanctuary Rune pillars in order: I = Δ, II = Φ, III = Ψ to unlock the World IX portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 44,
    spawn: { x: 0, y: 0, z: 10.6 },
    exit: {
      id: 'exit_36',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['brec_36', 'rec_36_w', 'rec_36_e', 'gate_seq_36'] },
    },
    blocks: [
      { id: 'f36_s', kind: 'floor', position: { x: 0, y: -0.5, z: 5.5 }, size: { x: 24, y: 1, z: 12 }, material: 'obsidian' },
      { id: 'f36_n', kind: 'floor', position: { x: 0, y: -0.5, z: -8.2 }, size: { x: 20, y: 1, z: 9 }, material: 'obsidian' },
      { id: 'a36_1', kind: 'accent', position: { x: 0, y: 0.08, z: -0.4 }, size: { x: 20, y: 0.12, z: 0.14 }, emissive: '#10B981' },
      { id: 'a36_2', kind: 'accent', position: { x: 0, y: 0.08, z: -3.8 }, size: { x: 20, y: 0.12, z: 0.14 }, emissive: '#2DD4BF' },
    ],
    beamEmitters: [
      { id: 'em_36', position: { x: -6, y: 0, z: 9.2 }, direction: { x: 0, z: -1 }, color: '#10B981' },
    ],
    mirrors: [
      // Needs 135° (-Z -> +X), starts at 45° (index 0) => 1 rotate!
      { id: 'mir_36_a', position: { x: -6, y: 0, z: 2.0 }, initialAngleIndex: 0, label: 'Archive Mirror', color: '#10B981' },
    ],
    beamReceivers: [
      { id: 'brec_36', position: { x: 6, y: 0, z: 2.0 }, color: '#2DD4BF', label: 'Bridge Receptor' },
    ],
    reconstructions: [
      {
        id: 'rc_36_bridge',
        position: { x: 3.4, y: 0, z: 0.2 },
        condition: { op: 'SIGNAL', targetId: 'brec_36' },
        color: '#10B981',
        label: 'Grand Bridge',
        pieces: [
          { id: 'rp_10', kind: 'bridge', position: { x: 0, y: -0.25, z: -2.1 }, size: { x: 5.4, y: 0.5, z: 3.8 } },
        ],
      },
    ],
    items: [
      { id: 'mem_36_w', kind: 'memory_fragment', position: { x: -8.6, y: 0.55, z: 6.2 }, label: 'Chronicle W' },
      { id: 'mem_36_e', kind: 'memory_fragment', position: { x: 8.6, y: 0.55, z: 6.2 }, label: 'Chronicle E' },
    ],
    receivers: [
      { id: 'rec_36_w', position: { x: -4.8, y: 0, z: -5.6 }, accepts: ['memory_fragment'], label: 'Vault W', color: '#10B981' },
      { id: 'rec_36_e', position: { x: 4.8, y: 0, z: -5.6 }, accepts: ['memory_fragment'], label: 'Vault E', color: '#2DD4BF' },
    ],
    switches: [
      { id: 'sw_36_1', position: { x: -7.5, y: 0, z: -8.4 }, kind: 'toggle', symbol: 'delta', label: 'Seal I (Δ)', color: '#10B981' },
      { id: 'sw_36_2', position: { x: 0, y: 0, z: -7.2 }, kind: 'toggle', symbol: 'phi', label: 'Seal II (Φ)', color: '#2DD4BF' },
      { id: 'sw_36_3', position: { x: 7.5, y: 0, z: -8.4 }, kind: 'toggle', symbol: 'psi', label: 'Seal III (Ψ)', color: '#34D399' },
    ],
    symbolClues: [
      { id: 'clue_36_1', position: { x: -2.6, y: 0, z: 9.8 }, symbol: 'delta', orderNumber: 1, color: '#10B981' },
      { id: 'clue_36_2', position: { x: 0, y: 0, z: 9.8 }, symbol: 'phi', orderNumber: 2, color: '#2DD4BF' },
      { id: 'clue_36_3', position: { x: 2.6, y: 0, z: 9.8 }, symbol: 'psi', orderNumber: 3, color: '#34D399' },
    ],
    logicGates: [
      { id: 'gate_seq_36', condition: { op: 'SEQUENTIAL', inputs: ['sw_36_1', 'sw_36_2', 'sw_36_3'], windowSeconds: 50 } },
    ],
    wires: [
      { fromId: 'brec_36', toId: 'rc_36_bridge', color: '#10B981' },
      { fromId: 'rec_36_w', toId: 'exit_36', color: '#10B981' },
      { fromId: 'rec_36_e', toId: 'exit_36', color: '#2DD4BF' },
    ],
  }),

  // =========================================================================
  // CHAMBER 37 — TEMPORAL LOCK (World X: The Temporal Frontier · Master)
  // =========================================================================
  baseLevel({
    id: 'lvl_37_temporal_lock',
    number: 37,
    chapterId: 'ch_2',
    difficulty: 'master',
    name: 'Temporal Lock',
    worldId: 'temporal_frontier',
    worldName: 'The Temporal Frontier',
    subtitle: 'Chapter II · Frontier 01 · Golden Stasis Anchor',
    objective: 'Engage the Golden Temporal Lock while the timed gate & bridge are active to freeze them open in stasis, then carry the Cell across.',
    optionalObjective: 'Deliver the Cell before the first stasis lock expires.',
    hints: [
      'Pull the short 5-second Timed Switch to extend the golden bridge and open the gate.',
      'Immediately interact with the Golden Temporal Lock pedestal next to it — freezing both the switch, bridge, and door in place for 16 full seconds!',
      'Grab the Energy Cell and walk calmly across the frozen bridge into the Frontier Socket.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 30,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_37',
      position: { x: 0, y: 0, z: -11.2 },
      condition: { op: 'AND', inputs: ['rec_37_cell', 'sw_37_timed'] },
    },
    blocks: [
      { id: 'f37_s', kind: 'floor', position: { x: 0, y: -0.5, z: 6.2 }, size: { x: 20, y: 1, z: 10 }, material: 'obsidian' },
      { id: 'f37_n', kind: 'floor', position: { x: 0, y: -0.5, z: -7.8 }, size: { x: 18, y: 1, z: 9 }, material: 'obsidian' },
      { id: 'w37_l', kind: 'glass', position: { x: -6.2, y: 2.2, z: -4.2 }, size: { x: 5.6, y: 4.4, z: 0.35 }, material: 'glass' },
      { id: 'w37_r', kind: 'glass', position: { x: 6.2, y: 2.2, z: -4.2 }, size: { x: 5.6, y: 4.4, z: 0.35 }, material: 'glass' },
      { id: 'a37_1', kind: 'accent', position: { x: 0, y: 4.48, z: -4.2 }, size: { x: 17, y: 0.16, z: 0.16 }, emissive: '#F59E0B' },
    ],
    items: [
      { id: 'cell_37', kind: 'energy_cell', position: { x: 5.8, y: 0.5, z: 6.8 }, label: 'Chrono Cell' },
    ],
    receivers: [
      { id: 'rec_37_cell', position: { x: 0, y: 0, z: -7.8 }, accepts: ['energy_cell'], label: 'Frontier Socket', color: '#F59E0B' },
    ],
    switches: [
      { id: 'sw_37_timed', position: { x: -4.4, y: 0, z: 5.2 }, kind: 'timed', durationSeconds: 6.0, label: 'Pulse Gate (6s)', color: '#F59E0B' },
    ],
    temporalLocks: [
      {
        id: 'tl_37_main',
        position: { x: 0.8, y: 0, z: 5.2 },
        targetIds: ['sw_37_timed', 'br_37', 'door_37'],
        durationSeconds: 16,
        label: 'Stasis Lock',
        color: '#FDE68A',
      },
    ],
    bridges: [
      {
        id: 'br_37',
        position: { x: 0, y: -0.2, z: -1.0 },
        size: { x: 4.8, y: 0.4, z: 4.8 },
        condition: { op: 'SIGNAL', targetId: 'sw_37_timed' },
        color: '#F59E0B',
      },
    ],
    doors: [
      {
        id: 'door_37',
        position: { x: 0, y: 2.1, z: -4.2 },
        size: { x: 6.8, y: 4.2, z: 0.45 },
        condition: { op: 'SIGNAL', targetId: 'sw_37_timed' },
        color: '#FDE68A',
      },
    ],
    terminals: [
      {
        id: 'term_37',
        code: 'AURA-37',
        title: 'The Edge of the Dial',
        speaker: 'AURA',
        lines: ['You have reached the Temporal Frontier — not an end, but an observatory looking out across countless uncharted timelines.'],
        position: { x: -7.6, y: 0, z: 8.8 },
        rotationY: 0.6,
      },
    ],
    wires: [
      { fromId: 'sw_37_timed', toId: 'br_37', color: '#F59E0B' },
      { fromId: 'sw_37_timed', toId: 'door_37', color: '#FDE68A' },
      { fromId: 'tl_37_main', toId: 'sw_37_timed', color: '#FDE68A' },
      { fromId: 'rec_37_cell', toId: 'exit_37', color: '#F59E0B' },
    ],
  }),

  // =========================================================================
  // CHAMBER 38 — ECHO NETWORK (World X: The Temporal Frontier · Master)
  // =========================================================================
  baseLevel({
    id: 'lvl_38_echo_network',
    number: 38,
    chapterId: 'ch_2',
    difficulty: 'master',
    name: 'Echo Network',
    worldId: 'temporal_frontier',
    worldName: 'The Temporal Frontier',
    subtitle: 'Chapter II · Frontier 02 · Clockwork Quartet',
    objective: 'Synchronize all four cardinal clockface relays (West, East, Beam, and Upper Lift) across a multi-Afterimage network.',
    optionalObjective: 'Unlock the network with 3 Afterimages.',
    hints: [
      'Echo 01 holds the West Cardinal Plate (energizing the East Updraft & locking Signal W).',
      'Echo 02 rides the East Updraft to toggle the High Clock Switch (or holds the East Cardinal Plate).',
      'Echo 03 flips Mirror North-West to bounce the golden beam across the arena into the Beam Receiver, then freezes the Timed Hub Switch with the Temporal Lock.',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 42,
    spawn: { x: 0, y: 0, z: 10.4 },
    exit: {
      id: 'exit_38',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['plate_38_w', 'plate_38_e', 'brec_38', 'sw_38_hub'] },
    },
    blocks: [
      { id: 'f38', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'obsidian' },
      { id: 'a38_ring1', kind: 'accent', position: { x: 0, y: 0.08, z: 0 }, size: { x: 20, y: 0.08, z: 0.14 }, emissive: '#F59E0B' },
      { id: 'a38_ring2', kind: 'accent', position: { x: 0, y: 0.08, z: 0 }, size: { x: 0.14, y: 0.08, z: 20 }, emissive: '#A78BFA' },
    ],
    plates: [
      { id: 'plate_38_w', position: { x: -8.8, y: 0, z: 0 }, size: 2.5, label: 'IX · West', color: '#F59E0B' },
      { id: 'plate_38_e', position: { x: 8.8, y: 0, z: 0 }, size: 2.5, label: 'III · East', color: '#A78BFA' },
    ],
    switches: [
      { id: 'sw_38_hub', position: { x: -1.6, y: 0, z: 2.2 }, kind: 'timed', durationSeconds: 6, label: 'Center Chime (6s)', color: '#FDE68A' },
    ],
    temporalLocks: [
      { id: 'tl_38_hub', position: { x: 1.6, y: 0, z: 2.2 }, targetIds: ['sw_38_hub'], durationSeconds: 18, label: 'Freeze Chime', color: '#FDE68A' },
    ],
    teleporters: [
      { id: 'tp_38_s', position: { x: -5.2, y: 0, z: 7.2 }, targetId: 'tp_38_w', color: '#F59E0B' },
      { id: 'tp_38_w', position: { x: -8.8, y: 0, z: 3.4 }, targetId: 'tp_38_s', color: '#F59E0B' },
      { id: 'tp_38_se', position: { x: 5.2, y: 0, z: 7.2 }, targetId: 'tp_38_e', color: '#A78BFA' },
      { id: 'tp_38_e', position: { x: 8.8, y: 0, z: 3.4 }, targetId: 'tp_38_se', color: '#A78BFA' },
    ],
    beamEmitters: [
      { id: 'em_38', position: { x: -8.5, y: 0, z: -5.5 }, direction: { x: 1, z: 0 }, color: '#F59E0B' },
    ],
    mirrors: [
      // +X into (0, -5.5); needs 135° (+X -> -Z) -> wait, put receiver at (8.5, -5.5) via mirror bounce!
      // (-8.5,-5.5) +X -> (-3,-5.5) 45° (+X -> +Z) -> (-3,-2) 45° (+Z -> +X) -> (6,-2) -> (6,-8)
      // Simpler crystal-clear 2-bounce: (-8.5,-5.5) +X -> (3,-5.5) at 135° (+X -> -Z) -> (3,-9.2)
      { id: 'mir_38', position: { x: 3.0, y: 0, z: -5.5 }, initialAngleIndex: 0, label: 'Solar Mirror', color: '#F59E0B' },
    ],
    beamReceivers: [
      { id: 'brec_38', position: { x: 3.0, y: 0, z: -9.5 }, color: '#FDE68A', label: 'XII · Zenith Node' },
    ],
    wires: [
      { fromId: 'plate_38_w', toId: 'exit_38', color: '#F59E0B' },
      { fromId: 'plate_38_e', toId: 'exit_38', color: '#A78BFA' },
      { fromId: 'brec_38', toId: 'exit_38', color: '#FDE68A' },
      { fromId: 'sw_38_hub', toId: 'exit_38', color: '#FDE68A' },
    ],
  }),

  // =========================================================================
  // CHAMBER 39 — REALITY COLLAPSE (World X: The Temporal Frontier · Master)
  // =========================================================================
  baseLevel({
    id: 'lvl_39_reality_collapse',
    number: 39,
    chapterId: 'ch_2',
    difficulty: 'master',
    name: 'Reality Collapse',
    worldId: 'temporal_frontier',
    worldName: 'The Temporal Frontier',
    subtitle: 'Chapter II · Frontier 03 · Shifting Continuum',
    objective: 'Navigate the cycling transforming bridge spans — and use Golden Temporal Locks to freeze them solid while recovering the Memory Shard.',
    optionalObjective: 'Freeze both spans in sync and reach the portal in under 32s.',
    hints: [
      'Transforming slabs shift predictably every 5.0 seconds and flash warm rose 1.1 seconds before disappearing!',
      'Wait until Span I is solid, or hit the South Stasis Lock right while Span I is glowing solid to freeze it for 16 seconds.',
      'Hit the Mid Stasis Lock while Span II is solid, carry the Memory Shard north, and unlock the portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 11.2 },
    exit: {
      id: 'exit_39',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'AND', inputs: ['rec_39_mem', 'sw_39_n'] },
    },
    blocks: [
      { id: 'f39_s', kind: 'floor', position: { x: 0, y: -0.5, z: 9.2 }, size: { x: 14, y: 1, z: 6.2 }, material: 'obsidian' },
      { id: 'f39_m', kind: 'platform', position: { x: 0, y: -0.5, z: 0 }, size: { x: 11, y: 1, z: 4.8 }, material: 'obsidian' },
      { id: 'f39_n', kind: 'floor', position: { x: 0, y: -0.5, z: -9.6 }, size: { x: 14, y: 1, z: 6.0 }, material: 'obsidian' },
      { id: 'a39_1', kind: 'accent', position: { x: 0, y: 0.08, z: 6.2 }, size: { x: 12, y: 0.12, z: 0.14 }, emissive: '#F59E0B' },
      { id: 'a39_2', kind: 'accent', position: { x: 0, y: 0.08, z: -6.7 }, size: { x: 12, y: 0.12, z: 0.14 }, emissive: '#A78BFA' },
    ],
    items: [
      { id: 'mem_39', kind: 'memory_fragment', position: { x: -3.8, y: 0.55, z: 8.6 }, label: 'Continuum Shard' },
    ],
    receivers: [
      { id: 'rec_39_mem', position: { x: -3.2, y: 0, z: -8.6 }, accepts: ['memory_fragment'], label: 'Apex Pedestal', color: '#10B981' },
    ],
    switches: [
      { id: 'sw_39_n', position: { x: 3.4, y: 0, z: -8.6 }, kind: 'toggle', label: 'Continuum Anchor', color: '#F59E0B' },
    ],
    temporalLocks: [
      { id: 'tl_39_s', position: { x: 3.6, y: 0, z: 7.4 }, targetIds: ['tb_39_1'], durationSeconds: 16, label: 'Lock Span I', color: '#FDE68A' },
      { id: 'tl_39_m', position: { x: 3.6, y: 0, z: -0.6 }, targetIds: ['tb_39_2'], durationSeconds: 16, label: 'Lock Span II', color: '#FDE68A' },
    ],
    transformingBlocks: [
      {
        id: 'tb_39_1',
        intervalSeconds: 6.0,
        phaseOffsetSeconds: 0,
        color: '#F59E0B',
        states: [
          { position: { x: 0, y: -0.25, z: 4.2 }, size: { x: 4.8, y: 0.5, z: 4.2 }, solid: true },
          { position: { x: 0, y: -0.25, z: 4.2 }, size: { x: 4.8, y: 0.5, z: 4.2 }, solid: false },
        ],
      },
      {
        id: 'tb_39_2',
        intervalSeconds: 6.0,
        phaseOffsetSeconds: 0,
        color: '#A78BFA',
        states: [
          { position: { x: 0, y: -0.25, z: -4.5 }, size: { x: 4.8, y: 0.5, z: 4.6 }, solid: true },
          { position: { x: 0, y: -0.25, z: -4.5 }, size: { x: 4.8, y: 0.5, z: 4.6 }, solid: false },
        ],
      },
    ],
    wires: [
      { fromId: 'tl_39_s', toId: 'tb_39_1', color: '#FDE68A' },
      { fromId: 'tl_39_m', toId: 'tb_39_2', color: '#FDE68A' },
      { fromId: 'rec_39_mem', toId: 'exit_39', color: '#10B981' },
      { fromId: 'sw_39_n', toId: 'exit_39', color: '#F59E0B' },
    ],
  }),

  // =========================================================================
  // CHAMBER 40 — THE NEXUS BEYOND (Chapter II Finale · Open Ending)
  // Combines ALL 11 required mechanics in one unforgettable cosmic sanctuary!
  // =========================================================================
  baseLevel({
    id: 'lvl_40_the_nexus_beyond',
    number: 40,
    chapterId: 'ch_2',
    difficulty: 'finale',
    name: 'The Nexus Beyond',
    worldId: 'temporal_frontier',
    worldName: 'The Temporal Frontier',
    subtitle: 'Chapter II Finale · Frontier 04 · Beyond the Loop',
    objective: 'Harmonize all four temporal sectors — Energy, Optics, Gravity, and Memory — to awaken The Nexus Beyond and open the horizon to future timelines.',
    optionalObjective: 'Awaken the Nexus using 4 timelines or fewer.',
    hints: [
      'Sector I (West · Reactor & Parallel Rift): Carry the Energy Cell into Power Socket West, and toggle Phase Switch A/B to solidify the phase bridge.',
      'Sector II (South · Mirror Circuit): Rotate Mirror A at (-6, 5) to 135° (-Z → +X) so the golden beam hits Receiver East at (6, 5).',
      'Sector III (East · Gravity & Memory): Warp through the Teleporter or step onto the Gravity Plate to ride the violet Lift up for the East Relay, and seat the Memory Fragment to trigger Reconstruction of the North Causeway.',
      'Sector IV (Center · Temporal Lock & Transforming Span): Press the Timed Core Switch, lock it (and the transforming final span) with the Golden Temporal Lock, hold the Horizon Plate, and ascend into The Nexus Beyond!',
    ],
    parTimelines: 4,
    maxTimelinesTwoStar: 5,
    parSeconds: 54,
    spawn: { x: 0, y: 0, z: 12.2 },
    exit: {
      id: 'exit_40',
      position: { x: 0, y: 0, z: -13.2 },
      condition: {
        op: 'AND',
        inputs: [
          'plate_40_horizon',
          'sw_40_timed',
          'rec_40_cell',
          'brec_40',
          'rec_40_mem',
          'sw_40_grav_high',
        ],
      },
    },
    blocks: [
      // Main grand observatory deck
      { id: 'f40_main', kind: 'floor', position: { x: 0, y: -0.5, z: 4.5 }, size: { x: 26, y: 1, z: 18 }, material: 'obsidian' },
      // Parallel upper-west alcove reachable by phase bridge / moving platform
      { id: 'f40_west', kind: 'platform', position: { x: -10.0, y: -0.5, z: -6.5 }, size: { x: 6.4, y: 1, z: 5.5 }, material: 'metal' },
      // Elevated gravity observatory deck (East, y = 3.2)
      { id: 'f40_ehigh', kind: 'platform', position: { x: 9.8, y: 2.7, z: -1.5 }, size: { x: 5.8, y: 1, z: 6.2 }, material: 'metal' },
      // Central nexus mid-ring
      { id: 'f40_mid', kind: 'platform', position: { x: 0, y: -0.5, z: -7.2 }, size: { x: 7.2, y: 1, z: 3.4 }, material: 'obsidian' },
      // North Nexus Beyond aperture sanctuary
      { id: 'f40_north', kind: 'floor', position: { x: 0, y: -0.5, z: -12.6 }, size: { x: 12.0, y: 1, z: 4.6 }, material: 'obsidian' },
      // Monumental frontier pillars framing the open cosmic horizon
      { id: 'p40_1', kind: 'pillar', position: { x: -5.4, y: 4.4, z: -14.2 }, size: { x: 1.2, y: 8.8, z: 1.2 }, material: 'metal' },
      { id: 'p40_2', kind: 'pillar', position: { x: 5.4, y: 4.4, z: -14.2 }, size: { x: 1.2, y: 8.8, z: 1.2 }, material: 'metal' },
      { id: 'a40_arch', kind: 'accent', position: { x: 0, y: 8.9, z: -14.2 }, size: { x: 12.0, y: 0.24, z: 0.24 }, emissive: '#FDE68A' },
      { id: 'a40_line1', kind: 'accent', position: { x: 0, y: 0.08, z: -4.4 }, size: { x: 24, y: 0.12, z: 0.14 }, emissive: '#F59E0B' },
      { id: 'a40_line2', kind: 'accent', position: { x: 0, y: 0.08, z: 5.0 }, size: { x: 14, y: 0.1, z: 0.1 }, emissive: '#06B6D4' },
    ],
    // 1. Pressure plates
    plates: [
      { id: 'plate_40_horizon', position: { x: -3.2, y: 0, z: -2.2 }, size: 2.4, label: 'Horizon Plate', color: '#F59E0B' },
      { id: 'plate_40_grav', position: { x: 9.8, y: 0, z: 7.4 }, size: 2.3, label: 'Gravity Lift Pad', color: '#A855F7' },
    ],
    // 2. Timed switch + Gravity/Phase switches
    switches: [
      { id: 'sw_40_timed', position: { x: 3.2, y: 0, z: -2.2 }, kind: 'timed', durationSeconds: 8.0, label: 'Nexus Pulse (8s)', color: '#FDE68A' },
      { id: 'sw_40_phase', position: { x: -9.8, y: 0, z: 7.4 }, kind: 'toggle', label: 'Phase Bridge A/B', color: '#06B6D4' },
      { id: 'sw_40_grav_high', position: { x: 9.8, y: 3.2, z: -2.4 }, kind: 'toggle', label: 'Orbital Seal', color: '#C084FC' },
    ],
    // 3. Moving platform (East auxiliary shuttle along main deck edge)
    movingPlatforms: [
      {
        id: 'mp_40_w',
        start: { x: -6.2, y: -0.25, z: -6.5 },
        end: { x: -4.2, y: -0.25, z: -6.5 },
        size: { x: 2.6, y: 0.5, z: 2.8 },
        speed: 2.2,
        mode: 'pingpong',
        color: '#06B6D4',
      },
    ],
    // 4. Energy Cell + Memory Fragment items
    items: [
      { id: 'cell_40', kind: 'energy_cell', position: { x: -8.2, y: 0.5, z: 10.2 }, label: 'Reactor Cell' },
      { id: 'mem_40', kind: 'memory_fragment', position: { x: 8.2, y: 0.55, z: 10.2 }, label: 'Origin Memory' },
    ],
    receivers: [
      { id: 'rec_40_cell', position: { x: -10.0, y: 0, z: -6.5 }, accepts: ['energy_cell'], label: 'Power Core', color: '#F97316' },
      { id: 'rec_40_mem', position: { x: 4.8, y: 0, z: 0.5 }, accepts: ['memory_fragment'], label: 'Archive Socket', color: '#10B981' },
    ],
    // 5. Gravity manipulation zone (powered updraft lift to East high deck)
    gravityZones: [
      {
        id: 'gz_40_lift',
        position: { x: 9.8, y: 2.2, z: 3.4 },
        size: { x: 4.2, y: 5.2, z: 3.8 },
        mode: 'lift',
        liftSpeed: 6.8,
        condition: { op: 'SIGNAL', targetId: 'plate_40_grav' },
        label: 'Nexus Updraft',
        color: '#A855F7',
      },
    ],
    // 6. Mirror laser circuit
    beamEmitters: [
      { id: 'em_40', position: { x: -6.0, y: 0, z: 11.2 }, direction: { x: 0, z: -1 }, color: '#F59E0B' },
    ],
    mirrors: [
      // Needs 135° (-Z -> +X), starts at 45° (index 0) => 1 rotate!
      { id: 'mir_40_a', position: { x: -6.0, y: 0, z: 5.0 }, initialAngleIndex: 0, label: 'Nexus Mirror', color: '#06B6D4' },
    ],
    beamReceivers: [
      { id: 'brec_40', position: { x: 6.0, y: 0, z: 5.0 }, color: '#FDE68A', label: 'Optical Receptor' },
    ],
    // 7. Phase-switching bridge into the parallel West Power Alcove
    phaseBlocks: [
      {
        id: 'pb_40_west',
        position: { x: -10.0, y: -0.25, z: -4.2 },
        size: { x: 4.2, y: 0.5, z: 2.8 },
        phaseGroup: 'B',
        condition: { op: 'SIGNAL', targetId: 'sw_40_phase' },
        color: '#06B6D4',
      },
    ],
    // 8. Parallel dimension shortcut teleporter pair (placed cleanly along south corners)
    teleporters: [
      { id: 'tp_40_a', position: { x: -11.4, y: 0, z: 11.8 }, targetId: 'tp_40_b', color: '#EC4899' },
      { id: 'tp_40_b', position: { x: 11.4, y: 0, z: 11.8 }, targetId: 'tp_40_a', color: '#06B6D4' },
    ],
    // 9. Reconstruction Station (rebuilds south-to-mid causeway once Memory Fragment is seated)
    reconstructions: [
      {
        id: 'rc_40_causeway',
        position: { x: 2.4, y: 0, z: -4.0 },
        condition: { op: 'SIGNAL', targetId: 'rec_40_mem' },
        color: '#10B981',
        label: 'Memory Causeway',
        pieces: [
          { id: 'rp_11', kind: 'bridge', position: { x: 0, y: -0.25, z: -5.0 }, size: { x: 4.6, y: 0.5, z: 2.2 } },
        ],
      },
    ],
    // 10. Temporal Lock freezing the Timed Core Switch + Transforming Final Span
    temporalLocks: [
      {
        id: 'tl_40_core',
        position: { x: -0.8, y: 0, z: -2.2 },
        targetIds: ['sw_40_timed', 'tb_40_span'],
        durationSeconds: 18,
        label: 'Nexus Stasis Lock',
        color: '#FDE68A',
      },
    ],
    // 11. Predictable transforming bridge span leading to The Nexus Beyond aperture
    transformingBlocks: [
      {
        id: 'tb_40_span',
        intervalSeconds: 7.0,
        phaseOffsetSeconds: 0,
        color: '#F59E0B',
        states: [
          { position: { x: 0, y: -0.25, z: -9.6 }, size: { x: 4.8, y: 0.5, z: 2.8 }, solid: true },
          { position: { x: 0, y: -0.25, z: -9.6 }, size: { x: 4.8, y: 0.5, z: 2.8 }, solid: false },
        ],
      },
    ],
    terminals: [
      {
        id: 'term_40',
        code: 'AURA-40',
        title: 'The Timeline Continues',
        speaker: 'AURA',
        lines: ['Beyond this aperture lie countless unmapped chapters — fractured stars, living machines, and echoes you have not yet met.'],
        position: { x: 0, y: 0, z: 9.2 },
        rotationY: Math.PI,
      },
    ],
    wires: [
      { fromId: 'sw_40_phase', toId: 'pb_40_west', color: '#06B6D4' },
      { fromId: 'plate_40_grav', toId: 'gz_40_lift', color: '#A855F7' },
      { fromId: 'rec_40_mem', toId: 'rc_40_causeway', color: '#10B981' },
      { fromId: 'tl_40_core', toId: 'sw_40_timed', color: '#FDE68A' },
      { fromId: 'tl_40_core', toId: 'tb_40_span', color: '#F59E0B' },
      { fromId: 'plate_40_horizon', toId: 'exit_40', color: '#F59E0B' },
      { fromId: 'rec_40_cell', toId: 'exit_40', color: '#F97316' },
      { fromId: 'brec_40', toId: 'exit_40', color: '#FDE68A' },
      { fromId: 'sw_40_grav_high', toId: 'exit_40', color: '#C084FC' },
    ],
  }),
];
