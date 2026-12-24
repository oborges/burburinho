// Every state of the participant's page in every combination that matters, in Chrome with an emulated phone screen.
// Usage: node design/tools/phone-pictures.ts <dir> [set,set] ; checks each screen with phone-audit.js as it goes.
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { stillPage } from "./fixture-server.ts";
import { STATES, phoneRoom } from "./phone-driver.ts";
import type { State } from "./phone-states.ts";

const ROOT = resolve(import.meta.dirname, "../.."), AUDIT = readFileSync(join(import.meta.dirname, "phone-audit.js"), "utf8");
export type Set_ = { id: string; deck: string; /** Shown in another theme than the deck was made in. */ theme?: string; w: number; h: number; lang: "en" | "pt" };
export const SETS: Set_[] = [
  { id: "paper-390-en", deck: "daylight", w: 390, h: 844, lang: "en" },
  { id: "night-390-en", deck: "midnight", w: 390, h: 844, lang: "en" },
  { id: "paper-390-pt", deck: "longpt", theme: "daylight", w: 390, h: 844, lang: "pt" },
  { id: "night-320-pt-long", deck: "longpt", w: 320, h: 568, lang: "pt" },
  { id: "paper-320-en-long", deck: "longen", w: 320, h: 568, lang: "en" },
  { id: "paper-360-en", deck: "daylight", w: 360, h: 740, lang: "en" },
  { id: "night-430-pt-long", deck: "longpt", w: 430, h: 932, lang: "pt" },
  { id: "paper-430-en", deck: "daylight", w: 430, h: 932, lang: "en" },
  { id: "meadow-390-en", deck: "meadow", w: 390, h: 844, lang: "en" },
  { id: "ember-390-en", deck: "ember", w: 390, h: 844, lang: "en" },
];

export async function phone(chrome: Chrome, st: State, s: Pick<Set_, "w" | "h" | "lang">) {
  const device = st.fresh ? "fx-new-phone" : "fx-device-140";
  if (st.group !== "quiz") return stillPage(chrome, s.w, s.h, { mobile: true, device, lang: s.lang === "pt" ? "pt-BR" : "en-US" });
  const p = await chrome.page(); await p.viewport(s.w, s.h, true); await p.reducedMotion(true); // a quiz needs a running clock
  await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("burburinho-device", "${device}")` });
  return p;
}

/** Takes the pictures and returns what the audit found, with the states that could not be reached. */
export async function pictures(dir: string, sets = SETS, states = STATES, workers = 4) {
  const jobs = sets.flatMap((set) => states.map((st) => ({ set, st }))), found: string[] = []; let done = 0;
  await Promise.all(Array.from({ length: workers }, async (_, k) => {
    const chrome = await Chrome.launch();
    for (let job; (job = jobs.shift()); done++) {
      const { set, st } = job, where = `${set.id} ${st.id}`, room = await phoneRoom(ROOT, set.deck, 4460 + k, st.group === "quiz" ? "real" : undefined), p = await phone(chrome, st, set);
      try {
        if (set.theme) await room.put({ theme: set.theme });
        await room.reach(p, st, (u) => p.goto(u, 250), set.lang); await new Promise((r) => setTimeout(r, 200));
        mkdirSync(join(dir, set.id), { recursive: true }); await p.screenshot(join(dir, set.id, `${st.id}.png`), false);
        for (const b of await p.eval<string[]>(AUDIT)) found.push(`${where}: ${b}`);
        const tall = await p.eval<number>("document.documentElement.scrollHeight"); // as tall as the page, so the bar at the bottom stands at the end and covers nothing
        if (tall > set.h + 1) { await p.viewport(set.w, tall, true); await new Promise((r) => setTimeout(r, 150)); await p.screenshot(join(dir, set.id, `${st.id}~full.png`), true); }
      } catch (e) { found.push(`${where}: ${String(e).slice(0, 200)}`); }
      await p.close(); await room.stop();
    }
    await chrome.close();
  }));
  return { done, found };
}

if (import.meta.main) {
  const [dir, only, ids] = process.argv.slice(2);
  const { done, found } = await pictures(resolve(dir), only ? SETS.filter((s) => only.split(",").includes(s.id)) : SETS, ids ? STATES.filter((s) => ids.split(",").includes(s.id)) : STATES);
  for (const f of found) console.log(f); console.log(`${done} screens, ${found.length} findings`); process.exit(found.length ? 1 : 0);
}
