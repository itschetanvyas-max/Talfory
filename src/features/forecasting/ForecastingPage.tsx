import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMarket } from '@/data/hooks';
import { useUrlState } from '@/lib/useUrlState';
import { Card, CardHeader, ConfidencePill, EmptyState, ErrorState, FilterSelect, PageHeader, PageSkeleton, ScoreMeter, StatTile, Table, Tabs, Td, Th, WINDOW_LABEL, WindowBadge } from '@/components/ui';
import { EstimateNote, ProfessionalCell } from '@/components/shared';
import { ChartFrame, SimpleTable } from '@/components/charts/ChartFrame';
import { AverageOutlookChart, WindowDistributionChart } from '@/components/charts/charts';
import { chart } from '@/components/charts/theme';
import { fmtDate } from '@/lib/format';
import type { Prediction } from '@/data/types';
import { Delta, EvidenceTable } from '@/features/profile/evidence';
import { windowsWithin } from '@/features/dashboard/metrics';
import { computeForecast, type Period } from './forecast';

const KEYS = ['period', 'fn', 'location', 'confidence', 'change'] as const;
const outlookKey = (p: Period) => `outlook_${p}` as const;

export default function ForecastingPage() {
  const market = useMarket();
  const url = useUrlState(KEYS);
  const f = url.values;
  const period = (['30', '60', '90'].includes(f.period) ? f.period : '90') as Period;
  const [expanded, setExpanded] = useState<string | null>(null);

  const data = useMemo(() => (market.data ? computeForecast(market.data, { ...f, period }) : null), [market.data, f, period]);

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  const m = market.data!;
  const d = data!;
  const key = outlookKey(period);

  return (
    <div>
      <PageHeader
        title="Mobility Forecasting"
        description="How estimated mobility outlooks are evolving across 30, 60 and 90-day horizons. The outlook index (0–100) is cumulative: the 90-day value is always at least the 60-day value."
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs value={period} onChange={(v) => url.set({ period: v })} tabs={[{ value: '30', label: 'Next 30 days' }, { value: '60', label: 'Next 60 days' }, { value: '90', label: 'Next 90 days' }]} />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <FilterSelect label="Job function" value={f.fn} onChange={(v) => url.set({ fn: v })} options={m.options.functions.map((x) => ({ value: x, label: x }))} />
          <FilterSelect label="Location" value={f.location} onChange={(v) => url.set({ location: v })} options={m.options.locations.map((x) => ({ value: x, label: x }))} />
          <FilterSelect label="Min. confidence" value={f.confidence} onChange={(v) => url.set({ confidence: v })} allLabel="Any" options={[{ value: 'medium', label: 'Medium or high' }, { value: 'high', label: 'High' }]} />
          <FilterSelect label="Change" value={f.change} onChange={(v) => url.set({ change: v })} allLabel="Any" options={[{ value: 'up', label: 'Rising' }, { value: 'down', label: 'Falling' }, { value: 'new', label: 'First assessment' }]} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label={`Forecast within ${period} days`} value={d.kpis.inWindow} sub="window threshold reached" />
        <StatTile label={`Average ${period}-day outlook`} value={d.kpis.avgOutlook} sub="index 0–100, professionals in scope" />
        <StatTile label="Rising since previous" value={d.kpis.rising} sub={`${period}-day outlook increased`} />
        <StatTile label="Falling since previous" value={d.kpis.falling} sub={`${period}-day outlook decreased`} />
        <StatTile label="High-confidence forecasts" value={d.kpis.highConfidence} sub={`of ${d.kpis.inWindow} within ${period} days`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartFrame
            title="Average outlook over time"
            description="Mean outlook index per horizon at each assessment, for professionals in scope"
            legend={[{ label: '90-day', color: chart.seq['90'] }, { label: '60-day', color: chart.seq['60'] }, { label: '30-day', color: chart.seq['30'] }]}
            table={<SimpleTable head={['Assessment', '30-day', '60-day', '90-day', 'Assessed']} rows={d.trend.map((t) => [fmtDate(t.date), t.o30, t.o60, t.o90, t.n])} />}
            height={250}
          >
            {d.trend.length ? <AverageOutlookChart data={d.trend} /> : <EmptyState title="No assessments" />}
          </ChartFrame>
        </div>
        <ChartFrame
          title="Current forecast distribution"
          description={`Earliest window reached · highlighted: within ${period} days`}
          table={<SimpleTable head={['Window', 'Professionals']} rows={d.distribution.map((x) => [WINDOW_LABEL[x.window], x.count])} />}
          height={250}
        >
          <WindowDistributionChart data={d.distribution.map((x) => ({ ...x, label: WINDOW_LABEL[x.window] }))} highlight={windowsWithin(period)} />
        </ChartFrame>
      </div>

      <Card className="mt-4">
        <CardHeader title={`${period}-day forecast`} description="Sorted by outlook. Expand a row to see the contributing evidence." />
        {d.rows.length ? (
          <Table>
            <thead>
              <tr>
                <Th className="w-6" />
                <Th>Professional</Th>
                <Th>{period}-day outlook</Th>
                <Th title="Change in outlook since the previous assessment">Change</Th>
                <Th>Forecast window</Th>
                <Th>Confidence</Th>
                <Th>Contributing evidence</Th>
                <Th>Forecast date</Th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => {
                const pred = r.prediction as Prediction;
                const open = expanded === r.professional.id;
                return (
                  <Fragment key={r.professional.id}>
                    <tr className="cursor-pointer hover:bg-canvas/60" onClick={() => setExpanded(open ? null : r.professional.id)}>
                      <Td>
                        <button aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} evidence for ${r.professional.full_name}`} className="text-ink-3" onClick={(e) => { e.stopPropagation(); setExpanded(open ? null : r.professional.id); }}>
                          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </button>
                      </Td>
                      <Td onClick={(e) => e.stopPropagation()}><ProfessionalCell p={r.professional} sub={`${r.professional.current_title} · ${r.company?.name ?? '—'}`} /></Td>
                      <Td><ScoreMeter value={pred[key]} /></Td>
                      <Td><Delta compact now={pred[key]} before={r.previous?.[key]} /></Td>
                      <Td><WindowBadge window={pred.forecast_window} /></Td>
                      <Td><ConfidencePill level={pred.confidence} /></Td>
                      <Td className="max-w-60 truncate text-xs text-ink-2">{r.keySignals.join(' · ') || 'None'}</Td>
                      <Td className="text-xs whitespace-nowrap text-ink-2">{fmtDate(pred.assessed_at)}</Td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={8} className="border-b border-line bg-canvas/50 px-4 py-3">
                          <p className="mb-2 text-xs text-ink-2">{pred.explanation}</p>
                          <div className="rounded-md border border-line bg-surface"><EvidenceTable evidence={r.evidence} /></div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </Table>
        ) : <EmptyState title="No professionals match these filters" />}
        <div className="border-t border-line px-4 py-2.5"><EstimateNote /></div>
      </Card>
    </div>
  );
}
