import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useMarket } from '@/data/hooks';
import { Badge, Card, CardHeader, ConfidencePill, EmptyState, ErrorState, LikelihoodBadge, PageSkeleton, StatTile, SyntheticTag, Table, Tabs, Td, Th, WindowBadge, cn } from '@/components/ui';
import { EstimateNote, ProfessionalCell, SectionTitle } from '@/components/shared';
import { fmtDate, fmtRelative, signalLabel } from '@/lib/format';
import type { CompanySignal, CompanySignalType } from '@/data/types';
import { MonitorButton } from './CompaniesPage';

const GROUPS: Array<{ title: string; types: CompanySignalType[] }> = [
  { title: 'Funding events', types: ['funding'] },
  { title: 'Acquisition & merger activity', types: ['acquisition', 'merger'] },
  { title: 'Leadership changes', types: ['leadership_change'] },
  { title: 'Restructuring announcements', types: ['restructuring', 'layoff'] },
  { title: 'Publicly reported workforce changes', types: ['headcount_change', 'department_change', 'team_expansion', 'team_contraction', 'workforce_announcement'] },
  { title: 'Relevant company news', types: ['performance_change', 'industry_development'] },
];

function SignalItem({ s, asOf }: { s: CompanySignal; asOf: string }) {
  return (
    <li className="py-2">
      <p className="text-[13px] text-ink">{s.title}</p>
      <p className="mt-0.5 text-[11px] text-ink-3">{fmtDate(s.event_date)} · {s.source_name} · {fmtRelative(s.detected_at, asOf)}</p>
    </li>
  );
}

export default function CompanyDetailPage() {
  const { id = '' } = useParams();
  const market = useMarket();
  const [tab, setTab] = useState<'all' | 'company_event' | 'workforce'>('all');

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  const m = market.data!;
  const row = m.companyRowById.get(id);
  if (!row) return <EmptyState title="Company not found" action={<Link className="text-[13px] text-brand hover:underline" to="/companies">Back to companies</Link>} />;
  const { company: c, signals, index, professionals } = row;
  const timeline = signals.filter((s) => tab === 'all' || s.category === tab);
  const hc = c.headcount_change_12m_pct;
  const ranked = [...professionals].sort((a, b) => (b.prediction?.score ?? -1) - (a.prediction?.score ?? -1));

  return (
    <div>
      <Link to="/companies" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink"><ArrowLeft className="size-3" /> Company Intelligence</Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><h1 className="text-xl font-semibold tracking-tight">{c.name}</h1>{c.is_synthetic && <SyntheticTag />}</div>
          <p className="mt-1 text-[13px] text-ink-2">{c.description}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-ink-3">
            <span>{c.industry}</span><span>{c.location}, {c.country}</span><span>{c.size_band} employees{c.employee_count ? ` (≈${c.employee_count})` : ''}</span>
            {c.founded_year && <span>Founded {c.founded_year}</span>}
            {c.website && <a href={c.website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-brand hover:underline">{c.website.replace(/^https?:\/\//, '')}<ExternalLink className="size-3" /></a>}
          </p>
        </div>
        <MonitorButton companyId={c.id} size="md" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Workforce signal index" value={<span className="flex items-center gap-2">{index.index}<LikelihoodBadge band={index.band} title="Workforce signal index band" /></span>} sub="documented disruption, last 12 months" />
        <StatTile label="Signals (12 months)" value={index.signalCount12m} sub={index.latestSignalAt ? `latest ${fmtDate(index.latestSignalAt)}` : 'none recorded'} />
        <StatTile label="Headcount change (12 months)" value={hc === null ? '—' : `${hc > 0 ? '+' : ''}${hc}%`} sub={hc === null ? 'Not available from current sources' : 'reported workforce data'} />
        <StatTile label="Tracked professionals" value={professionals.length} sub={`${professionals.filter((p) => p.prediction && p.prediction.likelihood_band !== 'low').length} with emerging or elevated estimates`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Historical signal timeline" description="All recorded company events and workforce signals, newest first" />
            <div className="px-4 pt-2">
              <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All', count: signals.length }, { value: 'company_event', label: 'Company events', count: signals.filter((s) => s.category === 'company_event').length }, { value: 'workforce', label: 'Workforce', count: signals.filter((s) => s.category === 'workforce').length }]} />
            </div>
            {timeline.length ? (
              <ol className="relative mx-4 my-4 space-y-4 border-l border-line pl-5">
                {timeline.map((s) => {
                  const driver = index.drivers.find((d) => d.signal.id === s.id);
                  return (
                    <li key={s.id} className="relative">
                      <span className={cn('absolute top-1.5 -left-[25px] size-2 rounded-full ring-2 ring-surface', s.direction === 'negative' ? 'bg-bad' : s.direction === 'positive' ? 'bg-good' : 'bg-ink-3')} aria-hidden />
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-3">
                        <span className="font-medium uppercase tracking-wide">{signalLabel(s.signal_type)}</span>
                        <span>· {fmtDate(s.event_date)}</span>
                        <Badge tone={s.evidence_confidence === 'low' ? 'bad' : 'neutral'}>{s.evidence_confidence} confidence</Badge>
                        {driver && <span className="tabular" title="Points contributed to the workforce signal index">{driver.points > 0 ? '+' : ''}{driver.points.toFixed(1)} pts</span>}
                      </div>
                      <p className="mt-0.5 text-[13px] font-medium text-ink">{s.title}</p>
                      <p className="text-xs text-ink-2">{s.summary}</p>
                      <p className="mt-0.5 text-[11px] text-ink-3">
                        Source: {s.source_name}{s.source_url && <> · <a className="text-brand hover:underline" href={s.source_url} target="_blank" rel="noreferrer noopener">link</a></>} · detected {fmtDate(s.detected_at)}
                        {s.affected_functions?.length ? ` · affects ${s.affected_functions.join(', ')}` : ' · company-wide'}
                      </p>
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyState title="No signals recorded" />}
          </Card>

          <Card>
            <CardHeader title="Professionals at this company" description="Ranked by estimated mobility likelihood" />
            {ranked.length ? (
              <>
                <Table>
                  <thead><tr><Th>Professional</Th><Th>Function</Th><Th>Mobility likelihood</Th><Th>Window</Th><Th>Confidence</Th></tr></thead>
                  <tbody>
                    {ranked.map((r) => (
                      <tr key={r.professional.id}>
                        <Td><ProfessionalCell p={r.professional} sub={r.professional.current_title} /></Td>
                        <Td className="text-ink-2">{r.professional.job_function}</Td>
                        <Td>{r.prediction && <LikelihoodBadge band={r.prediction.likelihood_band} score={r.prediction.score} />}</Td>
                        <Td>{r.prediction && <WindowBadge window={r.prediction.forecast_window} />}</Td>
                        <Td>{r.prediction && <ConfidencePill level={r.prediction.confidence} />}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <div className="px-4 py-2.5"><EstimateNote /></div>
              </>
            ) : <EmptyState title="No tracked professionals at this company" />}
          </Card>
        </div>

        <div className="space-y-4">
          {GROUPS.map((g) => {
            const items = signals.filter((s) => g.types.includes(s.signal_type));
            return (
              <Card key={g.title} className="p-4">
                <SectionTitle aside={<span className="tabular text-xs text-ink-3">{items.length}</span>}>{g.title}</SectionTitle>
                {items.length ? <ul className="divide-y divide-line">{items.slice(0, 4).map((s) => <SignalItem key={s.id} s={s} asOf={m.asOf} />)}</ul> : <p className="text-xs text-ink-3">None recorded.</p>}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
