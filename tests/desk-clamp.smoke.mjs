// DESK-CLAMP smoke (Tony Nov 30, Swiss option B): under html.ui-v7.side the pair (question column + sash + Cluck column)
// is sized by LINE LENGTH (Dec 1: a 38rem question column over the .55 split, <= 84vw, <= 1280px), centred; question running text <= 65ch; a phone keeps full width.
//   node tests/desk-clamp.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), PORT = +(process.argv[2] || 8833), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "desk-clamp-")), BANKS = join(TMP, "banks"), CODE = "PHYS_CL1";
mkdirSync(BANKS);
const md = "A piston question for the clamp: a student pushes the small piston and the oil lifts a heavy load on the big piston. "
  + "The two pistons sit at the same height, so the pressure under both is the same. Find that pressure in kPa above the outside air.";
writeFileSync(join(BANKS, "BANK_CLAMP.json"), JSON.stringify({ v: 20261022, problems: [
  { code: CODE, type: "num", how: "Number only.", answer: "3.2", unit: "m/s^2", body: [{ type: "text", md }], noob: { tier: 1 } },
] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env,
  STEM_BANKS: BANKS, STEM_FRONT: "BANK_CLAMP", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
process.on("exit", () => srv.kill());
await serverUp(BASE);
let browser;
try { browser = await launchBrowser(pw, { args: ["--no-sandbox"] }); }
catch { browser = await launchBrowser(pw, { args: ["--no-sandbox"], executablePath: "/opt/pw-browsers/chromium" }); }
let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); } }
async function open(w, h) {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?ui=v7#${CODE}`);
  await page.waitForFunction(side => { const H = document.documentElement;
    return H.classList.contains("ui-v7") && H.classList.contains("side") === side && !document.querySelector("#freeze").hidden
      && !!document.querySelector("#problem .md p"); }, w >= 720, { timeout: 10000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(500);   // keep: let the v7 card settle
  return { ctx, page };
}
const read = page => page.evaluate(() => {
  const H = document.documentElement, main = document.querySelector("main"), R = e => { const r = e.getBoundingClientRect(); return { x: r.x, w: r.width, right: r.right }; };
  const col = e => { const r = R(e), c = getComputedStyle(e), l = parseFloat(c.marginLeft), t = parseFloat(c.marginRight); return { x: r.x - l, w: r.w + l + t, right: r.right + t }; };   // the grid column: #freeze reaches 8px over it on both sides (room for the lifted row)
  const cs = getComputedStyle(main), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const p = document.querySelector("#problem .md p"), out = { side: H.classList.contains("side"), v7: H.classList.contains("ui-v7"),
    vw: innerWidth, docW: H.clientWidth, main: R(main), freeze: col(document.querySelector("#freeze")), sash: R(document.querySelector("#sash")),
    work: R(document.querySelector("#work")), content: main.clientWidth - pad, para: null };
  if (p) {   // 65ch in px from the paragraph's own computed font: a hidden inline "0" is exactly 1ch
    const t = document.createElement("span"); t.textContent = "0"; t.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    p.appendChild(t); const ch = t.getBoundingClientRect().width; t.remove();
    const cv = document.createElement("canvas").getContext("2d"), pc = getComputedStyle(p), tx = p.textContent.trim();
    cv.font = `${pc.fontWeight} ${pc.fontSize} ${pc.fontFamily}`;
    out.para = { w: p.getBoundingClientRect().width, cap: ch * 65, cpl: p.getBoundingClientRect().width / (cv.measureText(tx).width / tx.length) };   // cpl = characters per line of this paragraph's own text
  }
  return out;
});
const centred = r => Math.abs(r.main.x - (r.docW - r.main.right)) <= 1;
try {
  {
    const { ctx, page } = await open(1920, 1080);
    await step("1920x1080: the pair is sized by line length (<= 1280, >= 900) and centred", async () => {
      const r = await read(page);
      assert.ok(r.v7 && r.side, "html.ui-v7.side is not on");
      assert.ok(r.main.w <= 1281 && r.main.w >= 900, `pair width ${r.main.w.toFixed(1)} (want 900..1280: the 38rem measure column over the .55 split)`);
      assert.ok(centred(r), `pair not centred: left ${r.main.x.toFixed(1)}, right ${(r.docW - r.main.right).toFixed(1)}`);
    });
    await step("1920x1080: the sash and both columns live INSIDE the clamped pair", async () => {
      const r = await read(page);
      assert.ok(r.sash.x >= r.main.x - 1 && r.sash.right <= r.main.right + 1, "sash is outside the pair");
      assert.ok(Math.abs(r.freeze.w + r.sash.w + r.work.w - r.content) <= 1,
        `columns ${r.freeze.w.toFixed(1)}+${r.sash.w}+${r.work.w.toFixed(1)} do not fill the pair's ${r.content.toFixed(1)}px`);
    });
    await step("1920x1080: a question paragraph is <= 65ch and 45-75 characters a line", async () => {
      const r = await read(page);
      assert.ok(r.para, "no #problem .md p");
      assert.ok(r.para.cpl >= 45 && r.para.cpl <= 75, `question line ${r.para.cpl.toFixed(0)} characters (want 45..75)`);
      assert.ok(r.para.w <= r.para.cap + 0.5, `paragraph ${r.para.w.toFixed(1)}px is wider than 65ch (${r.para.cap.toFixed(1)}px)`);
    });
    await ctx.close();
  }
  {
    const { ctx, page } = await open(2560, 1440);
    await step("2560x1440: the pair stays <= 1280 wide and centred", async () => {
      const r = await read(page);
      assert.ok(r.main.w <= 1281 && r.main.w >= 900, `pair width ${r.main.w.toFixed(1)} (want 900..1280)`);
      assert.ok(centred(r), `pair not centred: left ${r.main.x.toFixed(1)}, right ${(r.docW - r.main.right).toFixed(1)}`);
    });
    await ctx.close();
  }
  {
    const { ctx, page } = await open(1280, 800);
    await step("1280x800: the pair never exceeds 84vw and the question line is 45-75 characters", async () => {
      const r = await read(page);
      assert.ok(r.main.w <= r.vw * 0.84 + 1, `pair width ${r.main.w.toFixed(1)} > 84vw = ${(r.vw * 0.84).toFixed(1)}`);
      assert.ok(r.para.cpl >= 45 && r.para.cpl <= 75, `question line ${r.para.cpl.toFixed(0)} characters (want 45..75)`);
    });
    await ctx.close();
  }
  {
    const { ctx, page } = await open(390, 844);
    await step("390x844: no side pair; the main column is the full width", async () => {
      const r = await read(page);
      assert.ok(!r.side, "html.side is on at 390");
      assert.ok(Math.abs(r.main.w - r.docW) <= 1, `main width ${r.main.w.toFixed(1)} (want full ${r.docW})`);
    });
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log(fails ? `${fails} FAILED` : "desk-clamp smoke: all ok");
process.exit(fails ? 1 : 0);
