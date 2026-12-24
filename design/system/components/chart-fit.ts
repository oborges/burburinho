// Measuring for charts. Layouts adapt so text stays readable from the back row; the dot field reports its size in pixels.
import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

export const css = (o: Record<string, string | number>) => o as CSSProperties;
export const LETTERS = "ABCDEFGHIJ"; // production allows up to 10 answers; colours repeat after 6, letters never do
export const dataColor = (i: number) => `var(--stage-data-${(i % 6) + 1})`;

/** Field size in px, with `su`: 1% of the slide's width on a 16:9 slide (system.css). `step` is the layout in use, `foot` the height of the line under the chart. */
export type Box = { w: number; h: number; su: number; step: string; foot: number };

/** True when an element holds everything in it. Rects, not scrollHeight: text that sticks out of the top does not scroll. */
function holds(e: HTMLElement) {
  const r = e.getBoundingClientRect(), s = getComputedStyle(e), top = r.top + parseFloat(s.paddingTop), bottom = r.bottom - parseFloat(s.paddingBottom);
  return e.scrollWidth <= e.clientWidth + 1 && [...e.children].every((c) => { const k = c.getBoundingClientRect(); return k.width === 0 || (k.top >= top - 1 && k.bottom <= bottom + 1); });
}

/** Label sizes in the CSS are 2.05su at --fit 1; at this value they are 24.0px on a 1280×720 projector, the approved floor. */
export const READ_FLOOR = 0.915;
type Level = { step: string; fit: number };
const last = new WeakMap<HTMLElement, number>();
/**
 * Makes room for text in this order: smaller, but never below the floor; then the next layout in `steps`. Only when no
 * layout holds the text at the floor does it go below, in the layout where it stays largest, and then the chart says so
 * with `data-tight` (the size reached, as a share of the floor). The presenter's controls show a notice for it.
 */
function adapt(el: HTMLElement, steps: readonly string[], floor: number) {
  const parts = [el, ...el.querySelectorAll<HTMLElement>(".bb-fit, .bb-fit > *")].filter((e) => e.classList.contains("bb-fit") || e.parentElement?.classList.contains("bb-fit"));
  const fits = ({ step, fit }: Level) => { el.dataset.step = step; el.style.setProperty("--fit", fit.toFixed(3)); return parts.every(holds); };
  const sizes = [1]; for (let k = 0.95; k > floor + 0.001; k -= 0.05) sizes.push(k); sizes.push(floor);
  const levels = steps.flatMap((step) => sizes.map((fit) => ({ step, fit })));
  const done = (i: number, tight?: number) => { last.set(el, i); if (tight) el.dataset.tight = tight.toFixed(2); else delete el.dataset.tight; };
  const was = last.get(el); // votes rarely change the layout, so look at the last one first
  if (was !== undefined && was < levels.length && fits(levels[was]) && (was === 0 || !fits(levels[was - 1]))) { fits(levels[was]); return done(was); }
  for (let i = 0; i < steps.length; i++) { // the smallest size allowed decides whether a layout can work at all
    const from = i * sizes.length, to = from + sizes.length - 1;
    if (!fits(levels[to])) continue;
    let k = from; while (k < to && !fits(levels[k])) k++;
    fits(levels[k]); return done(k);
  }
  let best: Level = { step: steps[steps.length - 1], fit: 0.4 };
  for (const step of steps) { let lo = Math.round(best.fit * 50), hi = Math.ceil(floor * 50); while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits({ step, fit: mid / 50 })) lo = mid; else hi = mid; } if (lo / 50 > best.fit) best = { step, fit: lo / 50 }; }
  fits(best); done(levels.length, Math.min(0.99, best.fit / floor));
}

/** Fits the text of a chart and measures its field, again whenever the slide, the content or the fonts change. */
export function useChartFit<F extends HTMLElement = HTMLDivElement>(deps: readonly unknown[], steps: readonly string[] = [""], floor = READ_FLOOR): { root: RefObject<HTMLElement | null>; field: RefObject<F | null>; box: Box | null } {
  const root = useRef<HTMLElement>(null), field = useRef<F>(null), [box, setBox] = useState<Box | null>(null);
  const run = useRef(() => {}), watch = useRef<{ ro: ResizeObserver; on: Element | null } | null>(null);
  run.current = () => {
    if (!root.current) return;
    adapt(root.current, steps, floor);
    if (!field.current) return;
    // The field is watched too: the text around it can change its height while the slide keeps its size (another chart, a longer caption).
    if (watch.current && watch.current.on !== field.current) { if (watch.current.on) watch.current.ro.unobserve(watch.current.on); watch.current.ro.observe(field.current); watch.current.on = field.current; }
    const w = field.current.clientWidth, h = field.current.clientHeight, su = parseFloat(getComputedStyle(field.current).getPropertyValue("--su")) || w / 66;
    const step = root.current.dataset.step ?? "", foot = root.current.querySelector<HTMLElement>(":scope > .bb-chart-meta")?.offsetHeight ?? 0;
    setBox((b) => (b && b.w === w && b.h === h && b.su === su && b.step === step && b.foot === foot ? b : { w, h, su, step, foot }));
  };
  useLayoutEffect(() => run.current(), deps);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => run.current());
    watch.current = { ro, on: null };
    if (root.current) ro.observe(root.current);
    run.current();
    document.fonts?.ready.then(() => run.current());
    return () => { ro.disconnect(); watch.current = null; };
  }, []);
  return { root, field, box };
}

/**
 * Word cloud: sizes shrink together down to `min`; no word is ever below the floor (the CSS holds it). If the cloud still
 * does not fit, the least frequent words leave and are counted. Children carry their place by frequency in data-rank.
 */
export function useCloudFit(total: number, deps: readonly unknown[], min = 0.45): [RefObject<HTMLElement | null>, number] {
  const root = useRef<HTMLElement>(null), [shown, setShown] = useState(total), run = useRef(() => {}), was = useRef({ fit: 20, n: total });
  run.current = () => {
    const el = root.current, box = el?.querySelector<HTMLElement>(".bb-fit"); if (!el || !box) return;
    const kids = [...box.querySelectorAll<HTMLElement>("[data-rank]")];
    const fits = (fit: number, n: number) => { el.style.setProperty("--fit", (fit / 20).toFixed(2)); for (const k of kids) { const d = Number(k.dataset.rank) < n ? "" : "none"; if (k.style.display !== d) k.style.display = d; } return holds(box); };
    const most = (lo: number, hi: number, ok: (x: number) => boolean) => { while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(mid)) lo = mid; else hi = mid; } return lo; };
    const low = Math.round(min * 20), w = was.current;
    let at: { fit: number; n: number };
    if (w.n === total && w.fit <= 20 && fits(w.fit, total) && (w.fit === 20 || !fits(w.fit + 1, total))) at = w;
    else if (fits(20, total)) at = { fit: 20, n: total };
    else if (fits(low, total)) at = { fit: most(low, 20, (k) => fits(k, total)), n: total };
    else at = { fit: low, n: most(1, total, (n) => fits(low, n)) };
    fits(at.fit, at.n); was.current = at; setShown(at.n);
  };
  useLayoutEffect(() => run.current(), deps);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => run.current());
    if (root.current) ro.observe(root.current);
    document.fonts?.ready.then(() => run.current());
    return () => ro.disconnect();
  }, []);
  return [root, Math.min(shown, total)];
}

/** How many of `total` blocks fit the box, for lists that cannot scroll on a projector. Tries each size class in turn. */
export function useShown(total: number, max: number, deps: readonly unknown[], sizes: readonly string[] = []): [RefObject<HTMLElement | null>, number] {
  const ref = useRef<HTMLElement>(null), [shown, setShown] = useState(Math.min(total, max));
  const run = useRef(() => {});
  run.current = () => {
    const el = ref.current; if (!el) return;
    const kids = [...el.children] as HTMLElement[], bottom = el.getBoundingClientRect().bottom + 1;
    kids.forEach((k) => (k.style.display = ""));
    const first = () => kids.findIndex((k) => k.getBoundingClientRect().bottom > bottom);
    let n = first();
    const use = (c: string) => { el.classList.remove(...sizes.filter(Boolean)); if (c) el.classList.add(c); return first(); };
    let most = { c: "", n: -1 };
    for (const c of sizes) { n = use(c); if (n === -1) break; if (n > most.n) most = { c, n }; } // otherwise the size that shows most
    if (n !== -1 && sizes.length) n = use(most.c);
    const fits = n === -1 ? kids.length : Math.max(1, n);
    kids.forEach((k, i) => (k.style.display = i < fits ? "" : "none"));
    setShown(fits);
  };
  useLayoutEffect(() => run.current(), deps);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => run.current());
    if (ref.current) ro.observe(ref.current);
    document.fonts?.ready.then(() => run.current());
    return () => ro.disconnect();
  }, []);
  return [ref, Math.min(shown, total)];
}
