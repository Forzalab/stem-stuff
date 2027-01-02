---
name: codemap-shell
description: The page shell around the drill (shell.js part 3, boot, layout, offline + service worker client, fx flags, telemetry, toast, popover, repair / welcome ladders, login, rewards, Calc Coach) with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-16 @ 78941a6
aliases: [shell.js, boot, offline, fx.js, ui-v7 flag, telemetry, stemT, toast, repair ladder, welcome, rewards, Calc Coach]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# shell: boot, layout and the services every part calls

Purpose: shell.js (drill part 3 of 3) boots the page (§boot pageState) and owns layout (freeze, dock, Swap, Multitask), scratchpad, copy math and rewards; around it sit the classic-script services every part calls (stemToast, stemT, stemFR, stemOffline, Repair, Welcome, CalcCoach), and client/shell/fx.js sets the html.ui-v7 flag before first paint.
Non-goals: no answer render or grading ([drill](drill.md)); no Cluck stream ([cluck](cluck.md)); no service worker cache rules (sw.js in [build-ci](build-ci.md)).

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/shell/shell.js` | Drill part 3 of 3 (split from app.js): sugar rewards (rewardTry, rewardGo), snack original (origRender), scratchpad + autosave (padPut, copyPad), the phone's Scratchpad button (rests where it is dropped, never on the question list bar: fabEnd, TQ-61C924, TQ-316862), copy math (selPlain), freeze layer + dock (layoutFreeze, layoutDock), Swap (setSwap), Multitask (applyMT, layoutMT; proof typing tile cap 11rem under the old look, 10rem under ui-v7, TQ-04A9B2; NO-CLOSE floor MT_CLUCK_MIN = 320 via mtMaxRatio; when the window gets narrow, a turned phone too, applyMT calls cluck.js `clClose(false, true)`: the sheet closes, the repair ladder stays with its open step and typed text), resume, boot. Multitask = `html.mt` with `overflow: hidden` (app.css §multitask), so the pad page never scrolls; `tests/ux-flows.pw.mjs` flow 46 opens it, and `tests/desktop-no-page-scroll.smoke.mjs` asserts the desktop scroll lock (#802): `.freeze` is the only scroller, `#work` never scrolls. Reaches app.js through `bridge`. Has a CODEMAP header. | rewards, copy math, Swap, Multitask, dock layout, startup order |
| `client/shell/repair/repair.js` | Repair + welcome ladder UI (mount, variants, typed verdict chips); each judged ladder answer sends `stemT("_ladder", {ok})` for Jev's on-device log (J8). Welcome variant: V3 one wrong FINAL answer ends the welcome (`repair_done.final_wrong`), guided-step position saved/restored through `saved`/`onState`. A server-graded repair or welcome step with no `ok` in the reply (error, offline, no body in 12 s) is no miss and uses no try: the answer stays and one line says it was not checked (TQ-5568E9). | repair steps, welcome ladder |
| `client/shell/repair/repair.css` | Styles of the repair ladder. | repair look |
| `client/shell/repair/ladder-v7.css` | Ladder card, chips, hint, input under `html.ui-v7`: LADDER-TYPE, LADDER-UNIFY (one look for both ladders), LADDER-FIELD / LADDER-KEY (60px sink well + arrow key), LADDER-SHORT (room for the docked calc toast). ICE (Dec 28): Check = `--action`, empty = `--float` / `--line`; study Next ink = `--action-ink`. Check corner = `--r-key`; the wide study / welcome Next take `--r-key-k` of their height (KEY-35). | ladder card colours, fonts, chips, hint duck, field, value verdicts |
| `client/shell/welcome/welcome.js` | Q1 welcome item (`Welcome`); forwards `saved`/`onState` and `welcome_done { why_ok, final_wrong }` (V3). | welcome question |
| `client/shell/welcome/welcome.css` | Styles of the welcome item. | welcome look |
| `client/shell/welcome/welcome-first.js` | Sends new visitors to the welcome page once (cram window). | first-visit redirect |
| `client/shell/login/login.js` | "My Cluck" save and login dialog. | accounts UI |
| `client/shell/login/login.css` | Styles of the login dialog. Under `html.ui-v7` the Go ink is `--action-ink`. | login look |
| `client/shell/toast/toast.js` | The one toast component (`window.stemToast`): stage toasts, notes, and the 10 s second-try curfew duck toast (app.js §second-try: silent until a blocked answer attempt; a phone toast with no room under the question floats, never on a live control (`floatAt`); `curfew()` replaces any other toast, updates in place on repeated attempts, renders live `Retry after Xs, quack.` via `{#}`/`.stoast-n` with X ceil from S.wait and never 0s, duck8-late.webp in `.stoast-duck` under ui-v7, undismissable, obeys the overlap rule, leaves at once with no motion when the wait ends). Timings: ui-v7 row life max(2500 ms, 150 ms/char), others `o.ms` or 4000 ms; float scroll-yield 48 px after a 600 ms settle grace absorbing the app's own verdict scroll; noRoom() is the one quiet-hide death test shared by the follow tick and the clear-box/#codeSug MutationObserver: yields() (Cluck/lock-help really owns the moment) and onClear() (a real clear box or open #codeSug under the toast) hide at once, otherwise 250 ms of continuous place() failure first (shake/FLIP transients survive; every toast avoids #codeSug like a clear box); exit 200 ms ease-out/--ease-sheet fade + 4 px drift (reduced motion: fade only, same timing); quiet hide kept for one-blink/no-room/curfew. Callers: app.js, strip.js, cluckbtn.js, calc-coach.js, shell.js, rewards/engine.js. | toasts, notes, curfew |
| `client/shell/toast/toast.css` | Styles of the toast (every v7 row toast = one 80 px duck slot, same left, same gap; legendary drop card = `.stoast-c-legend`): `.stoast` (radius 10px, z 50); curfew duck toast keeps `data-kind="curfew"`, tints only the live seconds `.stoast-n` with `--reward`, wraps the exact copy on narrow phones; the sugar drop banner is `.fx-toast` in rewards.css (radius `--rw-r-m`), v7 tiles use `--r-tile` (app.css :root); the v7 duck icon has no drop-shadow outline (TQ-17F3D0). | toast look |
| `client/shell/popover.js` | The one rich-context popup (`window.Pop`); its look is not here — `.pop` styles live in client/answer/drill_core/app.css (just before §cluck-surfaces). Outside tap closes it; no `#qback` exception (TOPBAR-SNAP). | popovers |
| `client/shell/offline.js` | Offline layer: registers sw.js, uploaded problems.json bank (`window.stemOffline`). | offline, upload |
| `client/shell/telemetry/telemetry.js` | PostHog + Clarity loader and `window.stemT`; `jev_item` passes Jev's flat `n_dec`/`n_seen`/`n_pick120` counts and item `cls` through (J11, TQ-4A80E2). | analytics events |
| `client/shell/telemetry/flight.js` | Flight recorder (`window.stemFR`): captures stages and API status at an error. | error reports |
| `client/shell/fx.js` | Blur gate and device tier (runs in head): html.fx-dim (any reason; deviceMemory <= 1 = MEM_DIM_MAX) + html.fx-dim-a11y (reduced transparency / Save-Data only; the qcard frost keys off it) + the `html.ui-v7` flag: ON by default on every host (live, localhost, CI); `?ui=off` turns it off and is remembered. The slow-probe result is session-only. | performance classes, the ui-v7 flag |
| `client/shell/blind/` | Blind-locale test data (locale.js, `window.stemBlind`). | blind test |
| `client/rewards/engine.js` | Sugar reward engine + HUD (`window.Rewards`): drop roll, XP, streak, mastery; state `stem-rw:<bank>`; inert until app.js calls `Rewards.use`. Two praise lines trimmed (COPY-TRIM). `LEGEND_KEYS` = the key words shown bold in each legendary line. | reward rules, XP, mastery |
| `client/rewards/fx.js` | Sugar reward FX (`window.FX`): pops, sparks, coins, drop banner `.fx-toast`, level-up overlay; aria-hidden nodes. | reward animation, drop banner |
| `client/rewards/icons.js` | Reward icon set (`window.RW_ICONS`, data only; built by rw_icons.py, the ducks drawn by tools/client_generators/duck_art.py). | reward icons |
| `client/rewards/rewards.css` | Sugar reward skin; every token on `.rw-skin` (`--rw-*`), `.fx-toast` radii `--rw-r-m` (fallback 20px). | reward colours, toast / banner look |
| `calc.html` | The Calc Coach page. | Calc Coach page markup |
| `client/calc/coach/calc-coach.js` | Calc Coach panel (`CalcCoach`). | Calc Coach |
| `client/calc/coach/calc-coach.css` | Styles of Calc Coach. The Back / Next row `.cc-ft` is in the page flow, not sticky: pinned, it covered the lesson at 360x740 and 640x360 (calc smoke). | Calc Coach look |
| `client/calc/model_picker/calc-pick.js` | Calculator model picker (`window.stemCalcPick`). | calculator picker |
| `client/calc/model_picker/calc-pick.css` | Styles of the picker. | picker look |
| `client/calc/` | Calc Coach json and svg. | Calc Coach data |

shell.js sections (`grep -n '== §name ==' client/shell/shell.js`): §rewards (RW, rewardOn, rwSync, rewardTry, rewardMulti, rwMastery, rewardGo) · §snack-original (origRender, hintNudge, origOpen, origPlace, rewardShow, rwBanner, comeback) · §scratchpad-copy (mountBox) · §scratchpad-autosave (padGet, padPut, autosave, reentry: a 1.5 s return guard on every device, touch taps swallowed and html.reentry dim only when touchGuard (TQ-1474E5), copyText, copyPad) · §copy-math (selPlain, touchesMath, mathCopyBtn) · §freeze (dockRoom, barOpen, swipeTab, layoutDock, layoutFreeze, showQuestion) · §swap (setSwap, applyPane, setPane, layoutSwap, swapFade) · §multitask (mtKind, mtRatio, applyMT, layoutMT, padRule, padFoot) · §resume · §boot (pageState: startup order).

## Entry points
- client/shell/fx.js + flight.js run in `<head>` first; shell.js §boot `pageState` runs last of the three drill modules.
- offline.js `navigator.serviceWorker.register("sw.js")`; telemetry `window.stemT(name, props)` (never throws).

## Edges out
- shell.js -[calls]-> app.js:bridge, cluck.js | static imports; `bridge.<name>` for names of earlier parts
- shell.js -[calls]-> chg.mjs, mode.mjs, payload.mjs; nav.js (dynamic import)
- shell.js -[calls]-> client/rewards/engine.js:Rewards, client/rewards/fx.js:FX, client/shell/toast/toast.js:stemToast, client/shell/welcome/welcome-first.js:stemWelcomeFirst, client/shell/offline.js:stemOffline, client/cluck/brainrot.js:stemBrainrot
- shell.js -[writes]-> window.stemFirst, stemNotes, stemSkipSnack; event stem:layers; localStorage stem-mt, stem-pad*
- shell.js -[reads]-> event drill:qlist
- client/shell/fx.js -[writes]-> html.ui-v7, html.fx-dim, html.fx-dim-a11y, window.stemFx; localStorage stem-ui (`?ui=v7` / `?ui=off`); event stem-fx-probe (the other fx.js = client/rewards/fx.js, the sugar FX)
- telemetry.js -[reads]-> event stem-fx-probe; localStorage stem-codes, stem-src; -[writes]-> stem-me, stem-tid | PostHog + Clarity
- flight.js -[writes]-> window.stemFR; localStorage stem-inc | reads stem-debug, stem-t-off
- offline.js -[writes]-> window.stemOffline; localStorage stem-done-wait; event drill:marks, stem:incident | -[reads]-> stemCodes, stemOrder, stemRedo
- offline.js -[loads]-> sw.js | service worker registration ([build-ci](build-ci.md))
- client/shell/repair/repair.js -[calls]-> client/cluck/figures/graph.js:Graph.tex, client/answer/navigation/nav.js:stemMock | ladder math text only (not Graph.render); no Welcome / stemJev call
- popover.js -[writes]-> event stem:layers
- calc-coach.js -[fetches]-> client/calc/*.json (cram.json); -[reads]-> event drill:answer; -[calls]-> cluck.js:stemCluckOpen, lockhelp.js:stemLockHelp, calc-pick.js:stemCalcPick
- calc-pick.js, welcome-first.js -[fetches]-> serve.py:/calc | the picked model per sid (acct.py)
- client/shell/login/login.js -[calls]-> client/pure_logic_modules/mycluck.mjs; -[writes]-> event stem:login | popover.js only named in a comment
- client/rewards/engine.js -[calls]-> client/shell/toast/toast.js:stemToast
- blind/locale.js -[fetches]-> client/shell/blind/*

## Edges in (top cross-area; full list: `grep -rn -- "-> toast.js" codemap/`)
- app.js, strip.js, cluckbtn.js, calc-coach.js, shell.js, rewards/engine.js -[calls]-> toast.js:stemToast | 6 caller files (not toast.js itself, and app.css only styles the classes)
- 12 client files -[calls]-> telemetry.js:stemT | app, cluck, nav, graph, intent, lockhelp, calc-coach, calc-pick, minicluck, flight, incident.mjs, shell
- app.js -[calls]-> repair.js:Repair, welcome.js:Welcome, calc-coach.js:CalcCoach
- app.js, nav.js, minicluck.js -[calls]-> popover.js | window.Pop
- every v7 CSS file -[reads]-> html.ui-v7 (set here by client/shell/fx.js, not the sugar client/rewards/fx.js)


## Tests
- Closest PW: tests/swap.pw.mjs, tests/autosave.pw.mjs, tests/copy-math.pw.mjs, tests/rewards.pw.mjs, tests/repair.pw.mjs, tests/welcome.pw.mjs, tests/welcome-first.pw.mjs, tests/login.pw.mjs, tests/calc.pw.mjs, tests/toast-note.pw.mjs, tests/popover.pw.mjs, tests/reload.pw.mjs, tests/update.pw.mjs, tests/blind.pw.mjs, tests/telemetry.pw.mjs.
- Closest unit: tests/fx.test.mjs, tests/telemetry.test.mjs, tests/flight.test.mjs, tests/offline.test.mjs, tests/rewards.test.mjs, tests/calc.test.mjs, tests/test_calc_pick.py, tests/copy.test.mjs.
- Harness/Seam: services are classic scripts on window globals (a global is the seam, unverified which specs swap one); the flag seam is `?ui=v7|off`; shell.js = DOM -> PW only.
- NOT COVERED: (unverified) a node test of shell.js §boot order; split-gate.test.mjs pins module order only.

## Invariants
- No student text is ever a field of the incident record (tests/INVARIANTS.md I11).
- The fx slow-probe result is session-only, no localStorage latch (client/shell/fx.js).
- telemetry.js drops `_` event names (intent.js log only); a proof never rides in telemetry (app.js).
- DIET strips rewards / Cluck / duck: rewardOn() is sugar-only (shell.js), `_wish_problem` returns None in diet (serve.py); the one exception is the authored hint card's duck icon (brain:projects/calc/topics/stem-stuff-invariants.md).

## Change checklist
- `client/shell/fx.js` flag logic (not `client/rewards/fx.js`) -> every `html.ui-v7` rule (30+ client files) -> tests/fx.test.mjs + tests/inputbox-static.smoke.mjs + tests/old-look.test.mjs (each test step that still opens the old look stands by name in tests/old-look.json, with its row).
- stemT event name or prop -> telemetry.js scrub, flight.js milestone mirror, intent.js `_` names -> tests/telemetry.test.mjs, tests/flight.test.mjs.
- §boot order -> index.html module order -> tests/split-gate.test.mjs, tests/reload.pw.mjs.
- offline.js upload or SW registration -> sw.js routing -> tests/offline.test.mjs, tests/update.pw.mjs.
- stemToast API (show / clear / config / curfew / curfewTick / curfewHide / pulse) -> its 6 callers (app.js, strip.js, cluckbtn.js, calc-coach.js, shell.js, rewards/engine.js) -> tests/toast-note.pw.mjs, tests/toast-gap.pw.mjs, tests/toast-outside.pw.mjs, tests/retry-wait.pw.mjs.

## Traps
- Login dialog missing in the app -> login.js / login.css are loaded only by client/labs/login-lab.html -> add to index.html + sw.js BASE to ship.
- Calc picker acts twice -> `window.stemCalcPick =` is assigned in calc-coach.js and calc-pick.js -> check which loads last.
- Telemetry misses the device tier -> client/shell/fx.js / flight.js moved after telemetry.js -> keep them the first scripts in index.html.

## Why
- `html.ui-v7` flag default on live (V7-FLIP) — locked NO-BORDER / state by fill / one grid: Why -> brain:projects/calc/topics/ui-v7-decisions.md (2026-11-14) [accepted]
- fx dim only at deviceMemory <= 1: Why -> #761 (2026-11-26) [accepted]
- Telemetry vs privacy signals (GPC opt-out) — opt out only on an explicit signal; GPC counts, adblock users get a same-origin proxy: Why -> brain:projects/calc/topics/telemetry-privacy-signals.md (2026-10-20) [accepted]
- Sugar rewards — sugar only, diet sees none; "Duolingo, duck version" but only-up, no daily streaks: Why -> brain:projects/calc/topics/sugar-rewards.md (2026-10-03) [accepted]
- NO-CLOSE Multitask floor (MT_CLUCK_MIN): Why -> #799 (2026-12-01) [accepted]
- Repair / welcome ladder look — Swiss grid + 1-3 word subgoal labels; hierarchy by size/weight: Why -> brain:projects/calc/topics/ladder-swiss-research-2026-11-22.md (2026-11-22) [accepted]
- Service worker + offline — offline needs a service worker, which needs a secure context: Why -> brain:projects/calc/topics/stem-stuff-vercel.md (#34) [accepted]
