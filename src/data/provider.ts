import type {
  AuditEntry,
  CorrectionRequestType,
  DataCorrectionRequest,
  Job,
  MarketData,
  Organisation,
  OrganisationMember,
  OrgRole,
  TalentList,
  TalentListMember,
  UserProfile,
} from './types';

export interface Session {
  user: UserProfile;
  organisation: Organisation;
  role: OrgRole;
}

/**
 * The single contract every page uses to read and write data.
 * Two implementations exist:
 *   - demoProvider:     synthetic data in the browser (no account needed)
 *   - supabaseProvider: the real Postgres database, protected by row-level security
 * Swapping back ends never requires changing a page.
 */
export interface DataProvider {
  readonly mode: 'demo' | 'supabase';

  // Authentication
  getSession(): Promise<Session | null>;
  signIn(input: { email: string; password: string; demoRole?: OrgRole }): Promise<Session>;
  signUp?(input: { email: string; password: string; fullName: string; organisationName: string }): Promise<{ needsConfirmation: boolean }>;
  signOut(): Promise<void>;

  // Shared market intelligence (read-only for customers)
  getMarketData(): Promise<MarketData>;

  // Organisation-scoped data
  getMembers(): Promise<OrganisationMember[]>;
  getJobs(): Promise<Job[]>;
  getTalentLists(): Promise<{ lists: TalentList[]; members: TalentListMember[] }>;
  createTalentList(input: { name: string; description?: string }): Promise<TalentList>;
  addToList(listId: string, professionalIds: string[]): Promise<void>;
  removeFromList(listId: string, professionalId: string): Promise<void>;
  getMonitoredCompanyIds(): Promise<string[]>;
  setMonitored(companyId: string, monitored: boolean): Promise<void>;
  recordAudit(action: string, entity?: { type: string; id?: string | null }, metadata?: Record<string, unknown>): Promise<void>;
  getAuditLog(): Promise<AuditEntry[]>;
  createCorrectionRequest(input: { professionalId: string | null; type: CorrectionRequestType; details: string }): Promise<DataCorrectionRequest>;
  getCorrectionRequests(): Promise<DataCorrectionRequest[]>;
  updateProfile(input: { full_name: string; job_title: string | null }): Promise<UserProfile>;
  updateOrganisation(input: { name: string; data_retention_days: number }): Promise<Organisation>;
}
