import { NextRequest, NextResponse } from 'next/server';
import { authorizeDeveloper } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import type { AccessLogRecord, IncidentRecord } from '@/lib/types';

export async function GET(request: NextRequest) {
  const authorization = authorizeDeveloper(request);
  if (!authorization.authorized) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    );
  }

  try {
    ensureSeeded();
    const layer1 = getLayer1Db();

    const rawIncidents = layer1
      .prepare('SELECT * FROM incidents ORDER BY detected_at DESC')
      .all() as IncidentRecord[];

    const incidents = rawIncidents.map((inc) => ({
      ...inc,
      affected_users: JSON.parse(inc.affected_users),
      fields_exposed: JSON.parse(inc.fields_exposed),
      fields_not_exposed: JSON.parse(inc.fields_not_exposed),
      regulator_draft: JSON.parse(inc.regulator_draft),
    }));

    const rawAccessLogs = layer1
      .prepare('SELECT * FROM access_logs ORDER BY timestamp DESC LIMIT 50')
      .all() as AccessLogRecord[];

    const accessLogs = rawAccessLogs.map((log) => ({
      ...log,
      affected_user_ids: JSON.parse(log.affected_user_ids),
      fields_accessed: JSON.parse(log.fields_accessed),
    }));

    return NextResponse.json(
      {
        label: 'DRAFT - Guidance only',
        totalIncidents: incidents.length,
        incidents,
        accessLogs,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in GET /api/governance/incidents:', error);
    return NextResponse.json(
      { error: 'Internal server error while fetching incidents' },
      { status: 500 }
    );
  }
}
