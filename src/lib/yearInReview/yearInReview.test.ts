import { describe, expect, it } from "vitest";
import { buildRetrospective } from "./index";
import { availableEditions, computeYearReview, hoodKey, CATEGORIES } from "./stats";
import { resolveBarDate } from "./dates";
import type { Bar, RankingBattle } from "../types";

let seq = 1;
const JUN_2026 = new Date(2026, 5, 15, 21).getTime();
const JUN_2025 = new Date(2025, 5, 15, 21).getTime();

function bar(cats: [number, number, number, number, number | null] | null, o: Partial<Bar> = {}): Bar {
  const [vibe, value, service, drinks, food] = cats ?? [null, null, null, null, null];
  return {
    id: `x${seq++}`,
    name: `Bar ${seq}`,
    status: "visited",
    vibe, value, service, drinks, food,
    bathroomBonus: 0,
    notes: "",
    neighborhood: "",
    description: "",
    tags: [],
    happyHour: "",
    capacity: null,
    mapsLink: "",
    address: "",
    latitude: null,
    longitude: null,
    placeId: null,
    detailsFetched: true,
    disqualified: false,
    disqualifyReason: "",
    createdAt: JUN_2026,
    ...o,
  } as Bar;
}
const Y2026 = { kind: "year", year: 2026 } as const;

describe("resolveBarDate", () => {
  it("prefers createdAt, then the id timestamp, then lastUpdated (imprecise)", () => {
    expect(resolveBarDate(bar(null, { createdAt: JUN_2026 }))).toMatchObject({ ms: JUN_2026, precise: true, source: "createdAt" });
    expect(resolveBarDate(bar(null, { createdAt: undefined, id: `b${JUN_2025}_abc123` }))).toMatchObject({ ms: JUN_2025, precise: true, source: "id" });
    expect(resolveBarDate(bar(null, { createdAt: undefined, id: "b12", lastUpdated: "2026-08-12T17:51:21.191Z" }))).toMatchObject({ precise: false, source: "lastUpdated" });
    expect(resolveBarDate(bar(null, { createdAt: undefined, id: "b12" }))).toBeNull();
  });
  it("rejects implausible timestamps", () => {
    expect(resolveBarDate(bar(null, { createdAt: 12, id: "b3" }))).toBeNull();
  });
});

describe("editions", () => {
  it("lists years with enough bars, newest first, and adds all-time only when it differs", () => {
    const bars = [
      ...[1, 2, 3].map(() => bar([7, 7, 7, 7, 7])),
      ...[1, 2, 3].map(() => bar([6, 6, 6, 6, 6], { createdAt: JUN_2025 })),
    ];
    expect(availableEditions(bars).map((e) => e.label)).toEqual(["2026", "2025", "All time"]);
    expect(availableEditions(bars.slice(0, 3)).map((e) => e.label)).toEqual(["2026"]);
    expect(availableEditions([])).toEqual([]);
  });
});

describe("computeYearReview", () => {
  it("handles an empty dataset without throwing", () => {
    const r = buildRetrospective({ bars: [], scope: Y2026 });
    expect(r.review.totals.visited).toBe(0);
    expect(r.review.ranked).toEqual([]);
    expect(r.awards).toEqual([]);
    expect(r.personality).toBeNull();
    expect(r.review.photoFinish).toBeNull();
  });

  it("scopes by year and keeps DQ'd and incomplete bars out of the ranking", () => {
    const bars = [
      bar([8, 8, 8, 8, 8]),
      bar([9, 9, 9, 9, 9], { disqualified: true }),
      bar([7, 7, 7, 7, null]),
      bar([5, 5, 5, 5, 5], { createdAt: JUN_2025 }),
      bar([6, 6, 6, 6, 6], { status: "to-try" }),
    ];
    const r = computeYearReview({ bars, scope: Y2026 });
    expect(r.totals).toMatchObject({ visited: 3, ranked: 1, disqualified: 1, incomplete: 1, wishlistAdded: 1 });
    // With the food toggle off, the food-less bar gets a score.
    expect(computeYearReview({ bars, scope: Y2026, foodMode: "without" }).totals.ranked).toBe(2);
    expect(computeYearReview({ bars, scope: { kind: "all" } }).totals.visited).toBe(4);
  });

  it("orders ties with Bar Battles, like the leaderboard, and reports a battle-decided photo finish", () => {
    const a = bar([8, 8, 8, 8, 8], { name: "Alpha" });
    const b = bar([8, 8, 8, 8, 8], { name: "Bravo" });
    const c = bar([6, 6, 6, 6, 6], { name: "Charlie" });
    const battle: RankingBattle = { id: "bt", bar1Id: a.id, bar2Id: b.id, winnerId: b.id, type: "score_tiebreak", createdAt: JUN_2026 };
    const r = computeYearReview({ bars: [a, b, c], battles: [battle], scope: Y2026 });
    expect(r.ranked.map((x) => x.bar.name)).toEqual(["Bravo", "Alpha", "Charlie"]);
    expect(r.photoFinish).toMatchObject({ gap: 0, battleDecided: true });
    expect(r.totals).toMatchObject({ battles: 1, tiesDecided: 1 });
  });

  it("merges neighborhood spellings", () => {
    expect(hoodKey(" midtown ")).toBe(hoodKey("Midtown"));
    expect(hoodKey("Flatiron District")).toBe(hoodKey("Flatiron"));
    const r = computeYearReview({
      bars: [bar([7, 7, 7, 7, 7], { neighborhood: "midtown" }), bar([8, 8, 8, 8, 8], { neighborhood: "Midtown" })],
      scope: Y2026,
    });
    expect(r.hoods).toHaveLength(1);
    expect(r.hoods[0]).toMatchObject({ name: "Midtown", count: 2, avg: 7.5 });
  });

  it("category shares of the overall spread sum to 1", () => {
    const bars = [
      bar([9, 5, 8, 7, 6]), bar([6, 7, 4, 8, 5]), bar([8, 6, 9, 9, 7]),
      bar([5, 8, 3, 5, 6]), bar([7, 6, 6, 6, 8]), bar([10, 4, 7, 9, 3]),
    ];
    const r = computeYearReview({ bars, scope: Y2026 });
    const total = r.categories!.reduce((s, c) => s + c.share!, 0);
    expect(total).toBeCloseTo(1, 9);
    expect(r.categories!.map((c) => c.cat)).toEqual(CATEGORIES);
  });

  it("builds the score histogram from every category score handed out", () => {
    const r = computeYearReview({ bars: [bar([7, 7, 7, 10, 2]), bar([7, 8, 6, 6, null])], scope: Y2026 });
    expect(r.histogram.total).toBe(9);
    expect(r.histogram.favourite).toEqual({ value: 7, count: 4 });
    expect(r.histogram.tens).toBe(1);
    expect(r.histogram.lowest?.value).toBe(2);
  });

  it("finds the busiest night from precise dates only, counting after-midnight toward the night before", () => {
    const night = new Date(2026, 8, 3, 21).getTime();
    const late = new Date(2026, 8, 4, 1, 30).getTime();
    const r = computeYearReview({
      bars: [
        bar([7, 7, 7, 7, 7], { createdAt: night }),
        bar([7, 7, 7, 7, 7], { createdAt: late }),
        bar([7, 7, 7, 7, 7], { createdAt: undefined, id: "b1", lastUpdated: new Date(2026, 8, 3, 22).toISOString() }),
      ],
      scope: Y2026,
    });
    expect(r.timeline.busiestNight?.bars).toHaveLength(2);
    expect(r.timeline.preciseCount).toBe(2);
    expect(r.timeline.approxCount).toBe(1);
  });
});

describe("awards, personality, insights", () => {
  const field = () => [
    bar([9, 6, 9, 10, 8], { name: "Top", neighborhood: "Midtown" }),
    bar([7, 7, 7, 7, 7], { name: "Flat" }),
    bar([10, 6, 5, 7, 6], { name: "Pretty" }),
    bar([9, 7, 9, 9, 3], { name: "Peaky" }),
    bar([5, 7, 7, 7, 7], { name: "Sleeper", bathroomBonus: 3 }),
    bar([6, 9, 2, 5, 6], { name: "Fumble" }),
    bar([4, 4, 2, 4, 4], { name: "Last", neighborhood: "Midtown", notes: "never again" }),
    bar([10, 10, 10, 10, 10], { name: "DQ", disqualified: true, bathroomBonus: 10 }),
  ];

  it("never gives an award to a disqualified bar, and every award has a rule", () => {
    const { awards } = buildRetrospective({ bars: field(), scope: Y2026 });
    expect(awards.length).toBeGreaterThan(5);
    for (const a of awards) {
      expect(a.winner.bar.disqualified).toBe(false);
      expect(a.rule.length).toBeGreaterThan(10);
    }
    const by = Object.fromEntries(awards.map((a) => [a.key, a.winner.bar.name]));
    expect(by.bar_of_the_year).toBe("Top");
    expect(by.lanterne_rouge).toBe("Last");
    expect(by.most_consistent).toBe("Flat");
    expect(by.most_polarizing).toBe("Peaky");
    expect(by.porcelain_prize).toBe("Sleeper");
    expect(by.most_underrated).toBe("Sleeper");
    expect(by.all_looks).toBe("Pretty");
    expect(by.biggest_disappointment).toBe("Fumble");
  });

  it("derives the personality from the category that drives the spread", () => {
    const { personality } = buildRetrospective({ bars: field(), scope: Y2026 });
    expect(personality).not.toBeNull();
    const shares = buildRetrospective({ bars: field(), scope: Y2026 }).review.categories!;
    const top = [...shares].sort((a, b) => b.share! - a.share!)[0];
    expect(personality!.driver.cat).toBe(top.cat);
  });

  it("withholds personality and pattern insights when data is thin", () => {
    const r = buildRetrospective({ bars: field().slice(0, 3), scope: Y2026 });
    expect(r.personality).toBeNull();
    expect(r.insights.find((i) => i.key === "ignored_category")).toBeUndefined();
  });

  it("notices best and worst bars sharing a neighborhood", () => {
    const { insights } = buildRetrospective({ bars: field(), scope: Y2026 });
    expect(insights.some((i) => i.key === "same_hood_extremes")).toBe(true);
  });
});
