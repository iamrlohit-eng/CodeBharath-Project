import { getLayer1Db } from '@/lib/db/layer1';
import type { ConsentAction } from '@/lib/types';

export interface ConsentCheckResult {
  allowed: boolean;
  status: 200 | 403;
  message?: string;
  latestAction?: ConsentAction | null;
}

export function checkConsent(
  userId: string,
  field: string,
  purpose: string,
  actionLabel: string
): ConsentCheckResult {
  const db = getLayer1Db();
  const timestamp = new Date().toISOString();

  const latest = db
    .prepare(
      `SELECT action FROM consent_ledger
       WHERE user_id = ? AND field = ? AND purpose = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(userId, field, purpose) as { action: ConsentAction } | undefined;

  if (!latest || latest.action !== 'GRANTED') {
    db.prepare(
      `INSERT INTO blocked_attempts (user_id, action_attempted, field, purpose, timestamp)
       VALUES (?, ?, ?, ?, ?)`
    ).run(userId, actionLabel, field, purpose, timestamp);

    return {
      allowed: false,
      status: 403,
      latestAction: latest?.action ?? null,
      message: `403 BLOCKED: Consent withdrawn for ${field} (${purpose})`,
    };
  }

  const user = db
    .prepare('SELECT is_erased FROM users WHERE user_id = ?')
    .get(userId) as { is_erased: number } | undefined;

  if (!user || user.is_erased === 1) {
    db.prepare(
      `INSERT INTO blocked_attempts (user_id, action_attempted, field, purpose, timestamp)
       VALUES (?, ?, ?, ?, ?)`
    ).run(userId, actionLabel, field, purpose, timestamp);

    return {
      allowed: false,
      status: 403,
      latestAction: latest.action,
      message: `403 BLOCKED: User record ${userId} has been erased or does not exist`,
    };
  }

  return {
    allowed: true,
    status: 200,
    latestAction: latest.action,
  };
}
