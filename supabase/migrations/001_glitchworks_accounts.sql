-- =============================================================================
-- GlitchWorks Universal Account, Cloud Sync, Wallet Ledger & Global Leaderboard
-- PostgreSQL / Supabase Migration (Free-Tier Compatible, Multi-Game Ready)
--
-- Paste this entire file once into the Supabase SQL Editor and click "Run".
-- Zero manual table creation or extra backend code required.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Universal Game Registry (future GlitchWorks titles register here)
create table if not exists public.gw_games (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name text not null,
  created_at timestamptz not null default now()
);

insert into public.gw_games (id, name)
values ('afterimage', 'AFTERIMAGE')
on conflict (id) do nothing;

-- 2. Universal GlitchWorks Player Profile & GlitchCoin Wallet
--    Shared across AFTERIMAGE and all future GlitchWorks games.
create table if not exists public.gw_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null check (char_length(display_name) between 2 and 32),
  avatar_url text,
  avatar_color text not null default '#22D3EE' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  wallet_balance integer not null default 0 check (wallet_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Immutable Server-Controlled GlitchCoin Wallet Ledger
create table if not exists public.gw_wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  delta integer not null,
  balance_after integer not null check (balance_after >= 0),
  reason text not null,
  ref_id text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists idx_gw_wallet_ledger_user on public.gw_wallet_ledger (user_id, created_at desc);

-- 4. Per-Game Versioned Cloud Saves (optimistic revision + monotonic merge)
create table if not exists public.gw_game_saves (
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  revision integer not null default 1 check (revision >= 1),
  save_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- 5. Idempotent Guest Migration Audit Table (prevents duplicate currency imports)
create table if not exists public.gw_guest_migrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  game_id text not null references public.gw_games (id),
  migration_key text not null,
  coins_granted integer not null default 0,
  chambers_merged integer not null default 0,
  achievements_merged integer not null default 0,
  cosmetics_merged integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, game_id, migration_key)
);

-- 6. Authoritative Cosmetic Price & Achievement Catalogs (server-controlled)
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
on conflict (game_id, item_id) do update set price = excluded.price, slot = excluded.slot;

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
on conflict (game_id, achievement_id) do update set coins = excluded.coins, xp = excluded.xp;

-- 7. Genuine Online Global Leaderboards (registered players only)
create table if not exists public.gw_leaderboard_entries (
  id text primary key,
  game_id text not null references public.gw_games (id),
  user_id uuid not null references public.gw_profiles (id) on delete cascade,
  level_id text not null,
  level_name text not null,
  mode text not null check (mode in ('campaign', 'daily', 'speedrun', 'paradox', 'sandbox', 'infinite', 'custom', 'replay')),
  timelines_used integer not null check (timelines_used between 1 and 200),
  time_seconds numeric(8, 2) not null check (time_seconds > 0.05 and time_seconds <= 3600),
  stars integer not null check (stars between 1 and 3),
  no_conflicts boolean not null default false,
  score integer,
  date_key text,
  recorded_at bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_gw_lb_rank on public.gw_leaderboard_entries (game_id, level_id, mode, timelines_used asc, time_seconds asc);
create index if not exists idx_gw_lb_user on public.gw_leaderboard_entries (user_id, game_id, recorded_at desc);

-- =============================================================================
-- Row-Level Security (Strict Server-Controlled Wallet Integrity)
-- Clients can NEVER directly update wallet_balance or insert ledger rows!
-- =============================================================================
alter table public.gw_games enable row level security;
alter table public.gw_profiles enable row level security;
alter table public.gw_wallet_ledger enable row level security;
alter table public.gw_game_saves enable row level security;
alter table public.gw_guest_migrations enable row level security;
alter table public.gw_leaderboard_entries enable row level security;
alter table public.gw_cosmetic_catalog enable row level security;
alter table public.gw_achievement_catalog enable row level security;

drop policy if exists "gw_games_read" on public.gw_games;
create policy "gw_games_read" on public.gw_games for select using (true);

drop policy if exists "gw_catalog_cos_read" on public.gw_cosmetic_catalog;
create policy "gw_catalog_cos_read" on public.gw_cosmetic_catalog for select using (true);

drop policy if exists "gw_catalog_ach_read" on public.gw_achievement_catalog;
create policy "gw_catalog_ach_read" on public.gw_achievement_catalog for select using (true);

drop policy if exists "gw_profiles_read_own" on public.gw_profiles;
create policy "gw_profiles_read_own" on public.gw_profiles for select using (auth.uid() = id);

drop policy if exists "gw_ledger_read_own" on public.gw_wallet_ledger;
create policy "gw_ledger_read_own" on public.gw_wallet_ledger for select using (auth.uid() = user_id);

drop policy if exists "gw_saves_read_own" on public.gw_game_saves;
create policy "gw_saves_read_own" on public.gw_game_saves for select using (auth.uid() = user_id);

drop policy if exists "gw_migrations_read_own" on public.gw_guest_migrations;
create policy "gw_migrations_read_own" on public.gw_guest_migrations for select using (auth.uid() = user_id);

drop policy if exists "gw_lb_read_public" on public.gw_leaderboard_entries;
create policy "gw_lb_read_public" on public.gw_leaderboard_entries for select using (true);

-- Auto-create GlitchWorks profile when a new Supabase Auth user signs up (Email or Google)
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
  v_name := trim(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, 'player'), '@', 1)
  ));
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

-- =============================================================================
-- Atomic Server-Controlled RPC Functions
-- =============================================================================

-- Safe profile update (never allows wallet_balance edits)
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

  return v_row;
end;
$$;

-- Server-controlled idempotent reward grant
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
  v_first_clear boolean;
  v_extra_stars integer;
  v_tx_id uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;

  select wallet_balance into v_balance
  from public.gw_profiles where id = v_uid for update;

  if not found then raise exception 'Profile not found'; end if;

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
    select save_data into v_save
    from public.gw_game_saves where user_id = v_uid and game_id = p_game_id;
    v_prev_rec := coalesce(v_save -> 'levelProgress' -> p_ref_id, '{}'::jsonb);
    v_first_clear := not coalesce((v_prev_rec ->> 'completed')::boolean, false);
    v_extra_stars := greatest(0, least(3, greatest(1, p_stars)) - coalesce((v_prev_rec ->> 'stars')::integer, 0));
    v_delta := (case when v_first_clear then 75 else 25 end)
      + (v_extra_stars * 25)
      + (case when p_no_conflicts then 15 else 0 end);
    v_idem := format('u:%s:%s:%s', v_uid, p_game_id, left(p_idempotency_key, 120));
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
  update public.gw_profiles set wallet_balance = v_next_balance, updated_at = now() where id = v_uid;

  insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
  values (v_uid, p_game_id, v_delta, v_next_balance, v_reason, p_ref_id, v_idem)
  returning id into v_tx_id;

  return jsonb_build_object(
    'duplicate', false,
    'granted', v_delta,
    'walletBalance', v_next_balance,
    'transactionId', v_tx_id
  );
end;
$$;

-- Server-controlled atomic cosmetic purchase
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

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_save, v_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  v_owned := coalesce(v_save -> 'ownedCosmetics', '["skin_original","pal_spectrum","trail_ribbon","reset_cyan","mat_scan","badge_echo","title_subject"]'::jsonb);

  if v_owned ? p_item_id then
    return jsonb_build_object(
      'ok', true,
      'alreadyOwned', true,
      'walletBalance', v_balance,
      'save', jsonb_set(v_save, '{glitchCoins}', to_jsonb(v_balance)),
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
    v_equipped := coalesce(v_save -> 'equipped', '{}'::jsonb);
    v_equipped := jsonb_set(v_equipped, array[v_slot], to_jsonb(p_item_id), true);
    v_save := jsonb_set(v_save, '{equipped}', v_equipped, true);
  end if;
  v_save := jsonb_set(v_save, '{glitchCoins}', to_jsonb(v_next_balance), true);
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

-- Versioned save sync (always preserves server-owned cosmetics and wallet_balance)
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

  insert into public.gw_games (id, name) values (p_game_id, upper(p_game_id)) on conflict do nothing;

  select wallet_balance into v_balance from public.gw_profiles where id = v_uid;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_cur_save, v_cur_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  if p_base_revision > 0 and p_base_revision < v_cur_rev then
    v_merged := true;
  end if;

  -- Preserve authoritative ownedCosmetics (never grant unpaid cosmetics via save sync)
  select coalesce(jsonb_agg(distinct val), '["skin_original","pal_spectrum","trail_ribbon","reset_cyan","mat_scan","badge_echo","title_subject"]'::jsonb)
  into v_owned
  from (
    select jsonb_array_elements_text(coalesce(v_cur_save -> 'ownedCosmetics', '[]'::jsonb)) as val
    union
    select item_id as val from public.gw_cosmetic_catalog where game_id = p_game_id and price = 0
  ) s;

  v_final := p_save_data;
  v_final := jsonb_set(v_final, '{glitchCoins}', to_jsonb(v_balance), true);
  v_final := jsonb_set(v_final, '{ownedCosmetics}', v_owned, true);
  v_final := jsonb_set(v_final, '{xp}', to_jsonb(greatest(
    coalesce((v_cur_save ->> 'xp')::integer, 0),
    coalesce((p_save_data ->> 'xp')::integer, 0)
  )), true);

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

-- Idempotent server-validated guest progress migration (zero duplicate coins)
create or replace function public.gw_migrate_guest_progress(
  p_game_id text,
  p_migration_key text,
  p_guest_save jsonb,
  p_merged_save jsonb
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
  v_declared integer := greatest(0, coalesce((p_guest_save ->> 'glitchCoins')::integer, 0));
  v_grant integer := 0;
  v_lvl_key text;
  v_grec jsonb;
  v_crec jsonb;
  v_ach_key text;
  v_ach_coins integer;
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

  select wallet_balance into v_balance from public.gw_profiles where id = v_uid for update;

  insert into public.gw_game_saves (user_id, game_id, revision, save_data)
  values (v_uid, p_game_id, 1, '{}'::jsonb)
  on conflict (user_id, game_id) do nothing;

  select save_data, revision into v_cur_save, v_cur_rev
  from public.gw_game_saves where user_id = v_uid and game_id = p_game_id for update;

  if exists (
    select 1 from public.gw_guest_migrations
    where user_id = v_uid and game_id = p_game_id and migration_key = p_migration_key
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

  -- Sum eligible earnings strictly from newly transferred completed chambers
  for v_lvl_key, v_grec in
    select key, value from jsonb_each(coalesce(p_guest_save -> 'levelProgress', '{}'::jsonb))
  loop
    v_crec := coalesce(v_cur_save -> 'levelProgress' -> v_lvl_key, '{}'::jsonb);
    if coalesce((v_grec ->> 'completed')::boolean, false)
       and not coalesce((v_crec ->> 'completed')::boolean, false) then
      v_chambers := v_chambers + 1;
      v_max_coins := v_max_coins
        + 75
        + least(3, greatest(0, coalesce((v_grec ->> 'stars')::integer, 0))) * 25
        + (case when coalesce((v_grec ->> 'noConflictClear')::boolean, false) then 15 else 0 end)
        + least(20, greatest(0, coalesce((v_grec ->> 'completions')::integer, 1) - 1)) * 40;
    elsif coalesce((v_grec ->> 'completed')::boolean, false) then
      v_max_coins := v_max_coins
        + greatest(0, least(3, coalesce((v_grec ->> 'stars')::integer, 0)) - coalesce((v_crec ->> 'stars')::integer, 0)) * 25;
    end if;
  end loop;

  -- Sum eligible achievement bonuses for newly unlocked valid achievements
  for v_ach_key in
    select key from jsonb_each(coalesce(p_guest_save -> 'unlockedAchievements', '{}'::jsonb))
  loop
    if not (coalesce(v_cur_save -> 'unlockedAchievements', '{}'::jsonb) ? v_ach_key) then
      select coins into v_ach_coins from public.gw_achievement_catalog
      where game_id = p_game_id and achievement_id = v_ach_key;
      if found then
        v_achs := v_achs + 1;
        v_max_coins := v_max_coins + v_ach_coins;
      end if;
    end if;
  end loop;

  -- Terminals & infinite tiers
  v_max_coins := v_max_coins + (
    select count(*)::integer * 25
    from jsonb_array_elements_text(coalesce(p_guest_save -> 'stats' -> 'terminalsDiscovered', '[]'::jsonb)) t
    where not (coalesce(v_cur_save -> 'stats' -> 'terminalsDiscovered', '[]'::jsonb) ? t)
  );
  v_max_coins := v_max_coins + greatest(
    0,
    least(50, greatest(1, coalesce((p_guest_save -> 'stats' ->> 'bestInfiniteTier')::integer, 1)))
    - greatest(1, coalesce((v_cur_save -> 'stats' ->> 'bestInfiniteTier')::integer, 1))
  ) * 50;

  -- Approve guest cosmetics strictly within earned coin cap
  select array_agg(distinct x) into v_owned_arr
  from (
    select jsonb_array_elements_text(coalesce(v_cur_save -> 'ownedCosmetics', '[]'::jsonb)) as x
    union
    select item_id as x from public.gw_cosmetic_catalog where game_id = p_game_id and price = 0
  ) s;

  for v_item in
    select jsonb_array_elements_text(coalesce(p_guest_save -> 'ownedCosmetics', '[]'::jsonb))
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
    update public.gw_profiles set wallet_balance = v_next_balance, updated_at = now() where id = v_uid;
    insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
    values (
      v_uid, p_game_id, v_grant, v_next_balance,
      'guest_migration', p_migration_key,
      format('mig:%s:%s:%s', v_uid, p_game_id, p_migration_key)
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Lock migrated achievements so they cannot be claimed a second time via gw_claim_reward
  for v_ach_key in
    select key from jsonb_each(coalesce(p_guest_save -> 'unlockedAchievements', '{}'::jsonb))
  loop
    insert into public.gw_wallet_ledger (user_id, game_id, delta, balance_after, reason, ref_id, idempotency_key)
    values (v_uid, p_game_id, 0, v_next_balance, 'migrated_achievement_lock', v_ach_key, format('ach:%s:%s:%s', v_uid, p_game_id, v_ach_key))
    on conflict (idempotency_key) do nothing;
  end loop;

  v_final := jsonb_set(p_merged_save, '{glitchCoins}', to_jsonb(v_next_balance), true);
  v_final := jsonb_set(v_final, '{ownedCosmetics}', to_jsonb(v_owned_arr), true);
  v_next_rev := v_cur_rev + 1;

  update public.gw_game_saves
  set save_data = v_final, revision = v_next_rev, updated_at = now()
  where user_id = v_uid and game_id = p_game_id;

  insert into public.gw_guest_migrations (
    user_id, game_id, migration_key, coins_granted, chambers_merged, achievements_merged, cosmetics_merged
  ) values (
    v_uid, p_game_id, p_migration_key, v_grant, v_chambers, v_achs, v_cos_count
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

-- Submit genuine online leaderboard entry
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
  v_entry_id := 'glb_' || substr(encode(digest(v_uid::text || ':' || p_id, 'sha256'), 'hex'), 1, 24);

  insert into public.gw_leaderboard_entries (
    id, game_id, user_id, level_id, level_name, mode,
    timelines_used, time_seconds, stars, no_conflicts, score, date_key, recorded_at
  ) values (
    v_entry_id, p_game_id, v_uid, left(p_level_id, 80), left(p_level_name, 120), p_mode,
    p_timelines_used, round(p_time_seconds, 2), p_stars, p_no_conflicts, p_score, p_date_key,
    coalesce(p_recorded_at, (extract(epoch from now()) * 1000)::bigint)
  )
  on conflict (id) do nothing;

  return jsonb_build_object('ok', true, 'id', v_entry_id);
end;
$$;

-- Fetch genuine public global rankings (best run per registered player per chamber/mode)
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
      (auth.uid() is not null and e.user_id = auth.uid()) as is_current_user,
      row_number() over (
        partition by e.user_id, e.level_id, e.mode
        order by e.timelines_used asc, e.time_seconds asc, e.recorded_at asc
      ) as rn
    from public.gw_leaderboard_entries e
    join public.gw_profiles p on p.id = e.user_id
    where e.game_id = p_game_id
      and (p_level_id is null or p_level_id = '' or p_level_id = 'all' or e.level_id = p_level_id)
      and (p_mode is null or p_mode = '' or p_mode = 'all' or e.mode = p_mode)
      and (p_scope <> 'personal' or (auth.uid() is not null and e.user_id = auth.uid()))
  )
  select
    row_number() over (order by f.timelines_used asc, f.time_seconds asc, f.recorded_at asc) as rank,
    f.id, f.user_id, f.display_name, f.avatar_url, f.avatar_color,
    f.level_id, f.level_name, f.mode, f.timelines_used, f.time_seconds,
    f.stars, f.no_conflicts, f.score, f.date_key, f.recorded_at, f.is_current_user
  from filtered f
  where (p_scope = 'personal' or f.rn = 1)
  order by f.timelines_used asc, f.time_seconds asc, f.recorded_at asc
  limit least(100, greatest(1, coalesce(p_limit, 50)));
$$;

grant execute on function public.gw_update_profile to authenticated;
grant execute on function public.gw_claim_reward to authenticated;
grant execute on function public.gw_purchase_cosmetic to authenticated;
grant execute on function public.gw_sync_game_save to authenticated;
grant execute on function public.gw_migrate_guest_progress to authenticated;
grant execute on function public.gw_submit_leaderboard_score to authenticated;
grant execute on function public.gw_get_global_leaderboard to anon, authenticated;
