import { WORLD_THEMES, type WorldTheme } from '@/data/worlds';
import type {
  DifficultyTier,
  LevelDefinition,
  LevelProgressRecord,
  WorldThemeId,
} from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';

/**
 * Scalable, data-driven chapter & world registry.
 * Future chapters (Chapter III, IV, V, ...) can be registered here or passed
 * dynamically into the helper functions without altering core save/UI/progress code.
 */
export interface WorldDefinition {
  id: WorldThemeId;
  chapterId: string;
  orderInChapter: number;
  globalOrder: number;
  romanNumeral: string;
  name: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  bgGradient: string;
  /** Optional exclusive cosmetic unlocked upon clearing every chamber in this world. */
  completionRewardCosmeticId?: string;
  completionRewardLabel?: string;
  completionAchievementId?: string;
  mechanicsHighlights: string[];
}

export interface ChapterDefinition {
  id: string;
  number: number;
  romanNumeral: string;
  title: string;
  subtitle: string;
  description: string;
  accentHex: string;
  secondaryHex: string;
  bgGradient: string;
  worldIds: WorldThemeId[];
  /** Optional prerequisite chapter ID — completing all chambers in that chapter unlocks this chapter. */
  unlockAfterChapterId?: string;
  /** Specific chamber ID whose completion unlocks this chapter (falls back to last chamber of unlockAfterChapterId). */
  unlockAfterLevelId?: string;
  /** Whether a completion cinematic plays after clearing the chapter's finale chamber. */
  hasCompletionCinematic?: boolean;
  finaleLevelId?: string;
  completionRewardCosmeticId?: string;
  completionRewardLabel?: string;
  completionAchievementId?: string;
  /** Future chapters can remain disabled / omitted from playable screens. */
  released: boolean;
}

export const WORLD_DEFINITIONS: WorldDefinition[] = [
  // ---- CHAPTER I — THE AWAKENING (Chambers 1–20, all 7 original worlds preserved intact) ----
  {
    id: 'vault',
    chapterId: 'ch_1',
    orderInChapter: 1,
    globalOrder: 1,
    romanNumeral: 'I',
    name: 'The Awakening Vault',
    subtitle: 'White Porcelain & Cyan Glass',
    accentHex: '#06B6D4',
    secondaryHex: '#38BDF8',
    bgGradient: 'linear-gradient(135deg, #0b2436 0%, #0d3a4f 52%, #081826 100%)',
    mechanicsHighlights: ['Pressure Plates', 'Timed Switches', 'Echo Basics'],
  },
  {
    id: 'sky',
    chapterId: 'ch_1',
    orderInChapter: 2,
    globalOrder: 2,
    romanNumeral: 'II',
    name: 'The Sky Bridges',
    subtitle: 'Floating Cloud Terraces',
    accentHex: '#0EA5E9',
    secondaryHex: '#67E8F9',
    bgGradient: 'linear-gradient(135deg, #0c2745 0%, #11446c 52%, #08192e 100%)',
    mechanicsHighlights: ['Energy Cubes', 'Sky Bridges', 'Elevators'],
  },
  {
    id: 'factory',
    chapterId: 'ch_1',
    orderInChapter: 3,
    globalOrder: 3,
    romanNumeral: 'III',
    name: 'The Chrono Factory',
    subtitle: 'Sunlit Industrial Automation',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    bgGradient: 'linear-gradient(135deg, #2d1b0e 0%, #4d2911 52%, #190e07 100%)',
    mechanicsHighlights: ['Conveyors', 'Refiners', 'Automated Dispensers'],
  },
  {
    id: 'city',
    chapterId: 'ch_1',
    orderInChapter: 4,
    globalOrder: 4,
    romanNumeral: 'IV',
    name: 'The City Within',
    subtitle: 'Living Solar Arcology',
    accentHex: '#10B981',
    secondaryHex: '#34D399',
    bgGradient: 'linear-gradient(135deg, #0b2c25 0%, #0f4638 52%, #071915 100%)',
    mechanicsHighlights: ['Power Grids', 'Structure Sockets', 'Teleporters'],
  },
  {
    id: 'void',
    chapterId: 'ch_1',
    orderInChapter: 5,
    globalOrder: 5,
    romanNumeral: 'V',
    name: 'The Final Loop',
    subtitle: 'Ivory Twilight Horizon',
    accentHex: '#8B5CF6',
    secondaryHex: '#C4B5FD',
    bgGradient: 'linear-gradient(135deg, #1b1335 0%, #2f1f5e 52%, #0f0a21 100%)',
    mechanicsHighlights: ['Convergence Gates', 'Origin Relays', 'Multi-Echo'],
  },
  {
    id: 'mirror',
    chapterId: 'ch_1',
    orderInChapter: 6,
    globalOrder: 6,
    romanNumeral: 'V-A',
    name: 'The Mirror Spire',
    subtitle: 'Crystalline Parity Chambers',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    bgGradient: 'linear-gradient(135deg, #0d1d3a 0%, #1c3163 52%, #071024 100%)',
    mechanicsHighlights: ['XOR Logic', 'Vertical Echoes', 'Resonance Locks'],
  },
  {
    id: 'foundry',
    chapterId: 'ch_1',
    orderInChapter: 7,
    globalOrder: 7,
    romanNumeral: 'V-B',
    name: 'The Celestial Foundry',
    subtitle: 'Orbital Forge of Second 61',
    accentHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    bgGradient: 'linear-gradient(135deg, #271b09 0%, #442f0d 52%, #140d04 100%)',
    mechanicsHighlights: ['Twin Refiners', 'Harmonic Cascade', 'Second 61'],
  },

  // ---- CHAPTER II — BEYOND THE LOOP (Chambers 21–40, Worlds VI–X) ----
  {
    id: 'gravity_nexus',
    chapterId: 'ch_2',
    orderInChapter: 1,
    globalOrder: 8,
    romanNumeral: 'VI',
    name: 'The Gravity Nexus',
    subtitle: 'Floating Orbital Inversion Labs',
    accentHex: '#A855F7',
    secondaryHex: '#C084FC',
    bgGradient: 'linear-gradient(135deg, #1a0b30 0%, #341361 52%, #0d061c 100%)',
    completionRewardCosmeticId: 'skin_gravity_phantom',
    completionRewardLabel: 'Gravity Phantom Skin',
    completionAchievementId: 'gravity_architect',
    mechanicsHighlights: ['Gravity Updrafts', 'Low-G Isles', 'Inverted Ceiling Walk'],
  },
  {
    id: 'chrono_reactor',
    chapterId: 'ch_2',
    orderInChapter: 2,
    globalOrder: 9,
    romanNumeral: 'VII',
    name: 'The Chrono Reactor',
    subtitle: 'High-Voltage Plasma Core Facility',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    bgGradient: 'linear-gradient(135deg, #2b1106 0%, #57230a 52%, #160803 100%)',
    completionRewardCosmeticId: 'skin_reactor_core',
    completionRewardLabel: 'Reactor Core Skin',
    completionAchievementId: 'reactor_engineer',
    mechanicsHighlights: ['Energy Cells', 'Ordered Coolant', 'Automated Foundry'],
  },
  {
    id: 'quantum_mirage',
    chapterId: 'ch_2',
    orderInChapter: 3,
    globalOrder: 10,
    romanNumeral: 'VIII',
    name: 'The Quantum Mirage',
    subtitle: 'Reflective Cyan & Magenta Holograms',
    accentHex: '#06B6D4',
    secondaryHex: '#EC4899',
    bgGradient: 'linear-gradient(135deg, #072233 0%, #32123b 52%, #061321 100%)',
    completionRewardCosmeticId: 'skin_quantum_mirage',
    completionRewardLabel: 'Quantum Mirage Skin',
    completionAchievementId: 'quantum_traveller',
    mechanicsHighlights: ['Puzzle Beams', 'Sliding Mirrors', 'Phase A/B & Parallel Realms'],
  },
  {
    id: 'fractured_archive',
    chapterId: 'ch_2',
    orderInChapter: 4,
    globalOrder: 11,
    romanNumeral: 'IX',
    name: 'The Fractured Archive',
    subtitle: 'Ancient Emerald Digital Ruins',
    accentHex: '#10B981',
    secondaryHex: '#2DD4BF',
    bgGradient: 'linear-gradient(135deg, #06211c 0%, #0d4537 52%, #03120f 100%)',
    completionRewardCosmeticId: 'skin_archive_guardian',
    completionRewardLabel: 'Archive Guardian Skin',
    completionAchievementId: 'archive_restorer',
    mechanicsHighlights: ['Memory Fragments', 'Reconstruction Stations', 'Rune Ciphers'],
  },
  {
    id: 'temporal_frontier',
    chapterId: 'ch_2',
    orderInChapter: 5,
    globalOrder: 12,
    romanNumeral: 'X',
    name: 'The Temporal Frontier',
    subtitle: 'Cosmic Clocks & Uncharted Horizons',
    accentHex: '#F59E0B',
    secondaryHex: '#A78BFA',
    bgGradient: 'linear-gradient(135deg, #1b132b 0%, #3d2a12 52%, #090612 100%)',
    completionRewardCosmeticId: 'trail_golden_timeline',
    completionRewardLabel: 'Golden Timeline Trail',
    completionAchievementId: 'master_of_time',
    mechanicsHighlights: ['Temporal Locks', 'Echo Networks', 'Transforming Reality'],
  },
];

export const CHAPTER_DEFINITIONS: ChapterDefinition[] = [
  {
    id: 'ch_1',
    number: 1,
    romanNumeral: 'I',
    title: 'The Awakening',
    subtitle: 'The First Sixty-One Seconds',
    description:
      'Awaken inside the Awakening Vault, master deterministic Afterimage loops across seven foundational sectors, and breach second sixty-one.',
    accentHex: '#22D3EE',
    secondaryHex: '#38BDF8',
    bgGradient: 'linear-gradient(135deg, #091d2e 0%, #10324e 48%, #071220 100%)',
    worldIds: ['vault', 'sky', 'factory', 'city', 'void', 'mirror', 'foundry'],
    finaleLevelId: 'lvl_20_second_sixty_one',
    released: true,
  },
  {
    id: 'ch_2',
    number: 2,
    romanNumeral: 'II',
    title: 'Beyond the Loop',
    subtitle: 'Five Fractured Realms Beyond 00:60',
    description:
      'Venture past the sealed loop into inverted gravity labs, volatile chrono reactors, reflective mirror circuits, emerald memory ruins, and the cosmic clocks of the Temporal Frontier.',
    accentHex: '#A855F7',
    secondaryHex: '#F59E0B',
    bgGradient: 'linear-gradient(135deg, #1c0b33 0%, #3a194d 45%, #2b1d0b 100%)',
    worldIds: [
      'gravity_nexus',
      'chrono_reactor',
      'quantum_mirage',
      'fractured_archive',
      'temporal_frontier',
    ],
    unlockAfterChapterId: 'ch_1',
    unlockAfterLevelId: 'lvl_20_second_sixty_one',
    hasCompletionCinematic: true,
    finaleLevelId: 'lvl_40_the_nexus_beyond',
    completionRewardCosmeticId: 'skin_eternal_echo',
    completionRewardLabel: 'Eternal Echo Animated Skin',
    completionAchievementId: 'beyond_the_loop',
    released: true,
  },
];

export interface ChapterProgressSummary {
  chapter: ChapterDefinition;
  levels: LevelDefinition[];
  totalLevels: number;
  completedLevels: number;
  starsEarned: number;
  maxStars: number;
  percent: number;
  unlocked: boolean;
  completed: boolean;
  nextPlayableLevel: LevelDefinition | null;
}

export interface WorldProgressSummary {
  world: WorldDefinition;
  theme: WorldTheme;
  levels: LevelDefinition[];
  totalLevels: number;
  completedLevels: number;
  starsEarned: number;
  maxStars: number;
  percent: number;
  unlocked: boolean;
  completed: boolean;
  nextPlayableLevel: LevelDefinition | null;
}

export interface OverallCampaignSummary {
  totalChapters: number;
  completedChapters: number;
  totalWorlds: number;
  completedWorlds: number;
  totalLevels: number;
  completedLevels: number;
  totalStars: number;
  maxStars: number;
  percent: number;
}

export function getReleasedChapters(
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS
): ChapterDefinition[] {
  return chapters.filter((c) => c.released).sort((a, b) => a.number - b.number);
}

export function getWorldDefinition(
  worldId: WorldThemeId,
  worlds: WorldDefinition[] = WORLD_DEFINITIONS
): WorldDefinition | undefined {
  return worlds.find((w) => w.id === worldId);
}

export function getChapterForLevel(
  level: Pick<LevelDefinition, 'worldId' | 'chapterId'>,
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS
): ChapterDefinition | undefined {
  if (level.chapterId) {
    const byId = chapters.find((c) => c.id === level.chapterId);
    if (byId) return byId;
  }
  return chapters.find((c) => c.worldIds.includes(level.worldId));
}

export function getLevelsForChapter(
  chapterId: string,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS,
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS
): LevelDefinition[] {
  const ch = chapters.find((c) => c.id === chapterId);
  if (!ch) return [];
  // Ensure a level without explicit chapterId is owned only by its primary (first-listed) chapter
  return levels
    .filter((l) => {
      if (l.chapterId) return l.chapterId === chapterId;
      const primary = chapters.find((c) => c.worldIds.includes(l.worldId));
      return primary?.id === chapterId;
    })
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

export function getLevelsForWorld(
  worldId: WorldThemeId,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS
): LevelDefinition[] {
  return levels
    .filter((l) => l.worldId === worldId)
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

export function getWorldsForChapter(
  chapterId: string,
  worlds: WorldDefinition[] = WORLD_DEFINITIONS
): WorldDefinition[] {
  return worlds
    .filter((w) => w.chapterId === chapterId)
    .sort((a, b) => a.orderInChapter - b.orderInChapter);
}

export function isChapterUnlocked(
  chapter: ChapterDefinition,
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS,
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS
): boolean {
  if (!chapter.unlockAfterChapterId && !chapter.unlockAfterLevelId) return true;
  // A bypassed chamber opens the path without ever counting as completed.
  const opensPath = (levelId: string | undefined) => {
    if (!levelId) return false;
    const rec = progress[levelId];
    return Boolean(rec?.completed || rec?.bypassed);
  };
  if (opensPath(chapter.unlockAfterLevelId)) return true;
  if (chapter.unlockAfterChapterId) {
    const prevLevels = getLevelsForChapter(chapter.unlockAfterChapterId, levels, chapters);
    if (prevLevels.length === 0) return true;
    const lastPrev = prevLevels[prevLevels.length - 1];
    if (lastPrev && opensPath(lastPrev.id)) return true;
  }
  // Also unlock if the player already has any cleared (or bypassed) chamber in this chapter
  const ownLevels = getLevelsForChapter(chapter.id, levels, chapters);
  return ownLevels.some((l) => opensPath(l.id));
}

export function isLevelUnlocked(
  level: LevelDefinition,
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS
): boolean {
  if ((level.number ?? 1) <= 1) return true;
  if (progress[level.id]?.completed) return true;
  const sorted = [...levels].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const idx = sorted.findIndex((l) => l.id === level.id);
  if (idx <= 0) return true;
  const prev = sorted[idx - 1];
  // A previous chamber that was bypassed still opens access to its successor.
  return Boolean(progress[prev.id]?.completed || progress[prev.id]?.bypassed);
}

export function getChapterProgress(
  chapter: ChapterDefinition,
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS,
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS
): ChapterProgressSummary {
  const chLevels = getLevelsForChapter(chapter.id, levels, chapters);
  const completedLevels = chLevels.filter((l) => progress[l.id]?.completed).length;
  const starsEarned = chLevels.reduce((acc, l) => acc + (progress[l.id]?.stars ?? 0), 0);
  const maxStars = chLevels.length * 3;
  const unlocked = isChapterUnlocked(chapter, progress, levels, chapters);
  const completed = chLevels.length > 0 && completedLevels === chLevels.length;
  const nextPlayableLevel = unlocked
    ? chLevels.find((l) => !progress[l.id]?.completed && isLevelUnlocked(l, progress, levels)) ??
      chLevels[0] ??
      null
    : null;
  return {
    chapter,
    levels: chLevels,
    totalLevels: chLevels.length,
    completedLevels,
    starsEarned,
    maxStars,
    percent: chLevels.length > 0 ? Math.round((completedLevels / chLevels.length) * 100) : 0,
    unlocked,
    completed,
    nextPlayableLevel,
  };
}

export function getWorldProgress(
  world: WorldDefinition,
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS
): WorldProgressSummary {
  const wLevels = getLevelsForWorld(world.id, levels);
  const completedLevels = wLevels.filter((l) => progress[l.id]?.completed).length;
  const starsEarned = wLevels.reduce((acc, l) => acc + (progress[l.id]?.stars ?? 0), 0);
  const maxStars = wLevels.length * 3;
  const unlocked = wLevels.some((l) => isLevelUnlocked(l, progress, levels));
  const completed = wLevels.length > 0 && completedLevels === wLevels.length;
  const nextPlayableLevel = unlocked
    ? wLevels.find((l) => !progress[l.id]?.completed && isLevelUnlocked(l, progress, levels)) ??
      wLevels[0] ??
      null
    : null;
  return {
    world,
    theme: WORLD_THEMES[world.id],
    levels: wLevels,
    totalLevels: wLevels.length,
    completedLevels,
    starsEarned,
    maxStars,
    percent: wLevels.length > 0 ? Math.round((completedLevels / wLevels.length) * 100) : 0,
    unlocked,
    completed,
    nextPlayableLevel,
  };
}

export function getOverallCampaignProgress(
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS,
  chapters: ChapterDefinition[] = CHAPTER_DEFINITIONS,
  worlds: WorldDefinition[] = WORLD_DEFINITIONS
): OverallCampaignSummary {
  const released = getReleasedChapters(chapters);
  const summaries = released.map((ch) => getChapterProgress(ch, progress, levels, released));
  const releasedWorldIds = new Set(released.flatMap((c) => c.worldIds));
  const activeWorlds = worlds.filter((w) => releasedWorldIds.has(w.id));
  const completedWorlds = activeWorlds.filter((w) => getWorldProgress(w, progress, levels).completed).length;
  const totalLevels = summaries.reduce((s, x) => s + x.totalLevels, 0);
  const completedLevels = summaries.reduce((s, x) => s + x.completedLevels, 0);
  const totalStars = summaries.reduce((s, x) => s + x.starsEarned, 0);
  const maxStars = summaries.reduce((s, x) => s + x.maxStars, 0);
  return {
    totalChapters: released.length,
    completedChapters: summaries.filter((s) => s.completed).length,
    totalWorlds: activeWorlds.length,
    completedWorlds,
    totalLevels,
    completedLevels,
    totalStars,
    maxStars,
    percent: totalLevels > 0 ? Math.round((completedLevels / totalLevels) * 100) : 0,
  };
}

export function getDifficultyBadge(level: Pick<LevelDefinition, 'number' | 'difficulty'>): {
  tier: DifficultyTier;
  label: string;
  color: string;
} {
  const num = level.number ?? 1;
  const tier: DifficultyTier =
    level.difficulty ??
    (num <= 4
      ? 'introduction'
      : num <= 10
        ? 'advanced'
        : num <= 15
          ? 'expert'
          : num <= 19
            ? 'master'
            : 'finale');
  switch (tier) {
    case 'introduction':
      return { tier, label: 'Introduction', color: '#34D399' };
    case 'intermediate':
      return { tier, label: 'Intermediate', color: '#22D3EE' };
    case 'advanced':
      return { tier, label: 'Advanced', color: '#38BDF8' };
    case 'expert':
      return { tier, label: 'Expert', color: '#A855F7' };
    case 'master':
      return { tier, label: 'Master', color: '#F97316' };
    case 'finale':
      return { tier, label: 'Chapter Finale', color: '#FDE68A' };
  }
}

/**
 * Returns the list of level IDs currently unlocked based strictly on deterministic
 * sequential progression (existing Chamber 20 clears immediately unlock Chapter II & Chamber 21).
 */
export function getUnlockedLevelIds(
  progress: Record<string, LevelProgressRecord>,
  levels: LevelDefinition[] = CAMPAIGN_LEVELS
): string[] {
  return [...levels]
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
    .filter((lvl) => isLevelUnlocked(lvl, progress, levels))
    .map((lvl) => lvl.id);
}
