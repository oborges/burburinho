// One definition per slide setting (design/DESIGN.md §7). The setup sentence, the inspector and the command palette all
// render from it and write through it, so they cannot show different values, options or wording.
//
// Only what the product does is here. `SlideConfigs` is the list of what exists; settings.test.ts checks that every
// config field is either one of these settings or content the author types.
import type { Slide, SlideConfigs, SlideType } from "../../../shared/types.ts";
import { t, tn, type MessageKey } from "../../common/i18n.ts";

export type Option = { value: string; /** In the inspector. */ control: string; /** In the sentence. */ phrase: string };
export type Setting = {
  id: string; label: string; kind: "pick" | "number" | "text"; section: MessageKey;
  value: string; options?: Option[]; min?: number; max?: number; step?: number | "any"; maxLength?: number; placeholder?: string;
  /** The config change for a new value, already inside its limits. Empty when the value makes no sense. */
  write: (v: string) => object;
};

type Spec<C> = Omit<Setting, "value" | "label" | "options" | "write" | "placeholder"> & {
  label: MessageKey; placeholder?: MessageKey; read: (c: C) => string; write: (c: C, v: string) => object; options?: (c: C) => Option[];
};
const num = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));
/** A number kept between two limits, or no change at all when it is not a number. */
const bounded = (key: string, v: string, lo: number, hi: number, round = true) => { const n = num(v); return n === null ? {} : { [key]: Math.min(hi, Math.max(lo, round ? Math.round(n) : n)) }; };
const opt = (value: string, control: MessageKey, phrase: MessageKey): Option => ({ value, control: t(control), phrase: t(phrase) });
const yesNo = (key: string, label: MessageKey, section: MessageKey, off: Option, on: Option): Spec<any> => ({ id: key, label, kind: "pick", section, read: (c) => String(!!c[key]), write: (_c, v) => ({ [key]: v === "true" }), options: () => [off, on] });

/** What the percentages of a multiple-choice slide are a share of. Follows ChoiceChart. */
export const percentOf = (c: SlideConfigs["multiple_choice"]): "votes" | "people" | "choices" => (!c.multiple ? "votes" : (c.chart ?? "bars") === "donut" ? "choices" : "people");

const timing = (): Spec<{ timeLimit: number; scoring: "time" | "fixed" }>[] => [
  { id: "timeLimit", label: "set.timeLimit", kind: "number", section: "in.timing", min: 5, max: 300, step: 5, read: (c) => String(c.timeLimit), write: (_c, v) => bounded("timeLimit", v, 5, 300) },
  { id: "scoring", label: "set.scoring", kind: "pick", section: "in.timing", read: (c) => c.scoring, write: (_c, v) => ({ scoring: v === "fixed" ? "fixed" : "time" }), options: () => [opt("time", "opt.time", "ph.time"), opt("fixed", "opt.fixed", "ph.fixed")] },
];
const skipping = () => yesNo("skippable", "set.skippable", "in.advanced", opt("false", "opt.noSkip", "ph.noSkip"), opt("true", "opt.skip", "ph.skip"));
/** A saved value outside the usual choices stays, and stays visible. */
const choices = (usual: number[], now: number, make: (n: number) => Option) => [...new Set([...usual, now])].sort((a, b) => (a || Infinity) - (b || Infinity)).map(make);

const SPECS: { [K in SlideType]: () => Spec<SlideConfigs[K]>[] } = {
  multiple_choice: () => [
    yesNo("multiple", "set.multiple", "item.answers", opt("false", "opt.one", "ph.one"), opt("true", "opt.several", "ph.several")),
    { id: "chart", label: "set.chart", kind: "pick", section: "in.results", read: (c) => c.chart ?? "bars", write: (_c, v) => ({ chart: v }), options: () => [opt("dots", "chart.dots", "ph.dots"), opt("bars", "chart.bars", "ph.bars"), opt("donut", "chart.donut", "ph.donut")] },
    { id: "numbers", label: "set.numbers", kind: "pick", section: "in.results", read: (c) => (c.showPercent ? "pct" : "count"), write: (_c, v) => ({ showPercent: v === "pct" }),
      options: (c) => [opt("pct", "opt.pct", percentOf(c) === "votes" ? "ph.pct" : percentOf(c) === "people" ? "ph.pctPeople" : "ph.pctChoices"), opt("count", "opt.count", "ph.count")] },
  ],
  word_cloud: () => [{ id: "entries", label: "set.entries", kind: "pick", section: "in.phones", read: (c) => String(c.maxPerPerson), write: (_c, v) => ({ maxPerPerson: num(v) ?? 3 }),
    options: (c) => choices([1, 2, 3, 5, 10, 0], c.maxPerPerson, (n) => (n ? { value: String(n), control: String(n), phrase: tn("ph.words", n) } : opt("0", "opt.unlimited", "ph.unlimited"))) }],
  open_ended: () => [{ ...yesNo("multiple", "set.openMultiple", "in.phones", opt("false", "opt.one", "ph.openOne"), opt("true", "opt.several", "ph.openSeveral")), id: "openMultiple" },
    yesNo("voting", "set.voting", "in.phones", opt("false", "opt.off", "ph.voteOff"), opt("true", "opt.on", "ph.voteOn"))],
  scales: () => [
    { id: "min", label: "set.min", kind: "number", section: "in.range", step: 1, read: (c) => String(c.min), write: (c, v) => bounded("min", v, c.max - 10, c.max - 1) },
    { id: "max", label: "set.max", kind: "number", section: "in.range", step: 1, read: (c) => String(c.max), write: (c, v) => bounded("max", v, c.min + 1, c.min + 10) },
    { id: "minLabel", label: "set.minLabel", kind: "text", section: "in.range", maxLength: 60, read: (c) => c.minLabel, write: (_c, v) => ({ minLabel: v }) },
    { id: "maxLabel", label: "set.maxLabel", kind: "text", section: "in.range", maxLength: 60, read: (c) => c.maxLabel, write: (_c, v) => ({ maxLabel: v }) },
    skipping(),
  ],
  ranking: () => [],
  qa: () => [yesNo("upvoting", "set.upvoting", "in.phones", opt("false", "opt.off", "ph.qaOff"), opt("true", "opt.on", "ph.qaOn"))],
  guess_number: () => [
    { id: "min", label: "set.min", kind: "number", section: "in.range", step: "any", read: (c) => String(c.min), write: (c, v) => bounded("min", v, -1e9, c.max - c.step, false) },
    { id: "max", label: "set.max", kind: "number", section: "in.range", step: "any", read: (c) => String(c.max), write: (c, v) => bounded("max", v, c.min + c.step, 1e9, false) },
    { id: "correct", label: "set.correct", kind: "number", section: "in.target", step: "any", placeholder: "set.correctNone", read: (c) => (c.correct === null ? "" : String(c.correct)), write: (_c, v) => (v.trim() === "" ? { correct: null } : num(v) === null ? {} : { correct: num(v) }) },
    { id: "tolerance", label: "set.tolerance", kind: "number", section: "in.target", min: 0, step: "any", read: (c) => String(c.tolerance), write: (_c, v) => bounded("tolerance", v, 0, 1e9, false) },
    { id: "step", label: "set.step", kind: "pick", section: "in.range", read: (c) => String(c.step), write: (_c, v) => ({ step: num(v) ?? 1 }), options: (c) => choices([0.01, 0.1, 0.5, 1, 5, 10, 100], c.step, (n) => ({ value: String(n), control: t("ph.number", { n }), phrase: t("ph.number", { n }) })) },
  ],
  hundred_points: () => [{ id: "budget", label: "set.budget", kind: "pick", section: "in.phones", read: (c) => String(c.budget), write: (_c, v) => ({ budget: num(v) ?? 100 }), options: (c) => choices([10, 20, 50, 100, 1000], c.budget, (n) => ({ value: String(n), control: t("ph.number", { n }), phrase: t("ph.budget", { n }) })) }],
  grid_2x2: () => [
    { id: "xLabel", label: "set.xLabel", kind: "text", section: "in.axes", maxLength: 40, read: (c) => c.xLabel, write: (_c, v) => ({ xLabel: v }) },
    { id: "yLabel", label: "set.yLabel", kind: "text", section: "in.axes", maxLength: 40, read: (c) => c.yLabel, write: (_c, v) => ({ yLabel: v }) },
    skipping(),
  ],
  pin_on_image: () => [], quiz_choice: timing, quiz_text: timing, leaderboard: () => [], text: () => [],
};

/** Every setting of a slide with its current value, in the order the inspector shows them. */
export function settingsOf(s: Slide): Setting[] {
  const c = s.config as any;
  return (SPECS[s.type]() as Spec<any>[]).map((x) => ({ ...x, label: t(x.label), placeholder: x.placeholder && t(x.placeholder), value: x.read(c), options: x.options?.(c), write: (v) => x.write(c, v) }));
}

/** The sentence as text and settings in order. The order comes from the translation, never from code. */
export function sentenceOf(s: Slide): (string | Setting)[] {
  const all = new Map(settingsOf(s).map((x) => [x.id, x])), facts: Record<string, string> = {};
  if (s.type === "ranking") facts.n = String(s.config.items.length);
  if (s.type === "guess_number") facts.stepAgain = t("ph.number", { n: s.config.step });
  const text = t(`sent.${s.type}`) + (s.type === "guess_number" && s.config.correct !== null ? ` ${t("sent.target")}` : "");
  return text.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? all.get(x) ?? facts[x] ?? x : x)).filter((x) => x !== "");
}
/** The same sentence as plain words: the collapsed form. */
export const summary = (s: Slide) => sentenceOf(s).map((x) => (typeof x === "string" ? x : x.options?.find((o) => o.value === x.value)?.phrase ?? x.value)).join("");

export const withSetting = (s: Slide, x: Setting, v: string): Slide => ({ ...s, config: { ...s.config, ...x.write(v) } }) as Slide;
