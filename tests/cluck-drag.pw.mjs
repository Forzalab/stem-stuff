// Cluck's phone drag at 390x844. A prepared stand-in moves while the live sheet keeps its
// dock layout. The up, grab-tap and small down paths still settle at the expected snap point.
// Own serve.py + a stub OpenRouter, like cluck-more.
//   node tests/cluck-drag.pw.mjs <port> [shots dir]
import { BROWSER, launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled as animSettled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not on time (the local `settled` below waits for the sheet's state)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8880", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "cdrag-")), banks = join(tmp, "banks"), SHOTS = process.argv[3] || tmp;
mkdirSync(banks); mkdirSync(SHOTS, { recursive: true });
const txt = md => [{ type: "text", md }];
const PROBS = [1, 2].map(n => ({ code: `CALC1_CDR${n}`, title: `Drag ${n}`, type: "mc", shuffle: false, body: txt(`A car rounds a flat curve (${n}). Pick one.`), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: `Drag ${n}`, key: "Tick: a", slip: { b: "Two is not one." } } }));
writeFileSync(join(banks, "BANK_CDRAG.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const REPLY = ["POOF! A wish is a wish.\n", "Tick: a. Egg-cellent."];
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  if (!JSON.parse(body).stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  let i = 0;
  const t = setInterval(() => {
    if (i < REPLY.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: REPLY[i++] } }] })}\n\n`);
    else { res.end("data: [DONE]\n\n"); clearInterval(t); }
  }, 60);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-30", STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"),   // a pre-sunset date: the v:1 fixture bank loads (serve.py bank_notice)
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
const VP = { width: 390, height: 844 };

/* a wrong pick streams Cluck's reply; the idle duck's tap opens the phone sheet on it (as cluck-more) */
async function openSheet({ vp = VP, sheet = "" } = {}) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, ...(BROWSER !== "firefox" && { isMobile: true }), serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/" + (sheet ? `?sheet=${sheet}` : "") + "#BANK_CDRAG");
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click('.opt[data-id="b"]'); await page.click('.ch[data-id="b"] .send');
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 });
  await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });
  await page.evaluate(() => window.stemIdleTap());
  await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 4000 });
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "peek", null, { timeout: 4000 });   // the rise has settled
  await animSettled(page, "#cluck");
  if (!sheet) await page.waitForFunction(() => document.querySelector(".cl-standin")?.style.height, null, { timeout: 3000 });   // live variants have no raster stand-in
  return page;
}
/* the sheet's numbers at rest or during a drag */
const geo = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), r = el.getBoundingClientRect(), f = el.querySelector(".cl-ft").getBoundingClientRect();
  const still = document.querySelector(".cl-standin"), sr = still.getBoundingClientRect();
  return { stillTop: sr.top, stillBottom: sr.bottom, stillTransform: still.style.transform,
    top: Math.round(r.top * 10) / 10, clTop: el.style.getPropertyValue("--cl-top"), state: el.dataset.state || "", ftBottom: Math.round(f.bottom * 10) / 10, innerH: innerHeight };
});
/* every write to the sheet's style attribute, with the --cl-top it held before (MutationObserver oldValue) */
const watchTop = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), re = /--cl-top:\s*([^;]+)/; window.__ct = [];
  const seen = s => { const m = re.exec(s || ""); return m ? m[1].trim() : ""; };
  new MutationObserver(recs => { for (const r of recs) window.__ct.push(seen(r.oldValue)); }).observe(el, { attributes: true, attributeOldValue: true, attributeFilter: ["style"] });
});
/* a mouse drag from the header (dy < 0 = up), in steps; the mid-drag reads run before the release */
async function drag(page, dy) {
  const b = await page.locator("#cluck .cl-bar").boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x, Math.max(5, y + dy / 2), { steps: 6 }); await page.mouse.move(x, Math.max(5, y + dy), { steps: 12 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the drag's transform is painted
  const notch = await page.evaluate(() => {
    const n = document.querySelector('.cl-standin-notch'), s = document.querySelector('.cl-standin');
    const ns = getComputedStyle(n), ss = getComputedStyle(s);
    return { transform: n.style.transform, opacity: ns.opacity, top: n.getBoundingClientRect().top,
      standinTop: s.getBoundingClientRect().top, paddingTop: ss.paddingTop, borderTop: ss.borderTopWidth };
  });
  assert.match(notch.transform, /^translateY\(/, 'notch moves without scaling: ' + JSON.stringify({ notch, errors: page.errs }));
  assert.equal(notch.opacity, '0.7', 'notch is visible during drag');
  assert.ok(Math.abs(notch.top - notch.standinTop - 12) < 1, 'notch follows the stand-in top');
  assert.equal(notch.paddingTop, '0px', 'stand-in has no top strip');
  assert.equal(notch.borderTop, '1px', 'stand-in keeps the sheet rim');
  const during = await geo(page);
  const n = await page.evaluate(() => window.__ct.length);
  await page.evaluate(() => {
    document.addEventListener("pointerup", () => queueMicrotask(() => {
      const el = document.getElementById("cluck"), dim = document.querySelector(".cl-dim");
      window.__release = { top: document.querySelector(".cl-standin").getBoundingClientRect().top,
        peek: parseFloat(el.style.getPropertyValue("--cl-top")), rr: parseFloat(el.style.getPropertyValue("--rr")),
        pp: parseFloat(el.style.getPropertyValue("--pp")), da: parseFloat(dim.style.getPropertyValue("--da")) };
    }), { once: true });
  });
  await page.mouse.up();
  const release = await page.evaluate(() => window.__release);
  const ctDuring = await page.evaluate(n => window.__ct.slice(0, n), n);
  return { during, ctDuring, release };
}
const settled = page => page.waitForFunction(() => { const s = document.getElementById("cluck").dataset.state; return s === "full" || s === "peek"; }, null, { timeout: 4000 });

await step("drag up: the raster grows from the bottom, the live sheet holds still, and release ends at full", async () => {
  const page = await openSheet();
  const before = await geo(page);
  assert.equal(before.state, "peek", "docked at rest: " + JSON.stringify(before));
  await watchTop(page);
  const { ctDuring, during } = await drag(page, -420);
  assert.deepEqual(ctDuring, [], "the drag leaves the live sheet style alone");
  assert.equal(during.top, before.top, "the live sheet kept its dock geometry");
  assert.equal(during.ftBottom, before.ftBottom, "the live footer kept its dock geometry");
  assert.ok(during.stillBottom < during.innerH, "the unscaled raster moves up with the sheet");
  assert.ok(during.stillTop < before.top - 100, "the raster grew up mid-drag");
  assert.match(during.stillTransform, /^translateY\(/);
  const matrix = await page.locator(".cl-standin").evaluate(el => new DOMMatrix(getComputedStyle(el).transform).toString());
  assert.match(matrix, /^matrix\(1, 0, 0, 1,/);
  const pixel = await page.locator(".cl-standin").evaluate(el => Array.from(el.getContext("2d").getImageData(1, 1, 1, 1).data));
  assert.ok(pixel[3] === 255 && pixel[0] > pixel[2], "raster is opaque and warm: " + pixel);
  await settled(page);
  const after = await geo(page);
  console.log("     up-release:", JSON.stringify({ dockTop: before.top, endTop: after.top, clTop: after.clTop, state: after.state }));
  assert.equal(after.state, "full", "released up: full");
  assert.equal(after.top, 0, "full: the sheet's top edge is 0");
  assert.equal(after.clTop, "0px", "--cl-top set at settle: " + after.clTop);
  assert.ok(Math.abs(after.ftBottom - after.innerH) < 1.5, "the footer sits on the bottom at full: " + JSON.stringify(after));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.screenshot({ path: join(SHOTS, "drag-up-full-390.png") });
  await page.context().close();
});

await step("release applies the drag progress to the live sheet before settling", async () => {
  const page = await openSheet();
  await watchTop(page);
  const { release } = await drag(page, -100);
  const progress = Math.min(1, Math.max(0, 1 - release.top / release.peek));
  assert.ok(progress > 0.05 && progress < 0.95, "release is between snap points: " + JSON.stringify(release));
  assert.ok(Math.abs(release.pp - progress) < 0.01, "progress follows release position: " + JSON.stringify(release));
  assert.ok(Math.abs(release.rr - 30 * (1 - progress)) < 0.3, "radius follows release position: " + JSON.stringify(release));
  assert.ok(Math.abs(release.da - (0.8 + 0.16 * progress)) < 0.01, "dim follows release position: " + JSON.stringify(release));
  await settled(page);
  const after = await page.evaluate(() => ({ flat: document.getElementById("cluck").classList.contains("cl-flat"),
    pp: parseFloat(document.getElementById("cluck").style.getPropertyValue("--pp")),
    rr: parseFloat(document.getElementById("cluck").style.getPropertyValue("--rr")),
    da: parseFloat(document.querySelector(".cl-dim").style.getPropertyValue("--da")) }));
  assert.equal(after.flat, false, "glass returns after the crossfade");
  assert.ok((after.pp === 0 && after.rr === 30 && after.da === 0.8) || (after.pp === 1 && after.rr === 0 && after.da === 0.96), "settle applies snap appearance: " + JSON.stringify(after));
  await page.context().close();
});

await step("UIP6: a tap on the grab (no momentum) springs back to the dock with no overshoot (critical damping)", async () => {
  const page = await openSheet();
  const dock = (await geo(page)).top;
  await page.click("#cluck .cl-grab"); await settled(page);
  assert.equal((await geo(page)).state, "full", "tap: full");
  await page.evaluate(() => { window.__tops = []; const el = document.getElementById("cluck"); (function f() { window.__tops.push(el.getBoundingClientRect().top); if (window.__tops.length < 120) requestAnimationFrame(f); })(); });
  await page.click("#cluck .cl-grab"); await settled(page); await page.waitForFunction(() => window.__tops.length >= 120, null, { timeout: 8000 });   // the whole rAF trace of the spring back
  const max = Math.max(...await page.evaluate(() => window.__tops));
  console.log("     tap-back:", JSON.stringify({ dock, max }));
  assert.equal((await geo(page)).state, "peek", "second tap: peek");
  assert.ok(max <= dock + 0.05, `no overshoot past the dock: max top ${max} vs dock ${dock}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("a small pull down, then release: --cl-top holds, the sheet ends at the same docked top as before the drag", async () => {
  const page = await openSheet();
  const before = await geo(page);
  await watchTop(page);
  const { ctDuring } = await drag(page, 30);
  assert.deepEqual(ctDuring.filter(v => v !== before.clTop), [], "--cl-top unchanged during the pull down: " + JSON.stringify([...new Set(ctDuring)]));
  await settled(page);
  const after = await geo(page);
  console.log("     down-release:", JSON.stringify({ dockTop: before.top, endTop: after.top, clTop: after.clTop, state: after.state }));
  assert.equal(after.state, "peek", "released back: docked");
  assert.equal(after.top, before.top, "ends at the same top as before the drag");
  assert.equal(after.clTop, before.clTop, "the same --cl-top as before");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("SLICE H: live sheet height follows the viewport at rest and after a resize dropped mid-drag", async () => {
  const liveGeo = page => page.evaluate(() => {
    const el = document.getElementById("cluck"), r = el.getBoundingClientRect(), f = el.querySelector(".cl-ft").getBoundingClientRect(), sk = getComputedStyle(el, "::after");
    return { clH: parseFloat(el.style.getPropertyValue("--cl-h")) || 0, h: Math.round(r.height * 10) / 10, ftBottom: Math.round(f.bottom * 10) / 10, innerH: innerHeight,
      state: el.dataset.state || "", overflow: getComputedStyle(el).overflow, sheetBg: getComputedStyle(el).backgroundColor,
      skirt: { content: sk.content, top: sk.top, height: sk.height, bg: sk.backgroundColor, pe: sk.pointerEvents } };
  });
  /* a) resting resize: shrink 852 -> 500 (keyboard-ish); the frozen height and the pinned footer follow */
  let page = await openSheet({ vp: { width: 393, height: 852 }, sheet: "v2" });
  assert.equal((await liveGeo(page)).clH, 852, "opens at the viewport height: " + JSON.stringify(await liveGeo(page)));
  await page.setViewportSize({ width: 393, height: 500 });
  await page.waitForFunction(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) === 500, null, { timeout: 4000 });
  const rest = await liveGeo(page);
  console.log("     rest-shrink:", JSON.stringify(rest));
  assert.equal(rest.clH, 500, "resting resize refits --cl-h");
  assert.ok(Math.abs(rest.h - 500) < 1, "box height (rect.bottom minus its transform) is the viewport height at rest");
  assert.ok(Math.abs(rest.ftBottom - 500) < 1.5, "the pinned footer sits on the shrunken viewport bottom: " + JSON.stringify(rest));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
  /* b) dropped resize: grow 500 -> 852 while the sheet is dragging (not resting); the fit must land at the next rest, never be dropped */
  page = await openSheet({ vp: { width: 393, height: 500 }, sheet: "v2" });
  assert.equal((await liveGeo(page)).clH, 500, "opens at the small viewport height");
  const b = await page.locator("#cluck .cl-bar").boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
  await page.mouse.move(bx, by); await page.mouse.down();
  await page.mouse.move(bx, Math.max(5, by - 70), { steps: 10 });
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "dragging", null, { timeout: 4000 });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForFunction(() => innerHeight === 852, null, { timeout: 4000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the resize has been dispatched (and dropped) by now
  await page.mouse.up();
  await settled(page);
  const dropped = await liveGeo(page);
  console.log("     dropped-resize:", JSON.stringify(dropped));
  assert.equal(dropped.clH, 852, "a resize dropped mid-drag is applied at the next rest, not lost: " + JSON.stringify(dropped));
  assert.ok(Math.abs(dropped.h - 852) < 1, "box height follows the restored viewport: " + JSON.stringify(dropped));
  assert.ok(Math.abs(dropped.ftBottom - 852) < 1.5, "the pinned footer sits on the restored viewport bottom");
  /* the skirt: a sheet-coloured ::after below the box, so a stale height never shows the page (and .cl-live must not clip it) */
  assert.equal(dropped.overflow, "visible", ".cl-live lets the skirt paint below the box (overflow:hidden would clip it)");
  assert.notEqual(dropped.skirt.content, "none", "the live sheet has a skirt pseudo");
  assert.ok(dropped.skirt.top === "100%" || Math.abs(parseFloat(dropped.skirt.top) - 852) < 1.5, "the skirt starts at the box bottom (padding box: the 1px rim): " + JSON.stringify(dropped.skirt));
  assert.ok(parseFloat(dropped.skirt.height) > 400, "the skirt reaches a full viewport down: " + JSON.stringify(dropped.skirt));
  assert.equal(dropped.skirt.bg, dropped.sheetBg, "the skirt paints in the sheet's own background");
  assert.equal(dropped.skirt.pe, "none", "the skirt takes no taps");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill(); stub.close();
console.log(failures ? `${failures} FAIL` : "all ok", "· shots:", SHOTS);
process.exit(failures ? 1 : 0);
