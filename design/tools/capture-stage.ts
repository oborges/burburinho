// Deterministic captures of every stage, editor, results and phone state (IMPLEMENTATION-PLAN.md §8).
// Usage: node design/tools/capture-stage.ts <outDir> [appRoot=.]     appRoot needs a fresh `npx vite build`
//        ONLY=<regex> limits screens by name; AUDIT_ONLY=1 skips the PNGs and only runs the text audit.
// Two runs of the same build match: byte for byte, or within 1/255 per colour channel where the GPU rounds blends.
// Compare with: node design/tools/pngdiff.ts <a> <b>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chrome, type Page } from "./chrome.ts";
import { control, quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { TYPES } from "./stage-types.ts";
import { auditStage, type Audit } from "../system/audit/stage-audit.ts";

const [OUT, ROOT = "."] = process.argv.slice(2);
if (!OUT) { console.error("usage: node design/tools/capture-stage.ts <outDir> [appRoot]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const AUDIT_ONLY = !!process.env.AUDIT_ONLY;
const THEMES = ["daylight", "midnight", "meadow", "ember"], LONG = ["longen", "longpt", "newdaylight"];
const SIZES: [number, number][] = [[1920, 1080], [1440, 900], [1280, 720], [1280, 800]];
const at = (t: string) => TYPES.indexOf(t);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const srv = await startFixtureServer(ROOT), chrome = await Chrome.launch();
const audits: Record<string, Audit | null> = {};
let n = 0;
async function shot(p: Page, name: string, w: number, h: number, opt: { stage?: string; full?: boolean; png?: boolean } = {}) {
  const id = `${name}@${w}x${h}`;
  if (ONLY && !ONLY.test(id)) return;
  await p.eval(`document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0)))).then(() => new Promise((r) => setTimeout(() => r(1), 40)))`);
  if (opt.stage) audits[id] = await p.eval(`(${auditStage.toString()})(${JSON.stringify(opt.stage)})`);
  if (opt.png !== false && !AUDIT_ONLY) { await p.screenshot(join(OUT, `${id}.png`), opt.full ?? false); n++; }
}
const any = (re: string) => !ONLY || ONLY.source.includes(re) || new RegExp(re).test(ONLY.source);
const PRESENT = ".present";

if (any("present|long|state")) {
  for (const deck of [...THEMES, ...LONG]) {
    const leave = await quietCrowd(srv.url, deck);
    for (const [w, h] of SIZES) {
      const p = await stillPage(chrome, w, h);
      for (const t of TYPES) {
        await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${at(t)}&view=stage`, 250);
        // PNGs: every type in every theme at 1440×900; the main states at the other sizes. The audit covers everything.
        const png = LONG.includes(deck) ? (w === 1280 && h === 720) || (t === "choice" && w === 1920) : w === 1440 || (["choice", "text", "quiz"].includes(t) && ["daylight", "midnight"].includes(deck));
        await shot(p, `present-${deck}-${t}`, w, h, { stage: PRESENT, png });
      }
      await p.close();
    }
    leave();
  }
}
if (any("state")) {
  for (const deck of ["daylight", "midnight"]) {
    const [w, h] = [1440, 900], leave = await quietCrowd(srv.url, deck), p = await stillPage(chrome, w, h);
    const open = (t: string) => p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${at(t)}&view=stage`, 300);
    const press = (k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true }))`).then(() => sleep(300));
    await open("choice"); await press("h"); await shot(p, `state-${deck}-hidden`, w, h, { stage: PRESENT });
    await press("c"); await press("1"); await shot(p, `state-${deck}-hidden-closed-countdown`, w, h, { stage: PRESENT });
    await press("h"); await press("c"); await press("0"); await press("i"); await shot(p, `state-${deck}-noqr`, w, h, { stage: PRESENT });
    await press("n"); await shot(p, `state-${deck}-notes`, w, h); await press("n"); await press("?"); await shot(p, `state-${deck}-help`, w, h);
    await open("quizlive"); await shot(p, `state-${deck}-quiz-lobby`, w, h, { stage: PRESENT });
    await press("ArrowRight"); await shot(p, `state-${deck}-quiz-countdown`, w, h, { stage: PRESENT });
    await sleep(3200); await shot(p, `state-${deck}-quiz-question`, w, h, { stage: PRESENT });
    await press("ArrowRight"); leave();
  }
}
if (any("editor")) {
  for (const deck of [...THEMES, ...LONG]) for (const [w, h] of SIZES) {
    const p = await stillPage(chrome, w, h);
    await p.goto(`${srv.url}/app/p/fx-${deck}/edit`, 400);
    for (const t of TYPES.slice(0, 18)) {
      await p.eval(`(() => { const e = document.querySelectorAll(".ed-rail .bb-thumb")[${at(t)}]; e.click(); e.scrollIntoView({ block: "center" }); document.activeElement?.blur(); })()`);
      await sleep(60);
      await shot(p, `editor-${deck}-${t}`, w, h, { stage: ".ed-stage", png: (t === "choice" && (w === 1440 || deck === "daylight")) || (w === 1440 && deck === "daylight" && ["text", "quiz", "maxq"].includes(t)) });
    }
    await p.close();
  }
}
if (any("results")) {
  for (const deck of ["daylight", "midnight", "longpt"]) {
    const [w, h] = [1440, 900], p = await stillPage(chrome, w, h);
    await p.goto(`${srv.url}/app/p/fx-${deck}/results?tab=questions`, 900);
    await shot(p, `results-${deck}`, w, h);
    const k = await p.eval<number>(`(() => { const all = [...document.querySelectorAll(".result-stage")]; all.forEach((e, i) => e.setAttribute("data-n", i + 1)); return all.length; })()`);
    for (let i = 1; i <= k; i++) await shot(p, `results-${deck}-${i}`, w, h, { stage: `.result-stage[data-n="${i}"]`, png: false });
  }
}
if (any("phone")) {
  for (const deck of THEMES) {
    for (const t of TYPES.slice(0, 14)) {
      if (deck !== "daylight" && deck !== "midnight" && !["choice", "scales"].includes(t)) continue;
      await control(srv.url, deck, { t: "goto", index: at(t) });
      const p = await stillPage(chrome, 390, 844, { mobile: true });
      await p.goto(`${srv.url}/fx${deck}`, 500);
      await shot(p, `phone-${deck}-${t}`, 390, 844);
      if (t === "choice") { await p.eval(`document.querySelector(".bb-answers button:nth-child(2)").click(); document.activeElement?.blur()`); await sleep(100); await shot(p, `phone-${deck}-choice-selected`, 390, 844); }
      await p.close();
    }
  }
}
await chrome.close(); await srv.stop();
writeFileSync(join(OUT, "audit.json"), JSON.stringify(audits, null, 1));
const bad = Object.entries(audits).filter(([, a]) => !a || a.findings.length);
console.log(`${n} PNGs, ${Object.keys(audits).length} stages audited, ${bad.length} with findings`);
