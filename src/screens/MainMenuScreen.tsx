import {
  Award,
  Box,
  Calendar,
  Coins,
  Factory,
  Film,
  Layers,
  Map,
  Palette,
  Play,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { MenuBackground3D } from '@/components/MenuBackground3D';
import { getCosmeticById, getRankForXp } from '@/data/cosmetics';
import { BRAND } from '@/game/core/constants';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAppStore } from '@/state/useAppStore';

export function MainMenuScreen() {
  const save = useAppStore((s) => s.save);
  const muted = useAppStore((s) => s.settings.muted);
  const toggleMute = useAppStore((s) => s.toggleMute);
  const setScreen = useAppStore((s) => s.setScreen);
  const startCampaignContinue = useAppStore((s) => s.startCampaignContinue);
  const startDailyLoop = useAppStore((s) => s.startDailyLoop);
  const startSandbox = useAppStore((s) => s.startSandbox);
  const startInfiniteFactory = useAppStore((s) => s.startInfiniteFactory);
  const openEditor = useAppStore((s) => s.openEditor);
  const openBuiltInDemoReplay = useAppStore((s) => s.openBuiltInDemoReplay);
  const savedReplays = useAppStore((s) => s.savedReplays);
  const openReplay = useAppStore((s) => s.openReplay);

  const rank = getRankForXp(save.xp);
  const badge = getCosmeticById(save.equipped.badgeId);
  const title = getCosmeticById(save.equipped.titleId);
  const completedCount = CAMPAIGN_LEVELS.filter((l) => save.levelProgress[l.id]?.completed).length;
  const totalStars = CAMPAIGN_LEVELS.reduce(
    (sum, l) => sum + (save.levelProgress[l.id]?.stars ?? 0),
    0
  );
  const hasStarted = completedCount > 0 || save.seenCinematic;

  return (
    <div className="app-root" data-testid="main-menu">
      <MenuBackground3D />

      <div className="menu-overlay">
        {/* Top bar */}
        <header className="menu-topbar">
          <div className="glass-pill profile-chip">
            <span style={{ fontSize: '1.15rem', color: badge.swatch }}>{badge.glyph ?? '◎'}</span>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: rank.current.color }}>
                {rank.current.name}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-dim)' }}>
                {title.name} · {totalStars}/{CAMPAIGN_LEVELS.length * 3} ★
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="coin-badge mono" title="GlitchCoins — earned strictly by playing">
              <Coins size={15} /> {save.glitchCoins}
            </div>
            <button
              className="glass-pill btn btn-icon"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Toggle Mute (M)"
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          </div>
        </header>

        {/* Hero Title & Dominant PLAY Action */}
        <main className="menu-hero">
          <div className="studio-kicker">
            <Sparkles size={13} />
            {BRAND.studio} PRESENTS
          </div>

          <h1 className="menu-title">{BRAND.name}</h1>
          <p className="menu-tagline">{BRAND.tagline}</p>
          <p className="menu-subtagline">{BRAND.secondaryTagline}</p>

          <div className="menu-primary-actions">
            <button
              className="btn btn-primary btn-hero"
              onClick={startCampaignContinue}
              data-testid="btn-play-hero"
            >
              <Play size={20} fill="currentColor" />
              {hasStarted ? 'Continue' : 'Play'}
            </button>

            <button
              className="btn btn-secondary"
              style={{ borderRadius: 999, padding: '14px 22px' }}
              onClick={() => setScreen('campaign')}
              data-testid="btn-campaign"
            >
              <Map size={17} />
              Play Campaign ({completedCount}/{CAMPAIGN_LEVELS.length})
            </button>
          </div>

          {/* Implemented Navigation Destinations */}
          <nav className="menu-nav-grid" aria-label="Game Modes and Features">
            <button className="menu-nav-btn" onClick={startDailyLoop}>
              <Calendar size={16} />
              Daily Loop
            </button>
            <button className="menu-nav-btn" onClick={startSandbox}>
              <Box size={16} />
              Sandbox
            </button>
            <button className="menu-nav-btn" onClick={startInfiniteFactory}>
              <Factory size={16} />
              Infinite Factory
            </button>
            <button className="menu-nav-btn" onClick={() => setScreen('modes')}>
              <Layers size={16} />
              Paradox &amp; Speedrun
            </button>
            <button
              className="menu-nav-btn"
              onClick={() =>
                savedReplays.length > 0 ? openReplay(savedReplays[0]) : openBuiltInDemoReplay()
              }
            >
              <Film size={16} />
              Replay Theatre
            </button>
            <button className="menu-nav-btn" onClick={() => openEditor()}>
              <Wrench size={16} />
              Level Creator
            </button>
            <button className="menu-nav-btn" onClick={() => setScreen('collection')}>
              <Palette size={16} />
              Collection &amp; Shop
            </button>
            <button className="menu-nav-btn" onClick={() => setScreen('achievements')}>
              <Award size={16} />
              Achievements
            </button>
            <button className="menu-nav-btn" onClick={() => setScreen('leaderboards')}>
              <Trophy size={16} />
              Local Rankings
            </button>
            <button
              className="menu-nav-btn"
              onClick={() => setScreen('settings')}
              data-testid="btn-settings"
            >
              <Settings size={16} />
              Settings
            </button>
          </nav>
        </main>

        {/* Clean Minimal Footer */}
        <footer className="menu-footer">
          <span>A GlitchWorks Original · 100% Free to Play · No Ads or Microtransactions</span>
          <span className="mono">CHRONOS INSTITUTE // LIVE 3D ATRIUM · 5 ACTIVE ECHOES</span>
        </footer>
      </div>
    </div>
  );
}
