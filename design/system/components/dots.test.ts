import { test } from "node:test";
import assert from "node:assert/strict";
import { unitFor, percents, columnDots, arrange, answerCapacity, columnFit, crowdSeats, fitsColumns, MAX_DOTS, type Cast, type Dot } from "./dots.ts";

test("unit keeps every room at or under 200 dots", () => {
  assert.deepEqual([10, 50, 148, 200, 201, 400, 1000, 5000, 20000].map((n) => unitFor(n)), [1, 1, 1, 1, 2, 2, 5, 25, 100]);
  for (let n = 0; n <= 60000; n += 37) assert.ok(Math.ceil(n / unitFor(n)) <= MAX_DOTS, `room ${n}`);
});

test("percentages always add up to 100 and never invent votes", () => {
  for (const c of [[1, 1, 1], [52, 34, 14, 26], [1, 0, 0, 0], [3, 3, 3, 3, 3, 3], [1757, 1149, 473, 878], [7, 0, 1]]) {
    const p = percents(c);
    assert.equal(p.reduce((a, b) => a + b, 0), 100, String(c));
    c.forEach((v, i) => { if (v === 0) assert.equal(p[i], 0); });
  }
  assert.deepEqual(percents([0, 0]), [0, 0]);
});

test("full dots plus the partial dot represent the exact count", () => {
  for (const unit of [1, 2, 5, 25]) for (let count = 0; count < 300; count++) {
    const { full, rest, partial } = columnDots(count, unit);
    assert.equal(full * unit + rest, count);
    assert.ok(partial >= 0 && partial < 1);
  }
});


const pool = (n: number): Cast => arrange(null, { kind: "neutral", dots: n });
const where = (c: Cast) => new Map(c.dots.map((d) => [d.id, d.col === null ? `s${d.seat}` : `${d.col}-${d.j}`]));

test("a crowd grows at its edge: seats never move when more people come", () => {
  for (const ratio of [1, 2.6]) { const big = crowdSeats(200, ratio); for (const n of [1, 7, 60, 148]) assert.deepEqual(crowdSeats(n, ratio), big.slice(0, n)); }
  let c = pool(10);
  for (const n of [11, 40, 148]) { const before = where(c); c = arrange(c, { kind: "neutral", dots: n }); for (const [id, at] of before) assert.equal(where(c).get(id), at); assert.equal(c.dots.length, n); }
});

test("new votes only add dots, and only the new ones are marked as arriving", () => {
  let c = arrange(null, { kind: "answers", dots: [4, 2, 0] });
  assert.ok(c.dots.every((d) => !d.fresh));
  const before = where(c);
  c = arrange(c, { kind: "answers", dots: [5, 2, 1] });
  for (const [id, at] of before) assert.equal(where(c).get(id), at);
  assert.equal(c.dots.filter((d) => d.fresh).length, 2);
  assert.equal(arrange(c, { kind: "answers", dots: [5, 2, 1] }), c, "same scene, same cast");
});

test("the pool is a function of the total only", () => {
  const strip = (d: Dot) => ({ ...d });
  assert.deepEqual(pool(126).dots.map(strip), pool(126).dots.map(strip));
  assert.ok(pool(126).dots.every((d) => d.col === null));
});

test("the reveal loses nobody and does not follow the order of arrival", () => {
  for (const split of [[52, 34, 14, 26], [0, 126, 0, 0], [126, 0, 0, 0], [1, 1, 1, 123]]) {
    let c: Cast | null = null;
    for (let n = 1; n <= 126; n++) c = arrange(c, { kind: "neutral", dots: n });
    const ids = new Set(c!.dots.map((d) => d.id)), shown = arrange(c, { kind: "answers", dots: split });
    assert.equal(shown.revealed, true);
    split.forEach((n, col) => assert.equal(shown.dots.filter((d) => d.col === col).length, n));
    assert.ok(shown.dots.every((d) => ids.has(d.id)), "every dot comes from the pool");
    const hidden = arrange(shown, { kind: "neutral", dots: 126 });
    assert.deepEqual(new Set(hidden.dots.map((d) => d.seat)).size, 126);
    assert.ok(hidden.dots.every((d) => d.col === null && d.order === 0));
  }
  // First to arrive must not mean first answer: the first 52 arrivals spread over several answers.
  let c: Cast | null = null;
  for (let n = 1; n <= 126; n++) c = arrange(c, { kind: "neutral", dots: n });
  const first = new Set(c!.dots.slice(0, 52).map((d) => d.id)), cols = new Set(arrange(c, { kind: "answers", dots: [52, 34, 14, 26] }).dots.filter((d) => first.has(d.id)).map((d) => d.col));
  assert.equal(cols.size, 4);
});

test("the reveal copes with more or fewer dots than the pool had", () => {
  for (const [n, split] of [[10, [9, 6, 3]], [200, [20, 10]], [1, [0, 1]]] as const) {
    const c = arrange(pool(n), { kind: "answers", dots: split });
    assert.equal(c.dots.length, (split as readonly number[]).reduce((a, b) => a + b, 0));
    assert.equal(new Set(c.dots.map((d) => d.id)).size, c.dots.length);
  }
});

test("columns hold the tallest answer and rescale rarely", () => {
  for (const seats of [10, 148, 200]) {
    const steps = new Set<number>();
    for (let t = 0; t <= seats; t++) { const cap = answerCapacity(seats, 4, t); assert.ok(cap >= t); steps.add(cap); }
    assert.ok(steps.size <= 5, `${steps.size} sizes for a room of ${seats}`);
  }
  const f = columnFit(60, 200, 400); assert.ok(f.per * f.pitch <= 200.01 && Math.ceil(60 / f.per) * f.pitch <= 400.01);
});

test("long answers are drawn as rows, short ones as columns", () => {
  assert.equal(fitsColumns(["Coffee", "Tea", "Water", "Nothing yet"]), true);
  assert.equal(fitsColumns(Array(7).fill("Sim")), false);
  assert.equal(fitsColumns(Array(4).fill("Mais autonomia para as equipes decidirem prioridades sem depender de aprovação")), false);
  assert.equal(fitsColumns(["Extraordinariamente-desproporcionalmente", "a", "b", "c"]), false);
});
