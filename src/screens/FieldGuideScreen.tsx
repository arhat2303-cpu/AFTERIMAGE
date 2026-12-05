import { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Cpu,
  Film,
  Gamepad2,
  Keyboard,
  Layers,
  Mouse,
  Play,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '@/state/useAppStore';

type GuideTab = 'loops' | 'controls' | 'timeline' | 'chambers';

const LOOP_STEPS = [
  {
    step: '01',
    title: 'Record Your Run',
    color: '#67E8F9',
    text: 'Every movement, jump, facing direction, switch press, and carried cube is captured deterministically inside your active 60-second loop.',
  },
  {
    step: '02',
    title: 'Reset the Loop',
    color: '#8B5CF6',
    text: 'Press R (or click Finish & Reset) anytime once your task is complete. You snap back to the spawn pad while the chamber resets around you.',
  },
  {
    step: '03',
    title: 'Cooperate with Yourself',
    color: '#34D399',
    text: 'Your previous attempt replays as a solid-interacting holographic Afterimage. Hold plates, relay energy cubes, and sequence gates together.',
  },
  {
    step: '04',
    title: 'Synchronize & Exit',
    color: '#FBBF24',
    text: 'Reach the powered exit portal before the loop closes. Finish in fewer timelines and less time to earn 3-Star ratings, XP, and GlitchCoins.',
  },
];

const KEYBOARD_BINDINGS = [
  { keys: 'W A S D / Arrows', desc: 'Move relative to current camera facing direction' },
  { keys: 'Shift', desc: 'Sprint across long chambers and timed sequences' },
  { keys: 'Space', desc: 'Jump onto platforms, lifts, and elevated walkways' },
  { keys: 'E', desc: 'Interact with switches, terminals, or pick up / drop cubes' },
  { keys: 'R', desc: 'Commit current attempt as an Afterimage and reset loop' },
  { keys: 'Q', desc: 'Open or close the Timeline Editor to trim or toggle echoes' },
  { keys: 'V', desc: 'Cycle camera distance preset (Close / Standard / Wide / Overview)' },
  { keys: 'Esc', desc: 'Release pointer lock or pause the chamber' },
];

const MOUSE_BINDINGS = [
  { keys: 'Click Canvas', desc: 'Engage Pointer Lock for seamless 360° mouse look (auto/manual)' },
  { keys: 'Mouse Move', desc: 'Smooth spherical orbit yaw & pitch around your robot' },
  { keys: 'Hold LMB / RMB + Drag', desc: 'Rotate camera freely anytime without Pointer Lock' },
  { keys: 'Scroll Wheel', desc: 'Zoom camera smoothly between 3.0m and 18.0m' },
  { keys: 'Middle Mouse Click', desc: 'Re-center camera smoothly behind your character' },
];

const MECHANICS = [
  {
    tag: 'PLATES',
    color: '#22D3EE',
    title: 'Pressure Plates & Weighted Pads',
    desc: 'Stay active while your robot, any Afterimage, or a placed energy cube holds them down.',
  },
  {
    tag: 'TIMERS',
    color: '#8B5CF6',
    title: 'Pulse & Toggle Switches',
    desc: 'Timed switches emit power for a brief window. Stagger Afterimages to bridge simultaneous signals.',
  },
  {
    tag: 'LOGIC',
    color: '#F472B6',
    title: 'AND / OR / NOT / SEQUENTIAL Gates',
    desc: 'Multi-input doors and emitters can require simultaneous holds, inverted power, or exact activation order.',
  },
  {
    tag: 'CARGO',
    color: '#FBBF24',
    title: 'Energy Cubes & Conveyors',
    desc: 'Hand off cubes between timelines using drop pads, belts, and moving lifts to automate supply lines.',
  },
  {
    tag: 'ECHOES',
    color: '#34D399',
    title: 'Afterimage Persistence',
    desc: 'When an echo reaches the end of its recording, it can remain at its post (Wait) or vanish based on loop rules.',
  },
  {
    tag: 'PARADOX',
    color: '#FB7185',
    title: 'Pre-Seeded Temporal Rifts',
    desc: 'In Paradox Trials, existing echoes are already active—adapt around them or rewrite their timing.',
  },
];

export function FieldGuideScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const startCampaignContinue = useAppStore((s) => s.startCampaignContinue);
  const [tab, setTab] = useState<GuideTab>('loops');

  return (
    <div className="subscreen" data-testid="guide-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="subscreen-title">Field Guide</h1>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
              GlitchWorks Temporal Division · Standard Operating Manual
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setScreen('cinematic')}
            data-testid="btn-replay-cinematic"
          >
            <Film size={14} /> Opening Briefing
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => startCampaignContinue()}
          >
            <Play size={13} fill="currentColor" /> Enter Chamber
          </button>
        </div>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* Interactive Tab Switcher */}
          <div className="guide-tabs" role="tablist" aria-label="Field Guide Sections">
            <button
              role="tab"
              aria-selected={tab === 'loops'}
              className={`guide-tab ${tab === 'loops' ? 'active' : ''}`}
              onClick={() => setTab('loops')}
            >
              <Clock size={14} /> Loop Basics
            </button>
            <button
              role="tab"
              aria-selected={tab === 'controls'}
              className={`guide-tab ${tab === 'controls' ? 'active' : ''}`}
              onClick={() => setTab('controls')}
            >
              <Mouse size={14} /> Controls & Camera
            </button>
            <button
              role="tab"
              aria-selected={tab === 'timeline'}
              className={`guide-tab ${tab === 'timeline' ? 'active' : ''}`}
              onClick={() => setTab('timeline')}
            >
              <Layers size={14} /> Timeline Editor
            </button>
            <button
              role="tab"
              aria-selected={tab === 'chambers'}
              className={`guide-tab ${tab === 'chambers' ? 'active' : ''}`}
              onClick={() => setTab('chambers')}
            >
              <Cpu size={14} /> Chamber Systems
            </button>
          </div>

          {tab === 'loops' && (
            <div className="guide-section">
              <div className="glass-panel guide-callout">
                <div className="tag" style={{ marginBottom: 10 }}>
                  <Sparkles size={11} /> CORE DIRECTIVE
                </div>
                <h2 className="guide-heading">60 Seconds. Infinite Selves.</h2>
                <p className="guide-lead">
                  Each test chamber operates inside a deterministic 60-second temporal cycle. You are never
                  alone—every reset preserves your previous attempt as a holographic Afterimage that moves,
                  carries cargo, holds plates, and fires switches in exact synchronization.
                </p>
              </div>

              <div className="card-grid" style={{ marginTop: 18 }}>
                {LOOP_STEPS.map((item) => (
                  <div key={item.step} className="glass-panel guide-step-card">
                    <div
                      className="mono"
                      style={{
                        fontSize: '0.72rem',
                        letterSpacing: '0.2em',
                        color: item.color,
                        fontWeight: 700,
                        marginBottom: 8,
                      }}
                    >
                      PHASE {item.step}
                    </div>
                    <h3 style={{ margin: '0 0 8px', fontSize: '1.02rem' }}>{item.title}</h3>
                    <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>

              <div className="glass-panel" style={{ padding: 18, marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Pro Tip: Camera Facing Never Corrupts Recordings</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    Look around freely with the mouse while recording. Your Afterimages always preserve your robot&apos;s true world movement and orientation.
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => setScreen('settings')}>
                  <Sliders size={14} /> Tune Camera
                </button>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="guide-section">
              <div className="card-grid card-grid-2">
                <div className="glass-panel" style={{ padding: 20 }}>
                  <div className="guide-card-title">
                    <Mouse size={16} /> Mouse & Camera Look
                  </div>
                  <div className="guide-binding-list">
                    {MOUSE_BINDINGS.map((b) => (
                      <div key={b.keys} className="guide-binding-row">
                        <span className="guide-key mono">{b.keys}</span>
                        <span className="guide-binding-desc">{b.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="glass-panel" style={{ padding: 20 }}>
                  <div className="guide-card-title">
                    <Keyboard size={16} /> Keyboard Controls
                  </div>
                  <div className="guide-binding-list">
                    {KEYBOARD_BINDINGS.map((b) => (
                      <div key={b.keys} className="guide-binding-row">
                        <span className="guide-key mono">{b.keys}</span>
                        <span className="guide-binding-desc">{b.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="card-grid card-grid-2" style={{ marginTop: 16 }}>
                <div className="glass-panel" style={{ padding: 18 }}>
                  <div className="guide-card-title">
                    <Smartphone size={16} /> Touch & Mobile Controls
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                    Use the virtual thumbstick on the left to move, action buttons on the right to Jump, Interact,
                    and Reset, and drag directly anywhere on the 3D viewport to smoothly orbit the camera.
                  </p>
                </div>

                <div className="glass-panel" style={{ padding: 18 }}>
                  <div className="guide-card-title">
                    <Gamepad2 size={16} /> Gamepad Support
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                    Connect any standard controller: Left Stick moves, Right Stick orbits the camera, A/Cross jumps,
                    X/Square interacts, and Y/Triangle commits a loop reset. All camera sensitivity and invert
                    settings can be customized in Settings.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'timeline' && (
            <div className="guide-section">
              <div className="glass-panel guide-callout">
                <div className="tag tag-violet" style={{ marginBottom: 10 }}>
                  <RotateCcw size={11} /> PRECISION SYNCHRONIZATION
                </div>
                <h2 className="guide-heading">Mastering the Timeline Editor (Q)</h2>
                <p className="guide-lead">
                  Made a small mistake on Echo #2? Don&apos;t restart the entire chamber. Open the Timeline Editor
                  mid-run to inspect every recorded Afterimage as an individual parallel track.
                </p>
              </div>

              <div className="card-grid" style={{ marginTop: 18 }}>
                <div className="glass-panel guide-step-card">
                  <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', color: '#67E8F9' }}>Scrub & Preview</h3>
                  <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                    Drag the playhead across the 60-second ruler to verify exact overlap moments between plates,
                    doors, and moving lifts before committing another loop.
                  </p>
                </div>
                <div className="glass-panel guide-step-card">
                  <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', color: '#8B5CF6' }}>Delay Offset</h3>
                  <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                    Shift any timeline earlier or later without re-recording to align sequential switches or
                    timed bridges to the split second.
                  </p>
                </div>
                <div className="glass-panel guide-step-card">
                  <h3 style={{ margin: '0 0 6px', fontSize: '0.96rem', color: '#F472B6' }}>Mute, Delete & Trim</h3>
                  <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                    Disable noisy echoes temporarily, remove failed takes to save your timeline par count,
                    or switch an echo&apos;s end-of-loop stance between Wait and Vanish.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'chambers' && (
            <div className="guide-section">
              <div className="card-grid">
                {MECHANICS.map((m) => (
                  <div key={m.tag} className="glass-panel guide-step-card">
                    <span
                      className="mono"
                      style={{
                        display: 'inline-block',
                        fontSize: '0.68rem',
                        letterSpacing: '0.18em',
                        padding: '3px 8px',
                        borderRadius: 999,
                        border: `1px solid ${m.color}55`,
                        background: `${m.color}18`,
                        color: m.color,
                        marginBottom: 10,
                        fontWeight: 700,
                      }}
                    >
                      {m.tag}
                    </span>
                    <h3 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>{m.title}</h3>
                    <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                      {m.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
