// The pictures of the step 9 review: phone, editor, presenter and projector while something fails, and the corrected results.
// Usage: npx vite build && node design/tools/capture-reliability.ts <dir> [--before <built checkout of step 8>]
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { control, startFixtureServer, stillPage } from "./fixture-server.ts";
import { phoneRoom, until } from "./phone-driver.ts";
import { phone } from "./phone-pictures.ts";
import { STATES, at } from "./phone-states.ts";
import { weakLink } from "./weak-link.ts";

const dir = resolve(process.argv[2]), b = process.argv.indexOf("--before"), HERE = resolve(import.meta.dirname, "../.."), roots: [string, string][] = [["after", HERE], ...(b > 0 ? [["before", resolve(process.argv[b + 1])] as [string, string]] : [])];
const chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), j = JSON.stringify, problems: string[] = [];
const shot = async (p: Page, name: string, full = false) => { const f = join(dir, `${name}.png`); mkdirSync(dirname(f), { recursive: true }); await p.screenshot(f, full); const bad = await p.eval<string[]>(`[...document.querySelectorAll("button, p, span, h1, h2, small, td")].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== "visible" && getComputedStyle(e).textOverflow !== "ellipsis" && e.clientWidth > 2).map((e) => e.className + ": " + e.textContent.slice(0, 50)).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ["the page is wider than the window"] : [])`); problems.push(...bad.map((x) => `${name}: ${x}`)); };
const attempt = async (name: string, f: () => Promise<void>) => { try { await f(); } catch (e) { problems.push(`${name}: ${String(e).slice(0, 250)}`); } };

for (const [when, root] of roots) {
  // ---------- phone ----------
  for (const [deck, lang, tag] of [["daylight", "en", "paper-en"], ["midnight-pt", "pt", "night-pt"]] as const) for (const id of when === "before" ? ["vote-waiting"] : ["vote-waiting", "vote-offline", "vote-lost", "offline", "offline-waiting"]) await attempt(`${when} ${id} ${tag}`, async () => {
    const st = STATES.find((s) => s.id === id)!, room = await phoneRoom(root, deck === "midnight-pt" ? "longpt" : deck, 4455), p = await phone(chrome, st, { w: 390, h: 844, lang });
    try { await room.reach(p, st, (u) => p.goto(u, 250), lang); await sleep(800); await shot(p, `${when}/phone-${id}-${tag}`); } finally { await p.close(); await room.stop(); }
  });
  // ---------- editor, presenter, projector ----------
  for (const lang of ["en", "pt"] as const) await attempt(`${when} desk ${lang}`, async () => {
    const deck = lang === "pt" ? "longpt" : "daylight", srv = await startFixtureServer(root, 4455, { now: "real" }), link = await weakLink(4495, 4455), pages: Page[] = [];
    const open = async (path: string, w = 1280, h = 800) => { const p = await chrome.page(); pages.push(p); await p.viewport(w, h); await p.reducedMotion(true); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: lang === "pt" ? "pt-BR" : "en-US" }); const [a, hash] = path.split("#"); await p.goto(`${link.url}${a}${a.includes("?") ? "&" : "?"}lang=${lang}${hash ? `#${hash}` : ""}`, 900); return p; };
    try {
      await control(srv.url, deck, { t: "opening", on: false }, at("choice"));
      const token = async () => (await fetch(`${srv.url}/api/presentations/fx-${deck}/projector`, { method: "POST" }).then((r) => r.json())).token, ed = await open(`/app/p/fx-${deck}/edit?slide=1`), pc = await open(`/app/p/fx-${deck}/present`), room = await open(`/app/projector#${await token()}`, 1280, 720);
      await until(ed, `!!document.querySelector(".ed-field")`); await until(room, `!!document.querySelector(".sv")`); link.cut();
      await ed.eval("(() => { const e = document.querySelector('.ed-field'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()"); await ed.cmd("Input.insertText", { text: " 2027" }); await sleep(2500);
      await shot(ed, `${when}/editor-retrying-${lang}`); await shot(pc, `${when}/presenter-lost-${lang}`); await shot(room, `${when}/projector-lost-${lang}`);
      link.open(); await sleep(9000); await shot(ed, `${when}/editor-saved-${lang}`); await shot(pc, `${when}/presenter-back-${lang}`);
      await fetch(`${srv.url}/api/presentations/fx-${deck}`, { method: "DELETE" }); await ed.cmd("Input.insertText", { text: "!" }); await sleep(1500); await shot(ed, `${when}/editor-trash-${lang}`);
    } finally { for (const p of pages) await p.close(); await link.close(); await srv.stop(); }
  });
  if (when === "after") await attempt("versions", async () => {
    const srv = await startFixtureServer(root, 4455);
    try { for (const lang of ["en", "pt"]) { const v = await stillPage(chrome, 1280, 900, { lang: lang === "pt" ? "pt-BR" : "en-US" }), id = `fx-session-${lang}`; await v.goto(`${srv.url}/app/p/${id}/results?tab=questions&lang=${lang}`, 900); await v.eval(`document.querySelectorAll(".rs-item")[1].scrollIntoView()`); await sleep(400); await shot(v, `after/versions-${lang}`); await v.close(); } } finally { await srv.stop(); }
  });
  // ---------- results of a question whose words changed ----------
  await attempt(`${when} results`, async () => {
    const srv = await startFixtureServer(root, 4455, { now: "real" }), send = (path: string, method: string, body: object) => fetch(srv.url + path, { method, headers: { "content-type": "application/json" }, body: j(body) }).then((r) => r.json());
    const ask = (question: string, yes: string, no: string) => ({ id: "vote", type: "multiple_choice", config: { question, options: [{ id: "a", label: yes }, { id: "b", label: no }], multiple: false, showPercent: true, chart: "dots" } });
    const socks: WebSocket[] = [], join_ = async (hello: object) => { const w = new WebSocket(srv.url.replace("http", "ws") + "/ws"); socks.push(w); let state: any; w.addEventListener("message", (e) => { const m = JSON.parse(String(e.data)); if (m.t.endsWith("-state")) state = m; }); await new Promise((r) => w.addEventListener("open", r)); w.send(j(hello)); while (!state) await sleep(10); return { tell: (m: object) => w.send(j(m)), now: () => state }; };
    try {
      const { id } = await send("/api/presentations", "POST", { title: "General assembly" }); let p = await send(`/api/presentations/${id}`, "PUT", { slides: [ask("Do you approve the proposal?", "Yes", "No")] });
      const pc = await join_({ t: "hello-presenter", presentationId: id }); pc.tell({ t: "opening", on: false }); await sleep(200);
      const people = []; for (let i = 0; i < 40; i++) people.push(await join_({ t: "hello-audience", slug: p.slug, deviceId: `synthetic-${i}` })); await sleep(300);
      people.forEach((x, i) => x.tell({ t: "respond", id: `synthetic-${i}`, slideId: "vote", payload: { choices: [i < 31 ? "a" : "b"] }, revision: x.now().revision })); await sleep(500);
      p = await send(`/api/presentations/${id}`, "PUT", { slides: [ask("Do you reject the proposal?", "Yes", "No")] }); await sleep(2500);
      for (const lang of ["en", "pt"]) { const v = await stillPage(chrome, 1280, 620, { lang: lang === "pt" ? "pt-BR" : "en-US" }); await v.goto(`${srv.url}/app/p/${id}/results?tab=questions&lang=${lang}`, 900); await shot(v, `${when}/results-${lang}`); await v.close(); }
    } finally { socks.forEach((w) => w.close()); await srv.stop(); }
  });
}
await chrome.close(); for (const x of problems) console.log(`FAIL ${x}`); console.log(problems.length ? `${problems.length} findings` : `pictures in ${dir}, nothing cut`); process.exit(problems.length ? 1 : 0);
