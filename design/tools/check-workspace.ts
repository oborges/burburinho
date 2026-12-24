// Drives the built workspace like a person: keyboard, menus, dialogs, trash, undo, live, failure. Needs a fresh `npx vite build`.
// Usage: node design/tools/check-workspace.ts
import { Chrome, type Page } from "./chrome.ts";
import { startFixtureServer, stillPage } from "./fixture-server.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const CODES: Record<string, number> = { Enter: 13, Escape: 27, Tab: 9, ArrowDown: 40, ArrowUp: 38, End: 35 };
const press = async (p: Page, key: string, modifiers = 0) => {
  const base = { key, modifiers, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), code: key.length === 1 && key !== "/" ? `Key${key.toUpperCase()}` : key };
  await p.cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(key.length === 1 && !modifiers ? { text: key } : key === "Enter" ? { text: "\r" } : {}) });
  await p.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base }); await sleep(200);
};
const text = (p: Page, sel = "body") => p.eval<string>(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ""`);
const focus = (p: Page) => p.eval<string>(`(document.activeElement.getAttribute("aria-label") ?? document.activeElement.innerText ?? "") + "|" + document.activeElement.tagName`);
const titles = (p: Page) => p.eval<string[]>(`[...document.querySelectorAll(".ws-cards .ws-title, .ws-list .ws-title")].map((e) => e.textContent)`);
const path = (p: Page) => p.eval<string>("location.pathname + location.search");
const menuFor = (p: Page, title: string) => p.eval(`document.querySelector('[aria-label="Actions for ${title}"]').focus()`);

const srv = await startFixtureServer(".", 4461, { workspace: 30 }), chrome = await Chrome.launch();
try {
  const p = await stillPage(chrome, 1440, 900); await p.goto(`${srv.url}/app`, 500);
  check("30 presentations, grouped by date", (await titles(p)).length === 30 && (await p.eval("document.querySelectorAll('.ws-group').length")) === 3);
  check("no horizontal scroll", await p.eval("document.documentElement.scrollWidth <= innerWidth"));

  await press(p, "/"); check("/ goes to search", (await focus(p)).endsWith("INPUT"));
  await p.cmd("Input.insertText", { text: "SAO PAULO" }); await sleep(200);
  check("search ignores case and accents", (await titles(p)).includes("Customer Advisory Board, São Paulo"), await titles(p));
  check("search is in the address, and announced", (await path(p)).includes("q=SAO") && /\d+ presentations? found/.test(await text(p, "main [role=status]")), [await path(p), await text(p, "main [role=status]")]);
  await press(p, "Escape"); check("Esc clears the search", (await titles(p)).length === 30 && !(await path(p)).includes("q="));
  await press(p, "Escape"); await press(p, "v"); check("V switches to the list", await p.eval("!!document.querySelector('.ws-list')"));
  await p.goto(`${srv.url}/app`, 400); check("the view is remembered", await p.eval("!!document.querySelector('.ws-list')")); await press(p, "v");
  await p.eval(`(() => { const s = document.querySelector(".ws-tools select"); s.value = "people"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`); await sleep(150);
  check("sorting by people", (await titles(p))[0] === "Data & AI Town Hall", (await titles(p))[0]);

  await menuFor(p, "Q1 Engineering All-Hands"); await press(p, "Enter");
  check("the menu opens on its first item", (await focus(p)).startsWith("Present"), await focus(p));
  await press(p, "Escape"); check("Esc returns to the menu button", (await focus(p)).startsWith("Actions for Q1"), await focus(p));
  await press(p, "Enter"); await press(p, "End"); await press(p, "Enter"); await sleep(400);
  check("move to trash, then Undo is offered", !(await titles(p)).includes("Q1 Engineering All-Hands") && /moved to trash/.test(await text(p)) && /Undo/.test(await text(p)));
  check("focus lands on the heading", (await focus(p)).endsWith("H1"), await focus(p));
  await p.eval(`[...document.querySelectorAll("button")].find((b) => b.textContent === "Undo").click()`); await sleep(400);
  check("Undo brings it back", (await titles(p)).includes("Q1 Engineering All-Hands"));

  await p.eval(`[...document.querySelectorAll(".bb-sidenav a")].find((a) => a.textContent.startsWith("Trash")).click()`); await sleep(400);
  check("the trash has its own address", (await path(p)) === "/app/trash" && (await titles(p)).length === 3, await titles(p));
  check("no link leads into a trashed presentation", (await p.eval("document.querySelectorAll('main a').length")) === 0);
  await p.eval(`document.querySelector('[aria-label="Restore Sprint 41 Retrospective"]').click()`); await sleep(400);
  check("restoring empties its row", (await titles(p)).length === 2);
  await p.eval("history.back()"); await sleep(400); check("Back returns to the list, with the restored one", (await path(p)) === "/app" && (await titles(p)).includes("Sprint 41 Retrospective"), await path(p));

  await menuFor(p, "Sprint 41 Retrospective"); await press(p, "Enter");
  await p.eval(`[...document.querySelectorAll("[role=menuitem]")].find((e) => e.textContent.includes("Rename")).click()`); await sleep(300);
  await p.cmd("Input.insertText", { text: "Sprint 41, revisited" }); await press(p, "Enter"); await sleep(400);
  check("rename", (await titles(p)).includes("Sprint 41, revisited") && !(await p.eval("!!document.querySelector('dialog[open]')")));

  await menuFor(p, "Platform Security Workshop"); await press(p, "Enter");
  await p.eval(`[...document.querySelectorAll("[role=menuitem]")].find((e) => e.textContent.includes("Invite")).click()`); await sleep(400);
  const invite = await p.eval<string>("document.querySelector('dialog[open]').outerHTML");
  check("the invitation has the join link and no projector link", invite.includes("https://burburinho.app/ws4") && !invite.includes("/app/projector"), invite.slice(0, 200));
  await press(p, "n"); check("shortcuts rest while a dialog is open", (await path(p)) === "/app");
  await press(p, "Escape"); check("Esc closes the dialog", !(await p.eval("!!document.querySelector('dialog[open]')")));
  check("no projector link anywhere on the page", !(await p.eval<string>("document.documentElement.outerHTML")).includes("projector#"));

  await press(p, "k", 4); check("⌘K opens commands", await p.eval("!!document.querySelector('.bb-palette[open]')"));
  await p.cmd("Input.insertText", { text: "roadmap" }); await sleep(150); await press(p, "Enter"); await sleep(400);
  check("a command opens a presentation", /^\/app\/p\/ws\d+\/edit/.test(await path(p)), await path(p));

  // live, from another window
  await p.goto(`${srv.url}/app`, 400); check("no live strip without a session", !(await p.eval("!!document.querySelector('.ws-live')")));
  const ws = new WebSocket(srv.url.replace("http", "ws") + "/ws"); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.send(JSON.stringify({ t: "hello-presenter", presentationId: "ws1" })); await sleep(5600);
  check("a session shows up by itself", /Live now/.test(await text(p, ".ws-live")), await text(p, ".ws-live"));
  ws.close(); await sleep(5400); check("and leaves when it ends", !(await p.eval("!!document.querySelector('.ws-live')")));

  // failure
  await p.eval("window.fetch = () => Promise.reject(new TypeError('offline'))"); await sleep(5400);
  check("a lost server is said, and the list stays", /Not up to date/.test(await text(p)) && (await titles(p)).length === 31, (await titles(p)).length);
  await p.eval(`document.querySelector('[aria-label="New presentation"]').click()`); await sleep(300);
  check("a failed action is said", /did not work/.test(await text(p)));
  await p.goto(`${srv.url}/app`, 400); await press(p, "n"); await sleep(500); check("N creates and opens the editor", /^\/app\/p\/[\w-]+\/edit/.test(await path(p)), await path(p));
  await p.close();

  for (const w of [390, 360, 320]) {
    const n = await stillPage(chrome, w, 844, { mobile: true }); await n.goto(`${srv.url}/app?lang=pt`, 500);
    const row = await n.eval<{ t: string; l: number; r: number; y: number; h: number }[]>("[...document.querySelectorAll('.bb-sidenav a')].map((a) => { const b = a.getBoundingClientRect(); return { t: a.innerText.trim(), l: b.left, r: b.right, y: b.top, h: b.height }; })");
    check(`phone ${w}px, Portuguese: four whole section names in one row`, row.map((x) => x.t).join() === "Todas,Apresentadas,Rascunhos,Lixeira" && row.every((x) => x.l >= 0 && x.r <= w && x.h >= 44 && x.y === row[0].y), row);
    await n.close();
  }
  const m = await stillPage(chrome, 390, 844, { mobile: true }); await m.goto(`${srv.url}/app`, 500);
  const small = await m.eval<string[]>(`[...document.querySelectorAll(".ws a:not(.ws-title), .ws button, .ws select")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 32 || r.height < 32); }).map((e) => e.outerHTML.slice(0, 90))`);
  check("phone: no small touch targets", !small.length, small.slice(0, 4));
  const names = await m.eval<string[]>(`[...document.querySelectorAll("button, a, input, select")].filter((e) => !e.closest("[aria-hidden]") && !(e.getAttribute("aria-label") || e.innerText?.trim() || e.labels?.length)).map((e) => e.outerHTML.slice(0, 120))`);
  check("every control has a name", !names.length, names.slice(0, 4));
  await m.close();
} finally { await chrome.close(); await srv.stop(); }
console.log(failed ? `${failed} failed` : "all pass"); process.exit(failed ? 1 : 0);
