// Feedback: loading, empty, error and save states. Each says what happened and what to do next.
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons.tsx";
import { LoadingDots } from "./controls.tsx";

/** Placeholder shapes while content loads. CSS keeps them invisible for the first 300ms so fast loads do not flash. */
export function Skeleton({ shape = "line", width, height, label }: { shape?: "line" | "block" | "thumb" | "circle"; width?: number | string; height?: number | string; label?: string }) {
  return <span className={`bb-skel bb-skel-${shape}`} style={{ width, height }} role={label ? "status" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}


export function Loading({ label }: { label: string }) {
  return <div className="bb-loading-block"><LoadingDots size="l" /><p role="status">{label}</p></div>;
}

/**
 * Empty states are invitations: one line on what this place is for, one action that fills it.
 * The art is a few dots, never an illustration of people.
 */
export function EmptyState({ title, body, action, art = "crowd", compact }: { title: string; body?: ReactNode; action?: ReactNode; art?: "crowd" | "search" | "none"; compact?: boolean }) {
  return (
    <div className={`bb-empty${compact ? " is-compact" : ""}`}>
      {art !== "none" && (
        <svg className="bb-empty-art" viewBox="0 0 64 40" aria-hidden="true">
          {art === "crowd"
            ? [[12, 20], [24, 12], [24, 28], [36, 20], [48, 12], [48, 28]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.2} className={i === 3 ? "is-accent" : "is-ring"} />)
            : <><circle cx={28} cy={18} r={11} className="is-ring" /><path d="M36 26l9 9" /><circle cx={28} cy={18} r={3.4} className="is-accent" /></>}
        </svg>
      )}
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action && <div className="bb-empty-actions">{action}</div>}
    </div>
  );
}

export type BannerTone = "info" | "success" | "warning" | "danger";
const BANNER_ICON: Record<BannerTone, IconName> = { info: "info", success: "check", warning: "alert", danger: "alert" };
/** Persistent message inside a page: blocked work, degraded service, a result the person must act on. */
export function Banner({ tone = "info", title, children, action, onDismiss, dismissLabel = "Dismiss" }:
  { tone?: BannerTone; title: string; children?: ReactNode; action?: ReactNode; onDismiss?: () => void; dismissLabel?: string }) {
  return (
    <div className={`bb-banner bb-banner-${tone}`} role={tone === "danger" || tone === "warning" ? "alert" : "status"}>
      <Icon name={BANNER_ICON[tone]} />
      <div className="bb-banner-text"><p className="bb-banner-title">{title}</p>{children && <p>{children}</p>}</div>
      {action && <div className="bb-banner-action">{action}</div>}
      {onDismiss && <button type="button" className="bb-banner-close" aria-label={dismissLabel} onClick={onDismiss}><Icon name="x" size={14} /></button>}
    </div>
  );
}

/** Whole-screen error: a code that does not exist, a session that ended, a page that failed to load. */
export function ErrorState({ title, body, action, code, main }: { /** The error is the whole page, so its title is the page's heading. */ main?: boolean; title: string; body: ReactNode; action?: ReactNode; code?: string }) {
  return (
    <div className="bb-error-page" role="alert">
      <svg className="bb-empty-art" viewBox="0 0 64 40" aria-hidden="true">
        {[[16, 14], [32, 14], [48, 14], [16, 28], [32, 28]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.2} className="is-ring" />)}
        <circle cx={48} cy={28} r={4.2} className="is-danger" />
      </svg>
      {code && <p className="bb-error-code">{code}</p>}
      {main ? <h1>{title}</h1> : <h2>{title}</h2>}
      <p>{body}</p>
      {action && <div className="bb-empty-actions">{action}</div>}
    </div>
  );
}

/** Autosave status for the editor bar. "Saved" is quiet; failure is loud and says what is kept. */
export function SaveStatus({ state, labels = { saving: "Saving…", saved: "Saved", offline: "Offline. Edits are not saved yet; keep this tab open.", error: "Not saved. Your next edit tries again." } }:
  { state: "saving" | "saved" | "offline" | "error"; labels?: Record<"saving" | "saved" | "offline" | "error", string> }) {
  return (
    <span className={`bb-save is-${state}`} role="status" aria-live="polite">
      {state === "saving" ? <LoadingDots size="s" /> : <Icon name={state === "saved" ? "check" : state === "offline" ? "offline" : "alert"} size={14} />}
      {labels[state]}
    </span>
  );
}
