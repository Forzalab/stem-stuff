// BRAINROT-DOCK-FIT smoke: the docked v7 brainrot window is ~40% x .62 of the notes column (app.css --rot-dock-h), ~162px at
// 1280x800. The bento must show a row of portrait tiles in that window (4 at 1280x800), not a slice of one full-width hero (the PR #796
// regression). Prints the visible-tile count; red before the fix (1), green after (>= 3). Own serve.py + a one-problem sugar bank;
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
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });   // reduce: the drift rests, the rows hold still
  await c.route(/youtube|ytimg|googlevideo/, r => r.fulfill({ contentType: "text/html", body: "<!doctype html><body style='margin:0;background:#234'></body>" }));
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-BANK_DSK", "1"); localStorage.setItem("stem-ui", "v7");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9"); } catch { /* */ } });
  const page = await c.newPage();
  await page.goto(BASE + "/#" + Q);
  await page.waitForSelector("#ans", { timeout: 20000 });
  await page.waitForFunction(() => document.querySelectorAll("#rot.docked .duo .vid").length === 8, null, { timeout: 20000 });
  await settled(page, "#rot");
  const m = await page.evaluate(() => {
    const s = document.querySelector("#rot .shelf").getBoundingClientRect();
    const vs = [...document.querySelectorAll("#rot.docked .duo .vid")].map(v => { const r = v.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
    const clip = v => Math.max(0, Math.min(v.b, s.bottom) - Math.max(v.y, s.top)) * Math.max(0, Math.min(v.r, s.right) - Math.max(v.x, s.left));
    const seen = vs.filter(v => clip(v) >= Math.min(v.w * v.h, 24 * v.w) && Math.min(v.r, s.right) - Math.max(v.x, s.left) > 24);   // a tile whose visible band is >= 24px tall and inside the window's width
    return { shelf: { y: s.top, h: s.height }, tiles: vs, seen: seen.length };
  });
  console.log(`dock window: ${Math.round(m.shelf.h)}px; tiles: ${m.tiles.map(t => Math.round(t.w) + "x" + Math.round(t.h)).join(" ")}; visible tiles: ${m.seen}`);
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "brainrot-dock-1280.png") });
  assert.ok(m.tiles.every(t => t.h / t.w > 1.55 && t.h / t.w < 1.95), "every tile is portrait ~9:16: " + m.tiles.map(t => +(t.h / t.w).toFixed(2)));
  assert.ok(m.seen >= 3, `at least 3 tiles show in the dock window: ${m.seen}`);
  await c.close();
} catch (e) { fails++; console.log("FAIL", e.message.slice(0, 700)); } finally { await b.close(); srv.kill(); }
if (fails) process.exit(1);
console.log("all ok");
