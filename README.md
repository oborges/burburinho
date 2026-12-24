# Burburinho

Open-source quizzes and live audience interaction. You present, people answer on their phones, and the room sees the result: quizzes with points and a leaderboard, polls, word clouds, open questions, scales, ranking, Q&A and more.
Participants join with a link, QR code or 8-digit code. No account or app needed. The interface is in English and Brazilian Portuguese.

**Fast start:** put it on AWS, Azure, Google Cloud or IBM Cloud and run your first quiz → **[English](docs/fast-start.md)** | **[Português](docs/inicio-rapido.md)**

![The projector with a quiz result](docs/images/projector.png)

> **Status:** 1.0.0-rc.2, a release candidate. Still open before 1.0: a review of the Portuguese by a native speaker, tests with screen readers, and a measurement of how many people one server can take ([checklist](design/RELEASE-CHECKLIST.md)).

> Clean-room project: built from a written description of behaviour. It contains no code, assets or copy from any existing audience interaction product.

## Run it

Requires Node.js 23.6+ (uses built-in TypeScript type stripping and `node:sqlite`).

```bash
npm install
npm run dev          # http://localhost:3000/app  (presenter)  ·  http://localhost:3000 (participants)
```

Production:

```bash
npm run build && npm start
```

With Docker or Podman, on any computer or cloud:

```bash
cp .env.example .env      # then set BURBURINHO_ADMIN_PASSWORD
docker compose up -d
```

Installation, data, backup, restore and updates: **[INSTALL.md](INSTALL.md)**. Every setting: [.env.example](.env.example).

Without a presenter password, only a browser at `localhost` on the computer running the server can present, and from a container nobody can. Participants can join from anywhere.

## What it does

- **Editor:** slide list (drag to reorder), live preview, per-type settings, 10 themes, speaker notes, autosave.
- **Slide types:** multiple choice (bars/donut), word cloud, open ended (+ upvotes), scales, ranking, guess the number, 100 points, 2×2 grid, pin on image, Q&A, quiz (select / type answer), leaderboard, text. A new presentation starts with a quiz.
- **Presenting:** QR + code join card, live "N of M responded", hide results, close responding, countdown timer, floating reactions, clear slide, new session, keyboard shortcuts (`?`).
- **Audience:** mobile-first, follows the presenter, one tap answers a single choice, an answer sent twice counts once, reactions, quiz lobby with avatar + name, time-decay scoring (1000 → 500), personal rank.
- **Results:** session history, summary stats, per-question charts, participant matrix, CSV export.

![The editor with a quiz question, its answers and the themes](docs/images/editor.png)

## Presenter, projector, phones

Each connection has one role, and the server builds a separate message for each (`src/server/projections.ts`):

- **Presenter** (`/app/p/…/present`, needs the login): notes, the whole deck, results even when hidden.
- **Projector** (`/app/projector`, opened with **Open projector** or a copied link): the current slide as the room may see it. Read-only. A link works for 24 hours, for one presentation, without the login. Anyone who has the link can watch until it expires.
- **Phones**: what is needed to answer, plus counts. Points and correctness arrive only at the reveal.

Put the projector window on the big screen and keep the presenter window to yourself: sharing or mirroring the presenter window shows whatever is in it.

## Architecture

```
src/shared/   slide-type registry (defaults, validation, aggregation, scoring), types, WS protocol
src/server/   node:http + ws, SQLite (node:sqlite), in-memory live rooms, one projection per role
src/web/      React apps: app/ (presenter, /app) and audience/ (/), shared SlideView renderer
```

To add a slide type, add an entry to `SLIDES` in `src/shared/slides.ts` (defaults, `validate`, `aggregate`). Then add its settings in `Editor.tsx`, its renderer in `SlideView.tsx` and its input in `Audience.tsx`.

## Simulated audience

For demos and testing, `node scripts/simulate.ts <code-or-slug> [participants=20] [baseUrl=http://localhost:3000]` connects bots that follow the presenter and answer every interactive slide.

Uploaded images (pin on image) are stored next to the database in `uploads/`, or in `STORAGE_PATH` (5 MB max; PNG, JPEG, GIF, WebP). Slides may only reference uploaded images, so participants' browsers never contact outside hosts.

## Not yet built

User accounts and workspaces (one password for everybody who presents), collaboration, self-paced survey mode, import of PPTX/PDF, AI features, custom themes, Q&A moderation, horizontal scaling (Redis pub/sub).

## Tests

```bash
npm test        # logic, server and design system; one test needs Google Chrome
npm run typecheck
```

## Licence

Burburinho is free software under the [GNU Affero General Public License](LICENSE), version 3 or later. If you change it and let people use it over a network, offer those people your changed source code (section 13).

The fonts and packages it contains have their own licences: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
