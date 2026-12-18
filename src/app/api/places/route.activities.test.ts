import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

// Google Places is mocked: these tests pin down what the route asks Google
// for in Activities Mode and how it turns raw places into explained results.

function gPlace(over: Record<string, unknown>) {
  return {
    id: String(over.name),
    displayName: { text: over.name },
    formattedAddress: "1 Main St, New York, NY",
    location: { latitude: 40.7, longitude: -73.9 },
    businessStatus: "OPERATIONAL",
    priceLevel: "PRICE_LEVEL_MODERATE",
    types: ["bar"],
    rating: 4.4,
    ...over,
  };
}

const recent = new Date(Date.now() - 60 * 86400000).toISOString();
const old = new Date(Date.now() - 900 * 86400000).toISOString();

let googleBodies: Array<{ body: Record<string, unknown>; mask: string }> = [];

let firestoreUrls: string[] = [];

function mockGoogle(places: unknown[]) {
  googleBodies = [];
  firestoreUrls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("places.googleapis.com")) {
        googleBodies.push({
          body: JSON.parse(String(init?.body)),
          mask: String((init?.headers as Record<string, string>)["X-Goog-FieldMask"]),
        });
        return new Response(JSON.stringify({ places }), { status: 200 });
      }
      if (String(url).includes("firestore.googleapis.com")) {
        firestoreUrls.push(String(url));
        return new Response("{}", { status: init?.method === "PATCH" ? 200 : 404 });
      }
      throw new Error("unexpected fetch " + url);
    }),
  );
}

function req(body: unknown) {
  return new Request("http://x/api/places", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.GOOGLE_PLACES_API_KEY = "test";
  delete process.env.FIREBASE_PROJECT_ID; // no shared cache in tests
});
afterEach(() => vi.unstubAllGlobals());

describe("/api/places — Activities Mode", () => {
  it("queries the activity, adds atmosphere fields, drops includedType", async () => {
    mockGoogle([]);
    const res = await POST(req({ activity: "karaoke" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(googleBodies[0].body.textQuery).toBe("karaoke bar");
    expect(googleBodies[0].body.includedType).toBeUndefined();
    expect(googleBodies[0].mask).toContain("places.reviews");
    expect(googleBodies[0].mask).toContain("places.editorialSummary");
    expect(googleBodies[0].mask).toContain("places.userRatingCount");
    expect(googleBodies[0].mask).not.toContain("generativeSummary");
    // Billed per request: ask for Google's full page.
    expect(googleBodies[0].body.maxResultCount).toBe(20);
  });

  it("ranks confirmed matches first, explains them, and never leaks review text wholesale", async () => {
    mockGoogle([
      gPlace({ name: "Plain Bar" }),
      gPlace({
        name: "Tuesday Tavern",
        reviews: [
          {
            text: { text: "Nice staff. Trivia on Tuesdays at 8pm, very competitive." },
            authorAttribution: { displayName: "Ana" },
            publishTime: recent,
            relativePublishTimeDescription: "2 months ago",
          },
        ],
      }),
      gPlace({ name: "Closed Pub", businessStatus: "CLOSED_PERMANENTLY", reviews: [{ text: { text: "trivia" } }] }),
      gPlace({ name: "Dentist", types: ["dentist"], reviews: [{ text: { text: "trivia" } }] }),
    ]);
    const res = await POST(req({ activity: "trivia" }));
    const body = await res.json();
    expect(body.map((p: { name: string }) => p.name)).toEqual(["Tuesday Tavern", "Plain Bar"]);
    const top = body[0];
    expect(top.activityMatch.confirmed).toBe(true);
    expect(top.activityMatch.schedule).toBe("Tuesdays · 8pm");
    expect(top.activityMatch).toMatchObject({
      confidence: "low",
      format: "recurring",
      scheduleRecency: "2 months ago",
    });
    expect(top.activityMatch.evidence[0]).toMatchObject({
      source: "review",
      attribution: "Ana",
      recency: "2 months ago",
    });
    expect(top.reviews).toBeUndefined();
    expect(body[1].activityMatch.confirmed).toBe(false);
  });

  it("does not confirm from stale or 'it ended' reviews, and passes the rating count", async () => {
    mockGoogle([
      gPlace({
        name: "Old Quiz Bar",
        userRatingCount: 312,
        reviews: [{ text: { text: "Trivia every Monday!" }, publishTime: old }],
      }),
      gPlace({
        name: "Ex Quiz Bar",
        reviews: [{ text: { text: "They used to have trivia." }, publishTime: recent }],
      }),
    ]);
    const body = await (await POST(req({ activity: "trivia" }))).json();
    const byName = Object.fromEntries(body.map((p: { name: string }) => [p.name, p]));
    expect(byName["Old Quiz Bar"].activityMatch).toMatchObject({ confirmed: false, schedule: null });
    expect(byName["Old Quiz Bar"].activityMatch.staleNote).toMatch(/too old to count/);
    expect(byName["Old Quiz Bar"].userRatingCount).toBe(312);
    expect(byName["Ex Quiz Bar"].activityMatch).toMatchObject({ confirmed: false });
    expect(byName["Ex Quiz Bar"].activityMatch.warning).toBeTruthy();
  });

  it("caches activity searches under their own key variant; vibe keys unchanged", async () => {
    process.env.FIREBASE_PROJECT_ID = "test-project";
    mockGoogle([gPlace({ name: "Any" })]);
    await POST(req({ activity: "karaoke" }));
    expect(firestoreUrls[0]).toMatch(/placesSearchCache\/karaoke-bar-act2-normal-nyc-/);
    mockGoogle([gPlace({ name: "Any" })]);
    await POST(req({ query: "karaoke" }));
    expect(firestoreUrls[0]).toMatch(/placesSearchCache\/karaoke-bar-normal-nyc-[0-9a-f]+$/);
  });

  it("keeps dedicated activity venues that aren't typed 'bar'", async () => {
    mockGoogle([gPlace({ name: "Sing Box", types: ["karaoke"] })]);
    const body = await (await POST(req({ activity: "karaoke" }))).json();
    expect(body[0].activityMatch).toMatchObject({ confirmed: true, format: "venue" });
  });

  it("applies the Baller price rule like discovery does", async () => {
    mockGoogle([
      gPlace({ name: "Fancy Jazz", priceLevel: "PRICE_LEVEL_VERY_EXPENSIVE", liveMusic: true }),
    ]);
    expect(await (await POST(req({ activity: "live_music" }))).json()).toEqual([]);
    mockGoogle([
      gPlace({ name: "Fancy Jazz", priceLevel: "PRICE_LEVEL_VERY_EXPENSIVE", liveMusic: true }),
    ]);
    const baller = await (await POST(req({ activity: "live_music", ballerMode: true }))).json();
    expect(baller[0].activityMatch.evidence[0].source).toBe("structured");
  });

  it("handles custom text, mapping synonyms to the catalog", async () => {
    mockGoogle([]);
    await POST(req({ activityText: "pub quiz" }));
    expect(googleBodies[0].body.textQuery).toBe("bar trivia night");
    mockGoogle([gPlace({ name: "Shuffle Inn", reviews: [{ text: { text: "Great shuffleboard." } }] })]);
    const body = await (await POST(req({ activityText: "shuffleboard" }))).json();
    expect(googleBodies[0].body.textQuery).toBe("shuffleboard bar");
    expect(body[0].activityMatch).toMatchObject({ label: "Shuffleboard", confirmed: true });
  });

  it("rejects an unknown activity id", async () => {
    mockGoogle([]);
    const res = await POST(req({ activity: "nope" }));
    expect(res.status).toBe(400);
  });

  it("leaves the normal vibe search unchanged", async () => {
    mockGoogle([gPlace({ name: "Vibe Bar" })]);
    const body = await (await POST(req({ query: "cozy" }))).json();
    expect(googleBodies[0].body.textQuery).toBe("cozy bar");
    expect(googleBodies[0].body.includedType).toBe("bar");
    expect(googleBodies[0].mask).not.toContain("places.reviews");
    expect(body[0].activityMatch).toBeUndefined();
  });
});
