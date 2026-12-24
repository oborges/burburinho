// Finding, sorting and grouping presentations. Pure, so it is tested without a browser.
import type { WorkspaceItem } from "../../shared/workspace.ts";

export type Section = "all" | "presented" | "drafts" | "trash";
export type Sort = "edited" | "title" | "presented" | "people";
export const SECTIONS: readonly Section[] = ["all", "presented", "drafts", "trash"];
export const SORTS: readonly Sort[] = ["edited", "title", "presented", "people"];

export const pathOf = (s: Section) => (s === "all" ? "/app" : `/app/${s}`);
export const sectionAt = (path: string): Section => SECTIONS.find((s) => s !== "all" && path === pathOf(s)) ?? "all";

/** Case and accents never matter: "apresentacao" finds "Apresentação". */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const inSection = (p: WorkspaceItem, s: Section) => s === "trash" || s === "all" || (s === "drafts") === !p.presented;

export type Found<T extends WorkspaceItem> = { item: T; /** The slide that matched, when the title did not. */ slide: number | null };
/** Every word must appear, in the title or in one slide's question. Title matches come first. */
export function find<T extends WorkspaceItem>(list: T[], query: string): Found<T>[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list.map((item) => ({ item, slide: null }));
  const has = (text: string) => { const f = fold(text); return words.every((w) => f.includes(w)); };
  const byTitle: Found<T>[] = [], bySlide: Found<T>[] = [];
  for (const item of list) {
    if (has(item.title)) { byTitle.push({ item, slide: null }); continue; }
    const slide = item.slideTitles.findIndex(has);
    if (slide >= 0) bySlide.push({ item, slide });
  }
  return [...byTitle, ...bySlide];
}

export function sorted(list: WorkspaceItem[], by: Sort, locale: string): WorkspaceItem[] {
  const newest = (a: WorkspaceItem, b: WorkspaceItem) => b.updatedAt - a.updatedAt;
  const order: Record<Sort, (a: WorkspaceItem, b: WorkspaceItem) => number> = {
    edited: newest,
    title: (a, b) => a.title.localeCompare(b.title, locale, { numeric: true, sensitivity: "base" }) || newest(a, b),
    presented: (a, b) => (b.presented?.at ?? 0) - (a.presented?.at ?? 0) || newest(a, b),
    people: (a, b) => (b.presented?.people ?? -1) - (a.presented?.people ?? -1) || newest(a, b),
  };
  return [...list].sort(order[by]);
}

export type Age = "week" | "month" | "older";
/** Long lists get date headings; a short one is easier to take in whole. */
export const GROUP_FROM = 13;
export function byAge<T extends { item: WorkspaceItem }>(list: T[], now: number): { age: Age; list: T[] }[] {
  const today = new Date(now).setHours(0, 0, 0, 0), day = 86_400_000;
  const age = (at: number): Age => (at >= today - 6 * day ? "week" : at >= today - 30 * day ? "month" : "older");
  return (["week", "month", "older"] as const).map((a) => ({ age: a, list: list.filter((x) => age(x.item.updatedAt) === a) })).filter((g) => g.list.length);
}
