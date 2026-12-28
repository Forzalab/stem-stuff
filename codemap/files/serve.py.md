---
name: codemap-file-serve-py
description: § anchor list of server/http_server/serve.py (5828 lines, 16 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-01 @ 7884d04
aliases: [serve.py, the server]
up: ../server.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# server/http_server/serve.py

L2 page: section anchors only; edges live in the area page [server](../server.md). Find one with `grep -n '== §name ==' server/http_server/serve.py` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint server/http_server/serve.py` checks header = anchors).

- §bank: problems.json + banks/*.json loader, bank versions, public/hidden split (problems, banks, ladder, sheet, formulas, max_tries) — open when a question or bank does not load or a version/ladder is wrong
- §modes: sugar vs diet mode and the sugar split of choose-all into True/False rows (mode_of, sugar, hidden, sub_problem, lookup, view, public) — open when a question shows in the wrong mode or a split row is wrong
- §math: sympy behind a token allowlist (to_python, evaluate) — open when a symbolic answer fails to evaluate
- §grading: number / unit / sig-fig grading, slip hints, tries store, repair_check (same, tol_of, unit_correct, slip_hit, state, mark, grade) — open when a verdict, tries count or slip hint is wrong
- §tries-store: KV-FRUGAL slice 6 — the only tries path: one per-browser HASH (`t:<sid>`) + one turn key per (browser, code), 120-day / preview 1-day TTLs, preview key prefix, the per-request `TriesStore`, and the in-memory `MEM` backend when no KV is set (written through to the `STEM_TRIES` JSON file when that is set) — open when a key, a TTL, KV traffic or local-dev persistence is wrong
- §expr-answers: W137 expression answers and L3 diagnose (expr_mode, expr_hit, expr_l3, diagnose, expr_explain_store); stem (all words of a question: body text, then `ask`) and ask_of: every AI prompt and number scan reads the question through these — open when an expression answer or /diagnose misbehaves; a new text field of a question goes into stem
- §incidents: S-XXXXX incident codes + one JSON log line (incident, log_incident, health_state, OutOfCredit) — open when adding or reading an incident code
- §trace: per-request flight-recorder trace (set_trace, trace_id, log) — open when a trace line is missing
- §genie: Cluck genie after a wrong answer, OpenRouter stream, pre-try nudge line (explain_prompt, explain_stream, graph_json, wish_pick, PRE_TRY_RULE) — open when the genie reply or its prompt is wrong
- §claude-pipe: Claude API path, spend and cooldown (claude_params, claude_system, claude_ok, claude_spent, ReplyCut) — open when the Claude stream, cost cap or fallback acts up
- §prompt-v4: v4 prompt (Tony's letter as system), leak guards, figure re-ask, pre-try line cap (v4_user, v4_dynamic, leak_scan, prompt_guard, fig_spec, PRE_TRY_LINES) — open when a reply leaks the answer or a figure spec is wrong
- §cram-day: TEMPORARY Exam 3 guidance, subject gate, v4_stream, _cluck_stream, emoji_cut, hidden_values, pre_try_lines, fig_ctx, STOPPED — open when cram-day guidance or the stream wrapper is wrong (PRE_TRY_RULE itself is in §genie)
- §stage-events: the wait-step lines (stage_line, _staged_relay, explain) — open when the step list shows wrong stages
- §note-chat: NOTE call under the box and follow-up chat (note, note_block, CLUCK_CHAT, CHAT_TURNS) — open when the note or a chat turn is wrong
- §proof: proof items W107 (proof_grade, proof_judge, proof_ladder_ok, proof_hint, chat_history, chat) — open when a proof answer is graded or hinted wrong
- §routes: check_stream, _json, dispatch / _dispatch (/check /diagnose /narrate /mini /calc /health /b /p /state), Handler, `__main__` — open when adding or debugging a route, status code or startup
