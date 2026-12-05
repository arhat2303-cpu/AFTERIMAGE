import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { GameMode, LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import { createDefaultSaveData, sanitizeSaveData } from '@/storage/saveSystem';
import {
  GLITCHWORKS_GAME_ID,
  type AuthBackendConfig,
  type CloudAccountProvider,
  type GlobalLeaderboardEntry,
  type GlitchWorksUser,
  type GuestMigrationResult,
  type PurchaseResult,
  type RewardRequest,
  type RewardResult,
  type SaveSyncResult,
  type SessionPayload,
  type WalletTransaction,
} from './glitchworksTypes';
import { mergeSaveData } from './saveMerge';

interface ProfileRow {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  avatar_color: string;
  wallet_balance: number;
  created_at: string;
  updated_at: string;
}

function mapProfile(row: ProfileRow, authUser: User | null): GlitchWorksUser {
  const providers = Array.isArray(authUser?.app_metadata?.providers)
    ? (authUser?.app_metadata?.providers as string[])
    : [];
  return {
    id: row.id,
    email: row.email || authUser?.email || '',
    displayName: row.display_name,
    avatarUrl: row.avatar_url || null,
    avatarColor: row.avatar_color || '#22D3EE',
    hasPassword: providers.includes('email') || authUser?.app_metadata?.provider === 'email',
    googleLinked: providers.includes('google') || authUser?.app_metadata?.provider === 'google',
    walletBalance: Number(row.wallet_balance) || 0,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

/**
 * Production Supabase Auth + PostgreSQL provider for static Netlify deployments.
 * Activated automatically whenever VITE_SUPABASE_URL and
 * VITE_SUPABASE_PUBLISHABLE_KEY (or legacy VITE_SUPABASE_ANON_KEY) are set.
 * All GlitchCoin mutations execute through atomic SECURITY DEFINER PostgreSQL RPCs
 * with explicit least-privilege Data API grants and Row Level Security.
 */
export class SupabaseCloudProvider implements CloudAccountProvider {
  readonly kind = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(url: string, publishableKey: string) {
    this.client = createClient(url, publishableKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'glitchworks_supabase_auth_v1',
      },
    });
  }

  async getConfig(): Promise<AuthBackendConfig> {
    return {
      provider: 'supabase',
      available: true,
      emailAuthEnabled: true,
      googleOAuthEnabled: true,
      passwordResetEmailEnabled: true,
      gameId: GLITCHWORKS_GAME_ID,
    };
  }

  private async loadProfileAndSave(
    authUser: User,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<{ user: GlitchWorksUser; save: SaveData; revision: number; updatedAt: number }> {
    let { data: profile, error: pErr } = await this.client
      .from('gw_profiles')
      .select('id, email, display_name, avatar_url, avatar_color, wallet_balance, created_at, updated_at')
      .eq('id', authUser.id)
      .maybeSingle<ProfileRow>();

    // Auto-bootstrap profile if user registered before supabase/setup.sql was run
    if (!profile && !pErr) {
      const ensured = await this.client.rpc('gw_ensure_profile', { p_game_id: gameId });
      if (ensured.error || !ensured.data) {
        throw new Error(
          ensured.error?.message ||
            'GlitchWorks database schema is not initialized yet. Please run supabase/setup.sql in your Supabase SQL Editor.'
        );
      }
      profile = ensured.data as ProfileRow;
    }

    if (pErr || !profile) {
      const raw = pErr?.message || '';
      const hint =
        /permission denied|does not exist|schema cache/i.test(raw)
          ? ' Please execute supabase/setup.sql in your Supabase SQL Editor (includes explicit Data API grants & RLS policies).'
          : '';
      throw new Error((raw || 'Unable to load GlitchWorks profile.') + hint);
    }

    const { data: saveRow, error: sErr } = await this.client
      .from('gw_game_saves')
      .select('revision, save_data, updated_at')
      .eq('user_id', authUser.id)
      .eq('game_id', gameId)
      .maybeSingle<{ revision: number; save_data: unknown; updated_at: string }>();

    if (sErr) {
      throw new Error(sErr.message);
    }

    const sanitized = sanitizeSaveData(
      saveRow?.save_data && Object.keys(saveRow.save_data as object).length > 0
        ? saveRow.save_data
        : createDefaultSaveData()
    );
    sanitized.glitchCoins = Number(profile.wallet_balance) || 0;

    return {
      user: mapProfile(profile, authUser),
      save: sanitized,
      revision: Number(saveRow?.revision) || 1,
      updatedAt: saveRow?.updated_at ? Date.parse(saveRow.updated_at) : Date.now(),
    };
  }

  async getSession(gameId = GLITCHWORKS_GAME_ID): Promise<SessionPayload> {
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session?.user) {
      return { authenticated: false, user: null, save: null, revision: 0 };
    }
    const loaded = await this.loadProfileAndSave(data.session.user, gameId);
    return {
      authenticated: true,
      user: loaded.user,
      save: loaded.save,
      revision: loaded.revision,
      updatedAt: loaded.updatedAt,
    };
  }

  async signUpWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<SessionPayload> {
    const { data, error } = await this.client.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        data: { display_name: input.displayName.trim().slice(0, 32) },
        emailRedirectTo: `${window.location.origin}/`,
      },
    });
    if (error) throw new Error(error.message);

    // If email confirmation is enabled in Supabase project settings, session is null until confirmed
    if (!data.session?.user) {
      return {
        authenticated: false,
        user: null,
        save: null,
        revision: 0,
        needsEmailConfirmation: true,
        message:
          'Account created! Please check your email inbox and click the confirmation link to complete sign-in.',
      };
    }

    const loaded = await this.loadProfileAndSave(data.session.user, GLITCHWORKS_GAME_ID);
    return {
      authenticated: true,
      user: loaded.user,
      save: loaded.save,
      revision: loaded.revision,
      updatedAt: loaded.updatedAt,
    };
  }

  async signInWithEmail(input: { email: string; password: string }): Promise<SessionPayload> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: input.email.trim().toLowerCase(),
      password: input.password,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Invalid email or password.');
    }
    const loaded = await this.loadProfileAndSave(data.user, GLITCHWORKS_GAME_ID);
    return {
      authenticated: true,
      user: loaded.user,
      save: loaded.save,
      revision: loaded.revision,
      updatedAt: loaded.updatedAt,
    };
  }

  async startGoogleSignIn(): Promise<{ redirected: boolean; message?: string }> {
    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      const msg = /provider is not enabled|unsupported provider/i.test(error.message)
        ? 'Google Sign-In is not enabled in Supabase yet. Enable Google under Authentication → Providers in your Supabase dashboard.'
        : error.message;
      return { redirected: false, message: msg };
    }
    return { redirected: true };
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) throw new Error(error.message);
  }

  async requestPasswordReset(email: string): Promise<{
    sent: boolean;
    emailDeliveryConfigured: boolean;
    message: string;
  }> {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/?gw_recovery=1`,
    });
    if (error) throw new Error(error.message);
    return {
      sent: true,
      emailDeliveryConfigured: true,
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  async completePasswordReset(input: { token?: string; newPassword: string }): Promise<{ message: string }> {
    const { error } = await this.client.auth.updateUser({ password: input.newPassword });
    if (error) throw new Error(error.message);
    return { message: 'Password updated successfully.' };
  }

  async updateProfile(patch: {
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }): Promise<GlitchWorksUser> {
    const { data, error } = await this.client.rpc('gw_update_profile', {
      p_display_name: patch.displayName ?? null,
      p_avatar_color: patch.avatarColor ?? null,
      p_avatar_url: patch.avatarUrl === undefined ? null : patch.avatarUrl ?? '',
    });
    if (error || !data) throw new Error(error?.message || 'Unable to update profile.');
    const { data: userData } = await this.client.auth.getUser();
    return mapProfile(data as ProfileRow, userData.user);
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const { data: userData } = await this.client.auth.getUser();
    const authUser = userData.user;
    const email = authUser?.email;
    const providers = Array.isArray(authUser?.app_metadata?.providers)
      ? (authUser.app_metadata.providers as string[])
      : [];
    const hasEmailProvider =
      providers.includes('email') || authUser?.app_metadata?.provider === 'email';

    if (hasEmailProvider && email) {
      if (!input.currentPassword) {
        throw new Error('Please enter your current password.');
      }
      const verify = await this.client.auth.signInWithPassword({
        email,
        password: input.currentPassword,
      });
      if (verify.error) throw new Error('Current password is incorrect.');
    }
    const { error } = await this.client.auth.updateUser({ password: input.newPassword });
    if (error) throw new Error(error.message);
    return { message: 'Password updated successfully.' };
  }

  async getWalletLedger(limit = 25): Promise<{ walletBalance: number; transactions: WalletTransaction[] }> {
    const { data: userData } = await this.client.auth.getUser();
    if (!userData.user) throw new Error('Authentication required.');
    const [{ data: profile }, { data: rows, error }] = await Promise.all([
      this.client.from('gw_profiles').select('wallet_balance').eq('id', userData.user.id).single(),
      this.client
        .from('gw_wallet_ledger')
        .select('id, game_id, delta, balance_after, reason, ref_id, created_at')
        .eq('user_id', userData.user.id)
        .neq('delta', 0)
        .order('created_at', { ascending: false })
        .limit(limit),
    ]);
    if (error) throw new Error(error.message);
    return {
      walletBalance: Number(profile?.wallet_balance) || 0,
      transactions: (rows ?? []).map((r) => ({
        id: String(r.id),
        gameId: String(r.game_id),
        delta: Number(r.delta),
        balanceAfter: Number(r.balance_after),
        reason: String(r.reason),
        refId: r.ref_id ? String(r.ref_id) : null,
        createdAt: Date.parse(String(r.created_at)) || Date.now(),
      })),
    };
  }

  async claimReward(req: RewardRequest, gameId = GLITCHWORKS_GAME_ID): Promise<RewardResult> {
    const { data, error } = await this.client.rpc('gw_claim_reward', {
      p_game_id: gameId,
      p_kind: req.kind,
      p_ref_id: req.refId,
      p_idempotency_key: req.idempotencyKey,
      p_stars: req.stars ?? 1,
      p_no_conflicts: Boolean(req.noConflicts),
      p_tier: req.tier ?? 1,
    });
    if (error || !data) throw new Error(error?.message || 'Reward claim failed.');
    const r = data as Record<string, unknown>;
    return {
      duplicate: Boolean(r.duplicate),
      granted: Number(r.granted) || 0,
      walletBalance: Number(r.walletBalance) || 0,
      transactionId: r.transactionId ? String(r.transactionId) : undefined,
    };
  }

  async purchaseCosmetic(
    itemId: string,
    equip = true,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<PurchaseResult> {
    const { data, error } = await this.client.rpc('gw_purchase_cosmetic', {
      p_game_id: gameId,
      p_item_id: itemId,
      p_equip: equip,
    });
    if (error || !data) throw new Error(error?.message || 'Purchase failed.');
    const r = data as Record<string, unknown>;
    if (!r.ok) {
      return {
        ok: false,
        code: r.code === 'INSUFFICIENT_FUNDS' ? 'INSUFFICIENT_FUNDS' : 'ERROR',
        walletBalance: Number(r.walletBalance) || 0,
        error: 'Insufficient GlitchCoins.',
      };
    }
    return {
      ok: true,
      alreadyOwned: Boolean(r.alreadyOwned),
      pricePaid: r.pricePaid !== undefined ? Number(r.pricePaid) : undefined,
      walletBalance: Number(r.walletBalance) || 0,
      save: r.save ? sanitizeSaveData(r.save) : undefined,
      revision: Number(r.revision) || 1,
    };
  }

  async fetchSave(gameId = GLITCHWORKS_GAME_ID): Promise<SaveSyncResult> {
    const { data: userData } = await this.client.auth.getUser();
    if (!userData.user) throw new Error('Authentication required.');
    const loaded = await this.loadProfileAndSave(userData.user, gameId);
    return {
      gameId,
      save: loaded.save,
      revision: loaded.revision,
      walletBalance: loaded.user.walletBalance,
      merged: false,
      updatedAt: loaded.updatedAt,
    };
  }

  async syncSave(
    save: SaveData,
    baseRevision: number,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<SaveSyncResult> {
    // Pull latest cloud snapshot first to perform monotonic client+server merge so stale devices never regress progress
    const latest = await this.fetchSave(gameId);
    const mergedSave = mergeSaveData(latest.save, save, {
      authoritativeWalletBalance: latest.walletBalance,
      allowIncomingCosmetics: false,
    });

    const { data, error } = await this.client.rpc('gw_sync_game_save', {
      p_game_id: gameId,
      p_save_data: mergedSave,
      p_base_revision: baseRevision,
    });
    if (error || !data) throw new Error(error?.message || 'Cloud sync failed.');
    const r = data as Record<string, unknown>;
    return {
      gameId,
      save: sanitizeSaveData(r.save),
      revision: Number(r.revision) || latest.revision + 1,
      walletBalance: Number(r.walletBalance) || latest.walletBalance,
      merged: Boolean(r.merged || (baseRevision > 0 && baseRevision < latest.revision)),
      updatedAt: Date.now(),
    };
  }

  async migrateGuestProgress(
    guestSave: SaveData,
    cloudSave: SaveData,
    migrationKey: string,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<GuestMigrationResult> {
    const mergedPreview = mergeSaveData(cloudSave, guestSave, {
      allowIncomingCosmetics: true,
    });
    const { data, error } = await this.client.rpc('gw_migrate_guest_progress', {
      p_game_id: gameId,
      p_migration_key: migrationKey,
      p_guest_save: guestSave,
      p_merged_save: mergedPreview,
    });
    if (error || !data) throw new Error(error?.message || 'Guest migration failed.');
    const r = data as Record<string, unknown>;

    // Also submit authentic guest bests to the online leaderboard (idempotent on entry id)
    if (!r.alreadyMigrated && guestSave.leaderboard.length > 0) {
      for (const entry of guestSave.leaderboard.slice(0, 30)) {
        await this.submitLeaderboardScore(entry, gameId).catch(() => undefined);
      }
    }

    return {
      alreadyMigrated: Boolean(r.alreadyMigrated),
      coinsGranted: Number(r.coinsGranted) || 0,
      chambersMerged: Number(r.chambersMerged) || 0,
      achievementsMerged: Number(r.achievementsMerged) || 0,
      cosmeticsMerged: Number(r.cosmeticsMerged) || 0,
      walletBalance: Number(r.walletBalance) || 0,
      save: sanitizeSaveData(r.save),
      revision: Number(r.revision) || 1,
    };
  }

  async submitLeaderboardScore(
    entry: LocalLeaderboardEntry,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<void> {
    const { error } = await this.client.rpc('gw_submit_leaderboard_score', {
      p_id: entry.id,
      p_game_id: gameId,
      p_level_id: entry.levelId,
      p_level_name: entry.levelName,
      p_mode: entry.mode,
      p_timelines_used: entry.timelinesUsed,
      p_time_seconds: entry.timeSeconds,
      p_stars: entry.stars,
      p_no_conflicts: entry.noConflicts,
      p_score: entry.score ?? null,
      p_date_key: entry.dateKey ?? null,
      p_recorded_at: entry.recordedAt,
    });
    if (error) throw new Error(error.message);
  }

  async getGlobalLeaderboard(query: {
    gameId?: string;
    levelId?: string;
    mode?: string;
    scope?: 'global' | 'personal';
    limit?: number;
  }): Promise<GlobalLeaderboardEntry[]> {
    const { data, error } = await this.client.rpc('gw_get_global_leaderboard', {
      p_game_id: query.gameId || GLITCHWORKS_GAME_ID,
      p_level_id: query.levelId && query.levelId !== 'all' ? query.levelId : null,
      p_mode: query.mode && query.mode !== 'all' ? query.mode : null,
      p_scope: query.scope || 'global',
      p_limit: query.limit ?? 50,
    });
    if (error) throw new Error(error.message);
    const rows = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return rows.map((r) => ({
      rank: Number(r.rank),
      id: String(r.id),
      userId: String(r.user_id),
      displayName: String(r.display_name),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      avatarColor: r.avatar_color ? String(r.avatar_color) : '#22D3EE',
      levelId: String(r.level_id),
      levelName: String(r.level_name),
      mode: String(r.mode) as GameMode,
      timelinesUsed: Number(r.timelines_used),
      timeSeconds: Number(r.time_seconds),
      stars: Number(r.stars),
      noConflicts: Boolean(r.no_conflicts),
      score: r.score !== null && r.score !== undefined ? Number(r.score) : undefined,
      dateKey: r.date_key ? String(r.date_key) : undefined,
      recordedAt: Number(r.recorded_at),
      isCurrentUser: Boolean(r.is_current_user),
    }));
  }

  subscribeAuthChanges(
    cb: (event: 'SIGNED_IN' | 'SIGNED_OUT' | 'PASSWORD_RECOVERY') => void
  ): () => void {
    const { data } = this.client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') cb('PASSWORD_RECOVERY');
      else if (event === 'SIGNED_OUT') cb('SIGNED_OUT');
      else if (event === 'SIGNED_IN') cb('SIGNED_IN');
    });
    return () => data.subscription.unsubscribe();
  }
}
