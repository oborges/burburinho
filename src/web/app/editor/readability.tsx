// Will the back row be able to read this slide? Answered while the author edits, not when they present.
//
// Each slide is drawn off screen by the projector's own component (RoomStage) at 1280×720, in every state the room can
// see, and measured by the rules the release checks use (design/system/audit). When something is too small, possible
// changes are drawn and measured too, and only those that really solve it are suggested. Nothing is changed here.
import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { auditStage } from "@bb/audit/stage-audit.ts";
import { LETTERS } from "@bb/components/chart-fit.ts";
import { itemsOf, withItems } from "../../../shared/editing.ts";
import { isInteractive, isQuiz } from "../../../shared/slides.ts";
import type { LiveView } from "../../../shared/protocol.ts";
import type { Slide } from "../../../shared/types.ts";
import { locale } from "../../common/i18n.ts";
import { RoomStage } from "../RoomStage.tsx";
import { SAMPLE_JOINED, SAMPLE_PEOPLE, sampleResults } from "./samples.ts";

export type View = "sample" | "empty" | "hidden";
export type Chart = "dots" | "bars" | "donut";
export type Fix =
  | { kind: "chart"; chart: Chart }
  | { kind: "split"; n: number; lines?: boolean }
  | { kind: "shorten"; to: number; long: number[] }
  | { kind: "question"; to: number; now: number }
  | { kind: "fewer"; n: number; of: number }
  | { kind: "qr" };
/** `pct`: how much smaller than the approved size the smallest text gets. `fixes` is null while they are being looked for. */
export type Report = { ok: true } | { ok: false; pct: number; onlyWithQr: boolean; view: View; qr: boolean; fixes: Fix[] | null; /** The fixes work only once the QR code is hidden. */ afterQr?: boolean };

/** `even`: votes spread evenly. A dot chart lays itself out by its votes, so one sample is not enough for it. */
type Case = { view: View; qr: boolean; even?: boolean };
export const casesOf = (s: Slide): Case[] => {
  const views: View[] = s.type === "text" ? ["sample"] : s.type === "leaderboard" ? ["sample", "empty"] : isQuiz(s) ? ["sample", "hidden"] : ["sample", "empty", "hidden"];
  const card = isInteractive(s) && !isQuiz(s);
  const out: Case[] = views.flatMap((view) => (card ? [{ view, qr: true }, { view, qr: false }] : [{ view, qr: false }]));
  return s.type === "quiz_choice" || (s.type === "multiple_choice" && s.config.chart === "dots") ? [...out, ...out.filter((c) => c.view === "sample").map((c) => ({ ...c, even: true }))] : out;
};

/** What a projector would be told in this state. Also used by the canvas, so the author sees the state that was measured. */
export function roomFor(s: Slide, { view, qr, even }: Case, index = 0) {
  const answered = view !== "empty" && s.type !== "text" ? SAMPLE_PEOPLE : 0;
  const live: LiveView = {
    slideIndex: index, showResults: view !== "hidden", responding: true, countdownEndsAt: null, qaVisible: view !== "hidden", showJoin: qr, opening: false, ended: false, joinLarge: false,
    quiz: isQuiz(s) ? { slideId: s.id, phase: view === "hidden" ? "question" : "reveal", startedAt: Date.now(), endsAt: Date.now() + (s.config as { timeLimit: number }).timeLimit * 1000 } : null,
  };
  return { live, counts: { participants: SAMPLE_JOINED, responded: answered }, results: view === "hidden" && !isQuiz(s) ? null : sampleResults(s, view === "empty", even) };
}

class Probe {
  private host = document.createElement("div"); private root: Root;
  constructor() { this.host.className = "ed-probe"; this.host.inert = true; this.host.setAttribute("aria-hidden", "true"); document.body.append(this.host); this.root = createRoot(this.host); }
  /** The smallest text as a share of its approved size; 1 when all of it is large enough. */
  share(s: Slide, c: Case): number {
    const r = roomFor(s, c);
    flushSync(() => this.root.render(<RoomStage key={`${c.view}${c.qr}${Math.random()}`} theme="daylight" slide={s as any} live={r.live} counts={r.counts} results={r.results} join={{ base: "https://burburinho.app", slug: "preview", code: "48217305" }} floats={[]} />));
    const low = auditStage(".ed-probe .bb-stage")?.low ?? [], tight = this.host.querySelector<HTMLElement>("[data-tight]")?.dataset.tight;
    return Math.min(1, tight ? Number(tight) : 1, ...low.map((l) => l.px / l.floor));
  }
  end() { setTimeout(() => { this.root.unmount(); this.host.remove(); }); }
}
const pause = () => new Promise<void>((r) => setTimeout(r));

const question = (s: Slide): { text: string; set: (v: string) => Slide } | null => {
  const key = "question" in s.config ? "question" : s.type === "text" ? "heading" : s.type === "leaderboard" ? "title" : null;
  return key && { text: (s.config as any)[key], set: (v) => ({ ...s, config: { ...s.config, [key]: v } }) as Slide };
};
/** Shortened where the words break, for measuring only. */
const cut = (x: string, n: number) => ([...x].length <= n ? x : [...x].slice(0, n).join("").trimEnd());

/** Looks for single changes that solve every case in `cases`. */
async function solve(probe: Probe, s: Slide, cases: Case[], stale: () => boolean): Promise<Fix[]> {
  const works = async (x: Slide) => { const extra = casesOf(x).filter((c) => c.even && !cases.some((y) => y.even) && cases.some((y) => y.qr === c.qr)); for (const c of [...cases, ...extra]) { await pause(); if (stale()) return false; if (probe.share(x, c) < 1) return false; } return true; };
  /** The largest n in [lo, hi] that works, or 0. Smaller is always easier, so halving finds it. */
  const most = async (lo: number, hi: number, make: (n: number) => Slide) => { if (hi < lo || !(await works(make(lo)))) return 0; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (await works(make(mid))) lo = mid; else hi = mid - 1; } return lo; };
  const out: Fix[] = [], list = itemsOf(s), q = question(s);
  if (s.type === "multiple_choice") for (const chart of ["dots", "bars", "donut"] as const) if (chart !== (s.config.chart ?? "bars") && (await works({ ...s, config: { ...s.config, chart } }))) out.push({ kind: "chart", chart });
  if (s.type === "text" && s.config.body.includes("\n")) {
    const lines = s.config.body.split("\n"), keep = await most(1, lines.length - 1, (n) => ({ ...s, config: { ...s.config, body: lines.slice(0, n).join("\n") } }));
    if (keep && keep >= lines.length - keep) out.push({ kind: "split", n: lines.length - keep, lines: true });
  }
  if (list) {
    const size = (x: string) => [...x].length, longest = Math.max(...list.map((x) => size(x.label)));
    const to = await most(8, longest - 1, (n) => withItems(s, list.map((x) => ({ ...x, label: cut(x.label, n) }))));
    if (to) out.push({ kind: "shorten", to, long: list.flatMap((x, i) => (size(x.label) > to ? [i] : [])) });
    // Any items may go: measured with the longest ones kept, so the advice holds whichever the author picks.
    const byLength = [...list].sort((a, b) => size(b.label) - size(a.label)), n = await most(2, list.length - 1, (k) => withItems(s, list.filter((x) => byLength.indexOf(x) < k)));
    if (n) {
      // Statements are answered one by one, so they can move to a second slide without changing what is asked.
      if ((s.type === "scales" || s.type === "grid_2x2") && n >= list.length - n) out.push({ kind: "split", n: list.length - n });
      else out.push({ kind: "fewer", n, of: list.length });
    }
  }
  if (q && q.text.length > 40) { const to = await most(30, q.text.length - 1, (n) => q.set(cut(q.text, n))); if (to > q.text.length * 0.45) out.push({ kind: "question", to: to >= 60 ? Math.floor(to / 10) * 10 : to, now: [...q.text].length }); }
  return out;
}

async function inspect(probe: Probe, s: Slide, stale: () => boolean, say: (r: Report) => void) {
  const all = casesOf(s), seen: (Case & { share: number })[] = [];
  for (const c of all) { await pause(); if (stale()) return; seen.push({ ...c, share: probe.share(s, c) }); }
  const bad = seen.filter((c) => c.share < 1).sort((a, b) => a.share - b.share);
  if (!bad.length) return say({ ok: true });
  const onlyWithQr = bad.every((c) => c.qr), w = bad[0], at = { ok: false as const, pct: Math.max(1, Math.round((1 - w.share) * 100)), onlyWithQr, view: w.view, qr: w.qr };
  say({ ...at, fixes: null });
  // The state that failed worst comes first: a change that does not solve it is dropped after one drawing.
  const order = [...seen].sort((a, b) => a.share - b.share);
  let fixes = await solve(probe, s, order, stale), afterQr = false;
  if (onlyWithQr) fixes.unshift({ kind: "qr" }); // costs the author nothing, so it comes first
  else if (!fixes.length && order.some((c) => c.qr)) { fixes = await solve(probe, s, order.filter((c) => !c.qr), stale); afterQr = fixes.length > 0; }
  if (!stale()) say({ ...at, fixes, afterQr });
}

const keyOf = (s: Slide) => `${locale()}${s.type}${JSON.stringify(s.config)}`;
const known = new Map<string, Report>(); // the same slide is never measured twice

/** Reports by slide id. The open slide is measured first, a moment after the last edit; the others follow when idle. */
export function useReadability(slides: readonly Slide[], current: number): Record<string, Report | undefined> {
  const [, redraw] = useState(0), run = useRef(0);
  useEffect(() => {
    const mine = ++run.current, stale = () => run.current !== mine;
    const id = setTimeout(async () => {
      await document.fonts?.ready;
      const todo = [slides[current], ...slides].filter((s, i, l) => s && l.indexOf(s) === i && !(known.get(keyOf(s)) as any)?.done);
      if (!todo.length || stale()) return;
      const probe = new Probe();
      for (const s of todo) {
        if (stale()) break;
        try { await inspect(probe, s, stale, (r) => { known.set(keyOf(s), r.ok || r.fixes ? Object.assign(r, { done: true }) : r); redraw((n) => n + 1); }); } catch (e) { console.error("Readability check", e); }
      }
      probe.end();
    }, 500);
    return () => { clearTimeout(id); run.current++; };
  }, [slides, current]);
  return Object.fromEntries(slides.map((s) => [s.id, known.get(keyOf(s))]));
}

export const letter = (i: number) => LETTERS[i] ?? String(i + 1);
