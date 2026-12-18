# TQ-A8EE93 evidence — one-digit answer chip at least 44px wide

- Row: TQ-A8EE93 (visual) — one-digit answer chip at least 44px wide; size only, no restyle.
- Main/base: `2451fc5128a1eb1a5db9a8dc6954c88915cd768b` (before)
- PR head: `c822569ba058ae78a4c5918c4485c630bab13457`, branch `r2/wave4-TQ-A8EE93` (after)
- Clean local build: `python3 server/http_server/serve.py <port>` from each clean worktree; `BANK_P4X` is a temp copy of the brain fixture `phys2a-exam4-bank/BANK_P4X.json` placed in a temp `STEM_BANKS` dir for the run and deleted at exit (never committed).
- Both runs open `/?ui=v7#BANK_P4X` -> `P4X_H29` (Q1 fourfold expansion, work on gas); click step 1 sheet chip `PROC_ISOTH`, so step 2 `ratio` ("The gas expands. What is $V_f/V_i$?") is active with chips "4" and "1/4". Script asserts `document.documentElement.classList.contains("ui-v7")` and `!!document.querySelector("#pbTile")` (both true).

## Measured chip boxes (CSS px)

| viewport | state | chip "4" | chip "1/4" |
|---|---|---|---|
| 390x844 | before (main 2451fc51) | **32 x 44** | 48 x 44 |
| 390x844 | after (PR head c822569b) | **44 x 44** | 48 x 44 |
| 768x1024 (iPad) | before (main 2451fc51) | **32 x 44** | 48 x 44 |
| 768x1024 (iPad) | after (PR head c822569b) | **44 x 44** | 48 x 44 |

The one-digit "4" chip grows from 32x44 to 44x44 (`.rp-chip { min-width: 44px; }` only); the wider "1/4" chip and every other control stay unchanged. Full chip lists are in `metrics.json`.

## Screenshots (full page, `?ui=v7`, step 2)

- 390 before: `tq-a8ee93-390x844-step2-before-2451fc51.png`
- 390 after: `tq-a8ee93-390x844-step2-after-c822569b.png`
- 768 before: `tq-a8ee93-768x1024-step2-before-2451fc51.png`
- 768 after: `tq-a8ee93-768x1024-step2-after-c822569b.png`

## Test pin / repro

`tests/fport-ladder-verdict.pw.mjs` now has a one-digit option "4" in its pick-step fixture and asserts every shown `.rp-chip` is at least 44px wide.

- before CSS fix (test change only): `node tests/fport-ladder-verdict.pw.mjs 8911` -> **2 FAILED** (390 & 1366 width assert; chip "4" 32px)
- after CSS fix: `node tests/fport-ladder-verdict.pw.mjs 8912` -> **all ok** (all steps green)

```bash
NODE_PATH=/home/ow-r2/.npm/_npx/d6c95a2c1e52845a/node_modules node evidence/wave4-TQ-A8EE93/shoot.mjs \
  --root <clean repo> --bank <BANK_P4X.json> --label before|after --sha <sha> --port <port> \
  --outdir evidence/wave4-TQ-A8EE93 --metrics /tmp/metrics.json
```
