import { ACHIEVEMENTS, type AchievementDef } from '@/data/achievements';
import { COSMETIC_ITEMS, getCosmeticById } from '@/data/cosmetics';
import { SAVE_SCHEMA_VERSION } from '@/game/core/constants';
import type {
  ChamberAssistanceState,
  GraphicsPreset,
  KeyBindings,
  LevelProgressRecord,
  LocalLeaderboardEntry,
  MouseDragMode,
  PointerLockMode,
  SaveData,
  SettingsData,
} from '@/game/core/types';
import { sanitizeAssistanceStats } from '@/game/assistance/assistanceEngine';
import { clamp } from '@/utils/math';

export { sanitizeAssistanceStats };

export const SAVE_STORAGE_KEY = 'afterimage_save_v1';
export const SETTINGS_STORAGE_KEY = 'afterimage_settings_v1';

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  interact: 'KeyE',
  grab: 'KeyF',
  timeline: 'KeyQ',
  reset: 'KeyR',
  discard: 'KeyT',
  objectives: 'Tab',
  mute: 'KeyM',
  cameraDistance: 'KeyV',
};

export const DEFAULT_CAMERA_SETTINGS: Pick<
  SettingsData,
  | 'cameraSensitivity'
  | 'cameraVerticalSensitivity'
  | 'invertCameraX'
  | 'invertCameraY'
  | 'cameraSmoothing'
  | 'cameraZoom'
  | 'cameraFov'
  | 'pointerLockMode'
  | 'mouseDragMode'
> = {
  cameraSensitivity: 1.0,
  cameraVerticalSensitivity: 0.85,
  invertCameraX: false,
  invertCameraY: false,
  cameraSmoothing: 0.35,
  cameraZoom: 9.2,
  cameraFov: 56,
  pointerLockMode: 'auto',
  mouseDragMode: 'both',
};

const VALID_POINTER_LOCK_MODES = new Set<PointerLockMode>(['auto', 'manual', 'off']);
const VALID_MOUSE_DRAG_MODES = new Set<MouseDragMode>(['right', 'left', 'both']);

export function createDefaultSettings(): SettingsData {
  return {
    graphicsPreset: 'high',
    resolutionScale: 1.0,
    shadows: true,
    postProcessing: false,
    particleDensity: 0.85,
    fpsLimit: 0,
    masterVolume: 0.72,
    musicVolume: 0.45,
    sfxVolume: 0.8,
    muted: false,
    ...DEFAULT_CAMERA_SETTINGS,
    touchSensitivity: 1.1,
    afterimageOpacity: 0.68,
    controlOpacity: 0.78,
    joystickSize: 1.0,
    alwaysShowTouchControls: false,
    reducedMotion: false,
    reducedFlashing: false,
    instantReset: false,
    colorIndependentIndicators: true,
    subtitles: true,
    showFps: false,
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

export function applyGraphicsPreset(
  current: SettingsData,
  preset: GraphicsPreset
): SettingsData {
  switch (preset) {
    case 'low':
      return {
        ...current,
        graphicsPreset: 'low',
        resolutionScale: 0.75,
        shadows: false,
        postProcessing: false,
        particleDensity: 0.25,
      };
    case 'medium':
      return {
        ...current,
        graphicsPreset: 'medium',
        resolutionScale: 0.9,
        shadows: true,
        postProcessing: false,
        particleDensity: 0.55,
      };
    case 'high':
      return {
        ...current,
        graphicsPreset: 'high',
        resolutionScale: 1.0,
        shadows: true,
        postProcessing: false,
        particleDensity: 0.85,
      };
    case 'ultra':
      return {
        ...current,
        graphicsPreset: 'ultra',
        resolutionScale: 1.25,
        shadows: true,
        postProcessing: true,
        particleDensity: 1.0,
      };
  }
}

export function createDefaultSaveData(): SaveData {
  const starterOwned = COSMETIC_ITEMS.filter((c) => c.price === 0).map((c) => c.id);
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    seenCinematic: false,
    glitchCoins: 100, // Friendly starter balance so players can explore the free shop early
    xp: 0,
    levelProgress: {},
    ownedCosmetics: starterOwned,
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
      totalMemoryFragmentsDelivered: 0,
      totalReconstructions: 0,
      totalTemporalLocks: 0,
      totalMirrorsRotated: 0,
    },
    dailyCompletedDates: [],
    lastPlayedLevelId: 'lvl_01_first_echo',
    updatedAt: Date.now(),
  };
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const defaults = createDefaultSaveData();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const o = raw as Partial<SaveData>;

  const validCoin =
    typeof o.glitchCoins === 'number' && Number.isFinite(o.glitchCoins) && o.glitchCoins >= 0
      ? Math.floor(o.glitchCoins)
      : defaults.glitchCoins;
  const validXp =
    typeof o.xp === 'number' && Number.isFinite(o.xp) && o.xp >= 0
      ? Math.floor(o.xp)
      : defaults.xp;

  const validIds = new Set(COSMETIC_ITEMS.map((c) => c.id));
  const owned = new Set<string>(defaults.ownedCosmetics);
  if (Array.isArray(o.ownedCosmetics)) {
    for (const id of o.ownedCosmetics) {
      if (typeof id === 'string' && validIds.has(id)) owned.add(id);
    }
  }

  const eq = o.equipped && typeof o.equipped === 'object' ? o.equipped : defaults.equipped;
  const equipped = {
    skinId: owned.has(eq.skinId) ? eq.skinId : defaults.equipped.skinId,
    afterimagePaletteId: owned.has(eq.afterimagePaletteId)
      ? eq.afterimagePaletteId
      : defaults.equipped.afterimagePaletteId,
    trailId: owned.has(eq.trailId) ? eq.trailId : defaults.equipped.trailId,
    resetEffectId: owned.has(eq.resetEffectId)
      ? eq.resetEffectId
      : defaults.equipped.resetEffectId,
    materializeId: owned.has(eq.materializeId)
      ? eq.materializeId
      : defaults.equipped.materializeId,
    badgeId: owned.has(eq.badgeId) ? eq.badgeId : defaults.equipped.badgeId,
    titleId: owned.has(eq.titleId) ? eq.titleId : defaults.equipped.titleId,
  };

  const levelProgress = sanitizeLevelProgressMap(o.levelProgress);

  const unlockedAchievements: Record<string, number> = {};
  if (o.unlockedAchievements && typeof o.unlockedAchievements === 'object') {
    for (const [k, v] of Object.entries(o.unlockedAchievements)) {
      if (typeof v === 'number' && Number.isFinite(v)) unlockedAchievements[k] = v;
    }
  }

  const leaderboard = Array.isArray(o.leaderboard)
    ? o.leaderboard.filter(
        (e): e is LocalLeaderboardEntry =>
          Boolean(e) &&
          typeof e.levelId === 'string' &&
          typeof e.timelinesUsed === 'number' &&
          typeof e.timeSeconds === 'number'
      ).slice(0, 120)
    : [];

  const stats = {
    ...defaults.stats,
    ...(o.stats && typeof o.stats === 'object' ? o.stats : {}),
    terminalsDiscovered: Array.isArray(o.stats?.terminalsDiscovered)
      ? Array.from(new Set(o.stats.terminalsDiscovered.filter((s) => typeof s === 'string')))
      : [],
    paradoxCleared: Array.isArray(o.stats?.paradoxCleared)
      ? Array.from(new Set(o.stats.paradoxCleared.filter((s) => typeof s === 'string')))
      : [],
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    seenCinematic: Boolean(o.seenCinematic),
    glitchCoins: validCoin,
    xp: validXp,
    levelProgress,
    ownedCosmetics: Array.from(owned),
    equipped,
    unlockedAchievements,
    leaderboard,
    stats,
    dailyCompletedDates: Array.isArray(o.dailyCompletedDates)
      ? Array.from(new Set(o.dailyCompletedDates.filter((d) => typeof d === 'string')))
      : [],
    lastPlayedLevelId:
      typeof o.lastPlayedLevelId === 'string' ? o.lastPlayedLevelId : defaults.lastPlayedLevelId,
    updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : Date.now(),
    chamberAssistance: sanitizeChamberAssistanceMap(o.chamberAssistance),
    assistanceStats: sanitizeAssistanceStats(o.assistanceStats),
  };
}

const MAX_PROGRESS_RECORDS = 300;
const MAX_ASSISTANCE_RECORDS = 300;
const MAX_TERMINALS_PER_RECORD = 40;

/** Hardened level-progress map: bounded keys, typed fields, attempt/bypass metadata preserved. */
export function sanitizeLevelProgressMap(raw: unknown): Record<string, LevelProgressRecord> {
  const out: Record<string, LevelProgressRecord> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [levelId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_PROGRESS_RECORDS) break;
    if (typeof levelId !== 'string' || levelId.length === 0 || levelId.length > 80) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const r = value as Partial<LevelProgressRecord>;
    const intOr = (v: unknown, fallback = 0) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
    const terminalsRead = Array.isArray(r.terminalsRead)
      ? Array.from(
          new Set(r.terminalsRead.filter((t): t is string => typeof t === 'string'))
        ).slice(0, MAX_TERMINALS_PER_RECORD)
      : [];
    const rec: LevelProgressRecord = {
      levelId,
      completed: Boolean(r.completed),
      stars: Math.min(3, intOr(r.stars)),
      bestTimelines: Math.min(999, intOr(r.bestTimelines)),
      bestTimeSeconds: intOr(r.bestTimeSeconds),
      completions: Math.min(100000, intOr(r.completions)),
      noConflictClear: Boolean(r.noConflictClear),
      terminalsRead,
      lastCompletedAt: intOr(r.lastCompletedAt),
      attempts: Math.min(100000, intOr(r.attempts)),
      assistanceUnlocked: Boolean(r.assistanceUnlocked),
      ...(typeof r.bestSpeedrunMs === 'number' && Number.isFinite(r.bestSpeedrunMs)
        ? { bestSpeedrunMs: Math.max(0, Math.floor(r.bestSpeedrunMs)) }
        : {}),
      ...(r.bypassed ? { bypassed: true, bypassedAt: intOr(r.bypassedAt) } : {}),
    };
    out[levelId] = rec;
    count += 1;
  }
  return out;
}

/** Hardened per-chamber assistance entitlement map (bounded, typed, monotonic-safe). */
export function sanitizeChamberAssistanceMap(
  raw: unknown
): Record<string, ChamberAssistanceState> {
  const out: Record<string, ChamberAssistanceState> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [levelId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_ASSISTANCE_RECORDS) break;
    if (typeof levelId !== 'string' || levelId.length === 0 || levelId.length > 80) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const c = value as Partial<ChamberAssistanceState>;
    const ts = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : undefined;
    const entry: ChamberAssistanceState = {
      hintOwned: Boolean(c.hintOwned),
      guideOwned: Boolean(c.guideOwned),
      ...(ts(c.hintPurchasedAt) ? { hintPurchasedAt: ts(c.hintPurchasedAt) } : {}),
      ...(ts(c.guidePurchasedAt) ? { guidePurchasedAt: ts(c.guidePurchasedAt) } : {}),
      ...(ts(c.guideStepReached) !== undefined
        ? { guideStepReached: Math.min(999, ts(c.guideStepReached) ?? 0) }
        : {}),
      ...(ts(c.hintPaid) !== undefined ? { hintPaid: Math.min(10000, ts(c.hintPaid) ?? 0) } : {}),
      ...(ts(c.guidePaid) !== undefined ? { guidePaid: Math.min(10000, ts(c.guidePaid) ?? 0) } : {}),
      ...(c.hintUsedWhileCompleting ? { hintUsedWhileCompleting: true } : {}),
      ...(c.guideWatched ? { guideWatched: true } : {}),
      ...(ts(c.guideWatchedAt) ? { guideWatchedAt: ts(c.guideWatchedAt) } : {}),
      ...(c.clearedAfterGuide ? { clearedAfterGuide: true } : {}),
      ...(c.reClearedAfterBypass ? { reClearedAfterBypass: true } : {}),
    };
    // Drop fully empty entries to keep saves small.
    if (
      !entry.hintOwned &&
      !entry.guideOwned &&
      !entry.guideWatched &&
      !entry.hintUsedWhileCompleting &&
      !entry.clearedAfterGuide &&
      !entry.reClearedAfterBypass
    ) {
      continue;
    }
    out[levelId] = entry;
    count += 1;
  }
  return out;
}

export function sanitizeSettingsData(raw: unknown): SettingsData {
  const def = createDefaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const o = raw as Partial<SettingsData>;
  return {
    ...def,
    ...o,
    postProcessing: Boolean(o.postProcessing ?? def.postProcessing),
    resolutionScale: clamp(Number(o.resolutionScale ?? def.resolutionScale) || 1, 0.5, 1.5),
    particleDensity: clamp(Number(o.particleDensity ?? def.particleDensity), 0, 1),
    masterVolume: clamp(Number(o.masterVolume ?? def.masterVolume), 0, 1),
    musicVolume: clamp(Number(o.musicVolume ?? def.musicVolume), 0, 1),
    sfxVolume: clamp(Number(o.sfxVolume ?? def.sfxVolume), 0, 1),
    cameraSensitivity: clamp(Number(o.cameraSensitivity ?? def.cameraSensitivity) || 1, 0.1, 2.0),
    cameraVerticalSensitivity: clamp(
      Number(o.cameraVerticalSensitivity ?? def.cameraVerticalSensitivity) || 0.85,
      0.1,
      2.0
    ),
    invertCameraX: Boolean(o.invertCameraX ?? def.invertCameraX),
    invertCameraY: Boolean(o.invertCameraY ?? def.invertCameraY),
    cameraSmoothing: clamp(
      Number.isFinite(Number(o.cameraSmoothing)) ? Number(o.cameraSmoothing) : def.cameraSmoothing,
      0,
      1
    ),
    cameraFov: clamp(Number(o.cameraFov ?? def.cameraFov) || 56, 50, 100),
    pointerLockMode: VALID_POINTER_LOCK_MODES.has(o.pointerLockMode as PointerLockMode)
      ? (o.pointerLockMode as PointerLockMode)
      : def.pointerLockMode,
    mouseDragMode: VALID_MOUSE_DRAG_MODES.has(o.mouseDragMode as MouseDragMode)
      ? (o.mouseDragMode as MouseDragMode)
      : def.mouseDragMode,
    touchSensitivity: clamp(Number(o.touchSensitivity ?? def.touchSensitivity) || 1, 0.3, 2.5),
    cameraZoom: clamp(Number(o.cameraZoom ?? def.cameraZoom) || 9.2, 3.0, 18.0),
    afterimageOpacity: clamp(Number(o.afterimageOpacity ?? def.afterimageOpacity) || 0.68, 0.2, 1),
    controlOpacity: clamp(Number(o.controlOpacity ?? def.controlOpacity) || 0.78, 0.25, 1),
    joystickSize: clamp(Number(o.joystickSize ?? def.joystickSize) || 1, 0.75, 1.35),
    keyBindings: {
      ...DEFAULT_KEY_BINDINGS,
      ...(o.keyBindings && typeof o.keyBindings === 'object' ? o.keyBindings : {}),
    },
  };
}

export function loadSaveFromStorage(storage: Storage | undefined = safeLocalStorage()): SaveData {
  if (!storage) return createDefaultSaveData();
  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    return sanitizeSaveData(JSON.parse(raw));
  } catch {
    return createDefaultSaveData();
  }
}

export function persistSaveToStorage(
  save: SaveData,
  storage: Storage | undefined = safeLocalStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...save, updatedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function loadSettingsFromStorage(
  storage: Storage | undefined = safeLocalStorage()
): SettingsData {
  if (!storage) return createDefaultSettings();
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    return sanitizeSettingsData(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function persistSettingsToStorage(
  settings: SettingsData,
  storage: Storage | undefined = safeLocalStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveJson(save: SaveData, settings: SettingsData): string {
  return JSON.stringify(
    {
      format: 'afterimage_backup',
      schemaVersion: SAVE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      save,
      settings,
    },
    null,
    2
  );
}

export function importSaveJson(
  jsonText: string
): { ok: true; save: SaveData; settings?: SettingsData } | { ok: false; error: string } {
  if (jsonText.length > 512_000) {
    return { ok: false, error: 'Backup file exceeds 512 KB limit.' };
  }
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid backup object.' };
    }
    if (parsed.format !== undefined && parsed.format !== 'afterimage_backup') {
      return { ok: false, error: 'Unsupported backup format.' };
    }
    const rawSave = parsed.format === 'afterimage_backup' ? parsed.save : parsed;
    if (!rawSave || typeof rawSave !== 'object') {
      return { ok: false, error: 'Backup missing save payload.' };
    }
    const save = sanitizeSaveData(rawSave);
    const settings =
      parsed.settings && typeof parsed.settings === 'object'
        ? sanitizeSettingsData(parsed.settings)
        : undefined;
    return { ok: true, save, settings };
  } catch {
    return { ok: false, error: 'Corrupted or invalid JSON save file.' };
  }
}

/**
 * Pure deterministic currency transaction: purchases a fixed-price cosmetic item.
 * Prevents duplicate purchases and negative GlitchCoin balances.
 */
export function purchaseCosmeticTransaction(
  save: SaveData,
  cosmeticId: string
): { ok: true; nextSave: SaveData } | { ok: false; reason: 'NOT_FOUND' | 'ALREADY_OWNED' | 'INSUFFICIENT_FUNDS' } {
  const item = COSMETIC_ITEMS.find((c) => c.id === cosmeticId);
  if (!item) return { ok: false, reason: 'NOT_FOUND' };
  if (save.ownedCosmetics.includes(item.id)) return { ok: false, reason: 'ALREADY_OWNED' };
  if (save.glitchCoins < item.price) return { ok: false, reason: 'INSUFFICIENT_FUNDS' };

  return {
    ok: true,
    nextSave: {
      ...save,
      glitchCoins: save.glitchCoins - item.price,
      ownedCosmetics: [...save.ownedCosmetics, item.id],
      updatedAt: Date.now(),
    },
  };
}

export function equipCosmeticItem(save: SaveData, cosmeticId: string): SaveData {
  if (!save.ownedCosmetics.includes(cosmeticId)) return save;
  const item = getCosmeticById(cosmeticId);
  const nextEq = { ...save.equipped };
  switch (item.category) {
    case 'skin':
      nextEq.skinId = item.id;
      break;
    case 'afterimagePalette':
      nextEq.afterimagePaletteId = item.id;
      break;
    case 'trail':
      nextEq.trailId = item.id;
      break;
    case 'resetEffect':
      nextEq.resetEffectId = item.id;
      break;
    case 'materialize':
      nextEq.materializeId = item.id;
      break;
    case 'badge':
      nextEq.badgeId = item.id;
      break;
    case 'title':
      nextEq.titleId = item.id;
      break;
  }
  return { ...save, equipped: nextEq, updatedAt: Date.now() };
}

export interface AchievementCheckContext {
  activeAfterimages?: number;
  justCompleted?: {
    levelId: string;
    stars: number;
    timelinesUsed: number;
    parTimelines: number;
    secondsRemaining: number;
    conflicts: number;
    mode: string;
  };
}

/**
 * Evaluates all achievements (47 total across Chapters I & II) from real gameplay stats & events.
 * Also unlocks exclusive Chapter II world & chapter completion cosmetics when earned.
 * Strictly prevents duplicate unlocks or duplicate coin/XP payouts.
 */
export function evaluateAchievements(
  save: SaveData,
  ctx: AchievementCheckContext = {}
): { nextSave: SaveData; newlyUnlocked: AchievementDef[]; newlyUnlockedCosmetics: string[] } {
  const lp = save.levelProgress;
  const isDone = (id: string) => Boolean(lp[id]?.completed);
  const allDone = (ids: string[]) => ids.every((id) => isDone(id));
  const totalStars = Object.values(lp).reduce((sum, r) => sum + (r.stars || 0), 0);
  const starterCount = COSMETIC_ITEMS.filter((c) => c.price === 0).length;
  const s = save.stats;
  const jc = ctx.justCompleted;

  const w6 = ['lvl_21_gravity_shift', 'lvl_22_suspended_reality', 'lvl_23_inverted_protocol', 'lvl_24_gravity_convergence'];
  const w7 = ['lvl_25_energy_transfer', 'lvl_26_reactor_sequence', 'lvl_27_temporal_assembly', 'lvl_28_critical_synchronization'];
  const w8 = ['lvl_29_mirror_circuit', 'lvl_30_phase_walker', 'lvl_31_parallel_pathways', 'lvl_32_quantum_entanglement'];
  const w9 = ['lvl_33_lost_memory', 'lvl_34_reconstruction', 'lvl_35_the_forgotten_sequence', 'lvl_36_archive_restoration'];
  const w10 = ['lvl_37_temporal_lock', 'lvl_38_echo_network', 'lvl_39_reality_collapse', 'lvl_40_the_nexus_beyond'];
  const ch2Ids = [...w6, ...w7, ...w8, ...w9, ...w10];
  const ch2Set = new Set(ch2Ids);
  const ch2Cleared = allDone(ch2Ids);
  const ch2ThreeStarCount = ch2Ids.filter((id) => (lp[id]?.stars ?? 0) >= 3).length;
  const completedCampaignCount = Object.entries(lp).filter(
    ([id, r]) => Boolean(r?.completed) && id.startsWith('lvl_')
  ).length;

  const checks: Record<string, boolean> = {
    first_echo: s.totalAfterimagesCreated >= 1,
    better_together: isDone('lvl_01_first_echo'),
    vault_cleared: isDone('lvl_01_first_echo') && isDone('lvl_02_double_take') && isDone('lvl_03_perfect_timing'),
    sky_cleared: isDone('lvl_04_the_courier') && isDone('lvl_05_sky_bridge'),
    assembly_complete: isDone('lvl_06_assembly_line') && isDone('lvl_07_synchronization'),
    city_builder: isDone('lvl_08_power_grid') && isDone('lvl_09_city_within'),
    loop_broken: isDone('lvl_10_final_loop'),
    perfect_sync: Object.values(lp).some((r) => r.stars >= 3) || (jc?.stars ?? 0) >= 3,
    star_collector_15: totalStars >= 15,
    star_collector_30: totalStars >= 30,
    minimalist: Boolean(jc && jc.timelinesUsed <= jc.parTimelines),
    no_conflict: Boolean(jc && jc.timelinesUsed >= 2 && jc.conflicts === 0),
    swift_loop: Boolean(jc && jc.secondsRemaining >= 35),
    clutch_finish: Boolean(jc && jc.secondsRemaining > 0 && jc.secondsRemaining <= 5),
    trio_team: (ctx.activeAfterimages ?? 0) >= 3,
    ensemble_six: (ctx.activeAfterimages ?? 0) >= 6,
    infinite_selves: s.totalAfterimagesCreated >= 25,
    hundred_loops: s.totalResets >= 50,
    time_architect: s.totalTimelineEdits >= 1,
    editor_master: s.totalTimelineEdits >= 10,
    clean_slate: s.totalDiscards >= 1,
    paradox_spotted: s.totalConflictsTriggered >= 1,
    paradox_solver: s.paradoxCleared.length >= 1,
    daily_pioneer: s.totalDailyCompleted >= 1,
    factory_tier_2: s.bestInfiniteTier >= 2,
    speedrunner: Boolean(jc && jc.mode === 'speedrun'),
    creative_mind: s.totalCustomLevelsSaved >= 1,
    director_cut: s.totalReplaysWatched >= 1,
    heavy_lifter: s.totalItemsGrabbed >= 10,
    master_builder: s.totalStructuresBuilt >= 5,
    fresh_coat: false, // updated after world/chapter milestone cosmetics below
    archivist: s.terminalsDiscovered.length >= 5,

    // Chapter II: Beyond the Loop (15 achievements)
    temporal_pioneer: isDone('lvl_21_gravity_shift'),
    gravity_architect: allDone(w6),
    reactor_engineer: allDone(w7),
    quantum_traveller: allDone(w8),
    memory_collector: (s.totalMemoryFragmentsDelivered ?? 0) >= 5,
    archive_restorer: allDone(w9),
    master_of_time: allDone(w10),
    nexus_discovered: isDone('lvl_40_the_nexus_beyond'),
    beyond_the_loop: ch2Cleared,
    forty_chambers: completedCampaignCount >= 40,
    perfect_synchronization: ch2ThreeStarCount >= 10,
    echo_commander: Boolean(jc && ch2Set.has(jc.levelId) && jc.timelinesUsed >= 3),
    reality_architect: (s.totalTemporalLocks ?? 0) + (s.totalReconstructions ?? 0) >= 6,
    master_of_dimensions: (s.totalMirrorsRotated ?? 0) >= 8,
    chrono_legend: totalStars >= 100,

    // Temporal Assistance (5 accessibility achievements — optional, never punitive)
    temporal_student: (save.assistanceStats?.chambersClearedAfterHint ?? 0) >= 1,
    echo_apprentice: (save.assistanceStats?.guidesWatched ?? 0) >= 1,
    knowledge_is_power: (save.assistanceStats?.chambersClearedAfterGuide ?? 0) >= 1,
    second_chance: (save.assistanceStats?.previouslyBypassedChambersCleared ?? 0) >= 1,
    independent_architect: (save.assistanceStats?.assistedFreeChaptersCleared?.length ?? 0) >= 1,
  };

  // Exclusive world & chapter completion cosmetic grants (once-only, free!)
  const cosmeticMilestones: Array<[string, boolean]> = [
    ['skin_gravity_phantom', checks.gravity_architect],
    ['skin_reactor_core', checks.reactor_engineer],
    ['skin_quantum_mirage', checks.quantum_traveller],
    ['skin_archive_guardian', checks.archive_restorer],
    ['trail_golden_timeline', checks.master_of_time],
    ['skin_eternal_echo', checks.beyond_the_loop],
  ];
  const newlyUnlockedCosmetics: string[] = [];
  const nextOwned = [...save.ownedCosmetics];
  for (const [cid, earned] of cosmeticMilestones) {
    if (earned && !nextOwned.includes(cid)) {
      nextOwned.push(cid);
      newlyUnlockedCosmetics.push(cid);
    }
  }
  checks.fresh_coat = nextOwned.length > starterCount;

  const newlyUnlocked: AchievementDef[] = [];
  let bonusCoins = 0;
  let bonusXp = 0;
  const nextUnlocked = { ...save.unlockedAchievements };
  const now = Date.now();

  for (const def of ACHIEVEMENTS) {
    if (nextUnlocked[def.id]) continue; // Never grant twice!
    if (checks[def.id]) {
      nextUnlocked[def.id] = now;
      bonusCoins += def.coins;
      bonusXp += def.xp;
      newlyUnlocked.push(def);
    }
  }

  if (newlyUnlocked.length === 0 && newlyUnlockedCosmetics.length === 0) {
    return { nextSave: save, newlyUnlocked: [], newlyUnlockedCosmetics: [] };
  }

  return {
    nextSave: {
      ...save,
      glitchCoins: save.glitchCoins + bonusCoins,
      xp: save.xp + bonusXp,
      ownedCosmetics: nextOwned,
      unlockedAchievements: nextUnlocked,
      updatedAt: now,
    },
    newlyUnlocked,
    newlyUnlockedCosmetics,
  };
}

/**
 * Pure single-achievement predicate used by assistance bookkeeping and tests.
 * Mirrors the exact conditions inside `evaluateAchievements` (single source of truth for
 * the five Temporal Assistance achievements) without mutating the save.
 */
export function checkAchievementCondition(save: SaveData, achievementId: string): boolean {
  const stats = save.assistanceStats;
  switch (achievementId) {
    case 'temporal_student':
      return (stats?.chambersClearedAfterHint ?? 0) >= 1;
    case 'echo_apprentice':
      return (stats?.guidesWatched ?? 0) >= 1;
    case 'knowledge_is_power':
      return (stats?.chambersClearedAfterGuide ?? 0) >= 1;
    case 'second_chance':
      return (stats?.previouslyBypassedChambersCleared ?? 0) >= 1;
    case 'independent_architect':
      return (stats?.assistedFreeChaptersCleared?.length ?? 0) >= 1;
    default:
      return Boolean(save.unlockedAchievements[achievementId]);
  }
}

/**
 * Optional backend adapter interface for future global leaderboards / cloud saves.
 * Initial release runs strictly locally with genuine player scores (zero fabricated entries).
 */
export interface LeaderboardAdapter {
  readonly isLocal: boolean;
  getEntries(levelId?: string): Promise<LocalLeaderboardEntry[]>;
  submitEntry(entry: LocalLeaderboardEntry): Promise<void>;
}

export class LocalLeaderboardAdapter implements LeaderboardAdapter {
  public readonly isLocal = true;
  private getSave: () => SaveData;
  private onSave: (next: SaveData) => void;

  constructor(getSave: () => SaveData, onSave: (next: SaveData) => void) {
    this.getSave = getSave;
    this.onSave = onSave;
  }

  async getEntries(levelId?: string): Promise<LocalLeaderboardEntry[]> {
    const all = this.getSave().leaderboard;
    const filtered = levelId ? all.filter((e) => e.levelId === levelId) : all;
    return [...filtered].sort((a, b) => {
      if (a.timelinesUsed !== b.timelinesUsed) return a.timelinesUsed - b.timelinesUsed;
      return a.timeSeconds - b.timeSeconds;
    });
  }

  async submitEntry(entry: LocalLeaderboardEntry): Promise<void> {
    const cur = this.getSave();
    const updated = [entry, ...cur.leaderboard].slice(0, 120);
    this.onSave({ ...cur, leaderboard: updated, updatedAt: Date.now() });
  }
}

/**
 * Optional verified remote HTTP LeaderboardAdapter (mirrors local fallback when offline).
 * Never enabled automatically unless an endpoint URL is explicitly configured via VITE_LEADERBOARD_API_URL.
 */
export class HttpLeaderboardAdapter implements LeaderboardAdapter {
  public readonly isLocal = false;
  private readonly endpoint: string;
  private readonly fallback: LocalLeaderboardAdapter;

  constructor(endpoint: string, fallback: LocalLeaderboardAdapter) {
    this.endpoint = endpoint.replace(/\/+$/, '');
    this.fallback = fallback;
  }

  async getEntries(levelId?: string): Promise<LocalLeaderboardEntry[]> {
    try {
      const q = levelId ? `?levelId=${encodeURIComponent(levelId)}` : '';
      const res = await fetch(`${this.endpoint}/entries${q}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: unknown = await res.json();
      if (!Array.isArray(data)) throw new Error('Invalid leaderboard payload');
      return (data as LocalLeaderboardEntry[]).slice(0, 120);
    } catch {
      return this.fallback.getEntries(levelId);
    }
  }

  async submitEntry(entry: LocalLeaderboardEntry): Promise<void> {
    await this.fallback.submitEntry(entry);
    try {
      await fetch(`${this.endpoint}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
    } catch {
      // Offline or endpoint unreachable: local entry already persisted
    }
  }
}

export function createLeaderboardAdapter(
  getSave: () => SaveData,
  onSave: (next: SaveData) => void,
  remoteUrl?: string
): LeaderboardAdapter {
  const local = new LocalLeaderboardAdapter(getSave, onSave);
  const url = remoteUrl?.trim();
  if (url && /^https?:\/\//i.test(url)) {
    return new HttpLeaderboardAdapter(url, local);
  }
  return local;
}

function safeLocalStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    return undefined;
  }
  return undefined;
}
