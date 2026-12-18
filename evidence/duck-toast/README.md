# DUCK-TOAST evidence — r2 (ui-v7 forced)

- **Branch / head:** `r2/duck-toast` @ `00d0c01c6546e25500c6bd427212fc214150e4d8`
- **Base:** `main` `2451fc5128a1eb1a5db9a8dc6954c88915cd768b` (live when the branch was cut)
- **Clean build:** fresh clone of the pushed `r2/duck-toast` branch at the head above; local `python3 server/http_server/serve.py 8850` on `127.0.0.1` only; `STEM_TODAY=2026-10-23`; Playwright Chromium headless; `serviceWorkers: "block"`, `reducedMotion: "no-preference"`, `deviceScaleFactor: 1`, `hasTouch`/`isMobile` for the phone.
- **ui-v7 forced:** every navigation uses `/?ui=v7#CALC1_T6B`; the harness asserts `document.documentElement.classList.contains("ui-v7")` before and after.
- **Network:** every request is `http://127.0.0.1:8850/...`; `externalBlocked: []`; **0 `*.vercel.app` requests**.
- **Harness:** `node evidence/duck-toast/shoot.mjs <base> <outDir> <headSha>`. It drives `CALC1_T6B` with the same `/state/*` + `/check` page mocks as `tests/retry-wait.pw.mjs` (first wrong, then right); no server logic is changed by this PR.
- **Each PNG is named by the head sha** (`duck-toast-<viewport>-<before|after>-<sha>.png`).

## Shots

| Viewport | Before the attempted answer (silent wait) | After a blocked attempt (duck toast) |
|---|---|---|
| 390x844 | [duck-toast-390x844-before-00d0c01c6546e25500c6bd427212fc214150e4d8.png](duck-toast-390x844-before-00d0c01c6546e25500c6bd427212fc214150e4d8.png) | [duck-toast-390x844-after-00d0c01c6546e25500c6bd427212fc214150e4d8.png](duck-toast-390x844-after-00d0c01c6546e25500c6bd427212fc214150e4d8.png) |
| 1280x800 | [duck-toast-1280x800-before-00d0c01c6546e25500c6bd427212fc214150e4d8.png](duck-toast-1280x800-before-00d0c01c6546e25500c6bd427212fc214150e4d8.png) | [duck-toast-1280x800-after-00d0c01c6546e25500c6bd427212fc214150e4d8.png](duck-toast-1280x800-after-00d0c01c6546e25500c6bd427212fc214150e4d8.png) |

## Measurements (`metrics.json`)

- **Before:** `curfewToastOn: false`, `waiting: true`, `#ansGo` `aria-disabled="true"`, label `Check (wait 10 s)`, `html.ui-v7` true — the 10 s wait is silent.
- **After:** exact text `Retry after 9s, quack.`; `.sr-only` equals the visible text; `.stoast.stoast-v7.stoast-1l[data-kind="curfew"]`; `.stoast-duck img` = `client/rewards/icons/duck8-late.webp`, loaded (`naturalWidth: 256`); duck box `44x44` phone / `45.05x45.05` desktop; toast `358x72` phone at `(16, 535)`, `400x73.7` desktop at `(125, 643)`; no text overflow/clipping; 0 close buttons; `pointer-events: none`.
- **Tint:** `.stoast-n` computed color `rgb(255, 205, 148)` = `var(--reward)`; title ink `rgb(243, 247, 252)`; `font-variant-numeric: tabular-nums`; only X is tinted.
- **Live X:** after 1.1 s, phone `9s -> 8s`, desktop `9s -> 7s`, with `.sr-only` matching the visible copy both times.
- `metrics.json` holds the raw DOM readings and request list.

No merge, no labels beyond `visual` on the code PR, no `live-ok-tony` / `scour-ok-tony`.
