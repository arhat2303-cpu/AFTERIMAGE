import { useState } from 'react';
import { ArrowLeft, Star, Trophy } from 'lucide-react';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAppStore } from '@/state/useAppStore';

export function LeaderboardsScreen() {
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);
  const [filterMode, setFilterMode] = useState<'all' | 'campaign' | 'daily' | 'speedrun' | 'paradox'>('all');

  const entries = save.leaderboard
    .filter((e) => filterMode === 'all' || e.mode === filterMode)
    .sort((a, b) => a.timelinesUsed - b.timelinesUsed || a.timeSeconds - b.timeSeconds);

  return (
    <div className="subscreen" data-testid="leaderboards-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="subscreen-title">Local Rankings</h1>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
              Genuine local records saved on this device · Zero fabricated players or scores
            </div>
          </div>
        </div>
        <span className="tag">LOCAL STORAGE</span>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* Personal Best Campaign Summary */}
          <h2 style={{ fontSize: '1rem', marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={16} color="var(--gold)" /> Campaign Personal Bests (Local)
          </h2>
          <div className="glass-panel" style={{ overflowX: 'auto', marginBottom: 26 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left', color: 'var(--text-dim)' }}>
                  <th style={{ padding: '10px 14px' }}>#</th>
                  <th style={{ padding: '10px 14px' }}>Chamber</th>
                  <th style={{ padding: '10px 14px' }}>Stars</th>
                  <th style={{ padding: '10px 14px' }}>Fewest Echoes</th>
                  <th style={{ padding: '10px 14px' }}>Fastest Time</th>
                  <th style={{ padding: '10px 14px' }}>No-Conflict</th>
                </tr>
              </thead>
              <tbody>
                {CAMPAIGN_LEVELS.map((lvl) => {
                  const rec = save.levelProgress[lvl.id];
                  return (
                    <tr key={lvl.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td className="mono" style={{ padding: '9px 14px', color: 'var(--text-dim)' }}>
                        {String(lvl.number).padStart(2, '0')}
                      </td>
                      <td style={{ padding: '9px 14px', fontWeight: 600 }}>{lvl.name}</td>
                      <td style={{ padding: '9px 14px' }}>
                        <span className="star-row">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              size={13}
                              color={n <= (rec?.stars ?? 0) ? '#FBBF24' : '#334155'}
                              fill={n <= (rec?.stars ?? 0) ? '#FBBF24' : 'none'}
                            />
                          ))}
                        </span>
                      </td>
                      <td className="mono" style={{ padding: '9px 14px', color: rec?.completed ? 'var(--cyan)' : 'var(--text-dim)' }}>
                        {rec?.completed ? `${rec.bestTimelines}T (par ${lvl.parTimelines})` : '—'}
                      </td>
                      <td className="mono" style={{ padding: '9px 14px' }}>
                        {rec?.completed ? `${rec.bestTimeSeconds.toFixed(1)}s` : '—'}
                      </td>
                      <td style={{ padding: '9px 14px', color: rec?.noConflictClear ? 'var(--emerald)' : 'var(--text-dim)' }}>
                        {rec?.noConflictClear ? 'Clean ✓' : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* All Recorded Runs */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <h2 style={{ fontSize: '1rem', margin: 0 }}>Recorded Completion Log (Local)</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['all', 'campaign', 'daily', 'speedrun', 'paradox'] as const).map((m) => (
                <button
                  key={m}
                  className={`btn btn-xs ${filterMode === m ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setFilterMode(m)}
                  style={{ textTransform: 'capitalize' }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {entries.length === 0 ? (
            <div className="glass-panel" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              No local completions recorded yet. Clear any campaign, daily, paradox, or speedrun level to see your real ranking here!
            </div>
          ) : (
            <div className="glass-panel" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left', color: 'var(--text-dim)' }}>
                    <th style={{ padding: '9px 14px' }}>Rank</th>
                    <th style={{ padding: '9px 14px' }}>Level</th>
                    <th style={{ padding: '9px 14px' }}>Mode</th>
                    <th style={{ padding: '9px 14px' }}>Echoes</th>
                    <th style={{ padding: '9px 14px' }}>Time</th>
                    <th style={{ padding: '9px 14px' }}>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.slice(0, 40).map((e, i) => (
                    <tr key={e.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td className="mono" style={{ padding: '8px 14px', color: 'var(--gold)' }}>#{i + 1}</td>
                      <td style={{ padding: '8px 14px', fontWeight: 600 }}>{e.levelName}</td>
                      <td style={{ padding: '8px 14px' }}><span className="tag">{e.mode}</span></td>
                      <td className="mono" style={{ padding: '8px 14px', color: 'var(--cyan)' }}>{e.timelinesUsed}</td>
                      <td className="mono" style={{ padding: '8px 14px' }}>{e.timeSeconds.toFixed(2)}s</td>
                      <td className="mono" style={{ padding: '8px 14px', color: 'var(--text-dim)' }}>
                        {new Date(e.recordedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
