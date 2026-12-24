// The editable deck: what the editor changes, the projector and phone show.
import { useEffect, useState } from "react";
import { LANG, LONG } from "./content.ts";
import { DEFAULT_CHOICE, type Choice } from "./slides.tsx";

export type DeckSettings = {
  choice: Choice;
  multiple: boolean;
  results: "live" | "reveal";
  chart: "dots" | "bars";
  theme: "paper" | "night";
  time: "off" | "20" | "30" | "60";
  change: boolean;
  shuffle: boolean;
  notes: string;
};
const KEY = `burburinho-d-deck-${LANG}${LONG ? "-long" : ""}`;
export const DEFAULT_DECK: DeckSettings = { choice: DEFAULT_CHOICE, multiple: false, results: "live", chart: "dots", theme: "paper", time: "off", change: true, shuffle: false, notes: "" };
const STILL = new URLSearchParams(location.search).has("still");

export function loadDeck(): DeckSettings {
  if (STILL) return DEFAULT_DECK;
  try { const v = localStorage.getItem(KEY); if (v) return { ...DEFAULT_DECK, ...JSON.parse(v) }; } catch { /* ignore */ }
  return DEFAULT_DECK;
}
export function useDeck() {
  const [d, set] = useState<DeckSettings>(loadDeck);
  useEffect(() => { if (!STILL) localStorage.setItem(KEY, JSON.stringify(d)); }, [d]);
  return [d, set] as const;
}
export const resetDeck = () => localStorage.removeItem(KEY);
