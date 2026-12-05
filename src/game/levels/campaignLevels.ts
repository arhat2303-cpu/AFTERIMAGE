import type { LevelDefinition } from '@/game/core/types';
import { CHAPTER_TWO_LEVELS } from './chapterTwoLevels';
import { EXPANSION_CAMPAIGN_LEVELS } from './expansionLevels';
import { baseLevel } from './schema';

export const CAMPAIGN_LEVELS: LevelDefinition[] = [
  // =========================================================================
  // LEVEL 01 — FIRST ECHO (World 01: The Impossible Vault)
  // =========================================================================
  baseLevel({
    id: 'lvl_01_first_echo',
    number: 1,
    name: 'First Echo',
    worldId: 'vault',
    worldName: 'The Impossible Vault',
    subtitle: 'Chamber 01 · Temporal Calibration',
    objective: 'Stand on the pressure plate, reset the loop (R), then cross while your Afterimage holds the door open.',
    optionalObjective: 'Complete using only 1 Afterimage.',
    hints: [
      'Walk onto the glowing cyan pressure plate on the left side of the chamber.',
      'While standing on the plate, press R (or tap Reset) to finish recording and rewind time.',
      'In Loop 2, wait a moment as Echo 01 walks onto the plate and unlocks the glass vault door, then step into the Exit Portal.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 18,
    spawn: { x: 0, y: 0, z: 7.5 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_01',
      position: { x: 0, y: 0, z: -8.0 },
      condition: { op: 'SIGNAL', targetId: 'plate_a' },
    },
    cameraPreset: { yaw: 0, pitch: 0.44, distance: 9.2 },
    blocks: [
      // Main porcelain floor
      { id: 'f_main', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 22, y: 1, z: 22 }, material: 'porcelain' },
      // Perimeter low-glamour walls
      { id: 'w_north', kind: 'wall', position: { x: 0, y: 2.6, z: -11.2 }, size: { x: 22.8, y: 5.2, z: 0.6 }, material: 'porcelain' },
      { id: 'w_south', kind: 'wall', position: { x: 0, y: 1.1, z: 11.2 }, size: { x: 22.8, y: 2.2, z: 0.6 }, material: 'porcelain' },
      { id: 'w_west', kind: 'wall', position: { x: -11.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 22 }, material: 'porcelain' },
      { id: 'w_east', kind: 'wall', position: { x: 11.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 22 }, material: 'porcelain' },
      // Dividing glass partition across z = -3 with central doorway (x: -1.9..1.9)
      { id: 'div_l', kind: 'glass', position: { x: -6.45, y: 2.0, z: -3.0 }, size: { x: 9.1, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'div_r', kind: 'glass', position: { x: 6.45, y: 2.0, z: -3.0 }, size: { x: 9.1, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'div_frame_l', kind: 'pillar', position: { x: -2.05, y: 2.1, z: -3.0 }, size: { x: 0.55, y: 4.2, z: 0.65 }, material: 'porcelain' },
      { id: 'div_frame_r', kind: 'pillar', position: { x: 2.05, y: 2.1, z: -3.0 }, size: { x: 0.55, y: 4.2, z: 0.65 }, material: 'porcelain' },
      { id: 'div_top', kind: 'wall', position: { x: 0, y: 4.05, z: -3.0 }, size: { x: 4.65, y: 0.55, z: 0.65 }, material: 'porcelain' },
      // Architectural corner columns & light strips
      { id: 'pil_1', kind: 'pillar', position: { x: -9.8, y: 3.0, z: -9.8 }, size: { x: 1.1, y: 6.0, z: 1.1 }, material: 'porcelain' },
      { id: 'pil_2', kind: 'pillar', position: { x: 9.8, y: 3.0, z: -9.8 }, size: { x: 1.1, y: 6.0, z: 1.1 }, material: 'porcelain' },
      { id: 'pil_3', kind: 'pillar', position: { x: -9.8, y: 2.5, z: 9.8 }, size: { x: 1.1, y: 5.0, z: 1.1 }, material: 'porcelain' },
      { id: 'pil_4', kind: 'pillar', position: { x: 9.8, y: 2.5, z: 9.8 }, size: { x: 1.1, y: 5.0, z: 1.1 }, material: 'porcelain' },
      { id: 'acc_n', kind: 'accent', position: { x: 0, y: 4.6, z: -10.85 }, size: { x: 14, y: 0.14, z: 0.12 }, emissive: '#22D3EE' },
      { id: 'acc_w', kind: 'accent', position: { x: -10.85, y: 3.6, z: 0 }, size: { x: 0.12, y: 0.14, z: 14 }, emissive: '#8B5CF6' },
      { id: 'acc_e', kind: 'accent', position: { x: 10.85, y: 3.6, z: 0 }, size: { x: 0.12, y: 0.14, z: 14 }, emissive: '#22D3EE' },
    ],
    plates: [
      { id: 'plate_a', position: { x: -6.2, y: 0, z: 3.2 }, size: 2.2, label: 'Plate A', color: '#22D3EE' },
    ],
    doors: [
      {
        id: 'door_01',
        position: { x: 0, y: 1.9, z: -3.0 },
        size: { x: 3.6, y: 3.8, z: 0.45 },
        condition: { op: 'SIGNAL', targetId: 'plate_a' },
        label: 'Vault Gate',
        color: '#22D3EE',
      },
    ],
    terminals: [
      {
        id: 'term_01',
        position: { x: 6.5, y: 0, z: 4.5 },
        rotationY: -0.5,
        code: 'LOG 001',
        title: 'Calibration Protocol',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Good morning, Subject 001. External clocks inside CHRONOS Institute have remained locked to a 60-second cycle for an indeterminate duration.',
          'Each time the window resets, our lattice reconstructs your previous trajectory as a holographic Afterimage.',
          'You cannot escape this chamber alone. Fortunately, you are not limited to one.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_a', toId: 'door_01', color: '#22D3EE' },
      { fromId: 'door_01', toId: 'exit_01', color: '#22D3EE' },
    ],
    auraBeats: [
      {
        id: 'b1_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Welcome to Chamber 01. Step onto the cyan pressure plate, then press R to record your first Afterimage.',
      },
      {
        id: 'b1_reset',
        trigger: 'first_reset',
        speaker: 'AURA',
        text: 'One person cannot solve this. Fortunately, you are not limited to one.',
      },
      {
        id: 'b1_done',
        trigger: 'complete',
        speaker: 'AURA',
        text: 'Synchronization confirmed. You move well alongside yourself.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 02 — DOUBLE TAKE (World 01: The Impossible Vault)
  // =========================================================================
  baseLevel({
    id: 'lvl_02_double_take',
    number: 2,
    name: 'Double Take',
    worldId: 'vault',
    worldName: 'The Impossible Vault',
    subtitle: 'Chamber 02 · Multi-Plate Coordination',
    objective: 'Activate all three pressure plates simultaneously to unlock the twin vault doors and exit.',
    optionalObjective: 'Use the weighted crate (F to grab) to clear with only 2 Afterimages.',
    hints: [
      'Hold both Plate L and Plate R simultaneously to open the outer vault door.',
      'A weighted crate rests in the back-left corner — grab it with F and drop it on a plate to save an Afterimage!',
      'Once the outer door opens, record an Afterimage standing on Plate M inside the airlock, then walk through on your final loop.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 26,
    spawn: { x: 0, y: 0, z: 9.5 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_02',
      position: { x: 0, y: 0, z: -11.0 },
      condition: { op: 'AND', inputs: ['plate_left', 'plate_right', 'plate_mid'] },
    },
    blocks: [
      { id: 'f2', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 26 }, material: 'porcelain' },
      { id: 'w2_n', kind: 'wall', position: { x: 0, y: 2.6, z: -13.2 }, size: { x: 26.8, y: 5.2, z: 0.6 }, material: 'porcelain' },
      { id: 'w2_s', kind: 'wall', position: { x: 0, y: 1.1, z: 13.2 }, size: { x: 26.8, y: 2.2, z: 0.6 }, material: 'porcelain' },
      { id: 'w2_w', kind: 'wall', position: { x: -13.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 26 }, material: 'porcelain' },
      { id: 'w2_e', kind: 'wall', position: { x: 13.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 26 }, material: 'porcelain' },
      // Outer glass divider at z = -3.5
      { id: 'd2_ol', kind: 'glass', position: { x: -7.45, y: 2.0, z: -3.5 }, size: { x: 11.1, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'd2_or', kind: 'glass', position: { x: 7.45, y: 2.0, z: -3.5 }, size: { x: 11.1, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'd2_ot', kind: 'wall', position: { x: 0, y: 4.0, z: -3.5 }, size: { x: 4.4, y: 0.5, z: 0.6 }, material: 'porcelain' },
      // Inner divider at z = -8.5
      { id: 'd2_il', kind: 'wall', position: { x: -7.45, y: 2.1, z: -8.5 }, size: { x: 11.1, y: 4.2, z: 0.45 }, material: 'porcelain' },
      { id: 'd2_ir', kind: 'wall', position: { x: 7.45, y: 2.1, z: -8.5 }, size: { x: 11.1, y: 4.2, z: 0.45 }, material: 'porcelain' },
      { id: 'd2_it', kind: 'wall', position: { x: 0, y: 4.0, z: -8.5 }, size: { x: 4.4, y: 0.5, z: 0.6 }, material: 'porcelain' },
      // Aesthetic central glass baffle between L and R plates
      { id: 'baffle', kind: 'glass', position: { x: 0, y: 1.5, z: 2.5 }, size: { x: 0.3, y: 3.0, z: 6.2 }, material: 'glass' },
      { id: 'acc2_1', kind: 'accent', position: { x: -7.5, y: 3.6, z: -12.8 }, size: { x: 8, y: 0.14, z: 0.12 }, emissive: '#8B5CF6' },
      { id: 'acc2_2', kind: 'accent', position: { x: 7.5, y: 3.6, z: -12.8 }, size: { x: 8, y: 0.14, z: 0.12 }, emissive: '#22D3EE' },
    ],
    plates: [
      { id: 'plate_left', position: { x: -7.5, y: 0, z: 2.5 }, size: 2.2, label: 'Plate L', color: '#8B5CF6' },
      { id: 'plate_right', position: { x: 7.5, y: 0, z: 2.5 }, size: 2.2, label: 'Plate R', color: '#22D3EE' },
      { id: 'plate_mid', position: { x: 0, y: 0, z: -6.0 }, size: 2.2, label: 'Plate M', color: '#34D399' },
    ],
    doors: [
      {
        id: 'door_outer',
        position: { x: 0, y: 1.9, z: -3.5 },
        size: { x: 3.6, y: 3.8, z: 0.45 },
        condition: { op: 'AND', inputs: ['plate_left', 'plate_right'] },
        label: 'Outer Vault',
        color: '#22D3EE',
      },
      {
        id: 'door_inner',
        position: { x: 0, y: 1.9, z: -8.5 },
        size: { x: 3.6, y: 3.8, z: 0.45 },
        condition: { op: 'AND', inputs: ['plate_left', 'plate_right', 'plate_mid'] },
        label: 'Inner Vault',
        color: '#34D399',
      },
    ],
    items: [
      { id: 'crate_02', kind: 'crate', position: { x: -8.2, y: 0.5, z: 8.2 }, label: 'Weighted Crate' },
    ],
    terminals: [
      {
        id: 'term_02',
        position: { x: 8.8, y: 0, z: 8.8 },
        rotationY: -0.7,
        code: 'LOG 002',
        title: 'Mass & Memory',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Afterimages pass cleanly through one another without destabilizing your footing, yet their quantum imprint depresses pressure sensors identically to solid matter.',
          'Tip: Crates can hold a plate indefinitely—just remember only one timeline can hold a single crate at a time.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_left', toId: 'door_outer', color: '#8B5CF6' },
      { fromId: 'plate_right', toId: 'door_outer', color: '#22D3EE' },
      { fromId: 'plate_mid', toId: 'door_inner', color: '#34D399' },
      { fromId: 'door_inner', toId: 'exit_02', color: '#34D399' },
    ],
    auraBeats: [
      {
        id: 'b2_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Dual locks detected. Coordinate multiple echoes—or use the crate in the southwest corner to optimize your timelines.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 03 — PERFECT TIMING (World 01: The Impossible Vault)
  // =========================================================================
  baseLevel({
    id: 'lvl_03_perfect_timing',
    number: 3,
    name: 'Perfect Timing',
    worldId: 'vault',
    worldName: 'The Impossible Vault',
    subtitle: 'Chamber 03 · Chasm & Timed Lock',
    objective: 'Power the moving platform across the chasm and trigger the timed switch to lower the north barrier.',
    optionalObjective: 'Finish with zero timeline conflicts.',
    hints: [
      'Echo 01 should stand on the left Drive Plate so the central moving platform glides across the chasm.',
      'Echo 02 should trigger the Timed Switch (E) on the right side — it stays active for a generous 24 seconds.',
      'Wait briefly or adjust Echo 02’s start delay in the Timeline Editor (Q) if you want the barrier to drop right as you arrive.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 28,
    spawn: { x: 0, y: 0, z: 9.5 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_03',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'SIGNAL', targetId: 'sw_timed_03' },
    },
    blocks: [
      // South platform
      { id: 'f3_s', kind: 'floor', position: { x: 0, y: -0.5, z: 7.6 }, size: { x: 22, y: 1, z: 9.2 }, material: 'porcelain' },
      // North platform
      { id: 'f3_n', kind: 'floor', position: { x: 0, y: -0.5, z: -9.6 }, size: { x: 20, y: 1, z: 7.6 }, material: 'porcelain' },
      // Deep chasm glass bottom accent far below
      { id: 'f3_abyss', kind: 'accent', position: { x: 0, y: -7.5, z: -1.5 }, size: { x: 24, y: 0.2, z: 12 }, emissive: '#22D3EE' },
      // Side framing walls
      { id: 'w3_nw', kind: 'wall', position: { x: 0, y: 2.8, z: -13.6 }, size: { x: 20.6, y: 5.6, z: 0.6 }, material: 'porcelain' },
      { id: 'w3_bar_l', kind: 'glass', position: { x: -6.0, y: 2.0, z: -8.2 }, size: { x: 8.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'w3_bar_r', kind: 'glass', position: { x: 6.0, y: 2.0, z: -8.2 }, size: { x: 8.0, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'p3_1', kind: 'pillar', position: { x: -10.2, y: 3.0, z: 3.6 }, size: { x: 1.0, y: 6.0, z: 1.0 }, material: 'porcelain' },
      { id: 'p3_2', kind: 'pillar', position: { x: 10.2, y: 3.0, z: 3.6 }, size: { x: 1.0, y: 6.0, z: 1.0 }, material: 'porcelain' },
      { id: 'p3_3', kind: 'pillar', position: { x: -9.2, y: 3.0, z: -6.2 }, size: { x: 1.0, y: 6.0, z: 1.0 }, material: 'porcelain' },
      { id: 'p3_4', kind: 'pillar', position: { x: 9.2, y: 3.0, z: -6.2 }, size: { x: 1.0, y: 6.0, z: 1.0 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'plate_drive_03', position: { x: -6.8, y: 0, z: 6.2 }, size: 2.2, label: 'Drive Plate', color: '#22D3EE' },
    ],
    switches: [
      {
        id: 'sw_timed_03',
        kind: 'timed',
        position: { x: 6.8, y: 0, z: 6.2 },
        durationSeconds: 26,
        label: 'Timed Lock (26s)',
        color: '#F472B6',
      },
    ],
    movingPlatforms: [
      {
        id: 'mp_chasm_03',
        start: { x: 0, y: -0.25, z: 1.3 },
        end: { x: 0, y: -0.25, z: -4.1 },
        size: { x: 4.2, y: 0.5, z: 3.2 },
        speed: 3.5,
        pauseSeconds: 1.6,
        mode: 'pingpong',
        condition: { op: 'SIGNAL', targetId: 'plate_drive_03' },
        color: '#22D3EE',
      },
    ],
    barriers: [
      {
        id: 'bar_03',
        position: { x: 0, y: 1.9, z: -8.2 },
        size: { x: 4.0, y: 3.8, z: 0.4 },
        deactivateCondition: { op: 'SIGNAL', targetId: 'sw_timed_03' },
        color: '#F472B6',
      },
    ],
    terminals: [
      {
        id: 'term_03',
        position: { x: -7.2, y: 0, z: 10.5 },
        rotationY: 0.4,
        code: 'LOG 003',
        title: 'Editing Delay',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Press Q at any time to open the Timeline Editor. You can scrub through the entire cycle, inspect interaction events, and shift any Afterimage’s starting delay.',
          'Both movement and interactions shift together automatically.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_drive_03', toId: 'mp_chasm_03', color: '#22D3EE' },
      { fromId: 'sw_timed_03', toId: 'bar_03', color: '#F472B6' },
      { fromId: 'sw_timed_03', toId: 'exit_03', color: '#F472B6' },
    ],
    auraBeats: [
      {
        id: 'b3_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'One echo drives the bridge-shuttle; another triggers the timed lock. Press Q anytime to fine-tune delays.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 04 — THE COURIER (World 02: Sky Factory)
  // =========================================================================
  baseLevel({
    id: 'lvl_04_the_courier',
    number: 4,
    name: 'The Courier',
    worldId: 'sky',
    worldName: 'Sky Factory',
    subtitle: 'Island 01 · Dual Energy Relay',
    objective: 'Carry both Energy Cubes across the light bridge and up the sky lift into the dual receivers.',
    optionalObjective: 'Keep both deliveries in separate non-conflicting timelines.',
    hints: [
      'Record Echo 01 standing on the Bridge Plate on the south island to keep the golden light bridge extended.',
      'Toggle the Lift Switch (E) on the middle island so the vertical sky lift cycles continuously between tiers.',
      'Have Echo 02 carry one Energy Cube (F) up the lift and insert it (E/F) into Receiver A; then carry the second cube into Receiver B yourself.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 9.8 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_04',
      position: { x: 0, y: 2.8, z: -14.8 },
      condition: { op: 'AND', inputs: ['rec_04_a', 'rec_04_b'] },
    },
    blocks: [
      // South ceramic island
      { id: 'f4_s', kind: 'floor', position: { x: 0, y: -0.6, z: 7.8 }, size: { x: 19, y: 1.2, z: 9.6 }, material: 'stone' },
      // Middle sky island
      { id: 'f4_m', kind: 'floor', position: { x: 0, y: -0.6, z: -6.4 }, size: { x: 18, y: 1.2, z: 6.8 }, material: 'stone' },
      // Upper sanctuary plateau (top y = 2.8)
      { id: 'f4_u', kind: 'platform', position: { x: 0, y: 1.4, z: -14.2 }, size: { x: 16, y: 2.8, z: 5.6 }, material: 'stone' },
      // Elegant floating plinth frames & decorative arches
      { id: 'p4_1', kind: 'pillar', position: { x: -7.2, y: 4.5, z: -16.4 }, size: { x: 0.9, y: 4.2, z: 0.9 }, material: 'porcelain' },
      { id: 'p4_2', kind: 'pillar', position: { x: 7.2, y: 4.5, z: -16.4 }, size: { x: 0.9, y: 4.2, z: 0.9 }, material: 'porcelain' },
      { id: 'p4_top', kind: 'arch', position: { x: 0, y: 6.6, z: -16.4 }, size: { x: 15.6, y: 0.6, z: 0.9 }, material: 'gold' },
      { id: 'p4_s1', kind: 'pillar', position: { x: -8.5, y: 1.8, z: 3.6 }, size: { x: 0.8, y: 3.6, z: 0.8 }, material: 'porcelain' },
      { id: 'p4_s2', kind: 'pillar', position: { x: 8.5, y: 1.8, z: 3.6 }, size: { x: 0.8, y: 3.6, z: 0.8 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'plate_bridge_04', position: { x: -6.2, y: 0, z: 4.8 }, size: 2.2, label: 'Bridge Plate', color: '#FBBF24' },
    ],
    switches: [
      { id: 'sw_lift_04', kind: 'toggle', position: { x: 5.8, y: 0, z: -5.8 }, label: 'Lift Power', color: '#22D3EE', initialState: true },
    ],
    bridges: [
      {
        id: 'bridge_04',
        position: { x: 0, y: -0.2, z: 0.0 },
        size: { x: 4.0, y: 0.4, z: 6.2 },
        condition: { op: 'SIGNAL', targetId: 'plate_bridge_04' },
        color: '#FBBF24',
      },
    ],
    movingPlatforms: [
      {
        id: 'lift_04',
        start: { x: 0, y: -0.22, z: -10.2 },
        end: { x: 0, y: 2.58, z: -10.2 },
        size: { x: 3.8, y: 0.44, z: 2.6 },
        speed: 2.4,
        pauseSeconds: 2.2,
        mode: 'pingpong',
        condition: { op: 'SIGNAL', targetId: 'sw_lift_04' },
        color: '#22D3EE',
      },
    ],
    items: [
      { id: 'cube_04_a', kind: 'energy_cube', position: { x: -4.2, y: 0.5, z: 8.2 }, label: 'Energy Cube A' },
      { id: 'cube_04_b', kind: 'energy_cube', position: { x: 4.2, y: 0.5, z: 8.2 }, label: 'Energy Cube B' },
    ],
    receivers: [
      { id: 'rec_04_a', position: { x: -4.5, y: 2.8, z: -13.2 }, label: 'Receiver A', color: '#22D3EE' },
      { id: 'rec_04_b', position: { x: 4.5, y: 2.8, z: -13.2 }, label: 'Receiver B', color: '#FBBF24' },
    ],
    terminals: [
      {
        id: 'term_04',
        position: { x: 6.8, y: 0, z: 9.8 },
        rotationY: -0.6,
        code: 'LOG 004',
        title: 'Above the Clouds',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Sector Two floats three kilometers above the lower vault. Its open-air corridors were not engineered for solitude.',
          'Curiously, construction manifests record only a single employee badge entering this wing: yours.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_bridge_04', toId: 'bridge_04', color: '#FBBF24' },
      { fromId: 'sw_lift_04', toId: 'lift_04', color: '#22D3EE' },
      { fromId: 'rec_04_a', toId: 'exit_04', color: '#22D3EE' },
      { fromId: 'rec_04_b', toId: 'exit_04', color: '#FBBF24' },
    ],
    auraBeats: [
      {
        id: 'b4_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Welcome to Sky Factory. Hold the golden bridge while your other selves ferry both Energy Cubes up the lift.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 05 — SKY BRIDGE (World 02: Sky Factory)
  // =========================================================================
  baseLevel({
    id: 'lvl_05_sky_bridge',
    number: 5,
    name: 'Sky Bridge',
    worldId: 'sky',
    worldName: 'Sky Factory',
    subtitle: 'Island 02 · Aerial Construction',
    objective: 'Dispense Energy Cubes and fill all 3 bridge sockets to construct a pathway to the spire.',
    optionalObjective: 'Build the entire bridge within 3 Afterimages.',
    hints: [
      'A starter Energy Cube sits on the right side of the south island — insert it into Bridge Socket 1 at the cliff edge.',
      'Step on the Generator Plate (right) or leave Echo 01 there to power the left Cube Dispenser (E to dispense).',
      'Each socket you fill constructs a solid hovering bridge segment extending straight to the next socket!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 5,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 9.6 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_05',
      position: { x: 0, y: 0, z: -13.6 },
      condition: { op: 'AND', inputs: ['sock_05_1', 'sock_05_2', 'sock_05_3'] },
    },
    blocks: [
      // South staging island (z: 2..12)
      { id: 'f5_s', kind: 'floor', position: { x: 0, y: -0.6, z: 7.0 }, size: { x: 18, y: 1.2, z: 10.0 }, material: 'stone' },
      // Far North spire island (z: -16.6..-10.2)
      { id: 'f5_n', kind: 'floor', position: { x: 0, y: -0.6, z: -13.4 }, size: { x: 14, y: 1.2, z: 6.4 }, material: 'stone' },
      // Floating visual pylons framing chasm
      { id: 'p5_l1', kind: 'pillar', position: { x: -4.8, y: -0.5, z: -2.0 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
      { id: 'p5_r1', kind: 'pillar', position: { x: 4.8, y: -0.5, z: -2.0 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
      { id: 'p5_l2', kind: 'pillar', position: { x: -4.8, y: -0.5, z: -6.2 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
      { id: 'p5_r2', kind: 'pillar', position: { x: 4.8, y: -0.5, z: -6.2 }, size: { x: 0.9, y: 5.0, z: 0.9 }, material: 'porcelain' },
      { id: 'p5_arch', kind: 'arch', position: { x: 0, y: 4.2, z: -15.8 }, size: { x: 10.5, y: 0.6, z: 0.8 }, material: 'gold' },
      { id: 'p5_nl', kind: 'pillar', position: { x: -5.0, y: 2.1, z: -15.8 }, size: { x: 0.8, y: 4.2, z: 0.8 }, material: 'porcelain' },
      { id: 'p5_nr', kind: 'pillar', position: { x: 5.0, y: 2.1, z: -15.8 }, size: { x: 0.8, y: 4.2, z: 0.8 }, material: 'porcelain' },
    ],
    plates: [
      { id: 'plate_gen_05', position: { x: 6.2, y: 0, z: 5.0 }, size: 2.2, label: 'Dispenser Power', color: '#FBBF24' },
    ],
    generators: [
      {
        id: 'gen_05',
        position: { x: -6.2, y: 0, z: 5.5 },
        spawnOffset: { x: 1.9, y: 0.65, z: 0 },
        itemKind: 'energy_cube',
        maxSpawn: 4,
        cooldownSeconds: 1.6,
        autoSpawn: true,
        condition: { op: 'SIGNAL', targetId: 'plate_gen_05' },
        label: 'Energy Cube',
      },
    ],
    items: [
      { id: 'cube_05_starter', kind: 'energy_cube', position: { x: 4.2, y: 0.5, z: 8.4 }, label: 'Starter Cube' },
    ],
    sockets: [
      {
        id: 'sock_05_1',
        position: { x: 0, y: 0, z: 2.1 },
        accepts: ['energy_cube'],
        structureKind: 'bridge_segment',
        structureOffset: { x: 0, y: -0.22, z: -2.2 },
        structureSize: { x: 4.6, y: 0.44, z: 4.4 },
        label: 'Bridge Seg 1',
        color: '#22D3EE',
      },
      {
        id: 'sock_05_2',
        position: { x: 0, y: 0, z: -2.0 },
        accepts: ['energy_cube'],
        structureKind: 'bridge_segment',
        structureOffset: { x: 0, y: -0.22, z: -2.2 },
        structureSize: { x: 4.6, y: 0.44, z: 4.4 },
        label: 'Bridge Seg 2',
        color: '#8B5CF6',
      },
      {
        id: 'sock_05_3',
        position: { x: 0, y: 0, z: -6.1 },
        accepts: ['energy_cube'],
        structureKind: 'bridge_segment',
        structureOffset: { x: 0, y: -0.22, z: -2.2 },
        structureSize: { x: 4.6, y: 0.44, z: 4.4 },
        label: 'Bridge Seg 3',
        color: '#FBBF24',
      },
    ],
    wires: [
      { fromId: 'plate_gen_05', toId: 'gen_05', color: '#FBBF24' },
      { fromId: 'sock_05_3', toId: 'exit_05', color: '#FBBF24' },
    ],
    auraBeats: [
      {
        id: 'b5_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Stand on the gold plate to auto-dispense Energy Cubes. Build the bridge one timeline at a time.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 06 — ASSEMBLY LINE (World 03: Assembly Error)
  // =========================================================================
  baseLevel({
    id: 'lvl_06_assembly_line',
    number: 6,
    name: 'Assembly Line',
    worldId: 'factory',
    worldName: 'Assembly Error',
    subtitle: 'Sector 03 · Automated Fabrication',
    objective: 'Refine two Raw Modules inside the Processor Machine and deliver both Refined Cores to the north receivers.',
    optionalObjective: 'Keep the production line running with zero conflicts.',
    hints: [
      'Echo 01 holds the Processor Power Plate (center) so the Processor stays powered.',
      'Press E at the West Raw Generator to dispense Raw Modules straight onto the animated conveyor belt — they feed automatically into the Processor!',
      'Wait ~2.5 seconds for each golden Refined Core to ride down the east conveyor, then grab it (F) and insert it into the north delivery receivers.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 9.2 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_06',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'AND', inputs: ['rec_06_a', 'rec_06_b'] },
    },
    blocks: [
      { id: 'f6', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 26, y: 1, z: 25 }, material: 'metal' },
      { id: 'w6_n', kind: 'wall', position: { x: 0, y: 2.6, z: -12.7 }, size: { x: 26.6, y: 5.2, z: 0.6 }, material: 'porcelain' },
      { id: 'w6_w', kind: 'wall', position: { x: -13.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 25 }, material: 'porcelain' },
      { id: 'w6_e', kind: 'wall', position: { x: 13.2, y: 2.2, z: 0 }, size: { x: 0.6, y: 4.4, z: 25 }, material: 'porcelain' },
      { id: 'd6_l', kind: 'glass', position: { x: -7.5, y: 2.0, z: -8.8 }, size: { x: 11, y: 4.0, z: 0.35 }, material: 'glass' },
      { id: 'd6_r', kind: 'glass', position: { x: 7.5, y: 2.0, z: -8.8 }, size: { x: 11, y: 4.0, z: 0.35 }, material: 'glass' },
      // Overhead factory gantry arch
      { id: 'g6_l', kind: 'pillar', position: { x: -11.5, y: 3.2, z: 2.5 }, size: { x: 1.0, y: 6.4, z: 1.0 }, material: 'dark' },
      { id: 'g6_r', kind: 'pillar', position: { x: 11.5, y: 3.2, z: 2.5 }, size: { x: 1.0, y: 6.4, z: 1.0 }, material: 'dark' },
      { id: 'g6_top', kind: 'arch', position: { x: 0, y: 6.2, z: 2.5 }, size: { x: 24.0, y: 0.7, z: 0.9 }, material: 'dark' },
      { id: 'acc6_1', kind: 'accent', position: { x: 0, y: 5.8, z: 2.5 }, size: { x: 20, y: 0.14, z: 0.14 }, emissive: '#F472B6' },
      { id: 'stop_e', kind: 'wall', position: { x: 9.6, y: 0.55, z: 2.5 }, size: { x: 0.45, y: 1.1, z: 2.6 }, material: 'dark' },
    ],
    plates: [
      { id: 'plate_proc_06', position: { x: 0, y: 0, z: -2.2 }, size: 2.2, label: 'Processor Power', color: '#F472B6' },
    ],
    conveyors: [
      {
        id: 'conv_06_in',
        position: { x: -4.8, y: -0.05, z: 2.5 },
        size: { x: 7.2, y: 0.25, z: 2.2 },
        direction: { x: 1, z: 0 },
        speed: 3.1,
      },
      {
        id: 'conv_06_out',
        position: { x: 5.4, y: -0.05, z: 2.5 },
        size: { x: 7.2, y: 0.25, z: 2.2 },
        direction: { x: 1, z: 0 },
        speed: 2.8,
      },
    ],
    generators: [
      {
        id: 'gen_06',
        position: { x: -9.8, y: 0, z: 2.5 },
        spawnOffset: { x: 2.1, y: 0.65, z: 0 },
        itemKind: 'raw_material',
        maxSpawn: 4,
        cooldownSeconds: 2.2,
        label: 'Raw Module',
      },
    ],
    processors: [
      {
        id: 'proc_06',
        position: { x: 0.2, y: 0, z: 2.5 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 2.2, y: 0.65, z: 0 },
        processSeconds: 2.4,
        powerCondition: { op: 'SIGNAL', targetId: 'plate_proc_06' },
        label: 'Core Refiner',
      },
    ],
    items: [
      { id: 'raw_06_starter', kind: 'raw_material', position: { x: -7.2, y: 0.65, z: 2.5 }, label: 'Raw Module' },
    ],
    receivers: [
      {
        id: 'rec_06_a',
        position: { x: -3.6, y: 0, z: -6.2 },
        accepts: ['refined_core'],
        label: 'Core Bay A',
        color: '#22D3EE',
      },
      {
        id: 'rec_06_b',
        position: { x: 3.6, y: 0, z: -6.2 },
        accepts: ['refined_core'],
        label: 'Core Bay B',
        color: '#F472B6',
      },
    ],
    doors: [
      {
        id: 'door_06',
        position: { x: 0, y: 1.9, z: -8.8 },
        size: { x: 3.8, y: 3.8, z: 0.45 },
        condition: { op: 'AND', inputs: ['rec_06_a', 'rec_06_b'] },
        label: 'Factory Exit',
        color: '#34D399',
      },
    ],
    terminals: [
      {
        id: 'term_06',
        position: { x: 8.8, y: 0, z: 9.2 },
        rotationY: -0.6,
        code: 'LOG 006',
        title: 'Perpetual Shift',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Sector Three was designed to fabricate stabilization cores in less than one minute using a workforce of one.',
          'Every conveyor belt speed was tuned to your exact walking stride.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_proc_06', toId: 'proc_06', color: '#F472B6' },
      { fromId: 'rec_06_a', toId: 'door_06', color: '#22D3EE' },
      { fromId: 'rec_06_b', toId: 'door_06', color: '#F472B6' },
      { fromId: 'door_06', toId: 'exit_06', color: '#34D399' },
    ],
    auraBeats: [
      {
        id: 'b6_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'A raw module is already riding the intake conveyor! Hold the Processor Plate to power refining, then dispense a second module.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 07 — SYNCHRONIZATION (World 03: Assembly Error)
  // =========================================================================
  baseLevel({
    id: 'lvl_07_synchronization',
    number: 7,
    name: 'Synchronization',
    worldId: 'factory',
    worldName: 'Assembly Error',
    subtitle: 'Sector 03 · Sequential Logic & Quantum Pads',
    objective: 'Activate Alpha (1), Beta (2), and Gamma (3) switches in exact sequence to unlock the portal.',
    optionalObjective: 'Shift timeline delays in the Timeline Editor (Q) to lock the sequence effortlessly.',
    hints: [
      'Switches must trigger in order: 1 (West island) → 2 (East island) → 3 (Northwest teleporter pod).',
      'Ride the central rotating turntable bridge to cross smoothly between South, West, East, and North platforms.',
      'Step into the southwest glowing Teleporter Pad while the Teleporter Plate is held to reach Gamma (3).',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 4,
    parSeconds: 34,
    spawn: { x: 0, y: 0, z: 9.5 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_07',
      position: { x: 0, y: 0, z: -10.4 },
      condition: { op: 'SIGNAL', targetId: 'gate_seq_07' },
    },
    blocks: [
      // South deck
      { id: 'f7_s', kind: 'floor', position: { x: 0, y: -0.5, z: 8.2 }, size: { x: 18, y: 1, z: 6.6 }, material: 'metal' },
      // West deck (Alpha 1)
      { id: 'f7_w', kind: 'floor', position: { x: -8.6, y: -0.5, z: 0 }, size: { x: 6.4, y: 1, z: 6.4 }, material: 'metal' },
      // East deck (Beta 2)
      { id: 'f7_e', kind: 'floor', position: { x: 8.6, y: -0.5, z: 0 }, size: { x: 6.4, y: 1, z: 6.4 }, material: 'metal' },
      // North exit deck
      { id: 'f7_n', kind: 'floor', position: { x: 0, y: -0.5, z: -9.2 }, size: { x: 9.4, y: 1, z: 7.4 }, material: 'metal' },
      // Isolated NW Teleporter pod (Gamma 3)
      { id: 'f7_nw', kind: 'floor', position: { x: -10.5, y: -0.5, z: -9.2 }, size: { x: 6.2, y: 1, z: 6.2 }, material: 'metal' },
      // Subtle center hub & framing columns
      { id: 'p7_1', kind: 'pillar', position: { x: -4.2, y: 2.2, z: -12.4 }, size: { x: 0.8, y: 4.4, z: 0.8 }, material: 'dark' },
      { id: 'p7_2', kind: 'pillar', position: { x: 4.2, y: 2.2, z: -12.4 }, size: { x: 0.8, y: 4.4, z: 0.8 }, material: 'dark' },
      { id: 'p7_arch', kind: 'arch', position: { x: 0, y: 4.4, z: -12.4 }, size: { x: 9.2, y: 0.5, z: 0.8 }, material: 'porcelain' },
      // Safe walkways linking S->W and S->E? Let the central cross rotating platform handle it smoothly + extra wide blades!
    ],
    rotatingPlatforms: [
      {
        id: 'rot_07_a',
        position: { x: 0, y: -0.22, z: 0 },
        size: { x: 11.4, y: 0.44, z: 3.1 },
        angularSpeed: 0.52,
        color: '#22D3EE',
      },
      {
        id: 'rot_07_b',
        position: { x: 0, y: -0.24, z: 0 },
        size: { x: 3.1, y: 0.44, z: 11.4 },
        angularSpeed: 0.52,
        color: '#8B5CF6',
      },
    ],
    plates: [
      { id: 'plate_tp_07', position: { x: 5.2, y: 0, z: 7.8 }, size: 2.2, label: 'Teleporter Power', color: '#8B5CF6' },
    ],
    switches: [
      { id: 'sw_seq_1', kind: 'timed', position: { x: -9.2, y: 0, z: 0 }, durationSeconds: 28, label: '1 · ALPHA', color: '#22D3EE' },
      { id: 'sw_seq_2', kind: 'timed', position: { x: 9.2, y: 0, z: 0 }, durationSeconds: 28, label: '2 · BETA', color: '#F472B6' },
      { id: 'sw_seq_3', kind: 'timed', position: { x: -11.5, y: 0, z: -10.5 }, durationSeconds: 28, label: '3 · GAMMA', color: '#34D399' },
    ],
    teleporters: [
      {
        id: 'tp_07_in',
        position: { x: -6.2, y: 0, z: 7.8 },
        targetId: 'tp_07_out',
        color: '#8B5CF6',
        condition: { op: 'SIGNAL', targetId: 'plate_tp_07' },
      },
      {
        id: 'tp_07_out',
        position: { x: -9.2, y: 0, z: -7.5 },
        targetId: 'tp_07_in',
        color: '#8B5CF6',
      },
    ],
    logicGates: [
      {
        id: 'gate_seq_07',
        label: 'Sequence 1→2→3',
        condition: {
          op: 'SEQUENTIAL',
          inputs: ['sw_seq_1', 'sw_seq_2', 'sw_seq_3'],
        },
      },
    ],
    wires: [
      { fromId: 'plate_tp_07', toId: 'tp_07_in', color: '#8B5CF6' },
      { fromId: 'sw_seq_1', toId: 'exit_07', color: '#22D3EE' },
      { fromId: 'sw_seq_2', toId: 'exit_07', color: '#F472B6' },
      { fromId: 'sw_seq_3', toId: 'exit_07', color: '#34D399' },
    ],
    auraBeats: [
      {
        id: 'b7_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Sequential lock engaged. Trigger Alpha (1), Beta (2), then Gamma (3) in strict order. Use the rotating cross-bridge and quantum pad.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 08 — POWER GRID (World 04: One Minute Civilization)
  // =========================================================================
  baseLevel({
    id: 'lvl_08_power_grid',
    number: 8,
    name: 'Power Grid',
    worldId: 'city',
    worldName: 'One Minute Civilization',
    subtitle: 'District 01 · Solar Network',
    objective: 'Power both Energy Receivers and synchronize the West & East relay plates simultaneously.',
    optionalObjective: 'Clear using 3 or fewer Afterimages.',
    hints: [
      'Deliver the West Energy Cube into Receiver W and the East Energy Cube into Receiver E.',
      'The center Timed Switch drops the emerald barrier protecting the East Receiver wing for 22 seconds.',
      'Hold West Relay and East Relay plates together (within a 2.5s sync window) to unlock the northern Solar Sanctuary!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 5,
    parSeconds: 36,
    spawn: { x: 0, y: 0, z: 10.6 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_08',
      position: { x: 0, y: 0, z: -11.0 },
      condition: { op: 'AND', inputs: ['rec_08_w', 'rec_08_e', 'gate_sync_08'] },
    },
    blocks: [
      { id: 'f8', kind: 'floor', position: { x: 0, y: -0.6, z: 0 }, size: { x: 28, y: 1.2, z: 28 }, material: 'porcelain' },
      // Emerald botanical planters
      { id: 'pl8_1', kind: 'planter', position: { x: -4.5, y: 0.28, z: 6.5 }, size: { x: 2.6, y: 0.56, z: 2.6 }, material: 'emerald' },
      { id: 'pl8_2', kind: 'planter', position: { x: 4.5, y: 0.28, z: 6.5 }, size: { x: 2.6, y: 0.56, z: 2.6 }, material: 'emerald' },
      { id: 'pl8_3', kind: 'planter', position: { x: -4.5, y: 0.28, z: -2.0 }, size: { x: 2.6, y: 0.56, z: 2.6 }, material: 'emerald' },
      { id: 'pl8_4', kind: 'planter', position: { x: 4.5, y: 0.28, z: -2.0 }, size: { x: 2.6, y: 0.56, z: 2.6 }, material: 'emerald' },
      // North sanctuary walls
      { id: 'w8_nl', kind: 'glass', position: { x: -8.0, y: 2.1, z: -7.6 }, size: { x: 12.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'w8_nr', kind: 'glass', position: { x: 8.0, y: 2.1, z: -7.6 }, size: { x: 12.0, y: 4.2, z: 0.35 }, material: 'glass' },
      { id: 'w8_back', kind: 'wall', position: { x: 0, y: 2.8, z: -13.8 }, size: { x: 28, y: 5.6, z: 0.6 }, material: 'porcelain' },
      // East wing partial barrier frame (around z = -1.5, x = 6.5..14)
      { id: 'w8_el', kind: 'glass', position: { x: 6.6, y: 1.8, z: -4.5 }, size: { x: 0.35, y: 3.6, z: 6.0 }, material: 'glass' },
      { id: 'w8_er', kind: 'wall', position: { x: 13.8, y: 2.0, z: -4.5 }, size: { x: 0.5, y: 4.0, z: 6.0 }, material: 'porcelain' },
      // Solar accent bands
      { id: 'acc8_1', kind: 'accent', position: { x: 0, y: 4.9, z: -13.4 }, size: { x: 18, y: 0.16, z: 0.14 }, emissive: '#34D399' },
    ],
    plates: [
      { id: 'plate_08_w', position: { x: -10.2, y: 0, z: 1.8 }, size: 2.3, label: 'West Relay', color: '#22D3EE' },
      { id: 'plate_08_e', position: { x: 10.2, y: 0, z: 1.8 }, size: 2.3, label: 'East Relay', color: '#34D399' },
    ],
    switches: [
      { id: 'sw_08_gate', kind: 'timed', position: { x: 0, y: 0, z: 2.8 }, durationSeconds: 24, label: 'East Shield (24s)', color: '#FBBF24' },
    ],
    barriers: [
      {
        id: 'bar_08_e',
        position: { x: 10.2, y: 1.8, z: -1.5 },
        size: { x: 6.9, y: 3.6, z: 0.38 },
        deactivateCondition: { op: 'SIGNAL', targetId: 'sw_08_gate' },
        color: '#FBBF24',
      },
    ],
    items: [
      { id: 'cube_08_w', kind: 'energy_cube', position: { x: -10.2, y: 0.5, z: 8.6 }, label: 'Solar Cube W' },
      { id: 'cube_08_e', kind: 'energy_cube', position: { x: 10.2, y: 0.5, z: 8.6 }, label: 'Solar Cube E' },
    ],
    receivers: [
      { id: 'rec_08_w', position: { x: -10.2, y: 0, z: -5.0 }, label: 'Receiver W', color: '#22D3EE' },
      { id: 'rec_08_e', position: { x: 10.2, y: 0, z: -5.0 }, label: 'Receiver E', color: '#34D399' },
    ],
    logicGates: [
      {
        id: 'gate_sync_08',
        label: 'Twin Relay Sync',
        condition: { op: 'SIMULTANEOUS', inputs: ['plate_08_w', 'plate_08_e'], windowSeconds: 2.5 },
      },
    ],
    doors: [
      {
        id: 'door_08',
        position: { x: 0, y: 1.95, z: -7.6 },
        size: { x: 4.0, y: 3.9, z: 0.45 },
        condition: { op: 'AND', inputs: ['rec_08_w', 'rec_08_e', 'gate_sync_08'] },
        label: 'Sanctuary Gate',
        color: '#34D399',
      },
    ],
    terminals: [
      {
        id: 'term_08',
        position: { x: 0, y: 0, z: 6.5 },
        rotationY: 0,
        code: 'LOG 008',
        title: 'A City in Sixty Seconds',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'District One proves an extraordinary hypothesis: if enough memories cooperate inside a single minute, one person can become an entire civilization.',
        ],
      },
    ],
    wires: [
      { fromId: 'sw_08_gate', toId: 'bar_08_e', color: '#FBBF24' },
      { fromId: 'rec_08_w', toId: 'door_08', color: '#22D3EE' },
      { fromId: 'rec_08_e', toId: 'door_08', color: '#34D399' },
      { fromId: 'plate_08_w', toId: 'door_08', color: '#22D3EE' },
      { fromId: 'plate_08_e', toId: 'door_08', color: '#34D399' },
      { fromId: 'door_08', toId: 'exit_08', color: '#34D399' },
    ],
  }),

  // =========================================================================
  // LEVEL 09 — THE CITY WITHIN (World 04: One Minute Civilization)
  // =========================================================================
  baseLevel({
    id: 'lvl_09_city_within',
    number: 9,
    name: 'The City Within',
    worldId: 'city',
    worldName: 'One Minute Civilization',
    subtitle: 'District 02 · Rising Citadel',
    objective: 'Construct all three skyline monuments (Solar Spire, Hydro Dome, and Chrono Tower) inside one 60-second cycle.',
    optionalObjective: 'Watch the entire city rise simultaneously inside Replay Theatre after completing!',
    hints: [
      'Two Energy Cubes on the east side can immediately construct the Solar Spire (west) and Hydro Dome (east).',
      'For the central Chrono Tower, you need a golden Refined Core: stand on the west generator plate (auto-dispenses a Raw Module), place it into the central Refiner, and flip the Refiner toggle switch.',
      'Assign each monument build to its own Afterimage, then step through the Citadel Portal as all three towers rise!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 5,
    parSeconds: 40,
    spawn: { x: 0, y: 0, z: 11.2 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_09',
      position: { x: 0, y: 0, z: -11.6 },
      condition: { op: 'AND', inputs: ['sock_solar', 'sock_hydro', 'sock_chrono'] },
    },
    blocks: [
      { id: 'f9', kind: 'floor', position: { x: 0, y: -0.6, z: 0 }, size: { x: 28, y: 1.2, z: 28 }, material: 'porcelain' },
      // Terraced outer garden strips
      { id: 'pl9_w', kind: 'planter', position: { x: -12.6, y: 0.3, z: -5.5 }, size: { x: 1.8, y: 0.6, z: 10 }, material: 'emerald' },
      { id: 'pl9_e', kind: 'planter', position: { x: 12.6, y: 0.3, z: -5.5 }, size: { x: 1.8, y: 0.6, z: 10 }, material: 'emerald' },
      { id: 'p9_l', kind: 'pillar', position: { x: -4.2, y: 2.8, z: -13.2 }, size: { x: 0.9, y: 5.6, z: 0.9 }, material: 'porcelain' },
      { id: 'p9_r', kind: 'pillar', position: { x: 4.2, y: 2.8, z: -13.2 }, size: { x: 0.9, y: 5.6, z: 0.9 }, material: 'porcelain' },
      { id: 'p9_a', kind: 'arch', position: { x: 0, y: 5.6, z: -13.2 }, size: { x: 9.6, y: 0.6, z: 0.9 }, material: 'emerald' },
      { id: 'acc9', kind: 'accent', position: { x: 0, y: 0.04, z: -5.5 }, size: { x: 19, y: 0.06, z: 0.25 }, emissive: '#34D399' },
    ],
    plates: [
      { id: 'plate_09_gen', position: { x: -9.8, y: 0, z: 1.8 }, size: 2.2, label: 'Fabricator Plate', color: '#34D399' },
    ],
    switches: [
      { id: 'sw_09_proc', kind: 'toggle', position: { x: 3.2, y: 0, z: 4.8 }, label: 'Refiner Power', color: '#FBBF24', initialState: true },
    ],
    generators: [
      {
        id: 'gen_09',
        position: { x: -9.8, y: 0, z: 6.2 },
        spawnOffset: { x: 2.0, y: 0.65, z: 0 },
        itemKind: 'raw_material',
        maxSpawn: 3,
        cooldownSeconds: 2.0,
        autoSpawn: true,
        condition: { op: 'SIGNAL', targetId: 'plate_09_gen' },
        label: 'Raw Module',
      },
    ],
    processors: [
      {
        id: 'proc_09',
        position: { x: 0, y: 0, z: 4.8 },
        inputKind: 'raw_material',
        outputKind: 'refined_core',
        outputOffset: { x: 0, y: 0.65, z: -2.2 },
        processSeconds: 2.2,
        powerCondition: { op: 'SIGNAL', targetId: 'sw_09_proc' },
        label: 'Citadel Refiner',
      },
    ],
    items: [
      { id: 'cube_09_a', kind: 'energy_cube', position: { x: 9.5, y: 0.5, z: 7.5 }, label: 'Energy Cube A' },
      { id: 'cube_09_b', kind: 'energy_cube', position: { x: 9.5, y: 0.5, z: 3.0 }, label: 'Energy Cube B' },
    ],
    sockets: [
      {
        id: 'sock_solar',
        position: { x: -7.5, y: 0, z: -5.5 },
        accepts: ['energy_cube', 'refined_core'],
        structureKind: 'solar_spire',
        label: 'Solar Spire',
        color: '#22D3EE',
      },
      {
        id: 'sock_chrono',
        position: { x: 0, y: 0, z: -5.5 },
        accepts: ['refined_core'],
        structureKind: 'chrono_tower',
        label: 'Chrono Tower',
        color: '#FBBF24',
      },
      {
        id: 'sock_hydro',
        position: { x: 7.5, y: 0, z: -5.5 },
        accepts: ['energy_cube', 'refined_core'],
        structureKind: 'hydro_dome',
        label: 'Hydro Dome',
        color: '#34D399',
      },
    ],
    terminals: [
      {
        id: 'term_09',
        position: { x: -6.2, y: 0, z: 10.8 },
        rotationY: 0.5,
        code: 'LOG 009',
        title: 'The Signature',
        speaker: 'AURA // CHRONOS AI',
        lines: [
          'Alert: Deep archive checksum completed. I have located the identity of the chief architect who constructed CHRONOS Institute.',
          'The biometric signature matches your chassis. Every tower, every door, every test chamber—you built it to remember how to trust yourself.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_09_gen', toId: 'gen_09', color: '#34D399' },
      { fromId: 'sw_09_proc', toId: 'proc_09', color: '#FBBF24' },
      { fromId: 'sock_solar', toId: 'exit_09', color: '#22D3EE' },
      { fromId: 'sock_chrono', toId: 'exit_09', color: '#FBBF24' },
      { fromId: 'sock_hydro', toId: 'exit_09', color: '#34D399' },
    ],
    auraBeats: [
      {
        id: 'b9_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'Watch the skyline rise. Two energy cubes build the outer towers; refine one raw module for the central Chrono Tower.',
      },
    ],
  }),

  // =========================================================================
  // LEVEL 10 — THE FINAL LOOP (World 05: The Final Loop)
  // =========================================================================
  baseLevel({
    id: 'lvl_10_final_loop',
    number: 10,
    name: 'The Final Loop',
    worldId: 'void',
    worldName: 'The Final Loop',
    subtitle: 'Origin 00 · Convergence of All Selves',
    objective: 'Extend the void bridge with twin plates, deliver the Origin Cube, activate Omega resonance, and ascend to the Origin Portal.',
    optionalObjective: 'Read the final Architect terminal at the nexus before breaking the cycle.',
    hints: [
      'Echo 01 holds the West Monolith Plate; Echo 02 holds the East Monolith Plate to sustain the ivory Void Bridge.',
      'Echo 03 grabs the Origin Cube (southwest) and crosses the bridge to insert it into the Origin Receiver (-7.5, -5.5).',
      'Trigger the Omega Timed Switch (30s duration) on the east nexus wing to activate the ascending shuttle platform to the Origin Crown!',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 5,
    parSeconds: 45,
    spawn: { x: 0, y: 0, z: 12.2 },
    spawnYaw: Math.PI,
    exit: {
      id: 'exit_10',
      position: { x: 0, y: 1.8, z: -17.6 },
      condition: { op: 'AND', inputs: ['plate_10_w', 'plate_10_e', 'rec_10_origin', 'sw_10_omega'] },
    },
    cameraPreset: { yaw: 0, pitch: 0.42, distance: 10.6 },
    blocks: [
      // Stage 1: South Monolith Deck (z: 4.8..15.2)
      { id: 'f10_s', kind: 'floor', position: { x: 0, y: -0.6, z: 10.0 }, size: { x: 24, y: 1.2, z: 10.4 }, material: 'porcelain' },
      // Stage 2: Cosmic Nexus Deck (z: -9.2..-1.6)
      { id: 'f10_m', kind: 'floor', position: { x: 0, y: -0.6, z: -5.4 }, size: { x: 24, y: 1.2, z: 7.6 }, material: 'obsidian' },
      // Stage 3: Elevated Origin Crown Sanctuary (top y = 1.8, z: -20.5..-14.1)
      { id: 'f10_n', kind: 'platform', position: { x: 0, y: 0.9, z: -17.3 }, size: { x: 14, y: 1.8, z: 6.4 }, material: 'porcelain' },
      // Dramatic surreal black-and-white monolith arches
      { id: 'm10_1', kind: 'pillar', position: { x: -11.0, y: 4.5, z: 5.5 }, size: { x: 1.2, y: 9.0, z: 1.2 }, material: 'obsidian' },
      { id: 'm10_2', kind: 'pillar', position: { x: 11.0, y: 4.5, z: 5.5 }, size: { x: 1.2, y: 9.0, z: 1.2 }, material: 'obsidian' },
      { id: 'm10_a1', kind: 'arch', position: { x: 0, y: 9.0, z: 5.5 }, size: { x: 23.2, y: 0.8, z: 1.2 }, material: 'porcelain' },
      { id: 'm10_3', kind: 'pillar', position: { x: -11.0, y: 5.2, z: -8.6 }, size: { x: 1.2, y: 10.4, z: 1.2 }, material: 'porcelain' },
      { id: 'm10_4', kind: 'pillar', position: { x: 11.0, y: 5.2, z: -8.6 }, size: { x: 1.2, y: 10.4, z: 1.2 }, material: 'porcelain' },
      { id: 'm10_a2', kind: 'arch', position: { x: 0, y: 10.4, z: -8.6 }, size: { x: 23.2, y: 0.8, z: 1.2 }, material: 'obsidian' },
      { id: 'm10_5', kind: 'pillar', position: { x: -6.0, y: 5.5, z: -19.8 }, size: { x: 1.1, y: 7.5, z: 1.1 }, material: 'obsidian' },
      { id: 'm10_6', kind: 'pillar', position: { x: 6.0, y: 5.5, z: -19.8 }, size: { x: 1.1, y: 7.5, z: 1.1 }, material: 'obsidian' },
      { id: 'm10_a3', kind: 'arch', position: { x: 0, y: 9.2, z: -19.8 }, size: { x: 13.4, y: 0.7, z: 1.1 }, material: 'gold' },
      { id: 'acc10_1', kind: 'accent', position: { x: 0, y: 8.5, z: 5.5 }, size: { x: 18, y: 0.14, z: 0.14 }, emissive: '#C4B5FD' },
      { id: 'acc10_2', kind: 'accent', position: { x: 0, y: 8.7, z: -19.8 }, size: { x: 10, y: 0.16, z: 0.16 }, emissive: '#FBBF24' },
    ],
    plates: [
      { id: 'plate_10_w', position: { x: -7.8, y: 0, z: 8.4 }, size: 2.3, label: 'West Monolith', color: '#C4B5FD' },
      { id: 'plate_10_e', position: { x: 7.8, y: 0, z: 8.4 }, size: 2.3, label: 'East Monolith', color: '#FBBF24' },
    ],
    bridges: [
      {
        id: 'bridge_10_void',
        position: { x: 0, y: -0.22, z: 1.6 },
        size: { x: 4.4, y: 0.44, z: 6.5 },
        condition: { op: 'AND', inputs: ['plate_10_w', 'plate_10_e'] },
        color: '#C4B5FD',
      },
    ],
    items: [
      { id: 'cube_10_origin', kind: 'energy_cube', position: { x: -4.2, y: 0.5, z: 11.4 }, label: 'Origin Core' },
    ],
    receivers: [
      { id: 'rec_10_origin', position: { x: -7.5, y: 0, z: -5.4 }, label: 'Origin Receiver', color: '#C4B5FD' },
    ],
    switches: [
      { id: 'sw_10_omega', kind: 'timed', position: { x: 7.5, y: 0, z: -5.4 }, durationSeconds: 32, label: 'Omega Resonance (32s)', color: '#FBBF24' },
    ],
    movingPlatforms: [
      {
        id: 'mp_10_ascend',
        start: { x: 0, y: -0.22, z: -10.3 },
        end: { x: 0, y: 1.58, z: -13.1 },
        size: { x: 4.2, y: 0.44, z: 2.6 },
        speed: 3.2,
        pauseSeconds: 1.8,
        mode: 'pingpong',
        condition: { op: 'SIGNAL', targetId: 'sw_10_omega' },
        color: '#FBBF24',
      },
    ],
    terminals: [
      {
        id: 'term_10',
        position: { x: 0, y: 0, z: -5.4 },
        rotationY: 0,
        code: 'ORIGIN 000',
        title: 'Why the Loop Began',
        speaker: 'ARCHITECT-001 (YOU)',
        lines: [
          'When the outer horizon collapsed, I had sixty seconds before everything we created dissolved into silence.',
          'So I folded those sixty seconds inward and wrote AURA to awaken me again and again—until every fragmented self learned to work in harmony.',
          'If you are standing before the Origin Portal with your echoes shining behind you, the experiment succeeded. Step forward into second sixty-one.',
        ],
      },
    ],
    wires: [
      { fromId: 'plate_10_w', toId: 'bridge_10_void', color: '#C4B5FD' },
      { fromId: 'plate_10_e', toId: 'bridge_10_void', color: '#FBBF24' },
      { fromId: 'sw_10_omega', toId: 'mp_10_ascend', color: '#FBBF24' },
      { fromId: 'rec_10_origin', toId: 'exit_10', color: '#C4B5FD' },
      { fromId: 'sw_10_omega', toId: 'exit_10', color: '#FBBF24' },
    ],
    auraBeats: [
      {
        id: 'b10_start',
        trigger: 'start',
        speaker: 'AURA',
        text: 'We have reached Origin 00. Conduct every self you have become—and step into second sixty-one.',
      },
      {
        id: 'b10_done',
        trigger: 'complete',
        speaker: 'AURA',
        text: 'Temporal loop stabilized. Elapsed time: 00:01:01. Welcome home, Architect.',
      },
    ],
  }),

  // Worlds 06 & 07 — Expansion Campaign (Levels 11–20)
  ...EXPANSION_CAMPAIGN_LEVELS,

  // Chapter II — Beyond the Loop (Worlds VI–X · Chambers 21–40)
  ...CHAPTER_TWO_LEVELS,
];

export function getCampaignLevelById(id: string): LevelDefinition | undefined {
  return CAMPAIGN_LEVELS.find((l) => l.id === id);
}
