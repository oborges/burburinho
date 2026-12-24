// Two versions of a presentation that grew from the same one: mine (not stored yet) and theirs (stored meanwhile, from
// another tab or person). Nobody's work is dropped: where both changed the same slide, theirs stays and mine becomes a copy.
import type { Presentation, Slide } from "../../../shared/types.ts";

type Deck = Pick<Presentation, "title" | "theme" | "slides">;
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
export const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const only = (d: Deck) => ({ title: d.title, theme: d.theme, slides: d.slides });
export const sameDeck = (a: Deck, b: Deck) => same(only(a), only(b));

export function merge(base: Deck, mine: Deck, theirs: Deck, newId: () => string): { deck: Deck; copies: Slide[] } {
  const at = (d: Deck) => new Map(d.slides.map((s) => [s.id, s])), b = at(base), m = at(mine), o = at(theirs), copies: Slide[] = [];
  const pick = (id: string): Slide[] => {
    const was = b.get(id), my = m.get(id), their = o.get(id);
    if (my && their) { if (same(my, their) || (was && same(my, was))) return [their]; if (was && same(their, was)) return [my]; const copy = { ...structuredClone(my), id: newId() }; copies.push(copy); return [their, copy]; }
    if (my) return was && same(my, was) ? [] : [my]; // they deleted it; kept when I was changing it
    if (their) return was && same(their, was) ? [] : [their]; // I deleted it; kept when they changed it
    return [];
  };
  // The order of whoever moved slides; mine when both did. Slides only the other side has go after their neighbour there.
  const ids = (d: Deck, keep: Map<string, Slide>) => d.slides.map((s) => s.id).filter((id) => keep.has(id));
  const moved = !same(ids(mine, b), ids(base, m)), first = moved ? mine : theirs, second = moved ? theirs : mine, order = first.slides.map((s) => s.id);
  second.slides.forEach((s, i) => { if (!order.includes(s.id)) order.splice(i ? order.indexOf(second.slides[i - 1].id) + 1 : 0, 0, s.id); });
  return { deck: { title: mine.title !== base.title ? mine.title : theirs.title, theme: mine.theme !== base.theme ? mine.theme : theirs.theme, slides: order.flatMap(pick) }, copies };
}
