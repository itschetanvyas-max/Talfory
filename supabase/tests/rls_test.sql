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
