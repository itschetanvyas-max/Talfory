/**
 * Supabase back end. Uses only the public "anon" key: every query runs as the
 * signed-in user and the database's row-level security policies decide what
 * they may see or change (see supabase/migrations/0002_rls.sql).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DataProvider, Session } from './provider';
import type {
  AuditEntry,
  PredictionOutcome,
  PredictionReview,
  RecruitmentActivity,
  Company,
  CompanySignal,
  DataCorrectionRequest,
  DataSource,
  Job,
  MarketData,
  Organisation,
  OrganisationMember,
  OrgRole,
  Prediction,
  PredictionEvidence,
  Professional,
  ProfessionalExperience,
  ProfessionalSignal,
  ProfessionalSkill,
  TalentList,
  TalentListMember,
  UserProfile,
} from './types';

const PAGE = 1000;

export function createSupabaseProvider(url: string, anonKey: string): DataProvider {
  const sb: SupabaseClient = createClient(url, anonKey);
  let sessionCache: Session | null = null;
  let marketCache: MarketData | null = null;

  const fail = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };

  /** Reads a whole table in pages (PostgREST caps each response). */
  async function selectAll<T>(table: string, order = 'id'): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sb.from(table).select('*').order(order).range(from, from + PAGE - 1);
      fail(error);
      out.push(...((data ?? []) as T[]));
      if (!data || data.length < PAGE) break;
    }
    return out;
  }

  async function requireSession(): Promise<Session> {
    const s = sessionCache ?? (await provider.getSession());
    if (!s) throw new Error('Not signed in.');
    return s;
  }

  const provider: DataProvider = {
    mode: 'supabase',

    async getSession() {
      const { data } = await sb.auth.getSession();
      const authUser = data.session?.user;
      if (!authUser) {
        sessionCache = null;
        return null;
      }
      const { data: user, error: uErr } = await sb.from('users').select('*').eq('id', authUser.id).single();
      fail(uErr);
      const { data: membership, error: mErr } = await sb
        .from('organisation_members')
        .select('role, organisations(*)')
        .eq('user_id', authUser.id)
        .order('created_at')
        .limit(1)
        .single();
      fail(mErr);
      const m = membership as unknown as { role: OrgRole; organisations: Organisation };
      sessionCache = { user: user as UserProfile, organisation: m.organisations, role: m.role };
      return sessionCache;
    },

    async signIn({ email, password }) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      fail(error);
      const s = await provider.getSession();
      if (!s) throw new Error('Signed in, but no organisation membership was found for this account.');
      await provider.recordAudit('auth.sign_in', { type: 'user', id: s.user.id });
      return s;
    },

    async signUp({ email, password, fullName, organisationName }) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        // Return to the site the person signed up on (must be in Supabase Auth → Redirect URLs).
        options: { data: { full_name: fullName, organisation_name: organisationName }, emailRedirectTo: window.location.origin },
      });
      fail(error);
      return { needsConfirmation: !data.session };
    },

    async signOut() {
      await sb.auth.signOut();
      sessionCache = null;
      marketCache = null;
    },

    async getMarketData() {
      if (marketCache) return marketCache;
      const [dataSources, companies, companySignals, professionals, experience, skills, professionalSignals, predictions, evidence] =
        await Promise.all([
          selectAll<DataSource>('data_sources'),
          selectAll<Company>('companies'),
          selectAll<CompanySignal>('company_signals'),
          selectAll<Professional>('professionals'),
          selectAll<ProfessionalExperience>('professional_experience'),
          selectAll<ProfessionalSkill>('professional_skills'),
          selectAll<ProfessionalSignal>('professional_signals'),
          selectAll<Prediction>('predictions'),
          selectAll<PredictionEvidence>('prediction_evidence'),
        ]);
      // Postgres numeric columns arrive as strings; normalise to numbers.
      const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
      marketCache = {
        dataSources,
        companies: companies.map((c) => ({ ...c, headcount_change_12m_pct: num(c.headcount_change_12m_pct) })),
        companySignals: companySignals.map((s) => ({ ...s, magnitude: Number(s.magnitude) })),
        professionals,
        experience,
        skills,
        professionalSignals,
        predictions: predictions.map((p) => ({ ...p, confidence_score: Number(p.confidence_score) })),
        evidence: evidence.map((e) => ({ ...e, relevance: Number(e.relevance), contribution: Number(e.contribution) })),
      };
      return marketCache;
    },

    async getMembers() {
      const s = await requireSession();
      const { data, error } = await sb
        .from('organisation_members')
        .select('organisation_id, user_id, role, created_at, users(full_name, email)')
        .eq('organisation_id', s.organisation.id);
      fail(error);
      return (data ?? []).map((r) => {
        const row = r as unknown as OrganisationMember & { users: { full_name: string | null; email: string } };
        return { ...row, full_name: row.users?.full_name ?? null, email: row.users?.email ?? '' };
      });
    },

    async getJobs() {
      const s = await requireSession();
      const { data, error } = await sb.from('jobs').select('*').eq('organisation_id', s.organisation.id).order('created_at', { ascending: false });
      fail(error);
      return (data ?? []) as Job[];
    },

    async getTalentLists() {
      const s = await requireSession();
      const { data: lists, error } = await sb.from('talent_lists').select('*').eq('organisation_id', s.organisation.id).order('created_at');
      fail(error);
      const ids = (lists ?? []).map((l) => l.id);
      const { data: members, error: mErr } = ids.length
        ? await sb.from('talent_list_members').select('*').in('list_id', ids)
        : { data: [], error: null };
      fail(mErr);
      return { lists: (lists ?? []) as TalentList[], members: (members ?? []) as TalentListMember[] };
    },

    async createTalentList({ name, description }) {
      const s = await requireSession();
      const { data, error } = await sb
        .from('talent_lists')
        .insert({ organisation_id: s.organisation.id, name: name.trim(), description: description?.trim() || null, created_by: s.user.id })
        .select()
        .single();
      fail(error);
      await provider.recordAudit('talent_list.create', { type: 'talent_list', id: data.id }, { name });
      return data as TalentList;
    },

    async addToList(listId, professionalIds) {
      const s = await requireSession();
      const rows = [...new Set(professionalIds)].map((id) => ({ list_id: listId, professional_id: id, added_by: s.user.id }));
      const { error } = await sb.from('talent_list_members').upsert(rows, { onConflict: 'list_id,professional_id', ignoreDuplicates: true });
      fail(error);
      await provider.recordAudit('talent_list.add', { type: 'talent_list', id: listId }, { professional_ids: professionalIds });
    },

    async removeFromList(listId, professionalId) {
      const { error } = await sb.from('talent_list_members').delete().eq('list_id', listId).eq('professional_id', professionalId);
      fail(error);
      await provider.recordAudit('talent_list.remove', { type: 'talent_list', id: listId }, { professional_id: professionalId });
    },

    async getMonitoredCompanyIds() {
      const s = await requireSession();
      const { data, error } = await sb.from('monitored_companies').select('company_id').eq('organisation_id', s.organisation.id);
      fail(error);
      return (data ?? []).map((r) => r.company_id as string);
    },

    async setMonitored(companyId, monitored) {
      const s = await requireSession();
      const q = monitored
        ? sb.from('monitored_companies').upsert({ organisation_id: s.organisation.id, company_id: companyId, added_by: s.user.id }, { ignoreDuplicates: true })
        : sb.from('monitored_companies').delete().eq('organisation_id', s.organisation.id).eq('company_id', companyId);
      const { error } = await q;
      fail(error);
      await provider.recordAudit(monitored ? 'company.monitor' : 'company.unmonitor', { type: 'company', id: companyId });
    },

    async recordAudit(action, entity, metadata = {}) {
      const s = sessionCache;
      if (!s) return;
      // Audit failures must never block the user's action; log to console instead.
      const { error } = await sb.from('audit_log').insert({
        organisation_id: s.organisation.id,
        user_id: s.user.id,
        action,
        entity_type: entity?.type ?? null,
        entity_id: entity?.id ?? null,
        metadata,
      });
      if (error) console.warn('Audit log write failed:', error.message);
    },

    async getAuditLog() {
      const s = await requireSession();
      const { data, error } = await sb.from('audit_log').select('*').eq('organisation_id', s.organisation.id).order('created_at', { ascending: false }).limit(500);
      fail(error);
      return (data ?? []) as AuditEntry[];
    },

    async createCorrectionRequest({ professionalId, type, details }) {
      const s = await requireSession();
      const { data, error } = await sb
        .from('data_corrections')
        .insert({ organisation_id: s.organisation.id, professional_id: professionalId, request_type: type, details: details.trim(), requested_by: s.user.id })
        .select()
        .single();
      fail(error);
      await provider.recordAudit('data_request.create', { type: 'professional', id: professionalId }, { request_type: type });
      return data as DataCorrectionRequest;
    },

    async getCorrectionRequests() {
      const s = await requireSession();
      const { data, error } = await sb.from('data_corrections').select('*').eq('organisation_id', s.organisation.id).order('created_at', { ascending: false });
      fail(error);
      return (data ?? []) as DataCorrectionRequest[];
    },

    async updateProfile(input) {
      const s = await requireSession();
      const { data, error } = await sb.from('users').update({ full_name: input.full_name.trim(), job_title: input.job_title?.trim() || null }).eq('id', s.user.id).select().single();
      fail(error);
      sessionCache = { ...s, user: data as UserProfile };
      await provider.recordAudit('user.update_profile', { type: 'user', id: s.user.id });
      return data as UserProfile;
    },

    async createJob(input) {
      const s = await requireSession();
      const { data, error } = await sb.from('jobs').insert({ ...input, organisation_id: s.organisation.id, created_by: s.user.id }).select().single();
      fail(error);
      await provider.recordAudit('job.create', { type: 'job', id: data.id }, { title: input.title });
      return data as Job;
    },

    async updateJobStatus(jobId, status) {
      const { error } = await sb.from('jobs').update({ status }).eq('id', jobId);
      fail(error);
      await provider.recordAudit('job.status', { type: 'job', id: jobId }, { status });
    },

    async saveRoleMatches(jobId, matches) {
      const s = await requireSession();
      const rows = matches.map((m) => ({ ...m, organisation_id: s.organisation.id, job_id: jobId }));
      const { error } = await sb.from('role_matches').upsert(rows, { onConflict: 'job_id,professional_id,matcher_version' });
      fail(error);
      await provider.recordAudit('role_match.save', { type: 'job', id: jobId }, { count: matches.length });
    },

    async getActivities() {
      const s = await requireSession();
      const { data, error } = await sb.from('recruitment_activities').select('*').eq('organisation_id', s.organisation.id).order('occurred_at', { ascending: false }).limit(2000);
      fail(error);
      return (data ?? []) as RecruitmentActivity[];
    },

    async recordActivity({ professionalId, predictionId, jobId, type, notes, occurredAt }) {
      const s = await requireSession();
      // Outcomes are derived by a database trigger (0004_feedback_review.sql).
      const { data, error } = await sb
        .from('recruitment_activities')
        .insert({ organisation_id: s.organisation.id, professional_id: professionalId, prediction_id: predictionId, job_id: jobId, activity_type: type, notes: notes?.trim() || null, occurred_at: occurredAt, recorded_by: s.user.id })
        .select()
        .single();
      fail(error);
      await provider.recordAudit('feedback.record', { type: 'professional', id: professionalId }, { activity_type: type });
      return data as RecruitmentActivity;
    },

    async getOutcomes() {
      const s = await requireSession();
      const { data, error } = await sb.from('prediction_outcomes').select('*').eq('organisation_id', s.organisation.id);
      fail(error);
      return (data ?? []) as PredictionOutcome[];
    },

    async getReviews() {
      const s = await requireSession();
      const { data, error } = await sb.from('prediction_reviews').select('*').eq('organisation_id', s.organisation.id).order('created_at', { ascending: false });
      fail(error);
      return (data ?? []) as PredictionReview[];
    },

    async reviewPrediction({ predictionId, status, note }) {
      const s = await requireSession();
      const { data, error } = await sb.from('prediction_reviews').insert({ organisation_id: s.organisation.id, prediction_id: predictionId, status, note: note?.trim() || null, reviewed_by: s.user.id }).select().single();
      fail(error);
      await provider.recordAudit('prediction.review', { type: 'prediction', id: predictionId }, { status });
      return data as PredictionReview;
    },

    async updateOrganisation(input) {
      const s = await requireSession();
      const { data, error } = await sb.from('organisations').update(input).eq('id', s.organisation.id).select().single();
      fail(error);
      sessionCache = { ...s, organisation: data as Organisation };
      await provider.recordAudit('organisation.update', { type: 'organisation', id: s.organisation.id }, { ...input });
      return data as Organisation;
    },
  };
  return provider;
}
