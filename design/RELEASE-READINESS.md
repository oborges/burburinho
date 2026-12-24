# Release candidate 1.0.0-rc.2

**Since rc.1**, from the first real use:

- A new presentation starts with a quiz, and quizzes come first in the list of slide types.
- Word cloud with a limit: one field for each word and one button. Before, people wrote three words in the only field, it counted as one, and the phone asked for more. The server never took more than the limit.
- A single choice is sent with the tap, as in a quiz. Several choices, scales, ranking and typed answers keep their button.
- Six more themes. An older version shows them as Paper and changes nothing that is stored.

The numbers below are from rc.1 where they do not say otherwise.

2026-12-20. Development of version 1.0 is complete and frozen. Everything is committed on this computer only. Nothing was pushed, provisioned or deployed.

**Verdict: the release candidate passes every automated check. It can be installed for a trial.** Before a real event, people still have to do the checks in section 4 and the load test. Before publishing the source, read section 8.

Added since portability step 1: backups kept out of Git and of the image, Compose tested for real, a limit on wrong passwords, the licence and its notices, and a clean copy of the source to publish.

## 1. What was removed, and why

| Removed | Why |
|---|---|
| The old palette, font, buttons and fields in `src/web/common/styles.css` | No screen used them. The page behind each screen now takes its colour and font from the design system |
| `src/web/app/app.css` | Its four rules belonged to screens replaced in steps 3 to 6 |
| Old chart rules in `workspace.css`, and three unused rules in `system.css` | Nothing had those classes |
| `Avatar`, `ProgressBar`, `ResultsTable`, `ToolbarSeparator` | Seen only in the showcase. The first three showed features the product does not have, or duplicated what the results page draws |
| The symbols of the slide types in `src/shared/slides.ts`, two of them emoji | The screens use the drawn icons since step 5 |
| `THEMES`, `LOCALES`, `PluralKey`, `fmtCode`, `audienceState`, `dotsDrawn`, `sunflowerDot` | Not used by the product |
| Unused imports and parameters, in six files | Dead code. The type check now refuses new ones |
| `design/capture.ts`, `design/tools/contact-sheets.ts` | Tools for screens that no longer exist, and for one finished review. Both are in the git history |

**Kept on purpose**
- The names `daylight`, `midnight`, `meadow` and `ember`. Saved presentations contain them.
- `Checkbox` and `RadioGroup`. No screen uses them today, but they are the basic controls of the approved design system.
- What an old phone page or an old session needs to be refused or read correctly.
- Reactions and participant pictures, which are emoji by design. No other emoji is left in the interface.

No text is written directly in a screen; a test checks it.

**Did a screen change?** All 305 screens were captured before and after. 273 are identical to the pixel. The other 32 differ because of random join codes, random participant pictures, a message that fades, or text rounded by one pixel in either direction. None comes from the cleanup.

## 2. Test results

Run on 2026-12-20 in Chrome on this Mac, unless the table says otherwise. Repeated for the release candidate: unit tests, types, contrast, `npm audit`, build, workspace, projector, presenter, phone, reliability, the sign-in screens in Portuguese, and the containers. The others ran after portability step 1. What changed since then does not touch charts, slides, the editor, results or stored data.

| Check | Result |
|---|---|
| Unit and integration tests | 216 pass, 0 fail, 0 skipped |
| Type checks: the app, the design system and the prototypes | No errors |
| Colour contrast of the tokens | 113 pairs, 0 below target |
| Slides, projector and presenter (`check-stage`, `check-projector`, `check-presenter`) | All pass |
| Workspace, editor and results (`check-workspace`, `check-editor`, `check-results`) | All pass, for all 14 slide types |
| Old data and rollback (`check-migration`) | All pass |
| Lost and stalled connections (`check-reliability`) | 13 of 13 |
| Participant page (`check-phone`) | 35 behaviours, 250 screens, 0 findings |
| Participant page in Safari's engine (`webkit`) | 100 screens, 0 findings |
| Text size on the stage (`check-type-floor`) | 660 slides: 589 at or above the floor, 71 announced to the presenter, 0 silent, 0 clipped. The same as before |
| Text on the stage, both languages (`capture-stage`) | 1,288 slides, 0 findings |
| Charts, 10 to 5,000 dots (`check-dataviz`) | Passed once. The 20 runs in a row are still open |
| Every screen in Portuguese (`capture-portuguese`) | 305 screens, 0 texts outside the dictionaries. Run after step 11 and not repeated: portability step 1 changed no interface text |
| Known vulnerabilities (`npm audit`) | 0 |
| Production build and `npm start` | Builds, starts, and works with a password |
| Container, with `.dockerignore` and with `.ceignore` | Both build and start. Phones, projector and presenter stay separated |
| Container replaced, without a volume | **All presentations are lost** |
| Container replaced, with a volume | All presentations are still there |

Not covered by any of these: real phones, real assistive technology, a real projector, a real network and many people at once.

## 3. Known limitations

- **One server process.** Live rooms are in its memory. Two copies of the server would split a room in two.
- **No tested number of people.** Drawing 5,000 dots is a rendering test, not a capacity.
- **A confirmed answer cannot be changed.** Decided for version 1.0.
- **The limit on wrong passwords is per address.** Somebody with many addresses can still guess, so the password must be long and random. While somebody on the same network is guessing, a new browser may have to wait to sign in. One that signed in before does not.
- **One presenter password for everybody.** No accounts. Whoever has it sees every presentation, result and note.
- **"Visíveis apenas para você"**, beside the notes, promises more than that. It was applied as decided. "Nunca no telão" would be exact.
- **A projector link** works for 24 hours and cannot be cancelled alone.
- **One reveal in about forty** has a slow frame, mostly in a browser that just started.
- **Sessions from before step 8** have no copy of their slides. They are shown with the slides of today, and the page says so.
- **The CSV is in English**, in both languages of the interface.
- **The language follows the browser.** There is no setting. Other languages see English.
- **The presenter's number tile** says "Envio: Aberto" instead of "Recebendo respostas", which does not fit.

## 4. Open checks on devices and accessibility

A person has to do these. Details are in [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md).

| Check | What is needed |
|---|---|
| iPhone, Safari | Join, answer every type, lock the phone during a vote and return, on mobile data. The keyboard over each field |
| Android, Chrome | The same |
| VoiceOver and TalkBack | A person completes a session with each |
| Projector, keyboard only | A presenter runs a session without a mouse |
| QR codes | Three phones, front and back row, Paper and Night, real projector |
| Reading from the back | Last row, normal and long slide, lights on |
| Slow reveal | `check-dataviz.ts` passes 20 times in a row on the presenting computer, limits unchanged |
| Portuguese | A native speaker reads every text in its screen. Your terms are applied, but this review has not happened |

## 5. Standalone installation

```bash
cp .env.example .env
```

Set `BURBURINHO_ADMIN_PASSWORD` and `PUBLIC_URL` in `.env`, then:

```bash
docker compose up -d
```

Everything else is in [INSTALL.md](../INSTALL.md): without Compose, own folders, HTTPS, backup, restore, update.

**Before replacing a running installation:** copy its data first. Deploy when no session is running. Phone pages opened before the release ask for a reload. Keep `BURBURINHO_SECRET`, or logins and projector links end.

### What portability step 1 added

| | |
|---|---|
| Settings | Read in one file (`src/server/config.ts`), listed in `.env.example`. Every earlier name works as before |
| Storage | A chosen path that is missing or cannot be written stops the start, with the reason. Nothing is saved elsewhere. The start names the database, and says when it is new |
| Stop | On SIGTERM and SIGINT: nothing new is taken, running requests finish, connections close, SQLite closes. 8 seconds at most |
| `/healthz` | `{"status":"ok"}`, or 503. Nothing else |
| Container | One image without cloud packages. It can run as any user on a new volume. `compose.yaml` uses an ordinary user and a read-only container |

**Three changes to know about**
- A custom `BURBURINHO_DB` in a folder that does not exist was created silently before. Now it stops the start.
- An empty `BURBURINHO_DB` made SQLite use a temporary database. Now it means "not set".
- In a container, the QR code no longer offers the container's own address, which no phone could open.

### Tested in real containers (Podman)

`node design/tools/check-container.ts` repeats all of it.

| Check | Result |
|---|---|
| Fresh installation, ordinary user, read-only container | Passed |
| Stop with a presenter and a phone connected | Clean exit in 0.2 s. Before: killed after 10 s |
| Stop while 40 people answer, with a save and an upload under way | Both finished. The 20 confirmed answers were stored. The other 20 arrived again after the restart. Each counted once |
| A request that never ends, a phone out of reach | Stopped after 8 s, exit code 0 |
| Restart, replacement, kill without warning | Presentation, answer and image are there |
| Volume, and a folder of the computer | Data survives a new container |
| Backup and restore with the commands of INSTALL.md | Exactly the same state, also in an empty volume. A broken archive is refused before anything is deleted |
| Custom `BURBURINHO_DB`, as administrator and as ordinary user | Passed |
| Missing disk, folder of another user | Does not start, says why |
| **`compose up -d` itself** (Docker Compose 5.8.1 on Podman 6.1) | Passed: first start builds the local source and fetches no Burburinho image, healthy, restart, new container, stop in 0.2 s, backup and restore, a ready-made image. Not tried with Docker's own engine |

## 6. Where it can run

Any computer or cloud that runs a container **with a disk that stays**: a virtual server at any provider, a private cloud, a computer in the office. Run one copy, always on.

**IBM Cloud Code Engine, and similar services without a disk, are not suitable for version 1.0**, except for demonstrations. Their local disk disappears with the container, and SQLite must not be put in a mounted bucket ([IBM](https://cloud.ibm.com/docs/codeengine?topic=codeengine-persistent-data-store), [SQLite](https://www.sqlite.org/wal.html)). This changes only with PostgreSQL and S3 storage, after version 1.0 ([PORTABILITY.md](PORTABILITY.md)).

## 7. Blockers, and what can wait

**Blockers for any real event**

| # | Blocker | Who |
|---|---|---|
| 1 | A computer with a disk, and the address people will use, with HTTPS | You |
| 2 | Password, secret and address set, and one restore tried there | At deployment |
| 3 | iPhone and Android, real network | A person with the phones |
| 4 | QR codes and reading from the back, with the real projector | A person in the room |
| 5 | Load test at the expected size, on the machine that will be used | Before promising a number |

**Also open on your release checklist**, which says a release waits for all of its items

| # | Item | My view |
|---|---|---|
| 6 | Native Portuguese review | Blocks a public release in Portuguese |
| 7 | VoiceOver and TalkBack | Blocks any claim of accessibility |
| 8 | Slow reveal, 20 passes | Affects smoothness, not data. You could accept it knowingly |

**Blocker for an open, public release**

| # | Item | Why |
|---|---|---|
| 9 | Publish the clean copy, not this repository | Section 8 |
| 10 | Decide about limits on connections and code lookups per address | [SECURITY-BACKLOG.md](SECURITY-BACKLOG.md). The limit on wrong passwords is built |

Closed: the licence file, and the limit on wrong passwords.

**After launch**
- Projector links that can be cancelled, and a chosen duration.
- Access rules for uploaded images.
- The workspace privacy mode ([PRODUCT-BACKLOG.md](PRODUCT-BACKLOG.md)).
- Changing a confirmed answer.
- PostgreSQL and S3 storage ([PORTABILITY.md](PORTABILITY.md), steps 2 to 6).
- More than one server.

## 8. Publishing the source

**What was reviewed:** every tracked file, the whole Git history (names and text), and the text, QR codes and metadata of all 2,675 tracked pictures. The 11 videos were sampled every 3 seconds.

| Looked for | Found |
|---|---|
| Passwords, keys, tokens | None, also not in the history |
| Databases, uploaded files, backups | None |
| Customer data | None. People and answers are synthetic. A real company name was sample text in the design showcase; replaced |
| Captures of other products | None tracked. They stay in an ignored folder |
| Private infrastructure | **77 early pictures show this computer's private network address.** It cannot be reached from outside |
| Names and e-mail addresses | Commits use a GitHub no-reply address with the account name |

Pictures and videos make up 300 MB, and the history keeps all of it. So publish a clean copy as a new repository, without the old history:

```bash
git archive --prefix=burburinho/ -o ../burburinho-1.0.0-rc.2-source.tar.gz HEAD
```

`.gitattributes` leaves out the pictures, the review pages and the first audit. The result is 3.6 MB. It was unpacked, installed, built and tested on its own: 216 tests pass, and the one that needs Git is skipped. The working repository, with its history, stays private.

**Published on 24 December 2026** as a clean copy: <https://github.com/oborges/burburinho>. New versions are exported the same way and added there as commits.

**Licences**
- Burburinho: AGPL-3.0-or-later, as before. [LICENSE](../LICENSE) is the official text, verified by checksum.
- Packages that ship: 26 MIT and 7 ISC. Fonts: SIL Open Font License 1.1. All texts are in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md), also in the image. A test fails when one is missing.
- Build tools (MIT, Apache-2.0, MPL-2.0, ISC, BSD) do not ship.
- Somebody who changes Burburinho and runs it for others must offer them the changed source. The interface has no link to the source yet; that needs the public address.

This is a technical review, not legal advice.
