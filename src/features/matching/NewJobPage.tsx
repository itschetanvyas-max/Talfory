import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Wand2, X } from 'lucide-react';
import { useJobMutations, useMarket } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { SENIORITY_LEVELS, type JobInput } from '@/data/types';
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, PageHeader, PageSkeleton, Select, Tabs, Textarea, useToast } from '@/components/ui';
import { SENIORITY_LABEL } from '@/lib/format';
import { extractJob, type ExtractionResult } from '@/engine/jobParser';

const UK_LOCATIONS = ['London', 'Manchester', 'Edinburgh', 'Bristol', 'Cambridge', 'Leeds', 'Birmingham', 'Oxford', 'Glasgow', 'Belfast', 'Cardiff'];

const schema = z.object({
  title: z.string().trim().min(2, 'Enter a job title').max(200),
  description: z.string().max(8000),
  required_skills: z.array(z.string()).min(1, 'Add at least one required skill').max(20),
  min_years_experience: z.union([z.literal(''), z.coerce.number().int().min(0).max(40)]),
  seniority: z.string(),
  location: z.string(),
  remote_policy: z.string(),
  industry: z.string(),
  job_function: z.string(),
});
type FormIn = z.input<typeof schema>;
type FormOut = z.output<typeof schema>;

export default function NewJobPage() {
  const market = useMarket();
  const { create } = useJobMutations();
  const { can } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<'paste' | 'manual'>('paste');
  const [text, setText] = useState('');
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [skillInput, setSkillInput] = useState('');

  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', description: '', required_skills: [], min_years_experience: '', seniority: '', location: '', remote_policy: '', industry: '', job_function: '' },
  });
  const skills = form.watch('required_skills') as string[];

  if (market.isLoading) return <PageSkeleton />;
  if (market.error) return <ErrorState error={market.error} />;
  if (!can('jobs.manage')) return <ErrorState error={new Error('Your role cannot create jobs.')} />;
  const o = market.data!.options;
  const vocab = { skills: o.skills, locations: UK_LOCATIONS, industries: o.industries, functions: o.functions };

  const runExtraction = () => {
    if (text.trim().length < 30) return toast('Paste a fuller job description (at least a few sentences).', 'error');
    const r = extractJob(text, vocab);
    setExtraction(r);
    form.reset({
      title: r.job.title,
      description: r.job.description,
      required_skills: r.job.required_skills,
      min_years_experience: r.job.min_years_experience ?? '',
      seniority: r.job.seniority ?? '',
      location: r.job.location ?? '',
      remote_policy: r.job.remote_policy ?? '',
      industry: r.job.industry ?? '',
      job_function: r.job.job_function ?? '',
    });
  };

  const addSkill = (s: string) => {
    const v = s.trim();
    if (!v || skills.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    form.setValue('required_skills', [...skills, v], { shouldValidate: true });
    setSkillInput('');
  };

  const submit = form.handleSubmit(async (v) => {
    const input: JobInput = {
      title: v.title,
      description: v.description,
      required_skills: v.required_skills,
      min_years_experience: v.min_years_experience === '' ? null : v.min_years_experience,
      seniority: (v.seniority || null) as JobInput['seniority'],
      location: v.location || null,
      remote_policy: (v.remote_policy || null) as JobInput['remote_policy'],
      industry: v.industry || null,
      job_function: v.job_function || null,
      status: 'open',
    };
    try {
      const job = await create.mutateAsync(input);
      toast('Job created, shortlist generated');
      navigate(`/matching/${job.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create job', 'error');
    }
  });

  const showForm = mode === 'manual' || extraction;
  const err = form.formState.errors;

  return (
    <div className="max-w-4xl">
      <Link to="/matching" className="mb-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink"><ArrowLeft className="size-3" /> Role Matching</Link>
      <PageHeader title="New job" description="Paste a job description to extract its requirements, or enter them by hand. Always review extracted fields before saving." />
      <div className="mb-4"><Tabs value={mode} onChange={setMode} tabs={[{ value: 'paste', label: 'Paste job description' }, { value: 'manual', label: 'Create manually' }]} /></div>

      {mode === 'paste' && (
        <Card className="mb-4">
          <CardHeader title="Job description" description="Extraction uses transparent keyword rules in your browser. Nothing is sent to an external AI service." />
          <div className="space-y-3 p-4">
            <Textarea aria-label="Job description text" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Senior Backend Engineer\n\nWe are a London fintech… 5+ years with Go, PostgreSQL and AWS… Hybrid…'} />
            <Button variant="primary" onClick={runExtraction}><Wand2 className="size-3.5" /> Extract requirements</Button>
          </div>
        </Card>
      )}

      {extraction && mode === 'paste' && (
        <Card className="mb-4 p-4">
          <p className="text-[13px] font-medium">Extraction summary</p>
          <p className="mt-1 text-xs text-ink-2">Found {extraction.found.length} of {extraction.found.length + extraction.missing.length} fields. {extraction.missing.length ? 'Not found (fill in below if relevant):' : 'All fields found. Please still review them.'}</p>
          {extraction.missing.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{extraction.missing.map((m) => <Badge key={m} tone="warn">{m}</Badge>)}</div>}
          {extraction.otherRequirements.length > 0 && (
            <>
              <p className="mt-3 text-xs font-medium text-ink-2">Other requirements mentioned (not scored):</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-ink-2">{extraction.otherRequirements.map((r) => <li key={r}>{r}</li>)}</ul>
            </>
          )}
        </Card>
      )}

      {showForm && (
        <Card>
          <CardHeader title="Job requirements" />
          <form className="grid gap-3 p-4 md:grid-cols-2" onSubmit={submit} noValidate>
            <div className="md:col-span-2"><Field label="Job title" htmlFor="job-title" error={err.title?.message}><Input id="job-title" {...form.register('title')} /></Field></div>
            <div className="md:col-span-2">
              <Field label="Required skills" htmlFor="skill-input" error={err.required_skills?.message} hint="Choose from known skills or type your own and press Enter.">
                <div className="flex flex-wrap gap-1.5 pb-1.5">
                  {skills.map((s) => (
                    <span key={s} className="inline-flex items-center gap-1 rounded bg-canvas px-2 py-0.5 text-xs ring-1 ring-line">
                      {s}
                      <button type="button" aria-label={`Remove ${s}`} onClick={() => form.setValue('required_skills', skills.filter((x) => x !== s), { shouldValidate: true })}><X className="size-3" /></button>
                    </span>
                  ))}
                </div>
                <Input id="skill-input" list="skill-options" value={skillInput} onChange={(e) => setSkillInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(skillInput); } }} onBlur={() => skillInput && addSkill(skillInput)} placeholder="Add a skill" />
                <datalist id="skill-options">{o.skills.map((s) => <option key={s} value={s} />)}</datalist>
              </Field>
            </div>
            <Field label="Minimum years of experience" htmlFor="job-years" error={err.min_years_experience?.message}><Input id="job-years" type="number" min={0} max={40} {...form.register('min_years_experience')} /></Field>
            <Field label="Seniority" htmlFor="job-seniority">
              <Select id="job-seniority" {...form.register('seniority')}><option value="">Not specified</option>{SENIORITY_LEVELS.map((s) => <option key={s} value={s}>{SENIORITY_LABEL[s]}</option>)}</Select>
            </Field>
            <Field label="Job function" htmlFor="job-fn">
              <Select id="job-fn" {...form.register('job_function')}><option value="">Not specified</option>{o.functions.map((f) => <option key={f} value={f}>{f}</option>)}</Select>
            </Field>
            <Field label="Industry" htmlFor="job-industry">
              <Select id="job-industry" {...form.register('industry')}><option value="">Not specified</option>{o.industries.map((f) => <option key={f} value={f}>{f}</option>)}</Select>
            </Field>
            <Field label="Location" htmlFor="job-location">
              <Select id="job-location" {...form.register('location')}><option value="">Not specified</option>{UK_LOCATIONS.map((f) => <option key={f} value={f}>{f}</option>)}</Select>
            </Field>
            <Field label="Work pattern" htmlFor="job-remote">
              <Select id="job-remote" {...form.register('remote_policy')}><option value="">Not specified</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></Select>
            </Field>
            <div className="md:col-span-2"><Field label="Description (optional)" htmlFor="job-desc" error={err.description?.message}><Textarea id="job-desc" rows={4} {...form.register('description')} /></Field></div>
            <div className="md:col-span-2"><Button type="submit" variant="primary" loading={create.isPending}>Create job and generate shortlist</Button></div>
          </form>
        </Card>
      )}
    </div>
  );
}
