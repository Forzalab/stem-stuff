> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# CODEMAP

> ⚠️ READ THIS FIRST. Do not explore/grep/cat the code yourself before reading this map and the target file's header. Blind exploring burns your tokens. (Hook-enforced: brain w147-guard E6.)

L0 of the code wiki. Pick an area below, open its page (L1: files, edges, tests, change checklist, traps, why), then the file's CODEMAP HEADER and one section: `grep -n '== §name ==' <file>` (L2 section lists of the biggest files: `codemap/files/`). Line numbers are never kept.
Edges read `src -[verb]-> dst | note` (verbs: loads calls fetches reads writes styles precaches hooks mirrors). Who points at X: `grep -rn -- "-> X" codemap/`. Tests for a file: `tests/run-all.sh --affected <file>`. Words: [glossary](codemap/glossary.md).
Before an edit: brain `_files/ref/legacy-code-feathers/CIA-GUIDELINES.md` (change-impact rules). Moved or added a file? `python3 tools/repo_checks/codemap.py fix`, then fill its TODO row in the same PR (rows live here and in codemap/*.md; CI runs `codemap.py map`).

## Areas
- [drill](codemap/drill.md): index.html, app.js (part 1), app.css tokens, nav.js, progbar, keyf glass, explain box. Answer flow, grading, order, page tags.
- [answer-ui](codemap/answer-ui.md): v7 answer strip, typed fields, MC bento tiles, the Check key, question card. Answer look and motion.
- [cluck](codemap/cluck.md): cluck.js (part 2), Ask button, glass Ask bar, Jev, stages, mini-Cluck, line pools. Reply stream, sheet, ask field.
- [figures-views](codemap/figures-views.md): graph.js, drawin, figcheck, figure language, views.js, shared/openui. A figure or reply view.
- [shell](codemap/shell.md): shell.js (part 3, boot), fx flag, offline, telemetry, toast, popover, ladders, login, rewards, Calc Coach.
- [pure-logic](codemap/pure-logic.md): client/pure_logic_modules/*.mjs, one node test each, server mirrors.
- [server](codemap/server.md): serve.py routes, grading, Cluck streams, reply gates, oui.py, aiw.py, accounts, api/.
- [data](codemap/data.md): problems.json, banks, prompts, SCHEMA.md, bank tools, authoring, docs.
- [build-ci](codemap/build-ci.md): sw.js, vercel.json, build + ship, run-all.sh, CI workflows, gates, hooks, labs, vendor, archive.

## Main flows (runtime)
1. Boot: index.html -> fx.js (html.ui-v7) -> classic scripts -> app.js -> cluck.js -> shell.js (§boot pageState) -> nav.js -> progbar.js; offline.js registers sw.js.
2. Answer: app.js submitFF / submitPart / MC -> §grading check() -> POST /check -> serve.py _dispatch -> §grading -> verdict -> app.js keyVerdict + event drill:answer -> nav.js, cluck.js, calc-coach.js.
3. Cluck reply: cluck.js POST /explain or /chat -> serve.py STREAMS (§genie, §claude-pipe, §prompt-v4) -> livefig + views_gate (oui.py) -> text stream -> cluck.js §live-figs -> views.js, graph.js, drawin.js.

## High-blast hubs (one edit moves many files)
- app.css `:root` tokens -> 20+ CSS files; run `node tools/operations/blast-radius.mjs --list`.
- `html.ui-v7` (fx.js) -> 30+ client files.
- index.html script tags + sw.js BASE -> boot order and offline start (tests/INVARIANTS.md I5).
- app.js `bridge` + drill:* events -> cluck.js, shell.js, nav.js, progbar.js, qcard.js, bento.js.
- serve.py `_dispatch` + vercel.json rewrites / includeFiles -> every route.
- SCHEMA.md bank format -> serve.py §bank, app.js render, offline.js upload, bank tools.
- shared/openui/registry.json -> views.js, oui.py, views_gate.py, prompts (regenerate with gen_views.py).

## Test pinch points (few tests, many effects)
- tests/render.pw.mjs: the drill end to end (TeX, MC, freeform, copy).
- tests/ux-flows.pw.mjs: one walk of the student UX flows, phone + desktop.
- tests/test_serve.py: routes + grading through serve.py.
- tests/invariants.slow.mjs + tests/split-gate.test.mjs: precache, boot assets, module edges.

## Decisions (repo-shaping; each L1 ends with its own `## Why`)
- Replies render in OpenUI Lang only — one render standard, never a competing 15th format: brain:projects/calc/topics/openui-render-arch-plan-2026-10-18.md (2026-10-18)
- Locked design invariants — students never trigger live widget codegen (gaps only); DIET = zero rewards/Cluck/duck: brain:projects/calc/topics/stem-stuff-invariants.md (2026-10-05)
- Vercel + one server + service worker — offline needs a service worker, which needs a secure context: brain:projects/calc/topics/stem-stuff-vercel.md (#34)
- app.js -> 3 ES modules + bridge — a worker loads one file, not the monolith; fewer merge conflicts: brain:projects/calc/topics/app-js-split-152.md (2026-11-02)
- Folder layout, move-only refactor — test ladder first, then the split, then the layout: brain:projects/calc/topics/refactor-handout.md (2026-11-07)
- v7 redesign behind html.ui-v7 — locked NO-BORDER / state by fill / one measured grid: brain:projects/calc/topics/ui-v7-decisions.md (2026-11-14)
- CI architecture — sharded plan + lanes, interim flake rules, kill criteria: brain:projects/calc/topics/ci-arch-plan-2026-11-16.md (2026-11-16)
- Live-site acceptance + visual-PR gate: CLAUDE.md, #779 + #780 (2026-11-27)
- CODEMAP upkeep — renames from `git diff -M`, new files get TODO stubs that fail map, fix local / CI check-only: brain:projects/calc/topics/codemap-fix.md (2026-11-11)

## New files (TODO)
| path | owns | open when you touch |
|---|---|---|
