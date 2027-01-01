---
name: codemap-drill
description: The drill page core (index.html, app.js part 1, app.css tokens, nav.js, progbar, keyf glass, explain box) with edges, change checklist and tests.
type: codemap-area
status: active
verified: 2026-12-17 @ d0b0ae8+W12
aliases: [drill page, app.js, app.css, nav.js, boot order, index.html]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# drill: the page, the answer flow, the nav

Purpose: index.html loads the page; app.js (drill part 1 of 3) renders a problem, grades it and owns the `bridge`; app.css holds the `:root` tokens; nav.js owns order, list and titles.
Non-goals: no Cluck reply logic ([cluck](cluck.md)); no v7 answer look ([answer-ui](answer-ui.md)); no layout / boot ([shell](shell.md)); no pure rules ([pure-logic](pure-logic.md)).
Sections: [app.js](files/app.js.md), [app.css](files/app.css.md) (L2); nav.js below.

## Files

| path | owns | open when you touch |
|---|---|---|
| `index.html` | The drill page: loads ~40 scripts and styles, plus ES modules. The launch splash (#splash) is a generated skeleton between the `SK:` markers: regenerate with tools/build_and_ship/splash_skeleton.mjs, never hand-edit. `nav#qnav` holds `#qlistBtn`, `#qprev`, `#qnext`; the old `#qback` button is removed (TOPBAR-SNAP). | adding or removing a script or css tag; page markup; question nav buttons |
| `privacy.html` | The privacy page (names PostHog, Jev toast tips, the help-offer log; J9 sentences marked DRAFT for Tony). | privacy text |
| `client/answer/drill_core/app.js` | Drill part 1 of 3: markdown + TeX (md, renderMath), on-device grading (check, same; a failed online check is queued once and re-sent on the browser online event: queueCheck / dropCheck, BUG-C; the Timeout / Saved notes send stemT("_pend") for Jev, J17), code bar + suggestions, banks (openBank; a non-quiet bank ask clears loadingCode), load/render (askN: the latest ask wins; fromHash bumps askN only when loadingCode is not null, so a bank ask survives; loadingCode cleared when a load exits; a failed or dropped load sends drill:stay), repair ladder (repairAfterMiss), MC / typed / multi answers (renderQuestion, submitFF, submitPart; MC tiles are .choices .ch > button.opt), the 10 s second-try wait + blocked-attempt curfew duck nudge (curfewNudge), proof Check stage wait (Stages.make paints the initial read line into #stgp before any stage event; submitProof), the one Check/Next key (nextBtn, keyVerdict / keyReset / keyBusy, IB1_GO), the `bridge`. Welcome Q1 (V3): `stem-welcome-pos-<code>` saves/restores the guided-step position; `stem-welcome-done-<code>` is written on either welcome ending and persists the unlocked Cluck ask bar across reload (TQ-E457CC); a wrong final answer ends the welcome, clears `S.wl`, keeps the normal question answerable and syncs Ask Cluck. Has a CODEMAP header. Welcome and repair step grading: HTTP 400 (unreadable input) is a miss, any other failed reply is no verdict (TQ-5568E9). | answer flow, grading verdict, code entry, MC / typed / multi answer, second-try curfew, boot order |
| `client/answer/drill_core/app.css` | Drill page styles (phone Cluck sheet: bar, body and close X share one side space, `--cl-in`): `:root` tokens (type scale `--fs-*` / `--lh-*`, `--ans-letter-*`, `--ink-letter`), the Atkinson Hyperlegible Next normal + real italic `@font-face` pair, entry bar, one button system, freeze layer, question + choices, Cluck surfaces, scratchpad, multitask, toast, lock-help. Phone sheet: no border and no orange drop-shadow haze (TQ-B1E877); ask ring keyboard-only via `:has(textarea:focus-visible)` (TQ-0FE5B1); see-bottom chevron disc gapped 12px off the ask bar (TQ-7A2DFC). Desktop drag pause on every engine, glass fading by opacity (`--drag-fade-in` 120ms / `--drag-fade-out` 160ms on `:root`, TQ-8F3DAF, TQ-1C1EB2); `.fb` and `.mparts .phint` use `grid-template-columns: minmax(0, 1fr)` and `.cluck` has `min-width: 0` so a long display-math hint scrolls inside the card (BUG-B); `.cl-idle` hides the scroll-down disc/fade over the starter chips (TQ-FC7C3F). Top bar stacked split/swap visibility has no `#qback` exception (TOPBAR-SNAP). Phone sheet PR-A (W12 edge-to-edge, TQ-E1A382; verified 2026-12-17 @ d0b0ae8+W12): full is gap 0 and top corner radius 0px (--cl-full-gap/--cl-full-rr), --rr is written per drag frame with the radius transition off in `[data-state=dragging]` and CSS transitions corners over --cl-settle on settle, the full-stop grab/header shift by `env(safe-area-inset-top)` via transform, cl-flat drops the body mask and live ask blur while moving (TQ-F3239E), and the rest-only sheet-coloured skirt sits one box-height below the box. G1/G2/G3: the phone live `.cl-bd` grows down from a fixed status-line top only while the status line runs (`.stg-tx.stg-run`), then the normal bottom pin returns (TQ-D955D6); the idle `.cl-live.cl-idle` body keeps the greeting + starters under the header (TQ-4DDD5E); `.cl-x` right edge aligns to `.msg.me` and uses the `--r-tile` radius via `calc(var(--r-tile))` (STYLE §2.5 lint); `.cl-verify` is static/centred. Brainrot still pictures share the docked players' geometry rules and leave only by a fade. Has a CODEMAP header. ui-v7: while a field of the question has focus, the hint line above it turns invisible but keeps its place, so Check does not move (TQ-E85F9D). ICE (Dec 28): under `html.ui-v7` `--action*` is ice #b9d3fb (ink #0a1734), one token for every primary button and mark; `.btn-go` ink = `--action-ink`; flag off keeps the blue. KEY-35: `--r-key` (35%, `--r-key-k`) is the one corner of every submit key. | colours, sizes, layout of the drill page; a font face; a button or toast look |
| `client/answer/navigation/nav.js` | Prev / Next and the question list: ?bank= link (deepBank), titles (titleOf, plain), TeX to plain text (texText, texPlain), queue per bank (use, hop, upNext; upNext and the file-order seqNext count from the last press, the code at st.at, not the screen; a Retry after a failed load moves st.at forward to that entry, no new commit; qResting: the FAR/NEAR rest measured on the whole deck, re-picked in upNext), list marks, go(), night mock (startMock); go(1) with a new pick calls commit at once and finally (twinPaid + qShow(from) + then + hist + at = last + save, TQ-2FDA67; FAR measured from the twin's slot); shown clears lost on every call (an old failed code never counts as Retry later), does nothing when hist[at] is the code, else commits a new showing (list row, typed code), except the Retry above; a failed, overtaken or dropped load (drill:stay) moves st.at back to the nearest entry at or before st.at with the open code, entries ahead staying in history so Next asks for them again in order. No in-app iOS Back button or `backTarget` / `syncBack` wiring; the browser/system Back handles history. Has a CODEMAP header. | question order, list, titles, TeX to plain text, mock night |
| `client/answer/navigation/nav.css` | Styles of the nav and list. The twin tree (`ol.qtree`): one grid (chevron col, number col, indent step), state by fill (`--chip` current, half-chip hover, no hairline, no guide bar), Lucide chevron `#i-right`; the V4 Apple HIG source-list look (small quiet chevron, the kind as a section label, children one indent in, accent ink on the current row). No `#qback` / iOS Back rules; top bar nav is `#qlistBtn` + `#qprev` + `#qnext`. ui-v7 list = the approved list mock; `--qn-w` hugs the widest visible number at 1.25rem + .4375rem; the flat current row's 1.56rem number grows .4375rem left (right edge fixed, title column steady), qtree unchanged; marks drawn by nav.js `markIco`. | nav look, the tree list look |
| `client/answer/progbar/progbar.js` | The v9d top bar DOM behind `html.ui-v7`: re-parents `#qlistBtn` into `.pb-list` and `#qprev` / `#qnext` into `.pb-nav`, draws the 7 notches from `stem-pb:<bank>`; <= 480px PHONE-FILL (fillLayout, fitAll). No `#qback` reparenting. Inert with the flag off. | top bar tiles, notch render |
| `client/answer/progbar/progbar.css` | Styles of the v9d bar, all under `html.ui-v7`; §ick14-well = the phone code bar as one well. Side layout (mouse and wide touch) `.top` content snaps to main's width formula + `--gut` so `.pb-list` left = `#problem` left and `.pb-nav` right = `#work` right (TOPBAR-SNAP, TQ-9FD7C9). No `#qback` / `:has(#qback)` rules. The strip under the bar fades 150 ms both ways (TQ-A26C5D, reduced motion too): `.top::before` here, side layout = `.top-glass` (index.html, app.css). | bar look, tile sizes, the code well, desktop bar alignment |
| `client/answer/keyf_glass/keyf-glass.js` | Smoked-lens glass on the Key formulas card (`window.stemGlass.mount(card, { seed })` -> `{ refresh, destroy }`); app.js formulaCard() mounts it. Has a CODEMAP header (§ list inside). | the Key formulas card glass look or motion |
| `client/answer/keyf_glass/keyf-glass.css` | Styles of the glass layers (`.kg`, `.fcard.kg-on`); the reduced-transparency / more-contrast fallback is in keyf-glass.js (`glassOff`), not here. | glass look |
| `client/answer/explain_box/explain-box.css` | Styles of the explain box. | explain box look |
| `client/answer/explain_box/explain-box.js` | Explain box: auto-growing textarea + edit-history snapshots (docs/design/EXPLAIN-BOX.md). | the explain box |

nav.js sections (`grep -n '== §name ==' client/answer/navigation/nav.js`): §bank-link (deepBank) · §titles (titleOf, plain, clip; triesSay = a row's spoken "1 wrong, 2 tries left"; an open multi-part row says "N wrong, tries left" with no "1 left" badge, and only done "out" says "No tries left") · §tex-plain (texLex, texParse, texText, texPlain) · §nav-state (init, bank, mark, pool, seqNext, front) · §queue (use, hop, upNext, commit = a press on Next pays the twin debt, calls qShow, clears then, appends history and saves at once; shown does nothing when hist[at] is the code, else commits a new showing for a list row or typed code (a Retry, named by drill:stay `lost`, walks forward instead); app.js sends `drill:stay` on a failed or dropped load and stand moves st.at back to the nearest entry at or before it with the open code, entries ahead staying so Next asks for them again; update() skips rebuilding a closed list unless its codes differ or the current question carries a mark; open() calls update() to rebuild when the closed list current row is stale: fast-next smoke; fams; qResting is exported above §nav-state) · §list-marks (marks, rows, showList, fit; the twin tree list is built in update() under §queue from shuffle.mjs listTree, leaf letters by first-served order, styled in nav.css `ol.qtree`; selected row = one full-row tile on `.qrow`/`.qkn` (`:has(> a[aria-current])` -> `--qt-on`, hover `--qt-hov`), inner link + chevron paint no background, focus ring on the container) · §list-ui (C4a, ui-v7: group tabs `layoutGroups` / `applyGroups`, `entrySync` moves #entry into `.qlhead` on wide + open, panel keydown ignores #entry keys (Escape reaches the list only when the box did not handle it), `updateFade` = `.fade-b` only while phone rows are hidden below; row titles use `fullTitle`; look = the C4a block at the end of nav.css; tests/c4a-qlist.pw.mjs, by hand tests/qlist-stress.cjs) · §go (go) · §mock (startMock, endNightMock).

## Entry points
- index.html: head scripts client/shell/fx.js, client/shell/telemetry/flight.js; classic `defer` scripts in tag order; modules in order figcheck.js -> app.js -> cluck.js -> shell.js -> nav.js -> progbar.js.
- app.js: `load` / `render` (§problem-state), `check` (§grading), `renderQuestion` (§mc-arrow), `submitFF` (§freeform), `submitPart` (§multi).
- app.js proof Check: `submitProof` stops `#stgp` and `hintSaved()` rolls `#how` to a tick + “Saved!” after an ended `record` stage (`state ok`); no record keeps today's line.
- nav.js: `go` (§go), `upNext` (§queue). shell.js §boot `pageState` starts the page ([shell](shell.md)).

## Edges out
- index.html -[loads]-> client/shell/fx.js, client/shell/telemetry/flight.js | head, before first paint
- index.html -[loads]-> figcheck.js, app.js, cluck.js, shell.js, nav.js, progbar.js | type=module, in this order (figcheck first: window.FigCheck before graph.js)
- index.html -[loads]-> views.js, drawin.js | modulepreload
- app.js -[calls]-> chg.mjs, codes.mjs, incident.mjs, mode.mjs, progbar.mjs, quack.mjs, shuffle.mjs, slips.mjs, suggest.mjs, texfix.mjs, titles.mjs | static imports
- app.js:check -[fetches]-> serve.py:/check | one answer; body cap CHECK_MAX
- app.js -[fetches]-> serve.py:/b/<BANK>.json, serve.py:/p/<CODE>.json | bank + problem load; offline.js may answer p/<CODE>.json
- app.js -[calls]-> graph.js:Graph.render, formula-figs.js:FormulaFigs, figcheck.js:FigCheck | question figures
- app.js -[calls]-> repair.js:Repair, welcome.js:Welcome, stages.js:Stages, calc-coach.js:CalcCoach, keyf-glass.js:stemGlass | classic-script globals
- app.js -[calls]-> toast.js:stemToast, telemetry.js:stemT, lockhelp.js:stemLockHelp, cluckbtn.js:stemCluckBtn, intent.js:stemJev | optional-chained globals
- app.js -[writes]-> window.stemBank, stemCodes, stemHidden, stemLadder, stemRedo, stemBrainrotWanted, stemBrainrotWarm
- app.js -[writes]-> event drill:problem, drill:answer, drill:bank, drill:pb, drill:note | the page event bus
- app.js -[writes]-> localStorage stem-codes, stem-draft-<code>[#part] (half-typed answers: draftPut on input, draftRestore after paint; a submitted answer wins; 7 days, last 24; tests/drafts.pw.mjs), stem-keep, stem-nod, stem-ob*, stem-src
- app.js:§grading -[mirrors]-> serve.py:grade, max_tries, signature, FIX_NUDGE, WRONG_MISS, PROOF_TRIES
- nav.js -[calls]-> codes.mjs, shuffle.mjs, titles.mjs
- nav.js -[reads]-> event drill:answer, drill:problem, drill:marks, drill:bank, drill:qlist, stem:layers
- nav.js -[writes]-> window.stemMock, stemNavNext, stemOrder, stemQueue; event drill:qlist, drill:note; localStorage stem-noob-*, stem-src
- nav.js -[calls]-> none of cluck.js:stemCluckClose / stemCluckModal / popover.js:Pop | window globals; no Welcome call (the "Welcome back!" string is only list text); no iOS Back wiring
- progbar.js -[calls]-> progbar.mjs; -[reads]-> event drill:pb, window.stemBank
- progbar.js -[writes]-> DOM nav buttons | re-parents them
- app.css -[styles]-> 20+ client CSS files | `:root` custom props (`--fs-*`, `--ans-letter-*`, `--action*`, `--ink*`)

## Edges in (top cross-area; full list: `grep -rn -- "-> app.js" codemap/`)
- cluck.js, shell.js -[calls]-> app.js:bridge | `bridge.<name>` both ways
- client/shell/fx.js -[writes]-> html.ui-v7 | read by app.css, nav.css, progbar.css v7 rules (the other fx.js is client/rewards/fx.js, the sugar FX)
- offline.js -[reads]-> app.js:stemCodes, stemOrder, stemRedo
- sw.js -[precaches]-> index.html, app.js, app.css, nav.*, progbar.*, keyf-glass.*, explain-box.*

## Tests
- Closest PW: tests/render.pw.mjs (drill dogfood: raw TeX, .katex, MC / freeform / copy flows). nav: tests/queue-walk.pw.mjs, tests/ios-back.pw.mjs. bar: tests/progbar-bar.pw.mjs. All layout specs are characterization tests.
- Smokes: tests/ff-drag.smoke.mjs (desktop drag pauses glass on every engine, TQ-8F3DAF, TQ-1C1EB2).
- Closest unit: tests/split-gate.test.mjs (module edges, load order), tests/nav.test.mjs, tests/texplain.test.mjs, tests/progbar.test.mjs.
- Harness/Seam: app.js / nav.js / progbar.js = DOM -> PW only; their pure rules sit in pure_logic_modules (node). Seams: `bridge`, drill:* events.
- NOT COVERED: app.js <-> serve.py mirrored constants beyond the proof budget (I10 checks one instance); client fetch path vs served route (I9).
- Picker: `tests/run-all.sh --affected <file>`.

## Invariants
- Module order app.js -> cluck.js -> shell.js (tests/split-gate.test.mjs).
- Every client script index.html loads is in sw.js BASE (tests/INVARIANTS.md I5).
- index.html between the `SK:` markers is generated.
- app.js §grading mirrors serve.py grading constants.

## Change checklist
- Script added / renamed / removed -> index.html tag, sw.js BASE, CODEMAP row (`codemap.py fix`) -> run `node --test tests/invariants.slow.mjs`.
- Name moved between app.js / cluck.js / shell.js -> import or `bridge.<name>` -> run tests/split-gate.test.mjs.
- `:root` token in app.css -> `node tools/operations/blast-radius.mjs --list`, run that list.
- Grading rule in app.js §grading -> serve.py §grading -> tests/test_serve.py + tests/render.pw.mjs.
- drill:* event name or payload -> every listener in Edges + tests/lib/trace.mjs.
- nav.js queue / order -> shuffle.mjs, offline.js stemOrder -> tests/shuffle.test.mjs, tests/queue-walk.pw.mjs.

## Traps
- A PW layout spec goes red after a CSS edit -> it pins today's look -> check whether the change was intended before "fixing" the spec.
- A v7 rule does nothing -> `html.ui-v7` is off -> test with `?ui=v7` and `?ui=off` (client/shell/fx.js, localStorage `stem-ui`).
- Nav buttons land in the wrong place -> progbar.js ran before nav.js -> keep progbar.js after nav.js in index.html.
- ReferenceError only on one path -> a name used across the split without import / bridge -> run split-gate.test.mjs.

## Why
- app.js split into 3 ES modules + bridge — a worker loads one file, not the monolith; fewer merge conflicts: Why -> brain:projects/calc/topics/app-js-split-152.md (2026-11-02) [accepted]
- Folder layout client/answer/... (move-only PRs) — tests first, then the split, then the move: Why -> brain:projects/calc/topics/refactor-handout.md (2026-11-07) [accepted]
- `html.ui-v7` flag and v7 look — locked NO-BORDER / state by fill / one measured grid: Why -> brain:projects/calc/topics/ui-v7-decisions.md (2026-11-14) [accepted]
- One Check / Next key per family: Why -> #769 (2026-11-26) [accepted]
- Type scale tokens (Major Third): Why -> #756 (2026-11-25) [accepted]
- Generated splash skeleton — boxes + a sweeping animation measured from the real v7 layout: Why -> brain:projects/calc/topics/skeleton-splash-research-2026-11-21.md (2026-11-21) [accepted]
- On-device grading mirrors serve.py: Why -> (unrecorded)
