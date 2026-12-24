// Editor: Concept B's canvas-first architecture, Concept A's identity and natural-language setup.
// Rail (collapsible) | canvas with direct editing + setup sentence | inspector (or phone preview).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { T, L, LETTERS } from "./content.ts";
import { Slide, DECK, KIND_LABEL, type Edit, type Kind } from "./slides.tsx";
import { Mark } from "./brand.tsx";
import { Icon, Kbd, Avatar, Seg, Toggle, Palette, useKeys, Toast, useToast, type Cmd } from "./ui.tsx";
import { useDeck, DEFAULT_DECK, resetDeck, type DeckSettings } from "./deck.ts";
import { PhoneScreen } from "./phone.tsx";
import { SETTINGS, SENTENCE, summary, type Setting } from "./settings.ts";
import { go } from "./nav.ts";

const KIND_ICON: Record<Kind, string> = { welcome: "welcome", choice: "list", cloud: "cloud", open: "text", scales: "scales", ranking: "rank", quiz: "quiz", board: "board", qa: "qa" };
const q = new URLSearchParams(location.search);

export function Editor() {
  const [d, setD] = useDeck();
  const [cur, setCur] = useState(Number(q.get("slide") ?? 1));
  const [rail, setRail] = useState(!q.has("collapsed"));
  const [phone, setPhone] = useState(q.has("phone"));
  const [sel, setSel] = useState<number | null>(q.has("sel") ? 0 : null);
  const [pal, setPal] = useState(false);
  const [help, setHelp] = useState(false);
  const [words, setWords] = useState(() => !q.has("nowords") && localStorage.getItem("burburinho-d-words") !== "off");
  useEffect(() => { localStorage.setItem("burburinho-d-words", words ? "on" : "off"); }, [words]);
  const [saved, setSaved] = useState<"saved" | "saving">("saved");
  const [title, setTitle] = useState(T.deck);
  const [toast, say] = useToast();
  const first = useRef(true);
  const kind = DECK[cur].kind;

  // autosave feedback: any change shows Saving, then Saved
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved("saving"); const id = setTimeout(() => setSaved("saved"), 800); return () => clearTimeout(id);
  }, [d, title]);

  const patch = (p: Partial<DeckSettings>) => setD((x) => ({ ...x, ...p }));
  const labels = d.choice.labels;
  const setLabels = (ls: string[]) => patch({ choice: { ...d.choice, labels: ls } });
  const edit: Edit = {
    selected: sel, select: setSel,
    setQuestion: (question) => patch({ choice: { ...d.choice, question } }),
    setLabel: (i, l) => setLabels(labels.map((x, k) => (k === i ? l : x))),
    add: () => { if (labels.length < 6) { setLabels([...labels, ""]); setSel(labels.length); requestAnimationFrame(() => (document.querySelectorAll<HTMLTextAreaElement>(".lab-edit textarea")[labels.length])?.focus()); } },
    remove: (i) => { if (labels.length > 2) { setLabels(labels.filter((_, k) => k !== i)); setSel(null); say(L(`Answer ${LETTERS[i]} removed`, `Resposta ${LETTERS[i]} removida`)); } },
    move: (i, dir) => { const j = i + dir; if (j < 0 || j >= labels.length) return; const ls = [...labels]; [ls[i], ls[j]] = [ls[j], ls[i]]; setLabels(ls); setSel(j); },
    labels: { question: L("Question", "Pergunta"), answer: (l) => L(`Answer ${l}`, `Resposta ${l}`), add: L("Add answer", "Adicionar resposta"), remove: L("Remove answer", "Remover resposta"), left: L("Move left", "Mover para a esquerda"), right: L("Move right", "Mover para a direita") },
  };

  const present = () => go("live");
  const commands: Cmd[] = [
    { id: "present", label: L("Present from this slide", "Apresentar a partir deste slide"), group: L("Presentation", "Apresentação"), icon: "play", kbd: "⌘↵", run: present },
    { id: "presenter", label: L("Open presenter view", "Abrir visão da apresentadora"), group: L("Presentation", "Apresentação"), icon: "keyboard", run: () => go("presenter") },
    { id: "words", label: L("Show or hide the setup sentence", "Mostrar ou ocultar a frase de configuração"), group: L("View", "Exibir"), icon: "text", run: () => setWords((w) => !w) },
    { id: "phone", label: L("Show phone preview", "Mostrar prévia no celular"), group: L("View", "Exibir"), icon: "phone", kbd: "P", run: () => setPhone((p) => !p) },
    { id: "rail", label: L("Collapse or expand slides", "Recolher ou expandir slides"), group: L("View", "Exibir"), icon: "rail", kbd: "[", run: () => setRail((r) => !r) },
    { id: "night", label: L("Use the night stage", "Usar o palco noturno"), group: L("Slide", "Slide"), icon: "moon", run: () => patch({ theme: "night" }) },
    { id: "paper", label: L("Use the paper stage", "Usar o palco claro"), group: L("Slide", "Slide"), icon: "sun", run: () => patch({ theme: "paper" }) },
    { id: "bars", label: L("Show results as bars", "Mostrar resultados em barras"), group: L("Slide", "Slide"), icon: "chart", run: () => patch({ chart: "bars" }) },
    { id: "dots", label: L("Show results as a dot crowd", "Mostrar resultados como multidão de pontos"), group: L("Slide", "Slide"), icon: "dots", run: () => patch({ chart: "dots" }) },
    { id: "add", label: L("Add an answer", "Adicionar resposta"), group: L("Slide", "Slide"), icon: "plus", run: edit.add },
    { id: "dup", label: L("Duplicate slide", "Duplicar slide"), group: L("Slide", "Slide"), icon: "copy", kbd: "⌘D", run: () => say(L("Slide duplicated", "Slide duplicado")) },
    { id: "reset", label: L("Reset prototype content", "Restaurar conteúdo do protótipo"), group: L("Prototype", "Protótipo"), icon: "reset", run: () => { resetDeck(); setD(DEFAULT_DECK); } },
    ...DECK.map((s, i) => ({ id: `s${i}`, label: `${i + 1}. ${i === 1 ? d.choice.question : s.title}`, group: L("Go to slide", "Ir para o slide"), icon: KIND_ICON[s.kind], run: () => setCur(i) })),
    { id: "ws", label: L("Back to presentations", "Voltar para apresentações"), group: L("Go to", "Ir para"), icon: "back", run: () => go("workspace") },
  ];
  useKeys({
    "mod+k": () => setPal(true), "mod+Enter": present, "mod+d": () => say(L("Slide duplicated", "Slide duplicado")), "mod+s": () => say(L("Burburinho saves as you type", "O Burburinho salva enquanto você digita")),
    ArrowDown: () => setCur((c) => Math.min(DECK.length - 1, c + 1)), ArrowUp: () => setCur((c) => Math.max(0, c - 1)),
    "[": () => setRail((r) => !r), p: () => setPhone((p) => !p), "?": () => setHelp(true),
    Escape: () => { setSel(null); setHelp(false); (document.activeElement as HTMLElement)?.blur(); },
    Delete: () => { if (sel !== null) edit.remove(sel); }, Backspace: () => { if (sel !== null) edit.remove(sel); },
  }, [sel, labels, d]);

  return (
    <div className={`app ed${rail ? "" : " rail-off"}${phone ? " with-phone" : ""}`}>
      <header className="ed-bar">
        <button className="icon-btn" onClick={() => go("workspace")} aria-label={L("Back to presentations", "Voltar para apresentações")}><Icon n="back" /></button>
        <Mark size={22} />
        <input className="ed-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label={L("Presentation title", "Título da apresentação")} />
        <span className={`saved ${saved}`} role="status">{saved === "saving" ? L("Saving…", "Salvando…") : <><Icon n="check" size={14} />{L("Saved", "Salvo")}</>}</span>
        <div className="ed-right">
          <span className="people" aria-label={L("3 people editing", "3 pessoas editando")}><Avatar name="Marina Duarte" size={26} /><Avatar name="Kofi Mensah" size={26} /><Avatar name="Ana Souza" size={26} /></span>
          <button className="btn ghost" onClick={() => setPal(true)} aria-label={L("Commands", "Comandos")}><Icon n="search" /><Kbd>⌘K</Kbd></button>
          <button className={`btn ghost${phone ? " on" : ""}`} aria-pressed={phone} onClick={() => setPhone((p) => !p)}><Icon n="phone" /><span className="hide-s">{L("Phone preview", "Prévia no celular")}</span></button>
          <button className="btn primary" onClick={present}><Icon n="play" />{L("Present", "Apresentar")}<Kbd>⌘↵</Kbd></button>
        </div>
      </header>

      <nav className="rail" aria-label={L("Slides", "Slides")}>
        <div className="rail-head">
          <button className="icon-btn" onClick={() => setRail((r) => !r)} aria-label={rail ? L("Collapse slides", "Recolher slides") : L("Expand slides", "Expandir slides")} aria-expanded={rail}><Icon n="rail" /></button>
          {rail && <span>{L("Slides", "Slides")}</span>}
          <button className="icon-btn" onClick={() => say(L("Choose a slide type in the inspector", "Escolha o tipo de slide no painel"))} aria-label={L("Add slide", "Adicionar slide")}><Icon n="plus" /></button>
        </div>
        <ol>
          {DECK.map((s, i) => (
            <li key={i}>
              <button aria-current={i === cur ? "true" : undefined} onClick={() => setCur(i)} title={i === 1 ? d.choice.question : s.title}>
                <span className="r-n">{i + 1}</span>
                <span className="r-thumb"><Slide i={i} preview choice={d.choice} theme={d.theme} /></span>
                {rail && <span className="r-meta"><Icon n={KIND_ICON[s.kind]} size={13} />{KIND_LABEL[s.kind]}</span>}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main className="canvas-area" onMouseDown={(e) => { if (e.target === e.currentTarget) setSel(null); }}>
        <div className="canvas">
          <Slide i={cur} theme={d.theme} choice={{ ...d.choice, numbers: d.choice.numbers }} edit={kind === "choice" ? edit : undefined} view={{ n: Infinity, joined: 148, audience: 148, hidden: false, chart: d.chart, closed: true, joinBig: false }} />
        </div>
        {kind === "choice" && <Sentence d={d} patch={patch} open={words} setOpen={setWords} />}
        {kind !== "choice" && <p className="sentence muted">{L("This prototype edits the multiple-choice slide. Other slides show their real layout with sample answers.", "Este protótipo edita o slide de múltipla escolha. Os outros mostram o layout real com respostas de exemplo.")}</p>}
      </main>

      {phone && (
        <aside className="phone-pane" aria-label={L("Phone preview", "Prévia no celular")}>
          <p className="pane-h">{L("What people see", "O que o público vê")}<button className="icon-btn s" onClick={() => setPhone(false)} aria-label={L("Close phone preview", "Fechar prévia")}><Icon n="x" /></button></p>
          <div className="mini-phone"><PhoneScreen initial={kind === "cloud" ? "cloud" : kind === "quiz" ? "quiz" : d.multiple ? "multi" : "single"} deck={d} embedded /></div>
        </aside>
      )}

      <aside className="inspector" aria-label={L("Slide settings", "Configurações do slide")}>
        <Section title={L("Slide", "Slide")}>
          <Row label={L("Type", "Tipo")}><label className="sel full"><span className="vh">{L("Type", "Tipo")}</span><select value={kind} onChange={() => say(L("Changing type is not part of this prototype", "Trocar o tipo não faz parte deste protótipo"))}>{(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label></Row>
          <Row label={L("Stage", "Palco")}><Seg size="s" label={L("Stage", "Palco")} value={d.theme} onChange={(theme) => patch({ theme })} options={[["paper", L("Paper", "Claro")], ["night", L("Night", "Noturno")]]} /></Row>
        </Section>
        {kind === "choice" && (
          <>
            <Section title={L("Answers", "Respostas")} aside={`${labels.length} / 6`}>
              <ol className="answers">
                {labels.map((l, i) => (
                  <li key={i} className={sel === i ? "sel" : ""}>
                    <button onClick={() => { setSel(i); (document.querySelectorAll<HTMLTextAreaElement>(".lab-edit textarea")[i])?.focus(); }}><i className="chip-s" style={{ background: `var(--o${i + 1})` }}>{LETTERS[i]}</i><span>{l || <em>{L("Empty answer", "Resposta vazia")}</em>}</span></button>
                  </li>
                ))}
              </ol>
              {labels.length < 6 && <button className="btn ghost full" onClick={edit.add}><Icon n="plus" />{L("Add answer", "Adicionar resposta")}</button>}
              <SettingRow s={SETTINGS.answers} d={d} patch={patch} short={L("Each person", "Cada pessoa")} />
            </Section>
            <Section title={L("Results", "Resultados")}>
              <SettingRow s={SETTINGS.chart} d={d} patch={patch} />
              <SettingRow s={SETTINGS.numbers} d={d} patch={patch} />
              <SettingRow s={SETTINGS.show} d={d} patch={patch} short={L("Show", "Mostrar")} />
            </Section>
            <details className="section adv" open={q.has("advanced")}>
              <summary>{L("Advanced", "Avançado")}</summary>
              <SettingRow s={SETTINGS.time} d={d} patch={patch} />
              <Toggle label={L("People can change their answer", "Pode mudar a resposta")} on={d.change} onChange={(change) => patch({ change })} />
              <Toggle label={L("Shuffle answers on phones", "Embaralhar no celular")} on={d.shuffle} onChange={(shuffle) => patch({ shuffle })} />
            </details>
          </>
        )}
        <Section title={L("Speaker notes", "Notas da apresentadora")} aside={L("Not shown on the projector", "Não aparece no projetor")}>
          <textarea className="notes" value={d.notes || (cur === 1 ? T.notes : "")} onChange={(e) => patch({ notes: e.target.value })} rows={4} aria-label={L("Speaker notes", "Notas da apresentadora")} />
        </Section>
      </aside>

      <footer className="statusbar">
        <span>{L(`Slide ${cur + 1} of ${DECK.length}`, `Slide ${cur + 1} de ${DECK.length}`)}</span>
        <span className="sb-keys"><Kbd>↑</Kbd><Kbd>↓</Kbd> {L("slides", "slides")} <Kbd>[</Kbd> {L("panel", "painel")} <Kbd>P</Kbd> {L("phone", "celular")} <Kbd>?</Kbd> {L("shortcuts", "atalhos")}</span>
        <span className="sb-save">{saved === "saved" ? L("All changes saved", "Todas as alterações salvas") : L("Saving…", "Salvando…")}</span>
      </footer>

      {help && <Shortcuts close={() => setHelp(false)} />}
      <Palette open={pal} onClose={() => setPal(false)} commands={commands} placeholder={L("Type a command or slide name", "Digite um comando ou nome de slide")} />
      <Toast text={toast} />
    </div>
  );
}

/**
 * Concept A's natural-language setup, as a quick way in. It renders from SETTINGS, the same
 * definitions the inspector uses, so both always show the same value. Collapsible; the choice persists.
 */
function Sentence({ d, patch, open, setOpen }: { d: DeckSettings; patch: (p: Partial<DeckSettings>) => void; open: boolean; setOpen: (v: boolean) => void }) {
  return (
    <div className={`setup${open ? "" : " closed"}`}>
      <button className="setup-toggle" aria-expanded={open} aria-controls="setup-sentence" onClick={() => setOpen(!open)}>
        <Icon n="chev" size={14} />{open ? L("Setup in words", "Configuração em palavras") : summary(d)}
      </button>
      {open && (
        <p className="sentence" id="setup-sentence">
          {SENTENCE.map((piece, i) => {
            if (!(piece in SETTINGS)) return <span key={i}>{piece}</span>;
            const st = SETTINGS[piece as Setting["id"]];
            return (
              <label key={i} className="word"><span className="vh">{st.label}</span>
                <select value={st.read(d)} onChange={(e) => patch(st.write(d, e.target.value))}>{st.options.map((o) => <option key={o.value} value={o.value}>{o.phrase}</option>)}</select>
              </label>
            );
          })}
        </p>
      )}
    </div>
  );
}

/** Inspector control for a setting. Same definition as the sentence, shorter labels. */
function SettingRow({ s: st, d, patch, short }: { s: Setting; d: DeckSettings; patch: (p: Partial<DeckSettings>) => void; short?: string }) {
  return <Row label={short ?? st.label}><Seg size="s" label={st.label} value={st.read(d)} onChange={(v) => patch(st.write(d, v))} options={st.options.map((o) => [o.value, o.control] as [string, string])} /></Row>;
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return <section className="section"><h3>{title}{aside && <small>{aside}</small>}</h3>{children}</section>;
}
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="row"><span>{label}</span>{children}</div>;
}

function Shortcuts({ close }: { close: () => void }) {
  const keys: [string, string][] = [
    ["⌘K", L("Commands and search", "Comandos e busca")], ["⌘↵", L("Present", "Apresentar")], ["↑ ↓", L("Previous or next slide", "Slide anterior ou próximo")],
    ["[", L("Collapse or expand slides", "Recolher ou expandir slides")], ["P", L("Phone preview", "Prévia no celular")], ["⌘D", L("Duplicate slide", "Duplicar slide")],
    ["⌫", L("Remove the selected answer", "Remover a resposta selecionada")], ["Esc", L("Clear selection", "Limpar seleção")],
  ];
  return (
    <div className="scrim" onMouseDown={close}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={L("Keyboard shortcuts", "Atalhos de teclado")} onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && close()}>
        <h2>{L("Keyboard shortcuts", "Atalhos de teclado")}</h2>
        <dl>{keys.map(([k, l]) => <div key={k}><dt><Kbd>{k}</Kbd></dt><dd>{l}</dd></div>)}</dl>
        <button className="btn" autoFocus onClick={close}>{L("Close", "Fechar")}</button>
      </div>
    </div>
  );
}
