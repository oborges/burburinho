// Audience phone components. Full-width rows, big targets, one decision per screen.
// Rules: the confirmation never shows how answers split; no screen claims more privacy than the server provides.
import { memo, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { Button } from "./controls.tsx";
import { Symbol } from "./brand.tsx";
import { CROWD_DOT, crowdSeats, crowdSize, roomStep, unitFor } from "./dots.ts";

const LETTERS = "ABCDEFGHIJ"; // production allows up to 10 answers; colours repeat after 6, letters never do

/**
 * Answer options. `single` renders round radios that fill with solid cobalt; `multiple` renders square
 * checkboxes with a tick on a light fill, so the two modes are never confused. At the limit, extra taps
 * are refused and the counter nudges.
 */
export function AnswerOptions({ mode, labels, value, onChange, max = 2, label, disabled, lockedLabel, counter, tapOnly }:
  { mode: "single" | "multiple"; labels: string[]; value: number[]; onChange: (v: number[]) => void; max?: number; label: string; disabled?: boolean; lockedLabel?: string; /** Choosing is final (a quiz): arrow keys move without choosing. */ tapOnly?: boolean;
    counter?: (n: number, max: number) => string }) {
  const [nudge, setNudge] = useState(0);
  const multi = mode === "multiple";
  const toggle = (i: number) => {
    if (disabled) return;
    if (!multi) return onChange([i]);
    if (value.includes(i)) return onChange(value.filter((x) => x !== i));
    if (value.length >= max) return setNudge((n) => n + 1);
    onChange([...value, i]);
  };
  const countId = useId();
  // Radios: one tab stop, arrows move and choose (ARIA radio group). Checkboxes: each is a tab stop; arrows only move.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + labels.length) % labels.length;
    ((e.currentTarget.parentElement?.children[next]) as HTMLElement | undefined)?.focus();
    if (!multi && !disabled && !tapOnly) onChange([next]);
  };
  const tabStop = multi ? -1 : (value[0] ?? 0);
  return (
    <div className="bb-answers-wrap">
      {multi && counter && (
        <p className="bb-answers-count" id={countId} aria-live="polite"><span key={`${value.length}-${nudge}`} className={nudge && value.length >= max ? "is-nudge" : undefined}>{counter(value.length, max)}</span></p>
      )}
      <div className={`bb-answers${multi ? " is-multiple" : ""}`} role={multi ? "group" : "radiogroup"} aria-label={label} aria-describedby={multi && counter ? countId : undefined} aria-disabled={disabled || undefined}>
        {labels.map((l, i) => {
          const on = value.includes(i);
          return (
            <button key={i} type="button" role={multi ? "checkbox" : "radio"} aria-checked={on} className={on ? "is-on" : undefined}
              tabIndex={multi || tapOnly || i === tabStop ? 0 : -1} onKeyDown={(e) => onKey(e, i)}
              onClick={() => toggle(i)} disabled={disabled && !on} aria-disabled={disabled || undefined}>
              <span className="bb-slot" aria-hidden="true">{multi ? <svg viewBox="0 0 16 16"><path d="M3.5 8.4l3 3 6-6.4" /></svg> : <i />}</span>
              <span className="bb-answer-letter" aria-hidden="true">{LETTERS[i]}</span>
              <span className="bb-answer-label">{l}</span>
              {disabled && on && lockedLabel && <span className="bb-answer-lock"><Icon name="lock" size={14} />{lockedLabel}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The whole phone. It carries the presentation's stage theme, and system.css maps the interface colours onto it, so every
 * control works on Paper, Night and the other stages without knowing. `quiet` on the join page: no theme, no header.
 */
export function PhoneShell({ theme, title, at, banner, children }: { theme?: string; title?: string; /** "2 / 9" */ at?: ReactNode; banner?: ReactNode; children: ReactNode }) {
  return (
    <div className="bb-root bb-phone" data-stage={theme ?? "paper"}>
      {title !== undefined && <header className="bb-phone-top"><Symbol size={20} /><span className="bb-phone-title">{title}</span>{at && <span className="bb-phone-at">{at}</span>}</header>}
      {banner}
      <main className="bb-phone-main">{children}</main>
    </div>
  );
}

/** Bottom bar: a sense of the room, then the one action. It stays in reach of the thumb while long questions scroll. */
export function SubmitBar({ room, action, disabled, onSubmit, sending, note }: { room?: ReactNode; action: string; disabled?: boolean; onSubmit?: () => void; sending?: boolean; /** Why it cannot be sent, or what is happening. */ note?: ReactNode }) {
  return (
    <div className="bb-submit">
      {note ?? room}
      <Button variant="primary" size="touch" full disabled={disabled} loading={sending} type={onSubmit ? "button" : "submit"} onClick={onSubmit}>{action}</Button>
    </div>
  );
}

/**
 * The room as it stands on the projector: the same seats, one dot for each person (or for a few, in a large room), with
 * this phone's owner ringed in the accent. `answered` fills that many seats and leaves the others open. It receives
 * totals and a seat, so it cannot show how answers split or where anyone else is.
 */
export const PhoneCrowd = memo(function PhoneCrowd({ people, answered, seat = 0 }: { people: number; answered?: number; /** Whose arrival this phone was: 0 is the first. */ seat?: number }) {
  const unit = unitFor(Math.max(people, answered ?? 0)), dots = Math.max(1, Math.ceil(Math.max(people, answered ?? 0) / unit)), filled = answered === undefined ? dots : Math.ceil(answered / unit);
  const seats = useMemo(() => crowdSeats(dots, 1), [dots]), half = Math.max(5.2, crowdSize(Math.min(roomStep(dots), dots * 1.5), 1).a), r = CROWD_DOT / 2.15;
  const you = Math.max(0, Math.min(Math.floor(seat / unit), filled - 1));
  return (
    <svg className="bb-phone-crowd" viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} aria-hidden="true">
      {seats.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i < filled ? r : r * 0.8} className={i === you ? "is-you" : i < filled ? undefined : "is-open"} />)}
      <circle cx={seats[you][0]} cy={seats[you][1]} r={r * 1.75} className="bb-phone-ring" />
    </svg>
  );
});

/**
 * After the server confirmed an answer: what was sent, and the crowd of people who answered with this person in it. It
 * shows how many answered, never how the answers split, and never anyone else's choice.
 */
export function ConfirmationCrowd({ answered, joined, seat, title, said, saidLabel, note, you, children }:
  { answered: number; joined: number; seat?: number; title: string; /** What the person sent, in their words. */ said?: readonly string[] | null; saidLabel?: string; note: ReactNode; you: string; children?: ReactNode }) {
  return (
    <section className="bb-confirm">
      <span className="bb-confirm-drop" aria-hidden="true" />
      <h1 tabIndex={-1}>{title}</h1>
      {!!said?.length && <div className="bb-confirm-said">{saidLabel && <p>{saidLabel}</p>}<ul>{said.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      {children}
      <PhoneCrowd people={joined} answered={answered} seat={seat} />
      <p className="bb-phone-note">{note} <span className="bb-phone-you"><i aria-hidden="true" />{you}</span></p>
    </section>
  );
}

/** Quiz time left. Colour shifts to warning in the last five seconds; the number is always printed. */
export function QuizTimer({ left, total, label, unit, aside }: { left: number; total: number; label: (s: number) => string; /** After the number: "seconds left". */ unit?: string; aside?: ReactNode }) {
  return (
    <div className={`bb-qtimer${left <= 5 ? " is-low" : ""}`}>
      <span className="bb-qtimer-bar" aria-hidden="true"><i style={{ width: `${(left / total) * 100}%` }} /></span>
      <span className="bb-vh" role="timer">{label(left)}</span><b aria-hidden="true">{left}</b>{unit && <span aria-hidden="true">{unit}</span>}
      {aside && <span className="bb-qtimer-aside">{aside}</span>}
    </div>
  );
}

/**
 * Connection state on the phone. `reconnecting`: the answer is kept on this phone and resent with the same id.
 * `offline`: the network is gone. `restored`: shown briefly after a reconnect.
 */
export function ConnectionBanner({ state, title, body, retry, onRetry }:
  { state: "reconnecting" | "offline" | "restored"; title: string; body?: ReactNode; retry?: string; onRetry?: () => void }) {
  return (
    <div className={`bb-conn is-${state}`} role={state === "restored" ? "status" : "alert"}>
      <p className="bb-conn-title">{state === "reconnecting" ? <span className="bb-loading bb-loading-s" aria-hidden="true"><i /><i /><i /></span> : <Icon name={state === "offline" ? "offline" : "check"} />}{title}</p>
      {body && <p className="bb-conn-body">{body}</p>}
      {retry && onRetry && state !== "restored" && <button type="button" className="bb-conn-retry" onClick={onRetry}><Icon name="refresh" size={14} />{retry}</button>}
    </div>
  );
}
