import type { Bar } from "../types";

/**
 * When was a bar logged? Bars carry no visit date, so the retrospective
 * places each one by the best evidence actually stored, in order:
 *
 *   1. `createdAt` — a client Date.now() written when the record was made.
 *   2. The id     — new ids are `b${Date.now()}_…`, so the creation time is
 *                   embedded in the id itself (covers bars added before
 *                   `createdAt` existed). Legacy ids like "b12" carry none.
 *   3. `lastUpdated` — an ISO string written when AI enrichment last ran.
 *                   Only an upper bound ("logged by"), so it's flagged
 *                   `precise: false` and never used for night-level stats.
 *
 * A bar with none of these simply has no date: it counts toward the
 * all-time edition but can't be placed in a year.
 */
export interface BarDate {
  ms: number;
  precise: boolean;
  source: "createdAt" | "id" | "lastUpdated";
}

// Plausibility window for a stored timestamp (2015 → 2100). Anything outside
// is treated as garbage rather than placed in a nonsensical year.
const MIN_MS = Date.UTC(2015, 0, 1);
const MAX_MS = Date.UTC(2100, 0, 1);
const plausible = (ms: number) => Number.isFinite(ms) && ms >= MIN_MS && ms < MAX_MS;

export function resolveBarDate(bar: Bar): BarDate | null {
  const created = Number(bar.createdAt);
  if (bar.createdAt != null && plausible(created)) {
    return { ms: created, precise: true, source: "createdAt" };
  }
  const m = /^b(\d{13})(?:_|$)/.exec(String(bar.id ?? ""));
  if (m) {
    const ms = Number(m[1]);
    if (plausible(ms)) return { ms, precise: true, source: "id" };
  }
  const lu = bar.lastUpdated;
  if (lu != null && lu !== "") {
    const ms = typeof lu === "number" ? lu : Date.parse(String(lu));
    if (plausible(ms)) return { ms, precise: false, source: "lastUpdated" };
  }
  return null;
}

/** Calendar year of a timestamp, in the viewer's local time zone. */
export const yearOf = (ms: number) => new Date(ms).getFullYear();

/** The "night" a timestamp belongs to: a bar logged at 1:30am counts toward
 *  the previous evening. Returns a local YYYY-MM-DD key. */
export function nightKey(ms: number): string {
  const d = new Date(ms - 5 * 3600 * 1000);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function formatNight(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
