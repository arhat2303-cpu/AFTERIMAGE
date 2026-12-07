import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flag,
  Gauge,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { ReplayTouchControls } from '@/components/TouchControls';
import { CameraController, type ReplayCameraMode } from '@/game/camera/cameraController';
import { FixedTimestepClock } from '@/game/core/clock';
import { SIM_HZ } from '@/game/core/constants';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import type { ActiveInputMode, TimelineRecording } from '@/game/core/types';
import { getGuideDemonstration } from '@/game/assistance/guideRegistry';
import { isChamberGuideSupported } from '@/game/assistance/assistanceEngine';
import { InputManager, detectInitialInputMode } from '@/game/input/inputManager';
import { getCampaignLevelById } from '@/game/levels/campaignLevels';
import { SceneRenderer } from '@/game/rendering/sceneRenderer';
import { soundEngine } from '@/game/audio/soundEngine';
import { useAppStore } from '@/state/useAppStore';

/**
 * ECHO GUIDE — golden-holographic interactive solution player.
 *
 * Reuses the Replay Theatre architecture (isolated replay-only WorldSimulation, spectator
 * camera, ghost rigs) without modifying it:
 *  - the simulation runs strictly on idle input, so the spectator joystick / camera can
 *    never alter recorded timelines, Afterimages, or puzzle state,
 *  - scrubbing swaps in `WorldSimulation.createIsolatedPreview(level, timelines, tick)`,
 *  - staged steps reveal loops progressively and frame their authored targets.
 *
 * Watching the guide NEVER auto-completes or modifies the player's chamber.
 */

const SPEEDS = [0.25, 0.5, 1, 2] as const;
const CAM_MODES: ReplayCameraMode[] = ['orbit', 'isometric', 'third_person', 'free'];

function enabledTimelines(all: TimelineRecording[], revealCount: number): TimelineRecording[] {
  return all.slice(0, Math.max(1, revealCount)).map((tl, i) => ({
    ...tl,
    order: i + 1,
    enabled: true,
  }));
}

export function EchoGuideScreen() {
  const levelId = useAppStore((s) => s.activeGuideLevelId);
  const closeGuide = useAppStore((s) => s.closeEchoGuide);
  const markGuideWatched = useAppStore((s) => s.markGuideWatched);
  const settings = useAppStore((s) => s.settings);
  const save = useAppStore((s) => s.save);
  const pushToast = useAppStore((s) => s.pushToast);

  const level = levelId ? getCampaignLevelById(levelId) : undefined;
  const demo = levelId ? getGuideDemonstration(levelId) : null;
  const supported = levelId ? isChamberGuideSupported(levelId) : false;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const transportRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const camRef = useRef<CameraController | null>(null);
  const simRef = useRef<WorldSimulation | null>(null);
  const inputRef = useRef<InputManager | null>(null);

  const [stageIndex, setStageIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [currentTick, setCurrentTick] = useState(0);
  const [camMode, setCamMode] = useState<ReplayCameraMode>('orbit');
  const [activeInputMode, setActiveInputMode] = useState<ActiveInputMode>(() =>
    detectInitialInputMode()
  );
  const [hasCamOffset, setHasCamOffset] = useState(false);
  const [barHeights, setBarHeights] = useState({ top: 70, bottom: 128 });

  const maxTicks = Math.max(60, demo?.durationTicks ?? 60);
  const stage = demo?.stages[Math.min(stageIndex, (demo?.stages.length ?? 1) - 1)];
  const showTouch = settings.alwaysShowTouchControls || activeInputMode === 'touch';

  const ref = useRef({ stageIndex, playing, speed, camMode });
  ref.current = { stageIndex, playing, speed, camMode };

  // ---- Mark guide watched once on open (permanent access + achievement bookkeeping) ----
  const watchedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!levelId || watchedRef.current === levelId) return;
    watchedRef.current = levelId;
    const assist = save.chamberAssistance?.[levelId];
    if (assist?.guideOwned && !assist.guideWatched) {
      markGuideWatched(levelId, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelId]);

  // ---- Responsive bar clearance measurement ----
  useEffect(() => {
    const measure = () => {
      const topH = topBarRef.current?.getBoundingClientRect().height ?? 70;
      const bottomH = transportRef.current?.getBoundingClientRect().height ?? 128;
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
  }, [showTouch, stageIndex]);

  // ---- Hybrid input detection (kept active even if WebGL is unavailable) ----
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') setActiveInputMode('touch');
      else if (e.pointerType === 'mouse') setActiveInputMode('mouse');
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  // ---- Scene lifecycle ----
  const buildScene = useCallback(() => {
    const el = hostRef.current;
    if (!el || !level || !demo) return () => undefined;
    const { settings: initSettings, save: initSave } = useAppStore.getState();
    let renderer: SceneRenderer | null = null;
    let input: InputManager | null = null;
    let rafId = 0;

    try {
      const tls = enabledTimelines(demo.timelines, demo.stages[0]?.revealCount ?? 1);
      const sim = new WorldSimulation(level, {
        mode: 'replay',
        replayOnly: true,
        initialTimelines: tls,
      });
      simRef.current = sim;

      renderer = new SceneRenderer(el, initSettings, initSave.equipped);
      renderer.buildLevel(level);
      rendererRef.current = renderer;

      const cam = new CameraController();
      cam.setSmoothing(initSettings.cameraSmoothing);
      cam.applyFov(renderer.camera, initSettings.cameraFov);
      cam.reset(level.spawn, { yaw: 0.5, pitch: 0.5, distance: 12 });
      camRef.current = cam;

      input = new InputManager();
      input.setBindings(initSettings.keyBindings);
      input.configurePointer({ pointerLockMode: 'off', mouseDragMode: 'both', captureAllowed: true });
      input.attach(renderer.renderer.domElement, {
        onControlStateChange: (_status, mode) => setActiveInputMode(mode),
        onCameraReset: () => {
          cam.resetReplayOffset(ref.current.camMode === 'orbit');
          setHasCamOffset(false);
        },
      });
      inputRef.current = input;

      const clock = new FixedTimestepClock();
      const idle = createIdleInput();
      let last = performance.now();
      let elapsed = 0;
      let uiAcc = 0;

      const loop = (now: number) => {
        rafId = requestAnimationFrame(loop);
        const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
        last = now;
        elapsed += dt;

        const live = useAppStore.getState().settings;
        cam.setSmoothing(live.cameraSmoothing);
        cam.applyFov(renderer!.camera, live.cameraFov);
        input!.setBindings(live.keyBindings);
        input!.pollGamepad(dt);

        const { playing: pl, speed: sp, camMode: cm } = ref.current;
        const look = input!.consumeLookDelta();
        let didManualLook = false;
        if (look.mouseDx !== 0 || look.mouseDy !== 0) {
          cam.applyLookDelta(look.mouseDx, look.mouseDy, {
            sensitivityX: live.cameraSensitivity,
            sensitivityY: live.cameraVerticalSensitivity,
            invertX: live.invertCameraX,
            invertY: live.invertCameraY,
          });
          didManualLook = true;
        }
        if (look.touchDx !== 0 || look.touchDy !== 0) {
          cam.applyLookDelta(look.touchDx, look.touchDy, {
            sensitivityX: live.touchSensitivity * 1.4,
            sensitivityY: live.touchSensitivity * 1.15,
            invertX: live.invertCameraX,
            invertY: live.invertCameraY,
          });
          didManualLook = true;
        }
        if (look.padDx !== 0 || look.padDy !== 0) {
          cam.applyLookDelta(look.padDx, look.padDy, {
            sensitivityX: live.cameraSensitivity,
            sensitivityY: live.cameraVerticalSensitivity,
            invertX: live.invertCameraX,
            invertY: live.invertCameraY,
          });
          didManualLook = true;
        }
        if (didManualLook && cm === 'orbit') cam.markOrbitUserControlled();
        if (look.wheel !== 0) cam.applyReplayZoomDelta(look.wheel, cm);

        // Strictly idle input: spectator controls can never touch timelines or puzzle state.
        if (pl && simRef.current) {
          clock.advance(
            dt,
            () => {
              const active = simRef.current!;
              active.step(idle);
              for (const ev of active.drainAVEvents()) renderer?.triggerAVEffect(ev);
              if (active.tick >= maxTicks) {
                active.resetWorld(true);
              }
            },
            sp
          );
        }

        const active = simRef.current!;
        const actors = Array.from(active.afterimages.values()).filter((a) => a.visible);
        const focus = actors.length > 0 ? actors[0].position : null;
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
          setHasCamOffset((prev) => (prev === nextOffset ? prev : nextOffset));
        }
      };
      rafId = requestAnimationFrame(loop);
    } catch {
      // WebGL unavailable (headless tests) — UI still renders and is fully testable.
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      input?.detach();
      renderer?.dispose();
      simRef.current = null;
      rendererRef.current = null;
      camRef.current = null;
      inputRef.current = null;
    };
  }, [level, demo, maxTicks]);

  useEffect(() => {
    const dispose = buildScene();
    return dispose;
  }, [buildScene]);

  // ---- Stage switching: reveal loops progressively + recenter on the stage target ----
  const applyStage = useCallback(
    (nextIndex: number, restart = true) => {
      if (!level || !demo) return;
      const idx = Math.max(0, Math.min(demo.stages.length - 1, nextIndex));
      setStageIndex(idx);
      const st = demo.stages[idx];
      const tls = enabledTimelines(demo.timelines, st.revealCount);
      const sim = new WorldSimulation(level, {
        mode: 'replay',
        replayOnly: true,
        initialTimelines: tls,
      });
      simRef.current = sim;
      const tick = restart ? 0 : Math.min(currentTick, maxTicks);
      if (tick > 0) {
        simRef.current = WorldSimulation.createIsolatedPreview(level, tls, tick);
      }
      rendererRef.current?.syncFromSimulation(simRef.current!, 0, true);
      setCurrentTick(tick);
      setPlaying(true);
      if (st.camera && camRef.current) {
        camRef.current.reset(st.focus, {
          yaw: st.camera.yaw,
          pitch: st.camera.pitch,
          distance: st.camera.distance,
        });
      }
      soundEngine.playGuideStep();
      markGuideWatched(level.id, idx);
    },
    [level, demo, currentTick, maxTicks, markGuideWatched]
  );

  const scrubTo = useCallback(
    (tick: number) => {
      if (!level || !demo) return;
      const st = demo.stages[Math.min(stageIndex, demo.stages.length - 1)];
      const tls = enabledTimelines(demo.timelines, st.revealCount);
      const clamped = Math.max(0, Math.min(maxTicks, Math.round(tick)));
      const preview = WorldSimulation.createIsolatedPreview(level, tls, clamped);
      simRef.current = preview;
      rendererRef.current?.syncFromSimulation(preview, 0, true);
      setCurrentTick(clamped);
      setPlaying(false);
    },
    [level, demo, stageIndex, maxTicks]
  );

  const restart = () => {
    setPlaying(true);
    scrubTo(0);
    setPlaying(true);
  };

  const selectCamMode = (nextMode: ReplayCameraMode) => {
    setCamMode(nextMode);
    camRef.current?.prepareReplayMode(nextMode, rendererRef.current?.camera, nextMode !== 'free');
    if (nextMode !== 'free') setHasCamOffset(false);
  };

  const handleExit = () => {
    closeGuide();
  };

  if (!levelId) return null;

  if (!level || !demo || !supported) {
    return (
      <div className="screen-shell" style={{ padding: 40, textAlign: 'center' }}>
        <h2>Echo Guide unavailable</h2>
        <p style={{ color: 'var(--text-muted)' }}>
          No verified solution is published for this chamber yet — guides are only sold once a
          demonstration has been proven to clear it.
        </p>
        <button className="btn btn-primary" onClick={handleExit}>
          <ArrowLeft size={16} /> Return
        </button>
      </div>
    );
  }

  const totalStages = demo.stages.length;
  const progressPct = Math.min(100, (currentTick / maxTicks) * 100);

  return (
    <div
      className="screen-shell echo-guide-screen"
      data-testid="echo-guide-screen"
      style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#04060E' }}
    >
      <div
        ref={hostRef}
        style={{ position: 'absolute', inset: 0 }}
        aria-label={`Echo Guide for ${level.name}`}
      />

      {/* Golden holographic vignette */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 50% 60%, rgba(245,196,81,0.10), transparent 58%), linear-gradient(180deg, rgba(4,6,14,0.86), transparent 26%, transparent 68%, rgba(4,6,14,0.92))',
        }}
      />

      {/* ---- Top bar ---- */}
      <div
        ref={topBarRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          padding: 'calc(10px + env(safe-area-inset-top)) 14px 10px',
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexWrap: 'wrap',
          zIndex: 3,
        }}
      >
        <button
          className="btn btn-ghost btn-sm"
          onClick={handleExit}
          data-testid="echo-guide-exit"
          aria-label="Exit Echo Guide"
        >
          <ArrowLeft size={16} /> Exit Guide
        </button>
        <span className="tag" style={{ borderColor: 'rgba(245,196,81,0.6)', color: '#F5C451' }}>
          <Sparkles size={12} /> ECHO GUIDE · {level.name.toUpperCase()}
        </span>
        <span
          className="glass-pill"
          style={{ fontSize: '0.75rem', padding: '4px 10px', color: '#FDE68A' }}
        >
          <Layers size={13} /> {demo.timelinesUsed} verified loop
          {demo.timelinesUsed === 1 ? '' : 's'} · step {stageIndex + 1}/{totalStages}
        </span>
        <span style={{ flex: 1 }} />
        {CAM_MODES.map((m) => (
          <button
            key={m}
            className={`btn btn-sm ${camMode === m ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => selectCamMode(m)}
            data-testid={`echo-guide-cam-${m}`}
            aria-pressed={camMode === m}
            style={{ padding: '5px 10px', fontSize: '0.72rem' }}
          >
            {m === 'third_person' ? 'follow' : m}
          </button>
        ))}
      </div>

      {/* ---- Right stage rail ---- */}
      <div
        style={{
          position: 'absolute',
          right: 12,
          top: barHeights.top + 16,
          bottom: barHeights.bottom + 90,
          width: 'min(300px, 34vw)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          zIndex: 2,
          overflowY: 'auto',
          paddingRight: 2,
        }}
        data-testid="echo-guide-stages"
      >
        {demo.stages.map((s, i) => {
          const activeStage = i === stageIndex;
          return (
            <button
              key={s.id}
              onClick={() => applyStage(i)}
              data-testid={`echo-guide-stage-${i}`}
              aria-current={activeStage}
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: 12,
                border: `1px solid ${activeStage ? 'rgba(245,196,81,0.75)' : 'rgba(255,255,255,0.10)'}`,
                background: activeStage ? 'rgba(245,196,81,0.14)' : 'rgba(8,12,22,0.66)',
                color: activeStage ? '#FDE68A' : 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '0.78rem',
                lineHeight: 1.35,
                backdropFilter: 'blur(8px)',
              }}
            >
              <strong style={{ display: 'block', color: activeStage ? '#F5C451' : '#CBD5E1' }}>
                {i + 1}. {s.title}
              </strong>
              <span style={{ opacity: activeStage ? 1 : 0.6 }}>
                Loop {s.loop} · reveals {s.revealCount}/{demo.timelines.length}
              </span>
              {activeStage && (
                <span style={{ display: 'block', marginTop: 6, opacity: 0.92 }}>{s.detail}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* ---- Bottom transport ---- */}
      <div
        ref={transportRef}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '8px 14px calc(10px + env(safe-area-inset-bottom))',
          background: 'linear-gradient(180deg, transparent, rgba(4,6,14,0.94) 26%)',
          zIndex: 3,
        }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary btn-icon"
            onClick={() => setPlaying((p) => !p)}
            data-testid="echo-guide-playpause"
            aria-label={playing ? 'Pause guide' : 'Play guide'}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            className="btn btn-secondary btn-icon"
            onClick={restart}
            data-testid="echo-guide-restart"
            aria-label="Restart guide"
          >
            <RotateCcw size={16} />
          </button>
          <button
            className="btn btn-secondary btn-icon"
            onClick={() => applyStage(stageIndex - 1)}
            disabled={stageIndex <= 0}
            data-testid="echo-guide-prev"
            aria-label="Previous step"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="btn btn-secondary btn-icon"
            onClick={() => applyStage(stageIndex + 1)}
            disabled={stageIndex >= totalStages - 1}
            data-testid="echo-guide-next"
            aria-label="Next step"
          >
            <ChevronRight size={16} />
          </button>
          <span className="glass-pill" style={{ fontSize: '0.72rem', padding: '4px 10px' }}>
            <Gauge size={13} /> {(currentTick / SIM_HZ).toFixed(1)}s /{' '}
            {(maxTicks / SIM_HZ).toFixed(1)}s
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            {SPEEDS.map((s) => (
              <button
                key={s}
                className={`btn btn-sm ${speed === s ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSpeed(s)}
                data-testid={`echo-guide-speed-${s}`}
                aria-pressed={speed === s}
                style={{ padding: '3px 8px', fontSize: '0.7rem' }}
              >
                {s}×
              </button>
            ))}
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => selectCamMode('orbit')}
            aria-label="Recenter camera"
            data-testid="echo-guide-recenter"
            style={{ display: hasCamOffset ? 'inline-flex' : 'none' }}
          >
            <Camera size={14} /> Recenter
          </button>
        </div>

        {/* Scrubbing */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', width: 42 }}>
            {Math.round(progressPct)}%
          </span>
          <input
            type="range"
            min={0}
            max={maxTicks}
            step={1}
            value={Math.min(currentTick, maxTicks)}
            onChange={(e) => scrubTo(Number(e.target.value))}
            data-testid="echo-guide-scrub"
            aria-label="Scrub guide timeline"
            style={{ flex: 1, accentColor: '#F5C451' }}
          />
        </div>

        {/* Highlighted targets + never-auto-complete disclosure */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
            marginTop: 8,
            fontSize: '0.7rem',
            color: 'var(--text-muted)',
          }}
        >
          <span style={{ color: '#67E8F9' }}>
            <Flag size={12} /> Targets: {stage?.targets.join(' · ')}
          </span>
          <span style={{ flex: 1 }} />
          <span data-testid="echo-guide-disclosure">
            <Eye size={12} /> Spectator only — watching never completes or modifies your chamber.
          </span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              pushToast({
                kind: 'info',
                title: 'Guide progress saved',
                subtitle: 'Permanent access — reopen from the pause menu any time.',
              });
            }}
            data-testid="echo-guide-close-x"
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {showTouch && (
        <ReplayTouchControls
          input={inputRef.current}
          camMode={camMode}
          bottomClearancePx={barHeights.bottom + 76}
          topClearancePx={barHeights.top + 8}
          hasOffset={hasCamOffset}
          onRecenter={() => selectCamMode('orbit')}
        />
      )}
    </div>
  );
}
