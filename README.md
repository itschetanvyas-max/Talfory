# Predictive Talent Intelligence

> Anticipate talent availability before the market does.

A B2B SaaS platform that combines company events, workforce signals and career
patterns into **explainable, probabilistic** estimates of when professionals may
become receptive to new opportunities.

**Status:** MVP Phases 1–3 complete (foundation, dashboard, Talent Discovery,
profiles, Company Intelligence, Mobility Forecasting, baseline scoring engine).
Phase 4 (role matching, recruitment feedback, reports) is next.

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
| `python3 -m pytest engine-py` | Python engine gives identical results to the TypeScript engine |
| `PGURL=… supabase/tests/run_db_tests.sh` | Applies the database to an empty Postgres and tests the security rules |

## Where things live

| Folder | Contents |
|---|---|
| `src/features/` | One folder per page (dashboard, talent, profile, companies, forecasting, settings) |
| `src/components/` | Design system (buttons, tables, badges) and charts |
| `src/data/` | Data types and the two back ends (Demo and Supabase) behind one interface |
| `src/engine/` | The baseline scoring engine and its weights (`config/baseline-v1.json`) |
| `engine-py/` | The same engine in Python, for future data-science / ML work |
| `seed/` | Generator for the synthetic demo dataset (`npm run seed`) |
| `supabase/` | Database schema, security rules, functions, seed data and tests |
| `docs/` | Architecture, scoring method, responsible-AI notes, setup guide |
