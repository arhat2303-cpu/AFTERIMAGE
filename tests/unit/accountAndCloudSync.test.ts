import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthModal } from '@/components/AuthModal';
import { GuestMigrationModal } from '@/components/GuestMigrationModal';
import { ProfileModal } from '@/components/ProfileModal';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { ACHIEVEMENTS } from '@/data/achievements';
import { COSMETIC_ITEMS } from '@/data/cosmetics';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { LeaderboardsScreen } from '@/screens/LeaderboardsScreen';
import { MainMenuScreen } from '@/screens/MainMenuScreen';
import { resolveSupabaseConfig } from '@/services/glitchworksClient';
import type { SyncStatus } from '@/services/glitchworksTypes';
import {
  buildStableMigrationKey,
  computeGuestMigrationPreview,
  hasMeaningfulGuestProgress,
  mergeSaveData,
} from '@/services/saveMerge';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';
import { createDefaultSaveData, createDefaultSettings } from '@/storage/saveSystem';
// @ts-expect-error — plain ESM server modules live outside tsconfig src/
import { ACHIEVEMENT_REWARDS, COSMETIC_PRICES } from '../../server/catalog.mjs';
// @ts-expect-error — plain ESM server modules live outside tsconfig src/
import { startGlitchWorksServer } from '../../server/index.mjs';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

interface CookieClient {
  cookie: string;
  req: <T = Record<string, unknown>>(
    method: string,
    urlPath: string,
    body?: unknown
  ) => Promise<{ status: number; data: T; headers: Headers }>;
}

function createCookieClient(baseUrl: string): CookieClient {
  const client: CookieClient = {
    cookie: '',
    async req<T = Record<string, unknown>>(method: string, urlPath: string, body?: unknown) {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (client.cookie) headers.Cookie = client.cookie;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        redirect: 'manual',
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) {
        const pair = setCookie.split(';')[0];
        if (pair.endsWith('=') || setCookie.includes('Max-Age=0')) {
          client.cookie = '';
        } else {
          client.cookie = pair;
        }
      }
      const text = await res.text();
      let data: unknown = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { raw: text };
      }
      return { status: res.status, data: data as T, headers: res.headers };
    },
  };
  return client;
}

function mountEl(el: React.ReactElement): { container: HTMLDivElement; root: Root } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el);
  });
  return { container, root };
}

function unmountEl(container: HTMLDivElement, root: Root): void {
  act(() => {
    root.unmount();
  });
  container.remove();
}

describe('GlitchWorks Account, Cross-Device Cloud Sync, Wallet Security & Global Leaderboards', () => {
  let tmpDir: string;
  let dbPath: string;
  let baseUrl: string;
  let serverHandle: {
    port: number;
    db: { prepare: (sql: string) => { run: (...args: unknown[]) => unknown; get: (...args: unknown[]) => Record<string, unknown> } };
    close: () => Promise<void>;
  };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-afterimage-test-'));
    dbPath = path.join(tmpDir, 'glitchworks-test.db');
    serverHandle = await startGlitchWorksServer({
      dbPath,
      host: '127.0.0.1',
      port: 0,
      authRateLimitMax: 0, // disable rate limit inside fast automated suite
      env: {},
    });
    baseUrl = `http://127.0.0.1:${serverHandle.port}`;
  });

  afterAll(async () => {
    if (serverHandle) await serverHandle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('keeps 100% price and reward parity across client data, Node API catalog, supabase/setup.sql, and migrations — with explicit Data API grants & RLS', () => {
    const repoRoot = path.resolve(__dirname, '../..');
    const setupSql = fs.readFileSync(path.join(repoRoot, 'supabase/setup.sql'), 'utf8');
    const migrationSql = fs.readFileSync(
      path.join(repoRoot, 'supabase/migrations/001_glitchworks_accounts.sql'),
      'utf8'
    );
    expect(setupSql).toBe(migrationSql);

    expect(Object.keys(COSMETIC_PRICES).length).toBe(COSMETIC_ITEMS.length);
    for (const item of COSMETIC_ITEMS) {
      expect(COSMETIC_PRICES[item.id]).toBe(item.price);
      expect(setupSql).toContain(`'${item.id}', ${item.price}`);
    }

    expect(Object.keys(ACHIEVEMENT_REWARDS).length).toBe(ACHIEVEMENTS.length);
    for (const ach of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_REWARDS[ach.id]).toEqual({ coins: ach.coins, xp: ach.xp });
      expect(setupSql).toContain(`'${ach.id}', ${ach.coins}, ${ach.xp}`);
    }

    // Verify disabled-auto-API-access explicit grants, RLS on all 8 tables, built-in sha256, & zero secret leaks
    for (const tbl of [
      'gw_games',
      'gw_profiles',
      'gw_wallet_ledger',
      'gw_game_saves',
      'gw_guest_migrations',
      'gw_cosmetic_catalog',
      'gw_achievement_catalog',
      'gw_leaderboard_entries',
    ]) {
      expect(setupSql).toContain(`alter table public.${tbl} enable row level security;`);
    }
    expect(setupSql).toContain('grant usage on schema public to anon, authenticated;');
    expect(setupSql).toContain('revoke all on table');
    expect(setupSql).toContain('grant select on table');
    expect(setupSql).toContain('pg_catalog.sha256(');
    expect(setupSql).not.toMatch(/\bencode\(\s*digest\(/);
    expect(setupSql).toContain("notify pgrst, 'reload schema';");
    for (const fn of [
      'gw_ensure_profile(text)',
      'gw_update_profile(text, text, text)',
      'gw_claim_reward(text, text, text, text, integer, boolean, integer)',
      'gw_purchase_cosmetic(text, text, boolean)',
      'gw_sync_game_save(text, jsonb, integer)',
      'gw_migrate_guest_progress(text, text, jsonb, jsonb)',
      'gw_submit_leaderboard_score(text, text, text, text, text, integer, numeric, integer, boolean, integer, text, bigint)',
      'gw_get_global_leaderboard(text, text, text, text, integer)',
    ]) {
      expect(setupSql).toContain(`grant execute on function public.${fn}`);
    }

    // Verify Netlify environment variable resolution prioritizes VITE_SUPABASE_PUBLISHABLE_KEY
    expect(
      resolveSupabaseConfig({
        VITE_SUPABASE_URL: 'https://demo.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc123',
        VITE_SUPABASE_ANON_KEY: 'legacy_anon_xyz',
      })
    ).toEqual({ url: 'https://demo.supabase.co', key: 'sb_publishable_abc123' });

    expect(
      resolveSupabaseConfig({
        VITE_SUPABASE_URL: 'https://demo.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'legacy_anon_xyz',
      })
    ).toEqual({ url: 'https://demo.supabase.co', key: 'legacy_anon_xyz' });

    expect(
      resolveSupabaseConfig({
        VITE_SUPABASE_URL: 'not-a-url',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc123',
      })
    ).toBeNull();

    // Ensure no direct INSERT/UPDATE/DELETE grants were accidentally given to client roles
    expect(setupSql).not.toMatch(/\bgrant\s+(insert|update|delete|all)\b/i);
  });

  it('handles genuine email/password registration, validation, duplicate rejection, HttpOnly cookie sessions, and sign-out revocation', async () => {
    const alice = createCookieClient(baseUrl);

    const cfg = await alice.req('GET', '/api/auth/config');
    expect(cfg.status).toBe(200);
    expect(cfg.data.available).toBe(true);
    expect(cfg.data.emailAuthEnabled).toBe(true);
    expect(cfg.data.googleOAuthEnabled).toBe(false);

    // Reject weak password
    const badPw = await alice.req('POST', '/api/auth/register', {
      email: 'alice@glitchworks.test',
      password: 'short',
      displayName: 'Alice',
    });
    expect(badPw.status).toBe(400);

    // Register valid account
    const reg = await alice.req<{
      authenticated: boolean;
      user: { id: string; displayName: string; email: string; walletBalance: number };
      revision: number;
    }>('POST', '/api/auth/register', {
      email: 'Alice@GlitchWorks.test',
      password: 'ChronosLoopPassword!2026',
      displayName: 'Alice Chrono',
    });
    expect(reg.status).toBe(201);
    expect(reg.data.authenticated).toBe(true);
    expect(reg.data.user.email).toBe('alice@glitchworks.test');
    expect(reg.data.user.displayName).toBe('Alice Chrono');
    expect(reg.data.user.walletBalance).toBe(0);
    expect(reg.headers.get('set-cookie')).toContain('HttpOnly');
    expect(reg.headers.get('set-cookie')).toContain('SameSite=Lax');

    // Duplicate email rejected
    const dup = await createCookieClient(baseUrl).req('POST', '/api/auth/register', {
      email: 'alice@glitchworks.test',
      password: 'AnotherStrongPassword1!',
      displayName: 'Clone',
    });
    expect(dup.status).toBe(409);

    // Session persists with cookie
    const sess = await alice.req<{ authenticated: boolean; user: { displayName: string } }>(
      'GET',
      '/api/auth/session'
    );
    expect(sess.status).toBe(200);
    expect(sess.data.authenticated).toBe(true);
    expect(sess.data.user.displayName).toBe('Alice Chrono');

    // Capture raw cookie before logout to verify server-side revocation
    const oldCookie = alice.cookie;
    const out = await alice.req('POST', '/api/auth/logout');
    expect(out.status).toBe(200);

    const replayClient = createCookieClient(baseUrl);
    replayClient.cookie = oldCookie;
    const afterLogout = await replayClient.req<{ authenticated: boolean }>('GET', '/api/auth/session');
    expect(afterLogout.data.authenticated).toBe(false);

    // Wrong password rejected
    const badLogin = await alice.req('POST', '/api/auth/login', {
      email: 'alice@glitchworks.test',
      password: 'WrongPassword123!',
    });
    expect(badLogin.status).toBe(401);
  });

  it('synchronizes progress across two separate browser sessions, protects newer saves from older devices, and enforces server-controlled GlitchCoin wallet', async () => {
    const desktop = createCookieClient(baseUrl);
    const ipad = createCookieClient(baseUrl);

    const reg = await desktop.req<{ user: { id: string } }>('POST', '/api/auth/register', {
      email: 'crossdevice@glitchworks.test',
      password: 'SecureCrossDevice!2026',
      displayName: 'ChronoRunner',
    });
    expect(reg.status).toBe(201);

    // Desktop completes 5 chambers & claims server-verified rewards + achievements
    let expectedCoins = 0;
    const desktopSave = createDefaultSaveData();
    desktopSave.seenCinematic = true;
    desktopSave.xp = 820;
    desktopSave.dailyCompletedDates = ['2026-12-04'];
    desktopSave.stats.dailyStreak = 1;
    desktopSave.stats.totalDailyCompleted = 1;

    for (let i = 0; i < 5; i++) {
      const lvl = CAMPAIGN_LEVELS[i];
      const rew = await desktop.req<{ granted: number; walletBalance: number; duplicate: boolean }>(
        'POST',
        '/api/wallet/reward',
        {
          kind: 'level_clear',
          refId: lvl.id,
          idempotencyKey: `clear_lvl_${i}_run1`,
          stars: 3,
          noConflicts: true,
        }
      );
      expect(rew.status).toBe(200);
      expect(rew.data.duplicate).toBe(false);
      // First clear (75) + 3 extra stars (75) + no conflict (15) = 165 GC
      expect(rew.data.granted).toBe(165);
      expectedCoins += 165;
      expect(rew.data.walletBalance).toBe(expectedCoins);

      // Replaying exact same idempotencyKey grants 0 extra coins
      const dupRew = await desktop.req<{ granted: number; duplicate: boolean }>(
        'POST',
        '/api/wallet/reward',
        {
          kind: 'level_clear',
          refId: lvl.id,
          idempotencyKey: `clear_lvl_${i}_run1`,
          stars: 3,
          noConflicts: true,
        }
      );
      expect(dupRew.data.duplicate).toBe(true);
      expect(dupRew.data.granted).toBe(0);

      desktopSave.levelProgress[lvl.id] = {
        levelId: lvl.id,
        completed: true,
        stars: 3,
        bestTimelines: 2,
        bestTimeSeconds: 14.5 + i,
        completions: 1,
        noConflictClear: true,
        terminalsRead: [],
        lastCompletedAt: Date.now(),
      };
    }

    // Claim achievement reward twice — second must grant 0!
    const ach1 = await desktop.req<{ granted: number; walletBalance: number }>(
      'POST',
      '/api/wallet/reward',
      { kind: 'achievement', refId: 'vault_cleared', idempotencyKey: 'k1' }
    );
    expect(ach1.data.granted).toBe(120);
    expectedCoins += 120;
    const ach2 = await desktop.req<{ granted: number; duplicate: boolean }>(
      'POST',
      '/api/wallet/reward',
      { kind: 'achievement', refId: 'vault_cleared', idempotencyKey: 'different_key_cheat' }
    );
    expect(ach2.data.duplicate).toBe(true);
    expect(ach2.data.granted).toBe(0);
    desktopSave.unlockedAchievements.vault_cleared = Date.now();

    // Attempt to tamper glitchCoins & inject unpaid skin_infinity via save sync
    desktopSave.glitchCoins = 999999;
    desktopSave.ownedCosmetics.push('skin_infinity');
    desktopSave.updatedAt = Date.now();

    const sync1 = await desktop.req<{
      save: ReturnType<typeof createDefaultSaveData>;
      revision: number;
      walletBalance: number;
    }>('PUT', '/api/sync/save', {
      gameId: 'afterimage',
      save: desktopSave,
      baseRevision: 1,
    });
    expect(sync1.status).toBe(200);
    expect(sync1.data.walletBalance).toBe(expectedCoins); // 945 GC, NOT 999999!
    expect(sync1.data.save.glitchCoins).toBe(expectedCoins);
    expect(sync1.data.save.ownedCosmetics).not.toContain('skin_infinity');

    // Legitimately purchase skin_phantom (120 GC) through server-controlled endpoint
    const buy = await desktop.req<{
      ok: boolean;
      pricePaid: number;
      walletBalance: number;
      save: ReturnType<typeof createDefaultSaveData>;
    }>('POST', '/api/wallet/purchase', { itemId: 'skin_phantom', equip: true });
    expect(buy.status).toBe(200);
    expect(buy.data.pricePaid).toBe(120);
    expectedCoins -= 120;
    expect(buy.data.walletBalance).toBe(expectedCoins);
    expect(buy.data.save.ownedCosmetics).toContain('skin_phantom');
    expect(buy.data.save.equipped.skinId).toBe('skin_phantom');

    // Re-purchasing already-owned cosmetic must NOT charge twice
    const rebuy = await desktop.req<{ alreadyOwned: boolean; walletBalance: number }>(
      'POST',
      '/api/wallet/purchase',
      { itemId: 'skin_phantom' }
    );
    expect(rebuy.data.alreadyOwned).toBe(true);
    expect(rebuy.data.walletBalance).toBe(expectedCoins);

    // Attempting to buy unaffordable combination (800 GC then another 200 GC) rejected with 409
    const buyInf = await desktop.req('POST', '/api/wallet/purchase', { itemId: 'skin_infinity' });
    expect(buyInf.status).toBe(200); // 825 - 800 = 25 GC left
    expectedCoins -= 800;
    const tooPoor = await desktop.req<{ code: string }>('POST', '/api/wallet/purchase', {
      itemId: 'skin_quantum',
    });
    expect(tooPoor.status).toBe(409);
    expect(tooPoor.data.code).toBe('INSUFFICIENT_FUNDS');

    // Separate iPad session signs in and restores full progress + universal wallet!
    const ipadLogin = await ipad.req<{
      authenticated: boolean;
      user: { displayName: string; walletBalance: number };
      save: ReturnType<typeof createDefaultSaveData>;
      revision: number;
    }>('POST', '/api/auth/login', {
      email: 'crossdevice@glitchworks.test',
      password: 'SecureCrossDevice!2026',
    });
    expect(ipadLogin.status).toBe(200);
    expect(ipadLogin.data.user.walletBalance).toBe(expectedCoins);
    expect(
      Object.values(ipadLogin.data.save.levelProgress).filter((r) => r.completed).length
    ).toBe(5);
    expect(ipadLogin.data.save.xp).toBe(820);
    expect(ipadLogin.data.save.ownedCosmetics).toContain('skin_phantom');
    expect(ipadLogin.data.save.ownedCosmetics).toContain('skin_infinity');
    expect(ipadLogin.data.save.dailyCompletedDates).toContain('2026-12-04');
    expect(ipadLogin.data.save.unlockedAchievements.vault_cleared).toBeTruthy();

    // Older stale device tries to upload an outdated 1-chamber save (baseRevision: 1)
    const staleSave = createDefaultSaveData();
    staleSave.xp = 100;
    staleSave.updatedAt = Date.now() - 120_000;
    staleSave.levelProgress[CAMPAIGN_LEVELS[0].id] = {
      levelId: CAMPAIGN_LEVELS[0].id,
      completed: true,
      stars: 1,
      bestTimelines: 6,
      bestTimeSeconds: 52.0,
      completions: 1,
      noConflictClear: false,
      terminalsRead: [],
      lastCompletedAt: Date.now() - 120_000,
    };
    const mergedRes = await ipad.req<{
      merged: boolean;
      save: ReturnType<typeof createDefaultSaveData>;
    }>('PUT', '/api/sync/save', {
      gameId: 'afterimage',
      save: staleSave,
      baseRevision: 1,
    });
    expect(mergedRes.status).toBe(200);
    expect(mergedRes.data.merged).toBe(true);
    // Must keep all 5 chambers, 3 stars, bestTimelines: 2, 820 XP, and cosmetics!
    expect(
      Object.values(mergedRes.data.save.levelProgress).filter((r) => r.completed).length
    ).toBe(5);
    expect(mergedRes.data.save.levelProgress[CAMPAIGN_LEVELS[0].id].stars).toBe(3);
    expect(mergedRes.data.save.levelProgress[CAMPAIGN_LEVELS[0].id].bestTimelines).toBe(2);
    expect(mergedRes.data.save.xp).toBe(820);
    expect(mergedRes.data.save.ownedCosmetics).toContain('skin_phantom');

    // Multi-game universal GlitchWorks compatibility: separate future game shares exact GlitchCoin wallet!
    const otherGame = await ipad.req<{
      walletBalance: number;
      save: Record<string, unknown>;
    }>('PUT', '/api/sync/save', {
      gameId: 'comet-dodge',
      save: { highScore: 14250, shipId: 'nova_mk2' },
      baseRevision: 1,
    });
    expect(otherGame.status).toBe(200);
    expect(otherGame.data.walletBalance).toBe(expectedCoins);

    // AFTERIMAGE save stays completely isolated from comet-dodge
    const afterimageCheck = await ipad.req<{ save: ReturnType<typeof createDefaultSaveData> }>(
      'GET',
      '/api/sync/save?gameId=afterimage'
    );
    expect(
      Object.values(afterimageCheck.data.save.levelProgress).filter((r) => r.completed).length
    ).toBe(5);
    expect((afterimageCheck.data.save as unknown as Record<string, unknown>).highScore).toBeUndefined();
  });

  it('migrates eligible guest progress once, caps tampered balances, and blocks repeated currency imports', async () => {
    const player = createCookieClient(baseUrl);
    await player.req('POST', '/api/auth/register', {
      email: 'guestmig@glitchworks.test',
      password: 'MigratePassword!2026',
      displayName: 'Migrator',
    });

    const guestSave = createDefaultSaveData();
    guestSave.xp = 350;
    guestSave.glitchCoins = 500_000; // Tampered localStorage balance!
    guestSave.levelProgress[CAMPAIGN_LEVELS[0].id] = {
      levelId: CAMPAIGN_LEVELS[0].id,
      completed: true,
      stars: 3, // Eligible: 75 + 75 + 15 = 165 GC
      bestTimelines: 2,
      bestTimeSeconds: 19.2,
      completions: 1,
      noConflictClear: true,
      terminalsRead: [],
      lastCompletedAt: Date.now(),
    };
    guestSave.unlockedAchievements.first_echo = Date.now(); // Eligible: +40 GC
    guestSave.ownedCosmetics.push('skin_phantom'); // Paid: -120 GC (within 205 GC earned!)
    guestSave.dailyCompletedDates = ['2026-12-03'];
    guestSave.leaderboard = [
      {
        id: 'local_run_1',
        levelId: CAMPAIGN_LEVELS[0].id,
        levelName: CAMPAIGN_LEVELS[0].name,
        mode: 'campaign',
        timelinesUsed: 2,
        timeSeconds: 19.2,
        stars: 3,
        noConflicts: true,
        recordedAt: Date.now(),
      },
    ];

    expect(hasMeaningfulGuestProgress(createDefaultSaveData())).toBe(false);
    const migrationKey = buildStableMigrationKey(guestSave);
    const preview = computeGuestMigrationPreview(guestSave, createDefaultSaveData());
    expect(preview.hasEligibleProgress).toBe(true);
    expect(preview.newChambers).toBe(1);
    expect(preview.newAchievements).toBe(1);
    expect(preview.newCosmetics).toBe(1);
    // Expected net eligible: (165 + 40) - 120 = 85 GC (NOT 500,000!)
    expect(preview.estimatedEligibleCoins).toBe(85);

    const mig1 = await player.req<{
      alreadyMigrated: boolean;
      coinsGranted: number;
      chambersMerged: number;
      achievementsMerged: number;
      cosmeticsMerged: number;
      walletBalance: number;
    }>('POST', '/api/sync/migrate-guest', {
      gameId: 'afterimage',
      guestSave,
      migrationKey,
    });
    expect(mig1.status).toBe(200);
    expect(mig1.data.alreadyMigrated).toBe(false);
    expect(mig1.data.coinsGranted).toBe(85);
    expect(mig1.data.chambersMerged).toBe(1);
    expect(mig1.data.achievementsMerged).toBe(1);
    expect(mig1.data.cosmeticsMerged).toBe(1);
    expect(mig1.data.walletBalance).toBe(85);

    // Repeating exact same migrationKey is blocked
    const mig2 = await player.req<{ alreadyMigrated: boolean; coinsGranted: number }>(
      'POST',
      '/api/sync/migrate-guest',
      { gameId: 'afterimage', guestSave, migrationKey }
    );
    expect(mig2.data.alreadyMigrated).toBe(true);
    expect(mig2.data.coinsGranted).toBe(0);

    // Trying to bypass by inventing a brand-new migrationKey STILL grants 0 coins!
    const mig3 = await player.req<{ coinsGranted: number; walletBalance: number }>(
      'POST',
      '/api/sync/migrate-guest',
      { gameId: 'afterimage', guestSave, migrationKey: 'gm_forged_second_key_999' }
    );
    expect(mig3.data.coinsGranted).toBe(0);
    expect(mig3.data.walletBalance).toBe(85);

    // Trying to re-claim migrated 'first_echo' achievement via /wallet/reward also grants 0!
    const achRetry = await player.req<{ duplicate: boolean; granted: number }>(
      'POST',
      '/api/wallet/reward',
      { kind: 'achievement', refId: 'first_echo', idempotencyKey: 'retry_after_mig' }
    );
    expect(achRetry.data.duplicate).toBe(true);
    expect(achRetry.data.granted).toBe(0);
  });

  it('supports profile updates, XSS URL rejection, password changes, single-use password reset tokens, and genuine global leaderboards', async () => {
    const p1 = createCookieClient(baseUrl);
    const p2 = createCookieClient(baseUrl);

    const r1 = await p1.req<{ user: { id: string } }>('POST', '/api/auth/register', {
      email: 'speed1@glitchworks.test',
      password: 'PasswordOne!2026',
      displayName: 'NovaEcho',
    });
    await p2.req('POST', '/api/auth/register', {
      email: 'speed2@glitchworks.test',
      password: 'PasswordTwo!2026',
      displayName: 'VectorPulse',
    });

    // Reject javascript: avatar XSS
    const badAvatar = await p1.req('PATCH', '/api/account/profile', {
      avatarUrl: 'javascript:alert(1)',
    });
    expect(badAvatar.status).toBe(400);

    // Valid profile update reflects immediately on leaderboard
    const upd = await p1.req<{ user: { displayName: string; avatarColor: string } }>(
      'PATCH',
      '/api/account/profile',
      { displayName: 'NovaPrime', avatarColor: '#8B5CF6' }
    );
    expect(upd.status).toBe(200);
    expect(upd.data.user.displayName).toBe('NovaPrime');

    // Submit genuine online scores for lvl_02_double_take
    await p1.req('POST', '/api/leaderboards/submit', {
      id: 'run_p1_slow',
      levelId: 'lvl_02_double_take',
      levelName: 'Double Take',
      mode: 'campaign',
      timelinesUsed: 3,
      timeSeconds: 28.4,
      stars: 2,
      noConflicts: true,
    });
    await p1.req('POST', '/api/leaderboards/submit', {
      id: 'run_p1_fast',
      levelId: 'lvl_02_double_take',
      levelName: 'Double Take',
      mode: 'campaign',
      timelinesUsed: 2,
      timeSeconds: 16.8,
      stars: 3,
      noConflicts: true,
    });
    await p2.req('POST', '/api/leaderboards/submit', {
      id: 'run_p2_best',
      levelId: 'lvl_02_double_take',
      levelName: 'Double Take',
      mode: 'campaign',
      timelinesUsed: 2,
      timeSeconds: 12.1,
      stars: 3,
      noConflicts: true,
    });

    // Global rankings return best run per registered player ordered cleanly (VectorPulse #1, NovaPrime #2)
    const board = await p1.req<{
      entries: Array<{ rank: number; displayName: string; timeSeconds: number; isCurrentUser: boolean }>;
    }>('GET', '/api/leaderboards/global?levelId=lvl_02_double_take&scope=global');
    expect(board.status).toBe(200);
    expect(board.data.entries.length).toBe(2);
    expect(board.data.entries[0].displayName).toBe('VectorPulse');
    expect(board.data.entries[0].timeSeconds).toBe(12.1);
    expect(board.data.entries[1].displayName).toBe('NovaPrime');
    expect(board.data.entries[1].timeSeconds).toBe(16.8);
    expect(board.data.entries[1].isCurrentUser).toBe(true);

    // Personal scope returns both runs for NovaPrime
    const personal = await p1.req<{ entries: unknown[] }>(
      'GET',
      '/api/leaderboards/global?levelId=lvl_02_double_take&scope=personal'
    );
    expect(personal.data.entries.length).toBe(2);

    // Unconfigured RESEND_API_KEY returns honest 503 for forgot-password (never fakes sent email)
    const forgot = await p1.req<{ emailDeliveryConfigured: boolean }>('POST', '/api/auth/forgot-password', {
      email: 'speed1@glitchworks.test',
    });
    expect(forgot.status).toBe(503);
    expect(forgot.data.emailDeliveryConfigured).toBe(false);

    // Single-use password reset token flow revokes active sessions and blocks token reuse
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = Date.now();
    serverHandle.db
      .prepare(
        'INSERT INTO gw_password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(tokenHash, r1.data.user.id, now + 60_000, now);

    const resetOk = await createCookieClient(baseUrl).req('POST', '/api/auth/reset-password', {
      token: rawToken,
      newPassword: 'BrandNewPassword!2026',
    });
    expect(resetOk.status).toBe(200);

    // Reusing the same token must fail
    const resetReuse = await createCookieClient(baseUrl).req('POST', '/api/auth/reset-password', {
      token: rawToken,
      newPassword: 'AnotherPassword!2026',
    });
    expect(resetReuse.status).toBe(400);

    // Previous session was invalidated
    const oldSess = await p1.req<{ authenticated: boolean }>('GET', '/api/auth/session');
    expect(oldSess.data.authenticated).toBe(false);

    // New password logs in cleanly
    const relogin = await p1.req('POST', '/api/auth/login', {
      email: 'speed1@glitchworks.test',
      password: 'BrandNewPassword!2026',
    });
    expect(relogin.status).toBe(200);
  });

  describe('UI Components: SIGN IN pill, AuthModal, ProfileModal, GuestMigrationModal, Sync Badges & Leaderboards', () => {
    beforeEach(() => {
      localStorage.clear();
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      useAppStore.setState({
        screen: 'menu',
        save: createDefaultSaveData(),
        settings: createDefaultSettings(),
        toasts: [],
      });
      useAccountStore.setState({
        initialized: true,
        initializing: false,
        config: {
          provider: 'api',
          available: true,
          emailAuthEnabled: true,
          googleOAuthEnabled: false,
          passwordResetEmailEnabled: false,
          gameId: 'afterimage',
        },
        user: null,
        syncStatus: 'guest',
        cloudRevision: 0,
        lastSyncedAt: null,
        syncError: null,
        pendingCount: 0,
        authModalOpen: false,
        authModalTab: 'signin',
        profileModalOpen: false,
        migrationPrompt: null,
        authBusy: false,
        authNotice: null,
        walletLedger: [],
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('replaces GUEST PLAYER with SIGN IN, opens AuthModal with exact GlitchWorks heading & options, and swaps to player avatar/name when signed in', () => {
      const m = mountEl(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(MainMenuScreen),
          React.createElement(AuthModal),
          React.createElement(ProfileModal)
        )
      );

      const signInBtn = m.container.querySelector('[data-testid="btn-sign-in"]') as HTMLButtonElement;
      expect(signInBtn).not.toBeNull();
      expect(signInBtn.textContent?.trim()).toBe('SIGN IN');

      act(() => {
        signInBtn.click();
      });

      const modal = m.container.querySelector('[data-testid="auth-modal"]');
      expect(modal).not.toBeNull();
      expect(modal?.textContent).toContain('GLITCHWORKS ACCOUNT');
      expect(modal?.textContent).toContain('ONE ACCOUNT. INFINITE POSSIBILITIES.');
      expect(modal?.textContent).toContain(
        'Sign in to access your progress, scores and GlitchCoins from any device.'
      );
      expect(modal?.textContent).toContain('Continue with Google');
      expect(modal?.textContent).toContain('Sign in with email');
      expect(modal?.textContent).toContain('Create account');
      expect(modal?.textContent).toContain('Forgot password?');
      expect(modal?.textContent).toContain('Continue as guest');

      // Continue as guest closes modal cleanly
      act(() => {
        (m.container.querySelector('[data-testid="btn-continue-guest"]') as HTMLButtonElement).click();
      });
      expect(m.container.querySelector('[data-testid="auth-modal"]')).toBeNull();

      // Signed-in state swaps SIGN IN button to player's actual name + avatar & opens ProfileModal
      act(() => {
        useAccountStore.setState({
          user: {
            id: 'gwu_test_1',
            email: 'player@glitchworks.app',
            displayName: 'EchoArchitect',
            avatarUrl: null,
            avatarColor: '#67E8F9',
            hasPassword: true,
            googleLinked: false,
            walletBalance: 1795,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          syncStatus: 'synced',
          cloudRevision: 7,
          lastSyncedAt: Date.now(),
        });
      });

      expect(m.container.querySelector('[data-testid="btn-sign-in"]')).toBeNull();
      const chip = m.container.querySelector('[data-testid="btn-profile-chip"]') as HTMLButtonElement;
      expect(chip).not.toBeNull();
      expect(chip.textContent).toContain('EchoArchitect');

      // Live stats row shows authoritative universal wallet balance (1,795 GC)
      expect(m.container.querySelector('[data-testid="menu-stats-row"]')?.textContent).toContain(
        '1,795 GC'
      );

      act(() => {
        chip.click();
      });
      const profile = m.container.querySelector('[data-testid="profile-modal"]');
      expect(profile).not.toBeNull();
      expect(profile?.textContent).toContain('EchoArchitect');
      expect(profile?.textContent).toContain('1,795 GC');
      expect(profile?.textContent).toContain('Cloud Synced');
      expect(profile?.textContent).toContain('Account Settings');
      expect(profile?.textContent).toContain('Sign Out');

      unmountEl(m.container, m.root);
    });

    it('renders all five accurate cloud sync indicator labels', () => {
      const expected: Array<[SyncStatus, string]> = [
        ['synced', 'Cloud Synced'],
        ['syncing', 'Syncing'],
        ['offline', 'Offline'],
        ['pending', 'Sync Pending'],
        ['failed', 'Sync Failed'],
      ];
      for (const [status, label] of expected) {
        const m = mountEl(React.createElement(SyncStatusBadge, { status }));
        expect(m.container.textContent).toContain(label);
        unmountEl(m.container, m.root);
      }
    });

    it('renders GuestMigrationModal summary and monotonic client mergeSaveData helper', () => {
      const guest = createDefaultSaveData();
      guest.glitchCoins = 165;
      guest.xp = 220;
      guest.levelProgress.lvl_01_first_echo = {
        levelId: 'lvl_01_first_echo',
        completed: true,
        stars: 3,
        bestTimelines: 2,
        bestTimeSeconds: 15.0,
        completions: 1,
        noConflictClear: true,
        terminalsRead: [],
        lastCompletedAt: 2000,
      };
      const older = createDefaultSaveData();
      older.xp = 50;
      older.levelProgress.lvl_01_first_echo = {
        levelId: 'lvl_01_first_echo',
        completed: true,
        stars: 1,
        bestTimelines: 5,
        bestTimeSeconds: 48.0,
        completions: 1,
        noConflictClear: false,
        terminalsRead: [],
        lastCompletedAt: 1000,
      };
      const merged = mergeSaveData(guest, older, { authoritativeWalletBalance: 165 });
      expect(merged.levelProgress.lvl_01_first_echo.stars).toBe(3);
      expect(merged.levelProgress.lvl_01_first_echo.bestTimelines).toBe(2);
      expect(merged.xp).toBe(220);

      const preview = computeGuestMigrationPreview(guest, createDefaultSaveData());
      useAccountStore.setState({
        user: {
          id: 'gwu_m',
          email: 'm@glitchworks.app',
          displayName: 'GuestMover',
          avatarUrl: null,
          avatarColor: '#22D3EE',
          hasPassword: true,
          googleLinked: false,
          walletBalance: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        migrationPrompt: { guestSave: guest, preview },
      });
      const m = mountEl(React.createElement(GuestMigrationModal));
      expect(m.container.textContent).toContain('Transfer Guest Progress?');
      expect(m.container.textContent).toContain('+165 GC');
      expect(m.container.textContent).toContain('Duplicate rewards');
      unmountEl(m.container, m.root);
    });

    it('renders Global, Personal Bests, and Local tabs on LeaderboardsScreen without fabricating players', () => {
      useAccountStore.setState({
        config: {
          provider: 'none',
          available: false,
          emailAuthEnabled: false,
          googleOAuthEnabled: false,
          passwordResetEmailEnabled: false,
          gameId: 'afterimage',
        },
      });
      const m = mountEl(React.createElement(LeaderboardsScreen));
      expect(m.container.querySelector('[data-testid="tab-lb-global"]')).not.toBeNull();
      expect(m.container.querySelector('[data-testid="tab-lb-personal"]')).not.toBeNull();
      expect(m.container.querySelector('[data-testid="tab-lb-local"]')).not.toBeNull();
      expect(m.container.textContent?.toLowerCase()).not.toContain('verified');

      act(() => {
        (m.container.querySelector('[data-testid="tab-lb-personal"]') as HTMLButtonElement).click();
      });
      expect(m.container.querySelector('[data-testid="lb-personal-panel"]')?.textContent).toContain(
        '20 Chambers'
      );

      act(() => {
        (m.container.querySelector('[data-testid="tab-lb-local"]') as HTMLButtonElement).click();
      });
      expect(m.container.querySelector('[data-testid="lb-local-panel"]')?.textContent).toContain(
        'LOCAL STORAGE'
      );

      unmountEl(m.container, m.root);
    });

    it('queues mutations offline and reports accurate Offline status without losing progress', async () => {
      const origOnline = navigator.onLine;
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      try {
        useAccountStore.setState({
          user: {
            id: 'gwu_offline',
            email: 'offline@glitchworks.app',
            displayName: 'OfflineRunner',
            avatarUrl: null,
            avatarColor: '#67E8F9',
            hasPassword: true,
            googleLinked: false,
            walletBalance: 100,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          syncStatus: 'synced',
          cloudRevision: 2,
        });

        // Queue a reward + save while offline
        useAccountStore.getState().queueReward({
          kind: 'terminal',
          refId: 'term_offline_1',
          idempotencyKey: 'term_offline_1',
        });
        const nextSave = createDefaultSaveData();
        nextSave.seenCinematic = true;
        useAppStore.setState({ save: nextSave });
        useAccountStore.getState().scheduleSaveSync();

        expect(useAccountStore.getState().syncStatus).toBe('offline');
        expect(useAccountStore.getState().pendingCount).toBe(2);

        // Flush while still offline keeps both ops queued safely
        await useAccountStore.getState().flushPendingQueue();
        expect(useAccountStore.getState().pendingCount).toBe(2);
        expect(useAccountStore.getState().syncStatus).toBe('offline');

        // Also test authoritative cosmetic purchase fails gracefully when offline (never mutates wallet)
        const buyRes = await useAccountStore
          .getState()
          .purchaseCosmeticAuthoritative('skin_phantom');
        expect(buyRes).toBe(false);
        expect(useAccountStore.getState().user?.walletBalance).toBe(100);
      } finally {
        Object.defineProperty(navigator, 'onLine', { value: origOnline, configurable: true });
      }
    });
  });
});
