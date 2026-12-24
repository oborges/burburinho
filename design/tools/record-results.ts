// A short video of the results page: a real session with synthetic people, edits afterwards, and an old session.
// Usage: npx vite build && node design/tools/record-results.ts <dir>     needs ffmpeg
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { startFixtureServer } from "./fixture-server.ts";
import { asPhone } from "./synthetic-phone.ts";

const out = resolve(process.argv[2]!), W = 1440, H = 900, TOP = 84, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
const srv = await startFixtureServer(".", 4468, { now: "real" }), ws = srv.url.replace("http", "ws") + "/ws", opened = (w: WebSocket) => new Promise<WebSocket>((ok) => w.addEventListener("open", () => ok(w), { once: true }));
const api = async (path: string, method = "GET", body?: object) => (await fetch(srv.url + path, { method, headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })).json() as any;
const items = (...l: string[]) => l.map((label, i) => ({ id: `o${i + 1}`, label }));
const p0 = await api("/api/presentations", "POST", { title: "Team day" }), id = p0.id, slides = [
  { id: "hello", type: "text", config: { heading: "Team day", body: "What we do next" } },
  { id: "where", type: "multiple_choice", config: { question: "Where should we meet next?", options: items("Lisbon", "Nairobi", "Toronto", "Osaka"), multiple: false, showPercent: true, chart: "dots" } },
  { id: "word", type: "word_cloud", config: { question: "Today, in one word", maxPerPerson: 1 } },
  { id: "later", type: "open_ended", config: { question: "What should we stop doing?", multiple: false, voting: false } }];
await api(`/api/presentations/${id}`, "PUT", { slides });
{ // the session: 40 people, two questions, one slide never reached
  const c = await opened(new WebSocket(ws)), say = async (m: object, ms = 200) => { c.send(JSON.stringify(m)); await sleep(ms); }; await say({ t: "hello-presenter", presentationId: id });
  const people = await Promise.all(Array.from({ length: 40 }, () => opened(asPhone(new WebSocket(ws))))); people.forEach((w, i) => w.send(JSON.stringify({ t: "hello-audience", slug: p0.slug, deviceId: `film-${i}` }))); await sleep(500);
  const all = async (slideId: string, payload: (i: number) => object) => { people.forEach((w, i) => w.send(JSON.stringify({ t: "respond", id: `film-${slideId}-${i}`, slideId, payload: payload(i) }))); await sleep(700); };
  await say({ t: "goto", index: 0 }); await say({ t: "goto", index: 1 }, 400); await all("where", (i) => ({ choices: [`o${[1, 1, 1, 2, 2, 3, 1, 4][i % 8]}`] })); await say({ t: "goto", index: 2 }, 400); const WORDS = ["clear", "energy", "busy", "clear", "hopeful", "curious", "energy", "clear"]; await all("word", (i) => ({ text: WORDS[i % 8] }));
  await say({ t: "new-session" }, 300); people.forEach((w) => w.close()); c.close(); await sleep(200);
}
const chrome = await Chrome.launch(), p = await chrome.page(), dir = mkdtempSync(join(tmpdir(), "bb-film-")), frames: { file: string; t: number }[] = []; let k = 0;
await p.viewport(W, H + TOP); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.goto(`${srv.url}/api/config`, 100);
await p.eval(`document.documentElement.innerHTML = \`<head><style>body{margin:0;background:#141a33;overflow:hidden;font:500 21px/1.3 "DM Sans",system-ui;color:#fff}#cap{position:absolute;left:32px;right:32px;top:0;height:${TOP}px;display:flex;align-items:center;gap:20px}#cap b{font-size:26px;white-space:nowrap}iframe{position:absolute;left:0;top:${TOP}px;width:${W}px;height:${H}px;border:0;background:#fff}
#ptr{position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50%;background:#2247dd55;box-shadow:0 0 0 2px #2247dd;opacity:0;transition:transform .5s,opacity .2s}</style></head><body><div id="cap"></div><iframe></iframe><div id="ptr"></div></body>\``);
const d = `document.querySelector("iframe").contentDocument`, see = async (js: string) => { for (let i = 0; i < 100; i++) { if (await p.eval(`(() => { const d = ${d}; return !!d && !!(${js}); })()`)) return; await sleep(100); } throw new Error(`never: ${js}`); };
const go = async (path: string, js: string) => { await p.eval(`document.querySelector("iframe").src = ${JSON.stringify(path)}`); await sleep(300); await see(js); await sleep(400); };
const say = async (title: string, text: string, ms = 2600) => { await p.eval(`document.getElementById("cap").innerHTML = ${JSON.stringify(`<b>${title}</b><span>${text}</span>`)}`); await sleep(ms); };
const click = async (js: string, ms = 900) => { await see(js); await p.eval(`(() => { const d = ${d}, r = (${js}).getBoundingClientRect(), i = document.getElementById("ptr"); i.style.opacity = 1; i.style.transform = "translate(" + (r.x + Math.min(r.width / 2, 80) - 15) + "px," + (${TOP} + r.y + r.height / 2 - 15) + "px)"; })()`); await sleep(650); await p.eval(`(() => { const d = ${d}; const e = ${js}; e.focus(); e.click(); document.getElementById("ptr").style.opacity = 0; })()`); await sleep(ms); };
const tab = (name: string) => `[...d.querySelectorAll("[role=tab]")].find((b) => b.textContent.startsWith("${name}"))`, scroll = async (y: number, ms = 1600) => { await p.eval(`${d}.scrollingElement.scrollTo({ top: ${y}, behavior: "smooth" })`); await sleep(ms); };
const key = async (k2: string, code: number, modifiers = 0) => { for (const type of ["keyDown", "keyUp"]) await p.cmd("Input.dispatchKeyEvent", { type, key: k2, code: k2, windowsVirtualKeyCode: code, modifiers }); await sleep(700); };

await go(`/app/p/${id}/results?lang=en`, `d.querySelector(".rs-stats")`);
chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(k++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); frames.push({ file, t: m.params.metadata.timestamp }); void p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {}); });
await p.cmd("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H + TOP, everyNthFrame: 1 }); const t0 = performance.now();
await say("Results", "40 simulated people were in this session. It is closed.", 3000);
await click(tab("Questions")); await say("Questions", "Every slide of the session in its order, with the charts of the stage.", 1400); await scroll(420); await scroll(900); await say("Not presented", "The last slide was never reached, and the page says so.", 2400); await scroll(0, 700);
await click(tab("Participants")); await say("Participants", "What each person answered.", 2400);
await go(`/app/p/${id}/edit?slide=1&lang=en`, `d.querySelector(".ed-rail [aria-current=true]")`); await say("Now the presentation changes", "The question people answered is deleted. Nothing asks: the closed session has its own copy.", 1800);
await p.eval(`(() => { const w = document.querySelector("iframe"); w.focus(); ${d}.querySelector(".ed-rail [aria-current=true]").focus(); })()`); await key("Delete", 46); await see(`d.querySelectorAll(".ed-rail > ol > li").length === 3 && /Saved/.test(d.querySelector(".bb-save").textContent)`); await sleep(1800);
await go(`/app/p/${id}/results?lang=en&tab=questions`, `d.querySelector(".result-stage")`); await scroll(150, 500); await say("The session did not change", "The deleted question is still here, in its place, with its 40 answers.", 3800);
await go(`/app/p/fx-session-en/results?lang=en`, `d.querySelector(".rs-stats")`); await say("A session from before", "Older sessions have no copy of their slides. This page says it; the CSV file does not change.", 900); await p.eval(`(() => { const s = ${d}.querySelector("main select"); s.value = "fx-session-en-old"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`); await see(`d.querySelector("main .bb-banner")`); await sleep(4800);
await p.cmd("Page.stopScreencast"); await sleep(200); const end = frames[0]!.t + (performance.now() - t0) / 1000; chrome.close(); await srv.stop();
writeFileSync(join(dir, "list.txt"), frames.map((x, i) => `file '${x.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - x.t).toFixed(5)}`).join("\n") + `\nfile '${frames.at(-1)!.file}'\n`);
const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${W}:${H + TOP}:in_range=pc:out_range=tv,format=yuv420p`, "-t", (end - frames[0]!.t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-movflags", "+faststart", join(out, "results.mp4")], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true }); console.log(r.status ? "ffmpeg failed" : `results.mp4: ${(end - frames[0]!.t).toFixed(1)} s`); process.exit(r.status ?? 1);
