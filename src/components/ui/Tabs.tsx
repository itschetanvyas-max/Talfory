import { cn } from './cn';

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ value: T; label: string; count?: number }>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('-mb-px border-b-2 px-3 py-2 text-[13px] font-medium', value === t.value ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink')}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 tabular text-ink-3">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
