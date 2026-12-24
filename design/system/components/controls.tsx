// Controls: buttons, fields, selection controls, small labels.
// Every control is a native element first (button, input, select). ARIA only adds what HTML lacks.
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "./icons.tsx";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------------------------------------------------------- buttons

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "s" | "m" | "l" | "touch";

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; iconAfter?: IconName;
  /** Shows progress and blocks repeat presses; the label stays so the button keeps its width and name. */
  loading?: boolean; kbd?: string; full?: boolean; children?: ReactNode;
};

export function Button({ variant = "secondary", size = "m", icon, iconAfter, loading, kbd, full, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} disabled={disabled} aria-busy={loading || undefined} aria-disabled={loading || undefined}
      onClick={loading ? undefined : rest.onClick}
      className={cx("bb-btn", `bb-btn-${variant}`, `bb-btn-${size}`, full && "bb-btn-full", loading && "is-loading", className)}>
      {loading ? <LoadingDots size="s" /> : icon && <Icon name={icon} size={size === "touch" || size === "l" ? 18 : 16} />}
      {children && <span className="bb-btn-label">{children}</span>}
      {iconAfter && <Icon name={iconAfter} />}
      {kbd && <Kbd tone={variant === "primary" ? "on-accent" : undefined}>{kbd}</Kbd>}
    </button>
  );
}

/** Icon-only button. `label` is required: it is the accessible name and the tooltip. */
export function IconButton({ icon, label, variant = "ghost", size = "m", pressed, className, ...rest }:
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { icon: IconName; label: string; variant?: ButtonVariant; size?: "s" | "m" | "l"; pressed?: boolean }) {
  return (
    <button type="button" {...rest} aria-label={label} title={label} aria-pressed={pressed}
      className={cx("bb-iconbtn", `bb-btn-${variant}`, `bb-iconbtn-${size}`, className)}>
      <Icon name={icon} size={size === "l" ? 20 : 16} />
    </button>
  );
}

export function Kbd({ children, tone }: { children: ReactNode; tone?: "on-accent" | "on-dark" }) {
  return <kbd className={cx("bb-kbd", tone && `bb-kbd-${tone}`)}>{children}</kbd>;
}

export function LoadingDots({ size = "m", label }: { size?: "s" | "m" | "l"; label?: string }) {
  return (
    <span className={`bb-loading bb-loading-${size}`} role={label ? "status" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <i /><i /><i />
    </span>
  );
}

// ---------------------------------------------------------------- fields

type FieldChrome = { label: string; hint?: ReactNode; error?: string; /** true, or the translated word for "optional". */
  optional?: boolean | string; hideLabel?: boolean; counter?: { value: number; max: number } };

function FieldShell({ id, label, hint, error, optional, hideLabel, counter, children }: FieldChrome & { id: string; children: ReactNode }) {
  return (
    <div className={cx("bb-field", error && "is-invalid")}>
      <div className={cx("bb-field-top", hideLabel && "bb-vh")}>
        <label htmlFor={id} className="bb-field-label">{label}{optional && <span className="bb-field-opt"> ({typeof optional === "string" ? optional : "optional"})</span>}</label>
        {counter && <span className="bb-field-count" aria-hidden="true">{counter.value} / {counter.max}</span>}
      </div>
      {children}
      {error ? <p className="bb-field-error" id={`${id}-msg`}><Icon name="alert" size={14} />{error}</p>
        : hint ? <p className="bb-field-hint" id={`${id}-msg`}>{hint}</p> : null}
    </div>
  );
}

export function TextField({ label, hint, error, optional, hideLabel, counter, icon, className, ...input }:
  FieldChrome & Omit<InputHTMLAttributes<HTMLInputElement>, "children"> & { icon?: IconName }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} hideLabel={hideLabel} counter={counter}>
      <span className={cx("bb-input-wrap", icon && "has-icon")}>
        {icon && <Icon name={icon} />}
        <input id={id} className={cx("bb-input", className)} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...input} />
      </span>
    </FieldShell>
  );
}

export function TextArea({ label, hint, error, optional, hideLabel, counter, className, ...area }: FieldChrome & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} hideLabel={hideLabel} counter={counter}>
      <textarea id={id} className={cx("bb-input bb-textarea", className)} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...area} />
    </FieldShell>
  );
}

export const formatCode = (code: string) => code.replace(/\D/g, "").replace(/^(\d{4})(\d{4})$/, "$1 $2");

/** The 8-digit join code. Accepts spaces and pasted text; shows "4821 7305". */
export function CodeInput({ value, onChange, error, label = "Code", hint, autoFocus }: { autoFocus?: boolean; value: string; onChange: (digits: string) => void; error?: string; label?: string; hint?: ReactNode }) {
  const id = useId();
  const digits = value.replace(/\D/g, "").slice(0, 8);
  const shown = digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input id={id} autoFocus={autoFocus} className="bb-input bb-code-input" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="0000 0000"
        value={shown} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
        aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} />
    </FieldShell>
  );
}

export function SearchField({ label, shortcut, ...input }: { label: string; shortcut?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <span className="bb-search">
      <Icon name="search" />
      <input type="search" className="bb-input" aria-label={label} placeholder={label} {...input} />
      {shortcut && <Kbd>{shortcut}</Kbd>}
    </span>
  );
}

export function Select({ label, hideLabel, options, className, ...select }: { label: string; hideLabel?: boolean; options: [string, string][] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <span className={cx("bb-select", className)}>
      <label htmlFor={id} className={hideLabel ? "bb-vh" : "bb-select-label"}>{label}</label>
      <span className="bb-select-box">
        <select id={id} {...select}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <Icon name="chev" size={14} />
      </span>
    </span>
  );
}

/**
 * A choice inside a sentence: the current phrase, underlined in cobalt, opens the native list. For settings that also
 * exist as a normal control elsewhere; never the only way to change something (DESIGN.md §7).
 */
export function InlineSelect({ label, options, ...select }: { label: string; options: [string, string][] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const now = options.find(([v]) => v === select.value)?.[1] ?? "";
  return (
    <span className="bb-inline">
      <span className="bb-inline-size" aria-hidden="true">{now}</span>
      <select aria-label={label} {...select}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <Icon name="chev" size={12} />
    </span>
  );
}

/** A number the author types. The change is handed over on Enter, on leaving the field and shortly after the last key, so half-typed numbers never act. */
export function NumberInput({ value, onCommit, inline, label, ...input }: { value: string; onCommit: (v: string) => void; inline?: boolean; label?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
  const [draft, setDraft] = useState<string | null>(null), last = useRef(onCommit); last.current = onCommit;
  useEffect(() => { if (draft === null) return; const id = setTimeout(() => last.current(draft), 900); return () => clearTimeout(id); }, [draft]);
  const done = () => { if (draft === null) return; if (draft !== value) onCommit(draft); setDraft(null); };
  const field = <input type="number" inputMode="decimal" aria-label={label} {...input} className={inline ? undefined : cx("bb-input", input.className)} value={draft ?? value}
    onChange={(e) => setDraft(e.target.value)} onBlur={(e) => { done(); input.onBlur?.(e); }} onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") setDraft(null); input.onKeyDown?.(e); }} />;
  return inline ? <span className="bb-inline is-number"><span className="bb-inline-size" aria-hidden="true">{draft ?? value}</span>{field}</span> : field;
}

// ---------------------------------------------------------------- selection controls

export function Checkbox({ label, description, ...input }: { label: ReactNode; description?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const id = useId();
  return (
    <label className="bb-check" htmlFor={id}>
      <input id={id} type="checkbox" {...input} aria-describedby={description ? `${id}-d` : undefined} />
      <span className="bb-check-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.4l3 3 6-6.4" /></svg></span>
      <span className="bb-check-text"><span>{label}</span>{description && <small id={`${id}-d`}>{description}</small>}</span>
    </label>
  );
}

export function RadioGroup<V extends string>({ label, value, onChange, options, hideLabel }:
  { label: string; value: V; onChange: (v: V) => void; options: { value: V; label: ReactNode; description?: ReactNode; disabled?: boolean }[]; hideLabel?: boolean }) {
  const name = useId();
  return (
    <fieldset className="bb-radios">
      <legend className={hideLabel ? "bb-vh" : "bb-field-label"}>{label}</legend>
      {options.map((o) => (
        <label key={o.value} className="bb-check bb-radio">
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span className="bb-check-box" aria-hidden="true"><i /></span>
          <span className="bb-check-text"><span>{o.label}</span>{o.description && <small>{o.description}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Switch({ label, checked, onChange, description, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="bb-switch-row">
      <span className="bb-check-text"><span id={`${id}-l`}>{label}</span>{description && <small id={`${id}-d`}>{description}</small>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-l`} aria-describedby={description ? `${id}-d` : undefined}
        disabled={disabled} className="bb-switch" onClick={() => onChange(!checked)}><i /></button>
    </div>
  );
}

/** Segmented control: a radiogroup with arrow-key movement. Use for 2–4 short, mutually exclusive options. */
export function Segmented<V extends string>({ label, value, onChange, options, size = "m" }:
  { label: string; value: V; onChange: (v: V) => void; options: [V, ReactNode][]; size?: "s" | "m" }) {
  const group = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const i = options.findIndex(([v]) => v === value);
    const next = options[(i + dir + options.length) % options.length][0];
    onChange(next);
    requestAnimationFrame(() => group.current?.querySelector<HTMLButtonElement>(`[data-v="${next}"]`)?.focus());
  };
  return (
    <div ref={group} role="radiogroup" aria-label={label} className={`bb-seg bb-seg-${size}`} onKeyDown={onKey}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" data-v={v} aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- small labels

export type Tone = "neutral" | "accent" | "live" | "success" | "warning" | "danger";
export function Badge({ tone = "neutral", children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return <span className={`bb-badge bb-badge-${tone}`}>{dot && <i aria-hidden="true" />}{children}</span>;
}


/** A removable chip, e.g. a submitted word on the phone. */
export function Chip({ children, onRemove, removeLabel }: { children: ReactNode; onRemove?: () => void; removeLabel?: string }) {
  return (
    <span className="bb-chip">{children}
      {onRemove && <button type="button" onClick={onRemove} aria-label={removeLabel ?? "Remove"}><Icon name="x" size={12} /></button>}
    </span>
  );
}
