// The collective-dot model, framework-free so the server, tests and any renderer share it.
// Accuracy rules (see design/DATAVIZ.md):
//   1. The unit (people per dot) comes from the room size and is fixed before voting starts.
//   2. A column shows floor(count / unit) full dots plus one partly filled dot for the remainder.
//   3. Exact counts and percentages are always printed; percentages sum to exactly 100.
//   4. Existing dots keep their place when answers arrive; geometry changes only in a few large steps.
//   5. While results are hidden, the drawing is a function of the total and nothing else.

export const MAX_DOTS = 200;
export const UNITS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000] as const;

/** Smallest unit that keeps the room at or under `cap` dots. 148 → 1, 400 → 2, 1,000 → 5, 5,000 → 25. */
export function unitFor(audience: number, cap = MAX_DOTS): number {
  return UNITS.find((u) => Math.ceil(Math.max(0, audience) / u) <= cap) ?? UNITS[UNITS.length - 1];
}

/** Whole percentages that always add up to 100 (largest-remainder method). All zero when nobody answered. */
export function percents(counts: readonly number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; if (counts[i] > 0) { out[i]++; left--; } }
  return out;
}

/** The dots of one column: `full` whole dots and, when the count does not divide evenly, one partial dot. */
export function columnDots(count: number, unit: number): { full: number; rest: number; partial: number } {
  const full = Math.floor(count / unit), rest = count % unit;
  return { full, rest, partial: rest / unit };
}

// ---------------------------------------------------------------- where dots stand

/** Sizes a layout is drawn for. Geometry changes only when a room crosses a step, never with every person or vote. */
const STEPS = [10, 15, 22, 32, 46, 66, 95, 135, 200, 280, 400];
export const roomStep = (n: number) => STEPS.find((s) => s >= n) ?? Math.ceil(n / 200) * 200;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** A round crowd filled edge to edge, for a fixed picture such as the login page. Stage crowds use `crowdSeats`. */
export function sunflower(n: number, cx: number, cy: number, rx: number, ry: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / Math.max(1, n));
    return [cx + rx * r * Math.cos(i * GOLDEN), cy + ry * r * Math.sin(i * GOLDEN)];
  });
}

/**
 * Seats of a crowd: an evenly spaced sunflower cut to an ellipse `ratio` times as wide as it is tall, ordered from the
 * centre outwards. Seat i is in the same place whatever `n` is, so a crowd grows at its edge and nobody is moved.
 * Units are lattice steps; `crowdSize` gives the half-axes for `n` seats.
 */
export function crowdSeats(n: number, ratio: number): [number, number][] {
  const reach = Math.ceil(n * ratio * 1.25) + 30, seats: [number, number, number][] = [];
  for (let i = 0; i < reach; i++) {
    const r = Math.sqrt(i + 0.5), x = r * Math.cos(i * GOLDEN), y = r * Math.sin(i * GOLDEN);
    seats.push([x, y, (x * x) / ratio + y * y * ratio]);
  }
  return seats.sort((a, b) => a[2] - b[2]).slice(0, n).map(([x, y]) => [x, y]);
}
export const crowdSize = (n: number, ratio: number) => ({ a: Math.sqrt(n * ratio) + 0.6, b: Math.sqrt(n / ratio) + 0.6 });
/** Dot diameter in lattice steps that keeps neighbours apart. */
export const CROWD_DOT = 1.14;

/** Dots an answer has room for. Starts at a likely share of the room and grows in a few big steps, so columns seldom rescale. */
export function answerCapacity(seats: number, answers: number, tallest: number): number {
  let c = Math.max(4, Math.ceil((roomStep(seats) * 1.4) / Math.max(1, answers)));
  while (c < tallest) c = Math.ceil(c * 1.6);
  return c;
}

/** Dots side by side and the distance between them, so `maxDots` fit a box of `across` by `along`. */
export function columnFit(maxDots: number, across: number, along: number, maxPitch = Infinity) {
  let best = { per: 1, pitch: Math.min(across, along / Math.max(1, maxDots), maxPitch) };
  for (let per = 2; per <= 16; per++) {
    const pitch = Math.min(across / per, along / Math.ceil(maxDots / per), maxPitch);
    if (pitch > best.pitch + 0.001) best = { per, pitch };
  }
  return best;
}

// ---------------------------------------------------------------- who stands where

/** One dot on the stage. `id` is its identity while it moves; `col` is null in the pool. */
export type Dot = { id: number; seat: number; col: number | null; j: number; fresh: boolean; order: number };
/** `neutral` carries a number of dots and nothing else: there is no field that could hold an answer. */
export type Scene = { kind: "neutral"; dots: number } | { kind: "answers"; dots: readonly number[] };
export type Cast = { key: string; kind: Scene["kind"]; dots: Dot[]; next: number; revealed: boolean };

/**
 * Moves the dots from one scene to the next.
 *
 * Privacy: a pool dot has a seat and no answer. When results appear, dots are matched to answers by where they stand
 * (nearest side first), never by when they arrived, so nobody can follow one dot from "Ana answered" to Ana's answer.
 * Stability: within a scene, existing dots keep their place; a new answer only adds dots.
 * Calling it twice with the same scene returns the same cast.
 */
export function arrange(prev: Cast | null, scene: Scene, axis: "x" | "y" = "x", ratio = 2.6): Cast {
  const key = JSON.stringify(scene);
  if (prev?.key === key) return prev;
  const first = !prev;
  let next = prev?.next ?? 0;
  const born = (d: Omit<Dot, "id" | "fresh">): Dot => ({ ...d, id: next++, fresh: !first });
  const done = (dots: Dot[], revealed: boolean): Cast => ({ key, kind: scene.kind, dots, next, revealed });

  if (scene.kind === "neutral") {
    const seats = Array.from({ length: scene.dots }, (_, i) => i);
    if (prev?.kind === "answers") {
      const side = seatOrder(Math.min(scene.dots, prev.dots.length), axis, ratio);
      const from = [...prev.dots].sort((a, b) => a.col! - b.col! || a.j - b.j).slice(0, side.length);
      const back = from.map((d, i): Dot => ({ id: d.id, seat: side[i], col: null, j: 0, fresh: d.fresh, order: 0 }));
      return done([...back, ...seats.slice(side.length).map((seat) => born({ seat, col: null, j: 0, order: 0 }))].sort((a, b) => a.id - b.id), false);
    }
    const kept = (prev?.dots ?? []).filter((d) => d.seat < scene.dots), taken = new Set(kept.map((d) => d.seat));
    return done([...kept, ...seats.filter((s) => !taken.has(s)).map((seat) => born({ seat, col: null, j: 0, order: 0 }))], false);
  }

  const places = scene.dots.flatMap((n, col) => Array.from({ length: n }, (_, j) => ({ col, j })));
  if (prev?.kind === "neutral" && prev.dots.length) {
    const rank = new Map(seatOrder(Math.max(...prev.dots.map((d) => d.seat)) + 1, axis, ratio).map((seat, i) => [seat, i]));
    const walkers = [...prev.dots].sort((a, b) => rank.get(a.seat)! - rank.get(b.seat)!), n = Math.min(walkers.length, places.length);
    const filled = new Map(walkers.slice(0, n).map((d, i) => [Math.floor((i * places.length) / n), d]));
    return done(places.map(({ col, j }, i): Dot => {
      const d = filled.get(i);
      return d ? { id: d.id, seat: d.seat, col, j, fresh: d.fresh, order: j } : born({ seat: -1, col, j, order: j });
    }).sort((a, b) => a.id - b.id), true);
  }
  const kept = (prev?.kind === "answers" ? prev.dots : []).filter((d) => d.j < (scene.dots[d.col!] ?? 0)).map((d) => ({ ...d, order: 0 }));
  const taken = new Set(kept.map((d) => `${d.col}-${d.j}`));
  return done([...kept, ...places.filter((p) => !taken.has(`${p.col}-${p.j}`)).map((p) => born({ seat: -1, ...p, order: 0 }))], prev?.revealed ?? false);
}

/** Seat numbers 0…n−1 sorted from one side of the crowd to the other. */
function seatOrder(n: number, axis: "x" | "y", ratio: number): number[] {
  const at = crowdSeats(n, ratio), i = axis === "x" ? 0 : 1;
  return at.map((_, k) => k).sort((a, b) => at[a][i] - at[b][i] || a - b);
}

// ---------------------------------------------------------------- text width, before anything is drawn

/** Rough width of a text in em. Good enough to choose a layout the same way in a thumbnail and on a projector. */
export const textWidth = (s: string) => [...s].reduce((w, c) => w + (/[ilj.,:;'|!]/.test(c) ? 0.28 : /[frt\s\-()]/.test(c) ? 0.38 : /[mwMW]/.test(c) ? 0.86 : /[A-Z0-9]/.test(c) ? 0.66 : 0.55), 0);

/** Do these answers read well under columns? If not, the same answers are drawn as rows. */
export function fitsColumns(labels: readonly string[]): boolean {
  const room = 64 / labels.length - 1.6, em = 1.9; // the narrowest slide (QR card shown), at the smallest label size
  return labels.length <= 5 && labels.every((l) => textWidth(l) * em <= room * 3 * 0.85 && l.split(/\s+/).every((w) => textWidth(w) * em <= room));
}

/** Number formatting for the stage: thin separators per locale. */
export const fmt = (n: number, locale = "en", digits = 0) => n.toLocaleString(locale.startsWith("pt") ? "pt-BR" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits || 2 });
