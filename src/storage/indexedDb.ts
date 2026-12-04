import type { LevelDefinition, SavedReplay, TimelineRecording } from '@/game/core/types';

const DB_NAME = 'afterimage_glitchworks_db';
const DB_VERSION = 1;
const STORE_REPLAYS = 'replays';
const STORE_CUSTOM_LEVELS = 'custom_levels';
const STORE_TIMELINES = 'timelines';

interface MemoryFallback {
  replays: Map<string, SavedReplay>;
  customLevels: Map<string, LevelDefinition>;
  timelines: Map<string, TimelineRecording[]>;
}

const memoryFallback: MemoryFallback = {
  replays: new Map(),
  customLevels: new Map(),
  timelines: new Map(),
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_REPLAYS)) {
          db.createObjectStore(STORE_REPLAYS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_LEVELS)) {
          db.createObjectStore(STORE_CUSTOM_LEVELS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_TIMELINES)) {
          db.createObjectStore(STORE_TIMELINES, { keyPath: 'levelId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbPut<T>(storeName: string, value: T): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[] | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbDelete(storeName: string, key: string): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveReplayToDb(replay: SavedReplay): Promise<void> {
  memoryFallback.replays.set(replay.id, replay);
  await idbPut(STORE_REPLAYS, replay);
}

export async function loadAllReplaysFromDb(): Promise<SavedReplay[]> {
  const res = await idbGetAll<SavedReplay>(STORE_REPLAYS);
  const list = res ?? Array.from(memoryFallback.replays.values());
  return list.sort((a, b) => b.savedAt - a.savedAt).slice(0, 40);
}

export async function deleteReplayFromDb(id: string): Promise<void> {
  memoryFallback.replays.delete(id);
  await idbDelete(STORE_REPLAYS, id);
}

export async function saveCustomLevelToDb(level: LevelDefinition): Promise<void> {
  memoryFallback.customLevels.set(level.id, level);
  await idbPut(STORE_CUSTOM_LEVELS, level);
}

export async function loadCustomLevelsFromDb(): Promise<LevelDefinition[]> {
  const res = await idbGetAll<LevelDefinition>(STORE_CUSTOM_LEVELS);
  const list = res ?? Array.from(memoryFallback.customLevels.values());
  return list.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function deleteCustomLevelFromDb(id: string): Promise<void> {
  memoryFallback.customLevels.delete(id);
  await idbDelete(STORE_CUSTOM_LEVELS, id);
}

export async function saveLevelDraftTimelines(
  levelId: string,
  timelines: TimelineRecording[]
): Promise<void> {
  memoryFallback.timelines.set(levelId, timelines);
  await idbPut(STORE_TIMELINES, { levelId, timelines, updatedAt: Date.now() });
}

export async function loadLevelDraftTimelines(
  levelId: string
): Promise<TimelineRecording[] | null> {
  const rec = await idbGet<{ levelId: string; timelines: TimelineRecording[] }>(
    STORE_TIMELINES,
    levelId
  );
  if (rec && Array.isArray(rec.timelines)) return rec.timelines;
  return memoryFallback.timelines.get(levelId) ?? null;
}
