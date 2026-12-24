import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@bb/assets/fonts/fonts.css";
import "@bb/tokens/tokens.css";
import "@bb/components/system.css";
import "./page.css";
import { PhoneShell, SubmitBar } from "@bb/components/audience.tsx";
import { Logo } from "@bb/components/brand.tsx";
import { CodeInput, formatCode } from "@bb/components/controls.tsx";
import { Loading } from "@bb/components/feedback.tsx";
import { declareLanguage } from "../common/i18n-core.ts";
import { Audience, AudiencePreview } from "./Audience.tsx";
import { t } from "./strings.ts";

type Found = { slug: string } | { problem: string };
async function find(code: string): Promise<Found> {
  try {
    const res = await fetch(`/api/join/${code}`), body = await res.json().catch(() => ({}));
    return typeof body.slug === "string" ? { slug: body.slug } : { problem: res.status === 404 ? t("join.unknown", { code: formatCode(code) }) : t("join.offline") };
  } catch { return { problem: t("join.offline") }; }
}

/** The code from the screen. The eighth digit joins; the button is there for a second try and for people who look for one. */
function Join({ problem, code: start = "", onFound }: { problem: string; code?: string; onFound: (slug: string) => void }) {
  const [code, setCode] = useState(start), [error, setError] = useState(problem), [busy, setBusy] = useState(false);
  const go = async (digits: string) => {
    if (busy) return;
    if (digits.length !== 8) return setError(t("join.short"));
    setBusy(true); setError("");
    const found = await find(digits); setBusy(false);
    if ("slug" in found) onFound(found.slug); else setError(found.problem);
  };
  return (
    <PhoneShell>
      <form className="join" noValidate onSubmit={(e) => { e.preventDefault(); go(code); }}>
        <Logo size={26} />
        <h1>{t("join.title")}</h1>
        <CodeInput label={t("join.code")} value={code} error={error || undefined} hint={t("join.hint")} autoFocus onChange={(d) => { const typed = d.length === 8 && d !== code; setCode(d); setError(""); if (typed) go(d); }} />
        <SubmitBar action={t(busy ? "join.going" : "join.go")} sending={busy} />
      </form>
    </PhoneShell>
  );
}

const pathNow = () => location.pathname.replace(/^\/+|\/+$/g, "");
function App() {
  const [path, setPath] = useState(pathNow), [missed, setMissed] = useState<{ code: string; problem: string } | null>(null);
  const open = (next: string, replace = false) => { history[replace ? "replaceState" : "pushState"](null, "", `/${next}${location.search}`); setMissed(null); setPath(next); };
  const isCode = /^\d{8}$/.test(path);
  useEffect(() => { const on = () => { setMissed(null); setPath(pathNow()); }; addEventListener("popstate", on); return () => removeEventListener("popstate", on); }, []);
  useEffect(() => { if (!isCode) return; let live = true; find(path).then((f) => { if (live) "slug" in f ? open(f.slug, true) : setMissed({ code: path, problem: f.problem }); }); return () => { live = false; }; }, [path]);
  useEffect(() => { if (!path) document.title = "Burburinho"; }, [path]);
  if (!path) return new URLSearchParams(location.search).has("preview") ? <AudiencePreview /> : <Join key="join" problem="" onFound={open} />;
  if (isCode) return missed ? <Join key={missed.code} code={missed.code} problem={missed.problem} onFound={open} /> : <PhoneShell><Loading label={t("load.title")} /></PhoneShell>;
  if (!/^[a-z0-9]{6,32}$/.test(path)) return <Join key="link" problem={t("join.link")} onFound={open} />;
  return <Audience key={path} slug={path} onLeave={() => open("")} />;
}

declareLanguage();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
