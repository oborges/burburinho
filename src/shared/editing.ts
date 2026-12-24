// What an edit does to answers that already exist, and what a slide still needs before people see it.
// Pure: used by the editor and by the server (conflicts.ts, design/RESULTS-INTEGRITY.md).
import { isQuiz } from "./slides.ts";
import type { Item, Slide, SlideType } from "./types.ts";

/**
 * Results are calculated from stored answers and the slide as it is now. These parts of a slide give old answers their
 * meaning, so changing one of them rewrites past results. Everything else (wording, how results are drawn, what applies
 * to future answers only) does not. A new slide type does not compile until it is listed here.
 */
type Parts = { [K in SlideType]: (c: Extract<Slide, { type: K }>["config"]) => unknown };
const ids = (l: Item[]) => l.map((x) => x.id).sort(); // order is not structure: answers are stored by id
const STRUCTURE: Parts = {
  multiple_choice: (c) => [ids(c.options), c.multiple],
  word_cloud: () => null,
  open_ended: () => null,
  scales: (c) => [ids(c.statements), c.min, c.max],
  ranking: (c) => ids(c.items),
  qa: () => null,
  guess_number: (c) => [c.min, c.max, c.step, c.correct, c.tolerance],
  hundred_points: (c) => [ids(c.items), c.budget],
  grid_2x2: (c) => ids(c.statements),
  pin_on_image: (c) => c.image,
  quiz_choice: (c) => [ids(c.options), c.correctId],
  quiz_text: (c) => c.answers,
  leaderboard: () => null,
  text: () => null,
};
const structure = (s: Slide) => JSON.stringify((STRUCTURE[s.type] as (c: unknown) => unknown)(s.config));

/** True when answers given to `before` would be read differently under `after`. */
export const invalidatesResults = (before: Slide, after: Slide) => before.type !== after.type || structure(before) !== structure(after);

/** The quiz questions each leaderboard adds up. Moving or deleting one that has answers changes past standings. */
function standings(slides: readonly Slide[], counts: (id: string) => boolean) {
  const seen: string[] = [], out: Record<string, string> = {};
  for (const s of slides) { if (isQuiz(s) && counts(s.id)) seen.push(s.id); if (s.type === "leaderboard") out[s.id] = [...seen].sort().join(); }
  return out;
}
/** Leaderboards present before and after whose past totals would differ, given which slides have answers. */
export function changedStandings(before: readonly Slide[], after: readonly Slide[], answered: (id: string) => boolean): string[] {
  const a = standings(before, answered), b = standings(after, answered);
  return Object.keys(a).filter((id) => id in b && a[id] !== b[id]);
}

// ---------------------------------------------------------------- what is missing

export type Need = "question" | "heading" | "item" | "image" | "accepted" | "target" | "same";
/** `at` is the position of the item it is about. */
export type Issue = { need: Need; at?: number };

/** The list a slide is made of (answers, statements, items), or null. */
export function itemsOf(s: Slide): Item[] | null {
  const c = s.config;
  return "options" in c ? c.options : "statements" in c ? c.statements : "items" in c ? c.items : null;
}
export const withItems = (s: Slide, l: Item[]): Slide => {
  const key = "options" in s.config ? "options" : "statements" in s.config ? "statements" : "items";
  return { ...s, config: { ...s.config, [key]: l } } as Slide;
};

/** What people would see unfinished. Nothing here stops a presentation: the editor lists it. */
export function unfinished(s: Slide): Issue[] {
  const out: Issue[] = [], c = s.config, blank = (x: string) => !x.trim();
  if ("question" in c && blank(c.question)) out.push({ need: "question" });
  if (s.type === "text" && blank(s.config.heading)) out.push({ need: "heading" });
  const list = itemsOf(s) ?? [], seen = new Map<string, number>();
  list.forEach((it, at) => {
    if (blank(it.label)) return void out.push({ need: "item", at });
    const k = it.label.trim().toLowerCase();
    if (seen.has(k)) out.push({ need: "same", at }); else seen.set(k, at);
  });
  if (s.type === "pin_on_image" && !s.config.image) out.push({ need: "image" });
  if (s.type === "quiz_text" && s.config.answers.every(blank)) out.push({ need: "accepted" });
  if (s.type === "guess_number" && s.config.correct !== null && (s.config.correct < s.config.min || s.config.correct > s.config.max)) out.push({ need: "target" });
  return out;
}
