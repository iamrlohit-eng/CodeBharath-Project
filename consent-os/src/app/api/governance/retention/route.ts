import { NextRequest, NextResponse } from 'next/server';
import { authorizeDeveloper } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import { executeTwoLayerErasure } from '@/lib/middleware/erasureEngine';
import { GUIDANCE_LIMITATION_NOTE } from '@/lib/templates/alerts';
import type { UserRecord } from '@/lib/types';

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
      userId?: unknown;
      simulateDays?: unknown;
    };

    const userId =
      typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim()
        : 'user_402';

    const simulateDays =
      typeof body.simulateDays === 'number' &&
      Number.isFinite(body.simulateDays) &&
      body.simulateDays > 0
        ? body.simulateDays
        : 30;

    const layer1 = getLayer1Db();
    const user = layer1
      .prepare('SELECT * FROM users WHERE user_id = ? OR sha_user_key = ? LIMIT 1')
      .get(userId, userId.toUpperCase()) as UserRecord | undefined;

    if (!user) {
      return NextResponse.json(
        { error: `User ${userId} not found` },
        { status: 404 }
      );
    }

    const nowMs = Date.now();
    const simulatedNowIso = new Date(
      nowMs + simulateDays * 24 * 60 * 60 * 1000
    ).toISOString();

    const retentionMs = Date.parse(user.retention_expires_at);
    const noticeTimestampMs = Number.isFinite(retentionMs)
      ? retentionMs - 7 * 24 * 60 * 60 * 1000
      : nowMs + Math.max(0, simulateDays - 7) * 24 * 60 * 60 * 1000;

    const advanceNotice7Day = {
      label: 'Guidance only',
      noticeType: '7_DAY_RETENTION_EXPIRY_WARNING',
      userId: user.user_id,
      recipientName: user.name,
      dispatchedAtSimulated: new Date(noticeTimestampMs).toISOString(),
      scheduledErasureAt: user.retention_expires_at,
      message: `[Guidance only] Advance 7-day retention notice for ${user.name} (${user.user_id}): Your personal profile data is scheduled for automatic two-layer erasure on ${user.retention_expires_at} unless renewed.`,
      limitationNote: GUIDANCE_LIMITATION_NOTE,
    };

    const erasureResult = executeTwoLayerErasure(
      user.user_id,
      'RETENTION_EXPIRY'
    );

    const cert = erasureResult.certificate;

    return NextResponse.json(
      {
        success: true,
        status: 'RETENTION_EXPIRED_AND_ERASED',
        label: 'Guidance only',
        simulatedDaysAdded: simulateDays,
        simulatedClock: simulatedNowIso,
        advanceNotice7Day,
        alreadyErased: erasureResult.alreadyErased,
        anonymizedOrderCount: erasureResult.anonymizedOrderCount,
        layer2DeletedCount: erasureResult.layer2DeletedCount,
        certificate: cert
          ? {
              ...cert,
              sha_user_key: 'HIDDEN — Issued only upon breach report',
              label: 'Guidance only',
              layers_cleared: JSON.parse(cert.layers_cleared),
              fields_erased: JSON.parse(cert.fields_erased),
              retained_anonymized: JSON.parse(cert.retained_anonymized),
            }
          : null,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/governance/retention:', error);
    return NextResponse.json(
      { error: 'Internal server error during retention simulation' },
      { status: 500 }
    );
  }
}
