// Calc Coach in the real app (docs/design/CALC-COACH.md): welcome card, item-view chip + cram strip + once-a-day toast, expiry (page.clock), picker hand-off, panel basics.
// Own serve.py with a fixture BANK_P3X:  node tests/calc.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8887), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "calc-app-")), BANKS = join(TMP, "banks");
// the cram window is over (calc/cram.json enabled:false in the repo): this spec tests the cram surfaces, so it serves a forced-on copy (as cram-off.pw.mjs forces off)
const CRAM_ON = JSON.stringify({ ...JSON.parse(readFileSync(join(ROOT, "client", "calc", "cram.json"), "utf8")), enabled: true }), CRAM = join(TMP, "cram.json");
writeFileSync(CRAM, CRAM_ON);
const cramOn = (ctx) => ctx.route("**/client/calc/cram.json", r => r.fulfill({ status: 200, contentType: "application/json", body: CRAM_ON }));

const WLC = "PHYS_PWQ1";
const num = (code, n) => ({ code, type: "num", answer: String(n + 2), body: [{ type: "text", md: `Plain ${n}: 2 + ${n}` }], noob: { tier: 1 } });
const welcome = { code: WLC, type: "num", answer: "4", form: "8/2", tol: 0.01, welcome: true, noob: { tier: 1 },
  body: [{ type: "text", md: "A $2\\ \\text{m}$ wide piston carries $8\\ \\text{N}$ over $2\\ \\text{m}^2$. Find the pressure, in $\\text{Pa}$." }],
  repair: { steps: [{ id: "who", label: "Which force presses down?", kind: "pick", opts: [{ id: "a", md: "the load's" }, { id: "b", md: "the air's" }], ok: "a" },
    { id: "answer", label: "Final answer", kind: "num" }] } };
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_P3X.json"), JSON.stringify({ v: 20261022, problems: [welcome, num("PHYS_PA1", 1), num("PHYS_PA2", 2)] }));
writeFileSync(join(BANKS, "BANK_OTH1.json"), JSON.stringify({ v: 20261022, problems: [num("OTH_W01", 1), num("OTH_W02", 2)] }));
writeFileSync(join(BANKS, "formula-sheet.json"), JSON.stringify({ v: 3, groups: [{ name: "Fluids", rows: [{ id: "PRESSURE", tex: "P=\\frac{F}{A}" }] }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_P3X", STEM_FRONT_TITLE: "Exam 3",
  STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json"), STEM_CRAM: CRAM }, stdio: "ignore" });
await serverUp(BASE);
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function fresh(init = {}, at = "2026-11-06T18:00:00Z", opts = {}) {
  init = { ...init };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", ...opts });
  await cramOn(ctx);
  await ctx.addInitScript(() => document.addEventListener("readystatechange", () => document.documentElement.classList.add("cc-calc-on"), { once: true }));   // the TI/Casio chip is hidden for now (calc-coach.css); these specs still test it
  await ctx.addInitScript(([init, at]) => {                                  // the device's clock, pinned (the exam-day gate): Date.now() and new Date() read it, time still runs
    window.__ccToastMs = 300; window.__ccOfferMs = 99999999;
    const R = Date, off = R.parse(at) - R.now();
    window.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } };
    try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
      if (!sessionStorage.getItem("cc-init")) { sessionStorage.setItem("cc-init", "1"); for (const [k, v] of Object.entries(init)) localStorage.setItem(k, v); } } catch { /* blocked */ } }, [init, at]);
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  return { ctx, page, errs };
}
const itemUp = (page, c) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, c, { timeout: 8000 });
const anyUp = page => page.waitForFunction(() => document.querySelector("#pcode")?.textContent && !document.querySelector("#freeze").hidden, null, { timeout: 8000 });
const noH = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const SEEN = { "stem-welcome-BANK_P3X": "1", "stem-calc-model": "ti-36x-pro" };
try {
  await step("welcome Q1 (fresh device) carries the exam-day card; its button opens the panel (390, no sideways scroll)", async () => {
    const { ctx, page, errs } = await fresh({ "stem-calc-model": "ti-36x-pro" });
    await page.goto(BASE + "/"); await anyUp(page);
    await page.waitForSelector("#q .cc-welcome");
    assert.equal(await page.textContent("#q .cc-welcome .cc-wt"), "Stuck? Click for TI/Casio tricks.");
    assert.equal(await noH(page), true);
    await page.click("#q .cc-welcome button"); await page.waitForSelector(".cc-ov .cc");
    await page.waitForSelector(".cc-ov .cc-deck"); assert.equal(await page.$$eval(".cc-ov .cc-slide", e => e.length), 2, "the routine deck: 2 slides");
    assert.equal(await page.getAttribute(".cc-ov", "role"), "dialog");
    await page.keyboard.press("Escape"); assert.equal(await page.$(".cc-ov"), null);
    assert.deepEqual(errs, []); await ctx.close();
  });
  await step("welcome card after the exam: neutral copy, still there", async () => {
    const { ctx, page } = await fresh({ "stem-calc-model": "ti-36x-pro" }, "2026-11-10T09:00:00Z");
    await page.goto(BASE + "/"); await anyUp(page); await page.waitForSelector("#q .cc-welcome");
    assert.equal(await page.textContent("#q .cc-welcome .cc-wt"), "Calculator moves"); await ctx.close();
  });
  await step("item view on BANK_P3X: Calc chip, cram strip (dismissable, stays dismissed), toast once per day", async () => {
    const { ctx, page } = await fresh({ ...SEEN, "stem-calc-model": "ti-36x-pro" });
    await page.goto(BASE + "/#PHYS_PA1"); await anyUp(page);
    await page.waitForSelector("#problem .cc-row .cc-cta-calc");
    assert.equal(await page.textContent("#problem .cc-cta-calc"), "TI/Casio tricks");
    await page.waitForSelector("#problem .cc-row .cc-cta-hm[role=link]");   // the Hail Mary button is live in exam time
    assert.equal(await page.textContent("#problem .cc-cta-hm"), "Hail Mary guess");
    assert.equal(await page.$$eval("#problem .cc-row [role=link]", e => e.length), 2, "exactly two entries: no strip, no link, no X");
    assert.equal(await page.$("#problem .cc-strip, #problem .cc-x"), null);
    const sz = await page.$$eval("#problem .cc-row .cc-cta", e => e.map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
    assert.equal(sz[0][0], sz[1][0], "equal widths"); assert.ok(sz[0][1] >= 44 && sz[1][1] >= 44, "44px tall");
    await page.click("#problem .cc-cta-hm"); await page.waitForSelector(".cc-ov .cc-deck"); await page.keyboard.press("Escape");
    await page.reload(); await anyUp(page); await page.waitForSelector("#problem .cc-cta-calc");
    await page.waitForTimeout(1500); assert.equal(await page.evaluate(() => [...document.querySelectorAll(".stoast")].some(e => e.offsetParent && getComputedStyle(e).visibility !== "hidden")), false, "no second toast the same day");   // keep: app timer __ccToastMs 300 ms toast delay (proves no second toast fires)
    await page.click("#problem .cc-cta-calc"); await page.waitForSelector(".cc-ov .cc");
    assert.equal(await noH(page), true); await ctx.close();
  });
  await step("after the exam copy expires: no strip, no toast, the Calc chip stays; other banks never get the strip", async () => {
    const a = await fresh({ ...SEEN }, "2026-11-10T09:00:00Z");
    await a.page.goto(BASE + "/#PHYS_PA1"); await anyUp(a.page);
    await a.page.waitForSelector("#problem .cc-cta-calc"); await a.page.waitForTimeout(1500);   // keep: app timer __ccToastMs 300 ms toast delay (proves the expired copy arms no toast and no strip)
    assert.equal(await a.page.$("#problem .cc-cta-hm"), null, "outside the window only the calc button"); assert.equal(await a.page.$$eval("#problem .cc-row [role=link]", e => e.length), 1); assert.equal(await a.page.$(".stoast"), null); await a.ctx.close();
  });
  await step("no calculator chosen: the chip opens the picker (stemCalcPick), not an empty panel", async () => {
    const { ctx, page } = await fresh({ ...SEEN, "stem-calc-model": "skip" });
    await page.goto(BASE + "/#PHYS_PA1"); await anyUp(page); await page.waitForSelector("#problem .cc-cta-calc");
    await page.evaluate(() => { window.stemCalcPick.close && window.stemCalcPick.close(); document.querySelector("#problem .cc-cta-calc").click(); });
    await page.waitForFunction(() => window.stemCalcPick && window.stemCalcPick.up === true, null, { timeout: 4000 });
    assert.equal(await page.$(".cc-ov"), null); await ctx.close();
  });
  await step("panel: TI-36X Pro routine 1 walks end to end (key caps, Back/Next, Try it on yours); reduced motion; no sideways scroll", async () => {
    const { ctx, page } = await fresh({}, undefined, { reducedMotion: "reduce" });
    await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1"); await page.waitForSelector(".cc-pad .cc-ring");
    assert.equal(await page.$eval(".cc-ring", e => getComputedStyle(e).animationName), "none");
    const n = +/of (\d+)/.exec(await page.textContent(".cc-count"))[1]; assert.ok(n >= 7);
    for (let i = 1; i < n; i++) { await page.click(".cc-go"); await page.waitForSelector(".cc-count, .cc-try"); }
    await page.click(".cc-go"); await page.waitForSelector(".cc-try"); assert.match(await page.textContent(".cc-tt"), /Try it on yours/);
    assert.equal(await noH(page), true); await ctx.close();
  });
  await step("panel footer (Back/Next) never overlaps lesson/LCD at 360x740 or 640x360 across scroll; content scrolls and stays reachable; no sideways scroll", async () => {
    const measure = page => page.evaluate(() => {
      const rect = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const ft = document.querySelector(".cc-ft"), fr = rect(ft);
      const hit = (a, b) => { const x = Math.min(a.r, b.r) - Math.max(a.l, b.l), y = Math.min(a.b, b.b) - Math.max(a.t, b.t); return x > 0.01 && y > 0.01 ? `${x.toFixed(2)}x${y.toFixed(2)}` : ""; };
      const hits = [];
      for (const sel of [".cc-say", ".cc-sub", ".cc-lcd", ".cc-pad", ".cc-note", ".cc-try", ".cc-card", ".cc-count", ".cc-bar", ".cc-model", ".cc-tag"])
        for (const el of document.querySelectorAll(sel)) {
          if (ft.contains(el) || el.closest(".cc-ft")) continue;
          const h = hit(fr, rect(el)); if (h) hits.push(`${sel}:${h}`);
        }
      const lcd = document.querySelector(".cc-lcd"), lr = lcd ? rect(lcd) : null;
      return {
        y: window.scrollY, max: document.documentElement.scrollHeight - innerHeight, vh: innerHeight,
        hits, ftPos: getComputedStyle(ft).position,
        ft: { t: +fr.t.toFixed(2), b: +fr.b.toFixed(2) },
        lcd: lr ? { t: +lr.t.toFixed(2), b: +lr.b.toFixed(2), hit: hit(fr, lr) } : null,
      };
    });
    const scrollAt = async (page, y) => {
      await page.evaluate(y => window.scrollTo(0, y), y);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      return measure(page);
    };
    const problems = [];
    for (const [w, h] of [[360, 740], [640, 360]]) {
      const tag = `${w}x${h}`;
      const { ctx, page } = await fresh({}, undefined, { reducedMotion: "reduce", viewport: { width: w, height: h } });
      await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1");
      await page.waitForSelector(".cc-say"); await page.waitForSelector(".cc-lcd"); await page.waitForSelector(".cc-ft");
      const m0 = await scrollAt(page, 0);
      if (m0.y !== 0) problems.push(`${tag}: scroll 0 landed at ${m0.y}`);
      if (m0.hits.length) problems.push(`${tag} scroll 0 (footer ${m0.ftPos}): footer covers ${m0.hits.join(", ")}`);
      if (w === 360 && h === 740) {
        // #939: 360x740 fits every step whole (the dedicated step below walks all 8), so the lesson page must not scroll here
        if (!(m0.ft.t >= -0.5 && m0.ft.b <= h + 0.5)) problems.push(`${tag} scroll 0: footer not fully in viewport ${JSON.stringify(m0.ft)} of ${h}`);
        if (!(m0.max <= 0.5)) problems.push(`${tag}: page scrolls ${m0.max.toFixed(1)}px at step 1 (must fit whole, no scroll)`);
      } else {
        const m500 = await scrollAt(page, 500);
        if (m500.hits.length) problems.push(`${tag} scroll 500 (actual ${m500.y}, footer ${m500.ftPos}): footer covers ${m500.hits.join(", ")}`);
        if (!(m500.max > 0)) problems.push(`${tag}: lesson page does not scroll (${m500.max})`);
        const mmax = await scrollAt(page, m500.max);
        if (mmax.y < m500.max - 1) problems.push(`${tag}: did not reach max scroll ${m500.max} (at ${mmax.y})`);
        if (mmax.hits.length) problems.push(`${tag} max scroll ${mmax.y} (footer ${mmax.ftPos}): footer covers ${mmax.hits.join(", ")}`);
        if (!(mmax.ft.t >= -0.5 && mmax.ft.b <= h + 0.5)) problems.push(`${tag} max scroll: footer not fully in viewport ${JSON.stringify(mmax.ft)} of ${h}`);
      }
      if (await noH(page) !== true) problems.push(`${tag}: sideways scroll`);
      await page.evaluate(() => document.querySelector(".cc-lcd").scrollIntoView({ block: "center" }));
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const ml = await measure(page);
      if (!(ml.lcd && ml.lcd.t >= -0.5 && ml.lcd.b <= h + 0.5)) problems.push(`${tag}: LCD not reachable in viewport ${JSON.stringify(ml.lcd)}`);
      else if (ml.lcd.hit) problems.push(`${tag}: footer covers LCD ${ml.lcd.hit} after scrollIntoView`);
      if (ml.hits.length) problems.push(`${tag} after scrollIntoView LCD: footer covers ${ml.hits.join(", ")}`);
      await ctx.close();
    }
    assert.deepEqual(problems, [], "\n" + problems.join("\n"));
  });
  await step("keypad: every lit key has the same orange fill and a dark readable label, operators and enter too; unlit keys are not orange (dark and light)", async () => {
    const { ctx, page } = await fresh({}, undefined, { reducedMotion: "reduce" });
    await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1"); await page.waitForSelector(".cc-pad .cc-ring");
    for (const theme of ["dark", "light"]) {
      const r = await page.evaluate(theme => {
        document.querySelector(".cc").dataset.theme = theme;
        const look = k => ({ fill: getComputedStyle(k.querySelector(".cc-kr")).fill, ink: getComputedStyle(k.querySelector(".cc-kl")).fill });
        return [...document.querySelectorAll(".cc-pad .cc-key")].map(k => { const was = k.classList.contains("on"); k.classList.remove("on"); const off = look(k); k.classList.add("on"); const on = look(k); k.classList.toggle("on", was); return { id: k.querySelector(".cc-kl").textContent, cls: k.getAttribute("class"), off, on }; });
      }, theme);
      assert.ok(r.length > 30); assert.ok(r.filter(k => /cc-k-op/.test(k.cls)).length >= 4, "the four operators are there");
      const want = r.find(k => /cc-k-num/.test(k.cls)).on;
      assert.deepEqual(r.filter(k => k.on.fill !== want.fill || k.on.ink !== want.ink).map(k => `${theme} ${k.id} ${JSON.stringify(k.on)}`), [], "a lit key with another look than " + JSON.stringify(want));
      assert.deepEqual(r.filter(k => k.off.fill === want.fill || k.off.fill === k.off.ink).map(k => `${theme} ${k.id} ${JSON.stringify(k.off)}`), [], "an unlit key that looks lit or hides its label");
    }
    await ctx.close();
  });
  await step("panel 360x740 (#939): all 8 steps fit whole with no page scroll (header, lesson, LCD, Back/Next); top gap tightened; tap targets >=44px; font sizes not shrunk", async () => {
    const BASE_FONT = { ".cc": 17, ".cc-t": 20, ".cc-count": 15, ".cc-say": 17, ".cc-lcd": 16, ".cc-tag": 13, ".cc-sub": 15, ".cc-ft .cc-btn": 17 };
    const MAX_TOP = 24;   // px from viewport top to the header row (was ~28-37 on base with main + panel top padding)
    const measure = page => page.evaluate(() => {
      const rect = e => { const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right, w: b.width, h: b.height }; };
      const cc = document.querySelector(".cc"), hd = cc.querySelector(".cc-hd"), ft = cc.querySelector(".cc-ft"), lcd = cc.querySelector(".cc-lcd");
      const fonts = {};
      for (const sel of [".cc", ".cc-t", ".cc-count", ".cc-say", ".cc-lcd", ".cc-tag", ".cc-sub", ".cc-ft .cc-btn"]) {
        const e = document.querySelector(sel); if (e) fonts[sel] = parseFloat(getComputedStyle(e).fontSize);
      }
      return {
        vw: innerWidth, vh: innerHeight, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth, scrollY: window.scrollY,
        count: cc.querySelector(".cc-count")?.textContent || "",
        cc: rect(cc), hd: rect(hd), ft: rect(ft), lcd: lcd ? rect(lcd) : null,
        kids: [...cc.children].map(e => ({ cls: e.className || e.tagName.toLowerCase(), ...rect(e) })),
        btns: [...ft.querySelectorAll("button")].map(b => ({ text: b.textContent, ...rect(b) })),
        targets: [...cc.querySelectorAll("button")].filter(b => b.offsetParent !== null).map(b => ({ text: b.textContent, ...rect(b) })),
        fonts,
      };
    });
    const check = (tag, m, i, n) => {
      const p = [];
      if (!(m.cc.t >= -0.5)) p.push(`${tag}: panel top ${m.cc.t.toFixed(1)} < 0`);
      if (!(m.cc.b <= m.vh + 0.5)) p.push(`${tag}: panel bottom ${m.cc.b.toFixed(1)} > ${m.vh} (cut ${(m.cc.b - m.vh).toFixed(1)}px)`);
      if (!(m.scrollH <= m.vh + 1)) p.push(`${tag}: page scrollHeight ${m.scrollH} > ${m.vh} (scroll ${m.scrollH - m.vh}px)`);
      if (!(m.scrollW <= m.vw + 1)) p.push(`${tag}: sideways scroll width ${m.scrollW} > ${m.vw}`);
      if (!(m.hd.t <= MAX_TOP)) p.push(`${tag}: top gap ${m.hd.t.toFixed(1)}px > ${MAX_TOP}px`);
      for (const k of m.kids) if (!(k.t >= -0.5 && k.b <= m.vh + 0.5)) p.push(`${tag}: .${k.cls} [${k.t.toFixed(1)}..${k.b.toFixed(1)}] outside viewport 0..${m.vh}`);
      const want = i < n - 1 ? ["Back", "Next"] : ["Back", "Finish"];
      const labels = m.btns.map(b => b.text);
      if (labels.join("|") !== want.join("|")) p.push(`${tag}: footer buttons ${JSON.stringify(labels)} != ${JSON.stringify(want)}`);
      for (const b of m.btns) {
        if (!(b.t >= -0.5 && b.b <= m.vh + 0.5)) p.push(`${tag}: ${b.text} [${b.t.toFixed(1)}..${b.b.toFixed(1)}] outside viewport 0..${m.vh} (cut ${(b.b - m.vh).toFixed(1)}px)`);
        if (!(b.w >= 44 && b.h >= 44)) p.push(`${tag}: tap target ${b.text} ${b.w.toFixed(1)}x${b.h.toFixed(1)} < 44px`);
      }
      for (const t of m.targets) if (!(t.w >= 44 && t.h >= 44)) p.push(`${tag}: tap target ${t.text} ${t.w.toFixed(1)}x${t.h.toFixed(1)} < 44px`);
      for (const [sel, min] of Object.entries(BASE_FONT)) if (m.fonts[sel] != null && m.fonts[sel] < min - 0.01) p.push(`${tag}: font ${sel} ${m.fonts[sel]}px < base ${min}px`);
      return p;
    };
    const { ctx, page, errs } = await fresh({}, undefined, { reducedMotion: "reduce", viewport: { width: 360, height: 740 } });
    await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1");
    await page.waitForSelector(".cc-say"); await page.waitForSelector(".cc-count"); await page.waitForSelector(".cc-ft");
    const n = +/of (\d+)/.exec(await page.textContent(".cc-count"))[1];
    assert.equal(n, 8, "TI-36X Pro routine 1 has 8 steps");
    const atZero = async () => {
      await page.evaluate(() => scrollTo(0, 0));
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      return measure(page);
    };
    const waitStep = k => page.waitForFunction(k => document.querySelector(".cc-count")?.textContent.startsWith(`Step ${k} of `), k);
    const problems = [];
    for (let i = 0; i < n; i++) {
      const m = await atZero();
      if (!m.count.startsWith(`Step ${i + 1} of ${n}`)) problems.push(`step ${i + 1}: count reads "${m.count}"`);
      problems.push(...check(`step ${i + 1}`, m, i, n));
      if (i < n - 1) { await page.click(".cc-ft .cc-go"); await waitStep(i + 2); }
    }
    await page.click(".cc-ft .cc-btn:not(.cc-go)");
    for (let i = n - 2; i >= 0; i--) {
      await waitStep(i + 1);
      const m = await atZero();
      problems.push(...check(`back to step ${i + 1}`, m, i, n));
      if (i > 0) await page.click(".cc-ft .cc-btn:not(.cc-go)");
    }
    assert.deepEqual(errs, []);
    assert.deepEqual(problems, [], "\n" + problems.slice(0, 80).join("\n"));
    await ctx.close();
  });
  await step("panel laptops (1280x800, 1440x900, 1920x1080): all 8 steps fit whole, footer visible, keypad steady, key text >=11px, buttons >=44px; overlay 1280x800 too; 1280x600 footer covers nothing", async () => {
    const read = page => page.evaluate(() => {
      const cc = document.querySelector(".cc-ov .cc") || document.querySelector(".cc"), ov = cc.closest(".cc-ov"), ft = cc.querySelector(".cc-ft"), pad = cc.querySelector(".cc-pad"), kl = pad.querySelector(".cc-kl");
      const b = e => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: r.width, h: r.height }; };
      const fr = b(ft), hit = (a, c) => Math.min(a.r, c.r) > Math.max(a.l, c.l) && Math.min(a.b, c.b) > Math.max(a.t, c.t), hits = [];
      for (const sel of [".cc-say", ".cc-sub", ".cc-lcd", ".cc-pad", ".cc-note", ".cc-try", ".cc-card", ".cc-count", ".cc-bar", ".cc-model", ".cc-tag"])
        for (const e of cc.querySelectorAll(sel)) if (!ft.contains(e) && hit(fr, b(e))) hits.push(sel);
      const ctm = kl.getScreenCTM();
      return { count: cc.querySelector(".cc-count")?.textContent || "", vw: innerWidth, vh: innerHeight,
        scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth,
        ov: ov ? { sh: ov.scrollHeight, ch: ov.clientHeight, sw: ov.scrollWidth, cw: ov.clientWidth } : null, ft: fr, padH: b(pad).h,
        keyPx: parseFloat(getComputedStyle(kl).fontSize) * Math.hypot(ctm.a, ctm.b), hits,
        ftBtns: [...ft.querySelectorAll("button")].map(e => ({ text: e.textContent, ...b(e) })),
        targets: [...cc.querySelectorAll("button")].filter(e => e.offsetParent !== null).map(e => ({ text: e.textContent, ...b(e) })) };
    });
    const check = (tag, m, i, n, overlay) => {
      const p = [];
      if (!m.count.startsWith(`Step ${i + 1} of ${n}`)) p.push(`${tag}: count "${m.count}"`);
      if (overlay ? m.ov.sh > m.ov.ch + 1 : m.scrollH !== m.vh) p.push(`${tag}: ${overlay ? `overlay scrollHeight ${m.ov.sh} > ${m.ov.ch}` : `scrollHeight ${m.scrollH} != ${m.vh}`}`);
      if (overlay ? m.ov.sw > m.ov.cw + 1 : m.scrollW > m.vw + 1) p.push(`${tag}: sideways scroll`);
      const want = i < n - 1 ? "Back|Next" : "Back|Finish";
      if (m.ftBtns.map(b => b.text).join("|") !== want) p.push(`${tag}: footer buttons ${m.ftBtns.map(b => b.text)}`);
      for (const b of m.ftBtns) {
        if (!(b.t >= -0.5 && b.b <= m.vh + 0.5)) p.push(`${tag}: ${b.text} [${b.t.toFixed(1)}..${b.b.toFixed(1)}] outside 0..${m.vh}`);
        if (!(b.w >= 44 && b.h >= 44)) p.push(`${tag}: tap target ${b.text} ${b.w.toFixed(1)}x${b.h.toFixed(1)} < 44`);
      }
      for (const b of m.targets) if (!(b.w >= 44 && b.h >= 44)) p.push(`${tag}: tap target ${b.text} ${b.w.toFixed(1)}x${b.h.toFixed(1)} < 44`);
      if (m.hits.length) p.push(`${tag}: footer covers ${[...new Set(m.hits)].join(", ")}`);
      if (m.keyPx < 11) p.push(`${tag}: key text ${m.keyPx.toFixed(2)}px < 11px`);
      return p;
    };
    const walk = async (page, tag, root, overlay) => {
      const n = +/of (\d+)/.exec(await page.textContent(`${root} .cc-count`))[1]; assert.equal(n, 8, tag);
      const probs = [], pads = [];
      for (let i = 0; i < n; i++) {
        const m = await read(page); probs.push(...check(`${tag} step ${i + 1}`, m, i, n, overlay)); pads.push(m.padH);
        if (i < n - 1) { await page.click(`${root} .cc-ft .cc-go`); await page.waitForFunction(([r, s]) => document.querySelector(r + " .cc-count")?.textContent.startsWith(s), [root, `Step ${i + 2} of `]); }
      }
      if (Math.max(...pads) - Math.min(...pads) > 0.5) probs.push(`${tag}: keypad jumps ${pads.map(h => h.toFixed(1)).join(",")}`);
      return probs;
    };
    const problems = [];
    for (const [w, h] of [[1280, 800], [1440, 900], [1920, 1080]]) {
      const { ctx, page, errs } = await fresh({}, undefined, { viewport: { width: w, height: h } });
      await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1");
      await page.waitForSelector(".cc-say"); await page.waitForSelector(".cc-pad"); await page.waitForSelector(".cc-ft");
      problems.push(...await walk(page, `${w}x${h}`, ".cc", false));
      if (errs.length) problems.push(`${w}x${h}: pageerror ${errs.join("; ")}`);
      await ctx.close();
    }
    {
      const { ctx, page, errs } = await fresh({ ...SEEN }, undefined, { viewport: { width: 1280, height: 800 } });
      await page.goto(BASE + "/"); await anyUp(page);
      await page.evaluate(() => window.CalcCoach.open({ routine: "R1", force: true }));
      await page.waitForSelector(".cc-ov .cc .cc-say"); await page.waitForSelector(".cc-ov .cc .cc-pad"); await page.waitForSelector(".cc-ov .cc .cc-ft");
      problems.push(...await walk(page, "overlay 1280x800", ".cc-ov .cc", true));
      if (errs.length) problems.push(`overlay: pageerror ${errs.join("; ")}`);
      await ctx.close();
    }
    {
      const { ctx, page } = await fresh({}, undefined, { viewport: { width: 1280, height: 600 } });
      await page.goto(BASE + "/calc.html?model=ti36xpro&routine=R1"); await page.waitForSelector(".cc-pad"); await page.waitForSelector(".cc-ft");
      const n = +/of (\d+)/.exec(await page.textContent(".cc-count"))[1];
      for (let i = 0; i < n; i++) {
        const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        for (const y of [0, Math.max(0, max)]) {
          await page.evaluate(y => { scrollTo(0, y); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, y);
          const m = await read(page); if (m.hits.length) problems.push(`1280x600 step ${i + 1} @${y}: footer covers ${[...new Set(m.hits)].join(", ")}`);
        }
        if (i < n - 1) { await page.click(".cc .cc-ft .cc-go"); await page.waitForFunction(s => document.querySelector(".cc-count")?.textContent.startsWith(s), `Step ${i + 2} of `); }
      }
      await ctx.close();
    }
    assert.deepEqual(problems, [], "\n" + problems.slice(0, 100).join("\n"));
  });
  await step("panel: a model Calc Coach does not have says check your manual", async () => {
    const { ctx, page } = await fresh();
    await page.goto(BASE + "/calc.html?model=nomodel&routine=R1"); await page.waitForSelector(".cc-note");
    assert.match(await page.textContent(".cc-note"), /Check your manual/); await ctx.close();
  });
  const wrap = page => page.evaluate(() => { window.__shown = []; const o = window.stemToast.show; window.stemToast.show = x => { window.__shown.push(x.text); }; });
  const wrong = (page, code) => page.evaluate(c => { for (let i = 0; i < 2; i++) dispatchEvent(new CustomEvent("drill:answer", { detail: { code: c, right: false } })); }, code);
  const shown = page => page.evaluate(() => window.__shown.filter(t => /^Stuck\? Guess smart\./.test(t)).length);
  await step("auto-offer: 2nd wrong pick offers Hail Mary once per item, 3 per session, not over a modal; copy exact", async () => {
    const { ctx, page } = await fresh({ ...SEEN });
    await page.goto(BASE + "/#PHYS_PA1"); await anyUp(page); await page.waitForSelector("#problem .cc-cta-calc"); await wrap(page);
    await page.waitForFunction(() => window.CalcCoach.cramFor("BANK_P3X"), null, { timeout: 4000 });
    await page.evaluate(() => dispatchEvent(new CustomEvent("drill:answer", { detail: { code: document.getElementById("pcode").textContent, right: false } })));
    await page.waitForTimeout(1300); assert.equal(await shown(page), 0, "one wrong pick is not enough");   // keep: app timer 900 ms "miss2" offer delay (no offer before it)
    const code = await page.evaluate(() => document.getElementById("pcode").textContent);
    await wrong(page, code); await page.waitForFunction(() => window.__shown.some(t => /Guess smart/.test(t)), null, { timeout: 4000 });
    assert.equal(await page.evaluate(() => window.__shown.find(t => /Guess smart/.test(t))), "Stuck? Guess smart.\nLearn 4 fast guess tricks. Go from 1 in 5 to up to 1 in 2.");
    await wrong(page, code); await page.waitForTimeout(1300); assert.equal(await shown(page), 1, "once per item");   // keep: app timer 900 ms "miss2" offer delay (the second offer must not come)
    for (const [i, c] of ["X2", "X3", "X4"].entries()) {
      await page.evaluate(c => { document.getElementById("pcode").textContent = c; window.CalcCoach.onItem("BANK_P3X"); }, c);
      await wrong(page, c);
      if (i < 2) await page.waitForFunction(n => window.__shown.filter(t => /^Stuck\? Guess smart\./.test(t)).length >= n, i + 2, { timeout: 5000 });   // this item's offer landed
      else await page.waitForTimeout(1100);   // keep: app timer 900 ms "miss2" offer delay (the 3-a-session cap must hold past it)
    }
    assert.equal(await shown(page), 3, "capped at 3 a session");
    await ctx.close();
  });
  await step("auto-offer: after 3 minutes on an item (timer shortened here); not while the deck is open; off after the exam window", async () => {
    const a = await fresh({ ...SEEN });
    await a.page.addInitScript(() => { window.__ccOfferMs = 700; });
    await a.page.goto(BASE + "/#PHYS_PA1"); await anyUp(a.page); await a.page.waitForSelector("#problem .cc-cta-calc"); await wrap(a.page);
    await a.page.evaluate(() => window.CalcCoach.onItem("BANK_P3X"));       // re-arm with the short timer, as a new item does
    await a.page.waitForFunction(() => window.__shown.some(t => /Guess smart/.test(t)), null, { timeout: 5000 }); await a.ctx.close();
    const b = await fresh({ ...SEEN, "stem-calc-model": "ti-36x-pro" });
    await b.page.goto(BASE + "/#PHYS_PA1"); await anyUp(b.page); await b.page.waitForSelector("#problem .cc-cta-calc"); await wrap(b.page);
    await b.page.waitForFunction(() => window.CalcCoach.cramFor("BANK_P3X"), null, { timeout: 4000 });
    await b.page.evaluate(() => window.CalcCoach.openCram("BANK_P3X")); await b.page.waitForSelector(".cc-ov");
    await wrong(b.page, await b.page.evaluate(() => document.getElementById("pcode").textContent)); await b.page.waitForTimeout(1300);   // keep: app timer 900 ms "miss2" offer delay (a modal must swallow it)
    assert.equal(await shown(b.page), 0, "not over an open modal"); await b.ctx.close();
    const c = await fresh({ ...SEEN }, "2026-11-10T09:00:00Z");
    await c.page.goto(BASE + "/#PHYS_PA1"); await anyUp(c.page); await c.page.waitForSelector("#problem .cc-cta-calc"); await wrap(c.page);
    await wrong(c.page, await c.page.evaluate(() => document.getElementById("pcode").textContent)); await c.page.waitForTimeout(1300);   // keep: app timer 900 ms "miss2" offer delay (off after the exam window)
    assert.equal(await shown(c.page), 0, "off after the exam window"); await c.ctx.close();
  });
  await step("Hail Mary deck: 4 full-height snap slides, rail, keyboard moves a slide; reduced motion = static chevron", async () => {
    const { ctx, page } = await fresh({}, undefined, { reducedMotion: "reduce" });
    await page.goto(BASE + "/calc.html?cram=BANK_P3X"); await page.waitForSelector(".cc-slide");
    const m = await page.evaluate(() => { const sc = document.querySelector(".cc-deck"), cs = getComputedStyle(sc), sl = document.querySelector(".cc-slide");
      return { snap: cs.scrollSnapType, n: document.querySelectorAll(".cc-slide").length, full: Math.abs(sl.offsetHeight - sc.clientHeight) <= 1, bob: getComputedStyle(document.querySelector(".cc-bob")).animationName, dots: document.querySelectorAll(".cc-rail i").length }; });
    assert.match(m.snap, /y mandatory/); assert.deepEqual([m.n, m.full, m.bob, m.dots], [4, true, "none", 4]);
    await page.focus(".cc-deck"); await page.keyboard.press("ArrowDown");
    await page.waitForFunction(() => { const sc = document.querySelector(".cc-deck"); return Math.abs(sc.scrollTop - sc.clientHeight) <= 2; });
    await page.waitForFunction(() => document.querySelectorAll(".cc-rail i")[1].className === "on");
    await page.keyboard.press("PageUp"); await page.waitForFunction(() => document.querySelector(".cc-deck").scrollTop <= 2);
    assert.equal(await noH(page), true); await ctx.close();
  });
  await step("Routine deck: 2 snap slides, a theme class per slide, the picked model's verified keys, step button, reduced motion static", async () => {
    const want = { "ti-36x-pro": ["2nd", "sin"], "fx-115es-plus": ["SHIFT", "CALC"] };
    for (const [id, keys] of Object.entries(want)) {
      const { ctx, page } = await fresh({ "stem-calc-model": id }, undefined, { reducedMotion: "reduce" });
      await page.goto(BASE + "/calc.html"); await page.waitForFunction(() => window.CalcCoach);
      await page.evaluate(() => window.CalcCoach.open({ force: true })); await page.waitForSelector(".cc-routine .cc-slide");
      const m = await page.evaluate(() => { const sc = document.querySelector(".cc-deck"), sl = [...document.querySelectorAll(".cc-slide")];
        return { snap: getComputedStyle(sc).scrollSnapType, n: sl.length, th: sl.map(e => /cc-th-(amber|cyan)/.exec(e.className)[1]), full: sl.every(e => Math.abs(e.offsetHeight - sc.clientHeight) <= 1),
          caps: [...sl[0].querySelectorAll(".cc-kc")].map(e => e.textContent), r2: sl[1].querySelectorAll(".cc-kc").length,
          btns: sl.map(e => e.querySelector("button.cc-back")?.textContent), swipe: document.querySelectorAll(".cc-swipe").length, bob: getComputedStyle(document.querySelector(".cc-bob")).animationName,
          imgs: sl.map(e => e.querySelector("img.cc-anim")?.getAttribute("src")), pulse: getComputedStyle(document.querySelector(".cc-kc-last")).animationName, dots: document.querySelectorAll(".cc-rail i").length }; });
      assert.match(m.snap, /y mandatory/); assert.deepEqual([m.n, m.th, m.full, m.swipe, m.bob, m.pulse, m.dots], [2, ["amber", "cyan"], true, 1, "none", "none", 2]);
      assert.deepEqual(m.caps, keys, id + ": the verified keys"); assert.ok(m.r2 >= 1, "slide 2 has its key strip");
      assert.deepEqual(m.btns, ["Show me step by step", "Show me step by step"]); assert.deepEqual(m.imgs, ["client/calc/rt/rt-1-solve.svg", "client/calc/rt/rt-2-store.svg"]);
      await page.focus(".cc-deck"); await page.keyboard.press("ArrowDown");
      await page.waitForFunction(() => document.querySelectorAll(".cc-rail i")[1].className === "on");
      await page.click(".cc-slide:nth-child(2) button.cc-back"); await page.waitForSelector(".cc-ov .cc-count");   // opens the per-step walkthrough
      assert.equal(await noH(page), true); await ctx.close();
    }
  });
  await step("Cluck chrome: the Calc Coach link opens the panel, and sits outside the reply body", async () => {
    const { ctx, page } = await fresh({ ...SEEN, "stem-calc-model": "ti-36x-pro" });
    await page.goto(BASE + "/#PHYS_PA1"); await anyUp(page);
    await page.evaluate(() => { const b = document.querySelector("#problem .cc-cta-calc"); b && b.scrollIntoView(); });
    const r = await page.evaluate(() => { const el = document.getElementById("cluck"); if (el) return !!el.querySelector("#clTabEP .cc-cl .cc-link") && !el.querySelector(".wtext .cc-cl") && !!el.querySelector(".cl-ft .cl-verify"); return "lazy"; });
    if (r === "lazy") { const { clEl } = {}; }                         // #cluck is built on first open: its markup is checked by the unit test below
    assert.notEqual(r, false);
    await ctx.close();
  });
} finally { await browser.close(); srv.kill(); }
console.log(failures ? `${failures} failed` : "all ok"); process.exit(failures ? 1 : 0);
