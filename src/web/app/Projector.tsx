// The projector screen: what the room sees, and nothing else. Read-only. It holds a projector token, never the presenter
// login, and the server sends it only the current slide as the room may see it (src/server/projections.ts).
import { useEffect, useState } from "react";
import type { ProjectorState, ServerMsg } from "../../shared/protocol.ts";
import { t } from "../common/i18n.ts";
import { loadStageFonts, useBrowserTheme } from "../common/theme.ts";
import { useLive } from "../common/ws.ts";
import { Loading } from "@bb/components/feedback.tsx";
import { ToolbarButton } from "@bb/components/navigation.tsx";
import { Dock } from "./Present.tsx";
import { RoomStage, useReactions } from "./RoomStage.tsx";

const KEY = "burburinho-projector";
/** The token arrives in the URL fragment (never sent in a request) and moves to this tab's storage, off the address bar. */
function takeToken() {
  try {
    const fromUrl = location.hash.slice(1);
    if (fromUrl) { sessionStorage.setItem(KEY, fromUrl); history.replaceState(null, "", location.pathname + location.search); }
    return sessionStorage.getItem(KEY) ?? "";
  } catch { return location.hash.slice(1); }
}

export function Projector() {
  const [token] = useState(takeToken);
  const [s, setS] = useState<ProjectorState | null>(null);
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);
  const [floats, addFloat] = useReactions();
  const { status } = useLive({ t: "hello-projector", token }, (m: ServerMsg) => {
    if (m.t === "projector-state") { setS(m); setError(""); }
    if (m.t === "reaction") addFloat(m.emoji);
    if (m.t === "error") { setError(m.error); setS(null); }
  }, { watch: true });
  useEffect(loadStageFonts, []);
  useBrowserTheme(s?.theme);
  useEffect(() => {
    const toggle = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
    const onKey = (e: KeyboardEvent) => { if (e.key === "f") toggle(); };
    const onFull = () => setFull(!!document.fullscreenElement);
    addEventListener("keydown", onKey); document.addEventListener("fullscreenchange", onFull);
    return () => { removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFull); };
  }, []);

  const alone = (text: string) => <div className="bb-root pc-alone"><p className="pc-message">{text}</p></div>;
  if (status === "ended") return alone(t("projector.ended"));
  if (error) return alone(t("projector.invalid"));
  if (!s) return <div className="bb-root pc-alone"><Loading label={t("projector.connecting")} /></div>;
  return (
    <div className="pc-full">
      <RoomStage theme={s.theme} title={s.title} slide={s.slide} live={s.live} counts={s.counts} results={s.results}
        join={{ base: s.join.base ?? location.origin, code: s.join.code, slug: s.join.slug }} floats={floats}>
        {/* The last slide stays while the connection is down: the room loses nothing it was reading. */}
        {status !== "open" && <p className="stage-reconnecting" role="status"><i />{t("stage.reconnecting")}</p>}
      </RoomStage>
      {!full && <Dock><ToolbarButton icon="expand" label={t("pc.fullscreen")} kbd="F" onClick={() => document.documentElement.requestFullscreen().catch(() => {})} /></Dock>}
    </div>
  );
}
