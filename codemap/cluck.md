---
name: codemap-cluck
description: Cluck the genie on the client (cluck.js part 2, Ask button, glass Ask bar, Jev nudges, stages, mini-Cluck, brainrot, line pools) with edges, change checklist and tests.
type: codemap-area
status: active
verified: 2026-12-17 @ d0b0ae8+W12
aliases: [Cluck, genie, cluck.js, Ask Cluck, Jev, wish, sheet]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# cluck: the genie in the page

Purpose: cluck.js (drill part 2 of 3) streams a reply from serve.py `/explain` or `/chat`, caches it, renders text + figures + ```openui views, and owns Cluck's sheet and ask field.
Non-goals: no prompts, leak guards or reply gates ([server](server.md)); no figure / view rendering internals ([figures-views](figures-views.md)); no grading.

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/cluck/cluck.js` | Drill part 2 of 3: wish stream + cache (wishFromCache, wishEl; cache key `v2|code|round|tries|pick|build`; only a reply marked `X-Cluck-Reveal: 0` is cached, F3), live figures in a reply (wishFigs, viewImage, drawIn on `wish.fresh`), the peek (peekText), the sheet (clOpen, clDrag; NO-CLOSE on desktop; phone focus trap by two `.cl-edge` sentinels at the sheet ends, clFocusables, no key handler, TQ-2135F0; the scroll body `.cl-bd` is a focus stop, tabindex=0, r3fix-905), ask field (clAsk, clSend; phone: blur on send, no refocus after the reply, #841). The ask lock (`preTry` / `clPreTry`, TQ-E457CC) opens after the first graded try or that question's welcome-done flag (`stem-welcome-done-<code>`), is read again on `drill:problem` because a reload builds the bar before app.js paints the saved tries, and with no cached reply the idle wish stays (`idleStays`) so the field takes text (TQ-EE2ECF), while the pre-try idle starters still open without /explain. The idle starter state hides the scroll-down arrow/fade (clIdleSync `.cl-idle`, TQ-FC7C3F). Ask draft saved per question (TQ-E528ED); a sent typed question stays in that draft until its turn is saved, so a reload / next + previous before that (no word yet or half an answer) brings it back in the field, and a failed reply puts it back if the field is empty; a starter chip is never drafted, and one still answering at the first miss goes on (wishNew treats the busy idle wish as prev); test: tests/cluck-history.pw.mjs (a)-(h) (TQ-0703A8); the finished thread + Compare survive a reload in the one thread store (`stem-cluck-thread`), the box reply probed by try-index so a re-entry makes zero new /explain or /chat fetches (TQ-5F5478, TQ-F8F442, TQ-12C8AE); clSend/clCompare save the finished turn before the typing ends and pagehide saves a partial turn (TQ-5F5478); stemClOpen after a try runs clEnter and still opens when clEnter only focused the permanent box (TQ-4E1B18, lockhelp (k)); a miss being explained probes only that miss in the cache, never an older one, so a 2nd miss explains the new value. Phone sheet PR-A (W12 edge-to-edge, TQ-E1A382; verified 2026-12-17 @ d0b0ae8+W12): at full gap 0 and corner radius 0px; `--rr` follows the drag per frame (unchanged values skipped, transition off in `[data-state=dragging]`) and a settle writes its target `--rr`/`--da` once so CSS transitions the corners; at the full stop the grab strip + header shift by `env(safe-area-inset-top)` via transform; body swipe both ways, a viewport change mid-drag lands on a stop, no body mask / live ask blur while `cl-flat` moves. The static disclaimer `.cl-verify` lives in `.cl-ft` under the ask bar (G2; centred, always shown) and is the only copy: the old in-pane `.cl-verify` is gone (sheet bug 2). clSend's scrollReply keeps the reply inside the `.cl-bd` padding box, so it ends above the floating footer (TQ-906D19); clIdleSync's perm/idle are plain booleans. Reaches app.js through `bridge`. Has a CODEMAP header. | Cluck box, reply render (wishLine: code, **bold**, *italic*, __underline__, $..$ math), wish figures, the sheet, the ask field |
| `client/cluck/cluck_btn/cluckbtn.js` | The one Ask Cluck button top right of every question card, behind `html.ui-v7`: states (off / ready, aria-disabled + note), sheen, `html.cluck-ready`, FLIP morph card <-> phone proof box (mount). Reads cluck.js through `window.stemCluckAsk`. The public `stemCluckBtn.sync()` runs at once (cancels a queued frame) so callers like finishWelcome see the button ready in the same task `#ans` returns; observer bursts still coalesce through `later()`. | the Ask Cluck button, its toast, its sheen triggers |
| `client/cluck/cluck_btn/cluckbtn.css` | Ask Cluck button base chip (the card look is qcard.css §ick5-tr): chip look, disabled option A, fill sweep, sheen. | button look, motion |
| `client/cluck/ask_glass/ask-glass.js` | R3 glass Ask bar of Cluck's sheet behind `html.ui-v7` (classic script, `window.stemAskGlass`): liquidglass lens engine (MIT, vendored), aria-hidden synced copy of the reply, locked strip + unlock, thinking light, send morph (FLIP; returns a promise, retargets to the live pill box if it moves mid-flight; .sending hides the placeholder during the flight), focus modality flag `.ag-ptr` (pointerdown sets, Tab clears; the orange ring is keyboard-only, #841). A tap on the locked strip adds `.ag-lock-shake` (G4: one horizontal 4px/220ms shake; reduced motion none). Firefox gets plain frost (ag-frost). Has a CODEMAP header. | the Ask bar glass look or motion, the locked strip, the thinking light, the send morph |
| `client/cluck/ask_glass/ask-glass.css` | Glass Ask bar under `html.ui-v7` only: floating footer, layers (.g-copy .g-tint .g-rim .g-haze .g-lock .g-sweep .g-think), send button, locked strip, thinking ring, fallbacks (.ag-solid, .ag-frost). Where: every rule is `html.ui-v7 ...`; the 560px desktop cap (ui-v7-decisions.md item 1) was removed Nov 28 — now the footer is the panel less a 12px inset, 56px high (ask-glass.css §footer). Orange focus outline only `:not(.ag-ptr)` (keyboard focus). The see-bottom chevron disc sits 12px clear above the ask bar (TQ-7A2DFC). §drag-fade: on desktop the ag-frost blur sits on a static `::before` that fades to the flat tint by opacity during a drag (`html.side.mt-drag`); lens copy/haze fade the same way, on every engine (TQ-8F3DAF, TQ-1C1EB2); `.cl.cl-idle > .cl-bd.below` drops the text fade for idle starters (TQ-FC7C3F). G2/G4: `.cl-verify` sits under the ask bar in the footer, and `.cl > .cl-bd` padding-bottom also reserves that line (1.2rem + `--s2`) so reply text never sits under the bar or the disclaimer (TQ-906D19); locked-strip shake keyframes (`ag-lock-shake`, 4px/220ms, reduced motion none). | bar colours, sizes, fallbacks, thinking look |
| `client/cluck/jev_nudges/intent.js` | Event-line log and rule counters (Jev); one arbiter (`arbitrate()` + `PREC`, J12) picks at most one action per event (help modal or duck nudge); `jevOut()` routes the duck line to a toast (`JEV_TOAST` default on, `?jevtoast=0` = off); no nudge for 8 s after a return (J3), a visible Cluck reply counts as help (J6), a pending check is not "no answer" (`_pend`, J17); no help modal when no reply chip is visible (`reason=nohelp`, J1); toast outcome kinds + seen clock (gap doubles only on dismiss, J2), dec/out decision log + `n_*` counters (J11), session snap/restore via sessionStorage (J15), `_ladder` log + S7 only before any try (J8); student buckets c1/c2/c3 (`bucket()`/`CLASSES`, BARNUM kill switch) pick the nudge toast pool and ride dec/take as `cls`, shadow `rush` dec, the `first` first-item invite, and gated-bank toast suppression (`wish`) (JB1-JB7); `jev_item` telemetry event carries `cls` (TQ-4A80E2). | Jev rules, help timing |
| `client/cluck/jev_nudges/lockhelp.js` | "Let me help you with that!" modal; "Open help panel" clicks the visible reply chip so the panel is never blank (J1). | lock help |
| `client/cluck/verdict_card/verdict_card.js` | Verdict card widget (locked spec 2026-12-20, mock v22 = truth), on by default (`?vc=0` / `stem-verdict-card`=0 turns it off): 8 states, mock mallard duck, expand-in-place, sticky stack + roll-up; rem-only, JS measures/root-font scales; derives real `sign`/`units` cards from student text + printed unit (`^n` sup, no inference), generic `Check your answer` for unknown/no-reason hints (no hint text; repeat reuses an earlier same-part identical trimmed text reason only), per-try multi status snapshots (`.vc-okp`/`.vc-x`/`.vc-none`, count, right no parts row), and a `Checking your answer...` card only while `html.grading` and panel open for typed num/expr/text or a multi part (never mc/pick-all/fix/proof; same-slot result replace; fail removes slot); listens `drill:answer`/`drill:problem`, places cards in Cluck `#clTabEP` by try group; leaves `verdict-v7.css` untouched. | verdict card states, stack, expand |
| `client/cluck/verdict_card/verdict_card.css` | Scoped `.vc-*` styles for the verdict card: CLUCK role tokens, rem-only sizes, small-card container query, class-based unit-chip bottom alignment (`.vc-ub`, no new `:has`) and `.vc-none` paper part fill, motion only under prefers-reduced-motion no-preference. | verdict card look/motion |
| `client/shell/stages/stages.js` | Cluck's ONE wait status line while he works (`window.Stages`): current stage gerund while running, past tense when done, slow line on failure; the proof cap timer rides the same line (G1), started in `make()` when `cap` is set so it counts from 0 before any stage event (Cluck's callers pass no cap: no chip). Feeds `\x1e` stage events. | wait UI |
| `client/shell/stages/stages.css` | Styles of the one status line: the left-to-right CSS glow sweep while running (`prefers-reduced-motion` = plain text), no spinner/tick/ellipsis. | wait UI look |
| `client/cluck/mini_cluck/minicluck.js` | Tiny Cluck on a sub-step (POST /mini). | mini-Cluck UI |
| `client/cluck/mini_cluck/minicluck.css` | Styles of the tiny Cluck. | mini-Cluck look |
| `client/cluck/brainrot.js` | Brainrot corner (sugar mode only); none under 900px wide (ICK5-NOROT). Docked v7 = BRICK-WALL: 4 columns of 2 portrait tiles, each column at one of four FIXED seams (130 / 55 / 180 / 95), in a 234px rounded, masked window; tiles loop per-tile and never reload. Dock: tiles reveal 600ms after playing (TQ-F9EA74), 1.5s tab-return grace with no wireframe (TQ-FF9DBF), 170% crop so YouTube title bars clear (TQ-A44A24), top fade 4px (TQ-8508D1). | brainrot corner, docked tile layout |
| `client/cluck/pops.js` | When Cluck may crack a humor pop (pure). | humor pop rules |
| `client/resources/texts/` | Cluck line pools (JS data: repair, nudge, seen, stage lines; nudge-lines.js also carries DRAFT c1/c2/c3/first toast pools, JB2 Dec 9) and payload spec (payload.mjs). | Cluck wording |

cluck.js sections (`grep -n '== §name ==' client/cluck/cluck.js`): §genie (wishLog, ckKey, ckPut, wishFromCache, wishEl, wishReset, wishNew) · §live-figs (leadOut, slotsResolve, viewImage, figDrop, wishFigs, wishHTML, wishBody, wishCut) · §peek (peekText, ctaHTML, wishPaint) · §sheet (clEl with the phone edge sentinels `.cl-edge` (clFocusables, tabindex toggled by clPlace; TQ-2135F0), clDrag with the one phone drag (v1): between full and the dock the real sheet resizes — top edge moves by transform, body + ask bar counter-translated and pinned to the screen bottom via sheetLift/sheetPin, --cl-bt the rest spacer — and below the dock it translates; a body swipe runs both ways (bodySwipe, sheet.mjs) and rolls on into the body's scroll at full; release = snapV1 (sheet.mjs); --rr follows the drag per frame (radiusAt 30→0, unchanged values skipped so a below-dock drag writes nothing; no radius transition in [data-state=dragging]) and a settle writes its target --rr / --da first, so CSS fades the dim and transitions the corners while the spring runs (reduced motion instant); full is edge-to-edge (--cl-full-gap 0px, --cl-full-rr 0px) and the full-stop grab strip + header shift by env(safe-area-inset-top) with a transform (same settle timing); a viewport change mid-drag lands on a stop; the phone panel has no rim (TQ-E1A382 verified 2026-12-17 @ d0b0ae8+W12); clPlace, clOpen, clWait, clPerm, cluckToast; clTop (TQ-F499CA) lifts the phone first stop below the last fully visible MC tile (#q .choices .opt bottom + 8px) on long questions, capped so MINH = round(40% of viewport) stays for the sheet (sheet.mjs firstStopTop); live sheet height = fitLive(): visualViewport.height (fallback innerHeight), refit on window + visualViewport resize, deferred to the next rest (atRest) while moving, sheet-coloured box-shadow skirt one box-height below the box at rest (gap 0: exactly var(--cl-h); overflow stays hidden, no ::after)) · §ask-field (clIdleSync (adds `.cl-idle` for the idle starter state: hides the scroll-down disc/fade, TQ-FC7C3F), clAskFocus, clAsk, clLockSync, askFit, clTry, clStatus, clHist, clSend). T1 (Dec 8): clOpen starts the phone rise in the tap's frame and defers clAsk/clTab/focus/measuring to rAF + a task; clWait holds the sheet's busy state (`.cl-bd[aria-busy]`) from that tap until the reply's first painted line (wishFrame), a cached reply or its error line — and clTab clears it on close; the one visible wait indicator is the stages.js status line (gerund running, past when done; G1); a wish stream first flushes a still-pending deferred phone build synchronously (`clFlushOpen` in clOpen, at most once, before stream start/first chunk/finish) so the status line and the error line land even if the deferred rAF+task has not run yet.

## Entry points
- cluck.js: `drill:answer` listener, `window.stemCluckAsk` (the button), `clSend` (§ask-field).
- intent.js: MutationObserver + the stemT event line; lockhelp.js: `window.stemLockHelp`.

## Edges out
- cluck.js -[calls]-> app.js:bridge | static import
- cluck.js -[calls]-> incident.mjs, mode.mjs, quack.mjs, sheet.mjs, speak.mjs, steps.mjs, drawin.js | static imports
- cluck.js -[calls]-> views.js | dynamic import on the first ```openui fence
- cluck.js:wish -[fetches]-> serve.py:/explain | POST, text stream; header X-Cluck-Reveal
- cluck.js:clSend -[fetches]-> serve.py:/chat | POST, text stream; 429 = limit
- cluck.js -[calls]-> graph.js:Graph.render, stages.js:Stages, ask-glass.js:stemAskGlass, calc-coach.js:CalcCoach.chrome, brainrot.js:stemBrainrot
- cluck.js -[writes]-> window.stemClOpen, stemCluckAsk, stemCluckClose, stemCluckModal, stemCluckOpen, stemIdleTap, stemLayout
- cluck.js -[writes]-> event stem:layers; localStorage stem-wish, stem-ob-cluck
- cluckbtn.js -[calls]-> cluck.js:stemCluckAsk; -[writes]-> window.stemCluckBtn, html.cluck-ready; -[reads]-> event drill:problem, drill:bank
- lockhelp.js -[calls]-> cluck.js:stemClOpen, cluckbtn.js:stemCluckBtn; -[writes]-> window.stemLockHelp
- intent.js -[reads]-> window.stemBank, stemLadder; -[calls]-> lockhelp.js:stemLockHelp; -[writes]-> window.stemJev, localStorage stem-jev
- stages.js -[reads]-> resources/texts/stage-lines.js
- minicluck.js -[fetches]-> serve.py:/mini; -[calls]-> views.js (dynamic import), popover.js
- brainrot.js -[reads]-> window.stemBrainrotWanted, stemBrainrotWarm, stemLayout

## Edges in (top cross-area; full list: `grep -rn -- "-> cluck.js" codemap/`)
- shell.js -[calls]-> cluck.js | static import
- app.js -[calls]-> stages.js:Stages, cluckbtn.js:stemCluckBtn, lockhelp.js:stemLockHelp, intent.js:stemJev
- nav.js, strip.js, toast.js -[calls]-> cluck.js:stemCluckModal
- calc-coach.js -[calls]-> cluck.js:stemCluckOpen
- serve.py:§genie -[writes]-> reply text, X-Cluck-Reveal, stage lines
- qcard.css:§ick5-tr -[styles]-> the Ask Cluck button

## Tests
- Reply pin (A1 cluck-pin): on phone v7 send slides the sheet full by transform, pins the question 0.4em under the header, holds the bottom stop with spare room, uses the mock pill/count + 14/16px thread gaps and drops the caret (stages line stays); desktop/flag-off keep the old send scroll. v7 on phone AND desktop (mock 8): no caret, no 900 ms wait, the stages line goes quiet (`Stages.quiet()`) in the frame of the first word and keeps its y. Smoke: tests/cluck-pin.smoke.mjs.
- Reply pin cards (#923): the pin's last-element/spare check also counts the verdict cards (`.vc-slot`) and the main reply, so a card mounting while the reply types leaves the pinned question still; reply 1 is replaced in place by reply 2 (card 1 stays under the live reply; answer reloads keep that fallback order). Each chat turn saves the graded-try count `n` when sent (its reply copies it): turns with `n` 0 or 1 stay in the base `.cl-thread`, turns with `n` 2+ get their own `.cl-thread` right after card `n` (a missing card falls back to the newest card's thread, else base), cards mount after earlier try groups and before their own thread so no turn moves, old `after` records load into those groups, Compare sits at the end of the group before the right card, and desktop reload restores the saved reply/thread with no request; `clPinInit` unobserves removed cards and `wishNew` resets the pin when an idle wish is cleared.
- Desktop verdict card (TQ-14034F): no pin there, so clCardShow (microtask after drill:answer) scrolls the newest `.vc-slot` into the reading box with clShow, the same scroll the send uses. A graded try is the student's own action, like a chat send, so it also brings its card into view after a scroll up by hand. Never while a chat reply types (wbusy; nor when it ends). Test: tests/verdict-card.pw.mjs "1280 card on". Open: while `.cl-idle`, ask-glass.css drops the bottom fade, so a list scrolled up by hand shows cards behind the small text.
- Reply typing (A2): wishType/wishFrame type at WISH_CPS = 120 chars/s on a time cursor that is independent of the refresh rate (TQ-6033A8); under ?ui=v7 wishFade puts one soft --w-fade (4em) gradient over the newest plain words while typing, formulas/figures/tables whole, none under reduced motion (TQ-29B85E). Smoke: tests/cluck-type.smoke.mjs.
- Closest PW: tests/cluck-v2.pw.mjs, tests/cluck-btn.pw.mjs, tests/cluck-drag.pw.mjs, tests/stages.pw.mjs, tests/lockhelp.pw.mjs, tests/minicluck.pw.mjs, tests/brainrot.pw.mjs.
- Smokes: reply-cache-state, cluck-noclose, ask-glass, ask-align, chat-stages, sheet-lag, ff-drag (desktop drag pauses glass on every engine, TQ-8F3DAF, TQ-1C1EB2).
- Closest unit: tests/sheet.test.mjs, tests/intent.test.mjs, tests/stages.test.mjs, tests/pops.test.mjs, tests/seen.test.mjs, tests/nudge.test.mjs.
- Harness/Seam: the LLM is faked at the HTTP edge (serve.py with CLAUDE_BASE / OPENROUTER_BASE -> a local fake server, tests/views-oui.pw.mjs); cluck.js = DOM -> PW; pure parts in pure_logic_modules (node).
- NOT COVERED: (unverified) no node test builds the §genie cache key directly.

## Invariants
- Only a reply marked `X-Cluck-Reveal: 0` is cached (F3).
- Desktop never folds the sheet (NO-CLOSE); phone keeps X / Escape.
- Replies use OpenUI Lang only (CLAUDE.md render standard).
- Cluck never grades or reveals a pick with no recorded try (F4 fail-closed).

## Change checklist
- Reply text format (```fig / ```openui, stage lines) -> serve.py livefig / views_gate + cluck.js §live-figs + views.js -> tests/views-oui.pw.mjs + tests/test_views_gate.py.
- Cache key or X-Cluck-Reveal -> cluck.js §genie + serve.py -> reply-cache-state smoke.
- A window.stemCluck* name -> every caller in Edges in (grep the name in client/).
- Sheet / layer open-close -> stem:layers -> Cluck / popover handlers; no in-app Back button (tests/ios-back.pw.mjs checks no `#qback`).
- Stage line text -> resources/texts/stage-lines.js, serve.py §stage-events -> tests/stages.test.mjs, chat-stages smoke.

## Traps
- Mini-Cluck missing in the app -> minicluck.js is loaded only by client/labs/mini-lab.html -> add it to index.html + sw.js BASE if it is to ship.
- /mini fails on Vercel (unverified) -> vercel.json includeFiles lacks server/mini_cluck/mini.py -> add it.
- Editing pops.js changes nothing in the app -> no page loads it (only tests/pops.test.mjs) -> wire it first.
- A stages.js change breaks the drill -> it lives in client/shell/ but app.js and cluck.js both call it -> run both specs.

## Why
- Replies = OpenUI Lang only — one render standard, not a competing 15th format: Why -> brain:projects/calc/topics/openui-render-arch-plan-2026-10-18.md (2026-10-18) [accepted]
- NO-CLOSE (desktop sheet never folds): Why -> #799 (2026-12-01) [accepted]
- Reply cache + F1/F2/F3 desync fixes: Why -> #765 (2026-11-26) [accepted]
- F4 fail-closed (no reveal without a try): Why -> #772 (2026-11-27) [accepted]
- Chat turns, junk / injection gate — 5 turns; a junk/injection gate runs before Cluck; Claude first on the pipe: Why -> brain:projects/calc/topics/cluck-chat-gate.md (2026-10-05) [accepted]
- Jev intent sensing — Jev decides the next action first, homebrew rules as the fallback: Why -> brain:projects/calc/topics/jev-constitution.md (2026-11-19) [accepted]
- Lock help + 10 s second try — 10 s wait, then a Jev help modal, no box: Why -> brain:projects/calc/topics/lock-help-2026-11-05.md (2026-11-05) [accepted]
- Mini-Cluck lab-only: Why -> (unrecorded)
