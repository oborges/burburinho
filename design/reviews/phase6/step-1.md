# Phase 6 · Step 1 · Foundations

Date: 2026-12-18. Scope: `design/IMPLEMENTATION-PLAN.md` step 1, plus the answer-row contrast fix asked for at Phase 6 approval.
Goal: the design system loads in production with **no visible change** to any existing screen.

## Changes

| File | Change |
|---|---|
| `vite.config.ts` | Alias `@bb` → `design/system`. No new plugins. |
| `tsconfig.json` | Same alias in `paths`, for the type checker. |
| `src/web/common/styles.css` | `@import` of `fonts.css`, `tokens.css`, `system.css` at the top. Legacy rules untouched and still win: the system only adds custom properties and `bb-` classes. |
| `index.html`, `app.html` | SVG favicon, Apple touch icon, web manifest. `lang="en"` kept (see deviations). |
| `public/` (new) | `favicon.svg`, `apple-touch-icon.png`, `icon-192/512.png`, `icon-maskable-512.png`, `app-icon.svg`, `site.webmanifest`: byte copies of `design/system/assets/brand/`, served at the site root. |
| `src/server/index.ts` | One static-file MIME entry: `.webmanifest` → `application/manifest+json`. No behavioural change. |
| `src/web/common/i18n.ts` (new) | `t()`, `tn()` (plurals through `Intl.PluralRules`), `formatNumber()`, EN and pt-BR dictionaries; locale from `?lang=` or `navigator.languages`. Not yet used by any screen. |
| `package.json` | `npm test` runs every `src/**` and `design/system/**` test. |
| `design/system/components/system.css` | **Bug fix**: hover no longer overrides a selected answer row (below). |
| Tests (new) | `src/web/common/i18n.test.ts`, `src/web/common/public-assets.test.ts`, `design/system/components/answers-contrast.test.ts`. |
| Tooling (new) | `design/tools/chrome.ts` (headless Chrome over CDP, no dependencies), `design/tools/pngdiff.ts` (PNG decode and pixel diff with `node:zlib`). |

## Answer-row contrast regression

`.bb-answers button:hover:not(:disabled)` painted the neutral surface behind a **selected** single-choice row, while the row kept its white text: white on `#FCFBF8`, a ratio of **1.03:1**, while the pointer stayed on the row. Locked (disabled) rows hit the same rule because locking uses `aria-disabled`, not `disabled`.

Fix: the neutral hover applies only to `:not(.is-on):not(:disabled):not([aria-disabled="true"])`. A selected single-choice row darkens to `--color-accent-hover` on hover; a selected multiple-choice row deepens to cobalt 100. Locked rows don't react to hover.

Regression coverage: `answers-contrast.test.ts` renders the real `AnswerOptions` with the real stylesheet in headless Chrome at 390×844. It forces `:hover`, `:focus-visible` and `:active` through the DevTools protocol, so the browser's own cascade decides. Then it reads the **computed** colours, composited through ancestors, and checks:

- label and letter text ≥ 4.5:1 on the painted row
- the selected dot, or the checkbox and its tick, ≥ 3:1
- the focus ring ≥ 3:1

| State | Single | Multiple |
|---|---|---|
| Selected · rest / hover / focus-visible / active / hover + focus-visible | ✓ | ✓ |
| Selected · disabled (locked) · same five states | ✓ | ✓ |
| Unselected · same five states, enabled and locked | ✓ | ✓ |
| Selected + hover differs from unselected + hover | ✓ | ✓ |

42 tests. Against the old stylesheet, 6 fail (single selected hover, hover + focus, and locked hover, active, hover + focus, plus the explicit regression check). With the fix, all 42 pass.

## Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` (production) | Clean |
| `npx tsc -p design/prototypes/tsconfig.check.json` | Clean (known concept-d CSS-import lines excluded, as before) |
| `node design/system/tokens/build.ts --check` | 113 contrast pairs, 0 below target |
| `npm test` | 63 tests, 63 pass |
| `npx vite build` | OK. Six woff2 files hashed into `dist/assets`; icons and manifest at the `dist` root |
| Production server (`NODE_ENV=production`, throwaway DB) | `/`, `/app`, icons, manifest (`application/manifest+json`) and a hashed font all 200 with correct types |
| Local container build (Podman, never pushed) | Image has the 6 fonts and all icons under `dist/`; no `.deploy-secrets`. Image deleted afterwards |
| Visual diff, 40 captures before and after | 38 pixel-identical. 2 differ by 0.6–0.7%: `12b-mobile-join-code-entered` at 375 and 390, where only the typed join code differs (it is new on every run). **No visual change.** |
| Phone at 390×844 (browser emulation with touch) | No horizontal overflow on join or dashboard; Tab order is code field, then Join; focus visible |
| Font cost | 0 font requests on existing screens: `@font-face` downloads only when a screen uses the families, from step 2 on |
| Console | No errors on fresh loads (two module-MIME errors were from the moment the dev server restarted) |

Captures: `design/screenshots/phase6/step1/before/` and `after/` (dashboard, editor, slide menu, quiz editor, results tabs at 1920, 1440 and 1280; phone join at 390 and 375).
Compare: `node design/tools/pngdiff.ts design/screenshots/phase6/step1/before design/screenshots/phase6/step1/after`.

Comparison with Concept D: not applicable yet. This step changes nothing on screen; the first visible comparison is step 2 (stages).

## Deviations from the plan

1. **No font preload yet.** Preloading fonts that no screen uses makes Chrome warn and spends phone bandwidth for nothing. The preloads move to step 2, where the stage starts using the families.
2. **No `theme-color` yet.** The audience page follows the presentation's theme, which can be dark (Night) or light. A fixed colour would tint the phone's browser chrome wrong on half the themes. Step 2 sets it from the stage.
3. **`lang` stays `en`** until screens are translated (step 10). Switching it now would make screen readers read English text with a Portuguese voice.
4. **Icons live in `public/`** as copies, not imported from `design/system`. The manifest's icon paths must be stable root URLs, which Vite's hashed asset pipeline doesn't give. A test keeps the copies identical to the brand masters.
5. **One line in `src/server/index.ts`** (manifest MIME type). It's static file serving only, not product behaviour.

## Functional regressions

None found. No route, socket message, stored data or screen changed.

## Known cost

`system.css` and `tokens.css` now ship to every page, about 13 kB gzipped in the shared CSS chunk, before any screen uses them. That is accepted for step 1; it pays off as screens migrate.

## Notes for the next steps

- `.dockerignore` doesn't exclude `design/screenshots/`, so a container build sends those PNGs as build context. Harmless, just slower; left unchanged because it is a deployment file.
- Projector privacy was asked to come early. The proposal is to pull step 6b (projector role, server-side serialization, isolation tests) forward to right after step 2. It is a server change, independent of the console visuals.
