// Pictures for the step 6 review: the opening, the projector, the presenter's window, the phone, and what ends a session.
// Usage: node design/tools/capture-live.ts <dir> [--before <root>]   (needs a fresh `npx vite build`; `--before` photographs an older build)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { control, quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { cuttable, roomOf } from "./room-page.ts";
import { TYPES } from "./stage-types.ts";

const dir = process.argv[2], old = process.argv[3] === "--before" ? process.argv[4] : null; mkdirSync(dir, { recursive: true });
const srv = await startFixtureServer(old ?? ".", 4457), chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = (p: Page, name: string) => p.screenshot(join(dir, `${name}.png`), false).then(() => console.log(name));
const press = (p: Page, k: string, ms = 350) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`).then(() => sleep(ms));
const link = async (deck: string, pt = false) => `${srv.url}/app/projector${pt ? "?lang=pt" : ""}#${(await fetch(`${srv.url}/api/presentations/fx-${deck}/projector`, { method: "POST" }).then((r) => r.json())).token}`;
const at = (t: string) => TYPES.indexOf(t as any), present = (deck: string, q = "") => `${srv.url}/app/p/fx-${deck}/present${q}${deck.endsWith("pt") ? `${q ? "&" : "?"}lang=pt` : ""}`;
const THEMES = [["daylight", "paper"], ["midnight", "night"]] as const, SIZES = [[1280, 720], [1920, 1080]] as const;

if (old) {
  for (const [deck, theme] of THEMES) { const leave = await quietCrowd(srv.url, deck);
    for (const [w, h] of SIZES) { const p = await stillPage(chrome, w, h);
      for (const t of ["text", "choice", "cloud"]) { await p.goto(present(deck, `?slide=${at(t)}`), 500); await shot(p, `${t}-${theme}-${w}`); }
      await p.goto(present(deck, `?slide=${at("choice")}`), 400); await press(p, "h"); await shot(p, `hidden-${theme}-${w}`); await press(p, "n"); await p.eval(`document.querySelector(".ctrl-mid").style.opacity = 1`); await shot(p, `controls-${theme}-${w}`); await press(p, "h"); await p.close(); }
    leave(); }
  await chrome.close(); await srv.stop(); process.exit(0);
}

// The opening, by room size. The size is simulated in the page above 148; the drawing is the product's.
for (const [deck, theme] of THEMES) { await control(srv.url, deck, { t: "opening", on: true });
  for (const [w, h] of SIZES) { const p = await stillPage(chrome, w, h), grow = await roomOf(p, 0); await p.goto(await link(deck), 500);
    for (const n of [0, 1, 10, 50, 148, 500, 5000]) { await grow(n); await sleep(300); await shot(p, `opening-${n}-${theme}-${w}`); } await p.close(); } }
for (const [deck, pt] of [["longen", false], ["longpt", true]] as const) { await control(srv.url, deck, { t: "opening", on: true }); const p = await stillPage(chrome, 1280, 720, { lang: pt ? "pt-BR" : "en-US" }), grow = await roomOf(p, 148); await fetch(`${srv.url}/api/presentations/fx-${deck}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: pt ? "Encontro anual de lideranças: estratégia de nuvem, dados e inteligência artificial para 2027" : "Annual leadership gathering: cloud, data and artificial intelligence strategy for 2027" }) }); await p.goto(await link(deck, pt), 500); await grow(148); await sleep(300); await shot(p, `opening-long-${pt ? "pt" : "en"}`); await p.close(); }

// The projector and the presenter's window on the same session, state by state.
for (const [deck, theme] of THEMES) { const leave = await quietCrowd(srv.url, deck), pc = await stillPage(chrome, 1440, 900), rooms: [number, Page][] = [], phone = await stillPage(chrome, 390, 844, { mobile: true });
  for (const [w, h] of SIZES) { const r = await stillPage(chrome, w, h); await r.goto(await link(deck), 400); rooms.push([w, r]); }
  await phone.goto(`${srv.url}/fx${deck}`, 400);
  const both = async (name: string, withPhone = false) => { await sleep(350); await shot(pc, `pc-${name}-${theme}`); for (const [w, r] of rooms) await shot(r, `room-${name}-${theme}-${w}`); if (withPhone) await shot(phone, `phone-${name}-${theme}`); };
  await pc.goto(present(deck, "?from=start"), 600); await both("opening", true);
  await control(srv.url, deck, { t: "goto", index: at("dots") }); await both("voting", true);
  await press(pc, "h"); await both("hidden"); await press(pc, "h"); await both("reveal");
  await press(pc, "c"); await both("closed"); await press(pc, "c"); await press(pc, "j"); await both("join"); await press(pc, "j"); await press(pc, "i"); await both("noqr"); await press(pc, "i"); await press(pc, "2"); await both("timer"); await press(pc, "0");
  for (const t of TYPES.slice(0, 14)) { await control(srv.url, deck, { t: "goto", index: at(t) }); await both(`type-${t}`); }
  await control(srv.url, deck, { t: "goto", index: at("choice") }); await sleep(300); await press(pc, "p"); await pc.eval(`dispatchEvent(new Event("pointermove"))`); await sleep(200); await shot(pc, `pc-stage-${theme}`); await press(pc, "p");
  await press(pc, "?"); await shot(pc, `pc-keys-${theme}`); await pc.eval(`document.querySelector("dialog[open] button").click()`); await sleep(200);
  await pc.eval(`document.querySelector(".pc-controls [aria-haspopup=menu][aria-label=More]").click()`); await sleep(300); await shot(pc, `pc-more-${theme}`); await pc.eval(`document.querySelector("h1").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))`); await sleep(200);
  await pc.eval(`document.querySelector(".pc-endbtn").click()`); await sleep(300); await shot(pc, `pc-endask-${theme}`); await pc.eval(`[...document.querySelectorAll("dialog[open] button")].at(-1).click()`); await both("ended", true);
  await control(srv.url, deck, { t: "end", on: false }); leave(); for (const x of [pc, phone, ...rooms.map((r) => r[1])]) await x.close(); }

// Connection lost, on both screens.
{ const pc = await stillPage(chrome, 1440, 900), r = await stillPage(chrome, 1280, 720), a = await cuttable(pc), b = await cuttable(r); await pc.goto(present("daylight", `?slide=${at("dots")}`), 500); await r.goto(await link("daylight"), 500); await a(true); await b(true); await sleep(500); await shot(pc, "pc-lost"); await shot(r, "room-lost"); await pc.close(); await r.close(); }

// Long copy in both languages, and other windows.
for (const [deck, lang] of [["longen", "en"], ["longpt", "pt"]] as const) { const leave = await quietCrowd(srv.url, deck), o = { lang: lang === "pt" ? "pt-BR" : "en-US" }, pc = await stillPage(chrome, 1440, 900, o), small = await stillPage(chrome, 1280, 720, o), r = await stillPage(chrome, 1280, 720, o);
  await pc.goto(present(deck, `?slide=${at("choice")}`), 500); await small.goto(present(deck), 500); await r.goto(await link(deck, lang === "pt"), 500); await shot(r, `room-long-${lang}`); await press(pc, "h"); await shot(pc, `pc-long-${lang}`); await shot(small, `pc-long-${lang}-1280`); await shot(r, `room-long-hidden-${lang}`); await press(pc, "h"); await press(pc, "j"); await shot(r, `room-long-join-${lang}`); await press(pc, "j");
  const hand = await stillPage(chrome, 390, 844, { ...o, mobile: true }); await hand.goto(present(deck), 500); await shot(hand, `pc-long-${lang}-390`); leave(); for (const x of [pc, small, r, hand]) await x.close(); }
await chrome.close(); await srv.stop(); process.exit(0);
