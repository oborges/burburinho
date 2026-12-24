# Brand

*Burburinho* (Brazilian Portuguese): the murmur of a crowd, the buzz in a room when everyone is talking at once. The product turns that murmur into something everyone can see.


**Collective Dots is a core part of the identity** (approved 2026-12-19). One person is one dot, votes move dots, and the result is the crowd itself. It is preserved in every later step: never replaced by a generic chart style, never used as decoration, and never drawn with numbers it does not represent.

## The symbol

A speech bubble made of people. Nine dots in a 3×3 grid are the room; the small dot at the lower left is the bubble's tail, the moment the room speaks. In colour, the centre dot is cobalt: the collective answer at the heart of the crowd.

```
●  ●  ●
●  ◉  ●        ◉ = cobalt in colour versions
●  ●  ●
•
```

- **Geometry (32-unit grid):** dots r 3.3 centred at x ∈ {8, 16, 24}, y ∈ {7, 15, 23}; tail r 2.3 at (3.6, 29.2).
- **Optical 16px version** (`symbol-16*.svg`, `<Symbol optical>`): whole-pixel geometry on a 16 grid, 4px dots at x ∈ {4, 9, 14}, y ∈ {2, 7, 12}, tail r 1 at (1, 15). Used automatically below 24px. Verified legible as a 16px favicon in a browser tab.
- **Minimum sizes:** symbol 16px (optical), logo 80px wide on screen / 20 mm in print, wordmark alone 64px wide.
- **Clear space:** the height of one dot row (⅓ of the symbol height) on every side.

## The wordmark

`burburinho`, lower case, outlined from Bricolage Grotesque ExtraBold (wght 800, opsz 48, tracking −0.035em, the font's own kerning). The dot of the **i** is a cobalt circle: the same dot as the symbol, the one person who just spoke. The outlined path ships in `components/wordmark-path.ts` and the SVG files; it is never typeset live, so it renders the same everywhere.

## Files

All in `design/system/assets/brand/` (details and regeneration in its README).

| Asset | Light ground | Dark ground | One colour |
|---|---|---|---|
| Primary logo (symbol + wordmark, horizontal) | `logo.svg` | `logo-dark.svg` | `logo-mono.svg`, `logo-mono-white.svg` |
| Stacked logo | `logo-stacked.svg` | `logo-stacked-dark.svg` | `logo-stacked-mono*.svg` |
| Wordmark | `wordmark.svg` | `wordmark-dark.svg` | `wordmark-mono*.svg` |
| Symbol | `symbol.svg` | `symbol-dark.svg` | `symbol-mono*.svg` |
| Symbol, 16px optical | `symbol-16.svg` | `symbol-16-dark.svg` | `symbol-16-mono*.svg` |
| Favicon | `favicon.svg` (switches with `prefers-color-scheme`) | | |
| App icon | `app-icon.svg` (rounded), `app-icon-square.svg` (full bleed for iOS), `app-icon-maskable.svg` (Android safe zone), `app-icon-dark.svg`, `app-icon-light.svg` | | |
| Raster | `apple-touch-icon.png` 180, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | | |
| Manifest | `site.webmanifest` | | |

In React use `<Logo>`, `<Wordmark>`, `<Symbol>` from `design/system/components/brand.tsx` (tones: `brand`, `inverse`, `mono`).

## Colour

| Name | Hex | Role |
|---|---|---|
| Ink | `#15171F` | The crowd, the wordmark, text |
| Cobalt | `#1F44D6` | The one who speaks: the i-dot, the centre dot, the primary action |
| Paper | `#F3F1EC` | Warm ground |
| Night | `#101634` | Dark ground (Night stage, dark logo backgrounds) |
| Night cobalt | `#8CA2FF` | Cobalt on dark grounds |

## Use

Do:

- Place the logo on paper, white, night or cobalt (mono white on cobalt).
- Use the stacked logo for square spaces only.
- Use the optical symbol for anything under 24px.

Don't:

- Recolour the dots individually, add colours, or make the crowd multicoloured.
- Rearrange, rotate, outline, shadow, or animate the symbol's dots into other shapes. (The confirmation crowd and empty states use *dots*, not the symbol.)
- Set "burburinho" in a live font as a substitute for the wordmark.
- Put the logo on photos without a solid tile behind it.
- Capitalise the wordmark. In running text the name is written **Burburinho**.

## Icons

`components/icons.tsx`: one set drawn for Burburinho on a 16-unit grid, 1.5 stroke, round caps and joins, no fills except dots. Icons accompany a label; an icon-only button always has an accessible name and a tooltip. Emoji are not interface icons. Production still uses some today; see IMPLEMENTATION-PLAN.md. Emoji remain as *content* where the person chose them (audience reactions, avatars).

## Illustration

There is one illustration language: dots. Empty states, the confirmation crowd and the hero are arrangements of dots (sunflower crowds, grids, a single cobalt dot). No people illustrations, no 3D, no stock photography.

## Voice

Warm, direct, brief. Burburinho talks like a good facilitator: says what is happening, what to do next, and gets out of the way.

| Instead of | Write |
|---|---|
| Submit | Send answer |
| Oops! Something went wrong 😕 | Not saved. Your next edit tries again. |
| Your responses are completely anonymous | Your name is optional. The main screen shows totals, not names. |
| Engage your audience like never before | Ask a question, show the room its answer. |
| Responding closed | Voting is closed |

Portuguese is first-class, written for Brazil (você, informal, no Portugal spellings), and checked for length in every layout.
