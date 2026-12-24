import { test } from "node:test";
import assert from "node:assert/strict";
import { messageOf, noVotes, read, settled, tapped } from "./votes.ts";

test("a tap asks for a state, and tapping again before the reply asks for the opposite", () => {
  const a = tapped(noVotes("tab"), "r", false); assert.deepEqual(messageOf(a.votes, a.wish), { t: "upvote", responseId: "r", on: true, from: "tab", n: 1 });
  const b = tapped(a.votes, "r", false); assert.deepEqual(b.wish, { responseId: "r", on: false, n: 2 }); assert.equal(b.votes.waiting.length, 1);
  assert.equal(tapped(noVotes("tab"), "r", true).wish.on, false, "a confirmed vote is taken back");
});
test("only the reply to the newest request settles a vote", () => {
  const a = tapped(noVotes("tab"), "r", false), b = tapped(a.votes, "r", false), other = tapped(b.votes, "s", false).votes;
  assert.equal(settled(other, { responseId: "r", n: 1 }), null); assert.deepEqual(settled(other, { responseId: "r", n: 2 })!.waiting.map((w) => w.responseId), ["s"]);
  assert.equal(settled(noVotes("tab"), { responseId: "r", n: 1 }), null, "a second reply to the same request");
});
test("a reload keeps requests and their numbers; broken storage starts empty", () => {
  const { votes } = tapped(noVotes("tab"), "r", false); assert.deepEqual(read(JSON.stringify(votes), "new"), votes);
  for (const bad of [null, "", "[]", "{", '{"from":1}']) assert.deepEqual(read(bad, "new"), noVotes("new"));
  assert.deepEqual(read('{"from":"t","n":3,"waiting":[{"responseId":1}]}', "new").waiting, []);
});
