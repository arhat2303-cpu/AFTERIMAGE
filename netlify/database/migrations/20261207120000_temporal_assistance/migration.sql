-- =============================================================================
-- AFTERIMAGE: TEMPORAL ASSISTANCE — Additive Migration
-- Timestamp: 2026-12-07T12:00:00Z
--
-- Strictly additive & idempotent. This migration:
--   * does NOT alter, truncate, drop, or reset any existing table, row, wallet,
--     profile, save, achievement, cosmetic, leaderboard entry, or previously
--     applied migration,
--   * only adds NEW tables + catalog rows required by Temporal Assistance,
--   * is safe to run multiple times (IF NOT EXISTS / ON CONFLICT DO NOTHING).
--
-- Applied automatically by Netlify Database (@netlify/database) on deploy.
-- =============================================================================

-- 1. Server-side assistance catalog -------------------------------------------------
--    Prices are authoritative on the server. The browser never dictates a price.
CREATE TABLE IF NOT EXISTS gw_assistance_catalog (
  game_id TEXT NOT NULL,
  product_id TEXT NOT NULL CHECK (product_id IN ('hint', 'guide', 'bypass')),
  label TEXT NOT NULL,
  price_coins INTEGER NOT NULL CHECK (price_coins >= 0),
  upgrade_from_hint_coins INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game_id, product_id)
);

INSERT INTO gw_assistance_catalog
  (game_id, product_id, label, price_coins, upgrade_from_hint_coins) VALUES
  ('afterimage', 'hint',   'Temporal Hint',   50,  NULL),
  ('afterimage', 'guide',  'Echo Guide',      150, 100),
  ('afterimage', 'bypass', 'Temporal Bypass', 350, NULL)
ON CONFLICT (game_id, product_id) DO NOTHING;

-- 2. Per-player, per-chamber assistance entitlement & attempt tracking --------------
--    One row per (profile, game, level). Monotonic attempt counters and permanent
--    entitlements live here so they survive reinstalls and sync across devices.
CREATE TABLE IF NOT EXISTS gw_chamber_assistance (
  profile_id UUID NOT NULL REFERENCES gw_profiles(profile_id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES gw_games(game_id) ON DELETE CASCADE,
  level_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  assistance_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  hint_owned BOOLEAN NOT NULL DEFAULT FALSE,
  guide_owned BOOLEAN NOT NULL DEFAULT FALSE,
  guide_watched BOOLEAN NOT NULL DEFAULT FALSE,
  bypassed BOOLEAN NOT NULL DEFAULT FALSE,
  hint_paid INTEGER NOT NULL DEFAULT 0 CHECK (hint_paid >= 0),
  guide_paid INTEGER NOT NULL DEFAULT 0 CHECK (guide_paid >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, game_id, level_id)
);

CREATE INDEX IF NOT EXISTS gw_chamber_assistance_level_idx
  ON gw_chamber_assistance (game_id, level_id);

-- 3. Seed 5 Temporal Assistance achievements (total: 52 achievements) ---------------
--    Rewards are deliberately far below assistance prices so purchasing assistance can
--    never be farmed for net GlitchCoin profit.
INSERT INTO gw_achievement_catalog (game_id, achievement_id, coins, xp) VALUES
  ('afterimage', 'temporal_student', 25, 60),
  ('afterimage', 'echo_apprentice', 20, 50),
  ('afterimage', 'knowledge_is_power', 30, 70),
  ('afterimage', 'second_chance', 35, 80),
  ('afterimage', 'independent_architect', 100, 200)
ON CONFLICT (game_id, achievement_id) DO NOTHING;

-- 4. Wallet ledger: allow assistance transaction references ---------------------------
--    Reuses the existing UNIQUE idempotency_key guarantee (ai_hint:/ai_guide:/ai_bypass:)
--    so duplicate purchase attempts can never double-charge. No schema change needed,
--    only a lookup index for assistance idempotency keys.
CREATE INDEX IF NOT EXISTS gw_wallet_ledger_assistance_idx
  ON gw_wallet_ledger (profile_id, game_id, idempotency_key)
  WHERE idempotency_key LIKE 'ai_%';
