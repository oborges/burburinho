// Concept D reference captures with the same content as the production fixtures, same window, same still clock.
// Usage: start the prototypes (port 4340), then: node design/tools/capture-concept.ts <outDir> [base]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Chrome } from "./chrome.ts";
import { stillPage } from "./fixture-server.ts";

const [OUT, BASE = "http://localhost:4340"] = process.argv.slice(2);
if (!OUT) { console.error("usage: node design/tools/capture-concept.ts <outDir> [base]"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const chrome = await Chrome.launch();
const shot = async (name: string, path: string, w: number, h: number, mobile = false) => {
  const p = await stillPage(chrome, w, h, { mobile });
  await p.goto(`${BASE}/concept-d/${path}`, 1500);
  await p.screenshot(join(OUT, `${name}@${w}x${h}.png`), false);
  await p.close();
};
const SLIDES = ["text", "choice", "cloud", "open", "scales", "ranking", "quiz", "board", "qa"];
for (const [theme, id] of [["paper", "daylight"], ["night", "midnight"]]) {
  for (const [i, s] of SLIDES.entries()) await shot(`present-${id}-${s}`, `?clean&still&slide=${i}&theme=${theme}#live`, 1440, 900);
  await shot(`present-${id}-choice-bars`, `?clean&still&slide=1&bars&theme=${theme}#live`, 1440, 900);
  await shot(`state-${id}-hidden`, `?clean&still&slide=1&hidden&theme=${theme}#live`, 1440, 900);
}
await shot("present-longpt-choice-bars", "?clean&still&slide=1&bars&lang=pt&long&theme=night#live", 1280, 720);
await shot("editor-daylight-choice", "?clean&still#editor", 1440, 900);
await shot("results-daylight", "?clean&still#results", 1440, 900);
await shot("phone-daylight-choice", "?clean&still&m=single#mobile", 390, 844, true);
await chrome.close();
console.log("done");
process.exit(0);
