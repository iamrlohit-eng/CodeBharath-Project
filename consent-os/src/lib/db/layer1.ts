import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { generateIncidentAlerts } from '@/lib/templates/alerts';

const DATA_DIR = path.join(process.cwd(), 'data');
const LAYER1_DB_PATH = path.join(DATA_DIR, 'layer1_sql.db');

declare global {
  var __consentOsLayer1Db: Database.Database | undefined;
}

function initLayer1Schema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      sha_user_key TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      payment_token TEXT NOT NULL,
      retention_expires_at TEXT NOT NULL,
      is_erased INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'delivered',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS consent_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      field TEXT NOT NULL,
      purpose TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('GRANTED', 'WITHDRAWN')),
      timestamp TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      current_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blocked_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      action_attempted TEXT NOT NULL,
      field TEXT NOT NULL,
      purpose TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_logs (
      log_id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      record_count INTEGER NOT NULL,
      affected_user_ids TEXT NOT NULL,
      fields_accessed TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS erasure_certificates (
      cert_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      sha_user_key TEXT NOT NULL,
      trigger_type TEXT NOT NULL CHECK(trigger_type IN ('ON_DEMAND', 'RETENTION_EXPIRY')),
      layers_cleared TEXT NOT NULL,
      fields_erased TEXT NOT NULL,
      retained_anonymized TEXT NOT NULL,
      hash_proof TEXT NOT NULL,
      limitation_note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents (
      incident_id TEXT PRIMARY KEY,
      detected_at TEXT NOT NULL,
      incident_type TEXT NOT NULL,
      affected_count INTEGER NOT NULL,
      affected_users TEXT NOT NULL,
      fields_exposed TEXT NOT NULL,
      fields_not_exposed TEXT NOT NULL,
      containment_action TEXT NOT NULL,
      user_alert_en TEXT NOT NULL,
      user_alert_kn TEXT NOT NULL,
      user_alert_hi TEXT NOT NULL DEFAULT '',
      regulator_draft TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT - Guidance only'
    );

    CREATE TABLE IF NOT EXISTS privacy_requests (
      request_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      request_type TEXT NOT NULL CHECK(request_type IN ('CONSENT_WITHDRAWAL', 'DATA_ERASURE')),
      field TEXT,
      purpose TEXT,
      status TEXT NOT NULL DEFAULT 'REQUESTED',
      created_at TEXT NOT NULL,
      processed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS locked_export_actors (
      actor TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      locked_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_consent_lookup
      ON consent_ledger (user_id, field, purpose, id DESC);

    CREATE INDEX IF NOT EXISTS idx_orders_user
      ON orders (user_id);

    CREATE INDEX IF NOT EXISTS idx_access_logs_ts
      ON access_logs (timestamp);

    CREATE INDEX IF NOT EXISTS idx_privacy_requests_user
      ON privacy_requests (user_id, created_at DESC);
  `);

  const incidentColumns = db
      .prepare('PRAGMA table_info(incidents)')
      .all() as Array<{ name: string }>;
  if (!incidentColumns.some((column) => column.name === 'user_alert_hi')) {
      db.exec(
        "ALTER TABLE incidents ADD COLUMN user_alert_hi TEXT NOT NULL DEFAULT ''"
      );
  }

  const legacyIncidents = db
      .prepare(
        `SELECT incident_id, detected_at, incident_type, affected_count,
                affected_users, fields_exposed, fields_not_exposed,
                containment_action, regulator_draft
         FROM incidents
         WHERE user_alert_hi = ''`
      )
      .all() as Array<{
      incident_id: string;
      detected_at: string;
      incident_type: string;
      affected_count: number;
      affected_users: string;
      fields_exposed: string;
      fields_not_exposed: string;
      containment_action: string;
      regulator_draft: string;
  }>;
  const updateIncidentTemplates = db.prepare(
      `UPDATE incidents
       SET user_alert_en = ?, user_alert_kn = ?, user_alert_hi = ?, regulator_draft = ?
       WHERE incident_id = ?`
  );
  for (const incident of legacyIncidents) {
      const parseStringArray = (json: string): string[] => {
        try {
          const parsed: unknown = JSON.parse(json);
          return Array.isArray(parsed)
            ? parsed.filter((value): value is string => typeof value === 'string')
            : [];
        } catch {
          return [];
        }
      };
      let storedDraft: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(incident.regulator_draft);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          storedDraft = parsed as Record<string, unknown>;
        }
      } catch {
        storedDraft = {};
      }

      const affectedUsers = parseStringArray(incident.affected_users);
      const existingLineageKey =
        typeof storedDraft.sha_user_key === 'string'
          ? storedDraft.sha_user_key
          : affectedUsers.includes('user_402')
            ? (
                db
                  .prepare('SELECT sha_user_key FROM users WHERE user_id = ?')
                  .get('user_402') as { sha_user_key: string } | undefined
              )?.sha_user_key
            : undefined;
      const alerts = generateIncidentAlerts(
        {
          incidentId: incident.incident_id,
          detectedAt: incident.detected_at,
          incidentType: incident.incident_type,
          actor:
            typeof storedDraft.actor === 'string'
              ? storedDraft.actor
              : 'RECORDED_INCIDENT',
          endpoint:
            typeof storedDraft.endpoint === 'string'
              ? storedDraft.endpoint
              : '/api/app/export-users',
          affectedCount: incident.affected_count,
          affectedUsers,
          fieldsExposed: parseStringArray(incident.fields_exposed),
          fieldsNotExposed: parseStringArray(incident.fields_not_exposed),
          ...(existingLineageKey ? { lineageKey: existingLineageKey } : {}),
        },
        typeof storedDraft.ruleTriggered === 'string'
          ? storedDraft.ruleTriggered
          : 'STORED_INCIDENT',
        incident.containment_action
      );
      updateIncidentTemplates.run(
        alerts.userAlertEn,
        alerts.userAlertKn,
        alerts.userAlertHi,
        JSON.stringify(alerts.regulatorDraft),
        incident.incident_id
      );
  }

  const orderColumns = db
    .prepare('PRAGMA table_info(orders)')
    .all() as Array<{ name: string }>;
  if (!orderColumns.some((col) => col.name === 'status')) {
    db.exec("ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'delivered';");
  }
}

export function getLayer1Db(): Database.Database {
  if (globalThis.__consentOsLayer1Db) {
    return globalThis.__consentOsLayer1Db;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(LAYER1_DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  initLayer1Schema(db);

  globalThis.__consentOsLayer1Db = db;
  return db;
}

export function getLayer1DbPath(): string {
  return LAYER1_DB_PATH;
}
