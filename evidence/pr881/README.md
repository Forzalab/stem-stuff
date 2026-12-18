# PR #881 before/after evidence — r2

- Before: `main` `3c1cbcef3650e3d3ce11977188909cb4dbdc3c50`
- After: PR #881 head `0782cc66dea6e1bdffaabb814b6d5a1e71ce334f` (rebased onto main; codemap conflicts resolved as union)
- Build: local `python3 server/http_server/serve.py` on 127.0.0.1 only; Chromium (Playwright 1.56.1); synthetic banks; `/explain` stubbed; 0 `*.vercel.app` requests.
- Files are PNG screenshots at 390x844 (phone) and 1280x800 (desktop), before/after for each state.

| state | before | after | measured |
|---|---|---|---|
| 390x844 long MC, first stop | [before](390x844-long-peek-before.png) | [after](390x844-long-peek-after.png) | sheet top 231 -> 487 px; last MC tile bottom 479 px; after reveals all tiles (gap 8 px) |
| 390x844 long MC, mid-drag held | [before](390x844-long-middrag-before.png) | [after](390x844-long-middrag-after.png) | top 61 -> 317 px; corner radius 30 -> 19.53 px; ask bar bottom 844 both |
| 390x844 long MC, full | [before](390x844-long-full-before.png) | [after](390x844-long-full-after.png) | top 0; radius 0; ask bar bottom 844 both |
| 390x844 long MC, full + scrolled reply | [before](390x844-long-full-scroll-before.png) | [after](390x844-long-full-scroll-after.png) | top 0; ask bar bottom 844 both; body scrollTop 260 |
| 390x844 short MC, first stop | [before](390x844-short-peek-before.png) | [after](390x844-short-peek-after.png) | sheet top 231 both (question block ends above dock; no lift) |
| 1280x800 long MC, Cluck open | [before](1280x800-long-peek-before.png) | [after](1280x800-long-peek-after.png) | desktop layout unchanged: top 122.8; ask bar bottom 750.9 both |

No labels or `scour-ok-tony` / `live-ok-tony` labels were set by r2.
