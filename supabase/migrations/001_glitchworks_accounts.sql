-- =============================================================================
-- GLITCHWORKS UNIVERSAL ACCOUNT, CLOUD SYNC, WALLET LEDGER & LEADERBOARD SETUP
-- Complete Idempotent Supabase Setup Script (supabase/setup.sql)
--
-- Designed for AFTERIMAGE (https://afterimage-by-glitchworks.netlify.app)
-- and future GlitchWorks titles sharing one universal GlitchWorks Account &
-- GlitchCoin wallet.
--
-- Compatible with:
--   - Supabase Data API enabled
--   - Automatic API access for new tables DISABLED (explicit GRANTs included)
--   - Automatic Row Level Security ENABLED (explicit RLS policies included)
--   - Supabase Publishable API keys (VITE_SUPABASE_PUBLISHABLE_KEY)
--   - Safe to re-run multiple times without data loss
--
-- How to run:
--   Open your Supabase project -> SQL Editor -> New query -> paste this entire
--   script -> click "Run".
-- =============================================================================

begin;

-- =============================================================================
-- 1. TABLES (Multi-Game GlitchWorks Schema)
-- =============================================================================

-- 1a. Universal Game Registry (future GlitchWorks titles register here)
create table if not exists public.gw_games (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name text not null,
  created_at timestamptz not null default now()
);

insert into public.gw_games (id, name)
values ('afterimage', 'AFTERIMAGE')
on conflict (id) do nothing;

-- 1b. Universal Player Profile & Shared GlitchCoin Wallet
--     One profile + wallet shared across AFTERIMAGE and future GlitchWorks games.
create table if not exists public.gw_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 2 and 32),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https?://'),
  avatar_color text not null default '#22D3EE' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  wallet_balance integer not null default 0 check (wallet_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1c. Immutable Server-Controlled GlitchCoin Wallet Ledger
--     Every coin grant, cosmetic purchase, migration, and idempotency lock is
--     recorded here. Clients have SELECT-only access to their own rows.
create table if not exists public.gw_wallet_ledger (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  reason text not null,
  ref_id text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_gw_wallet_ledger_user
  on public.gw_wallet_ledger (user_id, created_at desc);

create index if not exists idx_gw_wallet_ledger_user_nonzero
  on public.gw_wallet_ledger (user_id, created_at desc)
  where delta <> 0;

-- 1d. Per-Game Versioned Cloud Saves (optimistic revision + monotonic merge)
create table if not exists public.gw_game_saves (
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  revision integer not null default 1 check (revision >= 1),
  save_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- 1e. Idempotent Guest Migration Audit Table (blocks repeated currency imports)
create table if not exists public.gw_guest_migrations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  migration_key text not null check (char_length(migration_key) between 8 and 128),
  coins_granted integer not null default 0 check (coins_granted >= 0),
  chambers_merged integer not null default 0 check (chambers_merged >= 0),
  achievements_merged integer not null default 0 check (achievements_merged >= 0),
  cosmetics_merged integer not null default 0 check (cosmetics_merged >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, game_id, migration_key)
);

-- 1f. Authoritative Cosmetic Price & Equipment Slot Catalog (33 AFTERIMAGE items)
create table if not exists public.gw_cosmetic_catalog (
  game_id text not null references public.gw_games (id),
  item_id text not null,
  price integer not null check (price >= 0),
  slot text not null,
  primary key (game_id, item_id)
);

insert into public.gw_cosmetic_catalog (game_id, item_id, price, slot) values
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
on conflict (game_id, item_id) do update
  set price = excluded.price,
      slot = excluded.slot;

-- 1g. Authoritative Achievement Reward Catalog (32 AFTERIMAGE achievements)
create table if not exists public.gw_achievement_catalog (
  game_id text not null references public.gw_games (id),
  achievement_id text not null,
  coins integer not null check (coins >= 0),
  xp integer not null check (xp >= 0),
  primary key (game_id, achievement_id)
);

insert into public.gw_achievement_catalog (game_id, achievement_id, coins, xp) values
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
on conflict (game_id, achievement_id) do update
  set coins = excluded.coins,
      xp = excluded.xp;

-- 1h. Genuine Online Global Leaderboards (registered players only, zero PII)
create table if not exists public.gw_leaderboard_entries (
  id text primary key,
  game_id text not null references public.gw_games (id),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  level_id text not null,
  level_name text not null,
  mode text not null check (
    mode in ('campaign', 'daily', 'speedrun', 'paradox', 'sandbox', 'infinite', 'custom', 'replay')
  ),
  timelines_used integer not null check (timelines_used between 1 and 200),
  time_seconds numeric(8, 2) not null check (time_seconds > 0.05 and time_seconds <= 3600),
  stars integer not null check (stars between 1 and 3),
  no_conflicts boolean not null default false,
  score integer,
  date_key text,
  recorded_at bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_gw_lb_rank
  on public.gw_leaderboard_entries (game_id, level_id, mode, timelines_used asc, time_seconds asc, recorded_at asc);

create index if not exists idx_gw_lb_user
  on public.gw_leaderboard_entries (user_id, game_id, recorded_at desc);

-- =============================================================================
-- 2. ROW LEVEL SECURITY (RLS) & POLICIES
--    No client INSERT/UPDATE/DELETE policies exist on any table.
--    All mutations execute exclusively through validated SECURITY DEFINER RPCs.
-- =============================================================================

alter table public.gw_games enable row level security;
alter table public.gw_profiles enable row level security;
alter table public.gw_wallet_ledger enable row level security;
alter table public.gw_game_saves enable row level security;
alter table public.gw_guest_migrations enable row level security;
alter table public.gw_cosmetic_catalog enable row level security;
alter table public.gw_achievement_catalog enable row level security;
alter table public.gw_leaderboard_entries enable row level security;

-- Public read-only catalogs & registry
drop policy if exists "gw_games_read" on public.gw_games;
create policy "gw_games_read"
  on public.gw_games
  for select
  to anon, authenticated
  using (true);

drop policy if exists "gw_catalog_cos_read" on public.gw_cosmetic_catalog;
create policy "gw_catalog_cos_read"
  on public.gw_cosmetic_catalog
  for select
  to anon, authenticated
  using (true);

drop policy if exists "gw_catalog_ach_read" on public.gw_achievement_catalog;
create policy "gw_catalog_ach_read"
  on public.gw_achievement_catalog
  for select
  to anon, authenticated
  using (true);

-- Strict owner-only read policies (email & saves are NEVER exposed publicly)
drop policy if exists "gw_profiles_read_own" on public.gw_profiles;
create policy "gw_profiles_read_own"
  on public.gw_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "gw_ledger_read_own" on public.gw_wallet_ledger;
create policy "gw_ledger_read_own"
  on public.gw_wallet_ledger
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "gw_saves_read_own" on public.gw_game_saves;
create policy "gw_saves_read_own"
  on public.gw_game_saves
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "gw_migrations_read_own" on public.gw_guest_migrations;
create policy "gw_migrations_read_own"
  on public.gw_guest_migrations
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Public read-only leaderboard scores (display names are joined safely via RPC)
drop policy if exists "gw_lb_read_public" on public.gw_leaderboard_entries;
create policy "gw_lb_read_public"
  on public.gw_leaderboard_entries
  for select
  to anon, authenticated
  using (true);

-- =============================================================================
-- 3. INTERNAL HELPER FUNCTIONS (Not callable directly by anon/authenticated)
-- =============================================================================

create or replace function public.gw_safe_int(
  p_text text,
  p_fallback integer default 0,
  p_min integer default 0,
  p_max integer default 100000000
)
returns integer
language plpgsql
immutable
set search_path = public
as $$
declare
  v_num numeric;
begin
  if p_text is null or btrim(p_text) = '' then
    return p_fallback;
  end if;
  if btrim(p_text) !~ '^-?[0-9]+(\.[0-9]+)?$' then
    return p_fallback;
  end if;
  v_num := floor(btrim(p_text)::numeric);
  if v_num < p_min then return p_min; end if;
  if v_num > p_max then return p_max; end if;
  return v_num::integer;
exception when others then
  return p_fallback;
end;
$$;

create or replace function public.gw_safe_num(
  p_text text,
  p_fallback numeric default 0,
  p_min numeric default 0,
  p_max numeric default 100000000
)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v_num numeric;
begin
  if p_text is null or btrim(p_text) = '' then
    return p_fallback;
  end if;
  if btrim(p_text) !~ '^-?[0-9]+(\.[0-9]+)?$' then
    return p_fallback;
  end if;
  v_num := btrim(p_text)::numeric;
  if v_num < p_min then return p_min; end if;
  if v_num > p_max then return p_max; end if;
  return v_num;
exception when others then
  return p_fallback;
end;
$$;

-- Server-side monotonic save merger for AFTERIMAGE.
-- Guarantees stale devices or tampered RPC calls can NEVER overwrite newer
-- chambers, stars, personal bests, achievements, dailies, XP, wallet_balance,
-- or inject unowned cosmetics.
create or replace function public.gw_merge_afterimage_save(
  p_cur jsonb,
  p_inc jsonb,
  p_wallet_balance integer,
  p_owned_cosmetics jsonb
)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_cur jsonb := case when jsonb_typeof(p_cur) = 'object' then p_cur else '{}'::jsonb end;
  v_inc jsonb := case when jsonb_typeof(p_inc) = 'object' then p_inc else '{}'::jsonb end;
  v_cur_lp jsonb := case when jsonb_typeof(v_cur -> 'levelProgress') = 'object' then v_cur -> 'levelProgress' else '{}'::jsonb end;
  v_inc_lp jsonb := case when jsonb_typeof(v_inc -> 'levelProgress') = 'object' then v_inc -> 'levelProgress' else '{}'::jsonb end;
  v_merged_lp jsonb := '{}'::jsonb;
  v_key text;
  v_c jsonb;
  v_i jsonb;
  v_c_tl integer;
  v_i_tl integer;
  v_best_tl integer;
  v_c_tm numeric;
  v_i_tm numeric;
  v_best_tm numeric;
  v_terms jsonb;
  v_cur_ach jsonb := case when jsonb_typeof(v_cur -> 'unlockedAchievements') = 'object' then v_cur -> 'unlockedAchievements' else '{}'::jsonb end;
  v_inc_ach jsonb := case when jsonb_typeof(v_inc -> 'unlockedAchievements') = 'object' then v_inc -> 'unlockedAchievements' else '{}'::jsonb end;
  v_merged_ach jsonb := '{}'::jsonb;
  v_c_ts bigint;
  v_i_ts bigint;
  v_dailies jsonb;
  v_cur_stats jsonb := case when jsonb_typeof(v_cur -> 'stats') = 'object' then v_cur -> 'stats' else '{}'::jsonb end;
  v_inc_stats jsonb := case when jsonb_typeof(v_inc -> 'stats') = 'object' then v_inc -> 'stats' else '{}'::jsonb end;
  v_merged_stats jsonb;
  v_all_terms jsonb;
  v_cur_eq jsonb := case when jsonb_typeof(v_cur -> 'equipped') = 'object' then v_cur -> 'equipped' else '{}'::jsonb end;
  v_inc_eq jsonb := case when jsonb_typeof(v_inc -> 'equipped') = 'object' then v_inc -> 'equipped' else '{}'::jsonb end;
  v_pick_eq jsonb;
  v_final_eq jsonb;
  v_cur_upd bigint;
  v_inc_upd bigint;
  v_final jsonb;
begin
  -- 1. Merge levelProgress monotonically across all keys
  for v_key in
    select distinct k
    from (
      select jsonb_object_keys(v_cur_lp) as k
      union
      select jsonb_object_keys(v_inc_lp) as k
    ) keys
    where char_length(k) between 1 and 80
  loop
    v_c := case when jsonb_typeof(v_cur_lp -> v_key) = 'object' then v_cur_lp -> v_key else null end;
    v_i := case when jsonb_typeof(v_inc_lp -> v_key) = 'object' then v_inc_lp -> v_key else null end;

    if v_c is null then
      select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb)
      into v_terms
      from jsonb_array_elements_text(
        case when jsonb_typeof(v_i -> 'terminalsRead') = 'array' then v_i -> 'terminalsRead' else '[]'::jsonb end
      ) as t;

      v_merged_lp := jsonb_set(
        v_merged_lp,
        array[v_key],
        jsonb_build_object(
          'levelId', v_key,
          'completed', (lower(coalesce(v_i ->> 'completed', 'false')) = 'true'),
          'stars', public.gw_safe_int(v_i ->> 'stars', 0, 0, 3),
          'bestTimelines', public.gw_safe_int(v_i ->> 'bestTimelines', 0, 0, 999),
          'bestTimeSeconds', round(public.gw_safe_num(v_i ->> 'bestTimeSeconds', 0, 0, 99999), 2),
          'completions', public.gw_safe_int(v_i ->> 'completions', 0, 0, 100000),
          'noConflictClear', (lower(coalesce(v_i ->> 'noConflictClear', 'false')) = 'true'),
          'terminalsRead', v_terms,
          'lastCompletedAt', coalesce(nullif(left(regexp_replace(coalesce(v_i ->> 'lastCompletedAt', ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0)
        ),
        true
      );
    elsif v_i is null then
      v_merged_lp := jsonb_set(v_merged_lp, array[v_key], v_c, true);
    else
      v_c_tl := public.gw_safe_int(v_c ->> 'bestTimelines', 0, 0, 999);
      v_i_tl := public.gw_safe_int(v_i ->> 'bestTimelines', 0, 0, 999);
      v_best_tl := case
        when v_c_tl > 0 and v_i_tl > 0 then least(v_c_tl, v_i_tl)
        else greatest(v_c_tl, v_i_tl)
      end;

      v_c_tm := public.gw_safe_num(v_c ->> 'bestTimeSeconds', 0, 0, 99999);
      v_i_tm := public.gw_safe_num(v_i ->> 'bestTimeSeconds', 0, 0, 99999);
      v_best_tm := case
        when v_c_tm > 0 and v_i_tm > 0 then least(v_c_tm, v_i_tm)
        else greatest(v_c_tm, v_i_tm)
      end;

      select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb)
      into v_terms
      from (
        select jsonb_array_elements_text(
          case when jsonb_typeof(v_c -> 'terminalsRead') = 'array' then v_c -> 'terminalsRead' else '[]'::jsonb end
        ) as t
        union
        select jsonb_array_elements_text(
          case when jsonb_typeof(v_i -> 'terminalsRead') = 'array' then v_i -> 'terminalsRead' else '[]'::jsonb end
        ) as t
      ) u;

      v_merged_lp := jsonb_set(
        v_merged_lp,
        array[v_key],
        jsonb_build_object(
          'levelId', v_key,
          'completed', (lower(coalesce(v_c ->> 'completed', 'false')) = 'true')
            or (lower(coalesce(v_i ->> 'completed', 'false')) = 'true'),
          'stars', greatest(
            public.gw_safe_int(v_c ->> 'stars', 0, 0, 3),
            public.gw_safe_int(v_i ->> 'stars', 0, 0, 3)
          ),
          'bestTimelines', v_best_tl,
          'bestTimeSeconds', round(v_best_tm, 2),
          'completions', greatest(
            public.gw_safe_int(v_c ->> 'completions', 0, 0, 100000),
            public.gw_safe_int(v_i ->> 'completions', 0, 0, 100000)
          ),
          'noConflictClear', (lower(coalesce(v_c ->> 'noConflictClear', 'false')) = 'true')
            or (lower(coalesce(v_i ->> 'noConflictClear', 'false')) = 'true'),
          'terminalsRead', v_terms,
          'lastCompletedAt', greatest(
            coalesce(nullif(left(regexp_replace(coalesce(v_c ->> 'lastCompletedAt', ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0),
            coalesce(nullif(left(regexp_replace(coalesce(v_i ->> 'lastCompletedAt', ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0)
          )
        ),
        true
      );
    end if;
  end loop;

  -- 2. Merge unlockedAchievements (only valid catalog IDs, preserve earliest timestamp)
  for v_key in
    select distinct k
    from (
      select jsonb_object_keys(v_cur_ach) as k
      union
      select jsonb_object_keys(v_inc_ach) as k
    ) ak
    where exists (
      select 1 from public.gw_achievement_catalog c
      where c.game_id = 'afterimage' and c.achievement_id = ak.k
    )
  loop
    v_c_ts := coalesce(nullif(left(regexp_replace(coalesce(v_cur_ach ->> v_key, ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0);
    v_i_ts := coalesce(nullif(left(regexp_replace(coalesce(v_inc_ach ->> v_key, ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0);
    v_merged_ach := jsonb_set(
      v_merged_ach,
      array[v_key],
      to_jsonb(case
        when v_c_ts > 0 and v_i_ts > 0 then least(v_c_ts, v_i_ts)
        when v_c_ts > 0 then v_c_ts
        when v_i_ts > 0 then v_i_ts
        else (extract(epoch from now()) * 1000)::bigint
      end),
      true
    );
  end loop;

  -- 3. Union dailyCompletedDates (YYYY-MM-DD only)
  select coalesce(jsonb_agg(distinct d order by d), '[]'::jsonb)
  into v_dailies
  from (
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_cur -> 'dailyCompletedDates') = 'array' then v_cur -> 'dailyCompletedDates' else '[]'::jsonb end
    ) as d
    union
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_inc -> 'dailyCompletedDates') = 'array' then v_inc -> 'dailyCompletedDates' else '[]'::jsonb end
    ) as d
  ) dd
  where d ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

  -- 4. Union discovered archive terminals & merge cumulative stats monotonically
  select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb)
  into v_all_terms
  from (
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_cur_stats -> 'terminalsDiscovered') = 'array' then v_cur_stats -> 'terminalsDiscovered' else '[]'::jsonb end
    ) as t
    union
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_inc_stats -> 'terminalsDiscovered') = 'array' then v_inc_stats -> 'terminalsDiscovered' else '[]'::jsonb end
    ) as t
  ) tt
  where char_length(t) between 1 and 80;

  v_merged_stats := v_cur_stats || v_inc_stats || jsonb_build_object(
    'totalLoopsRecorded', greatest(
      public.gw_safe_int(v_cur_stats ->> 'totalLoopsRecorded', 0),
      public.gw_safe_int(v_inc_stats ->> 'totalLoopsRecorded', 0)
    ),
    'totalAfterimagesSpawned', greatest(
      public.gw_safe_int(v_cur_stats ->> 'totalAfterimagesSpawned', 0),
      public.gw_safe_int(v_inc_stats ->> 'totalAfterimagesSpawned', 0)
    ),
    'totalLevelsCompleted', greatest(
      public.gw_safe_int(v_cur_stats ->> 'totalLevelsCompleted', 0),
      public.gw_safe_int(v_inc_stats ->> 'totalLevelsCompleted', 0)
    ),
    'totalPlayTimeSeconds', round(greatest(
      public.gw_safe_num(v_cur_stats ->> 'totalPlayTimeSeconds', 0),
      public.gw_safe_num(v_inc_stats ->> 'totalPlayTimeSeconds', 0)
    ), 2),
    'totalParadoxesResolved', greatest(
      public.gw_safe_int(v_cur_stats ->> 'totalParadoxesResolved', 0),
      public.gw_safe_int(v_inc_stats ->> 'totalParadoxesResolved', 0)
    ),
    'totalDailyCompleted', greatest(
      public.gw_safe_int(v_cur_stats ->> 'totalDailyCompleted', 0),
      public.gw_safe_int(v_inc_stats ->> 'totalDailyCompleted', 0),
      jsonb_array_length(v_dailies)
    ),
    'dailyStreak', greatest(
      public.gw_safe_int(v_cur_stats ->> 'dailyStreak', 0),
      public.gw_safe_int(v_inc_stats ->> 'dailyStreak', 0)
    ),
    'bestInfiniteTier', greatest(
      1,
      public.gw_safe_int(v_cur_stats ->> 'bestInfiniteTier', 1, 1, 50),
      public.gw_safe_int(v_inc_stats ->> 'bestInfiniteTier', 1, 1, 50)
    ),
    'terminalsDiscovered', v_all_terms
  );

  -- 5. Choose newer equipped loadout, clamped strictly to owned cosmetics
  v_cur_upd := coalesce(nullif(left(regexp_replace(coalesce(v_cur ->> 'updatedAt', ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0);
  v_inc_upd := coalesce(nullif(left(regexp_replace(coalesce(v_inc ->> 'updatedAt', ''), '[^0-9]', '', 'g'), 15), '')::bigint, 0);
  v_pick_eq := case when v_inc_upd >= v_cur_upd then v_cur_eq || v_inc_eq else v_inc_eq || v_cur_eq end;

  v_final_eq := jsonb_build_object(
    'skinId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'skinId', '') then v_pick_eq ->> 'skinId' else 'skin_original' end,
    'afterimagePaletteId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'afterimagePaletteId', '') then v_pick_eq ->> 'afterimagePaletteId' else 'pal_spectrum' end,
    'trailId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'trailId', '') then v_pick_eq ->> 'trailId' else 'trail_ribbon' end,
    'resetEffectId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'resetEffectId', '') then v_pick_eq ->> 'resetEffectId' else 'reset_cyan' end,
    'materializeId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'materializeId', '') then v_pick_eq ->> 'materializeId' else 'mat_scan' end,
    'badgeId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'badgeId', '') then v_pick_eq ->> 'badgeId' else 'badge_echo' end,
    'titleId', case when p_owned_cosmetics ? coalesce(v_pick_eq ->> 'titleId', '') then v_pick_eq ->> 'titleId' else 'title_subject' end
  );

  -- 6. Assemble authoritative save payload
  v_final := v_cur || v_inc;
  v_final := v_final || jsonb_build_object(
    'schemaVersion', 1,
    'seenCinematic', (lower(coalesce(v_cur ->> 'seenCinematic', 'false')) = 'true')
      or (lower(coalesce(v_inc ->> 'seenCinematic', 'false')) = 'true'),
    'glitchCoins', greatest(0, p_wallet_balance),
    'xp', greatest(
      public.gw_safe_int(v_cur ->> 'xp', 0),
      public.gw_safe_int(v_inc ->> 'xp', 0)
    ),
    'levelProgress', v_merged_lp,
    'unlockedAchievements', v_merged_ach,
    'ownedCosmetics', p_owned_cosmetics,
    'equipped', v_final_eq,
    'dailyCompletedDates', v_dailies,
    'stats', v_merged_stats,
    'updatedAt', greatest(v_cur_upd, v_inc_upd, (extract(epoch from now()) * 1000)::bigint)
  );

  return v_final;
end;
$$;

-- =============================================================================
-- 4. AUTH TRIGGERS & EXISTING USER BACKFILL
-- =============================================================================

create or replace function public.gw_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
  v_colors text[] := array['#22D3EE', '#67E8F9', '#8B5CF6', '#F472B6', '#34D399', '#FBBF24'];
  v_color text;
begin
  v_name := trim(regexp_replace(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, 'player'), '@', 1)
  ), '\s+', ' ', 'g'));

  if char_length(v_name) < 2 then
    v_name := 'GlitchWorks Player';
  end if;
  v_name := left(v_name, 32);

  v_avatar := coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );
  if v_avatar is not null and v_avatar !~ '^https?://' then
    v_avatar := null;
  end if;
  if v_avatar is not null then
    v_avatar := left(v_avatar, 512);
  end if;

  v_color := v_colors[1 + floor(random() * array_length(v_colors, 1))::int];

  insert into public.gw_profiles (id, email, display_name, avatar_url, avatar_color, wallet_balance)
  values (new.id, coalesce(new.email, ''), v_name, v_avatar, v_color, 0)
  on conflict (id) do nothing;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (new.id, 'afterimage', 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_gw on auth.users;
create trigger on_auth_user_created_gw
  after insert on auth.users
  for each row execute function public.gw_handle_new_user();

create or replace function public.gw_handle_user_email_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.gw_profiles
    set email = coalesce(new.email, ''), updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated_gw on auth.users;
create trigger on_auth_user_updated_gw
  after update of email on auth.users
  for each row execute function public.gw_handle_user_email_update();

-- Backfill profiles for any users who signed up before this script was executed
insert into public.gw_profiles (id, email, display_name, avatar_url, avatar_color, wallet_balance)
select
  u.id,
  coalesce(u.email, ''),
  case
    when char_length(trim(coalesce(
      u.raw_user_meta_data ->> 'display_name',
      u.raw_user_meta_data ->> 'full_name',
      u.raw_user_meta_data ->> 'name',
      split_part(coalesce(u.email, 'player'), '@', 1)
    ))) < 2 then 'GlitchWorks Player'
    else left(trim(coalesce(
      u.raw_user_meta_data ->> 'display_name',
      u.raw_user_meta_data ->> 'full_name',
      u.raw_user_meta_data ->> 'name',
      split_part(coalesce(u.email, 'player'), '@', 1)
    )), 32)
  end,
  case
    when coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') ~ '^https?://'
      then left(coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture'), 512)
    else null
  end,
  '#22D3EE',
  0
from auth.users u
on conflict (id) do nothing;

insert into public.gw_game_saves (user_id, game_id, revision, save_data)
select p.id, 'afterimage', 1, '{}'::jsonb
from public.gw_profiles p
on conflict (user_id, game_id) do nothing;

-- =============================================================================
-- 5. ATOMIC SERVER-CONTROLLED RPC FUNCTIONS
-- =============================================================================

-- 5a. Ensure authenticated user profile & initial game save exist
create or replace function public.gw_ensure_profile(
  p_game_id text default 'afterimage'
)
returns public.gw_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_auth record;
  v_name text;
  v_avatar text;
  v_row public.gw_profiles;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_game_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then
    raise exception 'Invalid game ID';
  end if;

  select * into v_row from public.gw_profiles where id = v_uid;
  if not found then
    select email, raw_user_meta_data into v_auth from auth.users where id = v_uid;
    v_name := trim(regexp_replace(coalesce(
      v_auth.raw_user_meta_data ->> 'display_name',
      v_auth.raw_user_meta_data ->> 'full_name',
      v_auth.raw_user_meta_data ->> 'name',
      split_part(coalesce(v_auth.email, 'player'), '@', 1)
    ), '\s+', ' ', 'g'));
    if char_length(v_name) < 2 then v_name := 'GlitchWorks Player'; end if;
    v_name := left(v_name, 32);

    v_avatar := coalesce(
      v_auth.raw_user_meta_data ->> 'avatar_url',
      v_auth.raw_user_meta_data ->> 'picture'
    );
    if v_avatar is not null and v_avatar !~ '^https?://' then
      v_avatar := null;
    end if;

    insert into public.gw_profiles (id, email, display_name, avatar_url, avatar_color, wallet_balance)
    values (v_uid, coalesce(v_auth.email, ''), v_name, left(v_avatar, 512), '#22D3EE', 0)
    on conflict (id) do nothing;

    select * into v_row from public.gw_profiles where id = v_uid;
  end if;

  insert into public.gw_games (id, name) values (p_game_id, upper(p_game_id)) on conflict do nothing;
  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  return v_row;
end;
$$;

-- 5b. Safe profile update (never allows wallet_balance edits)
create or replace function public.gw_update_profile(
  p_display_name text default null,
  p_avatar_color text default null,
  p_avatar_url text default null
)
returns public.gw_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.gw_profiles;
  v_clean_name text;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  if p_display_name is not null then
    v_clean_name := trim(regexp_replace(p_display_name, '\s+', ' ', 'g'));
    if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 32 then
      raise exception 'Display name must be 2 to 32 characters';
    end if;
  end if;

  if p_avatar_color is not null and p_avatar_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Invalid avatar color';
  end if;

  if p_avatar_url is not null and p_avatar_url <> '' and p_avatar_url !~ '^https?://' then
    raise exception 'Avatar URL must use http or https';
  end if;

  update public.gw_profiles
  set
    display_name = coalesce(v_clean_name, display_name),
    avatar_color = coalesce(p_avatar_color, avatar_color),
    avatar_url = case
      when p_avatar_url is null then avatar_url
      when p_avatar_url = '' then null
      else left(p_avatar_url, 512)
    end,
    updated_at = now()
  where id = v_uid
  returning * into v_row;

  if not found then raise exception 'Profile not found'; end if;
  return v_row;
end;
$$;

-- 5c. Server-controlled idempotent GlitchCoin reward grant
create or replace function public.gw_claim_reward(
  p_game_id text,
  p_kind text,
  p_ref_id text,
  p_idempotency_key text,
  p_stars integer default 1,
  p_no_conflicts boolean default false,
  p_tier integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_next_balance integer;
  v_delta integer := 0;
  v_reason text := p_kind;
  v_idem text;
  v_existing uuid;
  v_save jsonb;
  v_prev_rec jsonb;
  v_prev_stars integer;
  v_clamped_stars integer;
  v_first_clear boolean := false;
  v_fc_key text;
  v_star_key text;
  v_extra_stars integer := 0;
  v_s integer;
  v_tx_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_game_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then raise exception 'Invalid game ID'; end if;
  if p_ref_id is null or char_length(trim(p_ref_id)) = 0 or char_length(p_ref_id) > 80 then
    raise exception 'Invalid ref ID';
  end if;

  insert into public.gw_games (id, name) values (p_game_id, upper(p_game_id)) on conflict do nothing;

  select wallet_balance into v_balance
  from public.gw_profiles
  where id = v_uid
  for update;

  if not found then
    perform public.gw_ensure_profile(p_game_id);
    select wallet_balance into v_balance
    from public.gw_profiles
    where id = v_uid
    for update;
  end if;

  if p_kind = 'achievement' then
    select coins into v_delta
    from public.gw_achievement_catalog
    where game_id = p_game_id and achievement_id = p_ref_id;
    if not found then raise exception 'Unknown achievement ID'; end if;
    v_idem := format('ach:%s:%s:%s', v_uid, p_game_id, p_ref_id);
    v_reason := 'achievement:' || p_ref_id;

  elsif p_kind = 'terminal' then
    v_delta := 25;
    v_idem := format('term:%s:%s:%s', v_uid, p_game_id, p_ref_id);
    v_reason := 'terminal:' || p_ref_id;

  elsif p_kind = 'infinite_tier' then
    if p_tier < 2 or p_tier > 50 then raise exception 'Invalid infinite tier'; end if;
    v_delta := 50;
    v_idem := format('inf:%s:%s:tier_%s', v_uid, p_game_id, p_tier);
    v_reason := 'infinite_tier:' || p_tier;

  elsif p_kind = 'level_clear' then
    if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 3 then
      raise exception 'Valid idempotency key is required';
    end if;
    v_idem := format('u:%s:%s:%s', v_uid, p_game_id, left(trim(p_idempotency_key), 120));

    -- Check duplicate run key BEFORE awarding any first-clear/star locks
    select id into v_existing from public.gw_wallet_ledger where idempotency_key = v_idem;
    if found then
      return jsonb_build_object(
        'duplicate', true,
        'granted', 0,
        'walletBalance', v_balance,
        'transactionId', v_existing
      );
    end if;

    select save_data into v_save
    from public.gw_game_saves
    where user_id = v_uid and game_id = p_game_id;

    v_prev_rec := coalesce(v_save -> 'levelProgress' -> p_ref_id, '{}'::jsonb);
    v_fc_key := format('fc:%s:%s:%s', v_uid, p_game_id, p_ref_id);

    v_first_clear := lower(coalesce(v_prev_rec ->> 'completed', 'false')) <> 'true'
      and not exists (select 1 from public.gw_wallet_ledger where idempotency_key = v_fc_key);

    v_prev_stars := public.gw_safe_int(v_prev_rec ->> 'stars', 0, 0, 3);
    v_clamped_stars := least(3, greatest(1, coalesce(p_stars, 1)));

    for v_s in 1..v_clamped_stars loop
      v_star_key := format('star:%s:%s:%s:%s', v_uid, p_game_id, p_ref_id, v_s);
      if v_s > v_prev_stars and not exists (
        select 1 from public.gw_wallet_ledger where idempotency_key = v_star_key
      ) then
        v_extra_stars := v_extra_stars + 1;
      end if;
    end loop;

    v_delta := (case when v_first_clear then 75 else 25 end)
      + (v_extra_stars * 25)
      + (case when p_no_conflicts then 15 else 0 end);
    v_reason := (case when v_first_clear then 'first_clear:' else 'level_clear:' end) || p_ref_id;

  else
    raise exception 'Unsupported reward kind';
  end if;

  select id into v_existing from public.gw_wallet_ledger where idempotency_key = v_idem;
  if found then
    return jsonb_build_object(
      'duplicate', true,
      'granted', 0,
      'walletBalance', v_balance,
      'transactionId', v_existing
    );
  end if;

  v_next_balance := v_balance + v_delta;
  update public.gw_profiles
  set wallet_balance = v_next_balance, updated_at = now()
  where id = v_uid;

  insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
  values (v_uid, p_game_id, v_delta, v_next_balance, v_reason, p_ref_id, v_idem)
  returning id into v_tx_id;

  -- Record internal 0-delta first-clear & star locks so back-to-back calls
  -- before save sync can never double-award one-time chamber bonuses.
  if p_kind = 'level_clear' then
    if v_first_clear then
      insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
      values (v_uid, p_game_id, 0, v_next_balance, 'first_clear_lock', p_ref_id, v_fc_key)
      on conflict (idempotency_key) do nothing;
    end if;
    for v_s in 1..v_clamped_stars loop
      insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
      values (
        v_uid, p_game_id, 0, v_next_balance, 'star_reward_lock', p_ref_id,
        format('star:%s:%s:%s:%s', v_uid, p_game_id, p_ref_id, v_s)
      )
      on conflict (idempotency_key) do nothing;
    end loop;
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'granted', v_delta,
    'walletBalance', v_next_balance,
    'transactionId', v_tx_id
  );
end;
$$;

-- 5d. Server-controlled atomic cosmetic purchase
create or replace function public.gw_purchase_cosmetic(
  p_game_id text,
  p_item_id text,
  p_equip boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_price integer;
  v_slot text;
  v_balance integer;
  v_next_balance integer;
  v_save jsonb;
  v_rev integer;
  v_owned jsonb;
  v_equipped jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  select price, slot into v_price, v_slot
  from public.gw_cosmetic_catalog
  where game_id = p_game_id and item_id = p_item_id;
  if not found then raise exception 'Unknown cosmetic item'; end if;

  select wallet_balance into v_balance
  from public.gw_profiles where id = v_uid for update;
  if not found then
    perform public.gw_ensure_profile(p_game_id);
    select wallet_balance into v_balance
    from public.gw_profiles where id = v_uid for update;
  end if;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_save, v_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  select coalesce(
    jsonb_agg(distinct val order by val),
    '[]'::jsonb
  )
  into v_owned
  from (
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_save -> 'ownedCosmetics') = 'array' then v_save -> 'ownedCosmetics' else '[]'::jsonb end
    ) as val
    union
    select item_id as val from public.gw_cosmetic_catalog where game_id = p_game_id and price = 0
  ) s;

  if v_owned ? p_item_id then
    return jsonb_build_object(
      'ok', true,
      'alreadyOwned', true,
      'walletBalance', v_balance,
      'save', jsonb_set(v_save, '{glitchCoins}', to_jsonb(v_balance), true),
      'revision', v_rev
    );
  end if;

  if v_balance < v_price then
    return jsonb_build_object(
      'ok', false,
      'code', 'INSUFFICIENT_FUNDS',
      'walletBalance', v_balance,
      'price', v_price
    );
  end if;

  v_next_balance := v_balance - v_price;
  if v_price > 0 then
    update public.gw_profiles set wallet_balance = v_next_balance, updated_at = now() where id = v_uid;
    insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
    values (
      v_uid, p_game_id, -v_price, v_next_balance,
      'purchase:' || p_item_id, p_item_id,
      format('buy:%s:%s:%s', v_uid, p_game_id, p_item_id)
    )
    on conflict (idempotency_key) do nothing;
  end if;

  v_owned := v_owned || to_jsonb(p_item_id);
  v_save := jsonb_set(v_save, '{ownedCosmetics}', v_owned, true);
  if p_equip then
    v_equipped := case when jsonb_typeof(v_save -> 'equipped') = 'object' then v_save -> 'equipped' else '{}'::jsonb end;
    v_equipped := jsonb_set(v_equipped, array[v_slot], to_jsonb(p_item_id), true);
    v_save := jsonb_set(v_save, '{equipped}', v_equipped, true);
  end if;
  v_save := jsonb_set(v_save, '{glitchCoins}', to_jsonb(v_next_balance), true);
  v_save := jsonb_set(v_save, '{updatedAt}', to_jsonb((extract(epoch from now()) * 1000)::bigint), true);
  v_rev := v_rev + 1;

  update public.gw_game_saves
  set save_data = v_save, revision = v_rev, updated_at = now()
  where user_id = v_uid and game_id = p_game_id;

  return jsonb_build_object(
    'ok', true,
    'alreadyOwned', false,
    'pricePaid', v_price,
    'walletBalance', v_next_balance,
    'save', v_save,
    'revision', v_rev
  );
end;
$$;

-- 5e. Versioned cross-device save sync (monotonic server merge + wallet guard)
create or replace function public.gw_sync_game_save(
  p_game_id text,
  p_save_data jsonb,
  p_base_revision integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_cur_save jsonb;
  v_cur_rev integer;
  v_next_rev integer;
  v_merged boolean := false;
  v_owned jsonb;
  v_final jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_game_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then raise exception 'Invalid game ID'; end if;
  if p_save_data is null or jsonb_typeof(p_save_data) <> 'object' then
    raise exception 'Save payload must be a JSON object';
  end if;
  if octet_length(p_save_data::text) > 524288 then
    raise exception 'Save payload exceeds 512 KB limit';
  end if;

  insert into public.gw_games (id, name) values (p_game_id, upper(p_game_id)) on conflict do nothing;

  select wallet_balance into v_balance from public.gw_profiles where id = v_uid;
  if not found then
    perform public.gw_ensure_profile(p_game_id);
    select wallet_balance into v_balance from public.gw_profiles where id = v_uid;
  end if;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_cur_save, v_cur_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  if p_base_revision > 0 and p_base_revision < v_cur_rev then
    v_merged := true;
  end if;

  if p_game_id = 'afterimage' then
    -- Preserve authoritative server-owned cosmetics (never allow unpaid items via save sync)
    select coalesce(
      jsonb_agg(distinct val order by val),
      '["badge_echo","mat_scan","pal_spectrum","reset_cyan","skin_original","title_subject","trail_ribbon"]'::jsonb
    )
    into v_owned
    from (
      select jsonb_array_elements_text(
        case when jsonb_typeof(v_cur_save -> 'ownedCosmetics') = 'array' then v_cur_save -> 'ownedCosmetics' else '[]'::jsonb end
      ) as val
      union
      select item_id as val from public.gw_cosmetic_catalog where game_id = 'afterimage' and price = 0
    ) s;

    v_final := public.gw_merge_afterimage_save(v_cur_save, p_save_data, v_balance, v_owned);
  else
    -- Generic future GlitchWorks game save: isolated per game_id, shared wallet_balance
    v_final := jsonb_set(p_save_data, '{glitchCoins}', to_jsonb(v_balance), true);
  end if;

  v_next_rev := v_cur_rev + 1;
  update public.gw_game_saves
  set save_data = v_final, revision = v_next_rev, updated_at = now()
  where user_id = v_uid and game_id = p_game_id;

  return jsonb_build_object(
    'gameId', p_game_id,
    'save', v_final,
    'revision', v_next_rev,
    'walletBalance', v_balance,
    'merged', v_merged
  );
end;
$$;

-- 5f. Idempotent server-validated guest progress migration (zero duplicate coins)
create or replace function public.gw_migrate_guest_progress(
  p_game_id text,
  p_migration_key text,
  p_guest_save jsonb,
  p_merged_save jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_cur_save jsonb;
  v_cur_rev integer;
  v_next_rev integer;
  v_max_coins integer := 0;
  v_spent integer := 0;
  v_declared integer;
  v_grant integer := 0;
  v_lvl_key text;
  v_grec jsonb;
  v_crec jsonb;
  v_gstars integer;
  v_cstars integer;
  v_ach_key text;
  v_ach_coins integer;
  v_term_id text;
  v_g_tier integer;
  v_c_tier integer;
  v_t integer;
  v_s integer;
  v_chambers integer := 0;
  v_achs integer := 0;
  v_cos_count integer := 0;
  v_owned_arr text[];
  v_item text;
  v_price integer;
  v_final jsonb;
  v_next_balance integer;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_game_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then raise exception 'Invalid game ID'; end if;
  if p_migration_key is null or char_length(trim(p_migration_key)) < 8 or char_length(trim(p_migration_key)) > 128 then
    raise exception 'Valid migration key is required';
  end if;
  if p_guest_save is null or jsonb_typeof(p_guest_save) <> 'object' then
    raise exception 'Guest save must be a JSON object';
  end if;
  if octet_length(p_guest_save::text) > 524288 then
    raise exception 'Guest save exceeds 512 KB limit';
  end if;

  insert into public.gw_games (id, name) values (p_game_id, upper(p_game_id)) on conflict do nothing;

  select wallet_balance into v_balance from public.gw_profiles where id = v_uid for update;
  if not found then
    perform public.gw_ensure_profile(p_game_id);
    select wallet_balance into v_balance from public.gw_profiles where id = v_uid for update;
  end if;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_cur_save, v_cur_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  if exists (
    select 1 from public.gw_guest_migrations
    where user_id = v_uid and game_id = p_game_id and migration_key = trim(p_migration_key)
  ) then
    return jsonb_build_object(
      'alreadyMigrated', true,
      'coinsGranted', 0,
      'chambersMerged', 0,
      'achievementsMerged', 0,
      'cosmeticsMerged', 0,
      'walletBalance', v_balance,
      'save', jsonb_set(v_cur_save, '{glitchCoins}', to_jsonb(v_balance), true),
      'revision', v_cur_rev
    );
  end if;

  v_declared := public.gw_safe_int(p_guest_save ->> 'glitchCoins', 0, 0, 100000000);

  -- 1. Sum eligible earnings strictly from newly transferred completed chambers
  for v_lvl_key, v_grec in
    select key, value
    from jsonb_each(
      case when jsonb_typeof(p_guest_save -> 'levelProgress') = 'object'
        then p_guest_save -> 'levelProgress' else '{}'::jsonb end
    )
  loop
    if jsonb_typeof(v_grec) <> 'object' then continue; end if;
    v_crec := coalesce(v_cur_save -> 'levelProgress' -> v_lvl_key, '{}'::jsonb);
    v_gstars := public.gw_safe_int(v_grec ->> 'stars', 0, 0, 3);
    v_cstars := public.gw_safe_int(v_crec ->> 'stars', 0, 0, 3);

    if lower(coalesce(v_grec ->> 'completed', 'false')) = 'true'
       and lower(coalesce(v_crec ->> 'completed', 'false')) <> 'true'
       and not exists (
         select 1 from public.gw_wallet_ledger
         where idempotency_key = format('fc:%s:%s:%s', v_uid, p_game_id, v_lvl_key)
       ) then
      v_chambers := v_chambers + 1;
      v_max_coins := v_max_coins
        + 75
        + v_gstars * 25
        + (case when lower(coalesce(v_grec ->> 'noConflictClear', 'false')) = 'true' then 15 else 0 end)
        + least(20, greatest(0, public.gw_safe_int(v_grec ->> 'completions', 1, 1, 1000) - 1)) * 40;
    elsif lower(coalesce(v_grec ->> 'completed', 'false')) = 'true' then
      for v_s in 1..v_gstars loop
        if v_s > v_cstars and not exists (
          select 1 from public.gw_wallet_ledger
          where idempotency_key = format('star:%s:%s:%s:%s', v_uid, p_game_id, v_lvl_key, v_s)
        ) then
          v_max_coins := v_max_coins + 25;
        end if;
      end loop;
      if lower(coalesce(v_grec ->> 'noConflictClear', 'false')) = 'true'
         and lower(coalesce(v_crec ->> 'noConflictClear', 'false')) <> 'true' then
        v_max_coins := v_max_coins + 15;
      end if;
    end if;
  end loop;

  -- 2. Sum eligible achievement bonuses for newly unlocked valid catalog achievements
  for v_ach_key in
    select key
    from jsonb_each(
      case when jsonb_typeof(p_guest_save -> 'unlockedAchievements') = 'object'
        then p_guest_save -> 'unlockedAchievements' else '{}'::jsonb end
    )
  loop
    if not (coalesce(v_cur_save -> 'unlockedAchievements', '{}'::jsonb) ? v_ach_key)
       and not exists (
         select 1 from public.gw_wallet_ledger
         where idempotency_key = format('ach:%s:%s:%s', v_uid, p_game_id, v_ach_key)
       ) then
      select coins into v_ach_coins from public.gw_achievement_catalog
      where game_id = p_game_id and achievement_id = v_ach_key;
      if found then
        v_achs := v_achs + 1;
        v_max_coins := v_max_coins + v_ach_coins;
      end if;
    end if;
  end loop;

  -- 3. Newly discovered archive terminals (+25 GC each)
  v_max_coins := v_max_coins + (
    select count(distinct t)::integer * 25
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_guest_save -> 'stats' -> 'terminalsDiscovered') = 'array'
        then p_guest_save -> 'stats' -> 'terminalsDiscovered' else '[]'::jsonb end
    ) t
    where not (coalesce(v_cur_save -> 'stats' -> 'terminalsDiscovered', '[]'::jsonb) ? t)
      and not exists (
        select 1 from public.gw_wallet_ledger
        where idempotency_key = format('term:%s:%s:%s', v_uid, p_game_id, t)
      )
  );

  -- 4. Higher Infinite Factory tiers above default starter tier 1 (+50 GC per tier)
  v_g_tier := public.gw_safe_int(p_guest_save -> 'stats' ->> 'bestInfiniteTier', 1, 1, 50);
  v_c_tier := public.gw_safe_int(v_cur_save -> 'stats' ->> 'bestInfiniteTier', 1, 1, 50);
  if v_g_tier > v_c_tier then
    for v_t in (v_c_tier + 1)..v_g_tier loop
      if not exists (
        select 1 from public.gw_wallet_ledger
        where idempotency_key = format('inf:%s:%s:tier_%s', v_uid, p_game_id, v_t)
      ) then
        v_max_coins := v_max_coins + 50;
      end if;
    end loop;
  end if;

  -- 5. Approve paid guest cosmetics strictly within earned coin cap (never double-spend)
  select coalesce(array_agg(distinct x order by x), array[]::text[])
  into v_owned_arr
  from (
    select jsonb_array_elements_text(
      case when jsonb_typeof(v_cur_save -> 'ownedCosmetics') = 'array'
        then v_cur_save -> 'ownedCosmetics' else '[]'::jsonb end
    ) as x
    union
    select item_id as x from public.gw_cosmetic_catalog where game_id = p_game_id and price = 0
  ) s;

  for v_item in
    select distinct val
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_guest_save -> 'ownedCosmetics') = 'array'
        then p_guest_save -> 'ownedCosmetics' else '[]'::jsonb end
    ) val
  loop
    if not (v_item = any(v_owned_arr)) then
      select price into v_price from public.gw_cosmetic_catalog
      where game_id = p_game_id and item_id = v_item;
      if found and (v_spent + v_price) <= v_max_coins then
        v_owned_arr := array_append(v_owned_arr, v_item);
        v_spent := v_spent + v_price;
        v_cos_count := v_cos_count + 1;
      end if;
    end if;
  end loop;

  v_grant := least(v_declared, greatest(0, v_max_coins - v_spent));
  v_next_balance := v_balance + v_grant;

  if v_grant > 0 then
    update public.gw_profiles
    set wallet_balance = v_next_balance, updated_at = now()
    where id = v_uid;

    insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
    values (
      v_uid, p_game_id, v_grant, v_next_balance,
      'guest_migration', trim(p_migration_key),
      format('mig:%s:%s:%s', v_uid, p_game_id, trim(p_migration_key))
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- 6. Lock migrated one-time rewards so they can never be re-claimed via gw_claim_reward
  for v_ach_key in
    select key from jsonb_each(
      case when jsonb_typeof(p_guest_save -> 'unlockedAchievements') = 'object'
        then p_guest_save -> 'unlockedAchievements' else '{}'::jsonb end
    )
  loop
    if exists (
      select 1 from public.gw_achievement_catalog
      where game_id = p_game_id and achievement_id = v_ach_key
    ) then
      insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
      values (
        v_uid, p_game_id, 0, v_next_balance, 'migrated_achievement_lock', v_ach_key,
        format('ach:%s:%s:%s', v_uid, p_game_id, v_ach_key)
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end loop;

  for v_term_id in
    select distinct t from jsonb_array_elements_text(
      case when jsonb_typeof(p_guest_save -> 'stats' -> 'terminalsDiscovered') = 'array'
        then p_guest_save -> 'stats' -> 'terminalsDiscovered' else '[]'::jsonb end
    ) t
  loop
    insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
    values (
      v_uid, p_game_id, 0, v_next_balance, 'migrated_terminal_lock', v_term_id,
      format('term:%s:%s:%s', v_uid, p_game_id, v_term_id)
    )
    on conflict (idempotency_key) do nothing;
  end loop;

  if v_g_tier >= 2 then
    for v_t in 2..v_g_tier loop
      insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
      values (
        v_uid, p_game_id, 0, v_next_balance, 'migrated_tier_lock', 'tier_' || v_t,
        format('inf:%s:%s:tier_%s', v_uid, p_game_id, v_t)
      )
      on conflict (idempotency_key) do nothing;
    end loop;
  end if;

  for v_lvl_key, v_grec in
    select key, value from jsonb_each(
      case when jsonb_typeof(p_guest_save -> 'levelProgress') = 'object'
        then p_guest_save -> 'levelProgress' else '{}'::jsonb end
    )
  loop
    if jsonb_typeof(v_grec) = 'object' and lower(coalesce(v_grec ->> 'completed', 'false')) = 'true' then
      insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
      values (
        v_uid, p_game_id, 0, v_next_balance, 'migrated_clear_lock', v_lvl_key,
        format('fc:%s:%s:%s', v_uid, p_game_id, v_lvl_key)
      )
      on conflict (idempotency_key) do nothing;

      v_gstars := public.gw_safe_int(v_grec ->> 'stars', 0, 0, 3);
      for v_s in 1..v_gstars loop
        insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
        values (
          v_uid, p_game_id, 0, v_next_balance, 'migrated_star_lock', v_lvl_key,
          format('star:%s:%s:%s:%s', v_uid, p_game_id, v_lvl_key, v_s)
        )
        on conflict (idempotency_key) do nothing;
      end loop;
    end if;
  end loop;

  -- 7. Monotonically merge guest save into authoritative cloud save
  if p_game_id = 'afterimage' then
    v_final := public.gw_merge_afterimage_save(
      v_cur_save,
      coalesce(p_merged_save, p_guest_save),
      v_next_balance,
      to_jsonb(v_owned_arr)
    );
  else
    v_final := jsonb_set(coalesce(p_merged_save, p_guest_save), '{glitchCoins}', to_jsonb(v_next_balance), true);
  end if;

  v_next_rev := v_cur_rev + 1;
  update public.gw_game_saves
  set save_data = v_final, revision = v_next_rev, updated_at = now()
  where user_id = v_uid and game_id = p_game_id;

  insert into public.gw_guest_migrations (
    user_id, game_id, migration_key, coins_granted, chambers_merged, achievements_merged, cosmetics_merged
  ) values (
    v_uid, p_game_id, trim(p_migration_key), v_grant, v_chambers, v_achs, v_cos_count
  );

  return jsonb_build_object(
    'alreadyMigrated', false,
    'coinsGranted', v_grant,
    'chambersMerged', v_chambers,
    'achievementsMerged', v_achs,
    'cosmeticsMerged', v_cos_count,
    'walletBalance', v_next_balance,
    'save', v_final,
    'revision', v_next_rev
  );
end;
$$;

-- 5g. Submit genuine online leaderboard entry (built-in pg_catalog.sha256)
create or replace function public.gw_submit_leaderboard_score(
  p_id text,
  p_game_id text,
  p_level_id text,
  p_level_name text,
  p_mode text,
  p_timelines_used integer,
  p_time_seconds numeric,
  p_stars integer,
  p_no_conflicts boolean default false,
  p_score integer default null,
  p_date_key text default null,
  p_recorded_at bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_entry_id text;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_game_id !~ '^[a-z0-9][a-z0-9_-]{1,39}$' then raise exception 'Invalid game ID'; end if;

  perform public.gw_ensure_profile(p_game_id);

  v_entry_id := 'glb_' || substr(
    encode(pg_catalog.sha256(convert_to(v_uid::text || ':' || coalesce(p_id, ''), 'UTF8')), 'hex'),
    1,
    24
  );

  insert into public.gw_leaderboard_entries (
    id, game_id, user_id, level_id, level_name, mode,
    timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at
  ) values (
    v_entry_id,
    p_game_id,
    v_uid,
    left(trim(p_level_id), 80),
    left(trim(p_level_name), 120),
    p_mode,
    p_timelines_used,
    round(p_time_seconds, 2),
    p_stars,
    coalesce(p_no_conflicts, false),
    p_score,
    case when p_date_key is not null and p_date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then p_date_key else null end,
    coalesce(p_recorded_at, (extract(epoch from now()) * 1000)::bigint)
  )
  on conflict (id) do nothing;

  return jsonb_build_object('ok', true, 'id', v_entry_id);
end;
$$;

-- 5h. Fetch genuine global or personal rankings (never exposes player emails)
create or replace function public.gw_get_global_leaderboard(
  p_game_id text default 'afterimage',
  p_level_id text default null,
  p_mode text default null,
  p_scope text default 'global',
  p_limit integer default 50
)
returns table (
  rank bigint,
  id text,
  user_id uuid,
  display_name text,
  avatar_url text,
  avatar_color text,
  level_id text,
  level_name text,
  mode text,
  timelines_used integer,
  time_seconds numeric,
  stars integer,
  no_conflicts boolean,
  score integer,
  date_key text,
  recorded_at bigint,
  is_current_user boolean
)
language sql
security definer
set search_path = public
as $$
  with filtered as (
    select
      e.*,
      p.display_name,
      p.avatar_url,
      p.avatar_color,
      (select auth.uid()) is not null and e.user_id = (select auth.uid()) as is_current_user,
      row_number() over (
        partition by e.user_id, e.level_id, e.mode
        order by e.timelines_used asc, e.time_seconds asc, e.recorded_at asc
      ) as rn
    from public.gw_leaderboard_entries e
    join public.gw_profiles p on p.id = e.user_id
    where e.game_id = p_game_id
      and (p_level_id is null or p_level_id = '' or p_level_id = 'all' or e.level_id = p_level_id)
      and (p_mode is null or p_mode = '' or p_mode = 'all' or e.mode = p_mode)
      and (p_scope <> 'personal' or ((select auth.uid()) is not null and e.user_id = (select auth.uid())))
  )
  select
    row_number() over (order by f.timelines_used asc, f.time_seconds asc, f.recorded_at asc) as rank,
    f.id,
    f.user_id,
    f.display_name,
    f.avatar_url,
    f.avatar_color,
    f.level_id,
    f.level_name,
    f.mode,
    f.timelines_used,
    f.time_seconds,
    f.stars,
    f.no_conflicts,
    f.score,
    f.date_key,
    f.recorded_at,
    f.is_current_user
  from filtered f
  where (p_scope = 'personal' or f.rn = 1)
  order by f.timelines_used asc, f.time_seconds asc, f.recorded_at asc
  limit least(100, greatest(1, coalesce(p_limit, 50)));
$$;

-- =============================================================================
-- 6. EXPLICIT DATA API ACCESS GRANTS
--    Required because automatic API access for new tables is DISABLED.
--    Write privileges (INSERT/UPDATE/DELETE) stay REVOKED on all tables.
-- =============================================================================

grant usage on schema public to anon, authenticated;

-- Revoke all default table privileges first for least-privilege safety
revoke all on table
  public.gw_games,
  public.gw_profiles,
  public.gw_wallet_ledger,
  public.gw_game_saves,
  public.gw_guest_migrations,
  public.gw_cosmetic_catalog,
  public.gw_achievement_catalog,
  public.gw_leaderboard_entries
from public, anon, authenticated;

-- Public read-only tables (safe catalogs + non-PII leaderboard entries)
grant select on table
  public.gw_games,
  public.gw_cosmetic_catalog,
  public.gw_achievement_catalog,
  public.gw_leaderboard_entries
to anon, authenticated;

-- Authenticated owner-only read tables (protected by RLS policies above)
grant select on table
  public.gw_profiles,
  public.gw_wallet_ledger,
  public.gw_game_saves,
  public.gw_guest_migrations
to authenticated;

-- Keep internal helpers & trigger functions completely unexposed to the API
revoke all on function public.gw_safe_int(text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.gw_safe_num(text, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.gw_merge_afterimage_save(jsonb, jsonb, integer, jsonb) from public, anon, authenticated;
revoke all on function public.gw_handle_new_user() from public, anon, authenticated;
revoke all on function public.gw_handle_user_email_update() from public, anon, authenticated;

-- Explicit EXECUTE grants for client-facing RPC functions
revoke all on function public.gw_ensure_profile(text) from public, anon, authenticated;
grant execute on function public.gw_ensure_profile(text) to authenticated;

revoke all on function public.gw_update_profile(text, text, text) from public, anon, authenticated;
grant execute on function public.gw_update_profile(text, text, text) to authenticated;

revoke all on function public.gw_claim_reward(text, text, text, text, integer, boolean, integer) from public, anon, authenticated;
grant execute on function public.gw_claim_reward(text, text, text, text, integer, boolean, integer) to authenticated;

revoke all on function public.gw_purchase_cosmetic(text, text, boolean) from public, anon, authenticated;
grant execute on function public.gw_purchase_cosmetic(text, text, boolean) to authenticated;

revoke all on function public.gw_sync_game_save(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.gw_sync_game_save(text, jsonb, integer) to authenticated;

revoke all on function public.gw_migrate_guest_progress(text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.gw_migrate_guest_progress(text, text, jsonb, jsonb) to authenticated;

revoke all on function public.gw_submit_leaderboard_score(text, text, text, text, text, integer, numeric, integer, boolean, integer, text, bigint) from public, anon, authenticated;
grant execute on function public.gw_submit_leaderboard_score(text, text, text, text, text, integer, numeric, integer, boolean, integer, text, bigint) to authenticated;

revoke all on function public.gw_get_global_leaderboard(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.gw_get_global_leaderboard(text, text, text, text, integer) to anon, authenticated;

commit;

-- Notify Supabase PostgREST Data API to refresh its schema cache immediately
notify pgrst, 'reload schema';
