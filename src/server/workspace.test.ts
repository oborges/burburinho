// The workspace API over HTTP: summaries, live sessions, trash and restore. Synthetic data only.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { startServer, sleep } from "./testing/harness.ts";
import type { Slide } from "../shared/types.ts";
import type { LiveItem, TrashItem, WorkspaceItem } from "../shared/workspace.ts";

const server = await startServer();
after(() => server.stop());

const choice = (id: string, question: string) => ({ id, type: "multiple_choice", notes: "SECRET-NOTE", config: { question, options: [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }], multiple: false, showPercent: true, chart: "bars" } }) as Slide;
const title = { id: "t", type: "text", config: { heading: "Welcome", body: "" } } as Slide;
const list = async () => (await server.api("/api/workspace")).body as { presentations: WorkspaceItem[]; trash: number; live: LiveItem[] };
const item = async (id: string) => (await list()).presentations.find((p) => p.id === id);
const trash = async () => (await server.api("/api/trash")).body as TrashItem[];
async function answered(name: string) {
  const p = await server.deck([title, choice("q", "Which one?")], name);
  const presenter = await server.presenter(p.id); presenter.send({ t: "goto", index: 1 });
  const phone = await server.audience(p.slug, "d1"); await phone.until((s) => s.live.slideIndex === 1);
  phone.send({ t: "respond", id: `${p.id}-r`, slideId: "q", payload: { choices: ["b"] } });
  await presenter.until((s) => s.counts.responded === 1);
  return { p, presenter, phone };
}

test("every workspace route needs the presenter login", async () => {
  const p = await server.deck([title]);
  for (const [path, method] of [["/api/workspace", "GET"], ["/api/live", "GET"], ["/api/trash", "GET"], [`/api/trash/${p.id}/restore`, "POST"], [`/api/presentations/${p.id}`, "DELETE"]])
    assert.equal((await server.api(path, method, undefined, {})).status, 401, path);
});

test("a draft shows its first slide; once people answer, the first answered question with the real results", async () => {
  const draft = await server.deck([title, choice("q", "Which one?")], "Draft");
  const d = (await item(draft.id))!;
  assert.equal(d.presented, null); assert.equal(d.cover!.slide.id, "t"); assert.equal(d.cover!.results, null); assert.deepEqual(d.slideTitles, ["Welcome", "Which one?"]);
  const { p, presenter, phone } = await answered("Presented");
  const i = (await item(p.id))!;
  assert.equal(i.presented!.people, 1); assert.equal(i.cover!.slide.id, "q"); assert.deepEqual(i.cover!.results, { counts: { a: 0, b: 1 }, voters: 1 });
  assert.ok(!JSON.stringify(await list()).includes("SECRET-NOTE"), "speaker notes stay out of the list");
  presenter.close(); phone.close();
});

test("a session is live only while it is really being presented", async () => {
  const p = await server.deck([title, choice("q", "Which one?")], "Live");
  const now = async () => ((await server.api("/api/live")).body as LiveItem[]).find((l) => l.id === p.id);
  const phone = await server.audience(p.slug, "d1");
  assert.equal(await now(), undefined, "a phone alone does not start a session");
  const presenter = await server.presenter(p.id); presenter.send({ t: "next" }); await presenter.until((s) => s.live.slideIndex === 1);
  const l = (await now())!; assert.deepEqual([l.slideIndex, l.slideCount, l.participants, l.responded, l.presenting, l.cover!.slide.id], [1, 2, 1, 0, true, "q"]);
  presenter.close(); await sleep(100); assert.equal((await now())!.presenting, false, "people are still here");
  phone.close(); await sleep(100); assert.equal(await now(), undefined);
  const reopened = Date.now(), again = await server.presenter(p.id); assert.ok((await now())!.startedAt >= reopened, "reopening counts from now"); again.close();
});

test("trash: no access while it is there, and restoring brings back the same link, code and results", async () => {
  const { p, presenter, phone } = await answered("Kept"), before = (await item(p.id))!;
  const session = (await server.api(`/api/presentations/${p.id}/sessions`)).body[0], results = `/api/presentations/${p.id}/sessions/${session.id}/results`;
  const saved = (await server.api(results)).body;
  const token = (await server.api(`/api/presentations/${p.id}/projector`, "POST")).body.token;
  assert.equal((await server.api(`/api/presentations/${p.id}`, "DELETE")).status, 200); await sleep(150);
  assert.equal(presenter.closed?.code, 4004); assert.equal(phone.closed?.code, 4004);

  const t = (await trash()).find((x) => x.id === p.id)!;
  assert.ok(Math.abs(t.deletedAt - Date.now()) < 5000); assert.equal(t.presented!.people, 1); assert.deepEqual(t.cover, before.cover);
  assert.equal(await item(p.id), undefined); assert.equal((await list()).live.some((l) => l.id === p.id), false);
  assert.equal((await server.api(`/api/join/${p.code}`)).status, 404);
  for (const path of [`/api/presentations/${p.id}`, results, `/api/presentations/${p.id}/sessions`]) assert.equal((await server.api(path)).status, 404, path);
  assert.equal((await server.api(`/api/presentations/${p.id}/projector`, "POST")).status, 404);
  for (const hello of [{ t: "hello-audience", slug: p.slug, deviceId: "d1" }, { t: "hello-projector", token }, { t: "hello-presenter", presentationId: p.id }]) {
    const c = await server.raw({ cookie: server.cookie }); c.send(hello); await c.message((m) => m.t === "error"); assert.equal(c.state, undefined); c.close();
  }

  assert.equal((await server.api(`/api/trash/${p.id}/restore`, "POST")).status, 200);
  assert.deepEqual(await item(p.id), before, "exactly as it was"); assert.ok(!(await trash()).some((x) => x.id === p.id));
  assert.deepEqual((await server.api(results)).body, saved); assert.equal((await server.api(`/api/join/${p.code}`)).body.slug, p.slug);
  const again = await server.audience(p.slug, "d1"); again.close();
  assert.equal((await server.api(`/api/trash/${p.id}/restore`, "POST")).status, 404, "restoring twice is harmless");
  assert.equal((await server.api("/api/trash/nope/restore", "POST")).status, 404);
});

test("nothing leaves the trash by itself, also after a restart", async () => {
  const own = await startServer();
  try {
    const p = await own.deck([title]); await own.api(`/api/presentations/${p.id}`, "DELETE"); await own.restart();
    assert.equal((await own.api("/api/workspace")).body.trash, 1); assert.equal((await own.api("/api/trash")).body[0].id, p.id);
  } finally { await own.stop(); }
});

test("results and export keep the raw ranking: total scores and voters in the results, each person's order in the CSV", async () => {
  const ranking = { id: "r", type: "ranking", config: { question: "Order?", items: ["a", "b", "c"].map((id) => ({ id, label: id.toUpperCase() })) } } as Slide;
  const p = await server.deck([ranking], "Ranked"), presenter = await server.presenter(p.id);
  const phones = [await server.audience(p.slug, "d1"), await server.audience(p.slug, "d2")];
  phones[0].send({ t: "respond", id: "r1", slideId: "r", payload: { order: ["b", "a", "c"] } }); phones[1].send({ t: "respond", id: "r2", slideId: "r", payload: { order: ["c"] } });
  await presenter.until((s) => s.counts.responded === 2);
  const session = (await server.api(`/api/presentations/${p.id}/sessions`)).body[0], base = `/api/presentations/${p.id}/sessions/${session.id}`;
  assert.deepEqual((await server.api(`${base}/results`)).body.slides[0].aggregate, { scores: { a: 2, b: 3, c: 4 }, voters: 2 });
  const csv = await (await fetch(`${server.base}${base}/export.csv`, { headers: { cookie: server.cookie } })).text();
  assert.match(csv, /1\. B; 2\. A; 3\. C/); assert.match(csv, /,1\. C,/);
  presenter.close(); phones.forEach((c) => c.close());
});
