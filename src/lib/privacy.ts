import type { Language, MaskMode } from '../types/governance';

export function maskEmail(value: string, mode: MaskMode, isErased?: boolean): string {
  if (isErased || value === '[ERASED]') return '[ERASED]';
  if (mode === 'revealed') return value;
  const parts = value.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const domain = parts[1];
  const prefix = local.slice(0, 2);
  return `${prefix}**@${domain}`;
}

export function maskPhone(value: string, mode: MaskMode, isErased?: boolean): string {
  if (isErased || value === '[ERASED]') return '[ERASED]';
  if (mode === 'revealed') return value;
  const clean = value.replace(/\s+/g, '');
  if (clean.length < 4) return '****';
  return `${clean.slice(0, 2)}**${clean.slice(-2)}`;
}

export function maskName(value: string, mode: MaskMode, isErased?: boolean): string {
  if (isErased || value === '[ERASED]') return '[ERASED]';
  if (mode === 'revealed') return value;
  const words = value.trim().split(/\s+/);
  return words
    .map((w) => (w.length <= 2 ? `${w[0] ?? ''}*` : `${w.slice(0, 2)}${'*'.repeat(Math.min(3, w.length - 2))}`))
    .join(' ');
}

export function maskAddress(value: string, mode: MaskMode, isErased?: boolean): string {
  if (isErased || value === '[ERASED]') return '[ERASED]';
  if (mode === 'revealed') return value;
  const segments = value.split(',').map((s) => s.trim());
  const tail = segments.slice(-2).join(', ');
  return `**, ${tail || 'Bengaluru'}`;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatShortTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function truncateHash(hash: string, lead = 8, tail = 6): string {
  if (!hash || hash.length <= lead + tail + 1) return hash;
  return `${hash.slice(0, lead)}…${hash.slice(-tail)}`;
}

export const COPY: Record<
  Language,
  {
    brandSubtitle: string;
    guidanceBanner: string;
    masked: string;
    revealed: string;
    searchPlaceholder: string;
    lookupBtn: string;
    seedShopLink: string;
    resetSeedBtn: string;
    kpiActiveConsents: string;
    kpiGrantedSuffix: string;
    kpiBlockedAttempts: string;
    kpiMappedLayers: string;
    kpiLayersActive: string;
    kpiLayersErased: string;
    kpiSecurityIncidents: string;
    kpiIncidentsOpen: string;
    kpiIncidentsFlagged: string;
    tabConsent: string;
    tabErasure: string;
    tabIncidents: string;
    statusGranted: string;
    statusWithdrawn: string;
    statusErased: string;
    statusBlocked: string;
    chainIntactTitle: (count: number) => string;
    chainTamperedTitle: (id: number | null) => string;
    verifyChainBtn: string;
    consentHeading: string;
    consentSubheading: string;
    blockedHeading: string;
    blockedEmpty: string;
    ledgerHeading: string;
    ledgerSubheading: string;
    lineageHeading: string;
    layer1Title: string;
    layer2Title: string;
    eraseNowBtn: string;
    simulateRetentionBtn: string;
    certHeaderBadge: string;
    certLimitation: string;
    incidentHeading: string;
    simulateExportBtn: string;
    alertTitle: string;
    alertSubtitle: string;
    alertWhatHappened: string;
    alertWhatTaken: string;
    alertWhatSafe: string;
    alertNextSteps: string;
    alertGuidanceTag: string;
    regulatorDraftTitle: string;
    regulatorDraftStamp: string;
    accessLogsTitle: string;
  }
> = {
  en: {
    brandSubtitle: 'Drop-in Privacy Governance Engine — Give. Withdraw. Erase. Prove it.',
    guidanceBanner:
      'GUIDANCE ONLY — This system does not certify legal compliance. Copies held by third parties, prior backups, screenshots, and already-sent messages cannot be recalled.',
    masked: 'Masked',
    revealed: 'Revealed',
    searchPlaceholder: 'Lookup user_id or 12-char sha_user_key',
    lookupBtn: 'Lookup',
    seedShopLink: 'Seed Shopping App',
    resetSeedBtn: 'Reset Seed Data',
    kpiActiveConsents: 'Active Consents',
    kpiGrantedSuffix: 'Granted',
    kpiBlockedAttempts: 'Blocked App Attempts',
    kpiMappedLayers: 'Mapped Storage Layers',
    kpiLayersActive: '2 Layers Active',
    kpiLayersErased: 'Erased & Certified',
    kpiSecurityIncidents: 'Security Incidents',
    kpiIncidentsOpen: 'Open',
    kpiIncidentsFlagged: 'Flagged',
    tabConsent: 'Consent',
    tabErasure: 'Erasure',
    tabIncidents: 'Incidents',
    statusGranted: 'GRANTED',
    statusWithdrawn: 'WITHDRAWN',
    statusErased: 'ERASED',
    statusBlocked: 'BLOCKED',
    chainIntactTitle: (count) => `CHAIN INTACT — All ${count} entries SHA-256 verified`,
    chainTamperedTitle: (id) => `TAMPER DETECTED — Broken hash link at Entry #${id ?? '?'}`,
    verifyChainBtn: 'Verify Chain',
    consentHeading: 'Purpose-by-Purpose Consent Controls',
    consentSubheading: 'Each data field and purpose is governed independently — no bundled consent.',
    blockedHeading: 'Recent Blocked App Attempts',
    blockedEmpty: 'No blocked requests yet. Withdraw marketing consent and trigger a promo email in the Seed Shopping App.',
    ledgerHeading: 'Tamper-Evident SHA-256 Hash Chain',
    ledgerSubheading: 'Append-only cryptographic ledger chaining every consent change and erasure event.',
    lineageHeading: 'Live Two-Layer Data Lineage Map',
    layer1Title: 'Layer 1 — Relational SQL Database',
    layer2Title: 'Layer 2 — Profile Document Store',
    eraseNowBtn: 'Erase Personal Data Now',
    simulateRetentionBtn: 'Simulate +30 Days Retention Expiry',
    certHeaderBadge: 'ERASURE CERTIFICATE — GUIDANCE ONLY',
    certLimitation:
      'Guidance only. Not a claim of legal compliance. Copies held by third parties, backups, screenshots, and messages already sent cannot be recalled by this tool.',
    incidentHeading: 'Active Breach Incident & Blast-Radius Scoping',
    simulateExportBtn: 'Simulate Bulk Export (120 Users)',
    alertTitle: 'Plain-Language User Alert',
    alertSubtitle: 'Draft notice prepared for affected customer',
    alertWhatHappened: 'What Happened',
    alertWhatTaken: 'What Data Was Taken',
    alertWhatSafe: 'What Remained Safe',
    alertNextSteps: 'Recommended Next Steps',
    alertGuidanceTag: 'Guidance Only',
    regulatorDraftTitle: 'Regulator Incident Report Draft',
    regulatorDraftStamp: 'DRAFT — GUIDANCE ONLY (Not a claim of legal compliance)',
    accessLogsTitle: 'Live Access & Export Audit Log',
  },
  kn: {
    brandSubtitle: 'ಡ್ರಾಪ್-ಇನ್ ಗೌಪ್ಯತಾ ಆಡಳಿತ ಎಂಜಿನ್ — ನೀಡಿ. ಹಿಂಪಡೆಯಿರಿ. ಅಳಿಸಿ. ಸಾಬೀತುಪಡಿಸಿ.',
    guidanceBanner:
      'ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ — ಈ ವ್ಯವಸ್ಥೆಯು ಕಾನೂನು ಅನುಸರಣೆಯನ್ನು ಪ್ರಮಾಣೀಕರಿಸುವುದಿಲ್ಲ. ಮೂರನೇ ವ್ಯಕ್ತಿಗಳ ಬಳಿಯಿರುವ ಪ್ರತಿಗಳು, ಹಿಂದಿನ ಬ್ಯಾಕಪ್‌ಗಳು, ಸ್ಕ್ರೀನ್‌ಶಾಟ್‌ಗಳು ಮತ್ತು ಈಗಾಗಲೇ ಕಳುಹಿಸಿದ ಸಂದೇಶಗಳನ್ನು ಹಿಂಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ.',
    masked: 'ಮರೆಮಾಡಲಾಗಿದೆ',
    revealed: 'ತೋರಿಸಲಾಗಿದೆ',
    searchPlaceholder: 'user_id ಅಥವಾ 12-ಅಕ್ಷರದ sha_user_key ಹುಡುಕಿ',
    lookupBtn: 'ಹುಡುಕಿ',
    seedShopLink: 'ಶಾಪಿಂಗ್ ಆ್ಯಪ್ (/shop)',
    resetSeedBtn: 'ಡೇಟಾ ಮರುಹೊಂದಿಸಿ',
    kpiActiveConsents: 'ಸಕ್ರಿಯ ಒಪ್ಪಿಗೆಗಳು',
    kpiGrantedSuffix: 'ನೀಡಲಾಗಿದೆ',
    kpiBlockedAttempts: 'ನಿರ್ಬಂಧಿಸಿದ ಆ್ಯಪ್ ಪ್ರಯತ್ನಗಳು',
    kpiMappedLayers: 'ಸಂಪರ್ಕಿತ ಸಂಗ್ರಹ ಪದರಗಳು',
    kpiLayersActive: '2 ಪದರಗಳು ಸಕ್ರಿಯ',
    kpiLayersErased: 'ಅಳಿಸಲಾಗಿದೆ & ಪ್ರಮಾಣಿತ',
    kpiSecurityIncidents: 'ಭದ್ರತಾ ಘಟನೆಗಳು',
    kpiIncidentsOpen: 'ತೆರೆದಿದೆ',
    kpiIncidentsFlagged: 'ಗುರುತಿಸಲಾಗಿದೆ',
    tabConsent: 'ಒಪ್ಪಿಗೆ',
    tabErasure: 'ಅಳಿಸುವಿಕೆ',
    tabIncidents: 'ಭದ್ರತಾ ಘಟನೆಗಳು',
    statusGranted: 'ನೀಡಲಾಗಿದೆ',
    statusWithdrawn: 'ಹಿಂಪಡೆಯಲಾಗಿದೆ',
    statusErased: 'ಅಳಿಸಲಾಗಿದೆ',
    statusBlocked: 'ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ',
    chainIntactTitle: (count) => `ಸರಪಳಿ ಸುರಕ್ಷಿತವಾಗಿದೆ — ಎಲ್ಲಾ ${count} ದಾಖಲೆಗಳು SHA-256 ಪರಿಶೀಲನೆಗೊಂಡಿವೆ`,
    chainTamperedTitle: (id) => `ತಿರುಚುವಿಕೆ ಪತ್ತೆಯಾಗಿದೆ — ದಾಖಲೆ #${id ?? '?'} ರಲ್ಲಿ ಹ್ಯಾಶ್ ಲಿಂಕ್ ಮುರಿದಿದೆ`,
    verifyChainBtn: 'ಸರಪಳಿ ಪರಿಶೀಲಿಸಿ',
    consentHeading: 'ಉದ್ದೇಶವಾರು ಒಪ್ಪಿಗೆ ನಿಯಂತ್ರಣಗಳು',
    consentSubheading: 'ಪ್ರತಿಯೊಂದು ಡೇಟಾ ಕ್ಷೇತ್ರ ಮತ್ತು ಉದ್ದೇಶವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ನಿಯಂತ್ರಿಸಲಾಗುತ್ತದೆ.',
    blockedHeading: 'ಇತ್ತೀಚೆಗೆ ನಿರ್ಬಂಧಿಸಿದ ಆ್ಯಪ್ ಪ್ರಯತ್ನಗಳು',
    blockedEmpty: 'ಇನ್ನೂ ಯಾವುದೇ ನಿರ್ಬಂಧಿತ ವಿನಂತಿಗಳಿಲ್ಲ. ಪ್ರಚಾರ ಇಮೇಲ್ ಒಪ್ಪಿಗೆಯನ್ನು ಹಿಂಪಡೆದು /shop ನಲ್ಲಿ ಪರೀಕ್ಷಿಸಿ.',
    ledgerHeading: 'ತಿರುಚಲು ಸಾಧ್ಯವಾಗದ SHA-256 ಹ್ಯಾಶ್ ಸರಪಳಿ',
    ledgerSubheading: 'ಪ್ರತಿ ಒಪ್ಪಿಗೆ ಬದಲಾವಣೆ ಮತ್ತು ಅಳಿಸುವಿಕೆಯ ಕ್ರಿಪ್ಟೋಗ್ರಾಫಿಕ್ ದಾಖಲೆ.',
    lineageHeading: 'ನೇರ ಎರಡು-ಪದರದ ಡೇಟಾ ನಕ್ಷೆ',
    layer1Title: 'ಪದರ 1 — ಸಂಬಂಧಿತ SQL ಡೇಟಾಬೇಸ್',
    layer2Title: 'ಪದರ 2 — ಪ್ರೊಫೈಲ್ ಡಾಕ್ಯುಮೆಂಟ್ ಸ್ಟೋರ್',
    eraseNowBtn: 'ವೈಯಕ್ತಿಕ ಡೇಟಾವನ್ನು ಈಗಲೇ ಅಳಿಸಿ',
    simulateRetentionBtn: '+30 ದಿನಗಳ ಸಂಗ್ರಹಣಾ ಅವಧಿ ಮುಕ್ತಾಯ ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ',
    certHeaderBadge: 'ಅಳಿಸುವಿಕೆ ಪ್ರಮಾಣಪತ್ರ — ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ',
    certLimitation:
      'ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ. ಇದು ಕಾನೂನು ಅನುಸರಣೆಯ ಹಕ್ಕಲ್ಲ. ಮೂರನೇ ವ್ಯಕ್ತಿಗಳ ಬಳಿಯಿರುವ ಪ್ರತಿಗಳು, ಬ್ಯಾಕಪ್‌ಗಳು, ಸ್ಕ್ರೀನ್‌ಶಾಟ್‌ಗಳು ಮತ್ತು ಈಗಾಗಲೇ ಕಳುಹಿಸಿದ ಸಂದೇಶಗಳನ್ನು ಹಿಂಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ.',
    incidentHeading: 'ಸಕ್ರಿಯ ಡೇಟಾ ಸೋರಿಕೆ ಘಟನೆ ಮತ್ತು ವ್ಯಾಪ್ತಿ',
    simulateExportBtn: 'ಬಲ್ಕ್ ಎಕ್ಸ್‌ಪೋರ್ಟ್ ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ (120 ಬಳಕೆದಾರರು)',
    alertTitle: 'ಸರಳ ಭಾಷೆಯ ಬಳಕೆದಾರರ ಎಚ್ಚರಿಕೆ',
    alertSubtitle: 'ಬಾಧಿತ ಗ್ರಾಹಕರಿಗಾಗಿ ಸಿದ್ಧಪಡಿಸಿದ ಕರಡು ಸೂಚನೆ',
    alertWhatHappened: 'ಏನಾಯಿತು',
    alertWhatTaken: 'ಯಾವ ಡೇಟಾ ಸೋರಿಕೆಯಾಗಿದೆ',
    alertWhatSafe: 'ಯಾವ ಡೇಟಾ ಸುರಕ್ಷಿತವಾಗಿದೆ',
    alertNextSteps: 'ಶಿಫಾರಸು ಮಾಡಲಾದ ಮುಂದಿನ ಕ್ರಮಗಳು',
    alertGuidanceTag: 'ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ',
    regulatorDraftTitle: 'ನಿಯಂತ್ರಕ ಘಟನಾ ವರದಿ ಕರಡು',
    regulatorDraftStamp: 'ಕರಡು — ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ (ಕಾನೂನು ಅನುಸರಣೆಯ ಹಕ್ಕಲ್ಲ)',
    accessLogsTitle: 'ನೇರ ಪ್ರವೇಶ ಮತ್ತು ಎಕ್ಸ್‌ಪೋರ್ಟ್ ಆಡಿಟ್ ಲಾಗ್',
  },
};
