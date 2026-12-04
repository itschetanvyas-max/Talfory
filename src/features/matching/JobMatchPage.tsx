import { Fragment, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronRight, Download, ListPlus, MessageSquarePlus, Save } from 'lucide-react';
import { useAudit, useJobMutations, useJobs, useMarket } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Badge, Button, Card, CardHeader, ConfidencePill, EmptyState, ErrorState, FilterSelect, LikelihoodBadge, PageHeader, PageSkeleton, ScoreMeter, Select, SyntheticTag, Table, Td, Th, WINDOW_LABEL, WindowBadge, useToast } from '@/components/ui';
import { BAND_LABEL } from '@/components/ui/Badge';
import { EstimateNote, ProfessionalCell } from '@/components/shared';
import { SENIORITY_LABEL } from '@/lib/format';
import { downloadCsv, toCsv } from '@/lib/csv';
import { useUrlState } from '@/lib/useUrlState';
import { FIT_WEIGHTS, MATCHER_VERSION, rankMatches } from '@/engine/matcher';
import { AddToListModal } from '@/features/talent/listTools';
import { FeedbackModal } from '@/features/feedback/FeedbackModal';
import type { Job } from '@/data/types';

const KEYS = ['minFit', 'likelihood', 'skills'] as const;
const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function JobMatchPage() {
  const { id } = useParams();
  const market = useMarket();
  const jobs = useJobs();
  const { can } = useData();
  const { setStatus, saveMatches } = useJobMutations();
  const audit = useAudit();
  const toast = useToast();
  const url = useUrlState(KEYS);
  const f = url.values;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);

  const job = jobs.data?.find((j) => j.id === id) ?? null;
  const ranked = useMemo(() => (job && market.data ? rankMatches(job, market.data.rows) : []), [job, market.data]);
  const minFit = Number(f.minFit || 40);
  const shown = useMemo(
    () => ranked.filter((m) =>
      m.fitScore >= minFit &&
      (!f.likelihood || m.row.prediction?.likelihood_band === f.likelihood || (f.likelihood === 'emerging_plus' && m.row.prediction && m.row.prediction.likelihood_band !== 'low')) &&
      (!f.skills || (f.skills === 'all' ? m.missingSkills.length === 0 : m.matchedSkills.length > 0))),
    [ranked, minFit, f.likelihood, f.skills],
  );

  if (market.isLoading || jobs.isLoading) return <PageSkeleton />;
  if (market.error || jobs.error) return <ErrorState error={(market.error ?? jobs.error)!} />;
  if (!job) return <EmptyState title="Job not found" description="It may have been removed." action={<Link to="/matching"><Button size="sm">Back to jobs</Button></Link>} />;

  const top = shown.slice(0, 25);
  const feedbackRow = feedbackFor ? market.data!.rowById.get(feedbackFor) : null;

  const onSave = async () => {
    try {
      await saveMatches.mutateAsync({
        jobId: job.id,
        matches: top.map((m) => ({
          professional_id: m.professionalId,
          fit_score: m.fitScore,
          skills_match: m.skills,
          experience_match: m.experience,
          location_match: m.location,
          explanation: m.explanation,
          matcher_version: MATCHER_VERSION,
          prediction_id: m.row.prediction?.id ?? null,
        })),
      });
      toast(`Saved ${top.length} matches to this job`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save', 'error');
    }
  };

  const onExport = () => {
    const csv = toCsv(top, [
      { header: 'Rank', value: (m) => top.indexOf(m) + 1 },
      { header: 'Name', value: (m) => m.row.professional.full_name },
      { header: 'Current role', value: (m) => m.row.professional.current_title },
      { header: 'Current company', value: (m) => m.row.company?.name },
      { header: 'Location', value: (m) => m.row.professional.location },
      { header: 'Role fit (0-100)', value: (m) => m.fitScore },
      { header: 'Skills match', value: (m) => pct(m.skills) },
      { header: 'Experience match', value: (m) => pct(m.experience) },
      { header: 'Seniority match', value: (m) => pct(m.seniority) },
      { header: 'Location match', value: (m) => pct(m.location) },
      { header: 'Missing skills', value: (m) => m.missingSkills.join('; ') },
      { header: 'Fit explanation', value: (m) => m.explanation },
      { header: 'Mobility likelihood (estimate, separate from fit)', value: (m) => (m.row.prediction ? BAND_LABEL[m.row.prediction.likelihood_band] : 'Not assessed') },
      { header: 'Forecast window', value: (m) => (m.row.prediction ? WINDOW_LABEL[m.row.prediction.forecast_window] : '') },
      { header: 'Confidence', value: (m) => m.row.prediction?.confidence },
    ], [
      job.is_synthetic || market.data!.rows.some((r) => r.professional.is_synthetic) ? 'SYNTHETIC DEMO DATA - all records are fictional.' : 'Confidential - authorised use only.',
      `Shortlist for: ${job.title}. Matcher ${MATCHER_VERSION}. Role fit and mobility likelihood are separate estimates.`,
      'A ranked shortlist supports human judgement. It is not an automated employment decision.',
      `Exported ${new Date().toISOString()}`,
    ]);
    downloadCsv(`shortlist-${job.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, csv);
    void audit('export.csv', { type: 'job', id: job.id }, { rows: top.length, kind: 'shortlist' });
    toast(`Exported ${top.length} rows`);
  };

  return (
    <div>
      <Link to="/matching" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink"><ArrowLeft className="size-3" /> Role Matching</Link>
      <PageHeader
        title={job.title}
        description="Ranked by role fit. Mobility likelihood is shown alongside as a separate estimate and does not change the ranking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {job.is_synthetic && <SyntheticTag />}
            {can('jobs.manage') ? (
              <div className="w-32"><Select aria-label="Job status" value={job.status} onChange={(e) => setStatus.mutate({ jobId: job.id, status: e.target.value as Job['status'] }, { onSuccess: () => toast(`Job marked ${e.target.value}`) })}>
                <option value="open">Open</option><option value="paused">Paused</option><option value="closed">Closed</option>
              </Select></div>
            ) : <Badge tone={job.status === 'open' ? 'good' : 'neutral'}>{job.status}</Badge>}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <p className="text-[11px] font-medium tracking-wide text-ink-3 uppercase">Requirements</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] md:grid-cols-3">
            <div><dt className="text-xs text-ink-3">Function</dt><dd>{job.job_function ?? 'Not specified'}</dd></div>
            <div><dt className="text-xs text-ink-3">Seniority</dt><dd>{job.seniority ? SENIORITY_LABEL[job.seniority] : 'Not specified'}</dd></div>
            <div><dt className="text-xs text-ink-3">Experience</dt><dd>{job.min_years_experience != null ? `${job.min_years_experience}+ years` : 'Not specified'}</dd></div>
            <div><dt className="text-xs text-ink-3">Location</dt><dd>{job.location ?? 'Not specified'}{job.remote_policy ? ` · ${job.remote_policy}` : ''}</dd></div>
            <div><dt className="text-xs text-ink-3">Industry</dt><dd>{job.industry ?? 'Not specified'}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-ink-3">Required skills</p>
          <div className="mt-1 flex flex-wrap gap-1.5">{job.required_skills.map((s) => <Badge key={s}>{s}</Badge>)}</div>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium tracking-wide text-ink-3 uppercase">How role fit is scored</p>
          <ul className="mt-2 space-y-1 text-xs text-ink-2">
            <li className="flex justify-between"><span>Required skills held</span><span className="tabular-nums">{pct(FIT_WEIGHTS.skills)}</span></li>
            <li className="flex justify-between"><span>Years of experience</span><span className="tabular-nums">{pct(FIT_WEIGHTS.experience)}</span></li>
            <li className="flex justify-between"><span>Seniority level</span><span className="tabular-nums">{pct(FIT_WEIGHTS.seniority)}</span></li>
            <li className="flex justify-between"><span>Location / work pattern</span><span className="tabular-nums">{pct(FIT_WEIGHTS.location)}</span></li>
            <li className="flex justify-between"><span>Industry & function background</span><span className="tabular-nums">{pct(FIT_WEIGHTS.background)}</span></li>
          </ul>
          <p className="mt-2 text-[11px] text-ink-3">Rules-based matcher {MATCHER_VERSION}. Uses professional facts only. Never uses age, gender, ethnicity or other sensitive characteristics.</p>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title={`Shortlist · ${shown.length} of ${ranked.length} professionals`}
          description={shown.length > 25 ? 'Showing the top 25. Raise the minimum fit to narrow the list.' : 'Expand a row for the fit explanation.'}
          actions={
            <div className="flex flex-wrap gap-2">
              {can('lists.edit') && <Button size="sm" onClick={() => setListOpen(true)} disabled={!top.length}><ListPlus className="size-3.5" /> Add to list</Button>}
              {can('jobs.manage') && <Button size="sm" onClick={onSave} loading={saveMatches.isPending} disabled={!top.length}><Save className="size-3.5" /> Save matches</Button>}
              {can('export') && <Button size="sm" onClick={onExport} disabled={!top.length}><Download className="size-3.5" /> Export CSV</Button>}
            </div>
          }
        />
        <div className="grid grid-cols-1 gap-3 border-b border-line px-4 py-3 sm:grid-cols-3">
          <FilterSelect label="Minimum role fit" value={f.minFit || '40'} onChange={(v) => url.set({ minFit: v || '0' })} allLabel="Any" options={[{ value: '70', label: '70+' }, { value: '60', label: '60+' }, { value: '50', label: '50+' }, { value: '40', label: '40+' }]} />
          <FilterSelect label="Mobility likelihood" value={f.likelihood} onChange={(v) => url.set({ likelihood: v })} allLabel="Any" options={[{ value: 'high', label: 'Elevated only' }, { value: 'emerging_plus', label: 'Emerging or elevated' }]} />
          <FilterSelect label="Skills" value={f.skills} onChange={(v) => url.set({ skills: v })} allLabel="Any" options={[{ value: 'some', label: 'At least one required skill' }, { value: 'all', label: 'All required skills' }]} />
        </div>
        {top.length ? (
          <Table>
            <thead>
              <tr>
                <Th className="w-6" />
                <Th>#</Th>
                <Th>Professional</Th>
                <Th>Role fit</Th>
                <Th>Skills</Th>
                <Th>Experience</Th>
                <Th>Location</Th>
                <Th title="Separate estimate. Does not affect the ranking.">Mobility likelihood</Th>
                <Th>Window</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {top.map((m, i) => {
                const p = m.row.professional;
                const pred = m.row.prediction;
                const open = expanded === p.id;
                return (
                  <Fragment key={p.id}>
                    <tr className="hover:bg-canvas/60">
                      <Td>
                        <button aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} fit explanation for ${p.full_name}`} className="text-ink-3" onClick={() => setExpanded(open ? null : p.id)}>
                          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </button>
                      </Td>
                      <Td className="text-xs text-ink-3 tabular-nums">{i + 1}</Td>
                      <Td><ProfessionalCell p={p} sub={`${p.current_title} · ${m.row.company?.name ?? '—'}`} /></Td>
                      <Td><ScoreMeter value={m.fitScore} /></Td>
                      <Td className="text-xs whitespace-nowrap tabular-nums">{m.matchedSkills.length}/{job.required_skills.length}</Td>
                      <Td className="text-xs whitespace-nowrap tabular-nums">{p.years_experience} yrs</Td>
                      <Td className="text-xs whitespace-nowrap text-ink-2">{p.location}</Td>
                      <Td>{pred ? <LikelihoodBadge band={pred.likelihood_band} /> : <span className="text-xs text-ink-3">Not assessed</span>}</Td>
                      <Td>{pred ? <WindowBadge window={pred.forecast_window} /> : '—'}</Td>
                      <Td>{can('feedback.record') && <Button size="sm" variant="ghost" aria-label={`Record outcome for ${p.full_name}`} onClick={() => setFeedbackFor(p.id)}><MessageSquarePlus className="size-3.5" /></Button>}</Td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={10} className="border-b border-line bg-canvas/50 px-4 py-3 text-xs">
                          <p className="text-ink"><span className="font-medium">Why this fit score:</span> {m.explanation}</p>
                          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-ink-2">
                            <span>Skills {pct(m.skills)}</span><span>Experience {pct(m.experience)}</span><span>Seniority {pct(m.seniority)}</span><span>Location {pct(m.location)}</span><span>Background {pct(m.background)}</span>
                          </div>
                          {m.missingSkills.length > 0 && <p className="mt-2 text-ink-2">Missing or not recorded: {m.missingSkills.join(', ')}</p>}
                          {pred && (
                            <p className="mt-2 text-ink-2">
                              <span className="font-medium text-ink">Mobility (separate estimate):</span> {pred.explanation} <span className="inline-block align-middle"><ConfidencePill level={pred.confidence} /></span>
                            </p>
                          )}
                          <Link to={`/talent/${p.id}`} className="mt-2 inline-block text-brand hover:underline">Open full profile →</Link>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </Table>
        ) : <EmptyState title="No professionals meet these criteria" description="Lower the minimum role fit or relax the filters." />}
        <div className="border-t border-line px-4 py-2.5"><EstimateNote /></div>
      </Card>

      <AddToListModal open={listOpen} onClose={() => setListOpen(false)} professionalIds={top.map((m) => m.professionalId)} />
      {feedbackRow && (
        <FeedbackModal
          open
          onClose={() => setFeedbackFor(null)}
          professionalId={feedbackRow.professional.id}
          professionalName={feedbackRow.professional.full_name}
          predictionId={feedbackRow.prediction?.id ?? null}
          defaultJobId={job.id}
        />
      )}
    </div>
  );
}
