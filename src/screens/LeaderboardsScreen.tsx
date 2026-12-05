import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CloudOff,
  Globe,
  HardDrive,
  Loader2,
  LogIn,
  RefreshCw,
  Star,
  Trophy,
  User,
} from 'lucide-react';
import { PlayerAvatar, SyncStatusBadge } from '@/components/SyncStatusBadge';
import {
  CHAPTER_DEFINITIONS,
  WORLD_DEFINITIONS,
  getChapterForLevel,
  getReleasedChapters,
  getWorldsForChapter,
} from '@/data/campaignRegistry';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { getCloudProvider, isBrowserOnline } from '@/services/glitchworksClient';
import { GLITCHWORKS_GAME_ID, type GlobalLeaderboardEntry } from '@/services/glitchworksTypes';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';

type BoardTab = 'global' | 'personal' | 'local';
type ModeFilter = 'all' | 'campaign' | 'daily' | 'speedrun' | 'paradox';
type SortMetric = 'timelines' | 'time' | 'stars';

export function LeaderboardsScreen() {
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);

  const accountUser = useAccountStore((s) => s.user);
  const syncStatus = useAccountStore((s) => s.syncStatus);
  const config = useAccountStore((s) => s.config);
  const openAuthModal = useAccountStore((s) => s.openAuthModal);

  const [boardTab, setBoardTab] = useState<BoardTab>('global');
  const [filterMode, setFilterMode] = useState<ModeFilter>('all');
  const [filterChapter, setFilterChapter] = useState<string>('all');
  const [filterWorld, setFilterWorld] = useState<string>('all');
  const [filterLevel, setFilterLevel] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortMetric>('timelines');

  const releasedChapters = getReleasedChapters(CHAPTER_DEFINITIONS);
  const availableWorlds =
    filterChapter === 'all' ? WORLD_DEFINITIONS : getWorldsForChapter(filterChapter);
  const availableLevels = CAMPAIGN_LEVELS.filter((lvl) => {
    if (filterChapter !== 'all' && getChapterForLevel(lvl)?.id !== filterChapter) return false;
    if (filterWorld !== 'all' && lvl.worldId !== filterWorld) return false;
    return true;
  });
  const allowedLevelIds = new Set(availableLevels.map((l) => l.id));

  const [globalEntries, setGlobalEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const fetchGlobal = useCallback(async () => {
    if (!isBrowserOnline()) {
      setGlobalError('You are currently offline. Showing offline status — switch to Local Rankings to view saved browser records.');
      setGlobalEntries([]);
      return;
    }
    if (!config.available) {
      setGlobalError('Online cloud rankings are not connected on this host yet. Local rankings remain fully active.');
      setGlobalEntries([]);
      return;
    }
    setGlobalLoading(true);
    setGlobalError(null);
    try {
      const rows = await getCloudProvider().getGlobalLeaderboard({
        gameId: GLITCHWORKS_GAME_ID,
        levelId: filterLevel === 'all' ? undefined : filterLevel,
        mode: filterMode === 'all' ? undefined : filterMode,
        scope: boardTab === 'personal' ? 'personal' : 'global',
        limit: 50,
      });
      setGlobalEntries(rows);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : 'Unable to load online rankings right now.'
      );
      setGlobalEntries([]);
    } finally {
      setGlobalLoading(false);
    }
  }, [boardTab, config.available, filterLevel, filterMode]);

  useEffect(() => {
    if (boardTab === 'global' || (boardTab === 'personal' && accountUser)) {
      void fetchGlobal();
    }
  }, [boardTab, accountUser, fetchGlobal]);

  const compareEntries = <T extends { timelinesUsed: number; timeSeconds: number; stars: number }>(
    a: T,
    b: T
  ): number => {
    if (sortBy === 'time') return a.timeSeconds - b.timeSeconds || a.timelinesUsed - b.timelinesUsed;
    if (sortBy === 'stars') return b.stars - a.stars || a.timelinesUsed - b.timelinesUsed || a.timeSeconds - b.timeSeconds;
    return a.timelinesUsed - b.timelinesUsed || a.timeSeconds - b.timeSeconds;
  };

  const matchesScope = (levelId: string) => {
    if (filterLevel !== 'all') return levelId === filterLevel;
    if (filterChapter !== 'all' || filterWorld !== 'all') return allowedLevelIds.has(levelId);
    return true;
  };

  const localEntries = save.leaderboard
    .filter((e) => (filterMode === 'all' || e.mode === filterMode) && matchesScope(e.levelId))
    .sort(compareEntries);

  const visibleGlobalEntries = globalEntries
    .filter((e) => (filterMode === 'all' || e.mode === filterMode) && matchesScope(e.levelId))
    .sort(compareEntries);

  return (
    <div className="subscreen" data-testid="leaderboards-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="subscreen-title">Leaderboards</h1>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
              {boardTab === 'global'
                ? 'Genuine online scores from registered GlitchWorks accounts · Zero fabricated players'
                : boardTab === 'personal'
                  ? 'Your personal best records across all 20 chambers'
                  : 'Authentic local records stored in this browser'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {accountUser ? (
            <SyncStatusBadge status={syncStatus} compact />
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openAuthModal('signin')}
              data-testid="btn-lb-signin"
            >
              <LogIn size={13} /> Sign In to Submit
            </button>
          )}
        </div>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* Primary Board Switcher */}
          <div className="guide-tabs" role="tablist" aria-label="Leaderboard view">
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'global'}
              className={`guide-tab ${boardTab === 'global' ? 'active' : ''}`}
              onClick={() => setBoardTab('global')}
              data-testid="tab-lb-global"
            >
              <Globe size={14} /> Global Rankings
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'personal'}
              className={`guide-tab ${boardTab === 'personal' ? 'active' : ''}`}
              onClick={() => setBoardTab('personal')}
              data-testid="tab-lb-personal"
            >
              <User size={14} /> Personal Bests
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === 'local'}
              className={`guide-tab ${boardTab === 'local' ? 'active' : ''}`}
              onClick={() => setBoardTab('local')}
              data-testid="tab-lb-local"
            >
              <HardDrive size={14} /> Local Rankings
            </button>
          </div>

          {/* Filters */}
          {(boardTab === 'global' || boardTab === 'local') && (
            <div className="lb-filter-bar">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['all', 'campaign', 'daily', 'speedrun', 'paradox'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn btn-xs ${filterMode === m ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setFilterMode(m)}
                  >
                    {m.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  className="lb-select"
                  aria-label="Filter by chapter"
                  value={filterChapter}
                  onChange={(e) => {
                    setFilterChapter(e.target.value);
                    setFilterWorld('all');
                    setFilterLevel('all');
                  }}
                >
                  <option value="all">All Chapters</option>
                  {releasedChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Ch. {ch.romanNumeral} · {ch.title}
                    </option>
                  ))}
                </select>
                <select
                  className="lb-select"
                  aria-label="Filter by world"
                  value={filterWorld}
                  onChange={(e) => {
                    setFilterWorld(e.target.value);
                    setFilterLevel('all');
                  }}
                >
                  <option value="all">All Worlds</option>
                  {availableWorlds.map((w) => (
                    <option key={w.id} value={w.id}>
                      W-{w.romanNumeral} · {w.name}
                    </option>
                  ))}
                </select>
                <select
                  className="lb-select"
                  aria-label="Filter by chamber"
                  value={filterLevel}
                  onChange={(e) => setFilterLevel(e.target.value)}
                >
                  <option value="all">All Chambers ({availableLevels.length})</option>
                  {availableLevels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {String(lvl.number).padStart(2, '0')} · {lvl.name}
                    </option>
                  ))}
                </select>
                <select
                  className="lb-select"
                  aria-label="Sort leaderboard"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMetric)}
                >
                  <option value="timelines">Sort: Min Timelines</option>
                  <option value="time">Sort: Fastest Time</option>
                  <option value="stars">Sort: Highest Stars</option>
                </select>
                {boardTab === 'global' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => void fetchGlobal()}
                    disabled={globalLoading}
                    aria-label="Refresh global rankings"
                  >
                    <RefreshCw size={12} className={globalLoading ? 'gw-spin' : ''} /> Refresh
                  </button>
                )}
              </div>
            </div>
          )}

          {/* GLOBAL ONLINE RANKINGS */}
          {boardTab === 'global' && (
            <div className="glass-panel" style={{ padding: 18 }} data-testid="lb-global-panel">
              <div className="lb-panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <Globe size={16} color="var(--cyan-electric)" /> Online Registered-Player Rankings
                </span>
                <span className="tag">REGISTERED SCORES</span>
              </div>

              {globalLoading ? (
                <div className="lb-empty">
                  <Loader2 size={18} className="gw-spin" />
                  <span>Loading live rankings from database...</span>
                </div>
              ) : globalError ? (
                <div className="lb-empty">
                  <CloudOff size={18} color="var(--text-dim)" />
                  <span>{globalError}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => setBoardTab('local')}
                  >
                    View Local Rankings
                  </button>
                </div>
              ) : globalEntries.length === 0 ? (
                <div className="lb-empty" data-testid="lb-global-empty">
                  <Trophy size={20} color="var(--cyan-electric)" />
                  <span>No registered player scores recorded for this filter yet.</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                    We never display fabricated players or scores.{' '}
                    {accountUser
                      ? 'Complete a chamber to set the first official record!'
                      : 'Sign in with a GlitchWorks Account and clear a chamber to claim #1.'}
                  </span>
                  {!accountUser && (
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => openAuthModal('signup')}
                    >
                      Create GlitchWorks Account
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="lb-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Player</th>
                        <th>Chamber</th>
                        <th>Mode</th>
                        <th>Timelines</th>
                        <th>Time</th>
                        <th>Stars</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleGlobalEntries.map((e, idx) => (
                        <tr key={e.id} className={e.isCurrentUser ? 'lb-row-me' : ''}>
                          <td className="mono" style={{ fontWeight: 700, color: idx < 3 ? 'var(--gold)' : 'var(--text-muted)' }}>
                            {idx + 1}
                          </td>
                          <td>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <PlayerAvatar
                                displayName={e.displayName}
                                avatarUrl={e.avatarUrl}
                                avatarColor={e.avatarColor}
                                size={22}
                              />
                              <span style={{ fontWeight: e.isCurrentUser ? 700 : 500 }}>
                                {e.displayName}
                              </span>
                              {e.isCurrentUser && <span className="gw-pill-micro mono">YOU</span>}
                            </div>
                          </td>
                          <td style={{ fontWeight: 500 }}>{e.levelName}</td>
                          <td>
                            <span className="tag" style={{ fontSize: '0.62rem' }}>
                              {e.mode}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--cyan-electric)', fontWeight: 700 }}>
                            {e.timelinesUsed}
                          </td>
                          <td className="mono">{e.timeSeconds.toFixed(2)}s</td>
                          <td>
                            <span style={{ display: 'inline-flex', gap: 2 }}>
                              {[1, 2, 3].map((n) => (
                                <Star
                                  key={n}
                                  size={12}
                                  fill={n <= e.stars ? '#FBBF24' : 'transparent'}
                                  color={n <= e.stars ? '#FBBF24' : 'rgba(148,163,184,0.35)'}
                                />
                              ))}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--text-dim)', fontSize: '0.76rem' }}>
                            {new Date(e.recordedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* PERSONAL BESTS ACROSS ALL 20 CHAMBERS */}
          {boardTab === 'personal' && (
            <div data-testid="lb-personal-panel">
              <div className="glass-panel" style={{ padding: 18, marginBottom: 18 }}>
                <div className="lb-panel-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                    <Trophy size={16} color="var(--gold)" /> Campaign Personal Bests ({CAMPAIGN_LEVELS.length} Chambers)
                  </span>
                  <span className="tag tag-emerald">
                    {CAMPAIGN_LEVELS.filter((l) => save.levelProgress[l.id]?.completed).length}/
                    {CAMPAIGN_LEVELS.length} CLEARED
                  </span>
                </div>
                <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                  {CAMPAIGN_LEVELS.map((lvl, idx) => {
                    const rec = save.levelProgress[lvl.id];
                    return (
                      <div key={lvl.id} className="lb-pb-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--cyan-electric)' }}>
                            CH {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span style={{ display: 'inline-flex', gap: 2 }}>
                            {[1, 2, 3].map((n) => (
                              <Star
                                key={n}
                                size={12}
                                fill={rec && n <= rec.stars ? '#FBBF24' : 'transparent'}
                                color={rec && n <= rec.stars ? '#FBBF24' : 'rgba(148,163,184,0.3)'}
                              />
                            ))}
                          </span>
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem', marginBottom: 8 }}>
                          {lvl.name}
                        </div>
                        {rec?.completed ? (
                          <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                            <span>{rec.bestTimelines} echoes</span>
                            <span>{rec.bestTimeSeconds.toFixed(1)}s</span>
                          </div>
                        ) : (
                          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                            Not cleared yet · Par {lvl.parTimelines}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {accountUser && globalEntries.length > 0 && (
                <div className="glass-panel" style={{ padding: 18 }}>
                  <div className="lb-panel-head">
                    <span style={{ fontWeight: 700 }}>Your Synced Online Submissions</span>
                    <span className="tag">{globalEntries.length} RUNS</span>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="lb-table">
                      <thead>
                        <tr>
                          <th>Chamber</th>
                          <th>Mode</th>
                          <th>Timelines</th>
                          <th>Time</th>
                          <th>Stars</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {globalEntries.slice(0, 20).map((e) => (
                          <tr key={e.id}>
                            <td style={{ fontWeight: 500 }}>{e.levelName}</td>
                            <td>
                              <span className="tag" style={{ fontSize: '0.62rem' }}>
                                {e.mode}
                              </span>
                            </td>
                            <td className="mono" style={{ color: 'var(--cyan-electric)' }}>
                              {e.timelinesUsed}
                            </td>
                            <td className="mono">{e.timeSeconds.toFixed(2)}s</td>
                            <td className="mono" style={{ color: 'var(--gold)' }}>
                              {'★'.repeat(e.stars)}
                            </td>
                            <td className="mono" style={{ color: 'var(--text-dim)', fontSize: '0.76rem' }}>
                              {new Date(e.recordedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* LOCAL BROWSER RANKINGS */}
          {boardTab === 'local' && (
            <div className="glass-panel" style={{ padding: 18 }} data-testid="lb-local-panel">
              <div className="lb-panel-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <HardDrive size={16} color="var(--cyan-electric)" /> Local Device History
                </span>
                <span className="tag">LOCAL STORAGE</span>
              </div>

              {localEntries.length === 0 ? (
                <div className="lb-empty">
                  <Trophy size={18} color="var(--text-dim)" />
                  <span>No local runs recorded for this filter yet. Complete a chamber to record your score!</span>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="lb-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Chamber</th>
                        <th>Mode</th>
                        <th>Timelines</th>
                        <th>Time</th>
                        <th>Stars</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {localEntries.map((e, i) => (
                        <tr key={e.id}>
                          <td className="mono" style={{ color: 'var(--text-muted)' }}>
                            {i + 1}
                          </td>
                          <td style={{ fontWeight: 500 }}>{e.levelName}</td>
                          <td>
                            <span className="tag" style={{ fontSize: '0.62rem' }}>
                              {e.mode}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--cyan-electric)', fontWeight: 700 }}>
                            {e.timelinesUsed}
                          </td>
                          <td className="mono">{e.timeSeconds.toFixed(2)}s</td>
                          <td>
                            <span style={{ display: 'inline-flex', gap: 2 }}>
                              {[1, 2, 3].map((n) => (
                                <Star
                                  key={n}
                                  size={12}
                                  fill={n <= e.stars ? '#FBBF24' : 'transparent'}
                                  color={n <= e.stars ? '#FBBF24' : 'rgba(148,163,184,0.35)'}
                                />
                              ))}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--text-dim)', fontSize: '0.76rem' }}>
                            {new Date(e.recordedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
