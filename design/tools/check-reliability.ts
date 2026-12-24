// What the presenter, the projector and the editor do when the connection or the server fails. The trouble is real: a
// relay that cuts, stalls or swallows everything (weak-link.ts), and a server process that stops and starts again.
// The phone has its own checks (check-phone.ts). Usage: npx vite build && node design/tools/check-reliability.ts [only words of a check's name]
import { Chrome, type Page } from "./chrome.ts";
import { control, startFixtureServer } from "./fixture-server.ts";
import { until } from "./phone-driver.ts";
import { at } from "./phone-states.ts";
import { weakLink } from "./weak-link.ts";

// With a password or a secret, projector links survive a restart of the server; without either they are made anew (auth.ts).
process.env.BURBURINHO_SECRET = "synthetic-test-secret";
const only = process.argv.slice(2).join(" ").toLowerCase(), chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), j = JSON.stringify;
let failed = 0, ran = 0;
type Case = { srv: Awaited<ReturnType<typeof startFixtureServer>>; link: Awaited<ReturnType<typeof weakLink>>; open: (path: string) => Promise<Page>; ok: (what: string, yes: unknown, saw?: unknown) => void; say: (...m: object[]) => Promise<void>; stored: () => Promise<any> };
const ID = "fx-daylight", text = (p: Page, sel = "body") => p.eval<string>(`document.querySelector(${j(sel)})?.innerText ?? ""`);
const press = (p: Page, key: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${j(key)}, bubbles: true, cancelable: true }))`);
const shows = (p: Page, words: string, sel = "body", ms = 30_000) => until(p, `(document.querySelector(${j(sel)})?.innerText ?? "").includes(${j(words)})`, ms, `"${words}" in ${sel}`);
async function check(name: string, body: (c: Case) => Promise<string | void>) {
  if (only && !name.toLowerCase().includes(only)) return;
  ran++; const srv = await startFixtureServer(".", 4459, { now: "real" }), link = await weakLink(4499, 4459), pages: Page[] = [], problems: string[] = []; let note: string | void;
  try {
    note = await body({
      srv, link, say: (...m) => control(srv.url, "daylight", ...m), stored: async () => (await fetch(`${srv.url}/api/presentations/${ID}`)).json(), ok: (what, yes, saw) => { if (!yes) problems.push(`${what}${saw === undefined ? "" : ` (saw ${j(saw)})`}`); },
      open: async (path) => { const p = await chrome.page(); pages.push(p); await p.viewport(1440, 900); await p.reducedMotion(true); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: "en-US" }); await p.goto(link.url + path, 700); return p; },
    });
  } catch (e) { problems.push(String(e).slice(0, 400)); }
  console.log(`${problems.length ? "FAIL" : "ok  "} ${name}${note ? `: ${note}` : ""}${problems.map((x) => `\n       ${x}`).join("")}`); if (problems.length) failed++;
  for (const p of pages) await p.close(); await link.close(); await srv.stop();
}
const screen = async (c: Case) => c.open(`/app/projector#${(await fetch(`${c.srv.url}/api/presentations/${ID}/projector`, { method: "POST" }).then((r) => r.json())).token}`);
const console_ = async (c: Case, id: string) => { await c.say({ t: "opening", on: false }, at(id)); const p = await c.open(`/app/p/${ID}/present`); await until(p, `!!document.querySelector(".pc-say")`); return p; };
const where = (p: Page) => p.eval<string>(`document.querySelector(".sv h1, .sv h2")?.innerText ?? document.querySelector(".sv")?.innerText.slice(0, 60) ?? ""`);
const LOST = "Connection lost", controlsOff = (p: Page) => p.eval<boolean>(`[...document.querySelectorAll("button")].filter((b) => /^(Next|Start|Hide|Show results|Close voting)/.test(b.innerText)).every((b) => b.disabled)`);

// ---------- presenter and projector ----------
const COUNT = `window.__sockets = 0; window.__sent = []; { const W = WebSocket; window.WebSocket = class extends W { constructor(...a) { super(...a); __sockets++; } send(d) { __sent.push(JSON.parse(d).t); super.send(d); } }; }`;
await check("presenter: keys pressed without a connection do nothing later", async (c) => {
  const p = await console_(c, "choice"), before = await where(p); c.link.cut(); await shows(p, LOST); c.ok("controls wait", await controlsOff(p));
  for (let i = 0; i < 4; i++) await press(p, "ArrowRight"); c.link.open(); await until(p, `!document.body.innerText.includes(${j(LOST)})`, 20_000); await sleep(600); c.ok("same slide", (await where(p)) === before, [before, await where(p)]);
  await press(p, "ArrowRight"); await until(p, `!(${j(before)} && document.querySelector(".sv")?.innerText.includes(${j(before)}))`, 4000, "one step forward");
});
await check("presenter: a command that gets no reply is noticed", async (c) => {
  const p = await console_(c, "choice"), before = await where(p); c.link.stall(); c.link.deafen(); const t = Date.now(); await press(p, "ArrowRight"); await shows(p, LOST, "body", 12_000); const took = (Date.now() - t) / 1000;
  c.link.cut(); c.link.open(); await until(p, `!document.body.innerText.includes(${j(LOST)})`, 20_000); await sleep(500); c.ok("shows the server's slide", (await where(p)) === before, await where(p)); return `after ${took.toFixed(1)} s`;
});
await check("projector: a connection that goes silent is noticed, and the room catches up", async (c) => {
  await c.say({ t: "opening", on: false }, at("choice")); const p = await screen(c); await until(p, `!!document.querySelector(".sv")`); const was = await text(p, ".sv");
  c.link.stall(); c.link.deafen(); const t = Date.now(); await shows(p, "Reconnecting", ".stage-reconnecting", 40_000); const took = (Date.now() - t) / 1000; c.ok("the last slide stays", (await text(p, ".sv")) === was);
  await c.say(at("open")); c.link.cut(); c.link.open(); await until(p, `!document.querySelector(".stage-reconnecting")`, 30_000); await sleep(300); c.ok("now on the new slide", (await text(p, ".sv")) !== was); return `after ${took.toFixed(1)} s`;
});
for (const [who, quick] of [["projector", false], ["presenter", true]] as const) await check(`${who}: only the WebSocket stalls, and ordinary requests still work`, async (c) => {
  await c.say({ t: "opening", on: false }, at("choice")); const p = quick ? await console_(c, "choice") : await screen(c); await until(p, `!!document.querySelector(".sv")`); const was = await text(p, ".sv");
  await p.eval(`window.__away = 0; new MutationObserver(() => { if (document.querySelector(".stage-reconnecting") || document.body.innerText.includes(${j(LOST)})) __away ||= Date.now(); }).observe(document.body, { childList: true, subtree: true })`);
  c.ok("a WebSocket was stalled", c.link.freezeSockets() > 0); const t = Date.now(); if (!quick) await c.say(at("open"));
  c.ok("a request still works", await p.eval(`fetch("/api/join/00000000").then((r) => r.status === 404)`)); await until(p, "!!window.__away", 28_000, "noticed within 28 s"); const took = ((await p.eval<number>("__away")) - t) / 1000;
  await until(p, `!document.querySelector(".stage-reconnecting") && !document.body.innerText.includes(${j(LOST)})`, 5000); await sleep(400); if (quick) { const n = c.link.freezeSockets(); c.ok("a new WebSocket", n > 0); await press(p, "ArrowRight"); await p.eval("window.__away = 0"); await until(p, "!!window.__away", 8000, "the lost command is noticed"); await sleep(1500); /* it must not run after all */ } c.ok(quick ? "the same slide" : "the slide that is on now", (await text(p, ".sv") === was) === quick); return `after ${took.toFixed(1)} s`;
});
await check("projector: a quiet room with a good connection is never called lost", async (c) => {
  await c.say({ t: "opening", on: false }, at("text")); const p = await screen(c), phone = await c.open("/fxdaylight?lang=en"); for (const x of [p, phone]) { await x.cmd("Page.addScriptToEvaluateOnNewDocument", { source: COUNT }); await x.cmd("Page.reload"); await sleep(1500); } await p.eval(`window.__lost = 0; new MutationObserver(() => { if (document.querySelector(".stage-reconnecting")) __lost++; }).observe(document.body, { childList: true, subtree: true })`);
  await sleep(35_000); c.ok("no notice", (await p.eval("__lost")) === 0); c.ok("the same connection", (await p.eval("__sockets")) === 1); const sent = (x: Page) => x.eval<string[]>("__sent"), beats = (await sent(p)).filter((t) => t === "beat").length;
  c.ok("asked for a sign of life a few times", beats >= 1 && beats <= 3, beats); c.ok("a phone sends none", (await sent(phone)).join() === "hello-audience", await sent(phone)); return `35 s, ${beats} beats`;
});
await check("presenter and projector: the server stops and starts again", async (c) => {
  const pc = await console_(c, "choice"), room = await screen(c); await until(room, `!!document.querySelector(".sv")`); const a = await text(room, ".sv"), b = await where(pc);
  await c.srv.restart(); await until(pc, `!document.body.innerText.includes(${j(LOST)}) && !!document.querySelector(".sv")`, 20_000); await until(room, `!document.querySelector(".stage-reconnecting")`, 20_000); await sleep(1500);
  c.ok("the same slide and results on the projector", (await text(room, ".sv")) === a, [a, await text(room)]); c.ok("and for the presenter", (await where(pc)) === b);
});
await check("presenter and projector: a new session and an edit made while they were away", async (c) => {
  const pc = await console_(c, "choice"), room = await screen(c); c.link.cut(); await shows(pc, LOST); const d = await c.stored(); d.slides.find((s: any) => s.id === "choice").config.question = "Edited while away?";
  await fetch(`${c.srv.url}/api/presentations/${ID}`, { method: "PUT", headers: { "content-type": "application/json" }, body: j({ slides: d.slides, base: d.updatedAt }) }); await c.say({ t: "new-session" });
  const guest = new WebSocket(`${c.srv.url.replace("http", "ws")}/ws`); await new Promise((r) => guest.addEventListener("open", r)); guest.send(j({ t: "hello-audience", slug: "fxdaylight", deviceId: "fx-new-session" })); await sleep(200); // without anybody in it, the next presenter window starts at the opening
  await c.say({ t: "opening", on: false }, at("choice")); c.link.open(); await until(room, `document.querySelector(".sv")?.innerText.includes("Edited while away?")`, 20_000, "the new words"); c.ok("no old results", !/52/.test(await text(room, ".sv")), await text(room, ".sv")); await until(pc, `document.querySelector(".sv")?.innerText.includes("Edited while away?")`, 20_000); guest.close();
});

// ---------- editor ----------
const SAVE = ".bb-save", NOT = "Not saved. Retrying…";
const desk = async (c: Case) => { const p = await c.open(`/app/p/${ID}/edit?slide=1`); await until(p, `!!document.querySelector(".ed-field")`); return p; };
const type = async (p: Page, t: string) => { await p.eval("document.querySelector('.ed-field').focus()"); await p.cmd("Input.insertText", { text: t }); await sleep(80); };
const warns = (p: Page) => p.eval<boolean>(`(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; })()`);
const has = async (c: Case, t: string) => (await c.stored()).slides.filter((s: any) => (s.config.question ?? "").includes(t)).length;
await check("editor: the server is away; the edit is kept, said to be unsaved, and stored without another edit", async (c) => {
  const p = await desk(c); c.ok("no warning when saved", !(await warns(p))); await p.eval(`window.__saves = []; new MutationObserver(() => { const t = document.querySelector("${SAVE}").innerText.trim(); if (__saves.at(-1) !== t) __saves.push(t); }).observe(document.querySelector("${SAVE}"), { childList: true, subtree: true, characterData: true })`);
  c.link.cut(); await type(p, " Kept"); await shows(p, NOT, SAVE); c.ok("leaving the page asks", await warns(p)); await sleep(4000); c.ok("nothing stored", (await has(c, "Kept")) === 0); await type(p, " twice"); await sleep(900);
  c.link.open(); await shows(p, "Saved", SAVE, 12_000); c.ok("stored once, with both edits", (await has(c, "Kept twice")) === 1, (await c.stored()).slides[1].config.question); c.ok("no warning any more", !(await warns(p)));
  const seen = await p.eval<string[]>("__saves"); c.ok("it never said Saved or Saving in between", seen.join() === ["Saving…", NOT, "Saved"].join(), seen);
});
await check("editor: a save that gets no reply at all is given up and tried again", async (c) => {
  const p = await desk(c); c.link.stall(); c.link.deafen(); const t = Date.now(); await type(p, " Silent"); await shows(p, "Saving…", SAVE, 3000); await shows(p, NOT, SAVE, 25_000); const took = (Date.now() - t) / 1000;
  c.link.cut(); c.link.open(); await shows(p, "Saved", SAVE, 12_000); c.ok("stored once", (await has(c, "Silent")) === 1); return `after ${took.toFixed(0)} s`;
});
await check("editor: the save arrived but its reply was lost; nothing is doubled", async (c) => {
  const p = await desk(c), n = (await c.stored()).slides.length; c.link.deafen(); await type(p, " Arrived"); await sleep(1200); c.ok("the server has it", (await has(c, "Arrived")) === 1); c.ok("the editor does not claim it", !(await text(p, SAVE)).includes("Saved"), await text(p, SAVE));
  await type(p, " and more"); c.link.cut(); await shows(p, NOT, SAVE); c.link.open(); await shows(p, "Saved", SAVE, 12_000); c.ok("one slide, newest words", (await has(c, "Arrived and more")) === 1 && (await c.stored()).slides.length === n, (await c.stored()).slides.length - n); c.ok("no talk of another tab", !/another tab|both/i.test(await text(p, ".bb-toasts")));
});
await check("editor: the server restarts during typing", async (c) => {
  const p = await desk(c); await type(p, " Before"); const back = c.srv.restart(); await type(p, " during"); await back; await shows(p, "Saved", SAVE, 15_000); c.ok("stored", (await has(c, "Before during")) === 1);
});
await check("editor: the presentation was moved to the trash", async (c) => {
  const p = await desk(c); await fetch(`${c.srv.url}/api/presentations/${ID}`, { method: "DELETE" }); await type(p, " Trash"); await shows(p, "is in the trash", SAVE); await fetch(`${c.srv.url}/api/trash/${ID}/restore`, { method: "POST" }); await shows(p, "Saved", SAVE, 12_000); c.ok("stored once it is back", (await has(c, "Trash")) === 1);
});
await chrome.close(); console.log(failed ? `${failed} failed` : `all reliability checks passed (${ran})`); process.exit(failed ? 1 : 0);
