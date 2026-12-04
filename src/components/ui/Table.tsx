import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from './cn';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-left text-[13px]">{children}</table>
    </div>
  );
}
export function Th({ className, ...rest }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn('border-b border-line bg-canvas/60 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-ink-3 whitespace-nowrap', className)} {...rest} />;
}
export function Td({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('border-b border-line px-3 py-2.5 align-middle', className)} {...rest} />;
}
export function SortTh<K extends string>({ label, sortKey, sort, onSort, className }: {
  label: string; sortKey: K; sort: { key: K; dir: 'asc' | 'desc' }; onSort: (k: K) => void; className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <Th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)} className={cn('inline-flex items-center gap-1 uppercase tracking-wide hover:text-ink', active && 'text-ink')}>
        {label}
        <Icon className="size-3" />
      </button>
    </Th>
  );
}
