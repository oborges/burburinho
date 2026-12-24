// The authoring video of the step 5 review: from an empty workspace row to a running presentation, in the built app.
// The app runs in a frame; the pointer and the line below it belong to the video. Clicks and keys are real input events.
// Usage: node design/tools/record-authoring.ts <out.mp4>     needs ffmpeg and a fresh `npx vite build`
import { asPhone } from "./synthetic-phone.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { startFixtureServer } from "./fixture-server.ts";

const out = process.argv[2]; if (!out) { console.error("usage: node design/tools/record-authoring.ts <out.mp4>"); process.exit(2); }
const W = 1440, H = 900, BAR = 84, MOD = process.platform === "darwin" ? 4 : 2, ALT = 1, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), "bb-video-")), srv = await startFixtureServer(".", 4457, { workspace: 8, now: Date.now() }), chrome = await Chrome.launch(), p = await chrome.page();
await p.viewport(W, H + BAR); await p.reducedMotion(false); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: "en-US" });
await p.goto(`${srv.url}/api/config`, 100);
await p.eval(`(() => { document.documentElement.innerHTML = \`<head><style>@font-face{font-family:B;src:local("DM Sans")}body{margin:0;background:#fff;overflow:hidden}iframe{border:0;width:${W}px;height:${H}px;display:block}
  #cap{height:${BAR}px;box-sizing:border-box;border-top:1px solid #d9d4c7;display:flex;align-items:center;gap:22px;padding:0 32px;font:500 21px/1.25 "DM Sans",system-ui,sans-serif;color:#50525f}#cap b{color:#141a33;font-weight:700;white-space:nowrap}#cap kbd{margin-left:auto;font:600 19px "DM Sans",system-ui,sans-serif;color:#141a33;border:1.5px solid #141a33;border-radius:5px;padding:5px 12px;white-space:nowrap}#cap kbd:empty{display:none}
  #ptr{position:fixed;left:0;top:0;width:22px;height:22px;pointer-events:none;transform:translate(700px,500px);transition:transform .45s cubic-bezier(.3,0,.2,1)}#ptr.down{scale:.82}</style></head><body><iframe src="/app"></iframe><div id="cap"></div><svg id="ptr" viewBox="0 0 22 22"><path d="M3 1.5v16l4.2-4 2.7 6.2 2.9-1.3L10.200 12.400h5.900z" fill="#141a33" stroke="#fff" stroke-width="1.5"/></svg></body>\`; })()`);
const D = "document.querySelector('iframe').contentDocument", app = <T = any>(code: string) => p.eval<T>(`(() => { const d = ${D}; ${code} })()`);
const until = async (code: string, ms = 12000) => { for (let i = 0; i < ms / 80; i++) { if (await app(`return !!(${code})`).catch(() => false)) return; await sleep(80); } throw new Error(`never: ${code}`); };
const hint = async (k: string) => p.eval(`document.querySelector("#cap kbd").textContent = ${JSON.stringify(k)}`);
const say = (title: string, text: string) => p.eval(`document.getElementById("cap").innerHTML = ${JSON.stringify(`<b>${title}</b><span>${text}</span><kbd></kbd>`)}`);
const NAME = (label: string, within = "") => `[...d.querySelectorAll(${JSON.stringify(`${within} button, ${within} [role=menuitem], ${within} [role=radio]`)})].find((b) => b.textContent.trim() === ${JSON.stringify(label)} || b.getAttribute("aria-label") === ${JSON.stringify(label)})`;
const click = async (target: string, after = 500) => { await until(target); const [x, y] = await app<[number, number]>(`const e = ${target}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return [r.x + Math.min(r.width / 2, 120), r.y + r.height / 2];`);
  await p.eval(`document.getElementById("ptr").style.transform = "translate(${x - 3}px, ${y - 2}px)"`); await sleep(560); await p.cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await p.eval(`document.getElementById("ptr").classList.add("down")`);
  for (const t of ["mousePressed", "mouseReleased"]) await p.cmd("Input.dispatchMouseEvent", { type: t, x, y, button: "left", clickCount: 1 }); await sleep(110); await p.eval(`document.getElementById("ptr").classList.remove("down")`); await sleep(after); };
const key = async (k: string, label = "", modifiers = 0, after = 500) => { const codes: Record<string, number> = { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40 }, base = { key: k, modifiers, windowsVirtualKeyCode: codes[k] ?? k.toUpperCase().charCodeAt(0), code: /^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : k };
  if (label) { await hint(label); await sleep(350); } await p.cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(k.length === 1 && !modifiers ? { text: k } : k === "Enter" && !modifiers ? { text: "\r" } : {}) }); await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base }); await sleep(after); if (label) { await sleep(250); await hint(""); } };
const type = async (text: string, ms = 34, by = 1) => { for (let i = 0; i < text.length; i += by) { await p.cmd("Input.insertText", { text: text.slice(i, i + by) }); await sleep(ms); } };
const clear = () => app(`d.activeElement.select?.()`);

const frames: { file: string; t: number }[] = []; let n = 0;
chrome.on((m) => { if (m.method !== "Page.screencastFrame" || m.sessionId !== p.s) return; const file = join(dir, `${String(n++).padStart(6, "0")}.jpg`); writeFileSync(file, Buffer.from(m.params.data, "base64")); frames.push({ file, t: m.params.metadata.timestamp }); void p.cmd("Page.screencastFrameAck", { sessionId: m.params.sessionId }); });
await say("Workspace", "Everything starts here."); await until(NAME("New presentation")); await sleep(1200);
await p.cmd("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H + BAR, everyNthFrame: 1 });
const chapters: [number, string][] = [], t0 = performance.now(), chapter = async (title: string, text: string) => { chapters.push([(performance.now() - t0) / 1000, title]); await say(title, text); await sleep(700); };

await sleep(1800); await chapter("New presentation", "One click, straight into the editor."); await click(NAME("New presentation"), 300); await until("d.querySelector('.ed-title')"); await sleep(900);
await chapter("Name it", "It saves by itself. The status is beside the title."); await click("d.querySelector('.ed-title')", 150); await clear(); await type("Team offsite 2027"); await key("Enter", "", 0, 900);
await chapter("Write on the slide", "The canvas is the real stage. Enter goes to the next answer, and adds one after the last."); await click("d.querySelector('.ed-field')", 200); await clear(); await type("Where should we meet this year?"); await key("Enter", "Enter", 0, 200);
for (const a of ["Lisbon", "Nairobi", "Toronto", "São Paulo"]) { await clear(); await type(a, 45); await sleep(250); if (a !== "São Paulo") await key("Enter", "", 0, 250); } await key("ArrowUp", "⌥ ↑", ALT, 700); await key("Escape", "", 0, 500);
await chapter("One setting, two places", "The sentence and the panel are the same setting. Change one and the other follows."); await click(NAME("Several", ".ed-inspector"), 900); await click(NAME("%", ".ed-inspector"), 1100);
await chapter("Percent of what?", "A donut counts choices, not people. The editor says so, with this slide’s numbers."); await click(NAME("Donut", ".ed-inspector"), 4200); await click(NAME("Dots", ".ed-inspector"), 1800);
await chapter("Speaker notes", "Not shown on the projector."); await click("d.querySelector('.ed-notes textarea')", 200); await type("Ask the people who chose Nairobi what they have in mind.", 22); await key("Escape", "", 0, 100); await app("d.activeElement.blur()"); await sleep(500);
await chapter("Another slide", "N opens the 14 slide types."); await key("n", "N", 0, 1100); await click(NAME("Scales"), 800);
await type("How do you feel about these ideas?", 26); await key("Enter", "", 0, 250);
const LONG = ["Everybody arrives on Monday evening and leaves on Thursday morning", "Half of every day is free, with nothing planned by the company", "Each team presents what it learned this year, not what it shipped", "New colleagues meet the founders in small groups on the first day", "We cook dinner together at least once instead of booking a restaurant", "Families can join for the last day if people pay for their own travel", "Nobody opens a laptop during sessions, and we share notes afterwards", "One afternoon is for repairing the things that slow us down at work", "Customers come for a morning and tell us what they would change", "We decide the next offsite before we leave, with a vote in the room"];
await say("A slide that asks too much", "Ten long statements. The text has to shrink to fit."); for (const [i, l] of LONG.entries()) { await until("d.activeElement.matches('.ed-field')"); await clear(); await type(l, 14, i < 2 ? 2 : 7); if (i < LONG.length - 1) await key("Enter", "", 0, 160); } await key("Escape", "", 0, 100); await app("d.activeElement.blur()");
await until("d.querySelector('.ed-fixes')", 20000); await chapter("Too small to read from the back", "The editor measured the real slide. Each suggestion was measured too, before it was offered."); await sleep(4200);
await chapter("Choose a correction", "Nothing changes until you click. Undo brings it back."); await click("[...d.querySelectorAll('.ed-fixes button')].find((b) => /^Move/.test(b.textContent))", 600); await until("!d.querySelector('.ed-probe')", 20000); await sleep(2600);
await chapter("What people see", "The phone shows the page people get, and follows what you type."); await app("d.activeElement.blur()"); await click("d.querySelectorAll('.ed-rail .bb-thumb')[0]", 400); await key("p", "P", 0, 2600); await click("d.querySelector('.ed-field')", 200); await app("const e = d.activeElement; e.setSelectionRange(e.value.length, e.value.length)"); await type(" Pick two.", 70); await sleep(1500); await key("Escape", "", 0, 100); await app("d.activeElement.blur()"); await key("p", "P", 0, 700);
await chapter("Start presenting", "From this slide, after the last edit is saved."); await key("Enter", process.platform === "darwin" ? "⌘ ↵" : "Ctrl ↵", MOD, 300); await until("d.querySelector('.present')"); await sleep(1600);
// Synthetic people join and answer, over the same connection phones use.
const path = await app<string>("return d.defaultView.location.pathname"), pres = await (await fetch(`${srv.url}/api/presentations/${path.split("/")[3]}`)).json() as any, opts = pres.slides[0].config.options.map((o: any) => o.id), wss: WebSocket[] = [];
await chapter("People answer", "Synthetic people join and vote. The presentation has started.");
for (let i = 0; i < 48; i++) { const w = asPhone(new WebSocket(srv.url.replace("http", "ws") + "/ws")); wss.push(w); w.addEventListener("open", () => { w.send(JSON.stringify({ t: "hello-audience", slug: pres.slug, deviceId: `video-${i}` })); setTimeout(() => w.send(JSON.stringify({ t: "respond", id: `v${i}`, slideId: pres.slides[0].id, payload: { choices: [opts[[0, 2, 1, 0, 3, 0, 1][i % 7]], opts[[1, 1, 3, 3, 2, 2, 2][i % 7]]] } })), 900 + (i % 5) * 120); }); await sleep(80); } await sleep(4200);
await p.cmd("Page.stopScreencast"); await sleep(300); const end = frames[0].t + (performance.now() - t0) / 1000; wss.forEach((w) => w.close()); await chrome.close(); await srv.stop();

writeFileSync(join(dir, "list.txt"), frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? end) - f.t).toFixed(5)}`).join("\n") + `\nfile '${frames.at(-1)!.file}'\n`);
const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt"), "-vf", `fps=30,scale=${W}:${H + BAR}:in_range=pc:out_range=tv,format=yuv420p`, "-t", (end - frames[0].t).toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", "-map_metadata", "-1", resolve(out)], { stdio: "inherit" });
rmSync(dir, { recursive: true, force: true });
console.log(`${frames.length} frames, ${(end - frames[0].t).toFixed(1)} s`); for (const [t, c] of chapters) console.log(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}  ${c}`);
process.exit(r.status ?? 1);
