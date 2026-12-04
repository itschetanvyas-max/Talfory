# Architecture

## In one picture

```
Browser (React + TypeScript + Tailwind)
  pages ──► data hooks (TanStack Query: caching, loading & error states)
               │
               ▼
        DataProvider interface  (src/data/provider.ts)
          ├─ demoProvider      synthetic data, runs in the browser
          └─ supabaseProvider  Postgres via Supabase, protected by RLS
                                   │
                                   ▼
                     Supabase: Auth + Postgres + row-level security
                                   ▲
                                   │ service role (server only)
               Scoring jobs / data ingestion (future: Python, ML)
```

## Key decisions, in plain English

- **One interface, two back ends.** Every page asks the `DataProvider` for data
  and never knows whether that comes from the demo dataset or the real
  database. So the app is fully usable today, and connecting Supabase changes
  nothing in the pages.
- **The database is the security boundary.** Row-level security (RLS) checks
  every request inside Postgres. Even if someone tampered with the web app,
  they could only reach their own organisation's data. The interface hides
  buttons a role can't use, but the database is what enforces it.
- **Shared market data vs. customer data.** Companies, signals, professionals
  and predictions are shared intelligence: customers can read them but never
  write them. Jobs, lists, monitoring, feedback and audit logs belong to one
  organisation and are isolated.
- **Predictions are stored with their evidence.** Each assessment is a row in
  `predictions`, and its contributing signals are rows in `prediction_evidence`.
  History is kept (`is_current` marks the latest), so "change since previous
  assessment" and future back-testing work.
- **The engine is a swappable module.** It takes a plain JSON input and returns
  a plain JSON output (`src/engine/baseline.ts`). A Python copy
  (`engine-py/baseline.py`) is tested to give identical results, so a data
  science team can build a machine-learning model in Python and replace the
  rules behind the same contract.
- **Filters live in the URL**, so searches can be bookmarked and shared.
- **Role fit and mobility are separate engines.** `src/engine/matcher.ts`
  scores how well a person fits a job. The baseline engine estimates how likely
  they are to be open to a move. Shortlists rank on fit and show mobility next
  to it. The two numbers are never multiplied together.
- **Job descriptions are parsed by a replaceable extractor.**
  `src/engine/jobParser.ts` uses transparent keyword rules and runs in the
  browser, so no text leaves the device. It implements a `JobExtractor`
  interface, so an AI-based extractor can replace it later. That needs an AI
  provider API key on a server, never in the browser.
- **Outcomes are derived in the database.** When a recruiter records
  feedback, a Postgres trigger (`derive_prediction_outcome`) writes the
  prediction outcome. Demo mode uses the same rules (`src/lib/outcomes.ts`).
- **One report model, three outputs.** Every report is a plain
  `ReportDocument` (`src/features/reports/document.ts`). It renders on screen,
  as CSV, and as a print / "Save as PDF" page. A server-side PDF service could
  consume the same document later.
- **Loaded on demand.** Pages, charts, the demo dataset and the Supabase
  client each load only when needed. First load is about 100 kB gzipped.

## Database tables

All 19 tables from the specification, plus two governance tables:

| Area | Tables |
|---|---|
| Accounts | organisations, users, organisation_members |
| Provenance | data_sources |
| Market intelligence | companies, company_signals, professionals, professional_experience, professional_skills, professional_signals |
| Predictions | predictions, prediction_evidence |
| Customer data | jobs, role_matches, talent_lists, talent_list_members, monitored_companies |
| Feedback loop | recruitment_activities, prediction_outcomes, prediction_reviews (added in 0004) |
| Governance (added) | audit_log, data_corrections |

There is also a `prediction_performance` view. It compares predictions with
recorded outcomes for calibration once feedback exists.

## Scaling notes

For the MVP, the app loads the shared market dataset once and computes
dashboard figures in the browser. That is instant for thousands of records.
Past roughly 50,000 professionals, the aggregations should move into Postgres
views or RPC functions. The `DataProvider` interface already isolates that
change.
