# Accessibility

Target: **WCAG 2.2 AA** for the workspace, editor, console and phone; **projector legibility** for the stage (a standard WCAG does not cover). People join from their own phones, often with large text, screen readers or one hand; presenters work under pressure with a keyboard. Both must work.

## 1. Contrast (checked by the build)

`node design/system/tokens/build.ts --check` computes 113 pairs from `tokens.ts` and fails on any miss. Last run: 113 checked, 0 below target. Targets:

| Pair | Minimum |
|---|---|
| Body and label text on its surface (app and every stage) | 4.5:1 |
| Large display text (≥ 24px, or 19px bold) | 3:1, but every stage `ink` is ≥ 12:1 |
| Answer colours, chart marks, input borders, focus rings, icons that carry meaning | 3:1 against their ground |
| Text on accent buttons | 4.5:1 |

Notes: `--color-text-tertiary` stays ≥ 4.5:1 on all application grounds (it is not a "disabled grey"). Disabled controls are exempt by WCAG but stay ≥ 3:1 for their outline. Contrast values for each swatch are printed in the showcase (Colour).

## 2. Colour is never the only cue

- Every answer has a **letter** (A–F) beside its colour, on the stage and on the phone.
- The correct quiz answer gets a check mark and the word "Correct" in the accessible table, not only green.
- Status uses icon + text (live dot + "Live"; offline icon + "No connection").
- The six answer colours per stage were chosen to stay distinguishable under deuteranopia and protanopia simulation; letters make it safe when they are not.

## 3. Keyboard

| Where | Keys |
|---|---|
| Everywhere | Tab / Shift-Tab order follows reading order; a visible 2px focus ring (`--color-focus`, `--color-focus-inverse` on dark) with 2px offset on every interactive element; **⌘K / Ctrl-K** opens the command palette |
| Menus | Enter / Space / ↓ open; ↑ ↓ Home End move; type to jump; Esc closes and returns focus to the trigger |
| Toolbars, segmented controls, tabs, radio groups | One tab stop; arrow keys move inside (roving tabindex) |
| Dialogs | Native `<dialog>`; focus moves in, is trapped, Esc closes, focus returns. A destructive confirm focuses **Cancel** first |
| Editor | ↑ ↓ change slide in the rail; the sentence's settings are buttons that open menus |
| Presenter (production keys preserved; J and P are new) | → / Space / PageDown next · ← / PageUp previous · H hide/reveal results · C close/open voting · J large join code · I small QR code on slides · N notes (console only) · P console or stage · F stage in full screen · 1–5, 8, 9 countdowns, 0 cancels · Enter marks top Q&A answered · ? shortcuts · Esc one step back: join code, stage, editor. A mouse click does not move the focus, so Space still means the next slide; a control focused with Tab keeps Space and Enter. Single-letter shortcuts are ignored while typing in a field. |

Shortcuts are always also available as visible buttons; the dock shows key hints (`Kbd`).

## 4. Screen readers

- **Charts** render a visually hidden table or list with the same numbers and caption; the drawing is `aria-hidden`. While results are hidden there is no table, only the number of people who answered.
- **The Stage** carries `role="img"` with a full text summary (question + each answer and %) in thumbnails and previews; on the live projector the content is real text.
- **Live updates**: vote counts are not announced on every change (that would be noise). The phone announces once, politely, on submit ("Your answer is in"). Connection banners use `role="alert"` for problems and `role="status"` for recovery. Toasts are in a `role="region"` with `aria-live="polite"`; errors and toasts with an action stay until dismissed.
- **Phone answers**: single choice is a `radiogroup` of `radio` buttons; multiple choice is a group of checkboxes with the limit in the group's description and the live counter in an `aria-live` region; a locked quiz answer says "Locked in".
- **Icon-only buttons** always have an `aria-label`. Decorative SVG is `aria-hidden`.
- **Language**: the root has `lang="pt-BR"` or `lang="en"` so voices and hyphenation are right.

## 5. Touch and pointer

- Minimum target 44×44px; phone answer rows 64px; phone primary button 56px; spacing between adjacent targets ≥ 8px.
- Nothing requires a gesture beyond a tap. Ranking has move-up/move-down buttons as well as drag; pin-on-image and the 2×2 grid accept a tap and offer a numeric alternative.
- No hover-only information: tooltips repeat what a label or aria-label already says.

## 6. Zoom, text size, reflow

- Application UI reflows to 320 CSS px at 400% zoom without horizontal scrolling (the showcase and phone layouts are tested at 390px).
- Text uses `rem`-based tokens in the application; phones respect the system text size. Answer labels wrap and hyphenate; they are never truncated.
- The stage is fixed 16:9 by design and scales with its container; its text is sized in `cqw`, not affected by browser text size. This is acceptable because the stage is a projection, and every stage text is also on the presenter's console and the participants' phones.

## 7. Projector legibility

Not covered by WCAG, so we set our own floor (DESIGN.md §5): at 1280×720, answer labels ≥ 24px, vote counts ≥ 18px, percentages ≥ 48px, join code ≥ 24px in the footer and ≥ 35px in the corner card. Long labels wrap, then the chart changes its layout (DATAVIZ.md §6). If no layout holds the text at that size, it shrinks and the presenter is told ("Small text"), never the room and never in silence; nothing is ever cut off. `design/tools/check-type-floor.ts` enforces this. QR codes are always dark-on-light with a quiet zone. Night is the recommended stage for dim rooms; Paper for bright rooms and projectors with weak blacks.

## 8. Honest privacy wording

Privacy copy is an accessibility issue: people decide whether to participate based on it. Only say what the implementation guarantees (see DESIGN.md §9 for the current facts).

| Allowed today | Not allowed |
|---|---|
| "Your name is optional." | "Anonymous", "completely anonymous", "no one can see your answer" |
| "The main screen shows totals, not names." | "Your answers are private" |
| "The projector never shows notes." (true since step 2b) | "Only you can see your notes": the presenter window can show them |
| "Results are hidden from the room." (the projector and phones do not receive them) | "Nobody can see the results": the presenter window receives them |
| "Your answer has not been confirmed. Keep this page open: it is sent when the connection is back, and counts if the question is still open." (the page does exactly this) | "Saved on your phone", "will be sent even if you close the page" |

When the CSV export includes participant names, the export action says so ("Includes names people gave").

## 9. Reduced motion

`prefers-reduced-motion: reduce` (or `data-motion="reduce"` on any ancestor) sets every duration token to 1ms and every stagger to 0, removes delays and stops all looping animations. The result of every animation is still shown, as an instant change. Details in MOTION.md.

## 10. How we test

1. Token build `--check` (contrast) in CI.
2. Keyboard pass of each screen in the showcase and the app: reach everything, see the focus, escape every overlay.
3. VoiceOver (iOS Safari) on the phone flows: join, single choice, multiple choice, word cloud, quiz, reconnect.
4. VoiceOver (macOS) and NVDA (Windows) on the editor and console.
5. Projector captures at 1280×720 and 1920×1080 (IMPLEMENTATION-PLAN.md, visual regression).
6. 200% and 400% zoom, and iOS largest text size, on the phone flows.
7. Colour-blind simulation (Chrome DevTools rendering) on every stage.
