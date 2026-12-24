// The pictures of the step 7 review. Chrome with an emulated phone; webkit.ts adds the same states in the Mac's WebKit.
// Usage: npx vite build && node design/tools/capture-phone.ts <dir> [--before <built checkout of the old page>]
//   <dir>/after/<set>/<state>.png   <dir>/keyboard   <dir>/focus   <dir>/before   <dir>/sheets
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Chrome, type Page } from "./chrome.ts";
import { STATES, phoneRoom, until } from "./phone-driver.ts";
import { at, type State } from "./phone-states.ts";
import { SETS, phone, pictures } from "./phone-pictures.ts";

const dir = resolve(process.argv[2]), b = process.argv.indexOf("--before"), old = b > 0 ? resolve(process.argv[b + 1]) : null, only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : ["after", "keyboard", "focus", "before", "sheets"];
const ROOT = resolve(import.meta.dirname, "../.."), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), one = (id: string) => STATES.find((s) => s.id === id)!;
const problems: string[] = [];
for (const d of only) mkdirSync(join(dir, d), { recursive: true });

if (only.includes("after")) { const { done, found } = await pictures(join(dir, "after"), SETS); console.log(`${done} pictures, ${found.length} findings`); problems.push(...found); }

const chrome = await Chrome.launch();
async function shot(st: State, o: { deck: string; lang: "en" | "pt"; w?: number; h?: number; root?: string }, file: string, more: (p: Page) => Promise<void> = async () => {}) {
  const room = await phoneRoom(o.root ?? ROOT, o.deck, 4455, st.group === "quiz" ? "real" : undefined), p = await phone(chrome, st, { w: o.w ?? 390, h: o.h ?? 844, lang: o.lang });
  try { await (o.root ? reachOld(room, p, st) : room.reach(p, st, (u) => p.goto(u, 250), o.lang)); await more(p); await sleep(250); await p.screenshot(file, false); } catch (e) { problems.push(`${file}: ${String(e).slice(0, 160)}`); }
  await p.close(); await room.stop();
}

// A phone keyboard is about 336 CSS px high on a 390x844 screen. Android shrinks the page by that much (interactive-widget
// in index.html). iOS covers the page instead and scrolls the field into view; that needs a real iPhone.
const KEYBOARD = 336;
if (only.includes("keyboard")) for (const [lang, deck] of [["en", "daylight"], ["pt", "midnight"]] as const) for (const [id, field] of [["join", ".bb-code-input"], ["cloud", ".bb-input"], ["open", ".bb-textarea"], ["qa", ".bb-textarea"], ["guess-set", ".bb-input"], ["quiz-name", ".bb-input"]])
  await shot(one(id), { deck, lang }, join(dir, "keyboard", `${id}-${lang}.png`), async (p) => { await p.viewport(390, 844 - KEYBOARD, true); await p.eval(`(() => { const f = document.querySelector("${field}"); f.focus(); f.scrollIntoView({ block: "nearest" }); })()`); });

if (only.includes("focus")) for (const [id, tabs, deck] of [["join", 1, "daylight"], ["single", 1, "daylight"], ["single-picked", 2, "daylight"], ["single-picked", 2, "midnight"], ["multi", 1, "midnight"], ["scales", 2, "daylight"], ["ranking", 2, "daylight"], ["points", 3, "daylight"], ["qa-sent", 2, "midnight"], ["pin", 1, "daylight"]] as const)
  await shot(one(id), { deck, lang: "en" }, join(dir, "focus", `${id}-${deck}.png`), async (p) => { await p.eval("document.activeElement?.blur()"); for (let i = 0; i < tabs; i++) { await p.cmd("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 }); await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 }); await sleep(40); } });

// The page before step 7, reached by its own buttons.
async function reachOld(room: Awaited<ReturnType<typeof phoneRoom>>, p: Page, st: State) {
  const tap = async (js: string) => { await until(p, `!!(${js})`); await p.eval(`(${js}).click()`); await sleep(120); }, option = (n: number) => `document.querySelectorAll("main .choice, main .quiz-choice")[${n}]`, submit = `[...document.querySelectorAll("main button")].find((x) => /^(Submit|Join|Send)/.test(x.textContent.trim()))`;
  await room.say(st.on ? at(st.on) : { t: "opening", on: true }, ...(st.before?.filter((m: any) => m.t !== "opening") ?? []));
  await p.goto(`${room.link.url}${st.path ?? "/fxdaylight"}`, 500);
  if (st.id === "single-picked") await tap(option(1));
  if (st.id === "single-sent") { await tap(option(0)); await tap(submit); }
  if (st.id === "multi") { await tap(option(0)); await tap(option(2)); }
  if (st.id === "quiz-question" || st.id === "quiz-locked") await until(p, `!!${option(0)}`);
  if (st.id === "quiz-locked") await tap(option(2));
  if (st.id === "offline-waiting") { await tap(option(0)); room.link.cut(); await tap(submit); await sleep(900); }
  if (st.id === "ended") await room.say({ t: "end", on: true });
  await sleep(400);
}
if (only.includes("before") && old) for (const id of ["join", "waiting", "single", "single-picked", "single-sent", "multi", "cloud", "qa", "scales", "ranking", "guess", "points", "grid", "pin", "quiz-name", "quiz-question", "quiz-locked", "board", "offline-waiting", "ended"]) await shot({ ...one(id), fresh: false }, { deck: "daylight", lang: "en", root: old }, join(dir, "before", `${id}.png`));

if (only.includes("sheets")) {
  const sheet = async (name: string, title: string, note: string, folder: string, files: { file: string; label: string }[], w: number) => {
    const html = `<!doctype html><meta charset=utf-8><style>@font-face{font-family:B;src:url("${pathToFileURL(join(ROOT, "design/system/assets/fonts"))}")}body{margin:0;padding:48px;background:#E4E0D5;color:#14161c;font:500 22px/1.35 "DM Sans",system-ui}h1{font-size:44px;margin:0 0 6px}p{margin:0 0 32px;color:#50525f}div{display:grid;grid-template-columns:repeat(8,1fr);gap:32px 22px;align-items:start}figure{margin:0}figcaption{font-size:19px;font-weight:650;margin-bottom:8px}img{width:100%;display:block;outline:1px solid #b9b3a3}</style><h1>${title}</h1><p>${note}</p><div>${files.map((f) => `<figure><figcaption>${f.label}</figcaption><img src="${pathToFileURL(join(folder, f.file))}"></figure>`).join("")}</div>`;
    const tmp = join(dir, "sheets", "~.html"); writeFileSync(tmp, html); const p = await chrome.page(); await p.viewport(2560, 1400); await p.goto(pathToFileURL(tmp).href, 600); await p.screenshot(join(dir, "sheets", `${name}.png`), true); await p.close(); (await import("node:fs")).rmSync(tmp); void w;
  };
  const listed = (folder: string) => STATES.filter((s) => existsSync(join(folder, `${s.id}.png`))).map((s) => ({ file: `${s.id}.png`, label: s.name }));
  for (const s of SETS) { const f = join(dir, "after", s.id); if (existsSync(f)) await sheet(s.id, `${s.theme ?? ({ daylight: "Paper", longen: "Paper", midnight: "Night", longpt: "Night", meadow: "Meadow", ember: "Ember" } as Record<string, string>)[s.deck]}, ${s.w}×${s.h}, ${s.lang === "pt" ? "Portuguese interface" : "English interface"}${s.deck.startsWith("long") ? ", long text" : ""}`.replace("daylight", "Paper"), "Every participant state. Desktop Chrome with an emulated phone screen, not a physical phone.", f, listed(f), s.w); }
  for (const d of existsSync(join(dir, "webkit")) ? readdirSync(join(dir, "webkit")).filter((x) => !x.startsWith(".")) : []) { const s = SETS.find((x) => x.id === d)!; await sheet(`webkit-${d}`, `WebKit: ${d.startsWith("paper") ? "Paper" : "Night"}, ${s.w}×${s.h}`, "The engine of Safari on this Mac in a phone-sized window. Not iOS, not a physical phone.", join(dir, "webkit", d), listed(join(dir, "webkit", d)), s.w); }
}
await chrome.close(); for (const x of problems) console.log(x); process.exit(problems.length ? 1 : 0);
