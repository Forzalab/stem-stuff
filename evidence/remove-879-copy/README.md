# REMOVE-879-COPY before/after evidence — r2 (ui-v7 forced)

- **Before:** live `main` `2451fc5128a1eb1a5db9a8dc6954c88915cd768b` (includes #879 at `3c1cbcef`)
- **After:** `r2/remove-879-copy` @ `e32cef7dea99b8c35afa71dbd0b4fd52fb79dc44`
- **Clean build:** two fresh `gh repo clone` checkouts (live main; pushed branch head above); local `python3 server/http_server/serve.py` on `127.0.0.1` only (ports 8860 / 8861); synthetic `BANK_R879` one-item sugar fixture in `STEM_BANKS`; `STEM_TODAY=2026-10-23`; Playwright Chromium headless.
- **State:** a finished Cluck reply (`Why is the answer 4?` -> `Because the pattern gives 4.`) restored from the saved thread store (`localStorage stem-cluck-thread`; no LLM or `/explain` call). The same fixture, reply text and open sheet are used before and after.
- **ui-v7 forced:** every navigation is `/?ui=v7#CALC1_R879`; the harness asserts `document.documentElement.classList.contains("ui-v7")` in every shot.
- **Capture:** `deviceScaleFactor: 1`, `serviceWorkers: "block"`, `reducedMotion: "no-preference"`, phone contexts `hasTouch`+`isMobile`; viewports 390x844 and 1280x800; stage toasts cleared before the shot; external requests (brainrot YouTube embeds) aborted by the harness; **0 `*.vercel.app` requests**.
- **Harness:** `node evidence/remove-879-copy/shoot.mjs <beforeBase> <afterBase> <outDir> <beforeSha> <afterSha>` (local box sets `NODE_PATH` and `PW_EXECUTABLE`). Raw DOM readings in `metrics.json`.

## Shots

| Viewport | Before (live main: Copy button on finished reply) | After (branch head: Copy button gone) |
|---|---|---|
| 390x844 | [remove-879-copy-390x844-before-2451fc5128a1eb1a5db9a8dc6954c88915cd768b.png](remove-879-copy-390x844-before-2451fc5128a1eb1a5db9a8dc6954c88915cd768b.png) | [remove-879-copy-390x844-after-e32cef7dea99b8c35afa71dbd0b4fd52fb79dc44.png](remove-879-copy-390x844-after-e32cef7dea99b8c35afa71dbd0b4fd52fb79dc44.png) |
| 1280x800 | [remove-879-copy-1280x800-before-2451fc5128a1eb1a5db9a8dc6954c88915cd768b.png](remove-879-copy-1280x800-before-2451fc5128a1eb1a5db9a8dc6954c88915cd768b.png) | [remove-879-copy-1280x800-after-e32cef7dea99b8c35afa71dbd0b4fd52fb79dc44.png](remove-879-copy-1280x800-after-e32cef7dea99b8c35afa71dbd0b4fd52fb79dc44.png) |

## Measurements (`metrics.json`)

| state | viewport | ui-v7 | finished reply | Copy reply button | `.g-copy` (ask-glass lens, keep) |
|---|---|---|---|---|---|
| before (main) | 390x844 | true | `Because the pattern gives 4.` | present & visible: 2 DOM rows in the thread containers, 44x44 button at `(20, 554.4)` | 1 |
| after (branch) | 390x844 | true | `Because the pattern gives 4.` | **0** rows / 0 buttons | 1 |
| before (main) | 1280x800 | true | `Because the pattern gives 4.` | present & visible: 2 DOM rows, 44x44 button at `(780.6, 650.6)` | 1 |
| after (branch) | 1280x800 | true | `Because the pattern gives 4.` | **0** rows / 0 buttons | 1 |

No horizontal overflow in any shot (`bodyScrollW` == viewport width: 390 / 1280). Before screenshots show the 44px `Copy reply` icon row under the finished reply; after screenshots show the same reply with no Copy row. All other #879 changes remain in the branch (e.g. `.g-copy` count 1 before/after; `.cl-idle`, focus trap, drag fade, hint fit, toast outline, lazy sympy untouched).

No merge, labels beyond `visual` on the code PR, no `*-ok-tony` labels.
