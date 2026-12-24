// The quiz on a phone: who plays, the lobby, 3-2-1, the question, the locked answer, and how it went.
// The right answer itself is never sent here; after the reveal a phone learns only whether its own answer was right.
import { useState } from "react";
import { AnswerOptions, QuizTimer } from "@bb/components/audience.tsx";
import { Button, TextField } from "@bb/components/controls.tsx";
import { Icon } from "@bb/components/icons.tsx";
import type { AudienceSlide as Slide, AudienceState } from "../../shared/protocol.ts";
import { AVATAR_SET, NAME_MAX, randomIdentity } from "../../shared/slides.ts";
import { formatNumber, locale } from "../common/i18n-core.ts";
import { useNow } from "../common/ws.ts";
import { Closed, Question, named, type Ask } from "./inputs.tsx";
import { t, tn } from "./strings.ts";

/** Name and picture. It closes when the server's next message carries the name, not when the button is pressed. */
export function NameForm({ me, onSave, onCancel, title, body, action, open }: { me: AudienceState["me"]; onSave: (name: string, avatar: string) => boolean; onCancel?: () => void; title: string; body: string; action: string; open: boolean }) {
  const [start] = useState(() => randomIdentity(me.avatar)), [name, setName] = useState(me.name ?? (locale() === "en" ? start.name : "")), [avatar, setAvatar] = useState(me.avatar || start.avatar), [sent, setSent] = useState(false);
  const faces = AVATAR_SET.includes(avatar) ? AVATAR_SET : [avatar, ...AVATAR_SET.slice(1)];
  return (
    <form className="bb-phone-body" style={{ paddingTop: 24 }} onSubmit={(e) => { e.preventDefault(); if (name.trim()) setSent(onSave(name.trim(), avatar)); }}>
      <div><h1 tabIndex={-1}>{title}</h1><p className="bb-phone-hint" style={{ marginTop: 8 }}>{body}</p></div>
      <TextField label={t("name.label")} value={name} maxLength={NAME_MAX} placeholder={t("name.hint")} autoComplete="nickname" enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
      <div className="bb-field"><span className="bb-field-label" id="face">{t("name.face")}</span>
        <div className="bb-avatars" role="radiogroup" aria-labelledby="face">{faces.map((f) => <button key={f} type="button" role="radio" aria-checked={f === avatar} onClick={() => setAvatar(f)}>{f}</button>)}</div></div>
      <Button type="submit" variant="primary" size="touch" full disabled={!name.trim() || !open} loading={sent && open && (me.name !== name.trim() || me.avatar !== avatar)}>{open ? action : t("send.waiting")}</Button>
      {onCancel && <Button variant="ghost" size="touch" full onClick={onCancel}>{t("name.cancel")}</Button>}
    </form>
  );
}

export function QuizAsk({ slide, a, ahead, open, onName }: { slide: Slide<"quiz_choice"> | Slide<"quiz_text">; a: Ask; /** How far this phone's clock is ahead of the server's. */ ahead: number; open: boolean; onName: (name: string, avatar: string) => boolean }) {
  const now = useNow(100) - ahead, { s } = a, q = s.live.quiz, [choice, setChoice] = useState<string | null>(null), [text, setText] = useState("");
  const phase = q?.slideId === slide.id ? q.phase : "lobby", timed = slide.config.scoring === "time";
  if (phase === "lobby") return s.me.name
    ? <div className="bb-phone-wait"><p className="bb-phone-face" aria-hidden="true">{s.me.avatar}</p><h1 tabIndex={-1}>{t("quiz.ready", { name: s.me.name })}</h1><p>{t(timed ? "quiz.fast" : "quiz.fixed")}</p></div>
    : <NameForm me={s.me} onSave={onName} open={open} title={t("name.quiz")} body={t("name.quizBody")} action={t("name.play")} />;
  if (phase === "countdown") { const n = Math.min(3, Math.max(1, Math.ceil((q!.endsAt - now) / 1000))); return <div className="bb-phone-wait"><h1 tabIndex={-1}>{t("quiz.soon")}</h1><p className="bb-phone-count" role="timer" aria-label={`${t("quiz.soon")} ${n}`}>{n}</p></div>; }
  if (phase === "reveal") return <Standing r={s.standing} question={slide.config.question} />;

  const locked = a.given.length > 0, pending = a.sending !== "idle", total = q!.endsAt - q!.startedAt, left = Math.max(0, q!.endsAt - now), over = left === 0;
  const seconds = Math.ceil(left / 1000), worth = timed ? Math.round(1000 - 500 * Math.min(1, Math.max(0, 1 - left / total))) : 1000, took = s.mine[0]?.elapsedMs;
  const status = locked ? <>{took != null && <b>{t("quiz.took", { s: (took / 1000).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</b>} {t("quiz.wait")}</>
    : a.sending === "slow" || a.sending === "failed" ? <>{t(a.sending)} <button type="button" className="bb-phone-link" onClick={a.retry}>{t("retry")}</button></>
    : pending ? t(a.sending === "waiting" ? "send.waiting" : "send.sending") : over ? <b>{t("quiz.time")}</b> : slide.type === "quiz_choice" ? t("quiz.tap") : null;
  const said = a.given[0]?.said?.[0] ?? a.onWay[0]?.[0];
  return <>
    <QuizTimer left={seconds} total={Math.round(total / 1000)} label={(n) => `${n} ${tn("quiz.left", n)}`} unit={tn("quiz.left", seconds)} aside={!locked && !pending && !over && !a.closed ? t("quiz.worth", { n: worth }) : undefined} />
    <Question text={slide.config.question} />
    {slide.type === "quiz_choice" ? (() => {
      const items = named(slide.config.options), id = locked || pending ? choice ?? items.find((i, k) => said === `${"ABCDEFGHIJ"[k]} ${i.label}`)?.id ?? null : null, at = items.findIndex((i) => i.id === id);
      return <AnswerOptions mode="single" labels={items.map((i) => i.label)} value={at < 0 ? [] : [at]} label={slide.config.question} disabled={locked || pending || over || a.closed || a.held} lockedLabel={t(locked ? "quiz.locked" : "send.sending")} tapOnly
        onChange={([i]) => { if (a.send({ choice: items[i].id }, [`${"ABCDEFGHIJ"[i]} ${items[i].label}`])) setChoice(items[i].id); }} />;
    })() : (
      <form className="bb-phone-body" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !locked && !pending && !over && !a.held) a.send({ text: text.trim() }, [text.trim()]); }}>
        <TextField label={t("text.label")} hideLabel placeholder={t("quiz.ph")} value={locked || pending ? said ?? text : text} maxLength={100} autoComplete="off" enterKeyHint="send" readOnly={locked || pending || over} onChange={(e) => setText(e.target.value)} />
        {!locked && !over && !a.closed && <Button type="submit" variant="primary" size="touch" full loading={pending} disabled={!pending && (!text.trim() || a.held)}>{t(pending ? "send.sending" : "quiz.lock")}</Button>}
      </form>
    )}
    {a.closed && !locked ? <Closed /> : <p className="bb-phone-says" style={{ padding: "16px 20px" }} role="status">{locked && <Icon name="lock" />}<span>{status}</span></p>}
  </>;
}

/** After the reveal and on the leaderboard: this person's result, points and place. Nobody else's. */
export function Standing({ r, question }: { r: AudienceState["standing"]; question: string }) {
  if (!r) return <div className="bb-phone-wait"><h1 tabIndex={-1}>{question}</h1><p>{t("main.look")}</p></div>;
  const a = r.answer;
  return (
    <div className="bb-phone-wait" style={{ gap: 16 }}>
      <h1 tabIndex={-1} className={a || question.length > 70 ? "is-long" : undefined}>{question}</h1>
      {a && <p className={`bb-phone-verdict${a.given && a.correct ? " is-right" : ""}`} role="status"><Icon name={a.given && a.correct ? "check" : a.given ? "x" : "timer"} />{a.given ? (a.correct ? t("quiz.right", { n: a.points }) : t("quiz.wrong")) : t("quiz.missed")}</p>}
      {r.rank > 0 ? <div className="bb-phone-total">{formatNumber(r.total)} <small>{tn("quiz.points", r.total)}. {t("quiz.rank", { rank: r.rank, players: r.players })}</small></div> : <p>{t("quiz.zero")}</p>}
      <p>{t("main.look")}</p>
    </div>
  );
}
