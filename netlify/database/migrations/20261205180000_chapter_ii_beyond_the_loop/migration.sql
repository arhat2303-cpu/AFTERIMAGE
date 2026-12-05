-- =============================================================================
-- AFTERIMAGE: BEYOND THE LOOP — Chapter II Additive Expansion Migration
-- Timestamp: 2026-12-05T18:00:00Z
-- Strictly additive & idempotent: does NOT alter, truncate, or drop any
-- existing tables, rows, wallets, profiles, saves, or previously applied SQL.
-- Automatically applied by Netlify Database (@netlify/database) on deploy.
-- =============================================================================

-- 1. Seed 15 new Chapter II cosmetics (total: 48 cosmetics; 33 base + 15 Ch.II)
INSERT INTO gw_cosmetic_catalog (game_id, item_id, price, slot) VALUES
  ('afterimage', 'skin_gravity_phantom', 360, 'skinId'),
  ('afterimage', 'skin_reactor_core', 420, 'skinId'),
  ('afterimage', 'skin_quantum_mirage', 480, 'skinId'),
  ('afterimage', 'skin_archive_guardian', 520, 'skinId'),
  ('afterimage', 'skin_eternal_echo', 900, 'skinId'),
  ('afterimage', 'trail_gravity_distortion', 240, 'trailId'),
  ('afterimage', 'trail_plasma_reactor', 280, 'trailId'),
  ('afterimage', 'trail_quantum_ribbon', 320, 'trailId'),
  ('afterimage', 'trail_fragmented_memory', 360, 'trailId'),
  ('afterimage', 'trail_golden_timeline', 450, 'trailId'),
  ('afterimage', 'reset_gravity_collapse', 220, 'resetEffectId'),
  ('afterimage', 'reset_reactor_pulse', 250, 'resetEffectId'),
  ('afterimage', 'reset_quantum_fracture', 290, 'resetEffectId'),
  ('afterimage', 'reset_archive_reconstruction', 320, 'resetEffectId'),
  ('afterimage', 'reset_temporal_convergence', 400, 'resetEffectId')
ON CONFLICT (game_id, item_id) DO NOTHING;

-- 2. Seed 15 new Chapter II achievements (total: 47 achievements; 32 base + 15 Ch.II)
INSERT INTO gw_achievement_catalog (game_id, achievement_id, coins, xp) VALUES
  ('afterimage', 'temporal_pioneer', 90, 130),
  ('afterimage', 'gravity_architect', 160, 220),
  ('afterimage', 'reactor_engineer', 180, 250),
  ('afterimage', 'quantum_traveller', 200, 280),
  ('afterimage', 'memory_collector', 140, 190),
  ('afterimage', 'archive_restorer', 220, 310),
  ('afterimage', 'master_of_time', 260, 360),
  ('afterimage', 'nexus_discovered', 240, 340),
  ('afterimage', 'beyond_the_loop', 360, 520),
  ('afterimage', 'forty_chambers', 420, 600),
  ('afterimage', 'perfect_synchronization', 260, 380),
  ('afterimage', 'echo_commander', 150, 210),
  ('afterimage', 'reality_architect', 150, 220),
  ('afterimage', 'master_of_dimensions', 140, 200),
  ('afterimage', 'chrono_legend', 450, 650)
ON CONFLICT (game_id, achievement_id) DO NOTHING;

-- 3. Scalable data-driven chapter & chamber catalog (supports Chapters I, II, and future III+)
CREATE TABLE IF NOT EXISTS gw_chamber_catalog (
  game_id TEXT NOT NULL REFERENCES gw_games (id),
  level_id TEXT NOT NULL,
  chamber_number INTEGER NOT NULL CHECK (chamber_number >= 1),
  chapter_id TEXT NOT NULL,
  world_id TEXT NOT NULL,
  name TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (
    difficulty IN ('introduction', 'intermediate', 'advanced', 'expert', 'master', 'finale')
  ),
  par_timelines INTEGER NOT NULL CHECK (par_timelines >= 1),
  par_seconds INTEGER NOT NULL CHECK (par_seconds >= 1),
  PRIMARY KEY (game_id, level_id)
);

CREATE INDEX IF NOT EXISTS idx_gw_chambers_chapter_world
  ON gw_chamber_catalog (game_id, chapter_id, world_id, chamber_number ASC);

INSERT INTO gw_chamber_catalog (game_id, level_id, chamber_number, chapter_id, world_id, name, difficulty, par_timelines, par_seconds) VALUES
  -- Chapter I — The Awakening (Chambers 01–20)
  ('afterimage', 'lvl_01_first_echo', 1, 'ch_1', 'vault', 'First Echo', 'introduction', 1, 18),
  ('afterimage', 'lvl_02_double_take', 2, 'ch_1', 'vault', 'Double Take', 'introduction', 2, 22),
  ('afterimage', 'lvl_03_perfect_timing', 3, 'ch_1', 'vault', 'Perfect Timing', 'introduction', 2, 24),
  ('afterimage', 'lvl_04_the_courier', 4, 'ch_1', 'sky', 'The Courier', 'introduction', 1, 24),
  ('afterimage', 'lvl_05_sky_bridge', 5, 'ch_1', 'sky', 'Sky Bridge', 'advanced', 2, 28),
  ('afterimage', 'lvl_06_assembly_line', 6, 'ch_1', 'factory', 'Assembly Line', 'advanced', 2, 30),
  ('afterimage', 'lvl_07_synchronization', 7, 'ch_1', 'factory', 'Synchronization', 'advanced', 2, 32),
  ('afterimage', 'lvl_08_power_grid', 8, 'ch_1', 'city', 'Power Grid', 'advanced', 2, 34),
  ('afterimage', 'lvl_09_city_within', 9, 'ch_1', 'city', 'City Within', 'advanced', 3, 40),
  ('afterimage', 'lvl_10_final_loop', 10, 'ch_1', 'void', 'The Final Loop', 'advanced', 3, 45),
  ('afterimage', 'lvl_11_parity_shift', 11, 'ch_1', 'mirror', 'Parity Shift', 'expert', 1, 24),
  ('afterimage', 'lvl_12_vertical_echo', 12, 'ch_1', 'mirror', 'Vertical Echo', 'expert', 2, 28),
  ('afterimage', 'lvl_13_resonance_lock', 13, 'ch_1', 'mirror', 'Resonance Lock', 'expert', 2, 30),
  ('afterimage', 'lvl_14_inverted_vault', 14, 'ch_1', 'mirror', 'Inverted Vault', 'expert', 2, 32),
  ('afterimage', 'lvl_15_prism_crossing', 15, 'ch_1', 'mirror', 'Prism Crossing', 'expert', 3, 36),
  ('afterimage', 'lvl_16_twin_refiners', 16, 'ch_1', 'foundry', 'Twin Refiners', 'master', 2, 38),
  ('afterimage', 'lvl_17_split_relay', 17, 'ch_1', 'foundry', 'Split Relay', 'master', 2, 38),
  ('afterimage', 'lvl_18_skyline_expansion', 18, 'ch_1', 'foundry', 'Skyline Expansion', 'master', 3, 44),
  ('afterimage', 'lvl_19_harmonic_cascade', 19, 'ch_1', 'foundry', 'Harmonic Cascade', 'master', 3, 46),
  ('afterimage', 'lvl_20_second_sixty_one', 20, 'ch_1', 'foundry', 'Second Sixty-One', 'finale', 3, 50),
  -- Chapter II — Beyond the Loop (Chambers 21–40)
  ('afterimage', 'lvl_21_gravity_shift', 21, 'ch_2', 'gravity_nexus', 'Gravity Shift', 'introduction', 1, 26),
  ('afterimage', 'lvl_22_suspended_reality', 22, 'ch_2', 'gravity_nexus', 'Suspended Reality', 'introduction', 2, 30),
  ('afterimage', 'lvl_23_inverted_protocol', 23, 'ch_2', 'gravity_nexus', 'Inverted Protocol', 'introduction', 2, 32),
  ('afterimage', 'lvl_24_gravity_convergence', 24, 'ch_2', 'gravity_nexus', 'Gravity Convergence', 'advanced', 2, 38),
  ('afterimage', 'lvl_25_energy_transfer', 25, 'ch_2', 'chrono_reactor', 'Energy Transfer', 'advanced', 1, 30),
  ('afterimage', 'lvl_26_reactor_sequence', 26, 'ch_2', 'chrono_reactor', 'Reactor Sequence', 'advanced', 2, 30),
  ('afterimage', 'lvl_27_temporal_assembly', 27, 'ch_2', 'chrono_reactor', 'Temporal Assembly', 'advanced', 2, 38),
  ('afterimage', 'lvl_28_critical_synchronization', 28, 'ch_2', 'chrono_reactor', 'Critical Synchronization', 'advanced', 3, 38),
  ('afterimage', 'lvl_29_mirror_circuit', 29, 'ch_2', 'quantum_mirage', 'Mirror Circuit', 'expert', 1, 28),
  ('afterimage', 'lvl_30_phase_walker', 30, 'ch_2', 'quantum_mirage', 'Phase Walker', 'expert', 2, 32),
  ('afterimage', 'lvl_31_parallel_pathways', 31, 'ch_2', 'quantum_mirage', 'Parallel Pathways', 'expert', 2, 34),
  ('afterimage', 'lvl_32_quantum_entanglement', 32, 'ch_2', 'quantum_mirage', 'Quantum Entanglement', 'expert', 2, 36),
  ('afterimage', 'lvl_33_lost_memory', 33, 'ch_2', 'fractured_archive', 'Lost Memory', 'expert', 2, 40),
  ('afterimage', 'lvl_34_reconstruction', 34, 'ch_2', 'fractured_archive', 'Reconstruction', 'expert', 2, 36),
  ('afterimage', 'lvl_35_the_forgotten_sequence', 35, 'ch_2', 'fractured_archive', 'The Forgotten Sequence', 'expert', 1, 32),
  ('afterimage', 'lvl_36_archive_restoration', 36, 'ch_2', 'fractured_archive', 'Archive Restoration', 'master', 2, 44),
  ('afterimage', 'lvl_37_temporal_lock', 37, 'ch_2', 'temporal_frontier', 'Temporal Lock', 'master', 1, 30),
  ('afterimage', 'lvl_38_echo_network', 38, 'ch_2', 'temporal_frontier', 'Echo Network', 'master', 3, 42),
  ('afterimage', 'lvl_39_reality_collapse', 39, 'ch_2', 'temporal_frontier', 'Reality Collapse', 'master', 2, 38),
  ('afterimage', 'lvl_40_the_nexus_beyond', 40, 'ch_2', 'temporal_frontier', 'The Nexus Beyond', 'finale', 4, 54)
ON CONFLICT (game_id, level_id) DO NOTHING;

-- 4. Additive nullable metadata columns for fast chapter/world leaderboard filtering
ALTER TABLE gw_leaderboard_entries ADD COLUMN IF NOT EXISTS chapter_id TEXT;
ALTER TABLE gw_leaderboard_entries ADD COLUMN IF NOT EXISTS world_id TEXT;

CREATE INDEX IF NOT EXISTS idx_gw_lb_chapter_world
  ON gw_leaderboard_entries (game_id, chapter_id, world_id, mode, timelines_used ASC, time_seconds ASC);
