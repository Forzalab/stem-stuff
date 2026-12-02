---
name: codemap-file-oui-py
description: § anchor list of server/cluck_reply_checks/oui.py (1999 lines, 12 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-01 @ 7884d04
aliases: [oui.py, OpenUI Lang parser python]
up: ../server.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# server/cluck_reply_checks/oui.py

L2 page: section anchors only; edges live in the area page [server](../server.md). Find one with `grep -n '== §name ==' server/cluck_reply_checks/oui.py` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint server/cluck_reply_checks/oui.py` checks header = anchors).

- §js-semantics: JS value rules (slot_id, js_number, to_number, js_str, truthy, loose_eq) — open when a value coerces differently from JS
- §lexer: tokenizer (tokenize) — open when a token is wrong
- §statements: statement split (auto_close, split) — open when a statement boundary is wrong
- §expressions: Pratt expression parser (parse_expression, prefix, infix) — open when an expression parses wrong
- §builtins: built-in functions (_filter, _sort, _sum, _round, _int_op) — open when a builtin returns the wrong value
- §schema: library schema compile (Catalog, compile_schema, schema_default) — open when the component schema loads wrong
- §validation: value validation (Ctx, params_signature, _leaf, _composite) — open when a valid view is rejected
- §materialize: AST to result (_materialize_call, name_args, map_call_args) — open when call args map wrong
- §parser: parse + StreamParser (_classify, _extract, _build, _find_fence) — open when parsing or streaming breaks
- §merge: patch merge (merge_statements) — open when a Reveal patch merges wrong
- §evaluator: runtime evaluator (Step, Env, get_state, _eval_args) — open when state or plans evaluate wrong
- §canon: canonical form (bindable, env_for, resolve, summarize, canon) — open when the canonical text differs
