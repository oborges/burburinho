# Results and later edits

Status: **parts 1 to 3 are built.** The editor in step 5, the server in step 6, and session snapshots in step 8, with the database change approved on 2026-12-19. Nothing is deployed.

## The problem

Until step 8 the server stored what each person sent (`responses.payload`) and nothing about the slide as it was then. Results were calculated from those answers and **the slide as it is now**, so an edit made after people answered changed old results without a word. That is still true for sessions from before (legacy sessions, part 3):

| Edit after people answered | What happens to old results |
|---|---|
| Ranking: add an item | First place is worth one point more, for everybody, in every past session |
| Ranking: remove an item | Its points vanish and all other places lose a point |
| Multiple choice: remove an answer | Its votes vanish, and every percentage changes |
| 100 points: remove an item | Its points vanish, and every share changes |
| Scales: change the range | Ratings outside the new range leave the distribution but stay in the average |
| Guess the number: change range, step or target | The distribution and "within range" are counted again |
| Quiz: change the right answer | Scores keep the old points while the chart marks another answer as correct |
| Pin on image: change the image | Old pins point at places on another picture |
| Delete a slide | Its answers stay in the database, but no screen shows them |

It affects every type with a structure, not only ranking. Part 1 therefore covers all of them.

## Part 1 · What the editor does now

**A slide with answers keeps its structure. A structural change goes to a new slide.**

1. When the editor opens it asks which slides have answers, `GET /api/presentations/:id/answered`. If somebody answers after that, the server refuses the change (part 2), the slide goes back and the dialog opens (`src/web/app/editor/deck.ts`).
2. One function, `invalidatesResults(before, after)` in `src/shared/editing.ts`, decides whether a change is structural. Every edit in the editor passes through it, wherever it was made: canvas, inspector, sentence, keyboard or command palette.
3. A structural change to an answered slide does not happen. A dialog says how many people answered and offers **Change a copy**: a new slide right after, with a new id, the edit applied and no answers. The original stays as it was, with its results.
4. Several refused edits are asked about one after the other. The editor does not close or start presenting while a question is open, so no edit is lost behind it.
5. Wording can still be corrected, because a typo fix is the most common edit. The inspector says that past answers will show under the new words.
6. How results are drawn (dots, bars, donut, numbers) and what applies only to future answers (skipping, entries per person) stay free: they do not change past results.
7. Deleting an answered slide asks first and says that its results leave the results page. Moving an answered quiz question past a leaderboard asks first, because it changes the standings on it.

## Part 2 · What the server does now

**The check and the change are one step.** `presentations.change` in `src/server/db.ts` opens a write transaction (`BEGIN IMMEDIATE`), reads the stored presentation, counts the answers, applies the rules and writes. There is no `await` inside, so no answer and no other save can come between. It is the only function that updates a presentation.

`PUT /api/presentations/:id` accepts two new optional fields and can answer `409`. Nothing is stored in that case, not even the harmless part of the edit.

| Sent by the editor | Meaning |
|---|---|
| `base` | The `updatedAt` this edit started from. Every save gets a later one, also within the same millisecond |
| `agreed.deleted`, `agreed.order` | Answered slides the author agreed to delete; an order that changes past leaderboards and was agreed to |

| `409` body | When | What the editor does |
|---|---|---|
| `conflict: "answered"`, `slides: [{ slideId, kind, people }]`, `answered` | `changed`: another structure on an answered slide. `deleted`: not agreed. `standings`: not agreed | Puts those slides back, stores every other edit, and asks about each refused one |
| `conflict: "stale"`, `current` | `base` is not the stored version: another tab or person saved | Joins both versions slide by slide and stores the result. A slide changed in both stays as the other tab left it, and mine is kept as a copy after it. If `current` is my own save whose reply was lost, nothing is joined |

A client that sends neither field, such as a tab opened before this version, is still checked for answers. The rules are the ones of part 1: `src/shared/conflicts.ts` calls `invalidatesResults` and `changedStandings`.

**An answer belongs to the question it was given to.** The server sends every phone an opaque `revision` with the question, and the phone sends it back with the answer (`src/server/revision.ts`).

| Question | Answer |
|---|---|
| What changes it | Anything a participant reads or chooses from: the question, the answers and their order, ranges and their labels, budget, image, one or several choices; for a quiz also its time and scoring. Also another slide, another session, and deleting a slide's answers |
| What does not | The right answer, the target and the tolerance. A mark that moves while nothing on the phone changed would tell people that the right answer was edited. Also charts, upvoting, skipping and how many answers one person may send |
| Can it give anything away? | It is an HMAC keyed with the session id, which phones never receive. Nobody can guess the hidden answers of a quiz by trying texts |
| Another revision | Refused with `code: "changed"`. Nothing is stored |
| No revision, as from a page opened before this version | Refused with `code: "outdated"` and "Reload it, then answer again." **Never accepted**: the server cannot tell what was on that page. `asked`, the mark of step 6, did not cover wording and is ignored |
| The same answer sent again after it was accepted | Confirmed, whatever happened to the question since. This is checked first, by the answer's `id` |
| A question edited and edited back | The same question, so the same revision. Nothing is stored to calculate it, and it survives a restart |

**Counting.** `GET /api/presentations/:id/answered` → `{ [slideId]: people }`, for the logged-in presenter only.

Tests: `src/server/saves.test.ts` (real server: refusal, deletion, order, eight saves at once, answers racing with edits in both orders, restart) and `src/web/app/editor/deck.test.ts`.

### What was open, and part 3 closed

Results of a deleted slide can be viewed; a deleted slide that comes back is compared with its newest shown version; wording and the "gained" column of a leaderboard no longer follow the slides of today.

## Part 2, on the phone (step 7)

`src/web/audience/outbox.ts` holds the answers that left the person's hands and are not confirmed. It is pure and tested.

| Moment | What happens |
|---|---|
| Sent | Kept with its id, slide, revision and content. The screen says Sending |
| `ack`, or the id is in "my answers" of a state message | Confirmed. Only now the screen says so |
| Connection lost, page reloaded in the same tab | Kept (`sessionStorage`). After the next state message it goes out again **exactly as it was** |
| Slide, question version or session is another one by then | The server refuses it. It leaves the phone and the person is told which question it was |
| No reply for 6 seconds | "No confirmation yet" with Try again: a new connection, the same id |
| The server could not save it | It stays, with Try again |

The phone never changes an answer's slide or revision. Closing the tab loses an answer that was not confirmed, and the page says to keep it open.

### Votes on other people's texts (step 9)

- The phone shows a vote as given only when the server says so, in its reply or in the next state message (`votes`: this person's own, nobody else's).
- The request says how the vote should stand (`on`) and has a number (`from`, `n`). Sent again it changes nothing. One that arrives after a newer one is not applied.
- An unconfirmed vote waits in the tab, also through a reload, and goes out again after reconnecting. If the slide moved on or the votes are closed, the server refuses it and the person is told.
- The server stores the vote before anybody sees it. Pages from before send no `on`, and still toggle.

## Part 3 · Each session keeps its own deck (built in step 8)

The first proposal wrote a row when a slide got its first answer. That loses everything that never gets one: text slides, leaderboards, the opening, questions nobody answered, and the order they were in. This design replaces it.

### What has to be true

1. A session's results show every slide it had, in its order, including slides with no answers.
2. Editing, deleting or reordering the presentation later changes nothing in a past session: not its results, CSV or leaderboards.
3. If the presenter edits during a session, the session keeps what the room really saw.
4. A session from before this change says so, and is never shown as if its original slides were known.

### What is stored

```sql
CREATE TABLE IF NOT EXISTS session_decks (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id),
  format INTEGER NOT NULL,        -- 1
  started TEXT NOT NULL,          -- title, theme and all slides in order, when the session started
  latest TEXT NOT NULL,           -- the same, after the last edit made while the session was open
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_shown (
  session_id TEXT NOT NULL REFERENCES sessions(id), slide_id TEXT NOT NULL, version INTEGER NOT NULL,
  slide TEXT NOT NULL,            -- this slide exactly as it was on screen
  shown_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, slide_id, version)
);
ALTER TABLE responses ADD COLUMN slide_version INTEGER;  -- which shown version was answered; null in older rows
```

Speaker notes are left out of all three: results do not need them. Images stay as addresses into `uploads/`, so an upload that a session mentions must never be deleted.

### When it is written

| Moment | Written |
|---|---|
| First person joins, or the presenter leaves the opening slide, whichever is first | `session_decks` with `started` = `latest`. Opening the presenter window alone creates a session today, so that moment is too early |
| A slide comes on screen | `session_shown` version 1, unless the newest version is identical |
| The slide on screen is edited | A new version. Edits less than 2 seconds apart that nobody answered replace the last one, so typing does not create hundreds |
| Any edit while the session is open | `latest`, in the same transaction as the save (`presentations.change`) |
| An answer | `responses.slide_version`, in the same transaction as the answer |
| New session, or the presentation goes to the trash | Nothing more is written to the old one |

### How a past session is read

One function, `sessionDeck` in `src/server/session-deck.ts`, is the only source of slides for results, CSV and leaderboards:

1. **Order:** `latest`. A slide that was shown and then deleted during the session goes back after the slide it followed in `started`, marked as removed during the session.
2. **Content of a slide:** the words of the last version that **was answered**. Among versions with those words, the newest says how the chart is drawn. Only a slide without answers shows its newest version on screen; one that was never shown, the one in `latest`, marked as not presented. A later version nobody answered never stands over answers given to another one (corrected after the review of step 8).
3. **Leaderboards** add up the quiz questions before them in this deck. Later edits cannot reach it, so old totals cannot move.
4. **Several versions with answers:** structure cannot change once there are answers (part 2), so the chart can add them up, and it says that it does. Below it every version stands with its own words and its own numbers.
5. **One answer:** the Participants table and the CSV read each answer with the version it was given to (`responses.slide_version`), question and labels. In the CSV the columns and rows are the same; "Slide" and "Answer" differ only for answers to a question whose words changed.
6. **What counts as words** is `wordsOf`: the question, every answer, statement or item label, and the labels of scales and axes.

### What is still protected, and what no longer asks

An answer is **guarded** when an edit of the presentation could still reach it: it belongs to the session that is open, or to a legacy session. Only guarded answers stop an edit.

| Answers in | Changing the structure, deleting, moving a quiz | Why |
|---|---|---|
| The open session | Asks, as in parts 1 and 2. The dialog adds that starting a new session frees the slide | The room is still using it |
| A session that was ended but not replaced | Asks | Resume session can continue it |
| A closed session with its own deck | Nothing asks | No edit can reach it |
| A legacy session | Asks, with the old words: deleting hides its results | It still reads the slides of today |

`GET /api/presentations/:id/answered` keeps its shape and counts guarded answers. `GET /api/presentations/:id/guarded` adds which of them are legacy: `{ people: { [slideId]: n }, legacy: [slideId] }`. The `409` body has the same optional `legacy` list.

### Behaviour worth knowing

- **After End, edits are for next time.** They do not enter the ended session. Resume session goes on with the slides as they are at that moment.
- **A session that nobody ends stays open**, and edits made meanwhile still reach its order and its unpresented slides, though never a slide as it was shown. Opening the presenter window later does not close it; New session does.
- **A slide deleted during a session** stays in its results, marked, at its place. A deleted quiz question leaves the leaderboards of that session, as the room saw.
- **Going back to the opening before anybody joined** forgets what was shown: a rehearsal is not part of the session.
- **Old sessions with a deleted slide** could make the results page and the CSV fail with an error in step 7. They open now, and the page counts the answers it cannot show.
- **On stage, while the session runs,** answers already given show under the words on screen now, as before: correcting a typo must not empty the chart. The results afterwards separate the versions.
- **The workspace cover** shows results only when the question still has the structure and the words people answered.

### Sessions from before

A session without a `session_decks` row is a **legacy session**. Its original slides cannot be reconstructed, and nothing tries to. It keeps working as it does today, from the current slides, and the results page says: "This session is from before Burburinho kept a copy of the slides. Its answers are shown with the slides as they are today." Answers whose slide no longer exists are counted in one line instead of being left out silently. The CSV says nothing about it and keeps its eight columns and its rows (decision of 2026-12-19).

A session that is open while the server is updated, and already has people in it, stays a legacy session to its end. Half a history would be worse than none.

### Safety

- Only additions: two tables and one nullable column. No existing row is changed. Older versions of the app ignore all three, so a rollback needs no migration; sessions held or continued during a rollback are legacy sessions, known by answers without a version.
- SQLite stays. A deck of 25 slides is about 15 KB per copy, without images.
- If a snapshot cannot be written, the answer is still accepted, the error is logged, and the session is marked as legacy. Answers of the room come first.

### Tests

| What | Where |
|---|---|
| All 14 types with and without answers, in order, after the presentation is reordered, changed, emptied, renamed, sent to the trash, restored, and after a restart: results and CSV byte for byte the same | `src/server/snapshots.test.ts` |
| Live edits of wording, a slide deleted on screen and brought back, a new session and a restart in the middle, End and Resume, rehearsal, a copy that cannot be written | The same file |
| Order and versions, without a server | `src/server/session-deck.test.ts` |
| A database of the first release, the fixtures, and any database given by name: opened by step 7, by step 8, and by step 7 again, always on temporary copies. Old rows, results and CSV are compared | `node design/tools/check-migration.ts [database...]` |
| One database that goes step 7, 8, 7, 8 while people answer | The same tool |

### Decided

1. The CSV keeps its format: no version column, no explanatory row. Notices appear only on the results page.
2. Questions about deletion and order disappear only where the session has its own copy.
