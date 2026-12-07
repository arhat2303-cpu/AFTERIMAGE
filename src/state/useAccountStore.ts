import { create } from 'zustand';
import { getCosmeticById } from '@/data/cosmetics';
import { ApiError } from '@/services/apiProvider';
import { soundEngine } from '@/game/audio/soundEngine';
import type { LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import {
  backupGuestSave,
  clearLastActiveUserId,
  enqueuePendingSyncOp,
  getCloudProvider,
  isBrowserOnline,
  isMigrationKeyHandled,
  loadAccountCache,
  loadGuestBackup,
  loadLastActiveUserId,
  loadPendingSyncQueue,
  markMigrationKeyHandled,
  persistPendingSyncQueue,
  resolveCloudProvider,
  saveAccountCache,
  setLastActiveUserId,
} from '@/services/glitchworksClient';
import {
  GLITCHWORKS_GAME_ID,
  type AuthBackendConfig,
  type AuthModalTab,
  type GlitchWorksUser,
  type GuestMigrationPreview,
  type GuestMigrationResult,
  type RewardRequest,
  type SessionPayload,
  type SyncStatus,
  type WalletTransaction,
} from '@/services/glitchworksTypes';
import {
  computeGuestMigrationPreview,
  hasMeaningfulGuestProgress,
  mergeSaveData,
} from '@/services/saveMerge';
import { registerCloudSyncHooks } from '@/services/syncBridge';
import { useAppStore } from '@/state/useAppStore';
import {
  createDefaultSaveData,
  equipCosmeticItem,
  evaluateAchievements,
  persistSaveToStorage,
  sanitizeSaveData,
} from '@/storage/saveSystem';
import { makeId } from '@/utils/math';

export interface PendingMigrationState {
  guestSave: SaveData;
  preview: GuestMigrationPreview;
}

interface AccountStore {
  initialized: boolean;
  initializing: boolean;
  config: AuthBackendConfig;
  user: GlitchWorksUser | null;
  cloudRevision: number;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  pendingCount: number;

  // UI overlays
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  recoveryToken: string | null;
  inviteToken: string | null;
  profileModalOpen: boolean;
  migrationPrompt: PendingMigrationState | null;
  migrationBusy: boolean;
  authBusy: boolean;
  authNotice: string | null;

  // Universal wallet ledger
  walletLedger: WalletTransaction[];
  ledgerLoading: boolean;

  // Actions
  initialize: () => Promise<void>;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: AuthModalTab) => void;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  openMigrationPromptManually: () => boolean;
  dismissMigrationPrompt: () => void;

  signUpWithEmail: (input: {
    displayName: string;
    email: string;
    password: string;
    rememberMe?: boolean;
  }) => Promise<{ ok: boolean; needsConfirmation?: boolean; message?: string }>;
  signInWithEmail: (input: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }) => Promise<{ ok: boolean; message?: string }>;
  continueWithGoogle: (input?: {
    rememberMe?: boolean;
  }) => Promise<{ ok: boolean; message?: string }>;
  requestPasswordReset: (
    email: string
  ) => Promise<{ sent: boolean; emailDeliveryConfigured: boolean; message: string }>;
  completePasswordReset: (newPassword: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;

  updateProfile: (patch: {
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }) => Promise<{ ok: boolean; message?: string }>;
  changePassword: (input: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; message: string }>;
  loadWalletLedger: () => Promise<void>;

  // Sync & Migration
  confirmGuestMigration: () => Promise<GuestMigrationResult | null>;
  syncNow: () => Promise<void>;
  refreshFromCloud: () => Promise<void>;
  flushPendingQueue: () => Promise<void>;
  purchaseCosmeticAuthoritative: (itemId: string) => Promise<boolean>;
  /**
   * Server-authoritative Temporal Assistance purchase. Returns the price actually charged
   * (0 when already owned) or null on failure. Requires a signed-in account; guests fall
   * back to the local assistance transaction in `useAppStore`.
   */
  purchaseAssistanceAuthoritative: (
    levelId: string,
    product: 'hint' | 'guide' | 'bypass'
  ) => Promise<{ ok: boolean; alreadyOwned: boolean; pricePaid: number; code?: string } | null>;

  // Internal queue helpers
  queueReward: (reward: RewardRequest) => void;
  queueLeaderboardEntry: (entry: LocalLeaderboardEntry) => void;
  scheduleSaveSync: () => void;
  cleanupListeners: () => void;
}

const DEFAULT_CONFIG: AuthBackendConfig = {
  provider: 'none',
  available: false,
  emailAuthEnabled: false,
  googleOAuthEnabled: false,
  passwordResetEmailEnabled: false,
  gameId: GLITCHWORKS_GAME_ID,
};

let saveDebounceTimer: number | null = null;
let retryTimer: number | null = null;
let retryAttempt = 0;
let listenersDetach: (() => void) | null = null;
let flushing = false;

function clearTimers(): void {
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function applyAuthoritativeSaveToApp(save: SaveData, userId: string, revision: number): void {
  const clean = sanitizeSaveData(save);
  saveAccountCache(userId, clean, revision);
  persistSaveToStorage(clean);
  useAppStore.setState({ save: clean });
}

function parseAuthUrlParams(): {
  resetToken: string | null;
  recoveryFlag: boolean;
  authSuccess: boolean;
  authError: string | null;
  authErrorRaw: string | null;
  hadOAuthCode: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      resetToken: null,
      recoveryFlag: false,
      authSuccess: false,
      authError: null,
      authErrorRaw: null,
      hadOAuthCode: false,
    };
  }
  const url = new URL(window.location.href);
  const hashParams = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : '');
  const resetToken = url.searchParams.get('gw_reset');
  const recoveryFlag =
    url.searchParams.get('gw_recovery') === '1' || hashParams.get('type') === 'recovery';
  const authSuccess = url.searchParams.get('gw_auth') === 'success';
  const authError = url.searchParams.get('gw_auth_error') || url.searchParams.get('error') || hashParams.get('error');
  const authErrorRaw =
    url.searchParams.get('error_description') || hashParams.get('error_description');
  const hadOAuthCode = Boolean(url.searchParams.get('code'));

  // Strip our custom markers & OAuth error params immediately, while preserving
  // Netlify Identity callback hash tokens (#access_token, #confirmation_token,
  // #recovery_token, #invite_token, #email_change_token) until handleAuthCallback() runs.
  const shouldCleanSearch = Boolean(
    resetToken ||
      url.searchParams.get('gw_recovery') ||
      authSuccess ||
      url.searchParams.get('gw_auth_error') ||
      url.searchParams.get('error') ||
      url.searchParams.get('error_description')
  );
  const shouldCleanHash = Boolean(hashParams.get('error') || hashParams.get('error_description'));

  if (shouldCleanSearch || shouldCleanHash) {
    url.searchParams.delete('gw_reset');
    url.searchParams.delete('gw_recovery');
    url.searchParams.delete('gw_auth');
    url.searchParams.delete('gw_auth_error');
    url.searchParams.delete('error');
    url.searchParams.delete('error_description');
    url.searchParams.delete('error_code');
    if (shouldCleanHash) {
      url.hash = '';
    }
    try {
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore inside restricted frames
    }
  }
  return { resetToken, recoveryFlag, authSuccess, authError, authErrorRaw, hadOAuthCode };
}

function cleanAuthCallbackUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let dirty = false;
    if (url.searchParams.has('code')) {
      url.searchParams.delete('code');
      dirty = true;
    }
    if (url.pathname === '/auth/callback') {
      url.pathname = '/';
      dirty = true;
    }
    if (dirty) {
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore inside restricted frames
  }
}

function friendlyOAuthError(code: string, rawDescription?: string | null): string {
  switch (code) {
    case 'google_cancelled':
    case 'access_denied':
      return 'Google sign-in was cancelled.';
    case 'google_not_configured':
      return 'Google OAuth is not configured on this server yet.';
    case 'invalid_oauth_state':
      return 'Sign-in session expired. Please try again.';
    case 'unverified_google_email':
      return 'Your Google account email must be verified to sign in.';
    default:
      if (rawDescription) {
        const cleaned = rawDescription.replace(/\+/g, ' ').trim();
        if (cleaned.length > 0 && cleaned.length < 180) return cleaned;
      }
      return 'Unable to complete sign-in. Please try again.';
  }
}

export const useAccountStore = create<AccountStore>((set, get) => {
  const scheduleRetry = () => {
    if (retryTimer !== null) return;
    if (!get().user || !isBrowserOnline()) return;
    const delays = [4000, 10000, 25000, 60000];
    const delay = delays[Math.min(retryAttempt, delays.length - 1)];
    retryAttempt += 1;
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (get().user && isBrowserOnline()) {
        void get().flushPendingQueue();
      }
    }, delay);
  };

  /**
   * True when an error means "the network/backend is temporarily unreachable" rather
   * than "the session is invalid". Temporary failures must NEVER sign a player out or
   * delete a valid session.
   */
  const isTransientAuthError = (err: unknown): boolean => {
    if (err instanceof ApiError) {
      return err.status === 0 || err.code === 'NETWORK_ERROR' || err.status >= 500;
    }
    if (err instanceof TypeError) return true; // fetch network failures surface as TypeError
    const msg = err instanceof Error ? err.message : '';
    return /network|fetch|offline|unreachable|timeout/i.test(msg);
  };

  /**
   * Restores a signed-in session from the on-device cache while the cloud backend is
   * temporarily unreachable. The Identity session is verified locally by
   * @netlify/identity; the cached account save (never a guest save) is applied so
   * progress, GlitchCoins and cosmetics are preserved. Sync resumes automatically via
   * the online/visibility listeners once connectivity returns.
   */
  const applyOfflineSession = async (): Promise<boolean> => {
    const provider = getCloudProvider();
    if (!provider.getIdentityUser) return false;
    const identityUser = await provider.getIdentityUser().catch(() => null);
    if (!identityUser) return false;

    const accountCache = loadAccountCache(identityUser.id);
    const pendingOps = loadPendingSyncQueue(identityUser.id);
    const cachedSave = accountCache?.save ?? useAppStore.getState().save;
    const walletBalance = cachedSave.glitchCoins;

    setLastActiveUserId(identityUser.id);
    applyAuthoritativeSaveToApp(cachedSave, identityUser.id, accountCache?.revision ?? 0);
    set({
      user: {
        id: identityUser.id,
        email: identityUser.email,
        displayName: identityUser.displayName,
        avatarColor: '',
        avatarUrl: null,
        hasPassword: false,
        googleLinked: false,
        walletBalance,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      syncStatus: 'offline',
      lastSyncedAt: accountCache ? Date.now() : null,
      syncError: 'Cloud unreachable — playing offline with your saved progress.',
      pendingCount: pendingOps.length,
    });
    return true;
  };

  const applyAuthenticatedSession = (
    payload: SessionPayload,
    wasAlreadySignedIn: boolean,
    checkGuestMigration: boolean
  ) => {
    if (!payload.authenticated || !payload.user || !payload.save) return;
    const user = payload.user;
    const cloudSave = sanitizeSaveData({ ...payload.save, glitchCoins: user.walletBalance });
    const revision = Math.max(1, payload.revision || 1);

    // Preserve pre-login local guest progress safely BEFORE replacing useAppStore.save.
    // Only treat afterimage_save_v1 as guest data if no account was active on the prior load,
    // so reloading a signed-in tab never overwrites the real guest backup with account data.
    let guestCandidate: SaveData | null = loadGuestBackup();
    const prevActiveUserId = loadLastActiveUserId();
    if (!wasAlreadySignedIn && prevActiveUserId === null) {
      const currentLocal = useAppStore.getState().save;
      if (!guestCandidate && hasMeaningfulGuestProgress(currentLocal)) {
        backupGuestSave(currentLocal);
        guestCandidate = currentLocal;
      } else if (guestCandidate && hasMeaningfulGuestProgress(currentLocal)) {
        const mergedGuest = mergeSaveData(guestCandidate, currentLocal, {
          allowIncomingCosmetics: true,
        });
        backupGuestSave(mergedGuest);
        guestCandidate = mergedGuest;
      }
    }
    setLastActiveUserId(user.id);

    // Also merge any locally cached offline progress belonging specifically to THIS user
    const accountCache = loadAccountCache(user.id);
    const pendingOps = loadPendingSyncQueue(user.id);
    let activeSave = cloudSave;
    if (accountCache && pendingOps.length > 0) {
      activeSave = mergeSaveData(cloudSave, accountCache.save, {
        authoritativeWalletBalance: user.walletBalance,
        allowIncomingCosmetics: false,
      });
    }

    applyAuthoritativeSaveToApp(activeSave, user.id, revision);

    // Check if there is eligible un-migrated local guest progress to offer transferring
    let migrationPrompt: PendingMigrationState | null = get().migrationPrompt;
    if (checkGuestMigration && guestCandidate && hasMeaningfulGuestProgress(guestCandidate)) {
      const preview = computeGuestMigrationPreview(guestCandidate, activeSave);
      if (preview.hasEligibleProgress && !isMigrationKeyHandled(user.id, preview.migrationKey)) {
        migrationPrompt = { guestSave: guestCandidate, preview };
      }
    }

    set({
      user,
      cloudRevision: revision,
      syncStatus: !isBrowserOnline()
        ? 'offline'
        : pendingOps.length > 0
          ? 'pending'
          : 'synced',
      lastSyncedAt: payload.updatedAt || Date.now(),
      syncError: null,
      pendingCount: pendingOps.length,
      migrationPrompt,
    });

    if (pendingOps.length > 0 && isBrowserOnline()) {
      void get().flushPendingQueue();
    }
  };

  // Register lightweight sync hooks used by useAppStore without circular imports
  registerCloudSyncHooks({
    isSignedIn: () => Boolean(get().user),
    onSaveChanged: (save) => {
      const user = get().user;
      if (!user) return;
      saveAccountCache(user.id, save, get().cloudRevision);
      get().scheduleSaveSync();
    },
    onRewardEarned: (reward) => {
      if (!get().user) return;
      get().queueReward(reward);
    },
    onLeaderboardRecorded: (entry) => {
      if (!get().user) return;
      get().queueLeaderboardEntry(entry);
    },
    onPurchaseCosmetic: (itemId) => get().purchaseCosmeticAuthoritative(itemId),
  });

  return {
    initialized: false,
    initializing: false,
    config: DEFAULT_CONFIG,
    user: null,
    cloudRevision: 0,
    syncStatus: 'guest',
    lastSyncedAt: null,
    syncError: null,
    pendingCount: 0,

    authModalOpen: false,
    authModalTab: 'signin',
    recoveryToken: null,
    inviteToken: null,
    profileModalOpen: false,
    migrationPrompt: null,
    migrationBusy: false,
    authBusy: false,
    authNotice: null,

    walletLedger: [],
    ledgerLoading: false,

    initialize: async () => {
      if (get().initializing) return;
      set({ initializing: true });

      const { resetToken, recoveryFlag, authSuccess, authError, authErrorRaw, hadOAuthCode } =
        parseAuthUrlParams();
      if (authError) {
        const msg = friendlyOAuthError(authError, authErrorRaw);
        set({ authNotice: msg });
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Sign-In Issue',
          subtitle: msg,
        });
      }
      if (resetToken || recoveryFlag) {
        set({
          authModalOpen: true,
          authModalTab: 'recovery',
          recoveryToken: resetToken,
        });
      }

      const provider = await resolveCloudProvider();

      let callbackType: 'oauth' | 'confirmation' | 'recovery' | 'invite' | 'email_change' | null =
        null;
      if (provider.processAuthCallback) {
        try {
          const cb = await provider.processAuthCallback();
          if (cb) {
            callbackType = cb.type;
            if (cb.type === 'recovery') {
              set({
                authModalOpen: true,
                authModalTab: 'recovery',
                recoveryToken: cb.token ?? null,
                inviteToken: null,
              });
            } else if (cb.type === 'invite') {
              set({
                authModalOpen: true,
                authModalTab: 'recovery',
                recoveryToken: null,
                inviteToken: cb.token ?? null,
                authNotice: 'Set a password to activate your invited GlitchWorks Account.',
              });
            }
          }
        } catch (cbErr) {
          const msg =
            cbErr instanceof Error ? cbErr.message : 'Authentication link is invalid or expired.';
          set({ authNotice: msg });
          useAppStore.getState().pushToast({
            kind: 'warning',
            title: 'Sign-In Issue',
            subtitle: msg,
          });
        }
      }

      // Attach online/offline/visibility & auth change listeners once
      if (!listenersDetach && typeof window !== 'undefined') {
        const onOnline = () => {
          const st = get();
          if (!st.user) return;
          const pending = loadPendingSyncQueue(st.user.id);
          set({
            syncStatus: pending.length > 0 ? 'pending' : 'syncing',
            pendingCount: pending.length,
          });
          retryAttempt = 0;
          if (pending.length > 0) {
            void get().flushPendingQueue();
          } else {
            void get().refreshFromCloud();
          }
        };

        const onOffline = () => {
          if (get().user) {
            set({ syncStatus: 'offline' });
          }
        };

        const onVisibility = () => {
          if (!document.hidden && get().user && isBrowserOnline()) {
            const last = get().lastSyncedAt ?? 0;
            if (Date.now() - last > 12_000) {
              void get().refreshFromCloud();
            }
          }
        };

        // Multi-tab: when another tab signs out, @netlify/identity clears the shared
        // localStorage session. Mirror that here so this tab signs out too instead of
        // syncing against a dead session. (The `storage` event only fires in OTHER tabs.)
        const onStorage = (event: StorageEvent) => {
          if (event.key !== 'gotrue.user') return;
          if (event.newValue !== null) return;
          if (!get().user) return;
          clearLastActiveUserId();
          const guestBackup = loadGuestBackup() ?? createDefaultSaveData();
          persistSaveToStorage(guestBackup);
          useAppStore.setState({ save: guestBackup });
          set({
            user: null,
            cloudRevision: 0,
            syncStatus: 'guest',
            lastSyncedAt: null,
            syncError: null,
            pendingCount: 0,
            migrationPrompt: null,
            profileModalOpen: false,
          });
        };

        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        window.addEventListener('storage', onStorage);
        document.addEventListener('visibilitychange', onVisibility);

        const unsubAuth = provider.subscribeAuthChanges?.((event) => {
          if (event === 'PASSWORD_RECOVERY') {
            set({ authModalOpen: true, authModalTab: 'recovery' });
          } else if (event === 'SIGNED_OUT' && get().user) {
            clearLastActiveUserId();
            const guestBackup = loadGuestBackup() ?? createDefaultSaveData();
            persistSaveToStorage(guestBackup);
            useAppStore.setState({ save: guestBackup });
            set({
              user: null,
              cloudRevision: 0,
              syncStatus: 'guest',
              lastSyncedAt: null,
              syncError: null,
              pendingCount: 0,
              migrationPrompt: null,
              profileModalOpen: false,
            });
          } else if (event === 'SIGNED_IN' && !get().user) {
            void provider
              .getSession(GLITCHWORKS_GAME_ID)
              .then((sess) => {
                if (sess.authenticated && sess.user) {
                  applyAuthenticatedSession(sess, false, true);
                }
              })
              .catch(() => undefined);
          }
        });

        listenersDetach = () => {
          window.removeEventListener('online', onOnline);
          window.removeEventListener('offline', onOffline);
          window.removeEventListener('storage', onStorage);
          document.removeEventListener('visibilitychange', onVisibility);
          unsubAuth?.();
        };
      }

      try {
        const config = await provider.getConfig();
        set({ config });

        if (!config.available) {
          // Backend not deployed/configured on this host — guest gameplay stays available.
          // A locally-verified Identity session is still restored offline so a temporary
          // backend outage never signs the player out.
          if (await applyOfflineSession()) {
            set({ initialized: true, initializing: false });
            return;
          }
          set({ initialized: true, initializing: false, syncStatus: 'guest' });
          return;
        }

        if (!isBrowserOnline()) {
          // Offline at launch: restore the verified local session from cache instead of
          // dropping to guest. Cloud sync resumes automatically when connectivity returns.
          if (await applyOfflineSession()) {
            set({ initialized: true, initializing: false });
            return;
          }
          set({ initialized: true, initializing: false });
          return;
        }

        // Restore the session with a few retries: a transient network failure during
        // launch must never sign the player out or discard a valid session.
        let session: SessionPayload | null = null;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            session = await provider.getSession(GLITCHWORKS_GAME_ID);
            lastError = null;
            break;
          } catch (err) {
            lastError = err;
            if (!isTransientAuthError(err)) break;
            if (attempt < 2) {
              await new Promise((resolve) => window.setTimeout(resolve, 700 * (attempt + 1)));
            }
          }
        }
        if (lastError) throw lastError;
        if (hadOAuthCode || callbackType) cleanAuthCallbackUrl();
        if (session?.authenticated && session.user) {
          applyAuthenticatedSession(session, false, true);
          if (authSuccess || hadOAuthCode || callbackType === 'oauth') {
            useAppStore.getState().pushToast({
              kind: 'info',
              title: `Welcome, ${session.user.displayName}`,
              subtitle: 'Signed in · Cloud Sync active.',
            });
          } else if (callbackType === 'confirmation') {
            useAppStore.getState().pushToast({
              kind: 'info',
              title: 'Email Confirmed',
              subtitle: `Welcome, ${session.user.displayName} · Cloud Sync active.`,
            });
          } else if (callbackType === 'email_change') {
            useAppStore.getState().pushToast({
              kind: 'info',
              title: 'Email Updated',
              subtitle: 'Your GlitchWorks Account email has been verified.',
            });
          }
        } else {
          clearLastActiveUserId();
          set({ user: null, syncStatus: 'guest', cloudRevision: 0 });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : null;
        if (hadOAuthCode && message) {
          set({ authNotice: message });
          useAppStore.getState().pushToast({
            kind: 'warning',
            title: 'Cloud Sync Setup Notice',
            subtitle: message,
          });
        }
        if (isTransientAuthError(err)) {
          // Temporary network/backend failure: keep the verified local session and the
          // cached account save. Never sign out, never overwrite with a guest save.
          const restored = await applyOfflineSession().catch(() => false);
          if (restored) {
            set({ syncError: message });
          } else {
            set({ syncStatus: 'guest', syncError: message });
          }
        } else {
          // Definitive auth failure (e.g. revoked/expired session): sign out cleanly.
          clearLastActiveUserId();
          set({ user: null, syncStatus: 'guest', syncError: message });
        }
      } finally {
        set({ initialized: true, initializing: false });
      }
    },

    openAuthModal: (tab = 'signin') => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      set({ authModalOpen: true, authModalTab: tab, authNotice: null });
    },

    closeAuthModal: () => {
      set({ authModalOpen: false, authNotice: null });
    },

    setAuthModalTab: (tab) => {
      set({ authModalTab: tab, authNotice: null });
    },

    openProfileModal: () => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      set({ profileModalOpen: true });
      if (get().user && isBrowserOnline()) {
        void get().loadWalletLedger();
      }
    },

    closeProfileModal: () => {
      set({ profileModalOpen: false });
    },

    openMigrationPromptManually: () => {
      const user = get().user;
      if (!user) return false;
      const guest = loadGuestBackup();
      if (!guest || !hasMeaningfulGuestProgress(guest)) return false;
      const preview = computeGuestMigrationPreview(guest, useAppStore.getState().save);
      if (!preview.hasEligibleProgress) return false;
      set({ migrationPrompt: { guestSave: guest, preview }, profileModalOpen: false });
      return true;
    },

    dismissMigrationPrompt: () => {
      // Do NOT delete the local guest backup! Simply close the prompt.
      set({ migrationPrompt: null });
    },

    signUpWithEmail: async ({ displayName, email, password, rememberMe }) => {
      set({ authBusy: true, authNotice: null });
      try {
        const provider = getCloudProvider();
        const sess = await provider.signUpWithEmail({ displayName, email, password, rememberMe });
        if (sess.needsEmailConfirmation) {
          set({ authBusy: false, authNotice: sess.message || 'Check your email to confirm your account.' });
          return { ok: true, needsConfirmation: true, message: sess.message };
        }
        applyAuthenticatedSession(sess, Boolean(get().user), true);
        set({ authModalOpen: false, authBusy: false });
        soundEngine.playUiSuccess();
        useAppStore.getState().pushToast({
          kind: 'info',
          title: `Account created: ${sess.user?.displayName ?? displayName}`,
          subtitle: 'GlitchWorks Cloud Sync is now active.',
        });
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to create account.';
        set({ authBusy: false, authNotice: msg });
        return { ok: false, message: msg };
      }
    },

    signInWithEmail: async ({ email, password, rememberMe }) => {
      set({ authBusy: true, authNotice: null });
      try {
        const provider = getCloudProvider();
        const sess = await provider.signInWithEmail({ email, password, rememberMe });
        applyAuthenticatedSession(sess, Boolean(get().user), true);
        set({ authModalOpen: false, authBusy: false });
        soundEngine.playUiSuccess();
        useAppStore.getState().pushToast({
          kind: 'info',
          title: `Welcome back, ${sess.user?.displayName ?? 'Player'}`,
          subtitle: 'Cloud progress & GlitchCoins restored.',
        });
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sign in.';
        set({ authBusy: false, authNotice: msg });
        return { ok: false, message: msg };
      }
    },

    continueWithGoogle: async (input) => {
      set({ authBusy: true, authNotice: null });
      try {
        const provider = getCloudProvider();
        const res = await provider.startGoogleSignIn({ rememberMe: input?.rememberMe });
        if (!res.redirected) {
          const msg = res.message || 'Google sign-in is currently unavailable.';
          set({ authBusy: false, authNotice: msg });
          return { ok: false, message: msg };
        }
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start Google sign-in.';
        set({ authBusy: false, authNotice: msg });
        return { ok: false, message: msg };
      }
    },

    requestPasswordReset: async (email) => {
      set({ authBusy: true, authNotice: null });
      try {
        const provider = getCloudProvider();
        const res = await provider.requestPasswordReset(email);
        set({ authBusy: false, authNotice: res.message });
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to process password reset.';
        set({ authBusy: false, authNotice: msg });
        return { sent: false, emailDeliveryConfigured: false, message: msg };
      }
    },

    completePasswordReset: async (newPassword) => {
      set({ authBusy: true, authNotice: null });
      try {
        const provider = getCloudProvider();
        const res = await provider.completePasswordReset({
          token: get().recoveryToken ?? undefined,
          inviteToken: get().inviteToken ?? undefined,
          newPassword,
        });
        const activeSession = await provider.getSession(GLITCHWORKS_GAME_ID).catch(() => null);
        if (activeSession?.authenticated && activeSession.user) {
          applyAuthenticatedSession(activeSession, true, true);
          set({
            authBusy: false,
            recoveryToken: null,
            inviteToken: null,
            authModalOpen: false,
            authModalTab: 'signin',
            authNotice: null,
          });
          useAppStore.getState().pushToast({
            kind: 'info',
            title: 'Password Saved',
            subtitle: res.message,
          });
          return { ok: true, message: res.message };
        }
        set({
          authBusy: false,
          recoveryToken: null,
          inviteToken: null,
          authModalTab: 'signin',
          authNotice: res.message,
        });
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update password.';
        set({ authBusy: false, authNotice: msg });
        return { ok: false, message: msg };
      }
    },

    signOut: async () => {
      clearTimers();
      const curUser = get().user;
      try {
        // Attempt quick final flush of pending ops before signing out if online
        if (curUser && isBrowserOnline() && loadPendingSyncQueue(curUser.id).length > 0) {
          await get().flushPendingQueue().catch(() => undefined);
        }
        await getCloudProvider().signOut();
      } catch {
        // Proceed with local sign-out even if server was temporarily unreachable
      }

      // Restore preserved local guest save (never leak Account A's save into guest/Account B!)
      clearLastActiveUserId();
      const restoredGuest = loadGuestBackup() ?? createDefaultSaveData();
      persistSaveToStorage(restoredGuest);
      useAppStore.setState({ save: restoredGuest });

      set({
        user: null,
        cloudRevision: 0,
        syncStatus: 'guest',
        lastSyncedAt: null,
        syncError: null,
        pendingCount: 0,
        profileModalOpen: false,
        migrationPrompt: null,
        walletLedger: [],
      });

      useAppStore.getState().pushToast({
        kind: 'info',
        title: 'Signed out',
        subtitle: 'Playing as guest. Your cloud progress remains safely saved.',
      });
    },

    updateProfile: async (patch) => {
      if (!get().user) return { ok: false, message: 'Please sign in first.' };
      try {
        const updated = await getCloudProvider().updateProfile(patch);
        set({ user: updated });
        useAppStore.getState().pushToast({
          kind: 'info',
          title: 'Profile updated',
          subtitle: `Display name: ${updated.displayName}`,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Unable to update profile.',
        };
      }
    },

    changePassword: async (input) => {
      if (!get().user) return { ok: false, message: 'Please sign in first.' };
      try {
        const res = await getCloudProvider().changePassword(input);
        useAppStore.getState().pushToast({
          kind: 'info',
          title: 'Password updated',
          subtitle: res.message,
        });
        return { ok: true, message: res.message };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Unable to change password.',
        };
      }
    },

    loadWalletLedger: async () => {
      if (!get().user || !isBrowserOnline()) return;
      set({ ledgerLoading: true });
      try {
        const res = await getCloudProvider().getWalletLedger(25);
        const curUser = get().user;
        if (curUser) {
          set({
            walletLedger: res.transactions,
            user: { ...curUser, walletBalance: res.walletBalance },
          });
        }
      } catch {
        // Leave existing list untouched
      } finally {
        set({ ledgerLoading: false });
      }
    },

    confirmGuestMigration: async () => {
      const { user, migrationPrompt } = get();
      if (!user || !migrationPrompt) return null;
      set({ migrationBusy: true, syncStatus: 'syncing', syncError: null });
      try {
        const cloudSave = useAppStore.getState().save;
        const result = await getCloudProvider().migrateGuestProgress(
          migrationPrompt.guestSave,
          cloudSave,
          migrationPrompt.preview.migrationKey,
          GLITCHWORKS_GAME_ID
        );

        markMigrationKeyHandled(user.id, migrationPrompt.preview.migrationKey);
        const updatedSave = { ...result.save, glitchCoins: result.walletBalance };
        applyAuthoritativeSaveToApp(updatedSave, user.id, result.revision);

        set({
          user: { ...user, walletBalance: result.walletBalance },
          cloudRevision: result.revision,
          syncStatus: 'synced',
          lastSyncedAt: Date.now(),
          migrationPrompt: null,
          migrationBusy: false,
        });

        soundEngine.playUiSuccess();
        useAppStore.getState().pushToast({
          kind: result.alreadyMigrated ? 'info' : 'reward',
          title: result.alreadyMigrated
            ? 'Local progress already transferred'
            : 'Guest progress transferred!',
          subtitle: result.alreadyMigrated
            ? 'Duplicate rewards were prevented automatically.'
            : `${result.chambersMerged} chambers · ${result.achievementsMerged} achievements · +${result.coinsGranted} GC`,
        });
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Migration failed. Please try again.';
        set({
          migrationBusy: false,
          syncStatus: isBrowserOnline() ? 'failed' : 'offline',
          syncError: msg,
        });
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Transfer failed',
          subtitle: msg,
        });
        return null;
      }
    },

    queueReward: (reward) => {
      const user = get().user;
      if (!user) return;
      const queued = enqueuePendingSyncOp({
        id: `rew_${reward.idempotencyKey}`,
        userId: user.id,
        type: 'reward',
        payload: reward,
        createdAt: Date.now(),
      });
      set({
        pendingCount: queued.length,
        syncStatus: isBrowserOnline() ? 'pending' : 'offline',
      });
      if (isBrowserOnline()) {
        void get().flushPendingQueue();
      }
    },

    queueLeaderboardEntry: (entry) => {
      const user = get().user;
      if (!user) return;
      const queued = enqueuePendingSyncOp({
        id: `lb_${entry.id}`,
        userId: user.id,
        type: 'leaderboard',
        payload: entry,
        createdAt: Date.now(),
      });
      set({
        pendingCount: queued.length,
        syncStatus: isBrowserOnline() ? 'pending' : 'offline',
      });
      if (isBrowserOnline()) {
        void get().flushPendingQueue();
      }
    },

    scheduleSaveSync: () => {
      const user = get().user;
      if (!user) return;
      const queued = enqueuePendingSyncOp({
        id: `save_${user.id}`,
        userId: user.id,
        type: 'save',
        createdAt: Date.now(),
      });
      set({
        pendingCount: queued.length,
        syncStatus: isBrowserOnline() ? 'pending' : 'offline',
      });

      if (!isBrowserOnline()) return;
      if (saveDebounceTimer !== null) window.clearTimeout(saveDebounceTimer);
      saveDebounceTimer = window.setTimeout(() => {
        saveDebounceTimer = null;
        void get().flushPendingQueue();
      }, 650);
    },

    flushPendingQueue: async () => {
      const user = get().user;
      if (!user || flushing) return;
      if (!isBrowserOnline()) {
        set({ syncStatus: 'offline' });
        return;
      }

      const allOps = loadPendingSyncQueue();
      const userOps = allOps.filter((o) => o.userId === user.id);
      if (userOps.length === 0) {
        set({ syncStatus: 'synced', pendingCount: 0, syncError: null });
        return;
      }

      flushing = true;
      set({ syncStatus: 'syncing', syncError: null });

      const provider = getCloudProvider();
      const remainingOther = allOps.filter((o) => o.userId !== user.id);
      const remainingUser = [...userOps];

      // Always execute reward claims BEFORE save sync so level_clear checks pre-sync first-clear state!
      remainingUser.sort((a, b) => {
        const rank = (t: string) => (t === 'reward' ? 0 : t === 'leaderboard' ? 1 : 2);
        return rank(a.type) - rank(b.type) || a.createdAt - b.createdAt;
      });

      try {
        while (remainingUser.length > 0) {
          const op = remainingUser[0];
          if (op.type === 'reward') {
            const res = await provider.claimReward(op.payload, GLITCHWORKS_GAME_ID);
            const curUser = get().user;
            if (curUser) {
              set({ user: { ...curUser, walletBalance: res.walletBalance } });
            }
          } else if (op.type === 'leaderboard') {
            await provider.submitLeaderboardScore(op.payload, GLITCHWORKS_GAME_ID);
          } else if (op.type === 'save') {
            const localSave = useAppStore.getState().save;
            const synced = await provider.syncSave(localSave, get().cloudRevision, GLITCHWORKS_GAME_ID);
            const authSave = { ...synced.save, glitchCoins: synced.walletBalance };
            applyAuthoritativeSaveToApp(authSave, user.id, synced.revision);
            const curUser = get().user;
            if (curUser) {
              set({
                user: { ...curUser, walletBalance: synced.walletBalance },
                cloudRevision: synced.revision,
              });
            }
          }
          remainingUser.shift();
          // Re-read current storage to preserve any new ops enqueued concurrently during the await
          const latestAll = loadPendingSyncQueue();
          const latestOther = latestAll.filter((o) => o.userId !== user.id);
          const handledId = op.id;
          const remainingIds = new Set(remainingUser.map((o) => o.id));
          const newlyAdded = latestAll.filter(
            (o) => o.userId === user.id && o.id !== handledId && !remainingIds.has(o.id)
          );
          if (newlyAdded.length > 0) {
            remainingUser.push(...newlyAdded);
            remainingUser.sort((a, b) => {
              const rank = (t: string) => (t === 'reward' ? 0 : t === 'leaderboard' ? 1 : 2);
              return rank(a.type) - rank(b.type) || a.createdAt - b.createdAt;
            });
          }
          persistPendingSyncQueue([...latestOther, ...remainingUser]);
        }

        // Keep GlitchCoin balance mirrored cleanly into app save even if only rewards flushed
        const latestUser = get().user;
        if (latestUser) {
          const curSave = useAppStore.getState().save;
          if (curSave.glitchCoins !== latestUser.walletBalance) {
            applyAuthoritativeSaveToApp(
              { ...curSave, glitchCoins: latestUser.walletBalance },
              latestUser.id,
              get().cloudRevision
            );
          }
        }

        retryAttempt = 0;
        set({
          syncStatus: 'synced',
          lastSyncedAt: Date.now(),
          syncError: null,
          pendingCount: 0,
        });
      } catch (err) {
        persistPendingSyncQueue([...remainingOther, ...remainingUser]);
        const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
        const online = isBrowserOnline();
        set({
          syncStatus: online ? 'failed' : 'offline',
          syncError: msg,
          pendingCount: remainingUser.length,
        });
        if (online) scheduleRetry();
      } finally {
        flushing = false;
      }
    },

    syncNow: async () => {
      const user = get().user;
      if (!user) return;
      if (!isBrowserOnline()) {
        set({ syncStatus: 'offline' });
        return;
      }
      enqueuePendingSyncOp({
        id: `save_${user.id}_${makeId('m')}`,
        userId: user.id,
        type: 'save',
        createdAt: Date.now(),
      });
      await get().flushPendingQueue();
    },

    refreshFromCloud: async () => {
      const user = get().user;
      if (!user || flushing) return;
      if (!isBrowserOnline()) {
        set({ syncStatus: 'offline' });
        return;
      }
      const pending = loadPendingSyncQueue(user.id);
      if (pending.length > 0) {
        await get().flushPendingQueue();
        return;
      }
      set({ syncStatus: 'syncing', syncError: null });
      try {
        const fetched = await getCloudProvider().fetchSave(GLITCHWORKS_GAME_ID);
        const curSave = useAppStore.getState().save;
        const merged = mergeSaveData(fetched.save, curSave, {
          authoritativeWalletBalance: fetched.walletBalance,
          allowIncomingCosmetics: false,
        });
        applyAuthoritativeSaveToApp(merged, user.id, fetched.revision);
        set({
          user: { ...user, walletBalance: fetched.walletBalance },
          cloudRevision: fetched.revision,
          syncStatus: 'synced',
          lastSyncedAt: Date.now(),
          syncError: null,
        });
      } catch (err) {
        set({
          syncStatus: isBrowserOnline() ? 'failed' : 'offline',
          syncError: err instanceof Error ? err.message : 'Unable to refresh cloud save.',
        });
        scheduleRetry();
      }
    },

    purchaseCosmeticAuthoritative: async (itemId) => {
      const user = get().user;
      if (!user) return false;
      const item = getCosmeticById(itemId);
      if (!isBrowserOnline()) {
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Offline — purchase paused',
          subtitle: 'Reconnect to verify your GlitchCoin balance and unlock cosmetics.',
        });
        return false;
      }

      // Flush any earned pending rewards first so the server balance reflects recent clears
      if (loadPendingSyncQueue(user.id).length > 0) {
        await get().flushPendingQueue();
      }

      set({ syncStatus: 'syncing', syncError: null });
      try {
        const res = await getCloudProvider().purchaseCosmetic(itemId, true, GLITCHWORKS_GAME_ID);
        if (!res.ok) {
          // Reconcile displayed balance with authoritative server balance
          const curSave = useAppStore.getState().save;
          applyAuthoritativeSaveToApp(
            { ...curSave, glitchCoins: res.walletBalance },
            user.id,
            get().cloudRevision
          );
          set({
            user: { ...user, walletBalance: res.walletBalance },
            syncStatus: 'synced',
            lastSyncedAt: Date.now(),
          });
          useAppStore.getState().pushToast({
            kind: 'warning',
            title: 'Not enough GlitchCoins',
            subtitle: `Verified account balance: ${res.walletBalance} GC.`,
          });
          return false;
        }

        const nextSave = res.save
          ? equipCosmeticItem({ ...res.save, glitchCoins: res.walletBalance }, itemId)
          : equipCosmeticItem(
              {
                ...useAppStore.getState().save,
                glitchCoins: res.walletBalance,
                ownedCosmetics: Array.from(
                  new Set([...useAppStore.getState().save.ownedCosmetics, itemId])
                ),
              },
              itemId
            );
        const { nextSave: evaluatedSave, newlyUnlocked } = evaluateAchievements(nextSave);
        const nextRev = res.revision ?? get().cloudRevision + 1;
        applyAuthoritativeSaveToApp(
          { ...evaluatedSave, glitchCoins: res.walletBalance },
          user.id,
          nextRev
        );
        set({
          user: { ...user, walletBalance: res.walletBalance },
          cloudRevision: nextRev,
          syncStatus: 'synced',
          lastSyncedAt: Date.now(),
        });
        for (const ach of newlyUnlocked) {
          get().queueReward({
            kind: 'achievement',
            refId: ach.id,
            idempotencyKey: `ach_${ach.id}`,
          });
          useAppStore.getState().pushToast({
            kind: 'achievement',
            title: `Achievement: ${ach.name}`,
            subtitle: `+${ach.coins} GlitchCoins · +${ach.xp} XP`,
          });
        }
        if (newlyUnlocked.length > 0) {
          get().scheduleSaveSync();
        }
        soundEngine.playUiSuccess();
        useAppStore.getState().pushToast({
          kind: 'reward',
          title: `Unlocked: ${item.name}`,
          subtitle: `Synced to your GlitchWorks account · ${res.walletBalance} GC left.`,
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to complete purchase.';
        set({
          syncStatus: isBrowserOnline() ? 'failed' : 'offline',
          syncError: msg,
        });
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Purchase failed',
          subtitle: msg,
        });
        return false;
      }
    },

    purchaseAssistanceAuthoritative: async (levelId, product) => {
      const user = get().user;
      if (!user) return null;
      if (!isBrowserOnline()) {
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Offline — assistance purchase paused',
          subtitle: 'Reconnect to verify your GlitchCoins. Your local progress is untouched.',
        });
        return null;
      }
      const provider = getCloudProvider();
      if (!provider.purchaseAssistance) return null;

      // Flush pending earned rewards so the server-side balance reflects recent clears.
      if (loadPendingSyncQueue(user.id).length > 0) {
        await get().flushPendingQueue();
      }

      set({ syncStatus: 'syncing', syncError: null });
      try {
        const res = await provider.purchaseAssistance(levelId, product, GLITCHWORKS_GAME_ID);
        if (!res.ok) {
          const curSave = useAppStore.getState().save;
          applyAuthoritativeSaveToApp(
            { ...curSave, glitchCoins: res.walletBalance },
            user.id,
            get().cloudRevision
          );
          set({
            user: { ...user, walletBalance: res.walletBalance },
            syncStatus: 'synced',
            lastSyncedAt: Date.now(),
          });
          useAppStore.getState().pushToast({
            kind: 'warning',
            title:
              res.code === 'NOT_ELIGIBLE'
                ? 'Temporal Assistance locked'
                : 'Not enough GlitchCoins',
            subtitle:
              res.code === 'NOT_ELIGIBLE'
                ? `Genuine attempts required: ${res.attempts ?? 0}/${res.requiredAttempts ?? 5}.`
                : `Verified account balance: ${res.walletBalance} GC.`,
          });
          return {
            ok: false,
            alreadyOwned: Boolean(res.alreadyOwned),
            pricePaid: 0,
            code: res.code,
          };
        }

        const serverSave = res.save
          ? { ...res.save, glitchCoins: res.walletBalance }
          : useAppStore.getState().save;
        const { nextSave, newlyUnlocked } = evaluateAchievements(serverSave);
        const nextRev = res.revision ?? get().cloudRevision + 1;
        applyAuthoritativeSaveToApp({ ...nextSave, glitchCoins: res.walletBalance }, user.id, nextRev);
        set({
          user: { ...user, walletBalance: res.walletBalance },
          cloudRevision: nextRev,
          syncStatus: 'synced',
          lastSyncedAt: Date.now(),
        });
        for (const ach of newlyUnlocked) {
          get().queueReward({
            kind: 'achievement',
            refId: ach.id,
            idempotencyKey: `ach_${ach.id}`,
          });
          useAppStore.getState().pushToast({
            kind: 'achievement',
            title: `Achievement: ${ach.name}`,
            subtitle: `+${ach.coins} GlitchCoins · +${ach.xp} XP`,
          });
        }
        if (newlyUnlocked.length > 0) get().scheduleSaveSync();
        return {
          ok: true,
          alreadyOwned: Boolean(res.alreadyOwned),
          pricePaid: Number(res.pricePaid ?? 0),
          code: res.code,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to complete assistance purchase.';
        set({ syncStatus: isBrowserOnline() ? 'failed' : 'offline', syncError: msg });
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Assistance purchase failed',
          subtitle: msg,
        });
        return null;
      }
    },

    cleanupListeners: () => {
      clearTimers();
      listenersDetach?.();
      listenersDetach = null;
    },
  };
});
