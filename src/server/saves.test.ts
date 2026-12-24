// Saving a presentation while people answer it, over real HTTP and WebSockets (design/RESULTS-INTEGRITY.md). Synthetic data only.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { sleep, startServer } from "./testing/harness.ts";
import type { Presentation, Slide } from "../shared/types.ts";

const server = await startServer();
after(() => server.stop());

const choice = (id: string, labels = ["a", "b"], extra = {}) => ({ id, type: "multiple_choice", config: { question: "Which?", options: labels.map((x) => ({ id: x, label: x.toUpperCase() })), multiple: false, showPercent: true, chart: "bars", ...extra } }) as Slide;
const scales = (id: string, max: number) => ({ id, type: "scales", config: { question: "How much?", statements: [{ id: "s", label: "S" }], min: 1, max, minLabel: "", maxLabel: "", skippable: true } }) as Slide;
const quiz = (id: string) => ({ id, type: "quiz_choice", config: { question: "Right?", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctId: "a", timeLimit: 30, scoring: "fixed" } }) as Slide;
const text = (id: string, heading = "Hi") => ({ id, type: "text", config: { heading, body: "" } }) as Slide;
const board = { id: "lb", type: "leaderboard", config: { title: "Board" } } as Slide;
const url = (p: Presentation) => `/api/presentations/${p.id}`;
const put = (p: Presentation, body: object) => server.api(url(p), "PUT", body);
const stored = async (p: Presentation) => (await server.api(url(p))).body as Presentation;
let n = 0;
/** Puts slide `index` on screen and has `people` phones answer it. */
async function answer(p: Presentation, index: number, payload: unknown, people = 1) {
  const presenter = await server.presenter(p.id), slide = p.slides[index]; presenter.send({ t: "goto", index }); await presenter.until((s) => s.live.slideIndex === index);
  if (slide.type === "quiz_choice") { presenter.send({ t: "quiz-start" }); await presenter.until((s) => s.live.quiz?.phase === "question"); }
  for (let i = 0; i < people; i++) { const a = await server.audience(p.slug, `d${i}`); await a.until((s) => s.slide?.id === slide.id); a.send({ t: "respond", id: `r${n++}`, slideId: slide.id, payload }); await a.message((m) => m.t === "ack" && m.ok); a.close(); }
  return presenter;
}

test("the count of answers an edit can reach needs the presenter login, counts people, and leaves out closed sessions", async () => {
  const words = { id: "w", type: "word_cloud", config: { question: "?", maxPerPerson: 0 } } as Slide, p = await server.deck([choice("q"), words, text("t")]);
  const presenter = await answer(p, 0, { choices: ["a"] }, 2); presenter.send({ t: "new-session" }); presenter.close();
  (await answer(p, 0, { choices: ["b"] })).close(); (await answer(p, 1, { text: "one" })).close(); (await answer(p, 1, { text: "two" })).close();
  assert.equal((await server.api(`${url(p)}/answered`, "GET", undefined, {})).status, 401);
  assert.deepEqual((await server.api(`${url(p)}/answered`)).body, { q: 1, w: 1 }, "the two people of the first session are safe: it kept its own slides"); assert.deepEqual((await server.api(`${url(p)}/guarded`)).body, { people: { q: 1, w: 1 }, legacy: [] }); assert.equal((await server.api(`${url(p)}/guarded`, "GET", undefined, {})).status, 401);
  assert.equal((await server.api("/api/presentations/none/answered")).status, 404);
});

test("a structural change to an answered slide is refused whole; wording and charts are not", async () => {
  const p = await server.deck([choice("q"), text("t")]); (await answer(p, 0, { choices: ["a"] }, 2)).close();
  const before = await stored(p), r = await put(p, { slides: [choice("q", ["a", "b", "c"]), text("t", "Changed")], base: before.updatedAt });
  assert.equal(r.status, 409); assert.equal(r.body.conflict, "answered"); assert.deepEqual(r.body.slides, [{ slideId: "q", kind: "changed", people: 2 }]); assert.deepEqual(r.body.answered, { q: 2 });
  assert.deepEqual(await stored(p), before, "nothing is stored, not even the harmless part");
  const ok = await put(p, { slides: [choice("q", ["b", "a"], { question: "New words", chart: "donut" }), text("t", "Changed")], base: before.updatedAt });
  assert.equal(ok.status, 200); assert.ok(ok.body.updatedAt > before.updatedAt);
  // A client from before this version sends no `base`. The answers are protected all the same.
  assert.equal((await put(p, { slides: [choice("q", ["a"])] })).status, 409);
  // Two slides with the same id must not get past the check.
  assert.equal((await put(p, { slides: [choice("q", ["a", "c"]), choice("q")] })).status, 409);
});

test("deleting an answered slide needs the slide named; the answers stay in the database", async () => {
  const p = await server.deck([choice("q"), text("t")]); (await answer(p, 0, { choices: ["a"] })).close();
  const r = await put(p, { slides: [text("t")] }); assert.equal(r.status, 409); assert.equal(r.body.slides[0].kind, "deleted");
  assert.equal((await put(p, { slides: [text("t")], agreed: { deleted: ["other"] } })).status, 409);
  assert.equal((await put(p, { slides: [text("t")], agreed: { deleted: ["q"] } })).status, 200);
  assert.equal((await put(p, { slides: [choice("q"), text("t")] })).status, 200, "undo brings it back");
  const s = (await server.api(`${url(p)}/sessions`)).body[0]; assert.equal((await server.api(`${url(p)}/sessions/${s.id}/results`)).body.slides[0].respondents, 1);
  // Agreeing to a deletion does not let a changed slide through.
  assert.equal((await put(p, { slides: [choice("q", ["a"]), text("t")], agreed: { deleted: ["q"], order: true } })).status, 409);
});

test("an order that changes past leaderboards needs a yes", async () => {
  const p = await server.deck([quiz("z"), board, text("t")]); (await answer(p, 0, { choice: "a" })).close();
  const r = await put(p, { slides: [board, quiz("z"), text("t")] }); assert.equal(r.status, 409); assert.deepEqual(r.body.slides, [{ slideId: "lb", kind: "standings", people: 0 }]);
  assert.equal((await put(p, { slides: [quiz("z"), text("t"), board] })).status, 200, "same totals");
  assert.equal((await put(p, { slides: [board, quiz("z"), text("t")], agreed: { order: true } })).status, 200);
});

test("two saves from the same version: one is stored, the other gets what was stored", async () => {
  const p = await server.deck([text("a"), text("b")]), base = p.updatedAt;
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => put(p, { slides: [text("a", `v${i}`), text("b")], base })));
  const won = all.filter((r) => r.status === 200), lost = all.filter((r) => r.status === 409);
  assert.equal(won.length, 1); assert.equal(lost.length, 7);
  const now = await stored(p); assert.deepEqual(now, won[0].body); for (const r of lost) { assert.equal(r.body.conflict, "stale"); assert.deepEqual(r.body.current, now); }
  // Saves that follow each other at once still get different versions.
  let v = now.updatedAt; for (let i = 0; i < 20; i++) { const r = await put(p, { title: `t${i}`, base: v }); assert.equal(r.status, 200); assert.ok(r.body.updatedAt > v); v = r.body.updatedAt; }
  // Renaming from the presentation list sends only the title, and keeps slides stored meanwhile.
  assert.deepEqual((await put(p, { title: "Renamed" })).body.slides, now.slides);
});

test("answers and structural edits at the same moment: never an answer under a structure it was not given to", async () => {
  for (let round = 0; round < 12; round++) {
    const p = await server.deck([scales("q", 5)]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "d"); await phone.until((s) => s.slide?.id === "q");
    const id = `race${round}`, send = () => phone.send({ t: "respond", id, slideId: "q", payload: { values: { s: 5 } } }), save = () => put(p, { slides: [scales("q", 10)], base: p.updatedAt });
    let saving: ReturnType<typeof save>; if (round % 2) { send(); saving = save(); } else { saving = save(); send(); }
    const [r, ack] = await Promise.all([saving, phone.message((m) => m.t === "ack" && m.id === id)]), max = ((await stored(p)).slides[0].config as any).max, { q = 0 } = (await server.api(`${url(p)}/answered`)).body;
    assert.deepEqual([r.status, ack.ok, max, q], r.status === 409 ? [409, true, 5, 1] : [200, false, 10, 0]);
    presenter.close(); phone.close();
  }
});

/** A phone on `slide`, its presenter, and how to edit the slide and wait until the phone has it. */
async function onScreen(...slides: Slide[]) {
  const p = await server.deck(slides), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "d"); await phone.until((s) => s.slide?.id === slides[0].id);
  const edit = async (...next: Slide[]) => { const was = phone.state.revision; assert.equal((await put(p, { slides: next })).status, 200); await sleep(40); return { was, now: phone.state.revision as string }; };
  const respond = (id: string, payload: unknown, ...revision: unknown[]) => phone.answer({ id, slideId: slides[0].id, payload, revision: revision.length ? revision[0] : phone.state.revision });
  return { p, presenter, phone, edit, respond, people: async () => (await server.api(`${url(p)}/answered`)).body[slides[0].id] ?? 0, close: () => { presenter.close(); phone.close(); } };
}
const withConfig = (s: Slide, config: object) => ({ ...s, config: { ...s.config, ...config } }) as Slide;

test("an answer to words that changed is refused, although the answers have the same shape; the new question can be answered", async () => {
  const yes = choice("q", ["a", "b"], { question: "Should we migrate?" }), no = withConfig(yes, { question: "Should we NOT migrate?" }), r = await onScreen(yes);
  const { was, now } = await r.edit(no); assert.notEqual(was, now);
  const late = await r.respond("w1", { choices: ["a"] }, was); assert.deepEqual([late.ok, late.code], [false, "changed"]); assert.equal(await r.people(), 0, "nothing was stored");
  assert.equal((await r.respond("w2", { choices: ["a"] })).ok, true);
  // What was accepted stays accepted: the same answer sent again, with its old mark, after a wording fix, is not refused and not counted twice.
  const fixed = await r.edit(withConfig(no, { question: "Should we not migrate?" })); assert.notEqual(fixed.was, fixed.now);
  assert.equal((await r.respond("w2", { choices: ["a"] }, fixed.was)).ok, true); assert.equal(await r.people(), 1); r.close();
});

test("an answer without a revision is refused and stored nowhere; a retry of an accepted one is still confirmed", async () => {
  const r = await onScreen(choice("q"));
  for (const [i, revision] of [undefined, null, 7, "", "made-up", { a: 1 }].entries()) { const a = await r.respond(`o${i}`, { choices: ["a"] }, revision); assert.equal(a.ok, false); assert.equal(a.code, typeof revision === "string" ? "changed" : "outdated", String(revision)); }
  const old = { id: "old", slideId: "q", payload: { choices: ["a"] }, revision: undefined, asked: '["multiple_choice",["a","b"],0,0,0,0,0,0]' }; assert.equal((await r.phone.answer(old)).code, "outdated", "the mark of step 6 does not cover wording");
  assert.equal(await r.people(), 0); assert.equal((await r.respond("good", { choices: ["a"] })).ok, true); assert.equal((await r.respond("good", { choices: ["a"] }, undefined)).ok, true); assert.equal(await r.people(), 1); r.close();
});

test("the revision covers what people read in every type, and not what only the presenter may know", async () => {
  const o = [{ id: "a", label: "A" }, { id: "b", label: "B" }], make = (type: string, config: object) => ({ id: "q", type, config: { question: "One?", ...config } }) as Slide;
  const changes: [Slide, Record<string, unknown>, Record<string, unknown>][] = [ // slide, what makes it another question, what does not
    [choice("q"), { question: "Two?", options: [...o].reverse(), multiple: true }, { chart: "donut", showPercent: false, question: "  Which? " }],
    [make("word_cloud", { maxPerPerson: 1 }), { question: "Two?" }, { maxPerPerson: 3 }],
    [make("open_ended", { multiple: false, voting: false }), { question: "Two?" }, { multiple: true, voting: true }],
    [scales("q", 5), { question: "Two?", max: 7, minLabel: "Never", statements: [{ id: "s", label: "Other" }] }, { skippable: false }],
    [make("ranking", { items: o }), { question: "Two?", items: [o[0], { id: "b", label: "C" }] }, {}],
    [make("qa", { upvoting: true }), { question: "Two?" }, { upvoting: false }],
    [make("guess_number", { min: 0, max: 10, step: 1, correct: 4, tolerance: 1 }), { question: "Two?", max: 20, step: 2 }, { correct: 6, tolerance: 2 }],
    [make("hundred_points", { items: o, budget: 100 }), { question: "Two?", budget: 10 }, {}],
    [make("grid_2x2", { statements: o, xLabel: "x", yLabel: "y", skippable: true }), { question: "Two?", xLabel: "Cost" }, { skippable: false }],
    [make("pin_on_image", { image: "/uploads/a.png" }), { question: "Two?", image: "/uploads/b.png" }, {}],
    [quiz("q"), { question: "Two?", options: [o[0], { id: "b", label: "C" }], timeLimit: 10, scoring: "time" }, { correctId: "b" }],
    [make("quiz_text", { answers: ["yes"], timeLimit: 30, scoring: "fixed" }), { question: "Two?", timeLimit: 10 }, { answers: ["no"] }],
  ];
  for (const [s, different, same] of changes) {
    const r = await onScreen(s); assert.match(r.phone.state.revision, /^[\w-]{16}$/);
    for (const [k, v] of Object.entries(same)) { const { was, now } = await r.edit(withConfig(s, { [k]: v })); assert.equal(was, now, `${s.type}.${k} must not change it`); }
    const { now: first } = await r.edit(s), seen = new Set([first]);
    for (const [k, v] of Object.entries(different)) { const { now } = await r.edit(withConfig(s, { [k]: v })); assert.ok(!seen.has(now), `${s.type}.${k} must change it`); seen.add(now); }
    assert.equal((await r.edit(s)).now, first, "edited and edited back is the same question"); r.close();
  }
});

test("a revision belongs to one slide, one session and one round of voting", async () => {
  const p = await server.deck([choice("q"), choice("q2")]), presenter = await server.presenter(p.id); let phone = await server.audience(p.slug, "d"); const marks = [phone.state.revision];
  const send = (id: string, slideId: string, revision: string) => phone.answer({ id, slideId, payload: { choices: ["a"] }, revision });
  presenter.send({ t: "goto", index: 1 }); await phone.until((s) => s.slide?.id === "q2"); marks.push(phone.state.revision); assert.notEqual(marks[0], marks[1], "two slides with the same words");
  assert.equal((await send("a", "q", marks[0])).code, "moved"); assert.equal((await send("b", "q2", marks[0])).code, "changed");
  assert.equal((await send("c", "q2", marks[1])).ok, true); presenter.send({ t: "clear-slide" }); await phone.until((s) => s.revision !== marks[1] && s.mine.length === 0); marks.push(phone.state.revision);
  assert.equal((await send("c", "q2", marks[1])).code, "changed", "a deleted answer does not come back with a late retry");
  await server.restart(); const again = await server.presenter(p.id); phone = await server.audience(p.slug, "d"); assert.equal(phone.state.revision, marks[2], "a restart does not make people answer again");
  assert.equal((await send("d", "q2", marks[2])).ok, true);
  again.send({ t: "new-session" }); await again.until((s) => s.live.opening); again.send({ t: "goto", index: 1 }); phone = await server.audience(p.slug, "d"); await phone.until((s) => s.slide?.id === "q2");
  assert.ok(!marks.includes(phone.state.revision)); assert.equal((await send("e", "q2", marks[2])).code, "changed", "an answer kept on a phone does not enter the next session");
  assert.equal((await send("d", "q2", marks[2])).ok, true, "it was accepted in its own session"); assert.equal(phone.state.mine.length, 0, "and is not counted in this one"); again.close(); phone.close();
});

test("a phone that was offline while the question changed: its late answer is refused, and it can answer what is there now", async () => {
  const s = choice("q"), r = await onScreen(s), kept = r.phone.state.revision; r.phone.close(); await sleep(60);
  assert.equal((await put(r.p, { slides: [withConfig(s, { question: "Which one now?" })] })).status, 200);
  const back = await server.audience(r.p.slug, "d"), send = (id: string, revision: string) => back.answer({ id, slideId: "q", payload: { choices: ["b"] }, revision });
  assert.equal((await send("off1", kept)).code, "changed"); assert.equal((await send("off2", back.state.revision)).ok, true); back.close(); r.close();
});

test("words edited while many answers arrive: every answer is under the words it was given to", async () => {
  for (let round = 0; round < 8; round++) {
    const one = choice("q", ["a", "b"], { question: "One?" }), two = withConfig(one, { question: "Two?" }), p = await server.deck([one]), presenter = await server.presenter(p.id);
    const phones = await Promise.all(Array.from({ length: 6 }, (_, i) => server.audience(p.slug, `d${i}`))); await Promise.all(phones.map((c) => c.until((s) => s.slide?.id === "q")));
    const first = phones[0].state.revision, saving = round % 2 ? null : put(p, { slides: [two] });
    phones.forEach((c, i) => c.send({ t: "respond", id: `m${round}-${i}`, slideId: "q", payload: { choices: ["a"] }, revision: first })); await (saving ?? put(p, { slides: [two] }));
    const acks = await Promise.all(phones.map((c, i) => c.message((m) => m.id === `m${round}-${i}`))), ok = acks.filter((a) => a.ok).length;
    assert.ok(acks.every((a) => a.ok || a.code === "changed")); assert.equal((await server.api(`${url(p)}/answered`)).body.q ?? 0, ok, "stored exactly what was confirmed");
    const late = await server.audience(p.slug, "late"); late.send({ t: "respond", id: `z${round}`, slideId: "q", payload: { choices: ["a"] }, revision: first }); assert.equal((await late.message((m) => m.id === `z${round}`)).code, "changed"); [...phones, late, presenter].forEach((c) => c.close());
  }
});

test("the protection survives a restart, and a refused save does not disturb the room", async () => {
  const p = await server.deck([choice("q"), text("t")]), presenter = await answer(p, 0, { choices: ["b"] }); const frames = presenter.frames.length;
  assert.equal((await put(p, { slides: [choice("q", ["a"]), text("t")] })).status, 409); assert.equal(presenter.frames.slice(frames).filter((f) => JSON.parse(f).presentation?.slides[0].config.options.length === 1).length, 0);
  await server.restart(); assert.equal((await put(p, { slides: [choice("q", ["a"]), text("t")] })).status, 409);
});
