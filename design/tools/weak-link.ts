// A bad connection for one phone: a local TCP relay in front of the app that can be cut, stalled or opened again. It works
// on real sockets, so any browser meets the same trouble a person does. Localhost only.
import { connect, createServer, type Socket } from "node:net";

export async function weakLink(port: number, target: number) {
  let up = true, held: (() => void)[] | null = null, deaf = false;
  const pairs = new Set<[Socket, Socket]>(), sockets = new WeakSet<Socket>(), frozen = new WeakSet<Socket>();
  const server = createServer((phone) => {
    if (!up) return void phone.destroy();
    const app = connect(target, "127.0.0.1"), pair: [Socket, Socket] = [phone, app]; pairs.add(pair);
    const done = () => { phone.destroy(); app.destroy(); pairs.delete(pair); };
    for (const s of pair) { s.on("error", done); s.on("close", done); }
    phone.on("data", (d) => { if (/^GET \/ws[\s\S]*upgrade: websocket/i.test(d.toString("latin1"))) sockets.add(phone); if (frozen.has(phone)) return; const pass = () => { if (!app.destroyed) app.write(d); }; if (held) held.push(pass); else pass(); });
    app.on("data", (d) => { if (!phone.destroyed && !deaf && !frozen.has(phone)) phone.write(d); });
  });
  await new Promise<void>((ok, no) => server.once("error", no).listen(port, "127.0.0.1", ok));
  return {
    url: `http://127.0.0.1:${port}`,
    /** Drops every connection; new ones fail until `open`. What was held is lost, as on a real network. */
    cut() { up = false; held &&= []; for (const [a, b] of pairs) { a.destroy(); b.destroy(); } },
    /** The phone's messages stop arriving, while the connection still looks fine. */
    stall() { held ??= []; },
    /** The server receives everything and nothing comes back: a confirmation that gets lost. */
    deafen() { deaf = true; },
    /** The WebSockets open now go silent both ways and stay open. Ordinary requests, and new WebSockets, work. */
    freezeSockets() { let n = 0; for (const [a] of pairs) if (sockets.has(a)) { frozen.add(a); n++; } return n; },
    open() { up = true; deaf = false; const h = held ?? []; held = null; h.forEach((f) => f()); },
    close: () => new Promise<void>((ok) => { for (const [a, b] of pairs) { a.destroy(); b.destroy(); } server.close(() => ok()); }),
  };
}
