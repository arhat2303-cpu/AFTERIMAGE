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
import { resolveProviderKind } from '@/services/glitchworksClient';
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
import {
  ACHIEVEMENT_REWARDS as NETLIFY_ACHIEVEMENT_REWARDS,
  COSMETIC_PRICES as NETLIFY_COSMETIC_PRICES,
  STARTER_COSMETICS as NETLIFY_STARTER_COSMETICS,
} from '../../netlify/functions/lib/catalog';
import {
  createNetlifyApiHandler,
  type PgClientLike,
  type PgPoolLike,
  type VerifiedIdentityUser,
} from '../../netlify/functions/lib/pgCore';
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

  it('keeps 100% price and reward parity across client data, Netlify Functions catalog, Node API catalog, and automatic Netlify Database migrations — with zero Supabase leftovers', () => {
    const repoRoot = path.resolve(__dirname, '../..');
    const pkgJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
    const netlifyToml = fs.readFileSync(path.join(repoRoot, 'netlify.toml'), 'utf8');
    const swJs = fs.readFileSync(path.join(repoRoot, 'public/sw.js'), 'utf8');
    const migrationsDir = path.join(repoRoot, 'netlify/database/migrations');
    const migrationSql = fs
      .readdirSync(migrationsDir)
      .sort()
      .map((dir) => fs.readFileSync(path.join(migrationsDir, dir, 'migration.sql'), 'utf8'))
      .join('\n');

    // Official Netlify native packages installed; Supabase completely removed
    expect(pkgJson.dependencies['@netlify/database']).toBeTruthy();
    expect(pkgJson.dependencies['@netlify/identity']).toBeTruthy();
    expect(pkgJson.dependencies['@netlify/functions']).toBeTruthy();
    expect(pkgJson.dependencies['@supabase/supabase-js']).toBeUndefined();
    expect(fs.existsSync(path.join(repoRoot, 'supabase'))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, 'src/services/supabaseProvider.ts'))).toBe(false);

    // netlify.toml configures Functions directory, non-forced SPA fallback, and no-store /api/*
    expect(netlifyToml).toContain('[functions]');
    expect(netlifyToml).toContain('directory = "netlify/functions"');
    expect(netlifyToml).toContain('for = "/api/*"');
    expect(netlifyToml).toContain('no-store');
    expect(swJs).toContain('/.netlify/');

    // Exact 33 cosmetics parity across client, local server, Netlify Functions, and migration SQL
    expect(Object.keys(COSMETIC_PRICES).length).toBe(COSMETIC_ITEMS.length);
    expect(Object.keys(NETLIFY_COSMETIC_PRICES).length).toBe(COSMETIC_ITEMS.length);
    expect(NETLIFY_STARTER_COSMETICS.length).toBe(7);
    for (const item of COSMETIC_ITEMS) {
      expect(COSMETIC_PRICES[item.id]).toBe(item.price);
      expect(NETLIFY_COSMETIC_PRICES[item.id]).toBe(item.price);
      expect(migrationSql).toContain(`'${item.id}', ${item.price}`);
    }

    // Exact 32 achievements parity across client, local server, Netlify Functions, and migration SQL
    expect(Object.keys(ACHIEVEMENT_REWARDS).length).toBe(ACHIEVEMENTS.length);
    expect(Object.keys(NETLIFY_ACHIEVEMENT_REWARDS).length).toBe(ACHIEVEMENTS.length);
    for (const ach of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_REWARDS[ach.id]).toEqual({ coins: ach.coins, xp: ach.xp });
      expect(NETLIFY_ACHIEVEMENT_REWARDS[ach.id]).toEqual({ coins: ach.coins, xp: ach.xp });
      expect(migrationSql).toContain(`'${ach.id}', ${ach.coins}, ${ach.xp}`);
    }

    // Standard PostgreSQL migration defines all 8 gw_* tables with zero Supabase-specific roles/auth schema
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
      expect(migrationSql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${tbl}\\b`, 'i'));
    }
    expect(migrationSql).not.toMatch(/\bauth\.users\b/i);
    expect(migrationSql).not.toMatch(/\bpgrst\b/i);

    // Zero database connection strings or @netlify/database imports leaked into browser src/
    const walkSrc = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
        const full = path.join(dir, ent.name);
        return ent.isDirectory() ? walkSrc(full) : [full];
      });
    for (const file of walkSrc(path.join(repoRoot, 'src'))) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/(?:from|import|require)\s*\(?\s*['"]@netlify\/database['"]/);
      expect(content).not.toContain('NETLIFY_DB_URL');
      expect(content).not.toContain('VITE_SUPABASE_');
    }

    // Provider resolution defaults to native Netlify with zero required VITE_* env vars
    expect(resolveProviderKind(undefined, {})).toBe('netlify');
    expect(resolveProviderKind({ provider: 'netlify' }, {})).toBe('netlify');
    expect(resolveProviderKind({ provider: 'api' }, {})).toBe('api');
    expect(
      resolveProviderKind({ provider: 'netlify' }, { VITE_GLITCHWORKS_API_URL: 'https://api.example.com' })
    ).toBe('api');
  });

  it('executes Netlify Functions pgCore routes securely: graceful degradation, CSRF, auth, atomic rewards/purchases, stale merge, anti-dup guest migration, and email-safe leaderboards', async () => {
    // Lightweight in-memory Postgres-compatible transactional pool exercising pgCore SQL paths
    type Row = Record<string, unknown>;
    interface MemState {
      games: Map<string, Row>;
      profiles: Map<string, Row>;
      saves: Map<string, Row>;
      ledger: Row[];
      migrations: Row[];
      leaderboard: Map<string, Row>;
    }
    const state: MemState = {
      games: new Map([['afterimage', { id: 'afterimage', name: 'AFTERIMAGE' }]]),
      profiles: new Map(),
      saves: new Map(),
      ledger: [],
      migrations: [],
      leaderboard: new Map(),
    };

    const runQuery = async <T = Row>(sql: string, params: unknown[] = []) => {
      const q = sql.replace(/\s+/g, ' ').trim();
      if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') return { rows: [] as T[] };
      if (/^SELECT 1 FROM gw_games/i.test(q)) {
        return { rows: [{ '?column?': 1 }] as T[] };
      }
      if (/^INSERT INTO gw_games/i.test(q)) {
        const [id, name] = params as [string, string];
        if (!state.games.has(id)) state.games.set(id, { id, name });
        return { rows: [] as T[] };
      }
      if (/^INSERT INTO gw_profiles/i.test(q)) {
        const [id, email, display_name, avatar_url, avatar_color] = params as [
          string,
          string,
          string,
          string | null,
          string,
        ];
        if (!state.profiles.has(id)) {
          const now = new Date().toISOString();
          state.profiles.set(id, {
            id,
            email,
            display_name,
            avatar_url,
            avatar_color,
            wallet_balance: 0,
            created_at: now,
            updated_at: now,
          });
        }
        return { rows: [] as T[] };
      }
      if (/^SELECT id, email, display_name.*FROM gw_profiles WHERE id = \$1/i.test(q)) {
        const row = state.profiles.get(String(params[0]));
        return { rows: (row ? [{ ...row }] : []) as T[] };
      }
      if (/^UPDATE gw_profiles SET email = \$1/i.test(q)) {
        const row = state.profiles.get(String(params[1]));
        if (row) row.email = params[0];
        return { rows: [] as T[] };
      }
      if (/^UPDATE gw_profiles SET display_name = COALESCE/i.test(q)) {
        const [nextName, nextColor, hasAvatar, nextAvatar, id] = params as [
          string | null,
          string | null,
          boolean,
          string | null,
          string,
        ];
        const row = state.profiles.get(id)!;
        if (nextName !== null) row.display_name = nextName;
        if (nextColor !== null) row.avatar_color = nextColor;
        if (hasAvatar) row.avatar_url = nextAvatar;
        row.updated_at = new Date().toISOString();
        return { rows: [{ ...row }] as T[] };
      }
      if (/^UPDATE gw_profiles SET wallet_balance = \$1/i.test(q)) {
        const row = state.profiles.get(String(params[1]))!;
        row.wallet_balance = Number(params[0]);
        row.updated_at = new Date().toISOString();
        return { rows: [] as T[] };
      }
      if (/^INSERT INTO gw_game_saves/i.test(q)) {
        const key = `${params[0]}::${params[1]}`;
        if (!state.saves.has(key)) {
          state.saves.set(key, {
            user_id: params[0],
            game_id: params[1],
            revision: 1,
            save_data: {},
            updated_at: new Date().toISOString(),
          });
        }
        return { rows: [] as T[] };
      }
      if (/^SELECT revision, save_data, updated_at FROM gw_game_saves/i.test(q)) {
        const row = state.saves.get(`${params[0]}::${params[1]}`);
        return { rows: (row ? [{ ...row }] : []) as T[] };
      }
      if (/^UPDATE gw_game_saves SET save_data/i.test(q)) {
        const [jsonStr, rev, uid, gid] = params as [string, number, string, string];
        state.saves.set(`${uid}::${gid}`, {
          user_id: uid,
          game_id: gid,
          revision: rev,
          save_data: JSON.parse(jsonStr),
          updated_at: new Date().toISOString(),
        });
        return { rows: [] as T[] };
      }
      if (/^SELECT coins FROM gw_achievement_catalog/i.test(q)) {
        const ach = NETLIFY_ACHIEVEMENT_REWARDS[String(params[1])];
        return { rows: (ach ? [{ coins: ach.coins }] : []) as T[] };
      }
      if (/^SELECT price, slot FROM gw_cosmetic_catalog/i.test(q)) {
        const itemId = String(params[1]);
        const price = NETLIFY_COSMETIC_PRICES[itemId];
        if (price === undefined) return { rows: [] as T[] };
        const slot = itemId.startsWith('skin_') ? 'skinId' : 'badgeId';
        return { rows: [{ price, slot }] as T[] };
      }
      if (/^SELECT id FROM gw_wallet_ledger WHERE idempotency_key = \$1/i.test(q)) {
        const found = state.ledger.find((r) => r.idempotency_key === params[0]);
        return { rows: (found ? [{ id: found.id }] : []) as T[] };
      }
      if (/^SELECT idempotency_key FROM gw_wallet_ledger WHERE user_id = \$1 AND game_id = \$2/i.test(q)) {
        return {
          rows: state.ledger
            .filter((r) => r.user_id === params[0] && r.game_id === params[1])
            .map((r) => ({ idempotency_key: r.idempotency_key })) as T[],
        };
      }
      if (/^SELECT id, game_id, delta, balance_after, reason, ref_id, created_at FROM gw_wallet_ledger/i.test(q)) {
        const rows = state.ledger
          .filter((r) => r.user_id === params[0] && Number(r.delta) !== 0)
          .slice()
          .reverse()
          .slice(0, Number(params[1]));
        return { rows: rows as T[] };
      }
      if (/^INSERT INTO gw_wallet_ledger/i.test(q)) {
        const [id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key] =
          params.length === 8
            ? params
            : params.length === 7
              ? [params[0], params[1], params[2], params[3], params[4], 'guest_migration', params[5], params[6]]
              : [params[0], params[1], params[2], 0, params[3], 'lock', params[4], params[5]];
        if (!state.ledger.some((r) => r.idempotency_key === idempotency_key)) {
          state.ledger.push({
            id,
            user_id,
            game_id,
            delta: Number(delta),
            balance_after: Number(balance_after),
            reason,
            ref_id,
            idempotency_key,
            created_at: new Date().toISOString(),
          });
        }
        return { rows: [] as T[] };
      }
      if (/^SELECT id FROM gw_guest_migrations/i.test(q)) {
        const found = state.migrations.find(
          (m) => m.user_id === params[0] && m.game_id === params[1] && m.migration_key === params[2]
        );
        return { rows: (found ? [{ id: found.id }] : []) as T[] };
      }
      if (/^INSERT INTO gw_guest_migrations/i.test(q)) {
        state.migrations.push({
          id: params[0],
          user_id: params[1],
          game_id: params[2],
          migration_key: params[3],
        });
        return { rows: [] as T[] };
      }
      if (/^INSERT INTO gw_leaderboard_entries/i.test(q)) {
        const id = String(params[0]);
        if (!state.leaderboard.has(id)) {
          state.leaderboard.set(id, {
            id,
            game_id: params[1],
            user_id: params[2],
            level_id: params[3],
            level_name: params[4],
            mode: params[5],
            timelines_used: Number(params[6]),
            time_seconds: Number(params[7]),
            stars: Number(params[8]),
            no_conflicts: Boolean(params[9]),
            score: params[10],
            date_key: params[11],
            recorded_at: Number(params[12]),
          });
        }
        return { rows: [] as T[] };
      }
      if (/^WITH filtered AS/i.test(q)) {
        const gameId = String(params[0]);
        const viewerId = params[1] ? String(params[1]) : null;
        const rows = Array.from(state.leaderboard.values())
          .filter((e) => e.game_id === gameId)
          .sort(
            (a, b) =>
              Number(a.timelines_used) - Number(b.timelines_used) ||
              Number(a.time_seconds) - Number(b.time_seconds)
          )
          .map((e, i) => {
            const p = state.profiles.get(String(e.user_id))!;
            return {
              rank: i + 1,
              ...e,
              display_name: p.display_name,
              avatar_url: p.avatar_url,
              avatar_color: p.avatar_color,
              is_current_user: viewerId !== null && e.user_id === viewerId,
            };
          });
        return { rows: rows as T[] };
      }
      throw new Error(`Unhandled SQL in test stub: ${q}`);
    };

    const pool: PgPoolLike = {
      query: runQuery,
      connect: async (): Promise<PgClientLike> => ({ query: runQuery, release: () => undefined }),
    };

    // 1. Missing Netlify Database (e.g. legacy plan) degrades honestly with 503 + capability message
    const noDbHandler = createNetlifyApiHandler({
      getPool: async () => null,
      getIdentityUser: async () => null,
      getIdentitySettings: async () => ({
        available: true,
        autoconfirm: false,
        disableSignup: false,
        googleEnabled: false,
        emailEnabled: true,
      }),
      verifyOrigin: () => undefined,
    });
    const noDbCfg = await (await noDbHandler(new Request('https://afterimage.netlify.app/api/auth/config'))).json();
    expect(noDbCfg.provider).toBe('netlify');
    expect(noDbCfg.available).toBe(false);
    expect(noDbCfg.databaseConfigured).toBe(false);
    expect(noDbCfg.statusMessage).toContain('Credit-based');

    const noDbSess = await noDbHandler(new Request('https://afterimage.netlify.app/api/account/session'));
    expect(noDbSess.status).toBe(503);

    // 2. Active Netlify Identity + Netlify Database handler
    let activeUser: VerifiedIdentityUser | null = null;
    const handler = createNetlifyApiHandler({
      getPool: async () => pool,
      getIdentityUser: async () => activeUser,
      getIdentitySettings: async () => ({
        available: true,
        autoconfirm: true,
        disableSignup: false,
        googleEnabled: true,
        emailEnabled: true,
      }),
      verifyOrigin: (req) => {
        const origin = req.headers.get('origin');
        if (origin !== 'https://afterimage.netlify.app') {
          throw new Error('Origin mismatch');
        }
      },
    });

    const call = async (method: string, route: string, body?: unknown, origin = 'https://afterimage.netlify.app') => {
      const headers: Record<string, string> = {};
      if (method !== 'GET') headers.origin = origin;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const res = await handler(
        new Request(`https://afterimage.netlify.app${route}`, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        })
      );
      return { status: res.status, data: await res.json() };
    };

    // Health & config report full readiness including Google OAuth
    const health = await call('GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.data.ok).toBe(true);
    expect(health.data.migrationsApplied).toBe(true);

    const cfg = await call('GET', '/api/auth/config');
    expect(cfg.data.available).toBe(true);
    expect(cfg.data.googleOAuthEnabled).toBe(true);

    // Cross-origin POST blocked with 403 CSRF
    const csrf = await call('POST', '/api/wallet/reward', {}, 'https://evil.example');
    expect(csrf.status).toBe(403);

    // Signed-out requests return 401 on protected routes
    const unauth = await call('POST', '/api/wallet/purchase', { itemId: 'skin_phantom' });
    expect(unauth.status).toBe(401);

    // Sign in via Netlify Identity user
    activeUser = {
      id: 'nf_user_alpha',
      email: 'alpha@glitchworks.app',
      name: 'AlphaEcho',
      provider: 'email',
    };
    const sess = await call('GET', '/api/account/session?gameId=afterimage');
    expect(sess.status).toBe(200);
    expect(sess.data.authenticated).toBe(true);
    expect(sess.data.user.displayName).toBe('AlphaEcho');
    expect(sess.data.user.walletBalance).toBe(0);

    // Reject javascript: XSS avatar URL
    const badProfile = await call('PATCH', '/api/account/profile', {
      avatarUrl: 'javascript:alert(1)',
    });
    expect(badProfile.status).toBe(400);

    // Claim level_clear reward (3 stars, no conflicts -> 75 + 75 + 15 = 165 GC)
    const r1 = await call('POST', '/api/wallet/reward', {
      kind: 'level_clear',
      refId: 'lvl_01_first_echo',
      stars: 3,
      noConflicts: true,
      idempotencyKey: 'clr_nf_001',
    });
    expect(r1.data.granted).toBe(165);
    expect(r1.data.walletBalance).toBe(165);

    // Exact duplicate blocked; second key cannot double-claim first_clear or stars (25 + 15 = 40 GC)
    const r1Dup = await call('POST', '/api/wallet/reward', {
      kind: 'level_clear',
      refId: 'lvl_01_first_echo',
      stars: 3,
      noConflicts: true,
      idempotencyKey: 'clr_nf_001',
    });
    expect(r1Dup.data.duplicate).toBe(true);
    expect(r1Dup.data.granted).toBe(0);

    const r1Repeat = await call('POST', '/api/wallet/reward', {
      kind: 'level_clear',
      refId: 'lvl_01_first_echo',
      stars: 3,
      noConflicts: true,
      idempotencyKey: 'clr_nf_002',
    });
    expect(r1Repeat.data.granted).toBe(40);
    expect(r1Repeat.data.walletBalance).toBe(205);

    // Atomic cosmetic purchase: expensive fails 409, affordable deducts 120 -> 85 GC
    const tooMuch = await call('POST', '/api/wallet/purchase', { itemId: 'skin_infinity' });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.data.code).toBe('INSUFFICIENT_FUNDS');

    const buyOk = await call('POST', '/api/wallet/purchase', { itemId: 'skin_phantom', equip: true });
    expect(buyOk.status).toBe(200);
    expect(buyOk.data.walletBalance).toBe(85);
    expect(buyOk.data.save.ownedCosmetics).toContain('skin_phantom');
    expect(buyOk.data.save.equipped.skinId).toBe('skin_phantom');

    // Tampered save sync cannot inflate coins or grant unowned cosmetics
    const tampered = createDefaultSaveData();
    tampered.glitchCoins = 999_999;
    tampered.ownedCosmetics.push('skin_infinity');
    tampered.xp = 640;
    const synced = await call('PUT', '/api/sync/save', {
      gameId: 'afterimage',
      save: tampered,
      baseRevision: 1,
    });
    expect(synced.data.merged).toBe(true);
    expect(synced.data.walletBalance).toBe(85);
    expect(synced.data.save.glitchCoins).toBe(85);
    expect(synced.data.save.ownedCosmetics).toContain('skin_phantom');
    expect(synced.data.save.ownedCosmetics).not.toContain('skin_infinity');

    // Universal GlitchWorks wallet shared with separate future game
    const otherGame = await call('PUT', '/api/sync/save', {
      gameId: 'comet-dodge',
      save: { highScore: 5500 },
      baseRevision: 1,
    });
    expect(otherGame.data.walletBalance).toBe(85);

    // Leaderboard never exposes email addresses
    await call('POST', '/api/leaderboards/submit', {
      id: 'nf_run_1',
      levelId: 'lvl_01_first_echo',
      levelName: 'First Echo',
      mode: 'campaign',
      timelinesUsed: 2,
      timeSeconds: 14.25,
      stars: 3,
      noConflicts: true,
    });
    const lb = await call('GET', '/api/leaderboards/global?gameId=afterimage');
    expect(lb.data.entries.length).toBe(1);
    expect(lb.data.entries[0].displayName).toBe('AlphaEcho');
    expect(JSON.stringify(lb.data.entries)).not.toContain('alpha@glitchworks.app');
    expect(lb.data.entries[0].isCurrentUser).toBe(true);

    // Ledger excludes internal 0-delta lock rows
    const ledger = await call('GET', '/api/wallet/ledger');
    expect(ledger.data.transactions.every((t: { delta: number }) => t.delta !== 0)).toBe(true);

    // Guest migration caps tampered coins and blocks re-importing
    const guest = createDefaultSaveData();
    guest.glitchCoins = 250_000;
    guest.unlockedAchievements.first_echo = Date.now(); // +40 GC eligible
    const mig1 = await call('POST', '/api/sync/migrate-guest', {
      gameId: 'afterimage',
      guestSave: guest,
      migrationKey: 'gm_netlify_test_001',
    });
    expect(mig1.data.alreadyMigrated).toBe(false);
    expect(mig1.data.coinsGranted).toBe(40);
    expect(mig1.data.walletBalance).toBe(125);

    const mig2 = await call('POST', '/api/sync/migrate-guest', {
      gameId: 'afterimage',
      guestSave: guest,
      migrationKey: 'gm_netlify_test_001',
    });
    expect(mig2.data.alreadyMigrated).toBe(true);
    expect(mig2.data.coinsGranted).toBe(0);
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
      // Prioritizes email auth cleanly when Google OAuth is not enabled
      expect(modal?.textContent).not.toContain('Continue with Google');
      expect(modal?.textContent).toContain('Sign in with email');
      expect(modal?.textContent).toContain('Create account');
      expect(modal?.textContent).toContain('Forgot password?');
      expect(modal?.textContent).toContain('Continue as guest');

      // Enabling Google provider in Netlify Identity immediately activates Google Sign-In button
      act(() => {
        useAccountStore.setState((prev) => ({
          config: { ...prev.config, provider: 'netlify', available: true, googleOAuthEnabled: true },
        }));
      });
      expect(modal?.textContent).toContain('Continue with Google');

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
        '40 Chambers'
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
