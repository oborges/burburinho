// Builds the deterministic capture database: fixed ids, join codes, timestamps, people and answers.
// Usage: node design/fixtures/build.ts <dir> [n]   writes <dir>/fixtures.db and <dir>/uploads/
// With n: a workspace of n presentations plus three in the trash (workspace.ts) instead of the stage decks.
// Nothing here touches production code or its randomness: rows are written straight into a throwaway SQLite file
// whose tables are created by the app's own src/server/db.ts.
//
// The content is Concept D's own (design/prototypes/concept-d/content.ts), so production and prototype show the same slide.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ResponseRecord, Slide, ThemeId } from "../../src/shared/types.ts";
import { floorPlanPng, targetPng } from "./floorplan.ts";
import { stress, STRESS_DECKS } from "./stress.ts";

const dir = process.argv[2];
if (!dir) { console.error("usage: node design/fixtures/build.ts <dir>"); process.exit(2); }
mkdirSync(join(dir, "uploads"), { recursive: true });
for (const s of ["", "-shm", "-wal"]) rmSync(join(dir, `fixtures.db${s}`), { force: true });
process.env.BURBURINHO_DB = join(dir, "fixtures.db");
const { db } = await import("../../src/server/db.ts");
writeFileSync(join(dir, "uploads/fxfloorplan.png"), floorPlanPng());
for (const [name, w, h] of [["tall", 600, 1400], ["wide", 2400, 500], ["square", 900, 900]] as const) writeFileSync(join(dir, `uploads/fx${name}.png`), targetPng(w, h));

const content = async (lang: "en" | "pt") => {
  (globalThis as any).location = { search: `?lang=${lang}` };
  return (await import(`../prototypes/concept-d/content.ts?${lang}`)).T;
};
const EN = await content("en"), PT = await content("pt");

const T0 = Date.UTC(2027, 0, 15, 13, 0, 0); // one hour before the frozen clock
const AVATARS = ["🦊", "🐼", "🦉", "🐙", "🦁", "🐸", "🐧", "🦋"];
const items = (l: string[]) => l.map((label, i) => ({ id: `o${i + 1}`, label }));
const spread = (counts: number[]) => counts.flatMap((n, i) => Array<number>(n).fill(i));
/** Repeatable pseudo-random numbers, so clouds of points look natural and never change. */
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

type Entry = { slide: Slide; answers?: any[]; points?: number[]; meta?: object[] };
type Deck = { key: string; title: string; theme: ThemeId; code: string; entries: Entry[] };

const LONG_LABEL = {
  en: ["Generative AI and autonomous agents across every customer channel", "Hybrid and multicloud infrastructure with shared governance", "Quantum computing for logistics and portfolio optimization", "Cybersecurity, identity and data protection for partners"],
  pt: ["IA generativa e agentes autônomos em todos os canais de atendimento", "Infraestrutura híbrida e multinuvem com governança compartilhada", "Computação quântica para otimização de logística e de portfólio", "Cibersegurança, identidade e proteção de dados para parceiros"],
};
// 250 characters is the editor's limit for a question.
const MAX_Q = {
  en: "Thinking about the next two years, and about everything we heard from customers, partners and our own teams this week, which technology will have the greatest measurable impact on how your organization serves people, runs operations and manages its risks?",
  pt: "Pensando nos próximos dois anos, e em tudo o que ouvimos de clientes, de parceiros e das nossas próprias equipes nesta semana, qual tecnologia terá o maior impacto mensurável na forma como sua organização atende pessoas, opera e administra seus riscos?",
};
const trim250 = (s: string) => [...s].slice(0, 250).join("");

function entries(T: typeof EN, lang: "en" | "pt", long: boolean): Entry[] {
  const r = rng(7), q = (s: string) => (long ? T.longQuestion : s), L = long ? LONG_LABEL[lang] : T.options as string[];
  const lab = (l: string[]) => (long ? l.map((x, i) => `${x}: ${L[i % L.length].toLowerCase()}`) : l);
  const jitter = (c: number, s = 0.16) => Math.round(Math.min(0.97, Math.max(0.03, c + (r() + r() - 1) * s)) * 1000) / 1000;
  const votes = spread([52, 34, 14, 26]);
  const quizVotes = spread([14, 39, 61, 12]);
  const scaleCols = (T.scales as [string, number[]][]).map(([, c]) => spread(c).map((i) => i + 1));
  const ideas = lang === "en" ? ["Offline mode", "Single sign-on", "Dark mode", "CSV import", "Slack integration"] : ["Modo offline", "Login único", "Modo escuro", "Importação de CSV", "Integração com Slack"];
  const centres: [number, number][] = [[0.8, 0.7], [0.6, 0.8], [0.25, 0.35], [0.3, 0.65], [0.45, 0.55]];
  const spots: [number, number][] = [[0.2, 0.25], [0.5, 0.25], [0.83, 0.25], [0.5, 0.75]];
  const open = T.open as [string, number][], qa = T.qa as [string, number, boolean][];
  const named = (i: number) => i >= 53 && i < 61; // quiz answers 53–60 are the fastest correct ones
  const voters = (n: number) => Array.from({ length: n }, (_, i) => i);
  return [
    { slide: { id: "text", type: "text", notes: T.notes, config: { heading: long ? T.longQuestion : T.deck, body: long ? `${T.deckSub}\n${L.join(". ")}.` : T.deckSub } } },
    { slide: { id: "choice", type: "multiple_choice", notes: T.notes, config: { question: q(T.question), options: items(L), multiple: false, showPercent: true, chart: "bars" } }, answers: votes.map((v) => ({ choices: [`o${v + 1}`] })) },
    { slide: { id: "cloud", type: "word_cloud", config: { question: q(T.cloudQuestion), maxPerPerson: 3 } }, answers: (T.words as [string, number][]).flatMap(([text, n]) => Array(n).fill({ text })) },
    { slide: { id: "open", type: "open_ended", config: { question: q(T.openQuestion), multiple: false, voting: true } }, answers: open.map(([text, n]) => ({ text: long ? `${text} ${text}` : text, upvotes: voters(n) })) },
    { slide: { id: "scales", type: "scales", config: { question: q(T.scalesQuestion), statements: items(lab(T.scales.map((s: any) => s[0]))), min: 1, max: 5, minLabel: T.scaleMin, maxLabel: T.scaleMax, skippable: true } }, answers: voters(120).map((i) => ({ values: { o1: scaleCols[0][i] ?? null, o2: scaleCols[1][i] ?? null, o3: scaleCols[2][i] ?? null } })) },
    { slide: { id: "ranking", type: "ranking", config: { question: q(T.rankingQuestion), items: items(lab(T.ranking.map((s: any) => s[0]))) } }, answers: voters(126).map(() => ({ order: ["o1", "o2", "o3", "o4", "o5"].map((id, i) => [id, i + r() * 3] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]) })) },
    { slide: { id: "qa", type: "qa", config: { question: q(T.qaTitle), upvoting: true } }, answers: qa.map(([text, n]) => ({ text, upvotes: voters(n) })), meta: qa.map(([, , answered]) => (answered ? { answered: true } : {})) },
    { slide: { id: "guess", type: "guess_number", config: { question: q(lang === "en" ? "How many workloads did we move to the cloud last year?" : "Quantas cargas de trabalho movemos para a nuvem no ano passado?"), min: 0, max: 1000, step: 10, correct: 640, tolerance: 50 } }, answers: voters(126).map(() => ({ value: Math.round((250 + (r() + r() + r()) * 230) / 10) * 10 })) },
    { slide: { id: "points", type: "hundred_points", config: { question: q(lang === "en" ? "Where should we invest next quarter?" : "Onde devemos investir no próximo trimestre?"), items: items(L), budget: 100 } }, answers: voters(126).map(() => { const a = 20 + Math.floor(r() * 40), b = Math.floor(r() * 30); return { points: { o1: a, o2: b, o3: Math.floor((100 - a - b) / 3), o4: 100 - a - b - Math.floor((100 - a - b) / 3) } }; }) },
    { slide: { id: "grid", type: "grid_2x2", config: { question: q(lang === "en" ? "Place each idea by effort and impact" : "Posicione cada ideia por esforço e impacto"), statements: items(lab(ideas)), xLabel: lang === "en" ? "Effort" : "Esforço", yLabel: lang === "en" ? "Impact" : "Impacto", skippable: true } }, answers: voters(30).map(() => ({ values: Object.fromEntries(centres.map(([x, y], i) => [`o${i + 1}`, { x: jitter(x, 0.25), y: jitter(y, 0.25) }])) })) },
    { slide: { id: "pin", type: "pin_on_image", config: { question: q(lang === "en" ? "Where do you usually work from in the office?" : "De onde você costuma trabalhar no escritório?"), image: "/uploads/fxfloorplan.png" } }, answers: voters(60).map((i) => ({ x: jitter(spots[i % 4][0]), y: jitter(spots[i % 4][1]) })) },
    { slide: { id: "quiz", type: "quiz_choice", config: { question: q(T.quizQuestion), options: items(long ? L : T.quizOptions), correctId: "o3", timeLimit: 20, scoring: "time" } }, answers: quizVotes.map((v, i) => ({ choice: `o${v + 1}`, elapsedMs: 1000 + i * 100 })), points: quizVotes.map((v, i) => (v === 2 ? 975 - i * 2 : 0)) },
    { slide: { id: "quiztext", type: "quiz_text", config: { question: q(lang === "en" ? "Which city hosted our first cloud summit?" : "Qual cidade recebeu nosso primeiro encontro de nuvem?"), answers: ["São Paulo", "Sampa"], timeLimit: 20, scoring: "fixed" } }, answers: voters(100).map((i) => ({ text: i % 3 || named(i) ? "São Paulo" : "Lisboa", elapsedMs: 2000 + i * 50 })), points: voters(100).map((i) => (i % 3 || named(i) ? 1000 : 0)) },
    { slide: { id: "board", type: "leaderboard", config: { title: long ? T.longQuestion : T.leaderboard } } },
    // Extra states after the 14 types
    { slide: { id: "donut", type: "multiple_choice", config: { question: q(T.multiQuestion), options: items(long ? L : T.multiOptions), multiple: true, showPercent: true, chart: "donut" } }, answers: votes.map((v, i) => ({ choices: [`o${v + 1}`, `o${((v + 1 + (i % 2)) % (long ? 4 : 5)) + 1}`] })) },
    { slide: { id: "ten", type: "multiple_choice", config: { question: q(T.multiQuestion), options: items([...(long ? L : T.options), ...T.multiOptions, lang === "en" ? "None" : "Nenhuma"].slice(0, 10)), multiple: false, showPercent: false, chart: "bars" } }, answers: voters(126).map((i) => ({ choices: [`o${(Math.floor(r() * r() * 10) + (i % 2)) % 10 + 1}`] })) },
    { slide: { id: "maxq", type: "multiple_choice", config: { question: trim250(MAX_Q[lang]), options: items(L), multiple: false, showPercent: true, chart: "bars" } }, answers: votes.map((v) => ({ choices: [`o${v + 1}`] })) },
    { slide: { id: "empty", type: "multiple_choice", config: { question: "", options: items(["", "", ""]), multiple: false, showPercent: false, chart: "bars" } } },
    { slide: { id: "quizlive", type: "quiz_choice", config: { question: q(T.quizQuestion), options: items(long ? L : T.quizOptions), correctId: "o3", timeLimit: 300, scoring: "time" } } },
    // Step 4: dots, several answers, the same total split differently, and images of other shapes
    { slide: { id: "dots", type: "multiple_choice", config: { question: q(T.question), options: items(L), multiple: false, showPercent: true, chart: "dots" } }, answers: votes.map((v) => ({ choices: [`o${v + 1}`] })) },
    { slide: { id: "dotsb", type: "multiple_choice", config: { question: q(T.question), options: items(L), multiple: false, showPercent: true, chart: "dots" } }, answers: spread([5, 11, 90, 20]).map((v) => ({ choices: [`o${v + 1}`] })) },
    { slide: { id: "multi", type: "multiple_choice", config: { question: q(T.multiQuestion), options: items(long ? L : T.multiOptions), multiple: true, showPercent: true, chart: "dots" } }, answers: votes.map((v, i) => ({ choices: [`o${v + 1}`, `o${((v + 1 + (i % 2)) % (long ? 4 : 5)) + 1}`] })) },
    ...(["tall", "wide", "square"] as const).map((id) => ({ slide: { id, type: "pin_on_image", config: { question: q(lang === "en" ? "Where do you usually work from in the office?" : "De onde você costuma trabalhar no escritório?"), image: `/uploads/fx${id}.png` } }, answers: [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]].map(([x, y]) => ({ x, y })) })),
  ] as Entry[];
}

const all = entries(EN, "en", false);
const decks: Deck[] = [
  { key: "daylight", title: EN.deck, theme: "daylight", code: "48217305", entries: all },
  { key: "midnight", title: EN.deck, theme: "midnight", code: "48217306", entries: all },
  { key: "meadow", title: EN.deck, theme: "meadow", code: "48217307", entries: all },
  { key: "ember", title: EN.deck, theme: "ember", code: "48217308", entries: all },
  { key: "longen", title: `${EN.deck} (long copy)`, theme: "daylight", code: "48217309", entries: entries(EN, "en", true) },
  { key: "longpt", title: `${PT.deck} (texto longo)`, theme: "midnight", code: "48217310", entries: entries(PT, "pt", true) },
  // The same slides before anybody answers; 148 people have joined.
  ...(["daylight", "midnight"] as const).map((theme, i): Deck => ({ key: `new${theme}`, title: `${EN.deck} (no answers)`, theme, code: `4821731${i + 1}`, entries: all.map(({ slide }) => ({ slide })) })),
  ...STRESS_DECKS.map((d): Deck => ({ key: d.key, title: `${EN.deck} (limits, ${d.lang})`, theme: d.theme, code: d.code, entries: stress(d.lang) })),
  // Brazilian Portuguese at its usual length, for the editorial review.
  { key: "brasil", title: PT.deck, theme: "daylight", code: "48217315", entries: entries(PT, "pt", false) },
];

const put = db.prepare("INSERT INTO presentations (id, data, code, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)");
const putS = db.prepare("INSERT INTO sessions (id, presentation_id, started_at) VALUES (?, ?, ?)");
const putP = db.prepare("INSERT INTO participants (id, session_id, device_id, name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)");
const putR = db.prepare("INSERT INTO responses (id, session_id, slide_id, participant_id, payload, points, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
const NAMES = (EN.leaders as [string, number, number][]).map((l) => l[0]);
const isNamed = (i: number) => i % 8 === 0 && i / 8 < NAMES.length;
const everyone = Array.from({ length: 148 }, (_, i) => i);
const QUIZ_ORDER = [...everyone.filter(isNamed), ...everyone.filter((i) => !isNamed(i))];
db.exec("BEGIN");
if (process.argv[3] !== undefined) {
  const { workspaceDecks } = await import("./workspace.ts");
  workspaceDecks(all.map((e) => ({ slide: e.slide, answers: e.answers ?? [], meta: e.meta ?? [] })), Number(process.argv[3])).forEach((d) => {
    put.run(d.id, JSON.stringify({ title: d.title, theme: d.theme, slides: d.slides }), d.code, d.id, d.updatedAt, d.updatedAt);
    if (d.deletedAt) db.prepare("UPDATE presentations SET deleted_at = ? WHERE id = ?").run(d.deletedAt, d.id);
    if (!d.people) return;
    putS.run(`${d.id}-s`, d.id, d.presentedAt);
    for (let i = 0; i < d.people; i++) putP.run(`${d.id}-p${i}`, `${d.id}-s`, `fx-device-${i}`, `Guest ${i + 1}`, AVATARS[i % AVATARS.length], d.presentedAt + i);
    d.answers.forEach((a, i) => putR.run(`${d.id}-r${i}`, `${d.id}-s`, d.cover, `${d.id}-p${i % d.people!}`, JSON.stringify(Array.isArray(a.upvotes) ? { ...a, upvotes: a.upvotes.filter((v: number) => v < d.people!).map((v: number) => `${d.id}-p${v}`) } : a), 0, JSON.stringify(d.meta[i] ?? {}), d.presentedAt + 60_000 + i));
  });
} else {
decks.forEach((d, k) => {
  const sid = `fxs-${d.key}`;
  put.run(`fx-${d.key}`, JSON.stringify({ title: d.title, theme: d.theme, slides: d.entries.map((e) => e.slide) }), d.code, `fx${d.key}`, T0, T0 + (decks.length - k) * 60_000);
  putS.run(sid, `fx-${d.key}`, T0);
  // 148 people joined, as in Concept D. The first 126 answer the main question.
  for (let i = 0; i < 148; i++) putP.run(`${d.key}-p${i}`, sid, `fx-device-${i}`, isNamed(i) ? NAMES[i / 8] : `Guest ${i + 1}`, AVATARS[i % AVATARS.length], T0 + i);
  d.entries.forEach((e, s) => e.answers?.forEach((a, i) => {
    const payload = Array.isArray(a.upvotes) ? { ...a, upvotes: a.upvotes.map((v: number) => `${d.key}-p${v}`) } : a;
    // The winning quiz answers go to the named people first, so the leaderboard shows the same eight names.
    const who = e.points ? QUIZ_ORDER[(i - 53 + 148) % 148] : i % 148;
    const rec: Pick<ResponseRecord, "id"> = { id: `${d.key}-${e.slide.id}-${i}` };
    putR.run(rec.id, sid, e.slide.id, `${d.key}-p${who}`, JSON.stringify(payload), e.points?.[i] ?? 0, JSON.stringify(e.meta?.[i] ?? {}), T0 + s * 60_000 + i);
  }));
});
// Three sessions of one presentation, for the results page: the newest with nobody in it, one that kept its slides, and one
// from before copies were kept. The presentation was edited after both.
for (const [lang, T, code] of [["en", EN, "48217330"], ["pt", PT, "48217331"]] as const) {
  const id = `fx-session-${lang}`, list = entries(T, lang, false).slice(0, 14), slides = list.map((e) => e.slide), q = slides.findIndex((s) => s.type === "multiple_choice"), cut = slides.findIndex((s) => s.type === "guess_number");
  const DAY = 86_400_000, unseen = list.length - 2; // the last two were never reached
  const bare = (x: Slide[]) => JSON.stringify({ title: T.deck, theme: "daylight", slides: x.map(({ notes, ...s }: any) => s) });
  const first = structuredClone(slides[q]) as any; first.config.question = lang === "en" ? "Which technology matters most to your organization?" : "Qual tecnologia é mais importante para a sua organização?";
  const now = slides.filter((s) => s.type !== "guess_number" && s.type !== "open_ended").map((s) => (s.type === "scales" ? { ...s, config: { ...s.config, question: lang === "en" ? "How prepared are we for 2028?" : "Quão preparados estamos para 2028?" } } : s)) as Slide[];
  put.run(id, JSON.stringify({ title: T.deck, theme: "daylight", slides: now }), code, `fxsession${lang}`, T0 - 9 * DAY, T0);
  for (const [name, at, people] of [["old", T0 - 8 * DAY, 22], ["kept", T0 - DAY, 148], ["empty", T0, 0]] as const) {
    const sid = `${id}-${name}`; putS.run(sid, id, at);
    if (!people) continue;
    db.prepare("UPDATE sessions SET ended_at = ? WHERE id = ?").run(at + 3_600_000, sid);
    for (let i = 0; i < people; i++) putP.run(`${sid}-p${i}`, sid, `fx-device-${i}`, isNamed(i) ? NAMES[i / 8] : null, AVATARS[i % AVATARS.length], at + i);
    if (name === "kept") {
      db.prepare("INSERT INTO session_decks VALUES (?, 1, ?, ?, ?)").run(sid, bare(slides), bare(slides.filter((_, i) => i !== cut)), at);
      const show = db.prepare("INSERT INTO session_shown VALUES (?, ?, ?, ?, ?)"), clean = ({ notes, ...s }: any) => JSON.stringify(s);
      slides.slice(0, unseen).forEach((s, i) => { if (i === q) show.run(sid, s.id, 1, clean(first), at + i * 1000); show.run(sid, s.id, i === q ? 2 : 1, clean(s), at + i * 1000 + 500); });
    }
    const insert = db.prepare("INSERT INTO responses (id, session_id, slide_id, participant_id, payload, points, meta, created_at, slide_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    list.slice(0, unseen).forEach((e, s) => e.answers?.forEach((a, i) => {
      const who = e.points ? QUIZ_ORDER[(i - 53 + 148) % 148] : i % 148;
      if (who >= people || (name === "old" && s > 6)) return;
      const payload = Array.isArray(a.upvotes) ? { ...a, upvotes: a.upvotes.filter((v: number) => v < people).map((v: number) => `${sid}-p${v}`) } : a;
      insert.run(`${sid}-${e.slide.id}-${i}`, sid, e.slide.id, `${sid}-p${who}`, JSON.stringify(payload), e.points?.[i] ?? 0, JSON.stringify(e.meta?.[i] ?? {}), at + s * 60_000 + i, name === "old" ? null : s === q && i % 4 ? 2 : 1);
    }));
  }
}
}
db.exec("COMMIT");
db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
db.close();
console.log(`fixtures: ${decks.length} decks × ${all.length} slides in ${dir}`);
