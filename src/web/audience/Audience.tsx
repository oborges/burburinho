// The participant's page: one presentation, followed live. This file owns the connection, the answers on their way and
// what the person is told about them; inputs.tsx and quiz.tsx own how each kind of question is answered.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmationCrowd, ConnectionBanner, PhoneCrowd, PhoneShell } from "@bb/components/audience.tsx";
import { Reactions, VoteList } from "@bb/components/audience-inputs.tsx";
import { Logo, Wordmark } from "@bb/components/brand.tsx";
import { Button } from "@bb/components/controls.tsx";
import { unitFor } from "@bb/components/dots.ts";
import { Banner, ErrorState, Loading } from "@bb/components/feedback.tsx";
import { CLOSE, type AckCode, type AudienceMsg, type AudienceState, type ServerMsg } from "../../shared/protocol.ts";
import { slideTitle, UNTITLED, uid } from "../../shared/slides.ts";
import { QUIZ_COUNTDOWN_MS, REACTIONS } from "../../shared/types.ts";
import { formatNumber } from "../common/i18n-core.ts";
import { useBrowserTheme } from "../common/theme.ts";
import { useLive } from "../common/ws.ts";
import { ChoiceInput, GridAsk, GuessInput, PinAsk, PointsAsk, Question, RankingInput, ScalesInput, SentWords, TextInput, WordInput, WordsInput, type Ask, type Sending } from "./inputs.tsx";
import { answersTo, clockAhead, messageOf, put, read, reconcile, settle, type Box } from "./outbox.ts";
import { NameForm, QuizAsk, Standing } from "./quiz.tsx";
import { store } from "./store.ts";
import { t, tn } from "./strings.ts";
import * as ballot from "./votes.ts";

const SLOW_MS = 6000, BLIP_MS = 700, HOLD_MS = 800, BACK_MS = 2500;
/** Something the person must know that is not on the slide. Tied to the slide it appeared on; it leaves with it. */
type Notice = { kind: "new" | "cleared" | "changed" | "refused" | "outdated" | "moved" | "closed" | "time" | "ended" | "invalid" | "late" | "vote"; q?: string; /** Why a vote was not counted. */ why?: AckCode; on: string | null };

function deviceId() {
  const id = store.get("local", "burburinho-device") ?? uid(24);
  store.set("local", "burburinho-device", id); return id;
}

export function Audience({ slug, onLeave }: { slug: string; onLeave: () => void }) {
  const keep = `burburinho-answers:${slug}`, [device] = useState(deviceId);
  const [s, setS] = useState<AudienceState | null>(null);
  const [box, setBoxState] = useState<Box>(() => read(store.get("session", keep))), boxNow = useRef(box);
  const setBox = (b: Box) => { if (b === boxNow.current) return; boxNow.current = b; setBoxState(b); store.set("session", keep, JSON.stringify(b)); };
  const [votes, setVotesState] = useState(() => ballot.read(store.get("session", `${keep}:votes`), uid(12))), votesNow = useRef(votes);
  const setVotes = (v: ballot.Votes) => { votesNow.current = v; setVotesState(v); store.set("session", `${keep}:votes`, JSON.stringify(v)); };
  const last = useRef<AudienceState | null>(null), fresh = useRef(false), newSession = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null), [failed, setFailed] = useState<string[]>([]), [slow, setSlow] = useState(false), [held, setHeld] = useState(false), [ahead, setAhead] = useState(0);
  const [seat, setSeat] = useState(() => Number(store.get("session", `${keep}:seat`) ?? -1)), seatNow = useRef(seat);

  const { status, send, reconnect } = useLive({ t: "hello-audience", slug, deviceId: device }, (m: ServerMsg) => {
    if (m.t === "audience-state") follow(m);
    if (m.t === "ack") {
      const { box: next, outcome } = settle(boxNow.current, m); setBox(next);
      if (!outcome) return;
      const { entry, code } = outcome, now = last.current, on = now?.slide?.id ?? null;
      if (code === null) { if (entry.slideId !== on || (entry.revision !== now?.revision && !now?.mine.some((x) => x.id === entry.id))) setNotice({ kind: "late", q: entry.question, on }); }
      else if (code === "failed") setFailed((f) => [...f, entry.id]);
      else setNotice({ kind: code === "changed" ? "refused" : code === "opening" ? "moved" : code, q: entry.question, on });
    }
    if (m.t === "vote") {
      const left = ballot.settled(votesNow.current, m); if (!left) return;
      setVotes(left);
      // The next state message says the same; until it comes, the server's reply stands.
      const now = last.current; if (now) { last.current = { ...now, votes: [...now.votes.filter((id) => id !== m.responseId), ...(m.on ? [m.responseId] : [])] }; setS(last.current); }
      if (!m.ok) setNotice({ kind: "vote", why: m.code, on: now?.slide?.id ?? null });
    }
  }, { onDrop: (code) => { fresh.current = false; if (code === CLOSE.newSession) newSession.current = true; } });

  function follow(m: AudienceState) {
    const was = last.current; last.current = m;
    const q = m.live.quiz, before = was?.live.quiz;
    setAhead((x) => clockAhead(x, q, Date.now(), !!was && !!q && (before?.phase !== q.phase || before.slideId !== q.slideId), QUIZ_COUNTDOWN_MS));
    const b = reconcile(boxNow.current, m.mine); setBox(b);
    if (seatNow.current < 0 || newSession.current) { seatNow.current = Math.max(0, m.counts.participants - 1); setSeat(seatNow.current); store.set("session", `${keep}:seat`, String(seatNow.current)); }

    const on = m.slide?.id ?? null, same = !!was?.slide && was.slide.id === on;
    if (newSession.current) { newSession.current = false; setVotes({ ...votesNow.current, waiting: [] }); setNotice({ kind: "new", on }); }
    else if (same && was.revision !== m.revision) {
      const had = answersTo(b, { slideId: on!, revision: was.revision, mine: was.mine }).length, has = answersTo(b, { slideId: on!, revision: m.revision, mine: m.mine }).length;
      if (had && !has) setNotice({ kind: "cleared", on });
      else if (!has || takesMore(m)) { setNotice((n) => (n?.kind === "refused" && n.on === on ? n : { kind: "changed", on })); setHeld(true); }
    } else setNotice((n) => (n && n.on !== on ? null : n));
    setS(m);

    // Back in touch: everything unconfirmed goes out again exactly as it was given. The server decides whether it still counts.
    if (!fresh.current) { fresh.current = true; setFailed([]); for (const e of b.waiting) send(messageOf(e)); for (const w of votesNow.current.waiting) send(ballot.messageOf(votesNow.current, w)); }
  }

  useBrowserTheme(s?.theme);
  useEffect(() => { if (s) document.title = `${s.title || "Burburinho"}`; }, [s?.title]);
  // A tap meant for the question as it was must not land on the new one.
  useEffect(() => { if (!held) return; const id = setTimeout(() => setHeld(false), HOLD_MS); return () => clearTimeout(id); }, [held, s?.revision]);
  const online = status === "open";
  // A vote without a reply: the connection may only look open. A new one sends it again, each time after a longer wait.
  const lateVote = useRef(0);
  useEffect(() => { if (!votes.waiting.length) lateVote.current = 0; else if (online) { const id = setTimeout(() => { lateVote.current++; reconnect(); }, SLOW_MS * 2 ** Math.min(lateVote.current, 3)); return () => clearTimeout(id); } }, [online, votes.waiting]);
  useEffect(() => { setSlow(false); if (!online || !box.waiting.length) return; const id = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(id); }, [online, box.waiting]);

  if (status === "ended") return <Gone onLeave={onLeave} />;
  if (!s) return <Connecting retry={reconnect} />;

  const here = s.slide ? box.waiting.filter((e) => e.slideId === s.slide!.id) : [];
  const sending: Sending = !here.length ? "idle" : !online ? "waiting" : here.some((e) => failed.includes(e.id)) ? "failed" : slow ? "slow" : "sending";
  const ask: Ask = {
    s, sending, closed: !s.live.responding, held, onWay: here.map((e) => e.said),
    given: s.slide ? answersTo(box, { slideId: s.slide.id, revision: s.revision, mine: s.mine }) : [],
    retry: () => { if (sending === "failed") { setFailed([]); setSlow(false); for (const e of here) send(messageOf(e)); } else reconnect(); },
    send: (payload, said) => {
      const slide = s.slide, revision = s.revision; if (!slide || !revision) return false;
      // Two taps can come before the screen changes. The first is the answer, as the server would decide too.
      if (!takesMore(s) && boxNow.current.waiting.some((x) => x.slideId === slide.id && x.revision === revision)) return false;
      const e = { id: uid(20), slideId: slide.id, revision, payload, said, question: slideTitle(slide) === UNTITLED ? t("noTitle") : slideTitle(slide) };
      setBox(put(boxNow.current, e)); setNotice(null);
      if (fresh.current) send(messageOf(e)); // otherwise it goes out with the next state message
      return true;
    },
  };
  return <Screen s={s} ask={ask} seat={seat} ahead={ahead} online={online} say={send} notice={notice} onDismiss={() => setNotice(null)} onLeave={onLeave}
    waiting={votes.waiting} onVote={(id) => { const { votes: next, wish } = ballot.tapped(votesNow.current, id, !!last.current?.votes.includes(id)); setVotes(next); if (fresh.current) send(ballot.messageOf(next, wish)); }}
    banner={<Connection online={online} net={status !== "offline"} kept={box.waiting.length ? "conn.kept" : votes.waiting.length ? "conn.keptVote" : "conn.body"} retry={reconnect} />} />;
}

const takesMore = (s: AudienceState) => s.slide?.type === "qa" || s.slide?.type === "word_cloud" || (s.slide?.type === "open_ended" && s.slide.config.multiple);

/**
 * The same screen inside the editor (a same-origin frame at /?preview). The editor sends the message the server would
 * send a phone; answering here only shows what happens next. Nothing reaches the server.
 */
export function AudiencePreview() {
  const [s, setS] = useState<AudienceState | null>(null), [given, setGiven] = useState<{ id: string; said: string[] }[]>([]), [me, setMe] = useState<AudienceState["me"] | null>(null);
  useEffect(() => {
    if (parent === window) return;
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.source === parent && e.data?.t === "audience-state") { setS(e.data); if (!e.data.keep) setGiven([]); } };
    addEventListener("message", on); parent.postMessage({ t: "preview-ready" }, location.origin);
    return () => removeEventListener("message", on);
  }, []);
  if (!s) return <PhoneShell>{null}</PhoneShell>;
  const mine = given.map((g) => ({ id: g.id, elapsedMs: 3200 })), seen = { ...s, me: me ?? s.me, mine, counts: { participants: 1, responded: Math.min(1, given.length) } };
  const ask: Ask = { s: seen, sending: "idle", closed: false, held: false, onWay: [], given, retry: () => {}, send: (_, said) => { setGiven((g) => [...g, { id: `try${g.length}`, said }]); return true; } };
  return <Screen s={seen} ask={ask} seat={0} ahead={0} online preview say={(m) => { if (m.t === "profile") setMe({ name: m.name, avatar: m.avatar }); return true; }} />;
}

// ---------- before there is a presentation ----------

function Connecting({ retry }: { retry: () => void }) {
  const [long, setLong] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLong(true), 5000); return () => clearTimeout(id); }, []);
  return <PhoneShell><div className="bb-phone-wait" style={{ alignContent: "center", justifyItems: "center", textAlign: "center" }}><Loading label={t("load.title")} />{long && <><p>{t("load.slow")}</p><Button size="touch" onClick={retry}>{t("retry")}</Button></>}</div></PhoneShell>;
}
const Gone = ({ onLeave }: { onLeave: () => void }) => <PhoneShell><div style={{ padding: "32px 20px 0" }}><Logo size={24} /></div><ErrorState main title={t("gone.title")} body={t("gone.body")} action={<Button variant="primary" size="touch" onClick={onLeave}>{t("gone.action")}</Button>} /></PhoneShell>;

// ---------- connection ----------

/** Nothing for a short blip. Then what is happening, what becomes of an answer on its way, and a way to hurry. */
function Connection({ online, net, kept, retry }: { online: boolean; net: boolean; kept: "conn.kept" | "conn.keptVote" | "conn.body"; retry: () => void }) {
  const [state, setState] = useState<"fine" | "lost" | "back">("fine");
  useEffect(() => {
    if (!online) { const id = setTimeout(() => setState("lost"), BLIP_MS); return () => clearTimeout(id); }
    setState((x) => (x === "lost" ? "back" : x)); const id = setTimeout(() => setState("fine"), BACK_MS); return () => clearTimeout(id);
  }, [online]);
  if (state === "fine") return null;
  if (state === "back") return <ConnectionBanner state="restored" title={t("conn.back")} />;
  return <ConnectionBanner state={net ? "reconnecting" : "offline"} title={t(net ? "conn.lost" : "conn.offline")} body={t(kept)} retry={t("conn.now")} onRetry={retry} />;
}

/** Enough of a question to recognise it. The question itself is never shortened. */
const short = (q: string) => (q.length <= 90 ? q : `${q.slice(0, 90).replace(/\s+\S*$/, "")}…`);

function Told({ n, text, onDismiss }: { n: Notice; /** A text the person was writing is still in the field. */ text: boolean; onDismiss: () => void }) {
  const q = short(n.q ?? ""), lost = (body: string) => <Banner tone="warning" title={t("lost.title")} onDismiss={onDismiss} dismissLabel={t("dismiss")}>{body}</Banner>;
  switch (n.kind) {
    case "new": return <Banner title={t("new.title")} onDismiss={onDismiss} dismissLabel={t("dismiss")}>{t("new.body")}</Banner>;
    case "late": return <Banner tone="success" title={t("late.title")} onDismiss={onDismiss} dismissLabel={t("dismiss")}>{t("late.body", { q })}</Banner>;
    case "cleared": return <Banner title={t("cleared.title")} onDismiss={onDismiss} dismissLabel={t("dismiss")}>{t("cleared.body")}</Banner>;
    case "changed": return <Banner tone="warning" title={t("changed.title")}>{t(text ? "changed.text" : "changed.body")}</Banner>;
    case "refused": return <Banner tone="warning" title={t("changed.title")}>{t("changed.refused")}</Banner>;
    case "outdated": return <Banner tone="danger" title={t("outdated.title")} action={<Button onClick={() => location.reload()}>{t("outdated.go")}</Button>}>{t("outdated.body")}</Banner>;
    case "vote": return <Banner tone="warning" title={t("novote.title")} onDismiss={onDismiss} dismissLabel={t("dismiss")}>{t(n.why === "moved" ? "novote.moved" : n.why === "closed" ? "novote.closed" : "novote.failed")}</Banner>;
    case "moved": return lost(t("lost.moved", { q }));
    case "closed": return lost(t("lost.closed"));
    case "time": return lost(t("lost.time"));
    case "ended": return lost(t("lost.ended"));
    case "invalid": return lost(t("lost.invalid"));
  }
}

// ---------- the screen ----------

type ScreenProps = { s: AudienceState; ask: Ask; seat: number; ahead: number; online: boolean; preview?: boolean; banner?: ReactNode; notice?: Notice | null; onDismiss?: () => void; onLeave?: () => void; say: (m: AudienceMsg) => boolean; /** Votes on their way, and a tap on one. */ waiting?: ballot.Wish[]; onVote?: (responseId: string) => void };

/** The whole participant screen, from one message of the server and the answers on their way. */
function Screen(p: ScreenProps) {
  const { s, ask, notice, preview } = p, top = useRef<HTMLDivElement>(null), slide = s.slide, done = ask.given.length > 0 && ask.sending === "idle" && (!takesMore(s) || (slide?.type === "word_cloud" && slide.config.maxPerPerson > 0));
  // A new screen starts at its top, and the keyboard and a screen reader start at its heading if what they were on is gone.
  const key = `${slide?.id ?? (s.live.ended ? "end" : "open")} ${done} ${s.live.quiz?.phase ?? ""}`, first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (preview) return;
    scrollTo(0, 0);
    if (!document.activeElement || document.activeElement === document.body) top.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [key]);
  return (
    <PhoneShell theme={s.theme} title={s.title} banner={p.banner} at={slide && <><span aria-hidden="true">{s.live.slideIndex + 1} / {s.total}</span><span className="bb-vh">{t("at", { n: s.live.slideIndex + 1, total: s.total })}</span></>}>
      <div ref={top} style={{ display: "contents" }}>
        {notice && <Told n={notice} text={slide?.type === "open_ended" || slide?.type === "qa"} onDismiss={p.onDismiss!} />}
        {s.live.ended ? <Ended {...p} /> : s.live.opening ? <Waiting {...p} /> : !slide ? <div className="bb-phone-wait"><h1 tabIndex={-1}>{t("next.title")}</h1><p>{t("next.body")}</p></div> : <OnSlide {...p} />}
      </div>
    </PhoneShell>
  );
}

const Room = ({ s, seat }: { s: AudienceState; seat: number }) => {
  const n = s.counts.participants, unit = unitFor(n);
  return <><PhoneCrowd people={n} seat={seat} /><p className="bb-phone-note"><b>{formatNumber(n)}</b> {tn("wait.here", n)} <span className="bb-phone-you"><i aria-hidden="true" />{unit > 1 ? t("you.unit", { n: unit }) : t("you")}</span></p></>;
};

function Waiting({ s, seat, say, online, onLeave }: ScreenProps) {
  const [naming, setNaming] = useState(false), was = useRef(s.me);
  useEffect(() => { if (naming && s.me !== was.current && (s.me.name !== was.current.name || s.me.avatar !== was.current.avatar)) setNaming(false); if (!naming) was.current = s.me; }, [s.me, naming]);
  if (naming) return <NameForm me={s.me} open={online} title={t("name.title")} body={t("name.none")} action={t("name.save")} onCancel={() => setNaming(false)} onSave={(name, avatar) => { if (name === s.me.name && avatar === s.me.avatar) { setNaming(false); return false; } return say({ t: "profile", name, avatar }); }} />;
  return <>
    <div className="bb-phone-wait"><h1 tabIndex={-1}>{t("wait.title")}</h1><p>{t("wait.body")}</p><Room s={s} seat={seat} /></div>
    <footer className="bb-phone-foot"><p>{s.me.name ? t("name.has", { name: s.me.name }) : t("name.none")} <button type="button" className="bb-phone-link" onClick={() => setNaming(true)}>{t(s.me.name ? "name.change" : "name.add")}</button></p><React say={say} online={online} />{onLeave && <button type="button" className="bb-phone-link" onClick={onLeave}>{t("end.other")}</button>}</footer>
  </>;
}

const Ended = ({ s, seat, onLeave }: ScreenProps) => <>
  <div className="bb-phone-wait"><h1 tabIndex={-1}>{t("end.title")}</h1><p>{t("end.body")}</p><Room s={s} seat={seat} /></div>
  <footer className="bb-phone-foot">{onLeave && <button type="button" className="bb-phone-link" onClick={onLeave}>{t("end.other")}</button>}<Wordmark height={20} /></footer>
</>;

const React = ({ say, online }: { say: ScreenProps["say"]; online: boolean }) => <Reactions label={t("react")} disabled={!online} items={REACTIONS.map((emoji) => ({ emoji, name: t(`react.${emoji}`) }))} onReact={(emoji) => say({ t: "react", emoji })} />;

function OnSlide({ s, ask, seat, ahead, online, say, preview, waiting, onVote }: ScreenProps) {
  const slide = s.slide!, version = `${slide.id} ${preview ? "" : s.revision}`, foot = <footer className="bb-phone-foot"><React say={say} online={online} /></footer>, [again, setAgain] = useState("");
  if (slide.type === "text") return <><div className="bb-phone-wait"><h1 tabIndex={-1} className={slide.config.heading.length > 70 ? "is-long" : undefined}>{slide.config.heading}</h1><p>{t("main.look")}</p></div>{foot}</>;
  if (slide.type === "leaderboard") return <><Standing r={s.standing} question={slide.config.title} />{foot}</>;
  if (slide.type === "quiz_choice" || slide.type === "quiz_text") return <><QuizAsk key={version} slide={slide} a={ask} ahead={ahead} open={online} onName={(name, avatar) => say({ t: "profile", name, avatar })} />{(s.live.quiz?.phase === "reveal" || ask.given.length > 0) && foot}</>;

  const question = slide.config.question, turn = `${version} ${ask.given.length}`, idle = ask.sending === "idle";
  const confirm = (title: string, extra?: ReactNode) => {
    const { responded, participants } = s.counts, n = Math.max(1, responded), all = Math.max(participants, n), said = ask.given.flatMap((g) => g.said ?? []), unit = unitFor(all);
    return <><ConfirmationCrowd title={title} said={extra ? null : said} saidLabel={t("sent.said")} answered={n} joined={all} seat={seat} note={<>{tn("sent.count", all, { n })} {t(s.live.showResults ? "sent.screen" : "sent.hidden")}</>} you={unit > 1 ? t("you.unit", { n: unit }) : t("you")}>{extra}</ConfirmationCrowd>{others}{foot}</>;
  };
  const others = <Others s={s} online={online} waiting={waiting} onVote={onVote} />;
  switch (slide.type) {
    case "word_cloud": {
      // Sending ends it, also with words to spare: nobody is asked again. Who wants to use the rest says so.
      const max = slide.config.maxPerPerson, n = ask.given.length;
      if (!max) return <><Question text={question} /><WordInput key={slide.id} a={ask} />{foot}</>;
      if (n && idle && again !== turn) return confirm(t(n > 1 ? "word.sent" : "sent.title"), <><SentWords a={ask} />{n < max && !ask.closed && <button type="button" className="bb-phone-link" onClick={() => setAgain(turn)}>{t("word.more")}</button>}</>);
      return <><Question text={question} /><WordsInput key={slide.id} slide={slide} a={ask} /></>;
    }
    case "open_ended": {
      const more = slide.config.multiple;
      if (!more && ask.given.length && idle) return confirm(t("sent.title"));
      return <><Question text={question} /><TextInput key={slide.id} a={ask} kind="text" more={more} />{others}{more && foot}</>;
    }
    case "qa": return <><Question text={question} /><TextInput key={slide.id} a={ask} kind="qa" more />{others}{foot}</>;
    case "pin_on_image": case "multiple_choice": case "scales": case "ranking": case "guess_number": case "hundred_points": case "grid_2x2": break;
    default: { const unhandled: never = slide; return unhandled; } // compile error if a slide type has no participant input
  }
  if (ask.given.length && idle) return confirm(t("sent.title"));
  const hint = slide.type === "multiple_choice" ? (slide.config.multiple ? null : t("one")) : slide.type === "scales" ? `${t("scale.pick")}${slide.config.skippable ? ` ${t("scale.skip")}` : ""}` : slide.type === "ranking" ? t("rank.hint") : null;
  return <>
    <Question text={question}>{hint && !ask.closed && <p>{hint}</p>}</Question>
    {slide.type === "multiple_choice" ? <ChoiceInput key={version} slide={slide} a={ask} />
      : slide.type === "scales" ? <ScalesInput key={version} slide={slide} a={ask} />
      : slide.type === "ranking" ? <RankingInput key={version} slide={slide} a={ask} />
      : slide.type === "guess_number" ? <GuessInput key={version} slide={slide} a={ask} />
      : slide.type === "hundred_points" ? <PointsAsk key={version} slide={slide} a={ask} />
      : slide.type === "grid_2x2" ? <GridAsk key={version} slide={slide} a={ask} />
      : <PinAsk key={version} slide={slide} a={ask} />}
  </>;
}

/** What others wrote, where the presenter allows votes on it. Both the count and which votes are mine come from the server. */
function Others({ s, online, waiting = [], onVote = () => {} }: Pick<ScreenProps, "s" | "online" | "waiting" | "onVote">) {
  if (!s.shared) return null;
  const items = s.shared.kind === "qa" ? s.shared.questions.map((q) => ({ ...q, closed: q.answered })) : s.shared.items.filter((i) => !s.mine.some((m) => m.id === i.id)).map((i) => ({ ...i, closed: false }));
  if (!items.length) return null;
  return <div className="bb-phone-body" style={{ paddingTop: 16 }}><VoteList title={t(s.shared.kind === "qa" ? "qa.list" : "open.list")} items={items.map((i) => ({ ...i, voted: s.votes.includes(i.id), waiting: waiting.some((w) => w.responseId === i.id) }))} onVote={onVote} disabled={!online} done={t("qa.done")} votes={(n) => tn("vote", n)} sending={t("vote.sending")} /></div>;
}
