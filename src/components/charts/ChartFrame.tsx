import { useState, type ReactNode } from 'react';
import { Table2, BarChart3 } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui';

export interface LegendItem { label: string; color: string; kind?: 'line' | 'box' }

/** Card wrapper for a chart with a legend and a "view as table" toggle (accessibility). */
export function ChartFrame({ title, description, legend, table, children, actions, height = 240 }: {
  title: string; description?: ReactNode; legend?: LegendItem[]; table: ReactNode; children: ReactNode; actions?: ReactNode; height?: number;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            <button
              type="button"
              onClick={() => setAsTable((v) => !v)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-ink-3 hover:bg-canvas hover:text-ink"
              aria-pressed={asTable}
            >
              {asTable ? <BarChart3 className="size-3.5" /> : <Table2 className="size-3.5" />}
              {asTable ? 'Chart' : 'Table'}
            </button>
          </>
        }
      />
      {legend && legend.length > 1 && !asTable && (
        <div className="flex flex-wrap gap-4 px-4 pt-3 text-[11px] text-ink-2">
          {legend.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              {l.kind === 'box' ? (
                <span className="inline-block size-2.5 rounded-[2px]" style={{ background: l.color }} />
              ) : (
                <span className="inline-block h-0.5 w-3 rounded" style={{ background: l.color }} />
              )}
              {l.label}
            </span>
          ))}
        </div>
      )}
      <div className="flex-1 px-2 pt-2 pb-3" style={{ minHeight: height }}>
        {asTable ? <div className="max-h-[320px] overflow-auto px-2">{table}</div> : <div style={{ height }}>{children}</div>}
      </div>
    </Card>
  );
}

export function SimpleTable({ head, rows }: { head: string[]; rows: Array<Array<ReactNode>> }) {
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr>{head.map((h) => <th key={h} className="border-b border-line py-1.5 pr-3 font-medium text-ink-3">{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => <td key={j} className="tabular border-b border-line py-1.5 pr-3">{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
