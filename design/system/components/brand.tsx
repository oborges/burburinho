// Brand components. The symbol is a speech bubble made of people: nine dots (the room) and a tail dot.
// Use <Symbol> below 24px with `optical` so every edge lands on a whole pixel.
import { WORDMARK } from "./wordmark-path.ts";

export const SYMBOL_DOTS: readonly (readonly [number, number, number])[] = [
  [8, 7, 3.3], [16, 7, 3.3], [24, 7, 3.3], [8, 15, 3.3], [16, 15, 3.3], [24, 15, 3.3], [8, 23, 3.3], [16, 23, 3.3], [24, 23, 3.3], [3.6, 29.2, 2.3],
];
/** Pixel-grid version for 16–23px: 4px dots on a 5px grid, a 2px tail (viewBox 16). */
export const SYMBOL_DOTS_16: readonly (readonly [number, number, number])[] = [
  [4, 2, 2], [9, 2, 2], [14, 2, 2], [4, 7, 2], [9, 7, 2], [14, 7, 2], [4, 12, 2], [9, 12, 2], [14, 12, 2], [1, 15, 1],
];

export type BrandTone = "brand" | "mono" | "inverse";

/** brand: ink with a cobalt centre. mono: currentColor only. inverse: light dots for dark grounds. */
export function Symbol({ size = 24, tone = "brand", optical = size < 24, label }: { size?: number; tone?: BrandTone; optical?: boolean; label?: string }) {
  const dots = optical ? SYMBOL_DOTS_16 : SYMBOL_DOTS;
  return (
    <svg className={`bb-symbol bb-tone-${tone}`} width={size} height={size} viewBox={optical ? "0 0 16 16" : "0 0 32 32"}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {dots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} className={i === 4 ? "bb-symbol-centre" : undefined} />)}
    </svg>
  );
}

/** The outlined wordmark: identical in every browser, no font needed. Height is the em size. */
export function Wordmark({ height = 22, tone = "brand", label = "Burburinho" }: { height?: number; tone?: BrandTone; label?: string }) {
  const h = WORDMARK.bottom - WORDMARK.top;
  const w = WORDMARK.width + 20;
  return (
    <svg className={`bb-wordmark bb-tone-${tone}`} height={height * (h / 1000)} viewBox={`-10 ${WORDMARK.top} ${w} ${h}`} role="img" aria-label={label}>
      <path d={WORDMARK.path} />
      <circle cx={WORDMARK.dot.cx} cy={WORDMARK.dot.cy} r={WORDMARK.dot.r} className="bb-symbol-centre" />
    </svg>
  );
}

/** Symbol + wordmark. The primary logo. `size` is the wordmark's em size. */
export function Logo({ size = 22, tone = "brand", stacked = false }: { size?: number; tone?: BrandTone; stacked?: boolean }) {
  return (
    <span className={`bb-logo${stacked ? " bb-logo-stacked" : ""}`} style={{ fontSize: size }}>
      <Symbol size={Math.round(size * (stacked ? 2.2 : 1.15))} tone={tone} optical={false} />
      <Wordmark height={size} tone={tone} />
    </span>
  );
}
