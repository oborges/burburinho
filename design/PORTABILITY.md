# Portability: architecture and roadmap

2026-12-20. **Approved. Only step 1 is part of version 1.0.** Steps 2 to 6 are approved in principle, for after version 1.0, and are not being built. Until then SQLite is the only database and a local folder the only place for files.

How step 1 was built, and what differs from this text: [INSTALL.md](../INSTALL.md) and [RELEASE-READINESS.md](RELEASE-READINESS.md). The rest describes the server as it was before step 1.

Burburinho stays a self-hosted program that runs anywhere a container runs. PostgreSQL and S3 storage become options. SQLite and a local folder stay the default and need no configuration.

How this was made: by reading all of `src/server` and measuring it on this Mac. What is said about PostgreSQL comes from reading the SQL. It was not run against a PostgreSQL server.

## 1. Summary

| Question | Answer |
|---|---|
| Is it feasible? | Yes, without changes to the interface, the live protocol or saved data |
| Where is the work? | Not in the SQL: about 8 of 46 statements need attention. It is in the live rooms, which rely on the database answering at once |
| Does PostgreSQL allow several copies of the server? | **No.** Live rooms stay in the memory of one process |
| Does it solve the Code Engine storage blocker? | Yes, together with S3 storage. Nothing would be kept on the container's disk |
| New packages | Two: `pg` and `aws4fetch`, both MIT |
| Effort | Six steps, about 9 to 12 hours of my work, plus your reviews |

**Three things you may not expect**
1. **Azure has no S3 interface of its own.** On Azure, use the local provider on a mounted disk, or an S3 gateway (section 6).
2. **PostgreSQL is not faster here.** It is for hosting without a disk, managed backups and existing company databases. For one server with a disk, SQLite remains the better choice.
3. **The container does not stop cleanly today.** It ignores the stop signal, and was killed after 10 seconds in a test. That should be fixed whatever you decide.

## 2. What exists today

**Portable already.** No source file mentions a cloud provider. Settings are environment variables. One container image exists and needs no outside service.

**Tied to SQLite or to the local disk**

| Where | What |
|---|---|
| `src/server/db.ts` | All SQL: 46 statements, on one connection opened when the file is loaded |
| `index.ts`, `live.ts`, `workspace.ts` | 46 places call it and use the result at once |
| `index.ts` | Uploads are written to and read from a folder beside the database file |
| `snapshots.test.ts`, `design/fixtures/build.ts`, `check-migration.ts` | Open the SQLite file directly |
| `.ceignore` | Used only by Code Engine, at the root of the project |

### SQL that does not work in PostgreSQL as written

| Today | In PostgreSQL |
|---|---|
| `PRAGMA` for the journal, foreign keys and the list of columns | Not needed, or replaced by the migration table (section 5) |
| `BEGIN IMMEDIATE`, `db.isTransaction` | A normal transaction with a row lock |
| `?` for values | `$1`, `$2`. The driver converts them |
| `INTEGER` for times in milliseconds | Too small. It must be `BIGINT`, read back as a number |
| `COUNT(*)` | Arrives as text unless converted |
| `MAX(legacy)`, where `legacy` is true or false | Not allowed on true/false. Written as 1 or 0, it works in both |
| `AS startedAt` and similar names | Become lower case unless quoted. Three statements |
| `GROUP BY` in the list of shown slides | Stricter: the session must be in the list |
| `ORDER BY ... v.rowid` | No such column (see below) |
| `INSERT ... SELECT ?, 1, ?` for session copies | Needs explicit types |

### Three quiet traps

These would produce no error, only wrong results.

- **Order of equal times.** Answers are sorted by time alone. In SQLite, two with the same millisecond came back in the order they were stored. PostgreSQL promises no order. "Participant 2" in the CSV depends on this, so PostgreSQL needs a counter column.
- **JSON must stay text.** Session copies are compared letter by letter to decide whether a slide changed. PostgreSQL's `JSONB` reorders the content, so every comparison would report a change and create a new version. All JSON columns stay `TEXT`.
- **The invisible character NUL.** SQLite accepts it in a participant's name, and PostgreSQL refuses it. It has to be removed when a name is saved and when data is copied.

## 3. The real work: what "at once" protects today

SQLite answers inside the same step of the program. Nothing else can happen between a check and a change, and several rules depend on that:

| Rule | What breaks if the program simply waits |
|---|---|
| An edit cannot rewrite results people already gave | An answer arrives between the check and the save |
| A deleted answer stays deleted | "Clear slide" runs before a slower answer is stored, and the answer returns |
| One open session for each presentation | Two people join at the same moment, and two rooms are created |
| Quiz points depend on time | Waiting time is counted as the participant's time |
| A vote is not undone by an older request | Two votes read the same list, and one is lost |
| Commands apply in the order they were pressed | A slow save finishes after a newer one |
| A transaction contains only its own work | With one SQLite connection, another request could slip into it |

### Proposed solution

**One queue for each presentation.** Joins, commands, timers, answers, votes and editor saves for one presentation run one after the other. Different presentations do not wait for each other. This restores every rule above with one small mechanism.

- The arrival time is noted before waiting, so quiz points and deadlines stay fair.
- A phone still sees "confirmed" only after the answer is stored.
- `get room` is also in the queue, so two rooms cannot appear.
- The SQLite driver lets nothing else in while a transaction is open.

**Answers are stored in groups.** Answers that arrive while one write is under way go together in the next. This matters because of the round trips:

| Action | Database calls today | SQLite, measured | PostgreSQL if simply translated, calculated |
|---|---|---|---|
| Store one answer | 6 | 0.07 ms | 6 ms at 1 ms per call; 30 ms at 5 ms |
| Answers per second in one room | | | About 160, or 33 |
| Workspace with 100 presentations | 392 | 15 ms | 0.4 s, or 2 s |
| Save in the editor | 9 | 0.5 to 0.9 ms | 9 ms, or 45 ms |
| Results page | 4 | 0.3 to 2.5 ms | 4 ms, or 20 ms |

So 500 people answering together would take 15 seconds at 5 ms per call. Stored in groups, they should take well under one second. The workspace needs a few larger queries instead of 392 small ones. Both are design targets, to be measured.

The SQLite figures are from a Mac. A server's disk will be slower.

**Rejected**
- *Confirm first, store later:* fast, but breaks the promise behind "confirmed".
- *Make PostgreSQL behave as if it answered at once:* freezes every room during each call.

## 4. Database design

**One set of SQL, two small drivers.** `db.ts` keeps its functions and its SQL, written so that both databases accept it. A driver offers four operations: read many, read one, write, and run a transaction. The few real differences live in the drivers.

There is no query builder or ORM. With 46 statements, it would add a layer without removing the hard part.

```
DATABASE_PROVIDER=sqlite              sqlite (default) or postgresql
DATABASE_URL=postgresql://...         required for postgresql
BURBURINHO_DB=/app/data/burburinho.db used by sqlite only, as today
```

- Without any setting, everything works as it does now.
- `postgresql` without a URL stops the start with a clear message. So does a URL without the provider, so nobody believes they use PostgreSQL while data goes to a file.
- The URL contains a password and never appears in a log.
- Supported: the PostgreSQL versions its project still maintains. Tests use the oldest and the newest.

### Concurrency and the single server

- An editor save locks the presentation's row as well. This is a second protection, after the queue.
- The results page reads its four lists from one consistent moment.
- **PostgreSQL guards the single server.** At start, the server takes a lock in the database. A second copy waits and answers "not available yet" instead of splitting the room. SQLite has no such guard, as today.
- The lock needs a direct connection. Poolers in "transaction" mode do not support it.
- If the connection holding the lock is lost, the server stops accepting changes until it has the lock again.

**Effect on live sessions**
- No change for a running session on SQLite.
- A restart works as today: the room returns, and phones reconnect by themselves. A running quiz question goes back to its lobby.
- An update should stop the old copy before the new one takes over. Platforms that overlap both will show a short pause.
- If PostgreSQL is unreachable, answers are refused and not confirmed. Nothing is said to be saved that is not.
- Several servers would need shared rooms. That is another project and is not proposed.

## 5. Schema, data and backups

### Schema changes
Numbered steps, applied at start, inside a transaction, and recorded. PostgreSQL uses a small table; SQLite uses its built-in version number.
- The current SQLite checks become step 1. An existing file is recognised and not changed.
- Rule, as today: only additions, so the previous version can still open the database.

### Moving from SQLite to PostgreSQL
One command, included in the container, with the server stopped:

1. Open the SQLite file for reading only.
2. Refuse to start if the target is not empty.
3. Copy the six tables in order, in one transaction. Either everything arrives, or nothing.
4. Compare the number of rows and a checksum of every table, then report.

Identifiers do not change, so links, join codes and the people in each session stay the same. Logins and projector links remain valid if `BURBURINHO_SECRET` is the same.

**Going back:** the SQLite file is untouched, so return to it. What was added to PostgreSQL in the meantime would not be in it. There is no automatic way back.

### Session copies
Compatible. `session_decks` and `session_shown` are copied as they are, and so is the version recorded with each answer. Sessions without a copy stay recognisable by the same rule. The test is strict: results and CSV of every session must be **identical, byte for byte**, before and after.

### Backup and restore

| | Back up | Restore |
|---|---|---|
| SQLite | A small command using SQLite's own backup, safe while running. Copying the file alone is not safe | Stop, replace the file, remove the old `-wal` and `-shm`, start |
| PostgreSQL | `pg_dump`, or the provider's backups | `pg_restore` into an empty database |
| Files | Copy the folder or bucket | Copy it back |

Back up the **database first, then the files**. Files are never changed or deleted, so every picture the database mentions will be there. Keep `BURBURINHO_SECRET` too. A backup counts only after a restore was tried.

## 6. Uploaded files

Slides store only `/uploads/<name>`. That address stays, whatever the storage, so **no presentation changes**. The server fetches the file and sends it. The bucket stays private, and no address of a provider reaches a phone.

```
STORAGE_PROVIDER=local        local (default) or s3
STORAGE_PATH=                 folder for local
S3_ENDPOINT  S3_BUCKET  S3_REGION  S3_ACCESS_KEY  S3_SECRET_KEY
S3_FORCE_PATH_STYLE=true      added to your list
```

**Two changes to your proposal**
- **Default of `STORAGE_PATH`:** the `uploads` folder beside the database file. In the container that is `/app/data/uploads`, as you proposed. A fixed value would lose the pictures of anyone with a custom `BURBURINHO_DB`.
- **`S3_FORCE_PATH_STYLE`:** services write the bucket in the address in two different ways. One switch covers both.

Only two S3 operations are used in normal work: store and read. One more checks that a file exists, for the copy.

| Environment | Files |
|---|---|
| AWS, IBM Cloud Object Storage, Cloudflare R2, self-hosted S3 | `s3` |
| Google Cloud | `s3`, through its [S3-compatible interface](https://docs.cloud.google.com/storage/docs/interoperability) and HMAC keys |
| Azure | `local` on a managed disk or file share. [Microsoft's answer](https://learn.microsoft.com/en-us/answers/questions/1183760/s3-api-support-over-azure-blob-storage) from 2023 says Blob Storage has no S3 support, and I found nothing newer |
| On-premises | `local`, or any S3-compatible server |

**Limit:** S3 access uses fixed keys. Passwordless access through a provider's identity system would be provider-specific and is left out.

**Moving the files:** one command copies the folder to the bucket, checks size and checksum, and can be repeated. The originals stay. It is independent of the database move: either can be done alone.

## 7. Deployment

- **One image** for every environment, for Intel and ARM. All differences are environment variables.
- **Clean stop:** stop accepting work, finish pending writes, close connections, release the lock.
- **Health address** (`/healthz`), which most platforms ask for. It says only whether the server is ready.
- The container runs as the administrator user by default. It also started as an ordinary user in a test. Changing the default could lock existing installations out of their data, so it would be documented, not changed.

```
compose.yaml                    Burburinho alone, one volume. No other service
deploy/compose.postgres.yaml    adds PostgreSQL
deploy/compose.s3.yaml          adds an S3-compatible server
deploy/examples/                kubernetes, ibm-code-engine, aws, azure, google-cloud
```

Examples contain no secrets and are never used by the application. Untested ones say so. `.ceignore` is the only provider file outside `deploy/`; Code Engine needs it at the root when it builds from source. With a ready-made image it can go.

MinIO, the usual choice for a self-hosted S3 server, [stopped development of its open-source edition](https://www.infoq.com/news/2025/12/minio-s3-api-alternatives). The example should use another one, such as [Garage](https://github.com/deuxfleurs-org/garage) (AGPL-3.0, a separate service).

## 8. Packages and licences

| Package | Use | Licence | Depends on |
|---|---|---|---|
| **`pg` 8.23 (recommended)** | PostgreSQL | MIT | 6 small packages |
| `postgres` 4.3 | Alternative | Unlicense | None |
| **`aws4fetch` 1.0 (recommended)** | Signs S3 requests; Node sends them | MIT | None |
| `s3mini` 1.0 | Alternative, if `aws4fetch` is abandoned. Its last release is from August 2024 | MIT | None |
| `@aws-sdk/client-s3` 3 | Not recommended: 3 MB and 11 packages for two operations. A 2025 change also caused [problems with other S3 services](https://docs.outscale.com/en/userguide/AWS-SDK-and-CLI-Compatibility-Warning.html) | Apache-2.0 | 11 |
| `kysely`, `drizzle-orm` | Not needed | MIT, Apache-2.0 | None |

All are commonly used in AGPL projects. This is not legal advice. The project still needs its own licence file. Both packages load only when their provider is chosen.

## 9. Tests

| What | How |
|---|---|
| Same behaviour | The existing server tests run twice, once for each database. Each test gets its own PostgreSQL schema |
| Same results | Results and CSV of every fixture session, identical in both |
| The rules in section 3 | New tests with an artificially slow database: answer against save, answer against "clear slide", two first joins, quiz deadline, quick repeated votes |
| Existing installations | `check-migration.ts`, forward, back and forward again, stays as it is |
| Moving data | Copy, compare, interrupt halfway, refuse a full target |
| Storage | The same tests for the folder and for a local S3 server |
| Failures | Database gone during a vote, during a save and at start. A second server |
| Speed | 500 answers at once, at 1 ms and 5 ms delay. It measures storing, and is not a promise about audience size |
| Interface | The complete browser checks on SQLite; phones, presenter and results again on PostgreSQL |

Without a PostgreSQL server, `npm test` still runs everything for SQLite and says what it skipped.

## 10. Steps and effort

Each step works on its own and can be reviewed and released on its own.

| Step | Content | Risk | My time |
|---|---|---|---|
| 1 | Settings in one place, clean stop, health address, `compose.yaml` | Low | About 1 h |
| 2 | **The queue and the waiting database interface, still with SQLite only** | **High** | 2 to 3 h |
| 3 | PostgreSQL: driver, schema steps, lock, grouped answers, fewer workspace queries | Medium | 2 to 3 h |
| 4 | Data move, backup command, restore test | Medium | 1 to 1.5 h |
| 5 | S3 storage and file move | Low | About 1 h |
| 6 | Full checks, speed measurement, examples, documentation | Low | 1.5 to 2 h |

**Total: about 9 to 12 hours.** A complete run of the browser checks takes about 50 minutes and is included. These are estimates. Step 2 is the least certain.

Step 2 comes before PostgreSQL on purpose. If something breaks, the cause is the queue and not a new database.

**Smaller choices**
- *Steps 1 and 5 only (about 2 h):* pictures become portable. The database still needs a disk.
- *Step 1 only (about 1 h):* portable to anything with a disk, which every provider in your list offers.

**Main risks**

| Risk | Answer |
|---|---|
| Step 2 changes the most sensitive code, after it was approved | Tests with a slow database first, then the change. The complete checks afterwards |
| Two databases to maintain from then on | One set of SQL, and every test on both |
| It delays version 1.0 | Version 1.0 can be released on SQLite with a disk, with these steps after it |

## 11. Not included

Several servers at once, MySQL and other databases, direct uploads from the browser, provider identity systems, encryption of stored files by Burburinho, deletion of unused pictures, automatic backups, and a way back from PostgreSQL to SQLite.

## 12. Decisions

Decided on 2026-12-20: step 1 now, the rest after version 1.0. Decisions 3, 4, 6 and 7 are taken up again then.

| # | Decision | Recommendation |
|---|---|---|
| 1 | Scope | All six steps, approved one at a time |
| 2 | Before or after version 1.0 | Step 1 before. Steps 2 to 6 after, unless the first production site has no disk |
| 3 | Packages | `pg` and `aws4fetch` |
| 4 | One server only, guarded by a lock in PostgreSQL | Yes |
| 5 | The two changes to the storage settings | Yes |
| 6 | Azure through a mounted disk | Yes |
| 7 | Test software | Permission to download the official PostgreSQL image and an S3 server image to this Mac, for local tests only |
