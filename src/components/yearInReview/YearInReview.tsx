"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTour } from "@/lib/tour-context";
import { YIR_BRAND, YIR_DEFAULT_YEAR } from "@/lib/yearInReview/brand";
import { availableEditions, buildRetrospective, type Edition } from "@/lib/yearInReview";
import BrandMark from "../BrandMark";
import { buildSlides, TONE_INK, type SlideCtx } from "./slides";
import ShareSheet from "./ShareSheet";
import type { ShareKind } from "./shareCards";

/**
 * The annual retrospective: a full-screen, story-style sequence of screens
 * computed live from the shared document (no writes, no stored copies).
 *
 * Navigation: tap the right side / swipe left / → to advance; tap the left
 * side / swipe right / ← to go back; Esc closes. Anything marked
 * `data-no-nav` (buttons, the share sheet) is exempt from tap navigation.
 */
/** Rendered into document.body: the app shell's page wrapper animates its
 *  opacity, which makes it a stacking context the mobile tab bar would
 *  otherwise paint over. */
function portal(node: ReactNode) {
  return typeof document === "undefined" ? null : createPortal(node, document.body);
}

export default function YearInReview() {
  const { bars, rankingBattles, achievementUnlocks, foodMode } = useTour();
  const router = useRouter();

  const editions = useMemo(() => availableEditions(bars || []), [bars]);
  const [editionLabel, setEditionLabel] = useState<string | null>(null);
  const current: Edition | null = useMemo(() => {
    if (!editions.length) return null;
    return (
      editions.find((e) => e.label === editionLabel) ??
      editions.find((e) => e.scope.kind === "year" && e.scope.year === YIR_DEFAULT_YEAR) ??
      editions[0]
    );
  }, [editions, editionLabel]);

  const retro = useMemo(
    () =>
      current
        ? buildRetrospective({
            bars: bars || [],
            battles: rankingBattles || [],
            unlocks: achievementUnlocks || [],
            scope: current.scope,
            foodMode,
          })
        : null,
    [bars, rankingBattles, achievementUnlocks, foodMode, current],
  );
  const slides = useMemo(() => (retro ? buildSlides(retro) : []), [retro]);

  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [run, setRun] = useState(0); // bumps on replay so animations restart
  const [share, setShare] = useState<ShareKind | null>(null);

  useEffect(() => {
    if (index > slides.length - 1) setIndex(Math.max(0, slides.length - 1));
  }, [slides.length, index]);

  useEffect(() => {
    document.title = retro ? `${YIR_BRAND.title(retro.review.label)} · Tour de Alcoholism` : `${YIR_BRAND.name} · Tour de Alcoholism`;
    return () => {
      document.title = "Tour de Alcoholism";
    };
  }, [retro]);

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => {
        const n = Math.min(slides.length - 1, Math.max(0, i + delta));
        if (n !== i) setDir(delta > 0 ? "next" : "prev");
        return n;
      });
    },
    [slides.length],
  );

  const close = useCallback(() => {
    router.push("/leaderboard");
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (share) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close, share]);

  // ---- tap & swipe
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-no-nav]")) {
      start.current = null;
      return;
    }
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || share) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - s.t < 500) {
      const rect = e.currentTarget.getBoundingClientRect();
      go(e.clientX - rect.left < rect.width * 0.3 ? -1 : 1);
    }
  };

  const ctxBase = retro && current
    ? {
        retro,
        editions,
        current,
        onEdition: (e: Edition) => {
          setEditionLabel(e.label);
          setIndex(0);
          setDir("next");
          setRun((r) => r + 1);
        },
        onShare: (k: ShareKind) => setShare(k),
        onReplay: () => {
          setIndex(0);
          setDir("next");
          setRun((r) => r + 1);
        },
        onClose: close,
      }
    : null;

  // ---- empty state: not enough bars for any edition yet
  if (!retro || !ctxBase || !slides.length) {
    return portal(
      <div className="yir fixed inset-0 z-[60] flex items-center justify-center bg-[#0b0908] p-6">
        <div className="yir-frame yir-tone-nuit flex w-full max-w-[440px] flex-col items-center px-8 py-14 text-center">
          <BrandMark size={64} />
          <h1 className="yir-display m-0 mt-6 text-[3rem] font-semibold">{YIR_BRAND.name}</h1>
          <p className="mt-3 font-serif text-[1.15rem] italic text-[#B7AB95]">
            Not enough bars for a retrospective yet. Rate at least three and come back. We&apos;ll keep the lights on.
          </p>
          <Link href="/leaderboard" className="yir-cond mt-8 rounded-[3px] bg-[#F0C75A] px-5 py-3 text-[1rem] font-bold uppercase tracking-[0.12em] text-[#1c140a]">
            Back to the bars
          </Link>
        </div>
      </div>
    );
  }

  const slide = slides[Math.min(index, slides.length - 1)];
  const tone = TONE_INK[slide.tone];
  const ctx: SlideCtx = { ...ctxBase, stage: slide.stage };
  const chrome = tone.light ? "#1C140A" : "#F1E8D6";

  return portal(
    <div className="yir fixed inset-0 z-[60] flex items-center justify-center bg-[#0b0908] sm:p-6">
      {/* desktop prev/next */}
      <button
        type="button"
        aria-label="Previous screen"
        onClick={() => go(-1)}
        disabled={index === 0}
        className="mr-6 hidden h-12 w-12 items-center justify-center rounded-full border border-[#3A2F28] text-[#F1E8D6] transition-opacity hover:border-[#C9A26A] disabled:opacity-20 sm:flex"
      >
        ←
      </button>

      <div
        className={`yir-frame yir-tone-${slide.tone === "split" ? "blanc" : slide.tone} h-[100dvh] w-full select-none sm:h-[min(880px,calc(100dvh-48px))] sm:w-auto sm:aspect-[9/16]`}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${YIR_BRAND.title(retro.review.label)}, screen ${index + 1} of ${slides.length}`}
      >
        {/* progress */}
        <div className="absolute left-0 right-0 top-0 z-30 px-3" style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)" }}>
          <div className="flex gap-1">
            {slides.map((s, i) => (
              <div key={s.key} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: tone.light ? "rgba(28,20,10,0.18)" : "rgba(241,232,214,0.2)" }}>
                <div
                  key={`${run}-${i <= index}`}
                  className={`h-full origin-left ${i === index ? "yir-grow-x" : ""}`}
                  style={{ background: chrome, transform: i <= index ? "none" : "scaleX(0)", ["--d" as string]: "0ms" }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-between" data-no-nav>
            <div className="yir-cond flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-[0.16em]" style={{ color: chrome, opacity: 0.85 }}>
              <BrandMark size={20} />
              {YIR_BRAND.title(retro.review.label)}
            </div>
            <div className="flex items-center gap-1">
              {slide.share && (
                <button
                  type="button"
                  aria-label="Share this screen"
                  onClick={() => setShare(slide.share!)}
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-opacity hover:opacity-70"
                  style={{ color: chrome }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <polyline points="16 6 12 2 8 6" />
                    <line x1="12" y1="2" x2="12" y2="15" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                aria-label={`Close ${YIR_BRAND.name}`}
                onClick={close}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[1.4rem] leading-none transition-opacity hover:opacity-70"
                style={{ color: chrome }}
              >
                ×
              </button>
            </div>
          </div>
        </div>

        {/* the screen */}
        <div key={`${run}-${slide.key}-${retro.review.label}`} className={`absolute inset-0 ${dir === "next" ? "yir-enter-next" : "yir-enter-prev"}`}>
          {slide.render(ctx)}
        </div>

        {share && <ShareSheet retro={retro} kind={share} onClose={() => setShare(null)} />}
        <span className="sr-only" aria-live="polite">
          Screen {index + 1} of {slides.length}
        </span>
      </div>

      <button
        type="button"
        aria-label="Next screen"
        onClick={() => go(1)}
        disabled={index === slides.length - 1}
        className="ml-6 hidden h-12 w-12 items-center justify-center rounded-full border border-[#3A2F28] text-[#F1E8D6] transition-opacity hover:border-[#C9A26A] disabled:opacity-20 sm:flex"
      >
        →
      </button>
    </div>
  );
}
