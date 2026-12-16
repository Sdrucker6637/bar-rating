"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useTour } from "@/lib/tour-context";
import { YIR_BRAND, YIR_DEFAULT_YEAR } from "@/lib/yearInReview/brand";
import { availableEditions } from "@/lib/yearInReview";

/** The way in from the Leaderboard: a slim maillot-yellow ticket that only
 *  appears once there's enough data for an edition. */
export default function YearInReviewTeaser() {
  const { bars } = useTour();
  const edition = useMemo(() => {
    const eds = availableEditions(bars || []);
    return eds.find((e) => e.scope.kind === "year" && e.scope.year === YIR_DEFAULT_YEAR) ?? eds[0] ?? null;
  }, [bars]);
  if (!edition) return null;
  return (
    <Link
      href={YIR_BRAND.route}
      className="group mb-8 flex items-center gap-4 overflow-hidden rounded-[4px] border border-[#8C6D3E] bg-[#F0C75A] px-4 py-3.5 text-[#1C140A] shadow-lift transition-transform hover:-translate-y-px sm:px-5"
    >
      <span
        aria-hidden="true"
        className="hidden h-11 w-11 flex-shrink-0 rounded-full sm:block"
        style={{ background: "radial-gradient(circle, #C8332C 0 4px, transparent 4.5px) 0 0 / 12px 12px, #F4ECDD", boxShadow: "inset 0 0 0 2px #1C140A" }}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-cond text-[0.78rem] font-bold uppercase tracking-[0.18em] opacity-75">
          {YIR_BRAND.edition(edition.label)} · now showing
        </span>
        <span className="block font-serif text-[1.35rem] font-semibold leading-tight">
          {YIR_BRAND.title(edition.label)}: <span className="italic font-normal">{YIR_BRAND.tagline.toLowerCase()}</span>
        </span>
      </span>
      <span className="font-cond text-[1.6rem] font-bold transition-transform group-hover:translate-x-1" aria-hidden="true">
        →
      </span>
    </Link>
  );
}
