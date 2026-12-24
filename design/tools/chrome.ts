// Headless Chrome over the DevTools protocol, with no dependencies beyond Node's own WebSocket.
// Used by rendered tests (design/system/components/*.test.ts) and by the Phase 6 before/after captures.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const CHROME_PATH = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const hasChrome = () => existsSync(CHROME_PATH);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Chrome {
  private seq = 0;
  private pending = new Map<number, (m: any) => void>();
  private listeners: ((m: any) => void)[] = [];
  private proc: ChildProcess; private ws: WebSocket; private profile: string;
  private constructor(proc: ChildProcess, ws: WebSocket, profile: string) {
    this.proc = proc; this.ws = ws; this.profile = profile;
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)!(m); this.pending.delete(m.id); } else this.listeners.forEach((l) => l(m));
    });
  }

  static async launch(port = 9300 + Math.floor(Math.random() * 500)) {
    const profile = mkdtempSync(join(tmpdir(), "bb-chrome-"));
    const proc = spawn(CHROME_PATH, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run",
      "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none", "about:blank"], { stdio: "ignore" });
    let ver: any;
    for (let i = 0; i < 75 && !ver; i++) { await sleep(200); ver = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null); }
    if (!ver) { proc.kill(); throw new Error("Chrome did not start"); }
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    return new Chrome(proc, ws, profile);
  }

  cmd(method: string, params: any = {}, sessionId?: string): Promise<any> {
    return new Promise((res, rej) => {
      const id = ++this.seq;
      const late = setTimeout(() => { this.pending.delete(id); rej(new Error(`${method}: no reply after 30 s`)); }, 30_000);
      this.pending.set(id, (m) => (clearTimeout(late), m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  on(l: (m: any) => void) { this.listeners.push(l); return () => { this.listeners.splice(this.listeners.indexOf(l), 1); }; }

  async page() {
    const { browserContextId } = await this.cmd("Target.createBrowserContext");
    const { targetId } = await this.cmd("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await this.cmd("Target.attachToTarget", { targetId, flatten: true });
    for (const m of ["Page.enable", "Runtime.enable", "DOM.enable", "CSS.enable"]) await this.cmd(m, {}, sessionId);
    return new Page(this, sessionId, browserContextId);
  }

  async close() {
    try { await this.cmd("Browser.close"); } catch { /* already gone */ }
    this.ws.close();
    const exited = new Promise((r) => this.proc.once("exit", r));
    this.proc.kill();
    await Promise.race([exited, sleep(3000)]);
    try { rmSync(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* temp dir; the OS cleans it */ }
  }
}

export class Page {
  private c: Chrome; readonly s: string; private ctx: string;
  constructor(c: Chrome, s: string, ctx: string) { this.c = c; this.s = s; this.ctx = ctx; }
  async close() { await this.c.cmd("Target.disposeBrowserContext", { browserContextId: this.ctx }); }
  cmd(method: string, params: any = {}) { return this.c.cmd(method, params, this.s); }

  /** Viewport through device emulation (never OS window resizing). `mobile` also emulates touch and a phone UA width. */
  async viewport(width: number, height: number, mobile = false) {
    await this.cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile, screenWidth: width, screenHeight: height });
    await this.cmd("Emulation.setTouchEmulationEnabled", mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  }
  async reducedMotion(on = true) {
    await this.cmd("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "reduce" : "no-preference" }] });
  }
  async goto(url: string, settle = 800) {
    const loaded = new Promise<void>((r) => { const off = this.c.on((m) => { if (m.sessionId === this.s && m.method === "Page.loadEventFired") { off(); r(); } }); });
    await this.cmd("Page.navigate", { url });
    await Promise.race([loaded, sleep(15000)]);
    await this.eval("document.fonts.ready.then(() => true)");
    await sleep(settle);
  }
  async eval<T = any>(expression: string): Promise<T> {
    const r = await this.cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }
  async nodeId(selector: string): Promise<number> {
    const { root } = await this.cmd("DOM.getDocument", { depth: -1 });
    const { nodeId } = await this.cmd("DOM.querySelector", { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`no element for ${selector}`);
    return nodeId;
  }
  /** Force :hover, :active, :focus, :focus-visible on one element (the browser's real cascade, not a simulation). */
  async forceState(selector: string, states: ("hover" | "active" | "focus" | "focus-visible")[]) {
    await this.cmd("CSS.forcePseudoState", { nodeId: await this.nodeId(selector), forcedPseudoClasses: states });
  }
  /** Full-page PNG at the current viewport width. */
  async screenshot(file: string, fullPage = true) {
    let clip;
    if (fullPage) {
      const { cssContentSize } = await this.cmd("Page.getLayoutMetrics");
      clip = { x: 0, y: 0, width: cssContentSize.width, height: Math.min(cssContentSize.height, 16000), scale: 1 };
    }
    const { data } = await this.cmd("Page.captureScreenshot", { format: "png", captureBeyondViewport: fullPage, ...(clip ? { clip } : {}) });
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, "base64"));
  }
}

// ---------------------------------------------------------------- colour

export type RGBA = [number, number, number, number];
/** Parses computed colours: rgb(), rgba(), and color(srgb …) which Chrome returns for color-mix(). */
export function parseColor(v: string): RGBA {
  let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(v);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(v);
  if (m) return [+m[1] * 255, +m[2] * 255, +m[3] * 255, m[4] === undefined ? 1 : +m[4]];
  if (v === "transparent") return [0, 0, 0, 0];
  throw new Error(`unparsed colour: ${v}`);
}
/** `top` composited over an opaque `bottom`. */
export const over = (top: RGBA, bottom: RGBA): RGBA => {
  const a = top[3];
  return [top[0] * a + bottom[0] * (1 - a), top[1] * a + bottom[1] * (1 - a), top[2] * a + bottom[2] * (1 - a), 1];
};
const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c: RGBA) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export function contrastRatio(a: RGBA, b: RGBA) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
