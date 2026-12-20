import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import type { Language, MaskMode, UserSummaryDirectoryItem } from '../../types/governance';
import { COPY } from '../../lib/privacy';

interface DashboardHeaderProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  maskMode: MaskMode;
  onMaskModeChange: (mode: MaskMode) => void;
  searchQuery: string;
  onSearchSubmit: (query: string) => void;
  onResetSeed: () => void;
  resetting: boolean;
  searching: boolean;
  onNavigateShop: () => void;
  directory: UserSummaryDirectoryItem[];
  activeUserId?: string;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  language,
  onLanguageChange,
  maskMode,
  onMaskModeChange,
  searchQuery,
  onSearchSubmit,
  onResetSeed,
  resetting,
  searching,
  onNavigateShop,
  directory,
  activeUserId,
}) => {
  const t = COPY[language];
  const [inputVal, setInputVal] = useState(searchQuery);

  useEffect(() => {
    setInputVal(searchQuery);
  }, [searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit(inputVal.trim() || 'user_402');
  };

  return (
    <div className="bg-white border-b border-slate-200">
      {/* Zone 1: Brand & Primary Navigation Row */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight whitespace-nowrap">
              ConsentOS
            </h1>
            <p className="text-xs text-slate-600 leading-snug truncate">
              {t.brandSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateShop}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>{t.seedShopLink}</span>
          </button>

          <button
            type="button"
            onClick={onResetSeed}
            disabled={resetting}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {resetting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{t.resetSeedBtn}</span>
          </button>
        </div>
      </header>

      {/* Mandatory Guidance Compliance Notice Banner */}
      <div className="bg-amber-50 border-y border-amber-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-start sm:items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <p className="text-xs font-medium text-amber-900 leading-relaxed">
            {t.guidanceBanner}
          </p>
        </div>
      </div>

      {/* Interactive Governance Toolbar: Language, Mask Toggle, Instant Subject Lookup */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 bg-slate-50/70">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 max-w-2xl">
          <div className="relative flex-1 min-w-0">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>{t.lookupBtn}</span>
          </button>

          {directory.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 pl-1 overflow-x-auto">
              <span className="shrink-0">Subjects:</span>
              {directory.slice(0, 3).map((item) => {
                const isActive = activeUserId === item.user_id;
                return (
                  <button
                    key={item.user_id}
                    type="button"
                    onClick={() => onSearchSubmit(item.user_id)}
                    className={`px-2 py-1 rounded text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-200'
                    }`}
                    title={`Lookup ${item.user_id} (${item.sha_user_key})`}
                  >
                    {item.user_id}
                  </button>
                );
              })}
            </div>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* PII Privacy Mask Segmented Control */}
          <div
            role="group"
            aria-label="PII Mask Mode"
            className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onMaskModeChange('masked')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                maskMode === 'masked'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.masked}</span>
            </button>
            <button
              type="button"
              onClick={() => onMaskModeChange('revealed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                maskMode === 'revealed'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.revealed}</span>
            </button>
          </div>

          {/* Bilingual Language Switcher */}
          <div
            role="group"
            aria-label="Language Switcher"
            className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>English</span>
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('kn')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'kn'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>ಕನ್ನಡ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
