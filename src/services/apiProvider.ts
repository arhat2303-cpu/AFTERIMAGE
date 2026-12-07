import type { LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import { sanitizeSaveData } from '@/storage/saveSystem';
import {
  GLITCHWORKS_GAME_ID,
  type AssistancePurchaseResult,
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

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly data?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/**
 * REST client for the self-hosted GlitchWorks Account & Cloud Sync API server
 * (`server/index.mjs`). Uses relative `/api/...` paths by default so Vite dev proxy
 * and reverse-proxied preview environments work cleanly with HttpOnly cookies.
 */
export class ApiCloudProvider implements CloudAccountProvider {
  readonly kind = 'api' as const;
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private url(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  private async request<T>(
    path: string,
    init: RequestInit & { timeoutMs?: number } = {}
  ): Promise<T> {
    const { timeoutMs = 10_000, headers, ...rest } = init;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(this.url(path), {
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        signal: controller.signal,
        ...rest,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Static hosts like Netlify return index.html (200 text/html) when /api isn't hosted
        throw new ApiError('Cloud account API is not reachable from this host.', res.status === 200 ? 503 : res.status, 'BACKEND_UNAVAILABLE');
      }

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        const msg =
          typeof data.error === 'string' ? data.error : `Request failed (HTTP ${res.status})`;
        const code = typeof data.code === 'string' ? data.code : undefined;
        throw new ApiError(msg, res.status, code, data);
      }
      return data as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Cloud server request timed out.', 0, 'NETWORK_TIMEOUT');
      }
      throw new ApiError('Unable to reach GlitchWorks Cloud server.', 0, 'NETWORK_ERROR');
    } finally {
      window.clearTimeout(timer);
    }
  }

  async getConfig(): Promise<AuthBackendConfig> {
    try {
      return await this.request<AuthBackendConfig>('/api/auth/config', { timeoutMs: 4000 });
    } catch {
      return {
        provider: 'none',
        available: false,
        emailAuthEnabled: false,
        googleOAuthEnabled: false,
        passwordResetEmailEnabled: false,
        gameId: GLITCHWORKS_GAME_ID,
      };
    }
  }

  async getSession(gameId = GLITCHWORKS_GAME_ID): Promise<SessionPayload> {
    const res = await this.request<{
      authenticated: boolean;
      user: GlitchWorksUser | null;
      save: unknown;
      revision: number;
      updatedAt?: number;
    }>(`/api/auth/session?gameId=${encodeURIComponent(gameId)}`);
    return {
      authenticated: Boolean(res.authenticated && res.user),
      user: res.user,
      save: res.save ? sanitizeSaveData(res.save) : null,
      revision: Number(res.revision) || 0,
      updatedAt: res.updatedAt,
    };
  }

  async signUpWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
    rememberMe?: boolean;
  }): Promise<SessionPayload> {
    const res = await this.request<{
      authenticated: boolean;
      user: GlitchWorksUser;
      save: unknown;
      revision: number;
      updatedAt?: number;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return {
      authenticated: true,
      user: res.user,
      save: sanitizeSaveData(res.save),
      revision: Number(res.revision) || 1,
      updatedAt: res.updatedAt,
    };
  }

  async signInWithEmail(input: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }): Promise<SessionPayload> {
    const res = await this.request<{
      authenticated: boolean;
      user: GlitchWorksUser;
      save: unknown;
      revision: number;
      updatedAt?: number;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...input, gameId: GLITCHWORKS_GAME_ID }),
    });
    return {
      authenticated: true,
      user: res.user,
      save: sanitizeSaveData(res.save),
      revision: Number(res.revision) || 1,
      updatedAt: res.updatedAt,
    };
  }

  async startGoogleSignIn(_input?: {
    rememberMe?: boolean;
  }): Promise<{ redirected: boolean; message?: string }> {
    const cfg = await this.getConfig();
    if (!cfg.available) {
      return {
        redirected: false,
        message:
          'Cloud account backend is not connected yet. See docs/CLOUD_ACCOUNTS_SETUP.md to enable Netlify Identity & Netlify Database.',
      };
    }
    if (!cfg.googleOAuthEnabled) {
      return {
        redirected: false,
        message:
          'Google Sign-In requires Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET on the local API server, or toggling Google on in Netlify Identity). You can sign in or create an account with email right now.',
      };
    }
    window.location.assign(this.url('/api/auth/google'));
    return { redirected: true };
  }

  async signOut(): Promise<void> {
    await this.request('/api/auth/logout', { method: 'POST' });
  }

  async requestPasswordReset(email: string): Promise<{
    sent: boolean;
    emailDeliveryConfigured: boolean;
    message: string;
  }> {
    try {
      const res = await this.request<{
        emailSent: boolean;
        emailDeliveryConfigured: boolean;
        message: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      return {
        sent: Boolean(res.emailSent),
        emailDeliveryConfigured: Boolean(res.emailDeliveryConfigured),
        message: res.message,
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && err.data?.emailDeliveryConfigured === false) {
        return {
          sent: false,
          emailDeliveryConfigured: false,
          message: err.message,
        };
      }
      throw err;
    }
  }

  async completePasswordReset(input: { token?: string; newPassword: string }): Promise<{ message: string }> {
    const res = await this.request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: input.token || '', newPassword: input.newPassword }),
    });
    return { message: res.message || 'Password updated. You may now sign in.' };
  }

  async updateProfile(patch: {
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }): Promise<GlitchWorksUser> {
    const res = await this.request<{ user: GlitchWorksUser }>('/api/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.user;
  }

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const res = await this.request<{ message: string }>('/api/account/password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return { message: res.message || 'Password updated.' };
  }

  async getWalletLedger(limit = 25): Promise<{ walletBalance: number; transactions: WalletTransaction[] }> {
    return this.request(`/api/wallet/ledger?limit=${Math.min(50, Math.max(1, limit))}`);
  }

  async claimReward(req: RewardRequest, gameId = GLITCHWORKS_GAME_ID): Promise<RewardResult> {
    return this.request<RewardResult>('/api/wallet/reward', {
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
      const res = await this.request<{
        ok: boolean;
        alreadyOwned: boolean;
        pricePaid?: number;
        walletBalance: number;
        save: unknown;
        revision: number;
      }>('/api/wallet/purchase', {
        method: 'POST',
        body: JSON.stringify({ itemId, equip, gameId }),
      });
      return {
        ok: true,
        alreadyOwned: res.alreadyOwned,
        pricePaid: res.pricePaid,
        walletBalance: Number(res.walletBalance),
        save: sanitizeSaveData(res.save),
        revision: Number(res.revision),
      };
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_FUNDS') {
        return {
          ok: false,
          code: 'INSUFFICIENT_FUNDS',
          walletBalance: Number(err.data?.walletBalance ?? 0),
          error: err.message,
        };
      }
      throw err;
    }
  }

  /**
   * Authoritative Temporal Assistance purchase (local Node API mirror).
   * Server re-derives prices/eligibility; the client only names the chamber and product.
   */
  async purchaseAssistance(
    levelId: string,
    product: 'hint' | 'guide' | 'bypass',
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<AssistancePurchaseResult> {
    try {
      const res = await this.request<AssistancePurchaseResult & { save?: unknown }>(
        '/api/assistance/purchase',
        { method: 'POST', body: JSON.stringify({ gameId, levelId, product }) }
      );
      return {
        ...res,
        ok: Boolean(res.ok),
        walletBalance: Number(res.walletBalance ?? 0),
        pricePaid: res.pricePaid === undefined ? undefined : Number(res.pricePaid),
        save: res.save ? sanitizeSaveData(res.save) : undefined,
      };
    } catch (err) {
      if (err instanceof ApiError) {
        const data = (err.data ?? {}) as Record<string, unknown>;
        if (err.status === 409 && err.code === 'INSUFFICIENT_FUNDS') {
          return {
            ok: false,
            code: 'INSUFFICIENT_FUNDS',
            walletBalance: Number(data.walletBalance ?? 0),
            error: err.message,
          };
        }
        if (err.status === 403) {
          return {
            ok: false,
            code: 'NOT_ELIGIBLE',
            walletBalance: Number(data.walletBalance ?? 0),
            attempts: Number(data.attempts ?? 0),
            requiredAttempts: Number(data.requiredAttempts ?? 5),
            error: err.message,
          };
        }
        return { ok: false, code: 'ERROR', walletBalance: 0, error: err.message };
      }
      throw err;
    }
  }

  async fetchSave(gameId = GLITCHWORKS_GAME_ID): Promise<SaveSyncResult> {
    const res = await this.request<{
      gameId: string;
      save: unknown;
      revision: number;
      walletBalance: number;
      updatedAt: number;
    }>(`/api/sync/save?gameId=${encodeURIComponent(gameId)}`);
    return {
      gameId: res.gameId,
      save: sanitizeSaveData(res.save),
      revision: Number(res.revision),
      walletBalance: Number(res.walletBalance),
      merged: false,
      updatedAt: Number(res.updatedAt || Date.now()),
    };
  }

  async syncSave(
    save: SaveData,
    baseRevision: number,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<SaveSyncResult> {
    const res = await this.request<{
      gameId: string;
      save: unknown;
      revision: number;
      walletBalance: number;
      merged: boolean;
      updatedAt: number;
    }>('/api/sync/save', {
      method: 'PUT',
      body: JSON.stringify({ gameId, save, baseRevision }),
    });
    return {
      gameId: res.gameId,
      save: sanitizeSaveData(res.save),
      revision: Number(res.revision),
      walletBalance: Number(res.walletBalance),
      merged: Boolean(res.merged),
      updatedAt: Number(res.updatedAt || Date.now()),
    };
  }

  async migrateGuestProgress(
    guestSave: SaveData,
    _cloudSave: SaveData,
    migrationKey: string,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<GuestMigrationResult> {
    const res = await this.request<{
      alreadyMigrated: boolean;
      coinsGranted: number;
      chambersMerged: number;
      achievementsMerged: number;
      cosmeticsMerged: number;
      walletBalance: number;
      save: unknown;
      revision: number;
    }>('/api/sync/migrate-guest', {
      method: 'POST',
      body: JSON.stringify({ gameId, guestSave, migrationKey }),
    });
    return {
      ...res,
      save: sanitizeSaveData(res.save),
    };
  }

  async submitLeaderboardScore(
    entry: LocalLeaderboardEntry,
    gameId = GLITCHWORKS_GAME_ID
  ): Promise<void> {
    await this.request('/api/leaderboards/submit', {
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
    if (query.levelId) params.set('levelId', query.levelId);
    if (query.mode) params.set('mode', query.mode);
    if (query.scope) params.set('scope', query.scope);
    if (query.limit) params.set('limit', String(query.limit));
    const res = await this.request<{ entries: GlobalLeaderboardEntry[] }>(
      `/api/leaderboards/global?${params.toString()}`
    );
    return Array.isArray(res.entries) ? res.entries : [];
  }
}
