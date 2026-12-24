// Charts in a real browser: hidden results give nothing away, the reveal, reduced motion, pins on images of any shape,
// the previous chart choices, and what drawing costs for 10 to 5,000 synthetic people.
// Usage: node design/tools/check-dataviz.ts [outDir]
//        needs fresh builds: npx vite build && npx vite build --config design/system/vite.lab.config.ts
// The measurements are of drawing, in one headless Chrome on this machine. They are not a claim about concurrent users.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { TYPES } from "./stage-types.ts";

const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const LAB = `file://${resolve(import.meta.dirname, "../system/lab/index.html")}`, ROOMS = [10, 50, 148, 400, 1000, 5000];
const srv = await startFixtureServer("."), chrome = await Chrome.launch();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = async (name: string, fn: () => Promise<void>) => {
  try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e as Error).message.split("\n").slice(0, 10).join("\n     ")); }
};
const press = (p: Page, k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true, cancelable: true }))`).then(() => sleep(300));
const at = (t: string) => TYPES.indexOf(t);
const lab = async (query = "", motion = true) => { const p = await chrome.page(); await p.viewport(1920, 1080); await p.reducedMotion(!motion); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.goto(`${LAB}?bare${query}`, 300); return p; };
const set = (p: Page, s: object) => p.eval(`window.lab.set(${JSON.stringify(s)})`);
const body = (p: Page) => p.eval<string>(`document.querySelector(".sv-body").innerHTML`);
/** The projector has shown these dots before, so React keeps them in another order. The picture is the set of them. */
const sorted = (html: string) => html.split(/(?=<i )|(?<=<\/i>)/).sort();
const projector = async (deck: string) => `${srv.url}/app/projector#${(await fetch(`${srv.url}/api/presentations/fx-${deck}/projector`, { method: "POST" }).then((r) => r.json())).token}`;

// ---------------------------------------------------------------- hidden results

await check("hidden: two opposite results with the same total are the same picture, on the presenter's window and the projector", async () => {
  const leave = await quietCrowd(srv.url, "daylight"), presenter = await stillPage(chrome, 1280, 720), screen = await stillPage(chrome, 1280, 720), seen: string[] = [];
  await screen.goto(await projector("daylight"), 400);
  for (const t of ["dots", "dotsb"]) {
    await presenter.goto(`${srv.url}/app/p/fx-daylight/present?slide=${at(t)}&view=stage`, 400); await press(presenter, "h");
    await presenter.goto(`${srv.url}/app/p/fx-daylight/present?slide=${at(t)}&view=stage`, 400);
    seen.push(await body(presenter), await body(screen)); await press(presenter, "h");
  }
  assert.equal(seen[0], seen[2], "presenter"); assert.equal(seen[1], seen[3], "projector"); { const [a, b] = [sorted(seen[0]), sorted(seen[1])], x = a.findIndex((v, i) => v !== b[i]); assert.equal(a[x], b[x], "presenter and projector"); } assert.match(seen[0], /126/); assert.doesNotMatch(seen[0], /%<|votes|data-\d\)"? ?(stroke|fill)/);
  leave(); await presenter.close(); await screen.close();
});
for (const chart of ["dots", "bars", "donut"]) await check(`hidden ${chart}: votes arriving one by one never depend on what was chosen`, async () => {
  const run = async (spread: number) => { const p = await lab(), frames: string[] = []; await set(p, { n: 60, chart, waiting: false, spread }); for (let a = 1; a <= 40; a += 3) { await set(p, { answered: a }); frames.push(await body(p)); } await p.close(); return frames; };
  const [a, b, c] = [await run(0), await run(1), await run(2)]; assert.deepEqual(a, b); assert.deepEqual(a, c);
});
await check("hidden: no slide type shows a result, an answer or a colour from the answers", async () => {
  const p = await lab();
  for (const type of ["multiple_choice", "word_cloud", "open_ended", "scales", "ranking", "qa", "guess_number", "hundred_points", "grid_2x2", "pin_on_image", "quiz_choice", "quiz_text"]) {
    const seen: string[] = [];
    for (const spread of [0, 1]) { await set(p, { type: "text" }); await set(p, { type, spread, n: 148, answered: 126, shown: false }); seen.push(await body(p)); }
    assert.equal(seen[0], seen[1], type);
    const text = await p.eval<string>(`document.querySelector(".sv-body").textContent`); assert.match(text, /126/, type); assert.doesNotMatch(text, /%|median|average|São Paulo|data quality|agree|upvote/i, type);
  }
  await p.close();
});

// ---------------------------------------------------------------- arrival and reveal

const spots = `Object.fromEntries([...document.querySelectorAll(".bb-dotfield i:not(.is-seat)")].map((e, i) => { const r = e.getBoundingClientRect(); return [i, [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]]; }))`;
await check("arrival: dots already on the stage stay where they are, hidden and shown", async () => {
  for (const shown of [false, true]) {
    const p = await lab(); await set(p, { n: 148, waiting: false, shown, answered: 60 }); await sleep(900);
    const before = await p.eval(spots); await set(p, { answered: 63 }); await sleep(700); const after = await p.eval(spots);
    assert.equal(Object.keys(after).length, 63); for (const i of Object.keys(before)) assert.deepEqual(after[i], before[i], `dot ${i}, shown=${shown}`);
    await p.close();
  }
});
await check("reveal: numbers are right at once, dots travel and stop, and the count of dots never changes", async () => {
  const p = await lab(); await set(p, { n: 148, waiting: false, answered: 126 }); await sleep(800);
  const n = await p.eval(`document.querySelectorAll(".bb-dotfield i:not(.is-seat)").length`), from = await p.eval(spots);
  await set(p, { shown: true });
  const told = await p.eval<string>(`document.querySelector(".bb-vh").textContent`); assert.match(told, /%/);
  const shares = await p.eval<number[]>(`[...document.querySelectorAll(".bb-key-num b")].map((b) => parseInt(b.textContent))`); assert.equal(shares.reduce((a, b) => a + b, 0), 100);
  await sleep(350); const mid = await p.eval(spots); if (out) await p.screenshot(join(out, "reveal-350ms.png"), false);
  await sleep(250); if (out) await p.screenshot(join(out, "reveal-600ms.png"), false);
  await sleep(1400); const end = await p.eval(spots); await sleep(300); assert.deepEqual(await p.eval(spots), end, "stable"); assert.notDeepEqual(mid, from); assert.notDeepEqual(mid, end);
  assert.equal(await p.eval(`document.querySelectorAll(".bb-dotfield i").length`), n);
  await set(p, { shown: false }); await sleep(900); assert.equal(await p.eval(`document.querySelectorAll(".bb-key-num b").length`), 0, "hiding takes the numbers away"); await p.close();
});
await check("switching the chart on an open slide gives the same picture as opening it that way", async () => {
  const base = { n: 148, answered: 126, shown: true, waiting: false }, kinds = ["dots", "bars", "donut"].flatMap((chart) => [false, true].map((multiple) => ({ chart, multiple })));
  const picture = (p: Page) => p.eval<string>(`JSON.stringify([...document.querySelectorAll(".bb-dotfield > i, .bb-key li, .bb-key-num, .bb-ring")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).sort())`);
  const fresh: string[] = []; for (const k of kinds) { const p = await lab("", false); await set(p, { ...base, ...k }); await sleep(250); fresh.push(await picture(p)); await p.close(); }
  const p = await lab("", false);
  for (const [i] of kinds.entries()) for (const [j, to] of kinds.entries()) if (i !== j) { await set(p, { ...base, ...kinds[i] }); await sleep(120); await set(p, { ...base, ...to }); await sleep(200); assert.equal(await picture(p), fresh[j], `${JSON.stringify(kinds[i])} to ${JSON.stringify(to)}`); }
  await p.close();
});
await check("reduced motion: the same states, with nothing travelling", async () => {
  const p = await lab("", false); await set(p, { n: 148, waiting: false, answered: 126 }); await sleep(100); await set(p, { shown: true }); await sleep(60);
  const a = await p.eval(spots); await sleep(700); assert.deepEqual(await p.eval(spots), a);
  assert.equal(await p.eval(`document.getAnimations().filter((x) => x.effect.getTiming().duration + x.effect.getTiming().delay > 20).length`), 0); await p.close();
});

// ---------------------------------------------------------------- saved charts

await check("a saved chart choice is drawn as saved; a slide without one is still bars", async () => {
  const p = await stillPage(chrome, 1280, 720);
  for (const [t, cls] of [["choice", "is-bars"], ["donut", "is-donut"], ["dots", "is-dots"]]) { await p.goto(`${srv.url}/app/p/fx-daylight/present?slide=${at(t)}&view=stage`, 300); assert.ok(await p.eval(`!!document.querySelector(".bb-choice.${cls}")`), t); }
  await p.close();
});

// ---------------------------------------------------------------- pins

await check("pins sit on the spot people touched, whatever the shape of the image and of the window", async () => {
  const report: string[] = [];
  for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [2560, 1080]]) {
    const p = await stillPage(chrome, w, h);
    for (const t of ["pin", "tall", "wide", "square"]) for (const join of [true, false]) {
      await p.goto(`${srv.url}/app/p/fx-daylight/present?slide=${at(t)}&view=stage`, 350); if (!join) await press(p, "i");
      const r = await p.eval(`(() => { const img = document.querySelector(".bb-pins img"), i = img.getBoundingClientRect(), s = document.querySelector(".bb-pins svg").getBoundingClientRect(), b = document.querySelector(".bb-pins-box").getBoundingClientRect();
        const m = document.querySelector(".bb-pins svg").getScreenCTM(), pins = [...document.querySelectorAll(".bb-pins-marks path")].flatMap((e) => [...e.getAttribute("d").matchAll(/M([\\d.]+) ([\\d.]+)h0/g)].map((x) => [(m.a * x[1] + m.e - i.x) / i.width, (m.d * x[2] + m.f - i.y) / i.height, +x[1], +x[2]]));
        return { natural: img.naturalWidth / img.naturalHeight, drawn: i.width / i.height, off: Math.max(...["x", "y", "width", "height"].map((k) => Math.abs(i[k] - s[k]))), err: Math.max(...pins.map(([x, y, a, b]) => Math.max(Math.abs(x - a) * i.width, Math.abs(y - b) * i.height))), pins: pins.length, inside: i.x >= b.x - 1 && i.y >= b.y - 1 && i.right <= b.right + 1 && i.bottom <= b.bottom + 1, fills: Math.min(b.width - i.width, b.height - i.height) < 2 }; })()`);
      assert.ok(Math.abs(r.natural / r.drawn - 1) < 0.01, `${t} ${w}: stretched`); assert.ok(r.off < 0.6 && r.err < 0.6 && r.inside && r.fills, `${t} ${w}×${h}: ${JSON.stringify(r)}`); assert.equal(r.pins, t === "pin" ? 60 : 5); report.push(`${t} ${w}`);
      if (!join) await press(p, "i");
    }
    await p.close();
  }
});

// ---------------------------------------------------------------- what drawing costs

type Row = { type: string; n: number; elements: number; first: number; update: number; worst: number; reveal?: { fps: number; longest: number; /** When the longest frame began, in ms after the reveal. */ at: number; /** Our own work: building the new picture. */ script: number; /** What the browser blames on this page (long animation frames over 50 ms). Empty: the page was idle and the frame was lost outside it. */ page: string[] } };
const rows: Row[] = [];
await check("drawing 10 to 5,000 people: few elements, quick updates, smooth reveal", async () => {
  const p = await lab();
  await p.eval(`window.cost = (s) => { const t = performance.now(); window.lab.set(s); document.body.offsetHeight; return performance.now() - t; }`);
  for (const type of ["multiple_choice", "word_cloud", "open_ended", "scales", "ranking", "qa", "guess_number", "hundred_points", "grid_2x2", "pin_on_image", "quiz_choice", "quiz_text"]) for (const n of ROOMS) {
    const most = Math.round(n * 0.85);
    await set(p, { type: "text", answered: 0, shown: false, waiting: false }); await set(p, { type, n, answered: 1, shown: true }); await set(p, { type: "text" }); // warm up the data
    const first = await p.eval<number>(`window.cost(${JSON.stringify({ type, n, answered: Math.round(most / 2), shown: true })})`); await sleep(200);
    const ups = await p.eval<number[]>(`(async () => { const t = []; for (let k = 1; k <= 20; k++) { t.push(window.cost({ answered: ${Math.round(most / 2)} + Math.round(${most - Math.round(most / 2)} * k / 20) })); await new Promise(requestAnimationFrame); } return t; })()`);
    const row: Row = { type, n, elements: await p.eval(`document.querySelectorAll(".sv-body *").length`), first, update: [...ups].sort((a, b) => a - b)[10], worst: Math.max(...ups) };
    if (type === "multiple_choice") {
      await set(p, { shown: false }); await sleep(1200);
      const r = await p.eval<{ t: number[]; script: number; page: string[] }>(`new Promise((done) => { const page = [], seen = new PerformanceObserver((l) => { for (const e of l.getEntries()) page.push(Math.round(e.duration) + " ms, " + Math.round(e.duration - (e.renderStart ? e.startTime + e.duration - e.renderStart : 0)) + " of it before drawing, " + Math.round(e.startTime - t[0]) + " ms in"); }); seen.observe({ type: "long-animation-frame" });
        const t = [performance.now()]; window.lab.set({ shown: true }); const script = performance.now() - t[0]; const go = () => { t.push(performance.now()); t.at(-1) - t[0] < 1500 ? requestAnimationFrame(go) : setTimeout(() => { seen.disconnect(); done({ t, script, page }); }, 100); }; requestAnimationFrame(go); })`);
      const f = r.t, d = f.slice(1).map((x, i) => x - f[i]), longest = Math.max(...d);
      row.reveal = { fps: Math.round((d.length / (f.at(-1)! - f[0])) * 1000), longest: Math.round(longest), at: Math.round(f[d.indexOf(longest)] - f[0]), script: Math.round(r.script), page: r.page };
    }
    rows.push(row);
  }
  await p.close();
  const r1 = (x: number) => x.toFixed(1);
  console.log("     type              people  elements  first ms  update ms (median / worst)  reveal");
  for (const r of rows) console.log(`     ${r.type.padEnd(16)} ${String(r.n).padStart(6)}  ${String(r.elements).padStart(8)}  ${r1(r.first).padStart(8)}  ${r1(r.update).padStart(8)} / ${r1(r.worst).padEnd(6)}         ${r.reveal ? `${r.reveal.fps} fps, longest frame ${r.reveal.longest} ms, our work ${r.reveal.script} ms` : ""}`);
  for (const r of rows) { assert.ok(r.elements <= 520, `${r.type} ${r.n}: ${r.elements} elements`); assert.ok(r.update < (r.type === "word_cloud" ? 30 : 16) /* words are measured again when counts change */, `${r.type} ${r.n}: ${r.update} ms per update`); if (r.reveal) assert.ok(r.reveal.fps >= 50 && r.reveal.longest < 60, `${r.n}: ${JSON.stringify(r.reveal)}`); }
  for (const type of new Set(rows.map((r) => r.type))) { const of = rows.filter((r) => r.type === type), big = of.at(-1)!, mid = of.find((r) => r.n === 400)!; assert.ok(big.elements <= mid.elements * 1.6 + 40, `${type}: elements grow with the room (${mid.elements} to ${big.elements})`); }
});
if (out) writeFileSync(join(out, "performance.json"), JSON.stringify(rows, null, 1));

await chrome.close(); await srv.stop();
console.log(failed ? `${failed} chart checks failed` : "all chart checks passed"); process.exit(failed ? 1 : 0);
