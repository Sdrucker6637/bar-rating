"use client";

import { YIR_BRAND } from "@/lib/yearInReview/brand";
import type { Award, Personality, Retrospective } from "@/lib/yearInReview";
import { CATEGORY_LABEL, f2 } from "@/lib/yearInReview";

/**
 * Share images, drawn with the plain Canvas 2D API — no html-to-image
 * library, no server, no paid service. Fonts are the same Google Fonts the
 * page already loads; we wait for them before drawing so the cards come out
 * in Fraunces and Barlow Condensed rather than a fallback.
 */

export type ShareKind =
  | { kind: "summary" }
  | { kind: "podium" }
  | { kind: "personality" }
  | { kind: "award"; key: string };

const STAR =
  "M0 -6 L-1.35 -1.85 L-5.71 -1.85 L-2.18 0.71 L-3.53 4.85 L0 2.29 L3.53 4.85 L2.18 0.71 L5.71 -1.85 L1.35 -1.85 Z";

const C = {
  night: "#12100E",
  cream: "#F1E8D6",
  mist: "#B7AB95",
  brass: "#C9A26A",
  gold: "#F0C75A",
  ink: "#1C140A",
  red: "#C8332C",
  claret: "#3D1210",
  green: "#14301F",
  paper: "#F4ECDD",
  silver: "#C4C1C7",
  bronze: "#B57E52",
};

const SERIF = "Fraunces, Georgia, serif";
const COND = "'Barlow Condensed', 'Arial Narrow', sans-serif";
const SANS = "Inter, system-ui, sans-serif";

async function ensureFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.allSettled([
    document.fonts.load(`600 80px Fraunces`),
    document.fonts.load(`italic 500 80px Fraunces`),
    document.fonts.load(`700 80px 'Barlow Condensed'`),
    document.fonts.load(`600 40px 'Barlow Condensed'`),
    document.fonts.load(`500 30px Inter`),
  ]);
}

type Ctx = CanvasRenderingContext2D;

function font(ctx: Ctx, weight: string, size: number, family: string, italic = false) {
  ctx.font = `${italic ? "italic " : ""}${weight} ${size}px ${family}`;
}

/** Largest size ≤ start that fits `text` on at most `lines` lines. */
function fitLines(
  ctx: Ctx,
  text: string,
  maxW: number,
  start: number,
  min: number,
  weight: string,
  family: string,
  lines = 2,
  italic = false,
): { size: number; rows: string[] } {
  for (let size = start; size >= min; size -= 4) {
    font(ctx, weight, size, family, italic);
    const rows = wrap(ctx, text, maxW);
    if (rows.length <= lines && rows.every((r) => ctx.measureText(r).width <= maxW)) return { size, rows };
  }
  font(ctx, weight, min, family, italic);
  const rows = wrap(ctx, text, maxW).slice(0, lines);
  return { size: min, rows };
}

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const rows: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxW || !cur) cur = t;
    else {
      rows.push(cur);
      cur = w;
    }
  }
  if (cur) rows.push(cur);
  return rows;
}

function tracked(ctx: Ctx, text: string, x: number, y: number, spacing: number, align: "left" | "center" = "left") {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = align === "center" ? x - total / 2 : x;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = prev;
}

function starRing(ctx: Ctx, cx: number, cy: number, r: number, color: string, scale = 2.4, alpha = 1) {
  const p = new Path2D(STAR);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.scale(scale, scale);
    ctx.fill(p);
    ctx.restore();
  }
  ctx.restore();
}

function polka(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = C.red;
  const step = 92;
  for (let y = 0; y < h + step; y += step) {
    for (let x = 0; x < w + step; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function nightBg(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2, -h * 0.05, 0, w / 2, -h * 0.05, h * 0.7);
  g.addColorStop(0, "rgba(201,162,106,0.30)");
  g.addColorStop(1, "rgba(201,162,106,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function footer(ctx: Ctx, w: number, h: number, label: string, color: string, y = h - 60) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  font(ctx, "600", 30, COND);
  tracked(ctx, `${YIR_BRAND.shareFooter.toUpperCase()}  ·  ${YIR_BRAND.title(label).toUpperCase()}`, w / 2, y, 5, "center");
  ctx.globalAlpha = 1;
}

function kicker(ctx: Ctx, text: string, x: number, y: number, color: string, align: "left" | "center" = "left", size = 34) {
  ctx.fillStyle = color;
  font(ctx, "700", size, COND);
  tracked(ctx, text.toUpperCase(), x, y, size * 0.22, align);
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.textBaseline = "alphabetic";
  return { c, ctx };
}

// ------------------------------------------------------------ cards

function drawSummary(r: Retrospective) {
  const W = 1080;
  const H = 1920;
  const { c, ctx } = canvas(W, H);
  const { review, personality, awards } = r;
  nightBg(ctx, W, H);

  // Masthead: star ring around the edition year.
  starRing(ctx, W / 2, 300, 170, C.gold, 3.2, 0.9);
  ctx.textAlign = "center";
  ctx.fillStyle = C.cream;
  font(ctx, "600", review.scope.kind === "year" ? 150 : 96, COND);
  ctx.fillText(review.scope.kind === "year" ? String(review.scope.year) : "ALL", W / 2, 352);
  font(ctx, "600", 128, SERIF);
  ctx.fillText(YIR_BRAND.name, W / 2, 630);
  font(ctx, "500", 46, SERIF, true);
  ctx.fillStyle = C.brass;
  ctx.fillText(YIR_BRAND.tagline.toLowerCase(), W / 2, 700);

  // Stat row.
  const stats: [string, string][] = [
    [String(review.totals.visited), "bars"],
    [String(review.totals.neighborhoods), "hoods"],
    [f2(review.totals.avgScore), "avg score"],
  ];
  stats.forEach(([v, l], i) => {
    const x = W / 2 + (i - 1) * 320;
    ctx.fillStyle = C.cream;
    font(ctx, "700", 130, COND);
    ctx.fillText(v, x, 900);
    ctx.fillStyle = C.mist;
    font(ctx, "600", 32, COND);
    tracked(ctx, l.toUpperCase(), x, 950, 6, "center");
  });

  // Final classification (top 3).
  ctx.strokeStyle = "rgba(241,232,214,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 1030);
  ctx.lineTo(W - 110, 1030);
  ctx.stroke();
  kicker(ctx, "Final classification", W / 2, 1100, C.brass, "center", 32);
  const medal = [C.gold, C.silver, C.bronze];
  review.ranked.slice(0, 3).forEach((rb, i) => {
    const y = 1200 + i * 120;
    ctx.fillStyle = medal[i];
    font(ctx, "700", 84, COND);
    ctx.textAlign = "left";
    ctx.fillText(String(i + 1), 120, y + 10);
    ctx.fillStyle = C.cream;
    const fit = fitLines(ctx, rb.bar.name, 640, 64, 36, "600", SERIF, 1);
    font(ctx, "600", fit.size, SERIF);
    ctx.fillText(fit.rows[0], 210, y);
    ctx.textAlign = "right";
    font(ctx, "700", 60, COND);
    ctx.fillStyle = medal[i];
    ctx.fillText(f2(rb.score), W - 120, y);
    ctx.textAlign = "center";
  });

  // Personality + lanterne rouge.
  let y = 1600;
  if (personality) {
    kicker(ctx, "Rating personality", W / 2, y, C.brass, "center", 30);
    ctx.fillStyle = C.cream;
    const fit = fitLines(ctx, personality.title, 880, 76, 44, "500", SERIF, 1, true);
    font(ctx, "500", fit.size, SERIF, true);
    ctx.fillText(fit.rows[0], W / 2, y + 86);
    y += 170;
  }
  const lr = awards.find((a) => a.key === "lanterne_rouge");
  if (lr && y < H - 140) {
    ctx.fillStyle = "#E07A70";
    font(ctx, "600", 32, COND);
    tracked(ctx, `LANTERNE ROUGE: ${lr.winner.bar.name.toUpperCase()}`, W / 2, y, 4, "center");
  }
  footer(ctx, W, H, review.label, C.mist);
  return c;
}

function drawPodium(r: Retrospective) {
  const W = 1080;
  const H = 1350;
  const { c, ctx } = canvas(W, H);
  const { review } = r;
  nightBg(ctx, W, H);
  ctx.textAlign = "center";
  kicker(ctx, `${YIR_BRAND.title(review.label)}`, W / 2, 130, C.brass, "center", 34);
  ctx.fillStyle = C.cream;
  font(ctx, "600", 120, SERIF);
  ctx.fillText("The Podium", W / 2, 270);

  const top = review.ranked.slice(0, 3);
  const slots = [
    { i: 1, x: 200, h: 300, color: C.silver },
    { i: 0, x: 540, h: 420, color: C.gold },
    { i: 2, x: 880, h: 220, color: C.bronze },
  ];
  const base = 1130;
  for (const s of slots) {
    const rb = top[s.i];
    if (!rb) continue;
    const w = 300;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - w / 2, base - s.h, w, s.h);
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(s.x - w / 2, base - s.h, w, 14);
    ctx.fillStyle = C.ink;
    const numSize = Math.min(170, s.h * 0.62);
    font(ctx, "700", numSize, COND);
    ctx.fillText(String(s.i + 1), s.x, base - s.h + 24 + numSize * 0.78);
    ctx.fillStyle = s.color;
    font(ctx, "700", 56, COND);
    ctx.fillText(f2(rb.score), s.x, base - s.h - 26);
    ctx.fillStyle = C.cream;
    const fit = fitLines(ctx, rb.bar.name, 300, 50, 28, "600", SERIF, 3);
    font(ctx, "600", fit.size, SERIF);
    fit.rows.forEach((row, k) => {
      ctx.fillText(row, s.x, base - s.h - 100 - (fit.rows.length - 1 - k) * (fit.size * 1.05));
    });
  }
  ctx.fillStyle = "rgba(241,232,214,0.25)";
  ctx.fillRect(40, base, W - 80, 4);
  footer(ctx, W, H, review.label, C.mist);
  return c;
}

function drawPersonality(r: Retrospective, p: Personality) {
  const W = 1080;
  const H = 1350;
  const { c, ctx } = canvas(W, H);
  polka(ctx, W, H);
  ctx.fillStyle = "rgba(244,236,221,0.95)";
  ctx.fillRect(70, 110, W - 140, H - 220);
  ctx.textAlign = "center";
  kicker(ctx, "My rating personality", W / 2, 220, C.red, "center", 36);
  ctx.fillStyle = C.ink;
  const fit = fitLines(ctx, p.title, 820, 140, 70, "600", SERIF, 3);
  font(ctx, "600", fit.size, SERIF);
  let y = 250 + fit.size;
  for (const row of fit.rows) {
    ctx.fillText(row, W / 2, y);
    y += fit.size * 0.95;
  }
  y += 20;
  font(ctx, "700", 38, COND);
  ctx.fillStyle = C.red;
  tracked(ctx, p.traits.join("  ·  ").toUpperCase(), W / 2, y, 4, "center");
  y += 90;
  ctx.fillStyle = C.ink;
  font(ctx, "700", 150, COND);
  ctx.fillText(`${Math.round(p.driver.share! * 100)}%`, W / 2, y + 100);
  font(ctx, "500", 40, SERIF, true);
  const line = `of what separates my best bars from my worst is ${CATEGORY_LABEL[p.driver.cat].toLowerCase()}`;
  const rows = fitLines(ctx, line, 780, 40, 30, "500", SERIF, 2, true);
  font(ctx, "500", rows.size, SERIF, true);
  rows.rows.forEach((row, i) => ctx.fillText(row, W / 2, y + 170 + i * rows.size * 1.25));
  footer(ctx, W, H, r.review.label, C.ink, H - 150);
  return c;
}

const TONE_BG: Record<Award["tone"], { bg: string; ink: string; accent: string }> = {
  jaune: { bg: C.gold, ink: C.ink, accent: "#7A5A12" },
  pois: { bg: C.paper, ink: C.ink, accent: C.red },
  vert: { bg: C.green, ink: "#ECF3EC", accent: "#9CCBA8" },
  rouge: { bg: C.claret, ink: "#F7E4DF", accent: "#F0A79E" },
  blanc: { bg: "#F1E8D6", ink: C.ink, accent: "#8C6D3E" },
  nuit: { bg: C.night, ink: C.cream, accent: C.gold },
};

function drawAward(r: Retrospective, a: Award) {
  const W = 1080;
  const H = 1350;
  const { c, ctx } = canvas(W, H);
  const t = TONE_BG[a.tone];
  if (a.tone === "pois") {
    polka(ctx, W, H);
    ctx.fillStyle = "rgba(244,236,221,0.95)";
    ctx.fillRect(60, 60, W - 120, H - 120);
  } else if (a.tone === "nuit") nightBg(ctx, W, H);
  else {
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.textAlign = "center";
  starRing(ctx, W / 2, 300, 150, t.accent, 2.8, 0.85);
  ctx.fillStyle = t.ink;
  font(ctx, "700", 46, COND);
  tracked(ctx, YIR_BRAND.title(r.review.label).toUpperCase(), W / 2, 316, 6, "center");

  kicker(ctx, a.title, W / 2, 560, t.accent, "center", 46);
  ctx.fillStyle = t.ink;
  const fit = fitLines(ctx, a.winner.bar.name, 900, 150, 64, "600", SERIF, 3);
  font(ctx, "600", fit.size, SERIF);
  let y = 590 + fit.size;
  for (const row of fit.rows) {
    ctx.fillText(row, W / 2, y);
    y += fit.size * 0.98;
  }
  font(ctx, "700", 64, COND);
  ctx.fillStyle = t.accent;
  const stat = fitLines(ctx, a.stat.toUpperCase(), 900, 64, 36, "700", COND, 1);
  font(ctx, "700", stat.size, COND);
  ctx.fillText(stat.rows[0], W / 2, y + 40);
  ctx.fillStyle = t.ink;
  const q = fitLines(ctx, a.quip, 820, 40, 28, "500", SERIF, 3, true);
  font(ctx, "500", q.size, SERIF, true);
  q.rows.forEach((row, i) => ctx.fillText(row, W / 2, y + 140 + i * q.size * 1.3));
  footer(ctx, W, H, r.review.label, t.ink);
  return c;
}

export async function renderShareCard(r: Retrospective, k: ShareKind): Promise<Blob | null> {
  await ensureFonts();
  let c: HTMLCanvasElement | null = null;
  if (k.kind === "summary") c = drawSummary(r);
  else if (k.kind === "podium") c = r.review.ranked.length ? drawPodium(r) : null;
  else if (k.kind === "personality") c = r.personality ? drawPersonality(r, r.personality) : null;
  else {
    const a = r.awards.find((x) => x.key === k.key);
    c = a ? drawAward(r, a) : null;
  }
  if (!c) return null;
  return new Promise((resolve) => c!.toBlob((b) => resolve(b), "image/png"));
}

export function shareFileName(r: Retrospective, k: ShareKind): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const part = k.kind === "award" ? k.key : k.kind;
  return `${slug(YIR_BRAND.title(r.review.label))}-${slug(part)}.png`;
}

export function shareTitle(r: Retrospective, k: ShareKind): string {
  if (k.kind === "summary") return `My ${YIR_BRAND.title(r.review.label)}`;
  if (k.kind === "podium") return `${YIR_BRAND.title(r.review.label)}: the podium`;
  if (k.kind === "personality") return `My rating personality: ${r.personality?.title ?? ""}`;
  const a = r.awards.find((x) => x.key === k.key);
  return a ? `${a.title}: ${a.winner.bar.name}` : YIR_BRAND.title(r.review.label);
}

