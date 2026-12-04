/**
 * Demo mode: runs entirely in the browser on the synthetic dataset.
 * Changes (lists, monitoring, audit entries, requests) are kept in this
 * browser's localStorage so they survive a page refresh.
 */
import type { DataProvider, Session } from './provider';
import type {
  AuditEntry,
  DataCorrectionRequest,
  MarketData,
  MonitoredCompany,
  Organisation,
  OrgRole,
  TalentList,
  TalentListMember,
  UserProfile,
} from './types';
import type { SeedFile } from '../../seed/generate';
import { daysSinceAnchor, shiftMarketDates } from './demo/dateShift';

const STORE_KEY = 'pti.demo.v1';
const SESSION_KEY = 'pti.demo.session';

interface DemoState {
  organisation: Organisation | null;
  users: Record<string, UserProfile>;
  talentLists: TalentList[] | null;
  talentListMembers: TalentListMember[] | null;
  monitored: MonitoredCompany[] | null;
  audit: AuditEntry[];
  corrections: DataCorrectionRequest[];
}

const emptyState = (): DemoState => ({ organisation: null, users: {}, talentLists: null, talentListMembers: null, monitored: null, audit: [], corrections: [] });

function uuid(): string {
  return crypto.randomUUID();
}

export function createDemoProvider(storage: Storage = window.localStorage): DataProvider {
  let seedPromise: Promise<SeedFile> | null = null;
  let marketCache: MarketData | null = null;

  const loadSeed = () => (seedPromise ??= import('./demo/seed.json').then((m) => (m.default ?? m) as unknown as SeedFile));

  const read = (): DemoState => {
    try {
      return { ...emptyState(), ...(JSON.parse(storage.getItem(STORE_KEY) ?? '{}') as Partial<DemoState>) };
    } catch {
      return emptyState();
    }
  };
  const write = (s: DemoState) => storage.setItem(STORE_KEY, JSON.stringify(s));

  const sessionRole = (): { userId: string; role: OrgRole } | null => {
    try {
      return JSON.parse(storage.getItem(SESSION_KEY) ?? 'null');
    } catch {
      return null;
    }
  };

  async function requireSession(): Promise<Session> {
    const s = await provider.getSession();
    if (!s) throw new Error('Not signed in.');
    return s;
  }

  function assertCanWrite(role: OrgRole) {
    if (role === 'viewer') throw new Error('Your role (viewer) has read-only access.');
  }

  const provider: DataProvider = {
    mode: 'demo',

    async getSession() {
      const s = sessionRole();
      if (!s) return null;
      const seed = await loadSeed();
      const state = read();
      const baseUser = seed.org.users.find((u) => u.id === s.userId) ?? seed.org.users[0];
      return {
        user: state.users[baseUser.id] ?? baseUser,
        organisation: state.organisation ?? seed.org.organisation,
        role: s.role,
      };
    },

    async signIn({ demoRole = 'owner' }) {
      const seed = await loadSeed();
      const member = seed.org.members.find((m) => m.role === demoRole) ?? seed.org.members[0];
      storage.setItem(SESSION_KEY, JSON.stringify({ userId: member.user_id, role: member.role }));
      const session = (await provider.getSession())!;
      await provider.recordAudit('auth.sign_in', { type: 'user', id: session.user.id }, { mode: 'demo' });
      return session;
    },

    async signOut() {
      storage.removeItem(SESSION_KEY);
    },

    async getMarketData() {
      if (marketCache) return marketCache;
      const seed = await loadSeed();
      marketCache = shiftMarketDates(seed.market, daysSinceAnchor(seed.meta.anchor_date));
      return marketCache;
    },

    async getMembers() {
      const seed = await loadSeed();
      const state = read();
      return seed.org.members.map((m) => {
        const u = state.users[m.user_id];
        return u ? { ...m, full_name: u.full_name } : m;
      });
    },

    async getJobs() {
      return (await loadSeed()).org.jobs;
    },

    async getTalentLists() {
      const seed = await loadSeed();
      const state = read();
      return { lists: state.talentLists ?? seed.org.talentLists, members: state.talentListMembers ?? seed.org.talentListMembers };
    },

    async createTalentList({ name, description }) {
      const session = await requireSession();
      assertCanWrite(session.role);
      const { lists, members } = await provider.getTalentLists();
      const trimmed = name.trim();
      if (!trimmed) throw new Error('List name is required.');
      if (lists.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) throw new Error('A list with this name already exists.');
      const list: TalentList = { id: uuid(), organisation_id: session.organisation.id, name: trimmed, description: description?.trim() || null, is_default: false, created_by: session.user.id, created_at: new Date().toISOString() };
      write({ ...read(), talentLists: [...lists, list], talentListMembers: members });
      await provider.recordAudit('talent_list.create', { type: 'talent_list', id: list.id }, { name: list.name });
      return list;
    },

    async addToList(listId, professionalIds) {
      const session = await requireSession();
      assertCanWrite(session.role);
      const { lists, members } = await provider.getTalentLists();
      if (!lists.some((l) => l.id === listId)) throw new Error('List not found.');
      const existing = new Set(members.filter((m) => m.list_id === listId).map((m) => m.professional_id));
      const added = [...new Set(professionalIds)].filter((id) => !existing.has(id));
      const now = new Date().toISOString();
      write({ ...read(), talentLists: lists, talentListMembers: [...members, ...added.map((id) => ({ list_id: listId, professional_id: id, added_by: session.user.id, added_at: now }))] });
      await provider.recordAudit('talent_list.add', { type: 'talent_list', id: listId }, { professional_ids: added });
    },

    async removeFromList(listId, professionalId) {
      const session = await requireSession();
      assertCanWrite(session.role);
      const { lists, members } = await provider.getTalentLists();
      write({ ...read(), talentLists: lists, talentListMembers: members.filter((m) => !(m.list_id === listId && m.professional_id === professionalId)) });
      await provider.recordAudit('talent_list.remove', { type: 'talent_list', id: listId }, { professional_id: professionalId });
    },

    async getMonitoredCompanyIds() {
      const seed = await loadSeed();
      return (read().monitored ?? seed.org.monitoredCompanies).map((m) => m.company_id);
    },

    async setMonitored(companyId, monitored) {
      const session = await requireSession();
      assertCanWrite(session.role);
      const seed = await loadSeed();
      const current = read().monitored ?? seed.org.monitoredCompanies;
      const next = monitored
        ? current.some((m) => m.company_id === companyId)
          ? current
          : [...current, { organisation_id: session.organisation.id, company_id: companyId, added_by: session.user.id, created_at: new Date().toISOString() }]
        : current.filter((m) => m.company_id !== companyId);
      write({ ...read(), monitored: next });
      await provider.recordAudit(monitored ? 'company.monitor' : 'company.unmonitor', { type: 'company', id: companyId });
    },

    async recordAudit(action, entity, metadata = {}) {
      const s = sessionRole();
      const seed = await loadSeed();
      const state = read();
      const entry: AuditEntry = {
        id: uuid(),
        organisation_id: seed.org.organisation.id,
        user_id: s?.userId ?? null,
        action,
        entity_type: entity?.type ?? null,
        entity_id: entity?.id ?? null,
        metadata,
        created_at: new Date().toISOString(),
      };
      write({ ...state, audit: [entry, ...state.audit].slice(0, 500) });
    },

    async getAuditLog() {
      const session = await requireSession();
      if (!['owner', 'admin'].includes(session.role)) throw new Error('Only owners and admins can view the audit log.');
      return read().audit;
    },

    async createCorrectionRequest({ professionalId, type, details }) {
      const session = await requireSession();
      if (details.trim().length < 5) throw new Error('Please describe the request (at least 5 characters).');
      const req: DataCorrectionRequest = {
        id: uuid(),
        organisation_id: session.organisation.id,
        professional_id: professionalId,
        request_type: type,
        details: details.trim(),
        status: 'open',
        requested_by: session.user.id,
        created_at: new Date().toISOString(),
      };
      const state = read();
      write({ ...state, corrections: [req, ...state.corrections] });
      await provider.recordAudit('data_request.create', { type: 'professional', id: professionalId }, { request_type: type });
      return req;
    },

    async getCorrectionRequests() {
      return read().corrections;
    },

    async updateProfile(input) {
      const session = await requireSession();
      const user = { ...session.user, full_name: input.full_name.trim(), job_title: input.job_title?.trim() || null };
      const state = read();
      write({ ...state, users: { ...state.users, [user.id]: user } });
      await provider.recordAudit('user.update_profile', { type: 'user', id: user.id });
      return user;
    },

    async updateOrganisation(input) {
      const session = await requireSession();
      if (!['owner', 'admin'].includes(session.role)) throw new Error('Only owners and admins can change organisation settings.');
      const org = { ...session.organisation, name: input.name.trim(), data_retention_days: input.data_retention_days };
      write({ ...read(), organisation: org });
      await provider.recordAudit('organisation.update', { type: 'organisation', id: org.id }, { ...input });
      return org;
    },
  };
  return provider;
}

/** Clears everything the demo stored in this browser. */
export function resetDemoData(storage: Storage = window.localStorage) {
  storage.removeItem(STORE_KEY);
}
