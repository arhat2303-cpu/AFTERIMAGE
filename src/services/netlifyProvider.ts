import {
  AUTH_EVENTS,
  AuthError,
  MissingIdentityError,
  acceptInvite,
  getSettings,
  getUser,
  handleAuthCallback,
  login,
  logout,
  oauthLogin,
  onAuthChange,
  recoverPassword,
  refreshSession,
  requestPasswordRecovery,
  signup,
  updateUser,
} from '@netlify/identity';
import type { LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import { sanitizeSaveData } from '@/storage/saveSystem';
import { ApiError } from './apiProvider';
import {
  GLITCHWORKS_GAME_ID,
  type AuthBackendConfig,
  type AuthCallbackEvent,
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

interface BackendConfigResponse {
  provider?: string;
  available?: boolean;
  databaseConfigured?: boolean;
  migrationsPending?: boolean;
  identityConfigured?: boolean;
  emailAuthEnabled?: boolean;
  googleOAuthEnabled?: boolean;
  passwordResetEmailEnabled?: boolean;
  disableSignup?: boolean;
  autoconfirm?: boolean;
  statusMessage?: string;
}

function friendlyIdentityError(err: unknown, fallback: string): string {
  if (err instanceof MissingIdentityError) {
    return 'Netlify Identity is not enabled on this deployment yet. Enable Identity in your Netlify dashboard to sign in.';
  }
  if (err instanceof AuthError || err instanceof Error) {
    const msg = err.message.trim();
    if (/email not confirmed/i.test(msg)) {
      return 'Please confirm your email address via the verification link we sent before signing in.';
    }
    if (/invalid.*grant|invalid.*credentials|invalid.*password|no user found/i.test(msg)) {
      return 'Invalid email or password.';
    }
    if (/already.*registered|already.*exists|duplicate/i.test(msg)) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (/signups?.*not allowed|disabled/i.test(msg)) {
      return 'New registrations are currently set to invite-only in Netlify Identity.';
    }
    if (/404|unexpected token|<!doctype/i.test(msg)) {
      return 'Netlify Identity is not enabled on this host yet. Guest gameplay remains fully available.';
    }
    if (msg) return msg;
  }
  return fallback;
}

/**
 * Native Netlify Cloud Provider:
 *  - Authentication: @netlify/identity (email/password, Google OAuth, recovery, invites, persistent cookies)
 *  - Server logic:   Netlify Functions (/api/*) with server-side JWT & CSRF verification
 *  - Database:       Netlify Database (@netlify/database managed PostgreSQL, zero exposed credentials)
 */
export class NetlifyCloudProvider implements CloudAccountProvider {
  readonly kind = 'netlify' as const;
  private googleEnabled = false;
  private identityAvailable = false;
  private databaseAvailable = false;

  private async apiRequest<T>(
    path: string,
    init: RequestInit = {},
    allowRefreshRetry = true
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('Accept', 'application/json');

    let res: Response;
    try {
      res = await fetch(path, {
        ...init,
        headers,
        credentials: 'include',
      });
    } catch {
      throw new ApiError('Network unreachable. Check your internet connection.', 0, 'NETWORK_ERROR');
    }

    // If short-lived nf_jwt expired during gameplay, refresh once via Netlify Identity & retry
    if (res.status === 401 && allowRefreshRetry) {
      const refreshed = await refreshSession().catch(() => null);
      if (refreshed) {
        return this.apiRequest<T>(path, init, false);
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new ApiError(
        'Netlify Functions backend is unavailable on this host. Local guest gameplay remains active.',
        503,
        'BACKEND_UNAVAILABLE'
      );
    }

    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      throw new ApiError('Unexpected response from cloud server.', res.status);
    }

    if (!res.ok) {
      throw new ApiError(
        typeof data.error === 'string' ? data.error : `Request failed (${res.status}).`,
        res.status,
        typeof data.code === 'string' ? data.code : undefined,
        data
      );
    }
    return data as T;
  }

  async processAuthCallback(): Promise<AuthCallbackEvent | null> {
    if (typeof window === 'undefined') return null;
    try {
      const result = await handleAuthCallback();
      if (!result) return null;
      return {
        type: result.type,
        token: result.token,
        email: result.user?.email,
      };
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Authentication link is invalid or expired.'));
    }
  }

  async getConfig(): Promise<AuthBackendConfig> {
    const [settingsRes, apiRes] = await Promise.allSettled([
      getSettings(),
      this.apiRequest<BackendConfigResponse>('/api/auth/config', { method: 'GET' }, false),
    ]);

    const idSettings = settingsRes.status === 'fulfilled' ? settingsRes.value : null;
    const apiCfg = apiRes.status === 'fulfilled' ? apiRes.value : null;

    const identityReady = Boolean(idSettings) || Boolean(apiCfg?.identityConfigured);
    const dbReady = Boolean(apiCfg?.databaseConfigured);
    const googleEnabled = Boolean(idSettings?.providers?.google ?? apiCfg?.googleOAuthEnabled);
    const emailEnabled = idSettings ? idSettings.providers?.email !== false : Boolean(apiCfg?.emailAuthEnabled);
    const disableSignup = Boolean(idSettings?.disableSignup ?? apiCfg?.disableSignup);
    const autoconfirm = Boolean(idSettings?.autoconfirm ?? apiCfg?.autoconfirm);

    this.identityAvailable = identityReady;
    this.databaseAvailable = dbReady;
    this.googleEnabled = googleEnabled;

    let statusMessage: string | undefined;
    if (!identityReady && !dbReady) {
      statusMessage =
        'Netlify Identity and Netlify Database are not active on this host yet. Enable Identity in your Netlify project dashboard and deploy on a Credit-based plan (or run `netlify dev` locally). Guest gameplay remains fully functional.';
    } else if (!identityReady) {
      statusMessage =
        'Netlify Identity is not enabled yet. Open your Netlify project dashboard → Identity → Enable Identity to turn on account sign-in.';
    } else if (!dbReady) {
      statusMessage =
        apiCfg?.statusMessage ||
        'Netlify Database is not available on this deployment yet. Verify Netlify Database is enabled on a Credit-based plan so cloud saves and GlitchCoins can sync. Local guest progress remains safely saved.';
    }

    return {
      provider: 'netlify',
      available: identityReady && dbReady,
      databaseConfigured: dbReady,
      identityConfigured: identityReady,
      emailAuthEnabled: identityReady && emailEnabled,
      googleOAuthEnabled: identityReady && googleEnabled,
      passwordResetEmailEnabled: identityReady && emailEnabled,
      disableSignup,
      autoconfirm,
      statusMessage,
      gameId: GLITCHWORKS_GAME_ID,
    };
  }

  async getSession(gameId = GLITCHWORKS_GAME_ID): Promise<SessionPayload> {
    const idUser = await getUser();
    if (!idUser) {
      return { authenticated: false, user: null, save: null, revision: 0 };
    }

    const res = await this.apiRequest<{
      authenticated: boolean;
      user: GlitchWorksUser | null;
      save: unknown;
      revision: number;
      updatedAt?: number;
    }>(`/api/account/session?gameId=${encodeURIComponent(gameId)}`, { method: 'GET' });

    if (!res.authenticated || !res.user) {
      return { authenticated: false, user: null, save: null, revision: 0 };
    }
    return {
      authenticated: true,
      user: res.user,
      save: res.save ? sanitizeSaveData(res.save) : null,
      revision: Number(res.revision) || 1,
      updatedAt: res.updatedAt,
    };
  }

  async signUpWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<SessionPayload> {
    if (!this.identityAvailable) {
      throw new Error(
        'Netlify Identity is not enabled on this deployment yet. Local guest gameplay remains available.'
      );
    }
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanName = input.displayName.trim().slice(0, 32);

    let created;
    try {
      created = await signup(cleanEmail, input.password, {
        full_name: cleanName,
        display_name: cleanName,
      });
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Unable to create account.'));
    }

    // Default Netlify Identity requires email confirmation unless autoconfirm is enabled
    if (!created.confirmedAt) {
      return {
        authenticated: false,
        user: null,
        save: null,
        revision: 0,
        needsEmailConfirmation: true,
        message:
          'Account created! Check your email inbox and click the confirmation link to complete sign-in.',
      };
    }

    // Auto-confirmed: load/create profile + save in Netlify Database
    const session = await this.getSession(GLITCHWORKS_GAME_ID);
    if (!session.authenticated) {
      // Some Identity setups confirm immediately without issuing cookie until login()
      await login(cleanEmail, input.password);
      return this.getSession(GLITCHWORKS_GAME_ID);
    }
    return session;
  }

  async signInWithEmail(input: { email: string; password: string }): Promise<SessionPayload> {
    if (!this.identityAvailable) {
      throw new Error(
        'Netlify Identity is not enabled on this deployment yet. Local guest gameplay remains available.'
      );
    }
    try {
      await login(input.email.trim().toLowerCase(), input.password);
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Invalid email or password.'));
    }

    const session = await this.getSession(GLITCHWORKS_GAME_ID);
    if (!session.authenticated || !session.user) {
      throw new Error(
        'Signed into Identity, but could not load your Netlify Database profile. Please verify Netlify Database is active.'
      );
    }
    return session;
  }

  async startGoogleSignIn(): Promise<{ redirected: boolean; message?: string }> {
    if (!this.identityAvailable) {
      return {
        redirected: false,
        message: 'Netlify Identity is not enabled on this site yet.',
      };
    }
    if (!this.googleEnabled) {
      return {
        redirected: false,
        message:
          'Google Sign-In is not enabled yet. In Netlify Dashboard go to Identity → Registration → External providers → Add Google (no external OAuth app required), or sign in with email below.',
      };
    }
    try {
      oauthLogin('google');
      return { redirected: true };
    } catch (err) {
      return {
        redirected: false,
        message: friendlyIdentityError(err, 'Unable to start Google Sign-In.'),
      };
    }
  }

  async signOut(): Promise<void> {
    try {
      await logout();
    } catch {
      // Cookies are cleared by @netlify/identity even when network request fails
    }
  }

  async requestPasswordReset(email: string): Promise<{
    sent: boolean;
    emailDeliveryConfigured: boolean;
    message: string;
  }> {
    if (!this.identityAvailable) {
      throw new Error('Netlify Identity is not enabled on this deployment yet.');
    }
    try {
      await requestPasswordRecovery(email.trim().toLowerCase());
      return {
        sent: true,
        emailDeliveryConfigured: true,
        message: 'If an account matches that email, a password recovery link has been sent.',
      };
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Unable to send password recovery email.'));
    }
  }

  async completePasswordReset(input: {
    token?: string;
    inviteToken?: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    try {
      if (input.inviteToken) {
        await acceptInvite(input.inviteToken, input.newPassword);
        return { message: 'Account activated! Welcome to GlitchWorks.' };
      }
      if (input.token) {
        await recoverPassword(input.token, input.newPassword);
        return { message: 'Password updated successfully.' };
      }
      await updateUser({ password: input.newPassword });
      return { message: 'Password updated successfully.' };
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Unable to reset password.'));
    }
  }

  async updateProfile(patch: {
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }): Promise<GlitchWorksUser> {
    const res = await this.apiRequest<{ user: GlitchWorksUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });

    // Best-effort sync of display name / avatar metadata back to Netlify Identity
    const metaPatch: Record<string, unknown> = {};
    if (patch.displayName !== undefined) metaPatch.full_name = res.user.displayName;
    if (patch.avatarUrl !== undefined) metaPatch.avatar_url = res.user.avatarUrl ?? '';
    if (Object.keys(metaPatch).length > 0) {
      await updateUser({ data: metaPatch }).catch(() => undefined);
    }

    return res.user;
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const current = await getUser();
    if (!current) throw new Error('Authentication required.');
    const isEmailAccount = !current.provider || current.provider === 'email';
    if (isEmailAccount && current.email) {
      if (!input.currentPassword) {
        throw new Error('Please enter your current password.');
      }
      try {
        await login(current.email, input.currentPassword);
      } catch {
        throw new Error('Current password is incorrect.');
      }
    }
    try {
      await updateUser({ password: input.newPassword });
      return { message: 'Password updated successfully.' };
    } catch (err) {
      throw new Error(friendlyIdentityError(err, 'Unable to update password.'));
    }
  }

  async getWalletLedger(limit = 25): Promise<{ walletBalance: number; transactions: WalletTransaction[] }> {
    return this.apiRequest<{ walletBalance: number; transactions: WalletTransaction[] }>(
      `/api/wallet/ledger?limit=${limit}`,
      { method: 'GET' }
    );
  }

  async claimReward(req: RewardRequest, gameId = GLITCHWORKS_GAME_ID): Promise<RewardResult> {
    return this.apiRequest<RewardResult>('/api/wallet/reward', {
      method: 'POST',
      body: JSON.stringify({ ...req, gameId }),
    });
  }

  async purchaseCosmetic(
    itemId: string,
    equip = true,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<PurchaseResult> {
    try {
      const res = await this.apiRequest<PurchaseResult & { save?: unknown }>('/api/wallet/purchase', {
        method: 'POST',
        body: JSON.stringify({ gameId, itemId, equip }),
      });
      return {
        ...res,
        save: res.save ? sanitizeSaveData(res.save) : undefined,
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'INSUFFICIENT_FUNDS') {
        const wb = Number(err.data?.walletBalance ?? 0);
        return {
          ok: false,
          code: 'INSUFFICIENT_FUNDS',
          walletBalance: wb,
          error: err.message,
        };
      }
      throw err;
    }
  }

  async fetchSave(gameId = GLITCHWORKS_GAME_ID): Promise<SaveSyncResult> {
    const res = await this.apiRequest<SaveSyncResult & { save: unknown }>(
      `/api/sync/save?gameId=${encodeURIComponent(gameId)}`,
      { method: 'GET' }
    );
    return { ...res, save: sanitizeSaveData(res.save) };
  }

  async syncSave(
    save: SaveData,
    baseRevision: number,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<SaveSyncResult> {
    const res = await this.apiRequest<SaveSyncResult & { save: unknown }>('/api/sync/save', {
      method: 'PUT',
      body: JSON.stringify({ gameId, save, baseRevision }),
    });
    return { ...res, save: sanitizeSaveData(res.save) };
  }

  async migrateGuestProgress(
    guestSave: SaveData,
    _cloudSave: SaveData,
    migrationKey: string,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<GuestMigrationResult> {
    const res = await this.apiRequest<GuestMigrationResult & { save: unknown }>(
      '/api/sync/migrate-guest',
      {
        method: 'POST',
        body: JSON.stringify({ gameId, guestSave, migrationKey }),
      }
    );
    return { ...res, save: sanitizeSaveData(res.save) };
  }

  async submitLeaderboardScore(
    entry: LocalLeaderboardEntry,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<void> {
    await this.apiRequest<{ ok: boolean }>('/api/leaderboards/submit', {
      method: 'POST',
      body: JSON.stringify({ ...entry, gameId }),
    });
  }

  async getGlobalLeaderboard(query: {
    gameId?: string;
    levelId?: string;
    mode?: string;
    scope?: 'global' | 'personal';
    limit?: number;
  }): Promise<GlobalLeaderboardEntry[]> {
    const params = new URLSearchParams();
    params.set('gameId', query.gameId || GLITCHWORKS_GAME_ID);
    if (query.levelId && query.levelId !== 'all') params.set('levelId', query.levelId);
    if (query.mode && query.mode !== 'all') params.set('mode', query.mode);
    if (query.scope) params.set('scope', query.scope);
    if (query.limit) params.set('limit', String(query.limit));
    const res = await this.apiRequest<{ entries: GlobalLeaderboardEntry[] }>(
      `/api/leaderboards/global?${params.toString()}`,
      { method: 'GET' }
    );
    return Array.isArray(res.entries) ? res.entries : [];
  }

  subscribeAuthChanges(
    cb: (event: 'SIGNED_IN' | 'SIGNED_OUT' | 'PASSWORD_RECOVERY') => void
  ): () => void {
    return onAuthChange((event) => {
      if (event === AUTH_EVENTS.RECOVERY) cb('PASSWORD_RECOVERY');
      else if (event === AUTH_EVENTS.LOGOUT) cb('SIGNED_OUT');
      else if (event === AUTH_EVENTS.LOGIN) cb('SIGNED_IN');
    });
  }

  isDatabaseAvailable(): boolean {
    return this.databaseAvailable;
  }
}
