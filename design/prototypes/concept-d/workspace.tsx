// Workspace: Concept B's information architecture in Concept A's identity.
// A live session gets one compact strip, only when it exists (?nolive removes it, ?empty shows first run).
import { useMemo, useRef, useState } from "react";
import { DECKS, T, L, type DeckD } from "./content.ts";
import { Slide, DECK, KIND_LABEL } from "./slides.tsx";
import { Lockup, Mark } from "./brand.tsx";
import { Icon, Kbd, Avatar, Seg, Menu, Palette, useKeys, Toast, useToast, type Cmd } from "./ui.tsx";
import { go } from "./nav.ts";

const q = new URLSearchParams(location.search);
const EMPTY = q.has("empty");
const NOLIVE = q.has("nolive");
type Filter = "all" | "mine" | "shared" | "drafts";
type View = "grid" | "list";

export function Workspace() {
  const decks = EMPTY ? [] : DECKS.map((d) => (NOLIVE && d.status === "live" ? { ...d, status: "done" as const, when: L("Today", "Hoje") } : d));
  const live = decks.find((d) => d.status === "live");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>((q.get("view") as View) ?? "grid");
  const [sort, setSort] = useState("edited");
  const [search, setSearch] = useState(q.get("q") ?? "");
  const [pal, setPal] = useState(false);
  const [toast, say] = useToast();
  const searchRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const t = search.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    let list = decks.filter((d) =>
      (filter === "all" || (filter === "mine" && d.mine) || (filter === "shared" && !d.mine) || (filter === "drafts" && d.status === "draft")) &&
      (!t || `${d.title} ${d.owner}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(t)));
    if (sort === "title") list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "people") list = [...list].sort((a, b) => (b.people ?? -1) - (a.people ?? -1));
    return list;
  }, [decks, filter, search, sort]);
  const counts = { all: decks.length, mine: decks.filter((d) => d.mine).length, shared: decks.filter((d) => !d.mine).length, drafts: decks.filter((d) => d.status === "draft").length };

  const actions = (d: DeckD) => [
    { label: L("Present", "Apresentar"), icon: "play", run: () => go("live") },
    { label: L("Edit", "Editar"), icon: "edit", run: () => go("editor") },
    { label: L("Open results", "Ver resultados"), icon: "chart", run: () => go("results") },
    { label: L("Duplicate", "Duplicar"), icon: "copy", run: () => say(L(`Duplicated “${d.title}”`, `“${d.title}” duplicada`)) },
    { label: L("Copy join link", "Copiar link de entrada"), icon: "link", run: () => say(L("Join link copied", "Link de entrada copiado")) },
    { label: L("Move to trash", "Mover para a lixeira"), icon: "trash", danger: true, run: () => say(L(`“${d.title}” moved to trash. Undo with ⌘Z.`, `“${d.title}” foi para a lixeira. Desfaça com ⌘Z.`)) },
  ];
  const commands: Cmd[] = [
    { id: "new", label: L("New presentation", "Nova apresentação"), group: L("Actions", "Ações"), icon: "plus", kbd: "N", run: () => go("editor") },
    { id: "view", label: L("Switch between grid and list", "Alternar grade e lista"), group: L("Actions", "Ações"), icon: "grid", kbd: "V", run: () => setView((v) => (v === "grid" ? "list" : "grid")) },
    ...(live ? [{ id: "pres", label: L("Open presenter view", "Abrir visão da apresentadora"), group: L("Live session", "Sessão ao vivo"), icon: "play", run: () => go("presenter") }] : []),
    ...decks.map((d) => ({ id: d.id, label: d.title, group: L("Presentations", "Apresentações"), icon: "folder", run: () => go("editor") })),
    { id: "results", label: L("Results of Cloud & AI Strategy 2027", "Resultados da Estratégia de Nuvem e IA 2027"), group: L("Go to", "Ir para"), icon: "chart", run: () => go("results") },
  ];
  useKeys({ "mod+k": () => setPal(true), "/": () => searchRef.current?.focus(), n: () => go("editor"), v: () => setView((v) => (v === "grid" ? "list" : "grid")) });

  const NAV = [["folder", L("Presentations", "Apresentações"), true], ["users", L("Shared with me", "Compartilhadas comigo"), false], ["template", L("Templates", "Modelos"), false], ["chart", L("Results", "Resultados"), false], ["trash", L("Trash", "Lixeira"), false]] as const;

  return (
    <div className="app ws">
      <header className="topbar">
        <a className="brandlink" href="#workspace" aria-label="Burburinho"><Lockup size={20} /></a>
        <label className="search">
          <Icon n="search" />
          <input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={L("Search presentations", "Buscar apresentações")} aria-label={L("Search presentations", "Buscar apresentações")} />
          {search ? <button className="icon-btn s" aria-label={L("Clear search", "Limpar busca")} onClick={() => setSearch("")}><Icon n="x" /></button> : <button className="kbd-btn" onClick={() => setPal(true)} aria-label={L("Open commands", "Abrir comandos")}><Kbd>⌘K</Kbd></button>}
        </label>
        <div className="tb-right">
          <button className="btn primary" onClick={() => go("editor")} aria-label={L("New presentation", "Nova apresentação")}><Icon n="plus" /><span>{L("New presentation", "Nova apresentação")}</span></button>
          <Avatar name="Marina Duarte" size={32} />
        </div>
      </header>

      <nav className="sidenav" aria-label={L("Workspace", "Espaço de trabalho")}>
        {NAV.map(([ic, label, cur]) => <a key={label} href="#workspace" aria-current={cur ? "page" : undefined} onClick={(e) => { if (!cur) { e.preventDefault(); if (ic === "chart") go("results"); else say(L(`${label} is not part of this prototype`, `${label} não faz parte deste protótipo`)); } }}><Icon n={ic} />{label}</a>)}
        <div className="sn-org"><span className="sn-tile"><Mark size={18} tone="mono" /></span><span>Northwind<small>{L("Strategy Office", "Escritório de Estratégia")}</small></span></div>
      </nav>

      <main className="ws-main">
        {live && (
          <section className="livestrip" aria-label={L("Live session", "Sessão ao vivo")}>
            <div className="ls-thumb"><Slide i={1} preview /></div>
            <div className="ls-text">
              <p className="ls-tag"><i className="pulse" />{L("Live now", "Ao vivo agora")}</p>
              <h2>{live.title}</h2>
              <p className="ls-meta">{L("148 people joined. Slide 2 of 9, started 14 minutes ago.", "148 pessoas entraram. Slide 2 de 9, começou há 14 minutos.")}</p>
            </div>
            <div className="ls-act">
              <button className="btn primary" onClick={() => go("presenter")}>{L("Presenter view", "Visão da apresentadora")}</button>
              <button className="btn" onClick={() => go("live")}>{L("Projector screen", "Tela do projetor")}</button>
            </div>
          </section>
        )}

        {!EMPTY && (
          <>
            <div className="ws-head">
              <h1>{L("Presentations", "Apresentações")}</h1>
              <div className="ws-tools">
                <Seg label={L("Filter", "Filtro")} value={filter} onChange={setFilter} options={[["all", <>{L("All", "Todas")}<i>{counts.all}</i></>], ["mine", <>{L("Mine", "Minhas")}<i>{counts.mine}</i></>], ["shared", <>{L("Shared", "Compartilhadas")}<i>{counts.shared}</i></>], ["drafts", <>{L("Drafts", "Rascunhos")}<i>{counts.drafts}</i></>]]} />
                <label className="sel"><span className="vh">{L("Sort by", "Ordenar por")}</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="edited">{L("Last edited", "Última edição")}</option><option value="title">{L("Title", "Título")}</option><option value="people">{L("Most people", "Mais pessoas")}</option>
                  </select>
                </label>
                <Seg label={L("View", "Visualização")} value={view} onChange={setView} options={[["grid", <Icon n="grid" />], ["list", <Icon n="list" />]]} />
              </div>
            </div>
            {shown.length === 0 && (
              <Empty
                title={search ? L(`No presentations match “${search}”`, `Nenhuma apresentação corresponde a “${search}”`) : L("No drafts here", "Nenhum rascunho aqui")}
                body={search ? L("Check the spelling, or search by the owner's name.", "Confira a grafia ou busque pelo nome de quem criou.") : L("Drafts are presentations nobody has presented yet.", "Rascunhos são apresentações que ainda não foram apresentadas.")}
                action={search ? [L("Clear search", "Limpar busca"), () => setSearch("")] : [L("New presentation", "Nova apresentação"), () => go("editor")]} />
            )}
            {shown.length > 0 && view === "grid" && (
              <ul className="cards">
                {shown.map((d) => (
                  <li key={d.id} className={`card${d.status === "live" ? " is-live" : ""}`}>
                    <a className="c-thumb" href="#editor" aria-label={`${L("Edit", "Editar")} ${d.title}`}><Slide i={d.cover} preview /></a>
                    <div className="c-body">
                      <h3><a href="#editor">{d.title}</a></h3>
                      <p>{d.status === "live" ? <span className="tag live"><i className="pulse" />{L("Live", "Ao vivo")}</span> : d.status === "draft" ? <span className="tag">{L("Draft", "Rascunho")}</span> : null}{L(`${d.slides} slides`, `${d.slides} slides`)}<span className="sep" aria-hidden="true" />{L("Edited", "Editada")} {d.edited.toLowerCase()}</p>
                    </div>
                    <div className="c-foot"><Avatar name={d.owner} size={22} /><span>{d.mine ? L("You", "Você") : d.owner}</span><Menu label={`${L("Actions for", "Ações para")} ${d.title}`} items={actions(d)} /></div>
                  </li>
                ))}
              </ul>
            )}
            {shown.length > 0 && view === "list" && (
              <table className="ledger">
                <thead><tr><th>{L("Name", "Nome")}</th><th>{L("Slides", "Slides")}</th><th>{L("Last presented", "Última apresentação")}</th><th className="num">{L("People", "Pessoas")}</th><th>{L("Owner", "Dona ou dono")}</th><th>{L("Edited", "Editada")}</th><th><span className="vh">{L("Actions", "Ações")}</span></th></tr></thead>
                <tbody>
                  {shown.map((d) => (
                    <tr key={d.id} className={d.status === "live" ? "is-live" : ""}>
                      <td><a className="lg-name" href="#editor"><span className="lg-thumb"><Slide i={d.cover} preview /></span><span>{d.title}{d.status === "live" && <span className="tag live"><i className="pulse" />{L("Live", "Ao vivo")}</span>}{d.status === "draft" && <span className="tag">{L("Draft", "Rascunho")}</span>}</span></a></td>
                      <td>{d.slides}</td><td>{d.when}</td><td className="num">{d.people?.toLocaleString(L("en-US", "pt-BR")) ?? "–"}</td>
                      <td><span className="lg-owner"><Avatar name={d.owner} size={22} />{d.owner}</span></td><td>{d.edited}</td>
                      <td className="act"><Menu label={`${L("Actions for", "Ações para")} ${d.title}`} items={actions(d)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hints"><Kbd>/</Kbd> {L("search", "buscar")} <Kbd>N</Kbd> {L("new", "nova")} <Kbd>V</Kbd> {L("grid or list", "grade ou lista")} <Kbd>⌘K</Kbd> {L("commands", "comandos")}</p>
          </>
        )}
        {EMPTY && <FirstRun />}
      </main>
      <Palette open={pal} onClose={() => setPal(false)} commands={commands} placeholder={L("Search presentations or run a command", "Busque apresentações ou execute um comando")} />
      <Toast text={toast} />
    </div>
  );
}

function Empty({ title, body, action }: { title: string; body: string; action: [string, () => void] }) {
  return (
    <div className="empty" role="status">
      <EmptyDots />
      <h2>{title}</h2><p>{body}</p>
      <button className="btn" onClick={action[1]}>{action[0]}</button>
    </div>
  );
}
function EmptyDots() {
  // the symbol with its room empty: nine rings and the tail dot
  return (
    <svg width="64" height="64" viewBox="0 0 32 32" aria-hidden="true" className="empty-dots">
      {[7, 15, 23].flatMap((y) => [8, 16, 24].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r={2.8} fill="none" stroke="currentColor" strokeWidth=".9" />))}
      <circle cx={3.6} cy={29.2} r={2.3} fill="var(--cobalt)" />
    </svg>
  );
}

function FirstRun() {
  const starts = [[1, L("Ask a question", "Faça uma pergunta"), L("Multiple choice with live dot results.", "Múltipla escolha com resultados em pontos ao vivo.")], [2, L("Collect words", "Colete palavras"), L("A word cloud that grows as people answer.", "Uma nuvem que cresce conforme as pessoas respondem.")], [8, L("Take questions", "Receba perguntas"), L("Q&A where the room votes on what to answer.", "Perguntas em que a sala vota no que responder.")]] as const;
  return (
    <section className="firstrun">
      <EmptyDots />
      <h1>{L("Your first presentation starts with a question", "Sua primeira apresentação começa com uma pergunta")}</h1>
      <p>{L("Add slides people answer from their phones. They join with a code, no account needed.", "Adicione slides que as pessoas respondem pelo celular. Elas entram com um código, sem criar conta.")}</p>
      <button className="btn primary big" onClick={() => go("editor")}><Icon n="plus" />{L("New presentation", "Nova apresentação")}</button>
      <ul className="starts">
        {starts.map(([i, t, b]) => (
          <li key={t}><button onClick={() => go("editor")}><span className="c-thumb"><Slide i={i} preview /></span><b>{t}</b><span>{b}</span><small>{KIND_LABEL[DECK[i].kind]}</small></button></li>
        ))}
      </ul>
    </section>
  );
}

export { T };
