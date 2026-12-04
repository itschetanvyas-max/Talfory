/** Pure report builders: (data, parameters) → ReportDocument. Unit-tested. */
import type { Job, PredictionOutcome, TalentList, TalentListMember } from '@/data/types';
import type { MarketIndex, TalentRow } from '@/lib/selectors';
import { BAND_LABEL, WINDOW_LABEL } from '@/components/ui/Badge';
import { fmtDate, SENIORITY_LABEL, signalLabel, daysAgo } from '@/lib/format';
import { computeDashboard } from '@/features/dashboard/metrics';
import { computeForecast } from '@/features/forecasting/forecast';
import { MATCHER_VERSION, rankMatches } from '@/engine/matcher';
import { computePerformance, MIN_SAMPLE, OUTCOME_LABEL } from '@/lib/outcomes';
import type { ReportDocument, ReportSection } from './document';

export const REPORT_TYPES = [
  { value: 'market', label: 'Talent market insights', description: 'Headline figures, opportunities by function, most active companies.' },
  { value: 'mobility', label: 'Mobility trends', description: 'How estimated likelihood has changed across assessments.' },
  { value: 'companies', label: 'Company intelligence', description: 'Workforce signal index and recent events for each company.' },
  { value: 'forecast', label: 'Forecast distribution', description: '30/60/90-day forecast windows and the highest outlooks.' },
  { value: 'shortlist', label: 'Talent shortlist', description: 'The professionals in one of your talent lists.' },
  { value: 'matching', label: 'Role matching results', description: 'Ranked role fit for one job, with mobility shown separately.' },
  { value: 'performance', label: 'Prediction performance', description: 'Recorded recruitment outcomes compared with estimates.' },
] as const;
export type ReportKind = (typeof REPORT_TYPES)[number]['value'];

export interface ReportContext {
  market: MarketIndex;
  lists: TalentList[];
  listMembers: TalentListMember[];
  jobs: Job[];
  outcomes: PredictionOutcome[];
  monitoredIds: string[];
  organisationName: string;
  now?: string;
}
export interface ReportParams { kind: ReportKind; fn?: string; location?: string; listId?: string; jobId?: string }

const BASE_NOTES = [
  'Mobility likelihood is a probabilistic estimate from a transparent baseline rules model. It is not a confirmed intention to change employer.',
  'Estimates support human judgement and must not be used as automated employment decisions.',
  'No sensitive personal characteristics are used.',
];

const inScope = (r: TalentRow, p: ReportParams) => (!p.fn || r.professional.job_function === p.fn) && (!p.location || r.professional.location === p.location);
const scopeLines = (p: ReportParams) => [p.fn ? `Job function: ${p.fn}` : 'All job functions', p.location ? `Location: ${p.location}` : 'All locations'];

function talentTable(rows: TalentRow[]) {
  return {
    head: ['Name', 'Current role', 'Company', 'Location', 'Seniority', 'Likelihood (estimate)', 'Index', 'Window', 'Confidence'],
    rows: rows.map((r) => [
      r.professional.full_name, r.professional.current_title, r.company?.name ?? '—', r.professional.location, SENIORITY_LABEL[r.professional.seniority],
      r.prediction ? BAND_LABEL[r.prediction.likelihood_band] : 'Not assessed', r.prediction?.score ?? null,
      r.prediction ? WINDOW_LABEL[r.prediction.forecast_window] : '—', r.prediction?.confidence ?? '—',
    ]),
  };
}

export function buildReport(ctx: ReportContext, p: ReportParams): ReportDocument {
  const m = ctx.market;
  const synthetic = m.rows.some((r) => r.professional.is_synthetic);
  const type = REPORT_TYPES.find((t) => t.value === p.kind)!;
  const notes = [...(synthetic ? ['SYNTHETIC DEMO DATA. All people, companies and events are fictional.'] : []), ...BASE_NOTES];
  let scope = scopeLines(p);
  let sections: ReportSection[] = [];
  let title: string = type.label;

  switch (p.kind) {
    case 'market': {
      const d = computeDashboard(m, { fn: p.fn, geography: p.location, period: '90' }, ctx.monitoredIds);
      sections = [
        { heading: 'Headline figures', figures: [
          { label: 'Professionals tracked', value: d.kpis.professionalsTracked },
          { label: 'Elevated likelihood, medium+ confidence', value: d.kpis.highPriority },
          { label: 'Forecast within 90 days', value: d.kpis.upcomingWindows },
          { label: 'Company signals in last 30 days', value: d.kpis.emergingSignals },
          { label: 'Companies monitored', value: d.kpis.companiesMonitored },
        ] },
        { heading: 'Opportunities by job function', summary: 'Professionals with elevated or emerging estimated likelihood.', table: { head: ['Job function', 'Elevated', 'Emerging'], rows: d.byFunction.map((x) => [x.fn, x.elevated, x.emerging]) }, empty: 'No opportunities in scope.' },
        { heading: 'Most active companies (last 180 days)', table: { head: ['Company', 'Signals', 'Workforce signal index'], rows: d.topCompanies.map((c) => [c.name, c.count, c.indexScore]) }, empty: 'No company signals in scope.' },
        { heading: 'Highest-priority professionals', table: talentTable(d.topOpportunities), empty: 'No elevated, medium-or-high confidence estimates in scope.' },
      ];
      break;
    }
    case 'mobility': {
      const d = computeDashboard(m, { fn: p.fn, geography: p.location, period: '90' }, ctx.monitoredIds);
      const rows = m.rows.filter((r) => inScope(r, p) && r.prediction && r.previous);
      const up = rows.filter((r) => r.prediction!.score > r.previous!.score).sort((a, b) => (b.prediction!.score - b.previous!.score) - (a.prediction!.score - a.previous!.score));
      sections = [
        { heading: 'Likelihood over time', summary: 'Number of professionals in each band at each assessment.', table: { head: ['Assessment', 'Elevated', 'Emerging', 'Assessed', 'Average index'], rows: d.trend.map((t) => [fmtDate(t.date), t.elevated, t.emerging, t.assessed, t.avgScore]) }, empty: 'No assessments in scope.' },
        { heading: 'Biggest increases since previous assessment', table: { head: ['Name', 'Company', 'Previous index', 'Current index', 'Change', 'Current likelihood'], rows: up.slice(0, 15).map((r) => [r.professional.full_name, r.company?.name ?? '—', r.previous!.score, r.prediction!.score, r.prediction!.score - r.previous!.score, BAND_LABEL[r.prediction!.likelihood_band]]) }, empty: 'No increases in scope.' },
      ];
      break;
    }
    case 'companies': {
      scope = [p.location ? `Location: ${p.location}` : 'All locations'];
      const cs = m.companies.filter((c) => !p.location || c.company.location === p.location).sort((a, b) => b.index.index - a.index.index);
      sections = [
        { heading: 'Workforce signal index by company', summary: 'Index 0–100 summarising recent company events weighted by type, size and recency. Higher means more events associated with workforce mobility.', table: { head: ['Company', 'Industry', 'Location', 'Index', 'Signals (12 months)', 'Headcount change (12m)', 'Latest signal', 'Monitored'], rows: cs.map((c) => [c.company.name, c.company.industry, c.company.location, c.index.index, c.index.signalCount12m, c.company.headcount_change_12m_pct == null ? 'Unknown' : `${c.company.headcount_change_12m_pct}%`, fmtDate(c.index.latestSignalAt), ctx.monitoredIds.includes(c.company.id) ? 'Yes' : 'No']) }, empty: 'No companies in scope.' },
        { heading: 'Recent company events (last 90 days)', table: { head: ['Date', 'Company', 'Event', 'Title', 'Confidence'], rows: m.signalsNewestFirst.filter((s) => daysAgo(s.detected_at, m.asOf) <= 90 && (!p.location || m.companyById.get(s.company_id)?.location === p.location)).map((s) => [fmtDate(s.event_date), m.companyById.get(s.company_id)?.name ?? '—', signalLabel(s.signal_type), s.title, s.evidence_confidence]) }, empty: 'No events in the last 90 days.' },
      ];
      break;
    }
    case 'forecast': {
      const d = computeForecast(m, { period: '90', fn: p.fn, location: p.location });
      sections = [
        { heading: 'Forecast window distribution', summary: 'Earliest horizon at which the outlook index reaches the threshold.', table: { head: ['Forecast window', 'Professionals'], rows: d.distribution.map((x) => [WINDOW_LABEL[x.window], x.count]) } },
        { heading: 'Average outlook over time', table: { head: ['Assessment', '30-day', '60-day', '90-day', 'Assessed'], rows: d.trend.map((t) => [fmtDate(t.date), t.o30, t.o60, t.o90, t.n]) }, empty: 'No assessments in scope.' },
        { heading: 'Highest 90-day outlooks', table: { head: ['Name', 'Company', '30-day', '60-day', '90-day', 'Window', 'Confidence'], rows: d.rows.slice(0, 20).map((r) => [r.professional.full_name, r.company?.name ?? '—', r.prediction!.outlook_30, r.prediction!.outlook_60, r.prediction!.outlook_90, WINDOW_LABEL[r.prediction!.forecast_window], r.prediction!.confidence]) }, empty: 'No professionals in scope.' },
      ];
      break;
    }
    case 'shortlist': {
      const list = ctx.lists.find((l) => l.id === p.listId) ?? ctx.lists[0];
      title = list ? `Talent shortlist: ${list.name}` : 'Talent shortlist';
      scope = [list ? `List: ${list.name}` : 'No list selected'];
      const ids = new Set(ctx.listMembers.filter((x) => x.list_id === list?.id).map((x) => x.professional_id));
      const rows = m.rows.filter((r) => ids.has(r.professional.id)).sort((a, b) => (b.prediction?.score ?? -1) - (a.prediction?.score ?? -1));
      sections = [
        { heading: 'Professionals', table: talentTable(rows), empty: 'This list is empty.' },
        { heading: 'Evidence summary', table: { head: ['Name', 'Key evidence', 'Explanation'], rows: rows.map((r) => [r.professional.full_name, r.keySignals.join('; ') || 'None', r.prediction?.explanation ?? 'Not assessed']) }, empty: 'This list is empty.' },
      ];
      break;
    }
    case 'matching': {
      const job = ctx.jobs.find((j) => j.id === p.jobId) ?? ctx.jobs[0];
      title = job ? `Role matching results: ${job.title}` : 'Role matching results';
      scope = job ? [`Job: ${job.title}`, `Required skills: ${job.required_skills.join(', ') || 'none'}`, `Matcher: ${MATCHER_VERSION}`] : ['No job selected'];
      const ranked = job ? rankMatches(job, m.rows).slice(0, 25) : [];
      notes.push('Role fit (how well a person matches the job) and mobility likelihood (how likely they may be open to a move) are separate estimates and are never combined.');
      sections = [
        { heading: 'Ranked by role fit', table: { head: ['Rank', 'Name', 'Current role', 'Role fit', 'Skills matched', 'Missing skills', 'Mobility likelihood (separate)', 'Window'], rows: ranked.map((x, i) => [i + 1, x.row.professional.full_name, x.row.professional.current_title, x.fitScore, `${x.matchedSkills.length}/${job!.required_skills.length}`, x.missingSkills.join(', ') || '—', x.row.prediction ? BAND_LABEL[x.row.prediction.likelihood_band] : 'Not assessed', x.row.prediction ? WINDOW_LABEL[x.row.prediction.forecast_window] : '—']) }, empty: 'No job available. Create one in Role Matching.' },
      ];
      break;
    }
    case 'performance': {
      scope = ['All recorded outcomes for your organisation'];
      const preds = new Map(m.allPredictions.map((x) => [x.id, x]));
      const perf = computePerformance(ctx.outcomes, preds);
      const counts = new Map<string, number>();
      for (const o of ctx.outcomes) counts.set(o.outcome, (counts.get(o.outcome) ?? 0) + 1);
      sections = [
        { heading: 'Outcomes recorded', summary: perf.sufficient ? undefined : `Not enough outcomes to measure performance yet. At least ${MIN_SAMPLE} outcomes per likelihood band are needed before rates are shown. Rates on small samples are misleading.`, figures: [
          { label: 'Total outcomes recorded', value: perf.total },
          { label: 'Moved within forecast window', value: perf.movedWithinWindow },
          { label: 'Moved after forecast window', value: perf.movedAfterWindow },
          { label: 'Elevated estimates with negative or no response', value: perf.falsePositives, note: 'Possible false positives' },
        ] },
        { heading: 'Outcomes by estimated likelihood', table: { head: ['Likelihood band', 'Outcomes', 'Positive', 'Negative', 'Positive rate'], rows: perf.rows.map((r) => [BAND_LABEL[r.band], r.outcomes, r.positive, r.negative, r.positiveRate === null ? `Insufficient data (< ${MIN_SAMPLE})` : `${Math.round(r.positiveRate * 100)}%`]) } },
        { heading: 'Outcome breakdown', table: { head: ['Outcome', 'Count'], rows: [...counts.entries()].map(([k, v]) => [OUTCOME_LABEL[k as keyof typeof OUTCOME_LABEL], v]) }, empty: 'No outcomes recorded yet. Record outcomes from a professional profile or a role-matching shortlist.' },
      ];
      notes.push('The model has not yet been validated against real outcomes. No accuracy figure is claimed.');
      break;
    }
  }

  return {
    kind: p.kind,
    title,
    subtitle: `${ctx.organisationName} · Predictive Talent Intelligence`,
    generatedAt: ctx.now ?? new Date().toISOString(),
    scope,
    notes,
    sections,
  };
}
