import type { ForecastWindow } from '@/data/types';
import type { MarketIndex } from '@/lib/selectors';
import { windowsWithin } from '@/features/dashboard/metrics';

export type Period = '30' | '60' | '90';
const CONF_RANK = { low: 0, medium: 1, high: 2 } as const;

export function computeForecast(index: MarketIndex, f: { period: Period; fn?: string; location?: string; confidence?: string; change?: string }) {
  const key = `outlook_${f.period}` as const;
  const scope = index.rows.filter((r) => {
    if (!r.prediction) return false;
    if (f.fn && r.professional.job_function !== f.fn) return false;
    if (f.location && r.professional.location !== f.location) return false;
    if (f.confidence && CONF_RANK[r.prediction.confidence] < CONF_RANK[f.confidence as keyof typeof CONF_RANK]) return false;
    return true;
  });
  const delta = (r: (typeof scope)[number]) => (r.previous ? r.prediction![key] - r.previous[key] : null);
  const rows = scope
    .filter((r) => {
      const d = delta(r);
      if (f.change === 'up') return d !== null && d > 0;
      if (f.change === 'down') return d !== null && d < 0;
      if (f.change === 'new') return d === null;
      return true;
    })
    .sort((a, b) => b.prediction![key] - a.prediction![key] || a.professional.full_name.localeCompare(b.professional.full_name));

  const inPeriod = windowsWithin(f.period);
  const inWindow = rows.filter((r) => inPeriod.includes(r.prediction!.forecast_window));

  const ids = new Set(rows.map((r) => r.professional.id));
  const byDate = new Map<string, { o30: number; o60: number; o90: number; n: number }>();
  for (const p of index.allPredictions) {
    if (!ids.has(p.professional_id)) continue;
    const d = p.assessed_at.slice(0, 10);
    const e = byDate.get(d) ?? { o30: 0, o60: 0, o90: 0, n: 0 };
    e.o30 += p.outlook_30;
    e.o60 += p.outlook_60;
    e.o90 += p.outlook_90;
    e.n++;
    byDate.set(d, e);
  }
  const trend = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, e]) => ({ date, o30: Math.round(e.o30 / e.n), o60: Math.round(e.o60 / e.n), o90: Math.round(e.o90 / e.n), n: e.n }));

  const windows: ForecastWindow[] = ['30', '60', '90', 'beyond_90'];
  return {
    rows,
    trend,
    distribution: windows.map((w) => ({ window: w, count: rows.filter((r) => r.prediction!.forecast_window === w).length })),
    kpis: {
      inWindow: inWindow.length,
      avgOutlook: rows.length ? Math.round(rows.reduce((a, r) => a + r.prediction![key], 0) / rows.length) : 0,
      rising: rows.filter((r) => (delta(r) ?? 0) > 0).length,
      falling: rows.filter((r) => (delta(r) ?? 0) < 0).length,
      highConfidence: inWindow.filter((r) => r.prediction!.confidence === 'high').length,
    },
  };
}
