import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Boxes,
  Calendar,
  Factory,
  Film,
  Hammer,
  Layers,
  Loader2,
  Play,
  SlidersVertical,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { MenuBackground3D } from '@/components/MenuBackground3D';
import { getSyncStatusMeta, PlayerAvatar } from '@/components/SyncStatusBadge';
import { getRankForXp } from '@/data/cosmetics';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';

const LAUNCH_DELAY_MS = 420;

export function MainMenuScreen() {
  const save = useAppStore((s) => s.save);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);
  const muted = useAppStore((s) => s.settings.muted);
  const setScreen = useAppStore((s) => s.setScreen);
  const startCampaignContinue = useAppStore((s) => s.startCampaignContinue);
  const startDailyLoop = useAppStore((s) => s.startDailyLoop);
  const startSandbox = useAppStore((s) => s.startSandbox);
  const startInfiniteFactory = useAppStore((s) => s.startInfiniteFactory);
  const openEditor = useAppStore((s) => s.openEditor);
  const openBuiltInDemoReplay = useAppStore((s) => s.openBuiltInDemoReplay);
  const savedReplays = useAppStore((s) => s.savedReplays);
  const openReplay = useAppStore((s) => s.openReplay);
  const toggleMute = useAppStore((s) => s.toggleMute);

  const accountUser = useAccountStore((s) => s.user);
  const syncStatus = useAccountStore((s) => s.syncStatus);
  const accountInitialized = useAccountStore((s) => s.initialized);
  const accountInitializing = useAccountStore((s) => s.initializing);
  const openAuthModal = useAccountStore((s) => s.openAuthModal);
  const openProfileModal = useAccountStore((s) => s.openProfileModal);

  const [launching, setLaunching] = useState(false);
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
    };
  }, []);

  const totalChambers = CAMPAIGN_LEVELS.length;
  const completedCount = CAMPAIGN_LEVELS.filter((l) => save.levelProgress[l.id]?.completed).length;
  const rank = getRankForXp(save.xp);
  const hasProgress = completedCount > 0;

  const handlePlay = () => {
    // Under reduced motion or if clicked a second time mid-transition, launch immediately
    if (reducedMotion || launching) {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
      startCampaignContinue();
      return;
    }
    setLaunching(true);
    launchTimerRef.current = window.setTimeout(() => {
      launchTimerRef.current = null;
      startCampaignContinue();
    }, LAUNCH_DELAY_MS);
  };

  const handleReplayTheatre = () => {
    if (savedReplays.length > 0) {
      openReplay(savedReplays[0]);
    } else {
      openBuiltInDemoReplay();
    }
  };

  return (
    <div
      className={`menu-root ${launching ? 'is-launching' : ''}`}
      data-testid="main-menu"
      data-launching={launching ? 'true' : 'false'}
    >
      {/* Isolated, luminous 3D temporal research atrium */}
      <MenuBackground3D skinId={save.equipped.skinId} launching={launching} />

      {/* Layered dark-midnight-navy scrim preserving bright right-hand 3D scene */}
      <div className="menu-scrim" aria-hidden="true" />
      <div className="menu-scanlines" aria-hidden="true" />

      <div className="menu-overlay">
        {/* Top Bar: GlitchWorks monogram left, honest loop/session pills right */}
        <header className="menu-topbar menu-anim-item" style={{ '--stagger': '0' } as React.CSSProperties}>
          <div className="gw-brand" aria-label="GlitchWorks Temporal Division">
            <span className="gw-badge" aria-hidden="true">
              GW
            </span>
            <span className="gw-brand-text">
              <span className="gw-brand-name">GLITCHWORKS</span>
              <span className="gw-brand-sub">TEMPORAL DIVISION</span>
            </span>
          </div>

          <div className="menu-status-group">
            <div className="status-pill status-pill--stable" title="Deterministic 60 Hz time-loop engine ready">
              <span className="status-dot" aria-hidden="true" />
              <span>LOOP STABLE</span>
            </div>
            {accountUser ? (
              <button
                type="button"
                className="status-pill status-pill--account"
                onClick={openProfileModal}
                title={`${accountUser.displayName} · ${getSyncStatusMeta(syncStatus).label}`}
                data-testid="btn-profile-chip"
              >
                <PlayerAvatar
                  displayName={accountUser.displayName}
                  avatarUrl={accountUser.avatarUrl}
                  avatarColor={accountUser.avatarColor}
                  size={20}
                />
                <span className="status-account-name">{accountUser.displayName}</span>
                <span
                  className={`status-sync-dot status-sync-dot--${syncStatus}`}
                  aria-label={getSyncStatusMeta(syncStatus).label}
                />
              </button>
            ) : !accountInitialized || accountInitializing ? (
              <span
                className="status-pill status-pill--restoring"
                title="Restoring your session…"
                data-testid="btn-sign-in-restoring"
                aria-live="polite"
              >
                <Loader2 size={13} className="gw-spin" />
                RESTORING SESSION…
              </span>
            ) : (
              <button
                type="button"
                className="status-pill status-pill--signin"
                onClick={() => openAuthModal('signin')}
                title="Sign in to sync your progress, scores, and GlitchCoins across devices"
                data-testid="btn-sign-in"
              >
                SIGN IN
              </button>
            )}
            <button
              type="button"
              className="status-pill status-pill--icon"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </div>
        </header>

        {/* Center-Left Hero */}
        <main className="menu-hero">
          <div className="menu-eyebrow menu-anim-item" style={{ '--stagger': '1' } as React.CSSProperties}>
            GLITCHWORKS PRESENTS
          </div>

          <h1 className="menu-title">
            <span className="menu-title-after">AFTER</span>
            <span className="menu-title-image">IMAGE</span>
          </h1>

          <div className="menu-tagline-row menu-anim-item" style={{ '--stagger': '3' } as React.CSSProperties}>
            <span className="menu-tagline-rule" aria-hidden="true" />
            <p className="menu-tagline">60 SECONDS. INFINITE SELVES.</p>
          </div>

          <p className="menu-description menu-anim-item" style={{ '--stagger': '4' } as React.CSSProperties}>
            You are your own teammate. Record an attempt, let the loop reset, and solve the chamber alongside
            every version of yourself you have ever been.
          </p>

          <div className="menu-primary-actions menu-anim-item" style={{ '--stagger': '5' } as React.CSSProperties}>
            <button
              type="button"
              className="menu-btn-play"
              onClick={handlePlay}
              data-testid="btn-play-hero"
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              <span>{hasProgress ? 'CONTINUE' : 'PLAY'}</span>
            </button>

            <button
              type="button"
              className="menu-btn-campaign"
              onClick={() => setScreen('campaign')}
              data-testid="btn-campaign"
            >
              <span>CAMPAIGN</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div
            className="menu-stats-row mono menu-anim-item"
            style={{ '--stagger': '6' } as React.CSSProperties}
            data-testid="menu-stats-row"
          >
            <span>
              <strong className="menu-stat-strong">
                {completedCount}/{totalChambers}
              </strong>{' '}
              CHAMBERS
            </span>
            <span className="menu-stat-sep" aria-hidden="true">
              /
            </span>
            <span>{rank.current.name.toUpperCase()}</span>
            <span className="menu-stat-sep" aria-hidden="true">
              /
            </span>
            <span className="menu-stat-coins">
              {(accountUser ? accountUser.walletBalance : save.glitchCoins).toLocaleString()} GC
            </span>
          </div>
        </main>

        {/* Bottom Dock: 4 Signature Glassmorphism Cards + Sleek Mode Access Strip */}
        <footer className="menu-bottom-dock">
          <nav className="menu-cards-grid" aria-label="Primary menu">
            <button
              type="button"
              className="menu-glass-card menu-anim-card"
              style={{ '--card-idx': '0' } as React.CSSProperties}
              onClick={() => setScreen('collection')}
              data-testid="card-collection"
            >
              <span className="menu-card-icon" aria-hidden="true">
                <Sparkles size={16} strokeWidth={1.75} />
              </span>
              <span className="menu-card-title">COLLECTION</span>
              <span className="menu-card-sub">Chassis &amp; trails</span>
            </button>

            <button
              type="button"
              className="menu-glass-card menu-anim-card"
              style={{ '--card-idx': '1' } as React.CSSProperties}
              onClick={() => setScreen('leaderboards')}
              data-testid="card-leaderboard"
            >
              <span className="menu-card-icon" aria-hidden="true">
                <Trophy size={16} strokeWidth={1.75} />
              </span>
              <span className="menu-card-title">LEADERBOARD</span>
              <span className="menu-card-sub">Global &amp; local rankings</span>
            </button>

            <button
              type="button"
              className="menu-glass-card menu-anim-card"
              style={{ '--card-idx': '2' } as React.CSSProperties}
              onClick={() => setScreen('guide')}
              data-testid="card-guide"
            >
              <span className="menu-card-icon" aria-hidden="true">
                <Layers size={16} strokeWidth={1.75} />
              </span>
              <span className="menu-card-title">FIELD GUIDE</span>
              <span className="menu-card-sub">Controls &amp; loops</span>
            </button>

            <button
              type="button"
              className="menu-glass-card menu-anim-card"
              style={{ '--card-idx': '3' } as React.CSSProperties}
              onClick={() => setScreen('settings')}
              data-testid="btn-settings"
            >
              <span className="menu-card-icon" aria-hidden="true">
                <SlidersVertical size={16} strokeWidth={1.75} />
              </span>
              <span className="menu-card-title">SETTINGS</span>
              <span className="menu-card-sub">Audio &amp; controls</span>
            </button>
          </nav>

          {/* Compact secondary row preserving direct access to every game mode & tool */}
          <nav
            className="menu-modes-strip menu-anim-item"
            style={{ '--stagger': '8' } as React.CSSProperties}
            aria-label="Additional modes and tools"
            data-testid="menu-modes-strip"
          >
            <span className="menu-modes-label mono">MORE MODES</span>
            <div className="menu-modes-links">
              <button type="button" className="menu-mode-chip" onClick={startDailyLoop} data-testid="btn-daily-loop">
                <Calendar size={12} aria-hidden="true" />
                <span>Daily Loop</span>
              </button>
              <button
                type="button"
                className="menu-mode-chip"
                onClick={() => setScreen('modes')}
                data-testid="btn-modes"
              >
                <Zap size={12} aria-hidden="true" />
                <span>Paradox &amp; Speedrun</span>
              </button>
              <button
                type="button"
                className="menu-mode-chip"
                onClick={startInfiniteFactory}
                data-testid="btn-factory"
              >
                <Factory size={12} aria-hidden="true" />
                <span>Infinite Factory</span>
              </button>
              <button type="button" className="menu-mode-chip" onClick={startSandbox} data-testid="btn-sandbox">
                <Boxes size={12} aria-hidden="true" />
                <span>Sandbox</span>
              </button>
              <button
                type="button"
                className="menu-mode-chip"
                onClick={handleReplayTheatre}
                data-testid="btn-replay-theatre"
              >
                <Film size={12} aria-hidden="true" />
                <span>Replay Theatre</span>
              </button>
              <button
                type="button"
                className="menu-mode-chip"
                onClick={() => openEditor()}
                data-testid="btn-level-creator"
              >
                <Hammer size={12} aria-hidden="true" />
                <span>Level Creator</span>
              </button>
              <button
                type="button"
                className="menu-mode-chip"
                onClick={() => setScreen('achievements')}
                data-testid="btn-achievements"
              >
                <Award size={12} aria-hidden="true" />
                <span>Achievements</span>
              </button>
            </div>
          </nav>
        </footer>
      </div>

      {/* Smooth cinematic launch fade veil when clicking PLAY */}
      <div className={`menu-launch-veil ${launching ? 'active' : ''}`} aria-hidden={!launching}>
        {launching && (
          <div className="menu-launch-indicator mono">
            <span className="menu-launch-ring" aria-hidden="true" />
            <span>SYNCHRONIZING CHAMBER</span>
          </div>
        )}
      </div>
    </div>
  );
}
