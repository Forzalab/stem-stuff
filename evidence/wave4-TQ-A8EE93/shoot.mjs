// TQ-A8EE93 evidence: clean local build + ?ui=v7, assert html.ui-v7 + #pbTile, #BANK_P4X (P4X_H29) step 2
// one-digit answer chip ("4"): measure .rp-chip boxes and save before/after PNGs at 390x844 and 768x1024.
// BANK_P4X is copied from --bank into a temp STEM_BANKS dir and deleted at exit (never committed).
// Usage: node shoot.mjs --root <repo> --bank <BANK_P4X.json> --label before|after --sha <sha> --port <port> --outdir <dir> --metrics <json>
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
const require = createRequire(import.meta.url);
const pw = require("playwright");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = arg("root"), BANK = arg("bank"), LABEL = arg("label"), SHA = arg("sha"), PORT = +(arg("port") || 8941), OUTDIR = arg("outdir"), METRICS = arg("metrics");
assert.ok(ROOT && BANK && LABEL && SHA && OUTDIR && METRICS, "args: --root --bank --label --sha --port --outdir --metrics");
const BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "ev-a8ee93-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS); copyFileSync(BANK, join(BANKS, "BANK_P4X.json"));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: "2026-12-05", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
const up = async () => { for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + "/")).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); } throw new Error("serve.py did not start " + BASE); };
await up();
const browser = await pw.chromium.launch({ args: ["--no-sandbox"] });
mkdirSync(OUTDIR, { recursive: true });
async function run(width, height) {
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "reduce" });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-key-moved-1", "1");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const p = await c.newPage();
  await p.goto(BASE + "/?ui=v7#BANK_P4X");
  await p.waitForFunction(() => /^P4X_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 });
  await p.evaluate(() => { location.hash = "P4X_H29"; });
  await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "P4X_H29", null, { timeout: 8000 });
  await p.evaluate(() => (document.fonts && document.fonts.ready) || true);
  await p.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-chip', { timeout: 10000 });
  // step 1: sheet pick PROC_ISOTH (Isothermal line); step 2 becomes active with the one-digit "4" chip
  await p.click('#q section.wl .rp-step[data-state="active"] .rp-chip[data-v="PROC_ISOTH"]');
  await p.waitForSelector('#q section.wl .rp-step[data-id="ratio"][data-state="active"] .rp-chip', { timeout: 8000 });
  await p.waitForFunction(() => { const e = document.querySelector('#q section.wl'); return !!e && e.getAnimations({ subtree: true }).every(a => a.playState !== "running"); }, null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(250);
  const m = await p.evaluate(() => {
    const chips = [...document.querySelectorAll("#q section.wl .rp-chip")].filter(c => c.getClientRects().length && getComputedStyle(c).visibility === "visible" && !c.closest(".rp-mask, .rp-step[data-state='future'], .rp-locked, .rp-ghost")).map(c => {
      const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
      return { v: c.dataset.v || null, text: c.textContent.trim().slice(0, 40), w: +r.width.toFixed(2), h: +r.height.toFixed(2), x: +r.x.toFixed(1), y: +r.y.toFixed(1), fs: cs.fontSize, padL: cs.paddingLeft, padR: cs.paddingRight };
    });
    const ratioChips = [...document.querySelectorAll('#q section.wl .rp-step[data-id="ratio"] .rp-chip')].map(c => { const r = c.getBoundingClientRect(); return { v: c.dataset.v, text: c.textContent.trim(), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; });
    return { url: location.href, uiV7: document.documentElement.classList.contains("ui-v7"), pbTile: !!document.querySelector("#pbTile"), pcode: document.querySelector("#pcode")?.textContent,
      step: document.querySelector('#q section.wl .rp-step[data-state="active"]')?.dataset.id, ratioChips, chips };
  });
  assert.equal(m.uiV7, true, "html.ui-v7 must be set by ?ui=v7");
  assert.equal(m.pbTile, true, "#pbTile must be mounted under ui-v7");
  assert.equal(m.pcode, "P4X_H29");
  assert.equal(m.step, "ratio");
  const four = m.ratioChips.find(c => c.v === "a");
  assert.ok(four && four.text.includes("4"), "one-digit chip 4 present: " + JSON.stringify(m.ratioChips));
  const png = join(OUTDIR, `tq-a8ee93-${width}x${height}-step2-${LABEL}-${SHA.slice(0, 8)}.png`);
  for (let i = 0; i < 4; i++) {
    await p.waitForTimeout(400);
    const shown = await p.evaluate(() => [...document.querySelectorAll(".stoast")].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"));
    if (!shown) break;
    for (const b of await p.$$(".stoast-x")) await b.click({ force: true }).catch(() => {});
    await p.waitForFunction(() => ![...document.querySelectorAll(".stoast")].some(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"), null, { timeout: 3000 }).catch(() => {});
  }
  await p.waitForTimeout(250);
  await p.screenshot({ path: png, fullPage: true });
  await c.close();
  return { width, height, png, measurement: m, four };
}
const r390 = await run(390, 844);
const r768 = await run(768, 1024);
const out = { row: "TQ-A8EE93", label: LABEL, root: ROOT, sha: SHA, ts: new Date().toISOString(), bank: "BANK_P4X temp copy (brain phys2a-exam4-bank) deleted at exit; not committed", shots: [r390, r768] };
writeFileSync(METRICS, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify({ label: LABEL, sha: SHA, uiV7: r390.measurement.uiV7, pbTile: r390.measurement.pbTile, pcode: r390.measurement.pcode, step: r390.measurement.step,
  four390: r390.four, four768: r768.four, chips390: r390.measurement.ratioChips, chips768: r768.measurement.ratioChips }));
await browser.close(); srv.kill(); rmSync(TMP, { recursive: true, force: true });
