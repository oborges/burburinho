import { useState, type FormEvent } from "react";
import { Logo } from "@bb/components/brand.tsx";
import { Button, TextField } from "@bb/components/controls.tsx";
import { sunflower } from "@bb/components/dots.ts";
import { t } from "../common/i18n.ts";
import { api, LoginRequired } from "./api.ts";

// The room: a crowd of dots, one of them speaking. Positions are fixed; nothing here moves.
const CROWD = sunflower(360, 500, 500, 480, 480);
const SPEAKER = 135;
export function Crowd() {
  return (
    <svg className="ws-crowd" viewBox="0 0 1000 1000" aria-hidden="true">
      {CROWD.map(([x, y], i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={i === SPEAKER ? 19 : 13.5} className={i === SPEAKER ? "is-speaking" : undefined} />)}
    </svg>
  );
}

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) return setError(t("login.empty"));
    setBusy(true); setError("");
    try { await api("/api/login", { method: "POST", json: { password } }); onDone(); location.reload(); }
    catch (err) { setError(err instanceof TypeError ? t("login.offline") : /^Too many/.test((err as Error).message) ? t("login.wait") : err instanceof LoginRequired || /password/i.test((err as Error).message) ? t("login.wrong") : t("login.offline")); setBusy(false); }
  };
  return (
    <div className="bb-root ws-login">
      <main>
        <Logo size={26} />
        <form onSubmit={submit} noValidate>
          <h1>{t("login.title")}</h1>
          <TextField label={t("login.password")} type="password" autoComplete="current-password" autoFocus value={password} error={error || undefined} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
          <Button type="submit" variant="primary" size="l" full loading={busy}>{t("login.submit")}</Button>
        </form>
        <p className="ws-login-join">{t("login.joining")} <a href="/">{t("login.join")}</a></p>
      </main>
      <Crowd />
    </div>
  );
}
