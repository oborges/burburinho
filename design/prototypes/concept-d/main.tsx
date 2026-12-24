// Concept D: Burburinho. Entry and router.
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./slides.css";
import { LANG, LONG, N, SIZES, L } from "./content.ts";
import { useRoute, go, type ScreenD } from "./nav.ts";
import { STILL, EMBED } from "./store.ts";
import { Workspace } from "./workspace.tsx";
import { Editor } from "./editor.tsx";
import { Live, Presenter } from "./live.tsx";
import { PhoneScreen, Phones, P_STATES, type PState } from "./phone.tsx";
import { Results } from "./results.tsx";
import { Mark, Wordmark, Lockup, MarkExploration } from "./brand.tsx";
import { Slide } from "./slides.tsx";

const q = new URLSearchParams(location.search);

function App() {
  const s = useRoute();
  useEffect(() => {
    document.documentElement.lang = LANG === "pt" ? "pt-BR" : "en";
    document.documentElement.classList.toggle("still", STILL);
    document.title = `Burburinho D · ${s}`;
  }, [s]);
  return (
    <>
      {s === "workspace" && <Workspace />}
      {s === "editor" && <Editor />}
      {s === "live" && <Live />}
      {s === "presenter" && <Presenter />}
      {s === "mobile" && <div className="phone-page"><PhoneScreen initial={(q.get("m") as PState) ?? "single"} /></div>}
      {s === "phones" && <Phones />}
      {s === "results" && <Results />}
      {s === "brand" && <Brand />}
      <ProtoBar s={s} />
    </>
  );
}

/** Neutral prototype chrome, outside the identity. Hidden when embedded or captured. */
function ProtoBar({ s }: { s: ScreenD }) {
  if (EMBED || STILL) return null;
  const set = (k: string, v: string | null) => { const p = new URLSearchParams(location.search); if (v === null) p.delete(k); else p.set(k, v); location.search = p.toString().replace(/=(?=&|$)/g, ""); };
  const names: [ScreenD, string][] = [["brand", "Brand"], ["workspace", "Workspace"], ["editor", "Editor"], ["live", "Live"], ["presenter", "Presenter"], ["mobile", "Phone"], ["phones", "All phone states"], ["results", "Results"]];
  return (
    <nav className="protobar" aria-label="Prototype screens">
      <a href="../">Compare</a>
      {names.map(([k, l]) => <button key={k} aria-current={k === s} onClick={() => go(k)}>{l}</button>)}
      <span className="pb-sep" />
      <button aria-pressed={LANG === "pt"} onClick={() => set("lang", LANG === "pt" ? null : "pt")}>PT-BR</button>
      <button aria-pressed={LONG} onClick={() => set("long", LONG ? null : "")}>Long copy</button>
      {(s === "live" || s === "presenter") && (
        <label>Room <select value={N} onChange={(e) => set("n", e.target.value)}>{SIZES.map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}</select></label>
      )}
      {s === "mobile" && (
        <label>State <select value={q.get("m") ?? "single"} onChange={(e) => set("m", e.target.value)}>{P_STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      )}
    </nav>
  );
}

function Brand() {
  const C = [["Paper", "#F3F1EC", "Surfaces"], ["Ink", "#15171F", "Text, the crowd"], ["Cobalt", "#1F44D6", "Brand, primary actions, first answer"], ["Raspberry", "#B8245F", "Answer B"], ["Teal", "#00796A", "Answer C"], ["Ochre", "#8A5D00", "Answer D"], ["Violet", "#6B3FC0", "Answer E"], ["Night", "#101634", "Dark stage"]];
  return (
    <div className="app brandboard">
      <header className="br-head"><Lockup size={30} /><p>{L("Identity board for Concept D", "Identidade do Conceito D")}</p></header>
      <section className="br-hero">
        <div className="br-mark"><Mark size={240} /></div>
        <div>
          <h1>{L("A speech bubble made of people", "Um balão de fala feito de pessoas")}</h1>
          <p>{L("Nine dots are the room. One small dot leaving the corner is the tail of the bubble, the moment the room speaks. The centre dot is cobalt: the collective result.", "Nove pontos são a sala. Um ponto menor saindo do canto é a ponta do balão, o momento em que a sala fala. O ponto central é cobalto: o resultado coletivo.")}</p>
        </div>
      </section>
      <section className="br-row">
        <h2>{L("Sizes and contexts", "Tamanhos e contextos")}</h2>
        <div className="br-sizes">
          {[16, 24, 32, 64].map((s) => <figure key={s}><Mark size={s} /><figcaption>{s}px</figcaption></figure>)}
          <figure className="fav"><span><Mark size={20} tone="reverse" /></span><figcaption>{L("Favicon on cobalt", "Favicon no cobalto")}</figcaption></figure>
          <figure className="mono"><Mark size={48} tone="mono" /><figcaption>{L("One colour", "Uma cor")}</figcaption></figure>
          <figure className="night"><span><Mark size={48} tone="mono" /></span><figcaption>{L("Reversed", "Invertida")}</figcaption></figure>
          <figure className="tab"><span className="br-tab"><Mark size={14} /> Burburinho</span><figcaption>{L("Browser tab", "Aba do navegador")}</figcaption></figure>
        </div>
      </section>
      <section className="br-row">
        <h2>{L("Wordmark", "Logotipo")}</h2>
        <div className="br-words"><Wordmark size={72} /><Wordmark size={32} tone="mono" /><Lockup size={22} /></div>
        <p className="br-note">{L("Bricolage Grotesque ExtraBold, tracked tight, lowercase. The dot of the i is the cobalt dot of the symbol.", "Bricolage Grotesque ExtraBold, espaçamento justo, minúsculas. O pingo do i é o ponto cobalto do símbolo.")}</p>
      </section>
      <section className="br-row">
        <h2>{L("Explored and set aside", "Explorados e descartados")}</h2>
        <div className="br-explore">
          <figure><MarkExploration kind="grid" /><figcaption>{L("Concept A's grid of varied dots. Turns to noise at 16px.", "Grade de pontos variados do Conceito A. Vira ruído em 16px.")}</figcaption></figure>
          <figure><MarkExploration kind="letter" /><figcaption>{L("A dotted b. Reads as a letter, loses the crowd.", "Um b pontilhado. Lê como letra, perde a multidão.")}</figcaption></figure>
          <figure><MarkExploration kind="orbit" /><figcaption>{L("Ring around a centre. Too close to generic network icons.", "Anel em volta de um centro. Parecido demais com ícones de rede.")}</figcaption></figure>
          <figure className="chosen"><Mark size={64} /><figcaption>{L("Chosen: bubble of dots. Distinct silhouette at every size.", "Escolhido: balão de pontos. Silhueta própria em todos os tamanhos.")}</figcaption></figure>
        </div>
      </section>
      <section className="br-row">
        <h2>{L("Colour", "Cor")}</h2>
        <ul className="br-colors">{C.map(([n, h, u]) => <li key={n}><i style={{ background: h }} /><b>{n}</b><code>{h}</code><span>{u}</span></li>)}</ul>
      </section>
      <section className="br-row">
        <h2>{L("Type", "Tipografia")}</h2>
        <div className="br-type">
          <p className="t-display">{L("Every voice, visible", "Toda voz, visível")}</p>
          <p className="t-text">DM Sans {L("for interface text, labels and everything people read while they work. Ação, opção, participação, você.", "para texto de interface, rótulos e tudo o que as pessoas leem enquanto trabalham. Ação, opção, participação, você.")}</p>
        </div>
      </section>
      <section className="br-row">
        <h2>{L("On stage", "No palco")}</h2>
        <div className="br-stages"><Slide i={1} preview /><Slide i={1} preview theme="night" /></div>
      </section>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
