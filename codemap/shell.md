---
name: codemap-shell
description: The page shell around the drill (shell.js part 3, boot, layout, offline + service worker client, fx flags, telemetry, toast, popover, repair / welcome ladders, login, rewards, Calc Coach) with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-01 @ 57d2ec5
aliases: [shell.js, boot, offline, fx.js, ui-v7 flag, telemetry, stemT, toast, repair ladder, welcome, rewards, Calc Coach]
up: ../CODEMAP.md
---

# shell: boot, layout and the services every part calls

Purpose: shell.js (drill part 3 of 3) boots the page (§boot pageState) and owns layout (freeze, dock, Swap, Multitask), scratchpad, copy math and rewards; around it sit the classic-script services every part calls (stemToast, stemT, stemFR, stemOffline, Repair, Welcome, CalcCoach), and fx.js sets the html.ui-v7 flag before first paint.
Non-goals: no answer render or grading ([drill](drill.md)); no Cluck stream ([cluck](cluck.md)); no service worker cache rules (sw.js in [build-ci](build-ci.md)).

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/shell/shell.js` | Drill part 3 of 3 (split from app.js): sugar rewards (rewardTry, rewardGo), snack original (origRender), scratchpad + autosave (padPut, copyPad), copy math (selPlain), freeze layer + dock (layoutFreeze, layoutDock), Swap (setSwap), Multitask (applyMT, layoutMT; NO-CLOSE floor MT_CLUCK_MIN = 320 via mtMaxRatio), resume, boot. Reaches app.js through `bridge`. Has a CODEMAP header. | rewards, copy math, Swap, Multitask, dock layout, startup order |
| `client/shell/repair/repair.js` | Repair + welcome ladder UI (mount, variants, typed verdict chips). | repair steps, welcome ladder |
| `client/shell/repair/repair.css` | Styles of the repair ladder. | repair look |
| `client/shell/repair/ladder-v7.css` | Ladder card, chips, hint, input under `html.ui-v7`: LADDER-TYPE, LADDER-UNIFY (one look for both ladders), LADDER-FIELD / LADDER-KEY (60px sink well + arrow key), LADDER-SHORT (room for the docked calc toast). | ladder card colours, fonts, chips, hint duck, field, value verdicts |
| `client/shell/welcome/welcome.js` | Q1 welcome item (`Welcome`). | welcome question |
| `client/shell/welcome/welcome.css` | Styles of the welcome item. | welcome look |
| `client/shell/welcome/welcome-first.js` | Sends new visitors to the welcome page once (cram window). | first-visit redirect |
| `client/shell/login/login.js` | "My Cluck" save and login dialog. | accounts UI |
| `client/shell/login/login.css` | Styles of the login dialog. | login look |
| `client/shell/toast/toast.js` | The one toast component (`window.stemToast`): stage toasts, notes. | toasts, notes |
| `client/shell/toast/toast.css` | Styles of the toast. | toast look |
| `client/shell/popover.js` | The one rich-context popup. | popovers |
| `client/shell/offline.js` | Offline layer: registers sw.js, uploaded problems.json bank (`window.stemOffline`). | offline, upload |
| `client/shell/telemetry/telemetry.js` | PostHog + Clarity loader and `window.stemT`. | analytics events |
| `client/shell/telemetry/flight.js` | Flight recorder (`window.stemFR`): captures stages and API status at an error. | error reports |
| `client/shell/fx.js` | Blur gate and device tier (runs in head): html.fx-dim (any reason; deviceMemory <= 1 = MEM_DIM_MAX) + html.fx-dim-a11y (reduced transparency / Save-Data only; the qcard frost keys off it) + the `html.ui-v7` flag. The slow-probe result is session-only. | performance classes, the ui-v7 flag |
| `client/shell/blind/` | Blind-locale test data (locale.js, `window.stemBlind`). | blind test |
| `client/rewards/` | Coin and star fx scripts and icons (engine.js `Rewards`, fx.js `FX`, icons.js, rewards.css). | rewards fx |
| `calc.html` | The Calc Coach page. | Calc Coach page markup |
| `client/calc/coach/calc-coach.js` | Calc Coach panel (`CalcCoach`). | Calc Coach |
| `client/calc/coach/calc-coach.css` | Styles of Calc Coach. | Calc Coach look |
| `client/calc/model_picker/calc-pick.js` | Calculator model picker (`window.stemCalcPick`). | calculator picker |
| `client/calc/model_picker/calc-pick.css` | Styles of the picker. | picker look |
| `client/calc/` | Calc Coach json and svg. | Calc Coach data |

shell.js sections (`grep -n '== §name ==' client/shell/shell.js`): §rewards (RW, rewardOn, rwSync, rewardTry, rewardMulti, rwMastery, rewardGo) · §snack-original (origRender, hintNudge, origOpen, origPlace, rewardShow, rwBanner, comeback) · §scratchpad-copy (mountBox) · §scratchpad-autosave (padGet, padPut, autosave, reentry, copyText, copyPad) · §copy-math (selPlain, touchesMath, mathCopyBtn) · §freeze (dockRoom, barOpen, swipeTab, layoutDock, layoutFreeze, showQuestion) · §swap (setSwap, applyPane, setPane, layoutSwap, swapFade) · §multitask (mtKind, mtRatio, applyMT, layoutMT, padRule, padFoot) · §resume · §boot (pageState: startup order).

## Entry points
- fx.js + flight.js run in `<head>` first; shell.js §boot `pageState` runs last of the three drill modules.
- offline.js `navigator.serviceWorker.register("sw.js")`; telemetry `window.stemT(name, props)` (never throws).

## Edges out
- shell.js -[calls]-> app.js:bridge, cluck.js | static imports; `bridge.<name>` for names of earlier parts
- shell.js -[calls]-> chg.mjs, mode.mjs, payload.mjs; nav.js (dynamic import)
- shell.js -[calls]-> engine.js:Rewards, fx.js:FX, toast.js:stemToast, welcome-first.js:stemWelcomeFirst, offline.js:stemOffline, brainrot.js:stemBrainrot
- shell.js -[writes]-> window.stemFirst, stemNotes, stemSkipSnack; event stem:layers; localStorage stem-mt, stem-pad*
- shell.js -[reads]-> event drill:qlist
- fx.js -[writes]-> html.ui-v7, html.fx-dim, html.fx-dim-a11y, window.stemFx; localStorage stem-ui (`?ui=v7` / `?ui=off`); event stem-fx-probe
- telemetry.js -[reads]-> event stem-fx-probe; localStorage stem-codes, stem-src; -[writes]-> stem-me, stem-tid | PostHog + Clarity
- flight.js -[writes]-> window.stemFR; localStorage stem-inc | reads stem-debug, stem-t-off
- offline.js -[writes]-> window.stemOffline; event drill:marks, stem:incident | -[reads]-> stemCodes, stemOrder, stemRedo
- offline.js -[loads]-> sw.js | service worker registration ([build-ci](build-ci.md))
- repair.js -[calls]-> graph.js:Graph.render, welcome.js:Welcome, intent.js:stemJev, nav.js:stemMock
- popover.js -[writes]-> event stem:layers
- calc-coach.js -[fetches]-> client/calc/*.json (cram.json); -[reads]-> event drill:answer; -[calls]-> cluck.js:stemCluckOpen, lockhelp.js:stemLockHelp, calc-pick.js:stemCalcPick
- calc-pick.js, welcome-first.js -[fetches]-> serve.py:/calc | the picked model per sid (acct.py)
- login.js -[calls]-> mycluck.mjs, popover.js; -[writes]-> event stem:login
- engine.js -[calls]-> toast.js:stemToast
- blind/locale.js -[fetches]-> client/shell/blind/*

## Edges in (top cross-area; full list: `grep -rn -- "-> toast.js" codemap/`)
- app.js, cluck.js, nav.js, strip.js, cluckbtn.js, calc-coach.js -[calls]-> toast.js:stemToast
- 13 client files -[calls]-> telemetry.js:stemT | grep `stemT` (app, cluck, nav, graph, intent, lockhelp, calc-*, minicluck, flight, incident.mjs, shell)
- app.js -[calls]-> repair.js:Repair, welcome.js:Welcome, calc-coach.js:CalcCoach
- app.js, nav.js, calc-coach.js, minicluck.js, login.js -[calls]-> popover.js
- every v7 CSS file -[reads]-> html.ui-v7 (set here by fx.js)


## Tests
- Closest PW: tests/swap.pw.mjs, tests/autosave.pw.mjs, tests/copy-math.pw.mjs, tests/rewards.pw.mjs, tests/repair.pw.mjs, tests/welcome.pw.mjs, tests/welcome-first.pw.mjs, tests/login.pw.mjs, tests/calc.pw.mjs, tests/toast-note.pw.mjs, tests/popover.pw.mjs, tests/reload.pw.mjs, tests/update.pw.mjs, tests/blind.pw.mjs, tests/telemetry.pw.mjs.
- Closest unit: tests/fx.test.mjs, tests/telemetry.test.mjs, tests/flight.test.mjs, tests/offline.test.mjs, tests/rewards.test.mjs, tests/calc.test.mjs, tests/test_calc_pick.py, tests/copy.test.mjs.
- Harness/Seam: services are classic scripts on window globals (a global is the seam, unverified which specs swap one); the flag seam is `?ui=v7|off`; shell.js = DOM -> PW only.
- NOT COVERED: (unverified) a node test of shell.js §boot order; split-gate.test.mjs pins module order only.

## Invariants
- No student text is ever a field of the incident record (tests/INVARIANTS.md I11).
- The fx slow-probe result is session-only, no localStorage latch (fx.js).
- telemetry.js drops `_` event names (intent.js log only); a proof never rides in telemetry (app.js).

## Change checklist
- fx.js flag logic -> every `html.ui-v7` rule (30+ client files) -> tests/fx.test.mjs + a v7 smoke.
- stemT event name or prop -> telemetry.js scrub, flight.js milestone mirror, intent.js `_` names -> tests/telemetry.test.mjs, tests/flight.test.mjs.
- §boot order -> index.html module order -> tests/split-gate.test.mjs, tests/reload.pw.mjs.
- offline.js upload or SW registration -> sw.js routing -> tests/offline.test.mjs, tests/update.pw.mjs.
- stemToast API (show / clear / config) -> its 7 callers -> tests/toast-note.pw.mjs.

## Traps
- Login dialog missing in the app -> login.js / login.css are loaded only by client/labs/login-lab.html -> add to index.html + sw.js BASE to ship.
- Calc picker acts twice -> `window.stemCalcPick =` is assigned in calc-coach.js and calc-pick.js -> check which loads last.
- Telemetry misses the device tier -> fx.js / flight.js moved after telemetry.js -> keep them the first scripts in index.html.

## Why
- `html.ui-v7` flag default on live (V7-FLIP): Why -> brain:projects/calc/topics/ui-v7-decisions.md (2026-11-14) [accepted]
- fx dim only at deviceMemory <= 1: Why -> #761 (2026-11-26) [accepted]
- Telemetry vs privacy signals (GPC opt-out): Why -> brain:projects/calc/topics/telemetry-privacy-signals.md (2026-10-20) [accepted]
- Sugar rewards: Why -> brain:projects/calc/topics/sugar-rewards.md (2026-10-03) [accepted]
- NO-CLOSE Multitask floor (MT_CLUCK_MIN): Why -> #799 (2026-12-01) [accepted]
- Repair / welcome ladder look: Why -> brain:projects/calc/topics/ladder-swiss-research-2026-11-22.md (2026-11-22) [accepted]
- Service worker + offline: Why -> brain:projects/calc/topics/stem-stuff-vercel.md (#34) [accepted]
