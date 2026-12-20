'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ActionResultViewer from '@/components/ActionResultViewer';

interface GovernanceStateResponse {
  user: {
    masked: {
      user_id: string;
      sha_user_key: string;
      name: string;
      email: string;
      phone: string;
      address: string;
      retention_expires_at: string;
      is_erased: boolean;
    };
  };
  lineage: {
    layer1: {
      status: string;
      isErased: boolean;
      ordersCount: number;
      orders: Array<{
        order_id: string;
        user_id: string;
        product_name: string;
        amount: number;
        status: string;
        created_at: string;
      }>;
    };
    layer2: {
      status: string;
      documentExists: boolean;
      profile: {
        location_history: string[];
        preferences: Record<string, unknown>;
        device_info: string | null;
        marketing_tags: string[];
      } | null;
    };
  };
  consents: Array<{
    field: string;
    purpose: string;
    action: 'GRANTED' | 'WITHDRAWN';
    timestamp: string;
  }>;
  stats: {
    totalUsers: number;
    totalBlockedAttempts: number;
    totalIncidents: number;
  };
}

interface ActionResult {
  httpStatus: number;
  endpoint: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

type ActionKey =
  | 'order-update'
  | 'send-promo'
  | 'delivery-call'
  | 'recommendations'
  | 'export-users';

interface ActionConfig {
  key: ActionKey;
  buttonLabel: string;
  consentTag: string;
  endpoint: string;
  description: string;
  body: Record<string, unknown>;
  isDanger?: boolean;
}

function isApiPayload(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const APP_ACTIONS: ActionConfig[] = [
  {
    key: 'order-update',
    buttonLabel: 'Send Order Update Email',
    consentTag: 'email:order_updates',
    endpoint: '/api/app/order-update',
    description:
      'Sends transactional order status email for Sunita’s Silk Dress order via ConsentOS gate.',
    body: { userId: 'user_402' },
  },
  {
    key: 'send-promo',
    buttonLabel: 'Send Promo Marketing Email',
    consentTag: 'email:marketing',
    endpoint: '/api/app/send-promo',
    description:
      'Dispatches promotional festive campaign email if marketing consent is active.',
    body: { userId: 'user_402' },
  },
  {
    key: 'delivery-call',
    buttonLabel: 'Send Delivery Update Call/SMS',
    consentTag: 'phone:delivery',
    endpoint: '/api/app/delivery-call',
    description:
      'Triggers courier SMS & delivery phone notification checked against phone:delivery consent.',
    body: { userId: 'user_402' },
  },
  {
    key: 'recommendations',
    buttonLabel: 'Load Location Recommendations',
    consentTag: 'location:recommendations',
    endpoint: '/api/app/recommendations',
    description:
      'Reads Layer 2 behavioral profile & city history to suggest personalized ethnic wear.',
    body: { userId: 'user_402' },
  },
  {
    key: 'export-users',
    buttonLabel: 'Simulate Third-Party Bulk Export (120 Users)',
    consentTag: 'breachEngine (>50 users/min + non-admin actor)',
    endpoint: '/api/app/export-users',
    description:
      'Exports 120 customer PII records via a third-party partner actor, triggering ConsentOS breach detection and DRAFT - Guidance only alerts.',
    body: {
      actor: 'THIRD_PARTY_MARKETING_PARTNER',
      fields: ['name', 'email', 'phone'],
      limit: 120,
    },
    isDanger: true,
  },
];

export default function ShopPage() {
  const [state, setState] = useState<GovernanceStateResponse | null>(null);
  const [loadingState, setLoadingState] = useState<boolean>(true);
  const [resetting, setResetting] = useState<boolean>(false);
  const [runningKey, setRunningKey] = useState<ActionKey | null>(null);
  const [results, setResults] = useState<Partial<Record<ActionKey, ActionResult>>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadShopState = useCallback(async () => {
    setLoadingState(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/governance/state?query=user_402', {
        cache: 'no-store',
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Failed to load user state (${res.status})`);
      }
      const data = (await res.json()) as GovernanceStateResponse;
      setState(data);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to load VastraShop state'
      );
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void loadShopState();
  }, [loadShopState]);

  async function handleResetSeed() {
    setResetting(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/governance/reset', { method: 'POST' });
      if (!res.ok) {
        throw new Error(`Reset failed with HTTP ${res.status}`);
      }
      setResults({});
      await loadShopState();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Failed to reset seed database'
      );
    } finally {
      setResetting(false);
    }
  }

  async function handleRunAction(action: ActionConfig) {
    setRunningKey(action.key);
    setErrorBanner(null);
    try {
      const res = await fetch(action.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action.body),
      });
      const payload = (await res.json()) as unknown;

      setResults((prev) => ({
        ...prev,
        [action.key]: {
          httpStatus: res.status,
          endpoint: action.endpoint,
          timestamp: new Date().toLocaleTimeString(),
          payload: isApiPayload(payload) ? payload : { value: payload },
        },
      }));

      await loadShopState();
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : `Request to ${action.endpoint} failed`
      );
    } finally {
      setRunningKey(null);
    }
  }

  const user = state?.user.masked;
  const orders = state?.lineage.layer1.orders ?? [];
  const primaryOrder =
    orders.find((o) => o.product_name.toLowerCase().includes('silk dress')) ??
    orders[0] ??
    null;

  return (
    <div className="vastra-container">
      <header className="vastra-header">
        <div className="vastra-brand">
          <div className="vastra-logo">V</div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                VastraShop
              </h1>
              <span className="pill pill-amber">Seed Host App</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Indian Ethnic &amp; Contemporary Apparel · Protected by ConsentOS Middleware
            </p>
          </div>
        </div>

        <div className="vastra-actions">
          {user && (
            <span
              className={`pill ${user.is_erased ? 'pill-red' : 'pill-green'}`}
              title={`SHA Key: ${user.sha_user_key}`}
            >
              {user.is_erased
                ? `Logged in: ${user.user_id} [ERASED]`
                : `Logged in: ${user.name} (${user.user_id})`}
            </span>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleResetSeed()}
            disabled={resetting}
          >
            {resetting ? 'Resetting...' : 'Reset Seed Data'}
          </button>
          <Link href="/dashboard" className="btn btn-primary">
            Open ConsentOS Dashboard →
          </Link>
        </div>
      </header>

      {errorBanner && (
        <div
          className="card"
          style={{
            marginBottom: '1rem',
            background: 'var(--red-bg)',
            borderColor: 'var(--red-border)',
            color: 'var(--red-text)',
          }}
        >
          <strong>Error:</strong> {errorBanner}
        </div>
      )}

      <div className="vastra-grid">
        {/* Left Column: Customer Profile & Recent Order */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card">
            <h2 className="card-title">
              <span>Recent Order</span>
              {primaryOrder && (
                <span className="pill pill-neutral">{primaryOrder.order_id}</span>
              )}
            </h2>

            {loadingState && !state ? (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Loading live SQLite order data...
              </p>
            ) : primaryOrder ? (
              <div className="order-highlight">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: '0.5rem',
                  }}
                >
                  <strong style={{ fontSize: '1.08rem' }}>
                    {primaryOrder.product_name}
                  </strong>
                  <span style={{ fontWeight: 800, color: 'var(--brand)', fontSize: '1.1rem' }}>
                    ₹{primaryOrder.amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div
                  style={{
                    marginTop: '0.55rem',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.45rem',
                    alignItems: 'center',
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span className="pill pill-green" style={{ textTransform: 'uppercase' }}>
                    {primaryOrder.status}
                  </span>
                  <span>Owner ID: {primaryOrder.user_id}</span>
                </div>
                <p style={{ margin: '0.6rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Total orders in Layer 1 SQL: <strong>{orders.length}</strong>
                </p>
              </div>
            ) : (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                No orders found.
              </p>
            )}

            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              <div style={{ marginBottom: '0.35rem' }}>
                <strong style={{ color: 'var(--text)' }}>Account Snapshot (Masked):</strong>
              </div>
              {user ? (
                <ul style={{ margin: 0, paddingLeft: '1.1rem', lineHeight: 1.65 }}>
                  <li>
                    Name: <code>{user.name}</code>
                  </li>
                  <li>
                    Email: <code>{user.email}</code>
                  </li>
                  <li>
                    Phone: <code>{user.phone}</code>
                  </li>
                  <li>
                    SHA Key: <code>{user.sha_user_key}</code>
                  </li>
                  <li>
                    Layer 2 Profile:{' '}
                    <code>{state?.lineage.layer2.status ?? 'UNKNOWN'}</code>
                  </li>
                </ul>
              ) : null}
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">
              <span>Persisted Consent &amp; Telemetry</span>
              <span className="pill pill-neutral">
                {state?.stats.totalUsers ?? 0} Users
              </span>
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {(state?.consents ?? []).map((item) => (
                <div
                  key={`${item.field}:${item.purpose}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.82rem',
                    padding: '0.4rem 0.6rem',
                    borderRadius: '8px',
                    background: 'var(--surface-muted)',
                  }}
                >
                  <code>
                    {item.field}:{item.purpose}
                  </code>
                  <span
                    className={`pill ${
                      item.action === 'GRANTED' ? 'pill-green' : 'pill-red'
                    }`}
                  >
                    {item.action}
                  </span>
                </div>
              ))}
            </div>

            <div
              style={{
                marginTop: '0.9rem',
                paddingTop: '0.75rem',
                borderTop: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>Blocked Attempts: {state?.stats.totalBlockedAttempts ?? 0}</span>
              <span>Breach Incidents: {state?.stats.totalIncidents ?? 0}</span>
            </div>
          </section>
        </aside>

        {/* Right Column: 5 Live Middleware-Protected Endpoint Triggers */}
        <main>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <h2 className="card-title" style={{ marginBottom: '0.35rem' }}>
              <span>Live Middleware-Protected App Actions</span>
              <span className="pill pill-neutral">/api/app/*</span>
            </h2>
            <p style={{ margin: 0, fontSize: '0.87rem', color: 'var(--text-muted)' }}>
              Every button below routes through ConsentOS middleware against live SQLite
              databases (<code>data/layer1_sql.db</code> &amp;{' '}
              <code>data/layer2_profile_store.db</code>). Withdraw a consent or erase{' '}
              <code>user_402</code> via governance APIs and refresh this page—blocks and
              erasure persist across reloads.
            </p>
          </div>

          <div className="action-list">
            {APP_ACTIONS.map((action, index) => {
              const result = results[action.key];
              const isRunning = runningKey === action.key;

              return (
                <section key={action.key} className="action-card">
                  <div className="action-card-top">
                    <div style={{ flex: '1 1 280px' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.5rem',
                          marginBottom: '0.25rem',
                        }}
                      >
                        <strong style={{ fontSize: '0.98rem' }}>
                          {index + 1}. {action.buttonLabel}
                        </strong>
                        <span className="pill pill-neutral">{action.consentTag}</span>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.83rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {action.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      className={`btn ${
                        action.isDanger ? 'btn-danger-outline' : 'btn-primary'
                      }`}
                      onClick={() => void handleRunAction(action)}
                      disabled={isRunning}
                    >
                      {isRunning ? 'Executing...' : action.buttonLabel}
                    </button>
                  </div>

                  {result && (
                    <div>
                      <div
                        style={{
                          marginTop: '0.65rem',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span>
                          Endpoint: <code>POST {result.endpoint}</code>
                        </span>
                        <span>Executed at {result.timestamp}</span>
                      </div>
                      <ActionResultViewer
                        actionSlug={action.key}
                        actionTitle={action.buttonLabel}
                        httpStatus={result.httpStatus}
                        data={result.payload}
                      />
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </main>
      </div>
    </div>
  );
}
