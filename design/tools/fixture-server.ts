// Runs a production build of the app against the deterministic fixtures, with a frozen clock, on localhost only.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Chrome, Page } from "./chrome.ts";

export const FIXED_NOW = Date.UTC(2027, 0, 15, 14, 0, 0);
const HERE = import.meta.dirname;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const run = (args: string[], env: NodeJS.ProcessEnv = {}) => spawn(process.execPath, args, { stdio: "ignore", env: { ...process.env, ...env } });

/** The port is fixed because the editor prints the address it runs on.
 *  `now: "real"` leaves the clock running, for recordings where time passes (quiz clocks, scores).
 *  `root` is an app checkout with a fresh `dist/` (npx vite build). */
export async function startFixtureServer(root: string, port = Number(process.env.FIXTURE_PORT ?? 4455), { workspace, password = "", now = FIXED_NOW }: { workspace?: number; password?: string; now?: number | "real" } = {}) {
  // A server left behind by an interrupted run would answer in place of this one, with old data.
  if (await fetch(`http://127.0.0.1:${port}/api/config`).then(() => true, () => false)) throw new Error(`port ${port} is taken by another server; stop it first`);
  const dir = mkdtempSync(join(tmpdir(), "bb-fixtures-"));
  await new Promise<void>((ok, no) => run([join(HERE, "../fixtures/build.ts"), dir, ...(workspace === undefined ? [] : [String(workspace)])]).once("exit", (c) => (c ? no(new Error("fixtures failed")) : ok())));
  const boot = () => run([...(now === "real" ? [] : ["--import", join(HERE, "../fixtures/frozen-clock.mjs")]), resolve(root, "src/server/index.ts")], {
    NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port), BURBURINHO_DB: join(dir, "fixtures.db"), BURBURINHO_ADMIN_PASSWORD: password,
    PUBLIC_URL: "https://burburinho.app", BB_FIXED_NOW: String(now),
  });
  let proc = boot(); const url = `http://127.0.0.1:${port}`;
  const orphan = () => proc.kill();
  for (const sig of ["SIGTERM", "SIGINT"] as const) if (!process.listenerCount(sig)) process.once(sig, () => process.exit(1)); // so that "exit" runs
  process.once("exit", orphan); // a crashed capture must not leave its server holding the port
  const ready = async () => { for (let i = 0; ; i++) { if (proc.exitCode !== null) throw new Error(`fixture server stopped; is port ${port} taken?`); if (await fetch(`${url}/api/config`).then(() => true, () => false)) break; if (i > 50) throw new Error("fixture server did not start"); await sleep(100); } }; await ready();
  const end = async () => { const gone = new Promise((r) => proc.once("exit", r)); if (proc.exitCode === null && proc.signalCode === null) { proc.kill(); await gone; } };
  return { url, dir, /** The same database in a new process. */ restart: async () => { await end(); proc = boot(); await ready(); }, stop: async () => { process.off("exit", orphan); await end(); rmSync(dir, { recursive: true, force: true }); } };
}

/** Sends presenter messages on a short-lived socket (the frozen clock never refills the per-socket rate limit). */
export async function control(url: string, deck: string, ...msgs: object[]) {
  const w = new WebSocket(url.replace("http", "ws") + "/ws");
  await new Promise((r, j) => { w.addEventListener("open", r, { once: true }); w.addEventListener("error", j, { once: true }); });
  w.send(JSON.stringify({ t: "hello-presenter", presentationId: `fx-${deck}` }));
  for (const m of msgs) w.send(JSON.stringify(m));
  await sleep(250);
  w.close();
}
/** The 22 people of Concept D's room of 148 who joined but have not answered. */
export async function quietCrowd(url: string, deck: string, slug = `fx${deck}`) {
  const ws: WebSocket[] = [];
  for (let i = 126; i < 148; i++) {
    const w = new WebSocket(url.replace("http", "ws") + "/ws");
    await new Promise((r) => w.addEventListener("open", r, { once: true }));
    w.send(JSON.stringify({ t: "hello-audience", slug, deviceId: `fx-device-${i}` }));
    ws.push(w);
  }
  await sleep(300);
  return () => ws.forEach((w) => w.close());
}

/** A page whose clock, time zone, language, motion and caret are fixed. */
export async function stillPage(chrome: Chrome, w: number, h: number, { mobile = false, device = "fx-device-140", lang = "en-US" } = {}) {
  const p = await chrome.page();
  await p.viewport(w, h, mobile);
  await p.reducedMotion(true);
  await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); // background tabs stop rendering otherwise
  await p.cmd("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await p.cmd("Emulation.setLocaleOverride", { locale: lang });
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `
    (() => { const R = Date; globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(${FIXED_NOW}); } static now() { return ${FIXED_NOW}; } };
      try { localStorage.setItem("burburinho-device", ${JSON.stringify(device)}); } catch {}
      addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{transition:none!important;animation-duration:0s!important;animation-delay:0s!important;caret-color:transparent!important}"; document.head.append(s); }); })()` });
  return p;
}
