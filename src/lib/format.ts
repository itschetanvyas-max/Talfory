import type { Seniority } from '@/data/types';
import { signalLabel } from '@/engine/baseline';

export const SENIORITY_LABEL: Record<Seniority, string> = {
  junior: 'Junior', mid: 'Mid-level', senior: 'Senior', lead: 'Lead / Staff', head: 'Head-level', director: 'Director', vp: 'VP', c_level: 'C-level',
};
export { signalLabel };

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const toDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);

export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(toDate(iso)) : '—');
export const fmtShortDate = (iso: string | null | undefined) => (iso ? shortFmt.format(toDate(iso)) : '—');
export const fmtMonth = (iso: string | null | undefined) => (iso ? monthFmt.format(toDate(iso)) : '—');
export const fmtNumber = (n: number) => new Intl.NumberFormat('en-GB').format(n);

export function daysAgo(iso: string, asOf: string): number {
  return Math.round((Date.parse(asOf.slice(0, 10)) - Date.parse(iso.slice(0, 10))) / 86_400_000);
}
export function fmtRelative(iso: string | null | undefined, asOf: string): string {
  if (!iso) return '—';
  const d = daysAgo(iso, asOf);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Yesterday';
  if (d < 30) return `${d} days ago`;
  if (d < 365) return `${Math.round(d / 30)} mo ago`;
  return `${(d / 365).toFixed(1)} yr ago`;
}
export function fmtTenure(start: string, end: string | null, asOf: string): string {
  const months = Math.max(0, Math.round((Date.parse(end ?? asOf) - Date.parse(start)) / (86_400_000 * 30.4375)));
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} yr` : '', m ? `${m} mo` : ''].filter(Boolean).join(' ') || '< 1 mo';
}
export const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
