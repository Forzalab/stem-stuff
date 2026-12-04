---
name: codemap-file-aiw-py
description: § anchor list of server/cluck_reply_checks/aiw.py (2805 lines, 12 anchors), what each section holds and when to open it.
type: codemap-file
status: active
verified: 2026-12-01 @ 7884d04
aliases: [aiw.py, avoid-ai-writing detector]
up: ../server.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# server/cluck_reply_checks/aiw.py

L2 page: section anchors only; edges live in the area page [server](../server.md). Find one with `grep -n '== §name ==' server/cluck_reply_checks/aiw.py` and open only that slice; line numbers are never kept. The file's own CODEMAP HEADER lists the same names (`python3 tools/repo_checks/codemap.py comments --lint server/cluck_reply_checks/aiw.py` checks header = anchors).

- §unicode-tables: unicode ranges as node sees them (_ranges, _complement, _bmp_class) — open when a char class differs from JS
- §regex-engine: JS regex to Python (_Tr, RX, jsre) — open when a regex translates wrong
- §js-helpers: JS number / string / UTF-16 helpers (js_trim, js_round, js_tofixed, cps, cp_len) — open when a count differs from JS
- §detector: detector start, same order as the JS — open to find where detection begins
- §normalize: tier 1 pre-pass (normalize_text, counts_as_bypass) — open when lookalike chars are mis-normalized
- §technical-exempt: technical exempt words (features_is_noun) — open when a technical word is flagged
- §pattern-tables: issue weights and pattern tables — open when changing a pattern; do not reorder
- §neg-parallelism: negative parallelism issues (negative_parallelism_issues) — open when "not X but Y" flags wrong
- §mask-code: fence / inline code / front matter masks (fence_ranges, inline_code_ranges, mask_code) — open when code is linted
- §mask-markdown: rendered markdown mask (mask_rendered_markdown, mask_ignore_regions, mask_quoted_spans) — open when markdown or quotes are linted
- §helpers: tokenize, count_words, get_sentences, match_patterns, build_v2_defaults — open when a count or sentence split is off
- §gate-lint: lint_view_strings, _main — open when the gate's lint verdict is wrong
