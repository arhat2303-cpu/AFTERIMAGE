import {
  ArrowLeft,
  Box,
  Calendar,
  Factory,
  Gauge,
  GitBranch,
  Play,
  Trash2,
  Wrench,
} from 'lucide-react';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { generateDailyLoopLevel, PARADOX_LEVELS } from '@/game/levels/specialLevels';
import { useAppStore } from '@/state/useAppStore';
import { getUtcDateKey } from '@/utils/math';

export function ModesScreen() {
  const save = useAppStore((s) => s.save);
  const customLevels = useAppStore((s) => s.customLevels);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);
  const startDailyLoop = useAppStore((s) => s.startDailyLoop);
  const startSandbox = useAppStore((s) => s.startSandbox);
  const startInfiniteFactory = useAppStore((s) => s.startInfiniteFactory);
  const openEditor = useAppStore((s) => s.openEditor);
  const deleteCustomLevel = useAppStore((s) => s.deleteCustomLevel);

  const today = getUtcDateKey();
  const dailyPreview = generateDailyLoopLevel(today);
  const doneToday = save.dailyCompletedDates.includes(today);

  return (
    <div className="subscreen" data-testid="modes-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <h1 className="subscreen-title">Special Modes</h1>
        </div>
      </header>

      <div className="subscreen-body">
        <div className="content-max">
          {/* Core Special Modes */}
          <div className="cards-grid" style={{ marginBottom: 30 }}>
            <div className="level-card" style={{ borderTop: '3px solid var(--cyan)' }}>
              <div>
                <span className="tag">{doneToday ? 'COMPLETED TODAY ✓' : 'DAILY SEED'}</span>
                <h3 style={{ margin: '10px 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Calendar size={18} color="var(--cyan)" /> Daily Loop
                </h3>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {dailyPreview.subtitle} · World: {dailyPreview.worldName}. Deterministic puzzle shared across every player on UTC date {today}.
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--gold)' }}>
                  Streak: {save.stats.dailyStreak}d
                </span>
                <button className="btn btn-primary btn-sm" onClick={startDailyLoop}>
                  <Play size={14} /> Launch
                </button>
              </div>
            </div>

            <div className="level-card" style={{ borderTop: '3px solid var(--coral)' }}>
              <div>
                <span className="tag tag-coral">AUTOMATION</span>
                <h3 style={{ margin: '10px 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Factory size={18} color="var(--coral)" /> Infinite Factory
                </h3>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Build an increasingly complex multi-Afterimage production line refining raw modules into double-value cores inside each 60-second cycle.
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--emerald)' }}>
                  Best Tier: {save.stats.bestInfiniteTier}
                </span>
                <button className="btn btn-primary btn-sm" onClick={startInfiniteFactory}>
                  <Play size={14} /> Launch
                </button>
              </div>
            </div>

            <div className="level-card" style={{ borderTop: '3px solid var(--emerald)' }}>
              <div>
                <span className="tag tag-emerald">PLAYGROUND</span>
                <h3 style={{ margin: '10px 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Box size={18} color="var(--emerald)" /> Sandbox Courtyard
                </h3>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Open sunlit testing arena containing pressure plates, crates, energy cubes, conveyors, rotating platform, elevator, teleporters, and refiner.
                </p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary btn-sm" onClick={startSandbox}>
                  <Play size={14} /> Enter
                </button>
              </div>
            </div>
          </div>

          {/* Paradox Mode */}
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <GitBranch size={19} color="var(--lavender)" /> Paradox Mode
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 0, marginBottom: 14 }}>
            Advanced trials crafted around object ownership handoffs, inverted NOT gates, conflict resolution, and Timeline Editor delay shifting.
          </p>
          <div className="cards-grid" style={{ marginBottom: 32 }}>
            {PARADOX_LEVELS.map((lvl) => {
              const cleared = save.stats.paradoxCleared.includes(lvl.id);
              return (
                <div key={lvl.id} className="level-card" style={{ borderTop: '3px solid var(--violet)' }}>
                  <div>
                    <span className={`tag ${cleared ? 'tag-emerald' : 'tag-violet'}`}>
                      {cleared
                        ? 'RESOLVED ✓'
                        : lvl.initialTimelines?.length
                          ? `PRE-SEEDED · ${lvl.initialTimelines.length} ECHO${lvl.initialTimelines.length === 1 ? '' : 'ES'}`
                          : 'PARADOX TRIAL'}
                    </span>
                    <h3 style={{ margin: '8px 0 4px' }}>{lvl.name}</h3>
                    <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>{lvl.objective}</p>
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => startLevel(lvl, 'paradox', true)}
                  >
                    <Play size={14} /> Play Paradox
                  </button>
                </div>
              );
            })}
          </div>

          {/* Speedrun Mode Quick Launch */}
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Gauge size={19} color="var(--gold)" /> Speedrun Mode
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
            {CAMPAIGN_LEVELS.map((lvl) => {
              const best = save.levelProgress[lvl.id]?.bestSpeedrunMs;
              return (
                <button
                  key={lvl.id}
                  className="btn btn-secondary btn-sm"
                  onClick={() => startLevel(lvl, 'speedrun', true)}
                >
                  <span className="mono" style={{ color: 'var(--gold)' }}>
                    {String(lvl.number).padStart(2, '0')}
                  </span>
                  {lvl.name}
                  {best && isFinite(best) && (
                    <span className="mono" style={{ color: 'var(--emerald)', fontSize: '0.7rem' }}>
                      {(best / 1000).toFixed(2)}s
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Saved Custom Levels */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <Wrench size={19} color="var(--cyan)" /> Custom Levels ({customLevels.length})
            </h2>
            <button className="btn btn-primary btn-sm" onClick={() => openEditor()}>
              + New Level
            </button>
          </div>
          {customLevels.length === 0 ? (
            <div className="glass-panel" style={{ padding: 20, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No custom levels saved yet. Launch the 3D Level Creator to build, validate, export, or import your own chambers!
            </div>
          ) : (
            <div className="cards-grid">
              {customLevels.map((lvl) => (
                <div key={lvl.id} className="level-card">
                  <div>
                    <span className="tag">{lvl.worldId}</span>
                    <h3 style={{ margin: '8px 0 4px' }}>{lvl.name}</h3>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {lvl.plates.length} plates · {lvl.switches.length} switches · {lvl.doors.length} doors · {lvl.items.length} items
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => startLevel(lvl, 'custom', true)}
                    >
                      <Play size={13} /> Play
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditor(lvl)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger btn-icon btn-sm"
                      onClick={() => void deleteCustomLevel(lvl.id)}
                      aria-label="Delete custom level"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
