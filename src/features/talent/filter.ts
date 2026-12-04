import type { ForecastWindow } from '@/data/types';
import type { TalentRow } from '@/lib/selectors';

export const TALENT_FILTER_KEYS = [
  'q', 'title', 'skill', 'fn', 'seniority', 'location', 'industry', 'company', 'prev',
  'minExp', 'maxExp', 'event', 'likelihood', 'window', 'confidence', 'fitJob', 'minFit', 'sort', 'dir', 'page',
] as const;
export type TalentFilterKey = (typeof TALENT_FILTER_KEYS)[number];
export type TalentFilters = Partial<Record<TalentFilterKey, string>>;

export type SortKey = 'score' | 'name' | 'company' | 'updated' | 'window' | 'confidence' | 'location';
const WINDOW_RANK: Record<ForecastWindow, number> = { '30': 0, '60': 1, '90': 2, beyond_90: 3 };
const CONF_RANK = { low: 0, medium: 1, high: 2 } as const;
const norm = (s: string) => s.toLowerCase().trim();

export function applyTalentFilters(rows: TalentRow[], f: TalentFilters): TalentRow[] {
  const q = norm(f.q ?? '');
  const title = norm(f.title ?? '');
  const skill = norm(f.skill ?? '');
  const minExp = f.minExp ? Number(f.minExp) : null;
  const maxExp = f.maxExp ? Number(f.maxExp) : null;
  return rows.filter((r) => {
    const p = r.professional;
    const pred = r.prediction;
    if (q && ![p.full_name, p.current_title, r.company?.name ?? '', ...r.skills].some((x) => norm(x).includes(q))) return false;
    if (title && !norm(p.current_title).includes(title)) return false;
    if (skill && !r.skills.some((s) => norm(s) === skill)) return false;
    if (f.fn && p.job_function !== f.fn) return false;
    if (f.seniority && p.seniority !== f.seniority) return false;
    if (f.location && p.location !== f.location) return false;
    if (f.industry && (r.company?.industry ?? p.industry) !== f.industry) return false;
    if (f.company && p.current_company_id !== f.company) return false;
    if (f.prev && !r.experience.some((e) => e.company_name === f.prev && !e.is_current && e.company_id !== p.current_company_id)) return false;
    if (minExp !== null && !Number.isNaN(minExp) && p.years_experience < minExp) return false;
    if (maxExp !== null && !Number.isNaN(maxExp) && p.years_experience > maxExp) return false;
    if (f.event && !r.companyEventTypes.includes(f.event)) return false;
    if (f.likelihood) {
      if (!pred) return false;
      // "emerging" means emerging OR elevated (at least emerging).
      if (f.likelihood === 'high' && pred.likelihood_band !== 'high') return false;
      if (f.likelihood === 'emerging' && pred.likelihood_band === 'low') return false;
      if (f.likelihood === 'low' && pred.likelihood_band !== 'low') return false;
    }
    if (f.window) {
      if (!pred) return false;
      // "within N days": forecast window at or before N.
      if (f.window === 'beyond_90') {
        if (pred.forecast_window !== 'beyond_90') return false;
      } else if (WINDOW_RANK[pred.forecast_window] > WINDOW_RANK[f.window as ForecastWindow]) return false;
    }
    if (f.confidence && pred && CONF_RANK[pred.confidence] < CONF_RANK[f.confidence as keyof typeof CONF_RANK]) return false;
    return true;
  });
}

export function sortTalent(rows: TalentRow[], key: SortKey = 'score', dir: 'asc' | 'desc' = 'desc'): TalentRow[] {
  const m = dir === 'asc' ? 1 : -1;
  const val = (r: TalentRow): number | string => {
    switch (key) {
      case 'name': return r.professional.full_name;
      case 'company': return r.company?.name ?? '';
      case 'location': return r.professional.location;
      case 'updated': return r.prediction?.assessed_at ?? r.professional.last_updated_at;
      case 'window': return r.prediction ? -WINDOW_RANK[r.prediction.forecast_window] : -9;
      case 'confidence': return r.prediction ? CONF_RANK[r.prediction.confidence] : -1;
      default: return r.prediction?.score ?? -1;
    }
  };
  return [...rows].sort((a, b) => {
    const va = val(a), vb = val(b);
    const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
    return c * m || a.professional.full_name.localeCompare(b.professional.full_name);
  });
}
