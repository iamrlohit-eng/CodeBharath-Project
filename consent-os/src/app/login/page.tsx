'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type LoginSession =
  | { role: 'customer'; userId: string; name: string }
  | { role: 'developer'; username: 'lohith' };

interface LoginResponse {
  success: boolean;
  session: LoginSession;
  error?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/session', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as { session: LoginSession };
        return data.session;
      })
      .then((session) => {
        if (!active || !session) return;
        localStorage.setItem('consentos-session', JSON.stringify(session));
        router.replace(session.role === 'developer' ? '/dashboard' : '/shop');
      })
      .catch(() => {
        if (active) setError('Could not verify an existing session.');
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as LoginResponse;
      if (!response.ok) {
        throw new Error(data.error ?? `Login failed (${response.status}).`);
      }

      localStorage.setItem('consentos-session', JSON.stringify(data.session));
      router.replace(data.session.role === 'developer' ? '/dashboard' : '/shop');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <p className="governance-eyebrow">CONSENTOS</p>
        <h1>ConsentOS</h1>
        <p className="login-intro">Privacy Governance Engine</p>
        <p className="login-guidance">
          <span className="pill pill-amber">GUIDANCE ONLY — Synthetic Demo</span>
        </p>

        <form className="login-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your name (e.g., Sunita) or Developer ID"
          />
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Same as your name"
          />
          {error && (
            <p className="governance-message error" role="alert">
              {error}
            </p>
          )}
          <button className="login-submit" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div className="login-demo">
          <strong>Quick demo fill</strong>
          <div>
            <button
              type="button"
              onClick={() => {
                setUsername('Sunita');
                setPassword('Sunita');
                setError(null);
              }}
            >
              Fill Customer (Sunita)
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('lohith');
                setPassword('lohith');
                setError(null);
              }}
            >
              Fill Developer (lohith)
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
