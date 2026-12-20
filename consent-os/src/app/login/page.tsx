'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type LoginMode = 'customer' | 'developer';
type LoginSession =
  | { role: 'customer'; userId: string; displayName: string }
  | { role: 'developer'; username: 'lohith' };

interface LoginResponse {
  success: boolean;
  session: LoginSession;
  error?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>('customer');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/session', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as {
          session: LoginSession;
        };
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

  function chooseMode(nextMode: LoginMode) {
    setMode(nextMode);
    setUsername('');
    setPassword('');
    setError(null);
  }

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

  function fillDemo(role: LoginMode) {
    chooseMode(role);
    if (role === 'customer') {
      setUsername('Sunita');
      setPassword('Sunita Rao');
    } else {
      setUsername('lohith');
      setPassword('lohith');
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <p className="governance-eyebrow">VASTRASHOP · CONSENTOS</p>
        <h1>Welcome back</h1>
        <p className="login-intro">
          Sign in to manage your shopping choices or open the privacy governance workspace.
        </p>

        <div className="login-modes" role="tablist" aria-label="Choose sign-in role">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'customer'}
            className={mode === 'customer' ? 'active' : ''}
            onClick={() => chooseMode('customer')}
          >
            Customer Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'developer'}
            className={mode === 'developer' ? 'active' : ''}
            onClick={() => chooseMode('developer')}
          >
            Developer Login
          </button>
        </div>

        <form className="login-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            autoComplete="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder={mode === 'customer' ? 'e.g. Sunita' : 'lohith'}
          />
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete={mode === 'developer' ? 'current-password' : 'off'}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={mode === 'customer' ? 'Enter your exact full name' : 'lohith'}
          />
          {error && <p className="governance-message error" role="alert">{error}</p>}
          <button className="login-submit" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : `Continue as ${mode === 'customer' ? 'Customer' : 'Developer'}`}
          </button>
        </form>

        <div className="login-demo">
          <strong>Quick demo autofill</strong>
          <div>
            <button type="button" onClick={() => fillDemo('customer')}>
              Fill Sunita
            </button>
            <button type="button" onClick={() => fillDemo('developer')}>
              Fill Developer
            </button>
          </div>
        </div>
        <p className="login-guidance">
          Demo accounts use synthetic data. Guidance only — not a claim of legal compliance.
        </p>
      </section>
    </main>
  );
}
