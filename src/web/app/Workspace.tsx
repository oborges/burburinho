// The presenter's workspace: every presentation, what is live now, and the trash.
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Logo, Symbol } from "@bb/components/brand.tsx";
import { Badge, Button, IconButton, Kbd, SearchField, Segmented, Select, TextField } from "@bb/components/controls.tsx";
import { ResponseMeter } from "@bb/components/dataviz.tsx";
import { Banner, EmptyState, ErrorState, Skeleton } from "@bb/components/feedback.tsx";
import { Icon } from "@bb/components/icons.tsx";
import { SideNav, TopBar } from "@bb/components/navigation.tsx";
import { CommandPalette, ConfirmDialog, Dialog, Menu, ToastRegion, useToasts, type Command, type MenuItem } from "@bb/components/overlays.tsx";
import { LiveStatus, Stage } from "@bb/components/presentation.tsx";
import { blank } from "./slide-words.ts";
import type { Presentation, SlideType, ThemeId } from "../../shared/types.ts";
import type { Cover, LiveItem, TrashItem, WorkspaceItem } from "../../shared/workspace.ts";
import { formatNumber, formatWhen, locale, t, tn } from "../common/i18n.ts";
import { SlideView } from "../common/SlideView.tsx";
import { loadStageFonts } from "../common/theme.ts";
import { api, LocalOnly, LoginRequired, navigate } from "./api.ts";
import { copyText, openProjector } from "./links.ts";
import { ShareDialog, useJoinBase } from "./Share.tsx";
import { starters } from "./starters.ts";
import { byAge, find, GROUP_FROM, inSection, pathOf, sectionAt, sorted, SORTS, type Found, type Section, type Sort } from "./workspace-model.ts";
import "./workspace.css";

type Data = { presentations: WorkspaceItem[]; trash: number; live: LiveItem[] };
type View = "grid" | "list";
const LIVE_EVERY = 5000;
const COMMAND_K = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

const remembered = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => { try { const v = localStorage.getItem(key) as T; return allowed.includes(v) ? v : fallback; } catch { return fallback; } };
const remember = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* storage is off: the choice lasts until reload */ } };
/** Sign-in problems belong to main.tsx, which listens for unhandled rejections. Everything else is handled here. */
const isAccess = (e: unknown) => e instanceof LoginRequired || e instanceof LocalOnly;

/** One slide that cannot be drawn must not take the whole workspace down. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}
/** The real slide, drawn small. Decorative: the title next to it names the presentation. */
function Thumb({ cover, theme }: { cover: Cover | null; theme: ThemeId }) {
  return <span className="ws-thumb" aria-hidden="true"><Stage theme={theme}>{cover && <Safe><SlideView slide={cover.slide} agg={cover.results} /></Safe>}</Stage></span>;
}

export function Workspace({ path }: { path: string }) {
  const section = sectionAt(path);
  const [data, setData] = useState<Data | null>(null);
  const [trash, setTrash] = useState<TrashItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get("q") ?? "");
  const [sort, setSort] = useState<Sort>(() => remembered("burburinho-sort", SORTS, "edited"));
  const [view, setView] = useState<View>(() => remembered("burburinho-view", ["grid", "list"], "grid"));
  const [sharing, setSharing] = useState<WorkspaceItem | null>(null);
  const [renaming, setRenaming] = useState<WorkspaceItem | null>(null);
  const [ending, setEnding] = useState<WorkspaceItem | null>(null);
  const [palette, setPalette] = useState(false);
  const { toasts, push, dismiss } = useToasts();
  const heading = useRef<HTMLHeadingElement>(null);
  const base = useJoinBase();
  const now = Date.now();

  useEffect(loadStageFonts, []);

  // On a phone the sections scroll sideways: keep the open one in view.

  // ---------- data ----------
  const load = useCallback(async () => {
    try {
      const [d, tr] = await Promise.all([api<Data>("/api/workspace"), section === "trash" ? api<TrashItem[]>("/api/trash") : null]);
      setData(d); if (tr) setTrash(tr); setFailed(false);
    } catch (e) { if (isAccess(e)) throw e; setFailed(true); }
  }, [section]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    // Live numbers move every few seconds; the list only when you come back to this window.
    const tick = setInterval(() => {
      if (document.hidden) return;
      api<LiveItem[]>("/api/live").then((live) => { setData((d) => d && { ...d, live }); setFailed(false); }, (e) => { if (isAccess(e)) throw e; setFailed(true); });
    }, LIVE_EVERY);
    const back = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", back); };
  }, [load]);

  const search = (q: string) => {
    setQuery(q);
    const u = new URL(location.href); if (q) u.searchParams.set("q", q); else u.searchParams.delete("q");
    history.replaceState(null, "", u);
  };
  const open = (s: Section, q = "") => { setQuery(q); navigate(pathOf(s) + (q ? `?q=${encodeURIComponent(q)}` : "")); requestAnimationFrame(() => heading.current?.focus()); };
  const chooseView = (v: View) => { setView(v); remember("burburinho-view", v); };
  const chooseSort = (s: Sort) => { setSort(s); remember("burburinho-sort", s); };

  // ---------- actions ----------
  /** Runs one action; a failure is always said out loud. */
  const attempt = async (run: () => Promise<void>) => {
    try { await run(); } catch (e) { if (isAccess(e)) throw e; push({ text: t("say.failed"), tone: "error" }); }
  };
  const create = (type?: SlideType) => {
    if (busy) return;
    setBusy(true);
    return attempt(async () => {
      const p = await api<Presentation>("/api/presentations", { method: "POST", json: { title: t("ed.untitled") } });
      if (type) await api(`/api/presentations/${p.id}`, { method: "PUT", json: { slides: [blank(type)] } });
      navigate(`/app/p/${p.id}/edit`);
    }).finally(() => setBusy(false));
  };
  const restore = (p: { id: string; title: string }) => attempt(async () => {
    await api(`/api/trash/${p.id}/restore`, { method: "POST" });
    setTrash((l) => l && l.filter((x) => x.id !== p.id));
    push({ text: t("say.restored", { title: p.title }), tone: "success" });
    await load(); heading.current?.focus();
  });
  const toTrash = (p: WorkspaceItem) => attempt(async () => {
    await api(`/api/presentations/${p.id}`, { method: "DELETE" });
    push({ text: t("say.trashed", { title: p.title }), action: { label: t("act.undo"), run: () => restore(p) } });
    await load(); heading.current?.focus();
  });
  const copyJoin = async (p: WorkspaceItem) => { const ok = await copyText(`${base}/${p.slug}`); push(ok ? { text: t("say.copied"), tone: "success" } : { text: t("say.copyFailed"), tone: "error" }); };
  const rename = (p: WorkspaceItem, title: string) => attempt(async () => {
    await api(`/api/presentations/${p.id}`, { method: "PUT", json: { title } });
    push({ text: t("say.renamed", { title }), tone: "success" }); await load();
  });
  const liveOf = (p: { id: string }) => data?.live.find((l) => l.id === p.id);
  const menu = (p: WorkspaceItem): MenuItem[] => [
    { id: "present", label: t("act.present"), icon: "play", onSelect: () => navigate(`/app/p/${p.id}/present`) },
    { id: "edit", label: t("act.edit"), icon: "edit", onSelect: () => navigate(`/app/p/${p.id}/edit`) },
    { id: "results", label: t("act.results"), icon: "chart", onSelect: () => navigate(`/app/p/${p.id}/results`) },
    "separator",
    { id: "share", label: t("act.share"), icon: "qr", onSelect: () => setSharing(p) },
    { id: "copy", label: t("act.copy"), icon: "link", onSelect: () => copyJoin(p) },
    "separator",
    { id: "rename", label: t("act.rename"), icon: "text", onSelect: () => setRenaming(p) },
    { id: "trash", label: t("act.trash"), icon: "trash", danger: true, onSelect: () => (liveOf(p)?.participants ? setEnding(p) : toTrash(p)) },
  ];

  // ---------- keyboard ----------
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (document.querySelector("dialog[open], [role=menu]")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return setPalette(true); }
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
    if (e.key === "/") { e.preventDefault(); document.querySelector<HTMLInputElement>(".ws-search input")?.focus(); }
    else if (e.key === "n") create();
    else if (e.key === "v" && section !== "trash") chooseView(view === "grid" ? "list" : "grid");
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); addEventListener("keydown", on); return () => removeEventListener("keydown", on); }, []);

  // ---------- what to show ----------
  const all = data?.presentations ?? [];
  const found = useMemo(() => find(sorted(all.filter((p) => inSection(p, section)), sort, locale()), query), [all, section, sort, query]);
  const foundTrash = useMemo(() => find(trash ?? [], query), [trash, query]);
  const counts = { all: all.length, presented: all.filter((p) => p.presented).length, drafts: all.filter((p) => !p.presented).length, trash: data?.trash ?? 0 };
  const loading = !data || (section === "trash" && !trash);
  const first = !!data && !all.length && section !== "trash" && !query;
  const title = { all: t("ws.all"), presented: t("ws.presented"), drafts: t("ws.drafts"), trash: t("ws.trash") }[section];
  const shown = section === "trash" ? foundTrash.length : found.length;
  const nav = ([["all", "folder"], ["presented", "people"], ["drafts", "edit"], ["trash", "trash"]] as const).map(([id, icon]) => ({ id, icon, label: t(`ws.${id}`), short: id === "all" ? t("ws.allShort") : undefined, href: pathOf(id), count: data ? counts[id] : undefined }));
  const commands: Command[] = [
    { id: "new", label: t("ws.new"), group: t("cmd.actions"), icon: "plus", kbd: "N", run: () => { create(); } },
    ...(section === "trash" ? [] : [{ id: "view", label: t("cmd.view"), group: t("cmd.actions"), icon: "grid" as const, kbd: "V", run: () => chooseView(view === "grid" ? "list" : "grid") }]),
    ...nav.map((n) => ({ id: `go-${n.id}`, label: n.label, group: t("cmd.goto"), icon: n.icon, run: () => open(n.id) })),
    ...all.map((p) => ({ id: `p-${p.id}`, label: p.title, group: t("ws.all"), icon: "folder" as const, run: () => navigate(`/app/p/${p.id}/edit`) })),
  ];
  const row = { now, liveOf, menu };

  return (
    <div className="bb-root ws">
      <TopBar label="Burburinho"
        start={<a className="ws-home" href="/app" aria-label={t("ws.home")} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); open("all"); }}><span className="ws-logo"><Logo size={20} /></span><span className="ws-symbol"><Symbol size={26} /></span></a>}
        middle={<div className="ws-search"><SearchField label={section === "trash" ? t("ws.searchTrash") : t("ws.search")} shortcut={query ? undefined : "/"} value={query} onChange={(e) => search(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { if (query) search(""); else e.currentTarget.blur(); } }} />
          {query && <IconButton icon="x" size="s" label={t("ws.clear")} onClick={() => { search(""); document.querySelector<HTMLInputElement>(".ws-search input")?.focus(); }} />}</div>}
        end={first ? undefined : <Button variant="primary" icon="plus" loading={busy} onClick={() => create()} aria-label={t("ws.new")}>{t("ws.new")}</Button>} />

      <SideNav label={t("ws.nav")} items={nav} current={section} onSelect={(id) => open(id as Section)}
        footer={<p className="ws-hints"><span><Kbd>/</Kbd>{t("hint.search")}</span><span><Kbd>N</Kbd>{t("hint.new")}</span><span><Kbd>V</Kbd>{t("hint.view")}</span><span><Kbd>{COMMAND_K}</Kbd>{t("hint.commands")}</span></p>} />

      <main className="ws-main">
        {failed && data && <Banner tone="warning" title={t("say.stale")} action={<Button size="s" onClick={load}>{t("act.retry")}</Button>} />}
        {section === "all" && !query && data?.live.map((l) => <LiveStrip key={l.id} live={l} now={now} onProjector={async () => { if (!(await openProjector(l.id))) push({ text: t("projector.failed"), tone: "error" }); }} />)}

        {!first && <header className="ws-head">
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
          {section !== "trash" && !!counts[section] && <div className="ws-tools">
            <Select label={t("ws.sort")} hideLabel value={sort} onChange={(e) => chooseSort(e.target.value as Sort)} options={SORTS.map((s) => [s, t(`sort.${s}`)])} />
            <Segmented label={t("ws.view")} value={view} onChange={chooseView} options={[["grid", <><Icon name="grid" /><span className="bb-vh">{t("view.grid")}</span></>], ["list", <><Icon name="list" /><span className="bb-vh">{t("view.list")}</span></>]]} />
          </div>}
        </header>}
        {section === "trash" && !!trash?.length && <p className="ws-about">{t("trash.about")}</p>}
        <p className="bb-vh" role="status">{query && !loading ? tn("found", shown) : ""}</p>

        {loading ? (failed ? <ErrorState title={t("load.failed")} body={t("load.failedBody")} action={<Button variant="primary" onClick={load}>{t("act.retry")}</Button>} /> : <Loading view={section === "trash" ? "list" : view} />)
          : first ? <FirstRun busy={busy} heading={heading} onCreate={create} />
          : section === "trash" ? (foundTrash.length ? <TrashList found={foundTrash} now={now} onRestore={restore} />
            : query ? <NoMatch query={query} onClear={() => search("")} /> : <EmptyState title={t("trash.empty")} body={t("trash.emptyBody")} />)
          : found.length ? (view === "list" ? <List found={found} {...row} /> : <Grid found={found} grouped={sort === "edited" && !query && found.length >= GROUP_FROM} {...row} />)
          : query ? <NoMatch query={query} onClear={() => search("")} elsewhere={section === "all" ? 0 : find(all, query).length} onElsewhere={() => open("all", query)} />
          : <EmptyState title={t(section === "drafts" ? "none.drafts" : "none.presented")} body={t(section === "drafts" ? "none.draftsBody" : "none.presentedBody")} />}
      </main>

      {sharing && <ShareDialog p={sharing} onClose={() => setSharing(null)} />}
      {renaming && <Rename p={renaming} onClose={() => setRenaming(null)} onSave={(title) => rename(renaming, title)} />}
      <ConfirmDialog open={!!ending} onClose={() => setEnding(null)} onConfirm={() => ending && toTrash(ending)} tone="danger" title={t("trashLive.title")}
        description={ending ? tn("trashLive", liveOf(ending)?.participants ?? 0, { title: ending.title }) : ""} confirm={t("trashLive.confirm")} cancel={t("act.cancel")} />
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} placeholder={t("cmd.placeholder")} empty={t("cmd.empty")} label={t("cmd.label")} />
      <ToastRegion toasts={toasts} dismiss={dismiss} closeLabel={t("say.close")} regionLabel={t("say.region")} />
    </div>
  );
}

// ---------- live now ----------

function LiveStrip({ live: l, now, onProjector }: { live: LiveItem; now: number; onProjector: () => void }) {
  return (
    <section className="ws-live" aria-label={`${t("live.now")}: ${l.title}`}>
      <Thumb cover={l.cover} theme={l.theme} />
      <div className="ws-live-text">
        <LiveStatus state={l.presenting ? "live" : "idle"} labels={{ live: t("live.now"), idle: t("live.waiting"), reconnecting: "", offline: "", ended: "" }} />
        <h2>{l.title}</h2>
        <p>{t("live.where", { at: l.slideIndex + 1, total: l.slideCount, when: formatWhen(l.startedAt, { now, inline: true }) })}</p>
        {l.participants ? <ResponseMeter n={l.responded} total={l.participants} label={t("live.answered", { answered: l.responded, joined: l.participants })} /> : <p>{t("live.alone")}</p>}
      </div>
      <div className="ws-live-act">
        <Button variant="primary" size="l" icon="play" onClick={() => navigate(`/app/p/${l.id}/present`)}>{t("live.presenter")}</Button>
        <Button size="l" icon="expand" onClick={onProjector}>{t("projector.open")}</Button>
      </div>
    </section>
  );
}

// ---------- the collection ----------

type RowProps = { now: number; liveOf: (p: WorkspaceItem) => LiveItem | undefined; menu: (p: WorkspaceItem) => MenuItem[] };
const Actions = ({ p, menu }: { p: WorkspaceItem; menu: RowProps["menu"] }) => (
  <Menu label={t("act.for", { title: p.title })} items={menu(p)} align="end" trigger={(props) => <IconButton icon="more" label={t("act.for", { title: p.title })} {...props} />} />
);
const State = ({ p, live }: { p: WorkspaceItem; live?: LiveItem }) => (live ? <Badge tone="live" dot>{t("card.live")}</Badge> : !p.presented ? <Badge>{t("card.draft")}</Badge> : null);
/** The title is the one link of a card or row; CSS stretches it over the preview. */
const Title = ({ p }: { p: WorkspaceItem }) => <a className="ws-title" href={`/app/p/${p.id}/edit`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate(`/app/p/${p.id}/edit`); }}>{p.title}</a>;
const Match = ({ f }: { f: Found<WorkspaceItem> }) => (f.slide === null ? null : <span className="ws-match">{t("card.match", { n: f.slide + 1, text: f.item.slideTitles[f.slide] })}</span>);
const edited = (p: WorkspaceItem, now: number) => t("card.edited", { slides: tn("slides", p.slideTitles.length), when: formatWhen(p.updatedAt, { now, inline: true }) });

function Grid({ found, grouped, now, liveOf, menu }: { found: Found<WorkspaceItem>[]; grouped: boolean } & RowProps) {
  const cards = (list: Found<WorkspaceItem>[], Heading: "h2" | "h3") => (
    <ul className={`ws-cards${found.length <= 3 ? " is-few" : ""}`}>
      {list.map((f) => {
        const p = f.item, live = liveOf(p);
        return (
          <li key={p.id} className={live ? "is-live" : undefined}>
            <Thumb cover={p.cover} theme={p.theme} />
            <Button className="ws-present" size="s" icon="play" onClick={() => navigate(`/app/p/${p.id}/present`)} aria-label={`${t("act.present")}: ${p.title}`}>{t("act.present")}</Button>
            <div className="ws-card-text"><Heading><Title p={p} /></Heading><p><State p={p} live={live} />{live ? tn("slides", p.slideTitles.length) : edited(p, now)}</p><Match f={f} /></div>
            <Actions p={p} menu={menu} />
          </li>
        );
      })}
    </ul>
  );
  if (!grouped) return cards(found, "h2");
  return <>{byAge(found, now).map((g) => <section key={g.age} className="ws-group"><h2>{t(`group.${g.age}`)}</h2>{cards(g.list, "h3")}</section>)}</>;
}

function List({ found, now, liveOf, menu }: { found: Found<WorkspaceItem>[] } & RowProps) {
  return (
    <table className="ws-list">
      <thead><tr><th>{t("col.name")}</th><th className="is-num">{t("col.slides")}</th><th>{t("col.presented")}</th><th className="is-num">{t("col.people")}</th><th>{t("col.edited")}</th><th><span className="bb-vh">{t("col.actions")}</span></th></tr></thead>
      <tbody>{found.map((f) => {
        const p = f.item, live = liveOf(p);
        return (
          <tr key={p.id}>
            <td><div className="ws-name"><Thumb cover={p.cover} theme={p.theme} /><div><Title p={p} /><State p={p} live={live} /><span className="ws-small">{edited(p, now)}</span><Match f={f} /></div></div></td>
            <td className="is-num">{p.slideTitles.length}</td>
            <td>{p.presented ? formatWhen(p.presented.at, { now }) : t("col.never")}</td>
            <td className="is-num">{p.presented ? formatNumber(p.presented.people) : "–"}</td>
            <td>{formatWhen(p.updatedAt, { now })}</td>
            <td><Actions p={p} menu={menu} /></td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

function TrashList({ found, now, onRestore }: { found: Found<TrashItem>[]; now: number; onRestore: (p: TrashItem) => void }) {
  return (
    <table className="ws-list is-trash">
      <thead><tr><th>{t("col.name")}</th><th className="is-num">{t("col.slides")}</th><th className="is-num">{t("col.people")}</th><th>{t("col.deleted")}</th><th><span className="bb-vh">{t("col.actions")}</span></th></tr></thead>
      <tbody>{found.map((f) => {
        const p = f.item;
        return (
          <tr key={p.id}>
            <td><div className="ws-name"><Thumb cover={p.cover} theme={p.theme} /><div><span className="ws-title">{p.title}</span><span className="ws-small">{t("col.deleted")} {formatWhen(p.deletedAt, { now, inline: true })}</span><Match f={f} /></div></div></td>
            <td className="is-num">{p.slideTitles.length}</td>
            <td className="is-num">{p.presented ? formatNumber(p.presented.people) : "–"}</td>
            <td>{formatWhen(p.deletedAt, { now })}</td>
            <td><Button size="s" icon="reset" onClick={() => onRestore(p)} aria-label={t("act.restoreNamed", { title: p.title })}>{t("act.restore")}</Button></td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

// ---------- empty, loading ----------

function Loading({ view }: { view: View }) {
  return (
    <div role="status" aria-label={t("load.label")}>
      {view === "grid" ? <ul className="ws-cards" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <li key={i} className="ws-skel"><Skeleton shape="thumb" width="100%" /><Skeleton width="70%" /><Skeleton width="45%" /></li>)}</ul>
        : <div className="ws-skel-rows" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} shape="block" width="100%" height={59} />)}</div>}
    </div>
  );
}

function NoMatch({ query, onClear, elsewhere = 0, onElsewhere }: { query: string; onClear: () => void; elsewhere?: number; onElsewhere?: () => void }) {
  return <EmptyState art="search" title={t("none.search", { q: query })} body={t("none.searchBody")} action={<>{elsewhere > 0 && <Button onClick={onElsewhere}>{tn("none.elsewhere", elsewhere)}</Button>}<Button variant={elsewhere ? "ghost" : "secondary"} onClick={onClear}>{t("ws.clear")}</Button></>} />;
}

function FirstRun({ busy, heading, onCreate }: { busy: boolean; heading: React.RefObject<HTMLHeadingElement | null>; onCreate: (type?: SlideType) => void }) {
  return (
    <section className="ws-first">
      <h1 ref={heading} tabIndex={-1}>{t("first.title")}</h1>
      <p className="ws-first-body">{t("first.body")}</p>
      <Button variant="primary" size="l" icon="plus" loading={busy} onClick={() => onCreate()}>{t("ws.new")}</Button>
      <p className="ws-first-or">{t("first.or")}</p>
      <ul className="ws-cards">
        {starters().map((s) => (
          <li key={s.type}><Thumb cover={{ slide: s.slide, results: s.results }} theme="daylight" />
            <div className="ws-card-text"><h2><button type="button" className="ws-title" disabled={busy} onClick={() => onCreate(s.type)}>{s.title}</button></h2><p>{s.body}</p></div></li>
        ))}
      </ul>
    </section>
  );
}

// ---------- rename ----------

function Rename({ p, onClose, onSave }: { p: WorkspaceItem; onClose: () => void; onSave: (title: string) => void }) {
  const [title, setTitle] = useState(p.title);
  const clean = title.trim();
  const save = () => { if (!clean) return; onClose(); if (clean !== p.title) onSave(clean); };
  return (
    <Dialog open onClose={onClose} title={t("rename.title")} size="s" actions={<><Button onClick={onClose}>{t("act.cancel")}</Button><Button variant="primary" disabled={!clean} onClick={save}>{t("rename.save")}</Button></>}>
      <TextField label={t("rename.label")} value={title} maxLength={200} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
    </Dialog>
  );
}
