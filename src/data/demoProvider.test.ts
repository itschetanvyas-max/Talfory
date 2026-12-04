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
