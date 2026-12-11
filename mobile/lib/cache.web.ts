/**
 * Web offline cache adapter backed by IndexedDB (F10).
 * Separated into cache.web.ts so Metro never bundles expo-sqlite for web.
 */
const DB_NAME = 'vortex_cache';
const STORE_NAME = 'kv';

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    if (typeof indexedDB === 'undefined') return null;
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        try {
          resolve(req.result ? (JSON.parse(req.result) as T) : null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  },

  async set<T>(key: string, value: T): Promise<void> {
    if (typeof indexedDB === 'undefined') return;
    const raw = JSON.stringify(value);
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(raw, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async deleteByPrefix(prefix: string): Promise<void> {
    if (!prefix || typeof indexedDB === 'undefined') return;
    const db = await openIndexedDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
          cursor.delete();
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
