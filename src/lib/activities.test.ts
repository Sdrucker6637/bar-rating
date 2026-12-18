import { describe, expect, it } from "vitest";
import {
  ACTIVITIES,
  ACTIVITIES_BY_ID,
  confidenceLabel,
  extractSchedule,
  isEligibleActivityVenue,
  matchActivity,
  otherActivities,
  resolveActivity,
  reviewWindowMonths,
  shuffle,
  type ReviewSignal,
} from "./activities";

const A = ACTIVITIES_BY_ID;
const NOW = Date.parse("2026-12-01T00:00:00Z");
const monthsAgo = (m: number) => new Date(NOW - m * 30.44 * 86400000).toISOString();
/** A dated review `months` old. */
const rev = (text: string, months = 2, author?: string): ReviewSignal => ({
  text,
  publishTime: monthsAgo(months),
  relativeTime: `${months} months ago`,
  ...(author ? { author } : {}),
});
const bar = (reviews: ReviewSignal[], extra = {}) => ({ types: ["bar"], reviews, ...extra });

describe("catalog", () => {
  it("has every predefined activity, Karaoke first as its own option", () => {
    expect(ACTIVITIES.map((a) => a.label)).toEqual([
      "Karaoke",
      "Trivia",
      "Paint & Sip",
      "Board Games",
      "Live Music",
      "Comedy",
      "Bingo",
      "Darts",
      "Pool",
      "Arcade Games",
      "Open Mic",
    ]);
  });

  it("classifies permanent amenities vs events", () => {
    for (const id of ["pool", "darts", "arcade", "board_games"])
      expect(A[id].kind).toBe("amenity");
    for (const id of ["trivia", "karaoke", "painting", "bingo", "open_mic", "comedy"])
      expect(A[id].kind).toBe("event");
  });
});

describe("matchActivity — sources and confidence", () => {
  it("is unconfirmed with no evidence (never invents an activity)", () => {
    const m = matchActivity({ name: "The Dead Rabbit", types: ["bar"] }, A.trivia, NOW);
    expect(m).toMatchObject({ confirmed: false, confidence: "none", schedule: null, strength: 0 });
    expect(m.evidence).toEqual([]);
  });

  it("Google's place category is authoritative: high on its own", () => {
    const type = matchActivity({ name: "Boho", types: ["karaoke", "bar"] }, A.karaoke, NOW);
    expect(type).toMatchObject({ confidence: "high", format: "venue" });
    expect(confidenceLabel(type)).toBe("Confirmed");
    expect(type.evidence[0]).toEqual({ source: "type", detail: "Google lists it as a karaoke venue" });
    const custom = matchActivity({ types: ["bowling_alley", "bar"] }, resolveActivity("bowling")!, NOW);
    expect(custom.confidence).toBe("high");
  });

  it("descriptive listing data (flag, name, summary) is medium on its own", () => {
    expect(matchActivity({ types: ["bar"], liveMusic: true }, A.live_music, NOW).confidence).toBe("medium");
    expect(matchActivity({ types: ["bar"], liveMusic: false }, A.live_music, NOW).confirmed).toBe(false);
    const name = matchActivity({ name: "Corner Billiards", types: ["bar"] }, A.pool, NOW);
    expect(name).toMatchObject({ confidence: "medium", format: "amenity" });
    const sum = matchActivity(
      { types: ["bar"], editorialSummary: "Cozy tavern with darts and a jukebox." },
      A.darts,
      NOW,
    );
    expect(sum.confidence).toBe("medium");
    expect(confidenceLabel(sum)).toBe("Likely");
  });

  it("two independent descriptive sources corroborate to high", () => {
    // name + summary
    expect(
      matchActivity({ name: "Barcade", types: ["bar"], editorialSummary: "Retro arcade games and craft beer." }, A.arcade, NOW)
        .confidence,
    ).toBe("high");
    // live-music flag + a recent review
    expect(
      matchActivity({ types: ["bar"], liveMusic: true, reviews: [rev("Great live band tonight.")] }, A.live_music, NOW)
        .confidence,
    ).toBe("high");
    // summary + an UNDATED review is not corroboration (can't say it's current)
    expect(
      matchActivity({ types: ["bar"], editorialSummary: "Pub with darts.", reviews: [{ text: "Darts!" }] }, A.darts, NOW)
        .confidence,
    ).toBe("medium");
    // several recent reviews still count as ONE source alongside a summary…
    expect(
      matchActivity(
        { types: ["bar"], editorialSummary: "Pub with darts.", reviews: [rev("Darts here."), rev("Played darts.")] },
        A.darts,
        NOW,
      ).confidence,
    ).toBe("high");
    // …and on their own top out at medium.
    expect(matchActivity(bar([rev("Darts here."), rev("Played darts."), rev("Darts!")]), A.darts, NOW).confidence).toBe(
      "medium",
    );
  });

  it("evidence is shown category first, then listing data, then reviews", () => {
    const m = matchActivity(
      { name: "Karaoke Spot", types: ["bar"], reviews: [rev("Karaoke rocks.")], editorialSummary: "" },
      A.karaoke,
      NOW,
    );
    expect(m.evidence.map((e) => e.source)).toEqual(["name", "review"]);
  });

  it("one recent review is only a single mention (low), two make it likely (medium)", () => {
    const one = matchActivity(bar([rev("Trivia was a blast.", 2, "Sam")]), A.trivia, NOW);
    expect(one).toMatchObject({ confirmed: true, confidence: "low" });
    expect(confidenceLabel(one)).toBe("Single mention");
    expect(one.evidence[0]).toEqual({
      source: "review",
      detail: "Trivia was a blast.",
      attribution: "Sam",
      recency: "2 months ago",
    });
    const two = matchActivity(
      bar([rev("Trivia was a blast."), rev("Great trivia host!", 5)]),
      A.trivia,
      NOW,
    );
    expect(two.confidence).toBe("medium");
    expect(confidenceLabel(two)).toBe("Likely");
  });

  it("the crew's notes are medium confidence; AI text isn't a signal at all", () => {
    const m = matchActivity({ name: "Our Spot", notes: "Pub quiz on Wednesdays." }, A.trivia, NOW);
    expect(m).toMatchObject({ confidence: "medium", format: "recurring", schedule: "Wednesdays" });
    expect(m.evidence[0].source).toBe("notes");
    // VenueSignals has no description/tags field — Gemini text can't get in.
  });

  it("orders evidence strongest first and caps it at two", () => {
    const m = matchActivity(
      {
        name: "Karaoke City",
        types: ["karaoke"],
        editorialSummary: "Private karaoke rooms.",
        reviews: [rev("Karaoke all night.")],
      },
      A.karaoke,
      NOW,
    );
    expect(m.evidence.map((e) => e.source)).toEqual(["type", "name"]);
  });
});

describe("matchActivity — recency", () => {
  it("stale reviews don't count, and the card says when it was last mentioned", () => {
    const m = matchActivity(bar([rev("Trivia every Tuesday at 8pm!", 30)]), A.trivia, NOW);
    expect(m).toMatchObject({ confirmed: false, confidence: "none", schedule: null });
    expect(m.staleNote).toMatch(/^Last mentioned in a Google review from \w{3} 2024/);
  });

  it("the review window depends on the activity type", () => {
    expect(reviewWindowMonths(A.trivia)).toBe(12);
    expect(reviewWindowMonths(A.karaoke)).toBe(12);
    expect(reviewWindowMonths(A.board_games)).toBe(24);
    for (const id of ["pool", "darts", "arcade"]) expect(reviewWindowMonths(A[id])).toBe(36);
    expect(reviewWindowMonths(resolveActivity("shuffleboard")!)).toBe(12); // unknown → conservative
  });

  it("recurring events expire at 12 months", () => {
    expect(matchActivity(bar([rev("Trivia every Tuesday.", 11)]), A.trivia, NOW).schedule).toBe("Tuesdays");
    const old = matchActivity(bar([rev("Trivia every Tuesday.", 13)]), A.trivia, NOW);
    expect(old).toMatchObject({ confirmed: false, schedule: null });
  });

  it("board games last 24 months; fixtures (pool, darts, arcade) last 36", () => {
    expect(matchActivity(bar([rev("Stack of board games.", 20)]), A.board_games, NOW).confirmed).toBe(true);
    expect(matchActivity(bar([rev("Stack of board games.", 26)]), A.board_games, NOW).confirmed).toBe(false);
    expect(matchActivity(bar([rev("Two pool tables.", 30)]), A.pool, NOW).confirmed).toBe(true);
    expect(matchActivity(bar([rev("Dart board in back.", 34)]), A.darts, NOW).confirmed).toBe(true);
    expect(matchActivity(bar([rev("Old pinball machines.", 40)]), A.arcade, NOW).confirmed).toBe(false);
  });

  it("a 'removed' review inside a fixture's longer window still warns", () => {
    const m = matchActivity(
      bar([rev("Two pool tables."), rev("Sad they removed the pool table.", 30)]),
      A.pool,
      NOW,
    );
    expect(m.warning).toBeTruthy();
    expect(m.confidence).toBe("none"); // low → none
  });

  it("undated reviews count as a single mention but never set a schedule", () => {
    const m = matchActivity(bar([{ text: "Trivia every Tuesday." }]), A.trivia, NOW);
    expect(m).toMatchObject({ confidence: "low", schedule: null, format: "event" });
    expect(m.evidence[0].recency).toBe("date unknown");
  });
});

describe("matchActivity — negative and outdated mentions", () => {
  const ended = [
    "Karaoke is gone now, sadly.",
    "No more karaoke here.",
    "They used to have karaoke but stopped.",
    "Karaoke was discontinued last year.",
    "Sadly they don't have karaoke anymore.",
    "They have stopped doing karaoke.",
  ];
  for (const text of ended) {
    it(`does not confirm from: ${text}`, () => {
      expect(matchActivity(bar([rev(text)]), A.karaoke, NOW).confirmed).toBe(false);
    });
  }

  it("a recent contradiction downgrades other evidence and warns", () => {
    const m = matchActivity(
      bar([rev("Trivia was fun."), rev("Great trivia!"), rev("They no longer do trivia.", 1)]),
      A.trivia,
      NOW,
    );
    expect(m.confidence).toBe("low"); // medium → low
    expect(m.warning).toBe("A recent Google review suggests it may have ended");
    const listed = matchActivity(
      { name: "Sing Bar", types: ["karaoke"], reviews: [rev("No more karaoke, it's a sports bar now.")] },
      A.karaoke,
      NOW,
    );
    expect(listed.confidence).toBe("medium"); // high → medium, still shown, with warning
    expect(listed.warning).toBeTruthy();
  });

  it("an OLD contradiction doesn't override current evidence", () => {
    const m = matchActivity(
      bar([rev("Trivia was fun."), rev("Great trivia!"), rev("No more trivia.", 40)]),
      A.trivia,
      NOW,
    );
    expect(m).toMatchObject({ confidence: "medium", warning: null });
  });

  it("ordinary visit wording isn't mistaken for an ending", () => {
    for (const text of ["We stopped in for trivia.", "We've gone to trivia twice."])
      expect(matchActivity(bar([rev(text)]), A.trivia, NOW).confirmed).toBe(true);
  });

  it("does not treat a rooftop swimming pool as pool tables", () => {
    expect(matchActivity(bar([rev("Gorgeous rooftop pool.")]), A.pool, NOW).confirmed).toBe(false);
  });

  it("matches plurals and & / hyphen spellings", () => {
    expect(matchActivity(bar([rev("Stacks of board games!")]), A.board_games, NOW).confirmed).toBe(true);
    expect(matchActivity(bar([rev("Paint & Sip was fun.")]), A.painting, NOW).confirmed).toBe(true);
    expect(matchActivity(bar([rev("Fun open-mic crowd.")]), A.open_mic, NOW).confirmed).toBe(true);
  });
});

describe("matchActivity — event formats and schedules", () => {
  it("a stated recurrence is a recurring event with a schedule and its source date", () => {
    const m = matchActivity(bar([rev("Trivia every Tuesday at 8pm is a blast!", 3)]), A.trivia, NOW);
    expect(m).toMatchObject({
      format: "recurring",
      schedule: "Tuesdays · 8pm",
      scheduleSource: "review",
      scheduleRecency: "3 months ago",
    });
  });

  it("a single visit on a weekday is NOT a schedule", () => {
    const m = matchActivity(bar([rev("We went on a Tuesday for karaoke around 9pm.")]), A.karaoke, NOW);
    expect(m).toMatchObject({ confirmed: true, format: "event", schedule: null });
  });

  it("a one-off private event is a one-off, low confidence, no schedule", () => {
    const m = matchActivity(
      bar([rev("Booked a private paint and sip party for my birthday on Saturdays.")]),
      A.painting,
      NOW,
    );
    expect(m).toMatchObject({ format: "one_time", confidence: "low", schedule: null });
  });

  it("a regular mention beats a one-off mention", () => {
    const m = matchActivity(
      bar([rev("Hosted our private bingo party here."), rev("Drag bingo on Sundays!")]),
      A.bingo,
      NOW,
    );
    expect(m).toMatchObject({ format: "recurring", schedule: "Sundays" });
    const onlyOneOff = matchActivity(bar([rev("Hosted our private bingo party here.")]), A.bingo, NOW);
    expect(onlyOneOff.format).toBe("one_time");
  });

  it("never shows a schedule for a permanent amenity", () => {
    const m = matchActivity(bar([rev("Darts league every Friday.")]), A.darts, NOW);
    expect(m).toMatchObject({ format: "amenity", schedule: null });
  });
});

describe("extractSchedule", () => {
  it("returns null without a stated recurrence", () => {
    expect(extractSchedule("Trivia is fun here")).toBeNull();
    expect(extractSchedule("came on Tuesday for trivia")).toBeNull();
    expect(extractSchedule("bingo at 7:30 pm")).toBeNull();
  });
  it("handles plural days, every/each, X nights, nightly/weekly, and times", () => {
    expect(extractSchedule("Karaoke on Mondays and Thursdays")).toBe("Mondays & Thursdays");
    expect(extractSchedule("karaoke every other friday 10pm")).toBe("Fridays · 10pm");
    expect(extractSchedule("trivia on wednesday nights")).toBe("Wednesdays");
    expect(extractSchedule("live music nightly")).toBe("Nightly");
    expect(extractSchedule("weekly bingo at 7:30 pm")).toBe("Weekly · 7:30pm");
  });
});

describe("resolveActivity (custom input)", () => {
  it("maps synonyms to the catalog", () => {
    expect(resolveActivity("pub quiz")?.id).toBe("trivia");
    expect(resolveActivity("Billiards")?.id).toBe("pool");
    expect(resolveActivity("karaoke")?.id).toBe("karaoke");
    expect(resolveActivity("paint & sip")?.id).toBe("painting");
    expect(resolveActivity("comedians")?.id).toBe("comedy");
  });
  it("builds a one-off activity for anything else, and rejects empty input", () => {
    const a = resolveActivity("  shuffleboard ")!;
    expect(a).toMatchObject({ id: "", label: "Shuffleboard", query: "shuffleboard bar" });
    expect(resolveActivity("   ")).toBeNull();
  });
  it("custom matching: text mentions, type names, formats", () => {
    const m = matchActivity(bar([rev("Long shuffleboard table by the window.")]), resolveActivity("shuffleboard")!, NOW);
    expect(m).toMatchObject({ confirmed: true, format: "unspecified" });
    const bowling = matchActivity({ types: ["bowling_alley", "bar"] }, resolveActivity("bowling")!, NOW);
    expect(bowling).toMatchObject({ confidence: "high", format: "venue" });
    expect(bowling.evidence[0].detail).toBe("Google lists it as a bowling alley");
  });
});

describe("otherActivities / eligibility / shuffle", () => {
  it("lists only well-supported other activities, excluding the searched one", () => {
    const also = otherActivities(
      {
        name: "Barcade",
        types: ["bar"],
        editorialSummary: "Arcade bar with pool tables.",
        reviews: [rev("They have darts too.")], // single mention → left out
      },
      "arcade",
      NOW,
    );
    expect(also.map((m) => m.activityId)).toEqual(["pool"]);
  });
  it("accepts bars and dedicated activity venues, rejects untyped/other places", () => {
    expect(isEligibleActivityVenue(["karaoke"], A.karaoke)).toBe(true);
    expect(isEligibleActivityVenue(["bar"], A.trivia)).toBe(true);
    expect(isEligibleActivityVenue(["dentist"], A.trivia)).toBe(false);
    expect(isEligibleActivityVenue([], A.trivia)).toBe(false);
  });
  it("shuffle is a permutation and doesn't mutate", () => {
    const src = [1, 2, 3, 4, 5];
    expect(shuffle(src, () => 0.3).slice().sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5]);
  });
});
