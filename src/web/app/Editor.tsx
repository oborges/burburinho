// The editor: slides on the left, the real stage in the middle, settings on the right. Its parts are in editor/.
// One deck (deck.ts) holds the presentation. Canvas, inspector, sentence, palette and keyboard all change it through
// `apply`, which is also where a change that would rewrite people's results is stopped.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Symbol } from "@bb/components/brand.tsx";
import { Button, IconButton, Kbd } from "@bb/components/controls.tsx";
import { Banner, ErrorState, SaveStatus } from "@bb/components/feedback.tsx";
import { Icon } from "@bb/components/icons.tsx";
import { StatusBar, TopBar } from "@bb/components/navigation.tsx";
import { CommandPalette, ConfirmDialog, Dialog, Menu, ToastRegion, useToasts, type Command, type MenuItem } from "@bb/components/overlays.tsx";
import { SlideThumbnail } from "@bb/components/presentation.tsx";
import { percents } from "@bb/components/dots.ts";
import { changedStandings, invalidatesResults, itemsOf, unfinished, withItems } from "../../shared/editing.ts";
import { blank, slideName } from "./slide-words.ts";
import { isInteractive, isQuiz, SLIDES, uid, type Category } from "../../shared/slides.ts";
import { THEMES, type Presentation, type Slide, type SlideType, type ThemeId } from "../../shared/types.ts";
import { t, tn } from "../common/i18n.ts";
import { SlideView } from "../common/SlideView.tsx";
import { isDark, loadStageFonts } from "../common/theme.ts";
import { api, Conflict, LoginRequired, Missing, navigate } from "./api.ts";
import { Canvas, CanvasBar } from "./editor/Canvas.tsx";
import { Deck } from "./editor/deck.ts";
import type { Editing } from "./editor/editing-types.ts";
import { Inspector, itemKind, itemMax, itemName, Sentence, TYPE_ICON } from "./editor/Inspector.tsx";
import { PhonePreview } from "./editor/PhonePreview.tsx";
import { useReadability, type Fix, type View } from "./editor/readability.tsx";
import { sampleResults } from "./editor/samples.ts";
import { percentOf, settingsOf, withSetting, type Setting } from "./editor/settings.ts";
import { ShareDialog, useJoinBase } from "./Share.tsx";
import "./editor/editor.css";

const MAC = /Mac|iPhone|iPad/.test(navigator.platform), MOD = MAC ? "⌘" : "Ctrl ", ENTER = MAC ? "⌘↵" : "Ctrl ↵";
const kept = (key: string, fallback: boolean) => { try { const v = localStorage.getItem(`burburinho-ed-${key}`); return v === null ? fallback : v === "1"; } catch { return fallback; } };
function useKept(key: string, fallback: boolean) {
  const [v, set] = useState(() => kept(key, fallback));
  return [v, (x: boolean | ((was: boolean) => boolean)) => set((was) => { const n = typeof x === "function" ? x(was) : x; try { localStorage.setItem(`burburinho-ed-${key}`, n ? "1" : "0"); } catch { /* lasts until reload */ } return n; })] as const;
}
/** Quizzes first: most presentations are games. */
const CATS: Category[] = ["quiz", "question", "content"], TYPES = (Object.keys(SLIDES) as SlideType[]).sort((a, b) => CATS.indexOf(SLIDES[a].category) - CATS.indexOf(SLIDES[b].category));

/** A save without a reply for this long is tried again. If it did arrive, the next one finds out (deck.ts). */
const SAVE_MS = 15_000;

export function Editor({ id }: { id: string }) {
  const [deck, setDeck] = useState<Deck | null>(null), [failed, setFailed] = useState(false);
  useEffect(loadStageFonts, []);
  const load = useCallback(() => {
    setFailed(false);
    const url = `/api/presentations/${id}`;
    api<Presentation>(url).then((p) => setDeck(new Deck(p, {
      save: (json) => api<Presentation>(url, { method: "PUT", json, signal: AbortSignal.timeout(SAVE_MS) }), conflict: (e) => (e instanceof Conflict ? e.body : null),
      guarded: () => api<{ people: Record<string, number>; legacy: string[] }>(`${url}/guarded`),
      online: () => navigator.onLine, signedOut: (e) => e instanceof LoginRequired, gone: (e) => e instanceof Missing,
    })), (e) => { if (e instanceof LoginRequired) throw e; setFailed(true); });
  }, [id]);
  useEffect(load, [load]);
  if (failed) return <main className="bb-root ed-wait"><ErrorState title={t("ed.failed")} body={t("ed.failedBody")} action={<><Button variant="primary" onClick={load}>{t("act.retry")}</Button> <Button onClick={() => navigate("/app")}>{t("ed.toList")}</Button></>} /></main>;
  if (!deck) return <main className="bb-root ed-wait" aria-busy="true"><span className="bb-vh" role="status">{t("ed.loading")}</span></main>;
  return <Desk deck={deck} id={id} />;
}

type Held = { title: string; body: ReactNode; confirm: string; cancel: string; danger?: boolean; run: () => void };

function Desk({ deck, id }: { deck: Deck; id: string }) {
  const p = useSyncExternalStore(deck.subscribe, () => deck.now), save = useSyncExternalStore(deck.subscribe, () => deck.state), people = useSyncExternalStore(deck.subscribe, () => deck.people);
  const [openId, setOpenId] = useState(() => { const n = Number(new URLSearchParams(location.search).get("slide") ?? 0); return (p.slides[n] ?? p.slides[0])?.id; });
  const cur = Math.max(0, p.slides.findIndex((s) => s.id === openId)), slide = p.slides[cur];
  const [selected, select] = useState<string | null>(null), [wanted, setWanted] = useState<string | null>(null);
  const [rail, setRail] = useKept("rail", true), [phone, setPhone] = useState(false), [words, setWords] = useKept("words", true), [qr, setQr] = useKept("qr", false), [view, setView] = useState<View>("sample");
  const [palette, setPalette] = useState(false), [help, setHelp] = useState(false), [sharing, setSharing] = useState(false), [questions, setQuestions] = useState<Held[]>([]), [said, setSaid] = useState<{ id: string; text: string } | null>(null), [drop, setDrop] = useState<number | null>(null);
  const { toasts, push, dismiss } = useToasts();
  const base = useJoinBase(), railList = useRef<HTMLOListElement>(null), dragged = useRef<number | null>(null);
  const latest = useRef(p); latest.current = p;

  const reports = useReadability(p.slides, cur);
  const issues = useMemo(() => p.slides.map(unfinished), [p.slides]);
  const toCheck = p.slides.map((s, i) => issues[i].length > 0 || reports[s.id]?.ok === false), checks = toCheck.filter(Boolean).length;

  // ---------- undo ----------
  type Step = Pick<Presentation, "title" | "theme" | "slides"> & { open: string };
  const past = useRef<Step[]>([]), future = useRef<Step[]>([]), typing = useRef({ key: "", at: 0 });
  const now = (): Step => ({ title: deck.now.title, theme: deck.now.theme, slides: deck.now.slides, open: openId });
  const commit = (patch: Partial<Pick<Presentation, "title" | "theme" | "slides">>, key = "") => {
    const at = Date.now();
    if (!key || key !== typing.current.key || at - typing.current.at > 1200) { past.current = [...past.current.slice(-99), now()]; future.current = []; }
    typing.current = { key, at }; deck.change(patch);
  };
  const travel = (from: typeof past, to: typeof past) => {
    const s = from.current.pop(); if (!s) return;
    to.current.push(now()); typing.current = { key: "", at: 0 };
    deck.change({ title: s.title, theme: s.theme, slides: s.slides }); select(null);
    if (!s.slides.some((x) => x.id === openId) || s.open !== openId) setOpenId(s.open);
  };
  const undo = () => travel(past, future), redo = () => travel(future, past);

  // ---------- questions about answers people already gave: asked one after the other, so no edit is lost behind another ----------
  const held = questions[0], waiting = useRef(0); waiting.current = questions.length;
  const setHeld = (h: Held) => { waiting.current++; setQuestions((q) => [...q, h]); };

  // ---------- slides ----------
  const go = (i: number, focus = false) => {
    const s = p.slides[Math.max(0, Math.min(p.slides.length - 1, i))]; setOpenId(s.id); select(null); setSaid(null); if (view === "hidden") setView("sample");
    if (focus) requestAnimationFrame(() => railList.current?.querySelector<HTMLElement>("[aria-current=true]")?.focus());
  };
  useEffect(() => { railList.current?.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [openId]);

  /** The change goes to a copy placed right after; the answered slide stays as it was. */
  const changeCopy = (edited: Slide, count: number) => setHeld({
    title: tn("copy.title", count), body: <>{t("copy.body")}{!deck.legacy.has(edited.id) && <> {t("copy.open")}</>}{isQuiz(edited) && <> {t("copy.quiz")}</>}</>, confirm: t("copy.do"), cancel: t("copy.no"),
    run: () => {
      const slides = [...deck.now.slides], at = slides.findIndex((s) => s.id === edited.id), copy = { ...structuredClone(edited), id: uid(8) };
      slides.splice(at + 1, 0, copy); commit({ slides }); setOpenId(copy.id); select(null);
      const empty = itemsOf(copy)?.find((x) => !x.label); if (empty) setWanted(empty.id);
      push({ text: t("copy.done", { n: at + 2, m: at + 1 }), tone: "success", action: { label: t("act.undo"), run: undo } });
    },
  });
  /** Every change of a slide, wherever it comes from. False when it was held back. */
  const apply = (next: Slide, key?: string): boolean => {
    const was = deck.now.slides.find((s) => s.id === next.id)!, count = deck.people.get(next.id) ?? 0;
    if (count && invalidatesResults(was, next)) { changeCopy(next, count); return false; }
    commit({ slides: deck.now.slides.map((s) => (s.id === next.id ? next : s)) }, key && `${next.id}.${key}`);
    return true;
  };
  /** The slides as they are now, in this order. A slide the order does not know stays after its neighbour. */
  const inOrder = (order: string[]) => { const all = deck.now.slides, out = order.flatMap((x) => all.filter((s) => s.id === x)); all.forEach((s, i) => { if (!order.includes(s.id)) out.splice(i ? out.indexOf(all[i - 1]) + 1 : 0, 0, s); }); return out; };
  const askOrder = (order: string[], then: () => void) => setHeld({ title: t("stand.title"), body: t("stand.body"), confirm: t("stand.do"), cancel: t("stand.no"), run: () => { deck.agreeToOrder(inOrder(order)); then(); } });
  deck.onHeld = (h) => {
    if (h.kind === "changed") changeCopy(h.edited, h.people); else if (h.kind === "deleted") askDelete(h.slide, h.people);
    else askOrder(h.order, () => commit({ slides: inOrder(h.order) }));
  };
  deck.onMerged = (copies) => {
    past.current = []; future.current = []; // those steps would take back what the other tab did
    if (copies.length) setOpenId(copies[0].id);
    push(copies.length ? { text: tn("merge.copies", copies.length), tone: "success" } : { text: t("merge.done") });
  };
  useEffect(() => { deck.refreshAnswered().catch(() => { /* asked again before anything that depends on it is stored */ }); const back = () => { if (!document.hidden) deck.refreshAnswered().catch(() => {}); }; document.addEventListener("visibilitychange", back); return () => document.removeEventListener("visibilitychange", back); }, [deck]);

  const add = (type: SlideType) => {
    const s = blank(type), slides = [...p.slides]; slides.splice(cur + 1, 0, s);
    // Quiz questions get a leaderboard right after them unless one follows already.
    if (isQuiz(s) && slides[cur + 2]?.type !== "leaderboard") slides.splice(cur + 2, 0, blank("leaderboard"));
    commit({ slides }); setOpenId(s.id); select(null); setView("sample"); setWanted("question");
  };
  const duplicate = () => { const s = { ...structuredClone(slide), id: uid(8) }, slides = [...p.slides]; slides.splice(cur + 1, 0, s); commit({ slides }); setOpenId(s.id); select(null); push({ text: t("ed.duplicated"), tone: "success" }); };
  /** Past leaderboards add up the answered questions before them; an order or a deletion that changes that asks first. */
  const standingsChange = async (after: Slide[]) => { if (!changedStandings(deck.now.slides, after, () => true).length) return false; const m = await deck.refreshAnswered(); return changedStandings(deck.now.slides, after, (x) => m.has(x)).length > 0; };
  const move = async (from: number, to: number) => {
    const before = deck.now.slides; if (to < 0 || to >= before.length || from === to) return;
    const slides = [...before], [s] = slides.splice(from, 1); slides.splice(to, 0, s);
    const order = slides.map((x) => x.id), run = () => { commit({ slides: inOrder(order) }); setOpenId(s.id); push({ text: t("ed.moved", { n: to + 1 }) }); };
    try { if (await standingsChange(slides)) return askOrder(order, run); } catch { return push({ text: t("say.failed"), tone: "error" }); }
    if (deck.now.slides === before) run();
  };
  const askDelete = (s: Slide, count: number) => {
    const i = deck.now.slides.findIndex((x) => x.id === s.id); if (i < 0) return;
    const boards = changedStandings(deck.now.slides, deck.now.slides.filter((x) => x.id !== s.id), (x) => x === s.id).length > 0;
    const old = deck.legacy.has(s.id);
    setHeld({ title: t(old ? "del.title" : "del.open", { n: i + 1 }), body: <>{tn(old ? "del.body" : "del.openBody", count)}{boards && <> {t(old ? "del.standings" : "del.openStandings")}</>}</>, confirm: t("del.do"), cancel: t("del.no"), danger: true, run: () => { deck.agreeToDelete(s.id); drop1(s); } });
  };
  const drop1 = (s: Slide) => {
    const all = deck.now.slides, i = all.findIndex((x) => x.id === s.id), slides = all.filter((x) => x.id !== s.id); if (!slides.length) return;
    commit({ slides }); if (s.id === openId) setOpenId(slides[Math.min(i, slides.length - 1)].id); select(null);
    push({ text: t("ed.deleted", { n: i + 1 }), action: { label: t("act.undo"), run: undo } });
    requestAnimationFrame(() => railList.current?.querySelector<HTMLElement>("[aria-current=true]")?.focus());
  };
  const remove = () => { if (p.slides.length < 2) return; const n = people.get(slide.id) ?? 0; if (n) askDelete(slide, n); else drop1(slide); };

  // ---------- the open slide ----------
  const list = itemsOf(slide), want = (x: string | null) => {
    if (x && matchMedia("(max-width: 860px)").matches) { document.querySelector<HTMLElement>(x === "question" ? ".ed-narrow-only textarea" : `[data-inspector-field="${x}"]`)?.focus(); return; }
    setWanted(x);
  };
  const edit: Editing = {
    selected, select, wanted, want, name: (i) => itemName(slide, i),
    patch: (c, key) => apply({ ...slide, config: { ...slide.config, ...c } } as Slide, key),
    setItem: (i, label) => apply(withItems(slide, list!.map((x, k) => (k === i ? { ...x, label } : x))), `item${i}`),
    addItem: () => { if (!list || list.length >= itemMax(slide)) return; const x = { id: uid(6), label: "" }; if (apply(withItems(slide, [...list, x]))) { select(x.id); if (matchMedia("(max-width: 860px)").matches) setTimeout(() => want(x.id), 60); else setWanted(x.id); } },
    removeItem: (i) => {
      if (!list || list.length <= 2) return;
      const gone = edit.name(i), rest = list.filter((_, k) => k !== i); let next = withItems(slide, rest), right = -1;
      if (next.type === "quiz_choice" && next.config.correctId === list[i].id) { right = Math.min(i, rest.length - 1); next = { ...next, config: { ...next.config, correctId: rest[right].id } }; }
      if (apply(next)) { select(null); push({ text: right >= 0 ? t("item.newCorrect", { x: gone, y: rest[right].label || edit.name(right) }) : t("item.removed", { x: gone }), action: { label: t("act.undo"), run: undo } }); }
    },
    moveItem: (i, by) => { const j = i + by; if (!list || j < 0 || j >= list.length) return; const l = [...list]; [l[i], l[j]] = [l[j], l[i]]; apply(withItems(slide, l)); },
  };
  /** A setting. When it changes what the percentages are a share of, the editor says so, with this slide's own numbers. */
  const set = (x: Setting, v: string) => {
    const next = withSetting(slide, x, v); if (!apply(next)) return;
    if (slide.type !== "multiple_choice" || next.type !== "multiple_choice" || !slide.config.multiple || !next.config.multiple || !next.config.showPercent) return;
    const was = percentOf(slide.config), is = percentOf(next.config); if (was === is) return;
    const a = sampleResults(next) as { counts: Record<string, number>; voters: number }, counts = next.config.options.map((o) => a.counts[o.id] ?? 0), top = counts.indexOf(Math.max(...counts));
    const ofPeople = Math.round((counts[top] / a.voters) * 100), ofChoices = percents(counts)[top], label = next.config.options[top].label || itemName(next, top);
    setSaid({ id: slide.id, text: is === "choices" ? t("pct.toChoices", { x: label, a: ofPeople, b: ofChoices }) : t("pct.toPeople", { x: label, a: ofChoices, b: ofPeople }) });
  };
  const fix = (f: Fix) => {
    if (f.kind === "chart") { const s = settingsOf(slide).find((x) => x.id === "chart")!; set(s, f.chart); push({ text: t("fix.done.chart", { chart: t(`chart.${f.chart}`).toLowerCase() }), tone: "success", action: { label: t("act.undo"), run: undo } }); }
    if (f.kind !== "split") return;
    const rest = { ...structuredClone(slide), id: uid(8), notes: undefined }; let first: Slide, second: Slide;
    if (f.lines && slide.type === "text") { const l = slide.config.body.split("\n"); first = { ...slide, config: { ...slide.config, body: l.slice(0, -f.n).join("\n") } }; second = { ...rest, config: { ...slide.config, body: l.slice(-f.n).join("\n") } } as Slide; }
    else { first = withItems(slide, list!.slice(0, -f.n)); second = withItems(rest as Slide, list!.slice(-f.n)); }
    const count = deck.people.get(slide.id) ?? 0; if (count && invalidatesResults(slide, first)) return changeCopy(first, count);
    commit({ slides: deck.now.slides.flatMap((s) => (s.id === slide.id ? [first, second] : [s])) });
    push({ text: t("fix.done.split", { n: cur + 2 }), tone: "success", action: { label: t("act.undo"), run: undo } });
  };

  // ---------- leaving ----------
  const leave = async (path: string) => { const ok = await deck.flush(); if (waiting.current) return; if (ok) return navigate(path); push({ text: t("save.stay"), tone: "error", action: { label: t("save.leave"), run: () => navigate(path) } }); };
  const present = () => leave(`/app/p/${id}/present?${cur ? `slide=${cur}` : "from=start"}`);
  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => { if (deck.unsaved || waiting.current) { void deck.flush(); e.preventDefault(); } }, again = () => { if (deck.unsaved && !document.hidden) void deck.flush(); };
    addEventListener("beforeunload", on); addEventListener("online", again); document.addEventListener("visibilitychange", again);
    return () => { removeEventListener("beforeunload", on); removeEventListener("online", again); document.removeEventListener("visibilitychange", again); void deck.flush(); };
  }, [deck]);

  // ---------- commands and keys ----------
  const openAdd = () => document.querySelector<HTMLElement>(".ed-add")?.click();
  const nextCheck = () => { const n = p.slides.length; for (let k = 1; k <= n; k++) if (toCheck[(cur + k) % n]) return go((cur + k) % n); };
  const actions: MenuItem[] = [
    { id: "up", label: t("ed.up"), icon: "up", disabled: cur === 0, onSelect: () => void move(cur, cur - 1) }, { id: "down", label: t("ed.down"), icon: "down", disabled: cur === p.slides.length - 1, onSelect: () => void move(cur, cur + 1) },
    { id: "dup", label: t("ed.duplicate"), icon: "copy", kbd: `${MOD}D`, onSelect: duplicate }, "separator",
    { id: "del", label: t(p.slides.length > 1 ? "ed.delete" : "ed.onlyOne"), icon: "trash", danger: true, disabled: p.slides.length < 2, onSelect: remove },
  ];
  const G = { deck: t("cmd.deck"), slide: t("cmd.slide"), view: t("cmd.view2"), go: t("cmd.gotoSlide") };
  const commands: Command[] = !palette ? [] : [
    { id: "present", label: t("key.present"), group: G.deck, icon: "play", kbd: ENTER, run: present }, { id: "invite", label: t("ed.invite"), group: G.deck, icon: "qr", run: () => setSharing(true) },
    { id: "results", label: t("ed.results"), group: G.deck, icon: "chart", run: () => void leave(`/app/p/${id}/results`) }, { id: "back", label: t("ed.back"), group: G.deck, icon: "back", run: () => void leave("/app") },
    { id: "undo", label: t("cmd.undo"), group: G.deck, icon: "reset", kbd: `${MOD}Z`, run: undo }, { id: "redo", label: t("cmd.redo"), group: G.deck, icon: "refresh", kbd: MAC ? "⇧⌘Z" : "Ctrl Y", run: redo },
    ...(checks ? [{ id: "check", label: t("cmd.check"), group: G.deck, icon: "alert" as const, run: nextCheck }] : []),
    ...(list && list.length < itemMax(slide) ? [{ id: "item", label: t(`item.add.${itemKind(slide)}`), group: G.slide, icon: "plus" as const, run: edit.addItem }] : []),
    ...settingsOf(slide).filter((s) => s.id === "chart").flatMap((s) => s.options!.filter((o) => o.value !== s.value).map((o) => ({ id: `chart-${o.value}`, label: t("cmd.chart", { chart: o.control.toLowerCase() }), group: G.slide, icon: "chart" as const, run: () => set(s, o.value) }))),
    { id: "dup", label: t("key.dup"), group: G.slide, icon: "copy", kbd: `${MOD}D`, run: duplicate }, ...(p.slides.length > 1 ? [{ id: "del", label: t("ed.delete"), group: G.slide, icon: "trash" as const, run: remove }] : []),
    ...TYPES.map((x) => ({ id: `add-${x}`, label: t("cmd.addType", { type: t(`type.${x}`) }), group: G.slide, icon: TYPE_ICON[x], run: () => add(x) })),
    { id: "words", label: t("cmd.words"), group: G.view, icon: "text", run: () => setWords((v) => !v) }, { id: "phone", label: t("key.phone"), group: G.view, icon: "phone", kbd: "P", run: () => setPhone((v) => !v) },
    { id: "rail", label: t("key.rail"), group: G.view, icon: "rail", kbd: "[", run: () => setRail((v) => !v) }, { id: "keys", label: t("key.title"), group: G.view, icon: "keyboard", kbd: "?", run: () => setHelp(true) },
    ...THEMES.filter((x) => x !== p.theme).map((x) => ({ id: `stage-${x}`, label: t("cmd.stage", { name: t(`theme.${x}`) }), group: G.view, icon: isDark(x) ? "moon" as const : "sun" as const, run: () => commit({ theme: x }) })),
    ...p.slides.map((s, i) => ({ id: `s-${s.id}`, label: `${i + 1}. ${slideName(s)}`, group: G.go, icon: TYPE_ICON[s.type], run: () => go(i) })),
  ];
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (document.querySelector("dialog[open], [role=menu]")) return;
    const el = e.target as HTMLElement, field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && (el as HTMLInputElement).type !== "checkbox", k = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey) {
      const run = { k: () => setPalette(true), enter: present, d: duplicate, s: () => { void deck.flush(); push({ text: t("save.typing") }); } }[k];
      if (run) { e.preventDefault(); return void run(); }
      if (!field && (k === "z" || k === "y")) { e.preventDefault(); return k === "y" || e.shiftKey ? redo() : undo(); }
      return;
    }
    if (field) return;
    const arrow = k === "arrowdown" || k === "arrowup" ? (k === "arrowdown" ? 1 : -1) : 0, inRail = !!el.closest(".ed-rail li");
    if (arrow && !el.closest("[role=radiogroup], [role=toolbar], .ed-inspector")) { e.preventDefault(); return e.altKey ? void move(cur, cur + arrow) : go(cur + arrow, inRail); }
    if (e.altKey) return;
    if (k === "[") setRail((v) => !v); else if (k === "p") setPhone((v) => !v); else if (k === "n") { e.preventDefault(); openAdd(); } else if (k === "?") setHelp(true);
    else if (k === "escape") select(null);
    else if (k === "delete" || k === "backspace") { if (selected && list && !inRail) { e.preventDefault(); edit.removeItem(list.findIndex((x) => x.id === selected)); } else if (inRail) { e.preventDefault(); remove(); } }
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); addEventListener("keydown", on); return () => removeEventListener("keydown", on); }, []);

  const addItems: MenuItem[] = CATS.flatMap((c): MenuItem[] => [{ heading: t(`cat.${c as "question" | "quiz" | "content"}`) }, ...TYPES.filter((x) => SLIDES[x].category === c).map((x) => ({ id: x, label: t(`type.${x}`), icon: TYPE_ICON[x], onSelect: () => add(x) }))]);
  const card = isInteractive(slide) && !isQuiz(slide), hidden = card;
  return (
    <div className={`bb-root ed${rail ? "" : " rail-off"}${phone ? " with-phone" : ""}`}>
      <TopBar label={t("ed.bar")}
        start={<><IconButton icon="back" label={t("ed.back")} onClick={() => void leave("/app")} /><Symbol size={22} />
          <input className="ed-title" aria-label={t("ed.title")} placeholder={t("ed.untitled")} maxLength={120} value={p.title} onChange={(e) => commit({ title: e.target.value }, "title")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
          <SaveStatus state={save === "signin" || save === "gone" ? "error" : save} labels={{ saving: t("save.saving"), saved: t("save.saved"), offline: t("save.offline"), error: t(save === "signin" ? "save.signin" : save === "gone" ? "save.gone" : "save.error") }} /></>}
        end={<>
          <Button variant="ghost" icon="search" kbd={`${MOD}K`} className="ed-cmd" aria-label={t("ed.commands")} title={t("ed.commands")} onClick={() => setPalette(true)} />
          <IconButton icon="chart" label={t("ed.results")} onClick={() => void leave(`/app/p/${id}/results`)} /><IconButton icon="qr" label={t("ed.invite")} onClick={() => setSharing(true)} />
          <Button variant="ghost" icon="phone" aria-pressed={phone} className={`ed-phone-toggle${phone ? " is-on" : ""}`} aria-label={t("ed.phone")} onClick={() => setPhone(!phone)}>{t("ed.phone")}</Button>
          <Button variant="primary" icon="play" kbd={ENTER} onClick={present}>{t("ed.present")}</Button></>} />

      <nav className="ed-rail" aria-label={t("ed.slides")}>
        <div className="ed-rail-head">
          <IconButton icon="rail" size="s" label={t(rail ? "ed.railClose" : "ed.railOpen")} aria-expanded={rail} onClick={() => setRail(!rail)} />
          {rail && <h2>{t("ed.slides")}</h2>}
          <Menu label={t("ed.addWhich")} items={addItems} trigger={(x) => <IconButton {...x} icon="plus" size="s" className="ed-add" label={t("ed.add")} />} />
        </div>
        <ol ref={railList} onDragOver={(e) => e.preventDefault()}>
          {p.slides.map((s, i) => (
            <li key={s.id} draggable className={drop === i ? (dragged.current! < i ? "is-drop-after" : "is-drop-before") : undefined}
              onDragStart={(e) => { dragged.current = i; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => { dragged.current = null; setDrop(null); }}
              onDragOver={(e) => { if (dragged.current !== null) { e.preventDefault(); if (drop !== i) setDrop(i === dragged.current ? null : i); } }} onDrop={(e) => { e.preventDefault(); if (dragged.current !== null) void move(dragged.current, i); dragged.current = null; setDrop(null); }}>
              <Thumb slide={s} index={i} theme={p.theme} current={i === cur} flag={toCheck[i] ? t("chk.flag") : undefined} onSelect={go} />
            </li>))}
        </ol>
      </nav>

      <main className="ed-canvas" aria-label={t("ed.canvas", { n: cur + 1 })} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("textarea, button, select, input, label, [role=toolbar]")) select(null); }}>
        <div className="ed-sheet">
          <CanvasBar view={view} setView={setView} qr={qr} setQr={setQr} hasAnswers={slide.type !== "text"} hasQr={card} hasHidden={hidden}>
            {list && list.length < itemMax(slide) && <button type="button" className="ed-add-item" aria-label={t(`item.add.${itemKind(slide)}`)} title={t(`item.add.${itemKind(slide)}`)} onClick={edit.addItem}><Icon name="plus" size={13} /><span>{t(`item.add.${itemKind(slide)}`)}</span></button>}
          </CanvasBar>
          <Canvas p={p} index={cur} slide={slide} view={view} qr={qr} edit={edit} base={base} />
        </div>
        <Sentence slide={slide} set={set} open={words} setOpen={setWords} />
        {said?.id === slide.id && <div className="ed-said"><Banner title={said.text} onDismiss={() => setSaid(null)} dismissLabel={t("say.close")} /></div>}
      </main>

      {phone && <PhonePreview p={p} index={cur} slide={slide} onClose={() => setPhone(false)} />}

      <Inspector legacy={deck.legacy.has(slide.id)} key={slide.id} p={p} slide={slide} edit={edit} set={set} setTheme={(theme: ThemeId) => commit({ theme })} setNotes={(notes) => apply({ ...slide, notes }, "notes")} actions={actions}
        issues={issues[cur]} report={reports[slide.id]} people={people.get(slide.id) ?? 0} onFix={fix} onShow={(r) => { setView(r.view); if (card) setQr(r.qr); }} onResults={() => void leave(`/app/p/${id}/results`)} />

      <StatusBar>
        <span>{t("st.position", { n: cur + 1, m: p.slides.length })}</span>
        <span className="ed-keys"><Kbd>↑</Kbd><Kbd>↓</Kbd> {t("st.slides")} <Kbd>[</Kbd> {t("st.panel")} <Kbd>P</Kbd> {t("st.phone")} <Kbd>?</Kbd> {t("st.keys")}</span>
        {checks ? <button type="button" className="ed-checkline" onClick={nextCheck}><Icon name="alert" size={13} />{tn("chk.some", checks)}</button> : <span className="ed-checkline"><Icon name="check" size={13} />{t("chk.ok")}</span>}
      </StatusBar>

      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} placeholder={t("cmd.ph")} empty={t("cmd.empty")} label={t("ed.commands")} />
      <Shortcuts open={help} onClose={() => setHelp(false)} />
      {held && <ConfirmDialog open key={questions.length} onClose={() => setQuestions((q) => q.filter((x) => x !== held))} onConfirm={held.run} title={held.title} description={held.body} confirm={held.confirm} cancel={held.cancel} tone={held.danger ? "danger" : "primary"} />}
      {sharing && <ShareDialog p={p} onClose={() => setSharing(false)} />}
      <ToastRegion toasts={toasts} dismiss={dismiss} closeLabel={t("say.close")} regionLabel={t("say.region")} />
    </div>
  );
}

function Thumb({ slide, index, theme, current, flag, onSelect }: { slide: Slide; index: number; theme: ThemeId; current: boolean; flag?: string; onSelect: (i: number) => void }) {
  const results = useMemo(() => sampleResults(slide), [slide]);
  return <SlideThumbnail index={index} label={slideName(slide)} kind={t(`type.${slide.type}`)} kindIcon={TYPE_ICON[slide.type]} current={current} flag={flag} tabIndex={current ? 0 : -1} theme={theme} onSelect={() => onSelect(index)}><SlideView slide={slide as any} agg={results} /></SlideThumbnail>;
}

function Shortcuts({ open, onClose }: { open: boolean; onClose: () => void }) {
  const keys: [string[], string][] = [
    [[`${MOD}K`], t("key.commands")], [[ENTER], t("key.present")], [["↑", "↓"], t("key.slides")], [["N"], t("key.new")], [["Enter"], t("key.next")], [MAC ? ["⌥↑", "⌥↓"] : ["Alt ↑", "Alt ↓"], t("key.move")], [[`${MOD}D`], t("key.dup")],
    [[`${MOD}Z`, MAC ? "⇧⌘Z" : "Ctrl Y"], t("key.undo")], [["⌫"], t("key.del")], [["["], t("key.rail")], [["P"], t("key.phone")], [["Esc"], t("key.esc")], [["?"], t("key.help")],
  ];
  return <Dialog open={open} onClose={onClose} title={t("key.title")} actions={<Button onClick={onClose}>{t("key.close")}</Button>}><dl className="ed-keylist">{keys.map(([k, l]) => <div key={l}><dt>{k.map((x) => <Kbd key={x}>{x}</Kbd>)}</dt><dd>{l}</dd></div>)}</dl></Dialog>;
}
