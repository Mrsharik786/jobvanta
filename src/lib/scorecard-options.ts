/** Client-safe scorecard labels and types (no database imports). */

export const SCORECARD_RECOMMENDATIONS = ['STRONG_YES', 'YES', 'NEUTRAL', 'NO'] as const;
export type ScorecardRecommendation = (typeof SCORECARD_RECOMMENDATIONS)[number];

export const SCORECARD_RECOMMENDATION_LABELS: Record<ScorecardRecommendation, string> = {
  STRONG_YES: 'Strong yes',
  YES: 'Yes',
  NEUTRAL: 'Neutral',
  NO: 'No',
};

export const SCORECARD_RECOMMENDATION_TONES: Record<ScorecardRecommendation, string> = {
  STRONG_YES: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  YES: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  NEUTRAL: 'bg-soft text-muted',
  NO: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

export function recommendationLabel(value: string): string {
  return SCORECARD_RECOMMENDATION_LABELS[value as ScorecardRecommendation] ?? value;
}

export function recommendationTone(value: string): string {
  return SCORECARD_RECOMMENDATION_TONES[value as ScorecardRecommendation] ?? 'bg-soft text-muted';
}
