/**
 * Dashboard calculations. Every number on the dashboard comes from here and is
 * computed from the loaded records — nothing is hard-coded.
 */
import type { CompanySignal, ForecastWindow } from '@/data/types';
import type { MarketIndex, TalentRow } from '@/lib/selectors';
import { daysAgo } from '@/lib/format';

export interface DashboardFilters {
  geography: string;
  industry: string;
  fn: string;
  seniority: string;
  company: string;
  /** Forecast horizon in days: '30' | '60' | '90' (default 90). */
  period: string;
}

export const DASHBOARD_FILTER_KEYS = ['geography', 'industry', 'fn', 'seniority', 'company', 'period'] as const;

const WINDOW_ORDER: ForecastWindow[] = ['30', '60', '90', 'beyond_90'];

export function filterRows(index: MarketIndex, f: Partial<DashboardFilters>): TalentRow[] {
  return index.rows.filter((r) => {
    const p = r.professional;
    if (f.geography && p.location !== f.geography) return false;
    if (f.industry && (r.company?.industry ?? p.industry) !== f.industry) return false;
    if (f.fn && p.job_function !== f.fn) return false;
    if (f.seniority && p.seniority !== f.seniority) return false;
    if (f.company && p.current_company_id !== f.company) return false;
    return true;
  });
}

/** Company signals in scope: companies matching the company/industry/geography filters. */
export function filterSignals(index: MarketIndex, f: Partial<DashboardFilters>): CompanySignal[] {
  return index.signalsNewestFirst.filter((s) => {
    const c = index.companyById.get(s.company_id);
    if (!c) return false;
    if (f.company && c.id !== f.company) return false;
    if (f.industry && c.industry !== f.industry) return false;
    if (f.geography && c.location !== f.geography) return false;
    return true;
  });
}

export function windowsWithin(period: string): ForecastWindow[] {
  const p = period === '30' || period === '60' ? period : '90';
  return WINDOW_ORDER.slice(0, WINDOW_ORDER.indexOf(p) + 1);
}

export function computeDashboard(index: MarketIndex, f: Partial<DashboardFilters>, monitoredIds: string[]) {
  const rows = filterRows(index, f);
  const signals = filterSignals(index, f);
  const asOf = index.asOf;
  const period = f.period === '30' || f.period === '60' ? f.period : '90';
  const inPeriod = windowsWithin(period);
  const current = rows.filter((r) => r.prediction);

  const scopeCompanyIds = new Set(index.data.companies
    .filter((c) => (!f.company || c.id === f.company) && (!f.industry || c.industry === f.industry) && (!f.geography || c.location === f.geography))
    .map((c) => c.id));

  const highPriority = current
    .filter((r) => r.prediction!.likelihood_band === 'high' && r.prediction!.confidence !== 'low')
    .sort((a, b) => b.prediction!.score - a.prediction!.score);

  const rowIds = new Set(rows.map((r) => r.professional.id));
  const assessments = index.allPredictions.filter((p) => rowIds.has(p.professional_id));

  // Trend: one point per assessment date.
  const byDate = new Map<string, { date: string; elevated: number; emerging: number; total: number; scoreSum: number }>();
  for (const p of assessments) {
    const d = p.assessed_at.slice(0, 10);
    const e = byDate.get(d) ?? { date: d, elevated: 0, emerging: 0, total: 0, scoreSum: 0 };
    e.total++;
    e.scoreSum += p.score;
    if (p.likelihood_band === 'high') e.elevated++;
    if (p.likelihood_band === 'emerging') e.emerging++;
    byDate.set(d, e);
  }
  const trend = [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => ({ date: t.date, elevated: t.elevated, emerging: t.emerging, assessed: t.total, avgScore: Math.round(t.scoreSum / t.total) }));

  // Opportunities by job function (elevated + emerging).
  const fnMap = new Map<string, { fn: string; elevated: number; emerging: number }>();
  for (const r of current) {
    const b = r.prediction!.likelihood_band;
    if (b === 'low') continue;
    const e = fnMap.get(r.professional.job_function) ?? { fn: r.professional.job_function, elevated: 0, emerging: 0 };
    if (b === 'high') e.elevated++;
    else e.emerging++;
    fnMap.set(r.professional.job_function, e);
  }
  const byFunction = [...fnMap.values()].sort((a, b) => b.elevated + b.emerging - (a.elevated + a.emerging) || a.fn.localeCompare(b.fn));

  // Companies generating the most signals in the last 180 days.
  const compCount = new Map<string, number>();
  for (const s of signals) if (daysAgo(s.detected_at, asOf) <= 180) compCount.set(s.company_id, (compCount.get(s.company_id) ?? 0) + 1);
  const topCompanies = [...compCount.entries()]
    .map(([id, count]) => ({ id, name: index.companyById.get(id)?.name ?? 'Unknown', count, indexScore: index.companyRowById.get(id)?.index.index ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 8);

  const distribution = WINDOW_ORDER.map((w) => ({ window: w, count: current.filter((r) => r.prediction!.forecast_window === w).length }));

  return {
    asOf,
    kpis: {
      professionalsTracked: rows.length,
      companiesMonitored: monitoredIds.filter((id) => scopeCompanyIds.has(id)).length,
      companiesInScope: scopeCompanyIds.size,
      emergingSignals: signals.filter((s) => daysAgo(s.detected_at, asOf) <= 30).length,
      highPriority: highPriority.length,
      predictionsGenerated: assessments.length,
      currentPredictions: current.length,
      upcomingWindows: current.filter((r) => inPeriod.includes(r.prediction!.forecast_window)).length,
    },
    period,
    trend,
    byFunction,
    topCompanies,
    recentEvents: signals.slice(0, 8),
    topOpportunities: highPriority.slice(0, 8),
    distribution,
  };
}
export type DashboardData = ReturnType<typeof computeDashboard>;
