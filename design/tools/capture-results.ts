// Pictures of the results page: every tab and state, in English and Portuguese, on a desktop and a phone.
// Usage: npx vite build && node design/tools/capture-results.ts <dir> [app root]   (PORT=4466 by default)
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { Chrome } from "./chrome.ts";
import { startFixtureServer, stillPage } from "./fixture-server.ts";

const out = resolve(process.argv[2]!), root = process.argv[3] ?? "."; mkdirSync(out, { recursive: true });
const srv = await startFixtureServer(root, Number(process.env.PORT ?? 4466)), chrome = await Chrome.launch();
const made = await (await fetch(`${srv.url}/api/presentations`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Burburinho" }) })).json() as any;
try {
  for (const [lang, l] of [["en-US", "en"], ["pt-BR", "pt"]] as const) for (const [w, h, size] of [[1440, 900, "desktop"], [390, 844, "phone"]] as const) {
    const deck = `fx-session-${l}`, at = `/app/p/${deck}/results`;
    const states: [string, string, RegExp?, boolean?][] = [
      ["summary", `${at}?session=${deck}-kept`], ["questions", `${at}?session=${deck}-kept&tab=questions`], ["people", `${at}?session=${deck}-kept&tab=people`],
      ["legacy", `${at}?session=${deck}-old`], ["legacy-questions", `${at}?session=${deck}-old&tab=questions`], ["nobody", `${at}?session=${deck}-empty`], ["never", `/app/p/${made.id}/results`],
      ["loading", at, /sessions$/], ["error", at, /sessions$/, true],
    ];
    for (const [name, path, hold, fail] of states) {
      const p = await stillPage(chrome, w, h, { mobile: w < 500, lang });
      if (hold) await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `{ const f = window.fetch; window.fetch = (u, o) => ${hold}.test(String(u)) ? ${fail ? "Promise.reject(new TypeError('offline'))" : "new Promise(() => {})"} : f(u, o); }` });
      await p.goto(`${srv.url}${path}${l === "pt" ? `${path.includes("?") ? "&" : "?"}lang=pt` : ""}`, 900);
      const full = name.includes("questions") ? await p.eval<number>("document.documentElement.scrollHeight") : 0;
      await p.screenshot(join(out, `${name}-${l}-${size}.png`), false);
      if (full > h) { await p.viewport(w, Math.min(full, 12000), w < 500); await new Promise((r) => setTimeout(r, 500)); await p.screenshot(join(out, `${name}-${l}-${size}-full.png`), false); }
      await p.close();
    }
  }
} finally { chrome.close(); await srv.stop(); }
console.log(`pictures in ${out}`); process.exit(0);
