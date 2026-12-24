// What each role may see. Pure functions from a room to the messages in protocol.ts.
//
// Every object is written out field by field. Do not spread a slide, config, presentation, participant, response or live
// state into a message: stored slide configs can contain any key an editor ever saved, and a spread sends all of them.
import { aggregate, guessTargetShown, isQuiz, leaderboard } from "../shared/slides.ts";
import type {
  AnyResults, AudienceSlide, AudienceState, BoardRow, Counts, LiveView, PresenterState, ProjectorSlide, ProjectorState, SlideResults,
} from "../shared/protocol.ts";
import type { Item, LiveState, Participant, Presentation, ResponseRecord, Slide, SlideType } from "../shared/types.ts";

export type RoomView = {
  presentation: Presentation;
  live: LiveState;
  responses: ResponseRecord[];
  participants: Map<string, Participant>;
  connected: Iterable<string>; // participant ids with an open socket
  /** Quizzes whose question opened but whose answer was never revealed. Their scores stay out of the room's leaderboard. */
  unrevealed: ReadonlySet<string>;
  presentedAt: number | null;
  /** The mark of the question as phones have it now (revision.ts). */
  revision: (slide: Slide) => string | null;
};

const BOARD_ROWS = 8; // what the leaderboard slide draws
const items = (list: Item[]): Item[] => list.map((i) => ({ id: i.id, label: i.label }));
/** What is on stage. During the opening and after the end that is no slide at all, for every role. */
const currentSlide = (r: RoomView): Slide | undefined => (r.live.opening || r.live.ended ? undefined : r.presentation.slides[r.live.slideIndex]);

/** The quiz phase of this very slide. Null when the live quiz belongs to another slide, which means "nothing revealed". */
const phaseOf = (r: RoomView, slide: Slide) => (r.live.quiz?.slideId === slide.id ? r.live.quiz.phase : null);

/**
 * The one visibility rule. May the room see this slide's results?
 * - Text: nothing to hide. Leaderboard: showing the slide is the reveal.
 * - Quiz: after the reveal, whatever "Hide results" says, as before.
 * - Everything else: while results are shown. Q&A also needs qaVisible. The target of Guess the number has its own,
 *   stricter rule: see roomSeesAnswer.
 */
export function roomSeesResults(r: RoomView, slide: Slide): boolean {
  if (slide.type === "text" || slide.type === "leaderboard") return true;
  if (isQuiz(slide)) return phaseOf(r, slide) === "reveal";
  return r.live.showResults && (slide.type !== "qa" || r.live.qaVisible);
}
/** May the room see the right answer, and anything computed from it? Stricter than results for Guess the number. */
const roomSeesAnswer = (r: RoomView, slide: Slide) => (slide.type === "guess_number" ? guessTargetShown(r.live) : roomSeesResults(r, slide));
const questionOpened = (r: RoomView, slide: Slide) => ["question", "reveal"].includes(phaseOf(r, slide) ?? "");

function liveView(l: LiveState): LiveView {
  return {
    slideIndex: l.slideIndex, showResults: l.showResults, responding: l.responding,
    quiz: l.quiz ? { slideId: l.quiz.slideId, phase: l.quiz.phase, startedAt: l.quiz.startedAt, endsAt: l.quiz.endsAt } : null,
    countdownEndsAt: l.countdownEndsAt, qaVisible: l.qaVisible, showJoin: l.showJoin, opening: l.opening, ended: l.ended, joinLarge: l.joinLarge,
  };
}

const onSlide = (r: RoomView, slide: Slide | undefined) => (slide ? r.responses.filter((x) => x.slideId === slide.id) : []);

function countsFor(r: RoomView, here: ResponseRecord[]): Counts {
  const answered = new Set(here.map((x) => x.participantId));
  // Everyone here or already answered, so "responded" never exceeds the total.
  return { participants: new Set([...r.connected, ...answered]).size, responded: answered.size };
}

// ---------- results ----------

/** Copies an aggregate into its wire shape. `open` is false while the right answer is withheld (quiz, guess the number). */
export function resultsDto(slide: Slide, a: any, open: boolean): AnyResults {
  const text = (x: any) => ({ id: x.id, text: x.text, upvotes: x.upvotes });
  const build: { [K in SlideType]: () => SlideResults[K] } = {
    multiple_choice: () => ({ counts: a.counts, voters: a.voters }),
    word_cloud: () => ({ words: a.words.map((w: any) => ({ text: w.text, count: w.count })) }),
    open_ended: () => ({ items: a.items.map(text) }),
    scales: () => ({ statements: a.statements.map((s: any) => ({ id: s.id, n: s.n, mean: s.mean, hist: s.hist })) }),
    ranking: () => ({ scores: a.scores, voters: a.voters }),
    qa: () => ({ questions: a.questions.map((q: any) => ({ ...text(q), answered: q.answered })) }),
    guess_number: () => ({ n: a.n, hist: a.hist, within: open ? a.within : null, mean: a.mean, median: a.median }),
    hundred_points: () => ({ totals: a.totals, voters: a.voters }),
    grid_2x2: () => ({ statements: a.statements.map((s: any) => ({ id: s.id, n: s.n, points: s.points.map((p: any) => ({ x: p.x, y: p.y })), mean: s.mean ? { x: s.mean.x, y: s.mean.y } : null })) }),
    pin_on_image: () => ({ n: a.n, pins: a.pins.map((p: any) => ({ x: p.x, y: p.y })) }),
    quiz_choice: () => ({ answered: a.answered, counts: open ? a.counts : null }),
    quiz_text: () => ({ answered: a.answered, correct: open ? a.correct : null, wrong: open ? a.wrong : null }),
    leaderboard: () => ({ rows: a.rows.slice(0, BOARD_ROWS).map((x: any): BoardRow => ({ rank: x.rank, name: x.name, avatar: x.avatar, points: x.points, gained: x.gained })) }),
    text: () => null,
  };
  return build[slide.type]();
}

const ctx = (r: RoomView, all = r.responses) => ({ all, slides: r.presentation.slides, participants: r.participants });
/** Responses the room's leaderboard may count. */
const published = (r: RoomView) => (r.unrevealed.size ? r.responses.filter((x) => !r.unrevealed.has(x.slideId)) : r.responses);

function roomResults(r: RoomView, slide: Slide, here: ResponseRecord[]): AnyResults {
  if (!roomSeesResults(r, slide) && !isQuiz(slide)) return null;
  return resultsDto(slide, aggregate(slide, here, ctx(r, published(r))), roomSeesAnswer(r, slide));
}

// ---------- presenter ----------

export function presenterState(r: RoomView): PresenterState {
  const slide = currentSlide(r), here = onSlide(r, slide), p = r.presentation;
  return {
    t: "presenter-state",
    presentation: { id: p.id, title: p.title, theme: p.theme, code: p.code, slug: p.slug, slides: p.slides },
    live: liveView(r.live), counts: countsFor(r, here),
    results: slide ? resultsDto(slide, aggregate(slide, here, ctx(r)), true) : null, startedAt: r.presentedAt,
  };
}

// ---------- projector ----------

function projectorSlide(r: RoomView, s: Slide): ProjectorSlide {
  const seen = roomSeesResults(r, s), opened = questionOpened(r, s), id = s.id;
  switch (s.type) {
    case "multiple_choice": { const c = s.config; return { id, type: s.type, config: { question: c.question, options: items(c.options), multiple: c.multiple, showPercent: c.showPercent, chart: c.chart } }; }
    case "word_cloud": return { id, type: s.type, config: { question: s.config.question } };
    case "open_ended": return { id, type: s.type, config: { question: s.config.question, voting: s.config.voting } };
    case "scales": { const c = s.config; return { id, type: s.type, config: { question: c.question, statements: items(c.statements), min: c.min, max: c.max, minLabel: c.minLabel, maxLabel: c.maxLabel } }; }
    case "ranking": return { id, type: s.type, config: { question: s.config.question, items: items(s.config.items) } };
    case "qa": return { id, type: s.type, config: { question: s.config.question } };
    case "guess_number": { const c = s.config; return { id, type: s.type, config: { question: c.question, min: c.min, max: c.max, correct: roomSeesAnswer(r, s) ? c.correct : null } }; }
    case "hundred_points": return { id, type: s.type, config: { question: s.config.question, items: items(s.config.items) } };
    case "grid_2x2": { const c = s.config; return { id, type: s.type, config: { question: c.question, statements: items(c.statements), xLabel: c.xLabel, yLabel: c.yLabel } }; }
    case "pin_on_image": return { id, type: s.type, config: { question: s.config.question, image: s.config.image } };
    case "quiz_choice": { const c = s.config; return { id, type: s.type, config: { question: c.question, options: opened ? items(c.options) : [], correctId: seen ? c.correctId : null, timeLimit: c.timeLimit } }; }
    case "quiz_text": { const c = s.config; return { id, type: s.type, config: { question: c.question, answers: seen ? c.answers.map(String) : null, timeLimit: c.timeLimit } }; }
    case "leaderboard": return { id, type: s.type, config: { title: s.config.title } };
    case "text": return { id, type: s.type, config: { heading: s.config.heading, body: s.config.body } };
    default: { const unhandled: never = s; return unhandled; } // a new slide type must decide what the room sees
  }
}

/** Everything except `join.base`, which depends on how the projector reached the server. */
export function projectorState(r: RoomView): Omit<ProjectorState, "join"> & { join: Omit<ProjectorState["join"], "base"> } {
  const slide = currentSlide(r), here = onSlide(r, slide), p = r.presentation;
  return {
    t: "projector-state", title: r.live.opening || r.live.ended ? p.title : null, theme: p.theme, total: p.slides.length, join: { code: p.code, slug: p.slug },
    live: liveView(r.live), slide: slide ? projectorSlide(r, slide) : null, counts: countsFor(r, here),
    results: slide ? roomResults(r, slide, here) : null,
  };
}

// ---------- audience ----------

function audienceSlide(r: RoomView, s: Slide): AudienceSlide {
  const id = s.id;
  switch (s.type) {
    case "multiple_choice": { const c = s.config; return { id, type: s.type, config: { question: c.question, options: items(c.options), multiple: c.multiple } }; }
    case "word_cloud": return { id, type: s.type, config: { question: s.config.question, maxPerPerson: s.config.maxPerPerson } };
    case "open_ended": return { id, type: s.type, config: { question: s.config.question, multiple: s.config.multiple, voting: s.config.voting } };
    case "scales": { const c = s.config; return { id, type: s.type, config: { question: c.question, statements: items(c.statements), min: c.min, max: c.max, minLabel: c.minLabel, maxLabel: c.maxLabel, skippable: c.skippable } }; }
    case "ranking": return { id, type: s.type, config: { question: s.config.question, items: items(s.config.items) } };
    case "qa": return { id, type: s.type, config: { question: s.config.question, upvoting: s.config.upvoting } };
    case "guess_number": { const c = s.config; return { id, type: s.type, config: { question: c.question, min: c.min, max: c.max, step: c.step } }; }
    case "hundred_points": return { id, type: s.type, config: { question: s.config.question, items: items(s.config.items), budget: s.config.budget } };
    case "grid_2x2": { const c = s.config; return { id, type: s.type, config: { question: c.question, statements: items(c.statements), xLabel: c.xLabel, yLabel: c.yLabel, skippable: c.skippable } }; }
    case "pin_on_image": return { id, type: s.type, config: { question: s.config.question, image: s.config.image } };
    case "quiz_choice": { const c = s.config; return { id, type: s.type, config: { question: c.question, options: questionOpened(r, s) ? items(c.options) : [], timeLimit: c.timeLimit, scoring: c.scoring } }; }
    case "quiz_text": { const c = s.config; return { id, type: s.type, config: { question: c.question, timeLimit: c.timeLimit, scoring: c.scoring } }; }
    case "leaderboard": return { id, type: s.type, config: { title: s.config.title } };
    case "text": return { id, type: s.type, config: { heading: s.config.heading } };
    default: { const unhandled: never = s; return unhandled; } // a new slide type must decide what phones see
  }
}

/** Can participants see and upvote each other's texts on this slide right now? */
export const sharesTexts = (r: RoomView, s: Slide) =>
  roomSeesResults(r, s) && ((s.type === "qa" && s.config.upvoting) || (s.type === "open_ended" && s.config.voting));

/** Prepares what all phones share once, then returns a builder for one participant. */
export function audienceStates(r: RoomView): (pid: string) => AudienceState {
  const slide = currentSlide(r), here = onSlide(r, slide), p = r.presentation;
  const live = liveView(r.live), counts = countsFor(r, here), dto = slide ? audienceSlide(r, slide) : null, revision = slide ? r.revision(slide) : null;
  let shared: AudienceState["shared"] = null; const votes = new Map<string, string[]>();
  if (slide && sharesTexts(r, slide)) {
    const results = roomResults(r, slide, here);
    if (slide.type === "qa") shared = { kind: "qa", questions: (results as SlideResults["qa"]).questions };
    for (const x of here) for (const who of (x.payload.upvotes ?? []) as string[]) votes.set(who, [...(votes.get(who) ?? []), x.id]);
    if (slide.type === "open_ended") shared = { kind: "open_ended", items: (results as SlideResults["open_ended"]).items };
  }
  const reveals = slide && (isQuiz(slide) || slide.type === "leaderboard") && roomSeesResults(r, slide);
  const board = reveals ? leaderboard(ctx(r, published(r)), slide.id) : null;
  const rows = new Map(board?.map((b) => [b.participantId, b]));
  const byPerson = new Map<string, ResponseRecord[]>();
  for (const x of here) byPerson.set(x.participantId, [...(byPerson.get(x.participantId) ?? []), x]);

  return (pid) => {
    const me = r.participants.get(pid), mine = byPerson.get(pid) ?? [], row = rows.get(pid);
    return {
      t: "audience-state", title: p.title, theme: p.theme, total: p.slides.length, live, slide: dto, revision, counts,
      me: { name: me?.name ?? null, avatar: me?.avatar ?? "🙂" },
      mine: mine.map((x) => ({ id: x.id, elapsedMs: typeof x.payload.elapsedMs === "number" ? x.payload.elapsedMs : null })),
      votes: votes.get(pid) ?? [], shared,
      standing: board && {
        answer: isQuiz(slide!) ? { given: mine.length > 0, correct: (mine[0]?.points ?? 0) > 0, points: mine[0]?.points ?? 0 } : null,
        total: row?.points ?? 0, rank: row?.rank ?? 0, players: board.length,
      },
    };
  };
}
