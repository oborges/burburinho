/** What the canvas, the inspector, the sentence and the keyboard can do to the open slide. All of them go through this. */
export type Editing = {
  selected: string | null; select: (id: string | null) => void;
  /** A field that should get the focus: an item id, "question" or "body". */
  wanted: string | null; want: (id: string | null) => void;
  /** Changes the open slide. Edits with the same `typing` key in a row are one step of undo. */
  patch: (config: object, typing?: string) => void;
  setItem: (i: number, label: string) => void; addItem: () => void; removeItem: (i: number) => void; moveItem: (i: number, by: -1 | 1) => void;
  /** "Answer B", "Statement 3". */
  name: (i: number) => string;
};
