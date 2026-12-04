import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Building2, Calendar, CircleHelp, Eye, FileWarning, ListPlus, MapPin, Sparkles } from 'lucide-react';
import { Delta, EvidenceTable } from './evidence';
import { useCorrectionMutation, useMarket } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfidencePill,
  EmptyState,
  ErrorState,
  Field,
  LikelihoodBadge,
  Modal,
  PageSkeleton,
  ScoreMeter,
  Select,
  SyntheticTag,
  Textarea,
  WINDOW_LABEL,
  WindowBadge,
  cn,
  useToast,
} from '@/components/ui';
import { Avatar, EstimateNote, SectionTitle } from '@/components/shared';
import { ChartFrame, SimpleTable } from '@/components/charts/ChartFrame';
import { ScoreHistoryChart } from '@/components/charts/charts';
import { fmtDate, fmtTenure, SENIORITY_LABEL } from '@/lib/format';
import { AddToListModal, SaveButton } from '@/features/talent/listTools';
import { ActivityTimeline, ReviewControl } from '@/features/feedback/ProfilePanels';

const correctionSchema = z.object({
  type: z.enum(['correction', 'deletion', 'access', 'objection']),
  details: z.string().trim().min(10, 'Please describe the request (at least 10 characters)').max(4000),
});

function CorrectionModal({ open, onClose, professionalId, name }: { open: boolean; onClose: () => void; professionalId: string; name: string }) {
  const mutation = useCorrectionMutation();
  const toast = useToast();
  const form = useForm<z.infer<typeof correctionSchema>>({ resolver: zodResolver(correctionSchema), defaultValues: { type: 'correction', details: '' } });
  const submit = form.handleSubmit(async (v) => {
    try {
      await mutation.mutateAsync({ professionalId, type: v.type, details: v.details });
      toast('Request logged for review');
      form.reset();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not submit request', 'error');
    }
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Data correction or deletion request"
      description={`Regarding ${name}. Requests are logged and reviewed by an organisation admin.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} loading={mutation.isPending}>Submit request</Button></>}
    >
      <form className="space-y-3" onSubmit={submit} noValidate>
        <Field label="Request type" htmlFor="req-type">
          <Select id="req-type" {...form.register('type')}>
            <option value="correction">Correct inaccurate information</option>
            <option value="deletion">Delete this person's data (erasure)</option>
            <option value="access">Data-subject access request</option>
            <option value="objection">Objection to processing / profiling</option>
          </Select>
        </Field>
        <Field label="Details" htmlFor="req-details" error={form.formState.errors.details?.message}>
          <Textarea id="req-details" rows={4} placeholder="What is incorrect, or who made the request and how it was verified…" {...form.register('details')} />
        </Field>
      </form>
    </Modal>
  );
}

export default function ProfilePage() {
  const { id = '' } = useParams();
  const market = useMarket();
  const { can, provider } = useData();
  const [listOpen, setListOpen] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);

  useEffect(() => {
    if (id) provider.recordAudit('professional.view', { type: 'professional', id });
  }, [id, provider]);

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} onRetry={() => market.refetch()} />;
  const m = market.data!;
  const row = m.rowById.get(id);
  if (!row) return <EmptyState title="Professional not found" description="The record may have been removed or you may not have access." action={<Link to="/talent" className="text-[13px] text-brand hover:underline">Back to Talent Discovery</Link>} />;

  const { professional: p, company, prediction: pred, previous, evidence, history } = row;
  const source = m.data.dataSources.find((d) => d.id === p.data_source_id);
  const observed = evidence.filter((e) => e.evidence_type === 'observed');
  const derived = evidence.filter((e) => e.evidence_type === 'derived');

  return (
    <div>
      <Link to="/talent" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink"><ArrowLeft className="size-3" /> Talent Discovery</Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Avatar name={p.full_name} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{p.full_name}</h1>
              {p.is_synthetic && <SyntheticTag />}
            </div>
            <p className="text-[13px] text-ink-2">{p.current_title}{company && <> at <Link className="text-brand hover:underline" to={`/companies/${company.id}`}>{company.name}</Link></>}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
              <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{p.location}, {p.country}</span>
              <span className="inline-flex items-center gap-1"><Building2 className="size-3" />{p.job_function} · {SENIORITY_LABEL[p.seniority]}</span>
              <span className="inline-flex items-center gap-1"><Calendar className="size-3" />{p.years_experience} years' experience</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <SaveButton professionalId={p.id} />
          {can('lists.edit') && <Button onClick={() => setListOpen(true)}><ListPlus className="size-3.5" /> Add to list</Button>}
          <Button variant="ghost" onClick={() => setReqOpen(true)}><FileWarning className="size-3.5" /> Request correction / deletion</Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {/* Predictive intelligence */}
          <Card>
            <CardHeader
              title="Predictive intelligence"
              description={pred ? `Assessed ${fmtDate(pred.assessed_at)} · model ${pred.model_version}` : 'No assessment yet'}
              actions={pred && <Badge tone="neutral" title="This value is generated by a model, not observed">Model estimate</Badge>}
            />
            {pred ? (
              <div className="p-4">
                <div className="grid gap-4 md:grid-cols-[1.3fr_repeat(3,1fr)]">
                  <div className="rounded-md border border-line p-3">
                    <p className="text-xs text-ink-2">Estimated mobility likelihood</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-2xl font-semibold tabular">{pred.score}</span>
                      <span className="text-xs text-ink-3">/ 100</span>
                      <LikelihoodBadge band={pred.likelihood_band} />
                    </div>
                    <div className="mt-1"><Delta now={pred.score} before={previous?.score} /></div>
                  </div>
                  {([['30', pred.outlook_30, previous?.outlook_30], ['60', pred.outlook_60, previous?.outlook_60], ['90', pred.outlook_90, previous?.outlook_90]] as const).map(([w, v, prev]) => (
                    <div key={w} className="rounded-md border border-line p-3">
                      <p className="text-xs text-ink-2">{w}-day outlook</p>
                      <ScoreMeter value={v} className="mt-2.5" label={`${w}-day outlook index ${v} of 100`} />
                      <p className="mt-1.5 text-[11px] text-ink-3 tabular">{prev !== undefined ? `previously ${prev}` : 'first assessment'}</p>
                    </div>
                  ))}
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
                  <div><dt className="text-ink-3">Forecast window</dt><dd className="mt-1"><WindowBadge window={pred.forecast_window} /></dd></div>
                  <div><dt className="text-ink-3">Confidence</dt><dd className="mt-1 flex items-center gap-1.5"><ConfidencePill level={pred.confidence} /><span className="tabular text-ink-3">{pred.confidence_score.toFixed(2)}</span></dd></div>
                  <div><dt className="text-ink-3">Data freshness</dt><dd className="mt-1 text-ink">{pred.data_freshness_days === null ? 'No dated evidence' : `Newest evidence ${pred.data_freshness_days} days old`}</dd></div>
                  </dl>
                <div className="mt-4 text-xs"><p className="mb-1 text-ink-3">Human review</p><ReviewControl prediction={pred} /></div>
                <p className="mt-4 rounded-md bg-canvas px-3 py-2.5 text-[13px] leading-relaxed text-ink-2"><Sparkles className="mr-1 inline size-3.5 text-ink-3" />{pred.explanation}</p>
                <EstimateNote className="mt-3" />
              </div>
            ) : (
              <EmptyState title="Not yet assessed" description="No prediction exists for this professional." />
            )}
          </Card>

          {/* Explainability */}
          <Card>
            <CardHeader title="Why this professional was identified" description="Every signal that contributed to the estimate, with its source and strength. Positive effects raise the estimate; negative effects lower it." />
            <EvidenceTable evidence={evidence} />
          </Card>

          <ActivityTimeline professionalId={p.id} professionalName={p.full_name} predictionId={pred?.id ?? null} />

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-4">
              <SectionTitle aside={<Eye className="size-3.5 text-ink-3" />}>Observed facts</SectionTitle>
              {observed.length ? (
                <ul className="space-y-2 text-xs text-ink-2">{observed.map((e) => <li key={e.id}>{e.evidence_summary} <span className="text-ink-3">({fmtDate(e.detected_at)})</span></li>)}</ul>
              ) : <p className="text-xs text-ink-3">No recorded company events affect this professional.</p>}
              {derived.length > 0 && (
                <>
                  <p className="mt-3 mb-1 text-[11px] font-medium text-ink-3">Derived from recorded history</p>
                  <ul className="space-y-2 text-xs text-ink-2">{derived.map((e) => <li key={e.id}>{e.evidence_summary}</li>)}</ul>
                </>
              )}
            </Card>
            <Card className="p-4">
              <SectionTitle aside={<Sparkles className="size-3.5 text-ink-3" />}>Model estimates</SectionTitle>
              {pred ? (
                <ul className="space-y-1.5 text-xs text-ink-2">
                  <li>Mobility likelihood index: <strong className="text-ink">{pred.score}/100</strong></li>
                  <li>Outlook 30 / 60 / 90 days: <strong className="text-ink tabular">{pred.outlook_30} / {pred.outlook_60} / {pred.outlook_90}</strong></li>
                  <li>Forecast window: <strong className="text-ink">{WINDOW_LABEL[pred.forecast_window]}</strong></li>
                  <li>Confidence: <strong className="text-ink">{pred.confidence}</strong></li>
                  <li className="pt-1 text-ink-3">Generated by {pred.model_version}. Uncalibrated — not validated against hiring outcomes.</li>
                </ul>
              ) : <p className="text-xs text-ink-3">None.</p>}
            </Card>
            <Card className="p-4">
              <SectionTitle aside={<CircleHelp className="size-3.5 text-ink-3" />}>Missing information</SectionTitle>
              {pred?.missing_information.length ? (
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-ink-2">{pred.missing_information.map((x) => <li key={x}>{x}</li>)}</ul>
              ) : <p className="text-xs text-ink-3">Nothing flagged.</p>}
              <p className="mt-3 text-[11px] text-ink-3">Gaps are never filled with invented data — they lower confidence instead.</p>
            </Card>
          </div>

          <ChartFrame
            title="Assessment history"
            description="Mobility index at each assessment (dashed lines: band thresholds)"
            table={<SimpleTable head={['Assessed', 'Index', 'Band', 'Window', 'Confidence']} rows={history.map((h) => [fmtDate(h.assessed_at), h.score, h.likelihood_band, WINDOW_LABEL[h.forecast_window], h.confidence])} />}
            height={200}
          >
            <ScoreHistoryChart data={history.map((h) => ({ date: h.assessed_at.slice(0, 10), score: h.score, confidence: h.confidence }))} />
          </ChartFrame>
        </div>

        {/* Right column: professional information */}
        <div className="space-y-4">
          <Card className="p-4">
            <SectionTitle>Professional summary</SectionTitle>
            <p className="text-[13px] leading-relaxed text-ink-2">{p.summary ?? <span className="text-ink-3">No summary recorded.</span>}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-ink-3">Industry</dt><dd>{p.industry}</dd></div>
              <div><dt className="text-ink-3">In current role since</dt><dd>{fmtDate(p.current_role_start)}</dd></div>
            </dl>
          </Card>

          <Card className="p-4">
            <SectionTitle>Skills</SectionTitle>
            {row.skills.length ? (
              <div className="flex flex-wrap gap-1.5">{row.skills.map((s) => <Link key={s} to={`/talent?skill=${encodeURIComponent(s)}`} className="rounded bg-canvas px-2 py-0.5 text-xs text-ink-2 ring-1 ring-line hover:text-brand">{s}</Link>)}</div>
            ) : <p className="text-xs text-ink-3">No skills recorded.</p>}
          </Card>

          <Card className="p-4">
            <SectionTitle>Career history</SectionTitle>
            <ol className="relative space-y-3 border-l border-line pl-4">
              {row.experience.map((e) => (
                <li key={e.id} className="relative">
                  <span className={cn('absolute top-1.5 -left-[21px] size-2 rounded-full ring-2 ring-surface', e.is_current ? 'bg-brand' : 'bg-line-strong')} />
                  <p className="text-[13px] font-medium">{e.title}</p>
                  <p className="text-xs text-ink-2">{e.company_id ? <Link className="hover:text-brand hover:underline" to={`/companies/${e.company_id}`}>{e.company_name}</Link> : e.company_name}</p>
                  <p className="text-[11px] text-ink-3">{fmtDate(e.start_date)} – {e.end_date ? fmtDate(e.end_date) : 'present'} · {fmtTenure(e.start_date, e.end_date, m.asOf)}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="p-4">
            <SectionTitle>Public professional information</SectionTitle>
            {row.publicSignals.length ? (
              <ul className="space-y-2 text-xs text-ink-2">{row.publicSignals.map((s) => <li key={s.id}>{s.summary}<br /><span className="text-ink-3">{s.source_name} · {fmtDate(s.detected_at)}</span></li>)}</ul>
            ) : <p className="text-xs text-ink-3">None recorded.</p>}
          </Card>

          <Card className="p-4">
            <SectionTitle>Data provenance</SectionTitle>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-ink-3">Source</dt><dd>{source?.name ?? 'Unknown'}</dd></div>
              <div><dt className="text-ink-3">Permitted usage</dt><dd className="text-ink-2">{source?.permitted_usage ?? '—'}</dd></div>
              <div><dt className="text-ink-3">Legal basis</dt><dd className="text-ink-2">{source?.legal_basis ?? 'Not recorded'}</dd></div>
              <div><dt className="text-ink-3">Record last updated</dt><dd>{fmtDate(p.last_updated_at)}</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <AddToListModal open={listOpen} onClose={() => setListOpen(false)} professionalIds={[p.id]} />
      <CorrectionModal open={reqOpen} onClose={() => setReqOpen(false)} professionalId={p.id} name={p.full_name} />
    </div>
  );
}
