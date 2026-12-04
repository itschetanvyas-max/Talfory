import { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAudit, useJobs, useMarket, useMonitored, useOutcomes, useTalentLists } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Button, Card, ErrorState, FilterSelect, PageHeader, PageSkeleton, cn, useToast } from '@/components/ui';
import { downloadCsv } from '@/lib/csv';
import { useUrlState } from '@/lib/useUrlState';
import { fmtDate } from '@/lib/format';
import { buildReport, REPORT_TYPES, type ReportKind } from './builders';
import { reportToCsv, type ReportDocument } from './document';

const KEYS = ['type', 'fn', 'location', 'list', 'job'] as const;

export default function ReportsPage() {
  const market = useMarket();
  const lists = useTalentLists();
  const jobs = useJobs();
  const outcomes = useOutcomes();
  const monitored = useMonitored();
  const { session, can } = useData();
  const audit = useAudit();
  const toast = useToast();
  const url = useUrlState(KEYS);
  const f = url.values;
  const kind = (REPORT_TYPES.some((t) => t.value === f.type) ? f.type : 'market') as ReportKind;

  const loading = market.isLoading || lists.isLoading || jobs.isLoading || outcomes.isLoading || monitored.isLoading;
  const error = market.error ?? lists.error ?? jobs.error ?? outcomes.error ?? monitored.error;
  const doc = useMemo(() => {
    if (loading || error || !market.data) return null;
    return buildReport(
      { market: market.data, lists: lists.data!.lists, listMembers: lists.data!.members, jobs: jobs.data!, outcomes: outcomes.data!, monitoredIds: monitored.data!, organisationName: session?.organisation.name ?? 'Organisation' },
      { kind, fn: f.fn, location: f.location, listId: f.list, jobId: f.job },
    );
  }, [loading, error, market.data, lists.data, jobs.data, outcomes.data, monitored.data, session, kind, f.fn, f.location, f.list, f.job]);

  if (loading) return <PageSkeleton />;
  if (error) return <ErrorState error={error} />;
  const m = market.data!;
  const usesScope = ['market', 'mobility', 'forecast'].includes(kind);

  const onCsv = () => {
    downloadCsv(`report-${kind}-${new Date().toISOString().slice(0, 10)}.csv`, reportToCsv(doc!));
    void audit('export.csv', { type: 'report', id: null }, { kind });
    toast('Report exported as CSV');
  };
  const onPrint = () => {
    void audit('export.print', { type: 'report', id: null }, { kind });
    window.print();
  };

  return (
    <div>
      <div>
        <PageHeader
          title="Reports"
          description="Choose a report, set its scope, then export it as CSV or print / save it as PDF. Every report carries the synthetic-data and estimate disclaimers."
          actions={can('export') && (
            <div className="flex gap-2">
              <Button onClick={onCsv}><Download className="size-3.5" /> Export CSV</Button>
              <Button variant="primary" onClick={onPrint}><Printer className="size-3.5" /> Print / Save as PDF</Button>
            </div>
          )}
        />
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <nav aria-label="Report types" className="space-y-1">
            {REPORT_TYPES.map((t) => (
              <button
                key={t.value}
                onClick={() => url.set({ type: t.value })}
                aria-current={kind === t.value ? 'page' : undefined}
                className={cn('w-full rounded-md border px-3 py-2 text-left transition-colors', kind === t.value ? 'border-ink bg-surface shadow-sm' : 'border-transparent hover:bg-surface')}
              >
                <span className="block text-[13px] font-medium">{t.label}</span>
                <span className="block text-xs text-ink-3">{t.description}</span>
              </button>
            ))}
          </nav>
          <div>
            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(usesScope || kind === 'companies') && <FilterSelect label="Location" value={f.location} onChange={(v) => url.set({ location: v })} options={m.options.locations.map((x) => ({ value: x, label: x }))} />}
              {usesScope && <FilterSelect label="Job function" value={f.fn} onChange={(v) => url.set({ fn: v })} options={m.options.functions.map((x) => ({ value: x, label: x }))} />}
              {kind === 'shortlist' && <FilterSelect label="Talent list" value={f.list || lists.data!.lists[0]?.id || ''} onChange={(v) => url.set({ list: v })} allLabel="Choose a list" options={lists.data!.lists.map((l) => ({ value: l.id, label: l.name }))} />}
              {kind === 'matching' && <FilterSelect label="Job" value={f.job || jobs.data![0]?.id || ''} onChange={(v) => url.set({ job: v })} allLabel="Choose a job" options={jobs.data!.map((j) => ({ value: j.id, label: j.title }))} />}
            </div>
            {doc && <ReportView doc={doc} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Screen and print rendering of a ReportDocument. */
export function ReportView({ doc }: { doc: ReportDocument }) {
  return (
    <Card className="report-doc p-6 print:border-0 print:p-0 print:shadow-none">
      <header className="border-b border-line pb-4">
        <p className="text-[11px] font-medium tracking-wide text-ink-3 uppercase">{doc.subtitle}</p>
        <h2 className="mt-1 text-lg font-semibold">{doc.title}</h2>
        <p className="mt-1 text-xs text-ink-2">Generated {fmtDate(doc.generatedAt)} · {doc.scope.join(' · ')}</p>
      </header>
      {doc.sections.map((s) => (
        <section key={s.heading} className="mt-5 break-inside-avoid-page">
          <h3 className="text-[13px] font-semibold">{s.heading}</h3>
          {s.summary && <p className="mt-1 text-xs text-ink-2">{s.summary}</p>}
          {s.figures && (
            <dl className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
              {s.figures.map((x) => (
                <div key={x.label} className="rounded-md border border-line px-3 py-2">
                  <dt className="text-[11px] text-ink-3">{x.label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{x.value ?? '—'}</dd>
                  {x.note && <dd className="text-[11px] text-ink-3">{x.note}</dd>}
                </div>
              ))}
            </dl>
          )}
          {s.table && s.table.rows.length > 0 && (
            <div className="mt-2 overflow-x-auto rounded-md border border-line print:overflow-visible">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas text-ink-2"><tr>{s.table.head.map((h) => <th key={h} scope="col" className="px-2.5 py-1.5 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
                <tbody>{s.table.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={cn('px-2.5 py-1.5', typeof c === 'number' && 'tabular-nums')}>{c ?? '—'}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          {(!s.table || s.table.rows.length === 0) && s.empty && <p className="mt-2 rounded-md border border-dashed border-line px-3 py-3 text-xs text-ink-3">{s.empty}</p>}
        </section>
      ))}
      <footer className="mt-6 border-t border-line pt-3">
        <p className="text-[11px] font-medium text-ink-2">Methodology and responsible use</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-ink-3">{doc.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </footer>
    </Card>
  );
}
