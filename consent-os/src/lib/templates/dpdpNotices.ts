export const DPDP_GUIDANCE_LABEL =
  'Guidance Only — Not a claim of legal compliance';

export const DPDP_NOTICE_1 = {
  title: 'Notice 1 — Pre-Consent & Data Sharing Notice (DPDP Act, Section 5)',
  purpose:
    'We use each data field for one purpose at a time: Email for order updates or, separately, promotional emails; Phone for delivery calls/SMS or, separately, promotional calls; and Location for nearby style suggestions.',
  sharing:
    'Who We Share Your Data With: Delivery Partners receive your name, address, and phone only to deliver the Silk Dress. Marketing Tools receive zero data unless you explicitly turn the relevant marketing consent ON.',
  rights:
    'Your Control & Rights: You can say no or withdraw consent anytime; a blocked action returns 403 BLOCKED. You can request deletion across both storage layers anytime. For a grievance, contact privacy@vastrashop.example or escalate to the Data Protection Board of India.',
} as const;

export const DPDP_NOTICE_2 = {
  title: 'Notice 2 — Retention Expiry & Erasure Proof Notice (DPDP Act, Sections 8(7) & 12)',
  warning:
    'Part 1 — 7-Day Advance Warning: Your personal data expires in 7 days unless renewed. After expiry, personal details are wiped from the Layer 1 SQL Database and Layer 2 Profile Store; anonymous order totals remain intact.',
  proof:
    'Part 2 — Proof of Deletion: This certificate identifies the Certificate ID, the fields erased in Layer 1 (SQL Database) and Layer 2 (Profile Store), the retained anonymous order record (ERASED_user_402), and the SHA-256 cryptographic proof.',
  limitation:
    'Guidance only. Copies already shared with delivery partners, old backups, or sent messages cannot be recalled by this tool.',
} as const;

export function buildDpdpNotice3(shaUserKey?: string): string {
  const breachKey = shaUserKey ?? '[SHA_USER_KEY]';
  return [
    'Notice 3 — Personal Data Breach Alert (DPDP Act, Section 8(6))',
    'What Happened: An unauthorized bulk download involving 120 customer records was detected.',
    'What Was Taken: Name, Email, and Phone.',
    'What Is Completely Safe: Passwords, Payment Details, and Order History.',
    'What We Did: The responsible account was blocked, the download tool was locked for that account, and the incident was logged for review.',
    `What You Should Do Now: Ignore phishing calls and SMS, never share OTPs, and use your revealed Breach Key ${breachKey} in ConsentOS to inspect or request deletion of stored data.`,
    'Guidance only. Copies already downloaded by third parties, old backups, or sent messages cannot be recalled by this tool.',
    DPDP_GUIDANCE_LABEL,
  ].join('\n');
}
