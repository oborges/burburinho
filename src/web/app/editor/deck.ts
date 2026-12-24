// The presentation being edited: autosave, and the check that keeps results people already gave (design/RESULTS-INTEGRITY.md).
// No React and no fetch here, so every path can be tested. Editor.tsx connects it.
import type { Agreed, ConflictBody } from "../../../shared/conflicts.ts";
import { isQuiz, uid } from "../../../shared/slides.ts";
import type { Presentation, Slide } from "../../../shared/types.ts";
import { merge, sameDeck } from "./merge.ts";

export type SaveState = "saved" | "saving" | "offline" | "error" | "signin" | "gone";
type Body = Pick<Presentation, "title" | "theme" | "slides">;
/** An edit the server refused because people had already answered: a changed slide, a deleted one, or an order that changes past leaderboards. */
export type Held = { kind: "changed"; edited: Slide; people: number } | { kind: "deleted"; slide: Slide; people: number } | { kind: "order"; order: string[] };
export type DeckIO = {
  /** Stores the presentation if it is still at version `base`, and returns the new version. */
  save: (body: Body & { base: number; agreed: Agreed }) => Promise<{ updatedAt: number }>;
  /** What the server said when it refused a save, or null for any other failure. */
  conflict: (e: unknown) => ConflictBody | null;
  /** Answers an edit could still rewrite: how many people gave them, by slide, and which are in sessions without a copy of their slides. */
  guarded: () => Promise<{ people: Record<string, number>; legacy: string[] }>;
  online?: () => boolean; signedOut?: (e: unknown) => boolean; /** The presentation is in the trash. */ gone?: (e: unknown) => boolean;
};
/** The order of everything a leaderboard adds up. */
const scoring = (slides: readonly Slide[]) => slides.filter((s) => isQuiz(s) || s.type === "leaderboard").map((s) => s.id).join();
const WAIT = 400, RETRY = [1000, 2000, 4000, 8000];

export class Deck {
  now: Presentation; state: SaveState = "saved"; people: ReadonlyMap<string, number> = new Map(); legacy: ReadonlySet<string> = new Set();
  onHeld: (h: Held) => void = () => {};
  /** Another tab or person changed the presentation, and both versions are now one. `copies` are my versions of slides both changed. */
  onMerged: (copies: Slide[]) => void = () => {};
  private stored: Presentation; /** Sent, with no answer about whether it was stored. */ private sent: Body[] = []; private refused = 0; private io: DeckIO; private subs = new Set<() => void>(); private dirty = false; private running: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined; private tries = 0; private agreed = new Set<string>(); private orders = new Set<string>();

  constructor(p: Presentation, io: DeckIO) { this.now = this.stored = p; this.io = io; }
  subscribe = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
  private tell() { this.subs.forEach((f) => f()); }
  private set(s: SaveState) { if (s !== this.state) { this.state = s; this.tell(); } }
  get unsaved() { return this.dirty || !!this.running; }

  change(patch: Partial<Pick<Presentation, "title" | "theme" | "slides">>) {
    this.now = { ...this.now, ...patch }; this.dirty = true;
    if (this.state === "saved") this.state = "saving";
    this.tell(); this.later(WAIT);
  }
  private later(ms: number) { clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), ms); }

  /** The author said yes to losing sight of this slide's results. */
  agreeToDelete(id: string) { this.agreed.add(id); }
  /** The author said yes to past leaderboards changing with this order. */
  agreeToOrder(slides: readonly Slide[]) { this.orders.add(scoring(slides)); }

  async refreshAnswered() { const g = await this.io.guarded(); this.legacy = new Set(g.legacy); return this.count(new Map(Object.entries(g.people))); }
  private count(m: Map<string, number>) { if (m.size !== this.people.size || [...m].some(([k, v]) => this.people.get(k) !== v)) { this.people = m; this.tell(); } return m; }

  /** The server checks and stores in one step (src/server/db.ts), so this only has to act on its answer. */
  private resolve(c: ConflictBody, next: Body) {
    if (c.conflict === "stale") {
      const theirs = c.current;
      if (this.sent.some((x) => sameDeck(x, theirs))) { this.stored = theirs; return; } // it was my own save; only the reply was lost
      const { deck, copies } = merge(this.stored, this.now, theirs, () => uid(8));
      this.stored = theirs; this.now = { ...this.now, ...deck }; this.tell(); this.onMerged(copies);
      return;
    }
    this.legacy = new Set(c.legacy ?? []); this.count(new Map(Object.entries(c.answered)));
    // A slide deleted after people answered it came back, and it is not the same any more. There is nothing stored to go
    // back to, so it becomes a slide of its own.
    const strays = c.slides.filter((x) => x.kind === "changed" && !this.stored.slides.some((s) => s.id === x.slideId)).map((x) => x.slideId);
    if (strays.length) this.now = { ...this.now, slides: this.now.slides.map((s) => (strays.includes(s.id) ? { ...s, id: uid(8) } : s)) };
    // Every refused slide goes back to how it is stored; the rest of the edits stay and are stored next.
    const held = c.slides.flatMap(({ slideId, kind, people }): Held[] => {
      const old = this.stored.slides.find((s) => s.id === slideId), edited = this.now.slides.find((s) => s.id === slideId) ?? next.slides.find((s) => s.id === slideId);
      return kind === "standings" || !old ? [] : kind === "changed" && edited ? [{ kind, edited, people }] : [{ kind: "deleted", slide: old, people }];
    });
    held.forEach((h) => { if (h.kind !== "order") this.putBack(h); });
    if (c.slides.some((x) => x.kind === "standings")) {
      const want = this.now.slides, was = this.stored.slides.map((s) => s.id), back = was.flatMap((id) => want.filter((s) => s.id === id));
      held.push({ kind: "order", order: want.map((s) => s.id) });
      want.forEach((s, i) => { if (!was.includes(s.id)) back.splice(i ? back.indexOf(want[i - 1]) + 1 : 0, 0, s); });
      this.now = { ...this.now, slides: back };
    }
    this.tell(); held.forEach((h) => this.onHeld(h));
  }
  /** Puts a held slide back as it is stored, in the deck the author sees. */
  private putBack(h: Exclude<Held, { kind: "order" }>) {
    const id = h.kind === "changed" ? h.edited.id : h.slide.id, at = this.stored.slides.findIndex((s) => s.id === id), old = this.stored.slides[at], slides = [...this.now.slides];
    const here = slides.findIndex((s) => s.id === id);
    if (here >= 0) slides[here] = old; else slides.splice(Math.min(at, slides.length), 0, old);
    this.now = { ...this.now, slides };
  }

  /** Stores everything now. False when something is still not stored. */
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    return (this.running ??= this.run().finally(() => { this.running = null; }));
  }
  private async run(): Promise<boolean> {
    while (this.dirty) {
      const next = this.now; if (!this.tries) this.set("saving"); // a retry goes on saying "not saved" until one works
      try {
        this.dirty = false;
        const body = { title: next.title, theme: next.theme, slides: next.slides }, gone = this.stored.slides.filter((s) => this.agreed.has(s.id) && !next.slides.some((x) => x.id === s.id)).map((s) => s.id);
        const { updatedAt } = await this.io.save({ ...body, base: this.stored.updatedAt, agreed: { deleted: gone, order: this.orders.has(scoring(next.slides)) } });
        this.stored = { ...next, updatedAt }; this.sent = []; this.tries = this.refused = 0;
      } catch (e) {
        this.dirty = true;
        const c = this.io.conflict(e);
        if (c && this.refused++ < 8) { this.resolve(c, next); this.sent = []; continue; }
        this.refused = 0; this.sent.push({ title: next.title, theme: next.theme, slides: next.slides });
        this.set(this.io.signedOut?.(e) ? "signin" : this.io.gone?.(e) ? "gone" : this.io.online?.() === false ? "offline" : "error");
        this.later(RETRY[Math.min(this.tries++, RETRY.length - 1)]);
        return false;
      }
    }
    this.set("saved");
    return true;
  }
}
