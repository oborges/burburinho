// The participant's page in the WebKit that comes with macOS (the engine of Safari), in a phone-sized window.
// Usage: npx vite build && node design/tools/webkit.ts <dir> [sets] [states] ; needs `swiftc` (Command Line Tools).
// This is a desktop engine with a phone's width. It is not iOS and not a phone.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { FIXED_NOW } from "./fixture-server.ts";
import { STATES, phoneRoom } from "./phone-driver.ts";
import { SETS } from "./phone-pictures.ts";

const HERE = import.meta.dirname, ROOT = resolve(HERE, "../.."), AUDIT = readFileSync(join(HERE, "phone-audit.js"), "utf8");
const [out, only = "paper-390-en,night-320-pt-long", ids] = process.argv.slice(2), tmp = mkdtempSync(join(tmpdir(), "bb-webkit-"));
execFileSync("swiftc", ["-O", "-o", join(tmp, "webkit"), join(HERE, "webkit/main.swift")], { stdio: "inherit" });
const proc = spawn(join(tmp, "webkit"), { stdio: ["pipe", "pipe", "ignore"] }), open = new Map<number, (m: any) => void>(); let id = 0;
createInterface({ input: proc.stdout! }).on("line", (l) => { const m = JSON.parse(l); open.get(m.id)?.(m); open.delete(m.id); });
const cmd = (o: object) => new Promise<any>((ok, no) => { const n = ++id, t = setTimeout(() => no(new Error(`no answer from WebKit: ${JSON.stringify(o).slice(0, 120)}`)), 20_000); open.set(n, (m) => { clearTimeout(t); if (m.error) no(new Error(m.error)); else ok(m.value); }); proc.stdin!.write(JSON.stringify({ ...o, id: n }) + "\n"); });
const hand = { eval: <T,>(code: string) => cmd({ do: "js", code }) as Promise<T> };

console.log(`WebKit ${await cmd({ do: "version" })}, macOS ${execFileSync("sw_vers", ["-productVersion"]).toString().trim()}`);
const found: string[] = []; let n = 0;
for (const set of SETS.filter((s) => only.split(",").includes(s.id))) for (const st of STATES.filter((x) => !ids || ids.split(",").includes(x.id))) {
  const quiz = st.group === "quiz", room = await phoneRoom(ROOT, set.deck, 4455, quiz ? "real" : undefined), where = `${set.id} ${st.id}`;
  const clock = quiz ? "" : `const R = Date; globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(${FIXED_NOW}); } static now() { return ${FIXED_NOW}; } };`;
  try {
    await cmd({ do: "size", w: set.w, h: set.h, boot: `${clock} localStorage.setItem("burburinho-device", "${st.fresh ? "fx-new-phone" : "fx-device-140"}");` });
    if (set.theme) await room.put({ theme: set.theme });
    await room.reach(hand, st, async (url) => { await cmd({ do: "go", url }); await hand.eval("document.fonts.ready.then(() => true)"); }, set.lang);
    await new Promise((r) => setTimeout(r, 500));
    for (const b of await hand.eval<string[]>(AUDIT)) found.push(`${where}: ${b}`);
    mkdirSync(join(resolve(out), set.id), { recursive: true }); await cmd({ do: "shot", file: join(resolve(out), set.id, `${st.id}.png`) }); n++;
  } catch (e) { found.push(`${where}: ${String(e).slice(0, 220)}`); }
  await room.stop();
}
proc.kill(); rmSync(tmp, { recursive: true, force: true });
for (const f of found) console.log(f); console.log(`${n} screens in WebKit, ${found.length} findings`); process.exit(found.length ? 1 : 0);
