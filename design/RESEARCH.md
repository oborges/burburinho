# Burburinho visual design research

Research for the product design phase of Burburinho, the open-source live audience interaction platform (the brief used its earlier working name, Quorum). It follows an audit of the first version and comes before any identity or interface work.

## Clean-room rules for this document

- Every reference was studied only through **public** material: marketing pages, public help documentation and product demos embedded in those pages, all viewed on 18 December 2026. No accounts, private workspaces, source code or downloaded assets were used.
- Reference captures are in `design/references/third-party/`. That folder is excluded from Git, the Docker build context and Code Engine uploads, so the images never ship. They're for private reference only.
- What's written here are **general principles in my own words**. No layouts, illustrations, icons, product copy, colour values or typefaces were taken from any reference. Where a reference uses a pattern that is distinctively its own, it's listed under "avoid".
- One limit worth stating: apple.com/keynote now redirects to Apple Support, so the Keynote section relies on Apple's public user guide plus well-documented behaviour of the presenter display, not on marketing screenshots.
- One fact worth recording: arc.net now announces that Arc shuts down on 22 December 2026, and points users to its successor. Arc is studied here as a body of design thinking, not as a live product.

## What Burburinho is designing for

The room decides everything, so it's worth stating before the references.

- **Three surfaces, three distances.**
  - The *editor* is used at arm's length, at a desk, before the event.
  - The *big screen* is read from 5 to 30 metres away, often through a washed-out projector.
  - The *phone* is held in one hand, glanced at for seconds, by someone who never asked to install anything.
- **Two time pressures.** Preparation is calm. Live use is tense: the presenter is on stage, people are joining, and every second of confusion is public.
- **The subject.** *Burburinho* is the murmur of a crowd: many individual voices that together become a signal. The product turns that murmur into something the room can see.

---

## Linear: workspace navigation, information hierarchy and refinement

Reference captures: `linear-01-home.jpg`, `linear-02-workspace.jpg`.

**What works**
- The workspace shows a deep hierarchy (workspace, team, project, item) while each level stays quiet. The navigation rail uses small type, muted icons and indentation, and only the current location gets emphasis.
- Status and properties are rendered as compact inline tokens (state, priority, owner, date) on one line under the title, instead of as a form.
- The detail view reads as a document: a title, a one-line description, properties, then prose. Chrome recedes and content leads.
- Restraint across the board: a narrow palette, small radii, thin dividers, and a strong reliance on alignment.

**Why it works**
- People move through the hierarchy hundreds of times a day, so the cost of every extra pixel of emphasis compounds. Quiet navigation keeps attention on the item.
- Inline property tokens can be scanned in one eye movement, and each is also the control that edits it. Display and editing are the same object.
- A document-like detail view sets expectations: this is something you read and write, not a database row.

**What Burburinho could learn**
- The dashboard and editor are tools used repeatedly. They should be quiet, dense enough to scan, and calm, so the *live* moment can be loud.
- A presentation in the list can carry its state inline: join code, last presented, response count, theme. That's the information the audit found missing from the dashboard cards.
- Editing a slide's properties inline, where they are displayed, beats sending people to a separate panel for every setting.

**What Burburinho should avoid**
- The dark, low-contrast, grey-on-near-black aesthetic. It's elegant on a developer's monitor and fails on a projector and in a sunny room. It's also the template look the audit warns against.
- Copying the sidebar's structure or the inline token styling. They're signatures of that product.
- Density as a value in itself. Burburinho's editor is used a few times a month by teachers, facilitators and HR, not all day by engineers.

**How to translate it into something original**
- **Presentations as a ledger, not cards.** A list with real columns (title, code, last session, people, responses), where each row opens on click and the actions live in one overflow menu. It's calm, scannable, and shows what the audit found missing.
- **Slide properties as plain-language sentences**, for example "Participants can pick **one** option, and results show as **percentages**", with the bold parts editable in place. That's a Burburinho-specific voice for the same principle: display and control are one object.

---

## Pitch: presentation creation workflows and visual composition

Reference captures: `pitch-01-home.jpg`, `pitch-02-player-and-features.jpg`, `pitch-03-generation.jpg`.

**What works**
- The presentation player is reduced to almost nothing: previous, position, next, and a few icons. A **segmented progress bar** shows every slide as a segment, so you can see where you are and how much is left at once.
- Creation is framed as a short visible process (understand the brand, outline, add slides), with steps that complete one by one. Long operations feel accountable instead of opaque.
- Brand consistency is treated as a system feature: themes, fonts and guardrails apply across a team's decks.
- The slide stays the hero in every view. Product chrome sits around it, never on it.

**Why it works**
- Segmented progress answers "how long is this going to be?" without numbers, which the audience cares about as much as the presenter.
- Showing process steps builds trust in automation, because people can see what's being done to their work.
- Teams produce many decks, so consistency needs to be the default, not a discipline.

**What Burburinho could learn**
- Present mode controls should be minimal but *visible*. The audit found them at 25% opacity. One quiet bar with position, next-slide preview and a small set of labelled actions is enough.
- Make deck progress structural. Burburinho decks mix question types, so progress can show *kind* (question, quiz, content) as well as position.
- Themes should carry more than colour, so that each deck feels designed even when the person building it isn't a designer.

**What Burburinho should avoid**
- Purple gradient fields and glossy marketing compositions.
- Positioning around AI generation and sales workflows. Burburinho's value is in the live room, not in producing decks.
- Copying the player's specific arrangement of controls or its progress-bar styling.

**How to translate it into something original**
- **A progress track made of the deck's own marks.** Each slide is a small glyph of its type (a bar for a poll, a dot cluster for a word cloud, a flag for a quiz). The current one is filled and answered ones are marked. The audience sees the shape of the session, and the presenter sees which questions still need answers.
- **A visible pre-flight check before presenting.** Before going live, a short checklist completes item by item: join link ready, slides valid, quiz has correct answers, theme readable on a projector. It borrows the "accountable process" principle for a moment that really is stressful.

---

## Figma: editor layout, contextual controls and tool organisation

Reference captures: `figma-01-canvas.jpg`, `figma-02-toolbar-and-popover.png`.

**What works**
- The canvas is primary. Tools are gathered into one compact group, separate from the properties of what's selected.
- Contextual controls appear **near the selection**, for example a colour picker that opens beside the object being edited, rather than in a distant panel.
- Panels can be collapsed or hidden entirely, so the same editor works for detailed construction and for reviewing.
- Tool groups are organised by intent (select, frame, shape, text, comment), and variants are tucked behind small disclosure arrows.

**Why it works**
- Proximity: a control next to its object needs no eye travel and carries less risk of editing the wrong thing.
- Progressive disclosure: frequent tools are one click away and rare ones are two. The surface stays calm without hiding power.
- Collapsible panels let one layout adapt from a large monitor to a small laptop, which is exactly where Burburinho's editor breaks today.

**What Burburinho could learn**
- The editor's fixed `240 / 1fr / 320` columns (audit P0) should become an adaptive layout: a slide rail that collapses to numbers, settings that dock or float, and a canvas that always gets the most space.
- Settings could live *on* the slide preview where possible. Click an option label in the preview to edit it, and click the chart to switch bars or donut.
- Adding a slide should be a picker organised by intent (*ask*, *quiz*, *show*), with a preview of how each type looks live. The audit found a cramped popover list.

**What Burburinho should avoid**
- A floating bottom toolbar, layer trees and a design-tool level of controls. Burburinho users aren't designers, and the editor isn't a canvas tool.
- Figma's panel styling, toolbar shape and selection colour.
- Too much disclosure. Hiding the few settings a slide has behind extra clicks would make simple decks slower.

**How to translate it into something original**
- **"Edit where it appears."** The slide preview is the primary editor. Text is typed directly into the slide (question, options, labels). Every behaviour setting is a plain-language line under the slide, not a separate panel. There's no right-hand properties panel at all. Wide screens get the slide rail, the canvas and a notes drawer. Phones edit one slide at a time in a stacked layout.
- **A picker organised by what the presenter wants from the room** (*opinions*, *ideas*, *rankings*, *a contest*, *something to read*), with each option showing its live result as a tiny drawing. This replaces a list of 13 technical type names.

---

## Apple Keynote: slide composition, typography and presentation readability

Reference capture: `keynote-01-user-guide.jpg` (the user guide; the marketing page now redirects to Support).

**What works**
- Every presentation starts from a **theme**: a coordinated set of layouts, type and colour. Most people never set a font size, and the result still holds together.
- Typography is used with large size contrast and very little text per slide. Titles are big, body text is sparse, and white space is generous.
- The **presenter display** separates what the presenter needs (current slide, next slide, notes, clock and elapsed time, a "ready to advance" signal) from what the audience sees.
- Transitions and builds are restrained by default. Movement is used to show change, such as one object becoming another, rather than to decorate.

**Why it works**
- Readability at distance is mostly about size contrast and quantity: fewer, larger things. Themes encode that so people can't easily break it.
- The presenter's information is private and the audience's is public. Mixing them, as Burburinho does with controls on the projected screen, makes both worse.
- Motion that explains a change helps the audience follow it. Motion that decorates competes with the speaker.

**What Burburinho could learn**
- **A separate presenter view.** The projected screen shows only the slide and the joining details. The presenter's laptop or phone shows controls, next slide, notes, live counts, the timer and moderation. Present mode today puts the controls on the projected image.
- **Hard typographic limits for live slides**: minimum sizes expressed in slide units, a maximum number of words per option, and automatic fitting of long questions.
- Themes as complete systems that include type and layout rules, not four palettes.

**What Burburinho should avoid**
- Apple's system typefaces, glass and gradient aesthetics, and slide templates.
- Desktop-app interaction patterns that assume a mouse and a large screen.
- Building a general slide-design tool. Burburinho's slides are questions first, and content slides are supporting material.

**How to translate it into something original**
- **Two-screen presenting by default.** The projected "stage" plus a "wing" on the presenter's own device (laptop tab or phone) for controls, Q&A moderation, timer and the next slide. With one screen only, the wing collapses into a small dock that hides until the pointer moves.
- **Themes defined as "rooms"**: each one a pairing of typeface, palette and data colours, tested for projector contrast before it can ship. A theme earns the name of the room it's built for (a bright hall, a dark auditorium, a classroom), and its rules are what keep live slides readable.

---

## Typeform: mobile-first participation and conversational interaction

Reference captures: `typeform-01-home.jpg`, `typeform-02-lettered-choices.jpg`.

**What works**
- **One question at a time**, numbered, with plenty of room. The respondent always knows what is being asked and where they are.
- **Lettered choices** (A, B, C…) with a visible key hint. Each option can be selected by tapping or by pressing its letter.
- The tone is conversational: questions are phrased as a person would ask them, and confirmations feel like replies.
- Progress is visible but unobtrusive, and the next step is always the obvious one.

**Why it works**
- Focusing on a single question reduces how much people need to think about at once, which is why completion rates hold up on phones.
- Letters give every option a short, speakable, colour-independent name. That's exactly what the audit found missing in Burburinho's quiz (P1: colour-only answers).
- A conversational tone makes a form feel like a dialogue, which makes people more willing to finish it.

**What Burburinho could learn**
- Burburinho's phone screen already shows one question at a time, because the presenter controls the pace. The lesson is the **finish**: lettered options shared with the big screen, a primary action in the thumb zone, and a confirmation that replies with the participant's own answer.
- Options with letters let a presenter say "most of you chose B" and let colour-blind participants match the phone to the projector.

**What Burburinho should avoid**
- Typeform's display serif, its full-bleed one-question composition and its button styling.
- Self-paced form logic. Burburinho's rhythm is set by the presenter, and the phone must follow the room, not run ahead of it.
- Building forms. Burburinho is about the moment, not a data-collection pipeline.

**How to translate it into something original**
- **Every choice gets a letter, shown identically on the stage and the phone.** The letter is the option's identity everywhere: on the result bars, in the quiz reveal and in the CSV.
- **The confirmation is a reply, not a thank-you.** "You said **B: Florianópolis**. 14 others agree so far." The participant sees their own answer reflected in the crowd (the murmur made personal), with a way to change it while voting is open.
- **Thumb-zone action bar.** The primary action lives at the bottom of the screen. Reactions move behind a single button so they can't be hit by accident.

---

## Slido: audience engagement and live event workflows

Reference captures: `slido-01-home-join.jpg`, `slido-02-screen-and-phone.jpg`, `slido-03-join-strip.jpg`.

**What works**
- **Joining comes first.** The public homepage leads with a field to enter a code. Participants never sign in or download anything.
- The projected screen reserves a consistent place for the join instructions (where to go and which code), so latecomers always find them.
- The phone experience is organised into a few clear modes (polls, Q&A) that people can switch between during a session.
- Live polls, Q&A, quizzes and word clouds are framed around *including everyone*, especially in hybrid and remote meetings.

**Why it works**
- Every second between "please join" and "I'm in" loses people. A predictable join location and a one-field entry minimise that time.
- Consistent placement of join information is a learned convention that saves the presenter from repeating it.
- Q&A that stays open while polls run lets quieter people contribute when they're ready, not only when prompted.

**What Burburinho could learn**
- Joining is the product's front door, and the audit found it hidden on the quiz lobby (P0). Join details must be *most* prominent while people are arriving and should recede once they've joined.
- Keep Q&A reachable on the phone throughout a session, not only on Q&A slides.
- Moderation (approve, hide, mark answered) belongs to the presenter's private view, never the projected one.

**What Burburinho should avoid**
- Slido's green brand, its code format and its layout of the projected join column.
- The corporate meeting framing as the only context. Burburinho should feel equally at home in a lecture hall, a festival talk or a school.
- Integration-first positioning. Burburinho is open-source and self-hostable, and its strength is standing alone.

**How to translate it into something original**
- **An adaptive "ticket".** While the room fills, the join details are the hero of the stage: a big code, a QR and a live count of people arriving. Once most of the room has joined and voting starts, the ticket folds into a compact corner tab that latecomers can still read. When the presenter presses the join key, it unfolds again.
- **The room is visibly alive before the first question.** As people join, each arrival adds a mark to the stage, and the murmur builds visibly before anything is asked. It's Burburinho's own answer to "everyone is included": you can see that you're in.

---

## Arc: brand personality and purposeful microinteractions

Reference captures: `arc-01-farewell.jpg`, `arc-02-theme-dial.jpg`.

**What works**
- Personality comes from **having opinions** (organising tabs into spaces, giving each space its own colour) rather than from decoration.
- Microinteractions are **tactile and tied to a choice**. Theme intensity is set with a physical-looking dial that turns "from a subtle wash all the way up to 11", in the product's own playful phrasing. The control *is* the personality.
- The voice is human and specific, even when the news is bad: the product's own shutdown is announced with a clear, dated timeline rather than vague reassurance.
- Contexts look different at a glance (work and personal take on different colours), so colour carries meaning.

**Why it works**
- People remember products that took a position. Opinions create identity, and decoration only creates style.
- A tactile control turns a dull setting into a small moment of pleasure, but only because it changes something the person cares about.
- Plain, honest communication builds trust, which matters even more for open-source software.

**What Burburinho could learn**
- Burburinho's personality should come from opinions about live interaction: everyone's voice is visible, projector readability isn't negotiable, nothing gets in the way of joining.
- Reserve delight for moments that carry meaning: the reveal, the room filling up, your answer joining the crowd. Don't add it to settings screens.
- Let colour mean something, for example "live", "your answer" or "correct", instead of cycling through a palette.

**What Burburinho should avoid**
- Arc's gradient washes, serif display headings, skeuomorphic dial and playful-tech illustration style.
- Novelty for its own sake. Arc's history is also a caution: a strong personality didn't save a product whose core habits were hard to adopt.
- Whimsy in tense moments. A presenter in front of 300 people needs certainty, not surprises.

**How to translate it into something original**
- **One signature moment: votes arriving as marks.** Each response lands on the stage as a small mark that settles into the chart. The chart is literally built from people. With reduced motion, the marks appear in place without travelling.
- **One "volume" control for the room.** The presenter chooses how lively the stage is: quiet (results only), lively (arrivals and reactions) or loud (reactions fly, reveals celebrate). It's a meaningful, opinionated setting named in Burburinho's own vocabulary, not a copy of a dial.

---

## Synthesis: an original design language for Burburinho

### Concept: "Every voice, visible"

The murmur of a room becomes a signal you can see. Every response is a mark, and results are built from those marks. Most live polling tools show results as abstract, smooth bars. Burburinho shows a crowd.

### Principles

1. **The stage is for the room. The wing is for the presenter.** The projected screen carries only the question, the crowd's answers and the way in. Controls, moderation and notes live on the presenter's own device.
2. **The way in is never hidden.** Join details are prominent while people arrive and compact afterwards, but always present on screen.
3. **Readable from the back row.** Every live element has a minimum size in slide units. Every colour pair is checked against projector conditions: at least 4.5:1 for text and 3:1 for marks, with label colour picked by contrast automatically.
4. **Marks before shapes.** Votes are counted marks, so individuals stay visible. Large audiences group marks (one mark per 5 or 10 people) and say so in a legend.
5. **Letters, not colours, identify options.** A–Z labels are shared by the stage, the phone, results and exports. Colour reinforces meaning but never carries it alone.
6. **Calm tools, loud moments.** The dashboard and editor are quiet and dense. The live stage gets the personality and the single orchestrated motion.
7. **One hand, a few seconds.** Phone screens put the primary action in the thumb zone, reply with the participant's own answer, and never require reading more than the question.
8. **Shape has a job.** Corners and rounding encode hierarchy: primary actions, inputs, marks and counters each get their own shape. Nothing is round by default.

### Token direction (hypotheses to test in the identity phase)

These set the rules and candidate directions. Final values will be chosen and tested on a projector in the identity phase.

- **Colour roles**, defined by job rather than by name:
  - `stage` and `ink`: background and text.
  - `signal`: the one brand colour, which only ever means "live / now / yours".
  - `crowd`: the default colour for marks.
  - `correct` and `muted`.
  - A **data ramp** of 4–6 hues, each at least 3:1 against `stage`, ordered so the first two are the most distinguishable for colour-blind viewers.
- **Palette direction**:
  - Avoid the families the audit flagged: cream with terracotta, near-black with acid green, indigo with coral on off-white.
  - Explore a **stage-lighting palette**: a neutral, slightly cool `stage` with high-contrast `ink`, and a single saturated `signal` colour that is clearly not indigo, terracotta or neon green. Plus a dark "auditorium" theme designed for projectors rather than inverted from the light one.
- **Typography**:
  - One family with distinct roles, or two clearly different families at most.
  - Selection criteria: OFL or a similar open licence (the product is AGPL and self-hostable, so fonts must ship with it), tabular figures, full Portuguese and Spanish diacritics, very clear letterforms at distance (distinct 1/l/I and 0/O), and a display weight with character for big-screen questions.
  - Legibility-first families are a strong starting point, because "everyone can read it" is part of the concept.
  - Set the scale on a consistent ratio, with big-screen sizes in slide units and interface sizes on a 4px baseline.
- **Shape**: square-ish primary controls with a small radius, inputs one step softer, fully round only for marks, avatars and counters. The pill-everywhere pattern found in the audit is retired.
- **Motion**: one orchestrated moment (marks arriving and settling). Everything else is a direct response to an action (open, confirm, reveal). Every motion honours `prefers-reduced-motion`.
- **Voice**: plain, warm and specific. It names what happened ("Voting closed", "You said B"), never apologises, avoids exclamation marks and doesn't over-celebrate.

### Checked against the generic defaults

Before settling the direction, I checked it against what a generic "audience polling app" brief tends to produce:

| Generic default | Where it showed up in my first pass | Revision |
|---|---|---|
| Dashboard of rounded cards with thumbnails | Linear notes first suggested "better cards" | Replaced with a **ledger** list, because the information is tabular |
| Smooth bar charts in a cycling palette | Implicit in "improve chart colours" | Replaced with **marks before shapes** and one-hue charts, so the visual form comes from the subject (a crowd) |
| Near-black stage with a neon accent | A "dark auditorium" theme risked becoming this | Specified as **projector-designed**: lifted blacks, warm-neutral ink, contrast-tested data ramp, signal colour not neon green |
| Celebration confetti on quiz reveals | An obvious "delight" idea | Delight concentrated in **one meaningful moment** (marks arriving). Reveals stay crisp, with an optional "loud" room setting |
| Uppercase eyebrow labels and mono data labels | Tempting for the stage's small labels | Sentence case throughout. Small labels use the main family's tabular figures |

### What this means for the next phase

The audit's P0 fixes are compatible with this direction, and several are part of it (adaptive ticket, data ramp, letters on options, adaptive editor). Suggested order for the identity phase:

1. Typeface shortlist tested at distance, with real slides projected or photographed.
2. A stage and data palette tested against WCAG and a projector simulation.
3. A prototype of the signature moment (marks arriving) at 10, 100 and 1,000 participants.
4. Phone voting and the adaptive ticket as HTML prototypes in `design/prototypes/`.

## Reference capture inventory

Local only, in `design/references/third-party/` (excluded from Git, Docker and Code Engine; never ship these):

| Product | Files | Source |
|---|---|---|
| Linear | `linear-01-home.jpg`, `linear-02-workspace.jpg` | Public homepage and its embedded product demo |
| Pitch | `pitch-01-home.jpg`, `pitch-02-player-and-features.jpg`, `pitch-03-generation.jpg` | Public homepage and its embedded player and generation demo |
| Figma | `figma-01-canvas.jpg`, `figma-02-toolbar-and-popover.png` | Public product page for Figma Design (non-essential cookies declined) |
| Keynote | `keynote-01-user-guide.jpg` | Apple's public Keynote user guide (the marketing page redirects to Support) |
| Typeform | `typeform-01-home.jpg`, `typeform-02-lettered-choices.jpg` | Public homepage, and its public "not found" page, which itself uses lettered choices |
| Slido | `slido-01-home-join.jpg`, `slido-02-screen-and-phone.jpg`, `slido-03-join-strip.jpg` | Public homepage and its embedded product illustrations (non-essential cookies rejected) |
| Arc | `arc-01-farewell.jpg`, `arc-02-theme-dial.jpg` | Public arc.net page (shutdown notice and successor feature demos) |
