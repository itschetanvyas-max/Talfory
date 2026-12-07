# Connecting Supabase (about 15 minutes)

Supabase provides the database, user login and security rules. You need a free
account. **This is the one external account the app needs right now.**

1. **Create a project** at https://supabase.com. Choose the London (eu-west-2)
   region for UK data residency, and save the database password somewhere safe.
2. **Create the tables.** In the dashboard, open **SQL Editor → New query**.
   Paste and run each file from `supabase/migrations/` in order: `0001`, then
   `0002`, `0003`, `0004` and `0005`.
3. **Load the demo data (optional).** Paste and run `supabase/seed.sql`. Every
   record it loads is synthetic.
4. **Connect the app.** Go to **Project Settings → API**. Copy `.env.example` to
   `.env` and fill in:
   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=the "anon public" key
   ```
   Never use the `service_role` key in the app. Restart `npm run dev`. The login
   page now shows real email and password sign-in.
5. **Create your account** in the app. A new organisation, owned by you, is
   created automatically.
6. **See the demo workspace (optional).** To join the synthetic demo
   organisation's jobs and lists, run this in the SQL Editor:
   ```sql
   insert into organisation_members (organisation_id, user_id, role)
   select '00000000-0000-4000-8000-000000000001', id, 'owner'
   from auth.users where email = 'you@yourcompany.com';
   ```
   The app opens your first organisation membership.

## Faster alternative: apply with one command

Instead of pasting steps 2 and 3, create a personal access token (supabase.com →
Account → Access Tokens) and run:

```bash
SUPABASE_PROJECT_REF=your-project-ref SUPABASE_ACCESS_TOKEN=sbp_... npm run db:apply -- --seed --test
```

This applies any migrations not yet applied (they are recorded in
`talfory_meta.schema_migrations`, so it is safe to re-run), loads the demo data
if the database is empty, and runs the row-level security tests inside a
transaction that is rolled back. Keep the token out of the repository, and
revoke it when you are done.

## Security checklist before real customers

- Turn on email confirmation and leaked-password protection, under
  Authentication settings.
- Enable multi-factor authentication for admins.
- Schedule `select apply_retention_policy();` to run daily with pg_cron.
- Keep the `service_role` key only in server-side jobs, never in this repository.
