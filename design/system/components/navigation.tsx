// Navigation: top bar, side navigation, tabs, breadcrumbs, toolbar, status bar.
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { Kbd } from "./controls.tsx";

/** In the page's own language: 1,480 or 1.480. */
const counted = (n: number) => n.toLocaleString(document.documentElement.lang || undefined);

export function TopBar({ start, middle, end, label = "Main" }: { start: ReactNode; middle?: ReactNode; end?: ReactNode; label?: string }) {
  return (
    <header className="bb-topbar" aria-label={label}>
      <div className="bb-topbar-start">{start}</div>
      {middle && <div className="bb-topbar-middle">{middle}</div>}
      <div className="bb-topbar-end">{end}</div>
    </header>
  );
}

/** `short` replaces `label` where the menu becomes a row on a phone. */
export type NavItem = { id: string; label: string; short?: string; icon: IconName; count?: number; href?: string };
export function SideNav({ items, current, onSelect, footer, label = "Sections" }:
  { items: NavItem[]; current: string; onSelect: (id: string) => void; footer?: ReactNode; label?: string }) {
  return (
    <nav className="bb-sidenav" aria-label={label}>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <a href={it.href ?? `#${it.id}`} aria-current={it.id === current ? "page" : undefined}
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onSelect(it.id); }}>
              <Icon name={it.icon} />{it.short ? <><span className="bb-sidenav-long">{it.label}</span><span className="bb-sidenav-short">{it.short}</span></> : <span>{it.label}</span>}{it.count !== undefined && <span className="bb-sidenav-count">{counted(it.count)}</span>}
            </a>
          </li>
        ))}
      </ul>
      {footer && <div className="bb-sidenav-foot">{footer}</div>}
    </nav>
  );
}

/** Tabs with automatic activation: arrow keys move and select. Panels are rendered by the caller, with ids made from `id`. */
export function Tabs<V extends string>({ label, value, onChange, tabs, id: own }: { /** The panel of tab `v` is `${id}-${v}-panel`, labelled by `${id}-${v}`. */ id?: string; label: string; value: V; onChange: (v: V) => void; tabs: { value: V; label: ReactNode; count?: number }[] }) {
  const auto = useId(), id = own ?? auto;
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.value === value);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const v = tabs[(next + tabs.length) % tabs.length].value;
    onChange(v);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>(`[data-v="${v}"]`)?.focus());
  };
  return (
    <div ref={ref} role="tablist" aria-label={label} className="bb-tabs" onKeyDown={onKey}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" data-v={t.value} id={`${id}-${t.value}`} aria-selected={t.value === value}
          aria-controls={`${id}-${t.value}-panel`} tabIndex={t.value === value ? 0 : -1} onClick={() => onChange(t.value)}>
          {t.label}{t.count !== undefined && <span className="bb-tabs-count">{counted(t.count)}</span>}
        </button>
      ))}
    </div>
  );
}

export function Breadcrumbs({ items, label = "Breadcrumb" }: { items: { label: string; href?: string; onClick?: () => void }[]; label?: string }) {
  return (
    <nav aria-label={label} className="bb-crumbs">
      <ol>
        {items.map((it, i) => (
          <li key={i}>
            {i < items.length - 1
              ? <a href={it.href ?? "#"} onClick={(e) => { if (it.onClick) { e.preventDefault(); it.onClick(); } }}>{it.label}</a>
              : <span aria-current="page">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * A toolbar: one tab stop, arrow keys move between its buttons (WAI-ARIA toolbar pattern).
 * `tone="dark"` is the presenter dock.
 */
export function Toolbar({ label, children, tone = "light", orientation = "horizontal" }: { label: string; children: ReactNode; tone?: "light" | "dark"; orientation?: "horizontal" | "vertical" }) {
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    const fwd = orientation === "horizontal" ? "ArrowRight" : "ArrowDown", back = orientation === "horizontal" ? "ArrowLeft" : "ArrowUp";
    if (![fwd, back, "Home", "End"].includes(e.key)) return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled), [role=radio]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : at + (e.key === fwd ? 1 : -1);
    e.preventDefault();
    items[(to + items.length) % items.length]?.focus();
  };
  return <div ref={ref} role="toolbar" aria-label={label} aria-orientation={orientation} className={`bb-toolbar bb-toolbar-${tone}`} onKeyDown={onKey}>{children}</div>;
}
export function ToolbarButton({ icon, label, kbd, onClick, pressed, disabled, showLabel = true }:
  { icon: IconName; label: string; kbd?: string; onClick?: () => void; pressed?: boolean; disabled?: boolean; showLabel?: boolean }) {
  return (
    <button type="button" className="bb-toolbar-btn" onClick={onClick} aria-pressed={pressed} disabled={disabled}
      aria-label={showLabel ? undefined : label} title={kbd ? `${label} (${kbd})` : label} aria-keyshortcuts={kbd}>
      <Icon name={icon} />{showLabel && <span>{label}</span>}{kbd && showLabel && <Kbd>{kbd}</Kbd>}
    </button>
  );
}

export function StatusBar({ children }: { children: ReactNode }) {
  return <footer className="bb-statusbar">{children}</footer>;
}
