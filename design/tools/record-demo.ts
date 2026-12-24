// The demonstration video of the step 4 review. Production's slide renderer in the stage lab, synthetic people, no server.
// Headless Chrome paints in real time, so the motion is what a projector shows; frames keep their own timestamps.
// Usage: node design/tools/record-demo.ts <out.mp4>     needs ffmpeg and a fresh lab: npx vite build --config design/system/vite.lab.config.ts
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Chrome } from "./chrome.ts";

const out = process.argv[2]; if (!out) { console.error("usage: node design/tools/record-demo.ts <out.mp4>"); process.exit(2); }
const dir = mkdtempSync(join(tmpdir(), "bb-video-")), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chrome = await Chrome.launch(), p = await chrome.page();
await p.viewport(1920, 1080); await p.reducedMotion(false); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true });
await p.goto(`${pathToFileURL(resolve(import.meta.dirname, "../system/lab/index.html"))}?bare&type=quiz_choice&n=1`, 400);
// The stage in a 1760×990 frame, with the caption under it: captions are the video's, never the product's.
await p.eval(`(() => { const s = document.createElement("style"); s.textContent = "body{margin:0;background:#fff}.lab-bare{inset:0 80px 90px 80px!important}#cap{position:fixed;left:80px;right:80px;bottom:0;height:90px;display:flex;align-items:center;gap:28px;font:500 27px/1.2 'DM Sans',sans-serif;color:#50525f}#cap b{font-weight:700;color:#141a33;white-space:nowrap}#cap i{margin-left:auto;font-style:normal;font-size:20px;white-space:nowrap}";
  document.head.append(s); const c = document.createElement("div"); c.id = "cap"; document.body.append(c); })()`);
const set = (s: object) => p.eval(`window.lab.set(${JSON.stringify(s)})`);
const say = (title: string, text: string) => p.eval(`document.getElementById("cap").innerHTML = ${JSON.stringify(`<b>${title}</b><span>${text}</span><i>Synthetic people</i>`)}`);
/** Moves a number from a to b in `ms`, in steps people would cause: a few at a time, a little uneven. */
const count = async (a: number, b: number, ms: number, put: (n: number) => Promise<unknown>) => { const t0 = performance.now(); for (;;) { const k = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - k) ** 1.6; await put(Math.round(a + (b - a) * e)); if (k === 1) return; await sleep(70 + 60 * Math.abs(Math.sin(k * 40))); } };

const frames: { file: string; t: number }[] = []; let n = 0;
chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(n++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); frames.push({ file, t: m.params.metadata.timestamp }); void p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }); });

const MC = { type: "multiple_choice", chart: "dots", multiple: false, waiting: false };
await set({ type: "quiz_choice", n: 1, answered: 0, waiting: true, shown: false, theme: "paper" }); await say("Waiting room", "A quiz lobby. Each dot is a person who joined."); await sleep(600);
await p.cmd("Page.startScreencast", { format: "jpeg", quality: 93, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const chapters: [number, string][] = [], t0 = performance.now(), chapter = async (title: string, text: string) => { chapters.push([(performance.now() - t0) / 1000, title]); await say(title, text); };
await sleep(1800);
await chapter("Participants arriving", "The crowd grows as phones connect. Places stay fixed."); await count(1, 148, 6500, (v) => set({ n: v })); await sleep(1800);
await set({ ...MC, n: 148, answered: 0, shown: false }); await chapter("Waiting for votes", "A question opens. Empty rings are people who have not answered."); await sleep(3000);
await chapter("Votes arriving", "A ring fills when somebody answers."); await count(0, 126, 7000, (v) => set({ answered: v })); await sleep(800);
await chapter("Hidden results", "The picture holds two totals only: who is here, and who answered."); await sleep(3500);
await set({ shown: true }); await chapter("Results reveal", "Each dot travels to an answer. Matched by position, never by arrival."); await sleep(4800);
await chapter("Late votes", "New answers add dots. Nothing already on the stage moves."); await count(126, 146, 3500, (v) => set({ answered: v })); await sleep(1800);
await set({ chart: "bars" }); await chapter("Dots to bars", "The presenter chooses the chart in the editor. Same answers, same numbers."); await sleep(3400);
await set({ chart: "dots" }); await chapter("Bars to dots", "And back."); await sleep(3400);
for (const [size, per] of [[400, 2], [1000, 5], [5000, 25]] as const) {
  const answered = Math.round(size * 0.85), l = size.toLocaleString("en-US");
  await set({ n: size, answered: 0, shown: false }); await chapter(`${l} people, hidden`, `One dot is now ${per} people, and the slide says so.${size === 5000 ? " A drawing test, not a capacity claim." : ""}`); await sleep(700); await count(0, answered, 2400, (v) => set({ answered: v })); await sleep(1600);
  await set({ shown: true }); await chapter(`${l} people, revealed`, "A partly filled dot is the remainder."); await sleep(3600);
}
await set({ type: "quiz_choice", n: 148, answered: 0, shown: false, waiting: false, theme: "night", ends: Date.now() + 30_000 }); await chapter("Quiz, question open", "Night stage. Counts only while people answer."); await sleep(1500); await count(0, 131, 6000, (v) => set({ answered: v })); await sleep(1200);
await set({ shown: true }); await chapter("Quiz, answer revealed", "The correct answer is marked by a word, a tick and contrast."); await sleep(4800);
await set({ type: "leaderboard" }); await chapter("Leaderboard", "Three names to applaud, then the rest."); await sleep(4500);
await p.cmd("Page.stopScreencast"); await sleep(300); const end = frames[0].t + (performance.now() - t0) / 1000;
await chrome.close();

writeFileSync(join(dir, "list.txt"), frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - f.t).toFixed(5)}`).join("\n") + `\nfile '${frames.at(-1)!.file}'\n`);
const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", "fps=60,scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p", "-t", (end - frames[0].t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-movflags", "+faststart", "-map_metadata", "-1", resolve(out)], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });
console.log(`${frames.length} frames, ${(end - frames[0].t).toFixed(1)} s`); for (const [t, c] of chapters) console.log(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}  ${c}`);
process.exit(r.status ?? 1);
