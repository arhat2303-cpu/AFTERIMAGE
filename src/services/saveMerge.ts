import { ACHIEVEMENTS } from '@/data/achievements';
import { COSMETIC_ITEMS } from '@/data/cosmetics';
import type { LevelProgressRecord, LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import { createDefaultSaveData, sanitizeSaveData } from '@/storage/saveSystem';
import type { GuestMigrationPreview } from './glitchworksTypes';

const STARTER_IDS = COSMETIC_ITEMS.filter((c) => c.price === 0).map((c) => c.id);
const COSMETIC_PRICE_MAP = new Map(COSMETIC_ITEMS.map((c) => [c.id, c.price]));
const ACHIEVEMENT_COIN_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a.coins]));

/**
 * Pure monotonic cross-device save merge.
 * Guarantees an older device save can NEVER erase newer chambers, stars, achievements,
 * cosmetics, daily completions, XP, personal bests, or stats.
 *
 * When `authoritativeWalletBalance` is provided, `glitchCoins` is always pinned to
 * the server-controlled GlitchCoin wallet balance.
 */
export function mergeSaveData(
  cloudRaw: SaveData | null | undefined,
  localRaw: SaveData | null | undefined,
  options: {
    authoritativeWalletBalance?: number;
    allowIncomingCosmetics?: boolean;
  } = {}
): SaveData {
  const a = sanitizeSaveData(cloudRaw ?? createDefaultSaveData());
  const b = sanitizeSaveData(localRaw ?? createDefaultSaveData());
  const localIsNewer = b.updatedAt >= a.updatedAt;

  // Monotonic levelProgress merge
  const levelProgress: Record<string, LevelProgressRecord> = { ...a.levelProgress };
  for (const [id, br] of Object.entries(b.levelProgress)) {
    const ar = levelProgress[id];
    if (!ar) {
      levelProgress[id] = { ...br, terminalsRead: [...(br.terminalsRead ?? [])] };
    } else {
      const mergedSpeedrun =
        ar.bestSpeedrunMs && br.bestSpeedrunMs
          ? Math.min(ar.bestSpeedrunMs, br.bestSpeedrunMs)
          : ar.bestSpeedrunMs ?? br.bestSpeedrunMs;
      levelProgress[id] = {
        levelId: id,
        completed: ar.completed || br.completed,
        stars: Math.max(ar.stars || 0, br.stars || 0),
        bestTimelines: Math.min(ar.bestTimelines || 999, br.bestTimelines || 999),
        bestTimeSeconds: Math.min(ar.bestTimeSeconds || 999, br.bestTimeSeconds || 999),
        ...(mergedSpeedrun ? { bestSpeedrunMs: mergedSpeedrun } : {}),
        completions: Math.max(ar.completions || 0, br.completions || 0),
        noConflictClear: Boolean(ar.noConflictClear || br.noConflictClear),
        terminalsRead: Array.from(new Set([...(ar.terminalsRead ?? []), ...(br.terminalsRead ?? [])])),
        lastCompletedAt: Math.max(ar.lastCompletedAt || 0, br.lastCompletedAt || 0),
        // Temporal Assistance: attempts are monotonic, entitlements/bypasses are permanent.
        attempts: Math.max(ar.attempts ?? 0, br.attempts ?? 0),
        assistanceUnlocked: Boolean(ar.assistanceUnlocked || br.assistanceUnlocked),
        ...(ar.bypassed || br.bypassed
          ? {
              bypassed: true,
              bypassedAt: Math.max(ar.bypassedAt ?? 0, br.bypassedAt ?? 0),
            }
          : {}),
      };
    }
  }

  // Owned cosmetics (cloud is authoritative during regular sync; union allowed during migration preview)
  const ownedSet = new Set<string>([...STARTER_IDS, ...a.ownedCosmetics]);
  if (options.allowIncomingCosmetics) {
    for (const id of b.ownedCosmetics) {
      if (COSMETIC_PRICE_MAP.has(id)) ownedSet.add(id);
    }
  }

  const prefEq = localIsNewer ? b.equipped : a.equipped;
  const fallEq = localIsNewer ? a.equipped : b.equipped;
  const pick = (slot: keyof SaveData['equipped'], def: string) =>
    ownedSet.has(prefEq[slot]) ? prefEq[slot] : ownedSet.has(fallEq[slot]) ? fallEq[slot] : def;

  const equipped: SaveData['equipped'] = {
    skinId: pick('skinId', 'skin_original'),
    afterimagePaletteId: pick('afterimagePaletteId', 'pal_spectrum'),
    trailId: pick('trailId', 'trail_ribbon'),
    resetEffectId: pick('resetEffectId', 'reset_cyan'),
    materializeId: pick('materializeId', 'mat_scan'),
    badgeId: pick('badgeId', 'badge_echo'),
    titleId: pick('titleId', 'title_subject'),
  };

  // Achievements union keeping earliest unlock timestamp
  const unlockedAchievements: Record<string, number> = { ...a.unlockedAchievements };
  for (const [id, ts] of Object.entries(b.unlockedAchievements)) {
    unlockedAchievements[id] = unlockedAchievements[id]
      ? Math.min(unlockedAchievements[id], ts)
      : ts;
  }

  // Deduplicated local leaderboard union
  const lbById = new Map<string, LocalLeaderboardEntry>();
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

  const stats: SaveData['stats'] = {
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

  // Temporal Assistance: permanent purchases survive stale-device overwrites.
  const chamberAssistance: SaveData['chamberAssistance'] = {};
  const assistKeys = new Set([
    ...Object.keys(a.chamberAssistance ?? {}),
    ...Object.keys(b.chamberAssistance ?? {}),
  ]);
  for (const key of assistKeys) {
    const ra = a.chamberAssistance?.[key];
    const rb = b.chamberAssistance?.[key];
    if (!ra) {
      if (rb) chamberAssistance[key] = rb;
      continue;
    }
    if (!rb) {
      chamberAssistance[key] = ra;
      continue;
    }
    chamberAssistance[key] = {
      hintOwned: Boolean(ra.hintOwned || rb.hintOwned),
      guideOwned: Boolean(ra.guideOwned || rb.guideOwned),
      ...(ra.hintPurchasedAt || rb.hintPurchasedAt
        ? { hintPurchasedAt: Math.max(ra.hintPurchasedAt ?? 0, rb.hintPurchasedAt ?? 0) }
        : {}),
      ...(ra.guidePurchasedAt || rb.guidePurchasedAt
        ? { guidePurchasedAt: Math.max(ra.guidePurchasedAt ?? 0, rb.guidePurchasedAt ?? 0) }
        : {}),
      ...(ra.guideWatched || rb.guideWatched ? { guideWatched: true } : {}),
      ...(ra.guideWatchedAt || rb.guideWatchedAt
        ? { guideWatchedAt: Math.max(ra.guideWatchedAt ?? 0, rb.guideWatchedAt ?? 0) }
        : {}),
      guideStepReached: Math.max(ra.guideStepReached ?? 0, rb.guideStepReached ?? 0),
      ...(ra.hintPaid || rb.hintPaid ? { hintPaid: Math.max(ra.hintPaid ?? 0, rb.hintPaid ?? 0) } : {}),
      ...(ra.guidePaid || rb.guidePaid
        ? { guidePaid: Math.max(ra.guidePaid ?? 0, rb.guidePaid ?? 0) }
        : {}),
      ...(ra.hintUsedWhileCompleting || rb.hintUsedWhileCompleting
        ? { hintUsedWhileCompleting: true }
        : {}),
      ...(ra.clearedAfterGuide || rb.clearedAfterGuide ? { clearedAfterGuide: true } : {}),
      ...(ra.reClearedAfterBypass || rb.reClearedAfterBypass ? { reClearedAfterBypass: true } : {}),
    };
  }
  const sa = a.assistanceStats;
  const sb = b.assistanceStats;
  const assistanceStats: SaveData['assistanceStats'] = {
    hintsPurchased: Math.max(sa?.hintsPurchased ?? 0, sb?.hintsPurchased ?? 0),
    guidesPurchased: Math.max(sa?.guidesPurchased ?? 0, sb?.guidesPurchased ?? 0),
    guidesWatched: Math.max(sa?.guidesWatched ?? 0, sb?.guidesWatched ?? 0),
    bypassesPurchased: Math.max(sa?.bypassesPurchased ?? 0, sb?.bypassesPurchased ?? 0),
    chambersClearedAfterHint: Math.max(
      sa?.chambersClearedAfterHint ?? 0,
      sb?.chambersClearedAfterHint ?? 0
    ),
    chambersClearedAfterGuide: Math.max(
      sa?.chambersClearedAfterGuide ?? 0,
      sb?.chambersClearedAfterGuide ?? 0
    ),
    previouslyBypassedChambersCleared: Math.max(
      sa?.previouslyBypassedChambersCleared ?? 0,
      sb?.previouslyBypassedChambersCleared ?? 0
    ),
    assistedFreeChaptersCleared: Array.from(
      new Set([...(sa?.assistedFreeChaptersCleared ?? []), ...(sb?.assistedFreeChaptersCleared ?? [])])
    ).sort(),
    ...((sa?.lastAttemptChamberId ?? sb?.lastAttemptChamberId)
      ? { lastAttemptChamberId: sb?.lastAttemptChamberId ?? sa?.lastAttemptChamberId }
      : {}),
    totalAttemptsRecorded: Math.max(sa?.totalAttemptsRecorded ?? 0, sb?.totalAttemptsRecorded ?? 0),
  };

  const walletBalance =
    options.authoritativeWalletBalance !== undefined
      ? Math.max(0, Math.floor(options.authoritativeWalletBalance))
      : Math.max(a.glitchCoins, b.glitchCoins);

  return {
    schemaVersion: a.schemaVersion,
    seenCinematic: a.seenCinematic || b.seenCinematic,
    glitchCoins: walletBalance,
    xp: Math.max(a.xp, b.xp),
    levelProgress,
    ownedCosmetics: Array.from(ownedSet),
    equipped,
    unlockedAchievements,
    leaderboard,
    stats,
    dailyCompletedDates,
    lastPlayedLevelId: localIsNewer ? b.lastPlayedLevelId : a.lastPlayedLevelId,
    chamberAssistance,
    assistanceStats,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

/**
 * Computes a deterministic fingerprint for a specific guest save snapshot so transferring
 * the exact same local progress twice is immediately recognized as already migrated.
 */
export function buildStableMigrationKey(guestSave: SaveData): string {
  const levels = Object.values(guestSave.levelProgress)
    .filter((r) => r.completed)
    .map((r) => `${r.levelId}:${r.stars}:${r.completions}:${r.bestTimelines}:${r.bestTimeSeconds}`)
    .sort()
    .join('|');
  const achs = Object.keys(guestSave.unlockedAchievements).sort().join(',');
  const cos = [...guestSave.ownedCosmetics].sort().join(',');
  const dailies = [...guestSave.dailyCompletedDates].sort().join(',');
  const terms = [...guestSave.stats.terminalsDiscovered].sort().join(',');
  const raw = `v1|${guestSave.glitchCoins}|${guestSave.xp}|${guestSave.stats.bestInfiniteTier}|${levels}|${achs}|${cos}|${dailies}|${terms}`;

  // Fast deterministic 64-bit FNV-1a pair (works synchronously in all browsers & jsdom)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `gm_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function hasMeaningfulGuestProgress(save: SaveData): boolean {
  const hasLevels = Object.values(save.levelProgress).some((r) => r.completed);
  const hasAchs = Object.keys(save.unlockedAchievements).length > 0;
  const hasPaidCosmetics = save.ownedCosmetics.some((id) => (COSMETIC_PRICE_MAP.get(id) ?? 0) > 0);
  const hasDailies = save.dailyCompletedDates.length > 0;
  const hasTerms = save.stats.terminalsDiscovered.length > 0;
  const hasInf = save.stats.bestInfiniteTier > 1;
  return hasLevels || hasAchs || hasPaidCosmetics || hasDailies || hasTerms || hasInf || save.xp > 0;
}

/**
 * Generates an honest preview of what will transfer from a local guest save into a cloud account
 * (mirroring server eligibility rules so duplicate rewards are clearly excluded).
 */
export function computeGuestMigrationPreview(
  guestRaw: SaveData,
  cloudRaw: SaveData
): GuestMigrationPreview {
  const guest = sanitizeSaveData(guestRaw);
  const cloud = sanitizeSaveData(cloudRaw);

  let newChambers = 0;
  let totalGuestChambers = 0;
  let newStars = 0;
  let alreadyCoveredItems = 0;
  let maxCoins = 0;

  for (const [id, gRec] of Object.entries(guest.levelProgress)) {
    if (!gRec.completed) continue;
    totalGuestChambers += 1;
    const cRec = cloud.levelProgress[id];
    if (!cRec?.completed) {
      newChambers += 1;
      newStars += gRec.stars;
      maxCoins += 75 + Math.min(3, gRec.stars) * 25 + (gRec.noConflictClear ? 15 : 0);
      maxCoins += Math.min(20, Math.max(0, (gRec.completions || 1) - 1)) * 40;
    } else {
      alreadyCoveredItems += 1;
      const extra = Math.max(0, gRec.stars - cRec.stars);
      newStars += extra;
      maxCoins += extra * 25;
      if (gRec.noConflictClear && !cRec.noConflictClear) maxCoins += 15;
    }
  }

  let newAchievements = 0;
  for (const id of Object.keys(guest.unlockedAchievements)) {
    const reward = ACHIEVEMENT_COIN_MAP.get(id);
    if (reward === undefined) continue;
    if (!cloud.unlockedAchievements[id]) {
      newAchievements += 1;
      maxCoins += reward;
    } else {
      alreadyCoveredItems += 1;
    }
  }

  const cloudTerms = new Set(cloud.stats.terminalsDiscovered);
  for (const t of guest.stats.terminalsDiscovered) {
    if (!cloudTerms.has(t)) maxCoins += 25;
  }

  maxCoins += Math.max(0, Math.min(50, guest.stats.bestInfiniteTier) - cloud.stats.bestInfiniteTier) * 50;

  const cloudOwned = new Set(cloud.ownedCosmetics);
  let newCosmetics = 0;
  let spentOnNew = 0;
  for (const id of guest.ownedCosmetics) {
    const price = COSMETIC_PRICE_MAP.get(id) ?? 0;
    if (price === 0) continue;
    if (!cloudOwned.has(id)) {
      if (spentOnNew + price <= maxCoins) {
        newCosmetics += 1;
        spentOnNew += price;
      }
    } else {
      alreadyCoveredItems += 1;
    }
  }

  const cloudDailies = new Set(cloud.dailyCompletedDates);
  const newDailyDates = guest.dailyCompletedDates.filter((d) => !cloudDailies.has(d)).length;

  const estimatedEligibleCoins = Math.min(guest.glitchCoins, Math.max(0, maxCoins - spentOnNew));
  const hasBetterBest = Object.entries(guest.levelProgress).some(([id, gRec]) => {
    const cRec = cloud.levelProgress[id];
    if (!gRec.completed || !cRec?.completed) return false;
    return gRec.bestTimelines < cRec.bestTimelines || gRec.bestTimeSeconds < cRec.bestTimeSeconds;
  });

  const hasEligibleProgress =
    newChambers > 0 ||
    newStars > 0 ||
    newAchievements > 0 ||
    newCosmetics > 0 ||
    newDailyDates > 0 ||
    estimatedEligibleCoins > 0 ||
    hasBetterBest ||
    guest.xp > cloud.xp;

  return {
    hasEligibleProgress,
    migrationKey: buildStableMigrationKey(guest),
    newChambers,
    totalGuestChambers,
    newStars,
    newAchievements,
    newCosmetics,
    newDailyDates,
    guestDeclaredCoins: guest.glitchCoins,
    estimatedEligibleCoins,
    alreadyCoveredItems,
  };
}
