import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Coins,
  Film,
  HelpCircle,
  Home,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TemporalAssistancePill } from '@/components/TemporalAssistancePill';
import { TimelineEditor } from '@/components/TimelineEditor';
import { TouchControls } from '@/components/TouchControls';
import { PATTERN_GLYPHS } from '@/game/core/constants';
import { GameEngineController } from '@/game/core/engineController';
import type { ActiveInputMode, CameraControlStatus } from '@/game/core/types';
import { detectInitialInputMode } from '@/game/input/inputManager';
import { useAppStore } from '@/state/useAppStore';
import { formatKeyCode, formatStopwatchMs, formatTimer } from '@/utils/math';

export function GameplayScreen() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<GameEngineController | null>(null);
  const [ctrlReady, setCtrlReady] = useState<GameEngineController | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraControlStatus>('click_to_lock');
  const [activeInputMode, setActiveInputMode] = useState<ActiveInputMode>(() =>
    detectInitialInputMode()
  );

  const activeLevel = useAppStore((s) => s.activeLevel);
  const activeMode = useAppStore((s) => s.activeMode);
  const hud = useAppStore((s) => s.hud);
  const paused = useAppStore((s) => s.paused);
  const setPaused = useAppStore((s) => s.setPaused);
  const timelineEditorOpen = useAppStore((s) => s.timelineEditorOpen);
  const objectivesOpen = useAppStore((s) => s.objectivesOpen);
  const setObjectivesOpen = useAppStore((s) => s.setObjectivesOpen);
  const hintsRevealed = useAppStore((s) => s.hintsRevealed);
  const revealNextHint = useAppStore((s) => s.revealNextHint);
  const activeTerminal = useAppStore((s) => s.activeTerminal);
  const setActiveTerminal = useAppStore((s) => s.setActiveTerminal);
  const completion = useAppStore((s) => s.completionSummary);
  const resetBanner = useAppStore((s) => s.resetBanner);
  const timelines = useAppStore((s) => s.timelines);
  const settings = useAppStore((s) => s.settings);
  const toggleMute = useAppStore((s) => s.toggleMute);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);
  const savedReplays = useAppStore((s) => s.savedReplays);
  const openReplay = useAppStore((s) => s.openReplay);
  const openAssistance = useAppStore((s) => s.openAssistance);
  const assistanceOpen = useAppStore((s) => s.assistanceOpen);
  const closeAssistance = useAppStore((s) => s.closeAssistance);
  const chamberProgress = useAppStore((s) => s.save.levelProgress[activeLevel.id]);
  const assistanceUnlocked =
    Boolean(chamberProgress?.assistanceUnlocked) ||
    (chamberProgress?.attempts ?? 0) >= 5;
  const isCampaignChamber =
    activeMode === 'campaign' &&
    !activeLevel.isCustom &&
    !activeLevel.isDaily &&
    !activeLevel.isSandbox &&
    !activeLevel.isInfiniteFactory;

  const showTouch = settings.alwaysShowTouchControls || activeInputMode === 'touch';

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    setWebglFailed(false);

    let ctrl: GameEngineController | null = null;
    try {
      ctrl = new GameEngineController(el, activeLevel, activeMode, {
        onCameraStateChange: (status, mode) => {
          setCameraStatus(status);
          setActiveInputMode(mode);
        },
      });
      ctrlRef.current = ctrl;
      setCtrlReady(ctrl);
    } catch {
      setWebglFailed(true);
    }

    return () => {
      ctrl?.dispose();
      ctrlRef.current = null;
      setCtrlReady(null);
    };
  }, [activeLevel, activeMode]);

  const dragModeLabel =
    settings.mouseDragMode === 'right'
      ? 'RIGHT-CLICK DRAG'
      : settings.mouseDragMode === 'left'
        ? 'LEFT-CLICK DRAG'
        : 'LEFT / RIGHT DRAG';

  const overlayOpen =
    paused ||
    timelineEditorOpen ||
    objectivesOpen ||
    assistanceOpen ||
    activeTerminal !== null ||
    completion !== null;

  const kb = settings.keyBindings;
  const timerPct = hud ? Math.max(0, Math.min(100, (hud.secondsRemaining / activeLevel.loopSeconds) * 100)) : 100;
  const urgent = (hud?.secondsRemaining ?? 60) <= 10;

  return (
    <div className="app-root" data-testid="gameplay-screen">
      {/* Live 3D Three.js WebGL Viewport */}
      <div ref={hostRef} className="canvas-layer" />

      {webglFailed && (
        <div className="webgl-fallback">
          <h2>WebGL Context Unavailable</h2>
          <p style={{ maxWidth: 420, color: 'var(--text-muted)' }}>
            AFTERIMAGE requires hardware or software WebGL rendering. Enable WebGL in your browser settings and reload.
          </p>
          <button className="btn btn-primary" onClick={() => setScreen('menu')}>
            Return to Main Menu
          </button>
        </div>
      )}

      {/* Temporal Reset Notification Banner */}
      {resetBanner && <div className="reset-banner">{resetBanner}</div>}

      {/* Clean Minimal Gameplay HUD */}
      {!webglFailed && (
        <div className="hud-layer">
          {/* Top Row */}
          <div className="hud-top">
            {/* Subtle Temporal Assistance attempt indicator (campaign chambers only) */}
            <div style={{ marginBottom: 6 }}>
              <TemporalAssistancePill />
            </div>
            {/* Level & Objective Pill */}
            <div className="glass-panel hud-level-pill hud-interactive">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                <span className="tag" style={{ fontSize: '0.62rem' }}>
                  {activeMode === 'speedrun'
                    ? 'SPEEDRUN'
                    : activeMode === 'daily'
                      ? 'DAILY LOOP'
                      : activeMode === 'paradox'
                        ? 'PARADOX'
                        : activeLevel.number
                          ? `LVL ${String(activeLevel.number).padStart(2, '0')}`
                          : activeMode.toUpperCase()}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                  {activeLevel.worldName}
                </span>
              </div>
              <div style={{ fontSize: '0.96rem', fontWeight: 700 }}>{activeLevel.name}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--cyan)', marginTop: 2 }}>
                {hud?.objectiveProgressText ?? activeLevel.objective}
              </div>

              {/* Active Afterimage Indicators */}
              {timelines.length > 0 && (
                <div className="hud-echo-strip">
                  {timelines.map((tl) => (
                    <span
                      key={tl.id}
                      className="echo-chip"
                      style={{
                        borderColor: tl.enabled ? tl.color : 'rgba(255,255,255,0.1)',
                        opacity: tl.enabled ? 1 : 0.4,
                      }}
                    >
                      <span style={{ color: tl.color }}>
                        {settings.colorIndependentIndicators ? PATTERN_GLYPHS[tl.shape] : '●'}
                      </span>
                      T{tl.order}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Center Countdown Timer */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div className="glass-panel hud-timer-box" data-testid="hud-timer">
                <div
                  className="mono"
                  style={{
                    fontSize: '0.66rem',
                    letterSpacing: '0.18em',
                    color: hud?.replacingTimelineId ? 'var(--gold)' : 'var(--text-dim)',
                    marginBottom: 2,
                  }}
                >
                  {hud?.replacingTimelineId
                    ? 'REPLACING SLOT'
                    : `LOOP ${String(hud?.loopNumber ?? 1).padStart(2, '0')} · ${hud?.activeAfterimages ?? 0} ECHO${(hud?.activeAfterimages ?? 0) === 1 ? '' : 'ES'}`}
                </div>
                <div className={`hud-timer-value mono ${urgent ? 'urgent' : ''}`}>
                  {formatTimer(hud?.secondsRemaining ?? activeLevel.loopSeconds)}
                </div>
                <div className="hud-timer-bar">
                  <div
                    className="hud-timer-fill"
                    style={{
                      width: `${timerPct}%`,
                      background: urgent
                        ? 'var(--danger)'
                        : hud?.exitUnlocked
                          ? 'var(--emerald)'
                          : undefined,
                    }}
                  />
                </div>
              </div>

              {activeMode === 'speedrun' && hud && (
                <div className="glass-pill mono" style={{ padding: '3px 12px', fontSize: '0.76rem', color: 'var(--gold)' }}>
                  RUN {formatStopwatchMs(hud.speedrunElapsedMs)}
                </div>
              )}

              {hud && hud.conflictCount > 0 && (
                <button
                  className="glass-pill hud-interactive"
                  onClick={() => ctrlRef.current?.openTimelineEditor()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 12px',
                    fontSize: '0.72rem',
                    color: '#FECDD3',
                    borderColor: 'var(--danger)',
                  }}
                >
                  <AlertTriangle size={13} />
                  {hud.conflictCount} Conflict{hud.conflictCount > 1 ? 's' : ''} · Inspect (Q)
                </button>
              )}

              <div className="portrait-hint">
                <Smartphone size={12} /> Landscape recommended
              </div>

              {/* Contextual Mouse Look / Pointer Lock / Drag Fallback Indicator */}
              {!overlayOpen && activeInputMode !== 'touch' && (
                <button
                  type="button"
                  data-testid="camera-status-pill"
                  className={`glass-pill camera-status-pill ${cameraStatus === 'locked' ? 'locked' : 'hud-interactive'}`}
                  onClick={() => {
                    if (cameraStatus === 'click_to_lock' || cameraStatus === 'drag_manual') {
                      ctrlRef.current?.requestCameraLock();
                    }
                  }}
                  title={
                    cameraStatus === 'locked'
                      ? 'Press Escape to release cursor and pause'
                      : cameraStatus === 'click_to_lock'
                        ? 'Click anywhere in the 3D view for free 360° mouse look'
                        : cameraStatus === 'drag_manual'
                          ? 'Drag to rotate camera, or click here to lock cursor'
                          : 'Pointer lock inactive — drag mouse to orbit camera'
                  }
                >
                  <MousePointerClick size={11} />
                  {cameraStatus === 'locked'
                    ? 'ESC TO RELEASE CURSOR'
                    : cameraStatus === 'click_to_lock'
                      ? 'CLICK TO CONTROL CAMERA'
                      : cameraStatus === 'drag_manual'
                        ? `${dragModeLabel} · CLICK TO LOCK`
                        : cameraStatus === 'drag_only'
                          ? `DRAG MODE · ${dragModeLabel}`
                          : `FALLBACK · ${dragModeLabel}`}
                </button>
              )}
            </div>

            {/* Right Quick Action Cluster */}
            <div className="hud-actions-right hud-interactive">
              {settings.showFps && hud && (
                <span className="glass-pill mono" style={{ padding: '6px 10px', fontSize: '0.72rem', color: 'var(--emerald)' }}>
                  {hud.fps} FPS
                </span>
              )}
              <button
                className="glass-pill btn btn-sm"
                onClick={() => ctrlRef.current?.finishRecordingAndReset()}
                title={`Finish Recording & Reset (${formatKeyCode(kb.reset)})`}
                data-testid="btn-finish-reset"
                style={{ borderColor: 'rgba(34,211,238,0.48)', color: 'var(--cyan)' }}
              >
                <RotateCw size={14} /> Reset
              </button>
              <button
                className="glass-pill btn btn-icon"
                onClick={() => ctrlRef.current?.discardAndRetry()}
                title={`Discard Attempt & Retry (${formatKeyCode(kb.discard)})`}
                aria-label="Discard Attempt"
              >
                <Trash2 size={15} />
              </button>
              <button
                className="glass-pill btn btn-sm"
                onClick={() => ctrlRef.current?.toggleTimelineEditor()}
                title={`Timeline Editor (${formatKeyCode(kb.timeline)})`}
                data-testid="btn-timeline-editor"
              >
                <SlidersHorizontal size={14} /> Timeline
              </button>
              <button
                className="glass-pill btn btn-icon"
                onClick={() => setObjectivesOpen(!objectivesOpen)}
                title="Objectives & Hints (Tab)"
                aria-label="Objectives and Hints"
              >
                <HelpCircle size={16} />
              </button>
              <button
                className="glass-pill btn btn-icon"
                onClick={toggleMute}
                title="Mute / Unmute (M)"
                aria-label="Mute toggle"
              >
                {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <button
                className="glass-pill btn btn-icon"
                onClick={() => setPaused(!paused)}
                title="Pause (Esc)"
                aria-label="Pause"
                data-testid="btn-pause"
              >
                <Pause size={15} />
              </button>
            </div>
          </div>

          {/* Bottom Row: Prompts & Key Legend */}
          {!timelineEditorOpen && (
            <div className="hud-bottom">
              {hud?.exitUnlocked && !activeLevel.isSandbox && !activeLevel.isInfiniteFactory && (
                <div className="tag tag-emerald" style={{ padding: '5px 14px', fontSize: '0.74rem' }}>
                  ✦ Exit Portal Unlocked — Step Inside!
                </div>
              )}

              {hud?.prompt && (
                <div className="interact-prompt">
                  <span className="key-cap">{hud.prompt.keyLabel}</span>
                  <span>{hud.prompt.label}</span>
                </div>
              )}

              {activeInputMode !== 'touch' && (
                <div className="glass-pill hud-key-bar hud-interactive">
                  <span><span className="key-cap key-cap-muted">WASD</span> Move</span>
                  <span><span className="key-cap key-cap-muted">SPACE</span> Jump</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.interact)}</span> Interact</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.grab)}</span> Grab</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.reset)}</span> Reset</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.discard)}</span> Discard</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.timeline)}</span> Timeline</span>
                  <span><span className="key-cap key-cap-muted">{formatKeyCode(kb.cameraDistance ?? 'KeyV')}</span> Zoom</span>
                  <span><span className="key-cap key-cap-muted">MMB</span> Center</span>
                  <button
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--cyan)', fontSize: '0.72rem' }}
                    onClick={() => ctrlRef.current?.requestCameraLock()}
                    title="Lock mouse cursor or drag to rotate camera (Scroll to zoom)"
                  >
                    <MousePointerClick size={12} /> {cameraStatus === 'locked' ? 'Mouse Locked' : 'Lock Camera'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Multi-touch Mobile & Tablet Controls */}
      {showTouch && !timelineEditorOpen && !paused && !activeTerminal && !completion && (
        <TouchControls controller={ctrlReady} touchInputActive={activeInputMode === 'touch'} />
      )}

      {/* Advanced NLE Timeline Editor Dock (Q) */}
      {timelineEditorOpen && <TimelineEditor controller={ctrlReady} />}

      {/* Objectives & Optional Hints Drawer (Tab) */}
      {objectivesOpen && !paused && !completion && (
        <div className="modal-backdrop" onClick={() => setObjectivesOpen(false)}>
          <div className="glass-panel modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <span className="tag">{activeLevel.worldName}</span>
                <h2 style={{ margin: '6px 0 0' }}>{activeLevel.name}</h2>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setObjectivesOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: 'var(--text-main)', lineHeight: 1.55 }}>{activeLevel.objective}</p>
            {activeLevel.optionalObjective && (
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', fontSize: '0.84rem', color: 'var(--gold)', marginBottom: 14 }}>
                ★ Optional: {activeLevel.optionalObjective}
              </div>
            )}
            <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginBottom: 16 }}>
              3★ Target: ≤ {activeLevel.parTimelines} Afterimage{activeLevel.parTimelines === 1 ? '' : 's'} · 2★: ≤ {activeLevel.maxTimelinesTwoStar}
            </div>

            {activeLevel.hints.length > 0 && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: '0.86rem' }}>Optional Hints ({hintsRevealed}/{activeLevel.hints.length})</strong>
                  {hintsRevealed < activeLevel.hints.length && (
                    <button className="btn btn-secondary btn-xs" onClick={revealNextHint}>
                      Reveal Hint
                    </button>
                  )}
                </div>
                {activeLevel.hints.slice(0, hintsRevealed).map((h, i) => (
                  <p key={i} style={{ fontSize: '0.84rem', color: 'var(--text-muted)', padding: '8px 10px', background: 'rgba(244,247,251,0.05)', borderRadius: 8, margin: '6px 0' }}>
                    {i + 1}. {h}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Holographic Lore Terminal Reader */}
      {activeTerminal && (
        <div className="modal-backdrop" onClick={() => setActiveTerminal(null)}>
          <div className="glass-panel modal-card" style={{ borderColor: 'var(--cyan)' }} onClick={(e) => e.stopPropagation()}>
            <div className="mono" style={{ fontSize: '0.72rem', letterSpacing: '0.2em', color: 'var(--cyan)' }}>
              CHRONOS ARCHIVE // {activeTerminal.code}
            </div>
            <h2 style={{ margin: '6px 0 2px' }}>{activeTerminal.title}</h2>
            <div style={{ fontSize: '0.78rem', color: 'var(--lavender)', marginBottom: 16 }}>
              {activeTerminal.speaker}
            </div>
            {activeTerminal.lines.map((line, i) => (
              <p key={i} style={{ lineHeight: 1.65, color: 'var(--porcelain)', fontSize: '0.93rem' }}>
                {line}
              </p>
            ))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
              <button className="btn btn-primary" onClick={() => setActiveTerminal(null)}>
                Close Terminal (Esc)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Menu */}
      {paused && !completion && (
        <div className="modal-backdrop" data-testid="pause-modal">
          <div className="glass-panel modal-card" style={{ maxWidth: 380, textAlign: 'center' }}>
            <span className="tag">SIMULATION PAUSED</span>
            <h2 style={{ margin: '10px 0 4px' }}>{activeLevel.name}</h2>
            <p style={{ margin: '0 0 20px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Timer and Afterimage playback remain locked in sync.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn btn-primary"
                data-testid="btn-resume"
                onClick={() => {
                  if (ctrlRef.current) {
                    ctrlRef.current.resumeWithPointerLock();
                  } else {
                    setPaused(false);
                  }
                }}
              >
                <Play size={16} /> Resume
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setPaused(false);
                  ctrlRef.current?.openTimelineEditor();
                }}
              >
                <SlidersHorizontal size={16} /> Timeline Editor
              </button>
              {isCampaignChamber && (
                <button
                  className="btn btn-secondary"
                  data-testid="btn-open-assistance"
                  onClick={() => {
                    closeAssistance();
                    openAssistance();
                  }}
                  style={{
                    borderColor: 'rgba(139,92,246,0.5)',
                    color: '#C4B5FD',
                  }}
                >
                  <Sparkles size={16} /> Temporal Assistance
                  {!assistanceUnlocked && (
                    <span style={{ fontSize: '0.7rem', opacity: 0.75 }}>
                      ({Math.min(chamberProgress?.attempts ?? 0, 5)}/5)
                    </span>
                  )}
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => ctrlRef.current?.restartEntireLevel()}
              >
                <RotateCcw size={16} /> Restart Chamber (Clear Echoes)
              </button>
              <button className="btn btn-secondary" onClick={() => setScreen('settings')}>
                <Settings size={16} /> Settings
              </button>
              <button className="btn btn-ghost" onClick={() => setScreen('menu')}>
                <Home size={16} /> Return to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Complete Summary Modal */}
      {completion && (
        <div className="modal-backdrop" data-testid="completion-modal">
          <div className="glass-panel modal-card" style={{ textAlign: 'center', borderColor: 'var(--emerald)' }}>
            <span className="tag tag-emerald">LOOP SYNCHRONIZED</span>
            <h2 style={{ margin: '10px 0 4px', fontSize: '1.7rem' }}>{completion.level.name}</h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {completion.isNewBest ? '✦ New Local Personal Best!' : 'Chamber Cleared'}
            </p>

            {/* Star Rating */}
            <div className="star-row" style={{ gap: 10, marginBottom: 18 }}>
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  size={34}
                  color={n <= completion.stars ? '#FBBF24' : '#334155'}
                  fill={n <= completion.stars ? '#FBBF24' : 'none'}
                />
              ))}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 8,
                marginBottom: 16,
              }}
            >
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(244,247,251,0.06)' }}>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>TIMELINES</div>
                <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--cyan)' }}>
                  {completion.timelinesUsed}
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(244,247,251,0.06)' }}>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>LOOP TIME</div>
                <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                  {completion.timeSeconds.toFixed(1)}s
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'rgba(244,247,251,0.06)' }}>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>CONFLICTS</div>
                <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: completion.conflicts === 0 ? 'var(--emerald)' : 'var(--danger)' }}>
                  {completion.conflicts}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 22 }}>
              <span className="coin-badge mono">
                <Coins size={14} /> +{completion.coinsEarned}
              </span>
              <span className="tag tag-violet mono">+{completion.xpEarned} XP</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {completion.completedChapterId === 'ch_2' && (
                <button
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(90deg, #F59E0B, #A855F7)',
                    color: '#090612',
                    fontWeight: 800,
                  }}
                  onClick={() => useAppStore.getState().openChapterCompleteCinematic('ch_2')}
                >
                  Continue · Chapter II Cinematic <ArrowRight size={16} />
                </button>
              )}
              {completion.nextLevel && (
                <button
                  className="btn btn-primary"
                  onClick={() => startLevel(completion.nextLevel!, 'campaign', true)}
                >
                  Next: {completion.nextLevel.name} <ArrowRight size={16} />
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => {
                  const rep = savedReplays.find((r) => r.id === completion.replayId);
                  if (rep) openReplay(rep);
                }}
              >
                <Film size={16} /> Watch in Replay Theatre
              </button>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => ctrlRef.current?.restartEntireLevel()}
                >
                  <RotateCcw size={14} /> Replay
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setScreen(activeMode === 'campaign' ? 'campaign' : 'menu')}
                >
                  <Home size={14} /> Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
