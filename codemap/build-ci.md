---
name: codemap-build-ci
description: Build, ship, service worker, CI, tests, repo checks, hooks, generators, audits, labs, vendor and archive, with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-01 @ 7884d04
aliases: [sw.js, precache, vercel, build_public, ship.sh, CI, tests.yml, run-all.sh, blast-radius, blast-scour, live-ok, codemap.py, hooks]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# build-ci: how code gets checked, built and shipped

Purpose: tests/run-all.sh is the one test runner (local and CI, sharded by .github/workflows/tests.yml); tools/build_and_ship/ builds public/ and ships; sw.js precaches the shell; gates on top: live-ok, blast-scour, codemap map.
Non-goals: no app runtime code; no bank content ([data](data.md)); the brain-side guard logic (codemap-first.sh only forwards to it).

## Files

| path | owns | open when you touch |
|---|---|---|
| `sw.js` | Service worker: precache list BASE, cache rules, VERSION stamp. | a new root file must work offline; cache bugs |
| `vercel.json` | Vercel routes (rewrites to api/index), function files (includeFiles), build command. | Vercel config |
| `deploy.sh` | One-shot install and deploy by hand. | by-hand deploy |
| `tools/build_and_ship/` | Build + ship the site (build_public.py, bundle.py, ship.sh, brain_banks.py, version.sh). | build, deploy |
| `tools/build_and_ship/splash_skeleton.mjs` | SKELETON-SPLASH generator: measures the real v7 page per bucket (phone 390, tablet 768, desk 1280, desk+brainrot) with the vendored auto-skeleton core and rewrites the splash in index.html between the SK markers; writes splash_skeleton.layouts.json. Run when the card / bar / tile CSS changes. | the launch splash look, its buckets, its colours |
| `client/vendor/auto-skeleton.js` | auto-skeleton core 0.1.1 @419cfad (MIT), build-time only: measure() + renderSkeleton() used by splash_skeleton.mjs; not loaded by the page. Do not edit. | never, unless re-vendoring |
| `client/vendor/` | KaTeX, fonts (Atkinson Hyperlegible Next variable normal + real italic woff2, Schibsted Grotesk, Archivo digits, Press Start), libs (openui-lang.mjs, marked, math.js, confetti). Do not edit. | never, unless updating a lib or a font face |
| `tools/operations/` | Workflow + incident scripts (CI train batch.sh / ci-*.mjs, spend, prune, vercel_usage.py). | CI, ops |
| `tools/mermaid-parser-proof.mjs` | Job B parser proof (handout HANDOUT-mermaid-gate STEP 4; page 13 S4): at pinned mermaid 13.0.0 imports the six `@mermaid-js/diagram-*/language` parser exports in Node (no window/document), parses one fixture each, bundles each parse export + all six for the browser with esbuild (prints raw + gzip bytes), compares with Astra's 83,151 / 39,831 gzip, and exits 1 if any renderer path is in the dependency graph. Stand-alone: not imported by the app, no sw.js precache entry. | the parser claim, Mermaid 13 upgrade, `tests/package.json` mermaid/esbuild pins |
| `tools/operations/ci-flake-ticket.mjs` | PR comments from CI, one find-or-edit by marker: the flake ticket fallback, and `--review-red` (why a red blast-scour is red, one comment per head; job `review-red-comment`, never red, not in `all.needs`; its `why` is a blast-scour job output). Smoke: `tests/ci-flake-ticket.test.mjs`. | the flake ticket, the red-review comment |
| `tools/operations/prod-smoke.mjs` | Live smoke of the shipped site: `--expect-sha` plus `--repo <owner/name>` passes when the live sha equals the expected sha or is a newer main descendant of it (GitHub compare). | ship.yml live check, a newer-main live sha going red |
| `tools/operations/ci-ship.mjs` | SHIP_MODE policy + workflow CLI (stamp-write / stamp-find, postdeploy, rollback-plan, shas-between); rollback-plan `--bad <sha>` skips when live is not the red sha. | the ship gate, the rollback plan, the `--bad` skip |
| `tools/operations/ci-select.mjs` | Affected selection: docs do not count as BIG areas or hubs; `areasOf` still reports docs. | CI plan selection |
| `tools/operations/ci-live-ok.sh` | VISUAL-PR GATE verdict of the `live-ok` job (a need of `all`): label nonvisual = pass, visual needs live-ok-tony, neither = fail; drafts and dependabot[bot] pass; failure message points at local-build evidence (ship.yml demo, 0 *.vercel.app requests). Smoke: `tests/test_ci_all_job.py` (LiveOk). | the visual-PR gate, PR labels in CI |
| `tools/operations/ci-nblo.mjs` | NBLO check: no run = no `visual`/`nonvisual` label (tests.yml has no `opened`); never set the type label by hand, write `Type: <word>` in the PR text (the check sets it). NBLO-1 = not exactly one type label (bug feat chore refactor test docs); NBLO-2 = label bug and the `First found on commit` / `Fixes:` line is missing, wrong or not real history (compare API); `Fixes: unknown` needs a 6-word waive; drafts and dependabot[bot] pass; no repo imports (runs from a temp copy). Smoke: `tests/ci-nblo.test.mjs`. | the type labels, the NBLO block or waive, its error texts |
| `tools/operations/ci-why-mark.mjs` | WHY-MARK check (advisory): a PR that changes a marked block (`WHY(#N): <why>` to `WHY-END(#N)`, read in the merge-base copy) needs a `WHY-OK(#N): <reason, 8+ words>` line in the PR text, else red; no repo imports (runs from a temp copy). Smoke: `tests/ci-why-mark.test.mjs`. | a why mark, its reason line, the check's red text |
| `tools/operations/rest-state-diff.mjs` | REST-STATE gate (job `rest-states`, a need of `all`: ci-all-verdict.sh REST_STATES): serves a base and a head tree on loopback, opens the §states table at 390 + 1280, compares a generic layout skeleton (order + boxes; no text, no colour, no golden file), red on a change the PR text does not declare under `## States this PR changes`; writes result.json (incl. `parts` per state and width) + before/after PNGs. CI runs the base ref's copy; the browser starts through `tests/pw-browser.mjs` `launchBrowser` of the checkout (live host closed). Its red message tells the author to take the visual/nonvisual label off and on again (label events start a new tests.yml run; no `edited` trigger). | a red `rest-states` job, a new screen state for the gate, result.json; smoke: `tests/rest-state-diff.test.mjs` |
| `tests/rest-state-diff.test.mjs` | Smoke of the REST-STATE gate: compare, parts, declaration parsing on synthetic skeletons (no browser). | the gate's compare or declaration rules |
| `tools/operations/preview-shots.mjs` | Pre-merge screenshots of a LOOPBACK local build only (ship.yml demo): refuses any non-loopback base before a request, blocks service workers in shot contexts; Vercel bypass secret now optional. | visual evidence, demo shots |
| `tools/operations/test-weight-check.sh` | TEST-WEIGHT FLAG (P6): flags a diff adding a regression test; hard-fails only a new `.pw` spec with no weight in `tests/run-all.sh` `weight()` or `tests/weights.json` (I7 backstop is the run-all schedule check); `--self-test`. | a new regression test's CI weight; the test-weight step in `tests.yml` |
| `tools/operations/blast-radius.mjs` | BLAST-RADIUS pre-push check: the global tokens a diff changed (custom props on :root / html, root font-size) -> every spec / smoke that reads them or their old values -> runs that list. `--list`, `--list --json`, `BLAST_SKIP=1`, `--install` (pre-push hook), `--self-test`. | a global token change before push; the blast list; the pre-push hook |
| `tools/operations/blast-scour.mjs` | BLAST-SCOUR gate: seeds from `blast-radius.mjs --list --json` and from its own §movers (no model, every PR size: changed JS / CSS that moves or orders nodes -> one item, kind `mover`, per child kind of the container that the code does not name; `.cl-starters`, TQ-5765EE), adds an LLM scour over the diff (model ladder: OpenCode Go flash -> glm-5.4; heavy chunks -> Claude Sonnet, one weighted pool roll per run: 3/4 oauth via `claude -p` + `CLAUDE_CODE_OAUTH_TOKEN`, 1/4 apikey via raw fetch + `ANTHROPIC_API_KEY`, one fallback to the other pool; first turn = CODEMAP pages, no code, the model asks for § sections; bank JSON diffs go as summaries; ~30000-char chunks; `SCOUR_HEAVY=off` = primary rung only, no slow->heavy/GLM; OpenCode output budget `MAX_TOKENS` 300000 / `SCOUR_MAX_TOKENS`, a 4xx naming a lower max_tokens cap retried once at it; default LLM transport uses `node:http(s)` so the caller's AbortSignal honors `SCOUR_RUNG_TIMEOUT_MS` without undici's fixed 300 s headers/body cap; OpenCode calls send `stream:true` + `stream_options:{include_usage:true}` (only when `opencode` is true) and `parseChatStream` assembles SSE deltas into the one content string (plain JSON still parses as fallback; an SSE cut before `[DONE]`/finish_reason or a mid-stream error throws); each call logs `reasoning_chars` + its temp reasoning-dump path under `os.tmpdir()`; an empty reply logs finish_reason + token usage; a wrong-shape reply logs its first 300 chars and takes the one retry; the PR's whole diff is cut into small units (`unitsOf`, about 2000 chars; a rename uses the new path, or the old path when code moved out; unreadable headers are red) and each read unit is saved in `SCOUR_CACHE_DIR` under its CONTENT key (`unitKey`: text without line numbers, model, effort, prompt, and the repo lines that still name what the unit removed), so a rebase, a marks commit, a docs commit or another unit's timeout pays nothing; every code unit of the diff is sent (a new file over a piece cap is read in more pieces); the log line `scour: cut pieces: N` counts the changes whose text is not whole in the prompts (`cutPieces`, 0 = good); docs only fill free room; two paid failures = not sent again until it changes; broken store entries count unread; error text is scrubbed of env keys, Bearer and sk- tokens; caps `CAP_PR` / `CAP_REPO` / `CAP_WEEK_PCT` (99% of the week) stop paid calls (`fuse`; the 24 h counter is in the Actions cache entry names); later reviews of a PR wait `SCOUR_QUIET_MIN` after `SCOUR_PUSHED_AT`; the prompt leads with the file list; each call logs `tokens in= cached= out=`; the unavailable error names the fallback: manual box-seat r1/r2/r3 DeepSeek scour, then `scour-ok-tony`), plus `--codemap-gate` (a code PR created after `CODEMAP_CUTOFF` with no CODEMAP.md / codemap/** change is red), keeps statuses in `.blast/pr-<N>.jsonl`; `--check` exits 1 on any open item. CI job `blast-scour` (a need of `all`; it needs every other gating job but `live-ok`, so nothing is paid on a red head; runs the base ref's copy; override label `scour-ok-tony`). Its log prints the compact table plus every full JSONL finding row between clear BEGIN/END markers; the last line of every run, also in the step summary, is the cost of the run, of the PR and of all PRs in 24 h (`costLine`). | the blast-scour gate, `.blast/` JSONL, the model ladder, the codemap gate; smoke: `tests/blast-scour.test.mjs` Money limits: `CAP_PR` $3 per PR, `CAP_REPO` $15 for all PRs in 24 h, + `fuse()` (§budget). |
| `tools/operations/usage-warn.mjs` | OPENCODE USAGE WARN: advisory `::warning::` line at the end of the blast-scour job (standalone base-tip script; one line joins rolling/weekly marks, weekly fast-burn and missing-window facts; names-only cache memory across PRs; always exits 0; never gates). Smoke: `tests/usage-warn.test.mjs`. | the OpenCode plan warning, its CI step or cache key memory |
| `tools/repo_checks/` | Repo checks (move_inventory, codemap, mutants). mutants.mjs tests a temp copy of the tree, links stay links; works in a git worktree; own test: `node --test tools/repo_checks/mutants.test.mjs`. codemap.py comments proves py/js/css via same-code.mjs (espree/esbuild), moved proves CSS rule moves, sizes checks sections vs a base. | checks, refactor |
| `tools/repo_checks/client_paths.py` | Static path checker: dangling import/src/href/url in client files. | dangling path, checks |
| `tools/client_generators/` | Write app files (gen_views.py, duck_art.py = the mallard set (toast webp + duck_color.svg), rw_icons.py, split-app.mjs, gen_figure_docs.mjs, jargon.py). | generate, views |
| `tools/benchmarks/` | Bench + replay scripts, jev-model.mjs. `bench_claude.py` defaults sonnet-5-5, sonnet-5-6, opus-5-5, opus-5-6; adds `--runs N`, total seconds, max_tokens stops, leak column; `bench_figs.py` OPUS and `bench_views.py` CLAUDE_MODEL use 5.6 (Haiku 5.5 stays). | bench, perf |
| `tools/audits/` | UI screenshots + measures (button_audit, dogfood, splash_shots, bento galleries + smokes). | audit, UI |
| `tests/` | All tests; run with tests/run-all.sh (--quick for the fast tier). | test or fixture |
| `tests/figure-relative.probe.mjs` | RELATIVE-SIZE CI gate (rows TQ-453EB3/TQ-4DC3F3): figure sources of the views renderer (views.js figure code, views.css) have 0 px / 0 bare pixel constants; Playwright local-build fixture sets root font 200% and asserts diagram label growth >= 1.9 at 1280 + 390. Existing Geometry/Graph/Doodle allow-listed in tests/fixtures/figure-relative.allowlist.json with TODO TQ-453EB3; a new failing figure is red. | figure sizing rule, the `figure-relative` CI job, or the allow-list |
| `tests/smokes.pw.mjs` | CI lane that runs every `tests/*.smoke.mjs` in turn (each boots its own server). A new smoke joins CI by its name; `--part <file>` prints the part that runs it and `--parts` prints all `<name> <part>` lines once for gen-auto, so `--affected` picks that lane for a changed smoke. | adding a feature smoke |
| `tests/handmaps/gen-auto.mjs` | Builds auto.tsv: static-test edges plus smoke-only additions (smoke edges use no html-shell edge and never create rows); asks `smokes.pw.mjs --parts` once. | test selection, auto map |
| `tests/darkreader-lock.test.mjs` | Every served `.html` outside archive/, tests/, node_modules/ carries `<meta name="darkreader-lock">`; every page except `calc.html` also carries a dark `color-scheme` (calc.html is the one light-mode page, lock only); walks the repo, so a new page is guarded. | a new served HTML page; Dark Reader repaints the site |
| `tests/inputbox-static.smoke.mjs` | Soft-lift smoke of the typed answer: IB-1..IB-5 look, focus lift, thinking + verdict rings, multi key, typed letter, 390 + 1280, flag off; IB-7 miss hint gap; GAP-BAND step. | the typed-answer look or motion |
| `.github/workflows/` | CI: tests.yml, secret-scan.yml, box.yml, stress.yml, ship.yml (+ SHIP_MODE: auto-ship.yml, culprit.yml), prune.yml, spend.yml, flake-report.yml, jail.yml, retry.yml, nblo.yml, vercel-usage.yml (hourly Vercel request watch, never gating). | CI |
| `.github/workflows/tests.yml` | CI: plan -> block lanes -> all; `rest-states` (PR with client files: base ref's `rest-state-diff.mjs`, HEAD^1 vs HEAD; a need of `all` and of `blast-scour`); its `testweight` step runs `tools/operations/test-weight-check.sh` and its `bankcheck` step runs `tools/bank_tools/bankcheck.py --base` (both: base-ref copy when present, head copy bootstraps; the base copy is cp'd over the head one so a PR cannot weaken its own gate). Lane logs upload on a red, flaky or cancelled / timed-out `lanes` step (its INT/TERM trap stops the lanes so run-all saves its spec logs). | CI plan/lanes; the test-weight step; the bankcheck step; a block cut at its time limit |
| `.github/workflows/secret-scan.yml` | SECRET SCAN (P6): standalone PR/push workflow; fails when added lines (base..head) look like a credential (provider shapes, private-key headers, generic secret assignments), placeholders filtered. | a credential-shaped added line; secret-scan CI |
| `.github/workflows/box.yml` | The tandem box (titodori-1) flake hunt: after a tests run on main, never gating, never in `all.needs`. | CI, flaky hunt |
| `.github/workflows/nblo.yml` | Check `nblo`: PR events including `edited` -> base commit's copy of `tools/operations/ci-nblo.mjs` (checked-out copy when the base has none); `pull-requests: write` only to add the type label; its own workflow so a text edit does not re-run tests.yml; not a need of `all`. Its last step (`if: always()`) runs the base-tip copy of `tools/operations/ci-why-mark.mjs` on the PR text, read by `gh api` into a file. | when the NBLO or why-mark check runs |
| `.github/workflows/ship.yml` | Ship (demo|live|rollback): demo is local-only now (checkout ref, brain banks, stamped version.json, loopback serve.py, preview-shots.mjs; no Vercel preview deploy/browse); live-sha reads via Vercel deployments API meta.shipSha, fail-open. | shipping, demo mode, live-sha |
| `.github/pull_request_template.md` | PR template: what/why, repro RED->GREEN, NBLO block (read by `nblo`), required Test weight line (CI flags added regression tests), `## States this PR changes` (rest-states declarations, comment example ignored), checks (no secrets, one type label, one of visual/nonvisual, no weakened tests, codemap fix/map). | opening a PR |
| `.claude/hooks/codemap-first.sh` | Repo CODEMAP-first gate: pipes the PreToolUse hook JSON to brain `scripts/w147-guard.sh` (E6) when present, else allows. Registered in `.claude/settings.json`. | the CODEMAP-first hook, Claude Code hook setup |
| `client/labs/` | Design labs: standalone `*-lab.html` pages (login, mini, popover, repair, welcome, welcome-v7, draw-focus). | a lab page |
| `archive/` | Old mockups, shots and prototype pages (`archive/design/`, `archive/try/`). Not shipped; kept for reference. | an old mockup or prototype |

## Entry points
- `tests/run-all.sh` (`--quick`, `--fast`, `--list`, `--plan B L`, `--affected <file>...`, `SPECS=...`); shard 1 of a full run also runs unittest, npm, batch and `codemap.py map`.
- `.github/workflows/tests.yml` (plan -> block lanes -> all); `ship.yml` (demo = local loopback shots | live, `ref=`); `vercel.json` buildCommand = build_public.py.

## Edges out
- sw.js -[precaches]-> index.html + every client script / style the page loads (BASE) | cache-first shell
- build_public.py -[writes]-> public/, sw.js VERSION "stem-<PR>-<sha>" | root files: allow-list ROOT_FILES; no .md ships except license texts; skips server/, tests/, tools/, archive/, docs/, codemap/, shots/, banks
- ship.sh -[calls]-> brain_banks.py, tools/bank_tools/slips.py --strict, schema check, fig_png.mjs | bank + figure gates before deploy
- vercel.json -[loads]-> api/index.py + includeFiles; -[hooks]-> no-cache on sw.js, version.json
- tests.yml -[calls]-> tests/run-all.sh --plan / --quick / --affected, tools/operations/ci-select.mjs, ci-pipe.mjs, ci-ship.mjs, sleep-ratchet.mjs, px-ratchet.mjs (no new px in CSS nor in JS that writes a style; list tests/px-baseline.json), test-weight-check.sh (base-ref copy, head bootstraps)
- ship.yml -[calls]-> ci-ship.mjs rollback-plan --bad <sha>, prod-smoke.mjs --repo <owner/name> | live ship and rollback checks
- run-all.sh -[calls]-> tools/repo_checks/codemap.py map, tests/handmaps/gen-auto.mjs (--affected)
- blast-scour.mjs -[calls]-> blast-radius.mjs --list --json; OpenCode API; -[writes]-> .blast/pr-<N>.jsonl
- blast-radius.mjs -[reads]-> the diff's :root / html custom props (app.css tokens) -> spec list
- codemap-first.sh -[calls]-> brain scripts/w147-guard.sh (E6) | allows when the brain is absent
- splash_skeleton.mjs -[writes]-> index.html between SK markers, splash_skeleton.layouts.json; -[calls]-> auto-skeleton.js
- tools/client_generators/gen_views.py -[writes]-> shared/openui/library.json, shared/openui/prompt/*.md, shared/openui/checkers.json, SCHEMA.md views block | not views-lib.js; split-app.mjs -[writes]-> app.js / cluck.js / shell.js split
- nblo.yml -[calls]-> tools/operations/ci-nblo.mjs (base-ref copy, head bootstraps) | GET: pull, commits, compare; POST: the type label
- nblo.yml -[calls]-> tools/operations/ci-why-mark.mjs (base-tip copy, head bootstraps) | GET: the PR text

## Edges in (top cross-area; full list: `grep -rn -- "-> sw.js" codemap/`)
- offline.js -[loads]-> sw.js | registration, update bar (update.pw.mjs)
- every PR -[hooks]-> tests.yml, live-ok, blast-scour | `all` needs them
- every PR -[hooks]-> nblo.yml | outside `all`
- Read / Grep / Glob / Bash tool calls in this repo -[hooks]-> codemap-first.sh (PreToolUse; `.claude/settings.json` matcher is exactly `Read|Grep|Glob|Bash`)


## Tests
- Closest unit: tests/offline.test.mjs (sw.js routing), tests/run-all.test.mjs, tests/handmaps.test.mjs, tests/ci-*.test.mjs, tests/test_ci_all_job.py, tests/test_vercel.py, tests/test_ship.py, tests/test_bundle.py, tests/test_codemap_fix.py, tests/test_client_paths.py, tests/darkreader-lock.test.mjs, tests/lint-tags.test.mjs.
- Closest PW: tests/update.pw.mjs (new SW version bar), tests/splash.pw.mjs.
- Slow invariants: `node --test tests/invariants.slow.mjs`.
- Harness/Seam: node / python / bash scripts with fixture repos or `--self-test` (blast-radius; blast-scour with a fake API reply).
- NOT COVERED: build_public.py names tests/test_build_public.py, which is not in tests/; client fetch path vs route (I9).

## Invariants
- Every index.html script (and what it imports) is in sw.js BASE (tests/INVARIANTS.md I5).
- Every .pw spec has a weight() line and runs exactly once across shards (I7); tags match the code (I8).
- An unmapped file never selects fewer tests than its whole pipe (I1); index.html and sw.js select ALL layout units (I4).
- Every PR carries `visual` or `nonvisual`; a visual PR needs `live-ok-tony` (live-ok job).
- Every code file has a CODEMAP row; CI runs `codemap.py map` check-only.

## Change checklist
- New page script -> sw.js BASE, index.html, CODEMAP row -> tests/invariants.slow.mjs, tests/rails/side-artifacts.mjs.
- New served .html -> darkreader meta + color-scheme (unless it is a light-mode page like calc.html: lock only) -> tests/darkreader-lock.test.mjs.
- New spec -> weight() + tags in run-all.sh -> `bash tests/run-all.sh --list`, tests/lint-tags.test.mjs; a new smoke joins smokes.pw.mjs by name.
- run-all.sh flag -> tests.yml callers -> tests/run-all.test.mjs, tests/invariants.slow.mjs (I6).
- vercel.json includeFiles -> every lazily imported server module -> tests/test_vercel.py.
- A job in `all.needs` -> tools/operations/ci-all-verdict.sh -> tests/test_ci_all_job.py (+ tests/ci-gate.test.mjs exact needs list).
- Figure-relative gate -> `tests/figure-relative.probe.mjs` + `tests/fixtures/figure-relative.json` / `.allowlist.json`; job `figure-relative` in tests.yml is a need of `all` (ci-all-verdict.sh accepts success only).
- A file moved / added / removed -> `python3 tools/repo_checks/codemap.py fix`, fill TODO rows -> `codemap.py map` = PASS.

## Traps
- No test or tool browser may reach the live site: `tests/pw-browser.mjs` `launchBrowser` closes `*.vercel.app` (resolver rule, no proxy env, dns.lookup); a raw start takes `LIVE_CLOSED_ARGS` + `liveClosedEnv()`, else `tests/live-host.test.mjs` wants it listed with a reason. A red spec that asked such a host prints `LIVE-HOST blocked <url>`.
- `tests/render.pw.mjs` raw launches had no `pw-browser.mjs` YouTube block: the real player frame's `youtubei/v1/player` 403 landed in its "no page errors" step (a red under CPU stress on a dev machine; fixed by `blockYouTube(ctx)`, the last-added route runs first; google/gstatic come from that frame and vanish with it; pictures get a 1x1).
- auto.tsv edits vanish -> tests/handmaps/auto.tsv is regenerated on every `--affected` and gitignored -> edit hand.tsv.
- A smoke's part (`smokes@1..4`) moves with every new smoke -> hand.tsv names the smoke (`x.smoke.mjs`), `run-all.sh --affected` and `batch.sh` look its part up -> never write `smokes@N` in hand.tsv (auto.tsv resolves it fresh each call).
- blast-scour.mjs never reads two diagram files (EXCL, TQ-B3CB8D) -> `api/_mermaid/vendor.mjs` is compared with a fresh build in tests/mermaid-api.test.mjs, `tests/fixtures/kind-mock/fonts.css` is font data -> put no hand-written code in either.
- A blast-scour.mjs fix does not apply to its own PR -> CI runs the base branch tip's copy (origin/$BASE_REF, fallback base.sha) -> after the merge every open PR has it on its next run.
- blast-scour `--base` in CI is the base BRANCH TIP (`origin/$BASE_REF`, fallback base.sha) -> GitHub keeps the old base.sha after a push -> a merge of main into the branch was paid for as the PR's own code (TQ-45700E).
- retry.yml reruns machine failures only -> a gate verdict (blast-scour findings, codemap-gate red, live-ok label, rest-states undeclared red; exit 2 stays a machine failure) is no machine failure (`ci-retry.mjs` machineFailures / isVerdict); a new gate's red line goes in VERDICT there.
- blast-scour.mjs `makeLadder` must default `fetchFn` to `nodeFetch`: the ladder passes it into every rung, so a global-`fetch` default brings back undici's 300 s cut ("fetch failed after 300.7s", TQ-97B77D).
- blast-scour CI sets `SCOUR_CHUNK_CHARS=8000` + job `timeout-minutes: 180` (tests.yml, Tony Dec 19 22:22): one max-effort DeepSeek call must end under OpenCode's ~600 s gateway, else HTTP 504 (TQ-518FAC). Effort stays max (Tony Dec 17).
- blast-scour pays by content: put only what changes the answer in `unitKey` -> head sha, file list, codemap or known items in it make every push pay for the whole PR again. A blast-scour skipped on a pull_request is red in ci-all-verdict.sh; `blast-scour STOPPED` and the raw `blast-scour: STOPPED, ...` line are verdicts in ci-retry.mjs (no rerun).
- blast-scour unit keys: bank summaries, binary and mode-only units have an empty body; `unitsOf()` hashes the normalized raw block (no `@@` numbers, binary blob id only), while body units keep the old key bytes except head `old mode` + `new mode` lines, which enter the key; pure rename/empty new/deleted keep theirs.
- blast-scour saved entry `blast-scour-v2-<pr>-<run>-<attempt>-c<cents>` -> its name is the spend counter `spentToday` reads; rename both together. `scoured_sha` is information only.
- blast-scour reopens an answered LLM note only when ANOTHER cause file changed: `mergeItems` hashOf leaves the note's own file out -> else the fix itself opens the note again (TQ-69D474). Price: a new fault with the same file, anchor and kind stays answered.
- Deploy shows the old page -> sw.js shell is cache-first -> check the VERSION stamp (build_public.py) and the update bar.

## Why
- CI architecture (shards, lanes, plan) — sharded plan/lanes, interim flake rules, kill criteria: Why -> brain:projects/calc/topics/ci-arch-plan-2026-11-16.md (2026-11-16) [accepted]
- Vercel + service worker + offline — offline needs a service worker, which needs a secure context: Why -> brain:projects/calc/topics/stem-stuff-vercel.md (#34) [accepted]
- Live-site screenshots as the UI acceptance bar: Why -> #779 (2026-11-27) [accepted]
- live-ok visual-PR gate: Why -> #780 (2026-11-27) [accepted]
- blast-radius pre-push + flake report — flake rate under goal; catch determined breakage before CI: Why -> #789 (2026-11-28) · brain:projects/calc/topics/flake-review.md (2026-11-28) [accepted]
- blast-scour LLM gate — union of deterministic token hits + LLM scour, statuses in committed `.blast/pr-<N>.jsonl`, blocks CI: Why -> #790 (2026-11-29) · brain:projects/calc/topics/blast-scour-gate-spec.md (2026-11-28) [accepted]
- Dark Reader opt-out + CI guard: Why -> #791 (2026-11-29) [accepted]
- CODEMAP + codemap.py fix / map — renames from `git diff -M`, new files get TODO stubs that fail map, fix local / CI check-only: Why -> brain:projects/calc/topics/codemap-fix.md (2026-11-11) [accepted]
- Test picker `--affected` + hand map: Why -> (unrecorded)
