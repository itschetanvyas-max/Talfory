/**
 * The synthetic dataset is generated relative to a fixed anchor date.
 * To keep the demo looking current, every date field listed here is moved
 * forward by the number of days between the anchor and today. The same list
 * produces the shift block at the end of supabase/seed.sql.
 */
import type { MarketData } from '../types';

export const SHIFTED_DATE_FIELDS = {
  companySignals: { table: 'company_signals', fields: ['event_date', 'detected_at', 'created_at'] },
  professionals: { table: 'professionals', fields: ['current_role_start', 'last_updated_at'] },
  experience: { table: 'professional_experience', fields: ['start_date', 'end_date'] },
  professionalSignals: { table: 'professional_signals', fields: ['detected_at'] },
  predictions: { table: 'predictions', fields: ['assessed_at'] },
  evidence: { table: 'prediction_evidence', fields: ['detected_at'] },
} as const satisfies Partial<Record<keyof MarketData, { table: string; fields: readonly string[] }>>;

export function shiftISO(value: string, days: number): string {
  const isDateOnly = value.length === 10;
  const d = new Date(isDateOnly ? `${value}T00:00:00Z` : value);
  d.setUTCDate(d.getUTCDate() + days);
  return isDateOnly ? d.toISOString().slice(0, 10) : d.toISOString();
}

export function daysSinceAnchor(anchor: string, today: Date = new Date()): number {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const a = Date.parse(`${anchor}T00:00:00Z`);
  return Math.round((t - a) / 86_400_000);
}

export function shiftMarketDates(market: MarketData, days: number): MarketData {
  if (days === 0) return market;
  const out: MarketData = { ...market };
  for (const [key, spec] of Object.entries(SHIFTED_DATE_FIELDS)) {
    const k = key as keyof typeof SHIFTED_DATE_FIELDS;
    (out[k] as unknown as Record<string, unknown>[]) = (market[k] as unknown as Record<string, unknown>[]).map((row) => {
      const copy = { ...row };
      for (const f of spec.fields) {
        const v = copy[f];
        if (typeof v === 'string') copy[f] = shiftISO(v, days);
      }
      return copy;
    });
  }
  return out;
}
