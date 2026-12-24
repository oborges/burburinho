/** Makes a script's socket answer like the phone does: with the revision that came with the question on screen (src/server/revision.ts). */
export function asPhone<W extends { send(data: string): void; addEventListener(type: "message", on: (e: any) => void): void }>(ws: W): W {
  let revision: string | null = null; const raw = ws.send.bind(ws);
  ws.addEventListener("message", (e) => { const m = JSON.parse(String(e.data)); if (m.t === "audience-state") revision = m.revision; });
  ws.send = (data) => { const m = JSON.parse(data); raw(m.t === "respond" && !("revision" in m) ? JSON.stringify({ ...m, revision }) : data); };
  return ws;
}
