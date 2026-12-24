// Integration tests for role isolation. They run the real server in a child process and read the raw frames each role
// receives over a real WebSocket. Synthetic data only; every private value in the deck starts with SECRET-.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { Client, sleep, startServer, type TestServer } from "./testing/harness.ts";
import type { Slide, SlideType } from "../shared/types.ts";

const server = await startServer();
after(() => server.stop());

// ---------- synthetic deck: all 14 types, each with private notes and an unknown config key ----------
const AB = [{ id: "a", label: "Alpha", note: "SECRET-ITEM" }, { id: "b", label: "Beta" }] as { id: string; label: string }[];
const CONFIGS: Record<SlideType, object> = {
  text: { heading: "Q-text", body: "Body" },
  multiple_choice: { question: "Q-multiple_choice", options: AB, multiple: false, showPercent: true, chart: "bars" },
  word_cloud: { question: "Q-word_cloud", maxPerPerson: 3 },
  open_ended: { question: "Q-open_ended", multiple: true, voting: true },
  scales: { question: "Q-scales", statements: AB, min: 1, max: 5, minLabel: "lo", maxLabel: "hi", skippable: true },
  ranking: { question: "Q-ranking", items: AB },
  qa: { question: "Q-qa", upvoting: true },
  guess_number: { question: "Q-guess_number", min: 0, max: 1000, step: 1, correct: 637, tolerance: 5 },
  hundred_points: { question: "Q-hundred_points", items: AB, budget: 100 },
  grid_2x2: { question: "Q-grid_2x2", statements: AB, xLabel: "x", yLabel: "y", skippable: true },
  pin_on_image: { question: "Q-pin_on_image", image: "/uploads/synthetic.png" },
  quiz_choice: { question: "Q-quiz_choice", options: AB, correctId: "b", timeLimit: 60, scoring: "fixed" },
  quiz_text: { question: "Q-quiz_text", answers: ["SECRET-ANSWER"], timeLimit: 60, scoring: "fixed" },
  leaderboard: { title: "Q-leaderboard" },
};
const TYPES = Object.keys(CONFIGS) as SlideType[];
const QUIZZES = ["quiz_choice", "quiz_text"] as const;
const slideOf = (type: SlideType, id: string = type) => ({ id, type, notes: `SECRET-NOTE-${type}`, config: { ...CONFIGS[type], internal: `SECRET-EXTRA-${type}` } }) as unknown as Slide;
const PAYLOAD: Partial<Record<SlideType, unknown>> = {
  multiple_choice: { choices: ["a"] }, word_cloud: { text: "word" }, open_ended: { text: "An idea" }, scales: { values: { a: 4, b: null } },
  ranking: { order: ["b", "a"] }, qa: { text: "A question?" }, guess_number: { value: 640 }, hundred_points: { points: { a: 60, b: 40 } },
  grid_2x2: { values: { a: { x: 0.2, y: 0.8 } } }, pin_on_image: { x: 0.5, y: 0.5 }, quiz_choice: { choice: "b" }, quiz_text: { text: "secret answer" },
};
let n = 0;
const uid = () => `synthetic-${++n}`;

// ---------- a room with every role ----------
async function room(slides: Slide[], people = 2) {
  const p = await server.deck(slides);
  const { token } = (await server.api(`/api/presentations/${p.id}/projector`, "POST")).body;
  const projector = async (headers?: Record<string, string>) => { const c = await server.raw(headers); c.send({ t: "hello-projector", token }); await c.until(() => true, "projector state"); screens.push(c); return c; };
  const join = async (device: string) => { const c = await server.audience(p.slug, device); phones.push(c); return c; };
  const screens: Client[] = [], phones: Client[] = [];
  const presenter = await server.presenter(p.id), screen = await projector();
  for (let i = 0; i < people; i++) await join(`device-${i}`);
  const at = (type: string) => slides.findIndex((s) => s.id === type || s.type === type);
  const everyone = async (ok: (s: any) => boolean, what: string) => { for (const c of [presenter, ...screens, ...phones]) if (!c.closed) await c.until(ok, what); };
  const say = async (m: any, ok: (s: any) => boolean, what = JSON.stringify(m)) => { presenter.send(m); await everyone(ok, what); };
  const goto = (type: string) => say({ t: "goto", index: at(type) }, (s) => s.live.slideIndex === at(type));
  const answer = async (c: Client, type: SlideType, payload = PAYLOAD[type], slideId: string = type) => { const id = uid(); c.send({ t: "respond", id, slideId, payload }); const ack = await c.message((m) => m.t === "ack" && m.id === id, "ack"); return { id, ack }; };
  const openQuiz = async () => { await say({ t: "quiz-start" }, (s) => s.live.quiz?.phase === "countdown"); await everyone((s) => s.live.quiz?.phase === "question", "question"); };
  const internalIds = async () => {
    const all = (await server.api(`/api/presentations/${p.id}/sessions`)).body as { id: string }[], ids: string[] = [p.id];
    for (const s of all) ids.push(s.id, ...(await server.api(`/api/presentations/${p.id}/sessions/${s.id}/results`)).body.participants.map((x: any) => x.id));
    return ids;
  };
  /** Checks every frame the projector and phones have received since they connected. */
  const audit = async () => { const ids = await internalIds(); for (const c of screens) auditFrames(c, "projector", ids, slides); for (const c of phones) auditFrames(c, "audience", ids, slides); };
  return { p, token, presenter, screen, phones, screens, projector, join, say, goto, answer, openQuiz, everyone, audit, close: () => [presenter, ...screens, ...phones].forEach((c) => c.close()) };
}

/** Every key path in a value; array positions collapse to [], and id-keyed maps to {}. */
function paths(v: any, at = ""): string[] {
  if (Array.isArray(v)) return v.flatMap((x) => paths(x, at + "[]"));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => { const here = /\.(counts|scores|totals)$/.test(at) && at.startsWith(".results") ? `${at}.{}` : `${at}.${k}`; return [here, ...paths(x, here)]; });
  return [];
}
const each = (base: string, ...keys: string[]) => [base, ...keys.map((k) => `${base}.${k}`)];
const COMMON = [".t", ".theme", ".total", ...each(".live", "slideIndex", "showResults", "responding", "countdownEndsAt", "qaVisible", "showJoin", "opening", "ended", "joinLarge"), ...each(".live.quiz", "slideId", "phase", "startedAt", "endsAt"),
  ...each(".counts", "participants", "responded"), ...each(".slide", "id", "type", "config")];
const lists = (base: string) => ["options", "statements", "items"].flatMap((l) => each(`${base}.${l}`).concat(`${base}.${l}[].id`, `${base}.${l}[].label`));
const keys = (base: string, names: string) => names.split(" ").map((k) => `${base}.${k}`);
const ALLOWED = {
  audience: new Set([...COMMON, ...lists(".slide.config"), ".title", ".revision", ...each(".me", "name", "avatar"), ".mine", ".mine[].id", ".mine[].elapsedMs",
    ...keys(".slide.config", "question multiple maxPerPerson voting min max minLabel maxLabel skippable upvoting step budget xLabel yLabel image timeLimit scoring title heading"),
    ...each(".shared", "kind", "items", "questions"), ...["items", "questions"].flatMap((l) => keys(`.shared.${l}[]`, "id text upvotes")), ".shared.questions[].answered",
    ...each(".standing", "total", "rank", "players"), ...each(".standing.answer", "given", "correct", "points"), ".votes"]),
  projector: new Set([...COMMON, ".title", ...lists(".slide.config"), ...each(".join", "code", "slug", "base"),
    ...keys(".slide.config", "question multiple showPercent chart voting min max minLabel maxLabel correct xLabel yLabel image correctId answers timeLimit title heading body"),
    ...each(".results", "counts", "voters", "words", "items", "statements", "scores", "questions", "n", "hist", "within", "mean", "median", "totals", "pins", "answered", "correct", "wrong", "rows"),
    ".results.counts.{}", ".results.scores.{}", ".results.totals.{}", ...keys(".results.words[]", "text count"), ...keys(".results.items[]", "id text upvotes"), ...keys(".results.questions[]", "id text upvotes answered"),
    ...keys(".results.statements[]", "id n mean hist points mean.x mean.y points[].x points[].y"), ...keys(".results.pins[]", "x y"), ...keys(".results.rows[]", "rank name avatar points gained")]),
};

function auditFrames(c: Client, role: "projector" | "audience", internalIds: string[], slides: Slide[]) {
  for (const frame of c.frames) {
    const m = JSON.parse(frame);
    if (m.t === "vote" && role === "audience") { assert.deepEqual(Object.keys(m).filter((k) => !["t", "responseId", "n", "ok", "on", "code"].includes(k)), [], "a reply to a vote has only the sender's own vote"); continue; }
    if (!m.t.endsWith("-state")) { assert.ok(["ack", "reaction", "error", ...(role === "projector" ? ["beat"] : [])].includes(m.t), frame); continue; }
    assert.equal(m.t, `${role}-state`);
    const extra = paths(m).filter((x) => !ALLOWED[role].has(x));
    assert.deepEqual(extra, [], `${role} received fields that are not on the allowlist`);
    for (const id of internalIds) assert.ok(!frame.includes(id), `${role} received an internal id`);
    assert.ok(!/SECRET-(NOTE|EXTRA|ITEM)/.test(frame), `${role} received private slide data`);
    assert.ok(!frame.includes(server.cookie.split("=")[1]), `${role} received an admin credential`);
    const i = m.live.slideIndex, type = m.slide?.type as SlideType | undefined;
    for (const [k, s] of slides.entries()) if (k !== i) { const title = `"Q-${s.type}"`; assert.ok(slides[i]?.type === s.type || !frame.includes(title), `${role} received slide ${k} while on ${i}`); }
    if (role === "projector") assert.equal(m.title !== null, m.live.opening || m.live.ended, "the title is for the opening and the closing");
    if (m.live.opening || m.live.ended) assert.ok(m.slide === null && (role === "audience" || m.results === null), `${role} received a slide before the start or after the end`);
    if (!type) continue;
    const quiz = type.startsWith("quiz"), phase = m.live.quiz?.slideId === m.slide.id ? m.live.quiz.phase : null, revealed = phase === "reveal";
    const hidden = !m.live.showResults && !["text", "leaderboard"].includes(type) && !quiz;
    if (role === "audience") {
      if (quiz && !revealed) assert.equal(m.standing, null, "points or correctness before the reveal");
      if (!quiz && type !== "leaderboard") assert.equal(m.standing, null);
      if (hidden) assert.equal(m.shared, null, "shared texts while results are hidden");
      assert.ok(!frame.includes("SECRET-ANSWER"));
    } else {
      if (hidden) { assert.equal(m.results, null, "results while hidden"); }
      if (type === "guess_number") {
        const shown = m.live.showResults && !m.live.responding;
        assert.equal(m.slide.config.correct, shown ? 637 : null, "the target needs responding closed and results visible");
        if (m.results) assert.equal(m.results.within === null, !shown, "`within` follows the target");
      }
      if (type === "quiz_choice") { assert.equal(m.slide.config.correctId, revealed ? "b" : null); assert.equal(m.results.counts !== null, revealed); }
      if (type === "quiz_text") { assert.equal(m.slide.config.answers !== null, revealed); assert.equal(m.results.correct !== null, revealed); assert.ok(revealed || !frame.includes("SECRET-ANSWER")); }
    }
    if (type === "quiz_choice" && !["question", "reveal"].includes(phase)) assert.deepEqual(m.slide.config.options, [], "options before the question opens");
  }
}

// ---------- isolation ----------
for (const type of TYPES.filter((t) => !t.startsWith("quiz"))) test(`${type}: notes, hidden results and other slides stay with the presenter`, async () => {
  const r = await room(TYPES.map((t) => slideOf(t)));
  await r.goto(type);
  if (PAYLOAD[type]) {
    for (const c of r.phones) assert.equal((await r.answer(c, type)).ack.ok, true);
    await r.everyone((s) => s.counts.responded === 2, "both answers");
    const full = r.presenter.state.results;
    const roomView = type === "guess_number" ? { ...full, within: null } : full; // the target stays private while people answer
    assert.deepEqual(r.screen.state.results, roomView, "visible results are the presenter's results");
    await r.say({ t: "set", showResults: false }, (s) => !s.live.showResults);
    assert.equal(r.screen.state.results, null);
    assert.deepEqual(r.screen.state.counts, { participants: 2, responded: 2 });
    assert.deepEqual(r.presenter.state.results, full, "the presenter keeps unpublished results");
    const late = await r.projector(); // a projector that connects, or reloads, while hidden
    assert.deepEqual(late.state, r.screen.state);
    await r.say({ t: "set", responding: false }, (s) => !s.live.responding);
    assert.match((await r.answer(r.phones[0], type)).ack.error, /closed/);
    await r.say({ t: "set", showResults: true, responding: true }, (s) => s.live.showResults && s.live.responding);
    assert.deepEqual(r.screen.state.results, roomView);
  }
  const deck = r.presenter.state.presentation.slides;
  assert.equal(deck.length, 14); assert.equal(deck[TYPES.indexOf(type)].notes, `SECRET-NOTE-${type}`);
  await r.audit(); r.close();
});

for (const type of QUIZZES) test(`${type}: nothing about correctness before the reveal, in any phase or after a reload`, async () => {
  const r = await room([slideOf("text"), slideOf(type), slideOf("leaderboard")], 3);
  await r.goto(type);
  for (const [i, c] of r.phones.entries()) { c.send({ t: "profile", name: `Person ${i}`, avatar: "🦊" }); await c.until((s) => s.me.name === `Person ${i}`); }
  const reloadMatches = async (phase: string) => {
    const phone = await server.audience(r.p.slug, "device-0"), screen = await r.projector();
    await r.phones[0].until((s) => s.live.quiz.phase === phase);
    assert.deepEqual(phone.state, r.phones[0].state, `phone after reload in ${phase}`); assert.deepEqual(screen.state, r.screen.state, `projector after reload in ${phase}`);
    auditFrames(phone, "audience", [r.p.id], [slideOf("text"), slideOf(type)]); phone.close(); screen.close();
  };
  await reloadMatches("lobby");
  await r.say({ t: "next" }, (s) => s.live.quiz?.phase === "countdown"); await reloadMatches("countdown");
  await r.everyone((s) => s.live.quiz?.phase === "question", "question");
  const right = await r.answer(r.phones[0], type), wrong = await r.answer(r.phones[1], type, type === "quiz_choice" ? { choice: "a" } : { text: "wrong" });
  assert.deepEqual(Object.keys(right.ack).sort(), Object.keys(wrong.ack).sort(), "acks do not differ");
  await r.everyone((s) => s.counts.responded === 2, "two answers");
  const [a, b] = [r.phones[0].state, r.phones[1].state];
  assert.deepEqual(paths(a), paths(b), "right and wrong answers look the same"); assert.equal(a.mine.length, 1); assert.equal(a.standing, null); assert.equal(b.standing, null);
  assert.equal(r.screen.state.results.answered, 2);
  const seen = r.presenter.state; // the presenter sees everything, live
  assert.deepEqual(type === "quiz_choice" ? seen.results.counts : [seen.results.correct, seen.results.wrong], type === "quiz_choice" ? { a: 1, b: 1 } : [1, 1]);
  await reloadMatches("question");
  await r.say({ t: "next" }, (s) => s.live.quiz?.phase === "reveal");
  assert.deepEqual(r.phones.map((c) => c.state.standing.answer), [{ given: true, correct: true, points: 1000 }, { given: true, correct: false, points: 0 }, { given: false, correct: false, points: 0 }]);
  assert.deepEqual(type === "quiz_choice" ? r.screen.state.slide.config.correctId : r.screen.state.slide.config.answers, type === "quiz_choice" ? "b" : ["SECRET-ANSWER"]);
  await reloadMatches("reveal");
  await r.goto("leaderboard");
  assert.deepEqual(r.screen.state.results.rows.map((x: any) => [x.rank, x.name, x.points]), [[1, "Person 0", 1000], [2, "Person 1", 0]]);
  assert.deepEqual(r.phones[0].state.standing, { answer: null, total: 1000, rank: 1, players: 2 });
  await r.audit(); r.close();
});

test("guess the number: the target needs responding closed and results visible, through reloads, reopening and reset", async () => {
  const r = await room([slideOf("guess_number")]), [a, b] = r.phones;
  await r.answer(a, "guess_number", { value: 640 }); await r.answer(b, "guess_number", { value: 100 });
  await r.everyone((s) => s.counts.responded === 2, "two guesses");
  const look = async (responding: boolean, showResults: boolean) => {
    const shown = !responding && showResults, where = `responding ${responding}, results ${showResults}`;
    await r.say({ t: "set", responding, showResults }, (s) => s.live.responding === responding && s.live.showResults === showResults, where);
    const reloaded = await r.projector(), phone = await r.join("device-0");
    for (const s of [r.screen.state, reloaded.state]) {
      assert.equal(s.slide.config.correct, shown ? 637 : null, where);
      if (!showResults) assert.equal(s.results, null, where);
      else { assert.equal(s.results.within, shown ? 1 : null, where); assert.equal(s.results.mean, 370); assert.equal(s.results.median, 370); assert.equal(s.results.hist.reduce((x: number, y: number) => x + y), 2); }
    }
    assert.ok(!JSON.stringify(phone.state).includes("637"), "phones never learn the target"); assert.deepEqual(phone.state, a.state);
    const p = r.presenter.state; assert.equal(p.presentation.slides[0].config.correct, 637); assert.equal(p.results.within, 1);
    reloaded.close(); phone.close();
  };
  for (const [responding, results] of [[true, true], [true, false], [false, false], [false, true]] as const) await look(responding, results);
  await look(true, true); // reopened: withheld again
  await look(false, true);
  r.presenter.send({ t: "new-session" });
  const gathering = await r.screen.until((s) => s.live.opening && s.counts.responded === 0, "a fresh session"); assert.equal(gathering.slide, null); assert.equal(gathering.results, null);
  r.presenter.send({ t: "next" }); const fresh = await r.screen.until((s) => !s.live.opening && s.live.responding, "its first slide");
  assert.equal(fresh.slide.config.correct, null); assert.equal(fresh.results.within, null); assert.equal(fresh.results.n, 0);
  await r.audit(); r.close();
});

test("leaving a quiz before its reveal keeps its scores off the room's leaderboard", async () => {
  const r = await room([slideOf("quiz_choice"), slideOf("leaderboard")]);
  await r.openQuiz(); await r.answer(r.phones[0], "quiz_choice");
  await r.goto("leaderboard");
  assert.deepEqual(r.screen.state.results.rows, []); assert.deepEqual(r.phones[0].state.standing, { answer: null, total: 0, rank: 0, players: 0 });
  assert.equal(r.presenter.state.results.rows[0].points, 1000, "the presenter still sees it");
  await r.goto("quiz_choice"); assert.equal(r.screen.state.live.quiz.phase, "reveal");
  await r.goto("leaderboard"); assert.equal(r.screen.state.results.rows[0].points, 1000);
  await r.audit(); r.close();
});

test("open texts: upvoting works, without showing who voted; hiding results hides them everywhere", async () => {
  for (const type of ["open_ended", "qa"] as const) {
    const r = await room([slideOf(type)]), [me, other] = r.phones, list = (s: any) => s.shared?.items ?? s.shared?.questions;
    const { id } = await r.answer(me, type);
    await other.until((s) => list(s)?.length === 1); other.send({ t: "upvote", responseId: id });
    await r.everyone((s) => (list(s) ?? s.results?.items ?? s.results?.questions)?.[0]?.upvotes === 1, "the vote");
    assert.deepEqual(me.state.mine, [{ id, elapsedMs: null }]);
    await r.say({ t: "set", showResults: false }, (s) => !s.live.showResults);
    other.send({ t: "upvote", responseId: id }); await sleep(250);
    assert.equal((r.presenter.state.results.items ?? r.presenter.state.results.questions)[0].upvotes, 1, "no voting on hidden texts");
    await r.say({ t: "set", showResults: true, qaVisible: false }, (s) => s.live.showResults && !s.live.qaVisible);
    assert.equal(list(me.state) === undefined, type === "qa"); assert.equal(r.screen.state.results === null, type === "qa");
    await r.audit(); r.close();
  }
});

// ---------- authorization ----------
test("the projector is read-only, even with the presenter's cookie", async () => {
  const r = await room([slideOf("qa"), slideOf("multiple_choice")]);
  const { id } = await r.answer(r.phones[0], "qa"); await r.everyone((s) => s.counts.responded === 1, "answer");
  for (const screen of [r.screen, await r.projector({ cookie: server.cookie })]) {
    await sleep(200); const before = JSON.stringify(r.presenter.state);
    const commands = [{ t: "goto", index: 1 }, { t: "next" }, { t: "prev" }, { t: "set", showResults: false, responding: false, showJoin: false }, { t: "countdown", seconds: 60 }, { t: "quiz-start" }, { t: "clear-slide" }, { t: "new-session" }, { t: "qa-answered", responseId: id, answered: true },
      { t: "respond", id: "x", slideId: "qa", payload: { text: "from the projector" } }, { t: "upvote", responseId: id }, { t: "react", emoji: "👍" }, { t: "profile", name: "x", avatar: "🦊" }, { t: "hello-presenter", presentationId: r.p.id }, { t: "hello-audience", slug: r.p.slug, deviceId: "d" }];
    const frames = r.presenter.frames.length;
    for (const c of commands) screen.send(c);
    for (const end = Date.now() + 3000; Date.now() < end && screen.messages.filter((m) => m.t === "error" || m.t === "ack").length < commands.length;) await sleep(20);
    assert.equal(screen.messages.filter((m) => m.t === "error" || (m.t === "ack" && !m.ok)).length, commands.length, "every command is refused");
    assert.equal(r.presenter.frames.length, frames, "nothing happened in the room"); assert.equal(JSON.stringify(r.presenter.state), before);
  }
  await r.audit(); r.close();
});

test("roles need their own credential; a presentation id is not one", async () => {
  const r = await room([slideOf("text"), slideOf("multiple_choice")]), other = await server.deck([slideOf("text")]);
  const refused = async (m: unknown, headers?: Record<string, string>) => { const c = await server.raw(headers); c.send(m); await c.message((x) => x.t === "error", "refusal"); assert.equal(c.state, undefined); c.close(); };
  await refused({ t: "hello-presenter", presentationId: r.p.id });
  await refused({ t: "hello-presenter", presentationId: r.p.id }, { cookie: `burburinho_admin=${r.token.split(".")[2]}` }); // a projector token is not a login
  const [id, exp, sig] = r.token.split(".");
  for (const token of [undefined, "", r.p.id, r.p.slug, `${other.id}.${exp}.${sig}`, `${id}.${Number(exp) + 1}.${sig}`, `${id}.${exp}.${"0".repeat(64)}`, server.cookie.split("=")[1], { id }]) await refused({ t: "hello-projector", token });
  await refused({ t: "hello-projector", presentationId: r.p.id }, { cookie: server.cookie });
  for (const [path, method] of [[`/api/presentations/${r.p.id}`, "GET"], [`/api/presentations/${r.p.id}/projector`, "POST"], ["/api/presentations", "GET"]]) for (const headers of [{}, { cookie: `burburinho_admin=${sig}` }]) assert.equal((await server.api(path, method, undefined, headers as any)).status, 401);
  // One connection, one role. And participants cannot use presenter commands.
  const phone = r.phones[0]; phone.send({ t: "hello-presenter", presentationId: r.p.id }); await phone.message((m) => /already has a role/.test(m.error));
  for (const m of [{ t: "goto", index: 1 }, { t: "next" }, { t: "set", showResults: false }, { t: "new-session" }]) phone.send(m);
  await sleep(250); assert.equal(r.presenter.state.live.slideIndex, 0); assert.equal(r.presenter.state.live.showResults, true); assert.equal(phone.closed, null);
  await r.audit(); r.close();
});

test("without a password, only a browser on this computer is the presenter", async () => {
  const open = await startServer({ password: "" });
  try {
    const p = (await open.api("/api/presentations", "POST", { title: "x" })).body;
    const role = async (headers: Record<string, string>) => { const c = await open.raw(headers); c.send({ t: "hello-presenter", presentationId: p.id }); await c.message(() => true); c.close(); return c.messages[0].t; };
    assert.equal(await role({}), "presenter-state"); assert.equal(await role({ origin: open.base }), "presenter-state");
    for (const headers of [{ "x-forwarded-for": "203.0.113.9" }, { host: "192.0.2.1:3000" }, { host: "evil.example" }, { origin: "https://evil.example" }] as Record<string, string>[]) assert.equal(await role(headers), "error", JSON.stringify(headers));
    assert.equal((await open.api("/api/presentations", "GET", undefined, { "x-forwarded-for": "203.0.113.9" })).status, 403);
    const phone = await open.raw({ "x-forwarded-for": "203.0.113.9" }); phone.send({ t: "hello-audience", slug: p.slug, deviceId: "d" }); await phone.until(() => true); phone.close(); // joining is open to all
  } finally { await open.stop(); }
});

// ---------- session changes ----------
test("counts are people, not tabs or answers, and agree on every screen", async () => {
  const r = await room([slideOf("word_cloud"), slideOf("multiple_choice")], 3);
  const same = async (participants: number, responded: number) => { await r.everyone((s) => s.counts.participants === participants && s.counts.responded === responded, `${responded} of ${participants}`); };
  await same(3, 0);
  const tab = await r.join("device-0"); await same(3, 0); // second tab of the same phone
  await r.answer(r.phones[0], "word_cloud"); await r.answer(tab, "word_cloud"); await same(3, 1); // two words, one person
  const { id } = await r.answer(r.phones[1], "word_cloud"); r.phones[1].send({ t: "respond", id, slideId: "word_cloud", payload: { text: "again" } }); await same(3, 2); // a resend is not a second answer
  assert.equal(r.presenter.state.results.words.find((w: any) => w.text === "again"), undefined);
  r.phones[1].close(); r.phones[2].close(); await same(2, 2); // who answered still counts, who only watched does not
  await r.goto("multiple_choice"); await same(1, 0);
  await r.audit(); r.close();
});

test("a new session clears the room and ignores late messages from the old one", async () => {
  const r = await room([slideOf("multiple_choice"), slideOf("qa")]), [phone] = r.phones;
  await r.answer(phone, "multiple_choice"); await r.everyone((s) => s.counts.responded === 1, "answer");
  r.presenter.send({ t: "new-session" }); await r.presenter.until((s) => s.counts.responded === 0 && s.counts.participants === 0);
  if (phone.ws.readyState === 1) phone.send({ t: "respond", id: uid(), slideId: "multiple_choice", payload: { choices: ["b"] } });
  await sleep(250); assert.equal(phone.closed?.code, 4000); assert.deepEqual(r.presenter.state.counts, { participants: 0, responded: 0 }); assert.deepEqual(r.screen.state.counts, { participants: 0, responded: 0 });
  const again = await r.join("device-0"); assert.deepEqual(again.state.mine, []);
  await r.audit(); r.close();
});

test("deleting a presentation ends it on every screen", async () => {
  const r = await room([slideOf("multiple_choice")]);
  assert.equal((await server.api(`/api/presentations/${r.p.id}`, "DELETE")).status, 200); await sleep(200);
  for (const c of [r.presenter, r.screen, ...r.phones]) assert.equal(c.closed?.code, 4004);
  for (const m of [{ t: "hello-projector", token: r.token }, { t: "hello-audience", slug: r.p.slug, deviceId: "device-0" }]) { const c = await server.raw(); c.send(m); await c.message((x) => x.t === "error"); assert.equal(c.state, undefined); c.close(); }
});

test("editing a live deck never reveals the next quiz", async () => {
  const r = await room([slideOf("text"), slideOf("quiz_choice"), slideOf("quiz_text")]);
  await r.goto("quiz_choice"); await r.openQuiz(); await r.answer(r.phones[0], "quiz_choice");
  const save = (slides: Slide[]) => server.api(`/api/presentations/${r.p.id}`, "PUT", { slides, agreed: { deleted: ["quiz_choice"] } }); // it has an answer, so the server wants a yes
  await save([slideOf("text"), slideOf("word_cloud"), slideOf("quiz_choice"), slideOf("quiz_text")]);
  await r.everyone((s) => s.live.slideIndex === 2 && s.live.quiz?.phase === "question", "same slide after an insertion");
  await save([slideOf("text"), slideOf("word_cloud"), slideOf("quiz_text")]);
  await r.everyone((s) => s.live.quiz?.slideId === "quiz_text" && s.live.quiz.phase === "lobby", "the next quiz, unopened");
  const ids = [r.p.id]; for (const c of r.phones) for (const f of c.frames) assert.ok(!/SECRET/.test(f) && !ids.some((i) => f.includes(i)));
  for (const f of r.screen.frames) assert.ok(!/SECRET/.test(f));
  r.close();
});

test("hidden results and an open quiz stay hidden through a server restart", async () => {
  const own = await startServer();
  try {
    const p = await own.deck([slideOf("multiple_choice"), slideOf("quiz_choice")]), { token } = (await own.api(`/api/presentations/${p.id}/projector`, "POST")).body;
    let presenter = await own.presenter(p.id), phone = await own.audience(p.slug, "d0"); await own.audience(p.slug, "d1");
    phone.send({ t: "respond", id: "s1", slideId: "multiple_choice", payload: { choices: ["a"] } });
    presenter.send({ t: "set", showResults: false }); await presenter.until((s) => !s.live.showResults && s.counts.responded === 1);
    const reconnect = async () => { await own.restart(); const s = await own.raw(); s.send({ t: "hello-projector", token }); await s.until(() => true); return s; };
    let screen = await reconnect();
    assert.equal(screen.state.live.showResults, false); assert.equal(screen.state.results, null); assert.equal(screen.state.counts.responded, 1);
    presenter = await own.presenter(p.id); phone = await own.audience(p.slug, "d0"); await own.audience(p.slug, "d1");
    presenter.send({ t: "goto", index: 1 }); presenter.send({ t: "quiz-start" }); await phone.until((s) => s.live.quiz?.phase === "question");
    phone.send({ t: "respond", id: "s2", slideId: "quiz_choice", payload: { choice: "b" } }); await presenter.until((s) => s.counts.responded === 1 && s.live.quiz?.phase === "question");
    screen = await reconnect(); phone = await own.audience(p.slug, "d0");
    assert.equal(screen.state.live.quiz.phase, "lobby"); assert.equal(screen.state.slide.config.correctId, null); assert.equal(screen.state.results.counts, null);
    assert.equal(phone.state.standing, null); assert.equal(phone.state.mine.length, 1, "the answer was kept");
  } finally { await own.stop(); }
});

test("the opening: people gather before the first slide, and only the count and the title reach the room", async () => {
  const own = await startServer();
  try {
    const p = await own.deck([slideOf("multiple_choice"), slideOf("quiz_choice")], "All hands"), phone = await own.audience(p.slug, "d0");
    assert.equal(phone.state.live.opening, true, "a phone that comes first waits"); assert.equal(phone.state.slide, null);
    const presenter = await own.presenter(p.id, true), { token } = (await own.api(`/api/presentations/${p.id}/projector`, "POST")).body, screen = await own.raw();
    screen.send({ t: "hello-projector", token }); await screen.until((s) => s.live.opening && s.counts.participants === 1);
    assert.equal(screen.state.title, "All hands"); assert.equal(screen.state.slide, null); assert.ok(!JSON.stringify(screen.state).includes("Q-"), "no question before the start");
    await own.audience(p.slug, "d1"); await screen.until((s) => s.counts.participants === 2);
    phone.send({ t: "respond", id: "early", slideId: "multiple_choice", payload: { choices: ["a"] } }); const no = await phone.message((m) => m.t === "ack" && m.id === "early"); assert.equal(no.ok, false); assert.match(no.error, /not started/);
    presenter.send({ t: "quiz-start" }); presenter.send({ t: "clear-slide" }); presenter.send({ t: "set", joinLarge: true }); await screen.until((s) => s.live.joinLarge); assert.equal(screen.state.live.opening, true);
    presenter.send({ t: "next" }); await screen.until((s) => !s.live.opening); assert.equal(screen.state.live.slideIndex, 0, "the start is slide 1, not slide 2"); assert.equal(screen.state.live.joinLarge, false, "join details go away with the next slide"); assert.equal(screen.state.title, null);
    phone.send({ t: "respond", id: "now", slideId: "multiple_choice", payload: { choices: ["a"] } }); await presenter.until((s) => s.counts.responded === 1);
    presenter.send({ t: "set", joinLarge: true }); await screen.until((s) => s.live.joinLarge); assert.equal(screen.state.live.slideIndex, 0); assert.equal(screen.state.counts.responded, 1);
    presenter.send({ t: "prev" }); await screen.until((s) => s.live.opening); presenter.send({ t: "next" }); await screen.until((s) => !s.live.opening && s.results.counts.a === 1);
    await own.restart(); const back = await own.presenter(p.id, true); assert.equal(back.state.live.opening, false, "a session under way does not fall back to its opening"); assert.equal(back.state.results.counts.a, 1);
  } finally { await own.stop(); }
});

test("ending a session: the room gets a closing, nobody can answer, answers stay, and it can be undone", async () => {
  const own = await startServer();
  try {
    const p = await own.deck([slideOf("multiple_choice"), slideOf("quiz_choice")]), phone = await own.audience(p.slug, "d0"); let presenter = await own.presenter(p.id);
    phone.send({ t: "respond", id: "r1", slideId: "multiple_choice", payload: { choices: ["a"] } }); await presenter.until((s) => s.counts.responded === 1);
    presenter.send({ t: "countdown", seconds: 60 }); presenter.send({ t: "end", on: true }); await phone.until((s) => s.live.ended); assert.equal(phone.state.slide, null); assert.equal(phone.state.live.countdownEndsAt, null);
    phone.send({ t: "respond", id: "late", slideId: "multiple_choice", payload: { choices: ["b"] } }); assert.match((await phone.message((m) => m.id === "late")).error, /has ended/);
    presenter.send({ t: "next" }); presenter.send({ t: "prev" }); await sleep(100); assert.equal(presenter.state.live.ended, true, "arrow keys do not reopen it");
    await own.restart(); presenter = await own.presenter(p.id); assert.equal(presenter.state.live.ended, true, "a restart does not reopen it");
    presenter.send({ t: "end", on: false }); await presenter.until((s) => !s.live.ended); assert.equal(presenter.state.live.slideIndex, 0); assert.equal(presenter.state.results.counts.a, 1);
    presenter.send({ t: "end", on: true }); presenter.send({ t: "new-session" }); await presenter.until((s) => s.live.opening && !s.live.ended);
    assert.equal((await own.api(`/api/presentations/${p.id}/sessions`)).body.length, 2);
  } finally { await own.stop(); }
});

const respond = (c: Client, id: string, slideId: string, payload: unknown) => c.send({ t: "respond", id, slideId, payload });
/** A session that has ended, with one answer in it. */
async function endedRoom(own: TestServer, people = true) {
  const p = await own.deck([slideOf("multiple_choice"), slideOf("word_cloud"), slideOf("quiz_choice")]), presenter = await own.presenter(p.id), phone = people ? await own.audience(p.slug, "ended-phone") : null;
  if (phone) { respond(phone, "kept", "multiple_choice", { choices: ["a"] }); await phone.message((m) => m.id === "kept" && m.ok); }
  presenter.send({ t: "end", on: true }); await presenter.until((s) => s.live.ended);
  const answers = async () => { const list = (await own.api(`/api/presentations/${p.id}/sessions`)).body; return list.map((x: any) => x.responses); };
  return { p, presenter, phone, answers };
}
const REOPENERS: Record<string, unknown[]> = {
  "next, prev and Space": [{ t: "next" }, { t: "prev" }, { t: "next" }],
  "a thumbnail": [{ t: "goto", index: 1 }], "the thumbnail of the slide it ended on": [{ t: "goto", index: 0 }],
  "Go to the opening": [{ t: "opening", on: true }], "Start": [{ t: "opening", on: false }],
  "a quiz start": [{ t: "quiz-start" }], "voting, results, join code and timer": [{ t: "set", responding: true, showResults: true, joinLarge: true, showJoin: true }, { t: "countdown", seconds: 60 }],
  "clearing the slide": [{ t: "clear-slide" }],
};
test("an ended session stays ended: no command but Resume and New session changes it, from any window", async () => {
  const own = await startServer();
  try {
    const r = await endedRoom(own), stale = await own.presenter(r.p.id, true), before = JSON.stringify(stale.state.live), changed: string[] = [];
    for (const [name, msgs] of Object.entries(REOPENERS)) for (const [from, window] of [[r.presenter, "this window"], [stale, "another window"]] as const) {
      for (const m of msgs) from.send(m);
      await sleep(60);
      if ([r.presenter, stale, r.phone!].some((c) => JSON.stringify(c.state.live) !== before) || r.phone!.state.slide) { changed.push(`${name}, from ${window}`); stale.send({ t: "end", on: true }); await sleep(60); }
    }
    assert.deepEqual(changed, []);
    assert.deepEqual(await r.answers(), [1], "the answer is still there");
    respond(r.phone!, "after", "multiple_choice", { choices: ["b"] }); assert.equal((await r.phone!.message((m) => m.id === "after")).ok, false);
  } finally { await own.stop(); }
});
test("an ended session stays ended when screens come back, with or without people, and after a restart or an edit", async () => {
  const own = await startServer();
  try {
    for (const people of [true, false]) {
      const r = await endedRoom(own, people); r.presenter.close(); r.phone?.close(); await sleep(120);
      let back = await own.presenter(r.p.id, true); assert.equal(back.state.live.ended, true, `everybody left, ${people ? "people had joined" : "nobody had joined"}`); assert.equal(back.state.live.opening, false);
      const saved = await own.api(`/api/presentations/${r.p.id}`, "PUT", { slides: r.p.slides.slice(people ? 0 : 1).map((s) => ({ ...s, config: { ...s.config, question: "Edited" } })) }); assert.equal(saved.status, 200);
      await sleep(60); assert.equal(back.state.live.ended, true, "an edit"); back.close();
      await own.restart(); back = await own.presenter(r.p.id, true); assert.equal(back.state.live.ended, true, "a restart"); back.send({ t: "goto", index: 1 }); await sleep(60); assert.equal(back.state.live.ended, true);
      assert.deepEqual((await own.api("/api/workspace")).body.live ?? [], [], "an ended session is not running");
    }
  } finally { await own.stop(); }
});
test("Resume goes back to the slide it ended on with its answers; New session keeps the old answers in their own session", async () => {
  const own = await startServer();
  try {
    const r = await endedRoom(own);
    r.presenter.send({ t: "end", on: false }); const back = await r.presenter.until((s) => !s.live.ended); assert.equal(back.live.slideIndex, 0); assert.equal(back.live.opening, false); assert.equal(back.results.counts.a, 1);
    r.presenter.send({ t: "end", on: false }); r.presenter.send({ t: "goto", index: 1 }); await r.presenter.until((s) => s.live.slideIndex === 1); r.presenter.send({ t: "end", on: false }); await sleep(60); assert.equal(r.presenter.state.live.slideIndex, 1, "Resume from a stale window does nothing to a running session");
    r.presenter.send({ t: "end", on: true }); await r.presenter.until((s) => s.live.ended); r.presenter.send({ t: "new-session" }); await r.presenter.until((s) => s.live.opening && !s.live.ended);
    assert.deepEqual((await r.answers()).sort(), [0, 1]);
  } finally { await own.stop(); }
});

test("malformed messages never stop the server or explain its internals", async () => {
  const p = await server.deck([slideOf("multiple_choice")]), phone = await server.audience(p.slug, "d");
  for (const raw of ["null", "42", '"x"', "[]", "{}", "{", '{"t":5}', '{"t":null}', '{"t":"toString"}']) { const c = await server.raw(); c.send(raw); phone.send(raw); await sleep(10); c.close(); }
  phone.send({ t: "respond", id: { a: 1 }, slideId: "multiple_choice", payload: null }); phone.send({ t: "respond", id: "ok", slideId: "multiple_choice", payload: { choices: { length: -1 } } }); phone.send({ t: "upvote", responseId: {} }); phone.send({ t: "profile" });
  const big = await server.raw(); big.send("x".repeat(70_000)); const bad = await server.raw(); bad.send({ t: "hello-audience", slug: { $ne: 1 }, deviceId: 7 });
  assert.equal((await bad.message((m) => m.t === "error")).error, "This presentation does not exist or has ended");
  await sleep(200); assert.ok(server.alive()); assert.ok(!phone.frames.some((f) => /SQLITE|TypeError|undefined|bound/.test(f)));
});

test("votes: the server says which are mine; the same request twice changes nothing, and a late one cannot undo a newer one", async () => {
  for (const type of ["open_ended", "qa"] as const) {
    const r = await room([slideOf(type), slideOf("text")]), [me, other] = r.phones, { id } = await r.answer(me, type), list = (s: any) => s.shared?.items ?? s.shared?.questions;
    const count = () => r.presenter.state.results.items?.[0].upvotes ?? r.presenter.state.results.questions[0].upvotes;
    await other.until((s) => list(s)?.length === 1);
    other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 1 }); assert.deepEqual(await other.message((m) => m.t === "vote"), { t: "vote", responseId: id, n: 1, ok: true, on: true }); await other.until((s) => s.votes[0] === id); assert.equal(count(), 1);
    other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 1 }); other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 1 }); await sleep(250); assert.equal(count(), 1, "sent three times, counted once"); assert.deepEqual(other.state.votes, [id]);
    assert.deepEqual(me.state.votes, [], "nobody else learns who voted");
    await other.until((s) => s.votes.length === 1); other.send({ t: "upvote", responseId: id, on: false, from: "tab", n: 2 }); await other.until((s) => !s.votes.length); await r.presenter.until(() => count() === 0);
    other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 1 }); await sleep(250); assert.equal(count(), 0, "the first request arriving again after the second");
    other.send({ t: "upvote", responseId: id, on: true, from: "reloaded", n: 1 }); await other.until((s) => s.votes[0] === id);
    other.send({ t: "upvote", responseId: id }); await other.until((s) => !s.votes.length, "a page from before still toggles");
    await r.say({ t: "set", showResults: false }, (s) => !s.live.showResults); other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 3 }); assert.equal((await other.message((m) => m.t === "vote" && m.n === 3)).code, "closed"); assert.deepEqual(other.state.votes, []);
    await r.say({ t: "set", showResults: true }, (s) => s.live.showResults); await r.goto("text"); other.send({ t: "upvote", responseId: id, on: true, from: "tab", n: 4 }); const late = await other.message((m) => m.t === "vote" && m.n === 4); assert.deepEqual([late.ok, late.on, late.code], [false, false, "moved"]);
    await r.audit(); r.close();
  }
});

test("a beat is answered on its own connection only, changes nothing, and gives a phone or a stranger nothing", async () => {
  const r = await room([slideOf("multiple_choice")]), all = [r.presenter, r.screen, ...r.phones], at = all.map((c) => c.frames.length), stranger = await server.raw();
  r.screen.send({ t: "beat" }); await r.screen.message((m) => m.t === "beat"); r.presenter.send({ t: "beat" }); await r.presenter.message((m) => m.t === "beat");
  r.phones[0].send({ t: "beat" }); stranger.send({ t: "beat" }); await stranger.message((m) => m.t === "error"); await sleep(250);
  assert.deepEqual(all.map((c, i) => c.frames.slice(at[i])), [['{"t":"beat"}'], ['{"t":"beat"}'], ...r.phones.map(() => [])]);
  stranger.close(); await r.audit(); r.close();
});
