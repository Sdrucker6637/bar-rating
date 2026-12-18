import { describe, expect, it } from "vitest";
import {
  ACTIVITY_RESULT_COUNT,
  fetchActivityResults,
  fetchRandomActivities,
  type FetchPlacesOptions,
} from "./places";
import { ACTIVITIES, ACTIVITIES_BY_ID, matchActivity } from "./activities";
import type { PlaceResult } from "./types";

function place(name: string, activityId: string, confirmed: boolean, rating = 4.5): PlaceResult {
  const def = ACTIVITIES_BY_ID[activityId];
  return {
    name,
    address: "",
    latitude: null,
    longitude: null,
    placeId: name,
    mapsLink: "",
    rating,
    activityMatch: confirmed
      ? matchActivity({ name, types: def.venueTypes, reviews: [{ text: def.terms[0] }] }, def)
      : matchActivity({ name: "x" }, def),
  };
}

/** A fake fetcher: `byActivity` maps activity id -> results. Records calls. */
function fakeFetcher(byActivity: Record<string, PlaceResult[]>) {
  const calls: FetchPlacesOptions[] = [];
  const fn = async (_q: string, opts: FetchPlacesOptions = {}) => {
    calls.push(opts);
    return byActivity[opts.activity || ""] || [];
  };
  return { fn, calls };
}

describe("fetchRandomActivities", () => {
  it("returns one venue per DIFFERENT activity, only confirmed ones", async () => {
    const data: Record<string, PlaceResult[]> = {};
    for (const a of ACTIVITIES)
      data[a.id] = [place(`${a.id}-unconfirmed`, a.id, false), place(`${a.id}-spot`, a.id, true)];
    const { fn, calls } = fakeFetcher(data);
    const picks = await fetchRandomActivities([], false, false, fn);
    expect(picks).toHaveLength(ACTIVITY_RESULT_COUNT);
    const ids = picks.map((p) => p.activityMatch!.activityId);
    expect(new Set(ids).size).toBe(ACTIVITY_RESULT_COUNT);
    expect(picks.every((p) => p.activityMatch!.confirmed)).toBe(true);
    // One parallel wave was enough.
    expect(calls).toHaveLength(ACTIVITY_RESULT_COUNT);
    expect(calls.every((c) => c.noCache)).toBe(true);
  });

  it("varies the activity mix between rolls", async () => {
    const data: Record<string, PlaceResult[]> = {};
    for (const a of ACTIVITIES) data[a.id] = [place(`${a.id}-spot`, a.id, true)];
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const picks = await fetchRandomActivities([], false, false, fakeFetcher(data).fn);
      picks.forEach((p) => seen.add(p.activityMatch!.activityId!));
    }
    // Not just the most common ones — the whole catalog shows up over a few rolls.
    expect(seen.size).toBeGreaterThanOrEqual(9);
  });

  it("backfills empty activities from a second, bounded wave", async () => {
    // Only two activities have anything.
    const data = {
      bingo: [place("Bingo Hall Bar", "bingo", true)],
      darts: [place("Dart Pub", "darts", true)],
    };
    const { fn, calls } = fakeFetcher(data);
    const picks = await fetchRandomActivities([], false, false, fn);
    expect(calls.length).toBeLessThanOrEqual(ACTIVITY_RESULT_COUNT + 3);
    expect(picks.length).toBeLessThanOrEqual(2);
  });

  it("excludes already-saved/seen names and never repeats a venue", async () => {
    const shared = place("Same Place", "darts", true);
    const data: Record<string, PlaceResult[]> = {};
    for (const a of ACTIVITIES) data[a.id] = [{ ...shared, activityMatch: place("Same Place", a.id, true).activityMatch }];
    const picks = await fetchRandomActivities([], false, false, fakeFetcher(data).fn);
    expect(picks).toHaveLength(1);
    const none = await fetchRandomActivities(["Same Place"], false, false, fakeFetcher(data).fn);
    expect(none).toHaveLength(0);
  });

  it("passes Baller/Explore through", async () => {
    const { fn, calls } = fakeFetcher({});
    await fetchRandomActivities([], true, true, fn);
    expect(calls.every((c) => c.ballerMode && c.exploreMode)).toBe(true);
  });
});

describe("fetchActivityResults", () => {
  it("puts confirmed first, fills with labeled unconfirmed, respects exclusions", async () => {
    const { fn, calls } = fakeFetcher({
      karaoke: [
        place("Maybe Bar", "karaoke", false),
        place("Sing Sing", "karaoke", true),
        place("Saved Already", "karaoke", true),
        place("Boho", "karaoke", true),
      ],
    });
    const res = await fetchActivityResults({ activity: "karaoke" }, ["Saved Already"], false, false, fn);
    expect(res.map((r) => r.name)).toEqual(["Sing Sing", "Boho", "Maybe Bar"]);
    expect(res[2].activityMatch!.confirmed).toBe(false);
    expect(calls[0].activity).toBe("karaoke");
  });

  it("sends custom text as activityText", async () => {
    const { fn, calls } = fakeFetcher({});
    const res = await fetchActivityResults({ activityText: "shuffleboard" }, [], false, false, fn);
    expect(res).toEqual([]);
    expect(calls[0].activityText).toBe("shuffleboard");
  });
});
