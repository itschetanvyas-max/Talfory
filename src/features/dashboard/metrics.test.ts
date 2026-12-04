import { describe, expect, it } from 'vitest';
import seed from '@/data/demo/seed.json';
import type { MarketData } from '@/data/types';
import { buildIndex } from '@/lib/selectors';
import { computeDashboard, filterRows, windowsWithin } from './metrics';

const index = buildIndex((seed as unknown as { market: MarketData }).market);

describe('dashboard metrics', () => {
  it('counts come from the data, not constants', () => {
    const d = computeDashboard(index, {}, []);
    expect(d.kpis.professionalsTracked).toBe(index.data.professionals.length);
    expect(d.kpis.predictionsGenerated).toBe(index.data.predictions.length);
    expect(d.kpis.currentPredictions).toBe(index.data.predictions.filter((p) => p.is_current).length);
    expect(d.distribution.reduce((a, x) => a + x.count, 0)).toBe(d.kpis.currentPredictions);
  });

  it('high-priority = elevated band with at least medium confidence', () => {
    const d = computeDashboard(index, {}, []);
    const expected = index.rows.filter((r) => r.prediction?.likelihood_band === 'high' && r.prediction.confidence !== 'low').length;
    expect(d.kpis.highPriority).toBe(expected);
    expect(d.topOpportunities.every((r) => r.prediction!.likelihood_band === 'high')).toBe(true);
  });

  it('filters narrow every metric consistently', () => {
    const fn = index.options.functions[0];
    const d = computeDashboard(index, { fn }, []);
    expect(d.kpis.professionalsTracked).toBe(filterRows(index, { fn }).length);
    expect(d.kpis.professionalsTracked).toBeLessThan(index.rows.length);
    expect(d.byFunction.every((x) => x.fn === fn)).toBe(true);
  });

  it('monitored companies are limited to companies in scope', () => {
    const company = index.data.companies[0];
    const other = index.data.companies[1];
    expect(computeDashboard(index, {}, [company.id, other.id]).kpis.companiesMonitored).toBe(2);
    expect(computeDashboard(index, { company: company.id }, [company.id, other.id]).kpis.companiesMonitored).toBe(1);
  });

  it('forecast period controls which windows count as upcoming', () => {
    expect(windowsWithin('30')).toEqual(['30']);
    expect(windowsWithin('60')).toEqual(['30', '60']);
    expect(windowsWithin('')).toEqual(['30', '60', '90']);
    const d30 = computeDashboard(index, { period: '30' }, []);
    const d90 = computeDashboard(index, { period: '90' }, []);
    expect(d30.kpis.upcomingWindows).toBeLessThanOrEqual(d90.kpis.upcomingWindows);
  });

  it('an impossible filter returns empty, not errors', () => {
    const d = computeDashboard(index, { geography: 'Nowhere' }, []);
    expect(d.kpis.professionalsTracked).toBe(0);
    expect(d.topOpportunities).toEqual([]);
  });
});
