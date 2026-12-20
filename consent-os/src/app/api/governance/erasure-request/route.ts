import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { readSession } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';

export async function POST(request: NextRequest) {
  const session = readSession(request);
  if (!session) {
    return NextResponse.json({ error: 'Login is required.' }, { status: 401 });
  }
  if (session.role !== 'customer') {
    return NextResponse.json(
      { error: 'Data erasure requests must be submitted from a customer session.' },
      { status: 403 }
    );
  }

  try {
    ensureSeeded();
    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
    };
    const userId =
      typeof body.userId === 'string' ? body.userId.trim() : '';
    if (userId.toLowerCase() !== session.userId.toLowerCase()) {
      return NextResponse.json(
        { error: 'Customers can request erasure only for their own account.' },
        { status: 403 }
      );
    }

    const db = getLayer1Db();
    const user = db
      .prepare('SELECT is_erased FROM users WHERE user_id = ?')
      .get(session.userId) as { is_erased: number } | undefined;
    if (!user || user.is_erased === 1) {
      return NextResponse.json(
        { error: 'This account is unavailable for an erasure request.' },
        { status: 409 }
      );
    }

    const existing = db
      .prepare(
        `SELECT request_id FROM privacy_requests
         WHERE user_id = ? AND request_type = 'DATA_ERASURE' AND status = 'REQUESTED'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(session.userId) as { request_id: string } | undefined;
    const requestId = existing?.request_id ?? `PR-${randomUUID().slice(0, 8).toUpperCase()}`;
    if (!existing) {
      db.prepare(
        `INSERT INTO privacy_requests (
          request_id, user_id, request_type, status, created_at
        ) VALUES (?, ?, 'DATA_ERASURE', 'REQUESTED', ?)`
      ).run(requestId, session.userId, new Date().toISOString());
    }

    return NextResponse.json(
      {
        success: true,
        requestId,
        status: 'REQUESTED',
        message: 'Your data erasure request was recorded for review.',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error in POST /api/governance/erasure-request:', error);
    return NextResponse.json(
      { error: 'Unable to record the data erasure request.' },
      { status: 500 }
    );
  }
}
