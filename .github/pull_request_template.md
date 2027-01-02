<!-- One screen, missing facts filled with "none" beat a long essay. -->

## What / why

<!-- What changes, and why now. Link the ticket / packet row (e.g. P6 AUTO-SECRET-SCAN). -->

## Repro (red -> green)

<!-- Exact command, pasted RED on origin/main and GREEN on this branch. No repro = say why. -->

- Command:
- RED on `origin/main` (`<sha>`):
- GREEN on this branch (`<sha>`):

## NBLO

Type: 

<!-- Write the word behind Type:, the check sets the label: bug, feat, chore, refactor, test or docs. A bug fix also needs the lines below:
copy them OUT of this comment and put in your own commits (lines inside a comment are not read).
Type: bug
First found on commit 1a2b3c4d5e6f (live).
Fixes: 0f1e2d3c4b5a
Bug row: TQ-ABC123
Flags: FIG_DIAGRAM=on
Origin unknown: write "Fixes: unknown" and add the line  # waive NBLO-2 "<reason>"  (6 or more words).
-->

## Test weight

<!-- Required (CI flags added regression tests via
tools/operations/test-weight-check.sh; a new .pw needs a weight() line or
tests/weights.json entry or CI fails, I7). State the honest cost/lane. -->

- Test weight: none (no new regression test) / smoke: `<command>` ~Xs / new regression test: `<file>` weight `<Xs or unit pipe>`; RED before the fix, GREEN after
- CI jobs deliberately not run, and why:

## States this PR changes

<!-- Name each screen as rest-states prints it (`- <state>@<width>: <why>`), or write none. This comment is stripped, so its example is not a declaration. -->

## Checks

- [ ] No secret, token, key or password literal in the diff (`secret-scan` CI must pass; read credentials from the environment)
- [ ] Exactly one type label: `bug` / `feat` / `chore` / `refactor` / `test` / `docs` (CI `nblo`)
- [ ] Label is exactly one of `visual` / `nonvisual` (CI `live-ok` gate; `client/**` changes are visual)
- [ ] No test or assert skipped, disabled, quarantined or weakened to get green
- [ ] If files moved/were added: `python3 tools/repo_checks/codemap.py fix` run and its TODO row filled (`codemap.py map` passes)
