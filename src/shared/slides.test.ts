import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregate, isCorrect, leaderboard, newSlide, quizPoints, validate, rankingRows } from "./slides.ts";
import type { ResponseRecord, Slide } from "./types.ts";

const rec = (slideId: string, participantId: string, payload: any, points = 0): ResponseRecord => ({
  id: Math.random().toString(36), slideId, participantId, payload, points, meta: {}, createdAt: Date.now(),
});
const ctx = (slides: Slide[], all: ResponseRecord[] = []) => ({ all, slides, participants: new Map() });

test("quiz points decay from 1000 to 500", () => {
  assert.equal(quizPoints(true, 0, 30, "time"), 1000);
  assert.equal(quizPoints(true, 15000, 30, "time"), 750);
  assert.equal(quizPoints(true, 99999, 30, "time"), 500);
  assert.equal(quizPoints(false, 0, 30, "time"), 0);
  assert.equal(quizPoints(true, 20000, 30, "fixed"), 1000);
});

test("word cloud merges case-insensitively and enforces limits", () => {
  const s = newSlide("word_cloud");
  assert.throws(() => validate(s, { text: "x".repeat(26) }, []), /25/);
  assert.throws(() => validate(s, { text: "a" }, [rec(s.id, "p", {}), rec(s.id, "p", {}), rec(s.id, "p", {})]), /all your entries/);
  const rs = [rec(s.id, "a", { text: "Open Source" }), rec(s.id, "b", { text: "open source" }), rec(s.id, "b", { text: "fast" })];
  assert.deepEqual(aggregate(s, rs, ctx([s])).words, [{ text: "open source", count: 2 }, { text: "fast", count: 1 }]);
});

test("multiple choice validates single vs multiple", () => {
  const s = newSlide("multiple_choice");
  const [a, b] = s.config.options;
  assert.throws(() => validate(s, { choices: [a.id, b.id] }, []), /only one/);
  assert.deepEqual(validate(s, { choices: [a.id] }, []), { choices: [a.id] });
  assert.throws(() => validate(s, { choices: [a.id] }, [rec(s.id, "p", {})]), /already/);
  s.config.multiple = true;
  assert.equal(aggregate(s, [rec(s.id, "p", { choices: [a.id, b.id] })], ctx([s])).counts[b.id], 1);
});

test("scales skip and mean", () => {
  const s = newSlide("scales");
  const [x, y, z] = s.config.statements;
  const p = validate(s, { values: { [x.id]: 4, [y.id]: 5 } }, []);
  assert.equal(p.values[z.id], null);
  const agg = aggregate(s, [rec(s.id, "a", p), rec(s.id, "b", { values: { [x.id]: 2, [y.id]: null, [z.id]: null } })], ctx([s]));
  assert.equal(agg.statements[0].mean, 3);
  assert.equal(agg.statements[2].n, 0);
});

test("ranking uses Borda count", () => {
  const s = newSlide("ranking");
  const [a, b] = s.config.items;
  const agg = aggregate(s, [rec(s.id, "p", { order: [b.id, a.id] })], ctx([s]));
  assert.equal(agg.scores[b.id], 4);
  assert.equal(agg.scores[a.id], 3);
});

test("ranking: an item left out earns 0, everybody who submitted counts as a voter, and ties share a place", () => {
  const s = newSlide("ranking"), [a, b, c, d] = s.config.items.map((i) => i.id);
  const agg = aggregate(s, [rec(s.id, "p", { order: [a, b, c, d] }), rec(s.id, "q", { order: [b, a] }), rec(s.id, "r", { order: [d] })], ctx([s]));
  assert.deepEqual(agg, { scores: { [a]: 7, [b]: 7, [c]: 2, [d]: 5 }, voters: 3 });
  assert.deepEqual(rankingRows(s.config.items, agg).map((r) => [r.id, r.place, r.score, r.average]), [[a, 1, 7, 7 / 3], [b, 1, 7, 7 / 3], [d, 3, 5, 5 / 3], [c, 4, 2, 2 / 3]]);
  assert.deepEqual(rankingRows(s.config.items, { scores: {}, voters: 0 }), []);
});

test("quiz text answer matching is forgiving", () => {
  const s = newSlide("quiz_text");
  s.config.answers = ["São Paulo"];
  assert.ok(isCorrect(s, { text: "  sao paulo!" }));
  assert.ok(!isCorrect(s, { text: "Rio" }));
});

test("leaderboard sums quiz slides up to the board", () => {
  const q1 = newSlide("quiz_choice"), q2 = newSlide("quiz_choice"), lb = newSlide("leaderboard");
  const all = [rec(q1.id, "a", {}, 900), rec(q1.id, "b", {}, 1000), rec(q2.id, "a", {}, 800), rec(q2.id, "b", {}, 0)];
  const rows = leaderboard(ctx([q1, q2, lb], all), lb.id);
  assert.deepEqual(rows.map((r) => [r.participantId, r.points, r.gained]), [["a", 1700, 800], ["b", 1000, 0]]);
});

test("guess the number snaps, bins and counts hits", () => {
  const s = newSlide("guess_number");
  s.config.step = 0.1; s.config.max = 1; s.config.correct = 0.3; s.config.tolerance = 0.05;
  assert.equal(validate(s, { value: 0.30000000000000004 }, []).value, 0.3);
  assert.throws(() => validate(s, { value: 2 }, []), /between/);
  const agg = aggregate(s, [rec(s.id, "a", { value: 0.3 }), rec(s.id, "b", { value: 0.5 }), rec(s.id, "c", { value: 0.32 })], ctx([s]));
  assert.equal(agg.within, 2);
  assert.equal(agg.median, 0.32);
  assert.equal(agg.hist.reduce((a: number, b: number) => a + b, 0), 3);
});

test("100 points enforces the budget", () => {
  const s = newSlide("hundred_points");
  const [a, b] = s.config.items;
  assert.throws(() => validate(s, { points: { [a.id]: 80, [b.id]: 30 } }, []), /only give 100/);
  assert.throws(() => validate(s, { points: {} }, []), /at least one/);
  const p = validate(s, { points: { [a.id]: 70, [b.id]: 30 } }, []);
  assert.equal(aggregate(s, [rec(s.id, "x", p), rec(s.id, "y", p)], ctx([s])).totals[a.id], 140);
});

test("2x2 grid averages placed points and allows skipping", () => {
  const s = newSlide("grid_2x2");
  const [a, b] = s.config.statements;
  assert.throws(() => validate(s, { values: {} }, []), /at least one/);
  assert.throws(() => validate(s, { values: { [a.id]: { x: 2, y: 0 } } }, []), /range/);
  const p1 = validate(s, { values: { [a.id]: { x: 0.2, y: 0.4 } } }, []);
  const p2 = validate(s, { values: { [a.id]: { x: 0.4, y: 0.8 }, [b.id]: { x: 1, y: 1 } } }, []);
  const agg = aggregate(s, [rec(s.id, "x", p1), rec(s.id, "y", p2)], ctx([s]));
  assert.deepEqual(agg.statements[0].mean, { x: 0.30000000000000004, y: 0.6000000000000001 });
  assert.equal(agg.statements[1].n, 1);
});

test("pin on image requires an image and a point inside it", () => {
  const s = newSlide("pin_on_image");
  assert.throws(() => validate(s, { x: 0.5, y: 0.5 }, []), /No image/);
  s.config.image = "/uploads/x.png";
  assert.throws(() => validate(s, { x: -1, y: 0.5 }, []), /Tap/);
  assert.deepEqual(validate(s, { x: 0.12345, y: 0.5 }, []), { x: 0.123, y: 0.5 });
});
