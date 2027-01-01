// BRAINROT-B smoke (Tony, Nov 14: "go with bento style, the O one with the expand-jut-out button on mobile as video bkg"; phones showed it until ICK5-NOROT (Nov 18: width < 900px = none)):
// html.ui-v7 only. Phone 390x844: a stashed 44x96 tab on the edge whose background is the live first player (clipped), tap = two 84x148 players with - / x
// ABOVE them; desktop: BRICK-WALL, 4 columns of 2 equal portrait 9:16 tiles (seams 130/55/180/95), a tap trades a tile with the first cell; no borders on any of it.
// Flag off: a phone still gets none (the Oct 17 rule). Own serve.py + a one-problem sugar bank; YouTube is a blank stub (no request leaves).
// usage: node tests/brainrot-b.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: the dock builds on window idle; wait for its players, not 1.5 s
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8884), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "brainrot-b-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const Q = "PHYS_DA1";
writeFileSync(join(BANKS, "BANK_DSK.json"), JSON.stringify({ v: 20261022, problems: [{ code: Q, type: "num", answer: "3", body: [{ type: "text", md: "What is 1 + 2?" }], noob: { tier: 1 }, saccharine: { title: "Sum", tip: "Add.", key: "$1+2$\nAnswer: 3" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_DSK", STEM_FRONT_TITLE: "Exam", STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); } }
const b = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(vp, flag, extra = {}) {
  const c = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: "reduce", ...extra });   // reduce: the idle drift (brainrot.js DRIFT) rests, so the mosaic measures from its rest position
  await c.route(/youtube|ytimg|googlevideo/, r => r.fulfill({ contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#234'></body>" }));
  await c.addInitScript(f => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); localStorage.setItem("stem-ui", f ? "v7" : "off");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ } }, flag);
  const page = await c.newPage();
  await page.goto(BASE + "/#" + Q); await page.waitForSelector("#ans", { timeout: 10000 });
  if (flag && vp.width >= 900) await page.waitForFunction(() => document.querySelectorAll("#rot iframe").length >= 2, null, { timeout: 8000 });   // the dock's players build on window idle (requestIdleCallback); a phone now gets none, so judge it after the idle pass
  else await page.evaluate(() => new Promise(r => (window.requestIdleCallback || (f => setTimeout(f, 0)))(r, { timeout: 3000 })));   // flag off / phone: judge "nothing" after the page's own idle pass (bounded)
  await settled(page);   // sync() put the tab on a rAF
  return { c, page };
}
const rect = (page, sel) => page.$$eval(sel, es => es.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom, r: r.right }; }));
try {
  await step("v7 phone 390: no brainrot at all (ICK5-NOROT, Tony Nov 18: phone = width < 900) - no shown #rot, no .rtab expand handle, no player", async () => {
    const { c, page } = await open({ width: 390, height: 844 }, true, { hasTouch: true, isMobile: true });
    const st = await page.evaluate(() => ({ shown: !!document.querySelector("#rot:not([hidden])"),
      tab: [...document.querySelectorAll("#rot .rtab")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length,
      frames: document.querySelectorAll("iframe").length }));
    assert.deepEqual(st, { shown: false, tab: 0, frames: 0 }, "brainrot on a phone: " + JSON.stringify(st));
    await c.close();
  });
  for (const [W, H] of [[1366, 768], [1920, 1080]]) await step(`v7 desktop ${W}x${H} (BRICK-WALL): 4 columns of 2 same-size portrait 9:16 tiles, first seams 130 / 55 / 180 / 95, a 234px window, no holes; Cluck sheet still shows header + ask without page scroll; a tap trades a tile with the first cell`, async () => {
    const { c, page } = await open({ width: W, height: H }, true);
    await page.waitForSelector("#rot.docked .vid");
    const duo = (await rect(page, "#rot .duo"))[0], col = (await rect(page, "#work"))[0];
    const vs = await rect(page, "#rot .duo:not(.dupe) .vid");
    assert.equal(vs.length, 8, "8 tiles (one per category)");
    assert.ok(Math.abs(duo.w - col.w) <= 1 && Math.abs(duo.x - col.x) <= 1, `the wall fills the notes column: ${JSON.stringify([duo.x, duo.w, col.x, col.w])}`);
    const win = (await rect(page, "#rot .shelf"))[0];
    assert.ok(Math.abs(win.h - 234) < 1, `the dock window is 234px: ${win.h}`);
    assert.equal(new Set(vs.map(v => Math.round(v.w))).size, 1, "one tile width: " + JSON.stringify(vs.map(v => Math.round(v.w))));
    assert.equal(new Set(vs.map(v => Math.round(v.h))).size, 1, "one tile height: " + JSON.stringify(vs.map(v => Math.round(v.h))));
    assert.ok(vs.every(v => { const q = v.h / v.w; return q > 1.55 && q < 2.7; }), "every tile is portrait (9:16 or taller when the 234px window needs it): " + JSON.stringify(vs.map(v => +(v.h / v.w).toFixed(3))));
    const cols = {};
    for (const v of vs) (cols[Math.round(v.x)] ||= []).push(v);
    assert.equal(Object.keys(cols).length, 4, "4 brick-wall columns: " + Object.keys(cols).length);
    const seams = Object.entries(cols).sort((a, b) => +a[0] - +b[0]).map(([, cc]) => { cc.sort((a, b) => a.y - b.y);
      assert.equal(cc.length, 2, "2 tiles per column"); assert.ok(Math.abs(cc[0].b + 8 - cc[1].y) <= 1, "the column's tiles sit one gap apart"); return Math.round((cc[0].b + cc[1].y) / 2 - win.y); });
    const pitch = vs[0].h + 8, want = [130, 55, 180, 95].map(y => { while (y > vs[0].h + 4) y -= pitch; return Math.round(y); });   // the same formula's remainder when a short window puts a seam past the first tile
    assert.deepEqual(seams, want, "the columns' first seams: " + seams + " (want " + want + ")");
    /* no holes in the window: every 4px sample point lies in a tile (a tile grown by half the 8px gap) */
    const hit = (x, y) => vs.filter(v => x >= v.x - 4.5 && x <= v.r + 4.5 && y >= v.y - 4.5 && y <= v.b + 4.5).length;
    for (let y = win.y + 2; y < win.b; y += 4) for (let x = win.x + 2; x < win.r; x += 4) assert.ok(hit(x, y) >= 1, `a hole in the wall at ${Math.round(x)},${Math.round(y)}`);
    const box = await page.$eval("#rot .shelf", e => { const s = getComputedStyle(e); return { r: parseFloat(s.borderTopLeftRadius), o: s.overflow, m: s.maskImage || s.webkitMaskImage }; });
    assert.ok(box.r > 0, "the container is rounded: " + box.r);
    assert.ok(box.o === "hidden" || box.o === "clip", "the container clips its tiles: " + box.o);
    assert.match(box.m, /4px/, "the container's mask fades the top over just 4px so it does not eat tile tops (TQ-8508D1): " + box.m);
    assert.match(box.m, /12px/, "the container's mask still fades the bottom over 12px: " + box.m);
    /* the sheet (open from load) keeps its header and the ask field in the window; the page does not scroll */
    const sh = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, cl: document.querySelector("#work .cl").getBoundingClientRect().top, ask: document.querySelector("#work .cl-ft .ask").getBoundingClientRect().bottom }));
    const gap = await page.evaluate(() => ({ main: document.querySelector("#main").getBoundingClientRect().top, work: document.querySelector("#work").getBoundingClientRect(), dock: document.querySelector("#rot .shelf").getBoundingClientRect().height, z: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 }));
    assert.ok(gap.main <= 80 * gap.z && gap.work.top <= 104 * gap.z, "TOP-GAP: no empty band under the top bar (the idle HUD takes no room): " + JSON.stringify([gap.main, gap.work.top]));
    assert.ok(sh.sh <= sh.ih && sh.ask <= sh.ih && sh.cl < sh.ask - 100, "Cluck's sheet fits: " + JSON.stringify(sh));
    const frames = await page.$$eval("#rot iframe", es => es.map(e => e.src));
    const big = () => page.$$eval("#rot .duo:not(.dupe) .vid", es => es.findIndex(e => e.classList.contains("hero")));
    /* tile k=5 (column 2, row 2): wheel it into the window first (so the drift cannot move the tap target mid-click), then read the
       pre-tap cells after that wheel: the swap keeps mv.y, so the tapped tile must land exactly on the tile 0 cell we just measured */
    const seen = () => page.evaluate(() => { const s = document.querySelector("#rot .shelf").getBoundingClientRect(); const vs = [...document.querySelectorAll("#rot .vid[data-k='5']")];
      const i = vs.findIndex(v => { const r = v.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; return cx > s.left + 4 && cx < s.right - 4 && cy > s.top + 20 && cy < s.bottom - 20; }); vs.forEach(v => v.removeAttribute("data-tap")); if (i >= 0) vs[i].setAttribute("data-tap", "1"); return i; });
    const sb = (await rect(page, "#rot .shelf"))[0]; await page.mouse.move(sb.x + sb.w / 2, sb.y + sb.h / 2);
    for (let i = 0; i < 40 && await seen() < 0; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(40); }   // keep: wheel step pacing
    assert.ok(await seen() >= 0, "tile k=5 shows in the window");
    const pre = await page.$$eval("#rot .duo:not(.dupe) .vid", es => es.map(e => { const r = e.getBoundingClientRect(); return { k: +e.dataset.k, x: r.x, y: r.y, w: r.width, h: r.height }; }));
    const before = pre.find(v => v.k === 5), first = pre.find(v => v.k === 0);
    await page.click("#rot .vid[data-tap]");
    await page.waitForFunction(() => document.querySelector("#rot .vid.hero")?.dataset.k === "5", null, { timeout: 5000 }).catch(() => {});
    await settled(page, "#rot");
    assert.equal(await big(), 5, "the tapped one is in the first cell now");
    assert.deepEqual(await page.$$eval("#rot .vid.hero", es => [...new Set(es.map(e => e.dataset.k))]), ["5"], "the first-cell marker is on the tapped tile");
    const after = await rect(page, "#rot .duo:not(.dupe) .vid");
    assert.ok(Math.abs(after[5].w - first.w) <= 1 && Math.abs(after[5].h - first.h) <= 1 && Math.abs(after[5].x - first.x) <= 1 && Math.abs(after[5].y - first.y) <= 1, "it took the first cell");
    assert.ok(Math.abs(after[0].w - before.w) <= 1 && Math.abs(after[0].h - before.h) <= 1 && Math.abs(after[0].x - before.x) <= 1 && Math.abs(after[0].y - before.y) <= 1, "and the old first tile took its cell");
    const now = await page.$$eval("#rot iframe", es => es.map(e => e.src));   // the wheel may load more tiles (lazy, by design); none that had a player may change or reload
    assert.deepEqual(frames.map((f, i) => f && f !== "about:blank" && f !== BASE + "/" ? now[i] : f), frames, "no loaded iframe reloaded");
    await c.close();
  });
  await step("flag off, phone 390: still no brainrot at all (the Oct 17 rule stays)", async () => {
    const { c, page } = await open({ width: 390, height: 844 }, false);
    assert.deepEqual(await page.evaluate(() => [!!document.querySelector("#rot:not([hidden])"), document.querySelectorAll("iframe").length]), [false, 0]);
    await c.close();
  });
} finally { await b.close(); srv.kill(); }
if (fails) { console.log(`${fails} FAILED`); process.exit(1); }
console.log("ALL OK");
