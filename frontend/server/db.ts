import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SHOP_DB_PATH = path.join(DATA_DIR, 'shop_layer.db');
const GOV_DB_PATH = path.join(DATA_DIR, 'governance_ledger.db');

export const GENESIS_PREV_HASH = '0'.repeat(64);

export const MANDATORY_LIMITATIONS =
  'Guidance only. Not a claim of legal compliance. Copies held by third parties, backups, screenshots, and messages already sent cannot be recalled by this tool.';

export interface ConsentPurposeDefinition {
  field: 'email' | 'phone' | 'location';
  purpose_key: string;
  purpose_label_en: string;
  purpose_label_kn: string;
  default_status: 'GRANTED' | 'WITHDRAWN';
}

export const CONSENT_PURPOSES: ConsentPurposeDefinition[] = [
  {
    field: 'email',
    purpose_key: 'order_updates',
    purpose_label_en: 'Order Updates',
    purpose_label_kn: 'ಆರ್ಡರ್ ನವೀಕರಣಗಳಿಗಾಗಿ ಇಮೇಲ್',
    default_status: 'GRANTED',
  },
  {
    field: 'email',
    purpose_key: 'marketing_promos',
    purpose_label_en: 'Marketing & Promos',
    purpose_label_kn: 'ಮಾರ್ಕೆಟಿಂಗ್ ಮತ್ತು ಪ್ರಚಾರಗಳಿಗಾಗಿ ಇಮೇಲ್',
    default_status: 'GRANTED',
  },
  {
    field: 'phone',
    purpose_key: 'delivery_coordination',
    purpose_label_en: 'Delivery Coordination',
    purpose_label_kn: 'ಡೆಲಿವರಿ ಮಾಹಿತಿಗಾಗಿ ಫೋನ್',
    default_status: 'GRANTED',
  },
  {
    field: 'phone',
    purpose_key: 'marketing_calls',
    purpose_label_en: 'Marketing Calls',
    purpose_label_kn: 'ಮಾರ್ಕೆಟಿಂಗ್ ಕರೆಗಳಿಗಾಗಿ ಫೋನ್',
    default_status: 'WITHDRAWN',
  },
  {
    field: 'location',
    purpose_key: 'product_recommendations',
    purpose_label_en: 'Product Recommendations',
    purpose_label_kn: 'ಶಿಫಾರಸುಗಳಿಗಾಗಿ ಸ್ಥಳ (Location)',
    default_status: 'GRANTED',
  },
];

let shopDbInstance: DatabaseSync | null = null;
let govDbInstance: DatabaseSync | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export function computeShaUserKey(userId: string): string {
  return sha256Hex(`consentos-subject:${userId}`).slice(0, 12);
}

export function computeAuditHash(params: {
  id?: number;
  user_id: string;
  sha_user_key: string;
  field: string;
  purpose: string;
  action: string;
  timestamp: string;
  prev_hash: string;
}): string {
  const payload = [
    params.user_id,
    params.sha_user_key,
    params.field,
    params.purpose,
    params.action,
    params.timestamp,
    params.prev_hash,
  ].join('|');
  return sha256Hex(payload);
}

export function getShopDb(): DatabaseSync {
  ensureDataDir();
  if (!shopDbInstance) {
    shopDbInstance = new DatabaseSync(SHOP_DB_PATH);
    shopDbInstance.exec('PRAGMA journal_mode = WAL;');
    shopDbInstance.exec('PRAGMA foreign_keys = OFF;');
  }
  return shopDbInstance;
}

export function getGovDb(): DatabaseSync {
  ensureDataDir();
  if (!govDbInstance) {
    govDbInstance = new DatabaseSync(GOV_DB_PATH);
    govDbInstance.exec('PRAGMA journal_mode = WAL;');
  }
  return govDbInstance;
}

function initSchemas(shopDb: DatabaseSync, govDb: DatabaseSync): void {
  // Layer 1 (Relational SQL tables) + Layer 2 (Profile Document Store)
  shopDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      sha_user_key TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      payment_token TEXT NOT NULL,
      is_erased INTEGER NOT NULL DEFAULT 0,
      erased_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      original_sha_key TEXT NOT NULL,
      product_name TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL,
      ordered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      sha_user_key TEXT UNIQUE NOT NULL,
      location_history TEXT,
      preferences TEXT,
      device_info TEXT,
      marketing_tags TEXT,
      is_wiped INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  // Governance Plane Ledger
  govDb.exec(`
    CREATE TABLE IF NOT EXISTS consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      field TEXT NOT NULL,
      purpose_key TEXT NOT NULL,
      purpose_label_en TEXT NOT NULL,
      purpose_label_kn TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, field, purpose_key)
    );

    CREATE TABLE IF NOT EXISTS audit_chain (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      field TEXT NOT NULL,
      purpose TEXT NOT NULL,
      action TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      current_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blocked_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      action_type TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      field TEXT NOT NULL,
      purpose_key TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      reason TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS erasure_certificates (
      certificate_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      layers_cleared TEXT NOT NULL,
      fields_erased TEXT NOT NULL,
      records_retained_anonymized TEXT NOT NULL,
      proof_hash TEXT NOT NULL,
      limitations TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS retention_notices (
      notice_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      simulated_days_elapsed INTEGER NOT NULL,
      notice_sent_at TEXT NOT NULL,
      scheduled_erasure_at TEXT NOT NULL,
      message_en TEXT NOT NULL,
      message_kn TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      record_count INTEGER NOT NULL,
      fields_accessed TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents (
      incident_id TEXT PRIMARY KEY,
      detected_at TEXT NOT NULL,
      rule_triggered TEXT NOT NULL,
      status TEXT NOT NULL,
      affected_count INTEGER NOT NULL,
      affected_users TEXT NOT NULL,
      fields_exposed TEXT NOT NULL,
      fields_not_exposed TEXT NOT NULL,
      containment_action TEXT NOT NULL,
      limitations TEXT NOT NULL
    );
  `);
}

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Karthik', 'Divya', 'Rohan', 'Meera', 'Vikram', 'Sneha',
  'Siddharth', 'Kavya', 'Nikhil', 'Pooja', 'Arjun', 'Lakshmi', 'Pranav', 'Nandini',
  'Harish', 'Swathi', 'Manoj', 'Deepa', 'Rajesh', 'Shruti', 'Deepak', 'Aishwarya',
];

const LAST_NAMES = [
  'Rao', 'Nair', 'Kulkarni', 'Sharma', 'Patel', 'Reddy', 'Hegde', 'Menon',
  'Iyer', 'Shetty', 'Joshi', 'Gowda', 'Deshmukh', 'Bhat', 'Verma', 'Murthy',
];

const CITIES = [
  'Indiranagar, Bengaluru',
  'Jayanagar, Bengaluru',
  'Mysuru Palace Road',
  'Koramangala, Bengaluru',
  'Mangaluru Hampankatta',
  'Hubballi Vidyanagar',
];

export function appendAuditChainEntry(
  govDb: DatabaseSync,
  entry: {
    user_id: string;
    sha_user_key: string;
    field: string;
    purpose: string;
    action: string;
    timestamp?: string;
  },
): {
  id: number;
  user_id: string;
  sha_user_key: string;
  field: string;
  purpose: string;
  action: string;
  timestamp: string;
  prev_hash: string;
  current_hash: string;
} {
  const lastRow = govDb
    .prepare('SELECT current_hash FROM audit_chain ORDER BY id DESC LIMIT 1')
    .get() as { current_hash: string } | undefined;

  const prev_hash = lastRow ? lastRow.current_hash : GENESIS_PREV_HASH;
  const timestamp = entry.timestamp ?? new Date().toISOString();
  const current_hash = computeAuditHash({
    user_id: entry.user_id,
    sha_user_key: entry.sha_user_key,
    field: entry.field,
    purpose: entry.purpose,
    action: entry.action,
    timestamp,
    prev_hash,
  });

  const info = govDb
    .prepare(
      `INSERT INTO audit_chain (user_id, sha_user_key, field, purpose, action, timestamp, prev_hash, current_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.user_id,
      entry.sha_user_key,
      entry.field,
      entry.purpose,
      entry.action,
      timestamp,
      prev_hash,
      current_hash,
    );

  return {
    id: Number(info.lastInsertRowid),
    user_id: entry.user_id,
    sha_user_key: entry.sha_user_key,
    field: entry.field,
    purpose: entry.purpose,
    action: entry.action,
    timestamp,
    prev_hash,
    current_hash,
  };
}

export function resetAndSeedDatabases(): void {
  const shopDb = getShopDb();
  const govDb = getGovDb();
  initSchemas(shopDb, govDb);

  shopDb.exec(`
    DELETE FROM users;
    DELETE FROM orders;
    DELETE FROM user_profiles;
  `);

  govDb.exec(`
    DELETE FROM consents;
    DELETE FROM audit_chain;
    DELETE FROM blocked_attempts;
    DELETE FROM erasure_certificates;
    DELETE FROM retention_notices;
    DELETE FROM access_logs;
    DELETE FROM incidents;
    DELETE FROM sqlite_sequence WHERE name IN ('consents', 'audit_chain', 'blocked_attempts', 'access_logs');
  `);

  const insertUser = shopDb.prepare(`
    INSERT INTO users (
      user_id, sha_user_key, name, email, phone, address, password_hash, payment_token, is_erased, erased_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)
  `);

  const insertOrder = shopDb.prepare(`
    INSERT INTO orders (order_id, user_id, original_sha_key, product_name, amount, status, ordered_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertProfile = shopDb.prepare(`
    INSERT INTO user_profiles (
      user_id, sha_user_key, location_history, preferences, device_info, marketing_tags, is_wiped, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `);

  const insertConsent = govDb.prepare(`
    INSERT INTO consents (
      user_id, sha_user_key, field, purpose_key, purpose_label_en, purpose_label_kn, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const baseTime = new Date('2026-11-18T09:15:00.000Z');
  const makeIso = (offsetMinutes: number) =>
    new Date(baseTime.getTime() + offsetMinutes * 60_000).toISOString();

  shopDb.exec('BEGIN;');
  govDb.exec('BEGIN;');

  try {
    // Seed 120 realistic users including featured subject user_402 (Sunita)
    const featuredIds: { id: string; name: string; email: string; phone: string; address: string }[] = [
      {
        id: 'user_402',
        name: 'Sunita Rao',
        email: 'sunita.rao@gmail.com',
        phone: '9845012310',
        address: '42, 12th Main Road, Indiranagar, Bengaluru 560038',
      },
      {
        id: 'user_403',
        name: 'Karthik Hegde',
        email: 'karthik.hegde@example.in',
        phone: '9880123456',
        address: '18, Temple Street, Malleshwaram, Bengaluru 560003',
      },
      {
        id: 'user_404',
        name: 'Ananya Kulkarni',
        email: 'ananya.k@example.in',
        phone: '9740987654',
        address: '7, Kalidasa Road, Jayalakshmipuram, Mysuru 570012',
      },
    ];

    for (let i = 0; i < 120; i++) {
      let userId: string;
      let name: string;
      let email: string;
      let phone: string;
      let address: string;

      if (i < featuredIds.length) {
        const f = featuredIds[i];
        userId = f.id;
        name = f.name;
        email = f.email;
        phone = f.phone;
        address = f.address;
      } else {
        const num = 500 + i;
        userId = `user_${num}`;
        const fn = FIRST_NAMES[i % FIRST_NAMES.length];
        const ln = LAST_NAMES[(i * 3) % LAST_NAMES.length];
        name = `${fn} ${ln}`;
        email = `${fn.toLowerCase()}.${ln.toLowerCase()}${num}@example.in`;
        phone = `98${String(45000000 + i * 137).slice(0, 8)}`;
        address = `${10 + (i % 80)}, Main Cross, ${CITIES[i % CITIES.length]}`;
      }

      const shaKey = computeShaUserKey(userId);
      const pwHash = `scrypt$${sha256Hex(`pw:${userId}`).slice(0, 24)}`;
      const payToken = `tok_live_${sha256Hex(`pay:${userId}`).slice(0, 14)}`;
      const createdAt = makeIso(i * 5);

      insertUser.run(userId, shaKey, name, email, phone, address, pwHash, payToken, createdAt);

      if (userId === 'user_402') {
        insertOrder.run(
          'ORD-90421',
          userId,
          shaKey,
          'Handwoven Silk Dress (Emerald)',
          2499,
          'DELIVERED',
          '2026-12-01T14:22:00.000Z',
        );
        insertOrder.run(
          'ORD-90488',
          userId,
          shaKey,
          'Zari Border Dupatta',
          899,
          'PROCESSING',
          '2026-12-14T11:05:00.000Z',
        );
        insertProfile.run(
          userId,
          shaKey,
          JSON.stringify(['Indiranagar, Bengaluru', 'MG Road, Bengaluru', 'Jayanagar, Bengaluru']),
          JSON.stringify(['Handloom Silk', 'Festive Wear', 'Sustainable Fabrics']),
          JSON.stringify({ os: 'Android 15', app_version: '4.2.1', device: 'Pixel 9' }),
          JSON.stringify(['high_intent_silk', 'bengaluru_festive_2026', 'repeat_buyer']),
          '2026-12-14T11:10:00.000Z',
        );
      } else if (userId === 'user_403') {
        insertOrder.run(
          'ORD-90310',
          userId,
          shaKey,
          'Linen Kurta Set',
          1850,
          'DELIVERED',
          '2026-11-28T10:12:00.000Z',
        );
        insertProfile.run(
          userId,
          shaKey,
          JSON.stringify(['Malleshwaram, Bengaluru', 'Sadashivanagar, Bengaluru']),
          JSON.stringify(['Menswear', 'Handloom Cotton']),
          JSON.stringify({ os: 'iOS 19', app_version: '4.2.1', device: 'iPhone 16' }),
          JSON.stringify(['cotton_essentials', 'weekend_shopper']),
          '2026-12-10T08:40:00.000Z',
        );
      } else if (userId === 'user_404') {
        insertOrder.run(
          'ORD-90377',
          userId,
          shaKey,
          'Mysore Crepe Stole',
          1299,
          'DELIVERED',
          '2026-12-04T16:45:00.000Z',
        );
        insertProfile.run(
          userId,
          shaKey,
          JSON.stringify(['Jayalakshmipuram, Mysuru']),
          JSON.stringify(['Silk Accessories', 'Gifting']),
          JSON.stringify({ os: 'Android 14', app_version: '4.1.9', device: 'OnePlus 13' }),
          JSON.stringify(['mysuru_cluster', 'gift_buyers']),
          '2026-12-12T13:20:00.000Z',
        );
      } else {
        insertOrder.run(
          `ORD-${91000 + i}`,
          userId,
          shaKey,
          i % 2 === 0 ? 'Organic Cotton Saree' : 'Block-Print Kurta',
          1499 + (i % 5) * 300,
          'DELIVERED',
          makeIso(100 + i * 10),
        );
        insertProfile.run(
          userId,
          shaKey,
          JSON.stringify([CITIES[i % CITIES.length]]),
          JSON.stringify([i % 2 === 0 ? 'Traditional Weaves' : 'Everyday Linen']),
          JSON.stringify({ os: i % 2 === 0 ? 'Android 15' : 'iOS 18', app_version: '4.2.0' }),
          JSON.stringify([i % 3 === 0 ? 'festive_segment' : 'newsletter_active']),
          makeIso(120 + i * 10),
        );
      }

      // Seed granular consents for featured subjects
      if (i < featuredIds.length) {
        for (const p of CONSENT_PURPOSES) {
          insertConsent.run(
            userId,
            shaKey,
            p.field,
            p.purpose_key,
            p.purpose_label_en,
            p.purpose_label_kn,
            p.default_status,
            '2026-12-01T09:00:00.000Z',
          );
        }
      }
    }

    // Seed initial hash-chained audit entries for user_402 (Sunita)
    const sunitaKey = computeShaUserKey('user_402');
    for (let idx = 0; idx < CONSENT_PURPOSES.length; idx++) {
      const p = CONSENT_PURPOSES[idx];
      appendAuditChainEntry(govDb, {
        user_id: 'user_402',
        sha_user_key: sunitaKey,
        field: p.field,
        purpose: p.purpose_key,
        action: p.default_status,
        timestamp: makeIso(idx * 2 + 1),
      });
    }

    // Seed baseline normal API access logs (below breach threshold of 50 records / 60s)
    const insertAccessLog = govDb.prepare(`
      INSERT INTO access_logs (actor, endpoint, record_count, fields_accessed, ip_address, timestamp)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertAccessLog.run(
      'order-service',
      'GET /api/app/orders/ORD-90421',
      1,
      JSON.stringify(['order_id', 'product_name', 'amount', 'status']),
      '10.0.4.12',
      '2026-12-18T11:20:00.000Z',
    );
    insertAccessLog.run(
      'delivery-partner-sync',
      'GET /api/app/shipment/user_402',
      1,
      JSON.stringify(['name', 'phone', 'address']),
      '10.0.4.19',
      '2026-12-18T15:42:00.000Z',
    );

    shopDb.exec('COMMIT;');
    govDb.exec('COMMIT;');
  } catch (err) {
    shopDb.exec('ROLLBACK;');
    govDb.exec('ROLLBACK;');
    throw err;
  }
}

export function ensureSeeded(): void {
  const shopDb = getShopDb();
  const govDb = getGovDb();
  initSchemas(shopDb, govDb);
  const row = shopDb.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (!row || row.cnt === 0) {
    resetAndSeedDatabases();
  }
}

export function ensureUserConsentsExist(govDb: DatabaseSync, userId: string, shaUserKey: string): void {
  const existing = govDb
    .prepare('SELECT COUNT(*) as cnt FROM consents WHERE user_id = ?')
    .get(userId) as { cnt: number };
  if (existing.cnt > 0) {
    return;
  }
  const insertConsent = govDb.prepare(`
    INSERT OR IGNORE INTO consents (
      user_id, sha_user_key, field, purpose_key, purpose_label_en, purpose_label_kn, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  for (const p of CONSENT_PURPOSES) {
    insertConsent.run(
      userId,
      shaUserKey,
      p.field,
      p.purpose_key,
      p.purpose_label_en,
      p.purpose_label_kn,
      p.default_status,
      now,
    );
  }
}

export function verifyAuditChain(govDb: DatabaseSync): {
  valid: boolean;
  totalEntries: number;
  brokenAtId: number | null;
  reason: string | null;
  checkedAt: string;
} {
  const rows = govDb
    .prepare('SELECT * FROM audit_chain ORDER BY id ASC')
    .all() as {
    id: number;
    user_id: string;
    sha_user_key: string;
    field: string;
    purpose: string;
    action: string;
    timestamp: string;
    prev_hash: string;
    current_hash: string;
  }[];

  let expectedPrev = GENESIS_PREV_HASH;
  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtId: row.id,
        reason: `Broken previous-hash link at Entry #${row.id} (expected ${expectedPrev.slice(0, 10)}…, found ${row.prev_hash.slice(0, 10)}…)`,
        checkedAt: new Date().toISOString(),
      };
    }

    const recomputed = computeAuditHash({
      id: row.id,
      user_id: row.user_id,
      sha_user_key: row.sha_user_key,
      field: row.field,
      purpose: row.purpose,
      action: row.action,
      timestamp: row.timestamp,
      prev_hash: row.prev_hash,
    });

    if (row.current_hash !== recomputed) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtId: row.id,
        reason: `Payload checksum mismatch at Entry #${row.id} (stored ${row.current_hash.slice(0, 10)}…, recomputed ${recomputed.slice(0, 10)}…)`,
        checkedAt: new Date().toISOString(),
      };
    }

    expectedPrev = row.current_hash;
  }

  return {
    valid: true,
    totalEntries: rows.length,
    brokenAtId: null,
    reason: null,
    checkedAt: new Date().toISOString(),
  };
}

export function generateId(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString('hex').toUpperCase()}`;
}
