import type { SaveData } from '@/game/core/types';
import { sanitizeSaveData } from '@/storage/saveSystem';
import { ApiCloudProvider } from './apiProvider';
import type { CloudAccountProvider, PendingSyncOp } from './glitchworksTypes';
import { NetlifyCloudProvider } from './netlifyProvider';

export const GUEST_BACKUP_STORAGE_KEY = 'afterimage_guest_save_backup_v1';
export const PENDING_SYNC_STORAGE_KEY = 'afterimage_pending_sync_v1';
export const MIGRATED_KEYS_STORAGE_KEY = 'afterimage_migrated_keys_v1';
export const ACTIVE_USER_STORAGE_KEY = 'afterimage_active_user_v1';

type MetaEnv = Record<string, string | undefined>;

function readEnv(key: string): string {
  try {
    const env = (import.meta as ImportMeta & { env?: MetaEnv }).env;
    return (env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

let cachedProvider: CloudAccountProvider | null = null;
let testProviderOverride = false;

/**
 * Selects the active GlitchWorks Account backend:
 * 1. Native Netlify stack (@netlify/identity + Netlify Functions /api/* + @netlify/database)
 *    with zero frontend environment variables required.
 * 2. Local / self-hosted SQLite API server (`server/index.mjs`) when
 *    `VITE_GLITCHWORKS_API_URL` is configured explicitly or when `/api/auth/config`
 *    identifies `{ provider: "api" }` during local Vite development.
 */
export function resolveProviderKind(
  apiConfigPayload?: { provider?: string } | null,
  envOverride?: MetaEnv
): 'netlify' | 'api' {
  const explicitApiBase = envOverride
    ? (envOverride.VITE_GLITCHWORKS_API_URL ?? '').trim()
    : readEnv('VITE_GLITCHWORKS_API_URL');
  if (explicitApiBase) return 'api';
  if (apiConfigPayload?.provider === 'api') return 'api';
  return 'netlify';
}

export function getCloudProvider(): CloudAccountProvider {
  if (cachedProvider) return cachedProvider;
  const apiBase = readEnv('VITE_GLITCHWORKS_API_URL');
  if (apiBase) {
    cachedProvider = new ApiCloudProvider(apiBase);
    return cachedProvider;
  }
  cachedProvider = new NetlifyCloudProvider();
  return cachedProvider;
}

export async function resolveCloudProvider(): Promise<CloudAccountProvider> {
  if (testProviderOverride && cachedProvider) return cachedProvider;
  const apiBase = readEnv('VITE_GLITCHWORKS_API_URL');
  if (apiBase) {
    cachedProvider = new ApiCloudProvider(apiBase);
    return cachedProvider;
  }

  try {
    const res = await fetch('/api/auth/config', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as { provider?: string };
      if (resolveProviderKind(payload) === 'api') {
        cachedProvider = new ApiCloudProvider('');
        return cachedProvider;
      }
    }
  } catch {
    // Offline or no local API server — stick with native Netlify provider
  }

  if (!cachedProvider || cachedProvider.kind !== 'netlify') {
    cachedProvider = new NetlifyCloudProvider();
  }
  return cachedProvider;
}

export function setCloudProviderForTests(provider: CloudAccountProvider | null): void {
  cachedProvider = provider;
  testProviderOverride = provider !== null;
}

function safeStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    return undefined;
  }
  return undefined;
}

export function backupGuestSave(save: SaveData): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.setItem(GUEST_BACKUP_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

export function loadGuestBackup(): SaveData | null {
  const ls = safeStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(GUEST_BACKUP_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeSaveData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearGuestBackup(): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.removeItem(GUEST_BACKUP_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function setLastActiveUserId(userId: string): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.setItem(ACTIVE_USER_STORAGE_KEY, userId);
  } catch {
    // ignore
  }
}

export function loadLastActiveUserId(): string | null {
  const ls = safeStorage();
  if (!ls) return null;
  try {
    const val = ls.getItem(ACTIVE_USER_STORAGE_KEY);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearLastActiveUserId(): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.removeItem(ACTIVE_USER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveAccountCache(userId: string, save: SaveData, revision: number): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.setItem(`afterimage_cloud_cache_v1_${userId}`, JSON.stringify({ save, revision, cachedAt: Date.now() }));
  } catch {
    // ignore
  }
}

export function loadAccountCache(userId: string): { save: SaveData; revision: number } | null {
  const ls = safeStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(`afterimage_cloud_cache_v1_${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { save?: unknown; revision?: number };
    if (!parsed?.save) return null;
    return {
      save: sanitizeSaveData(parsed.save),
      revision: Number(parsed.revision) || 1,
    };
  } catch {
    return null;
  }
}

export function loadPendingSyncQueue(userId?: string): PendingSyncOp[] {
  const ls = safeStorage();
  if (!ls) return [];
  try {
    const raw = ls.getItem(PENDING_SYNC_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const list = arr.filter((x): x is PendingSyncOp => Boolean(x && typeof x.id === 'string' && typeof x.userId === 'string'));
    return userId ? list.filter((x) => x.userId === userId) : list;
  } catch {
    return [];
  }
}

export function persistPendingSyncQueue(ops: PendingSyncOp[]): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    ls.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(ops.slice(-150)));
  } catch {
    // ignore
  }
}

export function enqueuePendingSyncOp(op: PendingSyncOp): PendingSyncOp[] {
  const existing = loadPendingSyncQueue();
  // Coalesce duplicate trailing 'save' operations for the same user
  if (op.type === 'save') {
    const filtered = existing.filter((x) => !(x.userId === op.userId && x.type === 'save'));
    const next = [...filtered, op];
    persistPendingSyncQueue(next);
    return next.filter((x) => x.userId === op.userId);
  }
  if (existing.some((x) => x.id === op.id)) {
    return existing.filter((x) => x.userId === op.userId);
  }
  const next = [...existing, op];
  persistPendingSyncQueue(next);
  return next.filter((x) => x.userId === op.userId);
}

export function markMigrationKeyHandled(userId: string, migrationKey: string): void {
  const ls = safeStorage();
  if (!ls) return;
  try {
    const raw = ls.getItem(MIGRATED_KEYS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const list = new Set(Array.isArray(map[userId]) ? map[userId] : []);
    list.add(migrationKey);
    map[userId] = Array.from(list).slice(-40);
    ls.setItem(MIGRATED_KEYS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function isMigrationKeyHandled(userId: string, migrationKey: string): boolean {
  const ls = safeStorage();
  if (!ls) return false;
  try {
    const raw = ls.getItem(MIGRATED_KEYS_STORAGE_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, string[]>;
    return Array.isArray(map[userId]) && map[userId].includes(migrationKey);
  } catch {
    return false;
  }
}

export function isBrowserOnline(): boolean {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
  } catch {
    // ignore
  }
  return true;
}
