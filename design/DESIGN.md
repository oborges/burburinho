# Burburinho design system

This is the governing document for how Burburinho looks, moves and speaks. Concept D ("Burburinho", `design/prototypes/concept-d/`) is the approved visual reference; this system is that concept made reusable, with the Phase 5 refinements applied. When this file and a prototype disagree, this file wins. When this file and the running product disagree about what the product *does*, the product wins and this file is wrong. Fix it.

| Read next | For |
|---|---|
| [BRAND.md](BRAND.md) | Logo, symbol, icons, voice, naming |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | Contrast, keyboard, screen readers, projector legibility, privacy wording |
| [MOTION.md](MOTION.md) | Durations, easing, the vote arrival, reduced motion |
| [DATAVIZ.md](DATAVIZ.md) | The dot model, charts per slide type, numbers and rounding |
| [PRODUCT-BACKLOG.md](PRODUCT-BACKLOG.md) | Ideas recorded for later, not in scope |
| [COMPONENTS.md](COMPONENTS.md) | Every component, its props, states and rules |
| [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) | How production moves to this system, file by file |

Source of truth in code:

```
design/system/
  tokens/tokens.ts        every design decision as data (edit this, never tokens.css)
  tokens/build.ts         writes tokens.css + tokens.json, checks 113 contrast pairs (--check fails CI)
  components/*.tsx        React components, class prefix bb-
  components/system.css   component styles, tokens only (no raw colours)
  components/dots.ts      the dot model: unit, rounding, layout (unit-tested)
  assets/fonts/           Bricolage Grotesque + DM Sans, variable woff2, OFL licences
  assets/brand/           logo, symbol, favicon, app icons, manifest, generators
  showcase/               the living reference: npm run (see below)
```

Run the showcase: `npx vite --config design/system/vite.config.ts` (port 4341), or the `burburinho-system` launch entry. Add `?lang=pt`, `?stage=night`, `?motion=reduce`, `?still`, or `?projector&n=5000&long` for a full-screen slide.

## 1. What Burburinho is, visually

A room becomes a chart. Every person who joins is a dot; every answer moves a dot; the result is the crowd itself, counted. Everything else in the interface is quiet so that this one thing can be loud.

Three settings, three temperatures:

| Setting | Who | Character |
|---|---|---|
| **Workspace and editor** | The presenter, at a desk, before the talk | Calm, warm paper, dense but unhurried. Canvas first: the slide is the biggest thing on screen. |
| **Stage and console** | The room, at 5–30 metres; the presenter, at arm's length | Stage: huge, legible, one idea. Console: dark, compact, operational. |
| **Phone** | One participant, one thumb, 20 seconds | One decision per screen, big targets, immediate and personal confirmation. |

## 2. Principles

1. **The crowd is the chart.** Results are drawn as people (dots) whenever counts are small enough to be honest about it, and always with the exact number printed. See DATAVIZ.md.
2. **One loud thing per screen.** Cobalt and motion are spent on the single element that matters now: the result, the primary action, your own dot. Everything else is ink on paper.
3. **Canvas first, settings second.** The editor shows the slide as the room will see it. Settings live beside it in two equivalent forms, a sentence and an inspector, driven by one definition (§7).
4. **The presenter is never surprised.** Hidden results stay hidden, private notes stay private, the console says what the room sees. State is always visible.
5. **Say only what is true.** Copy describes what the product actually does today. No privacy promise, delivery promise or offline promise that the implementation cannot keep (ACCESSIBILITY.md §8).
6. **Bilingual by construction.** Every string exists in English and Brazilian Portuguese; layouts are tested with the longer Portuguese copy.
7. **Readable from the back row.** Stage type is sized in container units and checked at 1280×720 and 1920×1080 (§5).

## 3. Colour

All values live in `tokens.ts`. Components use semantic names only.

**Application** (workspace, editor, console chrome, phone):

| Role | Token | Value | Use |
|---|---|---|---|
| Page | `--color-bg` | paper 100 `#F3F1EC` | Warm paper, never pure white |
| Surface | `--color-surface` | paper 50 `#FCFBF8` | Cards, inputs, dialogs |
| Subtle | `--color-bg-subtle` | paper 200 `#EAE6DE` | Hover, tracks, toolbars |
| Text | `--color-text` | ink 900 `#15171F` | Body and headings |
| Secondary | `--color-text-secondary` | ink 600 | Hints, meta (6.2:1) |
| Tertiary | `--color-text-tertiary` | ink 500 | Least important, still ≥ 4.5:1 |
| Accent | `--color-accent` | cobalt 500 `#1F44D6` | Primary action, selection, focus, "you" |
| Live | `--color-live` | green 600 | Live session only |
| Dock | `--color-dock` | ink 900 | Presenter console and dock |
| Notes | `--color-notes` | warm yellow | Speaker notes, private to the console |

**Stages** (`data-stage`): `paper` and `night` are Burburinho's own; `meadow` and `ember` exist so that saved presentations using the original four themes keep working, redrawn in this language. The legacy ids select the same stage: `daylight → paper`, `midnight → night`. Six more are for games, asked for after the first real use: `sea`, `lagoon`, `mango`, `guava`, `grape`, and `contrast` for weak projectors. Their ground is the colour; layout and type stay the same. `THEMES` in `src/shared/types.ts` lists what people can choose: ids are only added, never removed. Every stage has six answer colours (`--stage-data-1…6`), each ≥ 3:1 against the stage background and distinguishable in deuteranopia simulation; the letter A–F is always printed next to the colour, so colour is never the only cue.

Rules:

- **One accent.** Cobalt is the only chromatic colour in the application UI. Answer colours appear only inside charts and the answer letters.
- **Status colours are for status.** Green = live or success, ochre = warning, red = destructive or failed. Never decoration.
- **QR codes are always dark on a light tile** with a 4-module quiet zone, on every stage, including Night.
- No gradients as decoration, no tinted shadows, no glass.

## 4. Typography

| Family | Role | Files |
|---|---|---|
| **Bricolage Grotesque** (variable, wght 200–800, opsz 12–96) | Display: slide questions, numbers, page titles, the wordmark | `assets/fonts/bricolage-grotesque/` |
| **DM Sans** (variable, wght 100–1000, opsz 9–40) | Interface: labels, body, controls, answer text | `assets/fonts/dm-sans/` |

Both are SIL OFL 1.1, self-hosted (no third-party font requests), subset to Latin and Latin Extended so Portuguese diacritics are covered. Monospace is the platform stack, used only for codes in developer-facing places.

**Scale** (`--text-2` … `--text-14`): 11, 12, 13, 14, 15, 16, 18, 21, 24, 30, 40, 54, 64 px. Body is 15px in the application; phone answers are 16px semibold.

**Tracking (Phase 5 refinement 1).** Concept D's negative tracking was too tight at display sizes, especially with Portuguese accents. It is now relaxed and tied to size:

| Token | Value | Applies to |
|---|---|---|
| `--tracking-body` | 0 | All DM Sans text. Body text is never tracked. |
| `--tracking-display` | −0.008em | Display up to ~30px |
| `--tracking-large` | −0.016em | 40–54px |
| `--tracking-huge` | −0.022em | 64px and stage titles |
| `--tracking-wordmark` | −0.035em | The outlined wordmark only |
| `--tracking-code` | +0.04em | Join codes, to separate digits |

Prototype values were remapped (−0.045 → −0.035, −0.04 → −0.026, −0.03 → −0.02, −0.02 → −0.012 …). No text in the system is tighter than −0.022em except the wordmark, which is artwork.

Other rules: sentence case everywhere; no all-caps labels; numbers in tables use `tabular-nums`; display text uses `text-wrap: balance`, paragraphs use `pretty`; long answer labels hyphenate (`hyphens: auto`, with `lang` set on the root).

## 5. Projector readability (refinement 2)

Stage type is in `cqw` (percent of the stage width), so one slide renders identically as a thumbnail, in the editor, in the console preview and on the projector. Sizes were raised in Phase 5:

| Element | Size | 1280×720 | 1920×1080 |
|---|---|---|---|
| Question | 3.5cqw (steps down to 2.9 / 2.4 / 2.0 when long) | 45px | 67px |
| Percentage / vote number | 3.8cqw, Bricolage 800 | 49px | 73px |
| Answer label | 2.05cqw, at least 1.88cqw, DM Sans 600, full ink | 26px, at least 24px | 39px, at least 36px |
| Vote count under the label | 1.4cqw, weight 600 | 18px | 27px |
| Join code in the corner card | 2.7cqw | 35px | 52px |
| Join code in the footer | 1.9cqw, weight 800 | 24px | 36px |
| Join code in the large panel (J) | 6.4cqw | 82px | 123px |
| Footer and meta | 1.4cqw | 18px | 27px |

**One owner for stage themes.** `Stage` sets `data-stage` on one element and everything inside inherits `--stage-*`. Slides, overlays and charts never receive a theme, never set a ratio and never create a second size container for layout. On a window that is not 16:9, type is capped by height too (3.5cqw = 6.22cqh at 16:9). The phone has no Stage; its root carries the same `data-stage`.

Up to five short answers stand under columns; more or longer answers become rows with the label beside the marks (`fitsColumns`). Charts size text in `--su`, 1% of a 16:9 slide. Labels are never truncated and never shrink below the table above in silence: the layout changes first, and if that is not enough the presenter is told (DATAVIZ.md §6); questions over 160 characters are clamped to four lines on the stage, with the full text kept in the slide's accessible name. Verified at 1280×720 and 1920×1080 on Paper and Night, with English, long Portuguese and 5,000 people (`?projector` in the showcase).

## 6. Space, shape, elevation, layout

- **Space**: 4px base (`--space-1` = 4px … `--space-20` = 80px), half steps at 2, 6, 10px for tight controls.
- **Radius grows with the object**: 4 keys and badges · 6 controls · 10 menus, cards, toolbars · 16 dialogs and large panels · 24 phone sheets · full for pills and dots. Never one radius on everything.
- **Borders before shadows.** Most surfaces are flat with a 1px border. Shadows: 1 resting cards, 2 menus and toasts, 3 dialogs and the palette.
- **Control heights**: 28 (s), 32 (m), 40 (l); touch targets ≥ 44px; phone answer rows 64px; phone primary button 56px.
- **Breakpoints**: 480 (phone), 860 (tablet / narrow editor), 1100 (desktop), 1440 (wide), 1920 (projector reference).
- **Layouts** (`--size-*`, `--layout-*`): workspace = side nav 232 + content (max 1280); editor = slide rail 220 (64 collapsed) + canvas + inspector 300; console = stage preview + notes and stats column; phone = single column, max 520, gutter 16, sticky submit bar.

## 7. The editor: one source of truth for settings (refinement 3)

Slide settings can be edited in two places: the **setup sentence** on the canvas ("Each person picks **one answer**. The room sees **a crowd of dots** with **percentages**.") and the **inspector** on the right. Both are generated from one definition. In the prototype that is `concept-d/settings.ts`; in production it is `src/web/app/editor/settings.ts`, for all 14 slide types. `settings.test.ts` checks that every config field is a setting or content, and that the sentence never has a setting the inspector lacks:

```ts
SETTINGS[id] = { label, read(slide), write(slide, value), options: [{ value, control, phrase }] }
SENTENCE      = ["Each person picks ", { setting: "answers" }, ". Show results as ", { setting: "chart" }, …]
```

Rules:

- A setting appears in the sentence **and** the inspector, or in the inspector only (advanced settings). Never in the sentence only.
- Both render from `SETTINGS`, so the options, their order and their wording cannot drift. `phrase` is the sentence form ("one answer"); `control` is the inspector form ("One").
- Changing either updates the slide once; there is no second copy of state.
- The sentence is **collapsible**. Collapsed, it shows a one-line summary (`summary(slide)`) and an expand control with `aria-expanded`. The choice persists per browser. A command-palette entry toggles it.
- The sentence is a whole sentence per language (`sent.*` in `i18n-editor.ts`), so each language orders its settings freely.
- **Text is typed on the slide.** Transparent fields lie over the text the real stage drew (`Canvas.tsx`); there is no second, editable version of a slide. Below 860px the same text is edited in the inspector.
- **Readability is checked while editing** (`readability.tsx`): the projector's own component is drawn off screen at 1280×720, with answers, without answers and with results hidden, with and without the QR code, and measured by `design/system/audit`. A change is suggested only after it was drawn and measured too. Nothing is changed without a click.
- **Answers people gave are protected** (RESULTS-INTEGRITY.md): a change that would rewrite results goes to a copy.
- Settings that production does not support are not shown (for example "people can change their answer", see IMPLEMENTATION-PLAN.md §3).

## 8. The phone (refinement 4)

- **Single choice** rows have a round, dashed slot; choosing fills the whole row solid cobalt with white text and a filled dot. **Multiple choice** rows have a square box with a drawn tick; choosing tints the row light cobalt with a cobalt bar on the left. The instruction above the options says which ("Choose one" / "Choose up to two"), and a live counter reads "1 of 2 chosen".
- At the limit, a further tap does **not** silently replace an answer; the counter nudges sideways once and says the limit. Deselect first.
- Microinteractions are small and tied to an action: slot press (scale .86), tick draw, counter tick, submit button becoming ready, the confirmation drop. Nothing loops.
- **Confirmation keeps the collective dot**: a cobalt dot drops in, then the crowd appears with your dot in cobalt and a ring that fades. It shows *that* the room is answering, never how it is split, with "127 of 148 people have answered".
- **Your dot.** On the waiting, confirmation and closing screens the phone draws the projector's crowd with one ringed dot. It stands for the order of arrival, known to this phone only. The projector does not mark it, and it says nothing about what somebody answered.
- **Nothing says "sent" before the server has it.** Sending, waiting for the connection, no confirmation yet, refused and confirmed are five different screens. An answer is never moved to another slide, question version or session (RESULTS-INTEGRITY.md, part 2).
- **A changed question clears the choice** and says why. Taps in the first 0.8 s do nothing, because they were meant for the old question. Typed text stays.
- **No starting value.** Scales, sliders, points and pins are empty until somebody touches them, so every value is one a person gave.
- **Rows, not cards.** Reactions appear on screens where there is nothing to decide. Names are offered, never asked before joining.
- Reduced motion: everything above becomes an instant state change. See MOTION.md.

## 9. Product integrity requirements (refinement 5)

These are requirements on the product, not decoration. Each states what production does **today** and what the design assumes. The plan to close each gap is in IMPLEMENTATION-PLAN.md.

| Requirement | Today in production | Design requirement |
|---|---|---|
| **Private presenter notes** | Since step 2b the projector never receives `notes`. Since step 6 they render only in the console, beside the stage. | Met. |
| **Hidden voting results** | Since step 2b the projector receives only counts while results are hidden. Phones never receive results except visible Q&A and upvoted texts. Since step 6 the console shows the split with a blue frame and "Results hidden. Only you see them here"; its plain stage view draws the neutral pool. | Met. |
| **Anonymous participation** | Pseudonymous: a device id in localStorage links answers; a name is optional (asked for quizzes); the CSV export lists names; results JSON contains participant ids. | Copy never says "anonymous". Use "Your name is optional. The main screen shows totals, not names." A true anonymous mode (no names stored, export without participant column) is a future product decision, not a design claim. |
| **WebSocket information separation** | Three roles since step 2b: presenter, projector (what the room may see), audience (own answers, public slide). Each message is built field by field in `src/server/projections.ts`. | Met. Keep it: `src/server/live.test.ts` holds the allowlists. |
| **Idempotent submissions** | The client makes one id per submit; the server dedupes by id in memory and in the database and acks retries. A message sent at the moment a socket dies is lost and its promise never settles. | Each answer keeps its id until acked; unacked answers are resent with the same id on reconnect; the phone shows "Sending…" until the ack. |
| **Reconnection** | Backoff 0.5 s → 8 s, hello re-sent, queue held in memory only; "Reconnecting…" toast on phone and badge on presenter. Reload loses the queue. `new-session` closes audience sockets (code 4000). | The phone banner says what is kept ("Your answer A is waiting on this page"). The console shows the projector's and the room's connection state. Persisting pending answers across reloads is optional and must be designed before any copy promises it. |

## 10. Voice

- Plain verbs, sentence case, active voice. The button says what happens; the toast uses the same verb ("Duplicate" → "Presentation duplicated").
- Errors say what happened and what to do. No apologies, no blame, no exclamation marks.
- Empty states invite the one action that fills them.
- Numbers are exact and localised (`1,754` / `1.754`).
- Portuguese is written for Brazil, informal "você", not translated word for word. The terms in use are listed in `reviews/phase6/step-10.md`; use them, and do not add a second word for the same thing.

## 11. Visual anti-patterns

Do not ship any of these. The short list is mirrored in `CLAUDE.md`.

- Emoji as interface icons (production uses 🙈 👁 📝 ⏱ ◐ today: replace with `Icon`).
- A second accent colour in the application UI, or cobalt used for decoration.
- Gradients, glassmorphism, glows, coloured or heavy shadows.
- One border-radius on everything; pill-shaped everything.
- All-caps labels, tracked-out eyebrows above headings, `·`-joined meta strings as decoration.
- Display tracking tighter than −0.022em; tracked body text.
- A pie chart, or a donut as a default. Donut is one of the three charts a presenter can choose for multiple choice, and saved donuts stay donuts (DATAVIZ.md).
- Charts without printed numbers; colour as the only difference between answers.
- Truncated answer labels on the stage.
- Spinners other than the three-dot murmur; skeletons that flash on fast loads.
- Animation on load for its own sake, staggered fade-ups on sections, looping decoration.
- Copy that promises privacy, delivery or offline behaviour the product does not have.
- Light QR codes on dark tiles, or QR codes without the address and code beside them.
- Generic stock "presentation" illustrations; illustrations are made of dots or not at all.

## 12. Changing the system

1. Change `tokens.ts` or a component; never edit generated `tokens.css` / `tokens.json`.
2. Run `node design/system/tokens/build.ts` (and `--check` in CI), `npm test` (every `src/**` and `design/system/**` test, including the rendered answer-row contrast test, which needs Google Chrome), the type check, and look at the showcase in EN and PT, Paper and Night, with reduced motion.
3. If a rule here changes, update this file in the same change.
