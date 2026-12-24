// Charts made of what people wrote: word cloud, responses, questions, and the quiz leaderboard.
import { useMemo } from "react";
import { fmt } from "./dots.ts";
import { EN_CHART, type ChartText } from "./chart-text.ts";
import { css, useCloudFit, useShown } from "./chart-fit.ts";
import { Icon } from "./icons.tsx";

/** One dot per upvote, next to the number. Above 40 the number says it better. */
export function MiniDots({ n }: { n: number }) {
  if (n <= 0 || n > 40) return null;
  const per = 20, cols = Math.min(n, per), lines = Math.ceil(n / per); // one path, however many dots
  return <svg className="bb-minidots" aria-hidden="true" viewBox={`0 0 ${cols * 10} ${lines * 10}`} style={css({ "--w": cols, "--h": lines })}><path d={Array.from({ length: n }, (_, i) => `M${(i % per) * 10 + 5} ${Math.floor(i / per) * 10 + 5}h0`).join("")} /></svg>;
}

const CLOUD_MAX = 60;
/** A fixed shuffle: a word's place among the others depends only on the word, so new words never reorder the cloud. */
const mix = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return (h ^ (h >>> 13)) >>> 0; };

/** Word cloud. Size is the square root of the count; the count is printed; colour only marks the most frequent words. */
export function WordCloud({ words, text = EN_CHART }: { words: { text: string; count: number }[]; text?: ChartText }) {
  const byCount = useMemo(() => [...words].sort((a, b) => b.count - a.count || mix(a.text) - mix(b.text)), [words]);
  const shown = byCount.slice(0, CLOUD_MAX), top = shown[0]?.count ?? 1, leaders = shown.filter((w) => w.count === top).length, third = shown[3]?.count ?? 0;
  const [root, fit] = useCloudFit(shown.length, [words]);
  const total = words.reduce((a, w) => a + w.count, 0);
  return (
    <figure ref={root as any} className="bb-cloud">
      <div className="bb-cloud-box bb-fit" aria-hidden="true"><p>
        {[...shown].sort((a, b) => mix(a.text) - mix(b.text)).map((w) => (
          <span key={w.text} data-rank={shown.indexOf(w)} className={w.count === top && top > 1 && leaders <= 3 ? "is-top" : w.count >= third && w.count > 1 ? "is-high" : undefined} style={css({ "--s": Math.round((0.34 + 0.66 * Math.sqrt(w.count / top)) * 40) / 40 })}>{w.text}<sup>{fmt(w.count, text.lang)}</sup></span>
        ))}
      </p></div>
      <figcaption className="bb-chart-meta"><span>{text.fromAnswers(total).replace(/^./, (c) => c.toUpperCase())}</span><span>{words.length > fit ? text.moreWords(words.length - fit) : ""}</span></figcaption>
      <p className="bb-vh">{byCount.map((w) => `${w.text} ${w.count}`).join(", ")}</p>
    </figure>
  );
}

const SIZES = ["is-large", "is-medium", "is-wide"]; // both at or above the 24px floor; what does not fit is counted
/**
 * What people wrote. With upvotes, the most supported response leads, in the accent; without, the newest comes first and
 * no response is singled out. Responses that do not fit are counted, never dropped in silence.
 */
export function ResponseCards({ items, voting, text = EN_CHART }: { items: { id: string; text: string; upvotes: number }[]; voting: boolean; text?: ChartText }) {
  const list = useMemo(() => (voting ? items.map((x, i) => [x, i] as const).sort((a, b) => b[0].upvotes - a[0].upvotes || a[1] - b[1]).map((x) => x[0]) : [...items].reverse()).slice(0, 24), [items, voting]);
  const leads = voting && list.length > 1 && list[0].upvotes > list[1].upvotes;
  const [ref, shown] = useShown(items.length, 24, [list], SIZES);
  return (
    <figure className="bb-cards">
      <ul ref={ref as any}>
        {list.map((x, i) => (
          <li key={x.id} className={leads && i === 0 ? "is-lead" : undefined}>
            <p>{x.text}</p>
            {voting && <small><MiniDots n={x.upvotes} />{text.agree(x.upvotes)}</small>}
          </li>
        ))}
      </ul>
      <figcaption className="bb-chart-meta"><span>{shown < items.length ? text.showing(shown, items.length) : ""}</span></figcaption>
    </figure>
  );
}

/** Questions from the room. The open question with most upvotes is the one being discussed, so it takes the stage. */
export function QuestionList({ questions, text = EN_CHART }: { questions: { id: string; text: string; upvotes: number; answered: boolean }[]; text?: ChartText }) {
  const lead = questions.find((q) => !q.answered), rest = questions.filter((q) => q !== lead);
  const [ref, shown] = useShown(rest.length, 12, [questions]);
  const n = lead?.text.length ?? 0;
  return (
    <figure className={`bb-questions${rest.length ? "" : " is-single"}`}>
      <div className="bb-questions-main">
        <div className={`bb-question-lead${lead ? "" : " is-done"}${n > 150 ? " is-longest" : n > 80 ? " is-long" : ""}`}>
          <p>{lead ? lead.text : text.allAnswered}</p>
          {lead && <small><MiniDots n={lead.upvotes} />{text.upvotes(lead.upvotes)}</small>}
        </div>
        {rest.length > 0 && <ol ref={ref as any} className="bb-question-queue">
          {rest.slice(0, 12).map((q) => (
            <li key={q.id} className={q.answered ? "is-done" : undefined}>
              <b aria-label={text.upvotes(q.upvotes)}>{fmt(q.upvotes, text.lang)}</b>
              <span>{q.text}{q.answered && <small><Icon name="check" />{text.answeredMark}</small>}</span>
            </li>
          ))}
        </ol>}
      </div>
      <figcaption className="bb-chart-meta"><span /><span>{shown < rest.length ? text.more(rest.length - shown) : ""}</span></figcaption>
    </figure>
  );
}

/** Quiz standings: three names to applaud, then the rest. Points are the order, so no bars repeat them. */
export function Leaderboard({ rows, text = EN_CHART }: { rows: { rank: number; name: string; avatar?: string; points: number; gained?: number }[]; text?: ChartText }) {
  const row = (r: (typeof rows)[number]) => (
    <li key={r.rank} className={r.rank === 1 ? "is-first" : undefined}>
      <span className="bb-board-n">{r.rank}</span>
      <span className="bb-board-name">{r.avatar && <span className="bb-board-face" aria-hidden="true">{r.avatar}</span>}<span>{r.name}</span></span>
      <span className="bb-board-pts"><b>{fmt(r.points, text.lang)}</b> <span className="bb-board-unit">{text.points}</span></span>
      <span className="bb-board-gain">{r.gained ? text.gained(r.gained) : ""}</span>
    </li>
  );
  return <div className={`bb-board${rows.length > 3 ? "" : " is-short"}`}><ol>{rows.slice(0, 3).map(row)}</ol>{rows.length > 3 && <ol start={4}>{rows.slice(3, 8).map(row)}</ol>}</div>;
}

/** A large statement with a line under it: the accepted quiz answer, an instruction, an empty slide in the editor. */
export function StageNote({ title, body, tone }: { title: string; body?: string; tone?: "correct" }) {
  return <div className={`bb-stagenote${tone ? " is-correct" : ""}`}><p>{tone && <Icon name="check" />}<b>{title}</b></p>{body && <small>{body}</small>}</div>;
}
