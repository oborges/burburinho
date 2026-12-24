// Concept A: Editorial Playful.
// Idea: a crowd of dots. Every answer is a dot that drops into its column, and the columns
// are the chart. Swiss grid, Bricolage Grotesque display, DM Sans text, cobalt identity on warm paper.
import { StrictMode, useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { DECKS, MAIN_SLIDES, PARTICIPANTS, JOIN_HOST, JOIN_CODE, JOIN_URL, SLIDE_KIND_LABEL, type SlideData, type Option } from "../shared/data.ts";
import { useScreen, useVoteStream, useQR, pct, useDeckState, STILL, type Screen } from "../shared/hooks.ts";
import { ProtoNav } from "../shared/ProtoNav.tsx";

const OC = ["var(--o1)", "var(--o2)", "var(--o3)", "var(--o4)"];
const cssv = (o: Record<string, string>) => o as CSSProperties;

function Mark({ size = 26 }: { size?: number }) {
  // Nine voices of different strength; the centre one is the signal the room produces.
  const r = [2.1, 3.1, 2.5, 3.5, 4.8, 2.9, 2.3, 3.3, 1.9];
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true" className="mark">
      {r.map((rr, i) => <circle key={i} cx={5 + (i % 3) * 10} cy={5 + Math.floor(i / 3) * 10} r={rr} fill={i === 4 ? "var(--cobalt)" : "currentColor"} />)}
    </svg>
  );
}

/* ---------------- slide renderer ---------------- */

type Look = { variant: "crowd" | "list"; numbers: "pct" | "count"; hidden: boolean };
const DEFAULT_LOOK: Look = { variant: "crowd", numbers: "pct", hidden: false };
type Live = { counts: Record<string, number>; total: number; lastId: string | null };

function Slide({ s, live, preview, look = DEFAULT_LOOK, ghost, footer = true }: { s: SlideData; live?: Live; preview?: boolean; look?: Look; ghost?: boolean; footer?: boolean }) {
  return (
    <div className={`sa${preview ? " is-preview" : ""}${ghost ? " is-ghost" : ""}`} role={preview ? "img" : undefined} aria-label={preview ? slideSummary(s) : undefined}>
      {s.kind === "title" && <TitleSlide s={s} />}
      {s.kind === "choice" && <ChoiceSlide question={s.question} options={s.options} live={live} look={look} />}
      {s.kind === "quiz" && <QuizSlide s={s} />}
      {s.kind === "cloud" && <CloudSlide s={s} />}
      {s.kind === "scales" && <ScalesSlide s={s} />}
      {s.kind === "qa" && <QASlide s={s} />}
      {footer && s.kind !== "title" && (
        <div className="sa-foot"><Mark size={0} /><span>Join at <b>{JOIN_HOST}</b></span><span>code <b>{JOIN_CODE}</b></span></div>
      )}
    </div>
  );
}
const slideSummary = (s: SlideData) => `${SLIDE_KIND_LABEL[s.kind]} slide: ${"question" in s ? s.question : s.title}`;

function ChoiceSlide({ question, options, live, look }: { question: string; options: Option[]; live?: Live; look: Look }) {
  const counts = live?.counts ?? Object.fromEntries(options.map((o) => [o.id, o.votes]));
  const total = live?.total ?? options.reduce((a, o) => a + o.votes, 0);
  const max = Math.max(...options.map((o) => o.votes), 1);
  const rows = Math.ceil(max / 5);
  const num = (n: number) => (look.numbers === "pct" ? <>{pct(n, total)}<small>%</small></> : <>{n}</>);
  return (
    <div className="sa-choice">
      <div className="sa-left">
        <h2 className="sa-q">{question || "Type your question"}</h2>
        <p className="sa-tally"><b>{total}</b><span>answers from {PARTICIPANTS} people in the room</span></p>
      </div>
      {look.hidden ? (
        <div className="sa-hidden"><Mark size={0} />Results stay hidden until you reveal them.</div>
      ) : look.variant === "crowd" ? (
        <div className="sa-crowd" style={cssv({ "--rows": String(rows) })}>
          {options.map((o, i) => {
            const n = counts[o.id] ?? 0;
            return (
              <div className="col" key={o.id} style={cssv({ "--c": OC[i % 4] })}>
                <div className="stack" aria-hidden="true">
                  {Array.from({ length: n }, (_, k) => <i key={k} className={k === n - 1 && live?.lastId === o.id ? "new" : undefined} />)}
                </div>
                <div className="num">{num(n)}</div>
                <div className="lab"><span className="let">{o.letter}</span><span>{o.label || "Option"}</span></div>
              </div>
            );
          })}
        </div>
      ) : (
        <ol className="sa-list">
          {[...options].map((o, i) => ({ o, i, n: counts[o.id] ?? 0 })).sort((a, b) => b.n - a.n).map(({ o, i, n }) => (
            <li key={o.id} style={cssv({ "--c": OC[i % 4], "--w": `${(n / max) * 100}%` })}>
              <span className="let">{o.letter}</span><span className="t">{o.label}</span><span className="num">{num(n)}</span><span className="bar" />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function TitleSlide({ s }: { s: Extract<SlideData, { kind: "title" }> }) {
  return (
    <div className="sa-title">
      <h2>{s.title}</h2>
      <p>{s.subtitle}</p>
      <div className="field" aria-hidden="true">
        {Array.from({ length: 48 }, (_, i) => <i key={i} style={cssv({ "--s": String(0.35 + ((i * 37) % 11) / 14), "--c": i % 9 === 4 ? "var(--cobalt)" : i % 13 === 0 ? "var(--o2)" : "var(--ink)" })} />)}
      </div>
    </div>
  );
}
function QuizSlide({ s }: { s: Extract<SlideData, { kind: "quiz" }> }) {
  const total = s.options.reduce((a, o) => a + o.votes, 0);
  return (
    <div className="sa-quiz">
      <h2 className="sa-q">{s.question}</h2>
      <ol>{s.options.map((o) => <li key={o.id} className={o.id === s.correct ? "ok" : undefined}><span className="let">{o.letter}</span>{o.label}<b>{pct(o.votes, total)}%</b></li>)}</ol>
    </div>
  );
}
function CloudSlide({ s }: { s: Extract<SlideData, { kind: "cloud" }> }) {
  const max = s.words[0][1];
  return (
    <div className="sa-cloud">
      <h2 className="sa-q">{s.question}</h2>
      <p>{s.words.map(([w, n], i) => <span key={w} style={{ fontSize: `${1.5 + (n / max) * 4.6}cqw`, fontWeight: 380 + Math.round((n / max) * 420), color: i === 0 ? "var(--cobalt)" : i < 4 ? OC[i % 4] : "var(--ink)" }}>{w}</span>)}</p>
    </div>
  );
}
function ScalesSlide({ s }: { s: Extract<SlideData, { kind: "scales" }> }) {
  return (
    <div className="sa-scales">
      <h2 className="sa-q">{s.question}</h2>
      <ul>{s.rows.map(([label, v]) => (
        <li key={label}><span className="t">{label}</span>
          <span className="track">{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= Math.round(v) ? "on" : undefined} />)}<b style={{ left: `${((v - 1) / 4) * 100}%` }}>{v.toFixed(1)}</b></span>
        </li>))}
      </ul>
      <p className="ends"><span>{s.min}</span><span>{s.max}</span></p>
    </div>
  );
}
function QASlide({ s }: { s: Extract<SlideData, { kind: "qa" }> }) {
  return (
    <div className="sa-qa">
      <h2 className="sa-q">{s.question}</h2>
      <ol>{s.items.map(([q, n]) => <li key={q}><b>{n}</b><span>{q}</span></li>)}</ol>
    </div>
  );
}

/* ---------------- workspace ---------------- */

function Workspace({ go }: { go: (s: Screen) => void }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "mine" | "drafts">("all");
  const [sort, setSort] = useState<"recent" | "audience">("recent");
  const lead = DECKS[0];
  let rest = DECKS.slice(1).filter((d) => d.title.toLowerCase().includes(q.toLowerCase()));
  if (filter === "mine") rest = rest.filter((d) => d.owner === "Marina Duarte");
  if (filter === "drafts") rest = rest.filter((d) => d.status === "draft");
  if (sort === "audience") rest = [...rest].sort((a, b) => (b.people ?? 0) - (a.people ?? 0));
  return (
    <div className="ws">
      <header className="ws-top">
        <a className="brand" href="#workspace"><Mark />burburinho</a>
        <nav className="ws-nav" aria-label="Main"><a aria-current="page" href="#workspace">Presentations</a><a href="#workspace">Templates</a><a href="#workspace">Results</a></nav>
        <label className="search"><span className="sr">Search presentations</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search presentations" /></label>
        <button className="btn primary" onClick={() => go("editor")}>New presentation</button>
        <span className="avatar" title="Marina Duarte">MD</span>
      </header>

      <section className="lead" aria-labelledby="lead-title">
        <button className="lead-slide" onClick={() => go("live")} aria-label="Open the live presentation">
          <Slide s={lead.cover} preview />
        </button>
        <div className="lead-text">
          <p className="onair"><span className="pulse" aria-hidden="true" />Live now in the main auditorium</p>
          <h1 id="lead-title">{lead.title}</h1>
          <dl className="figures">
            <div><dt>people joined</dt><dd>{PARTICIPANTS}</dd></div>
            <div><dt>answered this question</dt><dd>126</dd></div>
            <div><dt>on slide</dt><dd>2<small>/6</small></dd></div>
          </dl>
          <div className="row">
            <button className="btn primary" onClick={() => go("live")}>Open presenter view</button>
            <button className="btn" onClick={() => go("editor")}>Edit slides</button>
          </div>
        </div>
      </section>

      <section className="index" aria-labelledby="index-title">
        <div className="index-head">
          <h2 id="index-title">All presentations</h2>
          <div className="seg" role="group" aria-label="Show">
            {(["all", "mine", "drafts"] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{{ all: "Everything", mine: "Mine", drafts: "Drafts" }[f]}</button>)}
          </div>
          <label className="sort">Order by
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="recent">most recent</option><option value="audience">largest audience</option></select>
          </label>
        </div>
        {rest.length === 0 ? (
          <p className="empty">No presentation matches “{q}”. Try a shorter word, or <button className="link" onClick={() => go("editor")}>start a new one</button>.</p>
        ) : (
          <ul className="grid">
            {rest.map((d) => (
              <li key={d.id}>
                <a href="#editor" className="item">
                  <div className="thumb"><Slide s={d.cover} preview /></div>
                  <h3>{d.title}</h3>
                  <p>{d.status === "draft" ? `Draft, ${d.slides} slides. Not presented yet.` : `Presented ${d.lastRun} to ${d.people} people. ${d.slides} slides.`}</p>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- editor ---------------- */

function useEditedSlides() {
  const [st, set] = useDeckState("concept-a");
  const question = st.question || (MAIN_SLIDES[1] as Extract<SlideData, { kind: "choice" }>).question;
  const options: Option[] = st.options.map((o, i) => ({ ...o, votes: [52, 34, 14, 26, 9, 5][i] ?? 6 }));
  const slides = MAIN_SLIDES.map((s) => (s.id === "s2" ? { ...s, question, options } as SlideData : s));
  return { st, set, question, options, slides };
}

function Editor({ go }: { go: (s: Screen) => void }) {
  const { st, set, question, options, slides } = useEditedSlides();
  const [cur, setCur] = useState(1);
  const [phone, setPhone] = useState(true);
  const [title, setTitle] = useState("Cloud & AI Strategy 2027");
  const look: Look = { variant: st.chart === "list" ? "list" : "crowd", numbers: st.percentages ? "pct" : "count", hidden: st.chart === "hidden" };
  const qRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = qRef.current; if (t) { t.style.height = "0"; t.style.height = t.scrollHeight + "px"; } }, [question, cur]);
  const letters = "ABCDEF";
  const setOpt = (i: number, label: string) => set({ ...st, options: st.options.map((o, k) => (k === i ? { ...o, label } : o)) });
  const removeOpt = (i: number) => set({ ...st, options: st.options.filter((_, k) => k !== i).map((o, k) => ({ ...o, letter: letters[k] })) });
  const addOpt = () => st.options.length < 6 && set({ ...st, options: [...st.options, { id: `n${Date.now()}`, letter: letters[st.options.length], label: "" }] });

  return (
    <div className={`ed${phone ? " with-phone" : ""}`}>
      <header className="ed-top">
        <a className="back" href="#workspace" aria-label="Back to presentations"><Mark /></a>
        <input className="ed-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Presentation title" />
        <span className="saved">Saved</span>
        <span className="grow" />
        <button className="btn" aria-pressed={phone} onClick={() => setPhone((p) => !p)}>Phone preview</button>
        <button className="btn primary" onClick={() => go("live")}>Present</button>
      </header>

      <nav className="rail" aria-label="Slides">
        <ol>
          {slides.map((s, i) => (
            <li key={s.id}>
              <button aria-current={i === cur} onClick={() => setCur(i)} aria-label={`Slide ${i + 1}, ${SLIDE_KIND_LABEL[s.kind]}`}>
                <span className="n">{i + 1}</span><span className="thumb"><Slide s={s} preview footer={false} /></span>
              </button>
            </li>
          ))}
        </ol>
        <button className="add">Add slide</button>
      </nav>

      <main className="canvas-area">
        <p className="kind"><span className="let">{cur + 1}</span>{SLIDE_KIND_LABEL[slides[cur].kind]}</p>
        {cur === 1 ? (
          <div className="sa editing">
            <div className="sa-choice">
              <div className="sa-left">
                <textarea ref={qRef} className="sa-q" value={question} onChange={(e) => set({ ...st, question: e.target.value })} aria-label="Question" rows={1} />
                <p className="sa-tally"><b>126</b><span>answers from {PARTICIPANTS} people in the room</span></p>
              </div>
              {look.hidden ? <div className="sa-hidden">Results stay hidden until you reveal them.</div> : (
                <div className={`sa-crowd edit-crowd${look.variant === "list" ? " as-list" : ""}`} style={cssv({ "--rows": "11", "--n": String(options.length) })}>
                  {options.map((o, i) => (
                    <div className="col" key={o.id} style={cssv({ "--c": OC[i % 4] })}>
                      <div className="stack sample" aria-hidden="true">{Array.from({ length: o.votes }, (_, k) => <i key={k} />)}</div>
                      <div className="num">{look.numbers === "pct" ? <>{pct(o.votes, 126)}<small>%</small></> : o.votes}</div>
                      <div className="lab edit">
                        <span className="let">{o.letter}</span>
                        <textarea rows={2} value={o.label} placeholder="Option" onChange={(e) => setOpt(i, e.target.value)} aria-label={`Option ${o.letter}`} />
                        {options.length > 2 && <button className="x" onClick={() => removeOpt(i)} aria-label={`Remove option ${o.letter}`}>×</button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="sa-foot"><span>Join at <b>{JOIN_HOST}</b></span><span>code <b>{JOIN_CODE}</b></span>
              {options.length < 6 && <button className="add-opt" onClick={addOpt}>Add option {"ABCDEF"[options.length]}</button>}
            </div>
          </div>
        ) : (
          <Slide s={slides[cur]} />
        )}
        {cur === 1 && <p className="sample-note">Dots show sample answers. Your audience fills them in live.</p>}

        {cur === 1 && (
          <form className="sentences" onSubmit={(e) => e.preventDefault()} aria-label="How this question behaves">
            <p>People can choose
              <Pick value={st.multiple ? "two" : "one"} onChange={(v) => set({ ...st, multiple: v === "two" })} options={[["one", "one answer"], ["two", "up to two answers"]]} label="Answers per person" />.
              Results appear as
              <Pick value={st.chart === "default" ? "crowd" : st.chart} onChange={(v) => set({ ...st, chart: v })} options={[["crowd", "columns of people"], ["list", "a ranked list"], ["hidden", "nothing until I reveal them"]]} label="Result style" />
              {st.chart !== "hidden" && <>, labelled with
                <Pick value={st.percentages ? "pct" : "count"} onChange={(v) => set({ ...st, percentages: v === "pct" })} options={[["pct", "percentages"], ["count", "vote counts"]]} label="Numbers" /></>}.
            </p>
          </form>
        )}
      </main>

      {phone && (
        <aside className="phone-peek" aria-label="What participants see">
          <p>What phones show</p>
          <div className="phone-frame"><Vote compact question={question} options={options} /></div>
        </aside>
      )}
    </div>
  );
}

function Pick({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  return (
    <span className="pick">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <span aria-hidden="true">{options.find(([v]) => v === value)?.[1]}</span>
    </span>
  );
}

/* ---------------- live ---------------- */

function Live({ go }: { go: (s: Screen) => void }) {
  const v = useVoteStream();
  const { slides } = useEditedSlides();
  const [cur, setCur] = useState(1);
  const [pinned, setPinned] = useState<boolean | null>(null);
  const ticketOpen = pinned ?? v.total < 30;
  const qr = useQR(JOIN_URL, "#14161F", "#00000000");
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCur((c) => Math.min(slides.length - 1, c + 1));
      else if (e.key === "ArrowLeft") setCur((c) => Math.max(0, c - 1));
      else if (e.key === " ") { e.preventDefault(); v.toggle(); }
      else if (e.key.toLowerCase() === "j") setPinned((p) => !(p ?? ticketOpen));
      else if (e.key.toLowerCase() === "r") v.replay();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  const s = slides[cur];
  return (
    <div className="live">
      <div className="stage-wrap">
        <div className="stage">
          {s.kind === "choice"
            ? <Slide s={s} live={{ counts: v.counts, total: v.total, lastId: v.lastId }} footer={false} />
            : <Slide s={s} footer={false} />}
          <aside className={`ticket${ticketOpen ? " open" : ""}`} aria-label="How to join">
            <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label={`QR code for ${JOIN_URL}`} />
            <div className="t-text">
              <span>Join at <b>{JOIN_HOST}</b></span>
              <strong>{JOIN_CODE}</strong>
              {ticketOpen && <span className="here"><b>{PARTICIPANTS}</b> people are in. Scan, or type the code.</span>}
            </div>
          </aside>
          <div className="sr" aria-live="polite">{v.total} answers so far</div>
        </div>
      </div>
      <div className="dock" role="toolbar" aria-label="Presenter controls">
        <button onClick={() => setCur((c) => Math.max(0, c - 1))} aria-label="Previous slide">‹</button>
        <span className="pos">{cur + 1}<small>/{slides.length}</small></span>
        <button onClick={() => setCur((c) => Math.min(slides.length - 1, c + 1))} aria-label="Next slide">›</button>
        <span className="sep" />
        <button className="txt" onClick={v.toggle}>{v.playing ? "Pause voting" : v.total >= v.final ? "Voting closed" : "Resume voting"}</button>
        <button className="txt" onClick={v.replay}>Replay</button>
        <button className="txt" aria-pressed={ticketOpen} onClick={() => setPinned(!ticketOpen)}>Join details</button>
        <span className="sep" />
        <button className="txt" onClick={() => go("editor")}>Exit</button>
      </div>
    </div>
  );
}

/* ---------------- phone ---------------- */

function Vote({ compact, question, options }: { compact?: boolean; question: string; options: Option[] }) {
  const [sel, setSel] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [react, setReact] = useState(false);
  const chosen = options.find((o) => o.id === sel);
  const idx = options.findIndex((o) => o.id === sel);
  return (
    <div className={`vote${compact ? " compact" : ""}`}>
      <header className="v-top"><Mark size={22} /><span className="v-deck">Cloud &amp; AI Strategy 2027</span><span className="v-me" aria-label="You are Rafa">RA</span></header>
      {!sent ? (
        <>
          <main className="v-main">
            <p className="v-step">Question 2 of 6</p>
            <h1 className="v-q">{question}</h1>
            <fieldset className="v-opts">
              <legend className="sr">Choose one answer</legend>
              {options.map((o, i) => (
                <label key={o.id} className={sel === o.id ? "on" : undefined} style={cssv({ "--c": OC[i % 4] })}>
                  <input type="radio" name={`a-vote${compact ? "-c" : ""}`} checked={sel === o.id} onChange={() => setSel(o.id)} />
                  <span className="let">{o.letter}</span><span>{o.label}</span>
                </label>
              ))}
            </fieldset>
          </main>
          <footer className="v-bar">
            <button className="btn primary big" disabled={!sel} onClick={() => setSent(true)}>{sel ? `Send answer ${chosen?.letter}` : "Choose an answer"}</button>
          </footer>
        </>
      ) : (
        <>
          <main className="v-main v-done" style={cssv({ "--c": OC[idx % 4] })}>
            <p className="v-step">Answer sent</p>
            <h1 className="v-said">You said <span className="let big">{chosen?.letter}</span><br />{chosen?.label}</h1>
            <div className="v-crowd" aria-hidden="true">
              {Array.from({ length: chosen?.votes ?? 1 }, (_, k) => <i key={k} className={k === (chosen?.votes ?? 1) - 1 ? "me" : undefined} />)}
            </div>
            <p className="v-agree"><b>{(chosen?.votes ?? 1) - 1} others</b> chose the same so far. Watch the big screen for the result.</p>
            <button className="link" onClick={() => setSent(false)}>Change my answer</button>
          </main>
          <footer className="v-bar">
            <button className="btn big" aria-expanded={react} onClick={() => setReact((r) => !r)}>React to the talk</button>
            {react && <div className="reacts" role="group" aria-label="Reactions">{[["Applause", "👏"], ["Agree", "👍"], ["Surprised", "😮"], ["Love it", "💙"]].map(([n, e]) => <button key={n} aria-label={n} onClick={() => setReact(false)}>{e}</button>)}</div>}
          </footer>
        </>
      )}
    </div>
  );
}

function Mobile() {
  const { question, options } = useEditedSlides();
  return <div className="phone-page"><Vote question={question} options={options} /></div>;
}

/* ---------------- app ---------------- */

function App() {
  const [screen, go] = useScreen();
  useEffect(() => { document.title = `Burburinho A · ${screen}`; window.scrollTo(0, 0); }, [screen]);
  return (
    <>
      {screen === "workspace" && <Workspace go={go} />}
      {screen === "editor" && <Editor go={go} />}
      {screen === "live" && <Live go={go} />}
      {screen === "mobile" && <Mobile />}
      <ProtoNav concept="A · Editorial Playful" screen={screen} go={go} />
    </>
  );
}
void STILL;
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
