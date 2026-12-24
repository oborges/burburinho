# Before a release

Open items that no test on one computer can close. A release waits for all of them. Nothing here blocks the next design step.

| Item | What closes it | State |
|---|---|---|
| **QR codes in a real room** | The compact and the large code, scanned from the front and the back row with at least three phones (old and new, iPhone and Android), on Paper and Night, on a physical projector | Open. Only size and sharpness were measured: smallest module 3.0px at 1280×720 |
| **Reading the slides from the back** | A person in the last row reads the question, the answers and the percentages of a normal and of a long slide, on Paper and Night, with the lights on | Open. Text sizes are checked against the approved floor, in emulation |
| **The participant page on real phones** | Join, answer every type, lock the phone during a vote and come back: iPhone Safari and Android Chrome, on mobile data. The keyboard over each text field and over the number field, above all on iPhone, where the page does not shrink. VoiceOver and TalkBack used by a person | Open. Step 7 was checked in desktop Chrome with an emulated phone and in the WebKit of a Mac. Neither is a phone |
| **Many people at once** | A load test of the server: join wave, vote wave, reconnection of everybody, with response times and memory, on the machine size that will be used. Never against production without saying so first | Open. **No number of concurrent people may be promised before it.** Drawing 5,000 dots is another measurement |
| **The slow reveal** | `check-dataviz.ts` passes 20 times in a row on the computer that presents, with its limits unchanged (at least 50 frames a second, no frame over 60 ms) | Open. See below |
| **The Portuguese texts** | A native speaker of Brazilian Portuguese reads every text in its screen (`design/reviews/phase6/step-10.html`), and the sign-in message added later (`login.wait`), and the changes are applied | Open. Written by a machine and checked by tests; neither counts as this review |
| **Where the data is stored** | The database and the images are on a disk that survives a new container, and one restore was tried there (INSTALL.md) | Decided: SQLite and a local folder. Check at deploy time |
| **The presenter password** | The deployed app has `BURBURINHO_ADMIN_PASSWORD`; without it, presenting works only on the server's own computer | Check at deploy time. Also `BURBURINHO_SECRET`, and `TRUSTED_PROXIES` behind a proxy. Sign in on the presenting computer before the event |
| **Pages opened before the release** | A phone page from before answer revisions is refused with "Reload it, then answer again". Do not release during an event | Check at deploy time |

## The slow reveal: evidence so far

One reveal in about forty has a frame over 60 ms, mostly in a browser that just started. The page is what stalls: a second browser beside it never missed a frame. `node design/tools/trace-reveal.ts 40` catches them and prints what ran. Add each run here.

| Date | Run | Over 60 ms | What the trace said |
|---|---|---|---|
| 2026-12-19 | `check-dataviz.ts` × 6, 36 reveals | 1 (122 ms, 400 people) | Not traced |
| 2026-12-19 | New browser each time with a control, 144 reveals | 5, in 2 of 16 starts | Main thread busy; control and Node not |
| 2026-12-19 | Traced, 90 reveals | 1 (90 ms, 400 people) | Main thread had the processor for 38 of 92 ms |
| 2026-12-19 | Traced, 80 reveals, after step 7 began | 0 | Nothing to trace. This does not close the item |
| 2026-12-19 | `check-dataviz.ts` once, at the end of step 7 | 0 | Not traced |
| 2026-12-19 | `check-dataviz.ts` × 4, at the end of step 8 | 1 (175 ms, 400 people) | Not traced. Charts unchanged since step 7; 107 of 108 ms before drawing |
| 2026-12-20 | `check-dataviz.ts` once, at the end of step 9 | 0 | Not traced. One run does not close the item |
| 2026-12-20 | `check-dataviz.ts` once, at the end of step 10 | 0 | Not traced. One run does not close the item |
| 2026-12-20 | `check-dataviz.ts` once, at the end of step 11 | 0 | Not traced. One run does not close the item |
