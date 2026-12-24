# Phase 6, step 8: results

Status: **approved**, with one correction made at the start of step 9: results, Participants and the CSV read every answer with the words it was given to (`design/RESULTS-INTEGRITY.md`, part 3). The pictures of this step show the page before that correction.

The gallery is `step-8.html`. The reference is Concept D's results page (`d-05`).

## What there is now

**Every session keeps its own slides.** From the first person who joins, a session has a copy of the deck, and of each slide as it was on screen. Editing, deleting, reordering or trashing the presentation changes nothing in a closed session: not its results, its leaderboards or its CSV. The rules are in `design/RESULTS-INTEGRITY.md`, part 3.

**The results page.** A session selector, then Summary, Questions and Participants.

- *Questions* shows every slide in the order of the session: the slide on one side, the exact numbers on the other. Slides that were not reached, and slides deleted during the session, say so. If the words changed while people were answering, both versions are listed with how many people answered each.
- *Participants* is one table with fixed headings and names.
- *Download CSV* has "Includes the names people gave" under it.
- Loading, an error with Try again, never presented, and nobody joined each have their own screen. English and Portuguese.

**Sessions from before** cannot get their slides back, and nothing pretends so. The page says that it shows the slides of today, and counts the answers whose slide was deleted.

**The CSV did not change.** Same eight columns, same rows, no notices.

## Warnings in the editor

| Answers are in | Changing or deleting the question |
|---|---|
| A closed session with its own slides | Nothing asks any more |
| The session that is still open | Asks, as before. The dialog says that a new session frees the slide |
| A session from before | Asks, with the same words as before |

## The database

Two new tables and one new nullable column, created when the server starts. No existing row is touched.

The real code of step 7 and of this step took turns on temporary copies (`design/tools/check-migration.ts`):

| Copy of | Result |
|---|---|
| A database of the first release, with a deleted slide | 2 sessions, 30 answers: rows unchanged |
| The fixtures, written by step 7's code: all slide types, four themes, limit texts | 10 sessions, 19,020 answers: results and CSV byte for byte the same in step 7, in step 8, and in step 7 again |
| The local development database, counts only | 2 sessions, 110 answers: the same. The original file was not touched |
| One database going 7, 8, 7, 8 while people answer | Works at each stop. Sessions that step 7 took part in become sessions from before; the one kept earlier stays exact |

**Found on the way:** in step 7, a past session with a deleted slide could fail to open, with its CSV. It opens now.

## Limits

- **A session that nobody ends stays open.** Edits made later still reach its order and the slides it never showed, not the ones it did. New session closes it.
- **After End, answers stay protected** until a new session starts, because Resume session can continue it.
- **If a copy cannot be written,** the answer still counts and the session is treated like one from before.
- **The average answer rate** is calculated as before, over all questions, also those that were not presented. The page says so. In a session that stopped early it looks low.
- The Portuguese was not yet read by a native editor. That is step 10, and mandatory.
- Physical iPhone, Android, accessibility and projector tests stay on `design/RELEASE-CHECKLIST.md`. Phone pictures here are browser emulation.

## Verification

| Check | Result |
|---|---|
| Unit and integration tests | 186 pass, 0 fail |
| `check-results.ts` (new): behaviour, and 48 screens from 320 to 1440 pixels in two languages | all pass |
| `check-migration.ts` (new) | all pass |
| `check-stage.ts`, `check-projector.ts`, `check-presenter.ts`, `check-workspace.ts`, `check-editor.ts`, `check-phone.ts` | all pass |
| `check-type-floor.ts` | 660 stages: 589 at or above the floor, 71 announced, 0 silent, 0 clipped. Same as step 7 |
| `capture-stage.ts` text audit | 1,288 stages, 0 findings. The 72 pictures of the results page were audited again with its final layout: 0 findings |
| `check-dataviz.ts` | **1 of 4 runs failed:** one reveal of 400 people had a frame of 175 ms (limit 60). Three runs passed. Limits and charts are unchanged; this is the open item on the release checklist |
| Container build with both ignore files | starts, roles are separated |

Changed checks: `check-stage.ts` and `capture-stage.ts` open the Questions tab by its address. The first test of `saves.test.ts` expected answers of closed sessions to stop an edit; it now expects them not to.

## Try it

`npm run build`, then `npm start`. Pictures: `node design/tools/capture-results.ts <dir>`. Video: `node design/tools/record-results.ts <dir>`.
