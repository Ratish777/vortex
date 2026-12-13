import * as SQLite from 'expo-sqlite';

const DB_NAME = 'vortex_auth.db';
const TABLE = 'kv';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(
        `CREATE TABLE IF NOT EXISTS ${TABLE} (k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL);`,
      );
      return db;
    })();
  }
  return dbPromise;
}

/**
 * ReactNativeAsyncStorage-compatible adapter backed by expo-sqlite so Firebase Auth
 * persists sessions across Android app force-stop and relaunch.
 */
export const authStorage = {
  async getItem(key: string): Promise<string | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ v: string }>(`SELECT v FROM ${TABLE} WHERE k = ?`, [key]);
    return row ? row.v : null;
  },

  async setItem(key: string, value: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`INSERT OR REPLACE INTO ${TABLE} (k, v) VALUES (?, ?);`, [key, value]);
  },

  async removeItem(key: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(`DELETE FROM ${TABLE} WHERE k = ?;`, [key]);
  },
};
