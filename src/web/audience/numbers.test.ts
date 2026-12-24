import { test } from "node:test";
import assert from "node:assert/strict";
import { plainNumber, readNumber } from "./numbers.ts";

test("a guess is read the way it was meant", () => {
  for (const [text, pt, n] of [["3,5", true, 3.5], ["3.5", true, 3.5], ["1.500", true, 1500], ["1.500,25", true, 1500.25], ["3.5", false, 3.5], ["3,5", false, 3.5], ["1,500", false, 1500], ["1995", true, 1995], ["-4", false, -4], ["−4", true, -4], [".5", false, 0.5], ["12.", false, 12]] as const) assert.equal(readNumber(text, pt), n, text);
  for (const bad of ["", "abc", "1e5", "--2", "1,2,3", "-"]) assert.ok(Number.isNaN(readNumber(bad, false)), bad);
  for (const n of [1995, 0.0005, -12.5, 1e6]) for (const pt of [true, false]) assert.equal(readNumber(plainNumber(n, pt), pt), n);
});
