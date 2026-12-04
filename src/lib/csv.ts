/** CSV export (RFC 4180) with spreadsheet formula-injection protection. */
export type CsvColumn<T> = { header: string; value: (row: T) => string | number | boolean | null | undefined };

function escapeCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Prevent cells being interpreted as formulas when opened in Excel / Sheets.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One CSV line from raw cells (escaped and formula-guarded). */
export const csvLine = (cells: Array<string | number | boolean | null | undefined>) => cells.map(escapeCell).join(',');

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[], preamble: string[] = []): string {
  const lines = [
    ...preamble.map((p) => escapeCell(`# ${p}`)),
    columns.map((c) => escapeCell(c.header)).join(','),
    ...rows.map((r) => columns.map((c) => escapeCell(c.value(r))).join(',')),
  ];
  return lines.join('\r\n') + '\r\n';
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
