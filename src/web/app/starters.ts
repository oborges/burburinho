// Example slides for an empty workspace. They show what each kind of slide looks like; choosing one creates a blank slide of that kind.
import type { SlideResults } from "../../shared/protocol.ts";
import type { Slide, SlideType } from "../../shared/types.ts";
import { locale, type Locale } from "../common/i18n.ts";

type Starter = { type: SlideType; title: string; body: string; slide: Slide; results: SlideResults[SlideType] };
const opts = (l: string[]) => l.map((label, i) => ({ id: `o${i}`, label }));
const build = (c: { ask: string[]; quiz: string; options: string[]; cloud: string; words: string[]; qa: string; questions: string[] }): Starter[] => [
  { type: "quiz_choice", title: c.ask[0], body: c.ask[1], slide: { id: "s1", type: "quiz_choice", config: { question: c.quiz, options: opts(c.options), correctId: "o1", timeLimit: 30, scoring: "time" } }, results: { counts: { o0: 14, o1: 23, o2: 9, o3: 6 }, answered: 52 } },
  { type: "word_cloud", title: c.ask[2], body: c.ask[3], slide: { id: "s2", type: "word_cloud", config: { question: c.cloud, maxPerPerson: 3 } }, results: { words: c.words.map((text, i) => ({ text, count: [19, 14, 11, 8, 6, 5, 3, 2][i] })) } },
  { type: "qa", title: c.ask[4], body: c.ask[5], slide: { id: "s3", type: "qa", config: { question: c.qa, upvoting: true } }, results: { questions: c.questions.map((text, i) => ({ id: `q${i}`, text, upvotes: [31, 18, 12][i], answered: false })) } },
];
const STARTERS: Record<Locale, Starter[]> = {
  en: build({
    ask: ["Run a quiz", "Right answers score, and fast ones score more.", "Collect words", "A word cloud that grows as people answer.", "Take questions", "The room votes on what to answer first."],
    quiz: "Which planet has the shortest day?", options: ["Earth", "Jupiter", "Mars", "Venus"],
    cloud: "Your week, in one word", words: ["busy", "good", "focused", "long", "fun", "quiet", "new", "rainy"],
    qa: "What do you want to know?", questions: ["When does the new office open?", "Can we keep remote Fridays?", "What changes for the support team?"],
  }),
  "pt-BR": build({
    ask: ["Faça um quiz", "Quem acerta pontua, e quem responde rápido pontua mais.", "Colete palavras", "Uma nuvem que cresce conforme as pessoas respondem.", "Receba perguntas", "O público vota no que responder primeiro."],
    quiz: "Qual planeta tem o dia mais curto?", options: ["Terra", "Júpiter", "Marte", "Vênus"],
    cloud: "Sua semana em uma palavra", words: ["corrida", "boa", "focada", "longa", "leve", "calma", "nova", "chuvosa"],
    qa: "O que vocês querem saber?", questions: ["Quando abre o novo escritório?", "As sextas remotas continuam?", "O que muda para o time de suporte?"],
  }),
};
export const starters = () => STARTERS[locale()];
