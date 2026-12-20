import { NextRequest, NextResponse } from 'next/server';
import { authorizeDeveloper } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import { logAndAnalyzeAccess } from '@/lib/middleware/breachEngine';

const ALLOWED_EXPORT_COLUMNS = new Set([
  'user_id',
  'name',
  'email',
  'phone',
  'address',
  'password_hash',
  'payment_token',
  'retention_expires_at',
  'is_erased',
]);

export async function POST(request: NextRequest) {
  const authorization = authorizeDeveloper(request);
  if (!authorization.authorized) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    );
  }

  try {
    ensureSeeded();

    const body = (await request.json().catch(() => ({}))) as {
      actor?: unknown;
      fields?: unknown;
      limit?: unknown;
    };

    const actor =
      typeof body.actor === 'string' && body.actor.trim()
        ? body.actor.trim()
        : 'MARKETING_ANALYST';
    const db = getLayer1Db();
    const existingLock = db
      .prepare(
        'SELECT incident_id, locked_at FROM locked_export_actors WHERE actor = ?'
      )
      .get(actor) as { incident_id: string; locked_at: string } | undefined;
    if (existingLock) {
      return NextResponse.json(
        {
          status: 'LOCKED',
          allowed: false,
          actor,
          incidentId: existingLock.incident_id,
          lockedAt: existingLock.locked_at,
          message: 'This actor is blocked and the download tool is locked after a flagged export.',
        },
        { status: 423 }
      );
    }

    const rawFields = Array.isArray(body.fields)
      ? body.fields.filter((f): f is string => typeof f === 'string')
      : ['name', 'email', 'phone'];

    const fieldsAccessed = rawFields.filter((f) =>
      ALLOWED_EXPORT_COLUMNS.has(f)
    );
    if (fieldsAccessed.length === 0) {
      return NextResponse.json(
        { error: 'No valid user fields specified for export' },
        { status: 400 }
      );
    }

    const parsedLimit =
      typeof body.limit === 'number' && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(500, Math.floor(body.limit)))
        : 120;

    // Always select user_id internally for access telemetry without altering requested projection
    const selectColumns = Array.from(new Set(['user_id', ...fieldsAccessed]));
    const sql = `SELECT ${selectColumns.join(', ')} FROM users ORDER BY user_id ASC LIMIT ?`;

    const rawRows = db.prepare(sql).all(parsedLimit) as Array<
      Record<string, unknown> & { user_id: string }
    >;

    const userIds = rawRows.map((row) => row.user_id);

    const exportedRows = rawRows.map((row) => {
      const projected: Record<string, unknown> = {};
      for (const field of fieldsAccessed) {
        projected[field] = row[field];
      }
      return projected;
    });

    const analysis = logAndAnalyzeAccess({
      actor,
      endpoint: '/api/app/export-users',
      userIds,
      fieldsAccessed,
    });

    return NextResponse.json(
      {
        success: true,
        exportedCount: exportedRows.length,
        actor,
        fieldsExported: fieldsAccessed,
        rows: exportedRows,
        accessLog: analysis.accessLog,
        incidentTriggered: analysis.incidentTriggered,
        rulesTriggered: analysis.rulesTriggered,
        incident: analysis.incident
          ? {
              ...analysis.incident,
              affected_users: JSON.parse(analysis.incident.affected_users),
              fields_exposed: JSON.parse(analysis.incident.fields_exposed),
              fields_not_exposed: JSON.parse(
                analysis.incident.fields_not_exposed
              ),
              regulator_draft: JSON.parse(analysis.incident.regulator_draft),
            }
          : null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/app/export-users:', error);
    return NextResponse.json(
      { error: 'Internal server error during user export' },
      { status: 500 }
    );
  }
}
