import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useMarket, useMonitored } from '@/data/hooks';
import { useUrlState } from '@/lib/useUrlState';
import {
  Card,
  CardHeader,
  ConfidencePill,
  EmptyState,
  ErrorState,
  FilterSelect,
  LikelihoodBadge,
  PageHeader,
  PageSkeleton,
  StatTile,
  WINDOW_LABEL,
  WindowBadge,
} from '@/components/ui';
import { EstimateNote, FilterBar, ProfessionalCell } from '@/components/shared';
import { ChartFrame, SimpleTable } from '@/components/charts/ChartFrame';
import { HBar, MobilityTrendChart, StackedHBar, WindowDistributionChart } from '@/components/charts/charts';
import { chart } from '@/components/charts/theme';
import { fmtDate, fmtNumber, fmtRelative, fmtShortDate, SENIORITY_LABEL, signalLabel } from '@/lib/format';
import type { Seniority } from '@/data/types';
import { computeDashboard, DASHBOARD_FILTER_KEYS, windowsWithin } from './metrics';

export default function DashboardPage() {
  const market = useMarket();
  const monitored = useMonitored();
  const filters = useUrlState(DASHBOARD_FILTER_KEYS);
  const navigate = useNavigate();
  const f = filters.values;

  const d = useMemo(() => (market.data ? computeDashboard(market.data, f, monitored.data ?? []) : null), [market.data, f, monitored.data]);

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  if (!market.data || !d) return null;
  const o = market.data.options;
  const periodLabel = `${d.period} days`;
  const talentLink = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const k of ['geography', 'industry', 'fn', 'seniority', 'company'] as const) if (f[k]) p.set(k === 'geography' ? 'location' : k, f[k]);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return `/talent?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader
        title="Intelligence dashboard"
        description={`Talent mobility signals across the companies and professionals in your dataset. Latest assessment: ${fmtDate(d.asOf)}.`}
      />

      <FilterBar active={filters.active} onClear={filters.clear}>
        <FilterSelect label="Geography" value={f.geography} onChange={(v) => filters.set({ geography: v })} options={o.locations.map((x) => ({ value: x, label: x }))} />
        <FilterSelect label="Industry" value={f.industry} onChange={(v) => filters.set({ industry: v })} options={o.industries.map((x) => ({ value: x, label: x }))} />
        <FilterSelect label="Job function" value={f.fn} onChange={(v) => filters.set({ fn: v })} options={o.functions.map((x) => ({ value: x, label: x }))} />
        <FilterSelect label="Seniority" value={f.seniority} onChange={(v) => filters.set({ seniority: v })} options={o.seniorities.map((x) => ({ value: x, label: SENIORITY_LABEL[x as Seniority] }))} />
        <FilterSelect label="Company" value={f.company} onChange={(v) => filters.set({ company: v })} options={o.companies} />
        <FilterSelect label="Forecast period" value={f.period} onChange={(v) => filters.set({ period: v })} allLabel="Next 90 days" options={[{ value: '30', label: 'Next 30 days' }, { value: '60', label: 'Next 60 days' }]} />
      </FilterBar>

      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Professionals tracked" value={fmtNumber(d.kpis.professionalsTracked)} sub="matching current filters" />
        <StatTile label="Companies monitored" value={fmtNumber(d.kpis.companiesMonitored)} sub={`of ${d.kpis.companiesInScope} companies in scope`} />
        <StatTile label="Emerging mobility signals" value={fmtNumber(d.kpis.emergingSignals)} sub="company signals, last 30 days" />
        <StatTile label="High-priority opportunities" value={fmtNumber(d.kpis.highPriority)} sub="elevated likelihood, ≥ medium confidence" />
        <StatTile label="Predictions generated" value={fmtNumber(d.kpis.predictionsGenerated)} sub={`${d.kpis.currentPredictions} current · rest are history`} />
        <StatTile label="Upcoming mobility windows" value={fmtNumber(d.kpis.upcomingWindows)} sub={`forecast within ${periodLabel}`} />
      </section>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartFrame
            title="Talent mobility trend"
            description="Professionals with elevated or emerging estimated likelihood at each assessment"
            legend={[{ label: 'Elevated likelihood', color: chart.series1 }, { label: 'Emerging likelihood', color: chart.series2 }]}
            table={<SimpleTable head={['Assessment', 'Elevated', 'Emerging', 'Assessed', 'Avg index']} rows={d.trend.map((t) => [fmtDate(t.date), t.elevated, t.emerging, t.assessed, t.avgScore])} />}
            height={260}
          >
            {d.trend.length ? <MobilityTrendChart data={d.trend} /> : <EmptyState title="No assessments in scope" />}
          </ChartFrame>
        </div>
        <ChartFrame
          title="Forecast distribution"
          description={`Earliest window where the outlook index reaches the threshold · highlighted: next ${periodLabel}`}
          table={<SimpleTable head={['Window', 'Professionals']} rows={d.distribution.map((x) => [WINDOW_LABEL[x.window], x.count])} />}
          height={260}
        >
          <WindowDistributionChart data={d.distribution.map((x) => ({ ...x, label: WINDOW_LABEL[x.window] }))} highlight={windowsWithin(d.period)} />
        </ChartFrame>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartFrame
          title="Talent opportunities by job function"
          description="Current estimates · click a bar to open matching professionals"
          legend={[{ label: 'Elevated', color: chart.series1, kind: 'box' }, { label: 'Emerging', color: chart.series2, kind: 'box' }]}
          table={<SimpleTable head={['Function', 'Elevated', 'Emerging']} rows={d.byFunction.map((x) => [x.fn, x.elevated, x.emerging])} />}
          height={Math.max(200, d.byFunction.length * 30)}
        >
          {d.byFunction.length ? (
            <StackedHBar data={d.byFunction.map((x) => ({ label: x.fn, elevated: x.elevated, emerging: x.emerging }))} onSelect={(fn) => navigate(talentLink({ fn, likelihood: 'emerging' }))} />
          ) : (
            <EmptyState title="No elevated or emerging estimates in scope" />
          )}
        </ChartFrame>
        <ChartFrame
          title="Companies generating the most workforce signals"
          description="Company events and workforce signals detected in the last 180 days"
          table={<SimpleTable head={['Company', 'Signals (180d)', 'Signal index']} rows={d.topCompanies.map((x) => [x.name, x.count, x.indexScore])} />}
          height={Math.max(200, d.topCompanies.length * 30)}
        >
          {d.topCompanies.length ? (
            <HBar data={d.topCompanies.map((x) => ({ id: x.id, label: x.name, value: x.count }))} valueLabel="signals in 180 days" onSelect={(id) => navigate(`/companies/${id}`)} />
          ) : (
            <EmptyState title="No signals in scope" />
          )}
        </ChartFrame>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="Highest-priority talent opportunities"
            description="Elevated estimated likelihood with at least medium confidence"
            actions={<Link to={talentLink({ likelihood: 'high', sort: 'score' })} className="inline-flex items-center gap-1 text-xs text-brand hover:underline">View all <ArrowUpRight className="size-3" /></Link>}
          />
          {d.topOpportunities.length ? (
            <ul className="divide-y divide-line">
              {d.topOpportunities.map((r) => (
                <li key={r.professional.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto]">
                  <ProfessionalCell p={r.professional} sub={`${r.professional.current_title} · ${r.company?.name ?? '—'}`} />
                  <p className="hidden truncate text-xs text-ink-2 md:block">{r.keySignals.join(' · ') || '—'}</p>
                  <div className="hidden md:block"><WindowBadge window={r.prediction!.forecast_window} /></div>
                  <div className="flex items-center gap-1.5"><LikelihoodBadge band={r.prediction!.likelihood_band} score={r.prediction!.score} /><ConfidencePill level={r.prediction!.confidence} /></div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No high-priority opportunities" description="No professionals in the current filters have an elevated estimate with sufficient confidence." />
          )}
          <div className="border-t border-line px-4 py-2.5"><EstimateNote /></div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Recent company events" description="Newest signals for companies in scope" actions={<Link to="/companies" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">All companies <ArrowUpRight className="size-3" /></Link>} />
          {d.recentEvents.length ? (
            <ul className="divide-y divide-line">
              {d.recentEvents.map((s) => {
                const c = market.data!.companyById.get(s.company_id);
                return (
                  <li key={s.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-ink-3">
                      <span className="font-medium uppercase tracking-wide">{signalLabel(s.signal_type)}</span>
                      <time dateTime={s.detected_at} title={fmtDate(s.detected_at)}>{fmtRelative(s.detected_at, d.asOf)}</time>
                    </div>
                    <Link to={`/companies/${s.company_id}`} className="mt-0.5 block truncate text-[13px] text-ink hover:text-brand hover:underline">{s.title}</Link>
                    <p className="text-[11px] text-ink-3">{c?.name} · {s.source_name} · detected {fmtShortDate(s.detected_at)}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="No company events in scope" />
          )}
        </Card>
      </div>
    </div>
  );
}
