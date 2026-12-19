import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Database,
  FileBadge2,
  FileJson,
  Loader2,
  Trash2,
} from 'lucide-react';
import type {
  ErasureCertificate,
  GovernanceStateResponse,
  Language,
  MaskMode,
} from '../../types/governance';
import {
  COPY,
  formatInr,
  formatShortTimestamp,
  maskAddress,
  maskEmail,
  maskName,
  maskPhone,
} from '../../lib/privacy';

interface ErasureTabProps {
  state: GovernanceStateResponse;
  language: Language;
  maskMode: MaskMode;
  onEraseNow: () => Promise<void>;
  onSimulateRetention: () => Promise<void>;
  erasing: boolean;
  simulatingRetention: boolean;
}

export const ErasureTab: React.FC<ErasureTabProps> = ({
  state,
  language,
  maskMode,
  onEraseNow,
  onSimulateRetention,
  erasing,
  simulatingRetention,
}) => {
  const t = COPY[language];
  const user = state.user;
  const profile = state.profile;
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const userCerts = user
    ? state.erasureCertificates.filter((c) => c.user_id === user.user_id)
    : state.erasureCertificates;
  const activeCert: ErasureCertificate | null = userCerts[0] ?? state.erasureCertificates[0] ?? null;

  const userNotices = user
    ? state.retentionNotices.filter((n) => n.user_id === user.user_id)
    : [];
  const latestNotice = userNotices[0] ?? null;

  const handleCopyProof = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        No subject selected. Search for a valid <span className="font-mono">user_id</span> above.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section A: Live Two-Layer Data Lineage Map */}
      <section aria-labelledby="lineage-heading">
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 id="lineage-heading" className="text-base font-semibold text-slate-900">
              {t.lineageHeading}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live values queried directly from both SQLite storage layers for{' '}
              <span className="font-mono font-semibold text-slate-800">{user.user_id}</span> (
              <span className="font-mono">{user.sha_user_key}</span>).
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded border self-start sm:self-auto whitespace-nowrap ${
              user.is_erased
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-800 border-slate-200'
            }`}
          >
            {user.is_erased ? 'Both Layers Cleared' : 'Live PII Present'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: Layer 1 — Relational SQL Database */}
          <div className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                  <Database className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{t.layer1Title}</h3>
                  <p className="text-xs font-mono text-slate-500">users &amp; orders tables</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                  user.is_erased
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {user.is_erased ? 'PII ERASED' : 'ACTIVE'}
              </span>
            </div>

            <div className="p-5 space-y-5 flex-1">
              {/* users table */}
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Table: users
                </p>
                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500">user_id</dt>
                    <dd className="font-mono font-semibold text-slate-900">{user.user_id}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500">sha_user_key</dt>
                    <dd className="font-mono text-slate-800">{user.sha_user_key}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500">name</dt>
                    <dd
                      className={`font-mono font-medium ${
                        user.is_erased ? 'text-rose-700 font-semibold' : 'text-slate-900'
                      }`}
                    >
                      {maskName(user.name, maskMode, user.is_erased)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500">email</dt>
                    <dd
                      className={`font-mono font-medium ${
                        user.is_erased ? 'text-rose-700 font-semibold' : 'text-slate-900'
                      }`}
                    >
                      {maskEmail(user.email, maskMode, user.is_erased)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500">phone</dt>
                    <dd
                      className={`font-mono font-medium ${
                        user.is_erased ? 'text-rose-700 font-semibold' : 'text-slate-900'
                      }`}
                    >
                      {maskPhone(user.phone, maskMode, user.is_erased)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="font-mono text-slate-500 shrink-0">address</dt>
                    <dd
                      className={`font-mono text-right break-words ${
                        user.is_erased ? 'text-rose-700 font-semibold' : 'text-slate-900'
                      }`}
                    >
                      {maskAddress(user.address, maskMode, user.is_erased)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* orders table retained anonymized */}
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Table: orders (retained anonymized for accounting)
                </p>
                <div className="overflow-x-auto bg-slate-50 rounded-lg border border-slate-200/80">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] text-slate-500 font-medium">
                        <th className="py-2 px-3">order_id</th>
                        <th className="py-2 px-3">user_id (FK)</th>
                        <th className="py-2 px-3">product_name</th>
                        <th className="py-2 px-3 text-right">amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60">
                      {state.orders.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-3 px-3 text-slate-500">
                            No orders recorded.
                          </td>
                        </tr>
                      ) : (
                        state.orders.map((order) => (
                          <tr key={order.order_id}>
                            <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">
                              {order.order_id}
                            </td>
                            <td
                              className={`py-2 px-3 font-mono whitespace-nowrap ${
                                order.user_id.startsWith('ERASED_')
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-slate-800'
                              }`}
                            >
                              {order.user_id}
                            </td>
                            <td className="py-2 px-3 text-slate-800">{order.product_name}</td>
                            <td className="py-2 px-3 font-mono font-semibold text-slate-900 text-right tabular-nums whitespace-nowrap">
                              {formatInr(order.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Layer 2 — Profile Document Store */}
          <div className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                  <FileJson className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{t.layer2Title}</h3>
                  <p className="text-xs font-mono text-slate-500">user_profiles collection</p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                  profile?.is_wiped
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {profile?.is_wiped ? 'WIPED / NULL' : 'ACTIVE'}
              </span>
            </div>

            <div className="p-5 flex-1">
              <dl className="divide-y divide-slate-100 text-xs">
                <div className="py-3">
                  <dt className="font-mono text-slate-500 mb-1">location_history</dt>
                  <dd
                    className={`font-mono ${
                      profile?.location_history === null || profile?.is_wiped
                        ? 'text-rose-700 font-semibold'
                        : 'text-slate-900'
                    }`}
                  >
                    {profile?.location_history && !profile.is_wiped
                      ? JSON.stringify(
                          maskMode === 'masked'
                            ? profile.location_history.map((loc) => `**, ${loc.split(',').pop()?.trim() ?? 'Area'}`)
                            : profile.location_history,
                        )
                      : 'WIPED / NULL'}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="font-mono text-slate-500 mb-1">preferences</dt>
                  <dd
                    className={`font-mono ${
                      profile?.preferences === null || profile?.is_wiped
                        ? 'text-rose-700 font-semibold'
                        : 'text-slate-900'
                    }`}
                  >
                    {profile?.preferences && !profile.is_wiped
                      ? JSON.stringify(profile.preferences)
                      : 'WIPED / NULL'}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="font-mono text-slate-500 mb-1">device_info</dt>
                  <dd
                    className={`font-mono break-all ${
                      profile?.device_info === null || profile?.is_wiped
                        ? 'text-rose-700 font-semibold'
                        : 'text-slate-900'
                    }`}
                  >
                    {profile?.device_info && !profile.is_wiped
                      ? JSON.stringify(profile.device_info)
                      : 'WIPED / NULL'}
                  </dd>
                </div>

                <div className="py-3">
                  <dt className="font-mono text-slate-500 mb-1">marketing_tags</dt>
                  <dd
                    className={`font-mono ${
                      profile?.marketing_tags === null || profile?.is_wiped
                        ? 'text-rose-700 font-semibold'
                        : 'text-slate-900'
                    }`}
                  >
                    {profile?.marketing_tags && !profile.is_wiped
                      ? JSON.stringify(profile.marketing_tags)
                      : 'WIPED / NULL'}
                  </dd>
                </div>

                <div className="py-3 flex justify-between gap-4">
                  <dt className="font-mono text-slate-500">updated_at</dt>
                  <dd className="font-mono tabular-nums text-slate-700">
                    {profile ? formatShortTimestamp(profile.updated_at) : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Section B: Erasure & Retention Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Erasure &amp; Retention Controls</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute synchronized two-layer erasure across SQL and document stores while preserving anonymized order totals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onEraseNow}
              disabled={erasing || simulatingRetention}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-rose-700 rounded-lg hover:bg-rose-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {erasing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{t.eraseNowBtn}</span>
            </button>

            <button
              type="button"
              onClick={onSimulateRetention}
              disabled={erasing || simulatingRetention}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {simulatingRetention ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Clock className="h-4 w-4 text-slate-600" aria-hidden="true" />
              )}
              <span>{t.simulateRetentionBtn}</span>
            </button>
          </div>
        </div>

        {/* Highlighted Simulated 7-Day Advance Notice Callout */}
        {latestNotice && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-amber-950">
                <span>
                  Simulated 7-Day Advance Notice to {user.user_id}
                </span>
                <span aria-hidden="true" className="text-amber-400">·</span>
                <span className="font-mono text-amber-800">{latestNotice.notice_id}</span>
                <span aria-hidden="true" className="text-amber-400">·</span>
                <span className="text-amber-800">+{latestNotice.simulated_days_elapsed} days elapsed</span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                {language === 'kn' ? latestNotice.message_kn : latestNotice.message_en}
              </p>
              <p className="text-[11px] font-mono text-amber-800">
                Notice timestamp: {formatShortTimestamp(latestNotice.notice_sent_at)} · Automatic erasure executed:{' '}
                {formatShortTimestamp(latestNotice.scheduled_erasure_at)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Section C: Verifiable Erasure Certificate & History */}
      <section className="space-y-4">
        {activeCert ? (
          <div className="bg-white border-2 border-slate-900 rounded-xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <FileBadge2 className="h-5 w-5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="text-sm font-bold tracking-wide">{t.certHeaderBadge}</span>
              </div>
              <span className="text-xs font-mono text-slate-300 tabular-nums">
                {activeCert.certificate_id}
              </span>
            </div>

            <div className="p-6 space-y-5">
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-slate-200 text-xs">
                <div>
                  <dt className="text-slate-500 font-medium mb-1">Certificate ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">{activeCert.certificate_id}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-medium mb-1">User ID / SHA User Key</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {activeCert.user_id} · {activeCert.sha_user_key}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-medium mb-1">Trigger Type</dt>
                  <dd className="font-semibold text-slate-900">
                    {activeCert.trigger_type === 'ON_DEMAND' ? 'On-Demand' : 'Retention Expiry'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-medium mb-1">Timestamp</dt>
                  <dd className="font-mono tabular-nums text-slate-900">
                    {formatShortTimestamp(activeCert.timestamp)}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div>
                  <p className="text-slate-500 font-semibold mb-1.5">Layers Cleared</p>
                  <p className="font-medium text-emerald-800">
                    {activeCert.layers_cleared.join(' · ')}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-semibold mb-1.5">Records Retained Anonymized</p>
                  <p className="font-mono text-slate-900">{activeCert.records_retained_anonymized}</p>
                </div>
                <div className="md:col-span-2">
                  <p className="text-slate-500 font-semibold mb-1.5">Fields Erased</p>
                  <p className="font-mono text-slate-800">
                    {activeCert.fields_erased.join(', ')}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    Cryptographic Hash Proof (SHA-256)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyProof(activeCert.proof_hash, activeCert.certificate_id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 cursor-pointer"
                  >
                    {copiedId === activeCert.certificate_id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Hash</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-xs text-slate-900 break-all">{activeCert.proof_hash}</p>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-amber-900 leading-relaxed">{t.certLimitation}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center">
            <FileBadge2 className="h-7 w-7 text-slate-300 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-800">No Erasure Certificates Issued Yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;{t.eraseNowBtn}&rdquo; or &ldquo;{t.simulateRetentionBtn}&rdquo; to wipe both layers and issue a verifiable certificate.
            </p>
          </div>
        )}

        {/* History table when multiple certificates exist */}
        {state.erasureCertificates.length > 1 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Erasure Certificate History ({state.erasureCertificates.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Certificate ID</th>
                    <th className="py-2.5 px-3">User ID</th>
                    <th className="py-2.5 px-3">Trigger</th>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-4">SHA-256 Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.erasureCertificates.map((cert) => (
                    <tr key={cert.certificate_id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                        {cert.certificate_id}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{cert.user_id}</td>
                      <td className="py-2.5 px-3 text-slate-800">
                        {cert.trigger_type === 'ON_DEMAND' ? 'On-Demand' : 'Retention Expiry'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                        {formatShortTimestamp(cert.timestamp)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {cert.proof_hash.slice(0, 14)}…
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
