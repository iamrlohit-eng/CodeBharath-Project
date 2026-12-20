import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeUser } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import { appendConsentEntry, verifyConsentChain } from '@/lib/crypto/hashChain';
import type { ConsentAction, UserRecord } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    ensureSeeded();

    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
      field?: unknown;
      purpose?: unknown;
      purposeKey?: unknown;
      action?: unknown;
      status?: unknown;
    };

    const userId =
      typeof body.userId === 'string' ? body.userId.trim() : '';
    const field =
      typeof body.field === 'string' ? body.field.trim() : '';
    const rawPurpose = body.purpose ?? body.purposeKey;
    const purpose = typeof rawPurpose === 'string' ? rawPurpose.trim() : '';
    const action = body.action ?? body.status;
    const allowedPurposes: Record<string, string[]> = {
      email: ['order_updates', 'marketing'],
      phone: ['delivery', 'marketing_calls'],
      location: ['recommendations'],
    };

    if (
      !userId ||
      !allowedPurposes[field]?.includes(purpose) ||
      (action !== 'GRANTED' && action !== 'WITHDRAWN')
    ) {
      return NextResponse.json(
        {
          error:
            'Invalid payload. Required: { userId, field, purpose, action: "GRANTED" | "WITHDRAWN" }',
        },
        { status: 400 }
      );
    }

    const authorization = authorizeUser(request, userId);
    if (!authorization.authorized) {
      return NextResponse.json(
        { error: authorization.error },
        { status: authorization.status }
      );
    }

    const db = getLayer1Db();
    const user = db
      .prepare('SELECT user_id, is_erased FROM users WHERE user_id = ?')
      .get(userId) as Pick<UserRecord, 'user_id' | 'is_erased'> | undefined;

    if (!user) {
      return NextResponse.json(
        { error: `User ${userId} not found` },
        { status: 404 }
      );
    }

    if (user.is_erased === 1 && action === 'GRANTED') {
      return NextResponse.json(
        {
          error: `Cannot grant consent for ${userId}: user PII has already been erased`,
        },
        { status: 409 }
      );
    }

    const entry = appendConsentEntry(
      userId,
      field,
      purpose,
      action as ConsentAction
    );
    if (action === 'WITHDRAWN') {
      db.prepare(
        `INSERT INTO privacy_requests (
          request_id, user_id, request_type, field, purpose, status, created_at
        ) VALUES (?, ?, 'CONSENT_WITHDRAWAL', ?, ?, 'PROCESSED', ?)`
      ).run(
        `PR-${randomUUID().slice(0, 8).toUpperCase()}`,
        userId,
        field,
        purpose,
        new Date().toISOString()
      );
    }

    const currentConsents = db
      .prepare(
        `SELECT c1.field, c1.purpose, c1.action, c1.timestamp, c1.current_hash
         FROM consent_ledger c1
         INNER JOIN (
           SELECT field, purpose, MAX(id) AS max_id
           FROM consent_ledger
           WHERE user_id = ?
           GROUP BY field, purpose
         ) latest ON c1.id = latest.max_id
         ORDER BY c1.field ASC, c1.purpose ASC`
      )
      .all(userId);

    return NextResponse.json(
      {
        success: true,
        status: 'RECORDED',
        entry,
        currentConsents,
        chainStatus: verifyConsentChain(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/governance/consent:', error);
    return NextResponse.json(
      { error: 'Internal server error while updating consent' },
      { status: 500 }
    );
  }
}
