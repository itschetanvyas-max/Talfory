import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useJobs } from '@/data/hooks';
import { useData } from '@/app/DataContext';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageSkeleton, SyntheticTag, Table, Td, Th } from '@/components/ui';
import { fmtDate, SENIORITY_LABEL } from '@/lib/format';

export default function JobsPage() {
  const jobs = useJobs();
  const { can } = useData();
  if (jobs.isLoading) return <PageSkeleton />;
  if (jobs.error) return <ErrorState error={jobs.error} onRetry={() => jobs.refetch()} />;
  return (
    <div>
      <PageHeader
        title="Role Matching"
        description="Add a job and rank professionals by role fit. Role fit is scored separately from mobility likelihood, and the two are never blended."
        actions={can('jobs.manage') && <Link to="/matching/new"><Button variant="primary"><Plus className="size-3.5" /> New job</Button></Link>}
      />
      <Card>
        {jobs.data!.length ? (
          <Table>
            <thead><tr><Th>Job</Th><Th>Function</Th><Th>Seniority</Th><Th>Location</Th><Th>Required skills</Th><Th>Status</Th><Th>Created</Th></tr></thead>
            <tbody>
              {jobs.data!.map((j) => (
                <tr key={j.id} className="hover:bg-canvas/60">
                  <Td className="min-w-56">
                    <Link to={`/matching/${j.id}`} className="font-medium hover:text-brand hover:underline">{j.title}</Link>
                    {j.is_synthetic && <span className="ml-2"><SyntheticTag /></span>}
                  </Td>
                  <Td className="text-ink-2">{j.job_function ?? '—'}</Td>
                  <Td className="text-ink-2">{j.seniority ? SENIORITY_LABEL[j.seniority] : '—'}</Td>
                  <Td className="text-ink-2 whitespace-nowrap">{j.location ?? '—'}{j.remote_policy ? ` · ${j.remote_policy}` : ''}</Td>
                  <Td className="max-w-64 truncate text-xs text-ink-2" title={j.required_skills.join(', ')}>{j.required_skills.join(', ') || '—'}</Td>
                  <Td><Badge tone={j.status === 'open' ? 'good' : 'neutral'}>{j.status}</Badge></Td>
                  <Td className="text-xs whitespace-nowrap text-ink-2">{fmtDate(j.created_at)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="No jobs yet" description="Create a job to generate a ranked shortlist." action={can('jobs.manage') && <Link to="/matching/new"><Button size="sm">New job</Button></Link>} />}
      </Card>
    </div>
  );
}
