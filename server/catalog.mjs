/**
 * Authoritative server-side catalog for AFTERIMAGE (GlitchWorks Temporal Division).
 * Mirrors src/data/cosmetics.ts and src/data/achievements.ts so the server never trusts
 * client-supplied prices or reward amounts. Parity is enforced by unit tests.
 */

export const DEFAULT_GAME_ID = 'afterimage';

export const COSMETIC_PRICES = Object.freeze({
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

export const COSMETIC_SLOT_BY_PREFIX = Object.freeze({
  skin_: 'skinId',
  pal_: 'afterimagePaletteId',
  trail_: 'trailId',
  reset_: 'resetEffectId',
  mat_: 'materializeId',
  badge_: 'badgeId',
  title_: 'titleId',
});

export const STARTER_COSMETICS = Object.freeze(
  Object.entries(COSMETIC_PRICES)
    .filter(([, price]) => price === 0)
    .map(([id]) => id)
);

export const ACHIEVEMENT_REWARDS = Object.freeze({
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

export function getCosmeticSlot(itemId) {
  for (const [prefix, slot] of Object.entries(COSMETIC_SLOT_BY_PREFIX)) {
    if (itemId.startsWith(prefix)) return slot;
  }
  return null;
}

export function createEmptyAfterimageSave(walletBalance = 0) {
  return {
    schemaVersion: 1,
    seenCinematic: false,
    glitchCoins: Math.max(0, Math.floor(walletBalance)),
    xp: 0,
    levelProgress: {},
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
    ownedCosmetics: [...STARTER_COSMETICS],
    equipped: {
      skinId: 'skin_original',
      afterimagePaletteId: 'pal_spectrum',
      trailId: 'trail_ribbon',
      resetEffectId: 'reset_cyan',
      materializeId: 'mat_scan',
      badgeId: 'badge_echo',
      titleId: 'title_subject',
    },
    unlockedAchievements: {},
    leaderboard: [],
    stats: {
      totalLoops: 0,
      totalAfterimagesCreated: 0,
      totalResets: 0,
      totalDiscards: 0,
      totalSwitchesFlipped: 0,
      totalItemsGrabbed: 0,
      totalStructuresBuilt: 0,
      totalLevelsCompleted: 0,
      totalDailyCompleted: 0,
      dailyStreak: 0,
      lastDailyDate: null,
      totalConflictsTriggered: 0,
      totalTimelineEdits: 0,
      totalCustomLevelsSaved: 0,
      totalReplaysWatched: 0,
      bestInfiniteTier: 1,
      bestInfiniteDeliveries: 0,
      terminalsDiscovered: [],
      paradoxCleared: [],
      totalMirrorsRotated: 0,
      totalMemoryFragmentsDelivered: 0,
      totalTemporalLocks: 0,
      totalReconstructions: 0,
    },
    dailyCompletedDates: [],
    lastPlayedLevelId: 'lvl_01_first_echo',
    updatedAt: Date.now(),
  };
}

function safeNonNegInt(val, cap = 10_000_000) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(cap, Math.floor(n));
}

function safePosNum(val, fallback = 999) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return n;
}

export function sanitizeRawSave(raw, walletBalance = 0) {
  const base = createEmptyAfterimageSave(walletBalance);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  const owned = new Set(STARTER_COSMETICS);
  if (Array.isArray(raw.ownedCosmetics)) {
    for (const id of raw.ownedCosmetics) {
      if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(COSMETIC_PRICES, id)) {
        owned.add(id);
      }
    }
  }

  const eq = raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {};
  const equipped = {
    skinId: owned.has(eq.skinId) ? eq.skinId : base.equipped.skinId,
    afterimagePaletteId: owned.has(eq.afterimagePaletteId)
      ? eq.afterimagePaletteId
      : base.equipped.afterimagePaletteId,
    trailId: owned.has(eq.trailId) ? eq.trailId : base.equipped.trailId,
    resetEffectId: owned.has(eq.resetEffectId) ? eq.resetEffectId : base.equipped.resetEffectId,
    materializeId: owned.has(eq.materializeId) ? eq.materializeId : base.equipped.materializeId,
    badgeId: owned.has(eq.badgeId) ? eq.badgeId : base.equipped.badgeId,
    titleId: owned.has(eq.titleId) ? eq.titleId : base.equipped.titleId,
  };

  const levelProgress = {};
  if (raw.levelProgress && typeof raw.levelProgress === 'object' && !Array.isArray(raw.levelProgress)) {
    for (const [levelId, rec] of Object.entries(raw.levelProgress)) {
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(levelId) || !rec || typeof rec !== 'object') continue;
      const stars = Math.min(3, Math.max(0, safeNonNegInt(rec.stars, 3)));
      const completed = Boolean(rec.completed);
      levelProgress[levelId] = {
        levelId,
        completed,
        stars,
        bestTimelines: Math.max(1, safeNonNegInt(rec.bestTimelines || 999, 999)),
        bestTimeSeconds: Math.round(Math.min(3600, safePosNum(rec.bestTimeSeconds, 999)) * 100) / 100,
        ...(Number.isFinite(Number(rec.bestSpeedrunMs)) && Number(rec.bestSpeedrunMs) > 0
          ? { bestSpeedrunMs: Math.round(Number(rec.bestSpeedrunMs)) }
          : {}),
        completions: safeNonNegInt(rec.completions, 100_000),
        noConflictClear: Boolean(rec.noConflictClear),
        terminalsRead: Array.isArray(rec.terminalsRead)
          ? Array.from(new Set(rec.terminalsRead.filter((t) => typeof t === 'string' && t.length <= 80))).slice(0, 50)
          : [],
        lastCompletedAt: safeNonNegInt(rec.lastCompletedAt, 9_999_999_999_999),
        attempts: safeNonNegInt(rec.attempts, 100_000),
        assistanceUnlocked: Boolean(rec.assistanceUnlocked),
        bypassed: Boolean(rec.bypassed),
        bypassedAt: safeNonNegInt(rec.bypassedAt, 9_999_999_999_999),
      };
    }
  }

  // Temporal Assistance: permanent per-chamber entitlements + monotonic counters
  const chamberAssistance = {};
  if (raw.chamberAssistance && typeof raw.chamberAssistance === 'object') {
    for (const [levelId, rec] of Object.entries(raw.chamberAssistance).slice(0, 300)) {
      if (!levelId || levelId.length > 80 || !rec || typeof rec !== 'object') continue;
      chamberAssistance[levelId] = {
        hintOwned: Boolean(rec.hintOwned),
        guideOwned: Boolean(rec.guideOwned),
        guideWatched: Boolean(rec.guideWatched),
        hintPaid: safeNonNegInt(rec.hintPaid, 10_000),
        guidePaid: safeNonNegInt(rec.guidePaid, 10_000),
        guideStepReached: safeNonNegInt(rec.guideStepReached, 999),
        updatedAt: safeNonNegInt(rec.updatedAt, 9_999_999_999_999),
      };
    }
  }
  const assistRaw =
    raw.assistanceStats && typeof raw.assistanceStats === 'object' ? raw.assistanceStats : {};
  const assistanceStats = {
    hintsPurchased: safeNonNegInt(assistRaw.hintsPurchased, 100_000),
    guidesPurchased: safeNonNegInt(assistRaw.guidesPurchased, 100_000),
    guidesWatched: safeNonNegInt(assistRaw.guidesWatched, 100_000),
    bypassesPurchased: safeNonNegInt(assistRaw.bypassesPurchased, 100_000),
    chambersClearedAfterHint: safeNonNegInt(assistRaw.chambersClearedAfterHint, 100_000),
    chambersClearedAfterGuide: safeNonNegInt(assistRaw.chambersClearedAfterGuide, 100_000),
    previouslyBypassedChambersCleared: safeNonNegInt(assistRaw.previouslyBypassedChambersCleared, 100_000),
    assistedFreeChaptersCleared: Array.isArray(assistRaw.assistedFreeChaptersCleared)
      ? Array.from(new Set(assistRaw.assistedFreeChaptersCleared.filter((c) => typeof c === 'string' && c.length <= 40))).slice(0, 40)
      : [],
  };

  const unlockedAchievements = {};
  if (raw.unlockedAchievements && typeof raw.unlockedAchievements === 'object') {
    for (const [id, ts] of Object.entries(raw.unlockedAchievements)) {
      if (!Object.prototype.hasOwnProperty.call(ACHIEVEMENT_REWARDS, id)) continue;
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        unlockedAchievements[id] = Math.floor(ts);
      }
    }
  }

  const leaderboard = Array.isArray(raw.leaderboard)
    ? raw.leaderboard
        .filter(
          (e) =>
            e &&
            typeof e === 'object' &&
            typeof e.id === 'string' &&
            typeof e.levelId === 'string' &&
            typeof e.timelinesUsed === 'number' &&
            Number.isFinite(e.timelinesUsed) &&
            typeof e.timeSeconds === 'number' &&
            Number.isFinite(e.timeSeconds)
        )
        .slice(0, 120)
        .map((e) => ({
          id: String(e.id).slice(0, 80),
          levelId: String(e.levelId).slice(0, 80),
          levelName: String(e.levelName || e.levelId).slice(0, 120),
          mode: VALID_GAME_MODES.has(e.mode) ? e.mode : 'campaign',
          timelinesUsed: Math.max(1, safeNonNegInt(e.timelinesUsed, 999)),
          timeSeconds: Math.round(Math.min(3600, Math.max(0.01, e.timeSeconds)) * 100) / 100,
          stars: Math.min(3, Math.max(1, safeNonNegInt(e.stars || 1, 3))),
          noConflicts: Boolean(e.noConflicts),
          ...(typeof e.score === 'number' && Number.isFinite(e.score)
            ? { score: safeNonNegInt(e.score) }
            : {}),
          ...(typeof e.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.dateKey)
            ? { dateKey: e.dateKey }
            : {}),
          recordedAt: safeNonNegInt(e.recordedAt || Date.now(), 9_999_999_999_999),
        }))
    : [];

  const rs = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const stats = {
    totalLoops: safeNonNegInt(rs.totalLoops),
    totalAfterimagesCreated: safeNonNegInt(rs.totalAfterimagesCreated),
    totalResets: safeNonNegInt(rs.totalResets),
    totalDiscards: safeNonNegInt(rs.totalDiscards),
    totalSwitchesFlipped: safeNonNegInt(rs.totalSwitchesFlipped),
    totalItemsGrabbed: safeNonNegInt(rs.totalItemsGrabbed),
    totalStructuresBuilt: safeNonNegInt(rs.totalStructuresBuilt),
    totalLevelsCompleted: safeNonNegInt(rs.totalLevelsCompleted),
    totalDailyCompleted: safeNonNegInt(rs.totalDailyCompleted),
    dailyStreak: safeNonNegInt(rs.dailyStreak, 10_000),
    lastDailyDate:
      typeof rs.lastDailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rs.lastDailyDate)
        ? rs.lastDailyDate
        : null,
    totalConflictsTriggered: safeNonNegInt(rs.totalConflictsTriggered),
    totalTimelineEdits: safeNonNegInt(rs.totalTimelineEdits),
    totalCustomLevelsSaved: safeNonNegInt(rs.totalCustomLevelsSaved),
    totalReplaysWatched: safeNonNegInt(rs.totalReplaysWatched),
    bestInfiniteTier: Math.max(1, safeNonNegInt(rs.bestInfiniteTier, REWARD_CONSTANTS.MAX_INFINITE_TIER)),
    bestInfiniteDeliveries: safeNonNegInt(rs.bestInfiniteDeliveries),
    terminalsDiscovered: Array.isArray(rs.terminalsDiscovered)
      ? Array.from(
          new Set(rs.terminalsDiscovered.filter((s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)))
        ).slice(0, 200)
      : [],
    paradoxCleared: Array.isArray(rs.paradoxCleared)
      ? Array.from(
          new Set(rs.paradoxCleared.filter((s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(s)))
        ).slice(0, 100)
      : [],
    totalMirrorsRotated: safeNonNegInt(rs.totalMirrorsRotated),
    totalMemoryFragmentsDelivered: safeNonNegInt(rs.totalMemoryFragmentsDelivered),
    totalTemporalLocks: safeNonNegInt(rs.totalTemporalLocks),
    totalReconstructions: safeNonNegInt(rs.totalReconstructions),
  };

  const dailyCompletedDates = Array.isArray(raw.dailyCompletedDates)
    ? Array.from(
        new Set(raw.dailyCompletedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
      )
        .sort()
        .slice(-3650)
    : [];

  return {
    schemaVersion: 1,
    seenCinematic: Boolean(raw.seenCinematic),
    glitchCoins: Math.max(0, Math.floor(walletBalance)),
    xp: safeNonNegInt(raw.xp, 50_000_000),
    levelProgress,
    ownedCosmetics: Array.from(owned),
    equipped,
    unlockedAchievements,
    leaderboard,
    stats,
    chamberAssistance,
    assistanceStats,
    dailyCompletedDates,
    lastPlayedLevelId:
      typeof raw.lastPlayedLevelId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(raw.lastPlayedLevelId)
        ? raw.lastPlayedLevelId
        : base.lastPlayedLevelId,
    updatedAt: safeNonNegInt(raw.updatedAt || Date.now(), 9_999_999_999_999),
  };
}

/**
 * Monotonic cross-device save merge. Guarantees older saves never erase newer progress.
 * Always pins glitchCoins to the authoritative server wallet balance.
 */
export function mergeAfterimageSaves(cloudRaw, incomingRaw, authoritativeWalletBalance) {
  const a = sanitizeRawSave(cloudRaw, authoritativeWalletBalance);
  const b = sanitizeRawSave(incomingRaw, authoritativeWalletBalance);
  const incomingIsNewer = b.updatedAt >= a.updatedAt;

  // Monotonic union of permanent Temporal Assistance entitlements (purchases never vanish).
  const chamberAssistance = {};
  for (const key of new Set([
    ...Object.keys(a.chamberAssistance ?? {}),
    ...Object.keys(b.chamberAssistance ?? {}),
  ])) {
    const ra = (a.chamberAssistance ?? {})[key];
    const rb = (b.chamberAssistance ?? {})[key];
    if (!ra) {
      chamberAssistance[key] = rb;
      continue;
    }
    if (!rb) {
      chamberAssistance[key] = ra;
      continue;
    }
    chamberAssistance[key] = {
      hintOwned: ra.hintOwned || rb.hintOwned,
      guideOwned: ra.guideOwned || rb.guideOwned,
      guideWatched: ra.guideWatched || rb.guideWatched,
      hintPaid: Math.max(ra.hintPaid ?? 0, rb.hintPaid ?? 0),
      guidePaid: Math.max(ra.guidePaid ?? 0, rb.guidePaid ?? 0),
      guideStepReached: Math.max(ra.guideStepReached ?? 0, rb.guideStepReached ?? 0),
      updatedAt: Math.max(ra.updatedAt ?? 0, rb.updatedAt ?? 0),
    };
  }
  const sa = a.assistanceStats ?? {};
  const sb = b.assistanceStats ?? {};
  const assistanceStats = {
    hintsPurchased: Math.max(sa.hintsPurchased ?? 0, sb.hintsPurchased ?? 0),
    guidesPurchased: Math.max(sa.guidesPurchased ?? 0, sb.guidesPurchased ?? 0),
    guidesWatched: Math.max(sa.guidesWatched ?? 0, sb.guidesWatched ?? 0),
    bypassesPurchased: Math.max(sa.bypassesPurchased ?? 0, sb.bypassesPurchased ?? 0),
    chambersClearedAfterHint: Math.max(
      sa.chambersClearedAfterHint ?? 0,
      sb.chambersClearedAfterHint ?? 0
    ),
    chambersClearedAfterGuide: Math.max(
      sa.chambersClearedAfterGuide ?? 0,
      sb.chambersClearedAfterGuide ?? 0
    ),
    previouslyBypassedChambersCleared: Math.max(
      sa.previouslyBypassedChambersCleared ?? 0,
      sb.previouslyBypassedChambersCleared ?? 0
    ),
    assistedFreeChaptersCleared: Array.from(
      new Set([
        ...(sa.assistedFreeChaptersCleared ?? []),
        ...(sb.assistedFreeChaptersCleared ?? []),
      ])
    ).sort(),
  };

  // Monotonic levelProgress union
  const levelProgress = { ...a.levelProgress };
  for (const [id, br] of Object.entries(b.levelProgress)) {
    const ar = levelProgress[id];
    if (!ar) {
      levelProgress[id] = br;
    } else {
      const mergedSpeedrun =
        ar.bestSpeedrunMs && br.bestSpeedrunMs
          ? Math.min(ar.bestSpeedrunMs, br.bestSpeedrunMs)
          : ar.bestSpeedrunMs ?? br.bestSpeedrunMs;
      levelProgress[id] = {
        levelId: id,
        completed: ar.completed || br.completed,
        stars: Math.max(ar.stars, br.stars),
        bestTimelines: Math.min(ar.bestTimelines, br.bestTimelines),
        bestTimeSeconds: Math.min(ar.bestTimeSeconds, br.bestTimeSeconds),
        ...(mergedSpeedrun ? { bestSpeedrunMs: mergedSpeedrun } : {}),
        completions: Math.max(ar.completions, br.completions),
        noConflictClear: ar.noConflictClear || br.noConflictClear,
        terminalsRead: Array.from(new Set([...ar.terminalsRead, ...br.terminalsRead])),
        lastCompletedAt: Math.max(ar.lastCompletedAt, br.lastCompletedAt),
        attempts: Math.max(ar.attempts ?? 0, br.attempts ?? 0),
        assistanceUnlocked: Boolean(ar.assistanceUnlocked || br.assistanceUnlocked),
        bypassed: Boolean(ar.bypassed || br.bypassed),
        bypassedAt: Math.max(ar.bypassedAt ?? 0, br.bypassedAt ?? 0),
      };
    }
  }

  // Union of owned cosmetics (server owns authoritative purchases; sync cannot add unpaid non-starter cosmetics unless allowed)
  const ownedSet = new Set([...a.ownedCosmetics, ...STARTER_COSMETICS]);
  const ownedCosmetics = Array.from(ownedSet);

  // Equipped picks the newer device's valid selections
  const prefEq = incomingIsNewer ? b.equipped : a.equipped;
  const fallbackEq = incomingIsNewer ? a.equipped : b.equipped;
  const pickOwned = (slot, def) =>
    ownedSet.has(prefEq[slot]) ? prefEq[slot] : ownedSet.has(fallbackEq[slot]) ? fallbackEq[slot] : def;

  const equipped = {
    skinId: pickOwned('skinId', 'skin_original'),
    afterimagePaletteId: pickOwned('afterimagePaletteId', 'pal_spectrum'),
    trailId: pickOwned('trailId', 'trail_ribbon'),
    resetEffectId: pickOwned('resetEffectId', 'reset_cyan'),
    materializeId: pickOwned('materializeId', 'mat_scan'),
    badgeId: pickOwned('badgeId', 'badge_echo'),
    titleId: pickOwned('titleId', 'title_subject'),
  };

  // Achievements union (keep earliest unlock timestamp)
  const unlockedAchievements = { ...a.unlockedAchievements };
  for (const [id, ts] of Object.entries(b.unlockedAchievements)) {
    unlockedAchievements[id] = unlockedAchievements[id]
      ? Math.min(unlockedAchievements[id], ts)
      : ts;
  }

  // Deduplicated local leaderboard union
  const lbById = new Map();
  for (const entry of [...a.leaderboard, ...b.leaderboard]) {
    if (!lbById.has(entry.id)) lbById.set(entry.id, entry);
  }
  const leaderboard = Array.from(lbById.values())
    .sort((x, y) => y.recordedAt - x.recordedAt)
    .slice(0, 120);

  // Daily dates union
  const dailyCompletedDates = Array.from(
    new Set([...a.dailyCompletedDates, ...b.dailyCompletedDates])
  ).sort();

  const lastDailyDate =
    a.stats.lastDailyDate && b.stats.lastDailyDate
      ? a.stats.lastDailyDate >= b.stats.lastDailyDate
        ? a.stats.lastDailyDate
        : b.stats.lastDailyDate
      : a.stats.lastDailyDate ?? b.stats.lastDailyDate;

  const stats = {
    totalLoops: Math.max(a.stats.totalLoops, b.stats.totalLoops),
    totalAfterimagesCreated: Math.max(a.stats.totalAfterimagesCreated, b.stats.totalAfterimagesCreated),
    totalResets: Math.max(a.stats.totalResets, b.stats.totalResets),
    totalDiscards: Math.max(a.stats.totalDiscards, b.stats.totalDiscards),
    totalSwitchesFlipped: Math.max(a.stats.totalSwitchesFlipped, b.stats.totalSwitchesFlipped),
    totalItemsGrabbed: Math.max(a.stats.totalItemsGrabbed, b.stats.totalItemsGrabbed),
    totalStructuresBuilt: Math.max(a.stats.totalStructuresBuilt, b.stats.totalStructuresBuilt),
    totalLevelsCompleted: Math.max(a.stats.totalLevelsCompleted, b.stats.totalLevelsCompleted),
    totalDailyCompleted: Math.max(
      a.stats.totalDailyCompleted,
      b.stats.totalDailyCompleted,
      dailyCompletedDates.length
    ),
    dailyStreak: Math.max(a.stats.dailyStreak, b.stats.dailyStreak),
    lastDailyDate,
    totalConflictsTriggered: Math.max(a.stats.totalConflictsTriggered, b.stats.totalConflictsTriggered),
    totalTimelineEdits: Math.max(a.stats.totalTimelineEdits, b.stats.totalTimelineEdits),
    totalCustomLevelsSaved: Math.max(a.stats.totalCustomLevelsSaved, b.stats.totalCustomLevelsSaved),
    totalReplaysWatched: Math.max(a.stats.totalReplaysWatched, b.stats.totalReplaysWatched),
    bestInfiniteTier: Math.max(a.stats.bestInfiniteTier, b.stats.bestInfiniteTier),
    bestInfiniteDeliveries: Math.max(a.stats.bestInfiniteDeliveries, b.stats.bestInfiniteDeliveries),
    terminalsDiscovered: Array.from(
      new Set([...a.stats.terminalsDiscovered, ...b.stats.terminalsDiscovered])
    ),
    paradoxCleared: Array.from(new Set([...a.stats.paradoxCleared, ...b.stats.paradoxCleared])),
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
  };

  return {
    schemaVersion: 1,
    seenCinematic: a.seenCinematic || b.seenCinematic,
    glitchCoins: Math.max(0, Math.floor(authoritativeWalletBalance)),
    xp: Math.max(a.xp, b.xp),
    levelProgress,
    ownedCosmetics,
    equipped,
    unlockedAchievements,
    leaderboard,
    stats,
    chamberAssistance,
    assistanceStats,
    dailyCompletedDates,
    lastPlayedLevelId: incomingIsNewer ? b.lastPlayedLevelId : a.lastPlayedLevelId,
    updatedAt: Math.max(a.updatedAt, b.updatedAt, Date.now()),
  };
}


/**
 * TEMPORAL ASSISTANCE — authoritative server catalog (Node API mirror).
 * Prices are duplicated server-side on purpose; the browser never dictates them.
 * Parity with src/data/assistanceCatalog.ts is enforced by tests.
 */
export const ASSISTANCE_PRICES = Object.freeze({
  hint: 50,
  guide: 150,
  bypass: 350,
});

export const ASSISTANCE_GUIDE_UPGRADE_FROM_HINT = 100;
export const ASSISTANCE_UNLOCK_ATTEMPTS = 5;

export function isAssistanceProductId(value) {
  return value === 'hint' || value === 'guide' || value === 'bypass';
}

export function getServerAssistancePrice(product, hintOwned) {
  if (product === 'guide') {
    return hintOwned ? ASSISTANCE_GUIDE_UPGRADE_FROM_HINT : ASSISTANCE_PRICES.guide;
  }
  return ASSISTANCE_PRICES[product];
}
