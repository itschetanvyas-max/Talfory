import type {
  Company,
  CompanySignal,
  MarketData,
  Prediction,
  PredictionEvidence,
  Professional,
  ProfessionalExperience,
  ProfessionalSignal,
} from '@/data/types';
import { computeCompanyIndex, type CompanyIndex } from '@/engine/companyIndex';

export interface TalentRow {
  professional: Professional;
  company: Company | null;
  prediction: Prediction | null;
  previous: Prediction | null;
  /** All assessments, oldest first. */
  history: Prediction[];
  evidence: PredictionEvidence[];
  skills: string[];
  experience: ProfessionalExperience[];
  previousEmployers: string[];
  publicSignals: ProfessionalSignal[];
  /** Short labels of the strongest positive evidence, for table display. */
  keySignals: string[];
  /** Company event types affecting the current employer in the last 12 months. */
  companyEventTypes: string[];
}

export interface CompanyRow {
  company: Company;
  signals: CompanySignal[]; // newest first
  index: CompanyIndex;
  professionals: TalentRow[];
}

export interface MarketIndex {
  data: MarketData;
  /** "Today" for the dataset: the newest assessment date. */
  asOf: string;
  rows: TalentRow[];
  rowById: Map<string, TalentRow>;
  companyById: Map<string, Company>;
  companies: CompanyRow[];
  companyRowById: Map<string, CompanyRow>;
  signalsNewestFirst: CompanySignal[];
  allPredictions: Prediction[];
  options: {
    locations: string[];
    industries: string[];
    functions: string[];
    seniorities: string[];
    companies: Array<{ value: string; label: string }>;
    skills: string[];
    eventTypes: string[];
  };
}

const groupBy = <T, K>(arr: T[], key: (t: T) => K) => {
  const m = new Map<K, T[]>();
  for (const x of arr) {
    const k = key(x);
    const list = m.get(k);
    if (list) list.push(x);
    else m.set(k, [x]);
  }
  return m;
};
const uniqSorted = (arr: string[]) => [...new Set(arr)].sort((a, b) => a.localeCompare(b));

export function buildIndex(data: MarketData): MarketIndex {
  const companyById = new Map(data.companies.map((c) => [c.id, c]));
  const predsByProf = groupBy([...data.predictions].sort((a, b) => a.assessed_at.localeCompare(b.assessed_at)), (p) => p.professional_id);
  const evidenceByPred = groupBy(data.evidence, (e) => e.prediction_id);
  const skillsByProf = groupBy(data.skills, (s) => s.professional_id);
  const expByProf = groupBy(data.experience, (e) => e.professional_id);
  const pubByProf = groupBy(data.professionalSignals, (s) => s.professional_id);
  const signalsNewestFirst = [...data.companySignals].sort((a, b) => b.detected_at.localeCompare(a.detected_at));
  const signalsByCompany = groupBy(signalsNewestFirst, (s) => s.company_id);
  const asOf = (data.predictions.map((p) => p.assessed_at).sort().at(-1) ?? new Date().toISOString()).slice(0, 10);
  const yearAgo = new Date(Date.parse(asOf) - 365 * 86_400_000).toISOString().slice(0, 10);

  const rows: TalentRow[] = data.professionals.map((p) => {
    const history = predsByProf.get(p.id) ?? [];
    const prediction = history.find((h) => h.is_current) ?? history.at(-1) ?? null;
    const previous = prediction?.previous_prediction_id ? (history.find((h) => h.id === prediction.previous_prediction_id) ?? null) : null;
    const evidence = prediction ? [...(evidenceByPred.get(prediction.id) ?? [])].sort((a, b) => b.contribution - a.contribution) : [];
    const experience = [...(expByProf.get(p.id) ?? [])].sort((a, b) => b.start_date.localeCompare(a.start_date));
    const company = p.current_company_id ? (companyById.get(p.current_company_id) ?? null) : null;
    return {
      professional: p,
      company,
      prediction,
      previous,
      history,
      evidence,
      skills: (skillsByProf.get(p.id) ?? []).map((s) => s.skill),
      experience,
      previousEmployers: uniqSorted(experience.filter((e) => e.company_id !== p.current_company_id).map((e) => e.company_name)),
      publicSignals: pubByProf.get(p.id) ?? [],
      keySignals: evidence.filter((e) => e.contribution > 0).slice(0, 2).map((e) => e.label),
      companyEventTypes: uniqSorted((signalsByCompany.get(p.current_company_id ?? '') ?? []).filter((s) => s.detected_at >= yearAgo).map((s) => s.signal_type)),
    };
  });
  const rowById = new Map(rows.map((r) => [r.professional.id, r]));
  const rowsByCompany = groupBy(rows, (r) => r.professional.current_company_id);

  const companies: CompanyRow[] = data.companies
    .map((c) => {
      const signals = signalsByCompany.get(c.id) ?? [];
      return { company: c, signals, index: computeCompanyIndex(c, signals, asOf), professionals: rowsByCompany.get(c.id) ?? [] };
    })
    .sort((a, b) => b.index.index - a.index.index);

  return {
    data,
    asOf,
    rows,
    rowById,
    companyById,
    companies,
    companyRowById: new Map(companies.map((c) => [c.company.id, c])),
    signalsNewestFirst,
    allPredictions: data.predictions,
    options: {
      locations: uniqSorted(data.professionals.map((p) => p.location)),
      industries: uniqSorted(data.companies.map((c) => c.industry)),
      functions: uniqSorted(data.professionals.map((p) => p.job_function)),
      seniorities: ['junior', 'mid', 'senior', 'lead', 'head', 'director', 'vp', 'c_level'].filter((s) => data.professionals.some((p) => p.seniority === s)),
      companies: [...data.companies].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: c.name })),
      skills: uniqSorted(data.skills.map((s) => s.skill)),
      eventTypes: uniqSorted(data.companySignals.map((s) => s.signal_type)),
    },
  };
}
