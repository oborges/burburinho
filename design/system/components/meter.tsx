import type { ReactNode } from "react";

/** "126 of 148": a small crowd meter for phones and the console. Twelve dots, filled by share. */
export function ResponseMeter({ n, total, label }: { n: number; total: number; label: ReactNode }) {
  const filled = Math.round((n / Math.max(1, total)) * 12);
  return (
    <p className="bb-meter"><span aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < filled ? "is-on" : undefined} />)}</span>{label}</p>
  );
}
