---
name: codemap-answer-ui
description: The v7 answer surfaces (answer strip, typed fields, MC / pick-all bento tiles, verdict key, question card) with edges, change checklist and tests.
type: codemap-area
status: active
verified: 2026-12-01 @ 7884d04
aliases: [answer strip, bento, verdict key, qcard, IB-1..IB-7, MCX, typed field]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# answer-ui: strip, tiles, key, card (behind html.ui-v7)

Purpose: the look and motion of answering; app.js builds the answer DOM and these files observe it (MutationObserver / drill:problem) and restyle or re-lay it.
Non-goals: no grading or answer state ([drill](drill.md) app.js); no Cluck logic ([cluck](cluck.md)); nothing when `html.ui-v7` is off. Design rationale lives in CSS block comments and docs/design/, not here.

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/answer/answer_strip/strip.js` | Answer strip: typed, MC, pick-all, multi-part. `[data-ptr]` marks only `.code-box` on pointerdown (typed field focus ring shows for every focus); IB-3 THINKING ring (ib3Start / ib3Run / ib3Sync, transform-only WAAPI, input readOnly while `html.grading`), IB-4 VERDICT ring (ib4Sweep / ib4Sync / ib4Judge). | the answer strip, the code box pointer focus flag, the thinking ring, the verdict ring |
| `client/answer/answer_strip/strip.css` | Answer strip styles; IB blocks at the file foot (html.ui-v7): IB-1 static typed field, IB-2 focus + typing motion, IB-3 thinking ring, IB-4 verdict ring (IB-3/IB-4 share an inset 0 `--ring-field` border mask), IB-5 multi key column, IB-7 miss-hint gap, SINK well, HINT-UNDER `.phow`. Sizes are in the block comments. | strip look, typed-answer field look, multi key slot, focus lift, the thinking / verdict ring, the miss hint gap |
| `client/answer/answer_strip/bento_feat.js` | bento4 pure (no DOM): classify each option (TOKEN/SHORT/WIDE/TALL/LONG) from probe measures -> shape prefs + hero weight. Smoke: `tools/audits/bento_feat_smoke.mjs`. | bento content class |
| `client/answer/answer_strip/bento_cost.js` | bento4 pure (no DOM): ordered exact-cover top-K search + variety cost (W weights) + seeded pick; node cap + time guard; stacked fallback. Smoke: `tools/audits/bento4_smoke.mjs`. | bento layout search, tile shape / ambition tuning (W block) |
| `client/answer/answer_strip/bento_fill.js` | PHONE-FILL pure (no DOM), <= 480px: tile weight from text length, linear-partition rows, 60-column spans, row-height stretch. | phone MC / pick-all justified rows |
| `client/answer/answer_strip/bento.js` | MC + pick-all options behind `html.ui-v7`: FLOW layout (flowLayout / flowCols); `choice_style` from `.choices[data-cs]` picks `text` (textCols, 2 equal columns; `window.stemMcCols` forces 1..3) or `math` (flowCols). The older mosaic + phone-fill code is kept, unused. KaTeX in MC tiles rides 1.25em (mathFit `--mz` scales from it, TQ-83AE6C). | MC / pick-all tile layout |
| `client/answer/answer_strip/bento.css` | MC / pick-all option look under `html.ui-v7`: state by fill (no borders); `.fill` phone rows (section C); section E swiss tile; section F MCX-1 TEXT (equal tiles, words left) vs MATH (centred) keyed on `.choices[data-cs]`; MCX-4 pick-all same look. Sizes in rem (ZOOM-C). Tile words = the question body step 0 (16/24); letter = Major Third step -1 (12.8/16), dim ink (LETTER-STEP-1, owner pick V2, Dec 6). Before Check, a pick dims the other tiles' ink (--mc-dim) except a judged `.wrong` tile, which keeps --wrong-on (TQ-35CE25). Smoke: `tests/mc-tile-type.smoke.mjs`. KaTeX 1.25em in MC tiles (TQ-83AE6C). The picked flow letter is `--action-on` (ICE Dec 28). | MC option colours, tile look |
| `tools/audits/mc-font-probe.mjs` | Repro probe (not a suite): computed tile words / letter / body / ask / KaTeX sizes on BANK_PSY4 + local BANK_P4X at 390/1280; exit 1 on a tile/body or letter/step -1 mismatch, or an unshrunk non-data-x tile KaTeX not at 1.25x the body KaTeX (TQ-83AE6C; `--mz`-shrunk / data-x tiles skipped). | the MC type-step contract; run before/after the bento.css type rules |
| `client/answer/answer_strip/verdict-v7.css` | Verdict under `html.ui-v7`: the verdict slot is the Cluck button; §key = the ONE Check / Next key of every answer family (typed #ansGo, multi .send, MC / pick-all #mcGo, proof); its `<path>` morphs arrow -> spin -> cross / tick via CSS `d` (driven by app.js keyVerdict); §ick4-wrap = proof field `.pwrap > #ans[contenteditable]`. Anchors: §proof-v7 §ick4-wrap §verdict-morph §key §vmark. ICE (Dec 28/29): a pressable Check key (and its spinner) and EVERY pressable Next (also after a final miss) are `--action` / `--action-ink`; empty, `.k-wait`/`.k-bad` retry Check and restored-wrong Check are `--float` face + `--line` arrow; `.k-ok` tick = `--correct-fill`. Typed field focus ring = inset `--ring-field` on `::before` (`clip-path: border-box`, inside the edge, every focus incl. tap); key `:focus-visible` = `.125rem` outline at `-.3125rem` (`--action-ink` on ice, `--focus` on navy/quiet). The code arrow follows app.css `.btn-go`. Key corners = `--r-key`; a beside / tile key is not square, its slot is a size container and the corner is `--r-key-k` of the height (KEY-35). | verdict slot, joined row + Next, the Check key, key stages |
| `client/answer/qcard/qcard.js` | Question card hero behind `html.ui-v7` (QCARD-SWISS v2): last sentence -> big title, ghost numeral, Twist chip to the meta row, ASK-PIN strip, anchor() = ANCHOR-BOTTOM, shortText() -> `.qshort`; §ghost-glass (glassDefs, scrims), §frost (one `.qfrost` sheet + lens()). | question card layout, title / setup split, the ask pin, the bottom anchor, the glass, the frost lens |
| `client/answer/qcard/qcard.css` | Hero card look under `html.ui-v7`: Swiss grid (--qpad), ghost numeral, sticky ask strip, §ick5-tr = Ask Cluck squircle floated top right (--ick5-size knob), GAP-BAND. Anchors: §ick5-tr §ick4-squircle §fig-top §ghost-glass §frost. Smokes: `tests/ghost-glass.smoke.mjs`, `tests/cluck-raise.smoke.mjs`. | question card look, ghost numeral, the Ask Cluck squircle, the frost sheet ICE: the Ask Cluck off fill is a 20% --action wash (duck on it 1.99:1). |

## Entry points
- strip.js: MutationObserver on the answer DOM. bento.js: `drill:problem` + MutationObserver. qcard.js: `drill:problem` / `drill:bank` + MutationObservers.
- MC key place (C1): bento.js sets `.choices[data-key]` = beside (text tiles 15rem+, numbers one per row) / tile (numbers 2+ per row) / below (pick-all, narrow text) and calls `window.stemKeyPlace` (app.js placeKey), which moves `.chk.key-slot`; look = bento.css section G + verdict-v7.css §key-c1. renderQuestion lays the tiles out at once (`stemBento.now`; `.key-still` = no transition while laying out), and qcard.js builds the card on `drill:problem` itself, not a frame later, so the start toast measures the final page. The one-time "Looking for the key?" hint shows only for `below`. The key keeps class `send` (toast.js finds it by `#q .send`). On phones `main::after` keeps the old key row's height free at the page foot, so a floating toast has a place off the answers (tests/toast-gap.pw.mjs).
- The 10 s wait after a miss: app.js startWait sets `.waiting`; every key (typed, pick-all, single MC via `#q:has(.choices.waiting) #mcGo`) shows a 3px grey ring on its edge (verdict-v7.css `vd-wait` moves app.css's `--sweep`; the ring's time is the app clock, set by app.js `ringClock` on each `animationstart` and on a key placeKey moved; `--wd` = elapsed time for the frame before that), no tile drain under ui-v7. In the side column verdict-v7.css gives `#freeze` 8px each side for the typed row's focus lift and puts `.sash` back on top. Flag off keeps app.css's sweep and drain, so ui-v7 tile rules set `background-color` only. Reduced motion: 10 still steps, one per second (`steps(10)`).
- Key look: verdict-v7.css §key; key logic: app.js keyVerdict / keyReset / keyBusy ([files/app.js.md](files/app.js.md)). Enter asks the same key first (app.js keyOff: off or k-wait = no send), so the same wrong answer is never sent twice.

## Edges out
- bento.js -[calls]-> bento_feat.js:stemBentoFeat, bento_cost.js:stemBentoCost, bento_fill.js:stemBentoFill | window globals
- bento_cost.js -[calls]-> bento_feat.js:stemBentoFeat
- bento.js -[reads]-> DOM .choices[data-cs], event drill:problem
- bento.js -[calls]-> app.js:stemKeyPlace (placeKey) | window global; without it: event drill:keylayout
- strip.js -[reads]-> html.grading, field verdict classes
- qcard.js -[calls]-> titles.mjs | dynamic import
- qcard.js -[reads]-> event drill:problem, drill:bank
- qcard.css:§ick5-tr -[styles]-> cluckbtn.js button
- verdict-v7.css:§key -[styles]-> app.js keys #ansGo, #mcGo, .send, .nx
- *.css (this area) -[reads]-> app.css :root tokens `--ans-letter-*`, `--fs-*`, `--action*`, `--ink*`

## Edges in (top cross-area; full list: `grep -rn -- "-> bento" codemap/`)
- client/shell/fx.js -[writes]-> html.ui-v7 | turns this area on (not client/rewards/fx.js)
- app.js -[writes]-> answer DOM, html.grading, field verdict classes, .choices[data-cs] (from bank field `choice_style`)
- sw.js -[precaches]-> every file in this area
- splash_skeleton.mjs -[reads]-> rendered card / bar / tile CSS

## Tests
- Closest PW: tests/c1-key.pw.mjs (key place), tests/mc-bento.pw.mjs, tests/strip-layers.pw.mjs, tests/strip-layers-mc.pw.mjs, tests/qcard.pw.mjs, tests/verdict-card.pw.mjs (characterization).
- Smokes (lane tests/smokes.pw.mjs): inputbox-static, mc-tile-type, mc7, mc-align, ghost-glass, cluck-raise, verdict-draw, verdict-morph, key-moved-hint.
- Closest unit: none in tests/; tools/audits/bento_feat_smoke.mjs + bento4_smoke.mjs (node).
- Repro probe: tools/audits/mc-font-probe.mjs (Playwright; BANK_PSY4 + local BANK_P4X; exits 1 when a tile's words/letter leave the body step).
- Harness/Seam: bento_feat / bento_cost / bento_fill = pure node (globals, no DOM); the rest DOM -> PW. Seam: `window.stemMcCols`.
- NOT COVERED: bento pure halves in CI (tests/run-all.sh names neither tools/audits smoke); the unused mosaic path.

## Invariants
- IB-3 / IB-4 rings move by transform only under a static mask; reduced motion = static ring.
- With `html.ui-v7` off these files are inert (inputbox-static.smoke.mjs flag-off case).

## Change checklist
- Class or DOM shape app.js renders -> strip.js / bento.js / qcard.js observers + selectors here -> the closest PW above.
- `choice_style` values -> app.js renderQuestion, bento.js, bento.css section F, tools/bank_tools/mc_style.py, SCHEMA.md -> mc-tile-type smoke.
- Key geometry (60px / 44px) -> verdict-v7.css §key, strip.css IB-5 -> inputbox-static + mc-tile-type smokes.
- Card / tile / bar CSS -> rerun tools/build_and_ship/splash_skeleton.mjs.
- A token read here -> `node tools/operations/blast-radius.mjs --list`.

## Traps
- Tiles lay out wrong after a script reorder -> bento globals missing -> keep feat -> cost -> fill -> bento order in index.html.
- `grep '== §ick12-key =='` finds nothing -> §ick12-key / §ib1-key / §ib5-key are names in notes, not anchors -> grep the selector instead.
- A smoke fails only flag-off -> a v7 rule leaked outside `html.ui-v7` -> scope the selector.

## Why
- Unified answer input (IB-1..IB-7) — one owner per signal, so Soft lift ships with no doubled feedback: Why -> brain:projects/calc/topics/inputbox-redesign.md (2026-11-24) [accepted]
- One key for every answer type, shape-morphing stages: Why -> #769 (2026-11-26) [accepted]
- Swiss type ratio card vs MC tiles: Why -> #762 (2026-11-26) [accepted]
- v7 NO-BORDER / state by fill — the locked v7 grid, no border, state read from fill: Why -> brain:projects/calc/topics/ui-v7-decisions.md (2026-11-14) [accepted]
- Desktop hides Ask Cluck on the card: Why -> #798 (2026-12-01) [accepted]
- Unused mosaic code kept in bento.js: Why -> (unrecorded)
