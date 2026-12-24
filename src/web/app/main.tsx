import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../common/styles.css";
import { Workspace } from "./Workspace.tsx";
import { Editor } from "./Editor.tsx";
import { Present } from "./Present.tsx";
import { Results } from "./Results.tsx";
import { Projector } from "./Projector.tsx";
import { Login } from "./Login.tsx";
import { LocalOnly, LoginRequired } from "./api.ts";
import { declareLanguage, t } from "../common/i18n.ts";
import { Logo } from "@bb/components/brand.tsx";
import { ErrorState } from "@bb/components/feedback.tsx";

function App() {
  const [path, setPath] = useState(location.pathname);
  const [needLogin, setNeedLogin] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    const onErr = (e: PromiseRejectionEvent) => { if (e.reason instanceof LoginRequired) { e.preventDefault(); setNeedLogin(true); } if (e.reason instanceof LocalOnly) { e.preventDefault(); setLocalOnly(true); } };
    addEventListener("popstate", onPop);
    addEventListener("unhandledrejection", onErr);
    return () => { removeEventListener("popstate", onPop); removeEventListener("unhandledrejection", onErr); };
  }, []);
  if (path === "/app/projector") return <Projector />; // has its own token; never asks for the presenter login
  if (localOnly) return <div className="bb-root ws-access"><Logo size={24} /><ErrorState title={t("access.title")} body={t("access.localOnly")} /></div>;
  if (needLogin) return <Login onDone={() => setNeedLogin(false)} />;
  const m = /^\/app\/p\/([\w-]+)\/(edit|present|results)/.exec(path);
  if (m?.[2] === "edit") return <Editor key={m[1]} id={m[1]} />;
  if (m?.[2] === "present") return <Present key={m[1]} id={m[1]} />;
  if (m?.[2] === "results") return <Results key={m[1]} id={m[1]} />;
  return <Workspace path={path} />;
}

declareLanguage();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
