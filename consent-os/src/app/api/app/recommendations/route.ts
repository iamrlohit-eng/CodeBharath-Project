import { NextRequest, NextResponse } from 'next/server';
import { authorizeUser } from '@/lib/auth/session';
import { getLayer2Db, getUserProfileDoc } from '@/lib/db/layer2';
import { ensureSeeded } from '@/lib/db/seed';
import { checkConsent } from '@/lib/middleware/consentGate';
import { logAccess } from '@/lib/middleware/accessLogger';

const CATALOG_RECOMMENDATIONS = [
  {
    sku: 'VS-SLK-104',
    name: 'Mysore Silk Festive Saree',
    priceINR: 4299,
    tag: 'Indiranagar Trending',
  },
  {
    sku: 'VS-DRS-208',
    name: 'Handblock Indigo Midi Dress',
    priceINR: 2199,
    tag: 'Matches Silk Dress Order',
  },
  {
    sku: 'VS-KRT-312',
    name: 'Chanderi Embroidered Kurta',
    priceINR: 2799,
    tag: 'Bengaluru Same-Day Dispatch',
  },
];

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
      'location',
      'recommendations',
      'Fetch Location Recommendations'
    );

    if (!gate.allowed) {
      return NextResponse.json(
        {
          status: 'BLOCKED',
          allowed: false,
          userId,
          field: 'location',
          purpose: 'recommendations',
          message: gate.message,
        },
        { status: 403 }
      );
    }

    // Touch Layer 2 connection explicitly and load behavioral profile document
    getLayer2Db();
    const profileDoc = getUserProfileDoc(userId);

    const locations: string[] = profileDoc?.location_history
      ? (JSON.parse(profileDoc.location_history) as string[])
      : [];
    const preferences: Record<string, unknown> = profileDoc?.preferences
      ? (JSON.parse(profileDoc.preferences) as Record<string, unknown>)
      : {};
    const marketingTags: string[] = profileDoc?.marketing_tags
      ? (JSON.parse(profileDoc.marketing_tags) as string[])
      : [];

    logAccess({
      actor:
        authorization.session.role === 'developer'
          ? 'SYSTEM_ADMIN'
          : `CUSTOMER_${authorization.session.userId}`,
      endpoint: '/api/app/recommendations',
      userIds: [userId],
      fieldsAccessed: ['location_history', 'preferences'],
    });

    return NextResponse.json(
      {
        status: 'LOADED',
        allowed: true,
        userId,
        sourceLayer: 'Layer 2: Profile Document Store (data/layer2_profile_store.db)',
        primaryLocation: locations[0] ?? 'India (General)',
        preferences,
        marketingTags,
        recommendations: CATALOG_RECOMMENDATIONS,
        fetchedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/app/recommendations:', error);
    return NextResponse.json(
      { error: 'Internal server error while loading recommendations' },
      { status: 500 }
    );
  }
}
