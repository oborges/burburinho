// Test fixture: AnswerOptions in every selection mode, rendered by the real component and stylesheet.
// Driven by design/system/components/answers-contrast.test.ts. Not part of the showcase navigation.
import { createRoot } from "react-dom/client";
import "../../assets/fonts/fonts.css";
import "../../tokens/tokens.css";
import "../../components/system.css";
import { AnswerOptions } from "../../components/index.ts";

const LABELS = ["Generative AI", "Hybrid Cloud", "Quantum Computing", "Cybersecurity"];
const noop = () => undefined;
const cases: [string, Parameters<typeof AnswerOptions>[0]][] = [
  ["single", { mode: "single", labels: LABELS, value: [1], onChange: noop, label: "Single" }],
  ["multiple", { mode: "multiple", labels: LABELS, value: [1], max: 2, onChange: noop, label: "Multiple", counter: (n, m) => `${n} of ${m} chosen` }],
  ["single-locked", { mode: "single", labels: LABELS, value: [1], onChange: noop, label: "Locked single", disabled: true, lockedLabel: "Locked in" }],
  ["multiple-locked", { mode: "multiple", labels: LABELS, value: [1], max: 2, onChange: noop, label: "Locked multiple", disabled: true, lockedLabel: "Locked in" }],
];

// data-motion="reduce" is the production reduced-motion path: durations become 1ms, so computed colours are final.
createRoot(document.getElementById("root")!).render(
  <div className="bb-root" data-motion="reduce" style={{ maxWidth: 420, background: "var(--color-bg)" }}>
    {cases.map(([id, props]) => <section key={id} id={id} style={{ marginBottom: 24 }}><AnswerOptions {...props} /></section>)}
  </div>,
);
