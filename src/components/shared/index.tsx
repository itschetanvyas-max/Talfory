import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Info, RotateCcw } from 'lucide-react';
import type { Professional } from '@/data/types';
import { Button, cn } from '@/components/ui';
import { initials } from '@/lib/format';

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'lg' ? 'size-12 text-base' : size === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-[11px]';
  return <div className={cn('flex shrink-0 items-center justify-center rounded-full bg-canvas font-semibold text-ink-2 ring-1 ring-line', s)} aria-hidden>{initials(name)}</div>;
}

export function ProfessionalCell({ p, sub }: { p: Professional; sub?: ReactNode }) {
  return (
    <Link to={`/talent/${p.id}`} className="group flex min-w-0 items-center gap-2.5">
      <Avatar name={p.full_name} />
      <div className="min-w-0">
        <p className="truncate font-medium text-ink group-hover:text-brand group-hover:underline">{p.full_name}</p>
        {sub && <p className="truncate text-xs text-ink-3">{sub}</p>}
      </div>
    </Link>
  );
}

export function FilterBar({ children, active, onClear }: { children: ReactNode; active: number; onClear: () => void }) {
  return (
    <div className="mb-5 rounded-lg border border-line bg-surface p-3 shadow-card">
      <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-3 xl:grid-cols-7">
        {children}
        <div className="flex items-end">
          <Button variant="ghost" size="md" onClick={onClear} disabled={!active} className="w-full xl:w-auto">
            <RotateCcw className="size-3.5" /> Reset{active ? ` (${active})` : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Standard disclaimer shown wherever predictions appear. */
export function EstimateNote({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-start gap-1.5 text-[11px] leading-snug text-ink-3', className)}>
      <Info className="mt-px size-3 shrink-0" />
      Mobility likelihood is a probabilistic estimate from a transparent baseline rules model (not yet validated against hiring outcomes). It is not a confirmed intention to change employer and must not be used to make employment decisions.
    </p>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{children}</h3>
      {aside}
    </div>
  );
}
