import crypto from 'crypto';
import { getLayer1Db } from '@/lib/db/layer1';
import type { AccessLogRecord } from '@/lib/types';

export interface LogAccessInput {
  actor: string;
  endpoint: string;
  userIds: string[];
  fieldsAccessed: string[];
}

export function logAccess(input: LogAccessInput): AccessLogRecord {
  const db = getLayer1Db();
  const logId = `log_${crypto.randomUUID().slice(0, 12)}`;
  const timestamp = new Date().toISOString();
  const affectedUserIdsJson = JSON.stringify(input.userIds);
  const fieldsAccessedJson = JSON.stringify(input.fieldsAccessed);

  db.prepare(
    `INSERT INTO access_logs (
      log_id, actor, endpoint, record_count, affected_user_ids, fields_accessed, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    logId,
    input.actor,
    input.endpoint,
    input.userIds.length,
    affectedUserIdsJson,
    fieldsAccessedJson,
    timestamp
  );

  return {
    log_id: logId,
    actor: input.actor,
    endpoint: input.endpoint,
    record_count: input.userIds.length,
    affected_user_ids: affectedUserIdsJson,
    fields_accessed: fieldsAccessedJson,
    timestamp,
  };
}
