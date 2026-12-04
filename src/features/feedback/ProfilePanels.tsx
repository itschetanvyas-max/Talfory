import { useState } from 'react';
import { Flag, MessageSquarePlus, ShieldCheck } from 'lucide-react';
import { useActivities, useJobs, useMembers, useOutcomes, useReviewMutation, useReviews } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Badge, Button, Card, CardHeader, Field, Modal, Textarea, useToast } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { ACTIVITY_LABEL, OUTCOME_LABEL } from '@/lib/outcomes';
import type { Prediction, ReviewStatus } from '@/data/types';
import { FeedbackModal } from './FeedbackModal';

/** Latest human review of a prediction, with controls to review or flag it. */
export function ReviewControl({ prediction }: { prediction: Prediction }) {
  const reviews = useReviews();
  const members = useMembers();
  const { can } = useData();
  const mutation = useReviewMutation();
  const toast = useToast();
  const [mode, setMode] = useState<ReviewStatus | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const latest = (reviews.data ?? []).filter((r) => r.prediction_id === prediction.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const status = (latest?.status ?? prediction.review_status) as Prediction['review_status'];
  const reviewer = latest?.reviewed_by ? members.data?.find((x) => x.user_id === latest.reviewed_by)?.full_name : null;

  const submit = async () => {
    setError(null);
    if (mode === 'flagged' && note.trim().length < 5) return setError('Explain briefly why this estimate looks wrong.');
    try {
      await mutation.mutateAsync({ predictionId: prediction.id, status: mode!, note: note.trim() || null });
      toast(mode === 'flagged' ? 'Prediction flagged for attention' : 'Marked as reviewed');
      setMode(null);
      setNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save review');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={status === 'flagged' ? 'bad' : status === 'reviewed' ? 'good' : 'neutral'}>{status === 'unreviewed' ? 'Not yet reviewed' : status === 'flagged' ? 'Flagged' : 'Reviewed'}</Badge>
        {can('prediction.review') && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setMode('reviewed')}><ShieldCheck className="size-3.5" /> Mark reviewed</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode('flagged')}><Flag className="size-3.5" /> Flag</Button>
          </>
        )}
      </div>
      {latest && <p className="mt-1 text-[11px] text-ink-3">{reviewer ?? 'A team member'} · {fmtDate(latest.created_at)}{latest.note ? ` · “${latest.note}”` : ''}</p>}
      <Modal
        open={mode !== null}
        onClose={() => setMode(null)}
        title={mode === 'flagged' ? 'Flag this prediction' : 'Mark prediction as reviewed'}
        description={mode === 'flagged' ? 'Flag an estimate that looks wrong or relies on incorrect information. Flags are visible to your team and recorded in the audit log.' : 'Confirm a person has checked this estimate and its evidence.'}
        footer={<><Button variant="ghost" onClick={() => setMode(null)}>Cancel</Button><Button variant="primary" onClick={submit} loading={mutation.isPending}>{mode === 'flagged' ? 'Flag' : 'Mark reviewed'}</Button></>}
      >
        <Field label={mode === 'flagged' ? 'Reason' : 'Note (optional)'} htmlFor="review-note" error={error ?? undefined}>
          <Textarea id="review-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}

/** Recruitment activity and outcomes recorded for this professional by the organisation. */
export function ActivityTimeline({ professionalId, professionalName, predictionId }: { professionalId: string; professionalName: string; predictionId: string | null }) {
  const activities = useActivities();
  const outcomes = useOutcomes();
  const jobs = useJobs();
  const { can } = useData();
  const [open, setOpen] = useState(false);
  const mine = (activities.data ?? []).filter((a) => a.professional_id === professionalId).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const outcome = predictionId ? outcomes.data?.find((o) => o.prediction_id === predictionId) : undefined;

  return (
    <Card>
      <CardHeader
        title="Recruitment activity"
        description="What happened when your team acted on this estimate. Outcomes are used to back-test and calibrate the model."
        actions={can('feedback.record') && <Button size="sm" onClick={() => setOpen(true)}><MessageSquarePlus className="size-3.5" /> Record outcome</Button>}
      />
      <div className="p-4">
        {outcome && (
          <p className="mb-3 text-xs text-ink-2">Outcome against current prediction: <Badge tone="neutral">{OUTCOME_LABEL[outcome.outcome]}</Badge>{outcome.days_from_prediction != null && <span className="ml-1 text-ink-3">{outcome.days_from_prediction} days after assessment</span>}</p>
        )}
        {mine.length ? (
          <ol className="relative space-y-3 border-l border-line pl-4">
            {mine.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-line-strong ring-2 ring-surface" />
                <p className="text-[13px] font-medium">{ACTIVITY_LABEL[a.activity_type]}</p>
                <p className="text-[11px] text-ink-3">{fmtDate(a.occurred_at)}{a.job_id ? ` · ${jobs.data?.find((j) => j.id === a.job_id)?.title ?? 'Job'}` : ''}</p>
                {a.notes && <p className="mt-0.5 text-xs text-ink-2">{a.notes}</p>}
              </li>
            ))}
          </ol>
        ) : <p className="text-xs text-ink-3">No activity recorded yet.</p>}
      </div>
      <FeedbackModal open={open} onClose={() => setOpen(false)} professionalId={professionalId} professionalName={professionalName} predictionId={predictionId} />
    </Card>
  );
}
