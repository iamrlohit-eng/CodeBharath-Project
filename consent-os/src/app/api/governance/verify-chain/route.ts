import { NextRequest, NextResponse } from 'next/server';
import { authorizeDeveloper } from '@/lib/auth/session';
import { ensureSeeded } from '@/lib/db/seed';
import { verifyConsentChain } from '@/lib/crypto/hashChain';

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
    const result = verifyConsentChain();

    return NextResponse.json(
      {
        ...result,
        status: result.valid ? 'VALID' : 'TAMPERED',
        checkedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in GET /api/governance/verify-chain:', error);
    return NextResponse.json(
      { error: 'Internal server error while verifying consent hash chain' },
      { status: 500 }
    );
  }
}
