// Choice charts: dots, bars and donut, with the neutral pool they share while results are hidden or nobody has answered.
// Rules in design/DATAVIZ.md. Every chart prints exact numbers, says what its percentages are of, and carries a hidden table.
import { useMemo, useRef, type ReactNode } from "react";
import { answerCapacity, arrange, columnFit, crowdSeats, crowdSize, CROWD_DOT, fitsColumns, fmt, percents, roomStep, unitFor, type Cast, type Dot, type Scene } from "./dots.ts";
import { EN_CHART, type ChartText } from "./chart-text.ts";
import { css, dataColor, LETTERS, useChartFit, type Box } from "./chart-fit.ts";
import { Icon } from "./icons.tsx";

export * from "./chart-text.ts";
export * from "./meter.tsx";
export * from "./dataviz-answers.tsx";
export * from "./dataviz-plots.tsx";

export { dataColor } from "./chart-fit.ts";

/** `ghost` marks example text, shown while the presenter has not written the answer yet. */
export type Answer = { label: string; ghost?: boolean };
export type ChartKind = "dots" | "bars" | "donut";
/** What the room may know. `counts` follows the order of the answers; `people` is how many people answered. */
export type ChoiceResults = { counts: readonly number[]; people: number };

type Placed = { x: number; y: number; size: number };
/** Layouts to try, in order, for up to six answers and for more (chart-fit.ts). */
const STEPS = { columns: [[""], [""]], lanes: [["", "wide", "under", "under slim"], ["pair", "pair slim"]], ring: [["", "wide", "wide slim"], ["wide inline", "wide slim", "wide inline slim"]] } as const;
/** Width of the pool over its height, per layout. Fixed, so seats never depend on the window. */
const POOL = { columns: 2.6, lanes: 1.8, ring: 1.05, round: 1 };

/** Where every seat of the crowd is, in px. */
function poolPlaces(box: Box, seats: number, ratio: number, reserve: number) {
  const h = Math.max(1, box.h - reserve), size = crowdSize(roomStep(seats), ratio);
  const c = Math.min(box.w / 2 / size.a, h / 2 / size.b, box.su * 2.6);
  return crowdSeats(seats, ratio).map(([x, y]): Placed => ({ x: box.w / 2 + x * c, y: h / 2 + y * c, size: c * CROWD_DOT }));
}

/** Layouts with the picture under the answer instead of beside it: one column, or two ("pair") for seven answers or more. */
const isUnder = (box: Box) => /under|pair/.test(box.step);
/** The strip that belongs to answer `i` in a layout of rows, in px. Heights match `.is-lanes` in system.css. */
function laneOf(box: Box, k: number, i: number) {
  if (!isUnder(box)) { const cell = box.h / k; return { x: 0, y: (i + 0.13) * cell, w: box.w, h: cell * 0.74 }; }
  const cols = /pair/.test(box.step) ? 2 : 1, rows = Math.ceil(k / cols), cell = (box.h - box.foot) / rows, w = (box.w - (cols - 1) * 3 * box.su) / cols, h = box.su * (/slim/.test(box.step) ? 0.7 : 1.5);
  return { x: Math.floor(i / rows) * (w + 3 * box.su), y: ((i % rows) + 1) * cell - box.su * 0.6 - h, w, h };
}
/** With the picture under the answers there is no empty side for a crowd, so people stand in line beside the caption. */
function queuePlaces(box: Box, seats: number) {
  const w = box.w * 0.46, h = box.su * 2, n = roomStep(seats), fit = columnFit(n, h, w, box.su * 1.6), x0 = box.w - Math.ceil(n / fit.per) * fit.pitch;
  return Array.from({ length: seats }, (_, i): Placed => ({ x: x0 + (Math.floor(i / fit.per) + 0.5) * fit.pitch, y: box.h - box.su * 2.8 + ((i % fit.per) - (fit.per - 1) / 2) * fit.pitch, size: fit.pitch * 0.82 }));
}

/**
 * The field: one set of dots for the pool and for the answers. On a live stage each dot is an element, so it can travel.
 * Elsewhere (editor, results, thumbnails) the same picture is one path per answer: a wall of thumbnails stays light.
 */
function DotField({ box, scene, unit, total, seats, layout, answers, highlight, live, reserve, crowd }: {
  box: Box | null; scene: Scene; unit: number; total: number; seats: number; layout: keyof typeof POOL; answers: readonly number[] | null;
  highlight?: number; live: boolean; reserve: number; crowd?: boolean;
}) {
  const cast = useRef<Cast | null>(null), lastBox = useRef<Box | null>(null), since = useRef(0);
  const ratio = POOL[layout];
  const before = cast.current;
  cast.current = arrange(before, scene, layout === "lanes" ? "y" : "x", ratio);
  if (before && before.kind !== cast.current.kind) since.current = performance.now();
  // A new window size places dots at once; if it happens while they are walking, they finish the walk.
  const resized = lastBox.current !== box && performance.now() - since.current > 1600; lastBox.current = box;
  const { dots, kind } = cast.current, k = Math.max(1, scene.kind === "answers" ? scene.dots.length : 1);
  const tallest = scene.kind === "answers" ? Math.max(1, ...scene.dots) : 0;

  const pool = useMemo(() => (box && kind === "neutral" ? (layout === "lanes" && isUnder(box) ? queuePlaces(box, Math.max(seats, dots.length, 1)) : poolPlaces(box, Math.max(seats, dots.length, 1), ratio, reserve)) : []), [box, kind, seats, dots.length, ratio, reserve]);
  const place = useMemo(() => {
    if (!box || kind === "neutral") return null;
    const lanes = layout === "lanes", cell = box.w / k, lane = laneOf(box, k, 0);
    const fit = lanes ? columnFit(answerCapacity(seats, k, tallest), lane.h, lane.w, box.su * 4) : columnFit(answerCapacity(seats, k, tallest), cell * 0.8, box.h, box.su * 4);
    const size = Math.min(fit.pitch * 0.82, box.su * 3.2);
    const at = lanes ? Array.from({ length: k }, (_, i) => laneOf(box, k, i)) : [];
    return (col: number, j: number): Placed => lanes
      ? { x: at[col].x + (Math.floor(j / fit.per) + 0.5) * fit.pitch, y: at[col].y + at[col].h / 2 + ((j % fit.per) - (fit.per - 1) / 2) * fit.pitch, size }
      : { x: col * cell + ((j % fit.per) + 0.5) * fit.pitch, y: box.h - (Math.floor(j / fit.per) + 0.5) * fit.pitch, size };
  }, [box, kind, layout, k, seats, tallest]);
  if (!box) return null;

  const part = (d: Dot) => { const n = d.col === null ? total - d.seat * unit : answers![d.col] - d.j * unit; return n >= unit ? 1 : n / unit; };
  // Somebody joins: the dot walks in from outside the crowd, on the side where its seat is.
  const from = (p: Placed) => { const x = p.x - box.w / 2, y = p.y - box.h / 2, r = Math.hypot(x, y) || 1, out = Math.max(box.w, box.h) * 0.62; return `${((x / r || 1) * out + box.w / 2 - 20).toFixed(0)}px ${((y / r) * out + box.h / 2 - 20).toFixed(0)}px`; };
  const at = (d: Dot) => (d.col === null ? pool[d.seat] : place!(d.col, d.j));

  if (!live) return <StillField box={box} dots={dots.map((d) => ({ ...at(d), col: d.col, fill: part(d) }))} rings={kind === "neutral" ? pool.slice(dots.length) : []} highlight={highlight} />;
  return (
    <div className={`bb-dotfield${resized ? " is-still" : ""}${cast.current.revealed ? " is-reveal" : ""}`}>
      {kind === "neutral" && pool.slice(dots.length).map((p, i) => <i key={`r${dots.length + i}`} className="is-seat" style={css({ width: `${p.size}px`, height: `${p.size}px`, translate: `${p.x - p.size / 2}px ${p.y - p.size / 2}px` })} />)}
      {dots.map((d) => {
        const p = at(d), f = part(d), size = 40; // drawn at 40px and scaled, so only transforms move
        return <i key={d.id} className={`${f < 1 ? "is-part" : ""}${d.fresh ? " is-fresh" : ""}${highlight !== undefined && d.col !== null && d.col !== highlight ? " is-dim" : ""}`}
          style={css({ "--x": `${(p.x - size / 2).toFixed(2)}px`, "--y": `${(p.y - size / 2).toFixed(2)}px`, "--s": +(p.size / size).toFixed(4), "--c": d.col === null ? (crowd && d.seat === 0 ? "var(--stage-accent)" : "var(--stage-ink)") : dataColor(d.col), "--f": `${Math.round(f * 100)}%`, ...(crowd && d.fresh ? { "--from": from(p) } : {}), "--col": d.col ?? 0, "--j": d.order })} />;
      })}
    </div>
  );
}

function StillField({ box, dots, rings, highlight }: { box: Box; dots: (Placed & { col: number | null; fill: number })[]; rings: Placed[]; highlight?: number }) {
  const r1 = (n: number) => n.toFixed(1), path = (l: Placed[]) => l.map((p) => `M${r1(p.x)} ${r1(p.y)}h0`).join("");
  const cols = [...new Set(dots.map((d) => d.col))];
  const pie = (p: Placed, f: number) => { const a = f * 2 * Math.PI, r = p.size / 2; return `M${r1(p.x)} ${r1(p.y)}v${-r1(r)}A${r1(r)} ${r1(r)} 0 ${f > 0.5 ? 1 : 0} 1 ${r1(p.x + r * Math.sin(a))} ${r1(p.y - r * Math.cos(a))}z`; };
  const size = dots[0]?.size ?? 0, line = Math.max(0.6, box.su * 0.14);
  return (
    <svg className="bb-dotfield" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
      {cols.map((c) => {
        const mine = dots.filter((d) => d.col === c), color = c === null ? "var(--stage-ink)" : dataColor(c);
        return <g key={c ?? "pool"} opacity={highlight !== undefined && c !== highlight ? 0.22 : 1}>
          <path d={path(mine.filter((d) => d.fill === 1))} stroke={color} strokeWidth={size} strokeLinecap="round" />
          {mine.filter((d) => d.fill < 1).map((d, i) => <g key={i}><path d={pie(d, d.fill)} fill={color} /><circle cx={d.x} cy={d.y} r={size / 2 - line / 2} fill="none" stroke={color} strokeWidth={line} /></g>)}
        </g>;
      })}
      {rings.length > 0 && <path d={rings.map((p) => { const r = p.size / 2 - line / 2; return `M${r1(p.x - r)} ${r1(p.y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${-r1(2 * r)} 0`; }).join("")} fill="none" stroke="var(--stage-ring)" strokeWidth={line} />}
    </svg>
  );
}

/**
 * Multiple choice and quiz answers.
 *
 * `results: null` means the split is not for this screen. The chart then receives the number of people and nothing else,
 * and draws the pool. Answers stay where they will be after the reveal, so the only thing that changes is the dots.
 */
export function ChoiceChart({ chart = "dots", answers, results, responded, joined = 0, multiple = false, numbers = "pct", highlight, verdict = false, live = false, note, text = EN_CHART }: {
  chart?: ChartKind; answers: readonly Answer[]; results: ChoiceResults | null; responded: number; joined?: number; multiple?: boolean; numbers?: "pct" | "count";
  highlight?: number; /** The answers are "correct" and "not correct", not options people picked: no letters, no answer colours. */ verdict?: boolean; live?: boolean; note?: string; text?: ChartText;
}) {
  const k = answers.length, labels = answers.map((a) => a.label);
  const layout = chart === "donut" ? "ring" : chart === "bars" || !fitsColumns(labels) ? "lanes" : "columns";
  const people = results ? results.people : responded, total = results ? results.counts.reduce((a, b) => a + b, 0) : 0;
  // The room's largest size so far sets how many people one dot stands for: somebody leaving never redraws the chart.
  const peak = useRef(0); peak.current = Math.max(peak.current, joined, responded, results?.people ?? 0);
  const room = peak.current, seen = Math.max(joined, people);
  const empty = !!results && total === 0, waiting = empty && live, pooled = !results || waiting;
  // With several answers allowed, dots are choices. Two per five answers is typical; the unit is set for half of them.
  // Seven answers or more stand in two columns, with a short strip each, so a dot stands for more people there.
  const cap = k > 6 && layout === "lanes" ? 80 : undefined, unit = pooled || !multiple ? unitFor(room, cap) : unitFor(room * Math.max(1, k / 2), cap);
  const counts = results && !pooled ? results.counts : null;
  const scene: Scene = counts && !empty && chart === "dots" ? { kind: "answers", dots: counts.map((c) => Math.ceil(c / unit)) } : { kind: "neutral", dots: pooled ? Math.ceil(people / unit) : 0 };
  const { root, field, box } = useChartFit([layout, pooled, labels.join("|"), counts?.join(), numbers, note], STEPS[layout][k > 6 ? 1 : 0]);
  const wasPooled = useRef(pooled), revealed = useRef(false);
  if (wasPooled.current !== pooled) { revealed.current = !pooled; wasPooled.current = pooled; }

  // Shares of people when people may choose several; otherwise shares of answers, which add up to exactly 100.
  const ofPeople = multiple && chart !== "donut";
  const shares = !counts ? [] : ofPeople ? counts.map((c) => (people ? Math.round((c / people) * 100) : 0)) : percents(counts);
  const basis = !counts || empty ? "" : !multiple ? text.shareOfPeople(people)
    : chart === "donut" ? text.shareOfChoices(total, people) : `${text.shareOfPeople(people)}.${total > people ? ` ${text.severalChoices(total)}` : ""}`;
  const base = !counts || empty ? null : multiple && chart === "donut" ? text.ofChoices(total, people) : text.ofPeople(people);
  const noun = multiple ? (chart === "donut" ? text.choices : text.people) : verdict ? text.people : text.votes;
  const main = (i: number): ReactNode => (numbers === "pct" ? <>{shares[i]}<small>%</small></> : fmt(counts![i], text.lang));
  const sub = (i: number): ReactNode => (numbers !== "pct" ? `${shares[i]}%` : !multiple || verdict ? noun(counts![i])
    : <><span className="bb-part">{chart === "donut" ? text.partOfChoices(counts![i], total) : text.partOfPeople(counts![i], people)}</span><span className="bb-part-short">{noun(counts![i])}</span></>); // two columns have room for the short form only
  const unitNote = unit > 1 && (pooled || chart === "dots") && !empty ? (pooled && box && isUnder(box) ? text.unitShort(unit) : text.unit(unit, multiple && !pooled ? "choices" : "people")) : "";

  return (
    <figure ref={root as any} className={`bb-choice is-${layout} is-${chart}${pooled ? " is-pool" : ""}${empty && !live ? " is-blank" : ""}${revealed.current ? " is-revealed" : ""}${k > 6 ? " is-dense" : ""}${ofPeople ? " is-multi" : ""}`} style={css({ "--k": k, "--half": Math.ceil(k / 2) })}>
      <div className="bb-choice-main">
        <div className="bb-choice-field" ref={field} aria-hidden="true">
          {(pooled || (chart === "dots" && !empty)) && <DotField box={box} scene={scene} unit={unit} total={people} seats={pooled ? Math.ceil(seen / unit) : Math.ceil((multiple ? room * Math.max(1, k / 2) : seen) / unit)} layout={layout} answers={counts} highlight={counts ? highlight : undefined} live={live} reserve={(box?.su ?? 0) * 6.2} />}
          {!pooled && empty && chart === "dots" && <BlankField box={box} k={k} layout={layout} />}
          {!pooled && chart === "donut" && <Ring counts={counts!} total={total} multiple={multiple} text={text} />}
        </div>
        <ol className="bb-key bb-fit" aria-hidden="true">
          {answers.map((a, i) => (
            <li key={i} className={counts && highlight !== undefined ? (i === highlight ? "is-correct" : "is-dim") : undefined} style={css({ "--c": verdict ? (i ? "var(--stage-ink2)" : "var(--stage-correct)") : dataColor(i) })}>
              <span className="bb-key-lab">{!verdict && <i className="bb-chip-letter">{LETTERS[i]}</i>}<span data-item={i} className={a.ghost ? "is-ghost" : undefined}>{a.label}</span></span>
              {chart === "bars" && !pooled && <span className="bb-key-track"><i style={css({ "--w": ofPeople ? (people ? counts![i] / people : 0) : total ? counts![i] / total : 0 })} /></span>}
              {counts && !empty ? <span className="bb-key-num"><b>{main(i)}</b><small>{sub(i)}{i === highlight && <em><Icon name="check" />{text.correct}</em>}</small></span>
                : <span className="bb-key-num is-kept"><small>{"\u00a0"}</small></span>}
            </li>
          ))}
        </ol>
        {pooled && <PoolCaption people={people} joined={seen} waiting={waiting} note={note ?? (waiting ? text.here(seen) : text.hidden)} text={text} />}
      </div>
      <figcaption className="bb-chart-meta"><span>{base && <><b>{base[0]}</b> {base[1]}{ofPeople && total > people && <>. {text.severalChoices(total)}</>}</>}</span><span>{unitNote}</span></figcaption>
      {counts && !empty && <ChoiceTable answers={labels} counts={counts} shares={shares} basis={basis} highlight={highlight} noun={multiple ? text.choices : text.votes} text={text} />}
    </figure>
  );
}

function PoolCaption({ people, joined, waiting, note, text }: { people: number; joined: number; waiting: boolean; note: string; text: ChartText }) {
  return (
    <p className="bb-pool-cap">
      {waiting ? <span className="bb-pool-wait">{text.waiting}</span> : <span><b>{fmt(people, text.lang)}</b> {joined > people ? text.ofAnswered(joined) : text.answeredOnly(people)}</span>}
      {note && <small>{note}</small>}
    </p>
  );
}

/** Before a deck is presented: places for answers, all alike, so an empty chart cannot be read as a result. */
function BlankField({ box, k, layout }: { box: Box | null; k: number; layout: "columns" | "lanes" | "ring" }) {
  if (!box) return null;
  const lanes = layout === "lanes", cell = box.w / k, lane = laneOf(box, k, 0), n = 12, fit = lanes ? columnFit(n, lane.h, lane.w * 0.6, box.su * 2.8) : columnFit(n, cell * 0.74, box.h * 0.6, box.su * 2.8), r = fit.pitch * 0.38;
  const at = (col: number, j: number) => (lanes ? [laneOf(box, k, col).x + (Math.floor(j / fit.per) + 0.5) * fit.pitch, laneOf(box, k, col).y + lane.h / 2 + ((j % fit.per) - (fit.per - 1) / 2) * fit.pitch] : [col * cell + ((j % fit.per) + 0.5) * fit.pitch, box.h - (Math.floor(j / fit.per) + 0.5) * fit.pitch]);
  return <svg className="bb-dotfield" width={box.w} height={box.h}>{Array.from({ length: k * n }, (_, i) => { const [x, y] = at(Math.floor(i / n), i % n); return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(1)} fill="none" stroke="var(--stage-ring)" strokeWidth={Math.max(0.6, box.su * 0.12)} />; })}</svg>;
}

/** Donut: each arc is the answer's share of everything in the ring, in answer order, with its letter where it fits. */
function Ring({ counts, total, multiple, text }: { counts: readonly number[]; total: number; multiple: boolean; text: ChartText }) {
  const R = 78, W = 34, C = 2 * Math.PI * R, parts = counts.filter((c) => c > 0).length;
  let from = 0;
  const arcs = counts.map((c, i) => { const f = total ? c / total : 0, a = { i, f, from }; from += f; return a; });
  const line = (multiple ? text.choices : text.people)(total).split(" ");
  return (
    <svg className="bb-ring" viewBox="0 0 200 200">
      <circle cx="100" cy="100" r={R} fill="none" stroke="var(--stage-soft)" strokeWidth={W} />
      <g transform="rotate(-90 100 100)">
        {arcs.map((a) => <circle key={a.i} className="bb-ring-arc" cx="100" cy="100" r={R} fill="none" stroke={dataColor(a.i)} strokeWidth={W} strokeDasharray={`${a.f * C} ${C}`} strokeDashoffset={-a.from * C} visibility={a.f ? undefined : "hidden"} />)}
        {parts > 1 && arcs.filter((a) => a.f > 0).map((a) => { const t = a.from * 2 * Math.PI, r0 = R - W / 2 - 1, r1 = R + W / 2 + 1; return <path key={a.i} d={`M${100 + r0 * Math.cos(t)} ${100 + r0 * Math.sin(t)}L${100 + r1 * Math.cos(t)} ${100 + r1 * Math.sin(t)}`} stroke="var(--stage-bg)" strokeWidth="1.6" />; })}
      </g>
      {arcs.filter((a) => a.f >= 0.045).map((a) => { const t = (a.from + a.f / 2) * 2 * Math.PI - Math.PI / 2; return <text key={a.i} x={100 + R * Math.cos(t)} y={100 + R * Math.sin(t)} className="bb-ring-letter">{LETTERS[a.i]}</text>; })}
      {total > 0 && <><text x="100" y="101" className="bb-ring-n">{line[0]}</text><text x="100" y="120" className="bb-ring-what">{line.slice(1).join(" ")}</text></>}
    </svg>
  );
}

function ChoiceTable({ answers, counts, shares, basis, highlight, noun, text }: { answers: string[]; counts: readonly number[]; shares: number[]; basis: string; highlight?: number; noun: (n: number) => string; text: ChartText }) {
  return (
    <table className="bb-vh">
      <caption>{text.table}. {basis}</caption>
      <thead><tr><th scope="col">{text.answer}</th><th scope="col">{text.count}</th><th scope="col">{text.share}</th></tr></thead>
      <tbody>{answers.map((l, i) => <tr key={i}><th scope="row">{LETTERS[i]}. {l}{i === highlight ? ` (${text.correct})` : ""}</th><td>{noun(counts[i])}</td><td>{shares[i]}%</td></tr>)}</tbody>
    </table>
  );
}

/**
 * The room as a crowd, in neutral ink. Three uses: people gathering (`answered` left out: every dot is a person here),
 * answers coming in while results are hidden, and a question nobody has answered yet (all rings).
 * It is given totals only, so it has nothing to reveal.
 */
export function CrowdField({ answered, joined, title, note, live = true, text = EN_CHART, children }: { answered?: number; joined: number; title?: string; note?: string; live?: boolean; text?: ChartText; children?: ReactNode }) {
  const gathering = answered === undefined, peak = useRef(0); peak.current = Math.max(peak.current, joined, answered ?? 0);
  const unit = unitFor(peak.current), n = gathering ? joined : answered, seen = Math.max(joined, n);
  const { root, field, box } = useChartFit([title, note, unit]);
  const said = title ?? (gathering ? "" : answered === 0 ? text.waiting : "");
  return (
    <figure ref={root as any} className="bb-crowd">
      <div className="bb-crowd-field" ref={field} aria-hidden="true">
        <DotField box={box} scene={{ kind: "neutral", dots: Math.ceil(n / unit) }} unit={unit} total={n} seats={Math.ceil(seen / unit)} layout="columns" answers={null} live={live} reserve={0} crowd={gathering} />
      </div>
      <div className="bb-crowd-cap">
        {children}
        {said ? <p className="bb-pool-wait">{said}</p> : !gathering && <p><b>{fmt(n, text.lang)}</b> {seen > n ? text.ofAnswered(seen) : text.answeredOnly(n)}</p>}
        {note && <p className="bb-crowd-note">{note}</p>}
      </div>
      <p className="bb-chart-meta"><span /><span>{unit > 1 ? text.unit(unit, "people") : ""}</span></p>
    </figure>
  );
}

/**
 * The opening of a session: one dot for each person who joined, the first one in cobalt. People walk in from outside and
 * take the next free seat, so the crowd grows at its edge and nobody already there is moved, except when the room
 * outgrows the circle. It moves only when somebody joins. Like every crowd it receives a number and nothing else.
 */
export function GatheringCrowd({ joined, empty, live = true, text = EN_CHART }: { joined: number; /** While nobody is here. */ empty: string; live?: boolean; text?: ChartText }) {
  const peak = useRef(0); peak.current = Math.max(peak.current, joined);
  const unit = unitFor(peak.current), { root, field, box } = useChartFit([unit]);
  return (
    <figure ref={root as any} className="bb-gather">
      <div className="bb-crowd-field" ref={field} aria-hidden="true">
        <DotField box={box} scene={{ kind: "neutral", dots: Math.ceil(joined / unit) }} unit={unit} total={joined} seats={Math.ceil(joined / unit)} layout="round" answers={null} live={live} reserve={0} crowd />
      </div>
      <figcaption>{joined ? <p><b>{fmt(joined, text.lang)}</b> {text.areHere(joined)}</p> : <p className="bb-pool-wait">{empty}</p>}{unit > 1 && <small>{text.unitShort(unit)}</small>}</figcaption>
    </figure>
  );
}
