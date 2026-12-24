// Builds the presenter's workspace list from stored presentations and their latest session.
import { aggregate, isInteractive, slideTitle } from "../shared/slides.ts";
import type { Presentation, ResponseRecord, Slide } from "../shared/types.ts";
import type { Cover, WorkspaceItem } from "../shared/workspace.ts";
import { invalidatesResults } from "../shared/editing.ts";
import { decks, sessions } from "./db.ts";
import { sessionDeck, wordsOf } from "./session-deck.ts";
import { resultsDto } from "./projections.ts";

const withoutNotes = (s: Slide) => ({ id: s.id, type: s.type, config: s.config }) as Slide;

export function coverOf(slide: Slide, responses: ResponseRecord[]): Cover {
  // A leaderboard needs the whole session; as a cover it shows its title only.
  const results = responses.length && isInteractive(slide) ? resultsDto(slide, aggregate(slide, responses, { all: responses, slides: [slide], participants: new Map() }), true) : null;
  return { slide: withoutNotes(slide), results };
}

export function workspaceItem(p: Presentation): WorkspaceItem {
  const last = sessions.lastJoined(p.id);
  // The cover is the first question people answered, drawn with their answers. Before that, the first slide.
  const answered = last ? sessions.answeredSlides(last.id) : new Set<string>();
  // A question changed since then, in its structure or in its words, is another question: those answers do not belong on it.
  const kept = answered.size ? decks.get(last!.id) : null, then = new Map(kept && sessionDeck(kept.started, kept.latest, kept.shown).map((d) => [d.slide.id, d]));
  for (const s of p.slides) { const d = then.get(s.id); if (d && (d.wordings.length || wordsOf(d.slide) !== wordsOf(s) || invalidatesResults(d.slide, s))) answered.delete(s.id); }
  const slide = p.slides.find((s) => answered.has(s.id) && isInteractive(s)) ?? p.slides[0];
  return {
    id: p.id, title: p.title, theme: p.theme, code: p.code, slug: p.slug, updatedAt: p.updatedAt,
    slideTitles: p.slides.map(slideTitle),
    cover: slide ? coverOf(slide, last && answered.has(slide.id) ? sessions.slideResponses(last.id, slide.id) : []) : null,
    presented: last ? { at: last.joinedAt, people: last.people } : null,
  };
}
