import { describe, expect, it } from 'vitest';
import type { Prediction, PredictionOutcome } from '@/data/types';
import { computePerformance, deriveOutcome, MIN_SAMPLE, outcomeRank } from './outcomes';

const pred = { assessed_at: '2026-01-01T00:00:00.000Z', forecast_window: '60' } as Pick<Prediction, 'assessed_at' | 'forecast_window'>;

describe('outcome derivation', () => {
  it('a hire inside the forecast window counts as moved within window', () => {
    expect(deriveOutcome('hired', pred, '2026-02-15T12:00:00.000Z')).toEqual({ outcome: 'moved_within_window', days: 45 });
  });
  it('a hire after the window counts as moved after window', () => {
    expect(deriveOutcome('hired', pred, '2026-06-01T12:00:00.000Z')?.outcome).toBe('moved_after_window');
  });
  it('a "beyond 90 days" forecast has no window, so a hire is after window', () => {
    expect(deriveOutcome('hired', { ...pred, forecast_window: 'beyond_90' }, '2026-01-10T00:00:00.000Z')?.outcome).toBe('moved_after_window');
  });
  it('process steps do not produce an outcome', () => {
    expect(deriveOutcome('contacted', pred, '2026-01-05T00:00:00.000Z')).toBeNull();
    expect(deriveOutcome('screening_completed', pred, '2026-01-05T00:00:00.000Z')).toBeNull();
  });
  it('responses map to the matching outcome', () => {
    expect(deriveOutcome('interested', pred, '2026-01-05T00:00:00.000Z')?.outcome).toBe('responded_positively');
    expect(deriveOutcome('not_interested', pred, '2026-01-05T00:00:00.000Z')?.outcome).toBe('responded_negatively');
    expect(deriveOutcome('no_response', pred, '2026-01-05T00:00:00.000Z')?.outcome).toBe('no_response');
  });
  it('stronger outcomes rank above weaker ones', () => {
    expect(outcomeRank('moved_within_window')).toBeGreaterThan(outcomeRank('responded_positively'));
    expect(outcomeRank('responded_positively')).toBeGreaterThan(outcomeRank('no_response'));
    expect(outcomeRank('no_response')).toBeGreaterThan(outcomeRank('unknown'));
  });
});

describe('performance metrics', () => {
  const preds = new Map<string, Prediction>([
    ['h', { id: 'h', likelihood_band: 'high' } as Prediction],
    ['l', { id: 'l', likelihood_band: 'low' } as Prediction],
  ]);
  const o = (prediction_id: string, outcome: PredictionOutcome['outcome']) => ({ prediction_id, outcome } as PredictionOutcome);

  it('hides rates below the minimum sample size', () => {
    const r = computePerformance([o('h', 'moved_within_window'), o('h', 'no_response')], preds);
    expect(r.sufficient).toBe(false);
    expect(r.rows.find((x) => x.band === 'high')).toMatchObject({ outcomes: 2, positive: 1, negative: 1, positiveRate: null });
    expect(r.falsePositives).toBe(1);
  });

  it('shows a rate once a band reaches the minimum sample', () => {
    const list = Array.from({ length: MIN_SAMPLE }, (_, i) => o('h', i % 3 === 0 ? 'responded_positively' : 'responded_negatively'));
    const r = computePerformance(list, preds);
    expect(r.sufficient).toBe(true);
    expect(r.rows.find((x) => x.band === 'high')!.positiveRate).toBeCloseTo(10 / 30);
  });

  it('excludes unknown outcomes from rates', () => {
    const r = computePerformance([o('l', 'unknown')], preds);
    expect(r.rows.find((x) => x.band === 'low')!.outcomes).toBe(0);
    expect(r.total).toBe(1);
  });
});
