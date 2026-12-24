import { test } from "node:test";
import assert from "node:assert/strict";
import { answersTo, clockAhead, emptyBox, messageOf, put, read, reconcile, settle, type Entry } from "./outbox.ts";

const entry = (id: string, revision = "r1", slideId = "s1"): Entry => ({ id, slideId, revision, payload: { choices: ["a"] }, said: ["A Yes"], question: "One?" });

test("an answer is confirmed by its ack or by a state that lists it, and by nothing else", () => {
  const b = put(emptyBox, entry("x"));
  assert.deepEqual(answersTo(b, { slideId: "s1", revision: "r1", mine: [] }), [], "sent is not confirmed");
  assert.deepEqual(answersTo(settle(b, { id: "x", ok: true }).box, { slideId: "s1", revision: "r1", mine: [] }), [{ id: "x", said: ["A Yes"] }]);
  const seen = reconcile(b, [{ id: "x" }]); assert.equal(seen.waiting.length, 0); assert.equal(seen.accepted.x.said[0], "A Yes");
  assert.equal(reconcile(b, [{ id: "other" }]), b);
});

test("a refused answer leaves for good; a server failure keeps it with the same id", () => {
  const b = put(emptyBox, entry("x"));
  for (const code of ["changed", "outdated", "moved", "closed", "time", "opening", "ended", "invalid"] as const) { const r = settle(b, { id: "x", ok: false, code }); assert.equal(r.box.waiting.length, 0, code); assert.equal(r.outcome?.code, code); assert.deepEqual(r.box.accepted, {}); }
  const failed = settle(b, { id: "x", ok: false }); assert.equal(failed.outcome?.code, "failed"); assert.deepEqual(failed.box.waiting.map(messageOf), [messageOf(entry("x"))]);
  assert.equal(settle(b, { id: "unknown", ok: true }).outcome, null);
});

test("an answer is always sent as it was given", () => {
  const b = read(JSON.stringify(put(emptyBox, entry("x", "old", "before"))));
  assert.deepEqual(messageOf(b.waiting[0]), { t: "respond", id: "x", slideId: "before", payload: { choices: ["a"] }, revision: "old" });
});

test("a confirmation belongs to its question: not to another session, round or wording", () => {
  const b = settle(put(emptyBox, entry("x")), { id: "x", ok: true }).box;
  assert.equal(answersTo(b, { slideId: "s1", revision: "r2", mine: [] }).length, 0);
  assert.equal(answersTo(b, { slideId: "s2", revision: "r1", mine: [] }).length, 0);
  assert.deepEqual(answersTo(b, { slideId: "s1", revision: "r2", mine: [{ id: "x" }] }), [{ id: "x", said: ["A Yes"] }], "a typo corrected after the answer keeps it");
  assert.deepEqual(answersTo(emptyBox, { slideId: "s1", revision: "r1", mine: [{ id: "y" }] }), [{ id: "y", said: null }], "answered in another tab");
});

test("storage that is missing, broken or from something else is an empty box", () => {
  for (const x of [null, "", "{", "[]", "null", '{"waiting":[{"id":1}]}', '{"accepted":{"a":3}}']) assert.deepEqual(read(x), { waiting: [], accepted: {} }, String(x));
});

test("the time left follows the server's clock", () => {
  const q = { phase: "question", startedAt: 100_000, endsAt: 120_000 };
  assert.equal(clockAhead(0, q, 160_000, true, 3000), 60_000, "a phone one minute ahead");
  assert.equal(clockAhead(0, q, 110_000, false, 3000), 0, "joined halfway, clock plausible");
  assert.equal(clockAhead(0, q, 160_000, false, 3000), 40_000, "joined halfway, clock impossible: at least this wrong");
  assert.equal(clockAhead(0, q, 70_000, false, 3000), -30_000);
  assert.equal(clockAhead(0, { phase: "countdown", startedAt: 0, endsAt: 103_000 }, 105_000, true, 3000), 5000);
  assert.equal(clockAhead(7, null, 1, true, 3000), 7); assert.equal(clockAhead(7, { ...q, phase: "reveal" }, 1, true, 3000), 7);
});
