// Presentation results: the report after a session. Every slide keeps its own chart, plus an exact table.
import { useState } from "react";
import { T, L, LETTERS, distribution, percents } from "./content.ts";
import { Slide, DECK, KIND_LABEL, WEIGHTS, QUIZ_WEIGHTS, QUIZ_CORRECT, type Kind } from "./slides.tsx";
import { Lockup } from "./brand.tsx";
import { Icon, Avatar, Seg, Toast, useToast } from "./ui.tsx";
import { loadDeck } from "./deck.ts";

type F = "all" | "questions" | "quiz" | "qa";
const GROUP: Record<Kind, F | null> = { welcome: null, choice: "questions", cloud: "questions", open: "questions", scales: "questions", ranking: "questions", quiz: "quiz", board: "quiz", qa: "qa" };
const fmt = (n: number) => n.toLocaleString(L("en-US", "pt-BR"));

export function Results() {
  const [f, setF] = useState<F>("all");
  const [toast, say] = useToast();
  const deck = loadDeck();
  const slides = DECK.map((d, i) => ({ ...d, i })).filter((d) => GROUP[d.kind] && (f === "all" || GROUP[d.kind] === f));
  return (
    <div className="app rs">
      <header className="topbar">
        <a className="brandlink" href="#workspace" aria-label="Burburinho"><Lockup size={20} /></a>
        <div className="tb-right"><Avatar name="Marina Duarte" size={32} /></div>
      </header>
      <main className="rs-main">
        <p className="crumbs"><a href="#workspace">{L("Presentations", "Apresentações")}</a><Icon n="right" size={12} /><a href="#editor">{T.deck}</a><Icon n="right" size={12} /><span aria-current="page">{L("Results", "Resultados")}</span></p>
        <div className="rs-head">
          <div>
            <h1>{L("Results", "Resultados")}</h1>
            <label className="sel"><span className="vh">{L("Session", "Sessão")}</span><select><option>{L("Today, 09:30, leadership offsite", "Hoje, 09:30, encontro de lideranças")}</option><option>{L("Dec 4, rehearsal", "4 de dez., ensaio")}</option></select></label>
          </div>
          <div className="rs-act">
            <button className="btn" onClick={() => say(L("Read-only link copied", "Link somente leitura copiado"))}><Icon n="link" />{L("Share read-only link", "Compartilhar link de leitura")}</button>
            <button className="btn" onClick={() => say(L("Spreadsheet downloaded", "Planilha baixada"))}><Icon n="download" />{L("Download spreadsheet", "Baixar planilha")}</button>
            <button className="btn primary" onClick={() => say(L("PDF report downloaded", "Relatório em PDF baixado"))}><Icon n="download" />{L("Download PDF", "Baixar PDF")}</button>
          </div>
        </div>
        <dl className="rs-sum">
          <div><dt>{L("People", "Pessoas")}</dt><dd>148</dd></div>
          <div><dt>{L("Answers", "Respostas")}</dt><dd>{fmt(1034)}</dd></div>
          <div><dt>{L("Took part in every question", "Responderam todas as perguntas")}</dt><dd>71%</dd></div>
          <div><dt>{L("Length", "Duração")}</dt><dd>46 min</dd></div>
          <div><dt>{L("Questions from the room", "Perguntas da sala")}</dt><dd>4</dd></div>
        </dl>
        <Seg label={L("Show", "Mostrar")} value={f} onChange={setF} options={[["all", L("All slides", "Todos os slides")], ["questions", L("Questions", "Perguntas")], ["quiz", L("Quiz", "Quiz")], ["qa", "Q&A"]]} />
        <ol className="rs-list">
          {slides.map((d) => (
            <li key={d.i} className="rs-item">
              <div className="rs-thumb"><Slide i={d.i} preview choice={deck.choice} /></div>
              <div className="rs-body">
                <p className="rs-kind">{d.i + 1}. {KIND_LABEL[d.kind]}</p>
                <h2>{d.kind === "choice" ? deck.choice.question : d.title}</h2>
                <Detail kind={d.kind} labels={deck.choice.labels} />
              </div>
            </li>
          ))}
        </ol>
      </main>
      <Toast text={toast} />
    </div>
  );
}

function Detail({ kind, labels }: { kind: Kind; labels: string[] }) {
  if (kind === "choice" || kind === "quiz") {
    const ls = kind === "quiz" ? T.quizOptions : labels;
    const counts = distribution(148, kind === "quiz" ? QUIZ_WEIGHTS : WEIGHTS.slice(0, ls.length));
    const p = percents(counts);
    const total = counts.reduce((a, b) => a + b, 0);
    return (
      <table className="rs-table">
        <caption className="vh">{L("Exact results", "Resultados exatos")}</caption>
        <thead><tr><th>{L("Answer", "Resposta")}</th><th className="num">{L("Votes", "Votos")}</th><th className="num">%</th><th><span className="vh">{L("Share", "Parcela")}</span></th></tr></thead>
        <tbody>{ls.map((l, i) => (
          <tr key={i}><td><i className="chip-s" style={{ background: `var(--o${i + 1})` }}>{LETTERS[i]}</i>{l}{kind === "quiz" && i === QUIZ_CORRECT && <span className="tag ok">{L("Correct", "Correta")}</span>}</td><td className="num">{counts[i]}</td><td className="num">{p[i]}</td><td className="sparkcell"><i style={{ width: `${p[i]}%`, background: `var(--o${i + 1})` }} /></td></tr>
        ))}</tbody>
        <tfoot><tr><td>{L(`${total} of 148 people answered`, `${total} de 148 pessoas responderam`)}</td><td colSpan={3} /></tr></tfoot>
      </table>
    );
  }
  if (kind === "cloud") return <p className="rs-text">{L("Most said", "Mais citadas")}: {T.words.slice(0, 5).map(([w, c]) => `${w} (${c})`).join(", ")}. {L("12 distinct words from 92 people.", "12 palavras diferentes de 92 pessoas.")}</p>;
  if (kind === "open") return <p className="rs-text">{L("6 answers. Most agreed with", "6 respostas. A mais apoiada")}: “{T.open[0][0]}” ({T.open[0][1]})</p>;
  if (kind === "scales") return <ul className="rs-kv">{T.scales.map(([l, c]) => { const n = c.reduce((a, b) => a + b, 0); const avg = c.reduce((a, b, k) => a + b * (k + 1), 0) / n; return <li key={l}><span>{l}</span><b>{avg.toFixed(1)}</b><small>{n} {L("answers", "respostas")}</small></li>; })}</ul>;
  if (kind === "ranking") return <ul className="rs-kv">{T.ranking.map(([l, a, f], k) => <li key={l}><span>{k + 1}. {l}</span><b>{a.toFixed(1)}</b><small>{f} {T.ui.firsts}</small></li>)}</ul>;
  if (kind === "board") return <ul className="rs-kv">{T.leaders.slice(0, 3).map(([n, p], k) => <li key={n}><span>{k + 1}. {n}</span><b>{fmt(p)}</b><small>{T.ui.pts}</small></li>)}</ul>;
  if (kind === "qa") return <ul className="rs-kv">{T.qa.map(([q, l, d]) => <li key={q}><span>{q}</span><b>{l}</b><small>{d ? T.ui.answeredQ : T.ui.likes}</small></li>)}</ul>;
  return null;
}
