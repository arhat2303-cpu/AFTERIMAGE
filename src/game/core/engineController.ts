import { getCosmeticById } from '@/data/cosmetics';
import { soundEngine } from '@/game/audio/soundEngine';
import { CameraController } from '@/game/camera/cameraController';
import { FixedTimestepClock } from '@/game/core/clock';
import {
  MAX_AFTERIMAGES_DESKTOP,
  MAX_AFTERIMAGES_MOBILE,
  RESET_ANIM_DURATION,
  RESET_ANIM_DURATION_REDUCED,
  SIM_HZ,
} from '@/game/core/constants';
import { WorldSimulation } from '@/game/core/simulation';
import type {
  ActiveInputMode,
  CameraControlStatus,
  GameMode,
  LevelDefinition,
  TimelineGroupId,
} from '@/game/core/types';
import { InputManager } from '@/game/input/inputManager';
import { SceneRenderer } from '@/game/rendering/sceneRenderer';
import { useAppStore } from '@/state/useAppStore';
import { DEFAULT_CAMERA_SETTINGS } from '@/storage/saveSystem';
import { formatKeyCode, isTouchDevice } from '@/utils/math';

export interface EngineCallbacks {
  onCameraStateChange?: (status: CameraControlStatus, inputMode: ActiveInputMode) => void;
}

/**
 * Orchestrates the high-frequency 60 Hz simulation loop, Three.js SceneRenderer,
 * input manager, Web Audio sound effects, and throttled React UI updates.
 * Zero per-frame React state churn!
 */
export class GameEngineController {
  public readonly sim: WorldSimulation;
  public readonly renderer: SceneRenderer;
  public readonly camera: CameraController;
  public readonly input: InputManager;
  public readonly clock: FixedTimestepClock;

  private rafId: number | null = null;
  private lastRafTime = 0;
  private hudAccumulator = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private measuredFps = 60;
  private resetTimer = -1;
  private previewSim: WorldSimulation | null = null;
  private previewTick = 0;
  private disposed = false;
  private shownBeats = new Set<string>();
  private lastInfiniteTier = 1;
  /**
   * Temporal Assistance attempt tracker for the current chamber run.
   * `runPeakAfterimages` records the deepest Afterimage stack reached so we can prove an
   * attempt was genuine (had echoes) before it counts toward the unlock.
   */
  private runPeakAfterimages = 0;
  private attemptCredited = false;
  private storeUnsub: (() => void) | null = null;
  private callbacks: EngineCallbacks;

  constructor(
    container: HTMLElement,
    level: LevelDefinition,
    mode: GameMode,
    callbacks: EngineCallbacks = {}
  ) {
    this.callbacks = callbacks;
    const state = useAppStore.getState();
    const paletteItem = getCosmeticById(state.save.equipped.afterimagePaletteId);
    const maxAfterimages = isTouchDevice() ? MAX_AFTERIMAGES_MOBILE : MAX_AFTERIMAGES_DESKTOP;

    this.sim = new WorldSimulation(level, {
      mode,
      maxAfterimages,
      paletteColors: paletteItem.paletteColors,
    });
    this.syncKeyLabels();

    this.renderer = new SceneRenderer(container, state.settings, state.save.equipped);
    this.renderer.buildLevel(level);

    this.camera = new CameraController();
    this.camera.setSmoothing(state.settings.cameraSmoothing);
    this.camera.applyFov(this.renderer.camera, state.settings.cameraFov);
    const useUserZoom =
      Math.abs(state.settings.cameraZoom - DEFAULT_CAMERA_SETTINGS.cameraZoom) > 0.05;
    const initialDist = useUserZoom
      ? state.settings.cameraZoom
      : (level.cameraPreset?.distance ?? state.settings.cameraZoom);
    this.camera.reset(level.spawn, {
      yaw: level.cameraPreset?.yaw ?? 0,
      pitch: level.cameraPreset?.pitch ?? 0.42,
      distance: initialDist,
    });

    this.clock = new FixedTimestepClock();
    this.input = new InputManager();
    this.input.setBindings(state.settings.keyBindings);
    this.input.configurePointer({
      pointerLockMode: state.settings.pointerLockMode,
      mouseDragMode: state.settings.mouseDragMode,
      captureAllowed: this.isGameplayCaptureAllowed(state),
      allowDragWhenUncapturable: state.timelineEditorOpen,
    });
    this.input.attach(this.renderer.renderer.domElement, {
      onTimelineToggle: () => this.toggleTimelineEditor(),
      onFinishReset: () => this.finishRecordingAndReset(),
      onDiscardRetry: () => this.discardAndRetry(),
      onObjectivesToggle: () => {
        const s = useAppStore.getState();
        if (!s.paused && !s.timelineEditorOpen && !s.completionSummary) {
          const next = !s.objectivesOpen;
          if (next) this.input.exitPointerLock();
          s.setObjectivesOpen(next);
        }
      },
      onPauseToggle: () => this.handleEscapeKey(),
      onMuteToggle: () => useAppStore.getState().toggleMute(),
      onCycleCameraDistance: () => this.cycleCameraDistance(),
      onCameraReset: () => this.resetCameraBehindPlayer(),
      onPointerLockLost: () => this.handlePointerLockLost(),
      onControlStateChange: (status, inputMode) => {
        this.callbacks.onCameraStateChange?.(status, inputMode);
      },
    });

    document.addEventListener('visibilitychange', this.onVisibilityChange);

    // Subscribe to settings/cosmetic changes without restarting WebGL
    let prevSettings = state.settings;
    let prevEquipped = state.save.equipped;
    let prevCaptureAllowed = this.isGameplayCaptureAllowed(state);
    let prevEditorOpen = state.timelineEditorOpen;
    this.storeUnsub = useAppStore.subscribe((next) => {
      if (next.settings !== prevSettings) {
        const prevZoom = prevSettings.cameraZoom;
        prevSettings = next.settings;
        this.renderer.applySettings(next.settings);
        this.input.setBindings(next.settings.keyBindings);
        this.camera.setSmoothing(next.settings.cameraSmoothing);
        this.camera.applyFov(this.renderer.camera, next.settings.cameraFov);
        if (Math.abs(next.settings.cameraZoom - prevZoom) > 0.01) {
          this.camera.setBaseZoom(next.settings.cameraZoom);
        }
        this.input.configurePointer({
          pointerLockMode: next.settings.pointerLockMode,
          mouseDragMode: next.settings.mouseDragMode,
        });
        this.syncKeyLabels();
      }
      if (next.save.equipped !== prevEquipped) {
        prevEquipped = next.save.equipped;
        this.renderer.applyCosmetics(next.save.equipped);
        const pal = getCosmeticById(next.save.equipped.afterimagePaletteId);
        if (pal.paletteColors) this.sim.paletteColors = pal.paletteColors;
      }
      const captureAllowed = this.isGameplayCaptureAllowed(next);
      if (captureAllowed !== prevCaptureAllowed || next.timelineEditorOpen !== prevEditorOpen) {
        prevCaptureAllowed = captureAllowed;
        prevEditorOpen = next.timelineEditorOpen;
        this.input.configurePointer({
          captureAllowed,
          allowDragWhenUncapturable: next.timelineEditorOpen,
        });
        if (!captureAllowed) {
          this.input.clearMovement();
        }
      }
      this.clock.setPauseReason('manualPause', next.paused);
      this.clock.setPauseReason('timelineEditor', next.timelineEditorOpen);
      this.clock.setPauseReason('terminalOpen', next.activeTerminal !== null);
      this.clock.setPauseReason('completed', next.completionSummary !== null);
      this.input.setIgnoreHotkeys(
        next.paused || next.activeTerminal !== null || next.completionSummary !== null
      );
    });

    // Initial UI sync & opening AURA beat
    this.pushHudNow();
    this.syncTimelinesToStore();
    this.triggerAuraBeat('start');

    // Initial render
    this.renderer.syncFromSimulation(this.sim, 0);
    this.camera.updateFollow(this.renderer.camera, this.sim.player.position, this.sim.colliders, 0.016);
    this.renderer.render();

    this.lastRafTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private isGameplayCaptureAllowed(st: ReturnType<typeof useAppStore.getState>): boolean {
    return (
      !st.paused &&
      !st.timelineEditorOpen &&
      !st.objectivesOpen &&
      st.activeTerminal === null &&
      st.completionSummary === null
    );
  }

  private handlePointerLockLost(): void {
    const st = useAppStore.getState();
    if (!this.isGameplayCaptureAllowed(st)) return;
    this.input.clearMovement();
    st.setPaused(true);
  }

  /**
   * Called from a valid user click gesture (e.g. Pause menu Resume button).
   * Unpauses gameplay and re-requests pointer lock when auto pointer-lock mode is active.
   */
  public resumeWithPointerLock(): void {
    const st = useAppStore.getState();
    st.setPaused(false);
    this.lastRafTime = performance.now();
    this.input.configurePointer({
      captureAllowed: true,
      allowDragWhenUncapturable: false,
    });
    if (
      st.settings.pointerLockMode === 'auto' &&
      this.input.getActiveInputMode() !== 'touch' &&
      !this.input.isPointerLockBlocked()
    ) {
      this.input.requestPointerLock(true);
    }
  }

  /**
   * Explicit click-to-lock action from the HUD status pill.
   */
  public requestCameraLock(): void {
    const st = useAppStore.getState();
    if (!this.isGameplayCaptureAllowed(st)) return;
    this.input.requestPointerLock(st.settings.pointerLockMode === 'manual');
  }

  public cycleCameraDistance(): void {
    const st = useAppStore.getState();
    if (st.paused || st.activeTerminal || st.completionSummary) return;
    const dist = this.camera.cycleDistancePreset();
    const label =
      dist <= 6 ? 'Close' : dist <= 10.5 ? 'Medium' : dist <= 14.5 ? 'Far' : 'Wide';
    st.pushToast({
      kind: 'info',
      title: `Camera Distance: ${label} (${dist.toFixed(1)}m)`,
    });
  }

  public resetCameraBehindPlayer(): void {
    const st = useAppStore.getState();
    if (!this.isGameplayCaptureAllowed(st)) return;
    this.camera.resetBehindActor(
      this.sim.player.yaw,
      this.sim.level.cameraPreset?.pitch ?? 0.42
    );
  }

  private syncKeyLabels(): void {
    const kb = useAppStore.getState().settings.keyBindings;
    this.sim.setKeyLabels(formatKeyCode(kb.interact), formatKeyCode(kb.grab));
  }

  private onVisibilityChange = (): void => {
    const hidden = document.hidden;
    this.clock.setPauseReason('tabHidden', hidden);
    if (hidden) {
      this.input.clearMovement();
    } else {
      this.lastRafTime = performance.now();
    }
  };

  private handleEscapeKey(): void {
    const st = useAppStore.getState();
    if (st.activeTerminal) {
      st.setActiveTerminal(null);
      return;
    }
    if (st.timelineEditorOpen) {
      this.closeTimelineEditor();
      return;
    }
    if (st.objectivesOpen) {
      st.setObjectivesOpen(false);
      return;
    }
    if (st.completionSummary) return;
    const nextPaused = !st.paused;
    if (nextPaused) {
      this.input.exitPointerLock();
      this.input.clearMovement();
    }
    st.setPaused(nextPaused);
  }

  public toggleTimelineEditor(): void {
    const st = useAppStore.getState();
    if (st.paused || st.activeTerminal || st.completionSummary) return;
    if (st.timelineEditorOpen) {
      this.closeTimelineEditor();
    } else {
      this.openTimelineEditor();
    }
  }

  public openTimelineEditor(): void {
    this.input.exitPointerLock();
    this.input.clearMovement();
    this.previewTick = this.sim.tick;
    useAppStore.getState().setScrubTick(this.previewTick);
    useAppStore.getState().setTimelineEditorOpen(true);
    this.syncTimelinesToStore();
    this.updateIsolatedPreview(this.previewTick);
    soundEngine.playUiClick();
  }

  public closeTimelineEditor(): void {
    this.previewSim = null;
    useAppStore.getState().setTimelineEditorOpen(false);
    // Re-sync live simulation cleanly (without disturbing live world tick!)
    this.sim.syncAfterimagesList();
    this.renderer.syncFromSimulation(this.sim, 0, true);
    this.lastRafTime = performance.now();
    soundEngine.playUiClick();
  }

  public scrubTimelineTo(tick: number): void {
    const clamped = Math.max(0, Math.min(this.sim.maxTicks, Math.round(tick)));
    this.previewTick = clamped;
    useAppStore.getState().setScrubTick(clamped);
    this.updateIsolatedPreview(clamped);
  }

  private updateIsolatedPreview(tick: number): void {
    const tls = this.sim.timelineManager.getCloned();
    this.previewSim = WorldSimulation.createIsolatedPreview(this.sim.level, tls, tick);
    this.renderer.syncFromSimulation(this.previewSim, 0, true);
  }

  // ---------- Timeline Editor Mutations (all wired to undo/redo + conflict scan) ----------

  private afterTimelineMutation(recordStat = true): void {
    if (recordStat) useAppStore.getState().recordTimelineEdit();
    this.sim.syncAfterimagesList();
    this.syncTimelinesToStore();
    if (useAppStore.getState().timelineEditorOpen) {
      this.updateIsolatedPreview(this.previewTick);
    }
  }

  public renameTimeline(id: string, name: string): void {
    if (this.sim.timelineManager.rename(id, name)) this.afterTimelineMutation(true);
  }

  public setTimelineColor(id: string, color: string): void {
    if (this.sim.timelineManager.setColor(id, color)) this.afterTimelineMutation(true);
  }

  public setTimelineEnabled(id: string, enabled: boolean): void {
    if (this.sim.timelineManager.setEnabled(id, enabled)) this.afterTimelineMutation(true);
  }

  public soloTimeline(id: string): void {
    if (this.sim.timelineManager.solo(id)) this.afterTimelineMutation(true);
  }

  public setTimelineDelay(id: string, delayTicks: number): void {
    if (this.sim.timelineManager.setDelayTicks(id, delayTicks)) this.afterTimelineMutation(true);
  }

  public nudgeTimelineDelay(id: string, deltaTicks: number): void {
    if (this.sim.timelineManager.nudgeDelay(id, deltaTicks)) this.afterTimelineMutation(true);
  }

  public setTimelineAfterEnd(id: string, behavior: 'hold' | 'vanish'): void {
    if (this.sim.timelineManager.setAfterEndBehavior(id, behavior)) this.afterTimelineMutation(true);
  }

  public restoreOriginalTiming(id?: string): void {
    if (this.sim.timelineManager.restoreOriginalTiming(id)) this.afterTimelineMutation(true);
  }

  public deleteTimeline(id: string): void {
    if (this.sim.timelineManager.remove(id)) this.afterTimelineMutation(true);
  }

  public replaceTimelineRecording(id: string): void {
    this.sim.armReplaceTimeline(id);
    this.closeTimelineEditor();
    this.sim.resetWorld(true);
    this.drainAV();
    const tl = this.sim.timelineManager.getById(id);
    useAppStore.getState().pushToast({
      kind: 'info',
      title: `Re-recording ${tl?.name ?? 'Timeline'}`,
      subtitle: 'Press R when finished to replace that timeline slot.',
    });
    this.pushHudNow();
  }

  public setTimelineGroup(id: string, groupId: TimelineGroupId): void {
    if (this.sim.timelineManager.setGroup(id, groupId)) this.afterTimelineMutation(true);
  }

  public setGroupEnabled(groupId: Exclude<TimelineGroupId, 'none'>, enabled: boolean): void {
    if (this.sim.timelineManager.setGroupEnabled(groupId, enabled)) this.afterTimelineMutation(true);
  }

  public nudgeGroupDelay(groupId: Exclude<TimelineGroupId, 'none'>, deltaTicks: number): void {
    if (this.sim.timelineManager.nudgeGroupDelay(groupId, deltaTicks)) this.afterTimelineMutation(true);
  }

  public undoTimeline(): void {
    if (this.sim.timelineManager.undo()) this.afterTimelineMutation(false);
  }

  public redoTimeline(): void {
    if (this.sim.timelineManager.redo()) this.afterTimelineMutation(false);
  }

  public applyEditorAndRestartLoop(): void {
    this.closeTimelineEditor();
    this.sim.discardLoopAndReset();
    this.startResetVisual(`LOOP ${String(this.sim.loopNumber).padStart(2, '0')} · SYNCED`);
    this.drainAV();
    this.pushHudNow();
  }

  // ---------- Loop Resets ----------

  public finishRecordingAndReset(): void {
    const st = useAppStore.getState();
    if (st.paused || st.timelineEditorOpen || st.completionSummary || this.resetTimer >= 0) return;

    this.input.vibrateGamepad(0.26, 110);
    const wasReplacing = this.sim.replacingTimelineId !== null;
    const prevCount = this.sim.timelineManager.getAll().length;
    const loopStats = this.sim.drainLoopStats();
    st.recordLoopStats(loopStats);

    if (this.sim.level.isInfiniteFactory) {
      st.recordInfiniteProgress(this.sim.infiniteTier, this.sim.infiniteScore);
    }

    const { saved, limitReached } = this.sim.finishLoopAndReset();
    // A loop reset (recording an Afterimage) is progression, never a failed attempt:
    // it never touches the Temporal Assistance attempt counter.
    this.runPeakAfterimages = Math.max(
      this.runPeakAfterimages,
      this.sim.timelineManager.getAll().length
    );
    if (limitReached) {
      st.pushToast({
        kind: 'warning',
        title: `Max Afterimages (${this.sim.maxAfterimages}) reached`,
        subtitle: 'Open Timeline Editor (Q) to delete or replace an existing timeline.',
      });
    } else if (saved) {
      st.recordAfterimageCreated(this.sim.timelineManager.getActiveCount());
      if (prevCount === 0 && !wasReplacing) {
        this.triggerAuraBeat('first_reset');
      }
    }

    const banner = saved
      ? wasReplacing
        ? `${saved.name.toUpperCase()} UPDATED · LOOP ${String(this.sim.loopNumber).padStart(2, '0')}`
        : `NEW TIMELINE: ${saved.name.toUpperCase()} · LOOP ${String(this.sim.loopNumber).padStart(2, '0')}`
      : `LOOP ${String(this.sim.loopNumber).padStart(2, '0')}`;

    this.startResetVisual(banner);
    this.drainAV();
    this.syncTimelinesToStore();
    this.pushHudNow();
  }

  public discardAndRetry(): void {
    const st = useAppStore.getState();
    if (st.paused || st.timelineEditorOpen || st.completionSummary || this.resetTimer >= 0) return;
    this.sim.discardLoopAndReset();
    st.recordDiscardAttempt();
    this.startResetVisual(`ATTEMPT DISCARDED · LOOP ${String(this.sim.loopNumber).padStart(2, '0')}`);
    this.drainAV();
    this.pushHudNow();
  }

  public restartEntireLevel(): void {
    this.creditGenuineAttempt();
    this.previewSim = null;
    const st = useAppStore.getState();
    st.setPaused(false);
    st.setTimelineEditorOpen(false);
    st.dismissCompletion();
    this.sim.restartLevelCompletely();
    const useUserZoom =
      Math.abs(st.settings.cameraZoom - DEFAULT_CAMERA_SETTINGS.cameraZoom) > 0.05;
    this.camera.reset(this.sim.level.spawn, {
      yaw: this.sim.level.cameraPreset?.yaw ?? 0,
      pitch: this.sim.level.cameraPreset?.pitch ?? 0.42,
      distance: useUserZoom
        ? st.settings.cameraZoom
        : (this.sim.level.cameraPreset?.distance ?? st.settings.cameraZoom),
    });
    this.runPeakAfterimages = 0;
    this.attemptCredited = false;
    this.startResetVisual('CHAMBER RESET · LOOP 01');
    this.drainAV();
    this.syncTimelinesToStore();
    this.pushHudNow();
  }

  /**
   * Counts the attempt that just ended toward the Temporal Assistance unlock.
   *
   * Rules (identical to `evaluateChamberAttempt`, which is the single source of truth):
   *  - campaign chambers only, never daily/paradox/sandbox/infinite/custom,
   *  - only when the player actually played (60 Hz ticks) and recorded at least one echo,
   *  - at most once per chamber run, so spamming Esc→Restart can never farm unlocks,
   *  - never on a completed chamber.
   */
  private creditGenuineAttempt(): void {
    if (this.attemptCredited) return;
    const st = useAppStore.getState();
    if (st.activeMode !== 'campaign') return;
    const level = this.sim.level;
    if (level.isCustom || level.isDaily || level.isSandbox || level.isInfiniteFactory) return;
    if (this.sim.completed) return;

    const afterimagesCreated = Math.max(
      this.runPeakAfterimages,
      this.sim.timelineManager.getAll().length
    );
    const ticksPlayed = Math.max(0, this.sim.tick);
    if (afterimagesCreated < 1 || ticksPlayed < 1) return;

    const outcome = st.recordChamberAttempt({
      levelId: level.id,
      afterimagesCreated,
      ticksPlayed,
      restarted: true,
    });
    if (outcome.counted) this.attemptCredited = true;
  }

  private startResetVisual(bannerText: string): void {
    const settings = useAppStore.getState().settings;
    const st = useAppStore.getState();
    if (settings.instantReset) {
      st.setResetBanner(bannerText);
      window.setTimeout(() => {
        if (useAppStore.getState().resetBanner === bannerText) {
          useAppStore.getState().setResetBanner(null);
        }
      }, 900);
      return;
    }

    const dur = settings.reducedMotion ? RESET_ANIM_DURATION_REDUCED : RESET_ANIM_DURATION;
    this.resetTimer = dur;
    this.clock.setPauseReason('resetting', true);
    st.setResetBanner(bannerText);
  }

  private syncTimelinesToStore(): void {
    const tls = this.sim.timelineManager.getCloned();
    const predictedConflicts = WorldSimulation.scanTimelineConflicts(this.sim.level, tls);
    useAppStore.getState().syncTimelineUi(
      tls,
      predictedConflicts,
      this.sim.timelineManager.canUndo,
      this.sim.timelineManager.canRedo
    );
  }

  private triggerAuraBeat(trigger: 'start' | 'first_reset' | 'door_open' | 'complete' | 'conflict'): void {
    const beats = this.sim.level.auraBeats;
    if (!beats) return;
    for (const b of beats) {
      if (b.trigger === trigger && !this.shownBeats.has(b.id)) {
        this.shownBeats.add(b.id);
        useAppStore.getState().showAura(b.speaker ?? 'AURA', b.text, 6600);
      }
    }
  }

  private drainAV(): void {
    const events = this.sim.drainAVEvents();
    for (const ev of events) {
      soundEngine.handleEvent(ev);
      this.renderer.triggerAVEffect(ev);
      if (ev.type === 'terminal_open' && ev.detail) {
        const term = this.sim.level.terminals.find((t) => t.id === ev.detail);
        if (term) {
          this.input.exitPointerLock();
          this.input.clearMovement();
          useAppStore.getState().setActiveTerminal(term);
        }
      } else if (ev.type === 'quota_up' && this.sim.infiniteTier > this.lastInfiniteTier) {
        this.lastInfiniteTier = this.sim.infiniteTier;
        useAppStore
          .getState()
          .recordInfiniteProgress(this.sim.infiniteTier, this.sim.infiniteScore);
      }
    }
  }

  private pushHudNow(): void {
    const snap = this.sim.getHudSnapshot(this.measuredFps);
    useAppStore.getState().setHud(snap);
    soundEngine.setActiveEchoCount(snap.activeAfterimages);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const settings = useAppStore.getState().settings;
    const rawDt = (now - this.lastRafTime) / 1000;

    // Optional frame-rate cap from accessibility/performance settings
    if (settings.fpsLimit > 0 && rawDt < 1 / settings.fpsLimit - 0.001) {
      return;
    }

    this.lastRafTime = now;
    const dt = Math.min(0.1, Math.max(0.0001, rawDt));

    // FPS tracking
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.measuredFps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    // Handle brief temporal reset animation timer
    if (this.resetTimer >= 0) {
      this.resetTimer -= dt;
      if (this.resetTimer <= 0) {
        this.resetTimer = -1;
        this.clock.setPauseReason('resetting', false);
        this.clock.clearAccumulator();
        window.setTimeout(() => {
          useAppStore.getState().setResetBanner(null);
        }, 550);
      }
    }

    // Poll native Gamepad (if connected) & consume camera look / zoom deltas by input source
    this.input.pollGamepad(dt);
    const look = this.input.consumeLookDelta();
    const appSt = useAppStore.getState();
    const allowCameraLook =
      this.isGameplayCaptureAllowed(appSt) || appSt.timelineEditorOpen;

    if (allowCameraLook) {
      if (look.mouseDx !== 0 || look.mouseDy !== 0) {
        this.camera.applyLookDelta(look.mouseDx, look.mouseDy, {
          sensitivityX: settings.cameraSensitivity,
          sensitivityY: settings.cameraVerticalSensitivity,
          invertX: settings.invertCameraX,
          invertY: settings.invertCameraY,
        });
      }
      if (look.touchDx !== 0 || look.touchDy !== 0) {
        this.camera.applyLookDelta(look.touchDx, look.touchDy, {
          sensitivityX: settings.touchSensitivity * 1.4,
          sensitivityY: settings.touchSensitivity * 1.15,
          invertX: settings.invertCameraX,
          invertY: settings.invertCameraY,
        });
      }
      if (look.padDx !== 0 || look.padDy !== 0) {
        this.camera.applyLookDelta(look.padDx, look.padDy, {
          sensitivityX: settings.cameraSensitivity,
          sensitivityY: settings.cameraVerticalSensitivity,
          invertX: settings.invertCameraX,
          invertY: settings.invertCameraY,
        });
      }
      if (look.wheel !== 0) {
        this.camera.applyZoomDelta(look.wheel);
      }
    }

    const editorOpen = appSt.timelineEditorOpen;

    // Advance authoritative 60 Hz simulation clock when active
    if (!this.clock.isPaused) {
      let expired = false;
      let completedNow = false;
      this.clock.advance(dt, () => {
        const tickInput = this.input.consumeTickInput(this.camera.yaw);
        const res = this.sim.step(tickInput);
        if (res.completedNow) completedNow = true;
        if (res.loopExpired) expired = true;
      });

      this.drainAV();

      if (completedNow) {
        this.input.vibrateGamepad(0.45, 220);
        this.input.exitPointerLock();
        this.input.clearMovement();
        this.triggerAuraBeat('complete');
        const st = useAppStore.getState();
        st.recordLoopStats(this.sim.drainLoopStats());
        void st.recordLevelCompleted({
          level: this.sim.level,
          mode: this.sim.mode,
          timelines: this.sim.timelineManager.getCloned(),
          finalRun: this.sim.winningRunRecording,
          timelinesUsed: this.sim.timelineManager.getActiveCount(),
          timeSeconds: this.sim.completionTick / SIM_HZ,
          secondsRemaining: (this.sim.maxTicks - this.sim.completionTick) / SIM_HZ,
          speedrunMs: this.sim.speedrunElapsedMs,
          conflicts: this.sim.conflicts.length,
        });
        this.pushHudNow();
      } else if (expired) {
        this.finishRecordingAndReset();
      }
    }

    // Sync Three.js scene with either isolated timeline scrub preview OR live simulation
    if (editorOpen && this.previewSim) {
      this.renderer.syncFromSimulation(this.previewSim, dt, true);
      this.camera.updateFollow(
        this.renderer.camera,
        { x: 0, y: 0, z: 0 },
        this.previewSim.colliders,
        dt,
        true
      );
    } else {
      this.renderer.syncFromSimulation(this.sim, dt, false);
      this.camera.updateFollow(
        this.renderer.camera,
        this.sim.player.position,
        this.sim.colliders,
        dt,
        false
      );
    }

    this.renderer.render();

    // Throttle React HUD state updates to ~15 Hz (never updating React every frame!)
    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.066) {
      this.hudAccumulator = 0;
      this.pushHudNow();
    }
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.storeUnsub?.();
    soundEngine.setActiveEchoCount(0);
    this.input.exitPointerLock();
    this.input.detach();
    this.renderer.dispose();
  }
}
