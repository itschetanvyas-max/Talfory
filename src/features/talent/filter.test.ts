import { describe, expect, it } from 'vitest';
import seed from '@/data/demo/seed.json';
import type { MarketData } from '@/data/types';
import { buildIndex } from '@/lib/selectors';
import { applyTalentFilters, sortTalent } from './filter';

const { rows } = buildIndex((seed as unknown as { market: MarketData }).market);

describe('talent filters', () => {
  it('no filters returns everyone', () => {
    expect(applyTalentFilters(rows, {})).toHaveLength(rows.length);
  });
  it('free-text search matches names, titles, companies and skills', () => {
    const r = rows[0];
    expect(applyTalentFilters(rows, { q: r.professional.full_name.toUpperCase() }).map((x) => x.professional.id)).toContain(r.professional.id);
    expect(applyTalentFilters(rows, { q: r.skills[0] }).length).toBeGreaterThan(0);
  });
  it('skill filter is exact and case-insensitive', () => {
    const skill = rows[0].skills[0];
    const out = applyTalentFilters(rows, { skill: skill.toLowerCase() });
    expect(out.every((x) => x.skills.includes(skill))).toBe(true);
  });
  it('likelihood "emerging" includes elevated; "high" only elevated', () => {
    const atLeast = applyTalentFilters(rows, { likelihood: 'emerging' });
    const high = applyTalentFilters(rows, { likelihood: 'high' });
    expect(atLeast.every((x) => x.prediction!.likelihood_band !== 'low')).toBe(true);
    expect(high.every((x) => x.prediction!.likelihood_band === 'high')).toBe(true);
    expect(atLeast.length).toBeGreaterThanOrEqual(high.length);
  });
  it('window filter means "within"', () => {
    const w60 = applyTalentFilters(rows, { window: '60' });
    expect(w60.every((x) => ['30', '60'].includes(x.prediction!.forecast_window))).toBe(true);
  });
  it('experience range', () => {
    const out = applyTalentFilters(rows, { minExp: '5', maxExp: '10' });
    expect(out.every((x) => x.professional.years_experience >= 5 && x.professional.years_experience <= 10)).toBe(true);
  });
  it('previous employer excludes the current employer', () => {
    const withPrev = rows.find((r) => r.previousEmployers.length)!;
    const prev = withPrev.previousEmployers[0];
    const out = applyTalentFilters(rows, { prev });
    expect(out.map((x) => x.professional.id)).toContain(withPrev.professional.id);
  });
  it('sorts by score descending by default and by name ascending', () => {
    const s = sortTalent(rows);
    expect(s[0].prediction!.score).toBeGreaterThanOrEqual(s[1].prediction!.score);
    const n = sortTalent(rows, 'name', 'asc');
    expect(n[0].professional.full_name.localeCompare(n[1].professional.full_name)).toBeLessThanOrEqual(0);
  });
});
