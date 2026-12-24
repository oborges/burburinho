// How much of the stage the QR card may take before text falls below the type floor, for every stress slide that does not
// fit beside today's card (24% of the width). Input for the compact QR of Phase 6 step 6; it changes nothing.
// Usage: node design/tools/measure-qr-space.ts <out.json>   (needs a fresh `npx vite build`)
import { writeFileSync } from "node:fs";
import { STRESS } from "../fixtures/stress.ts";
import { Chrome } from "./chrome.ts";
import { quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";

const SPACE = [24, 20, 16, 12, 8, 4, 0], srv = await startFixtureServer("."), chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const out: Record<string, Record<string, number | null>> = {};
for (const deck of ["stressen", "stresspt"]) {
  const leave = await quietCrowd(srv.url, deck), pt = deck.endsWith("pt"), p = await stillPage(chrome, 1280, 720, { lang: pt ? "pt-BR" : "en-US" });
  for (const [i, slide] of STRESS.entries()) {
    await p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${i}&view=stage${pt ? "&lang=pt" : ""}`, 200);
    const tight = () => p.eval<boolean>(`!!document.querySelector("[data-tight]")`);
    if (!(await tight())) continue;
    let fits: number | null = null;
    for (const cqw of SPACE) {
      await p.eval(`(() => { let s = document.querySelector("#space") ?? document.head.appendChild(Object.assign(document.createElement("style"), { id: "space" })); s.textContent = ".present .sv { right: ${cqw}cqw !important; }"; })()`);
      await sleep(250);
      if (!(await tight())) { fits = cqw; break; }
    }
    (out[slide] ??= {})[pt ? "pt" : "en"] = fits; console.log(deck, slide, fits === null ? "does not fit at any width" : `fits when the card takes ${fits}% of the width`);
  }
  leave(); await p.close();
}
await chrome.close(); await srv.stop(); writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); process.exit(0);
