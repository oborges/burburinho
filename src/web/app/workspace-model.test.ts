import { test } from "node:test";
import assert from "node:assert/strict";
import { byAge, find, inSection, pathOf, sectionAt, SECTIONS, sorted } from "./workspace-model.ts";
import { formatWhen } from "../common/i18n.ts";
import type { WorkspaceItem } from "../../shared/workspace.ts";

const NOW = new Date(2027, 0, 15, 14, 0).getTime(), DAY = 86_400_000;
const item = (title: string, days: number, people: number | null = null, slideTitles: string[] = []): WorkspaceItem =>
  ({ id: title, title, theme: "daylight", code: "", slug: "", updatedAt: NOW - days * DAY, slideTitles, cover: null, presented: people === null ? null : { at: NOW - days * DAY, people } });
const names = (l: { title: string }[]) => l.map((x) => x.title);

test("search ignores accents, case and word order, and finds questions after titles", () => {
  const list = [item("Retro", 1, null, ["Intro", "O que aprendemos sobre segurança?"]), item("Workshop de Segurança", 2), item("Town hall", 3)];
  const found = find(list, " SEGURANCA ");
  assert.deepEqual(found.map((f) => [f.item.title, f.slide]), [["Workshop de Segurança", null], ["Retro", 1]]);
  assert.equal(find(list, "segurança workshop").length, 1); assert.equal(find(list, "  ").length, 3); assert.equal(find(list, "hall retro").length, 0);
});
test("sorting keeps presentations nobody joined last", () => {
  const list = [item("b 10", 3, 5), item("B 2", 1), item("á", 2, 90)];
  assert.deepEqual(names(sorted(list, "title", "en")), ["á", "B 2", "b 10"]); assert.deepEqual(names(sorted(list, "people", "en")), ["á", "b 10", "B 2"]);
  assert.deepEqual(names(sorted(list, "edited", "en")), ["B 2", "á", "b 10"]); assert.deepEqual(names(sorted(list, "presented", "en")), ["á", "b 10", "B 2"]);
});
test("drafts and presented split the list exactly", () => {
  const list = [item("a", 1), item("b", 1, 0), item("c", 1, 3)];
  assert.equal(list.filter((p) => inSection(p, "drafts")).length + list.filter((p) => inSection(p, "presented")).length, 3);
});
test("date groups have no gaps and no empty headings", () => {
  const g = byAge([0, 6, 7, 30, 31, 400].map((d) => ({ item: item(String(d), d) })), NOW);
  assert.deepEqual(g.map((x) => [x.age, x.list.length]), [["week", 2], ["month", 2], ["older", 2]]);
  assert.equal(byAge([{ item: item("x", 0) }], NOW).length, 1);
});
test("each section has its own address", () => { for (const s of SECTIONS) assert.equal(sectionAt(pathOf(s)), s); assert.equal(sectionAt("/app/anything"), "all"); });
test("times read naturally in both languages", () => {
  const en = (ms: number, inline = false) => formatWhen(NOW - ms, { now: NOW, l: "en", inline }), pt = (ms: number, inline = false) => formatWhen(NOW - ms, { now: NOW, l: "pt-BR", inline });
  assert.equal(en(20_000), "just now"); assert.equal(en(-5000), "just now"); assert.equal(en(14 * 60_000), "14 minutes ago"); assert.equal(en(3 * 3_600_000), "3 hours ago"); assert.equal(en(15 * 3_600_000), "yesterday");
  assert.equal(en(35 * DAY), "Dec 11"); assert.equal(en(35 * DAY, true), "on Dec 11"); assert.equal(en(400 * DAY), "Dec 11, 2025");
  assert.equal(pt(14 * 60_000), "há 14 minutos"); assert.equal(pt(DAY), "ontem"); assert.equal(pt(35 * DAY, true), "em 11 de dez.");
});
