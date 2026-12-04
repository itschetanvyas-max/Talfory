-- =====================================================================
-- Sign-up provisioning, privacy workflows and retention
-- =====================================================================

-- When someone signs up, create their profile, a new organisation, and
-- make them its owner. (Inviting users to an existing organisation is done
-- by an owner/admin adding a row to organisation_members.)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  org_id uuid;
  org_name text;
begin
  insert into public.users (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', null))
  on conflict (id) do nothing;

  org_name := coalesce(nullif(new.raw_user_meta_data ->> 'organisation_name', ''), split_part(new.email, '@', 2), 'My organisation');
  insert into public.organisations (name) values (org_name) returning id into org_id;
  insert into public.organisation_members (organisation_id, user_id, role) values (org_id, new.id, 'owner');

  insert into public.talent_lists (organisation_id, name, description, is_default, created_by)
  values (org_id, 'Saved professionals', 'Professionals saved from Talent Discovery.', true, new.id);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Right to erasure: permanently removes a professional and everything
-- derived from them (experience, skills, predictions, evidence, list
-- membership). Server-side only — not callable from the browser.
create or replace function public.erase_professional(p_professional_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Close open requests first (the link is cleared by the delete below).
  update public.data_corrections
     set status = 'resolved', resolved_at = now(),
         details = details || E'\n[Resolved: record erased — ' || coalesce(p_reason, 'no reason given') || ']'
   where professional_id = p_professional_id and status <> 'resolved';
  delete from public.professionals where id = p_professional_id;
end $$;
revoke all on function public.erase_professional(uuid, text) from public, anon, authenticated;

-- Retention: delete audit entries older than each organisation's retention
-- period. Schedule daily (e.g. with Supabase pg_cron) once in production.
create or replace function public.apply_retention_policy() returns integer
language plpgsql security definer set search_path = public as $$
declare removed integer;
begin
  delete from public.audit_log a
   using public.organisations o
   where a.organisation_id = o.id
     and a.created_at < now() - make_interval(days => o.data_retention_days);
  get diagnostics removed = row_count;
  return removed;
end $$;
revoke all on function public.apply_retention_policy() from public, anon, authenticated;

-- Model evaluation: compare predictions with recorded outcomes. Returns
-- counts per likelihood band so calibration can be checked as feedback
-- accumulates (Phase 4 feeds this with recruiter outcomes).
create or replace view public.prediction_performance with (security_invoker = true) as
select
  o.organisation_id,
  p.model_version,
  p.likelihood_band,
  p.forecast_window,
  count(*)                                                        as outcomes_recorded,
  count(*) filter (where o.outcome = 'moved_within_window')       as moved_within_window,
  count(*) filter (where o.outcome in ('did_not_move', 'responded_negatively', 'no_response')) as negative_outcomes,
  round(avg(p.score), 1)                                          as avg_score
from public.prediction_outcomes o
join public.predictions p on p.id = o.prediction_id
group by 1, 2, 3, 4;
