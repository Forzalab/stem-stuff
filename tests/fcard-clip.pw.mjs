// Formula card math is never cut off top or bottom (todo 115; Tony, Oct 28: "K = ½mv²" next to its copy icon, the fraction looked cut off).
// .fcard .fm scrolls sideways (a wide formula, BUOY / P2X Q7), so its overflow-y cannot be visible: a \frac, \tfrac12, \sqrt or ^{...} whose ink
// rises or drops past the 1.4 line box was clipped at the box edge (main, Oct 29: 88-142 of the 163 exam-3 sheet rows, every engine and size).
// For every card formula at 1280x800, 1440x900, 390x844 and 360x740, on chromium, firefox and webkit: the math box does not overflow vertically
// (scrollHeight <= clientHeight + 1) and the KaTeX ink (every painted box under .katex-html) sits inside it (1 px slack). Kept: a wide formula
// still scrolls inside .fm (never the page), and the "?" and the copy keep their 44px tap areas. Chromium is required; a missing firefox /
// webkit prints NOT COVERED (run-all lists it). Own serve.py with a throwaway bank + formula sheet.   node tests/fcard-clip.pw.mjs <port> [shots dir]
import { launchBrowser, LIVE_CLOSED_ARGS, liveClosedEnv } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not time
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8897", BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "fcc-")), BANKS = join(TMP, "banks"), SHOTS = process.argv[3] || "";
mkdirSync(BANKS); if (SHOTS) mkdirSync(SHOTS, { recursive: true });
/* the tall shapes of the real exam-3 sheet (verbatim rows where noted), Tony's card, and a formula wider than a phone */
const ROWS = [
  { id: "KE", tex: "K = \\frac{1}{2}mv^2", doc: { purpose: "Kinetic energy.", sym: [{ s: "m", m: "mass", u: "kg" }, { s: "v", m: "speed", u: "m/s" }] } },
  { id: "VMAG", tex: "v = \\sqrt{v_x^2 + v_y^2}" },                                                                         // sheet
  { id: "VAVG", tex: "\\bar v_x = \\frac{\\text{displacement}}{\\text{elapsed time}} = \\frac{\\Delta x}{\\Delta t} = \\frac{x_f-x_i}{t_f-t_i}" },   // sheet
  { id: "VRMS", tex: "v_{rms} = \\sqrt{\\frac{3k_BT}{m}} = \\sqrt{\\frac{3RT}{M}}" },                                        // sheet
  { id: "KEP", tex: "T^2 = \\left(\\frac{4\\pi^2}{GM}\\right)r^3" },                                                          // sheet
  { id: "DY", tex: "\\Delta y = v_{y,0}t - \\tfrac12 gt^2", doc: { purpose: "Height in free fall." } },                       // sheet
  { id: "KE2", tex: "KE = \\tfrac12 mv^2" },                                                                                  // sheet
  { id: "WIDE", tex: "F_B = \\rho_{fluid} V_{sub} g = \\rho_{fluid}\\left(\\frac{m_{obj}}{\\rho_{obj}}\\right) g = m_{obj}\\, g\\, \\frac{\\rho_{fluid}}{\\rho_{obj}} = W_{apparent} + T_{rope}" }];
const PROBS = [["CALC1_FC1", ["KE", "VMAG"]], ["CALC1_FC2", ["VAVG", "VRMS", "KEP", "DY"]], ["CALC1_FC3", ["WIDE", "KE2"]]];
writeFileSync(join(BANKS, "formula-sheet.json"), JSON.stringify({ v: 3, groups: [{ name: "Clip", rows: ROWS }] }));
writeFileSync(join(BANKS, "BANK_FCC.json"), JSON.stringify({ v: 20261022, problems: PROBS.map(([code, part]) => ({ code, title: code, type: "expr", var: "x",
  points: [1, 2, 3], body: [{ type: "text", md: "Type $x$." }], answer: "x", saccharine: { title: code, part } })) }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const go = async (page, code) => {
  await page.evaluate(c => { location.hash = c; }, code);
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && document.querySelector("#fcard li.f .katex"), code, { timeout: 8000 });
  await page.evaluate(() => { while (window.stemLadder.step()); });   // a card with no ladder starts at row 1 (fcard-reveal.pw): this spec measures every row
  await page.evaluate(() => document.fonts.ready);
};
/* each visible card formula: [tex, overflow px (scrollHeight - clientHeight), ink past the top, ink past the bottom] */
const clip = page => page.$$eval("#fcard li.f .fm", fms => fms.filter(fm => fm.checkVisibility()).map(fm => {
  const r = fm.getBoundingClientRect();
  let t = Infinity, b = -Infinity;
  for (const e of fm.querySelectorAll(".katex-html, .katex-html *")) { const q = e.getBoundingClientRect(); if (q.width && q.height) { t = Math.min(t, q.top); b = Math.max(b, q.bottom); } }
  return [fm.querySelector("annotation")?.textContent, fm.scrollHeight - fm.clientHeight, +(r.top - t).toFixed(1), +(b - r.bottom).toFixed(1)];
}));
/* the 3 points 12px above, at and 12px below a 16px mark's centre all hit it (its 44px ::after) */
const tap = (page, sel) => page.$$eval(sel, es => es.map(x => {
  x.scrollIntoView({ block: "center" });
  const r = x.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  return [-12, 0, 12].every(dy => x.contains(document.elementFromPoint(cx, cy + dy))) && [-12, 12].every(dx => x.contains(document.elementFromPoint(cx + dx, cy)));
}));

const SIZES = [[1280, 800], [1440, 900], [390, 844], [360, 740]];
for (const [label, type] of [["chromium", pw.chromium], ["firefox", pw.firefox], ["webkit", pw.webkit]]) {
  let b;
  try { b = await type.launch(label === "chromium" ? { args: ["--no-sandbox", ...LIVE_CLOSED_ARGS], env: liveClosedEnv() } : { env: liveClosedEnv() }); }
  catch (e) {
    if (label === "chromium") { failures++; console.log("FAIL chromium: no browser", e.message.split("\n")[0]); continue; }
    console.log(`NOT COVERED ${label}: no browser (${e.message.split("\n")[0]})`); continue;
  }
  for (const [width, height] of SIZES) {
    const ctx = await b.newContext({ viewport: { width, height }, serviceWorkers: "block", deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.addInitScript(() => { window.__stemDice = () => 0.99; /* JEV-DET: fixed dice */ try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
    await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", e => errs.push(String(e)));
    await page.goto(`${BASE}/#BANK_FCC`);
    await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash), null, { timeout: 15000 });
    await step(`${label} ${width}x${height}: no card formula is cut off top or bottom`, async () => {
      const bad = [];
      for (const [code] of PROBS) {
        await go(page, code);
        for (const [tex, over, top, bot] of await clip(page)) if (over > 1 || top > 1 || bot > 1) bad.push(`${tex}: overflow ${over}px, ink ${top}px over the top, ${bot}px under the bottom`);
      }
      assert.deepEqual(bad, []);
    });
    await step(`${label} ${width}x${height}: a wide formula scrolls in its box, never the page; the "?" keeps its 44px tap area, no copy on the card`, async () => {
      await go(page, "CALC1_FC3");
      const [fmW, pageW] = await page.evaluate(() => { const fm = document.querySelector("#fcard li.f .fm"); return [fm.scrollWidth - fm.clientWidth, document.scrollingElement.scrollWidth - innerWidth]; });
      assert.ok(pageW <= 0, `the page scrolls sideways by ${pageW}px`);
      if (width < 500) assert.ok(fmW > 0, "the wide formula should scroll inside .fm at phone width");
      await go(page, "CALC1_FC1");
      assert.deepEqual(await tap(page, "#fcard .fq"), [true], "the ?'s tap area");
      assert.equal(await page.locator("#fcard .mcopy").count(), 0, "a copy button on the card (Tony, Nov 3 18:14: hidden)");
      assert.deepEqual(errs, []);
    });
    if (SHOTS && label === "chromium" && (width === 1440 || width === 390)) for (const [code] of PROBS.slice(0, 2)) {
      await go(page, code); await page.locator("#fcard").scrollIntoViewIfNeeded();
      await page.locator("#fcard").screenshot({ path: join(SHOTS, `fcard-${code.slice(-3)}-${width}.png`) });
    }
    await ctx.close();
  }
  await b.close();
}

/* todo 115 step 5 (Tony, Oct 29) made the card's copy hover-only; Tony, Nov 3 18:14: "hide the copy buttons on the key formula box".
   Desktop and touch: no copy button on the card (a drag still copies, copy-math.pw). Chromium. */
{
  const b = await launchBrowser(pw, { args: ["--no-sandbox"] });
  const open = async (opts, motion) => {
    const ctx = await b.newContext({ serviceWorkers: "block", reducedMotion: motion, ...opts });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
    await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const page = await ctx.newPage();
    await page.goto(`${BASE}/#BANK_FCC`);
    await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash), null, { timeout: 15000 });
    await go(page, "CALC1_FC1");
    return [ctx, page];
  };
  await step("desktop + touch: the Key formulas card has no copy button", async () => {
    for (const o of [{ viewport: { width: 1440, height: 900 } }, { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }]) {
      const [ctx, page] = await open(o, "no-preference");
      assert.equal(await page.locator("#fcard .mcopy").count(), 0, o.viewport.width + ": a copy button on the card");
      await ctx.close();
    }
  });
  /* v49 img2 (Tony, Nov 3 18:14, phone): with the keyboard up the card sat between the question and the answer, ran on the frame, and its
     notch painted the page's --paper (a black block) on the card's --qbox. Nov 8 (Tony): the keyboard no longer restyles a short-answer
     item (no Swap pane for text / num / expr), so the guard is on the page as it is: under the answer, inset, notch on its real container's
     colour, and reachable (scrolled to) with the keyboard up */
  await step("393 keyboard up (expr: no Swap): the Key formulas card sits under the answer, inside the question card, notch on its container's colour, reachable", async () => {
    const [ctx, page] = await open({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, "no-preference");
    const down = await page.$eval("#fcard", e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, h: Math.round(r.height) }; });
    await page.focus("#ff input"); await page.waitForTimeout(300);   // keep: layout settle
    await page.setViewportSize({ width: 393, height: 469 });
    await page.waitForTimeout(700);   // keep: layout settle
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("swap"))), "a short-answer item got the Swap restyle");
    await page.$eval("#fcard", e => e.scrollIntoView({ block: "end" })); await settled(page, "#fcard");
    const m = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect(), fc = r("#fcard"), q = r("#q"), fi = r("#freezeIn");
      let c = document.querySelector("#fcard").parentElement, bg = "";
      for (; c; c = c.parentElement) { bg = getComputedStyle(c).backgroundColor; if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") break; }
      const n = getComputedStyle(document.querySelector(".fc-notch")).backgroundImage, t = document.elementFromPoint(fc.left + fc.width / 2, fc.top + fc.height / 2);
      return { fcTop: fc.top, fcL: fc.left, fcR: fc.right, fcB: fc.bottom, qB: q.bottom, fiL: fi.left, fiR: fi.right, fiB: fi.bottom, notch: n, pane: bg, vh: innerHeight,
        hit: !!t && document.querySelector("#fcard").contains(t) };
    });
    if (SHOTS) await page.screenshot({ path: join(SHOTS, "fcard-kb-393.png") });
    assert.ok(m.fcTop >= m.qB - 1, "the card is not under the answer " + JSON.stringify(m));
    assert.ok(Math.abs(m.fcL - down.l) <= 1 && Math.abs(m.fcR - down.r) <= 1 && Math.abs(Math.round(m.fcB - m.fcTop) - down.h) <= 1, "the card moved / resized with the keyboard " + JSON.stringify({ m, down }));
    assert.ok(m.fcL >= m.fiL - 1 && m.fcR <= m.fiR + 1, "the card runs outside the question card " + JSON.stringify(m));
    assert.ok(m.fcB <= m.fiB + 1, "the card is cut off at the question card's bottom " + JSON.stringify(m));
    assert.ok(m.fcTop >= 0 && m.fcB <= m.vh + 1 && m.hit, "the card is not reachable with the keyboard up " + JSON.stringify(m));
    assert.ok(m.notch.startsWith("linear-gradient(" + m.pane + " "), "the notch's top half is not its container's colour " + JSON.stringify(m));
    await ctx.close();
  });
  await b.close();
}
srv.kill();
console.log(failures ? `${failures} FAIL` : "fcard-clip: all ok");
process.exit(failures ? 1 : 0);
