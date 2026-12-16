import { haversineMeters } from "../scoring";
import {
  CATEGORIES,
  num,
  CATEGORY_LABEL,
  f1,
  f2,
  pstdev,
  type Category,
  type RankedBar,
  type YearReview,
} from "./stats";

/**
 * Awards & superlatives. Every award is a calculation over the edition's
 * ranked bars (scored, not disqualified), with a stated rule (`rule`) and a
 * minimum-data guard. When nothing qualifies, the award is simply absent —
 * no award is ever handed out to fill a slot.
 */

export type AwardTone = "jaune" | "pois" | "vert" | "rouge" | "blanc" | "nuit";

export interface Award {
  key: string;
  title: string;
  /** The winning bar. */
  winner: RankedBar;
  /** The headline figure, e.g. "10 drinks" or "8.30". */
  stat: string;
  /** The defensible rule behind it, in one line. */
  rule: string;
  /** A short irreverent line — clearly the voice, not the finding. */
  quip: string;
  tone: AwardTone;
  /** For mountain/flat profile awards: draw the category profile. */
  profile?: boolean;
}

const MILE_M = 1609.34;
const notesOf = (r: RankedBar) => String(r.bar.notes || "").trim();
const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function catBest(review: YearReview, cat: Category) {
  return review.categoryBests.find((c) => c.cat === cat) ?? null;
}

const CATEGORY_AWARDS: { cat: Category; key: string; title: string; quip: (name: string, v: number) => string; tone: AwardTone }[] = [
  { cat: "vibe", key: "best_atmosphere", title: "Best Atmosphere", tone: "nuit",
    quip: (_n, v) => (v >= 10 ? "A perfect 10 for the feeling of being there. Couldn't tell you why." : "The lighting alone deserved a toast.") },
  { cat: "drinks", key: "best_drinks", title: "Best Drinks", tone: "nuit",
    quip: (_n, v) => (v >= 10 ? "Flawless pours. The bar for the bar." : "The pour you're still describing to strangers.") },
  { cat: "food", key: "best_food", title: "Best Food", tone: "nuit",
    quip: () => "Technically a bar. Spiritually a kitchen." },
  { cat: "service", key: "best_service", title: "Best Service", tone: "nuit",
    quip: () => "They remembered your order. Or at least pretended to." },
  { cat: "value", key: "best_bang", title: "Best Bang for Your Buck", tone: "vert",
    quip: () => "Your wallet's favourite bar, by a mile." },
];

export function computeAwards(review: YearReview): Award[] {
  const awards: Award[] = [];
  const ranked = review.ranked;
  const complete = review.complete;
  if (!ranked.length) return awards;

  // ---- Bar of the Year: the classification leader (Bar Battles included).
  const leader = ranked[0];
  awards.push({
    key: "bar_of_the_year",
    title: "Bar of the Year",
    winner: leader,
    stat: f2(leader.score),
    rule: "Highest overall score in this edition's classification.",
    quip: "The maillot jaune. Wear it with pride, wear it with a hangover.",
    tone: "jaune",
  });

  // ---- Category bests.
  for (const def of CATEGORY_AWARDS) {
    const best = catBest(review, def.cat);
    if (!best) continue;
    awards.push({
      key: def.key,
      title: def.title,
      winner: best.bar,
      stat: `${f1(best.value)} ${CATEGORY_LABEL[def.cat].toLowerCase()}`,
      rule:
        `Highest ${CATEGORY_LABEL[def.cat].toLowerCase()} score` +
        (best.tiedWith ? ` (tied with ${best.tiedWith} other${best.tiedWith === 1 ? "" : "s"}; the higher overall finisher takes it).` : "."),
      quip: def.quip(best.bar.bar.name, best.value),
      tone: def.tone,
    });
  }

  if (complete.length >= 4) {
    const spread = complete.map((r) => ({ r, sd: pstdev(CATEGORIES.map((c) => r.cats[c]!)) }));
    // ---- Most Consistent: smallest spread across the five categories.
    const flat = [...spread].sort((a, b) => a.sd - b.sd || a.r.rank - b.r.rank)[0];
    awards.push({
      key: "most_consistent",
      title: "Most Consistent",
      winner: flat.r,
      stat: `±${flat.sd.toFixed(2)}`,
      rule: "Smallest spread (standard deviation) across its five category scores.",
      quip: "The flat stage. Nothing great, nothing terrible, nothing to report.",
      tone: "blanc",
      profile: true,
    });
    // ---- Most Polarizing: largest spread.
    const peaky = [...spread].sort((a, b) => b.sd - a.sd || a.r.rank - b.r.rank)[0];
    if (peaky.r.bar.id !== flat.r.bar.id) {
      const hi = CATEGORIES.reduce((a, c) => (peaky.r.cats[c]! > peaky.r.cats[a]! ? c : a));
      const lo = CATEGORIES.reduce((a, c) => (peaky.r.cats[c]! < peaky.r.cats[a]! ? c : a));
      awards.push({
        key: "most_polarizing",
        title: "Most Polarizing",
        winner: peaky.r,
        stat: `${f1(peaky.r.cats[hi])} ${CATEGORY_LABEL[hi].toLowerCase()} · ${f1(peaky.r.cats[lo])} ${CATEGORY_LABEL[lo].toLowerCase()}`,
        rule: "Largest spread (standard deviation) across its five category scores.",
        quip: "The mountain stage. Summits and ravines, sometimes in the same round.",
        tone: "pois",
        profile: true,
      });
    }
  }

  // ---- Hidden Gem: the highest top-half finisher that sits more than a
  // mile from every other bar visited this edition (same yardstick as the
  // "Off the Beaten Path" badge). Needs coordinates; bars without them can't
  // be measured and are skipped.
  if (ranked.length >= 4) {
    const geo = review.visited.filter(
      (s) => num(s.bar.latitude) !== null && num(s.bar.longitude) !== null,
    );
    const isolation = (r: RankedBar): number | null => {
      const lat = num(r.bar.latitude);
      const lng = num(r.bar.longitude);
      if (lat === null || lng === null || geo.length < 3) return null;
      let nearest = Infinity;
      for (const s of geo) {
        if (s.bar.id === r.bar.id) continue;
        nearest = Math.min(nearest, haversineMeters(lat, lng, num(s.bar.latitude)!, num(s.bar.longitude)!));
      }
      return Number.isFinite(nearest) ? nearest : null;
    };
    const half = Math.ceil(ranked.length / 2);
    for (const r of ranked.slice(0, half)) {
      const d = isolation(r);
      if (d !== null && d > MILE_M) {
        const miles = d / MILE_M;
        awards.push({
          key: "hidden_gem",
          title: "Hidden Gem",
          winner: r,
          stat: `${ord(r.rank)} overall, ${miles >= 10 ? Math.round(miles) : miles.toFixed(1)} mi from the pack`,
          rule: "Highest top-half finisher more than a mile from every other bar visited.",
          quip: "Off the map, near the top. Worth the trip.",
          tone: "vert",
        });
        break;
      }
    }
  }

  // ---- Most Underrated: overall score beats its own vibe score by the most
  // (didn't look like much; delivered anyway).
  const vibeGap = complete
    .map((r) => ({ r, d: r.score - r.cats.vibe! }))
    .sort((a, b) => b.d - a.d || a.r.rank - b.r.rank)[0];
  if (vibeGap && vibeGap.d >= 0.5) {
    awards.push({
      key: "most_underrated",
      title: "Most Underrated",
      winner: vibeGap.r,
      stat: `+${vibeGap.d.toFixed(2)} over its vibe`,
      rule: "Largest margin by which its overall score beats its vibe score.",
      quip: "Didn't look like much. Delivered anyway. Never judge a bar by its lighting.",
      tone: "blanc",
    });
  }

  // ---- All Looks: vibe score beats overall by the most.
  const looks = complete
    .map((r) => ({ r, d: r.cats.vibe! - r.score }))
    .sort((a, b) => b.d - a.d || a.r.rank - b.r.rank)[0];
  if (looks && looks.d >= 1.5) {
    awards.push({
      key: "all_looks",
      title: "Style Over Substance",
      winner: looks.r,
      stat: `${f1(looks.r.cats.vibe)} vibe, ${f2(looks.r.score)} overall`,
      rule: "Largest margin by which its vibe score beats its overall score.",
      quip: "Gorgeous room. Shame about everything else in it.",
      tone: "pois",
    });
  }

  // ---- Most Unexpected Favorite: the highest finisher in the top third
  // despite scoring 4 or lower in some category.
  if (complete.length >= 6) {
    const cutoff = Math.ceil(ranked.length / 3);
    const odd = complete.find(
      (r) => r.rank <= cutoff && CATEGORIES.some((c) => r.cats[c]! <= 4),
    );
    if (odd) {
      const low = CATEGORIES.reduce((a, c) => (odd.cats[c]! < odd.cats[a]! ? c : a));
      awards.push({
        key: "unexpected_favorite",
        title: "Most Unexpected Favorite",
        winner: odd,
        stat: `${ord(odd.rank)} despite a ${f1(odd.cats[low])} for ${CATEGORY_LABEL[low].toLowerCase()}`,
        rule: "Highest top-third finisher with a 4 or lower in at least one category.",
        quip: "Fatal flaw, forgiven. Love is blind (and a little drunk).",
        tone: "jaune",
      });
    }
  }

  // ---- Biggest Disappointment: bottom-half finisher whose best category
  // most outshines its final score (it had something, and blew it).
  if (complete.length >= 4) {
    const half = Math.floor(ranked.length / 2);
    const fumble = complete
      .filter((r) => r.rank > half)
      .map((r) => {
        const hi = CATEGORIES.reduce((a, c) => (r.cats[c]! > r.cats[a]! ? c : a));
        return { r, hi, d: r.cats[hi]! - r.score };
      })
      .sort((a, b) => b.d - a.d || b.r.rank - a.r.rank)[0];
    if (fumble && fumble.d >= 2) {
      awards.push({
        key: "biggest_disappointment",
        title: "Biggest Disappointment",
        winner: fumble.r,
        stat: `${f1(fumble.r.cats[fumble.hi])} ${CATEGORY_LABEL[fumble.hi].toLowerCase()}, finished ${ord(fumble.r.rank)}`,
        rule: "Bottom-half finisher whose best category beat its overall score by the most.",
        quip: notesOf(fumble.r) ? `In your own words: "${notesOf(fumble.r)}"` : "It had one job it was great at. It also had four others.",
        tone: "rouge",
      });
    }
  }

  // ---- The Porcelain Prize: biggest bathroom bonus (an actual stored field).
  const throne = ranked
    .filter((r) => Number(r.bar.bathroomBonus) > 0)
    .sort((a, b) => Number(b.bar.bathroomBonus) - Number(a.bar.bathroomBonus) || a.rank - b.rank)[0];
  if (throne) {
    awards.push({
      key: "porcelain_prize",
      title: "The Porcelain Prize",
      winner: throne,
      stat: `+${f1(Number(throne.bar.bathroomBonus))} bathroom bonus`,
      rule: "Largest bathroom bonus awarded this edition.",
      quip: "Some bars are worth visiting for the bathroom alone. This is that bar.",
      tone: "blanc",
    });
  }

  // ---- Lanterne Rouge: last place on the classification.
  if (ranked.length >= 3) {
    const last = ranked[ranked.length - 1];
    awards.push({
      key: "lanterne_rouge",
      title: "Lanterne Rouge",
      winner: last,
      stat: f2(last.score),
      rule: "Lowest overall score in the classification.",
      quip: notesOf(last) ? `"${notesOf(last)}"` : "Last place. Someone had to be. It was them.",
      tone: "rouge",
    });
  }

  return awards;
}

/** Awards that get their own screen; the rest appear in the ceremony. */
export const FEATURED_AWARDS = new Set(["bar_of_the_year", "lanterne_rouge"]);
export const CATEGORY_AWARD_KEYS = new Set(CATEGORY_AWARDS.map((a) => a.key));
