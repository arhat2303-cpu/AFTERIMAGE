import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Opens and initializes the universal GlitchWorks Account & Cloud Sync SQLite database.
 * Designed for multi-game compatibility: gw_users & gw_wallet_ledger are universal across
 * all GlitchWorks titles, while gw_game_saves & gw_leaderboard_entries isolate by game_id.
 */
export function openGlitchWorksDb(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);

  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS gw_games (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gw_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT,
      display_name TEXT NOT NULL,
      avatar_url TEXT,
      avatar_color TEXT NOT NULL DEFAULT '#22D3EE',
      google_sub TEXT UNIQUE,
      wallet_balance INTEGER NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gw_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      user_agent TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gw_sessions_user ON gw_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_gw_sessions_expires ON gw_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS gw_password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gw_resets_user ON gw_password_resets(user_id);

    CREATE TABLE IF NOT EXISTS gw_oauth_states (
      state TEXT PRIMARY KEY,
      code_verifier TEXT NOT NULL,
      redirect_origin TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gw_wallet_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL REFERENCES gw_games(id),
      delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
      reason TEXT NOT NULL,
      ref_id TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      metadata_json TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gw_ledger_user_time ON gw_wallet_ledger(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS gw_game_saves (
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL REFERENCES gw_games(id),
      revision INTEGER NOT NULL DEFAULT 1,
      save_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, game_id)
    );

    CREATE TABLE IF NOT EXISTS gw_guest_migrations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL REFERENCES gw_games(id),
      migration_key TEXT NOT NULL,
      coins_granted INTEGER NOT NULL DEFAULT 0,
      chambers_merged INTEGER NOT NULL DEFAULT 0,
      achievements_merged INTEGER NOT NULL DEFAULT 0,
      cosmetics_merged INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      UNIQUE (user_id, game_id, migration_key)
    );

    CREATE TABLE IF NOT EXISTS gw_leaderboard_entries (
      id TEXT PRIMARY KEY,
      game_id TEXT NOT NULL REFERENCES gw_games(id),
      user_id TEXT NOT NULL REFERENCES gw_users(id) ON DELETE CASCADE,
      level_id TEXT NOT NULL,
      level_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      timelines_used INTEGER NOT NULL CHECK (timelines_used >= 1),
      time_seconds REAL NOT NULL CHECK (time_seconds > 0),
      stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 3),
      no_conflicts INTEGER NOT NULL DEFAULT 0,
      score INTEGER,
      date_key TEXT,
      recorded_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gw_lb_lookup
      ON gw_leaderboard_entries(game_id, level_id, mode, timelines_used ASC, time_seconds ASC);
    CREATE INDEX IF NOT EXISTS idx_gw_lb_user
      ON gw_leaderboard_entries(user_id, game_id, recorded_at DESC);
  `);

  const now = Date.now();
  db.prepare(
    'INSERT OR IGNORE INTO gw_games (id, name, created_at) VALUES (?, ?, ?)'
  ).run('afterimage', 'AFTERIMAGE', now);

  return db;
}

export function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors if already rolled back
    }
    throw err;
  }
}
