// The session copies of step 8 on existing databases: forward, back to the version before, and forward again.
// Usage: node design/tools/check-migration.ts [database...]
//
// Runs the real code of step 7 (git archive) and the code of this checkout, one after the other, on temporary copies. A
// database named on the command line is only read, to copy it; its content is compared and never printed.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { startServer, type TestServer } from "../../src/server/testing/harness.ts";
import type { Slide } from "../../src/shared/types.ts";

const ROOT = resolve(import.meta.dirname, "../.."), BEFORE = "8b27bf0", FIRST = `
  CREATE TABLE presentations (id TEXT PRIMARY KEY, data TEXT NOT NULL, code TEXT UNIQUE NOT NULL, slug TEXT UNIQUE NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
  CREATE TABLE sessions (id TEXT PRIMARY KEY, presentation_id TEXT NOT NULL REFERENCES presentations(id), started_at INTEGER NOT NULL, ended_at INTEGER);
  CREATE TABLE participants (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), device_id TEXT NOT NULL, name TEXT, avatar TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(session_id, device_id));
  CREATE TABLE responses (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), slide_id TEXT NOT NULL, participant_id TEXT NOT NULL REFERENCES participants(id), payload TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL);`;
const tmp = mkdtempSync(join(tmpdir(), "bb-migration-")), old = join(tmp, "old"); mkdirSync(old);
execFileSync("sh", ["-c", `git archive ${BEFORE} src design/fixtures design/tools design/prototypes design/system package.json | tar -x -C "${old}"`], { cwd: ROOT }); symlinkSync(join(ROOT, "node_modules"), join(old, "node_modules"));
const ok = (what: string) => console.log("ok  ", what);

const copy = (from: string, to: string) => { for (const s of ["", "-wal", "-shm"]) if (existsSync(from + s)) copyFileSync(from + s, to + s); return to; };
/** Every row of the tables that existed before, in the columns that existed before. */
function rows(file: string) {
  const d = new DatabaseSync(file), out: Record<string, string> = {};
  for (const t of ["presentations", "sessions", "participants", "responses"]) { const all = d.prepare(`SELECT * FROM ${t} ORDER BY id`).all().map(({ slide_version, live, ...r }: any) => r); out[t] = `${all.length} ${createHash("sha256").update(JSON.stringify(all)).digest("hex")}`; }
  assert.deepEqual(d.prepare("PRAGMA integrity_check").all().map((r: any) => r.integrity_check), ["ok"]); assert.equal(d.prepare("PRAGMA foreign_key_check").all().length, 0); d.close();
  return out;
}
/** What a version of the app says about every session: results as it shows them, and the CSV byte for byte. */
async function said(s: TestServer) {
  const out: Record<string, unknown> = {}; let broken = 0;
  for (const p of (await s.api("/api/presentations")).body) for (const x of (await s.api(`/api/presentations/${p.id}/sessions`)).body) {
    const at = `/api/presentations/${p.id}/sessions/${x.id}`, r = await s.api(`${at}/results`), f = await fetch(`${s.base}${at}/export.csv`, { headers: { cookie: s.cookie } });
    if (r.status !== 200) { broken++; out[x.id] = null; continue; } // step 7 could not read a session whose slide was deleted
    out[x.id] = { csv: Buffer.from(await f.arrayBuffer()).toString("base64"), name: f.headers.get("content-disposition"), slides: r.body.slides.map(({ slideId, respondents, aggregate }: any) => ({ slideId, respondents, aggregate })), answers: r.body.responses.map((a: any) => [a.id, a.answer, a.points]) };
  }
  return { out, broken };
}

async function unchanged(name: string, file: string) {
  const work = copy(file, join(tmp, "work.db")), was = await startServer({ root: old, from: work }), a = await said(was); const before = rows(was.db); await was.stop();
  const now = await startServer({ root: ROOT, from: work }), b = await said(now); assert.deepEqual(rows(now.db), before, "no row changed");
  for (const [id, x] of Object.entries(a.out)) if (x) assert.deepEqual(b.out[id], x, "results and CSV are the same"); assert.equal(b.broken, 0);
  await now.restart(); assert.deepEqual((await said(now)).out, b.out, "a second start changes nothing");
  const back = await startServer({ root: old, from: copy(now.db, join(tmp, "back.db")) }), c = await said(back); assert.deepEqual(c.out, a.out, "the version before reads it as it did"); assert.deepEqual(rows(back.db), before); await back.stop(); await now.stop();
  for (const f of ["work.db", "back.db"]) for (const s of ["", "-wal", "-shm"]) rmSync(join(tmp, f + s), { force: true });
  ok(`${name}: ${Object.keys(a.out).length} sessions, ${before.responses.split(" ")[0]} answers, the same before, after and back${a.broken ? `; ${a.broken} that step 7 could not open can be read now` : ""}`);
}

// ---- databases as they are
{
  const f = join(tmp, "first.db"), d = new DatabaseSync(f); d.exec(FIRST);
  const slides = [{ id: "q", type: "multiple_choice", config: { question: "Which?", options: [{ id: "a", label: "A" }, { id: "b", label: "" }], multiple: false, showPercent: true, chart: "bars" } }, { id: "z", type: "quiz_choice", config: { question: "Right?", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctId: "a", timeLimit: 30, scoring: "fixed" } }, { id: "l", type: "leaderboard", config: { title: "Board" } }];
  d.prepare("INSERT INTO presentations VALUES ('p', ?, '12345678', 'slug', 1, 2, NULL)").run(JSON.stringify({ title: "First release", theme: "daylight", slides }));
  d.exec("INSERT INTO sessions VALUES ('s1', 'p', 1, 5), ('s2', 'p', 6, NULL)"); for (const s of ["s1", "s2"]) for (let i = 0; i < 5; i++) {
    d.prepare("INSERT INTO participants VALUES (?, ?, ?, ?, '🦊', ?)").run(s + i, s, `d${i}`, i % 2 ? `=Name ${i}` : null, i); d.prepare("INSERT INTO responses VALUES (?, ?, 'q', ?, ?, 0, '{}', ?)").run(`${s}q${i}`, s, s + i, JSON.stringify({ choices: [i % 2 ? "a" : "b"] }), i);
    d.prepare("INSERT INTO responses VALUES (?, ?, 'z', ?, ?, ?, '{}', ?)").run(`${s}z${i}`, s, s + i, JSON.stringify({ choice: "a", elapsedMs: 5 }), 1000, i); d.prepare("INSERT INTO responses VALUES (?, ?, 'gone', ?, '{\"text\":\"lost\"}', 0, '{}', ?)").run(`${s}g${i}`, s, s + i, i);
  } d.close(); await unchanged("a database of the first release, with a deleted slide", f);
}
{ const dir = join(tmp, "fx"); execFileSync(process.execPath, [join(old, "design/fixtures/build.ts"), dir], { stdio: "ignore" }); await unchanged("the fixtures, written by step 7: every slide type, four themes, stress texts", join(dir, "fixtures.db")); }
for (const f of process.argv.slice(2)) await unchanged("a database given by name", resolve(f));

// ---- one database that goes forward, back and forward while people use it
{
  const q = (question: string) => ({ id: "q", type: "multiple_choice", config: { question, options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], multiple: false, showPercent: true, chart: "bars" } }) as Slide, t = { id: "t", type: "text", config: { heading: "Hi", body: "" } } as Slide;
  let file = "", s: TestServer, p: any; const url = () => `/api/presentations/${p.id}`;
  const as = async (root: string) => { const next = await startServer({ root, ...(file ? { from: file } : {}) }); if (file) rmSync(file); s = next; };
  const leave = async () => { file = copy(s.db, join(tmp, "moving.db")); await s.stop(); }; let n = 0;
  const vote = async (who: string, fresh = false) => { const c = await s.presenter(p.id); if (fresh) { c.send({ t: "new-session" }); await c.until((x) => x.live.opening); c.send({ t: "next" }); await c.until((x) => !x.live.opening); } const a = await s.audience(p.slug, who); await a.until((x) => x.slide?.id === "q"); assert.equal((await a.answer({ id: `m${n++}`, slideId: "q", payload: { choices: ["a"] }, revision: a.state.revision })).ok, true); a.close(); c.close(); };
  const sessions = async () => (await s.api(`${url()}/sessions`)).body, read = async (i: number) => (await s.api(`${url()}/sessions/${(await sessions())[i].id}/results`)).body, put = (slides: Slide[]) => s.api(url(), "PUT", { slides });
  await as(old); p = await s!.deck([q("Step 7"), t]); await vote("a"); await leave();
  await as(ROOT); assert.equal((await sessions())[0].legacy, true); await vote("b"); assert.equal((await sessions())[0].legacy, true); assert.equal((await read(0)).slides[0].respondents, 2); ok("a session open during the update goes on, and stays a legacy session to its end");
  assert.equal((await put([{ ...q("x"), type: "word_cloud", config: { question: "x", maxPerPerson: 0 } } as Slide, t])).status, 409); ok("its answers stay protected from edits");
  await vote("c", true); assert.deepEqual((await sessions()).map((x: any) => x.legacy), [false, true]); await vote("d", true); const kept = await read(1); await leave();
  await as(old); assert.equal((await sessions()).length, 3); await vote("e"); assert.equal((await s!.api(url(), "PUT", { slides: [q("Edited by step 7"), t] })).status, 200); await vote("f", true); ok("step 7 runs on the new database: it presents, takes answers and edits"); await leave();
  await as(ROOT); assert.deepEqual((await sessions()).map((x: any) => x.legacy), [true, true, false, true]); ok("sessions that step 7 took part in are legacy sessions; the one before it is not");
  assert.deepEqual(await read(2), kept); ok("the session kept before the rollback is exactly as it was"); await vote("g", true); assert.equal((await sessions())[0].legacy, false); ok("new sessions keep their slides again"); await s!.stop();
}
rmSync(tmp, { recursive: true, force: true }); console.log("all migration checks passed"); process.exit(0);
