// Shared app components for Concept D: icons, command palette, menu, segmented control, toggle.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LANG } from "./content.ts";

const P: Record<string, string> = {
  search: "M7 12.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11Zm4-1.5 3.5 3.5",
  plus: "M8 2.5v11M2.5 8h11",
  chev: "M4 6l4 4 4-4",
  grid: "M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z",
  list: "M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  play: "M5 3.2v9.6L12.8 8z",
  edit: "M10.5 2.5l3 3L6 13H3v-3z",
  copy: "M5.5 5.5h8v8h-8zM2.5 10.5v-8h8",
  link: "M6.8 9.2a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.6.6M9.2 6.8a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.6-.6",
  trash: "M2.5 4.5h11M6 4.5V2.8h4v1.7M4 4.5l.7 9h6.6l.7-9",
  chart: "M3 13.5V8M8 13.5V3M13 13.5V6",
  back: "M10 3 5 8l5 5",
  left: "M10 3 5 8l5 5",
  right: "M6 3l5 5-5 5",
  up: "M3 10l5-5 5 5",
  down: "M3 6l5 5 5-5",
  phone: "M5 1.8h6a1 1 0 0 1 1 1v10.4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V2.8a1 1 0 0 1 1-1zM7 12h2",
  rail: "M2.5 2.5h11v11h-11zM6 2.5v11",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  eyeoff: "M2 2l12 12M6.6 6.6a2 2 0 0 0 2.8 2.8M4.2 4.6C2.5 5.8 1.5 8 1.5 8S4 12.5 8 12.5c1.3 0 2.5-.4 3.5-1M7 3.6c.3 0 .7-.1 1-.1 4 0 6.5 4.5 6.5 4.5s-.6 1.1-1.7 2.3",
  stop: "M4 4h8v8H4z",
  timer: "M8 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8 5.5V8.5l2 1.3M6.5 1.5h3",
  people: "M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1.5 13.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M11 3a2.2 2.2 0 0 1 0 4.3M12.5 9.7c1.3.5 2 1.8 2 3.8",
  check: "M3 8.5l3 3 7-7",
  x: "M4 4l8 8M12 4l-8 8",
  dots: "M4 8h.01M8 8h.01M12 8h.01",
  cloud: "M3 6h6M3 10h10M5 13h4M10 3h3",
  text: "M3 3.5h10M8 3.5v9.5",
  scales: "M2.5 5h11M2.5 11h11M5.5 3.5v3M10.5 9.5v3",
  rank: "M3 4h2M3 8h4M3 12h6M10 3v10M8 11l2 2 2-2",
  quiz: "M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM6 6.2a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.5M8 11.5h.01",
  board: "M3 13.5V9h3v4.5M6.5 13.5V5h3v8.5M10 13.5V7.5h3v6",
  qa: "M2.5 3h11v7.5H7L4 13v-2.5H2.5z",
  welcome: "M2 13.5h12M4 13.5V6l4-3.5L12 6v7.5",
  download: "M8 2.5v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11",
  share: "M10.5 5.5 5.5 8l5 2.5M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  sun: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1",
  moon: "M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z",
  qr: "M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h1.5v1.5M12 12h1.5v1.5M9.5 13.5h1",
  reset: "M2.8 8a5.2 5.2 0 1 0 1.6-3.8M2.5 2.5v3h3",
  keyboard: "M1.5 4h13v8.5h-13zM4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M5 10h6",
  folder: "M1.5 4V3h5l1.5 1.5h6.5v9h-13z",
  users: "M5.5 7a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM1.5 13c0-2.2 1.8-3.8 4-3.8s4 1.6 4 3.8M11 7.4a1.9 1.9 0 1 0 0-3.8M12 9.4c1.5.4 2.5 1.6 2.5 3.6",
  template: "M2.5 2.5h11v4h-11zM2.5 9h5v4.5h-5zM10 9h3.5v4.5H10z",
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
};
export function Icon({ n, size = 16, className }: { n: keyof typeof P | string; size?: number; className?: string }) {
  const fill = n === "play" || n === "stop";
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className={`ic ${className ?? ""}`}
      fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={P[n] ?? ""} />
    </svg>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const ini = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const tone = ["#1F44D6", "#B8245F", "#00796A", "#8A5D00", "#6B3FC0"][[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 5];
  return <span className="avatar" style={{ width: size, height: size, background: tone, fontSize: size * 0.38 }} title={name} aria-label={name}>{ini}</span>;
}

export function Seg<V extends string>({ value, options, onChange, label, size }: { value: V; options: [V, ReactNode][]; onChange: (v: V) => void; label: string; size?: "s" }) {
  return (
    <div className={`seg${size ? " s" : ""}`} role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            const group = e.currentTarget.parentElement;
            const i = options.findIndex(([x]) => x === value);
            const n = options[(i + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length][0];
            onChange(n);
            requestAnimationFrame(() => (group?.querySelector(`[aria-checked="true"]`) as HTMLElement | null)?.focus());
          }}>{l}</button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <button role="switch" aria-checked={on} onClick={() => onChange(!on)}><i /></button>
    </label>
  );
}

/** Small accessible menu: button opens a list, arrows move, Esc closes and returns focus. */
export function Menu({ label, items, icon = "more", align = "end" }: { label: string; items: { label: string; icon?: string; danger?: boolean; kbd?: string; run: () => void }[]; icon?: string; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    (list.current?.querySelector("button") as HTMLElement | null)?.focus();
    const close = (e: MouseEvent) => { if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("mousedown", close); return () => removeEventListener("mousedown", close);
  }, [open]);
  return (
    <span className="menu-wrap">
      <button ref={btn} className="icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}><Icon n={icon} /></button>
      {open && (
        <div ref={list} role="menu" className={`menu ${align}`} onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            const els = [...(list.current?.querySelectorAll("button") ?? [])] as HTMLElement[];
            const i = els.indexOf(document.activeElement as HTMLElement);
            if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
            if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
            if (e.key === "Escape" || e.key === "Tab") { setOpen(false); btn.current?.focus(); }
          }}>
          {items.map((it) => (
            <button key={it.label} role="menuitem" className={it.danger ? "danger" : ""} onClick={() => { setOpen(false); it.run(); }}>
              {it.icon && <Icon n={it.icon} />}<span>{it.label}</span>{it.kbd && <Kbd>{it.kbd}</Kbd>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

export type Cmd = { id: string; label: string; group: string; icon?: string; kbd?: string; run: () => void };
/** ⌘K command palette shared by the workspace and the editor. */
export function Palette({ open, onClose, commands, placeholder }: { open: boolean; onClose: () => void; commands: Cmd[]; placeholder: string }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return commands.filter((c) => !t || c.label.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(t) || c.group.toLowerCase().includes(t));
  }, [q, commands]);
  useEffect(() => { if (open) { setQ(""); setI(0); requestAnimationFrame(() => input.current?.focus()); } }, [open]);
  useEffect(() => setI(0), [q]);
  if (!open) return null;
  const groups = [...new Set(shown.map((c) => c.group))];
  let k = -1;
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={LANG === "pt" ? "Comandos" : "Commands"} onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(shown.length - 1, x + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
          if (e.key === "Enter" && shown[i]) { e.preventDefault(); onClose(); shown[i].run(); }
        }}>
        <div className="pal-in"><Icon n="search" /><input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={shown[i] ? `pal-${shown[i].id}` : undefined} /><Kbd>Esc</Kbd></div>
        <div className="pal-list" id="pal-list" role="listbox">
          {groups.map((g) => (
            <div key={g} role="group" aria-label={g}>
              <p className="pal-g">{g}</p>
              {shown.filter((c) => c.group === g).map((c) => { k++; const me = k; return (
                <div key={c.id} id={`pal-${c.id}`} role="option" aria-selected={me === i} className="pal-item" onMouseMove={() => setI(me)} onClick={() => { onClose(); c.run(); }}>
                  {c.icon && <Icon n={c.icon} />}<span>{c.label}</span>{c.kbd && <Kbd>{c.kbd}</Kbd>}
                </div>
              ); })}
            </div>
          ))}
          {!shown.length && <p className="pal-empty">{LANG === "pt" ? `Nada encontrado para “${q}”.` : `Nothing matches “${q}”.`}</p>}
        </div>
      </div>
    </div>
  );
}

export function useKeys(map: Record<string, (e: KeyboardEvent) => void>, deps: unknown[] = []) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]");
      const key = `${e.metaKey || e.ctrlKey ? "mod+" : ""}${e.altKey ? "alt+" : ""}${e.shiftKey && e.key.length > 1 ? "shift+" : ""}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;
      const h = map[key];
      if (!h) return;
      if (typing && !key.startsWith("mod+") && key !== "Escape") return;
      if ((document.querySelector(".scrim") && key !== "mod+k")) return;
      e.preventDefault(); h(e);
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function Toast({ text }: { text: string | null }) {
  return <div className={`toast${text ? " on" : ""}`} role="status" aria-live="polite">{text}</div>;
}
export function useToast(): [string | null, (t: string) => void] {
  const [t, set] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return [t, (x: string) => { set(x); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => set(null), 2400); }];
}
