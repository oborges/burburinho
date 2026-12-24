// A build of the app that also remembers which text came from which dictionary entry. It draws exactly what the product
// draws; only the review tools use it. `collect` reads a page and returns what a person can read or hear on it.
import { cpSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build, type Plugin } from "vite";
import type { Page } from "./chrome.ts";

const REPO = resolve(import.meta.dirname, "../..");
const remember = (): Plugin => ({
  name: "remember-texts", enforce: "pre",
  transform(code, id) {
    const swap = (a: string, b: string) => { if (!code.includes(a)) throw new Error(`review build: ${id} changed`); return code.replace(a, b); };
    const said = `\nfunction said(k, s) { const m = (globalThis.__said ??= new Map()); if (typeof s === "string") m.set(s.trim().replace(/\\s+/g, " "), k); else if (Array.isArray(s)) s.forEach((x) => said(k, x)); return s; }\n`;
    if (id.endsWith("/i18n-core.ts")) return swap("interpolate(words[l][key] ?? words.en[key], vars, l);", "said(key, interpolate(words[l][key] ?? words.en[key], vars, l)) as string;").replaceAll("\nfunction interpolate", `${said.replace("(k, s)", "(k: any, s: any): any").replace("const m =", "const m: any =").replace("globalThis.", "(globalThis as any).").replace("(x) =>", "(x: any) =>")}\nfunction interpolate`);
    if (id.endsWith("/chart-text.ts")) return `${code}${said.replace("(k, s)", "(k: any, s: any): any").replace("const m =", "const m: any =").replace("globalThis.", "(globalThis as any).").replace("(x) =>", "(x: any) =>")}\nfor (const set of [PT_CHART, EN_CHART] as any[]) for (const k of Object.keys(set)) { const v = set[k]; if (typeof v === "function") set[k] = (...a: any[]) => said("chart." + k, v(...a)); else Object.defineProperty(set, k, { get: () => said("chart." + k, v) }); }\n`;
  },
});
/** The app in a folder of its own, for `startFixtureServer(root)`. */
export async function reviewBuild() {
  const root = mkdtempSync(join(tmpdir(), "bb-review-"));
  for (const d of ["src", "public", "package.json"]) cpSync(join(REPO, d), join(root, d), { recursive: true });
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"));
  await build({ root: REPO, configFile: join(REPO, "vite.config.ts"), logLevel: "error", plugins: [remember()], build: { outDir: join(root, "dist"), emptyOutDir: true, minify: false } });
  return root;
}

export type Read = { text: string; /** Dictionary entries it is made of; empty for text that is in none. */ keys: string[]; /** Read by a screen reader, or shown on hover or in an empty field. */ how: "seen" | "label" };
/** Every text on the page and in the frames it holds, in reading order. */
export const collect = (p: Page) => p.eval<Read[]>(`(() => { const out = [], seen = new Set();
  const read = (win) => { const said = win.__said ?? new Map(), all = [...said].sort((a, b) => b[0].length - a[0].length), doc = win.document;
    const add = (raw, how) => { const text = (raw ?? "").trim().replace(/\\s+/g, " "); if (!/\\p{L}{2,}/u.test(text) || seen.has(how + text)) return; seen.add(how + text);
      if (said.has(text)) return out.push({ text, keys: [said.get(text)], how });
      const whole = all.find(([s]) => s.includes(text) || s.split(/\\{\\w+\\}/).some((x) => x.trim() === text)); if (whole) return out.push({ text, keys: [whole[1]], how });
      let rest = text; const keys = []; for (const [full, k] of all) for (const s of full.includes("{") ? full.split(/\\{\\w+\\}/).map((x) => x.trim()) : [full]) if (s.length > 2 && rest.includes(s)) { rest = rest.split(s).join(" \\u0000 "); keys.push(k); }
      out.push({ text, keys: /\\p{L}{2,}/u.test(rest) && !keys.length ? [] : keys, how, ...(keys.length && /\\p{L}{2,}/u.test(rest) ? { rest: rest.replaceAll("\\u0000", "").trim() } : {}) }); };
    const modal = doc.querySelector("dialog:modal"), walk = (e) => { const s = win.getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || e.matches("script, style")) return;
      for (const a of ["aria-label", "title", "placeholder", "alt", "aria-valuetext", "aria-description"]) if (e.hasAttribute(a)) add(e.getAttribute(a), "label");
      if (e.tagName === "IFRAME") { try { read(e.contentWindow); } catch {} return; }
      for (const c of e.childNodes) if (c.nodeType === 3) add(c.data, e.closest(".bb-vh, [hidden]") ? "label" : "seen"); else if (c.nodeType === 1) walk(c); };
    walk(modal ?? doc.body); };
  read(window); return out; })()`);
