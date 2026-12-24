// The WebSocket contract. One state message per role, each with its own types and only the fields that role may see.
//
// Rules:
// - Nothing here extends, intersects or re-exports a stored type that carries private fields (Slide, Presentation,
//   ResponseRecord, Participant). A new private field in types.ts therefore cannot reach a client by itself.
// - `null` means "the server is withholding this", never "zero".
// - The builders are in src/server/projections.ts; the visibility matrix is in design/reviews/phase6/step-2b.md.
import type { Item, QuizPhase, Slide, SlideType, ThemeId } from "./types.ts";

// ---------- live state, shared by every role ----------
export type LiveView = {
  slideIndex: number;
  showResults: boolean;
  responding: boolean;
  quiz: { slideId: string; phase: QuizPhase; startedAt: number; endsAt: number } | null;
  countdownEndsAt: number | null;
  qaVisible: boolean;
  showJoin: boolean;
  /** The gathering before the first slide. `slide` is null for the room while it lasts. */
  opening: boolean;
  /** The closing after the last one. `slide` is null here too. */
  ended: boolean;
  joinLarge: boolean;
};

/** `responded` counts distinct people on the current slide; `participants` everyone connected or already answered. */
export type Counts = { participants: number; responded: number };

// ---------- slides ----------
type ConfigUnion<C extends Record<SlideType, object>, T extends SlideType = SlideType> = { [K in T]: { id: string; type: K; config: C[K] } }[T];

/** What the room may see on the projector. Answers are null until revealed. */
export type ProjectorConfigs = {
  multiple_choice: { question: string; options: Item[]; multiple: boolean; showPercent: boolean; chart: "dots" | "bars" | "donut" };
  word_cloud: { question: string };
  open_ended: { question: string; voting: boolean };
  scales: { question: string; statements: Item[]; min: number; max: number; minLabel: string; maxLabel: string };
  ranking: { question: string; items: Item[] };
  qa: { question: string };
  guess_number: { question: string; min: number; max: number; correct: number | null };
  hundred_points: { question: string; items: Item[] };
  grid_2x2: { question: string; statements: Item[]; xLabel: string; yLabel: string };
  pin_on_image: { question: string; image: string };
  /** `options` is empty until the question opens. */
  quiz_choice: { question: string; options: Item[]; correctId: string | null; timeLimit: number };
  quiz_text: { question: string; answers: string[] | null; timeLimit: number };
  leaderboard: { title: string };
  text: { heading: string; body: string };
};
export type ProjectorSlide<T extends SlideType = SlideType> = ConfigUnion<ProjectorConfigs, T>;

/** What one participant needs to answer. Correct answers have no field here at all. */
export type AudienceConfigs = {
  multiple_choice: { question: string; options: Item[]; multiple: boolean };
  word_cloud: { question: string; maxPerPerson: number };
  open_ended: { question: string; multiple: boolean; voting: boolean };
  scales: { question: string; statements: Item[]; min: number; max: number; minLabel: string; maxLabel: string; skippable: boolean };
  ranking: { question: string; items: Item[] };
  qa: { question: string; upvoting: boolean };
  guess_number: { question: string; min: number; max: number; step: number };
  hundred_points: { question: string; items: Item[]; budget: number };
  grid_2x2: { question: string; statements: Item[]; xLabel: string; yLabel: string; skippable: boolean };
  pin_on_image: { question: string; image: string };
  /** `options` is empty until the question opens. */
  quiz_choice: { question: string; options: Item[]; timeLimit: number; scoring: "time" | "fixed" };
  quiz_text: { question: string; timeLimit: number; scoring: "time" | "fixed" };
  leaderboard: { title: string };
  text: { heading: string };
};
export type AudienceSlide<T extends SlideType = SlideType> = ConfigUnion<AudienceConfigs, T>;

// ---------- results ----------
export type TextResult = { id: string; text: string; upvotes: number };
export type QaResult = TextResult & { answered: boolean };
export type BoardRow = { rank: number; name: string; avatar: string; points: number; gained: number };

/** Results as drawn on a slide. No participant ids and no timestamps in any of them. */
export type SlideResults = {
  multiple_choice: { counts: Record<string, number>; voters: number };
  word_cloud: { words: { text: string; count: number }[] };
  open_ended: { items: TextResult[] };
  scales: { statements: { id: string; n: number; mean: number | null; hist: number[] }[] };
  ranking: { scores: Record<string, number>; voters: number };
  qa: { questions: QaResult[] };
  /** `within` is withheld together with the target. */
  guess_number: { n: number; hist: number[]; within: number | null; mean: number | null; median: number | null };
  hundred_points: { totals: Record<string, number>; voters: number };
  grid_2x2: { statements: { id: string; n: number; points: { x: number; y: number }[]; mean: { x: number; y: number } | null }[] };
  pin_on_image: { n: number; pins: { x: number; y: number }[] };
  /** Only `answered` is filled before the reveal. */
  quiz_choice: { answered: number; counts: Record<string, number> | null };
  quiz_text: { answered: number; correct: number | null; wrong: number | null };
  leaderboard: { rows: BoardRow[] };
  text: null;
};
export type AnyResults = SlideResults[SlideType];

// ---------- state messages, one per role ----------
/** Authorized presenter: the whole deck with notes and answers, and results whether or not the room sees them. */
export type PresenterState = {
  t: "presenter-state";
  presentation: { id: string; title: string; theme: ThemeId; code: string; slug: string; slides: Slide[] };
  live: LiveView;
  counts: Counts;
  results: AnyResults;
  /** When a presenter or projector window first opened in this session. */
  startedAt: number | null;
};

/** Projector: the current slide as the room may see it. `results` is null while hidden. */
export type ProjectorState = {
  t: "projector-state";
  /** Only during the opening and the closing, which print it. */
  title: string | null;
  theme: ThemeId;
  total: number; // slides in the deck, for the progress line
  join: { code: string; slug: string; base: string | null };
  live: LiveView;
  slide: ProjectorSlide | null;
  counts: Counts;
  results: AnyResults;
};

/** One participant's phone. */
export type AudienceState = {
  t: "audience-state";
  title: string;
  theme: ThemeId;
  total: number;
  live: LiveView;
  slide: AudienceSlide | null;
  /** The version of the question in `slide`, to send back with the answer. Opaque; null when nothing can be answered. */
  revision: string | null;
  counts: Counts;
  me: { name: string | null; avatar: string };
  /** My own answers on this slide: enough to know what was sent. Never points or correctness. */
  mine: { id: string; elapsedMs: number | null }[];
  /** The texts in `shared` this person voted for, by id. Only their own votes: who else voted reaches nobody. */
  votes: string[];
  /** Other people's texts, only where upvoting is on and results are visible. */
  shared: { kind: "open_ended"; items: TextResult[] } | { kind: "qa"; questions: QaResult[] } | null;
  /** Only after the quiz reveal or on a leaderboard slide. `answer` is null on the leaderboard. */
  standing: { answer: { given: boolean; correct: boolean; points: number } | null; total: number; rank: number; players: number } | null;
};

/**
 * `changed`: the question is not the one this answer was given to. `outdated`: the page did not say which one it was.
 * `moved`: another slide is on screen. `invalid`: the answer itself. `failed`: the server's fault, worth trying again.
 */
export type AckCode = "changed" | "outdated" | "moved" | "closed" | "time" | "opening" | "ended" | "invalid" | "failed";
export type ServerMsg =
  | PresenterState
  | ProjectorState
  | AudienceState
  | { t: "ack"; id: string; ok: boolean; error?: string; /** Why not, for the phone to act on and to say in its own language. */ code?: AckCode }
  /** The server's word on one vote. `on` is how it stands now; `n` is the number the phone gave the request. */
  | { t: "vote"; responseId: string; n: number; ok: boolean; on: boolean; code?: AckCode }
  | { t: "reaction"; emoji: string }
  /** The answer to a `beat`, on the same connection and to nobody else. */
  | { t: "beat" }
  | { t: "error"; error: string };

// ---------- client messages ----------
export type HelloMsg =
  | { t: "hello-presenter"; presentationId: string } // needs the presenter login, not just the id
  | { t: "hello-projector"; token: string } // token from POST /api/presentations/:id/projector
  | { t: "hello-audience"; slug: string; deviceId: string };
export type PresenterMsg =
  | { t: "goto"; index: number }
  | { t: "next" }
  | { t: "prev" }
  | { t: "set"; showResults?: boolean; responding?: boolean; qaVisible?: boolean; showJoin?: boolean; joinLarge?: boolean }
  | { t: "opening"; on: boolean }
  | { t: "end"; on: boolean }
  | { t: "countdown"; seconds: number | null }
  | { t: "quiz-start" }
  | { t: "clear-slide" }
  | { t: "new-session" }
  | { t: "qa-answered"; responseId: string; answered: boolean };
export type AudienceMsg =
  /** `revision` comes with the question. Optional only because pages from before it exist: without it the answer is refused. */
  | { t: "respond"; id: string; slideId: string; payload: unknown; revision?: string }
  /**
   * `on` says how the vote should stand, so the same message sent twice changes nothing. `n` grows with every request of
   * `from` (one tab): one that arrives late, after a newer one, is not applied. Without `on` (pages from before) it toggles.
   */
  | { t: "upvote"; responseId: string; on?: boolean; from?: string; n?: number }
  | { t: "react"; emoji: string }
  | { t: "profile"; name: string; avatar: string };
/** "Is this connection alive?", from a presenter or projector page that has heard nothing for a while. Changes nothing. */
export type BeatMsg = { t: "beat" };
/** Besides its hello, the projector sends only beats. */
export type ClientMsg = HelloMsg | PresenterMsg | AudienceMsg | BeatMsg;

/** WebSocket close codes. */
export const CLOSE = { newSession: 4000, ended: 4004 } as const;
