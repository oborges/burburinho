// Votes on other people's texts that the server has not confirmed yet. Pure, so every path can be tested.
//
// - A vote counts when the server says so; until then the phone shows it as on its way. What is confirmed comes only from
//   the server (`votes` in the state message), also after a reload.
// - A request says how the vote should stand, never "toggle". Sent again, it changes nothing.
// - Requests are numbered, so an old one that was held up cannot undo a newer one.
export type Wish = { responseId: string; on: boolean; n: number };
export type Votes = { from: string; n: number; waiting: Wish[] };
export const noVotes = (from: string): Votes => ({ from, n: 0, waiting: [] });

/** The person tapped: the opposite of what they last asked for, or of what is confirmed. */
export function tapped(v: Votes, responseId: string, confirmed: boolean): { votes: Votes; wish: Wish } {
  const wish = { responseId, on: !(v.waiting.find((w) => w.responseId === responseId)?.on ?? confirmed), n: v.n + 1 };
  return { votes: { ...v, n: wish.n, waiting: [...v.waiting.filter((w) => w.responseId !== responseId), wish] }, wish };
}
/** Only the reply to the newest request settles it; one to an earlier tap says nothing about this one. */
export function settled(v: Votes, reply: { responseId: string; n: number }): Votes | null {
  const at = v.waiting.findIndex((w) => w.responseId === reply.responseId && w.n === reply.n);
  return at < 0 ? null : { ...v, waiting: v.waiting.filter((_, i) => i !== at) };
}
export const messageOf = (v: Votes, w: Wish) => ({ t: "upvote" as const, responseId: w.responseId, on: w.on, from: v.from, n: w.n });

export function read(text: string | null, from: string): Votes {
  try {
    const v = JSON.parse(text ?? ""), ok = (w: any) => typeof w?.responseId === "string" && typeof w.on === "boolean" && typeof w.n === "number";
    return typeof v.from === "string" && typeof v.n === "number" && Array.isArray(v.waiting) ? { from: v.from, n: v.n, waiting: v.waiting.filter(ok) } : noVotes(from);
  } catch { return noVotes(from); }
}
