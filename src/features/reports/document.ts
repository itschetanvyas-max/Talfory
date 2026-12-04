/**
 * Report architecture.
 *
 * Every report is built as a plain ReportDocument (title, notes, sections of
 * key figures and tables). One document renders three ways:
 *   - on screen (ReportView)
 *   - as CSV (reportToCsv)
 *   - as a print / "Save as PDF" page (print stylesheet in styles/index.css)
 * A server-side PDF renderer can later consume the same document unchanged.
 */
import { csvLine } from '@/lib/csv';

export type Cell = string | number | null;
export interface ReportTable { head: string[]; rows: Cell[][] }
export interface ReportSection {
  heading: string;
  summary?: string;
  figures?: Array<{ label: string; value: Cell; note?: string }>;
  table?: ReportTable;
  /** Shown when the section has no data. */
  empty?: string;
}
export interface ReportDocument {
  kind: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  scope: string[];
  /** Methodology and responsible-use notes, printed on every report. */
  notes: string[];
  sections: ReportSection[];
}

export function reportToCsv(doc: ReportDocument): string {
  const lines: string[] = [doc.title, doc.subtitle, `Generated ${doc.generatedAt}`, ...doc.scope.map((s) => `Scope: ${s}`), ...doc.notes].map((p) => csvLine([`# ${p}`]));
  for (const s of doc.sections) {
    lines.push('', csvLine([s.heading]));
    if (s.summary) lines.push(csvLine([s.summary]));
    if (s.figures?.length) {
      lines.push(csvLine(['Measure', 'Value', 'Note']));
      for (const f of s.figures) lines.push(csvLine([f.label, f.value, f.note]));
    }
    if (s.table?.rows.length) {
      lines.push(csvLine(s.table.head));
      for (const r of s.table.rows) lines.push(csvLine(r));
    } else if (s.empty) lines.push(csvLine([s.empty]));
  }
  return lines.join('\r\n') + '\r\n';
}
