# Phase 6, step 7: the participant's phone

Status: **built, waiting for visual review.** Nothing is deployed or pushed. Step 8 has not started.

The gallery is `step-7.html`. The references are Concept D's phone screens (`d-04`).

## First: the findings from step 6

| Finding | What was done |
|---|---|
| **An ended session could come back** | Reproduced: a click on a thumbnail, or a `goto` from any presenter tab, reopened it. The server now refuses everything except Resume session and New session while a session is ended, whichever tab or key it comes from. The thumbnails are hidden. Tests cover stale tabs, keys, the opening, reconnection, a server restart, and that the answers stay |
| **An answer to an earlier question could be accepted** | Every question now carries a mark made by the server, its revision. An answer without it, or with an old one, is refused and the person is told. The rules are in `design/RESULTS-INTEGRITY.md`, part 2 |
| **Presenter controls at 390px** | Two full rows; the More button no longer stands alone |
| **Closing screen** | Larger thank-you and a small wordmark. The opening did not change |
| **Slow reveal** | Thresholds unchanged. 80 more traced reveals and one full chart check had none over 60 ms. **The item stays open** in `design/RELEASE-CHECKLIST.md`, with the QR code in a real room, reading from the back and the load test |

## What there is now

**Joining.** Scan, or type the code: the eighth digit joins. A wrong code, a wrong link, a presentation that is gone and a server that does not answer each say something different.

**Waiting.** The room as dots, in the same places as on the projector, with one ringed: "This one is you". Only this phone knows which one. The projector does not mark it, and it says nothing about an answer.

**Answering.** All 14 slide types. One decision on a screen, rows across the whole width, the button where the thumb is. Nothing has a value before somebody gives one: before this step, scales and guesses started in the middle, and people could send that without a choice.

**Sending.** "Your answer is in" appears only after the server confirmed it. Before that the phone says Sending, or Waiting for the connection, or after six seconds "No confirmation yet" with Try again. A retry is the same answer, so it counts once.

**When something changes.** A waiting answer is sent again exactly as it was given. If the slide, the question or the session is another one by then, the server refuses it and the phone says so. If the question changes while somebody is choosing, the choice is cleared with a notice, and a tap in the first moment does nothing. Typed text stays.

**Quiz.** Name and picture, get ready, countdown, one tap, "Locked in" after the server has it, then right or wrong, points and place.

**Loading.** On an emulated slow connection (1.6 Mbit/s, 150 ms, a processor four times slower) the question is readable after 1.2 s. It was 2.4 s. Phones no longer load the presenter's styles and texts, and the server compresses scripts and styles.

## What was emulated and what was physical

**No physical phone was used.**

| Check | Where |
|---|---|
| Every state in ten combinations of theme, width, language and text length | Desktop Chrome with an emulated phone screen |
| Every state in three combinations | The WebKit of this Mac in a window as wide as a phone. The same engine family as Safari, **not iOS** |
| Connection lost, stalled, confirmation lost | Real sockets through a local relay that drops them |
| On-screen keyboard | The page gets the height that is left, as on Android. **No real keyboard** |
| About 150 people in the video | Scripted connections on one computer. No statement about capacity |

WebKit showed one fault that Chrome does not: a line through the names on scales. It is fixed.

**Still to do with real devices:** iPhone Safari and Android Chrome on mobile data, the phone locked during a vote, the keyboard on an iPhone (it covers the page instead of shrinking it, so on "Guess the number" Send is reached after closing the keyboard), VoiceOver and TalkBack.

## Known limits

- **A confirmed answer cannot be changed.** Concept D had "Change answer"; the server keeps the first. Before sending, another tap changes it.
- **A vote for somebody's question has no confirmation.** The number comes from the server, but which votes are yours is remembered by this tab only. A small addition to the messages would solve it; it needs your approval.
- **Closing the tab loses an answer that was not confirmed.** Reloading does not. The page asks people to keep it open.
- **A phone page opened before this release** must be reloaded before it can answer, and says so. Do not release during an event.
- The Portuguese was not yet read by a native editor. That is step 10, and mandatory.

## Verification

| Check | Result |
|---|---|
| Unit and integration tests | 173 pass, 0 fail |
| `check-phone.ts` (new): 28 behaviours, 235 screens for width, cut text, touch size, contrast, names and headings | all pass |
| WebKit: the same screen audit | 141 screens, 0 findings |
| `check-stage.ts`, `check-projector.ts`, `check-presenter.ts`, `check-workspace.ts`, `check-editor.ts` | all pass |
| `check-dataviz.ts` | passes, in one run |
| `check-type-floor.ts` | 660 stages: 589 at or above the floor, 71 announced, 0 silent, 0 clipped. Same as step 6 |
| `capture-stage.ts` text audit | 1,285 stages, 0 findings |
| Container build with both ignore files | starts, roles are separated, compressed files arrive |

The pictures are 470 screens with no finding in the same audit.

Three expectations in older checks were about the old phone page (its class name, its closing sentence, and that it loads no display font). They now describe the new one.

## Try it

`npm run build`, then `npm start`. Pictures: `node design/tools/capture-phone.ts <dir>`. Videos: `node design/tools/record-phone.ts <dir>` and `node design/tools/record-live.ts <out.mp4>`.
