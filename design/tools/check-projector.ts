// Browser checks for the projector screen next to a live presenter window and a phone, on the deterministic fixtures.
// Usage: node design/tools/check-projector.ts [screenshotDir]   (needs a fresh `npx vite build`)
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { startFixtureServer, stillPage } from "./fixture-server.ts";

const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const srv = await startFixtureServer(".", 4456), chrome = await Chrome.launch();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e as Error).message.split("\n").slice(0, 12).join("\n     ")); }
};
const press = (p: Page, k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`).then(() => sleep(300));
const link = async (deck: string) => `${srv.url}/app/projector#${(await fetch(`${srv.url}/api/presentations/fx-${deck}/projector`, { method: "POST" }).then((r) => r.json())).token}`;
const body = (p: Page) => p.eval<string>("document.body.innerText");
/** The stage without the presenter's own controls, without the marks of how a chart got here (resized, just revealed), and without attributes React generates per page. */
const drawing = (p: Page) => p.eval<string>(`(() => { const s = document.querySelector(".present").cloneNode(true); s.querySelectorAll(".float").forEach((e) => e.remove()); return s.innerHTML.replace(/ is-(still|reveal|revealed|fresh)(?=[ "])/g, "").replace(/ (id|for|aria-[a-z]+by)="[^"]*"/g, ""); })()`);

for (const deck of ["daylight", "midnight", "meadow", "ember"]) await check(`${deck}: the projector draws every slide exactly like the presenter's stage`, async () => {
  const presenter = await stillPage(chrome, 1920, 1080), screen = await stillPage(chrome, 1920, 1080);
  await presenter.goto(`${srv.url}/app/p/fx-${deck}/present?slide=0&view=stage`, 500); await screen.goto(await link(deck), 500);
  const total = (await fetch(`${srv.url}/api/presentations/fx-${deck}`).then((r) => r.json())).slides.length;
  for (let i = 0; i < total; i++) {
    await presenter.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${i}&view=stage`, 500); await sleep(150);
    assert.equal(await drawing(screen), await drawing(presenter), `slide ${i}`);
    if (shots && deck === "daylight" && [1, 11].includes(i)) await screen.screenshot(join(shots, `projector-${i}.png`), false);
  }
  await presenter.close(); await screen.close();
});

await check("the projector has no presenter controls, no notes, and keeps its token out of the address bar", async () => {
  const screen = await stillPage(chrome, 1280, 720); await screen.goto(await link("daylight"), 500);
  assert.equal(await screen.eval("location.href"), `${srv.url}/app/projector`);
  assert.deepEqual(await screen.eval(`[...document.querySelectorAll("button, a, input")].map((b) => b.textContent)`), ["Full screenF"]);
  const before = await drawing(screen);
  for (const k of ["ArrowRight", " ", "h", "c", "i", "n", "1", "Enter", "Escape"]) await press(screen, k);
  assert.equal(await drawing(screen), before, "presenter shortcuts do nothing here");
  await screen.eval("location.reload()"); await sleep(900); assert.equal(await drawing(screen), before, "a reload comes back to the same slide");
  await screen.close();
});

await check("hiding results, the join card and closing responses reach the projector", async () => {
  const presenter = await stillPage(chrome, 1280, 720), screen = await stillPage(chrome, 1280, 720);
  await presenter.goto(`${srv.url}/app/p/fx-meadow/present?slide=1&view=stage`, 500); await screen.goto(await link("meadow"), 500);
  const has = (sel: string) => screen.eval<boolean>(`!!document.querySelector(${JSON.stringify(sel)})`);
  assert.ok(await has(".bb-key-num b") && await has(".bb-join-corner"));
  await press(presenter, "h"); assert.equal(await has(".bb-key-num b"), false); if (shots) await screen.screenshot(join(shots, "projector-hidden.png"), false);
  await press(presenter, "h"); assert.ok(await has(".bb-key-num b"));
  await press(presenter, "i"); assert.equal(await has(".bb-join-corner"), false); await press(presenter, "i"); assert.ok(await has(".bb-join-corner"));
  await press(presenter, "c"); assert.ok(await has(".bb-stage-closed")); await press(presenter, "c"); assert.equal(await has(".bb-stage-closed"), false);
  await press(presenter, "n"); const notes = await presenter.eval<string>(`document.querySelector(".bb-notes")?.innerText ?? ""`);
  assert.match(notes, /never on the projector/i); if (shots) await presenter.screenshot(join(shots, "presenter-notes.png"), false);
  await presenter.close(); await screen.close();
});

await check("Open projector opens a working, separate window", async () => {
  const presenter = await stillPage(chrome, 1280, 720); await presenter.goto(`${srv.url}/app/p/fx-ember/present?slide=1`, 500);
  await presenter.eval(`(() => { window.__opened = null; window.open = () => ({ location: { replace: (u) => { window.__opened = u; } }, close() {} }); [...document.querySelectorAll("button")].find((b) => b.textContent === "Open projector").click(); })()`);
  await sleep(400); const url = await presenter.eval<string>("window.__opened"); assert.match(url, /\/app\/projector#fx-ember\.\d+\.[a-f0-9]{64}$/);
  const screen = await stillPage(chrome, 1280, 720); await screen.goto(url, 500); assert.ok(await screen.eval(`!!document.querySelector(".present .bb-join-corner")`));
  await presenter.close(); await screen.close();
});

await check("a bad or missing link says what to do", async () => {
  for (const url of [`${srv.url}/app/projector#nope`, `${srv.url}/app/projector`]) { const p = await stillPage(chrome, 1280, 720); await p.goto(url, 500); assert.match(await body(p), /no longer valid\. Open the projector again/); await p.close(); }
});

await check("without a password, another address explains how to present; the projector link still works there", async () => {
  const p = await stillPage(chrome, 1280, 720);
  await p.cmd("Network.enable", {}); await p.cmd("Network.setExtraHTTPHeaders", { headers: { "x-forwarded-for": "203.0.113.9" } });
  await p.goto(`${srv.url}/app`, 500); assert.match(await body(p), /set BURBURINHO_ADMIN_PASSWORD and restart/);
  if (shots) await p.screenshot(join(shots, "local-only.png"), false);
  await p.goto(await link("daylight"), 500); assert.ok(await p.eval(`!!document.querySelector(".present")`)); await p.close();
});

await check("phone at 390×844: every slide renders, options keep their colours", async () => {
  const presenter = await stillPage(chrome, 1280, 720), phone = await stillPage(chrome, 390, 844, { mobile: true, device: "fx-step2b-phone" });
  await phone.goto(`${srv.url}/fxdaylight`, 500);
  const deck = (await fetch(`${srv.url}/api/presentations/fx-daylight`).then((r) => r.json())).slides;
  for (const [i, s] of deck.entries()) {
    await presenter.goto(`${srv.url}/app/p/fx-daylight/present?slide=${i}&view=stage`, 400); await sleep(200);
    const r = await phone.eval(`({ text: document.body.innerText.length, wide: document.documentElement.scrollWidth > innerWidth, dead: [...document.querySelectorAll("[style]")].map((e) => e.getAttribute("style")).filter((x) => /var\\(--c\\d/.test(x)) })`);
    assert.ok(r.text > 10 && !r.wide, `${s.type}: ${JSON.stringify(r)}`); assert.deepEqual(r.dead, []);
    if (shots && ["grid_2x2", "quiz_choice", "qa", "leaderboard"].includes(s.type)) await phone.screenshot(join(shots, `phone-${s.type}.png`), false);
  }
  await presenter.close(); await phone.close();
});

await chrome.close(); await srv.stop();
console.log(failed ? `${failed} projector checks failed` : "all projector checks passed"); process.exit(failed ? 1 : 0);
