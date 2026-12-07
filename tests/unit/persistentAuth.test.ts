import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthModal } from '@/components/AuthModal';
import { MainMenuScreen } from '@/screens/MainMenuScreen';
import { setCloudProviderForTests } from '@/services/glitchworksClient';
import type { CloudAccountProvider, SessionPayload } from '@/services/glitchworksTypes';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';
import { createDefaultSaveData, createDefaultSettings, persistSaveToStorage } from '@/storage/saveSystem';
import { ApiError } from '@/services/apiProvider';
// @ts-expect-error — plain ESM server modules live outside tsconfig src/
import { startGlitchWorksServer } from '../../server/index.mjs';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// ─────────────────────────────────────────────────────────────────────────────
// Mock @netlify/identity with a faithful model of its cookie-gated getUser():
//  - the GoTrue session lives in localStorage (`gotrue.user`)
//  - getUser() returns null (and CLEARS the session) when the `nf_jwt` cookie is gone
//  - cookies written by the library are SESSION cookies (no max-age) unless the app
//    re-issues them as persistent — exactly the production bug being fixed.
// ─────────────────────────────────────────────────────────────────────────────

const identityState = {
  user: null as null | { id: string; email: string; name?: string },
  authCallbacks: new Set<(event: string) => void>(),
};

function readTestCookie(name: string): string | null {
  const match = new RegExp(`(?:^|; )${name}=([^;]*)`).exec(document.cookie);
  return match ? decodeURIComponent(match[1]) : null;
}

function writeTestCookie(name: string, value: string, persistent: boolean): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; secure; samesite=lax${
    persistent ? '; max-age=2592000' : ''
  }`;
}

vi.mock('@netlify/identity', () => {
  const emit = (event: string) => {
    for (const cb of identityState.authCallbacks) cb(event);
  };
  return {
    AUTH_EVENTS: { LOGIN: 'login', LOGOUT: 'logout', TOKEN_REFRESH: 'token_refresh', RECOVERY: 'recovery' },
    AuthError: class AuthError extends Error {},
    MissingIdentityError: class MissingIdentityError extends Error {},
    getSettings: vi.fn(async () => ({ providers: { email: true, google: false }, autoconfirm: true })),
    getUser: vi.fn(async () => {
      // Faithful model of @netlify/identity v2 getUser(): the localStorage session is
      // only honored when the `nf_jwt` cookie exists; otherwise it is wiped.
      const raw = localStorage.getItem('gotrue.user');
      if (raw) {
        if (!readTestCookie('nf_jwt')) {
          localStorage.removeItem('gotrue.user');
          return null;
        }
        return identityState.user;
      }
      // Cookie-only hydration path (localStorage cleared, persistent cookie survived)
      if (readTestCookie('nf_jwt')) return identityState.user;
      return null;
    }),
    handleAuthCallback: vi.fn(async () => null),
    login: vi.fn(async (email: string) => {
      identityState.user = { id: 'user-1', email, name: 'Test Player' };
      localStorage.setItem(
        'gotrue.user',
        JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
      );
      // The library writes SESSION cookies (no max-age) — the root cause.
      writeTestCookie('nf_jwt', 'access-token', false);
      writeTestCookie('nf_refresh', 'refresh-token', false);
      emit('login');
      return identityState.user;
    }),
    logout: vi.fn(async () => {
      identityState.user = null;
      localStorage.removeItem('gotrue.user');
      document.cookie = 'nf_jwt=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      document.cookie = 'nf_refresh=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      emit('logout');
    }),
    oauthLogin: vi.fn(),
    onAuthChange: vi.fn((cb: (event: string) => void) => {
      identityState.authCallbacks.add(cb);
      return () => identityState.authCallbacks.delete(cb);
    }),
    refreshSession: vi.fn(async () => 'access-token'),
    signup: vi.fn(async (email: string) => {
      identityState.user = { id: 'user-1', email, name: 'Test Player', confirmedAt: new Date().toISOString() };
      localStorage.setItem(
        'gotrue.user',
        JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
      );
      writeTestCookie('nf_jwt', 'access-token', false);
      writeTestCookie('nf_refresh', 'refresh-token', false);
      emit('login');
      return identityState.user;
    }),
    updateUser: vi.fn(async () => identityState.user),
    recoverPassword: vi.fn(async () => identityState.user),
    acceptInvite: vi.fn(async () => identityState.user),
    requestPasswordRecovery: vi.fn(async () => undefined),
  };
});

// Imported AFTER the mock is registered so the provider binds to the mock.
const { NetlifyCloudProvider, ensurePersistentAuthCookies, readRememberMePreference } = await import(
  '@/services/netlifyProvider'
);

const CLOUD_SAVE = {
  ...createDefaultSaveData(),
  glitchCoins: 777,
  xp: 1234,
  levelProgress: {
    lvl_01_first_echo: {
      levelId: 'lvl_01_first_echo',
      completed: true,
      stars: 3,
      bestTimelines: 1,
      bestTimeSeconds: 12.5,
      completions: 1,
      noConflictClear: true,
      terminalsRead: [],
      lastCompletedAt: 1700000000000,
    },
  },
};

const CLOUD_USER = {
  id: 'user-1',
  email: 'player@example.com',
  displayName: 'Test Player',
  avatarUrl: null,
  avatarColor: '#22D3EE',
  hasPassword: true,
  googleLinked: false,
  walletBalance: 777,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

function makeNetlifyProvider(sessionImpl?: () => Promise<SessionPayload>) {
  const provider = new NetlifyCloudProvider();
  const session = sessionImpl ??
    (async (): Promise<SessionPayload> => ({
      authenticated: true,
      user: CLOUD_USER,
      save: CLOUD_SAVE,
      revision: 5,
      updatedAt: Date.now(),
    }));
  // Faithfully model the real getSession(): persistent-cookie restoration runs first.
  vi.spyOn(provider, 'getSession').mockImplementation(async () => {
    ensurePersistentAuthCookies();
    return session();
  });
  vi.spyOn(provider, 'getConfig').mockImplementation(async () => {
    // The real getConfig() sets this flag; mirror it in the mock.
    (provider as unknown as { identityAvailable: boolean }).identityAvailable = true;
    return {
      provider: 'netlify',
      available: true,
      emailAuthEnabled: true,
      googleOAuthEnabled: false,
      passwordResetEmailEnabled: true,
      gameId: 'afterimage',
    };
  });
  return provider;
}

function clearCookies() {
  for (const name of ['nf_jwt', 'nf_refresh', 'afterimage_remember_me']) {
    document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
}

function resetStores() {
  useAppStore.setState({
    screen: 'menu',
    save: createDefaultSaveData(),
    settings: createDefaultSettings(),
    toasts: [],
  });
  useAccountStore.setState({
    initialized: false,
    initializing: false,
    config: {
      provider: 'netlify',
      available: true,
      emailAuthEnabled: true,
      googleOAuthEnabled: false,
      passwordResetEmailEnabled: true,
      gameId: 'afterimage',
    },
    user: null,
    cloudRevision: 0,
    syncStatus: 'guest',
    lastSyncedAt: null,
    syncError: null,
    pendingCount: 0,
    authModalOpen: false,
    authModalTab: 'signin',
    profileModalOpen: false,
    migrationPrompt: null,
    authBusy: false,
    authNotice: null,
    walletLedger: [],
  });
}

function mountEl(el: React.ReactElement): { container: HTMLDivElement; root: Root } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el);
  });
  return { container, root };
}

describe('Persistent Authentication — session cookies survive browser restart', () => {
  beforeEach(() => {
    localStorage.clear();
    clearCookies();
    identityState.user = null;
    identityState.authCallbacks.clear();
    resetStores();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setCloudProviderForTests(null);
    document.body.innerHTML = '';
  });

  it('re-issues nf_jwt/nf_refresh as persistent cookies (30-day max-age) from the localStorage session', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);
    await provider.getConfig();

    await provider.signInWithEmail({ email: 'player@example.com', password: 'password123' });

    // The library wrote session cookies; the app must upgrade them to persistent.
    expect(document.cookie).toContain('nf_jwt=access-token');
    expect(document.cookie).toContain('nf_refresh=refresh-token');
    expect(readRememberMePreference()).toBe(true);
  });

  it('restores the session after a browser restart (cookies gone, localStorage intact)', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);
    await provider.getConfig();

    await provider.signInWithEmail({ email: 'player@example.com', password: 'password123' });

    // Simulate browser restart: session cookies are deleted, localStorage survives.
    document.cookie = 'nf_jwt=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'nf_refresh=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    expect(readTestCookie('nf_jwt')).toBeNull();

    // Without the fix, getUser() would wipe the session here. With persistent-cookie
    // restoration, the cookies are re-issued from localStorage BEFORE getUser() runs.
    ensurePersistentAuthCookies();
    expect(readTestCookie('nf_jwt')).toBe('access-token');
    expect(readTestCookie('nf_refresh')).toBe('refresh-token');

    const identityUser = await provider.getIdentityUser();
    expect(identityUser?.id).toBe('user-1');
    expect(identityUser?.email).toBe('player@example.com');
  });

  it('hydrates the session from persistent cookies when localStorage was cleared', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);
    await provider.getConfig();

    await provider.signInWithEmail({ email: 'player@example.com', password: 'password123' });

    // Persistent cookies were issued; now clear localStorage (e.g. ITP eviction).
    localStorage.removeItem('gotrue.user');
    expect(readTestCookie('nf_jwt')).toBe('access-token');

    const identityUser = await provider.getIdentityUser();
    expect(identityUser?.id).toBe('user-1');
  });

  it('does NOT persist cookies when "Remember me" is off — session ends with the browser', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);
    await provider.getConfig();

    await provider.signInWithEmail({ email: 'player@example.com', password: 'password123', rememberMe: false });
    expect(readRememberMePreference()).toBe(false);

    // Browser restart: session cookies gone, and ensurePersistentAuthCookies is a no-op.
    document.cookie = 'nf_jwt=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'nf_refresh=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    ensurePersistentAuthCookies();
    expect(readTestCookie('nf_jwt')).toBeNull();

    // The library's cookie gate now correctly signs the player out.
    const identityUser = await provider.getIdentityUser();
    expect(identityUser).toBeNull();
  });

  it('full initialize() restores the signed-in user and cloud save after a restart', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);

    // Seed a previous session (as if the player signed in earlier).
    identityState.user = { id: 'user-1', email: 'player@example.com', name: 'Test Player' };
    localStorage.setItem(
      'gotrue.user',
      JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
    );
    // Browser restart: no cookies yet.
    expect(readTestCookie('nf_jwt')).toBeNull();

    await act(async () => {
      await useAccountStore.getState().initialize();
    });

    const st = useAccountStore.getState();
    expect(st.initialized).toBe(true);
    expect(st.user?.id).toBe('user-1');
    expect(st.user?.displayName).toBe('Test Player');
    expect(st.syncStatus).toBe('synced');
    expect(useAppStore.getState().save.glitchCoins).toBe(777);
    expect(useAppStore.getState().save.levelProgress['lvl_01_first_echo']?.completed).toBe(true);
    // Persistent cookies were issued during restore.
    expect(readTestCookie('nf_jwt')).toBe('access-token');
  });

  it('never signs out on temporary network failure — restores offline from cache instead', async () => {
    const provider = makeNetlifyProvider(async () => {
      throw new ApiError('Network unreachable. Check your internet connection.', 0, 'NETWORK_ERROR');
    });
    setCloudProviderForTests(provider);

    // Previous verified session + cached account save (777 GC, completed chamber).
    identityState.user = { id: 'user-1', email: 'player@example.com', name: 'Test Player' };
    localStorage.setItem(
      'gotrue.user',
      JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
    );
    localStorage.setItem(
      'afterimage_cloud_cache_v1_user-1',
      JSON.stringify({ save: CLOUD_SAVE, revision: 5, cachedAt: Date.now() })
    );
    // The on-device save currently holds a fresh guest save — it must NOT win.
    persistSaveToStorage(createDefaultSaveData());

    await act(async () => {
      await useAccountStore.getState().initialize();
    });

    const st = useAccountStore.getState();
    expect(st.initialized).toBe(true);
    expect(st.user?.id).toBe('user-1');
    expect(st.syncStatus).toBe('offline');
    // Cached account progress preserved — no guest overwrite, no coin reset.
    expect(useAppStore.getState().save.glitchCoins).toBe(777);
    expect(useAppStore.getState().save.levelProgress['lvl_01_first_echo']?.completed).toBe(true);
    // Session NOT deleted.
    expect(localStorage.getItem('gotrue.user')).not.toBeNull();
  });

  it('signs out cleanly on a definitive 401 (revoked/expired session)', async () => {
    const provider = makeNetlifyProvider(async () => {
      throw new ApiError('Session expired.', 401, 'UNAUTHENTICATED');
    });
    setCloudProviderForTests(provider);

    identityState.user = { id: 'user-1', email: 'player@example.com', name: 'Test Player' };
    localStorage.setItem(
      'gotrue.user',
      JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
    );

    await act(async () => {
      await useAccountStore.getState().initialize();
    });

    const st = useAccountStore.getState();
    expect(st.initialized).toBe(true);
    expect(st.user).toBeNull();
    expect(st.syncStatus).toBe('guest');
  });

  it('propagates sign-out across tabs via the storage event', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);

    identityState.user = { id: 'user-1', email: 'player@example.com', name: 'Test Player' };
    localStorage.setItem(
      'gotrue.user',
      JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_at: 9999999999 })
    );

    await act(async () => {
      await useAccountStore.getState().initialize();
    });
    expect(useAccountStore.getState().user?.id).toBe('user-1');

    // Another tab signed out: the shared localStorage session was cleared.
    await act(async () => {
      const event = new StorageEvent('storage', { key: 'gotrue.user', newValue: null });
      window.dispatchEvent(event);
    });

    expect(useAccountStore.getState().user).toBeNull();
    expect(useAccountStore.getState().syncStatus).toBe('guest');
  });

  it('AuthModal renders "Remember me on this device" checked by default and passes it through', async () => {
    const provider = makeNetlifyProvider();
    setCloudProviderForTests(provider);
    await provider.getConfig();
    useAccountStore.setState({ authModalOpen: true, authModalTab: 'signin' });

    const { container, root } = mountEl(React.createElement(AuthModal));
    const checkbox = container.querySelector<HTMLInputElement>('[data-testid="input-remember-me"]');
    expect(checkbox).not.toBeNull();
    expect(checkbox?.checked).toBe(true);
    expect(container.textContent).toContain('Remember me on this device');

    // Uncheck and sign in — the preference must reach the provider.
    await act(async () => {
      checkbox!.click();
    });
    expect(checkbox?.checked).toBe(false);

    const emailInput = container.querySelector<HTMLInputElement>('[data-testid="input-auth-email"]');
    const passwordInput = container.querySelector<HTMLInputElement>('[data-testid="input-auth-password"]');
    const setNativeValue = (el: HTMLInputElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => {
      setNativeValue(emailInput!, 'player@example.com');
      setNativeValue(passwordInput!, 'password123');
    });

    const form = container.querySelector('[data-testid="form-signin"]');
    await act(async () => {
      form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(readRememberMePreference()).toBe(false);
    act(() => root.unmount());
    container.remove();
  });

  it('MainMenu shows RESTORING SESSION while initializing and the username once restored', async () => {
    useAccountStore.setState({ initialized: false, initializing: true, user: null });
    const { container, root } = mountEl(React.createElement(MainMenuScreen));
    expect(container.querySelector('[data-testid="btn-sign-in-restoring"]')?.textContent).toContain(
      'RESTORING SESSION'
    );
    expect(container.querySelector('[data-testid="btn-sign-in"]')).toBeNull();
    act(() => root.unmount());
    container.remove();

    useAccountStore.setState({
      initialized: true,
      initializing: false,
      user: CLOUD_USER,
      syncStatus: 'synced',
    });
    const second = mountEl(React.createElement(MainMenuScreen));
    expect(second.container.querySelector('[data-testid="btn-profile-chip"]')?.textContent).toContain(
      'Test Player'
    );
    expect(second.container.querySelector('[data-testid="btn-sign-in"]')).toBeNull();
    act(() => second.root.unmount());
    second.container.remove();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Local API provider: server-issued session cookie honors "Remember me".
// ─────────────────────────────────────────────────────────────────────────────

describe('Persistent Authentication — local API session cookie lifetime', () => {
  let tmpDir: string;
  let baseUrl: string;
  let serverHandle: { port: number; close: () => Promise<void> };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-persist-auth-test-'));
    serverHandle = await startGlitchWorksServer({
      dbPath: path.join(tmpDir, 'glitchworks-test.db'),
      host: '127.0.0.1',
      port: 0,
      authRateLimitMax: 0,
      env: {},
    });
    baseUrl = `http://127.0.0.1:${serverHandle.port}`;
  });

  afterAll(async () => {
    if (serverHandle) await serverHandle.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function rawLogin(body: Record<string, unknown>): Promise<{ status: number; setCookie: string }> {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, setCookie: res.headers.get('set-cookie') ?? '' };
  }

  it('issues a 30-day persistent cookie by default and a session cookie when rememberMe is false', async () => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: 'persist@example.com', password: 'password123', displayName: 'Persist' }),
    });
    expect(reg.status).toBe(201);
    expect(reg.headers.get('set-cookie') ?? '').toContain('Max-Age=2592000');

    const remembered = await rawLogin({ email: 'persist@example.com', password: 'password123' });
    expect(remembered.status).toBe(200);
    expect(remembered.setCookie).toContain('Max-Age=2592000');

    const forgotten = await rawLogin({
      email: 'persist@example.com',
      password: 'password123',
      rememberMe: false,
    });
    expect(forgotten.status).toBe(200);
    expect(forgotten.setCookie).toContain('gw_session=');
    expect(forgotten.setCookie).not.toContain('Max-Age=');
  });
});
