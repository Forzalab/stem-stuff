# PR #881 before/after evidence — r3 (ui-v7)

- **Before:** `main` live head `2451fc5128a1eb1a5db9a8dc6954c88915cd768b`
- **After:** PR #881 head `c1824d1f6aaa7f08d8c9c5add73e7d0f9f896f5d` (r3 fix on `0782cc66`)
- Build: fresh worktrees of both heads; local `python3 server/http_server/serve.py` on `127.0.0.1` only; Playwright 1.66.0 Chromium (1259, temp browsers dir in workspace, deleted after); synthetic `BANK_LONG`/`BANK_SHORT`; `/explain` stubbed in the page; fresh context per run, `serviceWorkers: "block"`, fresh port per server, **0 `*.vercel.app` requests**.
- **ui-v7 asserted:** every navigation uses `?ui=v7`; before every screenshot the harness asserts `document.documentElement.classList.contains("ui-v7")`, `#pbTile` exists, and `#pbTile` is not hidden. All 12 PNGs in this set were replaced by this run.
- Harness: `node evidence/pr881/shoot.mjs --before <main-worktree> --after <head-worktree> --out evidence/pr881` (`metrics.json` is its raw output; the harness is unchanged from r1 and lives on `r2/pr881-evidence`).

## Measurements (ui-v7 ON)

| state | before | after | measured |
|---|---|---|---|
| 390x844 long MC, first stop | [before](390x844-long-peek-before.png) | [after](390x844-long-peek-after.png) | sheet top **210 -> 488 px**; last MC tile bottom 480 px (+8 = 488, cap 506) |
| 390x844 long MC, mid-drag held (drag up 170 px) | [before](390x844-long-middrag-before.png) | [after](390x844-long-middrag-after.png) | top **40 -> 318 px**; corner radius **30 -> 19.55 px**; ask bar bottom 832 both |
| 390x844 long MC, full | [before](390x844-long-full-before.png) | [after](390x844-long-full-after.png) | top 0; radius 0; ask bar bottom 832 both |
| 390x844 long MC, full + scrolled reply | [before](390x844-long-full-scroll-before.png) | [after](390x844-long-full-scroll-after.png) | top 0; ask bar bottom 832 both; body scrollTop 260 |
| 390x844 short MC, first stop | [before](390x844-short-peek-before.png) | [after](390x844-short-peek-after.png) | sheet top **222 -> 488 px** (same visible-tile lift: last tile 480+8; see note) |
| 1280x800 long MC, Cluck open | [before](1280x800-long-peek-before.png) | [after](1280x800-long-peek-after.png) | desktop layout unchanged: top 134.5; ask bar bottom 738.6 both |

## Why the long-MC first stop moved

Under ui-v7 `qcard.js` builds `#blocks` children as `h2.qhead`, `.qtext`, `.qmeta`; `clTop()` selected `#blocks > :not(.ptitle)`, which matched `h2.qhead`. Its bottom is above the dock, so the `tr.bottom > dock` tile loop never ran and `firstStopTop` returned the dock (`210 px`), leaving the sheet over the answer tiles. The fix prefers `#blocks > .qtext` first (then the legacy `#blocks > :not(.ptitle)`, then `#problem`). With `.qtext` selected, the tile loop sees the last fully visible MC tile at bottom 480 and `firstStopTop` lifts the first stop to `min(max(dock, 480+8), 844-338) = 488 px`. Measured long-peek after is **488**, matching the expected ~488 (cap 506) without tuning.

The 390x844 short-MC first stop also moved **222 -> 488 px**: with `.qtext` the `tr.bottom > dock` guard now runs, the same last visible tile (bottom 480) is measured, and the same tile-clear rule lifts the first stop to 488 px instead of covering the tiles.

## Files

- 12 PNGs (6 states x before/after), same paths as the r1 set
- `shoot.mjs` (harness, unchanged), `metrics.json` (per-shot DOM measurements + head SHAs)

No labels, no `live-ok-tony` / `scour-ok-tony`, no merge, no force-push on #881.
