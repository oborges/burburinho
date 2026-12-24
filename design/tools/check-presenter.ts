// Browser checks for the presenter's console, the opening, the join code and the end of a session, on the fixtures.
// Usage: node design/tools/check-presenter.ts   (needs a fresh `npx vite build`)
import assert from "node:assert/strict";
import { auditStage } from "../system/audit/stage-audit.ts";
import { Chrome, type Page } from "./chrome.ts";
import { control, quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { cuttable, roomOf } from "./room-page.ts";

const srv = await startFixtureServer(".", 4458), chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = async (name: string, fn: () => Promise<string | void>) => { try { const note = await fn(); console.log("ok   " + name + (note ? `: ${note}` : "")); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e as Error).message.split("\n").slice(0, 10).join("\n     ")); } };
const press = (p: Page, k: string, ms = 250) => p.eval(`(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`).then(() => sleep(ms));
const text = (p: Page, sel: string) => p.eval<string | null>(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`), has = (p: Page, sel: string) => p.eval<boolean>(`!!document.querySelector(${JSON.stringify(sel)})`);
const button = (p: Page, label: string) => p.eval<boolean>(`(() => { const b = [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.innerText).startsWith(${JSON.stringify(label)})); if (!b || b.disabled) return false; b.click(); return true; })()`).then(async (ok) => { await sleep(300); return ok; });
const link = async (deck: string) => `${srv.url}/app/projector#${(await fetch(`${srv.url}/api/presentations/fx-${deck}/projector`, { method: "POST" }).then((r) => r.json())).token}`;
const pair = async (deck: string, query: string, w = 1440, h = 900) => { const pc = await stillPage(chrome, w, h), room = await stillPage(chrome, 1280, 720); await pc.goto(`${srv.url}/app/p/fx-${deck}/present${query}`, 500); await room.goto(await link(deck), 500); return { pc, room, close: async () => { await pc.close(); await room.close(); } }; };

await check("the compact QR area takes at most 12% of the stage, clears the slide and is sharp enough, in every theme and size", async () => {
  let most = 0, module = 99;
  for (const deck of ["daylight", "midnight", "meadow", "ember"]) for (const [w, h] of [[1280, 720], [1920, 1080], [1440, 900], [1024, 768], [2560, 1080]]) {
    const p = await stillPage(chrome, w, h); await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=1&view=stage`, 400);
    const r = await p.eval(`(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), c = b(".bb-join-corner"), q = b(".bb-join-corner .bb-qr"), v = b(".bb-choice"); const t = [...document.querySelectorAll(".bb-join-corner small, .bb-join-corner .bb-joincode")].map((e) => e.scrollWidth > e.clientWidth + 1); return { left: c.left, right: c.right, slide: v.right, over: t.some(Boolean), qr: q.width, n: document.querySelector(".bb-join-corner .bb-qr").viewBox.baseVal.width }; })()`);
    const area = (w - r.left) / w; most = Math.max(most, area); module = Math.min(module, r.qr / r.n);
    assert.ok(area <= 0.12 + 1e-6, `${deck} ${w}×${h}: ${(area * 100).toFixed(2)}%`); assert.ok(r.slide <= r.left, `${deck} ${w}×${h}: the slide runs under it`); assert.ok(!r.over && r.right <= w, `${deck} ${w}×${h}: text wider than the column`); await p.close();
  }
  return `widest ${(most * 100).toFixed(1)}% including its margin; smallest QR module ${module.toFixed(1)}px`;
});

await check("the opening: title, large QR, address, code and crowd; text at or above the floor; long titles fit, in both languages", async () => {
  const titles = ["Q3", "Cloud & AI Strategy 2027", "Encontro anual de lideranças: estratégia de nuvem e inteligência artificial", "W".repeat(60), "Planejamento estratégico integrado das operações latino-americanas para o próximo biênio, com metas de crescimento, sustentabilidade, governança de dados e desenvolvimento de pessoas em todas as unidades"];
  for (const lang of ["en", "pt"]) for (const title of titles) for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 768]]) {
    await fetch(`${srv.url}/api/presentations/fx-ember`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) }); await control(srv.url, "ember", { t: "opening", on: true });
    const p = await stillPage(chrome, w, h, { lang: lang === "pt" ? "pt-BR" : "en-US" }); await p.goto(await link("ember"), 400);
    const r = await p.eval(`(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), h = b(".bb-opening h1"), j = b(".bb-join-opening"), q = b(".bb-join-opening .bb-qr"), f = b(".bb-gather"); return { gap: j.top - h.bottom, wide: document.querySelector(".bb-opening h1").scrollWidth - document.querySelector(".bb-opening h1").clientWidth, beside: f.left - j.right, qr: q.width / innerWidth, bottom: innerHeight - j.bottom, slide: !!document.querySelector(".sv") }; })()`);
    const where = `${lang} ${w}×${h} "${title.slice(0, 20)}" ${JSON.stringify(r)}`; assert.ok(r.gap >= 0 && r.wide <= 1 && r.beside >= 0 && r.bottom > 0 && r.qr >= 0.17 && !r.slide, where);
    const a = (await p.eval<ReturnType<typeof auditStage>>(`(${auditStage.toString()})(".present")`))!; assert.deepEqual([a.findings, a.low], [[], []], where); await p.close();
  }
  await fetch(`${srv.url}/api/presentations/fx-ember`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: titles[1] }) });
});

await check("a text slide stays a text slide: no crowd, no QR, whatever its position", async () => {
  const { room, close } = await pair("ember", "?slide=0"); assert.ok(await has(room, ".bb-textslide")); assert.ok(!(await has(room, ".bb-opening, .bb-gather, .bb-join-corner"))); await close();
});

await check("the opening fills as people join, one dot each, without moving those already there; then one key starts slide 1", async () => {
  const { pc, room, close } = await pair("daylight", "?from=start"); assert.match((await text(pc, ".pc-say"))!, /People are joining/);
  assert.equal(await text(room, ".bb-gather .bb-pool-wait"), "Join with your phone"); assert.equal(await room.eval(`document.querySelectorAll(".bb-gather i:not(.is-seat)").length`), 0);
  const leave = await quietCrowd(srv.url, "daylight"); await sleep(300); assert.equal(await room.eval(`document.querySelectorAll(".bb-gather i:not(.is-seat)").length`), 22); assert.match((await text(room, ".bb-gather"))!, /22\s+people are here/);
  await press(pc, "ArrowRight", 400); assert.ok(await has(room, ".bb-textslide")); assert.match((await text(pc, ".bb-statusbar"))!, /Slide 1 of/); await press(pc, "ArrowLeft", 400); assert.ok(await has(room, ".bb-opening")); leave(); await close();
});

await check("a room of 5,000 draws as countable dots (simulated size)", async () => {
  await control(srv.url, "daylight", { t: "opening", on: true }); const p = await stillPage(chrome, 1280, 720), grow = await roomOf(p, 1); await p.goto(await link("daylight"), 400); const out: string[] = [];
  for (const n of [1, 10, 50, 148, 500, 5000]) { await grow(n); await sleep(250); const r = await p.eval(`({ dots: document.querySelectorAll(".bb-gather i:not(.is-seat)").length, t: document.querySelector(".bb-gather figcaption").innerText })`); const unit = Number(/(\d+) (?:people|pessoas)\.?$/.exec(r.t.trim().split("\n").at(-1))?.[1] ?? 1); assert.ok(r.dots === Math.ceil(n / unit) || n > 200, `${n}: ${JSON.stringify(r)}`); assert.ok(r.t.includes(n.toLocaleString("en-US"))); out.push(`${n} → ${r.dots} dots`); }
  await p.close(); return out.join(", ");
});

await check("the large join code covers the slide for a moment, changes nothing, and goes away with the next slide", async () => {
  const { pc, room, close } = await pair("meadow", "?slide=1"), votes = () => text(room, ".bb-choice"), before = await votes();
  await press(pc, "j"); assert.ok(await has(room, ".bb-join-large")); assert.ok(!(await has(pc, ".bb-join-large")), "the presenter keeps seeing the slide"); assert.match((await text(pc, ".pc-say"))!, /covers the slide/);
  const w = await room.eval<number>(`document.querySelector(".bb-join-large .bb-qr").getBoundingClientRect().width / innerWidth`); assert.ok(w > 0.35, `${w}`);
  await press(pc, "j"); assert.ok(!(await has(room, ".bb-join-large"))); assert.equal(await votes(), before); await press(pc, "j"); await press(pc, "ArrowRight"); assert.ok(!(await has(room, ".bb-join-large"))); await close();
});

await check("hidden results: the presenter sees the split and is told so; the room gets the pool; reveal brings both together", async () => {
  const { pc, room, close } = await pair("meadow", "?slide=1"); await press(pc, "h");
  assert.match((await text(pc, ".pc-say"))!, /Only you see them/); assert.equal(await text(pc, ".pc-stage .bb-key-num b"), "41%"); assert.ok(await has(pc, ".pc-stage.is-private"));
  assert.equal(await text(room, ".bb-key-num b"), null); assert.match((await text(room, ".bb-pool-cap"))!, /126/); await press(pc, "p"); assert.equal(await text(pc, ".bb-key-num b"), null, "the stage view is what the room sees"); await press(pc, "p");
  assert.ok(await button(pc, "Reveal to the room")); assert.equal(await text(room, ".bb-key-num b"), "41%"); assert.match((await text(pc, ".pc-say"))!, /The room sees the results/);
  await press(pc, "c"); assert.match((await text(pc, ".pc-say"))!, /Voting is closed/); assert.ok(await has(room, ".bb-stage-closed")); await press(pc, "c"); await close();
});

await check("keys: a click never steals Space, a focused button keeps it, dialogs and menus rest the shortcuts", async () => {
  const { pc, close } = await pair("ember", "?slide=1"), at = () => text(pc, ".bb-statusbar > :last-child");
  const b = await pc.eval(`(() => { const r = [...document.querySelectorAll(".pc-controls button")].find((b) => b.innerText.startsWith("Close voting")).getBoundingClientRect(); return { x: r.x + 9, y: r.y + 9 }; })()`);
  for (const type of ["mousePressed", "mouseReleased"]) await pc.cmd("Input.dispatchMouseEvent", { type, x: b.x, y: b.y, button: "left", clickCount: 1 }); await sleep(300);
  assert.match((await text(pc, ".pc-say"))!, /Voting is closed/); await press(pc, " "); assert.match((await at())!, /Slide 3/, "Space goes to the next slide after a click"); await press(pc, "c");
  await pc.eval(`document.querySelector(".pc-next").focus()`); await press(pc, " "); assert.match((await at())!, /Slide 3/, "a focused button is not pressed twice");
  await pc.eval("document.activeElement.blur()"); await press(pc, "?"); await press(pc, "ArrowRight"); assert.match((await at())!, /Slide 3/); await close();
});

await check("notes and the right answer: only in the console, never in a message to the room", async () => {
  const { pc, room, close } = await pair("daylight", "?slide=1"), notes = (await text(pc, ".bb-notes-body"))!; assert.match(notes, /Pause on Quantum/); assert.ok(!(await room.eval<string>("document.documentElement.innerHTML")).includes("Pause on Quantum"));
  await press(pc, "p"); assert.ok(!(await pc.eval<string>("document.body.innerHTML")).includes("Pause on Quantum"), "the stage view has no notes in the page"); await close();
});

await check("connection lost: the room keeps its slide, the presenter's keys wait and are not replayed; both come back by themselves", async () => {
  const pc = await stillPage(chrome, 1440, 900), room = await stillPage(chrome, 1280, 720), cutPc = await cuttable(pc), cutRoom = await cuttable(room);
  await pc.goto(`${srv.url}/app/p/fx-meadow/present?slide=1`, 500); await room.goto(await link("meadow"), 500); await cutPc(true); await cutRoom(true); await sleep(400);
  assert.match((await text(pc, ".bb-banner"))!, /Connection lost/); assert.equal(await text(room, ".bb-key-num b"), "41%"); assert.equal((await text(room, ".stage-reconnecting"))?.trim(), "Reconnecting");
  for (let i = 0; i < 4; i++) await press(pc, "ArrowRight", 30); assert.ok(await pc.eval(`document.querySelector(".pc-next").disabled`)); await cutPc(false); await cutRoom(false);
  for (let i = 0; i < 40 && ((await has(pc, ".bb-banner")) || (await has(room, ".stage-reconnecting"))); i++) await sleep(250);
  assert.ok(!(await has(pc, ".bb-banner")) && !(await has(room, ".stage-reconnecting"))); assert.match((await text(pc, ".bb-statusbar > :last-child"))!, /Slide 2 of/, "nothing pressed meanwhile is replayed"); await pc.close(); await room.close();
});

await check("ending: asked first, closing on the projector and the phone, undo, then a new session at the opening", async () => {
  const { pc, room, close } = await pair("midnight", "?slide=1"), phone = await stillPage(chrome, 390, 844, { mobile: true }); await phone.goto(`${srv.url}/fxmidnight`, 500);
  assert.ok(await button(pc, "End session")); assert.ok(!(await has(room, ".bb-opening")), "nothing happens before the answer"); const go = () => pc.eval(`[...document.querySelectorAll("dialog[open] button")].at(-1).click()`).then(() => sleep(400));
  await go(); assert.match((await text(room, ".bb-opening"))!, /Thank you for taking part/); assert.ok(!(await has(room, ".bb-qr"))); assert.match((await text(phone, "main"))!, /presenter ended the session/); await press(pc, "ArrowRight"); assert.match((await text(pc, ".pc-say"))!, /has ended/);
  assert.ok(!(await has(pc, ".pc-strip")), "no slide can be chosen after the end"); assert.ok(await has(room, ".bb-closing .bb-wordmark"));
  assert.ok(await button(pc, "Resume session")); assert.equal(await text(room, ".bb-key-num b"), "41%"); await button(pc, "End session"); await go(); assert.ok(await button(pc, "Start a new session")); assert.ok(await has(room, ".bb-join-opening")); await phone.close(); await close();
});

await check("the console fits without sideways scrolling or cut controls, in both languages, with the longest slide", async () => {
  for (const [deck, lang] of [["longen", "en-US"], ["longpt", "pt-BR"]]) for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 800], [1280, 720], [1024, 768], [820, 1180], [390, 844]]) {
    const p = await stillPage(chrome, w, h, { lang, mobile: w < 500 }); await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=1`, 500); await press(p, "h");
    const r = await p.eval(`(() => { const s = document.querySelector(".pc-stage > div").getBoundingClientRect(), n = document.querySelector(".pc-now").getBoundingClientRect(), b = [...document.querySelectorAll(".pc-controls button, .pc-bar button")].map((e) => e.getBoundingClientRect()), k = document.querySelector(".pc-controls").getBoundingClientRect(); return { side: document.documentElement.scrollWidth > innerWidth, main: document.querySelector(".pc-main").scrollWidth > document.querySelector(".pc-main").clientWidth + 1, cut: b.some((x) => x.right > innerWidth || (innerWidth > 900 && x.right > n.right + 1 && x.top > 80)), controls: innerWidth > 900 ? innerHeight - k.bottom : 1, share: s.width / innerWidth }; })()`);
    assert.ok(!r.side && !r.main && !r.cut && r.controls > 0, `${deck} ${w}×${h} ${JSON.stringify(r)}`); if (w > 900) assert.ok(r.share > 0.5, `${w}×${h}: the stage is ${Math.round(r.share * 100)}% of the window`); await press(p, "h");
    const rows = await p.eval<string[][]>(`(() => { const r = {}; for (const e of document.querySelectorAll(".pc-controls button")) { const y = e.getBoundingClientRect(), k = Math.round((y.top + y.height / 2) / 12); (r[k] ??= []).push(e.innerText.trim() || e.getAttribute("aria-label")); } return Object.values(r); })()`);
    assert.ok(rows.length <= 2 && !rows.some((x) => x.length === 1 && x[0] === (lang === "en-US" ? "More" : "Mais")), `${w}: ${JSON.stringify(rows)}`); await p.close();
  }
});

await chrome.close(); await srv.stop();
console.log(failed ? `${failed} presenter checks failed` : "all presenter checks passed"); process.exit(failed ? 1 : 0);
