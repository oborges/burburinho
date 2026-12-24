import { useEffect, useRef, useState } from "react";
import { CLOSE, type ClientMsg, type ServerMsg } from "../../shared/protocol.ts";

/**
 * `open` once the server has answered, not when the socket opens: until then what is on screen may be old.
 * `reconnecting` and `offline` both try again by themselves; `offline` is the browser's own word that there is no network.
 */
export type LiveStatus = "connecting" | "open" | "reconnecting" | "offline" | "ended";
type Options = {
  /** For the presenter and the projector, where an old picture does harm: every command must be answered, and a quiet connection is asked for a sign of life. Phones do not: a full room would send one each, all the time. */
  watch?: boolean;
  /** The connection was replaced or dropped; `code` as in CLOSE. */
  onDrop?: (code: number) => void;
};
/** A phone that slept this long may hold a connection that looks open and is not. */
const ASLEEP_MS = 20_000;
/** No word from the server this long after connecting, or after a command: the connection is replaced. */
const HELLO_MS = 12_000, REPLY_MS = 5000, QUIET_MS = 15_000;
/** Attempts are spread out, so a room of phones does not return in the same instant after a restart. */
const spread = (ms: number) => ms * (0.75 + Math.random() / 2);

/** Reconnecting WebSocket. Nothing is ever queued: what must survive a lost connection is kept and sent again by its owner (audience/outbox.ts, audience/votes.ts). `hello` is re-sent on every (re)connect. "ended" means the presentation is gone: no retry. */
export function useLive(hello: ClientMsg | null, onMsg: (m: ServerMsg) => void, { watch = false, onDrop }: Options = {}) {
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const wsRef = useRef<WebSocket | null>(null), again = useRef(() => {}), asked = useRef(0);
  const handler = useRef({ onMsg, onDrop }); handler.current = { onMsg, onDrop };
  const helloKey = JSON.stringify(hello);

  /** False when nothing was sent. */
  const send = (m: ClientMsg): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(m)); asked.current ||= Date.now(); return true; }
    return false;
  };

  useEffect(() => {
    if (!hello) return;
    let stopped = false, retry = 500, hiddenAt = 0, been = false, live = false, heard = 0, timer: ReturnType<typeof setTimeout>;
    const down = () => { live = false; asked.current = 0; setStatus(navigator.onLine === false ? "offline" : been ? "reconnecting" : "connecting"); };
    const release = () => { const ws = wsRef.current; if (ws) { ws.onopen = ws.onmessage = ws.onclose = null; ws.close(); wsRef.current = null; } };
    const lost = (code: number) => {
      wsRef.current = null;
      if (code === CLOSE.ended) { stopped = true; return setStatus("ended"); }
      down();
      handler.current.onDrop?.(code);
      clearTimeout(timer); timer = setTimeout(connect, spread(retry));
      retry = Math.min(retry * 2, 8000);
    };
    const connect = () => {
      clearTimeout(timer); release();
      down();
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => ws.send(JSON.stringify(hello));
      ws.onmessage = (e) => {
        const m: ServerMsg = JSON.parse(e.data); heard = Date.now(); asked.current = 0;
        if (!live && m.t !== "error") { live = been = true; retry = 500; clearTimeout(timer); setStatus("open"); }
        if (m.t !== "beat") handler.current.onMsg(m);
      };
      timer = setTimeout(() => { if (wsRef.current === ws && !live) { release(); lost(0); } }, HELLO_MS);
      ws.onclose = (e) => { if (!stopped) lost(e.code); };
    };
    again.current = () => { if (stopped) return; if (wsRef.current) handler.current.onDrop?.(0); retry = 500; connect(); };
    // The browser knows about the network and about sleep before the socket does.
    const online = () => { if (wsRef.current?.readyState !== WebSocket.OPEN) again.current(); };
    const offline = () => { if (stopped || !wsRef.current) return; release(); lost(0); };
    const seen = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (wsRef.current?.readyState !== WebSocket.OPEN || (hiddenAt && Date.now() - hiddenAt > ASLEEP_MS)) again.current();
      hiddenAt = 0;
    };
    addEventListener("online", online); addEventListener("offline", offline); document.addEventListener("visibilitychange", seen);
    // A network can stop carrying anything while the socket still looks open, and other requests may still get through. So
    // a quiet connection is asked for a sign of life on itself. Like a command, the question must be answered in time.
    const check = () => {
      if (!live) return;
      if (asked.current) { if (Date.now() - asked.current > REPLY_MS) again.current(); }
      else if (Date.now() - heard > QUIET_MS) send({ t: "beat" });
    };
    const watching = watch ? setInterval(check, 1000) : undefined;
    connect();
    return () => { stopped = true; clearInterval(watching); clearTimeout(timer); release(); removeEventListener("online", online); removeEventListener("offline", offline); document.removeEventListener("visibilitychange", seen); };
  }, [helloKey]);

  /** Replaces the connection now instead of waiting for the next attempt. */
  return { status, send, reconnect: () => again.current() };
}

/** Ticks every `ms` so countdowns re-render. */
export function useNow(ms = 250) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}
