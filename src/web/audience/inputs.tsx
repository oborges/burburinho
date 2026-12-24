// One input for each kind of question. Each builds the same payload as before and hands it up with a few words that say
// what was answered; sending, waiting and confirming are the same for all of them (Audience.tsx).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnswerOptions, SubmitBar } from "@bb/components/audience.tsx";
import { PlaceList, PlacePad, PointsInput, RankInput, ScaleInput, SliderRow, type Place } from "@bb/components/audience-inputs.tsx";
import { Button, Chip, LoadingDots, TextArea, TextField } from "@bb/components/controls.tsx";
import { ResponseMeter } from "@bb/components/meter.tsx";
import { Icon } from "@bb/components/icons.tsx";
import type { AudienceSlide as Slide, AudienceState } from "../../shared/protocol.ts";
import { QA_MAX, TEXT_MAX, WORD_MAX, snap } from "../../shared/slides.ts";
import { formatNumber, locale } from "../common/i18n-core.ts";
import { plainNumber, readNumber } from "./numbers.ts";
import type { Said } from "./outbox.ts";
import { t, tn } from "./strings.ts";

/** How an answer to the question on screen is doing. `idle`: nothing is on its way. */
export type Sending = "idle" | "sending" | "waiting" | "slow" | "failed";
export type Ask = {
  s: AudienceState; sending: Sending; retry: () => void;
  /** Nothing can be given right now: voting is closed, or the question changed a moment ago. */
  closed: boolean; held: boolean;
  /** False when an answer to this question is already on its way. */
  send: (payload: unknown, said: Said) => boolean;
  /** Answers to this question that the server has, and the words of those on their way. */
  given: { id: string; said: Said | null }[]; onWay: Said[];
};
const LETTERS = "ABCDEFGHIJ";
export const named = (items: readonly { id: string; label: string }[]) => items.map((it, i) => ({ id: it.id, label: it.label || t("item", { n: i + 1 }) }));
const off = (a: Ask) => a.closed || a.held || a.sending !== "idle";

/** The bottom bar in every state an answer can be in. "Sent" is not one of them: that is the confirmation screen. */
function Bar({ a, ready, missing, label = t("send"), onSend }: { a: Ask; ready: boolean; missing: string; label?: string; onSend: () => void }) {
  if (a.sending === "slow" || a.sending === "failed") return <SubmitBar note={<p className="bb-phone-says" role="status">{t(a.sending === "slow" ? "slow" : "failed")}</p>} action={t("retry")} onSubmit={a.retry} />;
  if (a.sending !== "idle") return <SubmitBar note={<p className="bb-vh" role="status">{t(a.sending === "waiting" ? "send.waiting" : "send.sending")}</p>} action={t(a.sending === "waiting" ? "send.waiting" : "send.sending")} sending onSubmit={() => {}} />;
  if (a.closed) return <Closed />;
  const { responded: n, participants: total } = a.s.counts;
  return <SubmitBar room={total > 1 ? <ResponseMeter n={n} total={total} label={t("answered.of", { n, total })} /> : undefined} action={ready ? label : missing} disabled={!ready || a.held} onSubmit={onSend} />;
}
/** The room so far, where the answer itself is the only button. */
function Answering({ a }: { a: Ask }) {
  const { responded: n, participants: total } = a.s.counts;
  return total > 1 ? <div className="bb-submit"><ResponseMeter n={n} total={total} label={t("answered.of", { n, total })} /></div> : null;
}
export const Closed = () => <div className="bb-submit"><p className="bb-phone-says" role="status"><Icon name="lock" /><span><b>{t("closed")}.</b> {t("closed.body")}</span></p></div>;

export function ChoiceInput({ slide, a }: { slide: Slide<"multiple_choice">; a: Ask }) {
  const { options, multiple } = slide.config, labels = named(options).map((o) => o.label), [ids, setIds] = useState<string[]>([]);
  const picked = options.flatMap((o, i) => (ids.includes(o.id) ? [i] : [])), said = (i: number) => `${LETTERS[i]} ${labels[i]}`;
  // One answer: the tap is the answer. What is on its way decides what looks chosen, so a refused answer never does.
  if (!multiple) { const at = labels.findIndex((_, i) => said(i) === a.onWay[0]?.[0]); return <>
    <AnswerOptions mode="single" labels={labels} value={at < 0 ? [] : [at]} label={slide.config.question} disabled={off(a)} tapOnly onChange={([i]) => a.send({ choices: [options[i].id] }, [said(i)])} />
    {a.sending !== "idle" || a.closed ? <Bar a={a} ready missing="" onSend={() => {}} /> : <Answering a={a} />}
  </>; }
  return <>
    <AnswerOptions mode="multiple" max={options.length} labels={labels} value={picked} label={slide.config.question} disabled={off(a)} onChange={(v) => setIds(v.map((i) => options[i].id))}
      counter={(n) => (n ? tn("picked", n) : t("many"))} />
    <Bar a={a} ready={!!picked.length} missing={t("send.choose")} label={picked.length > 1 ? t("send.many", { n: picked.length }) : undefined} onSend={() => a.send({ choices: picked.map((i) => options[i].id) }, picked.map(said))} />
  </>;
}

/** Words already sent, and those on their way: outlined, with the murmur, until the server has them. */
function Words({ a }: { a: Ask }) {
  const sent = a.given.flatMap((g) => g.said ?? []), way = a.onWay.flat();
  if (!sent.length && !way.length) return null;
  return <div><p className="bb-vh">{t("word.mine")}</p><ul className="bb-phone-chips">{sent.map((w, i) => <li key={`s${i}`}><Chip>{w}</Chip></li>)}{way.map((w, i) => <li key={`w${i}`}><span className="bb-chip is-waiting"><LoadingDots size="s" label={t("send.sending")} />{w}</span></li>)}</ul></div>;
}
export const SentWords = Words;

const FIELDS = 3; // shown at first; a longer limit opens one more field each time the last one is used
/**
 * A limited number of words: a field for each and one button for all. With a single field that emptied after every word,
 * people wrote all their words in it at once and were then asked for more.
 */
export function WordsInput({ slide, a }: { slide: Slide<"word_cloud">; a: Ask }) {
  const left = Math.max(1, slide.config.maxPerPerson - a.given.length - a.onWay.length), [texts, setTexts] = useState<string[]>([]), form = useRef<HTMLFormElement>(null);
  const used = texts.findLastIndex((x) => x.trim()) + 1, shown = Math.min(left, Math.max(FIELDS, used + 1)), words = texts.slice(0, left).map((x) => x.trim()).filter(Boolean), pending = a.sending !== "idle";
  const go = () => { if (!words.length || off(a)) return; for (const w of words) a.send({ text: w }, [w]); setTexts([]); };
  const next = () => { const f = [...form.current!.querySelectorAll("input")], at = f.indexOf(document.activeElement as HTMLInputElement), to = f.slice(at + 1).find((x) => !x.value.trim()); if (to && f[at]?.value.trim()) to.focus(); else go(); };
  return <>
    <div className="bb-phone-body">
      {!pending && !a.closed && <form ref={form} className="bb-phone-words" onSubmit={(e) => { e.preventDefault(); next(); }}>
        {left > 1 && <p className="bb-phone-hint">{t("word.each", { n: left })}</p>}
        {Array.from({ length: shown }, (_, i) => <TextField key={i} label={left > 1 ? t("word.n", { n: i + 1 }) : t("word.label")} hideLabel placeholder={left > 1 ? t("word.n", { n: i + 1 }) : t("word.ph")} value={texts[i] ?? ""} maxLength={WORD_MAX} autoComplete="off" autoCapitalize="none" enterKeyHint={i < shown - 1 ? "next" : "send"}
          onChange={(e) => { const v = e.target.value; setTexts((x) => Array.from({ length: Math.max(x.length, i + 1) }, (_, k) => (k === i ? v : x[k] ?? ""))); }} />)}
        <button type="submit" hidden />
      </form>}
      <Words a={a} />
    </div>
    <Bar a={a} ready={!!words.length} missing={t("word.none")} label={words.length > 1 ? t("word.sendAll", { n: words.length }) : undefined} onSend={go} />
  </>;
}

/** As many words as people like, one after the other. */
export function WordInput({ a }: { a: Ask }) {
  const [text, setText] = useState(""), stuck = a.sending === "slow" || a.sending === "failed" || a.sending === "waiting";
  const go = () => { const w = text.trim(); if (!w || a.held || a.closed) return; a.send({ text: w }, [w]); setText(""); };
  return <div className="bb-phone-body">
    {a.closed ? null : <form className="bb-phone-send" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <TextField label={t("word.label")} hideLabel placeholder={t("word.ph")} value={text} maxLength={WORD_MAX} autoComplete="off" autoCapitalize="none" enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
      <Button type="submit" variant="primary" disabled={!text.trim() || a.held}>{t("word.send")}</Button>
    </form>}
    {!a.closed && <p className="bb-phone-hint">{t("word.any")}</p>}
    <Words a={a} />
    {stuck && <p className="bb-phone-says" role="status">{t(a.sending === "waiting" ? "send.waiting" : a.sending === "slow" ? "slow" : "failed")}{a.sending !== "waiting" && <button type="button" className="bb-phone-link" onClick={a.retry}>{t("retry")}</button>}</p>}
    {a.closed && <Closed />}
  </div>;
}

/** A longer text: an open answer or a question for the presenter. The button stands under the field, above the keyboard. */
export function TextInput({ a, kind, more }: { a: Ask; kind: "text" | "qa"; more: boolean }) {
  const [text, setText] = useState(""), max = kind === "qa" ? QA_MAX : TEXT_MAX, [seen, setSeen] = useState(a.given.length), done = a.given.length > seen;
  // The text leaves the field only once the server has it, so a refused answer can be corrected.
  useEffect(() => { if (done) setText(""); }, [done]);
  const pending = a.sending !== "idle", shown = pending ? a.onWay.at(-1)?.[0] ?? text : text;
  const go = () => { const w = text.trim(); if (!w || off(a)) return; setSeen(a.given.length); a.send({ text: w }, [w]); };
  if (a.closed && !pending) return <Closed />;
  return <form className="bb-phone-body" onSubmit={(e) => { e.preventDefault(); go(); }}>
    <TextArea label={t(kind === "qa" ? "qa.label" : "text.label")} placeholder={t(kind === "qa" ? "qa.ph" : "text.ph")} rows={3} value={shown} maxLength={max} counter={{ value: [...shown].length, max }} enterKeyHint="send" readOnly={pending}
      onChange={(e) => { setText(e.target.value); setSeen(a.given.length); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} />
    {a.sending === "slow" || a.sending === "failed" ? <><p className="bb-phone-says" role="status">{t(a.sending === "slow" ? "slow" : "failed")}</p><Button variant="primary" size="touch" full onClick={a.retry}>{t("retry")}</Button></>
      : <Button type="submit" variant="primary" size="touch" full loading={pending} disabled={!pending && (!text.trim() || a.held)}>{pending ? t(a.sending === "waiting" ? "send.waiting" : "send.sending") : t(kind === "qa" ? "qa.send" : "send")}</Button>}
    <p className="bb-phone-says" role="status">{done && !pending ? <><Icon name="check" />{t(kind === "qa" ? "qa.sent" : "text.sent")}</> : more && !pending ? t("text.more") : null}</p>
  </form>;
}

export function ScalesInput({ slide, a }: { slide: Slide<"scales">; a: Ask }) {
  const { min, max, minLabel, maxLabel, skippable } = slide.config, items = named(slide.config.statements), [values, setValues] = useState<Record<string, number | null>>({});
  const given = items.filter((i) => values[i.id] != null).length, left = items.length - given;
  return <>
    <div className="bb-phone-body">
      <div className="bb-scale-ends"><span>{min} {minLabel}</span><span>{max} {maxLabel}</span></div>
      <div>{items.map((it) => <ScaleInput key={it.id} label={it.label} min={min} max={max} ends={[minLabel, maxLabel]} value={values[it.id] ?? null} clearable={skippable} disabled={off(a)} onChange={(v) => setValues((x) => ({ ...x, [it.id]: v }))} />)}</div>
    </div>
    <Bar a={a} ready={skippable ? given > 0 : left === 0} missing={given ? tn("scale.left", left) : t("scale.none")} onSend={() => a.send({ values: Object.fromEntries(items.map((i) => [i.id, values[i.id] ?? null])) }, items.filter((i) => values[i.id] != null).map((i) => `${i.label}: ${values[i.id]}`))} />
  </>;
}

export function RankingInput({ slide, a }: { slide: Slide<"ranking">; a: Ask }) {
  const items = named(slide.config.items), [raw, setOrder] = useState<string[]>([]), order = raw.filter((id) => items.some((i) => i.id === id));
  return <>
    <div className="bb-phone-body"><RankInput items={items} order={order} onChange={setOrder} disabled={off(a)} text={{ yours: t("rank.yours"), left: t("rank.rest"), up: (item) => t("rank.up", { item }), down: (item) => t("rank.down", { item }), remove: (item) => t("rank.remove", { item }), add: (item, n) => t("rank.add", { item, n }) }} /></div>
    <Bar a={a} ready={!!order.length} missing={t("rank.none")} onSend={() => a.send({ order }, order.map((id, i) => `${i + 1}. ${items.find((x) => x.id === id)!.label}`))} />
  </>;
}

export function GuessInput({ slide, a }: { slide: Slide<"guess_number">; a: Ask }) {
  const { min, max, step } = slide.config, [text, setText] = useState(""), pt = locale() === "pt-BR", n = readNumber(text, pt), ok = Number.isFinite(n) && n >= min && n <= max;
  const write = (v: number) => setText(plainNumber(v, pt)), range = { min, max };
  return <>
    <div className="bb-phone-body bb-guessin">
      <TextField label={t("guess.label")} hideLabel className="bb-code-input" inputMode={min < 0 ? "text" : "decimal"} autoComplete="off" placeholder="?" value={text} disabled={off(a)} error={text && !ok ? t("guess.bad", range) : undefined} hint={t("guess.range", range)} onChange={(e) => setText(e.target.value)} onBlur={() => { if (ok) write(snap(n, min, step)); }} />
      <SliderRow label={t("guess.label")} min={min} max={max} step={step} value={ok ? n : null} disabled={off(a)} onChange={write} />
    </div>
    <Bar a={a} ready={ok} missing={t("guess.none")} onSend={() => { const value = Math.min(max, snap(n, min, step)); write(value); a.send({ value }, [plainNumber(value, pt)]); }} />
  </>;
}

export function PointsAsk({ slide, a }: { slide: Slide<"hundred_points">; a: Ask }) {
  const { budget } = slide.config, items = named(slide.config.items), [points, setPoints] = useState<Record<string, number>>({}), used = items.reduce((n, i) => n + (points[i.id] ?? 0), 0);
  return <>
    <div className="bb-phone-body">
      <p className="bb-points-left" role="status"><b>{formatNumber(budget - used)}</b> {t("points.left", { n: budget })}</p>
      <PointsInput items={items} budget={budget} points={points} onChange={setPoints} disabled={off(a)} text={{ less: (item) => t("points.less", { item }), more: (item) => t("points.more", { item }), points: (item) => t("points.of", { item }) }} />
    </div>
    <Bar a={a} ready={used > 0} missing={t("points.none")} onSend={() => a.send({ points: Object.fromEntries(items.map((i) => [i.id, points[i.id] ?? 0])) }, items.filter((i) => points[i.id]).map((i) => `${i.label}: ${formatNumber(points[i.id])}`))} />
  </>;
}

/** Positions are kept from the top, as drawn; the server counts y from the bottom. */
export function GridAsk({ slide, a }: { slide: Slide<"grid_2x2">; a: Ask }) {
  const { xLabel, yLabel, skippable } = slide.config, items = named(slide.config.statements), [at, setAt] = useState(0), [places, setPlaces] = useState<Record<string, Place>>({});
  const marks = items.flatMap((it, i) => (places[it.id] ? [{ key: it.id, at: places[it.id], letter: LETTERS[i], tone: i }] : [])), now = items[Math.min(at, items.length - 1)], count = marks.length;
  return <>
    <div className="bb-phone-body">
      <div>
        <p className="bb-axis"><Icon name="up" size={14} />{yLabel}</p>
        <PlacePad className="is-grid" marks={marks} active={marks.find((m) => m.key === now.id) ?? null} disabled={off(a)} labels={[t("grid.x", { axis: xLabel }), t("grid.y", { axis: yLabel })]} onPlace={(p) => setPlaces((x) => ({ ...x, [now.id]: p }))} />
        <p className="bb-axis is-x">{xLabel}<Icon name="right" size={14} /></p>
      </div>
      <p className="bb-phone-hint" aria-live="polite">{places[now.id] ? t("grid.move") : t("grid.hint", { item: now.label })}{skippable && items.length > 1 && !count ? ` ${t("grid.skip")}` : ""}</p>
      <PlaceList items={items} at={at} placed={(id) => !!places[id]} onPick={setAt} disabled={off(a)} placedLabel={t("grid.done")} />
    </div>
    <Bar a={a} ready={skippable ? count > 0 : count === items.length} missing={count ? tn("scale.left", items.length - count) : t("grid.none")}
      onSend={() => a.send({ values: Object.fromEntries(items.map((i) => [i.id, places[i.id] ? { x: places[i.id].x, y: 1 - places[i.id].y } : null])) }, items.filter((i) => places[i.id]).map((i) => t("grid.said", { item: i.label })))} />
  </>;
}

export function PinAsk({ slide, a }: { slide: Slide<"pin_on_image">; a: Ask }) {
  const [pin, setPin] = useState<Place | null>(null), mark = pin ? { key: "pin", at: pin } : null;
  if (!slide.config.image) return <div className="bb-phone-body"><p className="bb-phone-hint">{t("pin.empty")}</p></div>;
  return <>
    <div className="bb-phone-body">
      <PlacePad marks={mark ? [mark] : []} active={mark} disabled={off(a)} labels={[t("pin.x"), t("pin.y")]} onPlace={setPin}><img src={slide.config.image} alt={t("pin.alt")} draggable={false} /></PlacePad>
      <p className="bb-phone-hint">{t(pin ? "pin.move" : "pin.hint")}</p>
    </div>
    <Bar a={a} ready={!!pin} missing={t("pin.none")} onSend={() => pin && a.send({ x: pin.x, y: pin.y }, [t("pin.said")])} />
  </>;
}

export const Question = ({ text, children }: { text: string; children?: ReactNode }) => <div className="bb-phone-ask"><h1 tabIndex={-1} className={text.length > 70 ? "is-long" : undefined}>{text}</h1>{children}</div>;
