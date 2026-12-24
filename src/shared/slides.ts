// Slide-type registry: defaults, response validation, aggregation and quiz scoring.
// Everything here is pure so it runs on both server and clients.
import type { Item, Participant, ResponseRecord, Slide, SlideConfigs, SlideType } from "./types.ts";

export const uid = (n = 10) => {
  const a = "abcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  for (const b of bytes) s += a[b % a.length];
  return s;
};

const items = (...labels: string[]): Item[] => labels.map((label) => ({ id: uid(6), label }));

export type Category = "question" | "quiz" | "content";

type Ctx = {
  all: ResponseRecord[]; // every response in the session
  slides: Slide[];
  participants: Map<string, Participant>;
};

type Def<K extends SlideType> = {
  /** English, for the CSV only. Screens use `type.*` of src/web/common/i18n-editor.ts. */
  label: string;
  category: Category;
  defaults(): SlideConfigs[K];
  /** Returns a normalised payload or throws an Error with a user-facing message. */
  validate?(cfg: SlideConfigs[K], payload: any, mine: ResponseRecord[]): any;
  aggregate?(cfg: SlideConfigs[K], rs: ResponseRecord[], ctx: Ctx): any;
};

const str = (v: unknown, max: number, what = "Answer") => {
  if (typeof v !== "string") throw new Error(`${what} is required`);
  const s = v.trim().replace(/\s+/g, " ");
  if (!s) throw new Error(`${what} is required`);
  if ([...s].length > max) throw new Error(`${what} must be at most ${max} characters`);
  return s;
};

const noRepeat = (mine: ResponseRecord[]) => {
  if (mine.length) throw new Error("You have already responded");
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Snap to the nearest step from min, avoiding float noise like 0.30000000000000004. */
export const snap = (v: number, min: number, step: number) => {
  const decimals = (String(step).split(".")[1] ?? "").length;
  return Number((min + Math.round((v - min) / step) * step).toFixed(decimals));
};

export const WORD_MAX = 25;
export const TEXT_MAX = 200;
export const QA_MAX = 280;
export const NAME_MAX = 20;

export const normaliseAnswer = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Points for a quiz answer. Time-based decays linearly from 1000 to 500 over the time limit. */
export function quizPoints(correct: boolean, elapsedMs: number, limitS: number, scoring: "time" | "fixed") {
  if (!correct) return 0;
  if (scoring === "fixed") return 1000;
  const frac = Math.min(1, Math.max(0, elapsedMs / (limitS * 1000)));
  return Math.round(1000 - 500 * frac);
}

/** Stands for a person without a name in messages and stored data. A screen shows its own words instead. */
export const NO_NAME = "Anonymous";
export const UNTITLED = "Untitled";

export function leaderboard(ctx: Ctx, uptoSlideId?: string) {
  const quizIds: string[] = [];
  for (const s of ctx.slides) {
    if (s.type === "quiz_choice" || s.type === "quiz_text") quizIds.push(s.id);
    if (s.id === uptoSlideId) break;
  }
  const last = quizIds.at(-1);
  const rows = new Map<string, { participantId: string; points: number; gained: number; time: number }>();
  for (const r of ctx.all) {
    if (!quizIds.includes(r.slideId)) continue;
    const row = rows.get(r.participantId) ?? { participantId: r.participantId, points: 0, gained: 0, time: 0 };
    row.points += r.points;
    row.time += r.payload?.elapsedMs ?? 0;
    if (r.slideId === last) row.gained = r.points;
    rows.set(r.participantId, row);
  }
  return [...rows.values()]
    .sort((a, b) => b.points - a.points || a.time - b.time)
    .map((r, i) => {
      const p = ctx.participants.get(r.participantId);
      return { ...r, rank: i + 1, name: p?.name ?? NO_NAME, avatar: p?.avatar ?? "🙂" };
    });
}

const choiceCounts = (options: Item[], rs: ResponseRecord[], key: (r: ResponseRecord) => string[]) => {
  const counts: Record<string, number> = Object.fromEntries(options.map((o) => [o.id, 0]));
  for (const r of rs) for (const id of key(r)) if (id in counts) counts[id]++;
  return counts;
};

export const SLIDES: { [K in SlideType]: Def<K> } = {
  multiple_choice: {
    label: "Multiple choice",
    category: "question",
    defaults: () => ({ question: "", options: items("", "", ""), multiple: false, showPercent: false, chart: "dots" }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const ids: string[] = Array.isArray(p?.choices) ? p.choices : [];
      const valid = ids.filter((id) => cfg.options.some((o) => o.id === id));
      if (!valid.length) throw new Error("Pick an option");
      if (!cfg.multiple && valid.length > 1) throw new Error("Pick only one option");
      return { choices: [...new Set(valid)] };
    },
    aggregate(cfg, rs) {
      return { counts: choiceCounts(cfg.options, rs, (r) => r.payload.choices), voters: new Set(rs.map((r) => r.participantId)).size };
    },
  },
  word_cloud: {
    label: "Word cloud",
    category: "question",
    defaults: () => ({ question: "", maxPerPerson: 3 }),
    validate(cfg, p, mine) {
      if (cfg.maxPerPerson > 0 && mine.length >= cfg.maxPerPerson) throw new Error("You have used all your entries");
      return { text: str(p?.text, WORD_MAX, "Word") };
    },
    aggregate(_cfg, rs) {
      const words = new Map<string, number>();
      for (const r of rs) {
        const w = String(r.payload.text).toLowerCase();
        words.set(w, (words.get(w) ?? 0) + 1);
      }
      return { words: [...words].map(([text, count]) => ({ text, count })).sort((a, b) => b.count - a.count) };
    },
  },
  open_ended: {
    label: "Open ended",
    category: "question",
    defaults: () => ({ question: "", multiple: true, voting: false }),
    validate(cfg, p, mine) {
      if (!cfg.multiple) noRepeat(mine);
      return { text: str(p?.text, TEXT_MAX) };
    },
    aggregate(_cfg, rs) {
      return {
        items: rs
          .filter((r) => !r.meta.hidden)
          .map((r) => ({ id: r.id, text: r.payload.text, upvotes: r.payload.upvotes?.length ?? 0, createdAt: r.createdAt })),
      };
    },
  },
  scales: {
    label: "Scales",
    category: "question",
    defaults: () => ({ question: "", statements: items("", "", ""), min: 1, max: 5, minLabel: "Strongly disagree", maxLabel: "Strongly agree", skippable: true }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const values: Record<string, number | null> = {};
      for (const s of cfg.statements) {
        const v = p?.values?.[s.id];
        if (v === null || v === undefined) {
          if (!cfg.skippable) throw new Error("Answer every statement");
          values[s.id] = null;
        } else {
          const n = Math.round(Number(v));
          if (!(n >= cfg.min && n <= cfg.max)) throw new Error("Value out of range");
          values[s.id] = n;
        }
      }
      return { values };
    },
    aggregate(cfg, rs) {
      return {
        statements: cfg.statements.map((s) => {
          const vals = rs.map((r) => r.payload.values[s.id]).filter((v): v is number => typeof v === "number");
          const hist = Array.from({ length: cfg.max - cfg.min + 1 }, (_, i) => vals.filter((v) => v === cfg.min + i).length);
          return { id: s.id, n: vals.length, mean: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, hist };
        }),
      };
    },
  },
  ranking: {
    label: "Ranking",
    category: "question",
    defaults: () => ({ question: "", items: items("", "", "", "") }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const order: string[] = Array.isArray(p?.order) ? p.order : [];
      const ids = new Set(cfg.items.map((i) => i.id));
      const valid = [...new Set(order.filter((id) => ids.has(id)))];
      if (!valid.length) throw new Error("Rank at least one item");
      return { order: valid };
    },
    aggregate(cfg, rs) {
      // Borda count: first place earns N points, last earns 1, unranked 0.
      const n = cfg.items.length;
      const scores = choiceCounts(cfg.items, [], () => []);
      for (const r of rs) r.payload.order.forEach((id: string, i: number) => (scores[id] += n - i));
      return { scores, voters: rs.length };
    },
  },
  qa: {
    label: "Q&A",
    category: "question",
    defaults: () => ({ question: "Ask me anything", upvoting: true }),
    validate(_cfg, p) {
      return { text: str(p?.text, QA_MAX, "Question"), upvotes: [] };
    },
    aggregate(_cfg, rs) {
      return {
        questions: rs
          .filter((r) => !r.meta.hidden)
          .map((r) => ({ id: r.id, text: r.payload.text, upvotes: r.payload.upvotes?.length ?? 0, answered: !!r.meta.answered, createdAt: r.createdAt }))
          .sort((a, b) => Number(a.answered) - Number(b.answered) || b.upvotes - a.upvotes || a.createdAt - b.createdAt),
      };
    },
  },
  guess_number: {
    label: "Guess the number",
    category: "question",
    defaults: () => ({ question: "", min: 0, max: 100, step: 1, correct: null, tolerance: 0 }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const v = Number(p?.value);
      if (!Number.isFinite(v) || v < cfg.min || v > cfg.max) throw new Error(`Pick a number between ${cfg.min} and ${cfg.max}`);
      return { value: snap(v, cfg.min, cfg.step) };
    },
    aggregate(cfg, rs) {
      const vals = rs.map((r) => r.payload.value as number).sort((a, b) => a - b);
      // At most 40 bins so wide ranges still render as a readable histogram.
      const bins = Math.min(40, Math.floor((cfg.max - cfg.min) / cfg.step) + 1);
      const width = (cfg.max - cfg.min) / bins || 1;
      const hist = Array(bins).fill(0);
      for (const v of vals) hist[Math.min(bins - 1, Math.floor((v - cfg.min) / width))]++;
      const n = vals.length;
      const within = cfg.correct === null ? null : vals.filter((v) => Math.abs(v - cfg.correct!) <= cfg.tolerance).length;
      return {
        n, hist, within, correct: cfg.correct,
        mean: n ? vals.reduce((a, b) => a + b, 0) / n : null,
        median: n ? (n % 2 ? vals[(n - 1) / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2) : null,
      };
    },
  },
  hundred_points: {
    label: "100 points",
    category: "question",
    defaults: () => ({ question: "", items: items("", "", ""), budget: 100 }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const points: Record<string, number> = {};
      let sum = 0;
      for (const it of cfg.items) {
        const v = Math.round(Number(p?.points?.[it.id] ?? 0));
        if (!(v >= 0)) throw new Error("Points must be positive");
        points[it.id] = v;
        sum += v;
      }
      if (sum === 0) throw new Error("Give some points to at least one item");
      if (sum > cfg.budget) throw new Error(`You can only give ${cfg.budget} points`);
      return { points };
    },
    aggregate(cfg, rs) {
      const totals = choiceCounts(cfg.items, [], () => []);
      for (const r of rs) for (const id in totals) totals[id] += r.payload.points[id] ?? 0;
      return { totals, voters: rs.length };
    },
  },
  grid_2x2: {
    label: "2×2 grid",
    category: "question",
    defaults: () => ({ question: "", statements: items("", "", ""), xLabel: "Effort", yLabel: "Impact", skippable: true }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      const values: Record<string, { x: number; y: number } | null> = {};
      let any = false;
      for (const s of cfg.statements) {
        const v = p?.values?.[s.id];
        if (!v) {
          if (!cfg.skippable) throw new Error("Place every statement");
          values[s.id] = null;
          continue;
        }
        const x = Number(v.x), y = Number(v.y);
        if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error("Point out of range");
        values[s.id] = { x: round3(x), y: round3(y) };
        any = true;
      }
      if (!any) throw new Error("Place at least one statement");
      return { values };
    },
    aggregate(cfg, rs) {
      return {
        statements: cfg.statements.map((s) => {
          const pts = rs.map((r) => r.payload.values[s.id]).filter(Boolean) as { x: number; y: number }[];
          const n = pts.length;
          return { id: s.id, n, points: pts.slice(0, 300), mean: n ? { x: pts.reduce((a, p) => a + p.x, 0) / n, y: pts.reduce((a, p) => a + p.y, 0) / n } : null };
        }),
      };
    },
  },
  pin_on_image: {
    label: "Pin on image",
    category: "question",
    defaults: () => ({ question: "", image: "" }),
    validate(cfg, p, mine) {
      noRepeat(mine);
      if (!cfg.image) throw new Error("No image on this slide yet");
      const x = Number(p?.x), y = Number(p?.y);
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error("Tap the image to drop a pin");
      return { x: round3(x), y: round3(y) };
    },
    aggregate(_cfg, rs) {
      return { n: rs.length, pins: rs.slice(-1000).map((r) => ({ x: r.payload.x, y: r.payload.y })) };
    },
  },
  quiz_choice: {
    label: "Quiz: select answer",
    category: "quiz",
    defaults: () => {
      const options = items("", "", "");
      return { question: "", options, correctId: options[0].id, timeLimit: 30, scoring: "time" };
    },
    validate(cfg, p, mine) {
      noRepeat(mine);
      if (!cfg.options.some((o) => o.id === p?.choice)) throw new Error("Pick an option");
      return { choice: p.choice };
    },
    aggregate(cfg, rs) {
      return { counts: choiceCounts(cfg.options, rs, (r) => [r.payload.choice]), correctId: cfg.correctId, answered: rs.length };
    },
  },
  quiz_text: {
    label: "Quiz: type answer",
    category: "quiz",
    defaults: () => ({ question: "", answers: [""], timeLimit: 30, scoring: "fixed" }),
    validate(_cfg, p, mine) {
      noRepeat(mine);
      return { text: str(p?.text, 100) };
    },
    aggregate(cfg, rs) {
      const correct = rs.filter((r) => r.points > 0).length;
      return { correct, wrong: rs.length - correct, answers: cfg.answers, answered: rs.length };
    },
  },
  leaderboard: {
    label: "Leaderboard",
    category: "quiz",
    defaults: () => ({ title: "Leaderboard" }),
  },
  text: {
    label: "Text",
    category: "content",
    defaults: () => ({ heading: "", body: "" }),
  },
};

export const isQuiz = <S extends { type: SlideType }>(s: S): s is Extract<S, { type: "quiz_choice" | "quiz_text" }> => s.type === "quiz_choice" || s.type === "quiz_text";
/** Guess the number: the room learns the target only once nobody can answer any more and results are visible. */
export const guessTargetShown = (l: { responding: boolean; showResults: boolean }) => !l.responding && l.showResults;
export const isInteractive = (s: { type: SlideType }) => !!SLIDES[s.type].validate;

export function newSlide<K extends SlideType>(type: K): Slide<K> {
  return { id: uid(8), type, config: SLIDES[type].defaults() } as Slide<K>;
}

export function aggregate(slide: Slide, rs: ResponseRecord[], ctx: Ctx) {
  if (slide.type === "leaderboard") return { rows: leaderboard(ctx, slide.id) };
  const def = SLIDES[slide.type] as Def<any>;
  return def.aggregate ? def.aggregate(slide.config, rs, ctx) : null;
}

export function validate(slide: Slide, payload: unknown, mine: ResponseRecord[]) {
  const def = SLIDES[slide.type] as Def<any>;
  if (!def.validate) throw new Error("This slide does not take responses");
  return def.validate(slide.config, payload, mine);
}

export function isCorrect(slide: Slide, payload: any) {
  if (slide.type === "quiz_choice") return payload.choice === slide.config.correctId;
  if (slide.type === "quiz_text") {
    const a = normaliseAnswer(payload.text);
    return slide.config.answers.some((x) => x.trim() && normaliseAnswer(x) === a);
  }
  return false;
}

/** Heading text for any slide (used for thumbnails, results, exports). */
export const slideTitle = (s: { config: { question?: string } | { heading?: string } | { title?: string } }) => {
  const c = s.config as { question?: string; heading?: string; title?: string };
  return (c.question ?? c.heading ?? c.title) || UNTITLED;
};

// ---------- playful participant identities (original set) ----------
const ADJ = ["Brave", "Swift", "Clever", "Sunny", "Calm", "Lucky", "Bold", "Witty", "Cosmic", "Gentle", "Zippy", "Mighty"];
const AVATARS: [string, string][] = [
  ["🦊", "Fox"], ["🐙", "Octopus"], ["🦉", "Owl"], ["🐢", "Turtle"], ["🦋", "Butterfly"], ["🐳", "Whale"],
  ["🌵", "Cactus"], ["🍄", "Mushroom"], ["🌻", "Sunflower"], ["🚀", "Rocket"], ["🐝", "Bee"], ["🦔", "Hedgehog"],
];
export function randomIdentity(preferred?: string) {
  const [avatar, noun] = AVATARS.find((a) => a[0] === preferred) ?? AVATARS[Math.floor(Math.random() * AVATARS.length)];
  return { avatar, name: `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${noun}` };
}
export const AVATAR_SET = AVATARS.map((a) => a[0]);

/** A ranking as a table: the raw Borda score, and that score per voter, which is what the stage prints. Ties share a place and keep the presenter's item order. */
export function rankingRows(items: readonly { id: string; label: string }[], agg: { scores: Record<string, number>; voters: number }) {
  if (!agg.voters) return [];
  const score = (id: string) => agg.scores[id] ?? 0;
  return items.map((it, i) => ({ id: it.id, label: it.label, i, score: score(it.id), average: score(it.id) / agg.voters, place: 1 + items.filter((x) => score(x.id) > score(it.id)).length }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
}
