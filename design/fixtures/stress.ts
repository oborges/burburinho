// Slides at the limits the editor allows: ten items, labels of sixty and of 120 characters, a 250-character question.
// Used by design/tools/check-type-floor.ts and the edge-case contact sheet. Synthetic content only.
import type { Slide, ThemeId } from "../../src/shared/types.ts";

export const LONG10 = {
  en: ["Generative AI assistants for every customer service channel", "Hybrid and multicloud infrastructure with shared governance", "Quantum computing for logistics and portfolio optimization", "Cybersecurity, identity and data protection for partners", "Process automation for finance, legal and people operations", "Edge computing in stores, warehouses and delivery vehicles", "Digital twins of factories, networks and energy consumption", "Open data platforms shared with suppliers and public bodies", "Low-code tools that let business teams build their own apps", "Observability and cost control across every cloud provider"],
  pt: ["Assistentes de IA generativa em todos os canais de atendimento", "Infraestrutura híbrida e multinuvem com governança compartilhada", "Computação quântica para otimização de logística e portfólio", "Cibersegurança, identidade e proteção de dados de parceiros", "Automação de processos nas áreas financeira, jurídica e de RH", "Computação de borda em lojas, armazéns e veículos de entrega", "Gêmeos digitais de fábricas, redes e consumo de energia", "Plataformas de dados abertos com fornecedores e governos", "Ferramentas low-code para as equipes criarem os próprios apps", "Observabilidade e controle de custos em todos os provedores"],
};
const SHORT10 = {
  en: ["Generative AI", "Hybrid cloud", "Quantum", "Cybersecurity", "Automation", "Edge computing", "Digital twins", "Open data", "Low-code", "Observability"],
  pt: ["IA generativa", "Nuvem híbrida", "Quântica", "Cibersegurança", "Automação", "Computação de borda", "Gêmeos digitais", "Dados abertos", "Low-code", "Observabilidade"],
};
const MORE = { en: ", including training, support and a yearly review of results by an independent group of experts", pt: ", incluindo treinamento, suporte e uma revisão anual dos resultados por um grupo independente de especialistas" };
const Q = { en: "Which investment should come first?", pt: "Qual investimento deve vir primeiro?" };
const Q250 = {
  en: "Thinking about the next two years, and about everything we heard from customers, partners and our own teams this week, which technology will have the greatest measurable impact on how your organization serves people, runs operations and manages its risks?",
  pt: "Pensando nos próximos dois anos, e em tudo o que ouvimos de clientes, de parceiros e das nossas próprias equipes nesta semana, qual tecnologia terá o maior impacto mensurável na forma como sua organização atende pessoas, opera e administra seus riscos?",
};
const items = (l: string[]) => l.map((label, i) => ({ id: `o${i + 1}`, label }));
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const VOTES = [24, 34, 23, 13, 12, 6, 5, 5, 1, 3];

export type StressEntry = { slide: Slide; answers: any[] };
export function stress(lang: "en" | "pt"): StressEntry[] {
  const r = rng(5), people = Array.from({ length: 126 }, (_, i) => i), long = LONG10[lang], short = SHORT10[lang], max = long.map((l) => [...l + MORE[lang]].slice(0, 120).join(""));
  const pick = (n: number) => { const w = VOTES.slice(0, n), t = w.reduce((a, b) => a + b, 0); let x = r() * t; return Math.max(1, w.findIndex((v) => (x -= v) < 0) + 1); };
  const mc = (id: string, l: string[], chart: "dots" | "bars" | "donut", o: object = {}, question = Q[lang]): StressEntry => ({ slide: { id, type: "multiple_choice", config: { question, options: items(l), multiple: false, showPercent: true, chart, ...o } } as Slide, answers: people.map(() => ({ choices: "multiple" in o ? [...new Set([pick(l.length), pick(l.length)])].map((x) => `o${x}`) : [`o${pick(l.length)}`] })) });
  const rank = (id: string, l: string[]): StressEntry => ({ slide: { id, type: "ranking", config: { question: Q[lang], items: items(l) } } as Slide, answers: people.map(() => ({ order: l.map((_, i) => [`o${i + 1}`, i + r() * 4] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]) })) });
  const pts = (id: string, l: string[]): StressEntry => ({ slide: { id, type: "hundred_points", config: { question: Q[lang], items: items(l), budget: 100 } } as Slide, answers: people.map(() => { const w = l.map(() => Math.floor((r() * 100) / l.length)); w[0] += 100 - w.reduce((a, b) => a + b, 0); return { points: Object.fromEntries(w.map((v, i) => [`o${i + 1}`, v])) }; }) });
  const scale = (id: string, l: string[]): StressEntry => ({ slide: { id, type: "scales", config: { question: Q[lang], statements: items(l), min: 1, max: 5, minLabel: lang === "en" ? "Not ready" : "Nada preparada", maxLabel: lang === "en" ? "Fully ready" : "Totalmente preparada", skippable: true } } as Slide, answers: people.map(() => ({ values: Object.fromEntries(l.map((_, i) => [`o${i + 1}`, 1 + Math.floor(r() * r() * 2.5 + r() * 2.5)])) })) });
  const grid = (id: string, l: string[]): StressEntry => ({ slide: { id, type: "grid_2x2", config: { question: Q[lang], statements: items(l), xLabel: lang === "en" ? "Effort" : "Esforço", yLabel: lang === "en" ? "Impact" : "Impacto", skippable: true } } as Slide, answers: people.slice(0, 30).map(() => ({ values: Object.fromEntries(l.map((_, i) => [`o${i + 1}`, { x: 0.1 + ((i * 37) % 80) / 100 + r() * 0.1, y: 0.1 + ((i * 53) % 80) / 100 + r() * 0.1 }])) })) });
  return [
    mc("bars10short", short, "bars"), mc("bars10", long, "bars"), mc("bars10max", max, "bars"), mc("bars10q250", long, "bars", {}, Q250[lang]), mc("bars7", long.slice(0, 7), "bars"), mc("bars5max", max.slice(0, 5), "bars"),
    mc("dots10short", short, "dots"), mc("dots10", long, "dots"), mc("dots10max", max, "dots"), mc("dots7", long.slice(0, 7), "dots"), mc("dots5max", max.slice(0, 5), "dots"),
    mc("donut10short", short, "donut"), mc("donut10", long, "donut"), mc("donut7", long.slice(0, 7), "donut"), mc("donut5max", max.slice(0, 5), "donut"),
    mc("multi10", long, "dots", { multiple: true }), mc("multibars10", long, "bars", { multiple: true }), mc("count10", long, "bars", { showPercent: false }),
    scale("scales10short", short), scale("scales10", long), scale("scales5", long.slice(0, 5)), scale("scales5max", max.slice(0, 5)),
    rank("ranking10short", short), rank("ranking10", long), rank("ranking5max", max.slice(0, 5)),
    pts("points10short", short), pts("points10", long), pts("points5max", max.slice(0, 5)),
    grid("grid10short", short), grid("grid10", long), grid("grid5max", max.slice(0, 5)),
    { slide: { id: "cloud60", type: "word_cloud", config: { question: Q[lang], maxPerPerson: 0 } } as Slide, answers: Array.from({ length: 64 }, (_, i) => Array(1 + Math.floor(40 / (i + 1))).fill({ text: `${short[i % 10].split(" ")[0]}${i > 9 ? ` ${short[(i * 7 + 3) % 10].split(" ")[0].toLowerCase()} ${Math.floor(i / 10)}` : ""}`.slice(0, 25) })).flat() },
    { slide: { id: "openlong", type: "open_ended", config: { question: Q[lang], multiple: true, voting: true } } as Slide, answers: max.map((text, i) => ({ text: `${text}. ${long[(i + 3) % 10]}.`, upvotes: people.slice(0, 30 - i * 3) })) },
    { slide: { id: "qalong", type: "qa", config: { question: Q[lang], upvoting: true } } as Slide, answers: max.map((text, i) => ({ text: `${text}?`, upvotes: people.slice(0, 40 - i * 4) })) },
    { slide: { id: "textlong", type: "text", config: { heading: Q250[lang], body: long.join("\n") } } as Slide, answers: [] },
    // Ranking rules: people may stop early, and equal scores share a place. Scores 40, 40, 31, 31, 6 from 16 people.
    { slide: { id: "ranktie", type: "ranking", config: { question: Q[lang], items: items(short.slice(0, 5)) } } as Slide, answers: [...Array(4).fill({ order: ["o1", "o2"] }), ...Array(4).fill({ order: ["o2", "o1"] }), ...Array(3).fill({ order: ["o3", "o4"] }), ...Array(3).fill({ order: ["o4", "o3"] }), { order: ["o5", "o3"] }, { order: ["o5", "o4"] }] },
  ];
}
export const STRESS = stress("en").map((e) => e.slide.id);
export const STRESS_DECKS: { key: string; lang: "en" | "pt"; theme: ThemeId; code: string }[] = [{ key: "stressen", lang: "en", theme: "daylight", code: "48217313" }, { key: "stresspt", lang: "pt", theme: "midnight", code: "48217314" }];
