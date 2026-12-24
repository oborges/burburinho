# Phase 6, step 10: language

Status: **technically approved on 2026-12-20. The complete native review is still open.** The terms below were decided by the product owner. Nobody has yet read every text in its screen. The Portuguese was written and checked by a machine. That does not replace the reading by a native speaker that the plan requires.

The review page is `step-10.html`: every screen in Portuguese, each text beside it, and a field for your version.

## First, the correction to step 9

**Reproduced** in a real browser: the WebSocket silent, every ordinary request answered. The presenter and the projector stayed open and said nothing.

**Now** the presenter and the projector ask for a sign of life on the same WebSocket after 15 quiet seconds (`beat`), and the server answers on it. No answer in 5 seconds means a new connection. The request to `/api/join/00000000` is gone.

| | Result |
|---|---|
| Only the WebSocket stalls, projector | Noticed after 20.3 s (target: about 20) |
| Only the WebSocket stalls, presenter, nothing pressed | Noticed after 21.3 s |
| A command without an answer | About 5 s, as before |
| A quiet, healthy room for 35 s | The same connection, 2 beats |
| Participant phones | Send no beats, and the server ignores one from a phone |
| Commands after a reconnection | Not repeated |
| The server's own ping | Unchanged |

The protocol grew by one message in each direction.

## What was missing

- **Slides created in Portuguese had English defaults** for scales, the grid, questions and the leaderboard when they came from the workspace. New presentations were stored as "Untitled presentation".
- **"Untitled" and "Anonymous"** appeared in the presenter's slide list, the projector and the results.
- **Numbers:** guesses in the results now use the decimal comma; counts in menus and tabs use the thousands dot.
- **"0 ponto", "0 pessoa".** The standard rule treats zero as singular in Portuguese. People do not write it that way. Zero is now plural.
- **The language of the page** is declared once for the whole app, so a screen reader uses the right voice from the first screen.
- **The Portuguese itself** was edited throughout. The terms are below.

Screens, layout and English wording did not change.

## Terms, decided by the product owner on 2026-12-20

These decisions cover the texts named here. They do not count as the complete native review.

| Meaning | Decided |
|---|---|
| Status while people can respond | Recebendo respostas |
| Status after closing | Envio encerrado |
| Close and reopen responding | Encerrar respostas, Reabrir respostas |
| Target in Guess the number | Resposta certa, everywhere |
| Closing message | Agradecemos sua participação! |
| Change a copy | Editar uma cópia |
| Speaker notes, where they are seen | Visíveis apenas para você (see the note below) |
| Quiz name | The field starts empty, with "Digite seu nome ou apelido". No generated Portuguese names |

| Before | Now |
|---|---|
| As respostas de verdade estão em Resultados | Veja as respostas reais em Resultados |
| O que mudaria os resultados é feito em uma cópia | Alterações que afetem os resultados serão feitas em uma cópia |
| Ninguém aqui ainda | Aguardando participantes |
| Nenhum slide dela recebia respostas | Nenhum slide desta sessão aceitava respostas |
| A votação destes textos está encerrada no momento | A votação foi encerrada |
| O tempo acabou antes de ela chegar | O tempo acabou antes de recebermos sua resposta |
| Toda resposta certa vale os mesmos pontos | Todas as respostas certas valem a mesma pontuação |
| A pergunta já vai abrir | A pergunta começa em instantes |

Kept as they were: o público, telão, painel do apresentador, Claro/Noturno/Campo/Brasa, ordem de preferência, placar, perguntas do público, matriz 2×2, rosca, pontos, entrar and "Acesse", anotações, resumo do slide, prévia do slide, sem nome.

**One place keeps a short form.** The number tile on the presenter's screen says "Envio: Aberto" or "Envio: Encerrado", because the decided status does not fit in it.

**A note on "Visíveis apenas para você".** The projector and the phones never receive the notes. But everybody who signs in with the presenter password can read them, and so can a room that is shown the presenter's window. The sentence promises more than that. It was applied as decided; "Nunca no telão" would say exactly what the program guarantees.

## What stays in English

- **The CSV:** column names, slide type names, "Participant 2", decimal points. It is byte for byte the same as before.
- **What people wrote**, and the default labels of slides already created in English.
- **"Anonymous" in stored data.** Screens show "Sem nome".
- **Server messages.** No screen shows them.
- **Suggested quiz names** ("Brave Fox"). In Portuguese the field starts empty, as decided.
- **The browser's own words:** the warning on leaving a page and the file picker.
- **Names:** Burburinho, QR Code, CSV, Enter, Esc, file formats, `BURBURINHO_ADMIN_PASSWORD`.

## How it is kept

- `translations.test.ts` (new) fails if a text exists in one language only, has other values in it, was left the same by accident, or is written directly in a screen. It also fixes the CSV's English.
- `capture-portuguese.ts` (new) opens every screen in Portuguese and traces each text to its entry. It fails on a text that is in no dictionary.

This run: **305 screens, 0 texts outside the dictionaries.** Of 881 texts, 785 were read on a screen. The other 96 are listed on the page without a picture.

## Limits

- **No native speaker has read it yet.**
- The 96 texts without a picture are mostly singular forms, rare errors and steps of less than a second. They can only be read in a list.
- The app follows the language of the browser. There is no setting for it; that would be a new feature.
- Other languages get English.
- Phone pictures are browser emulation. Real phones stay on `design/RELEASE-CHECKLIST.md`, which is unchanged except for one new line: this review.

## Verification

| Check | Result |
|---|---|
| Unit and integration tests | 202 pass, 0 fail |
| `capture-portuguese.ts` (new) | 305 screens, 0 texts outside the dictionaries |
| `check-reliability.ts`, with the stalled WebSocket | 13 of 13 |
| `check-phone.ts` | 35 behaviours, 250 screens |
| `webkit.ts` | 100 screens, 0 findings |
| `check-stage.ts`, `check-projector.ts`, `check-presenter.ts`, `check-workspace.ts`, `check-editor.ts`, `check-results.ts`, `check-migration.ts` | all pass |
| `check-type-floor.ts` | 660 stages: 589 at or above the floor, 71 announced, 0 silent, 0 clipped. Same as step 9 |
| `capture-stage.ts` text audit, both languages | 1,288 stages, 0 findings |
| `check-dataviz.ts` | 1 run, passed. The slow reveal stays open on the release checklist, with the same limits |
| Container build with both ignore files | starts, roles are separated |

## Try it

`npm run build`, then `npm start` and open the app with `?lang=pt`. Checks: `node --test src/web/common/translations.test.ts`. Pictures: `node design/tools/capture-portuguese.ts <dir>`, then `node design/tools/build-portuguese-review.ts <dir>`.
