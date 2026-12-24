// Simulated audience for demos and manual testing.
// Usage: node scripts/simulate.ts <slug-or-code> [participants=20] [baseUrl=http://localhost:3000]
// Each bot follows the presenter and answers every interactive slide with plausible random data.
import WebSocket from "ws";
import type { AudienceSlide as Slide, AudienceState } from "../src/shared/protocol.ts";

const [target, countArg, baseArg] = process.argv.slice(2);
if (!target) { console.error("usage: node scripts/simulate.ts <slug-or-code> [participants] [baseUrl]"); process.exit(1); }
const base = baseArg ?? "http://localhost:3000";
const count = Number(countArg ?? 20);
let slug = target;
if (/^\d{8}$/.test(target.replace(/\s/g, ""))) {
  const r = await fetch(`${base}/api/join/${target.replace(/\s/g, "")}`);
  if (!r.ok) { console.error("Unknown code"); process.exit(1); }
  slug = (await r.json()).slug;
}

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: T[]) => a[rand(a.length)];
const gauss = () => (Math.random() + Math.random() + Math.random()) / 3; // bell-ish in [0,1]
const WORDS = ["fast", "simple", "fun", "community", "freedom", "open", "secure", "friendly", "clear", "bold"];
const QUESTIONS = ["Can we self-host it?", "What's the roadmap?", "Is there an API?", "How do exports work?", "Does it work offline?"];
const OPINIONS = ["Better mobile support", "Dark mode please", "More chart types", "Slack integration", "Faster loading", "Templates library"];

function payloadFor(s: Slide): unknown {
  switch (s.type) {
    case "multiple_choice": return { choices: [pick(s.config.options).id] };
    case "word_cloud": return { text: pick(WORDS) };
    case "open_ended": return { text: pick(OPINIONS) };
    case "scales": return { values: Object.fromEntries(s.config.statements.map((st) => [st.id, s.config.min + Math.round(gauss() * (s.config.max - s.config.min))])) };
    case "ranking": return { order: [...s.config.items].sort(() => Math.random() - 0.5).map((i) => i.id) };
    case "qa": return Math.random() < 0.3 ? { text: pick(QUESTIONS) } : null;
    case "guess_number": {
      const { min, max, step } = s.config;
      return { value: Math.round((min + gauss() * (max - min)) / step) * step };
    }
    case "hundred_points": {
      const cuts = s.config.items.map(() => Math.random());
      const total = cuts.reduce((a, b) => a + b, 0);
      const pts = cuts.map((c) => Math.floor((c / total) * s.config.budget));
      return { points: Object.fromEntries(s.config.items.map((it, i) => [it.id, pts[i]])) };
    }
    case "grid_2x2": return { values: Object.fromEntries(s.config.statements.map((st, i) => [st.id, { x: Math.min(1, Math.max(0, (i + 1) / (s.config.statements.length + 1) + (gauss() - 0.5) * 0.5)), y: gauss() }])) };
    case "pin_on_image": return { x: Math.min(1, 0.25 + gauss() * 0.5 + (Math.random() < 0.4 ? 0.3 : 0)), y: gauss() };
    case "quiz_choice": return { choice: pick(s.config.options).id };
    case "quiz_text": return { text: pick(["mars", "venus", "Mars", "jupiter"]) };
    default: return null;
  }
}

const said = new Set<string>();
for (let i = 0; i < count; i++) {
  const ws = new WebSocket(`${base.replace(/^http/, "ws")}/ws`);
  const answered = new Set<string>();
  ws.on("open", () => ws.send(JSON.stringify({ t: "hello-audience", slug, deviceId: `bot-${process.pid}-${i}` })));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw)) as AudienceState | { t: string; error?: string };
    if ("error" in m && m.error && !said.has(m.error)) { said.add(m.error); console.error(`Refused: ${m.error}`); }
    if (m.t !== "audience-state") return;
    const s = m as AudienceState;
    if (!s.me.name) ws.send(JSON.stringify({ t: "profile", name: `Bot ${i + 1}`, avatar: s.me.avatar }));
    const slide = s.slide;
    if (!slide || !s.live.responding || answered.has(slide.id) || s.mine.length) return;
    const quiz = slide.type === "quiz_choice" || slide.type === "quiz_text";
    if (quiz && s.live.quiz?.phase !== "question") return;
    const payload = payloadFor(slide);
    if (payload === null) return;
    answered.add(slide.id);
    setTimeout(() => ws.send(JSON.stringify({ t: "respond", id: crypto.randomUUID(), slideId: slide.id, revision: s.revision, payload })), 300 + rand(quiz ? 6000 : 2500));
  });
}
console.log(`${count} simulated participants joined ${slug}. Ctrl+C to stop.`);
