/**
 * Company workforce signal index (0–100): how much documented workforce
 * disruption a company shows over the last 12 months. Uses the same weights,
 * recency decay and evidence-confidence factors as the professional engine.
 * Growth signals (funding, team expansion) reduce the index.
 * Baseline rules — not a validated model.
 */
import type { Company, CompanySignal } from '@/data/types';
import config from './config/baseline-v1.json';
import { daysBetween, roundTo } from './baseline';

export interface CompanyIndex {
  index: number;
  band: 'high' | 'emerging' | 'low';
  signalCount12m: number;
  latestSignalAt: string | null;
  drivers: Array<{ signal: CompanySignal; points: number }>;
}

export function computeCompanyIndex(company: Company, signals: CompanySignal[], asOf: string): CompanyIndex {
  const tw = config.signal_type_weights as Record<string, number>;
  const dm = config.direction_multipliers as Record<string, number>;
  const cf = config.evidence_confidence_factors as Record<string, number>;
  const drivers: CompanyIndex['drivers'] = [];
  let points = 0;
  const recent = signals.filter((s) => {
    const age = daysBetween(s.detected_at, asOf);
    return age >= 0 && age <= config.lookback_days;
  });
  for (const s of recent) {
    const age = daysBetween(s.detected_at, asOf);
    const w = tw[s.signal_type] ?? 0;
    const p = roundTo(w * (w >= 0 ? (dm[s.direction] ?? 1) : 1) * s.magnitude * Math.pow(0.5, age / config.recency_half_life_days) * (cf[s.evidence_confidence] ?? 0.5), 2);
    points += p;
    drivers.push({ signal: s, points: p });
  }
  const hc = company.headcount_change_12m_pct;
  if (hc !== null && hc <= config.workforce.contraction_threshold_pct) {
    points += config.workforce.contraction_weight * Math.min(1, hc / config.workforce.contraction_full_pct);
  }
  const index = Math.max(0, Math.min(100, roundTo(100 * (1 - Math.exp(-Math.max(0, points) / 30)))));
  drivers.sort((a, b) => b.points - a.points);
  return {
    index,
    band: index >= config.bands.high ? 'high' : index >= config.bands.emerging ? 'emerging' : 'low',
    signalCount12m: recent.length,
    latestSignalAt: recent.map((s) => s.detected_at).sort().at(-1) ?? null,
    drivers,
  };
}
