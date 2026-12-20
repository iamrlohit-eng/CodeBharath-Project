import { NextRequest, NextResponse } from 'next/server';
import { ensureSeeded } from '@/lib/db/seed';
import { executeTwoLayerErasure } from '@/lib/middleware/erasureEngine';
import type { ErasureTriggerType } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    ensureSeeded();

    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
      triggerType?: unknown;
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

    const triggerType: ErasureTriggerType =
      body.triggerType === 'RETENTION_EXPIRY'
        ? 'RETENTION_EXPIRY'
        : 'ON_DEMAND';

    const result = executeTwoLayerErasure(userId, triggerType);

    if (!result.found) {
      return NextResponse.json(
        { error: `User ${userId} not found` },
        { status: 404 }
      );
    }

    const cert = result.certificate;

    return NextResponse.json(
      {
        success: true,
        status: 'ERASED',
        label: 'Guidance only',
        alreadyErased: result.alreadyErased,
        anonymizedOrderCount: result.anonymizedOrderCount,
        layer2DeletedCount: result.layer2DeletedCount,
        certificate: cert
          ? {
              ...cert,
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
    console.error('Error in POST /api/governance/erasure:', error);
    return NextResponse.json(
      { error: 'Internal server error during two-layer erasure' },
      { status: 500 }
    );
  }
}
