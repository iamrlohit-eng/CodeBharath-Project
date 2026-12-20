'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  downloadErasureCertificatePdf,
  downloadIncidentPdf,
} from '@/lib/export/pdfGenerator';
import {
  buildDpdpNotice3,
  DPDP_GUIDANCE_LABEL,
  DPDP_NOTICE_1,
  DPDP_NOTICE_2,
} from '@/lib/templates/dpdpNotices';

type DashboardTab = 'consent' | 'erasure' | 'incidents';
type DashboardLanguage = 'en' | 'kn' | 'hi';
type ConsentAction = 'GRANTED' | 'WITHDRAWN';

interface ConsentState {
  user_id: string;
  field: string;
  purpose: string;
  purpose_key: string;
  action: ConsentAction;
  timestamp: string | null;
  current_hash: string | null;
}

interface DashboardState {
  hasBreachReport: boolean;
  user: {
    user_id: string;
    sha_user_key: string;
    name: string;
    email: string;
    phone: string;
    address: string;
    retention_expires_at: string;
    is_erased: boolean;
    masked_email: string;
    masked_phone: string;
  };
  orders: Array<{
    order_id: string;
    user_id: string;
    product_name: string;
    amount: number;
    status: string;
    created_at: string;
  }>;
  layer2Profile: {
    location_history: string[];
    preferences: Record<string, unknown>;
    device_info: string | null;
    marketing_tags: string[];
  } | null;
  consents: ConsentState[];
  consentLedger: Array<{
    id: number;
    field: string;
    purpose: string;
    action: ConsentAction;
    timestamp: string;
    current_hash: string;
  }>;
  blockedAttempts: Array<{
    id: number;
    action_attempted: string;
    field: string;
    purpose: string;
    timestamp: string;
  }>;
  erasureCertificates: Array<{
    cert_id: string;
    user_id: string;
    sha_user_key: string;
    trigger_type: string;
    layers_cleared: string[];
    fields_erased: string[];
    retained_anonymized: Record<string, unknown>;
    hash_proof: string;
    limitation_note: string;
    created_at: string;
  }>;
  accessLogs: Array<{
    log_id: string;
    actor: string;
    endpoint: string;
    record_count: number;
    fields_accessed: string[];
    timestamp: string;
  }>;
  incidents: Array<{
    incident_id: string;
    detected_at: string;
    affected_count: number;
    affected_users: string[];
    incident_type: string;
    fields_exposed: string[];
    fields_not_exposed: string[];
    containment_action: string;
    user_alert_en: string;
    user_alert_kn: string;
    user_alert_hi: string;
    sha_user_key?: string;
    regulator_draft: Record<string, unknown>;
    status: string;
  }>;
  chainStatus: { valid: boolean; totalEntries: number; brokenAtId: number | null };
  stats: {
    totalUsers: number;
    totalBlockedAttempts: number;
    totalIncidents: number;
  };
}

interface DirectoryAccount {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  is_erased: boolean;
  status: string;
  latest_request: {
    request_id: string;
    type: 'CONSENT_WITHDRAWAL' | 'DATA_ERASURE';
    field: string | null;
    purpose: string | null;
    status: string;
    created_at: string;
  } | null;
}

interface PrivacyRequest {
  request_id: string;
  user_id: string;
  display_name: string;
  request_type: 'CONSENT_WITHDRAWAL' | 'DATA_ERASURE';
  field: string | null;
  purpose: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
}

const LIMITATION =
  'Copies held by third parties, prior database backups, downloaded exports, and already-sent messages cannot be recalled by this tool.';
const CONSENT_LABELS: Record<DashboardLanguage, Record<string, string>> = {
  en: {
    'email:order_updates': 'Order Updates',
    'email:marketing': 'Marketing & Promos',
    'phone:delivery': 'Delivery Coordination',
    'phone:marketing_calls': 'Marketing Calls',
    'location:recommendations': 'Location Recommendations',
  },
  kn: {
    'email:order_updates': 'ಆರ್ಡರ್ ನವೀಕರಣಗಳು',
    'email:marketing': 'ಮಾರ್ಕೆಟಿಂಗ್ ಮತ್ತು ಪ್ರಚಾರಗಳು',
    'phone:delivery': 'ಡೆಲಿವರಿ ಮಾಹಿತಿ',
    'phone:marketing_calls': 'ಮಾರ್ಕೆಟಿಂಗ್ ಕರೆಗಳು',
    'location:recommendations': 'ಸ್ಥಳ ಆಧಾರಿತ ಶಿಫಾರಸುಗಳು',
  },
  hi: {
    'email:order_updates': 'ऑर्डर अपडेट',
    'email:marketing': 'मार्केटिंग और प्रमोशन',
    'phone:delivery': 'डिलीवरी अपडेट कॉल और SMS',
    'phone:marketing_calls': 'मार्केटिंग कॉल',
    'location:recommendations': 'लोकेशन आधारित सुझाव',
  },
};

async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

function isDeveloperSession(
  value: unknown
): value is { role: 'developer'; username: 'lohith' } {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Record<string, unknown>;
  return session.role === 'developer' && session.username === 'lohith';
}

export default function DashboardPage() {
  const [state, setState] = useState<DashboardState | null>(null);
  const [accounts, setAccounts] = useState<DirectoryAccount[]>([]);
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<DashboardTab>('consent');
  const [query, setQuery] = useState('user_402');
  const [language, setLanguage] = useState<DashboardLanguage>('en');
  const [piiRevealed, setPiiRevealed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadState = useCallback(async (lookup: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/governance/state?query=${encodeURIComponent(lookup)}`,
        { cache: 'no-store' }
      );
      const nextState = await readJson<DashboardState>(response);
      setState(nextState);
      setQuery(lookup);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load governance state.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAccounts = useCallback(async (): Promise<void> => {
    const response = await fetch('/api/governance/accounts', {
      cache: 'no-store',
    });
    const data = await readJson<{
      accounts: DirectoryAccount[];
      requests: PrivacyRequest[];
    }>(response);
    setAccounts(data.accounts);
    setPrivacyRequests(data.requests);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const storedValue = localStorage.getItem('consentos-session');
        let storedSession: unknown;
        try {
          storedSession = storedValue ? JSON.parse(storedValue) : null;
        } catch {
          storedSession = null;
        }
        if (!isDeveloperSession(storedSession)) {
          localStorage.removeItem('consentos-session');
          window.location.replace('/login');
          return;
        }

        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (response.status === 401) {
          window.location.replace('/login');
          return;
        }
        const data = await readJson<{
          session: { role: string; username?: string };
        }>(response);
        if (
          data.session.role !== storedSession.role ||
          data.session.username !== storedSession.username
        ) {
          localStorage.removeItem('consentos-session');
          window.location.replace('/login');
          return;
        }
        if (!active) return;
        localStorage.setItem('consentos-session', JSON.stringify(data.session));
        setAuthorized(true);
        await Promise.all([loadState('user_402'), loadAccounts()]);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Unable to verify developer login.');
          window.location.replace('/login');
        }
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadAccounts, loadState]);

  useEffect(() => {
    if (!authorized) return;
    const intervalId = window.setInterval(() => {
      void loadAccounts().catch((cause) => {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to refresh requested accounts.'
        );
      });
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [authorized, loadAccounts]);

  async function mutate(key: string, url: string, body?: unknown) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      await readJson(response);
      await loadState(query);
      await loadAccounts();
      setNotice('Change saved to the live SQLite database.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request failed.');
    } finally {
      setBusy(null);
    }
  }

  async function handleInspectSubject(userId: string) {
    setTab('consent');
    await loadState(userId);
  }

  async function handleProcessErasure(userId: string) {
    setBusy(`erase-${userId}`);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/governance/erasure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, triggerType: 'ON_DEMAND' }),
      });
      await readJson(response);
      await Promise.all([loadState(userId), loadAccounts()]);
      setNotice(`Erasure request for ${userId} processed and certified.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to process erasure request.');
    } finally {
      setBusy(null);
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error(`Logout failed (${response.status}).`);
      localStorage.removeItem('consentos-session');
      window.location.replace('/login');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Logout failed.');
    }
  }

  const selectedUser = state?.user;
  const latestCertificate = state?.erasureCertificates.find(
    (certificate) => certificate.user_id === selectedUser?.user_id
  );
  const latestIncident = state?.hasBreachReport
    ? state.incidents.find((incident) =>
        incident.affected_users.includes(selectedUser?.user_id ?? '')
      )
    : undefined;

  function handleDownloadCertificate() {
    if (!latestCertificate) return;
    try {
      downloadErasureCertificatePdf(latestCertificate);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Certificate PDF could not be generated.'
      );
    }
  }

  function handleDownloadIncident() {
    if (!latestIncident) return;
    try {
      downloadIncidentPdf(latestIncident);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Incident PDF could not be generated.'
      );
    }
  }

  async function handleCopyKeyAndOpenLineage() {
    const key = latestIncident?.sha_user_key;
    if (!key) return;

    try {
      await navigator.clipboard.writeText(key);
      setTab('erasure');
      if (await loadState(key)) {
        setQuery(selectedUser?.user_id ?? 'user_402');
        setNotice('Breach lineage key copied. Lineage data is now loaded for this key.');
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to copy the breach lineage key.'
      );
    }
  }

  if (!authReady || !authorized) {
    return (
      <main className="login-shell">
        <p className="governance-loading">Verifying developer access…</p>
      </main>
    );
  }

  return (
    <main className="governance-shell">
      <header className="governance-header">
        <div>
          <p className="governance-eyebrow">CONSENTOS · GOVERNANCE</p>
          <h1>Privacy governance dashboard</h1>
          <p>Manage purpose-specific consent, verify records, and inspect live incidents.</p>
        </div>
        <div className="governance-languages" role="group" aria-label="Dashboard language">
          {([
            ['en', 'English'],
            ['kn', 'ಕನ್ನಡ'],
            ['hi', 'हिंदी'],
          ] as const).map(([code, label]) => (
            <button
              key={code}
              type="button"
              aria-pressed={language === code}
              className={language === code ? 'active' : ''}
              onClick={() => setLanguage(code)}
            >
              {label}
            </button>
          ))}
        </div>
        <nav className="governance-nav" aria-label="Main navigation">
          <Link href="/shop">Seed Shopping App</Link>
          <Link href="/dashboard" aria-current="page">Dashboard</Link>
          <button type="button" className="button-secondary" onClick={() => void handleLogout()}>
            Logout (lohith)
          </button>
        </nav>
      </header>

      <aside className="governance-guidance" role="note">
        <strong>GUIDANCE ONLY — Not a claim of legal compliance.</strong>
        <span> This demo does not certify legal compliance or recall copies held outside this system.</span>
      </aside>

      <section className="governance-toolbar">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void loadState(query.trim() || 'user_402');
          }}
        >
          <label htmlFor="subject-lookup">Subject ID or SHA key</label>
          <input
            id="subject-lookup"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="user_402 or sha_user_key"
          />
          <button type="submit" disabled={loading}>Lookup</button>
          <label htmlFor="account-quick-select">Customer directory</label>
          <select
            id="account-quick-select"
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) void handleInspectSubject(event.target.value);
              event.target.value = '';
            }}
          >
            <option value="">Choose a seeded account…</option>
            {accounts.map((account) => (
              <option key={account.user_id} value={account.user_id}>
                {account.name} · {account.user_id} · {account.status}
              </option>
            ))}
          </select>
        </form>
        <button
          className="button-secondary"
          type="button"
          onClick={() => setPiiRevealed((revealed) => !revealed)}
        >
          {piiRevealed ? 'Mask PII' : 'Reveal PII'}
        </button>
        <button
          className="button-secondary"
          type="button"
          disabled={busy !== null}
          onClick={() => void mutate('reset', '/api/governance/reset')}
        >
          {busy === 'reset' ? 'Resetting…' : 'Reset demo data'}
        </button>
      </section>

      {error && <p className="governance-message error" role="alert">{error}</p>}
      {notice && <p className="governance-message success" role="status">{notice}</p>}
      <section className="governance-directory">
        <div className="panel-heading">
          <div>
            <h2>Requested Accounts &amp; Customers</h2>
            <p>Live privacy requests and masked customer records from Layer 1 SQLite.</p>
          </div>
          <div className="governance-actions">
            <span className="pill pill-neutral">{accounts.length} seeded accounts</span>
            <button
              type="button"
              className="button-secondary"
              onClick={() => void loadAccounts().catch((cause) =>
                setError(cause instanceof Error ? cause.message : 'Unable to refresh accounts.')
              )}
            >
              Refresh Requests
            </button>
          </div>
        </div>
        <h3>Recent requests</h3>
        {privacyRequests.length === 0 ? (
          <p className="notice-copy">No customer privacy requests have been recorded.</p>
        ) : (
          <div className="request-list">
            {privacyRequests.slice(0, 8).map((request) => (
              <article className="request-row" key={request.request_id}>
                <div>
                  <strong>{request.display_name} · {request.user_id}</strong>
                  <span>
                    {request.request_type === 'DATA_ERASURE'
                      ? 'Data erasure request'
                      : `Consent withdrawn${request.field ? ` · ${request.field}:${request.purpose}` : ''}`}
                    {' · '}{new Date(request.created_at).toLocaleString()}
                  </span>
                  <small>{request.status}</small>
                </div>
                <div className="governance-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => void handleInspectSubject(request.user_id)}
                  >
                    Inspect Subject
                  </button>
                  {request.request_type === 'DATA_ERASURE' &&
                    request.status === 'REQUESTED' && (
                      <button
                        type="button"
                        className="button-danger"
                        disabled={busy !== null}
                        onClick={() => void handleProcessErasure(request.user_id)}
                      >
                        {busy === `erase-${request.user_id}` ? 'Processing…' : 'Process Erasure'}
                      </button>
                    )}
                </div>
              </article>
            ))}
          </div>
        )}
        <details className="directory-details">
          <summary>Customer directory · {accounts.length} accounts</summary>
          <div className="governance-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th><th>Email</th><th>Phone</th><th>Request status</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.user_id}>
                    <td>{account.name} <small>{account.user_id}</small></td>
                    <td>{account.email}</td>
                    <td>{account.phone}</td>
                    <td><span className="status-pill">{account.status}</span></td>
                    <td>
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => void handleInspectSubject(account.user_id)}
                      >
                        Inspect Subject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      {loading && !state ? (
        <p className="governance-loading">Loading live governance data…</p>
      ) : state && selectedUser ? (
        <>
          <section className="governance-summary">
            <article><span>Subject</span><strong>{piiRevealed || selectedUser.is_erased ? selectedUser.name : selectedUser.name.replace(/\b(\w{2})\w+/g, '$1***')}</strong><small>{selectedUser.user_id}</small></article>
            <article><span>Active users</span><strong>{state.stats.totalUsers}</strong><small>Seeded records</small></article>
            <article><span>Blocked attempts</span><strong>{state.stats.totalBlockedAttempts}</strong><small>Consent enforcement</small></article>
            <article><span>Incidents</span><strong>{state.stats.totalIncidents}</strong><small>Flagged exports</small></article>
          </section>

          <div className="governance-tabs" role="tablist" aria-label="Governance sections">
            {([
              ['consent', 'Consent & audit'],
              ['erasure', 'Erasure & lineage'],
              ['incidents', 'Incidents'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'consent' && (
            <section className="governance-panel">
              <div className="panel-heading">
                <div><h2>Purpose-specific consent</h2><p>Each purpose is independently recorded in the SHA-256 ledger.</p></div>
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy !== null}
                  onClick={() => void (async () => {
                    setBusy('verify');
                    try {
                      const result = await readJson<{ valid: boolean; totalEntries: number }>(
                        await fetch('/api/governance/verify-chain')
                      );
                      setNotice(result.valid
                        ? `Hash chain verified (${result.totalEntries} entries).`
                        : 'Hash-chain integrity check failed.');
                      setError(result.valid ? null : 'Hash-chain integrity check failed.');
                    } catch (cause) {
                      setError(cause instanceof Error ? cause.message : 'Chain verification failed.');
                    } finally {
                      setBusy(null);
                    }
                  })()}
                >
                  {busy === 'verify' ? 'Verifying…' : 'Verify hash chain'}
                </button>
              </div>
              <article className="dpdp-notice">
                <span className="pill pill-amber">{DPDP_GUIDANCE_LABEL}</span>
                <h3>{DPDP_NOTICE_1.title}</h3>
                <p>{DPDP_NOTICE_1.purpose}</p>
                <p>{DPDP_NOTICE_1.sharing}</p>
                <p>{DPDP_NOTICE_1.rights}</p>
              </article>
              <div className="governance-consent-list">
                {state.consents.map((consent) => {
                  const key = `${consent.field}:${consent.purpose}`;
                  const nextAction = consent.action === 'GRANTED' ? 'WITHDRAWN' : 'GRANTED';
                  return (
                    <article key={key} className="governance-consent">
                      <div>
                        <strong>{CONSENT_LABELS[language][key] ?? key}</strong>
                        <small>{key} · {consent.action}</small>
                      </div>
                      <button
                        type="button"
                        disabled={busy !== null || selectedUser.is_erased}
                        className={consent.action === 'GRANTED' ? 'button-danger' : 'button-primary'}
                        onClick={() => void mutate(
                          key,
                          '/api/governance/consent',
                          {
                            userId: selectedUser.user_id,
                            field: consent.field,
                            purpose: consent.purpose,
                            action: nextAction,
                          }
                        )}
                      >
                        {busy === key ? 'Saving…' : nextAction === 'WITHDRAWN' ? 'Withdraw' : 'Grant'}
                      </button>
                    </article>
                  );
                })}
              </div>
              <p className="governance-row">
                <strong>SHA user key:</strong>{' '}
                <span className="rule-based-badge">
                  Hidden (Revealed only in Breach Report)
                </span>
              </p>
              <h3>Recent blocked attempts</h3>
              {state.blockedAttempts.slice(0, 8).map((attempt) => (
                <p className="governance-row" key={attempt.id}>
                  <strong>403 BLOCKED</strong> {attempt.action_attempted} · {attempt.field}:{attempt.purpose}
                </p>
              ))}
              <h3>Consent ledger <span className="muted">({state.consentLedger.length})</span></h3>
              <div className="governance-table-wrap">
                <table>
                  <thead><tr><th>ID</th><th>Purpose</th><th>Action</th><th>Timestamp</th><th>Hash</th></tr></thead>
                  <tbody>
                    {state.consentLedger.slice(0, 12).map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.id}</td><td>{entry.field}:{entry.purpose}</td><td>{entry.action}</td>
                        <td>{new Date(entry.timestamp).toLocaleString()}</td>
                        <td className="hash-cell">{entry.current_hash}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'erasure' && (
            <section className="governance-panel">
              <div className="panel-heading">
                <div><h2>Two-layer data lineage</h2><p>Layer 1 orders: {state.orders.length} · Layer 2 profile: {state.layer2Profile ? 'present' : 'wiped'}</p></div>
                <div className="governance-actions">
                  <button
                    type="button"
                    className="button-danger"
                    disabled={busy !== null || selectedUser.is_erased}
                    onClick={() => void mutate('erase', '/api/governance/erasure', {
                      userId: selectedUser.user_id,
                      triggerType: 'ON_DEMAND',
                    })}
                  >
                    {busy === 'erase' ? 'Erasing…' : 'Erase personal data'}
                  </button>
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={busy !== null || selectedUser.is_erased}
                    onClick={() => void mutate('retention', '/api/governance/retention', {
                      userId: selectedUser.user_id,
                      simulateDays: 30,
                    })}
                  >
                    Simulate retention expiry
                  </button>
                </div>
              </div>
              <article className="dpdp-notice">
                <span className="pill pill-amber">{DPDP_GUIDANCE_LABEL}</span>
                <h3>{DPDP_NOTICE_2.title}</h3>
                <p>{DPDP_NOTICE_2.warning}</p>
                <p>
                  {DPDP_NOTICE_2.proof.replace('user_402', selectedUser.user_id)}
                  {latestCertificate ? ` Certificate ID: ${latestCertificate.cert_id}.` : ''}
                </p>
                <p>{DPDP_NOTICE_2.limitation}</p>
              </article>
              <div className="governance-lineage">
                <article><h3>Layer 1 · Relational SQL</h3><p>PII status: {selectedUser.is_erased ? 'ERASED' : 'ACTIVE'}</p><p>Orders retain anonymized IDs and order totals.</p><p><strong>SHA user key:</strong> <span className="rule-based-badge">Hidden (Revealed only in Breach Report)</span></p></article>
                <article><h3>Layer 2 · Profile store</h3><p>Status: {state.layer2Profile ? 'ACTIVE' : 'WIPED'}</p><p>{state.layer2Profile ? 'Profile attributes present.' : 'Profile data deleted / null.'}</p></article>
              </div>
              {state.orders.map((order) => (
                <p className="governance-row" key={order.order_id}>
                  {order.order_id} · {order.product_name} · ₹{order.amount.toLocaleString('en-IN')} · {order.user_id}
                </p>
              ))}
              <article className="governance-certificate">
                <div className="panel-heading">
                  <h3>Erasure certificate · GUIDANCE ONLY</h3>
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={!latestCertificate}
                    onClick={handleDownloadCertificate}
                  >
                    Download Certificate PDF
                  </button>
                </div>
                <p><strong>GUIDANCE ONLY — Not a claim of legal compliance.</strong></p>
                {latestCertificate ? (
                  <>
                    <p>{latestCertificate.cert_id} · {latestCertificate.trigger_type} · {new Date(latestCertificate.created_at).toLocaleString()}</p>
                    <p>Layers cleared: {latestCertificate.layers_cleared.join('; ')}</p>
                    <p>Proof: <code>{latestCertificate.hash_proof}</code></p>
                    <p>{latestCertificate.limitation_note}</p>
                  </>
                ) : <p>No erasure certificate has been issued for this subject.</p>}
                <p>{LIMITATION}</p>
              </article>
            </section>
          )}

          {tab === 'incidents' && (
            <section className="governance-panel">
              <div className="panel-heading">
                <div><h2>Incident detection &amp; scoping</h2><p>Simulate a 120-record export to exercise bulk-export detection.</p></div>
                <div className="governance-actions">
                  <button
                    type="button"
                    className="button-secondary"
                    disabled={!latestIncident}
                    onClick={handleDownloadIncident}
                  >
                    Download Incident PDF
                  </button>
                  <button
                    type="button"
                    className="button-danger"
                    disabled={busy !== null}
                    onClick={() => void mutate('export', '/api/app/export-users', {
                      actor: 'THIRD_PARTY_MARKETING_PARTNER',
                      fields: ['name', 'email', 'phone'],
                      limit: 120,
                    })}
                  >
                    {busy === 'export' ? 'Exporting…' : 'Simulate bulk export (120)'}
                  </button>
                </div>
              </div>
              {latestIncident ? (
                <>
                  <p className="incident-stamp">DRAFT - Guidance only · {latestIncident.incident_id} · {latestIncident.affected_count} affected records</p>
                  <div className="governance-alert">
                  <div className="panel-heading">
                    <h3>User breach alert · GUIDANCE ONLY</h3>
                    <span className="rule-based-badge">Rule-Based Engine + Verified Template (No AI)</span>
                  </div>
                  <p
                    className="preserve-lines"
                    lang={language}
                  >
                    {language === 'kn'
                      ? latestIncident.user_alert_kn
                      : language === 'hi'
                        ? latestIncident.user_alert_hi
                        : latestIncident.user_alert_en}
                  </p>
                  <article className="dpdp-notice dpdp-breach-notice">
                        <span className="pill pill-amber">{DPDP_GUIDANCE_LABEL}</span>
                        <p className="preserve-lines">
                          {buildDpdpNotice3(latestIncident.sha_user_key)}
                        </p>
                  </article>
                  {latestIncident.sha_user_key && (
                    <div className="incident-lineage-key">
                      <strong>Your Breach Verification &amp; Lineage Key</strong>
                      <code>{latestIncident.sha_user_key}</code>
                      <p>Use this key in ConsentOS Lineage Search to inspect or erase your records.</p>
                      <button
                        type="button"
                        className="button-primary"
                        onClick={() => void handleCopyKeyAndOpenLineage()}
                      >
                        Copy Key &amp; Open Lineage Erasure
                      </button>
                    </div>
                  )}
                  </div>
                  <article className="governance-certificate">
                    <h3>Regulator incident report draft</h3>
                    <p><strong>DRAFT - Guidance only — Not a claim of legal compliance.</strong></p>
                    <pre>{JSON.stringify(latestIncident.regulator_draft, null, 2)}</pre>
                  </article>
                  <p>Exposed: {latestIncident.fields_exposed.join(', ')}</p>
                  <p>Safe: {latestIncident.fields_not_exposed.join(', ')}</p>
                  <h3>Access logs ({state.accessLogs.length})</h3>
                  {state.accessLogs.slice(0, 8).map((log) => (
                    <p className="governance-row" key={log.log_id}>{log.actor} · {log.record_count} records · {log.endpoint}</p>
                  ))}
                </>
              ) : <p>No incidents recorded yet.</p>}
            </section>
          )}
        </>
      ) : null}

      <footer className="governance-footer">
        <strong>GUIDANCE ONLY — Not a claim of legal compliance.</strong>
        <p>{LIMITATION}</p>
        <Link href="/shop">Return to the Seed Shopping App</Link>
      </footer>
    </main>
  );
}
