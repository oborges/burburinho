# Art direction, round 1

These are three independent visual directions for Burburinho. Each one is built as four working screens and uses the same sample data. They build on an audit of the first version and [../RESEARCH.md](../RESEARCH.md).

Nothing here touches the application. The prototypes live only in this folder, share a small data and hooks module, and have their own Vite config. Their build output goes to `.design-env/`.

## Run them

```bash
npx vite --config design/prototypes/vite.config.ts
```

- **Comparison page:** http://127.0.0.1:4340/
  - Switch concepts with 0–3 and screens with W / E / L / P, or use the buttons at the top.
  - Every frame is the working prototype: you can type, vote and present inside it.
- **Single concept:** http://127.0.0.1:4340/concept-a/#live, with `#workspace`, `#editor`, `#live` or `#mobile`.
  - Add `?still` to freeze the end state.
  - Concept B also accepts `?wing` to open the presenter console.
- **Screenshots:**

  ```bash
  node design/prototypes/capture.ts
  ```

  This writes 51 PNGs to `design/screenshots/prototypes/`:
  - Every screen at 1920, 1440 and 1280, and the phone screens at 390 and 375.
  - The workspace and editor at 390.
  - Extra states: votes arriving, the answered phone, and B's presenter console.

## Shared across all three

| Item | Value |
|---|---|
| Presentation | Cloud & AI Strategy 2027 |
| Question | Which technology will have the greatest impact on your organization? |
| Results | Generative AI 52, Hybrid Cloud 34, Quantum Computing 14, Cybersecurity 26 |
| Totals | 126 responses from 148 participants |
| Join | burburinho.app, code 4821 7305 (placeholder domain; the QR codes are real and encode the URL) |

Every live screen streams the same 126 votes in the same seeded order, fast at first and trickling at the end the way a real room does. Every editor shares its edits with that concept's live and phone screens during the browser session. A few rules from RESEARCH.md hold in all three:
- Options are identified by letters, not colour alone.
- The way to join is always on the stage.
- Every colour pair was measured against WCAG; the numbers are below.
- Motion is switched off under `prefers-reduced-motion`.

---

## A · Editorial Playful

**Idea: a crowd of dots.** Each answer is a dot that drops into its option's column. The columns are the chart, so a result is literally a group of people. The logo is the same idea: nine dots of different weight, with the centre one in cobalt as the signal the room produces.

| | |
|---|---|
| **Type** | Bricolage Grotesque for display: condensed width for numerals, large optical size for questions. DM Sans for text. |
| **Colour** | Warm paper `#F6F3EB`, blue-black ink `#14161F`, cobalt `#1F44D6`. Data colours: cobalt, ruby `#C21F5B`, green `#0B7655`, ochre `#8C5A00`, all 5:1 or better on paper. Yellow `#FFCE3D` appears only as a highlight behind ink. |
| **Layout** | Swiss grid, flush left, heavy rules. The workspace treats the live presentation as the lead story and the others as captioned previews. |
| **Signature** | Slide settings are written as a sentence with editable words: "People can choose **one answer**. Results appear as **columns of people**, labelled with **percentages**." |
| **Microinteractions** | Dots drop in with a spring, and the newest one flashes a yellow ring. On the phone, your own dot lands last, in yellow. The join panel opens large while the room fills and shrinks to a ticket once voting is under way (press J). |

**Strengths**
- It is the warmest of the three and the most readable for people who aren't designers.
- The dot columns explain themselves: you can count people. They also make small differences, such as 34 vs 26, visible as shapes.
- The settings sentence turns configuration into plain language. It's the most original editing idea across the three concepts.

**Tradeoffs**
- At more than about 400 people, the dots must be grouped (1 dot = 5 people) and the chart loses some immediacy.
- The playful tone may feel light in a board meeting. It can be toned down by dropping the yellow and the spring motion.
- A warm off-white palette is common in current AI-generated design. This one avoids the usual terracotta pairing and relies on cobalt, but it is the closest of the three to a familiar look.
- The settings sentence needs care as options grow; past about five settings it needs a second sentence or a "more" disclosure.

---

## B · Precision Studio

**Idea: a quiet, exact instrument.** Neutral surfaces, a single typeface, and one emerald that only ever means live, selected or leading. Slides use a dark graphite theme, so the editor shows exactly what the projector will.

| | |
|---|---|
| **Type** | Geist in one family, with tabular figures and tight tracking for headings. |
| **Colour** | Neutral greys and white surfaces. The graphite stage is `#1C1D21` with off-white text at 15:1. Bars are a neutral grey at 5.3:1, and the leader is emerald `#3FD49A` at 8.9:1. The interface emerald is `#0A7451` (5.8:1 on white). |
| **Layout** | Three panes: slide list, canvas and inspector. The workspace is a sortable table with a preview inspector, not a grid of cards. |
| **Signature** | Everything works from the keyboard. ⌘K opens the command menu, ↑/↓ moves between slides, ⌫ deletes the selected answer, ⌘↵ starts presenting, and Space, R, J and P control the live screen. A toolbar appears on the canvas next to the selected answer. |
| **Microinteractions** | Bars ease to their new width as votes arrive, and a response meter in the footer fills up. Hide and reveal results with R. P opens the presenter console with timer, next slide, notes and room counts. |

**Strengths**
- It is the most professional, the fastest for repeat users, and the safest choice for corporate audiences.
- Using a single highlight on the leading answer makes results readable instantly from the back row.
- The presenter console solves the audit's "controls on the projected screen" problem cleanly.

**Tradeoffs**
- It is the least memorable of the three. Its quality shows over weeks of use, not in a screenshot, so it puts little personality on stage.
- Dense controls and shortcuts suit regular users more than a teacher who presents twice a term.
- Its restrained productivity-tool look is common among modern SaaS tools, so Burburinho's identity would have to come from somewhere else, such as the slide themes or the motion.

---

## C · Bold Collective

**Idea: every answer owns a shape and a colour, everywhere.** A is a yellow circle, B a pink square, C a blue triangle and D a mint half-disc. The same shape is the button on the phone, the result on the stage and the icon in the workspace. Results are shapes sized so that their area matches the vote count, arranged like a poster.

| | |
|---|---|
| **Type** | Archivo across its full width range: condensed (62) and black for questions and numerals, expanded (110–125) for labels. |
| **Colour** | True black stage. Yellow `#FFD23F`, pink `#FF5FA2`, blue `#4D8DFF` and mint `#3DDC97`, all 6.5:1 or better on black and with black text. The workspace is white with black ink and thick 3px rules. |
| **Layout** | Asymmetric. The vote count is anchored bottom-left, the shapes form an uneven skyline, and the join ticket is a yellow block. The workspace reads like a conference programme. The editor puts the stage first, with a filmstrip and large choosers. |
| **Signature** | Shapes whose area matches the vote count, and full-bleed colour tiles on the phone. After you vote, the whole screen turns your answer's colour and shows "You +51". |
| **Microinteractions** | Shapes grow with a spring and bump when a vote lands. Workspace rows flood with their colour on hover. The answered phone screen grows your shape behind the count. |

**Strengths**
- It has the strongest stage presence and the most distinctive brand character. Recognising an answer by shape works across the room, across languages, and for colour-blind participants.
- The phone experience is the most fun and the easiest to hit with a thumb.
- It is clearly built for conferences, workshops and classrooms, as the brief asked.

**Tradeoffs**
- Area is harder to compare precisely than length. 34 against 26 reads less exactly than it would as bars, which is why Bars is offered as a choice in the editor.
- With more than four options, the shape set needs to grow (a hexagon, a diamond) and colours repeat.
- It is loud for a 10-person team meeting.
- A true black stage on some projectors loses the edge of the slide. A lifted-black variant would be needed.
- Heavy condensed type needs careful fitting for long questions in Portuguese and Spanish.

---

## Side-by-side

| | A Editorial Playful | B Precision Studio | C Bold Collective |
|---|---|---|---|
| **Best room** | Classrooms, all-hands, workshops | Corporate, recurring meetings, power users | Conferences, events, education |
| **Stage legibility** | High | Highest (one highlight) | High, poster-like |
| **Brand memorability** | High | Low | Highest |
| **Editing model** | On the slide, plus settings as a sentence | Canvas, inspector, keyboard | Stage first, with big choosers |
| **Exact comparison** | Good (count the dots) | Best (bars) | Weakest (area) |
| **Scales to 1,000+** | Needs dot grouping | As is | As is |
| **Risk** | Too gentle | Too generic | Too loud |

## Colour pairs measured

Each figure is a WCAG contrast ratio.

| Concept | Pairs |
|---|---|
| **A** | ink on paper 16.3 · secondary text 7.5 · cobalt 6.6 · ruby 5.2 · green 5.1 · ochre 5.3 · white on cobalt 7.4 · white on ruby 5.8 · white on green 5.6 · white on ochre 5.9 · ink on yellow 12.2 |
| **B** | secondary text on white 6.4 · tertiary 4.0 (non-essential only) · emerald 5.8, and 5.0 on its tint · graphite text 15.2 · graphite secondary 7.0 · bar fill 5.3 · leader 8.9 |
| **C** | grey on black 11.2 · secondary on white 8.5 · yellow 14.5 · pink 7.4 · blue 6.6 · mint 11.9 (each the same against black text on the fill) |

## Not done in this round

- The prototypes load fonts from Google Fonts. A shipped version would self-host the OFL files.
- Only slide 2 has working editing controls. The other slides render real previews.
- Prototype state lives in `sessionStorage`. It isn't connected to the server.
- Contrast was measured, but nothing has been tested on a real projector yet.

---

# Round 2 · Concept D, Burburinho

Concept D is a refinement round. It takes A's identity, B's working tools, and C's energy on the audience phone. It is not three interfaces stitched together: it has its own type scale, geometry, motion and controls. Everything lives in `concept-d/`, and the other three concepts are unchanged.

## Where to look

- **Comparison page:** press 4, or use **All four**. D's note on that page links to every extra screen.
- **Standalone:** start at http://127.0.0.1:4340/concept-d/#brand. A neutral bar in the bottom-left corner switches between screens, toggles **PT-BR** and **Long copy**, and sets the room size (10 to 5,000) on the live screens.

| Screen | Hash |
|---|---|
| Identity board | `#brand` |
| Workspace | `#workspace` |
| Editor | `#editor` |
| Projector | `#live` |
| Presenter console | `#presenter` |
| Audience phone | `#mobile` |
| Every phone state | `#phones` |
| Results report | `#results` |

URL options for the live screens:

| Option | Effect |
|---|---|
| `?slide=0…8` | Show a specific slide |
| `?hidden` | Start with results hidden |
| `?bars` | Bars instead of dots |
| `?theme=night` | Night stage |
| `?n=5000` | Room size |
| `?join` | Large join code |
| `?clean` | No presenter dock |
| `?still` | Final state, no animation |

**Linked tabs:** open `#presenter` in one tab and `#live` in another. The console drives the projector through `localStorage`, the way the real app would through its socket.

## Identity

- **Symbol: a speech bubble made of people.** Nine dots form the room, and one small dot leaving the corner is the bubble's tail. The centre dot is cobalt: the collective result.
  - Tested at 16, 24, 32 and 64px, on cobalt (favicon), in one colour, reversed and in a browser tab.
  - Three alternatives are shown on the identity board: A's grid of varied dots, a dotted "b", and a ring. Each failed at small size or looked generic.
- **Wordmark:** lowercase Bricolage Grotesque ExtraBold, tracked tight. The dot of the i is the symbol's cobalt dot.
- **Colour:**
  - Warm paper `#F3F1EC`, ink `#15171F`, one cobalt `#1F44D6`.
  - Five muted data colours: cobalt, raspberry `#B8245F`, teal `#00796A`, ochre `#8A5D00`, violet `#6B3FC0`. They only appear where there is data.
  - The night stage `#101634` is a cobalt night, not a tinted black. It has its own lighter data colours.
  - No gradients. Borders come before shadows.
- **Type:** Bricolage Grotesque for display (questions, numbers, headings); DM Sans for everything people read while working.

## The signature: one dot field, three layouts

One set of dots moves through three layouts:
1. **Waiting room:** people who join become dots gathering into a crowd that grows from the centre. The first dot is cobalt, like the symbol.
2. **Hidden results:** answers fill that same crowd in neutral ink, with empty rings for people who haven't answered yet. The room sees how many have answered, never how the answers split.
3. **Reveal:** every dot travels from the crowd to its answer's column, one column after another. The numbers fade in once the dots land.

**Accuracy rules:**
- **The dot unit is chosen from the room size before voting starts** and never changes during a vote, so dots never re-scale mid-question: 10–200 people → 1 person per dot, 400 → 2, 1,000 → 5, 5,000 → 25.
- **A remainder is a partly filled dot.** A column shows whole dots for full groups and one partly filled dot for what's left (for example, 1,757 at 25 per dot is 70 full dots and one dot about 30% filled). A note on screen explains this whenever a dot is more than one person.
- **Exact counts and percentages are always printed.** Percentages use largest-remainder rounding, so they always add up to 100.
- **The precise alternative is bars**, with length proportional to each answer's share of all responses (B key, the editor, or the console).
- Small rooms get large dots. Ten people really are ten visible dots.

**Other slide types use the same language:**
- **Scales:** dot histograms per statement, with the average marked on the axis.
- **Ranking:** the average position as a dot on a 1–5 track.
- **Open-ended and Q&A:** small dot rows show how many people agreed or liked.
- **Quiz:** results stay hidden while the timer runs, then the correct column keeps its colour and the others fade.

## Workspace

B's information architecture in A's identity:
- **Layout:** side navigation, search (`/` or ⌘K), All / Mine / Shared / Drafts filters, sort, and grid or list view (V).
- **Presentations:** every card and row shows a real slide thumbnail, and each has a menu (present, edit, results, duplicate, copy join link, trash).
- **Live sessions:** a live session gets one compact strip with Presenter view and Projector screen, only when a session exists (`?nolive` shows the page without one). There is no dashboard hero.
- **Empty states:** a search with no match explains what to try; first run (`?empty`) offers three ways to start, each with a real slide preview.

## Editor

B's canvas-first architecture, sized for a 13-inch laptop:
- **Slide rail:** shows real thumbnails, collapses with `[`, and collapses automatically when the phone preview opens below 1500px.
- **Canvas:** the actual projected slide. The question and answers are edited in place; a selected answer gets a small toolbar (move, remove).
- **Setup sentence:** A's natural-language settings appear under the canvas as a quick way in: "People choose one answer. The room sees a crowd of dots with percentages, as votes arrive."
- **Inspector:** the same settings as conventional controls, plus Advanced (time limit, change answer, shuffle, two answers) and private speaker notes.
- **Phone preview:** shows the real audience component (P).
- **Command palette:** ⌘K, with accent-insensitive search.
- **Shortcuts:** ? lists them all.
- **Autosave:** the header shows "Saving…", then "Saved".
- **Live link:** edits flow to the projector and the phone.

## Projector, presenter console and phone

- **Projector:**
  - Paper and night stages, a join tab in the corner, and J for a large join panel.
  - A restrained dock fades in on mouse movement or keyboard focus.
  - Keys: H to hide or reveal results, B for dots or bars, V to close voting, T to switch theme, P to open the console, arrows to change slides.
- **Presenter console:**
  - Current slide, next slide, notes (marked "Only you see these"), session and slide timers.
  - People and response counts, voting and visibility controls, theme, join code, and the full slide strip.
  - While results are hidden from the room, the console still shows the presenter the split, with a badge saying so.
  - Notes and timers never appear on the projector.
- **Phone:**
  - **Answering:** answers are full-width editorial rows with an empty slot; tapping drops your dot into it. It isn't a form and it isn't four game tiles.
  - **Confirmation:** "Your answer is in", your choice, and the crowd of people who have answered, with your dot in cobalt. It never shows how the answers split or who chose what.
  - **States:** join, waiting (the crowd forming), single and multiple choice, sent, word cloud, quiz with a timer and "Locked in", and reconnecting (your answer is kept on the phone and sent when the connection returns).

## Checks

- **English and Brazilian Portuguese:** all four main screens and every slide type. `?long` swaps in a long question and long answer labels ("Cibersegurança, identidade e proteção de dados"). Long questions shrink in steps, and labels wrap with hyphenation.
- **Viewports:** 1920, 1440 and 1280 desktops, 390 and 375 phones, 16:9 projection. The editor and workspace collapse to one column at 390, with no sideways scrolling on any D screen.
- **Contrast (WCAG ratios):**

| Where | Pair | Ratio |
|---|---|---|
| App | ink on paper | 15.8 |
| App | secondary text | 6.3 |
| App | tertiary text | 5.2 |
| App | cobalt on paper | 6.5 |
| App | white on cobalt | 7.4 |
| Paper stage | data colours | 4.9 (teal) to 6.7 |
| Paper stage | letters on chips | same as data colours |
| Paper stage | unanswered-seat rings | 3.3 |
| Night stage | text | 15.7 / 9.2 |
| Night stage | data colours | 7.4 to 9.7 |
| Night stage | rings | 4.2 |

- **Keyboard:** every control is a native button or select. Segmented controls use arrow keys, menus use arrows and Esc, and the palette is a listbox. Focus is always visible, including a light ring in the dark dock.
- **Reduced motion:** all animation and transition durations go to zero. Votes still update and the reveal becomes a cut, so no information depends on motion.

## Remaining weaknesses

- **Projector:**
  - The dot field hasn't been tested on a real projector. Partly filled dots and 1.1cqw footnotes (about 21px at 1920) may be too subtle from the back of a large hall.
  - The night stage needs a check on washed-out projectors.
- **The hidden pool is a flat oval.** With 200 dots it reads as texture rather than people. A rounder pool, or a short "answers arriving" label, may help.
- **Dot unit choice is fixed per room size.** If far more people join after a vote starts, the product needs a rule for changing the unit between questions only. That isn't designed yet.
- **The phone is calmer than C.** It is clearly Burburinho, but the confirmation moment is a small dot drop and a crowd. A stronger moment (for example the whole crowd briefly pulsing when you join it) is worth exploring without revealing results.
- **The editor at 1280 with the phone preview open** leaves a small canvas (about 340px). Hiding the inspector while the preview is open may be better.
- **Prototype scope:**
  - Only the multiple-choice slide is editable; other slide types show their real layout with sample data, and slide types can't be changed.
  - The workspace's Shared, Templates and Trash sections are placeholders.
- **Fonts and icons:** the fonts still load from Google Fonts, and the icon set is hand-drawn for this prototype. Both need a proper pass before the design system.
