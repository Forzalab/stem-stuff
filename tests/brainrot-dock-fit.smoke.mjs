// BRAINROT-DOCK-FIT smoke: the docked v7 brainrot window is 234px (DOCK-FIT, Dec 2: was ~162px at 1280x800). It shows the brick wall: 4 columns of
// 2 equal portrait 9:16 tiles, each column fixed so its seam sits at 130 / 55 / 180 / 95px from the dock top (not a slice of one full-width hero, the
// PR #796 regression). Prints the window height, the card radius, the seams and the visible-tile count. Own serve.py + a one-problem sugar bank;
// YouTube is a blank stub (no request leaves). usage: node tests/brainrot-dock-fit.smoke.mjs
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || await freePort()), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "brainrot-dock-fit-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const Q = "PHYS_DA1";
writeFileSync(join(BANKS, "BANK_DSK.json"), JSON.stringify({ v: 20261022, problems: [{ code: Q, type: "num", answer: "3", body: [{ type: "text", md: "What is 1 + 2?" }], noob: { tier: 1 }, saccharine: { title: "Sum", tip: "Add.", key: "$1+2$\nAnswer: 3" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_DSK", STEM_FRONT_TITLE: "Exam", STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

const b = await launchBrowser(pw, { args: ["--no-sandbox"] });
let fails = 0;
try {
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });   // reduce: the drift rests, the wall holds still
  await c.route(/youtube|ytimg|googlevideo/, r => r.fulfill({ contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#234'></body>" }));
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); localStorage.setItem("stem-ui", "v7");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ } });
  const page = await c.newPage();
  await page.goto(BASE + "/#" + Q);
  await page.waitForSelector("#ans", { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll("#rot.docked .duo .vid").length === 8, null, { timeout: 20000 });
  await settled(page, "#rot");
  const m = await page.evaluate(() => {
    const shelfEl = document.querySelector("#rot .shelf"), s = shelfEl.getBoundingClientRect(), cs = getComputedStyle(shelfEl);
    const probe = document.createElement("div"); probe.style.cssText = "position:absolute;visibility:hidden;border-radius:var(--r-card)"; document.body.append(probe);
    const cardR = getComputedStyle(probe).borderTopLeftRadius; probe.remove();
    const vs = [...document.querySelectorAll("#rot.docked .duo .vid")].map(v => { const r = v.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height, k: +v.dataset.k }; });
    const clip = v => Math.max(0, Math.min(v.b, s.bottom) - Math.max(v.y, s.top)) * Math.max(0, Math.min(v.r, s.right) - Math.max(v.x, s.left));
    const seen = vs.filter(v => clip(v) >= Math.min(v.w * v.h, 24 * v.w) && Math.min(v.r, s.right) - Math.max(v.x, s.left) > 24);   // a tile whose visible band is >= 24px tall and inside the window's width
    const cols = {};   // the wall's columns by x: their first seam = the gap's centre between the two tiles
    for (const v of vs) (cols[Math.round(v.x)] ||= []).push(v);
    const seams = Object.entries(cols).sort((a, b) => +a[0] - +b[0]).map(([, c]) => { c.sort((a, b) => a.y - b.y); return Math.round((c[0].b + c[1].y) / 2 - s.top); });
    const ask = document.querySelector("#work .cl-ft .ask"), ar = ask?.getBoundingClientRect();
    const askVisible = !!ar && ar.top >= 0 && ar.bottom <= innerHeight && document.elementFromPoint(ar.x + ar.width / 2, ar.y + ar.height / 2)?.closest?.(".ask") === ask;
    const tileR = getComputedStyle(document.querySelector("#rot.docked .duo .vid")).borderTopLeftRadius;
    const gap = parseFloat(getComputedStyle(document.querySelector("#rot.docked .duo")).gap) || 8;
    return { shelf: { y: s.top, h: s.height, w: s.width }, tiles: vs, gap, cols: Object.keys(cols).length, perCol: Object.values(cols).map(c => c.length), seams, seen: seen.length, radius: cs.borderTopLeftRadius, cardR, tileR,
      overflow: cs.overflow, mask: cs.maskImage || cs.webkitMaskImage, fade: [getComputedStyle(shelfEl, "::before").backgroundImage, getComputedStyle(shelfEl, "::after").backgroundImage], askVisible };
  });
  console.log(`dock window: ${Math.round(m.shelf.h)}px; cols: ${m.cols}; tiles: ${m.tiles.map(t => Math.round(t.w) + "x" + Math.round(t.h)).join(" ")}; visible tiles: ${m.seen}`);
  console.log(`seams (L->R): ${m.seams.join(" / ")}px; container radius: ${m.radius} (--r-card ${m.cardR}); tile radius: ${m.tileR}; overflow: ${m.overflow}; mask top 4px: ${/\b4px\b/.test(m.mask)}, bottom 12px: ${/12px/.test(m.mask)}`);
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "brainrot-dock-1280.png") });
  assert.ok(Math.abs(m.shelf.h - 234) < 1, `the dock window is 234px: ${m.shelf.h}`);
  assert.equal(m.cols, 4, "4 brick-wall columns: " + m.cols);
  assert.deepEqual(m.perCol, [2, 2, 2, 2], "each column is a stack of 2 tiles: " + m.perCol);
  const colW = (m.shelf.w - 3 * m.gap) / 4;   // DESK-CLAMP (#802) sets the column width
  const tileH = Math.max(Math.round(colW * 16 / 9 / 4) * 4, Math.ceil((m.shelf.h - m.gap) / 4) * 4);   // 9:16, but never shorter than the window less one mortar gap (the 2-tile wrap must not gap)
  assert.ok(m.tiles.every(t => Math.abs(t.w - colW) < 1 && Math.abs(t.h - tileH) < 1), `tiles are ${Math.round(colW)}x${tileH} at 1280: ` + m.tiles.map(t => Math.round(t.w) + "x" + Math.round(t.h)));
  assert.ok(tileH < m.shelf.h, `a whole tile fits the 234px window (${tileH} < ${m.shelf.h})`);
  assert.ok(m.tiles.every(t => t.h / t.w > 1.55 && t.h / t.w < 2.7), "every tile is portrait (9:16 or taller when the window needs it): " + m.tiles.map(t => +(t.h / t.w).toFixed(2)));
  assert.ok(m.seams.length === 4 && m.seams.every((y, i) => Math.abs(y - [130, 55, 180, 95][i]) <= 1), "the seams sit at 130 / 55 / 180 / 95: " + m.seams);
  assert.ok(m.seen >= 3, `at least 3 tiles show in the dock window: ${m.seen}`);
  assert.equal(m.radius, m.cardR, "the container takes the site card radius token");
  assert.equal(m.tileR, "12px", "the tiles take a 12px radius: " + m.tileR);
  assert.ok(m.overflow === "hidden" || m.overflow === "clip", "the container clips its tiles: " + m.overflow);
  assert.ok(/\b4px\b/.test(m.mask) && /12px/.test(m.mask), "the container's mask fades the top over 4px (TQ-8508D1) and the bottom over 12px: " + m.mask);
  assert.deepEqual(m.fade, ["none", "none"], "no overlay pseudo-element fade over the tiles: " + m.fade);
  console.log(`Cluck input fully visible at 1280x800: ${m.askVisible}`);
  await c.close();
} catch (e) { fails++; console.log("FAIL", e.message.slice(0, 700)); } finally { await b.close(); srv.kill(); }
if (fails) process.exit(1);
console.log("all ok");
