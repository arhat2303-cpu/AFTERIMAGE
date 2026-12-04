import type { WorldThemeId } from '@/game/core/types';

export interface WorldTheme {
  id: WorldThemeId;
  index: number;
  code: string;
  name: string;
  tagline: string;
  description: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunDirection: [number, number, number];
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  dirColor: string;
  dirIntensity: number;
  accentHex: string;
  secondaryHex: string;
  floorBase: string;
  floorLine: string;
  wallBase: string;
  particleColor: string;
  ambienceFreqs: number[];
  musicScale: number[];
  darkTheme: boolean;
}

export const WORLD_THEMES: Record<WorldThemeId, WorldTheme> = {
  vault: {
    id: 'vault',
    index: 1,
    code: 'WORLD 01',
    name: 'The Impossible Vault',
    tagline: 'Porcelain research chambers inside CHRONOS Institute.',
    description:
      'Pristine white geometry, acoustic glass partitions, and soft cyan conduits designed for temporal calibration.',
    skyTop: '#C9E4F5',
    skyMid: '#E6F1FA',
    skyBottom: '#F4F7FB',
    sunColor: '#FFFFFF',
    sunDirection: [0.45, 0.82, 0.35],
    fogColor: '#E8F2FA',
    fogNear: 34,
    fogFar: 118,
    hemiSky: '#F0F9FF',
    hemiGround: '#CBD5E1',
    hemiIntensity: 1.05,
    dirColor: '#FFFDF8',
    dirIntensity: 1.25,
    accentHex: '#22D3EE',
    secondaryHex: '#8B5CF6',
    floorBase: '#F4F7FB',
    floorLine: '#D3E1EE',
    wallBase: '#E9EFF6',
    particleColor: '#22D3EE',
    ambienceFreqs: [110, 164.81, 220, 329.63],
    musicScale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    darkTheme: false,
  },
  sky: {
    id: 'sky',
    index: 2,
    code: 'WORLD 02',
    name: 'Sky Factory',
    tagline: 'Floating ceramic islands suspended above golden clouds.',
    description:
      'Open-air logistics platforms connected by light bridges, warm sunlight, and harmonic wind turbines.',
    skyTop: '#7EC8E3',
    skyMid: '#FCE4EC',
    skyBottom: '#FFF6DC',
    sunColor: '#FFE8A3',
    sunDirection: [0.65, 0.62, -0.42],
    fogColor: '#FDEEE4',
    fogNear: 38,
    fogFar: 135,
    hemiSky: '#FFF7E8',
    hemiGround: '#D6D3F0',
    hemiIntensity: 1.15,
    dirColor: '#FFF1CF',
    dirIntensity: 1.45,
    accentHex: '#FBBF24',
    secondaryHex: '#22D3EE',
    floorBase: '#FAF6F0',
    floorLine: '#E7DCCB',
    wallBase: '#F3ECE2',
    particleColor: '#FBBF24',
    ambienceFreqs: [130.81, 196.0, 261.63, 392.0],
    musicScale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33],
    darkTheme: false,
  },
  factory: {
    id: 'factory',
    index: 3,
    code: 'WORLD 03',
    name: 'Assembly Error',
    tagline: 'Automated precision lines humming inside Sector Three.',
    description:
      'Geometric processing bays, kinetic conveyors, glowing energy conduits, and synchronized fabrication.',
    skyTop: '#222D46',
    skyMid: '#374868',
    skyBottom: '#657A9E',
    sunColor: '#FFD5E5',
    sunDirection: [-0.4, 0.85, 0.35],
    fogColor: '#3E4F70',
    fogNear: 36,
    fogFar: 120,
    hemiSky: '#C7D9F6',
    hemiGround: '#475569',
    hemiIntensity: 0.95,
    dirColor: '#FFF2E8',
    dirIntensity: 1.35,
    accentHex: '#F472B6',
    secondaryHex: '#22D3EE',
    floorBase: '#DCE3EE',
    floorLine: '#B4C1D4',
    wallBase: '#CBD5E4',
    particleColor: '#F472B6',
    ambienceFreqs: [98.0, 146.83, 196.0, 293.66],
    musicScale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
    darkTheme: false,
  },
  city: {
    id: 'city',
    index: 4,
    code: 'WORLD 04',
    name: 'One Minute Civilization',
    tagline: 'A miniature solar citadel built inside a single cycle.',
    description:
      'Elevated botanical terraces and interlocking architectural cores that bloom as your timelines cooperate.',
    skyTop: '#60A5FA',
    skyMid: '#BAE6FD',
    skyBottom: '#D1FAE5',
    sunColor: '#FEF9C3',
    sunDirection: [0.32, 0.78, 0.54],
    fogColor: '#DDF6EE',
    fogNear: 40,
    fogFar: 140,
    hemiSky: '#ECFEFF',
    hemiGround: '#A7F3D0',
    hemiIntensity: 1.15,
    dirColor: '#FFFBEB',
    dirIntensity: 1.38,
    accentHex: '#34D399',
    secondaryHex: '#22D3EE',
    floorBase: '#F2F9F6',
    floorLine: '#CBE6DC',
    wallBase: '#E5F2ED',
    particleColor: '#34D399',
    ambienceFreqs: [146.83, 220.0, 293.66, 440.0],
    musicScale: [329.63, 369.99, 440.0, 493.88, 554.37, 659.25],
    darkTheme: false,
  },
  void: {
    id: 'void',
    index: 5,
    code: 'WORLD 05',
    name: 'The Final Loop',
    tagline: 'Monochrome monoliths suspended at the origin of time.',
    description:
      'Stark ivory and obsidian architecture drifting in a quiet cosmic expanse where every timeline converges.',
    skyTop: '#04060E',
    skyMid: '#0A1024',
    skyBottom: '#181E38',
    sunColor: '#E9D5FF',
    sunDirection: [0.25, 0.9, -0.35],
    fogColor: '#0B1022',
    fogNear: 38,
    fogFar: 132,
    hemiSky: '#DDD6FE',
    hemiGround: '#1E293B',
    hemiIntensity: 0.9,
    dirColor: '#F8FAFC',
    dirIntensity: 1.45,
    accentHex: '#C4B5FD',
    secondaryHex: '#FBBF24',
    floorBase: '#F4F7FB',
    floorLine: '#1E293B',
    wallBase: '#11182C',
    particleColor: '#FBBF24',
    ambienceFreqs: [73.42, 110.0, 164.81, 220.0],
    musicScale: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88],
    darkTheme: true,
  },
};

export const WORLD_ORDER: WorldThemeId[] = ['vault', 'sky', 'factory', 'city', 'void'];
