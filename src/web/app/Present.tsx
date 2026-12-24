// The presenter's window. Two views of one session:
// - the console: the stage with results only the presenter sees, controls, people, the next slide and the notes;
// - the stage (P, or F for full screen): exactly what the room sees, with a dock that hides. For presenting on one screen.
// Notes exist only in the console. F always goes to the stage, so notes never fill a screen the room is looking at.
import { slideName } from "./slide-words.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PresenterMsg, PresenterState, ServerMsg } from "../../shared/protocol.ts";
import { isInteractive, isQuiz } from "../../shared/slides.ts";
import type { Slide, ThemeId } from "../../shared/types.ts";
import { Symbol } from "@bb/components/brand.tsx";
import { Button, IconButton, Kbd } from "@bb/components/controls.tsx";
import { Banner, ErrorState, Loading } from "@bb/components/feedback.tsx";
import { Icon } from "@bb/components/icons.tsx";
import { StatusBar, Toolbar, ToolbarButton } from "@bb/components/navigation.tsx";
import { ConfirmDialog, Dialog, Menu, ToastRegion, useToasts, type MenuItem } from "@bb/components/overlays.tsx";
import { ConsoleStats, LiveStatus, SessionClock, SlideThumbnail, SpeakerNotes, Stage } from "@bb/components/presentation.tsx";
import { SlideView } from "../common/SlideView.tsx";
import { formatNumber, t, tn } from "../common/i18n.ts";
import { loadStageFonts, useBrowserTheme } from "../common/theme.ts";
import { useLive, useNow } from "../common/ws.ts";
import { navigate } from "./api.ts";
import { copyText, openProjector, projectorUrl } from "./links.ts";
import { RoomStage, useReactions } from "./RoomStage.tsx";
import { useJoinBase } from "./Share.tsx";

const TIMERS: Record<string, number> = { "1": 60, "2": 120, "3": 180, "4": 240, "5": 300, "8": 30, "9": 10 };
type Ask = "end" | "clear" | "new";

export function Present({ id }: { id: string }) {
  const params = () => new URLSearchParams(location.search);
  const [state, setState] = useState<PresenterState | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"console" | "stage">(() => (params().get("view") === "stage" ? "stage" : "console"));
  const [notes, setNotes] = useState(true), [help, setHelp] = useState(false), [ask, setAsk] = useState<Ask | null>(null);
  const [floats, addFloat] = useReactions(), { toasts, push, dismiss } = useToasts(5000);
  const arrived = useRef(false), byFull = useRef(false);
  const { status, send } = useLive({ t: "hello-presenter", presentationId: id }, (m: ServerMsg) => {
    if (m.t === "presenter-state") { setState(m); if (!arrived.current) { arrived.current = true; arrive(m); } }
    if (m.t === "reaction") addFloat(m.emoji);
    if (m.t === "error") setError(m.error);
  }, { watch: true });
  /** The address may ask for a slide ("Present from this slide") or for the start. Once: a reload stays where the session is. */
  const arrive = (m: PresenterState) => {
    const q = params(), slide = q.get("slide"), l = m.live;
    if (!l.ended) {
      if (slide !== null && (l.opening || Number(slide) !== l.slideIndex)) send({ t: "goto", index: Number(slide) });
      if (q.get("from") === "start" && !l.opening) send({ t: "opening", on: true });
    }
    q.delete("slide"); q.delete("from"); history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : ""));
  };
  /** Nothing is queued while the connection is down: a key pressed twice in doubt must not skip a slide later. */
  const online = status === "open", tell = (m: PresenterMsg) => { if (online) send(m); };
  const base = useJoinBase(), live = state?.live, p = state?.presentation;
  const slide = live && !live.opening && !live.ended ? p?.slides[live.slideIndex] : undefined;
  const stage = view === "stage";
  useEffect(loadStageFonts, []);
  useBrowserTheme(stage ? p?.theme : undefined);

  const full = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (!stage) { byFull.current = true; setView("stage"); }
    document.documentElement.requestFullscreen().catch(() => {});
  };
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement && byFull.current) { byFull.current = false; setView("console"); } };
    document.addEventListener("fullscreenchange", left);
    return () => document.removeEventListener("fullscreenchange", left);
  }, []);

  // What can be done now, in one place: buttons and keys always agree.
  const hides = !!slide && isInteractive(slide) && !isQuiz(slide);
  /** A quiz takes answers only while its question is open. */
  const votes = !!slide && isInteractive(slide) && (!isQuiz(slide) || live?.quiz?.phase === "question");
  const act = {
    next: () => tell({ t: "next" }), prev: () => tell({ t: "prev" }),
    results: () => { if (live && hides) tell({ t: "set", showResults: !live.showResults }); },
    voting: () => { if (live && votes) tell({ t: "set", responding: !live.responding }); },
    join: () => { if (live && !live.ended) tell({ t: "set", joinLarge: !live.joinLarge }); },
    compact: () => { if (live && !live.ended) tell({ t: "set", showJoin: !live.showJoin }); },
    timer: (seconds: number | null) => { if (live && !live.ended) tell({ t: "countdown", seconds }); },
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, k = e.key;
      if (!state || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || document.querySelector("dialog[open], [role=menu]")) return;
      if ((k === " " || k === "Enter") && el.closest("button, a")) return; // the focused control acts, not the slide
      if (k === "ArrowRight" || k === " " || k === "PageDown") act.next();
      else if (k === "ArrowLeft" || k === "PageUp") act.prev();
      else if (k === "Escape") { if (state.live.joinLarge) act.join(); else if (stage) setView("console"); else navigate(`/app/p/${id}/edit`); }
      else if (k === "f") full();
      else if (k === "p") setView(stage ? "console" : "stage");
      else if (k === "h") act.results();
      else if (k === "c" || k === "v") act.voting();
      else if (k === "j") act.join();
      else if (k === "i") act.compact();
      else if (k === "n") { if (stage) { setView("console"); setNotes(true); } else setNotes((v) => !v); }
      else if (k === "?") setHelp(true);
      else if (k in TIMERS) act.timer(TIMERS[k]);
      else if (k === "0") act.timer(null);
      else if (k === "Enter" && slide?.type === "qa") {
        const top = state.results && "questions" in state.results ? state.results.questions.find((q) => !q.answered) : null;
        if (top) tell({ t: "qa-answered", responseId: top.id, answered: true });
      } else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const home = <Button onClick={() => navigate("/app")}>{t("pc.home")}</Button>;
  if (status === "ended") return <div className="bb-root pc-alone"><ErrorState title={t("pc.gone")} body="" action={home} /></div>;
  if (error && !state) return <div className="bb-root pc-alone"><ErrorState title={t("ed.failed")} body={t("ed.failedBody")} action={home} /></div>;
  if (!state || !p || !live) return <div className="bb-root pc-alone"><Loading label={t("pc.loading")} /></div>;

  const quiz = slide && isQuiz(slide) ? live.quiz : null, last = !live.opening && live.slideIndex >= p.slides.length - 1;
  const nextLabel = live.opening ? t("pc.begin") : quiz?.phase === "lobby" ? t("pc.quizStart") : quiz && quiz.phase !== "reveal" ? t("pc.quizReveal") : last ? t("pc.last") : t("pc.next");
  const canNext = online && !live.ended && (live.opening || !last || (!!quiz && quiz.phase !== "reveal"));
  const join = { base, code: p.code, slug: p.slug };
  const toProjector = async () => { if (!(await openProjector(id))) push({ tone: "error", text: t("projector.failed") }); };
  const copyProjector = () => projectorUrl(id).then(copyText).then((ok) => push({ text: t(ok ? "projector.copied" : "projector.failed") }), () => push({ tone: "error", text: t("projector.failed") }));
  const tight = <span className="pc-tight" role="note" title={t(live.showJoin ? "present.tight.qr" : "present.tight.text")}><Icon name="alert" size={14} />{t("present.tight")}</span>;
  const room = (privately: boolean) => <RoomStage theme={p.theme} title={p.title} slide={slide ?? null} live={live} counts={state.counts} results={state.results} join={join} floats={floats} privately={privately} />;
  const dialogs = <>
    <Shortcuts open={help} onClose={() => setHelp(false)} />
    {ask === "end" && <ConfirmDialog open onClose={() => setAsk(null)} onConfirm={() => tell({ t: "end", on: true })} title={t("pc.endask")} description={t("pc.endbody")} confirm={t("pc.enddo")} cancel={t("pc.no")} tone="danger" />}
    {ask === "clear" && <ConfirmDialog open onClose={() => setAsk(null)} onConfirm={() => tell({ t: "clear-slide" })} title={t("pc.clearask")} description={t("pc.clearbody", { n: tn("pc.people.n", state.counts.responded) })} confirm={t("pc.cleardo")} cancel={t("pc.no")} tone="danger" />}
    {ask === "new" && <ConfirmDialog open onClose={() => setAsk(null)} onConfirm={() => tell({ t: "new-session" })} title={t("pc.newask")} description={t("pc.newbody")} confirm={t("pc.newdo")} cancel={t("pc.no")} />}
    <ToastRegion toasts={toasts} dismiss={dismiss} closeLabel={t("say.close")} regionLabel={t("say.region")} />
  </>;

  if (stage) return (
    <div className="pc-full">
      {room(false)}
      <Dock>
        <ToolbarButton icon="left" label={t("pc.prev")} kbd="←" showLabel={false} onClick={act.prev} disabled={!online || live.opening || live.ended} />
        <span className="pc-pos">{live.opening || live.ended ? "–" : live.slideIndex + 1} / {p.slides.length}</span>
        <ToolbarButton icon="right" label={nextLabel} kbd="→" showLabel={false} onClick={act.next} disabled={!canNext} />
        <i className="bb-toolbar-sep" />
        {hides && <ToolbarButton icon={live.showResults ? "eyeoff" : "eye"} label={t(live.showResults ? "pc.hide" : "pc.reveal")} kbd="H" onClick={act.results} disabled={!online} />}
        {votes && <ToolbarButton icon={live.responding ? "stop" : "play"} label={t(live.responding ? "pc.close" : "pc.open")} kbd="C" onClick={act.voting} disabled={!online} />}
        {!live.ended && <ToolbarButton icon="qr" label={t(live.joinLarge ? "pc.joinOff" : "pc.join")} kbd="J" pressed={live.joinLarge} onClick={act.join} disabled={!online} />}
        <i className="bb-toolbar-sep" />
        <ToolbarButton icon="notes" label={t("dock.console")} kbd="P" onClick={() => setView("console")} />
        {!online && <LiveStatus state="reconnecting" labels={STATUS()} />}
        {tight}
      </Dock>
      {dialogs}
    </div>
  );

  const more: MenuItem[] = [
    { id: "compact", label: t(live.showJoin ? "pc.compact.off" : "pc.compact.on"), icon: "qr", kbd: "I", onSelect: act.compact, disabled: !online },
    { id: "opening", label: t("pc.opening"), icon: "welcome", onSelect: () => tell({ t: "opening", on: true }), disabled: !online || live.opening || live.ended },
    "separator",
    { id: "stage", label: t("pc.stageView"), icon: "expand", kbd: "P", onSelect: () => setView("stage") },
    { id: "copy", label: t("projector.copy"), icon: "copy", onSelect: copyProjector },
    { id: "phone", label: t("pc.phone"), icon: "phone", onSelect: () => window.open(`${base}/${p.slug}`, "_blank") },
    { id: "keys", label: t("pc.keys"), icon: "keyboard", kbd: "?", onSelect: () => setHelp(true) },
    { id: "exit", label: t("pc.exit"), icon: "edit", kbd: "Esc", onSelect: () => navigate(`/app/p/${id}/edit`) },
    "separator",
    { id: "new", label: t("pc.new"), icon: "reset", onSelect: () => setAsk("new"), disabled: !online },
    { id: "clear", label: t("pc.clear"), icon: "trash", danger: true, onSelect: () => setAsk("clear"), disabled: !online || !slide || !state.counts.responded },
  ];
  const at = live.ended ? -1 : live.opening ? 0 : live.slideIndex + 1, next = live.ended ? undefined : p.slides[at];
  return (
    <div className="bb-root pc">
      <header className="pc-bar">
        <a className="pc-home" href="/app" aria-label={t("pc.home")} title={t("pc.home")} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate("/app"); }}><Symbol size={24} /></a>
        <h1>{t("pc.title")}<span>{p.title || t("ed.untitled")}</span></h1>
        {!online && <LiveStatus state="reconnecting" labels={STATUS()} />}
        {state.startedAt && !live.ended && <Clock since={state.startedAt} />}
        <Button icon="share" onClick={toProjector}>{t("projector.open")}</Button>
        {!live.ended && <Button className="pc-endbtn" onClick={() => setAsk("end")} disabled={!online}>{t("pc.end")}</Button>}
      </header>

      <main className="pc-main" onMouseDown={keepKeys}>
        <section className="pc-now" aria-label={t("pc.main")}>
          {online ? <Say live={live} slide={slide} tight={tight} /> : <Banner tone="warning" title={t("pc.lost")} />}
          <div className={`pc-stage${hides && !live.showResults ? " is-private" : ""}`}><div>{room(true)}</div></div>
          {live.ended ? (
            <div className="pc-controls is-ended" role="group" aria-label={t("pc.controls")}>
              <Button variant="primary" size="l" onClick={() => tell({ t: "new-session" })} disabled={!online}>{t("pc.new")}</Button>
              <Button size="l" onClick={() => navigate(`/app/p/${id}/results`)}>{t("pc.results")}</Button>
              <Button size="l" variant="ghost" onClick={() => tell({ t: "end", on: false })} disabled={!online}>{t("pc.resume")}</Button>
            </div>
          ) : (
            <div className="pc-controls" role="group" aria-label={t("pc.controls")}>
              <IconButton icon="left" size="l" variant="secondary" label={`${t("pc.prev")} (←)`} onClick={act.prev} disabled={!online || live.opening} />
              <Button className="pc-next" variant="primary" size="l" iconAfter="right" onClick={act.next} disabled={!canNext}>{nextLabel}</Button>
              <i className="pc-sep" />
              {hides && <Button size="l" className={live.showResults ? "" : "pc-reveal"} icon={live.showResults ? "eyeoff" : "eye"} kbd="H" onClick={act.results} disabled={!online}>{t(live.showResults ? "pc.hide" : "pc.reveal")}</Button>}
              {votes && <Button size="l" icon={live.responding ? "stop" : "play"} kbd="C" onClick={act.voting} disabled={!online}>{t(live.responding ? "pc.close" : "pc.open")}</Button>}
              <Button size="l" icon="qr" kbd="J" aria-pressed={live.joinLarge} className={live.joinLarge ? "pc-on" : ""} onClick={act.join} disabled={!online}>{t(live.joinLarge ? "pc.joinOff" : "pc.join")}</Button>
              <Timer endsAt={live.countdownEndsAt} set={act.timer} disabled={!online} />
              <Menu label={t("pc.more")} items={more} align="end" trigger={(x) => <IconButton {...x} icon="more" size="l" variant="secondary" label={t("pc.more")} />} />
            </div>
          )}
        </section>

        <aside className="pc-side">
          <SlideStats key={`${state.startedAt}${live.slideIndex}${live.opening}`} state={state} slide={slide} />
          {!live.ended && <section className="pc-upnext">
            <h2>{t("pc.upnext")}{next && <span>{t(`type.${next.type}`)}</span>}</h2>
            {next ? <div className="pc-thumb" aria-label={slideName(next)} role="img"><Still slide={next} theme={p.theme} /></div> : <p>{t("pc.nothing")}</p>}
          </section>}
          <Answer slide={slide} />
          {notes ? <SpeakerNotes title={t("pc.notes")} privacy={t("pc.notes.private")}>{slide?.notes ? slide.notes.split("\n").map((l, i) => <p key={i}>{l}</p>) : <p className="pc-none">{t("pc.notes.none")}</p>}</SpeakerNotes> : <p className="pc-none">{t("pc.notes.hidden")}</p>}
        </aside>

        {!live.ended && <nav className="pc-strip" aria-label={t("pc.slides")}><Strip slides={p.slides} theme={p.theme} at={live.opening ? -1 : live.slideIndex} go={(index) => tell({ t: "goto", index })} /></nav>}
      </main>
      <StatusBar>
        <span className="pc-keys">{([["←→", "pk.s.slides"], ["H", "pk.s.results"], ["C", "pk.s.voting"], ["J", "pk.s.join"], ["P", "pk.s.stage"], ["?", "pk.s.keys"]] as const).map(([k, l]) => <span key={k}>{[...k].map((x) => <Kbd key={x}>{x}</Kbd>)} {t(l)}</span>)}</span>
        <span>{live.opening || live.ended ? "" : t("pc.slide", { n: live.slideIndex + 1, m: p.slides.length })}</span>
      </StatusBar>
      {dialogs}
    </div>
  );
}

const STATUS = () => ({ live: t("pc.status.live"), reconnecting: t("pc.status.off"), offline: t("pc.status.off"), ended: t("pc.say.ended"), idle: "" });
/** A click must not take the keyboard: after clicking a control, Space still means the next slide. Tab still reaches everything. */
const keepKeys = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest("button")) e.preventDefault(); };

/** What the room can do and see now, in words: the first thing to read when looking up. */
function Say({ live, slide, tight }: { live: PresenterState["live"]; slide?: Slide; tight: React.ReactNode }) {
  const quiz = slide && isQuiz(slide) ? live.quiz?.phase ?? "lobby" : null;
  const [voting, seen]: [React.ReactNode, React.ReactNode] = live.ended ? [<b key="a">{t("pc.say.ended")}</b>, t("pc.say.ended.b")]
    : live.opening ? [<b key="a"><Icon name="people" />{t("pc.say.opening")}</b>, t("pc.say.opening.b")]
    : !slide || !isInteractive(slide) ? [<b key="a">{t("pc.say.none")}</b>, null]
    : quiz && quiz !== "question" ? [<b key="a">{t(`pc.say.${quiz}`)}</b>, quiz === "lobby" ? t("pc.say.lobby.b") : null]
    : [live.responding ? <b key="a" className="is-open"><i />{t(quiz ? "pc.say.question" : "pc.say.open")}</b> : <b key="a" className="is-closed"><Icon name="lock" />{t("pc.say.closed")}</b>,
       quiz ? <><Icon name="eyeoff" />{t("pc.say.question.b")}</> : live.showResults ? <><Icon name="eye" />{t("pc.say.shown")}</> : <strong><Icon name="eyeoff" />{t("pc.say.hidden")}</strong>];
  return <p className="pc-say" role="status">{voting}{seen && <span>{seen}</span>}{live.joinLarge && !live.ended && <strong><Icon name="qr" />{t("pc.say.join")}</strong>}{tight}</p>;
}

const Clock = ({ since }: { since: number }) => <SessionClock ms={useNow(1000) - since} label={t("pc.clock")} />;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Mounted anew for every slide, so its clock starts with the slide. */
function SlideStats({ state: { live, counts }, slide }: { state: PresenterState; slide?: Slide }) {
  const [since] = useState(Date.now), now = useNow(1000), asks = !!slide && isInteractive(slide), of = Math.max(counts.participants, counts.responded);
  const open = asks && live.responding && (!isQuiz(slide!) || live.quiz?.phase === "question");
  return <ConsoleStats items={[
    { label: t("pc.people"), value: formatNumber(counts.participants) },
    { label: t("pc.responses"), value: asks ? formatNumber(counts.responded) : "–", sub: asks && of ? `${Math.round((counts.responded / of) * 100)}%` : undefined },
    { label: t("pc.time"), value: slide ? mmss(Math.max(0, Math.floor((now - since) / 1000))) : "–" },
    { label: t("pc.voting"), value: asks ? t(open ? "pc.voting.open" : "pc.voting.closed") : "–", tone: open ? "live" : undefined },
  ]} />;
}

/** The right answer of a quiz, or the target of a guess: for the presenter only, before the room knows it. */
function Answer({ slide }: { slide?: Slide }) {
  const c = slide?.config as any;
  const text = slide?.type === "quiz_choice" ? c.options.find((o: any) => o.id === c.correctId)?.label : slide?.type === "quiz_text" ? c.answers.filter(Boolean).join(", ") : slide?.type === "guess_number" && c.correct !== null ? t("pc.answer.guess", { n: c.correct }) : "";
  if (!text) return null;
  return <p className="pc-answer"><b>{t("pc.answer")}</b> {text}</p>;
}

function Timer({ endsAt, set, disabled }: { endsAt: number | null; set: (s: number | null) => void; disabled: boolean }) {
  const now = useNow(250), left = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : null;
  const items: MenuItem[] = [...(left === null ? [] : [{ id: "0", label: t("pc.timer.stop"), icon: "x" as const, kbd: "0", onSelect: () => set(null) }, "separator" as const]),
    ...["9", "8", "1", "2", "3", "4", "5"].map((k) => ({ id: k, label: TIMERS[k] < 60 ? t("pc.seconds", { n: TIMERS[k] }) : tn("pc.minutes", TIMERS[k] / 60), kbd: k, onSelect: () => set(TIMERS[k]) }))];
  return <Menu label={t("pc.timer")} items={items} trigger={(x) => <Button {...x} size="l" icon="timer" disabled={disabled} aria-label={left === null ? t("pc.timer") : undefined} title={t("pc.timer")} className={`pc-timer${left === null ? "" : " pc-on"}`}>{left === null ? t("pc.timer") : mmss(left)}</Button>} />;
}

/** A slide without answers. Nothing here is invented: no sample results next to real ones. */
const Still = ({ slide, theme }: { slide: Slide; theme: ThemeId }) => <Stage theme={theme}><SlideView slide={slide as any} agg={null} /></Stage>;

function Strip({ slides, theme, at, go }: { slides: Slide[]; theme: ThemeId; at: number; go: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null), last = useRef(go); last.current = go;
  useEffect(() => { const b = box.current, e = b?.querySelector<HTMLElement>(".is-current"); if (b && e) b.scrollLeft = e.offsetLeft - b.clientWidth / 2 + e.offsetWidth / 2; }, [at]);
  const pictures = useMemo(() => slides.map((s) => <SlideView key={s.id} slide={s as any} agg={null} />), [slides]);
  return <div ref={box}>{slides.map((s, i) => <SlideThumbnail key={s.id} index={i} label={slideName(s)} current={i === at} theme={theme} onSelect={() => last.current(i)}>{pictures[i]}</SlideThumbnail>)}</div>;
}

/** The stage's controls, also on the projector. They leave three seconds after the last movement, unless one has the focus or a menu is open. */
export function Dock({ children }: { children: React.ReactNode }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let id = setTimeout(() => setOn(false), 3000);
    const wake = () => { setOn(true); clearTimeout(id); id = setTimeout(() => setOn(false), 3000); };
    addEventListener("pointermove", wake); addEventListener("focusin", wake);
    return () => { clearTimeout(id); removeEventListener("pointermove", wake); removeEventListener("focusin", wake); };
  }, []);
  return <div className={`pc-dock${on ? " is-on" : ""}`} onMouseDown={keepKeys}><Toolbar label={t("dock.label")} tone="dark">{children}</Toolbar></div>;
}

function Shortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const keys: [string[], string][] = [[["→", t("key.space")], t("pk.next")], [["←"], t("pk.prev")], [["H"], t("pk.h")], [["C"], t("pk.c")], [["J"], t("pk.j")], [["I"], t("pk.i")], [["1", "–", "5"], t("pk.min")], [["8", "9"], t("pk.sec")], [["0"], t("pk.zero")],
    [["Enter"], t("pk.enter")], [["N"], t("pk.n")], [["P"], t("pk.p")], [["F"], t("pk.f")], [["Esc"], t("pk.esc")], [["?"], t("pk.help")]];
  return <Dialog open={open} onClose={onClose} title={t("pc.keys")} size="l" actions={<Button onClick={onClose}>{t("key.close")}</Button>}><dl className="pc-keylist">{keys.map(([k, l]) => <div key={l}><dt>{k.map((x) => (x === "–" ? x : <Kbd key={x}>{x}</Kbd>))}</dt><dd>{l}</dd></div>)}</dl></Dialog>;
}
