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
//   - Google review text            (quoted, with the reviewer's name)
//   - the crew's own notes          (typed by a person in this app)
// Gemini-written descriptions/tags are deliberately NOT evidence — they are
// flavor text and can be invented. Schedules are only shown when the same
// sentence that mentions the activity names a day/time; nothing is inferred.

export type ActivityKind = "amenity" | "event";

/** How the activity shows up at a specific venue:
 *  - venue:       the place IS a dedicated venue for it (karaoke bar, comedy club)
 *  - amenity:     a permanent fixture (pool tables, darts, arcade games)
 *  - event:       a scheduled thing (trivia night, paint & sip)
 *  - unspecified: a custom search where the data doesn't say which */
export type ActivityFormat = "venue" | "amenity" | "event" | "unspecified";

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
}

export interface ActivityEvidence {
  source: EvidenceSource;
  /** Human-readable reason, e.g. "Google lists it as a karaoke venue", or a
   *  short quoted snippet for summary/review/notes evidence. */
  detail: string;
  /** Reviewer display name (review evidence only) — Google requires review
   *  text to be attributed. */
  attribution?: string;
}

export interface ActivityMatch {
  /** Catalog id, or null for a custom activity that maps to none. */
  activityId: string | null;
  label: string;
  format: ActivityFormat;
  /** True when at least one real source backs the activity. */
  confirmed: boolean;
  /** Strongest first; at most MAX_EVIDENCE entries. */
  evidence: ActivityEvidence[];
  /** e.g. "Tuesdays · 8pm" — only when the source text states it. */
  schedule: string | null;
  scheduleSource: EvidenceSource | null;
  /** Ranking strength (sum of evidence weights). 0 when unconfirmed. */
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
    label: "Darts",
    kind: "amenity",
    query: "bar with darts",
    terms: ["darts", "dart board", "dartboard"],
    venueTypes: [],
    aliases: ["dart"],
  },
  {
    id: "pool",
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

const WEIGHTS: Record<EvidenceSource, number> = {
  type: 3,
  structured: 3,
  name: 3,
  notes: 2,
  summary: 2,
  review: 1,
};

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
  "stopped",
  "discontinued",
  "cancelled",
  "canceled",
]);

/** Finds a non-negated mention of any term in an already-normalized string. */
function findMention(normalized: string, terms: string[]): boolean {
  for (const term of terms) {
    const m = termRegex(term).exec(normalized);
    if (!m) continue;
    const before = normalized.slice(0, m.index).split(" ").filter(Boolean).slice(-3);
    if (before.some((w) => NEGATORS.has(w))) continue;
    return true;
  }
  return false;
}

/** Splits prose into sentences (on . ! ? and newlines) keeping raw text. */
function sentences(text: string): string[] {
  return String(text || "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** First sentence in `text` with a non-negated mention, raw (for display). */
function mentioningSentence(text: string, terms: string[]): string | null {
  for (const s of sentences(text)) {
    if (findMention(normalizeText(s), terms)) return s;
  }
  return null;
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

/** Pulls a day/time out of ONE sentence that already mentions the activity.
 *  Returns null when the sentence states no timing — nothing is guessed. */
export function extractSchedule(sentence: string): string | null {
  const s = String(sentence || "").toLowerCase();
  const days = DAYS.filter((d) => new RegExp(`\\b${d}s?\\b`).test(s));
  let when: string | null = null;
  if (days.length > 0) {
    const names = days.map((d) => d[0].toUpperCase() + d.slice(1) + "s");
    when =
      names.length <= 2
        ? names.join(" & ")
        : names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
  } else if (/\b(every night|nightly|every evening)\b/.test(s)) {
    when = "Nightly";
  } else if (/\b(weekly|every week)\b/.test(s)) {
    when = "Weekly";
  } else if (/\b(monthly|every month)\b/.test(s)) {
    when = "Monthly";
  }
  const t = /\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/.exec(s);
  const time = t ? `${t[1]}${t[2] ? ":" + t[2] : ""}${t[3]}` : null;
  if (!when && !time) return null;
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

/** Everything the matcher may look at. All of it is real data — callers must
 *  not pass AI-generated text here. */
export interface VenueSignals {
  name?: string;
  types?: string[];
  liveMusic?: boolean | null;
  editorialSummary?: string;
  reviews?: Array<{ text?: string; author?: string }>;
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

/** Scores one venue against one activity, collecting the evidence. */
export function matchActivity(
  venue: VenueSignals,
  activity: ActivityDef,
): ActivityMatch {
  const evidence: ActivityEvidence[] = [];
  let schedule: string | null = null;
  let scheduleSource: EvidenceSource | null = null;
  let dedicated = false;
  const types = venue.types || [];

  // Google place types
  const typeHit = types.find((t) => activity.venueTypes.includes(t));
  if (typeHit) {
    evidence.push({
      source: "type",
      detail: `Google lists it as a ${typeLabel(typeHit)}`,
    });
    dedicated = true;
  } else if (isCustom(activity)) {
    const n = activity.terms[0];
    const hit = types.find((t) => findMention(normalizeText(t), [n]));
    if (hit) {
      evidence.push({ source: "type", detail: `Google lists it as a ${typeLabel(hit)}` });
      dedicated = true;
    }
  }

  // Google structured flags
  if (activity.structured === "liveMusic" && venue.liveMusic === true) {
    evidence.push({ source: "structured", detail: "Google lists live music here" });
  }

  // Name
  if (venue.name && findMention(normalizeText(venue.name), activity.terms)) {
    evidence.push({ source: "name", detail: `It's in the name` });
    if (activity.kind === "event" && !isCustom(activity)) dedicated = true;
  }

  const takeSchedule = (sentence: string, source: EvidenceSource) => {
    if (schedule) return;
    const found = extractSchedule(sentence);
    if (found) {
      schedule = found;
      scheduleSource = source;
    }
  };

  // Crew notes (human-written)
  if (venue.notes) {
    const s = mentioningSentence(venue.notes, activity.terms);
    if (s) {
      evidence.push({ source: "notes", detail: snippet(s) });
      takeSchedule(s, "notes");
    }
  }

  // Google editorial summary
  if (venue.editorialSummary) {
    const s = mentioningSentence(venue.editorialSummary, activity.terms);
    if (s) {
      evidence.push({ source: "summary", detail: snippet(s) });
      takeSchedule(s, "summary");
    }
  }

  // Reviews: keep the first quotable mention, but scan every mentioning
  // sentence for a stated schedule.
  let reviewQuoted = false;
  let reviewCount = 0;
  for (const r of venue.reviews || []) {
    if (!r || !r.text) continue;
    let counted = false;
    for (const s of sentences(r.text)) {
      if (!findMention(normalizeText(s), activity.terms)) continue;
      if (!counted) {
        reviewCount++;
        counted = true;
      }
      if (!reviewQuoted) {
        evidence.push({
          source: "review",
          detail: snippet(s),
          ...(r.author ? { attribution: r.author } : {}),
        });
        reviewQuoted = true;
      }
      takeSchedule(s, "review");
    }
  }

  evidence.sort((a, b) => WEIGHTS[b.source] - WEIGHTS[a.source]);
  const strength =
    evidence.reduce((sum, e) => sum + WEIGHTS[e.source], 0) +
    Math.max(0, reviewCount - 1) * 0.5;
  const confirmed = evidence.length > 0;

  let format: ActivityFormat;
  if (isCustom(activity)) format = dedicated ? "venue" : schedule ? "event" : "unspecified";
  else if (activity.kind === "amenity") format = "amenity";
  else format = dedicated ? "venue" : "event";

  return {
    activityId: activity.id || null,
    label: activity.label,
    format,
    confirmed,
    evidence: evidence.slice(0, MAX_EVIDENCE),
    // A dedicated venue / permanent amenity is "always on" — a stray day
    // mention would mislead more than help.
    schedule: confirmed && (format === "event" || format === "unspecified") ? schedule : null,
    scheduleSource:
      confirmed && (format === "event" || format === "unspecified") ? scheduleSource : null,
    strength: confirmed ? strength : 0,
  };
}

/** Every OTHER catalog activity the venue has real evidence for — shown as
 *  "Also here" so a result explains all of its activities, not just one. */
export function otherActivities(
  venue: VenueSignals,
  excludeId: string | null,
): ActivityMatch[] {
  return ACTIVITIES.filter((a) => a.id !== excludeId)
    .map((a) => matchActivity(venue, a))
    .filter((m) => m.confirmed)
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
    case "event":
      return "Scheduled event";
    default:
      return null;
  }
}
