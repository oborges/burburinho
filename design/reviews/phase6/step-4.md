# Phase 6 · Step 4 · Data visualization and the stage

Date: 2026-12-19. Status: **conditionally approved, pending an independent visual review.** Step 5 has not started. Nothing is pushed or deployed. Scope: `design/IMPLEMENTATION-PLAN.md` step 4, after the small refinements asked for with the approval of step 3.
Open `step-4.html` (beside this file) in a browser: video and contact sheets, an interactive demo, then previous production, Concept D and now for every slide type, in Paper and Night, with answers and empty, at 1920×1080 and 1280×720.

For an external reviewer there are seven contact sheets, a comparison sheet and a short video, linked at the top of `step-4.html`. Everything shown uses synthetic people.

## Changed since the first version of step 4

The review asked that text never shrink in silence below the approved floor (at 1280×720: 24px for what the room reads or chooses, 48px for vote percentages, 18px for the rest).

- **The earlier report was too kind.** It named one case. A check of every text by its role, on the slides of that version and on new slides at the editor's limits, found text below the floor on 390 of 660 stages, all silent. Some were ordinary slides: donut percentages were 38px, 100-points percentages 43px, ten-answer percentages 33px, the Q&A queue 22px.
- **Now**: 558 of 660 meet the floor, 102 are below it **and tell the presenter**, none are silent. All 102 have long text in many items.
- **How**: every percentage was raised to 48px or more, and charts change layout before text shrinks (next section).
- **A mistake of ours, fixed.** The first version had broken style rules that gave every ranking and 100-points list, also short ones, the smaller type meant for ten items.
- **A second bug, found while making the contact sheets.** For people who ask for reduced motion, revealing results or switching the chart on an open slide could leave dots drawn over the percentages. Fixed at the cause, with a new check.

## What changed

One renderer, `SlideView`, draws the editor canvas, the projector, the presenter window, results and workspace previews. It picks a chart from the design system; the old chart code and its CSS are gone.

- **Multiple choice**: dots, bars or donut. New slides start as dots. Saved charts stay as saved, and a slide saved without a chart is still bars.
- **The crowd**: people gather, rings fill with ink as they answer, the pool stays neutral while results are hidden, then each dot travels to an answer. One dot is one person in rooms of up to 200; it stands for 2 people at 400, 5 at 1,000 and 25 at 5,000. Remainders are partly filled dots, so no vote disappears.
- **The other types** each have their own composition (DATAVIZ.md §4). Dots are used where a mark is a person. 100 points, ranking, word cloud, Q&A and the leaderboard do not use them.
- **Words**: every chart string exists in English and Portuguese. The stage was English only before.

## What a percentage is of

| | One answer each | Several answers each |
|---|---|---|
| Dots, bars | People who answered | People who answered. Can pass 100%, and the caption says so and gives the number of choices |
| Donut | People who answered | All choices, as before |

## Layouts that hold the floor

Labels may go from 26px to 24px. Then the layout changes, and text starts again at 26px:

- **Seven to ten answers** stand in two columns, each with its picture underneath. While results are hidden, the crowd is a compact line at the bottom.
- **Up to six long answers** get a wider column, then the full width with the picture underneath.
- **Rankings and 100 points** do the same. **Donuts** give up ring size. **Scales** with seven statements or more use short bars. **Text slides** use two columns.
- **Word clouds, responses and questions** show fewer, and count the rest.

If nothing fits, the text shrinks so that no word is lost, and the presenter's controls show "Small text" with what to do: hide the QR card, or shorten the text. The room never sees that notice.

## What needs the compact QR, or shorter text

Today's QR card takes 24% of the slide. Smallest text at 1280×720, English / Portuguese, with results shown. The last column is how much of the width the card may take for the slide to meet the floor (`design/tools/measure-qr-space.ts`, steps of 4%).

| Slide | With the card | Card hidden | Card width that works |
|---|---|---|---|
| Bars, 10 answers of about 60 characters | 23.1px / 21px | ok / ok | 20% or less / 16% or less |
| Bars, 10 answers of 120 | 15.2px / 15.7px | 19.9px / 18.9px | shorter text / shorter text |
| Bars, 10 answers of 60 and a question of 250 | 21px / 21px | ok / ok | card hidden / card hidden |
| Dots, 10 answers of 60 | 23.1px / 21px | ok / ok | 20% or less / 12% or less |
| Dots, 10 answers of 120 | 15.2px / 15.7px | 19.9px / 18.9px | shorter text / shorter text |
| Dots, 7 answers of 60 | ok / 23.1px | ok / ok | ok today / 16% or less |
| Donut, 10 answers of 60 | 20.5px / 20.5px | 20.5px / 20.5px | shorter text / shorter text |
| Donut, 5 answers of 120 | 22px / 20.5px | ok / ok | 20% or less / 16% or less |
| Several answers as dots, 10 of 60 | 22px / 18.9px | 23.6px / 23.6px | shorter text / shorter text |
| Several answers as bars, 10 of 60 | 22px / 18.9px | ok / ok | 20% or less / 12% or less |
| Bars with counts, 10 of 60 | ok / 22.6px | ok / ok | ok today / 20% or less |
| Scales, 10 statements of 60 | 18.4px / 16.8px | 18.4px / 18.4px | shorter text / shorter text |
| Scales, 5 statements of 120 | 18.4px / 17.3px | ok / 23.1px | card hidden / shorter text |
| Ranking, 10 items of 60 | 23.6px / 21.5px | ok / ok | 20% or less / 16% or less |
| Ranking, 5 items of 120 | ok / 21.5px | ok / ok | ok today / 16% or less |
| 100 points, 10 items of 60 | 23.1px / 23.1px | ok / ok | 20% or less / 20% or less |
| 100 points, 5 items of 120 | 22.6px / 22.6px | ok / ok | 8% or less / card hidden |
| Grid, 10 statements of 60 | 19.4px / 19.4px | 23.1px / 22.6px | shorter text / shorter text |
| Grid, 5 statements of 120 | 23.1px / 21.5px | ok / ok | 16% or less / 12% or less |

- **A compact QR of 12% of the width or less** (about 154px at 1280×720) solves the usual ten-item cases in both languages. This is now a requirement in step 6.
- **No card size solves** ten answers of 120 characters, or ten long items as a donut, as dots with several answers each, as scales or as a grid. They need shorter text. The editor should say so while people type (step 5).
- The ordinary long-copy decks have two more, beside the card only: ten answers (22px in both languages) and a Portuguese grid of five statements (23.6px).
- At 1920×1080 a few of these fit by less than a pixel, because browsers round text. The table uses the stricter size.

## How a ranking is scored

Unchanged in this step. Code: `aggregate` and `rankingRows` in `src/shared/slides.ts`. Full rules and consequences: `design/DATAVIZ.md` §3b.

- **Formula** (Borda count). With *n* items, position *p* earns *n − p + 1* points: first earns n, last earns 1. `raw score = sum of those points over everybody who submitted`. `number on the stage = raw score ÷ voters`.
- **Denominator**. Voters are everybody who submitted a ranking on that slide, **including those who left the item out**. People who joined and did not submit are not counted.
- **Incomplete rankings**. People may stop early. Items they left out earn 0, and those people stay in the denominator. So a low number can mean "ranked low" or "ranked by few".
- **Ties**. Items with equal raw scores share a place and the next place is skipped: 1, 1, 3. They keep the presenter's order. Ties are decided on raw scores. When one decimal would print the same average for two different scores, the stage prints two.
- **Example**. Four items; one person ranks A B C D, one B A, one only D. Raw: A 7, B 7, D 5, C 2. Three voters. Stage: 2.3, 2.3, 1.7, 0.7.
- **One thing to know**. The current number of items is used. Adding or removing an item after people answered rescores their answers.

**Raw scores are preserved.** The results API returns `scores` and `voters` as before. The results page now also prints each item's total points beside the average. The CSV is unchanged: one row per person with that person's full order. It has never had totals per item, and its "Points" column is quiz points. Two tests cover this.

The version before step 4 drew bars relative to the top score and printed no number. An earlier version of this document said it showed the raw score; that was wrong.

## Privacy

- While results are hidden the chart receives two totals and no split, also in the presenter window, which does hold the results.
- At the reveal, dots are matched to answers by where they stand, never by arrival.
- Checked in a browser: opposite results with the same total give the same page, on the presenter window, on the projector and vote by vote, for dots, bars and donut; and for the 12 answerable types with two different sets of answers.
- Role isolation (step 2b) and the Guess the number target rule are unchanged. Server code is untouched, apart from one added test.

## Deviations from Concept D, for your judgement

1. **Join card.** Production still has the large QR card, which takes a quarter of the slide, so charts are narrower than in Concept D. The compact one is step 6.
2. **Letters** (A, B, C) stand beside the numbers, and stay above the answers while results are hidden.
3. **Six answers** become rows. Columns hold up to five.
4. **Ranking** shows average points, not average position, because people may rank only some items.
5. **Scales** mark the average with a dot on the line.
6. **Opening slide.** Concept D shows the join details and the gathering crowd on the first slide. Production's text slide still shows its heading and the small join bar. It was missing from the first version of this list.
7. **Donut, guess the number, 100 points, grid, pins and typed quiz answers** had no Concept D reference. Please look at these most closely.

## Known limits

- Slides at the editor's limits can still go below the type floor. The table above lists them; the presenter is told.
- The server sends at most 300 placements per grid statement and the last 1,000 pins. The slide says so when that happens; averages use everything.
- A long list of responses shows what fits and counts the rest.
- The editor around the canvas, and the presenter's controls, are still the old design and English only (steps 5 and 6).

## Drawing cost

`check-dataviz.ts` draws 10, 50, 148, 400, 1,000 and 5,000 synthetic people for 12 slide types in one headless Chrome on the development Mac. Elements do not grow with the room beyond 400 people; the table is in the gallery. Times vary with what else the machine is doing: the word cloud, the slowest chart, measured under 4 ms in the last run and up to 22 ms in an earlier one. This is the cost of drawing. It is not a claim about concurrent users, which needs a separate backend load test.

## Verification

| Check | Result |
|---|---|
| Both typechecks | clean |
| `npm test` | 118 pass, 0 fail |
| Token contrast | 113 pairs, 0 below target |
| `check-stage`, `check-projector`, `check-workspace` | all pass |
| `check-dataviz` | passes: hidden results, arrival, reveal, switching charts, reduced motion, saved charts, pins, drawing cost. The drawing-cost part is sensitive to load: 2 of 10 runs failed it. The one we caught had a single 83 ms frame in a 58 fps reveal (limit 60 ms). The limit was not relaxed. Measured alone, the reveal drops at most one frame (33 ms), before and after this change |
| `check-type-floor` (new) | 660 stages: 558 at or above the floor, 102 below it and announced to the presenter, 0 silent, 0 clipped or overlapping |
| Slide layout audit | 1,285 stages (types, themes, sizes, long English and Portuguese): no clipped, overlapping or escaping text |
| Production build; both container contexts | build, start, role checks pass |

`check-projector` compares the projector with the presenter's drawing. It now ignores the classes that only time the reveal, because the two windows can be at different moments of it. Text, marks and positions are still compared.

Not checked: a physical projector, a real audience, and screen readers other than by reading the accessible tables.

## Try it

```bash
npx vite build --config design/system/vite.lab.config.ts
```

rebuilds the demo in the gallery. `design/tools/capture-dataviz.ts` takes the pictures, `design/tools/check-dataviz.ts` runs the chart checks.
