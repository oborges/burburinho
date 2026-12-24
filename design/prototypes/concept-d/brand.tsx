// Burburinho identity: a speech bubble made of people.
// Nine dots in a square (the room) and one small dot leaving the corner (the tail of the bubble).
// It reads as a conversation at 16px, and as a crowd at poster size.

export const MARK_DOTS: [number, number, number][] = [
  [8, 7, 3.3], [16, 7, 3.3], [24, 7, 3.3],
  [8, 15, 3.3], [16, 15, 3.3], [24, 15, 3.3],
  [8, 23, 3.3], [16, 23, 3.3], [24, 23, 3.3],
  [3.6, 29.2, 2.3],
];

/** The symbol. `tone`: "brand" (ink with a cobalt centre), "mono" (currentColor only), "reverse" (on cobalt). */
export function Mark({ size = 24, tone = "brand", title }: { size?: number; tone?: "brand" | "mono" | "reverse"; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} className="mark">
      {MARK_DOTS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={tone === "brand" && i === 4 ? "var(--cobalt)" : "currentColor"} />
      ))}
    </svg>
  );
}

/** Wordmark: lowercase Bricolage Grotesque, tight, with the dot of the i replaced by the cobalt dot of the symbol. */
export function Wordmark({ size = 22, tone = "brand" }: { size?: number; tone?: "brand" | "mono" }) {
  return (
    <span className={`wordmark ${tone}`} style={{ fontSize: size }} aria-label="Burburinho" role="img">
      <span aria-hidden="true">burbur<span className="wm-i">ı<i /></span>nho</span>
    </span>
  );
}

export function Lockup({ size = 22, tone = "brand" }: { size?: number; tone?: "brand" | "mono" }) {
  return (
    <span className="lockup">
      <Mark size={Math.round(size * 1.15)} tone={tone === "mono" ? "mono" : "brand"} />
      <Wordmark size={size} tone={tone} />
    </span>
  );
}

/** Explorations shown on the brand board, so the choice is visible next to what it beat. */
export function MarkExploration({ kind, size = 64 }: { kind: "grid" | "letter" | "orbit"; size?: number }) {
  if (kind === "grid") {
    const r = [2.1, 3.1, 2.5, 3.5, 4.8, 2.9, 2.3, 3.3, 1.9];
    return <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">{r.map((rr, i) => <circle key={i} cx={5 + (i % 3) * 10} cy={5 + Math.floor(i / 3) * 10} r={rr} fill={i === 4 ? "var(--cobalt)" : "currentColor"} />)}</svg>;
  }
  if (kind === "letter") {
    const pts = [[8, 5], [8, 13], [8, 21], [8, 29], [16, 15], [22, 21], [16, 28]];
    return <svg width={size} height={size} viewBox="0 0 32 34" aria-hidden="true">{pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.3} fill={i === 5 ? "var(--cobalt)" : "currentColor"} />)}</svg>;
  }
  const ring = Array.from({ length: 8 }, (_, i) => [16 + 11 * Math.cos((i / 8) * Math.PI * 2), 16 + 11 * Math.sin((i / 8) * Math.PI * 2)]);
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">{ring.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} fill="currentColor" />)}<circle cx={16} cy={16} r={4.2} fill="var(--cobalt)" /></svg>;
}
