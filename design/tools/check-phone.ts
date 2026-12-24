// What the participant's page must do, checked with real taps, a real server and a connection that really fails.
// Usage: npx vite build && node design/tools/check-phone.ts [only words of a check's name]
// Chrome with an emulated phone. It says nothing about a physical phone.
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { STATES, phoneRoom } from "./phone-driver.ts";
import { at, type Step } from "./phone-states.ts";
import { SETS, phone, pictures } from "./phone-pictures.ts";
import { tmpdir } from "node:os";

const ROOT = resolve(import.meta.dirname, "../.."), only = process.argv.slice(2).join(" ").toLowerCase();
const chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0, ran = 0;
type Room = Awaited<ReturnType<typeof phoneRoom>>;
type Case = { room: Room; p: Page; go: (...s: Step[]) => Promise<void>; count: (slide: string) => number; ok: (what: string, yes: boolean, saw?: unknown) => void; shows: (sel: string) => Promise<boolean>; text: () => Promise<string> };
async function check(name: string, state: string, body: (c: Case) => Promise<void>, { lang = "en" as "en" | "pt", deck = "daylight", script = "", w = 390, h = 844 } = {}) {
  if (only && !name.toLowerCase().includes(only)) return;
  ran++; const st = STATES.find((s) => s.id === state)!, room = await phoneRoom(ROOT, deck, 4455, "real"), p = await phone(chrome, { ...st, group: "quiz" }, { w, h, lang }), problems: string[] = [];
  const db = new DatabaseSync(join(room.srv.dir, "fixtures.db"), { readOnly: true });
  const c: Case = {
    room, p, go: async (...s) => { for (const x of s) await room.step(p, x); }, ok: (what, yes, saw) => { if (!yes) problems.push(`${what}${saw === undefined ? "" : ` (saw ${JSON.stringify(saw)})`}`); },
    count: (slide) => (db.prepare("SELECT count(*) n FROM responses r JOIN sessions s ON s.id = r.session_id WHERE r.slide_id = ? AND s.presentation_id = ?").get(slide, `fx-${deck}`) as any).n,
    shows: (sel) => p.eval(`!!document.querySelector(${JSON.stringify(sel)})`), text: () => p.eval("document.body.innerText"),
  };
  if (script) await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: script });
  try { await room.reach(p, st, (u) => p.goto(u, 250), lang); await body(c); } catch (e) { problems.push(String(e).slice(0, 300)); }
  console.log(`${problems.length ? "FAIL" : "ok  "} ${name}${problems.map((x) => `\n       ${x}`).join("")}`); if (problems.length) failed++;
  db.close(); await p.close(); await room.stop();
}
const SEND = ".bb-submit .bb-btn", row = (n: number) => `.bb-answers button:nth-child(${n})`, pick: Step = { tap: row(1) };

await check("success shows only after the server confirms", "single", async ({ go, shows, count, ok }) => {
  const before = count("choice"); await go({ link: "stall" }, pick, { wait: 1500 });
  ok("no confirmation while the answer is on its way", !(await shows(".bb-confirm"))); ok("nothing stored yet", count("choice") === before);
  await go({ link: "open" }, { until: ".bb-confirm" }); ok("stored once", count("choice") === before + 1, count("choice") - before);
});
await check("an answer whose confirmation was lost is sent again and counted once", "single", async ({ go, shows, count, ok, room }) => {
  const before = count("choice"); room.link.deafen(); await go(pick, { wait: 600 });
  ok("the server has it", count("choice") === before + 1); ok("the phone does not claim it", !(await shows(".bb-confirm")));
  await go({ link: "cut" }, { until: ".bb-conn" }, { link: "open" }, { until: ".bb-confirm" }, { wait: 400 }); ok("still one", count("choice") === before + 1, count("choice") - before);
});
await check("an answer given while offline waits, says so, and arrives once", "single", async ({ go, count, ok, text }) => {
  const before = count("choice"); await go({ link: "cut" }, { until: ".bb-conn" }, pick, { wait: 300 });
  const t = await text(); ok("says it waits", t.includes("Waiting for the connection") && t.includes("has not been confirmed"), t);
  await go({ link: "open" }, { until: ".bb-confirm" }); ok("stored once", count("choice") === before + 1);
});
await check("a reload keeps the pending answer", "single", async ({ go, p, count, ok, room }) => {
  const before = count("choice"); await go({ link: "stall" }, pick, { wait: 200 }, { link: "cut" }, { link: "open" }); await p.goto(`${room.link.url}/fxdaylight?lang=en`, 300);
  await go({ until: ".bb-confirm" }); ok("stored once", count("choice") === before + 1); const said = await p.eval("document.querySelector('.bb-confirm').innerText"); ok("still says what was answered", said.includes("Generative AI"), said);
});
await check("a pending answer never lands on another slide", "single", async ({ go, count, ok, text, room }) => {
  const a = count("choice"), b = count("multi"); await go({ link: "cut" }, { until: ".bb-conn" }, pick); await room.say(at("multi")); await go({ link: "open" }, { until: ".bb-banner" }, { wait: 400 });
  const t = await text(); ok("told", t.includes("was not counted") && t.includes("moved on"), t); ok("stored nowhere", count("choice") === a && count("multi") === b); ok("the new slide is open to answer", t.includes("Choose one or more"));
});
for (const [what, save] of [["the wording", "question"], ["an option", "answers"]] as const) await check(`a pending answer to an earlier version is refused when ${what} changed`, "single", async ({ go, count, ok, text, shows }) => {
  const a = count("choice"); await go({ link: "cut" }, { until: ".bb-conn" }, pick, { save }, { link: "open" }, { until: ".bb-banner" }, { wait: 1000 });
  const t = await text(); ok("told", t.includes("The question changed") && t.includes("was not counted"), t); ok("not stored", count("choice") === a); ok("nothing is chosen", !(await shows(".bb-answers .is-on")));
  await go(pick, { until: ".bb-confirm" }); ok("the new answer counts", count("choice") === a + 1);
});
await check("a pending answer never enters a new session", "single", async ({ go, count, ok, text, room }) => {
  const a = count("choice"); await go({ link: "cut" }, { until: ".bb-conn" }, pick); await room.say({ t: "new-session" }, { t: "opening", on: false }, at("choice")); await go({ link: "open" }, { until: ".bb-banner" }, { wait: 600 });
  ok("not stored", count("choice") === a, count("choice") - a); ok("told", /not counted|new session/i.test(await text()), await text());
});
await check("a change blocks a tap meant for the old question", "single", async ({ go, p, ok, shows, count }) => {
  const a = count("choice"); await go({ save: "question" }, { until: ".bb-banner" }); await p.eval(`document.querySelector('${row(2)}').click()`); ok("the late tap does nothing", !(await shows(".bb-answers .is-on")));
  await go({ wait: 900 }); ok("nor later", count("choice") === a); await go(pick, { until: ".bb-confirm" }); ok("then it can be answered", count("choice") === a + 1);
});
await check("a change keeps the text a person was writing", "open", async ({ go, p, ok, text, room }) => {
  const pr = await room.stored(); pr.slides.find((s: any) => s.id === "open").config.question += " Really?"; await room.put({ slides: pr.slides, agreed: { deleted: [], order: true }, base: pr.updatedAt });
  await go({ until: ".bb-banner" }); ok("text kept", (await p.eval("document.querySelector('textarea').value")).startsWith("Clear examples")); ok("told", (await text()).includes("Your text is still here"));
});
await check("two quick taps send one answer", "single", async ({ go, p, count, ok }) => {
  const a = count("choice"); await p.eval(`document.querySelector('${row(2)}').click(); document.querySelector('${row(1)}').click(); document.querySelector('${row(1)}').click();`); await go({ until: ".bb-confirm" }, { wait: 300 }); ok("stored once", count("choice") === a + 1, count("choice") - a);
});
// What went wrong in the first real use: three words written in the only field counted as one, and the phone asked for more.
await check("several words go out together, once, and nobody is asked again", "cloud-typed", async ({ go, count, ok, text, shows, p }) => {
  const a = count("cloud"); ok("the button says how many", (await text()).includes("Send 3 words"), await text()); await p.eval(`(() => { const b = document.querySelector('${SEND}'); b.click(); b.click(); })()`); await go({ until: ".bb-confirm" }, { wait: 500 });
  ok("three stored", count("cloud") === a + 3, count("cloud") - a); ok("no field left", !(await shows(".bb-input"))); ok("nothing more is offered", !(await text()).includes("Send another word"));
});
await check("one word of three also ends it; the rest is offered, not demanded", "cloud-some", async ({ go, count, ok, text, shows, p }) => {
  const a = count("cloud"); ok("confirmed", !(await shows(".bb-input"))); ok("offered", (await text()).includes("Send another word")); await go({ tap: ".bb-confirm .bb-phone-link" }, { until: ".bb-phone-words" }); ok("two fields left", (await p.eval("document.querySelectorAll('.bb-phone-words .bb-input').length")) === 2);
  await go({ type: [".bb-input", "skills"] }, { tap: SEND }, { until: ".bb-confirm" }); ok("stored", count("cloud") === a + 1);
});
await check("Enter goes through the words, then sends them", "cloud", async ({ p, go, count, ok }) => {
  const a = count("cloud"), enter = async () => { await p.cmd("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await sleep(60); };
  await p.eval("document.querySelector('.bb-input').focus()"); for (const w of ["one", "two", "three"]) { await p.cmd("Input.insertText", { text: w }); ok("nothing sent early", count("cloud") === a); await enter(); } await go({ until: ".bb-confirm" }); ok("three stored", count("cloud") === a + 3, count("cloud") - a);
});
await check("two quick taps in a quiz keep the first", "quiz-question", async ({ p, go, count, ok, text }) => {
  const a = count("quizlive"); await go({ wait: 900 }); await p.eval(`document.querySelector('${row(1)}').click(); document.querySelector('${row(3)}').click();`); await go({ until: ".bb-answer-lock .bb-icon" }, { wait: 200 });
  ok("stored once", count("quizlive") === a + 1); ok("the first one", (await p.eval("document.querySelector('.bb-answers .is-on').innerText")).includes("25%")); ok("says the time it took", /Answered in [\d.]+\s?s/.test(await text()), await text());
});
// Votes on other people's texts: confirmed only by the server, and never turned around by a retry.
const VOTE = ".bb-votes li:nth-child(1) button", vote = async (p: Page) => p.eval<{ on: string; busy: boolean; n: number }>(`(() => { const b = document.querySelector(${JSON.stringify(VOTE)}); return { on: b.getAttribute("aria-pressed"), busy: b.getAttribute("aria-busy") === "true", n: Number(b.innerText) }; })()`);
const CONFIRMED = `${VOTE}[aria-pressed=true]:not([aria-busy])`, FREE = `${VOTE}[aria-pressed=false]:not([aria-busy])`;
await check("a vote shows as given only after the server confirms", "qa", async ({ go, p, ok }) => {
  const was = await vote(p); await go({ link: "stall" }, { tap: VOTE }, { wait: 900 }); const now = await vote(p); ok("on its way, not given, not counted", now.on === "false" && now.busy && now.n === was.n, now);
  await go({ link: "open" }, { until: CONFIRMED }, { wait: 300 }); ok("counted once", (await vote(p)).n === was.n + 1, await vote(p));
});
await check("a vote whose confirmation was lost is sent again and stays given", "qa", async ({ go, p, ok, room }) => {
  const was = await vote(p); room.link.deafen(); await go({ tap: VOTE }, { wait: 600 }); ok("not claimed", (await vote(p)).on === "false");
  await go({ link: "cut" }, { until: ".bb-conn" }); ok("says the vote waits", (await p.eval<string>("document.body.innerText")).includes("Your vote has not been confirmed")); await go({ link: "open" }, { until: CONFIRMED }, { wait: 500 }); ok("counted once, not taken back", (await vote(p)).n === was.n + 1 && (await vote(p)).on === "true", await vote(p));
});
await check("a vote without any reply is sent again by itself", "qa", async ({ go, p, ok, room }) => {
  const was = await vote(p); room.link.deafen(); await go({ tap: VOTE }, { wait: 300 }); room.link.open(); await go({ until: CONFIRMED }, { wait: 400 }); ok("counted once", (await vote(p)).n === was.n + 1, await vote(p));
});
await check("the last of several quick taps is what counts", "qa", async ({ go, p, ok }) => {
  const was = await vote(p); await go({ link: "stall" }, { tap: VOTE }, { tap: VOTE }, { tap: VOTE }, { tap: VOTE }, { wait: 300 }, { link: "open" }, { until: FREE }, { wait: 400 }); ok("taken back", (await vote(p)).n === was.n, await vote(p));
});
await check("after a reload the phone learns its votes from the server", "qa", async ({ go, p, ok, room }) => {
  await go({ tap: VOTE }, { until: CONFIRMED }); await p.eval("sessionStorage.clear()"); await p.goto(`${room.link.url}/fxdaylight?lang=en`, 300); await go({ until: CONFIRMED }); ok("given", (await vote(p)).on === "true");
  const n = (await vote(p)).n; await go({ tap: VOTE }, { until: FREE }, { wait: 300 }); ok("and it can be taken back", (await vote(p)).n === n - 1, await vote(p));
});
await check("a vote that came too late is said to be not counted", "qa", async ({ go, ok, text, room }) => {
  await go({ link: "stall" }, { tap: VOTE }, { wait: 200 }, { link: "cut" }); await room.say(at("choice")); await go({ link: "open" }, { until: ".bb-banner" }); ok("told", (await text()).includes("Your vote was not counted") && (await text()).includes("moved on"), await text());
});
await check("a presentation deleted while the phone was away", "single", async ({ go, ok, text, room }) => {
  await go({ link: "cut" }, { until: ".bb-conn" }); await fetch(`${room.srv.url}/api/presentations/fx-daylight`, { method: "DELETE" }); await go({ link: "open" }, { until: ".bb-error-page" }); ok("says it is gone", !/Reconnecting/.test(await text()), await text());
});
await check("the right answer is not on the phone before the reveal", "quiz-locked", async ({ p, ok, go, room, text }) => {
  ok("no verdict", !/Right,|Not this time/.test(await text())); await room.say({ t: "next" }); await go({ until: ".bb-phone-verdict" }); ok("verdict after it", /Right, \+\d+/.test(await text()), await text());
});
await check("after the end nothing can be sent, and the phone says so", "single", async ({ go, count, ok, text, room, shows }) => {
  const a = count("choice"); await go({ link: "cut" }, { until: ".bb-conn" }, pick); await room.say({ t: "end", on: true }); await go({ link: "open" }, { until: ".bb-wordmark" }, { wait: 500 });
  ok("not stored", count("choice") === a); ok("told", (await text()).includes("The session ended before it arrived"), await text()); ok("no reactions", !(await shows(".bb-reactions")));
});
await check("closing the voting stops an answer that is not sent", "closed", async ({ ok, shows, text, p }) => { ok("says it is closed", (await text()).includes("Voting is closed")); ok("no send button", !(await shows(SEND))); ok("answers cannot be tapped", await p.eval(`[...document.querySelectorAll(".bb-answers button")].every(b => b.disabled || b.getAttribute("aria-disabled") === "true")`)); });
await check("it works without storage and without crypto.randomUUID", "single", async ({ go, count, ok }) => { const a = count("choice"); await go(pick, { until: ".bb-confirm" }); ok("stored", count("choice") === a + 1); },
  { script: `for (const k of ["localStorage", "sessionStorage"]) Object.defineProperty(window, k, { get() { throw new Error("blocked"); } }); delete Crypto.prototype.randomUUID;` });
await check("a code joins at the eighth digit", "join", async ({ go, ok, p }) => { await go({ type: [".bb-code-input", "4821 7305"] }, { until: ".bb-reactions, .bb-answers, .bb-phone-wait" }); ok("the address names the presentation", (await p.eval("location.pathname")) === "/fxdaylight"); });
await check("a QR link joins", "join", async ({ ok, p, room, go }) => { await p.goto(`${room.link.url}/48217305?lang=en`, 300); await go({ until: ".bb-phone-wait" }); ok("in", (await p.eval("document.querySelector('h1').innerText")) === "You are in."); });
await check("a failed lookup is not called a wrong code", "join", async ({ go, ok, text }) => { await go({ link: "cut" }, { type: [".bb-code-input", "48217305"] }, { until: ".bb-field-error" }); ok("says so", (await text()).includes("did not answer"), await text()); });
await check("keyboard only: arrows move, Enter answers", "single", async ({ p, go, count, ok }) => {
  const a = count("choice"), key = async (key: string, code = key, vk = 0, text = "") => { await p.cmd("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key, code, windowsVirtualKeyCode: vk, text }); await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }); await sleep(60); };
  await key("Tab", "Tab", 9); await key("ArrowDown", "ArrowDown", 40); ok("an arrow moves and does not answer", (await p.eval("document.activeElement.innerText")).includes("Hybrid") && !(await p.eval("!!document.querySelector('.bb-answers .is-on')")));
  const ring = await p.eval("(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle + ' ' + s.outlineWidth; })()"); ok("focus is visible", /solid [2-9]/.test(ring), ring);
  await key("Enter", "Enter", 13, "\r"); await go({ until: ".bb-confirm" }); ok("stored", count("choice") === a + 1); ok("focus is on the confirmation", (await p.eval("document.activeElement.tagName")) === "H1", await p.eval("document.activeElement.outerHTML.slice(0,80)"));
});
// A phone keyboard takes about 300 CSS px. With interactive-widget=resizes-content Android shrinks the page by that much.
for (const [state, field] of [["join", ".bb-code-input"], ["cloud", ".bb-input"], ["open", ".bb-textarea"], ["qa", ".bb-textarea"], ["quiz-name", ".bb-input"], ["guess", ".bb-input"]]) await check(`with the keyboard open, the field and its button show: ${state}`, state, async ({ p, ok }) => {
  await p.viewport(390, 844 - 336, true); await p.eval(`document.querySelector('${field}').focus(); document.querySelector('${field}').scrollIntoView({ block: "nearest" })`); await sleep(250);
  const o = await p.eval(`(() => { const on = (e) => { const r = e.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; }; const f = document.querySelector('${field}'); const b = document.querySelector('form button[type=submit], .bb-submit .bb-btn'); return [on(f), on(b)]; })()`);
  ok("field", o[0]); if (state !== "quiz-name") ok("button", o[1]);
}, { lang: "pt", deck: state === "join" ? "daylight" : "midnight" });
await check("reduced motion: nothing moves", "offline-waiting", async ({ p, ok }) => { const n = await p.eval("document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.transitionProperty)"); ok("no running animation", n.length === 0, n); });
await check("a person who joins during a question can answer it straight away", "single", async ({ ok, shows }) => ok("answers are there", await shows(".bb-answers")));

if (!only) {
  const dir = mkdtempSync(join(tmpdir(), "bb-phone-")), { done, found } = await pictures(dir, SETS.slice(0, 5)); rmSync(dir, { recursive: true, force: true });
  for (const f of found) console.log(`FAIL ${f}`); console.log(`${found.length ? "FAIL" : "ok  "} ${done} screens: nothing off the side, cut off, too small to touch or too faint`); if (found.length) failed++;
}
await chrome.close(); console.log(failed ? `${failed} failed` : `all phone checks passed (${ran} behaviours)`); process.exit(failed ? 1 : 0);
