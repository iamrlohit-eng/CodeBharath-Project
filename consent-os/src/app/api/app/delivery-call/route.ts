import { NextRequest, NextResponse } from 'next/server';
import { authorizeUser } from '@/lib/auth/session';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import { checkConsent } from '@/lib/middleware/consentGate';
import { logAccess } from '@/lib/middleware/accessLogger';
import { maskPhone } from '@/lib/crypto/privacyUtils';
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
      'phone',
      'delivery',
      'Trigger Delivery SMS/Call'
    );

    if (!gate.allowed) {
      return NextResponse.json(
        {
          status: 'BLOCKED',
          allowed: false,
          userId,
          field: 'phone',
          purpose: 'delivery',
          message: gate.message,
        },
        { status: 403 }
      );
    }

    const db = getLayer1Db();
    const user = db
      .prepare('SELECT user_id, name, phone FROM users WHERE user_id = ?')
      .get(userId) as Pick<UserRecord, 'user_id' | 'name' | 'phone'> | undefined;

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
      endpoint: '/api/app/delivery-call',
      userIds: [userId],
      fieldsAccessed: ['phone'],
    });

    return NextResponse.json(
      {
        status: 'DELIVERY_DISPATCHED',
        allowed: true,
        userId: user.user_id,
        recipientName: user.name,
        recipientPhoneMasked: maskPhone(user.phone),
        channel: 'SMS + Courier Call',
        orderId: latestOrder?.order_id ?? null,
        message: latestOrder
          ? `Delivery SMS & courier call triggered for ${latestOrder.product_name} (${latestOrder.status})`
          : 'Delivery SMS & courier call triggered',
        sentAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/app/delivery-call:', error);
    return NextResponse.json(
      { error: 'Internal server error while triggering delivery SMS/call' },
      { status: 500 }
    );
  }
}
