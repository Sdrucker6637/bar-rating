"use client";

import type { CSSProperties, ReactNode } from "react";
import { YIR_BRAND } from "@/lib/yearInReview/brand";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  f1,
  f2,
  type Award,
  type Edition,
  type Retrospective,
} from "@/lib/yearInReview";
import { CATEGORY_AWARD_KEYS } from "@/lib/yearInReview/awards";
import {
  CAT_COLORS,
  CountUp,
  Lantern,
  RouteMap,
  ScoreHistogram,
  SeasonBars,
  ShareBar,
  StageProfile,
} from "./viz";
import type { ShareKind } from "./shareCards";

/* ------------------------------------------------------------------ tones */

export type Tone = "nuit" | "jaune" | "pois" | "rouge" | "vert" | "blanc" | "bleu" | "split";

export const TONE_INK: Record<Tone, { ink: string; sub: string; accent: string; light: boolean }> = {
  nuit: { ink: "#F1E8D6", sub: "#B7AB95", accent: "#F0C75A", light: false },
  jaune: { ink: "#1C140A", sub: "#5A4416", accent: "#8E2A1F", light: true },
  pois: { ink: "#1C140A", sub: "#6B5A44", accent: "#C8332C", light: true },
  rouge: { ink: "#F7E4DF", sub: "#E0B3AC", accent: "#FF9A88", light: false },
  vert: { ink: "#ECF3EC", sub: "#A9C4AF", accent: "#F0C75A", light: false },
  blanc: { ink: "#1C140A", sub: "#6B5A44", accent: "#A8453F", light: true },
  bleu: { ink: "#EAF0F4", sub: "#A8BBC9", accent: "#F0C75A", light: false },
  split: { ink: "#1C140A", sub: "#6B5A44", accent: "#C8332C", light: true },
};

export interface SlideCtx {
  retro: Retrospective;
  editions: Edition[];
  current: Edition;
  onEdition: (e: Edition) => void;
  onShare: (k: ShareKind) => void;
  onReplay: () => void;
  onClose: () => void;
  /** This screen's stage number in the running order (absent on intro/summary). */
  stage?: number;
}

export interface SlideDef {
  key: string;
  tone: Tone;
  render: (c: SlideCtx) => ReactNode;
  share?: ShareKind;
  shareLabel?: string;
  stage?: number;
}

const d = (ms: number): CSSProperties => ({ ["--d" as string]: `${ms}ms` }) as CSSProperties;
const ord = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const st = (c: SlideCtx) => (c.stage ? `Stage ${c.stage} · ` : "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ------------------------------------------------------------------ atoms */

function Kicker({ children, color, delay = 0 }: { children: ReactNode; color?: string; delay?: number }) {
  return (
    <div className="yir-kicker yir-r" style={{ ...d(delay), color }}>
      {children}
    </div>
  );
}

function Body({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`relative z-10 flex h-full flex-col px-6 pb-9 pt-[4.5rem] sm:px-8 ${className}`}>{children}</div>;
}

function Take({ children, color, delay = 0 }: { children: ReactNode; color: string; delay?: number }) {
  return (
    <p className="yir-r m-0 font-serif text-[1.05rem] italic leading-snug" style={{ ...d(delay), color }}>
      {children}
    </p>
  );
}

function ShareButton({ onClick, ink, label = "Share" }: { onClick: () => void; ink: string; label?: string }) {
  return (
    <button
      type="button"
      data-no-nav
      onClick={onClick}
      className="yir-cond inline-flex items-center gap-1.5 rounded-[3px] border px-3 py-1.5 text-[0.85rem] font-bold uppercase tracking-[0.12em] transition-opacity hover:opacity-80"
      style={{ borderColor: ink, color: ink }}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
        <polyline points="16 6 12 2 8 6" />
        <line x1="12" y1="2" x2="12" y2="15" />
      </svg>
      {label}
    </button>
  );
}

const STAR =
  "M0 -6 L-1.35 -1.85 L-5.71 -1.85 L-2.18 0.71 L-3.53 4.85 L0 2.29 L3.53 4.85 L2.18 0.71 L5.71 -1.85 L1.35 -1.85 Z";

function Ring({ size, color, opacity = 1, className = "", style }: { size: number; color: string; opacity?: number; className?: string; style?: CSSProperties }) {
  const r = size / 2;
  const sr = r - size * 0.07;
  const sc = Math.max(0.7, size / 110);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={className} style={style} aria-hidden="true">
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        return <path key={i} d={STAR} fill={color} fillOpacity={opacity} transform={`translate(${r + Math.cos(a) * sr} ${r + Math.sin(a) * sr}) scale(${sc})`} />;
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ slides */

function Intro({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const yearText = c.current.scope.kind === "year" ? String(c.current.scope.year) : "∞";
  return (
    <Body className="items-center justify-center text-center">
      <Kicker color={t.sub}>Tour de Alcoholism presents</Kicker>
      <div className="relative my-6 flex items-center justify-center" style={{ width: 210, height: 210 }}>
        <Ring size={210} color={t.accent} className="yir-spin-in absolute inset-0" style={d(150)} />
        <span className="yir-cond yir-slam text-[4.4rem] font-bold leading-none" style={{ ...d(500), color: t.ink }}>
          {yearText}
        </span>
      </div>
      <h1 className="yir-display yir-r m-0 text-[clamp(3.6rem,17vw,6.4rem)] font-semibold" style={{ ...d(800), color: t.ink }}>
        {YIR_BRAND.name}
      </h1>
      <div className="yir-r mt-3 font-serif text-[1.2rem] italic" style={{ ...d(1000), color: t.accent }}>
        {YIR_BRAND.tagline.toLowerCase()}
      </div>
      <div className="yir-kicker yir-r mt-2" style={{ ...d(1100), color: t.sub }}>
        {YIR_BRAND.edition(c.current.label)}
      </div>
      {c.editions.length > 1 && (
        <div data-no-nav className="yir-r mt-7 flex flex-wrap justify-center gap-2" style={d(1300)}>
          {c.editions.map((e) => {
            const on = e.label === c.current.label;
            return (
              <button
                key={e.label}
                type="button"
                onClick={() => c.onEdition(e)}
                aria-pressed={on}
                className="yir-cond rounded-[3px] border px-3 py-1.5 text-[0.95rem] font-bold uppercase tracking-[0.1em]"
                style={{ borderColor: on ? t.accent : "#3A2F28", background: on ? t.accent : "transparent", color: on ? "#1c140a" : t.ink }}
              >
                {e.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="yir-cond yir-f absolute bottom-10 left-0 right-0 text-[0.95rem] font-semibold uppercase tracking-[0.2em]" style={{ ...d(1800), color: t.sub }}>
        <span className="yir-glow inline-block">Tap to begin →</span>
      </div>
    </Body>
  );
}

function Damage({ c }: { c: SlideCtx }) {
  const t = TONE_INK.blanc;
  const T = c.retro.review.totals;
  const segs = [
    { n: T.ranked, label: "ranked", color: "#1C140A" },
    { n: T.disqualified, label: "disqualified", color: "#A8453F" },
    { n: T.incomplete, label: "half-scored", color: "#B7AB95" },
  ].filter((s) => s.n > 0);
  const quip =
    T.visited < 10
      ? "A modest tour. Your liver sends its regards."
      : T.visited < 25
        ? "Respectable. Concerning, but respectable."
        : "At this point it's less a hobby and more a lifestyle.";
  return (
    <Body>
      <Kicker color={t.accent}>{st(c)}The damage</Kicker>
      <div className="mt-auto">
        <div className="yir-cond yir-slam text-[clamp(10rem,52vw,15rem)] font-bold leading-[0.78] tracking-[-0.04em]" style={{ ...d(200), color: t.ink }}>
          <CountUp value={T.visited} delay={200} />
        </div>
        <div className="yir-display yir-r mt-3 text-[2.6rem] italic" style={{ ...d(600), color: t.ink }}>
          bars visited.
        </div>
        <div className="yir-r mt-7" style={d(900)}>
          <div className="flex h-3 w-full overflow-hidden rounded-[2px]">
            {segs.map((s, i) => (
              <div key={s.label} className="yir-grow-x h-full" style={{ ...d(1000 + i * 150), width: `${(s.n / T.visited) * 100}%`, background: s.color }} />
            ))}
          </div>
          <div className="yir-cond mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[1rem] font-semibold uppercase tracking-[0.08em]" style={{ color: t.sub }}>
            {segs.map((s) => (
              <span key={s.label}>
                <span style={{ color: s.color === "#B7AB95" ? t.sub : s.color }} className="font-bold">{s.n}</span> {s.label}
              </span>
            ))}
          </div>
        </div>
        {T.neighborhoods > 0 && (
          <div className="yir-r mt-6 font-serif text-[1.35rem] leading-snug" style={{ ...d(1300), color: t.ink }}>
            Across <b className="font-semibold">{plural(T.neighborhoods, "neighborhood")}</b>, at an average of{" "}
            <b className="font-semibold">{f2(T.avgScore)}</b>.
          </div>
        )}
        <div className="mt-4">
          <Take color={t.sub} delay={1600}>{quip}</Take>
        </div>
      </div>
    </Body>
  );
}

function Season({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const tl = c.retro.review.timeline;
  const year = c.retro.review.scope.kind === "year";
  const firstActive = tl.buckets.findIndex((b) => b.precise + b.approx > 0);
  const peak = tl.buckets.reduce((best, b, i) => (b.precise + b.approx > tl.buckets[best].precise + tl.buckets[best].approx ? i : best), 0);
  let headline: ReactNode;
  if (year && firstActive >= 3) {
    headline = (
      <>
        {firstActive} months of nothing.
        <br />
        <span style={{ color: t.accent }} className="italic">Then {new Date(2000, firstActive, 1).toLocaleString("en-US", { month: "long" })} happened.</span>
      </>
    );
  } else if (year) {
    headline = (
      <>
        <span style={{ color: t.accent }} className="italic">{new Date(2000, peak, 1).toLocaleString("en-US", { month: "long" })}</span> was the big one.
      </>
    );
  } else {
    headline = <>The years, in bars.</>;
  }
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}The season</Kicker>
      <h2 className="yir-display yir-r m-0 mt-4 text-[clamp(2.3rem,10vw,3.4rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        {headline}
      </h2>
      <div className="mt-auto">
        <SeasonBars t={tl} ink={t.ink} accent={t.accent} />
        {tl.approxCount > 0 && (
          <div className="yir-cond yir-f mt-3 flex items-center gap-2 text-[0.8rem] font-semibold uppercase tracking-[0.1em]" style={{ ...d(1400), color: t.sub }}>
            <span className="inline-block h-2.5 w-3.5" style={{ background: `repeating-linear-gradient(135deg, ${t.accent} 0 2px, transparent 2px 5px)`, boxShadow: `inset 0 0 0 1px ${t.accent}` }} />
            {tl.approxCount} logged before exact dates were kept
          </div>
        )}
        {tl.busiestNight && (
          <div className="yir-r mt-6 border-t pt-4" style={{ ...d(1600), borderColor: "rgba(241,232,214,0.15)" }}>
            <div className="yir-kicker" style={{ color: t.accent }}>Biggest night · {tl.busiestNight.label}</div>
            <div className="mt-1.5 font-serif text-[1.25rem] leading-snug" style={{ color: t.ink }}>
              {tl.busiestNight.bars.join(" → ")}
            </div>
            <div className="mt-1 font-serif text-[0.98rem] italic" style={{ color: t.sub }}>
              {tl.busiestNight.bars.length} bars logged in one night. Hydrate.
            </div>
          </div>
        )}
      </div>
    </Body>
  );
}

const NUMBER_QUIPS: [number, string][] = [
  [9, "Easily impressed, and proud of it."],
  [8, "Good, not great. A diplomat's number."],
  [7, "The most noncommittal number in the English language."],
  [6, "Fine. Everything's fine."],
  [5, "Dead centre. Switzerland would be proud."],
  [0, "Bleak. Truly bleak."],
];

function Numbers({ c }: { c: SlideCtx }) {
  const t = TONE_INK.vert;
  const h = c.retro.review.histogram;
  if (!h.favourite) return null;
  const quip = NUMBER_QUIPS.find(([min]) => h.favourite!.value >= min)?.[1] ?? "";
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}Your number</Kicker>
      <div className="mt-3 flex items-end gap-3">
        <div className="yir-cond yir-pop text-[clamp(9rem,46vw,13rem)] font-bold leading-[0.8]" style={{ ...d(250), color: t.accent }}>
          {f1(h.favourite.value)}
        </div>
        <div className="yir-cond yir-r pb-3 text-[2.4rem] font-bold" style={{ ...d(700), color: t.ink }}>
          ×{h.favourite.count}
        </div>
      </div>
      <p className="yir-r m-0 mt-3 font-serif text-[1.3rem] leading-snug" style={{ ...d(900), color: t.ink }}>
        You handed out {h.total} scores. {h.favourite.count} of them were a {f1(h.favourite.value)}.
      </p>
      <div className="mt-2">
        <Take color={t.sub} delay={1100}>{quip}</Take>
      </div>
      <div className="mt-auto">
        <ScoreHistogram h={h} ink={t.ink} accent={t.accent} />
        <div className="yir-cond yir-r mt-4 grid grid-cols-3 gap-3 text-[0.82rem] font-semibold uppercase tracking-[0.08em]" style={{ ...d(1300), color: t.sub }}>
          <div>
            <div className="text-[1.9rem] font-bold leading-none" style={{ color: t.ink }}>{h.tens}</div>
            perfect 10{h.tens === 1 ? "" : "s"}
          </div>
          <div>
            <div className="text-[1.9rem] font-bold leading-none" style={{ color: t.ink }}>{h.lowest ? f1(h.lowest.value) : "—"}</div>
            lowest given
          </div>
          <div>
            <div className="text-[1.9rem] font-bold leading-none" style={{ color: t.ink }}>{h.distinctUsed}/21</div>
            scores used
          </div>
        </div>
        {h.lowest && h.lowest.bars.length > 0 && (
          <div className="yir-f mt-2 font-serif text-[0.92rem] italic" style={{ ...d(1600), color: t.sub }}>
            That {f1(h.lowest.value)} went to {h.lowest.bars.slice(0, 2).join(" and ")}
            {h.lowest.bars.length > 2 ? ` and ${h.lowest.bars.length - 2} more` : ""}.
          </div>
        )}
      </div>
    </Body>
  );
}

function PersonalitySlide({ c }: { c: SlideCtx }) {
  const t = TONE_INK.pois;
  const p = c.retro.personality!;
  return (
    <Body className="justify-center">
      <div className="yir-paper yir-r rounded-[4px] px-6 pb-6 pt-7" style={d(100)}>
        <Kicker color={t.accent}>{st(c)}Your rating personality</Kicker>
        <div className="yir-r mt-4 font-serif text-[1.2rem] italic" style={{ ...d(400), color: t.sub }}>
          You are
        </div>
        <h2 className="yir-display yir-slam m-0 mt-1 text-[clamp(2.8rem,12.5vw,4.2rem)] font-semibold" style={{ ...d(700), color: t.ink }}>
          {p.title}
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {p.traits.map((tr, i) => (
            <span key={tr} className="yir-cond yir-pop rounded-[2px] border-2 px-2 py-0.5 text-[0.9rem] font-bold uppercase tracking-[0.1em]" style={{ ...d(1200 + i * 150), borderColor: t.accent, color: t.accent }}>
              {tr}
            </span>
          ))}
        </div>
        <div className="yir-r mt-5" style={d(1500)}>
          <div className="yir-kicker text-[0.7rem]" style={{ color: t.sub }}>The data</div>
          <p className="m-0 mt-1 text-[0.95rem] leading-snug" style={{ color: t.ink }}>{p.finding}</p>
        </div>
        <div className="yir-r mt-4" style={d(1700)}>
          <div className="yir-kicker text-[0.7rem]" style={{ color: t.sub }}>Our read</div>
          <p className="m-0 mt-1 font-serif text-[1.05rem] italic leading-snug" style={{ color: t.ink }}>{p.take}</p>
        </div>
        <div className="yir-f mt-5 flex items-center justify-between" style={d(1900)}>
          <span className="yir-cond text-[0.78rem] font-semibold uppercase tracking-[0.1em]" style={{ color: t.sub }}>
            Based on {plural(p.basis, "fully scored bar")}
          </span>
          <ShareButton ink={t.ink} onClick={() => c.onShare({ kind: "personality" })} />
        </div>
      </div>
    </Body>
  );
}

function Drivers({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const cats = c.retro.review.categories!;
  const gm = c.retro.review.grandMean ?? 0;
  const driver = [...cats].filter((x) => x.share !== null).sort((a, b) => b.share! - a.share!)[0];
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}What actually decides it</Kicker>
      <h2 className="yir-display yir-r m-0 mt-4 text-[clamp(2.3rem,10vw,3.3rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        <span className="italic" style={{ color: CAT_COLORS[driver.cat] }}>{CATEGORY_LABEL[driver.cat]}</span> does the deciding.
      </h2>
      <p className="yir-r m-0 mt-3 text-[0.95rem] leading-snug" style={{ ...d(350), color: t.sub }}>
        How much of the gap between your best and worst bars each category accounts for:
      </p>
      <div className="mt-5">
        <ShareBar cats={cats} />
      </div>
      <div className="mt-auto">
        <div className="yir-kicker yir-r mb-3" style={{ ...d(900), color: t.sub }}>Where you&apos;re generous</div>
        <div className="flex flex-col gap-2.5">
          {[...cats].sort((a, b) => b.mean - a.mean).map((x, i) => (
            <div key={x.cat} className="yir-r grid grid-cols-[4.6rem_1fr_3.4rem] items-center gap-3" style={d(1000 + i * 90)}>
              <span className="yir-cond text-[0.95rem] font-bold uppercase tracking-[0.08em]" style={{ color: t.ink }}>{CATEGORY_LABEL[x.cat]}</span>
              <div className="relative h-2.5 rounded-[1px] bg-[rgba(241,232,214,0.08)]">
                <div className="yir-grow-x h-full rounded-[1px]" style={{ ...d(1100 + i * 90), width: `${x.mean * 10}%`, background: CAT_COLORS[x.cat] }} />
                <div className="absolute -bottom-1 -top-1 w-px bg-[#F1E8D6]" style={{ left: `${gm * 10}%`, opacity: 0.5 }} />
              </div>
              <span className="yir-cond text-right text-[1rem] font-bold" style={{ color: x.deviation >= 0 ? t.ink : "#DC8C84" }}>
                {x.deviation >= 0 ? "+" : "−"}
                {Math.abs(x.deviation).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
        <div className="yir-cond yir-f mt-3 text-[0.78rem] font-semibold uppercase tracking-[0.1em]" style={{ ...d(1700), color: t.sub }}>
          Line = your overall average ({f2(gm)}) · {plural(c.retro.review.complete.length, "fully scored bar")}
        </div>
      </div>
    </Body>
  );
}

function Route({ c }: { c: SlideCtx }) {
  const t = TONE_INK.bleu;
  const r = c.retro.review;
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}The route</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.3rem,10vw,3.3rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        {r.totals.neighborhoods} neighborhoods, <span className="italic" style={{ color: t.accent }}>one liver.</span>
      </h2>
      <div className="my-auto min-h-0 flex-1 py-2" style={{ color: t.ink }}>
        <RouteMap points={r.mapPoints} accent={t.accent} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        {r.mostExplored && (
          <div className="yir-r" style={d(1900)}>
            <div className="yir-kicker text-[0.72rem]" style={{ color: t.sub }}>Home turf</div>
            <div className="mt-1 font-serif text-[1.3rem] font-semibold leading-tight" style={{ color: t.ink }}>{r.mostExplored.name}</div>
            <div className="yir-cond text-[0.95rem] font-semibold uppercase tracking-[0.06em]" style={{ color: t.sub }}>{plural(r.mostExplored.count, "bar")}</div>
          </div>
        )}
        {r.bestHood && (
          <div className="yir-r" style={d(2100)}>
            <div className="yir-kicker text-[0.72rem]" style={{ color: t.sub }}>Best average</div>
            <div className="mt-1 font-serif text-[1.3rem] font-semibold leading-tight" style={{ color: t.ink }}>{r.bestHood.name}</div>
            <div className="yir-cond text-[0.95rem] font-semibold uppercase tracking-[0.06em]" style={{ color: t.sub }}>
              {f2(r.bestHood.avg)} · {plural(r.bestHood.scoredCount, "ranked bar")}
            </div>
          </div>
        )}
      </div>
    </Body>
  );
}

function Insights({ c }: { c: SlideCtx }) {
  const t = TONE_INK.blanc;
  const list = c.retro.insights.slice(0, 4);
  return (
    <Body>
      <Kicker color={t.accent}>{st(c)}Things we noticed</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.4rem,11vw,3.5rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        The fine print.
      </h2>
      <ol className="m-0 mt-5 flex list-none flex-col gap-4 p-0">
        {list.map((ins, i) => (
          <li key={ins.key} className={`yir-r grid grid-cols-[2rem_1fr] gap-2 border-t pt-3 ${i >= 3 ? "[@media(max-height:760px)]:hidden" : ""}`} style={{ ...d(400 + i * 250), borderColor: "rgba(28,20,10,0.15)" }}>
            <span className="yir-cond text-[1.5rem] font-bold leading-none" style={{ color: t.accent }}>{i + 1}</span>
            <div>
              <p className="m-0 text-[0.98rem] font-medium leading-snug" style={{ color: t.ink }}>{ins.finding}</p>
              <p className="m-0 mt-1 font-serif text-[0.98rem] italic leading-snug" style={{ color: t.sub }}>
                <span className="yir-cond mr-1.5 text-[0.72rem] font-bold not-italic uppercase tracking-[0.14em]">Our take</span>
                {ins.take}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="yir-cond yir-f mt-auto pt-3 text-[0.7rem] font-semibold uppercase tracking-[0.1em]" style={{ ...d(1600), color: t.sub }}>
        Findings are computed from your scorecards. Takes are just us talking.
      </div>
    </Body>
  );
}

function CategoryWinners({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const awards = c.retro.awards.filter((a) => CATEGORY_AWARD_KEYS.has(a.key));
  const catOf: Record<string, string> = { best_atmosphere: "vibe", best_drinks: "drinks", best_food: "food", best_service: "service", best_bang: "value" };
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}Category winners</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.2rem,9.5vw,3.2rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        Best in class.
      </h2>
      <div className="mt-auto flex flex-col">
        {awards.map((a, i) => {
          const cat = catOf[a.key] as keyof typeof CAT_COLORS;
          return (
            <div key={a.key} className="relative overflow-hidden border-t py-2.5" style={{ borderColor: "rgba(241,232,214,0.12)" }}>
              <div className="yir-display yir-outline yir-wipe pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 text-[3.8rem] font-semibold leading-none opacity-[0.22]" style={{ ...d(300 + i * 160), color: CAT_COLORS[cat] }}>
                {CATEGORY_LABEL[cat as never]}
              </div>
              <div className="yir-r relative flex items-center gap-4" style={d(400 + i * 160)}>
                <div className="yir-cond w-[3.3rem] flex-shrink-0 text-[2.3rem] font-bold leading-none" style={{ color: CAT_COLORS[cat] }}>{a.stat.split(" ")[0]}</div>
                <div className="min-w-0">
                  <div className="yir-kicker text-[0.7rem]" style={{ color: CAT_COLORS[cat] }}>{a.title}</div>
                  <div className="truncate font-serif text-[1.35rem] font-semibold leading-tight" style={{ color: t.ink }}>{a.winner.bar.name}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Body>
  );
}

function MountainFlat({ c }: { c: SlideCtx }) {
  const peaky = c.retro.awards.find((a) => a.key === "most_polarizing")!;
  const flat = c.retro.awards.find((a) => a.key === "most_consistent")!;
  const ink = "#1C140A";
  const Half = ({ a, kicker, fill, delay }: { a: Award; kicker: string; fill: string; delay: number }) => (
    <div className="yir-r" style={d(delay)}>
      <div className="yir-kicker text-[0.72rem]" style={{ color: fill }}>{kicker}</div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <div className="font-serif text-[1.55rem] font-semibold leading-tight" style={{ color: ink }}>{a.winner.bar.name}</div>
        <div className="yir-cond flex-shrink-0 text-[1rem] font-bold uppercase" style={{ color: fill }}>{a.stat}</div>
      </div>
      <div className="mt-2">
        <StageProfile id={a.key} cats={a.winner.cats} ink={ink} fill={fill} height={118} delay={delay + 300} />
      </div>
      <p className="m-0 mt-1 font-serif text-[0.95rem] italic leading-snug" style={{ color: "#6B5A44" }}>{a.quip}</p>
    </div>
  );
  return (
    <div className="relative flex h-full flex-col">
      <div className="yir-tone-pois flex-1">
        <div className="flex h-full flex-col justify-end px-5 pb-3 pt-[4.2rem]">
          <div className="yir-paper rounded-[4px] px-4 py-3">
            <Half a={peaky} kicker={`${st(c)}${peaky.title}`} fill="#C8332C" delay={200} />
          </div>
        </div>
      </div>
      <div className="yir-tone-blanc flex-1">
        <div className="flex h-full flex-col justify-center px-6 pb-8 pt-3">
          <Half a={flat} kicker={flat.title} fill="#8C6D3E" delay={900} />
        </div>
      </div>
    </div>
  );
}

function Ceremony({ c }: { c: SlideCtx }) {
  const t = TONE_INK.bleu;
  const keys = ["hidden_gem", "most_underrated", "all_looks", "unexpected_favorite", "porcelain_prize"];
  const list = keys.map((k) => c.retro.awards.find((a) => a.key === k)).filter((a): a is Award => !!a);
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}The superlatives</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.2rem,9.5vw,3.2rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        And the award goes to…
      </h2>
      <div className="mt-auto flex flex-col gap-3">
        {list.map((a, i) => (
          <div key={a.key} className="yir-r flex items-start gap-3 border-l-2 pl-3" style={{ ...d(500 + i * 380), borderColor: t.accent }}>
            <div className="min-w-0 flex-1">
              <div className="yir-kicker text-[0.7rem]" style={{ color: t.accent }}>{a.title}</div>
              <div className="font-serif text-[1.3rem] font-semibold leading-tight" style={{ color: t.ink }}>{a.winner.bar.name}</div>
              <div className="yir-cond text-[0.88rem] font-semibold uppercase tracking-[0.06em]" style={{ color: t.sub }}>{a.stat}</div>
              <div className="mt-0.5 font-serif text-[0.9rem] italic leading-snug [@media(max-height:760px)]:hidden" style={{ color: t.sub }}>{a.quip}</div>
            </div>
            <button
              type="button"
              data-no-nav
              aria-label={`Share ${a.title}`}
              onClick={() => c.onShare({ kind: "award", key: a.key })}
              className="mt-1 flex-shrink-0 rounded-[3px] border p-1.5 opacity-70 transition-opacity hover:opacity-100"
              style={{ borderColor: t.sub, color: t.ink }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </Body>
  );
}

function Stewards({ c }: { c: SlideCtx }) {
  const t = TONE_INK.blanc;
  const dq = c.retro.review.disqualified;
  const shown = dq.slice(0, 5);
  return (
    <Body>
      <Kicker color={t.accent}>{st(c)}The stewards&apos; room</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.4rem,11vw,3.5rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        {dq.length} {dq.length === 1 ? "disqualification" : "disqualifications"}.
      </h2>
      <p className="yir-r m-0 mt-2 font-serif text-[1.05rem] italic" style={{ ...d(300), color: t.sub }}>
        The official rulings, as entered into the record:
      </p>
      <div className="mt-auto flex flex-col">
        {shown.map((s, i) => (
          <div key={s.bar.id} className="yir-r relative border-t py-3" style={{ ...d(500 + i * 280), borderColor: "rgba(28,20,10,0.18)" }}>
            <div className="font-serif text-[1.25rem] font-semibold leading-tight" style={{ color: t.ink }}>{s.bar.name}</div>
            <div className="mt-0.5 font-mono text-[0.85rem] leading-snug" style={{ color: t.sub }}>
              RULING: {s.bar.disqualifyReason?.trim() ? s.bar.disqualifyReason.trim() : "No reason given. The stewards don't explain themselves."}
            </div>
            <span className="yir-cond yir-pop absolute right-0 top-3 rotate-[-8deg] rounded-[2px] border-2 px-1.5 text-[0.75rem] font-bold uppercase tracking-[0.12em]" style={{ ...d(750 + i * 280), borderColor: t.accent, color: t.accent }}>
              DQ
            </span>
          </div>
        ))}
        {dq.length > shown.length && (
          <div className="yir-cond mt-1 text-[0.9rem] font-semibold uppercase tracking-[0.1em]" style={{ color: t.sub }}>+{dq.length - shown.length} more</div>
        )}
      </div>
    </Body>
  );
}

function LanterneRouge({ c }: { c: SlideCtx }) {
  const t = TONE_INK.rouge;
  const lr = c.retro.awards.find((a) => a.key === "lanterne_rouge")!;
  const bd = c.retro.awards.find((a) => a.key === "biggest_disappointment");
  const notes = String(lr.winner.bar.notes || "").trim();
  return (
    <Body>
      <div className="flex items-start justify-between">
        <div>
          <Kicker color={t.sub}>{st(c)}Lanterne rouge</Kicker>
          <div className="yir-r mt-2 font-serif text-[1.1rem] italic" style={{ ...d(200), color: t.sub }}>
            Last place, {ord(lr.winner.rank)} of {c.retro.review.ranked.length}
          </div>
        </div>
        <div className="yir-f -mt-4" style={d(300)}>
          <Lantern size={78} />
        </div>
      </div>
      <h2 className="yir-display yir-slam m-0 mt-4 text-[clamp(2.8rem,13vw,4.4rem)] font-semibold" style={{ ...d(600), color: t.ink }}>
        {lr.winner.bar.name}
      </h2>
      <div className="yir-cond yir-r mt-2 text-[3rem] font-bold leading-none" style={{ ...d(1000), color: t.accent }}>
        {f2(lr.winner.score)}
      </div>
      <div className="mt-3">
        <Take color={t.ink} delay={1300}>{notes ? `"${notes}"` : "Someone had to finish last. It was them."}</Take>
      </div>
      {bd && bd.winner.bar.id !== lr.winner.bar.id && (
        <div className="yir-r mt-auto border-t pt-4" style={{ ...d(1800), borderColor: "rgba(247,228,223,0.2)" }}>
          <div className="yir-kicker text-[0.72rem]" style={{ color: t.accent }}>Also: biggest disappointment</div>
          <div className="mt-1 font-serif text-[1.35rem] font-semibold leading-tight" style={{ color: t.ink }}>{bd.winner.bar.name}</div>
          <div className="yir-cond text-[0.95rem] font-semibold uppercase tracking-[0.06em]" style={{ color: t.sub }}>{bd.stat}</div>
          <p className="m-0 mt-1 font-serif text-[0.92rem] italic leading-snug" style={{ color: t.sub }}>{bd.quip}</p>
        </div>
      )}
    </Body>
  );
}

function PhotoFinish({ c }: { c: SlideCtx }) {
  const t = TONE_INK.blanc;
  const pf = c.retro.review.photoFinish!;
  const forTheWin = pf.a.rank === 1;
  return (
    <Body>
      <Kicker color={t.accent}>{st(c)}Photo finish</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.3rem,10vw,3.4rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        {forTheWin ? "It came down to this." : `The closest race: ${ord(pf.a.rank)} vs ${ord(pf.b.rank)}.`}
      </h2>
      <div className="relative my-auto py-4">
        {/* the finish line */}
        <div
          className="yir-wipe-up absolute bottom-0 top-0 w-3"
          style={{ ...d(300), right: "16%", background: "repeating-linear-gradient(0deg, #1C140A 0 10px, #F1E8D6 10px 20px)", boxShadow: "inset 0 0 0 1px #1C140A" }}
        />
        {[pf.a, pf.b].map((r, i) => (
          <div key={r.bar.id} className="yir-wipe relative mb-5 last:mb-0" style={d(600 + i * 250)}>
            <div className="yir-cond text-[0.9rem] font-bold uppercase tracking-[0.12em]" style={{ color: t.sub }}>{ord(r.rank)}</div>
            <div className="font-serif text-[clamp(1.7rem,7.5vw,2.3rem)] font-semibold leading-tight" style={{ color: t.ink, maxWidth: "70%" }}>{r.bar.name}</div>
            <div className="yir-cond text-[2.2rem] font-bold leading-none" style={{ color: i === 0 ? t.accent : t.ink }}>{f2(r.score)}</div>
          </div>
        ))}
      </div>
      <p className="yir-r m-0 font-serif text-[1.25rem] leading-snug" style={{ ...d(1300), color: t.ink }}>
        {pf.gap === 0 ? (
          <>
            A dead heat at <b>{f2(pf.a.score)}</b>.{" "}
            {pf.battleDecided ? "A Bar Battle settled it." : "Nobody's settled it yet. A Bar Battle awaits."}
          </>
        ) : (
          <>
            Separated by <b>{pf.gap.toFixed(2)}</b>. Basically a rounding error.
          </>
        )}
      </p>
    </Body>
  );
}

function Podium({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const r = c.retro.review.ranked;
  const top = r.slice(0, 3);
  const rest = r.slice(3, 5);
  const slots = [
    { i: 1, h: 58, color: "#C4C1C7", delay: 1400 },
    { i: 0, h: 82, color: "#F0C75A", delay: 2300 },
    { i: 2, h: 40, color: "#B57E52", delay: 600 },
  ];
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}Final classification</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.4rem,11vw,3.5rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        The podium.
      </h2>
      {rest.length > 0 && (
        <div className="mt-4 flex flex-col gap-1">
          {rest.map((x, i) => (
            <div key={x.bar.id} className="yir-r flex items-baseline gap-3" style={d(300 + i * 150)}>
              <span className="yir-cond w-6 text-[1.2rem] font-bold" style={{ color: t.sub }}>{x.rank}</span>
              <span className="flex-1 truncate font-serif text-[1.05rem]" style={{ color: t.ink }}>{x.bar.name}</span>
              <span className="yir-cond text-[1.1rem] font-bold" style={{ color: t.sub }}>{f2(x.score)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-auto grid grid-cols-3 items-end gap-2">
        {slots.map((s) => {
          const x = top[s.i];
          if (!x) return <div key={s.i} />;
          return (
            <div key={s.i} className="flex flex-col items-center">
              <div className="yir-r mb-2 line-clamp-3 text-center font-serif text-[clamp(0.95rem,4.2vw,1.2rem)] font-semibold leading-tight" style={{ ...d(s.delay + 500), color: t.ink }}>
                {x.bar.name}
              </div>
              <div className="yir-cond yir-r mb-1 text-[1.1rem] font-bold" style={{ ...d(s.delay + 600), color: s.color }}>{f2(x.score)}</div>
              <div className="yir-grow-y flex w-full items-start justify-center rounded-t-[3px] pt-2" style={{ ...d(s.delay), height: `${s.h * 2.4}px`, background: s.color }}>
                <span className="yir-cond text-[3.4rem] font-bold leading-none text-[#1c140a]">{s.i + 1}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex justify-center">
        <ShareButton ink={t.ink} label="Share the podium" onClick={() => c.onShare({ kind: "podium" })} />
      </div>
    </Body>
  );
}

function BarOfTheYear({ c }: { c: SlideCtx }) {
  const t = TONE_INK.jaune;
  const a = c.retro.awards.find((x) => x.key === "bar_of_the_year")!;
  const w = a.winner;
  const notes = String(w.bar.notes || "").trim();
  return (
    <Body>
      <div className="flex items-start justify-between">
        <Kicker color={t.accent}>Maillot jaune · Bar of the Year</Kicker>
      </div>
      <div className="relative mt-6 flex items-center justify-center self-start" style={{ width: 150, height: 150 }}>
        <Ring size={150} color={t.ink} className="yir-spin-in absolute inset-0" style={d(200)} />
        <span className="yir-cond yir-pop text-[3rem] font-bold leading-none" style={{ ...d(900), color: t.ink }}>{f2(w.score)}</span>
      </div>
      <h2 className="yir-display yir-slam m-0 mt-5 text-[clamp(3rem,14vw,4.8rem)] font-semibold" style={{ ...d(1300), color: t.ink }}>
        {w.bar.name}
      </h2>
      {w.hood && (
        <div className="yir-cond yir-r mt-2 text-[1rem] font-bold uppercase tracking-[0.14em]" style={{ ...d(1600), color: t.sub }}>{w.hood.name}</div>
      )}
      <div className="mt-auto">
        {CATEGORIES.every((k) => w.cats[k] !== null) && (
          <div className="yir-r" style={d(1800)}>
            <StageProfile id="boty" cats={w.cats} ink={t.ink} fill="#1C140A" height={104} delay={1900} />
          </div>
        )}
        <div className="mt-2">
          <Take color={t.ink} delay={2300}>{notes ? `"${notes}"` : a.quip}</Take>
        </div>
        <div className="yir-f mt-4" style={d(2500)}>
          <ShareButton ink={t.ink} onClick={() => c.onShare({ kind: "award", key: "bar_of_the_year" })} />
        </div>
      </div>
    </Body>
  );
}

function SideQuests({ c }: { c: SlideCtx }) {
  const t = TONE_INK.vert;
  const T = c.retro.review.totals;
  const rows: { big: number; label: string; sub: string }[] = [];
  if (T.wishlistOpen > 0)
    rows.push({
      big: T.wishlistOpen,
      label: "bars on the someday list",
      sub: T.wishlistConverted > 0 ? `${T.wishlistConverted} someday${T.wishlistConverted === 1 ? "" : "s"} actually arrived.` : "Someday never came.",
    });
  if (T.battles > 0)
    rows.push({ big: T.battles, label: T.battles === 1 ? "Bar Battle fought" : "Bar Battles fought", sub: `${plural(T.tiesDecided, "tie")} on the board settled by sword.` });
  if (T.badges > 0) rows.push({ big: T.badges, label: T.badges === 1 ? "badge unlocked" : "badges unlocked", sub: "For excellence in questionable decisions." });
  return (
    <Body>
      <Kicker color={t.sub}>{st(c)}Side quests</Kicker>
      <h2 className="yir-display yir-r m-0 mt-3 text-[clamp(2.4rem,11vw,3.5rem)] font-semibold" style={{ ...d(150), color: t.ink }}>
        Meanwhile…
      </h2>
      <div className="mt-auto flex flex-col gap-6">
        {rows.map((r, i) => (
          <div key={r.label} className={`yir-r ${i % 2 ? "self-end text-right" : ""}`} style={d(400 + i * 350)}>
            <div className="yir-cond text-[clamp(4.5rem,22vw,6.5rem)] font-bold leading-[0.85]" style={{ color: i === 0 ? t.accent : t.ink }}>
              <CountUp value={r.big} delay={400 + i * 350} />
            </div>
            <div className="font-serif text-[1.3rem] font-semibold leading-tight" style={{ color: t.ink }}>{r.label}</div>
            <div className="font-serif text-[0.98rem] italic" style={{ color: t.sub }}>{r.sub}</div>
          </div>
        ))}
      </div>
    </Body>
  );
}

function Summary({ c }: { c: SlideCtx }) {
  const t = TONE_INK.nuit;
  const { review, personality, awards } = c.retro;
  const boty = awards.find((a) => a.key === "bar_of_the_year");
  const lr = awards.find((a) => a.key === "lanterne_rouge");
  const line = (label: string, value: string, delay: number) => (
    <div className="yir-f flex items-baseline gap-2" style={d(delay)}>
      <span className="flex-shrink-0">{label}</span>
      <span className="min-w-[1rem] flex-1 overflow-hidden whitespace-nowrap opacity-40">{"·".repeat(60)}</span>
      <span className="flex-shrink-0 text-right">{value}</span>
    </div>
  );
  const tabNo = review.scope.kind === "year" ? review.scope.year : "∞";
  return (
    <Body className="pt-16">
      <h2 className="yir-display yir-r m-0 text-[clamp(2.3rem,10vw,3.2rem)] font-semibold" style={{ ...d(100), color: t.ink }}>
        That&apos;s <span className="italic" style={{ color: t.accent }}>{YIR_BRAND.name.toLowerCase()}.</span>
      </h2>
      <div className="tda-receipt yir-wipe-up mt-4 rounded-t-[3px] bg-[#1a1613] px-4 py-4 font-mono text-[0.8rem] leading-[1.7] text-[#D8CEBC] shadow-[0_20px_40px_rgba(0,0,0,0.5)]" style={d(300)}>
        <div className="text-center text-[0.72rem] uppercase tracking-[0.2em] text-[#978B78]">Tour de Alcoholism · Tab #{tabNo}</div>
        <div className="my-2 border-t border-dashed border-[#3A2F28]" />
        {line("Bars visited", String(review.totals.visited), 600)}
        {line("Neighborhoods", String(review.totals.neighborhoods), 700)}
        {line("Average score", f2(review.totals.avgScore), 800)}
        {line("Perfect 10s", String(review.histogram.tens), 900)}
        {line("Disqualified", String(review.totals.disqualified), 1000)}
        <div className="my-2 border-t border-dashed border-[#3A2F28]" />
        {boty && line("Bar of the Year", boty.winner.bar.name, 1100)}
        {lr && line("Lanterne Rouge", lr.winner.bar.name, 1200)}
        {personality && line("Personality", personality.title.replace(/^The /, ""), 1300)}
        <div className="my-2 border-t border-dashed border-[#3A2F28]" />
        <div className="yir-f flex justify-between font-semibold text-[#F1E8D6]" style={d(1500)}>
          <span>TOTAL</span>
          <span>one hell of a year</span>
        </div>
      </div>
      <div data-no-nav className="mt-auto flex flex-col gap-2.5 pt-5">
        <button
          type="button"
          onClick={() => c.onShare({ kind: "summary" })}
          className="yir-cond w-full rounded-[3px] bg-[#F0C75A] px-4 py-3 text-[1.1rem] font-bold uppercase tracking-[0.12em] text-[#1c140a] transition-transform active:translate-y-px"
        >
          Share my year
        </button>
        <div className="flex gap-2.5">
          <button type="button" onClick={c.onReplay} className="yir-cond flex-1 rounded-[3px] border border-[#3A2F28] px-3 py-2.5 text-[0.95rem] font-bold uppercase tracking-[0.1em] text-[#F1E8D6] hover:border-[#C9A26A]">
            ↺ Replay
          </button>
          <button type="button" onClick={c.onClose} className="yir-cond flex-1 rounded-[3px] border border-[#3A2F28] px-3 py-2.5 text-[0.95rem] font-bold uppercase tracking-[0.1em] text-[#F1E8D6] hover:border-[#C9A26A]">
            Back to the bars
          </button>
        </div>
        {c.editions.length > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="yir-cond text-[0.8rem] font-semibold uppercase tracking-[0.12em] text-[#978B78]">Other editions:</span>
            {c.editions
              .filter((e) => e.label !== c.current.label)
              .map((e) => (
                <button key={e.label} type="button" onClick={() => c.onEdition(e)} className="yir-cond text-[0.9rem] font-bold uppercase tracking-[0.1em] text-[#D6B47C] underline underline-offset-4">
                  {e.label}
                </button>
              ))}
          </div>
        )}
      </div>
    </Body>
  );
}

/* ------------------------------------------------------------------ sequence */

/** The running order. Each screen appears only when the data behind it
 *  exists — a thin year simply gets a shorter show. */
export function buildSlides(retro: Retrospective): SlideDef[] {
  const { review, awards, personality, insights } = retro;
  const has = (k: string) => awards.some((a) => a.key === k);
  const s: SlideDef[] = [];
  s.push({ key: "intro", tone: "nuit", render: (c) => <Intro c={c} /> });
  if (review.totals.visited > 0) s.push({ key: "damage", tone: "blanc", render: (c) => <Damage c={c} /> });
  if (review.timeline.buckets.some((b) => b.precise + b.approx > 0))
    s.push({ key: "season", tone: "nuit", render: (c) => <Season c={c} /> });
  if (review.histogram.total >= 10) s.push({ key: "numbers", tone: "vert", render: (c) => <Numbers c={c} /> });
  if (personality) s.push({ key: "personality", tone: "pois", render: (c) => <PersonalitySlide c={c} />, share: { kind: "personality" } });
  if (review.categories?.some((c) => c.share !== null)) s.push({ key: "drivers", tone: "nuit", render: (c) => <Drivers c={c} /> });
  if (review.mapPoints.length >= 3) s.push({ key: "route", tone: "bleu", render: (c) => <Route c={c} /> });
  if (insights.length >= 2) s.push({ key: "insights", tone: "blanc", render: (c) => <Insights c={c} /> });
  if (awards.filter((a) => CATEGORY_AWARD_KEYS.has(a.key)).length >= 3)
    s.push({ key: "categories", tone: "nuit", render: (c) => <CategoryWinners c={c} /> });
  if (has("most_polarizing") && has("most_consistent")) s.push({ key: "mountain", tone: "split", render: (c) => <MountainFlat c={c} /> });
  if (["hidden_gem", "most_underrated", "all_looks", "unexpected_favorite", "porcelain_prize"].filter(has).length >= 2)
    s.push({ key: "ceremony", tone: "bleu", render: (c) => <Ceremony c={c} /> });
  if (review.disqualified.length > 0) s.push({ key: "stewards", tone: "blanc", render: (c) => <Stewards c={c} /> });
  if (has("lanterne_rouge")) s.push({ key: "lanterne", tone: "rouge", render: (c) => <LanterneRouge c={c} />, share: { kind: "award", key: "lanterne_rouge" } });
  if (review.photoFinish) s.push({ key: "photo", tone: "blanc", render: (c) => <PhotoFinish c={c} /> });
  if (review.ranked.length >= 3) s.push({ key: "podium", tone: "nuit", render: (c) => <Podium c={c} />, share: { kind: "podium" } });
  if (has("bar_of_the_year")) s.push({ key: "boty", tone: "jaune", render: (c) => <BarOfTheYear c={c} />, share: { kind: "award", key: "bar_of_the_year" } });
  if (review.totals.wishlistOpen + review.totals.battles + review.totals.badges > 0)
    s.push({ key: "quests", tone: "vert", render: (c) => <SideQuests c={c} /> });
  s.push({ key: "summary", tone: "nuit", render: (c) => <Summary c={c} />, share: { kind: "summary" } });

  // Number the stages in the order they actually appear.
  let n = 0;
  return s.map((slide) => {
    if (slide.key === "intro" || slide.key === "summary") return slide;
    n++;
    return { ...slide, stage: n };
  });
}
