// Short videos of things going wrong and coming back: votes on a phone, the editor, and the presenter with the projector.
// The pages are the built app. The connection is a relay that really stalls and drops (weak-link.ts), the server is
// really stopped and started, and "stored by the server" is read from the database.
// Usage: npx vite build && node design/tools/record-reliability.ts <dir> [name]     needs ffmpeg
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { control, startFixtureServer } from "./fixture-server.ts";
import { until } from "./phone-driver.ts";
import { at } from "./phone-states.ts";
import { weakLink } from "./weak-link.ts";

process.env.BURBURINHO_SECRET = "synthetic-test-secret"; // projector links survive the restart in the third film
const out = resolve(process.argv[2]), W = 1600, H = 1000, ID = "fx-daylight", j = JSON.stringify, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
/** A screen in the picture: its own size, drawn at `s`. */
type Frame = { id: string; label: string; path: string; x: number; y: number; w: number; h: number; s: number };
type Film = { srv: Awaited<ReturnType<typeof startFixtureServer>>; link: (how: "cut" | "stall" | "open") => Promise<void>; net: (words: string) => Promise<void>; say: (title: string, text: string, ms?: number) => Promise<void>; tap: (id: string, sel: string, ms?: number) => Promise<void>; type: (text: string) => Promise<void>; key: (id: string, key: string) => Promise<void>; see: (id: string, js: string) => Promise<void> };

async function film(name: string, frames: (token: string) => Frame[], fact: [string, (db: DatabaseSync) => string], cap: { x: number; y: number; w: number }, start: object[], script: (f: Film) => Promise<void>) {
  if (process.argv[3] && process.argv[3] !== name) return;
  const srv = await startFixtureServer(".", 4455, { now: "real" }), relay = await weakLink(4495, 4455), chrome = await Chrome.launch(), p = await chrome.page(), dir = mkdtempSync(join(tmpdir(), "bb-film-")), db = new DatabaseSync(join(srv.dir, "fixtures.db"), { readOnly: true });
  await control(srv.url, "daylight", { t: "opening", on: false }, ...start); const token = (await fetch(`${srv.url}/api/presentations/${ID}/projector`, { method: "POST" }).then((r) => r.json())).token, list = frames(token);
  await p.viewport(W, H); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: "en-US" }); await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("burburinho-device", "fx-device-140")` });
  await p.goto(`${relay.url}/api/config`, 100);
  await p.eval(`document.documentElement.innerHTML = ${j(`<head><style>body{margin:0;background:#E4E0D5;overflow:hidden;font:500 21px/1.42 "DM Sans",system-ui;color:#50525f}iframe{position:absolute;border:0;border-radius:14px;background:#fff;box-shadow:0 0 0 1px #cfc9ba;transform-origin:0 0}
    .l{position:absolute;font-weight:700;font-size:16px;color:#141a33}#cap{position:absolute;left:${cap.x}px;top:${cap.y}px;width:${cap.w}px}#cap b{display:block;font-size:32px;line-height:1.15;color:#141a33;margin-bottom:8px}dl{position:absolute;left:${cap.x}px;bottom:34px;width:${cap.w}px;margin:0;display:grid;grid-template-columns:auto 1fr;gap:10px 22px;border-top:1px solid #b9b3a3;padding-top:14px;font-size:19px}dt{font-weight:600}dd{margin:0;color:#141a33;font-weight:750}
    #ptr{position:absolute;left:0;top:0;width:34px;height:34px;border-radius:50%;background:#2247dd55;box-shadow:0 0 0 2px #2247dd;opacity:0;transition:transform .4s,opacity .2s}</style></head><body>${list.map((f) => `<span class="l" style="left:${f.x}px;top:${f.y - 30}px">${f.label}</span><iframe id="${f.id}" src="${f.path}" style="left:${f.x}px;top:${f.y}px;width:${f.w}px;height:${f.h}px;transform:scale(${f.s})"></iframe>`).join("")}<div id="cap"></div><dl><dt>Connection</dt><dd id="net">Good</dd><dt>${fact[0]}</dt><dd id="n"></dd></dl><i id="ptr"></i></body>`)}`);
  const doc = (id: string) => `document.getElementById("${id}").contentDocument`, q = (id: string, sel: string) => `${doc(id)}.querySelector(${j(sel)})`, shots: { file: string; t: number }[] = []; let k = 0;
  for (const f of list) await until(p, `!!${doc(f.id)} && !!${q(f.id, ".bb-votes, .ed-field, .sv")}`, 15000); await sleep(900);
  const tick = setInterval(() => { let v = ""; try { v = fact[1](db); } catch { return; } void p.eval(`document.getElementById("n").textContent = ${j(v)}`).catch(() => {}); }, 100);
  chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(k++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); shots.push({ file, t: m.params.metadata.timestamp }); void p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {}); });
  await p.cmd("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 }); const t0 = performance.now(), net = (words: string) => p.eval(`document.getElementById("net").textContent = ${j(words)}`).then(() => {});
  const point = (id: string, sel: string) => { const f = list.find((x) => x.id === id)!; return p.eval(`(() => { const r = ${q(id, sel)}.getBoundingClientRect(), i = document.getElementById("ptr"); i.style.opacity = 1; i.style.transform = "translate(" + (${f.x} + (r.x + r.width / 2) * ${f.s} - 17) + "px," + (${f.y} + (r.y + r.height / 2) * ${f.s} - 17) + "px)"; })()`); };
  const f: Film = {
    srv, net, link: async (how) => { relay[how](); await net({ cut: "Lost", stall: "Very slow", open: "Good" }[how]); }, say: async (title, text, ms = 2200) => { await p.eval(`document.getElementById("cap").innerHTML = ${j(`<b>${title}</b>${text}`)}`); await sleep(ms); },
    see: (id, js) => until(p, `((d) => ${js})(${doc(id)})`, 40000), key: async (id, key) => { await p.eval(`${doc(id)}.body.dispatchEvent(new (document.getElementById("${id}").contentWindow.KeyboardEvent)("keydown", { key: ${j(key)}, bubbles: true, cancelable: true }))`); await sleep(500); },
    tap: async (id, sel, ms = 700) => { await until(p, `(() => { const e = ${q(id, sel)}; return !!e && !e.disabled; })()`); await point(id, sel); await sleep(520); await p.eval(`${q(id, sel)}.click()`); await p.eval(`setTimeout(() => { document.getElementById("ptr").style.opacity = 0; }, 250)`); await sleep(ms); },
    type: async (text) => { await p.eval(`(() => { const w = document.getElementById("ed").contentWindow, e = w.document.querySelector(".ed-field"); w.focus(); e.focus(); e.setSelectionRange?.(e.value.length, e.value.length); })()`); for (const c of text) { await p.cmd("Input.insertText", { text: c }); await sleep(70); } },
  };
  let fail: unknown = null; try { await script(f); } catch (e) { fail = e; }
  await p.cmd("Page.stopScreencast"); clearInterval(tick); await sleep(200); const end = shots[0].t + (performance.now() - t0) / 1000; db.close(); await chrome.close(); relay.open(); await relay.close(); await srv.stop(); if (fail) throw fail;
  writeFileSync(join(dir, "list.txt"), shots.map((x, i) => `file '${x.file}'\nduration ${Math.max(0.001, (shots[i + 1]?.t ?? end) - x.t).toFixed(5)}`).join("\n") + `\nfile '${shots.at(-1)!.file}'\n`);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${W}:${H}:in_range=pc:out_range=tv,format=yuv420p`, "-t", (end - shots[0].t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-movflags", "+faststart", join(out, `${name}.mp4`)], { stdio: "inherit" });
  rmSync(dir, { recursive: true, force: true }); if (r.status) throw new Error("ffmpeg failed"); console.log(`${name}: ${(end - shots[0].t).toFixed(1)} s`);
}

const VOTE = ".bb-votes li:nth-child(1) button", given = (yes: boolean) => `!!d.querySelector('${VOTE}[aria-pressed=${yes}]:not([aria-busy])')`;
const upvotes = (db: DatabaseSync) => { const r = db.prepare("SELECT payload FROM responses WHERE slide_id = 'qa' AND session_id IN (SELECT id FROM sessions WHERE presentation_id = ?)").all(ID).map((x: any) => JSON.parse(x.payload).upvotes.length as number); return String(Math.max(...r)); };
await film("votes", () => [{ id: "ph", label: "Phone", path: "/fxdaylight?lang=en", x: 60, y: 80, w: 390, h: 844, s: 1 }], ["Votes on the first question, in the database", upvotes], { x: 540, y: 90, w: 960 }, [at("qa")], async ({ link, say, tap, see }) => {
  await say("A vote on a slow connection", "The dots say it is on its way. It is not shown as given, and the number does not move.", 1200); await link("stall"); await tap("ph", VOTE, 2600); await link("open"); await see("ph", given(true)); await say("The server confirmed it", "Now it is marked, and counted once.", 2800);
  await say("The connection drops during the next tap", "This person takes the vote back. The request leaves the phone and gets lost.", 1200); await link("stall"); await tap("ph", VOTE, 900); await link("cut"); await see("ph", `!!d.querySelector(".bb-conn")`); await say("Nothing is claimed", "The phone says the vote is not confirmed and keeps it.", 3200);
  await link("open"); await see("ph", given(false)); await say("Sent again by itself", "The message says how the vote should stand, not “toggle”. Arriving twice changes nothing.", 3400);
  await say("Too late", "A vote waits while the presenter moves on.", 800); await link("stall"); await tap("ph", VOTE, 500); await link("cut"); await control("http://127.0.0.1:4455", "daylight", at("choice")); await link("open"); await see("ph", `!!d.querySelector(".bb-banner")`); await say("Not counted, and said so", "The phone shows the slide that is on now.", 3600);
});
const words = (db: DatabaseSync) => JSON.parse((db.prepare("SELECT data FROM presentations WHERE id = ?").get(ID) as any).data).slides[1].config.question as string, saving = (t: string) => `d.querySelector(".bb-save")?.innerText.includes(${j(t)})`;
await film("editor", () => [{ id: "ed", label: "Editor", path: `/app/p/${ID}/edit?slide=1&lang=en`, x: 60, y: 50, w: 1440, h: 760, s: 0.94 }], ["Question stored by the server", words], { x: 60, y: 780, w: 1480 }, [at("choice")], async ({ link, say, type, see, srv, net }) => {
  await say("Typing saves by itself", "At the bottom of the editor: Saved.", 1200); await type(" In 2027?"); await see("ed", saving("Saved")); await sleep(1500);
  await link("cut"); await say("The connection is gone", "The edit stays on the screen. The editor says it is not saved and tries again after 1, 2, 4 and 8 seconds.", 300); await type(" Or later?"); await see("ed", saving("Not saved")); await sleep(5000);
  await link("open"); await see("ed", saving("Saved")); await say("Stored without another edit", "Leaving the page before this would have asked first.", 3000);
  await net("The server is stopped"); await say("The server restarts while somebody types", "The same rule: kept, tried again, stored once.", 300); const back = srv.restart(); await type(" Tell us."); await back; await net("Good"); await see("ed", saving("Saved")); await sleep(3000);
});
await film("stage", (token) => [{ id: "pc", label: "Presenter", path: `/app/p/${ID}/present?lang=en`, x: 60, y: 60, w: 1280, h: 800, s: 0.56 }, { id: "room", label: "Projector", path: `/app/projector?lang=en#${token}`, x: 820, y: 60, w: 1280, h: 720, s: 0.56 }], ["Answers to the first question, in the database", (db) => String((db.prepare("SELECT count(*) n FROM responses WHERE slide_id = 'choice' AND session_id IN (SELECT id FROM sessions WHERE presentation_id = ?)").get(ID) as any).n)], { x: 60, y: 560, w: 1480 }, [at("choice")], async ({ link, say, key, see, srv, net }) => {
  await say("Both follow the server", "The presenter and the projector are on the same slide.", 1800); await link("cut"); await see("pc", `d.body.innerText.includes("Connection lost")`); await say("The connection drops", "The projector keeps the slide the room was reading. The presenter is told, and the controls wait.", 3400);
  await say("Keys pressed in doubt", "The presenter presses the right arrow three times.", 400); for (let i = 0; i < 3; i++) await key("pc", "ArrowRight"); await sleep(1200); await link("open"); await see("pc", `!d.body.innerText.includes("Connection lost")`); await see("room", `!d.querySelector(".stage-reconnecting")`); await say("Still on the same slide", "Nothing was stored up to skip three slides later.", 3000);
  await key("pc", "ArrowRight"); await say("One press, one slide", "", 2000);
  await net("Looks open, carries nothing"); await link("stall"); await net("Looks open, carries nothing"); await say("A command without a reply", "The connection looks fine and is not. After five seconds the presenter’s page notices and connects again.", 200); await key("pc", "ArrowRight"); await see("pc", `d.body.innerText.includes("Connection lost")`); await sleep(900); await link("cut"); await link("open"); await see("pc", `!d.body.innerText.includes("Connection lost")`); await sleep(1500);
  await net("The server is stopped"); const back = srv.restart(); await say("The server restarts", "Slides, answers and the place in the session are in the database.", 300); await back; await net("Good"); await see("room", `!!d.querySelector(".sv") && !d.querySelector(".stage-reconnecting")`); await see("pc", `!d.body.innerText.includes("Connection lost")`); await sleep(3000);
});
process.exit(0);
