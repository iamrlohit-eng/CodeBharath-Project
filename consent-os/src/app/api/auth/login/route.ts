import { NextRequest, NextResponse } from 'next/server';
import { getLayer1Db } from '@/lib/db/layer1';
import { ensureSeeded } from '@/lib/db/seed';
import {
  setSessionCookie,
  type ConsentOsSession,
} from '@/lib/auth/session';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      username?: unknown;
      password?: unknown;
    };
    const username =
      typeof body.username === 'string' ? body.username.trim() : '';
    const password =
      typeof body.password === 'string' ? body.password.trim() : '';

    if (
      username.toLowerCase() === 'lohith' &&
      password.toLowerCase() === 'lohith'
    ) {
      const session: ConsentOsSession = {
        role: 'developer',
        username: 'lohith',
      };
      const response = NextResponse.json({ success: true, session });
      setSessionCookie(response, session);
      return response;
    }

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Enter a seeded customer name and its exact full name.' },
        { status: 400 }
      );
    }

    ensureSeeded();
    const users = getLayer1Db()
      .prepare(
        `SELECT user_id, name
         FROM users
         WHERE is_erased = 0
         ORDER BY user_id ASC`
      )
      .all() as Array<{ user_id: string; name: string }>;
    const normalizedUsername = username.toLocaleLowerCase();
    const normalizedPassword = password.toLocaleLowerCase();
    const user = users.find((candidate) => {
      const fullName = candidate.name.toLocaleLowerCase();
      const firstName = fullName.split(/\s+/)[0];
      return (
        fullName === normalizedPassword &&
        (fullName === normalizedUsername || firstName === normalizedUsername)
      );
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Customer credentials do not match an active seeded account.' },
        { status: 401 }
      );
    }

    const session: ConsentOsSession = {
      role: 'customer',
      userId: user.user_id,
      displayName: user.name,
    };
    const response = NextResponse.json({ success: true, session });
    setSessionCookie(response, session);
    return response;
  } catch (error) {
    console.error('Error in POST /api/auth/login:', error);
    return NextResponse.json(
      { error: 'Unable to sign in.' },
      { status: 500 }
    );
  }
}
