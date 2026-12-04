import type { ReactNode } from 'react';

interface Row { label: string; value: ReactNode; color?: string }
/** Tooltip card: value first (strong), label after; series keyed with a short line. */
export function TooltipCard({ title, rows }: { title?: ReactNode; rows: Row[] }) {
  return (
    <div className="rounded-md border border-line bg-surface px-2.5 py-2 text-xs shadow-pop">
      {title && <p className="mb-1 text-[11px] text-ink-3">{title}</p>}
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          {r.color && <span className="inline-block h-0.5 w-3 rounded" style={{ background: r.color }} />}
          <strong className="tabular font-semibold text-ink">{r.value}</strong>
          <span className="text-ink-2">{r.label}</span>
        </p>
      ))}
    </div>
  );
}
