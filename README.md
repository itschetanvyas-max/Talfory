# Predictive Talent Intelligence

> Anticipate talent availability before the market does.

A B2B SaaS platform that combines company events, workforce signals and career
patterns into **explainable, probabilistic** estimates of when professionals may
become receptive to new opportunities.

**Status:** MVP Phases 1–5 complete:
- foundation and dashboard
- Talent Discovery, profiles and Company Intelligence
- Mobility Forecasting and the baseline scoring engine
- Role Matching, recruitment feedback, human review and Reports
- security review, performance work, CI and deployment configuration

The app has not yet been run against a live Supabase project. See
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

All data in this repository is **synthetic**: every person, company, event and
prediction is fictional.

## Running it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173 and choose **Enter demo workspace**. Without
Supabase settings the app runs in **Demo mode**, on synthetic data in your
browser. Pick a role (Owner, Admin, Recruiter, Viewer) to see how permissions
change what each person can do.

To connect the real database, see [docs/SETUP_SUPABASE.md](docs/SETUP_SUPABASE.md).

## Checks

| Command | What it checks |
|---|---|
| `npm test` | Unit tests: scoring engine, dashboard maths, filters, CSV export, demo data layer, seed data |
| `npm run typecheck` | TypeScript type safety |
| `npm run build` | Production build |
| `npm run e2e` | Clicks through the real app in a headless browser (needs Playwright's Chromium: `npx playwright install chromium`) |
| `npm run test:py` | Python engine gives identical results to the TypeScript engine |
| `PGURL=… npm run test:db` | Applies the database to an empty Postgres, then tests the security rules and the outcome trigger |
| `npm run build && npm run serve:dist` | Serves the production build with the real security headers (CSP), at http://localhost:4173 |

GitHub Actions runs all of these on every push (`.github/workflows/ci.yml`).

## Where things live

| Folder | Contents |
|---|---|
| `src/features/` | One folder per page: dashboard, talent, profile, companies, forecasting, matching, reports, feedback, settings |
| `src/components/` | Design system (buttons, tables, badges) and charts |
| `src/data/` | Data types and the two back ends (Demo and Supabase) behind one interface |
| `src/engine/` | The baseline scoring engine and its weights (`config/baseline-v1.json`), the role-fit matcher, and the job-description extractor |
| `engine-py/` | The same engine in Python, for future data-science / ML work |
| `seed/` | Generator for the synthetic demo dataset (`npm run seed`) |
| `supabase/` | Database schema, security rules, functions, seed data and tests |
| `docs/` | Architecture, scoring method, responsible AI, Supabase setup, security review, deployment |
