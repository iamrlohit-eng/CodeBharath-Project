import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextResponse } from 'next/server';

export const SESSION_STORAGE_KEY = 'consentos-session';
export const SESSION_COOKIE_NAME = 'consentos_session';

export interface CustomerSession {
  role: 'customer';
  userId: string;
  displayName: string;
}

export interface DeveloperSession {
  role: 'developer';
  username: 'lohith';
}

export type ConsentOsSession = CustomerSession | DeveloperSession;

interface SignedSession {
  session: ConsentOsSession;
  expiresAt: number;
}

function sessionSecret(): string {
  const secret = process.env.CONSENTOS_SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('CONSENTOS_SESSION_SECRET must be configured in production.');
  }
  return 'consentos-local-demo-session-secret';
}

function sign(payload: string): string {
  return createHmac('sha256', sessionSecret())
    .update(payload)
    .digest('base64url');
}

function isSession(value: unknown): value is ConsentOsSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Record<string, unknown>;
  if (session.role === 'developer') {
    return session.username === 'lohith';
  }
  return (
    session.role === 'customer' &&
    typeof session.userId === 'string' &&
    typeof session.displayName === 'string'
  );
}

export function createSessionToken(session: ConsentOsSession): string {
  const payload = Buffer.from(
    JSON.stringify({
      session,
      expiresAt: Date.now() + 8 * 60 * 60 * 1000,
    } satisfies SignedSession)
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readSession(request: Request): ConsentOsSession | null {
  try {
    const cookieHeader = request.headers.get('cookie') ?? '';
    const sessionCookie = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
    if (!sessionCookie) return null;

    const token = decodeURIComponent(
      sessionCookie.slice(SESSION_COOKIE_NAME.length + 1)
    );
    const separator = token.lastIndexOf('.');
    if (separator <= 0) return null;

    const payload = token.slice(0, separator);
    const signature = token.slice(separator + 1);
    const expected = sign(payload);
    const signatureBuffer = Buffer.from(signature, 'base64url');
    const expectedBuffer = Buffer.from(expected, 'base64url');
    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return null;
    }

    const decoded: unknown = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      !('session' in decoded) ||
      !('expiresAt' in decoded)
    ) {
      return null;
    }

    const stored = decoded as SignedSession;
    return stored.expiresAt > Date.now() && isSession(stored.session)
      ? stored.session
      : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  response: NextResponse,
  session: ConsentOsSession
): void {
  response.cookies.set(SESSION_COOKIE_NAME, createSessionToken(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 8 * 60 * 60,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export function authorizeDeveloper(request: Request):
  | { authorized: true; session: DeveloperSession }
  | { authorized: false; status: 401 | 403; error: string } {
  const session = readSession(request);
  if (!session) {
    return {
      authorized: false,
      status: 401,
      error: 'Developer login is required.',
    };
  }
  if (session.role !== 'developer') {
    return {
      authorized: false,
      status: 403,
      error: 'This action is available to developers only.',
    };
  }
  return { authorized: true, session };
}

export function authorizeUser(
  request: Request,
  userId: string
):
  | { authorized: true; session: ConsentOsSession }
  | { authorized: false; status: 401 | 403; error: string } {
  const session = readSession(request);
  if (!session) {
    return { authorized: false, status: 401, error: 'Login is required.' };
  }
  if (
    session.role === 'customer' &&
    session.userId.toLowerCase() !== userId.toLowerCase()
  ) {
    return {
      authorized: false,
      status: 403,
      error: 'Customers can access only their own records.',
    };
  }
  return { authorized: true, session };
}
