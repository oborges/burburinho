// Pictures of the editor for the step 5 review: every slide type, its states, warnings with their corrections, keyboard focus.
// Usage: node design/tools/capture-editor.ts after <outDir>              this checkout (needs a fresh `npx vite build`)
//        node design/tools/capture-editor.ts before <outDir> <appRoot>   the previous editor, from a built older checkout
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { startFixtureServer } from "./fixture-server.ts";
import { TYPES } from "./stage-types.ts";
import { STRESS } from "../fixtures/stress.ts";

const [mode, dir, root = "."] = process.argv.slice(2); if (!dir || !["before", "after"].includes(mode)) { console.error("usage: capture-editor.ts before|after <outDir> [appRoot]"); process.exit(2); }
const out = resolve(dir), only = process.env.ONLY ? new RegExp(process.env.ONLY) : /./; mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), T = TYPES.slice(0, 14), MOD = process.platform === "darwin" ? 4 : 2;
const srv = await startFixtureServer(root, 4457), chrome = await Chrome.launch(); let n = 0;
const open = async (w: number, h: number, pt = false) => { const p = await chrome.page(); await p.viewport(w, h, w < 500); await p.reducedMotion(true); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: pt ? "pt-BR" : "en-US" }); return p; };
const go = (p: Page, deck: string, slide = 0, pt = false, wait = 900) => p.goto(`${srv.url}/app/p/${deck}/edit?slide=${slide}${pt ? "&lang=pt" : ""}`, wait);
const shot = async (p: Page, name: string, full = false) => { await p.screenshot(join(out, `${name}.png`), full); n++; };
const js = (p: Page, code: string, wait = 350) => p.eval(`(() => { ${code} })()`).then(async (r) => { await sleep(wait); return r; });
const key = async (p: Page, k: string, modifiers = 0, wait = 350) => { const code: Record<string, number> = { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, Delete: 46, "?": 191 }, base = { key: k, modifiers, windowsVirtualKeyCode: code[k] ?? k.toUpperCase().charCodeAt(0), code: /^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : k };
  await p.cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(k.length === 1 && !modifiers ? { text: k } : k === "Enter" && !modifiers ? { text: "\r" } : {}) }); await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base }); await sleep(wait); };
const type = (p: Page, text: string) => p.cmd("Input.insertText", { text }).then(() => sleep(250));
/** Waits until every slide of the deck has been measured. */
const measured = async (p: Page) => { for (let i = 0, quiet = 0; i < 240 && quiet < 8; i++) { quiet = (await p.eval("!!document.querySelector('.ed-probe')")) ? 0 : quiet + 1; await sleep(200); } };
const press = (p: Page, label: string, within = "body") => js(p, `const b = [...document.querySelectorAll(${JSON.stringify(`${within} button`)})].find((b) => b.textContent.trim() === ${JSON.stringify(label)} || b.getAttribute("aria-label") === ${JSON.stringify(label)}); if (!b) throw new Error("no button ${label}"); b.click();`);
const pick = (p: Page, label: string, v: string) => js(p, `const s = document.querySelector('select[aria-label="${label}"]'); if (!s) return false; s.value = "${v}"; s.dispatchEvent(new Event("change", { bubbles: true })); return true;`);
const slide = (p: Page, i: number) => js(p, `document.querySelectorAll(".ed-rail .bb-thumb")[${i}].click(); document.activeElement.blur();`, 450);
const group = async (name: string, f: () => Promise<void>) => { if (only.test(name)) { await f(); console.log(`${name}: ${n} pictures so far`); } };

if (mode === "before") {
  for (const [set, deck, w, h, pt] of [["populated", "fx-daylight", 1440, 900, false], ["long-en", "fx-longen", 1440, 900, false], ["long-pt", "fx-longpt", 1280, 800, true]] as const) await group(set, async () => {
    const p = await open(w, h, pt); await go(p, deck, 0, pt);
    for (const [i, t] of T.entries()) { await js(p, `const e = document.querySelector(".thumb:nth-child(${i + 1})"); e.click(); e.scrollIntoView({ block: "nearest" }); document.activeElement.blur();`, 450); await shot(p, `${set}-${t}`); } await p.close(); });
  await group("phone", async () => { const p = await open(390, 844); await go(p, "fx-daylight"); await js(p, `document.querySelector(".thumb:nth-child(2)").click()`); await shot(p, "phone-choice", true); await p.close(); });
} else {
  for (const [set, deck, w, h, pt] of [["populated", "fx-daylight", 1440, 900, false], ["long-en", "fx-longen", 1440, 900, false], ["long-pt", "fx-longpt", 1280, 800, true], ["phone", "fx-longpt", 390, 844, true]] as const) await group(set, async () => {
    const p = await open(w, h, pt); await go(p, deck, 0, pt); await measured(p); for (const [i, t] of T.entries()) { await slide(p, i); await shot(p, `${set}-${t}`, w < 500); } await p.close(); });
  await group("empty", async () => { const p = await open(1440, 900); await go(p, "fx-daylight"); await measured(p); for (const [i, t] of T.entries()) { await slide(p, i); await pick(p, "Show the slide with", "empty"); await shot(p, `empty-${t}`); } await p.close(); });
  await group("unfinished", async () => { // what a new slide of every type looks like, with what is still missing
    const made = await (await fetch(`${srv.url}/api/presentations`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "New presentation" }) })).json() as any, p = await open(1440, 900); await go(p, made.id);
    const menu = ["choice", "cloud", "open", "scales", "ranking", "qa", "guess", "points", "grid", "pin", "quiz", "quiztext", "board", "text"];
    for (const [i, t] of menu.entries()) { await js(p, "document.activeElement.blur()", 50); await key(p, "n"); await js(p, `document.querySelectorAll("[role=menuitem]")[${i}].click()`, 700); await key(p, "Escape"); await js(p, "document.activeElement.blur()", 0); await measured(p); await shot(p, `unfinished-${t}`); } await p.close(); });
  await group("themes", async () => { for (const d of ["midnight", "meadow", "ember"]) { const p = await open(1440, 900); await go(p, `fx-${d}`, TYPES.indexOf("dots")); await measured(p); await shot(p, `theme-${d}`); await p.close(); } });
  await group("sizes", async () => { for (const [w, h] of [[1440, 900], [1920, 1080], [1280, 800]]) { const p = await open(w, h); await go(p, "fx-daylight", 1); await measured(p); await pick(p, "Chart", "dots"); await sleep(900); await measured(p); await shot(p, `size-${w}x${h}`); await pick(p, "Chart", "bars"); await sleep(900); await p.close(); } });

  await group("readability", async () => {
    for (const [lang, pt, at] of [["en", false, "dots10"], ["en", false, "scales10"], ["pt", true, "dots7"], ["pt", true, "multi10"]] as const) {
      const p = await open(1440, 900, pt); await go(p, `fx-stress${lang}`, STRESS.indexOf(at), pt); await measured(p); await shot(p, `readability-${lang}-${at}-1-warning`);
      await js(p, `document.querySelector(".ed-checks .bb-link, .ed-checks p button")?.click()`, 600); await shot(p, `readability-${lang}-${at}-2-shown`);
      const used = await js(p, `const b = [...document.querySelectorAll(".ed-fixes button")].find((b) => !/^(Edit|Editar)/.test(b.textContent)) ?? document.querySelector(".ed-fixes button"); const l = b?.textContent; b?.click(); return l;`, 900); const asked = await p.eval("!!document.querySelector('dialog[open]')"); if (asked) { await shot(p, `readability-${lang}-${at}-2b-question`); await press(p, pt ? "Mudar uma cópia" : "Change a copy"); await sleep(900); } await measured(p); await shot(p, `readability-${lang}-${at}-3-after`); console.log(`  ${lang} ${at}: used "${used}"`); await p.close(); }
    const p = await open(1440, 900); await go(p, "fx-stressen", STRESS.indexOf("dots10")); await measured(p); for (const v of ["sample", "empty", "hidden"]) for (const qr of [false, true]) { await pick(p, "Show the slide with", v); await js(p, `const c = document.querySelector(".ed-view input"); if (c.checked !== ${qr}) c.click();`); await shot(p, `qr-${qr ? "on" : "off"}-${v}`); } await p.close(); });

  await group("percent", async () => { const p = await open(1440, 900); await go(p, "fx-daylight", TYPES.indexOf("multi")); await measured(p); await pick(p, "Chart", "bars"); await shot(p, "percent-1-of-people"); await pick(p, "Chart", "donut"); await shot(p, "percent-2-of-choices"); await p.close(); });
  await group("keyboard", async () => { const p = await open(1440, 900); await go(p, "fx-daylight", 1); await measured(p); await js(p, `document.querySelector(".ed-title").focus(); document.activeElement.setSelectionRange(0, 0);`); await shot(p, "focus-01-title");
    const seen = new Set<string>(["title"]), where = () => p.eval<string>(`(() => { const e = document.activeElement; return e.closest(".ed-sentence") ? "sentence" : e.closest(".ed-stage") ? (e.getAttribute("aria-label") === "Question" ? "question-on-the-slide" : e.tagName === "TEXTAREA" ? "answer-on-the-slide" : "") : e.closest(".ed-view") ? "canvas-bar" : e.closest(".ed-rail") ? (e.matches(".bb-thumb") ? "slides" : "") : e.closest(".ed-inspector") ? (e.getAttribute("role") === "radio" ? "inspector-choice" : e.tagName === "TEXTAREA" ? "notes" : "") : ""; })()`);
    for (let i = 0; i < 90 && seen.size < 9; i++) { await key(p, "Tab", 0, 60); const w = await where(); if (w && !seen.has(w)) { seen.add(w); await sleep(250); await shot(p, `focus-${String(seen.size).padStart(2, "0")}-${w}`); } } console.log("  focus order:", [...seen].join(", "));
    await js(p, "document.activeElement.blur()"); await key(p, "n"); await shot(p, "keys-add-menu"); await key(p, "Escape"); await js(p, "document.activeElement.blur()", 50); await key(p, "k", MOD); await type(p, "bars"); await shot(p, "keys-palette"); await key(p, "Escape"); await js(p, "document.activeElement.blur()", 50); await key(p, "?"); await shot(p, "keys-shortcuts"); await key(p, "Escape"); await key(p, "["); await shot(p, "keys-rail-collapsed"); await p.close(); });
  await group("preview", async () => { for (const [w, h, t] of [[1440, 900, "choice"], [1280, 800, "quiz"]] as const) { const p = await open(w, h); await go(p, "fx-daylight", TYPES.indexOf(t)); await measured(p); await press(p, "Phone preview"); await sleep(1500); await shot(p, `preview-${t}-${w}`); await p.close(); } });
  await group("saving", async () => { const p = await open(1440, 900); await go(p, "fx-daylight", TYPES.indexOf("choice")); await measured(p); await p.cmd("Network.enable"); await p.cmd("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); await js(p, `const q = document.querySelector(".ed-field"); q.focus(); q.setSelectionRange(q.value.length, q.value.length)`); await type(p, " Today"); await sleep(1000); await key(p, "Enter", MOD, 600); await shot(p, "saving-offline"); await p.close(); });
  await group("results", async () => { const p = await open(1440, 900), i = TYPES.indexOf("ranking"); await go(p, "fx-daylight", i); await measured(p); await shot(p, "results-1-notice"); await press(p, "Add item", ".ed-inspector"); await shot(p, "results-2-question"); await press(p, "Change a copy"); await type(p, "Faster support"); await sleep(900); await measured(p); await shot(p, "results-3-copy");
    await slide(p, i); await js(p, `document.querySelector(".ed-rail [aria-current=true]").focus()`, 50); await key(p, "Delete"); await shot(p, "results-4-delete"); await p.close(); });
}
await chrome.close(); await srv.stop(); console.log(`${n} pictures in ${out}`); process.exit(0);
