// Why a save was refused (HTTP 409), in terms the editor can act on. Used by the server inside the transaction that
// stores a presentation, and by the editor to read the answer. Rules: editing.ts. Design: design/RESULTS-INTEGRITY.md.
import { changedStandings, invalidatesResults } from "./editing.ts";
import type { Presentation, Slide } from "./types.ts";

/**
 * Only answers an edit can still reach count: the open session, and sessions that kept no copy of their slides.
 * `changed`: people answered this slide and the new version would give their answers another meaning.
 * `deleted`: people answered this slide and nobody agreed to take its results away.
 * `standings`: the new order changes the past totals of this leaderboard.
 */
export type SlideConflict = { slideId: string; kind: "changed" | "deleted" | "standings"; people: number };
/** What the author already said yes to. */
export type Agreed = { deleted?: string[]; order?: boolean };
export type ConflictBody =
  | { error: string; conflict: "answered"; slides: SlideConflict[]; answered: Record<string, number>; /** Slides answered in sessions that kept no copy of their slides. */ legacy?: string[]; updatedAt: number }
  | { error: string; conflict: "stale"; current: Presentation };

export function conflictsOf(before: readonly Slide[], after: readonly Slide[], answered: Readonly<Record<string, number>>, agreed: Agreed = {}, /** Answered slides that were deleted and come back, as people last saw them. */ returning: readonly Slide[] = []): SlideConflict[] {
  const out: SlideConflict[] = [], yes = new Set(agreed.deleted ?? []);
  for (const s of before) {
    const people = answered[s.id] ?? 0, now = after.filter((x) => x.id === s.id);
    if (!people) continue;
    if (!now.length) { if (!yes.has(s.id)) out.push({ slideId: s.id, kind: "deleted", people }); } else if (now.some((x) => invalidatesResults(s, x))) out.push({ slideId: s.id, kind: "changed", people });
  }
  for (const s of returning) if (answered[s.id] && after.some((x) => x.id === s.id && invalidatesResults(s, x))) out.push({ slideId: s.id, kind: "changed", people: answered[s.id] });
  if (!agreed.order) {
    // Only the order of slides that stay. A deletion is asked about above, and a slide that comes back restores totals.
    const stays = (a: readonly Slide[], b: readonly Slide[]) => a.filter((s) => b.some((x) => x.id === s.id));
    for (const id of changedStandings(stays(before, after), stays(after, before), (x) => !!answered[x])) out.push({ slideId: id, kind: "standings", people: 0 });
  }
  return out;
}
