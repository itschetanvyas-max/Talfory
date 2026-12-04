/**
 * Baseline mobility scoring engine (rules-based, transparent, configurable).
 *
 * IMPORTANT: this is NOT a trained or validated machine-learning model. It
 * turns documented signals into an index using the weights in
 * config/baseline-v1.json. Its outputs are uncalibrated estimates.
 *
 * The input/output contract is plain JSON so that a Python implementation
 * (engine-py/baseline.py) or a future ML model can replace this module.
 * engine-py has a parity test that checks it matches this file exactly.
 */
import type {
  CompanySignal,
  ConfidenceLevel,
  EvidenceCategory,
  EvidenceConfidence,
  EvidenceType,
  ForecastWindow,
  LikelihoodBand,
  Seniority,
} from '@/data/types';
import defaultConfig from './config/baseline-v1.json';
import { assertAllowedInput } from './guard';

export type EngineConfig = typeof defaultConfig;

export interface EngineInput {
  as_of: string; // YYYY-MM-DD
  professional: {
    id: string;
    job_function: string;
    current_role_start: string | null;
  };
  experience: Array<{
    company_id: string | null;
    company_name: string;
    title: string;
    seniority: Seniority | null;
    start_date: string;
    end_date: string | null;
    is_current: boolean;
  }>;
  company: {
    id: string;
    name: string;
    headcount_change_12m_pct: number | null;
  } | null;
  company_signals: Array<
    Pick<
      CompanySignal,
      | 'id'
      | 'signal_type'
      | 'category'
      | 'title'
      | 'summary'
      | 'detected_at'
      | 'magnitude'
      | 'direction'
      | 'affected_functions'
      | 'evidence_confidence'
      | 'source_name'
    >
  >;
}

export interface EngineEvidence {
  category: EvidenceCategory;
  evidence_type: EvidenceType;
  company_signal_id: string | null;
  label: string;
  evidence_summary: string;
  source_name: string;
  detected_at: string | null;
  relevance: number;
  contribution: number;
  evidence_confidence: EvidenceConfidence;
}

export interface EngineOutput {
  model_version: string;
  as_of: string;
  raw_points: number;
  score: number;
  likelihood_band: LikelihoodBand;
  outlook_30: number;
  outlook_60: number;
  outlook_90: number;
  forecast_window: ForecastWindow;
  confidence: ConfidenceLevel;
  confidence_score: number;
  explanation: string;
  data_freshness_days: number | null;
  missing_information: string[];
  evidence: EngineEvidence[];
}

const DAY_MS = 86_400_000;
const DAYS_PER_MONTH = 30.4375;

/** Round half away from zero (identical in Python). */
export function roundTo(value: number, decimals = 0): number {
  const f = 10 ** decimals;
  const v = value * f;
  const r = v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5);
  return r / f;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function daysBetween(fromISO: string, toISO: string): number {
  const a = Date.UTC(+fromISO.slice(0, 4), +fromISO.slice(5, 7) - 1, +fromISO.slice(8, 10));
  const b = Date.UTC(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1, +toISO.slice(8, 10));
  return Math.round((b - a) / DAY_MS);
}

const SIGNAL_LABELS: Record<string, string> = {
  layoff: 'Layoffs announced',
  restructuring: 'Restructuring',
  acquisition: 'Acquisition',
  merger: 'Merger',
  funding: 'Funding event',
  leadership_change: 'Leadership transition',
  performance_change: 'Business performance change',
  headcount_change: 'Headcount change',
  department_change: 'Departmental restructure',
  team_expansion: 'Team expansion',
  team_contraction: 'Team contraction',
  workforce_announcement: 'Workforce announcement',
  industry_development: 'Industry development',
};

export function signalLabel(type: string): string {
  return SIGNAL_LABELS[type] ?? type;
}

function fmtYears(months: number): string {
  return `${roundTo(months / 12, 1).toFixed(1)} years`;
}

export function scoreProfessional(input: EngineInput, config: EngineConfig = defaultConfig): EngineOutput {
  assertAllowedInput(input);
  const asOf = input.as_of;
  const evidence: EngineEvidence[] = [];
  const missing: string[] = [];
  let urgentPositive = 0;

  // ---- 1. Company events & workforce signals ----
  if (!input.company) missing.push('Current employer not recorded.');

  const inWindow = input.company_signals.filter((s) => {
    const age = daysBetween(s.detected_at, asOf);
    return age >= 0 && age <= config.lookback_days;
  });
  if (input.company && inWindow.length === 0) {
    missing.push('No company signals detected for the current employer in the last 12 months.');
  }

  const typeWeights = config.signal_type_weights as Record<string, number>;
  const dirMult = config.direction_multipliers as Record<string, number>;
  const confFactor = config.evidence_confidence_factors as Record<string, number>;

  for (const s of inWindow) {
    const age = daysBetween(s.detected_at, asOf);
    const recency = Math.pow(0.5, age / config.recency_half_life_days);
    let relevance: number;
    if (!s.affected_functions || s.affected_functions.length === 0) {
      relevance = config.function_relevance.company_wide;
    } else if (s.affected_functions.includes(input.professional.job_function)) {
      relevance = config.function_relevance.matched;
    } else {
      relevance = config.function_relevance.other_function;
    }
    const weight = typeWeights[s.signal_type] ?? 0;
    const mult = weight >= 0 ? (dirMult[s.direction] ?? 1) : 1;
    const contribution = roundTo(
      weight * mult * s.magnitude * recency * relevance * (confFactor[s.evidence_confidence] ?? 0.5),
      2,
    );
    if (Math.abs(contribution) < 0.05) continue;
    if (contribution > 0 && age <= config.windows.urgent_signal_days) urgentPositive += contribution;
    evidence.push({
      category: s.category,
      evidence_type: 'observed',
      company_signal_id: s.id,
      label: signalLabel(s.signal_type),
      evidence_summary: s.title,
      source_name: s.source_name,
      detected_at: s.detected_at,
      relevance: roundTo(relevance * recency, 2),
      contribution,
      evidence_confidence: s.evidence_confidence,
    });
  }

  // ---- 2. Career patterns (derived from recorded career history) ----
  const cc = config.career;
  const current = input.experience.find((e) => e.is_current) ?? null;
  const currentCompanyId = input.company?.id ?? current?.company_id ?? null;
  const atCurrent = input.experience.filter((e) => currentCompanyId && e.company_id === currentCompanyId);
  const employerStart = atCurrent.length
    ? atCurrent.map((e) => e.start_date).sort()[0]
    : (input.professional.current_role_start ?? current?.start_date ?? null);
  const roleStart = input.professional.current_role_start ?? current?.start_date ?? null;

  const priorByEmployer = new Map<string, number>();
  for (const e of input.experience) {
    if (e.is_current || !e.end_date) continue;
    if (currentCompanyId && e.company_id === currentCompanyId) continue;
    const key = e.company_id ?? e.company_name;
    const months = daysBetween(e.start_date, e.end_date) / DAYS_PER_MONTH;
    priorByEmployer.set(key, (priorByEmployer.get(key) ?? 0) + months);
  }

  if (!employerStart) {
    missing.push('Start date at current employer not recorded, so tenure was not assessed.');
  } else {
    const tenureMonths = daysBetween(employerStart, asOf) / DAYS_PER_MONTH;
    if (tenureMonths < cc.early_tenure_months) {
      evidence.push({
        category: 'career_pattern',
        evidence_type: 'derived',
        company_signal_id: null,
        label: 'Early tenure',
        evidence_summary: `Joined current employer ${roundTo(tenureMonths, 0)} months ago; early tenure is associated with lower mobility in this baseline.`,
        source_name: 'Career history (recorded)',
        detected_at: employerStart,
        relevance: 1,
        contribution: cc.early_tenure_points,
        evidence_confidence: 'medium',
      });
    } else if (priorByEmployer.size >= cc.min_prior_roles_for_tenure) {
      const avgPrior = [...priorByEmployer.values()].reduce((a, b) => a + b, 0) / priorByEmployer.size;
      const ratio = avgPrior > 0 ? tenureMonths / avgPrior : 0;
      const t = clamp((ratio - cc.tenure_ratio_start) / cc.tenure_ratio_span, 0, 1);
      const contribution = roundTo(cc.tenure_weight * t, 2);
      if (contribution >= 0.05) {
        evidence.push({
          category: 'career_pattern',
          evidence_type: 'derived',
          company_signal_id: null,
          label: 'Tenure pattern',
          evidence_summary: `${fmtYears(tenureMonths)} at current employer vs. an average of ${fmtYears(avgPrior)} at ${priorByEmployer.size} previous employers (${roundTo(ratio, 1).toFixed(1)}× usual tenure).`,
          source_name: 'Career history (recorded)',
          detected_at: null,
          relevance: roundTo(t, 2),
          contribution,
          evidence_confidence: priorByEmployer.size >= 3 ? 'high' : 'medium',
        });
      }
    } else {
      missing.push('Fewer than two previous employers recorded, so the tenure pattern was not assessed.');
    }
  }

  if (roleStart && employerStart && daysBetween(employerStart, asOf) / DAYS_PER_MONTH >= cc.early_tenure_months) {
    const monthsInRole = daysBetween(roleStart, asOf) / DAYS_PER_MONTH;
    const t = clamp((monthsInRole - cc.promotion_gap_start_months) / cc.promotion_gap_span_months, 0, 1);
    const contribution = roundTo(cc.promotion_gap_weight * t, 2);
    if (contribution >= 0.05) {
      evidence.push({
        category: 'career_pattern',
        evidence_type: 'derived',
        company_signal_id: null,
        label: 'Time since last role change',
        evidence_summary: `${fmtYears(monthsInRole)} in current role without a recorded title change.`,
        source_name: 'Career history (recorded)',
        detected_at: roleStart,
        relevance: roundTo(t, 2),
        contribution,
        evidence_confidence: 'medium',
      });
    }
  }

  // ---- 3. Workforce trend ----
  const wf = config.workforce;
  const hc = input.company?.headcount_change_12m_pct;
  if (input.company && (hc === null || hc === undefined)) {
    missing.push('Company headcount trend not available.');
  } else if (input.company && hc !== null && hc !== undefined) {
    if (hc <= wf.contraction_threshold_pct) {
      const t = clamp(hc / wf.contraction_full_pct, 0, 1);
      evidence.push({
        category: 'workforce',
        evidence_type: 'derived',
        company_signal_id: null,
        label: 'Headcount contraction',
        evidence_summary: `${input.company.name} headcount changed ${hc}% over 12 months.`,
        source_name: 'Company workforce data',
        detected_at: null,
        relevance: roundTo(t, 2),
        contribution: roundTo(wf.contraction_weight * t, 2),
        evidence_confidence: 'medium',
      });
    } else if (hc >= wf.growth_threshold_pct) {
      evidence.push({
        category: 'workforce',
        evidence_type: 'derived',
        company_signal_id: null,
        label: 'Headcount growth',
        evidence_summary: `${input.company.name} headcount grew ${hc}% over 12 months; growth is associated with lower mobility in this baseline.`,
        source_name: 'Company workforce data',
        detected_at: null,
        relevance: 1,
        contribution: wf.growth_points,
        evidence_confidence: 'medium',
      });
    }
  }

  // ---- 4. Recruitment outcomes (not yet available in v1) ----
  missing.push('No recruitment outcome data recorded yet, so historical response patterns are not used.');

  // ---- Score ----
  const total = evidence.reduce((a, e) => a + e.contribution, 0);
  const raw = Math.max(config.min_raw_points, config.base_points + total);
  const score = clamp(roundTo(100 * (1 - Math.exp(-raw / config.saturation_points))), 0, 100);
  const band: LikelihoodBand =
    score >= config.bands.high ? 'high' : score >= config.bands.emerging ? 'emerging' : 'low';

  // ---- Forecast windows ----
  const w = config.windows;
  const positiveTotal = evidence.filter((e) => e.contribution > 0).reduce((a, e) => a + e.contribution, 0);
  const urgency = positiveTotal > 0 ? urgentPositive / positiveTotal : 0;
  const o90 = roundTo(score * w.max_outlook_share);
  const o60 = roundTo(o90 * (w.share_60_base + w.share_60_urgency * urgency));
  const o30 = roundTo(o90 * (w.share_30_base + w.share_30_urgency * urgency));
  const forecastWindow: ForecastWindow =
    o30 >= w.window_threshold ? '30' : o60 >= w.window_threshold ? '60' : o90 >= w.window_threshold ? '90' : 'beyond_90';

  // ---- Confidence ----
  const c = config.confidence;
  const meaningful = evidence.filter((e) => Math.abs(e.contribution) >= 0.5);
  const coverage = Math.min(1, meaningful.length / c.coverage_saturation);
  const diversity = Math.min(1, new Set(meaningful.map((e) => e.category)).size / c.diversity_saturation);
  const dated = meaningful.filter((e) => e.detected_at).map((e) => daysBetween(e.detected_at as string, asOf));
  const freshnessDays = dated.length ? Math.min(...dated) : null;
  const freshness =
    freshnessDays === null
      ? 0
      : clamp(1 - (freshnessDays - c.freshness_full_days) / (c.freshness_zero_days - c.freshness_full_days), 0, 1);
  const quality = meaningful.length
    ? meaningful.reduce((a, e) => a + (confFactor[e.evidence_confidence] ?? 0.5), 0) / meaningful.length
    : 0;
  const confScore = roundTo(
    clamp(
      c.coverage_weight * coverage +
        c.diversity_weight * diversity +
        c.freshness_weight * freshness +
        c.evidence_quality_weight * quality -
        c.missing_info_penalty * missing.length,
      0,
      1,
    ),
    2,
  );
  const confidence: ConfidenceLevel =
    confScore >= c.high_threshold ? 'high' : confScore >= c.medium_threshold ? 'medium' : 'low';

  // ---- Explanation ----
  evidence.sort((a, b) => b.contribution - a.contribution);
  const top = evidence.filter((e) => e.contribution > 0).slice(0, 3);
  const bandText = band === 'high' ? 'elevated' : band === 'emerging' ? 'emerging' : 'low';
  const explanation =
    (top.length
      ? `Estimated mobility likelihood is ${bandText} (${score}/100). Main contributing factors: ${top
          .map((e) => e.label.toLowerCase())
          .join('; ')}.`
      : `Estimated mobility likelihood is ${bandText} (${score}/100). Limited supporting evidence was found.`) +
    ' This is a baseline rules estimate, not a confirmed intention to change employer.';

  return {
    model_version: config.model_version,
    as_of: asOf,
    raw_points: roundTo(raw, 2),
    score,
    likelihood_band: band,
    outlook_30: o30,
    outlook_60: o60,
    outlook_90: o90,
    forecast_window: forecastWindow,
    confidence,
    confidence_score: confScore,
    explanation,
    data_freshness_days: freshnessDays,
    missing_information: missing,
    evidence,
  };
}
