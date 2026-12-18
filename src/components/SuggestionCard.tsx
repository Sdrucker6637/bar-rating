"use client";

import type { PlaceResult } from "@/lib/types";
import {
  confidenceLabel,
  formatLabel,
  type ActivityEvidence,
  type ActivityMatch,
  type EvidenceSource,
} from "@/lib/activities";
import { displayDescription, priceLevelSymbol } from "@/lib/parse";
import {
  linkBtnCls,
  tagCls,
  wishlistBtnCls,
  visitedBtnCls,
  replaceBtnCls,
} from "@/lib/ui";
import Icon from "./Icon";

const SOURCE_NAME: Record<EvidenceSource, string> = {
  type: "Google listing",
  structured: "Google listing",
  name: "venue name",
  summary: "Google's summary",
  review: "a Google review",
  notes: "your notes",
};

function EvidenceLine({ e }: { e: ActivityEvidence }) {
  if (e.source === "review" || e.source === "summary" || e.source === "notes") {
    const who =
      e.source === "review"
        ? `${e.attribution ? e.attribution + ", " : ""}Google review${e.recency ? ", " + e.recency : ""}`
        : e.source === "summary"
          ? "Google summary"
          : "your notes";
    return (
      <div className="mt-1 text-[0.84rem] leading-snug text-mist">
        <span className="font-serif italic">“{e.detail}”</span>{" "}
        <span className="whitespace-nowrap text-[0.78rem] text-dim">— {who}</span>
      </div>
    );
  }
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[0.84rem] leading-snug text-mist">
      <Icon name="check" size={12} className="flex-shrink-0 text-greenLight" />
      {e.detail}
    </div>
  );
}

/** Activities Mode: the reason a result is on screen — the activity, how it
 *  shows up there (dedicated venue / on site / recurring / one-off), how
 *  sure we are, any stated schedule, and the real evidence behind it, with
 *  review dates. Weak, stale, or contradicted matches say so plainly. */
export function ActivityReason({
  match,
  also,
}: {
  match: ActivityMatch;
  also?: ActivityMatch[];
}) {
  const warningLine = match.warning && (
    <div className="mt-1 flex items-start gap-1.5 text-[0.8rem] italic leading-snug text-creamSoft">
      <Icon name="xCircle" size={12} className="mt-[3px] flex-shrink-0 text-red" />
      {match.warning} — check before you go.
    </div>
  );
  if (!match.confirmed) {
    return (
      <div className="mt-3 border-l-2 border-line2 pl-3">
        <div className="font-cond text-[0.92rem] font-semibold uppercase tracking-[0.07em] text-mute">
          {match.label} <span className="text-dim">· Unconfirmed</span>
        </div>
        {warningLine || (
          <div className="mt-0.5 text-[0.82rem] italic leading-snug text-dim">
            {match.staleNote
              ? `${match.staleNote}.`
              : `Google matched the search, but nothing current in its listing or reviews mentions ${match.label.toLowerCase()}.`}{" "}
            Check before you go.
          </div>
        )}
      </div>
    );
  }
  const kind = formatLabel(match);
  const strong = match.confidence === "high" || match.confidence === "medium";
  return (
    <div
      className={`mt-3 border-l-2 pl-3 ${strong ? "border-brass/70" : "border-line2"}`}
    >
      <div
        className={`flex flex-wrap items-baseline gap-x-2 font-cond text-[0.95rem] font-semibold uppercase tracking-[0.07em] ${strong ? "text-gold" : "text-mist"}`}
      >
        {match.label}
        <span className="font-sans text-[0.78rem] font-medium normal-case tracking-normal text-mute">
          {kind ? `· ${kind} ` : ""}· {confidenceLabel(match)}
        </span>
      </div>
      {match.schedule ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[0.86rem] text-creamSoft">
          <Icon name="clock" size={12} className="text-gold" />
          {match.schedule}
          {match.scheduleSource && (
            <span className="text-[0.78rem] text-dim">
              · per {SOURCE_NAME[match.scheduleSource]}
              {match.scheduleRecency ? `, ${match.scheduleRecency}` : ""}
            </span>
          )}
        </div>
      ) : (
        !match.warning &&
        (match.format === "event" || match.format === "one_time") && (
          <div className="mt-1 text-[0.8rem] italic text-dim">
            {match.format === "one_time"
              ? "Only mentioned as a one-off — may not be a regular thing."
              : "No regular schedule listed — check before you go."}
          </div>
        )
      )}
      {warningLine}
      {match.evidence.map((e, i) => (
        <EvidenceLine key={i} e={e} />
      ))}
      {also && also.length > 0 && (
        <div className="mt-1.5 text-[0.8rem] text-mute">
          Also here:{" "}
          {also
            .map((m) => {
              const k = formatLabel(m);
              return k ? `${m.label} (${k.toLowerCase()})` : m.label;
            })
            .join(" · ")}
        </div>
      )}
    </div>
  );
}

interface SuggestionCardProps {
  s: PlaceResult;
  isEnriching: boolean;
  isFailed?: boolean;
  onWishlist: () => void;
  onVisited: () => void;
  showCrawlActions?: boolean;
  onReplace?: () => void;
  replacing?: boolean;
}

/** A discovery result as a short guide entry: name, a line of particulars
 *  (neighborhood · price · rating), menu-style tags, and the write-up. */
export default function SuggestionCard({
  s,
  isEnriching,
  isFailed,
  onWishlist,
  onVisited,
  showCrawlActions,
  onReplace,
  replacing,
}: SuggestionCardProps) {
  const desc = displayDescription(s.description);
  const price = priceLevelSymbol(s.priceLevel);
  const rating = typeof s.rating === "number" && s.rating > 0 ? s.rating : null;

  return (
    <div className="flex flex-col rounded-[4px] border border-line bg-panel p-4 transition-colors hover:border-line2 sm:p-5">
      <div className="font-serif text-[1.22rem] font-semibold leading-tight text-cream">
        {s.name}
      </div>
      {(s.neighborhood || price || rating) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[0.84rem] text-mute">
          {s.neighborhood && <span>{s.neighborhood}</span>}
          {price && (
            <>
              {s.neighborhood && <span aria-hidden="true" className="text-dim">·</span>}
              <span className="text-mist" title="Google Places price level">
                {price}
              </span>
            </>
          )}
          {rating && (
            <>
              {(s.neighborhood || price) && (
                <span aria-hidden="true" className="text-dim">·</span>
              )}
              <span
                className="tda-num inline-flex items-center gap-1 text-mist"
                title="Google Places rating"
              >
                <span aria-hidden="true" className="text-gold">
                  ★
                </span>
                {rating.toFixed(1)}
              </span>
            </>
          )}
        </div>
      )}
      {s.activityMatch && (
        <ActivityReason match={s.activityMatch} also={s.alsoOffers} />
      )}
      {s.tags && s.tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-x-2">
          {s.tags.map((t) => (
            <span key={t} className={tagCls}>
              {t}
            </span>
          ))}
        </div>
      ) : (
        isEnriching && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="inline-block h-3 w-14 animate-[tda-pulse_1.4s_ease-in-out_infinite] rounded-[2px] bg-skeleton"
              />
            ))}
          </div>
        )
      )}
      {desc ? (
        <div className="mt-2.5 text-[0.9rem] leading-[1.5] text-mist">{desc}</div>
      ) : isEnriching ? (
        <div className="mt-2.5 animate-[tda-pulse_1.4s_ease-in-out_infinite] text-[0.88rem] italic text-dim">
          finding details…
        </div>
      ) : isFailed ? (
        <div className="mt-2.5 text-[0.84rem] italic text-dim">
          details unavailable
        </div>
      ) : (
        s.address && (
          <div className="mt-2.5 text-[0.9rem] leading-[1.5] text-mist">
            {s.address}
          </div>
        )
      )}
      {s.happyHour && (
        <div className="mt-2.5 flex items-center gap-2 text-[0.88rem] leading-[1.4] text-creamSoft">
          <Icon name="clock" size={13} className="text-gold" />
          {s.happyHour}
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <button className={wishlistBtnCls} onClick={onWishlist}>
          + Wishlist
        </button>
        <button className={visitedBtnCls} onClick={onVisited}>
          I visited
        </button>
        {s.mapsLink && (
          <a className={linkBtnCls} href={s.mapsLink} target="_blank" rel="noreferrer">
            <Icon name="external" size={13} /> Map
          </a>
        )}
        {showCrawlActions && onReplace && (
          <button className={replaceBtnCls} disabled={replacing} onClick={onReplace}>
            {replacing ? (
              "Finding…"
            ) : (
              <>
                <Icon name="refresh" size={12} /> Replace
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
