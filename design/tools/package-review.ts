// Packs a step's review into one ZIP that opens without the repository: page, record, pictures, fonts and video.
// Every path is copied from an allowlist below; nothing else can enter. Then the folder is opened from a clean temporary
// place in Chrome: every link and picture must resolve inside it, and it may not ask the network for anything.
// Usage: node design/tools/package-review.ts [4|5|6|7|8|9|10] [out.zip=design/reviews/phase6/burburinho-step<n>-review.zip]     (default 10)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Chrome } from "./chrome.ts";

const D = resolve(import.meta.dirname, ".."), STEP = Number(process.argv[2] ?? 10), NAME = `burburinho-step${STEP}-review`, zip = resolve(process.argv[3] ?? join(D, `reviews/phase6/${NAME}.zip`));
const tmp = mkdtempSync(join(tmpdir(), "bb-pack-")), root = join(tmp, NAME); mkdirSync(root);
const put = (from: string, to: string) => cpSync(join(D, from), join(root, to), { recursive: true, filter: (f) => !f.endsWith(".DS_Store") });
const page = (edit: (html: string) => string) => { const html = edit(readFileSync(join(D, `reviews/phase6/step-${STEP}.html`), "utf8")); assert.ok(!html.includes("../"), "a path still points outside the package"); writeFileSync(join(root, `step-${STEP}.html`), html); };
put("system/assets/fonts", "assets/fonts");
if (STEP === 4) {
put("reviews/phase6/step-4-lab", "assets/lab"); put("reviews/phase6/step-4-perf.js", "assets/step-4-perf.js");
put("screenshots/phase6/step4/before", "images/before"); put("screenshots/phase6/step4/after", "images/after"); put("screenshots/phase6/step2/concept", "images/concept-d");
put("screenshots/phase6/step4/sheets", "contact-sheets"); put("screenshots/phase6/step4/video", "video");

page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("step-4-lab/", "assets/lab/").replaceAll('"step-4-perf.js"', '"assets/step-4-perf.js"').replaceAll("../../screenshots/phase6/step4/video/", "video/")
  .replace('S = "../../screenshots/phase6/"', 'S = "images/"').replaceAll("${S}step4/sheets/", "contact-sheets/").replaceAll("${S}step4/", "${S}").replaceAll("${S}step2/concept/", "${S}concept-d/"));
writeFileSync(join(root, "step-4.md"), readFileSync(join(D, "reviews/phase6/step-4.md"), "utf8").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
writeFileSync(join(root, "README.txt"), `Burburinho, step 4: data visualization and the stage
Visual review package

Open step-4.html in a current browser, from this folder. It needs no server and no internet connection.

step-4.html       Live demo, video, contact sheets, and before / Concept D / now for every slide type
step-4.md         What changed, readability, ranking rules, known limits, verification
contact-sheets/   Eight large PNG sheets
video/            The demonstration video (MP4, no sound)
images/before     Production before step 4
images/concept-d  The approved Concept D references
images/after      The current implementation
assets/           Fonts (SIL Open Font License, included) and the demo

All people, names, answers, join codes and addresses are synthetic.
Rooms of up to 5,000 people are a drawing test. They are not a claim about server capacity.
`);

} else if (STEP === 10) {
  put("system/tokens/tokens.css", "assets/tokens.css"); put("screenshots/phase6/step10/pt", "images/pt"); put("screenshots/phase6/step10/texts.js", "assets/texts.js");
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step10/texts.js", "assets/texts.js").replaceAll("../../screenshots/phase6/step10/", "images/"));
  cpSync(join(D, "RELEASE-CHECKLIST.md"), join(root, "release-checklist.md"));
  writeFileSync(join(root, "step-10.md"), readFileSync(join(D, "reviews/phase6/step-10.md"), "utf8").replaceAll("`design/RELEASE-CHECKLIST.md`", "`release-checklist.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 10: the Portuguese review
Review package

Open step-10.html in a current browser, from this folder. It needs no server and no internet connection.

step-10.html          Every screen in Portuguese with its texts beside it, terms to decide, what stays in English
step-10.md            What changed, what was tested and how, limits, verification
release-checklist.md  What a native reader, physical devices, a real room and a load test still have to settle
images/pt             The screens
assets/               Fonts (SIL Open Font License, included), colours and the texts

The review by a native speaker is open. This package is for doing it.
All people, names, answers, join codes and addresses are synthetic. Phone pictures are browser emulation.
`);

} else if (STEP === 9) {
  put("system/tokens/tokens.css", "assets/tokens.css"); for (const s of ["before", "after"]) put(`screenshots/phase6/step9/${s}`, `images/${s}`); put("screenshots/phase6/step9/video", "video");
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step9/video/", "video/").replaceAll("../../screenshots/phase6/step9/", "images/"));
  for (const [from, to] of [["RESULTS-INTEGRITY", "results-integrity"], ["RELEASE-CHECKLIST", "release-checklist"]]) cpSync(join(D, `${from}.md`), join(root, `${to}.md`));
  writeFileSync(join(root, "step-9.md"), readFileSync(join(D, "reviews/phase6/step-9.md"), "utf8").replaceAll("`design/RESULTS-INTEGRITY.md`", "`results-integrity.md`").replaceAll("`design/RELEASE-CHECKLIST.md`", "`release-checklist.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 9: reliability
Review package

Open step-9.html in a current browser, from this folder. It needs no server and no internet connection.

step-9.html           The corrected results, videos of failures and recoveries, screens, test evidence
step-9.md             What changed, what was tested and how, limits, verification
results-integrity.md  How answers, votes and past sessions keep their meaning
release-checklist.md  What only physical devices, a real room and a load test can settle
video/                Votes, the editor, the presenter with the projector (MP4, no sound)
images/               Before and now
assets/               Fonts (SIL Open Font License, included) and colours

All people, names, answers, join codes and addresses are synthetic. Phone pictures are browser emulation.
`);

} else if (STEP === 8) {
  put("system/tokens/tokens.css", "assets/tokens.css"); for (const s of ["before", "after", "editor"]) put(`screenshots/phase6/step8/${s}`, `images/${s}`); put("screenshots/phase6/step8/video", "video");
  for (const f of ["d-05-results@1440.png", "d-05-results-narrow@390x844.png"]) put(`screenshots/prototypes/${f}`, `images/concept-d/${f}`);
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step8/video/", "video/").replaceAll("../../screenshots/phase6/step8/", "images/").replaceAll("../../screenshots/prototypes/", "images/concept-d/"));
  cpSync(join(D, "RESULTS-INTEGRITY.md"), join(root, "results-integrity.md")); cpSync(join(D, "RELEASE-CHECKLIST.md"), join(root, "release-checklist.md"));
  writeFileSync(join(root, "step-8.md"), readFileSync(join(D, "reviews/phase6/step-8.md"), "utf8").replaceAll("`design/RESULTS-INTEGRITY.md`", "`results-integrity.md`").replaceAll("`design/RELEASE-CHECKLIST.md`", "`release-checklist.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 8: results
Visual review package

Open step-8.html in a current browser, from this folder. It needs no server and no internet connection.

step-8.html           Video, before / Concept D / now, every state, phone, editor dialogs
step-8.md             What changed, database tests, limits, verification
results-integrity.md  How sessions keep their slides, and what is still protected
release-checklist.md  What only physical devices, a real room and a load test can settle
video/                Results before and after an edit (MP4, no sound)
images/               Before, now, editor dialogs and the Concept D references
assets/               Fonts (SIL Open Font License, included) and colours

All people, names and answers are synthetic. Phone pictures are browser emulation.
`);

} else if (STEP === 7) {
  put("system/tokens/tokens.css", "assets/tokens.css"); for (const s of ["before", "after", "keyboard", "focus", "webkit", "sheets"]) put(`screenshots/phase6/step7/${s}`, `images/${s}`);
  put("screenshots/phase6/step7/video", "video");
  for (const f of readdirSync(join(D, "screenshots/prototypes")).filter((f) => f.startsWith("d-04"))) put(`screenshots/prototypes/${f}`, `images/concept-d/${f}`);
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step7/video/", "video/").replaceAll("../../screenshots/phase6/step7/", "images/").replaceAll("../../screenshots/prototypes/", "images/concept-d/"));
  cpSync(join(D, "RESULTS-INTEGRITY.md"), join(root, "results-integrity.md")); cpSync(join(D, "RELEASE-CHECKLIST.md"), join(root, "release-checklist.md"));
  writeFileSync(join(root, "step-7.md"), readFileSync(join(D, "reviews/phase6/step-7.md"), "utf8").replaceAll("`design/RESULTS-INTEGRITY.md`", "`results-integrity.md`").replaceAll("`design/RELEASE-CHECKLIST.md`", "`release-checklist.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 7: the participant's phone
Visual review package

Open step-7.html in a current browser, from this folder. It needs no server and no internet connection.

step-7.html           Videos, before / Concept D / now, every state, themes, widths, keyboard, focus
step-7.md             What changed, what was tested and how, limits, differences from Concept D
results-integrity.md  How answers are protected when a question changes
release-checklist.md  What only physical devices, a real room and a load test can settle
images/sheets         Contact sheets: every participant state on one picture for each theme, width and language
video/                Phone, projector and presenter together; sending; reconnecting (MP4, no sound)
images/before         The phone page before step 7
images/concept-d      The approved Concept D references
images/after          The current page, in Chrome with an emulated phone
images/keyboard       With the space of an on-screen keyboard taken away
images/focus          Keyboard focus
images/webkit         The current page in the WebKit of a Mac
assets/               Fonts (SIL Open Font License, included) and colours

All people, names, answers, join codes and addresses are synthetic.
No physical phone was used. Chrome pictures are emulation; WebKit pictures are the Mac's engine in a narrow window, not iOS.
`);

} else if (STEP === 6) {
  put("system/tokens/tokens.css", "assets/tokens.css"); for (const s of ["before", "after"]) put(`screenshots/phase6/step6/${s}`, `images/${s}`); put("screenshots/phase6/step6/video", "video");
  const html = readFileSync(join(D, "reviews/phase6/step-6.html"), "utf8");
  for (const f of readdirSync(join(D, "screenshots/prototypes")).filter((f) => html.includes(`"${f.replace(/\.png$/, "")}"`))) put(`screenshots/prototypes/${f}`, `images/concept-d/${f}`);
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step6/video/", "video/").replaceAll("../../screenshots/phase6/step6/", "images/").replaceAll("../../screenshots/prototypes/", "images/concept-d/"));
  cpSync(join(D, "RESULTS-INTEGRITY.md"), join(root, "results-integrity.md"));
  writeFileSync(join(root, "step-6.md"), readFileSync(join(D, "reviews/phase6/step-6.md"), "utf8").replaceAll("`design/RESULTS-INTEGRITY.md`", "`results-integrity.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 6: the presenter and the projector
Visual review package

Open step-6.html in a current browser, from this folder. It needs no server and no internet connection.

step-6.html           Video, before / Concept D / now, the opening, presenter and projector side by side
step-6.md             What changed, what was tested and how, limits, differences from Concept D
results-integrity.md  How results are protected, and the revised snapshot design for step 8
video/                One session with projector, presenter and phone together (MP4, no sound)
images/before         Before step 6
images/concept-d      The approved Concept D references
images/after          The current implementation
assets/               Fonts (SIL Open Font License, included) and colours

All people, names, answers, join codes and addresses are synthetic.
Every picture comes from desktop Chrome. No physical projector or phone was used.
Rooms of 500 and 5,000 people are a drawing test. They are not a claim about server capacity.
`);

} else {
  put("system/tokens/tokens.css", "assets/tokens.css"); for (const s of ["before", "after"]) put(`screenshots/phase6/step5/${s}`, `images/${s}`); put("screenshots/phase6/step5/video", "video");
  for (const f of readdirSync(join(D, "screenshots/prototypes")).filter((f) => f.startsWith("d-02"))) put(`screenshots/prototypes/${f}`, `images/concept-d/${f}`);
  page((h) => h.replaceAll("../../system/assets/fonts/", "assets/fonts/").replaceAll("../../system/tokens/", "assets/").replaceAll("../../screenshots/phase6/step5/video/", "video/").replaceAll("../../screenshots/phase6/step5/", "images/").replaceAll("../../screenshots/prototypes/", "images/concept-d/"));
  cpSync(join(D, "RESULTS-INTEGRITY.md"), join(root, "results-integrity.md"));
  writeFileSync(join(root, "step-5.md"), readFileSync(join(D, "reviews/phase6/step-5.md"), "utf8").replace("`design/RESULTS-INTEGRITY.md`", "`results-integrity.md`").replace(/## Try it[\s\S]*$/, "## About this copy\n\nThis document names source files and tools of the development repository. They are not in this package and are not needed to review it.\n"));
  writeFileSync(join(root, "README.txt"), `Burburinho, step 5: the editor
Visual review package

Open step-5.html in a current browser, from this folder. It needs no server and no internet connection.

step-5.html           Before / Concept D / now, the 14 slide types in every state, warnings and corrections, keyboard, video
step-5.md             What changed, limits, differences from Concept D, verification
results-integrity.md  How edits treat existing results, and the proposal that waits for approval
video/                From a new presentation to a running one (MP4, no sound)
images/before         The previous editor
images/concept-d      The approved Concept D editor
images/after          The current editor
assets/               Fonts (SIL Open Font License, included) and colours

All people, names, answers, join codes and addresses are synthetic.
`);
}

// ---- nothing private
const files: string[] = []; const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(relative(root, p)); } }; walk(root);
const kinds = new Set([".html", ".md", ".txt", ".js", ".css", ".png", ".webp", ".mp4", ".woff2"]);
for (const f of files) {
  assert.ok(kinds.has(extname(f)) || f.endsWith("OFL.txt"), `unexpected file ${f}`); assert.ok(!/(^|\/)\.|\.db|secret|env$/i.test(f), `private-looking file ${f}`);
  const raw = readFileSync(join(root, f)).toString("latin1"), text = [".html", ".md", ".txt", ".js", ".css"].includes(extname(f));
  for (const bad of [/\/Users\/[a-z]/, /\/private\/(tmp|var)/, /codeengine\.appdomain|cloud\.ibm\.com/, /-----BEGIN [A-Z ]*PRIVATE KEY/, ...(text ? [/ADMIN_PASSWORD\s*=\s*\S/, /@gmail\.com/, /(api[_-]?key|token|secret)["']?\s*[:=]\s*["'][\w-]{16,}/i] : [])]) assert.ok(!bad.test(raw), `${f} contains ${bad}`);
}

rmSync(zip, { force: true }); execFileSync("zip", ["-r", "-X", "-q", zip, NAME], { cwd: tmp });

// ---- open the ZIP somewhere else
const clean = mkdtempSync(join(tmpdir(), "bb-open-")); execFileSync("unzip", ["-q", zip, "-d", clean]);
const chrome = await Chrome.launch(), p = await chrome.page(), asked: string[] = [], failed: string[] = [], errors: string[] = []; const home = String(pathToFileURL(join(clean, NAME)));
await p.cmd("Network.enable"); await p.cmd("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); await p.viewport(1600, 1000);
chrome.on((m) => { if (m.method === "Network.requestWillBeSent") asked.push(m.params.request.url); if (m.method === "Network.loadingFailed" && !m.params.canceled) failed.push(m.params.errorText); if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.text); });
await p.goto(`${home}/step-${STEP}.html`, 1500);
const seen = new Set<string>(), collect = async () => { for (const u of await p.eval<string[]>(`(async () => { document.querySelectorAll("img").forEach((i) => (i.loading = "eager")); await Promise.all([...document.querySelectorAll("img[src]")].map((i) => i.decode().catch(() => {}))); const bad = [...document.querySelectorAll("img[src]")].filter((i) => !i.naturalWidth).map((i) => "BROKEN " + i.src); return [...document.querySelectorAll("img[src]")].map((i) => i.src).concat([...document.querySelectorAll("a[href]")].map((a) => a.href), bad); })()`)) seen.add(u); };
if (STEP === 5) for (const s of await p.eval<string[]>(`[...document.querySelectorAll('[data-set]')].map((b) => b.dataset.set)`)) { await p.eval(`document.querySelector('[data-set="${s}"]').click()`); await collect(); }
else if (STEP === 6) for (const size of ["1280", "1920"]) for (const theme of ["paper", "night"]) { for (const v of [size, theme]) await p.eval(`document.querySelector('[data-v="${v}"]').click()`); await collect(); }
else if (STEP === 7) for (const set of await p.eval<string[]>(`[...document.querySelectorAll("#set option")].map((o) => o.value)`)) { await p.eval(`(() => { const s = document.querySelector("#set"); s.value = "${set}"; s.onchange(); })()`); await collect(); }
else if (STEP >= 8) await collect();
else for (const size of ["1920x1080", "1280x720"]) for (const theme of ["paper", "night"]) for (const state of ["full", "empty"]) { for (const v of [size, theme, state]) await p.eval(`document.querySelector('[data-v="${v}"]').click()`); await collect(); }
for (const u of seen) { assert.ok(!u.startsWith("BROKEN"), u); const path = u.split("#")[0]; assert.ok(path.startsWith(home), `outside the package: ${u}`); assert.ok(existsSync(new URL(path)), `missing: ${u}`); }
const fonts = await p.eval<string[]>(`[...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family)`); assert.ok(fonts.length, "fonts did not load");
const video = STEP === 10 ? null : await p.eval<number>(`new Promise((r) => { const v = document.querySelector("video"); if (v.readyState) return r(v.duration); v.onloadedmetadata = () => r(v.duration); v.onerror = () => r(0); setTimeout(() => r(0), 5000); v.load(); })`); assert.ok(video === null || video > 20, "the video does not play");
if (STEP === 4) { await p.eval(`[...document.querySelectorAll(".lab-bar button")].find((b) => b.textContent.includes("Reveal")).click()`); await new Promise((r) => setTimeout(r, 2500)); assert.match(await p.eval(`document.querySelector("#lab .bb-choice").textContent`), /43/, "the demo reveals results"); }
assert.deepEqual(asked.filter((u) => !/^(file|data|blob):/.test(u)), [], "network requests"); assert.deepEqual(failed, []); assert.deepEqual(errors, []);
await chrome.close(); rmSync(clean, { recursive: true, force: true }); rmSync(tmp, { recursive: true, force: true });
console.log(`${zip}\n${files.length} files, ${(statSync(zip).size / 1e6).toFixed(1)} MB. Opened from a clean folder, offline: ${seen.size} links and pictures found, ${video === null ? "" : `video ${video.toFixed(0)} s, `}no network requests.`);
process.exit(0);
