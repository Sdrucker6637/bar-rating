"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { haversineMeters } from "@/lib/scoring";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  f1,
  type Category,
  type CategoryStat,
  type Histogram,
  type MapPoint,
  type Timeline,
} from "@/lib/yearInReview";

/* Data visualizations for the year in review. All hand-rolled SVG — no
 * charting dependency — and each built around one idea rather than a
 * generic axis-and-gridline chart. */

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` }) as React.CSSProperties;

/** Counts a number up from 0 when mounted. */
export function useCountUp(target: number, duration = 1400, delay = 0): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setV(target);
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, Math.max(0, (t - start - delay) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      setV(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return v;
}

export function CountUp({
  value,
  decimals = 0,
  duration,
  delay,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  delay?: number;
}) {
  const v = useCountUp(value, duration, delay);
  return <>{v.toFixed(decimals)}</>;
}

// ------------------------------------------------------------ stage profile

/** A bar's five category scores drawn as a Tour stage elevation profile:
 *  peaks are strengths, valleys are crimes. */
export function StageProfile({
  cats,
  ink = "#1c140a",
  fill = "#c8332c",
  height = 120,
  delay = 0,
  id,
}: {
  cats: Record<Category, number | null>;
  ink?: string;
  fill?: string;
  height?: number;
  delay?: number;
  id: string;
}) {
  const W = 300;
  const H = height;
  const top = 22;
  const base = H - 22;
  const xs = CATEGORIES.map((_, i) => 18 + (i * (W - 36)) / (CATEGORIES.length - 1));
  const ys = CATEGORIES.map((c) => base - ((cats[c] ?? 0) / 10) * (base - top));
  // Smooth-ish ridge: midpoint quadratic segments between summits.
  let path = `M0 ${base} L0 ${ys[0]} L${xs[0]} ${ys[0]}`;
  for (let i = 1; i < xs.length; i++) {
    const mx = (xs[i - 1] + xs[i]) / 2;
    path += ` Q${mx} ${(ys[i - 1] + ys[i]) / 2 + (ys[i] > ys[i - 1] ? 6 : -6)} ${xs[i]} ${ys[i]}`;
  }
  path += ` L${W} ${ys[ys.length - 1]} L${W} ${base} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={fill} stopOpacity="0.95" />
          <stop offset="1" stopColor={fill} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {[0.5, 1].map((t) => (
        <line key={t} x1="0" x2={W} y1={base - t * (base - top)} y2={base - t * (base - top)} stroke={ink} strokeOpacity="0.12" strokeDasharray="2 4" />
      ))}
      <g className="yir-wipe" style={d(delay)}>
        <path d={path} fill={`url(#sp-${id})`} stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
        {CATEGORIES.map((c, i) => (
          <g key={c}>
            <line x1={xs[i]} x2={xs[i]} y1={ys[i]} y2={base} stroke={ink} strokeOpacity="0.25" strokeDasharray="1 3" />
            <text x={xs[i]} y={ys[i] - 7} textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight={700} fontSize="15" fill={ink}>
              {f1(cats[c])}
            </text>
          </g>
        ))}
      </g>
      <line x1="0" x2={W} y1={base} y2={base} stroke={ink} strokeWidth="1.5" />
      {CATEGORIES.map((c, i) => (
        <text key={c} x={xs[i]} y={H - 5} textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontWeight={600} fontSize="11" letterSpacing="1.2" fill={ink} fillOpacity="0.7">
          {CATEGORY_LABEL[c].toUpperCase()}
        </text>
      ))}
    </svg>
  );
}

// ------------------------------------------------------------ histogram

export function ScoreHistogram({ h, ink, accent }: { h: Histogram; ink: string; accent: string }) {
  const max = Math.max(1, ...h.bins.map((b) => b.count));
  return (
    <div>
      <div className="flex h-[130px] items-end gap-[3px]">
        {h.bins.map((b, i) => {
          const fav = h.favourite?.value === b.value;
          return (
            <div key={b.value} className="relative flex h-full flex-1 flex-col justify-end">
              {b.count > 0 && (
                <div
                  className="yir-grow-y rounded-t-[2px]"
                  style={{
                    ...d(250 + i * 35),
                    height: `${(b.count / max) * 100}%`,
                    background: fav ? accent : ink,
                    opacity: fav ? 1 : 0.28,
                  }}
                />
              )}
              {b.count === 0 && <div className="h-[2px]" style={{ background: ink, opacity: 0.12 }} />}
            </div>
          );
        })}
      </div>
      <div className="yir-cond mt-1.5 flex justify-between text-[0.75rem] font-semibold tracking-[0.1em] opacity-60">
        <span>0</span>
        <span>5</span>
        <span>10</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ month bars

export function SeasonBars({ t, ink, accent }: { t: Timeline; ink: string; accent: string }) {
  const max = Math.max(1, ...t.buckets.map((b) => b.precise + b.approx));
  return (
    <div>
      <div className="flex h-[150px] items-end gap-1.5">
        {t.buckets.map((b, i) => {
          const total = b.precise + b.approx;
          return (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
              {total > 0 && (
                <div className="yir-cond mb-1 text-[0.85rem] font-bold yir-f" style={d(900 + i * 50)}>
                  {total}
                </div>
              )}
              <div
                className="yir-grow-y flex w-full flex-col justify-end overflow-hidden rounded-t-[2px]"
                style={{ ...d(200 + i * 60), height: total ? `${(total / max) * 100}%` : "3px" }}
              >
                {b.approx > 0 && (
                  <div
                    style={{
                      flex: b.approx,
                      background: `repeating-linear-gradient(135deg, ${accent} 0 3px, transparent 3px 7px)`,
                      boxShadow: `inset 0 0 0 1px ${accent}`,
                    }}
                  />
                )}
                {b.precise > 0 && <div style={{ flex: b.precise, background: accent }} />}
                {total === 0 && <div className="h-full" style={{ background: ink, opacity: 0.15 }} />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-1.5">
        {t.buckets.map((b, i) => (
          <div key={i} className="yir-cond flex-1 text-center text-[0.78rem] font-semibold opacity-60">
            {b.label}
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ category spread share

const CAT_COLORS: Record<Category, string> = {
  vibe: "#D6B47C",
  value: "#8DB89A",
  service: "#F0C75A",
  drinks: "#DC8C84",
  food: "#93AEC2",
};
export { CAT_COLORS };

export function ShareBar({ cats }: { cats: CategoryStat[] }) {
  const pos = cats.map((c) => ({ ...c, s: Math.max(0, c.share ?? 0) }));
  const total = pos.reduce((a, c) => a + c.s, 0) || 1;
  const sorted = [...pos].sort((a, b) => b.s - a.s);
  return (
    <div>
      <div className="yir-grow-x flex h-14 w-full overflow-hidden rounded-[3px]" style={d(300)}>
        {sorted.map((c) => (
          <div key={c.cat} className="flex items-end justify-start overflow-hidden px-1.5 pb-1" style={{ width: `${(c.s / total) * 100}%`, background: CAT_COLORS[c.cat] }}>
            {c.s / total >= 0.12 && (
              <span className="yir-cond text-[1.05rem] font-bold leading-none text-[#1c140a]">{Math.round((c.s / total) * 100)}%</span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {sorted.map((c) => (
          <span key={c.cat} className="yir-cond flex items-center gap-1.5 text-[0.85rem] font-semibold uppercase tracking-[0.08em] opacity-80">
            <span className="inline-block h-2.5 w-2.5 rounded-[1px]" style={{ background: CAT_COLORS[c.cat] }} />
            {CATEGORY_LABEL[c.cat]}
          </span>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ route map

const HEAT = ["#2E6E8C", "#4A8FB0", "#8A6D2F", "#D9A83C", "#FFE3A0"];
function heat(t: number) {
  const i = Math.min(HEAT.length - 1, Math.max(0, Math.round(t * (HEAT.length - 1))));
  return HEAT[i];
}

/** The year as a stage map: every bar plotted (Mercator, no tiles), the
 *  precisely-dated ones joined in the order they were logged, podium bars
 *  numbered. Far-flung outliers ("away stages") are listed at the edge
 *  instead of squashing the city into a dot. */
export function RouteMap({ points, accent = "#F0C75A" }: { points: MapPoint[]; accent?: string }) {
  const W = 360;
  const H = 400;
  const layout = useMemo(() => {
    if (points.length === 0) return null;
    const med = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };
    const mLat = med(points.map((p) => p.lat));
    const mLng = med(points.map((p) => p.lng));
    const near = points.filter((p) => haversineMeters(p.lat, p.lng, mLat, mLng) <= 9000);
    const home = near.length >= Math.max(2, points.length * 0.5) ? near : points;
    const away = points.filter((p) => !home.includes(p));
    const proj = (p: { lat: number; lng: number }) => ({
      x: p.lng,
      y: -Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) * (180 / Math.PI),
    });
    const pr = home.map(proj);
    const minX = Math.min(...pr.map((p) => p.x));
    const maxX = Math.max(...pr.map((p) => p.x));
    const minY = Math.min(...pr.map((p) => p.y));
    const maxY = Math.max(...pr.map((p) => p.y));
    const pad = 34;
    const spanX = Math.max(maxX - minX, 0.004);
    const spanY = Math.max(maxY - minY, 0.004);
    const k = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
    const ox = (W - spanX * k) / 2;
    const oy = (H - spanY * k) / 2;
    const place = (p: MapPoint) => {
      const q = proj(p);
      return { ...p, x: ox + (q.x - minX) * k, y: oy + (q.y - minY) * k };
    };
    const placed = home.map(place);
    const scores = placed.map((p) => p.score).filter((s): s is number => s !== null);
    const lo = Math.min(...scores);
    const hi = Math.max(...scores);
    const route = placed
      .filter((p) => p.order !== null)
      .sort((a, b) => a.order! - b.order!);
    const awayInfo = away.map((p) => ({
      name: p.name,
      place: p.hood ?? p.name,
      miles: haversineMeters(p.lat, p.lng, mLat, mLng) / 1609.34,
    }));
    return { placed, route, lo, hi, awayInfo };
  }, [points]);

  const pathRef = useRef<SVGPolylineElement>(null);
  const [len, setLen] = useState(2000);
  useEffect(() => {
    if (pathRef.current) setLen(pathRef.current.getTotalLength?.() || 2000);
  }, [layout]);

  if (!layout) return null;
  const { placed, route, lo, hi, awayInfo } = layout;
  const tFor = (s: number | null) => (s === null ? 0.5 : hi - lo > 0.001 ? (s - lo) / (hi - lo) : 0.5);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto max-h-full w-full min-h-0 flex-1" aria-label="Map of the bars visited">
        {/* graticule */}
        {Array.from({ length: 9 }).map((_, i) => (
          <line key={`v${i}`} x1={(i * W) / 8} x2={(i * W) / 8} y1="0" y2={H} stroke="currentColor" strokeOpacity="0.07" />
        ))}
        {Array.from({ length: 10 }).map((_, i) => (
          <line key={`h${i}`} x1="0" x2={W} y1={(i * H) / 9} y2={(i * H) / 9} stroke="currentColor" strokeOpacity="0.07" />
        ))}
        {route.length >= 2 && (
          <polyline
            ref={pathRef}
            points={route.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={accent}
            strokeOpacity="0.28"
            strokeWidth="1"
            strokeDasharray={len}
            strokeDashoffset={len}
            className="yir-draw"
            style={d(500)}
          />
        )}
        {placed.map((p, i) => (
          <g key={p.id} className="yir-pop" style={{ ...d(200 + i * 40), transformBox: "fill-box", transformOrigin: "center" }}>
            {p.disqualified ? (
              <circle cx={p.x} cy={p.y} r="4.5" fill="none" stroke="#DC8C84" strokeWidth="1.5" />
            ) : (
              <circle cx={p.x} cy={p.y} r={p.rank && p.rank <= 3 ? 7 : 5} fill={heat(tFor(p.score))} stroke="#F1E8D6" strokeWidth="1.5" />
            )}
          </g>
        ))}
        {placed
          .filter((p) => p.rank && p.rank <= 3)
          .map((p) => (
            <g key={`r${p.id}`} className="yir-f" style={d(1600)}>
              <rect x={p.x + 9} y={p.y - 10} width={String(p.rank).length * 9 + 9} height="18" rx="2" fill={accent} />
              <text x={p.x + 13.5} y={p.y + 3.5} fontFamily="Barlow Condensed, sans-serif" fontWeight={700} fontSize="13" fill="#1c140a">
                {p.rank}
              </text>
            </g>
          ))}
      </svg>
      {awayInfo.length > 0 && (
        <div className="yir-cond yir-f mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.85rem] font-semibold uppercase tracking-[0.08em] opacity-80" style={d(1800)}>
          <span className="opacity-60">Away stages:</span>
          {awayInfo.map((a) => (
            <span key={a.name}>
              → {a.place}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------ red lantern

export function Lantern({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.5} viewBox="0 0 80 120" aria-hidden="true" className="yir-sway">
      <line x1="40" y1="0" x2="40" y2="18" stroke="#F7E4DF" strokeOpacity="0.6" strokeWidth="1.5" />
      <circle cx="40" cy="62" r="34" fill="#E84A34" opacity="0.25" className="yir-glow" />
      <rect x="27" y="18" width="26" height="8" rx="2" fill="#2a0b09" stroke="#F7E4DF" strokeOpacity="0.5" />
      <path d="M22 30 Q40 22 58 30 L62 86 Q40 96 18 86 Z" fill="#C8332C" stroke="#2a0b09" strokeWidth="2" />
      <path d="M30 32 L28 86 M40 28 L40 92 M50 32 L52 86" stroke="#2a0b09" strokeOpacity="0.35" strokeWidth="1.5" />
      <ellipse cx="40" cy="58" rx="9" ry="14" fill="#FFD9A0" opacity="0.85" className="yir-glow" />
      <rect x="29" y="88" width="22" height="7" rx="2" fill="#2a0b09" />
    </svg>
  );
}
