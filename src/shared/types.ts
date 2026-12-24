// Domain types: what the server stores and works with. They never travel to the projector or to phones;
// what each role receives is defined in protocol.ts and built field by field in src/server/projections.ts.

export type Item = { id: string; label: string };

export type SlideConfigs = {
  multiple_choice: { question: string; options: Item[]; multiple: boolean; showPercent: boolean; chart: "dots" | "bars" | "donut" };
  word_cloud: { question: string; maxPerPerson: number };
  open_ended: { question: string; multiple: boolean; voting: boolean };
  scales: { question: string; statements: Item[]; min: number; max: number; minLabel: string; maxLabel: string; skippable: boolean };
  ranking: { question: string; items: Item[] };
  qa: { question: string; upvoting: boolean };
  guess_number: { question: string; min: number; max: number; step: number; correct: number | null; tolerance: number };
  hundred_points: { question: string; items: Item[]; budget: number };
  grid_2x2: { question: string; statements: Item[]; xLabel: string; yLabel: string; skippable: boolean };
  pin_on_image: { question: string; image: string };
  quiz_choice: { question: string; options: Item[]; correctId: string; timeLimit: number; scoring: "time" | "fixed" };
  quiz_text: { question: string; answers: string[]; timeLimit: number; scoring: "time" | "fixed" };
  leaderboard: { title: string };
  text: { heading: string; body: string };
};

export type SlideType = keyof SlideConfigs;

export type Slide<T extends SlideType = SlideType> = {
  [K in T]: { id: string; type: K; config: SlideConfigs[K]; notes?: string };
}[T];

/** Saved in presentations: ids are only ever added. */
export const THEMES = ["daylight", "midnight", "meadow", "ember", "sea", "lagoon", "mango", "guava", "grape", "contrast"] as const;
export type ThemeId = (typeof THEMES)[number];

export type Presentation = {
  id: string;
  title: string;
  theme: ThemeId;
  slides: Slide[];
  code: string; // 8-digit join code
  slug: string; // short audience URL slug
  createdAt: number;
  updatedAt: number;
};

export type Participant = { id: string; name: string | null; avatar: string };

export type ResponseRecord = {
  id: string;
  slideId: string;
  participantId: string;
  payload: any;
  points: number;
  meta: { answered?: boolean; hidden?: boolean };
  createdAt: number;
};

/** "3, 2, 1" before a quiz question opens. Phones use it to find out how far their clock is off. */
export const QUIZ_COUNTDOWN_MS = 3000;

export type QuizPhase = "lobby" | "countdown" | "question" | "reveal";

export type LiveState = {
  sessionId: string;
  slideIndex: number;
  showResults: boolean;
  responding: boolean;
  quiz: { slideId: string; phase: QuizPhase; startedAt: number; endsAt: number } | null;
  countdownEndsAt: number | null;
  qaVisible: boolean;
  showJoin: boolean; // compact join card on the projector
  /** People are gathering: the stage shows the opening, not the slide. Nothing can be answered yet. */
  opening: boolean;
  /** The presenter ended the session: the room sees the closing, and nothing can be answered. Only Resume (`end` off) or a new session changes that. */
  ended: boolean;
  /** The presenter enlarged the join details for a moment. Ends with the next slide; never saved. */
  joinLarge: boolean;
};

export const REACTIONS = ["👍", "❤️", "😂", "🎉", "❓"] as const;
