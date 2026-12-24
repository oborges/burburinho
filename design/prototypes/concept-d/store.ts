// Session state shared between the projector (#live) and the presenter console (#presenter).
// Two tabs of the prototype stay in sync through localStorage, the way the real app would through the socket.
// URL overrides make every state reachable for screenshots: ?slide=1 ?hidden ?bars ?theme=night ?n=400.
import { useCallback, useEffect, useState } from "react";
import { N } from "./content.ts";

export type Session = {
  slide: number;
  hidden: boolean;        // results hidden from the room
  chart: "dots" | "bars";
  theme: "paper" | "night";
  voting: boolean;        // voting open
  joinBig: boolean;
  startedAt: number;      // when votes for the current slide began arriving
  frozenAt: number | null; // voting closed or paused at
  roomAt: number;         // when people began joining
  audience: number;
  v: number;
};

const q = new URLSearchParams(location.search);
export const STILL = q.has("still");
export const EMBED = q.has("embed");
export const reducedMotion = () => STILL || matchMedia("(prefers-reduced-motion: reduce)").matches;
const KEY = "burburinho-d-session";

function fresh(): Session {
  const now = Date.now();
  return {
    slide: q.has("slide") ? Number(q.get("slide")) : 1,
    hidden: q.has("hidden"),
    chart: q.has("bars") ? "bars" : "dots",
    theme: q.get("theme") === "night" ? "night" : "paper",
    voting: !q.has("closed"),
    joinBig: q.has("join"),
    startedAt: now, frozenAt: null, roomAt: now,
    audience: N, v: 1,
  };
}
function load(): Session {
  // Screenshots and explicit URLs always start clean; otherwise pick up a recent session from another tab.
  const explicit = ["slide", "hidden", "bars", "theme", "n", "closed", "join"].some((k) => q.has(k));
  if (STILL || explicit) return fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null;
    if (s && s.v === 1 && Date.now() - s.startedAt < 2 * 3600e3) return s;
  } catch { /* ignore */ }
  return fresh();
}

export function useSession() {
  const [s, setS] = useState<Session>(load);
  useEffect(() => {
    const f = (e: StorageEvent) => { if (e.key === KEY && e.newValue) setS(JSON.parse(e.newValue)); };
    addEventListener("storage", f); return () => removeEventListener("storage", f);
  }, []);
  const set = useCallback((patch: Partial<Session> | ((s: Session) => Partial<Session>)) => {
    setS((cur) => {
      const next = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) };
      if (!STILL) try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  const go = useCallback((slide: number) => set({ slide, startedAt: Date.now(), frozenAt: null, voting: true, joinBig: false }), [set]);
  return { s, set, go };
}

/** Elapsed voting time for the current slide, honouring pauses. */
export const elapsed = (s: Session, now: number) => (s.frozenAt ?? now) - s.startedAt;
