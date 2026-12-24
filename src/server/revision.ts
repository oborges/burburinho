// Which version of a question an answer belongs to.
//
// The server gives each phone an opaque mark with the question, and the phone sends it back with the answer. An answer
// counts only under the question it was given to: same session, same slide, same voting round, same words.
// - It covers everything a participant reads or chooses from, and the quiz rules they are told (time and scoring).
// - It does not cover a right answer, a tolerance or the target: a mark that changes when nothing on the phone changed
//   would tell people that the right answer was edited.
// - It is keyed with the session id, which phones never receive. Nobody can guess hidden quiz answers by trying texts.
// - It is calculated, not stored, so it survives a restart; a question edited and edited back is the same question.
import { createHmac } from "node:crypto";
import type { Item, Slide, SlideType } from "../shared/types.ts";

type Asked = { [K in SlideType]: (c: Extract<Slide, { type: K }>["config"]) => unknown[] | null };
const list = (l: Item[]) => l.map((i) => [i.id, words(i.label)]); // the order is part of what people read
const words = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " "); // a space added while typing is not a new question
/** Left out on purpose: how many answers one person may send, skipping, upvoting, charts. They do not change what an answer means. */
const ASKED: Asked = {
  multiple_choice: (c) => [words(c.question), list(c.options), c.multiple],
  word_cloud: (c) => [words(c.question)],
  open_ended: (c) => [words(c.question)],
  scales: (c) => [words(c.question), list(c.statements), c.min, c.max, words(c.minLabel), words(c.maxLabel)],
  ranking: (c) => [words(c.question), list(c.items)],
  qa: (c) => [words(c.question)],
  guess_number: (c) => [words(c.question), c.min, c.max, c.step],
  hundred_points: (c) => [words(c.question), list(c.items), c.budget],
  grid_2x2: (c) => [words(c.question), list(c.statements), words(c.xLabel), words(c.yLabel)],
  pin_on_image: (c) => [words(c.question), c.image],
  quiz_choice: (c) => [words(c.question), list(c.options), c.timeLimit, c.scoring],
  quiz_text: (c) => [words(c.question), c.timeLimit, c.scoring],
  leaderboard: () => null,
  text: () => null,
};

/** Null for a slide that takes no answers. `round` goes up when the presenter deletes the answers of a slide. */
export function revisionOf(sessionId: string, slide: Slide, round = 0): string | null {
  const asked = (ASKED[slide.type] as (c: unknown) => unknown[] | null)(slide.config);
  return asked && createHmac("sha256", sessionId).update(JSON.stringify([slide.id, slide.type, round, asked])).digest("base64url").slice(0, 16);
}
