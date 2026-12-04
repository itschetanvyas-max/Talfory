/**
 * Responsible-AI guard: the engine may only use an explicit allow-list of
 * professional attributes. Sensitive personal characteristics are blocked by
 * design, so they cannot leak into a prediction even if a data provider
 * supplies them.
 */

export const ALLOWED_PROFESSIONAL_FIELDS = ['id', 'job_function', 'current_role_start'] as const;
export const ALLOWED_EXPERIENCE_FIELDS = [
  'company_id',
  'company_name',
  'title',
  'seniority',
  'start_date',
  'end_date',
  'is_current',
] as const;
export const ALLOWED_TOP_LEVEL_FIELDS = [
  'as_of',
  'professional',
  'experience',
  'company',
  'company_signals',
] as const;

/** Attributes that must never be used in predictions (UK Equality Act protected characteristics and similar). */
export const BLOCKED_FIELDS = [
  'age',
  'date_of_birth',
  'gender',
  'sex',
  'ethnicity',
  'race',
  'religion',
  'belief',
  'disability',
  'health',
  'mental_health',
  'pregnancy',
  'maternity',
  'marital_status',
  'civil_partnership',
  'sexual_orientation',
  'gender_reassignment',
  'nationality',
  'national_origin',
  'photo',
  'personal_circumstances',
  'family_status',
] as const;

export class DisallowedFeatureError extends Error {
  constructor(field: string, where: string) {
    super(`Field "${field}" is not permitted in ${where}. The scoring engine uses an allow-list of professional attributes only.`);
    this.name = 'DisallowedFeatureError';
  }
}

function check(obj: object | null | undefined, allowed: readonly string[], where: string) {
  if (!obj) return;
  for (const key of Object.keys(obj)) {
    if ((BLOCKED_FIELDS as readonly string[]).includes(key) || !allowed.includes(key)) {
      throw new DisallowedFeatureError(key, where);
    }
  }
}

export function assertAllowedInput(input: object): void {
  const i = input as Record<string, unknown>;
  check(i, ALLOWED_TOP_LEVEL_FIELDS, 'engine input');
  check(i.professional as object, ALLOWED_PROFESSIONAL_FIELDS, 'professional');
  for (const e of (i.experience as object[]) ?? []) check(e, ALLOWED_EXPERIENCE_FIELDS, 'experience');
}
