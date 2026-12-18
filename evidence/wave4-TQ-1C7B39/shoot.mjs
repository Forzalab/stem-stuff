// TQ-1C7B39 evidence: clean local build + ?ui=v7, assert html.ui-v7 + #pbTile, 390x844, math MC (CALC1_MB01)
// at 200% root font (32px): measure clip per tests/mc-bento.pw.mjs flowMeasure and save a full-page PNG.
// Usage: node shoot.mjs --root <repo> --label before|after --sha <sha> --port <port> --out <png> --metrics <json> [--no-1x]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
const require = createRequire(import.meta.url);
const pw = require("playwright");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const ROOT = arg("root"), LABEL = arg("label"), SHA = arg("sha"), PORT = +(arg("port") || 8931), OUT = arg("out"), METRICS = arg("metrics");
assert.ok(ROOT && LABEL && SHA && OUT && METRICS, "args: --root --label --sha --port --out --metrics");
const BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "ev-1c7b39-")), BANKS = join(TMP, "banks");
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
const sac = n => ({ title: `Practice Exam 2, Question ${n}`, key: "Use: a\nAnswer: a", slip: { b: "b slip" } });
const mc = (code, choices, correct = "b", choice_style) => ({ code, type: "mc", shuffle: false, ...(choice_style ? { choice_style } : {}), body: [{ type: "text", md: "Solve for $x$: $x+2=11$" }], choices,
  correct, wrong: [{ choice: "a", hint: "QUACK. Not a." }, { choice: "c", hint: "QUACK. Not c." }], saccharine: sac(1) });
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_MB1.json"), JSON.stringify({ v: 20261022, problems: [
  mc("CALC1_MB01", ch("$13$", "$9$", "$\\dfrac{11}{2}$", "$-9$", "$22$"), "b", "math"),
] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
const up = async () => { for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + "/")).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); } throw new Error("serve.py did not start " + BASE); };
await up();
const browser = await pw.chromium.launch({ args: ["--no-sandbox"] });
const settled = async p => { await p.evaluate(() => { window.__bentoSnap = null; }); return p.waitForFunction(() => {
  const g = document.querySelector("#q .choices");
  const snap = !g ? "" : (g.style.gridTemplateRows || "") + "|" + [...g.children].map(c => c.style.gridColumn + c.style.gridRow).join("|");
  if (window.__bentoSnap === snap) return true; window.__bentoSnap = snap; return false;
}, null, { polling: "raf", timeout: 5000 }); };
async function run(rootPx) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "reduce" });
  await c.addInitScript(([px]) => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-key-moved-1", "1");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    if (px) { const iv = setInterval(() => { const r = document.documentElement; if (r && r.style.fontSize !== px + "px") r.style.fontSize = px + "px"; }, 50); setTimeout(() => clearInterval(iv), 15000); } }, [rootPx || 0]);
  const p = await c.newPage();
  await p.goto(BASE + "/?ui=v7#BANK_MB1");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 });
  await p.evaluate(() => { location.hash = "CALC1_MB01"; });
  await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_MB01", null, { timeout: 8000 });
  await p.evaluate(() => (document.fonts && document.fonts.ready) || true);
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || "") && !!document.querySelector("#q .choices")?.dataset.bento, null, { timeout: 8000 });
  if (rootPx) await p.waitForFunction(px => getComputedStyle(document.documentElement).fontSize === px + "px", rootPx, { timeout: 5000 });
  await settled(p);
  const m = await p.evaluate(() => {
    const g = document.querySelector("#q .choices"), os = [...g.querySelectorAll(".opt")], gr = g.getBoundingClientRect();
    const bad = [];
    const opts = os.map(o => {
      const t = o.querySelector(".txt"), tr = t.getBoundingClientRect(), b = o.getBoundingClientRect();
      const overW = t.scrollWidth - t.clientWidth;
      const clips = (tr.bottom > b.bottom - 2 || tr.top < b.top || o.scrollHeight > o.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1);
      if (clips) bad.push(o.dataset.id + ":overW" + overW + (o.hasAttribute("data-x") ? "+data-x" : ""));
      return { id: o.dataset.id, x: +b.x.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), lg: o.style.getPropertyValue("--lg") || null, mz: o.style.getPropertyValue("--mz") || null, dataX: o.hasAttribute("data-x"), overW, clips };
    });
    return { url: location.href, uiV7: document.documentElement.classList.contains("ui-v7"), pbTile: !!document.querySelector("#pbTile"), rootFont: getComputedStyle(document.documentElement).fontSize,
      bento: g.dataset.bento, rows: g.dataset.rows || null, bc: g.style.getPropertyValue("--bc"), gridW: +gr.width.toFixed(1), clip: bad.length, bad,
      lg: os.filter(o => o.style.getPropertyValue("--lg")).map(o => o.dataset.id + ":" + o.style.getPropertyValue("--lg")), opts };
  });
  assert.equal(m.uiV7, true, "html.ui-v7 must be set by ?ui=v7");
  assert.equal(m.pbTile, true, "#pbTile must be mounted under ui-v7");
  if (rootPx) {
    assert.ok(OUT, "2x run needs --out");
    mkdirSync(dirname(OUT), { recursive: true });
    for (const b of await p.$$(".stoast-x")) await b.click().catch(() => {});
    await p.waitForTimeout(500);
    await p.screenshot({ path: OUT, fullPage: true });
  }
  await c.close();
  return m;
}
const px2 = await run(32);
const px1 = process.argv.includes("--no-1x") ? null : await run(0);
const out = { row: "TQ-1C7B39", label: LABEL, root: ROOT, sha: SHA, ts: new Date().toISOString(), uiV7: px2.uiV7, pbTile: px2.pbTile, png: OUT, at1x: px1, at2x: px2 };
writeFileSync(METRICS, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify({ label: LABEL, sha: SHA, uiV7: px2.uiV7, pbTile: px2.pbTile, clip1x: px1 && px1.clip, clip2x: px2.clip, bad2x: px2.bad, lg2x: px2.lg, rootFont: px2.rootFont, rows2x: px2.rows, gridW: px2.gridW }));
await browser.close(); srv.kill(); rmSync(TMP, { recursive: true, force: true });
