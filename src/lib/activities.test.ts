import { describe, expect, it } from "vitest";
import {
  ACTIVITIES,
  ACTIVITIES_BY_ID,
  extractSchedule,
  isEligibleActivityVenue,
  matchActivity,
  otherActivities,
  resolveActivity,
  shuffle,
} from "./activities";

const A = ACTIVITIES_BY_ID;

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

  it("classifies permanent amenities vs scheduled events", () => {
    for (const id of ["pool", "darts", "arcade", "board_games"])
      expect(A[id].kind).toBe("amenity");
    for (const id of ["trivia", "karaoke", "painting", "bingo", "open_mic", "comedy"])
      expect(A[id].kind).toBe("event");
  });
});

describe("matchActivity — evidence sources", () => {
  it("is unconfirmed with no evidence (never invents an activity)", () => {
    const m = matchActivity({ name: "The Dead Rabbit", types: ["bar"] }, A.trivia);
    expect(m.confirmed).toBe(false);
    expect(m.evidence).toEqual([]);
    expect(m.schedule).toBeNull();
    expect(m.strength).toBe(0);
  });

  it("confirms from a Google place type and calls it a dedicated venue", () => {
    const m = matchActivity({ name: "Boho", types: ["karaoke", "bar"] }, A.karaoke);
    expect(m.confirmed).toBe(true);
    expect(m.format).toBe("venue");
    expect(m.evidence[0]).toEqual({
      source: "type",
      detail: "Google lists it as a karaoke venue",
    });
  });

  it("confirms live music from Google's structured flag", () => {
    const m = matchActivity({ name: "X", types: ["bar"], liveMusic: true }, A.live_music);
    expect(m.confirmed).toBe(true);
    expect(m.evidence[0].source).toBe("structured");
    expect(matchActivity({ liveMusic: false, types: ["bar"] }, A.live_music).confirmed).toBe(false);
  });

  it("confirms from the venue name", () => {
    const m = matchActivity({ name: "Barcade", types: ["bar"] }, A.arcade);
    expect(m.confirmed).toBe(true);
    expect(m.format).toBe("amenity");
    expect(m.evidence[0].source).toBe("name");
  });

  it("quotes a review with attribution and pulls a stated schedule", () => {
    const m = matchActivity(
      {
        name: "Local Pub",
        types: ["pub"],
        reviews: [
          { text: "Great burgers. Trivia every Tuesday at 8pm is a blast!", author: "Sam P." },
        ],
      },
      A.trivia,
    );
    expect(m.confirmed).toBe(true);
    expect(m.format).toBe("event");
    expect(m.evidence[0]).toEqual({
      source: "review",
      detail: "Trivia every Tuesday at 8pm is a blast!",
      attribution: "Sam P.",
    });
    expect(m.schedule).toBe("Tuesdays · 8pm");
    expect(m.scheduleSource).toBe("review");
  });

  it("uses the crew's notes, but ignores AI description/tags (not a signal)", () => {
    const m = matchActivity({ name: "Our Spot", notes: "Pub quiz on Wednesdays." }, A.trivia);
    expect(m.confirmed).toBe(true);
    expect(m.evidence[0].source).toBe("notes");
    expect(m.schedule).toBe("Wednesdays");
    // VenueSignals has no description/tags field at all — the type system
    // keeps Gemini text out of the matcher.
  });

  it("uses Google's editorial summary", () => {
    const m = matchActivity(
      { types: ["bar"], editorialSummary: "Cozy tavern with darts and a jukebox." },
      A.darts,
    );
    expect(m.evidence[0].source).toBe("summary");
  });

  it("ignores negated mentions", () => {
    const m = matchActivity(
      { types: ["bar"], reviews: [{ text: "Sadly they don't have karaoke anymore." }] },
      A.karaoke,
    );
    expect(m.confirmed).toBe(false);
  });

  it("does not treat a rooftop swimming pool as pool tables", () => {
    const m = matchActivity(
      { types: ["bar"], reviews: [{ text: "Gorgeous rooftop pool and cocktails." }] },
      A.pool,
    );
    expect(m.confirmed).toBe(false);
    const hit = matchActivity(
      { types: ["bar"], reviews: [{ text: "Two pool tables in the back." }] },
      A.pool,
    );
    expect(hit.confirmed).toBe(true);
  });

  it("matches plurals and & / hyphen spellings", () => {
    expect(
      matchActivity({ types: ["bar"], reviews: [{ text: "Stacks of board games!" }] }, A.board_games)
        .confirmed,
    ).toBe(true);
    expect(
      matchActivity({ types: ["bar"], reviews: [{ text: "Monthly Paint & Sip nights." }] }, A.painting)
        .confirmed,
    ).toBe(true);
    expect(
      matchActivity({ types: ["bar"], reviews: [{ text: "Fun open-mic crowd." }] }, A.open_mic)
        .confirmed,
    ).toBe(true);
  });

  it("orders evidence strongest first and caps it at two", () => {
    const m = matchActivity(
      {
        name: "Karaoke City",
        types: ["karaoke"],
        editorialSummary: "Private karaoke rooms.",
        reviews: [{ text: "Karaoke all night." }],
      },
      A.karaoke,
    );
    expect(m.evidence.map((e) => e.source)).toEqual(["type", "name"]);
    expect(m.evidence).toHaveLength(2);
  });

  it("does not show a schedule for a permanent amenity", () => {
    const m = matchActivity(
      { types: ["bar"], reviews: [{ text: "Played darts on Friday night." }] },
      A.darts,
    );
    expect(m.format).toBe("amenity");
    expect(m.schedule).toBeNull();
  });
});

describe("extractSchedule", () => {
  it("returns null when no timing is stated", () => {
    expect(extractSchedule("Trivia is fun here")).toBeNull();
  });
  it("handles multiple days, nightly, and times", () => {
    expect(extractSchedule("Karaoke on Mondays and Thursdays")).toBe("Mondays & Thursdays");
    expect(extractSchedule("live music nightly")).toBe("Nightly");
    expect(extractSchedule("bingo at 7:30 pm")).toBe("7:30pm");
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
  it("builds a one-off activity for anything else", () => {
    const a = resolveActivity("  shuffleboard ")!;
    expect(a.id).toBe("");
    expect(a.label).toBe("Shuffleboard");
    expect(a.query).toBe("shuffleboard bar");
  });
  it("rejects empty input", () => {
    expect(resolveActivity("   ")).toBeNull();
  });
  it("custom matching: text mentions, type names, unspecified format", () => {
    const shuffle = resolveActivity("shuffleboard")!;
    const m = matchActivity(
      { types: ["bar"], reviews: [{ text: "Long shuffleboard table by the window." }] },
      shuffle,
    );
    expect(m.confirmed).toBe(true);
    expect(m.format).toBe("unspecified");
    const bowling = matchActivity({ types: ["bowling_alley", "bar"] }, resolveActivity("bowling")!);
    expect(bowling.confirmed).toBe(true);
    expect(bowling.format).toBe("venue");
    expect(bowling.evidence[0].detail).toBe("Google lists it as a bowling alley");
  });
});

describe("otherActivities / eligibility / shuffle", () => {
  it("lists other evidenced activities, excluding the searched one", () => {
    const also = otherActivities(
      { name: "Barcade", types: ["bar"], reviews: [{ text: "Pool tables and darts too." }] },
      "arcade",
    );
    expect(also.map((m) => m.activityId).sort()).toEqual(["darts", "pool"]);
  });
  it("accepts bars and dedicated activity venues, rejects untyped/other places", () => {
    expect(isEligibleActivityVenue(["karaoke"], A.karaoke)).toBe(true);
    expect(isEligibleActivityVenue(["bar"], A.trivia)).toBe(true);
    expect(isEligibleActivityVenue(["dentist"], A.trivia)).toBe(false);
    expect(isEligibleActivityVenue([], A.trivia)).toBe(false);
  });
  it("shuffle is a permutation and doesn't mutate", () => {
    const src = [1, 2, 3, 4, 5];
    const out = shuffle(src, () => 0.3);
    expect(out.slice().sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5]);
  });
});
