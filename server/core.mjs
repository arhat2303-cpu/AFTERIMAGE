import crypto from 'node:crypto';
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
} from './catalog.mjs';
import { runInTransaction } from './db.mjs';

const SESSION_COOKIE_NAME = 'gw_session';

/**
 * Campaign chamber ids (mirrors netlify/database/migrations/.../gw_chamber_catalog and
 * src/data/campaignRegistry.ts). Used to reject Temporal Assistance purchases for
 * non-campaign levels (sandbox, daily, custom, infinite factory, replays).
 */
const CAMPAIGN_LEVEL_IDS = new Set([
  'lvl_01_first_echo',
  'lvl_02_double_take',
  'lvl_03_perfect_timing',
  'lvl_04_the_courier',
  'lvl_05_sky_bridge',
  'lvl_06_assembly_line',
  'lvl_07_synchronization',
  'lvl_08_power_grid',
  'lvl_09_city_within',
  'lvl_10_final_loop',
  'lvl_11_parity_shift',
  'lvl_12_vertical_echo',
  'lvl_13_resonance_lock',
  'lvl_14_inverted_vault',
  'lvl_15_prism_crossing',
  'lvl_16_twin_refiners',
  'lvl_17_split_relay',
  'lvl_18_skyline_expansion',
  'lvl_19_harmonic_cascade',
  'lvl_20_second_sixty_one',
  'lvl_21_gravity_shift',
  'lvl_22_suspended_reality',
  'lvl_23_inverted_protocol',
  'lvl_24_gravity_convergence',
  'lvl_25_energy_transfer',
  'lvl_26_reactor_sequence',
  'lvl_27_temporal_assembly',
  'lvl_28_critical_synchronization',
  'lvl_29_mirror_circuit',
  'lvl_30_phase_walker',
  'lvl_31_parallel_pathways',
  'lvl_32_quantum_entanglement',
  'lvl_33_lost_memory',
  'lvl_34_reconstruction',
  'lvl_35_the_forgotten_sequence',
  'lvl_36_archive_restoration',
  'lvl_37_temporal_lock',
  'lvl_38_echo_network',
  'lvl_39_reality_collapse',
  'lvl_40_the_nexus_beyond',
]);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_BODY_BYTES = 512 * 1024; // 512 KB

const AVATAR_PALETTE = ['#22D3EE', '#67E8F9', '#8B5CF6', '#F472B6', '#34D399', '#FBBF24'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GAME_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, nStr, rStr, pStr, salt, expectedHex] = parts;
  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
  const derived = crypto.scryptSync(password, salt, 64, { N, r, p });
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

function formatSessionCookie(token, maxAgeSeconds, secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
  ];
  // A null Max-Age produces a browser-session cookie ("Remember me" unchecked):
  // the session ends when the browser closes instead of after 30 days.
  if (maxAgeSeconds !== null && maxAgeSeconds !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  }
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/** Cookie lifetime for a fresh login/register: 30 days, or a session cookie when the
 *  player explicitly opted out of "Remember me on this device". */
function sessionCookieMaxAge(body) {
  return body?.rememberMe === false ? null : SESSION_TTL_MS / 1000;
}

function sanitizeDisplayName(input, fallbackEmail) {
  const cleaned = String(input ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length >= 2) return cleaned.slice(0, 32);
  if (fallbackEmail) {
    const prefix = fallbackEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24);
    if (prefix.length >= 2) return prefix;
  }
  return 'GlitchWorks Player';
}

function validateAvatarUrl(url) {
  if (url === null || url === undefined || url === '') return null;
  if (typeof url !== 'string' || url.length > 512) return undefined;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function normalizeGameId(raw) {
  const id = String(raw || DEFAULT_GAME_ID).trim().toLowerCase();
  if (!GAME_ID_REGEX.test(id)) return null;
  return id;
}

function toPublicUser(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || null,
    avatarColor: row.avatar_color || '#22D3EE',
    hasPassword: Boolean(row.password_hash),
    googleLinked: Boolean(row.google_sub),
    walletBalance: Number(row.wallet_balance) || 0,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function jsonResponse(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function redirectResponse(location, extraHeaders = {}) {
  return {
    status: 302,
    headers: {
      Location: location,
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: '',
  };
}

function createRateLimiter(maxHits, windowMs) {
  const buckets = new Map();
  return function check(key) {
    if (maxHits <= 0) return true;
    const now = Date.now();
    let entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    if (buckets.size > 4000) {
      for (const [k, v] of buckets) {
        if (now > v.resetAt) buckets.delete(k);
      }
    }
    return entry.count <= maxHits;
  };
}

function ensureGameExists(db, gameId) {
  db.prepare('INSERT OR IGNORE INTO gw_games (id, name, created_at) VALUES (?, ?, ?)').run(
    gameId,
    gameId.toUpperCase(),
    Date.now()
  );
}

function loadOrCreateSaveRow(db, userId, gameId, walletBalance) {
  ensureGameExists(db, gameId);
  const existing = db
    .prepare('SELECT revision, save_json, updated_at FROM gw_game_saves WHERE user_id = ? AND game_id = ?')
    .get(userId, gameId);
  if (existing) {
    let parsed = null;
    try {
      parsed = JSON.parse(existing.save_json);
    } catch {
      parsed = null;
    }
    const save =
      gameId === DEFAULT_GAME_ID
        ? sanitizeRawSave(parsed, walletBalance)
        : { ...(parsed && typeof parsed === 'object' ? parsed : {}), glitchCoins: walletBalance };
    return {
      revision: Number(existing.revision) || 1,
      save,
      updatedAt: Number(existing.updated_at) || Date.now(),
    };
  }
  const now = Date.now();
  const empty =
    gameId === DEFAULT_GAME_ID
      ? createEmptyAfterimageSave(walletBalance)
      : { schemaVersion: 1, glitchCoins: walletBalance, updatedAt: now };
  db.prepare(
    'INSERT INTO gw_game_saves (user_id, game_id, revision, save_json, updated_at) VALUES (?, ?, 1, ?, ?)'
  ).run(userId, gameId, JSON.stringify(empty), now);
  return { revision: 1, save: empty, updatedAt: now };
}

/**
 * Computes the maximum GlitchCoins genuinely eligible for transfer from a local guest save
 * compared against the account's existing cloud save, preventing fabricated balances and
 * repeated currency imports.
 */
function computeEligibleMigrationCoins(cloudSave, guestSave) {
  let maxCoins = 0;

  // 1. Newly completed chambers, extra stars, no-conflict bonuses, and bounded repeat clears
  for (const [levelId, gRec] of Object.entries(guestSave.levelProgress)) {
    const cRec = cloudSave.levelProgress[levelId];
    if (gRec.completed && !cRec?.completed) {
      maxCoins += REWARD_CONSTANTS.FIRST_CLEAR_COINS;
      maxCoins += Math.min(3, gRec.stars) * REWARD_CONSTANTS.EXTRA_STAR_COINS;
      if (gRec.noConflictClear) maxCoins += REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS;
      const repeats = Math.min(
        REWARD_CONSTANTS.MAX_REPEAT_CLEARS_MIGRATION_PER_LEVEL,
        Math.max(0, (gRec.completions || 1) - 1)
      );
      maxCoins += repeats * (REWARD_CONSTANTS.REPEAT_CLEAR_COINS + REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS);
    } else if (gRec.completed && cRec?.completed) {
      const extraStars = Math.max(0, gRec.stars - cRec.stars);
      maxCoins += extraStars * REWARD_CONSTANTS.EXTRA_STAR_COINS;
      if (gRec.noConflictClear && !cRec.noConflictClear) {
        maxCoins += REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS;
      }
    }
  }

  // 2. Newly unlocked valid achievements
  for (const achId of Object.keys(guestSave.unlockedAchievements)) {
    if (!cloudSave.unlockedAchievements[achId] && ACHIEVEMENT_REWARDS[achId]) {
      maxCoins += ACHIEVEMENT_REWARDS[achId].coins;
    }
  }

  // 3. Newly discovered terminals
  const existingTerminals = new Set(cloudSave.stats.terminalsDiscovered);
  for (const tId of guestSave.stats.terminalsDiscovered) {
    if (!existingTerminals.has(tId)) maxCoins += REWARD_CONSTANTS.TERMINAL_COINS;
  }

  // 4. Higher Infinite Factory tiers
  const tierDiff = Math.max(
    0,
    Math.min(REWARD_CONSTANTS.MAX_INFINITE_TIER, guestSave.stats.bestInfiniteTier) -
      cloudSave.stats.bestInfiniteTier
  );
  maxCoins += tierDiff * REWARD_CONSTANTS.INFINITE_TIER_COINS;

  // 5. Subtract already-purchased non-starter guest cosmetics so spent coins are never doubled
  const cloudOwned = new Set(cloudSave.ownedCosmetics);
  let spentOnNewCosmetics = 0;
  for (const itemId of guestSave.ownedCosmetics) {
    if (!cloudOwned.has(itemId) && COSMETIC_PRICES[itemId] > 0) {
      spentOnNewCosmetics += COSMETIC_PRICES[itemId];
    }
  }

  const netMax = Math.max(0, maxCoins - spentOnNewCosmetics);
  const declared = Math.max(0, Math.floor(Number(guestSave.glitchCoins) || 0));
  return Math.min(declared, netMax);
}

/**
 * Creates a GlitchWorks Account & Cloud Sync request handler bound to a SQLite DatabaseSync instance.
 */
export function createGlitchWorksApi(db, options = {}) {
  const env = options.env || process.env;
  const authRateLimit = createRateLimiter(options.authRateLimitMax ?? 45, 15 * 60 * 1000);
  const googleClientId = (env.GOOGLE_CLIENT_ID || '').trim();
  const googleClientSecret = (env.GOOGLE_CLIENT_SECRET || '').trim();
  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const mailFrom = (env.MAIL_FROM || 'GlitchWorks Accounts <no-reply@glitchworks.app>').trim();

  const googleEnabled = Boolean(googleClientId && googleClientSecret);
  const emailRecoveryConfigured = Boolean(resendApiKey);

  function getAuthUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token || token.length < 16) return null;
    const tokenHash = sha256Hex(token);
    const now = Date.now();
    const row = db
      .prepare(
        `SELECT u.*, s.expires_at AS session_expires
         FROM gw_sessions s
         JOIN gw_users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`
      )
      .get(tokenHash, now);
    if (!row) return null;
    return { user: row, tokenHash };
  }

  function createSession(userId, userAgent) {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;
    // Periodically purge expired sessions for this user
    db.prepare('DELETE FROM gw_sessions WHERE user_id = ? AND expires_at <= ?').run(userId, now);
    db.prepare(
      'INSERT INTO gw_sessions (token_hash, user_id, expires_at, user_agent, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(tokenHash, userId, expiresAt, String(userAgent || '').slice(0, 240), now);
    return rawToken;
  }

  function isSecureReq(req) {
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    return proto === 'https' || Boolean(req.secure);
  }

  function getRequestOrigin(req) {
    const proto = isSecureReq(req) ? 'https' : 'http';
    const host =
      String(req.headers['x-forwarded-host'] || '').split(',')[0].trim() ||
      String(req.headers.host || '127.0.0.1:8787').trim();
    return `${proto}://${host}`;
  }

  function checkCsrfOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const host = String(req.headers.host || '').toLowerCase();
      const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
      return originHost === host || (Boolean(fwdHost) && originHost === fwdHost);
    } catch {
      return false;
    }
  }

  async function sendResetEmail(toEmail, resetUrl) {
    if (!resendApiKey) return false;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [toEmail],
        subject: 'Reset your GlitchWorks Account password',
        html: `<p>A password reset was requested for your GlitchWorks Account.</p>
               <p><a href="${resetUrl}">Reset Password</a> (valid for 30 minutes).</p>
               <p>If you did not request this, you can safely ignore this message.</p>`,
      }),
    });
    return res.ok;
  }

  async function handle(req) {
    const method = (req.method || 'GET').toUpperCase();
    const url = new URL(req.url || '/', 'http://local');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const ip = String(req.headers['x-forwarded-for'] || req.ip || 'local').split(',')[0].trim();

    if (method === 'OPTIONS') {
      return { status: 204, headers: { 'Cache-Control': 'no-store' }, body: '' };
    }

    if (method !== 'GET' && method !== 'HEAD' && !checkCsrfOrigin(req)) {
      return jsonResponse(403, { error: 'Origin mismatch.' });
    }

    let body = {};
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const rawBody = req.rawBody ?? '';
      if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
        return jsonResponse(413, { error: 'Request payload too large.' });
      }
      if (rawBody.trim().length > 0) {
        try {
          const parsed = JSON.parse(rawBody);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return jsonResponse(400, { error: 'Expected JSON object body.' });
          }
          body = parsed;
        } catch {
          return jsonResponse(400, { error: 'Invalid JSON payload.' });
        }
      }
    }

    // ── Health & Auth Configuration ─────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/health') {
      return jsonResponse(200, {
        ok: true,
        service: 'glitchworks-accounts',
        timestamp: Date.now(),
      });
    }

    if (method === 'GET' && pathname === '/api/auth/config') {
      return jsonResponse(200, {
        provider: 'api',
        available: true,
        emailAuthEnabled: true,
        googleOAuthEnabled: googleEnabled,
        passwordResetEmailEnabled: emailRecoveryConfigured,
        gameId: DEFAULT_GAME_ID,
      });
    }

    // ── Session Check ───────────────────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/auth/session') {
      const auth = getAuthUser(req);
      if (!auth) {
        return jsonResponse(200, { authenticated: false, user: null, save: null, revision: 0 });
      }
      const gameId = normalizeGameId(url.searchParams.get('gameId'));
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const loaded = loadOrCreateSaveRow(db, auth.user.id, gameId, auth.user.wallet_balance);
      return jsonResponse(200, {
        authenticated: true,
        user: toPublicUser(auth.user),
        save: loaded.save,
        revision: loaded.revision,
        updatedAt: loaded.updatedAt,
      });
    }

    // ── Register (Email + Password) ─────────────────────────────────────────
    if (method === 'POST' && pathname === '/api/auth/register') {
      if (!authRateLimit(`reg:${ip}`)) {
        return jsonResponse(429, { error: 'Too many requests. Please wait a few minutes and try again.' });
      }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!EMAIL_REGEX.test(email) || email.length > 254) {
        return jsonResponse(400, { error: 'Please enter a valid email address.' });
      }
      if (password.length < 8 || password.length > 128) {
        return jsonResponse(400, { error: 'Password must be between 8 and 128 characters.' });
      }

      const displayName = sanitizeDisplayName(body.displayName, email);
      const avatarColor = AVATAR_PALETTE[crypto.randomInt(0, AVATAR_PALETTE.length)];
      const existing = db.prepare('SELECT id FROM gw_users WHERE email = ?').get(email);
      if (existing) {
        return jsonResponse(409, { error: 'An account with that email already exists. Try signing in instead.' });
      }

      const userId = makeId('gwu');
      const now = Date.now();
      const pwHash = hashPassword(password);

      const { userRow, saveState } = runInTransaction(db, () => {
        db.prepare(
          `INSERT INTO gw_users (id, email, password_hash, display_name, avatar_color, wallet_balance, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(userId, email, pwHash, displayName, avatarColor, now, now);
        const created = db.prepare('SELECT * FROM gw_users WHERE id = ?').get(userId);
        const state = loadOrCreateSaveRow(db, userId, DEFAULT_GAME_ID, 0);
        return { userRow: created, saveState: state };
      });

      const rawToken = createSession(userId, req.headers['user-agent']);
      return jsonResponse(
        201,
        {
          authenticated: true,
          user: toPublicUser(userRow),
          save: saveState.save,
          revision: saveState.revision,
          updatedAt: saveState.updatedAt,
        },
        { 'Set-Cookie': formatSessionCookie(rawToken, sessionCookieMaxAge(body), isSecureReq(req)) }
      );
    }

    // ── Login (Email + Password) ────────────────────────────────────────────
    if (method === 'POST' && pathname === '/api/auth/login') {
      if (!authRateLimit(`login:${ip}`)) {
        return jsonResponse(429, { error: 'Too many sign-in attempts. Please wait and try again.' });
      }
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!EMAIL_REGEX.test(email) || password.length === 0) {
        return jsonResponse(400, { error: 'Please enter both your email and password.' });
      }

      const userRow = db.prepare('SELECT * FROM gw_users WHERE email = ?').get(email);
      if (!userRow || !userRow.password_hash || !verifyPassword(password, userRow.password_hash)) {
        return jsonResponse(401, { error: 'Invalid email or password.' });
      }

      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const saveState = loadOrCreateSaveRow(db, userRow.id, gameId, userRow.wallet_balance);
      const rawToken = createSession(userRow.id, req.headers['user-agent']);

      return jsonResponse(
        200,
        {
          authenticated: true,
          user: toPublicUser(userRow),
          save: saveState.save,
          revision: saveState.revision,
          updatedAt: saveState.updatedAt,
        },
        { 'Set-Cookie': formatSessionCookie(rawToken, sessionCookieMaxAge(body), isSecureReq(req)) }
      );
    }

    // ── Logout ──────────────────────────────────────────────────────────────
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = getAuthUser(req);
      if (auth) {
        db.prepare('DELETE FROM gw_sessions WHERE token_hash = ?').run(auth.tokenHash);
      }
      return jsonResponse(
        200,
        { ok: true },
        { 'Set-Cookie': formatSessionCookie('', 0, isSecureReq(req)) }
      );
    }

    // ── Forgot Password ─────────────────────────────────────────────────────
    if (method === 'POST' && pathname === '/api/auth/forgot-password') {
      if (!authRateLimit(`forgot:${ip}`)) {
        return jsonResponse(429, { error: 'Too many password reset requests. Please try again later.' });
      }
      const email = String(body.email || '').trim().toLowerCase();
      if (!EMAIL_REGEX.test(email)) {
        return jsonResponse(400, { error: 'Please enter a valid email address.' });
      }

      if (!emailRecoveryConfigured) {
        return jsonResponse(503, {
          emailSent: false,
          emailDeliveryConfigured: false,
          error:
            'Automated password reset emails are not configured on this local server yet. Deploy with Netlify Identity or configure RESEND_API_KEY to enable recovery emails. Signed-in players can change their password in Account Settings.',
        });
      }

      const userRow = db.prepare('SELECT id, email FROM gw_users WHERE email = ?').get(email);
      if (userRow) {
        const rawResetToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = sha256Hex(rawResetToken);
        const now = Date.now();
        db.prepare('DELETE FROM gw_password_resets WHERE user_id = ?').run(userRow.id);
        db.prepare(
          'INSERT INTO gw_password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
        ).run(tokenHash, userRow.id, now + RESET_TTL_MS, now);
        const resetUrl = `${getRequestOrigin(req)}/?gw_reset=${encodeURIComponent(rawResetToken)}`;
        await sendResetEmail(userRow.email, resetUrl).catch(() => false);
      }
      // Generic response prevents email enumeration
      return jsonResponse(200, {
        emailSent: true,
        emailDeliveryConfigured: true,
        message: 'If an account matches that email, a password reset link has been sent.',
      });
    }

    // ── Reset Password (using single-use token) ─────────────────────────────
    if (method === 'POST' && pathname === '/api/auth/reset-password') {
      if (!authRateLimit(`reset:${ip}`)) {
        return jsonResponse(429, { error: 'Too many attempts. Please wait and try again.' });
      }
      const token = String(body.token || '').trim();
      const newPassword = String(body.newPassword || '');
      if (token.length < 16) {
        return jsonResponse(400, { error: 'Invalid or expired reset token.' });
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse(400, { error: 'New password must be between 8 and 128 characters.' });
      }

      const tokenHash = sha256Hex(token);
      const now = Date.now();
      const resetRow = db
        .prepare(
          'SELECT * FROM gw_password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'
        )
        .get(tokenHash, now);
      if (!resetRow) {
        return jsonResponse(400, { error: 'Invalid or expired reset link. Please request a new one.' });
      }

      const newHash = hashPassword(newPassword);
      runInTransaction(db, () => {
        db.prepare('UPDATE gw_users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
          newHash,
          now,
          resetRow.user_id
        );
        db.prepare('UPDATE gw_password_resets SET used_at = ? WHERE token_hash = ?').run(now, tokenHash);
        // Revoke existing sessions after password reset
        db.prepare('DELETE FROM gw_sessions WHERE user_id = ?').run(resetRow.user_id);
      });

      return jsonResponse(200, { ok: true, message: 'Password updated. You may now sign in.' });
    }

    // ── Google OAuth 2.0 + PKCE Start ───────────────────────────────────────
    if (method === 'GET' && pathname === '/api/auth/google') {
      if (!googleEnabled) {
        return jsonResponse(503, {
          error: 'Google OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.',
        });
      }
      const state = crypto.randomBytes(24).toString('base64url');
      const codeVerifier = crypto.randomBytes(32).toString('base64url');
      const codeChallenge = crypto
        .createHash('sha256')
        .update(codeVerifier)
        .digest('base64url');
      const origin = getRequestOrigin(req);
      const now = Date.now();
      db.prepare('DELETE FROM gw_oauth_states WHERE expires_at <= ?').run(now);
      db.prepare(
        'INSERT INTO gw_oauth_states (state, code_verifier, redirect_origin, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(state, codeVerifier, origin, now + OAUTH_STATE_TTL_MS, now);

      const callbackUrl = `${origin}/api/auth/google/callback`;
      const googleUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleUrl.searchParams.set('client_id', googleClientId);
      googleUrl.searchParams.set('redirect_uri', callbackUrl);
      googleUrl.searchParams.set('response_type', 'code');
      googleUrl.searchParams.set('scope', 'openid email profile');
      googleUrl.searchParams.set('state', state);
      googleUrl.searchParams.set('code_challenge', codeChallenge);
      googleUrl.searchParams.set('code_challenge_method', 'S256');
      googleUrl.searchParams.set('prompt', 'select_account');
      return redirectResponse(googleUrl.toString());
    }

    // ── Google OAuth 2.0 Callback ───────────────────────────────────────────
    if (method === 'GET' && pathname === '/api/auth/google/callback') {
      if (!googleEnabled) {
        return redirectResponse('/?gw_auth_error=google_not_configured');
      }
      const state = url.searchParams.get('state') || '';
      const code = url.searchParams.get('code') || '';
      const errParam = url.searchParams.get('error');
      if (errParam || !state || !code) {
        return redirectResponse('/?gw_auth_error=google_cancelled');
      }

      const now = Date.now();
      const stateRow = db
        .prepare('SELECT * FROM gw_oauth_states WHERE state = ? AND expires_at > ?')
        .get(state, now);
      db.prepare('DELETE FROM gw_oauth_states WHERE state = ?').run(state);
      if (!stateRow) {
        return redirectResponse('/?gw_auth_error=invalid_oauth_state');
      }

      const callbackUrl = `${stateRow.redirect_origin}/api/auth/google/callback`;
      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: googleClientId,
            client_secret: googleClientSecret,
            redirect_uri: callbackUrl,
            grant_type: 'authorization_code',
            code_verifier: stateRow.code_verifier,
          }).toString(),
        });
        if (!tokenRes.ok) return redirectResponse('/?gw_auth_error=token_exchange_failed');
        const tokenData = await tokenRes.json();

        const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (!userInfoRes.ok) return redirectResponse('/?gw_auth_error=userinfo_failed');
        const profile = await userInfoRes.json();
        const sub = String(profile.sub || '').trim();
        const email = String(profile.email || '').trim().toLowerCase();
        if (!sub || !EMAIL_REGEX.test(email) || profile.email_verified === false) {
          return redirectResponse('/?gw_auth_error=unverified_google_email');
        }
        const avatarUrl = validateAvatarUrl(profile.picture) ?? null;
        const displayName = sanitizeDisplayName(profile.name, email);

        const userId = runInTransaction(db, () => {
          let row = db.prepare('SELECT * FROM gw_users WHERE google_sub = ?').get(sub);
          if (!row) {
            row = db.prepare('SELECT * FROM gw_users WHERE email = ?').get(email);
          }
          if (row) {
            db.prepare(
              `UPDATE gw_users
               SET google_sub = COALESCE(google_sub, ?),
                   avatar_url = COALESCE(avatar_url, ?),
                   updated_at = ?
               WHERE id = ?`
            ).run(sub, avatarUrl, now, row.id);
            return row.id;
          }
          const id = makeId('gwu');
          const color = AVATAR_PALETTE[crypto.randomInt(0, AVATAR_PALETTE.length)];
          db.prepare(
            `INSERT INTO gw_users (id, email, display_name, avatar_url, avatar_color, google_sub, wallet_balance, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
          ).run(id, email, displayName, avatarUrl, color, sub, now, now);
          loadOrCreateSaveRow(db, id, DEFAULT_GAME_ID, 0);
          return id;
        });

        const rawToken = createSession(userId, req.headers['user-agent']);
        return redirectResponse(`${stateRow.redirect_origin}/?gw_auth=success`, {
          'Set-Cookie': formatSessionCookie(rawToken, SESSION_TTL_MS / 1000, isSecureReq(req)),
        });
      } catch {
        return redirectResponse('/?gw_auth_error=oauth_network_error');
      }
    }

    // ── Public Global Leaderboards (Registered Players Only — Zero Fake Data)
    if (method === 'GET' && pathname === '/api/leaderboards/global') {
      const gameId = normalizeGameId(url.searchParams.get('gameId'));
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const levelId = (url.searchParams.get('levelId') || '').trim();
      const mode = (url.searchParams.get('mode') || '').trim();
      const scope = (url.searchParams.get('scope') || 'global').trim();
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50) || 50));

      const auth = getAuthUser(req);
      if (scope === 'personal' && !auth) {
        return jsonResponse(200, { entries: [], scope: 'personal', total: 0 });
      }

      const conditions = ['e.game_id = ?'];
      const params = [gameId];
      if (levelId && levelId !== 'all') {
        conditions.push('e.level_id = ?');
        params.push(levelId);
      }
      if (mode && mode !== 'all' && VALID_GAME_MODES.has(mode)) {
        conditions.push('e.mode = ?');
        params.push(mode);
      }
      if (scope === 'personal' && auth) {
        conditions.push('e.user_id = ?');
        params.push(auth.user.id);
      }

      // Return best run per (user, level, mode) for global view so one player doesn't flood the board
      const whereClause = conditions.join(' AND ');
      const sql =
        scope === 'personal'
          ? `SELECT e.*, u.display_name, u.avatar_url, u.avatar_color
             FROM gw_leaderboard_entries e
             JOIN gw_users u ON u.id = e.user_id
             WHERE ${whereClause}
             ORDER BY e.timelines_used ASC, e.time_seconds ASC, e.recorded_at ASC
             LIMIT ?`
          : `WITH ranked AS (
               SELECT
                 e.*,
                 u.display_name,
                 u.avatar_url,
                 u.avatar_color,
                 ROW_NUMBER() OVER (
                   PARTITION BY e.user_id, e.level_id, e.mode
                   ORDER BY e.timelines_used ASC, e.time_seconds ASC, e.recorded_at ASC
                 ) AS rn
               FROM gw_leaderboard_entries e
               JOIN gw_users u ON u.id = e.user_id
               WHERE ${whereClause}
             )
             SELECT * FROM ranked
             WHERE rn = 1
             ORDER BY timelines_used ASC, time_seconds ASC, recorded_at ASC
             LIMIT ?`;

      const rows = db.prepare(sql).all(...params, limit);
      const entries = rows.map((r, idx) => ({
        rank: idx + 1,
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
        dateKey: r.date_key || undefined,
        recordedAt: Number(r.recorded_at),
        isCurrentUser: Boolean(auth && auth.user.id === r.user_id),
      }));

      return jsonResponse(200, { entries, scope, total: entries.length });
    }

    // ── Authenticated Endpoints Below ───────────────────────────────────────
    const auth = getAuthUser(req);
    if (!auth) {
      return jsonResponse(401, { error: 'Authentication required. Please sign in to continue.' });
    }

    // Update Profile
    if (method === 'PATCH' && pathname === '/api/account/profile') {
      const updates = [];
      const params = [];

      if (body.displayName !== undefined) {
        const trimmed = String(body.displayName)
          .replace(/[\u0000-\u001F\u007F]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (trimmed.length < 2 || trimmed.length > 32) {
          return jsonResponse(400, { error: 'Display name must be 2 to 32 characters.' });
        }
        updates.push('display_name = ?');
        params.push(trimmed);
      }

      if (body.avatarColor !== undefined) {
        const c = String(body.avatarColor).trim();
        if (!HEX_COLOR_REGEX.test(c)) {
          return jsonResponse(400, { error: 'Invalid avatar color format.' });
        }
        updates.push('avatar_color = ?');
        params.push(c);
      }

      if (body.avatarUrl !== undefined) {
        const validated = validateAvatarUrl(body.avatarUrl);
        if (validated === undefined) {
          return jsonResponse(400, { error: 'Avatar URL must be a valid http(s) link.' });
        }
        updates.push('avatar_url = ?');
        params.push(validated);
      }

      if (updates.length === 0) {
        return jsonResponse(200, { user: toPublicUser(auth.user) });
      }

      const now = Date.now();
      updates.push('updated_at = ?');
      params.push(now, auth.user.id);
      db.prepare(`UPDATE gw_users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
      const refreshed = db.prepare('SELECT * FROM gw_users WHERE id = ?').get(auth.user.id);
      return jsonResponse(200, { user: toPublicUser(refreshed) });
    }

    // Change Password (while signed in)
    if (method === 'POST' && pathname === '/api/account/password') {
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 8 || newPassword.length > 128) {
        return jsonResponse(400, { error: 'New password must be between 8 and 128 characters.' });
      }
      if (auth.user.password_hash) {
        if (!verifyPassword(currentPassword, auth.user.password_hash)) {
          return jsonResponse(401, { error: 'Current password is incorrect.' });
        }
      }
      const nextHash = hashPassword(newPassword);
      db.prepare('UPDATE gw_users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        nextHash,
        Date.now(),
        auth.user.id
      );
      return jsonResponse(200, { ok: true, message: 'Password updated successfully.' });
    }

    // Universal GlitchCoin Wallet Ledger
    if (method === 'GET' && pathname === '/api/wallet/ledger') {
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 25) || 25));
      const rows = db
        .prepare(
          `SELECT id, game_id, delta, balance_after, reason, ref_id, created_at
           FROM gw_wallet_ledger
           WHERE user_id = ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(auth.user.id, limit);
      const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
      return jsonResponse(200, {
        walletBalance: Number(userRow.wallet_balance),
        transactions: rows.map((r) => ({
          id: r.id,
          gameId: r.game_id,
          delta: Number(r.delta),
          balanceAfter: Number(r.balance_after),
          reason: r.reason,
          refId: r.ref_id || null,
          createdAt: Number(r.created_at),
        })),
      });
    }

    // Server-Controlled Reward Grant (Idempotent, Never Trusts Client Coin Amount)
    if (method === 'POST' && pathname === '/api/wallet/reward') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const kind = String(body.kind || '');
      const refId = String(body.refId || '').trim();
      const rawKey = String(body.idempotencyKey || '').trim();
      if (!rawKey || rawKey.length > 160) {
        return jsonResponse(400, { error: 'Valid idempotencyKey is required.' });
      }
      if (!/^[a-zA-Z0-9_:-]{1,100}$/.test(refId)) {
        return jsonResponse(400, { error: 'Valid refId is required.' });
      }

      const result = runInTransaction(db, () => {
        ensureGameExists(db, gameId);
        const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
        const curBalance = Number(userRow.wallet_balance);

        // Build deterministic idempotency key for one-time rewards so they can never be double-claimed
        let idemKey = `u:${auth.user.id}:${gameId}:${rawKey}`;
        let delta = 0;
        let reason = kind;

        if (kind === 'achievement') {
          const def = ACHIEVEMENT_REWARDS[refId];
          if (!def) return { error: 'Unknown achievement ID.', status: 400 };
          idemKey = `ach:${auth.user.id}:${gameId}:${refId}`;
          delta = def.coins;
          reason = `achievement:${refId}`;
        } else if (kind === 'terminal') {
          idemKey = `term:${auth.user.id}:${gameId}:${refId}`;
          delta = REWARD_CONSTANTS.TERMINAL_COINS;
          reason = `terminal:${refId}`;
        } else if (kind === 'infinite_tier') {
          const tier = Math.floor(Number(body.tier));
          if (!Number.isFinite(tier) || tier < 2 || tier > REWARD_CONSTANTS.MAX_INFINITE_TIER) {
            return { error: 'Invalid infinite tier.', status: 400 };
          }
          idemKey = `inf:${auth.user.id}:${gameId}:tier_${tier}`;
          delta = REWARD_CONSTANTS.INFINITE_TIER_COINS;
          reason = `infinite_tier:${tier}`;
        } else if (kind === 'level_clear') {
          const stars = Math.min(3, Math.max(1, Math.floor(Number(body.stars) || 1)));
          const noConflicts = Boolean(body.noConflicts);
          const saveRow = loadOrCreateSaveRow(db, auth.user.id, gameId, curBalance);
          const prevRec = saveRow.save.levelProgress?.[refId];
          const firstClear = !prevRec?.completed;
          const extraStars = Math.max(0, stars - (prevRec?.stars ?? 0));
          delta =
            (firstClear ? REWARD_CONSTANTS.FIRST_CLEAR_COINS : REWARD_CONSTANTS.REPEAT_CLEAR_COINS) +
            extraStars * REWARD_CONSTANTS.EXTRA_STAR_COINS +
            (noConflicts ? REWARD_CONSTANTS.NO_CONFLICT_BONUS_COINS : 0);
          reason = firstClear ? `first_clear:${refId}` : `level_clear:${refId}`;
        } else {
          return { error: 'Unsupported reward kind.', status: 400 };
        }

        const existingLedger = db
          .prepare('SELECT id, delta, balance_after FROM gw_wallet_ledger WHERE idempotency_key = ?')
          .get(idemKey);
        if (existingLedger) {
          return {
            status: 200,
            duplicate: true,
            granted: 0,
            walletBalance: curBalance,
            transactionId: existingLedger.id,
          };
        }

        const nextBalance = curBalance + delta;
        const now = Date.now();
        const txId = makeId('tx');
        db.prepare('UPDATE gw_users SET wallet_balance = ?, updated_at = ? WHERE id = ?').run(
          nextBalance,
          now,
          auth.user.id
        );
        db.prepare(
          `INSERT INTO gw_wallet_ledger (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(txId, auth.user.id, gameId, delta, nextBalance, reason, refId, idemKey, now);

        return {
          status: 200,
          duplicate: false,
          granted: delta,
          walletBalance: nextBalance,
          transactionId: txId,
        };
      });

      if (result.error) return jsonResponse(result.status, { error: result.error });
      return jsonResponse(200, result);
    }

    // Server-Controlled Atomic Cosmetic Purchase
    if (method === 'POST' && pathname === '/api/wallet/purchase') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const itemId = String(body.itemId || '').trim();
      const autoEquip = body.equip !== false;
      if (!Object.prototype.hasOwnProperty.call(COSMETIC_PRICES, itemId)) {
        return jsonResponse(400, { error: 'Unknown cosmetic item.' });
      }
      const price = COSMETIC_PRICES[itemId];

      const result = runInTransaction(db, () => {
        const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
        const curBalance = Number(userRow.wallet_balance);
        const state = loadOrCreateSaveRow(db, auth.user.id, gameId, curBalance);

        if (state.save.ownedCosmetics.includes(itemId)) {
          return {
            status: 200,
            ok: true,
            alreadyOwned: true,
            walletBalance: curBalance,
            save: state.save,
            revision: state.revision,
          };
        }

        if (curBalance < price) {
          return {
            status: 409,
            error: 'Insufficient GlitchCoins.',
            code: 'INSUFFICIENT_FUNDS',
            walletBalance: curBalance,
            price,
          };
        }

        const nextBalance = curBalance - price;
        const now = Date.now();
        const idemKey = `buy:${auth.user.id}:${gameId}:${itemId}`;

        if (price > 0) {
          const txId = makeId('tx');
          db.prepare('UPDATE gw_users SET wallet_balance = ?, updated_at = ? WHERE id = ?').run(
            nextBalance,
            now,
            auth.user.id
          );
          db.prepare(
            `INSERT INTO gw_wallet_ledger (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(txId, auth.user.id, gameId, -price, nextBalance, `purchase:${itemId}`, itemId, idemKey, now);
        }

        const nextOwned = Array.from(new Set([...state.save.ownedCosmetics, itemId]));
        const nextEquipped = { ...state.save.equipped };
        if (autoEquip) {
          const slot = getCosmeticSlot(itemId);
          if (slot) nextEquipped[slot] = itemId;
        }
        const nextSave = {
          ...state.save,
          glitchCoins: nextBalance,
          ownedCosmetics: nextOwned,
          equipped: nextEquipped,
          updatedAt: now,
        };
        const nextRevision = state.revision + 1;
        db.prepare(
          'UPDATE gw_game_saves SET revision = ?, save_json = ?, updated_at = ? WHERE user_id = ? AND game_id = ?'
        ).run(nextRevision, JSON.stringify(nextSave), now, auth.user.id, gameId);

        return {
          status: 200,
          ok: true,
          alreadyOwned: false,
          pricePaid: price,
          walletBalance: nextBalance,
          save: nextSave,
          revision: nextRevision,
        };
      });

      if (result.error) return jsonResponse(result.status, result);
      return jsonResponse(200, result);
    }

    // ── Atomic Server-Authoritative Temporal Assistance Purchase ────────────
    // Identity is already verified above; chamber ids are validated against the campaign
    // registry, eligibility (5 genuine attempts) is read from the server save, and the charge
    // is written once inside a transaction under a unique idempotency key.
    if (method === 'POST' && pathname === '/api/assistance/purchase') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const levelId = String(body.levelId || '').trim();
      const product = body.product;
      if (!levelId || levelId.length > 80) return jsonResponse(400, { error: 'levelId is required.' });
      if (!isAssistanceProductId(product)) {
        return jsonResponse(400, { error: 'Unknown assistance product.' });
      }
      if (!CAMPAIGN_LEVEL_IDS.has(levelId)) {
        return jsonResponse(400, { error: 'Unknown campaign chamber.' });
      }

      const result = runInTransaction(db, () => {
        const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
        const curBalance = Number(userRow.wallet_balance) || 0;
        const state = loadOrCreateSaveRow(db, auth.user.id, gameId, curBalance);
        const save = state.save;
        const progress = save.levelProgress?.[levelId];
        const assist = save.chamberAssistance?.[levelId] ?? {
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
            ok: false,
            alreadyOwned: true,
            code: 'ALREADY_COMPLETED',
            walletBalance: curBalance,
            save,
            revision: state.revision,
          };
        }
        const ownedNow =
          (product === 'hint' && assist.hintOwned) ||
          (product === 'guide' && assist.guideOwned) ||
          (product === 'bypass' && progress?.bypassed);
        if (ownedNow) {
          return {
            status: 200,
            ok: true,
            alreadyOwned: true,
            code: 'ALREADY_OWNED',
            walletBalance: curBalance,
            save,
            revision: state.revision,
          };
        }

        const attempts = Math.min(100_000, Number(progress?.attempts) || 0);
        const unlocked =
          Boolean(progress?.assistanceUnlocked) || attempts >= ASSISTANCE_UNLOCK_ATTEMPTS;
        if (!unlocked) {
          return {
            status: 403,
            error: `Temporal Assistance unlocks after ${ASSISTANCE_UNLOCK_ATTEMPTS} genuine unsuccessful attempts.`,
            code: 'NOT_ELIGIBLE',
            attempts,
            requiredAttempts: ASSISTANCE_UNLOCK_ATTEMPTS,
          };
        }

        const price = getServerAssistancePrice(product, assist.hintOwned);
        if (curBalance < price) {
          return {
            status: 409,
            error: 'Insufficient GlitchCoins.',
            code: 'INSUFFICIENT_FUNDS',
            walletBalance: curBalance,
            price,
          };
        }

        const now = Date.now();
        const nextBalance = curBalance - price;
        const idemKey = `ai_${product}:${auth.user.id}:${gameId}:${levelId}`;

        if (price > 0) {
          db.prepare('UPDATE gw_users SET wallet_balance = ?, updated_at = ? WHERE id = ?').run(
            nextBalance,
            now,
            auth.user.id
          );
          const inserted = db
            .prepare(
              `INSERT OR IGNORE INTO gw_wallet_ledger
                 (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              makeId('tx'),
              auth.user.id,
              gameId,
              -price,
              nextBalance,
              `assistance:${product}`,
              levelId,
              idemKey,
              now
            );
          if (Number(inserted.changes) === 0) {
            // Duplicate request for an already-recorded transaction: never double-charge.
            db.prepare('UPDATE gw_users SET wallet_balance = ?, updated_at = ? WHERE id = ?').run(
              curBalance,
              now,
              auth.user.id
            );
            return {
              status: 200,
              ok: true,
              alreadyOwned: true,
              code: 'DUPLICATE_PURCHASE',
              walletBalance: curBalance,
              save,
              revision: state.revision,
            };
          }
        }

        const nextAssist = { ...assist };
        const nextStats = { ...(save.assistanceStats ?? {}) };
        const nextProgress = { ...(save.levelProgress ?? {}) };
        if (product === 'hint') {
          nextAssist.hintOwned = true;
          nextAssist.hintPaid = ASSISTANCE_PRICES.hint;
          nextStats.hintsPurchased = (nextStats.hintsPurchased ?? 0) + 1;
        } else if (product === 'guide') {
          nextAssist.guideOwned = true;
          nextAssist.guidePaid = ASSISTANCE_PRICES.guide;
          nextStats.guidesPurchased = (nextStats.guidesPurchased ?? 0) + 1;
        } else {
          nextStats.bypassesPurchased = (nextStats.bypassesPurchased ?? 0) + 1;
          nextProgress[levelId] = {
            ...(progress ?? {
              levelId,
              completed: false,
              stars: 0,
              bestTimelines: 0,
              bestTimeSeconds: 0,
              completions: 0,
              noConflictClear: false,
              terminalsRead: [],
              lastCompletedAt: 0,
            }),
            completed: Boolean(progress?.completed),
            stars: progress?.completed ? progress.stars : 0,
            bypassed: true,
            bypassedAt: now,
            assistanceUnlocked: true,
          };
        }
        nextAssist.updatedAt = now;

        const nextSave = {
          ...save,
          glitchCoins: nextBalance,
          levelProgress: nextProgress,
          chamberAssistance: { ...(save.chamberAssistance ?? {}), [levelId]: nextAssist },
          assistanceStats: nextStats,
          updatedAt: now,
        };
        const nextRevision = state.revision + 1;
        db.prepare(
          'UPDATE gw_game_saves SET revision = ?, save_json = ?, updated_at = ? WHERE user_id = ? AND game_id = ?'
        ).run(nextRevision, JSON.stringify(nextSave), now, auth.user.id, gameId);

        return {
          status: 200,
          ok: true,
          alreadyOwned: false,
          product,
          levelId,
          pricePaid: price,
          walletBalance: nextBalance,
          save: nextSave,
          revision: nextRevision,
        };
      });

      if (result.error) return jsonResponse(result.status, result);
      return jsonResponse(200, result);
    }

    // Load Cloud Save (supports any future GlitchWorks gameId)
    if (method === 'GET' && pathname === '/api/sync/save') {
      const gameId = normalizeGameId(url.searchParams.get('gameId'));
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
      const state = loadOrCreateSaveRow(db, auth.user.id, gameId, Number(userRow.wallet_balance));
      return jsonResponse(200, {
        gameId,
        save: state.save,
        revision: state.revision,
        walletBalance: Number(userRow.wallet_balance),
        updatedAt: state.updatedAt,
      });
    }

    // Sync Cloud Save (Monotonic merge protects newer progress from stale devices)
    if (method === 'PUT' && pathname === '/api/sync/save') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      if (!body.save || typeof body.save !== 'object' || Array.isArray(body.save)) {
        return jsonResponse(400, { error: 'save object is required.' });
      }
      const baseRevision = Number(body.baseRevision || 0);

      const result = runInTransaction(db, () => {
        const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
        const walletBalance = Number(userRow.wallet_balance);
        const current = loadOrCreateSaveRow(db, auth.user.id, gameId, walletBalance);
        const staleDevice = baseRevision > 0 && baseRevision < current.revision;

        const now = Date.now();
        const nextSave =
          gameId === DEFAULT_GAME_ID
            ? mergeAfterimageSaves(current.save, body.save, walletBalance)
            : {
                ...current.save,
                ...body.save,
                glitchCoins: walletBalance,
                updatedAt: Math.max(Number(current.save.updatedAt) || 0, Number(body.save.updatedAt) || 0, now),
              };

        const nextRevision = current.revision + 1;
        db.prepare(
          'UPDATE gw_game_saves SET revision = ?, save_json = ?, updated_at = ? WHERE user_id = ? AND game_id = ?'
        ).run(nextRevision, JSON.stringify(nextSave), now, auth.user.id, gameId);

        return {
          gameId,
          save: nextSave,
          revision: nextRevision,
          walletBalance,
          merged: staleDevice,
          updatedAt: now,
        };
      });

      return jsonResponse(200, result);
    }

    // Migrate Eligible Guest Local Progress (Atomic, Idempotent, Zero Double Rewards)
    if (method === 'POST' && pathname === '/api/sync/migrate-guest') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const migrationKey = String(body.migrationKey || '').trim();
      if (!migrationKey || migrationKey.length < 8 || migrationKey.length > 128) {
        return jsonResponse(400, { error: 'Valid migrationKey is required.' });
      }
      if (!body.guestSave || typeof body.guestSave !== 'object' || Array.isArray(body.guestSave)) {
        return jsonResponse(400, { error: 'guestSave object is required.' });
      }

      const result = runInTransaction(db, () => {
        ensureGameExists(db, gameId);
        const userRow = db.prepare('SELECT wallet_balance FROM gw_users WHERE id = ?').get(auth.user.id);
        const curBalance = Number(userRow.wallet_balance);
        const current = loadOrCreateSaveRow(db, auth.user.id, gameId, curBalance);

        const existingMig = db
          .prepare(
            'SELECT * FROM gw_guest_migrations WHERE user_id = ? AND game_id = ? AND migration_key = ?'
          )
          .get(auth.user.id, gameId, migrationKey);
        if (existingMig) {
          return {
            alreadyMigrated: true,
            coinsGranted: 0,
            chambersMerged: 0,
            achievementsMerged: 0,
            cosmeticsMerged: 0,
            walletBalance: curBalance,
            save: current.save,
            revision: current.revision,
          };
        }

        const guestDeclaredCoins = Math.max(0, Math.floor(Number(body.guestSave.glitchCoins) || 0));
        const sanitizedGuest = sanitizeRawSave(body.guestSave, guestDeclaredCoins);

        // Count newly unlocked progress items before merge
        let chambersMerged = 0;
        for (const [lvlId, rec] of Object.entries(sanitizedGuest.levelProgress)) {
          if (rec.completed && !current.save.levelProgress[lvlId]?.completed) {
            chambersMerged += 1;
          }
        }
        let achievementsMerged = 0;
        const newAchievements = [];
        for (const achId of Object.keys(sanitizedGuest.unlockedAchievements)) {
          if (!current.save.unlockedAchievements[achId]) {
            achievementsMerged += 1;
            newAchievements.push(achId);
          }
        }

        // Only allow guest cosmetics the guest actually had enough historical earnings to buy
        const totalGuestEarnedCap = computeEligibleMigrationCoins(
          createEmptyAfterimageSave(0),
          { ...sanitizedGuest, ownedCosmetics: [...STARTER_COSMETICS], glitchCoins: 10_000_000 }
        );
        const cloudOwned = new Set(current.save.ownedCosmetics);
        let cosmeticsBudget = totalGuestEarnedCap;
        const allowedNewCosmetics = [];
        for (const itemId of sanitizedGuest.ownedCosmetics) {
          if (cloudOwned.has(itemId)) continue;
          const price = COSMETIC_PRICES[itemId] ?? 0;
          if (price === 0 || price <= cosmeticsBudget) {
            cosmeticsBudget -= price;
            allowedNewCosmetics.push(itemId);
          }
        }

        const eligibleGuestForCoins = {
          ...sanitizedGuest,
          ownedCosmetics: [...current.save.ownedCosmetics, ...allowedNewCosmetics],
          glitchCoins: guestDeclaredCoins,
        };
        const coinsToGrant = computeEligibleMigrationCoins(current.save, eligibleGuestForCoins);
        const nextBalance = curBalance + coinsToGrant;
        const now = Date.now();

        if (coinsToGrant > 0) {
          const txId = makeId('tx');
          db.prepare('UPDATE gw_users SET wallet_balance = ?, updated_at = ? WHERE id = ?').run(
            nextBalance,
            now,
            auth.user.id
          );
          db.prepare(
            `INSERT INTO gw_wallet_ledger (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            txId,
            auth.user.id,
            gameId,
            coinsToGrant,
            nextBalance,
            'guest_migration',
            migrationKey,
            `mig:${auth.user.id}:${gameId}:${migrationKey}`,
            now
          );
        }

        // Reserve deterministic achievement/terminal keys so migrated items cannot be re-claimed via /wallet/reward
        for (const achId of newAchievements) {
          db.prepare(
            `INSERT OR IGNORE INTO gw_wallet_ledger (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
             VALUES (?, ?, ?, 0, ?, 'migrated_achievement_lock', ?, ?, ?)`
          ).run(makeId('tx'), auth.user.id, gameId, nextBalance, achId, `ach:${auth.user.id}:${gameId}:${achId}`, now);
        }
        const existingTerms = new Set(current.save.stats.terminalsDiscovered);
        for (const termId of sanitizedGuest.stats.terminalsDiscovered) {
          if (!existingTerms.has(termId)) {
            db.prepare(
              `INSERT OR IGNORE INTO gw_wallet_ledger (id, user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key, created_at)
               VALUES (?, ?, ?, 0, ?, 'migrated_terminal_lock', ?, ?, ?)`
            ).run(makeId('tx'), auth.user.id, gameId, nextBalance, termId, `term:${auth.user.id}:${gameId}:${termId}`, now);
          }
        }

        const mergedWithCosmetics = mergeAfterimageSaves(
          {
            ...current.save,
            ownedCosmetics: Array.from(new Set([...current.save.ownedCosmetics, ...allowedNewCosmetics])),
          },
          sanitizedGuest,
          nextBalance
        );
        const nextRevision = current.revision + 1;

        db.prepare(
          'UPDATE gw_game_saves SET revision = ?, save_json = ?, updated_at = ? WHERE user_id = ? AND game_id = ?'
        ).run(nextRevision, JSON.stringify(mergedWithCosmetics), now, auth.user.id, gameId);

        db.prepare(
          `INSERT INTO gw_guest_migrations (id, user_id, game_id, migration_key, coins_granted, chambers_merged, achievements_merged, cosmetics_merged, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          makeId('mig'),
          auth.user.id,
          gameId,
          migrationKey,
          coinsToGrant,
          chambersMerged,
          achievementsMerged,
          allowedNewCosmetics.length,
          now
        );

        // Also promote authentic guest personal-best leaderboard rows (only if not already present)
        const insertLb = db.prepare(
          `INSERT OR IGNORE INTO gw_leaderboard_entries
           (id, game_id, user_id, level_id, level_name, mode, timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const e of sanitizedGuest.leaderboard.slice(0, 60)) {
          const entryId = `mig_${sha256Hex(`${auth.user.id}:${e.id}`).slice(0, 24)}`;
          insertLb.run(
            entryId,
            gameId,
            auth.user.id,
            e.levelId,
            e.levelName,
            e.mode,
            e.timelinesUsed,
            e.timeSeconds,
            e.stars,
            e.noConflicts ? 1 : 0,
            e.score ?? null,
            e.dateKey ?? null,
            e.recordedAt,
            now
          );
        }

        return {
          alreadyMigrated: false,
          coinsGranted: coinsToGrant,
          chambersMerged,
          achievementsMerged,
          cosmeticsMerged: allowedNewCosmetics.length,
          walletBalance: nextBalance,
          save: mergedWithCosmetics,
          revision: nextRevision,
        };
      });

      return jsonResponse(200, result);
    }

    // Submit Authenticated Score to Global Leaderboard
    if (method === 'POST' && pathname === '/api/leaderboards/submit') {
      const gameId = normalizeGameId(body.gameId);
      if (!gameId) return jsonResponse(400, { error: 'Invalid gameId.' });
      const levelId = String(body.levelId || '').trim();
      const levelName = String(body.levelName || levelId).trim().slice(0, 120);
      const mode = String(body.mode || 'campaign').trim();
      const timelinesUsed = Math.floor(Number(body.timelinesUsed));
      const timeSeconds = Math.round(Number(body.timeSeconds) * 100) / 100;
      const stars = Math.floor(Number(body.stars));
      const noConflicts = Boolean(body.noConflicts);
      const score =
        body.score !== undefined && body.score !== null && Number.isFinite(Number(body.score))
          ? Math.max(0, Math.floor(Number(body.score)))
          : null;
      const dateKey =
        typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
          ? body.dateKey
          : null;

      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(levelId)) {
        return jsonResponse(400, { error: 'Invalid levelId.' });
      }
      if (!VALID_GAME_MODES.has(mode)) {
        return jsonResponse(400, { error: 'Invalid mode.' });
      }
      if (!Number.isFinite(timelinesUsed) || timelinesUsed < 1 || timelinesUsed > 200) {
        return jsonResponse(400, { error: 'Invalid timelinesUsed.' });
      }
      if (!Number.isFinite(timeSeconds) || timeSeconds <= 0.05 || timeSeconds > 3600) {
        return jsonResponse(400, { error: 'Invalid timeSeconds.' });
      }
      if (!Number.isFinite(stars) || stars < 1 || stars > 3) {
        return jsonResponse(400, { error: 'Invalid stars.' });
      }

      const rawId = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(body.id) ? body.id : makeId('glb');
      const entryId = `glb_${sha256Hex(`${auth.user.id}:${rawId}`).slice(0, 24)}`;
      const now = Date.now();
      const recordedAt =
        Number.isFinite(Number(body.recordedAt)) && Number(body.recordedAt) > 0
          ? Math.min(now + 60_000, Math.floor(Number(body.recordedAt)))
          : now;

      ensureGameExists(db, gameId);
      db.prepare(
        `INSERT OR IGNORE INTO gw_leaderboard_entries
         (id, game_id, user_id, level_id, level_name, mode, timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        entryId,
        gameId,
        auth.user.id,
        levelId,
        levelName,
        mode,
        timelinesUsed,
        timeSeconds,
        stars,
        noConflicts ? 1 : 0,
        score,
        dateKey,
        recordedAt,
        now
      );

      return jsonResponse(201, { ok: true, id: entryId });
    }

    return jsonResponse(404, { error: 'Endpoint not found.' });
  }

  return { handle };
}
