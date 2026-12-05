import { useState } from 'react';
import { ArrowLeft, BookOpen, Gauge, Play, Star } from 'lucide-react';
import { WORLD_ORDER, WORLD_THEMES } from '@/data/worlds';
import type { WorldThemeId } from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAppStore } from '@/state/useAppStore';

export function CampaignScreen() {
  const [selectedWorld, setSelectedWorld] = useState<WorldThemeId | 'all'>('all');
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);

  const visibleLevels =
    selectedWorld === 'all'
      ? CAMPAIGN_LEVELS
      : CAMPAIGN_LEVELS.filter((l) => l.worldId === selectedWorld);

  const totalStars = CAMPAIGN_LEVELS.reduce(
    (sum, l) => sum + (save.levelProgress[l.id]?.stars ?? 0),
    0
  );

  return (
    <div className="subscreen" data-testid="campaign-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="subscreen-title">Campaign · CHRONOS Institute</h1>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>
              {WORLD_ORDER.length} Architectural Worlds · {CAMPAIGN_LEVELS.length} Synchronized Chambers · All Unlocked to Explore
            </div>
          </div>
        </div>
        <span className="tag tag-gold mono">
          <Star size={12} fill="currentColor" /> {totalStars} / {CAMPAIGN_LEVELS.length * 3}
        </span>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* World Filter Tabs */}
          <div className="world-tabs">
            <button
              className={`world-tab ${selectedWorld === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedWorld('all')}
              style={{ minWidth: 130 }}
            >
              <span style={{ fontSize: '0.66rem', color: 'var(--cyan)', fontWeight: 700 }}>
                ALL WORLDS
              </span>
              <strong style={{ fontSize: '0.9rem' }}>{CAMPAIGN_LEVELS.length} Levels</strong>
            </button>
            {WORLD_ORDER.map((wid) => {
              const w = WORLD_THEMES[wid];
              const wLvls = CAMPAIGN_LEVELS.filter((l) => l.worldId === wid);
              const wDone = wLvls.filter((l) => save.levelProgress[l.id]?.completed).length;
              return (
                <button
                  key={wid}
                  className={`world-tab ${selectedWorld === wid ? 'active' : ''}`}
                  onClick={() => setSelectedWorld(wid)}
                >
                  <span style={{ fontSize: '0.66rem', color: w.accentHex, fontWeight: 700 }}>
                    {w.code} · {wDone}/{wLvls.length}
                  </span>
                  <strong style={{ fontSize: '0.88rem' }}>{w.name}</strong>
                </button>
              );
            })}
          </div>

          {selectedWorld !== 'all' && (
            <div
              className="glass-panel"
              style={{
                padding: '16px 20px',
                marginBottom: 20,
                borderColor: `${WORLD_THEMES[selectedWorld].accentHex}55`,
              }}
            >
              <div style={{ fontSize: '0.72rem', color: WORLD_THEMES[selectedWorld].accentHex, fontWeight: 700 }}>
                {WORLD_THEMES[selectedWorld].code}
              </div>
              <h2 style={{ margin: '2px 0 4px' }}>{WORLD_THEMES[selectedWorld].name}</h2>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {WORLD_THEMES[selectedWorld].description}
              </p>
            </div>
          )}

          {/* Level Cards */}
          <div className="cards-grid">
            {visibleLevels.map((lvl) => {
              const theme = WORLD_THEMES[lvl.worldId];
              const rec = save.levelProgress[lvl.id];
              const stars = rec?.stars ?? 0;
              const termRead = lvl.terminals.filter((t) =>
                save.stats.terminalsDiscovered.includes(t.id)
              ).length;

              return (
                <article
                  key={lvl.id}
                  className="level-card"
                  style={{ borderTop: `3px solid ${theme.accentHex}` }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8,
                      }}
                    >
                      <span
                        className="mono"
                        style={{ fontSize: '0.72rem', fontWeight: 700, color: theme.accentHex }}
                      >
                        {String(lvl.number ?? 0).padStart(2, '0')} · {theme.name}
                      </span>
                      <div className="star-row">
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            size={15}
                            color={n <= stars ? '#FBBF24' : '#475569'}
                            fill={n <= stars ? '#FBBF24' : 'none'}
                          />
                        ))}
                      </div>
                    </div>

                    <h3 style={{ margin: '0 0 4px', fontSize: '1.16rem' }}>{lvl.name}</h3>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginBottom: 10 }}>
                      {lvl.subtitle}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.48 }}>
                      {lvl.objective}
                    </p>
                  </div>

                  <div>
                    <div
                      className="mono"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                        color: 'var(--text-dim)',
                        marginBottom: 12,
                      }}
                    >
                      <span>Par: {lvl.parTimelines} Echo{lvl.parTimelines === 1 ? '' : 'es'}</span>
                      {rec?.completed ? (
                        <span style={{ color: 'var(--emerald)' }}>
                          Best: {rec.bestTimelines}T · {rec.bestTimeSeconds.toFixed(1)}s
                        </span>
                      ) : (
                        <span>Not cleared</span>
                      )}
                      {lvl.terminals.length > 0 && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <BookOpen size={11} /> {termRead}/{lvl.terminals.length}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                        onClick={() => startLevel(lvl, 'campaign')}
                        data-testid={`play-${lvl.id}`}
                      >
                        <Play size={14} fill="currentColor" /> Play
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => startLevel(lvl, 'speedrun', true)}
                        title="Launch in Speedrun Mode with millisecond timer"
                      >
                        <Gauge size={14} /> Speedrun
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
