// What the presenter's workspace receives over HTTP. Presenter login required for all of it; never sent to phones or the projector.
// Speaker notes are left out: a list of presentations has no use for them.
import type { AnyResults } from "./protocol.ts";
import type { Slide, ThemeId } from "./types.ts";

/** The slide that stands for a presentation, with its real results when it has any. */
export type Cover = { slide: Slide; results: AnyResults };

export type WorkspaceItem = {
  id: string; title: string; theme: ThemeId; code: string; slug: string;
  updatedAt: number;
  slideTitles: string[]; // in order; also what search looks through
  cover: Cover | null;
  /** The last session somebody joined. Null: nobody has joined yet, so it is a draft. */
  presented: { at: number; people: number } | null;
};
export type TrashItem = WorkspaceItem & { deletedAt: number };

/** A session that is running now: somebody has it open to present, or did and people are still connected. */
export type LiveItem = {
  id: string; title: string; theme: ThemeId;
  startedAt: number; slideIndex: number; slideCount: number;
  participants: number; responded: number;
  presenting: boolean; // false: no presenter or projector window is open right now
  cover: Cover | null;
};
