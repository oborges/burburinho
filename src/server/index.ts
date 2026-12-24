// HTTP + WebSocket server. One process serves the API, realtime and the two web apps.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, gzip } from "node:zlib";
import { WebSocketServer } from "ws";
import { SLIDES, aggregate, slideTitle, uid } from "../shared/slides.ts";
import { THEMES, type Presentation, type Slide, type ResponseRecord } from "../shared/types.ts";
import { describeAnswer } from "../shared/answers.ts";
import { conflictsOf, type ConflictBody } from "../shared/conflicts.ts";
import { config } from "./config.ts";
import { closeDatabase, databaseAnswers, decks, isNewDatabase, presentations, sessions } from "./db.ts";
import { sessionDeck, type DeckSlide } from "./session-deck.ts";
import { hasPassword, isAdmin, isLocalBrowser, login, projectorToken } from "./auth.ts";
import { handleConnection, liveSessions, presentationRemoved, presentationUpdated, stopLive } from "./live.ts";
import { workspaceItem } from "./workspace.ts";

const { port: PORT, host: HOST, production: PROD, uploads: UPLOADS } = config;
const ROOT = join(import.meta.dirname, "../..");
const UPLOAD_MAX = 5 * 1024 * 1024;

/** A save that was not made, with what the editor needs to resolve it. */
class Refused extends Error { readonly body: ConflictBody; constructor(body: ConflictBody) { super(body.error); this.body = body; } }

// ---------- helpers ----------
const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
async function readBody(req: IncomingMessage, limit = 1_000_000): Promise<any> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("Body too large"), { status: 413 });
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString() || "{}"); } catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}
/** Identify an image by its magic bytes; SVG is deliberately not accepted (it can carry scripts). */
function imageType(b: Buffer): string | null {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 6 && b.subarray(0, 4).toString("latin1") === "GIF8") return "gif";
  if (b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}
async function readRaw(req: IncomingMessage, limit: number) {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("Image is larger than 5 MB"), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
function sanitizeSlides(slides: unknown): Slide[] {
  if (!Array.isArray(slides) || slides.length > 200) throw Object.assign(new Error("Invalid slides"), { status: 400 });
  return slides.map((s: any) => {
    if (!s || typeof s.id !== "string" || !(s.type in SLIDES) || typeof s.config !== "object") throw Object.assign(new Error("Invalid slide"), { status: 400 });
    const config = { ...SLIDES[s.type as keyof typeof SLIDES].defaults(), ...s.config };
    // Only images we host: external URLs would leak participants' IP addresses to third parties.
    if ("image" in config && !/^(\/uploads\/[a-z0-9]+\.(png|jpg|gif|webp))?$/.test(String(config.image))) config.image = "";
    return { id: s.id.slice(0, 32), type: s.type, config, notes: typeof s.notes === "string" ? s.notes.slice(0, 5000) : undefined } as Slide;
  });
}
function lanUrl() {
  if (config.inContainer) return null;
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === "IPv4" && !i.internal) return `http://${i.address}:${PORT}`;
  return null;
}
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** A session with the slides it had. A legacy session has none of its own, so it is read with the slides of today, as it always was. */
function results(p: Presentation, sessionId: string) {
  const kept = decks.get(sessionId), all = sessions.responses(sessionId), ps = sessions.participants(sessionId), participants = new Map(ps.map((x) => [x.id, x]));
  const deck: (Omit<DeckSlide, "state"> & { state: DeckSlide["state"] | null })[] = kept ? sessionDeck(kept.started, kept.latest, kept.shown) : p.slides.map((slide) => ({ slide: { id: slide.id, type: slide.type, config: slide.config } as Slide, state: null, wordings: [] }));
  const row = new Map(deck.map((d) => [d.slide.id, d])), rs = all.filter((r) => row.has(r.slideId));
  // Each answer is read with the slide it was given to. A legacy session does not know it, so there it is the slide of today.
  const version = kept ? sessions.versions(sessionId) : null, seen = new Map(kept?.shown.map((v) => [`${v.slideId} ${v.version}`, v.slide]));
  const asked = (r: ResponseRecord) => seen.get(`${r.slideId} ${version?.get(r.id)}`) ?? row.get(r.slideId)!.slide;
  const people = (list: ResponseRecord[]) => new Set(list.map((r) => r.participantId)).size;
  return {
    title: kept?.latest.title ?? p.title, theme: kept?.latest.theme ?? p.theme, legacy: !kept && ps.length > 0,
    /** Answers to slides that no longer exist. Only a legacy session can have them. */
    lost: all.length - rs.length,
    participants: ps,
    slides: deck.map(({ slide: s, state, wordings }) => {
      const mine = rs.filter((r) => r.slideId === s.id);
      // A question deleted during the session left its leaderboards then, as the room saw.
      const slides = deck.filter((d) => d.state !== "removed" || d.slide.id === s.id).map((d) => d.slide);
      return { slideId: s.id, slide: s, state, respondents: people(mine), aggregate: aggregate(s, mine, { all: rs, slides, participants }),
        // With several wordings, `aggregate` adds up all of them. Each one also has its own numbers.
        wordings: wordings.map((w) => { const own = mine.filter((r) => w.versions.includes(version!.get(r.id)!)); return { slide: w.slide, people: people(own), aggregate: aggregate(w.slide, own, { all: rs, slides, participants }) }; }) };
    }),
    responses: rs.map((r) => {
      const slide = asked(r), at = row.get(r.slideId)!.wordings.findIndex((w) => w.versions.includes(version!.get(r.id)!));
      return { ...r, question: slideTitle(slide), answer: describeAnswer(slide, r.payload), /** Its place in `wordings` of the slide. Null when there was only one. */ wording: at < 0 ? null : at };
    }),
  };
}

// ---------- routes ----------
async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const path = url.pathname;
  const method = req.method ?? "GET";

  if (path === "/api/login" && method === "POST") {
    const { password } = await readBody(req);
    const r = login(req, password);
    if (!r.ok && r.wait) { res.setHeader("retry-after", r.wait); return json(res, 429, { error: "Too many attempts" }); }
    if (!r.ok) return json(res, 401, { error: "Wrong password" });
    const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    res.setHeader("set-cookie", r.cookies.map(([name, value, days]) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${secure}`));
    return json(res, 200, { ok: true });
  }
  let m = /^\/api\/join\/(\d{8})$/.exec(path.replace(/\s/g, ""));
  if (m && method === "GET") {
    const p = presentations.byCode(m[1]);
    return p ? json(res, 200, { slug: p.slug }) : json(res, 404, { error: "No presentation with that code" });
  }

  // Everything below is presenter-only.
  if (!isAdmin(req)) return hasPassword ? json(res, 401, { error: "Login required", loginRequired: true })
    : json(res, 403, { error: "No presenter password is set, so only this server's own computer can present", localOnly: true });

  if (path === "/api/config") return json(res, 200, { lanUrl: lanUrl(), publicUrl: config.publicUrl });
  if (path === "/api/uploads" && method === "POST") {
    const body = await readRaw(req, UPLOAD_MAX);
    const ext = imageType(body);
    if (!ext) return json(res, 415, { error: "Upload a PNG, JPEG, GIF or WebP image" });
    const name = `${uid(16)}.${ext}`;
    await writeFile(join(UPLOADS, name), body);
    return json(res, 201, { url: `/uploads/${name}` });
  }
  if (path === "/api/presentations" && method === "GET") return json(res, 200, presentations.list());
  if (path === "/api/presentations" && method === "POST") {
    const { title } = await readBody(req);
    return json(res, 201, presentations.create(String(title ?? "").slice(0, 200)));
  }
  if (path === "/api/workspace" && method === "GET") return json(res, 200, { presentations: presentations.list().map(workspaceItem), trash: presentations.trashCount(), live: liveSessions() });
  if (path === "/api/live" && method === "GET") return json(res, 200, liveSessions());
  if (path === "/api/trash" && method === "GET") return json(res, 200, presentations.trashed().map(({ presentation, deletedAt }) => ({ ...workspaceItem(presentation), deletedAt })));
  m = /^\/api\/trash\/([\w-]+)\/restore$/.exec(path);
  if (m && method === "POST") return presentations.restore(m[1]) ? json(res, 200, { ok: true }) : json(res, 404, { error: "Not in the trash" });
  m = /^\/api\/presentations\/([\w-]+)(\/.*)?$/.exec(path);
  if (!m) return json(res, 404, { error: "Not found" });
  const p = presentations.get(m[1]);
  if (!p) return json(res, 404, { error: "Presentation not found" });
  const sub = m[2] ?? "";

  if (!sub && method === "GET") return json(res, 200, p);
  if (!sub && method === "PUT") {
    const body = await readBody(req);
    const slides = body.slides ? sanitizeSlides(body.slides) : null;
    const agreed = { deleted: Array.isArray(body.agreed?.deleted) ? body.agreed.deleted.map(String) : [], order: body.agreed?.order === true };
    const saved = presentations.change(p.id, (stored, { people: answered, legacy }) => {
      // Nothing read before the body arrived is used here: the presentation may have changed meanwhile.
      if (typeof body.base === "number" && body.base !== stored.updatedAt) throw new Refused({ error: "This presentation was changed somewhere else", conflict: "stale", current: stored });
      if (slides) {
        const returning = slides.filter((s) => answered[s.id] && !stored.slides.some((x) => x.id === s.id)).flatMap((s) => decks.lastShown(p.id, s.id) ?? []);
        const conflicts = conflictsOf(sanitizeSlides(stored.slides), slides, answered, agreed, returning);
        if (conflicts.length) throw new Refused({ error: "People already answered, and this change would rewrite their results", conflict: "answered", slides: conflicts, answered, legacy, updatedAt: stored.updatedAt });
      }
      return { title: typeof body.title === "string" ? body.title.slice(0, 200) : stored.title, theme: THEMES.includes(body.theme) ? body.theme : stored.theme, slides: slides ?? stored.slides };
    });
    if (!saved) return json(res, 404, { error: "Presentation not found" });
    presentationUpdated(saved); // in the same turn: the next answer is already checked against the new slides
    return json(res, 200, saved);
  }
  if (!sub && method === "DELETE") { presentations.remove(p.id); presentationRemoved(p.id); return json(res, 200, { ok: true }); }
  if (sub === "/answered" && method === "GET") return json(res, 200, presentations.guarded(p.id).people);
  if (sub === "/guarded" && method === "GET") return json(res, 200, presentations.guarded(p.id));
  if (sub === "/projector" && method === "POST") return json(res, 201, projectorToken(p.id));
  if (sub === "/sessions" && method === "GET") return json(res, 200, sessions.list(p.id));

  m = /^\/sessions\/([\w-]+)\/(results|export\.csv)$/.exec(sub);
  if (m && sessions.belongsTo(m[1], p.id)) {
    const r = results(p, m[1]);
    if (m[2] === "results") return json(res, 200, r);
    const names = new Map(r.participants.map((x, i) => [x.id, x.name ?? `Participant ${i + 1}`]));
    const rows = [["Slide #", "Slide", "Type", "Participant", "Answer", "Points", "Upvotes", "Submitted at"]];
    for (const resp of r.responses) {
      const idx = r.slides.findIndex((s) => s.slideId === resp.slideId), s = r.slides[idx].slide;
      rows.push([String(idx + 1), resp.question, SLIDES[s.type].label, names.get(resp.participantId) ?? "", resp.answer, String(resp.points), String(resp.payload.upvotes?.length ?? ""), new Date(resp.createdAt).toISOString()]);
    }
    res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${r.title.replace(/[^\w -]/g, "") || "results"}.csv"` });
    return res.end("\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"));
  }
  return json(res, 404, { error: "Not found" });
}

// ---------- web apps ----------
const vite = PROD ? null : await (await import("vite")).createServer({ root: ROOT, server: { middlewareMode: true, hmr: { port: PORT + 1 } }, appType: "custom" });
const MIME: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

/** Built scripts and styles, compressed once per server start: on a slow phone connection this is most of the wait. Their names change with their content. */
const packs = new Map<string, Promise<Buffer>>();
async function packed(file: string, accepts: string): Promise<{ body: Buffer; encoding?: "br" | "gzip" }> {
  const encoding = !/\.(js|css)$/.test(file) ? undefined : /\bbr\b/.test(accepts) ? "br" as const : /\bgzip\b/.test(accepts) ? "gzip" as const : undefined;
  if (!encoding) return { body: await readFile(file) };
  const key = `${encoding} ${file}`;
  if (!packs.has(key)) packs.set(key, readFile(file).then((b) => promisify(encoding === "br" ? brotliCompress : gzip)(b) as Promise<Buffer>).catch((e) => { packs.delete(key); throw e; }));
  return { body: await packs.get(key)!, encoding };
}

async function web(req: IncomingMessage, res: ServerResponse, url: URL) {
  const entry = url.pathname === "/app" || url.pathname.startsWith("/app/") ? "app.html" : "index.html";
  if (vite) {
    await new Promise<void>((resolve) => vite.middlewares(req, res, () => resolve()));
    if (res.writableEnded) return;
    const html = await vite.transformIndexHtml(url.pathname, await readFile(join(ROOT, entry), "utf8"));
    res.writeHead(200, { "content-type": "text/html" });
    return res.end(html);
  }
  const dist = join(ROOT, "dist");
  const file = normalize(join(dist, url.pathname));
  if (file.startsWith(dist) && extname(file)) {
    try {
      const assets = url.pathname.startsWith("/assets/"), { body, encoding } = await packed(file, assets ? String(req.headers["accept-encoding"] ?? "") : "");
      res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": assets ? "public, max-age=31536000, immutable" : "no-cache", ...(assets ? { vary: "accept-encoding" } : {}), ...(encoding ? { "content-encoding": encoding } : {}) });
      return res.end(body);
    } catch { /* fall through to SPA */ }
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(await readFile(join(dist, entry)));
}

/** For the platform that runs the server. Open to everybody, so it says only whether the server can work. */
function health(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.setHeader("allow", "GET, HEAD"); return json(res, 405, { error: "Method not allowed" }); }
  res.setHeader("cache-control", "no-store");
  const ok = !stopping && databaseAnswers();
  return json(res, ok ? 200 : 503, { status: ok ? "ok" : "unavailable" });
}

let stopping = false;
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  try {
    if (url.pathname === "/healthz") return health(req, res);
    if (stopping) { res.setHeader("connection", "close"); return json(res, 503, { error: "The server is restarting" }); }
    const up = /^\/uploads\/([a-z0-9]+\.(png|jpg|gif|webp))$/.exec(url.pathname);
    if (up) {
      const body = await readFile(join(UPLOADS, up[1])).catch(() => null);
      if (!body) { res.writeHead(404); return void res.end(); }
      res.writeHead(200, { "content-type": up[2] === "jpg" ? "image/jpeg" : `image/${up[2]}`, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
      return void res.end(body);
    }
    if (url.pathname.startsWith("/api/")) await api(req, res, url);
    else await web(req, res, url);
  } catch (e: any) {
    if (e instanceof Refused) return void json(res, 409, e.body);
    if (!res.headersSent) json(res, e?.status ?? 500, { error: e?.status ? e.message : "Server error" });
    if (!e?.status) console.error(e);
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
// A phone out of reach does not close its connection. Nothing answers for it, so it is dropped here and stops counting as
// present. The pings (part of WebSocket, answered by the browser) also keep quiet connections open through proxies.
const quiet = new WeakSet<object>();
setInterval(() => { for (const ws of wss.clients) { if (quiet.has(ws)) ws.terminate(); else { quiet.add(ws); ws.ping(); } } }, 30_000).unref();
server.on("upgrade", (req, socket, head) => {
  if (stopping || new URL(req.url ?? "/", "http://x").pathname !== "/ws") return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => { ws.on("pong", () => quiet.delete(ws)); ws.on("message", () => quiet.delete(ws)); handleConnection(ws, { admin: isAdmin(req), joinBase: config.publicUrl ?? (isLocalBrowser(req) ? lanUrl() : null) }); });
});

/** Containers are usually killed 10 seconds after they are asked to stop. Everything below ends before that. */
const STOP_MS = 8000, GOODBYE_MS = 2000;
/**
 * Takes nothing new, finishes the requests already being handled, then closes the database. A save is complete or was
 * never confirmed. Screens and phones are told to come back (1012, "service restart") and reconnect by themselves.
 */
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: stopping`);
  stopLive();
  const closed = new Promise<void>((done) => server.close(() => done())); // also waits for the WebSockets
  for (const ws of wss.clients) ws.close(1012, "restart");
  const idle = setInterval(() => server.closeIdleConnections(), 50); // a browser keeps its connection open after the answer
  const gone = setTimeout(() => { for (const ws of wss.clients) ws.terminate(); }, GOODBYE_MS); // a phone out of reach never says goodbye
  let late: NodeJS.Timeout;
  const inTime = await Promise.race([closed.then(() => true), new Promise<false>((r) => { late = setTimeout(() => r(false), STOP_MS); })]);
  clearInterval(idle); clearTimeout(gone); clearTimeout(late!);
  if (!inTime) { console.error("Some requests did not finish in time and were cut off. They were not confirmed."); server.closeAllConnections(); }
  await vite?.close();
  closeDatabase();
  console.log("Stopped");
  process.exit(0);
}
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => void stop(signal));

server.on("error", (e) => { console.error(`Burburinho cannot listen on port ${PORT}: ${e.message}`); closeDatabase(); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`Burburinho running on http://localhost:${PORT}  (presenter: /app${hasPassword ? ", password protected" : ", this computer only"})`);
  console.log(config.inMemory ? "Database in memory: nothing is kept when the server stops" : `${isNewDatabase ? "New database" : "Database"}: ${resolve(config.dbFile)}`);
  console.log(`Uploaded images: ${UPLOADS}`);
  if (config.inContainer && !hasPassword) console.log("Nobody can present yet: set BURBURINHO_ADMIN_PASSWORD and start again");
  const lan = lanUrl();
  if (lan) console.log(`Participants on your network can join at ${lan}`);
});
