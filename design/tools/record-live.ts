// The video of the live reviews (steps 6 and 7): projector, presenter and one phone on one live session, in the built app.
// Three frames in one page; the pointer, labels and captions belong to the video. Clicks and keys are scripted, people are synthetic.
// Usage: node design/tools/record-live.ts <out.mp4>     needs ffmpeg and a fresh `npx vite build`
import { asPhone } from "./synthetic-phone.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { startFixtureServer } from "./fixture-server.ts";
import { cuttable } from "./room-page.ts";

const out = process.argv[2]; if (!out) { console.error("usage: node design/tools/record-live.ts <out.mp4>"); process.exit(2); }
const W = 1920, H = 1200, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), dir = mkdtempSync(join(tmpdir(), "bb-video-"));
const srv = await startFixtureServer(".", 4457, { workspace: 8, now: "real" }), chrome = await Chrome.launch(), p = await chrome.page();
const opts = (...l: string[]) => l.map((label, i) => ({ id: "abcdef"[i], label }));
const slides = [
  { id: "v1", type: "multiple_choice", notes: "Keep the split hidden until most people answered. Then ask who changed their mind this year.", config: { question: "Which technology will have the greatest impact on your organization?", options: opts("Generative AI", "Hybrid Cloud", "Quantum Computing", "Cybersecurity"), multiple: false, showPercent: true, chart: "dots" } },
  { id: "v2", type: "word_cloud", notes: "Pick one word and ask for a story.", config: { question: "In one word, what slows AI adoption down?", maxPerPerson: 1 } },
  { id: "v3", type: "quiz_choice", notes: "The answer surprises most teams.", config: { question: "What share of our workloads already runs in the cloud?", options: opts("About 25%", "About 45%", "About 65%", "About 85%"), correctId: "c", timeLimit: 20, scoring: "time" } },
  { id: "v4", type: "leaderboard", config: { title: "Quiz leaderboard" } },
];
const api = (path: string, method: string, body?: unknown) => fetch(srv.url + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json()) as Promise<any>;
const made = await api("/api/presentations", "POST", { title: "Cloud & AI Strategy 2027" }), pres = await api(`/api/presentations/${made.id}`, "PUT", { slides }), { token } = await api(`/api/presentations/${made.id}/projector`, "POST");

await p.viewport(W, H); await p.reducedMotion(false); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: "en-US" }); await cuttable(p);
await p.goto(`${srv.url}/api/config`, 100);
await p.eval(`(() => { document.documentElement.innerHTML = \`<head><style>@font-face{font-family:B;src:local("DM Sans")}body{margin:0;background:#E4E0D5;overflow:hidden;font:500 17px/1.4 "DM Sans",system-ui,sans-serif;color:#50525f}
  iframe{position:absolute;border:0;transform-origin:0 0;background:#fff;box-shadow:0 0 0 1px #cfc9ba}#room{left:24px;top:44px;width:1280px;height:720px;transform:scale(.75)}#pc{left:24px;top:628px;width:1440px;height:860px;transform:scale(.65)}#ph{left:1468px;top:300px;width:390px;height:844px;border-radius:26px}
  .l{position:absolute;font-weight:700;color:#141a33;font-size:16px}#cap{position:absolute;left:1030px;top:44px;width:830px}#cap b{display:block;font-size:38px;line-height:1.15;color:#141a33;letter-spacing:-.01em;margin-bottom:10px}#cap span{font-size:23px;line-height:1.4}#k{position:absolute;left:1030px;top:700px;width:400px;font-size:21px;line-height:1.5}kbd{display:inline-block;min-width:34px;padding:6px 14px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1px #bdb6a5;font:700 24px "DM Sans",system-ui;color:#141a33;text-align:center;margin-bottom:8px}
  #ptr{position:absolute;left:0;top:0;width:34px;height:34px;border-radius:50%;background:#2247dd55;box-shadow:0 0 0 2px #2247dd;opacity:0;transition:transform .5s cubic-bezier(.3,0,.2,1),opacity .2s}</style></head><body>
  <span class="l" style="left:24px;top:14px">Projector</span><span class="l" style="left:24px;top:598px">Presenter</span><span class="l" style="left:1468px;top:268px">Phone</span>
  <iframe id="room" src="/app/projector#${token}"></iframe><iframe id="pc" src="/app/p/${made.id}/present?from=start"></iframe><iframe id="ph" src="/"></iframe><div id="cap"></div><div id="k"></div><i id="ptr"></i></body>\`; })()`);
const doc = (f: string) => `document.getElementById("${f}").contentDocument`, on = <T = any>(f: string, code: string) => p.eval<T>(`(() => { const d = ${doc(f)}, w = document.getElementById("${f}").contentWindow; ${code} })()`);
const until = async (f: string, code: string, ms = 12000) => { for (let i = 0; i < ms / 80; i++) { if (await on(f, `return !!(${code})`).catch(() => false)) return; await sleep(80); } throw new Error(`never in ${f}: ${code}`); };
const say = (title: string, text: string) => p.eval(`document.getElementById("cap").innerHTML = ${JSON.stringify(`<b>${title}</b><span>${text}</span>`)}`);
const key = async (k: string, what: string, label = k.toUpperCase(), after = 700) => { await p.eval(`document.getElementById("k").innerHTML = ${JSON.stringify(`<kbd>${label}</kbd><br>${what}`)}`); await sleep(450); await on("pc", `d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`); await sleep(after); };
const tap = async (code: string, after = 500) => { await until("ph", code); await p.eval(`(() => { const d = ${doc("ph")}, r = (${code}).getBoundingClientRect(), q = document.getElementById("ptr"); q.style.opacity = 1; q.style.transform = \`translate(\${1468 + r.x + r.width / 2 - 17}px, \${300 + r.y + r.height / 2 - 17}px)\`; })()`); await sleep(620); await on("ph", `(${code}).click()`); await p.eval(`setTimeout(() => { document.getElementById("ptr").style.opacity = 0; }, 300)`); await sleep(after); };
const typeIn = async (sel: string, text: string) => { await until("ph", `d.querySelector(${JSON.stringify(sel)})`); for (let i = 1; i <= text.length; i++) { await on("ph", `const e = d.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(w[e.tagName === "TEXTAREA" ? "HTMLTextAreaElement" : "HTMLInputElement"].prototype, "value").set.call(e, ${JSON.stringify(text.slice(0, i))}); e.dispatchEvent(new w.Event("input", { bubbles: true }))`); await sleep(80); } };
const btn = (t: string) => `[...d.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(t)})`;

// 147 synthetic people over the connection phones use. They arrive in a wave, not at a fixed pace.
const wss: WebSocket[] = []; let sent = 0;
const arrive = async (from: number, to: number, ms: number) => { for (let i = from; i < to; i++) { const w = asPhone(new WebSocket(srv.url.replace("http", "ws") + "/ws")); wss[i] = w; w.addEventListener("open", () => w.send(JSON.stringify({ t: "hello-audience", slug: pres.slug, deviceId: `video-${i}` }))); const x = (i - from) / (to - from); await sleep((ms / (to - from)) * (1.9 - 1.8 * Math.sin(Math.PI * x))); } };
const answer = async (people: number[], slideId: string, payload: (i: number) => unknown, ms: number) => { for (const i of people) { wss[i].send(JSON.stringify({ t: "respond", id: `video-answer-${sent++}`, slideId, payload: payload(i) })); await sleep((ms / people.length) * (0.4 + 1.2 * ((i * 37) % 10) / 10)); } };
const crowd = (n: number) => Array.from({ length: n }, (_, i) => (i * 59) % n);
const pick = (i: number, cuts: number[]) => "abcd"[cuts.findIndex((c) => (i * 41) % 147 < c)];

const frames: { file: string; t: number }[] = []; let n = 0;
chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(n++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); frames.push({ file, t: m.params.metadata.timestamp }); p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }); });
await until("room", "d.querySelector('.bb-opening')"); await until("pc", "d.querySelector('.pc-say')"); await until("ph", "d.querySelector('.bb-code-input')");
await say("Before anybody arrives", "The projector opens on the title and how to join. No slide is shown yet."); await sleep(800);
await p.cmd("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
const chapters: [number, string][] = [], t0 = performance.now(), chapter = async (title: string, text: string, ms = 900) => { chapters.push([(performance.now() - t0) / 1000, title]); await say(title, text); await p.eval(`document.getElementById("k").innerHTML = ""`); await sleep(ms); };

await sleep(2400); await chapter("The first person joins", "The eighth digit joins. The ringed dot on the phone is this person; the projector shows it like everybody else."); await typeIn(".bb-code-input", pres.code); await until("ph", "d.querySelector('.bb-phone-crowd')"); await sleep(2600);
await chapter("The room gathers", "One dot for each person. It moves only because somebody joined.", 300); await arrive(0, 147, 11000); await sleep(2200);
await chapter("The presenter starts", "One key. Results start hidden here, so nobody follows the crowd."); await key("ArrowRight", "Start with slide 1", "→", 1100); await key("h", "Hide results", "H", 900);
await chapter("The question changes while somebody is answering", "The choice was not sent yet. The phone clears it, says so, and asks them to read again."); await tap(`d.querySelectorAll(".bb-answers button")[1]`, 900);
{ const now = await api(`/api/presentations/${made.id}`, "GET"); now.slides[0].config.question = "Which technology will have the greatest impact on your organization by 2030?"; await api(`/api/presentations/${made.id}`, "PUT", { slides: now.slides, agreed: { deleted: [], order: true }, base: now.updatedAt }); } await until("ph", "d.querySelector('.bb-banner')"); await sleep(3600);
await chapter("People answer", "The room sees how many answered. Only the presenter sees the split."); const vote = answer(crowd(125), "v1", (i) => ({ choices: [pick(i, [60, 100, 116, 147])] }), 9500); await sleep(2600); await tap(`d.querySelectorAll(".bb-answers button")[0]`, 500); await tap(btn("Send answer"), 300); await until("ph", "d.querySelector('.bb-confirm')"); await vote; await sleep(1500);
await chapter("Somebody arrives late", "J covers the slide with a large code. The votes stay as they are."); await key("j", "Show join code", "J", 1800); for (let i = 147; i < 150; i++) await arrive(i, i + 1, 500); await sleep(900); await key("j", "Put join code away", "J", 1000);
await chapter("Close, then reveal", "The crowd splits into the answers it gave."); await key("c", "Close voting", "C", 1300); await key("h", "Reveal to the room", "H", 4200);
await chapter("Next slide", "The notes and the next slide are only in the presenter’s window."); await key("ArrowRight", "Next slide", "→", 700); await key("c", "Reopen voting", "C", 900);
const words = ["skills", "trust", "data", "budget", "security", "legacy", "data", "skills", "culture", "governance", "data", "time", "skills", "trust", "cost", "data"]; await on("pc", "return d.querySelector('.pc-say').innerText").then(async (s: string) => { if (/hidden/i.test(s)) await key("h", "Show results as they arrive", "H", 600); });
const w2 = answer(crowd(90), "v2", (i) => ({ text: words[i % words.length] }), 7000); await sleep(900); await typeIn(".bb-phone-send input", "skills"); await chapter("The phone loses its connection", "The word waits on the phone, and the phone says so. It is confirmed only when the server has it.", 0); await on("ph", "w.__cut(true)"); await sleep(900); await tap(btn("Send"), 3200); await on("ph", "w.__cut(false)"); await tap("d.querySelector('.bb-conn-retry')", 300); await until("ph", "d.querySelector('.bb-confirm')"); await w2; await sleep(2200);
await chapter("The projector loses its connection", "It keeps the slide and comes back by itself."); await on("room", "w.__cut(true)"); await sleep(2600); await on("room", "w.__cut(false)"); await until("room", "!d.querySelector('.stage-reconnecting')", 15000); await sleep(1200);
await chapter("A quiz question", "First a get ready screen, then the question with its clock."); await key("ArrowRight", "Next slide", "→", 1200);
const NAMES = ["Ana", "Bruno", "Carla", "Davi", "Elena", "Felipe", "Grace", "Hugo", "Iris", "Jonas", "Kaya", "Lucas", "Maya", "Noah", "Olga", "Pedro"]; crowd(147).forEach((i) => wss[i].send(JSON.stringify({ t: "profile", name: `${NAMES[i % 16]} ${"ABCDEFGHIJ"[Math.floor(i / 16)]}.`, avatar: "🦊" })));
await tap(btn("Join the quiz"), 1600); await key("ArrowRight", "Start the question", "→", 300); await until("ph", "d.querySelector('.bb-qtimer')", 15000); await sleep(500);
const w3 = answer(crowd(130), "v3", (i) => ({ choice: pick(i, [16, 62, 133, 147]) }), 6500); await sleep(1500); await tap(`[...d.querySelectorAll(".bb-answers button")].find((b) => /65%/.test(b.textContent))`, 200); await w3; await sleep(900);
await chapter("The right answer", "It reaches the projector and the phones only now."); await key("ArrowRight", "Reveal the answer", "→", 3800); await key("ArrowRight", "Next slide", "→", 3200);
await chapter("The end", "Asked once, then the room gets a closing screen. The answers stay in the results."); await on("pc", "d.querySelector('.pc-endbtn').click()"); await sleep(1500); await on("pc", "[...d.querySelectorAll('dialog[open] button')].at(-1).click()"); await sleep(4200);
await p.cmd("Page.stopScreencast"); await sleep(300); const end = frames[0].t + (performance.now() - t0) / 1000; wss.forEach((w) => w.close()); await chrome.close(); await srv.stop();

writeFileSync(join(dir, "list.txt"), frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - f.t).toFixed(5)}`).join("\n") + `\nfile '${frames.at(-1)!.file}'\n`);
const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${W}:${H}:in_range=pc:out_range=tv,format=yuv420p`, "-t", (end - frames[0].t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", "-map_metadata", "-1", resolve(out)], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });
console.log(`${frames.length} frames, ${(end - frames[0].t).toFixed(1)} s`); for (const [t, c] of chapters) console.log(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}  ${c}`);
process.exit(r.status ?? 1);
