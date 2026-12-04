import { describe, expect, it } from 'vitest';
import { daysBetween, roundTo, scoreProfessional, type EngineInput } from './baseline';
import { DisallowedFeatureError } from './guard';
import config from './config/baseline-v1.json';

const base = (): EngineInput => ({
  as_of: '2026-12-01',
  professional: { id: 'p1', job_function: 'Engineering', current_role_start: '2023-01-01' },
  experience: [
    { company_id: 'c1', company_name: 'Acme', title: 'Senior Engineer', seniority: 'senior', start_date: '2023-01-01', end_date: null, is_current: true },
    { company_id: 'c2', company_name: 'Beta', title: 'Engineer', seniority: 'mid', start_date: '2020-01-01', end_date: '2022-01-01', is_current: false },
    { company_id: 'c3', company_name: 'Gamma', title: 'Engineer', seniority: 'mid', start_date: '2018-01-01', end_date: '2019-12-01', is_current: false },
  ],
  company: { id: 'c1', name: 'Acme', headcount_change_12m_pct: 0 },
  company_signals: [],
});

const layoff = (detected: string, overrides = {}) => ({
  id: `s-${detected}`,
  signal_type: 'layoff' as const,
  category: 'company_event' as const,
  title: 'Acme announces layoffs',
  summary: 'x',
  detected_at: detected,
  magnitude: 1,
  direction: 'negative' as const,
  affected_functions: null,
  evidence_confidence: 'high' as const,
  source_name: 'Test',
  ...overrides,
});

describe('baseline engine', () => {
  it('produces bounded outputs and all required prediction fields', () => {
    const out = scoreProfessional(base());
    expect(out.score).toBeGreaterThanOrEqual(0);
    expect(out.score).toBeLessThanOrEqual(100);
    expect(out.outlook_30).toBeLessThanOrEqual(out.outlook_60);
    expect(out.outlook_60).toBeLessThanOrEqual(out.outlook_90);
    expect(out.model_version).toBe(config.model_version);
    expect(out.explanation).toMatch(/not a confirmed intention/);
    expect(['low', 'medium', 'high']).toContain(out.confidence);
    expect(out.missing_information.some((m) => m.includes('recruitment outcome'))).toBe(true);
  });

  it('a recent layoff raises the score more than an old one (recency decay)', () => {
    const recent = scoreProfessional({ ...base(), company_signals: [layoff('2026-11-20')] });
    const old = scoreProfessional({ ...base(), company_signals: [layoff('2026-02-01')] });
    const none = scoreProfessional(base());
    expect(recent.score).toBeGreaterThan(old.score);
    expect(old.score).toBeGreaterThan(none.score);
  });

  it('ignores signals outside the lookback window and in the future', () => {
    const tooOld = scoreProfessional({ ...base(), company_signals: [layoff('2025-06-01')] });
    const future = scoreProfessional({ ...base(), company_signals: [layoff('2026-12-15')] });
    const none = scoreProfessional(base());
    expect(tooOld.score).toBe(none.score);
    expect(future.score).toBe(none.score);
  });

  it('funding reduces the estimate', () => {
    const funding = layoff('2026-11-20', { signal_type: 'funding', direction: 'positive' });
    const withFunding = scoreProfessional({ ...base(), company_signals: [funding] });
    expect(withFunding.score).toBeLessThan(scoreProfessional(base()).score);
  });

  it('records evidence with provenance for each contributing signal', () => {
    const out = scoreProfessional({ ...base(), company_signals: [layoff('2026-11-20')] });
    const ev = out.evidence.find((e) => e.company_signal_id === 's-2026-11-20');
    expect(ev).toMatchObject({ evidence_type: 'observed', category: 'company_event', source_name: 'Test', detected_at: '2026-11-20' });
    expect(ev!.contribution).toBeGreaterThan(0);
  });

  it('marks career patterns as derived evidence', () => {
    const out = scoreProfessional(base());
    expect(out.evidence.filter((e) => e.category === 'career_pattern').every((e) => e.evidence_type === 'derived')).toBe(true);
  });

  it('lists missing information instead of inventing it', () => {
    const out = scoreProfessional({ ...base(), experience: base().experience.slice(0, 1), company: { id: 'c1', name: 'Acme', headcount_change_12m_pct: null } });
    expect(out.missing_information).toEqual(expect.arrayContaining([
      expect.stringContaining('Fewer than two previous employers'),
      expect.stringContaining('headcount trend not available'),
      expect.stringContaining('No company signals'),
    ]));
  });

  it('more, fresher, varied evidence gives higher confidence', () => {
    const thin = scoreProfessional({ ...base(), experience: base().experience.slice(0, 1) });
    const rich = scoreProfessional({
      ...base(),
      company: { id: 'c1', name: 'Acme', headcount_change_12m_pct: -18 },
      company_signals: [layoff('2026-11-25'), layoff('2026-10-01', { id: 'b', signal_type: 'restructuring' }), layoff('2026-09-01', { id: 'c', signal_type: 'leadership_change', direction: 'neutral' })],
    });
    expect(rich.confidence_score).toBeGreaterThan(thin.confidence_score);
  });

  it('rejects sensitive characteristics (responsible-AI guard)', () => {
    const bad = { ...base(), professional: { ...base().professional, gender: 'x' } } as unknown as EngineInput;
    expect(() => scoreProfessional(bad)).toThrow(DisallowedFeatureError);
    const bad2 = { ...base(), age: 40 } as unknown as EngineInput;
    expect(() => scoreProfessional(bad2)).toThrow(DisallowedFeatureError);
  });

  it('is deterministic', () => {
    const input = { ...base(), company_signals: [layoff('2026-11-20')] };
    expect(scoreProfessional(input)).toEqual(scoreProfessional(input));
  });

  it('helpers behave', () => {
    expect(roundTo(2.5)).toBe(3);
    expect(roundTo(-2.5)).toBe(-3);
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
  });
});
