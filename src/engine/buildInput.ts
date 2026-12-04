import type { Company, CompanySignal, Professional, ProfessionalExperience } from '@/data/types';
import type { EngineInput } from './baseline';

/** Build the engine's JSON input for one professional from stored records. */
export function buildEngineInput(args: {
  asOf: string;
  professional: Professional;
  experience: ProfessionalExperience[];
  company: Company | null;
  companySignals: CompanySignal[];
}): EngineInput {
  const { asOf, professional, experience, company, companySignals } = args;
  return {
    as_of: asOf,
    professional: {
      id: professional.id,
      job_function: professional.job_function,
      current_role_start: professional.current_role_start,
    },
    experience: experience
      .filter((e) => e.start_date <= asOf)
      .map((e) => ({
        company_id: e.company_id,
        company_name: e.company_name,
        title: e.title,
        seniority: e.seniority,
        start_date: e.start_date,
        // Roles that ended after the assessment date were still ongoing then.
        end_date: e.end_date && e.end_date <= asOf ? e.end_date : null,
        is_current: e.is_current || (e.end_date !== null && e.end_date > asOf),
      })),
    company: company
      ? { id: company.id, name: company.name, headcount_change_12m_pct: company.headcount_change_12m_pct }
      : null,
    company_signals: companySignals
      .filter((s) => s.company_id === company?.id && s.detected_at <= asOf)
      .map((s) => ({
        id: s.id,
        signal_type: s.signal_type,
        category: s.category,
        title: s.title,
        summary: s.summary,
        detected_at: s.detected_at,
        magnitude: s.magnitude,
        direction: s.direction,
        affected_functions: s.affected_functions,
        evidence_confidence: s.evidence_confidence,
        source_name: s.source_name,
      })),
  };
}
