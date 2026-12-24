// Short videos of one phone: sending an answer, and losing the connection. The connection is a local relay that really
// stalls and drops (weak-link.ts); "stored by the server" is read from the database, so the video shows both sides.
// Usage: npx vite build && node design/tools/record-phone.ts <dir>     needs ffmpeg
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { phoneRoom, until } from "./phone-driver.ts";
import { at } from "./phone-states.ts";

const out = resolve(process.argv[2]), ROOT = resolve(import.meta.dirname, "../.."), W = 1100, H = 940, X = 28, Y = 60, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
type Film = { say: (title: string, text: string, ms?: number) => Promise<void>; tap: (sel: string, ms?: number) => Promise<void>; type: (sel: string, text: string) => Promise<void>; see: (sel: string) => Promise<void>; room: Awaited<ReturnType<typeof phoneRoom>> };

async function film(name: string, reduced: boolean, script: (f: Film) => Promise<void>) {
  const room = await phoneRoom(ROOT, "daylight", 4455, "real"), chrome = await Chrome.launch(), p = await chrome.page(), dir = mkdtempSync(join(tmpdir(), "bb-film-")), db = new DatabaseSync(join(room.srv.dir, "fixtures.db"), { readOnly: true });
  const count = () => (db.prepare("SELECT count(*) n FROM responses r JOIN participants q ON q.id = r.participant_id WHERE q.device_id = 'fx-film-phone'").get() as any).n as number;
  await room.say({ t: "opening", on: false }, at("choice"));
  await p.viewport(W, H); await p.reducedMotion(reduced); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("burburinho-device", "fx-film-phone")` });
  await p.goto(`${room.link.url}/api/config`, 100);
  await p.eval(`document.documentElement.innerHTML = \`<head><style>body{margin:0;background:#E4E0D5;overflow:hidden;font:500 21px/1.42 "DM Sans",system-ui;color:#50525f}iframe{position:absolute;left:${X}px;top:${Y}px;width:390px;height:844px;border:0;border-radius:26px;background:#fff;box-shadow:0 0 0 1px #cfc9ba}
    .l{position:absolute;left:${X}px;top:22px;font-weight:700;font-size:16px;color:#141a33}#cap{position:absolute;left:470px;top:60px;width:590px}#cap b{display:block;font-size:34px;line-height:1.15;color:#141a33;margin-bottom:10px}dl{position:absolute;left:470px;top:560px;width:590px;margin:0;display:grid;grid-template-columns:auto 1fr;gap:14px 22px;border-top:1px solid #b9b3a3;padding-top:20px}dt{font-weight:600}dd{margin:0;color:#141a33;font-weight:750}
    #ptr{position:absolute;left:0;top:0;width:34px;height:34px;border-radius:50%;background:#2247dd55;box-shadow:0 0 0 2px #2247dd;opacity:0;transition:transform .4s,opacity .2s}</style></head><body><span class="l">Phone${reduced ? ", reduced motion" : ""}</span><iframe src="/fxdaylight?lang=en"></iframe><div id="cap"></div><dl><dt>Connection</dt><dd id="net">Good</dd><dt>Answers from this phone stored by the server</dt><dd id="n">0</dd></dl><i id="ptr"></i></body>\``);
  const d = `document.querySelector("iframe").contentDocument`, q = (sel: string) => `${d}.querySelector(${JSON.stringify(sel)})`, frames: { file: string; t: number }[] = []; let k = 0;
  await until(p, `!!${d} && !!${q(".bb-answers")}`); await sleep(600);
  for (const how of ["cut", "stall", "open"] as const) { const f = room.link[how]; (room.link as any)[how] = () => { f(); void p.eval(`document.getElementById("net").textContent = ${JSON.stringify({ cut: "Lost", stall: "Very slow", open: "Good" }[how])}`).catch(() => {}); }; }
  const tick = setInterval(() => void p.eval(`document.getElementById("n").textContent = "${count()}"`).catch(() => {}), 80);
  chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(k++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); frames.push({ file, t: m.params.metadata.timestamp }); void p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {}); });
  await p.cmd("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 }); const t0 = performance.now();
  const f: Film = {
    room, say: async (title, text, ms = 1500) => { await p.eval(`document.getElementById("cap").innerHTML = ${JSON.stringify(`<b>${title}</b>${text}`)}`); await sleep(ms); }, see: (sel) => until(p, `!!${q(sel)}`, 15000),
    tap: async (sel, ms = 700) => { await until(p, `(() => { const e = ${q(sel)}; return !!e && !e.disabled; })()`); await p.eval(`(() => { const r = ${q(sel)}.getBoundingClientRect(), i = document.getElementById("ptr"); i.style.opacity = 1; i.style.transform = "translate(" + (${X} + r.x + Math.min(r.width / 2, 170) - 17) + "px," + (${Y} + r.y + r.height / 2 - 17) + "px)"; })()`); await sleep(520); await p.eval(`${q(sel)}.click()`); await p.eval(`setTimeout(() => { document.getElementById("ptr").style.opacity = 0; }, 250)`); await sleep(ms); },
    type: async (sel, text) => { await until(p, `!!${q(sel)}`); for (let i = 1; i <= text.length; i++) { await p.eval(`(() => { const e = ${q(sel)}, w = document.querySelector("iframe").contentWindow; Object.getOwnPropertyDescriptor(e.constructor.prototype, "value").set.call(e, ${JSON.stringify(text.slice(0, i))}); e.dispatchEvent(new w.Event("input", { bubbles: true })); })()`); await sleep(70); } },
  };
  let fail: unknown = null; try { await script(f); } catch (e) { fail = e; }
  await p.cmd("Page.stopScreencast"); clearInterval(tick); await sleep(200); const end = frames[0].t + (performance.now() - t0) / 1000; db.close(); await chrome.close(); room.link.open(); await room.stop(); if (fail) throw fail;
  writeFileSync(join(dir, "list.txt"), frames.map((x, i) => `file '${x.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - x.t).toFixed(5)}`).join("\n") + `\nfile '${frames.at(-1)!.file}'\n`);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${W}:${H}:in_range=pc:out_range=tv,format=yuv420p`, "-t", (end - frames[0].t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", join(out, `${name}.mp4`)], { stdio: "inherit" });
  rmSync(dir, { recursive: true, force: true }); if (r.status) throw new Error("ffmpeg failed"); console.log(`${name}: ${(end - frames[0].t).toFixed(1)} s`);
}

const SEND = ".bb-submit .bb-btn", row = (n: number) => `.bb-answers button:nth-child(${n})`;
const submission = async ({ say, tap, type, see, room }: Film) => {
  await say("Choose", "One tap marks an answer. Nothing is sent yet."); await tap(row(2)); await say("Change your mind", "Until it is sent, another tap changes the answer."); await tap(row(1), 1000);
  await say("Send on a slow connection", "The button says Sending. Nothing says it worked, because nobody knows yet.", 600); room.link.stall(); await tap(SEND, 2600); room.link.open(); await see(".bb-confirm"); await say("Confirmed", "Only the server’s reply brings this screen. The ringed dot is this person.", 3200);
  await say("A word, and no reply", "After six seconds without a reply the phone says so and offers another try.", 300); await room.say(at("cloud")); await type(".bb-phone-send input", "skills"); room.link.stall(); await tap(".bb-phone-send button", 9000); room.link.open(); await see(".bb-chip:not(.is-waiting)");
  await say("The same answer, once", "Every try carries the same number, so the server keeps one.", 2800);
};
await film("submission", false, submission);
await film("submission-reduced-motion", true, submission);
await film("reconnection", false, async ({ say, tap, see, room }) => {
  await say("The connection drops", "The choice stays. The phone says what is happening."); await tap(row(1)); room.link.cut(); await see(".bb-conn"); await sleep(1800);
  await say("Answering without a connection", "The answer waits on the phone, and the phone does not call it sent.", 400); await tap(SEND, 2800); room.link.open(); await see(".bb-confirm"); await say("Back, and confirmed", "The phone reconnects by itself and sends the waiting answer once.", 3200);
  await say("The presenter moved on first", "This answer waits while the room goes to the next slide.", 300); await room.say(at("multi")); await tap(row(2), 400); room.link.cut(); await tap(SEND, 1600); await room.say(at("ten")); room.link.open(); await see(".bb-banner"); await say("Not counted, and said so", "An answer never moves to another slide, another version of the question or another session.", 4200);
  await say("The question changes", "The presenter clears this slide, then corrects the wording while somebody is choosing.", 300); await room.say(at("choice")); await room.say({ t: "clear-slide" }); await see(row(2)); await tap(row(2), 700); await room.save("question"); await see(".bb-banner"); await say("Read it again", "The choice is cleared. A tap in the first moment is ignored, so nobody answers the new question by accident.", 4200);
  await say("A new session", "Earlier answers stay in the session they belong to.", 300); await room.say({ t: "new-session" }); await see(".bb-phone-crowd"); await sleep(3800);
});
