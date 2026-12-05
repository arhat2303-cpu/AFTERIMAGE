import { useEffect, useState } from 'react';
import {
  Compass,
  Home,
  Map,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  CHAPTER_DEFINITIONS,
  getChapterProgress,
  getOverallCampaignProgress,
} from '@/data/campaignRegistry';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAppStore } from '@/state/useAppStore';

const SCENES = [
  {
    caption: 'The Nexus Beyond fractures open into a sea of golden clockwork stars…',
    title: 'AFTERIMAGE',
  },
  {
    caption: 'Far beyond second sixty-one, distant apertures flicker across uncharted timelines.',
    title: 'CHAPTER II COMPLETE',
  },
  {
    caption: 'Five fractured realms stabilized. Every Afterimage harmonized into one horizon.',
    title: 'BEYOND THE LOOP',
  },
  {
    caption: 'New worlds wait beyond the dial. Your echoes are only beginning.',
    title: 'THE TIMELINE CONTINUES...',
  },
];

export function ChapterCompletionScreen() {
  const save = useAppStore((s) => s.save);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);

  const [step, setStep] = useState(reducedMotion ? SCENES.length - 1 : 0);

  useEffect(() => {
    if (reducedMotion) return;
    const timers: number[] = [];
    for (let i = 1; i < SCENES.length; i++) {
      timers.push(window.setTimeout(() => setStep(i), i * 2400));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reducedMotion]);

  const ch2Def = CHAPTER_DEFINITIONS.find((c) => c.id === 'ch_2') ?? CHAPTER_DEFINITIONS[CHAPTER_DEFINITIONS.length - 1];
  const ch2Prog = getChapterProgress(ch2Def, save.levelProgress);
  const overall = getOverallCampaignProgress(save.levelProgress);
  const chamber40 = CAMPAIGN_LEVELS.find((l) => l.id === 'lvl_40_the_nexus_beyond');
  const hasEternalEcho = save.ownedCosmetics.includes('skin_eternal_echo');

  return (
    <div
      className="screen-shell"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'auto',
        background:
          'radial-gradient(ellipse at 50% 25%, rgba(245,158,11,0.22) 0%, rgba(124,58,237,0.2) 38%, #06040f 78%, #020107 100%)',
        padding: '28px 18px',
      }}
    >
      {/* Distant unexplored timeline portals & cosmic clock rings backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 720"
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          opacity: 0.52,
        }}
      >
        <defs>
          <radialGradient id="ch2PortalGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ch2PortalViolet" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.7" />
            <stop offset="55%" stopColor="#7C3AED" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ch2PortalCyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.7" />
            <stop offset="55%" stopColor="#06B6D4" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Central giant floating cosmic clock ring */}
        <g transform="translate(600, 310)">
          <circle r="248" fill="none" stroke="rgba(253,230,138,0.25)" strokeWidth="1.5" strokeDasharray="8 10" />
          <circle r="210" fill="none" stroke="rgba(245,158,11,0.38)" strokeWidth="2.5" />
          <circle r="150" fill="none" stroke="rgba(167,139,250,0.28)" strokeWidth="1.2" strokeDasharray="3 9" />
          <circle r="102" fill="url(#ch2PortalGold)" />
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={Math.cos(a) * 195}
                y1={Math.sin(a) * 195}
                x2={Math.cos(a) * 212}
                y2={Math.sin(a) * 212}
                stroke="#FDE68A"
                strokeWidth={i % 3 === 0 ? 3 : 1.5}
                opacity="0.65"
              />
            );
          })}
        </g>

        {/* Distant portals of unexplored future timelines */}
        <g transform="translate(220, 210)">
          <circle r="66" fill="url(#ch2PortalCyan)" />
          <circle r="34" fill="none" stroke="#67E8F9" strokeWidth="1.6" opacity="0.7" />
        </g>
        <g transform="translate(970, 195)">
          <circle r="72" fill="url(#ch2PortalViolet)" />
          <circle r="38" fill="none" stroke="#C4B5FD" strokeWidth="1.6" opacity="0.7" />
        </g>
        <g transform="translate(150, 490)">
          <circle r="48" fill="url(#ch2PortalViolet)" />
          <circle r="20" fill="none" stroke="#EC4899" strokeWidth="1.2" opacity="0.6" />
        </g>
        <g transform="translate(1055, 480)">
          <circle r="52" fill="url(#ch2PortalCyan)" />
          <circle r="22" fill="none" stroke="#34D399" strokeWidth="1.2" opacity="0.6" />
        </g>

        {/* Connecting horizon arcs */}
        <path
          d="M 220 210 Q 600 90 970 195"
          fill="none"
          stroke="rgba(253,230,138,0.22)"
          strokeWidth="1.2"
          strokeDasharray="6 8"
        />
        <path
          d="M 150 490 Q 600 390 1055 480"
          fill="none"
          stroke="rgba(167,139,250,0.2)"
          strokeWidth="1.2"
          strokeDasharray="5 9"
        />
      </svg>

      <div
        className="glass"
        style={{
          position: 'relative',
          zIndex: 2,
          width: 'min(700px, 100%)',
          padding: '40px 30px',
          borderRadius: 24,
          textAlign: 'center',
          border: '1px solid rgba(253,230,138,0.34)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.68), 0 0 60px rgba(245,158,11,0.16)',
          background: 'rgba(11, 8, 24, 0.78)',
        }}
      >
        <div
          className="mono"
          style={{
            letterSpacing: '0.38em',
            fontSize: '0.82rem',
            color: '#FDE68A',
            fontWeight: 700,
            marginBottom: 8,
            opacity: step >= 0 ? 1 : 0,
            transition: 'opacity 700ms ease',
          }}
        >
          AFTERIMAGE
        </div>

        <h1
          style={{
            fontSize: 'clamp(1.9rem, 5vw, 3.1rem)',
            fontWeight: 900,
            letterSpacing: '0.1em',
            margin: '4px 0 8px',
            background: 'linear-gradient(90deg, #FDE68A 0%, #FFFFFF 48%, #C4B5FD 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            opacity: step >= 1 ? 1 : 0.25,
            transition: 'opacity 700ms ease, transform 700ms ease',
            transform: step >= 1 ? 'translateY(0)' : 'translateY(10px)',
          }}
        >
          CHAPTER II COMPLETE
        </h1>

        <div
          className="mono"
          style={{
            fontSize: 'clamp(0.95rem, 2.4vw, 1.25rem)',
            letterSpacing: '0.28em',
            color: '#C4B5FD',
            fontWeight: 700,
            marginBottom: 18,
            opacity: step >= 2 ? 1 : 0.25,
            transition: 'opacity 700ms ease',
          }}
        >
          BEYOND THE LOOP
        </div>

        <div
          className="mono"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 20px',
            borderRadius: 999,
            border: '1px solid rgba(245,158,11,0.45)',
            background: 'rgba(245,158,11,0.12)',
            color: '#FEF3C7',
            fontSize: '0.84rem',
            fontWeight: 800,
            letterSpacing: '0.16em',
            marginBottom: 20,
          }}
        >
          <Sparkles size={15} />
          40 CHAMBERS COMPLETED
        </div>

        <p
          style={{
            color: 'rgba(241,245,249,0.86)',
            fontSize: '0.96rem',
            lineHeight: 1.65,
            maxWidth: 520,
            margin: '0 auto 22px',
          }}
        >
          {SCENES[Math.min(step, SCENES.length - 1)].caption}
        </p>

        {/* Live Chapter II + Overall Campaign Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: 10,
            marginBottom: 20,
          }}
        >
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
              CHAPTER II
            </div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#C4B5FD' }}>
              {ch2Prog.completedLevels}/{ch2Prog.totalLevels}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
              CHAPTER II STARS
            </div>
            <div
              className="mono"
              style={{
                fontSize: '1.25rem',
                fontWeight: 800,
                color: '#FDE68A',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Star size={16} fill="#FDE68A" /> {ch2Prog.starsEarned}/{ch2Prog.maxStars}
            </div>
          </div>
          <div style={{ padding: '12px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
              CAMPAIGN TOTAL
            </div>
            <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#67E8F9' }}>
              {overall.completedLevels}/{overall.totalLevels}
            </div>
          </div>
        </div>

        {hasEternalEcho && (
          <div
            style={{
              padding: '10px 16px',
              borderRadius: 12,
              background: 'linear-gradient(90deg, rgba(245,158,11,0.16), rgba(168,85,247,0.16))',
              border: '1px solid rgba(253,230,138,0.4)',
              color: '#FEF3C7',
              fontSize: '0.84rem',
              marginBottom: 20,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Sparkles size={15} />
            Unlocked Animated Chassis: <strong>Eternal Echo</strong> — equip in Collection!
          </div>
        )}

        <div
          className="mono"
          style={{
            fontSize: '0.96rem',
            letterSpacing: '0.32em',
            color: '#FDE68A',
            fontWeight: 800,
            margin: '8px 0 26px',
            opacity: step >= 3 ? 1 : 0.45,
            transition: 'opacity 800ms ease',
          }}
        >
          THE TIMELINE CONTINUES...
        </div>

        {step < SCENES.length - 1 ? (
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setStep(SCENES.length - 1)}
          >
            Skip Sequence
          </button>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 10,
            }}
          >
            <button className="btn btn-primary" onClick={() => setScreen('menu')}>
              <Home size={16} /> Main Menu
            </button>
            <button className="btn btn-secondary" onClick={() => setScreen('campaign')}>
              <Map size={16} /> Campaign Map
            </button>
            {chamber40 && (
              <button
                className="btn btn-secondary"
                onClick={() => startLevel(chamber40, 'campaign', true)}
              >
                <RotateCcw size={16} /> Replay Ch. 40
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => setScreen('modes')}>
              <Compass size={16} /> Extra Modes
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
