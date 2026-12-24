// Putting a session's slides back together (session-deck.ts). Pure; synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Slide } from "../shared/types.ts";
import { sessionDeck, type Deck, type Shown } from "./session-deck.ts";

const s = (id: string, question = id) => ({ id, type: "word_cloud", config: { question, maxPerPerson: 0 } }) as Slide;
const deck = (...ids: string[]): Deck => ({ title: "T", theme: "daylight", slides: ids.map((x) => s(x)) });
const seen = (...ids: string[]): Shown[] => ids.map((id, i) => ({ slideId: id, version: 1, slide: s(id), shownAt: i, people: 0 }));
const read = (a: Deck, b: Deck, shown: Shown[]) => sessionDeck(a, b, shown).map((d) => `${d.slide.id}${d.state === "shown" ? "" : d.state === "unseen" ? "?" : "-"}`).join(" ");

test("the order is the last one of the session; slides never on screen say so", () => {
  assert.equal(read(deck("a", "b", "c"), deck("c", "a", "b", "d"), seen("a", "c")), "c a b? d?");
  assert.equal(read(deck(), deck(), []), "");
});
test("a slide that was on screen and deleted goes back where it was", () => {
  assert.equal(read(deck("a", "b", "c", "d"), deck("a", "d"), seen("a", "b", "c")), "a b- c- d?", "several in a row keep their order");
  assert.equal(read(deck("a", "b", "c"), deck("c", "b"), seen("a", "b")), "a- c? b", "the first slide goes back to the start");
  assert.equal(read(deck("a", "b"), deck("b", "a"), seen("x", "a", "y", "b")), "x- b a y-", "added and deleted during the session: after what was on screen before it");
  assert.equal(read(deck("a", "b"), deck("a"), seen("a")), "a", "deleted before anybody saw it: it was never part of the session");
  assert.equal(read(deck("a", "b"), deck("z"), seen("b", "a")), "a- b- z?", "every slide replaced");
});
const v = (version: number, question: string, people: number, extra: object = {}): Shown => ({ slideId: "a", version, slide: { ...s("a", question), ...extra } as Slide, shownAt: version, people });
const asked = (x: { slide: Slide }) => (x.slide.config as any).question;
test("answers are shown under words that were answered, never under a later version that nobody answered", () => {
  const [d] = sessionDeck(deck("a"), deck("a"), [v(1, "Do you approve the proposal?", 40), v(2, "Do you reject the proposal?", 0)]);
  assert.equal(asked(d), "Do you approve the proposal?"); assert.deepEqual(d.wordings, []);
  assert.equal(asked(sessionDeck(deck("a"), deck("a"), [v(1, "One", 0), v(2, "Two", 3), v(3, "Three", 0), v(4, "Four", 0)])[0]), "Two");
  assert.equal(asked(sessionDeck(deck("a"), deck("a"), [v(1, "One", 0), v(2, "Two", 0)])[0]), "Two", "nobody answered: the last one on screen, not a later edit");
});
test("different words people answered are listed with their versions; the slide has the last of them", () => {
  const [d] = sessionDeck(deck("a"), { ...deck("a"), slides: [s("a", "Edited off screen")] }, [v(3, "Three", 0), v(1, "One", 2), v(2, "Two", 5)]);
  assert.equal(asked(d), "Two"); assert.deepEqual(d.wordings.map((w) => [asked(w), w.people, w.versions]), [["One", 2, [1]], ["Two", 5, [2]]]);
  assert.deepEqual(sessionDeck(deck("a"), deck("a"), [v(1, "One", 2), v(2, "Two", 0), v(3, " One ", 1)])[0].wordings, [], "everybody answered the same words");
});
test("labels count as words; how a chart is drawn does not", () => {
  const c = (version: number, yes: string, people: number, chart = "dots"): Shown => ({ slideId: "a", version, shownAt: version, people, slide: { id: "a", type: "multiple_choice", config: { question: "Q", options: [{ id: "o1", label: yes }, { id: "o2", label: "Other" }], multiple: false, showPercent: true, chart } } as Slide });
  const read = (...l: Shown[]) => { const [d] = sessionDeck(deck("a"), deck("a"), l); return [(d.slide.config as any).options[0].label, (d.slide.config as any).chart, d.wordings.length]; };
  assert.deepEqual(read(c(1, "Yes", 4), c(2, "No", 0)), ["Yes", "dots", 0]);
  assert.deepEqual(read(c(1, "Yes", 4), c(2, "No", 3)), ["No", "dots", 2]);
  assert.deepEqual(read(c(1, "Yes", 4), c(2, "Yes", 0, "donut")), ["Yes", "donut", 0], "the last way it was drawn on screen");
});
