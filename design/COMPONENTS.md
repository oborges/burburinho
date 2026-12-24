# Components

Every reusable component lives in `design/system/components/`, is exported from `index.ts`, is styled in `system.css` with the `bb-` prefix using tokens only, and is shown with its states in the showcase. React 19 + TypeScript + native CSS; no component library.

**Conventions**

- Every user-visible string is a prop (labels, counters, announcements) so EN and PT are passed in by the app. English defaults exist only as a fallback.
- Controlled components (`value` + `onChange`) for anything the app stores; native elements underneath (`<button>`, `<input>`, `<dialog>`, `<select>`).
- `className` is accepted on layout-level components only; components do not take arbitrary style overrides.
- Disabled means "not available now" and always has a visible reason nearby; read-only uses `readOnly`.
- No component fetches data or opens sockets. Containers in `src/web` do that.

Status legend: **✓ built** (in the system and showcase) · **◐ partial** (built, Phase 6 work listed) · **○ to build** (specified, not built).

## Brand · `brand.tsx`, `icons.tsx`

| Component | Status | Props | Notes |
|---|---|---|---|
| `Logo` | ✓ | `size`, `tone: brand \| inverse \| mono`, `stacked` | Symbol + outlined wordmark |
| `Wordmark` | ✓ | `height`, `tone`, `label` | Never typeset; uses `WORDMARK` path |
| `Symbol` | ✓ | `size`, `tone`, `optical` (default below 24px), `label` | Decorative unless `label` |
| `Icon` | ✓ | `name: IconName`, `size`, `label` | 16-grid, 1.5 stroke. `aria-hidden` unless `label` |

## Controls · `controls.tsx`

| Component | Status | Key props | States | Rules |
|---|---|---|---|---|
| `Button` | ✓ | `variant: primary \| secondary \| ghost \| danger`, `size: s \| m \| l \| touch`, `icon`, `iconAfter`, `kbd`, `loading`, `full` | hover, focus, pressed, disabled, loading (label kept for width, murmur shown, `aria-busy`) | One `primary` per view. Label = verb + object. |
| `IconButton` | ✓ | `icon`, `label` (required), `pressed`, `variant`, `size` | + pressed (`aria-pressed`) | Tooltip = label |
| `Kbd` | ✓ | `tone` | | Key hint, not interactive |
| `LoadingDots` | ✓ | `size`, `label` | | The murmur; the only spinner |
| `TextField`, `TextArea` | ✓ | `label`, `hint`, `error`, `optional` (bool or text), `counter {value,max}`, `icon`, `hideLabel` | focus, error (`aria-invalid`, message linked), disabled, read-only | Error replaces hint and says how to fix |
| `CodeInput` | ✓ | `value`, `onChange`, `label`, `hint`, `error` | | 8 digits, accepts spaces, numeric keyboard, shows `4821 7305` |
| `SearchField` | ✓ | `label`, `shortcut` | | |
| `Select` | ✓ | `label`, `options`, `hideLabel` | | Native select |
| `Checkbox` | ✓ | `label`, `description` | checked, focus, disabled | Square |
| `RadioGroup` | ✓ | `label`, `value`, `options {value,label,description}` | | Round; one tab stop, arrows |
| `Switch` | ✓ | `label`, `checked`, `onChange`, `description` | on, off, disabled | `role="switch"`; takes effect immediately |
| `Segmented` | ✓ | `label`, `value`, `options`, `size` | | 2–6 short options; arrows |
| `InlineSelect` | ✓ | `label`, `options`, select props | hover, focus | A setting inside a sentence. Native select, as wide as its phrase. Only for settings that also exist as a normal control |
| `NumberInput` | ✓ | `value`, `onCommit`, `inline`, `label`, input props | focus | Hands over on Enter, on blur or 0.9 s after the last key, so a half-typed number never acts |
| `Badge` | ✓ | `tone: neutral \| accent \| live \| success \| warning \| danger`, `dot` | | Status only |
| `Chip` | ✓ | `onRemove`, `removeLabel` | | Removable value (words sent) |

## Overlays · `overlays.tsx`

| Component | Status | Key props | Behaviour |
|---|---|---|---|
| `Menu` | ✓ | `label`, `items[] {id,label,icon,kbd,danger,disabled,onSelect}` or `"separator"` or `{heading}`, `trigger(props)`, `align` | Arrows, Home/End, typeahead; Esc and outside click close and return focus. Opens upwards near the bottom of the window |
| `Dialog` | ✓ | `open`, `onClose`, `title`, `description`, `actions`, `size` | Native `<dialog>`, focus trapped and restored, Esc closes |
| `ConfirmDialog` | ✓ | `title`, `description`, `confirm`, `cancel`, `tone: danger` | Danger focuses Cancel. Title states the consequence with numbers ("Clear 126 responses on this slide?"). Replaces production's `window.confirm`. |
| `useToasts` + `ToastRegion` | ✓ | `push({text, tone, action})`, `regionLabel`, `closeLabel` | Polite live region; errors and toasts with an action persist until dismissed; others 4 s |
| `CommandPalette` | ✓ | `open`, `commands[] {id,label,group,icon,kbd,run}`, `placeholder`, `empty` | ⌘K; combobox + listbox; accent-insensitive search (`acao` finds "Ação") |

## Navigation · `navigation.tsx`

| Component | Status | Notes |
|---|---|---|
| `TopBar` | ✓ | `start`, `middle`, `end` slots; `<header>` landmark |
| `SideNav` | ✓ | `items {id,label,icon,count}`, `current`, `footer`; `aria-current="page"` |
| `Tabs` | ✓ | `tabs {value,label,count}`; tablist with arrows. `id` names the panels: `${id}-${value}-panel` |
| `Breadcrumbs` | ✓ | Last item is the current page |
| `Toolbar`, `ToolbarButton` | ✓ | `tone: light \| dark` (dark = presenter dock); one tab stop, arrows; wraps when narrow; `showLabel=false` keeps the name for assistive tech. A divider is `<i className="bb-toolbar-sep" />` |
| `StatusBar` | ✓ | Editor footer: position, shortcuts, `SaveStatus` |

## Presentation · `presentation.tsx`

| Component | Status | Notes |
|---|---|---|
| `Stage` | ✓ | The only element that sets a stage theme, and one size container (`cqw` and `cqh`). Never nested. `fit="slide"` (default) owns the 16:9 ratio; `fit="fill"` covers the projector window without letterbox. `theme` accepts new and legacy ids; `label` makes it `role="img"` for previews |
| `StageQuestion` | ✓ | Steps size down above 70 / 110 / 160 characters; clamps at 4 lines past 160. `flow`: part of a column layout, never clamped (production slides). `as`: `p`, `h1`, `h2`. `size="title"`: text slides. `placeholder`: example text in the editor |
| `ThemePicker` | ✓ | `label`, `value`, `options` (id, name). A swatch in the colours of each stage; arrows move and choose. The name is a label and tooltip: print the chosen one beside it |
| `SlideThumbnail` | ✓ | Renders the real slide; `current`, `live`, `kind`, `kindIcon`, `flag` (a problem, in words), `tabIndex` (one tab stop per list), `liveLabel`, `onScreenLabel` |
| `JoinCode` | ✓ | `4821 7305`, tabular, `size: s \| m \| l \| stage` |
| `QRCode` | ✓ | Uses the existing `qrcode` dependency; single SVG path; always ink on a light tile with quiet zone |
| `JoinCard` | ✓ | `variant: corner` (on slides: one column, at most 12% of the stage) · `opening` (under the title while people gather) · `large` (J, covers the slide for a moment) · `inline` (share dialog); always host + code in text with the QR |
| `StageFooter` | ✓ | Host, code, "126 of 148" meter; who is here on slides nobody answers; says when responses are closed |
| `Opening` | ✓ | Title, how to join, the crowd. The screen before slide 1, and the closing after the last. Never a slide type |
| `GatheringCrowd` | ✓ | One dot per person who joined, the first in cobalt. People walk in from outside; it moves only when somebody joins. Receives a number and nothing else |
| `LiveStatus` | ✓ | `live \| reconnecting \| offline \| ended \| idle`, text always shown |
| `SessionClock` | ✓ | Elapsed time, `role="timer"` |
| `ConsoleStats` | ✓ | People here, responses, time on slide, voting state |
| `SpeakerNotes` | ✓ | Console only. `privacy` prop says where the notes are visible. The projector never receives them |
| Presenter dock | ✓ | In `src/web/app/Present.tsx`: `Toolbar tone="dark"` over the stage view, for presenting on one screen. It leaves after three seconds and never offers notes |
| Countdown | ✓ | In `src/web/app/RoomStage.tsx`, part of the stage (`bb-stageclock`): 1–5 min, 30 s, 10 s; text always shown |
| Reactions layer | ✓ | In `src/web/app/RoomStage.tsx`: floating reactions; with reduced motion they appear in place |
| Keyboard shortcuts | ✓ | In `src/web/app/Present.tsx`: a `Dialog` listing the keys (ACCESSIBILITY.md §3) |

## Data visualization · `dataviz*.tsx`, `dots.ts`, `chart-text.ts`, `chart-fit.ts`

Rules in [DATAVIZ.md](DATAVIZ.md). Every chart fills its parent's height, takes `text` (`EN_CHART`, `PT_CHART` or `chartText(locale)`), and must sit inside a `Stage`.

| Component | Status | Notes |
|---|---|---|
| `ChoiceChart` | ✓ | `chart: dots \| bars \| donut`, `answers`, `results` (`null` while hidden), `responded`, `joined`, `multiple`, `numbers`, `highlight`, `verdict`, `live`. Keep it mounted through the reveal; key it by slide |
| `CrowdField` | ✓ | Waiting room, hidden results of any other type, nobody has answered. Receives totals only |
| `WordCloud`, `ResponseCards`, `QuestionList`, `Leaderboard` | ✓ | What people wrote, and the quiz standings |
| `ScaleChart`, `RankingChart`, `GuessStrip`, `PointsSplit`, `GridChart`, `PinChart` | ✓ | Charts with axes. `empty` is the line shown before the first answer |
| `StageNote` | ✓ | A large statement: accepted answer, empty slide in the editor |
| `ResponseMeter`, `MiniDots` | ✓ | Small counts beside a number |
| `StageClock` (`presentation.tsx`) | ✓ | Seconds left on a quiz question |
| `useChartFit(deps, steps)` | ✓ | Makes room for text: smaller down to the floor, then the next layout in `steps` (`data-step`), then `data-tight`, which the presenter's notice reads |
| `useCloudFit`, `useShown` | ✓ | Draw what fits and report how many, so the rest can be counted |

## Audience · `audience.tsx`

| Component | Status | Notes |
|---|---|---|
| `PhoneShell` | ✓ | The whole phone page: theme of the presentation, symbol, title, position, one place for the connection banner. Content classes `bb-phone-*` work only inside it |
| `AnswerOptions` | ✓ | `mode: single` (radios, solid fill) / `multiple` (checkboxes, tick, light fill), `max`, `counter(n,max)`, `disabled` + `lockedLabel` for quizzes, `tapOnly` where choosing is final: every single choice on the phone, quiz or not (arrows move without choosing). At the limit taps are refused and the counter nudges. |
| `SubmitBar` | ✓ | Sticky bottom, thumb reach; optional `room` (meter), `note` and the one action; `sending` shows the murmur |
| `PhoneCrowd` | ✓ | The room as dots, same seats as the projector, this person's dot ringed. Above 200 people a dot is several people and the text says so |
| `ConfirmationCrowd` | ✓ | Only after the server confirmed. What was answered, how many answered, never the split |
| `QuizTimer` | ✓ | Seconds left, warning under 5 s, number always printed; `aside` for the points |
| `ConnectionBanner` | ✓ | `reconnecting` (keeps answer, retry now) · `offline` · `restored` |

## Phone inputs · `audience-inputs.tsx`

None of them has a value before somebody gives one.

| Component | Status | Notes |
|---|---|---|
| `ScaleInput` | ✓ | One button for each step: one row up to 7, two up to 14, a slider above. `clearable` when it may be left out |
| `SliderRow` | ✓ | Range with a 28px thumb; hollow until moved |
| `RankInput` | ✓ | Tap in order; then up, down, remove. No dragging needed |
| `PointsInput` | ✓ | Steps of 5, hold to repeat, type a number; never over the budget |
| `PlacePad`, `PlaceList` | ✓ | Tap, drag, or arrow keys through two hidden sliders. For the 2×2 grid and the image pin |
| `VoteList` | ✓ | Texts with a vote button; `voted` is what the server confirmed, `waiting` a tap it has not; `closed` for answered questions |
| `Reactions` | ✓ | Audience emoji bar; 52px targets, named buttons |

## Feedback · `feedback.tsx`

| Component | Status | Notes |
|---|---|---|
| `Skeleton` | ✓ | `line \| block \| thumb \| circle`; invisible for 300 ms |
| `Loading` | ✓ | Murmur + label, for full areas |
| `EmptyState` | ✓ | Dot art (`crowd \| search`), title, body, actions, `compact` for stages |
| `Banner` | ✓ | `info \| success \| warning \| danger`, optional action and dismiss |
| `ErrorState` | ✓ | Whole-screen error (404 code, closed session); `main` when it is the page's only heading |
| `SaveStatus` | ✓ | `saving \| saved \| offline \| error` with copy that matches production's save behaviour |

## Adding a component

1. Check that an existing component cannot do it with a prop.
2. Build it in `components/`, tokens only, strings as props, keyboard and screen reader behaviour per ACCESSIBILITY.md.
3. Add it to `index.ts`, to the showcase with every state, and to this file.
4. Run the checks in DESIGN.md §12.
