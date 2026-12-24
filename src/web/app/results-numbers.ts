// What a chart says, as exact lines beside the small slide: what it is about, its number, and what that number counts.
// The same numbers as on the stage (DATAVIZ.md): shares of people when several answers were allowed, otherwise of answers.
import { chartText } from "@bb/components/dataviz.tsx";
import { percents } from "@bb/components/dots.ts";
import { NO_NAME } from "../../shared/slides.ts";
import type { Item, Slide } from "../../shared/types.ts";
import { formatNumber, locale, t } from "../common/i18n.ts";

export type Line = { label: string; value: string; about: string };
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function numbersOf(slide: Slide, agg: any): Line[] {
  const x = chartText(locale()), one = (n: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n), line = (label: string, value: string, about = ""): Line => ({ label, value, about });
  const each = (items: Item[], other: string, f: (id: string) => [string, string?]) => items.map((i) => line(i.label || other, ...f(i.id))), stat = (id: string) => agg?.statements?.find((s: any) => s.id === id);
  switch (slide.type) {
    case "multiple_choice": {
      const c = slide.config, counts = c.options.map((o): number => agg?.counts?.[o.id] ?? 0), all = counts.reduce((a, b) => a + b, 0), people = agg?.voters ?? 0, ofPeople = c.multiple && c.chart !== "donut";
      const shares = ofPeople ? counts.map((n) => (people ? Math.round((n / people) * 100) : 0)) : percents(counts);
      return c.options.map((o, i) => line(`${LETTERS[i]}. ${o.label || x.option}`, `${shares[i]}%`, !c.multiple ? x.votes(counts[i]!) : ofPeople ? x.partOfPeople(counts[i]!, people) : x.partOfChoices(counts[i]!, all)));
    }
    case "quiz_choice": { const c = slide.config, counts = c.options.map((o): number => agg?.counts?.[o.id] ?? 0), shares = percents(counts); return c.options.map((o, i) => line(`${LETTERS[i]}. ${o.label || x.option}${o.id === c.correctId ? ` (${x.correct})` : ""}`, `${shares[i]}%`, x.votes(counts[i]!))); }
    case "quiz_text": { const counts = [agg?.correct ?? 0, agg?.wrong ?? 0], shares = percents(counts); return [x.correct, x.notCorrect].map((l, i) => line(l, `${shares[i]}%`, x.people(counts[i]))); }
    case "word_cloud": return (agg?.words ?? []).map((w: any) => line(w.text, formatNumber(w.count)));
    case "open_ended": return (agg?.items ?? []).map((i: any) => line(i.text, "", slide.config.voting ? x.agree(i.upvotes) : ""));
    case "qa": return (agg?.questions ?? []).map((q: any) => line(q.text, "", `${x.upvotes(q.upvotes)}${q.answered ? `, ${x.answeredMark}` : ""}`));
    case "scales": return each(slide.config.statements, x.statement, (id) => { const s = stat(id); return s?.n ? [one(s.mean), `${x.average}, ${x.fromAnswers(s.n)}`] : ["–"]; });
    case "hundred_points": { const c = slide.config, totals = c.items.map((i): number => agg?.totals?.[i.id] ?? 0), shares = percents(totals); return c.items.map((it, i) => line(it.label || x.item, `${shares[i]}%`, `${formatNumber(totals[i]!)} ${x.points}`)); }
    case "grid_2x2": return each(slide.config.statements, x.statement, (id) => { const m = stat(id)?.mean; return m ? ["", `${slide.config.xLabel} ${Math.round(m.x * 100)}, ${slide.config.yLabel} ${Math.round(m.y * 100)}`] : ["–"]; });
    case "guess_number": { const c = slide.config; return agg?.n ? [line(x.median, one(agg.median)), line(x.averageTitle, one(agg.mean)), ...(typeof c.correct === "number" ? [line(x.target, one(c.correct), agg.within == null ? "" : x.within(agg.within, agg.n))] : [])] : []; }
    case "leaderboard": return (agg?.rows ?? []).map((r: any, i: number) => line(`${i + 1}. ${r.name === NO_NAME ? t("board.noName") : r.name}`, formatNumber(r.points), x.points));
    default: return []; // ranking has its table of points; pins are only a picture
  }
}
