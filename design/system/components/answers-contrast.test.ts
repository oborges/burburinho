// Rendered regression test for phone answer rows: real component, real stylesheet, real browser cascade.
// Token-level contrast (tokens/build.ts --check) cannot catch selector bugs such as a :hover rule that
// overrides a selected row's background while its text stays white. This test forces every interaction
// state with the DevTools protocol and measures the colours the browser actually computes.
//
// Run: node --test design/system/components/answers-contrast.test.ts   (needs Google Chrome; skipped if absent)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import { Chrome, Page, hasChrome, parseColor, over, contrastRatio, type RGBA } from "../../tools/chrome.ts";

const CONFIG = fileURLToPath(new URL("../vite.config.ts", import.meta.url));
type State = ("hover" | "active" | "focus" | "focus-visible")[];
const STATES: [string, State][] = [
  ["rest", []], ["hover", ["hover"]], ["focus-visible", ["focus", "focus-visible"]], ["active", ["hover", "active"]],
  ["hover+focus-visible", ["hover", "focus", "focus-visible"]],
];
const CASES = ["single", "multiple", "single-locked", "multiple-locked"] as const;
const SELECTED = 2, UNSELECTED = 1; // nth-child (1-based): option B is selected in every fixture case

let vite: ViteDevServer, chrome: Chrome, page: Page;
const skip = !hasChrome() && "Google Chrome not found (set CHROME_PATH)";

before(async () => {
  if (skip) return;
  vite = await createServer({ configFile: CONFIG, logLevel: "silent", server: { port: 0, strictPort: false, hmr: false } });
  await vite.listen();
  chrome = await Chrome.launch();
  page = await chrome.page();
  await page.viewport(390, 844, true);
  await page.goto(`${vite.resolvedUrls!.local[0]}showcase/fixtures/answers.html`, 600);
});
after(async () => { await chrome?.close(); await vite?.close(); });

/** Reads what the browser painted for one row: opaque background (composited up the tree), text, indicator and focus ring. */
async function read(sel: string) {
  const raw = await page.eval<Record<string, string | string[]>>(`(() => {
    const b = document.querySelector(${JSON.stringify(sel)});
    const bgs = []; for (let e = b; e; e = e.parentElement) bgs.push(getComputedStyle(e).backgroundColor);
    const cs = (q, p) => { const e = b.querySelector(q); return e ? getComputedStyle(e)[p] : ""; };
    const s = getComputedStyle(b);
    return { bgs, label: cs(".bb-answer-label", "color"), letter: cs(".bb-answer-letter", "color"),
      dot: cs(".bb-slot i", "backgroundColor"), slotBg: cs(".bb-slot", "backgroundColor"), tick: cs(".bb-slot svg", "stroke"),
      outlineStyle: s.outlineStyle, outlineColor: s.outlineColor, opacity: s.opacity, selected: b.getAttribute("aria-checked") };
  })()`);
  let bg: RGBA = [255, 255, 255, 1];
  for (const c of (raw.bgs as string[]).reverse()) bg = over(parseColor(c), bg);
  return { ...raw, bg } as typeof raw & { bg: RGBA };
}

for (const id of CASES) {
  for (const [stateName, state] of STATES) {
    for (const which of [SELECTED, UNSELECTED]) {
      const sel = `#${id} .bb-answers button:nth-child(${which})`;
      const kind = which === SELECTED ? "selected" : "unselected";
      test(`${id} · ${kind} · ${stateName}`, { skip }, async () => {
        await page.forceState(sel, state);
        await new Promise((r) => setTimeout(r, 30)); // reduced-motion durations are 1ms
        const r = await read(sel);
        await page.forceState(sel, []);
        const locked = id.endsWith("locked");
        if (locked && which === UNSELECTED) {
          // Unavailable options are dimmed (WCAG exempts disabled controls) but must not look selected.
          assert.equal(r.selected, "false");
          return;
        }
        const txt = contrastRatio(parseColor(r.label as string), r.bg);
        assert.ok(txt >= 4.5, `label ${r.label} on ${r.bg} = ${txt.toFixed(2)} (needs 4.5)`);
        const letter = contrastRatio(parseColor(r.letter as string), r.bg);
        assert.ok(letter >= 4.5, `letter ${r.letter} on ${r.bg} = ${letter.toFixed(2)} (needs 4.5)`);
        if (which === SELECTED) {
          if (id.startsWith("single")) {
            const dot = contrastRatio(parseColor(r.dot as string), r.bg);
            assert.ok(dot >= 3, `selected dot ${r.dot} on ${r.bg} = ${dot.toFixed(2)} (needs 3)`);
          } else {
            const box = parseColor(r.slotBg as string);
            const boxC = contrastRatio(box, r.bg), tickC = contrastRatio(parseColor(r.tick as string), box);
            assert.ok(boxC >= 3, `checkbox ${r.slotBg} on row ${r.bg} = ${boxC.toFixed(2)} (needs 3)`);
            assert.ok(tickC >= 3, `tick ${r.tick} on checkbox = ${tickC.toFixed(2)} (needs 3)`);
          }
        }
        if (state.includes("focus-visible")) {
          assert.notEqual(r.outlineStyle, "none", "focus ring missing");
          const ring = contrastRatio(parseColor(r.outlineColor as string), r.bg);
          assert.ok(ring >= 3, `focus ring ${r.outlineColor} on ${r.bg} = ${ring.toFixed(2)} (needs 3)`);
        }
      });
    }
  }
}

// The exact regression: a selected row must never take the neutral hover background.
for (const id of ["single", "multiple"]) {
  test(`${id} · selected row keeps a selected background under hover`, { skip }, async () => {
    const selSel = `#${id} .bb-answers button:nth-child(${SELECTED})`, unSel = `#${id} .bb-answers button:nth-child(${UNSELECTED})`;
    await page.forceState(unSel, ["hover"]);
    await new Promise((r) => setTimeout(r, 30));
    const neutralHover = (await read(unSel)).bg;
    await page.forceState(unSel, []);
    await page.forceState(selSel, ["hover"]);
    await new Promise((r) => setTimeout(r, 30));
    const selectedHover = (await read(selSel)).bg;
    await page.forceState(selSel, []);
    assert.notDeepEqual(selectedHover.map(Math.round), neutralHover.map(Math.round), "selected + hover looks like unselected + hover");
  });
}
