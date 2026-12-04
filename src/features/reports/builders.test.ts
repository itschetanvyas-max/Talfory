import { describe, expect, it } from 'vitest';
import seed from '@/data/demo/seed.json';
import type { Job, MarketData, PredictionOutcome, TalentList, TalentListMember } from '@/data/types';
import { buildIndex } from '@/lib/selectors';
import { buildReport, REPORT_TYPES } from './builders';
import { reportToCsv } from './document';

const s = seed as unknown as { market: MarketData; org: { jobs: Job[]; talentLists: TalentList[]; talentListMembers: TalentListMember[] } };
const ctx = {
  market: buildIndex(s.market),
  lists: s.org.talentLists,
  listMembers: s.org.talentListMembers,
  jobs: s.org.jobs,
  outcomes: [] as PredictionOutcome[],
  monitoredIds: [],
  organisationName: 'Test Org',
  now: '2026-12-01T00:00:00.000Z',
};

describe('report builders', () => {
  it.each(REPORT_TYPES.map((t) => t.value))('%s report builds with notes and sections', (kind) => {
    const doc = buildReport(ctx, { kind });
    expect(doc.sections.length).toBeGreaterThan(0);
    expect(doc.notes.join(' ')).toMatch(/not a confirmed intention/);
    expect(doc.notes.join(' ')).toMatch(/SYNTHETIC/);
    for (const sec of doc.sections) for (const r of sec.table?.rows ?? []) expect(r).toHaveLength(sec.table!.head.length);
  });

  it('scope filters narrow the market report', () => {
    const all = buildReport(ctx, { kind: 'market' });
    const fn = buildReport(ctx, { kind: 'market', fn: 'Engineering' });
    const tracked = (d: typeof all) => d.sections[0].figures![0].value as number;
    expect(tracked(fn)).toBeLessThan(tracked(all));
    expect(tracked(fn)).toBe(ctx.market.rows.filter((r) => r.professional.job_function === 'Engineering').length);
  });

  it('performance report says data is insufficient rather than inventing accuracy', () => {
    const doc = buildReport(ctx, { kind: 'performance' });
    expect(doc.sections[0].summary).toMatch(/Not enough outcomes/);
    expect(doc.sections[1].table!.rows.every((r) => String(r[4]).startsWith('Insufficient'))).toBe(true);
  });

  it('CSV export includes disclaimers and every section', () => {
    const doc = buildReport(ctx, { kind: 'matching' });
    const csv = reportToCsv(doc);
    expect(csv).toMatch(/# SYNTHETIC DEMO DATA/);
    expect(csv).toContain('Ranked by role fit');
    expect(csv).toContain('Mobility likelihood (separate)');
  });
});
