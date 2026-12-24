// A workspace of any size with believable content: Concept D's eight decks first, then more of the same office's work.
// Every cover is a real slide with answers from no more people than joined.
import type { Slide, ThemeId } from "../../src/shared/types.ts";

type Source = { slide: Slide; answers: any[]; meta: object[] };
const NOW = Date.UTC(2027, 0, 15, 14, 0, 0), MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
type Row = [title: string, cover: string, question: string | null, slides: number, people: number | null, edited: number, theme?: ThemeId];

// Concept D's own eight, in its order (content.ts DECKS), with its slide and people counts.
const FIRST: Row[] = [
  ["Cloud & AI Strategy 2027", "choice", null, 9, 148, 16 * MIN],
  ["Partner Kickoff 2027", "text", null, 3, null, 3 * HOUR],
  ["Q1 Engineering All-Hands", "cloud", null, 12, 212, DAY],
  ["Platform Security Workshop", "quiz", "What share of our workloads already runs in the cloud?", 14, 36, 4 * DAY],
  ["Customer Advisory Board, Lisbon", "scales", null, 7, 24, 35 * DAY],
  ["Onboarding: Week One", "open", null, 8, 18, 41 * DAY],
  ["Sprint 48 Retrospective", "ranking", null, 5, 9, 44 * DAY],
  ["Data & AI Town Hall", "qa", null, 6, 1840, 48 * DAY],
];
const MORE: Row[] = [
  ["Support team weekly", "choice", "Which topic needs the most time today?", 4, 14, 2 * DAY],
  ["Design review: mobile checkout", "grid", null, 6, 11, 3 * DAY, "midnight"],
  ["Data literacy course, session 3", "guess", null, 11, 42, 5 * DAY],
  ["Untitled presentation", "empty", null, 1, null, 5 * DAY + HOUR],
  ["Office move: pick your floor", "pin", null, 3, 60, 6 * DAY],
  ["Q1 budget priorities", "points", null, 5, 16, 8 * DAY],
  ["Hiring panel calibration", "scales", "How confident are you in each area?", 6, 7, 10 * DAY],
  ["Security awareness quiz", "quiztext", null, 10, 96, 12 * DAY, "ember"],
  ["Roadmap feedback, partners", "ranking", "Rank what we should ship first", 8, 31, 15 * DAY],
  ["New year team lunch", "choice", "Where should we eat?", 2, 23, 17 * DAY, "meadow"],
  ["Leadership offsite, day two", "open", "What should we start doing?", 9, 19, 20 * DAY],
  ["Incident review: December 3", "qa", "What is still unclear?", 5, 28, 25 * DAY, "midnight"],
  ["Sales enablement: pricing changes and what to say about them", "cloud", "One word customers use about pricing", 13, 77, 28 * DAY],
  ["Accessibility training", "choice", "Who has tested with a screen reader?", 12, 45, 33 * DAY],
  ["Product discovery workshop", "grid", "Place each idea by reach and cost", 7, 12, 37 * DAY, "meadow"],
  ["Sprint 47 Retrospective", "cloud", "The last two weeks in one word", 5, 10, 58 * DAY],
  ["Customer Advisory Board, São Paulo", "scales", null, 7, 27, 64 * DAY],
  ["Analytics guild: October", "guess", "How many dashboards were opened last month?", 4, 33, 80 * DAY],
  ["Migration readiness check", "ranking", "Which systems should move first?", 9, 15, 90 * DAY],
  ["Summer interns: final demos", "qa", null, 4, 52, 120 * DAY],
  ["Annual survey results", "text", null, 16, null, 150 * DAY],
  ["Cloud & AI Strategy 2026", "choice", "Which investment paid off most?", 11, 131, 380 * DAY],
];
const TRASH: Row[] = [
  ["Cloud strategy, first draft", "choice", "Which option do you prefer?", 4, null, 22 * DAY],
  ["Sprint 41 Retrospective", "cloud", "Sprint 41 in one word", 5, 8, 130 * DAY],
  ["Old partner kickoff", "text", null, 6, 40, 340 * DAY],
];
const OPTIONS: Record<string, string[]> = {
  "Which topic needs the most time today?": ["Billing queue", "Outage follow-up", "Shift swaps", "Tooling"],
  "Where should we eat?": ["Thai", "Pizza", "Tacos", "Sushi"],
  "Who has tested with a screen reader?": ["Every release", "Once or twice", "Never", "Not my role"],
  "Which investment paid off most?": ["Data platform", "Hybrid cloud", "Training", "Security"],
  "Which option do you prefer?": ["One provider", "Two providers", "Stay on premises", "Not sure"],
};
const ROUTINE = ["Support team weekly", "Analytics guild", "Design review", "Architecture forum", "Customer interviews", "Team health check", "Product demo"];
const COVERS = ["choice", "cloud", "open", "scales", "ranking", "qa", "points"];
const MONTHS = ["December", "November", "October", "September", "August", "July", "June", "May", "April", "March"];

export function workspaceDecks(all: Source[], n: number) {
  const of = (id: string) => all.find((e) => e.slide.id === id)!;
  const rest: Row[] = Array.from({ length: 70 }, (_, i) => [`${ROUTINE[i % 7]}, ${MONTHS[Math.floor(i / 7)]} 2026`, COVERS[(i * 3) % 7], null, 3 + ((i * 5) % 9), 8 + ((i * 13) % 60), (160 + i * 3) * DAY]);
  const rows = [...FIRST, ...MORE, ...rest].slice(0, n);
  const build = ([title, cover, question, count, people, edited, theme = "daylight"]: Row, k: number, deletedAt: number | null) => {
    const src = of(cover), slide = structuredClone(src.slide) as any;
    if (question) slide.config.question = question;
    if (question && OPTIONS[question]) slide.config.options = OPTIONS[question].map((label, i) => ({ id: `o${i + 1}`, label }));
    // The security deck's cover is Concept D's: an estimate in four steps, shown as ordinary multiple choice.
    const isQuiz = cover === "quiz" && question;
    if (isQuiz) Object.assign(slide, { id: "estimate", type: "multiple_choice", config: { question, options: slide.config.options, multiple: false, showPercent: true, chart: "bars" } });
    const opening = { id: "opening", type: "text", config: { heading: title, body: "" } } as Slide;
    const others = all.filter((e) => e.slide.id !== cover && !["text", "maxq", "empty", "quizlive", "ten"].includes(e.slide.id)).map((e) => e.slide);
    const slides = cover === "text" || cover === "empty" ? [cover === "text" ? opening : slide, ...others] : [opening, slide, ...others];
    const answers = (isQuiz ? src.answers.map((a) => ({ choices: [a.choice] })) : src.answers);
    const limit = cover === "open" || cover === "qa" ? answers.length : Math.min(answers.length, people ?? 0);
    const updatedAt = NOW - edited;
    return {
      id: deletedAt ? `trash${k + 1}` : `ws${k + 1}`, title, theme, code: String((deletedAt ? 31000000 : 48217305) + k * 1117), slides: slides.slice(0, count), cover: slide.id as string,
      updatedAt, people, presentedAt: updatedAt + (k === 0 && !deletedAt ? 2 * MIN : Math.min(DAY, edited / 2)),
      answers: people ? Array.from({ length: limit }, (_, i) => answers[Math.floor((i * answers.length) / limit)]) : [], meta: src.meta, deletedAt,
    };
  };
  return [...rows.map((r, k) => build(r, k, null)), ...(n ? TRASH.map((r, k) => build(r, k, NOW - [2 * HOUR, 9 * DAY, 52 * DAY][k])) : [])];
}
