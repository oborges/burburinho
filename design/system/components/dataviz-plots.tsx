// Charts with axes: scales, ranking, guess the number, 100 points, 2×2 grid and pins on an image.
import { useEffect, useMemo, useState } from "react";
import { columnDots, columnFit, fmt, percents, roomStep, unitFor } from "./dots.ts";
import { EN_CHART, type ChartText } from "./chart-text.ts";
import { css, dataColor, LETTERS, useChartFit } from "./chart-fit.ts";
import { Icon } from "./icons.tsx";
import type { Answer } from "./dataviz.tsx";

const r1 = (n: number) => n.toFixed(1);
/** Filled circles as one path: a thousand marks cost one element. Round caps on zero-length lines. */
const dotsPath = (at: readonly (readonly [number, number])[]) => at.map(([x, y]) => `M${+x.toFixed(4)} ${+y.toFixed(4)}h0`).join("");

/**
 * Scales: one row per statement, people stacked over the value they chose, the average marked on the line.
 * One unit and one stack height for the whole slide, so statements can be compared with each other.
 */
export function ScaleChart({ statements, min, max, minLabel, maxLabel, empty = "", text = EN_CHART }: {
  statements: (Answer & { hist: readonly number[]; mean: number | null; n: number })[]; min: number; max: number; minLabel: string; maxLabel: string; empty?: string; text?: ChartText;
}) {
  const steps = max - min + 1, rows = statements.length, most = Math.max(0, ...statements.map((s) => s.n)), peak = Math.max(0, ...statements.flatMap((s) => s.hist));
  const unit = unitFor(most, rows > 4 ? 40 : 70);
  const { root, field, box } = useChartFit<HTMLDivElement>([statements, steps], ["", "wide", "wider", "wider inline"]);
  const cell = box ? box.w / steps : 0, rowH = box ? box.h / rows : 0, small = rows > 4;
  const numberH = box ? box.su * 1.9 : 0, room = Math.max(1, rowH - numberH - (box ? box.su * (small ? 0.9 : 1.6) : 0));
  const fit = columnFit(Math.max(4, Math.ceil(roomStep(Math.ceil(peak / unit)))), cell * 0.62, room, box ? box.su * 1.5 : 0);
  const uneven = statements.some((s) => s.n !== most);
  // Seven statements or more leave no height for stacks of people: the same counts are short bars, with the number beside them.
  const short = rows > 6, numW = box ? box.su * (0.5 + 0.85 * String(peak).length) : 0, barW = box ? Math.max(box.su * 0.8, Math.min(box.su * 2.4, cell - numW - box.su * 0.8)) : 0;
  return (
    <figure ref={root as any} className={`bb-scales${small ? " is-dense" : ""}`} style={css({ "--rows": rows, "--steps": steps })}>
      <div className="bb-scales-main">
        <ol className="bb-fit">
          {statements.map((s, i) => (
            <li key={i}>
              <span data-item={i} className={`bb-scales-lab${s.ghost ? " is-ghost" : ""}`}>{s.label}</span>
              {s.mean !== null && <span className="bb-scales-avg">{text.average} <b>{fmt(s.mean, text.lang, 1)}</b>{uneven && <> {text.fromAnswers(s.n)}</>}</span>}
            </li>
          ))}
        </ol>
        <div className="bb-scales-field" ref={field} aria-hidden="true">
          {box && <svg width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
            {statements.map((s, row) => {
              const base = (row + 1) * rowH - box.su * 0.9, full: [number, number][] = [], d = fit.pitch * 0.84;
              const stacks = s.hist.map((n, i) => {
                const c = columnDots(n, unit), left = (i + 0.5) * cell - (fit.per * fit.pitch) / 2, tall = Math.ceil(Math.ceil(n / unit) / fit.per);
                const at = (j: number): [number, number] => [left + ((j % fit.per) + 0.5) * fit.pitch, base - box.su * 0.45 - (Math.floor(j / fit.per) + 0.5) * fit.pitch];
                for (let j = 0; j < c.full; j++) full.push(at(j));
                return { n, part: c.partial ? { at: at(c.full), f: c.partial } : null, x: (i + 0.5) * cell, top: base - box.su * 0.75 - tall * fit.pitch };
              });
              return (
                <g key={row}>
                  <path d={`M0 ${r1(base)}H${r1(box.w)}`} className="bb-axis-line" strokeWidth={box.su * 0.14} />
                  {!short && <path d={dotsPath(full)} stroke="var(--stage-data-1)" strokeWidth={d} strokeLinecap="round" />}
                  {short && stacks.map((k, i) => { const high = (k.n / Math.max(1, peak)) * (rowH - box.su * 1.5), x = k.x - (barW + numW) / 2; return k.n > 0 && <g key={i}><rect x={r1(x)} y={r1(base - high)} width={r1(barW)} height={r1(high)} fill="var(--stage-data-1)" /><text x={r1(x + barW + box.su * 0.35)} y={r1(base - box.su * 0.75)} className="bb-plot-n is-start">{fmt(k.n, text.lang)}</text></g>; })}
                  {!short && stacks.map((k, i) => (
                    <g key={i}>
                      {k.part && <PartDot x={k.part.at[0]} y={k.part.at[1]} r={d / 2} f={k.part.f} line={box.su * 0.1} />}
                      {k.n > 0 && <text x={k.x} y={k.top} className="bb-plot-n">{fmt(k.n, text.lang)}</text>}
                    </g>
                  ))}
                  {s.mean !== null && <circle className="bb-scales-mean" style={css({ translate: `${((s.mean - min + 0.5) * cell).toFixed(1)}px ${base.toFixed(1)}px` })} r={box.su * 0.72} strokeWidth={box.su * 0.3} />}
                </g>
              );
            })}
          </svg>}
        </div>
        <div className="bb-scales-axis" aria-hidden="true">{Array.from({ length: steps }, (_, i) => <span key={i}>{min + i}</span>)}</div>
        <p className="bb-scales-ends"><span>{minLabel}</span><span>{maxLabel}</span></p>
      </div>
      <figcaption className="bb-chart-meta"><span>{most ? text.fromAnswers(most).replace(/^./, (c) => c.toUpperCase()) : empty}</span><span>{unit > 1 && !short ? text.unit(unit, "people") : ""}</span></figcaption>
      <table className="bb-vh"><caption>{text.table}</caption><thead><tr><th scope="col">{text.statement}</th>{Array.from({ length: steps }, (_, i) => <th key={i} scope="col">{min + i}</th>)}<th scope="col">{text.average}</th></tr></thead>
        <tbody>{statements.map((s, i) => <tr key={i}><th scope="row">{s.label}</th>{s.hist.map((n, j) => <td key={j}>{n}</td>)}<td>{s.mean === null ? "" : fmt(s.mean, text.lang, 1)}</td></tr>)}</tbody></table>
    </figure>
  );
}

function PartDot({ x, y, r, f, line }: { x: number; y: number; r: number; f: number; line: number }) {
  const a = f * 2 * Math.PI;
  return <><path d={`M${r1(x)} ${r1(y)}v${r1(-r)}A${r1(r)} ${r1(r)} 0 ${f > 0.5 ? 1 : 0} 1 ${r1(x + r * Math.sin(a))} ${r1(y - r * Math.cos(a))}z`} fill="var(--stage-data-1)" /><circle cx={r1(x)} cy={r1(y)} r={r1(r - line / 2)} fill="none" stroke="var(--stage-data-1)" strokeWidth={line} /></>;
}

/**
 * Ranking. The score is the average points per person (first of n earns n, last 1, left out 0), because that is what the
 * server counts; it equals the average position only when everybody ranks everything. Rows glide when the order changes.
 */
export function RankingChart({ items, people, empty = "", text = EN_CHART }: { items: (Answer & { score: number })[]; people: number; empty?: string; text?: ChartText }) {
  const n = items.length, order = items.map((x, i) => ({ ...x, i })).sort((a, b) => b.score - a.score || a.i - b.i);
  const { root } = useChartFit([items, people], n > 6 ? ["", "wide", "pair under", "pair under slim"] : ["", "wide", "under"]);
  const half = Math.ceil(n / 2);
  const avg = (s: number) => (people ? s / people : 0), place = (s: number) => 1 + items.filter((x) => x.score > s).length;
  // One decimal, or two when one would print the same average for items in different places.
  const printed = (d: number) => new Set(items.map((x) => fmt(avg(x.score), text.lang, d))).size, digits = people && printed(1) < new Set(items.map((x) => x.score)).size ? 2 : 1;
  return (
    <figure ref={root as any} className={`bb-rank${n > 6 ? " is-dense" : ""}${digits > 1 ? " is-fine" : ""}`} style={css({ "--rows": n, "--half": half })}>
      <div className="bb-rank-rows bb-fit" aria-hidden="true">
        {items.map((it, i) => {
          const at = order.findIndex((o) => o.i === i), first = people > 0 && place(it.score) === 1;
          return (
            <div key={i} className={first ? "is-first" : undefined} style={css({ "--at": at, "--row": at % half, "--side": Math.floor(at / half) })}>
              <span className="bb-rank-n">{people ? place(it.score) : ""}</span>
              <span data-item={i} className={`bb-rank-lab${it.ghost ? " is-ghost" : ""}`}>{it.label}</span>
              <span className="bb-rank-track" style={css({ "--n": n })}>{people > 0 && <i style={css({ "--v": avg(it.score) / n })} />}</span>
              <span className="bb-rank-val">{people ? fmt(avg(it.score), text.lang, digits) : ""}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="bb-chart-meta"><span>{people ? text.rankScale(n) : empty}</span></figcaption>
      {people > 0 && <ol className="bb-vh">{order.map((o) => <li key={o.i} value={place(o.score)}>{o.label}: {fmt(avg(o.score), text.lang, digits)} {text.points} {text.perPerson}</li>)}</ol>}
    </figure>
  );
}

/**
 * Guess the number: every guess is a dot over the number line. `target` is null until the room may know it.
 * The server sends up to 40 equal bins. With fewer, each bin is one value, so marks sit on the middle of that bin.
 */
export function GuessStrip({ hist, n, min, max, mean, median, target, within, empty = "", text = EN_CHART }: {
  hist: readonly number[]; n: number; min: number; max: number; mean: number | null; median: number | null; target: number | null; within: number | null; empty?: string; text?: ChartText;
}) {
  const bins = Math.max(1, hist.length), perValue = bins > 1 && bins < 40, span = max - min || 1;
  const at = (v: number) => (perValue ? (((v - min) / span) * (bins - 1) + 0.5) / bins : (v - min) / span);
  const { root, field, box } = useChartFit<HTMLDivElement>([hist, target, median]);
  const peak = Math.max(0, ...hist), unit = unitFor(n), tall = Math.ceil(peak / unit);
  const bin = box ? box.w / bins : 0, axis = box ? box.su * 0.6 : 0;
  // A bin may be wide enough for several dots side by side; the same number is used for every bin.
  const fit = box ? columnFit(Math.max(6, roomStep(tall)), bin * 0.94, Math.max(1, box.h - axis - box.su * 3), box.su * 2.4) : { per: 1, pitch: 0 };
  const full: [number, number][] = [], parts: { x: number; y: number; f: number }[] = [];
  if (box) hist.forEach((c, i) => {
    const d = columnDots(c, unit), put = (j: number): [number, number] => [(i + 0.5) * bin + ((j % fit.per) - (fit.per - 1) / 2) * fit.pitch, box.h - axis - (Math.floor(j / fit.per) + 0.5) * fit.pitch];
    for (let j = 0; j < d.full; j++) full.push(put(j));
    if (d.partial) { const [x, y] = put(d.full); parts.push({ x, y, f: d.partial }); }
  });
  return (
    <figure ref={root as any} className="bb-guess">
      {n > 0 && <dl className="bb-guess-facts">
        {median !== null && <div className="is-median"><dt>{text.median}</dt><dd>{fmt(median, text.lang)}</dd></div>}
        {mean !== null && <div><dt>{text.averageTitle}</dt><dd>{fmt(Math.round(mean * 10) / 10, text.lang)}</dd></div>}
        {target !== null && <div className="is-target"><dt>{text.target}</dt><dd>{fmt(target, text.lang)}</dd>{within !== null && <dd className="bb-guess-within">{text.within(within, n)}</dd>}</div>}
      </dl>}
      <div className="bb-guess-field" ref={field} aria-hidden="true">
        {box && <svg width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
          {target !== null && <path d={`M${r1(at(target) * box.w)} 0V${r1(box.h - axis)}`} stroke="var(--stage-correct)" strokeWidth={box.su * 0.28} strokeDasharray={`${box.su * 0.7} ${box.su * 0.45}`} />}
          <path d={dotsPath(full)} stroke="var(--stage-data-1)" strokeWidth={fit.pitch * 0.84} strokeLinecap="round" />
          {parts.map((p, i) => <PartDot key={i} {...p} r={fit.pitch * 0.42} line={box.su * 0.1} />)}
          <path d={`M0 ${r1(box.h - axis / 2)}H${r1(box.w)}`} className="bb-axis-line" strokeWidth={box.su * 0.18} />
        </svg>}
        {median !== null && <i className="bb-guess-median" style={css({ "--at": at(median) })} />}
      </div>
      <div className="bb-guess-axis" aria-hidden="true">{[min, min + span / 4, min + span / 2, min + (span * 3) / 4, max].map((v, i) => <span key={i} style={css({ "--at": at(v) })}>{fmt(Math.round(v * 100) / 100, text.lang)}</span>)}</div>
      <figcaption className="bb-chart-meta"><span>{n ? text.guesses(n) : empty}</span><span>{unit > 1 ? text.unit(unit, "answers") : ""}</span></figcaption>
    </figure>
  );
}

/** 100 points: one strip is everything the room gave out, cut by item. Each item prints its share, average and total. */
export function PointsSplit({ items, people, empty = "", text = EN_CHART }: { items: (Answer & { points: number })[]; people: number; empty?: string; text?: ChartText }) {
  const total = items.reduce((a, x) => a + x.points, 0), p = percents(items.map((x) => x.points));
  const { root } = useChartFit([items, people], items.length > 5 ? ["pair", "pair slim"] : ["", "wide", "wide slim"]);
  return (
    <figure ref={root as any} className={`bb-points${items.length > 5 ? " is-dense" : ""}`} style={css({ "--half": Math.ceil(items.length / 2) })}>
      <div className="bb-points-strip" aria-hidden="true">
        {items.map((x, i) => <i key={i} style={css({ "--c": dataColor(i), "--w": total ? x.points / total : 0 })}>{total > 0 && x.points / total > 0.045 && LETTERS[i]}</i>)}
      </div>
      <ol className="bb-fit">
        {items.map((x, i) => (
          <li key={i} style={css({ "--c": dataColor(i) })}>
            <i className="bb-chip-letter" aria-hidden="true">{LETTERS[i]}</i>
            <span data-item={i} className={`bb-points-lab${x.ghost ? " is-ghost" : ""}`}>{x.label}</span>
            {total > 0 && <><b>{p[i]}<small>%</small></b><span className="bb-points-sub is-each">{fmt(Math.round((x.points / people) * 10) / 10, text.lang, 1)} {text.perPerson}</span><span className="bb-points-sub">{fmt(x.points, text.lang)}<span className="bb-points-noun"> {text.points}</span></span></>}
          </li>
        ))}
      </ol>
      <figcaption className="bb-chart-meta"><span>{total ? <><b>{text.ofPoints(total, people)[0]}</b> {text.ofPoints(total, people)[1]}</> : empty}</span></figcaption>
    </figure>
  );
}

type Point = { x: number; y: number };
/** Overlapping marks should look denser, which one path cannot do. A few interleaved paths can. */
const layers = (pts: readonly Point[], n: number) => Array.from({ length: Math.min(n, pts.length) }, (_, k) => pts.filter((_, i) => i % n === k));

/** 2×2 grid: every placement as a small mark, the average of each statement as a numbered marker, names beside it. */
export function GridChart({ statements, xLabel, yLabel, empty = "", text = EN_CHART }: { statements: (Answer & { n: number; points: readonly Point[]; mean: Point | null })[]; xLabel: string; yLabel: string; empty?: string; text?: ChartText }) {
  const { root, field, box } = useChartFit<HTMLDivElement>([statements, xLabel, yLabel], ["", "wide", "wider"]);
  const cut = statements.filter((s) => s.n > s.points.length), side = box?.w ?? 1, any = statements.some((s) => s.mean);
  return (
    <figure ref={root as any} className="bb-grid">
      <div className="bb-grid-main">
        <div className="bb-grid-plot">
          <p className="bb-grid-y">{yLabel}<Icon name="up" /></p>
          <div className="bb-grid-field" ref={field} aria-hidden="true">
            {box && <svg width={side} height={box.h} viewBox={`0 0 ${side} ${box.h}`}>
              <path d={`M${r1(side / 2)} 0V${r1(box.h)}M0 ${r1(box.h / 2)}H${r1(side)}`} className="bb-grid-cross" strokeWidth={box.su * 0.12} />
              {statements.map((s, i) => <g key={i} opacity=".42">{layers(s.points, 4).map((l, k) => <path key={k} d={dotsPath(l.map((p) => [p.x * side, (1 - p.y) * box.h]))} stroke={dataColor(i)} strokeWidth={box.su * 0.95} strokeLinecap="round" />)}</g>)}
            </svg>}
            {statements.map((s, i) => s.mean && <b key={i} className="bb-grid-mean" style={css({ "--x": s.mean.x, "--y": 1 - s.mean.y, "--c": dataColor(i) })}>{i + 1}</b>)}
          </div>
          <p className="bb-grid-x">{xLabel}<Icon name="right" /></p>
        </div>
        <ol className={`bb-grid-key bb-fit${statements.length > 5 ? " is-dense" : ""}`}>
          {statements.map((s, i) => <li key={i} style={css({ "--c": dataColor(i) })}><i aria-hidden="true">{i + 1}</i><span data-item={i} className={s.ghost ? "is-ghost" : undefined}>{s.label}<small>{s.n > 0 && s.mean ? `${xLabel} ${fmt(Math.round(s.mean.x * 100), text.lang)}, ${yLabel} ${fmt(Math.round(s.mean.y * 100), text.lang)}` : ""}</small></span></li>)}
        </ol>
      </div>
      <figcaption className="bb-chart-meta"><span>{cut.length ? text.placements(Math.max(...cut.map((s) => s.points.length))) : any ? text.numbered : empty}</span></figcaption>
    </figure>
  );
}

/**
 * Pins on an image. The frame takes the image's own proportions, as large as the slide allows, and pins are placed
 * inside that frame. Portrait, panoramic or square, a pin is always on the spot people touched: there are no bars to
 * be off by. Nothing is drawn until the proportions are known.
 */
export function PinChart({ image, pins, n, waiting, text = EN_CHART }: { image: string; pins: readonly Point[]; n: number; waiting?: boolean; text?: ChartText }) {
  const [size, setSize] = useState<{ src: string; w: number; h: number } | null>(null);
  useEffect(() => {
    let on = true; const img = new Image();
    img.onload = () => on && setSize({ src: image, w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.src = image;
    return () => { on = false; };
  }, [image]);
  const ready = size?.src === image, split = useMemo(() => layers(pins, 6), [pins]);
  return (
    <figure className="bb-pins">
      <div className="bb-pins-box">
        {ready && <div className="bb-pins-frame" style={css({ "--ratio": size.w / size.h })}>
          <img src={image} alt="" />
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            {split.map((l, i) => <path key={`h${i}`} className="bb-pins-halo" d={dotsPath(l.map((p) => [p.x, p.y]))} />)}
            <g className="bb-pins-marks">{split.map((l, i) => <path key={i} d={dotsPath(l.map((p) => [p.x, p.y]))} />)}</g>
          </svg>
        </div>}
      </div>
      <figcaption className="bb-chart-meta"><span>{n ? (pins.length < n ? text.lastPins(pins.length, n) : text.pins(n)) : waiting ? text.waitingPins : ""}</span></figcaption>
    </figure>
  );
}
