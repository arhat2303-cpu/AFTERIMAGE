export const SIM_HZ = 60;
export const FIXED_DT = 1 / SIM_HZ;
export const RECORD_INTERVAL = 2; // 30 Hz recorded transform snapshots
export const DEFAULT_LOOP_SECONDS = 60;
export const DEFAULT_LOOP_TICKS = DEFAULT_LOOP_SECONDS * SIM_HZ;
export const MAX_ACCUMULATOR_DELTA = 0.1;

export const MAX_AFTERIMAGES_DESKTOP = 24;
export const MAX_AFTERIMAGES_MOBILE = 12;

// Character capsule physics
export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_WALK_SPEED = 5.6;
export const PLAYER_SPRINT_SPEED = 8.4;
export const PLAYER_CARRY_SPEED = 4.6;
export const PLAYER_ACCEL_GROUND = 42.0;
export const PLAYER_DECEL_GROUND = 36.0;
export const PLAYER_ACCEL_AIR = 16.0;
export const PLAYER_JUMP_VELOCITY = 8.9;
export const PLAYER_GRAVITY = 22.5;
export const PLAYER_MAX_FALL_SPEED = 28.0;
export const COYOTE_TICKS = 6;
export const JUMP_BUFFER_TICKS = 6;
export const STEP_UP_HEIGHT = 0.32;

// Interaction tuning
export const MAX_INTERACT_REACH = 2.85;
export const MAX_PLAYBACK_REACH = 3.35;
export const GRAB_HOLD_HEIGHT = 1.18;
export const GRAB_HOLD_FORWARD = 0.88;
export const DYNAMIC_OBJ_GRAVITY = 20.0;
export const DYNAMIC_OBJ_HALF = 0.42;

// Reset visual sequence duration (seconds)
export const RESET_ANIM_DURATION = 0.72;
export const RESET_ANIM_DURATION_REDUCED = 0.18;

export const SAVE_SCHEMA_VERSION = 1;
export const LEVEL_SCHEMA_VERSION = 1;

export type PatternShape = 'circle' | 'diamond' | 'triangle' | 'square' | 'hexagon' | 'star';

export interface AfterimageColorPreset {
  id: string;
  name: string;
  hex: string;
  accent: string;
  shape: PatternShape;
}

export const AFTERIMAGE_COLORS: AfterimageColorPreset[] = [
  { id: 'violet', name: 'Violet', hex: '#8B5CF6', accent: '#C4B5FD', shape: 'diamond' },
  { id: 'magenta', name: 'Coral', hex: '#F472B6', accent: '#FBCFE8', shape: 'triangle' },
  { id: 'gold', name: 'Gold', hex: '#FBBF24', accent: '#FDE68A', shape: 'hexagon' },
  { id: 'emerald', name: 'Emerald', hex: '#34D399', accent: '#A7F3D0', shape: 'square' },
  { id: 'cyan', name: 'Blue', hex: '#22D3EE', accent: '#A5F3FC', shape: 'circle' },
  { id: 'orange', name: 'Orange', hex: '#FB923C', accent: '#FED7AA', shape: 'star' },
  { id: 'lavender', name: 'Lavender', hex: '#A78BFA', accent: '#DDD6FE', shape: 'diamond' },
  { id: 'sky', name: 'Azure', hex: '#38BDF8', accent: '#BAE6FD', shape: 'circle' },
];

export const PATTERN_GLYPHS: Record<PatternShape, string> = {
  circle: '●',
  diamond: '◆',
  triangle: '▲',
  square: '■',
  hexagon: '⬢',
  star: '★',
};

export const BRAND = {
  name: 'AFTERIMAGE',
  studio: 'GLITCHWORKS',
  tagline: '60 Seconds. Infinite Selves.',
  secondaryTagline: 'You are your own teammate.',
  palette: {
    porcelain: '#F4F7FB',
    midnight: '#080C18',
    cyan: '#22D3EE',
    violet: '#8B5CF6',
    lavender: '#C4B5FD',
    coral: '#F472B6',
    gold: '#FBBF24',
    emerald: '#34D399',
  },
} as const;
