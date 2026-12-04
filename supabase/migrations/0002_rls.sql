-- =====================================================================
-- Row-level security (RLS)
-- =====================================================================
-- In plain English: the database itself checks every request. A user can
-- only see rows for organisations they belong to, and what they can change
-- depends on their role:
--   owner / admin  – manage the organisation, team and all customer data
--   recruiter      – create and edit jobs, lists, monitoring and feedback
--   viewer         – read only
-- Shared market data is read-only for customers; only trusted server-side
-- jobs using the service role (which bypasses RLS) can write it.
-- =====================================================================

-- Helper functions. SECURITY DEFINER lets them read organisation_members
-- without recursively triggering RLS on that same table.
create or replace function public.is_org_member(org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organisation_members m
    where m.organisation_id = org and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_org_role(org uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organisation_members m
    where m.organisation_id = org and m.user_id = auth.uid() and m.role = any (roles)
  );
$$;

create or replace function public.is_customer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.organisation_members m where m.user_id = auth.uid());
$$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.has_org_role(uuid, text[]) from public;
revoke all on function public.is_customer() from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;
grant execute on function public.is_customer() to authenticated;

-- Enable RLS everywhere. With RLS on and no matching policy, access is denied.
alter table public.organisations          enable row level security;
alter table public.users                  enable row level security;
alter table public.organisation_members   enable row level security;
alter table public.data_sources           enable row level security;
alter table public.companies              enable row level security;
alter table public.company_signals        enable row level security;
alter table public.professionals          enable row level security;
alter table public.professional_experience enable row level security;
alter table public.professional_skills    enable row level security;
alter table public.professional_signals   enable row level security;
alter table public.predictions            enable row level security;
alter table public.prediction_evidence    enable row level security;
alter table public.jobs                   enable row level security;
alter table public.role_matches           enable row level security;
alter table public.talent_lists           enable row level security;
alter table public.talent_list_members    enable row level security;
alter table public.monitored_companies    enable row level security;
alter table public.recruitment_activities enable row level security;
alter table public.prediction_outcomes    enable row level security;
alter table public.audit_log              enable row level security;
alter table public.data_corrections       enable row level security;

-- ---------- Shared market intelligence: read-only for customers ----------
create policy market_read on public.data_sources            for select to authenticated using (public.is_customer());
create policy market_read on public.companies               for select to authenticated using (public.is_customer());
create policy market_read on public.company_signals         for select to authenticated using (public.is_customer());
create policy market_read on public.professionals           for select to authenticated using (public.is_customer());
create policy market_read on public.professional_experience for select to authenticated using (public.is_customer());
create policy market_read on public.professional_skills     for select to authenticated using (public.is_customer());
create policy market_read on public.professional_signals    for select to authenticated using (public.is_customer());
create policy market_read on public.predictions             for select to authenticated using (public.is_customer());
create policy market_read on public.prediction_evidence     for select to authenticated using (public.is_customer());

-- ---------- Organisations, users, membership ----------
create policy org_read on public.organisations for select to authenticated
  using (public.is_org_member(id));
create policy org_update on public.organisations for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));

create policy users_read on public.users for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.organisation_members mine
      join public.organisation_members theirs on theirs.organisation_id = mine.organisation_id
      where mine.user_id = auth.uid() and theirs.user_id = public.users.id
    )
  );
create policy users_update_self on public.users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy members_read on public.organisation_members for select to authenticated
  using (public.is_org_member(organisation_id));
create policy members_manage on public.organisation_members for all to authenticated
  using (public.has_org_role(organisation_id, array['owner', 'admin']))
  with check (public.has_org_role(organisation_id, array['owner', 'admin']));

-- ---------- Customer data: members read, recruiters+ write ----------
do $$
declare t text;
begin
  foreach t in array array['jobs', 'role_matches', 'talent_lists', 'monitored_companies', 'recruitment_activities', 'prediction_outcomes']
  loop
    execute format('create policy org_read on public.%I for select to authenticated using (public.is_org_member(organisation_id))', t);
    execute format('create policy org_insert on public.%I for insert to authenticated with check (public.has_org_role(organisation_id, array[''owner'',''admin'',''recruiter'']))', t);
    execute format('create policy org_update on public.%I for update to authenticated using (public.has_org_role(organisation_id, array[''owner'',''admin'',''recruiter''])) with check (public.has_org_role(organisation_id, array[''owner'',''admin'',''recruiter'']))', t);
    execute format('create policy org_delete on public.%I for delete to authenticated using (public.has_org_role(organisation_id, array[''owner'',''admin'',''recruiter'']))', t);
  end loop;
end $$;

-- List members inherit access from their list.
create policy list_members_read on public.talent_list_members for select to authenticated
  using (exists (select 1 from public.talent_lists l where l.id = list_id and public.is_org_member(l.organisation_id)));
create policy list_members_write on public.talent_list_members for all to authenticated
  using (exists (select 1 from public.talent_lists l where l.id = list_id and public.has_org_role(l.organisation_id, array['owner', 'admin', 'recruiter'])))
  with check (exists (select 1 from public.talent_lists l where l.id = list_id and public.has_org_role(l.organisation_id, array['owner', 'admin', 'recruiter'])));

-- Audit log: any member can append their own entries; only owners/admins can read; nobody can edit or delete.
create policy audit_insert on public.audit_log for insert to authenticated
  with check (public.is_org_member(organisation_id) and user_id = auth.uid());
create policy audit_read on public.audit_log for select to authenticated
  using (public.has_org_role(organisation_id, array['owner', 'admin']));

-- Data-subject requests: any member can raise and see them; owners/admins progress them.
create policy corrections_read on public.data_corrections for select to authenticated
  using (public.is_org_member(organisation_id));
create policy corrections_insert on public.data_corrections for insert to authenticated
  with check (public.is_org_member(organisation_id) and requested_by = auth.uid());
create policy corrections_update on public.data_corrections for update to authenticated
  using (public.has_org_role(organisation_id, array['owner', 'admin']))
  with check (public.has_org_role(organisation_id, array['owner', 'admin']));

-- Table privileges (RLS then filters rows). anon gets nothing.
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.jobs, public.role_matches, public.talent_lists, public.talent_list_members,
  public.monitored_companies, public.recruitment_activities, public.prediction_outcomes,
  public.organisation_members, public.data_corrections to authenticated;
grant update on public.organisations, public.users to authenticated;
grant insert on public.audit_log to authenticated;
revoke all on all tables in schema public from anon;
