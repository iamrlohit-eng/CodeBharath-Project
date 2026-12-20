import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  FileWarning,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { GovernanceStateResponse, Language } from '../../types/governance';
import { COPY, formatShortTimestamp } from '../../lib/privacy';

interface IncidentsTabProps {
  state: GovernanceStateResponse;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onSimulateBulkExport: () => Promise<void>;
  simulatingExport: boolean;
}

export const IncidentsTab: React.FC<IncidentsTabProps> = ({
  state,
  language,
  onLanguageChange,
  onSimulateBulkExport,
  simulatingExport,
}) => {
  const t = COPY[language];
  const latestIncident = state.incidents[0] ?? null;

  const [showAffectedList, setShowAffectedList] = useState(false);
  const [affectedFilter, setAffectedFilter] = useState('');
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const filteredAffectedUsers = useMemo(() => {
    if (!latestIncident) return [];
    const q = affectedFilter.trim().toLowerCase();
    const list = latestIncident.affected_users;
    if (!q) return list;
    return list.filter(
      (u) =>
        u.user_id.toLowerCase().includes(q) ||
        u.sha_user_key.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q),
    );
  }, [latestIncident, affectedFilter]);

  const structuredReportObject = useMemo(() => {
    if (!latestIncident) return null;
    return {
      incident_id: latestIncident.incident_id,
      status: latestIncident.status,
      detected_at: latestIncident.detected_at,
      rule_triggered: latestIncident.rule_triggered,
      affected_count: latestIncident.affected_count,
      affected_users: latestIncident.affected_users.map((u) => u.user_id),
      fields_exposed: latestIncident.fields_exposed,
      fields_not_exposed: latestIncident.fields_not_exposed,
      containment_action: latestIncident.containment_action,
      limitations: latestIncident.limitations,
    };
  }, [latestIncident]);

  const handleCopyJson = async () => {
    if (!structuredReportObject) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(structuredReportObject, null, 2));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{t.incidentHeading}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rule engine monitors <span className="font-mono">access_logs</span> continuously and flags any bulk export exceeding 50 records in 60 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={onSimulateBulkExport}
          disabled={simulatingExport}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-rose-700 rounded-lg hover:bg-rose-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {simulatingExport ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Zap className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{t.simulateExportBtn}</span>
        </button>
      </div>

      {/* Section A: Active Breach Incident & Exact Scoping */}
      {latestIncident ? (
        <>
          <section className="bg-white border border-rose-200 rounded-xl overflow-hidden">
            <div className="bg-rose-50 px-5 py-4 border-b border-rose-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5">
                <ShieldAlert className="h-5 w-5 text-rose-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-bold text-rose-950 font-mono">
                      {latestIncident.incident_id}
                    </span>
                    <span aria-hidden="true" className="text-rose-300">·</span>
                    <span className="text-xs font-semibold text-rose-800">
                      Rule: {latestIncident.rule_triggered}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-rose-800 mt-0.5 tabular-nums">
                    Detected: {formatShortTimestamp(latestIncident.detected_at)}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-900 whitespace-nowrap self-start md:self-auto">
                Status: {latestIncident.status}
              </span>
            </div>

            <div className="p-5 space-y-5">
              {/* Blast-Radius Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Total Affected Users
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                    {latestIncident.affected_count}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAffectedList((v) => !v)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-slate-800 hover:underline cursor-pointer"
                  >
                    <span>{showAffectedList ? 'Hide affected users' : 'Inspect user_402 & list'}</span>
                    {showAffectedList ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="bg-rose-50/60 border border-rose-200 rounded-lg p-4">
                  <p className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider mb-2">
                    Fields Exposed
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {latestIncident.fields_exposed.map((f) => (
                      <span
                        key={f}
                        className="text-xs font-mono font-semibold text-rose-900 bg-rose-100 border border-rose-200 px-2 py-0.5 rounded"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-4">
                  <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider mb-2">
                    Fields Safe / Not Exposed
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {latestIncident.fields_not_exposed.map((f) => (
                      <span
                        key={f}
                        className="text-xs font-mono font-semibold text-emerald-900 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Containment Recorded
                  </p>
                  <p className="text-xs font-medium text-slate-900 leading-relaxed">
                    {latestIncident.containment_action}
                  </p>
                </div>
              </div>

              {/* Searchable / Expandable Affected Users List */}
              {showAffectedList && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Affected Subject Directory ({filteredAffectedUsers.length} of{' '}
                      {latestIncident.affected_count})
                    </span>
                    <div className="relative w-full sm:w-64">
                      <Search
                        className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={affectedFilter}
                        onChange={(e) => setAffectedFilter(e.target.value)}
                        placeholder="Filter user_402 or hash…"
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto clean-scroll divide-y divide-slate-100">
                    {filteredAffectedUsers.map((u) => {
                      const isSunita = u.user_id === 'user_402';
                      return (
                        <div
                          key={u.user_id}
                          className={`px-4 py-2 flex items-center justify-between text-xs ${
                            isSunita ? 'bg-amber-50 font-semibold' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 font-mono">
                            <span className={isSunita ? 'text-amber-950' : 'text-slate-900'}>
                              {u.user_id}
                            </span>
                            {isSunita && (
                              <span className="text-[11px] font-sans text-amber-800">
                                (Highlighted Demo Subject — Sunita)
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-slate-500">{u.sha_user_key}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Section B: Dual Automated Outputs (Side-by-Side) */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* 1. Plain-Language User Alert Card */}
            <div className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{t.alertTitle}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.alertSubtitle} · <span className="font-mono">user_402</span>
                  </p>
                </div>
                <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => onLanguageChange('en')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => onLanguageChange('kn')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      language === 'kn' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    ಕನ್ನಡ
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4 text-xs leading-relaxed flex-1">
                <div className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 rounded">
                  {t.alertGuidanceTag}
                </div>

                {language === 'en' ? (
                  <>
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-1">{t.alertWhatHappened}</h4>
                      <p className="text-slate-700">
                        On {formatShortTimestamp(latestIncident.detected_at)}, an unusual bulk export copied contact records for {latestIncident.affected_count} customers, including your account (<span className="font-mono">user_402</span>). We immediately revoked the export token and rate-limited the endpoint.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-rose-800 mb-1">{t.alertWhatTaken}</h4>
                      <p className="text-slate-700">
                        Your <strong>name</strong>, <strong>email address</strong>, and <strong>phone number</strong> were included in the export.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-emerald-800 mb-1">{t.alertWhatSafe}</h4>
                      <p className="text-slate-700">
                        Your <strong>password hash</strong>, <strong>payment tokens</strong>, and <strong>order amounts</strong> were <strong>not</strong> accessed or exposed.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-1">{t.alertNextSteps}</h4>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        <li>Be cautious of unexpected calls, SMS, or phishing emails referencing your orders.</li>
                        <li>Never share OTPs or payment details — we will never ask for them by phone.</li>
                        <li>You can withdraw marketing consent or request data erasure anytime from your dashboard.</li>
                      </ul>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-1">{t.alertWhatHappened}</h4>
                      <p className="text-slate-700">
                        {formatShortTimestamp(latestIncident.detected_at)} ರಂದು, ಅನಿರೀಕ್ಷಿತ ಬಲ್ಕ್ ಎಕ್ಸ್‌ಪೋರ್ಟ್ ನಿಮ್ಮ ಖಾತೆ (<span className="font-mono">user_402</span>) ಸೇರಿದಂತೆ {latestIncident.affected_count} ಗ್ರಾಹಕರ ಸಂಪರ್ಕ ಮಾಹಿತಿಯನ್ನು ನಕಲಿಸಿದೆ. ನಾವು ತಕ್ಷಣವೇ ಎಕ್ಸ್‌ಪೋರ್ಟ್ ಟೋಕನ್ ರದ್ದುಗೊಳಿಸಿ ಆ ಎಂಡ್‌ಪಾಯಿಂಟ್ ಅನ್ನು ನಿರ್ಬಂಧಿಸಿದ್ದೇವೆ.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-rose-800 mb-1">{t.alertWhatTaken}</h4>
                      <p className="text-slate-700">
                        ನಿಮ್ಮ <strong>ಹೆಸರು</strong>, <strong>ಇಮೇಲ್ ವಿಳಾಸ</strong>, ಮತ್ತು <strong>ಫೋನ್ ಸಂಖ್ಯೆ</strong> ಮಾತ್ರ ಈ ಎಕ್ಸ್‌ಪೋರ್ಟ್‌ನಲ್ಲಿ ಸೇರಿದ್ದವು.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-emerald-800 mb-1">{t.alertWhatSafe}</h4>
                      <p className="text-slate-700">
                        ನಿಮ್ಮ <strong>ಪಾಸ್‌ವರ್ಡ್ ಹ್ಯಾಶ್</strong>, <strong>ಪಾವತಿ ಟೋಕನ್‌ಗಳು</strong>, ಮತ್ತು <strong>ಆರ್ಡರ್ ಮೊತ್ತಗಳು</strong> ಸಂಪೂರ್ಣವಾಗಿ ಸುರಕ್ಷಿತವಾಗಿವೆ ಮತ್ತು ಸೋರಿಕೆಯಾಗಿಲ್ಲ.
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-1">{t.alertNextSteps}</h4>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        <li>ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳಿಗೆ ಸಂಬಂಧಿಸಿದ ಅನಿರೀಕ್ಷಿತ ಕರೆಗಳು ಅಥವಾ ಸಂದೇಶಗಳ ಬಗ್ಗೆ ಎಚ್ಚರಿಕೆಯಿಂದಿರಿ.</li>
                        <li>ಯಾರಿಗೂ OTP ಅಥವಾ ಬ್ಯಾಂಕ್ ವಿವರಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.</li>
                        <li>ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಮಾರ್ಕೆಟಿಂಗ್ ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆಯಬಹುದು ಅಥವಾ ಡೇಟಾ ಅಳಿಸಲು ವಿನಂತಿಸಬಹುದು.</li>
                      </ul>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 2. Structured Regulator Incident Report Draft */}
            <div className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {t.regulatorDraftTitle}
                  </h3>
                  <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
                    {t.regulatorDraftStamp}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowRawJson((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showRawJson ? 'Formatted' : 'Raw JSON'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
                  >
                    {copiedJson ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedJson ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 flex-1">
                {showRawJson ? (
                  <pre className="bg-slate-950 text-slate-100 p-4 rounded-lg text-[11px] font-mono overflow-x-auto max-h-80 clean-scroll leading-relaxed">
                    {JSON.stringify(structuredReportObject, null, 2)}
                  </pre>
                ) : (
                  <dl className="divide-y divide-slate-100 text-xs">
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500">incident_id</dt>
                      <dd className="font-mono font-semibold text-slate-900">
                        {latestIncident.incident_id}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500">detected_at</dt>
                      <dd className="font-mono tabular-nums text-slate-800">
                        {latestIncident.detected_at}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500">affected_count</dt>
                      <dd className="font-mono font-semibold tabular-nums text-slate-900">
                        {latestIncident.affected_count}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500">fields_exposed</dt>
                      <dd className="font-mono text-rose-700 font-semibold text-right">
                        {latestIncident.fields_exposed.join(', ')}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500">fields_not_exposed</dt>
                      <dd className="font-mono text-emerald-700 font-semibold text-right">
                        {latestIncident.fields_not_exposed.join(', ')}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4">
                      <dt className="font-mono text-slate-500 shrink-0">containment_action</dt>
                      <dd className="text-slate-800 text-right">
                        {latestIncident.containment_action}
                      </dd>
                    </div>
                    <div className="pt-3">
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          {latestIncident.limitations}
                        </p>
                      </div>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <ShieldCheck className="h-8 w-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900">0 Security Incidents Open</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            All observed API reads are within normal thresholds. Click &ldquo;{t.simulateExportBtn}&rdquo; above to trigger a live bulk export rule match and generate scoped alerts.
          </p>
        </div>
      )}

      {/* Section C: Live Access & Export Audit Log Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileWarning className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">{t.accessLogsTitle}</h3>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {state.accessLogs.length} entries
          </span>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto clean-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-4 whitespace-nowrap">Log ID</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Actor</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Endpoint</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Record Count</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Fields Accessed</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.accessLogs.map((log) => {
                const isBulk = log.record_count > 50;
                return (
                  <tr
                    key={log.id}
                    className={isBulk ? 'bg-rose-50/50 hover:bg-rose-50' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      #{log.id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-900 whitespace-nowrap">
                      {log.actor}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {log.endpoint}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-mono font-semibold text-right tabular-nums whitespace-nowrap ${
                        isBulk ? 'text-rose-700' : 'text-slate-800'
                      }`}
                    >
                      {log.record_count}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {log.fields_accessed.join(', ')}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatShortTimestamp(log.timestamp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
