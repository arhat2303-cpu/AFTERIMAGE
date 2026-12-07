import { create } from 'zustand';
import type { AchievementDef } from '@/data/achievements';
import { getCosmeticById } from '@/data/cosmetics';
import type {
  AppScreen,
  GameMode,
  GraphicsPreset,
  LevelDefinition,
  LocalLeaderboardEntry,
  SaveData,
  SavedReplay,
  SettingsData,
  TerminalDef,
  TimelineConflict,
  TimelineRecording,
  WorldHudSnapshot,
} from '@/game/core/types';
import type { AssistanceProductId } from '@/data/assistanceCatalog';
import {
  getAssistanceEligibility,
  purchaseAssistance,
  recordAssistanceOnCompletion,
  recordGuideWatched,
  evaluateChamberAttempt,
  type AssistanceEligibility,
  type PurchaseOutcome,
} from '@/game/assistance/assistanceEngine';
import { getGuideDemonstration } from '@/game/assistance/guideRegistry';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import {
  generateDailyLoopLevel,
  INFINITE_FACTORY_LEVEL,
  MENU_SHOWCASE_LEVEL,
  SANDBOX_LEVEL,
  createMenuShowcaseTimelines,
} from '@/game/levels/specialLevels';
import { soundEngine } from '@/game/audio/soundEngine';
import { getCloudSyncHooks } from '@/services/syncBridge';
import { useAccountStore } from '@/state/useAccountStore';
import {
  deleteCustomLevelFromDb,
  deleteReplayFromDb,
  loadAllReplaysFromDb,
  loadCustomLevelsFromDb,
  saveCustomLevelToDb,
  saveReplayToDb,
} from '@/storage/indexedDb';
import {
  applyGraphicsPreset,
  createDefaultSaveData,
  equipCosmeticItem,
  evaluateAchievements,
  loadSaveFromStorage,
  loadSettingsFromStorage,
  persistSaveToStorage,
  persistSettingsToStorage,
  purchaseCosmeticTransaction,
} from '@/storage/saveSystem';
import { getUtcDateKey, makeId } from '@/utils/math';

export interface ToastNotice {
  id: string;
  kind: 'achievement' | 'info' | 'warning' | 'reward';
  title: string;
  subtitle?: string;
}

export interface AuraSubtitle {
  id: string;
  speaker: string;
  text: string;
}

export interface CompletionSummary {
  level: LevelDefinition;
  mode: GameMode;
  stars: number;
  timelinesUsed: number;
  timeSeconds: number;
  speedrunMs: number;
  conflicts: number;
  coinsEarned: number;
  xpEarned: number;
  isNewBest: boolean;
  replayId: string;
  nextLevel?: LevelDefinition;
  /** Set when completing a chapter finale chamber (e.g. Chamber 40 -> 'ch_2'). */
  completedChapterId?: string;
  newlyUnlockedCosmetics?: string[];
}

interface AppStore {
  screen: AppScreen;
  activeLevel: LevelDefinition;
  activeMode: GameMode;
  activeReplay: SavedReplay | null;
  editorDraftLevel: LevelDefinition | null;

  settings: SettingsData;
  save: SaveData;
  savedReplays: SavedReplay[];
  customLevels: LevelDefinition[];
  hydrated: boolean;

  // Live play UI slices
  hud: WorldHudSnapshot | null;
  paused: boolean;
  timelineEditorOpen: boolean;
  objectivesOpen: boolean;
  hintsRevealed: number;
  activeTerminal: TerminalDef | null;
  completionSummary: CompletionSummary | null;
  timelines: TimelineRecording[];
  timelineConflicts: TimelineConflict[];
  canUndoTimeline: boolean;
  canRedoTimeline: boolean;
  selectedTimelineId: string | null;
  scrubTick: number;
  resetBanner: string | null;

  // Temporal Assistance UI slice
  assistanceOpen: boolean;
  /** Chamber whose Echo Guide is open in the full-screen guide player. */
  activeGuideLevelId: string | null;
  /** Chambers the auto-prompt already appeared for this session (never nags twice). */
  assistancePrompted: Record<string, boolean>;

  // Notifications
  toasts: ToastNotice[];
  auraSubtitle: AuraSubtitle | null;

  // Actions
  hydrateAsync: () => Promise<void>;
  setScreen: (screen: AppScreen) => void;
  startLevel: (level: LevelDefinition, mode: GameMode, skipCinematic?: boolean) => void;
  startCampaignContinue: () => void;
  startDailyLoop: () => void;
  startSandbox: () => void;
  startInfiniteFactory: () => void;
  openReplay: (replay: SavedReplay) => void;
  openBuiltInDemoReplay: () => void;
  openEditor: (level?: LevelDefinition) => void;
  completeCinematic: () => void;
  replayCinematic: () => void;

  // Settings & Save
  updateSettings: (patch: Partial<SettingsData>) => void;
  setGraphicsPreset: (preset: GraphicsPreset) => void;
  toggleMute: () => void;
  buyCosmetic: (id: string) => boolean;
  equipCosmetic: (id: string) => void;
  importFullSave: (save: SaveData, settings?: SettingsData) => void;
  resetAllSaveData: () => void;

  // Gameplay state updates (called by controller at low frequency)
  setHud: (hud: WorldHudSnapshot) => void;
  setPaused: (paused: boolean) => void;
  setTimelineEditorOpen: (open: boolean) => void;
  setObjectivesOpen: (open: boolean) => void;
  revealNextHint: () => void;
  setActiveTerminal: (term: TerminalDef | null) => void;
  setResetBanner: (text: string | null) => void;
  syncTimelineUi: (
    timelines: TimelineRecording[],
    conflicts: TimelineConflict[],
    canUndo: boolean,
    canRedo: boolean
  ) => void;
  setSelectedTimelineId: (id: string | null) => void;
  setScrubTick: (tick: number) => void;

  // Progression hooks
  recordAfterimageCreated: (activeCount: number) => void;
  recordDiscardAttempt: () => void;
  recordTimelineEdit: () => void;
  recordLoopStats: (stats: {
    switchesFlipped: number;
    itemsGrabbed: number;
    structuresBuilt: number;
    conflictsTriggered: number;
    memoryFragmentsDelivered?: number;
    reconstructionsTriggered?: number;
    temporalLocksActivated?: number;
    mirrorsRotated?: number;
  }) => void;
  openChapterCompleteCinematic: (chapterId?: string) => void;
  recordInfiniteProgress: (tier: number, deliveries: number) => void;
  recordLevelCompleted: (payload: {
    level: LevelDefinition;
    mode: GameMode;
    timelines: TimelineRecording[];
    finalRun: TimelineRecording | null;
    timelinesUsed: number;
    timeSeconds: number;
    secondsRemaining: number;
    speedrunMs: number;
    conflicts: number;
  }) => Promise<void>;
  dismissCompletion: () => void;

  // Custom levels & Replays CRUD
  saveCustomLevel: (level: LevelDefinition) => Promise<void>;
  deleteCustomLevel: (id: string) => Promise<void>;
  deleteReplay: (id: string) => Promise<void>;

  // Toasts & AURA dialogue
  pushToast: (toast: Omit<ToastNotice, 'id'>) => void;
  dismissToast: (id: string) => void;
  showAura: (speaker: string, text: string, durationMs?: number) => void;
  clearAura: () => void;

  // Temporal Assistance
  openAssistance: (auto?: boolean) => void;
  closeAssistance: () => void;
  getAssistanceEligibility: (levelId: string) => AssistanceEligibility;
  recordChamberAttempt: (payload: {
    levelId: string;
    afterimagesCreated: number;
    ticksPlayed: number;
    restarted: boolean;
  }) => { counted: boolean; justUnlocked: boolean; attempts: number };
  buyAssistance: (product: AssistanceProductId, levelId?: string) => PurchaseOutcome | null;
  markGuideWatched: (levelId: string, stepReached?: number) => void;
  openEchoGuide: (levelId: string) => void;
  closeEchoGuide: () => void;
}

const initialSettings = loadSettingsFromStorage();
const initialSave = loadSaveFromStorage();
soundEngine.syncSettings(initialSettings);

let auraTimer: number | null = null;

function createDemoReplay(): SavedReplay {
  return {
    id: 'demo_chronos_atrium',
    levelId: MENU_SHOWCASE_LEVEL.id,
    levelName: 'Chronos Grand Atrium (Showcase)',
    worldId: 'vault',
    mode: 'replay',
    timelines: createMenuShowcaseTimelines(),
    durationTicks: MENU_SHOWCASE_LEVEL.loopSeconds * 60,
    timelinesUsed: 5,
    timeSeconds: 24,
    stars: 3,
    savedAt: Date.now(),
    customLevel: MENU_SHOWCASE_LEVEL,
  };
}

export const useAppStore = create<AppStore>((set, get) => {
  const applySaveAndAchievements = (
    mutated: SaveData,
    ctx?: Parameters<typeof evaluateAchievements>[1]
  ) => {
    const { nextSave, newlyUnlocked, newlyUnlockedCosmetics } = evaluateAchievements(mutated, ctx);
    persistSaveToStorage(nextSave);
    set({ save: nextSave });
    const hooks = getCloudSyncHooks();
    if (hooks?.isSignedIn()) {
      for (const ach of newlyUnlocked) {
        hooks.onRewardEarned({
          kind: 'achievement',
          refId: ach.id,
          idempotencyKey: `ach_${ach.id}`,
        });
      }
      hooks.onSaveChanged(nextSave);
    }
    for (const ach of newlyUnlocked) {
      pushAchToast(ach);
    }
    for (const cid of newlyUnlockedCosmetics) {
      const cos = getCosmeticById(cid);
      get().pushToast({
        kind: 'reward',
        title: `Exclusive Reward: ${cos.name}`,
        subtitle: cos.rewardHint ?? 'Unlocked in Collection!',
      });
    }
    if (newlyUnlockedCosmetics.includes('skin_eternal_echo')) {
      soundEngine.playChapterComplete();
    } else if (newlyUnlockedCosmetics.length > 0) {
      soundEngine.playWorldComplete();
    }
    return { newlyUnlocked, newlyUnlockedCosmetics };
  };

  const pushAchToast = (ach: AchievementDef) => {
    get().pushToast({
      kind: 'achievement',
      title: `Achievement: ${ach.name}`,
      subtitle: `+${ach.coins} GlitchCoins · +${ach.xp} XP`,
    });
    soundEngine.playUiSuccess();
  };

  return {
    screen: 'menu',
    activeLevel: CAMPAIGN_LEVELS[0],
    activeMode: 'campaign',
    activeReplay: null,
    editorDraftLevel: null,

    settings: initialSettings,
    save: initialSave,
    savedReplays: [],
    customLevels: [],
    hydrated: false,

    hud: null,
    paused: false,
    timelineEditorOpen: false,
    objectivesOpen: false,
    hintsRevealed: 0,
    activeTerminal: null,
    completionSummary: null,
    timelines: [],
    timelineConflicts: [],
    canUndoTimeline: false,
    canRedoTimeline: false,
    selectedTimelineId: null,
    scrubTick: 0,
    resetBanner: null,

    assistanceOpen: false,
    activeGuideLevelId: null,
    assistancePrompted: {},

    toasts: [],
    auraSubtitle: null,

    hydrateAsync: async () => {
      const [replays, customLevels] = await Promise.all([
        loadAllReplaysFromDb(),
        loadCustomLevelsFromDb(),
      ]);
      set({ savedReplays: replays, customLevels, hydrated: true });
    },

    setScreen: (screen) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      if (screen === 'menu') {
        soundEngine.setWorld('vault');
      }
      set({
        screen,
        paused: false,
        timelineEditorOpen: false,
        objectivesOpen: false,
        activeTerminal: null,
        completionSummary: null,
      });
    },

    startLevel: (level, mode, skipCinematic = false) => {
      soundEngine.unlock();
      soundEngine.setWorld(level.worldId);
      const { save } = get();
      const shouldShowIntro =
        !skipCinematic &&
        !save.seenCinematic &&
        mode === 'campaign' &&
        level.id === 'lvl_01_first_echo';

      const nextSave: SaveData = {
        ...save,
        lastPlayedLevelId: mode === 'campaign' ? level.id : save.lastPlayedLevelId,
      };
      persistSaveToStorage(nextSave);

      set({
        save: nextSave,
        activeLevel: level,
        activeMode: mode,
        screen: shouldShowIntro ? 'cinematic' : 'play',
        paused: false,
        timelineEditorOpen: false,
        objectivesOpen: false,
        hintsRevealed: 0,
        activeTerminal: null,
        completionSummary: null,
        timelines: [],
        timelineConflicts: [],
        selectedTimelineId: null,
        scrubTick: 0,
      });
    },

    startCampaignContinue: () => {
      const { save, startLevel } = get();
      // Find first uncompleted level, else last played
      const nextOpen =
        CAMPAIGN_LEVELS.find((l) => !save.levelProgress[l.id]?.completed) ??
        CAMPAIGN_LEVELS.find((l) => l.id === save.lastPlayedLevelId) ??
        CAMPAIGN_LEVELS[0];
      startLevel(nextOpen, 'campaign');
    },

    startDailyLoop: () => {
      const lvl = generateDailyLoopLevel(getUtcDateKey());
      get().startLevel(lvl, 'daily', true);
    },

    startSandbox: () => {
      get().startLevel(SANDBOX_LEVEL, 'sandbox', true);
    },

    startInfiniteFactory: () => {
      get().startLevel(INFINITE_FACTORY_LEVEL, 'infinite', true);
    },

    openReplay: (replay) => {
      soundEngine.unlock();
      soundEngine.setWorld(replay.worldId);
      const cur = get().save;
      applySaveAndAchievements({
        ...cur,
        stats: { ...cur.stats, totalReplaysWatched: cur.stats.totalReplaysWatched + 1 },
      });
      set({
        activeReplay: replay,
        screen: 'replay',
        paused: false,
        completionSummary: null,
      });
    },

    openBuiltInDemoReplay: () => {
      get().openReplay(createDemoReplay());
    },

    openEditor: (level) => {
      soundEngine.unlock();
      set({
        editorDraftLevel: level ?? null,
        screen: 'editor',
      });
    },

    completeCinematic: () => {
      const { save } = get();
      const next = { ...save, seenCinematic: true, updatedAt: Date.now() };
      persistSaveToStorage(next);
      set({ save: next, screen: 'play' });
      getCloudSyncHooks()?.onSaveChanged(next);
    },

    replayCinematic: () => {
      soundEngine.unlock();
      set({
        activeLevel: CAMPAIGN_LEVELS[0],
        activeMode: 'campaign',
        screen: 'cinematic',
      });
    },

    updateSettings: (patch) => {
      const next = { ...get().settings, ...patch };
      persistSettingsToStorage(next);
      soundEngine.syncSettings(next);
      set({ settings: next });
    },

    setGraphicsPreset: (preset) => {
      const next = applyGraphicsPreset(get().settings, preset);
      persistSettingsToStorage(next);
      set({ settings: next });
    },

    toggleMute: () => {
      const next = { ...get().settings, muted: !get().settings.muted };
      persistSettingsToStorage(next);
      soundEngine.syncSettings(next);
      set({ settings: next });
    },

    buyCosmetic: (id) => {
      const hooks = getCloudSyncHooks();
      if (hooks?.isSignedIn()) {
        // Server-controlled GlitchCoin transaction protects balance integrity across devices
        void hooks.onPurchaseCosmetic(id);
        return true;
      }
      const res = purchaseCosmeticTransaction(get().save, id);
      if (!res.ok) {
        if (res.reason === 'INSUFFICIENT_FUNDS') {
          get().pushToast({
            kind: 'warning',
            title: 'Not enough GlitchCoins',
            subtitle: 'Complete levels, Daily Loops, or achievements to earn coins free!',
          });
        }
        return false;
      }
      const equipped = equipCosmeticItem(res.nextSave, id);
      const item = getCosmeticById(id);
      applySaveAndAchievements(equipped);
      soundEngine.playUiSuccess();
      get().pushToast({
        kind: 'reward',
        title: `Unlocked: ${item.name}`,
        subtitle: 'Automatically equipped.',
      });
      return true;
    },

    equipCosmetic: (id) => {
      soundEngine.playUiClick();
      const next = { ...equipCosmeticItem(get().save, id), updatedAt: Date.now() };
      persistSaveToStorage(next);
      set({ save: next });
      getCloudSyncHooks()?.onSaveChanged(next);
    },

    importFullSave: (save, settings) => {
      persistSaveToStorage(save);
      if (settings) {
        persistSettingsToStorage(settings);
        soundEngine.syncSettings(settings);
        set({ save, settings });
      } else {
        set({ save });
      }
      get().pushToast({
        kind: 'info',
        title: 'Save imported',
        subtitle: 'Progress restored successfully.',
      });
    },

    resetAllSaveData: () => {
      const fresh = createDefaultSaveData();
      persistSaveToStorage(fresh);
      set({ save: fresh });
      get().pushToast({
        kind: 'info',
        title: 'Progress reset',
        subtitle: 'Fresh CHRONOS profile created.',
      });
    },

    setHud: (hud) => set({ hud }),
    setPaused: (paused) => set({ paused }),
    setTimelineEditorOpen: (open) =>
      set({ timelineEditorOpen: open, objectivesOpen: false }),
    setObjectivesOpen: (open) => set({ objectivesOpen: open }),
    revealNextHint: () => {
      const max = get().activeLevel.hints.length;
      set({ hintsRevealed: Math.min(max, get().hintsRevealed + 1) });
    },
    setActiveTerminal: (term) => {
      if (term) {
        const cur = get().save;
        if (!cur.stats.terminalsDiscovered.includes(term.id)) {
          getCloudSyncHooks()?.onRewardEarned({
            kind: 'terminal',
            refId: term.id,
            idempotencyKey: `term_${term.id}`,
          });
          applySaveAndAchievements({
            ...cur,
            glitchCoins: cur.glitchCoins + 25,
            xp: cur.xp + 40,
            stats: {
              ...cur.stats,
              terminalsDiscovered: [...cur.stats.terminalsDiscovered, term.id],
            },
          });
          get().pushToast({
            kind: 'reward',
            title: `Archive Discovered: ${term.code}`,
            subtitle: '+25 GlitchCoins · +40 XP',
          });
        }
      }
      set({ activeTerminal: term });
    },
    setResetBanner: (text) => set({ resetBanner: text }),

    syncTimelineUi: (timelines, conflicts, canUndo, canRedo) => {
      const curSel = get().selectedTimelineId;
      const stillValid = curSel && timelines.some((t) => t.id === curSel);
      set({
        timelines,
        timelineConflicts: conflicts,
        canUndoTimeline: canUndo,
        canRedoTimeline: canRedo,
        selectedTimelineId: stillValid ? curSel : timelines[0]?.id ?? null,
      });
    },

    setSelectedTimelineId: (id) => set({ selectedTimelineId: id }),
    setScrubTick: (tick) => set({ scrubTick: tick }),

    recordAfterimageCreated: (activeCount) => {
      const cur = get().save;
      applySaveAndAchievements(
        {
          ...cur,
          stats: {
            ...cur.stats,
            totalLoops: cur.stats.totalLoops + 1,
            totalResets: cur.stats.totalResets + 1,
            totalAfterimagesCreated: cur.stats.totalAfterimagesCreated + 1,
          },
        },
        { activeAfterimages: activeCount }
      );
    },

    recordDiscardAttempt: () => {
      const cur = get().save;
      applySaveAndAchievements({
        ...cur,
        stats: {
          ...cur.stats,
          totalResets: cur.stats.totalResets + 1,
          totalDiscards: cur.stats.totalDiscards + 1,
        },
      });
    },

    recordTimelineEdit: () => {
      const cur = get().save;
      applySaveAndAchievements({
        ...cur,
        stats: {
          ...cur.stats,
          totalTimelineEdits: cur.stats.totalTimelineEdits + 1,
        },
      });
    },

    recordLoopStats: (delta) => {
      const mem = delta.memoryFragmentsDelivered ?? 0;
      const locks = delta.temporalLocksActivated ?? 0;
      const mirs = delta.mirrorsRotated ?? 0;
      const recs = delta.reconstructionsTriggered ?? 0;
      if (
        delta.switchesFlipped === 0 &&
        delta.itemsGrabbed === 0 &&
        delta.structuresBuilt === 0 &&
        delta.conflictsTriggered === 0 &&
        mem === 0 &&
        locks === 0 &&
        mirs === 0 &&
        recs === 0
      ) {
        return;
      }
      const cur = get().save;
      applySaveAndAchievements({
        ...cur,
        stats: {
          ...cur.stats,
          totalSwitchesFlipped: cur.stats.totalSwitchesFlipped + delta.switchesFlipped,
          totalItemsGrabbed: cur.stats.totalItemsGrabbed + delta.itemsGrabbed,
          totalStructuresBuilt: cur.stats.totalStructuresBuilt + delta.structuresBuilt + recs,
          totalConflictsTriggered: cur.stats.totalConflictsTriggered + delta.conflictsTriggered,
          totalMemoryFragmentsDelivered: (cur.stats.totalMemoryFragmentsDelivered ?? 0) + mem,
          totalReconstructions: (cur.stats.totalReconstructions ?? 0) + recs,
          totalTemporalLocks: (cur.stats.totalTemporalLocks ?? 0) + locks,
          totalMirrorsRotated: (cur.stats.totalMirrorsRotated ?? 0) + mirs,
        },
      });
    },

    openChapterCompleteCinematic: () => {
      soundEngine.unlock();
      soundEngine.playChapterComplete();
      set({
        paused: false,
        completionSummary: null,
        screen: 'chapter_complete',
      });
    },

    recordInfiniteProgress: (tier, deliveries) => {
      const cur = get().save;
      const tierUp = tier > cur.stats.bestInfiniteTier;
      const coins = tierUp ? 50 : 0;
      const xp = tierUp ? 80 : 0;
      if (tierUp) {
        for (let t = cur.stats.bestInfiniteTier + 1; t <= tier; t++) {
          getCloudSyncHooks()?.onRewardEarned({
            kind: 'infinite_tier',
            refId: `tier_${t}`,
            tier: t,
            idempotencyKey: `inf_tier_${t}`,
          });
        }
      }
      applySaveAndAchievements({
        ...cur,
        glitchCoins: cur.glitchCoins + coins,
        xp: cur.xp + xp,
        stats: {
          ...cur.stats,
          bestInfiniteTier: Math.max(cur.stats.bestInfiniteTier, tier),
          bestInfiniteDeliveries: Math.max(cur.stats.bestInfiniteDeliveries, deliveries),
        },
      });
      if (tierUp) {
        get().pushToast({
          kind: 'reward',
          title: `Infinite Factory · Tier ${tier}!`,
          subtitle: '+50 GlitchCoins · +80 XP',
        });
      }
    },

    recordLevelCompleted: async ({
      level,
      mode,
      timelines,
      finalRun,
      timelinesUsed,
      timeSeconds,
      secondsRemaining,
      speedrunMs,
      conflicts,
    }) => {
      const cur = get().save;
      const stars =
        timelinesUsed <= level.parTimelines
          ? 3
          : timelinesUsed <= level.maxTimelinesTwoStar
            ? 2
            : 1;

      const prev = cur.levelProgress[level.id];
      const firstClear = !prev?.completed;
      const extraStars = Math.max(0, stars - (prev?.stars ?? 0));
      const isNewBest =
        firstClear ||
        timelinesUsed < (prev?.bestTimelines ?? 999) ||
        (timelinesUsed === prev?.bestTimelines && timeSeconds < (prev?.bestTimeSeconds ?? 999));

      const coinsEarned =
        (firstClear ? 75 : 25) + extraStars * 25 + (conflicts === 0 && timelinesUsed >= 1 ? 15 : 0);
      const xpEarned = (firstClear ? 110 : 40) + extraStars * 35;

      const nextRecord = {
        levelId: level.id,
        completed: true,
        stars: Math.max(prev?.stars ?? 0, stars),
        bestTimelines: Math.min(prev?.bestTimelines ?? 999, timelinesUsed),
        bestTimeSeconds: Math.min(prev?.bestTimeSeconds ?? 999, Math.round(timeSeconds * 10) / 10),
        bestSpeedrunMs:
          mode === 'speedrun'
            ? Math.min(prev?.bestSpeedrunMs ?? Infinity, Math.round(speedrunMs))
            : prev?.bestSpeedrunMs,
        completions: (prev?.completions ?? 0) + 1,
        noConflictClear: Boolean(prev?.noConflictClear || conflicts === 0),
        terminalsRead: prev?.terminalsRead ?? [],
        lastCompletedAt: Date.now(),
      };

      const lbEntry: LocalLeaderboardEntry = {
        id: makeId('lb'),
        levelId: level.id,
        levelName: level.name,
        mode,
        timelinesUsed,
        timeSeconds: Math.round(timeSeconds * 100) / 100,
        stars,
        noConflicts: conflicts === 0,
        dateKey: mode === 'daily' ? getUtcDateKey() : undefined,
        recordedAt: Date.now(),
      };

      // Update daily streak if daily mode
      let dailyCompletedDates = cur.dailyCompletedDates;
      let dailyStreak = cur.stats.dailyStreak;
      let lastDailyDate = cur.stats.lastDailyDate;
      let totalDailyCompleted = cur.stats.totalDailyCompleted;
      if (mode === 'daily') {
        const today = getUtcDateKey();
        if (!dailyCompletedDates.includes(today)) {
          dailyCompletedDates = [...dailyCompletedDates, today];
          totalDailyCompleted += 1;
          const yesterday = getUtcDateKey(new Date(Date.now() - 86_400_000));
          dailyStreak = lastDailyDate === yesterday ? dailyStreak + 1 : 1;
          lastDailyDate = today;
        }
      }

      const paradoxCleared =
        mode === 'paradox' && !cur.stats.paradoxCleared.includes(level.id)
          ? [...cur.stats.paradoxCleared, level.id]
          : cur.stats.paradoxCleared;

      // Save authentic replay into IndexedDB
      const replayTimelines = finalRun ? [...timelines, finalRun] : [...timelines];
      const replay: SavedReplay = {
        id: makeId('rep'),
        levelId: level.id,
        levelName: level.name,
        worldId: level.worldId,
        mode,
        timelines: replayTimelines,
        durationTicks: Math.max(60, Math.round(timeSeconds * 60) + 30),
        timelinesUsed,
        timeSeconds: Math.round(timeSeconds * 10) / 10,
        stars,
        savedAt: Date.now(),
        customLevel: level.isCustom || level.isDaily ? level : undefined,
      };
      await saveReplayToDb(replay);
      const updatedReplays = await loadAllReplaysFromDb();

      const nextSave: SaveData = {
        ...cur,
        glitchCoins: cur.glitchCoins + coinsEarned,
        xp: cur.xp + xpEarned,
        levelProgress: {
          ...cur.levelProgress,
          [level.id]: nextRecord,
        },
        leaderboard: [lbEntry, ...cur.leaderboard].slice(0, 120),
        dailyCompletedDates,
        stats: {
          ...cur.stats,
          totalLevelsCompleted: cur.stats.totalLevelsCompleted + 1,
          totalDailyCompleted,
          dailyStreak,
          lastDailyDate,
          paradoxCleared,
        },
      };

      // Queue server-verified reward & online global leaderboard submission BEFORE save sync
      const syncHooks = getCloudSyncHooks();
      if (syncHooks?.isSignedIn()) {
        syncHooks.onRewardEarned({
          kind: 'level_clear',
          refId: level.id,
          idempotencyKey: `clear_${lbEntry.id}`,
          stars,
          noConflicts: conflicts === 0,
        });
        syncHooks.onLeaderboardRecorded(lbEntry);
      }

      // Assistance-aware bookkeeping: only genuine campaign clears reach this point, so
      // bypassed chambers can never earn stars, coins, XP, perfect-clear or mastery credit.
      const assistanceBookkeeping =
        mode === 'campaign'
          ? recordAssistanceOnCompletion(nextSave, level.id)
          : { nextSave, newlySatisfied: [] as string[] };
      if (assistanceBookkeeping.newlySatisfied.length > 0) {
        soundEngine.playAssistanceUnlock();
      }

      const achResult = applySaveAndAchievements(assistanceBookkeeping.nextSave, {
        activeAfterimages: timelinesUsed,
        justCompleted: {
          levelId: level.id,
          stars,
          timelinesUsed,
          parTimelines: level.parTimelines,
          secondsRemaining,
          conflicts,
          mode,
        },
      });

      const campIdx = CAMPAIGN_LEVELS.findIndex((l) => l.id === level.id);
      const nextLevel =
        mode === 'campaign' && campIdx >= 0 && campIdx < CAMPAIGN_LEVELS.length - 1
          ? CAMPAIGN_LEVELS[campIdx + 1]
          : undefined;
      const completedChapterId =
        mode === 'campaign' && level.id === 'lvl_40_the_nexus_beyond'
          ? 'ch_2'
          : undefined;

      set({
        savedReplays: updatedReplays,
        completionSummary: {
          level,
          mode,
          stars,
          timelinesUsed,
          timeSeconds: Math.round(timeSeconds * 10) / 10,
          speedrunMs,
          conflicts,
          coinsEarned,
          xpEarned,
          isNewBest,
          replayId: replay.id,
          nextLevel,
          completedChapterId,
          newlyUnlockedCosmetics: achResult.newlyUnlockedCosmetics,
        },
      });
    },

    dismissCompletion: () => set({ completionSummary: null }),

    // ---------------- Temporal Assistance ----------------
    openAssistance: () => {
      const st = get();
      if (st.activeMode !== 'campaign' || st.activeLevel.isDaily) return;
      if (st.activeLevel.isSandbox || st.activeLevel.isInfiniteFactory || st.activeLevel.isCustom) {
        return;
      }
      soundEngine.playAssistanceOpen();
      set({ assistanceOpen: true });
    },

    closeAssistance: () => set({ assistanceOpen: false }),

    getAssistanceEligibility: (levelId) => getAssistanceEligibility(get().save, levelId),

    recordChamberAttempt: ({ levelId, afterimagesCreated, ticksPlayed, restarted }) => {
      const cur = get().save;
      const outcome = evaluateChamberAttempt(cur, {
        levelId,
        afterimagesCreated,
        ticksPlayed,
        restarted,
      });
      if (!outcome.counted) {
        return {
          counted: false,
          justUnlocked: false,
          attempts: outcome.attempts,
        };
      }
      applySaveAndAchievements(outcome.nextSave);
      if (outcome.justUnlocked) {
        soundEngine.playAssistanceUnlock();
        const alreadyPrompted = get().assistancePrompted[levelId];
        get().pushToast({
          kind: 'info',
          title: 'Temporal Assistance Unlocked',
          subtitle: alreadyPrompted
            ? 'Open the pause menu to revisit your options.'
            : 'Five genuine attempts logged — open the pause menu for hints, the Echo Guide or a Temporal Bypass.',
        });
        set({ assistancePrompted: { ...get().assistancePrompted, [levelId]: true } });
      }
      return { counted: true, justUnlocked: outcome.justUnlocked, attempts: outcome.attempts };
    },

    buyAssistance: (product, levelId) => {
      const st = get();
      const targetLevel = levelId ?? st.activeLevel.id;
      const cur = st.save;

      // Signed-in players buy through the authoritative server wallet (validates identity,
      // chamber, eligibility, balance, duplicates and charges exactly once). The optimistic
      // local transaction below is the single source of truth for guests/offline play and is
      // what the pure engine tests exercise.
      const account = useAccountStore.getState();
      if (account.user) {
        void account.purchaseAssistanceAuthoritative(targetLevel, product);
        return {
          ok: true,
          charged: 0,
          totalPrice: 0,
          balanceBefore: cur.glitchCoins,
          balanceAfter: cur.glitchCoins,
          alreadyOwned: false,
          duplicate: false,
          purchased: null,
          nextSave: cur,
        };
      }

      const outcome = purchaseAssistance(cur, targetLevel, product);
      if (!outcome.ok) {
        if (outcome.code === 'INSUFFICIENT_FUNDS') {
          soundEngine.playAssistanceDenied();
          st.pushToast({
            kind: 'warning',
            title: 'Not enough GlitchCoins',
            subtitle: outcome.message ?? 'Keep playing to earn GlitchCoins — no real money, ever.',
          });
        }
        return outcome;
      }

      applySaveAndAchievements(outcome.nextSave);
      soundEngine.playAssistancePurchase();

      if (product === 'hint') {
        st.pushToast({
          kind: 'info',
          title: 'Temporal Hint Unlocked',
          subtitle: `Permanent access to this chamber's hint · −${outcome.charged} GC`,
        });
      } else if (product === 'guide') {
        st.pushToast({
          kind: 'info',
          title: 'Echo Guide Unlocked',
          subtitle:
            outcome.charged > 0
              ? `Golden Guide Echo available forever · −${outcome.charged} GC`
              : 'Your hint credit covered the full guide cost.',
        });
      } else if (product === 'bypass') {
        const stats = outcome.nextSave.assistanceStats;
        st.pushToast({
          kind: 'info',
          title: 'Temporal Bypass Applied',
          subtitle: `Chamber marked BYPASSED · −${outcome.charged} GC · no completion rewards`,
        });
        void stats;
      }

      const hooks = getCloudSyncHooks();
      if (hooks?.isSignedIn()) hooks.onSaveChanged(outcome.nextSave);
      return outcome;
    },

    markGuideWatched: (levelId, stepReached = 0) => {
      const cur = get().save;
      const next = recordGuideWatched(cur, levelId, stepReached);
      if (next === cur) return;
      applySaveAndAchievements(next);
    },

    openEchoGuide: (levelId) => {
      const st = get();
      const assist = st.save.chamberAssistance?.[levelId];
      const demo = getGuideDemonstration(levelId);
      if (!assist?.guideOwned || !demo) {
        st.pushToast({
          kind: 'warning',
          title: 'Echo Guide unavailable',
          subtitle: 'No verified solution is published for this chamber.',
        });
        return;
      }
      soundEngine.playAssistanceOpen();
      set({ activeGuideLevelId: levelId, assistanceOpen: false });
    },

    closeEchoGuide: () => set({ activeGuideLevelId: null }),

    saveCustomLevel: async (level) => {
      await saveCustomLevelToDb(level);
      const customLevels = await loadCustomLevelsFromDb();
      const cur = get().save;
      applySaveAndAchievements({
        ...cur,
        stats: {
          ...cur.stats,
          totalCustomLevelsSaved: cur.stats.totalCustomLevelsSaved + 1,
        },
      });
      set({ customLevels });
      get().pushToast({
        kind: 'info',
        title: `Saved "${level.name}"`,
        subtitle: 'Available in Level Creator & Custom Levels.',
      });
    },

    deleteCustomLevel: async (id) => {
      await deleteCustomLevelFromDb(id);
      const customLevels = await loadCustomLevelsFromDb();
      set({ customLevels });
    },

    deleteReplay: async (id) => {
      await deleteReplayFromDb(id);
      const savedReplays = await loadAllReplaysFromDb();
      set({ savedReplays });
    },

    pushToast: (toast) => {
      const id = makeId('toast');
      set((state) => ({ toasts: [...state.toasts.slice(-3), { ...toast, id }] }));
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 4200);
    },

    dismissToast: (id) => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    },

    showAura: (speaker, text, durationMs = 6200) => {
      if (!get().settings.subtitles) return;
      const id = makeId('aura');
      set({ auraSubtitle: { id, speaker, text } });
      if (auraTimer !== null) window.clearTimeout(auraTimer);
      auraTimer = window.setTimeout(() => {
        if (get().auraSubtitle?.id === id) set({ auraSubtitle: null });
      }, durationMs);
    },

    clearAura: () => set({ auraSubtitle: null }),
  };
});
