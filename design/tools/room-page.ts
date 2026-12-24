// Test doubles for one page: a connection that can be cut, and a room of any size. Both live in the browser page only.
import type { Page } from "./chrome.ts";

/** `cut(true)` drops the page's socket and refuses new ones, as when the network goes; `cut(false)` lets it reconnect. */
export async function cuttable(p: Page) {
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const W = WebSocket, all = new Set(); let off = false;
    window.WebSocket = class extends W { constructor(u) { super(off ? "ws://127.0.0.1:9/" : u); all.add(this); } }; window.__cut = (v) => { off = v; if (v) for (const w of all) w.close(); all.clear(); }; })()` });
  return (off: boolean) => p.eval(`window.__cut(${off})`);
}
/** Draws a room of `n` people without opening `n` connections. A rendering aid: it says nothing about how many people a server can hold. */
export async function roomOf(p: Page, n: number) {
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { window.__room = ${n}; const d = Object.getOwnPropertyDescriptor(WebSocket.prototype, "onmessage"); let last, fn;
    const pass = () => { if (!last || !fn) return; const m = JSON.parse(last); if (m.counts) m.counts.participants = window.__room; fn({ data: JSON.stringify(m) }); };
    Object.defineProperty(WebSocket.prototype, "onmessage", { set(f) { fn = f; d.set.call(this, (e) => { if (e.data.includes('-state"')) { last = e.data; pass(); } else f(e); }); } }); window.__grow = (n) => { window.__room = n; pass(); }; })()` });
  return (people: number) => p.eval(`window.__grow(${people})`);
}
