import { SURPRISE_VIBES } from "./constants";
import { ACTIVITIES, shuffle } from "./activities";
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

/** Picks one at random, softly preferring well-rated spots (>= 4.0) when
 *  there are any — "interesting", not "highest rated". */
function pickRandom(
  pool: PlaceResult[],
  rand: () => number = Math.random,
): PlaceResult | null {
  if (pool.length === 0) return null;
  const good = pool.filter((p) => typeof p.rating !== "number" || p.rating >= 4);
  const from = good.length > 0 ? good : pool;
  return from[Math.floor(rand() * from.length)];
}

/** Random Activity: a spread of DIFFERENT activities, one venue each.
 *
 *  The catalog is shuffled uniformly (Bingo is as likely as Trivia), the
 *  first ACTIVITY_RESULT_COUNT activities are searched in parallel, and each
 *  contributes one random venue with CONFIRMED evidence for that activity.
 *  Activities that come back empty are backfilled from the rest of the
 *  shuffle in one more parallel wave, so a roll costs at most
 *  ACTIVITY_RESULT_COUNT + 3 Places calls. Unconfirmed venues are never used
 *  here — a surprise should never be a guess. */
export async function fetchRandomActivities(
  excludeNames: string[],
  ballerMode: boolean,
  exploreMode: boolean,
  fetcher: typeof fetchPlaces = fetchPlaces,
  rand: () => number = Math.random,
): Promise<PlaceResult[]> {
  const order = shuffle(ACTIVITIES, rand);
  const picks: PlaceResult[] = [];
  const used = new Set(excludeNames);

  const runWave = async (defs: typeof ACTIVITIES) => {
    const batches = await Promise.all(
      defs.map((a) =>
        fetcher("", {
          activity: a.id,
          ballerMode,
          exploreMode,
          limit: 10,
          noCache: true,
        }),
      ),
    );
    batches.forEach((results) => {
      if (picks.length >= ACTIVITY_RESULT_COUNT) return;
      const pool = results.filter(
        (r) => r.activityMatch?.confirmed && !used.has(r.name),
      );
      const pick = pickRandom(pool, rand);
      if (pick) {
        picks.push(pick);
        used.add(pick.name);
      }
    });
  };

  await runWave(order.slice(0, ACTIVITY_RESULT_COUNT));
  if (picks.length < ACTIVITY_RESULT_COUNT) {
    const missing = ACTIVITY_RESULT_COUNT - picks.length;
    await runWave(
      order.slice(ACTIVITY_RESULT_COUNT, ACTIVITY_RESULT_COUNT + Math.min(3, missing + 1)),
    );
  }
  return picks;
}

/** Specific or custom activity: confirmed venues first (strongest evidence,
 *  as ranked by the server), then — only to fill the row — unconfirmed ones,
 *  which keep `activityMatch.confirmed === false` so the card labels them. */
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
    limit: 10,
  });
  const fresh = results.filter((r) => r.activityMatch && !excludeNames.includes(r.name));
  const confirmed = fresh.filter((r) => r.activityMatch?.confirmed);
  const unconfirmed = fresh.filter((r) => !r.activityMatch?.confirmed);
  return [...confirmed, ...unconfirmed].slice(0, ACTIVITY_RESULT_COUNT);
}
