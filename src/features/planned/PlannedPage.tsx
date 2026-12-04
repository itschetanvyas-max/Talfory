import { FileBarChart, Target } from 'lucide-react';
import { Card, PageHeader } from '@/components/ui';

const COPY = {
  matching: {
    title: 'Role Matching',
    icon: Target,
    text: 'Paste a job description or create a job, extract its requirements, and rank professionals by role fit — kept separate from mobility likelihood.',
    items: ['Job description parsing (title, skills, experience, seniority, location, industry)', 'Skills, experience and location match scores', 'Ranked shortlist with match explanations', 'Mobility intelligence alongside, never blended into, role fit'],
  },
  reports: {
    title: 'Reports',
    icon: FileBarChart,
    text: 'Generate intelligence reports and export them. CSV export first, with the architecture ready for PDF.',
    items: ['Talent market insights and mobility trends', 'Company intelligence summaries', 'Shortlists and forecast distributions', 'Role-matching results'],
  },
} as const;

export default function PlannedPage({ feature }: { feature: keyof typeof COPY }) {
  const c = COPY[feature];
  const Icon = c.icon;
  return (
    <div>
      <PageHeader title={c.title} description="Scheduled for Phase 4 of the MVP build." />
      <Card className="max-w-2xl p-6">
        <Icon className="size-6 text-ink-3" strokeWidth={1.5} />
        <p className="mt-3 text-[13px] text-ink-2">{c.text}</p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
          {c.items.map((i) => <li key={i}>{i}</li>)}
        </ul>
        <p className="mt-4 text-xs text-ink-3">The database tables for this feature (jobs, role_matches, recruitment_activities, prediction_outcomes) already exist. 10 synthetic job descriptions are loaded.</p>
      </Card>
    </div>
  );
}
