// What the room sees, with everything around it: the opening, the slide, how to join, voting state, timer, reactions, the
// closing. Used by the projector, the presenter's window and the editor, so they can never drift apart.
import { useState, type ReactNode } from "react";
import { chartText, GatheringCrowd } from "@bb/components/dataviz.tsx";
import { JoinCard, Closing, Opening, Stage, StageFooter } from "@bb/components/presentation.tsx";
import type { AnyResults, Counts, LiveView, ProjectorSlide } from "../../shared/protocol.ts";
import type { ThemeId } from "../../shared/types.ts";
import { isInteractive, isQuiz } from "../../shared/slides.ts";
import { SlideView } from "../common/SlideView.tsx";
import { formatNumber, locale, t } from "../common/i18n.ts";
import { useNow } from "../common/ws.ts";
import "./present.css";

type Floating = { id: number; emoji: string; x: number };
/** Reactions drift up for three seconds. */
export function useReactions() {
  const [floats, setFloats] = useState<Floating[]>([]);
  const add = (emoji: string) => {
    const f = { id: Math.random(), emoji, x: 10 + Math.random() * 80 };
    setFloats((fs) => [...fs.slice(-30), f]);
    setTimeout(() => setFloats((fs) => fs.filter((x) => x !== f)), 3000);
  };
  return [floats, add] as const;
}

export function RoomStage({ theme, title, slide, live, counts, results, join, floats, still, privately, children }: {
  theme: ThemeId; /** Of the presentation; printed by the opening and the closing. */ title?: string | null; slide: ProjectorSlide | null;
  live: LiveView; counts: Counts; results: AnyResults; join: { base: string; slug: string; code: string }; floats: readonly Floating[]; children?: ReactNode;
  /** The editor's canvas: the same stage as a still picture, with no session behind it. */ still?: boolean;
  /** The presenter's console, which nobody else sees: results show while hidden from the room, and the join code never covers them. */ privately?: boolean;
}) {
  const host = join.base.replace(/^https?:\/\//, ""), text = chartText(locale()), here = counts.participants;
  const card = { host, code: join.code, url: `${join.base}/${join.slug}`, labels: { join: t("stage.join"), qr: t("stage.qr", { host: "" }).trim() } };
  const voting = !!slide && isInteractive(slide), people = here ? text.here(here) : t("stage.people.none");
  return (
    <Stage theme={theme} fit="fill" className="present">
      {slide && !live.opening && !live.ended ? <>
        <SlideView slide={slide} agg={results} live={still ? null : live} participants={here} responded={counts.responded} hideResults={!privately && (!live.showResults || (slide.type === "qa" && !live.qaVisible))} />
        {live.showJoin && voting && !isQuiz(slide) && <JoinCard {...card} />}
        <StageFooter host={host} code={join.code} codeLabel={t("stage.code")} of={t("stage.of")} people={people} closed={!still && voting && !live.responding ? t("stage.closed") : undefined}
          responses={voting && here ? { n: counts.responded, total: Math.max(here, counts.responded) } : undefined} />
      </> : live.ended
        ? <Opening title={title || t("ed.untitled")} join={<Closing>{t("stage.over")}</Closing>} crowd={<GatheringCrowd joined={here} empty={t("stage.people.none")} live={!still} text={text} />} />
        : <Opening title={title || t("ed.untitled")} join={<JoinCard {...card} variant="opening" />} crowd={<GatheringCrowd joined={here} empty={t("stage.empty")} live={!still} text={text} />} />}
      {live.countdownEndsAt && <Countdown endsAt={live.countdownEndsAt} />}
      {live.joinLarge && !live.ended && !privately && <JoinCard {...card} variant="large"><p aria-live="off">{/* with answers, the total includes people who answered and left: not all of them "are here" */ counts.responded ? <><b>{formatNumber(counts.responded)}</b> {text.ofAnswered(Math.max(here, counts.responded))}</> : here ? <><b>{formatNumber(here)}</b> {text.areHere(here)}</> : people}</p></JoinCard>}
      {floats.map((f) => <span key={f.id} className="float" style={{ left: `${f.x}%` }}>{f.emoji}</span>)}
      {children}
    </Stage>
  );
}

/** The presenter's timer. It has its own clock, so nothing else on the stage is drawn again each second. */
function Countdown({ endsAt }: { endsAt: number }) {
  const left = Math.max(0, Math.ceil((endsAt - useNow(250)) / 1000));
  return <div className={"countdown" + (left <= 5 ? " urgent" : "")} role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</div>;
}
