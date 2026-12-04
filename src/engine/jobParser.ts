/**
 * Job-description extraction (rules-based, runs in the browser).
 *
 * Pulls title, skills, experience, seniority, location, work pattern,
 * industry and function out of pasted text using keyword matching. It never
 * guesses: anything it can't find is left blank and listed so the user can
 * fill it in. The `JobExtractor` interface lets an AI model (e.g. via a
 * server-side API) replace this later without changing the UI.
 */
import type { JobInput, Seniority } from '@/data/types';

export interface ExtractionResult {
  job: JobInput;
  found: Array<keyof JobInput>;
  missing: string[];
  otherRequirements: string[];
}
export type JobExtractor = (text: string, vocabulary: { skills: string[]; locations: string[]; industries: string[]; functions: string[] }) => ExtractionResult;

const SENIORITY_RULES: Array<[RegExp, Seniority]> = [
  [/\b(chief|cto|cfo|coo|cpo|ceo)\b/i, 'c_level'],
  [/\b(vp|vice president)\b/i, 'vp'],
  [/\bdirector\b/i, 'director'],
  [/\bhead of\b/i, 'head'],
  [/\b(staff|principal|lead)\b/i, 'lead'],
  [/\bsenior\b|\bsr\.?\b/i, 'senior'],
  [/\b(junior|graduate|entry[- ]level|associate)\b/i, 'junior'],
  [/\b(mid[- ]level|intermediate)\b/i, 'mid'],
];

const FUNCTION_RULES: Array<[RegExp, string]> = [
  [/\b(security|soc|threat|infosec)\b/i, 'Security'],
  [/\b(data|analytics|machine learning|ml|scientist)\b/i, 'Data & Analytics'],
  [/\b(engineer|developer|platform|backend|frontend|devops|sre)\b/i, 'Engineering'],
  [/\b(product manager|product owner|head of product|product)\b/i, 'Product'],
  [/\b(designer|design|ux|ui)\b/i, 'Design'],
  [/\b(sales|account executive|business development)\b/i, 'Sales'],
  [/\b(marketing|growth|brand)\b/i, 'Marketing'],
  [/\b(finance|fp&a|accountant|controller)\b/i, 'Finance'],
  [/\b(people|hr|talent partner|recruit)\b/i, 'People'],
  [/\b(operations|ops)\b/i, 'Operations'],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (term: string) => new RegExp(`(^|[^a-z0-9+#])${escape(term.toLowerCase())}($|[^a-z0-9+#])`, 'i');

export const extractJob: JobExtractor = (raw, vocab) => {
  const text = raw.replace(/\r/g, '').trim();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const found: Array<keyof JobInput> = [];
  const missing: string[] = [];

  // Title: an explicit "Title:" line, otherwise the first short line.
  const titleLine = lines.find((l) => /^(job )?title\s*[:\-–]/i.test(l));
  let title = titleLine ? titleLine.replace(/^(job )?title\s*[:\-–]\s*/i, '') : (lines[0] ?? '');
  if (title.length > 90 || title.split(' ').length > 12) title = '';
  title = title.replace(/[*#]/g, '').trim();
  if (title) found.push('title'); else missing.push('Job title');

  const skills = vocab.skills.filter((s) => wordRe(s).test(text));
  if (skills.length) found.push('required_skills'); else missing.push('Required skills (none of the known skills were mentioned)');

  const yrs = text.match(/(\d{1,2})\s*\+?\s*(?:-|–|to)?\s*(?:\d{1,2}\s*)?(?:years|yrs)/i);
  const min_years_experience = yrs ? Number(yrs[1]) : null;
  if (min_years_experience !== null) found.push('min_years_experience'); else missing.push('Years of experience');

  const seniorityText = `${title}\n${text}`;
  const seniority = (SENIORITY_RULES.find(([re]) => re.test(title))?.[1] ?? SENIORITY_RULES.find(([re]) => re.test(seniorityText))?.[1]) ?? null;
  if (seniority) found.push('seniority'); else missing.push('Seniority');

  const location = vocab.locations.find((l) => wordRe(l).test(text)) ?? null;
  if (location) found.push('location'); else missing.push('Location');

  const remote_policy = /\bfully remote\b|\bremote[- ]first\b|\b100% remote\b/i.test(text) ? 'remote'
    : /\bhybrid\b/i.test(text) ? 'hybrid'
      : /\b(on[- ]?site|in[- ]office|office[- ]based)\b/i.test(text) ? 'onsite'
        : /\bremote\b/i.test(text) ? 'remote' : null;
  if (remote_policy) found.push('remote_policy'); else missing.push('Work pattern (on-site / hybrid / remote)');

  const industry = vocab.industries.find((i) => wordRe(i).test(text)) ?? null;
  if (industry) found.push('industry'); else missing.push('Industry');

  const job_function = FUNCTION_RULES.find(([re]) => re.test(title))?.[1] ?? FUNCTION_RULES.find(([re]) => re.test(text))?.[1] ?? null;
  if (job_function && vocab.functions.includes(job_function)) found.push('job_function'); else missing.push('Job function');

  const otherRequirements = lines
    .filter((l) => /^[-•*]\s+/.test(l) || /\b(must|required|essential|right to work|degree|clearance|certif)/i.test(l))
    .map((l) => l.replace(/^[-•*]\s+/, ''))
    .filter((l) => l.length < 200 && !skills.some((s) => l.toLowerCase() === s.toLowerCase()))
    .slice(0, 8);

  return {
    job: {
      title,
      description: text.slice(0, 8000),
      required_skills: skills,
      min_years_experience,
      seniority,
      location,
      remote_policy,
      industry,
      job_function: job_function && vocab.functions.includes(job_function) ? job_function : null,
      status: 'open',
    },
    found,
    missing,
    otherRequirements,
  };
};
