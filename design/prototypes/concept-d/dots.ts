// The collective-dot model. One dot field, three layouts:
//   room     joined people gather as a crowd (sunflower packing, grows from the centre)
//   pool     answers arrive into the same crowd while results are hidden (count only, no split)
//   columns  the reveal: every dot travels to its answer's column
// Accuracy rules:
//   - The unit (people per dot) is chosen from the room size before voting and never changes mid-vote.
//   - A column has floor(count / unit) full dots plus one partly filled dot for the remainder.
//   - Exact counts and percentages are always printed next to the dots.
import { useEffect, useMemo, useState } from "react";

export const UNITS = [1, 2, 5, 10, 20, 25, 50, 100, 250, 500];
/** Smallest unit that keeps the room to at most `cap` dots. 148 → 1, 400 → 2, 1000 → 5, 5000 → 25. */
export function unitFor(audience: number, cap = 200) {
  return UNITS.find((u) => Math.ceil(audience / u) <= cap) ?? 1000;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Sunflower positions inside an ellipse, centre outwards, in the field's own units. */
export function sunflower(n: number, cx: number, cy: number, rx: number, ry: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / Math.max(1, n));
    out.push([cx + rx * r * Math.cos(i * GOLDEN), cy + ry * r * Math.sin(i * GOLDEN)]);
  }
  return out;
}
/** Dot diameter that keeps sunflower neighbours apart. */
export const sunflowerDot = (n: number, rx: number, ry: number) => Math.sqrt((Math.PI * rx * ry) / Math.max(1, n)) * 0.6;

/** A seeded shuffle of the votes so every tab and every screenshot sees the same arrival order. */
export function voteOrder(counts: number[], seed = 7) {
  const seq: number[] = counts.flatMap((c, i) => Array(c).fill(i));
  let s = seed; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; }
  return seq;
}

export type Dot = { key: string; col: number; j: number; start: number };
/**
 * Every dot that will exist once all votes are in, ordered by the vote that started it.
 * At any moment the dots that exist are a prefix of this list, so the pool never reshuffles.
 */
export function dotPlan(order: number[], options: number, unit: number) {
  const seen = Array(options).fill(0);
  const dots: Dot[] = [];
  order.forEach((col, idx) => {
    if (seen[col] % unit === 0) dots.push({ key: `${col}-${seen[col] / unit}`, col, j: seen[col] / unit, start: idx });
    seen[col]++;
  });
  return dots;
}

/** Counts after the first n votes of an order. */
export function countsAt(order: number[], options: number, n: number) {
  const c = Array(options).fill(0);
  for (let i = 0; i < Math.min(n, order.length); i++) c[order[i]]++;
  return c;
}

/** Column geometry: how many dots per row, and the pitch that fits the tallest column into the box. */
export function columnFit(maxDots: number, colW: number, h: number) {
  let best = { per: 1, pitch: 0 };
  for (let per = 2; per <= 9; per++) {
    const pitch = Math.min((colW * 0.62) / per, h / Math.max(1, Math.ceil(maxDots / per)));
    if (pitch > best.pitch + 0.001) best = { per, pitch };
  }
  return best;
}

/** Ease-out arrival: fast at first, trickling at the end, like a real room. */
export const arrival = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 2.4);

/** Re-renders on an interval while `on` is true; returns the current time. */
export function useNow(on: boolean, ms = 80) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { if (!on) return; const id = setInterval(() => set(Date.now()), ms); return () => clearInterval(id); }, [on, ms]);
  return on ? now : Date.now();
}

export function useMemoPlan(counts: number[], unit: number) {
  return useMemo(() => { const order = voteOrder(counts); return { order, plan: dotPlan(order, counts.length, unit) }; }, [counts.join(","), unit]);
}
