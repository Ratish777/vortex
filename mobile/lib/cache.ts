import * as SQLite from 'expo-sqlite';

/**
 * Native offline cache adapter backed by expo-sqlite (F10).
 * Web uses cache.web.ts (IndexedDB).
 */
const DB_NAME = 'vortex_cache.db';
const STORE_NAME = 'kv';

async function getSqliteDb() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS ${STORE_NAME} (k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL);`,
  );
  return db;
}

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const db = await getSqliteDb();
    const row = await db.getFirstAsync<{ v: string }>(`SELECT v FROM ${STORE_NAME} WHERE k = ?`, [
      key,
    ]);
    if (!row) return null;
    try {
      return JSON.parse(row.v) as T;
    } catch {
      return null;
    }
  },

  async set<T>(key: string, value: T): Promise<void> {
    const raw = JSON.stringify(value);
    const db = await getSqliteDb();
    await db.runAsync(`INSERT OR REPLACE INTO ${STORE_NAME} (k, v) VALUES (?, ?);`, [key, raw]);
  },

  async deleteByPrefix(prefix: string): Promise<void> {
    if (!prefix) return;
    const db = await getSqliteDb();
    await db.runAsync(`DELETE FROM ${STORE_NAME} WHERE k LIKE ?;`, [`${prefix}%`]);
  },
};
