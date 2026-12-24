// The approved projector type floor (DESIGN.md §5), checked for every piece of text by its role, at the editor's limits.
// At 1280×720: what the room reads or chooses ≥ 24px, vote percentages and totals ≥ 48px, everything else ≥ 18px.
// Nothing may be below it in silence: a slide that cannot hold its text at that size must say so (data-tight), and the
// presenter's controls must show the notice. Those slides are listed, with whether hiding the QR card solves them.
// Usage: node design/tools/check-type-floor.ts [report.json] [appRoot=.]   (needs a fresh `npx vite build`)
import { writeFileSync } from "node:fs";
import { STRESS } from "../fixtures/stress.ts";
import { Chrome } from "./chrome.ts";
import { quietCrowd, startFixtureServer, stillPage } from "./fixture-server.ts";
import { auditStage } from "../system/audit/stage-audit.ts";
import { TYPES } from "./stage-types.ts";

const srv = await startFixtureServer(process.argv[3] ?? "."), chrome = await Chrome.launch(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Row = { deck: string; slide: string; size: string; card: boolean; hidden: boolean; low: { text: string; px: number; floor: number }[]; tight: number | null; step: string; notice: boolean; findings: unknown[] };
const rows: Row[] = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : /./;
for (const deck of ["stressen", "stresspt", "daylight", "longen", "longpt"]) {
  const ids = deck.startsWith("stress") ? STRESS : TYPES, leave = await quietCrowd(srv.url, deck);
  for (const [w, h] of [[1280, 720], [1920, 1080]]) for (const card of [true, false]) for (const hidden of deck.startsWith("stress") && w === 1280 ? [false, true] : [false]) {
    if (!ids.some((t) => ONLY.test(`${deck}-${t}`))) continue;
    const p = await stillPage(chrome, w, h, { lang: deck.endsWith("pt") ? "pt-BR" : "en-US" }), press = (k: string) => p.eval(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true }))`).then(() => sleep(250));
    const open = (i: number) => p.goto(`${srv.url}/app/p/fx-${deck}/present?slide=${i}&view=stage${deck.endsWith("pt") ? "&lang=pt" : ""}`, 200);
    await open(1); if (!card) await press("i"); if (hidden) await press("h");
    for (const [i, slide] of ids.entries()) {
      if (!ONLY.test(`${deck}-${slide}`) || (hidden && !/bars|dots|donut|multi|count/.test(slide))) continue;
      await open(i);
      const a = (await p.eval<ReturnType<typeof auditStage>>(`(${auditStage.toString()})(".present")`))!;
      const t = await p.eval<{ tight: string | null; step: string; notice: boolean }>(`(() => { const e = document.querySelector("[data-tight]"), n = document.querySelector(".pc-tight"); return { tight: e?.dataset.tight ?? null, step: document.querySelector("[data-step]")?.dataset.step ?? "", notice: !!n && getComputedStyle(n).display !== "none" }; })()`);
      rows.push({ deck, slide, size: `${w}x${h}`, card, hidden, low: a.low, tight: t.tight === null ? null : Number(t.tight), step: t.step, notice: t.notice, findings: a.findings });
    }
    await open(1); if (!card) await press("i"); if (hidden) await press("h"); await p.close();
  }
  leave();
}
await chrome.close(); await srv.stop();
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
const name = (r: Row) => `${r.deck}/${r.slide}${r.hidden ? " hidden" : ""} ${r.size} ${r.card ? "with" : "without"} QR card`, silent = rows.filter((r) => r.low.length && (r.tight === null || !r.notice)), broken = rows.filter((r) => r.findings.length), alarm = rows.filter((r) => r.tight !== null && !r.low.length), tight = rows.filter((r) => r.low.length && r.tight !== null);
for (const r of silent) console.log(`FAIL below the floor in silence: ${name(r)}  ${r.low.map((l) => `${l.px}px of ${l.floor}: ${l.text}`).join(" | ").slice(0, 200)}`);
for (const r of broken) console.log(`FAIL text clipped or overlapping: ${name(r)}  ${JSON.stringify(r.findings[0])}`);
for (const r of alarm) console.log(`FAIL notice without a reason: ${name(r)}`);
for (const r of tight) console.log(`note needs more room: ${name(r)}  smallest ${Math.min(...r.low.map((l) => l.px))}px`);
console.log(`${rows.length} stages: ${rows.length - new Set([...silent, ...broken, ...tight]).size} at or above the floor, ${tight.length} announced to the presenter, ${silent.length} silent, ${broken.length} with clipped or overlapping text`);
process.exit(silent.length || broken.length || alarm.length ? 1 : 0);
