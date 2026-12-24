/** Browser storage that never throws: private windows and full storage only mean that nothing is remembered. */
const area = (kind: "local" | "session") => (kind === "local" ? localStorage : sessionStorage);
export const store = {
  get(kind: "local" | "session", key: string) { try { return area(kind).getItem(key); } catch { return null; } },
  set(kind: "local" | "session", key: string, value: string) { try { area(kind).setItem(key, value); } catch { /* see above */ } },
};
