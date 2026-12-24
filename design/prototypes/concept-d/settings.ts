// One definition per slide setting. The setup sentence and the inspector both render from this list,
// so the two views can never disagree about values, wording or which options exist.
import { L } from "./content.ts";
import type { DeckSettings } from "./deck.ts";

export type Option = {
  value: string;
  /** Short label for the inspector's segmented control. */
  control: string;
  /** The phrase this option becomes inside the setup sentence. */
  phrase: string;
};

export type Setting = {
  id: "answers" | "chart" | "numbers" | "show" | "time";
  label: string;
  read: (d: DeckSettings) => string;
  write: (d: DeckSettings, v: string) => Partial<DeckSettings>;
  options: Option[];
};

export const SETTINGS: Record<Setting["id"], Setting> = {
  answers: {
    id: "answers",
    label: L("Answers per person", "Respostas por pessoa"),
    read: (d) => (d.multiple ? "2" : "1"),
    write: (_d, v) => ({ multiple: v === "2" }),
    options: [
      { value: "1", control: L("One", "Uma"), phrase: L("one answer", "uma resposta") },
      { value: "2", control: L("Up to two", "Até duas"), phrase: L("up to two answers", "até duas respostas") },
    ],
  },
  chart: {
    id: "chart",
    label: L("Chart", "Gráfico"),
    read: (d) => d.chart,
    write: (_d, v) => ({ chart: v as DeckSettings["chart"] }),
    options: [
      { value: "dots", control: L("Dots", "Pontos"), phrase: L("a crowd of dots", "uma multidão de pontos") },
      { value: "bars", control: L("Bars", "Barras"), phrase: L("exact bars", "barras exatas") },
    ],
  },
  numbers: {
    id: "numbers",
    label: L("Numbers", "Números"),
    read: (d) => d.choice.numbers,
    write: (d, v) => ({ choice: { ...d.choice, numbers: v as "pct" | "count" } }),
    options: [
      { value: "pct", control: "%", phrase: L("percentages", "percentuais") },
      { value: "count", control: L("Count", "Votos"), phrase: L("vote counts", "número de votos") },
    ],
  },
  show: {
    id: "show",
    label: L("Show results", "Mostrar resultados"),
    read: (d) => d.results,
    write: (_d, v) => ({ results: v as DeckSettings["results"] }),
    options: [
      { value: "live", control: L("Live", "Ao vivo"), phrase: L("as votes arrive", "conforme os votos chegam") },
      { value: "reveal", control: L("On reveal", "Ao revelar"), phrase: L("only when I reveal them", "só quando eu revelar") },
    ],
  },
  time: {
    id: "time",
    label: L("Time limit", "Tempo"),
    read: (d) => d.time,
    write: (_d, v) => ({ time: v as DeckSettings["time"] }),
    options: [
      { value: "off", control: L("Off", "Sem"), phrase: L("no time limit", "sem limite de tempo") },
      { value: "20", control: "20s", phrase: L("20 seconds", "20 segundos") },
      { value: "30", control: "30s", phrase: L("30 seconds", "30 segundos") },
      { value: "60", control: "60s", phrase: L("a minute", "um minuto") },
    ],
  },
};

/** The sentence is text and settings in order. Translators reorder pieces here, not in components. */
export const SENTENCE: (string | Setting["id"])[] = [
  L("People choose ", "Cada pessoa escolhe "), "answers",
  L(". The room sees ", ". A sala vê "), "chart",
  L(" with ", " com "), "numbers",
  ", ", "show", ".",
];

/** Plain-text summary used when the sentence is collapsed and for screen readers. */
export function summary(d: DeckSettings) {
  return SENTENCE.map((p) => (p in SETTINGS ? SETTINGS[p as Setting["id"]].options.find((o) => o.value === SETTINGS[p as Setting["id"]].read(d))?.phrase : p)).join("");
}
