// Captures of the workspace, login, dialogs and trash on the extended fixtures (design/fixtures/workspace.ts).
// Usage: node design/tools/capture-workspace.ts <outDir> [appRoot=.]     appRoot needs a fresh `npx vite build`
//        ONLY=<regex> limits screens by name; LEGACY=1 captures the workspace as it was before step 3.
// Each PNG is the window, not the whole page, except names ending in "-full".
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { FIXED_NOW, quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";

const [OUT, ROOT = "."] = process.argv.slice(2);
if (!OUT) { console.error("usage: node design/tools/capture-workspace.ts <outDir> [appRoot]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null, LEGACY = !!process.env.LEGACY;
const SIZES: [number, number][] = [[1920, 1080], [1440, 900], [1280, 800], [1024, 768], [390, 844]];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const chrome = await Chrome.launch(), problems: string[] = [];
let n = 0;

type Step = (p: Page) => Promise<unknown>;
const click = (sel: string): Step => async (p) => { await p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("no ${sel.replaceAll('"', "'")}"); e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); if (r.bottom > innerHeight - 60) scrollBy(0, 160); e.click(); })()`); await sleep(350); };
const menuItem = (text: string): Step => async (p) => { await p.eval(`[...document.querySelectorAll('[role=menuitem]')].find((e) => e.textContent.includes(${JSON.stringify(text)})).click()`); await sleep(450); };
const all = (...s: Step[]): Step => async (p) => { for (const f of s) await f(p); };

/** Layout faults a picture can hide: sideways scroll, and text cut off without an ellipsis. */
const audit = `(() => { const out = []; const d = document.documentElement;
  if (d.scrollWidth > innerWidth) out.push("page scrolls sideways: " + d.scrollWidth);
  for (const e of document.querySelectorAll(".ws *, .ws-login *, .ws-overlay *")) { if (e.closest(".ws-thumb, .bb-vh, svg, .bb-sidenav") || !e.childElementCount && !e.textContent.trim()) continue;
    const s = getComputedStyle(e); if (!e.childElementCount && e.scrollWidth > e.clientWidth + 1 && s.overflowX !== "visible" && e.clientWidth) out.push("cut: " + e.className + " " + e.textContent.slice(0, 40));
    const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) out.push("off screen: " + e.className + " " + e.textContent.slice(0, 40)); }
  for (const d of document.querySelectorAll("dialog[open]")) if (d.scrollWidth > d.clientWidth) out.push("dialog scrolls sideways: " + d.scrollWidth);
  const m = document.querySelector("[role=menu]")?.getBoundingClientRect(), bar = document.querySelector(".bb-topbar")?.getBoundingClientRect();
  if (m && (m.top < bar.bottom || m.bottom > innerHeight + 1)) out.push("menu runs out of view: " + m.top + " to " + m.bottom);
  return out; })()`;

async function shots(url: string, name: string, path: string, { before, steps, sizes = SIZES, full = false, lang }: { before?: string; steps?: Step; sizes?: [number, number][]; full?: boolean; lang?: string } = {}) {
  for (const [w, h] of sizes) {
    const id = `${name}@${w}x${h}`;
    if (ONLY && !ONLY.test(id)) continue;
    const p = await stillPage(chrome, w, h, { mobile: w < 500, lang });
    if (before) await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: before });
    await p.goto(url + path, 500);
    if (steps) await steps(p);
    await p.eval(`document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0)))).then(() => new Promise((r) => setTimeout(() => r(1), 60)))`);
    if (!LEGACY) for (const f of await p.eval<string[]>(audit)) problems.push(`${id}: ${f}`);
    await p.screenshot(join(OUT, `${id}.png`), full); n++;
    await p.close();
  }
}
const wants = (...names: string[]) => !ONLY || names.some((x) => ONLY.test(`${x}@1440x900`) || SIZES.some(([w, h]) => ONLY.test(`${x}@${w}x${h}`)));
async function on(opt: Parameters<typeof startFixtureServer>[2], names: string[], run: (url: string) => Promise<void>) {
  if (!wants(...names)) return;
  const s = await startFixtureServer(ROOT, 4456, opt);
  try { await run(s.url); } finally { await s.stop(); }
}
const MENU = ".ws-cards > li:nth-child(3) .bb-iconbtn", LIST = `localStorage.setItem("burburinho-view", "list")`;
const TYPE = (q: string): Step => async (p) => { await p.eval(`document.querySelector(".ws-search input").focus()`); await p.cmd("Input.insertText", { text: q }); await sleep(300); };

if (LEGACY) {
  await on({ password: "synthetic" }, ["login"], (u) => shots(u, "login", "/app"));
  await on({ workspace: 0 }, ["empty"], (u) => shots(u, "empty", "/app"));
  await on({ workspace: 8 }, ["eight", "share"], async (u) => { await shots(u, "eight", "/app"); await shots(u, "share", "/app/p/ws1/edit", { steps: (p) => p.eval(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Share").click()`).then(() => sleep(400)) }); });
  await on({ workspace: 30 }, ["thirty"], (u) => shots(u, "thirty", "/app"));
} else {
  await on({ password: "synthetic" }, ["login", "login-error"], async (u) => {
    await shots(u, "login", "/app");
    await shots(u, "login-error", "/app", { steps: async (p) => { await p.cmd("Input.insertText", { text: "wrong" }); await click("button[type=submit]")(p); } });
  });
  await on({ workspace: 0 }, ["empty", "empty-pt", "trash-empty"], async (u) => {
    await shots(u, "empty", "/app"); await shots(u, "empty-pt", "/app?lang=pt", { lang: "pt-BR" }); await shots(u, "trash-empty", "/app/trash");
  });
  await on({ workspace: 1 }, ["one"], (u) => shots(u, "one", "/app"));
  const eight = ["eight", "eight-full", "eight-list", "eight-pt", "menu", "share", "share-pt", "rename", "search", "search-none", "palette", "trash", "undo", "restored", "loading", "error", "drafts"];
  await on({ workspace: 8 }, eight, async (u) => {
    await shots(u, "eight", "/app"); await shots(u, "eight-full", "/app", { full: true, sizes: [[390, 844]] });
    await shots(u, "eight-list", "/app", { before: LIST }); await shots(u, "eight-pt", "/app?lang=pt", { lang: "pt-BR" });
    await shots(u, "drafts", "/app/drafts");
    await shots(u, "menu", "/app", { steps: click(MENU) });
    await shots(u, "share", "/app", { steps: all(click(MENU), menuItem("Invite")) }); await shots(u, "share-pt", "/app?lang=pt", { lang: "pt-BR", steps: all(click(MENU), menuItem("Convidar")) });
    await shots(u, "rename", "/app", { steps: all(click(MENU), menuItem("Rename")) });
    await shots(u, "search", "/app", { steps: TYPE("cloud") }); await shots(u, "search-none", "/app", { steps: TYPE("sustainability") });
    await shots(u, "palette", "/app", { steps: (p) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }))`).then(() => sleep(300)) });
    await shots(u, "loading", "/app", { before: `const f = fetch; window.fetch = (u, ...a) => String(u).includes("/api/workspace") ? new Promise(() => {}) : f(u, ...a);` });
    await shots(u, "error", "/app", { before: `const f = fetch; window.fetch = (u, ...a) => /api\\/(workspace|live)/.test(u) ? Promise.reject(new TypeError("offline")) : f(u, ...a);` });
    await shots(u, "trash", "/app/trash");
    for (const size of SIZES) {
      await shots(u, "undo", "/app", { sizes: [size], steps: all(click(MENU), menuItem("trash")) });
      await shots(u, "restored", "/app/trash", { sizes: [size], steps: click(".is-trash tbody tr:first-child .bb-btn") });
      for (const id of ["ws3"]) await fetch(`${u}/api/trash/${id}/restore`, { method: "POST" }); // back to the same start for the next size
      await fetch(`${u}/api/presentations/trash1`, { method: "DELETE" });
    }
  });
  await on({ workspace: 8, now: FIXED_NOW - 14 * 60_000 }, ["live", "live-list", "live-pt", "live-end"], async (u) => {
    const ws = new WebSocket(u.replace("http", "ws") + "/ws"); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    ws.send(JSON.stringify({ t: "hello-presenter", presentationId: "ws1" })); ws.send(JSON.stringify({ t: "goto", index: 1 })); await sleep(200);
    const leave = await quietCrowd(u, "ws1", "ws1");
    await shots(u, "live", "/app"); await shots(u, "live-list", "/app", { before: LIST }); await shots(u, "live-pt", "/app?lang=pt", { lang: "pt-BR" });
    await shots(u, "live-end", "/app", { steps: all(click(".ws-cards > li:first-child .bb-iconbtn"), menuItem("trash")) });
    leave(); ws.close();
  });
  await on({ workspace: 30 }, ["thirty", "thirty-list", "thirty-full"], async (u) => { await shots(u, "thirty", "/app"); await shots(u, "thirty-list", "/app", { before: LIST }); await shots(u, "thirty-full", "/app", { full: true, sizes: [[1440, 900]] }); });
  await on({ workspace: 100 }, ["hundred", "hundred-full"], async (u) => { await shots(u, "hundred", "/app"); await shots(u, "hundred-full", "/app", { full: true, sizes: [[1440, 900]] }); });
}
await chrome.close();
writeFileSync(join(OUT, "audit.txt"), problems.join("\n"));
console.log(`${n} PNGs, ${problems.length} layout findings`); for (const p of problems.slice(0, 40)) console.log(p);
