import type { AchievementUnlock, Bar, RankingBattle } from "../types";
import { avgWithFood, avgWithoutFood } from "../scoring";
import { rankEntries, scoresEqual } from "../ranking";
import { formatNight, nightKey, resolveBarDate, yearOf, type BarDate } from "./dates";

/**
 * Year-in-review statistics — pure functions, no React, no Firestore.
 *
 * Everything here is computed on the fly from the same shared document the
 * rest of the app reads. Nothing is written back, and nothing is duplicated.
 *
 * Ground rules:
 *  - Scores come from the app's own scoring functions (avgWithFood /
 *    avgWithoutFood, chosen by the leaderboard's food toggle) and ranking
 *    comes from the app's own rankEntries (Bar Battle tiebreaks included),
 *    so the retrospective's standings always match the leaderboard's.
 *  - A disqualified bar counts as visited but never ranks or wins an award
 *    (it has no score, exactly as on the leaderboard).
 *  - Every derived claim has a minimum-sample guard; when the data can't
 *    support it, the stat is null and the screen that would show it is
 *    skipped rather than padded.
 */

export type Category = "vibe" | "value" | "service" | "drinks" | "food";
export const CATEGORIES: Category[] = ["vibe", "value", "service", "drinks", "food"];
export const CATEGORY_LABEL: Record<Category, string> = {
  vibe: "Vibe",
  value: "Value",
  service: "Service",
  drinks: "Drinks",
  food: "Food",
};

export type FoodMode = "with" | "without";
export type Scope = { kind: "year"; year: number } | { kind: "all" };

/** Minimum visited bars for a year to get its own edition. */
export const MIN_BARS_FOR_EDITION = 3;

export interface ScopedBar {
  bar: Bar;
  date: BarDate | null;
  /** Normalized neighborhood key + display name (null when blank). */
  hood: { key: string; name: string } | null;
  /** Numeric category values; null when unrated. */
  cats: Record<Category, number | null>;
}

export interface RankedBar extends ScopedBar {
  score: number;
  /** 1-based finishing position in this edition's classification. */
  rank: number;
}

// ---------------------------------------------------------------- helpers

export function num(v: unknown): number | null {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, c) => a + c, 0) / xs.length : NaN;

export function pstdev(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

export function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

/** Neighborhood names are free text ("Midtown", "midtown", "Flatiron
 *  District"). Merge case, whitespace, and a trailing "District"; display
 *  the most common spelling, preferring one that's capitalized. */
export function hoodKey(raw: string | null | undefined): string | null {
  const s = String(raw ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+district$/i, "");
  return s ? s.toLowerCase() : null;
}

function hoodDisplayNames(bars: Bar[]): Map<string, string> {
  const spellings = new Map<string, Map<string, number>>();
  for (const b of bars) {
    const key = hoodKey(b.neighborhood);
    if (!key) continue;
    const spelled = String(b.neighborhood)
      .trim()
      .replace(/\s+/g, " ")
      .replace(/\s+district$/i, "");
    const m = spellings.get(key) ?? new Map<string, number>();
    m.set(spelled, (m.get(spelled) ?? 0) + 1);
    spellings.set(key, m);
  }
  const out = new Map<string, string>();
  for (const [key, m] of spellings) {
    const best = [...m.entries()].sort(
      (a, b) =>
        Number(/[A-Z]/.test(b[0])) - Number(/[A-Z]/.test(a[0])) ||
        b[1] - a[1] ||
        a[0].localeCompare(b[0]),
    )[0][0];
    out.set(key, /[A-Z]/.test(best) ? best : best.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  return out;
}

export function scoreFor(b: Bar, foodMode: FoodMode): number | null {
  return foodMode === "with" ? avgWithFood(b) : avgWithoutFood(b);
}

export function inScope(ms: number | null | undefined, scope: Scope): boolean {
  if (scope.kind === "all") return true;
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return false;
  return yearOf(ms) === scope.year;
}

// ---------------------------------------------------------------- editions

export interface Edition {
  scope: Scope;
  label: string;
  visited: number;
}

/** Years with enough visited bars for their own edition (newest first),
 *  plus an all-time edition when it differs from the single available year
 *  (i.e. there's more than one year, or some bars can't be dated). */
export function availableEditions(bars: Bar[]): Edition[] {
  const visited = (bars || []).filter((b) => b && b.status === "visited");
  const byYear = new Map<number, number>();
  let undated = 0;
  for (const b of visited) {
    const d = resolveBarDate(b);
    if (!d) {
      undated++;
      continue;
    }
    const y = yearOf(d.ms);
    byYear.set(y, (byYear.get(y) ?? 0) + 1);
  }
  const years: Edition[] = [...byYear.entries()]
    .filter(([, n]) => n >= MIN_BARS_FOR_EDITION)
    .sort((a, b) => b[0] - a[0])
    .map(([year, n]) => ({ scope: { kind: "year", year }, label: String(year), visited: n }));
  const allDiffers = byYear.size > 1 || undated > 0;
  if (visited.length >= MIN_BARS_FOR_EDITION && (allDiffers || years.length === 0)) {
    years.push({ scope: { kind: "all" }, label: "All time", visited: visited.length });
  }
  return years;
}

export function editionLabel(scope: Scope): string {
  return scope.kind === "all" ? "All time" : String(scope.year);
}

// ---------------------------------------------------------------- review shape

export interface CategoryStat {
  cat: Category;
  mean: number;
  n: number;
  /** mean − grand mean of all categories (positive = generous here). */
  deviation: number;
  /** Share of the variance in overall scores this category accounts for
   *  (sums to 1 across categories). null when there's too little data. */
  share: number | null;
  /** Correlation with the mean of the OTHER four categories. */
  looR: number | null;
}

export interface Histogram {
  bins: { value: number; count: number }[];
  total: number;
  favourite: { value: number; count: number } | null;
  tens: number;
  lowest: { value: number; bars: string[] } | null;
  distinctUsed: number;
}

export interface Timeline {
  /** Year scope: 12 months. All-time: one bucket per year. */
  buckets: { label: string; precise: number; approx: number }[];
  preciseCount: number;
  approxCount: number;
  busiestNight: { label: string; bars: string[] } | null;
  firstBar: { name: string; precise: boolean } | null;
  latestBar: { name: string } | null;
}

export interface HoodStat {
  key: string;
  name: string;
  count: number;
  scoredCount: number;
  avg: number | null;
}

export interface MapPoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  score: number | null;
  rank: number | null;
  disqualified: boolean;
  hood: string | null;
  /** Order logged (precise dates only), for drawing the route. */
  order: number | null;
}

export interface PhotoFinish {
  a: RankedBar;
  b: RankedBar;
  gap: number;
  /** True when the two were tied and a Bar Battle split them. */
  battleDecided: boolean;
}

export interface CategoryBest {
  cat: Category;
  bar: RankedBar;
  value: number;
  /** How many ranked bars share that top value. */
  tiedWith: number;
}

export interface YearReview {
  scope: Scope;
  label: string;
  foodMode: FoodMode;
  /** Visited bars logged in this edition (DQ'd included). */
  visited: ScopedBar[];
  /** Ranked (scored, not DQ'd) bars in classification order. */
  ranked: RankedBar[];
  /** Visited, not DQ'd, but missing a category needed for a score. */
  incomplete: ScopedBar[];
  disqualified: ScopedBar[];
  /** Visited, not DQ'd, all five categories present — the analysis set. */
  complete: RankedBar[];
  totals: {
    visited: number;
    ranked: number;
    disqualified: number;
    incomplete: number;
    neighborhoods: number;
    avgScore: number | null;
    wishlistAdded: number;
    wishlistOpen: number;
    wishlistConverted: number;
    battles: number;
    tiesDecided: number;
    badges: number;
    scoresGiven: number;
  };
  categories: CategoryStat[] | null;
  grandMean: number | null;
  histogram: Histogram;
  timeline: Timeline;
  hoods: HoodStat[];
  mostExplored: HoodStat | null;
  bestHood: HoodStat | null;
  mapPoints: MapPoint[];
  photoFinish: PhotoFinish | null;
  categoryBests: CategoryBest[];
  mostLopsided: { bar: RankedBar; high: Category; low: Category; gap: number } | null;
}

// ---------------------------------------------------------------- compute

export interface ReviewInput {
  bars: Bar[];
  battles?: RankingBattle[];
  unlocks?: AchievementUnlock[];
  scope: Scope;
  foodMode?: FoodMode;
}

export function computeYearReview(input: ReviewInput): YearReview {
  const scope = input.scope;
  const foodMode: FoodMode = input.foodMode ?? "with";
  const allBars = (input.bars || []).filter((b): b is Bar => !!b && typeof b === "object");
  const battles = (input.battles || []).filter(Boolean);
  const unlocks = (input.unlocks || []).filter(Boolean);
  const names = hoodDisplayNames(allBars);

  const toScoped = (bar: Bar): ScopedBar => {
    const key = hoodKey(bar.neighborhood);
    return {
      bar,
      date: resolveBarDate(bar),
      hood: key ? { key, name: names.get(key) ?? key } : null,
      cats: {
        vibe: num(bar.vibe),
        value: num(bar.value),
        service: num(bar.service),
        drinks: num(bar.drinks),
        food: num(bar.food),
      },
    };
  };

  const visited = allBars
    .filter((b) => b.status === "visited")
    .map(toScoped)
    .filter((s) => inScope(s.date?.ms, scope));

  const disqualified = visited.filter((s) => s.bar.disqualified);
  const eligible = visited.filter((s) => !s.bar.disqualified);

  const scoreById = new Map<string, number>();
  const incomplete: ScopedBar[] = [];
  for (const s of eligible) {
    const sc = scoreFor(s.bar, foodMode);
    if (sc === null || !Number.isFinite(sc)) incomplete.push(s);
    else scoreById.set(s.bar.id, sc);
  }
  const scopedById = new Map(eligible.map((s) => [s.bar.id, s]));
  const orderedBars = rankEntries(
    eligible
      .filter((s) => scoreById.has(s.bar.id))
      .map((s) => ({ item: s.bar, score: scoreById.get(s.bar.id)! })),
    battles,
  );
  const ranked: RankedBar[] = orderedBars.map((bar, i) => ({
    ...scopedById.get(bar.id)!,
    score: scoreById.get(bar.id)!,
    rank: i + 1,
  }));
  const complete = ranked.filter((r) => CATEGORIES.every((c) => r.cats[c] !== null));

  // ---- categories & personality inputs
  const { categories, grandMean } = analyzeCategories(complete);

  // ---- histogram of every individual category score handed out
  const histogram = buildHistogram(eligible);

  // ---- timeline
  const timeline = buildTimeline(visited, scope);

  // ---- geography
  const hoodMap = new Map<string, HoodStat & { sum: number }>();
  for (const s of visited) {
    if (!s.hood) continue;
    const h =
      hoodMap.get(s.hood.key) ??
      { key: s.hood.key, name: s.hood.name, count: 0, scoredCount: 0, avg: null, sum: 0 };
    h.count++;
    const sc = scoreById.get(s.bar.id);
    if (sc !== undefined && !s.bar.disqualified) {
      h.scoredCount++;
      h.sum += sc;
    }
    hoodMap.set(s.hood.key, h);
  }
  const hoods: HoodStat[] = [...hoodMap.values()]
    .map(({ sum, ...h }) => ({ ...h, avg: h.scoredCount ? sum / h.scoredCount : null }))
    .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0) || a.name.localeCompare(b.name));
  const mostExplored = hoods.length && hoods[0].count >= 2 ? hoods[0] : null;
  const bestHood =
    [...hoods]
      .filter((h) => h.scoredCount >= 2 && h.avg !== null)
      .sort((a, b) => b.avg! - a.avg! || b.scoredCount - a.scoredCount)[0] ?? null;

  const rankById = new Map(ranked.map((r) => [r.bar.id, r.rank]));
  const preciseOrder = visited
    .filter((s) => s.date?.precise)
    .sort((a, b) => a.date!.ms - b.date!.ms)
    .map((s) => s.bar.id);
  const mapPoints: MapPoint[] = visited
    .filter((s) => Number.isFinite(num(s.bar.latitude)) && Number.isFinite(num(s.bar.longitude)) && num(s.bar.latitude) !== null)
    .map((s) => ({
      id: s.bar.id,
      name: s.bar.name,
      lat: num(s.bar.latitude)!,
      lng: num(s.bar.longitude)!,
      score: scoreById.get(s.bar.id) ?? null,
      rank: rankById.get(s.bar.id) ?? null,
      disqualified: !!s.bar.disqualified,
      hood: s.hood?.name ?? null,
      order: preciseOrder.indexOf(s.bar.id) >= 0 ? preciseOrder.indexOf(s.bar.id) : null,
    }));

  // ---- photo finish: the closest adjacent pair, highest on the sheet wins ties
  let photoFinish: PhotoFinish | null = null;
  for (let i = 0; i < ranked.length - 1; i++) {
    const a = ranked[i];
    const b = ranked[i + 1];
    const gap = Math.abs(a.score - b.score);
    if (!photoFinish || gap < photoFinish.gap - 1e-9) {
      const tied = scoresEqual(a.score, b.score);
      const battleDecided =
        tied &&
        battles.some(
          (bt) =>
            (bt.bar1Id === a.bar.id && bt.bar2Id === b.bar.id) ||
            (bt.bar1Id === b.bar.id && bt.bar2Id === a.bar.id),
        );
      photoFinish = { a, b, gap: tied ? 0 : gap, battleDecided };
    }
  }

  // ---- best bar in each category (ties resolved by classification order)
  const categoryBests: CategoryBest[] = [];
  for (const cat of CATEGORIES) {
    const withCat = ranked.filter((r) => r.cats[cat] !== null);
    if (!withCat.length) continue;
    const top = Math.max(...withCat.map((r) => r.cats[cat]!));
    const tiedBars = withCat.filter((r) => r.cats[cat] === top);
    categoryBests.push({ cat, bar: tiedBars[0], value: top, tiedWith: tiedBars.length - 1 });
  }

  // ---- most lopsided scorecard
  let mostLopsided: YearReview["mostLopsided"] = null;
  for (const r of complete) {
    let high: Category = "vibe";
    let low: Category = "vibe";
    for (const c of CATEGORIES) {
      if (r.cats[c]! > r.cats[high]!) high = c;
      if (r.cats[c]! < r.cats[low]!) low = c;
    }
    const gap = r.cats[high]! - r.cats[low]!;
    if (!mostLopsided || gap > mostLopsided.gap) mostLopsided = { bar: r, high, low, gap };
  }

  // ---- side quests: wishlist, battles, badges
  const wishlistBars = allBars.filter((b) => b.status === "to-try");
  const wishlistAdded = wishlistBars.filter((b) => inScope(resolveBarDate(b)?.ms, scope)).length;
  const wishlistConverted = visited.filter((s) => s.bar.cameFromWishlist).length;
  const battlesInScope = battles.filter((b) => inScope(num(b.createdAt), scope));
  const rankedIds = new Set(ranked.map((r) => r.bar.id));
  const tiesDecided = battlesInScope.filter(
    (b) =>
      rankedIds.has(b.bar1Id) &&
      rankedIds.has(b.bar2Id) &&
      scoresEqual(scoreById.get(b.bar1Id)!, scoreById.get(b.bar2Id)!),
  ).length;
  const badges = new Set(
    unlocks.filter((u) => inScope(num(u.unlockedAt), scope)).map((u) => u.key),
  ).size;

  const scores = ranked.map((r) => r.score);
  return {
    scope,
    label: editionLabel(scope),
    foodMode,
    visited,
    ranked,
    incomplete,
    disqualified,
    complete,
    totals: {
      visited: visited.length,
      ranked: ranked.length,
      disqualified: disqualified.length,
      incomplete: incomplete.length,
      neighborhoods: hoods.length,
      avgScore: scores.length ? mean(scores) : null,
      wishlistAdded,
      wishlistOpen: wishlistBars.length,
      wishlistConverted,
      battles: battlesInScope.length,
      tiesDecided,
      badges,
      scoresGiven: histogram.total,
    },
    categories,
    grandMean,
    histogram,
    timeline,
    hoods,
    mostExplored,
    bestHood,
    mapPoints,
    photoFinish,
    categoryBests,
    mostLopsided,
  };
}

/** Minimum fully-scored bars before category patterns are reported. */
export const MIN_FOR_PATTERNS = 5;

function analyzeCategories(complete: RankedBar[]): {
  categories: CategoryStat[] | null;
  grandMean: number | null;
} {
  if (complete.length < MIN_FOR_PATTERNS) return { categories: null, grandMean: null };
  const overall = complete.map((r) => mean(CATEGORIES.map((c) => r.cats[c]!)));
  const grandMean = mean(overall);
  const mo = grandMean;
  const varO = mean(overall.map((o) => (o - mo) ** 2));
  const categories = CATEGORIES.map((cat) => {
    const xs = complete.map((r) => r.cats[cat]!);
    const mx = mean(xs);
    // Var(overall) = Σ_c Cov(x_c, overall) / 5, so each category's share of
    // the spread between best and worst bars is Cov(x_c, overall)/(5·Var).
    const cov = mean(xs.map((x, i) => (x - mx) * (overall[i] - mo)));
    const rest = complete.map((r) => mean(CATEGORIES.filter((k) => k !== cat).map((k) => r.cats[k]!)));
    return {
      cat,
      mean: mx,
      n: xs.length,
      deviation: mx - grandMean,
      share: varO > 1e-9 ? cov / (5 * varO) : null,
      looR: pearson(xs, rest),
    };
  });
  return { categories, grandMean };
}

function buildHistogram(eligible: ScopedBar[]): Histogram {
  const counts = new Map<number, number>();
  const lowBars = new Map<number, string[]>();
  let total = 0;
  for (const s of eligible) {
    for (const c of CATEGORIES) {
      const v = s.cats[c];
      if (v === null) continue;
      const bin = Math.min(10, Math.max(0, Math.round(v * 2) / 2));
      counts.set(bin, (counts.get(bin) ?? 0) + 1);
      const list = lowBars.get(bin) ?? [];
      if (!list.includes(s.bar.name)) list.push(s.bar.name);
      lowBars.set(bin, list);
      total++;
    }
  }
  const bins = Array.from({ length: 21 }, (_, i) => ({ value: i / 2, count: counts.get(i / 2) ?? 0 }));
  const used = bins.filter((b) => b.count > 0);
  const favourite = used.length
    ? used.reduce((best, b) => (b.count > best.count || (b.count === best.count && b.value > best.value) ? b : best))
    : null;
  const lowestBin = used[0];
  return {
    bins,
    total,
    favourite,
    tens: counts.get(10) ?? 0,
    lowest: lowestBin ? { value: lowestBin.value, bars: lowBars.get(lowestBin.value) ?? [] } : null,
    distinctUsed: used.length,
  };
}

function buildTimeline(visited: ScopedBar[], scope: Scope): Timeline {
  const dated = visited.filter((s) => s.date);
  let buckets: Timeline["buckets"];
  if (scope.kind === "year") {
    buckets = Array.from({ length: 12 }, (_, m) => ({
      label: ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"][m],
      precise: 0,
      approx: 0,
    }));
    for (const s of dated) {
      const m = new Date(s.date!.ms).getMonth();
      if (s.date!.precise) buckets[m].precise++;
      else buckets[m].approx++;
    }
  } else {
    const years = [...new Set(dated.map((s) => yearOf(s.date!.ms)))].sort();
    buckets = years.map((y) => ({ label: `'${String(y).slice(2)}`, precise: 0, approx: 0 }));
    for (const s of dated) {
      const i = years.indexOf(yearOf(s.date!.ms));
      if (s.date!.precise) buckets[i].precise++;
      else buckets[i].approx++;
    }
  }
  const precise = dated.filter((s) => s.date!.precise).sort((a, b) => a.date!.ms - b.date!.ms);
  const nights = new Map<string, ScopedBar[]>();
  for (const s of precise) {
    const k = nightKey(s.date!.ms);
    nights.set(k, [...(nights.get(k) ?? []), s]);
  }
  let busiest: [string, ScopedBar[]] | null = null;
  for (const entry of nights) {
    if (entry[1].length >= 2 && (!busiest || entry[1].length > busiest[1].length)) busiest = entry;
  }
  const chronological = [...dated].sort((a, b) => a.date!.ms - b.date!.ms);
  // The "first bar" is only meaningful when it's dated precisely — the
  // approximate (enrichment-time) dates of a backfilled batch can't say which
  // of them came first.
  const first = chronological[0];
  const firstPrecise =
    first && first.date!.precise
      ? first
      : null;
  const latest = precise[precise.length - 1];
  return {
    buckets,
    preciseCount: precise.length,
    approxCount: dated.length - precise.length,
    busiestNight: busiest
      ? { label: formatNight(busiest[0]), bars: busiest[1].map((s) => s.bar.name) }
      : null,
    firstBar: firstPrecise ? { name: firstPrecise.bar.name, precise: true } : null,
    latestBar: latest ? { name: latest.bar.name } : null,
  };
}

/** Score formatter used across the retrospective (matches the app's fmt). */
export const f2 = (n: number | null | undefined) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toFixed(2);
/** Category score formatter: "9", "8.5". */
export const f1 = (n: number | null | undefined) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : Number.isInteger(n) ? String(n) : n.toFixed(1);
