import { NextRequest, NextResponse } from 'next/server';
import { authorizeDeveloper } from '@/lib/auth/session';
import { maskEmail, maskName, maskPhone } from '@/lib/crypto/privacyUtils';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';

interface AccountRow {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  is_erased: number;
}

interface RequestRow {
  request_id: string;
  user_id: string;
  request_type: 'CONSENT_WITHDRAWAL' | 'DATA_ERASURE';
  field: string | null;
  purpose: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
}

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
    const db = getLayer1Db();
    const users = db
      .prepare(
        `SELECT user_id, name, email, phone, is_erased
         FROM users
         ORDER BY CASE WHEN user_id = 'user_402' THEN 0 ELSE 1 END, user_id ASC`
      )
      .all() as AccountRow[];
    const requests = db
      .prepare(
        `SELECT request_id, user_id, request_type, field, purpose, status,
                created_at, processed_at
         FROM privacy_requests
         ORDER BY created_at DESC`
      )
      .all() as RequestRow[];
    const consentRows = db
      .prepare(
        `SELECT user_id, action
         FROM consent_ledger
         WHERE id IN (
           SELECT MAX(id) FROM consent_ledger GROUP BY user_id, field, purpose
         )`
      )
      .all() as Array<{ user_id: string; action: string }>;
    const withdrawnUserIds = new Set(
      consentRows.filter((row) => row.action === 'WITHDRAWN').map((row) => row.user_id)
    );
    const latestRequest = new Map<string, RequestRow>();
    for (const privacyRequest of requests) {
      if (!latestRequest.has(privacyRequest.user_id)) {
        latestRequest.set(privacyRequest.user_id, privacyRequest);
      }
    }
    const certifiedUserIds = new Set(
      (
        db.prepare('SELECT DISTINCT user_id FROM erasure_certificates').all() as Array<{
          user_id: string;
        }>
      ).map((row) => row.user_id)
    );
    const userNames = new Map(users.map((user) => [user.user_id, user.name]));

    return NextResponse.json({
      accounts: users.map((user) => {
        const requestRecord = latestRequest.get(user.user_id);
        const pendingErasure = requests.some(
          (entry) =>
            entry.user_id === user.user_id &&
            entry.request_type === 'DATA_ERASURE' &&
            entry.status === 'REQUESTED'
        );
        let status = 'Active';
        if (user.is_erased === 1 && certifiedUserIds.has(user.user_id)) {
          status = 'Erased & Certified';
        } else if (pendingErasure) {
          status = 'Erasure Requested';
        } else if (withdrawnUserIds.has(user.user_id)) {
          status = 'Consent Withdrawn';
        }

        return {
          user_id: user.user_id,
          name: maskName(user.name),
          email: maskEmail(user.email),
          phone: maskPhone(user.phone),
          is_erased: Boolean(user.is_erased),
          status,
          latest_request: requestRecord
            ? {
                request_id: requestRecord.request_id,
                type: requestRecord.request_type,
                field: requestRecord.field,
                purpose: requestRecord.purpose,
                status: requestRecord.status,
                created_at: requestRecord.created_at,
              }
            : null,
        };
      }),
      requests: requests.map((entry) => ({
        ...entry,
        display_name: userNames.has(entry.user_id)
          ? maskName(userNames.get(entry.user_id) ?? '')
          : 'Unknown subject',
      })),
    });
  } catch (error) {
    console.error('Error in GET /api/governance/accounts:', error);
    return NextResponse.json(
      { error: 'Unable to load requested accounts.' },
      { status: 500 }
    );
  }
}
