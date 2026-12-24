import { test } from "node:test";
import assert from "node:assert/strict";
import { changedStandings, invalidatesResults, itemsOf, unfinished, withItems } from "./editing.ts";
import { aggregate, newSlide, SLIDES } from "./slides.ts";
import type { ResponseRecord, Slide, SlideType } from "./types.ts";

const edit = (s: Slide, patch: object) => ({ ...s, config: { ...s.config, ...patch } }) as Slide;
const TYPES = Object.keys(SLIDES) as SlideType[];

test("wording, notes and the way results are drawn never invalidate results", () => {
  for (const type of TYPES) {
    const s = newSlide(type), l = itemsOf(s);
    assert.equal(invalidatesResults(s, { ...s, notes: "x" }), false, type);
    if ("question" in s.config) assert.equal(invalidatesResults(s, edit(s, { question: "Another wording" })), false, type);
    if (l) { assert.equal(invalidatesResults(s, withItems(s, l.map((x) => ({ ...x, label: "new" })))), false, type); assert.equal(invalidatesResults(s, withItems(s, [...l].reverse())), false, `${type} order`); }
  }
  const mc = newSlide("multiple_choice");
  assert.equal(invalidatesResults(mc, edit(mc, { chart: "donut", showPercent: true })), false);
});

test("adding or removing an item invalidates results in every type that has items", () => {
  const withList = TYPES.filter((t) => itemsOf(newSlide(t)));
  assert.deepEqual(withList.sort(), ["grid_2x2", "hundred_points", "multiple_choice", "quiz_choice", "ranking", "scales"]);
  for (const type of withList) { const s = newSlide(type), l = itemsOf(s)!; assert.ok(invalidatesResults(s, withItems(s, l.slice(1))), type); assert.ok(invalidatesResults(s, withItems(s, [...l, { id: "zz", label: "" }])), type); }
});

test("scale range, budget, guess rules, image, right answers and one-or-several invalidate results", () => {
  const cases: [SlideType, object][] = [["scales", { max: 7 }], ["hundred_points", { budget: 50 }], ["guess_number", { step: 5 }], ["guess_number", { correct: 4 }], ["guess_number", { tolerance: 4 }],
    ["pin_on_image", { image: "/uploads/b.png" }], ["quiz_choice", { correctId: "other" }], ["quiz_text", { answers: ["b"] }], ["multiple_choice", { multiple: true }]];
  for (const [t, patch] of cases) { const s = newSlide(t); assert.ok(invalidatesResults(s, edit(s, patch)), `${t} ${JSON.stringify(patch)}`); }
});

test("the property behind the rule: an edit that is not structural leaves calculated results untouched", () => {
  const s = newSlide("ranking"), [a, b, c] = itemsOf(s)!, r = (order: string[], i: number) => ({ id: `r${i}`, slideId: s.id, participantId: `p${i}`, payload: { order }, points: 0, meta: {}, createdAt: i }) as ResponseRecord;
  const rs = [r([a.id, b.id], 1), r([c.id, a.id], 2)], ctx = { all: rs, slides: [s], participants: new Map() }, was = aggregate(s, rs, ctx);
  assert.deepEqual(aggregate(withItems(s, [...itemsOf(s)!].reverse()), rs, ctx), was);
  const more = withItems(s, [...itemsOf(s)!, { id: "new", label: "Late" }]);
  assert.notDeepEqual(aggregate(more, rs, ctx), was); assert.ok(invalidatesResults(s, more)); // the defect this exists for
});

test("standings change only when an answered question crosses a leaderboard", () => {
  const q1 = newSlide("quiz_choice"), q2 = newSlide("quiz_text"), board = newSlide("leaderboard"), text = newSlide("text"), has = (...ids: string[]) => (id: string) => ids.includes(id);
  assert.deepEqual(changedStandings([q1, board, q2], [q1, q2, board], has(q1.id)), []);
  assert.deepEqual(changedStandings([q1, board, q2], [q1, q2, board], has(q1.id, q2.id)), [board.id]);
  assert.deepEqual(changedStandings([q1, q2, board], [q2, q1, text, board], has(q1.id, q2.id)), []);
  assert.deepEqual(changedStandings([q1, board], [board], has(q1.id)), [board.id]);
});

test("unfinished lists what people would see missing", () => {
  const mc = newSlide("multiple_choice");
  assert.deepEqual(unfinished(mc).map((x) => x.need), ["question", "item", "item", "item"]);
  const l = itemsOf(mc)!;
  assert.deepEqual(unfinished(edit(withItems(mc, [{ ...l[0], label: "Yes" }, { ...l[1], label: " yes " }]), { question: "Q" })), [{ need: "same", at: 1 }]);
  assert.deepEqual(unfinished(newSlide("pin_on_image")).map((x) => x.need), ["question", "image"]);
  assert.deepEqual(unfinished(edit(newSlide("guess_number"), { question: "Q", correct: 500 })), [{ need: "target" }]);
  assert.deepEqual(unfinished(newSlide("leaderboard")), []);
});
