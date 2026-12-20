import React from 'react';
import { CheckCircle2, Layers, ShieldAlert, Ban } from 'lucide-react';
import type { GovernanceStateResponse, Language } from '../../types/governance';
import { COPY } from '../../lib/privacy';

interface KpiCardsProps {
  state: GovernanceStateResponse;
  language: Language;
  onJumpToTab: (tab: 'consent' | 'erasure' | 'incidents') => void;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ state, language, onJumpToTab }) => {
  const t = COPY[language];
  const { activeConsents, totalConsents, blockedAttemptsCount, layersStatus, incidentsCount } =
    state.kpis;

  const isConsentsHealthy = activeConsents === totalConsents;
  const hasBlocks = blockedAttemptsCount > 0;
  const isErased = layersStatus === 'ERASED';
  const hasIncidents = incidentsCount > 0;

  return (
    <section
      aria-label="Governance summary metrics"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {/* 1. Active Consents */}
      <button
        type="button"
        onClick={() => onJumpToTab('consent')}
        className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-medium text-slate-600">{t.kpiActiveConsents}</span>
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${
              isConsentsHealthy
                ? 'text-emerald-600'
                : activeConsents === 0
                  ? 'text-rose-600'
                  : 'text-amber-600'
            }`}
            aria-hidden="true"
          />
        </div>
        <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {activeConsents} / {totalConsents}{' '}
          <span className="text-sm font-medium text-slate-500">{t.kpiGrantedSuffix}</span>
        </div>
        <p
          className={`mt-1.5 text-xs font-medium ${
            isConsentsHealthy
              ? 'text-emerald-700'
              : activeConsents === 0
                ? 'text-rose-700'
                : 'text-amber-700'
          }`}
        >
          {isErased
            ? 'All withdrawn on erasure'
            : isConsentsHealthy
              ? 'All purposes authorized'
              : `${totalConsents - activeConsents} purpose(s) restricted`}
        </p>
      </button>

      {/* 2. Blocked App Attempts */}
      <button
        type="button"
        onClick={() => onJumpToTab('consent')}
        className={`text-left border rounded-xl p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer ${
          hasBlocks
            ? 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
            : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-medium text-slate-600">{t.kpiBlockedAttempts}</span>
          <Ban
            className={`h-4 w-4 shrink-0 ${hasBlocks ? 'text-rose-600' : 'text-slate-400'}`}
            aria-hidden="true"
          />
        </div>
        <div
          className={`text-2xl font-bold tracking-tight tabular-nums ${
            hasBlocks ? 'text-rose-700' : 'text-slate-900'
          }`}
        >
          {blockedAttemptsCount}
        </div>
        <p className={`mt-1.5 text-xs font-medium ${hasBlocks ? 'text-rose-700' : 'text-slate-500'}`}>
          {hasBlocks ? '403 rejections logged live' : 'No blocked requests logged'}
        </p>
      </button>

      {/* 3. Mapped Storage Layers */}
      <button
        type="button"
        onClick={() => onJumpToTab('erasure')}
        className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-medium text-slate-600">{t.kpiMappedLayers}</span>
          <Layers
            className={`h-4 w-4 shrink-0 ${isErased ? 'text-emerald-600' : 'text-slate-700'}`}
            aria-hidden="true"
          />
        </div>
        <div className="text-xl font-bold tracking-tight text-slate-900 tabular-nums leading-snug">
          {isErased ? t.kpiLayersErased : t.kpiLayersActive}
        </div>
        <p className={`mt-1.5 text-xs font-medium ${isErased ? 'text-emerald-700' : 'text-slate-500'}`}>
          {isErased
            ? 'SQL wiped & document store nulled'
            : 'SQL DB · Profile Document Store'}
        </p>
      </button>

      {/* 4. Security Incidents */}
      <button
        type="button"
        onClick={() => onJumpToTab('incidents')}
        className={`text-left border rounded-xl p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer ${
          hasIncidents
            ? 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
            : 'bg-white border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-medium text-slate-600">{t.kpiSecurityIncidents}</span>
          <ShieldAlert
            className={`h-4 w-4 shrink-0 ${hasIncidents ? 'text-rose-600' : 'text-emerald-600'}`}
            aria-hidden="true"
          />
        </div>
        <div
          className={`text-2xl font-bold tracking-tight tabular-nums ${
            hasIncidents ? 'text-rose-700' : 'text-emerald-700'
          }`}
        >
          {incidentsCount}{' '}
          <span className="text-sm font-semibold">
            {hasIncidents ? t.kpiIncidentsFlagged : t.kpiIncidentsOpen}
          </span>
        </div>
        <p className={`mt-1.5 text-xs font-medium ${hasIncidents ? 'text-rose-700' : 'text-emerald-700'}`}>
          {hasIncidents ? 'Blast radius & drafts generated' : 'No bulk export alerts triggered'}
        </p>
      </button>
    </section>
  );
};
