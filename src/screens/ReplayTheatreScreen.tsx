import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Circle,
  Eye,
  EyeOff,
  Film,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { ReplayTouchControls } from '@/components/TouchControls';
import { CameraController, type ReplayCameraMode } from '@/game/camera/cameraController';
import { FixedTimestepClock } from '@/game/core/clock';
import { SIM_HZ } from '@/game/core/constants';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { ActiveInputMode, LevelDefinition, SavedReplay } from '@/game/core/types';
import { InputManager, detectInitialInputMode } from '@/game/input/inputManager';
import { getCampaignLevelById } from '@/game/levels/campaignLevels';
import {
  INFINITE_FACTORY_LEVEL,
  MENU_SHOWCASE_LEVEL,
  PARADOX_LEVELS,
  SANDBOX_LEVEL,
  createMenuShowcaseTimelines,
} from '@/game/levels/specialLevels';
import { SceneRenderer } from '@/game/rendering/sceneRenderer';
import { useAppStore } from '@/state/useAppStore';

function resolveReplayLevel(replay: SavedReplay): LevelDefinition {
  if (replay.customLevel) return replay.customLevel;
  const camp = getCampaignLevelById(replay.levelId);
  if (camp) return camp;
  const px = PARADOX_LEVELS.find((l) => l.id === replay.levelId);
  if (px) return px;
  if (replay.levelId === SANDBOX_LEVEL.id) return SANDBOX_LEVEL;
  if (replay.levelId === INFINITE_FACTORY_LEVEL.id) return INFINITE_FACTORY_LEVEL;
  return MENU_SHOWCASE_LEVEL;
}

const SPEEDS = [0.25, 0.5, 1, 2] as const;

export function ReplayTheatreScreen() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const transportRef = useRef<HTMLDivElement | null>(null);

  const activeReplay = useAppStore((s) => s.activeReplay);
  const savedReplays = useAppStore((s) => s.savedReplays);
  const settings = useAppStore((s) => s.settings);
  const openReplay = useAppStore((s) => s.openReplay);
  const deleteReplay = useAppStore((s) => s.deleteReplay);
  const setScreen = useAppStore((s) => s.setScreen);
  const pushToast = useAppStore((s) => s.pushToast);

  const replay: SavedReplay = activeReplay ?? {
    id: 'demo_chronos_atrium',
    levelId: MENU_SHOWCASE_LEVEL.id,
    levelName: 'Chronos Grand Atrium (Showcase)',
    worldId: 'vault',
    mode: 'replay',
    timelines: createMenuShowcaseTimelines(),
    durationTicks: MENU_SHOWCASE_LEVEL.loopSeconds * SIM_HZ,
    timelinesUsed: 5,
    timeSeconds: 24,
    stars: 3,
    savedAt: Date.now(),
    customLevel: MENU_SHOWCASE_LEVEL,
  };

  const [camMode, setCamMode] = useState<ReplayCameraMode>('orbit');
  const [speed, setSpeed] = useState<number>(1);
  const [playing, setPlaying] = useState(true);
  const [currentTick, setCurrentTick] = useState(0);
  const [followIdx, setFollowIdx] = useState(0);
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [listOpen, setListOpen] = useState(false);
  const [recordingWebm, setRecordingWebm] = useState(false);
  const [activeInputMode, setActiveInputMode] = useState<ActiveInputMode>(() =>
    detectInitialInputMode()
  );
  const [inputReady, setInputReady] = useState<InputManager | null>(null);
  const [hasCamOffset, setHasCamOffset] = useState(false);
  const [barHeights, setBarHeights] = useState({ top: 64, bottom: 102 });

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const simRef = useRef<WorldSimulation | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const camRef = useRef<CameraController | null>(null);
  const inputRef = useRef<InputManager | null>(null);
  const stateRef = useRef({ camMode, speed, playing, followIdx });
  stateRef.current = { camMode, speed, playing, followIdx };

  const maxTicks = Math.max(60, replay.durationTicks);
  const showTouch = settings.alwaysShowTouchControls || activeInputMode === 'touch';

  // Keep global hybrid touch/mouse detection active even when WebGL is unavailable
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        setActiveInputMode('touch');
      } else if (e.pointerType === 'mouse') {
        setActiveInputMode('mouse');
      }
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // Dynamically measure top bar & bottom transport bar so the virtual joystick & look pad never overlap
  useEffect(() => {
    const measure = () => {
      const topH = topBarRef.current?.getBoundingClientRect().height ?? 64;
      const bottomH = transportRef.current?.getBoundingClientRect().height ?? 102;
      setBarHeights((prev) =>
        Math.abs(prev.top - topH) < 1 && Math.abs(prev.bottom - bottomH) < 1
          ? prev
          : { top: topH, bottom: bottomH }
      );
    };
    measure();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      if (topBarRef.current) ro.observe(topBarRef.current);
      if (transportRef.current) ro.observe(transportRef.current);
    }
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('orientationchange', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [replay.id, replay.timelines.length, camMode, showTouch]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const level = resolveReplayLevel(replay);
    const { settings: initSettings, save } = useAppStore.getState();

    let renderer: SceneRenderer | null = null;
    let input: InputManager | null = null;
    let rafId = 0;

    setHiddenIds({});
    setCurrentTick(0);
    setHasCamOffset(false);

    try {
      const sim = new WorldSimulation(level, {
        mode: 'replay',
        replayOnly: true,
        initialTimelines: replay.timelines,
      });
      simRef.current = sim;

      renderer = new SceneRenderer(el, initSettings, save.equipped);
      renderer.buildLevel(level);
      rendererRef.current = renderer;

      const cam = new CameraController();
      cam.setSmoothing(initSettings.cameraSmoothing);
      cam.applyFov(renderer.camera, initSettings.cameraFov);
      cam.reset(level.spawn, { yaw: 0, pitch: 0.45, distance: 11 });
      camRef.current = cam;

      input = new InputManager();
      input.setBindings(initSettings.keyBindings);
      input.configurePointer({
        pointerLockMode: 'off',
        mouseDragMode: 'both',
        captureAllowed: true,
      });
      input.attach(renderer.renderer.domElement, {
        onControlStateChange: (_status, mode) => {
          setActiveInputMode(mode);
        },
        onCameraReset: () => {
          cam.resetReplayOffset(stateRef.current.camMode === 'orbit');
          setHasCamOffset(false);
        },
      });
      inputRef.current = input;
      setInputReady(input);

      const clock = new FixedTimestepClock();
      const idle = createIdleInput();
      let last = performance.now();
      let elapsed = 0;
      let uiAcc = 0;
      let lastOffsetFlag = false;

      const loop = (now: number) => {
        rafId = requestAnimationFrame(loop);
        const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
        last = now;
        elapsed += dt;

        const liveSettings = useAppStore.getState().settings;
        cam.setSmoothing(liveSettings.cameraSmoothing);
        cam.applyFov(renderer!.camera, liveSettings.cameraFov);
        input!.setBindings(liveSettings.keyBindings);
        input!.pollGamepad(dt);

        const { camMode: cm, speed: sp, playing: pl, followIdx: fi } = stateRef.current;
        const look = input!.consumeLookDelta();
        let didManualLook = false;

        if (look.mouseDx !== 0 || look.mouseDy !== 0) {
          cam.applyLookDelta(look.mouseDx, look.mouseDy, {
            sensitivityX: liveSettings.cameraSensitivity,
            sensitivityY: liveSettings.cameraVerticalSensitivity,
            invertX: liveSettings.invertCameraX,
            invertY: liveSettings.invertCameraY,
          });
          didManualLook = true;
        }
        if (look.touchDx !== 0 || look.touchDy !== 0) {
          cam.applyLookDelta(look.touchDx, look.touchDy, {
            sensitivityX: liveSettings.touchSensitivity * 1.4,
            sensitivityY: liveSettings.touchSensitivity * 1.15,
            invertX: liveSettings.invertCameraX,
            invertY: liveSettings.invertCameraY,
          });
          didManualLook = true;
        }
        if (look.padDx !== 0 || look.padDy !== 0) {
          cam.applyLookDelta(look.padDx, look.padDy, {
            sensitivityX: liveSettings.cameraSensitivity,
            sensitivityY: liveSettings.cameraVerticalSensitivity,
            invertX: liveSettings.invertCameraX,
            invertY: liveSettings.invertCameraY,
          });
          didManualLook = true;
        }
        if (didManualLook && cm === 'orbit') {
          cam.markOrbitUserControlled();
        }
        if (look.wheel !== 0) {
          cam.applyReplayZoomDelta(look.wheel, cm);
        }

        // Simulation runs strictly on idle input in replayOnly mode — spectator camera/joystick NEVER modifies timelines or puzzle state
        if (pl && simRef.current) {
          clock.advance(
            dt,
            () => {
              const active = simRef.current!;
              active.step(idle);
              for (const ev of active.drainAVEvents()) {
                renderer?.triggerAVEffect(ev);
              }
              if (active.tick >= maxTicks) {
                active.resetWorld(true);
              }
            },
            sp
          );
        }

        const active = simRef.current!;
        const actors = Array.from(active.afterimages.values()).filter((a) => a.visible);
        const focus = actors.length > 0 ? actors[fi % actors.length].position : null;

        renderer!.syncFromSimulation(active, pl ? dt * sp : 0, !pl);
        cam.updateReplayCamera(
          renderer!.camera,
          cm,
          { x: 0, y: 0, z: 0 },
          focus,
          active.colliders,
          elapsed,
          dt,
          input!.getFreeCamMove()
        );
        renderer!.render();

        uiAcc += dt;
        if (uiAcc >= 0.08) {
          uiAcc = 0;
          setCurrentTick(active.tick);
          const nextOffset = cm !== 'free' && cam.hasReplayOffset();
          if (nextOffset !== lastOffsetFlag) {
            lastOffsetFlag = nextOffset;
            setHasCamOffset(nextOffset);
          }
        }
      };

      rafId = requestAnimationFrame(loop);
    } catch {
      // ignore webgl error in headless environments
    }

    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (rafId) cancelAnimationFrame(rafId);
      input?.detach();
      renderer?.dispose();
      simRef.current = null;
      rendererRef.current = null;
      camRef.current = null;
      inputRef.current = null;
      setInputReady(null);
    };
  }, [replay.id, maxTicks]);

  // Pause direct canvas orbit/zoom while the Saved Replays drawer is open
  useEffect(() => {
    inputRef.current?.configurePointer({
      captureAllowed: !listOpen,
      allowDragWhenUncapturable: false,
    });
  }, [listOpen]);

  const selectCamMode = useCallback((nextMode: ReplayCameraMode) => {
    setCamMode(nextMode);
    camRef.current?.prepareReplayMode(nextMode, rendererRef.current?.camera, nextMode !== 'free');
    if (nextMode !== 'free') {
      setHasCamOffset(false);
    }
  }, []);

  const handleRecenter = useCallback(() => {
    camRef.current?.resetReplayOffset(stateRef.current.camMode === 'orbit');
    setHasCamOffset(false);
  }, []);

  const scrubTo = (tick: number) => {
    const level = resolveReplayLevel(replay);
    const tls = replay.timelines.map((t) => ({ ...t, enabled: !hiddenIds[t.id] }));
    const preview = WorldSimulation.createIsolatedPreview(level, tls, tick);
    simRef.current = preview;
    rendererRef.current?.syncFromSimulation(preview, 0, true);
    setCurrentTick(tick);
  };

  const toggleWebmRecording = () => {
    if (recordingWebm && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingWebm(false);
      return;
    }
    const canvas = rendererRef.current?.renderer.domElement;
    if (
      !canvas ||
      typeof canvas.captureStream !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      pushToast({
        kind: 'warning',
        title: 'WebM export unavailable',
        subtitle: 'Your browser does not support canvas MediaRecorder capture.',
      });
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (!mimeType) {
      pushToast({
        kind: 'warning',
        title: 'WebM codec unsupported',
        subtitle: 'No WebM MediaRecorder codec available in this browser.',
      });
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const mr = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `afterimage-${replay.levelName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        chunksRef.current = [];
        pushToast({ kind: 'info', title: 'Exported WebM replay video!' });
      };
      mr.start(250);
      recorderRef.current = mr;
      setRecordingWebm(true);
      setPlaying(true);
      pushToast({ kind: 'info', title: 'Recording WebM replay…', subtitle: 'Click Stop & Save when finished.' });
    } catch {
      pushToast({ kind: 'warning', title: 'Could not start WebM capture.' });
    }
  };

  const toggleTimelineVis = (id: string) => {
    const next = { ...hiddenIds, [id]: !hiddenIds[id] };
    setHiddenIds(next);
    if (simRef.current) {
      simRef.current.timelineManager.setEnabled(id, !next[id]);
      simRef.current.syncAfterimagesList();
    }
  };

  return (
    <div className="app-root" data-testid="replay-theatre">
      <div ref={hostRef} className="canvas-layer" />

      {/* Top Bar */}
      <div ref={topBarRef} className="replay-topbar">
        <div className="glass-panel replay-title-card">
          <button className="btn btn-secondary btn-xs" onClick={() => setScreen('menu')}>
            <ArrowLeft size={14} /> Menu
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="tag" style={{ fontSize: '0.6rem' }}>REPLAY THEATRE</div>
            <div className="replay-level-name">{replay.levelName}</div>
          </div>
        </div>

        <div className="glass-panel replay-controls-card">
          <Camera size={14} color="var(--cyan)" style={{ flexShrink: 0 }} />
          {(['orbit', 'isometric', 'third_person', 'free'] as ReplayCameraMode[]).map((m) => (
            <button
              key={m}
              className={`btn btn-xs ${camMode === m ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => selectCamMode(m)}
              data-testid={`btn-cam-${m}`}
            >
              {m === 'third_person' ? '3rd Person' : m === 'isometric' ? 'Isometric' : m === 'free' ? 'Free Cam' : 'Orbit'}
            </button>
          ))}
          {camMode === 'third_person' && replay.timelines.length > 1 && (
            <button
              className="btn btn-secondary btn-xs"
              onClick={() => {
                setFollowIdx((i) => (i + 1) % replay.timelines.length);
                camRef.current?.resetReplayOffset(false);
                setHasCamOffset(false);
              }}
            >
              Target T{(followIdx % replay.timelines.length) + 1}
            </button>
          )}
          <button
            className={`btn btn-xs ${recordingWebm ? 'btn-danger' : 'btn-secondary'}`}
            onClick={toggleWebmRecording}
            title="Capture live canvas playback to a local .webm video"
            data-testid="btn-export-webm"
          >
            {recordingWebm ? <Square size={12} fill="currentColor" /> : <Circle size={12} color="#F43F5E" fill="#F43F5E" />}
            {recordingWebm ? 'Stop & Save' : 'Export WebM'}
          </button>
          <button
            className="btn btn-secondary btn-xs"
            onClick={() => setListOpen(!listOpen)}
          >
            <Film size={13} /> Saved ({savedReplays.length})
          </button>
        </div>
      </div>

      {/* Multi-touch Mobile & Tablet Spectator Controls (reuses shared campaign VirtualJoystick & TouchCameraPad) */}
      {showTouch && (
        <ReplayTouchControls
          input={inputReady}
          camMode={camMode}
          touchInputActive={activeInputMode === 'touch'}
          lookPadDisabled={listOpen}
          topClearancePx={barHeights.top}
          bottomClearancePx={barHeights.bottom}
          hasOffset={hasCamOffset}
          onRecenter={handleRecenter}
        />
      )}

      {/* Saved Replays Drawer */}
      {listOpen && (
        <div
          className="glass-panel replay-drawer"
          style={{
            top: `calc(max(12px, env(safe-area-inset-top)) + ${Math.round(barHeights.top)}px + 8px)`,
          }}
        >
          <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 8 }}>
            Saved Recordings (IndexedDB)
          </strong>
          {savedReplays.length === 0 ? (
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Complete any puzzle to automatically store its genuine multi-Afterimage recording here! Currently showing the Chronos Atrium showcase.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {savedReplays.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '7px 9px',
                    borderRadius: 8,
                    background: r.id === replay.id ? 'rgba(34,211,238,0.16)' : 'rgba(244,247,251,0.05)',
                  }}
                >
                  <button
                    style={{ textAlign: 'left', flex: 1 }}
                    onClick={() => {
                      openReplay(r);
                      setListOpen(false);
                    }}
                  >
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{r.levelName}</div>
                    <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                      {r.timelinesUsed}T · {r.timeSeconds.toFixed(1)}s · {r.stars}★
                    </div>
                  </button>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => void deleteReplay(r.id)}
                    aria-label="Delete replay"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bottom Cinematic Transport Bar */}
      <div
        ref={transportRef}
        className="glass-panel replay-transport"
        data-testid="replay-transport"
      >
        <div className="replay-transport-row">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              className="btn btn-primary btn-xs"
              onClick={() => setPlaying(!playing)}
              data-testid="btn-replay-play"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              className="btn btn-secondary btn-xs"
              onClick={() => scrubTo(0)}
              title="Restart replay"
              aria-label="Restart replay"
            >
              <RotateCcw size={13} />
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={maxTicks}
            value={currentTick}
            onChange={(e) => {
              setPlaying(false);
              scrubTo(Number(e.target.value));
            }}
            className="replay-scrubber"
            aria-label="Scrub replay timeline"
          />

          <span className="mono replay-timecode">
            {(currentTick / SIM_HZ).toFixed(1)}s / {(maxTicks / SIM_HZ).toFixed(1)}s
          </span>

          <div className="replay-speed-group">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                className={`btn btn-xs mono ${speed === sp ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {/* Timeline visibility pills */}
        <div className="replay-echo-row">
          <span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>Echoes:</span>
          {replay.timelines.map((tl) => {
            const visible = !hiddenIds[tl.id];
            return (
              <button
                key={tl.id}
                className="echo-chip"
                onClick={() => toggleTimelineVis(tl.id)}
                style={{
                  borderColor: visible ? tl.color : 'rgba(255,255,255,0.1)',
                  opacity: visible ? 1 : 0.35,
                  flexShrink: 0,
                }}
              >
                {visible ? <Eye size={11} color={tl.color} /> : <EyeOff size={11} />}
                {tl.name}
              </button>
            );
          })}
          {camMode === 'free' && (
            <span className="replay-cam-hint">
              {showTouch
                ? 'Free Cam: Joystick fly · Up/Down height · Drag look · Pinch zoom'
                : 'Free Cam: WASD fly · Space/Shift up-down · Drag look · Scroll zoom'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
