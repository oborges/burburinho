// What people see on their phones. Not a drawing of it: the participant's own page in a frame, given the message the server
// would send, built by the server's own projection (so a right answer or a speaker note cannot appear here either).
import { useEffect, useMemo, useRef } from "react";
import { IconButton } from "@bb/components/controls.tsx";
import { audienceStates } from "../../../server/projections.ts";
import { AVATAR_SET, isQuiz } from "../../../shared/slides.ts";
import type { Presentation, Slide } from "../../../shared/types.ts";
import { locale, t } from "../../common/i18n.ts";

export function PhonePreview({ p, index, slide, onClose }: { p: Presentation; index: number; slide: Slide; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null), shown = useRef("");
  const state = useMemo(() => {
    const now = Date.now(), me = { id: "me", name: t("ed.phone"), avatar: AVATAR_SET[0] };
    return audienceStates({
      presentation: p, responses: [], participants: new Map([["me", me]]), connected: ["me"], presentedAt: null, unrevealed: new Set(), revision: () => "preview",
      live: { sessionId: "preview", slideIndex: index, showResults: true, responding: true, countdownEndsAt: null, qaVisible: true, showJoin: true, opening: false, ended: false, joinLarge: false,
        quiz: isQuiz(slide) ? { slideId: slide.id, phase: "question", startedAt: now, endsAt: now + (slide.config as { timeLimit: number }).timeLimit * 1000 } : null },
    })("me");
  }, [p, index, slide]);
  const send = () => { frame.current?.contentWindow?.postMessage({ ...state, keep: shown.current === slide.id }, location.origin); shown.current = slide.id; };
  const last = useRef(send); last.current = send;
  useEffect(send, [state]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.source === frame.current?.contentWindow && e.data?.t === "preview-ready") { shown.current = ""; last.current(); } };
    addEventListener("message", on); return () => removeEventListener("message", on);
  }, []);
  return (
    <aside className="ed-phone" aria-label={t("phone.title")}>
      <header><h2>{t("phone.title")}</h2><IconButton icon="x" size="s" label={t("phone.close")} onClick={onClose} /></header>
      <div className="ed-phone-body"><iframe ref={frame} src={`/?preview&lang=${locale()}`} title={t("phone.frame", { n: index + 1 })} /></div>
      <p>{t("phone.about")}</p>
    </aside>
  );
}
