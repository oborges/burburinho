// The slide, drawn by the projector's own stage, with its text editable in place.
//
// The stage is never replaced by an editing version of itself. Transparent fields lie exactly over the drawn text, with the
// font the stage chose for it; the one being typed in covers its text with the stage colour. What is under them is always
// what the room gets.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@bb/components/icons.tsx";
import { Toolbar, ToolbarButton } from "@bb/components/navigation.tsx";
import { itemsOf } from "../../../shared/editing.ts";
import type { Presentation, Slide } from "../../../shared/types.ts";
import { t } from "../../common/i18n.ts";
import { isQuiz } from "../../../shared/slides.ts";
import { RoomStage } from "../RoomStage.tsx";
import type { Editing } from "./editing-types.ts";
import { roomFor, type View } from "./readability.tsx";
import { toolSpot, type Box } from "./tool-spot.ts";

/** Where the toolbar goes when the slide has no room for it: beside the controls above the slide. */
const DOCK = "ed-dock";

type Place = { x: number; y: number; w: number; h: number; font: string; tracking: string; color: string; align: string };
type FieldDef = { id: string; at: string; label: string; value: string; max?: number; lines?: boolean; write: (v: string) => void };

export const QUESTION_MAX = 250, ITEM_MAX = 120;

/** The text of a slide that is typed on the slide itself. Positions come from the drawing, by selector. */
function fieldsOf(s: Slide, e: Editing): FieldDef[] {
  const c = s.config as any, out: FieldDef[] = [], add = (id: string, at: string, label: string, key: string, extra: Partial<FieldDef> = {}) => out.push({ id, at, label, value: c[key], write: (v) => e.patch({ [key]: v }, key), ...extra });
  if ("question" in c) add("question", ".bb-stage-q", t("f.question"), "question", { max: QUESTION_MAX });
  if (s.type === "leaderboard") add("question", ".bb-stage-q", t("f.title"), "title", { max: 120 });
  if (s.type === "text") { add("question", ".bb-stage-q", t("f.heading"), "heading", { max: 250 }); if (c.body) add("body", ".bb-textslide-body", t("f.body"), "body", { lines: true }); }
  itemsOf(s)?.forEach((it, i) => out.push({ id: it.id, at: `[data-item="${i}"]`, label: e.name(i), value: it.label, max: ITEM_MAX, write: (v) => e.setItem(i, v) }));
  return out;
}

export function Canvas({ p, index, slide, view, qr, edit, base }: { p: Presentation; index: number; slide: Slide; view: View; qr: boolean; edit: Editing; base: string }) {
  const room = roomFor(slide, { view, qr }, index);
  // Before anybody answers, and while results are hidden, a running stage looks different from a still one: show that one.
  const still = isQuiz(slide) || view === "sample" || slide.type === "leaderboard" || slide.type === "text";
  return (
    <div className={`ed-stage${slide.type === "text" ? "" : " is-sample"}`}>
      <RoomStage theme={p.theme} slide={slide as any} live={room.live} counts={room.counts} results={room.results} join={{ base, slug: p.slug, code: p.code }} floats={[]} still={still}>
        <Fields key={slide.id} slide={slide} edit={edit} />
      </RoomStage>
    </div>
  );
}

/** Every piece of text drawn on the slide, and the marks between them, as boxes inside `o`. */
function drawn(stage: HTMLElement, o: DOMRect, mine: string) {
  const text: Box[] = [], marks: Box[] = [], box = (r: DOMRect) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
  const walk = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement!.closest(".ed-fields, .bb-vh, svg title, style") || !n.textContent!.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }), range = document.createRange();
  while (walk.nextNode()) { range.selectNodeContents(walk.currentNode); for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) text.push(box(r)); }
  for (const e of stage.querySelectorAll<HTMLElement>(".bb-join-corner, .bb-stage-foot > *, .bb-key i, .bb-textslide-body")) { const r = e.getBoundingClientRect(); if (r.width > 1) text.push(box(r)); }
  for (const e of stage.querySelectorAll<HTMLTextAreaElement>(".ed-field")) if (e.dataset.field !== mine) text.push(box(e.getBoundingClientRect()));
  for (const e of stage.querySelectorAll<Element>(".bb-key-track, .bb-choice-field, .bb-field circle, svg path, svg rect")) { if (e.closest(".ed-fields")) continue; const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) marks.push(box(r)); } // not the toolbar's own icons
  return { text, marks };
}

function Fields({ slide, edit }: { slide: Slide; edit: Editing }) {
  const box = useRef<HTMLDivElement>(null), [places, setPlaces] = useState<Record<string, Place>>({}), [typing, setTyping] = useState<string | null>(null);
  const defs = fieldsOf(slide, edit), run = useRef(() => {});
  run.current = () => {
    const sv = box.current?.parentElement?.querySelector<HTMLElement>(":scope > .sv"); if (!sv || !box.current) return;
    const o = box.current.getBoundingClientRect(), next: Record<string, Place> = {};
    for (const d of defs) {
      const el = sv.querySelector<HTMLElement>(d.at); if (!el) continue;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el), par = el.parentElement!.getBoundingClientRect(), block = getComputedStyle(el).display === "block";
      // A short label only takes the room it needs; its field reaches to the end of the row, so there is space to type.
      const right = d.id === "question" || block ? r.right - parseFloat(cs.paddingRight) : Math.max(r.right, par.right - parseFloat(getComputedStyle(el.parentElement!).paddingRight));
      const small = el.querySelector("small")?.getBoundingClientRect(); // 2×2 grid: the average under the label is not part of it
      next[d.id] = { x: r.left - o.left, y: r.top - o.top, w: Math.max(40, right - r.left), h: (small ? small.top : r.bottom) - r.top, font: `${cs.fontWeight} ${cs.fontSize} / ${cs.lineHeight} ${cs.fontFamily}`, tracking: cs.letterSpacing, color: cs.color, align: cs.textAlign };
    }
    setPlaces((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  };
  useLayoutEffect(() => run.current());
  useLayoutEffect(() => {
    const sv = box.current!.parentElement!.querySelector(":scope > .sv")!; let id = 0;
    const later = () => { cancelAnimationFrame(id); id = requestAnimationFrame(() => run.current()); };
    const mo = new MutationObserver(later), ro = new ResizeObserver(later); // the fit of a chart changes sizes without React knowing
    mo.observe(sv, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["style", "class", "data-step"] }); ro.observe(sv);
    sv.addEventListener("transitionend", later); document.fonts?.ready.then(later);
    return () => { cancelAnimationFrame(id); mo.disconnect(); ro.disconnect(); sv.removeEventListener("transitionend", later); };
  }, []);
  // A field asked for by name (new slide, new answer, "Edit") gets the focus as soon as it has a place.
  useLayoutEffect(() => {
    if (!edit.wanted || !places[edit.wanted]) return;
    const el = box.current?.querySelector<HTMLTextAreaElement>(`[data-field="${edit.wanted}"]`);
    if (el && el.offsetParent) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); edit.want(null); }
  });

  const list = itemsOf(slide), at = list?.findIndex((x) => x.id === edit.selected) ?? -1, spot = at >= 0 ? places[edit.selected!] : undefined;
  const key = (e: KeyboardEvent<HTMLTextAreaElement>, d: FieldDef) => {
    const i = list?.findIndex((x) => x.id === d.id) ?? -1;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.currentTarget.blur(); }
    else if (e.altKey && i >= 0 && /^Arrow(Up|Down|Left|Right)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); edit.moveItem(i, /Up|Left/.test(e.key) ? -1 : 1); }
    else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !(d.lines) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const next = defs[defs.findIndex((x) => x.id === d.id) + 1];
      if (next) edit.want(next.id); else if (i >= 0 && d.value.trim()) edit.addItem(); else e.currentTarget.blur();
    }
  };
  // The toolbar is measured and placed after the fields are drawn, against the text that is really there.
  const [place, setPlace] = useState<{ id: string; x: number; y: number } | { id: string; dock: true } | null>(null);
  useLayoutEffect(() => {
    const me = spot && box.current?.querySelector<HTMLElement>(`[data-field="${edit.selected}"]`), stage = box.current?.parentElement;
    if (!me || !stage || !me.offsetParent) { if (place) setPlace(null); return; }
    const o = box.current!.getBoundingClientRect(), r = me.getBoundingClientRect(), { text, marks } = drawn(stage, o, edit.selected!);
    const at = toolSpot({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }, text, marks, { w: o.width, h: o.height }, { w: slide.type === "quiz_choice" ? 120 : 92, h: 32 });
    const next = at ? { id: edit.selected!, x: Math.round(at.x), y: Math.round(at.y) } : { id: edit.selected!, dock: true as const };
    if (JSON.stringify(next) !== JSON.stringify(place)) setPlace(next);
  });
  const dock = place && "dock" in place ? document.getElementById(DOCK) : null;
  const bar = spot && list && place?.id === edit.selected && <div className={`ed-tools${dock ? " is-docked" : ""}`} style={"dock" in place! ? undefined : { left: place!.x, top: place!.y }}>
    {dock && <span aria-hidden="true">{edit.name(at)}</span>}
    <Toolbar tone="dark" label={t("item.tools", { x: edit.name(at) })}>
      <ToolbarButton icon="left" showLabel={false} label={t("item.earlier", { x: edit.name(at) })} disabled={at === 0} onClick={() => edit.moveItem(at, -1)} />
      <ToolbarButton icon="right" showLabel={false} label={t("item.later", { x: edit.name(at) })} disabled={at === list.length - 1} onClick={() => edit.moveItem(at, 1)} />
      {slide.type === "quiz_choice" && <ToolbarButton icon="check" showLabel={false} label={t("item.markCorrect")} pressed={slide.config.correctId === edit.selected} onClick={() => edit.patch({ correctId: edit.selected! })} />}
      <ToolbarButton icon="x" showLabel={false} label={t("item.remove", { x: edit.name(at) })} disabled={list.length <= 2} onClick={() => edit.removeItem(at)} />
    </Toolbar>
  </div>;
  return (
    <div className="ed-fields" ref={box}>
      {defs.map((d) => {
        const q = places[d.id]; if (!q) return null;
        const item = !!list?.some((x) => x.id === d.id);
        return <Field key={d.id} def={d} place={q} typing={typing === d.id} selected={edit.selected === d.id} onKey={(e) => key(e, d)}
          onFocus={() => { setTyping(d.id); edit.select(item ? d.id : null); }} onBlur={() => setTyping((x) => (x === d.id ? null : x))} />;
      })}
      {bar && (dock ? createPortal(bar, dock) : bar)}
    </div>
  );
}

function Field({ def, place, typing, selected, onKey, onFocus, onBlur }: { def: FieldDef; place: Place; typing: boolean; selected: boolean; onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFocus: () => void; onBlur: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const e = ref.current!; e.style.height = `${place.h}px`; if (typing && e.scrollHeight > e.clientHeight + 1) e.style.height = `${e.scrollHeight}px`; }); // grows while typing, if it wraps earlier than the drawing
  return <textarea ref={ref} data-field={def.id} className={`ed-field${typing ? " is-typing" : ""}${selected ? " is-selected" : ""}`} aria-label={def.label} value={def.value} maxLength={def.max} spellCheck rows={1}
    style={{ left: place.x, top: place.y, width: place.w, font: place.font, letterSpacing: place.tracking, textAlign: place.align as any, ["--ink" as any]: place.color }}
    onChange={(e) => def.write(def.lines ? e.target.value : e.target.value.replace(/\s*\n\s*/g, " "))} onKeyDown={onKey} onFocus={onFocus} onBlur={onBlur} />;
}

/** Sits above the stage, so it never covers the slide. */
export function CanvasBar({ view, setView, qr, setQr, hasAnswers, hasQr, hasHidden, children }: { hasAnswers: boolean; view: View; setView: (v: View) => void; qr: boolean; setQr: (v: boolean) => void; hasQr: boolean; hasHidden: boolean; children?: ReactNode }) {
  return (
    <div className="ed-view">
      {hasAnswers && <span className="ed-sample"><Icon name="info" size={13} />{t("view.tag")}</span>}
      {hasAnswers && <label className="ed-view-pick" title={t("view.about")}><span>{t("view.label")}</span>
        <select value={view} onChange={(e) => setView(e.target.value as View)} aria-label={t("view.label")}>
          <option value="sample">{t("view.sample")}</option><option value="empty">{t("view.empty")}</option>{hasHidden && <option value="hidden">{t("view.hidden")}</option>}
        </select></label>}
      {hasQr && <label className="ed-view-qr"><input type="checkbox" checked={qr} onChange={(e) => setQr(e.target.checked)} />{t("view.qr")}</label>}
      <span className="ed-view-end"><span id={DOCK} />{children}</span>
    </div>
  );
}
