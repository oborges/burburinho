// Audience phone. Concept A's editorial identity with Concept C's confidence and thumb-sized targets.
// Answers are full-width rows you drop your dot into, not radio buttons and not four game tiles.
// Confirmation shows the crowd you joined, never the split of answers and never who chose what.
import { useEffect, useMemo, useState } from "react";
import { T, L, LETTERS, JOIN_CODE, QUESTION, LABELS } from "./content.ts";
import { sunflower, sunflowerDot } from "./dots.ts";
import { Mark, Lockup } from "./brand.tsx";
import { STILL, reducedMotion } from "./store.ts";
import type { DeckSettings } from "./deck.ts";

export type PState = "join" | "waiting" | "single" | "multi" | "sent" | "cloud" | "cloudsent" | "quiz" | "quizlocked" | "reconnect";
export const P_STATES: [PState, string][] = [
  ["join", L("Join", "Entrar")], ["waiting", L("Waiting", "Aguardando")], ["single", L("Single choice", "Escolha única")],
  ["multi", L("Multiple choice", "Múltipla escolha")], ["sent", L("Answer sent", "Resposta enviada")], ["cloud", L("Word cloud", "Nuvem de palavras")],
  ["quiz", L("Quiz", "Quiz")], ["reconnect", L("Reconnecting", "Reconectando")],
];

const ANSWERED_START = 96;

export function PhoneScreen({ initial = "single", deck, embedded }: { initial?: PState; deck?: DeckSettings; embedded?: boolean }) {
  const [st, setSt] = useState<PState>(initial);
  const [pick, setPick] = useState<number[]>(initial === "sent" || initial === "reconnect" ? [0] : initial === "quizlocked" ? [2] : []);
  const [words, setWords] = useState<string[]>(initial === "cloudsent" ? [L("data quality", "qualidade dos dados")] : []);
  useEffect(() => setSt(initial), [initial]);
  const question = deck?.choice.question ?? QUESTION;
  const labels = deck?.choice.labels ?? LABELS;

  return (
    <div className={`phone${embedded ? " embedded" : ""}`} lang={L("en", "pt-BR")}>
      {st !== "join" && <PhoneTop q={st === "waiting" ? null : st === "cloud" || st === "cloudsent" ? 3 : st === "quiz" || st === "quizlocked" ? 7 : 2} />}
      {st === "join" && <Join onJoin={() => setSt("waiting")} />}
      {st === "waiting" && <Waiting />}
      {(st === "single" || st === "multi" || st === "reconnect") && (
        <Choose multi={st === "multi" || !!deck?.multiple} question={st === "multi" ? T.multiQuestion : question} labels={st === "multi" ? T.multiOptions : labels}
          pick={pick} setPick={setPick} onSend={() => setSt("sent")} reconnect={st === "reconnect"} onRetry={() => setSt("sent")} />
      )}
      {st === "sent" && <Sent choice={pick.map((i) => `${LETTERS[i]} ${labels[i]}`).join(", ")} onChange={() => setSt("single")} />}
      {(st === "cloud" || st === "cloudsent") && <Words words={words} setWords={setWords} sent={st === "cloudsent"} onSend={() => setSt("cloudsent")} />}
      {(st === "quiz" || st === "quizlocked") && <Quiz pick={pick} setPick={(p) => { setPick(p); setSt("quizlocked"); }} locked={st === "quizlocked"} />}
    </div>
  );
}

function PhoneTop({ q }: { q: number | null }) {
  return (
    <header className="ph-top">
      <Mark size={20} />
      <span className="ph-deck">{T.deck}</span>
      {q && <span className="ph-q">{q} / 9</span>}
    </header>
  );
}

function Join({ onJoin }: { onJoin: () => void }) {
  const [code, setCode] = useState(STILL ? "" : "");
  const digits = code.replace(/\D/g, "").slice(0, 8);
  const ok = digits.length === 8;
  return (
    <form className="ph-join" onSubmit={(e) => { e.preventDefault(); if (ok) onJoin(); }}>
      <Lockup size={24} />
      <h1>{T.ui.joinTitle}</h1>
      <label className="codefield">
        <span>{T.ui.enterCode}</span>
        <input inputMode="numeric" autoComplete="one-time-code" value={digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits}
          onChange={(e) => setCode(e.target.value)} placeholder="0000 0000" aria-describedby="code-hint" />
      </label>
      <p id="code-hint" className="hint">{L(`For this session: ${JOIN_CODE}`, `Nesta sessão: ${JOIN_CODE}`)}</p>
      <label className="namefield"><span>{T.ui.nameLabel}</span><input placeholder={T.ui.namePh} autoComplete="nickname" /></label>
      <button className="ph-btn" disabled={!ok}>{T.ui.join}</button>
      {!ok && <button type="button" className="ph-link" onClick={() => setCode(JOIN_CODE)}>{L("Use the code on screen", "Usar o código da tela")}</button>}
    </form>
  );
}

/** The crowd: sunflower of people, yours in cobalt. Used while waiting and after answering. */
function Crowd({ n, you = true, grow }: { n: number; you?: boolean; grow?: boolean }) {
  const R = 46;
  const shown = Math.min(n, 220);
  const pos = useMemo(() => sunflower(220, 50, 50, R, R), []);
  const d = sunflowerDot(220, R, R) * 1.05;
  return (
    <div className="crowd" aria-hidden="true">
      {pos.slice(0, shown).map(([x, y], i) => (
        <i key={i} className={`${you && i === shown - 1 ? "you" : ""}${grow && i > shown - 5 ? " fresh" : ""}`} style={{ left: `${x - d / 2}%`, top: `${y - d / 2}%`, width: `${d}%`, height: `${d}%` }} />
      ))}
    </div>
  );
}

function useCountUp(from: number, to: number, ms = 6000) {
  const [n, setN] = useState(reducedMotion() ? to : from);
  useEffect(() => {
    if (reducedMotion()) return;
    const t0 = Date.now(); const id = setInterval(() => { const t = Math.min(1, (Date.now() - t0) / ms); setN(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 2)))); if (t >= 1) clearInterval(id); }, 120);
    return () => clearInterval(id);
  }, [from, to, ms]);
  return n;
}

function Waiting() {
  const n = useCountUp(61, 148);
  return (
    <section className="ph-wait">
      <h1>{T.ui.youreIn}</h1>
      <p>{T.ui.waitFor}</p>
      <Crowd n={n} grow />
      <p className="ph-count"><b>{n - 1}</b> {T.ui.othersHere(n - 1).replace(/^\d+\s/, "")}</p>
      <p className="hint">{L("Your name is optional. Results on the main screen show totals, not names.", "Seu nome é opcional. O telão mostra totais, não nomes.")}</p>
    </section>
  );
}

function Choose({ multi, question, labels, pick, setPick, onSend, reconnect, onRetry }:
  { multi: boolean; question: string; labels: string[]; pick: number[]; setPick: (p: number[]) => void; onSend: () => void; reconnect?: boolean; onRetry: () => void }) {
  const max = multi ? 2 : 1;
  const answered = useCountUp(ANSWERED_START, 118, 9000);
  const [nudge, setNudge] = useState(0);
  const toggle = (i: number) => {
    if (reconnect) return;
    if (!multi) return setPick([i]);
    if (pick.includes(i)) return setPick(pick.filter((x) => x !== i));
    // At the limit a third tap changes nothing; the counter nudges so people see why.
    if (pick.length >= max) return setNudge((n) => n + 1);
    setPick([...pick, i]);
  };
  return (
    <section className={`ph-choose${reconnect ? " offline" : ""}`}>
      {reconnect && (
        <div className="reconnect" role="alert">
          <p className="rc-h"><span className="rc-dots" aria-hidden="true"><i /><i /><i /></span>{T.ui.reconnecting}</p>
          <p>{T.ui.lost} {T.ui.saved(LETTERS[pick[0] ?? 0])}</p>
          <button className="ph-btn s" onClick={onRetry}>{T.ui.retry}</button>
        </div>
      )}
      <h1 className={question.length > 90 ? "long" : ""}>{question}</h1>
      <p className="ph-hint">{multi ? <>{T.ui.chooseTwo}. <span key={`${pick.length}-${nudge}`} className={`count${nudge && pick.length >= max ? " nudge" : ""}`} aria-live="polite">{T.ui.chosen(pick.length, max)}</span></> : T.ui.chooseOne}</p>
      <div className={`opts${multi ? " multi" : ""}`} role={multi ? "group" : "radiogroup"} aria-label={question}>
        {labels.map((l, i) => {
          const on = pick.includes(i);
          return (
            <button key={i} role={multi ? "checkbox" : "radio"} aria-checked={on} className={on ? "on" : ""} onClick={() => toggle(i)} disabled={reconnect}>
              <span className="slot" aria-hidden="true">{multi ? <svg viewBox="0 0 16 16"><path d="M3.5 8.4l3 3 6-6.4" /></svg> : <i />}</span>
              <span className="o-letter" aria-hidden="true">{LETTERS[i]}</span>
              <span className="o-label">{l}</span>
            </button>
          );
        })}
      </div>
      <div className="ph-foot">
        <p className="ph-room"><span className="tiny-crowd" aria-hidden="true">{Array.from({ length: 12 }, (_, k) => <i key={k} className={k < Math.round((answered / 148) * 12) ? "a" : ""} />)}</span>{T.ui.answered(answered, 148)}</p>
        <button className="ph-btn" disabled={!pick.length || reconnect} onClick={onSend}>{pick.length ? T.ui.send : T.ui.choose}</button>
      </div>
    </section>
  );
}

function Sent({ choice, onChange }: { choice: string; onChange: () => void }) {
  const n = useCountUp(ANSWERED_START + 1, 126, 7000);
  const [react, setReact] = useState<string | null>(null);
  return (
    <section className="ph-sent">
      <div className="drop" aria-hidden="true"><i /></div>
      <h1>{T.ui.sent}</h1>
      <p className="ph-choice">{T.ui.youChose} <b>{choice}</b></p>
      <Crowd n={n} />
      <p className="ph-count" aria-live="polite">{T.ui.joined(n, 148)}</p>
      <div className="ph-actions">
        <button className="ph-btn ghost" onClick={onChange}>{T.ui.change}</button>
        <div className="reacts" role="group" aria-label={T.ui.react}>
          {["👏", "❤️", "😂", "🤔"].map((e) => <button key={e} aria-pressed={react === e} onClick={() => setReact(e)} aria-label={`${T.ui.react} ${e}`}>{e}</button>)}
        </div>
      </div>
    </section>
  );
}

function Words({ words, setWords, sent, onSend }: { words: string[]; setWords: (w: string[]) => void; sent: boolean; onSend: () => void }) {
  const [w, setW] = useState("");
  const add = () => { const t = w.trim(); if (t && words.length < 3 && !words.includes(t)) setWords([...words, t]); setW(""); };
  return (
    <section className="ph-words">
      <h1>{T.cloudQuestion}</h1>
      {!sent ? (
        <>
          <form className="word-in" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <label className="vh" htmlFor="word">{T.ui.addWord}</label>
            <input id="word" value={w} onChange={(e) => setW(e.target.value)} placeholder={T.ui.addWord} maxLength={25} disabled={words.length >= 3} autoComplete="off" />
            <button className="ph-btn s" disabled={!w.trim() || words.length >= 3}>{L("Add", "Adicionar")}</button>
          </form>
          <p className="ph-hint">{T.ui.wordsLeft(3 - words.length)}</p>
          <ul className="chips">{words.map((x) => <li key={x}>{x}<button onClick={() => setWords(words.filter((y) => y !== x))} aria-label={L(`Remove ${x}`, `Remover ${x}`)}>×</button></li>)}</ul>
          <div className="ph-foot"><button className="ph-btn" disabled={!words.length} onClick={onSend}>{T.ui.sendWords}</button></div>
        </>
      ) : (
        <>
          <ul className="chips sent">{words.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="ph-big">{T.ui.wordsSent}</p>
          <Crowd n={104} />
          <p className="ph-count">{T.ui.joined(104, 148)}</p>
        </>
      )}
    </section>
  );
}

function Quiz({ pick, setPick, locked }: { pick: number[]; setPick: (p: number[]) => void; locked: boolean }) {
  const [left, setLeft] = useState(STILL ? 14 : 20);
  useEffect(() => { if (STILL || reducedMotion()) return; const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(id); }, []);
  return (
    <section className="ph-quiz">
      <div className="q-timer" role="timer" aria-label={`${left} ${T.ui.quizTime}`}><i style={{ width: `${(left / 20) * 100}%` }} /></div>
      <p className="ph-hint"><b>{left}</b> {T.ui.quizTime}</p>
      <h1>{T.quizQuestion}</h1>
      <div className="opts" role="radiogroup" aria-label={T.quizQuestion}>
        {T.quizOptions.map((l, i) => (
          <button key={i} role="radio" aria-checked={pick.includes(i)} className={pick.includes(i) ? "on" : ""} disabled={locked && !pick.includes(i)} onClick={() => !locked && setPick([i])}>
            <span className="slot" aria-hidden="true"><i /></span><span className="o-letter" aria-hidden="true">{LETTERS[i]}</span><span className="o-label">{l}</span>
          </button>
        ))}
      </div>
      {locked && <p className="locked" role="status"><b>{T.ui.lockedIn}.</b> {T.ui.quizWait}</p>}
    </section>
  );
}

/** Board of every phone state, for review. */
export function Phones() {
  return (
    <div className="phones-board">
      <h1>{L("Audience phone, every state", "Celular do público, todos os estados")}</h1>
      <div className="pb-grid">
        {[...P_STATES, ["quizlocked", L("Quiz, locked in", "Quiz, resposta travada")] as [PState, string], ["cloudsent", L("Words sent", "Palavras enviadas")] as [PState, string]].map(([s, l]) => (
          <figure key={s}>
            <div className="pb-frame"><iframe title={l} src={`./?embed${STILL ? "&still" : ""}&m=${s}${location.search.includes("lang=pt") ? "&lang=pt" : ""}${location.search.includes("long") ? "&long" : ""}#mobile`} width={390} height={844} /></div>
            <figcaption>{l}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
