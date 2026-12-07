import {
  ACHIEVEMENT_REWARDS,
  ASSISTANCE_PRICES,
  ASSISTANCE_UNLOCK_ATTEMPTS,
  COSMETIC_PRICES,
  DEFAULT_GAME_ID,
  REWARD_CONSTANTS,
  STARTER_COSMETICS,
  VALID_GAME_MODES,
  createEmptyAfterimageSave,
  getCosmeticSlot,
  getServerAssistancePrice,
  isAssistanceProductId,
  mergeAfterimageSaves,
  sanitizeRawSave,
  type AfterimageSavePayload,
  type AssistanceProductId,
} from './catalog.ts';

const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap
const AVATAR_PALETTE = ['#22D3EE', '#67E8F9', '#8B5CF6', '#F472B6', '#34D399', '#FBBF24'];
const GAME_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export interface PgQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount?: number | null;
}

export interface PgClientLike {
  query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<PgQueryResult<T>>;
  release: () => void;
}

export interface PgPoolLike {
  query: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<PgQueryResult<T>>;
  connect: () => Promise<PgClientLike>;
}

export interface VerifiedIdentityUser {
  id: string;
  email?: string;
  name?: string;
  pictureUrl?: string;
  provider?: string;
  userMetadata?: Record<string, unknown>;
  appMetadata?: Record<string, unknown>;
}

export interface IdentitySettingsInfo {
  available: boolean;
  autoconfirm: boolean;
  disableSignup: boolean;
  googleEnabled: boolean;
  emailEnabled: boolean;
}

export interface NetlifyApiDeps {
  getPool: () => Promise<PgPoolLike | null>;
  getIdentityUser: (req: Request) => Promise<VerifiedIdentityUser | null>;
  getIdentitySettings: () => Promise<IdentitySettingsInfo>;
  verifyOrigin: (req: Request) => void;
}

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
  wallet_balance: number;
  created_at: string | Date;
  updated_at: string | Date;
}

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeGameId(input: unknown): string | null {
  const val = typeof input === 'string' && input.trim() ? input.trim().toLowerCase() : DEFAULT_GAME_ID;
  return GAME_ID_REGEX.test(val) ? val : null;
}

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function sanitizeDisplayName(input: unknown, fallbackEmail?: string): string {
  const raw =
    typeof input === 'string' && input.trim()
      ? input
      : typeof fallbackEmail === 'string' && fallbackEmail.includes('@')
        ? fallbackEmail.split('@')[0]
        : 'GlitchWorks Player';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'GlitchWorks Player';
}

function sanitizeAvatarUrl(input: unknown): { valid: boolean; value: string | null } {
  if (input === null || input === undefined || input === '') {
    return { valid: true, value: null };
  }
  if (typeof input !== 'string') return { valid: false, value: null };
  const trimmed = input.trim();
  if (!trimmed) return { valid: true, value: null };
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 512) {
    return { valid: false, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, value: null };
    }
    return { valid: true, value: parsed.toString().slice(0, 512) };
  } catch {
    return { valid: false, value: null };
  }
}

function toEpochMs(v: string | Date | number | null | undefined): number {
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'string') {
    const parsed = Date.parse(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function makeId(prefix: string): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function formatUser(row: ProfileRow, identity: VerifiedIdentityUser) {
  const provider = String(identity.provider ?? identity.appMetadata?.provider ?? 'email').toLowerCase();
  const providersList = Array.isArray(identity.appMetadata?.providers)
    ? (identity.appMetadata?.providers as string[]).map((p) => String(p).toLowerCase())
    : [provider];
  return {
    id: row.id,
    email: row.email || identity.email || '',
    displayName: row.display_name,
    avatarUrl: row.avatar_url || null,
    avatarColor: row.avatar_color || '#22D3EE',
    hasPassword: providersList.includes('email') || provider === 'email',
    googleLinked: providersList.includes('google') || provider === 'google',
    walletBalance: Number(row.wallet_balance) || 0,
    createdAt: toEpochMs(row.created_at),
    updatedAt: toEpochMs(row.updated_at),
  };
}

async function withTransaction<T>(
  pool: PgPoolLike,
  fn: (client: PgClientLike) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

async function ensureGameAndProfile(
  client: Pick<PgClientLike, 'query'>,
  identity: VerifiedIdentityUser,
  gameId: string,
  forUpdate = false
): Promise<ProfileRow> {
  await client.query(
    `INSERT INTO gw_games (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`,
    [gameId, gameId === 'afterimage' ? 'AFTERIMAGE' : gameId.toUpperCase()]
  );

  const meta = identity.userMetadata ?? {};
  const displayName = sanitizeDisplayName(
    identity.name ?? meta.full_name ?? meta.display_name ?? meta.name,
    identity.email
  );
  const avatarCheck = sanitizeAvatarUrl(
    identity.pictureUrl ?? meta.avatar_url ?? meta.picture
  );
  const avatarColor = pickAvatarColor(identity.id);
  const email = (identity.email ?? '').trim().toLowerCase();

  await client.query(
    `INSERT INTO gw_profiles (id, email, display_name, avatar_url, avatar_color, wallet_balance)
     VALUES ($1, $2, $3, $4, $5, 0)
     ON CONFLICT (id) DO NOTHING`,
    [identity.id, email, displayName, avatarCheck.valid ? avatarCheck.value : null, avatarColor]
  );

  const lockSql = forUpdate ? ' FOR UPDATE' : '';
  const { rows } = await client.query<ProfileRow>(
    `SELECT id, email, display_name, avatar_url, avatar_color, wallet_balance, created_at, updated_at
     FROM gw_profiles
     WHERE id = $1${lockSql}`,
    [identity.id]
  );
  const row = rows[0];
  if (!row) throw new Error('Unable to load GlitchWorks profile.');

  // Keep verified Identity email synced if user changed email in Identity
  if (email && row.email !== email) {
    await client.query(
      `UPDATE gw_profiles SET email = $1, updated_at = NOW() WHERE id = $2`,
      [email, identity.id]
    );
    row.email = email;
  }

  return row;
}

async function loadOrCreateSave(
  client: Pick<PgClientLike, 'query'>,
  userId: string,
  gameId: string,
  walletBalance: number,
  forUpdate = false
): Promise<{
  rawSave: Record<string, unknown>;
  afterimageSave: AfterimageSavePayload;
  revision: number;
  updatedAt: number;
}> {
  await client.query(
    `INSERT INTO gw_game_saves (user_id, game_id, revision, save_data)
     VALUES ($1, $2, 1, '{}'::jsonb)
     ON CONFLICT (user_id, game_id) DO NOTHING`,
    [userId, gameId]
  );
  const lockSql = forUpdate ? ' FOR UPDATE' : '';
  const { rows } = await client.query<{
    revision: number;
    save_data: unknown;
    updated_at: string | Date;
  }>(
    `SELECT revision, save_data, updated_at
     FROM gw_game_saves
     WHERE user_id = $1 AND game_id = $2${lockSql}`,
    [userId, gameId]
  );
  const row = rows[0];
  const parsed =
    typeof row?.save_data === 'string'
      ? (JSON.parse(row.save_data) as Record<string, unknown>)
      : row?.save_data && typeof row.save_data === 'object' && !Array.isArray(row.save_data)
        ? (row.save_data as Record<string, unknown>)
        : {};

  const afterimageSave =
    Object.keys(parsed).length > 0
      ? sanitizeRawSave(parsed, walletBalance)
      : createEmptyAfterimageSave(walletBalance);

  return {
    rawSave: parsed,
    afterimageSave,
    revision: Number(row?.revision) || 1,
    updatedAt: toEpochMs(row?.updated_at),
  };
}

function isMissingSchemaError(err: unknown): boolean {
  const pgCode = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : '';
  return pgCode === '42P01' || /relation "gw_.*" does not exist/i.test(msg);
}

async function parseJsonBody(
  req: Request
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; res: Response }> {
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return { ok: false, res: json(413, { error: 'Request payload exceeds 512 KB limit.' }) };
  }
  if (!raw.trim()) return { ok: true, body: {} };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, res: json(400, { error: 'Expected JSON object body.' }) };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, res: json(400, { error: 'Invalid JSON payload.' }) };
  }
}

export function createNetlifyApiHandler(deps: NetlifyApiDeps) {
  return async function handleRequest(req: Request): Promise<Response> {
    const method = (req.method || 'GET').toUpperCase();
    const url = new URL(req.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    }

    // CSRF protection for all mutating endpoints
    if (method !== 'GET' && method !== 'HEAD') {
      try {
        deps.verifyOrigin(req);
      } catch {
        return json(403, { error: 'Cross-origin request refused.', code: 'ORIGIN_MISMATCH' });
      }
    }

    // ── Public Health Check ─────────────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/health') {
      const [pool, idSettings] = await Promise.all([
        deps.getPool().catch(() => null),
        deps.getIdentitySettings().catch(() => ({
          available: false,
          autoconfirm: false,
          disableSignup: false,
          googleEnabled: false,
          emailEnabled: false,
        })),
      ]);

      let dbReachable = false;
      let migrationsApplied = false;
      if (pool) {
        try {
          await pool.query('SELECT 1 FROM gw_games LIMIT 1');
          dbReachable = true;
          migrationsApplied = true;
        } catch (err) {
          if (isMissingSchemaError(err)) {
            dbReachable = true;
            migrationsApplied = false;
          }
        }
      }

      return json(200, {
        ok: dbReachable && migrationsApplied && idSettings.available,
        service: 'glitchworks-netlify',
        databaseConfigured: Boolean(pool && dbReachable),
        migrationsApplied,
        identityConfigured: idSettings.available,
        timestamp: Date.now(),
      });
    }

    // ── Auth & Platform Capability Discovery ────────────────────────────────
    if (method === 'GET' && pathname === '/api/auth/config') {
      const [pool, idSettings] = await Promise.all([
        deps.getPool().catch(() => null),
        deps.getIdentitySettings().catch(() => ({
          available: false,
          autoconfirm: false,
          disableSignup: false,
          googleEnabled: false,
          emailEnabled: false,
        })),
      ]);

      let dbReady = false;
      let migrationsPending = false;
      if (pool) {
        try {
          await pool.query('SELECT 1 FROM gw_games LIMIT 1');
          dbReady = true;
        } catch (err) {
          if (isMissingSchemaError(err)) {
            migrationsPending = true;
          }
        }
      }

      let statusMessage: string | undefined;
      if (!pool) {
        statusMessage =
          'Netlify Database is not provisioned on this deployment yet. On Netlify Credit-based plans it provisions automatically with @netlify/database installed; local guest gameplay remains fully available.';
      } else if (migrationsPending) {
        statusMessage =
          'Netlify Database connected, waiting for automatic deploy migrations (netlify/database/migrations/) to finish applying.';
      } else if (!dbReady) {
        statusMessage =
          'Netlify Database is temporarily unreachable. Local guest gameplay and saves remain available.';
      }

      return json(200, {
        provider: 'netlify',
        available: dbReady,
        databaseConfigured: dbReady,
        migrationsPending,
        identityConfigured: idSettings.available,
        emailAuthEnabled: idSettings.available ? idSettings.emailEnabled : true,
        googleOAuthEnabled: idSettings.googleEnabled,
        passwordResetEmailEnabled: idSettings.available ? idSettings.emailEnabled : true,
        disableSignup: idSettings.disableSignup,
        autoconfirm: idSettings.autoconfirm,
        gameId: DEFAULT_GAME_ID,
        statusMessage,
      });
    }

    // Resolve Netlify Database connection for all remaining routes
    let pool: PgPoolLike | null = null;
    try {
      pool = await deps.getPool();
    } catch {
      pool = null;
    }

    if (!pool) {
      return json(503, {
        error:
          'Netlify Database is not provisioned for this environment. Please verify your Netlify site is on a plan supporting Netlify Database. Local guest gameplay remains active.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    try {
      // ── Public Online Global Leaderboards (zero emails leaked) ────────────
      if (method === 'GET' && pathname === '/api/leaderboards/global') {
        const gameId = normalizeGameId(url.searchParams.get('gameId'));
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const levelId = (url.searchParams.get('levelId') || '').trim();
        const mode = (url.searchParams.get('mode') || '').trim();
        const scope = url.searchParams.get('scope') === 'personal' ? 'personal' : 'global';
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));

        const viewer = await deps.getIdentityUser(req).catch(() => null);
        if (scope === 'personal' && !viewer) {
          return json(200, { entries: [], scope, total: 0 });
        }

        const params: unknown[] = [gameId, viewer?.id ?? null];
        const where: string[] = ['e.game_id = $1'];
        if (levelId && levelId !== 'all') {
          params.push(levelId);
          where.push(`e.level_id = $${params.length}`);
        }
        if (mode && mode !== 'all') {
          if (!VALID_GAME_MODES.has(mode)) {
            return json(400, { error: 'Invalid mode filter.' });
          }
          params.push(mode);
          where.push(`e.mode = $${params.length}`);
        }
        if (scope === 'personal' && viewer) {
          params.push(viewer.id);
          where.push(`e.user_id = $${params.length}`);
        }
        params.push(limit);
        const limitParam = `$${params.length}`;
        const whereSql = where.join(' AND ');
        const dedupeFilter = scope === 'personal' ? '' : 'WHERE f.rn = 1';

        const { rows } = await pool.query<{
          rank: string | number;
          id: string;
          user_id: string;
          display_name: string;
          avatar_url: string | null;
          avatar_color: string;
          level_id: string;
          level_name: string;
          mode: string;
          timelines_used: number;
          time_seconds: string | number;
          stars: number;
          no_conflicts: boolean;
          score: number | null;
          date_key: string | null;
          recorded_at: string | number;
          is_current_user: boolean;
        }>(
          `WITH filtered AS (
             SELECT
               e.id, e.user_id, e.level_id, e.level_name, e.mode,
               e.timelines_used, e.time_seconds, e.stars, e.no_conflicts,
               e.score, e.date_key, e.recorded_at,
               p.display_name, p.avatar_url, p.avatar_color,
               ($2::text IS NOT NULL AND e.user_id = $2::text) AS is_current_user,
               ROW_NUMBER() OVER (
                 PARTITION BY e.user_id, e.level_id, e.mode
                 ORDER BY e.timelines_used ASC, e.time_seconds ASC, e.recorded_at ASC
               ) AS rn
             FROM gw_leaderboard_entries e
             JOIN gw_profiles p ON p.id = e.user_id
             WHERE ${whereSql}
           )
           SELECT
             ROW_NUMBER() OVER (
               ORDER BY f.timelines_used ASC, f.time_seconds ASC, f.recorded_at ASC
             ) AS rank,
             f.id, f.user_id, f.display_name, f.avatar_url, f.avatar_color,
             f.level_id, f.level_name, f.mode, f.timelines_used, f.time_seconds,
             f.stars, f.no_conflicts, f.score, f.date_key, f.recorded_at,
             f.is_current_user
           FROM filtered f
           ${dedupeFilter}
           ORDER BY f.timelines_used ASC, f.time_seconds ASC, f.recorded_at ASC
           LIMIT ${limitParam}`,
          params
        );

        const entries = rows.map((r) => ({
          rank: Number(r.rank),
          id: r.id,
          userId: r.user_id,
          displayName: r.display_name,
          avatarUrl: r.avatar_url || null,
          avatarColor: r.avatar_color || '#22D3EE',
          levelId: r.level_id,
          levelName: r.level_name,
          mode: r.mode,
          timelinesUsed: Number(r.timelines_used),
          timeSeconds: Number(r.time_seconds),
          stars: Number(r.stars),
          noConflicts: Boolean(r.no_conflicts),
          score: r.score !== null && r.score !== undefined ? Number(r.score) : undefined,
          dateKey: r.date_key ?? undefined,
          recordedAt: Number(r.recorded_at),
          isCurrentUser: Boolean(r.is_current_user),
        }));

        return json(200, { entries, scope, total: entries.length });
      }

      // ── Session bootstrap (returns authenticated: false cleanly if signed out) ──
      if (
        method === 'GET' &&
        (pathname === '/api/account/session' || pathname === '/api/auth/session')
      ) {
        const gameId = normalizeGameId(url.searchParams.get('gameId'));
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const identity = await deps.getIdentityUser(req).catch(() => null);
        if (!identity?.id) {
          return json(200, { authenticated: false, user: null, save: null, revision: 0 });
        }

        const payload = await withTransaction(pool, async (client) => {
          const profile = await ensureGameAndProfile(client, identity, gameId, false);
          const saveRow = await loadOrCreateSave(
            client,
            identity.id,
            gameId,
            Number(profile.wallet_balance) || 0,
            false
          );
          return {
            authenticated: true,
            user: formatUser(profile, identity),
            save: gameId === DEFAULT_GAME_ID ? saveRow.afterimageSave : saveRow.rawSave,
            revision: saveRow.revision,
            updatedAt: saveRow.updatedAt,
          };
        });
        return json(200, payload);
      }

      // ── All remaining routes require a verified Netlify Identity user ───────
      const identity = await deps.getIdentityUser(req).catch(() => null);
      if (!identity?.id) {
        return json(401, { error: 'Authentication required.', code: 'UNAUTHORIZED' });
      }

      let body: Record<string, unknown> = {};
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
        const parsed = await parseJsonBody(req);
        if (!parsed.ok) return parsed.res;
        body = parsed.body;
      }

      // ── Update Player Profile (never edits wallet_balance) ──────────────────
      if (method === 'PATCH' && pathname === '/api/account/profile') {
        let nextName: string | null = null;
        if (body.displayName !== undefined) {
          const cleaned = String(body.displayName).trim().replace(/\s+/g, ' ');
          if (cleaned.length < 2 || cleaned.length > 32) {
            return json(400, { error: 'Display name must be 2 to 32 characters.' });
          }
          nextName = cleaned;
        }

        let nextColor: string | null = null;
        if (body.avatarColor !== undefined) {
          const col = String(body.avatarColor).trim();
          if (!HEX_COLOR_REGEX.test(col)) {
            return json(400, { error: 'Avatar color must be a valid hex code (e.g. #22D3EE).' });
          }
          nextColor = col;
        }

        let hasAvatarUpdate = false;
        let nextAvatar: string | null = null;
        if (body.avatarUrl !== undefined) {
          const checked = sanitizeAvatarUrl(body.avatarUrl);
          if (!checked.valid) {
            return json(400, { error: 'Avatar URL must use http:// or https://.' });
          }
          hasAvatarUpdate = true;
          nextAvatar = checked.value;
        }

        const updated = await withTransaction(pool, async (client) => {
          await ensureGameAndProfile(client, identity, DEFAULT_GAME_ID, true);
          const { rows } = await client.query<ProfileRow>(
            `UPDATE gw_profiles
             SET display_name = COALESCE($1, display_name),
                 avatar_color = COALESCE($2, avatar_color),
                 avatar_url = CASE WHEN $3::boolean THEN $4 ELSE avatar_url END,
                 updated_at = NOW()
             WHERE id = $5
             RETURNING id, email, display_name, avatar_url, avatar_color, wallet_balance, created_at, updated_at`,
            [nextName, nextColor, hasAvatarUpdate, nextAvatar, identity.id]
          );
          return formatUser(rows[0], identity);
        });

        return json(200, { user: updated });
      }

      // ── Fetch Authoritative Wallet Ledger (excludes internal 0-delta locks) ─
      if (method === 'GET' && pathname === '/api/wallet/ledger') {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
        const profile = await ensureGameAndProfile(pool, identity, DEFAULT_GAME_ID, false);
        const { rows } = await pool.query<{
          id: string;
          game_id: string;
          delta: number;
          balance_after: number;
          reason: string;
          ref_id: string | null;
          created_at: string | Date;
        }>(
          `SELECT id, game_id, delta, balance_after, reason, ref_id, created_at
           FROM gw_wallet_ledger
           WHERE user_id = $1 AND delta <> 0
           ORDER BY created_at DESC
           LIMIT $2`,
          [identity.id, limit]
        );

        return json(200, {
          walletBalance: Number(profile.wallet_balance) || 0,
          transactions: rows.map((r) => ({
            id: r.id,
            gameId: r.game_id,
            delta: Number(r.delta),
            balanceAfter: Number(r.balance_after),
            reason: r.reason,
            refId: r.ref_id,
            createdAt: toEpochMs(r.created_at),
          })),
        });
      }

      // ── Claim Server-Controlled Idempotent GlitchCoin Reward ────────────────
      if (method === 'POST' && pathname === '/api/wallet/reward') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
        const refId = typeof body.refId === 'string' ? body.refId.trim() : '';
        const clientKey =
          typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
        if (!refId || refId.length > 80) {
          return json(400, { error: 'Valid refId is required.' });
        }

        const outcome = await withTransaction(pool, async (client) => {
          const profile = await ensureGameAndProfile(client, identity, gameId, true);
          const curBalance = Number(profile.wallet_balance) || 0;

          let delta = 0;
          let reason = kind;
          let idemKey = '';
          let firstClear = false;
          let fcKey = '';
          let clampedStars = 1;

          if (kind === 'achievement') {
            const { rows: achRows } = await client.query<{ coins: number }>(
              `SELECT coins FROM gw_achievement_catalog WHERE game_id = $1 AND achievement_id = $2`,
              [gameId, refId]
            );
            const rewardCoins = achRows[0]?.coins ?? ACHIEVEMENT_REWARDS[refId]?.coins;
            if (rewardCoins === undefined) {
              return { status: 400, data: { error: 'Unknown achievement ID.' } };
            }
            delta = Number(rewardCoins);
            idemKey = `ach:${identity.id}:${gameId}:${refId}`;
            reason = `achievement:${refId}`;
          } else if (kind === 'terminal') {
            delta = REWARD_CONSTANTS.TERMINAL_COINS;
            idemKey = `term:${identity.id}:${gameId}:${refId}`;
            reason = `terminal:${refId}`;
          } else if (kind === 'infinite_tier') {
            const tier = Math.floor(Number(body.tier));
            if (
              !Number.isFinite(tier) ||
              tier < 2 ||
              tier > REWARD_CONSTANTS.MAX_INFINITE_TIER
            ) {
              return { status: 400, data: { error: 'Invalid infinite tier (must be 2–50).' } };
            }
            delta = REWARD_CONSTANTS.INFINITE_TIER_COINS;
            idemKey = `inf:${identity.id}:${gameId}:tier_${tier}`;
            reason = `infinite_tier:${tier}`;
          } else if (kind === 'level_clear') {
            if (clientKey.length < 3) {
              return { status: 400, data: { error: 'Valid idempotencyKey is required.' } };
            }
            idemKey = `u:${identity.id}:${gameId}:${clientKey.slice(0, 120)}`;
            const dup = await client.query<{ id: string }>(
              `SELECT id FROM gw_wallet_ledger WHERE idempotency_key = $1`,
              [idemKey]
            );
            if (dup.rows[0]) {
              return {
                status: 200,
                data: {
                  duplicate: true,
                  granted: 0,
                  walletBalance: curBalance,
                  transactionId: dup.rows[0].id,
                },
              };
            }

            const saveRow = await loadOrCreateSave(client, identity.id, gameId, curBalance, false);
            const prevRec = saveRow.afterimageSave.levelProgress[refId];
            fcKey = `fc:${identity.id}:${gameId}:${refId}`;

            const fcLock = await client.query<{ id: string }>(
              `SELECT id FROM gw_wallet_ledger WHERE idempotency_key = $1`,
              [fcKey]
            );
            firstClear = !prevRec?.completed && !fcLock.rows[0];

            const prevStars = prevRec?.stars ?? 0;
            clampedStars = Math.min(3, Math.max(1, Math.floor(Number(body.stars) || 1)));
            let extraStars = 0;
            for (let s = 1; s <= clampedStars; s++) {
              if (s > prevStars) {
                const sLock = await client.query<{ id: string }>(
                  `SELECT id FROM gw_wallet_ledger WHERE idempotency_key = $1`,
                  [`star:${identity.id}:${gameId}:${refId}:${s}`]
                );
                if (!sLock.rows[0]) extraStars += 1;
              }
            }
            const noConflicts = Boolean(body.noConflicts);
            delta =
              (firstClear
                ? REWARD_CONSTANTS.FIRST_CLEAR_COINS
                : REWARD_CONSTANTS.REPEAT_CLEAR_COINS) +
              extraStars * REWARD_CONSTANTS.EXTRA_STAR_COINS +
              (noConflicts ? REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS : 0);
            reason = `${firstClear ? 'first_clear' : 'level_clear'}:${refId}`;
          } else {
            return { status: 400, data: { error: 'Unsupported reward kind.' } };
          }

          const existing = await client.query<{ id: string }>(
            `SELECT id FROM gw_wallet_ledger WHERE idempotency_key = $1`,
            [idemKey]
          );
          if (existing.rows[0]) {
            return {
              status: 200,
              data: {
                duplicate: true,
                granted: 0,
                walletBalance: curBalance,
                transactionId: existing.rows[0].id,
              },
            };
          }

          const nextBalance = curBalance + delta;
          const txId = makeId('tx');
          await client.query(
            `UPDATE gw_profiles SET wallet_balance = $1, updated_at = NOW() WHERE id = $2`,
            [nextBalance, identity.id]
          );
          await client.query(
            `INSERT INTO gw_wallet_ledger
               (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [txId, identity.id, gameId, delta, nextBalance, reason, refId, idemKey]
          );

          // Record 0-delta first-clear & star locks so rapid back-to-back calls
          // before save sync can never double-award one-time chamber bonuses.
          if (kind === 'level_clear') {
            if (firstClear) {
              await client.query(
                `INSERT INTO gw_wallet_ledger
                   (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
                 VALUES ($1, $2, $3, 0, $4, 'first_clear_lock', $5, $6)
                 ON CONFLICT (idempotency_key) DO NOTHING`,
                [makeId('lk'), identity.id, gameId, nextBalance, refId, fcKey]
              );
            }
            for (let s = 1; s <= clampedStars; s++) {
              await client.query(
                `INSERT INTO gw_wallet_ledger
                   (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
                 VALUES ($1, $2, $3, 0, $4, 'star_reward_lock', $5, $6)
                 ON CONFLICT (idempotency_key) DO NOTHING`,
                [
                  makeId('lk'),
                  identity.id,
                  gameId,
                  nextBalance,
                  refId,
                  `star:${identity.id}:${gameId}:${refId}:${s}`,
                ]
              );
            }
          }

          return {
            status: 200,
            data: {
              duplicate: false,
              granted: delta,
              walletBalance: nextBalance,
              transactionId: txId,
            },
          };
        });

        return json(outcome.status, outcome.data);
      }

      // ── Atomic Server-Controlled Cosmetic Purchase ──────────────────────────
      if (method === 'POST' && pathname === '/api/wallet/purchase') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
        const equip = body.equip !== false;
        if (!itemId) return json(400, { error: 'itemId is required.' });

        const outcome = await withTransaction(pool, async (client) => {
          const { rows: itemRows } = await client.query<{ price: number; slot: string }>(
            `SELECT price, slot FROM gw_cosmetic_catalog WHERE game_id = $1 AND item_id = $2`,
            [gameId, itemId]
          );
          const catalogPrice =
            itemRows[0]?.price ??
            (Object.prototype.hasOwnProperty.call(COSMETIC_PRICES, itemId)
              ? COSMETIC_PRICES[itemId]
              : undefined);
          const slot = itemRows[0]?.slot ?? getCosmeticSlot(itemId);
          if (catalogPrice === undefined || !slot) {
            return { status: 400, data: { error: 'Unknown cosmetic item.' } };
          }
          const price = Number(catalogPrice);

          const profile = await ensureGameAndProfile(client, identity, gameId, true);
          const curBalance = Number(profile.wallet_balance) || 0;
          const saveRow = await loadOrCreateSave(client, identity.id, gameId, curBalance, true);
          const save = saveRow.afterimageSave;

          if (save.ownedCosmetics.includes(itemId)) {
            return {
              status: 200,
              data: {
                ok: true,
                alreadyOwned: true,
                walletBalance: curBalance,
                save,
                revision: saveRow.revision,
              },
            };
          }

          if (curBalance < price) {
            return {
              status: 409,
              data: {
                ok: false,
                code: 'INSUFFICIENT_FUNDS',
                error: 'Insufficient GlitchCoins.',
                walletBalance: curBalance,
                price,
              },
            };
          }

          const nextBalance = curBalance - price;
          if (price > 0) {
            await client.query(
              `UPDATE gw_profiles SET wallet_balance = $1, updated_at = NOW() WHERE id = $2`,
              [nextBalance, identity.id]
            );
            await client.query(
              `INSERT INTO gw_wallet_ledger
                 (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               ON CONFLICT (idempotency_key) DO NOTHING`,
              [
                makeId('tx'),
                identity.id,
                gameId,
                -price,
                nextBalance,
                `purchase:${itemId}`,
                itemId,
                `buy:${identity.id}:${gameId}:${itemId}`,
              ]
            );
          }

          save.ownedCosmetics = Array.from(new Set([...save.ownedCosmetics, itemId])).sort();
          if (equip && slot in save.equipped) {
            save.equipped[slot as keyof typeof save.equipped] = itemId;
          }
          save.glitchCoins = nextBalance;
          save.updatedAt = Date.now();
          const nextRev = saveRow.revision + 1;

          await client.query(
            `UPDATE gw_game_saves
             SET save_data = $1::jsonb, revision = $2, updated_at = NOW()
             WHERE user_id = $3 AND game_id = $4`,
            [JSON.stringify(save), nextRev, identity.id, gameId]
          );

          return {
            status: 200,
            data: {
              ok: true,
              alreadyOwned: false,
              pricePaid: price,
              walletBalance: nextBalance,
              save,
              revision: nextRev,
            },
          };
        });

        return json(outcome.status, outcome.data);
      }

      // ── Atomic Server-Authoritative Temporal Assistance Purchase ────────────
      //
      // Validates identity, campaign chamber, unlock eligibility (5 genuine attempts
      // recorded server-side), duplicate entitlements and wallet balance; then charges
      // exactly once inside a single transaction with an idempotency key so a retried or
      // duplicated request can never double-charge. Bypass is recorded separately from
      // completion so it can never yield stars, first-clear coins, XP or leaderboard rows.
      if (method === 'POST' && pathname === '/api/assistance/purchase') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const levelId = typeof body.levelId === 'string' ? body.levelId.trim() : '';
        const product = body.product;
        if (!levelId || levelId.length > 80) return json(400, { error: 'levelId is required.' });
        if (!isAssistanceProductId(product)) {
          return json(400, { error: 'Unknown assistance product.' });
        }

        const outcome = await withTransaction(pool, async (client) => {
          // 1. Chamber must exist in the authoritative campaign catalog.
          const { rows: chamberRows } = await client.query<Record<string, unknown>>(
            `SELECT level_id FROM gw_chamber_catalog WHERE game_id = $1 AND level_id = $2`,
            [gameId, levelId]
          );
          if (chamberRows.length === 0) {
            return { status: 400, data: { error: 'Unknown campaign chamber.' } };
          }

          const profile = await ensureGameAndProfile(client, identity, gameId, true);
          const curBalance = Number(profile.wallet_balance) || 0;
          const saveRow = await loadOrCreateSave(client, identity.id, gameId, curBalance, true);
          const save = saveRow.afterimageSave;
          const progress = save.levelProgress[levelId];
          const assist = save.chamberAssistance[levelId] ?? {
            hintOwned: false,
            guideOwned: false,
            guideWatched: false,
            hintPaid: 0,
            guidePaid: 0,
            guideStepReached: 0,
            updatedAt: 0,
          };

          if (progress?.completed && product !== 'guide') {
            return {
              status: 200,
              data: {
                ok: false,
                alreadyOwned: true,
                code: 'ALREADY_COMPLETED',
                walletBalance: curBalance,
                save,
                revision: saveRow.revision,
              },
            };
          }
          if (product === 'hint' && assist.hintOwned) {
            return {
              status: 200,
              data: {
                ok: true,
                alreadyOwned: true,
                code: 'ALREADY_OWNED',
                walletBalance: curBalance,
                save,
                revision: saveRow.revision,
              },
            };
          }
          if (product === 'guide' && assist.guideOwned) {
            return {
              status: 200,
              data: {
                ok: true,
                alreadyOwned: true,
                code: 'ALREADY_OWNED',
                walletBalance: curBalance,
                save,
                revision: saveRow.revision,
              },
            };
          }
          if (product === 'bypass' && progress?.bypassed) {
            return {
              status: 200,
              data: {
                ok: true,
                alreadyOwned: true,
                code: 'ALREADY_OWNED',
                walletBalance: curBalance,
                save,
                revision: saveRow.revision,
              },
            };
          }

          const attempts = Math.min(100_000, Number(progress?.attempts) || 0);
          const unlocked = Boolean(progress?.assistanceUnlocked) || attempts >= ASSISTANCE_UNLOCK_ATTEMPTS;
          if (!unlocked) {
            return {
              status: 403,
              data: {
                ok: false,
                code: 'NOT_ELIGIBLE',
                error: `Temporal Assistance unlocks after ${ASSISTANCE_UNLOCK_ATTEMPTS} genuine unsuccessful attempts.`,
                attempts,
                requiredAttempts: ASSISTANCE_UNLOCK_ATTEMPTS,
              },
            };
          }

          const price = getServerAssistancePrice(product as AssistanceProductId, assist.hintOwned);
          if (curBalance < price) {
            return {
              status: 409,
              data: {
                ok: false,
                code: 'INSUFFICIENT_FUNDS',
                error: 'Insufficient GlitchCoins.',
                walletBalance: curBalance,
                price,
              },
            };
          }

          // 2. Duplicate-prevention ledger claim. If this key already exists, the
          //    purchase was applied by a previous request — charge nothing further.
          const idempotencyKey = `ai_${product}:${identity.id}:${gameId}:${levelId}`;
          const ledgerId = makeId('tx');
          const nextBalance = curBalance - price;
          if (price > 0) {
            await client.query(
              `UPDATE gw_profiles SET wallet_balance = $1, updated_at = NOW() WHERE id = $2`,
              [nextBalance, identity.id]
            );
            const { rowCount } = await client.query(
              `INSERT INTO gw_wallet_ledger
                 (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               ON CONFLICT (idempotency_key) DO NOTHING`,
              [
                ledgerId,
                identity.id,
                gameId,
                -price,
                nextBalance,
                `assistance:${product}`,
                levelId,
                idempotencyKey,
              ]
            );
            if (!rowCount) {
              // Someone already recorded this exact purchase — roll the wallet back.
              await client.query(
                `UPDATE gw_profiles SET wallet_balance = $1, updated_at = NOW() WHERE id = $2`,
                [curBalance, identity.id]
              );
              return {
                status: 200,
                data: {
                  ok: true,
                  alreadyOwned: true,
                  code: 'DUPLICATE_PURCHASE',
                  walletBalance: curBalance,
                  save,
                  revision: saveRow.revision,
                },
              };
            }
          }

          // 3. Apply the entitlement to the authoritative save payload.
          const now = Date.now();
          if (product === 'hint') {
            save.chamberAssistance[levelId] = {
              ...assist,
              hintOwned: true,
              hintPaid: ASSISTANCE_PRICES.hint,
              updatedAt: now,
            };
            save.assistanceStats.hintsPurchased += 1;
          } else if (product === 'guide') {
            save.chamberAssistance[levelId] = {
              ...assist,
              guideOwned: true,
              guidePaid: ASSISTANCE_PRICES.guide,
              updatedAt: now,
            };
            save.assistanceStats.guidesPurchased += 1;
          } else {
            if (progress) {
              progress.bypassed = true;
              progress.bypassedAt = now;
              progress.assistanceUnlocked = true;
            } else {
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
                attempts: 0,
                assistanceUnlocked: true,
                bypassed: true,
                bypassedAt: now,
              };
            }
            // Mirror the entitlement server-side so it syncs across devices.
            await client.query(
              `INSERT INTO gw_chamber_assistance
                 (profile_id, game_id, level_id, attempts, assistance_unlocked, hint_owned,
                  guide_owned, guide_watched, bypassed, hint_paid, guide_paid, updated_at)
               VALUES ($1, $2, $3, $4, TRUE, FALSE, FALSE, FALSE, TRUE, 0, 0, NOW())
               ON CONFLICT (profile_id, game_id, level_id) DO UPDATE
                 SET bypassed = TRUE, assistance_unlocked = TRUE, updated_at = NOW()`,
              [identity.id, gameId, levelId, attempts]
            );
            save.assistanceStats.bypassesPurchased += 1;
          }

          if (product !== 'bypass') {
            await client.query(
              `INSERT INTO gw_chamber_assistance
                 (profile_id, game_id, level_id, attempts, assistance_unlocked, hint_owned,
                  guide_owned, guide_watched, bypassed, hint_paid, guide_paid, updated_at)
               VALUES ($1, $2, $3, $4, TRUE, $5, $6, $7, FALSE, $8, $9, NOW())
               ON CONFLICT (profile_id, game_id, level_id) DO UPDATE
                 SET hint_owned = gw_chamber_assistance.hint_owned OR EXCLUDED.hint_owned,
                     guide_owned = gw_chamber_assistance.guide_owned OR EXCLUDED.guide_owned,
                     assistance_unlocked = TRUE,
                     updated_at = NOW()`,
              [
                identity.id,
                gameId,
                levelId,
                attempts,
                product === 'hint' ? true : assist.hintOwned,
                product === 'guide' ? true : assist.guideOwned,
                assist.guideWatched,
                save.chamberAssistance[levelId]?.hintPaid ?? 0,
                save.chamberAssistance[levelId]?.guidePaid ?? 0,
              ]
            );
          }

          save.glitchCoins = nextBalance;
          save.updatedAt = now;
          const nextRev = saveRow.revision + 1;

          await client.query(
            `UPDATE gw_game_saves
             SET save_data = $1::jsonb, revision = $2, updated_at = NOW()
             WHERE user_id = $3 AND game_id = $4`,
            [JSON.stringify(save), nextRev, identity.id, gameId]
          );

          return {
            status: 200,
            data: {
              ok: true,
              alreadyOwned: false,
              product,
              levelId,
              pricePaid: price,
              walletBalance: nextBalance,
              save,
              revision: nextRev,
            },
          };
        });

        return json(outcome.status, outcome.data);
      }

      // ── Fetch Versioned Cloud Save ──────────────────────────────────────────
      if (method === 'GET' && pathname === '/api/sync/save') {
        const gameId = normalizeGameId(url.searchParams.get('gameId'));
        if (!gameId) return json(400, { error: 'Invalid gameId.' });

        const data = await withTransaction(pool, async (client) => {
          const profile = await ensureGameAndProfile(client, identity, gameId, false);
          const curBalance = Number(profile.wallet_balance) || 0;
          const saveRow = await loadOrCreateSave(client, identity.id, gameId, curBalance, false);
          return {
            gameId,
            save: gameId === DEFAULT_GAME_ID ? saveRow.afterimageSave : saveRow.rawSave,
            revision: saveRow.revision,
            walletBalance: curBalance,
            merged: false,
            updatedAt: saveRow.updatedAt,
          };
        });
        return json(200, data);
      }

      // ── Conflict-Aware Monotonic Save Sync ──────────────────────────────────
      if (method === 'PUT' && pathname === '/api/sync/save') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        if (!body.save || typeof body.save !== 'object' || Array.isArray(body.save)) {
          return json(400, { error: 'save object is required.' });
        }
        const baseRevision = Math.max(0, Math.floor(Number(body.baseRevision) || 0));

        const data = await withTransaction(pool, async (client) => {
          const profile = await ensureGameAndProfile(client, identity, gameId, false);
          const curBalance = Number(profile.wallet_balance) || 0;
          const current = await loadOrCreateSave(client, identity.id, gameId, curBalance, true);
          const merged = baseRevision > 0 && baseRevision < current.revision;

          let finalSave: unknown;
          if (gameId === DEFAULT_GAME_ID) {
            const incoming = sanitizeRawSave(body.save, curBalance);
            finalSave = mergeAfterimageSaves(current.afterimageSave, incoming, {
              authoritativeWalletBalance: curBalance,
              authoritativeOwnedCosmetics: current.afterimageSave.ownedCosmetics,
            });
          } else {
            // Isolated save payload for future GlitchWorks titles, sharing universal wallet
            finalSave = {
              ...(body.save as Record<string, unknown>),
              glitchCoins: curBalance,
            };
          }

          const nextRev = current.revision + 1;
          await client.query(
            `UPDATE gw_game_saves
             SET save_data = $1::jsonb, revision = $2, updated_at = NOW()
             WHERE user_id = $3 AND game_id = $4`,
            [JSON.stringify(finalSave), nextRev, identity.id, gameId]
          );

          return {
            gameId,
            save: finalSave,
            revision: nextRev,
            walletBalance: curBalance,
            merged,
            updatedAt: Date.now(),
          };
        });
        return json(200, data);
      }

      // ── Safe Anti-Duplicate Guest Progress Migration ────────────────────────
      if (method === 'POST' && pathname === '/api/sync/migrate-guest') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const migrationKey =
          typeof body.migrationKey === 'string' ? body.migrationKey.trim() : '';
        if (migrationKey.length < 8 || migrationKey.length > 128) {
          return json(400, { error: 'Valid migrationKey (8–128 chars) is required.' });
        }
        if (
          !body.guestSave ||
          typeof body.guestSave !== 'object' ||
          Array.isArray(body.guestSave)
        ) {
          return json(400, { error: 'guestSave object is required.' });
        }

        const data = await withTransaction(pool, async (client) => {
          const profile = await ensureGameAndProfile(client, identity, gameId, true);
          const curBalance = Number(profile.wallet_balance) || 0;
          const current = await loadOrCreateSave(client, identity.id, gameId, curBalance, true);

          const prevMig = await client.query<{ id: string }>(
            `SELECT id FROM gw_guest_migrations
             WHERE user_id = $1 AND game_id = $2 AND migration_key = $3`,
            [identity.id, gameId, migrationKey]
          );
          if (prevMig.rows[0]) {
            return {
              alreadyMigrated: true,
              coinsGranted: 0,
              chambersMerged: 0,
              achievementsMerged: 0,
              cosmeticsMerged: 0,
              walletBalance: curBalance,
              save: current.afterimageSave,
              revision: current.revision,
            };
          }

          const rawGuest = body.guestSave as Record<string, unknown>;
          const declaredCoins = Math.max(0, Math.floor(Number(rawGuest.glitchCoins) || 0));
          const guest = sanitizeRawSave(rawGuest, declaredCoins);
          const cloud = current.afterimageSave;

          // Load all existing idempotency locks for this user/game once
          const { rows: lockRows } = await client.query<{ idempotency_key: string }>(
            `SELECT idempotency_key FROM gw_wallet_ledger WHERE user_id = $1 AND game_id = $2`,
            [identity.id, gameId]
          );
          const lockedKeys = new Set(lockRows.map((r) => r.idempotency_key));

          let maxCoins = 0;
          let chambersMerged = 0;

          // 1. Newly completed chambers, extra stars, no-conflict bonuses, bounded repeat clears
          for (const [lvlId, gRec] of Object.entries(guest.levelProgress)) {
            if (!gRec.completed) continue;
            const cRec = cloud.levelProgress[lvlId];
            const fcKey = `fc:${identity.id}:${gameId}:${lvlId}`;
            if (!cRec?.completed && !lockedKeys.has(fcKey)) {
              chambersMerged += 1;
              maxCoins += REWARD_CONSTANTS.FIRST_CLEAR_COINS;
              for (let s = 1; s <= Math.min(3, gRec.stars); s++) {
                if (!lockedKeys.has(`star:${identity.id}:${gameId}:${lvlId}:${s}`)) {
                  maxCoins += REWARD_CONSTANTS.EXTRA_STAR_COINS;
                }
              }
              if (gRec.noConflictClear) {
                maxCoins += REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS;
              }
              const repeats = Math.min(
                REWARD_CONSTANTS.MAX_REPEAT_CLEARS_MIGRATION_PER_LEVEL,
                Math.max(0, (gRec.completions || 1) - 1)
              );
              maxCoins +=
                repeats *
                (REWARD_CONSTANTS.REPEAT_CLEAR_COINS + REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS);
            } else {
              const cStars = cRec?.stars ?? 0;
              for (let s = 1; s <= Math.min(3, gRec.stars); s++) {
                if (s > cStars && !lockedKeys.has(`star:${identity.id}:${gameId}:${lvlId}:${s}`)) {
                  maxCoins += REWARD_CONSTANTS.EXTRA_STAR_COINS;
                }
              }
              if (gRec.noConflictClear && !cRec?.noConflictClear) {
                maxCoins += REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS;
              }
            }
          }

          // 2. Newly unlocked valid achievements
          let achievementsMerged = 0;
          for (const achId of Object.keys(guest.unlockedAchievements)) {
            const achKey = `ach:${identity.id}:${gameId}:${achId}`;
            const rew = ACHIEVEMENT_REWARDS[achId];
            if (rew && !cloud.unlockedAchievements[achId] && !lockedKeys.has(achKey)) {
              achievementsMerged += 1;
              maxCoins += rew.coins;
            }
          }

          // 3. Newly discovered archive terminals (+25 GC each)
          const cloudTerms = new Set(cloud.stats.terminalsDiscovered);
          for (const tId of guest.stats.terminalsDiscovered) {
            if (!cloudTerms.has(tId) && !lockedKeys.has(`term:${identity.id}:${gameId}:${tId}`)) {
              maxCoins += REWARD_CONSTANTS.TERMINAL_COINS;
            }
          }

          // 4. Higher Infinite Factory tiers above default starter tier 1 (+50 GC per tier)
          const gTier = Math.min(
            REWARD_CONSTANTS.MAX_INFINITE_TIER,
            Math.max(1, guest.stats.bestInfiniteTier)
          );
          const cTier = Math.max(1, cloud.stats.bestInfiniteTier);
          for (let t = cTier + 1; t <= gTier; t++) {
            if (!lockedKeys.has(`inf:${identity.id}:${gameId}:tier_${t}`)) {
              maxCoins += REWARD_CONSTANTS.INFINITE_TIER_COINS;
            }
          }

          // 5. Approve paid guest cosmetics strictly within earned coin cap
          const ownedSet = new Set<string>([...STARTER_COSMETICS, ...cloud.ownedCosmetics]);
          let spentOnNew = 0;
          let cosmeticsMerged = 0;
          for (const itemId of guest.ownedCosmetics) {
            if (ownedSet.has(itemId)) continue;
            const price = COSMETIC_PRICES[itemId];
            if (price === undefined) continue;
            if (price === 0 || spentOnNew + price <= maxCoins) {
              ownedSet.add(itemId);
              spentOnNew += price;
              if (price > 0) cosmeticsMerged += 1;
            }
          }

          const coinsGranted = Math.min(declaredCoins, Math.max(0, maxCoins - spentOnNew));
          const nextBalance = curBalance + coinsGranted;

          if (coinsGranted > 0) {
            await client.query(
              `UPDATE gw_profiles SET wallet_balance = $1, updated_at = NOW() WHERE id = $2`,
              [nextBalance, identity.id]
            );
            await client.query(
              `INSERT INTO gw_wallet_ledger
                 (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
               VALUES ($1, $2, $3, $4, $5, 'guest_migration', $6, $7)
               ON CONFLICT (idempotency_key) DO NOTHING`,
              [
                makeId('tx'),
                identity.id,
                gameId,
                coinsGranted,
                nextBalance,
                migrationKey,
                `mig:${identity.id}:${gameId}:${migrationKey}`,
              ]
            );
          }

          // 6. Lock all migrated one-time rewards so they can never be re-claimed
          const insertLock = async (reason: string, refId: string, key: string) => {
            if (lockedKeys.has(key)) return;
            lockedKeys.add(key);
            await client.query(
              `INSERT INTO gw_wallet_ledger
                 (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
               VALUES ($1, $2, $3, 0, $4, $5, $6, $7)
               ON CONFLICT (idempotency_key) DO NOTHING`,
              [makeId('lk'), identity.id, gameId, nextBalance, reason, refId, key]
            );
          };

          for (const achId of Object.keys(guest.unlockedAchievements)) {
            if (ACHIEVEMENT_REWARDS[achId]) {
              await insertLock(
                'migrated_achievement_lock',
                achId,
                `ach:${identity.id}:${gameId}:${achId}`
              );
            }
          }
          for (const tId of guest.stats.terminalsDiscovered) {
            await insertLock(
              'migrated_terminal_lock',
              tId,
              `term:${identity.id}:${gameId}:${tId}`
            );
          }
          for (let t = 2; t <= gTier; t++) {
            await insertLock(
              'migrated_tier_lock',
              `tier_${t}`,
              `inf:${identity.id}:${gameId}:tier_${t}`
            );
          }
          for (const [lvlId, gRec] of Object.entries(guest.levelProgress)) {
            if (!gRec.completed) continue;
            await insertLock(
              'migrated_clear_lock',
              lvlId,
              `fc:${identity.id}:${gameId}:${lvlId}`
            );
            for (let s = 1; s <= Math.min(3, gRec.stars); s++) {
              await insertLock(
                'migrated_star_lock',
                lvlId,
                `star:${identity.id}:${gameId}:${lvlId}:${s}`
              );
            }
          }

          // 7. Merge monotonically & import authentic guest leaderboard runs idempotently
          const finalSave = mergeAfterimageSaves(cloud, guest, {
            authoritativeWalletBalance: nextBalance,
            authoritativeOwnedCosmetics: Array.from(ownedSet),
          });
          const nextRev = current.revision + 1;

          await client.query(
            `UPDATE gw_game_saves
             SET save_data = $1::jsonb, revision = $2, updated_at = NOW()
             WHERE user_id = $3 AND game_id = $4`,
            [JSON.stringify(finalSave), nextRev, identity.id, gameId]
          );

          await client.query(
            `INSERT INTO gw_guest_migrations
               (id, user_id, game_id, migration_key, coins_granted, chambers_merged, achievements_merged, cosmetics_merged)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              makeId('mig'),
              identity.id,
              gameId,
              migrationKey,
              coinsGranted,
              chambersMerged,
              achievementsMerged,
              cosmeticsMerged,
            ]
          );

          for (const entry of guest.leaderboard.slice(0, 30)) {
            const entryId = `glb_${(await sha256Hex(`${identity.id}:${entry.id}`)).slice(0, 24)}`;
            await client.query(
              `INSERT INTO gw_leaderboard_entries
                 (id, game_id, user_id, level_id, level_name, mode,
                  timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
               ON CONFLICT (id) DO NOTHING`,
              [
                entryId,
                gameId,
                identity.id,
                entry.levelId,
                entry.levelName,
                entry.mode,
                entry.timelinesUsed,
                entry.timeSeconds,
                entry.stars,
                entry.noConflicts,
                entry.score ?? null,
                entry.dateKey ?? null,
                entry.recordedAt,
              ]
            );
          }

          return {
            alreadyMigrated: false,
            coinsGranted,
            chambersMerged,
            achievementsMerged,
            cosmeticsMerged,
            walletBalance: nextBalance,
            save: finalSave,
            revision: nextRev,
          };
        });

        return json(200, data);
      }

      // ── Submit Genuine Online Leaderboard Score ─────────────────────────────
      if (method === 'POST' && pathname === '/api/leaderboards/submit') {
        const gameId = normalizeGameId(body.gameId);
        if (!gameId) return json(400, { error: 'Invalid gameId.' });
        const rawId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : makeId('run');
        const levelId = typeof body.levelId === 'string' ? body.levelId.trim().slice(0, 80) : '';
        const levelName =
          typeof body.levelName === 'string' ? body.levelName.trim().slice(0, 120) : levelId;
        const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
        const timelinesUsed = Math.floor(Number(body.timelinesUsed));
        const timeSeconds = Math.round(Number(body.timeSeconds) * 100) / 100;
        const stars = Math.floor(Number(body.stars));

        if (!levelId || !VALID_GAME_MODES.has(mode)) {
          return json(400, { error: 'Invalid levelId or game mode.' });
        }
        if (!Number.isFinite(timelinesUsed) || timelinesUsed < 1 || timelinesUsed > 200) {
          return json(400, { error: 'Invalid timelinesUsed.' });
        }
        if (!Number.isFinite(timeSeconds) || timeSeconds <= 0.05 || timeSeconds > 3600) {
          return json(400, { error: 'Invalid timeSeconds.' });
        }
        if (!Number.isFinite(stars) || stars < 1 || stars > 3) {
          return json(400, { error: 'Invalid stars (must be 1–3).' });
        }

        const score =
          body.score !== undefined && body.score !== null && Number.isFinite(Number(body.score))
            ? Math.max(0, Math.floor(Number(body.score)))
            : null;
        const dateKey =
          typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
            ? body.dateKey
            : null;
        const recordedAt =
          Number.isFinite(Number(body.recordedAt)) && Number(body.recordedAt) > 0
            ? Math.floor(Number(body.recordedAt))
            : Date.now();

        const entryId = `glb_${(await sha256Hex(`${identity.id}:${rawId}`)).slice(0, 24)}`;

        await withTransaction(pool, async (client) => {
          await ensureGameAndProfile(client, identity, gameId, false);
          await client.query(
            `INSERT INTO gw_leaderboard_entries
               (id, game_id, user_id, level_id, level_name, mode,
                timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
             ON CONFLICT (id) DO NOTHING`,
            [
              entryId,
              gameId,
              identity.id,
              levelId,
              levelName,
              mode,
              timelinesUsed,
              timeSeconds,
              stars,
              Boolean(body.noConflicts),
              score,
              dateKey,
              recordedAt,
            ]
          );
        });

        return json(200, { ok: true, id: entryId });
      }

      return json(404, { error: 'API endpoint not found.' });
    } catch (err) {
      if (isMissingSchemaError(err)) {
        return json(503, {
          error:
            'Database migrations have not been applied yet. Deploy via Netlify (or run `netlify database migrations apply` locally).',
          code: 'MIGRATION_PENDING',
        });
      }
      return json(500, {
        error: 'Cloud service temporarily unavailable. Your local progress is safely preserved.',
        code: 'INTERNAL_ERROR',
      });
    }
  };
}
