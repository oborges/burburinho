// Captures of every slide type for the step 4 gallery: populated, empty, hidden and quiz phases, in four themes.
// Usage: node design/tools/capture-dataviz.ts <outDir> [appRoot=.]     appRoot needs a fresh `npx vite build`
//        ONLY=<regex> limits by name, for example ONLY='paper-dots@1280'. Names: <theme>-<slide>[-empty|-hidden]@<w>x<h>
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Chrome } from "./chrome.ts";
import { quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { TYPES } from "./stage-types.ts";

const [OUT, ROOT = "."] = process.argv.slice(2);
if (!OUT) { console.error("usage: node design/tools/capture-dataviz.ts <outDir> [appRoot]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : /./;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DECKS = { paper: "daylight", night: "midnight", meadow: "meadow", ember: "ember", pt: "longpt" } as const;
const SOME = ["dots", "cloud", "scales", "qa", "grid", "quiz", "board"]; // Meadow and Ember are represented, not repeated
type Job = { name: string; deck: string; type: string; state: "" | "hidden" };
const jobs: Job[] = [];
for (const [theme, deck] of Object.entries(DECKS)) for (const type of TYPES.filter((t) => t !== "dotsb" && t !== "quizlive")) {
  if (["meadow", "ember"].includes(theme) && !SOME.includes(type)) continue;
  jobs.push({ name: `${theme}-${type}`, deck, type, state: "" });
  if (["paper", "night"].includes(theme)) jobs.push({ name: `${theme}-${type}-empty`, deck: `new${deck}`, type, state: "" });
  if (theme === "paper" && ["dots", "choice", "donut", "cloud"].includes(type)) jobs.push({ name: `${theme}-${type}-hidden`, deck, type, state: "hidden" });
}
const srv = await startFixtureServer(ROOT), chrome = await Chrome.launch();
let n = 0;
for (const deck of [...new Set(jobs.map((j) => j.deck))]) {
  const mine = jobs.filter((j) => j.deck === deck), leave = await quietCrowd(srv.url, deck);
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const todo = mine.filter((j) => ONLY.test(`${j.name}@${w}x${h}`)); if (!todo.length) continue;
    const p = await stillPage(chrome, w, h, { lang: deck === "longpt" ? "pt-BR" : "en-US" });
    const press = (k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`).then(() => sleep(300));
    for (const j of todo) {
      await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${TYPES.indexOf(j.type)}&view=stage${deck === "longpt" ? "&lang=pt" : ""}`, 300);
      await p.eval(`(() => { const s = document.createElement("style"); s.textContent = ".pc-dock{visibility:hidden}"; document.head.append(s); })()`);
      if (j.state) await press("h");
      await p.eval(`Promise.all([...document.images].map((i) => i.decode().catch(() => 0))).then(() => new Promise((r) => setTimeout(() => r(1), 60)))`);
      await p.screenshot(join(OUT, `${j.name}@${w}x${h}.png`), false); n++;
      if (j.state) await press("h");
    }
    if (deck === "daylight" && ONLY.test(`paper-quizlive@${w}x${h}`)) {
      await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${TYPES.indexOf("quizlive")}&view=stage`, 300);
      await p.screenshot(join(OUT, `paper-quizlive-lobby@${w}x${h}.png`), false);
      await press("ArrowRight"); await sleep(3300); await p.screenshot(join(OUT, `paper-quizlive-question@${w}x${h}.png`), false); await press("ArrowRight"); n += 2;
    }
    await p.close();
  }
  leave();
}
await chrome.close(); await srv.stop();
console.log(`${n} PNGs in ${OUT}`);
