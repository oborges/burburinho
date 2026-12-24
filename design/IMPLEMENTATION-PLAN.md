# Implementation plan: moving production to the Burburinho design system

Status: **all steps built; final release review open.** Steps 1, 2, 2b, 3 and 4 are done and approved (step 4 on 2026-12-19, with conditions carried into steps 5 and 6). Step 5 (editor) is approved. Step 6 (presenter and projector) is approved, with its additions to the live protocol. Step 7 (participant phone) is approved. Step 8 (results, with the session snapshots of RESULTS-INTEGRITY.md, part 3) is approved, with a correction: past answers are read with the words they were given to. Step 9 (reliability) is approved, with a correction: the presenter and the projector check the WebSocket itself. Step 10 (language) is technically approved with its terms decided; the complete native Portuguese review is open on the release checklist (`reviews/phase6/step-10.md`). Step 11 (cleanup) is built and waits for the final release review (`RELEASE-READINESS.md`). There are no further steps. Where the tables below describe production "today", they mean production as it was read before Phase 6 (2026-12-18) unless a row says otherwise. The production deployment and its secrets are untouched.

This plan was written by reading the production source (`src/`, 3,138 lines) against Concept D and the system in `design/system/`. It moves production screen by screen, each step shippable on its own, without migrating frameworks or changing API contracts, routes, saved presentations or themes.

## 0. Ground rules for Phase 6

1. **Stack stays**: React 19, TypeScript (erasable syntax, run by Node directly), Vite 8, native CSS, `qrcode`, `ws`, `node:sqlite`. No component framework, CSS framework, state library, animation library or i18n library.
2. **Contracts stay**: every `/api/*` route and payload, the `/ws` protocol (`ClientMsg`/`ServerMsg`), the routes (`/`, `/:slug`, `/app`, `/app/p/:id/edit|present|results`), the `Presentation`/`Slide` JSON in SQLite, `ThemeId` values, and join codes. Additions are allowed only where this plan marks **[backend: needs approval]**; nothing is removed or renamed.
3. **One screen per step**, behind no flag: old and new CSS coexist (`bb-` vs existing class names) until the last step deletes the old.
4. **Each step lands with** its tests (§7), a visual capture (§8), EN + PT strings, keyboard pass, reduced-motion pass.
5. **No copy claims beyond behaviour** (ACCESSIBILITY.md §8). Where the design depends on a backend change that is not approved, ship the honest variant shown in the showcase.

## 1. What production does today (preserve all of it)

| Area | Behaviour to preserve |
|---|---|
| Slide types | 14: `multiple_choice` (`chart: bars \| donut`, `multiple`, `showPercent`), `word_cloud`, `open_ended` (`multiple`, `voting`), `scales`, `ranking`, `qa` (`upvoting`), `guess_number`, `hundred_points`, `grid_2x2`, `pin_on_image` (uploads), `quiz_choice`, `quiz_text` (`timeLimit`, `scoring`), `leaderboard`, `text` |
| Editor | Autosave (400 ms debounce, PUT whole presentation), add slide by category, quiz slides auto-insert a leaderboard, drag to reorder, move up/down, duplicate, delete (not the last), theme select, notes per slide, image upload, share dialog, Present from the selected slide (`?slide=n`) |
| Presenter | Keys: → Space PageDown next · ← PageUp prev · Esc exit · F fullscreen · H results · C responding · I QR · N notes · ? help · 1–5/8/9 countdowns · 0 cancel · Enter Q&A answered. Quiz phases lobby → countdown → question → reveal via Next. Reactions float on the stage. Clear slide results. New session (keeps history, closes audience sockets with 4000). Open participant view. Responded/participants counter. |
| Audience | Join by code (`/api/join/:code`) or slug URL. `deviceId` in localStorage. Per-type inputs for all 14 types. Ack-based "Response sent ✓". Reactions bar. Quiz profile (name + emoji avatar) and standing. Q&A list with upvotes. "Waiting for the presenter…". |
| Live server | Presenter needs the admin cookie (or no password configured). Audience gets `publicSlide` (answers stripped), no `sessionId`, own responses, shared aggregate only for visible Q&A and voted open-ended. `respond` idempotent on `id`. 30 msg/s per socket. 150 ms broadcast coalescing. |
| Results | Sessions list, per-session results, tabs (summary, questions, participants), CSV export with participant names |
| Themes | `daylight`, `midnight`, `meadow`, `ember` stored on presentations |
| Login | Optional single admin password, HMAC cookie |

## 2. Gaps between the prototype and production

### 2a. Prototype-only: designed but production does not do it

Do **not** show these in production until they are built (they are out of scope for the visual migration unless approved as features):

| Prototype shows | Production reality | Plan |
|---|---|---|
| Separate projector window with a private console | **Done in step 2b**: `/app/projector`, a separately authorized, read-only screen. **Console done in step 6** | Done |
| "126 of 148 answered" and a response meter on phones | Audience state has no counts | **Done in step 7**; the counts have been in the message since step 2b |
| People can change their answer | Multiple choice is one-shot; server rejects a second answer | Not shown. Inspector omits the toggle. |
| Portuguese interface | Both languages on every screen since step 10. The native review is open | Step 10 (frontend only) |
| Natural-language setup sentence | Settings form only | Step 5 (frontend only; pure UI over the same config) |
| Shared with me, Templates, folders, accounts and avatars of colleagues | Single admin, no sharing, no templates | Not built and not shown. |
| Trash | `DELETE` already only sets `deleted_at`; nothing could restore it | Step 3: recoverable trash (decision 2). Moving to trash is undoable and keeps results. No permanent deletion, manual or automatic. |
| Duplicate presentation | No endpoint | Not shown (could be client-side GET + POST later; product decision) |
| PDF download, read-only results link | CSV only | Not shown |
| Command palette | None | Step 5 (frontend only, commands map to existing actions) |
| Dot charts | Bars, donut, cloud, etc. | Step 4 (frontend; widens the `chart` type, see §5) |
| Hidden results that no projector device receives | **Done in step 2b**: the projector gets counts and `results: null` while results are hidden. Only the presenter window receives them | — |
| 9 slide types | 14 | Step 4 designs the other 5 in the same language (DATAVIZ.md §3) |

### 2b. Production-only: production does it, Concept D did not show it

Must be designed in Phase 6 from system primitives (COMPONENTS.md ○ items): `guess_number`, `hundred_points`, `grid_2x2`, `pin_on_image`, `quiz_text` (stage + phone); quiz lobby and countdown phases; reactions (phone bar, stage float); stage countdown timer; quiz profile (name + emoji avatar); image upload field; session picker and CSV in results; login screen; keyboard shortcuts dialog; "Open participant view".

### 2c. Production defects the migration fixes (frontend only)

| Defect | Where | Fix in step |
|---|---|---|
| Notes placeholder says "only you see these" but N shows them on the projected screen | `Editor.tsx` | **Done in step 6**: notes render only in the presenter's window |
| `window.confirm` for destructive actions | Dashboard, Present | 3, 6: `ConfirmDialog` with counts |
| Emoji as UI icons (◐ ▶ 🙈 👁 📝 ⏱ ⧉ 🗑 ⬇ ⚠ ✓) | everywhere | 3–8: `Icon`, `Logo` |
| A `respond` sent while the socket is dying is lost; its promise never settles, so the input can stay busy | `ws.ts`, `Audience.tsx` | 9 |
| A failed save is shown as "⚠ Not saved" and only retried on the next edit | `Editor.tsx` | 9 |
| Theme picker label "Theme: Daylight" and stage colours below contrast targets in some themes | `theme.ts` | 2 |
| Dashboard empty copy "start engaging your audience" | `Dashboard.tsx` | 3 |

## 3. Requirements the design depends on

| # | Requirement | Today | Change | Where | Approval |
|---|---|---|---|---|---|
| R1 | Private notes | **Server part done (2b).** The projector message has no notes; the console shows them beside the stage, never on it (step 6) | Done | `Present.tsx` (step 6) | Approved |
| R2 | Hidden results | **Done (2b).** | `roomSeesResults` in `src/server/projections.ts` is the one rule | `projections.ts` | Approved |
| R3 | Pseudonymous, honest copy | Device id, optional name, names in CSV | Copy only (ACCESSIBILITY.md §8); export button says "Includes names people gave" | Audience, Results | no |
| R4 | Information separation | **Done (2b).** Three roles with three message types: presenter, projector, audience | Nothing left on the server | `protocol.ts`, `projections.ts` | Approved |
| R5 | Idempotent submissions | **Done in step 7** (`outbox.ts`). Server dedupes by `id` | Client keeps each unacked `respond` and resends it with the same `id` after reconnect | `ws.ts`, `Audience.tsx` | no |
| R6 | Reconnection | Backoff, hello resent, memory queue | Banner copy per state; console shows projector connection; optional sessionStorage of unacked answers (design first) | `ws.ts`, `Audience.tsx`, `Present.tsx` | no |
| R7 | Counts on phones | **Sent since 2b** (`counts`), not shown yet | **Done in step 7** | `Audience.tsx` | Approved |

## 4. File-by-file migration

Each step lists files in the order to change them. "New" files are added; the server changes of steps 6 and 7 were made in step 2b.

### Step 1 · Foundations (no visible change)

**Done 2026-12-18.** Record, captures and deviations: `design/reviews/phase6/step-1.md`.

| File | Change |
|---|---|
| `vite.config.ts` | Allow importing from `design/system` (resolve alias `@bb` → `design/system`); no new plugins |
| `index.html`, `app.html` | Favicon `favicon.svg`, `apple-touch-icon.png`, `site.webmanifest`, `theme-color`; `lang` attribute; preload the two latin woff2 files |
| `src/web/common/styles.css` | `@import` of `fonts.css`, `tokens.css`, `system.css` at the top; existing rules untouched |
| `Dockerfile` | Confirm `design/system/assets` ships in the build output (Vite copies imported assets; check fonts and brand files are hashed into `dist/assets`) |
| new `src/web/common/i18n.ts` | `t(key)` with EN/PT dictionaries, locale from `navigator.language` with `?lang=` override; no library |

### Step 2 · Themes and the Stage

**Done and approved.** Record, captures and deviations: `design/reviews/phase6/step-2.md`.

| File | Change |
|---|---|
| `src/web/common/theme.ts` | `themeVars` and the old colour values removed (one owner: `Stage`); `THEMES` is the picker list; `color()` returns stage tokens; add `stageFor(theme: ThemeId): StageId` (`daylight→paper`, `midnight→night`, `meadow→meadow`, `ember→ember`). Theme names shown as "Paper", "Night", "Meadow", "Ember". |
| `src/shared/types.ts` | **No change** to `ThemeId`. Stored values stay valid forever. |
| `src/web/common/SlideView.tsx` | Heading → `StageQuestion flow`. Creates no Stage and receives no theme; component name and props unchanged |
| `Editor.tsx`, `Present.tsx`, `Results.tsx` | Each renders exactly one `Stage` around the slide and its overlays (`fit="fill"` when presenting) |
| `Audience.tsx`, `audience.css` | Root carries `data-stage`; colours only, layout stays for step 7 |
| `design/fixtures/`, `design/tools/` | Deterministic capture data, frozen clock, stage audit and behaviour checks |

### Step 3 · Workspace (Dashboard, Login, Share)

**Done 2026-12-19 and approved.** Record: `design/reviews/phase6/step-3.md`. `Dashboard.tsx` became `Workspace.tsx`; the side menu also has Presented and Drafts, both from real sessions. After approval: section names that fit a phone down to 320px, and the Portuguese terms *painel do apresentador*, *telão*, *convidar participantes* and *QR Code*.

| File | Change |
|---|---|
| `src/web/app/Dashboard.tsx` | `TopBar` + `Logo`; `SideNav` with Presentations and Trash; cards with `SlideThumbnail` of slide 1 (real render), title, "9 slides · edited 2 minutes ago"; `Menu` (Present, Edit, Results, Share, Copy join link, Move to trash); Trash view with Restore (`deleted_at`, results kept, no permanent deletion). ~~`ConfirmDialog` for delete ("cannot be undone")~~ superseded by decision 2; `EmptyState`; `Skeleton` while loading |
| `src/web/app/Login.tsx` | `Logo`, `TextField type=password`, `Button`, error copy |
| `src/web/app/Share.tsx` | `Dialog` + `JoinCard variant="inline"`; keep `useJoinBase`, `fmtCode` (or re-export `formatCode`); `useQr` replaced by `QRCode` component (same `qrcode` dependency) |
| `src/web/app/app.css` | Remove dashboard/login/share rules once replaced |

### Step 4 · Stage visuals for all 14 types

**Done and approved 2026-12-19.** The visual direction is approved, and Collective Dots is part of the brand (BRAND.md). Conditions for step 5: readability checked in the editor, percentages that show what they are a share of, results that edits cannot change in silence. Conditions for step 6: see its acceptance criteria.

Record: `design/reviews/phase6/step-4.md`. The table is the plan as written. As built: one `ChoiceChart` draws dots, bars and donut, because they share the pool and the reveal; `CrowdField` is the pool for every other type; `SlideView` adapts aggregates itself, so `src/shared/slides.ts` changed only the default chart.

| File | Change |
|---|---|
| `src/web/common/SlideView.tsx` | Multiple choice draws the chart the slide asks for: `dots` → `DotChart`, `bars` → `BarChart`, `donut` → `DonutChart`. `Cloud` → `WordCloud`; `Scales` → `ScaleChart`; `Leaderboard` → `Leaderboard`; `Cards` → new `ResponseCards`; Q&A → new `QuestionList`; `Guess` → new `GuessStrip`; `Grid` → new `GridChart`; pin → new `PinChart`; `Quiz` → `DotChart` with `highlight` after the reveal; hidden → `DotPool`, which receives a total and nothing else. The projector already receives no results while they are hidden (step 2b) |
| `src/shared/slides.ts` | Pure helpers only: `toCounts(slide, aggregate)` adapters per type for the chart components. **No change** to aggregate shapes, validation or scoring. |
| new `design/system/components/dataviz-*.tsx` | `ResponseCards`, `QuestionList`, `GuessStrip`, `GridChart`, `PinChart` + showcase entries |
| `src/web/common/styles.css` | Remove `.sv-*` rules as each type moves |

### Step 5 · Editor

**Done and approved 2026-12-19.** Record: `reviews/phase6/step-5.md`; gallery: `reviews/phase6/step-5.html`.

| File | What it does |
|---|---|
| `src/web/app/Editor.tsx` | The desk: top bar, slide list, keys, palette, dialogs. Every edit goes through `apply` |
| `src/web/app/editor/settings.ts` | All settings of the 14 types, once. Sentence, panel and palette are generated from it |
| `src/web/app/editor/Canvas.tsx`, `Inspector.tsx`, `PhonePreview.tsx` | The stage with text fields over it; the panel; the participant page in a frame |
| `src/web/app/editor/readability.tsx`, `samples.ts` | The readability check and the sample answers it draws |
| `src/web/app/editor/deck.ts` | Autosave, retry, and the check for answers before a structural change is stored |
| `src/shared/editing.ts` | Which changes rewrite past results; what a slide still needs |
| `design/tools/check-editor.ts`, `capture-editor.ts`, `record-authoring.ts` | Behaviour check, pictures, video |

The server protection (proposal A) was approved and built before step 6. Session snapshots (proposal B) were approved and built in step 8: RESULTS-INTEGRITY.md, part 3.

### Step 6 · Presenter console (the projector was done in step 2b)

**Built 2026-12-19, waiting for visual review.** Record: `reviews/phase6/step-6.md`; gallery: `reviews/phase6/step-6.html`. Criteria 1 to 4 below are met and checked by `design/tools/check-presenter.ts`. **Criterion 5 is open: nothing was tested with a physical projector or phone.** The tables below are the plan as written; as built, `Present.tsx` is the console, `RoomStage.tsx` the stage every window shares, and the opening, the ending and the large join code are live states of the server.

**Mandatory acceptance criteria (set with the approval of step 4).** Step 6 is not done until every one is met and shown in its review:

1. **The opening experience of Concept D is back**: the gathering crowd, the join details, the participant count and the QR code on one slide. Reference: `design/screenshots/prototypes/d-03-slide-1-waiting-room@1920x1080.png`.
2. **The opening is distinct from an ordinary text slide.** A text slide never turns into it by itself, and it is never drawn as a text slide with a QR card.
3. **During normal voting the compact QR area takes no more than 12% of the stage width.** Measured, in every theme, at 1280×720 and 1920×1080.
4. **The presenter can enlarge the join details for a moment** and put them back, without changing the slide or the votes.
5. **The QR code is scanned and the slide is read in real projection conditions before release**: a physical projector or large display, several phones, from the back of a room, on Paper and Night. A simulation does not meet this criterion.

**The compact QR has a space budget.** The card takes 24% of the slide today. Ten answers, rankings or 100-points items of about sixty characters hold the 24px floor in both languages when it takes **12% or less** (`design/tools/measure-qr-space.ts`, table in `reviews/phase6/step-4.md`). It must still follow the QR rules of DESIGN.md: dark on light, quiet zone, address and code beside it.

6a (frontend only, can ship alone):

| File | Change |
|---|---|
| `src/web/app/Present.tsx` | Dock = `Toolbar tone="dark"` with `ToolbarButton`s and `Kbd` hints for every existing key; `ShortcutsDialog`; `Countdown`; `ReactionsLayer`; `JoinCard` corner/panel (I and new J alias); `LiveStatus` for socket status; `Menu` for session tools; `ConfirmDialog` for clear and new session; notes drawer warns "Visible on this screen" |

6b, the projector role: **done as step 2b** (`reviews/phase6/step-2b.md`). `src/server/projections.ts` builds one message per role; the projector opens at `/app/projector` with a signed link, and the counts phones need (R7) are already sent. What is left of 6b is presenter UI:

| File | Change |
|---|---|
| `src/web/app/Present.tsx` | Becomes the console: `ConsoleStats`, `SpeakerNotes`, and a stage preview that shows the presenter the results even while they are hidden from the room |

### Step 7 · Audience phone

**Built and approved 2026-12-19.** Record: `design/reviews/phase6/step-7.md`. The table below was the plan. What differs: the profile is a screen, not a dialog; the answers on their way (planned for step 9) came with it, because honest "sent" states need them; `styles.css` is no longer loaded by phones; built scripts and styles are served compressed.

Decided on 2026-12-19: confirmed answers cannot be changed in version 1.0; the first answer stays. Upvotes confirmed by the server are approved and belong to step 9.

| File | Change |
|---|---|
| `src/web/audience/Audience.tsx` | Shell: header with symbol, title and position; `ConnectionBanner`; `Choice` → `AnswerOptions` (single / multiple with `max`) + `SubmitBar`; `Thanks` → `ConfirmationCrowd` (without counts until approved); `TextEntry` → `TextField`/`TextArea` + `Chip`s; scales, ranking, guess, points, grid, pin, Q&A, quiz inputs rebuilt on primitives with the same payloads; `QuizTimer`; `Profile` → `Dialog` with `TextField` (name optional) and avatar choice; `Reactions` bar; footer copy "Your name is optional." |
| `src/web/audience/main.tsx` | Join screen: `CodeInput`, `Logo`, error states with `ErrorState` |
| `src/web/audience/audience.css` | Removed at the end of the step |
| `src/shared/types.ts`, `src/server/live.ts` | Nothing: `counts` has been in the message since step 2b |

### Step 8 · Results

**Built 2026-12-19, waiting for visual review.** Record: `design/reviews/phase6/step-8.md`. Built with it: session snapshots (RESULTS-INTEGRITY.md, part 3). The table was the plan; the export button reads "Download CSV" with "Includes the names people gave" under it.

| File | Change |
|---|---|
| `src/web/app/Results.tsx` | `TopBar`, session `Select`, `Tabs` (Summary, Questions, Participants), `Stat` → `ConsoleStats`-style tiles, per-question `Stage` with the same charts as step 4, participants table with `bb-table`; Export button labelled "Download CSV (includes names people gave)" |

### Step 9 · Reliability

**Approved on 2026-12-19 for this step, and built: upvotes confirmed by the server.** After a reconnection the phone takes its upvotes from the server, not from the tab. Sending the same operation again must never reverse a vote that was already accepted: the message says the wanted state, not "toggle". Additive protocol change.

| File | Change |
|---|---|
| `src/web/common/ws.ts` | Expose `status` as `connecting \| open \| reconnecting \| offline` (offline after `navigator.onLine === false`); keep backoff; add `onReopen` callback. **Done in step 9.** No `onReopen`: the first state message after connecting does that job. `open` now means that the server answered. The memory queue is gone |
| `src/web/audience/Audience.tsx` | `pending` map keeps the original `ClientMsg` per id; on reopen, resend every unacked `respond` with its original `id` (server already treats it as a retry); input shows "Sending…" until ack; on error ack shows the server message. **Done in step 7** |
| `src/web/app/Editor.tsx` | Failed PUT retries with backoff (1, 2, 4, 8 s) while the tab is open; `SaveStatus` copy updated **in the same change** to "Not saved. Retrying…"; unload warning while unsaved. **Done in step 9**; the warning existed since step 5 |

### Step 10 · Language

**Mandatory (set with the approval of step 5): a native Brazilian Portuguese editorial review.** A person who writes in Brazilian Portuguese reads every string in its screen, not in a list. They rewrite what is a literal translation of an English interface pattern ("Mudar uma cópia", "Configuração em palavras", "Mostrar o slide com") into what a Brazilian product would say. Automated checks and machine review do not meet this criterion.

**Built on 2026-12-20; the native review is open.** Record: `design/reviews/phase6/step-10.md`. The package for it (`step-10.html`) puts every text beside its screen. Dates use `Intl.DateTimeFormat` and plurals are `.one` for exactly 1 and `.other` for the rest, because `Intl.PluralRules` says "0 ponto" in Portuguese.

| File | Change |
|---|---|
| all `src/web/**` | Strings through `t()`; PT dictionary from the prototype's `content.ts`; numbers with `Intl.NumberFormat`; dates with `Intl.RelativeTimeFormat` |
| `src/shared/slides.ts` | Slide type labels become keys (server CSV keeps English labels; changing the CSV is out of scope) |

### Step 11 · Cleanup

Delete `src/web/common/styles.css` legacy rules, `app.css`, `audience.css`, `theme.ts` palette values (keep `stageFor`), any `.btn`/`.input`/`.modal` classes. Search for remaining emoji in UI strings.

**Built on 2026-12-20.** Record, with what was removed and why: `design/RELEASE-READINESS.md`. The type check now refuses unused imports, variables and parameters.

## 5. Data and compatibility decisions

| Topic | Decision |
|---|---|
| Themes | Stored `ThemeId` values unchanged. Rendering maps them to stages. New presentations default to `daylight` (= Paper) as today. |
| Chart type | Add `"dots"` to `multiple_choice.chart` (`"dots" \| "bars" \| "donut"`), a type widening only: the server stores the config as it is. **A saved chart choice never changes**: `bars` stays bars, `donut` stays a donut with its figures and percentages, and a slide saved without a value keeps drawing bars, as before. Only slides created from step 4 on start as `dots` (decision 3). The editor offers all three. |
| Saved presentations | No migration script. Every stored config renders. New optional fields get defaults at read time. |
| Answer limit | Production allows up to **10** answers for multiple choice (6 for quiz, 8 statements for scales). The stage has six answer colours; answers 7–10 reuse colours 1–4 and are told apart by their letters G–J, which are always printed. Above 6 answers the editor suggests bars. Nothing that production accepts today is refused. |
| Join code display | `4821 7305` everywhere (production already uses `fmtCode`). |

## 6. Regression risks

| Risk | Impact | Mitigation |
|---|---|---|
| Presenter keyboard shortcuts lost or changed in the new dock | Presenters mid-talk | Test every key (§7); keep handler logic, change only rendering |
| `SlideView` used by editor, presenter and results; changing it breaks all three | High | Keep its props; migrate type by type with captures of each |
| Quiz flow (lobby → countdown → question → reveal, leaderboard insertion, scoring) | Scores wrong or stuck | No change to server logic; integration test of a full quiz |
| Hidden results leaking through the new pool layout (positions or colours by answer) | Privacy | Pool places dots by arrival only; unit test on `DotChart` pool positions independent of answer |
| Notes visible on the projector | Privacy | Covered since 2b by `src/server/live.test.ts`: the projector never receives `notes` |
| Duplicate responses on reconnect resend | Inflated results | Rely on existing server dedupe; test resend with same id gives one record |
| CSS collisions between old classes and `bb-` | Visual breakage | Prefixing; old CSS deleted per screen; captures |
| Fonts missing from the Docker image | Fallback fonts on stage | The server `MIME` map already serves `.woff2`; step 1 verifies the hashed font files are in `dist/assets` in the image |
| Large rooms (5,000) performance of 200 absolutely positioned dots + transitions | Jank on projector laptops | Dots are capped at 200; transitions on `translate` only; measure on a mid laptop |
| Long Portuguese labels | Overflow on stage | Dense layout + captures with PT long copy |
| Thumbnails rendering full slides in the rail (14 types × N slides) | Editor slowness | `content-visibility: auto`, no charts with live data in thumbnails |
| Copy drifting into false promises | Trust | Review checklist item; ACCESSIBILITY.md §8 table |

## 7. Automated tests

Runner: Node's built-in `node --test` (no new dependency), TypeScript run directly.

| Test file | Covers |
|---|---|
| `design/system/components/dots.test.ts` (exists, 4 tests) | Unit choice, largest-remainder sums to 100, no rounded-up zeros, partial dots, prefix-stable plan |
| `design/system/tokens/build.ts --check` (exists) | Contrast pairs, generated files fresh |
| new `src/shared/settings.test.ts` | Every `SETTINGS` entry: `write(read(slide))` is identity; sentence and inspector list the same options; no setting for unsupported behaviour |
| new `src/shared/theme.test.ts` | Every `ThemeId` maps to a stage; unknown values fall back to paper |
| new `src/server/live.test.ts` | Starts the server on a random port with an in-memory DB and drives `ws`: audience never receives `notes`, `correctId`, `sessionId`; respond with the same id twice → one record and two ok acks; rate limit; `new-session` closes audience with 4000; (6b) projector receives no `notes` and `aggregate: null` while hidden; (7) audience counts equal presenter counts |
| `design/tools/check-reliability.ts`, `check-phone.ts` (instead of `ws.test.ts`) | The reconnection itself, in a browser, on connections and servers that really fail |
| new `src/web/audience/answer.test.ts` | Pure reducers for choice selection: single replaces, multiple toggles, limit refuses |
| `src/shared/slides.test.ts` (exists) | Extend with `toCounts` adapters for each type |
| Type check `tsc --noEmit` and `design/prototypes/tsconfig.check.json` | Whole tree |

CI order: typecheck → unit tests → token check → build → visual capture (§8).

## 8. Visual regression strategy

**Since step 2**, use the deterministic tools: `design/tools/capture-stage.ts` (captures plus a text audit for clipping, overlap and type size), `design/tools/check-stage.ts` (behaviour), `design/tools/capture-concept.ts` (references) and `design/tools/pngdiff.ts`. They run a production build on the fixed data in `design/fixtures/` with a frozen clock; production code and its random ids are untouched.

Tooling: `design/tools/chrome.ts` (first `design/capture.ts`, removed in step 11) drives headless Chrome over the DevTools protocol (no new dependency). Extend it rather than adding Playwright.

1. **Baselines**: capture production screens before each step (`npm run dev` with `design/seed.ts` data) and the matching showcase/prototype states. Store PNGs under `design/screenshots/phase6/<step>/` (git LFS not needed; PNGs are small).
2. **Matrix** per changed screen: desktop 1440×900 · laptop 1280×800 · phone 390×844 · projector 1280×720 and 1920×1080 · Paper and Night · EN and PT · reduced motion for animated states. Use `?still` (animations off) for determinism; seed data is fixed; dates mocked through the seed.
3. **Stage fixtures**: `showcase/?projector&still&stage=…&n=…&long` for every chart mode and room size 10, 148, 1,000, 5,000.
4. **Comparison**: pixel diff in `capture.ts` (decode PNG with `zlib`, compare RGBA with a 0.1% tolerance), writing a diff image and an HTML report with before/after/diff side by side. Fail CI above tolerance; a human approves new baselines by committing them.
5. **Accessibility snapshots**: for each capture also save the accessibility tree (CDP `Accessibility.getFullAXTree`) as text, so role/name regressions show up in review diffs.

## 9. Order, size and review points

| Step | Size | Depends on | Review point |
|---|---|---|---|
| 1 Foundations | S | — | Fonts load in Docker build |
| 2 Themes + Stage | S | 1 | Old presentations in all four themes |
| 3 Workspace | M | 1 | Delete flow, empty state |
| 4 Stage visuals | L | 2 | Every type at 1280×720 and 1920×1080 |
| 5 Editor | L | 3, 4 | Sentence ↔ inspector parity |
| 6a Console UI | M | 4 | Every shortcut |
| 6b Projector role | M | **Done as step 2b (2026-12-19)** | `src/server/live.test.ts`; record in `reviews/phase6/step-2b.md` |
| 7 Phone | L | 4 (+ approval for counts) | VoiceOver on iOS |
| 8 Results | M | 4 | CSV unchanged byte for byte |
| 9 Reliability | M | 7 | Kill network mid-answer |
| 10 Language | M | 3–8 | PT long-copy captures |
| 11 Cleanup | S | all | No legacy classes, no UI emoji |

**Order change (2026-12-18):** projector isolation (6b, server roles and tests) runs right after step 2 is approved, before step 3. Its console UI still arrives with 6a.

Steps 3, 4 and 9 can run in parallel after that. Each step is one PR with captures attached.

## 10. Decisions (resolved 2026-12-18)

1. **Both backend changes approved.** The projector gets a separately authorized, read-only role; notes, hidden results and unrevealed quiz answers are removed in server-side serialization, never by the client. Audience clients may receive aggregate participant and response counts, never identities or hidden distributions. Automated isolation tests cover presenter, projector and audience connections. Projector privacy is prioritized early.
2. **Trash.** Reuse `deleted_at` (verify first): move to trash, restore, keep results, no public access while deleted, explicit confirmation for permanent deletion, configurable 30-day retention. No automatic permanent deletion of existing data during the migration.
3. **Dots by default** for new multiple-choice slides. Saved presentations keep their chart; bars stay as the precise alternative; exact numbers always printed; adaptive aggregation for large rooms.
4. **Pending answers survive reload** in `sessionStorage`, keyed by session, slide, participant and voting round, with the original submission id. Acknowledged, expired and invalid entries are cleared; never replayed into another session or round; quiz deadlines respected; no success state before the server's ack.

Security work set aside for a pre-release phase is in `SECURITY-BACKLOG.md`.

The 5,000-person stage is a rendering test only. No claim of 5,000 concurrent users without separate load testing.

<details><summary>Original questions</summary>

1. Approve the additive backend changes: **6b** projector role (R1, R2, R4) and **7** audience counts (R7). Each can be approved separately; the frontend ships honest variants without them. (The `"dots"` chart value needs no backend change, §5.)
2. Keep hard delete, or add a trash (backend feature)?
3. Default chart for new multiple-choice slides: dots (recommended) or bars.
4. Whether pending answers should survive a page reload (sessionStorage), which would change the reconnect copy.

</details>
