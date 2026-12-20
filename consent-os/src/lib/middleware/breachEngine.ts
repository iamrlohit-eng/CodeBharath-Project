import crypto from 'crypto';
import { getLayer1Db } from '@/lib/db/layer1';
import { logAccess, type LogAccessInput } from '@/lib/middleware/accessLogger';
import { generateIncidentAlerts } from '@/lib/templates/alerts';
import type { AccessLogRecord, IncidentRecord } from '@/lib/types';

export const ALL_USER_COLUMNS = [
  'name',
  'email',
  'phone',
  'address',
  'password_hash',
  'payment_token',
] as const;

const PII_FIELDS = new Set(['name', 'email', 'phone', 'address']);

export interface AccessAnalysisResult {
  accessLog: AccessLogRecord;
  incidentTriggered: boolean;
  rulesTriggered: string[];
  incident: IncidentRecord | null;
}

export function logAndAnalyzeAccess(
  input: LogAccessInput
): AccessAnalysisResult {
  const db = getLayer1Db();
  const accessLog = logAccess(input);

  const windowStartIso = new Date(Date.now() - 60 * 1000).toISOString();
  const volumeRow = db
    .prepare(
      `SELECT COALESCE(SUM(record_count), 0) AS total_records
       FROM access_logs
       WHERE timestamp >= ?`
    )
    .get(windowStartIso) as { total_records: number };

  const volumeRuleTriggered =
    input.userIds.length > 50 || volumeRow.total_records > 50;
  const accessesPii = input.fieldsAccessed.some((field) => PII_FIELDS.has(field));
  const roleRuleTriggered = input.actor !== 'SYSTEM_ADMIN' && accessesPii;

  const rulesTriggered: string[] = [];
  if (volumeRuleTriggered) {
    rulesTriggered.push(
      `VOLUME_THRESHOLD_EXCEEDED (${Math.max(
        input.userIds.length,
        volumeRow.total_records
      )} records in 60s > 50)`
    );
  }
  if (roleRuleTriggered) {
    rulesTriggered.push(
      `UNAUTHORIZED_ROLE_PII_EXPORT (actor=${input.actor} !== SYSTEM_ADMIN)`
    );
  }

  if (rulesTriggered.length === 0) {
    return {
      accessLog,
      incidentTriggered: false,
      rulesTriggered: [],
      incident: null,
    };
  }

  const incidentId = `INC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const detectedAt = new Date().toISOString();

  let incidentType = 'UNAUTHORIZED_PII_EXPORT';
  if (volumeRuleTriggered && roleRuleTriggered) {
    incidentType = 'BULK_UNAUTHORIZED_PII_EXPORT';
  } else if (volumeRuleTriggered) {
    incidentType = 'BULK_PII_EXPORT';
  }

  const fieldsExposed = [...input.fieldsAccessed];
  const fieldsNotExposed = ALL_USER_COLUMNS.filter(
    (col) => !fieldsExposed.includes(col)
  );
  const containmentAction =
    'Export flagged by ConsentOS Breach Engine; access telemetry recorded, actor session flagged for revocation, and Guidance-only user/regulator drafts generated.';

  const alerts = generateIncidentAlerts(
    {
      incidentId,
      detectedAt,
      incidentType,
      actor: input.actor,
      endpoint: input.endpoint,
      affectedCount: input.userIds.length,
      affectedUsers: input.userIds,
      fieldsExposed,
      fieldsNotExposed,
    },
    rulesTriggered.join(' + '),
    containmentAction
  );

  const affectedUsersJson = JSON.stringify(input.userIds);
  const fieldsExposedJson = JSON.stringify(fieldsExposed);
  const fieldsNotExposedJson = JSON.stringify(fieldsNotExposed);
  const regulatorDraftJson = JSON.stringify(alerts.regulatorDraft);
  const status = 'DRAFT - Guidance only';

  db.prepare(
    `INSERT INTO incidents (
      incident_id, detected_at, incident_type, affected_count, affected_users,
      fields_exposed, fields_not_exposed, containment_action,
      user_alert_en, user_alert_kn, user_alert_hi, regulator_draft, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    incidentId,
    detectedAt,
    incidentType,
    input.userIds.length,
    affectedUsersJson,
    fieldsExposedJson,
    fieldsNotExposedJson,
    containmentAction,
    alerts.userAlertEn,
    alerts.userAlertKn,
    alerts.userAlertHi,
    regulatorDraftJson,
    status
  );

  const incident: IncidentRecord = {
    incident_id: incidentId,
    detected_at: detectedAt,
    incident_type: incidentType,
    affected_count: input.userIds.length,
    affected_users: affectedUsersJson,
    fields_exposed: fieldsExposedJson,
    fields_not_exposed: fieldsNotExposedJson,
    containment_action: containmentAction,
    user_alert_en: alerts.userAlertEn,
    user_alert_kn: alerts.userAlertKn,
    user_alert_hi: alerts.userAlertHi,
    regulator_draft: regulatorDraftJson,
    status,
  };

  return {
    accessLog,
    incidentTriggered: true,
    rulesTriggered,
    incident,
  };
}
