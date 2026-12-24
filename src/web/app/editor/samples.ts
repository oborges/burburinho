// Answers for the editor's preview, so an author sees a result before anybody votes. Invented, always the same, and never
// sent or saved. They go through the product's own aggregation, so the picture is the one real answers would give.
import type { BoardRow } from "../../../shared/protocol.ts";
import { aggregate, AVATAR_SET } from "../../../shared/slides.ts";
import type { ResponseRecord, Slide } from "../../../shared/types.ts";
import { locale } from "../../common/i18n.ts";

export const SAMPLE_PEOPLE = 120, SAMPLE_JOINED = 140; // a round, invented room
const TEXTS = {
  en: { words: ["example", "idea", "another", "sample", "one more", "longer phrase", "short", "answer", "third", "new", "word", "last"], lines: ["A short sample answer", "Another sample answer, a little longer than the first one", "One more", "Sample answers show how the wall fills up", "The last sample answer"], asks: ["What will people ask here?", "A longer sample question, about as long as a real one tends to be?", "And a short one?"], name: "Person" },
  "pt-BR": { words: ["exemplo", "ideia", "outra", "amostra", "mais uma", "frase mais longa", "curta", "resposta", "terceira", "nova", "palavra", "última"], lines: ["Uma resposta curta de exemplo", "Outra resposta de exemplo, um pouco maior que a primeira", "Mais uma", "As respostas de exemplo mostram como o mural se enche", "A última resposta de exemplo"], asks: ["O que vão perguntar aqui?", "Uma pergunta de exemplo mais longa, do tamanho de uma pergunta de verdade?", "E uma curta?"], name: "Pessoa" },
};
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const WEIGHT = [52, 34, 14, 26, 18, 9, 12, 7, 5, 4];

function payloads(s: Slide, even: boolean): { payload: any; points?: number }[] {
  const r = rng(11), people = Array.from({ length: SAMPLE_PEOPLE }, (_, i) => i), T = TEXTS[locale()];
  const pick = (n: number) => { if (even) return Math.floor(r() * n); const w = WEIGHT.slice(0, n); while (w.length < n) w.push(3); let x = r() * w.reduce((a, b) => a + b, 0); return Math.max(0, w.findIndex((v) => (x -= v) < 0)); };
  const near = (c: number, d: number) => Math.min(0.97, Math.max(0.03, c + (r() + r() - 1) * d));
  switch (s.type) {
    case "multiple_choice": { const o = s.config.options; return people.map(() => { const a = pick(o.length); return { payload: { choices: s.config.multiple ? [...new Set([a, pick(o.length), pick(o.length)])].map((i) => o[i].id) : [o[a].id] } }; }); }
    case "quiz_choice": { const o = s.config.options, right = Math.max(0, o.findIndex((x) => x.id === s.config.correctId)), order = [right, ...o.map((_, i) => i).filter((i) => i !== right)]; return people.map(() => ({ payload: { choice: o[order[pick(o.length)]].id } })); }
    case "quiz_text": return people.map((i) => ({ payload: { text: "" }, points: i % 3 ? 1000 : 0 }));
    case "word_cloud": return T.words.flatMap((text, i) => Array(Math.max(2, 22 - i * 2)).fill({ payload: { text } }));
    case "open_ended": return T.lines.map((text, i) => ({ payload: { text, upvotes: Array(18 - i * 4).fill("") } }));
    case "qa": return T.asks.map((text, i) => ({ payload: { text, upvotes: Array(31 - i * 11).fill("") } }));
    case "scales": { const { min, max, statements } = s.config, span = max - min; return people.map(() => ({ payload: { values: Object.fromEntries(statements.map((x, i) => [x.id, min + Math.round(near([0.7, 0.45, 0.82, 0.3, 0.6][i % 5], 0.5) * span)])) } })); }
    case "ranking": return people.map(() => ({ payload: { order: s.config.items.map((x, i) => [x.id, i + r() * 3.4] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]) } }));
    case "guess_number": { const { min, max, correct } = s.config, c = correct === null ? 0.55 : Math.min(0.9, Math.max(0.1, (correct - min) / (max - min || 1))); return people.map(() => ({ payload: { value: min + Math.round((near(c, 0.4) * (max - min)) / s.config.step) * s.config.step } })); }
    case "hundred_points": { const it = s.config.items, b = s.config.budget; return people.map(() => { const w = it.map((_, i) => (WEIGHT[i] ?? 3) * (0.4 + r())), sum = w.reduce((x, y) => x + y, 0); const p = w.map((x) => Math.floor((x / sum) * b)); p[0] += b - p.reduce((x, y) => x + y, 0); return { payload: { points: Object.fromEntries(it.map((x, i) => [x.id, p[i]])) } }; }); }
    case "grid_2x2": { const at = [[0.8, 0.7], [0.3, 0.8], [0.25, 0.3], [0.6, 0.4], [0.7, 0.2], [0.45, 0.6], [0.15, 0.55], [0.55, 0.85]]; return people.slice(0, 40).map(() => ({ payload: { values: Object.fromEntries(s.config.statements.map((x, i) => [x.id, { x: near(at[i % 8][0], 0.2), y: near(at[i % 8][1], 0.2) }])) } })); }
    case "pin_on_image": { const at = [[0.25, 0.3], [0.7, 0.35], [0.5, 0.7]]; return people.slice(0, 60).map((i) => ({ payload: { x: near(at[i % 3][0], 0.2), y: near(at[i % 3][1], 0.2) } })); }
    default: return [];
  }
}

/** Results of the sample answers for this slide; with `nobody`, of no answers at all; with `even`, of a room that does not agree. */
export function sampleResults(s: Slide, nobody = false, even = false): any {
  if (s.type === "text") return null;
  if (s.type === "leaderboard") return nobody ? { rows: [] } : { rows: [4200, 3950, 3610, 3240, 2980, 2410, 1900, 1520].map((points, i): BoardRow => ({ rank: i + 1, name: `${TEXTS[locale()].name} ${i + 1}`, avatar: AVATAR_SET[i], points, gained: [980, 1000, 720, 860, 0, 640, 900, 0][i] })) };
  const rs = nobody ? [] : payloads(s, even).map((x, i): ResponseRecord => ({ id: `s${i}`, slideId: s.id, participantId: `p${i}`, payload: x.payload, points: x.points ?? 0, meta: {}, createdAt: i }));
  return aggregate(s, rs, { all: rs, slides: [s], participants: new Map() });
}
