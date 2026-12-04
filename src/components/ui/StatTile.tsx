import type { ReactNode } from 'react';
import { cn } from './cn';

export function StatTile({ label, value, sub, hint, className }: { label: string; value: ReactNode; sub?: ReactNode; hint?: string; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-line bg-surface px-4 py-3 shadow-card', className)} title={hint}>
      <p className="text-xs font-medium text-ink-2">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-ink-3">{sub}</p>}
    </div>
  );
}
