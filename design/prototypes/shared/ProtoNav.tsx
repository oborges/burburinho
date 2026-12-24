import { useEffect } from "react";
import { STILL, type Screen } from "./hooks.ts";

export const EMBED = new URLSearchParams(location.search).has("embed");
const LABEL: Record<Screen, string> = { workspace: "Workspace", editor: "Editor", live: "Live", mobile: "Phone" };

/** Neutral prototype chrome, deliberately outside each concept's identity. Hidden inside the comparison page. */
export function ProtoNav({ concept, screen, go }: { concept: string; screen: Screen; go: (s: Screen) => void }) {
  useEffect(() => { if (STILL) document.documentElement.classList.add("still"); }, []);
  if (EMBED || STILL) return null;
  return (
    <nav className="protonav" aria-label="Prototype screens">
      <a href="../">{concept}</a>
      {(Object.keys(LABEL) as Screen[]).map((s) => (
        <button key={s} aria-current={s === screen} onClick={() => go(s)}>{LABEL[s]}</button>
      ))}
      <style>{`
        .protonav{position:fixed;left:12px;bottom:12px;z-index:9999;display:flex;gap:2px;padding:3px;border-radius:8px;background:#202124;font:500 12px/1 system-ui,sans-serif;box-shadow:0 2px 10px #0003}
        .protonav a,.protonav button{color:#e8e8ea;background:none;border:0;padding:7px 9px;border-radius:6px;cursor:pointer;text-decoration:none;font:inherit}
        .protonav a{color:#9aa0a6;border-right:1px solid #3c3d41;border-radius:0;margin-right:2px}
        .protonav button[aria-current=true]{background:#e8e8ea;color:#202124}
        .protonav :focus-visible{outline:2px solid #8ab4f8;outline-offset:1px}
        .still *,.still *::before,.still *::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}
      `}</style>
    </nav>
  );
}
