// Where the small toolbar of the selected answer goes: the nearest place to it that covers no text at all. No DOM here.
export type Box = { x: number; y: number; w: number; h: number };
const GAP = 4, EDGE = 4, REACH = 72, STEP = 6;
const hits = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && a.x + a.w > b.x - gap && a.y < b.y + b.h + gap && a.y + a.h > b.y - gap;
const away = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

/**
 * `me` is the answer's field, `text` every piece of text on the slide (labels, percentages, counts, notes, the question),
 * `marks` what may be covered only if nothing better is free (bars, dots). Null when no free place is near enough to
 * belong to the answer: the toolbar then leaves the slide.
 */
export function toolSpot(me: Box, text: readonly Box[], marks: readonly Box[], stage: { w: number; h: number }, tool: { w: number; h: number }): { x: number; y: number } | null {
  const near = { x: me.x - REACH - tool.w, y: me.y - REACH - tool.h, w: me.w + 2 * (REACH + tool.w), h: me.h + 2 * (REACH + tool.h) };
  const walls = [me, ...text].filter((b) => hits(b, near)), soft = marks.filter((b) => hits(b, near));
  const xs = [me.x, me.x + me.w + GAP * 2, me.x - tool.w - GAP * 2, me.x + me.w - tool.w], ys = [me.y - tool.h - GAP - 1, me.y + me.h + GAP + 1, me.y + (me.h - tool.h) / 2];
  for (let x = me.x - REACH - tool.w; x <= me.x + me.w + REACH; x += STEP) xs.push(x);
  for (let y = me.y - REACH - tool.h; y <= me.y + me.h + REACH; y += STEP) ys.push(y);
  let best: { x: number; y: number } | null = null, cost = Infinity;
  for (const y of ys) for (const x of xs) {
    if (x < EDGE || y < EDGE || x + tool.w > stage.w - EDGE || y + tool.h > stage.h - EDGE) continue;
    const b = { x, y, ...tool }, c = away(b, me) + Math.abs(x - me.x) * 0.02;
    if (c >= cost || c > REACH) continue;
    if (walls.some((o) => hits(b, o, GAP))) continue;
    const full = c + (soft.some((o) => hits(b, o)) ? 14 : 0);
    if (full < cost) { cost = full; best = { x, y }; }
  }
  return best;
}
