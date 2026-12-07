/**
 * Authoritative server-side catalog & monotonic save merger for AFTERIMAGE
 * (Netlify Functions + Netlify Database).
 *
 * Mirrors src/data/cosmetics.ts, src/data/achievements.ts, and
 * netlify/database/migrations/20261204120000_init_glitchworks_accounts/migration.sql.
 * Exact parity is enforced by automated tests.
 */

export const DEFAULT_GAME_ID = 'afterimage';

export const COSMETIC_PRICES: Readonly<Record<string, number>> = Object.freeze({
  skin_original: 0,
  skin_phantom: 120,
  skin_neon: 160,
  skin_quantum: 200,
  skin_eclipse: 250,
  skin_frost: 280,
  skin_ember: 320,
  skin_prism: 380,
  skin_nebula: 440,
  skin_chrono: 520,
  skin_void: 620,
  skin_infinity: 800,
  skin_gravity_phantom: 360,
  skin_reactor_core: 420,
  skin_quantum_mirage: 480,
  skin_archive_guardian: 520,
  skin_eternal_echo: 900,
  pal_spectrum: 0,
  pal_aurora: 150,
  pal_solstice: 180,
  pal_monolith: 240,
  trail_ribbon: 0,
  trail_helix: 160,
  trail_prism: 260,
  trail_gold: 340,
  trail_gravity_distortion: 240,
  trail_plasma_reactor: 280,
  trail_quantum_ribbon: 320,
  trail_fragmented_memory: 360,
  trail_golden_timeline: 450,
  reset_cyan: 0,
  reset_violet: 140,
  reset_gold: 220,
  reset_emerald: 220,
  reset_gravity_collapse: 220,
  reset_reactor_pulse: 250,
  reset_quantum_fracture: 290,
  reset_archive_reconstruction: 320,
  reset_temporal_convergence: 400,
  mat_scan: 0,
  mat_ring: 150,
  mat_burst: 260,
  badge_echo: 0,
  badge_sync: 100,
  badge_crown: 300,
  title_subject: 0,
  title_conductor: 150,
  title_architect: 400,
});

export const COSMETIC_SLOT_BY_PREFIX: Readonly<Record<string, keyof EquippedLoadout>> = Object.freeze({
  skin_: 'skinId',
  pal_: 'afterimagePaletteId',
  trail_: 'trailId',
  reset_: 'resetEffectId',
  mat_: 'materializeId',
  badge_: 'badgeId',
  title_: 'titleId',
});

export const STARTER_COSMETICS: readonly string[] = Object.freeze(
  Object.entries(COSMETIC_PRICES)
    .filter(([, price]) => price === 0)
    .map(([id]) => id)
);

export const ACHIEVEMENT_REWARDS: Readonly<Record<string, { coins: number; xp: number }>> =
  Object.freeze({
    first_echo: { coins: 40, xp: 60 },
    better_together: { coins: 60, xp: 90 },
    vault_cleared: { coins: 120, xp: 180 },
    sky_cleared: { coins: 140, xp: 200 },
    assembly_complete: { coins: 160, xp: 220 },
    city_builder: { coins: 180, xp: 250 },
    loop_broken: { coins: 300, xp: 450 },
    perfect_sync: { coins: 60, xp: 80 },
    star_collector_15: { coins: 150, xp: 220 },
    star_collector_30: { coins: 400, xp: 600 },
    minimalist: { coins: 75, xp: 100 },
    no_conflict: { coins: 80, xp: 110 },
    swift_loop: { coins: 75, xp: 100 },
    clutch_finish: { coins: 90, xp: 120 },
    trio_team: { coins: 60, xp: 80 },
    ensemble_six: { coins: 110, xp: 150 },
    infinite_selves: { coins: 120, xp: 160 },
    hundred_loops: { coins: 150, xp: 200 },
    time_architect: { coins: 50, xp: 70 },
    editor_master: { coins: 100, xp: 140 },
    clean_slate: { coins: 30, xp: 40 },
    paradox_spotted: { coins: 45, xp: 60 },
    paradox_solver: { coins: 120, xp: 170 },
    daily_pioneer: { coins: 100, xp: 140 },
    factory_tier_2: { coins: 110, xp: 160 },
    speedrunner: { coins: 90, xp: 120 },
    creative_mind: { coins: 100, xp: 140 },
    director_cut: { coins: 50, xp: 70 },
    heavy_lifter: { coins: 60, xp: 80 },
    master_builder: { coins: 110, xp: 150 },
    fresh_coat: { coins: 50, xp: 70 },
    archivist: { coins: 130, xp: 190 },
    // Chapter II — Beyond the Loop
    temporal_pioneer: { coins: 90, xp: 130 },
    gravity_architect: { coins: 160, xp: 220 },
    reactor_engineer: { coins: 180, xp: 250 },
    quantum_traveller: { coins: 200, xp: 280 },
    memory_collector: { coins: 140, xp: 190 },
    archive_restorer: { coins: 220, xp: 310 },
    master_of_time: { coins: 260, xp: 360 },
    nexus_discovered: { coins: 240, xp: 340 },
    beyond_the_loop: { coins: 360, xp: 520 },
    forty_chambers: { coins: 420, xp: 600 },
    perfect_synchronization: { coins: 260, xp: 380 },
    echo_commander: { coins: 150, xp: 210 },
    reality_architect: { coins: 150, xp: 220 },
    master_of_dimensions: { coins: 140, xp: 200 },
    chrono_legend: { coins: 450, xp: 650 },
    // Temporal Assistance (5 optional accessibility achievements — rewards < assistance prices)
    temporal_student: { coins: 25, xp: 60 },
    echo_apprentice: { coins: 20, xp: 50 },
    knowledge_is_power: { coins: 30, xp: 70 },
    second_chance: { coins: 35, xp: 80 },
    independent_architect: { coins: 100, xp: 200 },
  });

export const VALID_GAME_MODES = new Set([
  'campaign',
  'daily',
  'speedrun',
  'paradox',
  'sandbox',
  'infinite',
  'custom',
  'replay',
]);

export const REWARD_CONSTANTS = Object.freeze({
  FIRST_CLEAR_COINS: 75,
  REPEAT_CLEAR_COINS: 25,
  EXTRA_STAR_COINS: 25,
  NO_CONFLICT_BONUS_COINS: 15,
  TERMINAL_COINS: 25,
  INFINITE_TIER_COINS: 50,
  MAX_INFINITE_TIER: 50,
  MAX_REPEAT_CLEARS_MIGRATION_PER_LEVEL: 20,
});

export interface EquippedLoadout {
  skinId: string;
  afterimagePaletteId: string;
  trailId: string;
  resetEffectId: string;
  materializeId: string;
  badgeId: string;
  titleId: string;
}

export interface LevelProgressRecord {
  levelId: string;
  completed: boolean;
  stars: number;
  bestTimelines: number;
  bestTimeSeconds: number;
  completions: number;
  noConflictClear: boolean;
  terminalsRead: string[];
  lastCompletedAt: number;
  /** Genuine unsuccessful attempts (server clamps to 100000, monotonic on merge). */
  attempts: number;
  assistanceUnlocked: boolean;
  bypassed: boolean;
  bypassedAt: number;
}

/** Per-chamber Temporal Assistance entitlement (permanent, server-verified). */
export interface ChamberAssistanceRecord {
  hintOwned: boolean;
  guideOwned: boolean;
  guideWatched: boolean;
  hintPaid: number;
  guidePaid: number;
  guideStepReached: number;
  updatedAt: number;
}

export interface AfterimageAssistanceStats {
  hintsPurchased: number;
  guidesPurchased: number;
  guidesWatched: number;
  bypassesPurchased: number;
  chambersClearedAfterHint: number;
  chambersClearedAfterGuide: number;
  previouslyBypassedChambersCleared: number;
  assistedFreeChaptersCleared: string[];
}

export interface LeaderboardEntryRecord {
  id: string;
  levelId: string;
  levelName: string;
  mode: string;
  timelinesUsed: number;
  timeSeconds: number;
  stars: number;
  noConflicts: boolean;
  score?: number;
  dateKey?: string;
  recordedAt: number;
}

export interface AfterimageSaveStats {
  totalLoopsRecorded: number;
  totalAfterimagesSpawned: number;
  totalLevelsCompleted: number;
  totalPlayTimeSeconds: number;
  totalParadoxesResolved: number;
  totalDailyCompleted: number;
  dailyStreak: number;
  lastDailyDate?: string;
  totalTimelineEdits: number;
  totalTimelineDeletes: number;
  totalReplaysWatched: number;
  totalCustomLevelsCreated: number;
  totalCustomLevelsPublished: number;
  totalCrateDrops: number;
  bestInfiniteTier: number;
  terminalsDiscovered: string[];
  totalMirrorsRotated?: number;
  totalMemoryFragmentsDelivered?: number;
  totalTemporalLocks?: number;
  totalReconstructions?: number;
  [key: string]: unknown;
}

export interface AfterimageSavePayload {
  schemaVersion: number;
  seenCinematic: boolean;
  glitchCoins: number;
  xp: number;
  levelProgress: Record<string, LevelProgressRecord>;
  unlockedAchievements: Record<string, number>;
  ownedCosmetics: string[];
  equipped: EquippedLoadout;
  dailyCompletedDates: string[];
  leaderboard: LeaderboardEntryRecord[];
  transactions: unknown[];
  stats: AfterimageSaveStats;
  updatedAt: number;
  /** Temporal Assistance entitlements keyed by chamber id. */
  chamberAssistance: Record<string, ChamberAssistanceRecord>;
  assistanceStats: AfterimageAssistanceStats;
}

export function getCosmeticSlot(itemId: string): keyof EquippedLoadout | null {
  for (const [prefix, slot] of Object.entries(COSMETIC_SLOT_BY_PREFIX)) {
    if (itemId.startsWith(prefix)) return slot;
  }
  return null;
}

export function defaultEquipped(): EquippedLoadout {
  return {
    skinId: 'skin_original',
    afterimagePaletteId: 'pal_spectrum',
    trailId: 'trail_ribbon',
    resetEffectId: 'reset_cyan',
    materializeId: 'mat_scan',
    badgeId: 'badge_echo',
    titleId: 'title_subject',
  };
}

export function createEmptyAfterimageSave(walletBalance = 0): AfterimageSavePayload {
  return {
    schemaVersion: 1,
    seenCinematic: false,
    glitchCoins: Math.max(0, Math.floor(walletBalance)),
    xp: 0,
    levelProgress: {},
    unlockedAchievements: {},
    ownedCosmetics: [...STARTER_COSMETICS],
    equipped: defaultEquipped(),
    dailyCompletedDates: [],
    leaderboard: [],
    transactions: [],
    chamberAssistance: {},
    assistanceStats: {
      hintsPurchased: 0,
      guidesPurchased: 0,
      guidesWatched: 0,
      bypassesPurchased: 0,
      chambersClearedAfterHint: 0,
      chambersClearedAfterGuide: 0,
      previouslyBypassedChambersCleared: 0,
      assistedFreeChaptersCleared: [],
    },
    stats: {
      totalLoopsRecorded: 0,
      totalAfterimagesSpawned: 0,
      totalLevelsCompleted: 0,
      totalPlayTimeSeconds: 0,
      totalParadoxesResolved: 0,
      totalDailyCompleted: 0,
      dailyStreak: 0,
      totalTimelineEdits: 0,
      totalTimelineDeletes: 0,
      totalReplaysWatched: 0,
      totalCustomLevelsCreated: 0,
      totalCustomLevelsPublished: 0,
      totalCrateDrops: 0,
      bestInfiniteTier: 1,
      terminalsDiscovered: [],
      totalMirrorsRotated: 0,
      totalMemoryFragmentsDelivered: 0,
      totalTemporalLocks: 0,
      totalReconstructions: 0,
    },
    updatedAt: Date.now(),
  };
}

function safeInt(val: unknown, max = 100_000_000, min = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function safeNum(val: unknown, max = 100_000_000, min = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function safeStrArray(val: unknown, maxLen: number, itemMaxLen = 80, pattern?: RegExp): string[] {
  if (!Array.isArray(val)) return [];
  const out = new Set<string>();
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > itemMaxLen) continue;
    if (pattern && !pattern.test(trimmed)) continue;
    out.add(trimmed);
    if (out.size >= maxLen) break;
  }
  return Array.from(out).sort();
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function sanitizeRawSave(
  raw: unknown,
  authoritativeWalletBalance: number
): AfterimageSavePayload {
  const base = createEmptyAfterimageSave(authoritativeWalletBalance);
  if (!isPlainObject(raw)) return base;

  base.seenCinematic = Boolean(raw.seenCinematic);
  base.glitchCoins = Math.max(0, Math.floor(authoritativeWalletBalance));
  base.xp = safeInt(raw.xp, 50_000_000);
  base.updatedAt = safeInt(raw.updatedAt, 9_999_999_999_999) || Date.now();

  if (isPlainObject(raw.levelProgress)) {
    const entries = Object.entries(raw.levelProgress).slice(0, 300);
    for (const [k, v] of entries) {
      if (!k || k.length > 80 || !isPlainObject(v)) continue;
      base.levelProgress[k] = {
        levelId: k,
        completed: Boolean(v.completed),
        stars: safeInt(v.stars, 3),
        bestTimelines: safeInt(v.bestTimelines, 999),
        bestTimeSeconds: safeNum(v.bestTimeSeconds, 99_999),
        completions: safeInt(v.completions, 100_000),
        noConflictClear: Boolean(v.noConflictClear),
        terminalsRead: safeStrArray(v.terminalsRead, 40),
        lastCompletedAt: safeInt(v.lastCompletedAt, 9_999_999_999_999),
        attempts: safeInt(v.attempts, 100_000),
        assistanceUnlocked: Boolean(v.assistanceUnlocked),
        bypassed: Boolean(v.bypassed),
        bypassedAt: safeInt(v.bypassedAt, 9_999_999_999_999),
      };
    }
  }

  if (isPlainObject(raw.chamberAssistance)) {
    const entries = Object.entries(raw.chamberAssistance).slice(0, 300);
    for (const [k, v] of entries) {
      if (!k || k.length > 80 || !isPlainObject(v)) continue;
      base.chamberAssistance[k] = {
        hintOwned: Boolean(v.hintOwned),
        guideOwned: Boolean(v.guideOwned),
        guideWatched: Boolean(v.guideWatched),
        hintPaid: safeInt(v.hintPaid, 10_000),
        guidePaid: safeInt(v.guidePaid, 10_000),
        guideStepReached: safeInt(v.guideStepReached, 999),
        updatedAt: safeInt(v.updatedAt, 9_999_999_999_999),
      };
    }
  }

  if (isPlainObject(raw.assistanceStats)) {
    const st = raw.assistanceStats;
    base.assistanceStats = {
      hintsPurchased: safeInt(st.hintsPurchased, 100_000),
      guidesPurchased: safeInt(st.guidesPurchased, 100_000),
      guidesWatched: safeInt(st.guidesWatched, 100_000),
      bypassesPurchased: safeInt(st.bypassesPurchased, 100_000),
      chambersClearedAfterHint: safeInt(st.chambersClearedAfterHint, 100_000),
      chambersClearedAfterGuide: safeInt(st.chambersClearedAfterGuide, 100_000),
      previouslyBypassedChambersCleared: safeInt(st.previouslyBypassedChambersCleared, 100_000),
      assistedFreeChaptersCleared: safeStrArray(st.assistedFreeChaptersCleared, 40),
    };
  }

  if (isPlainObject(raw.unlockedAchievements)) {
    for (const [achId, ts] of Object.entries(raw.unlockedAchievements)) {
      if (!Object.prototype.hasOwnProperty.call(ACHIEVEMENT_REWARDS, achId)) continue;
      base.unlockedAchievements[achId] = safeInt(ts, 9_999_999_999_999) || Date.now();
    }
  }

  const ownedSet = new Set<string>(STARTER_COSMETICS);
  if (Array.isArray(raw.ownedCosmetics)) {
    for (const item of raw.ownedCosmetics) {
      if (typeof item === 'string' && Object.prototype.hasOwnProperty.call(COSMETIC_PRICES, item)) {
        ownedSet.add(item);
      }
    }
  }
  base.ownedCosmetics = Array.from(ownedSet).sort();

  const eq = isPlainObject(raw.equipped) ? raw.equipped : {};
  const defaults = defaultEquipped();
  base.equipped = {
    skinId:
      typeof eq.skinId === 'string' && ownedSet.has(eq.skinId) ? eq.skinId : defaults.skinId,
    afterimagePaletteId:
      typeof eq.afterimagePaletteId === 'string' && ownedSet.has(eq.afterimagePaletteId)
        ? eq.afterimagePaletteId
        : defaults.afterimagePaletteId,
    trailId:
      typeof eq.trailId === 'string' && ownedSet.has(eq.trailId) ? eq.trailId : defaults.trailId,
    resetEffectId:
      typeof eq.resetEffectId === 'string' && ownedSet.has(eq.resetEffectId)
        ? eq.resetEffectId
        : defaults.resetEffectId,
    materializeId:
      typeof eq.materializeId === 'string' && ownedSet.has(eq.materializeId)
        ? eq.materializeId
        : defaults.materializeId,
    badgeId:
      typeof eq.badgeId === 'string' && ownedSet.has(eq.badgeId) ? eq.badgeId : defaults.badgeId,
    titleId:
      typeof eq.titleId === 'string' && ownedSet.has(eq.titleId) ? eq.titleId : defaults.titleId,
  };

  base.dailyCompletedDates = safeStrArray(
    raw.dailyCompletedDates,
    1000,
    16,
    /^\d{4}-\d{2}-\d{2}$/
  );

  if (Array.isArray(raw.leaderboard)) {
    const seen = new Set<string>();
    for (const item of raw.leaderboard.slice(0, 200)) {
      if (!isPlainObject(item)) continue;
      const id = typeof item.id === 'string' ? item.id.trim().slice(0, 100) : '';
      const levelId = typeof item.levelId === 'string' ? item.levelId.trim().slice(0, 80) : '';
      const levelName =
        typeof item.levelName === 'string' ? item.levelName.trim().slice(0, 120) : levelId;
      const mode = typeof item.mode === 'string' ? item.mode.trim() : '';
      if (!id || !levelId || !VALID_GAME_MODES.has(mode) || seen.has(id)) continue;
      const timelinesUsed = safeInt(item.timelinesUsed, 200, 1);
      const timeSeconds = safeNum(item.timeSeconds, 3600, 0.1);
      const stars = safeInt(item.stars, 3, 1);
      seen.add(id);
      base.leaderboard.push({
        id,
        levelId,
        levelName,
        mode,
        timelinesUsed,
        timeSeconds,
        stars,
        noConflicts: Boolean(item.noConflicts),
        score: item.score !== undefined && item.score !== null ? safeInt(item.score, 10_000_000) : undefined,
        dateKey:
          typeof item.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)
            ? item.dateKey
            : undefined,
        recordedAt: safeInt(item.recordedAt, 9_999_999_999_999) || Date.now(),
      });
    }
  }

  const rs = isPlainObject(raw.stats) ? raw.stats : {};
  const terminalsDiscovered = safeStrArray(rs.terminalsDiscovered, 200);
  base.stats = {
    totalLoopsRecorded: safeInt(rs.totalLoopsRecorded),
    totalAfterimagesSpawned: safeInt(rs.totalAfterimagesSpawned),
    totalLevelsCompleted: safeInt(rs.totalLevelsCompleted),
    totalPlayTimeSeconds: safeNum(rs.totalPlayTimeSeconds),
    totalParadoxesResolved: safeInt(rs.totalParadoxesResolved),
    totalDailyCompleted: Math.max(
      safeInt(rs.totalDailyCompleted),
      base.dailyCompletedDates.length
    ),
    dailyStreak: safeInt(rs.dailyStreak, 10_000),
    lastDailyDate:
      typeof rs.lastDailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rs.lastDailyDate)
        ? rs.lastDailyDate
        : undefined,
    totalTimelineEdits: safeInt(rs.totalTimelineEdits),
    totalTimelineDeletes: safeInt(rs.totalTimelineDeletes),
    totalReplaysWatched: safeInt(rs.totalReplaysWatched),
    totalCustomLevelsCreated: safeInt(rs.totalCustomLevelsCreated),
    totalCustomLevelsPublished: safeInt(rs.totalCustomLevelsPublished),
    totalCrateDrops: safeInt(rs.totalCrateDrops),
    bestInfiniteTier: Math.max(1, safeInt(rs.bestInfiniteTier, REWARD_CONSTANTS.MAX_INFINITE_TIER, 1)),
    terminalsDiscovered,
    totalMirrorsRotated: safeInt(rs.totalMirrorsRotated),
    totalMemoryFragmentsDelivered: safeInt(rs.totalMemoryFragmentsDelivered),
    totalTemporalLocks: safeInt(rs.totalTemporalLocks),
    totalReconstructions: safeInt(rs.totalReconstructions),
  };

  if (Array.isArray(raw.transactions)) {
    base.transactions = raw.transactions.slice(-50);
  }

  return base;
}

export function mergeAfterimageSaves(
  currentRaw: AfterimageSavePayload,
  incomingRaw: AfterimageSavePayload,
  options: {
    authoritativeWalletBalance: number;
    authoritativeOwnedCosmetics?: string[];
  }
): AfterimageSavePayload {
  const a = sanitizeRawSave(currentRaw, options.authoritativeWalletBalance);
  const b = sanitizeRawSave(incomingRaw, options.authoritativeWalletBalance);

  // Owned cosmetics come strictly from server-verified inventory unless explicitly approved (e.g. migration)
  const ownedSet = new Set<string>(STARTER_COSMETICS);
  for (const id of options.authoritativeOwnedCosmetics ?? a.ownedCosmetics) {
    if (Object.prototype.hasOwnProperty.call(COSMETIC_PRICES, id)) {
      ownedSet.add(id);
    }
  }
  const ownedCosmetics = Array.from(ownedSet).sort();

  const levelProgress: Record<string, LevelProgressRecord> = {};
  const levelKeys = new Set([...Object.keys(a.levelProgress), ...Object.keys(b.levelProgress)]);
  for (const key of levelKeys) {
    const la = a.levelProgress[key];
    const lb = b.levelProgress[key];
    if (!la) {
      levelProgress[key] = lb;
      continue;
    }
    if (!lb) {
      levelProgress[key] = la;
      continue;
    }
    const bestTimelines =
      la.bestTimelines > 0 && lb.bestTimelines > 0
        ? Math.min(la.bestTimelines, lb.bestTimelines)
        : Math.max(la.bestTimelines, lb.bestTimelines);
    const bestTimeSeconds =
      la.bestTimeSeconds > 0 && lb.bestTimeSeconds > 0
        ? Math.min(la.bestTimeSeconds, lb.bestTimeSeconds)
        : Math.max(la.bestTimeSeconds, lb.bestTimeSeconds);
    levelProgress[key] = {
      levelId: key,
      completed: la.completed || lb.completed,
      stars: Math.max(la.stars, lb.stars),
      bestTimelines,
      bestTimeSeconds: Math.round(bestTimeSeconds * 100) / 100,
      completions: Math.max(la.completions, lb.completions),
      noConflictClear: la.noConflictClear || lb.noConflictClear,
      terminalsRead: Array.from(new Set([...la.terminalsRead, ...lb.terminalsRead])).sort(),
      lastCompletedAt: Math.max(la.lastCompletedAt, lb.lastCompletedAt),
      attempts: Math.max(la.attempts ?? 0, lb.attempts ?? 0),
      assistanceUnlocked: Boolean(la.assistanceUnlocked || lb.assistanceUnlocked),
      bypassed: Boolean(la.bypassed || lb.bypassed),
      bypassedAt: Math.max(la.bypassedAt ?? 0, lb.bypassedAt ?? 0),
    };
  }

  const unlockedAchievements: Record<string, number> = {};
  const achKeys = new Set([
    ...Object.keys(a.unlockedAchievements),
    ...Object.keys(b.unlockedAchievements),
  ]);
  for (const id of achKeys) {
    if (!Object.prototype.hasOwnProperty.call(ACHIEVEMENT_REWARDS, id)) continue;
    const ta = a.unlockedAchievements[id];
    const tb = b.unlockedAchievements[id];
    unlockedAchievements[id] =
      ta && tb ? Math.min(ta, tb) : ta || tb || Date.now();
  }

  const dailyCompletedDates = Array.from(
    new Set([...a.dailyCompletedDates, ...b.dailyCompletedDates])
  ).sort();

  const lbMap = new Map<string, LeaderboardEntryRecord>();
  for (const e of [...a.leaderboard, ...b.leaderboard]) {
    if (!lbMap.has(e.id)) lbMap.set(e.id, e);
  }
  const leaderboard = Array.from(lbMap.values())
    .sort((x, y) => y.recordedAt - x.recordedAt)
    .slice(0, 150);

  const terminalsDiscovered = Array.from(
    new Set([...a.stats.terminalsDiscovered, ...b.stats.terminalsDiscovered])
  ).sort();

  const lastDailyDate =
    a.stats.lastDailyDate && b.stats.lastDailyDate
      ? a.stats.lastDailyDate > b.stats.lastDailyDate
        ? a.stats.lastDailyDate
        : b.stats.lastDailyDate
      : a.stats.lastDailyDate || b.stats.lastDailyDate;

  const preferB = b.updatedAt >= a.updatedAt;
  const pickEq = preferB ? b.equipped : a.equipped;
  const fallbackEq = preferB ? a.equipped : b.equipped;
  const def = defaultEquipped();
  const resolveSlot = (slot: keyof EquippedLoadout) =>
    ownedSet.has(pickEq[slot])
      ? pickEq[slot]
      : ownedSet.has(fallbackEq[slot])
        ? fallbackEq[slot]
        : def[slot];

  return {
    schemaVersion: 1,
    seenCinematic: a.seenCinematic || b.seenCinematic,
    glitchCoins: Math.max(0, Math.floor(options.authoritativeWalletBalance)),
    xp: Math.max(a.xp, b.xp),
    levelProgress,
    unlockedAchievements,
    ownedCosmetics,
    equipped: {
      skinId: resolveSlot('skinId'),
      afterimagePaletteId: resolveSlot('afterimagePaletteId'),
      trailId: resolveSlot('trailId'),
      resetEffectId: resolveSlot('resetEffectId'),
      materializeId: resolveSlot('materializeId'),
      badgeId: resolveSlot('badgeId'),
      titleId: resolveSlot('titleId'),
    },
    dailyCompletedDates,
    leaderboard,
    transactions: (preferB ? b.transactions : a.transactions).slice(-50),
    stats: {
      totalLoopsRecorded: Math.max(a.stats.totalLoopsRecorded, b.stats.totalLoopsRecorded),
      totalAfterimagesSpawned: Math.max(
        a.stats.totalAfterimagesSpawned,
        b.stats.totalAfterimagesSpawned
      ),
      totalLevelsCompleted: Math.max(a.stats.totalLevelsCompleted, b.stats.totalLevelsCompleted),
      totalPlayTimeSeconds: Math.max(a.stats.totalPlayTimeSeconds, b.stats.totalPlayTimeSeconds),
      totalParadoxesResolved: Math.max(
        a.stats.totalParadoxesResolved,
        b.stats.totalParadoxesResolved
      ),
      totalDailyCompleted: Math.max(
        a.stats.totalDailyCompleted,
        b.stats.totalDailyCompleted,
        dailyCompletedDates.length
      ),
      dailyStreak: Math.max(a.stats.dailyStreak, b.stats.dailyStreak),
      lastDailyDate,
      totalTimelineEdits: Math.max(a.stats.totalTimelineEdits, b.stats.totalTimelineEdits),
      totalTimelineDeletes: Math.max(a.stats.totalTimelineDeletes, b.stats.totalTimelineDeletes),
      totalReplaysWatched: Math.max(a.stats.totalReplaysWatched, b.stats.totalReplaysWatched),
      totalCustomLevelsCreated: Math.max(
        a.stats.totalCustomLevelsCreated,
        b.stats.totalCustomLevelsCreated
      ),
      totalCustomLevelsPublished: Math.max(
        a.stats.totalCustomLevelsPublished,
        b.stats.totalCustomLevelsPublished
      ),
      totalCrateDrops: Math.max(a.stats.totalCrateDrops, b.stats.totalCrateDrops),
      bestInfiniteTier: Math.max(1, a.stats.bestInfiniteTier, b.stats.bestInfiniteTier),
      terminalsDiscovered,
      totalMirrorsRotated: Math.max(a.stats.totalMirrorsRotated ?? 0, b.stats.totalMirrorsRotated ?? 0),
      totalMemoryFragmentsDelivered: Math.max(
        a.stats.totalMemoryFragmentsDelivered ?? 0,
        b.stats.totalMemoryFragmentsDelivered ?? 0
      ),
      totalTemporalLocks: Math.max(a.stats.totalTemporalLocks ?? 0, b.stats.totalTemporalLocks ?? 0),
      totalReconstructions: Math.max(
        a.stats.totalReconstructions ?? 0,
        b.stats.totalReconstructions ?? 0
      ),
    },
    chamberAssistance: mergeChamberAssistance(a.chamberAssistance, b.chamberAssistance),
    assistanceStats: {
      hintsPurchased: Math.max(a.assistanceStats.hintsPurchased, b.assistanceStats.hintsPurchased),
      guidesPurchased: Math.max(
        a.assistanceStats.guidesPurchased,
        b.assistanceStats.guidesPurchased
      ),
      guidesWatched: Math.max(a.assistanceStats.guidesWatched, b.assistanceStats.guidesWatched),
      bypassesPurchased: Math.max(
        a.assistanceStats.bypassesPurchased,
        b.assistanceStats.bypassesPurchased
      ),
      chambersClearedAfterHint: Math.max(
        a.assistanceStats.chambersClearedAfterHint,
        b.assistanceStats.chambersClearedAfterHint
      ),
      chambersClearedAfterGuide: Math.max(
        a.assistanceStats.chambersClearedAfterGuide,
        b.assistanceStats.chambersClearedAfterGuide
      ),
      previouslyBypassedChambersCleared: Math.max(
        a.assistanceStats.previouslyBypassedChambersCleared,
        b.assistanceStats.previouslyBypassedChambersCleared
      ),
      assistedFreeChaptersCleared: Array.from(
        new Set([
          ...a.assistanceStats.assistedFreeChaptersCleared,
          ...b.assistanceStats.assistedFreeChaptersCleared,
        ])
      ).sort(),
    },
    updatedAt: Math.max(a.updatedAt, b.updatedAt, Date.now()),
  };
}

/**
 * Monotonic, permanent union of per-chamber assistance entitlements.
 * Purchases are never revoked by a stale client, and totals paid only grow.
 */
export function mergeChamberAssistance(
  a: Record<string, ChamberAssistanceRecord>,
  b: Record<string, ChamberAssistanceRecord>
): Record<string, ChamberAssistanceRecord> {
  const out: Record<string, ChamberAssistanceRecord> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const ra = a[key];
    const rb = b[key];
    if (!ra) {
      out[key] = rb;
      continue;
    }
    if (!rb) {
      out[key] = ra;
      continue;
    }
    out[key] = {
      hintOwned: ra.hintOwned || rb.hintOwned,
      guideOwned: ra.guideOwned || rb.guideOwned,
      guideWatched: ra.guideWatched || rb.guideWatched,
      hintPaid: Math.max(ra.hintPaid, rb.hintPaid),
      guidePaid: Math.max(ra.guidePaid, rb.guidePaid),
      guideStepReached: Math.max(ra.guideStepReached, rb.guideStepReached),
      updatedAt: Math.max(ra.updatedAt, rb.updatedAt),
    };
  }
  return out;
}


/**
 * TEMPORAL ASSISTANCE — authoritative server catalog.
 *
 * Prices, the attempt threshold and the hint→guide upgrade credit are duplicated here
 * deliberately: the browser is never trusted with pricing. Parity with
 * `src/data/assistanceCatalog.ts` is enforced by tests/unit/temporalAssistance.test.ts.
 */
export const ASSISTANCE_PRICES: Readonly<Record<'hint' | 'guide' | 'bypass', number>> =
  Object.freeze({
    hint: 50,
    guide: 150,
    bypass: 350,
  });

export const ASSISTANCE_GUIDE_UPGRADE_FROM_HINT = 100;
export const ASSISTANCE_UNLOCK_ATTEMPTS = 5;

export type AssistanceProductId = 'hint' | 'guide' | 'bypass';

export function isAssistanceProductId(value: unknown): value is AssistanceProductId {
  return value === 'hint' || value === 'guide' || value === 'bypass';
}

/**
 * Server-authoritative price for an assistance product, including the 50 GC hint credit.
 * `hintOwned` must come from the server-side entitlement record, never from the request.
 */
export function getServerAssistancePrice(
  product: AssistanceProductId,
  hintOwned: boolean
): number {
  if (product === 'guide') {
    return hintOwned ? ASSISTANCE_GUIDE_UPGRADE_FROM_HINT : ASSISTANCE_PRICES.guide;
  }
  return ASSISTANCE_PRICES[product];
}
