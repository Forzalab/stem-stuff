---
name: codemap-data
description: Question data and its tools (problems.json, banks, skills, prompts, SCHEMA.md, bank checks, authoring loop, docs) with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-01 @ 7884d04
aliases: [problems.json, banks, BANK_XXX, SCHEMA.md, prompts, bank tools, choice_style, docs]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# data: what the server serves, and the tools that check it

Purpose: every problem, answer, wrong answer and hint lives in one format (SCHEMA.md): server/data/problems.json + server/data/banks/BANK_*.json, loaded by serve.py §bank; the tools here check and edit it.
Non-goals: nothing here is served raw ([server](server.md) sends the public view); exam banks are not stored here (brain, at ship time).

## Files

| path | owns | open when you touch |
|---|---|---|
| `server/data/` | Server-only data: problems.json, skills.json, banks/, prompts/. See server/data/README.md. | questions, banks, prompts |
| `server/data/problems.json` | Question set (answers inside: never public). | questions |
| `server/data/skills.json` | Skill list. | skills |
| `server/data/banks/` | Practice banks with answers (server only). | a bank |
| `server/data/banks/figs/` | One PNG per graph block, `<code>-<i>.png`, drawn by `tools/bank_tools/fig_png.mjs` (ship.sh draws them again). Only Cluck's Claude arm gets them (serve.py `fig_images`), no page shows them. Same block = same PNG, so the count of different files = the count of different blocks. | a graph block, graph.js drawing, fig_png.mjs |
| `server/data/prompts/` | Runtime LLM system prompts (cluck-v4.txt, cluck-style.txt, mini-cluck.txt). | Cluck prompt text |
| `SCHEMA.md` | Format of problems, banks, graph blocks, ladders. | any data format |
| `tools/bank_tools/` | Bank checks + edits (bankcheck.py, slips.py, schema-check.mjs, tol.py, fig_png.mjs, mc_style.py = MCX-1: classify each mc item's `choice_style` math / text and write it). | banks, problems |
| `tools/bank_tools/bankcheck.py` | BANK-KEY GATE as well as the loader check: `--base <sha>` diffs every changed bank's correct/answer keys against that ref and exits 1 on a changed key (B-DIFF, docs/design/BANKCHECK.md); `--ack <CODE>` waives one item, fed by `bank-ack:` commit trailers in the `bankcheck` step of `tests.yml`. `import serve` is LAZY (`_load_serve`): the `plan` job never runs ci-install.sh, so sympy is absent there and the key-diff path must not import it. Smoke: `tests/test_bankcheck.py`, `tests/ci-gate.test.mjs`. | a bank key change, the bankcheck CI step, the `bank-ack:` trailer |
| `tools/author/` | Problem authoring loop (gen-loop.mjs). | authoring |
| `docs/` | Notes, plans and MC.md. `docs/design/` holds the design notes and plans (one .md per feature). | a design note, a plan, MC |
| `docs/MC.md` | Multiple choice (A–G) and hints. | MC answers, hints |

## Entry points
- serve.py §bank (problems + banks/BANK_XXX.json, each re-read when it changes; one global code index, problems.json first, then banks A-Z).
- `python3 tools/bank_tools/bankcheck.py` (will a bank load and follow SCHEMA.md); `node tools/bank_tools/schema-check.mjs`.

## Edges out
- tools/bank_tools/schema-check.mjs -[calls]-> titles.mjs, tests/schemas.mjs | the JSON schema lives in tests/schemas.mjs
- tools/bank_tools/mc_style.py -[writes]-> problems.json / banks `choice_style` | read by app.js renderQuestion -> bento ([answer-ui](answer-ui.md))
- tools/bank_tools/slips.py -[reads]-> each num item's `form` | slip coverage per bank (docs/design/HANDOFF-slips-v2.md)
- tools/build_and_ship/brain_banks.py -[fetches]-> brain GitLab BANK_*.json | the bank hatch; ship.sh calls it when no local brain clone exists

## Edges in (top cross-area; full list: `grep -rn -- "-> problems.json" codemap/`)
- serve.py:§bank -[reads]-> problems.json, banks/BANK_*.json
- serve.py, mini.py -[reads]-> prompts/*.txt
- offline.js -[reads]-> an uploaded problems.json (the student's own file, same format)
- vercel.json -[loads]-> server/data/{prompts/**,problems.json,skills.json,banks/**}, SCHEMA.md | includeFiles
- graph.js:§json-prep -[reads]-> graph blocks inside problems (SCHEMA.md "graph blocks")


## Tests
- Closest unit: tests/schema.test.mjs, tests/test_bankcheck.py, tests/test_slip_coverage.py, tests/test_tol.py, tests/test_bank_notes.py.
- Closest PW: tests/bank.pw.mjs (bank load + switch through the page).
- Harness/Seam: serve.py takes the bank path as argv[2]; tests use fixture banks (tests/fixtures/); node / python, no browser, for the checks.
- NOT COVERED: (unverified) exam banks fetched from the brain at ship time are checked by ship.sh gates, not by the repo test run.

## Invariants
- Nothing in server/data/ is served (serve.py blocks `/server/`).
- One format for every bank (SCHEMA.md); a code in two files is one problem, first copy wins.
- Banks with v >= 20261022 pass the slips gate (every num has `form`, no SAME).
- Banks with v >= 20261222 pass the taps gate (every wrong option has its own non-filler reason; older banks are unchanged).

## Change checklist
- New field -> SCHEMA.md, tests/schemas.mjs (validator), serve.py §bank / §modes, app.js render, offline.js upload, mode.mjs view() / hidden() -> tests/schema.test.mjs + tests/test_serve.py.
- `choice_style` -> mc_style.py, app.js, bento.js / bento.css section F -> tests/mc-tile-type.smoke.mjs.
- A wrong / slip entry -> server slips.py, client slips.mjs, tools/bank_tools/slips.py gate -> tests/test_slip_coverage.py.
- A prompt text -> serve.py §prompt-v4 leak guards -> tests/test_cluck_v4.py, tests/test_prompt_views.py.
- Bank file name -> BANK_XXX loader rule, ship.sh pins (`--pin BANK_X@sha`).

## Traps
- An exam bank is not in the repo -> exam banks come from the brain at ship time (ship.sh, brain_banks.py; repo holds BANK_PSY6..8) -> edit the brain bank.
- Wrong slips.py edited -> server/answer_grading/slips.py = runtime, tools/bank_tools/slips.py = coverage gate -> pick by job.

## Why
- One problems.json format + banks — type `BANK_XXX`, progress per browser, answers never leave the server: Why -> [docs/design/BANK.md](../docs/design/BANK.md) (undated) [accepted]
- Sugar / diet modes — diet = the original, sugar = the saccharine full-key version; least resistive path: Why -> brain:projects/calc/topics/easy-mode.md (2026-10-03) [accepted]
- Slips gate for banks v >= 20261022 — every num has `form`, no SAME; generate-and-test, never invert: Why -> brain:projects/calc/topics/slips-decisions-2026-10.md (2026-10-22) [accepted]
- v1 banks never load (SUNSET retired): Why -> #786 (2026-11-29) [accepted]
- MC `choice_style` (MCX-1): Why -> (unrecorded)
