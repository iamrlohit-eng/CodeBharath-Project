'use client';

import { useEffect, useMemo, useState } from 'react';

type ActionData = Record<string, unknown>;

interface ActionResultViewerProps {
  actionSlug: string;
  actionTitle: string;
  httpStatus: number | null;
  data: ActionData | null;
}

interface TabularData {
  property: string;
  rows: Array<Record<string, unknown>>;
  columns: string[];
}

const ARRAY_PROPERTY_PRIORITY = [
  'rows',
  'users',
  'exportedUsers',
  'recommendations',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatValue(item)).join(', ');
  }
  return JSON.stringify(value) ?? String(value);
}

function maskNameForDisplay(name: string): string {
  return name.replace(/\S+/g, (part) =>
    part.length > 2 ? `${part.slice(0, 2)}${'*'.repeat(part.length - 2)}` : part
  );
}

function findTabularData(data: ActionData): TabularData | null {
  const arrays: Array<[string, unknown[]]> = [
    ...ARRAY_PROPERTY_PRIORITY.flatMap((property) => {
      const value = data[property];
      return Array.isArray(value) ? [[property, value] as [string, unknown[]]] : [];
    }),
    ...Object.entries(data).filter(
      (entry): entry is [string, unknown[]] =>
        !ARRAY_PROPERTY_PRIORITY.includes(entry[0]) && Array.isArray(entry[1])
    ),
  ];

  for (const [property, value] of arrays) {
    const rows = value.filter(isRecord);
    if (rows.length === 0) continue;

    const columns = Array.from(
      new Set(rows.flatMap((row) => Object.keys(row)))
    );
    if (columns.length > 0) return { property, rows, columns };
  }
  return null;
}

function nestedSummary(key: string, value: Record<string, unknown>): string {
  const summaryKeys = [
    'incident_id',
    'cert_id',
    'log_id',
    'status',
    'affected_count',
    'record_count',
    'actor',
    'endpoint',
    'detected_at',
    'created_at',
    'certificate_id',
  ];
  const parts = summaryKeys
    .filter((summaryKey) => value[summaryKey] !== undefined)
    .map((summaryKey) => `${summaryKey}: ${formatValue(value[summaryKey])}`);
  return parts.length > 0
    ? parts.join(' · ')
    : `${key}: ${Object.keys(value).length} fields`;
}

function csvEscape(value: unknown): string {
  const text = formatValue(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function csvContent(data: ActionData, tabular: TabularData | null): string {
  let rows: unknown[][];
  if (tabular) {
    rows = [
      ['#', ...tabular.columns],
      ...tabular.rows.map((row, index) => [
        index + 1,
        ...tabular.columns.map((column) => row[column]),
      ]),
    ];
  } else {
    rows = [
      ['Field / Key', 'Value'],
      ...Object.entries(data).map(([key, value]) => [key, value]),
    ];
  }

  return `\uFEFF${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}`;
}

function statusBadge(httpStatus: number | null): {
  label: string;
  className: string;
} {
  if (httpStatus === 200) {
    return { label: '200 ALLOWED', className: 'allowed' };
  }
  if (httpStatus === 403) {
    return { label: '403 BLOCKED', className: 'blocked' };
  }
  if (httpStatus === 423) {
    return { label: '423 LOCKED (USER ERASED)', className: 'locked' };
  }
  return {
    label: httpStatus === null ? 'WAITING' : `HTTP ${httpStatus}`,
    className: 'other',
  };
}

export default function ActionResultViewer({
  actionSlug,
  actionTitle,
  httpStatus,
  data,
}: ActionResultViewerProps) {
  const [viewMode, setViewMode] = useState<'sheet' | 'json'>('sheet');
  const resultData = data ?? {};
  const tabular = useMemo(() => findTabularData(resultData), [resultData]);
  const status = statusBadge(httpStatus);

  useEffect(() => {
    setViewMode('sheet');
  }, [httpStatus, data]);

  function downloadCsv() {
    const slug = actionSlug.replace(/[^a-z0-9-]/gi, '-');
    const blob = new Blob([csvContent(resultData, tabular)], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `consentos-${slug}-${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const scalarEntries = Object.entries(resultData).filter(
    ([, value]) =>
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
  );
  const nestedEntries = Object.entries(resultData).filter(
    (entry): entry is [string, Record<string, unknown>] => isRecord(entry[1])
  );
  const arrayEntries = Object.entries(resultData).filter(
    (entry): entry is [string, unknown[]] => Array.isArray(entry[1])
  );

  return (
    <section className="action-result-viewer" aria-label={`${actionTitle} result`}>
      <div className="action-result-toolbar">
        <span className={`action-result-status ${status.className}`}>
          {status.label}
        </span>
        <div className="action-result-tools">
          <div className="action-view-toggle" role="group" aria-label="Result view">
            <button
              type="button"
              className={viewMode === 'sheet' ? 'active' : ''}
              aria-pressed={viewMode === 'sheet'}
              onClick={() => setViewMode('sheet')}
            >
              Sheet View
            </button>
            <button
              type="button"
              className={viewMode === 'json' ? 'active' : ''}
              aria-pressed={viewMode === 'json'}
              onClick={() => setViewMode('json')}
            >
              &lt;/&gt; JSON
            </button>
          </div>
          <button
            type="button"
            className="action-csv-button"
            onClick={downloadCsv}
          >
            Open in Excel (.csv)
          </button>
        </div>
      </div>

      <h3 className="action-result-title">{actionTitle} · Live API Response</h3>

      {viewMode === 'json' ? (
        <pre className="action-result-json">
          {JSON.stringify(data, null, 2) ?? 'null'}
        </pre>
      ) : (
        <div className="action-result-sheet">
          {Object.hasOwn(resultData, 'incident') &&
            isRecord(resultData.incident) && (
              <div className="action-incident-callout">
                <strong>BREACH INCIDENT FLAGGED</strong>
                <span>
                  {formatValue(
                    resultData.incident.incident_id ??
                      resultData.incident.incidentId ??
                      'Incident ID unavailable'
                  )}
                </span>
              </div>
            )}

          <h4>Response summary</h4>
          <div className="action-sheet-scroll action-metadata-scroll">
            <table className="action-sheet-table action-metadata-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Field / Key</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {scalarEntries.map(([key, value], index) => (
                  <tr
                    key={key}
                    className={
                      httpStatus === 403 &&
                      (key === 'message' || key === 'reason')
                        ? 'blocked-reason-row'
                        : ''
                    }
                  >
                    <td>{index + 1}</td>
                    <td>{key}</td>
                    <td className={/id|time|timestamp|hash/i.test(key) ? 'monospace-cell' : ''}>
                      {formatValue(
                        viewMode === 'sheet' &&
                          (key === 'name' || key === 'recipientName') &&
                          typeof value === 'string'
                          ? maskNameForDisplay(value)
                          : value
                      )}
                    </td>
                  </tr>
                ))}
                {nestedEntries.map(([key, value], index) => (
                  <tr key={key}>
                    <td>{scalarEntries.length + index + 1}</td>
                    <td>{key}</td>
                    <td className="nested-summary-cell">
                      {nestedSummary(key, value)}
                    </td>
                  </tr>
                ))}
                {arrayEntries.map(([key, value], index) => (
                    <tr key={key}>
                      <td>{scalarEntries.length + nestedEntries.length + index + 1}</td>
                      <td>{key}</td>
                      <td>{value.length} item(s) · detailed sheet below when available</td>
                    </tr>
                  ))}
                {scalarEntries.length === 0 &&
                  nestedEntries.length === 0 &&
                  Object.keys(resultData).length === 0 && (
                    <tr><td>1</td><td>Response</td><td>No response payload</td></tr>
                  )}
              </tbody>
            </table>
          </div>

          {tabular && (
            <>
              <h4>
                Data sheet <span>({tabular.property} · {tabular.rows.length} rows)</span>
              </h4>
              <div className="action-sheet-scroll action-data-scroll">
                <table className="action-sheet-table action-data-table">
                  <thead>
                    <tr>
                      <th className="row-index" scope="col">#</th>
                      {tabular.columns.map((column) => (
                        <th key={column} scope="col">{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tabular.rows.map((row, index) => (
                      <tr key={`${tabular.property}-${index}`}>
                        <th className="row-index" scope="row">{index + 1}</th>
                        {tabular.columns.map((column) => (
                          <td key={column}>
                            {formatValue(
                              actionSlug === 'export-users' &&
                                viewMode === 'sheet' &&
                                column === 'name' &&
                                typeof row[column] === 'string'
                                ? maskNameForDisplay(String(row[column]))
                                : row[column]
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      <p className="action-result-footer">
        Guidance only — Not a claim of legal compliance. Exported CSV files and
        third-party copies cannot be recalled by this tool.
      </p>
    </section>
  );
}
