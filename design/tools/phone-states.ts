// Every state of the participant's page, and how to reach it with real messages and real taps. The pictures, the checks
// and the WebKit run all use this list, so they show the same thing.
import { TYPES } from "./stage-types.ts";

export type Step = { tap: string } | { type: [selector: string, text: string] } | { key: string } | { place: [selector: string, x: number, y: number] } | { slide: [selector: string, value: number] } | { say: object[] } | { link: "cut" | "stall" | "open" } | { wait: number } | { until: string } | { save: "question" | "answers" };
export type State = { id: string; name: string; /** Slide type in the fixture deck, or null for the gathering. */ on: string | null; path?: string; /** Somebody who never joined before, without a name. */ fresh?: boolean; /** Presenter messages before the phone opens. */ before?: object[]; steps?: Step[]; group: "join" | "choice" | "text" | "other" | "quiz" | "trouble" | "end" };
export const at = (type: string) => ({ t: "goto", index: TYPES.indexOf(type) });

const row = (n: number) => `.bb-answers button:nth-child(${n})`, SEND = ".bb-submit .bb-btn", SUBMIT = "form button[type=submit]";
const sent: Step = { until: ".bb-confirm" };
export const STATES: State[] = [
  { id: "join", name: "Join", on: null, path: "/", group: "join" },
  { id: "join-wrong", name: "Unknown code", on: null, path: "/", steps: [{ type: [".bb-code-input", "12345678"] }, { until: ".bb-field-error" }], group: "join" },
  { id: "gone", name: "Not available", on: null, path: "/fxnothinghere", group: "join" },
  { id: "waiting", name: "Waiting for the presenter", on: null, before: [{ t: "opening", on: true }], group: "join" },
  { id: "name", name: "Adding a name", on: null, before: [{ t: "opening", on: true }], steps: [{ tap: ".bb-phone-foot p .bb-phone-link" }, { until: ".bb-avatars" }], group: "join" },
  { id: "text", name: "Content slide", on: "text", group: "join" },

  { id: "single", name: "Single choice", on: "choice", group: "choice" },
  { id: "single-sending", name: "Sending", on: "choice", steps: [{ link: "stall" }, { tap: row(1) }, { wait: 300 }], group: "choice" },
  { id: "single-sent", name: "Confirmed", on: "choice", steps: [{ tap: row(1) }, sent], group: "choice" },
  { id: "multi", name: "Multiple choice", on: "multi", steps: [{ tap: row(1) }, { tap: row(3) }], group: "choice" },
  { id: "multi-sent", name: "Several answers confirmed", on: "multi", steps: [{ tap: row(1) }, { tap: row(3) }, { tap: SEND }, sent], group: "choice" },

  { id: "cloud", name: "Word cloud", on: "cloud", fresh: true, group: "text" },
  { id: "cloud-typed", name: "Three words typed", on: "cloud", fresh: true, steps: ["data quality", "skills", "budget"].map((w, i): Step => ({ type: [`.bb-phone-words .bb-field:nth-of-type(${i + 1}) .bb-input`, w] })), group: "text" },
  { id: "cloud-some", name: "One word sent", on: "cloud", fresh: true, steps: [{ type: [".bb-input", "data quality"] }, { tap: SEND }, sent], group: "text" },
  { id: "cloud-sent", name: "All words sent", on: "cloud", fresh: true, steps: [...["data quality", "skills", "budget"].map((w, i): Step => ({ type: [`.bb-phone-words .bb-field:nth-of-type(${i + 1}) .bb-input`, w] })), { tap: SEND }, sent], group: "text" },
  { id: "open", name: "Open answer", on: "open", steps: [{ type: [".bb-textarea", "Clear examples from teams like ours"] }], group: "text" },
  { id: "open-sent", name: "Open answer confirmed", on: "open", steps: [{ type: [".bb-textarea", "Clear examples from teams like ours"] }, { tap: SUBMIT }, sent], group: "text" },
  { id: "qa", name: "Q&A", on: "qa", group: "text" },
  { id: "qa-sent", name: "Question sent, vote given", on: "qa", steps: [{ type: [".bb-textarea", "Who owns the plan after this meeting?"] }, { tap: SUBMIT }, { until: "form [role=status] .bb-icon" }, { tap: ".bb-votes li:nth-child(1) button" }, { wait: 400 }], group: "text" },

  { id: "scales", name: "Scales", on: "scales", steps: [{ tap: ".bb-scalein:nth-child(1) button:nth-child(4)" }, { tap: ".bb-scalein:nth-child(2) button:nth-child(2)" }], group: "other" },
  { id: "scales-sent", name: "Scales confirmed", on: "scales", steps: [{ tap: ".bb-scalein:nth-child(1) button:nth-child(4)" }, { tap: SEND }, sent], group: "other" },
  { id: "ranking", name: "Ranking", on: "ranking", steps: [{ tap: ".bb-rankin ul li:nth-child(3) button" }, { tap: ".bb-rankin ul li:nth-child(1) button" }], group: "other" },
  { id: "ranking-sent", name: "Ranking confirmed", on: "ranking", steps: [{ tap: ".bb-rankin ul li:nth-child(3) button" }, { tap: ".bb-rankin ul li:nth-child(1) button" }, { tap: SEND }, sent], group: "other" },
  { id: "guess", name: "Guess the number, untouched", on: "guess", group: "other" },
  { id: "guess-set", name: "Guess the number", on: "guess", steps: [{ slide: [".bb-range", 0.62] }], group: "other" },
  { id: "points", name: "100 points", on: "points", steps: [...Array(8).fill({ tap: ".bb-pointsin li:nth-child(1) .bb-stepper :last-child" }), ...Array(5).fill({ tap: ".bb-pointsin li:nth-child(2) .bb-stepper :last-child" })], group: "other" },
  { id: "grid", name: "2×2 grid", on: "grid", steps: [{ place: [".bb-pad-face", 0.3, 0.25] }, { tap: ".bb-placelist li:nth-child(2) button" }, { place: [".bb-pad-face", 0.7, 0.4] }], group: "other" },
  { id: "pin", name: "Pin on image", on: "pin", steps: [{ place: [".bb-pad-face", 0.4, 0.45] }], group: "other" },

  { id: "quiz-name", name: "Who is playing", on: "quizlive", fresh: true, group: "quiz" },
  { id: "quiz-lobby", name: "Quiz lobby", on: "quizlive", fresh: true, steps: [{ type: [".bb-input", "Marina"] }, { tap: SUBMIT }, { until: ".bb-phone-face" }], group: "quiz" },
  { id: "quiz-countdown", name: "Countdown", on: "quizlive", fresh: true, steps: [{ type: [".bb-input", "Marina"] }, { tap: SUBMIT }, { until: ".bb-phone-face" }, { say: [{ t: "quiz-start" }] }, { until: ".bb-phone-count" }], group: "quiz" },
  { id: "quiz-question", name: "Answering", on: "quizlive", before: [{ t: "quiz-start" }], steps: [{ until: ".bb-qtimer" }], group: "quiz" },
  { id: "quiz-locked", name: "Answer locked", on: "quizlive", before: [{ t: "quiz-start" }], steps: [{ until: ".bb-qtimer" }, { wait: 900 }, { tap: row(3) }, { until: ".bb-answer-lock .bb-icon" }, { wait: 300 }], group: "quiz" },
  { id: "quiz-right", name: "Reveal, right", on: "quizlive", before: [{ t: "quiz-start" }], steps: [{ until: ".bb-qtimer" }, { wait: 900 }, { tap: row(3) }, { wait: 500 }, { say: [{ t: "next" }] }, { until: ".bb-phone-verdict" }], group: "quiz" },
  { id: "quiz-wrong", name: "Reveal, wrong", on: "quizlive", before: [{ t: "quiz-start" }], steps: [{ until: ".bb-qtimer" }, { wait: 900 }, { tap: row(1) }, { wait: 500 }, { say: [{ t: "next" }] }, { until: ".bb-phone-verdict" }], group: "quiz" },
  { id: "board", name: "Leaderboard", on: "board", group: "quiz" },

  { id: "closed", name: "Voting closed", on: "choice", steps: [{ say: [{ t: "set", responding: false }] }, { until: ".bb-submit .bb-phone-says" }], group: "trouble" },
  { id: "changed", name: "Question changed", on: "choice", steps: [{ save: "question" }, { until: ".bb-banner" }, { wait: 900 }], group: "trouble" },
  { id: "changed-refused", name: "Question changed while sending", on: "choice", steps: [{ link: "stall" }, { tap: row(2) }, { wait: 200 }, { save: "question" }, { link: "open" }, { until: ".bb-banner" }, { wait: 900 }], group: "trouble" },
  { id: "vote-waiting", name: "Vote on its way", on: "qa", steps: [{ link: "stall" }, { tap: ".bb-votes li:nth-child(1) button" }, { wait: 300 }], group: "trouble" },
  { id: "vote-offline", name: "Vote waiting for the connection", on: "qa", steps: [{ link: "stall" }, { tap: ".bb-votes li:nth-child(1) button" }, { wait: 200 }, { link: "cut" }, { until: ".bb-conn" }], group: "trouble" },
  { id: "vote-lost", name: "Vote not counted", on: "qa", steps: [{ link: "stall" }, { tap: ".bb-votes li:nth-child(1) button" }, { wait: 200 }, { link: "cut" }, { say: [at("choice")] }, { link: "open" }, { until: ".bb-banner" }, { wait: 300 }], group: "trouble" },
  { id: "offline", name: "Connection lost", on: "choice", steps: [{ link: "cut" }, { until: ".bb-conn" }], group: "trouble" },
  { id: "offline-waiting", name: "Answer waiting for the connection", on: "choice", steps: [{ link: "cut" }, { until: ".bb-conn" }, { tap: row(1) }, { until: ".bb-conn" }], group: "trouble" },
  { id: "restored", name: "Connected again, answer confirmed", on: "choice", steps: [{ link: "cut" }, { until: ".bb-conn" }, { tap: row(1) }, { until: ".bb-conn" }, { link: "open" }, { tap: ".bb-conn-retry" }, { until: ".bb-confirm" }], group: "trouble" },
  { id: "moved", name: "The presenter moved on first", on: "choice", steps: [{ link: "cut" }, { until: ".bb-conn" }, { tap: row(1) }, { say: [at("cloud")] }, { link: "open" }, { until: ".bb-banner" }, { wait: 300 }], group: "trouble" },
  { id: "slow", name: "No confirmation yet", on: "choice", steps: [{ link: "stall" }, { tap: row(1) }, { wait: 6400 }], group: "trouble" },

  { id: "ended", name: "Session ended", on: "choice", steps: [{ say: [{ t: "end", on: true }] }, { until: ".bb-wordmark" }], group: "end" },
  { id: "new-session", name: "New session", on: "choice", steps: [{ say: [{ t: "new-session" }] }, { until: ".bb-banner" }], group: "end" },
];
