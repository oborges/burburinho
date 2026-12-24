# Phase 6 · Step 3 · Workspace

Date: 2026-12-19. Scope: login, presentation collection, invitation dialog, recoverable trash. **Awaiting visual review.**
Compare visually: `step-3.html` (a page with pictures, not in the public copy) (previous production, Concept D, now; five window sizes).

## What changed

- **Previews are the real slides.** The cover is the first question people answered, with their results. Before anyone answers, it is the first slide.
- **Presented and Drafts** come from stored sessions: a presentation is a draft until the first person joins.
- **Live now** appears only while a presenter or projector window is open, or was and people are still connected. It updates every five seconds.
- **Search** covers titles and slide questions, ignoring case and accents, and names the slide that matched. The address keeps the search.
- **Trash** reuses `deleted_at`. Moving there can be undone on the spot or later. Moving a live presentation asks first, because it ends the session.
- **Rename** works from the menu, through the existing update route.
- Everything on these screens exists in English and Portuguese, following the browser language (`?lang=pt` forces it). Editor, presenter and results are still English until their own steps.

## Trash, precisely

| While in the trash | After restoring |
|---|---|
| Not in the list; join code, join link, projector and presenter are refused; connected windows are told the presentation ended | Same id, link, code, last-edited time, sessions and results |

Nothing is deleted automatically, and there is no button for permanent deletion.
A projector link copied earlier works again after a restore if its 24 hours have not passed.

## Server additions (all additive, presenter login required)

| Route | Returns |
|---|---|
| `GET /api/workspace` | List with cover, slide titles, last session; trash count; live sessions. No speaker notes |
| `GET /api/live` | Live sessions only |
| `GET /api/trash`, `POST /api/trash/:id/restore` | Trash, restore |

One index was added (`sessions_presentation`). No table or stored format changed. Roles and messages from step 2b are unchanged.

## The two links

The invitation shows only the public join link. The projector link is signed and is requested only when the presenter selects **Open projector** or **Copy projector link**. A check confirms it is in neither the dialog nor the page.

## Differences from Concept D

Listed with reasons in `step-3.html`. The login, invitation, trash, loading and error screens had no prototype, so they are the ones to review most closely.

## Design system changes

- `Menu` opens upwards near the bottom of the window; `CommandPalette` has a translatable name and no double focus ring; `SideNav` links open in a new tab with ⌘ or Ctrl; `JoinCard` inline fits a phone.
- New token `--layout-collection-max`.

## Found and fixed while testing

- The invitation ran off the side of a phone.
- The presentation menu could open under the top bar, hiding “Present”.
- Heading styles leaked into the slide previews on first run.
- The capture server could be left running after a crash and block the next run.

- The stage check still expected no display fonts on the dashboard. The new workspace uses them, so that check now guards the participants’ join page instead.

## Verification

| Check | Result |
|---|---|
| Tests | 110 of 110, 11 of them new (trash, restore, live sessions, login required, search, sorting, dates) |
| Typecheck, production build | Clean |
| Contrast pairs | 113, none below target |
| Workspace behaviour in Chrome (keyboard, menu, undo, restore, live, failure, phone) | 33 of 33 |
| Workspace layout: 29 screens at five sizes, plus three full pages | No sideways scroll, cut text or hidden menu |
| Stage and projector behaviour | All pass |
| Stage layout | 951 renders, no findings |
| Local containers (both ignore files) | Start, require login, roles isolated |

After those runs, one sentence in the invitation was reworded. Types, build, tests, workspace and stage checks and the invitation captures were repeated; the containers and the 951-render audit were not.

Tools: `node design/tools/check-workspace.ts` (behaviour), `node design/tools/capture-workspace.ts <dir>` (screens, all sizes).

## Known limits

- The whole list loads at once. 100 presentations were rendered; larger collections were not tested.
- The old `GET /api/presentations` route is still there, unused by the app.
- On a 390 px phone in Portuguese, the section tabs scroll sideways to reach “Lixeira”.
- Small text inside a list preview is not readable at 96 px; the title beside it carries the meaning.
- Not tested with a screen reader, nor in Safari or Firefox.
