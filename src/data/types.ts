/**
 * Domain types shared by the UI, the data providers, the seed generator and
 * the scoring engine. They mirror the Postgres schema in
 * supabase/migrations/0001_schema.sql (snake_case column names are kept so
 * rows from Supabase can be used directly).
 */

export type ISODate = string; // 'YYYY-MM-DD'
export type ISODateTime = string; // full ISO timestamp

// ---------- Provenance ----------

export type DataSourceKind =
  | 'synthetic'
  | 'public_announcement'
  | 'news'
  | 'professional_data_provider'
  | 'ats'
  | 'job_board'
  | 'manual_entry';

export interface DataSource {
  id: string;
  name: string;
  kind: DataSourceKind;
  provider: string | null;
  permitted_usage: string;
  legal_basis: string | null;
  licence_notes: string | null;
  retention_days: number | null;
  is_synthetic: boolean;
  created_at: ISODateTime;
}

// ---------- Companies ----------

export type CompanySizeBand = '1-50' | '51-200' | '201-500' | '501-1000' | '1001-5000' | '5000+';

export interface Company {
  id: string;
  name: string;
  industry: string;
  location: string;
  country: string;
  size_band: CompanySizeBand;
  employee_count: number | null;
  headcount_change_12m_pct: number | null;
  website: string | null;
  founded_year: number | null;
  description: string | null;
  data_source_id: string;
  is_synthetic: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export const COMPANY_SIGNAL_TYPES = [
  'layoff',
  'restructuring',
  'acquisition',
  'merger',
  'funding',
  'leadership_change',
  'performance_change',
  'headcount_change',
  'department_change',
  'team_expansion',
  'team_contraction',
  'workforce_announcement',
  'industry_development',
] as const;
export type CompanySignalType = (typeof COMPANY_SIGNAL_TYPES)[number];

/** Signal category 1 (company events) or 3 (workforce intelligence). */
export type CompanySignalCategory = 'company_event' | 'workforce';

export type EvidenceConfidence = 'low' | 'medium' | 'high';
export type Direction = 'positive' | 'negative' | 'neutral';

export interface CompanySignal {
  id: string;
  company_id: string;
  signal_type: CompanySignalType;
  category: CompanySignalCategory;
  title: string;
  summary: string;
  event_date: ISODate;
  detected_at: ISODate;
  /** 0–1: how large the event is relative to the company. */
  magnitude: number;
  direction: Direction;
  /** Job functions most affected; null means company-wide. */
  affected_functions: string[] | null;
  evidence_confidence: EvidenceConfidence;
  source_name: string;
  source_url: string | null;
  data_source_id: string;
  is_synthetic: boolean;
  created_at: ISODateTime;
}

// ---------- Professionals ----------

export const SENIORITY_LEVELS = [
  'junior',
  'mid',
  'senior',
  'lead',
  'head',
  'director',
  'vp',
  'c_level',
] as const;
export type Seniority = (typeof SENIORITY_LEVELS)[number];

export interface Professional {
  id: string;
  full_name: string;
  current_title: string;
  current_company_id: string | null;
  location: string;
  country: string;
  job_function: string;
  seniority: Seniority;
  years_experience: number;
  industry: string;
  summary: string | null;
  current_role_start: ISODate | null;
  data_source_id: string;
  is_synthetic: boolean;
  last_updated_at: ISODateTime;
  created_at: ISODateTime;
}

export interface ProfessionalExperience {
  id: string;
  professional_id: string;
  company_id: string | null;
  company_name: string;
  title: string;
  seniority: Seniority | null;
  start_date: ISODate;
  end_date: ISODate | null;
  is_current: boolean;
}

export interface ProfessionalSkill {
  id: string;
  professional_id: string;
  skill: string;
  years: number | null;
}

export type ProfessionalSignalType =
  | 'public_career_development'
  | 'role_change'
  | 'certification'
  | 'public_speaking';

export interface ProfessionalSignal {
  id: string;
  professional_id: string;
  signal_type: ProfessionalSignalType;
  summary: string;
  detected_at: ISODate;
  evidence_confidence: EvidenceConfidence;
  source_name: string;
  data_source_id: string;
  is_synthetic: boolean;
}

// ---------- Predictions ----------

export type LikelihoodBand = 'high' | 'emerging' | 'low';
export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type ForecastWindow = '30' | '60' | '90' | 'beyond_90';

export interface Prediction {
  id: string;
  professional_id: string;
  assessed_at: ISODateTime;
  model_version: string;
  /** Mobility likelihood index, 0–100. An uncalibrated baseline estimate. */
  score: number;
  likelihood_band: LikelihoodBand;
  /** Cumulative outlook indices (0–100) for each forecast period. */
  outlook_30: number;
  outlook_60: number;
  outlook_90: number;
  forecast_window: ForecastWindow;
  confidence: ConfidenceLevel;
  confidence_score: number;
  explanation: string;
  /** Age in days of the newest evidence at assessment time. Null when there is no evidence. */
  data_freshness_days: number | null;
  missing_information: string[];
  is_current: boolean;
  previous_prediction_id: string | null;
  review_status: 'unreviewed' | 'reviewed' | 'flagged';
}

export type EvidenceCategory = 'company_event' | 'workforce' | 'career_pattern' | 'recruitment_outcome';
/**
 * observed = a recorded fact (e.g. a company announcement);
 * derived  = a pattern the engine computed from observed records (e.g. tenure vs. past average).
 * The prediction itself is always a model estimate.
 */
export type EvidenceType = 'observed' | 'derived';

export interface PredictionEvidence {
  id: string;
  prediction_id: string;
  category: EvidenceCategory;
  evidence_type: EvidenceType;
  company_signal_id: string | null;
  professional_signal_id: string | null;
  label: string;
  evidence_summary: string;
  source_name: string;
  detected_at: ISODate | null;
  /** 0–1: how relevant the evidence is to this professional. */
  relevance: number;
  /** Points this evidence added to (or removed from) the raw score. */
  contribution: number;
  evidence_confidence: EvidenceConfidence;
}

// ---------- Organisation-scoped data ----------

export type OrgRole = 'owner' | 'admin' | 'recruiter' | 'viewer';

export interface Organisation {
  id: string;
  name: string;
  plan: string;
  data_retention_days: number;
  created_at: ISODateTime;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  job_title: string | null;
  created_at: ISODateTime;
}

export interface OrganisationMember {
  organisation_id: string;
  user_id: string;
  role: OrgRole;
  full_name: string | null;
  email: string;
  created_at: ISODateTime;
}

export interface Job {
  id: string;
  organisation_id: string;
  title: string;
  description: string;
  required_skills: string[];
  min_years_experience: number | null;
  seniority: Seniority | null;
  location: string | null;
  remote_policy: 'onsite' | 'hybrid' | 'remote' | null;
  industry: string | null;
  job_function: string | null;
  status: 'open' | 'paused' | 'closed';
  is_synthetic: boolean;
  created_at: ISODateTime;
}

export interface TalentList {
  id: string;
  organisation_id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_by: string | null;
  created_at: ISODateTime;
}

export interface TalentListMember {
  list_id: string;
  professional_id: string;
  added_by: string | null;
  added_at: ISODateTime;
}

export interface MonitoredCompany {
  organisation_id: string;
  company_id: string;
  added_by: string | null;
  created_at: ISODateTime;
}

export interface AuditEntry {
  id: string;
  organisation_id: string;
  user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: ISODateTime;
}

export type CorrectionRequestType = 'correction' | 'deletion' | 'access' | 'objection';

export interface DataCorrectionRequest {
  id: string;
  organisation_id: string;
  professional_id: string | null;
  request_type: CorrectionRequestType;
  details: string;
  status: 'open' | 'in_review' | 'resolved' | 'rejected';
  requested_by: string | null;
  created_at: ISODateTime;
}

/** All shared market-intelligence data, loaded once and cached. */
export interface MarketData {
  dataSources: DataSource[];
  companies: Company[];
  companySignals: CompanySignal[];
  professionals: Professional[];
  experience: ProfessionalExperience[];
  skills: ProfessionalSkill[];
  professionalSignals: ProfessionalSignal[];
  predictions: Prediction[];
  evidence: PredictionEvidence[];
}

// ---------- Phase 4: role matching, feedback, review ----------

export const ACTIVITY_TYPES = [
  'contacted',
  'replied',
  'interested',
  'not_interested',
  'screening_completed',
  'interview_completed',
  'offer_made',
  'hired',
  'no_response',
  'outcome_unknown',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface RecruitmentActivity {
  id: string;
  organisation_id: string;
  professional_id: string;
  job_id: string | null;
  prediction_id: string | null;
  activity_type: ActivityType;
  notes: string | null;
  occurred_at: ISODateTime;
  recorded_by: string | null;
  created_at: ISODateTime;
}

export type OutcomeType =
  | 'moved_within_window'
  | 'moved_after_window'
  | 'did_not_move'
  | 'responded_positively'
  | 'responded_negatively'
  | 'no_response'
  | 'unknown';

export interface PredictionOutcome {
  id: string;
  organisation_id: string;
  prediction_id: string;
  outcome: OutcomeType;
  outcome_observed_at: ISODateTime;
  days_from_prediction: number | null;
  source: string;
  recorded_by: string | null;
  created_at: ISODateTime;
}

export interface RoleMatch {
  id: string;
  organisation_id: string;
  job_id: string;
  professional_id: string;
  fit_score: number;
  skills_match: number;
  experience_match: number;
  location_match: number;
  explanation: string;
  matcher_version: string;
  prediction_id: string | null;
  created_at: ISODateTime;
}

export type ReviewStatus = 'reviewed' | 'flagged';

/** An organisation's human review of a (shared) prediction. */
export interface PredictionReview {
  id: string;
  organisation_id: string;
  prediction_id: string;
  status: ReviewStatus;
  note: string | null;
  reviewed_by: string | null;
  created_at: ISODateTime;
}

export type JobInput = Omit<Job, 'id' | 'organisation_id' | 'is_synthetic' | 'created_at'>;
