// Projector (#live) and presenter console (#presenter). They share one session through store.ts,
// so opening the console in a second window drives the projector. Private things (notes, timers,
// results while hidden) only ever render in the console.
import { useEffect, useRef, useState } from "react";
import { T, L } from "./content.ts";
import { Slide, DECK, KIND_LABEL, type View } from "./slides.tsx";
import { Mark } from "./brand.tsx";
import { Icon, Kbd, Seg, useKeys } from "./ui.tsx";
import { useSession, elapsed, STILL, type Session } from "./store.ts";
import { arrival, useNow } from "./dots.ts";
import { loadDeck } from "./deck.ts";
import { go } from "./nav.ts";

const RESPONSE_RATE = 126 / 148;
const CLEAN = new URLSearchParams(location.search).has("clean");

export function useView(s: Session): View {
  const kind = DECK[s.slide]?.kind;
  const running = !STILL && s.frozenAt === null;
  const now = useNow(running, 90);
  const el = STILL ? Infinity : elapsed(s, now);
  const total = Math.round(s.audience * RESPONSE_RATE);
  const base = { audience: s.audience, hidden: s.hidden, chart: s.chart, joinBig: s.joinBig };
  if (kind === "welcome") return { ...base, n: 0, joined: STILL ? s.audience : Math.round(s.audience * arrival(el / 8000)), closed: false };
  if (kind === "quiz") {
    const timeLeft = STILL ? 0 : Math.max(0, Math.ceil(20 - el / 1000));
    return { ...base, n: STILL ? Infinity : Math.round(total * arrival(el / 15000)), joined: s.audience, closed: STILL || timeLeft === 0 || !s.voting, timeLeft };
  }
  return { ...base, n: STILL ? Infinity : Math.round(total * arrival(el / 9000)), joined: s.audience, closed: !s.voting };
}

function useControls() {
  const { s, set, go: goSlide } = useSession();
  const deck = loadDeck();
  const next = () => goSlide(Math.min(DECK.length - 1, s.slide + 1));
  const prev = () => goSlide(Math.max(0, s.slide - 1));
  const voting = () => set((c) => (c.voting ? { voting: false, frozenAt: Date.now() } : { voting: true, startedAt: c.startedAt + (Date.now() - (c.frozenAt ?? Date.now())), frozenAt: null }));
  const reveal = () => set((c) => ({ hidden: !c.hidden }));
  const chart = () => set((c) => ({ chart: c.chart === "dots" ? "bars" : "dots" }));
  const theme = () => set((c) => ({ theme: c.theme === "paper" ? "night" : "paper" }));
  const join = () => set((c) => ({ joinBig: !c.joinBig }));
  const replay = () => set({ startedAt: Date.now(), frozenAt: null, voting: true, roomAt: Date.now() });
  return { s, set, deck, next, prev, voting, reveal, chart, theme, join, replay, goSlide };
}

export function Live() {
  const c = useControls();
  const { s, deck } = c;
  const view = useView(s);
  const [dock, setDock] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = () => { setDock(true); if (timer.current) clearTimeout(timer.current); if (!STILL) timer.current = setTimeout(() => setDock(false), 3200); };
  useEffect(() => { wake(); return () => { if (timer.current) clearTimeout(timer.current); }; }, []);
  useKeys({
    ArrowRight: c.next, " ": c.next, PageDown: c.next, ArrowLeft: c.prev, PageUp: c.prev,
    h: c.reveal, b: c.chart, t: c.theme, j: c.join, v: c.voting, r: c.replay,
    p: () => open(`${location.pathname}${location.search}#presenter`, "burburinho-presenter", "width=1440,height=900"),
    f: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()),
    Escape: () => { if (s.joinBig) c.join(); },
  }, [s]);
  const kind = DECK[s.slide].kind;
  const hasVotes = kind === "choice" || kind === "quiz";
  return (
    <div className={`stage-wrap ${s.theme}`} onMouseMove={wake} onFocus={wake}>
      <div className="stage" aria-live="off">
        <Slide i={s.slide} theme={s.theme} view={view} choice={deck.choice} />
      </div>
      {!CLEAN && <div className={`dock${dock ? " on" : ""}`} role="toolbar" aria-label={L("Presenter controls", "Controles da apresentadora")}>
        <button onClick={c.prev} disabled={s.slide === 0} aria-label={L("Previous slide", "Slide anterior")}><Icon n="left" /></button>
        <span className="dk-n">{s.slide + 1} / {DECK.length}</span>
        <button onClick={c.next} disabled={s.slide === DECK.length - 1} aria-label={L("Next slide", "Próximo slide")}><Icon n="right" /></button>
        <span className="dk-sep" />
        {hasVotes && <button onClick={c.reveal} aria-pressed={!s.hidden}><Icon n={s.hidden ? "eye" : "eyeoff"} />{s.hidden ? L("Reveal results", "Revelar resultados") : L("Hide results", "Ocultar resultados")}<Kbd>H</Kbd></button>}
        {hasVotes && <button onClick={c.chart}><Icon n={s.chart === "dots" ? "chart" : "dots"} />{s.chart === "dots" ? L("Bars", "Barras") : L("Dots", "Pontos")}<Kbd>B</Kbd></button>}
        {hasVotes && <button onClick={c.voting}><Icon n={s.voting ? "stop" : "play"} size={12} />{s.voting ? L("Close voting", "Encerrar votação") : L("Reopen voting", "Reabrir votação")}<Kbd>V</Kbd></button>}
        <button onClick={c.join} aria-pressed={s.joinBig}><Icon n="qr" />{L("Join code", "Código")}<Kbd>J</Kbd></button>
        <button onClick={c.theme} aria-label={L("Switch stage theme", "Trocar tema do palco")}><Icon n={s.theme === "paper" ? "moon" : "sun"} /><Kbd>T</Kbd></button>
        <span className="dk-sep" />
        <button onClick={() => go("presenter")}><Icon n="keyboard" />{L("Console", "Console")}<Kbd>P</Kbd></button>
        <button onClick={() => go("editor")} aria-label={L("Leave presentation", "Sair da apresentação")}><Icon n="x" /></button>
      </div>}
    </div>
  );
}

const mmss = (ms: number) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export function Presenter() {
  const c = useControls();
  const { s, deck } = c;
  const view = useView(s);
  const now = useNow(!STILL, 1000);
  const kind = DECK[s.slide].kind;
  const hasVotes = kind === "choice" || kind === "quiz";
  const total = Math.round(s.audience * RESPONSE_RATE);
  const n = Math.min(view.n, total);
  const sessionMs = STILL ? (18 * 60 + 42) * 1000 : now - s.roomAt + 17 * 60e3;
  const slideMs = STILL ? 72e3 : now - s.startedAt;
  const notes = s.slide === 1 ? (deck.notes || T.notes) : L("No notes for this slide.", "Sem notas para este slide.");
  useKeys({ ArrowRight: c.next, " ": c.next, ArrowLeft: c.prev, h: c.reveal, b: c.chart, t: c.theme, j: c.join, v: c.voting, r: c.replay }, [s]);

  return (
    <div className="app pc">
      <header className="pc-bar">
        <Mark size={22} />
        <h1>{L("Presenter view", "Visão da apresentadora")}<span>{T.deck}</span></h1>
        <div className="pc-clock" aria-label={L("Session time", "Tempo de sessão")}><Icon n="timer" />{mmss(sessionMs)}</div>
        <button className="btn" onClick={() => open(`${location.pathname}${location.search.replace(/[?&]still/, "")}#live`, "burburinho-projector")}><Icon n="share" />{L("Open projector screen", "Abrir tela do projetor")}</button>
        <button className="btn danger" onClick={() => go("results")}>{L("End session", "Encerrar sessão")}</button>
      </header>

      <main className="pc-main">
        <section className="pc-now" aria-label={L("On the projector", "No projetor")}>
          <p className="pc-label">{L("On the projector", "No projetor")}{hasVotes && s.hidden && <span className="pc-badge"><Icon n="eyeoff" size={14} />{L("The room sees the hidden pool. You see the split.", "A sala vê só o total. Você vê a divisão.")}</span>}</p>
          <div className="pc-stage"><Slide i={s.slide} theme={s.theme} view={{ ...view, hidden: false, joinBig: false }} choice={deck.choice} showJoin={false} /></div>
          <div className="pc-controls" role="toolbar" aria-label={L("Slide controls", "Controles do slide")}>
            <button className="btn" onClick={c.prev} disabled={s.slide === 0}><Icon n="left" />{L("Previous", "Anterior")}</button>
            <button className="btn primary" onClick={c.next} disabled={s.slide === DECK.length - 1}>{L("Next", "Próximo")}<Icon n="right" /></button>
            {hasVotes && (
              <>
                <span className="pc-sep" />
                <button className={`btn${s.hidden ? " cobalt" : ""}`} onClick={c.reveal}><Icon n={s.hidden ? "eye" : "eyeoff"} />{s.hidden ? L("Reveal to the room", "Revelar para a sala") : L("Hide from the room", "Ocultar da sala")}</button>
                <button className="btn" onClick={c.voting}><Icon n={s.voting ? "stop" : "play"} size={12} />{s.voting ? L("Close voting", "Encerrar votação") : L("Reopen voting", "Reabrir votação")}</button>
                <Seg size="s" label={L("Chart", "Gráfico")} value={s.chart} onChange={(chart) => c.set({ chart })} options={[["dots", L("Dots", "Pontos")], ["bars", L("Bars", "Barras")]]} />
              </>
            )}
            <span className="pc-sep" />
            <Seg size="s" label={L("Stage", "Palco")} value={s.theme} onChange={(theme) => c.set({ theme })} options={[["paper", L("Paper", "Claro")], ["night", L("Night", "Noturno")]]} />
            <button className={`btn${s.joinBig ? " on" : ""}`} aria-pressed={s.joinBig} onClick={c.join}><Icon n="qr" />{L("Big join code", "Código grande")}</button>
          </div>
        </section>

        <aside className="pc-side">
          <dl className="pc-stats" aria-label={L("Room", "Sala")}>
            <div><dt>{L("People here", "Pessoas aqui")}</dt><dd>{s.audience.toLocaleString(L("en-US", "pt-BR"))}</dd></div>
            <div><dt>{L("Responses", "Respostas")}</dt><dd>{hasVotes ? n.toLocaleString(L("en-US", "pt-BR")) : "–"}{hasVotes && <small>{Math.round((n / s.audience) * 100)}%</small>}</dd></div>
            <div><dt>{L("This slide", "Neste slide")}</dt><dd>{mmss(slideMs)}</dd></div>
            <div><dt>{L("Voting", "Votação")}</dt><dd className={s.voting && hasVotes ? "open" : ""}>{hasVotes ? (view.closed ? L("Closed", "Encerrada") : L("Open", "Aberta")) : "–"}</dd></div>
          </dl>
          <section className="pc-next">
            <p className="pc-label">{L("Up next", "A seguir")}<span>{s.slide < DECK.length - 1 ? KIND_LABEL[DECK[s.slide + 1].kind] : L("End of presentation", "Fim da apresentação")}</span></p>
            {s.slide < DECK.length - 1 && <div className="pc-thumb"><Slide i={s.slide + 1} preview theme={s.theme} choice={deck.choice} /></div>}
          </section>
          <section className="pc-notes">
            <p className="pc-label">{L("Speaker notes", "Notas")}<span>{L("Not shown on the projector", "Não aparece no projetor")}</span></p>
            <p className="pc-note-text">{notes}</p>
          </section>
        </aside>

        <nav className="pc-strip" aria-label={L("All slides", "Todos os slides")}>
          {DECK.map((d, i) => (
            <button key={i} aria-current={i === s.slide ? "true" : undefined} onClick={() => c.goSlide(i)} aria-label={`${i + 1}. ${KIND_LABEL[d.kind]}`}>
              <span className="r-n">{i + 1}</span><span className="pc-mini"><Slide i={i} preview theme={s.theme} choice={deck.choice} /></span>
            </button>
          ))}
        </nav>
      </main>
      <footer className="statusbar"><span className="sb-keys"><Kbd>←</Kbd><Kbd>→</Kbd> {L("slides", "slides")} <Kbd>H</Kbd> {L("reveal or hide", "revelar ou ocultar")} <Kbd>V</Kbd> {L("voting", "votação")} <Kbd>B</Kbd> {L("dots or bars", "pontos ou barras")} <Kbd>J</Kbd> {L("join code", "código")}</span></footer>
    </div>
  );
}
