// Concept B: Precision Studio.
// Idea: a quiet, exact instrument. Neutral surfaces, Geist set tight, one emerald signal that only
// ever means "live, selected or leading". Canvas-first editing and everything reachable from the keyboard.
import { StrictMode, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { DECKS, MAIN_SLIDES, PARTICIPANTS, JOIN_HOST, JOIN_CODE, JOIN_URL, SLIDE_KIND_LABEL, type SlideData, type Option, type Deck } from "../shared/data.ts";
import { useScreen, useVoteStream, useQR, pct, useDeckState, type Screen } from "../shared/hooks.ts";
import { ProtoNav } from "../shared/ProtoNav.tsx";

const cssv = (o: Record<string, string>) => o as CSSProperties;
const isTyping = (e: KeyboardEvent) => { const t = e.target as HTMLElement; return t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName); };

/* ---------------- icons (drawn for this concept, 16px grid, 1.5 stroke) ---------------- */
const P: Record<string, ReactNode> = {
  play: <path d="M5 3.5v9l7.5-4.5z" fill="currentColor" stroke="none" />,
  plus: <path d="M8 3v10M3 8h10" />,
  search: <><circle cx="7" cy="7" r="4.25" /><path d="m10.25 10.25 3.25 3.25" /></>,
  up: <path d="m4 10 4-4 4 4" />, down: <path d="m4 6 4 4 4-4" />, left: <path d="m10 4-4 4 4 4" />, right: <path d="m6 4 4 4-4 4" />,
  trash: <path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.5 8.5h5l.5-8.5" />,
  check: <path d="m3.5 8.5 3 3 6-7" />, copy: <><rect x="5.5" y="5.5" width="7" height="7" rx="1" /><path d="M10.5 3.5h-7v7" /></>,
  bars: <path d="M3 4h7M3 8h10M3 12h4" />, cols: <path d="M4 13V7M8 13V3M12 13V9" />,
  phone: <><rect x="4.5" y="2" width="7" height="12" rx="1.5" /><path d="M7 11.5h2" /></>,
  clock: <><circle cx="8" cy="8" r="5.25" /><path d="M8 5v3l2 1.5" /></>,
  pause: <path d="M5.5 4v8M10.5 4v8" />, eye: <><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></>,
  qr: <path d="M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9.5 9.5h1M12 9.5h1M9.5 12h3.5" />,
  more: <path d="M4 8h.01M8 8h.01M12 8h.01" strokeWidth="2.4" />,
  text: <path d="M3.5 4V3h9v1M8 3v10M6 13h4" />, choice: <><circle cx="4.5" cy="5" r="1.5" /><circle cx="4.5" cy="11" r="1.5" /><path d="M8 5h5M8 11h5" /></>,
  cloud: <path d="M2.5 6h5M9.5 6h4M2.5 10h3M7.5 10h6" />, scale: <path d="M2.5 8h11M4 6v4M8 6v4M12 6v4" />,
  qa: <path d="M3 3.5h10v7H7l-3 2.5v-2.5H3z" />, quiz: <><circle cx="8" cy="8" r="5.25" /><path d="m5.75 8 1.6 1.6 3-3.2" /></>,
};
const KIND_ICON: Record<string, string> = { title: "text", choice: "choice", cloud: "cloud", scales: "scale", qa: "qa", quiz: "quiz" };
function I({ n, s = 16 }: { n: string; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;
}
function Kbd({ children }: { children: ReactNode }) { return <kbd className="kbd">{children}</kbd>; }

function Logo() {
  // Wordmark with a level meter: four bars at different heights, the tallest one lit.
  return (
    <span className="logo">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="1" y="9" width="3" height="8" rx=".5" fill="currentColor" /><rect x="5.5" y="5" width="3" height="12" rx=".5" fill="currentColor" /><rect x="10" y="1" width="3" height="16" rx=".5" fill="var(--signal)" /><rect x="14.5" y="7" width="2.5" height="10" rx=".5" fill="currentColor" /></svg>
      Burburinho
    </span>
  );
}

/* ---------------- slide renderer: "Graphite" theme ---------------- */

type Look = { chart: "bars" | "columns"; numbers: "pct" | "count"; hidden: boolean };
const LOOK: Look = { chart: "bars", numbers: "pct", hidden: false };
type Live = { counts: Record<string, number>; total: number; lastId: string | null };

function Slide({ s, live, preview, look = LOOK, edit }: { s: SlideData; live?: Live; preview?: boolean; look?: Look; edit?: ReactNode }) {
  return (
    <div className={`sb${preview ? " is-preview" : ""}`} role={preview ? "img" : undefined} aria-label={preview ? `${SLIDE_KIND_LABEL[s.kind]}: ${"question" in s ? s.question : s.title}` : undefined}>
      {edit ?? (
        <>
          {s.kind === "title" && <div className="sb-title"><h2>{s.title}</h2><p>{s.subtitle}</p></div>}
          {s.kind === "choice" && <Choice question={s.question} options={s.options} live={live} look={look} />}
          {s.kind === "quiz" && <Quiz s={s} />}
          {s.kind === "cloud" && <Cloud s={s} />}
          {s.kind === "scales" && <Scales s={s} />}
          {s.kind === "qa" && <QA s={s} />}
        </>
      )}
      <Foot total={s.kind === "choice" ? (live?.total ?? s.options.reduce((a, o) => a + o.votes, 0)) : null} />
    </div>
  );
}
function Foot({ total }: { total: number | null }) {
  return (
    <div className="sb-foot">
      <span><b>{JOIN_HOST}</b></span><span>Code <b>{JOIN_CODE}</b></span>
      {total !== null && <span className="meter"><span className="m-track"><span style={{ width: `${(total / PARTICIPANTS) * 100}%` }} /></span><b>{total}</b> of {PARTICIPANTS} responded</span>}
    </div>
  );
}

function Choice({ question, options, live, look }: { question: string; options: Option[]; live?: Live; look: Look }) {
  const counts = live?.counts ?? Object.fromEntries(options.map((o) => [o.id, o.votes]));
  const total = live?.total ?? options.reduce((a, o) => a + o.votes, 0);
  const max = Math.max(...options.map((o) => counts[o.id] ?? 0), 1);
  const lead = options.reduce((a, o) => ((counts[o.id] ?? 0) > (counts[a.id] ?? 0) ? o : a), options[0]);
  return (
    <div className="sb-choice">
      <h2 className="sb-q">{question}</h2>
      {look.hidden ? <p className="sb-hidden"><I n="eye" s={20} />Results are hidden. Press R to reveal.</p> : (
        <ol className={`sb-${look.chart}`}>
          {options.map((o) => {
            const n = counts[o.id] ?? 0;
            return (
              <li key={o.id} className={total > 0 && o.id === lead.id ? "lead" : undefined} style={cssv({ "--w": `${(n / max) * 100}%`, "--h": `${(n / max) * 100}%` })}>
                <span className="key">{o.letter}</span>
                <span className="t">{o.label}</span>
                <span className="track"><span className="fill" /></span>
                <span className="v">{look.numbers === "pct" ? `${pct(n, total)}%` : n}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
function Quiz({ s }: { s: Extract<SlideData, { kind: "quiz" }> }) {
  const total = s.options.reduce((a, o) => a + o.votes, 0);
  const max = Math.max(...s.options.map((o) => o.votes));
  return (
    <div className="sb-choice">
      <h2 className="sb-q">{s.question}</h2>
      <ol className="sb-bars">{s.options.map((o) => (
        <li key={o.id} className={o.id === s.correct ? "lead" : undefined} style={cssv({ "--w": `${(o.votes / max) * 100}%` })}>
          <span className="key">{o.id === s.correct ? <I n="check" s={12} /> : o.letter}</span><span className="t">{o.label}</span><span className="track"><span className="fill" /></span><span className="v">{pct(o.votes, total)}%</span>
        </li>))}
      </ol>
    </div>
  );
}
function Cloud({ s }: { s: Extract<SlideData, { kind: "cloud" }> }) {
  const max = s.words[0][1];
  return <div className="sb-choice"><h2 className="sb-q">{s.question}</h2><p className="sb-cloud">{s.words.map(([w, n], i) => <span key={w} className={i === 0 ? "lead" : undefined} style={{ fontSize: `${1.4 + (n / max) * 3.6}cqw`, opacity: .45 + (n / max) * .55 }}>{w}</span>)}</p></div>;
}
function Scales({ s }: { s: Extract<SlideData, { kind: "scales" }> }) {
  return (
    <div className="sb-choice"><h2 className="sb-q">{s.question}</h2>
      <ol className="sb-scales">{s.rows.map(([l, v]) => <li key={l}><span className="t">{l}</span><span className="track">{[1, 2, 3, 4, 5].map((k) => <i key={k} />)}<b style={{ left: `${((v - 1) / 4) * 100}%` }} /></span><span className="v">{v.toFixed(1)}</span></li>)}</ol>
    </div>
  );
}
function QA({ s }: { s: Extract<SlideData, { kind: "qa" }> }) {
  return <div className="sb-choice"><h2 className="sb-q">{s.question}</h2><ol className="sb-qa">{s.items.map(([q, n], i) => <li key={q} className={i === 0 ? "lead" : undefined}><span className="v">{n}</span><span className="t">{q}</span></li>)}</ol></div>;
}

/* ---------------- command palette ---------------- */

type Cmd = { id: string; label: string; hint?: string; run: () => void };
function Palette({ open, close, cmds }: { open: boolean; close: () => void; cmds: Cmd[] }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = cmds.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  useEffect(() => { if (open) { setQ(""); setI(0); } }, [open]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={close}>
      <div className="palette" role="dialog" aria-label="Command menu" onMouseDown={(e) => e.stopPropagation()}>
        <label className="p-in"><I n="search" /><input autoFocus value={q} placeholder="Type a command or a presentation name" aria-label="Command"
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
            if (e.key === "Enter" && list[i]) { list[i].run(); close(); }
            if (e.key === "Escape") close();
          }} /></label>
        <ul role="listbox">
          {list.map((c, k) => <li key={c.id} role="option" aria-selected={k === i} onMouseEnter={() => setI(k)} onClick={() => { c.run(); close(); }}>{c.label}{c.hint && <span className="hint">{c.hint}</span>}</li>)}
          {list.length === 0 && <li className="none">No command matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}
function usePalette() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  return [open, setOpen] as const;
}
const baseCmds = (go: (s: Screen) => void): Cmd[] => [
  { id: "new", label: "New presentation", hint: "N", run: () => go("editor") },
  { id: "present", label: "Present Cloud & AI Strategy 2027", hint: "P", run: () => go("live") },
  { id: "edit", label: "Edit Cloud & AI Strategy 2027", hint: "↵", run: () => go("editor") },
  { id: "phone", label: "Open the participant view", run: () => go("mobile") },
  { id: "home", label: "Go to presentations", hint: "G P", run: () => go("workspace") },
];

/* ---------------- workspace: ledger + inspector ---------------- */

function Workspace({ go }: { go: (s: Screen) => void }) {
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState<"all" | "live" | "drafts">("all");
  const [pal, setPal] = usePalette();
  const rows = DECKS.filter((d) => tab === "all" || (tab === "live" ? d.status !== "draft" : d.status === "draft"));
  const d = rows[Math.min(sel, rows.length - 1)];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (isTyping(e) || pal) return;
      if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); setSel((x) => Math.min(rows.length - 1, x + 1)); }
      if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); }
      if (e.key === "Enter") go("editor");
      if (e.key === "p") go("live");
      if (e.key === "n") go("editor");
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  return (
    <div className="ws">
      <header className="bar">
        <Logo />
        <span className="crumb">Northwind Strategy Office</span>
        <button className="cmdk" onClick={() => setPal(true)}><I n="search" />Search or run a command<Kbd>⌘K</Kbd></button>
        <button className="b primary" onClick={() => go("editor")}><I n="plus" />New presentation<Kbd>N</Kbd></button>
        <span className="me" title="Marina Duarte">MD</span>
      </header>
      <div className="ws-body">
        <section className="ledger" aria-label="Presentations">
          <div className="l-head">
            <h1>Presentations</h1>
            <div className="tabs" role="tablist">
              {(["all", "live", "drafts"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSel(0); }}>{{ all: "All", live: "Presented", drafts: "Drafts" }[t]}<span>{DECKS.filter((x) => t === "all" || (t === "live" ? x.status !== "draft" : x.status === "draft")).length}</span></button>)}
            </div>
          </div>
          <table>
            <thead><tr><th>Name</th><th className="n">Slides</th><th>Last session</th><th className="n">People</th><th>Owner</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} aria-selected={i === sel} onClick={() => setSel(i)} onDoubleClick={() => go("editor")}>
                  <td><span className="name"><span className="mini"><Slide s={r.cover} preview /></span><span><b>{r.title}</b>{r.status === "live" && <span className="livetag"><i />Live</span>}{r.status === "draft" && <span className="drafttag">Draft</span>}</span></span></td>
                  <td className="n">{r.slides}</td>
                  <td>{r.status === "live" ? "Running now" : r.status === "draft" ? "Never presented" : r.lastRun}</td>
                  <td className="n">{r.people ?? "–"}</td>
                  <td>{r.owner}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <section className="activity" aria-labelledby="act-h">
            <h2 id="act-h">Recent activity</h2>
            <ol>
              <li><span className="who">MD</span><span><b>Marina Duarte</b> started a session of <b>Cloud &amp; AI Strategy 2027</b></span><time>14 min ago</time></li>
              <li><span className="who k">KM</span><span><b>Kofi Mensah</b> added 3 quiz slides to <b>Platform Security Workshop</b></span><time>2 h ago</time></li>
              <li><span className="who a">AS</span><span><b>Ana Souza</b> exported results from <b>Customer Advisory Board, Lisbon</b></span><time>Yesterday</time></li>
              <li><span className="who a">AS</span><span><b>Ana Souza</b> created <b>Partner Kickoff 2027</b></span><time>Monday</time></li>
            </ol>
          </section>
          <p className="keys"><Kbd>↑</Kbd><Kbd>↓</Kbd> select <Kbd>↵</Kbd> edit <Kbd>P</Kbd> present <Kbd>⌘K</Kbd> commands</p>
        </section>
        {d && <Inspector d={d} go={go} />}
      </div>
      <Palette open={pal} close={() => setPal(false)} cmds={baseCmds(go)} />
    </div>
  );
}
function Inspector({ d, go }: { d: Deck; go: (s: Screen) => void }) {
  const strip = d.id === "cloud27" ? MAIN_SLIDES : [d.cover, ...MAIN_SLIDES.filter((s) => s.id !== d.cover.id)].slice(0, Math.min(d.slides, 6));
  const [cur, setCur] = useState(d.status === "live" ? 1 : 0);
  useEffect(() => setCur(d.status === "live" ? 1 : 0), [d.id, d.status]);
  return (
    <aside className="insp" aria-label={`${d.title} preview`}>
      <div className="big"><Slide s={strip[cur]} preview /></div>
      <ol className="strip">{strip.map((s, i) => <li key={s.id}><button aria-current={i === cur} onClick={() => setCur(i)} aria-label={`Slide ${i + 1}`}><span className="sthumb"><Slide s={s} preview /></span></button></li>)}</ol>
      <h2>{d.title}</h2>
      <dl className="facts">
        <dt>Status</dt><dd>{d.status === "live" ? <span className="livetag"><i />Live, slide 2 of 6</span> : d.status === "draft" ? "Draft" : "Ready"}</dd>
        <dt>Audience</dt><dd>{d.people ? `${d.people} people` : "No sessions yet"}</dd>
        <dt>Last session</dt><dd>{d.lastRun}</dd>
        <dt>Join code</dt><dd className="mono">{d.status === "draft" ? "Created when you present" : JOIN_CODE}</dd>
        <dt>Owner</dt><dd>{d.owner}</dd>
      </dl>
      <div className="acts">
        <button className="b primary" onClick={() => go(d.status === "live" ? "live" : "live")}><I n="play" />{d.status === "live" ? "Rejoin session" : "Present"}<Kbd>P</Kbd></button>
        <button className="b" onClick={() => go("editor")}>Edit<Kbd>↵</Kbd></button>
        <button className="b icon" aria-label="More actions"><I n="more" /></button>
      </div>
    </aside>
  );
}

/* ---------------- editor ---------------- */

function useEdited() {
  const [st, set] = useDeckState("concept-b");
  const question = st.question || (MAIN_SLIDES[1] as Extract<SlideData, { kind: "choice" }>).question;
  const options: Option[] = st.options.map((o, i) => ({ ...o, votes: [52, 34, 14, 26, 9, 5][i] ?? 6 }));
  const slides = MAIN_SLIDES.map((s) => (s.id === "s2" ? ({ ...s, question, options } as SlideData) : s));
  return { st, set, question, options, slides };
}

function Editor({ go }: { go: (s: Screen) => void }) {
  const { st, set, question, options, slides } = useEdited();
  const [cur, setCur] = useState(1);
  const [selected, setSelected] = useState<string | null>("genai");
  const [pal, setPal] = usePalette();
  const [limit, setLimit] = useState("off");
  const look: Look = { chart: st.chart === "columns" ? "columns" : "bars", numbers: st.percentages ? "pct" : "count", hidden: st.chart === "hidden" };
  const letters = "ABCDEF";
  const relabel = (os: { id: string; letter: string; label: string }[]) => os.map((o, k) => ({ ...o, letter: letters[k] }));
  const move = (id: string, d: number) => { const i = st.options.findIndex((o) => o.id === id); const j = i + d; if (j < 0 || j >= st.options.length) return; const os = [...st.options]; [os[i], os[j]] = [os[j], os[i]]; set({ ...st, options: relabel(os) }); };
  const del = (id: string) => { if (st.options.length <= 2) return; set({ ...st, options: relabel(st.options.filter((o) => o.id !== id)) }); setSelected(null); };
  const dup = (id: string) => { if (st.options.length >= 6) return; const i = st.options.findIndex((o) => o.id === id); const os = [...st.options]; os.splice(i + 1, 0, { ...os[i], id: `d${Date.now()}` }); set({ ...st, options: relabel(os) }); };
  const add = () => { if (st.options.length >= 6) return; const id = `n${Date.now()}`; set({ ...st, options: relabel([...st.options, { id, letter: "", label: "" }]) }); setSelected(id); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (pal) return;
      if (e.key === "Escape") { (document.activeElement as HTMLElement)?.blur(); setSelected(null); }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); go("live"); }
      if (isTyping(e)) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setCur((c) => Math.min(slides.length - 1, c + 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
      if (selected && cur === 1 && (e.key === "Backspace" || e.key === "Delete")) del(selected);
      if (selected && cur === 1 && e.altKey && e.key === "ArrowUp") move(selected, -1);
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  const selOpt = st.options.find((o) => o.id === selected);
  const qRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = qRef.current; if (t) { t.style.height = "0"; t.style.height = t.scrollHeight + "px"; } }, [question, cur]);

  const editable = (
    <div className="sb-choice" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
      <div className={`sel-wrap${selected === "q" ? " on" : ""}`} onMouseDown={() => setSelected("q")}>
        <textarea ref={qRef} className="sb-q" rows={1} value={question} onChange={(e) => set({ ...st, question: e.target.value })} aria-label="Question" />
        {selected === "q" && <span className="tag">Question</span>}
      </div>
      {look.hidden ? <p className="sb-hidden"><I n="eye" s={20} />Results are hidden until you reveal them.</p> : (
        <ol className={`sb-${look.chart}`}>
          {options.map((o, i) => (
            <li key={o.id} className={`${i === 0 ? "lead " : ""}${selected === o.id ? "on" : ""}`} style={cssv({ "--w": `${(o.votes / 52) * 100}%`, "--h": `${(o.votes / 52) * 100}%` })} onMouseDown={() => setSelected(o.id)}>
              <span className="key">{o.letter}</span>
              <span className="t-wrap"><input className="t" value={o.label} placeholder="Answer" aria-label={`Answer ${o.letter}`} onFocus={() => setSelected(o.id)} onChange={(e) => set({ ...st, options: st.options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })} />
              {selected === o.id && (
                <span className="ctx" role="toolbar" aria-label={`Answer ${o.letter} actions`} onMouseDown={(e) => e.preventDefault()}>
                  <button onClick={() => move(o.id, -1)} aria-label="Move up" title="Move up  ⌥↑"><I n="up" s={14} /></button>
                  <button onClick={() => move(o.id, 1)} aria-label="Move down" title="Move down  ⌥↓"><I n="down" s={14} /></button>
                  <button onClick={() => dup(o.id)} aria-label="Duplicate" title="Duplicate  ⌘D"><I n="copy" s={14} /></button>
                  <span className="div" />
                  <button onClick={() => del(o.id)} aria-label="Delete answer" title="Delete  ⌫" disabled={st.options.length <= 2}><I n="trash" s={14} /></button>
                </span>
              )}</span>
              <span className="track"><span className="fill" /></span>
              <span className="v">{look.numbers === "pct" ? `${pct(o.votes, 126)}%` : o.votes}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );

  return (
    <div className="ed">
      <header className="bar">
        <a href="#workspace" className="logo-link" aria-label="Presentations"><Logo /></a>
        <nav className="crumbs" aria-label="Breadcrumb"><a href="#workspace">Presentations</a><I n="right" s={12} /><span aria-current="page">Cloud &amp; AI Strategy 2027</span></nav>
        <span className="saved"><I n="check" s={14} />Saved</span>
        <button className="cmdk slim" onClick={() => setPal(true)}><I n="search" /><Kbd>⌘K</Kbd></button>
        <button className="b" onClick={() => go("mobile")}><I n="phone" />Participant view</button>
        <button className="b primary" onClick={() => go("live")}><I n="play" />Present<Kbd>⌘↵</Kbd></button>
      </header>

      <nav className="slides" aria-label="Slides">
        <div className="s-head"><span>Slides</span><button className="b icon sm" onClick={add} aria-label="Add slide" title="Add slide  /"><I n="plus" s={14} /></button></div>
        <ol>
          {slides.map((s, i) => (
            <li key={s.id}>
              <button aria-current={i === cur} onClick={() => setCur(i)}>
                <span className="num">{i + 1}</span>
                <span className="mini"><Slide s={s} preview /></span>
                <span className="lbl"><I n={KIND_ICON[s.kind]} s={13} />{"question" in s ? s.question : s.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main className="canvas" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
        <div className="frame">
          <Slide s={slides[cur]} edit={cur === 1 ? editable : undefined} look={look} />
        </div>
        <div className="zoom"><span>Fit</span><span>100%</span></div>
      </main>

      <aside className="inspector" aria-label="Slide settings">
        {cur === 1 ? (
          <>
            <section>
              <h3>Slide</h3>
              <Row label="Type"><select defaultValue="choice" aria-label="Slide type"><option value="choice">Multiple choice</option><option>Quiz</option><option>Word cloud</option><option>Scales</option></select></Row>
              <Row label="Answers per person"><Seg value={st.multiple ? "2" : "1"} onChange={(v) => set({ ...st, multiple: v === "2" })} items={[["1", "One"], ["2", "Up to two"]]} label="Answers per person" /></Row>
              <Row label="Time limit"><Seg value={limit} onChange={setLimit} items={[["off", "Off"], ["30", "30s"], ["60", "60s"]]} label="Time limit" /></Row>
            </section>
            <section>
              <h3>Results</h3>
              <Row label="Chart"><Seg value={look.hidden ? "hidden" : look.chart} onChange={(v) => set({ ...st, chart: v })} items={[["bars", <><I n="bars" s={14} /><span className="sr">Bars</span></>], ["columns", <><I n="cols" s={14} /><span className="sr">Columns</span></>], ["hidden", <><I n="eye" s={14} /><span className="sr">Hidden until revealed</span></>]]} label="Chart" /></Row>
              <Row label="Values"><Seg value={st.percentages ? "pct" : "n"} onChange={(v) => set({ ...st, percentages: v === "pct" })} items={[["pct", "%"], ["n", "Count"]]} label="Values" /></Row>
              <Row label="Highlight leader"><Toggle on label="Highlight leader" /></Row>
            </section>
            <section>
              <h3>Answers <span className="count">{st.options.length} of 6</span></h3>
              <ol className="ans">
                {st.options.map((o) => <li key={o.id} aria-selected={selected === o.id} onClick={() => setSelected(o.id)}><span className="key sm">{o.letter}</span>{o.label || <em>Empty answer</em>}</li>)}
              </ol>
              <button className="b ghost full" onClick={add} disabled={st.options.length >= 6}><I n="plus" s={14} />Add answer</button>
            </section>
            {selOpt && <p className="sel-hint">Selected answer {selOpt.letter}. <Kbd>⌫</Kbd> deletes, <Kbd>⌥↑</Kbd> moves up, <Kbd>Esc</Kbd> clears.</p>}
          </>
        ) : (
          <section><h3>Slide</h3><Row label="Type"><span className="ro">{SLIDE_KIND_LABEL[slides[cur].kind]}</span></Row><p className="muted">Select slide 2 to try the editing controls in this prototype.</p></section>
        )}
      </aside>

      <footer className="status">
        <span>Slide {cur + 1} of {slides.length}</span>
        <span><Kbd>↑</Kbd><Kbd>↓</Kbd> slides</span>
        <span><Kbd>/</Kbd> add slide</span>
        <span><Kbd>⌘K</Kbd> commands</span>
        <span className="grow" />
        <span>3 editors</span>
      </footer>
      <Palette open={pal} close={() => setPal(false)} cmds={baseCmds(go)} />
    </div>
  );
}
function Row({ label, children }: { label: string; children: ReactNode }) { return <div className="irow"><span className="il">{label}</span><span className="iv">{children}</span></div>; }
function Seg({ value, onChange, items, label }: { value: string; onChange: (v: string) => void; items: [string, ReactNode][]; label: string }) {
  return <span className="seg" role="radiogroup" aria-label={label}>{items.map(([v, t]) => <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{t}</button>)}</span>;
}
function Toggle({ on: init, label }: { on?: boolean; label: string }) {
  const [on, set] = useState(!!init);
  return <button className="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)}><span /></button>;
}

/* ---------------- live ---------------- */

function Live({ go }: { go: (s: Screen) => void }) {
  const v = useVoteStream();
  const { slides } = useEdited();
  const [cur, setCur] = useState(1);
  const [wing, setWing] = useState(new URLSearchParams(location.search).has("wing"));
  const [joinBig, setJoinBig] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [t, setT] = useState(754);
  useEffect(() => { const id = setInterval(() => setT((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  const qr = useQR(JOIN_URL, "#18191d", "#ffffff");
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCur((c) => Math.min(slides.length - 1, c + 1));
      if (e.key === "ArrowLeft") setCur((c) => Math.max(0, c - 1));
      if (e.key === " ") { e.preventDefault(); if (v.total >= v.final) v.replay(); else v.toggle(); }
      if (e.key.toLowerCase() === "p") setWing((w) => !w);
      if (e.key.toLowerCase() === "j") setJoinBig((j) => !j);
      if (e.key.toLowerCase() === "r") setHidden((h) => !h);
      if (e.key === "Escape") go("editor");
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  const s = slides[cur];
  const mm = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  return (
    <div className={`lv${wing ? " wing-open" : ""}`}>
      <div className="lv-stage">
        <div className="stage">
          <Slide s={s} live={s.kind === "choice" ? v : undefined} look={{ ...LOOK, hidden }} />
          <div className={`join${joinBig ? " big" : ""}`}>
            <div className="qr" role="img" aria-label={`QR code for ${JOIN_URL}`} dangerouslySetInnerHTML={{ __html: qr }} />
            <div><span>Scan or go to</span><b>{JOIN_HOST}</b><strong>{JOIN_CODE}</strong></div>
          </div>
        </div>
      </div>
      {wing && (
        <aside className="wing" aria-label="Presenter console">
          <div className="w-time"><I n="clock" /><b>{mm}</b><span>elapsed</span></div>
          <h3>Next</h3>
          <div className="w-next"><Slide s={slides[Math.min(slides.length - 1, cur + 1)]} preview /></div>
          <h3>Notes</h3>
          <p className="w-notes">Pause on the Quantum number. Ask the two people who chose it to say why before moving on.</p>
          <h3>Room</h3>
          <dl className="facts"><dt>Joined</dt><dd>{PARTICIPANTS}</dd><dt>Responded</dt><dd>{v.total}</dd><dt>Questions waiting</dt><dd>3</dd></dl>
        </aside>
      )}
      <div className="hud" role="toolbar" aria-label="Presenter controls">
        <button onClick={() => setCur((c) => Math.max(0, c - 1))} aria-label="Previous slide"><I n="left" /></button>
        <span className="pos">{cur + 1} / {slides.length}</span>
        <button onClick={() => setCur((c) => Math.min(slides.length - 1, c + 1))} aria-label="Next slide"><I n="right" /></button>
        <span className="div" />
        {v.total >= v.final
          ? <button onClick={v.replay}><I n="play" />Replay votes<Kbd>Space</Kbd></button>
          : <button onClick={v.toggle} aria-pressed={!v.playing}><I n={v.playing ? "pause" : "play"} />{v.playing ? "Pause voting" : "Resume voting"}<Kbd>Space</Kbd></button>}
        <button onClick={() => setHidden((h) => !h)} aria-pressed={hidden}><I n="eye" />{hidden ? "Reveal" : "Hide"}<Kbd>R</Kbd></button>
        <button onClick={() => setJoinBig((j) => !j)} aria-pressed={joinBig}><I n="qr" />Join<Kbd>J</Kbd></button>
        <button onClick={() => setWing((w) => !w)} aria-pressed={wing}>Console<Kbd>P</Kbd></button>
        <span className="div" />
        <span className="clock">{mm}</span>
      </div>
    </div>
  );
}

/* ---------------- phone ---------------- */

function Mobile() {
  const { question, options } = useEdited();
  const [sel, setSel] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const o = options.find((x) => x.id === sel);
  const order = useMemo(() => options, [options]);
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <div className="ph">
      <header className="ph-top">
        <Logo />
        <span className="ph-code">{JOIN_CODE}</span>
      </header>
      <div className="ph-prog" aria-label="Question 2 of 6"><span>Cloud &amp; AI Strategy 2027</span><span className="steps">{[1, 2, 3, 4, 5, 6].map((k) => <i key={k} className={k < 2 ? "done" : k === 2 ? "cur" : undefined} />)}</span></div>
      {!sent ? (
        <>
          <main className="ph-main">
            <p className="ph-kind"><I n="choice" s={14} />Choose one</p>
            <h1>{question}</h1>
            <div className="ph-list" role="radiogroup" aria-label="Answers" ref={listRef}>
              {order.map((x) => (
                <button key={x.id} role="radio" aria-checked={sel === x.id} onClick={() => setSel(x.id)}>
                  <span className="key">{x.letter}</span><span className="t">{x.label}</span><span className="radio" />
                </button>
              ))}
            </div>
          </main>
          <footer className="ph-foot"><button className="b primary block" disabled={!sel} onClick={() => setSent(true)}>Submit{o ? ` ${o.letter}` : ""}</button><p>You can change your answer until voting closes.</p></footer>
        </>
      ) : (
        <>
          <main className="ph-main ph-done">
            <div className="receipt">
              <p className="ok"><span className="tick"><I n="check" s={14} /></span>Response recorded</p>
              <div className="r-row"><span className="key">{o?.letter}</span><span className="t">{o?.label}</span></div>
              <dl className="facts"><dt>Question</dt><dd>2 of 6</dd><dt>Responses so far</dt><dd>127 of {PARTICIPANTS}</dd><dt>Results</dt><dd>On the main screen</dd></dl>
            </div>
            <button className="b block" onClick={() => setSent(false)}>Change response</button>
          </main>
          <footer className="ph-foot"><button className="b ghost block"><I n="qa" s={14} />Ask the speaker a question</button></footer>
        </>
      )}
    </div>
  );
}

function App() {
  const [screen, go] = useScreen();
  useEffect(() => { document.title = `Burburinho B · ${screen}`; }, [screen]);
  return (
    <>
      {screen === "workspace" && <Workspace go={go} />}
      {screen === "editor" && <Editor go={go} />}
      {screen === "live" && <Live go={go} />}
      {screen === "mobile" && <Mobile />}
      <ProtoNav concept="B · Precision Studio" screen={screen} go={go} />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
