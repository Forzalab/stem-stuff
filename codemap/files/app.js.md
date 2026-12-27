---
name: codemap-file-app-js
description: § anchor list of client/answer/drill_core/app.js (2562 lines, 12 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-01 @ 7884d04
aliases: [app.js, drill part 1]
up: ../drill.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# client/answer/drill_core/app.js

L2 page: section anchors only; edges live in the area page [drill](../drill.md). Find one with `grep -n '== §name ==' client/answer/drill_core/app.js` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint client/answer/drill_core/app.js` checks header = anchors).

- §markdown-tex: markdown + TeX render (renderMath, tok, hl, codeblock, md) — open when question text or math renders wrong
- §grading: the one on-device grading place (frReq, net, check, staged, same, sig3, unitOk, exactInt, answerOf) — open when a verdict or sig-fig rule is wrong
- §entry-box: code bar + upload + suggestions (isProof, oneBox, syncCode, putCode, knownCodes, sugShow, sugPick) — open when code entry or suggestions break
- §load-shapes: grey shapes while a bank or question loads (skWait, skShow, skPaint, skDone) — open when shapes stay up, miss or sit wrong
- §banks: practice banks (bankChanged, leaveBank, openBank, openBankIn); the last code asked wins (askN, bankN, asked) — open when switching banks
- §problem-state: load and render one problem (setBusy, getProblem, load, render, proofHome) — open when a problem loads or draws wrong
- §twist-chip: Twist chip + its one-time toast (twistChip, twistPop, twistToast, snackChg, drawFigures) — open when the Twist chip acts up
- §welcome-q1: the welcome Q1 (welcomeDue, welcomeLadder, welcomeQ) — open when the first-visit question is wrong
- §repair-ladder: repair ladder after a miss (repairAfterMiss, genLadder, repairSkip, repairPick, rpUnmount) — open when ladder steps misbehave
- §mc-arrow: MC render + the one arrow (renderQuestion, keyMovedHint, ladderStep, ladClock, midNotes, docHTML, drawDocFig, keyfFit, keyfLayout, keyfRows) — open when MC options, mid-notes, keyframes or the Key formulas card fit and balanced rows draw wrong
- §second-try: the 10-second wait (startWait, cancelWait, waitPaint, waitSave, curfewNudge — silent until a blocked attempt pops the duck toast) — open when the second-try timer or curfew nudge breaks
- §freeform: typed answer, same arrow (wireFF, xPreview, submitFF, proofCE, proofField, ceField) — open when a typed or proof answer box misbehaves
- §multi: multi-part answers (wireParts, submitPart, partFeedback, settle, record, doneStore, saveDone, doneExit) — open when a multi-part item grades or saves wrong

Also in app.js (no anchor of its own): the one Check / Next key per answer family (nextBtn, keyVerdict / keyReset / keyBusy, IB1_GO; the look is verdict-v7.css §key), the multi part key (partKey), the grey `how` hint (phow), `feedback` / `partFeedback` keeping a typed Check visible on a ui-v7 miss (IB-4).
