// Proof item, phone keyboard up (Tony, Nov 8, PSY_8PA on Android Chrome): the question must be readable whole while typing, not
// clipped to 1/3 of the short screen over an empty proof box. Keyboard = the viewport shrinking after the box takes focus
// (index.html interactive-widget=resizes-content). Starts its own serve.py on the repo banks.   node tests/proof-kb.pw.mjs [port]
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH B2: wait on state, not on a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8879);
const srv = spawn("python3", ["server/http_server/serve.py", String(PORT)], { cwd: ROOT, stdio: "ignore" });
await serverUp(`http://localhost:${PORT}`);
let fail = 0;
const b = await launchBrowser(pw);
try {
  const c = await b.newContext({ ...pw.devices["Pixel 7"], viewport: { width: 412, height: 860 } });
  const p = await c.newPage();
  await p.goto(`http://localhost:${PORT}/#PSY_8PA`); await p.waitForSelector("html.proof-split #q .ans");
  await settled(p);                                                            // the page has booted and its dock has drawn
  const bar = () => p.evaluate(() => { const h = document.documentElement, t = document.querySelector("#barTab"), r = t && t.getClientRects().length && getComputedStyle(t).visibility !== "hidden" && !h.classList.contains("dock-away") ? t.getBoundingClientRect() : null;   // phones: the bar is the bottom dock, its tab opens it
    return { mt: h.classList.contains("mt"), bar: !!r && r.height > 0 && r.bottom > 0 && r.top < innerHeight }; });
  const b0 = await bar();
  const ok0 = !b0.mt && b0.bar;
  console.log(`${ok0 ? "ok  " : "FAIL"} not typing: the proof screen (no split, bar on screen) ${JSON.stringify(b0)}`);
  if (!ok0) fail++;
  await p.tap("#q .ans");
  await p.waitForFunction(() => document.documentElement.classList.contains("mt"), null, { timeout: 5000 }).catch(() => {});   // the split opens on focus; if it does not, the line below says so
  await settled(p);
  const tileDown = await p.evaluate(() => document.querySelector("#problem").clientHeight);
  if (!(await bar()).mt) { console.log("FAIL focus in the proof box: the split opens"); fail++; }
  await p.setViewportSize({ width: 412, height: 430 });
  await p.waitForFunction(() => document.documentElement.classList.contains("kbup"), null, { timeout: 5000 }).catch(() => {});   // the keyboard-up layout has been applied; the check below reads it
  await settled(p);
  const r = await p.evaluate(() => { const pr = document.querySelector("#problem"), a = document.querySelector("#q .ans");
    return { sh: pr.scrollHeight, ch: pr.clientHeight, box: Math.round(a.getBoundingClientRect().height), kb: document.documentElement.classList.contains("kbup") }; });
  const ok = r.kb && r.sh <= r.ch + 1 && r.box >= 64;
  console.log(`${ok ? "ok  " : "FAIL"} keyboard up: question whole (scrollHeight ${r.sh} <= clientHeight ${r.ch}), proof box ${r.box}px >= 64`);
  if (!ok) fail++;
  await p.setViewportSize({ width: 412, height: 860 }); await p.evaluate(() => document.activeElement.blur());
  await p.waitForFunction(() => !document.documentElement.classList.contains("mt"), null, { timeout: 5000 }).catch(() => {});   // blur closed the split; the check below reports it
  await settled(p);
  const b2 = await bar();
  const ok2 = !b2.mt && b2.bar;
  console.log(`${ok2 ? "ok  " : "FAIL"} blur: back to the proof screen (no split, bar on screen) ${JSON.stringify(b2)}`);
  if (!ok2) fail++;
  /* E-TEST-46: viewport restored with the caret still in the proof box, no blur called (by this test), and the split exits only
     after about 500 ms. Proxy: setViewportSize back to tall is the visualViewport resize shell.js layoutDock listens to; in headless
     Chromium the layout viewport shrinks with it, so this does NOT prove a real Android keyboard-dismiss (visualViewport only). */
  await p.tap("#q .ans");
  await p.waitForFunction(() => document.documentElement.classList.contains("mt"), null, { timeout: 5000 }).catch(() => {});
  await p.setViewportSize({ width: 412, height: 430 });
  await p.waitForFunction(() => document.documentElement.classList.contains("kbup"), null, { timeout: 5000 }).catch(() => {});
  await settled(p);
  await p.evaluate(() => { window.__kbBlur = []; const a = document.querySelector("#q .ans"), ob = HTMLElement.prototype.blur;
    HTMLElement.prototype.blur = function () { if (this === a) window.__kbBlur.push(performance.now()); return ob.call(this); }; });
  const exitP = p.evaluate(() => new Promise(res => { const a = document.querySelector("#q .ans"), root = document.documentElement; let t0 = 0, early = null;
    addEventListener("resize", () => { if (!t0) t0 = performance.now(); }, { once: true });
    const tick = () => { if (!t0) return requestAnimationFrame(tick);
      const t = performance.now() - t0;
      if (!early && t >= 200) early = { caret: document.activeElement === a, blurs: (window.__kbBlur || []).length, mt: root.classList.contains("mt"), at: Math.round(t) };
      if (!root.classList.contains("mt")) return res({ early, exitMs: Math.round(t) });
      if (t < 3000) requestAnimationFrame(tick); else res({ early, exitMs: -1 }); };
    requestAnimationFrame(tick); }));
  await p.setViewportSize({ width: 412, height: 860 });   // restored: the test calls no blur; any blur from here is the app's
  const { early, exitMs } = await exitP;
  const ok46 = !!early && early.caret && early.blurs === 0 && early.mt && exitMs >= 400 && exitMs < 2500;
  console.log(`${ok46 ? "ok  " : "FAIL"} E-TEST-46 viewport restored, caret still in proof box, no blur called yet, split exits only after ~500ms ${JSON.stringify({ early, exitMs })}`);
  if (!ok46) fail++;
  await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/proof-blur.png" : "/dev/null" }).catch(() => {});
  /* a short-answer item (text): focus + keyboard leave the layout alone (no swap / split restyle; Tony, Nov 8) */
  await p.goto(`http://localhost:${PORT}/#PSY_8AA`); await p.waitForSelector("#q .ans"); await settled(p);
  const pos = () => p.evaluate(() => { const y = e => Math.round(document.querySelector(e).getBoundingClientRect().top + scrollY);
    const h = document.documentElement.classList; return { prob: y("#problem"), ans: y("#q .ans"), swap: h.contains("swap"), mt: h.contains("mt") }; });
  const t0 = await pos();
  await p.tap("#q .ans"); await settled(p);
  await p.setViewportSize({ width: 412, height: 430 });
  await p.waitForFunction(() => document.documentElement.classList.contains("kbup"), null, { timeout: 5000 }).catch(() => {});   // the keyboard-up layout has been applied; the check below reads it
  await settled(p);
  const t1 = await pos();
  const ok3 = !t1.swap && !t1.mt && t1.prob === t0.prob && t1.ans === t0.ans;
  console.log(`${ok3 ? "ok  " : "FAIL"} text item, keyboard up: layout unchanged ${JSON.stringify({ before: t0, up: t1 })}`);
  if (!ok3) fail++;
  /* E-TEST-46 must-not: focus in a field that is not the proof box is left untouched by the same restore (no blur, caret stays) */
  await p.evaluate(() => { window.__kbBlur = []; const a = document.querySelector("#q .ans"), ob = HTMLElement.prototype.blur;
    HTMLElement.prototype.blur = function () { if (this === a) window.__kbBlur.push(performance.now()); return ob.call(this); }; });
  const watchP = p.evaluate(() => new Promise(res => { const a = document.querySelector("#q .ans"); let t0 = 0, worst = { caret: true, blurs: 0, at: 0 }, frames = 0;
    addEventListener("resize", () => { if (!t0) t0 = performance.now(); }, { once: true });
    const tick = () => { if (!t0) return requestAnimationFrame(tick);
      const t = performance.now() - t0, caret = document.activeElement === a, blurs = (window.__kbBlur || []).length; frames++;
      if (!caret || blurs > worst.blurs) worst = { caret, blurs, at: Math.round(t) };
      if (t < 300) requestAnimationFrame(tick); else res({ ...worst, frames }); };
    requestAnimationFrame(tick); }));
  await p.setViewportSize({ width: 412, height: 860 });
  const t2 = await watchP;
  const ok46b = t2.caret && t2.blurs === 0;
  console.log(`${ok46b ? "ok  " : "FAIL"} E-TEST-46 text field untouched on viewport restore ${JSON.stringify(t2)}`);
  if (!ok46b) fail++;
} finally { await b.close(); srv.kill(); }
process.exit(fail ? 1 : 0);
