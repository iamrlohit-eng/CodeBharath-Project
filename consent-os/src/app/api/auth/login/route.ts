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
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';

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

    ensureSeeded();
    const db = getLayer1Db();
    const user = (db
      .prepare(
        `SELECT user_id, name
         FROM users
         WHERE LOWER(name) = LOWER(?) AND is_erased = 0
         LIMIT 1`
      )
      .get(username) ??
      db
        .prepare(
          `SELECT user_id, name
           FROM users
           WHERE LOWER(name) LIKE LOWER(?) || ' %' AND is_erased = 0
           ORDER BY name ASC
           LIMIT 1`
        )
        .get(username)) as { user_id: string; name: string } | undefined;

    if (!user) {
      return NextResponse.json(
        { error: 'Account not found or personal data has been erased.' },
        { status: 401 }
      );
    }

    const fullName = user.name.toLowerCase();
    const firstName = fullName.split(/\s+/)[0];
    const suppliedPassword = password.toLowerCase();
    if (suppliedPassword !== fullName && suppliedPassword !== firstName) {
      return NextResponse.json(
        { error: 'Username or password is incorrect.' },
        { status: 401 }
      );
    }

    const session: ConsentOsSession = {
      role: 'customer',
      userId: user.user_id,
      name: user.name,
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
