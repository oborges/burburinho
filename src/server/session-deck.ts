// The slides of one session as the room had them, put together from what was stored while it ran. Pure, so every case can
// be tested. Results, CSV and leaderboards of a session take their slides from here. Design: design/RESULTS-INTEGRITY.md part 3.
import type { Presentation, Slide } from "../shared/types.ts";
import { itemsOf } from "../shared/editing.ts";

export type Deck = Pick<Presentation, "title" | "theme" | "slides">;
/** One version of a slide that was on screen, and how many people answered that version. */
export type Shown = { slideId: string; version: number; slide: Slide; shownAt: number; people: number };
/** `shown`: it was on screen. `unseen`: part of the deck, never on screen. `removed`: on screen, then deleted while the session was open. */
export type DeckSlide = {
  /** With the words people answered; when they answered several versions, the last of those. Never words that nobody answered while others were. */
  slide: Slide; state: "shown" | "unseen" | "removed";
  /** Different words people answered to, oldest first, with the versions that had them. Empty when everybody read the same. */
  wordings: { slide: Slide; people: number; versions: number[] }[];
};

/** Everything on a slide that tells a person what an answer means. Spaces aside, two versions with the same words are the same question. */
export function wordsOf(s: Slide): string {
  const c = s.config as Record<string, unknown>, clean = (x: unknown) => String(x ?? "").trim().replace(/\s+/g, " ");
  return JSON.stringify([s.type, ...["question", "minLabel", "maxLabel", "xLabel", "yLabel"].map((k) => clean(c[k])), (itemsOf(s) ?? []).map((i) => [i.id, clean(i.label)])]);
}

export function sessionDeck(started: Deck, latest: Deck, shown: readonly Shown[]): DeckSlide[] {
  const versions = new Map<string, Shown[]>();
  for (const v of [...shown].sort((a, b) => a.version - b.version)) versions.set(v.slideId, [...(versions.get(v.slideId) ?? []), v]);
  const order = latest.slides.map((s) => s.id), was = started.slides.map((s) => s.id);
  // Slides that were on screen and are gone: each goes back after the slide it followed at the start, or, when it was
  // added during the session, after the one that was on screen before it.
  const firstSeen = [...versions].sort((a, b) => a[1][0].shownAt - b[1][0].shownAt).map(([id]) => id);
  const gone = firstSeen.filter((id) => !order.includes(id)).sort((a, b) => (was.indexOf(a) + 1 || Infinity) - (was.indexOf(b) + 1 || Infinity) || 0);
  const removed = new Set(gone);
  for (const id of gone) {
    const line = was.includes(id) ? was : firstSeen, before = line.slice(0, line.indexOf(id)).findLast((x) => order.includes(x));
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, id);
  }
  return order.map((id): DeckSlide => {
    const seen = versions.get(id);
    if (!seen) return { slide: latest.slides.find((s) => s.id === id)!, state: "unseen", wordings: [] };
    // Structure cannot change once people answered, but words can, and they decide what an answer means. So answers are
    // shown under words that were answered. Among versions with those same words the newest one says how to draw them.
    const read = new Map<string, DeckSlide["wordings"][number]>();
    for (const v of seen) if (v.people) { const key = wordsOf(v.slide), had = read.get(key); read.set(key, { slide: v.slide, people: (had?.people ?? 0) + v.people, versions: [...(had?.versions ?? []), v.version] }); }
    const last = seen.findLast((v) => v.people), words = last && wordsOf(last.slide);
    const slide = (last ? seen.findLast((v) => wordsOf(v.slide) === words)! : seen.at(-1)!).slide;
    return { slide, state: removed.has(id) ? "removed" : "shown", wordings: read.size > 1 ? [...read.values()] : [] };
  });
}
