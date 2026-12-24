// Answers that left the person's hands and that the server has not confirmed yet. Pure, so every path can be tested.
//
// The rules (design/RESULTS-INTEGRITY.md):
// - An answer is confirmed only by the server: an `ack` for its id, or its id among "my answers" in a state message.
// - It is always sent as it was given: same id, slide, revision and content. The phone never turns it into an answer to
//   another slide, question or session. If the question moved on, the server refuses it and the person is told.
// - A retry uses the same id, so an answer that did arrive is confirmed and not counted twice.
import type { AckCode, AudienceMsg } from "../../shared/protocol.ts";

/** What the person sent, in their words, for the confirmation. Kept on this page only. */
export type Said = string[];
export type Entry = { id: string; slideId: string; revision: string; payload: unknown; said: Said; question: string };
/** `accepted` are answers confirmed in this tab: what they said, and the question they belong to. */
export type Box = { waiting: Entry[]; accepted: Record<string, { slideId: string; revision: string; said: Said }> };
export const emptyBox: Box = { waiting: [], accepted: {} };

export const put = (b: Box, e: Entry): Box => ({ ...b, waiting: [...b.waiting.filter((x) => x.id !== e.id), e] });
export const messageOf = (e: Entry): Extract<AudienceMsg, { t: "respond" }> => ({ t: "respond", id: e.id, slideId: e.slideId, payload: e.payload, revision: e.revision });

const KEEP = 60; // confirmations remembered, oldest dropped first
function accept(b: Box, done: Entry[]): Box {
  const accepted = Object.entries({ ...b.accepted, ...Object.fromEntries(done.map((e) => [e.id, { slideId: e.slideId, revision: e.revision, said: e.said }])) }).slice(-KEEP);
  return { waiting: b.waiting.filter((x) => !done.includes(x)), accepted: Object.fromEntries(accepted) };
}

/** A state message names the answers the server has from this person on this slide. */
export function reconcile(b: Box, mine: readonly { id: string }[]): Box {
  const done = b.waiting.filter((e) => mine.some((m) => m.id === e.id));
  return done.length ? accept(b, done) : b;
}

export type Outcome = { entry: Entry; code: AckCode | null };
/**
 * The server's word on one answer. `failed` is the server's own trouble: the answer stays, to be tried again. Every other
 * refusal is final for this answer, so it leaves the box and is never sent again.
 */
export function settle(b: Box, ack: { id: string; ok: boolean; code?: AckCode }): { box: Box; outcome: Outcome | null } {
  const entry = b.waiting.find((e) => e.id === ack.id);
  if (!entry) return { box: b, outcome: null };
  if (ack.ok) return { box: accept(b, [entry]), outcome: { entry, code: null } };
  const code = ack.code ?? "failed";
  return { box: code === "failed" ? b : { ...b, waiting: b.waiting.filter((x) => x !== entry) }, outcome: { entry, code } };
}

/** Confirmed answers to exactly this question: what the server lists, plus what it confirmed since its last state message. */
export function answersTo(b: Box, q: { slideId: string; revision: string | null; mine: readonly { id: string }[] }): { id: string; said: Said | null }[] {
  const ids = new Set(q.mine.map((m) => m.id));
  for (const [id, a] of Object.entries(b.accepted)) if (a.slideId === q.slideId && a.revision === q.revision) ids.add(id);
  return [...ids].map((id) => ({ id, said: b.accepted[id]?.said ?? null }));
}

// ---------- kept for this tab, so a reload does not lose an answer on its way ----------

const isEntry = (e: any): e is Entry => !!e && [e.id, e.slideId, e.revision, e.question].every((x) => typeof x === "string") && Array.isArray(e.said) && "payload" in e;
export function read(text: string | null): Box {
  try {
    const b = JSON.parse(text ?? "");
    return { waiting: Array.isArray(b.waiting) ? b.waiting.filter(isEntry) : [], accepted: b.accepted && typeof b.accepted === "object" && Object.values(b.accepted).every((a: any) => Array.isArray(a?.said)) ? b.accepted : {} };
  } catch { return emptyBox; }
}

// ---------- the phone's clock ----------

type Quiz = { phase: string; startedAt: number; endsAt: number };
/**
 * How far this phone's clock is ahead of the server's, in ms. Phones are often wrong by seconds, and a quiz would show the
 * wrong time left. A state seen as the phase begins gives the difference; otherwise it is only kept within what is possible.
 */
export function clockAhead(ahead: number, quiz: Quiz | null, now: number, justBegan: boolean, countdownMs: number): number {
  if (!quiz || (quiz.phase !== "question" && quiz.phase !== "countdown")) return ahead;
  const most = now - (quiz.phase === "question" ? quiz.startedAt : quiz.endsAt - countdownMs), least = now - quiz.endsAt;
  return justBegan ? most : Math.min(most, Math.max(least, ahead));
}
