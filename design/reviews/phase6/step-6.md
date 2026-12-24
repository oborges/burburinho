# Phase 6, step 6: the presenter and the projector

Status: **built, waiting for visual review.** Nothing is deployed or pushed. Step 7 has not started.

The gallery is `step-6.html`. The references are Concept D's stage and console (`d-03`).

## What there is now

**The opening.** A session starts with the title, a large QR code, the address, the code and the gathering crowd. Each person who joins is one dot that comes in from the edge; nobody already there moves. The opening is its own state. A text slide never becomes one. Phones that join wait on "You are in" until the presenter starts.

**Join details on slides.** The QR code, address and code take at most 12.0% of the stage width, margin included; it was 24%. The footer always keeps the address and the code. J covers the slide with a large code and puts it away again. I hides the small QR code.

**The presenter's window.** The stage is large. One line above it says what is happening: whether voting is open, and whether the room sees the results. While results are hidden the stage gets a blue frame, the line says "Results hidden. Only you see them here", and the button says "Reveal to the room". Beside the stage: people, responses, time on the slide, the next slide, notes, and the right answer of a quiz. P shows the plain stage in the same window, for people who have one screen.

**Ending.** End session asks once. The projector and the phones get a closing screen, and answers stop. Going back is possible. A new session starts at the opening.

**Connection lost.** Both screens keep the last picture and reconnect alone. The presenter's controls wait; keys pressed meanwhile are not replayed.

## Also done from your brief

| Request | Where |
|---|---|
| Editor polish: toolbar, notices, sample data | Commit `a42dc56`. The toolbar is checked against every chart, long answers and narrow widths |
| Proposal A: the server refuses edits that would rewrite answers | Commit `a002cc0`. Check and save are one transaction; a conflict is a 409 that names the slides, and the editor keeps the unsaved text |
| Proposal B: revised snapshot design | Commit `2a7fd19`, in `design/RESULTS-INTEGRITY.md`. A document only. No database migration was written |
| Native Portuguese editorial review | Recorded as mandatory in step 10 of the plan |

## Behaviour that changed

- A session opens on the opening screen, not on slide 1. → starts slide 1. Presenting from a chosen slide still goes straight to it.
- Esc goes back one step (large code, stage, editor) instead of leaving at once.
- Notes appear only in the presenter's window, beside the stage. They no longer open over it.
- The thin progress bar on the stage is gone; Concept D has none.
- Live protocol, additions only: `opening`, `ended` and `joinLarge` in the live state; `opening` and `end` from the presenter; the title for the projector, only on the opening and closing screens; the start time for the presenter. The saved live state has two optional fields. No table changed. **Please confirm these additions with your review:** the project rules ask for approval of any protocol change, and your brief asked for the screens, not for these messages by name.

## What was simulated and what was physical

**Nothing was tested on a physical device.** No projector, large display, phone, Safari, Firefox or person with a screen reader.

| Check | How |
|---|---|
| 1280×720 and 1920×1080 stages, phone at 390×844 | Emulated in desktop Chrome |
| 148 people voting | Synthetic answers in a database, and 22 connections |
| 151 people in the video | Scripted connections on one computer |
| 500 and 5,000 people | The count is replaced in the page. **A drawing test only. It says nothing about server capacity** |
| Connection lost | The page's connection is cut by script |
| QR code | Size and sharpness measured (smallest module 3.0px at 1280×720). **Not scanned from a distance** |

Still open before release, and only possible in a room: scan the compact and the large QR code from the back with several phones, on Paper and Night, and read the slides from there.

## Text size on the stage

With the compact QR code, more extreme slides hold the approved floor. Of 660 test stages, 71 are below it and announced to the presenter; before this step it was 101. None is silent and none is clipped. The floor itself did not change.

## The slow reveal

Thresholds are unchanged: at least 50 frames a second, no frame over 60 ms. **The problem is not solved, and the release check can still fail now and then.**

| Run | Reveals | With a frame over 60 ms |
|---|---|---|
| The release check, six times | 36 | 1 (122 ms, 400 people) |
| A fresh Chrome each time, with a second Chrome beside it as a control | 144 | 5, all in 2 of 16 browser starts |
| A fresh Chrome each time, traced | 90 | 1 (90 ms, 400 people) |

What is new:

- The delay is in the page. During the five slow frames the control Chrome never missed a frame and the page's main thread was busy.
- In the one traced case, that thread had the processor for only 38 of 92 ms. The system ran something else for the rest. The work of the reveal did not take that long.
- It clusters in browsers that had just started.

One traced case is not proof for all of them. The next test is on the computer that will present, with the page open for a minute first.

## Differences from Concept D

The list, with reasons, is at the end of `step-6.html`. The main ones: no theme or chart switch on the stage, because the product has none; a larger QR code in the opening, as you asked; the code on two lines in the compact area; and no invented answers in the next slide.

## Known limits

- On a slide, "People" counts everyone connected plus anyone who answered that slide and left. The opening and the closing screen count only connected people.
- The phone page is still the old design and only in English. That is step 7, and step 10 for Portuguese.
- "Voting" is also used on slides where people write or ask. This is noted for the language review in step 10.

## Verification

| Check | Result |
|---|---|
| Unit and integration tests | 158 pass |
| `check-presenter.ts` (new): opening, QR width, large code, hidden results, keys, notes, connection, ending, both languages | all pass |
| `check-type-floor.ts` | 660 stages: 589 at or above the floor, 71 announced, 0 silent, 0 clipped |
| `capture-stage.ts` text audit | 1,285 stages, 0 findings |
| `check-stage.ts`, `check-projector.ts`, `check-workspace.ts`, `check-editor.ts` | all pass |
| `check-dataviz.ts` | passes, except for the intermittent reveal above: 1 of the last 7 runs failed |
| Container build with both ignore files | starts, serves, keeps role isolation |

## Try it

`npm run build`, then `npm start`, open a presentation and choose Present. Pictures: `node design/tools/capture-live.ts <dir>`. Video: `node design/tools/record-live.ts <out.mp4>`.
