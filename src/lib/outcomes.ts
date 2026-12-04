/**
 * Turns recruiter feedback into prediction outcomes, and summarises
 * predictive performance. Mirrors the SQL trigger in
 * supabase/migrations/0004_feedback_review.sql.
 */
import type { ActivityType, LikelihoodBand, OutcomeType, Prediction, PredictionOutcome } from '@/data/types';

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  contacted: 'Contacted',
  replied: 'Replied',
  interested: 'Interested',
  not_interested: 'Not interested',
  screening_completed: 'Screening completed',
  interview_completed: 'Interview completed',
  offer_made: 'Offer made',
  hired: 'Hired',
  no_response: 'No response',
  outcome_unknown: 'Outcome unknown',
};

export const OUTCOME_LABEL: Record<OutcomeType, string> = {
  moved_within_window: 'Moved within forecast window',
  moved_after_window: 'Moved after forecast window',
  did_not_move: 'Did not move',
  responded_positively: 'Responded positively',
  responded_negatively: 'Responded negatively',
  no_response: 'No response',
  unknown: 'Unknown',
};

const RANK: Record<OutcomeType, number> = {
  moved_within_window: 6, moved_after_window: 6, did_not_move: 5,
  responded_positively: 4, responded_negatively: 3, no_response: 2, unknown: 1,
};
export const outcomeRank = (o: OutcomeType) => RANK[o];

const WINDOW_DAYS: Record<string, number | null> = { '30': 30, '60': 60, '90': 90, beyond_90: null };

export function deriveOutcome(activity: ActivityType, prediction: Pick<Prediction, 'assessed_at' | 'forecast_window'>, occurredAt: string): { outcome: OutcomeType; days: number } | null {
  const days = Math.floor((Date.parse(occurredAt) - Date.parse(prediction.assessed_at)) / 86_400_000);
  const w = WINDOW_DAYS[prediction.forecast_window];
  const outcome: OutcomeType | null =
    activity === 'hired' ? (w !== null && days <= w ? 'moved_within_window' : 'moved_after_window')
      : activity === 'interested' ? 'responded_positively'
        : activity === 'not_interested' ? 'responded_negatively'
          : activity === 'no_response' ? 'no_response'
            : activity === 'outcome_unknown' ? 'unknown'
              : null;
  return outcome ? { outcome, days } : null;
}

/** Minimum outcomes per band before any rate is shown. Below this, results are statistically meaningless. */
export const MIN_SAMPLE = 30;

export interface PerformanceRow {
  band: LikelihoodBand;
  outcomes: number;
  positive: number; // moved or responded positively
  negative: number; // responded negatively, no response, did not move
  positiveRate: number | null; // null when below MIN_SAMPLE
}

export function computePerformance(outcomes: PredictionOutcome[], predictions: Map<string, Prediction>) {
  const bands: LikelihoodBand[] = ['high', 'emerging', 'low'];
  const rows: PerformanceRow[] = bands.map((band) => {
    const os = outcomes.filter((o) => predictions.get(o.prediction_id)?.likelihood_band === band && o.outcome !== 'unknown');
    const positive = os.filter((o) => ['moved_within_window', 'moved_after_window', 'responded_positively'].includes(o.outcome)).length;
    const negative = os.length - positive;
    return { band, outcomes: os.length, positive, negative, positiveRate: os.length >= MIN_SAMPLE ? positive / os.length : null };
  });
  const high = outcomes.filter((o) => predictions.get(o.prediction_id)?.likelihood_band === 'high');
  return {
    rows,
    total: outcomes.length,
    /** Elevated estimates where the person responded negatively or not at all. */
    falsePositives: high.filter((o) => ['responded_negatively', 'no_response', 'did_not_move'].includes(o.outcome)).length,
    movedWithinWindow: outcomes.filter((o) => o.outcome === 'moved_within_window').length,
    movedAfterWindow: outcomes.filter((o) => o.outcome === 'moved_after_window').length,
    sufficient: rows.some((r) => r.positiveRate !== null),
  };
}
