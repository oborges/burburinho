// Overlays: menu, dialog, toast, command palette.
// Dialogs use the native <dialog> element: focus trapping, Esc and the top layer come from the browser.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { Button, Kbd, type ButtonVariant } from "./controls.tsx";

// ---------------------------------------------------------------- menu

export type MenuItem = { id: string; label: string; icon?: IconName; kbd?: string; danger?: boolean; disabled?: boolean; onSelect: () => void } | "separator" | { heading: string };

/**
 * A button that opens a list of actions. Arrow keys move, Home/End jump, Esc closes and returns focus,
 * typing a letter jumps to the next item starting with it.
 */
export function Menu({ label, items, trigger, align = "start" }: { label: string; items: MenuItem[]; trigger: (props: { onClick: () => void; "aria-expanded": boolean; "aria-haspopup": "menu"; "aria-controls": string }) => ReactNode; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const actionable = items.filter((i): i is Extract<MenuItem, { id: string }> => i !== "separator" && "id" in i && !i.disabled);
  const focusAt = (i: number) => list.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not([aria-disabled=true])")[(i + actionable.length) % actionable.length]?.focus();
  const close = (refocus = true) => { setOpen(false); if (refocus) box.current?.querySelector<HTMLButtonElement>("[aria-haspopup]")?.focus(); };

  useEffect(() => {
    if (!open) return setUp(false);
    // Opens upwards when it would run past the bottom of the window and there is room above.
    const at = box.current?.getBoundingClientRect(), h = list.current?.offsetHeight ?? 0;
    if (at && at.bottom + h + 8 > innerHeight && at.top > h + 72) setUp(true); // 72: clear of a sticky top bar
    requestAnimationFrame(() => focusAt(0));
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(false); };
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const nodes = [...(list.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not([aria-disabled=true])") ?? [])];
    const at = nodes.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); focusAt(at + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusAt(at - 1); }
    else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
    else if (e.key === "End") { e.preventDefault(); focusAt(-1); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(); }
    else if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const n = actionable.findIndex((it, i) => i > at && it.label.toLowerCase().startsWith(k));
      const m = n >= 0 ? n : actionable.findIndex((it) => it.label.toLowerCase().startsWith(k));
      if (m >= 0) focusAt(m);
    }
  };

  return (
    <div className="bb-menu-anchor" ref={box}>
      {trigger({ onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "menu", "aria-controls": id })}
      {open && (
        <div ref={list} id={id} role="menu" aria-label={label} className={`bb-menu bb-menu-${align}${up ? " is-up" : ""}`} onKeyDown={onKey}>
          {items.map((it, i) => it === "separator" ? <div key={`s${i}`} role="separator" className="bb-menu-sep" /> : "heading" in it ? <p key={`h${i}`} role="presentation" className="bb-menu-heading">{it.heading}</p> : (
            <button key={it.id} type="button" role="menuitem" tabIndex={-1} aria-disabled={it.disabled || undefined}
              className={it.danger ? "is-danger" : undefined} onClick={() => { if (it.disabled) return; close(); it.onSelect(); }}>
              {it.icon ? <Icon name={it.icon} /> : <span className="bb-menu-gap" />}
              <span>{it.label}</span>
              {it.kbd && <Kbd>{it.kbd}</Kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- dialog

export function Dialog({ open, onClose, title, description, children, actions, size = "m" }:
  { open: boolean; onClose: () => void; title: string; description?: ReactNode; children?: ReactNode; actions?: ReactNode; size?: "s" | "m" | "l" }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`bb-dialog bb-dialog-${size}`} aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bb-dialog-body">
        <h2 id={`${id}-t`}>{title}</h2>
        {description && <p id={`${id}-d`} className="bb-dialog-desc">{description}</p>}
        {children}
      </div>
      {actions && <div className="bb-dialog-actions">{actions}</div>}
    </dialog>
  );
}

/**
 * Confirmation for consequential actions. The confirm button repeats the verb ("Delete 3 responses"), never "OK".
 * Destructive confirmations focus Cancel first.
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirm, cancel = "Cancel", tone = "primary" }:
  { open: boolean; onClose: () => void; onConfirm: () => void; title: string; description: ReactNode; confirm: string; cancel?: string; tone?: Extract<ButtonVariant, "primary" | "danger"> }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size="s"
      actions={<>
        <Button onClick={onClose} autoFocus={tone === "danger"}>{cancel}</Button>
        <Button variant={tone} onClick={() => { onConfirm(); onClose(); }} autoFocus={tone !== "danger"}>{confirm}</Button>
      </>} />
  );
}

// ---------------------------------------------------------------- toast

export type ToastTone = "neutral" | "success" | "error";
export type ToastData = { id: number; text: string; tone?: ToastTone; action?: { label: string; run: () => void } };

/** Toasts confirm what just happened ("Copied join link"). Errors that block work use a Banner instead. */
export function useToasts(timeout = 4000) {
  const [toasts, set] = useState<ToastData[]>([]);
  const dismiss = useCallback((id: number) => set((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((t: Omit<ToastData, "id">) => {
    const id = Date.now() + Math.random();
    set((all) => [...all.slice(-2), { ...t, id }]);
    // Errors and toasts with an action stay until dismissed, so nobody misses them.
    if (t.tone !== "error" && !t.action) setTimeout(() => dismiss(id), timeout);
  }, [dismiss, timeout]);
  return { toasts, push, dismiss };
}

export function ToastRegion({ toasts, dismiss, closeLabel = "Dismiss", regionLabel = "Notifications" }: { toasts: ToastData[]; dismiss: (id: number) => void; closeLabel?: string; regionLabel?: string }) {
  return (
    <div className="bb-toasts" role="region" aria-label={regionLabel}>
      <div aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`bb-toast bb-toast-${t.tone ?? "neutral"}`} role={t.tone === "error" ? "alert" : "status"}>
            <Icon name={t.tone === "error" ? "alert" : t.tone === "success" ? "check" : "info"} />
            <span>{t.text}</span>
            {t.action && <button type="button" className="bb-toast-action" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}
            <button type="button" className="bb-toast-close" aria-label={closeLabel} onClick={() => dismiss(t.id)}><Icon name="x" size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- command palette

export type Command = { id: string; label: string; group: string; icon?: IconName; kbd?: string; keywords?: string; run: () => void };
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** ⌘K. A combobox over a listbox; matching ignores accents and case ("apresentacao" finds "Apresentação"). */
export function CommandPalette({ open, onClose, commands, placeholder = "Type a command or search", empty = "No matching command", label = "Commands" }:
  { open: boolean; onClose: () => void; commands: Command[]; placeholder?: string; empty?: string; label?: string }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const shown = useMemo(() => {
    const f = fold(q.trim());
    return f ? commands.filter((c) => fold(`${c.label} ${c.group} ${c.keywords ?? ""}`).includes(f)) : commands;
  }, [q, commands]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setQ(""); setAt(0); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => setAt(0), [q]);
  const run = (c?: Command) => { if (!c) return; onClose(); c.run(); };
  const groups = [...new Set(shown.map((c) => c.group))];
  return (
    <dialog ref={ref} className="bb-palette" aria-label={label} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bb-palette-input">
        <Icon name="search" />
        <input autoFocus role="combobox" aria-label={placeholder} aria-expanded="true" aria-controls={`${id}-l`} aria-activedescendant={shown[at] ? `${id}-${shown[at].id}` : undefined}
          aria-autocomplete="list" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(shown.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter") { e.preventDefault(); run(shown[at]); }
          }} />
        <Kbd>Esc</Kbd>
      </div>
      <div className="bb-palette-list" role="listbox" id={`${id}-l`} aria-label={placeholder}>
        {!shown.length && <p className="bb-palette-empty">{empty}</p>}
        {groups.map((g) => (
          <div key={g} role="group" aria-label={g}>
            <p className="bb-palette-group" aria-hidden="true">{g}</p>
            {shown.filter((c) => c.group === g).map((c) => {
              const i = shown.indexOf(c);
              return (
                <div key={c.id} id={`${id}-${c.id}`} role="option" aria-selected={i === at} className="bb-palette-item"
                  onMouseMove={() => setAt(i)} onClick={() => run(c)}>
                  {c.icon ? <Icon name={c.icon} /> : <span className="bb-menu-gap" />}<span>{c.label}</span>{c.kbd && <Kbd>{c.kbd}</Kbd>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </dialog>
  );
}
