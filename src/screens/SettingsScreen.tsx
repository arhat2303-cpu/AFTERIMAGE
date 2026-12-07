import { useEffect, useState } from 'react';
import {
  Loader2,

  ArrowLeft,
  Download,
  Film,
  Maximize2,
  RotateCcw,
  Trash2,
  Upload,

} from 'lucide-react';
import { PlayerAvatar, SyncStatusBadge } from '@/components/SyncStatusBadge';
import type {
  GraphicsPreset,
  KeyBindings,
  MouseDragMode,
  PointerLockMode,
} from '@/game/core/types';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  exportSaveJson,
  importSaveJson,
} from '@/storage/saveSystem';
import { formatKeyCode } from '@/utils/math';

const BINDING_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'forward', label: 'Move Forward' },
  { key: 'backward', label: 'Move Backward' },
  { key: 'left', label: 'Move Left' },
  { key: 'right', label: 'Move Right' },
  { key: 'jump', label: 'Jump' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'interact', label: 'Interact / Switch' },
  { key: 'grab', label: 'Grab / Drop' },
  { key: 'timeline', label: 'Timeline Editor' },
  { key: 'reset', label: 'Finish Recording & Reset' },
  { key: 'discard', label: 'Discard & Retry' },
  { key: 'objectives', label: 'Objectives & Hints' },
  { key: 'mute', label: 'Mute Audio' },
  { key: 'cameraDistance', label: 'Cycle Camera Distance' },
];

export function SettingsScreen() {
  const settings = useAppStore((s) => s.settings);
  const save = useAppStore((s) => s.save);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setGraphicsPreset = useAppStore((s) => s.setGraphicsPreset);
  const importFullSave = useAppStore((s) => s.importFullSave);
  const resetAllSaveData = useAppStore((s) => s.resetAllSaveData);
  const replayCinematic = useAppStore((s) => s.replayCinematic);
  const setScreen = useAppStore((s) => s.setScreen);
  const pushToast = useAppStore((s) => s.pushToast);

  const accountUser = useAccountStore((s) => s.user);
  const syncStatus = useAccountStore((s) => s.syncStatus);
  const accountInitialized = useAccountStore((s) => s.initialized);
  const accountInitializing = useAccountStore((s) => s.initializing);
  const pendingCount = useAccountStore((s) => s.pendingCount);
  const openAuthModal = useAccountStore((s) => s.openAuthModal);
  const openProfileModal = useAccountStore((s) => s.openProfileModal);
  const syncNow = useAccountStore((s) => s.syncNow);

  const [listeningKey, setListeningKey] = useState<keyof KeyBindings | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!listeningKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.code === 'Escape') {
        setListeningKey(null);
        return;
      }
      updateSettings({
        keyBindings: {
          ...settings.keyBindings,
          [listeningKey]: e.code,
        },
      });
      setListeningKey(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listeningKey, settings.keyBindings, updateSettings]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      pushToast({ kind: 'info', title: 'Fullscreen not permitted in this browser context.' });
    }
  };

  const handleExportSave = () => {
    const text = exportSaveJson(save, settings);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `afterimage-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ kind: 'info', title: 'Save backup exported.' });
  };

  const handleImportSave = async (file: File) => {
    const text = await file.text();
    const res = importSaveJson(text);
    if (!res.ok) {
      pushToast({ kind: 'warning', title: 'Import failed', subtitle: res.error });
      return;
    }
    importFullSave(res.save, res.settings);
  };

  const Toggle = ({
    value,
    onChange,
    testId,
  }: {
    value: boolean;
    onChange: (v: boolean) => void;
    testId?: string;
  }) => (
    <button
      role="switch"
      aria-checked={value}
      data-testid={testId}
      className={`toggle-switch ${value ? 'on' : ''}`}
      onClick={() => onChange(!value)}
    />
  );

  return (
    <div className="subscreen" data-testid="settings-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <h1 className="subscreen-title">Settings &amp; Accessibility</h1>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => void toggleFullscreen()}>
          <Maximize2 size={14} /> Fullscreen
        </button>
      </header>

      <div className="subscreen-body">
        <div className="content-max" style={{ maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* GlitchWorks Account & Cloud Sync */}
          <section className="glass-panel" style={{ padding: 20 }} data-testid="settings-account-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {accountUser ? (
                  <PlayerAvatar
                    displayName={accountUser.displayName}
                    avatarUrl={accountUser.avatarUrl}
                    avatarColor={accountUser.avatarColor}
                    size={38}
                  />
                ) : (
                  <span className="gw-badge" aria-hidden="true">GW</span>
                )}
                <div>
                  <h2 style={{ margin: 0, fontSize: '0.98rem', color: 'var(--cyan-electric)' }}>
                    {accountUser ? accountUser.displayName : 'GlitchWorks Account'}
                  </h2>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {accountUser
                      ? `${accountUser.email} · ${accountUser.walletBalance.toLocaleString()} GC universal wallet`
                      : 'Sign in to sync your chambers, cosmetics, scores, and GlitchCoins across devices.'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <SyncStatusBadge status={syncStatus} pendingCount={pendingCount} compact />
                {accountUser ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => void syncNow()}
                      disabled={syncStatus === 'syncing' || syncStatus === 'offline'}
                    >
                      Sync Now
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={openProfileModal}
                    >
                      Manage Account
                    </button>
                  </>
                ) : !accountInitialized || accountInitializing ? (
                  <span className="tag mono" aria-live="polite" data-testid="btn-sign-in-restoring">
                    <Loader2 size={12} className="gw-spin" /> Restoring session…
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-xs"
                    onClick={() => openAuthModal('signin')}
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Graphics & Performance */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1rem', color: 'var(--cyan)' }}>
              Graphics &amp; Performance
            </h2>
            <div className="setting-row">
              <span>Graphics Preset</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                  <button
                    key={p}
                    className={`btn btn-xs ${settings.graphicsPreset === p ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setGraphicsPreset(p)}
                    style={{ textTransform: 'capitalize' }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <span>Resolution Scale ({Math.round(settings.resolutionScale * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0.5}
                max={1.5}
                step={0.05}
                value={settings.resolutionScale}
                onChange={(e) => updateSettings({ resolutionScale: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Dynamic Shadows</span>
              <Toggle value={settings.shadows} onChange={(v) => updateSettings({ shadows: v })} />
            </div>
            <div className="setting-row">
              <span>Subtle Bloom Post-Processing (Off when Reduced Flashing is on)</span>
              <Toggle
                value={settings.postProcessing}
                onChange={(v) => updateSettings({ postProcessing: v })}
                testId="toggle-post-processing"
              />
            </div>
            <div className="setting-row">
              <span>Particle Density ({Math.round(settings.particleDensity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0}
                max={1}
                step={0.05}
                value={settings.particleDensity}
                onChange={(e) => updateSettings({ particleDensity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Frame-Rate Limit</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {([0, 30, 60, 120] as const).map((cap) => (
                  <button
                    key={cap}
                    className={`btn btn-xs mono ${settings.fpsLimit === cap ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => updateSettings({ fpsLimit: cap })}
                  >
                    {cap === 0 ? 'Auto' : `${cap}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <span>Show FPS Counter</span>
              <Toggle
                value={settings.showFps}
                onChange={(v) => updateSettings({ showFps: v })}
                testId="toggle-fps"
              />
            </div>
          </section>

          {/* Audio */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1rem', color: 'var(--cyan)' }}>Audio</h2>
            <div className="setting-row">
              <span>Mute All Audio</span>
              <Toggle value={settings.muted} onChange={(v) => updateSettings({ muted: v })} />
            </div>
            <div className="setting-row">
              <span>Master Volume ({Math.round(settings.masterVolume * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0}
                max={1}
                step={0.02}
                value={settings.masterVolume}
                onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Ambient Music Volume ({Math.round(settings.musicVolume * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0}
                max={1}
                step={0.02}
                value={settings.musicVolume}
                onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Sound Effects Volume ({Math.round(settings.sfxVolume * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0}
                max={1}
                step={0.02}
                value={settings.sfxVolume}
                onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
              />
            </div>
          </section>

          {/* Camera, Afterimages & Touch */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--cyan)' }}>
                Camera, Afterimages &amp; Touch
              </h2>
              <button
                className="btn btn-secondary btn-xs"
                data-testid="btn-reset-camera-settings"
                onClick={() => {
                  updateSettings({ ...DEFAULT_CAMERA_SETTINGS });
                  pushToast({ kind: 'info', title: 'Camera settings restored to defaults.' });
                }}
              >
                <RotateCcw size={12} /> Reset Camera
              </button>
            </div>
            <div className="setting-row">
              <span>Mouse Sensitivity ({Math.round(settings.cameraSensitivity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                data-testid="slider-mouse-sensitivity"
                min={0.1}
                max={2.0}
                step={0.05}
                value={settings.cameraSensitivity}
                onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Vertical Sensitivity ({Math.round(settings.cameraVerticalSensitivity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                data-testid="slider-vertical-sensitivity"
                min={0.1}
                max={2.0}
                step={0.05}
                value={settings.cameraVerticalSensitivity}
                onChange={(e) => updateSettings({ cameraVerticalSensitivity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Invert Horizontal Axis</span>
              <Toggle
                value={settings.invertCameraX}
                onChange={(v) => updateSettings({ invertCameraX: v })}
                testId="toggle-invert-x"
              />
            </div>
            <div className="setting-row">
              <span>Invert Vertical Axis</span>
              <Toggle
                value={settings.invertCameraY}
                onChange={(v) => updateSettings({ invertCameraY: v })}
                testId="toggle-invert-y"
              />
            </div>
            <div className="setting-row">
              <span>Camera Smoothing ({Math.round(settings.cameraSmoothing * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                data-testid="slider-camera-smoothing"
                min={0}
                max={1}
                step={0.05}
                value={settings.cameraSmoothing}
                onChange={(e) => updateSettings({ cameraSmoothing: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Camera Distance ({settings.cameraZoom.toFixed(1)}m)</span>
              <input
                type="range"
                className="range-input"
                data-testid="slider-camera-distance"
                min={3.0}
                max={18.0}
                step={0.2}
                value={settings.cameraZoom}
                onChange={(e) => updateSettings({ cameraZoom: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Field of View ({Math.round(settings.cameraFov)}°)</span>
              <input
                type="range"
                className="range-input"
                data-testid="slider-camera-fov"
                min={50}
                max={100}
                step={1}
                value={settings.cameraFov}
                onChange={(e) => updateSettings({ cameraFov: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Pointer Lock Mode</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'auto', label: 'Auto (Click)' },
                    { id: 'manual', label: 'Manual' },
                    { id: 'off', label: 'Off (Drag)' },
                  ] as Array<{ id: PointerLockMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    data-testid={`btn-pointer-lock-${m.id}`}
                    className={`btn btn-xs ${settings.pointerLockMode === m.id ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => updateSettings({ pointerLockMode: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <span>Mouse Drag Mode (Fallback / Unlocked)</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'right', label: 'Right Drag' },
                    { id: 'left', label: 'Left Drag' },
                    { id: 'both', label: 'Left & Right' },
                  ] as Array<{ id: MouseDragMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    data-testid={`btn-drag-mode-${m.id}`}
                    className={`btn btn-xs ${settings.mouseDragMode === m.id ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => updateSettings({ mouseDragMode: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <span>Touch Camera Sensitivity ({Math.round(settings.touchSensitivity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0.3}
                max={2.5}
                step={0.1}
                value={settings.touchSensitivity}
                onChange={(e) => updateSettings({ touchSensitivity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Afterimage Opacity ({Math.round(settings.afterimageOpacity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0.2}
                max={1}
                step={0.04}
                value={settings.afterimageOpacity}
                onChange={(e) => updateSettings({ afterimageOpacity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Touch Control Opacity ({Math.round(settings.controlOpacity * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0.25}
                max={1}
                step={0.05}
                value={settings.controlOpacity}
                onChange={(e) => updateSettings({ controlOpacity: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Virtual Joystick Size ({Math.round(settings.joystickSize * 100)}%)</span>
              <input
                type="range"
                className="range-input"
                min={0.75}
                max={1.35}
                step={0.05}
                value={settings.joystickSize}
                onChange={(e) => updateSettings({ joystickSize: Number(e.target.value) })}
              />
            </div>
            <div className="setting-row">
              <span>Always Show On-Screen Touch Controls</span>
              <Toggle
                value={settings.alwaysShowTouchControls}
                onChange={(v) => updateSettings({ alwaysShowTouchControls: v })}
              />
            </div>
          </section>

          {/* Accessibility */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1rem', color: 'var(--cyan)' }}>
              Accessibility
            </h2>
            <div className="setting-row">
              <span>Reduced Motion</span>
              <Toggle
                value={settings.reducedMotion}
                onChange={(v) => updateSettings({ reducedMotion: v })}
                testId="toggle-reduced-motion"
              />
            </div>
            <div className="setting-row">
              <span>Reduced Flashing</span>
              <Toggle
                value={settings.reducedFlashing}
                onChange={(v) => updateSettings({ reducedFlashing: v })}
              />
            </div>
            <div className="setting-row">
              <span>Instant Loop Reset (Skip Wave Pause)</span>
              <Toggle
                value={settings.instantReset}
                onChange={(v) => updateSettings({ instantReset: v })}
              />
            </div>
            <div className="setting-row">
              <span>Colour-Independent Afterimage Symbols</span>
              <Toggle
                value={settings.colorIndependentIndicators}
                onChange={(v) => updateSettings({ colorIndependentIndicators: v })}
              />
            </div>
            <div className="setting-row">
              <span>AURA Dialogue Subtitles</span>
              <Toggle
                value={settings.subtitles}
                onChange={(v) => updateSettings({ subtitles: v })}
              />
            </div>
          </section>

          {/* Key Rebinding */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1rem', color: 'var(--cyan)' }}>Key Bindings</h2>
              <button
                className="btn btn-secondary btn-xs"
                onClick={() => updateSettings({ keyBindings: { ...DEFAULT_KEY_BINDINGS } })}
              >
                <RotateCcw size={12} /> Restore Defaults
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
              {BINDING_LABELS.map((b) => (
                <div
                  key={b.key}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(244,247,251,0.04)',
                    fontSize: '0.82rem',
                  }}
                >
                  <span>{b.label}</span>
                  <button
                    className={`btn btn-xs mono ${listeningKey === b.key ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setListeningKey(b.key)}
                  >
                    {listeningKey === b.key ? 'Press key…' : formatKeyCode(settings.keyBindings[b.key])}
                  </button>
                </div>
              ))}
            </div>
            <p style={{ margin: '12px 0 0', fontSize: '0.76rem', color: 'var(--text-dim)' }}>
              Camera Controls: Click canvas for free 360° Pointer Lock mouse look (or drag in fallback mode) · Scroll Wheel Zoom · Middle Mouse Reset Behind Player · {formatKeyCode(settings.keyBindings.cameraDistance ?? 'KeyV')} Cycle Distance · Esc Release Cursor &amp; Pause.
            </p>
            <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: 'var(--text-dim)' }}>
              Gamepad supported automatically: Left Stick Move · Right Stick Look · R3 Center Camera · A Jump · X Interact · B Grab · Y Reset &amp; Record · LB Sprint · RB Discard · View/Back Timeline · Menu/Start Pause · D-Pad Zoom.
            </p>
          </section>

          {/* Save Data & Story */}
          <section className="glass-panel" style={{ padding: 20 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: '1rem', color: 'var(--cyan)' }}>
              Save Data &amp; Introduction
            </h2>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn btn-secondary btn-sm" onClick={replayCinematic}>
                <Film size={14} /> Replay Opening Cinematic
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleExportSave}>
                <Download size={14} /> Export Save Backup
              </button>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Import Save Backup
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportSave(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {confirmReset ? (
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    resetAllSaveData();
                    setConfirmReset(false);
                  }}
                >
                  Confirm Permanent Wipe
                </button>
              ) : (
                <button className="btn btn-danger btn-sm" onClick={() => setConfirmReset(true)}>
                  <Trash2 size={14} /> Reset Progress
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
