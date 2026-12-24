# Phase 6, step 9: reliability

Status: **approved**, with one correction made at the start of step 10: the presenter and the projector ask for a sign of life on the WebSocket itself (`beat`). The quiet check described here first used an ordinary request, which can succeed while only the WebSocket is stalled. The times did not change: about 5 seconds after a command, about 20 when nothing happens. Phones send no beats.

The gallery, with three short videos, is `step-9.html`.

## First, the correction to past results

**Reproduced.** With 40 answers to "Do you approve the proposal?" and none to the later "Do you reject the proposal?", the results showed the second question over the 40 answers, and said nothing.

**Now:**

- A slide is shown with the words of the last version that **was answered**. A later version without answers never stands over them. Only a slide nobody answered shows its last version.
- Question and labels both count: answers, statements, items, scale ends and axis names.
- If several versions were answered, the chart adds them up and says so, and each version is listed with its own words and its own numbers.
- In Participants and in the CSV, every answer is read with the version it was given to. An answer to other words than the column's says which.
- The workspace cover shows results only if the question still has the words people answered.

No database change. The CSV has the same eight columns, order and rows. Its text differs only for answers to a question whose words changed. For unchanged questions and for sessions from before, it is byte for byte the same (`check-migration.ts`).

**While a session runs**, the chart on the stage still adds up the answers to a reworded question, as it always did: correcting a typo must not empty the chart.

Tests: your case; labels only; several answered versions; a version between two; after a reload, a server restart, a new session, later edits and the deletion of the slide.

## Votes confirmed by the server

- A tap shows three dots. The vote is marked, and counted, only when the server has stored it.
- The request says how the vote should stand, not "toggle", and is numbered. Repeated, it changes nothing. Arriving after a newer one, it is not applied.
- After a reconnection or a reload the phone takes its votes from the server. Waiting ones go out again.
- If the slide moved on, the votes are closed or the server could not save it, the phone says that the vote was not counted.
- Nobody learns who voted. A phone receives only its own votes.

The protocol grew by one field in the phone's state, three optional fields in the vote request and one reply. Phone pages from before keep working.

## Connections

| | Before | Now |
|---|---|---|
| "Connected" | When the socket opened | When the server has answered |
| A command or page that gets no reply | Nothing noticed it | The presenter notices after 5 seconds. A connection attempt without an answer is dropped after 12 |
| The projector on a connection that looks open and carries nothing | Stayed on an old slide without a word | Noticed in about 20 seconds. The last slide stays, with "Reconnecting" |
| Commands given without a connection | Not sent | Not sent, and the queue that could have kept them is gone |
| Many phones after a restart | All in the same instant | Spread out a little |
| A phone out of reach | Counted as present until the network gave up | Dropped after 30 to 60 seconds |
| A presentation deleted while a phone was away | "Reconnecting" for ever | The phone says it is not available |

Answers were already safe since step 7: same id, resent as given, counted once. That code did not change.

## The editor

- "Not saved. Retrying…" stays until a save works. Tries come after 1, 2, 4 and then every 8 seconds, and at once when the network or the tab comes back.
- A save without any reply is given up after 15 seconds and tried again. Before, the editor could say "Saving…" for ever.
- If the save had arrived and only its reply was lost, the next one notices. Nothing is doubled.
- If the presentation is in the trash, the editor says so, and saves once it is restored.
- Leaving with unsaved edits asks first, as before.

## Limits

- **Closing a tab loses what was not confirmed:** an answer, a vote or an edit. The pages say so and ask. Nothing is kept for another day.
- **A phone on a connection that looks open and carries nothing** notices when its person answers or votes, when it wakes up, or when the phone reports the network. It does not check by itself as the presenter and the projector do: with a full room that would be constant traffic.
- **Reactions are not resent.** They are for the moment.
- **Without a password and without `BURBURINHO_SECRET`** (only possible on the presenter's own computer), a server restart makes open projector links invalid. The projector says to open it again.
- **How many phones can reconnect at once was not measured.** The load test is on `design/RELEASE-CHECKLIST.md`.
- Phone checks are browser emulation and the WebKit of a Mac. Real phones stay on the checklist.
- The new Portuguese texts wait for the native review of step 10.

## Verification

| Check | Result |
|---|---|
| Unit and integration tests | 197 pass, 0 fail |
| `check-reliability.ts` (new): presenter, projector and editor on connections and servers that fail | 11 of 11 |
| `check-phone.ts` | 35 behaviours, 7 of them new; 250 screens |
| `webkit.ts` | 100 screens, 0 findings. The first run stopped halfway when WebKit no longer answered, probably because the display slept; every screen was run again |
| `check-results.ts`, `check-migration.ts`, `check-stage.ts`, `check-projector.ts`, `check-presenter.ts`, `check-workspace.ts`, `check-editor.ts` | all pass |
| `check-type-floor.ts` | 660 stages: 589 at or above the floor, 71 announced, 0 silent, 0 clipped. Same as step 8 |
| `capture-stage.ts` text audit | 1,288 stages, 0 findings |
| `check-dataviz.ts` | 1 run, passed. The slow reveal stays open on the release checklist, with the same limits |
| Container build with both ignore files | starts, roles are separated |

## Try it

`npm run build`, then `npm start`. Checks: `node design/tools/check-reliability.ts` and `node design/tools/check-phone.ts vote`. Pictures: `node design/tools/capture-reliability.ts <dir>`. Videos: `node design/tools/record-reliability.ts <dir>`.
