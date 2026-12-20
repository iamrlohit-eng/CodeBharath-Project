'use client';

import { jsPDF } from 'jspdf';
import {
  buildDpdpNotice3,
  DPDP_NOTICE_2,
} from '@/lib/templates/dpdpNotices';

export interface ErasureCertificatePdfRecord {
  cert_id: string;
  user_id: string;
  sha_user_key: string;
  trigger_type: string;
  layers_cleared: string[];
  fields_erased: string[];
  retained_anonymized: Record<string, unknown>;
  hash_proof: string;
  created_at: string;
  limitation_note: string;
}

export interface IncidentPdfRecord {
  incident_id: string;
  detected_at: string;
  incident_type: string;
  affected_count: number;
  sha_user_key?: string;
  affected_users: string[];
  fields_exposed: string[];
  fields_not_exposed: string[];
  containment_action: string;
  user_alert_en: string;
  regulator_draft: Record<string, unknown>;
}

const CERTIFICATE_HEADER = 'ERASURE CERTIFICATE — GUIDANCE ONLY';
const INCIDENT_STAMP =
  'DRAFT — GUIDANCE ONLY (Not a claim of legal compliance)';
const CERTIFICATE_FOOTER =
  'Guidance only — Not a claim of legal compliance. Copies held by third parties, backups, screenshots, and messages already sent cannot be recalled by this tool.';
const PAGE_MARGIN = 16;
const FOOTER_SPACE = 22;
const BODY_LINE_HEIGHT = 4.8;

function printable(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '—';
  return JSON.stringify(value, null, 2) ?? String(value);
}

function createDocument(header: string): {
  doc: jsPDF;
  writeText: (
    text: string,
    y: number,
    options?: { bold?: boolean; color?: [number, number, number] }
  ) => number;
} {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;

  const addPageHeader = (): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(31, 41, 55);
    doc.text(header, PAGE_MARGIN, 17);
    doc.setDrawColor(203, 213, 225);
    doc.line(PAGE_MARGIN, 21, pageWidth - PAGE_MARGIN, 21);
    return 29;
  };

  addPageHeader();

  const writeText = (
    text: string,
    startY: number,
    options: { bold?: boolean; color?: [number, number, number] } = {}
  ): number => {
    let cursor = startY;
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...(options.color ?? [31, 41, 55]));

    for (const paragraph of text.split('\n')) {
      const lines = doc.splitTextToSize(paragraph || ' ', contentWidth) as string[];
      for (const line of lines) {
        if (cursor > pageHeight - FOOTER_SPACE) {
          doc.addPage();
          cursor = addPageHeader();
          doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
          doc.setFontSize(9);
          doc.setTextColor(...(options.color ?? [31, 41, 55]));
        }
        doc.text(line, PAGE_MARGIN, cursor);
        cursor += BODY_LINE_HEIGHT;
      }
    }
    return cursor;
  };

  return {
    doc,
    writeText,
  };
}

function addField(
  writeText: ReturnType<typeof createDocument>['writeText'],
  label: string,
  value: unknown,
  y: number
): number {
  let cursor = writeText(label, y, { bold: true, color: [71, 85, 105] });
  cursor = writeText(printable(value), cursor);
  return cursor + 2;
}

function addFooters(doc: jsPDF, text: string): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const lines = doc.splitTextToSize(
    text,
    pageWidth - PAGE_MARGIN * 2
  ) as string[];

  for (let page = 1; page <= doc.getNumberOfPages(); page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(lines, PAGE_MARGIN, pageHeight - 14);
    doc.text(`${page} / ${doc.getNumberOfPages()}`, pageWidth - PAGE_MARGIN, pageHeight - 6, {
      align: 'right',
    });
  }
}

function download(doc: jsPDF, filename: string): void {
  doc.save(filename);
}

export function downloadErasureCertificatePdf(
  certificate: ErasureCertificatePdfRecord
): void {
  const { doc, writeText } = createDocument(CERTIFICATE_HEADER);
  let y = 31;
  y = addField(writeText, 'Certificate ID', certificate.cert_id, y);
  y = addField(writeText, 'User ID', certificate.user_id, y);
  y = addField(
    writeText,
    'SHA user key',
    'HIDDEN — Issued only upon breach report',
    y
  );
  y = addField(writeText, 'Trigger type', certificate.trigger_type, y);
  y = addField(writeText, 'Created at', certificate.created_at, y);
  y = addField(writeText, 'Layers cleared', certificate.layers_cleared, y);
  y = addField(writeText, 'Fields erased', certificate.fields_erased, y);
  y = addField(
    writeText,
    'Retained anonymized records',
    certificate.retained_anonymized,
    y
  );
  y = addField(writeText, 'SHA-256 proof hash', certificate.hash_proof, y);
  y = addField(writeText, 'Limitation note', certificate.limitation_note, y);
  y = writeText(DPDP_NOTICE_2.title, y, { bold: true });
  y = addField(writeText, '7-day advance warning', DPDP_NOTICE_2.warning, y);
  y = addField(
    writeText,
    'Proof of deletion',
    `${DPDP_NOTICE_2.proof.replace('user_402', certificate.user_id)} Certificate ID: ${certificate.cert_id}. Layer 1: ${certificate.fields_erased.join(', ')}. Layer 2: profile document removed. SHA-256 proof: ${certificate.hash_proof}.`,
    y
  );
  addField(writeText, 'DPDP guidance limitation', DPDP_NOTICE_2.limitation, y);

  addFooters(doc, CERTIFICATE_FOOTER);
  download(doc, `consentos-erasure-${certificate.cert_id}.pdf`);
}

export function downloadIncidentPdf(incident: IncidentPdfRecord): void {
  const { doc, writeText } = createDocument(INCIDENT_STAMP);
  let y = 31;
  y = addField(writeText, 'Incident ID', incident.incident_id, y);
  y = addField(writeText, 'Detected at', incident.detected_at, y);
  y = addField(writeText, 'Incident type', incident.incident_type, y);
  y = addField(writeText, 'Affected record count', incident.affected_count, y);
  if (incident.sha_user_key) {
    y = addField(
      writeText,
      'Your Breach Verification & Lineage Key (Use this key in ConsentOS Lineage Search to inspect or erase your records)',
      incident.sha_user_key,
      y
    );
  }

  y = writeText(`Affected user IDs (${incident.affected_users.length})`, y, {
    bold: true,
    color: [71, 85, 105],
  });
  for (const userId of incident.affected_users) {
    y = writeText(userId, y, {
      bold: userId === 'user_402',
      color: userId === 'user_402' ? [190, 24, 93] : [31, 41, 55],
    });
  }
  y = y + 2;
  y = addField(writeText, 'Fields exposed', incident.fields_exposed, y);
  y = addField(writeText, 'Fields not exposed', incident.fields_not_exposed, y);
  y = addField(writeText, 'Containment action', incident.containment_action, y);
  y = addField(writeText, 'User alert — English', incident.user_alert_en, y);
  y = addField(
    writeText,
    'DPDP Personal Data Breach Alert',
    buildDpdpNotice3(incident.sha_user_key),
    y
  );
  const reportDraft = Object.fromEntries(
    Object.entries(incident.regulator_draft).filter(
      ([key]) => key !== 'userAlerts'
    )
  );
  addField(
    writeText,
    'Structured regulator report draft',
    reportDraft,
    y
  );

  addFooters(doc, INCIDENT_STAMP);
  download(doc, `consentos-incident-${incident.incident_id}.pdf`);
}
