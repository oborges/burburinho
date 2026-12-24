// Live session rooms: one per presentation, holding presenter, projector and audience sockets and in-memory results.
// A connection takes one role with its first hello and keeps it until it closes.
import type { WebSocket } from "ws";
import { NO_NAME, AVATAR_SET, NAME_MAX, isCorrect, isQuiz, quizPoints, validate } from "../shared/slides.ts";
import { CLOSE, type AckCode, type AudienceMsg, type ClientMsg, type PresenterMsg, type ServerMsg } from "../shared/protocol.ts";
import type { LiveState, Participant, Presentation, ResponseRecord, Slide } from "../shared/types.ts";
import { QUIZ_COUNTDOWN_MS, REACTIONS } from "../shared/types.ts";
import type { LiveItem } from "../shared/workspace.ts";
import { readProjectorToken } from "./auth.ts";
import { coverOf } from "./workspace.ts";
import { decks, participants as participantsDb, presentations, responses as responsesDb, sessions } from "./db.ts";
import { revisionOf } from "./revision.ts";
import { audienceStates, presenterState, projectorState, sharesTexts, type RoomView } from "./projections.ts";


type Room = {
  presentation: Presentation;
  live: LiveState;
  responses: ResponseRecord[];
  participants: Map<string, Participant>;
  presenters: Set<WebSocket>;
  projectors: Map<WebSocket, string | null>; // socket -> join address to print on that screen
  audience: Map<WebSocket, string>; // socket -> participant id
  timers: NodeJS.Timeout[];
  pending: NodeJS.Timeout | null;
  presentedAt: number | null; // when a presenter or projector window first opened in this session
  rounds: Map<string, number>; // slide -> how often its answers were deleted in this session; part of the question's revision
  kept: string; // the slide last written to the session's copy, so the same one is not compared in the database again
  wishes: Map<string, { from: string; n: number }>; // person and text -> the newest vote request applied
  unrevealed: Set<string>; // quiz slides whose question opened but was never revealed
};

const rooms = new Map<string, Room>();

const sendRaw = (ws: WebSocket, text: string) => { if (ws.readyState === ws.OPEN) ws.send(text); };
const send = (ws: WebSocket, msg: ServerMsg) => sendRaw(ws, JSON.stringify(msg));

function loadSession(room: Room, sessionId: string) {
  room.live.sessionId = sessionId;
  room.responses = sessions.responses(sessionId);
  room.participants = new Map(sessions.participants(sessionId).map((p) => [p.id, p]));
}

function getRoom(presentation: Presentation): Room {
  let room = rooms.get(presentation.id);
  if (room) return room;
  const sessionId = sessions.latestOpen(presentation.id)?.id ?? sessions.create(presentation.id);
  room = {
    presentation,
    live: { sessionId, slideIndex: 0, showResults: true, responding: true, quiz: null, countdownEndsAt: null, qaVisible: true, showJoin: true, opening: false, ended: false, joinLarge: false },
    responses: [], participants: new Map(), presenters: new Set(), projectors: new Map(), audience: new Map(), timers: [], pending: null, presentedAt: null, rounds: new Map(), kept: "", wishes: new Map(), unrevealed: new Set(),
  };
  loadSession(room, sessionId);
  const saved = sessions.savedLive(sessionId);
  if (saved) {
    const { showResults, responding, qaVisible, showJoin } = saved;
    Object.assign(room.live, { showResults, responding, qaVisible, showJoin, slideIndex: Math.max(0, presentation.slides.findIndex((s) => s.id === saved.slideId)) });
    room.unrevealed = new Set(saved.unrevealed);
    room.rounds = new Map(Object.entries(saved.rounds ?? {}));
  }
  room.live.opening = saved ? saved.opening === true : !room.responses.length;
  room.live.ended = saved?.ended === true;
  rooms.set(presentation.id, room);
  if (!room.live.ended) keeping(() => decks.follow(sessionId, presentation)); // edits made while an older version of the app was running
  const interrupted = room.unrevealed.has(current(room)?.id ?? "");
  enterSlide(room);
  // The server stopped while this question was open. Its answers stay saved, but only the presenter may reveal them.
  if (interrupted && room.live.quiz) { room.live.quiz.phase = "lobby"; room.unrevealed.add(room.live.quiz.slideId); }
  return room;
}

/** A copy that cannot be written must not stop the room. Answers stored without one make the session a legacy session. */
function keeping(write: () => void) { try { write(); } catch (e) { console.error("The slides could not be kept with the session", e); } }
/** Writes down the slide that is on screen, for the results of this session. Only while somebody can see it. */
function keepSlide(room: Room) {
  const slide = offStage(room) ? undefined : current(room), { sessionId } = room.live;
  if (!slide || !(room.presenters.size + room.projectors.size + room.audience.size)) return;
  const key = sessionId + JSON.stringify(slide);
  if (key === room.kept) return;
  keeping(() => { decks.start(sessionId, room.presentation); decks.show(sessionId, slide); room.kept = key; });
}

/** Keeps what the room may see across a restart. */
function saveLive(room: Room) {
  keepSlide(room);
  const { showResults, responding, qaVisible, showJoin, opening, ended } = room.live;
  sessions.saveLive(room.live.sessionId, { slideId: current(room)?.id ?? null, showResults, responding, qaVisible, showJoin, opening, ended, unrevealed: [...room.unrevealed], rounds: Object.fromEntries(room.rounds) });
}

/** Called when the editor saves while a room is live. */
export function presentationUpdated(p: Presentation) {
  const room = rooms.get(p.id);
  if (!room) return;
  // Stay on the slide that is on screen even when slides move around it. If it is gone, show a neighbour from its start,
  // so a quiz that takes its place never inherits a "reveal".
  const before = current(room);
  room.presentation = p;
  const at = p.slides.findIndex((s) => s.id === before?.id);
  room.live.slideIndex = room.live.opening ? 0 : at >= 0 ? at : Math.min(room.live.slideIndex, Math.max(0, p.slides.length - 1));
  if (at < 0 || p.slides[at].type !== before!.type) enterSlide(room);
  saveLive(room);
  broadcast(room);
}

/** The presentation was deleted: nothing more may be sent to anyone. */
export function presentationRemoved(id: string) {
  const room = rooms.get(id);
  if (!room) return;
  clearTimers(room);
  if (room.pending) clearTimeout(room.pending);
  rooms.delete(id);
  for (const ws of [...room.presenters, ...room.projectors.keys(), ...room.audience.keys()]) ws.close(CLOSE.ended, "ended");
}

const current = (room: Room): Slide | undefined => room.presentation.slides[room.live.slideIndex];
const onSlide = (room: Room, slideId: string) => room.responses.filter((r) => r.slideId === slideId);
const connectedParticipants = (room: Room) => new Set(room.audience.values());

function clearTimers(room: Room) {
  room.timers.forEach(clearTimeout);
  room.timers = [];
}

/** Sets up quiz phase when arriving on a slide. */
function enterSlide(room: Room) {
  clearTimers(room);
  const slide = offStage(room) ? undefined : current(room);
  room.live.quiz = null;
  if (slide && isQuiz(slide)) {
    const answered = onSlide(room, slide.id).length > 0;
    if (answered) room.unrevealed.delete(slide.id); // coming back to an answered quiz shows its answer
    room.live.quiz = { slideId: slide.id, phase: answered ? "reveal" : "lobby", startedAt: 0, endsAt: 0 };
  }
}

function startQuiz(room: Room) {
  if (offStage(room)) return;
  const slide = current(room);
  const q = room.live.quiz;
  if (!slide || !q || q.phase !== "lobby" || !isQuiz(slide)) return;
  const now = Date.now();
  q.phase = "countdown";
  q.endsAt = now + QUIZ_COUNTDOWN_MS;
  room.timers.push(setTimeout(() => {
    q.phase = "question";
    room.unrevealed.add(q.slideId);
    saveLive(room);
    q.startedAt = Date.now();
    q.endsAt = q.startedAt + slide.config.timeLimit * 1000;
    room.timers.push(setTimeout(() => reveal(room), slide.config.timeLimit * 1000));
    broadcast(room);
  }, QUIZ_COUNTDOWN_MS));
}

function reveal(room: Room) {
  const q = room.live.quiz;
  if (!q || q.phase === "reveal") return;
  clearTimers(room);
  q.phase = "reveal";
  room.unrevealed.delete(q.slideId);
  saveLive(room);
  q.endsAt = Date.now();
  broadcast(room);
}

function goto(room: Room, index: number) {
  if (!Number.isInteger(index) || room.live.ended) return;
  const max = room.presentation.slides.length - 1;
  const next = Math.max(0, Math.min(max, index));
  if (next === room.live.slideIndex && !offStage(room)) return;
  room.live.opening = room.live.joinLarge = false;
  room.live.slideIndex = next;
  room.live.countdownEndsAt = null;
  enterSlide(room);
}

/** The gathering before the first slide. A quiz that was running stops and, like on any other way out of it, stays unrevealed. */
function openOpening(room: Room) {
  if (offStage(room)) return;
  clearTimers(room);
  if (!room.participants.size) { keeping(() => decks.forget(room.live.sessionId)); room.kept = ""; }
  Object.assign(room.live, { opening: true, joinLarge: false, quiz: null, slideIndex: 0, countdownEndsAt: null });
}
/** The end of the session: the closing on the stage, no more answers. The slide is remembered, so ending by mistake can be undone. */
function endSession(room: Room) {
  if (room.live.ended) return;
  clearTimers(room);
  Object.assign(room.live, { ended: true, opening: false, joinLarge: false, quiz: null, countdownEndsAt: null });
}
/** Resume: back to the slide the session ended on. Besides a new session, the only way out of the end. */
function resumeSession(room: Room) {
  if (!room.live.ended) return;
  room.live.ended = false;
  keeping(() => decks.follow(room.live.sessionId, room.presentation)); // it goes on with the slides as they are now
  enterSlide(room);
}
/** No slide is on stage: before the first one or after the end. */
const offStage = (room: Room) => room.live.opening || room.live.ended;

// ---------- state snapshots (what each role may see is decided in projections.ts) ----------

const revision = (room: Room, slide: Slide) => revisionOf(room.live.sessionId, slide, room.rounds.get(slide.id));
const view = (room: Room): RoomView => ({ ...room, connected: room.audience.values(), revision: (slide) => revision(room, slide) });

function broadcast(room: Room) {
  if (room.pending) clearTimeout(room.pending);
  room.pending = null;
  if (room.presenters.size) { const s = JSON.stringify(presenterState(view(room))); for (const ws of room.presenters) sendRaw(ws, s); }
  if (room.projectors.size) {
    const { join, ...state } = projectorState(view(room));
    for (const [ws, base] of room.projectors) send(ws, { ...state, join: { ...join, base } });
  }
  if (room.audience.size) { const stateFor = audienceStates(view(room)); for (const [ws, pid] of room.audience) send(ws, stateFor(pid)); }
}

/** Sessions running now, for the workspace: not ended, and a presenter or projector window is open, or one was and people are still here. */
export function liveSessions(): LiveItem[] {
  return [...rooms.values()].flatMap((room) => {
    const presenting = room.presenters.size + room.projectors.size > 0;
    if (room.live.ended || room.presentedAt === null || (!presenting && !room.audience.size)) return [];
    const { id, title, theme, slides } = room.presentation, slide = current(room), { counts } = presenterState(view(room));
    return [{
      id, title, theme, startedAt: room.presentedAt, slideIndex: room.live.slideIndex, slideCount: slides.length,
      participants: counts.participants, responded: counts.responded, presenting, cover: slide ? coverOf(slide, onSlide(room, slide.id)) : null,
    }];
  }).sort((a, b) => b.startedAt - a.startedAt);
}

/** Coalesce bursts of responses into at most ~6 broadcasts per second. */
function scheduleBroadcast(room: Room) {
  if (!room.pending && !stopping) room.pending = setTimeout(() => broadcast(room), 150);
}

// ---------- connection handling ----------

type Auth = { admin: boolean; joinBase: string | null };
type Conn = { room?: Room; role?: "presenter" | "projector" | "audience"; pid?: string; budget: number; resetAt: number };

/** Messages written for people. Anything else (a database error, a bug) is logged here and not described to the client. */
class UserError extends Error { code?: AckCode; constructor(message: string, code?: AckCode) { super(message); this.code = code; } }

let stopping = false;
/**
 * The server is about to stop. Every answer that was acknowledged is stored: both happen in the same step. A message
 * that arrives from here on is not read and not acknowledged, so the phone sends it again after it reconnects.
 */
export function stopLive() {
  stopping = true;
  for (const room of rooms.values()) { clearTimers(room); if (room.pending) clearTimeout(room.pending); }
}

export function handleConnection(ws: WebSocket, auth: Auth) {
  const conn: Conn = { budget: 30, resetAt: Date.now() + 1000 };
  ws.on("error", () => {}); // a bad frame closes this socket; it must not take the server down
  ws.on("message", (raw) => {
    if (stopping) return;
    const now = Date.now();
    if (now > conn.resetAt) { conn.budget = 30; conn.resetAt = now + 1000; }
    if (--conn.budget < 0) return; // simple per-socket rate limit
    let msg: ClientMsg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (!msg || typeof msg !== "object" || typeof msg.t !== "string") return;
    try {
      onMessage(ws, conn, msg, auth);
    } catch (e) {
      const known = e instanceof UserError || (msg.t === "respond" && e instanceof Error && !("code" in e) && e.constructor === Error); // thrown by validate()
      if (!known) console.error(e);
      const error = known ? (e as Error).message : "Something went wrong";
      if (msg.t === "respond") send(ws, { t: "ack", id: String(msg.id).slice(0, 64), ok: false, error, code: e instanceof UserError ? e.code ?? "invalid" : known ? "invalid" : "failed" });
      else send(ws, { t: "error", error });
    }
  });
  ws.on("close", () => {
    const room = conn.room;
    if (!room) return;
    room.presenters.delete(ws);
    room.projectors.delete(ws);
    if (room.audience.delete(ws) && rooms.get(room.presentation.id) === room) scheduleBroadcast(room);
    if (!room.presenters.size && !room.projectors.size && !room.audience.size) room.presentedAt = null; // everyone left: the next opening is a new start
  });
}

function hello(ws: WebSocket, conn: Conn, msg: ClientMsg, auth: Auth) {
  if (msg.t === "hello-presenter") {
    if (!auth.admin) throw new UserError("Not authorised");
    const p = typeof msg.presentationId === "string" ? presentations.get(msg.presentationId) : null;
    if (!p) throw new UserError("Presentation not found");
    conn.room = getRoom(p); conn.role = "presenter";
    // Presenting again before anybody ever joined this session is a new start, not a return to a rehearsal's last slide.
    if (conn.room.presentedAt === null && !conn.room.participants.size) openOpening(conn.room);
    conn.room.presenters.add(ws);
    conn.room.presentedAt ??= Date.now();
  } else if (msg.t === "hello-projector") {
    // Only the token counts: the admin cookie a browser may also send gives this connection nothing.
    const id = readProjectorToken(msg.token), p = id ? presentations.get(id) : null;
    if (!p) throw new UserError("This projector link is no longer valid. Open the projector again from the presenter screen.");
    conn.room = getRoom(p); conn.role = "projector";
    conn.room.projectors.set(ws, auth.joinBase);
    conn.room.presentedAt ??= Date.now();
  } else if (msg.t === "hello-audience") {
    const p = typeof msg.slug === "string" ? presentations.bySlug(msg.slug) : null;
    if (!p) { send(ws, { t: "error", error: "This presentation does not exist or has ended" }); return ws.close(CLOSE.ended, "ended"); } // also for a phone that was away when it was deleted
    if (typeof msg.deviceId !== "string" || !msg.deviceId || msg.deviceId.length > 64) throw new UserError("Bad device id");
    const room = getRoom(p);
    if (!room.participants.size) keeping(() => decks.start(room.live.sessionId, p)); // before the first person is stored
    const me = participantsDb.upsert(room.live.sessionId, msg.deviceId, AVATAR_SET[Math.floor(Math.random() * AVATAR_SET.length)]);
    room.participants.set(me.id, me);
    conn.room = room; conn.role = "audience"; conn.pid = me.id;
    room.audience.set(ws, me.id);
  } else throw new UserError("Say hello first");
  keepSlide(conn.room);
  broadcast(conn.room);
}

function onMessage(ws: WebSocket, conn: Conn, msg: ClientMsg, auth: Auth) {
  if (!conn.role || !conn.room) return hello(ws, conn, msg, auth);
  // A socket being closed (presentation deleted, or sent back to join a new session) may still deliver messages.
  if (rooms.get(conn.room.presentation.id) !== conn.room || (conn.role === "audience" && !conn.room.audience.has(ws))) return;
  if (msg.t.startsWith("hello-")) throw new UserError("This connection already has a role");
  if (msg.t === "beat" && conn.role !== "audience") return send(ws, { t: "beat" });
  if (conn.role === "presenter") return onPresenter(conn.room, msg as PresenterMsg);
  if (conn.role === "audience") return onAudience(ws, conn.room, conn.pid!, msg as AudienceMsg);
  throw new UserError("The projector is read-only");
}

function onPresenter(room: Room, msg: PresenterMsg) {
  // An ended session stays ended until somebody chooses Resume or New session. This one line holds for every other
  // command, from any window: a thumbnail, a key, a window that was asleep when the session ended.
  if (room.live.ended && msg.t !== "new-session" && !(msg.t === "end" && !msg.on)) return;
  switch (msg.t) {
    case "goto": goto(room, msg.index); break;
    case "next": {
      const q = room.live.quiz;
      if (room.live.opening) goto(room, room.live.slideIndex);
      else if (q?.phase === "lobby") startQuiz(room);
      else if (q && (q.phase === "question" || q.phase === "countdown")) reveal(room);
      else goto(room, room.live.slideIndex + 1);
      break;
    }
    case "prev": if (room.live.slideIndex === 0) openOpening(room); else goto(room, room.live.slideIndex - 1); break;
    case "opening": if (msg.on) openOpening(room); else if (room.live.opening) goto(room, room.live.slideIndex); break;
    case "end": if (msg.on) endSession(room); else resumeSession(room); break;
    case "quiz-start": startQuiz(room); break;
    case "set":
      if (typeof msg.showResults === "boolean") room.live.showResults = msg.showResults;
      if (typeof msg.responding === "boolean") room.live.responding = msg.responding;
      if (typeof msg.qaVisible === "boolean") room.live.qaVisible = msg.qaVisible;
      if (typeof msg.showJoin === "boolean") room.live.showJoin = msg.showJoin;
      if (typeof msg.joinLarge === "boolean") room.live.joinLarge = msg.joinLarge;
      break;
    case "countdown":
      room.live.countdownEndsAt = typeof msg.seconds === "number" && msg.seconds > 0 && msg.seconds <= 3600 ? Date.now() + msg.seconds * 1000 : null;
      break;
    case "clear-slide": {
      const slide = current(room);
      if (!slide || offStage(room)) break;
      responsesDb.clearSlide(room.live.sessionId, slide.id);
      room.responses = room.responses.filter((r) => r.slideId !== slide.id);
      room.unrevealed.delete(slide.id);
      room.rounds.set(slide.id, (room.rounds.get(slide.id) ?? 0) + 1); // an answer still on its way was given before this
      enterSlide(room);
      break;
    }
    case "new-session": {
      const sessionId = sessions.create(room.presentation.id);
      loadSession(room, sessionId);
      room.live.ended = false;
      openOpening(room); // people have to join again, so the new session starts where they can
      room.live.responding = true; // a closed vote carried over would show the target of Guess the number at once
      room.presentedAt = Date.now();
      room.unrevealed.clear(); room.rounds.clear(); room.wishes.clear();
      enterSlide(room);
      // Existing audience sockets must re-join the new session.
      for (const [aws] of room.audience) aws.close(CLOSE.newSession, "new-session");
      room.audience.clear();
      break;
    }
    case "qa-answered": {
      const r = room.responses.find((x) => x.id === msg.responseId);
      if (r) { const meta = { ...r.meta, answered: !!msg.answered }; responsesDb.update({ ...r, meta }); r.meta = meta; }
      break;
    }
    default: return;
  }
  saveLive(room);
  broadcast(room);
}

function onAudience(ws: WebSocket, room: Room, pid: string, msg: AudienceMsg) {
  switch (msg.t) {
    case "respond": {
      if (typeof msg.id !== "string" || msg.id.length > 64) throw new UserError("Bad response id");
      if (room.responses.some((r) => r.id === msg.id) || responsesDb.exists(msg.id)) {
        send(ws, { t: "ack", id: msg.id, ok: true }); // idempotent retry
        return;
      }
      const slide = current(room);
      if (room.live.opening) throw new UserError("The presenter has not started yet", "opening");
      if (room.live.ended) throw new UserError("This session has ended", "ended");
      if (!slide || slide.id !== msg.slideId) throw new UserError("The presenter has moved on", "moved");
      if (!room.live.responding) throw new UserError("Responding is closed", "closed");
      // Which question was this answer given to? A page from before revisions existed cannot say, so its answer is not counted.
      if (typeof msg.revision !== "string") throw new UserError("This page is out of date. Reload it, then answer again.", "outdated");
      if (msg.revision !== revision(room, slide)) throw new UserError("The question changed. Please read it again and answer.", "changed");
      const mine = onSlide(room, slide.id).filter((r) => r.participantId === pid);
      let payload = validate(slide, msg.payload, mine);
      let points = 0;
      if (isQuiz(slide)) {
        const q = room.live.quiz;
        if (!q || q.phase !== "question" || Date.now() > q.endsAt + 500) throw new UserError("Time is up", "time");
        const elapsedMs = Date.now() - q.startedAt;
        points = quizPoints(isCorrect(slide, payload), elapsedMs, slide.config.timeLimit, slide.config.scoring);
        payload = { ...payload, elapsedMs };
      }
      const rec: ResponseRecord = { id: msg.id, slideId: slide.id, participantId: pid, payload, points, meta: {}, createdAt: Date.now() };
      responsesDb.insert(room.live.sessionId, rec, slide);
      room.responses.push(rec);
      send(ws, { t: "ack", id: msg.id, ok: true });
      if (isQuiz(slide)) {
        const answered = new Set(onSlide(room, slide.id).map((r) => r.participantId));
        if ([...connectedParticipants(room)].every((p) => answered.has(p))) return reveal(room);
      }
      scheduleBroadcast(room);
      return;
    }
    case "upvote": {
      const slide = current(room), r = room.responses.find((x) => x.id === msg.responseId), ups: string[] = r?.payload.upvotes ?? [], has = ups.includes(pid);
      const asked = typeof msg.on === "boolean", n = typeof msg.n === "number" && Number.isFinite(msg.n) ? msg.n : 0;
      const answer = (ok: boolean, on: boolean, code?: AckCode) => { if (asked) send(ws, { t: "vote", responseId: String(msg.responseId).slice(0, 64), n, ok, on, ...(code && { code }) }); };
      if (!slide || offStage(room) || !r || r.slideId !== slide.id) return answer(false, has, "moved");
      if (!sharesTexts(view(room), slide)) return answer(false, has, "closed"); // only what phones can see can be upvoted
      if (asked) {
        // A request held up on a connection the phone has already replaced must not undo a newer one.
        const key = `${pid} ${r.id}`, last = room.wishes.get(key), from = String(msg.from ?? "").slice(0, 32);
        if (last?.from === from && n < last.n) return answer(true, has);
        room.wishes.set(key, { from, n });
      }
      const on = asked ? msg.on! : !has;
      if (on !== has) {
        const payload = { ...r.payload, upvotes: on ? [...ups, pid] : ups.filter((x) => x !== pid) };
        try { responsesDb.update({ ...r, payload }); } catch (e) { console.error(e); return answer(false, has, "failed"); } // stored first: nobody sees a vote that is not
        r.payload = payload;
        scheduleBroadcast(room);
      }
      return answer(true, on);
    }
    case "react": {
      if (!(REACTIONS as readonly string[]).includes(msg.emoji)) return;
      for (const p of [...room.presenters, ...room.projectors.keys()]) send(p, { t: "reaction", emoji: msg.emoji });
      return;
    }
    case "profile": {
      const name = String(msg.name ?? "").trim().slice(0, NAME_MAX) || NO_NAME;
      const avatar = AVATAR_SET.includes(msg.avatar) ? msg.avatar : room.participants.get(pid)!.avatar;
      participantsDb.setProfile(pid, name, avatar);
      room.participants.set(pid, { id: pid, name, avatar });
      broadcast(room);
      return;
    }
  }
}
