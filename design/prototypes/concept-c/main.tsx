// Concept C: Bold Collective.
// Idea: every answer owns a shape and a colour, everywhere: circle, square, triangle, half-disc.
// Results are those shapes growing by area, set like a poster on a black stage. Archivo from 62 to 125 width.
import { StrictMode, useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { DECKS, MAIN_SLIDES, PARTICIPANTS, JOIN_HOST, JOIN_CODE, JOIN_URL, SLIDE_KIND_LABEL, type SlideData, type Option } from "../shared/data.ts";
import { useScreen, useVoteStream, useQR, pct, useDeckState, type Screen } from "../shared/hooks.ts";
import { ProtoNav } from "../shared/ProtoNav.tsx";

const cssv = (o: Record<string, string>) => o as CSSProperties;
type ShapeKind = "circle" | "square" | "triangle" | "half";
const SHAPES: ShapeKind[] = ["circle", "square", "triangle", "half"];
const COLORS = ["var(--sun)", "var(--pink)", "var(--blue)", "var(--mint)", "var(--sun)", "var(--pink)"];
// multiply a side length so every shape has the same area as a square of that side
const AREA_FIX: Record<ShapeKind, number> = { square: 1, circle: 1.128, triangle: 1.414, half: 1.596 };

function Shape({ kind, color, letter, className }: { kind: ShapeKind; color: string; letter?: string; className?: string }) {
  const half = kind === "half";
  return (
    <svg className={`shape ${kind}${className ? " " + className : ""}`} viewBox={half ? "0 0 100 50" : "0 0 100 100"} aria-hidden="true" style={{ color }}>
      {kind === "circle" && <circle cx="50" cy="50" r="50" fill="currentColor" />}
      {kind === "square" && <rect width="100" height="100" fill="currentColor" />}
      {kind === "triangle" && <polygon points="50,0 100,100 0,100" fill="currentColor" />}
      {half && <path d="M0 50 A50 50 0 0 1 100 50 Z" fill="currentColor" />}
      {letter && <text x="50" y={kind === "triangle" ? 80 : half ? 42 : 50} textAnchor="middle" dominantBaseline={half || kind === "triangle" ? "auto" : "central"}>{letter}</text>}
    </svg>
  );
}
function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="mark">
      <circle cx="10" cy="10" r="9" fill="var(--sun)" />
      <rect x="21" y="2" width="17" height="17" fill="var(--pink)" />
      <polygon points="10,21 19,38 1,38" fill="var(--blue)" />
      <path d="M21 38 A9 9 0 0 1 39 38 Z" fill="var(--mint)" />
    </svg>
  );
}

/* ---------------- slide renderer: black poster stage ---------------- */

type Look = { chart: "shapes" | "bars"; numbers: "pct" | "count"; hidden: boolean };
const LOOK: Look = { chart: "shapes", numbers: "pct", hidden: false };
type Live = { counts: Record<string, number>; total: number; lastId: string | null };

function Slide({ s, live, preview, look = LOOK, children }: { s: SlideData; live?: Live; preview?: boolean; look?: Look; children?: React.ReactNode }) {
  return (
    <div className={`sc${preview ? " is-preview" : ""}`} role={preview ? "img" : undefined} aria-label={preview ? `${SLIDE_KIND_LABEL[s.kind]}: ${"question" in s ? s.question : s.title}` : undefined}>
      {children ?? (
        <>
          {s.kind === "title" && <TitleS s={s} />}
          {s.kind === "choice" && <ChoiceS question={s.question} options={s.options} live={live} look={look} />}
          {s.kind === "quiz" && <QuizS s={s} />}
          {s.kind === "cloud" && <CloudS s={s} />}
          {s.kind === "scales" && <ScalesS s={s} />}
          {s.kind === "qa" && <QAS s={s} />}
        </>
      )}
    </div>
  );
}

function ChoiceS({ question, options, live, look, edit }: { question: string; options: Option[]; live?: Live; look: Look; edit?: { q: React.ReactNode; label: (o: Option, i: number) => React.ReactNode } }) {
  const counts = live?.counts ?? Object.fromEntries(options.map((o) => [o.id, o.votes]));
  const total = live?.total ?? options.reduce((a, o) => a + o.votes, 0);
  const max = Math.max(52, ...options.map((o) => counts[o.id] ?? 0));
  const val = (n: number) => (look.numbers === "pct" ? <>{pct(n, total)}<small>%</small></> : <>{n}</>);
  return (
    <div className="sc-choice">
      <div className="sc-head">
        {edit ? edit.q : <h2 className="sc-q">{question}</h2>}
        <p className="sc-count"><b>{total}</b> voices<br />of {PARTICIPANTS} in the room</p>
      </div>
      {look.hidden ? <div className="sc-hidden"><Mark size={0} />Results stay hidden until you reveal them</div>
        : look.chart === "shapes" ? (
          <div className="skyline">
            {options.map((o, i) => {
              const n = counts[o.id] ?? 0;
              const k = SHAPES[i % 4];
              const side = 16.5 * Math.sqrt(n / max) * AREA_FIX[k];
              return (
                <div key={o.id} className={`sky${live?.lastId === o.id ? " bump" : ""}`} style={cssv({ "--side": `${Math.max(side, 1.2)}cqw`, "--c": COLORS[i] })}>
                  <div className="val">{val(n)}</div>
                  <div className="holder" key={live?.lastId === o.id ? n : undefined}><Shape kind={k} color={COLORS[i]} letter={o.letter} /></div>
                  <div className="lab">{edit ? edit.label(o, i) : o.label}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <ol className="sc-bars">
            {options.map((o, i) => {
              const n = counts[o.id] ?? 0;
              return (
                <li key={o.id} style={cssv({ "--w": `${(n / max) * 100}%`, "--c": COLORS[i] })}>
                  <span className="glyph"><Shape kind={SHAPES[i % 4]} color={COLORS[i]} /></span>
                  <span className="bar"><span>{edit ? edit.label(o, i) : o.label}</span></span>
                  <span className="val">{val(n)}</span>
                </li>
              );
            })}
          </ol>
        )}
    </div>
  );
}
function TitleS({ s }: { s: Extract<SlideData, { kind: "title" }> }) {
  return (
    <div className="sc-title">
      <h2>{s.title}</h2><p>{s.subtitle}</p>
      <div className="deco" aria-hidden="true"><Shape kind="circle" color="var(--sun)" /><Shape kind="square" color="var(--pink)" /><Shape kind="triangle" color="var(--blue)" /><Shape kind="half" color="var(--mint)" /></div>
    </div>
  );
}
function QuizS({ s }: { s: Extract<SlideData, { kind: "quiz" }> }) {
  const total = s.options.reduce((a, o) => a + o.votes, 0);
  return (
    <div className="sc-quiz">
      <h2 className="sc-q">{s.question}</h2>
      <ol>{s.options.map((o, i) => <li key={o.id} className={o.id === s.correct ? "ok" : undefined} style={cssv({ "--c": COLORS[i] })}><Shape kind={SHAPES[i]} color={COLORS[i]} /><span>{o.label}</span><b>{pct(o.votes, total)}%</b></li>)}</ol>
    </div>
  );
}
function CloudS({ s }: { s: Extract<SlideData, { kind: "cloud" }> }) {
  const max = s.words[0][1];
  return <div className="sc-cloud"><h2 className="sc-q">{s.question}</h2><p>{s.words.map(([w, n], i) => <span key={w} style={{ fontSize: `${1.6 + (n / max) * 6.4}cqw`, color: i < 4 ? COLORS[i] : "var(--paper)", fontVariationSettings: `"wdth" ${62 + (n / max) * 40}` }}>{w}</span>)}</p></div>;
}
function ScalesS({ s }: { s: Extract<SlideData, { kind: "scales" }> }) {
  return (
    <div className="sc-scales"><h2 className="sc-q">{s.question}</h2>
      <ul>{s.rows.map(([l, v], i) => <li key={l}><span>{l}</span><span className="tr"><i style={cssv({ "--x": `${((v - 1) / 4) * 100}%`, "--c": COLORS[i] })}><b>{v.toFixed(1)}</b></i></span></li>)}</ul>
    </div>
  );
}
function QAS({ s }: { s: Extract<SlideData, { kind: "qa" }> }) {
  return <div className="sc-qa"><h2 className="sc-q">{s.question}</h2><ol>{s.items.map(([q, n], i) => <li key={q}><b style={{ color: COLORS[i] }}>{n}</b><span>{q}</span></li>)}</ol></div>;
}

/* ---------------- workspace: a programme ---------------- */

function Workspace({ go }: { go: (s: Screen) => void }) {
  const [view, setView] = useState<"upcoming" | "past" | "drafts">("past");
  const lead = DECKS[0];
  const rest = DECKS.slice(1).filter((d) => (view === "drafts" ? d.status === "draft" : view === "past" ? d.status !== "draft" : false));
  return (
    <div className="ws">
      <header className="ws-top">
        <a className="brand" href="#workspace"><Mark />burburinho</a>
        <nav aria-label="Main"><a aria-current="page" href="#workspace">Stages</a><a href="#workspace">Templates</a><a href="#workspace">Results</a></nav>
        <button className="btn ink" onClick={() => go("editor")}>New presentation</button>
      </header>

      <section className="onstage" aria-labelledby="onstage-h">
        <div className="os-text">
          <p className="os-flag"><span className="dot" />On stage right now</p>
          <h1 id="onstage-h">Cloud &amp; AI Strategy 2027</h1>
          <div className="os-stats">
            <p><b>148</b>people in the room</p>
            <p><b>126</b>have answered slide 2</p>
          </div>
          <div className="os-acts">
            <button className="btn sun" onClick={() => go("live")}>Back to the stage</button>
            <button className="btn ghost" onClick={() => go("editor")}>Edit slides</button>
          </div>
        </div>
        <button className="os-slide" onClick={() => go("live")} aria-label="Open the live presentation"><Slide s={lead.cover} preview /></button>
      </section>

      <section className="programme" aria-labelledby="prog-h">
        <div className="pg-head">
          <h2 id="prog-h">Your presentations</h2>
          <div className="pill-tabs" role="tablist">
            {(["past", "drafts"] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>{v === "past" ? "Presented" : "Drafts"}</button>)}
          </div>
        </div>
        <ol className="pg-list">
          {rest.map((d, i) => (
            <li key={d.id}>
              <a href="#editor" className="pg-row" style={cssv({ "--c": COLORS[(i + 1) % 4] })}>
                <span className="pg-glyph"><Shape kind={SHAPES[(i + 1) % 4]} color={COLORS[(i + 1) % 4]} /></span>
                <span className="pg-date">{d.status === "draft" ? "Draft" : d.lastRun}</span>
                <span className="pg-title">{d.title}<small>{d.slides} slides, by {d.owner}</small></span>
                <span className="pg-people">{d.people ? <><b>{d.people}</b> people</> : <>Not presented yet</>}</span>
                <span className="pg-slide"><Slide s={d.cover} preview /></span>
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/* ---------------- editor: stage first ---------------- */

function useEdited() {
  const [st, set] = useDeckState("concept-c");
  const question = st.question || (MAIN_SLIDES[1] as Extract<SlideData, { kind: "choice" }>).question;
  const options: Option[] = st.options.map((o, i) => ({ ...o, votes: [52, 34, 14, 26, 9, 5][i] ?? 6 }));
  const slides = MAIN_SLIDES.map((s) => (s.id === "s2" ? ({ ...s, question, options } as SlideData) : s));
  return { st, set, question, options, slides };
}

function Editor({ go }: { go: (s: Screen) => void }) {
  const { st, set, question, options, slides } = useEdited();
  const [cur, setCur] = useState(1);
  const look: Look = { chart: st.chart === "bars" ? "bars" : "shapes", numbers: st.percentages ? "pct" : "count", hidden: st.chart === "hidden" };
  const qRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = qRef.current; if (t) { t.style.height = "0"; t.style.height = t.scrollHeight + "px"; } }, [question, cur, look.chart]);
  const letters = "ABCDEF";
  const add = () => st.options.length < 6 && set({ ...st, options: [...st.options, { id: `n${Date.now()}`, letter: letters[st.options.length], label: "" }] });
  const remove = (i: number) => st.options.length > 2 && set({ ...st, options: st.options.filter((_, k) => k !== i).map((o, k) => ({ ...o, letter: letters[k] })) });
  const s = slides[cur];
  return (
    <div className="ed">
      <header className="ed-top">
        <a className="brand sm" href="#workspace" aria-label="Back to presentations"><Mark size={24} /></a>
        <span className="ed-name">Cloud &amp; AI Strategy 2027</span>
        <span className="ed-saved">All changes saved</span>
        <span className="grow" />
        <button className="btn ghost" onClick={() => go("mobile")}>Try it on a phone</button>
        <button className="btn sun" onClick={() => go("live")}>Go on stage</button>
      </header>

      <div className="ed-main">
        <div className="ed-stage">
          {cur === 1 && s.kind === "choice" ? (
            <Slide s={s}>
              <ChoiceS question={question} options={options} look={look}
                edit={{
                  q: <textarea ref={qRef} className="sc-q" rows={1} value={question} onChange={(e) => set({ ...st, question: e.target.value })} aria-label="Question" />,
                  label: (o, i) => (
                    <span className="lab-edit">
                      <textarea rows={2} value={o.label} placeholder="Answer" onChange={(e) => set({ ...st, options: st.options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })} aria-label={`Answer ${o.letter}`} />
                      {options.length > 2 && <button onClick={() => remove(i)} aria-label={`Remove answer ${o.letter}`}>×</button>}
                    </span>
                  ),
                }} />
            </Slide>
          ) : <Slide s={s} />}
        </div>

        {cur === 1 && (
          <div className="controls" role="group" aria-label="Slide settings">
            <Chooser label="Each person picks" value={st.multiple ? "2" : "1"} onChange={(v) => set({ ...st, multiple: v === "2" })} items={[["1", "One answer"], ["2", "Up to two"]]} />
            <Chooser label="Results look like" value={look.hidden ? "hidden" : look.chart} onChange={(v) => set({ ...st, chart: v })} items={[["shapes", "Growing shapes"], ["bars", "Bars"], ["hidden", "Hidden till I reveal"]]} />
            <Chooser label="Numbers" value={st.percentages ? "pct" : "n"} onChange={(v) => set({ ...st, percentages: v === "pct" })} items={[["pct", "Percent"], ["n", "Votes"]]} />
            <button className="btn add-ans" onClick={add} disabled={st.options.length >= 6}>Add answer {letters[st.options.length] ?? ""}</button>
          </div>
        )}
      </div>

      <nav className="film" aria-label="Slides">
        <ol>
          {slides.map((x, i) => (
            <li key={x.id}>
              <button aria-current={i === cur} onClick={() => setCur(i)}>
                <Slide s={x} preview />
                <span className="f-cap"><b>{i + 1}</b>{SLIDE_KIND_LABEL[x.kind]}</span>
              </button>
            </li>
          ))}
          <li><button className="f-add">New slide</button></li>
        </ol>
      </nav>
    </div>
  );
}
function Chooser({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: [string, string][] }) {
  return (
    <fieldset className="chooser">
      <legend>{label}</legend>
      <div>{items.map(([v, t]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>)}</div>
    </fieldset>
  );
}

/* ---------------- live ---------------- */

function Live({ go }: { go: (s: Screen) => void }) {
  const v = useVoteStream();
  const { slides } = useEdited();
  const [cur, setCur] = useState(1);
  const [join, setJoin] = useState(false);
  const qr = useQR(JOIN_URL, "#000000", "#00000000");
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCur((c) => Math.min(slides.length - 1, c + 1));
      if (e.key === "ArrowLeft") setCur((c) => Math.max(0, c - 1));
      if (e.key === " ") { e.preventDefault(); if (v.total >= v.final) v.replay(); else v.toggle(); }
      if (e.key.toLowerCase() === "j") setJoin((j) => !j);
      if (e.key === "Escape") go("editor");
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  const s = slides[cur];
  return (
    <div className="lv">
      <div className="lv-wrap">
        <div className="stage">
          <Slide s={s} live={s.kind === "choice" ? v : undefined} />
          <aside className={`ticket${join ? " big" : ""}`} aria-label="How to join">
            <div className="qr" role="img" aria-label={`QR code for ${JOIN_URL}`} dangerouslySetInnerHTML={{ __html: qr }} />
            <p><span>Go to <b>{JOIN_HOST}</b></span><strong>{JOIN_CODE}</strong></p>
          </aside>
        </div>
      </div>
      <div className="lv-bar" role="toolbar" aria-label="Presenter controls">
        <button onClick={() => setCur((c) => Math.max(0, c - 1))} aria-label="Previous slide">←</button>
        <span>{cur + 1} of {slides.length}</span>
        <button onClick={() => setCur((c) => Math.min(slides.length - 1, c + 1))} aria-label="Next slide">→</button>
        <button className="wide" onClick={() => (v.total >= v.final ? v.replay() : v.toggle())}>{v.total >= v.final ? "Replay the votes" : v.playing ? "Pause votes" : "Resume votes"}</button>
        <button className="wide" aria-pressed={join} onClick={() => setJoin((j) => !j)}>{join ? "Hide join code" : "Show join code big"}</button>
        <button className="wide" onClick={() => go("editor")}>Leave stage</button>
      </div>
    </div>
  );
}

/* ---------------- phone ---------------- */

function Mobile() {
  const { question, options } = useEdited();
  const [sel, setSel] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const o = sel !== null ? options[sel] : null;
  if (sent && o && sel !== null) {
    return (
      <div className="ph done" style={cssv({ "--c": COLORS[sel] })}>
        <div className="d-shape"><Shape kind={SHAPES[sel % 4]} color="rgba(0,0,0,.14)" /></div>
        <header className="ph-top"><Mark size={22} /><span>{JOIN_CODE}</span></header>
        <main className="d-main">
          <p className="d-you">You</p>
          <p className="d-plus">+{o.votes - 1}</p>
          <p className="d-said">more people picked <b>{o.label}</b> so far.</p>
        </main>
        <footer className="ph-foot">
          <p>Eyes on the big screen. The result lands there.</p>
          <button className="btn ink block" onClick={() => setSent(false)}>Change my answer</button>
        </footer>
      </div>
    );
  }
  return (
    <div className="ph">
      <header className="ph-top"><Mark size={22} /><span>Cloud &amp; AI Strategy 2027</span><span className="ph-n">2/6</span></header>
      <main className="ph-main">
        <h1>{question}</h1>
        <div className="tiles" role="radiogroup" aria-label="Answers">
          {options.map((x, i) => (
            <button key={x.id} role="radio" aria-checked={sel === i} className={sel !== null && sel !== i ? "dim" : undefined} style={cssv({ "--c": COLORS[i] })} onClick={() => setSel(i)}>
              <Shape kind={SHAPES[i % 4]} color="rgba(0,0,0,.85)" />
              <span className="t-l">{x.letter}</span>
              <span className="t-t">{x.label}</span>
            </button>
          ))}
        </div>
      </main>
      <footer className="ph-foot">
        <button className="btn paper block" disabled={sel === null} onClick={() => setSent(true)}>{o ? `Send ${o.label}` : "Tap a shape to answer"}</button>
      </footer>
    </div>
  );
}

function App() {
  const [screen, go] = useScreen();
  useEffect(() => { document.title = `Burburinho C · ${screen}`; }, [screen]);
  return (
    <>
      {screen === "workspace" && <Workspace go={go} />}
      {screen === "editor" && <Editor go={go} />}
      {screen === "live" && <Live go={go} />}
      {screen === "mobile" && <Mobile />}
      <ProtoNav concept="C · Bold Collective" screen={screen} go={go} />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
