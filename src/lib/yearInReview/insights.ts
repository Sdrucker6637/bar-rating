import {
  CATEGORY_LABEL,
  MIN_FOR_PATTERNS,
  f2,
  mean,
  type YearReview,
} from "./stats";

/**
 * "Things we noticed" — patterns that pass an explicit evidence bar.
 *
 * Each insight carries the FINDING (a plain, checkable statement of what
 * the data shows), the basis it rests on, and a separate TAKE (the playful
 * interpretation). The UI labels the two differently so a joke is never
 * mistaken for a fact. Anything below its threshold is left out entirely.
 */

export interface Insight {
  key: string;
  finding: string;
  take: string;
  basis: string;
  /** Higher shows first. */
  weight: number;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function computeInsights(review: YearReview): Insight[] {
  const out: Insight[] = [];
  const cats = review.categories;
  const n = review.complete.length;
  const basis = `${n} fully scored bar${n === 1 ? "" : "s"}`;

  if (cats && n >= MIN_FOR_PATTERNS) {
    const shares = cats.filter((c) => c.share !== null);
    // The category that barely moves the final score.
    const quiet = [...shares].sort((a, b) => a.share! - b.share!)[0];
    if (quiet && quiet.share! <= 0.12) {
      out.push({
        key: "ignored_category",
        finding: `${CATEGORY_LABEL[quiet.cat]} barely moves your final scores: it explains just ${pct(Math.max(0, quiet.share!))} of the spread between your best and worst bars.`,
        take:
          quiet.cat === "value"
            ? "You say you care about prices. Your scorecards say otherwise."
            : quiet.cat === "food"
              ? "The kitchen could be on fire and it wouldn't change your ranking."
              : `${CATEGORY_LABEL[quiet.cat]} is apparently a formality.`,
        basis,
        weight: 8,
      });
    }

    // Generous / harsh categories (≥0.4 points from the overall average).
    const soft = [...cats].sort((a, b) => b.deviation - a.deviation)[0];
    if (soft.deviation >= 0.4) {
      out.push({
        key: "soft_spot",
        finding: `You hand out ${CATEGORY_LABEL[soft.cat].toLowerCase()} points freely: ${f2(soft.mean)} on average, ${soft.deviation.toFixed(2)} above your overall average.`,
        take: "A soft touch, and the bars can tell.",
        basis,
        weight: 6,
      });
    }
    const hard = [...cats].sort((a, b) => a.deviation - b.deviation)[0];
    if (hard.deviation <= -0.4) {
      out.push({
        key: "harsh_on",
        finding: `${CATEGORY_LABEL[hard.cat]} is where you're stingiest: ${f2(hard.mean)} on average, ${Math.abs(hard.deviation).toFixed(2)} below your overall average.`,
        take:
          hard.cat === "service"
            ? "Somewhere, a bartender is sensing a disturbance."
            : hard.cat === "value"
              ? "New York prices, Midwestern expectations."
              : "Standards. You have them.",
        basis,
        weight: 6,
      });
    } else {
      const svc = cats.find((c) => c.cat === "service")!;
      if (Math.abs(svc.deviation) < 0.25) {
        out.push({
          key: "fair_on_service",
          finding: `You're not especially harsh on service: ${f2(svc.mean)} on average, within a quarter point of everything else.`,
          take: "Bartenders of the world can relax. Slightly.",
          basis,
          weight: 2,
        });
      }
    }

    // Categories that travel together vs. ones that live alone.
    if (n >= 8) {
      const withR = cats.filter((c) => c.looR !== null);
      const together = [...withR].sort((a, b) => b.looR! - a.looR!)[0];
      if (together && together.looR! >= 0.5) {
        out.push({
          key: "travels_together",
          finding: `Bars with better ${CATEGORY_LABEL[together.cat].toLowerCase()} tend to score better on everything else too — it tracks your other four categories more closely than anything.`,
          take:
            together.cat === "drinks"
              ? "Good drink, good night. Hard to argue."
              : "Get that one right and the rest seems to follow.",
          basis,
          weight: 5,
        });
      }
      const loner = [...withR].filter((c) => c.cat !== quiet?.cat).sort((a, b) => Math.abs(a.looR!) - Math.abs(b.looR!))[0];
      if (loner && Math.abs(loner.looR!) < 0.15 && loner.cat !== together?.cat) {
        out.push({
          key: "island",
          finding: `Your ${CATEGORY_LABEL[loner.cat].toLowerCase()} scores have essentially nothing to do with how you rate the rest of a bar.`,
          take: `${CATEGORY_LABEL[loner.cat]} lives on its own little island.`,
          basis,
          weight: 4,
        });
      }
    }
  }

  // Best and worst bar in the same neighborhood.
  const ranked = review.ranked;
  if (ranked.length >= 4) {
    const top = ranked[0];
    const last = ranked[ranked.length - 1];
    if (top.hood && last.hood && top.hood.key === last.hood.key) {
      out.push({
        key: "same_hood_extremes",
        finding: `${top.hood.name} is home to both your #1 (${top.bar.name}) and your last-place bar (${last.bar.name}).`,
        take: `${top.hood.name} giveth, ${top.hood.name} taketh away.`,
        basis: `${ranked.length} ranked bars`,
        weight: 9,
      });
    }

    // Top five over-concentrated in one neighborhood.
    if (ranked.length >= 10) {
      const top5 = ranked.slice(0, 5);
      const counts = new Map<string, { name: string; c: number }>();
      for (const r of top5) {
        if (!r.hood) continue;
        const e = counts.get(r.hood.key) ?? { name: r.hood.name, c: 0 };
        e.c++;
        counts.set(r.hood.key, e);
      }
      const [key, best] = [...counts.entries()].sort((a, b) => b[1].c - a[1].c)[0] ?? [];
      if (key && best.c >= 2) {
        const overall = ranked.filter((r) => r.hood?.key === key).length / ranked.length;
        const inTop = best.c / 5;
        if (inTop >= overall * 1.5) {
          out.push({
            key: "top_concentration",
            finding: `${best.c} of your top 5 are in ${best.name}, which makes up only ${pct(overall)} of your ranked bars.`,
            take: `Just move to ${best.name} already.`,
            basis: `${ranked.length} ranked bars`,
            weight: 7,
          });
        }
      }
    }
  }

  // Did standards drift over the year? Precisely dated, scored bars only.
  const dated = ranked
    .filter((r) => r.date?.precise)
    .sort((a, b) => a.date!.ms - b.date!.ms);
  if (dated.length >= 8) {
    const half = Math.floor(dated.length / 2);
    const early = mean(dated.slice(0, half).map((r) => r.score));
    const late = mean(dated.slice(half).map((r) => r.score));
    const d = late - early;
    out.push(
      Math.abs(d) >= 0.5
        ? {
            key: "drift",
            finding: `Your scores ${d > 0 ? "rose" : "fell"} as the year went on: ${f2(early)} on average for your earlier bars, ${f2(late)} for your later ones.`,
            take: d > 0 ? "Either the bars got better or you got softer. We have a theory." : "Somewhere along the way, you became a critic.",
            basis: `${dated.length} bars with exact log dates`,
            weight: 7,
          }
        : {
            key: "steady",
            finding: `Your standards held steady all year: ${f2(early)} for your earlier bars vs ${f2(late)} for your later ones.`,
            take: "Unflappable. Your liver can't say the same.",
            basis: `${dated.length} bars with exact log dates`,
            weight: 3,
          },
    );
  }

  // Disqualification rate.
  const v = review.totals.visited;
  const dq = review.totals.disqualified;
  if (v >= 5 && dq / v >= 0.15) {
    out.push({
      key: "dq_rate",
      finding: `${dq} of ${v} bars visited (${pct(dq / v)}) were disqualified.`,
      take: "The stewards were busy this year.",
      basis: `${v} visited bars`,
      weight: 3,
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}
