import { newSlide } from "../../shared/slides.ts";
import type { Slide, SlideType } from "../../shared/types.ts";
import { t } from "../common/i18n.ts";

/** A blank slide whose example words are in the author's language. From then on they are the author's own text. */
export function blank(type: SlideType): Slide {
  const s = newSlide(type) as Slide;
  if (s.type === "scales") Object.assign(s.config, { minLabel: t("new.strongNo"), maxLabel: t("new.strongYes") });
  if (s.type === "grid_2x2") Object.assign(s.config, { xLabel: t("new.effort"), yLabel: t("new.impact") });
  if (s.type === "qa") s.config.question = t("ph.qa");
  if (s.type === "leaderboard") s.config.title = t("type.leaderboard");
  return s;
}

/** What a slide is called in a list: its own words, or else its type. */
export const slideName = (s: Slide) => { const c = s.config as any; return (c.question ?? c.heading ?? c.title ?? "").trim() || t(`type.${s.type}`); };
