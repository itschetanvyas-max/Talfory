import { describe, expect, it } from 'vitest';
import { createDemoProvider } from './demoProvider';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('demo provider', () => {
  it('signs in, creates lists, adds members and audits actions', async () => {
    const p = createDemoProvider(memoryStorage());
    expect(await p.getSession()).toBeNull();
    const s = await p.signIn({ email: '', password: '', demoRole: 'recruiter' });
    expect(s.role).toBe('recruiter');
    const market = await p.getMarketData();
    expect(market.professionals).toHaveLength(50);
    const list = await p.createTalentList({ name: 'Shortlist A' });
    await p.addToList(list.id, [market.professionals[0].id, market.professionals[0].id]);
    const { members } = await p.getTalentLists();
    expect(members.filter((m) => m.list_id === list.id)).toHaveLength(1);
    await expect(p.createTalentList({ name: 'shortlist a' })).rejects.toThrow(/already exists/);
  });

  it('viewers cannot write and cannot see the audit log', async () => {
    const p = createDemoProvider(memoryStorage());
    await p.signIn({ email: '', password: '', demoRole: 'viewer' });
    await expect(p.createTalentList({ name: 'X' })).rejects.toThrow(/read-only/);
    await expect(p.setMonitored('x', true)).rejects.toThrow(/read-only/);
    await expect(p.getAuditLog()).rejects.toThrow(/owners and admins/);
  });

  it('owners see audit entries for their actions', async () => {
    const p = createDemoProvider(memoryStorage());
    await p.signIn({ email: '', password: '', demoRole: 'owner' });
    const c = (await p.getMarketData()).companies[0];
    await p.setMonitored(c.id, false);
    const log = await p.getAuditLog();
    expect(log.map((e) => e.action)).toEqual(expect.arrayContaining(['auth.sign_in', 'company.unmonitor']));
  });

  it('shifts demo dates so the newest assessment is today', async () => {
    const p = createDemoProvider(memoryStorage());
    const market = await p.getMarketData();
    const newest = market.predictions.map((x) => x.assessed_at).sort().at(-1)!;
    expect(newest.slice(0, 10)).toBe(new Date().toISOString().slice(0, 10));
  });
});

describe('demo provider: Phase 4', () => {
  it('creates jobs, records feedback, derives outcomes and keeps the strongest', async () => {
    const p = createDemoProvider(memoryStorage());
    await p.signIn({ email: '', password: '', demoRole: 'recruiter' });
    const job = await p.createJob({ title: 'Data Engineer', description: '', required_skills: ['Python'], min_years_experience: 3, seniority: 'mid', location: 'London', remote_policy: 'hybrid', industry: null, job_function: 'Data & Analytics', status: 'open' });
    expect((await p.getJobs())[0].id).toBe(job.id);
    await p.updateJobStatus(job.id, 'paused');
    expect((await p.getJobs()).find((j) => j.id === job.id)!.status).toBe('paused');

    const pred = (await p.getMarketData()).predictions.find((x) => x.is_current)!;
    const later = new Date(Date.parse(pred.assessed_at) + 5 * 86_400_000).toISOString();
    await p.recordActivity({ professionalId: pred.professional_id, predictionId: pred.id, jobId: job.id, type: 'contacted', notes: null, occurredAt: later });
    expect(await p.getOutcomes()).toHaveLength(0);
    await p.recordActivity({ professionalId: pred.professional_id, predictionId: pred.id, jobId: job.id, type: 'interested', notes: 'Keen', occurredAt: later });
    await p.recordActivity({ professionalId: pred.professional_id, predictionId: pred.id, jobId: job.id, type: 'no_response', notes: null, occurredAt: later });
    const outcomes = await p.getOutcomes();
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].outcome).toBe('responded_positively');
    expect(await p.getActivities()).toHaveLength(3);

    await p.reviewPrediction({ predictionId: pred.id, status: 'flagged', note: 'Old employer data' });
    expect((await p.getReviews())[0].status).toBe('flagged');
    await p.signIn({ email: '', password: '', demoRole: 'owner' });
    const actions = (await p.getAuditLog()).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['job.create', 'feedback.record', 'prediction.review']));
  });

  it('viewers cannot create jobs or record feedback', async () => {
    const p = createDemoProvider(memoryStorage());
    await p.signIn({ email: '', password: '', demoRole: 'viewer' });
    await expect(p.createJob({ title: 'X job', description: '', required_skills: [], min_years_experience: null, seniority: null, location: null, remote_policy: null, industry: null, job_function: null, status: 'open' })).rejects.toThrow();
    await expect(p.recordActivity({ professionalId: 'x', predictionId: null, jobId: null, type: 'contacted', notes: null, occurredAt: new Date().toISOString() })).rejects.toThrow();
  });
});
