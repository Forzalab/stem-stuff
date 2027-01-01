// Reload / idle / stalled-network tests (docs/design/RELOAD.md). Needs a running server and Playwright:
//   python3 serve.py 8812 &   then   node tests/reload.pw.mjs http://localhost:8812 [shotDir]
// Chromium always; Firefox too when Playwright has it installed (else "NOT COVERED firefox", which run-all counts).
// Not part of `npm test` (that one needs no server or browser).
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LIVE_CLOSED_ARGS, liveClosedEnv } from "./pw-browser.mjs";   // a persistent context is a raw start: close the live host by hand
import { shuffled } from "../client/pure_logic_modules/shuffle.mjs";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const BASE = process.argv[2] || "http://localhost:8812";
const SHOTS = process.argv[3] || "";
const BANK = { v: 20261022, problems: [
  { code: "CALC1_ZZ9", type: "num", answer: "2", body: [{ type: "text", md: "What is $1 + 1$?" }] },
  { code: "CALC1_ZZ8", type: "num", answer: "3", body: [{ type: "text", md: "What is $1 + 2$?" }] }] };

/* the list is shuffled per browser (docs/design/NAV.md): pin a seed that keeps ZZ9 first, so "next" from ZZ9 is ZZ8 */
const CODES = BANK.problems.map(p => p.code);
const SEED = Array.from({ length: 50 }, (_, i) => "s" + i).find(s => shuffled(CODES, s)[0] === CODES[0]);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); }
}
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 8000 });
const answer = async (page, v) => { await page.fill("#ans", v); await page.click("#ansGo"); };
/* the verdict is the icon in the answer box (data-v: i-ok, i-x, i-lock); wait for a new graded try first */
const verdict = async (page, n = 0) => { await page.waitForFunction(n => window.__drill.state.tries.length > n && document.querySelector("#ff .vk"), n, { timeout: 4000 }); return page.getAttribute("#ff .vk", "data-v"); };

async function run(type, label, launchOpts) {
  const dir = mkdtempSync(join(tmpdir(), "reload-"));
  const launch = () => type.launchPersistentContext(dir, { ...launchOpts, env: liveClosedEnv(), viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  let ctx;
  try { ctx = await launch(); } catch (e) { console.log(`NOT COVERED ${label}: no browser (${e.message.split("\n")[0]})`); return; }   // run-all counts these lines
  const pin = c => c.addInitScript(s => { window.__stemDice = () => 0.99; /* JEV-DET: fixed dice */ try { localStorage.setItem("stem-order", s); } catch { /* blocked */ } }, SEED);
  await pin(ctx);
  let page = ctx.pages()[0] || await ctx.newPage();

  await step(`${label} (a) bank survives closing and reopening the browser`, async () => {
    await page.goto(BASE + "/");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
    await fc.setFiles({ name: "mine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(BANK)) });
    await opened(page, "CALC1_ZZ9");
    /* the IndexedDB write (offline.js saveBank): the file is on disk before this context closes */
    /* E-TEST-07: IDB is async, but a Promise predicate ends PW 1.63's wait at its first (false) resolution (1 poll, measured); SYNC predicate returns the cached flag, kicks one in-flight read stored on window, raf polling drives it */
    await page.evaluate(() => { window.__bankOk = false; window.__bankChecking = null; });
    await page.waitForFunction(() => {
      if (window.__bankOk) return true;
      if (!window.__bankChecking) {
        window.__bankChecking = new Promise(res => { const o = indexedDB.open("stem-stuff", 2); o.onsuccess = () => { try { const r = o.result.transaction("bank").objectStore("bank").get("files"); r.onsuccess = () => { const fs = r.result || []; o.result.close(); window.__bankOk = fs.some(f => f.name === "mine.json"); res(); }; r.onerror = () => { o.result.close(); res(); }; } catch { res(); } }; o.onerror = () => res(); })
          .finally(() => { window.__bankChecking = null; });
      }
      return false;
    }, null, { polling: "raf", timeout: 8000 }).catch(async e => {
      const names = await page.evaluate(() => new Promise(res => { const o = indexedDB.open("stem-stuff", 2); o.onsuccess = () => { try { const r = o.result.transaction("bank").objectStore("bank").get("files"); r.onsuccess = () => { const fs = r.result || []; o.result.close(); res(fs.map(f => f.name).join(",")); }; r.onerror = () => res("(read failed)"); } catch (err) { res("(no bank store: " + err.message + ")"); } }; o.onerror = () => res("(open failed)"); })).catch(() => "(recheck failed)");
      throw new Error(`IndexedDB stem-stuff/bank: mine.json still missing after 8000 ms (store has [${names}]; ${e.message.split("\n")[0]})`);
    });
    await ctx.close();
    ctx = await launch(); await pin(ctx); page = ctx.pages()[0] || await ctx.newPage();
    await page.goto(BASE + "/#CALC1_ZZ9");
    await opened(page, "CALC1_ZZ9");
    assert.equal(await page.getAttribute("#qlistBtn", "title"), "mine.json", "the list button's title names the file (it says Questions)");
    assert.equal(await page.isHidden("#qnav"), false, "question nav back");
    await answer(page, "2");
    assert.equal(await verdict(page), "i-ok");
    await page.click("#qnext");
    await opened(page, "CALC1_ZZ8");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/reload-restored-${label}-390.png` });
  });

  await step(`${label} (b) pageshow persisted after a stalled request: buttons work`, async () => {
    let n = 0;
    let firstHit; const firstRequest = new Promise(r => { firstHit = r; });
    await page.route("**/check", r => { if (++n === 1) { firstHit(); return; } r.continue(); });   // first request never answers
    await page.goto("about:blank"); await page.goto(BASE + "/#CALC1_T6B"); await opened(page, "CALC1_T6B");
    await answer(page, "1");
    await firstRequest;                                            // the first request is out and held by the route
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await answer(page, "1");
    assert.match(await verdict(page), /^i-(x|lock)$/);
    assert.equal(n, 2);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  await step(`${label} (c) a request that never answers times out at 8 s; retry works`, async () => {
    let stall = true, n = 0;
    await page.route("**/check", r => { n++; if (stall) return; r.continue(); });
    await page.goto("about:blank"); await page.goto(BASE + "/#CALC1_T6B"); await opened(page, "CALC1_T6B");
    const before = await page.evaluate(() => window.__drill.state.tries.length);   // (b)'s try is kept across reloads (docs/design/DONE.md)
    await skipRetryWait(page);                                    // (b)'s kept wrong try = a second try here: the 10 s wait (retry-wait.pw.mjs) runs before the request this step times
    const t0 = Date.now();
    await answer(page, "7");
    await page.waitForSelector("#retry", { timeout: 12000 });
    const dt = Date.now() - t0;
    assert.ok(dt >= 7500 && dt < 10000, `timed out after ${dt} ms`);
    assert.match(await page.textContent("#fb"), /^\s*Timeout! Tap to try again\. Send Tony this code: E-[2-9A-HJ-NP-Z]{5}\s*$/);   // the incident code (incident.mjs), never its reason
    assert.equal(await page.inputValue("#ans"), "7", "typed answer kept");
    assert.equal(await page.evaluate(() => window.__drill.state.tries.length), before, "a timeout is not a try: " + JSON.stringify(await page.evaluate(() => window.__drill.state.tries)));
    if (SHOTS) { await page.$eval("#freezeIn", e => { e.scrollTop = e.scrollHeight; }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.screenshot({ path: `${SHOTS}/reload-timeout-${label}-390.png` }); }
    stall = false;
    await page.click("#retry");
    assert.match(await verdict(page, before), /^i-(x|lock)$/);
    assert.equal(n, 2);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  await step(`${label} (c2) problem load that never answers: timeout, retry button in the entry row`, async () => {
    let stall = true;
    // OLD LOOK until TQ-DCC76C is cured: red on v7 (retry button off screen); its cure PR puts this back on v7
    const old = BASE + "/?ui=off";
    await page.goto(old + "#CALC1_T6B"); await opened(page, "CALC1_T6B");   // the old look is up with a problem open, so the next line is a hash move, as on main
    await page.route("**/p/CALC1_A9R.json", r => { if (stall) return; r.continue(); });
    await page.goto(old + "#CALC1_A9R");
    await page.waitForSelector("#retryLoad:not([hidden])", { timeout: 12000 });
    assert.match(await page.textContent("#entryMsg"), /^\s*Loading timed out, that's on me \S+ Send Tony this code: E-[2-9A-HJ-NP-Z]{5}\s*$/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/reload-load-timeout-${label}-390.png` });
    stall = false;
    await page.click("#retryLoad");
    await opened(page, "CALC1_A9R");
    assert.equal(await page.isHidden("#retryLoad"), true);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  await ctx.close();
  rmSync(dir, { recursive: true, force: true });
}

await run(pw.chromium, "chromium", { args: ["--no-sandbox", ...LIVE_CLOSED_ARGS] });
await run(pw.firefox, "firefox", {});
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
