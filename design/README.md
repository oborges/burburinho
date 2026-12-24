# Burburinho design workspace

Everything for the product design phase lives here. Nothing in this folder ships with the app.

| Folder | What goes in it |
|---|---|
| `references/` | Inspiration, moodboards, type and colour studies |
| `screenshots/baseline/` | The MVP as it looks before any redesign |
| `screenshots/prototypes/` | Captures of prototypes under review |
| `screenshots/final/` | Approved designs as built |
| `prototypes/` | Standalone HTML/CSS prototypes |
| `reviews/` | Critiques, usability notes and decisions |

## Local environment

The design server runs only on this machine (`127.0.0.1:4320`), without a presenter password, against a disposable SQLite database in `.design-env/`. It never touches a real installation.

- **Start:** the `burburinho-design` preview configuration, or from this folder:
  `HOST=127.0.0.1 PORT=4320 BURBURINHO_DB=.design-env/design.db BURBURINHO_ADMIN_PASSWORD= node src/server/index.ts`
- **Seed:** `node design/seed.ts` with the server running. It refuses any URL that is not localhost, and refuses to run if the database already has presentations.
- **Reset:** stop the server, `rm -rf .design-env`, start the server, seed again.

The seed creates the same data every time:

| Presentation | Theme | People | Covers |
|---|---|---|---|
| December all-hands | daylight | 38 | Text, bars, word cloud, scales, 100 points, open ended with votes, Q&A with upvotes |
| Intro to Statistics, lecture 7 | midnight | 27 | Quiz (choice, long options, typed answer), leaderboard, guess the number, ranking |
| Product discovery workshop | meadow | 14 | 2×2 grid, pin on image, ranking, donut |
| Sprint 42 retro | ember | 8 | Small audience: word cloud, open ended, 1–10 scales |
| Untitled presentation | daylight | 0 | Empty draft and empty states |

While presenting locally, the join box shows this Mac's network address. Phones can't reach it, because the design server only listens on this machine.

## Screenshots

Pictures come from the tools in `design/tools/`. They build their own synthetic database, so this server is not needed: `capture-workspace.ts`, `capture-editor.ts`, `capture-live.ts`, `capture-stage.ts`, `capture-phone.ts`, `capture-results.ts`, and `capture-portuguese.ts` for every screen. The script that took `design/screenshots/baseline/` for the first audit knew the screens from before phase 6; it was removed in step 11 and is in the git history.

## Art direction prototypes

Three concepts (A Editorial Playful, B Precision Studio, C Bold Collective), each with workspace, editor, live and phone screens, are in `design/prototypes/`. Start them with `npx vite --config design/prototypes/vite.config.ts` and open http://127.0.0.1:4340/ for the comparison page. Rationale and tradeoffs: [prototypes/README.md](prototypes/README.md). Screenshots: `design/screenshots/prototypes/`.
