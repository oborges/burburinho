// Starting, stopping and the health address, with the real server in its own process.
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sleep, startServer, type TestServer } from "./testing/harness.ts";
import { newSlide } from "../shared/slides.ts";

const folder = () => mkdtempSync(join(tmpdir(), "bb-operations-"));
/** A start that must not succeed: exit code and what it said. */
const refused = (env: Record<string, string>, cwd = process.cwd()) => {
  const r = spawnSync(process.execPath, [resolve("src/server/index.ts")], { cwd, encoding: "utf8", timeout: 5000, env: { PATH: process.env.PATH, NODE_ENV: "production", HOST: "127.0.0.1", PORT: "0", ...env } });
  return { code: r.status, said: r.stderr };
};
/** Stopped at the end of the test, also when the test fails. */
const server = async (t: TestContext, o?: Parameters<typeof startServer>[0]) => { const s = await startServer(o); t.after(() => s.stop()); return s; };
const stored = (s: TestServer) => { const d = new DatabaseSync(s.db, { readOnly: true }), ids = d.prepare("SELECT id FROM responses").all().map((r: any) => r.id as string); d.close(); return new Set(ids); };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300_000, 7)]);
/** A request whose second half is sent when the test says so. */
function slowly(s: TestServer, method: string, path: string, body: Buffer) {
  const r = request(s.base + path, { method, headers: { cookie: s.cookie, "content-length": body.length } });
  const answer = new Promise<{ status: number; body: any }>((ok, no) => { r.on("error", no); r.on("response", (x) => { const c: Buffer[] = []; x.on("data", (d) => c.push(d)); x.on("end", () => ok({ status: x.statusCode!, body: JSON.parse(Buffer.concat(c).toString()) })); }); });
  answer.catch(() => {});
  const half = body.length >> 1; r.write(body.subarray(0, half));
  return { finish: () => { r.end(body.subarray(half)); return answer; }, answer };
}

test("an asked stop finishes what was begun: saves, uploads and answers", async (t) => {
  const s = await server(t); const p = await s.deck([newSlide("multiple_choice")]), q = p.slides[0] as any;
  const presenter = await s.presenter(p.id), phones = await Promise.all(Array.from({ length: 40 }, (_, i) => s.audience(p.slug, `d${i}`)));
  const save = slowly(s, "PUT", `/api/presentations/${p.id}`, Buffer.from(JSON.stringify({ title: "Saved while stopping" })));
  const upload = slowly(s, "POST", "/api/uploads", PNG);
  await sleep(100);
  let ended!: ReturnType<typeof s.signal>;
  for (const [i, c] of phones.entries()) { if (i === 20) ended = s.signal(); c.send({ t: "respond", id: `a${i}`, slideId: q.id, payload: { choices: [q.config.options[0].id] } }); await sleep(2); } // the stop falls in the middle of the answers
  await sleep(150);
  assert.ok(s.alive(), "it waits for the two requests");
  await assert.rejects(fetch(`${s.base}/api/join/00000000`), "nothing new is accepted");
  const [saved, up] = await Promise.all([save.finish(), upload.finish()]);
  assert.equal(saved.status, 200); assert.equal(up.status, 201);
  const { code, ms } = await ended; assert.equal(code, 0); assert.ok(ms < 3000, `${ms} ms`);
  for (const c of [presenter, ...phones]) assert.equal(c.closed?.code, 1012, "told to come back");
  assert.ok(!existsSync(`${s.db}-wal`), "the database was closed: one file holds everything");
  const kept = stored(s), confirmed = phones.flatMap((c, i) => (c.messages.some((m) => m.t === "ack" && m.ok) ? [`a${i}`] : []));
  t.diagnostic(`${confirmed.length} of 40 answers were confirmed before the stop`);
  assert.ok(confirmed.length >= 10 && confirmed.length < 40, "some answers before the stop and some after it");
  for (const id of confirmed) assert.ok(kept.has(id), `${id} was confirmed and is not stored`);
  await s.start();
  assert.equal((await s.api(`/api/presentations/${p.id}`)).body.title, "Saved while stopping");
  assert.deepEqual(Buffer.from(await (await fetch(s.base + up.body.url)).arrayBuffer()), PNG);
  // Every phone sends its answer again, as it does after any lost connection. Each one counts once.
  await s.presenter(p.id); const back = await Promise.all(phones.map((_, i) => s.audience(p.slug, `d${i}`)));
  for (const [i, c] of back.entries()) { await c.until((x) => x.slide?.id === q.id); assert.equal((await c.answer({ id: `a${i}`, slideId: q.id, payload: { choices: [q.config.options[0].id] } })).ok, true); }
  assert.equal(stored(s).size, 40);
  await s.stop();
});

test("what never finishes cannot hold the stop: a stalled save and a phone out of reach", async (t) => {
  const s = await server(t); const p = await s.deck([newSlide("multiple_choice")], "Before");
  slowly(s, "PUT", `/api/presentations/${p.id}`, Buffer.from(JSON.stringify({ title: "Never sent in full" })));
  const { port } = new URL(s.base), lost = connect(Number(port), "127.0.0.1"); // a WebSocket that answers nothing, not even the goodbye
  lost.on("error", () => {}); lost.write("GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n");
  await sleep(150);
  const { code, ms } = await s.signal("SIGINT"); assert.equal(code, 0); assert.ok(ms < 9500, `${ms} ms: containers are killed after 10 seconds`);
  await s.start(); assert.equal((await s.api(`/api/presentations/${p.id}`)).body.title, "Before");
  lost.destroy(); await s.stop();
});

test("a stop during a quiz question keeps it hidden after the restart", async (t) => {
  const s = await server(t); const p = await s.deck([newSlide("quiz_choice")]), c = await s.presenter(p.id);
  c.send({ t: "quiz-start" }); await c.until((x) => x.live.quiz?.phase === "question", "question", 9000);
  const { code, ms } = await s.signal(); assert.equal(code, 0); assert.ok(ms < 3000, `${ms} ms`); assert.equal(s.stderr(), "");
  await s.start(); const again = await s.presenter(p.id); assert.equal(again.state.live.quiz.phase, "lobby"); await s.stop();
});

test("/healthz says whether the server works, to anybody, and nothing else", async (t) => {
  const s = await server(t), r = await fetch(`${s.base}/healthz`);
  assert.equal(r.status, 200); assert.equal(await r.text(), '{"status":"ok"}'); assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual([...r.headers.keys()].sort(), ["cache-control", "connection", "content-type", "date", "keep-alive", "transfer-encoding"]);
  assert.equal((await fetch(`${s.base}/healthz`, { method: "HEAD" })).status, 200); assert.equal((await fetch(`${s.base}/healthz`, { method: "POST" })).status, 405);
  await s.stop();
});

test("a chosen path that is not there, or cannot be written, stops the start and creates nothing", () => {
  const dir = folder(), gone = join(dir, "not-mounted"), file = join(dir, "file"), closed = join(dir, "closed"); writeFileSync(file, ""); mkdirSync(closed); chmodSync(closed, 0o500);
  for (const [env, what] of [
    [{ BURBURINHO_DB: join(gone, "b.db") }, /not-mounted \(from BURBURINHO_DB\) does not exist/], [{ BURBURINHO_DB: join(dir, "b.db"), STORAGE_PATH: gone }, /not-mounted \(from STORAGE_PATH\) does not exist/],
    [{ BURBURINHO_DB: join(closed, "b.db") }, /closed \(from BURBURINHO_DB\) cannot be written/], [{ BURBURINHO_DB: join(dir, "b.db"), STORAGE_PATH: closed }, /closed \(from STORAGE_PATH\) cannot be written/],
    [{ BURBURINHO_DB: join(dir, "b.db"), STORAGE_PATH: file }, /is not a folder/], [{ PORT: "eighty" }, /PORT is "eighty"/],
    [{ DATABASE_PROVIDER: "postgresql", DATABASE_URL: "postgresql://u:secret@h/d" }, /supports only "sqlite"/], [{ STORAGE_PROVIDER: "s3" }, /supports only "local"/],
  ] as [Record<string, string>, RegExp][]) {
    const r = refused(env, dir); assert.equal(r.code, 1, JSON.stringify(env)); assert.match(r.said, what); assert.match(r.said, /^Burburinho cannot start: [^\n]+\n$/); assert.doesNotMatch(r.said, /secret/);
  }
  assert.ok(!existsSync(gone)); const bad = join(dir, "bad.db"); writeFileSync(bad, "this is not a database, and it is long enough to be read as one ".repeat(20));
  assert.match(refused({ BURBURINHO_DB: bad }, dir).said, /bad\.db could not be opened/);
  chmodSync(closed, 0o700); rmSync(dir, { recursive: true });
});

test("images stay beside a custom database, go to STORAGE_PATH when it is set, and empty settings count as not set", async (t) => {
  for (const chosen of [false, true]) {
    const files = folder(), s = await server(t, { env: { STORAGE_PATH: chosen ? files : "", BURBURINHO_SECRET: "", PUBLIC_URL: "", STORAGE_PROVIDER: "", DATABASE_PROVIDER: "" } });
    const r = await fetch(`${s.base}/api/uploads`, { method: "POST", headers: { cookie: s.cookie }, body: PNG }), { url } = await r.json() as { url: string };
    const at = chosen ? files : join(dirname(s.db), "uploads"); assert.deepEqual(readdirSync(at), [url.split("/").at(-1)]);
    assert.equal((await fetch(s.base + url)).status, 200); assert.equal((await s.api("/api/config")).body.publicUrl, null);
    await s.stop(); rmSync(files, { recursive: true, force: true });
  }
});

test("without any path the data goes to ./data, which is created", async (t) => {
  const dir = folder(), s = await server(t, { root: process.cwd(), cwd: dir, env: { BURBURINHO_DB: "" } });
  assert.ok(existsSync(join(dir, "data/burburinho.db"))); assert.ok(existsSync(join(dir, "data/uploads"))); await s.stop(); rmSync(dir, { recursive: true });
});
