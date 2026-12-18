// Activities Mode — the activity catalog and the evidence matcher.
//
// Pure, framework-free TypeScript shared by the Places route (which scores raw
// Google results) and the client (which matches the crew's own saved bars).
//
// DATA-INTEGRITY RULE: an activity is only ever attributed to a venue when a
// real, non-AI source says so:
//   - Google's own place types      ("karaoke", "comedy_club", "video_arcade")
//   - Google's structured flags     (liveMusic)
//   - the venue's name              ("Barcade", "Karaoke Boho")
//   - Google's editorial summary    (human-written by Google, not generative)
//   - Google review text            (quoted, with the reviewer's name + date)
//   - the crew's own notes          (typed by a person in this app)
// Gemini-written descriptions/tags are deliberately NOT evidence — they are
// flavor text and can be invented.
//
// Evidence is graded, not binary (see ActivityConfidence): a Google category
// is worth more than one review, and a review only counts while it's recent.
// Mentions that say the activity ended ("used to have trivia", "no more
// karaoke") count AGAINST a venue, and a one-off private party never proves
// a recurring event. A schedule is only shown when a current source states a
// recurrence ("every Tuesday", "Thursdays", "weekly") — a single visit story
// ("we went on a Tuesday") is never turned into a schedule.

export type ActivityKind = "amenity" | "event";

/** How the activity shows up at a specific venue:
 *  - venue:       the place IS a dedicated venue for it (karaoke bar, comedy club)
 *  - amenity:     a permanent fixture (pool tables, darts, arcade games)
 *  - recurring:   a repeating event with a stated recurrence ("Trivia Tuesdays")
 *  - event:       an event the data mentions, recurrence not stated
 *  - one_time:    only one-off mentions (a private party, a special event)
 *  - unspecified: a custom search where the data doesn't say which */
export type ActivityFormat =
  | "venue"
  | "amenity"
  | "recurring"
  | "event"
  | "one_time"
  | "unspecified";

/** How much to trust a match. Sources split into two classes:
 *  - AUTHORITATIVE: Google's place category ("karaoke", "comedy_club") — a
 *    classification of what the venue IS, maintained on the listing.
 *  - DESCRIPTIVE: the live-music attribute, the venue name, Google's
 *    editorial summary, the crew's notes, and recent reviews — real, but
 *    each can outlive the thing it describes (a name like "The Pool Room"
 *    survives the tables; a summary is written once and never dated).
 *  Grades:
 *  - high:   an authoritative category, or 2+ independent descriptive
 *            sources agreeing (e.g. editorial summary + a recent review)
 *  - medium: one descriptive source on its own, or 2+ recent reviews
 *  - low:    a single recent review (or one-off / undated mentions only)
 *  - none:   no current evidence (nothing at all, or only stale reviews) */
export type ActivityConfidence = "high" | "medium" | "low" | "none";

export type EvidenceSource =
  | "type"
  | "structured"
  | "name"
  | "summary"
  | "review"
  | "notes";

export interface ActivityDef {
  id: string;
  label: string;
  kind: ActivityKind;
  /** Text sent to Google Places Text Search. */
  query: string;
  /** Phrases that, found in real text, evidence the activity. */
  terms: string[];
  /** Google place types that by themselves prove the activity. */
  venueTypes: string[];
  /** A Google structured boolean that proves the activity. */
  structured?: "liveMusic";
  /** Extra custom-input spellings that should resolve to this activity. */
  aliases: string[];
  /** How long a review mention stays current, overriding the kind default
   *  (see RECENT_REVIEW_MONTHS). */
  reviewWindowMonths?: number;
}

export interface ActivityEvidence {
  source: EvidenceSource;
  /** Human-readable reason, e.g. "Google lists it as a karaoke venue", or a
   *  short quoted snippet for summary/review/notes evidence. */
  detail: string;
  /** Reviewer display name (review evidence only) — Google requires review
   *  text to be attributed. */
  attribution?: string;
  /** Review evidence only: when it was written, e.g. "3 months ago". */
  recency?: string;
}

export interface ActivityMatch {
  /** Catalog id, or null for a custom activity that maps to none. */
  activityId: string | null;
  label: string;
  format: ActivityFormat;
  confidence: ActivityConfidence;
  /** confidence !== "none": some current, real source backs the activity. */
  confirmed: boolean;
  /** Strongest first; at most MAX_EVIDENCE entries. Current evidence only. */
  evidence: ActivityEvidence[];
  /** e.g. "Tuesdays · 8pm" — only when a current source states a recurrence. */
  schedule: string | null;
  scheduleSource: EvidenceSource | null;
  /** Review schedules only: when that review was written. */
  scheduleRecency: string | null;
  /** Set when a current source says the activity may have ended. */
  warning: string | null;
  /** Set when the only mentions are too old to count. */
  staleNote: string | null;
  /** Ranking strength; 0 when confidence is "none". */
  strength: number;
}

/** Order is the order shown in the picker — Karaoke leads as its own option. */
export const ACTIVITIES: ActivityDef[] = [
  {
    id: "karaoke",
    label: "Karaoke",
    kind: "event",
    query: "karaoke bar",
    terms: ["karaoke"],
    venueTypes: ["karaoke"],
    aliases: ["karaoke night", "sing", "singing"],
  },
  {
    id: "trivia",
    label: "Trivia",
    kind: "event",
    query: "bar trivia night",
    terms: ["trivia", "pub quiz", "quiz night"],
    venueTypes: [],
    aliases: ["quiz", "pub quiz", "trivia night"],
  },
  {
    id: "painting",
    label: "Paint & Sip",
    kind: "event",
    query: "paint and sip bar",
    terms: [
      "paint and sip",
      "sip and paint",
      "paint night",
      "painting class",
      "painting night",
      "painting party",
      "paint party",
    ],
    venueTypes: [],
    aliases: ["painting", "paint", "paint & sip", "sip & paint"],
  },
  {
    id: "board_games",
    label: "Board Games",
    kind: "amenity",
    query: "bar with board games",
    terms: ["board game", "boardgame", "game library"],
    venueTypes: [],
    aliases: ["games", "board games", "boardgames", "tabletop"],
  },
  {
    id: "live_music",
    label: "Live Music",
    kind: "event",
    query: "bar with live music",
    terms: ["live music", "live band", "live jazz", "jazz night"],
    venueTypes: ["live_music_venue"],
    structured: "liveMusic",
    aliases: ["music", "band", "bands", "jazz", "gig"],
  },
  {
    id: "comedy",
    label: "Comedy",
    kind: "event",
    query: "bar comedy show",
    terms: [
      "comedy show",
      "comedy night",
      "comedy club",
      "stand up comedy",
      "standup comedy",
      "comedian",
    ],
    venueTypes: ["comedy_club"],
    aliases: ["stand up", "standup", "stand-up"],
  },
  {
    id: "bingo",
    label: "Bingo",
    kind: "event",
    query: "bar bingo night",
    terms: ["bingo"],
    venueTypes: [],
    aliases: ["drag bingo", "bingo night"],
  },
  {
    id: "darts",
    // A physical fixture: once installed it rarely goes, so a mention stays
    // good for three years.
    reviewWindowMonths: 36,
    label: "Darts",
    kind: "amenity",
    query: "bar with darts",
    terms: ["darts", "dart board", "dartboard"],
    venueTypes: [],
    aliases: ["dart"],
  },
  {
    id: "pool",
    // A physical fixture: once installed it rarely goes, so a mention stays
    // good for three years.
    reviewWindowMonths: 36,
    label: "Pool",
    kind: "amenity",
    query: "bar with pool tables",
    // Never the bare word "pool" — rooftop bars have swimming pools.
    terms: [
      "pool table",
      "billiards",
      "billiard",
      "play pool",
      "shoot pool",
      "shooting pool",
      "playing pool",
    ],
    venueTypes: [],
    aliases: ["pool table", "billiards", "billiard", "pool hall"],
  },
  {
    id: "arcade",
    // A physical fixture: once installed it rarely goes, so a mention stays
    // good for three years.
    reviewWindowMonths: 36,
    label: "Arcade Games",
    kind: "amenity",
    query: "barcade arcade bar",
    terms: ["arcade", "barcade", "pinball", "skee ball", "skeeball"],
    venueTypes: ["video_arcade", "amusement_center"],
    aliases: ["arcade games", "pinball", "video games", "skee ball"],
  },
  {
    id: "open_mic",
    label: "Open Mic",
    kind: "event",
    query: "bar open mic night",
    terms: ["open mic", "open mike"],
    venueTypes: [],
    aliases: ["open mike", "open mic night"],
  },
];

export const ACTIVITIES_BY_ID: Record<string, ActivityDef> = Object.fromEntries(
  ACTIVITIES.map((a) => [a.id, a]),
);

/** Place types an activity result may carry and still count as a night-out
 *  venue. Wider than the vibe search's bar list so dedicated karaoke / comedy
 *  / arcade venues aren't dropped. */
export const ACTIVITY_VENUE_TYPES = [
  "bar",
  "pub",
  "wine_bar",
  "night_club",
  "cocktail_bar",
  "lounge_bar",
  "sports_bar",
  "irish_pub",
  "beer_garden",
  "brewpub",
  "gastropub",
  "brewery",
  "hookah_bar",
  "karaoke",
  "comedy_club",
  "video_arcade",
  "amusement_center",
  "bowling_alley",
  "live_music_venue",
  "dance_hall",
  "event_venue",
];

export const CUSTOM_ACTIVITY_MAX_LENGTH = 40;
const MAX_EVIDENCE = 2;
const SNIPPET_MAX = 150;

/** How long a review mention counts as current evidence, by kind. Events
 *  churn fastest: a trivia night can end in a season. Amenities default to
 *  two years — a board-game shelf can be cleared out — and physical fixtures
 *  (pool tables, dartboards, arcade cabinets) extend that per activity via
 *  ActivityDef.reviewWindowMonths. Custom activities are events (12), the
 *  conservative choice when we don't know what the thing is. */
export const RECENT_REVIEW_MONTHS: Record<ActivityKind, number> = {
  event: 12,
  amenity: 24,
};

/** The review window that applies to one activity. */
export function reviewWindowMonths(activity: ActivityDef): number {
  return activity.reviewWindowMonths ?? RECENT_REVIEW_MONTHS[activity.kind];
}
const MONTH_MS = 30.44 * 24 * 60 * 60 * 1000;

// Display/ranking order of evidence: the authoritative category first, then
// descriptive listing data, then reviews.
const SOURCE_WEIGHT: Record<EvidenceSource, number> = {
  type: 3,
  structured: 2,
  name: 2,
  summary: 2,
  notes: 2,
  review: 1,
};
const CONFIDENCE_RANK: Record<ActivityConfidence, number> = {
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};
export function confidenceRank(c: ActivityConfidence): number {
  return CONFIDENCE_RANK[c];
}

// ---------- text normalization ----------

/** Lowercase, unify apostrophes, "&" -> "and", hyphens -> spaces, strip other
 *  punctuation. Used for matching only — never for display. */
export function normalizeText(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02BC']/g, "")
    .replace(/&/g, " and ")
    .replace(/[-_/]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-phrase regex allowing a plural "s"/"es" on the last word. */
function termRegex(term: string): RegExp {
  return new RegExp(`(?:^|\\s)(${escapeRe(normalizeText(term))})(?:e?s)?(?=\\s|$)`);
}

const NEGATORS = new Set([
  "no",
  "not",
  "never",
  "without",
  "wish",
  "dont",
  "doesnt",
  "didnt",
  "isnt",
  "wasnt",
  "arent",
  "lacks",
  "lack",
  "discontinued",
  "cancelled",
  "canceled",
]);

type Mention = "positive" | "negative";

/** Finds a mention of any term in an already-normalized string and says
 *  whether it is negated by a word just before it ("no karaoke", "don't
 *  have trivia"). null when there is no mention at all. */
function findMentionKind(normalized: string, terms: string[]): Mention | null {
  let found: Mention | null = null;
  for (const term of terms) {
    const m = termRegex(term).exec(normalized);
    if (!m) continue;
    const before = normalized.slice(0, m.index).split(" ").filter(Boolean).slice(-3);
    if (!before.some((w) => NEGATORS.has(w))) return "positive";
    found = "negative";
  }
  return found;
}

function findMention(normalized: string, terms: string[]): boolean {
  return findMentionKind(normalized, terms) === "positive";
}

/** Sentence-level signs that an activity ENDED — wherever they sit in the
 *  sentence ("Karaoke is gone now", "they used to have trivia"). Phrased
 *  narrowly so ordinary visit stories ("stopped by for trivia", "we've gone
 *  to karaoke twice") don't trip them. Matched on normalized text. */
const OUTDATED_RE =
  /\b(used to|no longer|any ?more|no more|got rid of|(is|are|was|its|now) gone|discontinued|(has|have|they) (stopped|ended|cancell?ed)|stopped (doing|having|hosting|running|offering)|took out|taken out|removed|replaced|miss the)\b/;

/** One-off contexts — evidence the venue hosted it once, not that it runs it. */
const ONE_TIME_RE =
  /\b(private (\w+ )?(event|party|room)|hosted (our|my)|birthday|bachelorette|bachelor party|booked (the|a|our)|rented|special event|pop ?up|one night only|holiday party|(company|team|work|office) (event|party|outing))\b/;

/** Splits prose into sentences (on . ! ? and newlines) keeping raw text. */
function sentences(text: string): string[] {
  return String(text || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type SentenceClass = "positive" | "contra" | "one_time";

/** Classifies one sentence's mention of the activity (null = no mention). */
function classifySentence(sentence: string, terms: string[]): SentenceClass | null {
  const n = normalizeText(sentence);
  const kind = findMentionKind(n, terms);
  if (!kind) return null;
  if (kind === "negative" || OUTDATED_RE.test(n)) return "contra";
  if (ONE_TIME_RE.test(n)) return "one_time";
  return "positive";
}

/** First sentence in `text` with a POSITIVE mention, plus whether any
 *  sentence contradicts it. Raw sentence kept for display. */
function scanText(
  text: string,
  terms: string[],
): { positive: string | null; contra: boolean } {
  let positive: string | null = null;
  let contra = false;
  for (const s of sentences(text)) {
    const c = classifySentence(s, terms);
    if (c === "positive" && !positive) positive = s;
    if (c === "contra") contra = true;
  }
  return { positive, contra };
}

/** Trims a sentence to a display-sized snippet. */
export function snippet(sentence: string): string {
  const s = sentence.replace(/\s+/g, " ").trim();
  if (s.length <= SNIPPET_MAX) return s;
  return s.slice(0, SNIPPET_MAX - 1).replace(/\s+\S*$/, "") + "…";
}

// ---------- schedule extraction ----------

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

/** Pulls a RECURRING schedule out of one sentence that already mentions the
 *  activity. A day only counts when the sentence states it repeats —
 *  plural ("Tuesdays"), "every/each Tuesday", or "Tuesday nights" — and a
 *  time only counts alongside such a recurrence. "We went on a Tuesday
 *  around 9pm" is a visit, not a schedule, and returns null. */
export function extractSchedule(sentence: string): string | null {
  const s = String(sentence || "").toLowerCase();
  const days = DAYS.filter((d) =>
    new RegExp(`\\b(${d}s\\b|(every|each) (other )?${d}\\b|${d} nights\\b)`).test(s),
  );
  let when: string | null = null;
  if (days.length > 0) {
    const names = days.map((d) => d[0].toUpperCase() + d.slice(1) + "s");
    when =
      names.length <= 2
        ? names.join(" & ")
        : names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
  } else if (/\b(every night|nightly|every evening)\b/.test(s)) {
    when = "Nightly";
  } else if (/\b(weekly|every week|each week)\b/.test(s)) {
    when = "Weekly";
  } else if (/\b(monthly|every month|each month)\b/.test(s)) {
    when = "Monthly";
  }
  if (!when) return null;
  const t = /\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/.exec(s);
  const time = t ? `${t[1]}${t[2] ? ":" + t[2] : ""}${t[3]}` : null;
  return [when, time].filter(Boolean).join(" · ");
}

// ---------- activity resolution ----------

/** Resolves free text (a custom search) to a catalog activity when it plainly
 *  names one ("pub quiz" -> Trivia, "billiards" -> Pool); otherwise returns a
 *  one-off definition built from the text itself. */
export function resolveActivity(input: string): ActivityDef | null {
  const raw = String(input || "").slice(0, CUSTOM_ACTIVITY_MAX_LENGTH).trim();
  const n = normalizeText(raw);
  if (!n) return null;
  for (const a of ACTIVITIES) {
    const names = [a.id, a.label, ...a.aliases, ...a.terms].map(normalizeText);
    if (names.some((x) => x === n || x === n.replace(/e?s$/, ""))) return a;
  }
  return {
    id: "",
    label: raw.replace(/\s+/g, " ").replace(/^./, (c) => c.toUpperCase()),
    kind: "event", // unused for custom: format comes out "unspecified"
    query: `${raw} bar`,
    terms: [n],
    venueTypes: [],
    aliases: [],
  };
}

const isCustom = (a: ActivityDef) => !a.id;

// ---------- the matcher ----------

export interface ReviewSignal {
  text?: string;
  author?: string;
  /** RFC 3339 timestamp from Google (review.publishTime). */
  publishTime?: string;
  /** Google's own relative label, e.g. "3 months ago". */
  relativeTime?: string;
}

/** Everything the matcher may look at. All of it is real data — callers must
 *  not pass AI-generated text here. */
export interface VenueSignals {
  name?: string;
  types?: string[];
  liveMusic?: boolean | null;
  editorialSummary?: string;
  reviews?: ReviewSignal[];
  /** Notes the crew typed about a saved bar. */
  notes?: string;
}

const TYPE_LABELS: Record<string, string> = {
  karaoke: "karaoke venue",
  video_arcade: "video arcade",
  amusement_center: "amusement center",
};

function typeLabel(t: string): string {
  return TYPE_LABELS[t] || t.replace(/_/g, " ");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function monthYear(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const DOWNGRADE: Record<ActivityConfidence, ActivityConfidence> = {
  high: "medium",
  medium: "low",
  low: "none",
  none: "none",
};

/** Grades one venue against one activity. `now` is injectable for tests. */
export function matchActivity(
  venue: VenueSignals,
  activity: ActivityDef,
  now: number = Date.now(),
): ActivityMatch {
  const evidence: ActivityEvidence[] = [];
  const types = venue.types || [];
  const terms = activity.terms;
  let authoritative = false; // Google's place category
  let descriptive = 0; // independent descriptive sources (see ActivityConfidence)
  let dedicated = false;
  let schedule: string | null = null;
  let scheduleSource: EvidenceSource | null = null;
  let scheduleRecency: string | null = null;
  let warning: string | null = null;

  const takeSchedule = (sentence: string, source: EvidenceSource, recency: string | null) => {
    if (schedule || activity.kind === "amenity") return;
    const found = extractSchedule(sentence);
    if (found) {
      schedule = found;
      scheduleSource = source;
      scheduleRecency = recency;
    }
  };

  // Google place types
  const typeHit =
    types.find((t) => activity.venueTypes.includes(t)) ||
    (isCustom(activity)
      ? types.find((t) => findMention(normalizeText(t), [terms[0]]))
      : undefined);
  if (typeHit) {
    evidence.push({ source: "type", detail: `Google lists it as a ${typeLabel(typeHit)}` });
    authoritative = dedicated = true;
  }

  // Google structured flags
  if (activity.structured === "liveMusic" && venue.liveMusic === true) {
    evidence.push({ source: "structured", detail: "Google lists live music here" });
    descriptive++;
  }

  // Name
  if (venue.name && findMention(normalizeText(venue.name), terms)) {
    evidence.push({ source: "name", detail: "It's in the name" });
    descriptive++;
    if (activity.kind === "event" && !isCustom(activity)) dedicated = true;
  }

  // Google editorial summary (undated, but Google-maintained)
  if (venue.editorialSummary) {
    const { positive, contra } = scanText(venue.editorialSummary, terms);
    if (positive) {
      evidence.push({ source: "summary", detail: snippet(positive) });
      descriptive++;
      takeSchedule(positive, "summary", null);
    }
    if (contra) warning = "Google's summary suggests it may have ended";
  }

  // Crew notes (human-written, undated)
  if (venue.notes) {
    const { positive, contra } = scanText(venue.notes, terms);
    if (positive) {
      evidence.push({ source: "notes", detail: snippet(positive) });
      descriptive++;
      takeSchedule(positive, "notes", null);
    }
    if (contra) warning = "Your notes suggest it may have ended";
  }

  // Reviews — graded by age. Each review counts once, by its strongest
  // signal: a contradiction beats a positive mention beats a one-off.
  const windowMs = reviewWindowMonths(activity) * MONTH_MS;
  let recentPositive = 0;
  let undatedPositive = 0;
  let recentOneTime = 0;
  let recentContra = false;
  let newestStale: number | null = null;
  let quote: ActivityEvidence | null = null;
  let quoteRank = 0; // 3 recent positive, 2 undated positive, 1 one-off
  for (const r of venue.reviews || []) {
    if (!r || !r.text) continue;
    const t = r.publishTime ? Date.parse(r.publishTime) : NaN;
    const dated = Number.isFinite(t);
    const stale = dated && now - t > windowMs;
    const recency = r.relativeTime || (dated ? monthYear(t) : "date unknown");
    let firstPositive: string | null = null;
    let firstOneTime: string | null = null;
    let contra = false;
    for (const sen of sentences(r.text)) {
      const c = classifySentence(sen, terms);
      if (c === "contra") contra = true;
      else if (c === "positive" && !firstPositive) firstPositive = sen;
      else if (c === "one_time" && !firstOneTime) firstOneTime = sen;
    }
    if (!contra && !firstPositive && !firstOneTime) continue;
    if (stale) {
      // Too old to count either way — but remember it, so the card can say
      // "last mentioned in 2021" instead of pretending there's nothing.
      if (!contra && (firstPositive || firstOneTime)) newestStale = Math.max(newestStale ?? 0, t);
      continue;
    }
    if (contra) {
      recentContra = true; // undated contradictions are treated as current
      continue;
    }
    const mk = (sen: string): ActivityEvidence => ({
      source: "review",
      detail: snippet(sen),
      recency,
      ...(r.author ? { attribution: r.author } : {}),
    });
    if (firstPositive) {
      if (dated) recentPositive++;
      else undatedPositive++;
      const rank = dated ? 3 : 2;
      if (rank > quoteRank) {
        quote = mk(firstPositive);
        quoteRank = rank;
      }
      // Undated reviews never set a schedule — we can't say it's current.
      if (dated) takeSchedule(firstPositive, "review", recency);
    } else if (firstOneTime) {
      recentOneTime++;
      if (quoteRank < 1) {
        quote = mk(firstOneTime);
        quoteRank = 1;
      }
    }
  }
  if (quote) evidence.push(quote);
  if (recentContra && !warning) warning = "A recent Google review suggests it may have ended";

  // Recent, dated reviews act as ONE more independent source, so a summary
  // or name backed by a current review is corroborated.
  const sources = descriptive + (recentPositive > 0 ? 1 : 0);
  let confidence: ActivityConfidence =
    authoritative || sources >= 2
      ? "high"
      : descriptive >= 1 || recentPositive >= 2
        ? "medium"
        : recentPositive === 1 || undatedPositive > 0 || recentOneTime > 0
          ? "low"
          : "none";
  if (warning) confidence = DOWNGRADE[confidence];
  const confirmed = confidence !== "none";

  const anyPositive =
    authoritative || descriptive > 0 || recentPositive + undatedPositive > 0;
  let format: ActivityFormat;
  if (activity.kind === "amenity") format = "amenity";
  else if (dedicated) format = "venue";
  else if (schedule) format = "recurring";
  else if (!anyPositive && recentOneTime > 0) format = "one_time";
  else format = isCustom(activity) ? "unspecified" : "event";

  evidence.sort((a, b) => SOURCE_WEIGHT[b.source] - SOURCE_WEIGHT[a.source]);
  const keepSchedule = confirmed && format === "recurring";
  return {
    activityId: activity.id || null,
    label: activity.label,
    format,
    confidence,
    confirmed,
    evidence: confirmed ? evidence.slice(0, MAX_EVIDENCE) : [],
    schedule: keepSchedule ? schedule : null,
    scheduleSource: keepSchedule ? scheduleSource : null,
    scheduleRecency: keepSchedule ? scheduleRecency : null,
    warning,
    staleNote:
      !confirmed && newestStale !== null
        ? `Last mentioned in a Google review from ${monthYear(newestStale)} — too old to count`
        : null,
    strength: confirmed
      ? CONFIDENCE_RANK[confidence] * 10 +
        evidence.reduce((sum, e) => sum + SOURCE_WEIGHT[e.source], 0) +
        recentPositive * 0.5
      : 0,
  };
}

/** Every OTHER catalog activity with well-supported (high/medium) evidence —
 *  shown as "Also here". Single-review mentions are left out on purpose:
 *  a side note should never be weaker than the card's headline. */
export function otherActivities(
  venue: VenueSignals,
  excludeId: string | null,
  now: number = Date.now(),
): ActivityMatch[] {
  return ACTIVITIES.filter((a) => a.id !== excludeId)
    .map((a) => matchActivity(venue, a, now))
    .filter((m) => m.confidence === "high" || m.confidence === "medium")
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3);
}

/** Whether a place's types make it a plausible night-out venue for this
 *  activity search. Untyped places are rejected (unlike exact lookups, this
 *  is discovery — we'd rather miss one than surface a random business). */
export function isEligibleActivityVenue(
  types: string[] | undefined,
  activity: ActivityDef,
): boolean {
  const t = types || [];
  return t.some((x) => ACTIVITY_VENUE_TYPES.includes(x) || activity.venueTypes.includes(x));
}

/** Fisher–Yates on a copy. `rand` is injectable for tests. */
export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Human label for a match's format, used on cards. */
export function formatLabel(m: Pick<ActivityMatch, "format">): string | null {
  switch (m.format) {
    case "venue":
      return "Dedicated venue";
    case "amenity":
      return "On site";
    case "recurring":
      return "Recurring event";
    case "event":
      return "Event";
    case "one_time":
      return "One-off event";
    default:
      return null;
  }
}

/** Human label for a match's confidence, used on cards. */
export function confidenceLabel(m: Pick<ActivityMatch, "confidence">): string {
  switch (m.confidence) {
    case "high":
      return "Confirmed";
    case "medium":
      return "Likely";
    case "low":
      return "Single mention";
    default:
      return "Unconfirmed";
  }
}
