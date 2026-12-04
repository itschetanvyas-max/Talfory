# Deployment

The app is a static single-page application, plus Supabase (auth and
database). Any static host works. The repository includes ready-made
configuration for **Vercel**: `vercel.json` sets the build, the SPA routing,
the security headers (CSP, HSTS and others) and caching.

## What you need (accounts)

| Account | Why | Cost to start |
|---|---|---|
| **GitHub** | Stores the code. CI runs the tests on every change. | Free |
| **Supabase** | Login, database and row-level security | Free tier, then Pro (about $25/month) for backups and no pausing |
| **Vercel** (or Netlify or Cloudflare Pages) | Hosts the website | Free tier for a pilot |

For UK and EU customers, create the Supabase project in **London
(eu-west-2)** or **Frankfurt**.

## Steps

1. **Push the code to GitHub.** Create an empty private repository and tell
   me its name. The CI workflow in `.github/workflows/ci.yml` then runs:
   - type checks
   - unit tests
   - build
   - browser tests
   - Python engine parity
   - database security tests
2. **Create the Supabase project** and apply the database by following
   [SETUP_SUPABASE.md](SETUP_SUPABASE.md) (migrations `0001`–`0005`, then
   `seed.sql` for a demo).
3. **Configure Supabase Auth** (Dashboard → Authentication):
   - Turn on email confirmations.
   - Set a minimum password length of 12 and turn on leaked-password protection.
   - Set the *Site URL* and *Redirect URLs* to your Vercel domain.
   - Turn on MFA (TOTP), and ask owners and admins to use it.
4. **Import the GitHub repository in Vercel.** Add two environment variables:
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_ANON_KEY`: the **anon / public** key

   Never add the `service_role` key to Vercel or to any `VITE_` variable.
5. **Schedule the retention job.** In Supabase → Database → Cron (pg_cron),
   run `select public.apply_retention_policy();` daily.
6. **Smoke-test production:**
   - sign up;
   - confirm the email;
   - check that an organisation and an owner role are created;
   - create a job;
   - record an outcome;
   - export a report.

## Custom domain

Add the domain in Vercel, then add it to Supabase Auth redirect URLs. If you
host the Supabase API on a custom domain, add that domain to `connect-src` in
`vercel.json`.

## Before real personal data

Follow the legal checklist in [RESPONSIBLE_AI.md](RESPONSIBLE_AI.md) (DPIA,
lawful basis, Article 14 notices, data-provider licences) and the residual
risks in [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
