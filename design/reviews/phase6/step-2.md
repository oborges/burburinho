# Phase 6 · Step 2 · Themes and the Stage

Date: 2026-12-19. Scope: `design/IMPLEMENTATION-PLAN.md` step 2, plus build-context hygiene and deterministic fixtures.
Visual comparison (production before, Concept D, step 2): open `design/reviews/phase6/step-2.html` in a browser.

## Theme ownership

`Stage` is the only element that sets a theme. It puts `data-stage` on one element; everything inside inherits `--stage-*`.

| Place | Before | Now |
|---|---|---|
| Editor, Present, Results | Each set eight inline variables and its own `.stage` container; editor and results each set 16:9 | One `<Stage theme={p.theme}>` each. Stage owns theme, ratio and size container |
| Projector window | `.stage` stretched to the window | `fit="fill"`: same Stage, no letterbox |
| `SlideView` | Unaware of themes | Same. Creates no container |
| Phone | Inline variables | `data-stage` on the root. Colours only |
| `theme.ts` | Colour values | Maps stored id → stage. `daylight→paper`, `midnight→night`, `meadow→meadow`, `ember→ember`; anything unknown → Paper |

`ThemeId`, saved presentations, the server, the API and the WebSocket protocol are unchanged. Editor rail thumbnails stay icon cards until step 5.

## Intentional visual differences

1. Approved stage colours; theme names Paper, Night, Meadow, Ember.
2. Bricolage Grotesque for questions and numbers, DM Sans for other slide text.
3. Slide text is at least 2.5% of the stage height (18px at 720). Production went down to 1.8%.
4. Long questions step down in size and are never cut.
5. The QR code uses the system component: four-module quiet zone and an accessible name. The join code is larger.
6. The "next" button in the presenter controls cuts long slide titles with an ellipsis, so it no longer runs under the other controls.
7. `theme-color` and the page background follow the stage on the projector and the phone.

## Defects that were already in production, fixed here

Clipping and distortion had to go for this step to pass. Chart designs are unchanged and remain step 4.

- Column bars had different baselines when labels wrapped to different heights, so heights were not comparable. All columns now share one set of rows.
- Answers too long or too many for columns broke mid-word and left the slide. They now use the row shape the ranking slide already had.
- Word clouds with long words covered the question and left the slide. They now shrink to fit.
- The 2×2 grid legend left the slide with long labels on 16:10 windows.
- "Skip" on dark phone themes was white on white.

## Fixtures and capture

- `design/fixtures/build.ts` writes a throwaway SQLite file with fixed ids, join codes, times, people and answers, using Concept D's content. Two builds give the same checksum.
- `frozen-clock.mjs` is loaded only by the fixture server. Production code and its randomness are untouched.
- No region is masked in any comparison.
- Repeat run of 57 captures: 52 byte-identical. The other 5 (Night phone) differ by at most 1/255 per colour channel, in at most 51 values per image: GPU rounding.

## Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx tsc -p design/prototypes/tsconfig.check.json` | Clean |
| `npm test` | 71 of 71 pass (8 new: theme mapping, stage text contrast, ignore files) |
| `tokens/build.ts --check` | 113 contrast pairs, 0 below target |
| `npx vite build` | OK |
| Text audit, 951 renders: 14 types plus 5 extra states, 4 themes, long EN and PT, 1920×1080, 1440×900, 1280×720, 1280×800, editor and results | 0 clipped, outside or overlapping texts. Production before: 40, on 12 renders |
| `design/tools/check-stage.ts` | All pass: inheritance and no nested Stage on four screens × four themes, theme colour restored on leaving, fonts only on stage screens, no letterbox or scroll at six window sizes, every presenter shortcut, hidden results, reduced motion |
| Phone at 390×844 (emulated) | 14 types in Paper and Night, two in Meadow and Ember, reviewed by eye |
| Build context | 1.6 MB for `.dockerignore` and `.ceignore`. A test keeps the two lists equal and secrets excluded |
| Local containers (Podman) | Both ignore files build. The image serves the app, has six fonts, no secrets or captures. Images deleted. Nothing pushed or deployed |

## Known limits

- Pressing N still shows speaker notes on the presented screen. Projector isolation is next.
- QR codes were checked for size, contrast and quiet zone, not scanned with a phone.
- Wrong quiz answers are dimmed after the reveal, below 4.5:1, as before. Step 4.
- Percentages in the multi-select donut can add up to 101, as before. Step 4.
- Pins can shift on a pin-on-image slide whose picture is wider than its space, because the picture is letterboxed inside its box. Found by reading the code, not reproduced. Step 4.
- The phone keeps the system font and its layout until step 7. Interface labels stay in English until step 10.
