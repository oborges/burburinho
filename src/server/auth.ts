// Who is the presenter, and which screen may show a presentation.
//
// Presenter: the admin cookie. Without BURBURINHO_ADMIN_PASSWORD there is no login, so only a browser on this very
// computer, on a local address, counts as the presenter. Knowing a presentation id is never enough.
// Projector: a signed, expiring token for one presentation. It opens a read-only view and nothing else, so a projector
// computer needs neither the password nor the cookie.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { config } from "./config.ts";
import { clientAddress, LoginLimit } from "./login-limit.ts";

const PASSWORD = config.adminPassword;
export const hasPassword = !!PASSWORD;
// With neither a secret nor a password there is nothing private to derive a key from: use a random one per process.
const SECRET = config.secret || (PASSWORD ? `${PASSWORD}:burburinho` : randomBytes(32).toString("hex"));
const PROJECTOR_TTL_MS = 24 * 60 * 60 * 1000;

const hmac = (text: string) => createHmac("sha256", SECRET).update(text).digest("hex");
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

const adminToken = () => hmac("admin");
const checkPassword = (p: unknown) => hasPassword && typeof p === "string" && same(hmac(`password:${p}`), hmac(`password:${PASSWORD}`));

const limit = new LoginLimit();
const deviceOf = (req: IncomingMessage) => {
  const m = /(?:^|;\s*)burburinho_device=([a-f0-9]{32})\.([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "");
  return m && same(m[2], hmac(`device:${m[1]}`)) ? m[1] : null;
};
/**
 * One try to log in. `wait`: seconds until the next one is looked at. A right password is refused then too, or guessing
 * would go on at full speed. People who are already logged in notice nothing.
 */
export function login(req: IncomingMessage, password: unknown): { ok: true; cookies: [name: string, value: string, days: number][] } | { ok: false; wait: number } {
  const device = deviceOf(req), key = device ? `device ${device}` : clientAddress(req.socket.remoteAddress, req.headers["x-forwarded-for"], config.trustedProxies);
  const wait = limit.wait(key); if (wait) return { ok: false, wait };
  if (!checkPassword(password)) { if (hasPassword) limit.failed(key); return { ok: false, wait: 0 }; }
  const id = device ?? randomBytes(16).toString("hex");
  return { ok: true, cookies: [["burburinho_admin", adminToken(), 30], ["burburinho_device", `${id}.${hmac(`device:${id}`)}`, 365]] };
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const hostOf = (url: string) => { try { return new URL(url).hostname; } catch { return ""; } };
/** The browser runs on this computer and opened a local address. A proxy in front always means "no". */
export function isLocalBrowser(req: IncomingMessage) {
  const addr = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
  if (addr !== "127.0.0.1" && addr !== "::1") return false;
  if (req.headers["x-forwarded-for"] || req.headers.forwarded) return false;
  if (!LOOPBACK.has(hostOf(`http://${req.headers.host}`))) return false;
  const origin = req.headers.origin; // another website open in the same browser must not act as the presenter
  return !origin || LOOPBACK.has(hostOf(origin));
}

export function isAdmin(req: IncomingMessage) {
  if (!hasPassword) return isLocalBrowser(req);
  const m = /(?:^|;\s*)burburinho_admin=([a-f0-9]+)/.exec(req.headers.cookie ?? "");
  return !!m && same(m[1], adminToken());
}

export function projectorToken(presentationId: string, now = Date.now()) {
  const expiresAt = now + PROJECTOR_TTL_MS, body = `${presentationId}.${expiresAt}`;
  return { token: `${body}.${hmac(`projector:${body}`)}`, expiresAt };
}

/** The presentation this token may show, or null. */
export function readProjectorToken(token: unknown, now = Date.now()): string | null {
  const m = typeof token === "string" && token.length <= 200 ? /^([\w-]+)\.(\d+)\.([a-f0-9]{64})$/.exec(token) : null;
  if (!m || !same(m[3], hmac(`projector:${m[1]}.${m[2]}`)) || Number(m[2]) <= now) return null;
  return m[1];
}
