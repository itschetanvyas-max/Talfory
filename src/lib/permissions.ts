import type { OrgRole } from '@/data/types';

/**
 * What each role may do in the UI. Mirrors the database row-level security
 * policies (supabase/migrations/0002_rls.sql) — the database is the real
 * enforcement; this only hides controls a user cannot use.
 */
export type Permission =
  | 'lists.edit'
  | 'companies.monitor'
  | 'export'
  | 'org.manage'
  | 'team.manage'
  | 'audit.view'
  | 'feedback.record'
  | 'jobs.manage'
  | 'prediction.review'
  | 'data_request.create';

const MATRIX: Record<Permission, OrgRole[]> = {
  'lists.edit': ['owner', 'admin', 'recruiter'],
  'companies.monitor': ['owner', 'admin', 'recruiter'],
  export: ['owner', 'admin', 'recruiter'],
  'org.manage': ['owner', 'admin'],
  'team.manage': ['owner', 'admin'],
  'audit.view': ['owner', 'admin'],
  'feedback.record': ['owner', 'admin', 'recruiter'],
  'jobs.manage': ['owner', 'admin', 'recruiter'],
  'prediction.review': ['owner', 'admin', 'recruiter'],
  'data_request.create': ['owner', 'admin', 'recruiter', 'viewer'],
};

export const can = (role: OrgRole | undefined, p: Permission) => !!role && MATRIX[p].includes(role);
export const PERMISSION_MATRIX = MATRIX;

export const ROLE_LABEL: Record<OrgRole, string> = { owner: 'Owner', admin: 'Admin', recruiter: 'Recruiter', viewer: 'Viewer' };
export const ROLE_DESCRIPTION: Record<OrgRole, string> = {
  owner: 'Full access, including organisation settings, team and audit log.',
  admin: 'Manage team, settings and all customer data.',
  recruiter: 'Search talent, manage lists and monitoring, export, record feedback, manage jobs and review predictions.',
  viewer: 'Read-only access to intelligence. Cannot export or edit.',
};
