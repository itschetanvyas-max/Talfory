/**
 * Role-fit matcher (rules-based, transparent).
 *
 * Role fit answers "how well does this person match the job?". It is kept
 * completely separate from mobility likelihood ("how likely are they to be
 * open to a move?"). The two are shown side by side and never blended.
 */
import type { Job, Seniority } from '@/data/types';
import { SENIORITY_LEVELS } from '@/data/types';
import type { TalentRow } from '@/lib/selectors';

export const MATCHER_VERSION = 'role-fit-rules-v1';
export const FIT_WEIGHTS = { skills: 0.45, experience: 0.2, seniority: 0.15, location: 0.1, background: 0.1 } as const;

export interface MatchResult {
  professionalId: string;
  fitScore: number; // 0–100
  skills: number; // 0–1
  experience: number;
  seniority: number;
  location: number;
  background: number;
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string;
}

const norm = (s: string) => s.toLowerCase().trim();
const r2 = (n: number) => Math.round(n * 100) / 100;

export function matchProfessional(job: Pick<Job, 'required_skills' | 'min_years_experience' | 'seniority' | 'location' | 'remote_policy' | 'industry' | 'job_function'>, row: TalentRow): MatchResult {
  const p = row.professional;
  const have = new Set(row.skills.map(norm));
  const matchedSkills = job.required_skills.filter((s) => have.has(norm(s)));
  const missingSkills = job.required_skills.filter((s) => !have.has(norm(s)));
  const skills = job.required_skills.length ? matchedSkills.length / job.required_skills.length : 0.5;

  const min = job.min_years_experience;
  const experience = min === null || min === 0 ? 1 : Math.min(1, p.years_experience / min);

  let seniority = 0.5;
  if (job.seniority) {
    const gap = Math.abs(SENIORITY_LEVELS.indexOf(p.seniority) - SENIORITY_LEVELS.indexOf(job.seniority as Seniority));
    seniority = gap === 0 ? 1 : gap === 1 ? 0.6 : gap === 2 ? 0.25 : 0;
  }

  let location = 0.5;
  if (job.remote_policy === 'remote') location = p.country === 'United Kingdom' ? 1 : 0.5;
  else if (job.location) location = norm(p.location) === norm(job.location) ? 1 : job.remote_policy === 'hybrid' ? 0.4 : 0.2;

  const pastIndustries = new Set([row.company?.industry, p.industry].filter(Boolean).map((x) => norm(x!)));
  const industryMatch = job.industry ? (pastIndustries.has(norm(job.industry)) ? 1 : 0) : 0.5;
  const functionMatch = job.job_function ? (p.job_function === job.job_function ? 1 : 0) : 0.5;
  const background = 0.5 * industryMatch + 0.5 * functionMatch;

  const fit = FIT_WEIGHTS.skills * skills + FIT_WEIGHTS.experience * experience + FIT_WEIGHTS.seniority * seniority + FIT_WEIGHTS.location * location + FIT_WEIGHTS.background * background;

  const parts: string[] = [];
  parts.push(job.required_skills.length ? `${matchedSkills.length} of ${job.required_skills.length} required skills${matchedSkills.length ? ` (${matchedSkills.join(', ')})` : ''}` : 'no skills specified');
  if (min) parts.push(`${p.years_experience} years' experience vs. ${min}+ required`);
  if (job.seniority) parts.push(seniority === 1 ? 'same seniority level' : seniority > 0 ? 'adjacent seniority level' : 'seniority differs');
  if (job.location && job.remote_policy !== 'remote') parts.push(location === 1 ? `based in ${job.location}` : `based in ${p.location}`);
  if (job.industry) parts.push(industryMatch ? `${job.industry} background` : `no ${job.industry} background recorded`);
  return {
    professionalId: p.id,
    fitScore: Math.round(fit * 100),
    skills: r2(skills), experience: r2(experience), seniority: r2(seniority), location: r2(location), background: r2(background),
    matchedSkills,
    missingSkills,
    explanation: parts.join('; ') + '.',
  };
}

export function rankMatches(job: Parameters<typeof matchProfessional>[0], rows: TalentRow[]): Array<MatchResult & { row: TalentRow }> {
  return rows
    .map((row) => ({ ...matchProfessional(job, row), row }))
    .sort((a, b) => b.fitScore - a.fitScore || a.row.professional.full_name.localeCompare(b.row.professional.full_name));
}
