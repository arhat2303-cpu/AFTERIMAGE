-- =============================================================================
-- GlitchWorks Universal Account, Cloud Sync, Wallet Ledger & Global Leaderboard
-- Netlify Database Automatic PostgreSQL Migration
--
-- Applied automatically by Netlify during deployment (production deploys and
-- isolated deploy-preview branches). Zero manual SQL execution required.
--
-- Supports AFTERIMAGE and future GlitchWorks titles sharing a single account
-- identity (Netlify Identity) and universal GlitchCoin wallet ledger.
-- =============================================================================

-- 1. Universal Game Registry (future GlitchWorks titles register automatically)
CREATE TABLE IF NOT EXISTS gw_games (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO gw_games (id, name)
VALUES ('afterimage', 'AFTERIMAGE')
ON CONFLICT (id) DO NOTHING;

-- 2. Universal Player Profile & Shared GlitchCoin Wallet
--    id matches the verified Netlify Identity user ID (UUID string).
CREATE TABLE IF NOT EXISTS gw_profiles (
  id TEXT PRIMARY KEY CHECK (char_length(id) BETWEEN 6 AND 128),
  email TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 32),
  avatar_url TEXT CHECK (avatar_url IS NULL OR avatar_url ~ '^https?://'),
  avatar_color TEXT NOT NULL DEFAULT '#22D3EE' CHECK (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  wallet_balance INTEGER NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gw_profiles_email
  ON gw_profiles (lower(email));

-- 3. Immutable Server-Controlled GlitchCoin Wallet Ledger
--    Shared across AFTERIMAGE and future GlitchWorks titles.
--    0-delta lock rows (fc:, star:, ach:, term:, inf:) enforce atomic
--    single-claim guarantees for one-time rewards across devices.
CREATE TABLE IF NOT EXISTS gw_wallet_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES gw_profiles (id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  reason TEXT NOT NULL,
  ref_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gw_wallet_ledger_user
  ON gw_wallet_ledger (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gw_wallet_ledger_user_nonzero
  ON gw_wallet_ledger (user_id, created_at DESC)
  WHERE delta <> 0;

-- 4. Per-Game Versioned Cloud Saves (optimistic revision + monotonic merge)
CREATE TABLE IF NOT EXISTS gw_game_saves (
  user_id TEXT NOT NULL REFERENCES gw_profiles (id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  save_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);

-- 5. Idempotent Guest Progress Migration Audit Table
--    Prevents repeated currency imports and duplicated one-time rewards.
CREATE TABLE IF NOT EXISTS gw_guest_migrations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES gw_profiles (id) ON DELETE CASCADE,
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  migration_key TEXT NOT NULL CHECK (char_length(migration_key) BETWEEN 8 AND 128),
  coins_granted INTEGER NOT NULL DEFAULT 0 CHECK (coins_granted >= 0),
  chambers_merged INTEGER NOT NULL DEFAULT 0 CHECK (chambers_merged >= 0),
  achievements_merged INTEGER NOT NULL DEFAULT 0 CHECK (achievements_merged >= 0),
  cosmetics_merged INTEGER NOT NULL DEFAULT 0 CHECK (cosmetics_merged >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, game_id, migration_key)
);

-- 6. Authoritative Server-Controlled Cosmetic Catalog (33 AFTERIMAGE items)
CREATE TABLE IF NOT EXISTS gw_cosmetic_catalog (
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  item_id TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  slot TEXT NOT NULL,
  PRIMARY KEY (game_id, item_id)
);

INSERT INTO gw_cosmetic_catalog (game_id, item_id, price, slot) VALUES
  ('afterimage', 'skin_original', 0, 'skinId'),
  ('afterimage', 'skin_phantom', 120, 'skinId'),
  ('afterimage', 'skin_neon', 160, 'skinId'),
  ('afterimage', 'skin_quantum', 200, 'skinId'),
  ('afterimage', 'skin_eclipse', 250, 'skinId'),
  ('afterimage', 'skin_frost', 280, 'skinId'),
  ('afterimage', 'skin_ember', 320, 'skinId'),
  ('afterimage', 'skin_prism', 380, 'skinId'),
  ('afterimage', 'skin_nebula', 440, 'skinId'),
  ('afterimage', 'skin_chrono', 520, 'skinId'),
  ('afterimage', 'skin_void', 620, 'skinId'),
  ('afterimage', 'skin_infinity', 800, 'skinId'),
  ('afterimage', 'pal_spectrum', 0, 'afterimagePaletteId'),
  ('afterimage', 'pal_aurora', 150, 'afterimagePaletteId'),
  ('afterimage', 'pal_solstice', 180, 'afterimagePaletteId'),
  ('afterimage', 'pal_monolith', 240, 'afterimagePaletteId'),
  ('afterimage', 'trail_ribbon', 0, 'trailId'),
  ('afterimage', 'trail_helix', 160, 'trailId'),
  ('afterimage', 'trail_prism', 260, 'trailId'),
  ('afterimage', 'trail_gold', 340, 'trailId'),
  ('afterimage', 'reset_cyan', 0, 'resetEffectId'),
  ('afterimage', 'reset_violet', 140, 'resetEffectId'),
  ('afterimage', 'reset_gold', 220, 'resetEffectId'),
  ('afterimage', 'reset_emerald', 220, 'resetEffectId'),
  ('afterimage', 'mat_scan', 0, 'materializeId'),
  ('afterimage', 'mat_ring', 150, 'materializeId'),
  ('afterimage', 'mat_burst', 260, 'materializeId'),
  ('afterimage', 'badge_echo', 0, 'badgeId'),
  ('afterimage', 'badge_sync', 100, 'badgeId'),
  ('afterimage', 'badge_crown', 300, 'badgeId'),
  ('afterimage', 'title_subject', 0, 'titleId'),
  ('afterimage', 'title_conductor', 150, 'titleId'),
  ('afterimage', 'title_architect', 400, 'titleId')
ON CONFLICT (game_id, item_id) DO UPDATE
  SET price = EXCLUDED.price,
      slot = EXCLUDED.slot;

-- 7. Authoritative Server-Controlled Achievement Catalog (32 AFTERIMAGE entries)
CREATE TABLE IF NOT EXISTS gw_achievement_catalog (
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  achievement_id TEXT NOT NULL,
  coins INTEGER NOT NULL CHECK (coins >= 0),
  xp INTEGER NOT NULL CHECK (xp >= 0),
  PRIMARY KEY (game_id, achievement_id)
);

INSERT INTO gw_achievement_catalog (game_id, achievement_id, coins, xp) VALUES
  ('afterimage', 'first_echo', 40, 60),
  ('afterimage', 'better_together', 60, 90),
  ('afterimage', 'vault_cleared', 120, 180),
  ('afterimage', 'sky_cleared', 140, 200),
  ('afterimage', 'assembly_complete', 160, 220),
  ('afterimage', 'city_builder', 180, 250),
  ('afterimage', 'loop_broken', 300, 450),
  ('afterimage', 'perfect_sync', 60, 80),
  ('afterimage', 'star_collector_15', 150, 220),
  ('afterimage', 'star_collector_30', 400, 600),
  ('afterimage', 'minimalist', 75, 100),
  ('afterimage', 'no_conflict', 80, 110),
  ('afterimage', 'swift_loop', 75, 100),
  ('afterimage', 'clutch_finish', 90, 120),
  ('afterimage', 'trio_team', 60, 80),
  ('afterimage', 'ensemble_six', 110, 150),
  ('afterimage', 'infinite_selves', 120, 160),
  ('afterimage', 'hundred_loops', 150, 200),
  ('afterimage', 'time_architect', 50, 70),
  ('afterimage', 'editor_master', 100, 140),
  ('afterimage', 'clean_slate', 30, 40),
  ('afterimage', 'paradox_spotted', 45, 60),
  ('afterimage', 'paradox_solver', 120, 170),
  ('afterimage', 'daily_pioneer', 100, 140),
  ('afterimage', 'factory_tier_2', 110, 160),
  ('afterimage', 'speedrunner', 90, 120),
  ('afterimage', 'creative_mind', 100, 140),
  ('afterimage', 'director_cut', 50, 70),
  ('afterimage', 'heavy_lifter', 60, 80),
  ('afterimage', 'master_builder', 110, 150),
  ('afterimage', 'fresh_coat', 50, 70),
  ('afterimage', 'archivist', 130, 190)
ON CONFLICT (game_id, achievement_id) DO UPDATE
  SET coins = EXCLUDED.coins,
      xp = EXCLUDED.xp;

-- 8. Genuine Online Global Leaderboards (registered players only)
CREATE TABLE IF NOT EXISTS gw_leaderboard_entries (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  user_id TEXT NOT NULL REFERENCES gw_profiles (id) ON DELETE CASCADE,
  level_id TEXT NOT NULL,
  level_name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (
    mode IN ('campaign', 'daily', 'speedrun', 'paradox', 'sandbox', 'infinite', 'custom', 'replay')
  ),
  timelines_used INTEGER NOT NULL CHECK (timelines_used BETWEEN 1 AND 200),
  time_seconds NUMERIC(8, 2) NOT NULL CHECK (time_seconds > 0.05 AND time_seconds <= 3600),
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 3),
  no_conflicts BOOLEAN NOT NULL DEFAULT FALSE,
  score INTEGER,
  date_key TEXT CHECK (date_key IS NULL OR date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  recorded_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gw_lb_rank
  ON gw_leaderboard_entries (game_id, level_id, mode, timelines_used ASC, time_seconds ASC, recorded_at ASC);

CREATE INDEX IF NOT EXISTS idx_gw_lb_user
  ON gw_leaderboard_entries (user_id, game_id, recorded_at DESC);
