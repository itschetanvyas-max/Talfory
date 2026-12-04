import { useMemo, useState } from 'react';
import { Download, ListPlus, Search, SlidersHorizontal } from 'lucide-react';
import { useJobs, useMarket } from '@/data/hooks';
import { matchProfessional } from '@/engine/matcher';
import { useData } from '@/app/DataContext';
import { useUrlState } from '@/lib/useUrlState';
import {
  Button,
  Card,
  ConfidencePill,
  EmptyState,
  ErrorState,
  FilterSelect,
  Input,
  LikelihoodBadge,
  PageHeader,
  PageSkeleton,
  SortTh,
  Table,
  Td,
  Th,
  WindowBadge,
  useToast,
} from '@/components/ui';
import { EstimateNote, ProfessionalCell } from '@/components/shared';
import { fmtDate, fmtRelative, SENIORITY_LABEL, signalLabel } from '@/lib/format';
import type { Seniority } from '@/data/types';
import { applyTalentFilters, sortTalent, TALENT_FILTER_KEYS, type SortKey } from './filter';
import { AddToListModal, SaveButton, exportTalentCsv } from './listTools';

const PAGE_SIZE = 25;

export default function TalentDiscoveryPage() {
  const market = useMarket();
  const { can, provider } = useData();
  const toast = useToast();
  const url = useUrlState(TALENT_FILTER_KEYS);
  const f = url.values;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [listOpen, setListOpen] = useState(false);
  const [showMore, setShowMore] = useState(() => !!(f.fitJob || f.prev || f.minExp || f.maxExp || f.event || f.confidence || f.title));

  const sort = { key: (f.sort || 'score') as SortKey, dir: (f.dir || (f.sort && ['name', 'company', 'location'].includes(f.sort) ? 'asc' : 'desc')) as 'asc' | 'desc' };
  const jobs = useJobs();
  const fitJob = jobs.data?.find((j) => j.id === f.fitJob) ?? null;
  const fitById = useMemo(() => (fitJob && market.data ? new Map(market.data.rows.map((r) => [r.professional.id, matchProfessional(fitJob, r).fitScore])) : null), [fitJob, market.data]);
  const filtered = useMemo(() => {
    if (!market.data) return [];
    const rows = applyTalentFilters(market.data.rows, f);
    const minFit = Number(f.minFit || 0);
    return sortTalent(fitById ? rows.filter((r) => (fitById.get(r.professional.id) ?? 0) >= minFit) : rows, sort.key, sort.dir);
  }, [market.data, f, sort.key, sort.dir, fitById]);
  const page = Math.max(1, Number(f.page) || 1);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  const m = market.data!;
  const o = m.options;
  const allPrev = [...new Set(m.rows.flatMap((r) => r.previousEmployers))].sort();

  const onSort = (key: SortKey) => {
    const dir = sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : ['name', 'company', 'location'].includes(key) ? 'asc' : 'desc';
    url.set({ sort: key, dir });
  };
  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.professional.id));

  const onExport = async () => {
    const rows = selected.size ? filtered.filter((r) => selected.has(r.professional.id)) : filtered;
    exportTalentCsv(rows, `talent-discovery-${new Date().toISOString().slice(0, 10)}.csv`, provider.mode === 'demo');
    await provider.recordAudit('export.talent_csv', { type: 'talent_search' }, { rows: rows.length, filters: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
    toast(`Exported ${rows.length} professionals to CSV`);
  };

  return (
    <div>
      <PageHeader
        title="Talent Discovery"
        description="Search professionals and their estimated mobility outlook. Filters are saved in the page link, so you can bookmark or share a search."
        actions={
          <>
            {can('lists.edit') && (
              <Button onClick={() => setListOpen(true)} disabled={!selected.size}>
                <ListPlus className="size-3.5" /> Add to list{selected.size ? ` (${selected.size})` : ''}
              </Button>
            )}
            {can('export') ? (
              <Button variant="primary" onClick={onExport} disabled={!filtered.length}>
                <Download className="size-3.5" /> Export {selected.size ? `${selected.size} selected` : `${filtered.length} results`}
              </Button>
            ) : (
              <span className="text-xs text-ink-3" title="Your role does not include export">Export not permitted for your role</span>
            )}
          </>
        }
      />

      <div className="mb-4 rounded-lg border border-line bg-surface p-3 shadow-card">
        <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-4 xl:grid-cols-8">
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Search</span>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-ink-3" />
              <Input aria-label="Search" className="pl-8" placeholder="Name, title, company or skill" value={f.q} onChange={(e) => url.set({ q: e.target.value })} />
            </div>
          </label>
          <FilterSelect label="Skill" value={f.skill} onChange={(v) => url.set({ skill: v })} allLabel="Any" options={o.skills.map((x) => ({ value: x, label: x }))} />
          <FilterSelect label="Job function" value={f.fn} onChange={(v) => url.set({ fn: v })} options={o.functions.map((x) => ({ value: x, label: x }))} />
          <FilterSelect label="Seniority" value={f.seniority} onChange={(v) => url.set({ seniority: v })} options={o.seniorities.map((x) => ({ value: x, label: SENIORITY_LABEL[x as Seniority] }))} />
          <FilterSelect label="Location" value={f.location} onChange={(v) => url.set({ location: v })} options={o.locations.map((x) => ({ value: x, label: x }))} />
          <FilterSelect label="Mobility likelihood" value={f.likelihood} onChange={(v) => url.set({ likelihood: v })} allLabel="Any" options={[{ value: 'high', label: 'Elevated only' }, { value: 'emerging', label: 'Emerging or elevated' }, { value: 'low', label: 'Low' }]} />
          <FilterSelect label="Forecast window" value={f.window} onChange={(v) => url.set({ window: v })} allLabel="Any" options={[{ value: '30', label: 'Within 30 days' }, { value: '60', label: 'Within 60 days' }, { value: '90', label: 'Within 90 days' }, { value: 'beyond_90', label: 'Beyond 90 days' }]} />
        </div>
        {showMore && (
          <div className="mt-3 grid grid-cols-2 items-end gap-3 border-t border-line pt-3 md:grid-cols-4 xl:grid-cols-8">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Job title contains</span>
              <Input aria-label="Job title contains" value={f.title} onChange={(e) => url.set({ title: e.target.value })} placeholder="e.g. engineer" />
            </label>
            <FilterSelect label="Industry" value={f.industry} onChange={(v) => url.set({ industry: v })} options={o.industries.map((x) => ({ value: x, label: x }))} />
            <FilterSelect label="Current employer" value={f.company} onChange={(v) => url.set({ company: v })} options={o.companies} />
            <FilterSelect label="Previous employer" value={f.prev} onChange={(v) => url.set({ prev: v })} allLabel="Any" options={allPrev.map((x) => ({ value: x, label: x }))} />
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Experience (years)</span>
              <div className="flex items-center gap-1.5">
                <Input aria-label="Minimum years" type="number" min={0} max={60} placeholder="Min" value={f.minExp} onChange={(e) => url.set({ minExp: e.target.value })} />
                <span className="text-ink-3">–</span>
                <Input aria-label="Maximum years" type="number" min={0} max={60} placeholder="Max" value={f.maxExp} onChange={(e) => url.set({ maxExp: e.target.value })} />
              </div>
            </label>
            <FilterSelect label="Company event (12 mo)" value={f.event} onChange={(v) => url.set({ event: v })} allLabel="Any" options={o.eventTypes.map((x) => ({ value: x, label: signalLabel(x) }))} />
            <FilterSelect label="Min. confidence" value={f.confidence} onChange={(v) => url.set({ confidence: v })} allLabel="Any" options={[{ value: 'medium', label: 'Medium or high' }, { value: 'high', label: 'High' }]} />
            <FilterSelect label="Role fit for job" value={f.fitJob} onChange={(v) => url.set({ fitJob: v, minFit: v ? f.minFit || '50' : '' })} allLabel="No job" options={(jobs.data ?? []).map((j) => ({ value: j.id, label: j.title }))} />
            {fitJob && <FilterSelect label="Min. role fit" value={f.minFit} onChange={(v) => url.set({ minFit: v })} allLabel="Any" options={['70', '60', '50', '40'].map((x) => ({ value: x, label: `${x}+` }))} />}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
          <span aria-live="polite"><strong className="text-ink">{filtered.length}</strong> of {m.rows.length} professionals{selected.size ? ` · ${selected.size} selected` : ''}</span>
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
              <SlidersHorizontal className="size-3.5" /> {showMore ? 'Fewer filters' : 'More filters'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { url.clear(); setSelected(new Set()); }} disabled={!url.active && !f.q}>Clear all</Button>
          </div>
        </div>
      </div>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState title="No professionals match these filters" description="Try removing a filter or broadening your search." action={<Button size="sm" onClick={url.clear}>Clear filters</Button>} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allVisibleSelected}
                      onChange={() => setSelected((s) => {
                        const n = new Set(s);
                        visible.forEach((r) => (allVisibleSelected ? n.delete(r.professional.id) : n.add(r.professional.id)));
                        return n;
                      })}
                    />
                  </Th>
                  <SortTh label="Professional" sortKey="name" sort={sort} onSort={onSort} />
                  <Th>Current role</Th>
                  <SortTh label="Company" sortKey="company" sort={sort} onSort={onSort} />
                  <SortTh label="Location" sortKey="location" sort={sort} onSort={onSort} />
                  <Th>Career signals</Th>
                  {fitById && <Th title="Role fit for the selected job. Separate from mobility likelihood.">Role fit</Th>}
                  <SortTh label="Likelihood" sortKey="score" sort={sort} onSort={onSort} />
                  <SortTh label="Window" sortKey="window" sort={sort} onSort={onSort} />
                  <SortTh label="Confidence" sortKey="confidence" sort={sort} onSort={onSort} />
                  <SortTh label="Updated" sortKey="updated" sort={sort} onSort={onSort} />
                  <Th className="w-8"><span className="sr-only">Save</span></Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.professional.id} className="hover:bg-canvas/60">
                    <Td><input type="checkbox" aria-label={`Select ${r.professional.full_name}`} checked={selected.has(r.professional.id)} onChange={() => toggle(r.professional.id)} /></Td>
                    <Td className="min-w-48"><ProfessionalCell p={r.professional} sub={`${SENIORITY_LABEL[r.professional.seniority]} · ${r.professional.years_experience} yrs`} /></Td>
                    <Td className="max-w-44 truncate" title={r.professional.current_title}>{r.professional.current_title}</Td>
                    <Td className="whitespace-nowrap">{r.company?.name ?? '—'}</Td>
                    <Td className="whitespace-nowrap text-ink-2">{r.professional.location}</Td>
                    <Td className="max-w-48 text-xs text-ink-2" title={r.keySignals.join(' · ')}>
                      {r.keySignals.length ? <span className="line-clamp-2">{r.keySignals.join(' · ')}</span> : <span className="text-ink-3">None detected</span>}
                    </Td>
                    {fitById && <Td className="tabular-nums text-xs">{fitById.get(r.professional.id)}</Td>}
                    <Td>{r.prediction ? <LikelihoodBadge band={r.prediction.likelihood_band} score={r.prediction.score} /> : <span className="text-xs text-ink-3">Not assessed</span>}</Td>
                    <Td>{r.prediction && <WindowBadge window={r.prediction.forecast_window} />}</Td>
                    <Td>{r.prediction && <ConfidencePill level={r.prediction.confidence} />}</Td>
                    <Td className="whitespace-nowrap text-xs text-ink-2" title={fmtDate(r.prediction?.assessed_at)}>{fmtRelative(r.prediction?.assessed_at ?? r.professional.last_updated_at, m.asOf)}</Td>
                    <Td><SaveButton professionalId={r.professional.id} compact /></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <EstimateNote className="max-w-2xl" />
              <nav className="flex items-center gap-2 text-xs text-ink-2" aria-label="Pagination">
                <Button size="sm" disabled={page <= 1} onClick={() => url.set({ page: String(page - 1) })}>Previous</Button>
                <span className="tabular">Page {page} of {pages}</span>
                <Button size="sm" disabled={page >= pages} onClick={() => url.set({ page: String(page + 1) })}>Next</Button>
              </nav>
            </div>
          </>
        )}
      </Card>

      <AddToListModal open={listOpen} onClose={() => setListOpen(false)} professionalIds={[...selected]} />
    </div>
  );
}
