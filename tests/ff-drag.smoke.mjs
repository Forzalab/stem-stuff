// FF-DRAG smoke: dragging the desktop Cluck column handle (#sash, 1440x900, html.ui-v7 sugar) lagged on Firefox. Counters, no timing:
//   a  a drag writes <html> style / fires stem:layers once (the first move), not per move: later moves write only --r on <main>, once a frame
//   b  all engines: while the handle drags (html.mt-drag) the glass layers fade to flat and pause (top bar frost, card frost, ask lens/haze), and the card / column / ask-bar shadows pause
//   c  release: --r is back on <html> (an anchor), <main> has no inline --r, mt-drag gone, the glass and shadows back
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

await step(`desktop handle drag (${BROWSER}): one <html> write + one stem:layers, then --r on <main> per frame; all engines pause the glass while dragging; release restores`, async () => {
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
  const look = () => page.evaluate(() => {
    const cs = (s, p) => getComputedStyle(document.querySelector(s), p || null);
    const top = cs(".top", "::before"), qf = cs("#problem.qc7 > .qfrost"), copy = cs(".ask > .g-copy"), haze = cs(".ask > .g-haze");
    return {
      bf: [top.backdropFilter, qf.backdropFilter],             // the bar frost + card frost layers
      opacity: [top.opacity, qf.opacity, copy.opacity, haze.opacity],
      visibility: [top.visibility, qf.visibility, copy.visibility, haze.visibility],
      shadow: [cs("#problem.qc7").boxShadow, cs("#cluck").boxShadow, cs(".ask").boxShadow],   // the card, column and ask-bar shadows
      barBf: [cs(".top").backdropFilter, cs(".ask").backdropFilter],
    };
  });
  const glassAt = (op, vis) => page.waitForFunction(([op, vis]) => {
    const cs = (s, p) => getComputedStyle(document.querySelector(s), p || null);
    const a = [cs(".top", "::before"), cs("#problem.qc7 > .qfrost"), cs(".ask > .g-copy"), cs(".ask > .g-haze")];
    return a.every(c => c.visibility === vis && c.opacity === op);
  }, [op, vis], { timeout: 3000 });
  const w0 = await col(), look0 = await look();
  await page.evaluate(() => {
    const W = window.__fd = { style: 0, layers: 0 }, H = document.documentElement;
    new MutationObserver(ms => { for (const m of ms) if (m.attributeName === "style") W.style++; }).observe(H, { attributes: true });
    addEventListener("stem:layers", () => W.layers++);
  });
  const b = await page.locator("#sash").boundingBox();
  const x = b.x + b.width / 2, y = b.y + Math.min(200, b.height / 2);
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(x - 4 * i, y);   // left: the question column narrows (at rest it is at its widest anchor)
  await glassAt("0", "hidden");   // the 120 ms drag fade has landed: the glass layers are paused (opacity 0 + hidden)
  const mid = await page.evaluate(() => ({ drag: document.documentElement.classList.contains("mt-drag"), ...window.__fd, r: document.getElementById("main").style.getPropertyValue("--r") }));
  const w1 = await col(), look1 = await look();
  await page.mouse.up();
  await page.waitForFunction(() => !document.documentElement.classList.contains("mt-drag"), null, { timeout: 5000 });
  await glassAt("1", "visible");   // the 160 ms release fade is back
  await settled(page);
  const end = await page.evaluate(() => ({ r: getComputedStyle(document.documentElement).getPropertyValue("--r"), mainR: document.getElementById("main").style.getPropertyValue("--r") }));
  const look2 = await look();
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  ok(mid.drag, "html.mt-drag while the handle is down");
  ok(mid.style <= 2, `<html> style written ${mid.style}x during a 40-move drag (want <= 2: the first move only)`);
  ok(mid.layers <= 2, `stem:layers fired ${mid.layers}x during a 40-move drag (want <= 2)`);
  ok(+mid.r > 0 && +mid.r < 1, `<main> carries the drag's --r (got "${mid.r}")`);
  ok(w1 < w0 - 40, `the question column follows the handle (${w0} -> ${w1}px)`);
  ok(look0.bf.every(v => v !== "none"), "frost on at rest: " + JSON.stringify(look0.bf));
  ok(look0.opacity.every(v => v === "1") && look0.visibility.every(v => v === "visible"), "glass visible at rest: " + JSON.stringify(look0));
  ok(look0.shadow.every(v => v !== "none"), "shadows on at rest: " + JSON.stringify(look0.shadow));
  ok(look1.opacity.every(v => v === "0") && look1.visibility.every(v => v === "hidden"), "all engines pause the glass while dragging: " + JSON.stringify(look1));
  ok(look1.shadow.every(v => v === "none"), "shadows pause while dragging: " + JSON.stringify(look1.shadow));
  ok(look1.barBf.every(v => v === "none"), "bar backdrop-filters paused: " + JSON.stringify(look1.barBf));
  ok(end.mainR === "", `<main> inline --r removed at release (got "${end.mainR}")`);
  ok(end.r.trim() !== "" && Number.isFinite(+end.r), `--r back on <html> at release (got "${end.r}")`);
  ok(JSON.stringify(look2) === JSON.stringify(look0), "glass and shadows back after release: " + JSON.stringify(look2));
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 2).join(" | "));
  assert.deepEqual(bad, [], "counters:\n      " + bad.join("\n      "));
  await ctx.close();
});

await browser.close(); srv.kill();
console.log(fails ? `ff-drag: ${fails} FAIL` : "ff-drag: all ok");
process.exit(fails ? 1 : 0);
