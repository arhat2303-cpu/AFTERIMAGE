import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  FastForward,
  Film,
  Layers,
  Lock,
  Play,
  Sparkles,
  Star,
  Timer,
} from 'lucide-react';
import {
  CHAPTER_DEFINITIONS,
  type ChapterDefinition,
  getChapterProgress,
  getDifficultyBadge,
  getOverallCampaignProgress,
  getReleasedChapters,
  getWorldProgress,
  getWorldsForChapter,
  isLevelUnlocked,
} from '@/data/campaignRegistry';
import { getCosmeticById } from '@/data/cosmetics';
import type { WorldThemeId } from '@/game/core/types';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { useAppStore } from '@/state/useAppStore';

export function CampaignScreen() {
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);
  const startLevel = useAppStore((s) => s.startLevel);
  const openChapterCompleteCinematic = useAppStore((s) => s.openChapterCompleteCinematic);

  // Hierarchical drill-down: null -> Chapters | chapterId -> Worlds | worldId -> Chambers
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedWorldId, setSelectedWorldId] = useState<WorldThemeId | null>(null);

  const chapters = useMemo(() => getReleasedChapters(CHAPTER_DEFINITIONS), []);
  const overall = useMemo(
    () => getOverallCampaignProgress(save.levelProgress, CAMPAIGN_LEVELS, chapters),
    [save.levelProgress, chapters]
  );

  // Temporal Bypass: bypassed chambers open progression without ever counting as completed.
  const bypassedCount = useMemo(
    () =>
      CAMPAIGN_LEVELS.filter(
        (l) => save.levelProgress[l.id]?.bypassed && !save.levelProgress[l.id]?.completed
      ).length,
    [save.levelProgress]
  );
  const availableCount = overall.completedLevels + bypassedCount;

  /** Dynamic unlock requirement copy — never hardcodes a chamber number or name. */
  const getUnlockRequirementLevel = (chapter: ChapterDefinition) =>
    chapter.unlockAfterLevelId
      ? CAMPAIGN_LEVELS.find((l) => l.id === chapter.unlockAfterLevelId)
      : undefined;

  const selectedChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) ?? null,
    [chapters, selectedChapterId]
  );

  const selectedChapterSummary = useMemo(
    () =>
      selectedChapter
        ? getChapterProgress(selectedChapter, save.levelProgress, CAMPAIGN_LEVELS, chapters)
        : null,
    [selectedChapter, save.levelProgress, chapters]
  );

  const chapterWorlds = useMemo(
    () => (selectedChapter ? getWorldsForChapter(selectedChapter.id) : []),
    [selectedChapter]
  );

  const selectedWorld = useMemo(
    () => chapterWorlds.find((w) => w.id === selectedWorldId) ?? null,
    [chapterWorlds, selectedWorldId]
  );

  const selectedWorldSummary = useMemo(
    () => (selectedWorld ? getWorldProgress(selectedWorld, save.levelProgress, CAMPAIGN_LEVELS) : null),
    [selectedWorld, save.levelProgress]
  );

  const handleBack = () => {
    if (selectedWorldId) {
      setSelectedWorldId(null);
    } else if (selectedChapterId) {
      setSelectedChapterId(null);
    } else {
      setScreen('menu');
    }
  };

  return (
    <div
      className="screen-shell"
      style={{
        minHeight: '100dvh',
        padding: '22px clamp(14px, 3vw, 38px) 44px',
        background:
          'radial-gradient(ellipse at 20% 0%, rgba(34,211,238,0.12) 0%, transparent 48%), radial-gradient(ellipse at 85% 15%, rgba(168,85,247,0.15) 0%, transparent 52%), #070b14',
        overflowY: 'auto',
      }}
    >
      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        {/* Top bar & Dynamic Breadcrumb */}
        <header
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 22,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={handleBack}>
              <ArrowLeft size={15} />
              {selectedWorld ? 'Worlds' : selectedChapter ? 'Chapters' : 'Menu'}
            </button>

            <nav
              aria-label="Campaign navigation"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.84rem',
                color: 'var(--text-dim)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedChapterId(null);
                  setSelectedWorldId(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: !selectedChapter ? '#F8FAFC' : 'var(--text-dim)',
                  fontWeight: !selectedChapter ? 700 : 500,
                  cursor: 'pointer',
                  padding: '2px 4px',
                }}
              >
                Campaign
              </button>
              {selectedChapter && (
                <>
                  <ChevronRight size={14} />
                  <button
                    type="button"
                    onClick={() => setSelectedWorldId(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: !selectedWorld ? '#F8FAFC' : 'var(--text-dim)',
                      fontWeight: !selectedWorld ? 700 : 500,
                      cursor: 'pointer',
                      padding: '2px 4px',
                    }}
                  >
                    Chapter {selectedChapter.romanNumeral}
                  </button>
                </>
              )}
              {selectedWorld && (
                <>
                  <ChevronRight size={14} />
                  <span style={{ color: selectedWorld.accentHex, fontWeight: 700 }}>
                    World {selectedWorld.romanNumeral} · {selectedWorld.name}
                  </span>
                </>
              )}
            </nav>
          </div>

          {/* Dynamic Overall Progress Stats (zero hardcoded totals) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="tag mono">
              {overall.completedLevels} / {overall.totalLevels} Chambers ({overall.percent}%)
            </span>
            <span
              className="tag mono"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              title="Chambers available to play (completed + bypassed)"
            >
              Available {availableCount}/{overall.totalLevels}
            </span>
            {bypassedCount > 0 && (
              <span
                className="tag mono"
                style={{
                  color: '#C4B5FD',
                  borderColor: 'rgba(168,85,247,0.5)',
                  background: 'rgba(168,85,247,0.14)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
                title="Bypassed chambers are not completed — return and clear them anytime"
              >
                <FastForward size={13} /> Bypassed {bypassedCount}
              </span>
            )}
            <span
              className="tag mono"
              style={{ color: '#FDE68A', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Star size={13} fill="#FDE68A" /> {overall.totalStars} / {overall.maxStars}
            </span>
            <span className="coin-badge mono">
              <Coins size={13} /> {save.glitchCoins}
            </span>
          </div>
        </header>

        {/* ================================================================
            VIEW 1 — CHAPTER SELECTION
           ================================================================ */}
        {!selectedChapter && (
          <section>
            <div style={{ marginBottom: 22 }}>
              <div
                className="mono"
                style={{ fontSize: '0.74rem', letterSpacing: '0.24em', color: '#22D3EE', fontWeight: 700 }}
              >
                STORY CAMPAIGN · {overall.totalChapters} AVAILABLE CHAPTERS
              </div>
              <h1 style={{ fontSize: 'clamp(1.65rem, 3.6vw, 2.4rem)', fontWeight: 900, margin: '4px 0 6px' }}>
                Select a Chapter
              </h1>
              <p style={{ color: 'var(--text-dim)', fontSize: '0.92rem', maxWidth: 640, margin: 0 }}>
                Explore deterministic 60-second time-loop chambers across connected chapters. Complete Chapter I to unlock Chapter II — and future chapters will extend this timeline.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
                gap: 20,
              }}
            >
              {chapters.map((chapter) => {
                const summary = getChapterProgress(chapter, save.levelProgress, CAMPAIGN_LEVELS, chapters);
                const worlds = getWorldsForChapter(chapter.id);
                const finaleCleared = chapter.finaleLevelId
                  ? Boolean(save.levelProgress[chapter.finaleLevelId]?.completed)
                  : false;
                const rewardCos = chapter.completionRewardCosmeticId
                  ? getCosmeticById(chapter.completionRewardCosmeticId)
                  : null;
                const rewardOwned = rewardCos ? save.ownedCosmetics.includes(rewardCos.id) : false;

                return (
                  <article
                    key={chapter.id}
                    className="glass"
                    style={{
                      position: 'relative',
                      borderRadius: 22,
                      padding: '26px 24px',
                      background: chapter.bgGradient,
                      border: `1px solid ${summary.unlocked ? `${chapter.accentHex}55` : 'rgba(148,163,184,0.22)'}`,
                      boxShadow: summary.unlocked
                        ? `0 18px 48px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08)`
                        : '0 12px 30px rgba(0,0,0,0.35)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 16,
                      transition: 'transform 220ms ease, border-color 220ms ease',
                      opacity: summary.unlocked ? 1 : 0.84,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginBottom: 10,
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.76rem',
                            letterSpacing: '0.22em',
                            fontWeight: 800,
                            color: chapter.accentHex,
                          }}
                        >
                          CHAPTER {chapter.romanNumeral}
                        </span>
                        {summary.completed ? (
                          <span
                            className="tag mono"
                            style={{
                              background: 'rgba(16,185,129,0.2)',
                              color: '#6EE7B7',
                              borderColor: 'rgba(16,185,129,0.45)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <CheckCircle2 size={13} /> COMPLETED
                          </span>
                        ) : summary.unlocked ? (
                          <span
                            className="tag mono"
                            style={{
                              background: `${chapter.accentHex}22`,
                              color: '#F8FAFC',
                              borderColor: `${chapter.accentHex}55`,
                            }}
                          >
                            UNLOCKED · {summary.percent}%
                          </span>
                        ) : (
                          <span
                            className="tag mono"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              color: '#CBD5E1',
                            }}
                          >
                            <Lock size={12} />{' '}
                            {(() => {
                              const req = getUnlockRequirementLevel(chapter);
                              return req
                                ? `COMPLETE CHAMBER ${req.number}`
                                : 'COMPLETE PREVIOUS CHAPTER';
                            })()}
                          </span>
                        )}
                      </div>

                      <h2 style={{ fontSize: '1.75rem', fontWeight: 900, margin: '0 0 4px', color: '#F8FAFC' }}>
                        {chapter.title}
                      </h2>
                      <div style={{ fontSize: '0.84rem', color: chapter.secondaryHex, fontWeight: 600, marginBottom: 10 }}>
                        {chapter.subtitle}
                      </div>
                      <p style={{ fontSize: '0.88rem', lineHeight: 1.55, color: 'rgba(226,232,240,0.82)', margin: '0 0 14px' }}>
                        {chapter.description}
                      </p>

                      {/* World Preview Pills */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                        {worlds.map((w) => {
                          const wp = getWorldProgress(w, save.levelProgress, CAMPAIGN_LEVELS);
                          return (
                            <span
                              key={w.id}
                              style={{
                                fontSize: '0.72rem',
                                padding: '4px 9px',
                                borderRadius: 999,
                                background: 'rgba(5, 10, 20, 0.5)',
                                border: `1px solid ${wp.completed ? w.accentHex : 'rgba(255,255,255,0.14)'}`,
                                color: wp.completed ? '#F8FAFC' : 'rgba(226,232,240,0.78)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                            >
                              <span
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  background: w.accentHex,
                                }}
                              />
                              {w.romanNumeral} · {w.name}
                            </span>
                          );
                        })}
                      </div>

                      {/* Chapter Completion Bar */}
                      <div style={{ marginBottom: 10 }}>
                        <div
                          className="mono"
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.76rem',
                            color: 'rgba(226,232,240,0.85)',
                            marginBottom: 6,
                          }}
                        >
                          <span>
                            {summary.completedLevels} / {summary.totalLevels} Chambers
                          </span>
                          <span style={{ color: '#FDE68A', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Star size={12} fill="#FDE68A" /> {summary.starsEarned} / {summary.maxStars}
                          </span>
                        </div>
                        <div
                          style={{
                            height: 7,
                            borderRadius: 999,
                            background: 'rgba(2,6,23,0.6)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${summary.percent}%`,
                              height: '100%',
                              background: `linear-gradient(90deg, ${chapter.accentHex}, ${chapter.secondaryHex})`,
                              transition: 'width 350ms ease',
                            }}
                          />
                        </div>
                      </div>

                      {rewardCos && (
                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: rewardOwned ? '#6EE7B7' : '#FDE68A',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '5px 10px',
                            borderRadius: 8,
                            background: 'rgba(2,6,23,0.45)',
                            border: '1px solid rgba(253,230,138,0.28)',
                          }}
                        >
                          <Sparkles size={13} />
                          Chapter Reward: <strong>{rewardCos.name}</strong>
                          {rewardOwned ? ' (Unlocked)' : ''}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}>
                      <button
                        className="btn btn-primary"
                        style={{ flex: '1 1 160px' }}
                        onClick={() => setSelectedChapterId(chapter.id)}
                      >
                        Explore {worlds.length} Worlds <ChevronRight size={16} />
                      </button>
                      {summary.unlocked && summary.nextPlayableLevel && (
                        <button
                          className="btn btn-secondary"
                          onClick={() => startLevel(summary.nextPlayableLevel!, 'campaign', true)}
                        >
                          <Play size={15} />
                          {summary.completedLevels > 0 ? `Continue #${summary.nextPlayableLevel.number}` : 'Start'}
                        </button>
                      )}
                      {chapter.hasCompletionCinematic && finaleCleared && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => openChapterCompleteCinematic(chapter.id)}
                          title="Replay Chapter II Completion Cinematic"
                        >
                          <Film size={15} /> Cinematic
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 2 — WORLD SELECTION WITHIN SELECTED CHAPTER
           ================================================================ */}
        {selectedChapter && !selectedWorld && selectedChapterSummary && (
          <section>
            <div
              className="glass"
              style={{
                borderRadius: 20,
                padding: '22px 24px',
                background: selectedChapter.bgGradient,
                border: `1px solid ${selectedChapter.accentHex}50`,
                marginBottom: 22,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
              }}
            >
              <div>
                <div
                  className="mono"
                  style={{ fontSize: '0.75rem', letterSpacing: '0.24em', color: selectedChapter.accentHex, fontWeight: 800 }}
                >
                  CHAPTER {selectedChapter.romanNumeral} · {chapterWorlds.length} WORLDS
                </div>
                <h1 style={{ fontSize: 'clamp(1.5rem, 3.4vw, 2.2rem)', fontWeight: 900, margin: '4px 0' }}>
                  {selectedChapter.title}
                </h1>
                <div style={{ fontSize: '0.86rem', color: 'rgba(226,232,240,0.82)' }}>
                  {selectedChapterSummary.completedLevels} / {selectedChapterSummary.totalLevels} chambers cleared ·{' '}
                  {selectedChapterSummary.starsEarned} / {selectedChapterSummary.maxStars} stars ({selectedChapterSummary.percent}%)
                  {(() => {
                    const bypassedInChapter = selectedChapterSummary.levels.filter(
                      (l) => save.levelProgress[l.id]?.bypassed && !save.levelProgress[l.id]?.completed
                    ).length;
                    return bypassedInChapter > 0 ? (
                      <span style={{ color: '#C4B5FD' }}> · {bypassedInChapter} bypassed</span>
                    ) : null;
                  })()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {!selectedChapterSummary.unlocked && (
                  <span className="tag mono" style={{ color: '#FDE68A' }}>
                    <Lock size={13} />{' '}
                    {(() => {
                      const req = getUnlockRequirementLevel(selectedChapter);
                      return req
                        ? `Clear Chamber ${req.number} (${req.name}) to unlock`
                        : 'Complete the previous chapter to unlock';
                    })()}
                  </span>
                )}
                {selectedChapterSummary.unlocked && selectedChapterSummary.nextPlayableLevel && (
                  <button
                    className="btn btn-primary"
                    onClick={() => startLevel(selectedChapterSummary.nextPlayableLevel!, 'campaign', true)}
                  >
                    <Play size={16} /> Continue: #{selectedChapterSummary.nextPlayableLevel.number}{' '}
                    {selectedChapterSummary.nextPlayableLevel.name}
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))',
                gap: 16,
              }}
            >
              {chapterWorlds.map((world) => {
                const wp = getWorldProgress(world, save.levelProgress, CAMPAIGN_LEVELS);
                const rewardCos = world.completionRewardCosmeticId
                  ? getCosmeticById(world.completionRewardCosmeticId)
                  : null;
                const rewardOwned = rewardCos ? save.ownedCosmetics.includes(rewardCos.id) : false;

                return (
                  <article
                    key={world.id}
                    className="glass"
                    style={{
                      borderRadius: 18,
                      padding: '20px 18px',
                      background: world.bgGradient,
                      border: `1px solid ${wp.unlocked ? `${world.accentHex}58` : 'rgba(148,163,184,0.2)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 14,
                      opacity: wp.unlocked ? 1 : 0.78,
                    }}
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
                          style={{
                            fontSize: '0.73rem',
                            fontWeight: 800,
                            letterSpacing: '0.2em',
                            color: world.accentHex,
                          }}
                        >
                          WORLD {world.romanNumeral}
                        </span>
                        {wp.completed ? (
                          <span style={{ color: '#6EE7B7', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CheckCircle2 size={14} /> Complete
                          </span>
                        ) : !wp.unlocked ? (
                          <span style={{ color: '#94A3B8', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Lock size={13} /> Locked
                          </span>
                        ) : (
                          <span className="mono" style={{ fontSize: '0.75rem', color: '#E2E8F0' }}>
                            {wp.percent}%
                          </span>
                        )}
                      </div>

                      <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 3px', color: '#F8FAFC' }}>
                        {world.name}
                      </h3>
                      <div style={{ fontSize: '0.8rem', color: 'rgba(226,232,240,0.72)', marginBottom: 10 }}>
                        {world.subtitle}
                      </div>

                      {/* Signature mechanics */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
                        {world.mechanicsHighlights.map((m) => (
                          <span
                            key={m}
                            style={{
                              fontSize: '0.68rem',
                              padding: '3px 8px',
                              borderRadius: 6,
                              background: 'rgba(2,6,23,0.48)',
                              color: world.secondaryHex,
                              border: `1px solid ${world.accentHex}38`,
                            }}
                          >
                            {m}
                          </span>
                        ))}
                      </div>

                      {/* World Progress Bar */}
                      <div
                        className="mono"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.74rem',
                          marginBottom: 5,
                        }}
                      >
                        <span>
                          {wp.completedLevels}/{wp.totalLevels} Chambers
                        </span>
                        <span style={{ color: '#FDE68A', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Star size={12} fill="#FDE68A" /> {wp.starsEarned}/{wp.maxStars}
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          borderRadius: 999,
                          background: 'rgba(2,6,23,0.58)',
                          overflow: 'hidden',
                          marginBottom: rewardCos ? 10 : 0,
                        }}
                      >
                        <div
                          style={{
                            width: `${wp.percent}%`,
                            height: '100%',
                            background: `linear-gradient(90deg, ${world.accentHex}, ${world.secondaryHex})`,
                          }}
                        />
                      </div>

                      {rewardCos && (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: rewardOwned ? '#6EE7B7' : '#FDE68A',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <Award size={13} />
                          Reward: <strong>{rewardCos.name}</strong>
                          {rewardOwned ? ' ✓' : ''}
                        </div>
                      )}
                    </div>

                    <button
                      className={wp.unlocked ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      onClick={() => setSelectedWorldId(world.id)}
                    >
                      View {wp.totalLevels} Chambers <ChevronRight size={15} />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 3 — CHAMBER SELECTION WITHIN SELECTED WORLD
           ================================================================ */}
        {selectedChapter && selectedWorld && selectedWorldSummary && (
          <section>
            <div
              className="glass"
              style={{
                borderRadius: 20,
                padding: '22px 24px',
                background: selectedWorld.bgGradient,
                border: `1px solid ${selectedWorld.accentHex}55`,
                marginBottom: 20,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div
                  className="mono"
                  style={{ fontSize: '0.74rem', letterSpacing: '0.22em', color: selectedWorld.accentHex, fontWeight: 800 }}
                >
                  CHAPTER {selectedChapter.romanNumeral} · WORLD {selectedWorld.romanNumeral}
                </div>
                <h1 style={{ fontSize: 'clamp(1.45rem, 3.2vw, 2.1rem)', fontWeight: 900, margin: '4px 0' }}>
                  {selectedWorld.name}
                </h1>
                <div style={{ fontSize: '0.85rem', color: 'rgba(226,232,240,0.82)' }}>
                  {selectedWorld.subtitle} · {selectedWorldSummary.completedLevels}/{selectedWorldSummary.totalLevels} completed ·{' '}
                  {selectedWorldSummary.starsEarned}/{selectedWorldSummary.maxStars} stars
                </div>
              </div>
              {selectedWorld.completionRewardLabel && (
                <div
                  className="tag"
                  style={{
                    background: 'rgba(2,6,23,0.52)',
                    borderColor: `${selectedWorld.accentHex}66`,
                    color: '#FDE68A',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Award size={14} /> World Clear Reward: {selectedWorld.completionRewardLabel}
                </div>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))',
                gap: 16,
              }}
            >
              {selectedWorldSummary.levels.map((level) => {
                const rec = save.levelProgress[level.id];
                const unlocked = isLevelUnlocked(level, save.levelProgress, CAMPAIGN_LEVELS);
                const stars = rec?.stars ?? 0;
                const diff = getDifficultyBadge(level);
                const bypassed = Boolean(rec?.bypassed && !rec?.completed);

                return (
                  <article
                    key={level.id}
                    className="glass"
                    style={{
                      borderRadius: 18,
                      padding: '18px 18px 16px',
                      border: `1px solid ${
                        rec?.completed
                          ? `${selectedWorld.accentHex}66`
                          : bypassed
                            ? 'rgba(168,85,247,0.55)'
                            : unlocked
                              ? 'rgba(248,250,252,0.18)'
                              : 'rgba(148,163,184,0.12)'
                      }`,
                      background: 'rgba(12, 18, 34, 0.78)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 12,
                      opacity: unlocked ? 1 : 0.65,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          marginBottom: 8,
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 800,
                            color: selectedWorld.accentHex,
                          }}
                        >
                          CHAMBER {String(level.number).padStart(2, '0')}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {bypassed && (
                            <span
                              className="mono"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: '0.67rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: 999,
                                color: '#C4B5FD',
                                border: '1px solid rgba(168,85,247,0.55)',
                                background: 'rgba(168,85,247,0.16)',
                              }}
                              title="Bypassed — not completed. Return and clear this chamber anytime for stars and rewards."
                            >
                              <FastForward size={11} /> BYPASSED
                            </span>
                          )}
                          <span
                            className="mono"
                            style={{
                              fontSize: '0.67rem',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              color: diff.color,
                              border: `1px solid ${diff.color}55`,
                              background: `${diff.color}18`,
                            }}
                          >
                            {diff.label}
                          </span>
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.16rem', fontWeight: 800, margin: '0 0 4px', color: '#F8FAFC' }}>
                        {level.name}
                      </h3>
                      <p
                        style={{
                          fontSize: '0.8rem',
                          lineHeight: 1.48,
                          color: 'rgba(203,213,225,0.82)',
                          margin: '0 0 12px',
                        }}
                      >
                        {level.objective}
                      </p>

                      {/* Stars & Reward */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 10,
                        }}
                      >
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              size={16}
                              color={n <= stars ? '#FDE68A' : 'rgba(148,163,184,0.35)'}
                              fill={n <= stars ? '#FDE68A' : 'none'}
                            />
                          ))}
                        </div>
                        <span className="mono" style={{ fontSize: '0.72rem', color: '#FBBF24' }}>
                          Par: {level.parTimelines}T · {level.parSeconds}s
                        </span>
                      </div>

                      {/* Personal Bests */}
                      <div
                        className="mono"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 6,
                          fontSize: '0.72rem',
                          color: 'var(--text-dim)',
                        }}
                      >
                        <div style={{ padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Clock size={12} />
                          {rec?.completed ? `${rec.bestTimeSeconds.toFixed(1)}s` : '—'}
                        </div>
                        <div style={{ padding: '6px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Layers size={12} />
                          {rec?.completed ? `${rec.bestTimelines} Echo${rec.bestTimelines === 1 ? '' : 'es'}` : '—'}
                        </div>
                      </div>
                    </div>

                    {unlocked ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1 }}
                          onClick={() => startLevel(level, 'campaign', true)}
                        >
                          <Play size={14} /> {rec?.completed ? 'Replay' : 'Play'}
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          title="Launch in Speedrun Mode"
                          onClick={() => startLevel(level, 'speedrun', true)}
                        >
                          <Timer size={14} />
                        </button>
                      </div>
                    ) : (
                      <button className="btn btn-ghost btn-sm" disabled style={{ opacity: 0.7 }}>
                        <Lock size={14} /> Complete Chamber {(level.number ?? 2) - 1}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
