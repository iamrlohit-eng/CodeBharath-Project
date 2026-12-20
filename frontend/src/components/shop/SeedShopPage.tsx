import React, { useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Package,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { GovernanceStateResponse } from '../../types/governance';
import { formatInr, formatShortTimestamp } from '../../lib/privacy';

interface SeedShopPageProps {
  state: GovernanceStateResponse | null;
  onStateUpdate: (next: GovernanceStateResponse) => void;
  onNavigateDashboard: () => void;
  onRefreshState: () => Promise<void>;
}

interface ActionResult {
  allowed: boolean;
  status: number;
  label: string;
  message: string;
  at: string;
}

const SILK_DRESS_IMG = '/src/assets/images/silk_dress_product_1797719320834.jpg';

export const SeedShopPage: React.FC<SeedShopPageProps> = ({
  state,
  onStateUpdate,
  onNavigateDashboard,
  onRefreshState,
}) => {
  const userId = state?.user?.user_id ?? 'user_402';
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [results, setResults] = useState<ActionResult[]>([]);
  const [imgFailed, setImgFailed] = useState(false);

  const runShopAction = async (
    key: string,
    label: string,
    endpoint: string,
    body: Record<string, unknown>,
  ) => {
    setBusyAction(key);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.state) {
        onStateUpdate(data.state);
      } else {
        await onRefreshState();
      }
      setResults((prev) => [
        {
          allowed: res.ok && data.allowed !== false,
          status: res.status,
          label,
          message:
            data.message ??
            (data.exportedCount
              ? `Exported ${data.exportedCount} customer contact rows. Incident ${data.incident?.incident_id ?? 'flagged'} created in ConsentOS.`
              : data.error ?? 'Request completed.'),
          at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      setResults((prev) => [
        {
          allowed: false,
          status: 500,
          label,
          message: err instanceof Error ? err.message : 'Network error',
          at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } finally {
      setBusyAction(null);
    }
  };

  const silkOrder = state?.orders?.[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              SilkThread Store
            </span>
            <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
            <span className="text-xs text-slate-500 hidden sm:inline truncate">
              Seed Shopping App wired to ConsentOS
            </span>
          </div>

          <button
            type="button"
            onClick={onNavigateDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to ConsentOS Dashboard</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Product & Order Showcase */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
            {!imgFailed ? (
              <img
                src={SILK_DRESS_IMG}
                alt="Handwoven Emerald Silk Dress"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 flex flex-col items-center justify-center p-6 text-white text-center">
                <Package className="h-10 w-10 text-amber-300 mb-2" aria-hidden="true" />
                <p className="font-semibold">Handwoven Silk Dress</p>
              </div>
            )}
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Customer Subject: <span className="font-mono font-semibold text-slate-800">{userId}</span></p>
                <h1 className="text-lg font-bold text-slate-900 mt-1">
                  {silkOrder?.product_name ?? 'Handwoven Silk Dress (Emerald)'}
                </h1>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-900 whitespace-nowrap">
                {formatInr(silkOrder?.amount ?? 2499)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono">
              <span>Order: {silkOrder?.order_id ?? 'ORD-90421'}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>Owner FK: {silkOrder?.user_id ?? userId}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-emerald-700 font-semibold">{silkOrder?.status ?? 'DELIVERED'}</span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Every outbound email, recommendation, and bulk export button below checks live ConsentOS permissions in SQLite before executing.
              </span>
            </div>
          </div>
        </div>

        {/* Live Action Simulator Panel */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Trigger App Actions Against ConsentOS
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Withdraw consent in the Governance Dashboard, then test these buttons to see live <span className="font-mono">403 BLOCKED</span> enforcement and audit logging.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runShopAction(
                    'promo',
                    'Send Promo Email',
                    '/api/app/send-promo',
                    { userId, campaign: 'Festive Silk Sale — 25% Off' },
                  )
                }
                className="flex items-start gap-3 p-4 text-left bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busyAction === 'promo' ? (
                  <Loader2 className="h-5 w-5 text-slate-700 animate-spin shrink-0 mt-0.5" />
                ) : (
                  <Mail className="h-5 w-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">Send Promo Email</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Checks <span className="font-mono">email : marketing_promos</span>
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runShopAction(
                    'order',
                    'Send Order Update',
                    '/api/app/send-order-update',
                    { userId },
                  )
                }
                className="flex items-start gap-3 p-4 text-left bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busyAction === 'order' ? (
                  <Loader2 className="h-5 w-5 text-slate-700 animate-spin shrink-0 mt-0.5" />
                ) : (
                  <Package className="h-5 w-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">Send Order Update</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Checks <span className="font-mono">email : order_updates</span>
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runShopAction(
                    'reco',
                    'Location Recommendations',
                    '/api/app/recommend',
                    { userId },
                  )
                }
                className="flex items-start gap-3 p-4 text-left bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busyAction === 'reco' ? (
                  <Loader2 className="h-5 w-5 text-slate-700 animate-spin shrink-0 mt-0.5" />
                ) : (
                  <MapPin className="h-5 w-5 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">Fetch Recommendations</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Checks <span className="font-mono">location : product_recommendations</span>
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runShopAction(
                    'export',
                    'Bulk Export (120 Users)',
                    '/api/app/export-users',
                    { actor: 'shop-admin-export', query: userId },
                  )
                }
                className="flex items-start gap-3 p-4 text-left bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busyAction === 'export' ? (
                  <Loader2 className="h-5 w-5 text-rose-700 animate-spin shrink-0 mt-0.5" />
                ) : (
                  <Zap className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <p className="text-sm font-semibold text-rose-900">Simulate Bulk Export (120)</p>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Triggers live breach rule (&gt;50 in 60s)
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Live Response Feed */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Live API Enforcement Responses</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {results.length} calls
              </span>
            </div>

            {results.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                No actions triggered in this session yet. Click any button above to test ConsentOS enforcement.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto clean-scroll">
                {results.map((r, i) => (
                  <li
                    key={`${r.at}-${i}`}
                    className={`px-5 py-3.5 flex items-start gap-3 ${
                      r.allowed ? 'bg-emerald-50/40' : 'bg-rose-50/50'
                    }`}
                  >
                    {r.allowed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Ban className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            r.allowed ? 'text-emerald-900' : 'text-rose-900'
                          }`}
                        >
                          HTTP {r.status} · {r.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatShortTimestamp(r.at)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 mt-1 break-words">{r.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
