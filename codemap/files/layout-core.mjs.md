---
name: codemap-file-layout-core-mjs
description: § anchor list of client/cluck/figure_language/layout-core.mjs (1543 lines, 14 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-01 @ 7884d04
aliases: [layout-core.mjs, figure language engine]
up: ../figures-views.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# client/cluck/figure_language/layout-core.mjs

L2 page: section anchors only; edges live in the area page [figures-views](../figures-views.md). Find one with `grep -n '== §name ==' client/cluck/figure_language/layout-core.mjs` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint client/cluck/figure_language/layout-core.mjs` checks header = anchors).

- §language: vocabulary (POINT_OPS, SHAPE_SIGS, LAYER_SIG, KINDS, TONES) — open when adding a shape or op
- §parser: tokenizer + statement parser (tokenize, parseTokens, parseStatement, splitDone, planValue) — open when a statement will not parse
- §geometry: polygon + point helpers (triangulate, segPoly, geomPts, sidePoint, measureOf) — open when contact or containment maths is wrong
- §curve: Curve through named points (crBeziers, flattenCurve, taper) — open when a Curve is wrong
- §session: createSession state, val, pointOp, named, compute, curveGeom — open when a shape lands in the wrong place
- §layers: Layer / Union specs (layerSpec, unionSpec, meta, stepOf) — open when step layers or unions misbehave
- §conflicts: pair + containment checks, hints, mover (pair, containment, conflictsOf, tryMover, check) — open when an overlap finding or push vector is wrong
- §settle: DAG settle (combine, block, settle, detectCycles, validateFix, rebuild, applyFixes) — open when Fix or cycles misbehave
- §stream: incremental input (snapshot, addText, push, end) — open when streaming input mis-parses
- §findings: plan / pending / meta / leak findings (planOut, pendingFindings, metaFindings, applyShush, leakFindings) — open when a finding message is wrong
- §result: result() output object — open when the output shape changes
- §ghosts: dashed ghosts as data (paramsOf, ghostOf, ghostLine) — open when a ghost is wrong
- §scene-summary: one line per shape for the LLM (sceneSummary, planLines, legendLines, stepLines, formatFindings) — open when the LLM-facing text is wrong
- §view-layout: screen view + label layout (layoutView, fitView, zoomView, toScreen, remap) — open when a label placement or zoom is wrong
