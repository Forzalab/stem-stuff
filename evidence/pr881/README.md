# PR #881 before/after evidence — r1 (ui-v7)

- **Before:** `main` live head `2451fc5128a1eb1a5db9a8dc6954c88915cd768b`
- **After:** PR #881 live head `0782cc66dea6e1bdffaabb814b6d5a1e71ce334f`
- Build: fresh worktrees of both heads; local `python3 server/http_server/serve.py` on `127.0.0.1` only; Playwright 1.56.1 Chromium; synthetic `BANK_LONG`/`BANK_SHORT`; `/explain` stubbed in the page; fresh context per run, `serviceWorkers: "block"`, fresh port per server, **0 `*.vercel.app` requests**.
- **ui-v7 forced:** every navigation uses `?ui=v7`; before every screenshot the harness asserts `document.documentElement.classList.contains("ui-v7")` and `#pbTile` exists and is visible.
- Harness: `node evidence/pr881/shoot.mjs --before <main-worktree> --after <head-worktree> --out evidence/pr881` (needs `cd tests && npm ci`; `metrics.json` is its raw output).

## Why r2's PNGs showed the OLD UI

r2's evidence commit `41257a12` was shot with `html.ui-v7` **OFF**. `client/shell/fx.js:72-80` makes v7 the default only on `stem-stuff.vercel.app`; local `127.0.0.1` defaults to the old flag-off UI unless `?ui=v7` or `localStorage stem-ui=v7` is set. Proof that the old-UI screenshots were still from #881 head code, not a stale commit/worktree/cache:
- r2's after long-peek measured sheet top `487` = last MC tile bottom `479` + `8`, which is `firstStopTop` in `client/pure_logic_modules/sheet.mjs`;
- r2's mid-drag radius `19.53` matches the new `radiusAt` (`30 * (1 - 317/487)`).

So the cause was the missing `ui-v7` flag in the local capture, not an old checkout. These 12 files replace the old-UI set; all 12 now show `html.ui-v7` and `#pbTile` (top bar v7 tiles/notches and v7 card/layout).

## Measurements (ui-v7 ON)

| state | before | after | measured |
|---|---|---|---|
| 390x844 long MC, first stop | [before](390x844-long-peek-before.png) | [after](390x844-long-peek-after.png) | sheet top **210 -> 210 px**; last MC tile bottom 480 px |
| 390x844 long MC, mid-drag held (drag up 170 px) | [before](390x844-long-middrag-before.png) | [after](390x844-long-middrag-after.png) | top **40 -> 40 px**; corner radius **30 -> 5.71 px**; ask bar bottom 832 both |
| 390x844 long MC, full | [before](390x844-long-full-before.png) | [after](390x844-long-full-after.png) | top 0; radius 0; ask bar bottom 832 both |
| 390x844 long MC, full + scrolled reply | [before](390x844-long-full-scroll-before.png) | [after](390x844-long-full-scroll-after.png) | top 0; ask bar bottom 832 both; body scrollTop 260 |
| 390x844 short MC, first stop | [before](390x844-short-peek-before.png) | [after](390x844-short-peek-after.png) | sheet top **222 -> 222 px** (short question block ends above the dock) |
| 1280x800 long MC, Cluck open | [before](1280x800-long-peek-before.png) | [after](1280x800-long-peek-after.png) | top 134.5 both; ask bar bottom 738.6 both; desktop layout unchanged |

Note on the long-MC first stop under ui-v7: `clTop()` selects `#blocks > :not(.ptitle)`; under ui-v7 qcard that first block is `h2.qhead` (bottom 168, below the dock line), so `firstStopTop` never lifts the sheet on this titled card. Result: sheet top 210 px on both heads under ui-v7 (it was 231/487 in r2's old flag-off UI). This evidence task did not change #881 code.

## Files

- 12 PNGs (6 states x before/after), same paths as r2's set
- `shoot.mjs` (harness), `metrics.json` (per-shot DOM measurements + head SHAs)

No labels, no `live-ok-tony` / `scour-ok-tony`, no merge, no force-push.
