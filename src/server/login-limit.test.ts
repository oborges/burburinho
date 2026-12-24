import { test } from "node:test";
import assert from "node:assert/strict";
import { newSlide } from "../shared/slides.ts";
import { clientAddress, LoginLimit, REFILL_MS, TRIES } from "./login-limit.ts";
import { PASSWORD, startServer } from "./testing/harness.ts";

test("the allowance runs out, comes back by itself, and is never lost for good", () => {
  let now = 1_800_000_000_000; const l = new LoginLimit(() => now);
  for (let i = 0; i < TRIES; i++) { assert.equal(l.wait("a"), 0); l.failed("a"); }
  assert.equal(l.wait("a"), REFILL_MS / 1000); assert.equal(l.wait("b"), 0, "another address is not affected");
  now += REFILL_MS - 1000; assert.equal(l.wait("a"), 1); now += 1000; assert.equal(l.wait("a"), 0);
  l.failed("a"); assert.equal(l.wait("a"), REFILL_MS / 1000, "one more try, not ten");
  // A machine that never stops trying: one guess in 30 seconds, and the wait never grows.
  let guesses = 0; for (const end = now + 24 * 3600_000; now < end; now += 1000) { if (!l.wait("a")) { l.failed("a"); guesses++; } assert.ok(l.wait("a") <= REFILL_MS / 1000); }
  assert.ok(guesses <= 24 * 120 + 1, `${guesses} in a day`);
  now += TRIES * REFILL_MS; for (let i = 0; i < TRIES; i++) { assert.equal(l.wait("a"), 0); l.failed("a"); }
  now -= 3600_000; assert.ok(l.wait("a") <= REFILL_MS / 1000, "a clock set back does not lengthen the wait");
});

test("many addresses cannot fill the memory", () => {
  const l = new LoginLimit(); for (let i = 0; i < 25_000; i++) l.failed(`x${i}`); assert.equal(l.size, 10_000);
});

test("X-Forwarded-For counts only as far as the proxies are ours", () => {
  const at = (f: string | undefined, n: number, socket = "10.0.0.2") => clientAddress(socket, f, n);
  assert.equal(at("203.0.113.9", 0), "10.0.0.2", "not believed unless asked to");
  assert.equal(at("203.0.113.9", 1), "203.0.113.9"); assert.equal(at("1.1.1.1, 203.0.113.9", 1), "203.0.113.9", "what the visitor wrote comes first and is ignored");
  assert.equal(at("1.1.1.1, 203.0.113.9, 10.0.0.1", 2), "203.0.113.9"); assert.equal(at(undefined, 1), "10.0.0.2"); assert.equal(at("203.0.113.9", 2), "10.0.0.2", "fewer entries than proxies");
  assert.equal(at("203.0.113.9:5000", 1), "203.0.113.9"); assert.equal(at(undefined, 0, "::ffff:10.0.0.2"), "10.0.0.2");
  const home = at("2001:db8:1:2:3:4:5:6", 1); assert.equal(at("2001:0DB8:1:2::9", 1), home, "one home, one allowance"); assert.equal(at("[2001:db8:1:2::9]:443", 1), home); assert.notEqual(at("2001:db8:1:3::9", 1), home);
  assert.equal(at("x".repeat(5000), 1).length, 64);
});

const post = (base: string, password: unknown, headers: Record<string, string> = {}) => fetch(`${base}/api/login`, { method: "POST", headers, body: JSON.stringify({ password }) });
const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]);

test("guessing is stopped, and nobody else notices: audience, presenter, projector, a browser that was here before", async (t) => {
  const s = await startServer(); t.after(() => s.stop()); const p = await s.deck([newSlide("multiple_choice")]), q = p.slides[0] as any;
  const before = cookies(await post(s.base, PASSWORD)), device = before.find((c) => c.startsWith("burburinho_device="))!; assert.equal(before.length, 2);
  // All at once, so that no guess slips through while another is being checked.
  const codes = (await Promise.all(Array.from({ length: 60 }, (_, i) => post(s.base, `guess ${i}`)))).map((r) => r.status);
  assert.equal(codes.filter((c) => c === 401).length, TRIES); assert.equal(codes.filter((c) => c === 429).length, 60 - TRIES);
  const no = await post(s.base, PASSWORD); assert.equal(no.status, 429, "the right password is not looked at either"); assert.equal(no.headers.getSetCookie().length, 0);
  assert.ok(Number(no.headers.get("retry-after")) >= 1 && Number(no.headers.get("retry-after")) <= 30); assert.deepEqual(await no.json(), { error: "Too many attempts" });
  assert.equal((await post(s.base, PASSWORD, { "x-forwarded-for": "198.51.100.7" })).status, 429, "an invented address does not help");
  // The same address, all other people:
  assert.equal((await s.api("/api/presentations")).status, 200);
  const presenter = await s.presenter(p.id), phones = await Promise.all(Array.from({ length: 30 }, (_, i) => s.audience(p.slug, `d${i}`)));
  for (const [i, c] of phones.entries()) { await c.until((x) => x.slide?.id === q.id); assert.equal((await c.answer({ id: `a${i}`, slideId: q.id, payload: { choices: [q.config.options[0].id] } })).ok, true); }
  assert.equal((await s.api(`/api/join/${p.code}`, "GET", undefined, {})).status, 200); presenter.close(); phones.forEach((c) => c.close());
  assert.equal((await post(s.base, PASSWORD, { cookie: device })).status, 200, "a browser that logged in before has its own allowance");
  // That cookie is an allowance, not a login, and it cannot be made up or used without end.
  assert.equal((await s.api("/api/presentations", "GET", undefined, { cookie: device })).status, 401);
  assert.equal((await post(s.base, PASSWORD, { cookie: `burburinho_device=${"a".repeat(32)}.${"b".repeat(64)}` })).status, 429);
  const own = []; for (let i = 0; i < TRIES + 1; i++) own.push((await post(s.base, "wrong", { cookie: device })).status); assert.deepEqual(own, [...Array(TRIES).fill(401), 429]);
});

test("behind a known proxy each visitor has an allowance, and right passwords cost nothing", async (t) => {
  const s = await startServer({ env: { TRUSTED_PROXIES: "1" } }); t.after(() => s.stop()); const from = (a: string) => ({ "x-forwarded-for": a });
  for (let i = 0; i < TRIES * 3; i++) assert.equal((await post(s.base, PASSWORD, from("203.0.113.1"))).status, 200, "a whole office signs in from one address");
  for (let i = 0; i < TRIES; i++) assert.equal((await post(s.base, "wrong", from(`1.2.3.${i}, 203.0.113.1`))).status, 401);
  assert.equal((await post(s.base, PASSWORD, from("9.9.9.9, 203.0.113.1"))).status, 429); assert.equal((await post(s.base, PASSWORD, from("203.0.113.2"))).status, 200);
});
