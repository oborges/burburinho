// Test harness: the real server in its own process, on a throwaway database, spoken to over real HTTP and WebSockets.
// Every raw frame is kept, so tests assert what was actually serialized to each role. Synthetic data only.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { WebSocket } from "ws";
import type { Presentation, Slide } from "../../shared/types.ts";

export const PASSWORD = "synthetic-test-password";
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const freePort = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });

export class Client {
  frames: string[] = [];
  closed: { code: number } | null = null;
  readonly ws: WebSocket;
  constructor(url: string, headers: Record<string, string> = {}) {
    this.ws = new WebSocket(url, { headers });
    this.ws.on("message", (d) => this.frames.push(String(d)));
    this.ws.on("close", (code) => { this.closed = { code }; });
    this.ws.on("error", () => {});
  }
  open() { return new Promise<this>((ok, no) => { this.ws.once("open", () => ok(this)); this.ws.once("error", no); }); }
  /** Like the phone, an answer carries the revision that came with the question. `revision: undefined` sends none, as old pages do. */
  send(m: any) { this.ws.send(typeof m === "string" ? m : JSON.stringify(m?.t === "respond" && !("revision" in m) ? { ...m, revision: this.state?.revision } : m)); }
  get messages(): any[] { return this.frames.map((f) => JSON.parse(f)); }
  /** The newest state message of any role. */
  get state(): any { return this.messages.findLast((m) => String(m.t).endsWith("-state")); }
  /** Waits until the newest state satisfies `ok`. */
  async until(ok: (s: any) => boolean, what = "state", ms = 6000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) { const s = this.state; if (s && ok(s)) return s; }
    throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(this.state)?.slice(0, 600)}`);
  }
  async message(ok: (m: any) => boolean, what = "message", ms = 3000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) { const m = this.messages.find(ok); if (m) return m; }
    throw new Error(`timed out waiting for ${what}`);
  }
  /** Sends an answer and waits for the acknowledgement of this very message, not of an earlier one with the same id. */
  async answer(m: { id: string; slideId: string; payload: unknown; revision?: unknown }, ms = 3000) {
    const from = this.frames.length; this.send({ t: "respond", ...m });
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) { const a = this.messages.slice(from).find((x) => x.t === "ack" && x.id === m.id); if (a) return a; }
    throw new Error(`no acknowledgement for ${m.id}`);
  }
  close() { this.ws.close(); }
}

export async function startServer({ password = PASSWORD, root = ".", cwd = undefined as string | undefined, env = {} as Record<string, string | undefined>, /** Runs on a copy of this database, never on the file itself. */ from = "" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "bb-live-test-")), port = await freePort();
  if (from) for (const s of ["", "-wal", "-shm"]) if (existsSync(from + s)) copyFileSync(from + s, join(dir, "test.db" + s));
  const boot = async () => {
    const proc = spawn(process.execPath, [resolve(root, "src/server/index.ts")], {
      cwd, stdio: ["ignore", "ignore", "pipe"],
      env: { PATH: process.env.PATH, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port), BURBURINHO_DB: join(dir, "test.db"), BURBURINHO_ADMIN_PASSWORD: password, ...env },
    });
    process.once("exit", () => proc.kill()); // a crashed test must not leave a server behind
    let stderr = ""; proc.stderr!.on("data", (d) => (stderr += d));
    for (let i = 0; ; i++) {
      if (await fetch(`http://127.0.0.1:${port}/api/join/00000000`).then(() => true, () => false)) break;
      if (i > 100) throw new Error("server did not start: " + stderr);
      await sleep(50);
    }
    return { proc, stderr: () => stderr };
  };
  let cur = await boot();
  const base = `http://127.0.0.1:${port}`, ws = `ws://127.0.0.1:${port}/ws`;
  let cookie = "";
  if (password) {
    const r = await fetch(`${base}/api/login`, { method: "POST", body: JSON.stringify({ password }) });
    cookie = r.headers.get("set-cookie")!.split(";")[0];
  }
  const api = async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = { cookie }) => {
    const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const kill = async (signal: NodeJS.Signals = "SIGKILL") => { if (cur.proc.exitCode !== null || cur.proc.signalCode) return; const gone = new Promise((r) => cur.proc.once("exit", r)); cur.proc.kill(signal); await gone; };
  return {
    base, ws, cookie, api, db: join(dir, "test.db"),
    alive: () => cur.proc.exitCode === null && cur.proc.signalCode === null,
    stderr: () => cur.stderr(),
    async deck(slides: Slide[], title = "Synthetic deck"): Promise<Presentation> {
      const p = (await api("/api/presentations", "POST", { title })).body;
      return (await api(`/api/presentations/${p.id}`, "PUT", { title, slides })).body;
    },
    /** On the first slide. A new session starts with people gathering, where nothing can be answered: `opening` stays there. */
    async presenter(id: string, opening = false) { const c = await new Client(ws, { cookie }).open(); c.send({ t: "hello-presenter", presentationId: id }); await c.until(() => true, "presenter state"); if (!opening && c.state.live.opening) { c.send({ t: "opening", on: false }); await c.until((s) => !s.live.opening, "the first slide"); } return c; },
    async audience(slug: string, deviceId: string) { const c = await new Client(ws).open(); c.send({ t: "hello-audience", slug, deviceId }); await c.until(() => true, "audience state"); return c; },
    raw: (headers?: Record<string, string>) => new Client(ws, headers).open(),
    /** As after a power cut. What was confirmed must be there all the same. */
    restart: async () => { await kill(); cur = await boot(); },
    /** Asks it to stop, as a container platform does, and says how it ended. */
    signal: async (signal: NodeJS.Signals = "SIGTERM") => { const t = Date.now(); await kill(signal); return { code: cur.proc.exitCode, ms: Date.now() - t }; },
    start: async () => { cur = await boot(); },
    stop: async () => { await kill(); rmSync(dir, { recursive: true, force: true }); },
  };
}
export type TestServer = Awaited<ReturnType<typeof startServer>>;
