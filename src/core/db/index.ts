import * as SQLite from 'expo-sqlite';
import { CREATE_TABLES_SQL, SCHEMA_VERSION } from './schema';
import { DEFAULT_CATEGORIES, DEFAULT_WALLET_ID } from './seed';

const DB_NAME = 'aruskas.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = initDatabase();
  }
  return initPromise;
}

export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);

  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync(CREATE_TABLES_SQL);

  await db.withExclusiveTransactionAsync(async (txn) => {
    const versionRow = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'schema_version'"
    );
    const currentVersion = versionRow ? Number(versionRow.value) : 0;

    if (currentVersion < SCHEMA_VERSION) {
      await txn.runAsync(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('schema_version', ?)",
        [String(SCHEMA_VERSION)]
      );
    }

    const walletCountRow = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM wallets'
    );
    if (!walletCountRow || walletCountRow.count === 0) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO wallets (id, name, type, initial_balance, currency, include_in_safe_to_spend, is_archived)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [DEFAULT_WALLET_ID, 'Tunai', 'cash', 0, 'IDR', 1, 0]
      );
      await txn.runAsync(
        "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('default_wallet_id', ?)",
        [DEFAULT_WALLET_ID]
      );
    }

    const catCountRow = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM categories'
    );
    if (!catCountRow || catCountRow.count === 0) {
      for (const cat of DEFAULT_CATEGORIES) {
        await txn.runAsync(
          `INSERT OR IGNORE INTO categories (id, name, type, icon, color, parent_id, is_archived)
           VALUES (?, ?, ?, ?, ?, ?, 0)`,
          [cat.id, cat.name, cat.type, cat.icon, cat.color, cat.parent_id]
        );
      }
    }

    await txn.runAsync(
      "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('last_backup_at', '')"
    );
    await txn.runAsync(
      "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('pin_hash', '')"
    );
    await txn.runAsync(
      "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('pin_salt', '')"
    );
    await txn.runAsync(
      "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('biometric_enabled', '0')"
    );
    await txn.runAsync(
      "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('theme_mode', 'light')"
    );
  });

  dbInstance = db;
  return db;
}

export async function runInTransaction<T>(
  fn: (txn: SQLite.SQLiteDatabase) => Promise<T>
): Promise<T> {
  const db = await getDb();
  let result!: T;
  await db.withExclusiveTransactionAsync(async (txn) => {
    result = await fn(txn);
  });
  return result;
}
