import { useState } from 'react';
import { ArrowLeft, Award, CheckCircle2, Coins } from 'lucide-react';
import { ACHIEVEMENTS, type AchievementDef } from '@/data/achievements';
import { getRankForXp, PLAYER_RANKS } from '@/data/cosmetics';
import { useAppStore } from '@/state/useAppStore';

export function AchievementsScreen() {
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);
  const [filter, setFilter] = useState<'all' | AchievementDef['category']>('all');

  const unlockedCount = ACHIEVEMENTS.filter((a) => Boolean(save.unlockedAchievements[a.id])).length;
  const rank = getRankForXp(save.xp);
  const list = filter === 'all' ? ACHIEVEMENTS : ACHIEVEMENTS.filter((a) => a.category === filter);

  return (
    <div className="subscreen" data-testid="achievements-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <h1 className="subscreen-title">Achievements &amp; Rank</h1>
        </div>
        <span className="tag tag-gold mono">
          <Award size={13} /> {unlockedCount} / {ACHIEVEMENTS.length}
        </span>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* Rank Progression Card */}
          <div className="glass-panel" style={{ padding: 20, marginBottom: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <span className="tag tag-violet">RANK TIER {rank.current.tier} / {PLAYER_RANKS.length}</span>
                <h2 style={{ margin: '6px 0 2px', color: rank.current.color }}>{rank.current.name}</h2>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                  {save.xp} XP {rank.next ? `· ${rank.next.minXp - save.xp} XP to ${rank.next.name}` : '· Maximum Rank Achieved!'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '0.78rem' }}>
                <div><div style={{ color: 'var(--text-dim)' }}>ECHOES</div><strong className="mono">{save.stats.totalAfterimagesCreated}</strong></div>
                <div><div style={{ color: 'var(--text-dim)' }}>RESETS</div><strong className="mono">{save.stats.totalResets}</strong></div>
                <div><div style={{ color: 'var(--text-dim)' }}>CLEARS</div><strong className="mono">{save.stats.totalLevelsCompleted}</strong></div>
                <div><div style={{ color: 'var(--text-dim)' }}>LOGS</div><strong className="mono">{save.stats.terminalsDiscovered.length}</strong></div>
              </div>
            </div>
            <div className="hud-timer-bar" style={{ height: 7, marginTop: 12 }}>
              <div className="hud-timer-fill" style={{ width: `${Math.round(rank.progress * 100)}%` }} />
            </div>
          </div>

          {/* Filter Pills */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
            {(['all', 'campaign', 'mastery', 'timeline', 'modes', 'collection', 'story'] as const).map((cat) => (
              <button
                key={cat}
                className={`btn btn-xs ${filter === cat ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(cat)}
                style={{ textTransform: 'capitalize' }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="cards-grid">
            {list.map((ach) => {
              const ts = save.unlockedAchievements[ach.id];
              const unlocked = Boolean(ts);
              return (
                <div
                  key={ach.id}
                  className="level-card"
                  style={{
                    padding: 16,
                    opacity: unlocked ? 1 : 0.64,
                    borderColor: unlocked ? 'rgba(52, 211, 153, 0.5)' : undefined,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span className={`tag ${unlocked ? 'tag-emerald' : ''}`}>{ach.category}</span>
                      {unlocked && <CheckCircle2 size={17} color="var(--emerald)" />}
                    </div>
                    <h3 style={{ margin: '4px 0', fontSize: '1rem' }}>{ach.name}</h3>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {ach.description}
                    </p>
                  </div>
                  <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--gold)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Coins size={12} /> +{ach.coins} · +{ach.xp} XP
                    </span>
                    {unlocked && (
                      <span style={{ color: 'var(--text-dim)' }}>
                        {new Date(ts).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
