# Motion

Motion in Burburinho answers something. A vote arrives, a result is revealed, a choice is confirmed, a menu opens. If nothing happened, nothing moves.

There is **one orchestrated moment per screen**: on the stage it is the reveal (dots walk to their answers); on the phone it is the confirmation (your dot joins the crowd). Everything else is short and functional.

## Tokens

All in `tokens.ts` → `--duration-*`, `--ease-*`, `--stagger-*`.

| Duration | ms | Use |
|---|---|---|
| `instant` | 80 | Press feedback, colour of a pressed key |
| `fast` | 140 | Hover, small toggles, tooltip in |
| `base` | 200 | Menus, popovers, segmented thumb, counter tick |
| `slow` | 320 | Dialogs, toasts, answer row fill, tick draw |
| `arrival` | 450 | One dot appearing (vote arrives) |
| `reveal` | 600 | Dots moving between layouts (crowd → hidden → columns) |

| Easing | Curve | Use |
|---|---|---|
| `standard` | `cubic-bezier(.2,.75,.2,1)` | Most movement: decelerates into place |
| `enter` | `cubic-bezier(0,0,.2,1)` | Things appearing |
| `exit` | `cubic-bezier(.4,0,1,1)` | Things leaving (faster than entering) |
| `pop` | `cubic-bezier(.3,1.6,.5,1)` | A dot landing: one small overshoot, never a bounce loop |

| Stagger | ms | |
|---|---|---|
| `column` | 100 | Delay between answer columns in a reveal |
| `dot` | 12 | Delay between dots inside a column |
| `dot-max` | 700 | Cap, so the longest reveal finishes in about 1.4 s whatever the room size |

## Choreography

### People arriving (the opening)

Somebody joins: a cobalt dot walks in from outside the crowd, on the side of its seat, and turns ink as it sits down (`reveal` × 1.15, `enter`). Nobody already seated moves, except when the room outgrows the circle. With nobody joining, nothing moves. With reduced motion the dot is simply there.

### Votes arriving (stage, live)

Each new response from the server adds one dot (or grows a partial dot) with `bb-arrive` (scale 0 → 1, `arrival`, `pop`). Places are fixed (DATAVIZ.md §1), so existing dots never jump when a new one lands. Broadcasts from the server are coalesced every 150 ms, so a burst of votes arrives as a ripple, not a flicker. Numbers update immediately; they never count up for effect.

### Reveal (stage, H)

Hidden → revealed: every dot keeps its identity and moves from the pool to an answer. Dots are matched to answers by where they stand, never by when they arrived, so the motion cannot tell whose answer is whose. They move (`translate`, `reveal`, `standard`), columns starting `column` ms apart, dots `dot` ms apart, capped at `dot-max`. Colour changes from neutral ink to the answer colour during the move. Answers are already in place. Percentages are in the document at once and fade in over `slow`, after three columns' delay. Bars grow from zero in the same `reveal` time; the donut fades. Revealed → hidden is the reverse with no stagger (hiding is never a show).

### Crowd → room

Before voting the stage shows the people in the room as a sunflower crowd. When the question opens, the crowd *is* the field: dots fill neutral as people answer. The unit follows the largest room seen on the slide, so nobody leaving redraws it. A window that changes size places dots at once, without motion.

### Phone

| Moment | Motion | Duration |
|---|---|---|
| Press an answer | Slot scales to .86 while pressed | `instant` |
| Single choice selected | Row fills cobalt, inner dot scales in | `slow`, `pop` for the dot |
| Multiple choice selected | Tick draws (stroke-dashoffset), row tints | `slow` |
| At the limit | Counter nudges left-right once | `slow` |
| Counter changes | New number drops 3px into place | `base` |
| Send becomes possible | Button settles from .97 | `base` |
| Confirmed by the server | Cobalt dot drops in; crowd appears dot by dot; your dot fills cobalt and a ring expands and fades | `reveal`, `arrival`, ring 1.4 s once |

### Interface

Menus and popovers fade and move 4px (`base`, `enter`); dialogs fade, rise 8px and scale from .98 (`slow`); toasts rise 10px. Exits are faster than entrances and never staggered. Page navigation does not animate.

## Loading motion

- **The murmur**: three dots rising in turn (`bb-murmur`, 1.1 s loop). It is the only spinner.
- **Skeletons** stay invisible for 300 ms (fast loads never flash), then shimmer every 1.6 s.
- Indeterminate progress slides; determinate progress transitions its width (`base`).

These are the only looping animations in the system, together with the live-status pulse.

## Reduced motion

Triggered by `prefers-reduced-motion: reduce` **or** `data-motion="reduce"` on any ancestor (the showcase toggle; a future per-presentation option).

1. Every `--duration-*` becomes 1 ms and every `--stagger-*` 0 (in `tokens.css`, generated).
2. `system.css` also removes transition delays and the keyframe animations of dots, the confirmation, the counter and the submit button, and stops every loop (murmur shows three static dots, skeletons are flat, live pulse is solid, the confirmation ring is not drawn).
3. **The end state is identical.** A reveal still happens, instantly. The confirmation still shows your cobalt dot in the crowd.

Test: the showcase with `?motion=reduce` and macOS *Reduce motion*; every state must be reachable and look the same at rest.

## Don'ts

- No entrance animations on page load, no staggered fade-up of sections or cards.
- No parallax, no scroll-triggered effects.
- No motion that delays information: numbers are correct on the first frame.
- No count-up animations on numbers.
- No bouncing or looping on interactive elements; nothing moves while someone is trying to tap it.
- Do not animate layout properties of large containers (use `translate`, `opacity`, `scale`).
