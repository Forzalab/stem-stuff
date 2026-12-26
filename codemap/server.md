---
name: codemap-server
description: The Python server (serve.py routes, grading, Cluck streams), its imported helpers (grading, reply gates, OpenUI parser, accounts, mini-Cluck) and the Vercel entry, with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-16 @ 78941a6
aliases: [serve.py, server, routes, /check, /explain, /chat, views_gate, oui.py, aiw.py, api/index.py]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# server: one Python process behind every route

Purpose: serve.py is the whole server: dispatch() is shared by the local Handler and the Vercel function api/index.py; it loads the banks, grades, keeps tries, and streams Cluck replies through the reply gates (livefig + views_gate -> oui.py).
Non-goals: no client rendering ([figures-views](figures-views.md)); no bank content ([data](data.md)); no deploy config beyond api/index.py ([build-ci](build-ci.md)).
Sections: [serve.py](files/serve.py.md), [aiw.py](files/aiw.py.md), [oui.py](files/oui.py.md) (L2 pages).

## Files

| path | owns | open when you touch |
|---|---|---|
| `server/http_server/serve.py` | The whole server (dispatch() shared with api/index.py): routes, grading + tries (grade, same, slip_hit), modes (sugar/diet), Cluck genie / chat / NOTE streams, proof grading, incidents, FORMAT_PROSE (prose banks: *definition* = **term**). Typed-decision leak decide gate for prose banks, env `CLUCK_LEAK_DECIDE`, off by default (TQ-66D1CA). sympy and `answer_grading.slips` load lazily (`_math_ns()`, `_slips()`; module `__getattr__` keeps `serve.S` / `serve.slips` / `serve.NAMES` working) so a cold MC `/check` skips the import (TQ-BB7E38). Model defaults (Dec 21, TQ-8063C1): `CLAUDE_MODEL`/`EXPR_MODEL` = claude-sonnet-5-6, `EXPR_OR_MODEL` = anthropic/claude-sonnet-5.6; 5.5 price/thinking rows stay for env overrides; 5.6 sends no thinking field, effort low, 4x max_tokens; Cluck's letter on Sonnet 5.6 also ends with `ZERO_THINKING` (first word 7.5 s -> 3.0 s); `schema_enforcement_failed`/`max_tokens` stop reasons fall to the next arm and are never parsed. Has a CODEMAP header with 16 anchors; § list in [files/serve.py.md](files/serve.py.md). | any server behaviour: a route, a verdict, a Cluck prompt, an incident code |
| `server/http_server/serve_lease.py` | LOCAL-run lease supervisor for serve.py (Dec 19, brain topics/serve-lease-decisions.md D1-D10): `strip_args` (--lease 30m..8h), `supervise()` forks once (parent = lock + lease file `expires=` + one warning 10 min before the end, `SERVE_LEASE_WARN_SEC` + expiry + 15 min accept dialog + max 3 restarts/24 h; child = the server, dies with the parent via PR_SET_PDEATHSIG). Lease and dialog files are written whole (`_atomic_write`: temp file, then replace); a renew that cannot write its file still ends on time. `SERVE_LEASE_NOTIFY_CMD` = own command that also gets each notice as one argument. `SERVE_LEASE=0` = off. Never runs on Vercel (MAIN only). Tests: tests/test_serve_lease.py. | an orphan or vanished local preview server, a lease/renew/dialog message |
| `api/index.py` | Vercel entry; imports http_server/serve.py. | Vercel routing |
| `api/mermaid.js` | Vercel Node handler for POST /api/mermaid: env FIG_DIAGRAM truthy word (1/on/true/yes, any case) gate first, `Content-Type: application/json` (parameters/case allowed, otherwise 415), JSON-only replies with no-store/nosniff, 8 KB body cap, 503/405/415/400/413/200/422 (500 internal); dynamically imports parse.mjs. | public diagram API, reply-gate consumer, flag/status handling |
| `api/_mermaid/cli.mjs` | Local Node bridge for the reply gate: Mermaid source on stdin -> one parse.mjs JSON line on stdout. | local diagram parse path |
| `server/cluck_reply_checks/diagram.py` | `parse(source)`: Mermaid to parse.mjs JSON or internal failure, never raises. Local node CLI (PATH-only env, 2 s, 64 KB, no shell); Vercel POST /api/mermaid (https host from env, FIG_DIAGRAM_URL test override, 2 s, no redirects). | Diagram gate, parser transport failures |
| `api/_mermaid/parse.mjs` | Pure parseDiagram(source) for flowchart/state/sequence/pie/timeline/mindmap: limits, safety scan before Mermaid, dropped style/class lines, refuses (too_big) what its shapes cannot carry, `#quot;` read as a quote mark before the gate, char-safe labels (Array.from, 80 code points), six error codes, stable public shapes/enums in header. | diagram JSON shape/limits/safety |
| `api/_mermaid/vendor.mjs` | Committed esbuild bundle of Mermaid 13.0.0 six parse exports (version string + MIT licence line); built by tools/mermaid-vendor.mjs. Do not edit by hand. | never, unless re-vendoring via tools/mermaid-vendor.mjs |
| `api/` | Vercel function entry. | Vercel entry |
| `server/` | Python server and its data (serve, accounts, grading helpers, OpenUI parser). Covers all of server/. | server code, server layout |
| `server/accounts/acct.py` | My Cluck accounts: token over the sid cookie. | accounts |
| `server/answer_grading/expr.py` | Expression answers: ask for the student's work after a miss. | expression answers |
| `server/answer_grading/slips.py` | Slip families for a wrong plain-number answer. | slip hints on server |
| `server/cluck_reply_checks/livefig.py` | Live figures: one fig fence per reply as data; an unknown mark, body shape or mark colour = `unknown-part`, named with the allowed names for the one re-ask (serve.py fig_reask, asked in the dropped fence's own language, 15 s at most and never past 50 s of the request); its direction repair snaps friction to the ramp direction the reply text/alt names (up/down the ramp), never against it (BUG-FRIC). Number words 13..99 (`word_nums`) are compared with answers and givens like digits, in figures, views and the prose guard; never for not-given (TQ-2D58AD). | figures in replies |
| `server/cluck_reply_checks/views_gate.py` | Server gate for Cluck's openui fences; FIG_DIAGRAM adds Diagram (flag off fig-off, cached parse ≤6, one clean step renames parsed ids to server n0/n1... and resolves emphasis to our ids or checked labels, fixed-string enums, drops lone-surrogate statements, leaks over parsed texts/alt/emphasis, source emptied, data JSON, 8 KB cap; a timeline whose self-written "N years" gap or picked span is an answer is refused, `_time_gaps` mirrors kind-time.js). `steps_plain` strips fence marks from captions. `Fence(passed=)` lets a byte-identical fence of an earlier gate's `sent` through once (the editor pass). Known names pass, every other name in a drawing (component, undefined statement, Geometry mark, tone, Graph edge / state, Doodle kind; never words in quotes) refuses the whole drawing (`unknown-part`), its plain words stay; a drawing refused beside a caption is asked for again too (`no-drawing`), except for a leaked or not-given value; a Diagram's leak is asked for as a Table / Tug, without the KEY in the ask, and a Diagram in that answer is refused. No second ask when the gate has nothing to gain (`NO_ASK`: off, fig-off, diagram:internal): `drawing_lost` for words left, `switched_off` + `Fence.quiet` for a whole fence dropped (a leak still asks there). | view fence gate |
| `server/cluck_reply_checks/oui.py` | OpenUI Lang 1.0 parser and validator in Python (port of lang-core): lexer, statement split, Pratt expressions, builtins, schema, validate, materialize, parse + StreamParser, merge, evaluator, canon. Has a CODEMAP header; § list in [files/oui.py.md](files/oui.py.md). | reply view parsing, validation, streaming parse, canonical form |
| `server/cluck_reply_checks/aiw.py` | Python port of the avoid-ai-writing detector: unicode tables, JS-regex-to-Python engine (jsre), pattern tables, masks, `lint_view_strings`. Must match vendored patterns.js. Has a CODEMAP header; § list in [files/aiw.py.md](files/aiw.py.md). | view string lint verdict; a regex or pattern-table bug |
| `server/cluck_reply_checks/aiw_rewrite.py` | LLM rewrite of lint-flagged view strings. | view string rewrite |
| `server/cluck_reply_checks/copy_gate.py` | Gate checks for student-facing words (grade level, jargon). | view copy rules |
| `server/mini_cluck/mini.py` | Mini-Cluck server side (Socratic helper); `MINI_MODEL` default claude-sonnet-5-6, `schema_enforcement_failed`/`max_tokens` stops fall to OpenRouter. `ctx["gated"]` = programs reply() already gated, so `valid()` in /mini passes that exact text once. | mini-Cluck prompts |
| `server/math_engine/` | Python math tools (graph, symbolic) behind a tool registry. | symbolic math |
| `server/vendor/` | Vendored server-side libs (avoid-ai-writing). Do not edit. See server/vendor/README.md. | never, unless updating a lib |

## Entry points
- serve.py `_dispatch(method, path, cookie, body, ua)` (§routes); `STREAMS = {"/explain": explain, "/chat": chat}` for the two text streams; `Handler` for local runs (`python3 server/http_server/serve.py [port] [problems.json]`).
- api/index.py: Vercel function; vercel.json rewrites each route to `/api/index?path=...`.
- Routes: GET /p/<CODE>.json, /b/<BANK>.json, /state/<code>, /repair/<code>, /health, /calc; POST /check, /repair/<code>/check, /narrate, /diagnose, /diagnose/explain, /mini, /calc, /log/incident, /explain, /chat.

## Edges out
- serve.py -[calls]-> expr.py, livefig.py, views_gate.py | top-level imports (sys.path = server/); slips.py and sympy lazy via _slips() / _math_ns() (TQ-BB7E38)
- serve.py:mini_route -[calls]-> mini.py | lazy import inside the /mini handler
- serve.py:calc_route -[calls]-> acct.py:get_calc, put_calc, get_welcomed, put_welcomed | lazy import
- serve.py:§genie/§prompt-v4 -[calls]-> views_gate.py:Fence, gate; livefig.py:Fence, weave, rule | every reply stream passes the gates
- views_gate.py -[calls]-> oui.py, livefig.py, diagram.py:parse | Diagram parse cache/budget, flag off fig-off
- diagram.py -[calls]-> api/_mermaid/cli.mjs (local) / -[fetches]-> POST /api/mermaid (Vercel) | node on stdin; https derived host or FIG_DIAGRAM_URL
- views_gate.py -[reads]-> shared/openui/registry.json, library.json
- mini.py -[calls]-> livefig.py, views_gate.py; -[reads]-> server/data/prompts/mini-cluck.txt
- copy_gate.py -[calls]-> aiw.py; aiw_rewrite.py -[calls]-> aiw.py
- aiw.py -[mirrors]-> server/vendor/avoid_ai_writing patterns.js | pattern tables, same order
- oui.py -[mirrors]-> client/vendor/openui-lang.mjs | port of lang-core 1.0.2
- slips.py -[mirrors]-> slips.mjs; serve.py:grade -[mirrors]-> app.js §grading; serve.py:view, hidden -[mirrors]-> mode.mjs
- serve.py:§bank -[reads]-> server/data/problems.json, server/data/banks/BANK_*.json | re-read when changed
- serve.py -[reads]-> server/data/prompts/cluck-v4.txt, cluck-style.txt
- serve.py:§claude-pipe -[fetches]-> Claude API (CLAUDE_API, CLAUDE_BASE) | spend cap + cooldown
- serve.py:§genie -[fetches]-> OpenRouter (OPENROUTER_API_KEY, OPENROUTER_BASE, OPENROUTER_*_MODELS)
- serve.py:§tries-store -[writes]-> KV (KV_REST_API_URL, KV_REST_API_TOKEN) | MEM when no KV
- serve.py -[reads]-> cookie sid, stem-mode, stem-mode-v | mode_of
- api/index.py -[calls]-> serve.py | `from http_server import serve`
- api/mermaid.js -[calls]-> api/_mermaid/parse.mjs -> api/_mermaid/vendor.mjs | dynamic import, then six Mermaid 13 parse exports

## Edges in (top cross-area; full list: `grep -rn -- "-> serve.py" codemap/`)
- app.js -[fetches]-> /check, /p/, /b/ ; cluck.js -[fetches]-> /explain, /chat ; incident.mjs -[fetches]-> /health, /log/incident ; calc-pick.js, welcome-first.js -[fetches]-> /calc ; minicluck.js -[fetches]-> /mini
- vercel.json -[loads]-> api/index.py + includeFiles (serve, acct, expr, slips, oui, views_gate, livefig, `__init__`s, server/data/*, shared/openui/{registry,library}.json, SCHEMA.md)
- math_engine/symbolic.py, mini.py -[calls]-> serve.py | lazy `from http_server import serve`
- tools/client_generators/jargon.py -[calls]-> copy_gate.py ; gen_views.py -[calls]-> math_engine (tool names)
- every PW spec that opens the app -[loads]-> serve.py | its own server or run-all's shared one; the fixture / `file://` specs do not: axis-cross, geomarks, layers, popover, repair, welcome, repair-twin


## Tests
- Closest unit: tests/test_serve.py (imports serve.py; routes, grading), tests/test_oui.py, tests/test_views_gate.py, tests/test_diagram_gate.py, tests/test_livefig.py, tests/test_aiw.py, tests/test_copy_gate.py, tests/test_expr.py, tests/test_slips.py, tests/test_acct.py, tests/test_mini.py, tests/test_proof.py, tests/test_kv_frugal.py, tests/test_vercel.py, tests/test_engine.py, tests/test_leak_decide.py (the `CLUCK_LEAK_DECIDE` typed-decision gate, TQ-66D1CA).
- Closest PW: tests/expr.pw.mjs, tests/proof.pw.mjs, tests/views-oui.pw.mjs (real serve.py + fake Claude), tests/incident.pw.mjs.
- Harness/Seam: python unittest imports serve.py directly; LLM calls are faked at the HTTP edge (CLAUDE_BASE / OPENROUTER_BASE -> a local fake server); the bank path is argv[2].
- NOT COVERED: client fetch path vs server route agreement (tests/INVARIANTS.md I9).

## Invariants
- A module imported by serve.py gets all of serve.py's test units (I3).
- serve.py PROOF budget = client 25 s; mode.mjs mirrors hidden() / view() (I10).
- Nothing in server/data/ is served; serve.py blocks `/server/`; BLOCK also lists /problems.json, /serve.py.
- A reply that leaks the answer is replaced or cut (§prompt-v4 leak_scan; mini.leaked for /mini).
- No live widget/visual codegen: students never trigger it; live LLM output is data only from the loaded kits, gaps only (brain:projects/calc/topics/stem-stuff-invariants.md §1).
- DIET strips rewards / Cluck / duck: `_wish_problem` returns None outside sugar (serve.py); the authored hint card's duck icon is the one exception (stem-stuff-invariants.md).

## Change checklist
- New route or path -> serve.py §routes, vercel.json rewrites, the client fetch caller, api/index.py -> tests/test_serve.py, tests/test_vercel.py.
- New server .py imported at runtime -> vercel.json `includeFiles` -> tests/test_vercel.py.
- Grading rule -> app.js §grading, slips.mjs -> tests/test_serve.py + tests/render.pw.mjs.
- Reply format or gate -> livefig.py, views_gate.py, oui.py, cluck.js §live-figs, views.js -> tests/test_views_gate.py + tests/views-oui.pw.mjs.
- Data file shape -> SCHEMA.md, §bank loader, tools/bank_tools/schema-check.mjs ([data](data.md)).
- Env var -> Vercel / deploy settings (outside the repo) + tests that set it.

## Traps
- math_engine change has no runtime effect -> serve.py does not import it and vercel.json does not ship it -> check gen_views.py / tests/test_engine.py instead.
- aiw.py / copy_gate.py edit does not change replies -> neither is on the request path (serve.py imports neither) -> they run in tools/client_generators/jargon.py and tests.
- /mini fails on Vercel (unverified) -> includeFiles lacks server/mini_cluck/mini.py (lazy import) -> add it.
- Huge read cost -> serve.py is 5828 lines -> open by § anchor ([files/serve.py.md](files/serve.py.md)).

## Why
- One server, dispatch() shared with the Vercel function — offline needs a service worker, which needs a secure context: Why -> brain:projects/calc/topics/stem-stuff-vercel.md (#34) [accepted]
- Claude first for NOTE / chat gate ("route ALL to claude") — 5 chat turns, junk/injection gate before Cluck: Why -> brain:projects/calc/topics/cluck-chat-gate.md (2026-10-05) [accepted]
- Tries store per-browser hash in KV (KV-FRUGAL) — kill O(whole DB) per request; per-browser hash + TTL is most of the win: Why -> brain:projects/calc/topics/kv-frugal-2026-11-23.md (2026-11-23) [accepted]
- Server gate for ```openui fences (oui.py port) — one render standard, not a 15th format: Why -> brain:projects/calc/topics/openui-render-arch-plan-2026-10-18.md (2026-10-18) [accepted]
- Slip families — generate-and-test mal-rules, never invert; k=2 wins: Why -> brain:projects/calc/topics/slips-decisions-2026-10.md (2026-10-22) [accepted]
- Locked design invariants — students never trigger live widget codegen (gaps only); DIET = zero rewards/Cluck/duck: Why -> brain:projects/calc/topics/stem-stuff-invariants.md (2026-10-05) [accepted]
- math_engine kept but not imported: Why -> (unrecorded)
