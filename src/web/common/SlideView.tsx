// Turns a slide and its results into a stage picture. The one renderer for the editor, the projector, the presenter
// window, the results page and workspace thumbnails. It sits inside exactly one <Stage>, which owns theme, ratio and size.
//
// It decides what to show; the drawing is in design/system/components/dataviz*.tsx. While results are hidden the charts
// receive a number of people and nothing else, also in the presenter window, which does hold the results.
import { memo } from "react";
import {
  chartText, ChoiceChart, CrowdField, GridChart, GuessStrip, Leaderboard, PinChart, PointsSplit, QuestionList, RankingChart, ResponseCards,
  ScaleChart, StageNote, WordCloud, type Answer, type ChartText, type ChoiceResults,
} from "@bb/components/dataviz.tsx";
import { useChartFit } from "@bb/components/chart-fit.ts";
import { StageClock, StageQuestion } from "@bb/components/presentation.tsx";
import type { LiveView, ProjectorSlide } from "../../shared/protocol.ts";
import { guessTargetShown, isQuiz, NO_NAME, slideTitle, UNTITLED } from "../../shared/slides.ts";
import type { Item } from "../../shared/types.ts";
import { locale, t } from "./i18n.ts";
import { useNow } from "./ws.ts";

// A stored slide (editor, results, presenter) fits ProjectorSlide too; on the projector, answers may be null (withheld).
type Slide<T extends ProjectorSlide["type"] = ProjectorSlide["type"]> = ProjectorSlide<T>;
type Props = {
  slide: Slide;
  agg: any;
  /** Only on a running stage (presenter and projector). Without it the slide is a still picture. */
  live?: LiveView | null;
  participants?: number;
  responded?: number;
  hideResults?: boolean;
};

const named = (items: readonly Item[], fallback: string): Answer[] => items.map((it) => (it.label ? { label: it.label } : { label: fallback, ghost: true }));

/** Keyed by slide, so dots never walk from one question to the next. Memoised: the stage clock does not redraw charts. */
export const SlideView = memo(function SlideView(p: Props) { return <Slide key={p.slide.id} {...p} />; });

function Slide(p: Props) {
  const { slide } = p, title = slideTitle(slide) === UNTITLED ? "" : slideTitle(slide), own = slide.type === "text";
  return (
    <div className="sv" lang={locale()}>
      {!own && <StageQuestion as="h1" flow placeholder={!title}>{title || t(`ph.${slide.type}`)}</StageQuestion>}
      <div className="sv-body"><Body {...p} text={chartText(locale())} /></div>
    </div>
  );
}

function Body({ slide, agg, live, participants = 0, responded = 0, hideResults, text }: Props & { text: ChartText }) {
  const on = !!live, joined = Math.max(participants, responded), withheld = !!hideResults || (on && agg === null);
  if (slide.type === "text") return <TextSlide slide={slide} />;
  if (slide.type === "leaderboard") return agg?.rows?.length ? <Leaderboard rows={agg.rows.map((r: { name: string }) => (r.name === NO_NAME ? { ...r, name: t("board.noName") } : r))} text={text} /> : <StageNote title={text.noScores} body={text.noScoresBody} />;
  if (isQuiz(slide)) return <Quiz slide={slide as Slide<"quiz_choice"> | Slide<"quiz_text">} agg={agg} live={live} participants={participants} responded={responded} text={text} />;
  if (slide.type === "multiple_choice") {
    const c = slide.config, counts = c.options.map((o): number => agg?.counts?.[o.id] ?? 0);
    const results: ChoiceResults | null = withheld ? null : { counts, people: agg?.voters ?? 0 };
    return <ChoiceChart chart={c.chart ?? "bars"} answers={named(c.options, text.option)} results={results} responded={responded} joined={joined} multiple={c.multiple} numbers={c.showPercent ? "pct" : "count"} live={on} text={text} />;
  }
  if (withheld) return <CrowdField answered={responded} joined={joined} note={text.hidden} live={on} text={text} />;

  // Nobody has answered: a running stage shows who is here; everywhere else the slide says what will appear.
  const nobody = (waiting: string, later: string) => (on ? <CrowdField answered={0} joined={joined} title={waiting} note={text.here(joined)} text={text} /> : <StageNote title={later} />);
  const empty = on ? `${text.waiting}. ${text.here(joined)}.` : "";
  switch (slide.type) {
    case "word_cloud": return agg?.words?.length ? <WordCloud words={agg.words} text={text} /> : nobody(text.waitingWords, text.wordsHere);
    case "open_ended": return agg?.items?.length ? <ResponseCards items={agg.items} voting={slide.config.voting} text={text} /> : nobody(text.waiting, text.responsesHere);
    case "qa": return agg?.questions?.length ? <QuestionList questions={agg.questions} text={text} /> : nobody(text.waitingQuestions, text.questionsHere);
    case "scales": {
      const c = slide.config, byId = new Map<string, any>(agg?.statements?.map((s: any) => [s.id, s]));
      const rows = named(c.statements, text.statement).map((a, i) => { const s = byId.get(c.statements[i].id); return { ...a, hist: s?.hist ?? Array(c.max - c.min + 1).fill(0), mean: s?.mean ?? null, n: s?.n ?? 0 }; });
      return <ScaleChart statements={rows} min={c.min} max={c.max} minLabel={c.minLabel} maxLabel={c.maxLabel} empty={empty} text={text} />;
    }
    case "ranking": return <RankingChart items={named(slide.config.items, text.item).map((a, i) => ({ ...a, score: agg?.scores?.[slide.config.items[i].id] ?? 0 }))} people={agg?.voters ?? 0} empty={empty} text={text} />;
    case "hundred_points": return <PointsSplit items={named(slide.config.items, text.item).map((a, i) => ({ ...a, points: agg?.totals?.[slide.config.items[i].id] ?? 0 }))} people={agg?.voters ?? 0} empty={empty} text={text} />;
    case "guess_number": {
      // A live stage draws the target only when the room may know it, in the presenter's window too. Editor and results always do.
      const c = slide.config, target = !live || guessTargetShown(live) ? c.correct : null;
      return <GuessStrip hist={agg?.hist ?? []} n={agg?.n ?? 0} min={c.min} max={c.max} mean={agg?.mean ?? null} median={agg?.median ?? null} target={target} within={target === null ? null : agg?.within ?? null} empty={empty} text={text} />;
    }
    case "grid_2x2": {
      const c = slide.config, byId = new Map<string, any>(agg?.statements?.map((s: any) => [s.id, s]));
      return <GridChart statements={named(c.statements, text.statement).map((a, i) => { const s = byId.get(c.statements[i].id); return { ...a, n: s?.n ?? 0, points: s?.points ?? [], mean: s?.mean ?? null }; })} xLabel={c.xLabel} yLabel={c.yLabel} empty={empty} text={text} />;
    }
    case "pin_on_image": return slide.config.image ? <PinChart image={slide.config.image} pins={agg?.pins ?? []} n={agg?.n ?? 0} waiting={on} text={text} /> : <StageNote title={text.addImage} body={text.addImageBody} />;
    default: { const unhandled: never = slide; return unhandled; }
  }
}

function Quiz({ slide, agg, live, participants = 0, responded = 0, text }: { slide: Slide<"quiz_choice"> | Slide<"quiz_text">; agg: any; live?: LiveView | null; participants?: number; responded?: number; text: ChartText }) {
  const q = live?.quiz?.slideId === slide.id ? live.quiz : null, phase = q?.phase ?? "preview", joined = Math.max(participants, responded);
  if (phase === "lobby") return <CrowdField joined={participants} title={text.getReady} text={text}><p><b>{participants.toLocaleString(text.lang)}</b> {text.players(participants)}</p></CrowdField>;
  if (phase === "countdown") return <QuizCountdown endsAt={q!.endsAt} text={text} />;
  const open = phase === "question", answered = agg?.answered ?? 0, clock = open ? <QuizClock endsAt={q!.endsAt} total={slide.config.timeLimit} text={text} /> : null;
  if (slide.type === "quiz_choice") {
    const c = slide.config, right = c.options.findIndex((o) => o.id === c.correctId);
    const results = open ? null : { counts: c.options.map((o): number => agg?.counts?.[o.id] ?? 0), people: answered };
    return <>{clock}<ChoiceChart answers={named(c.options, text.option)} results={results} responded={answered} joined={joined} highlight={open || right < 0 ? undefined : right} live={!!live} note={open ? "" : undefined} text={text} /></>;
  }
  if (open) return <>{clock}<CrowdField answered={answered} joined={joined} note={text.typeOnPhone} text={text} /></>;
  const accepted = (slide.config.answers ?? []).filter(Boolean);
  return (
    <div className="sv-quiztext">
      <StageNote tone={accepted.length ? "correct" : undefined} title={accepted[0] ?? text.noAnswer} body={accepted.length > 1 ? text.alsoAccepted(accepted.slice(1).join(", ")) : undefined} />
      {answered > 0 && <ChoiceChart verdict chart="bars" answers={[{ label: text.correct }, { label: text.notCorrect }]} results={{ counts: [agg.correct ?? 0, agg.wrong ?? 0], people: answered }} responded={answered} joined={joined} live={!!live} text={text} />}
    </div>
  );
}

function QuizClock({ endsAt, total, text }: { endsAt: number; total: number; text: ChartText }) {
  const left = Math.max(0, Math.ceil((endsAt - useNow(200)) / 1000));
  return <StageClock left={left} total={total} label={text.secondsLeft(left)} />;
}
function QuizCountdown({ endsAt, text }: { endsAt: number; text: ChartText }) {
  return <div className="sv-count"><b>{Math.max(1, Math.ceil((endsAt - useNow(200)) / 1000))}</b><span>{text.lookAtPhone}</span></div>;
}

function TextSlide({ slide }: { slide: Slide<"text"> }) {
  const { heading, body } = slide.config, { root } = useChartFit([heading, body], ["", "cols", "cols plain"], 0.76);
  return (
    <div className="bb-textslide" ref={root as any}>
      <StageQuestion as="h1" flow size="title" placeholder={!heading}>{heading || t("ph.text")}</StageQuestion>
      {body && <div className="bb-textslide-body bb-fit">{body.split("\n").map((l, i) => <p key={i}>{l}</p>)}</div>}
    </div>
  );
}
