// Which stage a saved presentation theme selects.
//
// Ownership (design/DESIGN.md §3): `Stage` is the only element that sets a theme. It receives the presentation's
// ThemeId, puts data-stage on one element, and everything inside inherits --stage-* from tokens.css. SlideView and the
// overlays never receive or set a theme. The phone has no Stage, so its root uses the same attribute (stageFor).
// Saved ThemeId values never change; only what they look like does.
import { useEffect } from "react";
import { legacyTheme, stage } from "../../../design/system/tokens/tokens.ts"; // relative: node --test cannot resolve @bb
import type { ThemeId } from "../../shared/types.ts";

export type StageId = keyof typeof stage;

/** Stored theme → stage. Anything unknown falls back to Paper, so a bad value can never blank a slide. */
export const stageFor = (theme: string | null | undefined): StageId =>
  theme && Object.hasOwn(legacyTheme, theme) ? legacyTheme[theme as ThemeId] : "paper";

/** Themes with light text on a dark ground. */
export const isDark = (theme: ThemeId) => { const n = parseInt(stage[stageFor(theme)].bg.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 128; };

/** Answer colour by position. Six per stage; after that they repeat (DATAVIZ.md §4). */
export const color = (i: number) => `var(--stage-data-${(i % 6) + 1})`;

/**
 * Tints the browser's own bars and the overscroll area to match a full-window stage (projector view and phone).
 * Leaving the screen restores the page's default.
 */
export function useBrowserTheme(theme: ThemeId | undefined) {
  useEffect(() => {
    if (!theme) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const root = document.documentElement, before = { meta: meta?.content, bg: root.style.backgroundColor };
    const { bg } = stage[stageFor(theme)];
    if (meta) meta.content = bg;
    root.style.backgroundColor = bg;
    return () => { if (meta && before.meta) meta.content = before.meta; root.style.backgroundColor = before.bg; };
  }, [theme]);
}

/**
 * Starts downloading the stage fonts as soon as a screen that shows a stage opens, before its data arrives.
 * The join page on phones never calls it, so participants do not download display fonts before they need them.
 */
export function loadStageFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  for (const f of ['700 48px "Bricolage Grotesque"', '600 24px "DM Sans"']) document.fonts.load(f).catch(() => { /* fallback font stays */ });
}
