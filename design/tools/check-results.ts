// Drives the built results page: sessions, tabs, what is said about old sessions and changed slides, the CSV, errors, both
// languages and small screens. Needs a fresh `npx vite build`. Usage: node design/tools/check-results.ts
import { Chrome, type Page } from "./chrome.ts";
import { startFixtureServer, stillPage } from "./fixture-server.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); let failed = 0;
const check = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const text = (p: Page, sel = "main") => p.eval<string>(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ""`);
const key = async (p: Page, k: string, code: number) => { for (const type of ["keyDown", "keyUp"]) await p.cmd("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, ...(k === "Enter" && type === "keyDown" ? { text: "\r" } : {}) }); await sleep(250); };
const pick = async (p: Page, v: string) => { await p.eval(`(() => { const s = document.querySelector("main select"); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`); await sleep(500); };
const press = async (p: Page, label: string) => { await p.eval(`[...document.querySelectorAll("main button")].find((b) => b.textContent.startsWith(${JSON.stringify(label)})).click()`); await sleep(400); };

const srv = await startFixtureServer(".", 4467), chrome = await Chrome.launch(), deck = "fx-session-en", at = `${srv.url}/app/p/${deck}/results`;
const open = async (url: string, w = 1440, h = 900, lang = "en-US", before = "") => {
  const p = await stillPage(chrome, w, h, { mobile: w < 500, lang });
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message))); const ce = console.error; console.error = (...a) => { __errors.push(a.map(String).join(" ").slice(0, 300)); ce(...a); };${before}` });
  await p.goto(url, 900); return p;
};
try {
  const p = await open(at);
  check("starts at the newest session that has people, not at the empty one", (await p.eval("document.querySelector('main select').value")) === `${deck}-kept`);
  check("the page has one heading, and says where it is", (await p.eval("document.querySelectorAll('h1').length")) === 1 && /Presentations[\s\S]*Cloud & AI Strategy 2027[\s\S]*Results/.test(await text(p, "nav")));
  check("summary: the four numbers", /148[\s\S]*100%[\s\S]*1,007[\s\S]*56%\s*over all 12 questions, presented or not/.test(await text(p, ".rs-stats")), await text(p, ".rs-stats"));
  check("a session with its own slides has no warning", !(await p.eval("!!document.querySelector('main .bb-banner')")));
  await p.eval("document.querySelector('[role=tab]').focus()"); await key(p, "ArrowRight", 39);
  check("arrow keys change tabs; the panel belongs to its tab", (await p.eval("document.activeElement.textContent.startsWith('Questions') && document.querySelector('[role=tabpanel]').id === document.activeElement.getAttribute('aria-controls') && document.querySelector('[role=tabpanel]').getAttribute('aria-labelledby') === document.activeElement.id")), await text(p, "[role=tablist]"));
  check("the address keeps the tab", new URL(await p.eval<string>("location.href")).searchParams.get("tab") === "questions");
  const rows = await p.eval<string[]>("[...document.querySelectorAll('.rs-item')].map((r) => r.innerText)");
  check("all 14 slides in their order", rows.length === 14 && rows.every((r, i) => r.includes(`Slide ${i + 1}, `)), rows.map((r) => r.slice(0, 30)));
  check("exact numbers stand beside each chart, the same as on it", /A\. About 25%\s+11%\s*14 votes/.test(await p.eval("document.querySelectorAll('.rs-item')[11].querySelector('.rs-numbers').innerText")) && (await p.eval("(() => { const n = (r) => [...r.matchAll(/(\\d+)\\s*%/g)].map((m) => m[1]).join(); const l = document.querySelectorAll('.rs-item')[11]; return n([...l.querySelectorAll('.bb-key-num b')].map((b) => b.textContent).join(' ')) === n([...l.querySelectorAll('.rs-numbers td b')].map((b) => b.textContent).join(' ')); })()")), await p.eval("document.querySelectorAll('.rs-item')[11].innerText"));
  check("slides that were not reached say so, without a chart", rows.filter((r) => /Not presented in this session/.test(r)).length === 2 && (await p.eval("document.querySelectorAll('.rs-item .stage, .rs-item .result-stage').length")) >= 11);
  check("a slide deleted during the session is still there, with its answers", /Deleted from the presentation during this session/.test(rows[7]!) && /126 of 148 answered/.test(rows[7]!), rows[7]);
  check("both versions of a question are listed with their people", /32 people\s+Which technology matters most[\s\S]*94 people\s+Which technology will have the greatest impact/.test(rows[1]!), rows[1]);
  check("each version has its own numbers, which add up to the chart", await p.eval("(() => { const l = document.querySelectorAll('.rs-item')[1], n = (e) => [...e.querySelectorAll('.rs-numbers td span')].map((x) => parseInt(x.textContent)); const [a, b] = [...l.querySelectorAll('.rs-version')].map(n), all = [...l.querySelectorAll('.result-stage .bb-key-num > small')].map((x) => parseInt(x.textContent)); return a.length === 4 && a.every((x, i) => x + b[i] === all[i]); })()"), rows[1]);
  check("a later edit does not show in an old session", /How ready is your team for 2027/.test(rows[4]!), rows[4]);
  await press(p, "Summary"); await press(p, "Rank our 2027"); check("a question in the summary opens its chart", (await p.eval("document.activeElement.id")) === "rs-ranking" && (await p.eval("(() => { const y = document.activeElement.getBoundingClientRect().top; return y > 50 && y < 300; })()")), await p.eval("document.activeElement.id"));
  await press(p, "Participants"); check("one row for each person", (await p.eval("document.querySelectorAll('.rs-people tbody tr').length")) === 148 && (await p.eval("document.querySelectorAll('.rs-people thead th').length")) === 13);
  check("an answer to other words says which words", /To “Which technology matters most to your organization\?”:\s*Generative AI/.test(await text(p, ".rs-people tbody tr")), await text(p, ".rs-people tbody tr"));
  check("the header row and the names stay in sight", await p.eval("(() => { const b = document.querySelector('.rs-people'); b.scrollTo(600, 900); const r = b.getBoundingClientRect(), h = b.querySelector('thead th').getBoundingClientRect(); return Math.abs(h.top - r.top) < 3 && Math.abs(h.left - r.left) < 3; })()"));
  const href = await p.eval<string>("document.querySelector('.rs-csv a').getAttribute('href')"), file = await fetch(srv.url + href), csv = await file.text();
  check("the export is this session's CSV, and says that it has names", href === `/api/presentations/${deck}/sessions/${deck}-kept/export.csv` && /Includes the names people gave/.test(await text(p, ".rs-csv")), href);
  check("the CSV has the columns it always had, and no notice in it", csv.replace("\uFEFF", "").split("\r\n")[0] === "Slide #,Slide,Type,Participant,Answer,Points,Upvotes,Submitted at" && !/copy of its slides|deleted/i.test(csv), csv.slice(0, 120));
  await pick(p, `${deck}-old`); check("a session from before copies says what that means, and how many answers are missing", /has no copy of its slides[\s\S]*slides as they are today[\s\S]*6 answers are not shown/.test(await text(p, ".bb-banner")), await text(p));
  check("its tab stayed", (await p.eval("document.querySelectorAll('.rs-people tbody tr').length")) === 22);
  await pick(p, `${deck}-empty`); check("a session with nobody says so and offers no file", /Nobody joined this session/.test(await text(p)) && !(await p.eval("!!document.querySelector('.rs-csv')")) && !(await p.eval("!!document.querySelector('main .bb-banner')")));
  check("no errors on the page", (await p.eval<string[]>("__errors")).length === 0, await p.eval("__errors")); await p.close();

  const slow = await open(at, 1440, 900, "en-US", `{ const f = window.fetch; window.fetch = (u, o) => String(u).includes("-kept/results") ? f(u, o).then((r) => new Promise((ok) => setTimeout(() => ok(r), 1500))) : f(u, o); }`);
  check("loading says so", await slow.eval("document.querySelector('main [role=status]')?.getAttribute('aria-label') === 'Loading the results'")); await pick(slow, `${deck}-old`); await sleep(1300);
  check("a slow answer for another session does not replace this one", /^\s*People\s*22/.test(await text(slow, ".rs-stats")), await text(slow, ".rs-stats")); await slow.close();
  const bad = await open(at, 1440, 900, "en-US", `{ const f = window.fetch; window.__down = true; window.fetch = (u, o) => window.__down ? Promise.reject(new TypeError("offline")) : f(u, o); }`);
  check("a failed load says so", /could not be loaded/.test(await text(bad))); await bad.eval("window.__down = false"); await press(bad, "Try again"); await sleep(500); check("and Try again recovers", /148/.test(await text(bad, ".rs-stats")), await text(bad)); await bad.close();
  const made = await (await fetch(`${srv.url}/api/presentations`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json() as any, never = await open(`${srv.url}/app/p/${made.id}/results`);
  check("never presented: says what to do", /No results yet[\s\S]*Present/.test(await text(never))); await never.close();

  for (const [l, lang] of [["en", "en-US"], ["pt", "pt-BR"]] as const) for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1440, 900]] as const) for (const tab of ["summary", "questions", "people"]) for (const s of ["kept", "old"]) {
    const q = await open(`${srv.url}/app/p/fx-session-${l}/results?session=fx-session-${l}-${s}&tab=${tab}&lang=${l}`, w, h, lang);
    const found = await q.eval<string[]>(`(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push("page wider than the screen: " + document.documentElement.scrollWidth);
      for (const e of document.querySelectorAll("main *")) { if (e.closest(".result-stage, .rs-scroll, .bb-tabs-count, .bb-vh, select")) continue; const r = e.getBoundingClientRect(); if (r.width && r.right > innerWidth + 1) out.push("past the edge: " + e.className + " " + e.textContent.slice(0, 40));
        if (e.matches("button, main a, select") && innerWidth < 500 && r.height < 24) out.push("small target: " + e.textContent.slice(0, 30)); if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push("small text: " + e.textContent.slice(0, 30)); } return [...new Set(out)].slice(0, 5); })()`);
    const english = l === "pt" ? (await text(q)).match(/\b(Results|answered|people|Slide \d+, (?:Text|Scales)|Not presented|Download|Average|Total points|skipped|Participant \d)\b/g) : null;
    if (found.length || english || (await q.eval<string[]>("__errors")).length) check(`${l} ${w} ${tab} ${s}`, false, [found, english, await q.eval("__errors")]); await q.close();
  }
  check("48 screens: nothing cut, past the edge, too small, or left in English", !failed);
} finally { chrome.close(); await srv.stop(); }
console.log(failed ? `${failed} failed` : "all results checks passed"); process.exit(failed ? 1 : 0);
