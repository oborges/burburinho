import test from "node:test";
import assert from "node:assert/strict";
import { toolSpot, type Box } from "./tool-spot.ts";

const stage = { w: 840, h: 472 }, tool = { w: 92, h: 30 };
const over = (s: { x: number; y: number }, b: Box) => s.x < b.x + b.w && s.x + tool.w > b.x && s.y < b.y + b.h && s.y + tool.h > b.y;

test("in a dot column the toolbar covers neither the number above nor the count below", () => {
  const label = { x: 300, y: 340, w: 120, h: 20 }, text = [{ x: 300, y: 300, w: 80, h: 34 }, { x: 300, y: 364, w: 80, h: 14 }, { x: 480, y: 340, w: 120, h: 20 }, { x: 480, y: 300, w: 80, h: 34 }];
  const s = toolSpot(label, text, [], stage, tool)!;
  assert.ok(s); for (const b of [label, ...text]) assert.ok(!over(s, b));
});
test("a free place beats one over the dots, when it is about as near", () => {
  const s = toolSpot({ x: 40, y: 200, w: 160, h: 20 }, [], [{ x: 40, y: 160, w: 200, h: 36 }], stage, tool)!;
  assert.ok(s.y >= 224, JSON.stringify(s));
});
test("with text everywhere around it, there is no place on the slide", () => {
  assert.equal(toolSpot({ x: 300, y: 200, w: 160, h: 20 }, [{ x: 0, y: 0, w: 840, h: 472 }], [], stage, tool), null);
});
test("it never leaves the slide", () => {
  const s = toolSpot({ x: 4, y: 4, w: 100, h: 20 }, [], [], stage, tool)!;
  assert.ok(s.x >= 4 && s.y >= 4);
});
