import { cn } from './cn';

/** Horizontal 0–100 meter. The number is always shown next to the bar. */
export function ScoreMeter({ value, className, label }: { value: number; className?: string; label?: string }) {
  const tone = value >= 65 ? 'bg-good' : value >= 40 ? 'bg-warn' : 'bg-ink-3/60';
  return (
    <div className={cn('flex items-center gap-2', className)} aria-label={label ?? `Index ${value} of 100`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.max(2, value)}%` }} />
      </div>
      <span className="tabular w-6 text-right text-xs font-medium text-ink">{value}</span>
    </div>
  );
}
