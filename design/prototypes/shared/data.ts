// Identical sample data for every concept. Change it here, never per concept.

export type Option = { id: string; letter: string; label: string; votes: number };
export type SlideKind = "title" | "choice" | "cloud" | "scales" | "qa" | "quiz";
export type SlideData =
  | { id: string; kind: "title"; title: string; subtitle: string }
  | { id: string; kind: "choice"; question: string; options: Option[] }
  | { id: string; kind: "cloud"; question: string; words: [string, number][] }
  | { id: string; kind: "scales"; question: string; rows: [string, number][]; min: string; max: string }
  | { id: string; kind: "qa"; question: string; items: [string, number][] }
  | { id: string; kind: "quiz"; question: string; options: Option[]; correct: string };

export const PARTICIPANTS = 148;
export const RESPONSES = 126;
export const JOIN_HOST = "burburinho.app"; // placeholder product domain
export const JOIN_CODE = "4821 7305";
export const JOIN_URL = `https://${JOIN_HOST}/48217305`;

export const QUESTION = "Which technology will have the greatest impact on your organization?";
export const OPTIONS: Option[] = [
  { id: "genai", letter: "A", label: "Generative AI", votes: 52 },
  { id: "hybrid", letter: "B", label: "Hybrid Cloud", votes: 34 },
  { id: "quantum", letter: "C", label: "Quantum Computing", votes: 14 },
  { id: "cyber", letter: "D", label: "Cybersecurity", votes: 26 },
];

export const MAIN_SLIDES: SlideData[] = [
  { id: "s1", kind: "title", title: "Cloud & AI Strategy 2027", subtitle: "Leadership offsite · Day 1" },
  { id: "s2", kind: "choice", question: QUESTION, options: OPTIONS },
  { id: "s3", kind: "cloud", question: "In one word, what slows AI adoption down?", words: [["data quality", 31], ["skills", 24], ["governance", 19], ["cost", 17], ["trust", 15], ["legacy", 12], ["security", 11], ["budget", 8], ["talent", 7], ["culture", 6], ["latency", 4], ["vendors", 3]] },
  { id: "s4", kind: "scales", question: "How ready is your team?", rows: [["Data platform", 3.4], ["AI literacy", 2.6], ["Security posture", 3.9]], min: "Not ready", max: "Fully ready" },
  { id: "s5", kind: "quiz", question: "What share of our workloads already runs in the cloud?", options: [{ id: "q1", letter: "A", label: "About 25%", votes: 21 }, { id: "q2", letter: "B", label: "About 45%", votes: 58 }, { id: "q3", letter: "C", label: "About 65%", votes: 33 }, { id: "q4", letter: "D", label: "About 85%", votes: 9 }], correct: "q3" },
  { id: "s6", kind: "qa", question: "Questions for the CTO", items: [["How will we fund the GPU capacity next year?", 41], ["Which teams pilot the internal assistant first?", 27], ["Do we keep a sovereign-cloud option for EU data?", 22]] },
];

export type Deck = { id: string; title: string; slides: number; people: number | null; lastRun: string; owner: string; cover: SlideData; status: "live" | "ready" | "draft" };

export const DECKS: Deck[] = [
  { id: "cloud27", title: "Cloud & AI Strategy 2027", slides: 6, people: 148, lastRun: "Live now", owner: "Marina Duarte", cover: MAIN_SLIDES[1], status: "live" },
  { id: "allhands", title: "Q1 Engineering All-Hands", slides: 9, people: 212, lastRun: "Jan 14", owner: "Marina Duarte", cover: MAIN_SLIDES[2], status: "ready" },
  { id: "secwork", title: "Platform Security Workshop", slides: 12, people: 36, lastRun: "Jan 9", owner: "Kofi Mensah", cover: MAIN_SLIDES[4], status: "ready" },
  { id: "cab", title: "Customer Advisory Board, Lisbon", slides: 7, people: 24, lastRun: "Dec 11", owner: "Ana Souza", cover: MAIN_SLIDES[3], status: "ready" },
  { id: "townhall", title: "Data & AI Town Hall", slides: 5, people: 390, lastRun: "Nov 28", owner: "Marina Duarte", cover: MAIN_SLIDES[5], status: "ready" },
  { id: "kickoff", title: "Partner Kickoff 2027", slides: 3, people: null, lastRun: "Not presented yet", owner: "Ana Souza", cover: MAIN_SLIDES[0], status: "draft" },
];

export const SLIDE_KIND_LABEL: Record<SlideKind, string> = { title: "Title", choice: "Multiple choice", cloud: "Word cloud", scales: "Scales", qa: "Q&A", quiz: "Quiz" };
