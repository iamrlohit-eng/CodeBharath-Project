import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import type { UserProfileDocument } from '@/lib/types';

const DATA_DIR = path.join(process.cwd(), 'data');
const LAYER2_DB_PATH = path.join(DATA_DIR, 'layer2_profile_store.db');

declare global {
  var __consentOsLayer2Db: Database.Database | undefined;
}

function initLayer2Schema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      location_history TEXT,
      preferences TEXT,
      device_info TEXT,
      marketing_tags TEXT,
      updated_at TEXT NOT NULL
    );
  `);
}

export function getLayer2Db(): Database.Database {
  if (globalThis.__consentOsLayer2Db) {
    return globalThis.__consentOsLayer2Db;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(LAYER2_DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  initLayer2Schema(db);

  globalThis.__consentOsLayer2Db = db;
  return db;
}

export function getUserProfileDoc(userId: string): UserProfileDocument | null {
  const db = getLayer2Db();
  const row = db
    .prepare('SELECT * FROM user_profiles WHERE user_id = ?')
    .get(userId) as UserProfileDocument | undefined;
  return row ?? null;
}

export function wipeUserProfileDoc(userId: string): {
  existed: boolean;
  deletedCount: number;
  fieldsCleared: string[];
} {
  const db = getLayer2Db();
  const existing = db
    .prepare('SELECT user_id FROM user_profiles WHERE user_id = ?')
    .get(userId) as { user_id: string } | undefined;

  const result = db
    .prepare('DELETE FROM user_profiles WHERE user_id = ?')
    .run(userId);

  return {
    existed: Boolean(existing),
    deletedCount: result.changes,
    fieldsCleared: [
      'location_history',
      'preferences',
      'device_info',
      'marketing_tags',
    ],
  };
}

export function getLayer2DbPath(): string {
  return LAYER2_DB_PATH;
}
