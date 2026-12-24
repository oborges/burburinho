// Catches slow reveal frames and says what the page was doing. Each round starts a new Chrome, where they happen most.
// Usage: node design/tools/trace-reveal.ts [rounds=40]     needs the lab: npx vite build --config design/system/vite.lab.config.ts
// For every slow frame it prints the longest tasks with the time they took and the processor time they got. A large
// difference means the system was running something else. It decides nothing: the limits are in check-dataviz.ts.
import { resolve } from "node:path";
import { Chrome } from "./chrome.ts";

const REPS = Number(process.argv[2] ?? 40), LAB = `file://${resolve(import.meta.dirname, "../system/lab/index.html")}?bare`, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); const all: number[] = []; let n0 = 0, bad = 0;
for (let rep = 0; rep < REPS; rep++) {
  const c = await Chrome.launch(), p = await c.page(); await p.viewport(1920, 1080); await p.reducedMotion(false); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.goto(LAB, 300);
  const set = (s: object) => p.eval(`window.lab.set(${JSON.stringify(s)})`);
  for (const n of [148, 400]) {
    await set({ type: "multiple_choice", n, answered: Math.round(n * .85), shown: false, waiting: false }); await sleep(1200);
    const ev: any[] = [], off = c.on((m: any) => { if (m.method === "Tracing.dataCollected") ev.push(...m.params.value); });
    await c.cmd("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "v8", "disabled-by-default-v8.gc", "cc", "gpu", "viz", "blink", "blink.user_timing", "toplevel", "blink.animations"] } });
    const t = await p.eval<number[]>(`new Promise((done)=>{const t=[performance.now()];performance.mark("go");window.lab.set({shown:true});const go=()=>{t.push(performance.now());t.at(-1)-t[0]<1500?requestAnimationFrame(go):done(t)};requestAnimationFrame(go)})`);
    const done = new Promise<void>((res) => { const o = c.on((m: any) => { if (m.method === "Tracing.tracingComplete") { o(); res(); } }); }); await c.cmd("Tracing.end"); await done; off(); n0++;
    const d = t.slice(1).map((x, i) => x - t[i]), m = Math.max(...d), at = d.indexOf(m);
    all.push(m); if (m > 40) { bad++; const go = ev.find((e) => e.name === "go"), a = go.ts + (t[at] - t[0]) * 1000, b = a + m * 1000;
      console.log(`rep ${rep} n ${n}: ${m.toFixed(0)} ms at ${(t[at] - t[0]).toFixed(0)}`);
      const names = new Map(ev.filter((e) => e.name === "thread_name").map((e) => [`${e.pid}.${e.tid}`, e.args.name])), procs = new Map(ev.filter((e) => e.name === "process_name").map((e) => [e.pid, e.args.name]));
      for (const e of ev.filter((e) => e.ph === "X" && e.ts < b && e.ts + e.dur > a && e.dur > 8000).sort((x, y) => y.dur - x.dur).slice(0, 22)) console.log(`   ${(e.dur / 1000).toFixed(1).padStart(6)} ms (cpu ${((e.tdur ?? 0) / 1000).toFixed(1)}) at +${((e.ts - a) / 1000).toFixed(0)}  ${procs.get(e.pid)}/${names.get(`${e.pid}.${e.tid}`)}${e.pid === go.pid && e.tid === go.tid ? "*" : ""}  ${e.name} ${JSON.stringify(e.args?.data ?? e.args ?? {}).slice(0, 160)}`); }
  }
  await c.close();
}
console.log(`${n0} reveals, ${bad} with a frame over 40 ms, ${all.filter((x) => x >= 60).length} at or over the limit of 60 ms`); process.exit(0);
