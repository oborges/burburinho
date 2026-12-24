// Turns a run of capture-portuguese.ts into what step-10.html shows: pictures as WebP and one data file that puts every
// text beside its screen, with the English entry and the name of the entry. Needs `cwebp` (brew install webp).
// Usage: node design/tools/build-portuguese-review.ts <capture dir> [out=design/screenshots/phase6/step10]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { EN_CHART, PT_CHART } from "../system/components/chart-text.ts";
import { DICTIONARIES as PHONE } from "../../src/web/audience/strings.ts";
import { DICTIONARIES as DESK } from "../../src/web/common/i18n.ts";

type Captured = { id: string; area: string; name: string; w: number; h: number; texts: { text: string; keys: string[]; how: "seen" | "label" }[] };
const from = resolve(process.argv[2]!), out = resolve(process.argv[3] ?? join(import.meta.dirname, "../screenshots/phase6/step10"));
const screens: Captured[] = JSON.parse(readFileSync(join(from, "screens.json"), "utf8"));
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, "pt"), { recursive: true });

/** id of a text → Portuguese, English, and whether numbers were filled in to make it readable. */
const texts: Record<string, { pt: string; en: string; example?: true; /** Other entries with the same Portuguese that no screen was traced to. */ also?: string[] }> = {};
const add = (id: string, pt: string, en: string, example?: true) => (texts[id] = { pt, en, ...(example && { example }) });
for (const [k, pt] of Object.entries(DESK["pt-BR"])) add(k, pt, (DESK.en as Record<string, string>)[k]!);
for (const [k, pt] of Object.entries(PHONE["pt-BR"])) add(`phone/${k}`, pt, (PHONE.en as Record<string, string>)[k]!);
const say = (v: unknown) => { const s = typeof v === "function" ? (v as (...a: unknown[]) => unknown)(5, 12, 100) : v; return Array.isArray(s) ? s.filter(Boolean).join(" / ") : String(s); };
for (const k of Object.keys(PT_CHART) as (keyof typeof PT_CHART)[]) if (k !== "lang") add(`chart.${k}`, say(PT_CHART[k]), say(EN_CHART[k]), typeof PT_CHART[k] === "function" ? true : undefined);

const shown = new Set<string>();
const list = screens.map((s) => {
  execFileSync("cwebp", ["-quiet", "-q", "84", join(from, `${s.id}.png`), "-o", join(out, "pt", `${s.id}.webp`)]);
  const entries = new Map<string, "seen" | "label">();
  for (const t of s.texts) for (const k of t.keys) {
    const id = (s.area === "phone" ? [`phone/${k}`, k] : [k, `phone/${k}`]).find((x) => texts[x]); assert.ok(id, `${s.id}: unknown entry ${k}`);
    if (entries.get(id) !== "seen") entries.set(id, t.how); shown.add(id);
  }
  return { id: s.id, area: s.area, name: s.name, w: s.w, h: s.h, texts: [...entries] };
});
const unseen = Object.keys(texts).filter((k) => {
  if (shown.has(k)) return false;
  const twin = [...shown].find((s) => texts[s].pt === texts[k].pt && s.startsWith("phone/") === k.startsWith("phone/")); if (twin) (texts[twin].also ??= []).push(k);
  return !twin;
});
writeFileSync(join(out, "texts.js"), `window.REVIEW = ${JSON.stringify({ texts, screens: list, unseen })};\n`);
console.log(`${list.length} screens, ${Object.keys(texts).length} texts, ${Object.keys(texts).length - unseen.length} of them read on a screen, ${unseen.length} only in the list`);
