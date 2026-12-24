# Phase 6, step 5: the editor

Status: **built, waiting for visual review.** Nothing is deployed or pushed. No database, API or protocol change. Step 6 has not started.

The gallery is `step-5.html`. The reference is Concept D's editor (`d-02`).

## What there is now

- **The canvas is the real stage.** The editor draws a slide with the component the projector uses. Transparent text fields lie over the words it drew, so what is typed is seen as the room will see it.
- **One source for settings.** The sentence, the panel and the command palette are generated from one list, `src/web/app/editor/settings.ts`, for all 14 types. A test fails if a setting is missing from the panel.
- **Slide list** that collapses, with thumbnails drawn by the same stage, a mark on slides that need a look, drag and keyboard moves.
- **Phone preview** beside the canvas. It is the page participants get, in a frame, fed by the function the server uses. It follows the typing and sends nothing.
- **Autosave** after 0.4 s without typing, with its state beside the title: saving, saved, offline, failed, signed out. Present, Results and leaving wait for the last save. If it cannot be stored, the editor stays open and says so.
- **Undo and redo** for every edit. **Speaker notes** under the settings.
- **Keyboard:** N add, ⌘K palette, ⌘↵ present, ⌘D duplicate, ⌘Z undo, arrows change slides, ⌥ arrows move a slide or an answer, `[` slide list, P phone, ? all shortcuts. The slide list is one Tab stop.

## 1. Readability while editing

Each slide is drawn off screen at 1280×720 in every state the projector can show: with answers, without answers and with results hidden, each with and without the QR code. The text is measured with the rules of the release check (24px for what people read, 48px for percentages, 18px for the rest).

When a slide is below the floor, the panel says by how much and when, and lists what would solve it: another chart, shorter texts with a number of characters, fewer items, moving items to a new slide, a shorter question, or hiding the QR code. **Each suggestion was first drawn and measured.** A suggestion that would not work is not shown.

Two corrections are one click, with Undo: changing the chart and moving the last items to a new slide. Shortening text is never automatic: the button opens the text.

The two decks of extreme slides have 36 slides each. The editor flags 16 in English and 19 in Portuguese, exactly the ones the release check finds. `check-editor.ts` compares them and fails on any difference. It also clicks each chart suggestion and confirms that the warning goes away.

*Limits.* While an answer is being typed in a dot chart, its small toolbar can cover that answer's percentage. The editor measures sample answers, not those people will give. A word cloud or open answers can still be longer in the room; the presenter's notice from step 4 remains for that. Before step 5, 102 of 660 test stages were below the floor; now 101. Those decks are deliberately extreme, and the stage does not change them. What changed is that the author is told.

## 2. What a percentage is a share of

The calculations are the same. Every chart with percentages now states its base under the picture: "% of 126 people who answered" or "% of 296 choices made by 126 people". In a donut with several choices per person, each row also says "92 of 296 choices". When the author switches to a chart with another base, a note under the slide explains it with the slide's own numbers, and the sentence reads "percentages of people" or "percentages of choices".

## 3. Results people already gave

The analysis, the workflow and the proposal are in `design/RESULTS-INTEGRITY.md`. It affects every type with a structure, not only ranking.

Built now, without database or protocol changes: a change that would rewrite past results (adding or removing ranking items, removing an answer, changing a range or the right answer) does not happen on an answered slide. The editor offers the change on a copy placed right after. Correcting words, reordering and changing the chart stay free, because they change no result. `check-editor.ts` compares past results byte for byte before and after.

**Not closed yet:** the server itself does not refuse such a change, so another client, or an answer that arrives in the half second between the check and the save, can get past the editor. Closing that needs a server change (part 2, A). Remembering the slides of each session needs a new table (part 2, B). **Both wait for your approval.**

## 4. Step 6 criteria

Recorded as mandatory in `design/IMPLEMENTATION-PLAN.md`, step 6: the opening with the gathering crowd, distinct from text slides; a compact QR area of at most 12% of the stage width; join details the presenter can expand; QR scanning and reading tested in real projection conditions.

## 5. Reveal performance

The thresholds did not change: at least 50 frames per second, no frame of 60 ms or more, updates under 16 ms.

**The cause of the intermittent long frame is not proven.** It was one frame of 83 ms, in 2 of 10 runs, with 148 people. About 336 reveals were then traced: idle, with votes arriving, on cold pages, with all 12 processor cores busy, and in the exact order of the check. None was over 30 ms. The check now records what a long frame was spent on, so the next one will name its cause. The full check passed every time since.

This is the cost of drawing in one browser. How many people the server can hold at once is a separate measurement, and it has not been made.

## Differences from Concept D

| Concept D | Now | Why |
|---|---|---|
| Type is a menu | Type is shown, not editable | Production cannot change the type of a slide. Offering it would need rules for existing answers. |
| People editing at the same time, as avatars | Not shown | There is no collaboration in the product. |
| “Show results on reveal”, change an answer, shuffle, time limit on a choice, “up to two” | Not shown | The server does not support these settings. Hiding results stays in the presenter’s controls. |
| Add answer sits on the slide | Above the slide, and in the panel | On the slide it covered text when a chart filled the space. |
| Answers in the panel are rows that select | They are text fields | Two ways to edit the same text, and the only comfortable one on a phone. |
| Two stages, Paper and Night | Also Meadow and Ember | Saved presentations use them. |
| Dots and bars | Also donut | Saved presentations use it. It is never the default. |
| No undo | Undo and redo, for every edit | Typing on the slide and one-click corrections need a way back. |
| No check before presenting | “Before you present” in the panel, a mark on the slide list and a count in the footer | Requested with the approval of step 4. |
| The slide shows one state | A menu shows sample answers, no answers or hidden results, and a box shows the QR code | Readability depends on the state. Sample answers are always called that. |
| No notice about existing answers | A notice, and a copy for changes that would rewrite results | Requested with the approval of step 4. |
| Share in the top bar | Invite and Results, as icons | Same actions as the approved workspace. |
| The stage has Concept D’s opening and footer | The current join line | The opening and the QR area are step 6. |
| The phone preview shows Concept D’s phone page | It shows the page people get today, in English only | A preview must be true. The phone page is step 7, its Portuguese step 10; the preview follows them. |
| Phone width keeps the canvas editable | Below 860 pixels, text is edited in the panel under the slide | Text on a slide 360 pixels wide is too small to edit by touch. |
| Up to 6 answers | Up to 10 | The existing limit of the product. |
| No menu for the slide | Duplicate, move and delete in a menu in the panel | Production already had these actions; Concept D did not draw them. |

## Verification

| Check | Result |
|---|---|
| Unit tests | 139 pass |
| `check-editor.ts`: authoring by keyboard, shared settings, saving offline, existing results, readability, 14 types at three sizes | all pass; slowest keystroke 10 ms |
| `check-type-floor.ts` | 660 stages: 559 at or above the floor, 101 announced, 0 silent, 0 clipped |
| `capture-stage.ts` text audit, all types, themes and sizes | 1,285 stages, 0 findings |
| `check-stage.ts`, `check-projector.ts`, `check-workspace.ts`, `check-dataviz.ts` | all pass |
| Container build with both ignore files | starts, serves, keeps role isolation |

`check-stage.ts` had an intermittent failure in its reaction test. The test page ran as a background tab, where Chrome delays timers. The test now keeps the page active; its time limit is the same.

**Not verified:** a real projector and room, a screen reader used by a person, Safari and Firefox, and many authors or participants at once.

## Try it

`npm run build`, then `npm start`, and open a presentation. Pictures: `node design/tools/capture-editor.ts after <dir>`. Video: `node design/tools/record-authoring.ts <out.mp4>`.
