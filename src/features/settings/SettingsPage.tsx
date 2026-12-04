import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Lock, Minus, RotateCcw } from 'lucide-react';
import { useData } from '@/app/DataContext';
import { useAuditLog, useCorrections, useMarket, useMembers } from '@/data/hooks';
import { useUrlState } from '@/lib/useUrlState';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, PageHeader, Skeleton, Table, Tabs, Td, Th, useToast } from '@/components/ui';
import { PERMISSION_MATRIX, ROLE_DESCRIPTION, ROLE_LABEL, type Permission } from '@/lib/permissions';
import { fmtDate, signalLabel } from '@/lib/format';
import type { OrgRole } from '@/data/types';
import config from '@/engine/config/baseline-v1.json';
import { resetDemoData } from '@/data/demoProvider';
import { PerformancePanel } from '@/features/feedback/PerformancePanel';

type Tab = 'profile' | 'organisation' | 'team' | 'permissions' | 'subscription' | 'security' | 'model' | 'privacy';
const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'profile', label: 'Profile' },
  { value: 'organisation', label: 'Organisation' },
  { value: 'team', label: 'Team' },
  { value: 'permissions', label: 'Permissions' },
  { value: 'subscription', label: 'Subscription' },
  { value: 'security', label: 'Security' },
  { value: 'model', label: 'Scoring model' },
  { value: 'privacy', label: 'Privacy & audit' },
];

const profileSchema = z.object({ full_name: z.string().trim().min(2, 'Enter your name').max(120), job_title: z.string().trim().max(120) });
function ProfileTab() {
  const { session, provider, setSession } = useData();
  const toast = useToast();
  const form = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { full_name: session?.user.full_name ?? '', job_title: session?.user.job_title ?? '' } });
  const submit = form.handleSubmit(async (v) => {
    try {
      const user = await provider.updateProfile({ full_name: v.full_name, job_title: v.job_title || null });
      setSession({ ...session!, user });
      toast('Profile updated');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not update profile', 'error');
    }
  });
  return (
    <Card className="max-w-xl">
      <CardHeader title="Your profile" />
      <form className="space-y-3 p-4" onSubmit={submit} noValidate>
        <Field label="Email" htmlFor="email" hint="Email changes are handled by the authentication provider."><Input id="email" value={session?.user.email ?? ''} disabled /></Field>
        <Field label="Full name" htmlFor="full_name" error={form.formState.errors.full_name?.message}><Input id="full_name" {...form.register('full_name')} /></Field>
        <Field label="Job title" htmlFor="job_title" error={form.formState.errors.job_title?.message}><Input id="job_title" {...form.register('job_title')} /></Field>
        <Button type="submit" variant="primary" loading={form.formState.isSubmitting}>Save changes</Button>
      </form>
    </Card>
  );
}

const orgSchema = z.object({ name: z.string().trim().min(2, 'Enter a name').max(200), data_retention_days: z.coerce.number().int().min(30, 'Minimum 30 days').max(3650, 'Maximum 3650 days') });
function OrganisationTab() {
  const { session, provider, setSession, can } = useData();
  const toast = useToast();
  const form = useForm<z.input<typeof orgSchema>, unknown, z.output<typeof orgSchema>>({ resolver: zodResolver(orgSchema), defaultValues: { name: session?.organisation.name ?? '', data_retention_days: session?.organisation.data_retention_days ?? 365 } });
  const editable = can('org.manage');
  const submit = form.handleSubmit(async (v) => {
    try {
      const organisation = await provider.updateOrganisation(v);
      setSession({ ...session!, organisation });
      toast('Organisation settings saved');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save', 'error');
    }
  });
  return (
    <Card className="max-w-xl">
      <CardHeader title="Organisation settings" description={editable ? undefined : 'Only owners and admins can change these settings.'} />
      <form className="space-y-3 p-4" onSubmit={submit} noValidate>
        <Field label="Organisation name" htmlFor="org-name" error={form.formState.errors.name?.message}><Input id="org-name" disabled={!editable} {...form.register('name')} /></Field>
        <Field label="Audit-log retention (days)" htmlFor="retention" error={form.formState.errors.data_retention_days?.message} hint="Audit entries older than this are deleted by the scheduled retention job (data minimisation).">
          <Input id="retention" type="number" disabled={!editable} {...form.register('data_retention_days')} />
        </Field>
        {editable && <Button type="submit" variant="primary" loading={form.formState.isSubmitting}>Save changes</Button>}
      </form>
    </Card>
  );
}

function TeamTab() {
  const members = useMembers();
  const { can, provider } = useData();
  if (members.isLoading) return <Skeleton className="h-40" />;
  if (members.error) return <ErrorState error={members.error} onRetry={() => members.refetch()} />;
  return (
    <Card>
      <CardHeader
        title="Team members"
        description={`${members.data!.length} members`}
        actions={can('team.manage') && <Button size="sm" disabled title={provider.mode === 'demo' ? 'Invitations need Supabase (email delivery) to be connected' : 'Coming soon'}>Invite member</Button>}
      />
      <Table>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Member since</Th></tr></thead>
        <tbody>
          {members.data!.map((m) => (
            <tr key={m.user_id}>
              <Td className="font-medium">{m.full_name ?? '—'}</Td>
              <Td className="text-ink-2">{m.email}</Td>
              <Td><Badge title={ROLE_DESCRIPTION[m.role]}>{ROLE_LABEL[m.role]}</Badge></Td>
              <Td className="text-xs text-ink-2">{fmtDate(m.created_at)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {provider.mode === 'demo' && <p className="px-4 py-3 text-xs text-ink-3">Team invitations are enabled once Supabase is connected, because they rely on its email delivery.</p>}
    </Card>
  );
}

const PERMISSION_LABEL: Record<Permission, string> = {
  'lists.edit': 'Create and edit talent lists',
  'companies.monitor': 'Monitor companies',
  export: 'Export data (CSV)',
  'org.manage': 'Change organisation settings',
  'team.manage': 'Manage team members and roles',
  'audit.view': 'View the audit log',
  'feedback.record': 'Record recruitment outcomes',
  'jobs.manage': 'Create jobs and save role matches',
  'prediction.review': 'Mark predictions reviewed or flag them',
  'data_request.create': 'Raise data correction / deletion requests',
};
function PermissionsTab() {
  const roles: OrgRole[] = ['owner', 'admin', 'recruiter', 'viewer'];
  return (
    <Card>
      <CardHeader title="Role permissions" description="Enforced in the database by row-level security; the interface hides what a role cannot do." />
      <Table>
        <thead><tr><Th>Capability</Th>{roles.map((r) => <Th key={r} className="text-center">{ROLE_LABEL[r]}</Th>)}</tr></thead>
        <tbody>
          {(Object.keys(PERMISSION_MATRIX) as Permission[]).map((p) => (
            <tr key={p}>
              <Td>{PERMISSION_LABEL[p]}</Td>
              {roles.map((r) => (
                <Td key={r} className="text-center">
                  {PERMISSION_MATRIX[p].includes(r) ? <Check className="mx-auto size-4 text-good-ink" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-ink-3" aria-label="Not allowed" />}
                </Td>
              ))}
            </tr>
          ))}
          <tr><Td>Read market intelligence (all organisation members)</Td>{roles.map((r) => <Td key={r} className="text-center"><Check className="mx-auto size-4 text-good-ink" aria-label="Allowed" /></Td>)}</tr>
        </tbody>
      </Table>
    </Card>
  );
}

function SubscriptionTab() {
  const { session } = useData();
  return (
    <Card className="max-w-xl p-4">
      <p className="text-xs text-ink-3">Current plan</p>
      <p className="mt-1 text-lg font-semibold capitalize">{session?.organisation.plan}</p>
      <p className="mt-3 text-[13px] text-ink-2">Billing is not connected yet. A payment provider (for example Stripe) will be integrated before paid launch; pilot workspaces are not charged.</p>
    </Card>
  );
}

function SecurityTab() {
  const { provider, session } = useData();
  return (
    <div className="grid max-w-3xl gap-4">
      <Card className="p-4">
        <h3 className="text-[13px] font-semibold">Authentication</h3>
        <p className="mt-1 text-[13px] text-ink-2">
          {provider.mode === 'supabase'
            ? `Signed in as ${session?.user.email} via Supabase Auth (email & password). Multi-factor authentication can be enabled in Supabase and will be surfaced here.`
            : 'Demo mode: no real authentication. Connect Supabase to enable email sign-in, password reset and multi-factor authentication.'}
        </p>
      </Card>
      <Card className="p-4">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold"><Lock className="size-3.5" /> Data isolation</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
          <li>Every database request runs as the signed-in user; row-level security restricts organisation data (jobs, lists, monitoring, feedback, audit log) to members of that organisation.</li>
          <li>Shared market intelligence is read-only for customers and can only be written by trusted server-side jobs.</li>
          <li>The browser only ever holds the public “anon” key. Privileged keys stay server-side.</li>
          <li>Key actions — sign-in, profile views, exports, list changes, monitoring changes and data requests — are written to an append-only audit log.</li>
        </ul>
      </Card>
    </div>
  );
}

function ModelTab() {
  const weights = Object.entries(config.signal_type_weights).sort((a, b) => b[1] - a[1]);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="p-4 xl:col-span-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[13px] font-semibold">{config.model_version}</h3>
          <Badge tone="warn">Baseline rules — not yet validated against outcomes</Badge>
        </div>
        <p className="mt-2 max-w-4xl text-[13px] leading-relaxed text-ink-2">
          Each professional's mobility index is computed from documented company signals (weighted by type, magnitude, relevance to their function, evidence confidence, and a {config.recency_half_life_days}-day recency half-life over a {config.lookback_days}-day lookback),
          career patterns derived from their recorded history (tenure versus their own past average; time since last role change), and their employer's headcount trend. Points are summed with a base of {config.base_points} and mapped to 0–100 with a saturating curve.
          No accuracy figures are claimed: as recruiters record outcomes, the stored predictions are back-tested below and calibrated, and a machine-learning model can replace these rules through the same interface.
        </p>
      </Card>
      <div className="xl:col-span-2"><PerformancePanel /></div>
      <Card>
        <CardHeader title="Company signal weights" description="Points at full magnitude, before recency and relevance. Negative values reduce the estimate." />
        <Table>
          <thead><tr><Th>Signal</Th><Th className="text-right">Weight</Th></tr></thead>
          <tbody>{weights.map(([k, v]) => <tr key={k}><Td>{signalLabel(k)}</Td><Td className="tabular text-right">{v > 0 ? '+' : ''}{v}</Td></tr>)}</tbody>
        </Table>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader title="Career and workforce rules" />
          <Table>
            <tbody>
              <tr><Td>Tenure vs. own average (max)</Td><Td className="tabular text-right">+{config.career.tenure_weight}</Td></tr>
              <tr><Td>Time in role ≥ {config.career.promotion_gap_start_months} months (max)</Td><Td className="tabular text-right">+{config.career.promotion_gap_weight}</Td></tr>
              <tr><Td>Early tenure (&lt; {config.career.early_tenure_months} months)</Td><Td className="tabular text-right">{config.career.early_tenure_points}</Td></tr>
              <tr><Td>Headcount contraction (max)</Td><Td className="tabular text-right">+{config.workforce.contraction_weight}</Td></tr>
              <tr><Td>Headcount growth ≥ {config.workforce.growth_threshold_pct}%</Td><Td className="tabular text-right">{config.workforce.growth_points}</Td></tr>
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="Bands and thresholds" />
          <Table>
            <tbody>
              <tr><Td>Elevated likelihood</Td><Td className="tabular text-right">index ≥ {config.bands.high}</Td></tr>
              <tr><Td>Emerging likelihood</Td><Td className="tabular text-right">index ≥ {config.bands.emerging}</Td></tr>
              <tr><Td>Forecast window reached</Td><Td className="tabular text-right">outlook ≥ {config.windows.window_threshold}</Td></tr>
              <tr><Td>High / medium confidence</Td><Td className="tabular text-right">≥ {config.confidence.high_threshold} / ≥ {config.confidence.medium_threshold}</Td></tr>
            </tbody>
          </Table>
        </Card>
        <Card className="p-4">
          <h3 className="text-[13px] font-semibold">Never used</h3>
          <p className="mt-1 text-xs text-ink-2">Age, gender, ethnicity, religion, disability, health, pregnancy, marital status, sexual orientation, nationality, photos or personal circumstances. The engine rejects any input containing them.</p>
        </Card>
      </div>
    </div>
  );
}

function PrivacyTab() {
  const { can, provider } = useData();
  const market = useMarket();
  const corrections = useCorrections();
  const audit = useAuditLog(can('audit.view'));
  const toast = useToast();
  const qc = useQueryClient();
  const nameOf = (id: string | null) => (id ? (market.data?.rowById.get(id)?.professional.full_name ?? 'Removed record') : '—');
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Data sources and provenance" description="Every record links to a source with its permitted usage and legal basis." />
        <Table>
          <thead><tr><Th>Source</Th><Th>Type</Th><Th>Permitted usage</Th><Th>Legal basis</Th></tr></thead>
          <tbody>
            {market.data?.data.dataSources.map((s) => (
              <tr key={s.id}><Td className="font-medium">{s.name}</Td><Td>{s.kind}</Td><Td className="text-ink-2">{s.permitted_usage}</Td><Td className="text-ink-2">{s.legal_basis ?? '—'}</Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <CardHeader title="Data-subject requests" description="Correction, deletion, access and objection requests raised from profiles." />
        {corrections.data?.length ? (
          <Table>
            <thead><tr><Th>Raised</Th><Th>Professional</Th><Th>Type</Th><Th>Details</Th><Th>Status</Th></tr></thead>
            <tbody>
              {corrections.data.map((c) => (
                <tr key={c.id}><Td className="text-xs whitespace-nowrap">{fmtDate(c.created_at)}</Td><Td>{nameOf(c.professional_id)}</Td><Td className="capitalize">{c.request_type}</Td><Td className="max-w-md text-ink-2">{c.details}</Td><Td><Badge tone={c.status === 'open' ? 'warn' : 'neutral'}>{c.status}</Badge></Td></tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="No requests" description="Requests raised from a professional's profile appear here." />}
      </Card>
      <Card>
        <CardHeader title="Audit log" description="Append-only record of important actions in your organisation." />
        {!can('audit.view') ? (
          <p className="px-4 py-6 text-xs text-ink-3">Only owners and admins can view the audit log.</p>
        ) : audit.isLoading ? <Skeleton className="m-4 h-24" /> : audit.data?.length ? (
          <div className="max-h-96 overflow-auto">
            <Table>
              <thead><tr><Th>When</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
              <tbody>
                {audit.data.map((a) => (
                  <tr key={a.id}>
                    <Td className="text-xs whitespace-nowrap">{new Date(a.created_at).toLocaleString('en-GB')}</Td>
                    <Td className="font-mono text-xs">{a.action}</Td>
                    <Td className="text-xs text-ink-2">{a.entity_type === 'professional' ? nameOf(a.entity_id) : (a.entity_type ?? '—')}</Td>
                    <Td className="max-w-md truncate font-mono text-[11px] text-ink-3">{Object.keys(a.metadata).length ? JSON.stringify(a.metadata) : ''}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : <EmptyState title="No entries yet" />}
      </Card>
      {provider.mode === 'demo' && (
        <Card className="p-4">
          <h3 className="text-[13px] font-semibold">Reset demo workspace</h3>
          <p className="mt-1 text-xs text-ink-2">Clears lists, monitoring changes, requests and audit entries stored in this browser and restores the original synthetic workspace.</p>
          <Button size="sm" className="mt-3" variant="danger" onClick={() => { resetDemoData(); qc.invalidateQueries(); toast('Demo workspace reset'); }}><RotateCcw className="size-3.5" /> Reset demo data</Button>
        </Card>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const url = useUrlState(['tab'] as const);
  const tab = (TABS.some((t) => t.value === url.values.tab) ? url.values.tab : 'profile') as Tab;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  return (
    <div>
      <PageHeader title="Settings" description="Your account, organisation, team, security, and how predictions are produced." />
      <div className="mb-4 overflow-x-auto"><Tabs value={tab} onChange={(v) => url.set({ tab: v })} tabs={TABS} /></div>
      {tab === 'profile' && <ProfileTab />}
      {tab === 'organisation' && <OrganisationTab />}
      {tab === 'team' && <TeamTab />}
      {tab === 'permissions' && <PermissionsTab />}
      {tab === 'subscription' && <SubscriptionTab />}
      {tab === 'security' && <SecurityTab />}
      {tab === 'model' && <ModelTab />}
      {tab === 'privacy' && <PrivacyTab />}
    </div>
  );
}
