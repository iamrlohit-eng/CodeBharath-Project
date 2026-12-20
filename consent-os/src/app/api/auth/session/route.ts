import { NextRequest, NextResponse } from 'next/server';
import { getLayer1Db } from '@/lib/db/layer1';
import { readSession } from '@/lib/auth/session';

export async function GET(request: NextRequest) {
  const session = readSession(request);
  if (!session) {
    return NextResponse.json({ error: 'Login is required.' }, { status: 401 });
  }

  if (session.role === 'customer') {
    const user = getLayer1Db()
      .prepare('SELECT is_erased FROM users WHERE user_id = ?')
      .get(session.userId) as { is_erased: number } | undefined;
    if (!user || user.is_erased === 1) {
      return NextResponse.json(
        { error: 'This customer session is no longer active.' },
        { status: 401 }
      );
    }
  }

  return NextResponse.json({ session });
}
