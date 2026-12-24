# Phase 6 · Step 2b · Projector isolation and data privacy by role

Date: 2026-12-19. Scope: server projections, authorization, a projector screen, integration tests. No redesign.

## In short

- Both review findings were real. Phones received speaker notes, and a phone could read its own points, and so whether its answer was right, before the reveal.
- The server now builds a separate, typed message for each role, field by field. Nothing private is sent and then hidden by the client.
- The projector is its own read-only connection with its own signed link.
- Testing also turned up seven other problems, listed below. All are fixed.

## Findings

Reproduced over real sockets on the Step 2 code before any change.

| # | Finding | Result | Fix |
|---|---|---|---|
| 1 | `publicSlide()` kept speaker notes in the phone message | **Confirmed** | `publicSlide()` removed. Phones get an allowlist per slide type |
| 2 | `AudienceState.mine` disclosed points before the reveal | **Confirmed**: 1000 points readable while the question was open | `mine` is now only `{ id, elapsedMs }` |
| 3 | A leaderboard shown after a quiz that was never revealed disclosed its scores | New | Unrevealed quizzes are left out of what the room gets. The presenter still sees them |
| 4 | Upvoted texts sent the voters' internal ids to the author's phone | New | Only a number is sent |
| 5 | Other people's answers reached phones while results were hidden | New | Sent only while results are visible. Upvoting pauses too |
| 6 | Without a password, knowing a presentation id made anyone the presenter | New | Without a password, only a local browser on the server's computer can present |
| 7 | A single `null` message from any client stopped the server | New | Invalid messages are ignored. Internal errors are no longer described to clients |
| 8 | Removing the current slide while live could show the next quiz already revealed | New | The room follows the slide by id. A replacement starts from its beginning |
| 9 | Restarting the server forgot "results hidden" and revealed an open quiz | New | These flags are saved with the session. An interrupted question waits for the presenter |

Two interface bugs were fixed on the way:

- **From Step 2, my regression:** the phone's 2×2 grid dots and the borders of quiz options had lost their colour. A test now blocks that variable name.
- Phones said "Not this time" to everyone on leaderboard slides.

## Who sees what

"Reveal" is the quiz reveal. "Visible" means results are not hidden with H.

| Data | Presenter | Projector | Phone |
|---|---|---|---|
| Speaker notes | Yes | Never | Never |
| Other slides, past or future | Yes | Never (only how many) | Never (only how many) |
| Current question and options | Yes | Yes; quiz options once the question opens | Same |
| Result distributions and texts | Always | While visible; otherwise `null` | Never, except the texts people can upvote |
| Open-ended and Q&A texts | Always | While visible | While visible and upvoting is on |
| How many joined and responded | Yes | Yes | Yes (sent; shown on screen in step 7) |
| Quiz: how many answered | Yes | Yes | As the count above |
| Quiz: correct answer | Always | From the reveal | Never sent as a field |
| Quiz: distribution | Always | From the reveal | Never |
| My own correctness and points | n/a | n/a | From the reveal |
| Guess the number: target, "within range" | Always | Once responding is closed and results are visible | Never |
| Leaderboard | Top 8, all quizzes | Top 8, revealed quizzes only | My total and rank only |
| Other people's names and avatars | On the leaderboard | On the leaderboard | Never |
| Participant, session and presentation ids | Presentation id | Never | Never |
| Login cookie value, projector token | Never in a message | Never in a message | Never in a message |

Text answers on an open or Q&A slide carry a random id per answer, which upvoting needs. It does not identify the author, and no message links the two.

## Architecture

| File | Role |
|---|---|
| `src/shared/protocol.ts` | Every message type. Nothing client-facing for projector or phone extends a stored type |
| `src/server/projections.ts` | Pure functions from a room to `PresenterState`, `ProjectorState`, `AudienceState`. One visibility rule, `roomSeesResults`. A new slide type does not compile until it says what each role sees |
| `src/server/auth.ts` | Presenter check, projector tokens |
| `src/web/app/RoomStage.tsx` | The stage with join card, countdown and reactions, shared by presenter and projector so they cannot drift |
| `src/web/app/Projector.tsx` | The projector screen |

**Why not filter the old object.** Stored slide settings can hold any key an editor ever saved. Copying and deleting known secrets misses the next one; writing out allowed fields does not.

**Projector link.** An admin-only request, `POST /api/presentations/:id/projector`, returns a signed token for one presentation, valid for 24 hours. The browser opens `/app/projector#token`. The part after `#` is not sent in page requests or server logs, and the page moves it to the tab's storage at once.

**One connection, one role.** The first message sets the role and it cannot change. A projector connection refuses every later message, even if the browser also holds the presenter login.

## Behaviour changes to review

1. **Open projector** and **Copy projector link** are new in the presenter controls. The presenter screen otherwise looks the same.
2. The join card (I) is now shared state, so it also changes the projector.
3. Hiding results also hides other people's answers on phones.
4. The notes panel says: "The projector never shows notes. If you share this window, people will see them."
5. Deleting a presentation now ends it for everyone connected.
6. Without a password, presenting works only at `localhost` on the server's computer.

Kept as before: H does not hide a quiz reveal or a leaderboard, and going back to an answered quiz shows its answer.

## Message contract and compatibility

| Before | Now |
|---|---|
| `presenter-state.aggregate`, `live.sessionId`, full presentation | `results`; no session id; presentation without timestamps |
| `audience-state.quizResult`, `aggregate`-shaped `shared`, full records in `mine` | `standing`, typed `shared`, `{ id, elapsedMs }` |
| no projector | `hello-projector`, `projector-state` |
| no counts on phones | `counts: { participants, responded }` |

- **This is not purely additive.** Renamed fields mean that pages opened before an update must be reloaded. Do not update the server during a session.
- **Servers without a password.** A container or proxied server without `BURBURINHO_ADMIN_PASSWORD` can no longer be used to present. Check that the deployed app has one before the next deployment. I did not look, because that would mean reading deployment settings.
- **Database.** One optional column, `sessions.live`, is added at start. Presentations, results and CSV are unchanged. I ran new → Step 2 → new code on one database and all three opened it.

## Test results

| Check | Result |
|---|---|
| `npx tsc --noEmit`, prototypes typecheck | Clean |
| `npm test` | 98 of 98 pass, 25 of them integration tests of the roles |
| `npx vite build` | Passes |
| Token contrast | 113 pairs, 0 below target |
| `check-stage.ts` | All pass |
| `check-projector.ts` (new, real browser) | 10 of 10 pass. The projector draws every slide the same as the presenter's stage, in all four themes |
| Layout audit | 951 renders, 0 findings (run before the last change, which only added the "no password" message) |
| Container, both ignore files | Builds and serves all three roles. Tests no longer ship in the image. Images removed afterwards |
| Phone | Checked at 390×844 by viewport emulation, every slide type |

Not tested: a physical phone or projector, the pop-up window itself (the check confirms the address it is given, then opens that address), and load.

`src/server/live.test.ts` starts the real server on a temporary database and reads the raw frames of each role. Every private value in its synthetic deck is marked, and every frame received by a projector or phone is checked for those marks, for internal ids, and against a list of allowed fields.

| Requirement | Covered by |
|---|---|
| All 14 slide types | One isolation test per type |
| Initial connection, reload, reconnection | Reload compared with the open screen in every quiz phase; server restart |
| Voting open and closed, results hidden and visible | Per type |
| Quiz lobby, countdown, answering, reveal | Both quiz types. Right and wrong answers are indistinguishable until the reveal |
| Read-only projector | 15 commands refused, with and without the presenter login; room unchanged |
| Role authorization | Forged, altered, expired, other-presentation and missing tokens; presentation id alone; no password |
| Counters | Two tabs, two answers, resends, people leaving |
| Session reset and end | New session, deletion |

To check that the tests can fail, I put six leaks back one at a time: spread settings, hidden results, early correctness, points, projector commands, forgotten unrevealed quiz. Each made at least one test fail.

## Remaining limits

1. **Sharing the presenter window shows what is in it**, including the notes panel. Use the projector window for the room.
2. **A projector link cannot be revoked one at a time.** Anyone holding it can watch for 24 hours. It ends early only if the presentation is deleted or the signing secret changes.
3. Login attempts and join codes have no rate limit. Anyone with the 8-digit code can join; that is by design.
4. Presentation titles go to phones, as before.
5. Uploaded images are public to anyone who has their address. The names are random.
6. One person can join as several by using several browsers.
7. People operating the server can read everything in the database, including names and answers.
8. The presenter's own screen still hides results when H is on. The server sends them, and the console in step 6a will show them.

## Decided after review: Guess the number (2026-12-19)

The room learns the target only when **responding is closed and results are visible**. Before, visible results were enough, so the projector could show the answer while people were still guessing.

| Responding | Results | Projector: histogram, mean, median | Projector: target and "within range" |
|---|---|---|---|
| Open | Visible | Yes | Withheld (`null`) |
| Open | Hidden | No | Withheld |
| Closed | Hidden | No | Withheld |
| Closed | Visible | Yes | Yes |

- The rule is one function, `guessTargetShown`, used by the server and by the stage.
- The presenter always receives the target. The presenter's stage follows the same rule as the room's, so sharing that window does not give the answer away; the notes panel (N) prints the target.
- Reopening responding withholds it again. People who already saw it have seen it.
- **A new session now reopens responding.** "Closed" used to carry over, which would have shown the target before the first guess.
- **Still possible:** "closed" also carries over from slide to slide, as it always has. If you close responding on one slide and move to a Guess the number slide without reopening it, both conditions hold and the target shows. Reopen responding before you arrive.
- Phones never receive the target.
