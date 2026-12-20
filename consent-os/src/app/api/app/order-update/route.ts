import { NextRequest, NextResponse } from 'next/server';
import { authorizeUser } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import { checkConsent } from '@/lib/middleware/consentGate';
import { logAccess } from '@/lib/middleware/accessLogger';
import { maskEmail } from '@/lib/crypto/privacyUtils';
import type { OrderRecord, UserRecord } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    ensureSeeded();

    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
    };
    const userId =
      typeof body.userId === 'string' && body.userId.trim()
        ? body.userId.trim()
        : '';

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing required field: userId' },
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

    const gate = checkConsent(
      userId,
      'email',
      'order_updates',
      'Send Order Update Email'
    );

    if (!gate.allowed) {
      return NextResponse.json(
        {
          status: 'BLOCKED',
          allowed: false,
          userId,
          field: 'email',
          purpose: 'order_updates',
          message: gate.message,
        },
        { status: 403 }
      );
    }

    const db = getLayer1Db();
    const user = db
      .prepare('SELECT user_id, name, email FROM users WHERE user_id = ?')
      .get(userId) as Pick<UserRecord, 'user_id' | 'name' | 'email'> | undefined;

    if (!user) {
      return NextResponse.json(
        { error: `User ${userId} not found` },
        { status: 404 }
      );
    }

    const latestOrder = db
      .prepare(
        'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(userId) as OrderRecord | undefined;

    logAccess({
      actor:
        authorization.session.role === 'developer'
          ? 'SYSTEM_ADMIN'
          : `CUSTOMER_${authorization.session.userId}`,
      endpoint: '/api/app/order-update',
      userIds: [userId],
      fieldsAccessed: ['email'],
    });

    return NextResponse.json(
      {
        status: 'SENT',
        allowed: true,
        userId: user.user_id,
        recipientName: user.name,
        recipientEmailMasked: maskEmail(user.email),
        order: latestOrder ?? null,
        message: latestOrder
          ? `Order update sent for ${latestOrder.product_name} (${latestOrder.order_id})`
          : 'Order status notification sent',
        sentAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/app/order-update:', error);
    return NextResponse.json(
      { error: 'Internal server error while sending order update' },
      { status: 500 }
    );
  }
}
