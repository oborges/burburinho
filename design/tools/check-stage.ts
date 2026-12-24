// Behaviour checks for the Stage in a real browser: theme inheritance, one stage per slide, no letterbox, fonts,
// browser theme colour, readable QR, every presenter shortcut, hidden results and reduced motion.
// Usage: node design/tools/check-stage.ts [appRoot=.]   (needs a fresh `npx vite build`)
import assert from "node:assert/strict";
import { stage } from "../system/tokens/tokens.ts";
import { Chrome, type Page } from "./chrome.ts";
import { quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";

const srv = await startFixtureServer(process.argv[2] ?? "."), chrome = await Chrome.launch();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e as Error).message.split("\n").slice(0, 6).join("\n     ")); }
};
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const press = (p: Page, k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`).then(() => sleep(250));
const present = (p: Page, deck: string, i: number) => p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${i}&view=stage`, 400);
const text = (p: Page, sel: string) => p.eval<string | null>(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const LEGACY = { daylight: "paper", midnight: "night", meadow: "meadow", ember: "ember" } as const;

for (const [deck, id] of Object.entries(LEGACY)) await check(`${deck} renders as ${id} on every screen, from one owner`, async () => {
  const p = await stillPage(chrome, 1440, 900);
  for (const [path, sel] of [[`/app/p/fx-${deck}/present?slide=1&view=stage`, ".present"], [`/app/p/fx-${deck}/edit`, ".ed-stage .present"], [`/app/p/fx-${deck}/results?tab=questions`, ".result-stage"], [`/fx${deck}`, ".bb-phone"]]) {
    await p.goto(srv.url + path, 400);
    const r = await p.eval(`(() => { const e = document.querySelector("${sel}"), c = getComputedStyle(e); return { bg: c.backgroundColor, ink: c.color, nested: document.querySelectorAll(".bb-stage .bb-stage").length, owners: e.querySelectorAll("[data-stage]").length, inline: [...e.querySelectorAll("[style]"), e].some((x) => /--(stage-[a-z0-9-]+|bg|fg|c0)\\s*:/.test(x.getAttribute("style") ?? "")) }; })()`);
    assert.deepEqual(r, { bg: rgb(stage[id].bg), ink: rgb(stage[id].ink), nested: 0, owners: 0, inline: false }, path);
  }
  await p.close();
});
await check("browser theme colour follows the stage and is restored on leaving", async () => {
  const p = await stillPage(chrome, 1440, 900), colour = () => p.eval(`document.querySelector('meta[name="theme-color"]').content`);
  await p.goto(`${srv.url}/app`, 400); const base = await colour();
  await present(p, "midnight", 1); assert.equal(await colour(), stage.night.bg);
  await press(p, "Escape"); await press(p, "Escape"); await sleep(300);
  assert.match(await p.eval(`location.pathname`), /\/edit$/); assert.equal(await colour(), base);
  await p.close();
});
await check("stage fonts load on stage screens; a phone loads its two faces and nothing else", async () => {
  const p = await stillPage(chrome, 1440, 900), fonts = () => p.eval<string[]>(`performance.getEntriesByType("resource").map((r) => r.name).filter((n) => /woff2/.test(n)).map((n) => n.split("/").pop())`);
  await p.goto(`${srv.url}/`, 500); const onPhone = await fonts(); assert.ok(onPhone.length <= 2 && onPhone.every((f) => /^(bricolage-grotesque|dm-sans)-latin-/i.test(f)), onPhone.join(", "));
  await present(p, "daylight", 1); assert.ok((await fonts()).some((f) => /bricolage/i.test(f)));
  assert.equal(await p.eval(`document.fonts.check('700 40px "Bricolage Grotesque"') && getComputedStyle(document.querySelector(".bb-stage-q")).fontFamily.includes("Bricolage")`), true);
  await p.close();
});
for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 720], [1280, 800], [1024, 768], [2560, 1080]]) await check(`projector fills ${w}×${h} without letterbox or scroll; QR readable`, async () => {
  const p = await stillPage(chrome, w, h); await present(p, "midnight", 1);
  const r = await p.eval(`(() => { const s = document.querySelector(".present").getBoundingClientRect(), q = document.querySelector(".bb-join-corner .bb-qr").getBoundingClientRect(), d = document.documentElement; return { s: [s.x, s.y, s.width, s.height], scroll: d.scrollWidth > innerWidth || d.scrollHeight > innerHeight, qr: q.width, inside: q.right <= innerWidth && q.bottom <= innerHeight }; })()`);
  assert.deepEqual(r.s, [0, 0, w, h]); assert.equal(r.scroll, false); assert.ok(r.inside); assert.ok(r.qr / w >= 0.1 && r.qr / w <= 0.12, `QR ${r.qr}px`);
  await p.close();
});
await check("editor and results canvases are 16:9", async () => {
  const p = await stillPage(chrome, 1280, 800); await p.goto(`${srv.url}/app/p/fx-daylight/edit`, 400);
  assert.ok(Math.abs(await p.eval<number>(`(() => { const r = document.querySelector(".ed-stage").getBoundingClientRect(); return r.width / r.height; })()`) - 16 / 9) < 0.01);
  await p.close();
});
await check("hidden results stay hidden and show the count; H brings them back", async () => {
  const leave = await quietCrowd(srv.url, "meadow"), p = await stillPage(chrome, 1440, 900); await present(p, "meadow", 1);
  assert.equal(await text(p, ".bb-key-num b"), "41%");
  await press(p, "h");
  assert.equal(await p.eval(`document.querySelector(".bb-key-num b, .bb-chart-meta:not(:empty) b, .bb-choice table")`), null); assert.match((await text(p, ".bb-pool-cap"))!, /126/); assert.doesNotMatch((await text(p, ".present"))!, /41%/);
  await press(p, "h"); assert.equal(await text(p, ".bb-key-num b"), "41%");
  leave(); await p.close();
});
await check("every presenter shortcut still works", async () => {
  const p = await stillPage(chrome, 1440, 900); await present(p, "ember", 1);
  const pos = () => text(p, ".pc-pos");
  for (const [k, want] of [["ArrowRight", "3"], ["ArrowLeft", "2"], [" ", "3"], ["PageUp", "2"], ["PageDown", "3"], ["PageUp", "2"]]) { await press(p, k); assert.match((await pos())!, new RegExp(`^${want} /`), k); }
  for (const [k, want] of [["1", "1:00"], ["2", "2:00"], ["3", "3:00"], ["4", "4:00"], ["5", "5:00"], ["8", "0:30"], ["9", "0:10"], ["0", null]] as const) { await press(p, k); assert.equal(await text(p, ".countdown"), want, k); }
  await press(p, "c"); assert.match((await text(p, ".bb-stage-closed"))!, /closed/); await press(p, "c"); assert.equal(await text(p, ".bb-stage-closed"), null);
  await press(p, "i"); assert.equal(await text(p, ".bb-join-corner"), null); assert.match((await text(p, ".bb-stage-foot"))!, /4821 7308/); await press(p, "i");
  await press(p, "j"); assert.match((await text(p, ".bb-join-large"))!, /4821 7308/); await press(p, "Escape"); assert.equal(await text(p, ".bb-join-large"), null, "Esc puts the join code away first");
  assert.equal(await text(p, ".bb-notes"), null, "the stage never has notes"); await press(p, "n"); assert.match((await text(p, ".bb-notes"))!, /notes/i); await press(p, "n"); assert.equal(await text(p, ".bb-notes"), null); await press(p, "n"); await press(p, "p");
  await press(p, "?"); assert.match((await text(p, "dialog[open]"))!, /Keyboard/); await p.eval(`document.querySelector("dialog[open] button").click()`); await sleep(200); assert.equal(await text(p, "dialog[open]"), null);
  await p.eval(`document.documentElement.requestFullscreen = () => { window.__full = true; return Promise.resolve(); }`); await press(p, "f"); assert.equal(await p.eval(`window.__full`), true);
  await present(p, "ember", 6); const top = await text(p, ".bb-question-lead p"); await press(p, "Enter"); assert.notEqual(await text(p, ".bb-question-lead p"), top);
  await press(p, "Escape"); assert.ok(await text(p, ".pc-bar"), "Esc steps back to the console"); await press(p, "Escape"); await sleep(200); assert.match(await p.eval(`location.pathname`), /\/edit$/);
  await p.close();
});
await check("reduced motion: reactions appear without travelling, then leave", async () => {
  const p = await chrome.page(); await p.viewport(1440, 900); await p.reducedMotion(true); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); // a background tab runs its timers late
  await present(p, "daylight", 1);
  const w = new WebSocket(srv.url.replace("http", "ws") + "/ws"); await new Promise((r) => w.addEventListener("open", r, { once: true }));
  w.send(JSON.stringify({ t: "hello-audience", slug: "fxdaylight", deviceId: "fx-device-3" })); await sleep(200); w.send(JSON.stringify({ t: "reaction", emoji: "👍" })); w.send(JSON.stringify({ t: "react", emoji: "👍" })); await sleep(300);
  assert.deepEqual(await p.eval(`(() => { const f = document.querySelector(".float"); return f && [getComputedStyle(f).animationName, getComputedStyle(f).opacity, getComputedStyle(document.querySelector(".bb-key-track i")).transitionDuration]; })()`), ["none", "1", "0s"]);
  await sleep(3300); assert.equal(await p.eval(`document.querySelectorAll(".float").length`), 0);
  w.close(); await p.close();
});
await chrome.close(); await srv.stop();
console.log(failed ? `${failed} failed` : "all stage checks passed"); process.exit(failed ? 1 : 0);
