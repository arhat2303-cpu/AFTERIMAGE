export type CosmeticCategory =
  | 'skin'
  | 'afterimagePalette'
  | 'trail'
  | 'resetEffect'
  | 'materialize'
  | 'badge'
  | 'title';

export interface RobotSkinPalette {
  body: string;
  secondary: string;
  joints: string;
  visorBg: string;
  visorGlow: string;
  coreGlow: string;
  metalness: number;
  roughness: number;
  iridescent?: boolean;
}

export interface CosmeticItem {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  price: number; // Fixed GlitchCoin price (0 = starter unlocked)
  swatch: string;
  swatchSecondary?: string;
  skin?: RobotSkinPalette;
  paletteColors?: string[];
  glyph?: string;
}

export const COSMETIC_ITEMS: CosmeticItem[] = [
  // ---------- 12 Original Robot Skins ----------
  {
    id: 'skin_original',
    category: 'skin',
    name: 'Original',
    description: 'Standard-issue CHRONOS ceramic chassis with cyan telemetry optics.',
    price: 0,
    swatch: '#F4F7FB',
    swatchSecondary: '#22D3EE',
    skin: {
      body: '#F4F7FB',
      secondary: '#DCE5F0',
      joints: '#334155',
      visorBg: '#0B1222',
      visorGlow: '#22D3EE',
      coreGlow: '#22D3EE',
      metalness: 0.22,
      roughness: 0.28,
    },
  },
  {
    id: 'skin_phantom',
    category: 'skin',
    name: 'Phantom',
    description: 'Ghost-silver plating infused with residual temporal dust.',
    price: 120,
    swatch: '#CBD5E1',
    swatchSecondary: '#C4B5FD',
    skin: {
      body: '#D8E1EC',
      secondary: '#94A3B8',
      joints: '#1E293B',
      visorBg: '#0F172A',
      visorGlow: '#C4B5FD',
      coreGlow: '#8B5CF6',
      metalness: 0.45,
      roughness: 0.22,
    },
  },
  {
    id: 'skin_neon',
    category: 'skin',
    name: 'Neon',
    description: 'Deep cobalt composite lit with hyper-cyan and coral conduits.',
    price: 160,
    swatch: '#1E293B',
    swatchSecondary: '#F472B6',
    skin: {
      body: '#1A243A',
      secondary: '#2B3A5C',
      joints: '#0F172A',
      visorBg: '#060A14',
      visorGlow: '#22D3EE',
      coreGlow: '#F472B6',
      metalness: 0.5,
      roughness: 0.2,
    },
  },
  {
    id: 'skin_quantum',
    category: 'skin',
    name: 'Quantum',
    description: 'Violet-porcelain shell tuned for multi-branch phase alignment.',
    price: 200,
    swatch: '#EDE9FE',
    swatchSecondary: '#8B5CF6',
    skin: {
      body: '#F0EBFF',
      secondary: '#C4B5FD',
      joints: '#3B2C68',
      visorBg: '#120B29',
      visorGlow: '#A78BFA',
      coreGlow: '#22D3EE',
      metalness: 0.35,
      roughness: 0.22,
    },
  },
  {
    id: 'skin_eclipse',
    category: 'skin',
    name: 'Eclipse',
    description: 'Matte obsidian armor framed by a solar gold corona core.',
    price: 250,
    swatch: '#0F172A',
    swatchSecondary: '#FBBF24',
    skin: {
      body: '#121826',
      secondary: '#262F42',
      joints: '#080C14',
      visorBg: '#04060C',
      visorGlow: '#FBBF24',
      coreGlow: '#FBBF24',
      metalness: 0.65,
      roughness: 0.25,
    },
  },
  {
    id: 'skin_frost',
    category: 'skin',
    name: 'Frost',
    description: 'Cryo-glazed arctic finish calibrated for zero-drift chambers.',
    price: 280,
    swatch: '#E0F2FE',
    swatchSecondary: '#38BDF8',
    skin: {
      body: '#E6F5FF',
      secondary: '#BAE6FD',
      joints: '#38607D',
      visorBg: '#082032',
      visorGlow: '#7DD3FC',
      coreGlow: '#38BDF8',
      metalness: 0.3,
      roughness: 0.14,
    },
  },
  {
    id: 'skin_ember',
    category: 'skin',
    name: 'Ember',
    description: 'Forge-tempered charcoal plating with warm plasma optics.',
    price: 320,
    swatch: '#3F2727',
    swatchSecondary: '#FB923C',
    skin: {
      body: '#2C2226',
      secondary: '#523438',
      joints: '#181214',
      visorBg: '#120808',
      visorGlow: '#FB923C',
      coreGlow: '#F97316',
      metalness: 0.55,
      roughness: 0.28,
    },
  },
  {
    id: 'skin_prism',
    category: 'skin',
    name: 'Prism',
    description: 'Pearl-white refractive shell that catches light like cut quartz.',
    price: 380,
    swatch: '#FDF2F8',
    swatchSecondary: '#34D399',
    skin: {
      body: '#FFF8FC',
      secondary: '#FBCFE8',
      joints: '#4B5563',
      visorBg: '#111827',
      visorGlow: '#34D399',
      coreGlow: '#F472B6',
      metalness: 0.6,
      roughness: 0.12,
      iridescent: true,
    },
  },
  {
    id: 'skin_nebula',
    category: 'skin',
    name: 'Nebula',
    description: 'Deep astral indigo accented with magenta starlight rings.',
    price: 440,
    swatch: '#312E81',
    swatchSecondary: '#E879F9',
    skin: {
      body: '#252362',
      secondary: '#4C1D95',
      joints: '#141236',
      visorBg: '#07061C',
      visorGlow: '#E879F9',
      coreGlow: '#38BDF8',
      metalness: 0.58,
      roughness: 0.18,
    },
  },
  {
    id: 'skin_chrono',
    category: 'skin',
    name: 'Chrono',
    description: 'Champagne gold and ivory chassis worn by senior loop architects.',
    price: 520,
    swatch: '#FEF3C7',
    swatchSecondary: '#D97706',
    skin: {
      body: '#FBF7EC',
      secondary: '#E8C56A',
      joints: '#3F3A2E',
      visorBg: '#17140D',
      visorGlow: '#FBBF24',
      coreGlow: '#22D3EE',
      metalness: 0.72,
      roughness: 0.18,
    },
  },
  {
    id: 'skin_void',
    category: 'skin',
    name: 'Void',
    description: 'Ultra-dark monochrome frame sculpted inside Sector Five.',
    price: 620,
    swatch: '#080C18',
    swatchSecondary: '#F4F7FB',
    skin: {
      body: '#090D1A',
      secondary: '#F4F7FB',
      joints: '#05070E',
      visorBg: '#000000',
      visorGlow: '#F4F7FB',
      coreGlow: '#C4B5FD',
      metalness: 0.8,
      roughness: 0.15,
    },
  },
  {
    id: 'skin_infinity',
    category: 'skin',
    name: 'Infinity',
    description: 'Sovereign ivory-and-gold apex casing uniting every recorded timeline.',
    price: 800,
    swatch: '#F8FAFC',
    swatchSecondary: '#8B5CF6',
    skin: {
      body: '#FFFFFF',
      secondary: '#F5D06A',
      joints: '#1E1B4B',
      visorBg: '#080C18',
      visorGlow: '#22D3EE',
      coreGlow: '#C4B5FD',
      metalness: 0.82,
      roughness: 0.1,
      iridescent: true,
    },
  },

  // ---------- Afterimage Colour Palettes ----------
  {
    id: 'pal_spectrum',
    category: 'afterimagePalette',
    name: 'Chronos Spectrum',
    description: 'Violet, coral, gold, emerald, cyan, and orange holographic hues.',
    price: 0,
    swatch: '#8B5CF6',
    swatchSecondary: '#F472B6',
    paletteColors: ['#8B5CF6', '#F472B6', '#FBBF24', '#34D399', '#22D3EE', '#FB923C'],
  },
  {
    id: 'pal_aurora',
    category: 'afterimagePalette',
    name: 'Aurora Drift',
    description: 'Glacial cyan, emerald, mint, and polar violet ribbons.',
    price: 150,
    swatch: '#22D3EE',
    swatchSecondary: '#34D399',
    paletteColors: ['#22D3EE', '#34D399', '#818CF8', '#2DD4BF', '#A78BFA', '#38BDF8'],
  },
  {
    id: 'pal_solstice',
    category: 'afterimagePalette',
    name: 'Solstice Gold',
    description: 'Sunlit amber, rose coral, peach, and celestial white-gold.',
    price: 180,
    swatch: '#FBBF24',
    swatchSecondary: '#FB923C',
    paletteColors: ['#FBBF24', '#FB923C', '#F472B6', '#FCD34D', '#F87171', '#C084FC'],
  },
  {
    id: 'pal_monolith',
    category: 'afterimagePalette',
    name: 'Monolith Prism',
    description: 'High-contrast platinum, violet, gold, and frost ice.',
    price: 240,
    swatch: '#E2E8F0',
    swatchSecondary: '#8B5CF6',
    paletteColors: ['#E2E8F0', '#C4B5FD', '#FDE68A', '#7DD3FC', '#FBCFE8', '#A7F3D0'],
  },

  // ---------- Temporal Trails ----------
  {
    id: 'trail_ribbon',
    category: 'trail',
    name: 'Phase Motes',
    description: 'Clean glowing particles trailing each Afterimage step.',
    price: 0,
    swatch: '#22D3EE',
  },
  {
    id: 'trail_helix',
    category: 'trail',
    name: 'Double Helix',
    description: 'Elevated dual-tone temporal stream pulsing with stride cadence.',
    price: 160,
    swatch: '#8B5CF6',
  },
  {
    id: 'trail_prism',
    category: 'trail',
    name: 'Prism Echo',
    description: 'Radiant crystalline spark trail with high visibility.',
    price: 260,
    swatch: '#F472B6',
  },
  {
    id: 'trail_gold',
    category: 'trail',
    name: 'Chrono Dust',
    description: 'Shimmering golden arc left across every synchronized loop.',
    price: 340,
    swatch: '#FBBF24',
  },

  // ---------- Reset Wave Effects ----------
  {
    id: 'reset_cyan',
    category: 'resetEffect',
    name: 'Harmonic Pulse',
    description: 'Crisp porcelain-cyan expanding spherical time ripple.',
    price: 0,
    swatch: '#22D3EE',
  },
  {
    id: 'reset_violet',
    category: 'resetEffect',
    name: 'Phase Inversion',
    description: 'Deep ultraviolet temporal wave with lavender edge flare.',
    price: 140,
    swatch: '#8B5CF6',
  },
  {
    id: 'reset_gold',
    category: 'resetEffect',
    name: 'Solar Rewind',
    description: 'Luminous golden chronosphere cascade.',
    price: 220,
    swatch: '#FBBF24',
  },
  {
    id: 'reset_emerald',
    category: 'resetEffect',
    name: 'Citadel Bloom',
    description: 'Refreshing emerald scan-pulse sweeping the chamber.',
    price: 220,
    swatch: '#34D399',
  },

  // ---------- Materialization Effects ----------
  {
    id: 'mat_scan',
    category: 'materialize',
    name: 'Vertical Scan',
    description: 'Clean bottom-to-top holographic lattice reconstruction.',
    price: 0,
    swatch: '#22D3EE',
  },
  {
    id: 'mat_ring',
    category: 'materialize',
    name: 'Halo Ring',
    description: 'Rising luminous ring with fine phase sparkles.',
    price: 150,
    swatch: '#C4B5FD',
  },
  {
    id: 'mat_burst',
    category: 'materialize',
    name: 'Starlight Fold',
    description: 'Converging golden-violet aperture burst.',
    price: 260,
    swatch: '#FBBF24',
  },

  // ---------- Badges & Titles ----------
  {
    id: 'badge_echo',
    category: 'badge',
    name: 'Echo Mark',
    description: 'Standard Chronos Experiment 001 crest.',
    price: 0,
    swatch: '#22D3EE',
    glyph: '◎',
  },
  {
    id: 'badge_sync',
    category: 'badge',
    name: 'Twin Sync',
    description: 'Interlocking dual-loop emblem.',
    price: 100,
    swatch: '#8B5CF6',
    glyph: '∞',
  },
  {
    id: 'badge_crown',
    category: 'badge',
    name: 'Architect Seal',
    description: 'Monolith insignia of the facility designer.',
    price: 300,
    swatch: '#FBBF24',
    glyph: '❖',
  },
  {
    id: 'title_subject',
    category: 'title',
    name: 'Subject 001',
    description: 'Awakened inside the Impossible Vault.',
    price: 0,
    swatch: '#94A3B8',
  },
  {
    id: 'title_conductor',
    category: 'title',
    name: 'Loop Conductor',
    description: 'Orchestrates synchronized selves with effortless timing.',
    price: 150,
    swatch: '#22D3EE',
  },
  {
    id: 'title_architect',
    category: 'title',
    name: 'Origin Architect',
    description: 'Built the institute sixty seconds at a time.',
    price: 400,
    swatch: '#FBBF24',
  },
];

export function getCosmeticById(id: string): CosmeticItem {
  return COSMETIC_ITEMS.find((c) => c.id === id) ?? COSMETIC_ITEMS[0];
}

export interface PlayerRank {
  name: string;
  minXp: number;
  color: string;
  tier: number;
}

export const PLAYER_RANKS: PlayerRank[] = [
  { tier: 1, name: 'First Echo', minXp: 0, color: '#94A3B8' },
  { tier: 2, name: 'Time Traveller', minXp: 200, color: '#22D3EE' },
  { tier: 3, name: 'Loop Apprentice', minXp: 500, color: '#38BDF8' },
  { tier: 4, name: 'Temporal Engineer', minXp: 950, color: '#34D399' },
  { tier: 5, name: 'Synchronization Expert', minXp: 1550, color: '#8B5CF6' },
  { tier: 6, name: 'Timeline Architect', minXp: 2300, color: '#F472B6' },
  { tier: 7, name: 'Paradox Master', minXp: 3200, color: '#FBBF24' },
  { tier: 8, name: 'Infinite Entity', minXp: 4400, color: '#F4F7FB' },
];

export function getRankForXp(xp: number): {
  current: PlayerRank;
  next: PlayerRank | null;
  progress: number;
} {
  let current = PLAYER_RANKS[0];
  for (const r of PLAYER_RANKS) {
    if (xp >= r.minXp) current = r;
  }
  const idx = PLAYER_RANKS.indexOf(current);
  const next = idx < PLAYER_RANKS.length - 1 ? PLAYER_RANKS[idx + 1] : null;
  const progress = next ? Math.min(1, Math.max(0, (xp - current.minXp) / (next.minXp - current.minXp))) : 1;
  return { current, next, progress };
}
