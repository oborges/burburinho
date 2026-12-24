// Both languages are complete, and no screen says something that is not in them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { scan, FILES } from "../../../design/tools/untranslated.ts";
import { EN_CHART, PT_CHART } from "../../../design/system/components/chart-text.ts";
import { EN_ANSWER, describeAnswer } from "../../shared/answers.ts";
import { SLIDES } from "../../shared/slides.ts";
import * as phone from "../audience/strings.ts";
import * as presenter from "./i18n.ts";

const SETS = { presenter: presenter.DICTIONARIES, phone: phone.DICTIONARIES } as Record<string, Record<"en" | "pt-BR", Record<string, string>>>;
/** The same in both languages, on purpose. Anything else that is equal was probably forgotten. */
const SAME = new Set(["opt.pct", "cat.quiz", "chk.ok", "ph.number", "item.named", "item.item", "in.slide", "ed.slides", "col.slides", "slides.one", "slides.other", "card.match", "st.slides", "pk.s.slides", "cmd.slide", "view.qr", "res.one", "res.slide", "results.rank.item", "item", "word.mine"]);
const holes = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();

test("every text exists in both languages, with the same values in it", () => {
  const forgotten: string[] = [];
  for (const [name, d] of Object.entries(SETS)) {
    assert.deepEqual(Object.keys(d["pt-BR"]).sort(), Object.keys(d.en).sort(), name);
    for (const [k, en] of Object.entries(d.en)) {
      const pt = d["pt-BR"][k];
      assert.ok(pt.trim() && en.trim(), `${k} is empty`);
      assert.deepEqual(holes(pt).filter((h) => h !== "{stepAgain}"), holes(en), `${name}: ${k}`);
      if (!SAME.has(k) && pt === en) forgotten.push(`${name}: ${k} = ${en}`);
      assert.doesNotMatch(pt + en, / {2}|\.\.\.| [,.;:?!]/, `${name}: ${k} has wrong spaces or dots`);
    }
  }
  assert.deepEqual(forgotten, []);
});

test("charts have the same words, and the same kind of words, in both languages", () => {
  assert.deepEqual(Object.keys(PT_CHART).sort(), Object.keys(EN_CHART).sort());
  for (const k of Object.keys(EN_CHART) as (keyof typeof EN_CHART)[]) assert.equal(typeof PT_CHART[k], typeof EN_CHART[k], k);
  assert.equal(PT_CHART.votes(1), "1 voto"); assert.equal(PT_CHART.votes(1480), "1.480 votos"); assert.equal(EN_CHART.votes(1480), "1,480 votes");
});

/** Written in the code and right to be there. Setting keys (`set.*`) are looked up where they are drawn. */
const MEANT = [/ {2}label {2}Burburinho$/, / {2}title {2}Burburinho$/, / {2}(label|placeholder) {2}set\.\w+$/, /Inspector\.tsx {2}text {2}notes$/, / {2}sending {2}idle$/, /Request failed/, /^src\/shared\/slides\.ts/, /^design\/system\/components/];
test("no screen has text outside the dictionaries", () => {
  const found = scan(FILES()).map((f) => `${f.file}  ${f.kind}  ${f.text}`).filter((x) => !MEANT.some((m) => m.test(x)));
  assert.deepEqual(found, []);
});

test("the CSV keeps its English words, whatever the language of the screen", () => {
  assert.deepEqual(Object.values(SLIDES).map((s) => s.label), ["Multiple choice", "Word cloud", "Open ended", "Scales", "Ranking", "Q&A", "Guess the number", "100 points", "2×2 grid", "Pin on image", "Quiz: select answer", "Quiz: type answer", "Leaderboard", "Text"]);
  const guess = { id: "a", type: "guess_number", config: { question: "", min: 0, max: 9, step: 0.5, correct: null, tolerance: 0 } } as Parameters<typeof describeAnswer>[0];
  assert.equal(describeAnswer(guess, { value: 3.5 }), "3.5");
  assert.equal(describeAnswer(guess, { value: 3.5 }, { ...EN_ANSWER, number: (n) => n.toLocaleString("pt-BR") }), "3,5");
});
