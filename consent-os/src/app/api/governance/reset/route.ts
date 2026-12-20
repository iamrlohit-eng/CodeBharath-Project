import { NextResponse } from 'next/server';
import { resetAndSeedDatabase } from '@/lib/db/seed';
import { verifyConsentChain } from '@/lib/crypto/hashChain';

export async function POST() {
  try {
    const summary = resetAndSeedDatabase();
    const chainStatus = verifyConsentChain();

    return NextResponse.json(
      {
        success: true,
        status: 'RESET_COMPLETE',
        summary,
        chainStatus,
        resetAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in POST /api/governance/reset:', error);
    return NextResponse.json(
      { error: 'Internal server error during database reset' },
      { status: 500 }
    );
  }
}
