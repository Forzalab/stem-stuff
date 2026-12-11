<!-- One screen, missing facts filled with "none" beat a long essay. -->

## What / why

<!-- What changes, and why now. Link the ticket / packet row (e.g. P6 AUTO-SECRET-SCAN). -->

## Repro (red -> green)

<!-- Exact command, pasted RED on origin/main and GREEN on this branch. No repro = say why. -->

- Command:
- RED on `origin/main` (`<sha>`):
- GREEN on this branch (`<sha>`):

## Test weight

<!-- Required (CI flags added regression tests via
tools/operations/test-weight-check.sh; a new .pw needs a weight() line or
tests/weights.json entry or CI fails, I7). State the honest cost/lane. -->

- Test weight: none (no new regression test) / smoke: `<command>` ~Xs / new regression test: `<file>` weight `<Xs or unit pipe>`; RED before the fix, GREEN after
- CI jobs deliberately not run, and why:

## Checks

- [ ] No secret, token, key or password literal in the diff (`secret-scan` CI must pass; read credentials from the environment)
- [ ] Label is exactly one of `visual` / `nonvisual` (CI `live-ok` gate; `client/**` changes are visual)
- [ ] No test or assert skipped, disabled, quarantined or weakened to get green
- [ ] If files moved/were added: `python3 tools/repo_checks/codemap.py fix` run and its TODO row filled (`codemap.py map` passes)
