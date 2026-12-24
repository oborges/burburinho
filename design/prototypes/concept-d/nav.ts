import { useEffect, useState } from "react";

export const SCREENS = ["workspace", "editor", "live", "presenter", "mobile", "phones", "results", "brand"] as const;
export type ScreenD = (typeof SCREENS)[number];
const read = (): ScreenD => (SCREENS.includes(location.hash.slice(1) as ScreenD) ? (location.hash.slice(1) as ScreenD) : "workspace");

export function useRoute() {
  const [s, set] = useState<ScreenD>(read);
  useEffect(() => { const f = () => { set(read()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return s;
}
export const go = (s: ScreenD) => { location.hash = s; };
