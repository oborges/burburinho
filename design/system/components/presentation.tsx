// Presentation: the stage, slide thumbnails, join code and QR, presenter console pieces.
import { useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import QRCodeLib from "qrcode";
import { Symbol, Wordmark } from "./brand.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { formatCode } from "./controls.tsx";
import type { legacyTheme, stage } from "../tokens/tokens.ts";
export { formatCode };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export type StageId = keyof typeof stage;
/** Saved presentations use these ids. They resolve to the same stages and must keep working. */
export type LegacyStageId = keyof typeof legacyTheme;

/**
 * A presentation surface, and the only element that sets a stage theme. It is one size container: everything inside
 * sizes in cqw/cqh of the Stage, so the same slide renders as a 120px thumbnail, the editor canvas, the presenter
 * preview and a 4K projector. Never nest a Stage in a Stage.
 *
 * `fit="slide"` (default) is a 16:9 slide as wide as its parent. The Stage owns that ratio; do not set it outside.
 * `fit="fill"` covers its parent whatever the ratio (the projector window), so there are no letterbox bars; type is
 * then capped by height as well as width.
 */
export function Stage({ theme = "paper", fit = "slide", children, label, className }: { theme?: StageId | LegacyStageId; fit?: "slide" | "fill"; children: ReactNode; label?: string; className?: string }) {
  return (
    <div className={cx("bb-stage", fit === "fill" && "is-fill", className)} data-stage={theme} role={label ? "img" : undefined} aria-label={label}>
      <div className="bb-stage-inner">{children}</div>
    </div>
  );
}

/**
 * The slide question. The size steps down with its length: up to 70 characters at the full projector size, then
 * smaller steps. On its own it is placed on the slide and, past 160 characters, clamped to four lines (the full text
 * stays in the Stage label). With `flow` it takes its place in a column layout instead and is never clamped: the body
 * below gives up height. `size="title"` is for slides whose heading is the content. `placeholder` marks example text.
 */
export function StageQuestion({ children, as: Tag = "p", flow, size = "question", placeholder }:
  { children: string; as?: "p" | "h1" | "h2"; flow?: boolean; size?: "question" | "title"; placeholder?: boolean }) {
  const n = children.length;
  return <Tag className={cx("bb-stage-q", flow && "is-flow", size === "title" && "is-title", placeholder && "is-placeholder", n > 160 ? "is-longest" : n > 110 ? "is-longer" : n > 70 && "is-long")}>{children}</Tag>;
}

/** Time left on a quiz question: a ring that empties and the number of seconds. Placed by the stage, top right. */
export function StageClock({ left, total, label }: { left: number; total: number; label: string }) {
  const C = 2 * Math.PI * 17;
  return (
    <div className={cx("bb-stageclock", left <= 5 && "is-low", left > 99 && "is-long")} role="timer" aria-label={label}>
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" /><circle className="is-run" cx="20" cy="20" r="17" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, left / Math.max(1, total)))} /></svg>
      <b aria-hidden="true">{left}</b>
    </div>
  );
}

/** Chooses a stage theme by its colours. The name of each is its label and tooltip; print the chosen one beside it. */
export function ThemePicker<V extends StageId | LegacyStageId>({ label, value, options, onChange }: { label: string; value: V; options: readonly (readonly [V, string])[]; onChange: (v: V) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const next = options[(options.findIndex(([v]) => v === value) + d + options.length) % options.length][0];
    onChange(next); requestAnimationFrame(() => group.current?.querySelector<HTMLElement>(`[data-stage="${next}"]`)?.focus());
  };
  return (
    <div ref={group} className="bb-themes" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map(([v, name]) => <button key={v} type="button" role="radio" data-stage={v} aria-label={name} title={name} aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>
        <b aria-hidden="true">Aa</b><span aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} style={{ background: `var(--stage-data-${n})` }} />)}</span></button>)}
    </div>
  );
}

/** Slide thumbnail for rails, cards and the console strip. Renders the real slide, never an icon. */
export function SlideThumbnail({ index, children, current, live, label, kind, kindIcon, flag, tabIndex, onSelect, theme, liveLabel = "Live", onScreenLabel = "on screen now" }:
  { index: number; children: ReactNode; current?: boolean; live?: boolean; label: string; kind?: string; kindIcon?: IconName; /** A problem the author should look at, in words: "needs a look". */ flag?: string; /** In a long list that arrow keys move through: 0 for the current slide, -1 for the rest. */ tabIndex?: number; onSelect?: () => void; theme?: StageId | LegacyStageId; liveLabel?: string; onScreenLabel?: string }) {
  return (
    <button type="button" className={cx("bb-thumb", current && "is-current")} aria-current={current ? "true" : undefined} tabIndex={tabIndex} onClick={onSelect}
      aria-label={`${index + 1}. ${label}${kind ? `, ${kind}` : ""}${live ? `, ${onScreenLabel}` : ""}${flag ? `, ${flag}` : ""}`}>
      <span className="bb-thumb-n" aria-hidden="true">{index + 1}</span>
      <span className="bb-thumb-frame" aria-hidden="true"><Stage theme={theme}>{children}</Stage>{live && <span className="bb-thumb-live">{liveLabel}</span>}{flag && <span className="bb-thumb-flag"><Icon name="alert" size={13} /></span>}</span>
      {kind && <span className="bb-thumb-kind" aria-hidden="true">{kindIcon && <Icon name={kindIcon} size={13} />}<span>{kind}</span></span>}
    </button>
  );
}

// ---------------------------------------------------------------- join


/** The join code, set for reading across a room. Screen readers hear it digit by digit. */
export function JoinCode({ code, size = "m" }: { code: string; size?: "s" | "m" | "l" | "stage" }) {
  return <span className={`bb-joincode bb-joincode-${size}`} aria-label={code.replace(/\D/g, "").split("").join(" ")}>{formatCode(code)}</span>;
}

/**
 * QR code drawn as one SVG path. Always dark modules on a light tile with a 4-module quiet zone,
 * whatever the stage theme, because phone cameras need that contrast.
 */
export function QRCode({ value, size = 160, label }: { value: string; size?: number; label: string }) {
  const { n, d } = useMemo(() => {
    const qr = QRCodeLib.create(value, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { n, d };
  }, [value]);
  return (
    <svg className="bb-qr" width={size} height={size} viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={n + 8} height={n + 8} fill="#FCFBF8" rx="2" />
      <path d={d} fill="#15171F" />
    </svg>
  );
}

/** An address may break after a dot or a slash, never inside a word. */
const Host = ({ children }: { children: string }) => <b>{children.split(/(?<=[./])/).map((x, i) => <span key={i}>{x}<wbr /></span>)}</b>;

/**
 * How people join. The address and the code are always in text next to the QR code.
 * - `corner`: beside a slide while people answer. One narrow column: at most 12% of the stage, checked by check-join.ts.
 * - `opening`: the large one under the title while people gather.
 * - `large`: covers the stage for a moment (J), for people who arrive late or sit far away. `children` says how many are here.
 * - `inline`: the share dialog.
 */
export function JoinCard({ host, code, url, variant = "corner", labels = { join: "Join at", qr: "QR code to join" }, children }:
  { host: string; code: string; url: string; variant?: "corner" | "opening" | "large" | "inline"; labels?: { join: string; qr: string }; children?: ReactNode }) {
  return (
    <div className={`bb-join bb-join-${variant}${host.length > 22 ? " is-longhost" : ""}`}>
      <span className="bb-join-qr"><QRCode value={url} size={variant === "inline" ? 132 : 200} label={`${labels.qr} ${host}`} /></span>
      <span className="bb-join-text">
        <small>{labels.join} <Host>{host}</Host></small>
        <JoinCode code={code} size={variant === "inline" ? "l" : variant === "corner" ? "m" : "stage"} />
        {children}
      </span>
    </div>
  );
}

/** The line under every slide: the address and code on the left; on the right who is here, or how many answered. */
export function StageFooter({ host, code, codeLabel = "code", responses, people, closed, of = "of" }:
  { host: string; code: string; codeLabel?: string; responses?: { n: number; total: number }; /** On slides nobody answers. */ people?: string; /** Said when answers are closed. */ closed?: string; of?: string }) {
  return (
    <div className="bb-stage-foot">
      <span className="bb-stage-join"><Symbol tone="mono" size={24} optical={false} /> {host} <span>{codeLabel} <b>{formatCode(code)}</b></span></span>
      <span className="bb-stage-count">
        {closed && <strong className="bb-stage-closed"><Icon name="lock" />{closed}</strong>}
        {responses ? <><b>{responses.n.toLocaleString(document.documentElement.lang || undefined)}</b> {of} {responses.total.toLocaleString(document.documentElement.lang || undefined)}
          <span className="bb-stage-meter" aria-hidden="true"><i style={{ width: `${(responses.n / Math.max(1, responses.total)) * 100}%` }} /></span></> : people}
      </span>
    </div>
  );
}

/**
 * The opening of a session: the title, how to join, and the crowd gathering. A screen of its own, never a slide: a text
 * slide does not turn into it. `crowd` is a `GatheringCrowd`.
 */
export function Opening({ title, join, crowd }: { title: string; join: ReactNode; crowd: ReactNode }) {
  const n = title.length;
  return (
    <div className="bb-opening">
      <h1 className={cx(n > 110 ? "is-longest" : n > 70 ? "is-longer" : n > 36 && "is-long")}>{title}</h1>
      {join}
      {crowd}
    </div>
  );
}

/** Takes the place of the join details when a session ends: the thanks, and who it came from. */
export const Closing = ({ children }: { children: ReactNode }) => <div className="bb-closing"><p>{children}</p><Wordmark /></div>;

// ---------------------------------------------------------------- console

/** Live state of the session, for the console bar and the workspace strip. */
export function LiveStatus({ state, labels = { live: "Live", reconnecting: "Reconnecting", offline: "Offline", ended: "Ended", idle: "Not started" } }:
  { state: "live" | "reconnecting" | "offline" | "ended" | "idle"; labels?: Record<"live" | "reconnecting" | "offline" | "ended" | "idle", string> }) {
  return <span className={`bb-livestatus is-${state}`} role="status"><i aria-hidden="true" />{labels[state]}</span>;
}

export function SessionClock({ ms, label }: { ms: number; label: string }) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const t = `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(sec).padStart(2, "0")}`;
  return <span className="bb-clock" role="timer" aria-label={`${label} ${t}`}><Icon name="timer" />{t}</span>;
}

/** Console numbers. Use a <dl> so each value keeps its label for screen readers. */
export function ConsoleStats({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode; tone?: "live" | "warning" }[] }) {
  return (
    <dl className="bb-stats">
      {items.map((it) => <div key={it.label} className={it.tone ? `is-${it.tone}` : undefined}><dt>{it.label}</dt><dd>{it.value}{it.sub && <small>{it.sub}</small>}</dd></div>)}
    </dl>
  );
}

/** Speaker notes. Private: rendered on the presenter console only, never inside a Stage. */
export function SpeakerNotes({ children, title = "Speaker notes", privacy }: { children: ReactNode; title?: string; privacy?: string }) {
  return (
    <section className="bb-notes" aria-label={title}>
      <h3>{title}{privacy && <small><Icon name="lock" size={13} />{privacy}</small>}</h3>
      <div className="bb-notes-body">{children}</div>
    </section>
  );
}
