import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { OPTIONS, type Option } from "./data.ts";

export type Screen = "workspace" | "editor" | "live" | "mobile";
const SCREENS: Screen[] = ["workspace", "editor", "live", "mobile"];

/** Hash routing: #workspace, #editor, #live, #mobile. `?still` freezes animations at their end state (screenshots). */
export function useScreen(): [Screen, (s: Screen) => void] {
  const read = () => (SCREENS.includes(location.hash.slice(1) as Screen) ? (location.hash.slice(1) as Screen) : "workspace");
  const [s, set] = useState<Screen>(read);
  useEffect(() => { const f = () => set(read()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return [s, (n) => { location.hash = n; }];
}
export const STILL = new URLSearchParams(location.search).has("still");
export const reducedMotion = () => STILL || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Votes arriving one by one, in a shuffled order that converges on the final distribution. */
export function useVoteStream(options: Option[] = OPTIONS, durationMs = 9000) {
  const order = useMemo(() => {
    const seq: string[] = options.flatMap((o) => Array(o.votes).fill(o.id));
    let s = 7; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = seq.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; }
    return seq;
  }, [options]);
  const [n, setN] = useState(reducedMotion() ? order.length : 0);
  const [playing, setPlaying] = useState(!reducedMotion());
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!playing || n >= order.length) return;
    // ease-out arrival: fast at first, trickling at the end, like a real room
    const t = n / order.length;
    const delay = (durationMs / order.length) * (0.4 + 1.6 * t * t);
    const id = setTimeout(() => setN((x) => Math.min(order.length, x + 1)), delay);
    return () => clearTimeout(id);
  }, [n, playing, order, durationMs]);
  last.current = n > 0 ? order[n - 1] : null;
  const counts = useMemo(() => {
    const c: Record<string, number> = Object.fromEntries(options.map((o) => [o.id, 0]));
    for (let i = 0; i < n; i++) c[order[i]]++;
    return c;
  }, [n, order, options]);
  return {
    counts, total: n, final: order.length, lastId: last.current, playing,
    toggle: () => setPlaying((p) => !p),
    replay: () => { setN(0); setPlaying(true); },
    finish: () => { setN(order.length); setPlaying(false); },
  };
}

/** Real QR code as an SVG string. */
export function useQR(text: string, dark: string, light: string) {
  const [svg, setSvg] = useState("");
  useEffect(() => { QRCode.toString(text, { type: "svg", margin: 0, color: { dark, light }, errorCorrectionLevel: "M" }).then(setSvg); }, [text, dark, light]);
  return svg;
}

export const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);
export const leader = (counts: Record<string, number>) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];

/** Small editable store for the editor; persists per concept in sessionStorage so Present shows edits. */
export function useDeckState(key: string) {
  const init = () => { try { const v = sessionStorage.getItem(key); if (v) return JSON.parse(v); } catch { /* ignore */ } return { question: "", options: OPTIONS.map(({ id, letter, label }) => ({ id, letter, label })), multiple: false, percentages: true, chart: "default" }; };
  const [st, set] = useState<{ question: string; options: { id: string; letter: string; label: string }[]; multiple: boolean; percentages: boolean; chart: string }>(init);
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(st)); }, [key, st]);
  return [st, set] as const;
}
