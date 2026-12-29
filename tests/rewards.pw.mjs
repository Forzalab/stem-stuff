// Sugar rewards in the real page (docs/design/REWARDS-WIRING.md): the HUD row, XP + the bells on every correct, a quiet +1 on a wrong try,
// 6 XP on try 2, a drop (flow C: a banner, no overlay, never with #toast), a level up + drop (one overlay, the reels inside, keys), state across a reload, snacks right before their real, the fading original,
// and nothing at all in diet. Starts its own serve.py with a throwaway banks/ folder and tries.json:   node tests/rewards.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH B2/D1: wait on animation state, not on the clock
const require = createRequire(import.meta.url);
/* the code box: a bank keeps it with the list (Tony, Oct 5 clutter pass C2 / C8), a lone question as a label (C7), a phone strip in the bar */
async function showCode(page) {
  for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await page.isVisible("#code")) return; if (await page.isVisible(s)) await page.click(s); }
}
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8835), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "rw-")), BANKS = join(TMP, "banks");
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
const real = (code, n) => ({ code, type: "mc", shuffle: false, body: [{ type: "text", md: `Real ${n}: pick a.` }], choices: ch("one", "two", "three", "four", "five"),
  correct: "a", wrong: [{ choice: "b", hint: "QUACK. Not b." }, { choice: "c", hint: "QUACK. Not c." }],
  saccharine: { title: `Practice Exam 2, Question ${n}`, key: "Use: a\nAnswer: a", slip: { b: "b slip" } } });
const snack = (code, before, q, solution) => ({ ...real(code, 9), sugar_only: true, body: [{ type: "text", md: "Snack: $k = 4\\ \\text{N/m}$, pick a." }],
  saccharine: { title: `Practice Exam 2, Question ${q}: k changed`, key: "Use: a", snack: true, before,
    original: { q, body: [{ type: "text", md: "Snack: $k = 2\\ \\text{N/m}$, pick a." }], solution } } });
const SOL = ["Use: $F = kx$", "$F = 2 \\cdot 3 = 6$ N", "Answer: 6 N"];
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_RW12.json"), JSON.stringify({ v: 20261022, problems: [
  real("CALC1_R01", 1), real("CALC1_R02", 2), real("CALC1_R03", 3), snack("CALC1_S01", "CALC1_R01", 7, SOL), snack("CALC1_S02", "CALC1_R03", 7, SOL)] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;   // ONLY=<regex>: run just those steps (the W88 ones open their own contexts)
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 8000 });
const go = async (page, code) => { await page.evaluate(c => { location.hash = c; }, code); await opened(page, code); };
async function typeCode(page, code) {
  await showCode(page);
  await page.fill("#code", code); await page.press("#code", "Enter");
}
async function pick(page, id) {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click(`#q .opt[data-id="${id}"]`); await page.click(`#mcGo:visible, #q .ch:has(.opt[data-id="${id}"]) .send`);
  await page.waitForFunction(k => window.__drill.state.tries.length > k, n, { timeout: 6000 })
    .catch(async e => { throw new Error(e.message + " | pick " + id + " | " + JSON.stringify(await page.evaluate(() => [window.__drill.state.tries, document.querySelector("#q").className,
      document.querySelector("#fb").textContent, document.querySelector("#toast")?.textContent]))); });
}
const xp = page => page.evaluate(() => window.Rewards.state().xp);
const quiet = page => page.waitForFunction(() => !document.querySelector(".fx-ov"), null, { timeout: 13500 });
/* the engine's rolls on the next answer only (confetti and the rest keep the real Math.random) */
const rig = (page, q) => page.evaluate(q => { const R = window.Rewards, A = R.answer; R.answer = o => { const r = Math.random; Math.random = () => q.length ? q.shift() : r();
  try { return A(o); } finally { Math.random = r; R.answer = A; } }; }, q);
/* CI-ARCH D1: wait on the app, not the clock: its reward queue idle (html.fx-busy: the HUD's 900 ms count-up is a step in it) and its
   dwell (S.start; engine.js minDwell = 1 s gates the drop roll this spec's rigs rely on) */
const appSettled = page => page.waitForFunction(() => { const S = window.__drill.state; return !!S && !document.documentElement.classList.contains("fx-busy") && Date.now() - S.start > 1100; }, null, { timeout: 8000 });
/* the list toggle by script: on desktop the brainrot corner can sit over the toggle of an open list (a pre-existing race on main;
   the overlap is in docs/design/UX-TOPDOWN.md), and this file tests rewards, not the corner */
const toggleList = page => page.$eval("#qlistBtn", b => b.click());
const listOrder = page => page.$$eval("#qlist a", as => as.map(a => a.getAttribute("href").slice(1)));
/* every .fx-* node added to the page from now on */
const watchFx = async page => { await page.waitForFunction(() => !document.querySelector(".fx-layer > :not(canvas), .fx-ov"), null, { timeout: 9000 }); return page.evaluate(() => { window.__fx = 0; window.__fxc = []; window.__fxo?.disconnect(); (window.__fxo = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && /(^| )fx-/.test(n.className)) { window.__fx++; window.__fxc.push(n.className); } })).observe(document.body, { childList: true, subtree: true }); }); };
const rects = (page, sels) => page.evaluate(ss => ss.map(q => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.getBoundingClientRect().toJSON() : null; }), sels);
const overlap = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
/* hermetic: this spec tests rewards, not the brainrot corner. The real YouTube embed takes keyboard focus ~100 ms after a tap, so a later
   keyboard.press("Escape") lands in the frame and the top page never sees it (#rwPop stays open). ci-arch-e TRACE proof: PR #650 run 44023614895
   (blur window "focus left the page into iframe", key.in-frame youtube-nocookie Escape). Abort the player in every context of this spec. */
{ const nc = browser.newContext.bind(browser);
  browser.newContext = async (...a) => { const c = await nc(...a); await c.route(/youtube|ytimg|googlevideo/, r => r.abort()); return c; }; }
try {
  // OLD LOOK ON PURPOSE (ui "off", 2026-12-26) here and in the contexts marked ui: "off" below: those steps measure the XP HUD strip (#rwHud: coin,
  // popover, fit, toasts anchored to it); v7 draws none (app.css:2029). v7 progress = the notch bar, tests/progbar-bar.pw.mjs. The rest runs in v7
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block", ui: "off" });
  /* stem-jev=0 in every context here: Jev (on for all) and its duck lines stay out of the toasts under test (seen.pw.mjs covers them) */
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });   // T37 tips seen: this page tests the bells
  const page = await ctx.newPage();
  await page.goto(BASE + "/");
  await typeCode(page, "BANK_RW12");
  await page.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });

  await step("sugar: snacks sit right before their real in the list; the HUD row sits in the top bar", async () => {
    await toggleList(page); const o = await listOrder(page); await toggleList(page);
    assert.equal(o.length, 5);
    assert.equal(o[o.indexOf("CALC1_S01") + 1], "CALC1_R01", o.join(" "));
    assert.equal(o[o.indexOf("CALC1_S02") + 1], "CALC1_R03", o.join(" "));
    await go(page, "CALC1_R01");
    await page.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    const [hud, top, prev] = await rects(page, ["#rwHud", "header.top", "#qprev"]);
    assert.ok(hud.top >= top.top && hud.bottom <= top.bottom + 1, "in the top bar " + JSON.stringify([hud, top]));
    assert.ok(!overlap(hud, prev), "clear of Prev");
    assert.equal(await xp(page), 0);
    assert.equal(await page.$eval(".stoast .stoast-t", e => e.checkVisibility() ? e.textContent : null).catch(() => null), "Ready when you are.", "Tony #36 / #38: the start line, as the stage toast at 0 done");
    await page.click("#rwHud .rw-tap");                                        // HUD B: one tap = "your progress", in words
    await page.waitForSelector("#rwPop:popover-open", { timeout: 2000 });
    assert.match(await page.textContent("#rwPop"), /Level 1.*Next level80 XP to go.*Exam questions0 solved.*Easy ones0 solved.*Ready when you are\./);
    assert.doesNotMatch(await page.textContent("#rwPop"), /conquered/, "Tony #32: no N/20 conquered readout");
    const pop = (await rects(page, ["#rwPop"]))[0];
    assert.ok(pop.top >= hud.bottom && pop.right <= 1280, "under the strip, on screen " + JSON.stringify(pop));
    await page.keyboard.press("Escape");
    await page.waitForSelector("#rwPop:not(:popover-open)", { state: "attached", timeout: 2000 }).catch(async e => {   // DIAG (PR #634): why Escape left it open on CI only
      const st = await page.evaluate(() => ({ active: document.activeElement && (document.activeElement.tagName + "#" + document.activeElement.id + "." + document.activeElement.className),
        open: [...document.querySelectorAll(":popover-open")].map(x => x.tagName + "#" + x.id + "." + x.className), sitePop: [...document.querySelectorAll(".pop, [class*=pop-]")].filter(x => x.checkVisibility && x.checkVisibility()).map(x => x.className).slice(0, 5),
        dialogs: [...document.querySelectorAll("dialog[open]")].map(x => x.id), focusIn: document.hasFocus() }));
      throw new Error(e.message.split("\n")[0] + " | state: " + JSON.stringify(st));
    });
  });

  await step("a first-try correct pays 14-18 XP with the bells (float, coins, coin-pill shine); #toast stays off", async () => {
    await watchFx(page);
    await rig(page, [0.5, 0.99]);                                               // 16 XP, no drop
    await pick(page, "a");
    await page.waitForSelector("#rwCoin.rw-shine", { state: "attached", timeout: 4500 });
    await page.waitForFunction(() => window.Rewards.state().xp > 0, null, { timeout: 6000 });
    const x = await xp(page);
    assert.equal(x, 16);
    const c = await page.evaluate(() => window.__fxc);
    for (const k of ["fx-float", "fx-fly"]) assert.ok(c.some(n => n.split(" ").includes(k)), k + " in " + c.join(","));
    assert.equal(await page.$eval("#toast", t => t.classList.contains("on")), false);
    await page.waitForFunction(x => document.querySelector("#rwHud .rw-num").textContent === String(x), x, { timeout: 4500 });
    assert.match(await page.getAttribute("#rwHud", "aria-label"), new RegExp(`^${x} XP \\(points\\), level 1`));
    await quiet(page);
  });

  await step("a wrong try with a try left: the +1 is kept but nothing moves (C12, Tony Oct 5); the streak waits; the second-try correct pays 6 with the bells", async () => {
    await go(page, "CALC1_R02");
    const x0 = await xp(page), s0 = await page.evaluate(() => window.Rewards.state().streak), shown = () => page.textContent("#rwHud .rw-num");
    const n0 = await shown();
    await watchFx(page);
    await pick(page, "b");
    await page.waitForTimeout(1500);   // keep: observation window (a wrong try with a try left must move nothing; no positive condition to wait on, the assert below is the check)
    assert.deepEqual(await page.evaluate(() => window.__fxc), [], "a wrong try with a try left: no +1 float");
    assert.equal(await xp(page), x0 + 1, "the +1 is kept");
    assert.equal(await shown(), n0, "the HUD number waits until the question closes");
    assert.equal(await page.evaluate(() => window.Rewards.state().streak), s0, "the streak never halves");
    await rig(page, [0.99]);                                                    // no drop
    await pick(page, "a");
    await page.waitForFunction(x => window.Rewards.state().xp === x, x0 + 7, { timeout: 4500 })
      .catch(async e => { throw new Error(e.message + " | x0 " + x0 + " | " + JSON.stringify(await page.evaluate(() => [window.Rewards.state(), window.__drill.state.tries]))); });
    assert.ok(await page.waitForFunction(() => window.__fx > 1, null, { timeout: 3000 }).then(() => true, () => false), "the bells on try 2");   // the FX nodes land a frame after the XP (a race, red once in a full run)
    await page.waitForFunction(x => document.querySelector("#rwHud .rw-num").textContent === String(x), x0 + 7, { timeout: 4500 })
      .catch(() => { throw new Error("the held +1 counts up with the correct answer's 6"); });
    assert.equal(await page.evaluate(() => window.Rewards.state().real), 2);
    await quiet(page);
  });

  await step("flow C: a common drop with no level up is the banner only (no overlay, no reels); #toast never shows with it", async () => {
    await go(page, "CALC1_R03");
    await page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith("stem-rw:")); const s = JSON.parse(localStorage.getItem(k)); s.lastBurst = 0; s.dry = 0; localStorage.setItem(k, JSON.stringify(s)); });
    await page.evaluate(() => { window.__ov = 0; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList?.contains("fx-ov")) window.__ov++; }).observe(document.body, { childList: true }); });
    await rig(page, [0, 0, 0, 0]);                                              // 14 XP, a drop, common, line 1
    await appSettled(page);
    await pick(page, "a");
    await page.waitForSelector(".fx-toast", { timeout: 6000 });
    assert.match(await page.textContent(".fx-toast"), /QUACK! Brain boost!/);
    assert.equal(await page.evaluate(() => window.__ov), 0, "an overlay for a drop with no level up");
    assert.equal(await page.$$eval(".fx-slots", e => e.length), 0, "reels outside a level up");
    assert.equal(await page.$eval("#toast", t => t.classList.contains("on")), false);
    await page.waitForFunction(() => /Correct! \+\d+ XP\. QUACK! Brain boost!/.test(document.querySelector("#sr")?.textContent || ""), null, { timeout: 5000 });   // say() (app.js) blanks #sr then writes 30 ms later
    assert.match(await page.textContent("#sr"), /Correct! \+\d+ XP\. QUACK! Brain boost!/);
    await quiet(page);
  });

  await step("reload: XP kept; a done question pays nothing again", async () => {
    const x = await xp(page);
    await page.reload(); await opened(page, "CALC1_R03");
    await page.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    assert.equal(await xp(page), x);
    assert.equal(await page.evaluate(() => window.Rewards.answer({ code: "CALC1_R03", correct: true, firstTry: true, dwellMs: 9e3 }).xp), 0);
  });

  /* Next is the queue's pick (docs/design/plans/QUEUE.md), not the next row: pin a queue whose only ready real is CALC1_R03 (R01 and R02
     just answered right), so Next plays R03, with its snack S02 in front unless the student is cruising */
  await step("Next steps over a snack only while the last 10 first tries are above 90%", async () => {
    const pinQ = () => page.evaluate(() => {
      const r = { n: 1, right: 1, miss: 0, last: 2, wait: 30, gapIdx: 0, owe: false, first: "right", redeem: false, retry: 0 };
      localStorage.setItem("stem-q-BANK_RW12", JSON.stringify({ v: 1, salt: "rw", pos: 2, seen: { CALC1_R01: { ...r, last: 1 }, CALC1_R02: r },
        hist: [{ c: "CALC1_R01", r: 0 }, { c: "CALC1_R02", r: 0 }], at: 1 }));
    });
    await go(page, "CALC1_R02"); await pinQ(); await page.reload(); await opened(page, "CALC1_R02");
    await page.click("#qnext"); await page.waitForFunction(() => document.querySelector("#pcode").textContent === "CALC1_S02", null, { timeout: 4000 });
    await page.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith("stem-rw:")); const s = JSON.parse(localStorage.getItem(k)); s.hist = Array(10).fill(1); localStorage.setItem(k, JSON.stringify(s)); });
    await go(page, "CALC1_R02"); await pinQ(); await page.reload(); await opened(page, "CALC1_R02");
    await page.click("#qnext"); await page.waitForFunction(() => document.querySelector("#pcode").textContent === "CALC1_R03", null, { timeout: 4000 });
  });

  await step("a snack marks what it changed: the chip, its number, and the original's number in the question and the steps (TODO A)", async () => {
    const cc = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await cc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const d = await cc.newPage();
    await d.goto(BASE + "/#CALC1_S01"); await opened(d, "CALC1_S01");
    assert.equal(await d.textContent("#blocks .chg-chip"), "Changed: 2 → 4 N/m");
    assert.deepEqual(await d.$$eval("#blocks .md .chg", e => e.map(x => x.textContent)), ["4"], "the snack's own number, inside KaTeX");
    assert.deepEqual(await d.$$eval("#cluck .orig-q .chg", e => e.map(x => x.textContent)), ["2"], "the original question: its number");
    assert.deepEqual(await d.$$eval("#cluck .orig-sol .chg", e => e.map(x => x.textContent)), ["2"], "the steps: the same number, the same mark");
    assert.notEqual(await d.$eval("#blocks .md .chg", e => getComputedStyle(e).textDecorationLine), "none", "an underline");
    await d.goto(BASE + "/#CALC1_R01"); await opened(d, "CALC1_R01");
    assert.equal(await d.$$eval("#blocks .chg-chip, #blocks .chg", e => e.length), 0, "a real question: no marks");
    await cc.close();
  });

  await step("the original beside a snack fades: whole solution, then the last line behind Peek (2 XP), then folded", async () => {
    const dc = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await dc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const d = await dc.newPage();
    await d.goto(BASE + "/#CALC1_S01"); await opened(d, "CALC1_S01");      // no bank: the first snack of Q7 this browser sees
    assert.equal(await d.$eval("#orig", e => e.parentElement.id), "work", "desktop: in the pad column");
    await d.waitForSelector("#work > #rot.docked", { state: "attached", timeout: 4000 });
    assert.equal(await d.$eval("#work", w => w.firstElementChild.id), "rot", "the docked videos stay above the original (D1)");
    assert.equal(await d.getAttribute("#origHd", "aria-expanded"), "true", "desktop: the free steps open by default (Tony, Oct 5)");
    assert.equal(await d.getAttribute("#clFold", "aria-expanded"), "true", "no explanation yet: the reference solution is open");
    assert.equal(await d.textContent("#clFold .cl-fold-t"), "See reference solution", "Tony's wording (Oct 5)");
    assert.equal(await d.evaluate(() => document.getElementById("cluck").contains(document.activeElement)), false, "an auto-open never takes focus");
    assert.equal(await d.isHidden("#xb"), true, "the steps are showing: no scratchpad");
    { const [r, c] = await d.$$eval("#rot .rot-hd, #cluck", es => es.map(e => e.getBoundingClientRect().toJSON()));
      assert.ok(r.height > 0 && r.bottom <= c.top + 1, "the label row stays above the sheet (Tony, Oct 5): " + JSON.stringify([r, c])); }
    assert.equal(await d.$eval("#rot", e => e.classList.contains("stashed")), false, "the sheet is open: the players stay, shown by default (Tony, Oct 6)");
    assert.ok(await d.$$eval("#rot iframe", fs => fs.every(f => /[?&]autoplay=1&mute=1&/.test(f.src || f.dataset.src))), "muted autoplay");
    await d.click("#rot .rot-link");
    assert.equal(await d.$eval("#rot", e => e.classList.contains("stashed")), true, "the link hides them");
    await d.click("#rot .rot-link");
    assert.equal(await d.$eval("#rot", e => e.classList.contains("stashed")), false, "the link brings them back");
    assert.match(await d.textContent("#origHd"), /Compare with a similar solution/);   // T1 variant A: a button that says what you get
    assert.match(await d.textContent("#origHd"), /Practice Exam 2, question 7/);  // the screen reader still hears which question
    assert.equal(await d.$eval("#origHd", b => b.tagName), "BUTTON");
    assert.equal(await d.isVisible("#orig .rw-free"), false, "the hint card steps aside while the sheet is open");
    assert.equal(await d.$$eval("#cluck .orig-sol li:not([hidden])", l => l.length), 3);
    assert.equal(await d.isVisible("#cluck .orig-sol"), true);
    assert.equal(await d.isHidden("#clTabEP"), true, "no wish yet: only the steps");
    assert.equal(await d.$$eval("#cluck [role=tab]", e => e.length), 0, "no tabs");
    await d.keyboard.press("Escape");
    assert.equal(await d.isVisible("#cluck"), true, "Escape leaves Cluck's box open (BIG PLAN V1, Tony Nov 2: desktop sugar has no close, so no reopen / focus-back-to-opener here either)");
    assert.equal(await d.$eval("#rot", e => e.classList.contains("stashed")), false, "still shown");
    await pick(d, "b"); await rig(d, [0.99]); await pick(d, "a");             // not a first-try correct: the original stays unsolved
    await go(d, "CALC1_S02");
    assert.equal(await d.getAttribute("#clFold", "aria-expanded"), "true", "a new question re-applies the default: open on the steps");
    assert.equal(await d.$$eval("#cluck .orig-sol li:not([hidden])", l => l.length), 2, "level 2: the last line hidden");
    await d.click("#cluck .orig-peek");
    assert.equal(await d.$$eval("#cluck .orig-sol li:not([hidden])", l => l.length), 3);
    assert.equal(await d.$$eval("#cluck .orig-note", l => l.length), 0, "no peek-cost note (Tony #36: guilt based is bad); the 2 XP rule stays");
    const x0 = await xp(d);
    await pick(d, "a");
    await d.waitForFunction(x => window.Rewards.state().xp > x, x0, { timeout: 4000 });
    assert.equal(await xp(d) - x0, 2, "a peeked snack pays 2");
    await go(d, "CALC1_S01");
    assert.equal(await d.getAttribute("#origHd", "aria-expanded"), "false", "level 3: folded after a first-try correct on Q7");
    assert.equal(await d.$$eval("#orig .rw-free", f => f.length), 0, "no FREE at level 3: looking again before answering is a peek");
    await dc.close();
    const pc = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await pc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const p = await pc.newPage();
    await p.goto(BASE + "/#CALC1_S01"); await opened(p, "CALC1_S01");
    assert.equal(await p.$eval("#orig", e => e.parentElement.id), "freezeIn", "phone: on top of the problem");
    assert.equal(await p.getAttribute("#origHd", "aria-expanded"), "false", "phone: folded");
    await p.click("#origHd");
    await p.waitForFunction(() => document.querySelector("#origHd")?.getAttribute("aria-expanded") === "true", null, { timeout: 4000 });   // phone: clOpen updates the tab one painted frame after the tap (cluck.js afterPaint); wait for it instead of asserting inside the tap task
    assert.equal(await p.getAttribute("#origHd", "aria-expanded"), "true", "the tap opens it");
    await p.waitForFunction(() => document.querySelector("#cluck")?.dataset.state !== "moving", null, { timeout: 2000 }).catch(() => {});   // UIP5: the sheet rises first; measure it docked
    assert.equal(await p.isVisible("#cluck .cl-bar"), true, "phone: the H3a header (Lane 2)");
    assert.equal(await p.isHidden("#cluck .cl-x2"), true);
    assert.deepEqual(await p.$eval("#cluck", e => { const r = e.getBoundingClientRect(), q = document.querySelector("#blocks > :not(.ptitle)").getBoundingClientRect(); return [r.left, r.width, r.top > q.top && r.top < innerHeight / 2, getComputedStyle(e).borderTopLeftRadius]; }), [0, 390, true, "30px"], "phone: popup K1 under the question's first lines; corners 30px at the dock (CHATBOX PICK r2, Tony Oct 13 + Oct 17, supersedes the P3 10px squircle)");
    await p.click("#cluck .cl-bar .cl-x"); await p.waitForFunction(() => document.querySelector("#cluck")?.hidden === true, null, { timeout: 4000 });   // UIP5: the phone sheet leaves down first (no swallow: a stuck close fails here, not at the next tap)
    assert.equal(await p.getAttribute("#origHd", "aria-expanded"), "false", "the X closes it");
    await p.click("#orig .rw-free"); await p.waitForFunction(() => document.querySelector("#origHd").getAttribute("aria-expanded") === "true", null, { timeout: 4000 });   // the phone sheet updates its tab one painted frame after the tap (cluck.js afterPaint); wait for it instead of asserting inside that frame
    assert.equal(await p.getAttribute("#origHd", "aria-expanded"), "true", "a tap on the FREE sticker works the card too");
    assert.equal(await p.isVisible("#cluck .orig-sol"), true);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, "no sideways scroll");
    assert.equal(await p.textContent("#cluck .cl-title"), "Cluck", "phone: H3a names Cluck (Lane 2)");
    await p.click("#cluck .cl-bar .cl-x");
    await p.route("**/explain", r => r.fulfill({ contentType: "text/plain", body: "QUACK. Pick a." }));   // Cluck's live stream, stubbed
    const told = p.waitForResponse(r => r.url().endsWith("/explain"));
    await pick(p, "b"); await told; await p.waitForTimeout(200);   // keep: observation window (the chip must not appear)
    assert.equal(await p.isHidden("#wish"), true, "phone + a snack, after a miss: no Cluck chip, the card is the one way in (TODO C)");
    await p.click("#origHd");
    await p.waitForFunction(() => /Pick a/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 6000 });
    assert.equal(await p.textContent("#cluck .cl-title"), "Cluck");
    assert.equal(await p.isVisible("#cluck .orig-sol"), true, "Cluck on top, the steps under him");
    await pc.close();
    const opc = await browser.newContext({ ui: "off", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await opc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    await opc.route("**/explain", r => r.fulfill({ contentType: "text/plain", body: "QUACK. Pick a." }));
    const op = await opc.newPage();
    await op.goto(BASE + "/#CALC1_S01"); await opened(op, "CALC1_S01");
    const oldTold = op.waitForResponse(r => r.url().endsWith("/explain"));
    await pick(op, "b"); await oldTold;
    await op.waitForSelector(".rbox .wchip", { state: "attached", timeout: 5000 });
    assert.equal(await op.isVisible(":is(#wish, .rbox) .wchip"), false, "old look phone + a snack, after a miss: no Cluck chip, the card is the one way in (TODO C)");
    await opc.close();
  });

  /* a fresh context: `page` already answered every real above (its sid's tries on the server + its done store), so there every
     option is disabled and a click can never land (it used to time out, swallowed, so the FX asserts below tested nothing) */
  await step("diet: no HUD node, no FX, no stem-rw key, no snack anywhere", async () => {
    const dc = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await dc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
      for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    const dp = await dc.newPage();
    await dp.goto(BASE + "/");
    await dp.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("stem-rw")) localStorage.removeItem(k); });
    await typeCode(dp, "DIET_BANK_RW12");
    await dp.waitForFunction(() => /stem-mode=diet/.test(document.cookie), null, { timeout: 4000 });
    await dp.reload();
    await dp.waitForFunction(() => /^CALC1_R/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await toggleList(dp); const o = await listOrder(dp); await toggleList(dp);
    assert.deepEqual([...o].sort(), ["CALC1_R01", "CALC1_R02", "CALC1_R03"]);
    await go(dp, "CALC1_R02");
    await watchFx(dp);
    await pick(dp, "b"); await pick(dp, "a");                                  // a wrong try, then the closing right one: sugar would pay +1, then 6 with the bells
    assert.deepEqual(await dp.evaluate(() => window.__drill.state.tries.map(t => [t.c, t.v])), [["b", "wrong"], ["a", "correct"]], "both picks were graded");
    await dp.waitForTimeout(1000);                                            // keep: observation window (diet must add no FX node a frame or so after a correct; no positive condition to wait on)
    assert.deepEqual(await dp.evaluate(() => window.__fxc), [], "no FX node in diet");
    assert.equal(await dp.$$eval("#rwHud, .fx-layer, .fx-ov", e => e.length), 0);
    assert.equal(await dp.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("stem-rw")).length), 0);
    assert.equal((await fetch(BASE + "/p/CALC1_S01.json", { headers: { cookie: "stem-mode=diet; stem-mode-v=2" } })).status, 404);
    await typeCode(dp, "SUGAR_BANK_RW12");
    await dp.waitForFunction(() => !/stem-mode=diet/.test(document.cookie), null, { timeout: 4000 });
    await dc.close();
  });

  await step("phone 390x844: the HUD is its own row under the nav, clear of the nav, the code bar and the Scratchpad button", async () => {
    const ph = await browser.newContext({ ui: "off", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await ph.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const p2 = await ph.newPage();
    await p2.goto(BASE + "/");
    await typeCode(p2, "BANK_RW12");
    await p2.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await go(p2, "CALC1_R01");
    await p2.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    const r = await rects(p2, ["#rwHud", "#qnav", "#dock", "#padFab"]);
    assert.ok(r[0] && r[1] && r[0].top >= r[1].bottom - 1, "under the nav row");
    for (const [i, name] of [[1, "nav"], [2, "dock"], [3, "Scratchpad button"]]) assert.ok(!overlap(r[0], r[i]), `HUD over the ${name}`);
    assert.ok(r[0].right <= 390 && r[0].left >= 0, "inside the page");
    assert.equal(await p2.evaluate(() => document.documentElement.scrollWidth), 390, "no sideways scroll");
    await ph.close();
  });

  await step("a wrong pick with a try left shakes once; the closing right pick does not pulse (T17b-1 one blink); reduced motion: nothing moves (Tony, Oct 6 TK1)", async () => {
    for (const rmode of ["no-preference", "reduce"]) {
      const cx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: rmode, serviceWorkers: "block" });
      await cx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
      const p5 = await cx.newPage();
      await p5.goto(BASE + "/#CALC1_R03"); await opened(p5, "CALC1_R03");
      await p5.evaluate(() => { window.__nudge = []; new MutationObserver(ms => { for (const m of ms) { const t = m.target; if (t.classList && t.classList.contains("opt"))
        for (const c of ["jolt", "pop"]) if (t.classList.contains(c)) window.__nudge.push([t.dataset.id, c, getComputedStyle(t).animationName]); } })
        .observe(document.querySelector("#q"), { subtree: true, attributes: true, attributeFilter: ["class"] }); });
      await rig(p5, [0.99]);
      await pick(p5, "c");
      await pick(p5, "a");
      await p5.waitForTimeout(900);   // keep: observation window (the closing right pick must pulse nothing; the classes land with the verdict, no later condition to wait on)
      const n = await p5.evaluate(() => window.__nudge);
      const first = c => n.find(x => x[1] === c);
      assert.ok(first("jolt") && first("jolt")[0] === "c", `wrong pick c got the shake (${rmode}): ${JSON.stringify(n)}`);
      assert.ok(!first("pop"), `the closing right pick pulses (${rmode}): ${JSON.stringify(n)}`);   // T17b-1 one blink: the labelled Next landing is the one motion after Check
      const names = n.map(x => x[2]);
      if (rmode === "reduce") assert.ok(names.every(x => x === "none"), `reduced motion: no animation (${names})`);
      else assert.ok(names.includes("opt-jolt"), `the shake plays (${names})`);
      await cx.close();
    }
  });

  await step("T37 onboarding: one toast per first event (right on the coin, a closed miss on the count, plain then humor, 3 in a row on the level star), per device", async () => {
    const oc = await browser.newContext({ ui: "off", viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
    await oc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
    const o = await oc.newPage();
    const tip = async (text, at) => {
      /* found and held in one in-page poll: the toast hides itself 2 s after it shows (app.js armToast) unless a pointer rests on it, and
         click() only moves the pointer after its stable wait (the .3 s toast-in), so harness lag could hide it before the tap landed */
      await o.waitForFunction(t => { const e = document.querySelector("#toast"), ok = e?.classList.contains("on") && e.textContent === t;
        if (ok) e.dispatchEvent(new PointerEvent("pointerenter")); return ok; }, text, { timeout: 8000 })
        .catch(async e => { throw new Error(e.message + " | want " + text + " | got " + await o.$eval("#toast", t => t.className + " " + t.textContent)); });
      const [t, a] = await rects(o, ["#toast", at]);
      const mid = await o.$eval("#toast", t => parseFloat(t.style.left) + parseFloat(getComputedStyle(t).getPropertyValue("--px")));
      assert.ok(Math.abs(mid - (a.left + a.width / 2)) < 2 && t.top >= a.bottom, "caret on " + at + " " + JSON.stringify([t, a, mid]));
      await o.click("#toast");                                                  // tap closes it (STYLE §3)
    };
    const seen = b => o.evaluate(b => localStorage.getItem("stem-ob-rw-" + b), b);
    await o.goto(BASE + "/"); await typeCode(o, "BANK_RW12");
    await o.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await go(o, "CALC1_R01"); await rig(o, [0.5, 0.99]); await pick(o, "a");
    await tip("Points always go up and never let you down.", "#rwCoin");
    assert.equal(await seen("right"), "1");
    await go(o, "CALC1_R02"); await pick(o, "b");
    await o.waitForTimeout(1200);   // keep: observation window (a try left must toast nothing; no positive condition to wait on, the assert below is the check)
    assert.equal(await o.$eval("#toast", t => t.classList.contains("on")), false, "a try left: nothing up there (C12)");
    await pick(o, "c");
    await tip("Did an oopsie or two? Your progress is safe!", "#rwHud .rw-streak");
    await go(o, "CALC1_S01"); await pick(o, "b"); await pick(o, "c");
    await tip("Double whammy! That's OK, happens to the best of us.", "#rwHud .rw-streak");
    await go(o, "CALC1_S02"); await pick(o, "b"); await pick(o, "c");
    await tip("They say third time's the charm, QUACKK—", "#rwHud .rw-streak");
    assert.equal(await seen("miss"), "3");
    await o.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith("stem-rw:")); const s = JSON.parse(localStorage.getItem(k)); s.streak = 2; s.lastBurst = Date.now(); localStorage.setItem(k, JSON.stringify(s)); });
    await go(o, "CALC1_R03"); await rig(o, [0.5, 0.99]); await pick(o, "a");
    await tip("THREE STREAK! See your progress here.", "#rwHud .rw-star");
    assert.equal(await o.$$eval(".fx-toast", e => e.length), 0, "the onboarding line replaces the 3 cracked note");
    assert.equal(await seen("three"), "1");
    await oc.close();
  });

  await step("reduced motion: a correct answer pays but makes no particles", async () => {
    const rm = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block" });
    await rm.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const p3 = await rm.newPage();
    await p3.goto(BASE + "/#CALC1_R02"); await opened(p3, "CALC1_R02");
    await watchFx(p3);
    await rig(p3, [0.5, 0.99]);
    await pick(p3, "a");
    await p3.waitForFunction(() => window.Rewards.state().xp > 0, null, { timeout: 4000 });
    assert.equal(await p3.$$eval(".fx-sp, .fx-fly, .fx-ring", e => e.length), 0);
    await rm.close();
  });

  await step("flow C: a correct with a drop AND a level up: one overlay, the reels inside it, done in <= 2.5 s; Enter under it never reaches Next; -> closes it, then -> goes Next", async () => {
    const lc = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: "block" });
    await lc.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
      for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    const lp = await lc.newPage();
    await lp.goto(BASE + "/"); await typeCode(lp, "BANK_RW12");
    await lp.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await go(lp, "CALC1_R02");
    await lp.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    await lp.evaluate(() => { const k = "stem-rw:BANK_RW12"; const s = JSON.parse(localStorage.getItem(k) || "{}"); s.xp = 70; s.cv = 2; s.lastBurst = 0; localStorage.setItem(k, JSON.stringify(s)); });
    await lp.reload(); await opened(lp, "CALC1_R02"); await lp.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    await lp.evaluate(() => { window.__ov = []; new MutationObserver(ms => { for (const m of ms) { for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList?.contains("fx-ov")) window.__ov.push({ cls: n.className, t0: performance.now(), reels: 0 });
      for (const n of m.removedNodes) if (n.nodeType === 1 && n.classList?.contains("fx-ov")) { const o = window.__ov.find(x => x.cls === n.className && !x.t1); if (o) o.t1 = performance.now(); } } }).observe(document.body, { childList: true }); });
    await appSettled(lp);
    await rig(lp, [0, 0, 0, 0]);                                                // 14 XP (84: level 2), a common drop
    const h0 = await lp.evaluate(() => location.hash);
    await lp.click('#q .opt[data-id="a"]'); await lp.focus('#q .opt[data-id="a"]'); await lp.keyboard.press("Enter");   // Enter = Check
    await lp.waitForSelector(".fx-ov.fx-levelup", { timeout: 8000 });
    assert.equal(await lp.$$eval(".fx-ov.fx-levelup .fx-slots", e => e.length), 1, "the reels are not inside the level-up overlay");
    assert.equal(await lp.$$eval(".fx-ov", e => e.length), 1);
    await lp.waitForSelector("#q .nx", { state: "attached" });
    await lp.evaluate(() => document.querySelector("#q .nx").focus());
    for (let i = 0; i < 3; i++) await lp.keyboard.press("Enter");
    await lp.waitForTimeout(300);                                                          // keep: observation window (the Enter presses under the overlay must not reach Next; the key handler is synchronous, the assert below is the check)
    assert.equal(await lp.evaluate(() => location.hash), h0, "Enter under the overlay reached Next");
    await lp.waitForFunction(() => !document.querySelector(".fx-ov"), null, { timeout: 6000 });
    const ov = await lp.evaluate(() => window.__ov);
    assert.equal(ov.length, 1, "more than one overlay on one answer: " + JSON.stringify(ov));
    assert.ok(ov[0].t1 - ov[0].t0 <= 2500, `the level-up beat took ${Math.round(ov[0].t1 - ov[0].t0)} ms`);
    assert.equal(await lp.$$eval(".fx-toast", e => e.length), 0, "a banner after the level-up overlay (two beats)");
    await lp.focus("#q .nx"); await lp.keyboard.press("Enter"); await lp.waitForTimeout(400);   // keep: observation window (one Enter on Next must not advance; no positive condition to wait on, the assert below is the check)
    assert.equal(await lp.evaluate(() => location.hash), h0, "Enter pressed Next");
    /* a fresh overlay (a level-up burst by hand): the first -> only closes it, the next -> goes Next */
    await lp.evaluate(() => { window.FX.burst("levelup", { title: "LEVEL UP", sub: "LEVEL 3", drop: "rare" }); });
    await lp.waitForSelector(".fx-ov.fx-levelup");
    await lp.evaluate(() => document.body.focus());
    await lp.keyboard.press("ArrowRight");
    await lp.waitForFunction(() => !document.querySelector(".fx-ov"), null, { timeout: 3000 });
    assert.equal(await lp.evaluate(() => location.hash), h0, "the -> that closed the overlay also went Next");
    await lp.keyboard.press("ArrowRight");
    await lp.waitForFunction(h => location.hash !== h, h0, { timeout: 4000 });
    const h1 = await lp.evaluate(() => location.hash);
    await lp.keyboard.press("ArrowLeft");
    await lp.waitForFunction(h => location.hash !== h, h1, { timeout: 4000 });
    await lc.close();
  });

  await step("reduced motion: the players still show, muted and playing, and the link hides / shows them (Tony, Oct 6: it was a dead click)", async () => {
    const rm = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block" });
    await rm.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); } catch { /* */ } });
    const p4 = await rm.newPage();
    await p4.goto(BASE + "/#CALC1_S01"); await opened(p4, "CALC1_S01");
    await p4.waitForSelector("#work > #rot.docked:not([hidden])", { timeout: 4000 });
    const st = () => p4.$eval("#rot", e => [e.classList.contains("stashed"), e.querySelector(".rot-link").textContent]);
    assert.deepEqual(await st(), [false, "Hide curated brainrot"], "shown by default");
    assert.ok(await p4.$$eval("#rot iframe", fs => fs.every(f => /[?&]autoplay=1&mute=1&/.test(f.src || f.dataset.src))), "muted autoplay");
    await p4.click("#rot .rot-link");
    assert.deepEqual(await st(), [true, "Show curated brainrot"], "hidden");
    await p4.click("#rot .rot-link");
    assert.deepEqual(await st(), [false, "Hide curated brainrot"], "Show works");
    await rm.close();
  });
  /* W88 (todo 85, Tony #38): the stage line left the top bar for one anchored toast in the question area. At 0 done C1 hid the boxed
     count chip, so the unboxed stage line was the bar's last item, 8px from Prev, at every desktop width ("evel 2", the goal post read as a cursor) */
  const fresh = async (w, h = 800, o = {}) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", ...o });
    await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
      for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    const p = await c.newPage();
    await p.goto(BASE + "/#BANK_RW12");                                         // the bank: List · XP · Prev / Next in the bar
    await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await p.waitForSelector("#rwHud:not([hidden])", { state: "attached" });
    return [c, p];
  };
  await step("BUG-MASTERY: rewardGo feeds Rewards.mastery(): a closed miss on a template starts its track; a right on a twin counts it", async () => {
    const [c, p] = await fresh(1280);
    await p.evaluate(() => { window.__mt = []; const M = window.Rewards.mastery; window.Rewards.mastery = ev => { window.__mt.push({ ...ev }); return M(ev); }; });
    await go(p, "CALC1_R01");
    await pick(p, "b"); await pick(p, "c");                                     // both tries wrong: the question closes as a miss
    await p.waitForFunction(() => window.__mt.length > 0, null, { timeout: 4000 }).catch(() => { /* asserted below */ });
    const mt = await p.evaluate(() => window.__mt);
    assert.ok(mt.some(e => e.type === "miss" && e.tpl === "CALC1_R01"), "mastery got the miss: " + JSON.stringify(mt));
    await c.close();
  });

  const hudFit = p => p.evaluate(() => {
    const vis = e => e && e.checkVisibility(), r = e => e.getBoundingClientRect(), hud = document.querySelector("#rwHud"), H = r(hud), bad = [];
    const items = [...hud.children].filter(e => !e.matches(".rw-tap") && vis(e)), prev = document.querySelector("#qprev");
    if (vis(hud.querySelector(".rw-won"))) bad.push("the stage line is still in the bar");
    const last = items[items.length - 1], L = last.matches(".rw-lvl") ? r(last.querySelector(".rw-to:not([hidden])") && vis(last.querySelector(".rw-to")) ? last.querySelector(".rw-to") : last) : r(last);
    if (vis(prev) && r(prev).left - L.right < 16) bad.push(`${last.className} ends ${Math.round(r(prev).left - L.right)}px from Prev (< 16)`);
    for (const t of hud.querySelectorAll(".rw-num, .rw-star b, .rw-to")) if (vis(t)) {
      const T = r(t);
      if (t.scrollWidth > t.clientWidth + 1 || T.left < H.left - 1 || T.right > H.right + 1) bad.push(`${t.className || t.tagName} clipped ${Math.round(T.left)}-${Math.round(T.right)} in ${Math.round(H.left)}-${Math.round(H.right)}`);
      const body = t.closest(".rw-lvl-body"); if (body && (T.left < r(body).left - 1 || T.right > r(body).right + 1)) bad.push("the level words overflow their slot");
    }
    return bad;
  });
  await step("families met (W103c): a bank without exam families (BANK_RW12) has no Families met row in the popover, nor in the spoken label", async () => {
    const [c, p] = await fresh(1280);
    await p.evaluate(() => document.querySelector("#rwPop").showPopover());
    const t = await p.evaluate(() => [document.querySelector("#rwPop").textContent, document.querySelector("#rwHud").getAttribute("aria-label"), !!document.querySelector("#rwPop .rw-fam")]);
    await c.close();
    assert.match(t[0], /Easy ones/, "the popover rendered");
    assert.deepEqual([/Families/i.test(t[0]), /famil/i.test(t[1]), t[2]], [false, false, false]);
  });
  await step("families met (W103c): the popover, one row taller, still ends inside a landscape phone (844x390, 667x375); its last line scrolls into view", async () => {
    const bad = [];
    for (const [w, h] of [[844, 390], [667, 375]]) {
      const [c, p] = await fresh(w, h, { ui: "off" });
      await p.evaluate(() => window.Rewards.families({ met: 17, of: 20 }));   // a family bank's row (the count itself: tests/mock.pw.mjs)
      await p.click("#rwHud .rw-tap"); await p.waitForSelector("#rwPop:popover-open");
      const r = await p.evaluate(() => { const P = document.querySelector("#rwPop"), b = P.getBoundingClientRect(), won = P.querySelector(".rw-pop-won");
        won.scrollIntoView({ block: "nearest" }); const W = won.getBoundingClientRect();
        return { bottom: Math.round(b.bottom), ih: innerHeight, row: !!P.querySelector("dd.rw-fam"), won: W.bottom <= b.bottom + 1 && W.top >= b.top - 1 }; });
      if (!r.row) bad.push(`${w}x${h}: no row`);
      if (r.bottom > r.ih) bad.push(`${w}x${h}: the popover ends at ${r.bottom} > ${r.ih}`);
      if (!r.won) bad.push(`${w}x${h}: the stage line cannot be scrolled into the popover`);
      await c.close();
    }
    assert.deepEqual(bad, []);
  });
  await step("W88 HUD fit: at 0 done the bar has no stage line, its last item keeps >= 16px from Prev and no word is clipped, 1024 / 1280 / 1440 / 1920, list shut and open", async () => {
    const bad = [];
    for (const w of [1024, 1280, 1440, 1920]) {
      const [c, p] = await fresh(w, 800, { ui: "off" });
      for (const b of await hudFit(p)) bad.push(w + ": " + b);
      await toggleList(p); await settled(p);
      for (const b of await hudFit(p)) bad.push(w + " list open: " + b);
      await c.close();
    }
    assert.deepEqual(bad, []);
  });

  /* Tony #38: one toast per landmark crossed (25 / 50 / 75 + the start and done lines), in the question area, never in the bar; d1: no icon,
     the words and the bar share one left edge, a centred close, an 8px finish dot; the bar fills from the last landmark to this one */
  const conquer = (p, tpl) => p.evaluate(t => { const R = window.Rewards; R.mastery({ type: "miss", tpl: t, b: false }); R.mastery({ type: "repair_done", tpl: t });
    return R.mastery({ type: "twin_a", tpl: t, ok: true }).newly; }, tpl);
  const toastNow = p => p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && !t.getAnimations({ subtree: true }).length && t.dataset.done === "1" ? t.querySelector(".stoast-t").textContent : false; }, null, { timeout: 9000 }).then(h => h.jsonValue());
  await step("W88 landmarks: quarters; the start line, then one toast per landmark (1 / 2 / 3 / 4 of 4), anchored in the question column, under the bar", async () => {
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const [c, p] = await fresh(w, h, { ui: "off", ...(w < 600 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
      assert.equal(await toastNow(p), "Ready when you are.", w + ": the start line");
      await p.evaluate(() => window.Rewards.config({ goal: 4 }));
      const seen = [];
      for (const [tpl, line] of [["Q1", "1 question done. Quack on!"], ["Q2", "Halfway there!"], ["Q3", "Only 1 to go, you got this!"], ["Q4", "🎉 All done!"]]) {
        await p.evaluate(() => window.stemToast && window.stemToast.clear());
        await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
        assert.ok(await conquer(p, tpl), tpl + " conquered");
        const got = await toastNow(p); seen.push(got);
        assert.equal(got, line, w + " " + tpl);
        const g = await p.evaluate(() => { const r = q => document.querySelector(q)?.getBoundingClientRect(), t = r(".stoast.on"), x = r(".stoast.on .stoast-x"), tx = r(".stoast.on .stoast-t"), bar = r(".stoast.on .stoast-bar");
          return { t, x, tx, bar, hud: r("#rwHud"), col: r("#freeze"), p: getComputedStyle(document.querySelector(".stoast.on .stoast-bar i")).getPropertyValue("--p").trim(), vw: innerWidth }; });
        assert.ok(g.t.left >= g.col.left - 1 && g.t.right <= g.col.right + 1 && g.t.right <= g.vw, `${w} ${tpl}: in the question column ${JSON.stringify([g.t, g.col])}`);
        assert.ok(!overlap(g.t, g.hud), w + " " + tpl + ": not over the HUD");
        assert.ok(Math.abs(g.tx.left - g.bar.left) < 1, "d1: words and bar share one left edge");
        assert.ok(Math.abs((g.x.top + g.x.bottom) / 2 - (g.t.top + g.t.bottom) / 2) < 2, "d1: the close button is centred");
        assert.equal(+g.p, +tpl.slice(1) / 4, "the bar ends at this landmark");
        /* r4 (cluck-rise, easy): it never lies on a live control (Check, Next, a choice, the duck) */
        assert.deepEqual(await p.evaluate(() => { const t = document.querySelector(".stoast.on").getBoundingClientRect();
          return [...document.querySelectorAll("button, a[href], input, textarea, select, [role=button], .opt, .ck-say")].filter(e => !e.closest(".stoast") && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
            .filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }).map(e => e.id || e.className); }), [], w + " " + tpl + ": over a control");
      }
      assert.equal(await p.evaluate(() => window.Rewards.stage(10, 20) + "|" + window.Rewards.stage(9, 20) + "|" + window.Rewards.stage(15, 20)),
        "Halfway there!|9 questions done. Quack on!|Only 5 to go, you got this!", "quarters, not thirds");
      await c.close();
    }
  });

  /* Tony 15:4x PT (Windows laptop): the drop banner / sticker words were blurry. A rotated box (or one an animation's fill holds at an
     identity matrix) is painted on its own layer and loses subpixel AA, so at rest every reward sticker's words sit on an untransformed box;
     the tilt lives on a ::before card behind them. */
  await step("W88 blur: at rest the drop banner, the slots card, the FREE sticker, the plate and the stage toast carry no transform on their words; the toast sits on whole px", async () => {
    const [c, p] = await fresh(1280, 800, { ui: "off" });
    const rest = await p.evaluate(() => ["fx-toast", "fx-slots", "rw-free", "fx-plate"].map(k => {
      const d = document.body.appendChild(document.createElement("div")); d.className = "rw-skin " + k; d.textContent = "QUACK";
      const v = getComputedStyle(d).transform; d.remove(); return k + ":" + v; }));
    assert.deepEqual(rest, ["fx-toast:none", "fx-slots:none", "rw-free:none", "fx-plate:none"]);
    await toastNow(p);
    const t = await p.evaluate(() => { const e = document.querySelector(".stoast.on"), w = e.querySelector(".stoast-t"), r = w.getBoundingClientRect();
      return { tf: getComputedStyle(e).transform + "," + getComputedStyle(w).transform, anim: e.getAnimations({ subtree: true }).length, r: [r.left, r.top, e.getBoundingClientRect().left, e.getBoundingClientRect().top] }; });
    assert.equal(t.tf, "none,none", "the words rest untransformed");
    assert.equal(t.anim, 0, "no animation holds the card");
    assert.ok(t.r.every(Number.isInteger), "whole px " + t.r);
    await c.close();
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
