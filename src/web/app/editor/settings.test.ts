import { test } from "node:test";
import assert from "node:assert/strict";
import { SLIDES, newSlide } from "../../../shared/slides.ts";
import type { Slide, SlideType } from "../../../shared/types.ts";
import { setLocale } from "../../common/i18n.ts";
import { percentOf, sentenceOf, settingsOf, summary, withSetting } from "./settings.ts";

const TYPES = Object.keys(SLIDES) as SlideType[];
/** What the author writes on the slide itself, not a setting. */
const CONTENT = new Set(["question", "options", "statements", "items", "image", "correctId", "answers", "title", "heading", "body"]);
const both = (f: () => void) => { for (const l of ["en", "pt-BR"] as const) { setLocale(l); f(); } setLocale("en"); };

test("every field of every slide type is a setting or content, and no setting invents a field", () => {
  for (const type of TYPES) {
    const s = newSlide(type), fields = new Set(Object.keys(s.config)), set = new Set<string>();
    for (const x of settingsOf(s)) for (const k of Object.keys(x.write(x.options?.at(-1)?.value ?? "3"))) { assert.ok(fields.has(k), `${type}.${x.id} writes ${k}`); set.add(k); }
    for (const f of fields) assert.ok(set.has(f) !== CONTENT.has(f), `${type}.${f} must be a setting or content`);
  }
});

test("writing what was read changes nothing", () => {
  for (const type of TYPES) { const s = newSlide(type); for (const x of settingsOf(s)) assert.deepEqual(withSetting(s, x, x.value), s, `${type}.${x.id}`); }
});

test("each option reads back as itself", () => {
  for (const type of TYPES) for (const x of settingsOf(newSlide(type))) for (const o of x.options ?? []) { const n = withSetting(newSlide(type), x, o.value); assert.equal(settingsOf(n).find((y) => y.id === x.id)!.value, o.value, `${type}.${x.id}=${o.value}`); }
});

test("the sentence shows only settings the inspector has, in both languages, with no stray placeholder", () => both(() => {
  for (const type of TYPES) {
    const s = newSlide(type), ids = settingsOf(s).map((x) => x.id), pieces = sentenceOf(s);
    for (const p of pieces) if (typeof p !== "string") assert.ok(ids.includes(p.id));
    assert.doesNotMatch(summary(s), /[{}]|undefined/, type); assert.match(summary(s), /\.$/, type);
  }
}));

test("both languages put the same settings in the sentence", () => {
  const at = (l: "en" | "pt-BR", t: SlideType) => { setLocale(l); return sentenceOf(newSlide(t)).flatMap((p) => (typeof p === "string" ? [] : p.id)).sort(); };
  for (const type of TYPES) assert.deepEqual(at("pt-BR", type), at("en", type), type); setLocale("en");
});

test("limits hold: ranges never cross, time stays between 5 and 300, nonsense changes nothing", () => {
  const one = (s: Slide, id: string, v: string) => withSetting(s, settingsOf(s).find((x) => x.id === id)!, v).config as any;
  const sc = newSlide("scales"); assert.equal(one(sc, "min", "9").min, 4); assert.equal(one(sc, "min", "-50").min, -5); assert.equal(one(sc, "max", "99").max, 11); assert.equal(one(sc, "max", "").max, 5);
  const q = newSlide("quiz_choice"); assert.equal(one(q, "timeLimit", "1").timeLimit, 5); assert.equal(one(q, "timeLimit", "abc").timeLimit, 30);
  const g = newSlide("guess_number"); assert.equal(one(g, "min", "500").min, 99); assert.equal(one(g, "correct", "").correct, null); assert.equal(one(g, "correct", "42").correct, 42);
});

test("a saved value outside the usual choices is kept and shown", () => {
  const s = newSlide("word_cloud"); s.config.maxPerPerson = 7;
  const x = settingsOf(s)[0]; assert.ok(x.options!.some((o) => o.value === "7")); assert.match(summary(s), /7 words/);
});

test("the sentence says what percentages are a share of", () => {
  const s = newSlide("multiple_choice"); Object.assign(s.config, { showPercent: true, multiple: true, chart: "dots" });
  assert.equal(percentOf(s.config), "people"); assert.match(summary(s), /percentages of people/);
  s.config.chart = "donut"; assert.equal(percentOf(s.config), "choices"); assert.match(summary(s), /percentages of choices/);
  s.config.multiple = false; assert.equal(percentOf(s.config), "votes"); assert.match(summary(s), /with percentages\./);
});
