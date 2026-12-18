import { SURPRISE_VIBES } from "./constants";
import { ACTIVITIES, confidenceRank, shuffle, type ActivityMatch } from "./activities";
import type { PlaceResult } from "./types";

// Session-only cache: repeating the same vibe search (or the same manual
// lookup) within PLACES_CACHE_TTL_MS reuses the prior response instead of
// re-billing the Places API. Cleared on page reload — bars you've already
// saved never hit this path again anyway, since verification only happens
// once, at add-time, and the result is persisted to Firestore.
const placesCache = new Map<string, { time: number; results: PlaceResult[] }>();
const PLACES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface FetchPlacesOptions {
  neighborhood?: string;
  address?: string;
  ballerMode?: boolean;
  exploreMode?: boolean;
  limit?: number;
  noCache?: boolean;
  exactLookup?: boolean;
  centerLat?: number;
  centerLng?: number;
  radiusMeters?: number;
  /** Activities Mode: a catalog activity id ("karaoke"). */
  activity?: string;
  /** Activities Mode: free-text custom activity ("shuffleboard"). */
  activityText?: string;
}

export async function fetchPlaces(
  query: string,
  options: FetchPlacesOptions = {},
): Promise<PlaceResult[]> {
  const {
    neighborhood,
    address,
    ballerMode,
    exploreMode,
    limit,
    noCache,
    exactLookup,
    centerLat,
    centerLng,
    radiusMeters,
    activity,
    activityText,
  } = options;

  const cacheKey = JSON.stringify({
    query,
    neighborhood,
    address,
    ballerMode: !!ballerMode,
    exploreMode: !!exploreMode,
    limit: limit || 5,
    exactLookup: !!exactLookup,
    centerLat,
    centerLng,
    radiusMeters,
    activity,
    activityText,
  });
  if (!noCache) {
    const cached = placesCache.get(cacheKey);
    if (cached && Date.now() - cached.time < PLACES_CACHE_TTL_MS)
      return cached.results;
  }
  try {
    const response = await fetch("/api/places", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        neighborhood,
        address,
        ballerMode: !!ballerMode,
        exploreMode: !!exploreMode,
        limit: limit || 5,
        exactLookup: !!exactLookup,
        centerLat,
        centerLng,
        radiusMeters,
        activity,
        activityText,
      }),
    });
    const results = await response.json();
    const safe = Array.isArray(results) ? (results as PlaceResult[]) : [];
    // Never memoize an empty result: like the server-side cache, the session
    // cache must not become proof that a place doesn't exist. Only non-empty
    // results are worth reusing within the session.
    if (!noCache && safe.length > 0)
      placesCache.set(cacheKey, { time: Date.now(), results: safe });
    return safe;
  } catch (e) {
    return [];
  }
}

export async function fetchBarSuggestions(
  vibeQuery: string,
  _groupSize: number,
  excludeNames: string[],
  ballerMode: boolean,
  exploreMode: boolean,
): Promise<PlaceResult[]> {
  const results = await fetchPlaces(vibeQuery || "great bar", {
    ballerMode,
    exploreMode,
    limit: 8,
  });
  return results
    .filter((r) => !excludeNames.includes(r.name))
    .slice(0, 4);
}

export async function fetchRandomBar(
  _groupSize: number,
  excludeNames: string[],
  ballerMode: boolean,
  exploreMode: boolean,
): Promise<PlaceResult | null> {
  const vibe = SURPRISE_VIBES[Math.floor(Math.random() * SURPRISE_VIBES.length)];
  // noCache: true — Surprise Us should actually surprise you, not replay a cached batch.
  const results = await fetchPlaces(vibe, {
    ballerMode,
    exploreMode,
    limit: 10,
    noCache: true,
  });
  const fresh = results.filter((r) => !excludeNames.includes(r.name));
  if (fresh.length === 0) return null;
  return fresh[Math.floor(Math.random() * fresh.length)];
}

// ---------- Activities Mode ----------

/** How many cards an Activities search shows — same as Find Bars. */
export const ACTIVITY_RESULT_COUNT = 4;
/** Results requested per activity search. Google bills Text Search per
 *  request, so the max page costs the same as a small one. */
const ACTIVITY_FETCH_LIMIT = 20;

/** Random discovery's quality floor. A random roll is a recommendation the
 *  user didn't ask for, so it must be a good bar first: at least 4.0 stars,
 *  always. How many ratings that 4.0+ has to rest on adapts to how sure we
 *  are of the activity and how high the rating is — a niche venue Google
 *  itself categorizes as a karaoke bar, rated 4.8 on 15 ratings, is a real
 *  find, while a bar we only know about from one review needs a broader
 *  rating base. Minimum ratings:
 *
 *                      rating >= 4.5   4.0 – 4.4
 *     high evidence          5             10
 *     medium evidence       10             20
 *     low (single mention)  20             20
 *
 *  An activity with no venue over the bar is skipped and backfilled, rather
 *  than shown with a mediocre venue. Specific searches have no floor — the
 *  user asked for that activity, and the card shows the rating. */
export const RANDOM_MIN_RATING = 4.0;
const STRONG_RATING = 4.5;
const MIN_RATINGS: Record<"high" | "medium" | "low", [strong: number, ok: number]> = {
  high: [5, 10],
  medium: [10, 20],
  low: [20, 20],
};

/** Ratings a venue needs for random discovery, given evidence + rating. */
export function minRatingsFor(confidence: ActivityMatch["confidence"], rating: number): number {
  if (confidence === "none") return Infinity;
  const [strong, ok] = MIN_RATINGS[confidence];
  return rating >= STRONG_RATING ? strong : ok;
}

interface Candidate {
  place: PlaceResult;
  match: ActivityMatch;
}

/** Whether a candidate may appear in a random roll at all. */
export function isRandomEligible(place: PlaceResult, match: ActivityMatch): boolean {
  if (match.confidence === "none" || match.warning) return false;
  if (typeof place.rating !== "number" || place.rating < RANDOM_MIN_RATING) return false;
  if (
    typeof place.userRatingCount === "number" &&
    place.userRatingCount < minRatingsFor(match.confidence, place.rating)
  )
    return false;
  return true;
}

/** The rating used for weighting: pulled toward 4.0 by ten "phantom"
 *  ratings, so a 5.0 on 6 ratings (≈4.4) doesn't outweigh a 4.7 on 800
 *  (≈4.7) just because its sample is tiny. Unknown counts use the raw
 *  rating. */
export function weightingRating(place: PlaceResult): number {
  const r = place.rating as number;
  const n = place.userRatingCount;
  if (typeof n !== "number") return r;
  return (r * n + RANDOM_MIN_RATING * 10) / (n + 10);
}

/** Picks one candidate for an activity. Well-supported (high/medium) venues
 *  are always preferred; a single-mention venue is only used when there is
 *  nothing better, and its card says "Single mention". Within the tier the
 *  pick is random but weighted by (sample-adjusted) rating — 4.0 → 0.5,
 *  4.8 → 1.3 — so better bars come up more often without the top-rated one
 *  winning every time. */
function chooseCandidate(
  cands: Candidate[],
  used: Set<string>,
  rand: () => number,
): Candidate | null {
  const ok = cands.filter((c) => !used.has(c.place.name) && isRandomEligible(c.place, c.match));
  const strong = ok.filter((c) => c.match.confidence === "high" || c.match.confidence === "medium");
  const tier = strong.length > 0 ? strong : ok;
  if (tier.length === 0) return null;
  const weights = tier.map((c) => Math.max(0.1, weightingRating(c.place) - 3.5));
  let x = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < tier.length; i++) {
    x -= weights[i];
    if (x < 0) return tier[i];
  }
  return tier[tier.length - 1];
}

export interface RandomActivityOptions {
  fetcher?: typeof fetchPlaces;
  rand?: () => number;
  /** Activities shown in the previous roll — tried last, so consecutive
   *  rolls show different activities, not just different bars. */
  avoidActivityIds?: string[];
}

/** Random Activity: a spread of DIFFERENT activities, one good venue each.
 *
 *  1. Shuffle the catalog uniformly; last roll's activities go to the back.
 *  2. Search the first ACTIVITY_RESULT_COUNT activities in parallel.
 *  3. Each searched activity gets one venue (see chooseCandidate), scarcest
 *     activity first.
 *  4. Empty slots are filled first from evidence already in hand — a venue
 *     found for "trivia" whose listing/reviews also strongly show darts can
 *     fill the darts slot at no extra cost — and only then by one more
 *     parallel wave of at most 3 searches.
 *
 *  Searches go through the session cache (unlike Surprise Us): randomness
 *  comes from the selection, and seen/saved venues are excluded, so a
 *  re-roll is still fresh without re-billing Google or the rate limit. */
export async function fetchRandomActivities(
  excludeNames: string[],
  ballerMode: boolean,
  exploreMode: boolean,
  opts: RandomActivityOptions = {},
): Promise<PlaceResult[]> {
  const fetcher = opts.fetcher ?? fetchPlaces;
  const rand = opts.rand ?? Math.random;
  const avoid = new Set(opts.avoidActivityIds || []);
  const shuffled = shuffle(ACTIVITIES, rand);
  const order = [
    ...shuffled.filter((a) => !avoid.has(a.id)),
    ...shuffled.filter((a) => avoid.has(a.id)),
  ];

  const pool = new Map<string, Candidate[]>();
  const searched = new Set<string>();
  const used = new Set(excludeNames);
  const picked = new Set<string>();
  const picks: PlaceResult[] = [];

  const add = (id: string | null, place: PlaceResult, match: ActivityMatch | undefined) => {
    if (!id || !match) return;
    const list = pool.get(id) || [];
    if (!list.some((c) => c.place.name === place.name)) list.push({ place, match });
    pool.set(id, list);
  };

  const search = async (defs: typeof ACTIVITIES) => {
    const batches = await Promise.all(
      defs.map((a) =>
        fetcher("", { activity: a.id, ballerMode, exploreMode, limit: ACTIVITY_FETCH_LIMIT }),
      ),
    );
    defs.forEach((a, i) => {
      searched.add(a.id);
      for (const r of batches[i]) {
        add(a.id, r, r.activityMatch);
        for (const m of r.alsoOffers || []) add(m.activityId, r, m);
      }
    });
  };

  const eligibleCount = (id: string) =>
    (pool.get(id) || []).filter(
      (c) => !used.has(c.place.name) && isRandomEligible(c.place, c.match),
    ).length;

  // Scarcest slots choose first (ties keep shuffle order), so an activity
  // with one good venue isn't starved by a common activity that happened to
  // grab the same bar. Cards are shown in shuffle order afterwards.
  const fill = (ids: string[]) => {
    const byScarcity = ids
      .map((id, i) => ({ id, i, n: eligibleCount(id) }))
      .sort((a, b) => a.n - b.n || a.i - b.i)
      .map((x) => x.id);
    for (const id of byScarcity) {
      if (picks.length >= ACTIVITY_RESULT_COUNT) return;
      if (picked.has(id)) continue;
      const c = chooseCandidate(pool.get(id) || [], used, rand);
      if (!c) continue;
      // The card's headline is the slot's activity; everything else the
      // venue strongly offers (including the activity it was searched for)
      // moves to "Also here".
      const also = [c.place.activityMatch, ...(c.place.alsoOffers || [])].filter(
        (m): m is ActivityMatch =>
          !!m &&
          m.activityId !== id &&
          (m.confidence === "high" || m.confidence === "medium"),
      );
      picks.push({ ...c.place, activityMatch: c.match, alsoOffers: also.slice(0, 3) });
      used.add(c.place.name);
      picked.add(id);
    }
  };

  const ids = order.map((a) => a.id);
  await search(order.slice(0, ACTIVITY_RESULT_COUNT));
  fill(ids.filter((id) => searched.has(id)));
  fill(ids); // harvested from evidence already in hand
  if (picks.length < ACTIVITY_RESULT_COUNT) {
    const missing = ACTIVITY_RESULT_COUNT - picks.length;
    const next = order.filter((a) => !searched.has(a.id) && !picked.has(a.id));
    await search(next.slice(0, Math.min(3, missing + 1)));
    fill(ids);
  }
  const rank = new Map(ids.map((id, i) => [id, i]));
  return picks.sort(
    (a, b) =>
      (rank.get(a.activityMatch?.activityId || "") ?? 99) -
      (rank.get(b.activityMatch?.activityId || "") ?? 99),
  );
}

/** Specific or custom activity: ordered by confidence (high → medium → low
 *  → none; the server already ranks this way, re-asserted here), saved/seen
 *  venues removed. Unconfirmed venues only ever trail confirmed ones and
 *  keep their labels. */
export async function fetchActivityResults(
  pick: { activity?: string; activityText?: string },
  excludeNames: string[],
  ballerMode: boolean,
  exploreMode: boolean,
  fetcher: typeof fetchPlaces = fetchPlaces,
): Promise<PlaceResult[]> {
  const results = await fetcher("", {
    ...pick,
    ballerMode,
    exploreMode,
    limit: ACTIVITY_FETCH_LIMIT,
  });
  return results
    .filter((r) => r.activityMatch && !excludeNames.includes(r.name))
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) =>
        confidenceRank(b.r.activityMatch!.confidence) -
          confidenceRank(a.r.activityMatch!.confidence) || a.i - b.i,
    )
    .map((x) => x.r)
    .slice(0, ACTIVITY_RESULT_COUNT);
}
