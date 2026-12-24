// The contextual inspector: what this slide has, and nothing else. Every setting comes from settings.ts.
import { useId, useRef, useState, type ReactNode } from "react";
import { Button, IconButton, LoadingDots, NumberInput, Segmented, Select, TextArea, TextField, InlineSelect } from "@bb/components/controls.tsx";
import { chartText } from "@bb/components/chart-text.ts";
import { dataColor } from "@bb/components/chart-fit.ts";
import { Icon, type IconName } from "@bb/components/icons.tsx";
import { Menu, type MenuItem } from "@bb/components/overlays.tsx";
import { ThemePicker } from "@bb/components/presentation.tsx";
import { itemsOf, type Issue } from "../../../shared/editing.ts";
import { THEMES, type Presentation, type Slide, type SlideType, type ThemeId } from "../../../shared/types.ts";
import { locale, t, tn, type MessageKey } from "../../common/i18n.ts";
import { api } from "../api.ts";
import { ITEM_MAX, QUESTION_MAX } from "./Canvas.tsx";
import type { Editing } from "./editing-types.ts";
import { letter, type Fix, type Report } from "./readability.tsx";
import { percentOf, sentenceOf, settingsOf, summary, type Setting } from "./settings.ts";

export const TYPE_ICON: Record<SlideType, IconName> = {
  multiple_choice: "list", word_cloud: "cloud", open_ended: "text", scales: "scales", ranking: "rank", qa: "qa", guess_number: "target", hundred_points: "split", grid_2x2: "grid", pin_on_image: "pin",
  quiz_choice: "quiz", quiz_text: "keyboard", leaderboard: "board", text: "notes",
};
export const itemKind = (s: Slide): "answer" | "statement" | "item" => ("options" in s.config ? "answer" : "statements" in s.config ? "statement" : "item");
export const itemMax = (s: Slide) => (s.type === "quiz_choice" ? 6 : s.type === "grid_2x2" ? 8 : 10);
/** As the stage marks them: letters for what is chosen, numbers for what is rated or ordered. */
const usesLetters = (s: Slide) => "options" in s.config || s.type === "hundred_points";
export const itemName = (s: Slide, i: number) => t("item.named", { kind: t(`item.${itemKind(s)}`), x: usesLetters(s) ? letter(i) : String(i + 1) });

export function Section({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`ed-section${className ? ` ${className}` : ""}`}><header><h2>{title}</h2>{aside}</header>{children}</section>;
}
function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return <div className="ed-row">{htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span aria-hidden="true">{label}</span>}{children}</div>;
}
function Control({ s, set }: { s: Setting; set: (x: Setting, v: string) => void }) {
  const id = useId();
  if (s.kind === "text") return <TextField label={s.label} value={s.value} maxLength={s.maxLength} onChange={(e) => set(s, e.target.value)} />;
  if (s.kind === "number") return <Row label={s.label} htmlFor={id}><NumberInput id={id} value={s.value} min={s.min} max={s.max} step={s.step} placeholder={s.placeholder} onCommit={(v) => set(s, v)} /></Row>;
  const long = s.options!.length > 3 || s.options!.reduce((n, o) => n + o.control.length, 0) > 22;
  return long ? <Row label={s.label}><Select label={s.label} hideLabel value={s.value} onChange={(e) => set(s, e.target.value)} options={s.options!.map((o) => [o.value, o.control])} /></Row>
    : <Row label={s.label}><Segmented size="s" label={s.label} value={s.value} onChange={(v) => set(s, v)} options={s.options!.map((o) => [o.value, o.control] as [string, string])} /></Row>;
}

/** The setup in words. The same settings as the inspector, read and written through the same definitions. */
export function Sentence({ slide, set, open, setOpen }: { slide: Slide; set: (x: Setting, v: string) => void; open: boolean; setOpen: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className={`ed-setup${open ? "" : " is-closed"}`}>
      <button type="button" className="ed-setup-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="chev" size={14} /><span>{open ? t("sent.toggle") : summary(slide)}</span></button>
      {open && <p className="ed-sentence" id={id}>{sentenceOf(slide).map((x, i, all) => {
        // Punctuation after a control stays on the control's line.
        const lead = (y: unknown) => (typeof y === "string" ? /^[.,;:]+/.exec(y)?.[0] ?? "" : "");
        if (typeof x === "string") return <span key={i}>{i && typeof all[i - 1] !== "string" ? x.slice(lead(x).length) : x}</span>;
        return <span key={i} className="ed-word">{x.options ? <InlineSelect label={x.label} value={x.value} onChange={(e) => set(x, e.target.value)} options={x.options.map((o) => [o.value, o.phrase])} />
          : <NumberInput inline label={x.label} value={x.value} min={x.min} max={x.max} step={x.step} onCommit={(v) => set(x, v)} />}{lead(all[i + 1])}</span>;
      })}</p>}
    </div>
  );
}

type Props = {
  p: Presentation; slide: Slide; edit: Editing; set: (x: Setting, v: string) => void; setTheme: (v: ThemeId) => void; setNotes: (v: string) => void; actions: MenuItem[];
  issues: Issue[]; report?: Report; people: number; /** Some of them answered in a session without a copy of its slides. */ legacy: boolean; onFix: (f: Fix) => void; onShow: (r: Extract<Report, { ok: false }>) => void; onResults: () => void;
};
export function Inspector({ p, slide, edit, set, setTheme, setNotes, actions, issues, report, people, legacy, onFix, onShow, onResults }: Props) {
  const settings = settingsOf(slide), of = (k: MessageKey) => settings.filter((x) => x.section === k), kind = itemKind(slide), list = itemsOf(slide);
  const sections = [...new Set(settings.map((x) => x.section))].filter((k) => k !== "in.advanced" && k !== "item.answers"), advanced = of("in.advanced"), c = slide.config as any;
  const main = "question" in c ? ["question", t("f.question")] : slide.type === "text" ? ["heading", t("f.heading")] : ["title", t("f.title")];
  return (
    <aside className="ed-inspector" aria-label={t("ed.settings")}>
      <Section title={t("in.slide")} aside={<Menu label={t("ed.slideMenu")} align="end" items={actions} trigger={(x) => <IconButton {...x} icon="more" size="s" label={t("ed.slideMenu")} />} />}>
        <Row label={t("in.type")}><span className="ed-type"><Icon name={TYPE_ICON[slide.type]} size={15} /><span className="bb-vh">{t("in.type")} </span>{t(`type.${slide.type}`)}</span></Row>
        <div className="ed-themes"><span aria-hidden="true">{t("in.stage")} <b>{t(`theme.${p.theme}`)}</b></span>
          <ThemePicker label={t("in.stage")} value={p.theme} onChange={setTheme} options={THEMES.map((id) => [id, t(`theme.${id}`)] as const)} /></div>
        <div className="ed-narrow-only"><TextArea label={main[1]} rows={2} maxLength={QUESTION_MAX} value={c[main[0]]} onChange={(e) => edit.patch({ [main[0]]: e.target.value }, main[0])} /></div>
      </Section>

      <Checks slide={slide} issues={issues} report={report} edit={edit} onFix={onFix} onShow={onShow} />
      {people > 0 && <details className="ed-kept"><summary><Icon name="people" size={14} /><span>{tn("kept.title", people)}</span><Icon name="chev" size={13} /></summary><p>{t("kept.body")}{legacy && <> {t("kept.legacy")}</>} <button type="button" onClick={onResults}>{t("kept.see")}</button></p></details>}

      {list && <Section title={t(`item.${kind}s`)} aside={<small>{list.length} / {itemMax(slide)}</small>}>
        <ol className="ed-items">{list.map((it, i) => (
          <li key={it.id} className={edit.selected === it.id ? "is-selected" : undefined}>
            {slide.type === "quiz_choice" ? <button type="button" aria-pressed={slide.config.correctId === it.id} aria-label={t("item.correct", { x: edit.name(i) })} title={t("item.markCorrect")} className="ed-right" onClick={() => edit.patch({ correctId: it.id })}>{slide.config.correctId === it.id ? <Icon name="check" size={13} /> : letter(i)}</button>
              : <i className="ed-chip" data-stage={p.theme} style={{ background: slide.type === "ranking" || slide.type === "scales" ? "var(--color-text-secondary)" : dataColor(i) }} aria-hidden="true">{usesLetters(slide) ? letter(i) : i + 1}</i>}
            <input value={it.label} maxLength={ITEM_MAX} aria-label={edit.name(i)} placeholder={edit.name(i)} data-inspector-field={it.id} onFocus={() => edit.select(it.id)} onChange={(e) => edit.setItem(i, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); const n = e.currentTarget.closest("li")!.nextElementSibling?.querySelector("input"); if (n) n.focus(); else edit.addItem(); } if (e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); edit.moveItem(i, e.key === "ArrowUp" ? -1 : 1); } }} />
            {list.length > 2 && <IconButton icon="x" size="s" label={t("item.remove", { x: edit.name(i) })} onClick={() => edit.removeItem(i)} />}
          </li>))}</ol>
        {slide.type === "quiz_choice" && <p className="ed-about">{t("item.pickCorrect")}</p>}
        {list.length < itemMax(slide) && <Button variant="ghost" size="s" icon="plus" full onClick={edit.addItem}>{t(`item.add.${kind}`)}</Button>}
        {of("item.answers").map((s) => <Control key={s.id} s={s} set={set} />)}
      </Section>}

      {slide.type === "pin_on_image" && <Section title={t("in.image")}><ImageField value={slide.config.image} onChange={(image) => edit.patch({ image })} /></Section>}
      {slide.type === "quiz_text" && <Section title={t("in.accepted")}>
        <div className="ed-accepted">{slide.config.answers.map((a, i, all) => <div key={i}><TextField hideLabel label={t("in.acceptedOne", { n: i + 1 })} placeholder={t("in.acceptedOne", { n: i + 1 })} value={a} maxLength={100} onChange={(e) => edit.patch({ answers: all.map((x, j) => (j === i ? e.target.value : x)) }, `accepted${i}`)} />
          {all.length > 1 && <IconButton icon="x" size="s" label={t("item.remove", { x: t("in.acceptedOne", { n: i + 1 }) })} onClick={() => edit.patch({ answers: all.filter((_, j) => j !== i) })} />}</div>)}</div>
        <p className="ed-about">{t("in.acceptedAbout")}</p>
        <Button variant="ghost" size="s" icon="plus" full onClick={() => edit.patch({ answers: [...slide.config.answers, ""] })}>{t("in.addAccepted")}</Button>
      </Section>}
      {slide.type === "text" && <div className={slide.config.body ? "ed-narrow-only" : undefined}><Section title={t("f.body")}><TextArea hideLabel label={t("f.body")} rows={4} placeholder={t("f.addText")} value={slide.config.body} onChange={(e) => edit.patch({ body: e.target.value }, "body")} /></Section></div>}

      {sections.map((k) => <Section key={k} title={t(k)}>
        {of(k).map((s) => <Control key={s.id} s={s} set={set} />)}
        {k === "in.results" && slide.type === "multiple_choice" && slide.config.showPercent && slide.config.multiple && <p className="ed-about">{t(percentOf(slide.config) === "choices" ? "pct.choices" : "pct.people")}</p>}
      </Section>)}
      {advanced.length > 0 && <details className="ed-section ed-advanced"><summary><h2>{t("in.advanced")}</h2><Icon name="plus" size={14} /></summary>{advanced.map((s) => <Control key={s.id} s={s} set={set} />)}</details>}

      <Section title={t("in.notes")} aside={<small>{t("in.notesAbout")}</small>} className="ed-notes"><TextArea hideLabel label={t("in.notes")} rows={4} maxLength={5000} placeholder={t("in.notesPlaceholder")} value={slide.notes ?? ""} onChange={(e) => setNotes(e.target.value)} /></Section>
    </aside>
  );
}

const needText = (s: Slide, x: Issue, edit: Editing) => {
  const name = x.at === undefined ? "" : edit.name(x.at), blank = itemsOf(s)?.flatMap((y, i) => (y.label.trim() ? [] : [i])) ?? [];
  return x.need === "item" ? t("need.item", { x: blank.length > 1 ? blank.map((i) => (usesLetters(s) ? letter(i) : i + 1)).join(", ") : name, shown: chartText(locale())[itemKind(s) === "answer" ? "option" : itemKind(s) as "statement" | "item"] }) : x.need === "same" ? t("need.same", { x: name }) : t(`need.${x.need}`);
};
/** What to fix on this slide before presenting it. Not shown when there is nothing. */
function Checks({ slide, issues, report, edit, onFix, onShow }: { slide: Slide; issues: Issue[]; report?: Report; edit: Editing; onFix: (f: Fix) => void; onShow: (r: Extract<Report, { ok: false }>) => void }) {
  const r = report && !report.ok ? report : null, list = itemsOf(slide);
  if (!issues.length && !r) return null;
  const quiz = slide.type === "quiz_choice" || slide.type === "quiz_text";
  const field = (x: Issue) => (x.at !== undefined ? list![x.at].id : x.need === "question" || x.need === "heading" ? "question" : null);
  return (
    <section className="ed-checks" aria-label={t("chk.title")}>
      <h2><Icon name="alert" size={15} />{t("chk.title")}</h2>
      {issues.length > 0 && <ul>{issues.filter((x, i) => x.need !== "item" || issues.findIndex((y) => y.need === "item") === i).map((x, i) => { const f = field(x); return <li key={i}>{f ? <button type="button" onClick={() => edit.want(f)}>{needText(slide, x, edit)}</button> : needText(slide, x, edit)}</li>; })}</ul>}
      {r && <div className="ed-read" role="status">
        <h3>{t("read.title")}</h3>
        <p>{t(r.onlyWithQr ? "read.qr" : "read.always", { pct: r.pct })} {r.view !== "sample" && t(r.view === "empty" ? "read.state.empty" : quiz ? "read.state.open" : "read.state.hidden")} {!(quiz && r.view === "hidden") && <button type="button" onClick={() => onShow(r)}>{t("read.show")}</button>}</p>
        {r.fixes === null ? <p className="ed-about">{t("read.searching")}</p> : !r.fixes.length ? <p>{t("read.none")}</p> : <>
          {<p className="ed-read-lead">{t(r.afterQr ? "read.tryNoQr" : "read.try")}</p>}
          <ul className="ed-fixes">{r.fixes.map((f, i) => <li key={i}><FixLine slide={slide} f={f} edit={edit} onFix={onFix} /></li>)}</ul></>}
      </div>}
    </section>
  );
}
function FixLine({ slide, f, edit, onFix }: { slide: Slide; f: Fix; edit: Editing; onFix: (f: Fix) => void }) {
  const chart = f.kind === "chart" ? t(`chart.${f.chart}`).toLowerCase() : "";
  switch (f.kind) {
    case "chart": return <><span>{t("fix.chart", { chart })}</span><Button size="s" onClick={() => onFix(f)}>{t("fix.use", { chart })}</Button></>;
    case "split": return <><span>{tn(f.lines ? "fix.lines" : "fix.split", f.n)}</span><Button size="s" onClick={() => onFix(f)}>{t("fix.splitDo", { n: f.n })}</Button></>;
    case "shorten": return <><span>{t("fix.shorten", { n: f.to, list: f.long.length === itemsOf(slide)!.length ? t("fix.all") : f.long.map((i) => (usesLetters(slide) ? letter(i) : i + 1)).join(", ") })}</span><Button size="s" variant="ghost" onClick={() => edit.want(itemsOf(slide)![f.long[0]].id)}>{t("fix.edit", { x: edit.name(f.long[0]) })}</Button></>;
    case "question": return <><span>{t("fix.question", { n: f.to, m: f.now })}</span><Button size="s" variant="ghost" onClick={() => edit.want("question")}>{t("fix.editQuestion")}</Button></>;
    case "fewer": return <span>{t("fix.fewer", { n: f.n, m: f.of })}</span>;
    case "qr": return <span>{t("fix.qr")}</span>;
  }
}

function ImageField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [over, setOver] = useState(false), file = useRef<HTMLInputElement>(null);
  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) return setError(t("img.type"));
    if (f.size > 5 * 1024 * 1024) return setError(t("img.big"));
    setBusy(true); setError("");
    try { onChange((await api<{ url: string }>("/api/uploads", { method: "POST", body: f })).url); } catch { setError(t("img.failed")); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  return (
    <div className={`ed-image${over ? " is-over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}>
      {value && <img src={value} alt="" />}
      <div className="ed-image-do">{busy ? <span role="status"><LoadingDots size="s" /> {t("img.busy")}</span> : <><Button size="s" onClick={() => file.current?.click()}>{t(value ? "img.replace" : "img.choose")}</Button>{value ? <Button size="s" variant="ghost" onClick={() => onChange("")}>{t("img.remove")}</Button> : <span>{t("img.drop")}</span>}</>}</div>
      <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
      {error ? <p className="bb-field-error" role="alert"><Icon name="alert" size={14} />{error}</p> : <p className="ed-about">{t("img.about")}</p>}
    </div>
  );
}
