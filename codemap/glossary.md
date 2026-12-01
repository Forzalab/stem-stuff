---
name: codemap-glossary
description: The canonical terms the codemap pages use, one line each (term = path or meaning).
type: codemap-glossary
status: active
verified: 2026-12-01 @ 7884d04
aliases: [terms, glossary]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# Glossary (use these words, not synonyms)

- drill = the practice page index.html and its three modules app.js (part 1), cluck.js (part 2), shell.js (part 3).
- bridge = `export const bridge` in app.js; how the three drill parts reach later parts' names (`bridge.<name>`).
- Cluck = the AI tutor duck: client cluck.js, server serve.py §genie / §claude-pipe / §prompt-v4.
- wish = one Cluck reply stream (cluck.js §genie); reply = what it renders.
- view = an OpenUI Lang ```openui fence in a reply, rendered by views.js, gated by views_gate.py + oui.py.
- figure = a graph block drawn by graph.js (```fig fence in a reply = livefig).
- bank = one problem set file: server/data/problems.json or server/data/banks/BANK_XXX.json (SCHEMA.md).
- code = a problem's id (prefix rules in codes.mjs).
- sugar / diet = the easy (default) / original question modes (mode.mjs + serve.py §modes).
- ladder = the repair or welcome step list after a miss / on Q1 (repair.js, app.js §repair-ladder).
- key = the one Check / Next button of an answer family (verdict-v7.css §key, app.js keyVerdict).
- v7 = the redesign behind `html.ui-v7` (set by client/shell/fx.js).
- Jev = the intent-sensing rules (intent.js) that decide nudges and the help modal.
- PW spec = a Playwright test `tests/*.pw.mjs`; smoke = `tests/*.smoke.mjs` (lane smokes.pw.mjs); unit = node `tests/*.test.mjs` or python `tests/test_*.py`.
- runner = tests/run-all.sh (the one test runner, local and CI).
