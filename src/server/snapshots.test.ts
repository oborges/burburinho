// Each session keeps its own slides (design/RESULTS-INTEGRITY.md part 3), over real HTTP and WebSockets. Synthetic data only.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { sleep, startServer, type Client } from "./testing/harness.ts";
import { SLIDES, newSlide } from "../shared/slides.ts";
import type { Presentation, Slide, SlideType } from "../shared/types.ts";

const server = await startServer();
after(() => server.stop());

const o = (...l: string[]) => l.map((x) => ({ id: x, label: x.toUpperCase() }));
const choice = (id: string, question = "Which?", labels = ["a", "b"]) => ({ id, type: "multiple_choice", config: { question, options: o(...labels), multiple: false, showPercent: true, chart: "bars" } }) as Slide;
const quiz = (id: string) => ({ id, type: "quiz_choice", config: { question: `Quiz ${id}`, options: o("a", "b"), correctId: "a", timeLimit: 30, scoring: "fixed" } }) as Slide;
const text = (id: string, heading = "Hi") => ({ id, type: "text", notes: "SECRET-NOTE", config: { heading, body: "" } }) as Slide;
const board = (id: string) => ({ id, type: "leaderboard", config: { title: "Board" } }) as Slide;
const url = (p: Presentation) => `/api/presentations/${p.id}`;
const put = (p: Presentation, slides: Slide[], agreed = {}) => server.api(url(p), "PUT", { slides, agreed });
const saved = async (p: Presentation, slides: Slide[], agreed = {}) => { const r = await put(p, slides, agreed); assert.equal(r.status, 200, JSON.stringify(r.body)); await sleep(30); };
const list = async (p: Presentation) => (await server.api(`${url(p)}/sessions`)).body as { id: string; legacy: boolean; participants: number }[];
const results = async (p: Presentation, i = 0) => (await server.api(`${url(p)}/sessions/${(await list(p))[i].id}/results`)).body;
const csv = async (p: Presentation, i = 0) => { const r = await fetch(`${server.base}${url(p)}/sessions/${(await list(p))[i].id}/export.csv`, { headers: { cookie: server.cookie } }); return Buffer.from(await r.arrayBuffer()).toString("hex") + r.headers.get("content-disposition"); };
const line = (r: any) => r.slides.map((s: any) => `${s.slideId}:${s.state}:${s.respondents}`).join(" ");
let n = 0;
async function on(presenter: Client, index: number) {
  presenter.send({ t: "goto", index }); await presenter.until((s) => !s.live.opening && s.live.slideIndex === index);
  if (presenter.state.live.quiz?.phase === "lobby") { presenter.send({ t: "quiz-start" }); await presenter.until((s) => s.live.quiz?.phase === "question"); }
}
async function say(phone: Client, slideId: string, payload: unknown) { await phone.until((s) => s.slide?.id === slideId); const a = await phone.answer({ id: `s${n++}`, slideId, payload, revision: phone.state.revision }); assert.equal(a.ok, true, a.error); }
const newSession = async (c: Client) => { c.send({ t: "new-session" }); await c.until((s) => s.live.opening); };
const db = (p: string) => new DatabaseSync(p, { readOnly: true });

/** One valid answer for each type that takes answers. */
const ANSWER: { [K in SlideType]?: (c: any) => unknown } = {
  multiple_choice: (c) => ({ choices: [c.options[0].id] }), word_cloud: () => ({ text: "word" }), open_ended: () => ({ text: "=open" }), qa: () => ({ text: "why?" }),
  scales: (c) => ({ values: Object.fromEntries(c.statements.map((s: any) => [s.id, c.min])) }), ranking: (c) => ({ order: c.items.map((i: any) => i.id) }), guess_number: (c) => ({ value: c.min }),
  hundred_points: (c) => ({ points: { [c.items[0].id]: c.budget } }), grid_2x2: (c) => ({ values: Object.fromEntries(c.statements.map((s: any) => [s.id, { x: 0.2, y: 0.8 }])) }), pin_on_image: () => ({ x: 0.5, y: 0.5 }),
  quiz_choice: (c) => ({ choice: c.correctId }), quiz_text: (c) => ({ text: c.answers[0] }),
};

test("all 14 types, with and without answers: results, CSV and leaderboards are the same after every later edit", async () => {
  const types = Object.keys(SLIDES) as SlideType[]; assert.equal(types.length, 14);
  const slides = [...types.filter((t) => t !== "leaderboard"), "leaderboard" as SlideType].map((t) => { const s = newSlide(t) as any; s.id = `x-${t}`; if (t === "pin_on_image") s.config.image = "/uploads/a.png"; if (t === "quiz_text") s.config.answers = ["yes"]; return s as Slide; });
  const empty = slides.map((s) => ({ ...structuredClone(s), id: `${s.id}-0` }) as Slide), p = await server.deck([...slides, ...empty]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "one");
  for (const [i, s] of slides.entries()) { await on(presenter, i); const a = ANSWER[s.type]; if (a) await say(phone, s.id, a(s.config)); }
  await newSession(presenter); presenter.close(); phone.close();
  const before = await results(p, 1), file = await csv(p, 1);
  assert.equal(before.slides.length, 28); assert.equal(before.legacy, false); assert.equal(before.lost, 0); assert.equal(before.responses.length, 12); assert.ok(!JSON.stringify(before).includes("notes"));
  assert.equal(before.slides.find((s: any) => s.slideId === "x-leaderboard").aggregate.rows[0].points > 0, true);
  assert.ok(before.slides.slice(0, 14).every((s: any) => s.state === "shown")); assert.ok(before.slides.slice(14).every((s: any) => s.state === "unseen" && s.respondents === 0));
  const same = async (what: string) => { assert.deepEqual(await results(p, 1), before, what); assert.equal(await csv(p, 1), file, `CSV, byte for byte: ${what}`); };
  // None of these asks anything any more: the closed session is out of reach.
  await saved(p, [...slides, ...empty].reverse()); await same("other order");
  await saved(p, slides.map((s) => ({ ...newSlide(s.type), id: s.id }) as Slide)); await same("every slide changed inside");
  await saved(p, slides.map((s) => ({ ...newSlide("text"), id: s.id }) as Slide)); await same("every slide another type");
  await saved(p, [text("only")]); await same("everything deleted");
  await server.api(url(p), "PUT", { title: "Renamed", theme: "midnight" }); await same("another title and theme");
  await server.api(url(p), "DELETE"); assert.equal((await server.api(`${url(p)}/sessions`)).status, 404); await server.api(`/api/trash/${p.id}/restore`, "POST"); await same("to the trash and back");
  await server.restart(); await same("after a restart");
});

test("words edited while people answer: the last version is shown, both are listed, and an edit off screen changes nothing", async () => {
  const p = await server.deck([choice("q", "One?"), text("t")]), presenter = await server.presenter(p.id), a = await server.audience(p.slug, "a"), b = await server.audience(p.slug, "b");
  await say(a, "q", { choices: ["a"] }); await saved(p, [choice("q", "Two?"), text("t")]); await b.until((s) => s.slide.config.question === "Two?"); await say(b, "q", { choices: ["b"] });
  let q = (await results(p)).slides[0]; assert.equal(q.slide.config.question, "Two?"); assert.deepEqual(q.wordings.map((w: any) => [w.slide.config.question, w.people]), [["One?", 1], ["Two?", 1]]); assert.deepEqual(q.aggregate.counts, { a: 1, b: 1 });
  await on(presenter, 1); await saved(p, [choice("q", "Three?"), text("t")]); q = (await results(p)).slides[0]; assert.equal(q.slide.config.question, "Two?", "nobody saw the third");
  await on(presenter, 0); assert.equal((await results(p)).slides[0].slide.config.question, "Two?", "on screen, but nobody answered it");
  [presenter, a, b].forEach((c) => c.close());
});

test("typing makes one version, not one for each key; an answered version is never replaced", async () => {
  const p = await server.deck([choice("q", "W")]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a");
  for (const w of ["Wh", "Whi", "Whic", "Which"]) await saved(p, [choice("q", w)]);
  await phone.until((s) => s.slide.config.question === "Which"); await say(phone, "q", { choices: ["a"] }); for (const w of ["Which ", "Which one", "Which one?"]) await saved(p, [choice("q", w)]);
  const d = db(server.db), sid = (await list(p))[0].id, rows = d.prepare("SELECT slide, version FROM session_shown WHERE session_id = ? ORDER BY version").all(sid) as any[]; d.close();
  assert.deepEqual(rows.map((r) => JSON.parse(r.slide).config.question), ["Which", "Which one?"]); presenter.close(); phone.close();
});

test("the open session is still protected: structure, deletion, order, and a slide that comes back changed", async () => {
  const deck = [quiz("z"), board("l"), choice("q"), text("t")], p = await server.deck(deck), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a");
  await on(presenter, 0); await say(phone, "z", { choice: "a" }); await on(presenter, 2); await say(phone, "q", { choices: ["a"] });
  const other = choice("q", "Which?", ["a", "c"]), kinds = async (s: Slide[], agreed = {}) => { const r = await put(p, s, agreed); return [r.status, ...(r.body.slides ?? []).map((x: any) => x.kind)].filter((x) => typeof x !== "object"); };
  assert.deepEqual(await kinds([deck[0], deck[1], other, deck[3]]), [409, "changed"]); assert.deepEqual(await kinds([deck[0], deck[1], deck[3]]), [409, "deleted"]); assert.deepEqual(await kinds([deck[1], deck[0], deck[2], deck[3]]), [409, "standings"]);
  // Deleted on purpose while it is on screen: it leaves the room, and stays in the results where it was.
  await saved(p, [deck[0], deck[1], deck[3]], { deleted: ["q"] }); let r = await results(p); assert.equal(line(r), "z:shown:1 l:unseen:0 q:removed:1 t:shown:0"); assert.equal(r.lost, 0); assert.match(Buffer.from((await csv(p)).slice(0, 2000), "hex").toString(), /3,Which\?,Multiple choice,Participant 1,A,/);
  assert.deepEqual(await kinds([deck[0], deck[1], other, deck[3]]), [409, "changed"], "it comes back, but as another question"); assert.equal((await put(p, deck)).status, 200, "undo");
  r = await results(p); assert.equal(line(r), "z:shown:1 l:unseen:0 q:shown:1 t:shown:0");
  // A quiz deleted during the session leaves its leaderboards, as the room saw.
  assert.equal(r.slides[1].aggregate.rows[0].points, 1000); await saved(p, deck.slice(1), { deleted: ["z"], order: true }); r = await results(p); assert.equal(r.slides[0].state, "removed"); assert.equal(r.slides[1].aggregate.rows.length, 0);
  await newSession(presenter); await saved(p, [other, board("l")]); assert.equal(line(await results(p, 1)), line(r), "closed: nothing asks, nothing moves"); presenter.close(); phone.close();
});

test("after the end an edit is for next time; Resume goes on with the slides as they are now", async () => {
  const p = await server.deck([choice("q"), text("t")]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a"); await say(phone, "q", { choices: ["a"] });
  presenter.send({ t: "end", on: true }); await presenter.until((s) => s.live.ended); const before = await results(p);
  await saved(p, [text("new"), choice("q", "Other words"), text("t")]); assert.deepEqual(await results(p), before);
  assert.equal((await put(p, [text("new"), choice("q", "Other words", ["a"]), text("t")])).status, 409, "it can be resumed, so its answers are still protected");
  presenter.send({ t: "end", on: false }); await presenter.until((s) => !s.live.ended); await sleep(40); assert.equal(line(await results(p)), "new:unseen:0 q:shown:1 t:unseen:0"); presenter.close(); phone.close();
});

test("a rehearsal leaves no trace; opening the window starts nothing; a presenter alone does not make a legacy session", async () => {
  const p = await server.deck([text("a"), choice("q"), text("c")]), alone = await server.presenter(p.id, true), count = () => { const d = db(server.db), x = d.prepare("SELECT COUNT(*) AS n FROM session_decks d JOIN sessions s ON s.id = d.session_id WHERE s.presentation_id = ?").get(p.id) as any; d.close(); return x.n; };
  assert.equal(count(), 0); await on(alone, 2); assert.equal(count(), 1); alone.close(); await sleep(60);
  await saved(p, [text("a", "New"), choice("q"), text("c")]); const again = await server.presenter(p.id, true); assert.equal(again.state.live.opening, true); assert.equal(count(), 0);
  const phone = await server.audience(p.slug, "x"); assert.equal(count(), 1); await on(again, 0); const r = await results(p); assert.equal(line(r), "a:shown:0 q:unseen:0 c:unseen:0"); assert.equal(r.slides[0].slide.config.heading, "New"); assert.equal((await list(p))[0].legacy, false); again.close(); phone.close();
});

test("a window left open after everybody went does not write edits into the session", async () => {
  const p = await server.deck([choice("q", "Seen")]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a"); await say(phone, "q", { choices: ["a"] }); presenter.close(); phone.close(); await sleep(80);
  await saved(p, [choice("q", "Edited at home")]); assert.equal((await results(p)).slides[0].slide.config.question, "Seen");
});

test("a restart in the middle, and a retry of an accepted answer, keep one answer under its version", async () => {
  const p = await server.deck([choice("q")]), presenter = await server.presenter(p.id); let phone = await server.audience(p.slug, "a"); const revision = phone.state.revision, m = { id: `keep${n++}`, slideId: "q", payload: { choices: ["a"] }, revision };
  assert.equal((await phone.answer(m)).ok, true); presenter.close(); phone.close(); await server.restart(); const back = await server.presenter(p.id); phone = await server.audience(p.slug, "a"); assert.equal((await phone.answer(m)).ok, true);
  const r = await results(p); assert.equal(line(r), "q:shown:1"); assert.equal(r.responses.length, 1); assert.deepEqual(r.slides[0].wordings, []); back.close(); phone.close();
});

test("a copy that cannot be written: the answer still counts, and the session says that its slides are not known", async () => {
  const p = await server.deck([choice("q", "First"), text("t")]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a"); await phone.until((s) => s.slide?.id === "q");
  const d = new DatabaseSync(server.db); d.exec("PRAGMA busy_timeout = 2000; ALTER TABLE session_shown RENAME TO broken"); 
  await say(phone, "q", { choices: ["a"] }); d.exec("ALTER TABLE broken RENAME TO session_shown"); d.close(); assert.match(server.stderr(), /could not be kept/);
  assert.equal((await list(p))[0].legacy, true); assert.equal((await results(p)).legacy, true); assert.deepEqual((await server.api(`${url(p)}/guarded`)).body, { people: { q: 1 }, legacy: ["q"] });
  await newSession(presenter); assert.equal((await put(p, [choice("q", "First", ["a"]), text("t")])).status, 409, "and stays protected after it is closed"); presenter.close(); phone.close();
});

test("the workspace never draws old answers on a question that changed since", async () => {
  const p = await server.deck([text("t"), choice("q"), choice("r", "Other")]), presenter = await server.presenter(p.id), phone = await server.audience(p.slug, "a"), cover = async () => (await server.api("/api/workspace")).body.presentations.find((x: any) => x.id === p.id).cover;
  await on(presenter, 1); await say(phone, "q", { choices: ["a"] }); await newSession(presenter); presenter.close(); phone.close(); assert.deepEqual((await cover()).results, { counts: { a: 1, b: 0 }, voters: 1 });
await saved(p, [text("t"), { ...choice("q"), config: { ...choice("q").config, chart: "donut" } } as Slide, choice("r", "Other")]); assert.equal((await cover()).results.voters, 1, "another chart is the same question");
  await saved(p, [text("t"), choice("q", "New words"), choice("r", "Other")]); assert.equal((await cover()).slide.id, "t", "other words are another question"); assert.equal((await cover()).results, null);
  await saved(p, [text("t"), choice("q", "New words", ["a", "c"]), choice("r", "Other")]); assert.equal((await cover()).slide.id, "t"); assert.equal((await cover()).results, null);
});

const table = async (p: Presentation, i = 0) => Buffer.from((await csv(p, i)).split("attachment")[0]!, "hex").toString().replace("\uFEFF", "").split("\r\n").map((l) => l.split(",").slice(0, 5).join("|"));
const named = (question: string, a: string, b: string) => ({ ...choice("q", question), config: { ...choice("q", question).config, options: [{ id: "a", label: a }, { id: "b", label: b }] } }) as Slide;

test("a question reworded after people answered: later words that nobody answered never stand over those answers", async () => {
  const yes = named("Do you approve the proposal?", "Yes", "No"), no = named("Do you reject the proposal?", "No way", "Of course"), p = await server.deck([yes, text("t")]), presenter = await server.presenter(p.id), people = [await server.audience(p.slug, "a"), await server.audience(p.slug, "b"), await server.audience(p.slug, "c")]; // in this order: the CSV numbers people as they joined
  for (const c of people) await say(c, "q", { choices: ["a"] });
  const before = await table(p); assert.equal(before[1], "1|Do you approve the proposal?|Multiple choice|Participant 1|Yes");
  await saved(p, [no, text("t")]); await people[0]!.until((s) => s.slide?.config.question === "Do you reject the proposal?");
  const right = async (what: string, i = 0) => {
    const r = await results(p, i), q = r.slides[0]; assert.equal(q.slide.config.question, "Do you approve the proposal?", what); assert.equal(q.slide.config.options[0].label, "Yes", what); assert.deepEqual(q.wordings, [], what); assert.deepEqual(q.aggregate.counts, { a: 3, b: 0 });
    assert.ok(r.responses.every((x: any) => x.answer === "Yes" && x.question === "Do you approve the proposal?" && x.wording === null), what); assert.deepEqual(await table(p, i), before, what);
  };
  await right("edited on screen"); await right("loaded again");
  presenter.close(); people.forEach((c) => c.close()); await server.restart(); await right("after a restart");
  const again = await server.presenter(p.id); await right("presented again"); await newSession(again); again.close(); await right("closed", 1);
  await saved(p, [text("other")]); await right("the slide deleted later", 1);
});

test("several wordings with answers: each answer keeps its own words on the page and in the CSV, and each version its own numbers", async () => {
  const p = await server.deck([named("Do you approve?", "Yes", "No")]), presenter = await server.presenter(p.id), a = await server.audience(p.slug, "a"), b = await server.audience(p.slug, "b"), c = await server.audience(p.slug, "c"); // in this order: the CSV numbers people as they joined
  await say(a!, "q", { choices: ["a"] }); await say(b!, "q", { choices: ["b"] });
  await saved(p, [named("Do you reject?", "Reject", "Keep")]); await c!.until((s) => s.slide?.config.question === "Do you reject?"); await say(c!, "q", { choices: ["a"] });
  await saved(p, [named("Never answered", "X", "Y")]); await c!.until((s) => s.slide?.config.question === "Never answered");
  const right = async () => {
    const r = await results(p), q = r.slides[0]; assert.equal(q.slide.config.question, "Do you reject?"); assert.deepEqual(q.aggregate.counts, { a: 2, b: 1 });
    assert.deepEqual(q.wordings.map((w: any) => [w.slide.config.question, w.people, w.aggregate.counts]), [["Do you approve?", 2, { a: 1, b: 1 }], ["Do you reject?", 1, { a: 1, b: 0 }]]);
    assert.deepEqual(r.responses.map((x: any) => [x.answer, x.wording]), [["Yes", 0], ["No", 0], ["Reject", 1]]);
    assert.deepEqual(await table(p), ["Slide #|Slide|Type|Participant|Answer", "1|Do you approve?|Multiple choice|Participant 1|Yes", "1|Do you approve?|Multiple choice|Participant 2|No", "1|Do you reject?|Multiple choice|Participant 3|Reject"]);
  };
  await right(); [presenter, a!, b!, c!].forEach((x) => x.close()); await server.restart(); await right();
});

test("a vote survives a restart and comes back to the phone that gave it, not to the others", async () => {
  const p = await server.deck([{ id: "o", type: "open_ended", config: { question: "Why?", multiple: true, voting: true } } as Slide]), presenter = await server.presenter(p.id), [a, b] = await Promise.all(["a", "b"].map((d) => server.audience(p.slug, d)));
  await say(a!, "o", { text: "Because" }); const { id } = (await b!.until((s) => s.shared?.items.length === 1)).shared.items[0];
  b!.send({ t: "upvote", responseId: id, on: true, from: "t", n: 1 }); await b!.until((s) => s.votes[0] === id); [presenter, a!, b!].forEach((x) => x.close()); await server.restart();
  const back = await server.audience(p.slug, "b"), other = await server.audience(p.slug, "a"); (await server.presenter(p.id)); await back.until((s) => s.shared?.items[0]?.upvotes === 1); assert.deepEqual(back.state.votes, [id]); assert.deepEqual(other.state.votes, []);
  back.send({ t: "upvote", responseId: id, on: true, from: "t", n: 1 }); assert.equal((await back.message((m) => m.t === "vote")).on, true); await sleep(250); assert.equal(back.state.shared.items[0].upvotes, 1, "the same request after the restart");
});
