import React, { useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import type {
  ConsentRecord,
  GovernanceStateResponse,
  Language,
  MaskMode,
} from '../../types/governance';
import {
  COPY,
  formatShortTimestamp,
  maskEmail,
  maskPhone,
  truncateHash,
} from '../../lib/privacy';

interface ConsentTabProps {
  state: GovernanceStateResponse;
  language: Language;
  maskMode: MaskMode;
  onToggleConsent: (record: ConsentRecord) => Promise<void>;
  onVerifyChain: () => Promise<void>;
  onTamperTest: () => Promise<void>;
  togglingKey: string | null;
  verifyingChain: boolean;
  tamperingChain: boolean;
}

export const ConsentTab: React.FC<ConsentTabProps> = ({
  state,
  language,
  maskMode,
  onToggleConsent,
  onVerifyChain,
  onTamperTest,
  togglingKey,
  verifyingChain,
  tamperingChain,
}) => {
  const t = COPY[language];
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const user = state.user;
  const verification = state.chainVerification;

  const handleCopy = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(hash);
      window.setTimeout(() => setCopiedHash(null), 1500);
    } catch {
      // Clipboard API fallback ignored silently
    }
  };

  const getFieldHint = (field: ConsentRecord['field']) => {
    if (!user) return '';
    if (field === 'email') return maskEmail(user.email, maskMode, user.is_erased);
    if (field === 'phone') return maskPhone(user.phone, maskMode, user.is_erased);
    return user.is_erased
      ? '[ERASED]'
      : state.profile?.location_history?.[0] ?? 'Not set';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Granular Consent Controls + Recent Blocked App Attempts */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">{t.consentHeading}</h2>
            <p className="text-xs text-slate-500 mt-1">{t.consentSubheading}</p>
            {user && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 font-mono">
                <span>{user.user_id}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>{user.sha_user_key}</span>
                {user.is_erased && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-rose-700 font-semibold">[ERASED]</span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {state.consents.map((record) => {
              const isGranted = record.status === 'GRANTED';
              const key = `${record.field}:${record.purpose_key}`;
              const isBusy = togglingKey === key;
              const disabled = isBusy || Boolean(user?.is_erased && !isGranted);

              return (
                <div
                  key={record.id}
                  className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-800 uppercase">
                        {record.field}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono truncate">{getFieldHint(record.field)}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
                      {language === 'kn' ? record.purpose_label_kn : record.purpose_label_en}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {language === 'kn' ? record.purpose_label_en : record.purpose_label_kn}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded border whitespace-nowrap ${
                        isGranted
                          ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                          : 'text-rose-800 bg-rose-50 border-rose-200'
                      }`}
                    >
                      {isGranted ? t.statusGranted : t.statusWithdrawn}
                    </span>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isGranted}
                      aria-label={`Toggle ${record.field} ${record.purpose_label_en}`}
                      disabled={disabled}
                      onClick={() => onToggleConsent(record)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isGranted ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 text-white animate-spin mx-auto" aria-hidden="true" />
                      ) : (
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            isGranted ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Blocked App Attempts Feed */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ban className="h-4 w-4 text-rose-600" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">{t.blockedHeading}</h3>
            </div>
            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
              {state.blockedAttempts.length}
            </span>
          </div>

          {state.blockedAttempts.length === 0 ? (
            <div className="px-5 py-6 text-xs text-slate-500 leading-relaxed">
              {t.blockedEmpty}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto clean-scroll">
              {state.blockedAttempts.map((attempt) => (
                <li key={attempt.id} className="px-5 py-3.5 bg-rose-50/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-rose-800">
                      {attempt.status_code} {t.statusBlocked} · {attempt.action_type}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                      {formatShortTimestamp(attempt.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1">{attempt.reason}</p>
                  <div className="text-[11px] font-mono text-slate-500 mt-1">
                    {attempt.endpoint} · {attempt.field}:{attempt.purpose_key}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Right Column: Tamper-Evident SHA-256 Hash Chain Ledger */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.ledgerHeading}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.ledgerSubheading}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTamperTest}
              disabled={tamperingChain || !verification.valid}
              title="Modify an existing ledger row in SQLite to test cryptographic tamper detection"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              {tamperingChain ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Simulate Tamper</span>
            </button>

            <button
              type="button"
              onClick={onVerifyChain}
              disabled={verifyingChain}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {verifyingChain ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{t.verifyChainBtn}</span>
            </button>
          </div>
        </div>

        {/* Live Cryptographic Status Banner */}
        <div
          className={`px-5 py-3 border-b flex items-start sm:items-center gap-2.5 ${
            verification.valid
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {verification.valid ? (
            <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-rose-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold">
              {verification.valid
                ? t.chainIntactTitle(verification.totalEntries)
                : t.chainTamperedTitle(verification.brokenAtId)}
            </p>
            {!verification.valid && verification.reason && (
              <p className="text-xs font-mono text-rose-800 mt-0.5 break-all">
                {verification.reason}
              </p>
            )}
          </div>
        </div>

        {/* Scrollable Audit Table */}
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto clean-scroll">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-2.5 px-4 whitespace-nowrap">#ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Timestamp</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Field : Purpose</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Action</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Prev Hash</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Current SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.auditChain.map((entry) => {
                const isBroken = verification.brokenAtId === entry.id;
                const actionStyle =
                  entry.action === 'GRANTED'
                    ? 'text-emerald-700 font-semibold'
                    : entry.action === 'WITHDRAWN'
                      ? 'text-rose-700 font-semibold'
                      : 'text-slate-900 font-semibold';

                return (
                  <tr
                    key={entry.id}
                    className={`transition-colors ${
                      isBroken ? 'bg-rose-50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      #{entry.id}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatShortTimestamp(entry.timestamp)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                      <span className="font-semibold">{entry.field}</span>
                      <span className="text-slate-400"> : </span>
                      <span>{entry.purpose}</span>
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${actionStyle}`}>
                      {entry.action}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-500 whitespace-nowrap">
                      {truncateHash(entry.prev_hash, 6, 4)}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-800 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCopy(entry.current_hash)}
                        title={`Click to copy full SHA-256: ${entry.current_hash}`}
                        className="inline-flex items-center gap-1.5 hover:text-slate-950 cursor-pointer"
                      >
                        <span>{truncateHash(entry.current_hash, 8, 6)}</span>
                        {copiedHash === entry.current_hash ? (
                          <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
