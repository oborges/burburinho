// Seeds the LOCAL design environment with realistic presentations and voting data.
// Usage: node design/seed.ts [baseUrl=http://127.0.0.1:4320]
// Refuses to run against anything but localhost, so it can never touch a deployment.
import { asPhone } from "./tools/synthetic-phone.ts";
import WebSocket from "ws";
import { floorPlanPng } from "./fixtures/floorplan.ts";
import { AVATAR_SET } from "../src/shared/slides.ts";
import type { Presentation, Slide, ThemeId } from "../src/shared/types.ts";

const base = process.argv[2] ?? "http://127.0.0.1:4320";
const host = new URL(base).hostname;
if (!["127.0.0.1", "localhost", "[::1]"].includes(host)) {
  console.error(`Refusing to seed ${base}: the seed script only runs against localhost.`);
  process.exit(1);
}
const wsUrl = base.replace(/^http/, "ws") + "/ws";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); // repeatable data
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const weighted = <T,>(pairs: [T, number][]) => { let r = rnd() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) if ((r -= w) <= 0) return v; return pairs[0][0]; };
const bell = () => (rnd() + rnd() + rnd()) / 3;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const items = (...labels: string[]) => labels.map((label, i) => ({ id: `i${i + 1}`, label }));

const NAMES = ["Ana Souza", "Bruno Lima", "Chen Wei", "Daniela Rocha", "Emeka Obi", "Fatima Zahra", "Gabriel Costa", "Hana Kobayashi", "Igor Petrov", "Julia Martins",
  "Kofi Mensah", "Laura Fernández", "Mateus Alves", "Nadia Haddad", "Oliver Brown", "Priya Raman", "Quentin Moreau", "Rafaela Nunes", "Sam Taylor", "Tomás Ribeiro",
  "Uma Iyer", "Victor Hugo Silva", "Wen Li", "Ximena Torres", "Yusuf Demir", "Zoe Clarke", "Aisha Bello", "Bianca Ferraz", "Carlos Mendes", "Diego Araújo",
  "Elena Popescu", "Felipe Santos", "Grace Kim", "Henrique Dias", "Isabela Cruz", "Jonas Weber", "Karin Lund", "Lucas Pereira", "Marina Lopes", "Noah Fischer"];

// ---------- decks ----------
type Answer = (bot: number) => unknown | null;
type Deck = { title: string; theme: ThemeId; people: number; slides: (Slide & { answer?: Answer; upvotes?: number })[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(base + path, init);
  if (!r.ok) throw new Error(`${init?.method ?? "GET"} ${path} → ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

function decks(floorPlan: string): Deck[] {
  return [
    {
      title: "December all-hands", theme: "daylight", people: 38, slides: [
        { id: "ah1", type: "text", config: { heading: "Welcome to the December all-hands", body: "Join with the code on screen. Questions for the leadership team are open for the whole session." } },
        { id: "ah2", type: "multiple_choice", config: { question: "How did Q4 feel for your team?", options: items("Calm and focused", "Busy but manageable", "Stretched thin", "Honestly, chaotic"), multiple: false, showPercent: true, chart: "bars" },
          answer: () => ({ choices: [weighted([["i1", 4], ["i2", 14], ["i3", 9], ["i4", 3]])] }) },
        { id: "ah3", type: "word_cloud", config: { question: "One word for this year", maxPerPerson: 3 },
          answer: () => ({ text: weighted([["growth", 9], ["intense", 7], ["learning", 6], ["teamwork", 5], ["chaotic", 4], ["rewarding", 4], ["fast", 3], ["remote", 2], ["focus", 2], ["hiring", 2], ["shipping", 2], ["coffee", 1], ["resilience", 1], ["pivot", 1]]) }) },
        { id: "ah4", type: "scales", config: { question: "How much do you agree?", statements: items("I know what the company priorities are for Q1", "I have the tools I need to do my job well", "I would recommend working here to a friend"), min: 1, max: 5, minLabel: "Strongly disagree", maxLabel: "Strongly agree", skippable: true },
          answer: () => ({ values: { i1: 2 + Math.round(bell() * 3), i2: 1 + Math.round(bell() * 4), i3: 3 + Math.round(bell() * 2) } }) },
        { id: "ah5", type: "hundred_points", config: { question: "Where should we invest next quarter?", items: items("Mobile app", "Customer support tooling", "Onboarding for new customers", "Performance and reliability"), budget: 100 },
          answer: () => { const w = [rnd() * 1.4, rnd() * 0.8, rnd(), rnd() * 1.2]; const s = w.reduce((a, b) => a + b, 0); const p = w.map((x) => Math.floor((x / s) * 100)); return { points: { i1: p[0], i2: p[1], i3: p[2], i4: p[3] } }; } },
        { id: "ah6", type: "open_ended", config: { question: "What is one thing we should stop doing?", multiple: false, voting: true }, upvotes: 3,
          answer: (b) => b % 3 === 0 ? null : { text: pick(["Meetings without an agenda", "Recurring status meetings that could be a doc", "Shipping on Fridays", "Changing priorities mid-sprint", "Replying-all to company emails", "Scheduling calls over lunch in Brazil", "Writing specs nobody reads", "Treating every request as urgent", "Long Slack threads instead of a quick call"]) } },
        { id: "ah7", type: "qa", config: { question: "Ask the leadership team anything", upvoting: true }, upvotes: 4,
          answer: (b) => b % 4 !== 0 ? null : { text: pick(["Will we keep the hybrid policy next year?", "What is the plan for salary reviews in Q1?", "Are we hiring in the São Paulo office?", "How are we measuring the success of the new pricing?", "Can we get a clearer roadmap for the mobile app?", "What happened with the partnership announced in October?", "Is the offsite happening again in 2027?"]) } },
      ],
    },
    {
      title: "Intro to Statistics, lecture 7", theme: "midnight", people: 27, slides: [
        { id: "st1", type: "quiz_choice", config: { question: "Which measure is most affected by outliers?", options: items("Mean", "Median", "Mode", "Interquartile range"), correctId: "i1", timeLimit: 20, scoring: "time" },
          answer: () => ({ choice: weighted([["i1", 17], ["i2", 6], ["i3", 2], ["i4", 2]]) }) },
        { id: "st2", type: "quiz_choice", config: { question: "A p-value of 0.03 means…", options: items("There is a 3% chance the null hypothesis is true", "If the null hypothesis were true, results this extreme would appear about 3% of the time", "The effect size is 3%", "The experiment has 97% power"), correctId: "i2", timeLimit: 30, scoring: "time" },
          answer: () => ({ choice: weighted([["i1", 10], ["i2", 12], ["i3", 2], ["i4", 3]]) }) },
        { id: "st3", type: "quiz_text", config: { question: "What is the median of 3, 7, 9, 12, 20?", answers: ["9", "nine"], timeLimit: 20, scoring: "time" },
          answer: () => ({ text: weighted([["9", 18], ["Nine", 2], ["10.2", 4], ["12", 2]]) }) },
        { id: "st4", type: "leaderboard", config: { title: "Leaderboard" } },
        { id: "st5", type: "guess_number", config: { question: "How many jelly beans are in the jar on my desk?", min: 0, max: 1000, step: 10, correct: 640, tolerance: 50 },
          answer: () => ({ value: Math.round((200 + bell() * 700) / 10) * 10 }) },
        { id: "st6", type: "ranking", config: { question: "Rank these topics by how confident you feel", items: items("Probability", "Distributions", "Hypothesis testing", "Linear regression") },
          answer: () => ({ order: ["i1", "i2", "i3", "i4"].sort(() => rnd() - (0.5 - 0.1)).reverse() }) },
      ],
    },
    {
      title: "Product discovery workshop", theme: "meadow", people: 14, slides: [
        { id: "pd1", type: "grid_2x2", config: { question: "Place each idea by effort and impact", statements: items("Offline mode", "Single sign-on", "Dark mode", "CSV import", "Slack integration"), xLabel: "Effort", yLabel: "Impact", skippable: true },
          answer: () => { const c: Record<string, [number, number]> = { i1: [0.8, 0.7], i2: [0.6, 0.8], i3: [0.25, 0.35], i4: [0.3, 0.65], i5: [0.45, 0.55] }; return { values: Object.fromEntries(Object.entries(c).map(([k, [x, y]]) => [k, rnd() < 0.08 ? null : { x: clamp(x + (bell() - 0.5) * 0.5), y: clamp(y + (bell() - 0.5) * 0.5) }])) }; } },
        { id: "pd2", type: "pin_on_image", config: { question: "Where do you usually work from in the office?", image: floorPlan },
          answer: () => { const spot = weighted<[number, number]>([[[0.2, 0.25], 5], [[0.5, 0.25], 2], [[0.83, 0.25], 4], [[0.5, 0.75], 3]]); return { x: clamp(spot[0] + (bell() - 0.5) * 0.25), y: clamp(spot[1] + (bell() - 0.5) * 0.25) }; } },
        { id: "pd3", type: "ranking", config: { question: "What slows you down most when shipping?", items: items("Waiting for reviews", "Unclear requirements", "Flaky tests", "Too many meetings", "Deploy process") },
          answer: () => ({ order: ["i2", "i1", "i3", "i4", "i5"].map((id, i) => [id, i + rnd() * 3] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]) }) },
        { id: "pd4", type: "multiple_choice", config: { question: "Which onboarding flow did you prefer?", options: items("Guided tour", "Checklist", "Sample project"), multiple: false, showPercent: true, chart: "donut" },
          answer: () => ({ choices: [weighted([["i1", 3], ["i2", 5], ["i3", 6]])] }) },
      ],
    },
    {
      title: "Sprint 42 retro", theme: "ember", people: 8, slides: [
        { id: "rt1", type: "word_cloud", config: { question: "How did this sprint feel, in one word?", maxPerPerson: 1 },
          answer: () => ({ text: weighted([["productive", 3], ["rushed", 2], ["fun", 1], ["tiring", 1], ["smooth", 1]]) }) },
        { id: "rt2", type: "open_ended", config: { question: "What went well?", multiple: true, voting: true }, upvotes: 2,
          answer: () => ({ text: pick(["Pairing on the payments bug", "The new CI cache cut builds in half", "Design handoff was really clear", "We hit the demo date", "Fewer interruptions this time"]) }) },
        { id: "rt3", type: "scales", config: { question: "Rate the sprint", statements: items("Scope was realistic", "We communicated well"), min: 1, max: 10, minLabel: "Not at all", maxLabel: "Completely", skippable: false },
          answer: () => ({ values: { i1: 3 + Math.round(bell() * 5), i2: 5 + Math.round(bell() * 5) } }) },
      ],
    },
  ];
}

// ---------- play a deck through with simulated participants ----------
function connect(): Promise<WebSocket> {
  return new Promise((res, rej) => { const ws = new WebSocket(wsUrl); ws.once("open", () => res(ws)); ws.once("error", rej); });
}
const send = (ws: WebSocket, m: unknown) => ws.send(JSON.stringify(m));

async function play(p: Presentation, deck: Deck) {
  const presenter = await connect();
  send(presenter, { t: "hello-presenter", presentationId: p.id });
  await sleep(300);
  const bots: WebSocket[] = [];
  for (let i = 0; i < deck.people; i++) {
    const ws = asPhone(await connect() as any) as unknown as WebSocket;
    send(ws, { t: "hello-audience", slug: p.slug, deviceId: `design-seed-${p.id}-${i}` });
    send(ws, { t: "profile", name: NAMES[i % NAMES.length].split(" ")[0], avatar: AVATAR_SET[i % AVATAR_SET.length] });
    bots.push(ws);
  }
  await sleep(500);
  for (let s = 0; s < deck.slides.length; s++) {
    const slide = deck.slides[s];
    send(presenter, { t: "goto", index: s });
    await sleep(400);
    if (!slide.answer) continue;
    const quiz = slide.type === "quiz_choice" || slide.type === "quiz_text";
    if (quiz) { send(presenter, { t: "quiz-start" }); await sleep(3300); }
    const ids: string[] = [];
    await Promise.all(bots.map(async (ws, b) => {
      const payload = slide.answer!(b);
      if (payload === null) return;
      await sleep(quiz ? 400 + rnd() * 9000 : rnd() * 600);
      const id = crypto.randomUUID(); ids.push(id);
      send(ws, { t: "respond", id, slideId: slide.id, payload });
    }));
    await sleep(quiz ? 1500 : 500);
    if (slide.upvotes) for (const ws of bots) for (let k = 0; k < slide.upvotes; k++) if (rnd() < 0.5 && ids.length) send(ws, { t: "upvote", responseId: weighted(ids.map((id, i) => [id, 1 / (i + 1)] as [string, number])) });
    await sleep(300);
  }
  send(presenter, { t: "goto", index: 0 });
  await sleep(400);
  for (const ws of [...bots, presenter]) ws.close();
}

const existing = await api<Presentation[]>("/api/presentations");
if (existing.length) { console.error(`The local database already has ${existing.length} presentations. Reset it first (see design/README.md).`); process.exit(1); }
const upload = await fetch(base + "/api/uploads", { method: "POST", headers: { "content-type": "image/png" }, body: floorPlanPng() });
const { url: floorPlan } = await upload.json() as { url: string };

for (const deck of decks(floorPlan)) {
  const created = await api<Presentation>("/api/presentations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: deck.title }) });
  const slides = deck.slides.map(({ answer: _a, upvotes: _u, ...s }) => s);
  const p = await api<Presentation>(`/api/presentations/${created.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: deck.title, theme: deck.theme, slides }) });
  await play(p, deck);
  console.log(`✓ ${deck.title}: ${deck.slides.length} slides, ${deck.people} participants  (/app/p/${p.id}/present, join /${p.slug})`);
}
await api("/api/presentations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Untitled presentation" }) });
console.log("✓ Untitled presentation: empty draft for empty states");
