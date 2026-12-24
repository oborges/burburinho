// Drives the built editor like an author: keyboard, typing on the slide, undo, autosave, results that must survive, the
// readability check and the phone preview. Needs a fresh `npx vite build`. Usage: node design/tools/check-editor.ts
import { asPhone } from "./synthetic-phone.ts";
import { Chrome, type Page } from "./chrome.ts";
import { startFixtureServer } from "./fixture-server.ts";
import { TYPES } from "./stage-types.ts";
import { STRESS } from "../fixtures/stress.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const CODES: Record<string, number> = { Enter: 13, Escape: 27, Tab: 9, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Backspace: 8, Delete: 46, "[": 219, "?": 191 };
const ALT = 1, SHIFT = 8, MOD = process.platform === "darwin" ? 4 : 2;
const press = async (p: Page, key: string, modifiers = 0, wait = 150) => {
  const base = { key, modifiers, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key };
  await p.cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key.length === 1 && !(modifiers & ~SHIFT) ? { text: key } : key === "Enter" && !modifiers ? { text: "\r" } : {}) });
  await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base }); await sleep(wait);
};
const type = async (p: Page, text: string) => { await p.cmd("Input.insertText", { text }); await sleep(80); };
const text = (p: Page, sel = "body") => p.eval<string>(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ""`);
const focus = (p: Page) => p.eval<string>(`(document.activeElement.getAttribute("aria-label") ?? document.activeElement.innerText ?? "") + "|" + document.activeElement.tagName`);
const until = async (f: () => Promise<unknown>, ms = 15000) => { for (let i = 0; i < ms / 100; i++) { const v = await f(); if (v) return v; await sleep(100); } return null; };
const button = (p: Page, label: string, inside = "body") => p.eval(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(`${inside} button`)})].find((b) => (b.textContent.trim() || b.getAttribute("aria-label")) === ${JSON.stringify(label)} || b.getAttribute("aria-label") === ${JSON.stringify(label)}); b?.click(); return !!b; })()`).then(async (r) => { await sleep(200); return r; });
const choose = (p: Page, label: string, v: string) => p.eval(`(() => { const s = document.querySelector('select[aria-label=${JSON.stringify(label)}]'); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`).then(() => sleep(250));

const srv = await startFixtureServer(".", 4457), chrome = await Chrome.launch();
const page = async (w = 1440, h = 900, mobile = false, lang = "en-US") => { const p = await chrome.page(); await p.viewport(w, h, mobile); await p.reducedMotion(true); await p.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }); await p.cmd("Emulation.setLocaleOverride", { locale: lang });
  await p.cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message))); const ce = console.error; console.error = (...a) => { __errors.push(a.map(String).join(" ").slice(0, 300)); ce(...a); };` }); return p; };
const stored = async (id: string) => (await fetch(`${srv.url}/api/presentations/${id}`)).json() as Promise<any>;
const saved = (p: Page) => until(async () => (await text(p, ".bb-save")).trim() === "Saved");
try {
  // ---------- a presentation from nothing, with the keyboard only ----------
  const made = await (await fetch(`${srv.url}/api/presentations`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "" }) })).json() as any, id = made.id;
  const p = await page(); await p.goto(`${srv.url}/app/p/${id}/edit`, 700);
  check("N opens the list of slide types, quizzes first", (await press(p, "n"), await focus(p)).startsWith("Quiz: select answer"), await focus(p));
  check("all 14 types are offered, grouped", (await p.eval("document.querySelectorAll('[role=menuitem]').length")) === 14 && (await p.eval("document.querySelectorAll('.bb-menu-heading').length")) === 3);
  for (let i = 0; i < 3; i++) await press(p, "ArrowDown"); check("then the questions", (await focus(p)).startsWith("Multiple choice"), await focus(p));
  await press(p, "Enter", 0, 400); check("a new slide starts on its question", (await focus(p)) === "Question|TEXTAREA", await focus(p));
  await type(p, "Where should we meet?"); await press(p, "Enter"); check("Enter goes to the first answer", (await focus(p)) === "Answer A|TEXTAREA", await focus(p));
  for (const a of ["Lisbon", "Nairobi", "Toronto", "São Paulo"]) { await type(p, a); await press(p, "Enter", 0, 250); }
  check("after the last answer, Enter adds one", (await focus(p)) === "Answer E|TEXTAREA", await focus(p));
  await type(p, "Osaka"); await press(p, "ArrowUp", ALT, 250); await press(p, "Escape"); await saved(p);
  let d = await stored(id), s = d.slides.find((x: any) => x.config.question);
  check("what was typed is stored, in the new order", s?.config.question === "Where should we meet?" && s.config.options.map((o: any) => o.label).join() === "Lisbon,Nairobi,Toronto,Osaka,São Paulo", s);
  check("the stage draws what was typed", /Osaka/.test(await text(p, ".ed-stage .sv")));
  await press(p, "Backspace", 0, 300); check("Backspace removes the selected answer", !/Osaka/.test(await text(p, ".ed-stage .sv")));
  await press(p, "z", MOD, 300); check("undo brings it back", /Osaka/.test(await text(p, ".ed-stage .sv")));
  await press(p, "z", MOD | SHIFT, 300); check("redo removes it again", !/Osaka/.test(await text(p, ".ed-stage .sv")));

  // ---------- one source of truth ----------
  const both = () => p.eval<string>(`JSON.stringify([document.querySelector('.ed-sentence select[aria-label=Chart]').value, document.querySelector('.ed-inspector [aria-label=Chart] [aria-checked=true]').textContent.toLowerCase()])`);
  await choose(p, "Chart", "donut"); check("the sentence changes the inspector", (await both()) === '["donut","donut"]', await both());
  await p.eval(`[...document.querySelectorAll('.ed-inspector [aria-label=Chart] button')].find((b) => b.textContent === "Dots").click()`); await sleep(200); check("the inspector changes the sentence", (await both()) === '["dots","dots"]', await both());
  await choose(p, "Each person picks", "true"); await choose(p, "Numbers", "pct"); await choose(p, "Chart", "donut");
  check("a chart that changes what the percentages mean says so", /share of all choices/.test(await text(p, ".ed-said")) && /% of people to \d+% of choices/.test(await text(p, ".ed-said")), await text(p, ".ed-said"));
  const numbers = (await text(p, ".ed-said")).match(/(\d+)% of people to (\d+)% of choices/)!, drawn = () => p.eval<string>(`Math.max(...[...document.querySelectorAll(".ed-stage .bb-key-num b")].map((b) => parseInt(b.textContent))) + "%"`);
  const donut = await drawn(); await choose(p, "Chart", "dots"); const dots = await drawn();
  check("its numbers are the ones on the slide", donut === `${numbers[2]}%` && dots === `${numbers[1]}%`, [donut, dots, numbers]);
  await press(p, "k", MOD, 300); await type(p, "Show results as bars"); await press(p, "Enter", 0, 300); check("the palette changes the same setting", (await both()) === '["bars","bars"]', await both());

  // ---------- keys ----------
  await p.eval("document.activeElement.blur()"); await press(p, "["); check("[ collapses the slides", await p.eval("!!document.querySelector('.ed.rail-off')")); await press(p, "[");
  await press(p, "p", 0, 1500); const phone = () => p.eval<string>("document.querySelector('.ed-phone iframe')?.contentDocument?.body.innerText ?? ''");
  check("P opens the phone, which shows this slide", /Where should we meet\?/.test(await phone()) && /Nairobi/.test(await phone()), await phone());
  await p.eval("document.querySelector('.ed-field').focus()"); await type(p, " Really"); await sleep(400); check("the phone follows the typing, which keeps the focus", /Really/.test(await phone()) && (await focus(p)).startsWith("Question"), [await phone(), await focus(p)]);
  await press(p, "p"); check("a letter typed in a field is text, not a shortcut", await p.eval("!!document.querySelector('.ed-phone')")); await press(p, "Escape"); await press(p, "p"); check("P closes it", !(await p.eval("!!document.querySelector('.ed-phone')")));
  const pos = () => text(p, ".bb-statusbar span"); const at = await pos(); await press(p, "ArrowUp"); check("arrows change slides", (await pos()) !== at, await pos()); await press(p, "ArrowDown");
  await press(p, "?"); check("? lists the shortcuts", /Present from this slide/.test(await text(p, "dialog[open]"))); await press(p, "Escape");
  check("the slides are one tab stop, and arrows move the focus with the slide", (await p.eval("document.querySelectorAll('.ed-rail .bb-thumb[tabindex=\"0\"]').length")) === 1 && (await p.eval("document.querySelector('.ed-rail [aria-current=true]').focus()"), await press(p, "ArrowUp"), await p.eval("document.activeElement.matches('.ed-rail [aria-current=true]')")) && (await press(p, "ArrowDown"), await p.eval("document.activeElement.matches('.ed-rail [aria-current=true]')")), await focus(p));
  const count = () => p.eval<number>("document.querySelectorAll('.ed-rail > ol > li').length"), had = await count();
  await press(p, "d", MOD, 300); check("duplicate", (await count()) === had + 1); await p.eval("document.querySelector('.ed-rail [aria-current=true]').focus()"); await press(p, "Delete", 0, 400); check("Delete on a thumbnail deletes that slide, with Undo", (await count()) === had && /Undo/.test(await text(p, ".bb-toasts"))); await saved(p);

  // ---------- saving ----------
  await p.cmd("Network.enable"); await p.cmd("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await p.eval("document.querySelector('.ed-field').focus()"); await type(p, " Offline"); await sleep(900);
  check("offline: says it is not saved", /Not saved yet/.test(await text(p, ".bb-save")), await text(p, ".bb-save"));
  await press(p, "Enter", MOD, 600); check("offline: Present waits and says why", (await p.eval<string>("location.pathname")).endsWith("/edit") && /not saved yet/.test(await text(p, ".bb-toasts")), await text(p, ".bb-toasts"));
  await p.cmd("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await p.eval("dispatchEvent(new Event('online'))"); await saved(p); d = await stored(id);
  check("back online: the edit is stored without a new one", d.slides.some((x: any) => /Offline/.test(x.config.question ?? "")));
  await p.eval("document.querySelector('.ed-field').focus()"); await type(p, " Last"); await press(p, "Enter", MOD, 900);
  check("Present stores the last words first", (await p.eval<string>("location.pathname")).endsWith("/present") && /Last/.test(await text(p)) , await text(p)); check("no errors on the page", (await p.eval<string[]>("__errors")).filter((x) => !/Failed to load|fetch/.test(x)).length === 0, await p.eval("__errors")); await p.close();

  // ---------- results people already gave ----------
  const r = await page(), deck = "fx-daylight", results = async () => JSON.stringify((await (await fetch(`${srv.url}/api/presentations/${deck}/sessions/${(await (await fetch(`${srv.url}/api/presentations/${deck}/sessions`)).json() as any)[0].id}/results`)).json() as any).slides.map((x: any) => [x.slideId, x.respondents, x.aggregate]));
  const before = await results(), open = (i: number) => r.goto(`${srv.url}/app/p/${deck}/edit?slide=${i}`, 800), n0 = (await stored(deck)).slides.length;
  await open(TYPES.indexOf("ranking")); check("the inspector says people answered", /126 real people already answered/.test(await text(r, ".ed-kept")), await text(r, ".ed-kept"));
  await button(r, "Add item", ".ed-inspector"); check("adding an item asks, and offers a copy", /126 people already answered/.test(await text(r, "dialog[open]")) && /Change a copy/.test(await text(r, "dialog[open]")), await text(r, "dialog[open]"));
  await button(r, "Leave it as it is"); await sleep(700); check("declining changes nothing", (await stored(deck)).slides.length === n0 && (await results()) === before);
  await button(r, "Add item", ".ed-inspector"); await button(r, "Change a copy"); await sleep(200); await type(r, "Sixth"); await saved(r); await sleep(600);
  d = await stored(deck); const i6 = TYPES.indexOf("ranking");
  check("the copy has the change, right after the original", d.slides.length === n0 + 1 && d.slides[i6].config.items.length === 5 && d.slides[i6 + 1].config.items.length === 6 && d.slides[i6 + 1].config.items[5].label === "Sixth", d.slides[i6 + 1]?.config);
  const kept = JSON.parse(await results()).filter((x: any) => x[0] !== d.slides[i6 + 1].id); check("every past result is the same, byte for byte", JSON.stringify(kept) === before);
  await open(1); await r.eval("document.querySelectorAll('.ed-field')[1].focus()"); await type(r, "!"); await saved(r); await sleep(600); check("correcting a word does not ask", !(await r.eval("!!document.querySelector('dialog[open]')")) && (await stored(deck)).slides[1].config.options[0].label.includes("!"));
  await r.eval("document.querySelector('.ed-rail [aria-current=true]').focus()"); await press(r, "Delete", 0, 400); check("deleting an answered slide asks first", /Delete slide 2 and hide its results/.test(await text(r, "dialog[open]")), await text(r, "dialog[open]")); await press(r, "Escape");
  await r.close();

  // Somebody answers while the editor is open: the page does not know, so the check before storing must catch it.
  const l = await page(); await l.goto(`${srv.url}/app/p/${id}/edit?slide=1`, 800); const asked = (await stored(id)).slides[1], pres = await stored(id);
  const ws = asPhone(new WebSocket(srv.url.replace("http", "ws") + "/ws")), hello = new WebSocket(srv.url.replace("http", "ws") + "/ws"); await Promise.all([ws, hello].map((w) => new Promise((ok) => w.addEventListener("open", ok, { once: true }))));
  hello.send(JSON.stringify({ t: "hello-presenter", presentationId: id })); await sleep(150); hello.send(JSON.stringify({ t: "goto", index: 1 })); await sleep(150);
  ws.send(JSON.stringify({ t: "hello-audience", slug: pres.slug, deviceId: "fx-late-person" })); await sleep(200); ws.send(JSON.stringify({ t: "respond", id: "late-1", slideId: asked.id, payload: { choices: [asked.config.options[0].id] } })); await sleep(300);
  await button(l, "Add answer", ".ed-inspector"); await until(() => l.eval("!!document.querySelector('dialog[open]')"), 4000);
  check("an answer that arrived meanwhile still protects the slide", /1 person already answered/.test(await text(l, "dialog[open]")) && (await stored(id)).slides[1].config.options.length === asked.config.options.length, await text(l, "dialog[open]"));
  check("and says how to change the slide itself", /start a new session first/.test(await text(l, "dialog[open]")), await text(l, "dialog[open]")); await press(l, "Escape");
  const del = async () => { await l.goto(`${srv.url}/app/p/${id}/edit?slide=1`, 800); await l.eval("document.querySelector('.ed-rail [aria-current=true]').focus()"); await press(l, "Delete", 0, 500); return text(l, "dialog[open]"); };
  const inOpen = await del(); check("deleting it says that the open session keeps its answers", /Delete slide 2\?[\s\S]*session that is still open[\s\S]*stay in that session’s results/.test(inOpen) && !/hide its results/.test(inOpen), inOpen); await press(l, "Escape");
  const had2 = (await stored(id)).slides.length; hello.send(JSON.stringify({ t: "new-session" })); await sleep(300); check("once the session is closed, with its own slides, nothing asks any more", (await del()) === "" && (await saved(l)) && (await stored(id)).slides.length === had2 - 1, await text(l, "dialog[open]")); ws.close(); hello.close(); await l.close();

  // ---------- readability ----------
  for (const [name, lang, labels] of [["stressen", "en-US", ["Use dots", "Use bars", "Use donut"]], ["stresspt", "pt-BR", ["Usar pontos", "Usar barras", "Usar rosca"]]] as const) {
    const q = await page(1440, 900, false, lang); await q.goto(`${srv.url}/app/p/fx-${name}/edit?slide=${STRESS.indexOf("scales10")}${lang === "pt-BR" ? "&lang=pt" : ""}`, 500);
    const quiet = async () => { let was = -1, same = 0; for (let i = 0; i < 300 && same < 8; i++) { const n = await q.eval<number>("document.querySelectorAll('.bb-thumb-flag').length"); same = n === was && !(await q.eval("!!document.querySelector('.ed-probe')")) ? same + 1 : 0; was = n; await sleep(250); } }; await quiet();
    const flagged = await q.eval<number[]>("[...document.querySelectorAll('.ed-rail > ol > li')].flatMap((e, i) => (e.querySelector('.bb-thumb-flag') ? [i] : []))"), names = flagged.map((i) => STRESS[i]);
    console.log(`     ${name}: ${names.length} of ${STRESS.length} flagged: ${names.join(" ")}`);
    // The release check (check-type-floor.ts) measures the same slides with other votes, on the running projector. Both must agree.
    const floor = ["bars10max", "bars10q250", "dots10max", "donut10", "multi10", "scales10", "scales5max", "points5max", "grid10"];
    check(`${name}: flags exactly the slides the release check finds too small (${floor.length} of ${STRESS.length})`, names.join() === floor.join(), names.filter((x) => !floor.includes(x)).concat(floor.filter((x) => !names.includes(x)).map((x) => `missed ${x}`)));
    check(`${name}: the open slide says what is wrong and how to solve it`, await q.eval("document.querySelectorAll('.ed-fixes li').length > 0"), await text(q, ".ed-checks"));
    const n = await q.eval<number>("document.querySelectorAll('.ed-rail > ol > li').length"), was = JSON.stringify((await stored(`fx-${name}`)).slides); check(`${name}: checking changed nothing`, n === STRESS.length && was === JSON.stringify((await stored(`fx-${name}`)).slides));
    // Every chart suggestion must be true: apply it and the warning is gone.
    let tried = 0; for (const i of flagged) { await q.eval(`document.querySelectorAll(".ed-rail .bb-thumb")[${i}].click()`); await sleep(150); const l = await q.eval<string | null>(`[...document.querySelectorAll(".ed-fixes button")].map((b) => b.textContent).find((x) => ${JSON.stringify(labels)}.includes(x)) ?? null`); if (!l) continue;
      await button(q, l, ".ed-fixes"); await until(async () => !(await q.eval(`!!document.querySelectorAll(".ed-rail > ol > li")[${i}].querySelector(".bb-thumb-flag")`)), 6000); tried++;
      check(`${name}/${STRESS[i]}: "${l}" solves it`, !(await q.eval(`!!document.querySelectorAll(".ed-rail > ol > li")[${i}].querySelector(".bb-thumb-flag")`))); }
    if (!tried) console.log("     no chart suggestion in this deck"); await q.close();
  }

  // ---------- two tabs on the same presentation ----------
  const pair = (await (await fetch(`${srv.url}/api/presentations`, { method: "POST", body: JSON.stringify({ title: "Two tabs" }), headers: { "content-type": "application/json" } })).json()) as { id: string };
  const qs = ["One", "Two"].map((q, i) => ({ id: `tt${i}`, type: "qa", config: { question: q, upvoting: true } })); await fetch(`${srv.url}/api/presentations/${pair.id}`, { method: "PUT", body: JSON.stringify({ slides: qs }) });
  const tabs = [await page(), await page()]; for (const x of tabs) await x.goto(`${srv.url}/app/p/${pair.id}/edit`, 500);
  const retitle = async (x: Page, i: number, v: string) => { await x.eval(`document.querySelectorAll(".ed-rail .bb-thumb")[${i}].click()`); await sleep(150); await x.eval(`(() => { const f = document.querySelector('.ed-field[data-field="question"]'); f.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(f, ${JSON.stringify(v)}); f.dispatchEvent(new Event("input", { bubbles: true })); f.blur(); })()`); await sleep(900); };
  const now2 = async () => ((await (await fetch(`${srv.url}/api/presentations/${pair.id}`)).json()) as any).slides.map((x: any) => x.config.question);
  await retitle(tabs[0], 0, "One, first tab"); await retitle(tabs[1], 1, "Two, second tab"); check("two tabs: edits to different slides are both stored", JSON.stringify(await now2()) === '["One, first tab","Two, second tab"]', await now2());
  await retitle(tabs[0], 1, "Two, first tab"); check("two tabs: the same slide keeps both versions, and the editor says so", JSON.stringify(await now2()) === '["One, first tab","Two, second tab","Two, first tab"]' && /another tab/.test(await text(tabs[0], ".bb-toasts, [role=region]")), [await now2(), await tabs[0].eval("document.body.innerText.slice(-300)")]);
  for (const x of tabs) await x.close();

  // ---------- the toolbar of the selected answer covers no text: every layout, long answers, narrow windows ----------
  const covers = `(() => { const bar = document.querySelector(".ed-tools"); if (!bar) return ["no toolbar"]; const b = bar.getBoundingClientRect(), out = [], hit = (r) => r.width > 1 && r.height > 1 && b.left < r.right - .5 && b.right > r.left + .5 && b.top < r.bottom - .5 && b.bottom > r.top + .5;
    if (b.left < 0 || b.right > innerWidth) out.push("outside the window");
    const w = document.createTreeWalker(document.querySelector(".ed-canvas"), NodeFilter.SHOW_TEXT), g = document.createRange(); while (w.nextNode()) { const e = w.currentNode.parentElement; if (e.closest(".ed-tools, .bb-vh, option, .ed-fields")) continue; g.selectNodeContents(w.currentNode); if ([...g.getClientRects()].some(hit)) out.push(w.currentNode.textContent.trim().slice(0, 30)); }
    for (const f of document.querySelectorAll(".ed-field")) if (hit(f.getBoundingClientRect())) out.push("field " + f.getAttribute("aria-label")); return out; })()`;
  let spots = 0, docked = 0; const bad: unknown[] = [];
  for (const [deck, at] of [...["choice", "scales", "ranking", "points", "grid", "quiz", "donut", "ten", "dots", "multi"].flatMap((k) => [["ember", TYPES.indexOf(k)], ["longpt", TYPES.indexOf(k)]] as const), ...STRESS.map((_, i) => ["stresspt", i] as const)]) {
    const m = await page(1440, 900, false, "pt-BR"); await m.goto(`${srv.url}/app/p/fx-${deck}/edit?slide=${at}`, 350);
    for (const [w, h] of [[1440, 900], [1024, 768], [880, 700]]) { await m.viewport(w, h, false); await sleep(200); const n = await m.eval<number>("document.querySelectorAll('.ed-items input').length"); if (!n) break;
      for (const qr of deck === "stresspt" ? [false] : [false, true]) { await m.eval(`(() => { const c = document.querySelector(".ed-view input"); if (c && c.checked !== ${qr}) c.click(); })()`);
        for (const i of [0, Math.floor(n / 2), n - 1]) { await m.eval(`document.querySelectorAll(".ed-field")[${i + 1}]?.focus({ preventScroll: true })`); await sleep(90); const c = await m.eval<string[]>(covers); spots++; if (await m.eval("!!document.querySelector('.ed-tools.is-docked')")) docked++; if (c.length) bad.push([deck, at, w, qr, i, c]); } } }
    await m.close();
  }
  check(`the toolbar covers no text (${spots} places: ${docked} moved above the slide)`, !bad.length, bad.slice(0, 12));
  const sm = await page(); await sm.goto(`${srv.url}/app/p/${deck}/edit?slide=1`, 600); check("the canvas says its data is a sample, and real answers are counted apart", /Sample data/.test(await text(sm, ".ed-view")) && /126 real people/.test(await text(sm, ".ed-kept")) && !/126/.test(await text(sm, ".ed-stage"))); await sm.close();

  // ---------- typing stays smooth while the slide is measured; every type; phone width ----------
  const y = await page(); await y.goto(`${srv.url}/app/p/fx-stressen/edit?slide=1`, 2500);
  const long = await y.eval<number>(`(async () => { const f = document.querySelector(".ed-field"), set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set; let worst = 0; f.focus(); for (let i = 0; i < 30; i++) { const a = performance.now(); set.call(f, f.value + "a"); f.dispatchEvent(new Event("input", { bubbles: true })); worst = Math.max(worst, performance.now() - a); await new Promise((r) => setTimeout(r, 60)); } return worst; })()`); check("a keystroke on a full slide takes under 50 ms", long < 50, long); console.log(`     slowest keystroke ${Math.round(long)} ms`); await y.close();
  for (const [w, h, mobile, dk, lang] of [[1440, 900, false, "daylight", "en-US"], [1280, 800, false, "longpt", "pt-BR"], [390, 844, true, "longpt", "pt-BR"]] as const) {
    const v = await page(w, h, mobile, lang), bad: unknown[] = [];
    for (const [i, name] of TYPES.slice(0, 14).entries()) {
      await v.goto(`${srv.url}/app/p/fx-${dk}/edit?slide=${i}${lang === "pt-BR" ? "&lang=pt" : ""}`, 450);
      const o = await v.eval<any>(`(() => { const out = [], vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
        if (document.documentElement.scrollWidth > innerWidth) out.push("page scrolls sideways by " + (document.documentElement.scrollWidth - innerWidth));
        for (const s of [".ed-inspector", ".ed-canvas", ".bb-topbar"]) { const e = document.querySelector(s); if (e.scrollWidth > e.clientWidth + 1) out.push(s + " overflows by " + (e.scrollWidth - e.clientWidth)); }
        for (const e of document.querySelectorAll("button, input:not([type=file]), select, textarea, iframe")) if (vis(e) && !(e.getAttribute("aria-label") || e.textContent.trim() || e.labels?.length || e.title || e.getAttribute("aria-labelledby"))) out.push("no name: " + e.outerHTML.slice(0, 90));
        return { out, errors: window.__errors }; })()`);
      if (o.out.length || o.errors.length) bad.push([name, ...o.out, ...o.errors]);
    }
    check(`${TYPES.slice(0, 14).length} slide types fit at ${w}×${h} (${dk}), every control has a name`, !bad.length, bad); await v.close();
  }
} finally { await chrome.close(); await srv.stop(); }
console.log(failed ? `${failed} failed` : "editor: all checks passed"); process.exit(failed ? 1 : 0);
