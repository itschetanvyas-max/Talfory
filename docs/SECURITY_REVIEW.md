# Security review (Phase 5)

Reviewed on 4 December 2026, against the code in this repository. This is an
engineering self-review. It is **not** a penetration test or a legal
assessment. Commission both before handling real personal data.

## Summary

| Area | Result |
|---|---|
| Secrets in the frontend | **Pass.** Only the public Supabase *anon* key is read (`VITE_SUPABASE_ANON_KEY`). The service-role key is never referenced in `src/`. `.env` is git-ignored, and only `.env.example` is committed. |
| Data isolation | **Pass.** Row-level security is enabled on **every** table in `public`, checked against the database catalogue. Tests prove: one organisation cannot read or write another's data, viewers cannot write, customers cannot write shared market data, the audit log cannot be edited, and anonymous users read nothing. |
| Privileged functions | **Pass after fix.** Every `security definer` function pins `search_path`. Fixed in this review: trigger functions were executable by client roles, and `0005_hardening.sql` revokes that. Postgres refuses direct calls to trigger functions anyway. `erase_professional` and `apply_retention_policy` run as the service role only. |
| Views | **Pass.** Both views use `security_invoker`, so RLS applies through them. |
| Cross-site scripting | **Pass.** React escapes all output. There is no `dangerouslySetInnerHTML`, `innerHTML` or `eval`. A strict Content-Security-Policy (`script-src 'self'`) is set in `vercel.json` and checked in a real browser against the production build: no violations. |
| Clickjacking | **Pass.** `frame-ancestors 'none'` and `X-Frame-Options: DENY`. |
| Open redirect | **Pass after fix.** The post-login redirect now accepts in-app paths only. |
| CSV / spreadsheet injection | **Pass.** Cells starting with `= + - @` are neutralised (`src/lib/csv.ts`, unit-tested). |
| Input validation | **Pass.** Forms are validated in the browser (zod) **and** in the database (check constraints: note lengths, enums, ranges). |
| Dependencies | **Pass.** `npm audit` found 0 known vulnerabilities, in production and development dependencies. CI fails on new high-severity issues. |
| Audit trail | **Pass.** Sign-in, profile views, exports, printing, list and monitoring changes, jobs, role matches, feedback, reviews and data requests are logged to an append-only table. |
| Transport | **Pass.** HSTS (2 years) and `upgrade-insecure-requests`. Supabase is HTTPS-only. |

## Residual risks and recommendations

1. **The client can call the API directly.** Anyone with a login can query
   everything RLS allows them, outside the UI, for example to bulk-download all
   shared market data their organisation can read. Before real data: add rate
   limits (Supabase API settings or an edge gateway), and consider serving
   market data through paginated RPC functions with per-organisation quotas.
2. **Audit entries are written by the client.** RLS stops anyone editing or
   deleting entries, and stops one organisation writing into another's log.
   But a determined user could skip logging their own views. For stronger
   assurance, move view/export logging into server-side functions.
3. **Authentication settings live in the Supabase dashboard.** Turn on email
   confirmation, a strong password policy, leaked-password protection, and MFA
   for owners and admins. See DEPLOYMENT.md.
4. **No virus scanning or file upload exists yet.** Keep it that way until a
   scanning pipeline is added.
5. **Demo mode stores data in `localStorage`.** That is acceptable because the
   data is synthetic. Never load real data in Demo mode.
6. **`style-src 'unsafe-inline'`** is allowed because the chart library sets
   inline styles. Scripts remain strictly self-hosted.
7. **The live Supabase project is untested.** The SQL has been tested on
   Postgres 16 with a stand-in `auth` schema. Re-run the RLS test script
   against a Supabase *staging* project before launch.

## How to re-run the checks

```bash
npm audit
npm test && npm run e2e
PGURL=postgres://… npm run test:db
npm run build && npm run serve:dist   # then open http://localhost:4173 and check the console for CSP errors
```
