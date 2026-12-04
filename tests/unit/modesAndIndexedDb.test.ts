import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '@/game/core/constants';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import {
  INFINITE_FACTORY_LEVEL,
  MENU_SHOWCASE_LEVEL,
  PARADOX_LEVELS,
  SANDBOX_LEVEL,
  createMenuShowcaseTimelines,
} from '@/game/levels/specialLevels';
import {
  deleteCustomLevelFromDb,
  deleteReplayFromDb,
  loadAllReplaysFromDb,
  loadCustomLevelsFromDb,
  loadLevelDraftTimelines,
  saveCustomLevelToDb,
  saveLevelDraftTimelines,
  saveReplayToDb,
} from '@/storage/indexedDb';

describe('Special Modes & Showcase Stability', () => {
  it('runs the 3D Main Menu showcase (5 active Afterimages) for a full 24s loop cleanly', () => {
    const timelines = createMenuShowcaseTimelines();
    expect(timelines).toHaveLength(5);

    const sim = new WorldSimulation(MENU_SHOWCASE_LEVEL, {
      mode: 'replay',
      replayOnly: true,
      initialTimelines: timelines,
    });
    const idle = createIdleInput();
    const totalTicks = MENU_SHOWCASE_LEVEL.loopSeconds * SIM_HZ;
    for (let t = 0; t < totalTicks; t++) {
      sim.step(idle);
    }
    expect(sim.tick).toBe(totalTicks);
    expect(sim.afterimages.size).toBe(5);
    // Reset cleanly
    sim.resetWorld(false);
    expect(sim.tick).toBe(0);
  });

  it('initializes and steps Sandbox, Infinite Factory, and all 3 Paradox levels cleanly', () => {
    const idle = createIdleInput();
    for (const lvl of [SANDBOX_LEVEL, INFINITE_FACTORY_LEVEL, ...PARADOX_LEVELS]) {
      const sim = new WorldSimulation(lvl, {
        mode: lvl.isInfiniteFactory ? 'infinite' : lvl.isSandbox ? 'sandbox' : 'paradox',
      });
      for (let t = 0; t < 180; t++) {
        sim.step(idle);
      }
      expect(sim.tick).toBe(180);
      expect(sim.getHudSnapshot(60).secondsRemaining).toBeCloseTo(lvl.loopSeconds - 3, 1);
    }
  });
});

describe('IndexedDB Storage Wrapper (with in-memory fallback)', () => {
  it('saves, lists, and deletes replays, custom levels, and draft timelines', async () => {
    const replay = {
      id: 'rep_test_1',
      levelId: 'lvl_01_first_echo',
      levelName: 'First Echo',
      worldId: 'vault' as const,
      mode: 'campaign' as const,
      timelines: createMenuShowcaseTimelines().slice(0, 1),
      durationTicks: 300,
      timelinesUsed: 1,
      timeSeconds: 5.0,
      stars: 3,
      savedAt: 123456,
    };
    await saveReplayToDb(replay);
    const replays = await loadAllReplaysFromDb();
    expect(replays.some((r) => r.id === 'rep_test_1')).toBe(true);

    await deleteReplayFromDb('rep_test_1');
    const afterDelete = await loadAllReplaysFromDb();
    expect(afterDelete.some((r) => r.id === 'rep_test_1')).toBe(false);

    const custom = { ...CAMPAIGN_LEVELS[0], id: 'custom_test_1', name: 'Test Chamber', isCustom: true };
    await saveCustomLevelToDb(custom);
    const levels = await loadCustomLevelsFromDb();
    expect(levels.some((l) => l.id === 'custom_test_1')).toBe(true);
    await deleteCustomLevelFromDb('custom_test_1');

    const drafts = createMenuShowcaseTimelines().slice(0, 2);
    await saveLevelDraftTimelines('lvl_01_first_echo', drafts);
    const loadedDrafts = await loadLevelDraftTimelines('lvl_01_first_echo');
    expect(loadedDrafts).toHaveLength(2);
  });
});
