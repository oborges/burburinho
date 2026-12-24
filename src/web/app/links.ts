// The two links of a presentation, kept apart on purpose.
// - The join link is public: anyone who has it can answer.
// - The projector link is signed and privileged. It is only ever opened or copied from presenter controls, never shown
//   in the invitation dialog (Share.tsx).
import { api } from "./api.ts";

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not available on plain http:// addresses */ }
  const area = Object.assign(document.createElement("textarea"), { value: text });
  area.style.cssText = "position:fixed;opacity:0";
  (document.querySelector("dialog[open]") ?? document.body).append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
}

export const projectorUrl = async (id: string) =>
  `${location.origin}/app/projector#${(await api<{ token: string }>(`/api/presentations/${id}/projector`, { method: "POST" })).token}`;

/** Opens the projector in its own window. Call it directly from a click, so pop-up blockers allow the window. */
export async function openProjector(id: string): Promise<boolean> {
  const w = window.open("", `burburinho-projector-${id}`);
  try {
    const url = await projectorUrl(id);
    if (!w) return false;
    w.location.replace(url);
    return true;
  } catch { w?.close(); return false; }
}
