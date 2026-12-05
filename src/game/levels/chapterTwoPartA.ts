import type { LevelDefinition } from '@/game/core/types';
import { baseLevel } from './schema';

/**
 * Chapter II — Beyond the Loop (Part A: Chambers 21–30)
 * - World VI: The Gravity Nexus (Chambers 21–24)
 * - World VII: The Chrono Reactor (Chambers 25–28)
 * - World VIII: The Quantum Mirage (Chambers 29–30)
 */
export const CHAPTER_TWO_PART_A: LevelDefinition[] = [
  // =========================================================================
  // CHAMBER 21 — GRAVITY SHIFT (World VI: The Gravity Nexus · Intro)
  // =========================================================================
  baseLevel({
    id: 'lvl_21_gravity_shift',
    number: 21,
    chapterId: 'ch_2',
    difficulty: 'introduction',
    name: 'Gravity Shift',
    worldId: 'gravity_nexus',
    worldName: 'The Gravity Nexus',
    subtitle: 'Chapter II · Nexus 01 · Updraft Calibration',
    objective: 'Power the violet gravity updraft with an Afterimage, ascend to the suspended deck, and engage the upper lock.',
    optionalObjective: 'Reach the Gravity Aperture using a single Afterimage.',
    hints: [
      'Hold the west Gravity Plate or press the toggle switch to energize the central updraft column.',
      'Step inside the pulsing violet shaft to float effortlessly to the upper platform (y = 4.0).',
      'With an Afterimage holding the south floor plate, press the upper north plate to unlock the aperture.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 26,
    spawn: { x: 0, y: 0, z: 9.5 },
    exit: {
      id: 'exit_21',
      position: { x: 0, y: 4.0, z: -9.8 },
      condition: { op: 'AND', inputs: ['plate_21_base', 'sw_21_upper'] },
    },
    blocks: [
      { id: 'f21_low', kind: 'floor', position: { x: 0, y: -0.5, z: 4.5 }, size: { x: 20, y: 1, z: 14 }, material: 'metal' },
      { id: 'f21_high', kind: 'platform', position: { x: 0, y: 3.5, z: -6.2 }, size: { x: 16, y: 1, z: 11 }, material: 'metal' },
      { id: 'f21_lip', kind: 'platform', position: { x: 0, y: 3.5, z: -0.2 }, size: { x: 5.5, y: 1, z: 2.2 }, material: 'metal' },
      { id: 'p21_1', kind: 'pillar', position: { x: -8.5, y: 3.8, z: -10.5 }, size: { x: 1.1, y: 7.6, z: 1.1 }, material: 'metal' },
      { id: 'p21_2', kind: 'pillar', position: { x: 8.5, y: 3.8, z: -10.5 }, size: { x: 1.1, y: 7.6, z: 1.1 }, material: 'metal' },
      { id: 'a21_1', kind: 'accent', position: { x: 0, y: 4.1, z: -1.3 }, size: { x: 15, y: 0.14, z: 0.14 }, emissive: '#A855F7' },
      { id: 'a21_2', kind: 'accent', position: { x: 0, y: 0.05, z: 2.2 }, size: { x: 12, y: 0.1, z: 0.12 }, emissive: '#C084FC' },
    ],
    plates: [
      { id: 'plate_21_base', position: { x: -5.5, y: 0, z: 5.5 }, size: 2.2, label: 'Field Plate', color: '#A855F7' },
    ],
    switches: [
      { id: 'sw_21_upper', position: { x: 4.8, y: 4.0, z: -5.2 }, kind: 'toggle', label: 'Deck Relay', color: '#C084FC' },
    ],
    gravityZones: [
      {
        id: 'gz_21_lift',
        position: { x: 0, y: 2.8, z: 2.6 },
        size: { x: 4.6, y: 6.4, z: 3.4 },
        mode: 'lift',
        liftSpeed: 6.8,
        condition: { op: 'SIGNAL', targetId: 'plate_21_base' },
        label: 'Orbital Updraft',
        color: '#A855F7',
      },
    ],
    terminals: [
      {
        id: 'term_21',
        code: 'AURA-21',
        title: 'Beyond the Loop',
        speaker: 'AURA',
        lines: ['Second sixty-one has fractured into open orbit. Welcome to Chapter II — the Gravity Nexus remembers every weightless step.'],
        position: { x: 6.8, y: 0, z: 8.2 },
        rotationY: -0.5,
      },
    ],
    wires: [
      { fromId: 'plate_21_base', toId: 'gz_21_lift', color: '#A855F7' },
      { fromId: 'plate_21_base', toId: 'exit_21', color: '#A855F7' },
      { fromId: 'sw_21_upper', toId: 'exit_21', color: '#C084FC' },
    ],
  }),

  // =========================================================================
  // CHAMBER 22 — SUSPENDED REALITY (World VI: The Gravity Nexus · Intro)
  // =========================================================================
  baseLevel({
    id: 'lvl_22_suspended_reality',
    number: 22,
    chapterId: 'ch_2',
    difficulty: 'introduction',
    name: 'Suspended Reality',
    worldId: 'gravity_nexus',
    worldName: 'The Gravity Nexus',
    subtitle: 'Chapter II · Nexus 02 · Low-G Floating Isles',
    objective: 'Cross the low-gravity chasm and hold both suspended anchor plates simultaneously to stabilize the portal.',
    optionalObjective: 'Finish inside 28 seconds using the floating shuttle.',
    hints: [
      'Flip the south Gravity Switch to enable the central Low-G zone so a single jump reaches the floating side platforms.',
      'Alternatively, power the west lift plate and ride the suspended shuttle across to the east island.',
      'Hold both Plate W and Plate E while stepping onto the north nexus island.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 30,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_22',
      position: { x: 0, y: 2.6, z: -10.5 },
      condition: { op: 'AND', inputs: ['plate_22_w', 'plate_22_e'] },
    },
    blocks: [
      { id: 'f22_s', kind: 'floor', position: { x: 0, y: -0.5, z: 8.5 }, size: { x: 16, y: 1, z: 8 }, material: 'metal' },
      { id: 'f22_mid', kind: 'platform', position: { x: 0, y: 1.0, z: 1.5 }, size: { x: 7, y: 0.9, z: 5.2 }, material: 'metal' },
      { id: 'f22_w', kind: 'platform', position: { x: -7.5, y: 2.1, z: -2.0 }, size: { x: 6.2, y: 1, z: 6.8 }, material: 'metal' },
      { id: 'f22_e', kind: 'platform', position: { x: 7.5, y: 2.1, z: -2.0 }, size: { x: 6.2, y: 1, z: 6.8 }, material: 'metal' },
      { id: 'f22_n', kind: 'platform', position: { x: 0, y: 2.1, z: -9.2 }, size: { x: 11, y: 1, z: 6.2 }, material: 'metal' },
      { id: 'f22_step_w', kind: 'platform', position: { x: -3.9, y: 1.65, z: -0.6 }, size: { x: 3.4, y: 0.7, z: 3.6 }, material: 'metal' },
      { id: 'f22_step_e', kind: 'platform', position: { x: 3.9, y: 1.65, z: -0.6 }, size: { x: 3.4, y: 0.7, z: 3.6 }, material: 'metal' },
      { id: 'a22_1', kind: 'accent', position: { x: -7.5, y: 2.66, z: -5.2 }, size: { x: 5.6, y: 0.12, z: 0.14 }, emissive: '#A855F7' },
      { id: 'a22_2', kind: 'accent', position: { x: 7.5, y: 2.66, z: -5.2 }, size: { x: 5.6, y: 0.12, z: 0.14 }, emissive: '#C084FC' },
    ],
    plates: [
      { id: 'plate_22_w', position: { x: -7.5, y: 2.6, z: -2.0 }, size: 2.3, label: 'Anchor West', color: '#A855F7' },
      { id: 'plate_22_e', position: { x: 7.5, y: 2.6, z: -2.0 }, size: 2.3, label: 'Anchor East', color: '#C084FC' },
    ],
    switches: [
      { id: 'sw_22_lowg', position: { x: -4.2, y: 0, z: 7.2 }, kind: 'toggle', label: 'Low-G Field', color: '#38BDF8' },
    ],
    movingPlatforms: [
      {
        id: 'mp_22_n',
        start: { x: 0, y: 2.2, z: -2.4 },
        end: { x: 0, y: 2.2, z: -5.6 },
        size: { x: 4.0, y: 0.7, z: 3.2 },
        speed: 3.2,
        mode: 'pingpong',
        color: '#A855F7',
      },
    ],
    bridges: [
      {
        id: 'br_22_s',
        position: { x: 0, y: -0.15, z: 4.3 },
        size: { x: 3.6, y: 0.35, z: 3.2 },
        condition: { op: 'SIGNAL', targetId: 'sw_22_lowg' },
        color: '#38BDF8',
      },
    ],
    gravityZones: [
      {
        id: 'gz_22_lowg',
        position: { x: 0, y: 3.2, z: 1.5 },
        size: { x: 22, y: 7.5, z: 15 },
        mode: 'low_g',
        condition: { op: 'SIGNAL', targetId: 'sw_22_lowg' },
        label: 'Low-G Corridor',
        color: '#38BDF8',
      },
    ],
    wires: [
      { fromId: 'sw_22_lowg', toId: 'gz_22_lowg', color: '#38BDF8' },
      { fromId: 'sw_22_lowg', toId: 'br_22_s', color: '#38BDF8' },
      { fromId: 'plate_22_w', toId: 'exit_22', color: '#A855F7' },
      { fromId: 'plate_22_e', toId: 'exit_22', color: '#C084FC' },
    ],
  }),

  // =========================================================================
  // CHAMBER 23 — INVERTED PROTOCOL (World VI: The Gravity Nexus · Intro)
  // =========================================================================
  baseLevel({
    id: 'lvl_23_inverted_protocol',
    number: 23,
    chapterId: 'ch_2',
    difficulty: 'introduction',
    name: 'Inverted Protocol',
    worldId: 'gravity_nexus',
    worldName: 'The Gravity Nexus',
    subtitle: 'Chapter II · Nexus 03 · Ceiling Inversion Walk',
    objective: 'Invert gravity to walk upside-down across the overhead deck and trigger the inverted ceiling plate.',
    optionalObjective: 'Keep both floor and ceiling anchors active with 2 timelines.',
    hints: [
      'Flip the Gravity Inversion Switch on the south wall to activate the central purple inversion corridor.',
      'Step into the inverted field to float cleanly onto the ceiling underside (y = 6.0) and walk north upside-down.',
      'Leave an Afterimage standing on the inverted ceiling plate while your live self crosses on the floor below to the exit.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_23',
      position: { x: 0, y: 0, z: -10.4 },
      condition: { op: 'AND', inputs: ['plate_23_ceil', 'plate_23_floor'] },
    },
    blocks: [
      { id: 'f23_floor', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 20, y: 1, z: 24 }, material: 'metal' },
      // Overhead ceiling deck underside sits exactly at y = 6.0 (center 6.45, height 0.9)
      { id: 'f23_ceil', kind: 'platform', position: { x: 0, y: 6.45, z: -0.5 }, size: { x: 9.0, y: 0.9, z: 14.0 }, material: 'metal' },
      { id: 'w23_l', kind: 'glass', position: { x: -6.8, y: 2.8, z: -6.4 }, size: { x: 6.4, y: 5.6, z: 0.35 }, material: 'glass' },
      { id: 'w23_r', kind: 'glass', position: { x: 6.8, y: 2.8, z: -6.4 }, size: { x: 6.4, y: 5.6, z: 0.35 }, material: 'glass' },
      { id: 'p23_1', kind: 'pillar', position: { x: -4.8, y: 3.2, z: 6.2 }, size: { x: 0.7, y: 6.4, z: 0.7 }, material: 'metal' },
      { id: 'p23_2', kind: 'pillar', position: { x: 4.8, y: 3.2, z: 6.2 }, size: { x: 0.7, y: 6.4, z: 0.7 }, material: 'metal' },
      { id: 'p23_3', kind: 'pillar', position: { x: -4.8, y: 3.2, z: -6.2 }, size: { x: 0.7, y: 6.4, z: 0.7 }, material: 'metal' },
      { id: 'p23_4', kind: 'pillar', position: { x: 4.8, y: 3.2, z: -6.2 }, size: { x: 0.7, y: 6.4, z: 0.7 }, material: 'metal' },
      { id: 'a23_ceil', kind: 'accent', position: { x: 0, y: 5.95, z: -0.5 }, size: { x: 8.6, y: 0.1, z: 0.16 }, emissive: '#A855F7' },
    ],
    plates: [
      { id: 'plate_23_ceil', position: { x: 0, y: 6.0, z: -2.8 }, size: 2.8, inverted: true, label: 'Ceiling Plate', color: '#C084FC' },
      { id: 'plate_23_floor', position: { x: -6.8, y: 0, z: 2.5 }, size: 2.3, label: 'Floor Anchor', color: '#38BDF8' },
    ],
    switches: [
      { id: 'sw_23_inv', position: { x: 5.8, y: 0, z: 6.5 }, kind: 'toggle', label: 'Gravity Invert', color: '#A855F7' },
    ],
    doors: [
      {
        id: 'door_23',
        position: { x: 0, y: 2.1, z: -6.4 },
        size: { x: 7.2, y: 4.2, z: 0.45 },
        condition: { op: 'SIGNAL', targetId: 'plate_23_ceil' },
        color: '#C084FC',
      },
    ],
    gravityZones: [
      {
        id: 'gz_23_inv',
        position: { x: 0, y: 3.0, z: 0.2 },
        size: { x: 7.2, y: 6.0, z: 11.4 },
        mode: 'inverted',
        condition: { op: 'SIGNAL', targetId: 'sw_23_inv' },
        label: 'Inversion Field',
        color: '#A855F7',
      },
    ],
    terminals: [
      {
        id: 'term_23',
        code: 'AURA-23',
        title: 'Orientation Is Optional',
        speaker: 'AURA',
        lines: ['Afterimages remember not only where you stood, but which direction was down.'],
        position: { x: -7.6, y: 0, z: 8.8 },
        rotationY: 0.6,
      },
    ],
    wires: [
      { fromId: 'sw_23_inv', toId: 'gz_23_inv', color: '#A855F7' },
      { fromId: 'plate_23_ceil', toId: 'door_23', color: '#C084FC' },
      { fromId: 'plate_23_ceil', toId: 'exit_23', color: '#C084FC' },
      { fromId: 'plate_23_floor', toId: 'exit_23', color: '#38BDF8' },
    ],
  }),

  // =========================================================================
  // CHAMBER 24 — GRAVITY CONVERGENCE (World VI Climax · Advanced)
  // =========================================================================
  baseLevel({
    id: 'lvl_24_gravity_convergence',
    number: 24,
    chapterId: 'ch_2',
    difficulty: 'advanced',
    name: 'Gravity Convergence',
    worldId: 'gravity_nexus',
    worldName: 'The Gravity Nexus',
    subtitle: 'Chapter II · Nexus 04 · Three-Vector Triad',
    objective: 'Align low-gravity, updraft lift, and ceiling inversion simultaneously while seating the Gravity Cube.',
    optionalObjective: 'Complete World VI in 2 timelines or fewer.',
    hints: [
      'Echo 01 switches on the West Inversion field and holds the inverted ceiling plate above the west wing.',
      'Echo 02 carries the Gravity Cube onto the East Updraft plate or inserts it into the central receiver.',
      'Ride the East Lift to flip the high Nexus Relay and unlock the World VI apex portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 10.6 },
    exit: {
      id: 'exit_24',
      position: { x: 0, y: 3.6, z: -11.2 },
      condition: { op: 'AND', inputs: ['plate_24_ceil', 'rec_24_cube', 'sw_24_high'] },
    },
    blocks: [
      { id: 'f24_main', kind: 'floor', position: { x: 0, y: -0.5, z: 2.5 }, size: { x: 24, y: 1, z: 19 }, material: 'metal' },
      // West ceiling slab (underside y = 5.6)
      { id: 'f24_wceil', kind: 'platform', position: { x: -7.2, y: 6.05, z: 1.0 }, size: { x: 7.4, y: 0.9, z: 11.0 }, material: 'metal' },
      // East high platform (y = 3.6)
      { id: 'f24_ehigh', kind: 'platform', position: { x: 7.4, y: 3.1, z: -3.5 }, size: { x: 6.4, y: 1.0, z: 8.0 }, material: 'metal' },
      // North convergence exit deck (y = 3.6)
      { id: 'f24_north', kind: 'platform', position: { x: 0, y: 3.1, z: -10.2 }, size: { x: 11.0, y: 1.0, z: 6.2 }, material: 'metal' },
      { id: 'f24_ebridge', kind: 'platform', position: { x: 5.2, y: 3.1, z: -7.8 }, size: { x: 3.8, y: 0.8, z: 2.8 }, material: 'metal' },
      { id: 'a24_1', kind: 'accent', position: { x: -7.2, y: 5.55, z: 1.0 }, size: { x: 6.8, y: 0.12, z: 0.14 }, emissive: '#A855F7' },
      { id: 'a24_2', kind: 'accent', position: { x: 0, y: 3.68, z: -7.2 }, size: { x: 10.6, y: 0.12, z: 0.16 }, emissive: '#C084FC' },
    ],
    plates: [
      { id: 'plate_24_ceil', position: { x: -7.2, y: 5.6, z: -1.8 }, size: 2.8, inverted: true, label: 'West Ceiling', color: '#A855F7' },
    ],
    switches: [
      { id: 'sw_24_inv', position: { x: -4.2, y: 0, z: 7.8 }, kind: 'toggle', label: 'West Invert', color: '#A855F7' },
      { id: 'sw_24_high', position: { x: 7.4, y: 3.6, z: -5.4 }, kind: 'toggle', label: 'East Apex Relay', color: '#38BDF8' },
    ],
    items: [
      { id: 'cube_24', kind: 'energy_cube', position: { x: 3.2, y: 0.5, z: 8.2 }, label: 'Orbital Cube' },
    ],
    receivers: [
      { id: 'rec_24_cube', position: { x: 0, y: 0, z: -2.2 }, accepts: ['energy_cube'], label: 'Core Socket', color: '#C084FC' },
    ],
    gravityZones: [
      {
        id: 'gz_24_inv',
        position: { x: -7.2, y: 2.8, z: 1.0 },
        size: { x: 6.6, y: 5.6, z: 9.8 },
        mode: 'inverted',
        condition: { op: 'SIGNAL', targetId: 'sw_24_inv' },
        label: 'West Inversion',
        color: '#A855F7',
      },
      {
        id: 'gz_24_lift',
        position: { x: 7.4, y: 2.4, z: 2.8 },
        size: { x: 4.4, y: 5.6, z: 4.2 },
        mode: 'lift',
        liftSpeed: 6.8,
        condition: { op: 'SIGNAL', targetId: 'rec_24_cube' },
        label: 'East Updraft',
        color: '#38BDF8',
      },
    ],
    wires: [
      { fromId: 'sw_24_inv', toId: 'gz_24_inv', color: '#A855F7' },
      { fromId: 'rec_24_cube', toId: 'gz_24_lift', color: '#38BDF8' },
      { fromId: 'plate_24_ceil', toId: 'exit_24', color: '#A855F7' },
      { fromId: 'rec_24_cube', toId: 'exit_24', color: '#C084FC' },
      { fromId: 'sw_24_high', toId: 'exit_24', color: '#38BDF8' },
    ],
  }),

  // =========================================================================
  // CHAMBER 25 — ENERGY TRANSFER (World VII: The Chrono Reactor · Advanced)
  // =========================================================================
  baseLevel({
    id: 'lvl_25_energy_transfer',
    number: 25,
    chapterId: 'ch_2',
    difficulty: 'advanced',
    name: 'Energy Transfer',
    worldId: 'chrono_reactor',
    worldName: 'The Chrono Reactor',
    subtitle: 'Chapter II · Reactor 01 · Plasma Cell Grid',
    objective: 'Route two movable Energy Cells into the West and East Power Distribution Nodes to energize the reactor bridge.',
    optionalObjective: 'Power both nodes with only 1 Afterimage.',
    hints: [
      'Insert Energy Cell Alpha into Power Node West to extend the central orange conduit bridge.',
      'Use the north-bound conveyor belt to carry Energy Cell Beta smoothly across to Power Node East.',
      'Once both nodes glow amber, the reactor portal unlocks.',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 30,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_25',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'AND', inputs: ['rec_25_w', 'rec_25_e'] },
    },
    blocks: [
      { id: 'f25_s', kind: 'floor', position: { x: 0, y: -0.5, z: 6.2 }, size: { x: 22, y: 1, z: 10 }, material: 'dark' },
      { id: 'f25_n', kind: 'floor', position: { x: 0, y: -0.5, z: -7.6 }, size: { x: 22, y: 1, z: 10 }, material: 'dark' },
      { id: 'p25_1', kind: 'pillar', position: { x: -9.5, y: 3.5, z: -11.5 }, size: { x: 1.4, y: 7, z: 1.4 }, material: 'dark' },
      { id: 'p25_2', kind: 'pillar', position: { x: 9.5, y: 3.5, z: -11.5 }, size: { x: 1.4, y: 7, z: 1.4 }, material: 'dark' },
      { id: 'a25_1', kind: 'accent', position: { x: 0, y: 0.08, z: 1.1 }, size: { x: 21, y: 0.14, z: 0.2 }, emissive: '#F97316' },
      { id: 'a25_2', kind: 'accent', position: { x: 0, y: 0.08, z: -2.5 }, size: { x: 21, y: 0.14, z: 0.2 }, emissive: '#FBBF24' },
    ],
    items: [
      { id: 'cell_25_a', kind: 'energy_cell', position: { x: -6.2, y: 0.5, z: 7.5 }, label: 'Cell Alpha' },
      { id: 'cell_25_b', kind: 'energy_cell', position: { x: 6.2, y: 0.5, z: 7.5 }, label: 'Cell Beta' },
    ],
    conveyors: [
      { id: 'conv_25_e', position: { x: 6.2, y: -0.1, z: -0.7 }, size: { x: 3.2, y: 0.2, z: 8.6 }, direction: { x: 0, z: -1 }, speed: 3.4 },
    ],
    bridges: [
      {
        id: 'br_25_mid',
        position: { x: 0, y: -0.2, z: -0.7 },
        size: { x: 4.8, y: 0.4, z: 4.4 },
        condition: { op: 'SIGNAL', targetId: 'rec_25_w' },
        color: '#F97316',
      },
    ],
    receivers: [
      { id: 'rec_25_w', position: { x: -6.2, y: 0, z: 3.2 }, accepts: ['energy_cell'], label: 'Power Node W', color: '#F97316' },
      { id: 'rec_25_e', position: { x: 6.2, y: 0, z: -6.8 }, accepts: ['energy_cell'], label: 'Power Node E', color: '#FBBF24' },
    ],
    terminals: [
      {
        id: 'term_25',
        code: 'AURA-25',
        title: 'Heart of the 60th Second',
        speaker: 'AURA',
        lines: ['Every loop drains terajoules from the Chrono Reactor. Route fresh plasma cells across the cooling trench to restore transit.'],
        position: { x: -8.6, y: 0, z: 9.2 },
        rotationY: 0.5,
      },
    ],
    wires: [
      { fromId: 'rec_25_w', toId: 'br_25_mid', color: '#F97316' },
      { fromId: 'rec_25_w', toId: 'exit_25', color: '#F97316' },
      { fromId: 'rec_25_e', toId: 'exit_25', color: '#FBBF24' },
    ],
  }),

  // =========================================================================
  // CHAMBER 26 — REACTOR SEQUENCE (World VII: The Chrono Reactor · Advanced)
  // =========================================================================
  baseLevel({
    id: 'lvl_26_reactor_sequence',
    number: 26,
    chapterId: 'ch_2',
    difficulty: 'advanced',
    name: 'Reactor Sequence',
    worldId: 'chrono_reactor',
    worldName: 'The Chrono Reactor',
    subtitle: 'Chapter II · Reactor 02 · Ordered Coolant Ignition',
    objective: 'Insert the Capacitor Cell and trigger the three Coolant Switches in exact order: Δ (I) → Ω (II) → Σ (III).',
    optionalObjective: 'Ignite the full sequence in a single 20-second pass.',
    hints: [
      'Check the three glowing holographic order plaques along the north manifold: I = Δ (West), II = Ω (Center), III = Σ (East).',
      'First seat the Energy Cell into the central Capacitor Socket to drop the manifold barrier.',
      'Trigger the three switches strictly in order (I → II → III); the exit unlocks immediately.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 30,
    spawn: { x: 0, y: 0, z: 9.5 },
    exit: {
      id: 'exit_26',
      position: { x: 0, y: 0, z: -10.5 },
      condition: { op: 'AND', inputs: ['rec_26_cap', 'gate_seq_26'] },
    },
    blocks: [
      { id: 'f26', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 24 }, material: 'dark' },
      { id: 'w26_1', kind: 'wall', position: { x: -4.2, y: 1.6, z: -1.8 }, size: { x: 0.6, y: 3.2, z: 4.5 }, material: 'dark' },
      { id: 'w26_2', kind: 'wall', position: { x: 4.2, y: 1.6, z: -1.8 }, size: { x: 0.6, y: 3.2, z: 4.5 }, material: 'dark' },
      { id: 'a26_1', kind: 'accent', position: { x: 0, y: 0.06, z: -5.5 }, size: { x: 18, y: 0.12, z: 0.18 }, emissive: '#F97316' },
    ],
    items: [
      { id: 'cell_26', kind: 'energy_cell', position: { x: -6.5, y: 0.5, z: 7.5 }, label: 'Capacitor Cell' },
    ],
    receivers: [
      { id: 'rec_26_cap', position: { x: 0, y: 0, z: 4.6 }, accepts: ['energy_cell'], label: 'Capacitor Hub', color: '#FBBF24' },
    ],
    switches: [
      { id: 'sw_26_1', position: { x: -7.5, y: 0, z: -1.8 }, kind: 'toggle', symbol: 'delta', label: 'Coolant I (Δ)', color: '#F97316' },
      { id: 'sw_26_2', position: { x: 0, y: 0, z: -1.8 }, kind: 'toggle', symbol: 'omega', label: 'Coolant II (Ω)', color: '#FBBF24' },
      { id: 'sw_26_3', position: { x: 7.5, y: 0, z: -1.8 }, kind: 'toggle', symbol: 'sigma', label: 'Coolant III (Σ)', color: '#FB7185' },
    ],
    symbolClues: [
      { id: 'clue_26_1', position: { x: -7.5, y: 0, z: -7.2 }, symbol: 'delta', orderNumber: 1, color: '#F97316' },
      { id: 'clue_26_2', position: { x: 0, y: 0, z: -7.2 }, symbol: 'omega', orderNumber: 2, color: '#FBBF24' },
      { id: 'clue_26_3', position: { x: 7.5, y: 0, z: -7.2 }, symbol: 'sigma', orderNumber: 3, color: '#FB7185' },
    ],
    barriers: [
      {
        id: 'bar_26_n',
        position: { x: 0, y: 2.0, z: -6.2 },
        size: { x: 22, y: 4.0, z: 0.4 },
        deactivateCondition: { op: 'SIGNAL', targetId: 'gate_seq_26' },
        color: '#F97316',
      },
    ],
    logicGates: [
      { id: 'gate_seq_26', condition: { op: 'SEQUENTIAL', inputs: ['sw_26_1', 'sw_26_2', 'sw_26_3'], windowSeconds: 45 } },
    ],
    wires: [
      { fromId: 'rec_26_cap', toId: 'exit_26', color: '#FBBF24' },
      { fromId: 'sw_26_1', toId: 'bar_26_n', color: '#F97316' },
      { fromId: 'sw_26_2', toId: 'bar_26_n', color: '#FBBF24' },
      { fromId: 'sw_26_3', toId: 'bar_26_n', color: '#FB7185' },
    ],
  }),

  // =========================================================================
  // CHAMBER 27 — TEMPORAL ASSEMBLY (World VII: The Chrono Reactor · Advanced)
  // =========================================================================
  baseLevel({
    id: 'lvl_27_temporal_assembly',
    number: 27,
    chapterId: 'ch_2',
    difficulty: 'advanced',
    name: 'Temporal Assembly',
    worldId: 'chrono_reactor',
    worldName: 'The Chrono Reactor',
    subtitle: 'Chapter II · Reactor 03 · Automated Cell Foundry',
    objective: 'Dispense two raw alloy modules, refine them into charged Energy Cells, and install both into the Turbine Spires.',
    optionalObjective: 'Keep the assembly line moving so both spires come online inside 34s.',
    hints: [
      'Activate the west Module Dispenser to spawn raw alloy ingots (up to 4 available).',
      'Carry a raw module into the central Plasma Charger — it converts raw_material into a charged Energy Cell in 1.8 seconds.',
      'Socket both charged Energy Cells into Turbine West and Turbine East to unlock the portal.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_27',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'AND', inputs: ['sock_27_w', 'sock_27_e'] },
    },
    blocks: [
      { id: 'f27', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'dark' },
      { id: 'p27_w', kind: 'pillar', position: { x: -10.2, y: 3.6, z: 0 }, size: { x: 1.4, y: 7.2, z: 1.4 }, material: 'dark' },
      { id: 'p27_e', kind: 'pillar', position: { x: 10.2, y: 3.6, z: 0 }, size: { x: 1.4, y: 7.2, z: 1.4 }, material: 'dark' },
      { id: 'a27_1', kind: 'accent', position: { x: 0, y: 0.08, z: 2.0 }, size: { x: 18, y: 0.12, z: 0.16 }, emissive: '#F97316' },
      { id: 'a27_2', kind: 'accent', position: { x: 0, y: 0.08, z: -5.8 }, size: { x: 18, y: 0.12, z: 0.16 }, emissive: '#FBBF24' },
    ],
    generators: [
      {
        id: 'gen_27_raw',
        position: { x: -6.8, y: 0, z: 5.2 },
        itemKind: 'raw_material',
        spawnOffset: { x: 1.6, y: 0.55, z: 0 },
        maxSpawn: 4,
        cooldownSeconds: 1.4,
        label: 'Alloy Dispenser',
      },
    ],
    conveyors: [
      { id: 'conv_27_in', position: { x: -3.2, y: -0.05, z: 5.2 }, size: { x: 4.4, y: 0.14, z: 2.4 }, direction: { x: 1, z: 0 }, speed: 2.8 },
      { id: 'conv_27_out', position: { x: 0, y: -0.05, z: -1.8 }, size: { x: 2.8, y: 0.14, z: 4.6 }, direction: { x: 0, z: -1 }, speed: 2.6 },
    ],
    processors: [
      {
        id: 'proc_27_chg',
        position: { x: 0, y: 0, z: 2.6 },
        inputKind: 'raw_material',
        outputKind: 'energy_cell',
        outputOffset: { x: 0, y: 0.65, z: -2.4 },
        processSeconds: 1.8,
        label: 'Plasma Charger',
      },
    ],
    sockets: [
      {
        id: 'sock_27_w',
        position: { x: -5.8, y: 0, z: -6.5 },
        accepts: ['energy_cell'],
        structureKind: 'chrono_tower',
        label: 'Turbine Spire W',
        color: '#F97316',
      },
      {
        id: 'sock_27_e',
        position: { x: 5.8, y: 0, z: -6.5 },
        accepts: ['energy_cell'],
        structureKind: 'chrono_tower',
        label: 'Turbine Spire E',
        color: '#FBBF24',
      },
    ],
    wires: [
      { fromId: 'gen_27_raw', toId: 'proc_27_chg', color: '#F97316' },
      { fromId: 'proc_27_chg', toId: 'sock_27_w', color: '#FBBF24' },
      { fromId: 'proc_27_chg', toId: 'sock_27_e', color: '#FBBF24' },
      { fromId: 'sock_27_w', toId: 'exit_27', color: '#F97316' },
      { fromId: 'sock_27_e', toId: 'exit_27', color: '#FBBF24' },
    ],
  }),

  // =========================================================================
  // CHAMBER 28 — CRITICAL SYNCHRONIZATION (World VII Climax · Advanced)
  // =========================================================================
  baseLevel({
    id: 'lvl_28_critical_synchronization',
    number: 28,
    chapterId: 'ch_2',
    difficulty: 'advanced',
    name: 'Critical Synchronization',
    worldId: 'chrono_reactor',
    worldName: 'The Chrono Reactor',
    subtitle: 'Chapter II · Reactor 04 · Dual-Core Harmonic Lock',
    objective: 'Charge both Turbine Bays with Energy Cells and engage both timed Core Switches simultaneously to open the plasma gate.',
    optionalObjective: 'Complete World VII with zero timeline conflicts.',
    hints: [
      'Echo 01 seats Cell West and activates Timed Switch West (holds for 10 seconds).',
      'Echo 02 seats Cell East and activates Timed Switch East within the overlap window.',
      'Sprint through the open Plasma Door across the synchronized bridge while both cells and both timed switches are active.',
    ],
    parTimelines: 3,
    maxTimelinesTwoStar: 4,
    parSeconds: 38,
    spawn: { x: 0, y: 0, z: 10.2 },
    exit: {
      id: 'exit_28',
      position: { x: 0, y: 0, z: -11.2 },
      condition: { op: 'AND', inputs: ['rec_28_w', 'rec_28_e', 'sw_28_w', 'sw_28_e'] },
    },
    blocks: [
      { id: 'f28_s', kind: 'floor', position: { x: 0, y: -0.5, z: 4.0 }, size: { x: 24, y: 1, z: 15 }, material: 'dark' },
      { id: 'f28_n', kind: 'floor', position: { x: 0, y: -0.5, z: -9.5 }, size: { x: 14, y: 1, z: 7 }, material: 'dark' },
      { id: 'w28_l', kind: 'glass', position: { x: -7.5, y: 2.2, z: -3.2 }, size: { x: 9, y: 4.4, z: 0.4 }, material: 'glass' },
      { id: 'w28_r', kind: 'glass', position: { x: 7.5, y: 2.2, z: -3.2 }, size: { x: 9, y: 4.4, z: 0.4 }, material: 'glass' },
      { id: 'a28_1', kind: 'accent', position: { x: 0, y: 4.5, z: -3.2 }, size: { x: 22, y: 0.16, z: 0.16 }, emissive: '#F97316' },
    ],
    items: [
      { id: 'cell_28_w', kind: 'energy_cell', position: { x: -7.8, y: 0.5, z: 8.2 }, label: 'Core Cell W' },
      { id: 'cell_28_e', kind: 'energy_cell', position: { x: 7.8, y: 0.5, z: 8.2 }, label: 'Core Cell E' },
    ],
    receivers: [
      { id: 'rec_28_w', position: { x: -7.8, y: 0, z: 1.8 }, accepts: ['energy_cell'], label: 'Turbine Bay W', color: '#F97316' },
      { id: 'rec_28_e', position: { x: 7.8, y: 0, z: 1.8 }, accepts: ['energy_cell'], label: 'Turbine Bay E', color: '#FBBF24' },
    ],
    switches: [
      { id: 'sw_28_w', position: { x: -4.8, y: 0, z: -1.4 }, kind: 'timed', durationSeconds: 12, label: 'Sync Lever W', color: '#F97316' },
      { id: 'sw_28_e', position: { x: 4.8, y: 0, z: -1.4 }, kind: 'timed', durationSeconds: 12, label: 'Sync Lever E', color: '#FBBF24' },
    ],
    bridges: [
      {
        id: 'br_28_core',
        position: { x: 0, y: -0.2, z: -4.8 },
        size: { x: 4.8, y: 0.4, z: 3.4 },
        condition: { op: 'AND', inputs: ['rec_28_w', 'rec_28_e'] },
        color: '#F97316',
      },
    ],
    doors: [
      {
        id: 'door_28',
        position: { x: 0, y: 2.1, z: -3.2 },
        size: { x: 6.0, y: 4.2, z: 0.45 },
        condition: { op: 'AND', inputs: ['sw_28_w', 'sw_28_e'] },
        color: '#FBBF24',
      },
    ],
    wires: [
      { fromId: 'rec_28_w', toId: 'br_28_core', color: '#F97316' },
      { fromId: 'rec_28_e', toId: 'br_28_core', color: '#FBBF24' },
      { fromId: 'sw_28_w', toId: 'door_28', color: '#F97316' },
      { fromId: 'sw_28_e', toId: 'door_28', color: '#FBBF24' },
      { fromId: 'door_28', toId: 'exit_28', color: '#FB7185' },
    ],
  }),

  // =========================================================================
  // CHAMBER 29 — MIRROR CIRCUIT (World VIII: The Quantum Mirage · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_29_mirror_circuit',
    number: 29,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Mirror Circuit',
    worldId: 'quantum_mirage',
    worldName: 'The Quantum Mirage',
    subtitle: 'Chapter II · Mirage 01 · Dual Optical Reflection',
    objective: 'Rotate the reflective holographic mirrors to route both the cyan and magenta beams into their quantum receivers.',
    optionalObjective: 'Solve both optical circuits in under 24 seconds.',
    hints: [
      'Interact with a mirror (E / Action) to rotate it between 45°, 135°, 0°, and 90° exact reflection angles.',
      'Cyan Beam (West): fires north (-Z) into Mirror A at (-6, 0). Rotate Mirror A to 135° (+X) → hits Mirror B at (-2, 0) at 135° (-Z) → strikes Receiver Cyan at (-2, -7)!',
      'Magenta Beam (East): passes right through the clear glass wall! Rotate Mirror C at (6, 2) to 45° (-X) → hits Mirror D at (2, 2) at 45° (-Z) → strikes Receiver Magenta at (2, -7).',
    ],
    parTimelines: 1,
    maxTimelinesTwoStar: 2,
    parSeconds: 28,
    spawn: { x: 0, y: 0, z: 9.8 },
    exit: {
      id: 'exit_29',
      position: { x: 0, y: 0, z: -10.8 },
      condition: { op: 'AND', inputs: ['brec_29_c', 'brec_29_m'] },
    },
    blocks: [
      { id: 'f29', kind: 'floor', position: { x: 0, y: -0.5, z: 0 }, size: { x: 24, y: 1, z: 25 }, material: 'obsidian' },
      // Solid opaque pillar blocking direct west line
      { id: 'w29_blk', kind: 'wall', position: { x: -6.0, y: 1.5, z: -4.2 }, size: { x: 2.2, y: 3.0, z: 1.0 }, material: 'obsidian' },
      // Transparent glass pane allowing magenta beam right through!
      { id: 'w29_glass', kind: 'glass', position: { x: 3.6, y: 1.8, z: -2.0 }, size: { x: 4.5, y: 3.6, z: 0.25 }, material: 'glass' },
      { id: 'a29_1', kind: 'accent', position: { x: -6, y: 0.06, z: 0 }, size: { x: 12, y: 0.08, z: 0.1 }, emissive: '#06B6D4' },
      { id: 'a29_2', kind: 'accent', position: { x: 4, y: 0.06, z: 2 }, size: { x: 8, y: 0.08, z: 0.1 }, emissive: '#EC4899' },
    ],
    beamEmitters: [
      // Cyan shoots -Z at x = -6 → Mirror A (-6, 0)
      { id: 'em_29_c', position: { x: -6, y: 0, z: 7 }, direction: { x: 0, z: -1 }, color: '#06B6D4', label: 'Cyan Emitter' },
      // Magenta shoots -Z at x = 6 → Mirror C (6, 2)
      { id: 'em_29_m', position: { x: 6, y: 0, z: 7 }, direction: { x: 0, z: -1 }, color: '#EC4899', label: 'Magenta Emitter' },
    ],
    mirrors: [
      // Needs index 1 (135°): -Z -> +X. Starts at index 0 (45°, -Z -> -X) => 1 rotate!
      { id: 'mir_29_a', position: { x: -6, y: 0, z: 0 }, initialAngleIndex: 0, label: 'Mirror A', color: '#06B6D4' },
      // Needs index 1 (135°): +X -> -Z. Starts at index 0 (45°, +X -> +Z) => 1 rotate!
      { id: 'mir_29_b', position: { x: -2, y: 0, z: 0 }, initialAngleIndex: 0, label: 'Mirror B', color: '#06B6D4' },
      // Needs index 0 (45°): -Z -> -X. Starts at index 1 (135°, -Z -> +X) => 3 rotates (or index 3 -> 1 rotate)!
      { id: 'mir_29_c', position: { x: 6, y: 0, z: 2 }, initialAngleIndex: 3, label: 'Mirror C', color: '#EC4899' },
      // Needs index 0 (45°): -X -> -Z. Starts at index 3 (90°) => 1 rotate!
      { id: 'mir_29_d', position: { x: 2, y: 0, z: 2 }, initialAngleIndex: 3, label: 'Mirror D', color: '#EC4899' },
    ],
    beamReceivers: [
      { id: 'brec_29_c', position: { x: -2, y: 0, z: -7 }, color: '#06B6D4', label: 'Cyan Receiver' },
      { id: 'brec_29_m', position: { x: 2, y: 0, z: -7 }, color: '#EC4899', label: 'Magenta Receiver' },
    ],
    terminals: [
      {
        id: 'term_29',
        code: 'AURA-29',
        title: 'Light Without Mass',
        speaker: 'AURA',
        lines: ['Glass parts for light while holding steel at bay. Align the holographic mirrors to complete the quantum circuit.'],
        position: { x: -9.0, y: 0, z: 8.8 },
        rotationY: 0.6,
      },
    ],
    wires: [
      { fromId: 'brec_29_c', toId: 'exit_29', color: '#06B6D4' },
      { fromId: 'brec_29_m', toId: 'exit_29', color: '#EC4899' },
    ],
  }),

  // =========================================================================
  // CHAMBER 30 — PHASE WALKER (World VIII: The Quantum Mirage · Expert)
  // =========================================================================
  baseLevel({
    id: 'lvl_30_phase_walker',
    number: 30,
    chapterId: 'ch_2',
    difficulty: 'expert',
    name: 'Phase Walker',
    worldId: 'quantum_mirage',
    worldName: 'The Quantum Mirage',
    subtitle: 'Chapter II · Mirage 02 · Alternating Phase Span',
    objective: 'Coordinate Phase Switch toggles with an Afterimage to cross the alternating Cyan (A) and Magenta (B) bridge.',
    optionalObjective: 'Cross without ever falling into the mirage void.',
    hints: [
      'Phase A (Cyan) is solid when the Phase Switch is OFF; Phase B (Magenta) is solid when the Phase Switch is ON.',
      'Record Echo 01 waiting 3 seconds (so you walk onto Span A), then toggling the Phase Switch ON (so you walk onto Span B), then toggling OFF again for Span A2!',
      'A mid-crossing solid obsidian rest platform lets you safely wait for your Afterimage to cycle the phase.',
    ],
    parTimelines: 2,
    maxTimelinesTwoStar: 3,
    parSeconds: 32,
    spawn: { x: 0, y: 0, z: 11.2 },
    exit: {
      id: 'exit_30',
      position: { x: 0, y: 0, z: -11.4 },
      condition: { op: 'SIGNAL', targetId: 'plate_30_n' },
    },
    blocks: [
      { id: 'f30_s', kind: 'floor', position: { x: 0, y: -0.5, z: 9.8 }, size: { x: 14, y: 1, z: 5.5 }, material: 'obsidian' },
      { id: 'f30_rest1', kind: 'platform', position: { x: 0, y: -0.5, z: 2.8 }, size: { x: 4.8, y: 1, z: 2.6 }, material: 'metal' },
      { id: 'f30_rest2', kind: 'platform', position: { x: 0, y: -0.5, z: -4.2 }, size: { x: 4.8, y: 1, z: 2.6 }, material: 'metal' },
      { id: 'f30_n', kind: 'floor', position: { x: 0, y: -0.5, z: -10.4 }, size: { x: 12, y: 1, z: 4.8 }, material: 'obsidian' },
      { id: 'a30_1', kind: 'accent', position: { x: -4.8, y: 0.08, z: 9.8 }, size: { x: 0.14, y: 0.14, z: 4.8 }, emissive: '#06B6D4' },
      { id: 'a30_2', kind: 'accent', position: { x: 4.8, y: 0.08, z: 9.8 }, size: { x: 0.14, y: 0.14, z: 4.8 }, emissive: '#EC4899' },
    ],
    switches: [
      { id: 'sw_30_phase', position: { x: -4.4, y: 0, z: 8.8 }, kind: 'toggle', label: 'Phase A / B', color: '#EC4899' },
    ],
    plates: [
      { id: 'plate_30_n', position: { x: 0, y: 0, z: -9.2 }, size: 2.4, label: 'Portal Seal', color: '#06B6D4' },
    ],
    phaseBlocks: [
      // Solid when sw_30_phase is OFF (Phase A)
      {
        id: 'pb_30_a1',
        position: { x: 0, y: -0.25, z: 5.6 },
        size: { x: 4.2, y: 0.5, z: 3.4 },
        phaseGroup: 'A',
        condition: { op: 'NOT', targetId: 'sw_30_phase' },
        color: '#06B6D4',
      },
      // Solid when sw_30_phase is ON (Phase B)
      {
        id: 'pb_30_b1',
        position: { x: 0, y: -0.25, z: -0.7 },
        size: { x: 4.2, y: 0.5, z: 4.8 },
        phaseGroup: 'B',
        condition: { op: 'SIGNAL', targetId: 'sw_30_phase' },
        color: '#EC4899',
      },
      // Solid when sw_30_phase is OFF (Phase A)
      {
        id: 'pb_30_a2',
        position: { x: 0, y: -0.25, z: -6.8 },
        size: { x: 4.2, y: 0.5, z: 3.0 },
        phaseGroup: 'A',
        condition: { op: 'NOT', targetId: 'sw_30_phase' },
        color: '#06B6D4',
      },
      // North phase wall: clears when sw_30_phase is ON or off — solid only when B is active
      {
        id: 'pb_30_wall',
        position: { x: 0, y: 1.8, z: -8.1 },
        size: { x: 6.0, y: 3.6, z: 0.35 },
        phaseGroup: 'B',
        condition: { op: 'SIGNAL', targetId: 'sw_30_phase' },
        color: '#EC4899',
      },
    ],
    wires: [
      { fromId: 'sw_30_phase', toId: 'pb_30_a1', color: '#06B6D4' },
      { fromId: 'sw_30_phase', toId: 'pb_30_b1', color: '#EC4899' },
      { fromId: 'sw_30_phase', toId: 'pb_30_a2', color: '#06B6D4' },
      { fromId: 'plate_30_n', toId: 'exit_30', color: '#06B6D4' },
    ],
  }),
];
