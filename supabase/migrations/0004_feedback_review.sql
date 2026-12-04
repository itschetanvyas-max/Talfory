-- =====================================================================
-- Phase 4: human review of predictions, and automatic outcome capture
-- from recruiter feedback (the data needed for back-testing/calibration).
-- =====================================================================

-- Predictions are shared market data, so each organisation records its own
-- review of a prediction here rather than editing the prediction itself.
create table public.prediction_reviews (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  prediction_id   uuid not null references public.predictions (id) on delete cascade,
  status          text not null check (status in ('reviewed', 'flagged')),
  note            text check (note is null or length(note) <= 2000),
  reviewed_by     uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index prediction_reviews_pred_idx on public.prediction_reviews (organisation_id, prediction_id, created_at desc);

alter table public.prediction_reviews enable row level security;
create policy org_read on public.prediction_reviews for select to authenticated using (public.is_org_member(organisation_id));
create policy org_insert on public.prediction_reviews for insert to authenticated
  with check (public.has_org_role(organisation_id, array['owner', 'admin', 'recruiter']) and reviewed_by = auth.uid());
grant select, insert on public.prediction_reviews to authenticated;

-- Notes length limit on activities (data minimisation).
alter table public.recruitment_activities add constraint recruitment_activities_notes_len check (notes is null or length(notes) <= 2000);

-- Ranking of outcomes: a stronger outcome is never overwritten by a weaker one.
create or replace function public.outcome_rank(o text) returns integer language sql immutable as $$
  select case o
    when 'moved_within_window' then 6 when 'moved_after_window' then 6 when 'did_not_move' then 5
    when 'responded_positively' then 4 when 'responded_negatively' then 3
    when 'no_response' then 2 else 1 end
$$;

-- When a recruiter records feedback against a prediction, derive the
-- prediction outcome automatically. Mirrors src/lib/outcomes.ts.
create or replace function public.derive_prediction_outcome() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p record;
  o text;
  days integer;
  window_days integer;
begin
  if new.prediction_id is null then return new; end if;
  select * into p from public.predictions where id = new.prediction_id;
  if not found then return new; end if;
  days := floor(extract(epoch from (new.occurred_at - p.assessed_at)) / 86400);
  window_days := case p.forecast_window when '30' then 30 when '60' then 60 when '90' then 90 else null end;
  o := case new.activity_type
    when 'hired' then case when window_days is not null and days <= window_days then 'moved_within_window' else 'moved_after_window' end
    when 'interested' then 'responded_positively'
    when 'not_interested' then 'responded_negatively'
    when 'no_response' then 'no_response'
    when 'outcome_unknown' then 'unknown'
    else null end;
  if o is null then return new; end if;

  insert into public.prediction_outcomes (organisation_id, prediction_id, outcome, outcome_observed_at, days_from_prediction, source, recorded_by)
  values (new.organisation_id, new.prediction_id, o, new.occurred_at, days, 'recruiter_feedback', new.recorded_by)
  on conflict (organisation_id, prediction_id) do update
    set outcome = excluded.outcome, outcome_observed_at = excluded.outcome_observed_at,
        days_from_prediction = excluded.days_from_prediction, recorded_by = excluded.recorded_by
    where public.outcome_rank(excluded.outcome) >= public.outcome_rank(public.prediction_outcomes.outcome);
  return new;
end $$;

create trigger recruitment_activity_outcome after insert on public.recruitment_activities
  for each row execute function public.derive_prediction_outcome();
