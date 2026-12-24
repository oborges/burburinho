// Runs inside the page. Finds text on a stage that is clipped, outside the slide, or under another element.
// The presenter's dock is outside the stage, so it is never measured.
// Chart text is aria-hidden (a hidden table speaks for it), so it is measured too; only .bb-vh is skipped.
// Used by the checks in design/tools (sent to the page as a string) and by the editor (src/web/app/editor/readability.tsx),
// so an author is warned by the same rules the checks apply. Keep it self-contained: no imports, no closures.
export type Finding = { kind: "clipped" | "outside" | "overlap"; text: string; by?: string; px: number };
/** Text below the approved floor for its role (DESIGN.md §5), in px on a 1280×720 projector. */
export type Low = { text: string; px: number; floor: number };
export type Audit = { findings: Finding[]; low: Low[]; minFont: { px: number; text: string }; stage: [number, number]; questionPx: number };

export function auditStage(stageSelector: string): Audit | null {
  const stage = document.querySelector(stageSelector);
  if (!stage) return null;
  const S = stage.getBoundingClientRect();
  const findings: any[] = [], low: any[] = [], su = Math.min(S.width, (S.height * 16) / 9) / 1280;
  // Read or chosen by the room: 24px. The vote numbers: 48px. Everything else on the slide: 18px.
  const READ = ".bb-key-lab > span, .bb-scales-lab, .bb-rank-lab, .bb-points-lab, .bb-grid-key li > span, .bb-cloud-box span, .bb-cards li p, .bb-question-lead p, .bb-question-queue li > span, .bb-textslide-body, .bb-board-name, .bb-stagenote p, .bb-stage-q";
  const SMALL = "small, sup, .bb-board-face", VOTE = ".bb-key-num b, .bb-points li b";
  let minFont = { px: 999, text: "" };
  const texts: { r: DOMRect; t: string; zone: string }[] = [];
  const zoneOf = (e: Element) => {
    for (const z of [".sv-heading", ".bb-stage-q", ".bb-join-corner", ".bb-stage-foot", ".countdown"]) if (e.closest(z)) return z === ".bb-stage-q" ? ".sv-heading" : z;
    return "body";
  };
  const walk = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = (n.textContent ?? "").trim(), e = n.parentElement!;
    if (!t || e.closest(".bb-vh, .float")) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || cs.display === "none") continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const svg = (e as any).getScreenCTM?.(), px = parseFloat(cs.fontSize) * (svg ? svg.a : 1), zone = zoneOf(e); // SVG text is drawn in the viewBox's units
    const part = e.closest(SMALL), floor = !part && e.closest(VOTE) ? 48 : e.closest(READ) && !(part && part !== e.closest(READ)) ? 24 : 18;
    if (px / su < floor - 0.1) low.push({ text: t.slice(0, 40), px: Math.round((px / su) * 10) / 10, floor });
    if (px < minFont.px) minFont = { px: Math.round(px * 10) / 10, text: t.slice(0, 40) };
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      // Line boxes are taller than glyphs; measure the middle 70% so leading never counts as a collision.
      const g = new DOMRect(r.x, r.y + r.height * 0.15, r.width, r.height * 0.7);
      const out = Math.max(S.left - g.left, g.right - S.right, S.top - g.top, g.bottom - S.bottom);
      if (out > 1) findings.push({ kind: "outside", text: t.slice(0, 60), px: Math.round(out) });
      for (let a: Element | null = e; a && a !== stage; a = a.parentElement) {
        const o = getComputedStyle(a);
        if (o.overflowX === "visible" && o.overflowY === "visible") continue;
        const c = a.getBoundingClientRect(), cut = Math.max(c.left - g.left, g.right - c.right, c.top - g.top, g.bottom - c.bottom);
        if (cut > 1) { findings.push({ kind: "clipped", text: t.slice(0, 60), by: a.className.toString(), px: Math.round(cut) }); break; }
      }
      texts.push({ r: g, t, zone });
    }
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.t === b.t) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 2 && h > 2) findings.push({ kind: "overlap", text: a.t.slice(0, 50), by: b.t.slice(0, 50), px: Math.round(Math.min(w, h)) });
  }
  const q = stage.querySelector(".sv-heading, .bb-stage-q");
  const seen = new Set<string>();
  return { findings: findings.filter((f) => { const k = f.kind + f.text + (f.by ?? ""); return !seen.has(k) && !!seen.add(k); }), low, minFont, stage: [Math.round(S.width), Math.round(S.height)], questionPx: q ? parseFloat(getComputedStyle(q).fontSize) : 0 };
}
