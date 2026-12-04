# Privacy, security and responsible AI

| Requirement | How it is met today |
|---|---|
| No sensitive characteristics | The schema has no such columns. The engine's allow-list rejects them (`src/engine/guard.ts`, with tests in TypeScript and Python). |
| No inferences about health, circumstances or private intentions | Only professional and company signals are used. All wording says "estimated likelihood" or "may become receptive". |
| Never claim intent to leave | Every prediction shows the statement "estimate, not a confirmed intention". It is also repeated in exports and explanations. |
| Observed vs. estimated vs. missing | Profiles separate *Observed facts*, *Model estimates* and *Missing information*. Evidence is tagged *observed* or *derived*. |
| Uncertainty shown | Every prediction shows a confidence level, data freshness and its missing information. Gaps lower confidence and are never filled in. |
| Human review | On every profile, recruiters can **Mark reviewed** a prediction, or **Flag** it with a required reason. Reviews are stored per organisation (`prediction_reviews`) and audited. |
| Role fit vs. mobility | Role fit (`role-fit-rules-v1`) is scored separately from mobility likelihood, and the two are never blended. A shortlist is ranked on fit alone. Both use professional facts only. |
| Outcome feedback | Recruiters record what actually happened (contacted, replied, hired …). Outcomes feed back-testing. No accuracy figure is shown below a minimum sample of 30 per band. |
| Reports | Every report and CSV states that the data is synthetic (in demo), that estimates are not intentions, and that they are not automated employment decisions. |
| Correction and deletion | "Request correction / deletion" on each profile records a data-subject request (`data_corrections`). `erase_professional()` deletes a person and everything derived from them, and can only be run server-side. |
| Role-based access and isolation | Organisation roles plus Postgres row-level security, tested in `supabase/tests/rls_test.sql`. |
| Audit trail | Sign-ins, profile views, exports, list and monitoring changes, and data requests go to an append-only `audit_log`. |
| Data minimisation and retention | Each organisation sets a retention period. `apply_retention_policy()` deletes expired audit entries and should be scheduled daily. |
| Provenance | Every record links to a `data_sources` row with permitted usage and legal basis. |
| Not for automated decisions | Stated throughout the interface. Predictions never decide hiring eligibility. |

## Before using real personal data (legal checklist)

- Complete a **Data Protection Impact Assessment (DPIA)**. Profiling for
  recruitment is likely to be "high risk" under UK GDPR.
- Document a **lawful basis**, usually legitimate interests with a written
  Legitimate Interests Assessment, and an **Article 14 notice** process for
  people whose data comes from third parties.
- Confirm each data provider's **licence or terms** allow this use. Never
  scrape websites whose terms prohibit it.
- Agree retention periods, and make sure deletion reaches backups.
- Have a UK data-protection specialist review this before any pilot with real
  data.
