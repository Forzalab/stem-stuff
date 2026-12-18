# TQ-1C7B39 evidence — MC bento math tiles at 200% root font

- Row: TQ-1C7B39 (visual) — MC bento tiles clip at 200% root font; objective no-clip fix, no CSS restyle.
- Main/base: `2451fc5128a1eb1a5db9a8dc6954c88915cd768b` (before)
- PR head: `91b155c240203e8ed40f5ce2e24f57ebdf279f61`, branch `r2/wave4-TQ-1C7B39` (after)
- Clean local build: `python3 server/http_server/serve.py <port>` from each clean worktree (main vs PR head); throwaway `STEM_BANKS` fixture with `BANK_MB1` / `CALC1_MB01` (math MC) — fixture is created in a temp dir and deleted, never committed.
- Both runs open `/?ui=v7#BANK_MB1` at 390x844, then `CALC1_MB01`; the script asserts `document.documentElement.classList.contains("ui-v7")` and `!!document.querySelector("#pbTile")` (both true) and sets root font-size to 32px (200%) exactly as pinned by E-TEST-02.
- Clip measurement uses the same definition as `tests/mc-bento.pw.mjs` `flowMeasure`: `tr.bottom > b.bottom - 2 || tr.top < b.top || o.scrollHeight > o.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1`.

## Measured numbers

| state | 1x root clip | 2x root (32px) clip | 2x clipped tiles | 2x rows | 2x `--lg` |
|---|---|---|---|---|---|
| before (main 2451fc51) | 0 | **2** | `a:overW34+data-x`, `c:overW41+data-x` | `3+2` | `c:15px` |
| after (PR head 91b155c2) | 0 | **0** | none | `2+2+1` | `c:29px` |

(Full per-tile geometry is in `metrics.json`.)

## Screenshots (390x844, root 32px, `?ui=v7`)

- before: `tq-1c7b39-390x844-root32-before-2451fc51.png`
- after: `tq-1c7b39-390x844-root32-after-91b155c2.png`

## Repro / commands

```bash
# evidence (from this branch's repo root; NODE_PATH points at local playwright)
NODE_PATH=/home/ow-r2/.npm/_npx/d6c95a2c1e52845a/node_modules node evidence/wave4-TQ-1C7B39/shoot.mjs \
  --root /home/ow-r2/.tmp/wt-wave4-main --label before --sha 2451fc51... --port 8933 \
  --out evidence/wave4-TQ-1C7B39/tq-1c7b39-390x844-root32-before-2451fc51.png --metrics /tmp/before.json
# same with --root /home/ow-r2/.tmp/rm-1C7B39 --label after --sha 91b155c2... --port 8934 --out ...after...png

# PR head smoke (includes parked E-TEST-02 verbatim)
cd /home/ow-r2/.tmp/rm-1C7B39 && NODE_PATH=/home/ow-r2/.npm/_npx/d6c95a2c1e52845a/node_modules node tests/mc-bento.pw.mjs 8903
# -> ALL OK (E-TEST-02 step unchanged; 1x flow geometry test still 3+2 at 390/1366)
```

Fix: `client/answer/answer_strip/bento.js` `flowPad` scales the math tile side padding with the root font (`2.5rem` = 40px @16px, 80px @32px) so `flowCols` picks the right column count; `clearLetter`'s corner-mark clearance scales with the same root factor so the letter padding (`--lg`) still applies at zoom; 1x numbers are unchanged. No CSS changed.
