// The stage lab: production's own slide renderer and aggregation, fed with synthetic people. Two uses:
//   the interactive demos in the step 4 review (design/reviews/phase6/step-4.html), and
//   the rendering measurements in design/tools/check-dataviz.ts, through window.lab.
// It measures drawing in one browser. It says nothing about how many people a server can hold.
// Query: ?bare (stage only)  ?type=…  ?n=…  ?stage=night  ?lang=pt
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "@bb/tokens/tokens.css";
import "@bb/components/system.css";
import "../../../src/web/common/styles.css";
import "./lab.css";
import { Button, Segmented, Select } from "@bb/components/controls.tsx";
import { Stage, type StageId } from "@bb/components/presentation.tsx";
import { chartText } from "@bb/components/dataviz.tsx";
import { SlideView } from "../../../src/web/common/SlideView.tsx";
import { setLocale } from "../../../src/web/common/i18n.ts";
import type { LiveView } from "../../../src/shared/protocol.ts";
import { SLIDES } from "../../../src/shared/slides.ts";
import type { ResponseRecord, Slide, SlideType } from "../../../src/shared/types.ts";

const q = new URLSearchParams(location.search);
export const ROOMS = [10, 50, 148, 400, 1000, 5000];
type State = { type: SlideType; chart: "dots" | "bars" | "donut"; multiple: boolean; n: number; answered: number; shown: boolean; waiting: boolean; theme: StageId; lang: "en" | "pt"; long: boolean; spread: number; phase: "question" | "reveal"; /** When the quiz clock runs out; 0 restarts it on every change. */ ends: number };
const START: State = { type: (q.get("type") as SlideType) ?? "multiple_choice", chart: "dots", multiple: false, n: Number(q.get("n") ?? 148), answered: 0, shown: false, waiting: !q.has("bare"), theme: (q.get("stage") as StageId) ?? "paper", lang: q.get("lang") === "pt" ? "pt" : "en", long: false, spread: 0, phase: "reveal", ends: 0 };

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const WORDS = { en: ["data quality", "skills", "governance", "cost", "trust", "legacy", "security", "budget", "talent", "culture", "latency", "vendors"], pt: ["qualidade dos dados", "capacitação", "governança", "custo", "confiança", "legado", "segurança", "orçamento", "talentos", "cultura", "latência", "fornecedores"] };
const COPY = {
  en: { q: "Which technology will have the greatest impact on your organization?", o: ["Generative AI", "Hybrid Cloud", "Quantum Computing", "Cybersecurity"], long: ["Generative AI and autonomous agents across every customer channel", "Hybrid and multicloud infrastructure with shared governance", "Quantum computing for logistics and portfolio optimization", "Cybersecurity, identity and data protection for partners"], lo: "Not ready", hi: "Fully ready", x: "Effort", y: "Impact" },
  pt: { q: "Qual tecnologia terá o maior impacto na sua organização?", o: ["IA generativa", "Nuvem híbrida", "Computação quântica", "Cibersegurança"], long: ["IA generativa e agentes autônomos em todos os canais de atendimento", "Infraestrutura híbrida e multinuvem com governança compartilhada", "Computação quântica para otimização de logística e de portfólio", "Cibersegurança, identidade e proteção de dados para parceiros"], lo: "Nada preparada", hi: "Totalmente preparada", x: "Esforço", y: "Impacto" },
};
const SPREADS = [[52, 34, 14, 26], [5, 11, 90, 20], [126, 0, 0, 0]]; // ways to split the same total
const IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750"><rect width="1200" height="750" fill="#e6e2d6"/><path d="M40 40h420v290H40zM480 40h340v290H480zM840 40h320v290H840zM40 420h340v290H40zM400 420h420v290H400zM840 420h320v290H840z" fill="#fcfbf8" stroke="#50525f" stroke-width="6"/></svg>')}`;

function slideOf(s: State): Slide {
  const c = COPY[s.lang], items = (s.long ? c.long : c.o).map((label, i) => ({ id: `o${i}`, label })), question = c.q, id = `${s.type}`;
  const config: Record<SlideType, object> = {
    multiple_choice: { question, options: items, multiple: s.multiple, showPercent: true, chart: s.chart }, word_cloud: { question, maxPerPerson: 1 }, open_ended: { question, multiple: true, voting: true },
    scales: { question, statements: items.slice(0, 3), min: 1, max: 5, minLabel: c.lo, maxLabel: c.hi, skippable: true }, ranking: { question, items }, qa: { question, upvoting: true },
    guess_number: { question, min: 0, max: 1000, step: 10, correct: 640, tolerance: 50 }, hundred_points: { question, items, budget: 100 }, grid_2x2: { question, statements: items, xLabel: c.x, yLabel: c.y, skippable: true },
    pin_on_image: { question, image: IMAGE }, quiz_choice: { question, options: items, correctId: "o2", timeLimit: 30, scoring: "time" }, quiz_text: { question, answers: ["São Paulo", "Sampa"], timeLimit: 30, scoring: "time" },
    leaderboard: { title: s.lang === "pt" ? "Placar do quiz" : "Quiz leaderboard" }, text: { heading: question, body: items.map((i) => i.label).join("\n") },
  };
  return { id, type: s.type, config: config[s.type] } as Slide;
}

/** The answers of the first `answered` people. Person i always answers the same thing. */
const cache = new Map<string, ResponseRecord[]>();
function answersOf(s: State): ResponseRecord[] {
  const key = `${s.type}-${s.n}-${s.spread}-${s.multiple}-${s.lang}`;
  if (!cache.has(key)) {
    const r = rng(11 + s.n), w = SPREADS[s.spread], sum = w.reduce((a, b) => a + b, 0);
    const pick = () => { let x = r() * sum; return Math.max(0, w.findIndex((v) => (x -= v) < 0)); };
    const near = (c: number, d: number) => Math.round(Math.min(0.97, Math.max(0.03, c + (r() + r() - 1) * d)) * 1000) / 1000;
    const words = WORDS[s.lang], make = (i: number): any => {
      switch (s.type) {
        case "multiple_choice": { const a = pick(); return { choices: s.multiple ? [...new Set([a, pick(), pick()])].map((x) => `o${x}`) : [`o${a}`] }; }
        case "quiz_choice": return { choice: `o${pick()}` };
        case "quiz_text": return { text: r() < 0.7 ? "São Paulo" : "Lisboa" };
        case "word_cloud": return { text: r() < 0.9 ? words[Math.floor(r() * r() * words.length)] : `${words[Math.floor(r() * 12)].split(" ")[0]} ${Math.floor(i / 12)}` };
        case "open_ended": case "qa": return { text: `${COPY[s.lang].long[i % 4]} ${i + 1}`, upvotes: Array(Math.floor(r() * r() * Math.min(60, s.n))).fill("p") };
        case "scales": return { values: { o0: 1 + Math.floor(near(0.6, 0.4) * 5), o1: 1 + Math.floor(near(0.4, 0.4) * 5), o2: 1 + Math.floor(near(0.7, 0.3) * 5) } };
        case "ranking": return { order: [0, 1, 2, 3].map((k) => [k, k + r() * 3]).sort((a, b) => a[1] - b[1]).map((x) => `o${x[0]}`) };
        case "guess_number": return { value: Math.round(near(0.6, 0.35) * 100) * 10 };
        case "hundred_points": { const a = Math.floor(r() * 50), b = Math.floor(r() * 30), c = Math.floor((100 - a - b) / 3); return { points: { o0: a, o1: b, o2: c, o3: 100 - a - b - c } }; }
        case "grid_2x2": return { values: Object.fromEntries([[0.8, 0.7], [0.6, 0.8], [0.25, 0.35], [0.3, 0.65]].map(([x, y], k) => [`o${k}`, { x: near(x, 0.25), y: near(y, 0.25) }])) };
        case "pin_on_image": { const [x, y] = [[0.2, 0.25], [0.5, 0.25], [0.83, 0.25], [0.5, 0.75]][i % 4]; return { x: near(x, 0.16), y: near(y, 0.16) }; }
        default: return {};
      }
    };
    cache.set(key, Array.from({ length: s.n }, (_, i): ResponseRecord => ({ id: `r${i}`, sessionId: "lab", slideId: s.type, participantId: `p${i}`, payload: make(i), points: s.type.startsWith("quiz") ? Math.floor(r() * 1000) : 0, meta: {}, createdAt: i }) as ResponseRecord));
  }
  return cache.get(key)!.slice(0, s.answered);
}
const rows = (s: State) => Array.from({ length: Math.min(8, s.answered) }, (_, i) => ({ participantId: `p${i}`, rank: i + 1, name: ["Ana Souza", "Kenji", "Rafaela M.", "Team Blue", "Davi", "Zoë", "Luísa", "Omar"][i], avatar: "", points: 2840 - i * 173, gained: i % 3 ? 900 - i * 40 : 0 }));

function Lab() {
  const [s, setS] = useState<State>(START);
  const set = (p: Partial<State>) => setS((o) => ({ ...o, ...p }));
  (window as any).lab = { set: (p: Partial<State>) => flushSync(() => set(p)), get: () => s, rooms: ROOMS };
  setLocale(s.lang === "pt" ? "pt-BR" : "en");
  const slide = slideOf(s), text = chartText(s.lang), quiz = s.type.startsWith("quiz");
  const live: LiveView = { slideIndex: 0, showResults: s.shown, responding: true, quiz: quiz ? { slideId: slide.id, phase: s.waiting ? "lobby" : s.shown ? "reveal" : "question", startedAt: Date.now(), endsAt: s.ends || Date.now() + 30_000 } : null, countdownEndsAt: null, qaVisible: true, showJoin: false, opening: false, ended: false, joinLarge: false };
  const records = answersOf(s), agg = s.type === "leaderboard" ? { rows: rows(s) } : (SLIDES[s.type] as any).aggregate?.(slide.config, records, { all: records, slides: [slide], participants: new Map() }) ?? null;
  const stage = (
    <Stage theme={s.theme} fit={q.has("bare") ? "fill" : "slide"}>
      <SlideView slide={slide} agg={quiz && !s.shown ? { answered: s.answered } : agg} live={live} participants={s.n} responded={s.answered} hideResults={!s.shown} />
    </Stage>
  );
  if (q.has("bare")) return <div className="lab-bare">{stage}</div>;
  return <Demo s={s} set={set} text={text}>{stage}</Demo>;
}

const KINDS: [SlideType, string][] = [["multiple_choice", "Multiple choice"], ["word_cloud", "Word cloud"], ["open_ended", "Open ended"], ["scales", "Scales"], ["ranking", "Ranking"], ["qa", "Q&A"], ["guess_number", "Guess the number"], ["hundred_points", "100 points"], ["grid_2x2", "2×2 grid"], ["pin_on_image", "Pin on image"], ["quiz_choice", "Quiz: select answer"], ["quiz_text", "Quiz: type answer"], ["leaderboard", "Leaderboard"], ["text", "Text"]];
function Demo({ s, set, children }: { s: State; set: (p: Partial<State>) => void; text: unknown; children: React.ReactNode }) {
  const [run, setRun] = useState(0);
  const goal = Math.round(s.n * 0.85);
  useEffect(() => {
    if (!run) return;
    let k = 0; const steps = 60, t = setInterval(() => { k++; set({ answered: Math.round(goal * (1 - (1 - k / steps) ** 1.8)), waiting: false }); if (k >= steps) { clearInterval(t); setRun(0); } }, 100);
    return () => clearInterval(t);
  }, [run]);
  const all = () => { setRun(0); set({ answered: goal, waiting: false, shown: !s.shown }); };
  return (
    <div className="lab">
      <div className="lab-bar">
        <Button onClick={() => { setRun(0); set({ waiting: true, shown: false, answered: 0 }); }}>Start over</Button>
        <Button icon="play" onClick={() => { set({ answered: 0, waiting: false }); setRun(run + 1); }}>Votes arrive</Button>
        <Button variant="primary" icon={s.shown ? "eyeoff" : "eye"} onClick={all}>{s.shown ? "Hide results" : "Reveal results"}</Button>
        <Select label="Slide" value={s.type} onChange={(e) => set({ type: e.target.value as SlideType })} options={KINDS} />
        {s.type === "multiple_choice" && <Segmented label="Chart" value={s.chart} onChange={(chart) => set({ chart })} options={[["dots", "Dots"], ["bars", "Bars"], ["donut", "Donut"]]} />}
        {s.type === "multiple_choice" && <Segmented label="Answers each" value={s.multiple ? "many" : "one"} onChange={(v) => set({ multiple: v === "many" })} options={[["one", "One"], ["many", "Several"]]} />}
        <Segmented label="People" value={String(s.n)} onChange={(v) => { setRun(0); set({ n: Number(v), answered: s.answered ? Math.round(Number(v) * 0.85) : 0 }); }} options={ROOMS.map((n) => [String(n), n.toLocaleString("en-US")])} />
        <Segmented label="Theme" value={s.theme} onChange={(theme) => set({ theme })} options={[["paper", "Paper"], ["night", "Night"], ["meadow", "Meadow"], ["ember", "Ember"]]} />
        <Segmented label="Language" value={s.lang} onChange={(lang) => set({ lang })} options={[["en", "English"], ["pt", "Português"]]} />
        <Segmented label="Answer length" value={s.long ? "long" : "short"} onChange={(v) => set({ long: v === "long" })} options={[["short", "Short"], ["long", "Long"]]} />
      </div>
      {children}
    </div>
  );
}

createRoot(document.getElementById("lab")!).render(<Lab />);
