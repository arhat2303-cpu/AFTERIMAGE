import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '@/data/achievements';
import { COSMETIC_ITEMS, getRankForXp } from '@/data/cosmetics';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { parseAndValidateLevelJson, validateLevelData } from '@/game/levels/schema';
import {
  INFINITE_FACTORY_LEVEL,
  PARADOX_LEVELS,
  SANDBOX_LEVEL,
  generateDailyLoopLevel,
} from '@/game/levels/specialLevels';
import {
  LocalLeaderboardAdapter,
  SAVE_STORAGE_KEY,
  createDefaultSaveData,
  createDefaultSettings,
  evaluateAchievements,
  exportSaveJson,
  importSaveJson,
  loadSaveFromStorage,
  persistSaveToStorage,
  purchaseCosmeticTransaction,
} from '@/storage/saveSystem';

describe('Save System, Currency Transactions & Achievements', () => {
  it('handles corrupt/malformed localStorage data gracefully without crashing', () => {
    localStorage.setItem(SAVE_STORAGE_KEY, '{corrupt json!!!');
    const recovered = loadSaveFromStorage(localStorage);
    expect(recovered.schemaVersion).toBe(1);
    expect(recovered.glitchCoins).toBe(100);
    expect(recovered.ownedCosmetics).toContain('skin_original');

    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ glitchCoins: -9999, xp: 'bad' }));
    const sanitized = loadSaveFromStorage(localStorage);
    expect(sanitized.glitchCoins).toBeGreaterThanOrEqual(0);
    expect(sanitized.xp).toBe(0);
  });

  it('round-trips versioned save backup export/import and rejects invalid backups', () => {
    const save = createDefaultSaveData();
    save.glitchCoins = 420;
    save.xp = 850;
    save.stats.totalResets = 12;
    const settings = createDefaultSettings();
    settings.showFps = true;

    persistSaveToStorage(save, localStorage);
    expect(loadSaveFromStorage(localStorage).glitchCoins).toBe(420);

    const exported = exportSaveJson(save, settings);
    const imported = importSaveJson(exported);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.save.glitchCoins).toBe(420);
      expect(imported.save.stats.totalResets).toBe(12);
      expect(imported.settings?.showFps).toBe(true);
    }

    expect(importSaveJson('not json').ok).toBe(false);
    expect(importSaveJson(JSON.stringify({ format: 'wrong' })).ok).toBe(false);
    expect(importSaveJson('x'.repeat(600_000)).ok).toBe(false);
  });

  it('prevents negative GlitchCoin balances and duplicate cosmetic purchases', () => {
    const paidItem = COSMETIC_ITEMS.find((c) => c.price > 0)!;
    const poorSave = createDefaultSaveData();
    poorSave.glitchCoins = paidItem.price - 1;

    const failRes = purchaseCosmeticTransaction(poorSave, paidItem.id);
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) expect(failRes.reason).toBe('INSUFFICIENT_FUNDS');
    expect(poorSave.glitchCoins).toBe(paidItem.price - 1);

    const richSave = createDefaultSaveData();
    richSave.glitchCoins = paidItem.price + 50;

    const okRes = purchaseCosmeticTransaction(richSave, paidItem.id);
    expect(okRes.ok).toBe(true);
    if (!okRes.ok) return;
    expect(okRes.nextSave.glitchCoins).toBe(50);
    expect(okRes.nextSave.ownedCosmetics).toContain(paidItem.id);

    // Duplicate purchase attempt rejected with zero double-charge
    const dupRes = purchaseCosmeticTransaction(okRes.nextSave, paidItem.id);
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.reason).toBe('ALREADY_OWNED');
    expect(okRes.nextSave.glitchCoins).toBe(50);
  });

  it('awards each unlocked achievement strictly once (no duplicate reward payout)', () => {
    expect(ACHIEVEMENTS.length).toBe(52);

    const save = createDefaultSaveData();
    save.stats.totalAfterimagesCreated = 1;
    save.stats.totalResets = 1;
    save.stats.totalLevelsCompleted = 1;
    save.levelProgress.lvl_01_first_echo = {
      completed: true,
      stars: 3,
      bestTimelines: 1,
      bestTimeSeconds: 12.5,
      bestSpeedrunMs: 12500,
      noConflictClear: true,
      attempts: 2,
      firstClearedAt: Date.now(),
    };

    const first = evaluateAchievements(save);
    expect(first.newlyUnlocked.length).toBeGreaterThan(0);
    const coinsAfterFirst = first.nextSave.glitchCoins;
    const xpAfterFirst = first.nextSave.xp;
    expect(coinsAfterFirst).toBeGreaterThan(100);

    // Re-evaluating unlocks nothing & adds 0 coins/XP
    const second = evaluateAchievements(first.nextSave);
    expect(second.newlyUnlocked).toHaveLength(0);
    expect(second.nextSave.glitchCoins).toBe(coinsAfterFirst);
    expect(second.nextSave.xp).toBe(xpAfterFirst);

    expect(getRankForXp(0).current.name).toBe('First Echo');
    expect(getRankForXp(50000).current.name).toBe('Infinite Entity');
  });

  it('tracks genuine local leaderboard entries with zero fake data', async () => {
    const save = createDefaultSaveData();
    expect(save.leaderboard).toHaveLength(0);

    const adapter = new LocalLeaderboardAdapter(
      () => save,
      (next) => {
        save.leaderboard = next.leaderboard;
      }
    );
    expect(adapter.isLocal).toBe(true);
    await adapter.submitEntry({
      id: 'run_1',
      levelId: 'lvl_01_first_echo',
      levelName: 'First Echo',
      mode: 'campaign',
      timelinesUsed: 2,
      timeSeconds: 18,
      stars: 2,
      conflicts: 0,
      recordedAt: 1000,
    });
    await adapter.submitEntry({
      id: 'run_2',
      levelId: 'lvl_01_first_echo',
      levelName: 'First Echo',
      mode: 'campaign',
      timelinesUsed: 1,
      timeSeconds: 14,
      stars: 3,
      conflicts: 0,
      recordedAt: 2000,
    });
    const list = await adapter.getEntries('lvl_01_first_echo');
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe('run_2'); // fewest timelines first
  });
});

describe('Daily Loop Deterministic UTC Seed & Strict Level Schema', () => {
  it('generates identical Daily Loop levels for the same UTC date and varies across dates', () => {
    const a = generateDailyLoopLevel('2026-12-04');
    const b = generateDailyLoopLevel('2026-12-04');
    const c = generateDailyLoopLevel('2026-12-05');

    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.id).toBe('daily_2026-12-04');
    expect(c.id).toBe('daily_2026-12-05');
    expect(JSON.stringify(a.plates)).not.toBe(JSON.stringify(c.plates));

    expect(validateLevelData(a).valid).toBe(true);
    expect(validateLevelData(c).valid).toBe(true);
  });

  it('validates all built-in campaign, paradox, sandbox, and infinite factory levels', () => {
    for (const lvl of [
      ...CAMPAIGN_LEVELS,
      ...PARADOX_LEVELS,
      SANDBOX_LEVEL,
      INFINITE_FACTORY_LEVEL,
    ]) {
      const res = validateLevelData(lvl);
      expect(res.valid, `Level ${lvl.id} errors: ${res.errors.join('; ')}`).toBe(true);
    }
  });

  it('rejects malicious or invalid imported custom level JSON (no code execution)', () => {
    expect(parseAndValidateLevelJson('{bad').valid).toBe(false);
    expect(parseAndValidateLevelJson('null').valid).toBe(false);
    expect(parseAndValidateLevelJson('{"name":"<script>alert(1)</script>"}').valid).toBe(false);

    const valid = JSON.stringify(CAMPAIGN_LEVELS[0]);
    expect(parseAndValidateLevelJson(valid).valid).toBe(true);

    const badCoords = JSON.parse(valid) as Record<string, unknown>;
    badCoords.spawn = { x: 999999, y: 0, z: 0 };
    expect(parseAndValidateLevelJson(JSON.stringify(badCoords)).valid).toBe(false);

    const badSchema = JSON.parse(valid) as Record<string, unknown>;
    badSchema.schemaVersion = 999;
    expect(parseAndValidateLevelJson(JSON.stringify(badSchema)).valid).toBe(false);

    const scriptInjection = JSON.parse(valid) as Record<string, unknown>;
    scriptInjection.onLoad = 'alert(1)';
    const res = parseAndValidateLevelJson(JSON.stringify(scriptInjection));
    if (res.valid && res.level) {
      expect('onLoad' in res.level).toBe(false);
    }
  });
});
