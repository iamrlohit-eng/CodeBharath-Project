import crypto from 'crypto';
import { getLayer1Db } from '@/lib/db/layer1';
import type { ConsentAction, ConsentLedgerEntry } from '@/lib/types';

export const GENESIS_HASH = '0000000000000000';

export function computeConsentHash(
  prevHash: string,
  userId: string,
  field: string,
  purpose: string,
  action: ConsentAction,
  timestamp: string
): string {
  const payload = `${prevHash}${userId}${field}${purpose}${action}${timestamp}`;
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function appendConsentEntry(
  userId: string,
  field: string,
  purpose: string,
  action: ConsentAction,
  timestampOverride?: string
): ConsentLedgerEntry {
  const db = getLayer1Db();

  const insertTx = db.transaction((): ConsentLedgerEntry => {
    const latest = db
      .prepare('SELECT current_hash FROM consent_ledger ORDER BY id DESC LIMIT 1')
      .get() as { current_hash: string } | undefined;

    const prevHash = latest ? latest.current_hash : GENESIS_HASH;
    const timestamp = timestampOverride ?? new Date().toISOString();
    const currentHash = computeConsentHash(
      prevHash,
      userId,
      field,
      purpose,
      action,
      timestamp
    );

    const info = db
      .prepare(
        `INSERT INTO consent_ledger (user_id, field, purpose, action, timestamp, prev_hash, current_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, field, purpose, action, timestamp, prevHash, currentHash);

    return {
      id: Number(info.lastInsertRowid),
      user_id: userId,
      field,
      purpose,
      action,
      timestamp,
      prev_hash: prevHash,
      current_hash: currentHash,
    };
  });

  return insertTx();
}

export interface ChainVerificationResult {
  valid: boolean;
  totalEntries: number;
  brokenAtId: number | null;
  reason?: string;
}

export function verifyConsentChain(): ChainVerificationResult {
  const db = getLayer1Db();
  const rows = db
    .prepare('SELECT * FROM consent_ledger ORDER BY id ASC')
    .all() as ConsentLedgerEntry[];

  let expectedPrevHash = GENESIS_HASH;

  for (const row of rows) {
    if (row.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtId: row.id,
        reason: `Broken prev_hash link at entry id=${row.id}`,
      };
    }

    const recalculated = computeConsentHash(
      row.prev_hash,
      row.user_id,
      row.field,
      row.purpose,
      row.action,
      row.timestamp
    );

    if (recalculated !== row.current_hash) {
      return {
        valid: false,
        totalEntries: rows.length,
        brokenAtId: row.id,
        reason: `SHA-256 hash mismatch at entry id=${row.id}`,
      };
    }

    expectedPrevHash = row.current_hash;
  }

  return {
    valid: true,
    totalEntries: rows.length,
    brokenAtId: null,
  };
}
