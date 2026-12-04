# How the baseline mobility score works

**Status: a transparent rules-based baseline. It is NOT a trained or validated
machine-learning model, and no accuracy is claimed.**

All weights are in `src/engine/config/baseline-v1.json`, and the Settings →
Scoring model page shows them.

## Inputs (allow-listed)

1. **Company signals** for the current employer over the last 365 days:
   layoffs, restructuring, acquisitions, mergers, leadership changes,
   performance changes, workforce changes and funding.
2. **Career history**: start dates, end dates and titles only.
3. **Company headcount trend** over 12 months.

Sensitive characteristics are rejected by `src/engine/guard.ts`.

## Calculation

1. **Each company signal adds points:** type weight × magnitude × recency ×
   relevance × evidence confidence.
   - Recency halves every 120 days.
   - Relevance is 1.0 when the signal affects the person's job function, 0.85
     when it is company-wide, and 0.4 when it affects another function.
   - Growth signals (funding, team expansion) subtract points.
2. **Career patterns:**
   - Up to +14 when the person's current tenure is long compared with their
     own average at previous employers. This needs at least two previous
     employers.
   - Up to +10 for 18–36+ months in the same role.
   - −8 for early tenure (under 9 months).
3. **Workforce:**
   - Up to +10 for headcount contraction (−5% to −20%).
   - −4 for strong growth.
4. **Mobility index** = 100 × (1 − e^(−points/35)), where points include a base
   of 8. The index runs from 0 to 100.
   - Elevated: 65 or above.
   - Emerging: 40 or above.
5. **Outlooks:**
   - The 90-day outlook is 0.9 × the index.
   - The 30-day and 60-day outlooks are shares of the 90-day value. The share is
     larger when most of the evidence is recent (the last 75 days).
   - The **forecast window** is the first horizon whose outlook reaches 40.
6. **Confidence** combines four things:
   - how much evidence there is;
   - how many different categories it covers;
   - how fresh it is;
   - the source confidence.

   Each piece of missing information reduces it.

Every contributing item is stored as evidence with its source, date, relevance
and points.

## The path to a validated model

1. Recruiter outcomes are recorded (`recruitment_activities`) against the
   exact prediction shown. A database trigger turns them into
   `prediction_outcomes`, and a weaker signal never overwrites a stronger one.
   *Settings → Scoring model* and the *Prediction performance* report show the
   results. Rates stay hidden until a band has at least 30 outcomes. **Done.**
2. With enough outcomes, back-test the stored predictions. That gives
   calibration curves, precision by band, and false-positive analysis. The
   `prediction_performance` view is the starting point.
3. Train a model in Python against the same input and output contract
   (`engine-py/`), compare it with the baseline, and deploy it behind a new
   `model_version`.
4. Only then publish accuracy figures, together with their evidence.
