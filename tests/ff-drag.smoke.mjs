// FF-DRAG smoke: dragging the desktop Cluck column handle (#sash, 1440x900, html.ui-v7 sugar) lagged on Firefox. Counters, no timing:
//   a  a drag writes <html> style / fires stem:layers once (the first move), not per move: later moves write only --r on <main>, once a frame
//   b  Gecko only: while the handle drags (html.mt-drag) the backdrop-filters (top bar, card frost) and the card / column shadows pause; Chromium keeps them
//   c  release: --r is back on <html> (an anchor), <main> has no inline --r, mt-drag gone, the frost back
// node tests/ff-drag.smoke.mjs [port]      PW_BROWSER=firefox node tests/ff-drag.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BROWSER, launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8893", BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "ffdrag-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_FFD.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_FFD1", title: "FFD 1", type: "num", answer: "42", body: [{ type: "text", md: "How many students are in the lab? Say it as a number." }],
  saccharine: { title: "FFD 1", key: "Tick: 42" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });

await step(`desktop handle drag (${BROWSER}): one <html> write + one stem:layers, then --r on <main> per frame; Gecko pauses the frost while dragging; release restores`, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7#BANK_FFD`);
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_FFD1", null, { timeout: 8000 });
  await page.waitForFunction(() => document.documentElement.classList.contains("side") && !document.getElementById("sash").hidden && !!document.querySelector("#problem.qc7 > .qfrost"), null, { timeout: 8000 });
  await settled(page);
  const col = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("main")).gridTemplateColumns));
  const bf = () => page.evaluate(() => [...[".top", "#problem.qc7 > .qfrost"].map(s => getComputedStyle(document.querySelector(s)).backdropFilter),
    ...["#problem.qc7", "#cluck"].map(s => getComputedStyle(document.querySelector(s)).boxShadow)]);   // the card's frost + bar glass, the card + column shadows
  const w0 = await col(), bf0 = await bf();
  await page.evaluate(() => {
    const W = window.__fd = { style: 0, layers: 0 }, H = document.documentElement;
    new MutationObserver(ms => { for (const m of ms) if (m.attributeName === "style") W.style++; }).observe(H, { attributes: true });
    addEventListener("stem:layers", () => W.layers++);
  });
  const b = await page.locator("#sash").boundingBox();
  const x = b.x + b.width / 2, y = b.y + Math.min(200, b.height / 2);
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(x - 4 * i, y);   // left: the question column narrows (at rest it is at its widest anchor)
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the last move's frame has run
  const mid = await page.evaluate(() => ({ drag: document.documentElement.classList.contains("mt-drag"), ...window.__fd, r: document.getElementById("main").style.getPropertyValue("--r") }));
  const w1 = await col(), bf1 = await bf();
  await page.mouse.up();
  await page.waitForFunction(() => !document.documentElement.classList.contains("mt-drag"), null, { timeout: 5000 });
  await settled(page);
  const end = await page.evaluate(() => ({ r: getComputedStyle(document.documentElement).getPropertyValue("--r"), mainR: document.getElementById("main").style.getPropertyValue("--r") }));
  const bf2 = await bf();
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  ok(mid.drag, "html.mt-drag while the handle is down");
  ok(mid.style <= 2, `<html> style written ${mid.style}x during a 40-move drag (want <= 2: the first move only)`);
  ok(mid.layers <= 2, `stem:layers fired ${mid.layers}x during a 40-move drag (want <= 2)`);
  ok(+mid.r > 0 && +mid.r < 1, `<main> carries the drag's --r (got "${mid.r}")`);
  ok(w1 < w0 - 40, `the question column follows the handle (${w0} -> ${w1}px)`);
  ok(bf0.every(v => v !== "none"), "frost on at rest: " + JSON.stringify(bf0));
  if (BROWSER === "firefox") ok(bf1.every(v => v === "none"), "Gecko: the frost pauses while dragging: " + JSON.stringify(bf1));
  else ok(JSON.stringify(bf1) === JSON.stringify(bf0), "non-Gecko: the look is unchanged while dragging: " + JSON.stringify(bf1));
  ok(end.mainR === "", `<main> inline --r removed at release (got "${end.mainR}")`);
  ok(end.r.trim() !== "" && Number.isFinite(+end.r), `--r back on <html> at release (got "${end.r}")`);
  ok(JSON.stringify(bf2) === JSON.stringify(bf0), "frost back after release: " + JSON.stringify(bf2));
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 2).join(" | "));
  assert.deepEqual(bad, [], "counters:\n      " + bad.join("\n      "));
  await ctx.close();
});

await browser.close(); srv.kill();
console.log(fails ? `ff-drag: ${fails} FAIL` : "ff-drag: all ok");
process.exit(fails ? 1 : 0);
