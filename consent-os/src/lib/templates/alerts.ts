export const GUIDANCE_LIMITATION_NOTE =
  'Guidance only. Copies held by third parties, prior database backups, downloaded exports, and already-sent messages cannot be recalled by this tool.';

export const RULE_BASED_ENGINE_LABEL =
  'Rule-Based Engine + Verified Template (No AI)';

export interface AlertGenerationInput {
  incidentId: string;
  detectedAt: string;
  incidentType: string;
  actor: string;
  endpoint: string;
  affectedCount: number;
  affectedUsers: string[];
  fieldsExposed: string[];
  fieldsNotExposed: string[];
  lineageKey?: string;
}

export interface GeneratedAlerts {
  userAlertEn: string;
  userAlertKn: string;
  userAlertHi: string;
  regulatorDraft: Record<string, unknown>;
}

const FIELD_LABELS = {
  en: {
    name: 'Name',
    email: 'Email address',
    phone: 'Phone number',
    address: 'Address',
    password_hash: 'Password hashes',
    payment_token: 'Payment tokens',
    order_amounts: 'Order amounts',
    amount: 'Order amounts',
  },
  kn: {
    name: 'ಹೆಸರು',
    email: 'ಇಮೇಲ್ ವಿಳಾಸ',
    phone: 'ಫೋನ್ ಸಂಖ್ಯೆ',
    address: 'ವಿಳಾಸ',
    password_hash: 'ಪಾಸ್‌ವರ್ಡ್ ಹ್ಯಾಶ್‌ಗಳು',
    payment_token: 'ಪಾವತಿ ಟೋಕನ್‌ಗಳು',
    order_amounts: 'ಆರ್ಡರ್ ಮೊತ್ತಗಳು',
    amount: 'ಆರ್ಡರ್ ಮೊತ್ತಗಳು',
  },
  hi: {
    name: 'नाम',
    email: 'ईमेल पता',
    phone: 'फ़ोन नंबर',
    address: 'पता',
    password_hash: 'पासवर्ड हैश',
    payment_token: 'भुगतान टोकन',
    order_amounts: 'ऑर्डर की राशि',
    amount: 'ऑर्डर की राशि',
  },
} as const;

type AlertLanguage = keyof typeof FIELD_LABELS;

function localizeFields(fields: string[], language: AlertLanguage): string {
  if (fields.length === 0) {
    return language === 'kn' ? 'ಯಾವುದೂ ಇಲ್ಲ' : language === 'hi' ? 'कोई नहीं' : 'None';
  }
  const labels = FIELD_LABELS[language] as Record<string, string>;
  return fields.map((field) => labels[field] ?? field).join(', ');
}

function sampleAffectedUsers(
  users: string[],
  language: AlertLanguage
): string {
  const sample = users.slice(0, 5);
  const remainder = users.length - sample.length;
  const emptyLabel =
    language === 'kn' ? 'ಯಾವುದೂ ಇಲ್ಲ' : language === 'hi' ? 'कोई नहीं' : 'none';
  const moreLabel =
    language === 'kn'
      ? 'ಇನ್ನಷ್ಟು'
      : language === 'hi'
        ? 'और'
        : 'more';
  return `${sample.join(', ') || emptyLabel}${remainder > 0 ? ` (+${remainder} ${moreLabel})` : ''}`;
}

function localizeIncidentType(
  incidentType: string,
  language: AlertLanguage
): string {
  const translations: Record<string, Partial<Record<AlertLanguage, string>>> = {
    BULK_UNAUTHORIZED_PII_EXPORT: {
      kn: 'ಅನಧಿಕೃತ ಬೃಹತ್ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ರಫ್ತು',
      hi: 'अनधिकृत बड़े पैमाने पर व्यक्तिगत डेटा निर्यात',
    },
    BULK_PII_EXPORT: {
      kn: 'ಬೃಹತ್ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ರಫ್ತು',
      hi: 'बड़े पैमाने पर व्यक्तिगत डेटा निर्यात',
    },
    UNAUTHORIZED_PII_EXPORT: {
      kn: 'ಅನಧಿಕೃತ ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ರಫ್ತು',
      hi: 'अनधिकृत व्यक्तिगत डेटा निर्यात',
    },
  };
  return translations[incidentType]?.[language] ?? incidentType.replaceAll('_', ' ');
}

function buildEnglishAlert(input: AlertGenerationInput): string {
  return [
    `[Guidance only] Security Notice (${input.incidentId})`,
    `What happened: ${localizeIncidentType(input.incidentType, 'en')} detected on VastraShop at ${input.detectedAt}.`,
    `Affected customer records: ${input.affectedCount}. Sample subject IDs: ${sampleAffectedUsers(input.affectedUsers, 'en')}.`,
    ...(input.lineageKey
      ? [`Your Breach Verification & Lineage Key: ${input.lineageKey} (Use this key in ConsentOS Lineage Search to inspect or erase your records).`]
      : []),
    `What was exposed: ${localizeFields(input.fieldsExposed, 'en')}.`,
    `What remained safe: ${localizeFields(input.fieldsNotExposed, 'en')}.`,
    'Recommended action: Watch out for phishing emails or unknown calls and SMS messages.',
    'Guidance only — Not a claim of legal compliance. Third-party copies cannot be recalled.',
  ].join('\n');
}

function buildKannadaAlert(input: AlertGenerationInput): string {
  return [
    `[ಮಾರ್ಗದರ್ಶನ ಮಾತ್ರ / Guidance only] ಭದ್ರತಾ ಸೂಚನೆ (${input.incidentId})`,
    `ಏನಾಯಿತು: ${input.detectedAt} ರಂದು ವಸ್ತ್ರಶಾಪ್ (VastraShop) ನಲ್ಲಿ ${localizeIncidentType(input.incidentType, 'kn')} ಪತ್ತೆಯಾಗಿದೆ.`,
    `ಬಾಧಿತ ಗ್ರಾಹಕ ದಾಖಲೆಗಳು: ${input.affectedCount}. ಕೆಲವು ವಿಷಯ IDಗಳು: ${sampleAffectedUsers(input.affectedUsers, 'kn')}.`,
    ...(input.lineageKey
      ? [`Your Breach Verification & Lineage Key: ${input.lineageKey} (Use this key in ConsentOS Lineage Search to inspect or erase your records).`]
      : []),
    `ಯಾವ ಮಾಹಿತಿ ಬಹಿರಂಗವಾಯಿತು: ${localizeFields(input.fieldsExposed, 'kn')}.`,
    `ಯಾವ ಮಾಹಿತಿ ಸುರಕ್ಷಿತವಾಗಿತ್ತು: ${localizeFields(input.fieldsNotExposed, 'kn')}.`,
    'ಶಿಫಾರಸು ಮಾಡಿದ ಕ್ರಮ: ಫಿಶಿಂಗ್ ಇಮೇಲ್‌ಗಳು ಅಥವಾ ಅಪರಿಚಿತ ಕರೆಗಳು ಮತ್ತು SMS ಸಂದೇಶಗಳ ಬಗ್ಗೆ ಎಚ್ಚರದಿಂದಿರಿ.',
    'ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ — ಇದು ಕಾನೂನುಬದ್ಧ ಅನುಸರಣೆಯ ಪ್ರಮಾಣವಲ್ಲ. ಮೂರನೇ ವ್ಯಕ್ತಿಗಳ ಪ್ರತಿಗಳನ್ನು ಹಿಂಪಡೆಯಲು ಸಾಧ್ಯವಿಲ್ಲ.',
  ].join('\n');
}

function buildHindiAlert(input: AlertGenerationInput): string {
  return [
    `[केवल मार्गदर्शन / Guidance only] सुरक्षा सूचना (${input.incidentId})`,
    `${input.detectedAt} को VastraShop पर ${localizeIncidentType(input.incidentType, 'hi')} का पता चला।`,
    `प्रभावित ग्राहक रिकॉर्ड: ${input.affectedCount}। कुछ विषय IDs: ${sampleAffectedUsers(input.affectedUsers, 'hi')}।`,
    ...(input.lineageKey
      ? [`Your Breach Verification & Lineage Key: ${input.lineageKey} (Use this key in ConsentOS Lineage Search to inspect or erase your records).`]
      : []),
    `कौन-सी जानकारी उजागर हुई: ${localizeFields(input.fieldsExposed, 'hi')}।`,
    `कौन-सी जानकारी सुरक्षित रही: ${localizeFields(input.fieldsNotExposed, 'hi')}।`,
    'अनुशंसित कार्रवाई: फ़िशिंग ईमेल या अनजान कॉल और SMS से सावधान रहें।',
    'केवल मार्गदर्शन — यह कानूनी अनुपालन का दावा नहीं है। तीसरे पक्ष की प्रतियाँ वापस नहीं ली जा सकतीं।',
  ].join('\n');
}

export function generateIncidentAlerts(
  input: AlertGenerationInput,
  ruleTriggered: string,
  containmentAction: string
): GeneratedAlerts {
  const userAlertEn = buildEnglishAlert(input);
  const userAlertKn = buildKannadaAlert(input);
  const userAlertHi = buildHindiAlert(input);

  const regulatorDraft = {
    status: 'DRAFT - Guidance only',
    engine: RULE_BASED_ENGINE_LABEL,
    legalDisclaimer:
      'Guidance only. This draft does not constitute legal advice or formal regulatory compliance.',
    limitationNote: GUIDANCE_LIMITATION_NOTE,
    incidentId: input.incidentId,
    detectedAt: input.detectedAt,
    incidentType: input.incidentType,
    ruleTriggered,
    actor: input.actor,
    endpoint: input.endpoint,
    affectedPrincipalCount: input.affectedCount,
    affectedUsers: input.affectedUsers,
    ...(input.lineageKey ? { sha_user_key: input.lineageKey } : {}),
    fieldsExposed: input.fieldsExposed,
    fieldsNotExposed: input.fieldsNotExposed,
    containmentAction,
    userAlerts: {
      en: userAlertEn,
      kn: userAlertKn,
      hi: userAlertHi,
    },
    summary: `Rule-based access telemetry flagged ${localizeIncidentType(input.incidentType, 'en')} (${ruleTriggered}) by actor "${input.actor}" at ${input.endpoint}, affecting ${input.affectedCount} records. Exposed fields: ${localizeFields(input.fieldsExposed, 'en')}. Fields not exposed: ${localizeFields(input.fieldsNotExposed, 'en')}.`,
    recommendedNextSteps: [
      'Revoke or rotate credentials/API keys associated with the exporting actor.',
      'Audit downstream destinations where exported records may have been saved.',
      'Review and dispatch the deterministic user notices in English, Kannada, and Hindi.',
      'Have legal/DPO counsel verify statutory notification timelines before external filing.',
    ],
  };

  return { userAlertEn, userAlertKn, userAlertHi, regulatorDraft };
}
