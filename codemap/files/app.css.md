---
name: codemap-file-app-css
description: § anchor list of client/answer/drill_core/app.css (1995 lines, 11 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-17 @ d0b0ae8+W12
aliases: [app.css, root tokens]
up: ../drill.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# client/answer/drill_core/app.css

L2 page: section anchors only; edges live in the area page [drill](../drill.md). Find one with `grep -n '== §name ==' client/answer/drill_core/app.css` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint client/answer/drill_core/app.css` checks header = anchors).

Before the first anchor: the `:root` tokens: the Major Third 1.25 type scale `--fs--2..--fs-5` with line heights `--lh--2..--lh-5`, unitless `--lh` / `--lh-xs`; under ui-v7 the `--t-*` point at them; the one shared answer letter `--ans-letter-*` (step 1 20/28, 600, uppercase, `--ink-letter` #64729a; read by MC, pick-all and the typed multi letter). A token change reaches 20+ CSS files: run `node tools/operations/blast-radius.mjs --list` first.

- §entry-box: entry bar and dock (.top .dock .entry .code-box) — open when the code bar looks wrong
- §one-button: the one button system (.btn .btn-go .waiting) — open when any button looks wrong
- §main-column: main column — open when page width or spacing is wrong
- §freeze: freeze layer (#sentinel .freeze .freeze-in .more) — open when the sticky top looks wrong
- §question: question and choices (.q .choices .ch .opt .badge .txt) — open when the card or an option looks wrong
- §default-cue: default cue labelled Next (.nx .nf .ch.cue) — open when the Next cue looks wrong
- §cluck-surfaces: Cluck's surfaces (.ai-skin .ai-box .cl .cl-bar) — open when Cluck's box or sheet looks wrong. Phone sheet (TQ-3DF127 + TQ-E1A382, verified 2026-12-17 @ d0b0ae8+W12): live height = var(--cl-h) - --cl-full-gap (now 0px, edge to edge at full), --cl-full-rr 0px, --rr 30px at the dock; radius transition (--cl-settle 320ms) off in `[data-state=dragging]` and on for the settle; full-stop grab/header `translateY(env(safe-area-inset-top))`; cl-flat removes the body mask and live ask blur; rest-only skirt shadow one box-height below the box (gap 0 = var(--cl-h)).
- §scratchpad-copy: scratchpad + copy (.work .xb .xb-label .xb-save .xb-field) — open when the scratchpad looks wrong
- §multitask: multitask (.sash .pstrip .mt-mode .pad-fab) — open when split layout looks wrong
- §note: the toast (#toast and its states) — open when the note looks wrong
- §lock-help: lock-help modal (.lockhelp .lh-col .lh-say .lh-btns) — open when the help modal looks wrong

Also in app.css: the ui-v7 miss-hint card covers #fb, .chk and multi `.mparts .phint` (IB-4).
