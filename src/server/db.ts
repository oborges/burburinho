// SQLite persistence via Node's built-in driver (no native deps).
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config, fail, reasonOf } from "./config.ts";
import { newSlide, uid } from "../shared/slides.ts";
import type { Participant, Presentation, ResponseRecord, Slide } from "../shared/types.ts";
import type { Deck, Shown } from "./session-deck.ts";

/** True when this start made the file. After a move or an update, that means the disk with the data is not the one mounted. */
export const isNewDatabase = !config.inMemory && !existsSync(config.dbFile);
function open() {
  try { const d = new DatabaseSync(config.dbFile); d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;"); return d; }
  catch (e) { return fail(`the database ${resolve(config.dbFile)} could not be opened. ${reasonOf(e)}`); }
}
export const db = open();
/** Reads from the file, so a database that went away is noticed. */
export const databaseAnswers = () => { try { return !!db.prepare("PRAGMA schema_version").get(); } catch { return false; } };
/** Closing the last connection also writes the -wal file into the database file. */
export const closeDatabase = () => { if (db.isOpen) db.close(); };
db.exec(`
  CREATE TABLE IF NOT EXISTS presentations (
    id TEXT PRIMARY KEY, data TEXT NOT NULL, code TEXT UNIQUE NOT NULL, slug TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, presentation_id TEXT NOT NULL REFERENCES presentations(id),
    started_at INTEGER NOT NULL, ended_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS participants (
    id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), device_id TEXT NOT NULL,
    name TEXT, avatar TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(session_id, device_id)
  );
  CREATE TABLE IF NOT EXISTS responses (
    id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), slide_id TEXT NOT NULL,
    participant_id TEXT NOT NULL REFERENCES participants(id), payload TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0, meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS responses_session ON responses(session_id, slide_id);
  CREATE INDEX IF NOT EXISTS sessions_presentation ON sessions(presentation_id, started_at);
`);

// Added after the first release. Older versions of the app ignore the column, so a rollback needs no migration.
if (!db.prepare("PRAGMA table_info(sessions)").all().some((c: any) => c.name === "live")) db.exec("ALTER TABLE sessions ADD COLUMN live TEXT");

// Each session keeps its own slides (design/RESULTS-INTEGRITY.md part 3). Additions only, for the same reason: no row that
// exists is changed, and a version of the app from before ignores all of it.
db.exec(`
  CREATE TABLE IF NOT EXISTS session_decks (
    session_id TEXT PRIMARY KEY REFERENCES sessions(id), format INTEGER NOT NULL,
    started TEXT NOT NULL, latest TEXT NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS session_shown (
    session_id TEXT NOT NULL REFERENCES sessions(id), slide_id TEXT NOT NULL, version INTEGER NOT NULL,
    slide TEXT NOT NULL, shown_at INTEGER NOT NULL, PRIMARY KEY (session_id, slide_id, version)
  );
`);
if (!db.prepare("PRAGMA table_info(responses)").all().some((c: any) => c.name === "slide_version")) db.exec("ALTER TABLE responses ADD COLUMN slide_version INTEGER");
/** A session whose slides are not known: from before copies were kept, continued by an older version, or a copy could not be written. `s` is a session. */
const LEGACY = `(NOT EXISTS (SELECT 1 FROM session_decks d WHERE d.session_id = s.id) OR EXISTS (SELECT 1 FROM responses x WHERE x.session_id = s.id AND x.slide_version IS NULL))`;

/** What must survive a server restart so nothing hidden becomes visible when screens reconnect. */
export type SavedLive = { slideId: string | null; showResults: boolean; responding: boolean; qaVisible: boolean; showJoin: boolean; unrevealed: string[]; /** Absent in sessions saved before step 6: they were past it. */ opening?: boolean; ended?: boolean; rounds?: Record<string, number> };

const rowToPresentation = (r: any): Presentation => ({ ...JSON.parse(r.data), id: r.id, code: r.code, slug: r.slug, createdAt: r.created_at, updatedAt: r.updated_at });

function uniqueCode() {
  for (;;) {
    const code = String(10_000_000 + Math.floor(Math.random() * 90_000_000));
    if (!db.prepare("SELECT 1 FROM presentations WHERE code = ?").get(code)) return code;
  }
}

/** `legacy` lists the slides whose answers are, at least in part, in sessions without a copy of their slides. */
export type Guarded = { people: Record<string, number>; legacy: string[] };

export const presentations = {
  list() {
    return db.prepare("SELECT * FROM presentations WHERE deleted_at IS NULL ORDER BY updated_at DESC").all().map(rowToPresentation);
  },
  get(id: string) {
    const r = db.prepare("SELECT * FROM presentations WHERE id = ? AND deleted_at IS NULL").get(id);
    return r ? rowToPresentation(r) : null;
  },
  bySlug(slug: string) {
    const r = db.prepare("SELECT * FROM presentations WHERE slug = ? AND deleted_at IS NULL").get(slug);
    return r ? rowToPresentation(r) : null;
  },
  byCode(code: string) {
    const r = db.prepare("SELECT * FROM presentations WHERE code = ? AND deleted_at IS NULL").get(code);
    return r ? rowToPresentation(r) : null;
  },
  create(title: string): Presentation {
    const now = Date.now();
    const p: Presentation = { id: uid(12), title: title || "Untitled presentation", theme: "daylight", slides: [newSlide("quiz_choice")], code: uniqueCode(), slug: uid(10), createdAt: now, updatedAt: now };
    db.prepare("INSERT INTO presentations (id, data, code, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      p.id, JSON.stringify({ title: p.title, theme: p.theme, slides: p.slides }), p.code, p.slug, now, now,
    );
    return p;
  },
  /**
   * The only way a presentation is changed. `next` gets the stored presentation and how many people answered each slide,
   * and returns what to store, or throws to store nothing. All of it is one write transaction with no await inside, so no
   * answer and no other save can come between the check and the change, in this process or in another one.
   */
  change(id: string, next: (stored: Presentation, guarded: Guarded) => Pick<Presentation, "title" | "theme" | "slides">): Presentation | null {
    db.exec("BEGIN IMMEDIATE");
    try {
      const stored = presentations.get(id);
      if (stored) {
        const p = next(stored, presentations.guarded(id));
        // Always later than the version before it, so `updatedAt` also tells two versions apart.
        db.prepare("UPDATE presentations SET data = ?, updated_at = ? WHERE id = ?").run(JSON.stringify({ title: p.title, theme: p.theme, slides: p.slides }), Math.max(Date.now(), stored.updatedAt + 1), id);
      }
      const saved = stored && presentations.get(id), open = saved && sessions.latestOpen(id);
      // After the end, an edit is for next time. Resume takes the deck of that moment (live.ts).
      if (open && !sessions.savedLive(open.id)?.ended) decks.follow(open.id, saved);
      db.exec("COMMIT");
      return saved;
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  },
  /**
   * How many people gave answers that an edit could still rewrite: in the open session, and in sessions that did not keep
   * their slides. A closed session with its own copy is out of reach, so its answers are not counted here.
   */
  guarded(id: string): Guarded {
    const rows = db.prepare(`
      WITH g AS MATERIALIZED (SELECT * FROM (SELECT s.id, s.ended_at, ${LEGACY} AS legacy FROM sessions s WHERE s.presentation_id = ?) WHERE ended_at IS NULL OR legacy)
      SELECT r.slide_id AS id, COUNT(DISTINCT r.participant_id) AS n, MAX(g.legacy) AS legacy FROM g JOIN responses r ON r.session_id = g.id GROUP BY r.slide_id`).all(id) as { id: string; n: number; legacy: number }[];
    return { people: Object.fromEntries(rows.map((r) => [r.id, r.n])), legacy: rows.filter((r) => r.legacy).map((r) => r.id) };
  },
  /** To the trash. Sessions, participants and responses stay; nothing in the app ever deletes the row. */
  remove(id: string) {
    db.prepare("UPDATE presentations SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL").run(Date.now(), id);
  },
  trashed() {
    return db.prepare("SELECT * FROM presentations WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC").all().map((r: any) => ({ presentation: rowToPresentation(r), deletedAt: r.deleted_at as number }));
  },
  trashCount() {
    return (db.prepare("SELECT COUNT(*) AS n FROM presentations WHERE deleted_at IS NOT NULL").get() as { n: number }).n;
  },
  /** Out of the trash, with the same id, link, join code and last-edited time. False if it is not in the trash. */
  restore(id: string) {
    return db.prepare("UPDATE presentations SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL").run(id).changes > 0;
  },
};

const rowToResponse = (r: any): ResponseRecord => ({ id: r.id, slideId: r.slide_id, participantId: r.participant_id, payload: JSON.parse(r.payload), points: r.points, meta: JSON.parse(r.meta), createdAt: r.created_at });

export const sessions = {
  latestOpen(presentationId: string) {
    return db.prepare("SELECT * FROM sessions WHERE presentation_id = ? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1").get(presentationId) as any;
  },
  create(presentationId: string) {
    const id = uid(12);
    db.prepare("UPDATE sessions SET ended_at = ? WHERE presentation_id = ? AND ended_at IS NULL").run(Date.now(), presentationId);
    db.prepare("INSERT INTO sessions (id, presentation_id, started_at) VALUES (?, ?, ?)").run(id, presentationId, Date.now());
    return id;
  },
  saveLive(id: string, live: SavedLive) {
    db.prepare("UPDATE sessions SET live = ? WHERE id = ?").run(JSON.stringify(live), id);
  },
  savedLive(id: string): SavedLive | null {
    const r = db.prepare("SELECT live FROM sessions WHERE id = ?").get(id) as { live: string | null } | undefined;
    return r?.live ? JSON.parse(r.live) : null;
  },
  list(presentationId: string) {
    return db.prepare(`
      SELECT s.id, s.started_at AS startedAt, s.ended_at AS endedAt,
        (SELECT COUNT(*) FROM participants p WHERE p.session_id = s.id) AS participants,
        (SELECT COUNT(*) FROM responses r WHERE r.session_id = s.id) AS responses, ${LEGACY} AS legacy
      FROM sessions s WHERE s.presentation_id = ? ORDER BY s.started_at DESC`).all(presentationId).map((s: any) => ({ ...s, legacy: !!s.legacy && s.participants > 0 })); // nobody joined: nothing to have kept
  },
  /** The latest session somebody joined. Opening the presenter window alone creates a session, so that does not count. */
  lastJoined(presentationId: string) {
    return db.prepare(`
      SELECT s.id, COUNT(p.id) AS people, MIN(p.created_at) AS joinedAt FROM sessions s JOIN participants p ON p.session_id = s.id
      WHERE s.presentation_id = ? GROUP BY s.id ORDER BY s.started_at DESC LIMIT 1`).get(presentationId) as { id: string; people: number; joinedAt: number } | undefined;
  },
  answeredSlides(sessionId: string) {
    return new Set(db.prepare("SELECT DISTINCT slide_id AS id FROM responses WHERE session_id = ?").all(sessionId).map((r: any) => r.id as string));
  },
  slideResponses(sessionId: string, slideId: string) {
    return db.prepare("SELECT * FROM responses WHERE session_id = ? AND slide_id = ? ORDER BY created_at").all(sessionId, slideId).map(rowToResponse);
  },
  belongsTo(sessionId: string, presentationId: string) {
    return !!db.prepare("SELECT 1 FROM sessions WHERE id = ? AND presentation_id = ?").get(sessionId, presentationId);
  },
  responses(sessionId: string) {
    return db.prepare("SELECT * FROM responses WHERE session_id = ? ORDER BY created_at").all(sessionId).map(rowToResponse);
  },
  /** Which version of its slide each answer was given to, by answer id. */
  versions(sessionId: string) {
    return new Map(db.prepare("SELECT id, slide_version AS version FROM responses WHERE session_id = ? AND slide_version IS NOT NULL").all(sessionId).map((r: any) => [r.id as string, r.version as number]));
  },
  participants(sessionId: string): Participant[] {
    return db.prepare("SELECT id, name, avatar FROM participants WHERE session_id = ? ORDER BY created_at").all(sessionId) as any;
  },
};

/** Results need no speaker notes, so a copy never contains them. */
const bare = (s: Slide) => ({ id: s.id, type: s.type, config: s.config }) as Slide;
const copyOf = (p: Deck) => JSON.stringify({ title: p.title, theme: p.theme, slides: p.slides.map(bare) });
/** Edits closer together than this, that nobody answered in between, are one version: somebody is typing. */
const TYPING_MS = 2000;

/** The slides each session keeps for its results. */
export const decks = {
  /** Keeps the slides as they are when the session begins. Does nothing once somebody joined: from then on the beginning is not known any more. */
  start(sessionId: string, p: Deck) {
    const copy = copyOf(p);
    db.prepare(`INSERT INTO session_decks (session_id, format, started, latest, updated_at) SELECT ?, 1, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM session_decks WHERE session_id = ?) AND NOT EXISTS (SELECT 1 FROM participants WHERE session_id = ?)`).run(sessionId, copy, copy, Date.now(), sessionId, sessionId);
  },
  /** Back to the opening before anybody joined: what was on screen until now was a rehearsal. */
  forget(sessionId: string) {
    if (db.prepare("SELECT 1 FROM participants WHERE session_id = ?").get(sessionId)) return;
    for (const t of ["session_shown", "session_decks"]) db.prepare(`DELETE FROM ${t} WHERE session_id = ?`).run(sessionId);
  },
  /** An edit while the session is open. */
  follow(sessionId: string, p: Deck) {
    const copy = copyOf(p);
    db.prepare("UPDATE session_decks SET latest = ?, updated_at = ? WHERE session_id = ? AND latest <> ?").run(copy, Date.now(), sessionId, copy);
  },
  /** This slide is on screen, exactly like this. Returns its version, or null for a session that keeps no slides. */
  show(sessionId: string, slide: Slide): number | null {
    if (!db.prepare("SELECT 1 FROM session_decks WHERE session_id = ?").get(sessionId)) return null;
    const now = Date.now(), json = JSON.stringify(bare(slide));
    const last = db.prepare("SELECT version, slide, shown_at AS at FROM session_shown WHERE session_id = ? AND slide_id = ? ORDER BY version DESC LIMIT 1").get(sessionId, slide.id) as { version: number; slide: string; at: number } | undefined;
    if (last?.slide === json) return last.version;
    if (last && now - last.at < TYPING_MS && !db.prepare("SELECT 1 FROM responses WHERE session_id = ? AND slide_id = ? AND slide_version = ?").get(sessionId, slide.id, last.version)) {
      db.prepare("UPDATE session_shown SET slide = ?, shown_at = ? WHERE session_id = ? AND slide_id = ? AND version = ?").run(json, now, sessionId, slide.id, last.version);
      return last.version;
    }
    const version = (last?.version ?? 0) + 1;
    db.prepare("INSERT INTO session_shown (session_id, slide_id, version, slide, shown_at) VALUES (?, ?, ?, ?, ?)").run(sessionId, slide.id, version, json, now);
    return version;
  },
  /** What a session kept, or null for a legacy session. */
  get(sessionId: string): { started: Deck; latest: Deck; shown: Shown[] } | null {
    const d = db.prepare(`SELECT d.started, d.latest FROM sessions s JOIN session_decks d ON d.session_id = s.id WHERE s.id = ? AND NOT ${LEGACY}`).get(sessionId) as { started: string; latest: string } | undefined;
    if (!d) return null;
    const shown = db.prepare(`
      SELECT v.slide_id AS slideId, v.version, v.slide, v.shown_at AS shownAt, COUNT(DISTINCT r.participant_id) AS people
      FROM session_shown v LEFT JOIN responses r ON r.session_id = v.session_id AND r.slide_id = v.slide_id AND r.slide_version = v.version
      WHERE v.session_id = ? GROUP BY v.slide_id, v.version ORDER BY v.shown_at, v.rowid`).all(sessionId) as any[];
    return { started: JSON.parse(d.started), latest: JSON.parse(d.latest), shown: shown.map((v) => ({ ...v, slide: JSON.parse(v.slide) })) };
  },
  /** A slide as it was last on screen in the open session, also after it was deleted from the presentation. */
  lastShown(presentationId: string, slideId: string): Slide | null {
    const r = db.prepare("SELECT v.slide FROM sessions s JOIN session_shown v ON v.session_id = s.id WHERE s.presentation_id = ? AND s.ended_at IS NULL AND v.slide_id = ? ORDER BY s.started_at DESC, v.version DESC LIMIT 1").get(presentationId, slideId) as { slide: string } | undefined;
    return r ? JSON.parse(r.slide) : null;
  },
};

export const participants = {
  upsert(sessionId: string, deviceId: string, avatar: string): Participant {
    const existing = db.prepare("SELECT id, name, avatar FROM participants WHERE session_id = ? AND device_id = ?").get(sessionId, deviceId) as any;
    if (existing) return existing;
    const p = { id: uid(12), name: null, avatar };
    db.prepare("INSERT INTO participants (id, session_id, device_id, name, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(p.id, sessionId, deviceId, null, avatar, Date.now());
    return p;
  },
  setProfile(id: string, name: string, avatar: string) {
    db.prepare("UPDATE participants SET name = ?, avatar = ? WHERE id = ?").run(name, avatar, id);
  },
};

export const responses = {
  /** Stores an answer with the version of `slide` it was given to. If that version cannot be written, the answer still is, and the session counts as legacy. */
  insert(sessionId: string, r: ResponseRecord, slide: Slide) {
    db.exec("BEGIN IMMEDIATE");
    try {
      let version: number | null = null;
      try { version = decks.show(sessionId, slide); } catch (e) { console.error("The slide could not be kept with the session", e); }
      db.prepare("INSERT INTO responses (id, session_id, slide_id, participant_id, payload, points, meta, created_at, slide_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
        r.id, sessionId, r.slideId, r.participantId, JSON.stringify(r.payload), r.points, JSON.stringify(r.meta), r.createdAt, version,
      );
      db.exec("COMMIT");
    } catch (e) { if (db.isTransaction) db.exec("ROLLBACK"); throw e; }
  },
  update(r: ResponseRecord) {
    db.prepare("UPDATE responses SET payload = ?, meta = ? WHERE id = ?").run(JSON.stringify(r.payload), JSON.stringify(r.meta), r.id);
  },
  exists(id: string) {
    return !!db.prepare("SELECT 1 FROM responses WHERE id = ?").get(id);
  },
  clearSlide(sessionId: string, slideId: string) {
    db.prepare("DELETE FROM responses WHERE session_id = ? AND slide_id = ?").run(sessionId, slideId);
  },
};
