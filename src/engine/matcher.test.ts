import { describe, expect, it } from 'vitest';
import seed from '@/data/demo/seed.json';
import type { Job, MarketData } from '@/data/types';
import { buildIndex } from '@/lib/selectors';
import { FIT_WEIGHTS, matchProfessional, rankMatches } from './matcher';
import { extractJob } from './jobParser';

const index = buildIndex((seed as unknown as { market: MarketData }).market);
const base: Pick<Job, 'required_skills' | 'min_years_experience' | 'seniority' | 'location' | 'remote_policy' | 'industry' | 'job_function'> = {
  required_skills: [], min_years_experience: null, seniority: null, location: null, remote_policy: null, industry: null, job_function: null,
};

describe('role-fit matcher', () => {
  it('weights sum to 1', () => {
    expect(Object.values(FIT_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('scores a perfect match at 100 using only professional facts', () => {
    const row = index.rows.find((r) => r.skills.length >= 2)!;
    const p = row.professional;
    const job = { ...base, required_skills: row.skills.slice(0, 2), min_years_experience: p.years_experience, seniority: p.seniority, location: p.location, remote_policy: 'onsite' as const, industry: row.company?.industry ?? p.industry, job_function: p.job_function };
    const m = matchProfessional(job, row);
    expect(m.fitScore).toBe(100);
    expect(m.missingSkills).toEqual([]);
    expect(m.explanation).toMatch(/2 of 2 required skills/);
  });

  it('missing skills lower the fit and are listed', () => {
    const row = index.rows[0];
    const m = matchProfessional({ ...base, required_skills: ['Nonexistent Skill XYZ'] }, row);
    expect(m.skills).toBe(0);
    expect(m.missingSkills).toEqual(['Nonexistent Skill XYZ']);
    expect(m.fitScore).toBeLessThan(60);
  });

  it('ranks by fit only; mobility likelihood does not change the order', () => {
    const job = { ...base, required_skills: ['Python', 'SQL'], job_function: 'Data & Analytics' };
    const ranked = rankMatches(job, index.rows);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].fitScore).toBeGreaterThanOrEqual(ranked[i].fitScore);
    const stripped = index.rows.map((r) => ({ ...r, prediction: null }));
    expect(rankMatches(job, stripped).map((m) => m.professionalId)).toEqual(ranked.map((m) => m.professionalId));
  });
});

describe('job description extraction', () => {
  const vocab = { skills: ['Go', 'PostgreSQL', 'AWS', 'Kubernetes', 'Python'], locations: ['London', 'Manchester'], industries: ['Fintech', 'Healthcare'], functions: ['Engineering', 'Data & Analytics'] };

  it('extracts the core fields from a typical advert', () => {
    const r = extractJob('Title: Senior Backend Engineer\n\nWe are a London fintech. You have 5+ years with Go, PostgreSQL and AWS. Hybrid working (3 days in office).\nRight to work in the UK required.', vocab);
    expect(r.job.title).toBe('Senior Backend Engineer');
    expect(r.job.required_skills).toEqual(['Go', 'PostgreSQL', 'AWS']);
    expect(r.job.min_years_experience).toBe(5);
    expect(r.job.seniority).toBe('senior');
    expect(r.job.location).toBe('London');
    expect(r.job.remote_policy).toBe('hybrid');
    expect(r.job.job_function).toBe('Engineering');
  });

  it('reports fields it could not find instead of guessing', () => {
    const r = extractJob('We are hiring someone great to join our friendly team soon.', vocab);
    expect(r.job.required_skills).toEqual([]);
    expect(r.job.min_years_experience).toBeNull();
    expect(r.missing.length).toBeGreaterThan(3);
  });

  it('matches skills on word boundaries ("Go" is not found inside "good")', () => {
    const r = extractJob('Data Analyst\nA good communicator with Python.', vocab);
    expect(r.job.required_skills).toEqual(['Python']);
  });
});
