---
name: codemap-pure-logic
description: The pure ES modules (no DOM) the drill imports, their importers, their server mirrors and their one node test each.
type: codemap-area
status: active
verified: 2026-12-17 @ d0b0ae8+W12
aliases: [pure_logic_modules, mjs, pure modules, mirrors]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# pure-logic: small pure modules, node-tested

Purpose: pure ES modules (no DOM) that hold rules pulled out of the drill so node can test them; several mirror a server rule.
Non-goals: no DOM, no fetch except incident.mjs (/health, /log/incident); no UI state ([drill](drill.md)).

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/pure_logic_modules/chg.mjs` | Token diff of a snack against its original. | highlight changed numbers |
| `client/pure_logic_modules/codes.mjs` | The one place that knows problem-code prefixes. | code rules |
| `client/pure_logic_modules/incident.mjs` | Incident codes the student can read out. | incident codes |
| `client/pure_logic_modules/mode.mjs` | Sugar or diet mode per browser. | mode switch |
| `client/pure_logic_modules/mycluck.mjs` | My Cluck login image (pixels + QR). | login image |
| `client/pure_logic_modules/progbar.mjs` | Notch progress bar state: sets of 7, answered order, partial, streak run, carry. Wired: app.js pbFeed imports pbSubmit/pbFull/pbNext; progbar.js reads it via pbLoad/pbView. | progress bar rules |
| `client/pure_logic_modules/quack.mjs` | Random QUACK prefixes for hint feedback. | hint prefix |
| `client/pure_logic_modules/texfix.mjs` | TeX fix before KaTeX: qmark braces a bare `?` after a relation so `L = ?` keeps its space. Used by app.js renderMath, views.js texNode, graph.js (via FigCheck.qmark, set by app.js). Smoke: `tests/texfix.test.mjs`. | a `?` or other TeX spacing quirk in rendered math |
| `client/pure_logic_modules/titles.mjs` | isSlugTitle / cardTitle: is a problem title human or a slug (also read by schema-check.mjs). | a slug shown as a title; the title rule |
| `client/pure_logic_modules/redo.mjs` | What happens after a miss on an item with a ladder. | redo rules |
| `client/pure_logic_modules/sheet.mjs` | Pure maths of Cluck's phone sheet (verified 2026-12-17 @ d0b0ae8+W12): clampPos, progress, radiusAt (dock 30 -> rFull, default 0), dimAt, sheetTop/sheetLift/sheetPin (gap default 0), bodySwipe (two-phase body drag both ways), snapV1, moreState (the "N lines" hint + the list's fades from one frame's geometry). | sheet drag |
| `client/pure_logic_modules/shuffle.mjs` | Seeded shuffle, queue pick, mock list, twin redo (redoPick), twin tree list (listTree; leaf letters by first-served order). Twin spaced out behind a miss (TQ-E9D561: redoPick holds the substitute while the origin's wait runs; familyOf keys a twin by its TEMPLATE's topic, so famFree holds twins out for FAMGAP slots after the template is served). The original rests FAR once its twin pays the redo (twinPaid + qShow(st, code, from): owe cleared, wait=FAR, last=twin's slot, TQ-2FDA67). | question order |
| `client/pure_logic_modules/slips.mjs` | JS twin of slips.py: slip matching on device. | slip hints on device |
| `client/pure_logic_modules/speak.mjs` | Cluck text as words for voiceover. | voiceover |
| `client/pure_logic_modules/steps.mjs` | Renumber step badges, pipe tables. | step badges |
| `client/pure_logic_modules/suggest.mjs` | Code box suggestion list. | code box |

## Edges out
- suggest.mjs -[calls]-> codes.mjs | the only import between these modules
- incident.mjs -[fetches]-> serve.py:/health, serve.py:/log/incident
- incident.mjs -[calls]-> telemetry.js:stemT, flight.js:stemFR
- progbar.mjs -[reads]-> localStorage stem-pb:<bank>
- mode.mjs -[reads]-> cookie stem-mode, stem-mode-v, stem-force-sugar-<bank> | serve.py mode_of reads the same cookie on every request
- mode.mjs -[writes]-> cookie stem-mode-v=2
- slips.mjs -[mirrors]-> slips.py | "the JS twin of slips.py" (slips.mjs line 1)
- mode.mjs -[mirrors]-> serve.py:view, hidden | for problems from an uploaded file (mode.mjs header; INVARIANTS I10)

## Edges in (who imports what; full list: `grep -rn -- "-> codes.mjs" codemap/`)
- app.js -[calls]-> chg, codes, incident, mode, progbar, quack, shuffle, slips, suggest, texfix, titles
- cluck.js -[calls]-> incident, mode, quack, sheet, speak, steps
- shell.js -[calls]-> chg, mode
- nav.js -[calls]-> codes, shuffle, titles
- progbar.js -[calls]-> progbar.mjs; qcard.js -[calls]-> titles.mjs (dynamic)
- views.js -[calls]-> texfix.mjs
- login.js -[calls]-> mycluck.mjs
- tools/bank_tools/schema-check.mjs -[reads]-> titles.mjs
- sw.js -[precaches]-> every module here except mycluck.mjs and redo.mjs (BASE list)


## Tests
- Closest unit: one per file, tests/<name>.test.mjs (chg, codes, incident, mode, mycluck, progbar, quack, redo, sheet, shuffle, slips, speak, steps, suggest, texfix, titles). Extra: incident-opaque, force-sugar, next-dead, tries, schema.
- Closest PW: none direct; app.js reaches them through tests/render.pw.mjs and tests/queue-walk.pw.mjs.
- Harness/Seam: pure node (`node --test`), import and call; no DOM, no server. The test point for logic pulled out of app.js.
- NOT COVERED: the P8 set-end overlay does not exist yet; the pure rules + the P4 feed/rollover are covered (tests/progbar.test.mjs, tests/progbar-baseline.pw.mjs).

## Invariants
- No DOM in these files.
- mode.mjs mirrors serve.py hidden() / view() (tests/INVARIANTS.md I10).
- Every module a page loads is in sw.js BASE (I5).

## Change checklist
- slips.mjs -> server/answer_grading/slips.py -> tests/slips.test.mjs + tests/test_slips.py.
- mode.mjs -> serve.py §modes -> tests/mode.test.mjs, tests/force-sugar.test.mjs, tests/mode-reset.pw.mjs.
- codes.mjs prefixes -> suggest.mjs, app.js code bar, nav.js, offline.js stemCodes -> tests/codes.test.mjs, tests/suggest.test.mjs.
- texfix.mjs -> app.js renderMath, views.js texNode, graph.js via FigCheck.qmark -> tests/texfix.test.mjs + tests/render.pw.mjs.
- New module imported by a page script -> sw.js BASE -> `node --test tests/invariants.slow.mjs`.

## Traps
- A redo.mjs change has no effect in the app -> no client file imports it (rewards/engine.js only names it in comments; app.js owns window.stemRedo) -> change app.js or wire the import.
- Offline start misses a module -> it is not in sw.js BASE (today mycluck.mjs, redo.mjs; both unused by index.html) -> add it to BASE when wired.

## Why
- Pure rules pulled out of DOM code (test ladder) — tests first, then the split, then the move: Why -> brain:projects/calc/topics/refactor-handout.md (2026-11-07) [accepted]
- Sugar / diet mode cookie — diet = the original, sugar = the saccharine full-key version; least resistive path: Why -> brain:projects/calc/topics/easy-mode.md (2026-10-03) · [docs/design/EASY.md](../docs/design/EASY.md) [accepted]
- Slips v2 (JS twin of slips.py) — generate-and-test mal-rules, never invert; k=2 wins: Why -> brain:projects/calc/topics/slips-decisions-2026-10.md (2026-10-22) · [docs/design/HANDOFF-slips-v2.md](../docs/design/HANDOFF-slips-v2.md) [accepted]
- redo.mjs unwired: Why -> (unrecorded)
