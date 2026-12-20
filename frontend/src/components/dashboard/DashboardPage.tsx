import React, { useState, useCallback } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ConsentRecord,
  DashboardTab,
  GovernanceStateResponse,
  Language,
  MaskMode,
} from '../../types/governance';
import { COPY } from '../../lib/privacy';
import { DashboardHeader } from './DashboardHeader';
import { KpiCards } from './KpiCards';
import { ConsentTab } from './ConsentTab';
import { ErasureTab } from './ErasureTab';
import { IncidentsTab } from './IncidentsTab';

interface DashboardPageProps {
  state: GovernanceStateResponse | null;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onFetchState: (query: string) => Promise<void>;
  onStateUpdate: (next: GovernanceStateResponse) => void;
  onNavigateShop: () => void;
}

interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'warning';
  text: string;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  state,
  loading,
  error,
  searchQuery,
  onFetchState,
  onStateUpdate,
  onNavigateShop,
}) => {
  const [language, setLanguage] = useState<Language>('en');
  const [maskMode, setMaskMode] = useState<MaskMode>('masked');
  const [activeTab, setActiveTab] = useState<DashboardTab>('consent');

  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [tamperingChain, setTamperingChain] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [simulatingRetention, setSimulatingRetention] = useState(false);
  const [simulatingExport, setSimulatingExport] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const t = COPY[language];

  const showToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = Date.now();
    setToast({ id, tone, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4200);
  }, []);

  const handleSearch = async (query: string) => {
    setSearching(true);
    try {
      await onFetchState(query);
    } finally {
      setSearching(false);
    }
  };

  const handleResetSeed = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/governance/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'user_402' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Reset failed');
      onStateUpdate(data.state);
      showToast('success', 'Seed SQLite databases reset to initial state (120 users, intact SHA-256 chain).');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to reset seed data');
    } finally {
      setResetting(false);
    }
  };

  const handleToggleConsent = async (record: ConsentRecord) => {
    const key = `${record.field}:${record.purpose_key}`;
    const nextStatus = record.status === 'GRANTED' ? 'WITHDRAWN' : 'GRANTED';
    setTogglingKey(key);
    try {
      const res = await fetch('/api/governance/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: record.user_id,
          field: record.field,
          purposeKey: record.purpose_key,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Consent update failed');
      onStateUpdate(data.state);
      showToast(
        nextStatus === 'GRANTED' ? 'success' : 'warning',
        `${record.field} : ${record.purpose_label_en} set to ${nextStatus} and hash-chained.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update consent');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await fetch('/api/governance/verify-chain');
      const verification = await res.json();
      if (!res.ok) throw new Error(verification.error ?? 'Verification failed');
      if (state) {
        onStateUpdate({ ...state, chainVerification: verification });
      }
      if (verification.valid) {
        showToast('success', `Chain verified: all ${verification.totalEntries} SHA-256 links intact.`);
      } else {
        showToast('error', `Tamper detected at Entry #${verification.brokenAtId}.`);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Chain verification failed');
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleTamperTest = async () => {
    setTamperingChain(true);
    try {
      const res = await fetch('/api/governance/tamper-chain', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Tamper simulation failed');
      onStateUpdate(data.state);
      showToast('error', `Tampered Entry #${data.tamperedEntryId} directly in SQLite — broken link detected.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Tamper simulation failed');
    } finally {
      setTamperingChain(false);
    }
  };

  const handleEraseNow = async () => {
    const userId = state?.user?.user_id ?? 'user_402';
    setErasing(true);
    try {
      const res = await fetch('/api/governance/erasure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, triggerType: 'ON_DEMAND' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erasure failed');
      onStateUpdate(data.state);
      showToast('success', `Both layers erased for ${userId}. Certificate ${data.certificate.certificate_id} issued.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to erase personal data');
    } finally {
      setErasing(false);
    }
  };

  const handleSimulateRetention = async () => {
    const userId = state?.user?.user_id ?? 'user_402';
    setSimulatingRetention(true);
    try {
      const res = await fetch('/api/governance/retention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Retention expiry simulation failed');
      onStateUpdate(data.state);
      showToast('warning', `7-day notice logged and automatic +30d retention erasure completed for ${userId}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Retention simulation failed');
    } finally {
      setSimulatingRetention(false);
    }
  };

  const handleSimulateBulkExport = async () => {
    const userId = state?.user?.user_id ?? 'user_402';
    setSimulatingExport(true);
    try {
      const res = await fetch('/api/app/export-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor: 'dashboard-breach-test', query: userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Bulk export simulation failed');
      onStateUpdate(data.state);
      setActiveTab('incidents');
      showToast(
        'error',
        `Bulk export (${data.exportedCount} users) flagged! Incident ${data.incident?.incident_id ?? ''} generated.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Bulk export failed');
    } finally {
      setSimulatingExport(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <DashboardHeader
        language={language}
        onLanguageChange={setLanguage}
        maskMode={maskMode}
        onMaskModeChange={setMaskMode}
        searchQuery={searchQuery}
        onSearchSubmit={handleSearch}
        onResetSeed={handleResetSeed}
        resetting={resetting}
        searching={searching}
        onNavigateShop={onNavigateShop}
        directory={state?.directory ?? []}
        activeUserId={state?.user?.user_id}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {loading && !state ? (
          <div className="space-y-6" aria-busy="true" aria-label="Loading governance state">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
            <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
          </div>
        ) : error && !state ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-6 flex items-center gap-3 text-rose-900 text-sm">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : state ? (
          <>
            {!state.found && state.error && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
                <span>{state.error}</span>
                <button
                  type="button"
                  onClick={() => handleSearch('user_402')}
                  className="font-semibold underline whitespace-nowrap cursor-pointer"
                >
                  Load user_402
                </button>
              </div>
            )}

            {/* Top 4 Live KPI Summary Cards */}
            <KpiCards
              state={state}
              language={language}
              onJumpToTab={(tab) => setActiveTab(tab)}
            />

            {/* Three-Tab Workspace Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-3">
              <nav
                role="tablist"
                aria-label="ConsentOS Governance Modules"
                className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'consent'}
                  onClick={() => setActiveTab('consent')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'consent'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.tabConsent}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'erasure'}
                  onClick={() => setActiveTab('erasure')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'erasure'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.tabErasure}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'incidents'}
                  onClick={() => setActiveTab('incidents')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === 'incidents'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.tabIncidents}</span>
                  {state.kpis.incidentsCount > 0 && (
                    <span
                      className={`ml-0.5 text-[11px] font-mono font-bold tabular-nums ${
                        activeTab === 'incidents' ? 'text-rose-300' : 'text-rose-700'
                      }`}
                    >
                      ({state.kpis.incidentsCount})
                    </span>
                  )}
                </button>
              </nav>

              {state.user && (
                <div className="text-xs text-slate-600 font-mono flex items-center gap-2">
                  <span>Active Subject:</span>
                  <span className="font-semibold text-slate-900">{state.user.user_id}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>{state.totalUsersCount} total users in DB</span>
                </div>
              )}
            </div>

            {/* Active Tab Panel */}
            <div role="tabpanel">
              {activeTab === 'consent' && (
                <ConsentTab
                  state={state}
                  language={language}
                  maskMode={maskMode}
                  onToggleConsent={handleToggleConsent}
                  onVerifyChain={handleVerifyChain}
                  onTamperTest={handleTamperTest}
                  togglingKey={togglingKey}
                  verifyingChain={verifyingChain}
                  tamperingChain={tamperingChain}
                />
              )}

              {activeTab === 'erasure' && (
                <ErasureTab
                  state={state}
                  language={language}
                  maskMode={maskMode}
                  onEraseNow={handleEraseNow}
                  onSimulateRetention={handleSimulateRetention}
                  erasing={erasing}
                  simulatingRetention={simulatingRetention}
                />
              )}

              {activeTab === 'incidents' && (
                <IncidentsTab
                  state={state}
                  language={language}
                  onLanguageChange={setLanguage}
                  onSimulateBulkExport={handleSimulateBulkExport}
                  simulatingExport={simulatingExport}
                />
              )}
            </div>
          </>
        ) : null}
      </main>

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-lg border shadow-lg flex items-start gap-2.5 text-xs font-medium ${
            toast.tone === 'success'
              ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
              : toast.tone === 'warning'
                ? 'bg-amber-950 text-amber-50 border-amber-800'
                : 'bg-rose-950 text-rose-50 border-rose-800'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle
              className={`h-4 w-4 shrink-0 mt-0.5 ${
                toast.tone === 'warning' ? 'text-amber-400' : 'text-rose-400'
              }`}
              aria-hidden="true"
            />
          )}
          <span className="leading-relaxed">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-white/70 hover:text-white ml-1 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
