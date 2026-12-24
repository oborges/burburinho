// What a session left behind: numbers, every slide as the room had it, and what each person answered.
// The server decides which slides belong to a session (src/server/session-deck.ts); this page only draws them.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Logo, Symbol } from "@bb/components/brand.tsx";
import { Button, Select } from "@bb/components/controls.tsx";
import { Banner, EmptyState, ErrorState, Skeleton } from "@bb/components/feedback.tsx";
import { Icon } from "@bb/components/icons.tsx";
import { ResponseMeter } from "@bb/components/meter.tsx";
import { Breadcrumbs, Tabs, TopBar } from "@bb/components/navigation.tsx";
import { Stage } from "@bb/components/presentation.tsx";
import { describeAnswer } from "../../shared/answers.ts";
import { isInteractive, rankingRows, slideTitle, UNTITLED } from "../../shared/slides.ts";
import type { Item, Participant, Presentation, Slide, ThemeId } from "../../shared/types.ts";
import { formatNumber, locale, t, tn } from "../common/i18n.ts";
import { SlideView } from "../common/SlideView.tsx";
import { loadStageFonts } from "../common/theme.ts";
import { api, LocalOnly, LoginRequired, navigate } from "./api.ts";
import { numbersOf } from "./results-numbers.ts";
import "./results.css";

type SessionRow = { id: string; startedAt: number; participants: number; legacy: boolean };
type Row = { slideId: string; slide: Slide; state: "shown" | "unseen" | "removed" | null; wordings: { slide: Slide; people: number; aggregate: any }[]; respondents: number; aggregate: any };
type Answer = { id: string; slideId: string; participantId: string; payload: any; points: number; /** Which of the `wordings` it answers; null when there was one. */ wording: number | null };
type ResultData = { theme: ThemeId; legacy: boolean; lost: number; participants: Participant[]; slides: Row[]; responses: Answer[] };
const TABS = ["summary", "questions", "people"] as const;
type Tab = (typeof TABS)[number];

const nameOf = (s: Slide) => { const x = slideTitle(s); return x === UNTITLED ? t("res.noTitle") : x; };
const when = (at: number) => new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(at);
const inUrl = (patch: Record<string, string>) => { const u = new URL(location.href); for (const [k, v] of Object.entries(patch)) u.searchParams.set(k, v); history.replaceState(null, "", u); };
const asked = <T extends string>(key: string, allowed: readonly T[]) => allowed.find((x) => x === new URLSearchParams(location.search).get(key));

export function Results({ id }: { id: string }) {
  const [p, setP] = useState<Presentation | null>(null), [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [sid, setSid] = useState<string | null>(null), [data, setData] = useState<{ sid: string; results: ResultData } | null>(null);
  const [failed, setFailed] = useState(false), [tab, setTab] = useState<Tab>(() => asked("tab", TABS) ?? "summary");
  const wanted = useRef<string | null>(null); wanted.current = sid;

  useEffect(loadStageFonts, []);
  /** A problem with the login belongs to main.tsx, which listens for it. */
  const problem = (e: unknown) => { if (e instanceof LoginRequired || e instanceof LocalOnly) throw e; setFailed(true); };
  const loadList = useCallback(() => {
    setFailed(false);
    return Promise.all([api<Presentation>(`/api/presentations/${id}`), api<SessionRow[]>(`/api/presentations/${id}/sessions`)]).then(([deck, list]) => {
      setP(deck); setSessions(list);
      // Opening the presenter window starts a session, so the newest one may be empty: begin with the newest that has people.
      setSid((now) => now ?? asked("session", list.map((s) => s.id)) ?? (list.find((s) => s.participants) ?? list[0])?.id ?? null);
    }).catch(problem);
  }, [id]);
  const loadSession = useCallback((s: string) => {
    setFailed(false);
    return api<ResultData>(`/api/presentations/${id}/sessions/${s}/results`).then((results) => { if (wanted.current === s) setData({ sid: s, results }); }, (e) => { if (wanted.current === s) problem(e); });
  }, [id]);
  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (sid) loadSession(sid); }, [sid, loadSession]);
  useEffect(() => { // a session may still be running in another window
    const back = () => { if (!document.hidden && wanted.current) { loadList(); loadSession(wanted.current); } };
    document.addEventListener("visibilitychange", back); return () => document.removeEventListener("visibilitychange", back);
  }, [loadList, loadSession]);

  const shown = data?.sid === sid ? data?.results : undefined, ready = !!p && !!sessions;
  const choose = (s: string) => { setSid(s); inUrl({ session: s }); }, show = (x: Tab) => { setTab(x); inUrl({ tab: x }); };
  const retry = () => { if (ready && sid) loadSession(sid); else loadList(); };
  const present = <Button variant="primary" icon="play" onClick={() => navigate(`/app/p/${id}/present`)}>{t("act.present")}</Button>;

  return (
    <div className="bb-root rs">
      <TopBar label="Burburinho" start={<a className="ws-home" href="/app" aria-label={t("ws.home")} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate("/app"); }}><span className="rs-logo"><Logo size={20} /></span><span className="rs-symbol"><Symbol size={26} /></span></a>} />
      <main className="rs-main">
        {p && <Breadcrumbs label={t("res.where")} items={[{ label: t("res.list"), href: "/app", onClick: () => navigate("/app") }, { label: p.title, href: `/app/p/${id}/edit`, onClick: () => navigate(`/app/p/${id}/edit`) }, { label: t("res.title") }]} />}
        <header className="rs-head">
          <h1>{t("res.title")}</h1>
          {!!sessions?.length && sid && <div className="rs-tools">
            <Select label={t("res.session")} value={sid} onChange={(e) => choose(e.target.value)} options={sessions.map((s, i) => [s.id, t(i ? "res.one" : "res.latest", { when: when(s.startedAt), people: tn("people", s.participants) })])} />
            {!!shown?.participants.length && <div className="rs-csv"><a className="bb-btn bb-btn-secondary bb-btn-m" href={`/api/presentations/${id}/sessions/${sid}/export.csv`} aria-describedby="rs-csv-about"><Icon name="download" size={16} /><span className="bb-btn-label">{t("res.csv")}</span></a><small id="rs-csv-about">{t("res.csvAbout")}</small></div>}
          </div>}
        </header>
        {failed && !shown ? <ErrorState title={t("res.failed")} body={t("res.failedBody")} action={<Button variant="primary" onClick={retry}>{t("act.retry")}</Button>} />
          : ready && !sessions.length ? <EmptyState title={t("res.never")} body={t("res.neverBody")} action={present} />
          : !shown ? <Waiting />
          : !shown.participants.length ? <EmptyState title={t("res.nobody")} body={t("res.nobodyBody")} action={present} />
          : <>
              {failed && <Banner tone="warning" title={t("res.failed")} action={<Button size="s" onClick={retry}>{t("act.retry")}</Button>} />}
              <Session key={sid} data={shown} tab={tab} onTab={show} />
            </>}
      </main>
    </div>
  );
}

function Waiting() {
  return <div className="rs-wait" role="status" aria-label={t("res.loading")}><div aria-hidden="true"><Skeleton shape="block" width="100%" height={88} /><Skeleton width="40%" />{[0, 1, 2].map((i) => <Skeleton key={i} shape="block" width="100%" height={52} />)}</div></div>;
}

function Session({ data, tab, onTab }: { data: ResultData; tab: Tab; onTab: (t: Tab) => void }) {
  const questions = data.slides.filter((s) => isInteractive(s.slide)), joined = data.participants.length, tabs = useId();
  const open = (slideId: string) => { onTab("questions"); requestAnimationFrame(() => { const h = document.getElementById(`rs-${slideId}`); h?.closest("li")?.scrollIntoView({ block: "start" }); h?.focus({ preventScroll: true }); }); };
  return <>
    {data.legacy && <Banner tone="info" title={t("res.legacy")}>{t("res.legacyBody")}{data.lost > 0 && <> {tn("res.lost", data.lost)}</>}</Banner>}
    <Tabs id={tabs} label={t("res.tabs")} value={tab} onChange={onTab} tabs={[{ value: "summary", label: t("res.summary") }, { value: "questions", label: t("res.questions"), count: questions.length }, { value: "people", label: t("res.people"), count: joined }]} />
    <div role="tabpanel" id={`${tabs}-${tab}-panel`} aria-labelledby={`${tabs}-${tab}`}>
      {tab === "summary" ? <Summary data={data} questions={questions} onOpen={open} /> : !questions.length ? <EmptyState compact art="none" title={t("res.noQuestions")} body={t("res.noQuestionsBody")} /> : tab === "questions" ? <Questions data={data} /> : <People data={data} questions={questions} />}
    </div>
  </>;
}

function Summary({ data, questions, onOpen }: { data: ResultData; questions: Row[]; onOpen: (slideId: string) => void }) {
  const joined = data.participants.length, percent = (n: number, of: number) => `${of ? formatNumber(Math.round((n / of) * 100)) : 0}%`;
  const part = new Set(data.responses.map((r) => r.participantId)).size, given = questions.reduce((a, q) => a + q.respondents, 0), unseen = questions.some((q) => q.state === "unseen");
  const stats: [string, string, string?][] = [
    [t("res.stat.people"), formatNumber(joined)], [t("res.stat.part"), percent(part, joined), t("res.stat.partAbout")], [t("res.stat.answers"), formatNumber(data.responses.length)],
    ...(questions.length ? [[t("res.stat.rate"), percent(given, questions.length * joined), tn(unseen ? "res.stat.rateUnseen" : "res.stat.rateAbout", questions.length)] as [string, string, string]] : []),
  ];
  return <>
    <dl className="rs-stats">{stats.map(([label, value, about]) => <div key={label}><dt>{label}</dt><dd>{value}{about && <small>{about}</small>}</dd></div>)}</dl>
    {questions.length > 0 && <section className="rs-index"><h2>{t("res.byQuestion")}</h2>
      <ol>{data.slides.map((s, i) => isInteractive(s.slide) && <li key={s.slideId}>
        <span className="rs-no">{i + 1}</span><button type="button" onClick={() => onOpen(s.slideId)}>{nameOf(s.slide)}</button>
        {s.state === "unseen" ? <span className="rs-quiet">{t("res.unseen")}</span> : <Answered row={s} joined={joined} />}
      </li>)}</ol>
    </section>}
  </>;
}
const Answered = ({ row, joined }: { row: Row; joined: number }) => <ResponseMeter n={row.respondents} total={joined} label={t("res.answered", { n: row.respondents, of: joined })} />;

/** Every slide of the session in its order. Slides with nothing to show keep their place in one line. */
function Questions({ data }: { data: ResultData }) {
  const joined = data.participants.length;
  return (
    <ol className="rs-list">
      {data.slides.map((s, i) => {
        const board = s.slide.type === "leaderboard", asks = isInteractive(s.slide), draws = s.state !== "unseen" && (asks || board);
        const about: ReactNode = <><p className="rs-kind">{t("res.slide", { n: i + 1, type: t(`type.${s.slide.type}`) })}</p><h2 id={`rs-${s.slideId}`} tabIndex={-1}>{nameOf(s.slide)}</h2></>;
        if (!draws) return <li key={s.slideId} className="rs-item is-line"><div>{about}</div><p className="rs-quiet">{s.state === "unseen" ? t("res.unseen") : t("res.content")}</p></li>;
        return (
          <li key={s.slideId} className="rs-item">
            <Stage theme={data.theme} className="result-stage"><SlideView slide={s.slide} agg={s.aggregate} participants={joined} responded={s.respondents} /></Stage>
            <div className="rs-about">
              {about}{asks && <Answered row={s} joined={joined} />}
              {s.state === "removed" && <p className="rs-note">{t("res.removed")}</p>}
              {s.wordings.length > 0 ? <Wordings row={s} /> : (board || s.respondents > 0) && <Numbers slide={s.slide} aggregate={s.aggregate} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** When people did not all read the same words: every version with its own numbers, so nobody reads an answer under words it was not given to. */
function Wordings({ row }: { row: Row }) {
  return <>
    <div className="rs-note"><p><b>{t("res.words")}</b></p><p>{t("res.wordsAbout")}</p></div>
    {row.wordings.map((w, i) => <section key={i} className="rs-version"><h3>{t("res.version", { n: i + 1, people: tn("people", w.people) })}</h3><p><q>{nameOf(w.slide)}</q></p><Numbers slide={w.slide} aggregate={w.aggregate} /></section>)}
  </>;
}

/** The numbers of the chart beside it, exact and at a size that can be read. A long list scrolls; nothing is left out. */
function Numbers({ slide, aggregate }: { slide: Slide; aggregate: any }) {
  if (slide.type === "ranking") return <RankingScores items={slide.config.items} aggregate={aggregate} />;
  const lines = numbersOf(slide, aggregate), long = lines.length > 8;
  if (!lines.length) return null;
  return (
    <div className="rs-scroll rs-numbers" {...(long ? { tabIndex: 0, role: "region", "aria-label": nameOf(slide) } : {})}>
      <table><caption className="bb-vh">{nameOf(slide)}</caption><tbody>{lines.map((l, i) => <tr key={i}><th scope="row">{l.label}</th><td>{l.value && <b>{l.value}</b>}{l.about && <span>{l.about}</span>}</td></tr>)}</tbody></table>
    </div>
  );
}

/** The stage prints the average; the presenter also gets the raw score it comes from. */
function RankingScores({ items, aggregate }: { items: Item[]; aggregate: { scores: Record<string, number>; voters: number } }) {
  const average = new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className="rs-scroll">
      <table className="bb-table rank-scores">
        <caption>{t("results.rank.caption", { n: formatNumber(aggregate.voters) })}</caption>
        <thead><tr><th scope="col">{t("results.rank.place")}</th><th scope="col">{t("results.rank.item")}</th><th scope="col">{t("results.rank.score")}</th><th scope="col">{t("results.rank.average")}</th></tr></thead>
        <tbody>{rankingRows(items, aggregate).map((r) => <tr key={r.id}><td>{r.place}</td><th scope="row">{r.label || "—"}</th><td>{formatNumber(r.score)}</td><td>{average.format(r.average)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function People({ data, questions }: { data: ResultData; questions: Row[] }) {
  const words = { untitled: t("res.untitled"), statement: t("res.statement"), skipped: t("res.skipped"), number: (n: number) => new Intl.NumberFormat(locale(), { useGrouping: false, maximumFractionDigits: 10 }).format(n) };
  const cells = useMemo(() => { const m = new Map<string, Answer[]>(); for (const r of data.responses) { const k = `${r.participantId} ${r.slideId}`; m.set(k, [...(m.get(k) ?? []), r]); } return m; }, [data]);
  return (
    <div className="rs-scroll rs-people" tabIndex={0} role="region" aria-label={t("res.people")}>
      <table className="bb-table">
        <caption className="bb-vh">{t("res.tableAbout")}</caption>
        <thead><tr><th scope="col">{t("res.person")}</th>{questions.map((q) => <th key={q.slideId} scope="col">{nameOf(q.slide)}</th>)}</tr></thead>
        <tbody>{data.participants.map((person, i) => (
          <tr key={person.id}><th scope="row"><span aria-hidden="true">{person.avatar}</span> {person.name ?? t("res.personN", { n: i + 1 })}</th>
            {questions.map((q) => { const given = cells.get(`${person.id} ${q.slideId}`); return <td key={q.slideId}>{given ? given.map((r) => { const asked = q.wordings[r.wording ?? -1]?.slide ?? q.slide; return <p key={r.id}>{nameOf(asked) !== nameOf(q.slide) && <small>{t("res.asked", { q: nameOf(asked) })}</small>}{describeAnswer(asked, r.payload, words)}{r.points > 0 && <small>{t("res.points", { n: r.points })}</small>}</p>; }) : <span className="rs-none" role="img" aria-label={t("res.none")} />}</td>; })}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}
