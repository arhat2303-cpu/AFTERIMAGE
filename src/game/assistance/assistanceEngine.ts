import {
  ASSISTANCE_CATALOG,
  getAssistancePrice,
  type AssistanceProductId,
} from '@/data/assistanceCatalog';
import {
  CHAPTER_DEFINITIONS,
  getChapterForLevel,
  getLevelsForChapter,
  type ChapterDefinition,
} from '@/data/campaignRegistry';
import type {
  AssistanceStats,
  ChamberAssistanceState,
  LevelDefinition,
  LevelProgressRecord,
  SaveData,
} from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';

/**
 * AFTERIMAGE — TEMPORAL ASSISTANCE ENGINE (pure, deterministic, side-effect free)
 *
 * Every mutation returns a brand-new SaveData object so it can be applied atomically
 * by the client store, the Netlify Functions wallet service, or the local Node API —
 * using the exact same rules. No wall-clock, randomness, or network access here.
 */

export type ChamberState = 'locked' | 'unlocked' | 'completed' | 'bypassed';

export interface AttemptOutcome {
  /** True when this attempt counts toward the 5-attempt assistance unlock. */
  counted: boolean;
  /** Reason the attempt was rejected (for UI messaging / tests). */
  reason: 'NOT_CAMPAIGN' | 'ALREADY_CLEARED' | 'ALREADY_UNLOCKED' | 'NOT_GENUINE' | 'TRIVIAL_RESTART' | null;
  /** Post-update attempt count for this chamber. */
  attempts: number;
  /** Post-update assistance unlock state. */
  assistanceUnlocked: boolean;
  /** True only on the transition that unlocks Temporal Assistance. */
  justUnlocked: boolean;
  nextSave: SaveData;
}

export type PurchaseFailureCode =
  | 'INVALID_PRODUCT'
  | 'INVALID_CHAMBER'
  | 'NOT_ELIGIBLE'
  | 'ALREADY_OWNED'
  | 'INSUFFICIENT_FUNDS'
  | 'UNSUPPORTED_CHAMBER';

export interface PurchaseOutcome {
  ok: boolean;
  code?: PurchaseFailureCode;
  /** Additional amount actually charged (0 for no-op / free upgrades). */
  charged: number;
  /** Authoritative total entitlement price accounted for by this chamber. */
  totalPrice: number;
  balanceBefore: number;
  balanceAfter: number;
  alreadyOwned: boolean;
  duplicate: boolean;
  purchased: AssistanceProductId | null;
  nextSave: SaveData;
  /** Human readable reason for UI toasts. */
  message?: string;
}

export interface AssistanceEligibility {
  /** Locked until five genuine unsuccessful attempts. */
  unlocked: boolean;
  attempts: number;
  attemptsRemaining: number;
  /** Hint / Guide / Bypass are only sold for chambers with a validated solution entry. */
  supported: boolean;
  hintOwned: boolean;
  guideOwned: boolean;
  bypassed: boolean;
  completed: boolean;
  /** Additional GC currently required for each product (0 when already owned). */
  prices: Record<AssistanceProductId, number>;
}

export interface CampaignAssistanceSummary {
  totalChambers: number;
  completed: number;
  bypassed: number;
  /** Completed + bypassed — the number of chambers available to progress past. */
  available: number;
  /** Completed ÷ total, independent from bypassed chambers. */
  completedPercent: number;
  /** (Completed + bypassed) ÷ total. */
  availablePercent: number;
}

/** Validated-solution support registry (populated by the Echo Guide registry). */
export type GuideSupportLookup = (levelId: string) => boolean;

let guideSupportLookup: GuideSupportLookup = () => false;

/**
 * Registers which chambers ship a validated Echo Guide demonstration.
 * Called once by the solution registry; kept injectable so the server can mirror the
 * exact same validation set without importing Three.js or any renderer code.
 */
export function setGuideSupportLookup(lookup: GuideSupportLookup): void {
  guideSupportLookup = lookup;
}

export function isChamberGuideSupported(levelId: string): boolean {
  return guideSupportLookup(levelId);
}

const ATTEMPT_FIELDS = new Set<keyof LevelProgressRecord>([
  'levelId',
  'completed',
  'stars',
  'bestTimelines',
  'bestTimeSeconds',
  'completions',
  'noConflictClear',
  'terminalsRead',
  'lastCompletedAt',
]);

/** Normalizes an attempt counter to a safe non-negative integer. */
export function sanitizeAttemptCount(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(100_000, Math.floor(n));
}

export function sanitizeAssistanceStats(raw: unknown): AssistanceStats {
  const base: AssistanceStats = {
    hintsPurchased: 0,
    guidesPurchased: 0,
    guidesWatched: 0,
    bypassesPurchased: 0,
    chambersClearedAfterHint: 0,
    chambersClearedAfterGuide: 0,
    previouslyBypassedChambersCleared: 0,
    assistedFreeChaptersCleared: [],
    totalAttemptsRecorded: 0,
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const o = raw as Record<string, unknown>;
  const int = (v: unknown) => {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) && n > 0 ? Math.min(100_000, Math.floor(n)) : 0;
  };
  return {
    hintsPurchased: int(o.hintsPurchased),
    guidesPurchased: int(o.guidesPurchased),
    guidesWatched: int(o.guidesWatched),
    bypassesPurchased: int(o.bypassesPurchased),
    chambersClearedAfterHint: int(o.chambersClearedAfterHint),
    chambersClearedAfterGuide: int(o.chambersClearedAfterGuide),
    previouslyBypassedChambersCleared: int(o.previouslyBypassedChambersCleared),
    assistedFreeChaptersCleared: Array.isArray(o.assistedFreeChaptersCleared)
      ? Array.from(
          new Set(
            o.assistedFreeChaptersCleared.filter(
              (c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 40
            )
          )
        ).slice(0, 40)
      : [],
    totalAttemptsRecorded: int(o.totalAttemptsRecorded),
  };
}

/** Returns a defensive copy of a chamber's assistance entitlement block. */
export function getChamberAssistance(
  save: SaveData,
  levelId: string
): ChamberAssistanceState {
  const raw = save.chamberAssistance?.[levelId];
  if (!raw || typeof raw !== 'object') return {};
  return { ...raw };
}

export function getChamberProgress(
  save: SaveData,
  levelId: string
): LevelProgressRecord | undefined {
  const rec = save.levelProgress[levelId];
  return rec ? { ...rec, terminalsRead: [...(rec.terminalsRead ?? [])] } : undefined;
}

export function isChamberBypassed(save: SaveData, levelId: string): boolean {
  return Boolean(save.levelProgress[levelId]?.bypassed);
}

export function isChamberCompleted(save: SaveData, levelId: string): boolean {
  return Boolean(save.levelProgress[levelId]?.completed);
}

/**
 * The single source of truth for chamber attempts.
 * A "genuine" attempt is a full restart of a campaign chamber that actually recorded
 * at least one Afterimage — ordinary loop resets never reach this function.
 */
export function getChamberAttempts(save: SaveData, levelId: string): number {
  return sanitizeAttemptCount(save.levelProgress[levelId]?.attempts);
}

export function getAttemptsRemaining(save: SaveData, levelId: string): number {
  return Math.max(0, ASSISTANCE_CATALOG.attemptsToUnlock - getChamberAttempts(save, levelId));
}

export function isAssistanceUnlocked(save: SaveData, levelId: string): boolean {
  const rec = save.levelProgress[levelId];
  if (!rec) return false;
  if (rec.assistanceUnlocked) return true;
  return sanitizeAttemptCount(rec.attempts) >= ASSISTANCE_CATALOG.attemptsToUnlock;
}

/**
 * Records a genuine unsuccessful full-chamber attempt.
 *
 * Call sites must only invoke this on an explicit "restart chamber" of a campaign
 * chamber (never for the 60-second loop reset, discard-retry, or Afterimage creation).
 * A restart that produced zero Afterimages is additionally rejected as trivial so
 * rapidly re-pressing Restart can never farm the assistance unlock.
 */
export function evaluateChamberAttempt(
  save: SaveData,
  input: {
    levelId: string;
    /** Recorded Afterimages produced during the attempt that just ended. */
    afterimagesCreated: number;
    /** Whole ticks played during the attempt (60 Hz). */
    ticksPlayed: number;
    /** True when the attempt was explicitly abandoned/restarted (required). */
    restarted: boolean;
  }
): AttemptOutcome {
  const noop: AttemptOutcome = {
    counted: false,
    reason: null,
    attempts: getChamberAttempts(save, input.levelId),
    assistanceUnlocked: isAssistanceUnlocked(save, input.levelId),
    justUnlocked: false,
    nextSave: save,
  };

  const level = getCampaignLevelById(input.levelId);
  if (!level) return { ...noop, reason: 'INVALID_CHAMBER' as unknown as AttemptOutcome['reason'] };
  if (!input.restarted) return { ...noop, reason: 'NOT_CAMPAIGN' };
  if (isChamberCompleted(save, input.levelId)) return { ...noop, reason: 'ALREADY_CLEARED' };
  if (isAssistanceUnlocked(save, input.levelId)) return { ...noop, reason: 'ALREADY_UNLOCKED' };

  const genuineAfterimages =
    Number.isFinite(input.afterimagesCreated) && input.afterimagesCreated > 0
      ? Math.floor(input.afterimagesCreated)
      : 0;
  const genuineTicks =
    Number.isFinite(input.ticksPlayed) && input.ticksPlayed > 0 ? Math.floor(input.ticksPlayed) : 0;
  if (genuineAfterimages < ASSISTANCE_CATALOG.minAttemptAfterimagesForCredit) {
    return { ...noop, reason: 'TRIVIAL_RESTART' };
  }
  if (genuineTicks < ASSISTANCE_CATALOG.minAttemptTicksForCredit) {
    return { ...noop, reason: 'NOT_GENUINE' };
  }

  const prev = save.levelProgress[input.levelId];
  const prevAttempts = sanitizeAttemptCount(prev?.attempts);
  const attempts = prevAttempts + 1;
  const justUnlocked = attempts >= ASSISTANCE_CATALOG.attemptsToUnlock;
  const nextAssist = sanitizeAssistanceStats(save.assistanceStats);

  const nextRecord: LevelProgressRecord = {
    levelId: input.levelId,
    completed: Boolean(prev?.completed),
    stars: prev?.stars ?? 0,
    bestTimelines: prev?.bestTimelines ?? 0,
    bestTimeSeconds: prev?.bestTimeSeconds ?? 0,
    completions: prev?.completions ?? 0,
    noConflictClear: Boolean(prev?.noConflictClear),
    terminalsRead: prev?.terminalsRead ?? [],
    lastCompletedAt: prev?.lastCompletedAt ?? 0,
    ...(prev?.bestSpeedrunMs ? { bestSpeedrunMs: prev.bestSpeedrunMs } : {}),
    attempts,
    assistanceUnlocked: Boolean(prev?.assistanceUnlocked || justUnlocked),
    ...(prev?.bypassed ? { bypassed: true, bypassedAt: prev.bypassedAt ?? 0 } : {}),
  };

  const nextSave: SaveData = {
    ...save,
    levelProgress: { ...save.levelProgress, [input.levelId]: nextRecord },
    assistanceStats: {
      ...nextAssist,
      totalAttemptsRecorded: nextAssist.totalAttemptsRecorded + 1,
      lastAttemptChamberId: input.levelId,
    },
    updatedAt: Date.now(),
  };

  return {
    counted: true,
    reason: null,
    attempts,
    assistanceUnlocked: true,
    justUnlocked,
    nextSave,
  };
}

export function getAssistanceEligibility(save: SaveData, levelId: string): AssistanceEligibility {
  const assist = getChamberAssistance(save, levelId);
  const attempts = getChamberAttempts(save, levelId);
  const hintOwned = Boolean(assist.hintOwned);
  const guideOwned = Boolean(assist.guideOwned);
  const bypassed = isChamberBypassed(save, levelId);
  const completed = isChamberCompleted(save, levelId);
  return {
    unlocked: isAssistanceUnlocked(save, levelId),
    attempts,
    attemptsRemaining: Math.max(0, ASSISTANCE_CATALOG.attemptsToUnlock - attempts),
    supported: isChamberGuideSupported(levelId),
    hintOwned,
    guideOwned,
    bypassed,
    completed,
    prices: {
      hint: getAssistancePrice('hint', { hintOwned, guideOwned }),
      guide: getAssistancePrice('guide', { hintOwned, guideOwned }),
      bypass: getAssistancePrice('bypass', { hintOwned, guideOwned }),
    },
  };
}

export interface PurchasePreview {
  ok: boolean;
  product: AssistanceProductId;
  levelId: string;
  /** Additional GlitchCoins this purchase would charge right now. */
  cost: number;
  /** Effective total value of the chamber's assistance entitlements after purchase. */
  totalPrice: number;
  hintCredit: number;
  balance: number;
  affordable: boolean;
  alreadyOwned: boolean;
  code?: PurchaseFailureCode;
  message?: string;
}

/**
 * Pure purchase quote shared by the UI, the client store, and the authoritative
 * server-side wallet handler. The server must compute its own quote with this exact
 * function — the client-supplied price is never trusted.
 */
export function previewAssistancePurchase(
  save: SaveData,
  levelId: string,
  product: AssistanceProductId
): PurchasePreview {
  const assist = getChamberAssistance(save, levelId);
  const hintOwned = Boolean(assist.hintOwned);
  const guideOwned = Boolean(assist.guideOwned);
  const eligibility = getAssistanceEligibility(save, levelId);
  const base: PurchasePreview = {
    ok: false,
    product,
    levelId,
    cost: 0,
    totalPrice: 0,
    hintCredit: hintOwned && product === 'guide' ? ASSISTANCE_CATALOG.hintPrice : 0,
    balance: save.glitchCoins,
    affordable: false,
    alreadyOwned: false,
  };

  if (product !== 'hint' && product !== 'guide' && product !== 'bypass') {
    return { ...base, code: 'INVALID_PRODUCT', message: 'Unknown assistance product.' };
  }
  if (!getCampaignLevelById(levelId)) {
    return {
      ...base,
      code: 'INVALID_CHAMBER',
      message: 'Temporal Assistance is only available for campaign chambers.',
    };
  }
  if (!eligibility.supported) {
    return {
      ...base,
      code: 'UNSUPPORTED_CHAMBER',
      message: 'No verified Echo Guide solution is published for this chamber yet.',
    };
  }
  if (eligibility.completed && product !== 'guide') {
    return {
      ...base,
      code: 'ALREADY_OWNED',
      message: 'This chamber is already genuinely completed.',
    };
  }
  if (product === 'hint' && hintOwned) {
    return { ...base, alreadyOwned: true, code: 'ALREADY_OWNED', message: 'Hint already owned.' };
  }
  if (product === 'guide' && guideOwned) {
    return { ...base, alreadyOwned: true, code: 'ALREADY_OWNED', message: 'Guide already owned.' };
  }
  if (product === 'bypass' && eligibility.bypassed) {
    return {
      ...base,
      alreadyOwned: true,
      code: 'ALREADY_OWNED',
      message: 'This chamber was already bypassed.',
    };
  }
  if (!eligibility.unlocked) {
    return {
      ...base,
      code: 'NOT_ELIGIBLE',
      message: `Temporal Assistance unlocks after ${ASSISTANCE_CATALOG.attemptsToUnlock} genuine unsuccessful attempts (${eligibility.attempts} recorded).`,
    };
  }

  const cost =
    product === 'hint'
      ? getAssistancePrice('hint', { hintOwned, guideOwned })
      : product === 'guide'
        ? getAssistancePrice('guide', { hintOwned, guideOwned })
        : getAssistancePrice('bypass', { hintOwned, guideOwned });

  // Total entitlement value: guide purchase absorbs any hint credit already paid.
  const totalPrice =
    product === 'guide'
      ? ASSISTANCE_CATALOG.guidePrice
      : product === 'hint'
        ? ASSISTANCE_CATALOG.hintPrice
        : ASSISTANCE_CATALOG.bypassPrice;

  return {
    ...base,
    ok: cost === 0 ? true : save.glitchCoins >= cost,
    cost,
    totalPrice,
    affordable: cost === 0 || save.glitchCoins >= cost,
    code: save.glitchCoins >= cost ? undefined : 'INSUFFICIENT_FUNDS',
    message:
      save.glitchCoins >= cost
        ? undefined
        : `Requires ${cost} GlitchCoins — your balance is ${save.glitchCoins}. Finish chambers, Daily Loops, or achievements to earn more.`,
  };
}

/**
 * Atomic assistance purchase. Never charges when the entitlement already exists, never
 * charges twice for the same chamber/product, and applies the 50 GC hint credit toward
 * the Echo Guide upgrade. Returns a brand-new save.
 */
export function purchaseAssistance(
  save: SaveData,
  levelId: string,
  product: AssistanceProductId
): PurchaseOutcome {
  const quote = previewAssistancePurchase(save, levelId, product);
  const assist = getChamberAssistance(save, levelId);
  const preview: PurchaseOutcome = {
    ok: false,
    code: quote.code,
    charged: 0,
    totalPrice: quote.totalPrice,
    balanceBefore: save.glitchCoins,
    balanceAfter: save.glitchCoins,
    alreadyOwned: quote.alreadyOwned,
    duplicate: Boolean(quote.alreadyOwned),
    purchased: null,
    nextSave: save,
    message: quote.message,
  };
  if (quote.alreadyOwned) return preview;
  if (!quote.ok) return preview;

  const charged = quote.cost;
  const nextBalance = Math.max(0, save.glitchCoins - charged);
  const stats = sanitizeAssistanceStats(save.assistanceStats);
  const nextAssist: ChamberAssistanceState = { ...assist };
  let nextStats: AssistanceStats = stats;
  let nextProgress = { ...save.levelProgress };

  if (product === 'hint') {
    nextAssist.hintOwned = true;
    nextAssist.hintPurchasedAt = Date.now();
    nextAssist.hintPaid = ASSISTANCE_CATALOG.hintPrice;
    nextStats = { ...stats, hintsPurchased: stats.hintsPurchased + 1 };
  } else if (product === 'guide') {
    nextAssist.guideOwned = true;
    nextAssist.guidePurchasedAt = Date.now();
    nextAssist.guidePaid = ASSISTANCE_CATALOG.guidePrice;
    // The guide absorbs the hint credit; the hint entitlement itself remains active.
    nextStats = { ...stats, guidesPurchased: stats.guidesPurchased + 1 };
  } else {
    const rec = getChamberProgress(save, levelId)!;
    nextProgress = {
      ...nextProgress,
      [levelId]: {
        ...rec,
        // A bypass is strictly NOT a completion and awards nothing.
        completed: false,
        stars: rec.completed ? rec.stars : 0,
        bypassed: true,
        bypassedAt: Date.now(),
        assistanceUnlocked: true,
      },
    };
    nextStats = { ...stats, bypassesPurchased: stats.bypassesPurchased + 1 };
  }

  const nextSave: SaveData = {
    ...save,
    glitchCoins: nextBalance,
    levelProgress: nextProgress,
    chamberAssistance: { ...(save.chamberAssistance ?? {}), [levelId]: nextAssist },
    assistanceStats: nextStats,
    updatedAt: Date.now(),
  };

  return {
    ok: true,
    charged,
    totalPrice: quote.totalPrice,
    balanceBefore: save.glitchCoins,
    balanceAfter: nextBalance,
    alreadyOwned: false,
    duplicate: false,
    purchased: product,
    nextSave,
  };
}

/** Marks an Echo Guide as watched (permanent access is unaffected). */
export function recordGuideWatched(
  save: SaveData,
  levelId: string,
  stepReached = 0
): SaveData {
  const assist = getChamberAssistance(save, levelId);
  if (!assist.guideOwned) return save;
  const stats = sanitizeAssistanceStats(save.assistanceStats);
  const alreadyWatched = Boolean(assist.guideWatched);
  return {
    ...save,
    chamberAssistance: {
      ...(save.chamberAssistance ?? {}),
      [levelId]: {
        ...assist,
        guideWatched: true,
        guideWatchedAt: assist.guideWatchedAt ?? Date.now(),
        guideStepReached: Math.max(assist.guideStepReached ?? 0, Math.floor(stepReached)),
      },
    },
    assistanceStats: {
      ...stats,
      guidesWatched: alreadyWatched ? stats.guidesWatched : stats.guidesWatched + 1,
    },
    updatedAt: Date.now(),
  };
}

export interface CompletionAssistanceResult {
  nextSave: SaveData;
  /** Assistance-derived achievements unlocked by this completion. */
  newlySatisfied: string[];
}

/**
 * Applies assistance-aware bookkeeping when a campaign chamber is genuinely completed.
 * Never awards duplicate flags; never awards any of these achievements twice.
 */
export function recordAssistanceOnCompletion(
  save: SaveData,
  levelId: string
): CompletionAssistanceResult {
  const assist = getChamberAssistance(save, levelId);
  const stats = sanitizeAssistanceStats(save.assistanceStats);
  const rec = save.levelProgress[levelId];
  const newlySatisfied: string[] = [];

  if (!rec?.completed) return { nextSave: save, newlySatisfied };

  const nextAssist: ChamberAssistanceState = { ...assist };
  const nextStats: AssistanceStats = { ...stats };
  let dirty = false;

  if (assist.hintOwned && !assist.hintUsedWhileCompleting) {
    nextAssist.hintUsedWhileCompleting = true;
    nextStats.chambersClearedAfterHint = stats.chambersClearedAfterHint + 1;
    dirty = true;
  }
  if (assist.guideWatched && !assist.clearedAfterGuide) {
    nextAssist.clearedAfterGuide = true;
    nextStats.chambersClearedAfterGuide = stats.chambersClearedAfterGuide + 1;
    dirty = true;
  }
  if (rec.bypassed && !assist.reClearedAfterBypass) {
    nextAssist.reClearedAfterBypass = true;
    nextStats.previouslyBypassedChambersCleared = stats.previouslyBypassedChambersCleared + 1;
    dirty = true;
  }

  // Independent Architect: an entire chapter completed with zero assistance purchases.
  const chapter = getChapterForLevel(getCampaignLevelById(levelId)!);
  if (chapter) {
    const chapterLevels = getLevelsForChapter(chapter.id);
    const allDone = chapterLevels.every((l) => save.levelProgress[l.id]?.completed);
    const anyAssist = chapterLevels.some((l) => {
      const a = save.chamberAssistance?.[l.id];
      return Boolean(a?.hintOwned || a?.guideOwned || save.levelProgress[l.id]?.bypassed);
    });
    if (allDone && !anyAssist && !nextStats.assistedFreeChaptersCleared.includes(chapter.id)) {
      nextStats.assistedFreeChaptersCleared = [...nextStats.assistedFreeChaptersCleared, chapter.id];
      dirty = true;
    }
  }

  if (!dirty) return { nextSave: save, newlySatisfied };

  if (nextAssist.hintUsedWhileCompleting) newlySatisfied.push('temporal_student');
  if (nextAssist.clearedAfterGuide) newlySatisfied.push('knowledge_is_power');
  if (nextAssist.reClearedAfterBypass) newlySatisfied.push('second_chance');
  if (nextStats.assistedFreeChaptersCleared.length > 0) newlySatisfied.push('independent_architect');

  return {
    nextSave: {
      ...save,
      chamberAssistance: { ...(save.chamberAssistance ?? {}), [levelId]: nextAssist },
      assistanceStats: nextStats,
      updatedAt: Date.now(),
    },
    newlySatisfied,
  };
}

/**
 * Chapter progression must count bypassed chambers as *available* without ever treating
 * them as completed. Locked/unlocked/completed/bypassed resolution lives here so the UI,
 * the campaign registry, and the backend agree byte-for-byte.
 */
export function resolveChamberState(
  save: SaveData,
  level: Pick<LevelDefinition, 'id' | 'number'>,
  isUnlocked: boolean
): ChamberState {
  if (isChamberCompleted(save, level.id)) return 'completed';
  if (isChamberBypassed(save, level.id)) return 'bypassed';
  return isUnlocked ? 'unlocked' : 'locked';
}

/**
 * The next chronological chamber is available to play as soon as the previous chamber is
 * either genuinely completed OR bypassed (and remains available for a genuine clear).
 */
export function isChamberAccessible(
  save: SaveData,
  levels: readonly LevelDefinition[],
  level: LevelDefinition
): boolean {
  const sorted = [...levels].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const idx = sorted.findIndex((l) => l.id === level.id);
  if (idx <= 0) return true;
  const prev = sorted[idx - 1];
  return Boolean(
    save.levelProgress[prev.id]?.completed ||
      save.levelProgress[prev.id]?.bypassed ||
      save.levelProgress[level.id]?.completed
  );
}

/** Next chamber unlocked by a bypass (chronological successor, never a chapter lock). */
export function getChamberAfter(levelId: string): LevelDefinition | null {
  const sorted = [...CAMPAIGN_LEVELS].sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const idx = sorted.findIndex((l) => l.id === levelId);
  if (idx < 0 || idx >= sorted.length - 1) return null;
  return sorted[idx + 1];
}

/**
 * Temporal Bypass unlocks the immediate successor chamber by marking the bypassed
 * chamber itself — no new "unlocked" flag is needed, which keeps progression purely
 * data-driven and automatically supports future campaign expansions.
 */
export function canPurchaseBypass(save: SaveData, levelId: string): PurchasePreview {
  return previewAssistancePurchase(save, levelId, 'bypass');
}

export function summarizeCampaign(save: SaveData): CampaignAssistanceSummary {
  const total = CAMPAIGN_LEVELS.length;
  let completed = 0;
  let bypassed = 0;
  for (const lvl of CAMPAIGN_LEVELS) {
    const rec = save.levelProgress[lvl.id];
    if (rec?.completed) completed += 1;
    else if (rec?.bypassed) bypassed += 1;
  }
  return {
    totalChambers: total,
    completed,
    bypassed,
    available: completed + bypassed,
    completedPercent: total > 0 ? Math.round((completed / total) * 100) : 0,
    availablePercent: total > 0 ? Math.round(((completed + bypassed) / total) * 100) : 0,
  };
}

export function summarizeChapter(save: SaveData, chapter: ChapterDefinition): {
  total: number;
  completed: number;
  bypassed: number;
  available: number;
  starsEarned: number;
  maxStars: number;
  percent: number;
  /** A genuine clear of every chamber — required for exclusive chapter mastery rewards. */
  masteryComplete: boolean;
} {
  const levels = getLevelsForChapter(chapter.id);
  let completed = 0;
  let bypassed = 0;
  let starsEarned = 0;
  for (const lvl of levels) {
    const rec = save.levelProgress[lvl.id];
    if (rec?.completed) {
      completed += 1;
      starsEarned += rec.stars ?? 0;
    } else if (rec?.bypassed) {
      bypassed += 1;
    }
  }
  const total = levels.length;
  return {
    total,
    completed,
    bypassed,
    available: completed + bypassed,
    starsEarned,
    maxStars: total * 3,
    percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    masteryComplete: total > 0 && completed === total,
  };
}

export const ALL_CHAPTERS: ChapterDefinition[] = CHAPTER_DEFINITIONS;

function getCampaignLevelById(levelId: string): LevelDefinition | undefined {
  return CAMPAIGN_LEVELS.find((l) => l.id === levelId);
}

/**
 * Attempt-persistence guard used by the render loop: returns false for reserved record
 * fields so assistance metadata added later can never be clobbered by an older client.
 */
export function isReservedProgressField(field: string): boolean {
  return ATTEMPT_FIELDS.has(field as keyof LevelProgressRecord);
}
