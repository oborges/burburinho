# Data visualization

Burburinho's results are about people, so the default chart is made of people. Every chart also prints the exact numbers, and every chart has a table for screen readers. Code in `design/system/components/`: `dots.ts` (the model, unit-tested), `chart-text.ts` (every word printed on a chart, EN and PT), `chart-fit.ts` (measuring), `dataviz.tsx` (multiple choice and the crowd), `dataviz-answers.tsx` (words, responses, questions, leaderboard), `dataviz-plots.tsx` (scales, ranking, guess, points, grid, pins). `src/web/common/SlideView.tsx` chooses the chart for a slide, for every screen.

## 1. The dot model

One dot is one person, until the room is too big for that to stay legible. Then one dot stands for a fixed number of people, and the stage says so.

**Unit.** The smallest unit from `[1, 2, 5, 10, 25, 50, 100, 250, 500, 1000]` that keeps the whole room at or under **200 dots** (`unitFor`).

| Room | Unit | Note on the stage |
|---|---|---|
| 1–200 | 1 | none ("one dot per person" is implied) |
| 201–400 | 2 | "Each dot is 2 people. A partly filled dot is the remainder." |
| 401–1,000 | 5 | … 5 people … |
| 1,001–2,000 | 10 | |
| 2,001–5,000 | 25 | |
| … up to 200,000 | … 1,000 | |

**The unit never shrinks on a slide.** It comes from the largest room seen since the slide opened, so somebody leaving never redraws the chart. It changes only when the room itself outgrows a step of the table, and then everything changes at once.

**Columns.** An answer with `count` responses shows `floor(count / unit)` full dots plus, if there is a remainder, **one partly filled dot**, a pie slice clockwise from 12 o'clock proportional to `remainder / unit` (`columnDots`), outlined so even a small slice reads as "part of one". The pool does the same with the total.

**When a chart changes the base**, the editor says so with the slide's own numbers ("73% of people … 31% of choices"), and the setup sentence reads "percentages of people" or "percentages of choices".

**Percentages** are whole numbers from the **largest-remainder method** (`percents`), so shares of one whole always sum to exactly 100 and an answer with zero votes is never rounded up.

**Stability.** Places are fixed, not computed from the number of votes: seat *i* of the crowd is always the same seat, place *j* of a column is always the same place (`crowdSeats`, `arrange`). A new vote only adds a dot or grows the partial one. Dots change size only when the tallest column outgrows the space kept for it, in steps of 1.6 (`answerCapacity`).

**Honesty rules**

1. Exact counts and percentages are printed for every answer. The dots are the picture, the numbers are the truth.
2. The unit note is shown whenever the unit is above 1.
3. Dot size is the same for every answer of a chart. Only the number of dots differs.
4. Columns share one baseline; rows share one starting line.
5. **Every percentage says what it is a share of**, in the line under the chart (§3).
6. Whatever does not fit or is capped by the server is counted in words ("Showing 9 of 31", "Showing the last 1,000 of 1,400 pins"), never dropped in silence.

## 2. The story of one slide

| Moment | Component | What the room sees |
|---|---|---|
| Opening, before slide 1 | `GatheringCrowd` | Everybody who joined, in ink, the first in cobalt; people walk in from outside and nobody already there moves |
| Open, nobody answered | `ChoiceChart`, `CrowdField` | The same crowd as empty rings, "Waiting for the first answer" |
| Results hidden | same | Rings fill with ink as people answer. "126 of 148 people answered" |
| Reveal | `ChoiceChart` | Each dot travels to an answer and takes its colour |
| Shown | `ChoiceChart` | The chart. New votes add dots |

**What the pool may know.** While results are hidden `ChoiceChart` is given `results: null` and two totals. It has no field that could hold the split, so nothing in the picture, the text or the accessible table can depend on it. The presenter's own window follows the same rule. `design/tools/check-dataviz.ts` compares the page for opposite results with the same total.

**Nobody can follow one person.** At the reveal, pool dots are matched to answers by where they stand, left to right, never by when they arrived. Watching a dot appear as Ana puts her phone down says nothing about Ana's answer.

## 3. Multiple choice

The presenter chooses **dots** (new slides), **bars** or **donut**. A saved choice is never changed; a slide saved without one is bars.

| | One answer per person | Several answers per person |
|---|---|---|
| Dots, bars | Share of the people who answered. Sums to 100 | Share of the people who answered. Can pass 100, and the caption says so and gives the number of choices |
| Donut | Same | Share of all choices, as donuts always did. Sums to 100 |
| Count next to it | votes | people (dots, bars), choices (donut) |

A bar's full track is 100%. Dots stand in columns for up to five short answers and in rows otherwise (`fitsColumns` decides from the text, so a thumbnail and a projector agree). Answers stay where they are while results are hidden.

## 3b. How a ranking is scored

Borda count, in `src/shared/slides.ts`. Nothing about it changed in Phase 6.

| | Rule |
|---|---|
| One person's points | With *n* items on the slide, the item in position *p* earns **n − p + 1**: first earns n, last earns 1 |
| Items left out | 0 points. They are not given a middle or last place |
| Raw score | `score(item) = Σ points`, over everybody who submitted |
| Number on the stage | `score(item) ÷ voters`, from 0 to n |
| Denominator (`voters`) | Everybody who submitted a ranking for the slide, **also those who left this item out**. One submission per person, with at least one item. People who joined and did not submit are not in it |
| Ties | Equal raw scores share a place and the next place is skipped (1, 1, 3). They stand in the presenter's item order. Compared on raw scores, never on rounded averages |

Example with four items: one person ranks A B C D, one ranks B A, one ranks only D. A = 4 + 3 = 7, B = 3 + 4 = 7, D = 1 + 4 = 5, C = 2. Three voters, so the stage prints 2.3, 2.3, 1.7 and 0.7, in places 1, 1, 3 and 4.

Consequences to know. An item few people ranked can only score low, even if those few put it first: the number measures support in the whole room, not enthusiasm among those who chose it. Points use the number of items the slide has now, so adding or removing an item after people answered changes the scores of answers already given.

**Raw scores are kept.** The server sends `scores` and `voters` unrounded and undivided to the stage and to the results API. The results page prints the raw total beside the average. The CSV has one row per person with that person's full order, as before; it has never had totals per item, and its "Points" column is quiz points.

## 4. The other slide types

The dots are used where a mark is a person. Where that would make reading harder, the chart is something else.

| Slide type | Drawn as | Component |
|---|---|---|
| `word_cloud` | Size is the square root of the count; counts printed; a fixed order, so words never trade places; top word in the accent | `WordCloud` |
| `open_ended` | Cards. With voting, the most supported response leads in the accent; without, newest first and none is singled out | `ResponseCards` |
| `qa` | The open question with most upvotes takes the stage, the rest wait in a queue, answered ones say so | `QuestionList` |
| `scales` | People stacked over the value they chose, one unit for all statements, average marked and printed | `ScaleChart` |
| `ranking` | Average points per person on a track from 0 to n. This is the server's score divided by voters, so it stays true when people rank only some items | `RankingChart` |
| `guess_number` | Every guess over the number line; median marked; the target only when the room may know it | `GuessStrip` |
| `hundred_points` | One strip for everything given out, cut by item; share, average per person and total | `PointsSplit` |
| `grid_2x2` | Every placement, averages as numbered markers (first 300 placements per statement are drawn; averages use all) | `GridChart` |
| `pin_on_image` | Pins in a frame with the image's own proportions, never in a letterboxed box | `PinChart` |
| `quiz_choice` | Dots; after the reveal the correct answer keeps its colour with a tick and the word | `ChoiceChart highlight` |
| `quiz_text` | The accepted answer large, then correct against not correct | `StageNote`, `ChoiceChart verdict` |
| `leaderboard` | Three names large, then the rest. No bars: the order is the message | `Leaderboard` |
| `text` | A large heading and a body that shrinks before it overflows | `SlideView` |

## 5. Colour

- Answers use `--stage-data-1…6` in order; answers 7 to 10 reuse 1 to 4 and are told apart by their letters, which are always printed.
- Each answer colour is at least 3:1 against the stage background.
- Crowd and pool use stage ink; people who have not answered are rings in `--stage-ring`. Never an answer colour.
- The correct quiz answer keeps its own colour; the others dim. "Correct" uses `--stage-correct`, always with the word and a tick.

## 6. Numbers and text

- Sizes use `--su`, 1% of a 16:9 slide's width. Answers 2.05, counts 1.5, percentages 3.8 to 4 (26, 19 and 49 to 51px on a 1280×720 projector).
- **The floor** at 1280×720: 24px for what the room reads or chooses, 48px for vote percentages, 18px for anything else.
- **Labels are never truncated and the layout gives way before the text does.** Labels may go from 26px to 24px; then the chart changes its layout (`data-step`, `chart-fit.ts`), starting again at 26px:

| Chart | Layouts, in order |
|---|---|
| Dots and bars, up to six answers | columns or rows → wider label column → picture under its answer → thinner picture |
| Dots and bars, seven to ten | two columns, picture under each answer → thinner picture |
| Donut | ring and list → smaller ring → smallest ring, or votes beside the percentage |
| Scales | two wider label columns, then the average beside the label. From seven statements, short bars instead of dots |
| Ranking | wider labels → track under the item; from seven items, two columns |
| 100 points | wider labels, thinner strip; from six items, two columns (per-person averages leave the picture, not the table) |
| Grid | smaller field, wider key |
| Word cloud, responses, questions | fewer are drawn, and the rest are counted ("and 15 more words") |
| Text slide | body in two columns → smaller heading |

- **Nothing shrinks in silence.** Only when no layout holds the text does it go below the floor. The chart then sets `data-tight`, and the presenter's controls say "Small text" with what to do. The projector never shows the notice. `design/tools/check-type-floor.ts` checks every text on every stress slide and fails on a silent one.
- What still needs more room, and how much, is in `reviews/phase6/step-4.md`.
- Averages have one decimal, or two when one would print the same average for two different scores. Separators follow the language (`1,754`, `1.754`).
- Nobody has answered: choice, words, responses and questions show the crowd as rings; charts with axes keep their axes and say so underneath. In the editor and thumbnails, nothing that could be read as a result is drawn.

## 7. Accessibility

Charts are `aria-hidden` and carry a visually hidden table or list with the same numbers and the same caption. Numbers are right in the document the moment results are shown, whatever the dots are doing. Charts never rely on colour alone and never count up.

## 8. Cost

On a running stage each dot is an element, at most about 240, so it can travel. Everywhere else, and in every other chart, marks of one colour are one SVG path, so 5,000 people cost no more elements than 400. `check-dataviz.ts` measures this for 10 to 5,000 synthetic people. It measures drawing, not how many people the server can hold.

## 9. What we don't do

- No pie charts. A donut only when the presenter chose it.
- No 3D, gradients or shadows on marks.
- No axis without labels, no percentage without its whole, no rounded-up zeros.
- No animated counting numbers, no words or dots that trade places while votes arrive. Ranking rows do change order, because the order is the result; they glide.
- No hiding small answers in "Other".
