// One answer as text, for the results table and the CSV. The CSV is always written in English; a screen passes its own words.
import type { Item, Slide } from "./types.ts";

export const EN_ANSWER = { untitled: "(untitled option)", statement: "Statement", skipped: "skipped", number: (n: number) => String(n) };
export function describeAnswer(slide: Slide, payload: any, words = EN_ANSWER): string {
  const label = (items: Item[], id: string) => items.find((i) => i.id === id)?.label || words.untitled;
  switch (slide.type) {
    case "multiple_choice": return payload.choices.map((id: string) => label(slide.config.options, id)).join("; ");
    case "quiz_choice": return label(slide.config.options, payload.choice);
    case "ranking": return payload.order.map((id: string, i: number) => `${i + 1}. ${label(slide.config.items, id)}`).join("; ");
    case "scales": return slide.config.statements.map((s) => `${s.label || words.statement}: ${payload.values[s.id] ?? words.skipped}`).join("; ");
    case "guess_number": return words.number(payload.value);
    case "hundred_points": return slide.config.items.filter((i) => payload.points[i.id]).map((i) => `${label(slide.config.items, i.id)}: ${payload.points[i.id]}`).join("; ");
    case "grid_2x2": return slide.config.statements.map((st) => { const v = payload.values[st.id]; return `${st.label || words.statement}: ${v ? `${slide.config.xLabel} ${Math.round(v.x * 100)}%, ${slide.config.yLabel} ${Math.round(v.y * 100)}%` : words.skipped}`; }).join("; ");
    case "pin_on_image": return `x ${Math.round(payload.x * 100)}%, y ${Math.round(payload.y * 100)}%`;
    default: return payload.text ?? JSON.stringify(payload);
  }
}
