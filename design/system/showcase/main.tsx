// The Burburinho design system showcase: every reusable component, in its states, with real content.
// Hash links: #brand #colour #type #space #motion #buttons #fields #selection #overlays #navigation
//   #presentation #join #dots #charts #audience #loading #empty #errors #reconnect
// Query: ?stage=night|meadow|ember  ?lang=pt  ?motion=reduce  ?still (no animation)  ?only=<section id> (one section, for captures)
import { StrictMode, useEffect, useMemo, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../assets/fonts/fonts.css";
import "../tokens/tokens.css";
import "../components/system.css";
import "./showcase.css";
import { app, stage as STAGES, primitive, motion, type as TYPE, space, radius, elevation } from "../tokens/tokens.ts";
import {
  Icon, ICONS, type IconName, Symbol, Wordmark, Logo,
  Button, IconButton, Kbd, LoadingDots, TextField, TextArea, CodeInput, SearchField, Select, Checkbox, RadioGroup, Switch, Segmented, InlineSelect, NumberInput, Badge, Chip,
  Menu, Dialog, ConfirmDialog, useToasts, ToastRegion, CommandPalette, type Command,
  TopBar, SideNav, Tabs, Breadcrumbs, Toolbar, ToolbarButton, StatusBar,
  Stage, StageQuestion, ThemePicker, SlideThumbnail, JoinCode, QRCode, JoinCard, StageFooter, Opening, LiveStatus, SessionClock, ConsoleStats, SpeakerNotes, type StageId,
  ChoiceChart, CrowdField, GatheringCrowd, ResponseMeter, ScaleChart, RankingChart, WordCloud, ResponseCards, QuestionList, GuessStrip, PointsSplit, GridChart, Leaderboard, StageNote, EN_CHART, PT_CHART, type ChartKind,
  AnswerOptions, SubmitBar, ConfirmationCrowd, QuizTimer, ConnectionBanner, PhoneShell,
  ScaleInput, SliderRow, RankInput, PointsInput, PlacePad, PlaceList, VoteList, Reactions,
  Skeleton, Loading, EmptyState, Banner, ErrorState, SaveStatus,
  unitFor, fmt,
} from "../components/index.ts";
import { contrast } from "./contrast.ts";

const q = new URLSearchParams(location.search);
const PT = q.get("lang") === "pt";
const L = (en: string, pt: string) => (PT ? pt : en);
const HOST = "burburinho.app", CODE = "48217305", URL_ = "https://burburinho.app/48217305";

const QUESTION = L("Which technology will have the greatest impact on your organization?", "Qual tecnologia terá o maior impacto na sua organização?");
const LABELS = PT ? ["IA generativa", "Nuvem híbrida", "Computação quântica", "Cibersegurança"] : ["Generative AI", "Hybrid Cloud", "Quantum Computing", "Cybersecurity"];
const LONG_LABELS = ["IA generativa e agentes autônomos", "Infraestrutura híbrida e multinuvem", "Computação quântica para otimização", "Cibersegurança, identidade e proteção de dados"];
const WEIGHTS = [52, 34, 14, 26];
const TEXT = PT ? PT_CHART : EN_CHART;
type Phase = "crowd" | "pool" | "shown";
const STILL = q.has("still");
/** Largest-remainder split of n responses by weight, so demo numbers are exact at every room size. */
function split(n: number, w = WEIGHTS) {
  const t = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / t) * n), out = raw.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) out[i]++; });
  return out;
}

// ---------------------------------------------------------------- shell

const NAV: [string, [string, string][]][] = [
  [L("Foundations", "Fundamentos"), [["brand", L("Brand", "Marca")], ["colour", L("Colour", "Cor")], ["type", L("Type", "Tipografia")], ["space", L("Space and shape", "Espaço e forma")], ["motion", L("Motion", "Movimento")]]],
  [L("Controls", "Controles"), [["buttons", L("Buttons", "Botões")], ["fields", L("Inputs", "Campos")], ["selection", L("Selection", "Seleção")], ["overlays", L("Menus and dialogs", "Menus e diálogos")], ["navigation", L("Navigation", "Navegação")]]],
  [L("Presenting", "Apresentação"), [["presentation", L("Stage and console", "Palco e console")], ["join", L("Join and QR", "Entrada e QR")]]],
  [L("Data", "Dados"), [["dots", L("Collective dots", "Pontos coletivos")], ["charts", L("Charts", "Gráficos")]]],
  [L("Audience", "Público"), [["audience", L("Phone", "Celular")]]],
  [L("States", "Estados"), [["loading", L("Loading", "Carregando")], ["empty", L("Empty", "Vazio")], ["errors", L("Errors", "Erros")], ["reconnect", L("Reconnection", "Reconexão")]]],
];

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="sc-section" aria-labelledby={`${id}-h`}>
      <header><h2 id={`${id}-h`} className="bb-display-m">{title}</h2>{intro && <p className="sc-intro">{intro}</p>}</header>
      {children}
    </section>
  );
}
function Demo({ title, note, children, wide, tone }: { title: string; note?: ReactNode; children: ReactNode; wide?: boolean; tone?: "sunk" | "dark" }) {
  return (
    <div className={`sc-demo${wide ? " is-wide" : ""}${tone ? ` is-${tone}` : ""}`}>
      <h3 className="sc-demo-h">{title}</h3>
      <div className="sc-demo-body">{children}</div>
      {note && <div className="sc-note">{note}</div>}
    </div>
  );
}
const Row = ({ children, gap = 12, align = "center" }: { children: ReactNode; gap?: number; align?: string }) => <div className="sc-row" style={{ gap, alignItems: align }}>{children}</div>;

function App() {
  const [stageId, setStageId] = useState<StageId>((q.get("stage") as StageId) ?? "paper");
  const [reduce, setReduce] = useState(q.get("motion") === "reduce");
  const { toasts, push, dismiss } = useToasts();
  const [palette, setPalette] = useState(false);
  // Sections render after load, so jump to the hash once they exist (deep links and captures).
  useEffect(() => { if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); } };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  const commands: Command[] = [
    ...NAV.flatMap(([g, items]) => items.map(([id, label]) => ({ id, label, group: g, icon: "right" as IconName, run: () => { location.hash = id; } }))),
    { id: "night", label: L("Show stages in Night", "Mostrar palcos no Noturno"), group: L("Showcase", "Vitrine"), icon: "moon", run: () => setStageId("night") },
    { id: "paper", label: L("Show stages in Paper", "Mostrar palcos no Claro"), group: L("Showcase", "Vitrine"), icon: "sun", run: () => setStageId("paper") },
    { id: "motion", label: L("Toggle reduced motion", "Alternar movimento reduzido"), group: L("Showcase", "Vitrine"), icon: "eyeoff", run: () => setReduce((r) => !r) },
  ];
  return (
    <div className="bb-root sc" data-motion={reduce ? "reduce" : undefined} data-still={q.has("still") || undefined}>
      <header className="sc-top">
        <a href="#brand" className="sc-logo" aria-label="Burburinho design system"><Logo size={20} /><span>{L("Design system", "Design system")}</span></a>
        <div className="sc-controls">
          <div style={{ width: 280 }}><ThemePicker label={L("Stage theme", "Tema do palco")} value={stageId} onChange={setStageId} options={Object.entries(STAGES).map(([id, t]) => [id as StageId, t.label] as const)} /></div>
          <Switch label={L("Reduced motion", "Movimento reduzido")} checked={reduce} onChange={setReduce} />
          <a className="bb-btn bb-btn-ghost bb-btn-s" href={PT ? "?" : "?lang=pt"}>{PT ? "English" : "Português"}</a>
          <Button size="s" icon="search" kbd="⌘K" onClick={() => setPalette(true)}>{L("Jump to", "Ir para")}</Button>
        </div>
      </header>
      <nav className="sc-nav" aria-label={L("Sections", "Seções")}>
        {NAV.map(([g, items]) => (
          <div key={g}><p>{g}</p><ul>{items.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ul></div>
        ))}
      </nav>
      {q.get("only") && <style>{`.sc-main > :not(#${CSS.escape(q.get("only")!)}) { display: none; } .sc-main > section { border-top: 0; margin-top: 0; padding-top: 0; }`}</style>}
      <main className="sc-main">
        <Intro />
        <BrandSection />
        <ColourSection />
        <TypeSection />
        <SpaceSection />
        <MotionSection />
        <ButtonsSection push={push} />
        <FieldsSection />
        <SelectionSection />
        <OverlaysSection push={push} openPalette={() => setPalette(true)} />
        <NavigationSection />
        <PresentationSection stageId={stageId} />
        <JoinSection stageId={stageId} />
        <DotsSection stageId={stageId} />
        <ChartsSection stageId={stageId} />
        <AudienceSection />
        <LoadingSection />
        <EmptySection />
        <ErrorsSection />
        <ReconnectSection />
      </main>
      <CommandPalette open={palette} onClose={() => setPalette(false)} commands={commands} placeholder={L("Jump to a section or run a command", "Vá para uma seção ou execute um comando")} empty={L("Nothing matches", "Nada encontrado")} />
      <ToastRegion toasts={toasts} dismiss={dismiss} closeLabel={L("Dismiss", "Fechar")} regionLabel={L("Notifications", "Notificações")} />
    </div>
  );
}

function Intro() {
  return (
    <section className="sc-hero" aria-labelledby="hero-h">
      <div>
        <h1 id="hero-h" className="bb-display-xl">{L("Every voice, visible.", "Cada voz, visível.")}</h1>
        <p className="bb-body sc-lede">{L(
          "The components, tokens and rules behind Burburinho. Concept D is the reference: warm paper, one cobalt, editorial type, and a room that becomes a chart, one dot per person.",
          "Componentes, tokens e regras do Burburinho. O Conceito D é a referência: papel quente, um cobalto, tipografia editorial e uma sala que vira gráfico, um ponto por pessoa.")}</p>
        <p className="bb-small">{L("Tokens: design/system/tokens · Components: design/system/components · Rules: design/DESIGN.md", "Tokens: design/system/tokens · Componentes: design/system/components · Regras: design/DESIGN.md")}</p>
      </div>
      <div className="sc-hero-art" aria-hidden="true"><Stage><div className="sc-hero-crowd"><CrowdField joined={148} live={false} text={TEXT} /></div></Stage></div>
    </section>
  );
}

// ---------------------------------------------------------------- foundations

function BrandSection() {
  const assets: [string, string, string?][] = [
    ["logo.svg", L("Primary logo", "Logo principal")], ["logo-dark.svg", L("Primary, dark", "Principal, escuro"), "dark"],
    ["wordmark.svg", L("Wordmark", "Logotipo")], ["logo-stacked.svg", L("Stacked", "Empilhado")],
    ["logo-mono.svg", L("Monochrome", "Monocromático")], ["logo-mono-white.svg", L("Monochrome, white", "Monocromático, branco"), "cobalt"],
    ["symbol.svg", L("Symbol", "Símbolo")], ["symbol-dark.svg", L("Symbol, dark", "Símbolo, escuro"), "dark"],
  ];
  return (
    <Section id="brand" title={L("Brand", "Marca")} intro={L("A speech bubble made of people: nine dots are the room, the tail dot is the moment it speaks, the cobalt centre is the collective result. Files are outlined vectors in design/system/assets/brand.", "Um balão de fala feito de pessoas: nove pontos são a sala, o ponto da cauda é o momento em que ela fala, o centro cobalto é o resultado coletivo. Os arquivos são vetores em design/system/assets/brand.")}>
      <div className="sc-grid sc-assets">
        {assets.map(([f, label, ground]) => (
          <figure key={f} className={`sc-asset${ground ? ` is-${ground}` : ""}`}>
            <div><img src={`../assets/brand/${f}`} alt="" /></div>
            <figcaption><b>{label}</b><code>{f}</code></figcaption>
          </figure>
        ))}
      </div>
      <Demo wide title={L("The symbol at size", "O símbolo em cada tamanho")} note={L("Below 24px use the optical version (symbol-16.svg, or <Symbol optical>): 4px dots on a 5px pixel grid, so nothing blurs at 16px.", "Abaixo de 24px use a versão óptica (symbol-16.svg ou <Symbol optical>): pontos de 4px numa grade de 5px, para nada borrar em 16px.")}>
        <Row gap={28} align="end">
          {[16, 20, 24, 32, 48, 96].map((s) => <figure key={s} className="sc-size"><Symbol size={s} /><figcaption>{s}px{s < 24 && " ·  optical"}</figcaption></figure>)}
          <figure className="sc-size"><img src="../assets/brand/favicon.svg" width={16} height={16} alt="" /><figcaption>favicon.svg</figcaption></figure>
          <figure className="sc-size"><span className="sc-tab"><img src="../assets/brand/favicon.svg" width={16} height={16} alt="" />Burburinho</span><figcaption>{L("Browser tab", "Aba do navegador")}</figcaption></figure>
        </Row>
      </Demo>
      <Demo wide title={L("Application icons", "Ícones de aplicativo")} note={L("app-icon.svg is the source. PNGs at 180 (Apple touch), 192 and 512, plus a maskable 512 with the crowd inside the safe zone.", "app-icon.svg é a fonte. PNGs em 180 (Apple), 192 e 512, além de um 512 mascarável com a multidão dentro da área segura.")}>
        <Row gap={24} align="end">
          {[["app-icon.svg", 96], ["app-icon-dark.svg", 96], ["app-icon-light.svg", 96], ["app-icon-maskable.svg", 96], ["apple-touch-icon.png", 60], ["icon-192.png", 48]].map(([f, s]) => (
            <figure key={f} className="sc-size"><img src={`../assets/brand/${f}`} width={Number(s)} height={Number(s)} alt="" className={String(f).includes("maskable") ? "is-mask" : "is-icon"} /><figcaption>{f}</figcaption></figure>
          ))}
        </Row>
      </Demo>
      <Demo wide title={L("Icons", "Ícones")} note={L("Drawn for Burburinho on a 16-unit grid with a 1.5 stroke. Icons label actions; they never replace a word the person needs.", "Desenhados para o Burburinho numa grade de 16 com traço 1,5. Ícones acompanham ações; nunca substituem uma palavra necessária.")}>
        <div className="sc-icons">{(Object.keys(ICONS) as IconName[]).map((k) => <div key={k}><Icon name={k} size={20} />{k}</div>)}</div>
      </Demo>
      <Demo wide title={L("In components", "Nos componentes")}>
        <Row gap={32}><Logo size={28} /><Wordmark height={28} /><span className="sc-on-dark"><Logo size={22} tone="inverse" /></span><span style={{ color: "var(--color-accent)" }}><Logo size={22} tone="mono" /></span></Row>
      </Demo>
    </Section>
  );
}

function Swatch({ name, value, on }: { name: string; value: string; on?: string }) {
  const ratio = on ? contrast(value, on) : null;
  return (
    <div className="sc-swatch">
      <i style={{ background: value }} />
      <b>{name}</b><code>{value}</code>
      {ratio !== null && <small className={ratio >= 4.5 ? "is-ok" : ratio >= 3 ? "is-mid" : "is-low"}>{ratio.toFixed(2)} {L("on its ground", "no fundo")}</small>}
    </div>
  );
}

function ColourSection() {
  const p = primitive.color;
  return (
    <Section id="colour" title={L("Colour", "Cor")} intro={L("Primitives have no meaning; components only use semantic names. Every text and data pair is checked by the token build: 113 pairs, all passing.", "Primitivas não têm significado; componentes só usam nomes semânticos. Cada par de texto e dado é verificado na geração de tokens: 113 pares, todos aprovados.")}>
      <Demo wide title={L("Primitives", "Primitivas")}>
        <div className="sc-ramps">
          {(["paper", "ink", "cobalt"] as const).map((k) => (
            <div key={k} className="sc-ramp"><b>{k}</b>{Object.entries(p[k]).map(([step, v]) => <span key={step} style={{ background: v, color: contrast(v, "#15171F") > 4.5 ? "#15171F" : "#fff" }}>{step}<code>{v}</code></span>)}</div>
          ))}
          <div className="sc-ramp"><b>{L("data", "dados")}</b>{(["raspberry", "teal", "ochre", "violet", "slate"] as const).flatMap((k) => Object.entries(p[k]).filter(([s]) => s !== "400").map(([s, v]) => <span key={k + s} style={{ background: v, color: contrast(v, "#15171F") > 4.5 ? "#15171F" : "#fff" }}>{k} {s}<code>{v}</code></span>))}</div>
        </div>
      </Demo>
      <Demo wide title={L("Application semantics", "Semântica da aplicação")}>
        <div className="sc-grid sc-swatches">
          {([["color-bg"], ["color-surface"], ["color-bg-subtle"], ["color-text", "color-bg"], ["color-text-secondary", "color-bg"], ["color-text-tertiary", "color-bg"], ["color-accent", "color-bg"], ["color-accent-soft"], ["color-border"], ["color-border-input", "color-bg"], ["color-success", "color-bg"], ["color-warning", "color-bg"], ["color-danger", "color-bg"], ["color-dock"], ["color-notes"]] as [keyof typeof app, (keyof typeof app)?][]).map(([k, on]) => (
            <Swatch key={k} name={k.replace("color-", "")} value={app[k]} on={on ? app[on] : undefined} />
          ))}
        </div>
      </Demo>
      <Demo wide title={L("Presentation stages", "Palcos de apresentação")} note={L("Paper and Night are the Burburinho stages. Meadow and Ember keep saved presentations that use the old themes readable, redrawn in this language. Old ids (daylight, midnight) select the same stage.", "Claro e Noturno são os palcos do Burburinho. Meadow e Ember mantêm legíveis as apresentações salvas com os temas antigos, redesenhadas nesta linguagem. Os ids antigos (daylight, midnight) selecionam o mesmo palco.")}>
        <div className="sc-grid sc-stages">
          {Object.entries(STAGES).map(([id, t]) => (
            <div key={id} className="sc-stage-swatch" data-stage={id}>
              <p><b>{t.label}</b> <code>{id}{t.legacy !== id ? ` · ${t.legacy}` : ""}</code></p>
              <div>{t.data.map((d, i) => <span key={i} style={{ background: d }}>{"ABCDEF"[i]}</span>)}</div>
              <small>{L("ink", "tinta")} {contrast(t.ink, t.bg).toFixed(1)} · {L("lowest answer colour", "menor cor de resposta")} {Math.min(...t.data.map((d) => contrast(d, t.bg))).toFixed(1)}</small>
            </div>
          ))}
        </div>
      </Demo>
    </Section>
  );
}

function TypeSection() {
  const rows: [string, string, string][] = [
    ["bb-display-xl", "Display XL · 64 / Bricolage 800 / -0.022em", L("Every voice, visible", "Cada voz, visível")],
    ["bb-display-l", "Display L · 40 / 800 / -0.016em", L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027")],
    ["bb-display-m", "Display M · 30 / 800 / -0.008em", L("Presentations", "Apresentações")],
    ["bb-heading", "Heading · 21 / 700 / -0.008em", L("Speaker notes", "Notas da apresentadora")],
    ["bb-title", "Title · 16 / 700", L("Which technology will have the greatest impact?", "Qual tecnologia terá o maior impacto?")],
    ["bb-body", "Body · 15 / DM Sans 400 / 1.55", L("People choose one answer. The room sees a crowd of dots with percentages, as votes arrive.", "Cada pessoa escolhe uma resposta. A sala vê uma multidão de pontos com percentuais, conforme os votos chegam.")],
    ["bb-small", "Small · 13 / 400", L("Edited 2 minutes ago by Marina Duarte", "Editado há 2 minutos por Marina Duarte")],
  ];
  return (
    <Section id="type" title={L("Type", "Tipografia")} intro={L("Bricolage Grotesque speaks; DM Sans works. Tracking is relaxed from Concept D and tied to size: body text is never tracked, display tightens gently as it grows.", "Bricolage Grotesque fala; DM Sans trabalha. O espaçamento foi aliviado em relação ao Conceito D e depende do tamanho: texto corrido nunca é comprimido, o display aperta suavemente conforme cresce.")}>
      <div className="sc-type">
        {rows.map(([cls, spec, sample]) => <div key={cls}><code>{spec}</code><p className={cls}>{sample}</p></div>)}
      </div>
      <Demo wide title={L("On the projector (cqw, so it scales with the screen)", "No projetor (cqw, escala com a tela)")}>
        <table className="bb-table sc-spec">
          <thead><tr><th>{L("Role", "Papel")}</th><th>{L("Size", "Tamanho")}</th><th>1280 × 720</th><th>1920 × 1080</th></tr></thead>
          <tbody>{Object.entries(TYPE.stage).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td><td>{Math.round(parseFloat(v) * 12.8)}px</td><td>{Math.round(parseFloat(v) * 19.2)}px</td></tr>)}</tbody>
        </table>
      </Demo>
      <Demo wide title={L("Accents and long words", "Acentos e palavras longas")}>
        <p className="bb-display-m">Ação, opção, participação, você, conclusão</p>
        <p className="bb-body">Cibersegurança, identidade e proteção de dados · Infraestrutura híbrida e multinuvem · Interoperabilidade</p>
      </Demo>
    </Section>
  );
}

function SpaceSection() {
  return (
    <Section id="space" title={L("Space and shape", "Espaço e forma")} intro={L("A 4px base. Radius grows with the size of the thing: 4 for keys, 6 for controls, 10 for menus and cards, 16 for dialogs. Borders come before shadows.", "Base de 4px. O raio cresce com o tamanho: 4 para teclas, 6 para controles, 10 para menus e cartões, 16 para diálogos. Bordas antes de sombras.")}>
      <div className="sc-grid sc-three">
        <Demo title={L("Spacing", "Espaçamento")}>
          <div className="sc-space">{Object.entries(space).filter(([k]) => !["0", "px"].includes(k)).sort((a, b) => parseFloat(String(a[1])) - parseFloat(String(b[1]))).map(([k, v]) => <div key={k}><code>space-{k.replace(".", "_")}</code><i style={{ width: v }} /><span>{v}</span></div>)}</div>
        </Demo>
        <Demo title={L("Radius", "Raio")}>
          <div className="sc-radius">{Object.entries(radius).filter(([k]) => k !== "full").map(([k, v]) => <div key={k}><i style={{ borderRadius: v }} /><code>{k} · {v}</code></div>)}</div>
        </Demo>
        <Demo title={L("Elevation", "Elevação")}>
          <div className="sc-elev">{Object.entries(elevation).map(([k, v]) => <div key={k} style={{ boxShadow: v }}><code>shadow-{k}</code><small>{["flat: borders only", "resting cards", "menus, popovers, toasts", "dialogs, palette"][Number(k)]}</small></div>)}</div>
        </Demo>
      </div>
    </Section>
  );
}

function MotionSection() {
  const [run, setRun] = useState(0);
  return (
    <Section id="motion" title={L("Motion", "Movimento")} intro={L("Motion answers something: a vote arriving, a reveal, a choice confirmed. One orchestrated moment per screen. With reduced motion every duration collapses to a cut and the result is the same.", "O movimento responde a algo: um voto chegando, uma revelação, uma escolha confirmada. Um momento orquestrado por tela. Com movimento reduzido, toda duração vira um corte e o resultado é o mesmo.")}>
      <Demo wide title={L("Durations and easing", "Durações e curvas")} note={<Button size="s" icon="reset" onClick={() => setRun((r) => r + 1)}>{L("Replay", "Repetir")}</Button>}>
        <div className="sc-motion" key={run}>
          {Object.entries(motion.duration).map(([k, v]) => <div key={k}><code>{k} · {v}ms</code><span><i style={{ animationDuration: `var(--duration-${k})` }} /></span></div>)}
          {Object.entries(motion.easing).map(([k, v]) => <div key={k}><code>ease-{k}</code><span><i style={{ animationTimingFunction: v, animationDuration: "900ms" }} /></span></div>)}
        </div>
      </Demo>
    </Section>
  );
}

// ---------------------------------------------------------------- controls

function ButtonsSection({ push }: { push: ReturnType<typeof useToasts>["push"] }) {
  const [loading, setLoading] = useState(false);
  return (
    <Section id="buttons" title={L("Buttons", "Botões")} intro={L("One primary action per view. Labels say what happens, in the same words the result will use.", "Uma ação principal por tela. O rótulo diz o que acontece, com as mesmas palavras do resultado.")}>
      <Demo wide title={L("Variants", "Variações")}>
        <Row><Button variant="primary" icon="play" kbd="⌘↵">{L("Present", "Apresentar")}</Button><Button icon="share">{L("Share", "Compartilhar")}</Button><Button variant="ghost" icon="eye">{L("Preview", "Prévia")}</Button><Button variant="danger" icon="trash">{L("Delete", "Excluir")}</Button></Row>
      </Demo>
      <div className="sc-grid sc-two">
        <Demo title={L("Sizes", "Tamanhos")}><Row align="end"><Button size="s">{L("Small", "Pequeno")}</Button><Button>{L("Medium", "Médio")}</Button><Button size="l">{L("Large", "Grande")}</Button></Row><Button variant="primary" size="touch" full>{L("Send answer", "Enviar resposta")}</Button></Demo>
        <Demo title={L("States", "Estados")} note={L("Hover, focus and pressed are live: point, tab, and press.", "Passar o mouse, foco e pressionado são reais: aponte, use Tab e pressione.")}>
          <Row><Button variant="primary" disabled>{L("Disabled", "Desativado")}</Button><Button disabled>{L("Disabled", "Desativado")}</Button>
            <Button variant="primary" loading={loading} onClick={() => { setLoading(true); setTimeout(() => { setLoading(false); push({ text: L("Presentation duplicated", "Apresentação duplicada"), tone: "success" }); }, 1400); }}>{L("Duplicate", "Duplicar")}</Button></Row>
        </Demo>
      </div>
      <Demo wide title={L("Icon buttons and keys", "Botões de ícone e teclas")}>
        <Row><IconButton icon="more" label={L("More actions", "Mais ações")} /><IconButton icon="rail" label={L("Collapse slides", "Recolher slides")} variant="secondary" /><IconButton icon="phone" label={L("Phone preview", "Prévia no celular")} pressed /><IconButton icon="x" label={L("Close", "Fechar")} size="s" /><Kbd>⌘K</Kbd><Kbd>H</Kbd><Kbd>←</Kbd><Kbd>Esc</Kbd><LoadingDots label={L("Loading", "Carregando")} /></Row>
      </Demo>
    </Section>
  );
}

function FieldsSection() {
  const [code, setCode] = useState("4821");
  const [title, setTitle] = useState(L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027"));
  const [word, setWord] = useState("");
  return (
    <Section id="fields" title={L("Inputs", "Campos")} intro={L("Labels above, hints below, errors replace hints and say how to fix it. Counters appear only where a limit exists.", "Rótulo acima, dica abaixo; o erro substitui a dica e diz como resolver. Contadores só onde há limite.")}>
      <div className="sc-grid sc-two">
        <Demo title={L("Text", "Texto")}>
          <TextField label={L("Presentation title", "Título da apresentação")} value={title} onChange={(e) => setTitle(e.target.value)} counter={{ value: title.length, max: 200 }} maxLength={200} />
          <TextField label={L("Your name", "Seu nome")} optional={L("optional", "opcional")} placeholder={L("Leave blank to join without one", "Deixe em branco para entrar sem nome")} hint={L("Shown only if you play a quiz.", "Aparece apenas se você jogar um quiz.")} />
          <TextField label={L("Answer", "Resposta")} defaultValue="" error={L("Write at least one word, up to 25 characters.", "Escreva ao menos uma palavra, até 25 caracteres.")} />
          <TextField label={L("Join link", "Link de entrada")} value={URL_} disabled readOnly />
        </Demo>
        <Demo title={L("Specialised", "Especializados")}>
          <CodeInput label={L("Code on the screen", "Código na tela")} value={code} onChange={setCode} hint={L("8 digits. Spaces are fine.", "8 dígitos. Espaços são aceitos.")} error={code.length === 8 && code !== CODE ? L("No presentation uses this code. Check the screen and try again.", "Nenhuma apresentação usa este código. Confira a tela e tente de novo.") : undefined} />
          <SearchField label={L("Search presentations", "Buscar apresentações")} shortcut="/" />
          <TextField label={L("One word", "Uma palavra")} icon="cloud" value={word} onChange={(e) => setWord(e.target.value)} counter={{ value: word.length, max: 25 }} maxLength={25} />
          <TextArea label={L("Speaker notes", "Notas da apresentadora")} defaultValue={L("Pause on Quantum. Ask the people who chose it why.", "Pare na computação quântica. Pergunte a quem escolheu por quê.")} />
        </Demo>
      </div>
    </Section>
  );
}

function SelectionSection() {
  const [chart, setChart] = useState<"dots" | "bars">("dots");
  const [when, setWhen] = useState<"live" | "reveal">("live");
  const [on, setOn] = useState(true);
  const [sw2, setSw2] = useState(false), [seconds, setSeconds] = useState("30");
  return (
    <Section id="selection" title={L("Selection", "Seleção")} intro={L("Round means one, square means several, a switch means on or off right now. The phone answer rows follow the same rule (see Phone).", "Redondo significa uma, quadrado significa várias, chave significa ligado ou desligado agora. As respostas no celular seguem a mesma regra (veja Celular).")}>
      <Demo wide title={L("In a sentence", "Dentro de uma frase")} note={L("For settings that also exist as a normal control. As wide as the current phrase.", "Para configurações que também existem como controle comum. Da largura da frase atual.")}>
        <p style={{ font: "var(--weight-medium) 17px / 1.95 var(--font-display)" }}>{L("The room sees ", "A sala vê ")}<InlineSelect label={L("Chart", "Gráfico")} value={chart} onChange={(e) => setChart(e.target.value as "dots" | "bars")} options={[["dots", L("a crowd of dots", "uma multidão de pontos")], ["bars", L("exact bars", "barras exatas")]]} />{L(" for ", " por ")}<NumberInput inline label={L("Seconds", "Segundos")} value={seconds} onCommit={setSeconds} min={5} max={300} />{L(" seconds.", " segundos.")}</p>
      </Demo>
      <div className="sc-grid sc-three">
        <Demo title={L("Checkbox", "Caixa de seleção")}>
          <Checkbox label={L("People can change their answer", "Pode mudar a resposta")} defaultChecked />
          <Checkbox label={L("Shuffle answers on phones", "Embaralhar no celular")} description={L("Each phone gets its own order.", "Cada celular recebe uma ordem.")} />
          <Checkbox label={L("Allow images", "Permitir imagens")} disabled />
        </Demo>
        <Demo title={L("Radio", "Opção única")}>
          <RadioGroup label={L("Show results", "Mostrar resultados")} value={when} onChange={setWhen} options={[{ value: "live", label: L("As votes arrive", "Conforme os votos chegam") }, { value: "reveal", label: L("Only when I reveal them", "Só quando eu revelar"), description: L("The room sees how many answered, not the split.", "A sala vê quantos responderam, não a divisão.") }]} />
        </Demo>
        <Demo title={L("Switch, segmented, select", "Chave, segmentado, lista")}>
          <Switch label={L("Voting open", "Votação aberta")} checked={on} onChange={setOn} />
          <Switch label={L("Q&A visible to the room", "Perguntas visíveis para a sala")} checked={sw2} onChange={setSw2} description={L("Questions appear on the projector and on phones.", "As perguntas aparecem no projetor e nos celulares.")} />
          <Row><Segmented label={L("Chart", "Gráfico")} value={chart} onChange={setChart} options={[["dots", L("Dots", "Pontos")], ["bars", L("Bars", "Barras")]]} />
            <Select label={L("Sort", "Ordenar")} hideLabel options={[["edited", L("Last edited", "Última edição")], ["title", L("Title", "Título")], ["created", L("Created", "Criação")]]} /></Row>
        </Demo>
      </div>
      <Demo wide title={L("Badges, chips", "Selos, fichas")}>
        <Row><Badge tone="live" dot>{L("Live", "Ao vivo")}</Badge><Badge tone="accent">{L("Draft", "Rascunho")}</Badge><Badge>{L("9 slides", "9 slides")}</Badge><Badge tone="success">{L("Saved", "Salvo")}</Badge><Badge tone="warning">{L("Voting closed", "Votação encerrada")}</Badge><Badge tone="danger">{L("Not sent", "Não enviado")}</Badge>
          <Chip onRemove={() => undefined} removeLabel={L("Remove data quality", "Remover qualidade dos dados")}>data quality</Chip></Row>
      </Demo>
    </Section>
  );
}

function OverlaysSection({ push, openPalette }: { push: ReturnType<typeof useToasts>["push"]; openPalette: () => void }) {
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <Section id="overlays" title={L("Menus and dialogs", "Menus e diálogos")} intro={L("Menus collect actions on one thing. Dialogs ask one question. Toasts confirm what just happened; they never carry an error that blocks work.", "Menus reúnem ações sobre uma coisa. Diálogos fazem uma pergunta. Avisos confirmam o que aconteceu; nunca levam um erro que bloqueia o trabalho.")}>
      <div className="sc-grid sc-three">
        <Demo title={L("Menu", "Menu")} note={L("Arrows move, letters jump, Esc returns focus to the button.", "Setas movem, letras saltam, Esc devolve o foco ao botão.")}>
          <Menu label={L("Presentation actions", "Ações da apresentação")} items={[
            { id: "present", label: L("Present", "Apresentar"), icon: "play", kbd: "⌘↵", onSelect: () => push({ text: L("Presenting", "Apresentando") }) },
            { id: "edit", label: L("Edit", "Editar"), icon: "edit", onSelect: () => undefined },
            { id: "results", label: L("Results", "Resultados"), icon: "chart", onSelect: () => undefined },
            "separator",
            { id: "dup", label: L("Duplicate", "Duplicar"), icon: "copy", onSelect: () => push({ text: L("Presentation duplicated", "Apresentação duplicada"), tone: "success" }) },
            { id: "link", label: L("Copy join link", "Copiar link de entrada"), icon: "link", onSelect: () => push({ text: L("Join link copied", "Link de entrada copiado") }) },
            { id: "export", label: L("Export to PDF", "Exportar PDF"), icon: "download", disabled: true, onSelect: () => undefined },
            "separator",
            { id: "trash", label: L("Move to trash", "Mover para a lixeira"), icon: "trash", danger: true, onSelect: () => push({ text: L("Moved to trash", "Movida para a lixeira"), action: { label: L("Undo", "Desfazer"), run: () => push({ text: L("Restored", "Restaurada"), tone: "success" }) } }) },
          ]} trigger={(p) => <Button {...p} iconAfter="chev">{L("Actions", "Ações")}</Button>} />
        </Demo>
        <Demo title={L("Dialogs", "Diálogos")}>
          <Row><Button onClick={() => setDialog(true)} icon="share">{L("Invite participants", "Convidar participantes")}</Button><Button variant="danger" onClick={() => setConfirm(true)}>{L("Clear results", "Limpar resultados")}</Button></Row>
          <Dialog open={dialog} onClose={() => setDialog(false)} title={L("Invite participants", "Convidar participantes")} description={L("People open the link or scan the code. No account or app needed.", "As pessoas abrem o link ou leem o código. Sem conta nem aplicativo.")}
            actions={<><Button onClick={() => setDialog(false)}>{L("Done", "Concluir")}</Button><Button variant="primary" icon="copy" onClick={() => { setDialog(false); push({ text: L("Join link copied", "Link de entrada copiado") }); }}>{L("Copy link", "Copiar link")}</Button></>}>
            <JoinCard variant="inline" host={HOST} code={CODE} url={URL_} labels={{ join: L("Go to", "Acesse"), qr: L("QR code to join at", "QR code para entrar em") }} />
          </Dialog>
          <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} tone="danger" onConfirm={() => push({ text: L("126 responses cleared from this slide", "126 respostas apagadas deste slide") })}
            title={L("Clear 126 responses on this slide?", "Apagar 126 respostas deste slide?")} description={L("They are removed from this session's results and the export. This cannot be undone.", "Elas saem dos resultados e da exportação desta sessão. Não é possível desfazer.")}
            confirm={L("Clear 126 responses", "Apagar 126 respostas")} cancel={L("Keep them", "Manter")} />
        </Demo>
        <Demo title={L("Toasts and palette", "Avisos e paleta")}>
          <Row><Button size="s" onClick={() => push({ text: L("Saved", "Salvo"), tone: "success" })}>{L("Success", "Sucesso")}</Button><Button size="s" onClick={() => push({ text: L("Join link copied", "Link de entrada copiado") })}>{L("Neutral", "Neutro")}</Button>
            <Button size="s" onClick={() => push({ text: L("Could not save. Your last change is kept here.", "Não foi possível salvar. Sua última alteração está guardada aqui."), tone: "error", action: { label: L("Retry", "Tentar de novo"), run: () => push({ text: L("Saved", "Salvo"), tone: "success" }) } })}>{L("Error", "Erro")}</Button></Row>
          <Button icon="search" kbd="⌘K" onClick={openPalette}>{L("Command palette", "Paleta de comandos")}</Button>
        </Demo>
      </div>
    </Section>
  );
}

function NavigationSection() {
  const [nav, setNav] = useState("presentations");
  const [tab, setTab] = useState<"summary" | "responses" | "people">("summary");
  const [pressed, setPressed] = useState("dots");
  return (
    <Section id="navigation" title={L("Navigation", "Navegação")} intro={L("The workspace has one side navigation and one top bar. Editors and presenters work in toolbars: one tab stop, arrow keys inside.", "O espaço de trabalho tem uma navegação lateral e uma barra superior. Editores e apresentadores usam barras de ferramentas: uma parada de Tab, setas dentro.")}>
      <Demo wide tone="sunk" title={L("Workspace frame", "Estrutura do espaço de trabalho")}>
        <div className="sc-frame">
          <TopBar start={<Logo size={18} />} middle={<SearchField label={L("Search presentations", "Buscar apresentações")} shortcut="⌘K" />} end={<><Button variant="primary" icon="plus">{L("New presentation", "Nova apresentação")}</Button></>} />
          <div className="sc-frame-body">
            <SideNav current={nav} onSelect={setNav} items={[
              { id: "presentations", label: L("Presentations", "Apresentações"), icon: "folder", count: 8 },
              { id: "shared", label: L("Shared with me", "Compartilhadas"), icon: "users", count: 4 },
              { id: "templates", label: L("Templates", "Modelos"), icon: "template" },
              { id: "results", label: L("Results", "Resultados"), icon: "chart" },
              { id: "trash", label: L("Trash", "Lixeira"), icon: "trash" },
            ]} footer={<p className="bb-small">Example company · 12 {L("people", "pessoas")}</p>} />
            <div className="sc-frame-main">
              <Breadcrumbs items={[{ label: L("Presentations", "Apresentações"), onClick: () => undefined }, { label: L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027"), onClick: () => undefined }, { label: L("Results", "Resultados") }]} />
              <Tabs label={L("Result views", "Visões de resultado")} value={tab} onChange={setTab} tabs={[{ value: "summary", label: L("Summary", "Resumo") }, { value: "responses", label: L("Responses", "Respostas"), count: 1102 }, { value: "people", label: L("People", "Pessoas"), count: 148 }]} />
            </div>
          </div>
        </div>
      </Demo>
      <div className="sc-grid sc-dock">
        <Demo title={L("Canvas toolbar", "Barra do canvas")}>
          <Toolbar label={L("Answer", "Resposta")}><ToolbarButton icon="left" label={L("Move left", "Mover para a esquerda")} showLabel={false} /><ToolbarButton icon="right" label={L("Move right", "Mover para a direita")} showLabel={false} /><i className="bb-toolbar-sep" /><ToolbarButton icon="trash" label={L("Remove", "Remover")} kbd="⌫" /></Toolbar>
        </Demo>
        <Demo title={L("Presenter dock", "Dock da apresentadora")} tone="sunk">
          <Toolbar label={L("Presenter controls", "Controles de apresentação")} tone="dark">
            <ToolbarButton icon="left" label={L("Previous", "Anterior")} showLabel={false} kbd="←" /><ToolbarButton icon="right" label={L("Next", "Próximo")} showLabel={false} kbd="→" /><i className="bb-toolbar-sep" />
            <ToolbarButton icon="eyeoff" label={L("Hide results", "Ocultar resultados")} kbd="H" /><ToolbarButton icon="chart" label={L("Bars", "Barras")} kbd="B" pressed={pressed === "bars"} onClick={() => setPressed(pressed === "bars" ? "dots" : "bars")} /><ToolbarButton icon="stop" label={L("Close voting", "Encerrar votação")} kbd="V" /><ToolbarButton icon="qr" label={L("Join code", "Código")} kbd="J" />
          </Toolbar>
        </Demo>
      </div>
      <Demo wide title={L("Status bar", "Barra de status")}>
        <StatusBar><span>{L("Slide 2 of 9", "Slide 2 de 9")}</span><span><Kbd>↑</Kbd> <Kbd>↓</Kbd> {L("slides", "slides")} · <Kbd>?</Kbd> {L("shortcuts", "atalhos")}</span><SaveStatus state="saved" labels={{ saving: L("Saving…", "Salvando…"), saved: L("All changes saved", "Todas as alterações salvas"), offline: "", error: "" }} /></StatusBar>
      </Demo>
    </Section>
  );
}

// ---------------------------------------------------------------- presenting

function ChoiceSlide({ theme, n = 148, phase = "shown", chart = "dots", numbers = "pct", counts = split(Math.round(n * 0.85)), highlight, multiple, people, long, compact }: {
  theme: StageId; n?: number; phase?: Phase; chart?: ChartKind; numbers?: "pct" | "count"; counts?: number[]; highlight?: number; multiple?: boolean; people?: number; long?: boolean; compact?: boolean }) {
  const labels = long ? LONG_LABELS : LABELS, total = people ?? counts.reduce((a, b) => a + b, 0);
  return (
    <Stage theme={theme}>
      <StageQuestion>{long ? "Pensando nos próximos dois anos, qual tecnologia terá o maior impacto mensurável na forma como sua organização atende clientes?" : QUESTION}</StageQuestion>
      {!compact && <JoinCard host={HOST} code={CODE} url={URL_} labels={{ join: L("Join at", "Entre em"), qr: L("QR code to join at", "QR code para entrar em") }} />}
      <div className="sc-chart-area">
        {phase === "crowd" ? <CrowdField joined={n} title={TEXT.here(n)} live={!STILL} text={TEXT} />
          : <ChoiceChart chart={chart} answers={labels.map((label) => ({ label }))} results={phase === "pool" ? null : { counts, people: total }} responded={total} joined={n} numbers={numbers} highlight={highlight} multiple={multiple} live={!STILL} text={TEXT} />}
      </div>
      <StageFooter host={HOST} code={CODE} codeLabel={L("code", "código")} responses={{ n: total, total: n }} of={L("of", "de")} />
    </Stage>
  );
}

function PresentationSection({ stageId }: { stageId: StageId }) {
  const [cur, setCur] = useState(1);
  const [ms, setMs] = useState(18 * 60_000 + 42_000);
  useEffect(() => { if (q.has("still")) return; const t = setInterval(() => setMs((m) => m + 1000), 1000); return () => clearInterval(t); }, []);
  const slides = [L("Welcome", "Boas-vindas"), L("Multiple choice", "Múltipla escolha"), L("Word cloud", "Nuvem de palavras"), L("Scales", "Escalas")];
  return (
    <Section id="presentation" title={L("Stage and console", "Palco e console")} intro={L("A Stage owns the theme, the 16:9 ratio and the size container, so one slide renders as a thumbnail, the editor canvas, the console preview or a projector. Notes and timers live on the console, never on a Stage.", "Um Stage é dono do tema, da proporção 16:9 e do contêiner de medida: o mesmo slide vira miniatura, canvas do editor, prévia do console ou projetor. Notas e tempos ficam no console, nunca no Stage.")}>
      <Demo wide title={L("Projected slide", "Slide projetado")} note={L("Switch the stage theme at the top. Answer labels, vote counts and the join code are sized for the back of the room: 24px labels and 35px code at 1280 × 720.", "Troque o tema do palco no topo. Rótulos, votos e código são dimensionados para o fundo da sala: rótulos de 24px e código de 35px em 1280 × 720.")}>
        <div className="sc-stage-big"><ChoiceSlide theme={stageId} /></div>
      </Demo>
      <div className="sc-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <Demo title={L("Filling a window that is not 16:9", "Ocupando uma janela que não é 16:9")} note={L("fit=\"fill\": no letterbox bars, and type is capped by height.", "fit=\"fill\": sem barras pretas, e o texto é limitado pela altura.")}>
          <div style={{ aspectRatio: "16 / 10" }}><Stage theme={stageId} fit="fill"><StageQuestion>{QUESTION}</StageQuestion></Stage></div>
        </Demo>
        <Demo title={L("Question in a column layout", "Pergunta em layout de coluna")} note={L("flow: the body gives up height, the question is never cut. Above, a placeholder in the editor.", "flow: o corpo cede altura e a pergunta nunca é cortada. Acima, um exemplo no editor.")}>
          <Stage theme={stageId}><div style={{ padding: "4cqw 5cqw", display: "grid", gap: "3cqw" }}>
            <StageQuestion flow placeholder>{L("Which of these…", "Qual destas…")}</StageQuestion>
            <StageQuestion flow size="title">{L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027")}</StageQuestion>
          </div></Stage>
        </Demo>
      </div>
      <div className="sc-grid sc-console">
        <Demo title={L("Slide thumbnails", "Miniaturas")}>
          <div className="sc-rail">
            {slides.map((s, i) => (
              <SlideThumbnail key={i} index={i} label={s} kind={s} current={i === cur} live={i === 1} flag={i === 2 ? L("needs a look", "precisa de atenção") : undefined} kindIcon={i === 1 ? "list" : i === 2 ? "cloud" : undefined} onSelect={() => setCur(i)} theme={stageId} liveLabel={L("Live", "Ao vivo")} onScreenLabel={L("on screen now", "na tela agora")}>
                {i === 1 ? <><p className="bb-stage-q">{QUESTION}</p><div className="sc-chart-area"><ChoiceChart answers={LABELS.map((label) => ({ label }))} results={{ counts: split(126), people: 126 }} responded={126} joined={148} text={TEXT} /></div></> : i === 2 ? <div className="sc-chart-area"><WordCloud text={TEXT} words={WORDS.slice(0, 5)} /></div> : <p className="bb-stage-q" style={{ fontSize: "5.6cqw", top: "14cqw" }}>{i === 0 ? L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027") : L("How ready is your team?", "Quão pronta está sua equipe?")}</p>}
              </SlideThumbnail>
            ))}
          </div>
        </Demo>
        <Demo title={L("Console pieces", "Peças do console")} tone="sunk">
          <Row><LiveStatus state="live" labels={{ live: L("Live", "Ao vivo"), reconnecting: "", offline: "", ended: "", idle: "" }} /><SessionClock ms={ms} label={L("Session time", "Tempo de sessão")} /></Row>
          <ConsoleStats items={[
            { label: L("People here", "Pessoas aqui"), value: "148" },
            { label: L("Responses", "Respostas"), value: "126", sub: "85%" },
            { label: L("This slide", "Este slide"), value: "01:12" },
            { label: L("Voting", "Votação"), value: L("Open", "Aberta"), tone: "live" },
          ]} />
          <SpeakerNotes title={L("Speaker notes", "Notas da apresentadora")} privacy={L("Console only", "Só no console")}>{L("Pause on Quantum. Ask the people who chose it to explain why before moving on.", "Pare na computação quântica. Peça a quem escolheu que explique o motivo antes de seguir.")}</SpeakerNotes>
        </Demo>
      </div>
    </Section>
  );
}

function JoinSection({ stageId }: { stageId: StageId }) {
  return (
    <Section id="join" title={L("Join and QR", "Entrada e QR")} intro={L("The QR code is always dark modules on a light tile with a quiet zone, on every stage, because cameras need it. The address and code are always printed next to it.", "O QR code é sempre escuro sobre um fundo claro com margem, em todo palco, porque as câmeras precisam disso. O endereço e o código aparecem sempre ao lado.")}>
      <div className="sc-grid sc-two">
        <Demo title={L("Large join panel (J)", "Painel grande (J)")}>
          <Stage theme={stageId}><Opening title={L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027")} join={<JoinCard variant="opening" host={HOST} code={CODE} url={URL_} labels={{ join: L("Join at", "Entre em"), qr: L("QR code to join at", "QR code para entrar em") }} />} crowd={<GatheringCrowd joined={148} empty={L("Join with your phone", "Entre com o seu celular")} />} /></Stage>
          <Stage theme={stageId}><JoinCard variant="large" host={HOST} code={CODE} url={URL_} labels={{ join: L("Join at", "Entre em"), qr: L("QR code to join at", "QR code para entrar em") }}><p><b>148</b> {L("people are here", "pessoas estão aqui")}</p></JoinCard></Stage>
        </Demo>
        <Demo title={L("Inline and sizes", "Inline e tamanhos")}>
          <JoinCard variant="inline" host={HOST} code={CODE} url={URL_} labels={{ join: L("Go to", "Acesse"), qr: L("QR code to join at", "QR code para entrar em") }} />
          <Row gap={20} align="end"><JoinCode code={CODE} size="s" /><JoinCode code={CODE} /><JoinCode code={CODE} size="l" /></Row>
          <Row><QRCode value={URL_} size={64} label={L("QR code", "QR code")} /><QRCode value={URL_} size={96} label={L("QR code", "QR code")} /></Row>
        </Demo>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- data

const WORDS = [{ text: L("data quality", "qualidade dos dados"), count: 38 }, { text: L("skills", "capacitação"), count: 26 }, { text: L("governance", "governança"), count: 21 }, { text: L("cost", "custo"), count: 17 }, { text: L("security", "segurança"), count: 15 }, { text: L("trust", "confiança"), count: 12 }, { text: L("legacy", "legado"), count: 9 }, { text: L("talent", "talentos"), count: 8 }, { text: L("latency", "latência"), count: 5 }, { text: L("culture", "cultura"), count: 4 }];
const ANSWERS = [L("Offline mode", "Modo offline"), L("Single sign-on", "Login único"), L("Dark mode", "Modo escuro"), L("CSV import", "Importação de CSV")].map((label) => ({ label }));

function DotsSection({ stageId }: { stageId: StageId }) {
  const [n, setN] = useState(148);
  const [mode, setMode] = useState<Phase>("shown");
  const [numbers, setNumbers] = useState<"pct" | "count">("pct");
  const [arrived, setArrived] = useState(1);
  const [quiz, setQuiz] = useState(false);
  const [chart, setChart] = useState<ChartKind>("dots");
  const final = useMemo(() => split(Math.round(n * 0.85)), [n]);
  const counts = final.map((c) => Math.round(c * arrived));
  const play = () => {
    if (q.has("still")) return;
    setArrived(0);
    const t0 = performance.now();
    const tick = () => { const t = Math.min(1, (performance.now() - t0) / 6000); setArrived(1 - (1 - t) ** 2.4); if (t < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  const unit = unitFor(n);
  return (
    <Section id="dots" title={L("Collective dots", "Pontos coletivos")} intro={L("One field, three layouts: the crowd gathers, answers fill it in neutral ink while hidden, then every dot walks to its answer. The unit is fixed by room size before voting; a partly filled dot is the remainder; exact numbers are always printed.", "Um campo, três arranjos: a multidão se forma, as respostas a preenchem em tinta neutra enquanto ocultas, e então cada ponto vai até sua resposta. A unidade é fixada pelo tamanho da sala antes da votação; um ponto parcial é o restante; os números exatos sempre aparecem.")}>
      <div className="sc-toolbar">
        <Segmented label={L("Moment", "Momento")} value={mode} onChange={setMode} options={[["crowd", L("Waiting room", "Sala de espera")], ["pool", L("Hidden", "Oculto")], ["shown", L("Revealed", "Revelado")]]} />
        <Segmented label={L("Chart", "Gráfico")} value={chart} onChange={setChart} options={[["dots", L("Dots", "Pontos")], ["bars", L("Bars", "Barras")], ["donut", L("Donut", "Rosca")]]} />
        <Segmented label={L("Room size", "Tamanho da sala")} value={String(n)} onChange={(v) => setN(Number(v))} options={[10, 50, 148, 400, 1000, 5000].map((x) => [String(x), fmt(x, PT ? "pt" : "en")])} />
        <Segmented label={L("Numbers", "Números")} value={numbers} onChange={setNumbers} options={[["pct", "%"], ["count", L("Count", "Votos")]]} />
        <Switch label={L("Quiz answer", "Resposta do quiz")} checked={quiz} onChange={setQuiz} />
        <Button icon="play" size="s" onClick={play}>{L("Votes arriving", "Votos chegando")}</Button>
      </div>
      <Demo wide title={`${fmt(n)} ${L("people", "pessoas")} · ${unit === 1 ? L("one dot per person", "um ponto por pessoa") : L(`one dot per ${unit} people`, `um ponto a cada ${unit} pessoas`)} · ${L("dots drawn", "pontos desenhados")}: ${final.reduce((a, c) => a + Math.ceil(c / unit), 0)}`}>
        <div className="sc-stage-big"><ChoiceSlide key={n} theme={stageId} compact n={n} phase={mode} chart={chart} counts={counts} numbers={numbers} highlight={quiz ? 0 : undefined} /></div>
      </Demo>
    </Section>
  );
}

function ChartsSection({ stageId }: { stageId: StageId }) {
  const counts = split(126);
  return (
    <Section id="charts" title={L("Charts", "Gráficos")} intro={L("Bars are the precise twin of dots: the full track is 100% of responses. Every other slide type reuses the dot language.", "As barras são o gêmeo preciso dos pontos: a trilha inteira é 100% das respostas. Os outros tipos de slide reutilizam a linguagem dos pontos.")}>
      <div className="sc-grid sc-two">
        {([
          [L("Bars", "Barras"), <ChoiceChart chart="bars" answers={LABELS.map((label) => ({ label }))} results={{ counts, people: 126 }} responded={126} text={TEXT} />],
          [L("Donut", "Rosca"), <ChoiceChart chart="donut" answers={LABELS.map((label) => ({ label }))} results={{ counts, people: 126 }} responded={126} text={TEXT} />],
          [L("Several answers per person", "Várias respostas por pessoa"), <ChoiceChart multiple answers={LABELS.map((label) => ({ label }))} results={{ counts: [81, 64, 22, 59], people: 118 }} responded={118} text={TEXT} />],
          [L("Quiz answer", "Resposta do quiz"), <ChoiceChart answers={["25%", "45%", "65%", "85%"].map((label) => ({ label }))} results={{ counts: split(126, [14, 39, 61, 12]), people: 126 }} responded={126} highlight={2} text={TEXT} />],
          [L("Scales", "Escalas"), <ScaleChart min={1} max={5} minLabel={L("not ready", "nada pronta")} maxLabel={L("fully ready", "totalmente pronta")} text={TEXT} statements={[{ label: L("Data platform", "Plataforma de dados"), hist: [6, 14, 41, 38, 19], mean: 3.42, n: 118 }, { label: L("AI literacy", "Letramento em IA"), hist: [22, 47, 31, 12, 6], mean: 2.43, n: 118 }]} />],
          [L("Ranking", "Ranking"), <RankingChart people={126} text={TEXT} items={ANSWERS.map((a, i) => ({ ...a, score: [428, 377, 265, 190][i] }))} />],
          [L("Word cloud", "Nuvem de palavras"), <WordCloud text={TEXT} words={WORDS} />],
          [L("Open-ended", "Resposta aberta"), <ResponseCards voting text={TEXT} items={[L("Fewer approvals for small changes", "Menos aprovações para mudanças pequenas"), L("One place to find every dataset", "Um só lugar para achar todos os dados"), L("Time to learn the new tools", "Tempo para aprender as ferramentas novas"), L("Clear owners for each service", "Responsáveis claros por serviço")].map((text, i) => ({ id: String(i), text, upvotes: [14, 9, 6, 2][i] }))} />],
          [L("Questions", "Perguntas"), <QuestionList text={TEXT} questions={[L("When does the migration start?", "Quando começa a migração?"), L("Who pays for training?", "Quem paga o treinamento?"), L("Is the old portal going away?", "O portal antigo vai acabar?")].map((text, i) => ({ id: String(i), text, upvotes: [24, 11, 30][i], answered: i === 2 }))} />],
          [L("Guess the number", "Adivinhe o número"), <GuessStrip min={0} max={1000} n={126} text={TEXT} mean={571.4} median={580} target={640} within={31} hist={Array.from({ length: 40 }, (_, i) => Math.max(0, Math.round(12 * Math.exp(-((i - 23) ** 2) / 36))))} />],
          [L("100 points", "100 pontos"), <PointsSplit people={126} text={TEXT} items={ANSWERS.map((a, i) => ({ ...a, points: [5040, 3780, 2520, 1260][i] }))} />],
          [L("2 by 2 grid", "Matriz 2 por 2"), <GridChart xLabel={L("Effort", "Esforço")} yLabel={L("Impact", "Impacto")} text={TEXT} statements={ANSWERS.map((a, i) => { const [x, y] = [[0.8, 0.7], [0.6, 0.8], [0.25, 0.35], [0.3, 0.65]][i]; return { ...a, n: 24, mean: { x, y }, points: Array.from({ length: 24 }, (_, k) => ({ x: x + Math.cos(k * 2.4) * Math.sqrt(k) * 0.03, y: y + Math.sin(k * 2.4) * Math.sqrt(k) * 0.03 })) }; })} />],
          [L("Quiz leaderboard", "Placar do quiz"), <Leaderboard text={TEXT} rows={["Ana Souza", "Kenji", "Rafaela M.", "Team Blue", "Davi"].map((name, i) => ({ rank: i + 1, name, points: [2840, 2610, 2390, 1980, 1755][i], gained: [920, 870, 0, 640, 500][i] }))} />],
          [L("Accepted answer", "Resposta aceita"), <StageNote tone="correct" title="São Paulo" body={TEXT.alsoAccepted("Sampa")} />],
        ] as [string, ReactNode][]).map(([title, chart]) => <Demo key={title} title={title}><Stage theme={stageId}><div className="sc-chart-area is-alone">{chart}</div></Stage></Demo>)}
      </div>
      <Demo wide title={L("Long Portuguese labels at 16:9", "Rótulos longos em português em 16:9")} note={L("Long questions step down in size (StageQuestion). Long labels step down one size and wrap with hyphenation; they are never cut off, because the label is data.", "Perguntas longas diminuem de tamanho (StageQuestion). Rótulos longos descem um tamanho e quebram com hifenização; nunca são cortados, porque o rótulo é dado.")}>
        <div className="sc-stage-big"><ChoiceSlide theme={stageId} long /></div>
      </Demo>
    </Section>
  );
}

// ---------------------------------------------------------------- audience

function Phone({ children, label, theme, banner }: { children: ReactNode; label: string; theme?: string; banner?: ReactNode }) {
  return <figure className="sc-phone"><div className="sc-phone-screen"><PhoneShell theme={theme} title={L("Cloud & AI Strategy 2027", "Estratégia de Nuvem e IA 2027")} at="2 / 9" banner={banner}>{children}</PhoneShell></div><figcaption>{label}</figcaption></figure>;
}
const PhoneAsk = ({ q: text, hint }: { q: string; hint?: string }) => <header className="bb-phone-ask"><h1>{text}</h1>{hint && <p>{hint}</p>}</header>;

function AudienceSection() {
  const [single, setSingle] = useState<number[]>([]), [multi, setMulti] = useState<number[]>([0, 2]), [left, setLeft] = useState(14);
  const [scale, setScale] = useState<number | null>(4), [order, setOrder] = useState(["b", "a"]), [points, setPoints] = useState<Record<string, number>>({ a: 40, b: 25 }), [guess, setGuess] = useState<number | null>(null), [spot, setSpot] = useState({ x: 0.3, y: 0.7 }), [voted, setVoted] = useState(false);
  useEffect(() => { if (q.has("still")) return; const t = setInterval(() => setLeft((l) => (l <= 0 ? 20 : l - 1)), 1000); return () => clearInterval(t); }, []);
  const items = LABELS.slice(0, 4).map((label, i) => ({ id: "abcd"[i], label })), send = L("Send answer", "Enviar resposta"), meter = <ResponseMeter n={114} total={148} label={L("114 of 148 answered", "114 de 148 responderam")} />;
  return (
    <Section id="audience" title={L("Phone", "Celular")} intro={L("Full-width rows, one decision per screen, the action within reach of a thumb. The phone takes the theme of the presentation. A confirmation appears only after the server has the answer, and shows how many answered, never how they split. Every state: design/tools/phone-states.ts.", "Linhas de largura total, uma decisão por tela, a ação ao alcance do polegar. O celular usa o tema da apresentação. A confirmação só aparece depois que o servidor recebe a resposta, e mostra quantas pessoas responderam, nunca a divisão. Todos os estados: design/tools/phone-states.ts.")}>
      <div className="sc-phones">
        <Phone label={L("Single choice", "Escolha única")}>
          <PhoneAsk q={QUESTION} hint={L("Choose one.", "Escolha uma opção.")} /><AnswerOptions mode="single" labels={LABELS} value={single} onChange={setSingle} label={QUESTION} />
          <SubmitBar room={meter} action={single.length ? send : L("Choose an answer", "Escolha uma resposta")} disabled={!single.length} onSubmit={() => undefined} />
        </Phone>
        <Phone theme="midnight" label={L("Multiple choice, Night", "Múltipla escolha, Noite")}>
          <PhoneAsk q={L("Which capabilities should we fund first?", "Quais capacidades devemos financiar primeiro?")} /><AnswerOptions mode="multiple" max={4} counter={(n) => L(`${n} chosen`, `${n} escolhidas`)} labels={LABELS} value={multi} onChange={setMulti} label={L("Capabilities", "Capacidades")} />
          <SubmitBar room={meter} action={send} disabled={!multi.length} onSubmit={() => undefined} />
        </Phone>
        <Phone label={L("Confirmed by the server", "Confirmada pelo servidor")}>
          <ConfirmationCrowd answered={126} joined={148} seat={97} title={L("Your answer is in.", "Sua resposta foi recebida.")} saidLabel={L("You answered", "Você respondeu")} said={[`A ${LABELS[0]}`]} note={L("126 of 148 people have answered. Results appear on the main screen.", "126 de 148 pessoas responderam. Os resultados aparecem no telão.")} you={L("This one is you", "Este é você")} />
        </Phone>
        <Phone theme="midnight" label={L("Waiting for the connection", "Aguardando a conexão")} banner={<ConnectionBanner state="reconnecting" title={L("Reconnecting", "Reconectando")} body={L("Your answer has not been confirmed. Keep this page open.", "Sua resposta ainda não foi confirmada. Deixe esta página aberta.")} retry={L("Try again now", "Tentar agora")} onRetry={() => undefined} />}>
          <PhoneAsk q={QUESTION} /><AnswerOptions mode="single" labels={LABELS} value={[0]} onChange={() => undefined} label={QUESTION} disabled /><SubmitBar action={L("Waiting for the connection", "Aguardando a conexão")} sending />
        </Phone>
        <Phone label={L("Quiz", "Quiz")}>
          <QuizTimer left={left} total={20} label={(n) => L(`${n} seconds left`, `${n} segundos restantes`)} unit={L("seconds left", "segundos restantes")} aside={L("850 points if right", "850 pontos se acertar")} />
          <PhoneAsk q={L("What share of our workloads already runs in the cloud?", "Que parcela das nossas cargas já roda na nuvem?")} /><AnswerOptions mode="single" labels={["~25%", "~45%", "~65%", "~85%"]} value={[2]} onChange={() => undefined} label="Quiz" disabled lockedLabel={L("Locked in", "Confirmada")} />
        </Phone>
        <Phone label={L("Scale and slider", "Escala e controle deslizante")}>
          <PhoneAsk q={L("How ready is your team?", "Sua equipe está preparada?")} /><div className="bb-phone-body">
            <ScaleInput label={L("Data platform", "Plataforma de dados")} min={1} max={5} value={scale} onChange={setScale} clearable /><SliderRow label={L("Your guess", "Seu palpite")} min={0} max={100} step={1} value={guess} onChange={setGuess} /></div>
        </Phone>
        <Phone label={L("Ranking", "Ranking")}>
          <PhoneAsk q={L("Rank our priorities", "Ordene nossas prioridades")} /><div className="bb-phone-body"><RankInput items={items} order={order} onChange={setOrder} text={{ yours: L("Your order", "Sua ordem"), left: L("Not in your order yet", "Ainda fora da sua ordem"), up: (l) => L(`Move ${l} up`, `Subir ${l}`), down: (l) => L(`Move ${l} down`, `Descer ${l}`), remove: (l) => L(`Remove ${l}`, `Remover ${l}`), add: (l, n) => L(`${l}: put in place ${n}`, `${l}: colocar na posição ${n}`) }} /></div>
        </Phone>
        <Phone label={L("100 points", "100 pontos")}>
          <PhoneAsk q={L("Where should we invest?", "Onde devemos investir?")} /><div className="bb-phone-body"><PointsInput items={items} budget={100} points={points} onChange={setPoints} text={{ less: (l) => L(`Fewer points for ${l}`, `Menos pontos para ${l}`), more: (l) => L(`More points for ${l}`, `Mais pontos para ${l}`), points: (l) => L(`Points for ${l}`, `Pontos para ${l}`) }} /></div>
        </Phone>
        <Phone label={L("Place on a grid", "Posicionar na matriz")}>
          <PhoneAsk q={L("Place the idea", "Posicione a ideia")} /><div className="bb-phone-body"><PlacePad marks={[{ key: "a", at: spot, letter: "A", tone: 0 }]} active={{ key: "a", at: spot, letter: "A", tone: 0 }} onPlace={setSpot} labels={[L("Effort", "Esforço"), L("Impact", "Impacto")]} className="is-grid" />
          <PlaceList items={items.slice(0, 2)} at={0} placed={(id) => id === "a"} onPick={() => undefined} placedLabel={L("Placed", "Posicionada")} /></div>
        </Phone>
        <Phone label={L("Votes and reactions", "Votos e reações")}>
          <PhoneAsk q={L("Questions for the CTO", "Perguntas para a CTO")} /><div className="bb-phone-body"><VoteList title={L("Questions from the room", "Perguntas do público")} items={[{ id: "1", text: L("How will we fund this?", "Como vamos financiar isso?"), upvotes: 41 + +voted, voted }, { id: "2", text: L("Which teams start first?", "Quais equipes começam?"), upvotes: 27, voted: false, closed: true }]} onVote={() => setVoted(!voted)} done={L("Answered", "Respondida")} votes={(n) => L(`${n} votes`, `${n} votos`)} /></div>
          <footer className="bb-phone-foot"><Reactions label={L("Send a reaction", "Enviar uma reação")} items={[{ emoji: "👍", name: L("Thumbs up", "Joinha") }, { emoji: "❤️", name: L("Heart", "Coração") }, { emoji: "🎉", name: L("Celebrate", "Comemorar") }]} onReact={() => undefined} /></footer>
        </Phone>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- states

function LoadingSection() {
  return (
    <Section id="loading" title={L("Loading", "Carregando")} intro={L("Skeletons keep the layout still while data arrives, shown after 300ms so fast loads never flash. The three-dot murmur is the only spinner.", "Esqueletos mantêm o layout parado enquanto os dados chegam, exibidos após 300ms para carregamentos rápidos não piscarem. O murmúrio de três pontos é o único indicador giratório.")}>
      <div className="sc-grid sc-three">
        <Demo title={L("Presentation cards", "Cartões de apresentação")}>{[0, 1].map((i) => <div key={i} className="sc-skelcard"><Skeleton shape="thumb" /><Skeleton width="70%" /><Skeleton width="40%" /></div>)}</Demo>
        <Demo title={L("Inline", "Em linha")}><Loading label={L("Opening presentation…", "Abrindo apresentação…")} /></Demo>
        <Demo title={L("Saving", "Salvando")}><SaveStatus state="saving" labels={{ saving: L("Saving…", "Salvando…"), saved: "", offline: "", error: "" }} /><SaveStatus state="saved" labels={{ saving: "", saved: L("All changes saved", "Todas as alterações salvas"), offline: "", error: "" }} /><Row><Button variant="primary" loading>{L("Creating", "Criando")}</Button></Row></Demo>
      </div>
    </Section>
  );
}

function EmptySection() {
  return (
    <Section id="empty" title={L("Empty", "Vazio")} intro={L("An empty place says what it is for and offers the one action that fills it.", "Um lugar vazio diz para que serve e oferece a ação que o preenche.")}>
      <div className="sc-grid sc-three">
        <Demo title={L("First run", "Primeiro uso")}><EmptyState title={L("Make your first presentation", "Crie sua primeira apresentação")} body={L("Ask a question, show the room its answer. It takes about a minute.", "Faça uma pergunta e mostre à sala a resposta. Leva cerca de um minuto.")} action={<><Button variant="primary" icon="plus">{L("New presentation", "Nova apresentação")}</Button><Button icon="template">{L("Start from a template", "Usar um modelo")}</Button></>} /></Demo>
        <Demo title={L("No search match", "Busca sem resultado")}><EmptyState art="search" title={L("Nothing called “budget review”", "Nada chamado “revisão de orçamento”")} body={L("Check the spelling or search the Shared tab.", "Confira a grafia ou busque na aba Compartilhadas.")} action={<Button variant="ghost">{L("Clear search", "Limpar busca")}</Button>} /></Demo>
        <Demo title={L("No responses yet", "Ainda sem respostas")}><div data-stage="paper" className="sc-chart-ground"><EmptyState compact title={L("Waiting for the first answer", "Aguardando a primeira resposta")} body={<>{L("Join at", "Entre em")} <b>{HOST}</b> · <JoinCode code={CODE} size="s" /></>} /></div></Demo>
      </div>
    </Section>
  );
}

function ErrorsSection() {
  return (
    <Section id="errors" title={L("Errors", "Erros")} intro={L("Say what happened and what to do. Never apologise, never blame, never hide what was kept.", "Diga o que aconteceu e o que fazer. Sem pedir desculpas, sem culpar, sem esconder o que foi preservado.")}>
      <div className="sc-grid sc-two">
        <Demo title={L("Banners", "Faixas")}>
          <Banner tone="warning" title={L("Voting is closed", "A votação está encerrada")} action={<Button size="s">{L("Reopen voting", "Reabrir votação")}</Button>}>{L("New answers are refused until you reopen it.", "Novas respostas são recusadas até você reabrir.")}</Banner>
          <Banner tone="danger" title={L("Image not uploaded", "Imagem não enviada")}>{L("Use a PNG, JPEG, GIF or WebP up to 5 MB.", "Use PNG, JPEG, GIF ou WebP de até 5 MB.")}</Banner>
          <Banner tone="info" title={L("Results are hidden from the room", "Os resultados estão ocultos para a sala")} onDismiss={() => undefined} dismissLabel={L("Dismiss", "Fechar")}>{L("You still see the split here. Press H to reveal.", "Você ainda vê a divisão aqui. Pressione H para revelar.")}</Banner>
          <Banner tone="success" title={L("Session ended", "Sessão encerrada")}>{L("148 people, 1,102 responses. Results are saved.", "148 pessoas, 1.102 respostas. Os resultados estão salvos.")}</Banner>
        </Demo>
        <Demo title={L("Whole screen", "Tela inteira")}>
          <ErrorState code="404" title={L("No presentation uses this code", "Nenhuma apresentação usa este código")} body={L("Check the 8 digits on the screen. Codes stop working when a presentation is deleted.", "Confira os 8 dígitos na tela. Códigos deixam de funcionar quando a apresentação é excluída.")} action={<Button variant="primary">{L("Enter another code", "Digitar outro código")}</Button>} />
        </Demo>
      </div>
    </Section>
  );
}

function ReconnectSection() {
  return (
    <Section id="reconnect" title={L("Reconnection", "Reconexão")} intro={L("Connections drop in big rooms. While the page stays open, the phone queues the answer and resends the same message, and the server counts an id once. Reloading the page loses the queue today; keeping it across reloads is planned.", "Conexões caem em salas grandes. Enquanto a página está aberta, o celular guarda a resposta e reenvia a mesma mensagem, e o servidor conta cada id uma vez. Recarregar a página perde a fila hoje; mantê-la após recarregar está planejado.")}>
      <div className="sc-grid sc-three">
        <Demo title={L("Phone", "Celular")}>
          <ConnectionBanner state="reconnecting" title={L("Reconnecting…", "Reconectando…")} body={L("Your answer A is waiting on this page and is sent when the connection is back. Keep this page open.", "Sua resposta A está guardada nesta página e será enviada quando a conexão voltar. Mantenha a página aberta.")} retry={L("Try again now", "Tentar agora")} onRetry={() => undefined} />
          <ConnectionBanner state="offline" title={L("No connection", "Sem conexão")} body={L("Check Wi-Fi or mobile data. This page reconnects by itself.", "Verifique o Wi-Fi ou os dados móveis. Esta página reconecta sozinha.")} retry={L("Try again now", "Tentar agora")} onRetry={() => undefined} />
          <ConnectionBanner state="restored" title={L("Back online. Your answer was sent.", "Conectado de novo. Sua resposta foi enviada.")} />
        </Demo>
        <Demo title={L("Presenter", "Apresentadora")}>
          <Row><LiveStatus state="live" labels={{ live: L("Live", "Ao vivo"), reconnecting: "", offline: "", ended: "", idle: "" }} /><LiveStatus state="reconnecting" labels={{ live: "", reconnecting: L("Reconnecting", "Reconectando"), offline: "", ended: "", idle: "" }} /></Row>
          <Row><LiveStatus state="offline" labels={{ live: "", reconnecting: "", offline: L("Offline", "Sem conexão"), ended: "", idle: "" }} /><LiveStatus state="ended" labels={{ live: "", reconnecting: "", offline: "", ended: L("Ended", "Encerrada"), idle: "" }} /></Row>
          <Banner tone="warning" title={L("The projector is not connected", "O projetor não está conectado")}>{L("The room sees the last slide that loaded. Controls work again when it reconnects.", "A sala vê o último slide carregado. Os controles voltam quando reconectar.")}</Banner>
          <p className="bb-small">{L("Planned: needs the separate projector connection (IMPLEMENTATION-PLAN.md, step 6). Today one screen is both projector and console.", "Planejado: depende da conexão separada do projetor (IMPLEMENTATION-PLAN.md, etapa 6). Hoje uma única tela é projetor e console.")}</p>
        </Demo>
        <Demo title={L("Editor", "Editor")}>
          <SaveStatus state="offline" labels={{ saving: "", saved: "", offline: L("Offline. Edits are not saved yet; keep this tab open.", "Sem conexão. As edições ainda não foram salvas; mantenha esta aba aberta."), error: "" }} />
          <SaveStatus state="error" labels={{ saving: "", saved: "", offline: "", error: L("Not saved. Your next edit tries again.", "Não salvo. Sua próxima edição tenta de novo.") }} />
          <p className="bb-small">{L("Copy matches what production does today: a failed save waits for the next edit and nothing is stored offline. Automatic retry is planned (IMPLEMENTATION-PLAN.md, step 9); change this copy only when it ships.", "O texto corresponde ao que a produção faz hoje: um salvamento que falha espera a próxima edição e nada é guardado offline. A nova tentativa automática está planejada (IMPLEMENTATION-PLAN.md, etapa 9); mude este texto só quando ela existir.")}</p>
        </Demo>
      </div>
    </Section>
  );
}

/** ?projector renders one slide at the full viewport, for 1280×720 and 1920×1080 checks. Add &long, &chart=bars|donut, &phase=crowd|pool, &compact, &n=5000, &stage=night. */
function Projector() {
  const n = Number(q.get("n") ?? 148);
  return <div className="bb-root sc-projector" data-still={q.has("still") || undefined}><ChoiceSlide theme={(q.get("stage") as StageId) ?? "paper"} n={n} long={q.has("long")} phase={(q.get("phase") as Phase) ?? "shown"} chart={(q.get("chart") as ChartKind) ?? "dots"} compact={q.has("compact")} /></div>;
}

createRoot(document.getElementById("root")!).render(<StrictMode>{q.has("projector") ? <Projector /> : <App />}</StrictMode>);
