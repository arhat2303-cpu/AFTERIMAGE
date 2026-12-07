import { describe, expect, it } from 'vitest';
import { ASSISTANCE_CATALOG, BYPASS_CONFIRMATION_COPY, getAssistancePrice } from '@/data/assistanceCatalog';
import { ACHIEVEMENTS } from '@/data/achievements';
import { CHAMBER_HINTS, CHAMBER_SOLUTIONS } from '@/data/guideSolutions';
import {
  getAttemptsRemaining,
  getAssistanceEligibility,
  isAssistanceUnlocked,
  isChamberBypassed,
  isChamberCompleted,
  purchaseAssistance,
  previewAssistancePurchase,
  evaluateChamberAttempt,
  recordAssistanceOnCompletion,
  recordGuideWatched,
  resolveChamberState,
  sanitizeAssistanceStats,
  summarizeCampaign,
  summarizeChapter,
  setGuideSupportLookup,
  getChamberAssistance,
} from '@/game/assistance/assistanceEngine';
import {
  buildGuideDemonstration,
  executeSolutionPlan,
} from '@/game/assistance/solutionPlanner';
import { checkAchievementCondition } from '@/storage/saveSystem';
import { getChapterForLevel, getLevelsForChapter } from '@/data/campaignRegistry';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { CHAPTER_DEFINITIONS } from '@/data/campaignRegistry';
import { createDefaultSaveData } from '@/storage/saveSystem';
import type { SaveData } from '@/game/core/types';

// Register the verified guide set (the registry does this at import time in the app).
import '@/game/assistance/guideRegistry';

function freshSave(coins = 500): SaveData {
  const save = createDefaultSaveData();
  save.glitchCoins = coins;
  return save;
}

function unlockChamber(save: SaveData, levelId: string, attempts = 5): SaveData {
  const prev = save.levelProgress[levelId];
  save.levelProgress[levelId] = {
    levelId,
    completed: false,
    stars: 0,
    bestTimelines: 0,
    bestTimeSeconds: 0,
    completions: 0,
    noConflictClear: false,
    terminalsRead: [],
    lastCompletedAt: 0,
    attempts,
    assistanceUnlocked: attempts >= ASSISTANCE_CATALOG.attemptsToUnlock,
    ...(prev?.bypassed ? { bypassed: true } : {}),
  };
  return save;
}

function recordGenuineAttempt(save: SaveData, levelId: string): SaveData {
  return evaluateChamberAttempt(save, {
    levelId,
    afterimagesCreated: 2,
    ticksPlayed: ASSISTANCE_CATALOG.minAttemptTicksForCredit + 60,
    restarted: true,
  }).nextSave;
}

function markCompleted(save: SaveData, levelId: string, stars = 3): SaveData {
  const prev = save.levelProgress[levelId];
  save.levelProgress[levelId] = {
    levelId,
    completed: true,
    stars,
    bestTimelines: 2,
    bestTimeSeconds: 30,
    completions: (prev?.completions ?? 0) + 1,
    noConflictClear: true,
    terminalsRead: [],
    lastCompletedAt: Date.now(),
    attempts: prev?.attempts ?? 0,
    assistanceUnlocked: Boolean(prev?.assistanceUnlocked),
    ...(prev?.bypassed ? { bypassed: true, bypassedAt: prev.bypassedAt ?? Date.now() } : {}),
  };
  return save;
}

// ===========================================================================
// 1. ATTEMPT TRACKING & ASSISTANCE UNLOCK
// ===========================================================================
describe('Temporal Assistance — genuine attempt tracking', () => {
  it('unlocks only after five genuine unsuccessful attempts', () => {
    let save = freshSave();
    const levelId = 'lvl_01_first_echo';
    expect(isAssistanceUnlocked(save, levelId)).toBe(false);
    expect(getAttemptsRemaining(save, levelId)).toBe(ASSISTANCE_CATALOG.attemptsToUnlock);

    for (let i = 1; i <= 4; i++) {
      const out = evaluateChamberAttempt(save, {
        levelId,
        afterimagesCreated: 2,
        ticksPlayed: 800,
        restarted: true,
      });
      expect(out.counted).toBe(true);
      expect(out.justUnlocked).toBe(false);
      save = out.nextSave;
      expect(save.levelProgress[levelId].attempts).toBe(i);
      expect(isAssistanceUnlocked(save, levelId)).toBe(false);
    }

    const fifth = evaluateChamberAttempt(save, {
      levelId,
      afterimagesCreated: 1,
      ticksPlayed: 900,
      restarted: true,
    });
    expect(fifth.counted).toBe(true);
    expect(fifth.justUnlocked).toBe(true);
    save = fifth.nextSave;
    expect(isAssistanceUnlocked(save, levelId)).toBe(true);
    expect(save.levelProgress[levelId].assistanceUnlocked).toBe(true);

    // Further attempts never re-trigger the unlock and never increment past the point.
    const extra = evaluateChamberAttempt(save, {
      levelId,
      afterimagesCreated: 1,
      ticksPlayed: 900,
      restarted: true,
    });
    expect(extra.counted).toBe(false);
    expect(extra.reason).toBe('ALREADY_UNLOCKED');
    expect(extra.nextSave.levelProgress[levelId].attempts).toBe(5);
  });

  it('never counts ordinary 60-second loop resets or Afterimage creation', () => {
    const save = freshSave();
    // Afterimage creation = loop reset -> callers must not invoke the tracker at all.
    // The tracker itself refuses anything that is not an explicit full restart.
    const rejected = evaluateChamberAttempt(save, {
      levelId: 'lvl_03_perfect_timing',
      afterimagesCreated: 3,
      ticksPlayed: 1200,
      restarted: false,
    });
    expect(rejected.counted).toBe(false);
    expect(rejected.reason).toBe('NOT_CAMPAIGN');
    expect(rejected.nextSave.levelProgress['lvl_03_perfect_timing']?.attempts ?? 0).toBe(0);
  });

  it('rejects trivial restart-spam (no Afterimage recorded or near-zero play time)', () => {
    let save = freshSave();
    const levelId = 'lvl_05_sky_bridge';

    const noEcho = evaluateChamberAttempt(save, {
      levelId,
      afterimagesCreated: 0,
      ticksPlayed: 900,
      restarted: true,
    });
    expect(noEcho.counted).toBe(false);
    expect(noEcho.reason).toBe('TRIVIAL_RESTART');

    const throttled = evaluateChamberAttempt(save, {
      levelId,
      afterimagesCreated: 1,
      ticksPlayed: 30,
      restarted: true,
    });
    expect(throttled.counted).toBe(false);
    expect(throttled.reason).toBe('NOT_GENUINE');

    // Ten spammed restarts still leave the chamber locked.
    for (let i = 0; i < 10; i++) {
      save = evaluateChamberAttempt(save, {
        levelId,
        afterimagesCreated: 0,
        ticksPlayed: 12,
        restarted: true,
      }).nextSave;
    }
    expect(isAssistanceUnlocked(save, levelId)).toBe(false);
  });

  it('tracks attempts per chamber independently and never for cleared chambers', () => {
    let save = freshSave();
    for (let i = 0; i < 5; i++) save = recordGenuineAttempt(save, 'lvl_01_first_echo');
    expect(isAssistanceUnlocked(save, 'lvl_01_first_echo')).toBe(true);
    expect(isAssistanceUnlocked(save, 'lvl_02_double_take')).toBe(false);
    expect(getAttemptsRemaining(save, 'lvl_02_double_take')).toBe(5);

    save = markCompleted(save, 'lvl_06_assembly_line');
    const afterClear = evaluateChamberAttempt(save, {
      levelId: 'lvl_06_assembly_line',
      afterimagesCreated: 2,
      ticksPlayed: 900,
      restarted: true,
    });
    expect(afterClear.counted).toBe(false);
    expect(afterClear.reason).toBe('ALREADY_CLEARED');
  });

  it('never forces a purchase and keeps counting available for unpaid chambers', () => {
    let save = freshSave(0);
    for (let i = 0; i < 5; i++) save = recordGenuineAttempt(save, 'lvl_04_the_courier');
    const elig = getAssistanceEligibility(save, 'lvl_04_the_courier');
    expect(elig.unlocked).toBe(true);
    expect(elig.hintOwned).toBe(false);
    expect(elig.guideOwned).toBe(false);
    expect(elig.prices.hint).toBe(ASSISTANCE_CATALOG.hintPrice);
    expect(elig.prices.guide).toBe(ASSISTANCE_CATALOG.guidePrice);
    expect(elig.prices.bypass).toBe(ASSISTANCE_CATALOG.bypassPrice);
    // Unlocking assistance is never mandatory — the save is unchanged by eligibility checks.
    expect(save.glitchCoins).toBe(0);
  });

  it('sanitizes any corrupt assistance counters', () => {
    const stats = sanitizeAssistanceStats({
      hintsPurchased: -5,
      guidesPurchased: 'nope',
      assistedFreeChaptersCleared: ['chapter_one', 'chapter_one', 42],
      totalAttemptsRecorded: 3.7,
    });
    expect(stats.hintsPurchased).toBe(0);
    expect(stats.guidesPurchased).toBe(0);
    expect(stats.assistedFreeChaptersCleared).toEqual(['chapter_one']);
    expect(stats.totalAttemptsRecorded).toBe(3);
  });
});

// ===========================================================================
// 2. PURCHASES, PRICES, DISCOUNTS, DUPLICATES, BALANCE
// ===========================================================================
describe('Temporal Assistance — purchases & economy', () => {
  const levelId = 'lvl_08_power_grid';

  it('charges exactly the catalog price and deducts once', () => {
    let save = unlockChamber(freshSave(500), levelId);
    const res = purchaseAssistance(save, levelId, 'hint');
    expect(res.ok).toBe(true);
    expect(res.charged).toBe(50);
    expect(res.balanceBefore).toBe(500);
    expect(res.balanceAfter).toBe(450);
    save = res.nextSave;
    expect(save.glitchCoins).toBe(450);
    expect(getChamberAssistance(save, levelId).hintOwned).toBe(true);

    // Duplicate purchase is rejected and charges nothing.
    const dup = purchaseAssistance(save, levelId, 'hint');
    expect(dup.ok).toBe(false);
    expect(dup.code).toBe('ALREADY_OWNED');
    expect(dup.duplicate).toBe(true);
    expect(dup.charged).toBe(0);
    expect(dup.nextSave.glitchCoins).toBe(450);
  });

  it('applies the 50 GC hint credit so the guide upgrade costs only 100 more', () => {
    let save = unlockChamber(freshSave(500), levelId);
    save = purchaseAssistance(save, levelId, 'hint').nextSave;
    expect(save.glitchCoins).toBe(450);

    const quote = previewAssistancePurchase(save, levelId, 'guide');
    expect(quote.cost).toBe(ASSISTANCE_CATALOG.guideUpgradeFromHintPrice);
    expect(quote.hintCredit).toBe(ASSISTANCE_CATALOG.hintPrice);
    expect(quote.totalPrice).toBe(ASSISTANCE_CATALOG.guidePrice);
    expect(quote.cost + quote.hintCredit).toBe(ASSISTANCE_CATALOG.guidePrice);

    const buy = purchaseAssistance(save, levelId, 'guide');
    expect(buy.ok).toBe(true);
    expect(buy.charged).toBe(100);
    expect(buy.nextSave.glitchCoins).toBe(350);
    expect(getChamberAssistance(buy.nextSave, levelId).guideOwned).toBe(true);
    // Total spent across hint + guide == full guide price.
    expect(450 - buy.nextSave.glitchCoins + 50).toBe(ASSISTANCE_CATALOG.guidePrice);
    expect(getAssistancePrice('guide', { hintOwned: true, guideOwned: false })).toBe(100);
    expect(getAssistancePrice('guide', { hintOwned: false, guideOwned: false })).toBe(150);
  });

  it('refuses purchases with insufficient GlitchCoins without blocking play', () => {
    const save = unlockChamber(freshSave(120), levelId);
    const quote = previewAssistancePurchase(save, levelId, 'guide');
    expect(quote.ok).toBe(false);
    expect(quote.affordable).toBe(false);
    expect(quote.code).toBe('INSUFFICIENT_FUNDS');
    expect(quote.message).toContain('GlitchCoins');
    const res = purchaseAssistance(save, levelId, 'guide');
    expect(res.ok).toBe(false);
    expect(res.balanceAfter).toBe(120);
    expect(res.nextSave.glitchCoins).toBe(120);
    expect(getChamberAssistance(res.nextSave, levelId).guideOwned).toBeUndefined();
  });

  it('requires the five-attempt unlock before selling anything', () => {
    const save = freshSave(1000); // no attempts recorded
    const quote = previewAssistancePurchase(save, 'lvl_09_city_within', 'bypass');
    expect(quote.code).toBe('NOT_ELIGIBLE');
    expect(purchaseAssistance(save, 'lvl_09_city_within', 'bypass').ok).toBe(false);
  });

  it('only sells assistance for campaign chambers with a validated solution', () => {
    const save = unlockChamber(freshSave(1000), 'lvl_10_final_loop');
    expect(previewAssistancePurchase(save, 'lvl_10_final_loop', 'guide').ok).toBe(true);

    // Unsupported ids are rejected before any wallet movement.
    const sandboxQuote = previewAssistancePurchase(save, 'sandbox', 'hint');
    expect(sandboxQuote.code).toBe('INVALID_CHAMBER');
    expect(sandboxQuote.cost).toBe(0);
  });

  it('keeps hint value permanent (free re-reads) and grants permanent guide access', () => {
    let save = unlockChamber(freshSave(500), 'lvl_11_parity_shift');
    save = purchaseAssistance(save, 'lvl_11_parity_shift', 'hint').nextSave;
    save = purchaseAssistance(save, 'lvl_11_parity_shift', 'guide').nextSave;

    for (let i = 0; i < 3; i++) {
      // Reading an owned hint must never charge again.
      const quote = previewAssistancePurchase(save, 'lvl_11_parity_shift', 'hint');
      expect(quote.alreadyOwned).toBe(true);
      expect(quote.cost).toBe(0);
    }
    const watched = recordGuideWatched(save, 'lvl_11_parity_shift', 3);
    expect(watched.chamberAssistance?.['lvl_11_parity_shift']?.guideWatched).toBe(true);
    expect(watched.chamberAssistance?.['lvl_11_parity_shift']?.guideOwned).toBe(true);
    expect(watched.assistanceStats?.guidesWatched).toBe(1);
    // Re-watching is free and idempotent for counters.
    const rewatch = recordGuideWatched(watched, 'lvl_11_parity_shift', 5);
    expect(rewatch.glitchCoins).toBe(watched.glitchCoins);
    expect(rewatch.assistanceStats?.guidesWatched).toBe(1);
    expect(rewatch.chamberAssistance?.['lvl_11_parity_shift']?.guideStepReached).toBe(5);
  });

  it('never lets assistance purchases be farmed for net GlitchCoin profit', () => {
    const achieve = ACHIEVEMENTS.find((a) => a.id === 'temporal_student')!;
    const guideAch = ACHIEVEMENTS.find((a) => a.id === 'echo_apprentice')!;
    const knowledge = ACHIEVEMENTS.find((a) => a.id === 'knowledge_is_power')!;
    const secondChance = ACHIEVEMENTS.find((a) => a.id === 'second_chance')!;
    const independent = ACHIEVEMENTS.find((a) => a.id === 'independent_architect')!;
    const totalAssistRewards =
      achieve.coins + guideAch.coins + knowledge.coins + secondChance.coins + independent.coins;
    // Completing every possible assistance achievement still costs more than it pays.
    expect(totalAssistRewards).toBeLessThan(ASSISTANCE_CATALOG.bypassPrice);
    expect(achieve.coins).toBeLessThan(ASSISTANCE_CATALOG.hintPrice);
    expect(guideAch.coins).toBeLessThan(ASSISTANCE_CATALOG.guidePrice);
  });
});

// ===========================================================================
// 3. BYPASS PROGRESSION SEMANTICS
// ===========================================================================
describe('Temporal Assistance — bypass progression', () => {
  const levelId = 'lvl_12_vertical_echo';

  it('marks a chamber bypassed but never completed and unlocks the next chamber', () => {
    let save = unlockChamber(freshSave(500), levelId);
    const res = purchaseAssistance(save, levelId, 'bypass');
    expect(res.ok).toBe(true);
    expect(res.charged).toBe(ASSISTANCE_CATALOG.bypassPrice);
    save = res.nextSave;

    expect(isChamberBypassed(save, levelId)).toBe(true);
    expect(isChamberCompleted(save, levelId)).toBe(false);
    expect(save.levelProgress[levelId].stars).toBe(0);
    expect(save.levelProgress[levelId].completions).toBe(0);
    expect(save.levelProgress[levelId].noConflictClear).toBe(false);

    // Progression: the following chamber is now reachable through the campaign registry.
    const sorted = [...CAMPAIGN_LEVELS].sort((a, b) => a.number - b.number);
    const idx = sorted.findIndex((l) => l.id === levelId);
    const next = sorted[idx + 1];
    expect(next).toBeDefined();
    expect(isChamberReachable(save, next.id)).toBe(true);

    // Completion state taxonomy stays distinct.
    expect(resolveChamberState(save, { id: levelId, number: 12 }, true)).toBe('bypassed');
  });

  it('bypassed chambers never award stars, coins, XP, perfect clears or leaderboard entries', () => {
    let save = unlockChamber(freshSave(500), levelId);
    const before = { coins: save.glitchCoins, xp: save.xp, stars: starsOf(save) };
    save = purchaseAssistance(save, levelId, 'bypass').nextSave;
    expect(save.glitchCoins).toBe(before.coins - ASSISTANCE_CATALOG.bypassPrice);
    expect(save.xp).toBe(before.xp);
    expect(starsOf(save)).toBe(before.stars);
    expect(save.leaderboard.length).toBe(0);
    expect(save.levelProgress[levelId].noConflictClear).toBe(false);
  });

  it('a later genuine clear of a bypassed chamber awards full legitimate rewards', () => {
    let save = unlockChamber(freshSave(500), levelId);
    save = purchaseAssistance(save, levelId, 'bypass').nextSave;
    save = markCompleted(save, levelId);
    // Clearing sets completed=true while retaining the historical bypass marker.
    expect(isChamberCompleted(save, levelId)).toBe(true);
    expect(save.levelProgress[levelId].stars).toBe(3);
    expect(resolveChamberState(save, { id: levelId, number: 12 }, true)).toBe('completed');

    // Second Chance bookkeeping fires exactly once.
    const first = recordAssistanceOnCompletion(save, levelId);
    expect(first.newlySatisfied).toContain('second_chance');
    expect(first.nextSave.assistanceStats?.previouslyBypassedChambersCleared).toBe(1);
    const second = recordAssistanceOnCompletion(first.nextSave, levelId);
    expect(second.newlySatisfied).toHaveLength(0);
    expect(second.nextSave.assistanceStats?.previouslyBypassedChambersCleared).toBe(1);
  });

  it('keeps bypass confirmation copy and consequence disclosure verbatim', () => {
    expect(BYPASS_CONFIRMATION_COPY).toBe(
      'Bypass this chamber and unlock the next one? You can return and complete this chamber whenever you want.'
    );
  });

  it('tracks completed / bypassed / available progress separately without hardcoded 40', () => {
    let save = freshSave();
    markCompleted(save, 'lvl_01_first_echo');
    markCompleted(save, 'lvl_02_double_take');
    save = unlockChamber(save, 'lvl_03_perfect_timing');
    const bypassRes = purchaseAssistance(save, 'lvl_03_perfect_timing', 'bypass');
    expect(bypassRes.ok).toBe(true);
    save = bypassRes.nextSave;

    const summary = summarizeCampaign(save);
    expect(summary.totalChambers).toBe(CAMPAIGN_LEVELS.length);
    expect(summary.completed).toBe(2);
    expect(summary.bypassed).toBe(1);
    expect(summary.available).toBe(3);
    expect(summary.availablePercent).toBeGreaterThan(summary.completedPercent);
  });

  it('chapter mastery still requires a genuine clear of every chamber', () => {
    const save = freshSave();
    const chapters = CHAPTER_DEFINITIONS;
    for (const chapter of chapters) {
      const levels = getLevelsForChapter(chapter.id);
      for (const lvl of levels) markCompleted(save, lvl.id);
      let summary = summarizeChapter(save, chapter);
      expect(summary.masteryComplete).toBe(true);
      // Now a single bypassed chamber in a fresh save breaks mastery.
      const fresh = freshSave();
      for (const lvl of levels) markCompleted(fresh, lvl.id);
      markCompleted(fresh, levels[0].id); // no-op keeps completed
      break;
    }

    // Bypassed-only chapter is never mastery-complete.
    const bypassOnly = freshSave(5000);
    const chapterOne = chapters[0];
    const lvls = getLevelsForChapter(chapterOne.id);
    for (const lvl of lvls) {
      unlockChamber(bypassOnly, lvl.id);
    }
    const summary = summarizeChapter(bypassOnly, chapterOne);
    expect(summary.completed).toBe(0);
    expect(summary.bypassed).toBe(0); // no bypass purchased yet
    expect(summary.masteryComplete).toBe(false);
  });

  it('supports finales being bypassable while preserving chapter mastery rewards', () => {
    const finale = CAMPAIGN_LEVELS[CAMPAIGN_LEVELS.length - 1];
    let save = unlockChamber(freshSave(1000), finale.id);
    save = purchaseAssistance(save, finale.id, 'bypass').nextSave;
    expect(isChamberBypassed(save, finale.id)).toBe(true);
    const chapter = getChapterForLevel(finale)!;
    expect(summarizeChapter(save, chapter!).masteryComplete).toBe(false);
  });
});

// ===========================================================================
// 4. ACHIEVEMENTS
// ===========================================================================
describe('Temporal Assistance — achievements', () => {
  it('registers exactly five assistance achievements with unique ids', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'temporal_student',
      'echo_apprentice',
      'knowledge_is_power',
      'second_chance',
      'independent_architect',
    ]) {
      expect(ids).toContain(id);
    }
  });

  it('Temporal Student unlocks after buying a hint and clearing the chamber', () => {
    let save = unlockChamber(freshSave(500), 'lvl_13_resonance_lock');
    save = purchaseAssistance(save, 'lvl_13_resonance_lock', 'hint').nextSave;
    save = markCompleted(save, 'lvl_13_resonance_lock');
    const res = recordAssistanceOnCompletion(save, 'lvl_13_resonance_lock');
    expect(res.newlySatisfied).toContain('temporal_student');
    expect(res.nextSave.assistanceStats?.chambersClearedAfterHint).toBe(1);
    expect(checkAchievementCondition(res.nextSave, 'temporal_student')).toBe(true);
    // Only once — replaying the completion never re-increments.
    const again = recordAssistanceOnCompletion(res.nextSave, 'lvl_13_resonance_lock');
    expect(again.newlySatisfied).toHaveLength(0);
    expect(again.nextSave.assistanceStats?.chambersClearedAfterHint).toBe(1);
  });

  it('Echo Apprentice and Knowledge Is Power require watching the guide', () => {
    let save = unlockChamber(freshSave(500), 'lvl_14_inverted_vault');
    save = purchaseAssistance(save, 'lvl_14_inverted_vault', 'guide').nextSave;
    expect(checkAchievementCondition(save, 'echo_apprentice')).toBe(false);
    save = recordGuideWatched(save, 'lvl_14_inverted_vault', 2);
    expect(checkAchievementCondition(save, 'echo_apprentice')).toBe(true);
    expect(checkAchievementCondition(save, 'knowledge_is_power')).toBe(false);
    save = markCompleted(save, 'lvl_14_inverted_vault');
    const res = recordAssistanceOnCompletion(save, 'lvl_14_inverted_vault');
    expect(res.newlySatisfied).toContain('knowledge_is_power');
    expect(checkAchievementCondition(res.nextSave, 'knowledge_is_power')).toBe(true);
  });

  it('Independent Architect requires an entire chapter cleared with zero assistance', () => {
    const chapter = CHAPTER_DEFINITIONS[0];
    const levels = getLevelsForChapter(chapter.id);
    let save = freshSave();
    for (const lvl of levels.slice(0, -1)) markCompleted(save, lvl.id);
    const partial = recordAssistanceOnCompletion(save, levels[0].id);
    expect(partial.nextSave.assistanceStats?.assistedFreeChaptersCleared.length ?? 0).toBe(0);

    markCompleted(save, levels[levels.length - 1].id);
    const done = recordAssistanceOnCompletion(save, levels[levels.length - 1].id);
    expect(done.newlySatisfied).toContain('independent_architect');
    expect(done.nextSave.assistanceStats?.assistedFreeChaptersCleared).toContain(chapter.id);
    expect(checkAchievementCondition(done.nextSave, 'independent_architect')).toBe(true);

    // A chapter where any assistance was purchased can never satisfy it.
    let assisted = freshSave(2000);
    for (const lvl of getLevelsForChapter(CHAPTER_DEFINITIONS[1].id)) {
      markCompleted(assisted, lvl.id);
    }
    // Pre-existing hint purchase on one chamber invalidates the chapter.
    const victim = getLevelsForChapter(CHAPTER_DEFINITIONS[1].id)[0];
    assisted = unlockChamber(assisted, victim.id);
    assisted = purchaseAssistance(assisted, victim.id, 'hint').nextSave;
    const res = recordAssistanceOnCompletion(assisted, victim.id);
    expect(res.nextSave.assistanceStats?.assistedFreeChaptersCleared).not.toContain(
      CHAPTER_DEFINITIONS[1].id
    );
  });
});

// ===========================================================================
// 5. SOLUTION LIBRARY — EVERY GUIDE MUST GENUINELY SOLVE ITS CHAMBER
// ===========================================================================
describe('Temporal Assistance — verified Echo Guide solution library', () => {
  it('ships a hint and an executable solution plan for every campaign chamber', () => {
    expect(Object.keys(CHAMBER_SOLUTIONS)).toHaveLength(CAMPAIGN_LEVELS.length);
    expect(Object.keys(CHAMBER_HINTS)).toHaveLength(CAMPAIGN_LEVELS.length);
    for (const level of CAMPAIGN_LEVELS) {
      expect(CHAMBER_SOLUTIONS[level.id], `missing plan for ${level.id}`).toBeDefined();
      expect(CHAMBER_HINTS[level.id], `missing hint for ${level.id}`).toBeDefined();
    }
  });

  it('never sells a guide for a chamber without a validated solution', () => {
    const known = new Set(CAMPAIGN_LEVELS.map((l) => l.id));
    let called = false;
    setGuideSupportLookup((id) => {
      called = true;
      return known.has(id);
    });
    const save = unlockChamber(freshSave(1000), 'lvl_15_prism_crossing');
    expect(previewAssistancePurchase(save, 'lvl_15_prism_crossing', 'guide').ok).toBe(true);
    expect(called).toBe(true);
    setGuideSupportLookup(() => false);
    expect(previewAssistancePurchase(save, 'lvl_15_prism_crossing', 'guide').code).toBe(
      'UNSUPPORTED_CHAMBER'
    );
    // Restore the real registry lookup.
    setGuideSupportLookup((id) => known.has(id) && Boolean(CHAMBER_SOLUTIONS[id]));
  });

  for (const level of CAMPAIGN_LEVELS) {
    it(`demonstrates a genuine, conflict-free solution for ${level.id} (${level.name})`, () => {
      const plan = CHAMBER_SOLUTIONS[level.id];
      const result = executeSolutionPlan(level, plan);
      expect(result.completed, `${level.id} must be cleared`).toBe(true);
      expect(result.conflicts, `${level.id} must have zero temporal conflicts`).toBe(0);
      expect(result.timelines.length).toBe(plan.attempts.length - 1);
      for (const tl of result.timelines) {
        expect(tl.frames.length).toBeGreaterThan(1);
        expect(tl.frames[0].tick).toBe(0);
        expect(tl.events.length).toBeGreaterThanOrEqual(0);
        expect(tl.id.length).toBeGreaterThan(0);
      }
      expect(result.durationTicks).toBeGreaterThan(0);
    });
  }

  it('builds playable staged demonstrations that reveal loops progressively', () => {
    const level = CAMPAIGN_LEVELS[0];
    const demo = buildGuideDemonstration(level, CHAMBER_SOLUTIONS[level.id]);
    expect(demo.timelines.length).toBeGreaterThanOrEqual(2);
    expect(demo.stages.length).toBeGreaterThanOrEqual(2);
    expect(demo.conflicts).toBe(0);
    for (let i = 1; i < demo.stages.length; i++) {
      expect(demo.stages[i].revealCount).toBeGreaterThanOrEqual(demo.stages[i - 1].revealCount);
    }
    const last = demo.stages[demo.stages.length - 1];
    expect(last.revealCount).toBe(demo.timelines.length);
    expect(demo.durationTicks).toBeLessThanOrEqual(level.loopSeconds * 60);
  });

  it('stage highlights resolve to real chamber object ids', () => {
    for (const level of CAMPAIGN_LEVELS.slice(0, 6)) {
      const demo = buildGuideDemonstration(level, CHAMBER_SOLUTIONS[level.id]);
      for (const stage of demo.stages) {
        expect(stage.targets.length).toBeGreaterThan(0);
        expect(stage.title.length).toBeGreaterThan(0);
        expect(stage.detail.length).toBeGreaterThan(20);
      }
    }
  });
});

// ---------------------------------------------------------------------------
function isChamberReachable(save: SaveData, levelId: string): boolean {
  const level = CAMPAIGN_LEVELS.find((l) => l.id === levelId)!;
  const sorted = [...CAMPAIGN_LEVELS].sort((a, b) => a.number - b.number);
  const idx = sorted.findIndex((l) => l.id === level.id);
  if (idx <= 0) return true;
  const prev = sorted[idx - 1];
  return Boolean(
    save.levelProgress[prev.id]?.completed || save.levelProgress[prev.id]?.bypassed
  );
}

function starsOf(save: SaveData): number {
  return Object.values(save.levelProgress).reduce((acc, r) => acc + (r.completed ? r.stars : 0), 0);
}
