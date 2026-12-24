// One slide renderer for thumbnails, the editor canvas, the projector and the presenter console.
// Everything inside a slide is sized in cqw (1cqw = 1% of the slide width), so a slide is the same
// composition at 120px and at 1920px.
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { T, QUESTION, LABELS, LANG, JOIN_HOST, JOIN_CODE, JOIN_URL, LETTERS, distribution, percents } from "./content.ts";
import { unitFor, sunflower, sunflowerDot, dotPlan, voteOrder, countsAt, columnFit } from "./dots.ts";
import { Mark } from "./brand.tsx";
import { useQR } from "../shared/hooks.ts";

export type Kind = "welcome" | "choice" | "cloud" | "open" | "scales" | "ranking" | "quiz" | "board" | "qa";
export const KIND_LABEL: Record<Kind, string> = LANG === "pt"
  ? { welcome: "Boas-vindas", choice: "Múltipla escolha", cloud: "Nuvem de palavras", open: "Resposta aberta", scales: "Escalas", ranking: "Ranking", quiz: "Pergunta de quiz", board: "Placar", qa: "Perguntas e respostas" }
  : { welcome: "Welcome", choice: "Multiple choice", cloud: "Word cloud", open: "Open-ended", scales: "Scales", ranking: "Ranking", quiz: "Quiz question", board: "Leaderboard", qa: "Q&A" };
export const DECK: { kind: Kind; title: string }[] = [
  { kind: "welcome", title: T.deck },
  { kind: "choice", title: QUESTION },
  { kind: "cloud", title: T.cloudQuestion },
  { kind: "open", title: T.openQuestion },
  { kind: "scales", title: T.scalesQuestion },
  { kind: "ranking", title: T.rankingQuestion },
  { kind: "quiz", title: T.quizQuestion },
  { kind: "board", title: T.leaderboard },
  { kind: "qa", title: T.qaTitle },
];
export const WEIGHTS = [52, 34, 14, 26, 18, 9, 6, 4];
export const QUIZ_WEIGHTS = [14, 39, 61, 12];
export const QUIZ_CORRECT = 2;

export type Choice = { question: string; labels: string[]; numbers: "pct" | "count" };
export const DEFAULT_CHOICE: Choice = { question: QUESTION, labels: LABELS, numbers: "pct" };

/** Live state passed to a slide. Thumbnails get the final, visible result. */
export type View = {
  n: number;            // votes received so far
  joined: number;       // people in the room
  audience: number;     // room size used for the dot unit
  hidden: boolean;
  chart: "dots" | "bars";
  closed: boolean;
  joinBig: boolean;
  timeLeft?: number;
};
export const finalView = (audience: number): View => ({ n: Infinity, joined: audience, audience, hidden: false, chart: "dots", closed: true, joinBig: false });

const css = (o: Record<string, string | number>) => o as CSSProperties;
const fit = (s: string, base: number, long = 70, longer = 120) => (s.length > longer ? base * 0.74 : s.length > long ? base * 0.86 : base);
const fmt = (n: number) => n.toLocaleString(LANG === "pt" ? "pt-BR" : "en-US");

/** Direct canvas editing for the choice slide (editor only). */
export type Edit = {
  selected: number | null; select: (i: number | null) => void;
  setQuestion: (q: string) => void; setLabel: (i: number, l: string) => void;
  add: () => void; remove: (i: number) => void; move: (i: number, d: -1 | 1) => void;
  labels: { question: string; answer: (l: string) => string; add: string; remove: string; left: string; right: string };
};

export function Slide({ i, theme = "paper", view, preview, choice = DEFAULT_CHOICE, showJoin = true, edit }:
  { i: number; theme?: "paper" | "night"; view?: View; preview?: boolean; choice?: Choice; showJoin?: boolean; edit?: Edit }) {
  const v = view ?? finalView(148);
  const kind = DECK[i]?.kind ?? "choice";
  return (
    <div className={`sd ${theme}${preview ? " preview" : ""}`} lang={LANG === "pt" ? "pt-BR" : "en"}
      role={preview ? "img" : undefined} aria-label={preview ? `${KIND_LABEL[kind]}: ${kind === "choice" ? choice.question : DECK[i].title}` : undefined}>
      {kind === "welcome" && <Welcome v={v} preview={preview} />}
      {kind === "choice" && <ChoiceSlide c={choice} v={v} preview={preview} edit={edit} />}
      {kind === "quiz" && <QuizSlide v={v} preview={preview} />}
      {kind === "cloud" && <Cloud />}
      {kind === "open" && <Open />}
      {kind === "scales" && <Scales />}
      {kind === "ranking" && <Ranking />}
      {kind === "board" && <Board />}
      {kind === "qa" && <QA />}
      {kind !== "welcome" && <Foot v={v} kind={kind} />}
      {kind !== "welcome" && showJoin && !preview && !edit && <JoinTab big={v.joinBig} theme={theme} />}
    </div>
  );
}

function Foot({ v, kind }: { v: View; kind: Kind }) {
  const votes = kind === "choice" || kind === "quiz";
  const total = Math.round(v.audience * 126 / 148);
  const n = Math.min(v.n, kind === "quiz" ? Math.round(v.audience * 126 / 148) : total);
  return (
    <div className="s-foot">
      <span className="s-join"><Mark tone="mono" /> {JOIN_HOST} <span className="s-code">{T.ui.code.toLowerCase()} <b>{JOIN_CODE}</b></span></span>
      {votes && <span className="s-count"><b>{fmt(n)}</b> {T.ui.of} {fmt(v.joined)} <span className="s-meter"><i style={{ width: `${(n / Math.max(1, v.joined)) * 100}%` }} /></span></span>}
    </div>
  );
}

function QR({ size, theme }: { size: string; theme: "paper" | "night" }) {
  const svg = useQR(JOIN_URL, theme === "night" ? "#F2F0EA" : "#14161F", "#00000000");
  return <span className="qr" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} aria-hidden="true" />;
}

/** The join tab sits in the top-right corner while voting; J opens it as a large panel. */
function JoinTab({ big, theme }: { big: boolean; theme: "paper" | "night" }) {
  return (
    <div className={`jointab${big ? " big" : ""}`} aria-label={`${T.ui.joinAt} ${JOIN_HOST}, ${T.ui.code} ${JOIN_CODE}`}>
      <QR size={big ? "17cqw" : "5.4cqw"} theme={theme} />
      <span><small>{T.ui.joinAt} <b>{JOIN_HOST}</b></small><strong>{JOIN_CODE}</strong></span>
    </div>
  );
}

/* ---------------- welcome and waiting room ---------------- */

function Welcome({ v, preview }: { v: View; preview?: boolean }) {
  const unit = unitFor(v.audience);
  const slots = Math.ceil(v.audience / unit);
  const here = Math.ceil(v.joined / unit);
  const R = 17.5;
  const pos = useMemo(() => sunflower(slots, R, R, R, R), [slots]);
  const d = sunflowerDot(slots, R, R) * 1.05;
  return (
    <>
      <div className="w-left">
        <p className="w-by">Marina Duarte</p>
        <h1 style={{ fontSize: `${fit(T.deck, 5.6, 26, 40)}cqw` }}>{T.deck}</h1>
        <p className="w-sub">{T.deckSub}</p>
        <div className="w-join">
          {!preview && <QR size="10.5cqw" theme="paper" />}
          {preview && <span className="qr ph" style={{ width: "10.5cqw", height: "10.5cqw" }} />}
          <div>
            <p>{T.ui.joinAt} <b>{JOIN_HOST}</b></p>
            <p className="w-code">{JOIN_CODE}</p>
          </div>
        </div>
      </div>
      <div className="w-room" aria-hidden="true">
        {pos.slice(0, here).map(([x, y], k) => (
          <i key={k} className={`rd${k >= here - 2 && !preview && here < slots ? " fresh" : ""}${k === 0 ? " first" : ""}`}
            style={css({ "--x": `${x - d / 2}cqw`, "--y": `${y - d / 2}cqw`, "--d": `${d}cqw` })} />
        ))}
      </div>
      <p className="w-count"><b>{fmt(Math.min(v.joined, v.audience))}</b> {T.ui.here}{unit > 1 && <small>{T.ui.eachDot(unit).split(".")[0]}.</small>}</p>
    </>
  );
}

/* ---------------- choice and quiz: the collective dot chart ---------------- */

function ChoiceSlide({ c, v, preview, edit }: { c: Choice; v: View; preview?: boolean; edit?: Edit }) {
  return (
    <>
      {edit
        ? <AutoText className="s-q edit" value={c.question} style={{ fontSize: `${fit(c.question, 3.5)}cqw` }} label={edit.labels.question} onChange={edit.setQuestion} onFocus={() => edit.select(null)} />
        : <h2 className="s-q" style={{ fontSize: `${fit(c.question, 3.5)}cqw` }}>{c.question}</h2>}
      <ResultChart labels={c.labels} weights={WEIGHTS.slice(0, c.labels.length)} v={v} numbers={c.numbers} preview={preview} edit={edit} />
    </>
  );
}

function QuizSlide({ v, preview }: { v: View; preview?: boolean }) {
  const secs = v.timeLeft ?? 0;
  return (
    <>
      <h2 className="s-q" style={{ fontSize: `${fit(T.quizQuestion, 3.5)}cqw` }}>{T.quizQuestion}</h2>
      {!v.closed && !preview && (
        <div className="quiz-timer" aria-label={`${secs} ${T.ui.quizTime}`}>
          <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" className="run" style={{ strokeDashoffset: `${107 * (1 - secs / 20)}` }} /></svg>
          <b>{secs}</b>
        </div>
      )}
      <ResultChart labels={T.quizOptions} weights={QUIZ_WEIGHTS} v={{ ...v, hidden: v.hidden || !v.closed }} numbers="pct" preview={preview} correct={v.closed ? QUIZ_CORRECT : undefined} />
    </>
  );
}

/**
 * The signature chart. One set of dots that moves between the hidden pool and the answer columns.
 * Field box (cqw): x 5..95, y 15..36.6; labels below to 51.
 */
function ResultChart({ labels, weights, v, numbers, preview, correct, edit }:
  { labels: string[]; weights: number[]; v: View; numbers: "pct" | "count"; preview?: boolean; correct?: number; edit?: Edit }) {
  const k = labels.length;
  const unit = unitFor(v.audience);
  const finalCounts = useMemo(() => distribution(v.audience, weights), [v.audience, weights.join()]);
  const order = useMemo(() => voteOrder(finalCounts), [finalCounts.join()]);
  const plan = useMemo(() => dotPlan(order, k, unit), [order, k, unit]);
  const n = Math.min(v.n, order.length);
  const counts = countsAt(order, k, n);
  const pcts = percents(counts);
  const exist = plan.findIndex((d) => d.start >= n); const live = exist === -1 ? plan.length : exist;
  const slots = Math.max(Math.ceil(v.joined / unit), live);

  const FW = 90, FH = 21.6;
  const colW = FW / k;
  const maxNow = Math.max(0, ...counts.map((c) => Math.ceil(c / unit)));
  const { per, pitch } = columnFit(Math.max(maxNow, Math.ceil((slots * 1.4) / k)), colW, FH);
  const d = Math.min(pitch * 0.8, 2.6);
  const rx = Math.min(FW * 0.36, FH * 1.9), ry = FH * 0.48;
  const poolPos = useMemo(() => sunflower(slots, FW / 2, FH / 2, rx, ry), [slots, rx, ry]);
  const poolD = Math.min(sunflowerDot(slots, rx, ry), 2.6);
  const pool = v.hidden;
  const lastCol = n > 0 ? order[n - 1] : -1;
  const lastJ = lastCol >= 0 ? Math.floor((counts[lastCol] - 1) / unit) : -1;
  const bars = v.chart === "bars" && !pool;

  return (
    <div className={`chart${pool ? " is-pool" : ""}${bars ? " is-bars" : ""}${correct !== undefined ? " is-quiz" : ""}`}>
      <div className="field" aria-hidden="true">
        {poolPos.slice(live).map(([x, y], idx) => (
          <i key={`r${live + idx}`} className="ring" style={css({ "--x": `${x - poolD / 2}cqw`, "--y": `${y - poolD / 2}cqw`, "--d": `${poolD}cqw` })} />
        ))}
        {plan.slice(0, live).map((dot, idx) => {
          const fill = Math.max(0, Math.min(1, (counts[dot.col] - dot.j * unit) / unit));
          let x: number, y: number, s = 1;
          if (pool) { [x, y] = poolPos[idx] ?? [FW / 2, FH / 2]; s = poolD / d; }
          else { x = dot.col * colW + (dot.j % per) * pitch + pitch / 2; y = FH - Math.floor(dot.j / per) * pitch - pitch / 2; }
          const delay = pool || preview ? 0 : dot.col * 0.1 + Math.min(dot.j * 0.012, 0.7);
          return (
            <i key={dot.key}
              className={`dot${!pool && fill < 1 ? " part" : ""}${!pool && dot.col === lastCol && dot.j === lastJ && !preview && n < order.length ? " newest" : ""}${correct !== undefined && dot.col !== correct ? " dim" : ""}`}
              style={css({ "--x": `${x - d / 2}cqw`, "--y": `${y - d / 2}cqw`, "--d": `${d}cqw`, "--s": s, "--c": pool ? "var(--s-ink)" : `var(--o${dot.col + 1})`, "--f": `${Math.round(fill * 100)}%`, "--delay": `${delay}s` })} />
          );
        })}
      </div>

      {pool ? (
        <div className="pool-cap" aria-live="polite">
          <p><b>{fmt(n)}</b> {T.ui.answered(n, v.joined).replace(/^\S+\s/, "").replace(String(v.joined), fmt(v.joined))}</p>
          <p className="pool-note">{T.ui.hidden}</p>
        </div>
      ) : (
        <>
          <ol className={`cols${labels.some((l) => l.length > 30 * 4 / k) ? " dense" : ""}`} style={css({ "--k": k })} aria-label={T.ui.respondents(n)}>
            {labels.map((l, c) => (
              <li key={c} className={`${correct === c ? "ok" : correct !== undefined ? "no" : ""}${edit?.selected === c ? " sel" : ""}`}>
                {edit?.selected === c && (
                  <span className="ctx" role="toolbar" aria-label={edit.labels.answer(LETTERS[c])}>
                    <button onClick={() => edit.move(c, -1)} disabled={c === 0} aria-label={edit.labels.left}>‹</button>
                    <button onClick={() => edit.move(c, 1)} disabled={c === labels.length - 1} aria-label={edit.labels.right}>›</button>
                    <button onClick={() => edit.remove(c)} disabled={labels.length <= 2} aria-label={edit.labels.remove}>×</button>
                  </span>
                )}
                <span className="c-num">{numbers === "pct" ? <>{pcts[c]}<small>%</small></> : fmt(counts[c])}</span>
                <span className="c-lab"><i className="chip" style={css({ "--c": `var(--o${c + 1})` })}>{LETTERS[c]}</i>
                  {edit ? <AutoText className="lab-edit" value={l} label={edit.labels.answer(LETTERS[c])} onChange={(t) => edit.setLabel(c, t)} onFocus={() => edit.select(c)} /> : <span>{l}</span>}</span>
                <span className="c-sub">{numbers === "pct" ? `${fmt(counts[c])} ${T.ui.votes}` : `${pcts[c]}%`}{correct === c && " ✓"}</span>
              </li>
            ))}
          </ol>
          <div className="bars" aria-hidden={!bars}>
            {labels.map((l, c) => (
              <div key={c} className={`bar${correct === c ? " ok" : ""}`}>
                <span className="b-lab"><i className="chip" style={css({ "--c": `var(--o${c + 1})` })}>{LETTERS[c]}</i>{l}</span>
                <span className="b-track"><i style={css({ width: `${(counts[c] / Math.max(1, n)) * 100}%`, "--c": `var(--o${c + 1})` })} /></span>
                <span className="b-num"><b>{pcts[c]}%</b> {fmt(counts[c])}</span>
              </div>
            ))}
          </div>
          {unit > 1 && !bars && <p className="unit-note">{T.ui.eachDot(unit)}</p>}
          {edit && labels.length < 6 && <button className="add-ans" onClick={edit.add}>+ {edit.labels.add}</button>}
        </>
      )}
    </div>
  );
}

/* ---------------- other interaction types ---------------- */

function Cloud() {
  const words = [...T.words].sort((a, b) => b[1] - a[1]);
  const max = words[0][1];
  const arranged: [string, number, number][] = [];
  words.forEach(([w, c], r) => { if (r % 2) arranged.push([w, c, r]); else arranged.unshift([w, c, r]); });
  const total = words.reduce((a, [, c]) => a + c, 0);
  return (
    <>
      <h2 className="s-q">{T.cloudQuestion}</h2>
      <div className="cloud">
        {arranged.map(([w, c, r]) => (
          <span key={w} className={`wd r${Math.min(r, 3)}`} style={{ fontSize: `${1.5 + 4.6 * Math.sqrt(c / max)}cqw` }}>{w}<sup>{c}</sup></span>
        ))}
      </div>
      <p className="s-meta">{T.ui.respondents(total)}</p>
    </>
  );
}

function Open() {
  return (
    <>
      <h2 className="s-q">{T.openQuestion}</h2>
      <div className="wall">
        {T.open.map(([t, a], k) => (
          <figure key={k} className={k === 0 ? "pin" : ""}>
            <blockquote>{t}</blockquote>
            <figcaption><Dots n={Math.round(a / 5)} /> {a} {LANG === "pt" ? "concordam" : "agree"}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}

function Dots({ n }: { n: number }) {
  return <span className="mini" aria-hidden="true">{Array.from({ length: n }, (_, k) => <i key={k} />)}</span>;
}

function Scales() {
  const max = Math.max(...T.scales.flatMap(([, c]) => c));
  const unit = max > 24 ? 2 : 1;
  return (
    <>
      <h2 className="s-q">{T.scalesQuestion}</h2>
      <div className="scales">
        {T.scales.map(([label, c]) => {
          const n = c.reduce((a, b) => a + b, 0);
          const avg = c.reduce((a, b, k) => a + b * (k + 1), 0) / n;
          return (
            <div key={label} className="sc-row">
              <p className="sc-lab">{label}<span>{T.ui.avg} <b>{avg.toFixed(1).replace(".", LANG === "pt" ? "," : ".")}</b></span></p>
              <div className="sc-axis">
                {c.map((cnt, k) => (
                  <div key={k} className="sc-pt">
                    <span className="sc-stack">{Array.from({ length: Math.ceil(cnt / unit) }, (_, j) => <i key={j} className={j === Math.ceil(cnt / unit) - 1 && cnt % unit ? "part" : ""} />)}</span>
                    <small>{cnt}</small>
                  </div>
                ))}
                <span className="sc-avg" style={{ left: `${((avg - 1) / 4) * 80 + 10}%` }} />
              </div>
            </div>
          );
        })}
        <p className="sc-ends"><span>1 {T.scaleMin}</span><span>5 {T.scaleMax}</span></p>
      </div>
      {unit > 1 && <p className="s-meta">{T.ui.eachDot(unit)}</p>}
    </>
  );
}

function Ranking() {
  return (
    <>
      <h2 className="s-q">{T.rankingQuestion}</h2>
      <ol className="rank">
        {T.ranking.map(([label, avg, firsts], k) => (
          <li key={label}>
            <span className="rk-n">{k + 1}</span>
            <span className="rk-lab">{label}<small>{firsts} {T.ui.firsts}</small></span>
            <span className="rk-track" aria-label={`${T.ui.avg} ${avg}`}>
              {[1, 2, 3, 4, 5].map((p) => <i key={p} className="tick" style={{ left: `${(p - 1) * 25}%` }}>{p}</i>)}
              <b className="rk-dot" style={{ left: `${((avg - 1) / 4) * 100}%` }} />
            </span>
            <span className="rk-avg">{avg.toFixed(1).replace(".", LANG === "pt" ? "," : ".")}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Board() {
  const top = T.leaders.slice(0, 3), rest = T.leaders.slice(3);
  const move = (m: number) => (m > 0 ? <span className="up">↑ {m}</span> : m < 0 ? <span className="down">↓ {-m}</span> : <span className="same">=</span>);
  return (
    <>
      <h2 className="s-q">{T.leaderboard}</h2>
      <ol className="podium">
        {top.map(([name, pts, m], k) => (
          <li key={name}><span className="pd-n">{k + 1}</span><span className="pd-name">{name}</span><span className="pd-pts">{fmt(pts)} <small>{T.ui.pts}</small></span>{move(m)}</li>
        ))}
      </ol>
      <ol className="rest" start={4}>
        {rest.map(([name, pts, m], k) => (
          <li key={name}><span>{k + 4}</span><span>{name}</span><span>{fmt(pts)}</span>{move(m)}</li>
        ))}
      </ol>
    </>
  );
}

function QA() {
  const [feat, ...queue] = T.qa;
  return (
    <>
      <h2 className="s-q small">{T.qaTitle}</h2>
      <div className="qa">
        <figure className="qa-feat">
          <blockquote style={{ fontSize: `${fit(feat[0], 3.4, 60, 90)}cqw` }}>{feat[0]}</blockquote>
          <figcaption><Dots n={Math.round(feat[1] / 4)} /> {feat[1]} {T.ui.likes}</figcaption>
        </figure>
        <ol className="qa-queue">
          {queue.map(([q, likes, done]) => (
            <li key={q} className={done ? "done" : ""}><b>{likes}</b><span>{q}{done && <small>{T.ui.answeredQ}</small>}</span></li>
          ))}
        </ol>
      </div>
    </>
  );
}

/** A textarea that grows with its content, so the canvas text wraps exactly like the projected slide. */
function AutoText({ value, onChange, className, style, label, onFocus }: { value: string; onChange: (v: string) => void; className: string; style?: CSSProperties; label: string; onFocus?: () => void }) {
  return (
    <span className={`autotext ${className}`} style={style} data-v={value + " "}>
      <textarea value={value} rows={1} aria-label={label} onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))} onFocus={onFocus} spellCheck />
    </span>
  );
}

export function Frame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`frame ${className}`}>{children}</div>;
}
