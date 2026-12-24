// How people answer on a phone, for everything that is not a list of choices. Controlled: value in, change out; texts come
// from the screen. Every one works with a thumb (44px targets), with a keyboard and with a screen reader.
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { IconButton, LoadingDots } from "./controls.tsx";
import { dataColor } from "./chart-fit.ts";

const LETTERS = "ABCDEFGHIJ";
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * One statement on a scale. Every step is a button and none is chosen beforehand, so a value is always one somebody gave.
 * Up to 7 steps stand in one row; up to 14 in two; a longer scale is a slider that counts only once it was moved.
 */
export function ScaleInput({ label, min, max, value, onChange, clearable, disabled, ends }: { label: string; min: number; max: number; value: number | null; onChange: (v: number | null) => void; /** Tapping the chosen step again clears it. */ clearable?: boolean; disabled?: boolean; ends?: [string, string] }) {
  const n = max - min + 1, steps = Array.from({ length: Math.min(n, 14) }, (_, i) => min + i);
  return (
    <fieldset className="bb-scalein" disabled={disabled}>
      {/* Not a <legend>: Safari draws the line above through it. The steps carry the same name. */}
      <span className="bb-scalein-name" aria-hidden="true">{label}</span>
      {n > 14 ? <SliderRow label={label} min={min} max={max} step={1} value={value} onChange={onChange} /> : (
        <div className="bb-scalein-steps" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${n <= 7 ? n : Math.ceil(n / 2)}, minmax(0, 1fr))` }}
          onKeyDown={(e) => { const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0; if (!d) return; e.preventDefault(); const next = clamp((value ?? min - d) + d, min, max); onChange(next); (e.currentTarget.children[next - min] as HTMLElement).focus(); }}>
          {steps.map((v) => <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === (value ?? min) ? 0 : -1} aria-label={ends && v === min ? `${v}, ${ends[0]}` : ends && v === max ? `${v}, ${ends[1]}` : String(v)}
            className={v === value ? "is-on" : undefined} onClick={() => onChange(v === value && clearable ? null : v)}>{v}</button>)}
        </div>
      )}
    </fieldset>
  );
}

/** A slider with the value printed large. Until somebody moves it, there is no value and the thumb stays hollow. */
export function SliderRow({ label, min, max, step, value, onChange, disabled }: { label: string; min: number; max: number; step: number; value: number | null; onChange: (v: number) => void; disabled?: boolean }) {
  const at = value ?? (min + max) / 2, share = max > min ? ((at - min) / (max - min)) * 100 : 0;
  return <input type="range" className={`bb-range${value === null ? " is-unset" : ""}`} style={{ "--at": `${share}%` } as object} min={min} max={max} step={step} value={at} disabled={disabled} aria-label={label}
    onChange={(e) => onChange(Number(e.target.value))} onClick={(e) => { if (value === null) onChange(Number(e.currentTarget.value)); }} />;
}

export type RankText = { up: (l: string) => string; down: (l: string) => string; remove: (l: string) => string; add: (l: string, place: number) => string; yours: string; left: string };
/** Tap in order of preference. Ranked items collect on top with their place; arrows correct a slip without starting again. */
export function RankInput({ items, order, onChange, disabled, text }: { items: { id: string; label: string }[]; order: string[]; onChange: (o: string[]) => void; disabled?: boolean; text: RankText }) {
  const label = (id: string) => items.find((i) => i.id === id)?.label ?? "", rest = items.filter((i) => !order.includes(i.id));
  const move = (i: number, d: number) => { const o = [...order]; [o[i], o[i + d]] = [o[i + d], o[i]]; onChange(o); };
  return (
    <div className="bb-rankin">
      {order.length > 0 && <><h2>{text.yours}</h2><ol>{order.map((id, i) => (
        <li key={id}><b>{i + 1}</b><span>{label(id)}</span>
          <span className="bb-rankin-move">
            <IconButton icon="up" label={text.up(label(id))} disabled={disabled || i === 0} onClick={() => move(i, -1)} />
            <IconButton icon="down" label={text.down(label(id))} disabled={disabled || i === order.length - 1} onClick={() => move(i, 1)} />
            <IconButton icon="x" label={text.remove(label(id))} disabled={disabled} onClick={() => onChange(order.filter((x) => x !== id))} />
          </span></li>
      ))}</ol></>}
      {rest.length > 0 && <>{order.length > 0 && <h2>{text.left}</h2>}<ul>{rest.map((it) => (
        <li key={it.id}><button type="button" disabled={disabled} aria-label={text.add(it.label, order.length + 1)} onClick={() => onChange([...order, it.id])}><i aria-hidden="true" /><span>{it.label}</span></button></li>
      ))}</ul></>}
    </div>
  );
}

export type PointsText = { less: (l: string) => string; more: (l: string) => string; points: (l: string) => string };
/** Sharing out a budget. The bar under each item is its part of the whole budget. */
export function PointsInput({ items, budget, points, onChange, disabled, text }: { items: { id: string; label: string }[]; budget: number; points: Record<string, number>; onChange: (p: Record<string, number>) => void; disabled?: boolean; text: PointsText }) {
  const used = items.reduce((a, i) => a + (points[i.id] ?? 0), 0), left = budget - used, step = Math.max(1, Math.round(budget / 20));
  const set = (id: string, v: number) => onChange({ ...points, [id]: clamp(Math.round(v) || 0, 0, (points[id] ?? 0) + left) });
  return (
    <ul className="bb-pointsin">
      {items.map((it) => { const v = points[it.id] ?? 0; return (
        <li key={it.id}>
          <span className="bb-pointsin-label">{it.label}</span>
          <span className="bb-stepper">
            <button type="button" disabled={disabled || v === 0} aria-label={text.less(it.label)} onClick={() => set(it.id, v - step)}>−</button>
            <input inputMode="numeric" value={v} disabled={disabled} aria-label={text.points(it.label)} onFocus={(e) => e.target.select()} onChange={(e) => set(it.id, Number(e.target.value.replace(/\D/g, "")))} />
            <button type="button" disabled={disabled || left === 0} aria-label={text.more(it.label)} onClick={() => set(it.id, v + step)}>+</button>
          </span>
          <i className="bb-pointsin-bar" aria-hidden="true"><i style={{ width: `${(v / budget) * 100}%` }} /></i>
        </li>
      ); })}
    </ul>
  );
}

export type Place = { x: number; y: number };
export type PadMark = { key: string; at: Place; letter?: string; tone?: number };
/**
 * A surface to put one mark on: the 2×2 grid or a picture. Tapping places the mark, dragging the mark moves it, and
 * touching anywhere else still scrolls the page. Two sliders, seen only with a keyboard or a screen reader, do the same.
 * `y` counts from the top.
 */
export function PlacePad({ marks, active, onPlace, disabled, labels, className, children }: { marks: PadMark[]; /** Which mark a tap moves. */ active: PadMark | null; onPlace: (p: Place) => void; disabled?: boolean; labels: [x: string, y: string]; className?: string; children?: ReactNode }) {
  const pad = useRef<HTMLDivElement>(null), [held, setHeld] = useState(false);
  const at = (e: { clientX: number; clientY: number }) => { const r = pad.current!.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
  const drag = { onPointerDown: (e: PointerEvent<HTMLElement>) => { if (disabled) return; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); }, onPointerMove: (e: PointerEvent<HTMLElement>) => { if (held) onPlace(at(e)); }, onPointerUp: () => setHeld(false), onPointerCancel: () => setHeld(false) };
  const p = active?.at;
  return (
    <div className={`bb-pad${disabled ? " is-off" : ""}${className ? ` ${className}` : ""}`}>
      {(["x", "y"] as const).map((k, i) => <input key={k} type="range" className="bb-vh" min={0} max={100} step={2} disabled={disabled} aria-label={labels[i]} value={Math.round((p ? (k === "y" ? 1 - p.y : p.x) : 0.5) * 100)}
        onChange={(e) => { const v = Number(e.target.value) / 100, now = p ?? { x: 0.5, y: 0.5 }; onPlace(k === "x" ? { ...now, x: v } : { ...now, y: 1 - v }); }} />)}
      <div className="bb-pad-face" ref={pad} onClick={(e) => { if (!disabled) onPlace(at(e)); }}>
        {children}
        {[...marks].sort((a, b) => Number(a.key === active?.key) - Number(b.key === active?.key)).map((m) => { const on = m.key === active?.key; return (
          <span key={m.key} className={`bb-pad-mark${on ? " is-on" : ""}`} style={{ left: `${m.at.x * 100}%`, top: `${m.at.y * 100}%`, ...(m.tone === undefined ? {} : { "--c": dataColor(m.tone) }) } as object} {...(on ? { ...drag, onClick: (e) => e.stopPropagation() } : {})} aria-hidden="true"><i>{m.letter}</i></span>
        ); })}
      </div>
    </div>
  );
}

/** Statements to place, one at a time. A placed one shows a tick; any of them can be taken up again. */
export function PlaceList({ items, at, placed, onPick, disabled, placedLabel }: { items: { id: string; label: string }[]; at: number; placed: (id: string) => boolean; onPick: (i: number) => void; disabled?: boolean; placedLabel: string }) {
  return (
    <ul className="bb-placelist">
      {items.map((s, i) => (
        <li key={s.id}><button type="button" aria-pressed={i === at} disabled={disabled} className={i === at ? "is-on" : undefined} style={{ "--c": dataColor(i) } as object} onClick={() => onPick(i)}>
          <b aria-hidden="true">{LETTERS[i]}</b><span>{s.label}</span>{placed(s.id) && <><Icon name="check" /><span className="bb-vh">{placedLabel}</span></>}
        </button></li>
      ))}
    </ul>
  );
}

/** Other people's words, to vote for. The number and the pressed state are the server's; `waiting` is a tap it has not confirmed. */
export function VoteList({ title, items, onVote, disabled, done, votes, sending = "Sending" }: { title: string; items: { id: string; text: string; upvotes: number; voted: boolean; waiting?: boolean; closed?: boolean }[]; onVote: (id: string) => void; disabled?: boolean; done: string; votes: (n: number) => string; sending?: string }) {
  return (
    <section className="bb-votes">
      <h2>{title}</h2>
      <ul>{items.map((q) => (
        <li key={q.id} className={q.closed ? "is-closed" : undefined}><p>{q.text}</p>
          {q.closed ? <small><Icon name="check" size={14} />{done}</small>
            : <button type="button" aria-pressed={q.voted} aria-busy={q.waiting || undefined} aria-label={`${votes(q.upvotes)}${q.waiting ? `, ${sending}` : ""}: ${q.text}`} disabled={disabled} onClick={() => onVote(q.id)}>{q.waiting ? <LoadingDots size="s" /> : <Icon name="up" size={16} />}{q.upvotes}</button>}
        </li>
      ))}</ul>
    </section>
  );
}

/** Reactions float over the projector for a moment. They are content, so they are emoji; each has a spoken name. */
export function Reactions({ label, items, onReact, disabled }: { label: string; items: { emoji: string; name: string }[]; onReact: (e: string) => void; disabled?: boolean }) {
  return (
    <div className="bb-reactions" role="group" aria-label={label}>
      {items.map((r) => <button key={r.emoji} type="button" aria-label={r.name} disabled={disabled} onClick={() => onReact(r.emoji)}>{r.emoji}</button>)}
    </div>
  );
}
