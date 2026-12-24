import { test } from "node:test";
import assert from "node:assert/strict";
import { newSlide } from "../../../shared/slides.ts";
import { itemsOf, withItems } from "../../../shared/editing.ts";
import { conflictsOf, type ConflictBody } from "../../../shared/conflicts.ts";
import type { Presentation, Slide } from "../../../shared/types.ts";
import { Deck, type DeckIO, type Held } from "./deck.ts";

class Refused extends Error { readonly body: ConflictBody; constructor(b: ConflictBody) { super(); this.body = b; } }
const make = (slides: Slide[], answered: Record<string, number> = {}) => {
  const p: Presentation = { id: "p", title: "T", theme: "daylight", slides, code: "12345678", slug: "abcdef", createdAt: 0, updatedAt: 0 };
  // A server in miniature, with the same rules as the real one (src/server/index.ts, tested in saves.test.ts).
  const log: Presentation["slides"][] = [], io: DeckIO & { fail: number; lose: number; counts: Record<string, number>; asked: number; server: Presentation; slow?: Promise<void> } = {
    fail: 0, lose: 0, counts: answered, asked: 0, server: p,
    save: async (b) => {
      await io.slow; if (io.fail) { io.fail--; throw new Error("no"); }
      if (b.base !== io.server.updatedAt) throw new Refused({ error: "", conflict: "stale", current: io.server });
      const slides = conflictsOf(io.server.slides, b.slides, io.counts, b.agreed); if (slides.length) throw new Refused({ error: "", conflict: "answered", slides, answered: io.counts, updatedAt: io.server.updatedAt });
      io.server = { ...io.server, title: b.title, theme: b.theme, slides: b.slides, updatedAt: io.server.updatedAt + 1 }; log.push(b.slides);
      if (io.lose) { io.lose--; throw new Error("the reply was lost"); }
      return io.server;
    },
    conflict: (e) => (e instanceof Refused ? e.body : null),
    guarded: async () => { io.asked++; return { people: io.counts, legacy: [] }; },
  };
  const d = new Deck(p, io), held: Held[] = []; d.onHeld = (h) => held.push(h);
  return { d, io, log, held };
};
const more = (s: Slide) => withItems(s, [...itemsOf(s)!, { id: "new", label: "" }]);
const ask = (s: Slide, question: string) => ({ ...s, config: { ...s.config, question } }) as Slide;

test("edits are stored once they pause, the last version wins, and wording never asks about answers", async () => {
  const s = newSlide("ranking"), { d, io, log } = make([s], { [s.id]: 5 });
  d.change({ slides: [ask(s, "A")] }); d.change({ slides: [ask(s, "AB")] }); assert.equal(d.state, "saving"); assert.ok(d.unsaved);
  assert.ok(await d.flush()); assert.equal(log.length, 1); assert.equal((log[0][0].config as any).question, "AB"); assert.equal(d.state, "saved"); assert.equal(io.asked, 0); assert.equal(d.unsaved, false);
});

test("a structural change to an answered slide is never stored: the slide goes back and the edit is handed over", async () => {
  const s = newSlide("ranking"), other = newSlide("text"), { d, log, held } = make([s, other], { [s.id]: 126 });
  const t2 = { ...other, config: { heading: "Kept", body: "" } } as Slide;
  d.change({ slides: [more(s), t2] }); assert.ok(await d.flush());
  assert.deepEqual(log, [[s, t2]]); assert.deepEqual(d.now.slides, [s, t2]); // the unrelated edit is stored
  assert.deepEqual(held, [{ kind: "changed", edited: more(s), people: 126 }]);
});

test("without answers the same change is stored", async () => {
  const s = newSlide("ranking"), { d, log, held } = make([s]); d.change({ slides: [more(s)] }); await d.flush();
  assert.deepEqual(log, [[more(s)]]); assert.equal(held.length, 0);
});

test("deleting an answered slide needs a yes; a slide answered meanwhile comes back to its place", async () => {
  const [a, b, c] = [newSlide("text"), newSlide("qa"), newSlide("text")], one = make([a, b, c], { [b.id]: 3 });
  one.d.change({ slides: [a, c] }); await one.d.flush(); assert.deepEqual(one.d.now.slides.map((s) => s.id), [a.id, b.id, c.id]); assert.equal(one.held[0].kind, "deleted");
  const two = make([a, b, c], { [b.id]: 3 }); two.d.agreeToDelete(b.id); two.d.change({ slides: [a, c] }); await two.d.flush(); assert.deepEqual(two.log.at(-1)!.map((s) => s.id), [a.id, c.id]);
});

test("a failed save keeps the edit, says so, and the next try stores it", async () => {
  const s = newSlide("qa"), { d, io, log } = make([s]); io.fail = 1; io.online = () => false;
  d.change({ slides: [ask(s, "x")] }); assert.equal(await d.flush(), false); assert.equal(d.state, "offline"); assert.ok(d.unsaved);
  assert.ok(await d.flush()); assert.equal(log.length, 1); assert.equal(d.state, "saved"); clearTimeout((d as any).timer);
});

test("an edit made while a save is on its way is stored too, in order", async () => {
  const s = newSlide("qa"), { d, io, log } = make([s]); let go = () => {}; io.slow = new Promise((r) => (go = r));
  d.change({ slides: [ask(s, "1")] }); const f = d.flush(); await new Promise((r) => setTimeout(r, 5)); d.change({ slides: [ask(s, "2")] }); go();
  assert.ok(await f); assert.deepEqual(log.map((l) => (l[0].config as any).question), ["1", "2"]); assert.equal(d.unsaved, false); clearTimeout((d as any).timer);
});

test("an answer that arrives after the author looked still holds the edit back, and the count is up to date", async () => {
  const s = newSlide("scales"), { d, io, log, held } = make([s]); await d.refreshAnswered(); io.counts = { [s.id]: 1 };
  d.change({ slides: [more(s)] }); await d.flush();
  assert.equal(held.length, 1); assert.equal(d.people.get(s.id), 1); assert.deepEqual(log, [[s]]);
});
test("several refused edits are all handed over, none is lost", async () => {
  const [a, b, c] = [newSlide("ranking"), newSlide("scales"), newSlide("qa")], { d, held } = make([a, b, c], { [a.id]: 1, [b.id]: 2, [c.id]: 3 });
  d.change({ slides: [more(a), more(b)] }); await d.flush();
  assert.deepEqual(held.map((h) => h.kind), ["changed", "changed", "deleted"]); assert.deepEqual(d.now.slides, [a, b, c]);
});
test("an order that changes past leaderboards needs a yes, and other edits are stored meanwhile", async () => {
  const q = newSlide("quiz_choice"), board = newSlide("leaderboard"), x = newSlide("text"), { d, log, held } = make([q, board, x], { [q.id]: 4 }), x2 = { ...x, config: { heading: "New", body: "" } } as Slide;
  d.change({ slides: [board, q, x2] }); await d.flush();
  assert.deepEqual(held, [{ kind: "order", order: [board.id, q.id, x.id] }]); assert.deepEqual(log, [[q, board, x2]]);
  d.agreeToOrder([board, q, x2]); d.change({ slides: [board, q, x2] }); await d.flush(); assert.deepEqual(log.at(-1), [board, q, x2]); clearTimeout((d as any).timer);
});
test("two tabs: edits to different slides are both kept", async () => {
  const [a, b] = [newSlide("qa"), newSlide("qa")], { d, io } = make([a, b]), merged: number[] = []; d.onMerged = (c) => merged.push(c.length);
  io.server = { ...io.server, slides: [ask(a, "theirs"), b], title: "Theirs", updatedAt: 9 };
  d.change({ slides: [a, ask(b, "mine")] }); assert.ok(await d.flush());
  assert.deepEqual(io.server.slides.map((s) => (s.config as any).question), ["theirs", "mine"]); assert.equal(io.server.title, "Theirs"); assert.deepEqual(d.now.slides, io.server.slides); assert.deepEqual(merged, [0]);
});
test("two tabs: the same slide changed in both keeps both versions", async () => {
  const a = newSlide("qa"), { d, io } = make([a]), copies: Slide[] = []; d.onMerged = (c) => copies.push(...c);
  io.server = { ...io.server, slides: [ask(a, "theirs")], updatedAt: 9 }; d.change({ slides: [ask(a, "mine")] }); await d.flush();
  assert.deepEqual(io.server.slides.map((s) => (s.config as any).question), ["theirs", "mine"]); assert.equal(io.server.slides[0].id, a.id); assert.equal(copies[0].id, io.server.slides[1].id);
});
test("a save whose reply was lost is recognised as my own, also after more typing", async () => {
  const a = newSlide("qa"), { d, io } = make([a]); let merges = 0; d.onMerged = () => merges++; io.lose = 1;
  d.change({ slides: [ask(a, "one")] }); assert.equal(await d.flush(), false); d.change({ slides: [ask(a, "one two")] }); assert.ok(await d.flush());
  assert.deepEqual(io.server.slides, [ask(a, "one two")]); assert.equal(merges, 0); clearTimeout((d as any).timer);
});

test("a save that fails is tried again after 1, 2, 4 and 8 seconds without a new edit, and says so all the while", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const s = newSlide("qa"), { d, io, log } = make([s]), seen: string[] = []; d.subscribe(() => seen.push(d.state)); io.fail = 5;
  d.change({ slides: [ask(s, "x")] }); t.mock.timers.tick(400); await settle(); assert.equal(d.state, "error"); seen.length = 0;
  for (const [i, wait] of [1000, 2000, 4000, 8000].entries()) { t.mock.timers.tick(wait - 1); await settle(); assert.equal(io.fail, 4 - i, "not before its time"); t.mock.timers.tick(1); await settle(); assert.equal(io.fail, 3 - i); assert.ok(d.unsaved); }
  assert.deepEqual(seen, [], "no flicker between saving and not saved"); t.mock.timers.tick(8000); await settle(); assert.equal(d.state, "saved"); assert.equal(log.length, 1); assert.equal(d.unsaved, false);
});
test("a presentation in the trash is said, and its edits are stored once it is back", async () => {
  const s = newSlide("qa"), { d, io, log } = make([s]); io.fail = 1; io.gone = () => true; d.change({ slides: [ask(s, "x")] }); assert.equal(await d.flush(), false); assert.equal(d.state, "gone"); assert.ok(d.unsaved);
  assert.ok(await d.flush()); assert.equal(log.length, 1); clearTimeout((d as any).timer);
});
