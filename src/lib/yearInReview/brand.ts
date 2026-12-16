/**
 * The annual retrospective's name and branding — the ONE place it lives.
 *
 * The feature's name is deliberately not final. Every screen, share card,
 * link, and page title reads from here, so renaming it (say, to "The Final
 * Classification" or "The Hangover") is a one-line change. The route
 * (/year-in-review) is intentionally neutral so a rename never breaks links.
 *
 * Shortlisted concepts (see README → Year in review):
 *   - "Last Call"                — closing time; the year's final round.
 *   - "The Final Classification" — the Tour's season-ending standings.
 *   - "The Hangover"             — the self-deprecating morning-after.
 *   - "Closing Tab"              — the whole year as one itemized receipt.
 *   - "The Grand Tour"           — a cycling programme, Édition 2026.
 */
export const YIR_BRAND = {
  /** The feature's display name. */
  name: "Last Call",
  /** One-line standfirst under the name. */
  tagline: "The year in bars",
  /** Short label for nav links and the masthead. */
  navLabel: "Last Call",
  /** Race-programme edition label, e.g. "Édition 2026" / "All-time edition". */
  edition: (label: string) =>
    /^\d{4}$/.test(label) ? `Édition ${label}` : "The all-time edition",
  /** The full title used for page titles and share cards. */
  title: (label: string) =>
    /^\d{4}$/.test(label) ? `Last Call ${label}` : "Last Call: All Time",
  /** Hashtag-ish footer line on share images. */
  shareFooter: "Tour de Alcoholism",
  /** Route the experience lives at. */
  route: "/year-in-review",
} as const;

/** The default year the experience opens on. */
export const YIR_DEFAULT_YEAR = 2026;
