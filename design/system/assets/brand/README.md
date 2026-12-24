# Brand assets

Original vectors for Burburinho. The symbol is a speech bubble made of people: nine dots (the room) and a tail dot.
Rules for use are in [design/BRAND.md](../../../BRAND.md).

| File | Use |
|---|---|
| `logo.svg` | Primary logo: symbol + wordmark, on light grounds |
| `logo-dark.svg` | Primary logo on dark grounds (night stage, dark slides) |
| `logo-mono.svg`, `logo-mono-white.svg` | One colour: print, embossing, on cobalt or photos |
| `logo-stacked*.svg` | Square spaces: splash, social avatar, the brand board |
| `wordmark*.svg` | Horizontal wordmark alone, where the symbol already appears nearby |
| `symbol*.svg` | Standalone symbol, 24px and up |
| `symbol-16*.svg` | Optical symbol for 16–23px: whole-pixel geometry |
| `favicon.svg` | Browser tab; switches to light dots in dark mode |
| `app-icon.svg` | App icon source (rounded), white crowd on cobalt |
| `app-icon-square.svg` | Full-bleed square for platforms that apply their own mask (iOS) |
| `app-icon-maskable.svg` | Android maskable: crowd inside the 80% safe zone |
| `app-icon-dark.svg`, `app-icon-light.svg` | Alternates for dark and light launchers or marketing |
| `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Raster exports |
| `site.webmanifest` | Web app manifest pointing at the icons |

Suffixes: none = brand colours on light, `-dark` = for dark grounds, `-mono` = ink only, `-mono-white` = white only.

## How the files were made

- The wordmark is outlined from Bricolage Grotesque (SIL OFL 1.1) at weight 800, optical size 48, tracking −0.035em,
  shaped with HarfBuzz so kerning is the font's own. The dot of the i is replaced by a circle of 0.2em in cobalt,
  centred on the dotless ı stem and sitting where the font's own dot sits.
  The same path ships in `design/system/components/wordmark-path.ts`, so the UI and the files never drift.
- Symbol geometry (32-unit grid): dots r 3.3 at x ∈ {8, 16, 24}, y ∈ {7, 15, 23}; tail r 2.3 at (3.6, 29.2).
  Optical 16 grid: dots r 2 at x ∈ {4, 9, 14}, y ∈ {2, 7, 12}; tail r 1 at (1, 15).
- PNGs are rendered from the SVGs with headless Chrome at 512px and downscaled with `sips`.

To regenerate after a change (needs Python with `fonttools`, `brotli` and `uharfbuzz`, e.g. in a throwaway venv):

```bash
python tools/outline.py ../fonts/bricolage-grotesque/bricolage-grotesque-latin-opsz-normal.woff2 tools/wordmark.json
python tools/generate.py
```

Then re-export the PNGs and update `components/wordmark-path.ts` from `tools/wordmark.json`. Never edit outlined paths by hand.

The app serves `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `app-icon.svg` and `site.webmanifest` from the repository's `public/` folder (Vite copies it to the site root). Those are byte-for-byte copies of the files here; after regenerating, copy them again. `src/web/common/public-assets.test.ts` fails if they drift.
