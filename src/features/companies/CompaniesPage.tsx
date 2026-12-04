import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Search } from 'lucide-react';
import { useMarket, useMonitorMutation, useMonitored } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { useUrlState } from '@/lib/useUrlState';
import { Button, Card, EmptyState, ErrorState, FilterSelect, Input, LikelihoodBadge, PageHeader, PageSkeleton, SortTh, Table, Td, Th, cn, useToast } from '@/components/ui';
import { fmtRelative, signalLabel } from '@/lib/format';
import type { CompanyRow } from '@/lib/selectors';

const KEYS = ['q', 'industry', 'location', 'monitored', 'sort', 'dir'] as const;
type SortKey = 'index' | 'name' | 'signals' | 'latest' | 'headcount';

export function MonitorButton({ companyId, size = 'sm' }: { companyId: string; size?: 'sm' | 'md' }) {
  const monitored = useMonitored();
  const mutation = useMonitorMutation();
  const { can } = useData();
  const toast = useToast();
  const on = monitored.data?.includes(companyId) ?? false;
  if (!can('companies.monitor')) return on ? <span className="text-xs text-ink-3">Monitored</span> : null;
  return (
    <Button
      size={size}
      variant={on ? 'secondary' : 'ghost'}
      aria-pressed={on}
      loading={mutation.isPending}
      onClick={() => mutation.mutate({ companyId, monitored: !on }, { onSuccess: () => toast(on ? 'Stopped monitoring' : 'Now monitoring this company'), onError: (e) => toast(e.message, 'error') })}
    >
      {on ? <Eye className="size-3.5 text-brand" /> : <EyeOff className="size-3.5" />}
      {on ? 'Monitoring' : 'Monitor'}
    </Button>
  );
}

export default function CompaniesPage() {
  const market = useMarket();
  const monitored = useMonitored();
  const url = useUrlState(KEYS);
  const f = url.values;
  const sort = { key: (f.sort || 'index') as SortKey, dir: (f.dir || (f.sort === 'name' ? 'asc' : 'desc')) as 'asc' | 'desc' };

  const rows = useMemo(() => {
    if (!market.data) return [];
    const q = f.q.toLowerCase().trim();
    const mon = new Set(monitored.data ?? []);
    const val = (c: CompanyRow): number | string =>
      sort.key === 'name' ? c.company.name
        : sort.key === 'signals' ? c.index.signalCount12m
          : sort.key === 'latest' ? (c.index.latestSignalAt ?? '')
            : sort.key === 'headcount' ? (c.company.headcount_change_12m_pct ?? -999)
              : c.index.index;
    return market.data.companies
      .filter((c) => (!q || c.company.name.toLowerCase().includes(q)) && (!f.industry || c.company.industry === f.industry) && (!f.location || c.company.location === f.location) && (!f.monitored || mon.has(c.company.id)))
      .sort((a, b) => {
        const va = val(a), vb = val(b);
        const d = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
        return (sort.dir === 'asc' ? d : -d) || a.company.name.localeCompare(b.company.name);
      });
  }, [market.data, monitored.data, f, sort.key, sort.dir]);

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  const m = market.data!;
  const onSort = (key: SortKey) => url.set({ sort: key, dir: sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : key === 'name' ? 'asc' : 'desc' });

  return (
    <div>
      <PageHeader title="Company Intelligence" description="Company events and workforce signals that may influence talent availability. The workforce signal index summarises documented disruption over the last 12 months." />
      <div className="mb-4 grid grid-cols-2 items-end gap-3 rounded-lg border border-line bg-surface p-3 shadow-card md:grid-cols-5">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Search</span>
          <div className="relative"><Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-ink-3" /><Input aria-label="Search companies" className="pl-8" placeholder="Company name" value={f.q} onChange={(e) => url.set({ q: e.target.value })} /></div>
        </label>
        <FilterSelect label="Industry" value={f.industry} onChange={(v) => url.set({ industry: v })} options={m.options.industries.map((x) => ({ value: x, label: x }))} />
        <FilterSelect label="Location" value={f.location} onChange={(v) => url.set({ location: v })} options={[...new Set(m.data.companies.map((c) => c.location))].sort().map((x) => ({ value: x, label: x }))} />
        <FilterSelect label="Monitoring" value={f.monitored} onChange={(v) => url.set({ monitored: v })} allLabel="All companies" options={[{ value: '1', label: 'Monitored only' }]} />
      </div>
      <Card>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <SortTh label="Company" sortKey="name" sort={sort} onSort={onSort} />
                <Th>Industry</Th>
                <Th>Location</Th>
                <Th>Size</Th>
                <SortTh label="Signal index" sortKey="index" sort={sort} onSort={onSort} />
                <SortTh label="Signals (12 mo)" sortKey="signals" sort={sort} onSort={onSort} />
                <Th>Latest signal</Th>
                <SortTh label="Headcount (12 mo)" sortKey="headcount" sort={sort} onSort={onSort} />
                <Th>Tracked talent</Th>
                <Th><span className="sr-only">Monitor</span></Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const latest = c.signals[0];
                const hc = c.company.headcount_change_12m_pct;
                return (
                  <tr key={c.company.id} className="hover:bg-canvas/60">
                    <Td><Link to={`/companies/${c.company.id}`} className="font-medium hover:text-brand hover:underline">{c.company.name}</Link></Td>
                    <Td className="text-ink-2">{c.company.industry}</Td>
                    <Td className="text-ink-2">{c.company.location}</Td>
                    <Td className="tabular text-xs text-ink-2">{c.company.size_band}</Td>
                    <Td><LikelihoodBadge band={c.index.band} score={c.index.index} title="Workforce signal index (0–100), based on documented signals" /></Td>
                    <Td className="tabular">{c.index.signalCount12m}</Td>
                    <Td className="max-w-64 text-xs">
                      {latest ? <><span className="font-medium">{signalLabel(latest.signal_type)}</span> <span className="text-ink-3">· {fmtRelative(latest.detected_at, m.asOf)}</span></> : <span className="text-ink-3">None</span>}
                    </Td>
                    <Td className={cn('tabular text-xs', hc === null ? 'text-ink-3' : hc < 0 ? 'text-bad-ink' : 'text-ink-2')}>{hc === null ? 'Not available' : `${hc > 0 ? '+' : ''}${hc}%`}</Td>
                    <Td className="tabular">{c.professionals.length}</Td>
                    <Td><MonitorButton companyId={c.company.id} /></Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : <EmptyState title="No companies match" action={<Button size="sm" onClick={url.clear}>Clear filters</Button>} />}
      </Card>
      <p className="mt-3 text-[11px] text-ink-3">Signal index colour shows disruption level (Elevated ≥ 65, Emerging ≥ 40). It is computed from documented signals with the baseline rules and is not a forecast of company performance.</p>
    </div>
  );
}
