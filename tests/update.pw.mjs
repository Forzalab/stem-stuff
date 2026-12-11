// "New version's ready! Tap to update." (offline.js + sw.js): the shell is served from the SW cache, so after a deploy the page
// is one version behind. Serves a copy of the client from its own static server (Cache-Control: no-cache, like Vercel),
// changes app.css, reloads: the bar shows; tap it: the page reloads with the new file and the bar is gone. Then two stamped
// deploys (a new sw.js each): untouched, the page reloads by itself; after a key press, the bar instead (docs/design/DEPLOY.md).
//   node tests/update.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8823), BASE = `http://localhost:${PORT}/`;
const SITE = mkdtempSync(join(tmpdir(), "update-"));
cpSync(ROOT, SITE, { recursive: true, filter: s => !/[\\/](\.git|tests|node_modules|public)$/.test(s) });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
let slow = null;                                          // a phone on bus data: this file answers 4 s late (the new worker's install waits on it)
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, BASE).pathname)).replace(/^[\\/]+/, "") || "index.html";
  const f = join(SITE, p);
  if (slow && slow.test(p)) await new Promise(r => setTimeout(r, 4000));
  try {
    if (!f.startsWith(SITE) || !statSync(f).isFile()) throw 0;
    res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(readFileSync(f));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(PORT, "127.0.0.1", r));

const browser = await launchBrowser(pw, );
const bar = page => page.locator("#updateBar");
let fails = 0;
const step = async (name, fn) => {
  try { await fn(); console.log("ok   " + name); } catch (e) { fails++; console.log("FAIL " + name + ": " + e.message); }
};
try {
  const page = await browser.newPage();
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await step("first visit: no bar", async () => {
    await page.waitForTimeout(1500);   // keep: app timer the service worker's (dev) update-check window (a no-bar probe: no state says "nothing changed")
    assert.equal(await bar(page).count(), 0);
  });
  await step("same files on reload: no bar", async () => {
    await page.reload();
    await page.waitForTimeout(1500);   // keep: app timer the service worker's (dev) update-check window (a no-bar probe: no state says "nothing changed")
    assert.equal(await bar(page).count(), 0);
  });
  appendFileSync(join(SITE, "client", "answer", "drill_core", "app.css"), "\n/* v2 */\n");
  await step("changed file: the bar shows", async () => {
    await page.reload();
    await bar(page).waitFor({ state: "visible", timeout: 5000 });
    assert.equal((await bar(page).textContent()).trim(), "New version's ready! Tap to update.");
  });
  await step("tap: reload onto the new version, bar gone", async () => {
    await Promise.all([page.waitForEvent("load"), bar(page).click()]);
    /* E-TEST-07: caches.match is async, but an async predicate ends PW 1.63's wait at its first (false) resolution (1 poll, measured); SYNC predicate returns the cached flag, kicks one in-flight check stored on window, raf polling drives it */
    await page.evaluate(() => { window.__cssOk = false; window.__cssChecking = null; });
    await page.waitForFunction(() => {
      if (window.__cssOk) return true;
      if (!window.__cssChecking) {
        window.__cssChecking = (async () => { const r = await caches.match(new URL("client/answer/drill_core/app.css", location.href).href); window.__cssOk = !!r && (await r.text()).includes("/* v2 */"); })()
          .catch(() => { window.__cssOk = false; }).finally(() => { window.__cssChecking = null; });
      }
      return false;
    }, null, { polling: "raf", timeout: 5000 }).catch(async e => {
      const have = await page.evaluate(async () => { const r = await caches.match(new URL("client/answer/drill_core/app.css", location.href).href); return !!r && (await r.text()).includes("/* v2 */"); }).catch(() => false);
      throw new Error(`new app.css in cache: /* v2 */ still missing after 5000 ms (cache has v2=${have}; ${e.message.split("\n")[0]})`);
    });   // the new shell is in the cache: the bar has nothing left to offer
    await page.waitForFunction(() => !document.querySelector("#updateBar"), null, { timeout: 5000 });   // the bar is gone once the cache holds the new shell (the count assert below)
    assert.equal(await bar(page).count(), 0);
    const css = await page.evaluate(async () => (await caches.match(new URL("client/answer/drill_core/app.css", location.href).href)) ?.text());
    assert.ok(css && css.includes("/* v2 */"), "the cache holds the new app.css");
  });
  // A deploy: tools/build_and_ship/ship.sh writes version.json, tools/build_and_ship/build_public.py stamps sw.js + the index meta (the real stamp(), on SITE)
  const deploy = (pr, sha) => {
    writeFileSync(join(SITE, "version.json"), JSON.stringify({ pr, sha, built: "2026-10-06T17:00:00Z" }));
    for (const f of ["sw.js", "index.html"]) writeFileSync(join(SITE, f), readFileSync(join(ROOT, f)));   // stamp() needs the "dev" slots
    execFileSync("python3", ["-c", "import sys; sys.path.insert(0, sys.argv[1]); import build_public; build_public.stamp(sys.argv[2])", join(ROOT, "tools", "build_and_ship"), SITE]);
  };
  const check = page => page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));   // what a return to the tab does
  const ver = page => page.evaluate(() => [document.querySelector('meta[name="stem-build"]').content, document.getElementById("ver").dataset.v]);
  await step("a deploy, page untouched since it loaded: it reloads by itself onto the new version (Tony, Oct 6)", async () => {
    assert.deepEqual(await ver(page), ["dev", "dev"], "the badge says dev before any stamp");
    deploy("#90", "aaa1111");
    await Promise.all([page.waitForEvent("load", { timeout: 15000 }), check(page)]);
    await page.waitForFunction(() => document.querySelector('meta[name="stem-build"]').content === "#90", null, { timeout: 5000 });
    assert.deepEqual(await ver(page), ["#90", "#90"]);
    assert.equal(await bar(page).count(), 0, "no bar: it already reloaded");
    const keys = await page.evaluate(() => caches.keys());
    assert.deepEqual(keys.filter(k => k.endsWith("-shell")), ["stem-90-aaa1111-shell"], `one shell cache, the new one: ${keys}`);
  });
  await step("a deploy while you're busy (typed or tapped): the bar, no reload under your answer", async () => {
    await page.keyboard.press("Shift");
    await page.evaluate(() => { window.__same = 1; });   // gone if the page reloads
    deploy("#91", "bbb2222");
    await check(page);
    await bar(page).waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__same), 1, "no reload");
    assert.deepEqual(await ver(page), ["#90", "#90"], "still the page you were on");
    await Promise.all([page.waitForEvent("load"), bar(page).click()]);
    assert.deepEqual(await ver(page), ["#91", "#91"], "tap: the new version");
  });
  await step("a deploy on a slow network (the old worker sees the changed files first): ONE tap → the new version, no second bar", async () => {
    slow = /^client\/vendor\/math\.min\.js$/;                      // the new sw.js precaches it: its install takes 4 s
    deploy("#92", "ccc3333");
    await page.reload();
    await page.keyboard.press("Shift");                    // she taps around while it loads: busy
    check(page).catch(() => {});
    await bar(page).waitFor({ state: "visible", timeout: 15000 });
    let loads = 0; page.on("load", () => { loads++; });
    await bar(page).click();
    await page.waitForFunction(() => document.querySelector('meta[name="stem-build"]')?.content === "#92" && document.readyState === "complete", null, { timeout: 15000 });
    await page.keyboard.press("Shift");                    // busy again on the new page
    await page.waitForTimeout(10000);                      // keep: app timer past the slow (4 s) worker install: the no-second-bar / one-reload probe needs the window
    assert.equal(await bar(page).count(), 0, "no second bar");
    assert.equal(loads, 1, "one reload, no second one");
    assert.deepEqual(await ver(page), ["#92", "#92"]);
    const keys = await page.evaluate(() => caches.keys());
    assert.deepEqual(keys.filter(k => k.endsWith("-shell")), ["stem-92-ccc3333-shell"], `the page runs on the new worker's shell: ${keys}`);
    await page.reload();
    await page.waitForTimeout(2000);   // keep: app timer the worker's update check after a reload (a no-bar probe: no state says "nothing changed")
    assert.equal(await bar(page).count(), 0, "no bar after a further reload");
    slow = null;
  });
  await step("a reload loop (flight recorder P2): a 3rd SW reload inside 60 s does not happen; the bar instead + incident sw_loop", async () => {
    const incs = [];
    const onMsg = m => { if (/^incident /.test(m.text())) incs.push(JSON.parse(m.text().slice(9))); };
    page.on("console", onMsg);
    await page.evaluate(() => { const t = Date.now(); sessionStorage.setItem("stem-swr", JSON.stringify([t - 5000, t - 1000])); window.__same = 1; });   // two reloads just now
    deploy("#93", "ddd4444");
    const inc = page.waitForEvent("console", m => /^incident /.test(m.text()) && /"sw_loop"/.test(m.text()), { timeout: 8000 });   // the sw_loop incident line (a poll of 20 x 100 ms before)
    await check(page);
    await bar(page).waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__same), 1, "no reload");
    await inc;
    assert.deepEqual(incs.map(x => [x.where, x.reason]), [["sw", "sw_loop"]]);
    assert.ok(await page.evaluate(() => window.stemFR.ring.some(e => e[1] === "sw" && e[2] === "loop")), "the ring has it");
    await Promise.all([page.waitForEvent("load"), bar(page).click()]);                   // a tap still updates
    assert.deepEqual(await ver(page), ["#93", "#93"]);
    page.off("console", onMsg);
  });
  await step("a typed-but-unsent answer survives a tab switch + deploy: coming back never clears busy over a draft (phone: 'progress lost during auto update')", async () => {
    mkdirSync(join(SITE, "p"), { recursive: true });                              // a one-box question the static site can serve
    writeFileSync(join(SITE, "p", "CALC1_ZZ1.json"), JSON.stringify({ code: "CALC1_ZZ1", title: "t", type: "num", body: [{ type: "text", md: "Say 5" }] }));
    await page.evaluate(() => sessionStorage.removeItem("stem-swr"));              // the loop step above left its reloads in the guard
    await page.goto(BASE + "#CALC1_ZZ1");
    await page.reload();
    await page.locator("input.ans, textarea.ans").first().waitFor({ state: "visible", timeout: 10000 });
    await page.locator("input.ans, textarea.ans").first().fill("42");
    await page.keyboard.press("Shift");
    const vis = v => page.evaluate(v => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); }, v);
    await vis("hidden"); await vis("visible");                                   // she switched apps and came back
    await page.evaluate(() => { window.__same = 1; });
    deploy("#94", "eee5555");
    await check(page);
    await bar(page).waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__same), 1, "no reload under a typed answer");
    assert.equal(await page.locator("input.ans, textarea.ans").first().inputValue(), "42");
  });
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `${fails} FAIL` : "all ok");
process.exit(fails ? 1 : 0);
