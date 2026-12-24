// Captures the art-direction prototypes with headless Chrome over CDP (no extra deps).
// Usage: start the prototype server (npx vite --config design/prototypes/vite.config.ts), then
//   node design/prototypes/capture.ts [outDir=design/screenshots/prototypes]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = process.argv[2] ?? "design/screenshots/prototypes";
const BASE = "http://127.0.0.1:4340";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), "burb-proto-"));
const port = 9334;
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
let ver: any;
for (let i = 0; i < 50 && !ver; i++) { await sleep(200); ver = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null); }
if (!ver) throw new Error("Chrome did not start");
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map<number, (m: any) => void>();
ws.addEventListener("message", (e) => { const m = JSON.parse(String(e.data)); if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); } });
const cmd = (method: string, params: any = {}, sessionId?: string): Promise<any> => new Promise((res, rej) => {
  const id = ++seq; pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

async function page() {
  const { browserContextId } = await cmd("Target.createBrowserContext");
  const { targetId } = await cmd("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await cmd("Target.attachToTarget", { targetId, flatten: true });
  await cmd("Page.enable", {}, sessionId);
  return sessionId as string;
}
async function size(s: string, w: number, h: number, mobile: boolean) {
  await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }, s);
}
async function go(s: string, url: string, settle = 1600) {
  await cmd("Page.navigate", { url: "about:blank" }, s);
  await cmd("Page.navigate", { url }, s);
  await sleep(settle);
  await cmd("Runtime.evaluate", { expression: "document.fonts.ready", awaitPromise: true }, s);
  await sleep(200);
}
async function js(s: string, expression: string) {
  const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
const files: string[] = [];
async function shot(s: string, name: string, full = false) {
  const p: any = { format: "png" };
  if (full) { const h = await js(s, "document.documentElement.scrollHeight"); const w = await js(s, "innerWidth"); p.clip = { x: 0, y: 0, width: w, height: h, scale: 1 }; p.captureBeyondViewport = true; }
  const { data } = await cmd("Page.captureScreenshot", p, s);
  writeFileSync(join(OUT, name), Buffer.from(data, "base64"));
  files.push(name); console.log("  " + name);
}

const SCREENS = [["01", "workspace"], ["02", "editor"], ["03", "live"], ["04", "mobile"]] as const;
const DESKTOP = [[1920, 1080], [1440, 900], [1280, 800]] as const;
const PHONES = [[390, 844], [375, 812]] as const;
const VOTE: Record<string, [string, string]> = {
  a: [".v-opts label", ".v-bar .btn.primary"],
  b: [".ph-list button", ".ph-foot .b.primary"],
  c: [".tiles button", ".ph-foot .btn"],
};

const s = await page();
try {
  for (const c of ["a", "b", "c"]) {
    console.log(`concept ${c}`);
    for (const [n, screen] of SCREENS) {
      if (screen === "mobile") {
        for (const [w, h] of PHONES) {
          await size(s, w, h, true);
          await go(s, `${BASE}/concept-${c}/?still#mobile`);
          await shot(s, `${c}-${n}-${screen}@${w}x${h}.png`);
        }
        // the answered state at 390
        await size(s, 390, 844, true);
        await go(s, `${BASE}/concept-${c}/?still#mobile`);
        await js(s, `document.querySelector(${JSON.stringify(VOTE[c][0])}).click()`); await sleep(300);
        await js(s, `document.querySelector(${JSON.stringify(VOTE[c][1])}).click()`); await sleep(900);
        await shot(s, `${c}-04b-mobile-answered@390x844.png`);
        continue;
      }
      for (const [w, h] of DESKTOP) {
        await size(s, w, h, false);
        await go(s, `${BASE}/concept-${c}/?still#${screen}`);
        await shot(s, `${c}-${n}-${screen}@${w}x${h}.png`);
      }
      // responsive checks for the tool screens
      if (screen !== "live") {
        await size(s, 390, 844, true);
        await go(s, `${BASE}/concept-${c}/?still#${screen}`);
        await shot(s, `${c}-${n}-${screen}-narrow@390x844.png`, true);
      }
      if (screen === "workspace") {
        await size(s, 1440, 900, false);
        await go(s, `${BASE}/concept-${c}/?still#workspace`);
        await shot(s, `${c}-01-workspace-fullpage@1440.png`, true);
      }
    }
    // live while the votes are still arriving (animation running)
    await size(s, 1440, 900, false);
    await go(s, `${BASE}/concept-${c}/#live`, 3200);
    await shot(s, `${c}-03b-live-arriving@1440x900.png`);
  }
  // ---------- Concept D ----------
  console.log("concept d");
  const D = `${BASE}/concept-d/`;
  const dshot = async (w: number, h: number, q: string, screen: string, name: string, full = false, mobile = false, settle = 1600) => {
    await size(s, w, h, mobile); await go(s, `${D}?${q}#${screen}`, settle); await shot(s, name, full);
  };
  await dshot(1440, 900, "still", "brand", "d-00-brand@1440.png", true);
  for (const [w, h] of DESKTOP) await dshot(w, h, "still", "workspace", `d-01-workspace@${w}x${h}.png`);
  await dshot(1440, 900, "still&view=list", "workspace", "d-01b-workspace-list@1440x900.png");
  await dshot(1440, 900, "still&nolive", "workspace", "d-01c-workspace-no-live-session@1440x900.png");
  await dshot(1440, 900, "still&q=budget%20review", "workspace", "d-01d-workspace-search-empty@1440x900.png");
  await dshot(1440, 900, "still&empty", "workspace", "d-01e-workspace-first-run@1440x900.png");
  await dshot(1440, 900, "still&lang=pt", "workspace", "d-01f-workspace-pt@1440x900.png");
  await dshot(390, 844, "still", "workspace", "d-01-workspace-narrow@390x844.png", true, true);
  for (const [w, h] of DESKTOP) await dshot(w, h, "still", "editor", `d-02-editor@${w}x${h}.png`);
  await dshot(1280, 800, "still&phone&sel", "editor", "d-02b-editor-phone-preview-selected-answer@1280x800.png");
  await dshot(1440, 900, "still&advanced&theme=night", "editor", "d-02c-editor-advanced@1440x900.png");
  await dshot(1440, 900, "still&lang=pt&long", "editor", "d-02d-editor-pt-long@1440x900.png");
  await dshot(390, 844, "still", "editor", "d-02-editor-narrow@390x844.png", true, true);
  for (const [w, h] of DESKTOP) await dshot(w, h, "still&clean", "live", `d-03-live@${w}x${h}.png`);
  const SLIDES = ["waiting-room", "choice", "word-cloud", "open-ended", "scales", "ranking", "quiz-result", "leaderboard", "qa"];
  for (let i = 0; i < SLIDES.length; i++) await dshot(1920, 1080, `still&clean&slide=${i}`, "live", `d-03-slide-${i + 1}-${SLIDES[i]}@1920x1080.png`);
  for (const n of [10, 50, 148, 400, 1000, 5000]) await dshot(1440, 900, `still&clean&n=${n}`, "live", `d-03-audience-${n}@1440x900.png`);
  await dshot(1440, 900, "still&clean&hidden", "live", "d-03-hidden-pool@1440x900.png");
  await dshot(1440, 900, "still&clean&bars", "live", "d-03-bars@1440x900.png");
  await dshot(1440, 900, "still&clean&theme=night", "live", "d-03-night@1440x900.png");
  await dshot(1440, 900, "still&clean&theme=night&bars&n=1000", "live", "d-03-night-bars-1000@1440x900.png");
  await dshot(1440, 900, "still&clean&join", "live", "d-03-join-code-big@1440x900.png");
  await dshot(1440, 900, "still&clean&lang=pt&long", "live", "d-03-pt-long@1440x900.png");
  await dshot(1440, 900, "still&clean&lang=pt&long&slide=8", "live", "d-03-pt-long-qa@1440x900.png");
  await dshot(1440, 900, "still", "live", "d-03-with-presenter-dock@1440x900.png");
  await dshot(1440, 900, "clean&slide=0", "live", "d-03b-waiting-room-arriving@1440x900.png", false, false, 3000);
  await dshot(1440, 900, "clean", "live", "d-03b-votes-arriving@1440x900.png", false, false, 2600);
  await dshot(1440, 900, "clean&hidden&n=400", "live", "d-03b-hidden-pool-filling-400@1440x900.png", false, false, 3200);
  for (const [w, h] of [[1440, 900], [1280, 800]] as const) await dshot(w, h, "still", "presenter", `d-03c-presenter-console@${w}x${h}.png`);
  await dshot(1440, 900, "still&hidden", "presenter", "d-03c-presenter-console-results-hidden@1440x900.png");
  const STATES = ["join", "waiting", "single", "multi", "sent", "cloud", "cloudsent", "quiz", "quizlocked", "reconnect"];
  for (const m of STATES) await dshot(390, 844, `still&embed&m=${m}`, "mobile", `d-04-phone-${m}@390x844.png`, false, true);
  for (const m of ["single", "sent"]) await dshot(375, 812, `still&embed&m=${m}`, "mobile", `d-04-phone-${m}@375x812.png`, false, true);
  for (const m of ["join", "single", "sent"]) await dshot(390, 844, `still&embed&lang=pt&long&m=${m}`, "mobile", `d-04-phone-pt-long-${m}@390x844.png`, false, true);
  await dshot(1440, 900, "still", "phones", "d-04-all-phone-states@1440.png", true, false, 4000);
  await dshot(1440, 900, "still", "results", "d-05-results@1440.png", true);
  await dshot(390, 844, "still", "results", "d-05-results-narrow@390x844.png", true, true);

  await size(s, 1440, 900, false);
  await go(s, `${BASE}/concept-b/?still&wing#live`);
  await shot(s, `b-03c-live-presenter-console@1440x900.png`);
  await size(s, 1600, 1000, false);
  await go(s, `${BASE}/?c=all&s=live&still`, 3500);
  await shot(s, `compare-live@1600x1000.png`);
  await go(s, `${BASE}/?c=all&s=mobile&still`, 3500);
  await shot(s, `compare-mobile@1600x1000.png`);
  await go(s, `${BASE}/?c=all&s=workspace&still`, 3500);
  await shot(s, `compare-workspace@1600x1000.png`);
  await go(s, `${BASE}/?c=all&s=editor&still`, 3500);
  await shot(s, `compare-editor@1600x1000.png`);
} finally {
  ws.close(); chrome.kill();
  await sleep(600);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
}
console.log(`${files.length} screenshots in ${OUT}`);
