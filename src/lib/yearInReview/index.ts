import { computeAwards, type Award } from "./awards";
import { computeInsights, type Insight } from "./insights";
import { computePersonality, type Personality } from "./personality";
import { computeYearReview, type ReviewInput, type YearReview } from "./stats";

export interface Retrospective {
  review: YearReview;
  awards: Award[];
  personality: Personality | null;
  insights: Insight[];
}

/** Everything the year-in-review shows, computed in one pass from the
 *  shared document's arrays. Pure — safe to memoize on its inputs. */
export function buildRetrospective(input: ReviewInput): Retrospective {
  const review = computeYearReview(input);
  return {
    review,
    awards: computeAwards(review),
    personality: computePersonality(review),
    insights: computeInsights(review),
  };
}

export * from "./stats";
export type { Award, AwardTone } from "./awards";
export type { Insight } from "./insights";
export type { Personality } from "./personality";
