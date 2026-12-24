// How often somebody may try a wrong password. Only failed logins count; nothing here touches the audience.
//
// Each address has an allowance that fills up again by itself, so nobody is ever locked out for good. A room often shares
// one address (one Wi-Fi, or a proxy), and somebody in it could use the allowance up just before the talk. So a browser
// that logged in once keeps a signed cookie with an allowance of its own. The cookie opens nothing.
import { isIPv6 } from "node:net";

export const TRIES = 10, REFILL_MS = 30_000;
/** Enough for any real day. Beyond it the oldest is forgotten, so strangers cannot fill the memory. */
const MAX_KEYS = 10_000;

export class LoginLimit {
  private used = new Map<string, { count: number; at: number }>();
  private now: () => number;
  constructor(now = () => Date.now()) { this.now = now; }
  get size() { return this.used.size; }
  private count(key: string) {
    const u = this.used.get(key); if (!u) return 0;
    return Math.max(0, u.count - Math.max(0, this.now() - u.at) / REFILL_MS);
  }
  /** Seconds to wait before the next try, 0 when one is allowed now. */
  wait(key: string) { return Math.max(0, Math.ceil(((this.count(key) - (TRIES - 1)) * REFILL_MS) / 1000)); }
  failed(key: string) {
    const count = this.count(key) + 1;
    this.used.delete(key); this.used.set(key, { count, at: this.now() }); // last in the map: the first is the oldest
    if (this.used.size > MAX_KEYS) this.used.delete(this.used.keys().next().value!);
  }
}

/**
 * The address a login came from. X-Forwarded-For can say anything, so it counts only when the administrator says how many
 * proxies stand in front (TRUSTED_PROXIES). Each adds the address it saw at the end: the first one of ours is the n-th from there.
 */
export function clientAddress(socket: string | undefined, forwarded: string | string[] | undefined, proxies: number) {
  const list = String(forwarded ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const said = proxies > 0 ? list.at(-proxies) : undefined;
  return network((said ?? socket ?? "").replace(/^\[(.*)\](:\d+)?$/, "$1").replace(/^(\d+(?:\.\d+){3}):\d+$/, "$1").replace(/^::ffff:(?=\d+\.)/i, ""));
}
/** One home or phone has a whole /64 of IPv6 addresses, so that is what counts as one address. */
function network(a: string) {
  if (!isIPv6(a)) return a.slice(0, 64);
  const [head, tail] = a.toLowerCase().split("%")[0].split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const all = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return all.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":") + "::/64";
}
