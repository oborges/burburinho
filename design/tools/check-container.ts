// The standalone installation in real containers: fresh start, restart, replacement, volumes, stop, backup, restore, users.
// Usage: node design/tools/check-container.ts        ENGINE=docker|podman (the first one found)
//
// Uses the settings of compose.yaml and the backup and restore commands of INSTALL.md, read from the file. When the engine
// has a Compose provider, `compose up -d` itself runs too. Only names that begin with bb-check are created, and removed.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { WebSocket } from "ws";

const has = (c: string) => spawnSync(c, ["--version"]).status === 0;
const E = process.env.ENGINE ?? ["docker", "podman"].find(has) ?? "", ROOT = resolve(import.meta.dirname, "../.."), IMAGE = "localhost/bb-check-image", VOLUME = "bb-check-data", PORT = 4499, BASE = `http://127.0.0.1:${PORT}`, PASSWORD = "synthetic-test-password";
if (!E) { console.error("Neither docker nor podman was found"); process.exit(2); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), ok = (what: string) => console.log("ok  ", what);
const sh = (cmd: string) => execFileSync("sh", ["-c", cmd], { encoding: "utf8", cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
const quiet = (cmd: string) => spawnSync("sh", ["-c", cmd], { cwd: ROOT }).status;
const SAFE = "--user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges --stop-timeout 15";
const logs = (n: string) => { const r = spawnSync(E, ["logs", n], { encoding: "utf8" }); return r.stdout + r.stderr; };
const names = new Set<string>();
const rm = (n: string) => quiet(`${E} rm -f -v ${n}`);
async function up(n: string, args: string) {
  names.add(n); rm(n); sh(`${E} run -d --name ${n} -p 127.0.0.1:${PORT}:3000 -e BURBURINHO_ADMIN_PASSWORD=${PASSWORD} -e BURBURINHO_SECRET= -e PUBLIC_URL= ${args} ${IMAGE}`);
  await ready(n);
}
async function ready(n: string) { for (let i = 0; i < 100; i++) { if (await fetch(`${BASE}/healthz`).then((r) => r.ok, () => false)) return; await sleep(100); } throw new Error(`${n} did not start: ${logs(n)}`); }
const login = async () => (await fetch(`${BASE}/api/login`, { method: "POST", body: JSON.stringify({ password: PASSWORD }) })).headers.get("set-cookie")!.split(";")[0];
const api = async (path: string, method = "GET", body?: unknown) => { const r = await fetch(BASE + path, { method, headers: { cookie: await login() }, body: Buffer.isBuffer(body) ? new Uint8Array(body) : body === undefined ? undefined : JSON.stringify(body) }); return r.json() as any; };
const socket = async (hello: unknown, headers = {}) => { const ws = new WebSocket(`${BASE.replace("http", "ws")}/ws`, { headers }), got: any[] = []; let code = 0; ws.on("message", (d) => got.push(JSON.parse(String(d)))); ws.on("close", (c) => (code = c)); ws.on("error", () => {}); await new Promise((r) => ws.once("open", r)); ws.send(JSON.stringify(hello)); for (let i = 0; i < 100 && !got.length; i++) await sleep(20); return { ws, got, code: () => code }; };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50_000, 3)]);

/** A presentation with an image, and one person's answer to it. Returns all that must still be there later. */
async function fill() {
  const p = await api("/api/presentations", "POST", { title: "Kept" }), { url } = await api("/api/uploads", "POST", PNG);
  const saved = await api(`/api/presentations/${p.id}`, "PUT", { title: "Kept", slides: [{ id: "poll", type: "multiple_choice", config: { question: "Which?", options: [{ id: "a", label: "One" }, { id: "b", label: "Two" }] } }, { id: "pin", type: "pin_on_image", config: { question: "Where?", image: url } }] });
  const presenter = await socket({ t: "hello-presenter", presentationId: p.id }, { cookie: await login() }); presenter.ws.send(JSON.stringify({ t: "next" }));
  const phone = await socket({ t: "hello-audience", slug: p.slug, deviceId: "d1" }); let s: any; for (let i = 0; i < 100 && !(s = phone.got.findLast((m) => m.slide))?.slide; i++) await sleep(20);
  phone.ws.send(JSON.stringify({ t: "respond", id: "answer-1", slideId: s.slide.id, revision: s.revision, payload: { choices: [saved.slides[0].config.options[0].id] } }));
  for (let i = 0; i < 100 && !phone.got.some((m) => m.t === "ack" && m.ok); i++) await sleep(20); assert.ok(phone.got.some((m) => m.t === "ack" && m.ok), "the answer was confirmed");
  return { id: p.id, url, code: p.code, presenter, phone, seen: await look(p.id, url) };
}
async function look(id: string, url: string) {
  const { updatedAt: _, ...p } = await api(`/api/presentations/${id}`), [s] = await api(`/api/presentations/${id}/sessions`);
  const csv = await (await fetch(`${BASE}/api/presentations/${id}/sessions/${s.id}/export.csv`, { headers: { cookie: await login() } })).text();
  return { p, csv, answers: csv.split("\r\n").length - 1, image: Buffer.from(await (await fetch(BASE + url)).arrayBuffer()).equals(PNG) };
}
const same = async (k: { id: string; url: string; seen: unknown }, what: string) => { assert.deepEqual(await look(k.id, k.url), k.seen, what); ok(what); };
const doc = readFileSync(join(ROOT, "INSTALL.md"), "utf8");
/** A command from INSTALL.md, with the test's own engine, image and volume. */
const command = (part: string, file: string, volume = VOLUME, image = IMAGE) => { const c = doc.match(new RegExp(`^docker run .*${part}.*$`, "m"))![0]; return c.replace(/^docker/, E).replaceAll("burburinho_data:", `${volume}:`).replace("localhost/burburinho ", `${image} `).replace("~/burburinho-backups/burburinho-backup.tgz", file); };

const tmp = mkdtempSync(join(homedir(), ".bb-check-")); // under the home folder: a virtual machine of Docker or Podman can see it
let failed = false;
try {
  quiet(`${E} volume rm ${VOLUME}`); sh(`${E} build -q -t ${IMAGE} .`); ok("the image builds");

  await up("bb-check-a", `${SAFE} -v ${VOLUME}:/app/data`);
  assert.match(logs("bb-check-a"), /New database: \/app\/data\/burburinho\.db/); assert.equal(sh(`${E} exec bb-check-a id -u`), "1000"); assert.equal(sh(`${E} exec bb-check-a wget -q -O - http://127.0.0.1:3000/healthz`), '{"status":"ok"}');
  assert.equal((await api("/api/config")).lanUrl, null, "the container's own address is offered to nobody");
  ok("fresh installation: ordinary user, read-only container, new volume, healthy");
  const k = await fill(); assert.equal(k.seen.answers, 1); assert.ok(k.seen.image);

  const t = Date.now(); await promisify(execFile)(E, ["stop", "bb-check-a"]); const took = Date.now() - t; await sleep(100); // not blocking: the phone has to answer the goodbye
  assert.equal(sh(`${E} inspect bb-check-a --format '{{.State.ExitCode}}'`), "0"); assert.equal(k.phone.code(), 1012); assert.equal(k.presenter.code(), 1012); assert.ok(took < 6000, `${took} ms`); assert.match(logs("bb-check-a"), /SIGTERM: stopping\nStopped/);
  ok(`stop with a presenter and a phone connected: clean, ${(took / 1000).toFixed(1)} s`);
  sh(`${E} start bb-check-a`); await ready("bb-check-a"); await same(k, "restart: presentation, answer and image are there");
  rm("bb-check-a"); await up("bb-check-b", `${SAFE} -v ${VOLUME}:/app/data`); assert.doesNotMatch(logs("bb-check-b"), /New database/); await same(k, "replaced container, same volume: everything is there");
  sh(`${E} kill bb-check-b`); sh(`${E} start bb-check-b`); await ready("bb-check-b"); await same(k, "killed without warning: everything confirmed is there");

  const file = join(tmp, "backup.tgz"); sh(`${E} stop bb-check-b`); sh(command("tar -czf", file)); assert.match(sh(`tar -tzf ${file}`), /burburinho\.db\n|burburinho\.db$/); assert.doesNotMatch(sh(`tar -tzf ${file}`), /-wal/);
  ok("backup with the command in INSTALL.md: database and images, no loose -wal file");
  sh(`${E} start bb-check-b`); await ready("bb-check-b"); await api(`/api/presentations/${k.id}`, "PUT", { title: "Changed after the backup" }); await api("/api/presentations", "POST", { title: "New after the backup" }); rm("bb-check-b");
  writeFileSync(join(tmp, "broken.tgz"), "not an archive"); assert.notEqual(quiet(command("sh -c", join(tmp, "broken.tgz"))), 0); await up("bb-check-c", `${SAFE} -v ${VOLUME}:/app/data`); assert.equal((await api(`/api/presentations/${k.id}`)).title, "Changed after the backup"); rm("bb-check-c");
  ok("a broken archive is refused and the data stays");
  sh(command("sh -c", file)); await up("bb-check-c", `${SAFE} -v ${VOLUME}:/app/data`); assert.equal((await api("/api/presentations")).length, 1); await same(k, "restore over newer data: exactly the state of the backup"); rm("bb-check-c");
  sh(`${E} volume rm ${VOLUME}`); sh(`${E} volume create ${VOLUME}`); sh(`${E} run --rm --user 0 -v ${VOLUME}:/app/data ${IMAGE} chown 1000:1000 /app/data`); sh(command("sh -c", file)); await up("bb-check-c", `${SAFE} -v ${VOLUME}:/app/data`); await same(k, "restore into an empty volume, as on another computer"); rm("bb-check-c");

  const host = join(tmp, "data"); mkdirSync(host); sh(`tar -xzf ${file} -C ${host}`); sh(`chmod -R a+rwX ${host}`);
  await up("bb-check-d", `${SAFE} -v ${host}:/app/data`); await same(k, "a folder of this computer in place of the volume"); await api("/api/presentations", "POST", { title: "Written to the folder" }); rm("bb-check-d"); await up("bb-check-d", `${SAFE} -v ${host}:/app/data`); assert.equal((await api("/api/presentations")).length, 2); rm("bb-check-d"); ok("what is written there survives a new container");

  const own = join(tmp, "own"); mkdirSync(join(own, "db"), { recursive: true }); sh(`tar -xzf ${file} -C ${own}/db && mv ${own}/db/burburinho.db ${own}/db/mine.sqlite && chmod -R a+rwX ${own}`);
  await up("bb-check-e", `-v ${own}:/srv/own -e BURBURINHO_DB=/srv/own/db/mine.sqlite`); await same(k, "an existing installation with its own BURBURINHO_DB, as administrator, as before"); rm("bb-check-e");
  await up("bb-check-e", `--user 1000:1000 -v ${own}:/srv/own -e BURBURINHO_DB=/srv/own/db/mine.sqlite`); await same(k, "the same one as an ordinary user"); rm("bb-check-e");

  for (const [user, what] of [["", "the user the engine chooses"], ["--user 12345:0", "any other user"]]) { quiet(`${E} volume rm ${VOLUME}-2`); await up("bb-check-g", `${user} -v ${VOLUME}-2:/app/data`); const g = await fill(); rm("bb-check-g"); await up("bb-check-g", `${user} -v ${VOLUME}-2:/app/data`); await same(g, `a new volume with ${what} (id ${sh(`${E} exec bb-check-g id -u`)})`); rm("bb-check-g"); sh(`${E} volume rm ${VOLUME}-2`); }
  for (const [args, what] of [["-e BURBURINHO_DB=/mnt/disk/burburinho.db", /\/mnt\/disk \(from BURBURINHO_DB\) does not exist/], ["-e STORAGE_PATH=/mnt/images", /\/mnt\/images \(from STORAGE_PATH\) does not exist/], [`--user 1000:1000 -v ${VOLUME}:/app/data`, /cannot be written by this user/]] as [string, RegExp][]) {
    if (args.includes(VOLUME)) sh(`${E} run --rm --user 0 -v ${VOLUME}:/app/data ${IMAGE} chown -R 0:0 /app/data`);
    names.add("bb-check-f"); rm("bb-check-f"); spawnSync("sh", ["-c", `${E} run --name bb-check-f ${args} ${IMAGE}`], { timeout: 20_000 });
    assert.equal(sh(`${E} inspect bb-check-f --format '{{.State.ExitCode}}'`), "1", args); assert.match(logs("bb-check-f"), what); rm("bb-check-f");
  }
  ok("a missing disk or a folder of somebody else: does not start, and says why");
  sh(`${E} run --rm --user 0 -v ${VOLUME}:/app/data ${IMAGE} chown -R 1000:1000 /app/data`); await up("bb-check-f", `${SAFE} -v ${VOLUME}:/app/data`); await same(k, "after the chown of INSTALL.md the old volume works as an ordinary user"); rm("bb-check-f");

  if (quiet(`${E} compose version`) === 0) {
    // compose.yaml as it is. Only the name of the image it builds is another one, so that yours stays.
    const own = "localhost/bb-check-compose", over = join(tmp, "name.yaml"), env = join(tmp, "compose.env"), files = `-f compose.yaml -f ${over}`, one = "bb-check-burburinho-1", vol = "bb-check_data";
    writeFileSync(over, `services:\n  burburinho:\n    image: ${own}\n`); writeFileSync(env, `BURBURINHO_PORT=${PORT}\nBURBURINHO_ADMIN_PASSWORD=${PASSWORD}\nBURBURINHO_SECRET=synthetic-secret\n`);
    const c = `${E} compose -p bb-check --env-file ${env} ${files}`, run = (cmd: string) => promisify(execFile)("sh", ["-c", `${cmd} 2>&1`], { cwd: ROOT, maxBuffer: 1 << 28 }).then((r) => r.stdout); names.add(one);
    const image = () => sh(`${E} inspect ${one} --format '{{.Image}}'`), id = () => sh(`${E} inspect ${one} --format '{{.Id}}'`), healthy = async () => { for (let i = 0; i < 60; i++) { if (sh(`${E} inspect ${one} --format '{{.State.Health.Status}}'`) === "healthy") return; await sleep(1000); } throw new Error("never healthy"); };
    quiet(`${c} down --volumes`); quiet(`${E} rmi -f ${own}`);
    try {
      assert.match(sh(`${E} compose -p bb-check --env-file ${env} config`), /image: localhost\/burburinho\n[^]*pull_policy: build/);
      const said = await run(`${c} up -d`); await ready(one); assert.doesNotMatch(said, /pull(ing|ed)?\b.*burburinho|burburinho.*\bpull/i, said); await healthy();
      assert.equal(sh(`${E} exec ${one} id -u`), "1000"); assert.notEqual(quiet(`${E} exec ${one} touch /app/x`), 0, "read-only"); assert.match(logs(one), /New database/);
      ok("compose: first `up -d` builds the local source, fetches no Burburinho image, and becomes healthy");
      const x = await fill(); await run(`${c} restart`); await ready(one); await same(x, "compose: restart");
      const was = id(); await run(`${c} up -d`); assert.equal(id(), was); ok("compose: `up -d` again without a change keeps the running container");
      const y = await socket({ t: "hello-audience", slug: x.seen.p.slug, deviceId: "d1" }), t = Date.now(); await run(`${c} stop`); const ms = Date.now() - t; await sleep(100);
      assert.equal(sh(`${E} inspect ${one} --format '{{.State.ExitCode}}'`), "0"); assert.equal(y.code(), 1012); assert.match(logs(one), /SIGTERM: stopping\nStopped/); assert.ok(ms < 8000, `${ms} ms`); ok(`compose: stop with a phone connected is clean, ${(ms / 1000).toFixed(1)} s`);
      const saved = join(tmp, "compose.tgz"); sh(command("tar -czf", saved, vol, own)); await run(`${c} start`); await ready(one); await api(`/api/presentations/${x.id}`, "PUT", { title: "Changed after the backup" });
      await run(`${c} down`); await run(`${c} up -d`); await ready(one); assert.notEqual(id(), was); assert.equal((await api(`/api/presentations/${x.id}`)).title, "Changed after the backup"); ok("compose: down and up, a new container with the same data");
      await run(`${c} down`); sh(command("sh -c", saved, vol, own)); await run(`${c} up -d`); await ready(one); await same(x, "compose: backup and restore with the commands in INSTALL.md");
      await run(`${c} down`);
      // A ready-made image: used as it is, never built, and a missing one is an error.
      const built = image.bind(null), ready2 = `BURBURINHO_IMAGE=${IMAGE} ${E} compose -p bb-check --env-file ${env} -f compose.yaml -f compose.image.yaml`; sh(`${E} rmi -f ${own}`);
      await run(`${ready2} up -d`); await ready(one); assert.equal(built().replace("sha256:", ""), sh(`${E} image inspect ${IMAGE} --format '{{.Id}}'`).replace("sha256:", "")); assert.notEqual(quiet(`${E} image inspect ${own}`), 0); await same(x, "compose with a ready-made image: that image, no build, same data"); await run(`${ready2} down`);
      assert.notEqual(quiet(ready2.replace(IMAGE, "localhost/bb-check-missing") + " up -d"), 0); ok("compose with a ready-made image that does not exist: an error, and nothing is built in its place");
    } finally { quiet(`${c} down --volumes`); quiet(`${E} rmi -f ${own}`); }
  } else console.log("NOT RUN  compose.yaml itself: this engine has no Compose provider");
} catch (e) { failed = true; console.error(e); for (const n of names) { const l = logs(n); if (!/no such container|no container/i.test(l)) console.error(n, l); } }
finally { for (const n of names) rm(n); quiet(`${E} volume rm ${VOLUME} ${VOLUME}-2`); quiet(`${E} rmi ${IMAGE}`); rmSync(tmp, { recursive: true, force: true }); }
console.log(failed ? "FAILED" : "container: all checks that ran passed"); process.exit(failed ? 1 : 0);
