// BRAINROT-DOCK-SCROLL smoke (Tony, approved; html.ui-v7, desktop + tablet only). The bento dock is a window 40% of the notes column tall; the one mosaic
// inside it wraps vertically (option 1, Nov 30: per-tile wrap, no copies): a wheel moves it, a tile that leaves the top comes back one block below, sideways
// motion is locked, and the 8 iframes never reload. Checks: at 1366x768 the dock is <= 40% of the column and Cluck's header + ask field are on screen; after
// more than a block of scroll the window has no gap, still 8 iframes and the same src; a horizontal wheel moves nothing; flag off keeps the old scroller.
// Own serve.py + a one-problem sugar bank; YouTube is a blank stub (no request leaves).
// usage: node tests/brainrot-torus.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: the wheel paints on rAF; wait for the frame, not 150 ms
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8885), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "brainrot-torus-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const Q = "PHYS_DA1";
writeFileSync(join(BANKS, "BANK_DSK.json"), JSON.stringify({ v: 20261022, problems: [{ code: Q, type: "num", answer: "3", body: [{ type: "text", md: "What is 1 + 2?" }], noob: { tier: 1 }, saccharine: { title: "Sum", tip: "Add.", key: "$1+2$\nAnswer: 3" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_DSK", STEM_FRONT_TITLE: "Exam", STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); } }
const b = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(vp, flag) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: "reduce" });   // reduce: the idle drift (brainrot.js DRIFT) rests, so tiles hold still between measuring and wheeling
  await c.route(/youtube|ytimg|googlevideo/, r => r.fulfill({ contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#234'></body>" }));
  await c.addInitScript(f => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); if (f) localStorage.setItem("stem-ui", "v7");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ } }, flag);
  const page = await c.newPage();
  await page.goto(BASE + "/#" + Q); await page.waitForSelector("#ans", { timeout: 10000 });
  await page.waitForSelector(flag ? "#rot.docked .vid" : "#rot.docked .duo", { timeout: 15000 });   // the dock builds on window idle; wait for its players, not 1.5 s
  await settled(page, "#rot");   // place() ran on its rAF: the tab / mosaic is at its final spot
  return { c, page };
}
const box = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; });
try {
  await step("v7 desktop 1366x768: the dock is <= 40% x --rot-dock-k of the notes column; Cluck's header and ask field are on screen", async () => {
    const { c, page } = await open({ width: 1366, height: 768 }, true);
    await page.waitForSelector("#rot.docked .vid");
    const shelf = await box(page, "#rot .shelf"), col = await box(page, "#work"), ask = await box(page, "#work .cl-ft .ask"), cl = await box(page, "#work .cl");
    const k = +await page.$eval("#rot", e => getComputedStyle(e).getPropertyValue("--rot-dock-k"));   // the dock's scale knob (app.css DOCK-SMALLER): window = 40% x k, floor 180 x k
    assert.ok(k > 0 && k < 1, `--rot-dock-k is a shrink factor: ${k}`);
    assert.ok(shelf.h <= 0.4 * k * col.h + 1, `dock ${shelf.h}px is more than 40% x ${k} of the column ${col.h}px`);
    assert.ok(shelf.h >= 180 * k - 1, `dock ${shelf.h}px under its ${180 * k}px floor`);
    assert.ok(cl.y >= shelf.b - 1, "the Cluck sheet starts under the dock");
    assert.ok(cl.y >= 0 && ask.y >= 0 && ask.b <= 768, `Cluck header and ask field on screen: sheet top ${cl.y}, ask ${ask.y}..${ask.b}`);
    assert.ok(await page.$eval("#work .cl-ft .ask", e => { const r = e.getBoundingClientRect(); const f = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!f && (f === e || e.contains(f)); }), "the ask field is not covered");
    await c.close();
  });
  await step("v7 desktop 1366x768: the window wraps vertically with no copies and no gap; more than a block of scroll keeps the 8 iframes and their src (no reload)", async () => {
    const { c, page } = await open({ width: 1366, height: 768 }, true);
    await page.waitForSelector("#rot.docked .vid");
    const g = await page.evaluate(() => {
      const s = document.querySelector("#rot .shelf").getBoundingClientRect(), d = document.querySelector("#rot .duo").getBoundingClientRect();
      return { H: d.height, cx: s.left + s.width / 2, cy: s.top + s.height / 2 };
    });
    assert.ok(g.H > 0, "the mosaic has a height");
    assert.equal(await page.$$eval("#rot .dupe", ds => ds.length), 0, "no torus copies (option 1)");
    assert.equal(await page.$$eval("#rot iframe", fs => fs.length), 8, "exactly 8 players, ever");
    const srcs = await page.$$eval("#rot iframe", fs => fs.map(f => f.getAttribute("src")));
    const ty = k => page.$eval(`#rot .vid[data-k="${k}"]`, v => { const t = getComputedStyle(v).transform; return t === "none" ? 0 : new DOMMatrix(t).m42; });
    const holes = () => page.evaluate(() => {
      const s = document.querySelector("#rot .shelf").getBoundingClientRect();
      const vs = [...document.querySelectorAll("#rot .duo .vid")].map(v => v.getBoundingClientRect());
      const hit = (x, y) => vs.some(v => x >= v.left - 4.5 && x <= v.right + 4.5 && y >= v.top - 4.5 && y <= v.bottom + 4.5);
      let n = 0;
      for (let y = s.top + 2; y < s.bottom - 2; y += 6) for (let x = s.left + 2; x < s.right - 2; x += 24) if (!hit(x, y)) n++;
      return n;
    });
    await page.mouse.move(g.cx, g.cy);
    await page.mouse.wheel(0, g.H + 100); await settled(page, "#rot");   // a whole block + 100: wy = 100 (inside the first row)
    assert.equal(await holes(), 0, "no gap in the window after a full-block wheel");
    assert.ok(Math.abs(await ty(0)) < 1.5, "the first tile is still below the window top (not wrapped at wy = 100)");
    await page.mouse.wheel(0, -(g.H + 200)); await settled(page, "#rot");   // back up past the top: wy = H - 100 (the seam near H)
    assert.equal(await holes(), 0, "no gap at the wrap seam (wy = H - 100)");
    assert.ok(Math.abs(await ty(0) - g.H) < 1.5, "the first tile left the top: it is translated down one block, same iframe");
    assert.equal(await page.evaluate(() => scrollY), 0, "the page did not scroll");
    assert.equal(await page.$$eval("#rot iframe", fs => fs.length), 8, "still 8 iframes after more than a block of scroll");
    assert.deepEqual(await page.$$eval("#rot iframe", fs => fs.map(f => f.getAttribute("src"))), srcs, "no iframe src changed (no reload)");
    await c.close();
  });
  await step("v7 desktop 1366x768: sideways motion is locked (a horizontal wheel moves nothing and the page does not scroll)", async () => {
    const { c, page } = await open({ width: 1366, height: 768 }, true);
    await page.waitForSelector("#rot.docked .vid");
    const left = () => page.$$eval("#rot .duo .vid", vs => vs.map(v => Math.round(v.getBoundingClientRect().left)));
    const before = await left();
    const s = await box(page, "#rot .shelf");
    await page.mouse.move(s.x + s.w / 2, s.y + s.h / 2);
    await page.mouse.wheel(s.w + 60, 0); await settled(page, "#rot");
    assert.deepEqual(await left(), before, "a horizontal wheel moved the mosaic");
    assert.equal(await page.evaluate(() => scrollY), 0, "the page did not scroll");
    await c.close();
  });
  await step("flag off, desktop 1366x768: no torus (no copies, no window); the dock is the old sideways scroller", async () => {
    const { c, page } = await open({ width: 1366, height: 768 }, false);
    await page.waitForSelector("#rot.docked .duo");
    const st = await page.evaluate(() => ({ dupes: document.querySelectorAll("#rot .dupe").length, world: getComputedStyle(document.querySelector("#rot .world")).display,
      ox: getComputedStyle(document.querySelector("#rot .duo")).overflowX, shelfH: document.querySelector("#rot .shelf").getBoundingClientRect().height }));
    assert.deepEqual([st.dupes, st.world, st.ox], [0, "contents", "auto"], JSON.stringify(st));
    await c.close();
  });
} finally { await b.close(); srv.kill(); }
if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log("ALL OK");
