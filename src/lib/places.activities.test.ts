import { describe, expect, it } from "vitest";
import {
  ACTIVITY_RESULT_COUNT,
  minRatingsFor,
  weightingRating,
  fetchActivityResults,
  fetchRandomActivities,
  isRandomEligible,
  type FetchPlacesOptions,
} from "./places";
import { ACTIVITIES, ACTIVITIES_BY_ID, type ActivityConfidence, type ActivityMatch } from "./activities";
import type { PlaceResult } from "./types";

/** A fake match at a given confidence (the matcher itself is tested in
 *  activities.test.ts — here we only care how selection uses the grade). */
function match(activityId: string, confidence: ActivityConfidence, warning: string | null = null): ActivityMatch {
  return {
    activityId,
    label: ACTIVITIES_BY_ID[activityId].label,
    format: "event",
    confidence,
    confirmed: confidence !== "none",
    evidence: [],
    schedule: null,
    scheduleSource: null,
    scheduleRecency: null,
    warning,
    staleNote: null,
    strength: { high: 30, medium: 20, low: 10, none: 0 }[confidence],
  };
}

function place(
  name: string,
  activityId: string,
  confidence: ActivityConfidence = "high",
  rating: number | null = 4.5,
  userRatingCount: number | null = 200,
  alsoOffers: ActivityMatch[] = [],
): PlaceResult {
  return {
    name,
    address: "",
    latitude: null,
    longitude: null,
    placeId: name,
    mapsLink: "",
    rating,
    userRatingCount,
    activityMatch: match(activityId, confidence),
    alsoOffers,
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

/** Deterministic PRNG so tests that roll many times stay stable. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const everyActivity = (mk: (id: string) => PlaceResult[]) =>
  Object.fromEntries(ACTIVITIES.map((a) => [a.id, mk(a.id)]));

describe("isRandomEligible — the adaptive quality floor", () => {
  const elig = (c: ActivityConfidence, rating: number | null, count: number | null, warning: string | null = null) =>
    isRandomEligible(place("a", "trivia", c, rating, count), match("trivia", c, warning));

  it("never goes below 4.0 stars, whatever the evidence or rating count", () => {
    expect(elig("high", 3.9, 5000)).toBe(false);
    expect(elig("high", null, null)).toBe(false); // unrated
  });

  it("requires current evidence and no 'may have ended' warning", () => {
    expect(elig("none", 4.9, 5000)).toBe(false);
    expect(elig("medium", 4.9, 5000, "may have ended")).toBe(false);
  });

  it("strong evidence + a high rating needs only a small rating base", () => {
    // The motivating case: Google categorizes it as the activity, 4.8 on 15.
    expect(elig("high", 4.8, 15)).toBe(true);
    expect(elig("high", 4.6, 5)).toBe(true);
    expect(elig("high", 4.6, 4)).toBe(false);
    expect(elig("high", 4.2, 10)).toBe(true);
    expect(elig("high", 4.2, 9)).toBe(false);
  });

  it("medium evidence needs more; single mentions need the most", () => {
    expect(elig("medium", 4.8, 10)).toBe(true);
    expect(elig("medium", 4.8, 9)).toBe(false);
    expect(elig("medium", 4.1, 20)).toBe(true);
    expect(elig("medium", 4.1, 19)).toBe(false);
    expect(elig("low", 4.8, 19)).toBe(false);
    expect(elig("low", 4.8, 20)).toBe(true);
  });

  it("table matches the documented thresholds", () => {
    expect([minRatingsFor("high", 4.5), minRatingsFor("high", 4.4)]).toEqual([5, 10]);
    expect([minRatingsFor("medium", 4.5), minRatingsFor("medium", 4.4)]).toEqual([10, 20]);
    expect([minRatingsFor("low", 4.9), minRatingsFor("low", 4.0)]).toEqual([20, 20]);
    expect(minRatingsFor("none", 5)).toBe(Infinity);
  });

  it("weights by a sample-adjusted rating, so tiny samples don't dominate", () => {
    const tiny = weightingRating(place("t", "trivia", "high", 5.0, 6));
    const big = weightingRating(place("b", "trivia", "high", 4.7, 800));
    expect(tiny).toBeCloseTo(4.375, 3);
    expect(big).toBeGreaterThan(tiny);
    expect(weightingRating(place("u", "trivia", "high", 4.6, null))).toBe(4.6);
  });
});

describe("fetchRandomActivities", () => {
  it("returns one good venue per DIFFERENT activity", async () => {
    const { fn, calls } = fakeFetcher(
      everyActivity((id) => [place(`${id}-meh`, id, "high", 3.6), place(`${id}-spot`, id)]),
    );
    const picks = await fetchRandomActivities([], false, false, { fetcher: fn });
    expect(picks).toHaveLength(ACTIVITY_RESULT_COUNT);
    expect(new Set(picks.map((p) => p.activityMatch!.activityId)).size).toBe(ACTIVITY_RESULT_COUNT);
    expect(picks.every((p) => p.name.endsWith("-spot"))).toBe(true); // never the 3.6
    expect(calls).toHaveLength(ACTIVITY_RESULT_COUNT); // one wave was enough
    expect(calls.every((c) => c.limit === 20 && !c.noCache)).toBe(true);
  });

  it("gives every activity a roughly equal chance on a first roll", async () => {
    const counts: Record<string, number> = {};
    const rand = seeded(42);
    const data = everyActivity((id) => [place(`${id}-spot`, id)]);
    const ROLLS = 1100;
    for (let i = 0; i < ROLLS; i++) {
      const picks = await fetchRandomActivities([], false, false, { fetcher: fakeFetcher(data).fn, rand });
      for (const p of picks) counts[p.activityMatch!.activityId!] = (counts[p.activityMatch!.activityId!] || 0) + 1;
    }
    const expected = (ROLLS * ACTIVITY_RESULT_COUNT) / ACTIVITIES.length; // 400
    for (const a of ACTIVITIES) {
      expect(counts[a.id]).toBeGreaterThan(expected * 0.8);
      expect(counts[a.id]).toBeLessThan(expected * 1.2);
    }
  });

  it("re-rolling with the last roll's activities avoided shows NEW activities", async () => {
    const data = everyActivity((id) => [place(`${id}-1`, id), place(`${id}-2`, id)]);
    const rand = seeded(7);
    const first = await fetchRandomActivities([], false, false, { fetcher: fakeFetcher(data).fn, rand });
    const firstIds = first.map((p) => p.activityMatch!.activityId!);
    const second = await fetchRandomActivities(first.map((p) => p.name), false, false, {
      fetcher: fakeFetcher(data).fn,
      rand,
      avoidActivityIds: firstIds,
    });
    const secondIds = second.map((p) => p.activityMatch!.activityId!);
    expect(secondIds.filter((id) => firstIds.includes(id))).toEqual([]);
    expect(second.some((p) => first.some((f) => f.name === p.name))).toBe(false);
  });

  it("prefers well-supported venues; a single mention only when nothing better", async () => {
    const { fn } = fakeFetcher(
      everyActivity((id) => [place(`${id}-single`, id, "low", 4.9), place(`${id}-likely`, id, "medium", 4.1)]),
    );
    const picks = await fetchRandomActivities([], false, false, { fetcher: fn });
    expect(picks.every((p) => p.name.endsWith("-likely"))).toBe(true);
    const onlyLow = fakeFetcher(everyActivity((id) => [place(`${id}-single`, id, "low")]));
    const lowPicks = await fetchRandomActivities([], false, false, { fetcher: onlyLow.fn });
    expect(lowPicks).toHaveLength(ACTIVITY_RESULT_COUNT);
    expect(lowPicks[0].activityMatch!.confidence).toBe("low"); // card will say "Single mention"
  });

  it("weights toward higher ratings without always picking the top one", async () => {
    const data = everyActivity((id) => [place(`${id}-top`, id, "high", 4.8), place(`${id}-ok`, id, "high", 4.0)]);
    const rand = seeded(3);
    let top = 0;
    let ok = 0;
    for (let i = 0; i < 300; i++) {
      for (const p of await fetchRandomActivities([], false, false, { fetcher: fakeFetcher(data).fn, rand })) {
        if (p.name.endsWith("-top")) top++;
        else ok++;
      }
    }
    expect(top).toBeGreaterThan(ok); // 1.3 : 0.5 weights
    expect(ok).toBeGreaterThan(0);
  });

  it("fills an empty slot from evidence already in hand — no second wave", async () => {
    // Wave 1 is exactly trivia/karaoke/bingo/darts (everything else avoided).
    // The darts search comes back empty, but a trivia bar has strong darts
    // evidence, so the darts slot is filled without another Places call.
    const data: Record<string, PlaceResult[]> = {
      trivia: [place("Quiz Pub", "trivia", "high", 4.5, 200, [match("darts", "high")]), place("Quiz Two", "trivia")],
      karaoke: [place("Sing", "karaoke")],
      bingo: [place("B", "bingo")],
    };
    const wave1 = ["trivia", "karaoke", "bingo", "darts"];
    const { fn, calls } = fakeFetcher(data);
    const picks = await fetchRandomActivities([], false, false, {
      fetcher: fn,
      rand: seeded(1),
      avoidActivityIds: ACTIVITIES.map((a) => a.id).filter((id) => !wave1.includes(id)),
    });
    expect(calls).toHaveLength(4);
    const byActivity = Object.fromEntries(picks.map((p) => [p.activityMatch!.activityId, p.name]));
    expect(Object.keys(byActivity).sort()).toEqual(["bingo", "darts", "karaoke", "trivia"]);
    expect(byActivity.darts).toBe("Quiz Pub");
    expect(byActivity.trivia).toBe("Quiz Two");
  });

  it("handles activities with no good venues: bounded backfill, may return fewer", async () => {
    const { fn, calls } = fakeFetcher({ bingo: [place("Bingo Bar", "bingo")], darts: [place("Dart Pub", "darts", "high", 3.5)] });
    const picks = await fetchRandomActivities([], false, false, { fetcher: fn });
    expect(calls.length).toBeLessThanOrEqual(ACTIVITY_RESULT_COUNT + 3);
    expect(picks.every((p) => p.name !== "Dart Pub")).toBe(true); // 3.5 stars never padded in
  });

  it("excludes saved/seen names and never repeats a venue across slots", async () => {
    const data = everyActivity((id) => [place("Same Place", id)]);
    expect(await fetchRandomActivities([], false, false, { fetcher: fakeFetcher(data).fn })).toHaveLength(1);
    expect(await fetchRandomActivities(["Same Place"], false, false, { fetcher: fakeFetcher(data).fn })).toHaveLength(0);
  });

  it("moves the searched activity into 'Also here' when a venue fills another slot", async () => {
    const data: Record<string, PlaceResult[]> = {
      trivia: [place("Quiz Pub", "trivia", "high", 4.5, 200, [match("darts", "high")])],
    };
    const picks = await fetchRandomActivities([], false, false, {
      fetcher: fakeFetcher(data).fn,
      rand: () => 0.5,
      avoidActivityIds: ACTIVITIES.map((a) => a.id).filter((id) => id !== "darts"),
    });
    // darts is first in order → Quiz Pub takes the darts slot; trivia moves aside.
    const qp = picks.find((p) => p.name === "Quiz Pub")!;
    expect(qp.activityMatch!.activityId).toBe("darts");
    expect(qp.alsoOffers!.map((m) => m.activityId)).toEqual(["trivia"]);
  });

  it("passes Baller/Explore through", async () => {
    const { fn, calls } = fakeFetcher({});
    await fetchRandomActivities([], true, true, { fetcher: fn });
    expect(calls.every((c) => c.ballerMode && c.exploreMode)).toBe(true);
  });
});

describe("fetchActivityResults", () => {
  it("orders by confidence, keeps unconfirmed last, respects exclusions", async () => {
    const { fn, calls } = fakeFetcher({
      karaoke: [
        place("Maybe Bar", "karaoke", "none"),
        place("Once", "karaoke", "low"),
        place("Sing Sing", "karaoke", "high"),
        place("Saved Already", "karaoke", "high"),
        place("Boho", "karaoke", "medium"),
      ],
    });
    const res = await fetchActivityResults({ activity: "karaoke" }, ["Saved Already"], false, false, fn);
    expect(res.map((r) => r.name)).toEqual(["Sing Sing", "Boho", "Once", "Maybe Bar"]);
    expect(calls[0]).toMatchObject({ activity: "karaoke", limit: 20 });
  });

  it("sends custom text as activityText", async () => {
    const { fn, calls } = fakeFetcher({});
    expect(await fetchActivityResults({ activityText: "shuffleboard" }, [], false, false, fn)).toEqual([]);
    expect(calls[0].activityText).toBe("shuffleboard");
  });
});
