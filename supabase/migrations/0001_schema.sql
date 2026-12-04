-- =====================================================================
-- Predictive Talent Intelligence — core schema
-- =====================================================================
-- Two kinds of data:
--   * Shared market intelligence (companies, signals, professionals,
--     predictions). Readable by signed-in customers; written only by
--     trusted server-side jobs (the service role).
--   * Customer data (jobs, lists, monitored companies, activities,
--     outcomes, audit log). Strictly isolated per organisation.
-- Row-level security is enabled in 0002_rls.sql.
-- =====================================================================

create extension if not exists pgcrypto;

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Organisations, users, membership
-- ---------------------------------------------------------------------
create table public.organisations (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(name) between 1 and 200),
  plan                text not null default 'pilot' check (plan in ('pilot', 'starter', 'growth', 'enterprise')),
  data_retention_days integer not null default 365 check (data_retention_days between 30 and 3650),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Application profile for each Supabase Auth user.
create table public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text,
  job_title   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.organisation_members (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id         uuid not null references public.users (id) on delete cascade,
  role            text not null default 'recruiter' check (role in ('owner', 'admin', 'recruiter', 'viewer')),
  created_at      timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index organisation_members_user_idx on public.organisation_members (user_id);

-- ---------------------------------------------------------------------
-- Data provenance
-- ---------------------------------------------------------------------
create table public.data_sources (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  kind            text not null check (kind in ('synthetic', 'public_announcement', 'news', 'professional_data_provider', 'ats', 'job_board', 'manual_entry')),
  provider        text,
  permitted_usage text not null,           -- what the licence / terms allow
  legal_basis     text,                    -- e.g. GDPR Art. 6(1)(f) legitimate interests, with LIA reference
  licence_notes   text,
  retention_days  integer,
  is_synthetic    boolean not null default false,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Companies and company-level signals (signal categories 1 and 3)
-- ---------------------------------------------------------------------
create table public.companies (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null,
  industry                  text not null,
  location                  text not null,
  country                   text not null default 'United Kingdom',
  size_band                 text not null check (size_band in ('1-50', '51-200', '201-500', '501-1000', '1001-5000', '5000+')),
  employee_count            integer check (employee_count >= 0),
  headcount_change_12m_pct  numeric(6, 2),
  website                   text,
  founded_year              integer,
  description               text,
  data_source_id            uuid not null references public.data_sources (id),
  is_synthetic              boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
create index companies_industry_idx on public.companies (industry);
create index companies_location_idx on public.companies (location);

create table public.company_signals (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies (id) on delete cascade,
  signal_type         text not null check (signal_type in ('layoff', 'restructuring', 'acquisition', 'merger', 'funding', 'leadership_change', 'performance_change', 'headcount_change', 'department_change', 'team_expansion', 'team_contraction', 'workforce_announcement', 'industry_development')),
  category            text not null check (category in ('company_event', 'workforce')),
  title               text not null,
  summary             text not null,
  event_date          date not null,
  detected_at         date not null,
  magnitude           numeric(4, 2) not null check (magnitude between 0 and 1),
  direction           text not null check (direction in ('positive', 'negative', 'neutral')),
  affected_functions  text[],
  evidence_confidence text not null check (evidence_confidence in ('low', 'medium', 'high')),
  source_name         text not null,
  source_url          text,
  data_source_id      uuid not null references public.data_sources (id),
  is_synthetic        boolean not null default false,
  created_at          timestamptz not null default now()
);
create index company_signals_company_idx on public.company_signals (company_id, detected_at desc);
create index company_signals_detected_idx on public.company_signals (detected_at desc);

-- ---------------------------------------------------------------------
-- Professionals (signal category 2: career patterns)
-- Deliberately NO columns for age, gender, ethnicity, health or other
-- sensitive characteristics. See docs/RESPONSIBLE_AI.md.
-- ---------------------------------------------------------------------
create table public.professionals (
  id                 uuid primary key default gen_random_uuid(),
  full_name          text not null,
  current_title      text not null,
  current_company_id uuid references public.companies (id) on delete set null,
  location           text not null,
  country            text not null default 'United Kingdom',
  job_function       text not null,
  seniority          text not null check (seniority in ('junior', 'mid', 'senior', 'lead', 'head', 'director', 'vp', 'c_level')),
  years_experience   integer not null check (years_experience between 0 and 60),
  industry           text not null,
  summary            text,
  current_role_start date,
  data_source_id     uuid not null references public.data_sources (id),
  is_synthetic       boolean not null default false,
  last_updated_at    timestamptz not null default now(),
  created_at         timestamptz not null default now()
);
create index professionals_company_idx on public.professionals (current_company_id);
create index professionals_function_idx on public.professionals (job_function, seniority);
create index professionals_location_idx on public.professionals (location);

create table public.professional_experience (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  company_id      uuid references public.companies (id) on delete set null,
  company_name    text not null,
  title           text not null,
  seniority       text check (seniority in ('junior', 'mid', 'senior', 'lead', 'head', 'director', 'vp', 'c_level')),
  start_date      date not null,
  end_date        date,
  is_current      boolean not null default false,
  check (end_date is null or end_date >= start_date)
);
create index professional_experience_prof_idx on public.professional_experience (professional_id);
create index professional_experience_company_idx on public.professional_experience (company_id);

create table public.professional_skills (
  id              uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals (id) on delete cascade,
  skill           text not null,
  years           integer,
  unique (professional_id, skill)
);
create index professional_skills_skill_idx on public.professional_skills (lower(skill));

create table public.professional_signals (
  id                  uuid primary key default gen_random_uuid(),
  professional_id     uuid not null references public.professionals (id) on delete cascade,
  signal_type         text not null check (signal_type in ('public_career_development', 'role_change', 'certification', 'public_speaking')),
  summary             text not null,
  detected_at         date not null,
  evidence_confidence text not null check (evidence_confidence in ('low', 'medium', 'high')),
  source_name         text not null,
  data_source_id      uuid not null references public.data_sources (id),
  is_synthetic        boolean not null default false
);
create index professional_signals_prof_idx on public.professional_signals (professional_id);

-- ---------------------------------------------------------------------
-- Predictions. Every assessment is kept (history); is_current marks the
-- latest one per professional.
-- ---------------------------------------------------------------------
create table public.predictions (
  id                     uuid primary key default gen_random_uuid(),
  professional_id        uuid not null references public.professionals (id) on delete cascade,
  assessed_at            timestamptz not null default now(),
  model_version          text not null,
  score                  integer not null check (score between 0 and 100),
  likelihood_band        text not null check (likelihood_band in ('high', 'emerging', 'low')),
  outlook_30             integer not null check (outlook_30 between 0 and 100),
  outlook_60             integer not null check (outlook_60 between 0 and 100),
  outlook_90             integer not null check (outlook_90 between 0 and 100),
  forecast_window        text not null check (forecast_window in ('30', '60', '90', 'beyond_90')),
  confidence             text not null check (confidence in ('low', 'medium', 'high')),
  confidence_score       numeric(4, 2) not null check (confidence_score between 0 and 1),
  explanation            text not null,
  data_freshness_days    integer,
  missing_information    text[] not null default '{}',
  is_current             boolean not null default true,
  previous_prediction_id uuid references public.predictions (id) on delete set null,
  review_status          text not null default 'unreviewed' check (review_status in ('unreviewed', 'reviewed', 'flagged'))
);
create index predictions_prof_idx on public.predictions (professional_id, assessed_at desc);
create unique index predictions_one_current_idx on public.predictions (professional_id) where is_current;
create index predictions_current_score_idx on public.predictions (score desc) where is_current;
create index predictions_window_idx on public.predictions (forecast_window) where is_current;

create table public.prediction_evidence (
  id                     uuid primary key default gen_random_uuid(),
  prediction_id          uuid not null references public.predictions (id) on delete cascade,
  category               text not null check (category in ('company_event', 'workforce', 'career_pattern', 'recruitment_outcome')),
  evidence_type          text not null check (evidence_type in ('observed', 'derived')),
  company_signal_id      uuid references public.company_signals (id) on delete set null,
  professional_signal_id uuid references public.professional_signals (id) on delete set null,
  label                  text not null,
  evidence_summary       text not null,
  source_name            text not null,
  detected_at            date,
  relevance              numeric(4, 2) not null check (relevance between 0 and 1),
  contribution           numeric(6, 2) not null,
  evidence_confidence    text not null check (evidence_confidence in ('low', 'medium', 'high'))
);
create index prediction_evidence_pred_idx on public.prediction_evidence (prediction_id);

create view public.current_predictions with (security_invoker = true) as
  select * from public.predictions where is_current;

-- ---------------------------------------------------------------------
-- Customer (organisation-scoped) data
-- ---------------------------------------------------------------------
create table public.jobs (
  id                   uuid primary key default gen_random_uuid(),
  organisation_id      uuid not null references public.organisations (id) on delete cascade,
  title                text not null check (length(title) between 2 and 200),
  description          text not null default '',
  required_skills      text[] not null default '{}',
  min_years_experience integer check (min_years_experience between 0 and 60),
  seniority            text check (seniority in ('junior', 'mid', 'senior', 'lead', 'head', 'director', 'vp', 'c_level')),
  location             text,
  remote_policy        text check (remote_policy in ('onsite', 'hybrid', 'remote')),
  industry             text,
  job_function         text,
  status               text not null default 'open' check (status in ('open', 'paused', 'closed')),
  is_synthetic         boolean not null default false,
  created_by           uuid references public.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index jobs_org_idx on public.jobs (organisation_id, status);

-- Role-fit is stored separately from mobility likelihood on purpose.
create table public.role_matches (
  id                uuid primary key default gen_random_uuid(),
  organisation_id   uuid not null references public.organisations (id) on delete cascade,
  job_id            uuid not null references public.jobs (id) on delete cascade,
  professional_id   uuid not null references public.professionals (id) on delete cascade,
  fit_score         integer not null check (fit_score between 0 and 100),
  skills_match      numeric(4, 2),
  experience_match  numeric(4, 2),
  location_match    numeric(4, 2),
  explanation       text,
  matcher_version   text not null,
  prediction_id     uuid references public.predictions (id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (job_id, professional_id, matcher_version)
);
create index role_matches_job_idx on public.role_matches (job_id, fit_score desc);

create table public.talent_lists (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name            text not null check (length(name) between 1 and 120),
  description     text,
  is_default      boolean not null default false,
  created_by      uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index talent_lists_org_idx on public.talent_lists (organisation_id);

create table public.talent_list_members (
  list_id         uuid not null references public.talent_lists (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  added_by        uuid references public.users (id) on delete set null,
  added_at        timestamptz not null default now(),
  primary key (list_id, professional_id)
);

create table public.monitored_companies (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  company_id      uuid not null references public.companies (id) on delete cascade,
  added_by        uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  primary key (organisation_id, company_id)
);

-- Signal category 4: what actually happened when a recruiter acted.
create table public.recruitment_activities (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  job_id          uuid references public.jobs (id) on delete set null,
  prediction_id   uuid references public.predictions (id) on delete set null,
  activity_type   text not null check (activity_type in ('contacted', 'replied', 'interested', 'not_interested', 'screening_completed', 'interview_completed', 'offer_made', 'hired', 'no_response', 'outcome_unknown')),
  notes           text,
  occurred_at     timestamptz not null default now(),
  recorded_by     uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index recruitment_activities_org_idx on public.recruitment_activities (organisation_id, occurred_at desc);
create index recruitment_activities_pred_idx on public.recruitment_activities (prediction_id);

-- Final outcome per prediction, for backtesting and calibration.
create table public.prediction_outcomes (
  id                   uuid primary key default gen_random_uuid(),
  organisation_id      uuid not null references public.organisations (id) on delete cascade,
  prediction_id        uuid not null references public.predictions (id) on delete cascade,
  outcome              text not null check (outcome in ('moved_within_window', 'moved_after_window', 'did_not_move', 'responded_positively', 'responded_negatively', 'no_response', 'unknown')),
  outcome_observed_at  timestamptz not null default now(),
  days_from_prediction integer,
  source               text not null default 'recruiter_feedback',
  recorded_by          uuid references public.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (organisation_id, prediction_id)
);

-- Immutable record of important user actions.
create table public.audit_log (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id         uuid references public.users (id) on delete set null,
  action          text not null,
  entity_type     text,
  entity_id       uuid,
  metadata        jsonb not null default '{}',
  created_at      timestamptz not null default now()
);
create index audit_log_org_idx on public.audit_log (organisation_id, created_at desc);

-- Data-subject rights: correction, deletion, access and objection requests.
create table public.data_corrections (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  professional_id uuid references public.professionals (id) on delete set null,
  request_type    text not null check (request_type in ('correction', 'deletion', 'access', 'objection')),
  details         text not null check (length(details) between 5 and 4000),
  status          text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'rejected')),
  requested_by    uuid references public.users (id) on delete set null,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index data_corrections_org_idx on public.data_corrections (organisation_id, status);

-- updated_at triggers
create trigger organisations_updated_at before update on public.organisations for each row execute function public.set_updated_at();
create trigger users_updated_at before update on public.users for each row execute function public.set_updated_at();
create trigger companies_updated_at before update on public.companies for each row execute function public.set_updated_at();
create trigger jobs_updated_at before update on public.jobs for each row execute function public.set_updated_at();
