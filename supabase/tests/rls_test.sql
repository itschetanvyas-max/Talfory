-- RLS isolation test. Run after migrations + seed (see run_db_tests.sh).
\set ON_ERROR_STOP on
-- Two customers sign up; each gets their own organisation.
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice@agency-a.example', '{"organisation_name":"Agency A"}'),
  ('22222222-2222-4222-8222-222222222222', 'bob@agency-b.example', '{"organisation_name":"Agency B"}');
-- Alice also joins the seeded demo organisation as a viewer.
insert into public.organisation_members (organisation_id, user_id, role)
values ('00000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'viewer');

set role authenticated;

-- ===== As Bob =====
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
do $$ declare n int; begin
  select count(*) into n from public.organisations;
  assert n = 1, format('Bob should see exactly 1 organisation, saw %s', n);
  select count(*) into n from public.talent_lists;
  assert n = 1, format('Bob should only see his own default list, saw %s', n);
  select count(*) into n from public.jobs;
  assert n = 0, format('Bob must not see the demo org jobs, saw %s', n);
  select count(*) into n from public.professionals;
  assert n = 50, format('Customers can read shared market data, saw %s', n);
  select count(*) into n from public.audit_log;
  assert n = 0, 'Bob sees no audit entries from other orgs';
end $$;
-- Bob cannot write into the demo org.
do $$ begin
  begin
    insert into public.jobs (organisation_id, title) values ('00000000-0000-4000-8000-000000000001', 'Injected job');
    raise exception 'RLS FAILURE: Bob inserted into another organisation';
  exception when insufficient_privilege then null; end;
end $$;
-- Bob cannot write shared market data.
do $$ begin
  begin
    update public.predictions set score = 100 where is_current;
    raise exception 'RLS FAILURE: customer modified predictions';
  exception when insufficient_privilege then null; end;
end $$;
-- Bob can create a job in his own org.
insert into public.jobs (organisation_id, title)
select organisation_id, 'Bob job' from public.organisation_members where user_id = auth.uid();

-- ===== As Alice (owner of Agency A, viewer of demo org) =====
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$ declare n int; begin
  select count(*) into n from public.organisations;
  assert n = 2, format('Alice should see 2 organisations, saw %s', n);
  select count(*) into n from public.jobs;
  assert n = 10, format('Alice should see the 10 demo jobs and not Bob''s job, saw %s', n);
end $$;
-- Viewer role cannot write to the demo org.
do $$ begin
  begin
    insert into public.talent_lists (organisation_id, name) values ('00000000-0000-4000-8000-000000000001', 'Viewer list');
    raise exception 'RLS FAILURE: viewer wrote to organisation';
  exception when insufficient_privilege then null; end;
end $$;
-- Audit log is append-only.
insert into public.audit_log (organisation_id, user_id, action)
select organisation_id, auth.uid(), 'test.action' from public.organisation_members where user_id = auth.uid() and role = 'owner';
do $$ begin
  begin
    update public.audit_log set action = 'tampered';
    raise exception 'RLS FAILURE: audit log was editable';
  exception when insufficient_privilege then null; end;
end $$;

-- ===== Phase 4: feedback, outcomes, reviews =====
-- Alice is a viewer in the demo org: she cannot review its predictions.
do $$ begin
  begin
    insert into public.prediction_reviews (organisation_id, prediction_id, status, reviewed_by)
    select '00000000-0000-4000-8000-000000000001', id, 'reviewed', auth.uid() from public.predictions limit 1;
    raise exception 'RLS FAILURE: viewer reviewed a prediction';
  exception when insufficient_privilege then null; end;
end $$;

-- Back to Bob (owner of Agency B).
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
-- Bob records feedback; the trigger derives the prediction outcome.
insert into public.recruitment_activities (organisation_id, professional_id, prediction_id, activity_type, occurred_at, recorded_by)
select m.organisation_id, p.professional_id, p.id, 'interested', p.assessed_at + interval '5 days', auth.uid()
from public.organisation_members m, (select * from public.predictions where is_current order by id limit 1) p where m.user_id = auth.uid();
do $$ declare o text; begin
  select outcome into o from public.prediction_outcomes;
  assert o = 'responded_positively', format('expected responded_positively, got %s', o);
end $$;
-- A weaker signal later does not overwrite the stronger outcome.
insert into public.recruitment_activities (organisation_id, professional_id, prediction_id, activity_type, occurred_at, recorded_by)
select m.organisation_id, p.professional_id, p.id, 'no_response', p.assessed_at + interval '9 days', auth.uid()
from public.organisation_members m, (select * from public.predictions where is_current order by id limit 1) p where m.user_id = auth.uid();
do $$ declare o text; n int; begin
  select outcome, count(*) over () into o, n from public.prediction_outcomes;
  assert n = 1 and o = 'responded_positively', format('outcome should stay responded_positively, got %s (%s rows)', o, n);
end $$;
-- A hire within the forecast window upgrades it.
insert into public.recruitment_activities (organisation_id, professional_id, prediction_id, activity_type, occurred_at, recorded_by)
select m.organisation_id, p.professional_id, p.id, 'hired', p.assessed_at + interval '20 days', auth.uid()
from public.organisation_members m, (select * from public.predictions where is_current and forecast_window = '30' order by id limit 1) p where m.user_id = auth.uid();
do $$ declare n int; begin
  select count(*) into n from public.prediction_outcomes where outcome = 'moved_within_window' and days_from_prediction = 20;
  assert n = 1, 'hire within window should be recorded as moved_within_window';
end $$;
-- Bob can review in his own org, but only as himself.
insert into public.prediction_reviews (organisation_id, prediction_id, status, note, reviewed_by)
select m.organisation_id, (select id from public.predictions limit 1), 'flagged', 'Looks stale', auth.uid()
from public.organisation_members m where m.user_id = auth.uid();
do $$ begin
  begin
    insert into public.prediction_reviews (organisation_id, prediction_id, status, reviewed_by)
    select m.organisation_id, (select id from public.predictions limit 1), 'reviewed', '11111111-1111-4111-8111-111111111111'
    from public.organisation_members m where m.user_id = auth.uid();
    raise exception 'RLS FAILURE: review recorded under another user';
  exception when insufficient_privilege then null; end;
end $$;
-- Alice cannot see Bob's outcomes or reviews.
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
do $$ declare n int; begin
  select count(*) into n from public.prediction_outcomes;
  assert n = 0, format('Alice must not see Agency B outcomes, saw %s', n);
  select count(*) into n from public.prediction_reviews;
  assert n = 0, format('Alice must not see Agency B reviews, saw %s', n);
end $$;

-- ===== Anonymous =====
reset role;
set role anon;
do $$ begin
  begin
    perform count(*) from public.professionals;
    raise exception 'RLS FAILURE: anon read professionals';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ALL RLS TESTS PASSED' as result;
