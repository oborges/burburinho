import type { ConflictBody } from "../../shared/conflicts.ts";

export class LoginRequired extends Error {}
/** What the address names is not there (or is in the trash). */
export class Missing extends Error {}
/** The server has no password, so it presents only on its own computer. */
export class LocalOnly extends Error {}

/** The server stored nothing, and says what is in the way (src/shared/conflicts.ts). */
export class Conflict extends Error { readonly body: ConflictBody; constructor(body: ConflictBody) { super(body.error); this.body = body; } }

export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.json !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && body.loginRequired) throw new LoginRequired();
  if (res.status === 403 && body.localOnly) throw new LocalOnly();
  if (res.status === 409 && body.conflict) throw new Conflict(body);
  if (res.status === 404) throw new Missing(body.error);
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body;
}

export function navigate(path: string) {
  history.pushState(null, "", path);
  dispatchEvent(new PopStateEvent("popstate"));
}
