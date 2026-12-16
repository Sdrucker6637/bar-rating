import {
  CATEGORY_LABEL,
  MIN_FOR_PATTERNS,
  f2,
  mean,
  pstdev,
  type Category,
  type CategoryStat,
  type YearReview,
} from "./stats";

/**
 * The rating personality — derived, never assigned.
 *
 * The archetype comes from the category that DRIVES the overall scores: the
 * one accounting for the biggest share of the spread between the best and
 * worst bars (see analyzeCategories). That's what actually decides where a
 * bar finishes, which often isn't the category rated most generously — and
 * the gap between the two is usually the most revealing line on the screen.
 *
 * Grading temperament (overall mean, and how spread out the scores are)
 * adds a modifier or, at the extremes, overrides the title.
 */

export interface Personality {
  title: string;
  /** e.g. "Generous grader · Steady hand" */
  traits: string[];
  /** The playful read — labelled as interpretation in the UI. */
  take: string;
  /** The finding behind it, stated plainly. */
  finding: string;
  driver: CategoryStat;
  softest: CategoryStat;
  harshest: CategoryStat;
  mean: number;
  spread: number;
  basis: number;
}

const ARCHETYPES: Record<Category, { title: string; take: string }> = {
  vibe: {
    title: "The Atmosphere Snob",
    take: "Lighting, music, the general feeling of being somewhere. You can taste a vibe.",
  },
  value: {
    title: "The Value Hunter",
    take: "A great bar is a great bar. A great bar with a $9 martini is a religious experience.",
  },
  service: {
    title: "The Hospitality Hawk",
    take: "Be nice to you and you'll be nice to them. Ignore you and it goes on the permanent record.",
  },
  drinks: {
    title: "The Beverage Purist",
    take: "Everything else is set dressing. You came here to drink and you will be judging the drink.",
  },
  food: {
    title: "The Bar-Snack Gourmand",
    take: "Technically you're rating bars. Practically, you're rating the fries.",
  },
};

export function computePersonality(review: YearReview): Personality | null {
  const cats = review.categories;
  if (!cats || review.complete.length < MIN_FOR_PATTERNS) return null;
  const withShare = cats.filter((c) => c.share !== null);
  if (!withShare.length) return null;

  const driver = [...withShare].sort((a, b) => b.share! - a.share!)[0];
  const softest = [...cats].sort((a, b) => b.deviation - a.deviation)[0];
  const harshest = [...cats].sort((a, b) => a.deviation - b.deviation)[0];
  const overall = review.complete.map((r) => r.score);
  const m = mean(overall);
  const sd = pstdev(overall);

  const traits: string[] = [];
  let title = ARCHETYPES[driver.cat].title;
  let take = ARCHETYPES[driver.cat].take;
  if (m <= 5.5) {
    title = "The Unforgiving Critic";
    take = `An average of ${f2(m)}. Bars fear you, and frankly they should.`;
    traits.push(ARCHETYPES[driver.cat].title.replace(/^The /, "Part "));
  } else if (m >= 8) {
    title = "The Easy Grader";
    take = `An average of ${f2(m)}. Every bar's a winner and you're everyone's favourite customer.`;
    traits.push(ARCHETYPES[driver.cat].title.replace(/^The /, "Part "));
  } else if (m >= 7.25) traits.push("Generous grader");
  else if (m <= 6) traits.push("Tough grader");
  else traits.push("Fair-minded grader");
  if (sd >= 1.4) traits.push("Wild swings");
  else if (sd <= 0.6) traits.push("Never surprised");
  else traits.push("Steady hand");

  const driverPct = Math.round(driver.share! * 100);
  let finding = `${CATEGORY_LABEL[driver.cat]} explains ${driverPct}% of the gap between your best and worst bars — more than any other category.`;
  if (softest.cat !== driver.cat && softest.deviation >= 0.3) {
    finding += ` You're most generous on ${CATEGORY_LABEL[softest.cat].toLowerCase()} (${f2(softest.mean)} avg), but it isn't what decides where a bar finishes.`;
  }

  return {
    title,
    traits,
    take,
    finding,
    driver,
    softest,
    harshest,
    mean: m,
    spread: sd,
    basis: review.complete.length,
  };
}
