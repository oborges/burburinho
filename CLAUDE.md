# Burburinho: working rules

Open-source live audience interaction (polls, word clouds, Q&A, quizzes). Node + TypeScript (erasable syntax, run directly), React 19, Vite 8, native CSS, `ws`, `node:sqlite`, `qrcode`.

## Design governance

**`design/DESIGN.md` is the authority for anything visual or written in the interface.** Read it before creating or changing any UI, copy, chart, icon, colour, motion or layout. It links to BRAND, ACCESSIBILITY, MOTION, DATAVIZ, COMPONENTS and IMPLEMENTATION-PLAN.

- Use the design system in `design/system/`: tokens from `tokens/tokens.ts` (edit that, then run `node design/system/tokens/build.ts`; never hand-edit `tokens.css`/`tokens.json`), components from `components/index.ts`, styles in `components/system.css` (tokens only, `bb-` prefix).
- Need something new? Extend a component with a prop first; otherwise add a component, its showcase entry (`design/system/showcase/`) and a row in `design/COMPONENTS.md`.
- Migrate production screens only in the order and scope of `design/IMPLEMENTATION-PLAN.md`; steps marked **[backend: needs approval]** wait for explicit approval.
- Every UI string exists in English and Brazilian Portuguese, in a dictionary (`src/web/common/i18n*.ts`, `src/web/audience/strings.ts`, `design/system/components/chart-text.ts`); `translations.test.ts` fails on a missing, forgotten or hard-coded one. Portuguese terms: `design/reviews/phase6/step-10.md`. Test layouts with the longer Portuguese copy. After changing texts: `node design/tools/capture-portuguese.ts <dir>` shows every screen in Portuguese. The CSV stays in English.
- Stage (projector) changes are checked at 1280×720 and 1920×1080 (`showcase/?projector&still`). In production screens, also run `npx vite build`, then `node design/tools/check-stage.ts` (behaviour) and `AUDIT_ONLY=1 node design/tools/capture-stage.ts <dir>` (clipped, overlapping or too-small text in every slide type, theme and size).
- `Stage` is the only owner of a stage theme, its ratio and its size container: never nest one, never pass a theme to a slide or chart.
- Before finishing a UI change, run: `node design/system/tokens/build.ts --check`, `npm test` (every `src/**` and `design/system/**` test, including the rendered answer-row contrast test, which needs Google Chrome), `npx tsc -p design/prototypes/tsconfig.check.json`, and look at the result with and without reduced motion.

## Product integrity

- Never write interface copy that promises more than the code does: no "anonymous", "private", "saved offline" or "sent even if you close the page" unless the implementation guarantees it (ACCESSIBILITY.md §8).
- Speaker notes, hidden results and correct quiz answers must not reach screens the room can see. What each role receives is defined in `src/shared/protocol.ts` and built field by field in `src/server/projections.ts`: never spread a stored object into a message, and add new fields to the allowlist in `src/server/live.test.ts` on purpose. Projector UI changes: run `node design/tools/check-projector.ts`. Chart changes: also build the lab (`npx vite build --config design/system/vite.lab.config.ts`) and run `node design/tools/check-dataviz.ts`. Anything that changes text or space on the stage: run `node design/tools/check-type-floor.ts`; text may not fall below the floor without `data-tight` and the presenter's notice. Presenter, opening, join code or ending changes: run `node design/tools/check-presenter.ts` (the compact QR area may not pass 12% of the stage width). Workspace changes: run `node design/tools/check-workspace.ts`. Phone changes: run `node design/tools/check-phone.ts` (behaviour on a connection that fails, and every state in `phone-states.ts`) and `node design/tools/webkit.ts <dir>`; say "confirmed" only after the server's `ack`, and never change the slide or revision of a waiting answer (`src/web/audience/outbox.ts`). Phones load only their own strings (`audience/strings.ts`) and no `styles.css`. A vote is also shown as given only after the server's word, and a request says the wanted state, never "toggle" (`src/web/audience/votes.ts`). Connection, saving or reconnecting changes: run `node design/tools/check-reliability.ts`; never queue messages in `ws.ts`, and keep the sign of life (`beat`) on the WebSocket itself, for the presenter and the projector only. Editor changes: run `node design/tools/check-editor.ts`; every edit goes through `apply` in `Editor.tsx`, so results people already gave stay as they are (design/RESULTS-INTEGRITY.md). Results changes: run `node design/tools/check-results.ts`. Database or snapshot changes: run `node design/tools/check-migration.ts`; a past session is read only through `sessionDeck` (`src/server/session-deck.ts`), every answer with the slide version it was given to, and the CSV never changes its columns or rows. The projector link never appears in the invitation dialog. The opening and the closing screen are live states (`opening`, `ended`), never slides: while either is on, no role receives a slide. A room size drawn by a test is not a claim about capacity.
- Keep `respond` messages idempotent (client `id`, server dedupe) and resend unacked answers with the same `id`.
- Do not change API routes, the WebSocket protocol, stored presentation JSON or `ThemeId` values except additively and with approval.

## Visual anti-patterns (do not ship)

- Emoji used as interface icons; use `Icon` (emoji are fine as user content: reactions, avatars).
- A second accent colour, decorative cobalt, gradients, glass, glows, coloured or heavy shadows.
- One border-radius on everything; pills everywhere.
- All-caps labels, tracked eyebrows over headings, decorative `·`-joined meta strings.
- Display tracking tighter than −0.022em (the wordmark excepted); any tracking on body text.
- Pie charts, or a donut as a default (donut is a presenter's choice for multiple choice; a saved chart choice never changes); charts without printed numbers; colour as the only difference.
- Truncated answer labels on the stage; percentages that do not say what they are a share of, or shares of one whole that do not sum to 100.
- Spinners other than the three-dot murmur; skeletons that flash on fast loads.
- Load-in animations, staggered fade-ups, looping decoration; motion without reduced-motion handling.
- Light-on-dark QR codes, or a QR without the address and code beside it.
- Stock or generic illustrations; Burburinho illustrates with dots only.

## Operations

- Settings are read only in `src/server/config.ts`; a new one also goes in `.env.example` and, if containers need it, `compose.yaml`. No cloud provider's package or service may become necessary. Version 1.0 is SQLite and a local folder; `design/PORTABILITY.md` steps 2 to 6 wait until after it.
- Start, stop, storage or container changes: `src/server/operations.test.ts` and `node design/tools/check-container.ts` (needs Docker or Podman). It runs the backup and restore commands of `INSTALL.md` as written there.
- Never read, print or archive `.deploy-secrets`. Do not deploy, push or change any cloud resource unless the user asks in this conversation.
- After adding or updating a dependency or a font: `node design/tools/third-party-notices.ts` (a test fails otherwise). Backups, databases and credentials stay out of Git and of the image: `.gitignore`, and `.dockerignore` with its copy `.ceignore`.
- `npm run dev` serves the app on port 3000; the prototypes run with `design/prototypes` Vite config (port 4340) and the design system showcase with `design/system/vite.config.ts` (port 4341).
