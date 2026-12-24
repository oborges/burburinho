import { test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { legacyTheme, stage } from "../../../design/system/tokens/tokens.ts";
import { THEMES } from "../../shared/types.ts";
import { color, stageFor } from "./theme.ts";

test("every saved theme keeps selecting its stage", () => {
  assert.equal(stageFor("daylight"), "paper");
  assert.equal(stageFor("midnight"), "night");
  assert.equal(stageFor("meadow"), "meadow");
  assert.equal(stageFor("ember"), "ember");
});
test("unknown, missing or inherited keys fall back to Paper", () => {
  for (const v of [undefined, null, "", "neon", "constructor", "__proto__"]) assert.equal(stageFor(v), "paper");
});
test("the original ids stay first, and every id people can choose has a stage", () => {
  assert.deepEqual(Object.keys(legacyTheme), ["daylight", "midnight", "meadow", "ember", "sea", "lagoon", "mango", "guava", "grape", "contrast"]);
  assert.deepEqual(Object.keys(legacyTheme), [...THEMES]);
});
test("answer colours cover six answers, then repeat", () => {
  assert.equal(color(0), "var(--stage-data-1)");
  assert.equal(color(5), "var(--stage-data-6)");
  assert.equal(color(6), "var(--stage-data-1)");
  for (const s of Object.values(stage)) assert.equal(s.data.length, 6);
});
test("the stage pairs production uses are readable in every theme", () => {
  const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [id, s] of Object.entries(stage)) {
    const text: [string, string, string][] = [["ink on soft", s.ink, s.soft], ["ink2 on bg", s.ink2, s.bg], ["ink2 on soft", s.ink2, s.soft], ["ink2 on surface", s.ink2, s.surface], ["button text on accent", s.bg, s.accent], ["code on join card", s.accent, s.surface],
      ...s.data.map((d, i): [string, string, string] => [`text on data ${i + 1}`, s.bg, d])];
    for (const [name, a, b] of text) assert.ok(ratio(a, b) >= 4.5, `${id}: ${name} is ${ratio(a, b).toFixed(2)}`);
  }
});
test("no screen uses the removed --c0..--c7 colours; a missing variable silently draws nothing", () => {
  for (const f of globSync("src/web/**/*.{ts,tsx,css}")) if (!f.endsWith(".test.ts")) assert.doesNotMatch(readFileSync(f, "utf8"), /var\(--c(\d|\$\{)/, f);
});
