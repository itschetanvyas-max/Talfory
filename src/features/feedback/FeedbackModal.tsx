import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useFeedbackMutation, useJobs } from '@/data/hooks';
import { ACTIVITY_TYPES } from '@/data/types';
import { Button, Field, Input, Modal, Select, Textarea, useToast } from '@/components/ui';
import { ACTIVITY_LABEL } from '@/lib/outcomes';

const today = () => new Date().toISOString().slice(0, 10);
const schema = z.object({
  type: z.enum(ACTIVITY_TYPES),
  jobId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date').refine((d) => d <= today(), 'The date cannot be in the future'),
  notes: z.string().max(2000, 'Keep notes under 2000 characters'),
});
type Values = z.infer<typeof schema>;

/**
 * Records what actually happened when a recruiter acted on a professional.
 * Linked to the prediction shown at the time, so outcomes can later be used
 * to back-test and calibrate the model.
 */
export function FeedbackModal({ open, onClose, professionalId, professionalName, predictionId, defaultJobId }: {
  open: boolean; onClose: () => void; professionalId: string; professionalName: string; predictionId: string | null; defaultJobId?: string;
}) {
  const jobs = useJobs();
  const mutation = useFeedbackMutation();
  const toast = useToast();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { type: 'contacted', jobId: defaultJobId ?? '', date: today(), notes: '' } });

  const submit = form.handleSubmit(async (v) => {
    try {
      await mutation.mutateAsync({
        professionalId,
        predictionId,
        jobId: v.jobId || null,
        type: v.type,
        notes: v.notes || null,
        // Midday UTC avoids time-zone edge cases when only a date is entered.
        occurredAt: v.date === today() ? new Date().toISOString() : `${v.date}T12:00:00.000Z`,
      });
      toast(`Recorded “${ACTIVITY_LABEL[v.type]}”`);
      form.reset({ type: 'contacted', jobId: defaultJobId ?? '', date: today(), notes: '' });
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not record feedback', 'error');
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record recruitment feedback"
      description={`${professionalName}. Linked to the current prediction so outcomes can improve the model.`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} loading={mutation.isPending}>Record</Button></>}
    >
      <form className="space-y-3" onSubmit={submit} noValidate>
        <Field label="What happened?" htmlFor="fb-type">
          <Select id="fb-type" {...form.register('type')}>
            {ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{ACTIVITY_LABEL[t]}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" htmlFor="fb-date" error={form.formState.errors.date?.message}>
            <Input id="fb-date" type="date" max={today()} {...form.register('date')} />
          </Field>
          <Field label="Related job (optional)" htmlFor="fb-job">
            <Select id="fb-job" {...form.register('jobId')}>
              <option value="">None</option>
              {jobs.data?.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Notes (optional)" htmlFor="fb-notes" error={form.formState.errors.notes?.message} hint="Record professional facts only. No sensitive personal information.">
          <Textarea id="fb-notes" rows={3} {...form.register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
