import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  MANDATORY_LIMITATIONS,
  appendAuditChainEntry,
  ensureSeeded,
  ensureUserConsentsExist,
  generateId,
  getGovDb,
  getShopDb,
  resetAndSeedDatabases,
  sha256Hex,
  verifyAuditChain,
} from './server/db.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ensure both SQLite databases exist and are seeded at server boot
ensureSeeded();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

interface DbUserRow {
  user_id: string;
  sha_user_key: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  password_hash: string;
  payment_token: string;
  is_erased: number;
  erased_at: string | null;
  created_at: string;
}

interface DbOrderRow {
  order_id: string;
  user_id: string;
  original_sha_key: string;
  product_name: string;
  amount: number;
  status: string;
  ordered_at: string;
}

interface DbProfileRow {
  user_id: string;
  sha_user_key: string;
  location_history: string | null;
  preferences: string | null;
  device_info: string | null;
  marketing_tags: string | null;
  is_wiped: number;
  updated_at: string;
}

interface DbConsentRow {
  id: number;
  user_id: string;
  sha_user_key: string;
  field: 'email' | 'phone' | 'location';
  purpose_key: string;
  purpose_label_en: string;
  purpose_label_kn: string;
  status: 'GRANTED' | 'WITHDRAWN';
  updated_at: string;
}

interface DbCertRow {
  certificate_id: string;
  user_id: string;
  sha_user_key: string;
  trigger_type: 'ON_DEMAND' | 'RETENTION_EXPIRY';
  timestamp: string;
  layers_cleared: string;
  fields_erased: string;
  records_retained_anonymized: string;
  proof_hash: string;
  limitations: string;
}

interface DbAccessLogRow {
  id: number;
  actor: string;
  endpoint: string;
  record_count: number;
  fields_accessed: string;
  ip_address: string;
  timestamp: string;
}

interface DbIncidentRow {
  incident_id: string;
  detected_at: string;
  rule_triggered: string;
  status: string;
  affected_count: number;
  affected_users: string;
  fields_exposed: string;
  fields_not_exposed: string;
  containment_action: string;
  limitations: string;
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function findUserByQuery(rawQuery: string): DbUserRow | undefined {
  const shopDb = getShopDb();
  const q = rawQuery.trim();
  if (!q) return undefined;

  const exact = shopDb
    .prepare('SELECT * FROM users WHERE LOWER(user_id) = LOWER(?) OR LOWER(sha_user_key) = LOWER(?) LIMIT 1')
    .get(q, q) as DbUserRow | undefined;
  if (exact) return exact;

  const partial = shopDb
    .prepare(
      'SELECT * FROM users WHERE LOWER(user_id) LIKE LOWER(?) OR LOWER(sha_user_key) LIKE LOWER(?) OR LOWER(name) LIKE LOWER(?) LIMIT 1',
    )
    .get(`%${q}%`, `%${q}%`, `%${q}%`) as DbUserRow | undefined;
  return partial;
}

function performTwoLayerErasure(user: DbUserRow, triggerType: 'ON_DEMAND' | 'RETENTION_EXPIRY') {
  const shopDb = getShopDb();
  const govDb = getGovDb();
  const now = new Date().toISOString();
  const anonymizedOrderUserId = `ERASED_${user.user_id}`;

  shopDb.exec('BEGIN;');
  govDb.exec('BEGIN;');
  try {
    // Layer 1: Relational SQL — overwrite personal identifiers with [ERASED], anonymize orders FK
    shopDb
      .prepare(
        `UPDATE users
         SET name = '[ERASED]',
             email = '[ERASED]',
             phone = '[ERASED]',
             address = '[ERASED]',
             is_erased = 1,
             erased_at = ?
         WHERE user_id = ?`,
      )
      .run(now, user.user_id);

    shopDb
      .prepare(
        `UPDATE orders
         SET user_id = ?
         WHERE user_id = ? OR original_sha_key = ?`,
      )
      .run(anonymizedOrderUserId, user.user_id, user.sha_user_key);

    // Layer 2: Profile Document Store — wipe nested tracking/preference documents to NULL
    shopDb
      .prepare(
        `UPDATE user_profiles
         SET location_history = NULL,
             preferences = NULL,
             device_info = NULL,
             marketing_tags = NULL,
             is_wiped = 1,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(now, user.user_id);

    // Withdraw all active consents on erasure
    govDb
      .prepare(
        `UPDATE consents
         SET status = 'WITHDRAWN', updated_at = ?
         WHERE user_id = ?`,
      )
      .run(now, user.user_id);

    const layersCleared = ['Layer 1 (SQL Database)', 'Layer 2 (Profile Document Store)'];
    const fieldsErased = [
      'name',
      'email',
      'phone',
      'address',
      'location_history',
      'preferences',
      'device_info',
      'marketing_tags',
    ];
    const retainedSummary = `orders (linked as ${anonymizedOrderUserId} — financial totals intact)`;
    const certificateId = generateId('CERT');
    const proofHash = sha256Hex(
      [
        certificateId,
        user.user_id,
        user.sha_user_key,
        triggerType,
        now,
        layersCleared.join(','),
        fieldsErased.join(','),
      ].join('|'),
    );

    govDb
      .prepare(
        `INSERT INTO erasure_certificates (
          certificate_id, user_id, sha_user_key, trigger_type, timestamp,
          layers_cleared, fields_erased, records_retained_anonymized, proof_hash, limitations
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        certificateId,
        user.user_id,
        user.sha_user_key,
        triggerType,
        now,
        JSON.stringify(layersCleared),
        JSON.stringify(fieldsErased),
        retainedSummary,
        proofHash,
        MANDATORY_LIMITATIONS,
      );

    appendAuditChainEntry(govDb, {
      user_id: user.user_id,
      sha_user_key: user.sha_user_key,
      field: 'all_pii',
      purpose: triggerType === 'ON_DEMAND' ? 'erasure_on_demand' : 'erasure_retention_expiry',
      action: 'ERASED',
      timestamp: now,
    });

    shopDb.exec('COMMIT;');
    govDb.exec('COMMIT;');

    return {
      certificate_id: certificateId,
      user_id: user.user_id,
      sha_user_key: user.sha_user_key,
      trigger_type: triggerType,
      timestamp: now,
      layers_cleared: layersCleared,
      fields_erased: fieldsErased,
      records_retained_anonymized: retainedSummary,
      proof_hash: proofHash,
      limitations: MANDATORY_LIMITATIONS,
    };
  } catch (err) {
    shopDb.exec('ROLLBACK;');
    govDb.exec('ROLLBACK;');
    throw err;
  }
}

function buildStateResponse(queryRaw: string) {
  const shopDb = getShopDb();
  const govDb = getGovDb();
  const query = (queryRaw || 'user_402').trim() || 'user_402';

  const totalUsersRow = shopDb.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  const directoryRows = shopDb
    .prepare(
      `SELECT user_id, sha_user_key, name, is_erased
       FROM users
       WHERE user_id IN ('user_402', 'user_403', 'user_404', 'user_503', 'user_504', 'user_505')
       ORDER BY user_id ASC`,
    )
    .all() as { user_id: string; sha_user_key: string; name: string; is_erased: number }[];

  const user = findUserByQuery(query);
  const chainVerification = verifyAuditChain(govDb);
  const auditChain = govDb.prepare('SELECT * FROM audit_chain ORDER BY id DESC LIMIT 100').all();
  const blockedAttempts = govDb.prepare('SELECT * FROM blocked_attempts ORDER BY id DESC LIMIT 50').all();
  const accessLogsRaw = govDb.prepare('SELECT * FROM access_logs ORDER BY id DESC LIMIT 50').all() as unknown as DbAccessLogRow[];
  const accessLogs = accessLogsRaw.map((row) => ({
    ...row,
    fields_accessed: safeJsonParse<string[]>(row.fields_accessed, []),
  }));
  const incidentsRaw = govDb.prepare('SELECT * FROM incidents ORDER BY detected_at DESC LIMIT 20').all() as unknown as DbIncidentRow[];
  const incidents = incidentsRaw.map((row) => ({
    ...row,
    affected_users: safeJsonParse<{ user_id: string; sha_user_key: string; name: string }[]>(row.affected_users, []),
    fields_exposed: safeJsonParse<string[]>(row.fields_exposed, []),
    fields_not_exposed: safeJsonParse<string[]>(row.fields_not_exposed, []),
  }));

  const certsRaw = govDb
    .prepare('SELECT * FROM erasure_certificates ORDER BY timestamp DESC LIMIT 20')
    .all() as unknown as DbCertRow[];
  const erasureCertificates = certsRaw.map((c) => ({
    ...c,
    layers_cleared: safeJsonParse<string[]>(c.layers_cleared, []),
    fields_erased: safeJsonParse<string[]>(c.fields_erased, []),
  }));

  const retentionNotices = govDb
    .prepare('SELECT * FROM retention_notices ORDER BY notice_sent_at DESC LIMIT 20')
    .all();

  if (!user) {
    return {
      query,
      found: false,
      error: `No subject matched "${query}". Try user_402 or a 12-char sha_user_key.`,
      user: null,
      orders: [],
      profile: null,
      consents: [],
      auditChain,
      chainVerification,
      blockedAttempts,
      erasureCertificates,
      retentionNotices,
      incidents,
      accessLogs,
      directory: directoryRows.map((d) => ({ ...d, is_erased: d.is_erased === 1 })),
      totalUsersCount: totalUsersRow.cnt,
      kpis: {
        activeConsents: 0,
        totalConsents: 5,
        blockedAttemptsCount: blockedAttempts.length,
        mappedLayersCount: 2,
        layersStatus: 'ACTIVE' as const,
        incidentsCount: incidents.length,
      },
    };
  }

  ensureUserConsentsExist(govDb, user.user_id, user.sha_user_key);

  const consents = govDb
    .prepare('SELECT * FROM consents WHERE user_id = ? ORDER BY id ASC')
    .all(user.user_id) as unknown as DbConsentRow[];

  const orders = shopDb
    .prepare('SELECT * FROM orders WHERE user_id = ? OR original_sha_key = ? ORDER BY ordered_at DESC')
    .all(user.user_id, user.sha_user_key) as unknown as DbOrderRow[];

  const profileRow = shopDb
    .prepare('SELECT * FROM user_profiles WHERE user_id = ?')
    .get(user.user_id) as DbProfileRow | undefined;

  const profile = profileRow
    ? {
        user_id: profileRow.user_id,
        sha_user_key: profileRow.sha_user_key,
        location_history: profileRow.location_history
          ? safeJsonParse<string[]>(profileRow.location_history, [])
          : null,
        preferences: profileRow.preferences
          ? safeJsonParse<string[]>(profileRow.preferences, [])
          : null,
        device_info: profileRow.device_info
          ? safeJsonParse<Record<string, string>>(profileRow.device_info, {})
          : null,
        marketing_tags: profileRow.marketing_tags
          ? safeJsonParse<string[]>(profileRow.marketing_tags, [])
          : null,
        is_wiped: profileRow.is_wiped === 1,
        updated_at: profileRow.updated_at,
      }
    : null;

  const activeConsents = consents.filter((c) => c.status === 'GRANTED').length;

  return {
    query,
    found: true,
    user: {
      ...user,
      is_erased: user.is_erased === 1,
    },
    orders,
    profile,
    consents,
    auditChain,
    chainVerification,
    blockedAttempts,
    erasureCertificates,
    retentionNotices,
    incidents,
    accessLogs,
    directory: directoryRows.map((d) => ({ ...d, is_erased: d.is_erased === 1 })),
    totalUsersCount: totalUsersRow.cnt,
    kpis: {
      activeConsents,
      totalConsents: consents.length || 5,
      blockedAttemptsCount: blockedAttempts.length,
      mappedLayersCount: 2,
      layersStatus: user.is_erased === 1 ? ('ERASED' as const) : ('ACTIVE' as const),
      incidentsCount: incidents.length,
    },
  };
}

// ---------- Governance API Routes ----------

app.get('/api/governance/state', (req, res) => {
  try {
    const query = typeof req.query.query === 'string' ? req.query.query : 'user_402';
    res.json(buildStateResponse(query));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load governance state' });
  }
});

app.post('/api/governance/consent', (req, res) => {
  try {
    const { userId, field, purposeKey, status } = req.body ?? {};
    if (
      typeof userId !== 'string' ||
      typeof field !== 'string' ||
      typeof purposeKey !== 'string' ||
      (status !== 'GRANTED' && status !== 'WITHDRAWN')
    ) {
      res.status(400).json({ error: 'Invalid consent update payload.' });
      return;
    }

    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    if (user.is_erased === 1 && status === 'GRANTED') {
      res.status(409).json({ error: 'Cannot grant consent for an erased subject.' });
      return;
    }

    const govDb = getGovDb();
    ensureUserConsentsExist(govDb, user.user_id, user.sha_user_key);
    const now = new Date().toISOString();

    const updateInfo = govDb
      .prepare(
        `UPDATE consents
         SET status = ?, updated_at = ?
         WHERE user_id = ? AND field = ? AND purpose_key = ?`,
      )
      .run(status, now, user.user_id, field, purposeKey);

    if (updateInfo.changes === 0) {
      res.status(404).json({ error: 'Consent purpose record not found.' });
      return;
    }

    const auditEntry = appendAuditChainEntry(govDb, {
      user_id: user.user_id,
      sha_user_key: user.sha_user_key,
      field,
      purpose: purposeKey,
      action: status,
      timestamp: now,
    });

    res.json({
      ok: true,
      auditEntry,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update consent' });
  }
});

app.get('/api/governance/verify-chain', (_req, res) => {
  try {
    const govDb = getGovDb();
    const verification = verifyAuditChain(govDb);
    res.json(verification);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Verification failed' });
  }
});

// Allows live tamper demonstration against the SQLite ledger without editing files
app.post('/api/governance/tamper-chain', (_req, res) => {
  try {
    const govDb = getGovDb();
    const target = govDb
      .prepare('SELECT id, action FROM audit_chain ORDER BY id ASC LIMIT 1 OFFSET 1')
      .get() as { id: number; action: string } | undefined;

    if (!target) {
      res.status(400).json({ error: 'Not enough ledger entries to simulate tampering.' });
      return;
    }

    const altered = target.action === 'GRANTED' ? 'WITHDRAWN' : 'GRANTED';
    govDb.prepare('UPDATE audit_chain SET action = ? WHERE id = ?').run(altered, target.id);

    const verification = verifyAuditChain(govDb);
    res.json({
      ok: true,
      tamperedEntryId: target.id,
      verification,
      state: buildStateResponse('user_402'),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Tamper simulation failed' });
  }
});

app.post('/api/governance/erasure', (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : 'user_402';
    const triggerType = req.body?.triggerType === 'RETENTION_EXPIRY' ? 'RETENTION_EXPIRY' : 'ON_DEMAND';

    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    const certificate = performTwoLayerErasure(user, triggerType);
    res.json({
      ok: true,
      certificate,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erasure failed' });
  }
});

app.post('/api/governance/retention', (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : 'user_402';
    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    const govDb = getGovDb();
    const noticeId = generateId('RET');
    const noticeSentAt = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const scheduledAt = new Date().toISOString();
    const displayName = user.is_erased === 1 ? user.user_id : user.name.split(' ')[0];

    const notice = {
      notice_id: noticeId,
      user_id: user.user_id,
      sha_user_key: user.sha_user_key,
      simulated_days_elapsed: 30,
      notice_sent_at: noticeSentAt,
      scheduled_erasure_at: scheduledAt,
      message_en: `7-Day Advance Notice sent to ${displayName} (${user.user_id}): Your 30-day retention window has ended. Personal profile and contact records across Layer 1 (SQL) and Layer 2 (Document Store) are scheduled for automatic erasure, while anonymized order totals remain retained.`,
      message_kn: `${displayName} (${user.user_id}) ಅವರಿಗೆ 7 ದಿನಗಳ ಮುಂಚಿತ ಸೂಚನೆ: 30 ದಿನಗಳ ಡೇಟಾ ಸಂಗ್ರಹಣಾ ಅವಧಿ ಮುಗಿದಿದೆ. ಲೇಯರ್ 1 (SQL) ಮತ್ತು ಲೇಯರ್ 2 (ಡಾಕ್ಯುಮೆಂಟ್ ಸ್ಟೋರ್) ನಲ್ಲಿರುವ ವೈಯಕ್ತಿಕ ಡೇಟಾವನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಅಳಿಸಲಾಗುವುದು.`,
    };

    govDb
      .prepare(
        `INSERT INTO retention_notices (
          notice_id, user_id, sha_user_key, simulated_days_elapsed, notice_sent_at, scheduled_erasure_at, message_en, message_kn
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        notice.notice_id,
        notice.user_id,
        notice.sha_user_key,
        notice.simulated_days_elapsed,
        notice.notice_sent_at,
        notice.scheduled_erasure_at,
        notice.message_en,
        notice.message_kn,
      );

    const certificate = performTwoLayerErasure(user, 'RETENTION_EXPIRY');
    res.json({
      ok: true,
      notice,
      certificate,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Retention simulation failed' });
  }
});

app.post('/api/governance/reset', (req, res) => {
  try {
    resetAndSeedDatabases();
    const query = typeof req.body?.query === 'string' ? req.body.query : 'user_402';
    res.json({
      ok: true,
      state: buildStateResponse(query),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Reset failed' });
  }
});

// ---------- Seed Shopping App API Routes ----------

app.post('/api/app/send-promo', (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : 'user_402';
    const campaign = typeof req.body?.campaign === 'string' ? req.body.campaign : 'Festive Silk Sale — 25% Off';
    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    const govDb = getGovDb();
    ensureUserConsentsExist(govDb, user.user_id, user.sha_user_key);
    const consent = govDb
      .prepare(
        `SELECT status FROM consents WHERE user_id = ? AND field = 'email' AND purpose_key = 'marketing_promos'`,
      )
      .get(user.user_id) as { status: string } | undefined;

    const now = new Date().toISOString();

    if (user.is_erased === 1 || !consent || consent.status !== 'GRANTED') {
      const reason =
        user.is_erased === 1
          ? `Subject ${user.user_id} is erased — email contact wiped from Layer 1 SQL.`
          : `Consent WITHDRAWN for email : marketing_promos by ${user.user_id}.`;

      govDb
        .prepare(
          `INSERT INTO blocked_attempts (
            user_id, sha_user_key, action_type, endpoint, field, purpose_key, status_code, reason, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          user.user_id,
          user.sha_user_key,
          `Promo Email: ${campaign}`,
          'POST /api/app/send-promo',
          'email',
          'marketing_promos',
          403,
          reason,
          now,
        );

      res.status(403).json({
        allowed: false,
        status: 403,
        message: `BLOCKED (403): ${reason}`,
        state: buildStateResponse(user.user_id),
      });
      return;
    }

    govDb
      .prepare(
        `INSERT INTO access_logs (actor, endpoint, record_count, fields_accessed, ip_address, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'marketing-mailer',
        'POST /api/app/send-promo',
        1,
        JSON.stringify(['email', 'name']),
        '10.0.4.44',
        now,
      );

    res.json({
      allowed: true,
      status: 200,
      message: `Sent promo email "${campaign}" to ${user.user_id} (consent verified as GRANTED).`,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Promo dispatch error' });
  }
});

app.post('/api/app/send-order-update', (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : 'user_402';
    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    const govDb = getGovDb();
    ensureUserConsentsExist(govDb, user.user_id, user.sha_user_key);
    const consent = govDb
      .prepare(
        `SELECT status FROM consents WHERE user_id = ? AND field = 'email' AND purpose_key = 'order_updates'`,
      )
      .get(user.user_id) as { status: string } | undefined;

    const now = new Date().toISOString();

    if (user.is_erased === 1 || !consent || consent.status !== 'GRANTED') {
      const reason =
        user.is_erased === 1
          ? `Subject ${user.user_id} is erased — no active contact email.`
          : `Consent WITHDRAWN for email : order_updates by ${user.user_id}.`;

      govDb
        .prepare(
          `INSERT INTO blocked_attempts (
            user_id, sha_user_key, action_type, endpoint, field, purpose_key, status_code, reason, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          user.user_id,
          user.sha_user_key,
          'Order Update Notification',
          'POST /api/app/send-order-update',
          'email',
          'order_updates',
          403,
          reason,
          now,
        );

      res.status(403).json({
        allowed: false,
        status: 403,
        message: `BLOCKED (403): ${reason}`,
        state: buildStateResponse(user.user_id),
      });
      return;
    }

    govDb
      .prepare(
        `INSERT INTO access_logs (actor, endpoint, record_count, fields_accessed, ip_address, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'order-service',
        'POST /api/app/send-order-update',
        1,
        JSON.stringify(['email', 'order_id']),
        '10.0.4.12',
        now,
      );

    res.json({
      allowed: true,
      status: 200,
      message: `Sent order update for ORD-90421 to ${user.user_id} (consent GRANTED).`,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Order update failed' });
  }
});

app.post('/api/app/recommend', (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : 'user_402';
    const user = findUserByQuery(userId);
    if (!user) {
      res.status(404).json({ error: `User ${userId} not found.` });
      return;
    }

    const govDb = getGovDb();
    ensureUserConsentsExist(govDb, user.user_id, user.sha_user_key);
    const consent = govDb
      .prepare(
        `SELECT status FROM consents WHERE user_id = ? AND field = 'location' AND purpose_key = 'product_recommendations'`,
      )
      .get(user.user_id) as { status: string } | undefined;

    const now = new Date().toISOString();

    if (user.is_erased === 1 || !consent || consent.status !== 'GRANTED') {
      const reason =
        user.is_erased === 1
          ? `Subject ${user.user_id} is erased — Layer 2 location_history wiped.`
          : `Consent WITHDRAWN for location : product_recommendations by ${user.user_id}.`;

      govDb
        .prepare(
          `INSERT INTO blocked_attempts (
            user_id, sha_user_key, action_type, endpoint, field, purpose_key, status_code, reason, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          user.user_id,
          user.sha_user_key,
          'Location-Based Recommendations',
          'POST /api/app/recommend',
          'location',
          'product_recommendations',
          403,
          reason,
          now,
        );

      res.status(403).json({
        allowed: false,
        status: 403,
        message: `BLOCKED (403): ${reason}`,
        state: buildStateResponse(user.user_id),
      });
      return;
    }

    govDb
      .prepare(
        `INSERT INTO access_logs (actor, endpoint, record_count, fields_accessed, ip_address, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'reco-engine',
        'POST /api/app/recommend',
        1,
        JSON.stringify(['location_history', 'preferences']),
        '10.0.4.31',
        now,
      );

    res.json({
      allowed: true,
      status: 200,
      message: `Generated Indiranagar silk recommendations for ${user.user_id} (consent GRANTED).`,
      state: buildStateResponse(user.user_id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Recommendation check failed' });
  }
});

app.post('/api/app/export-users', (req, res) => {
  try {
    const shopDb = getShopDb();
    const govDb = getGovDb();
    const now = new Date().toISOString();
    const actor = typeof req.body?.actor === 'string' && req.body.actor.trim()
      ? req.body.actor.trim().slice(0, 64)
      : 'analytics-export-bot';

    // Deliberately selects ONLY exposed fields (name, email, phone) — never password_hash, payment_token, or order_amounts
    const exportedUsers = shopDb
      .prepare("SELECT user_id, sha_user_key, name FROM users ORDER BY CASE WHEN user_id = 'user_402' THEN 0 ELSE 1 END, user_id ASC LIMIT 120")
      .all() as { user_id: string; sha_user_key: string; name: string }[];

    const fieldsExposed = ['name', 'email', 'phone'];
    const fieldsNotExposed = ['password_hash', 'payment_token', 'order_amounts'];

    govDb
      .prepare(
        `INSERT INTO access_logs (actor, endpoint, record_count, fields_accessed, ip_address, timestamp)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        actor,
        'POST /api/app/export-users',
        exportedUsers.length,
        JSON.stringify(fieldsExposed),
        '198.51.100.73',
        now,
      );

    let incident = null;
    if (exportedUsers.length > 50) {
      const incidentId = generateId('INC');
      const containmentAction = 'Bulk export token revoked & endpoint rate-limited';
      const ruleTriggered = 'Bulk Export > 50 records in 60s';
      const status = 'DRAFT - Guidance only';

      govDb
        .prepare(
          `INSERT INTO incidents (
            incident_id, detected_at, rule_triggered, status, affected_count,
            affected_users, fields_exposed, fields_not_exposed, containment_action, limitations
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          incidentId,
          now,
          ruleTriggered,
          status,
          exportedUsers.length,
          JSON.stringify(exportedUsers),
          JSON.stringify(fieldsExposed),
          JSON.stringify(fieldsNotExposed),
          containmentAction,
          MANDATORY_LIMITATIONS,
        );

      incident = {
        incident_id: incidentId,
        detected_at: now,
        rule_triggered: ruleTriggered,
        status,
        affected_count: exportedUsers.length,
        affected_users: exportedUsers,
        fields_exposed: fieldsExposed,
        fields_not_exposed: fieldsNotExposed,
        containment_action: containmentAction,
        limitations: MANDATORY_LIMITATIONS,
      };
    }

    const query = typeof req.body?.query === 'string' ? req.body.query : 'user_402';
    res.json({
      ok: true,
      exportedCount: exportedUsers.length,
      incident,
      state: buildStateResponse(query),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk export simulation failed' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

async function start() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ConsentOS server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start ConsentOS server:', err);
  process.exit(1);
});
