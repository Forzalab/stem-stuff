// W137 expression answers v1 (todo 137, brain _files/w137; serve.py EXPR_MODE, expr.py, app.js xPreview / xDiag): on an Exam 3 bank with
// EXPR_MODE=1, a miss on a typed num answer turns the box into "type your whole working"; a bare number then gets that prompt (no try), a
// syntax slip a friendly line (no try); the working renders live under the box with its own value dim "(= ...)"; a wrong working opens
// Cluck with the 6 moves (L3 from a fake Claude on a local port) and underlines the off span. EXPR_MODE off: today's box.
// 390x844, 1440x900, 1366x768. Starts its own serve.py (two: flag on / off) + the fake Claude:   node tests/expr.pw.mjs [port] [shotDir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createServer as tcp } from "node:net";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const free = () => new Promise(res => { const s = tcp().listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const PORT = +(process.argv[2] || 8851), OFFP = await free(), FAKE = await free(), SHOTS = process.argv[3] || "";
const TMP = mkdtempSync(join(tmpdir(), "expr-")), BANKS = join(TMP, "banks");
const GOLD = "Sqrt(7^2+8.5^2+1.5^2)*30*(2*Pi)/60";
const FORM = "(2*3.0^2+3*3.0^2+5*3.0^2+6*3.0^2)*(30*2*pi/60)";
const ANS = String(144 * 30 * 2 * Math.PI / 60);
const body = md => [{ type: "text", md }];
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_P3X.json"), JSON.stringify({ v: 20261022, problems: [
  { code: "PHYS_XG1", title: "Practice: spinning frame", type: "num", answer: ANS, form: FORM, tol: 0.01,
    body: body("Four particles ($m_1..m_4$ = 2, 3, 5, 6 kg) sit on the corners of a frame $2a \\times 2b$, $a$ = 3.0 m, $b$ = 7.0 m. It turns about the y axis through its centre and speeds up by 30 rev/min each second. Find the torque, in N·m.") },
  { code: "PHYS_XG2", title: "Practice: lift piston", type: "num", answer: String(900 * 9.8 / (Math.PI * 0.64)), form: "900*9.8/(pi*0.8^2)", tol: 0.01,
    body: body("A 900 kg crate sits on a piston of radius 0.8 m. Find the pressure, in Pa.") },
  { code: "PHYS_XH1", title: "Practice: how num", type: "num", answer: "9", tol: 0.01, how: "Give a number in N.", body: body("Find $3\\times 3$.") },
  { code: "PHYS_XH2", title: "Practice: how expr", type: "expr", var: "x", answer: "2*x", how: "Type a formula in x.", body: body("Differentiate $x^2$.") },
] }));
/* the fake Claude (Messages API, non-stream): the L3 diagnosis as structured JSON text, the golden answer's shape */
const L3 = { family: null, concept: "perpendicular distance to the axis", confidence: 0.9, student_view: {
  affirm: [{ span: "30*(2*Pi)/60", what: "α part" }], off: { span: "Sqrt(7^2+8.5^2+1.5^2)", what: "the square root" },
  explain_each: ["7", "8.5", "1.5"], recall: { rule: "moment of inertia rule for point masses", decider: "The axis is y." },
  next: "Write I_y as a sum with four terms, one term per mass.", guard: "Keep the square root out of it." } };
let fakeCalls = 0;
const fake = createServer((req, res) => {
  let b = ""; req.on("data", c => { b += c; });
  req.on("end", () => {
    fakeCalls++;
    const j = JSON.parse(b || "{}");
    const ok = j.output_config?.format?.type === "json_schema" && j.model === "claude-sonnet-5-6";
    res.writeHead(ok ? 200 : 400, { "content-type": "application/json" });
    res.end(JSON.stringify(ok ? { content: [{ type: "text", text: JSON.stringify(L3) }], stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 200 } } : { error: "bad request shape" }));
  });
}).listen(FAKE);
const env = on => ({ ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_P3X", STEM_FRONT_TITLE: "Exam 3", STEM_TRIES: join(TMP, `tries-${on}.json`),
  EXPR_MODE: on ? "1" : "", CLAUDE_API: "fake", CLAUDE_BASE: `http://localhost:${FAKE}`, OPENROUTER_API_KEY: "", KV_REST_API_URL: "", KV_REST_API_TOKEN: "" });
const srvs = [spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: env(true), stdio: "ignore" }),
  spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(OFFP)], { env: env(false), stdio: "ignore" })];
for (const p of [PORT, OFFP]) await serverUp(`http://localhost:${p}`);

let fails = 0;
async function step(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = (page, c) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), c, { timeout: 8000 });
const nTries = page => page.evaluate(() => window.__drill.state.tries.length);
async function send(page, v) {
  await page.fill("#ans", v);
  await page.waitForFunction(() => !document.querySelector("#ansGo").disabled);
  const r = page.waitForResponse(r => r.url().endsWith("/check"));
  await page.click("#ansGo");
  return (await r).json();
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + ".png") }); };
/* the floating label fades in / out over 150 ms (app.css .ff > .fl): its opacity IS the state, so wait on it, never a sleep */
const labelUp = (page, want) => page.waitForFunction(want => {
  const el = document.querySelector("#ff .fl");
  return !!el && (parseFloat(getComputedStyle(el).opacity) > 0.5) === want;
}, want, { timeout: 5000 });
/* the grey hint line steps aside while the label floats (app.css #q:has(.ff input...) > .how), no transition: wait on its display */
const hintBack = page => page.waitForFunction(() => getComputedStyle(document.querySelector("#q .how")).display !== "none", null, { timeout: 5000 });

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  for (const [w, h] of [[390, 844], [1440, 900], [1366, 768]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
    const page = await ctx.newPage(), errs = [];
    page.on("pageerror", e => errs.push(String(e)));
    const BASE = `http://localhost:${PORT}`;

    await step(`${w}: first try is a number, as today; the miss turns the box to the whole working`, async () => {
      await page.goto(`${BASE}/#PHYS_XG1`); await opened(page, "PHYS_XG1");
      const r = await send(page, "34.9");
      assert.equal(r.verdict, "wrong"); assert.equal(r.exprMode, true);
      await page.waitForFunction(() => document.querySelector("#xline")?.textContent.startsWith("Type your whole working"));
      assert.equal(await page.getAttribute("#ans", "placeholder"), "Type your whole working, e.g. 2.5*9.8/(pi*0.4^2)");
    });
    await step(`${w}: a bare number gets the prompt, not a grade (no try used)`, async () => {
      const n = await nTries(page), r = await send(page, "67.9");
      assert.equal(r.verdict, "expr_needed");
      await page.waitForFunction(() => document.querySelector("#xline.nudge"));
      assert.equal(await nTries(page), n, "a bare number was counted as a try");
      await shot(page, `expr-${w}-prompt`);
    });
    await step(`${w}: a syntax slip is a friendly line, never a try`, async () => {
      const n = await nTries(page), r = await send(page, "900*9.8/(pi0.8^2)");
      assert.equal(r.verdict, "unparsed");
      assert.match(await page.textContent("#xline"), /Put \*/);
      assert.equal(await nTries(page), n);
    });
    await step(`${w}: the working renders live with its own value, dim; never the answer`, async () => {
      await page.fill("#ans", "");
      await page.type("#ans", GOLD, { delay: 0 });
      await page.waitForFunction(() => document.querySelector("#preview .xval"));
      const t = await page.textContent("#preview .xval");
      assert.equal(t, "(= 34.91)");
      assert.ok(await page.$("#preview .xexpr .katex"), "the working is not rendered");
      assert.ok(!(await page.textContent("#preview")).includes("452"), "the right answer showed");
      const op = await page.$eval("#preview .xval", e => +getComputedStyle(e).opacity);
      assert.ok(op < 1, "the value is not dim");
      await shot(page, `expr-${w}-live`);
    });
    await step(`${w}: a wrong working opens Cluck with the 6 moves (L3) and underlines the off span`, async () => {
      const r = await send(page, GOLD);
      assert.equal(r.verdict, "wrong"); assert.equal(r.diag.pending, true);
      await page.waitForFunction(() => /Keep the square root out of it/.test(document.querySelector("#cluck")?.textContent || ""), null, { timeout: 8000 });
      const txt = (await page.textContent("#cluck")).replace(/\s+/g, " ");
      const order = ["α part is right", "square root is the part that's off", "the 7, the 8.5, and the 1.5", "The axis is y.", "Write I_y as a sum", "Keep the square root out of it."];
      const at = order.map(s => txt.indexOf(s));
      assert.ok(at.every(i => i >= 0), "a move is missing: " + JSON.stringify(at));
      assert.deepEqual([...at].sort((a, b) => a - b), at, "the moves are out of order");
      assert.equal(await page.$eval("#cluck", e => !e.hidden && e.getBoundingClientRect().height > 0), true, "Cluck did not open");
      assert.ok(await page.$("#preview .xoff"), "no underline on the off span");
      assert.match(await page.textContent("#preview .xoff"), /7/);
      assert.ok(!txt.includes("144") && !txt.includes("452") && !txt.includes("3.0"), "a key number leaked");
      await page.waitForFunction(() => { const x = document.querySelector("#cluck .wtext"); return !!x && !x.classList.contains("wrun") && !x.querySelector(".wcaret"); }, null, { timeout: 5000 });   // the reply finished typing (cluck.js wishFrame: .wrun off, no caret)
      await shot(page, `expr-${w}-cluck`);
    });
    await step(`${w}: no page errors, no sideways scroll`, async () => {
      assert.deepEqual(errs, []);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "the page scrolls sideways");
    });
    await ctx.close();
  }

  await step("L3 asked once per (item, working) (cache), with the structured-output request shape", async () => {
    assert.equal(fakeCalls, 1);
  });

  await step("EXPR_MODE off: today's box (a second number is graded, no prompt, no exprMode)", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${OFFP}/#PHYS_XG2`); await opened(page, "PHYS_XG2");
    const r1 = await send(page, "1"); assert.equal(r1.verdict, "wrong"); assert.equal("exprMode" in r1, false);
    await page.waitForFunction(() => !document.querySelector("#ansGo").hidden || document.querySelector("#ff.bad"));
    const r2 = await send(page, "2"); assert.equal(r2.verdict, "wrong"); assert.equal(r2.triesLeft, 0); assert.equal("diag" in r2, false);
    assert.equal(await page.locator("#xline").count(), 0);
    await ctx.close();
  });
  /* bug 7 (Nov 6): the live preview shows a number as typed. math.js toTex printed 222222 as 2.22222·10^{+5} (upperExp 5) */
  await step("EXPR_MODE off: the preview shows numbers as typed (222222 stays 222222, 3.5 stays 3.5, a typed 1.2e-7 keeps its 10^)", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${OFFP}/#PHYS_XG2`); await opened(page, "PHYS_XG2");
    const pv = async v => { await page.fill("#ans", v); await page.waitForSelector("#preview .katex"); return page.$eval("#preview annotation", e => e.textContent); };
    const big = await pv("222222");
    assert.ok(big.includes("222222") && !big.includes("10^"), "222222 previews as " + big);
    assert.equal((await pv("3.5")).trim(), "3.5");
    assert.match(await pv("1.2e-7"), /10\^/, "a typed e-number still reads as ·10^");
    assert.ok((await pv("222222*x")).includes("222222"), "a big number inside a formula previews as typed");
    await ctx.close();
  });
  /* v49 (Tony, Nov 3 18:14): Material floating label. Empty + no focus: the placeholder inside. Focus, or text in it: a SHORTER label sits on
     the top border (the placeholder goes); blur while empty: back inside */
  await step("old look 393 answer box: the placeholder floats onto the border as a shorter label on focus / with text, back on blur when empty", async () => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce", ui: "off" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${OFFP}/#PHYS_XG2`); await opened(page, "PHYS_XG2");
    const read = () => page.evaluate(() => {
      const ff = document.querySelector("#ff"), fl = ff.querySelector(".fl"), inp = document.querySelector("#ans");
      if (!fl) return { fl: null };
      const r = fl.getBoundingClientRect(), b = ff.getBoundingClientRect(), cs = getComputedStyle(fl);
      return { fl: fl.textContent, ph: inp.placeholder, shown: +cs.opacity > 0.5 && cs.visibility !== "hidden", onBorder: Math.abs((r.top + r.bottom) / 2 - b.top) <= 3,
        phColor: getComputedStyle(inp, "::placeholder").color };
    });
    const rest = await read();
    assert.ok(rest.fl, "a floating label: " + JSON.stringify(rest));
    assert.equal(rest.fl, rest.ph, "the border label is the placeholder text (Tony, Nov 4)");
    assert.equal(rest.shown, false, "the label shows at rest: " + JSON.stringify(rest));
    await page.focus("#ans"); await labelUp(page, true);
    const foc = await read();
    assert.ok(foc.shown && foc.onBorder, "focus: the label is not on the border " + JSON.stringify(foc));
    assert.match(foc.phColor, /rgba\(.*, 0\)|transparent/, "focus: the placeholder still shows inside " + JSON.stringify(foc));
    await page.evaluate(() => document.activeElement.blur()); await labelUp(page, false);
    assert.equal((await read()).shown, false, "blur, empty: the label stays up");
    await page.fill("#ans", "12"); await page.evaluate(() => document.activeElement.blur()); await labelUp(page, true);
    const kept = await read();
    assert.ok(kept.shown && kept.onBorder, "blur with text: the label left the border " + JSON.stringify(kept));
    await ctx.close();
  });
  /* Tony, Nov 4: the floating label IS the placeholder; the grey hint line hides while the label floats; one line, clear of Check, at 390 */
  for (const code of ["PHYS_XH1", "PHYS_XH2"]) await step("old look 390 floating label = placeholder, hint hides while it floats, label clear of Check: " + code, async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce", ui: "off" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${OFFP}/#${code}`); await opened(page, code);
    const read = () => page.evaluate(() => {
      const fl = document.querySelector("#ff .fl"), how = document.querySelector("#q .how"), go = document.querySelector("#ansGo").getBoundingClientRect(), r = fl.getBoundingClientRect();
      return { fl: fl.textContent, ph: document.querySelector("#ans").placeholder, howShown: getComputedStyle(how).display !== "none", right: r.right, goLeft: go.left, h: r.height, ell: getComputedStyle(fl).textOverflow };
    });
    assert.equal((await read()).howShown, true, "idle: the hint shows");
    const sh = n => (SHOTS && code === "PHYS_XH1") ? page.screenshot({ path: join(SHOTS, `fl-${n}-390.png`) }) : null;
    await sh("idle");
    await page.focus("#ans"); await labelUp(page, true); await sh("focus");
    const f = await read();
    assert.equal(f.fl, f.ph, "label text is the placeholder: " + JSON.stringify(f));
    assert.equal(f.howShown, false, "focus: the hint is hidden");
    assert.ok(f.right <= f.goLeft, "label right edge clear of Check: " + JSON.stringify(f));
    assert.equal(f.ell, "ellipsis"); assert.ok(f.h < 24, "one line: " + JSON.stringify(f));
    await page.fill("#ans", "12"); await labelUp(page, true); await sh("typed"); await page.fill("#ans", "");
    await page.fill("#ans", "12"); await labelUp(page, true); await sh("typed"); await page.fill("#ans", "");
    await page.evaluate(() => document.activeElement.blur()); await hintBack(page);
    assert.equal((await read()).howShown, true, "blur, empty: the hint is back");
    await ctx.close();
  });
  /* TQ-F203BB: v7 has no floating caption (verdict-v7.css, Tony Nov 15) and an empty field (strip.css: its placeholder is transparent); the hint line under it tells what to type */
  for (const code of ["PHYS_XH1", "PHYS_XH2"]) await step("v7 390 answer box: no floating caption, an empty field with the hint line under it, also after typing: " + code, async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${OFFP}/#${code}`); await opened(page, code);
    const read = () => page.evaluate(() => { const i = document.querySelector("#ans");
      return { v7: document.documentElement.classList.contains("ui-v7"), fl: !!document.querySelector("#ff .fl")?.getClientRects().length, ph: i.placeholder, phColor: getComputedStyle(i, "::placeholder").color, value: i.value, how: [...document.querySelectorAll("#freeze .how, #freeze .phow, #q .how, #q .phow")].some(e => e.getClientRects().length && e.textContent.trim()) }; });
    const rest = await read();
    assert.ok(rest.v7, "not on v7");
    assert.ok(!rest.fl && /rgba\(.*, 0\)|transparent/.test(rest.phColor) && rest.how, "rest: an empty field, the hint line under it " + JSON.stringify(rest));
    await page.focus("#ans");
    assert.equal((await read()).fl, false, "focus: a floating caption");
    await page.fill("#ans", "12");
    const typed = await read();
    assert.equal(typed.fl, false, "typed: a floating caption");
    assert.equal(typed.value, "12");
    await ctx.close();
  });
  await step("390 verdict boxes: placeholder + label gone; edit after a miss brings the label back; during the wait the x stays up and the arrow glyph steps aside", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    let page = await ctx.newPage();
    await page.clock.install();                                   // the second try waits 10 s (retry-wait.pw.mjs): fast-forwarded below
    await page.goto(`http://localhost:${OFFP}/#PHYS_XH1`); await opened(page, "PHYS_XH1");
    const st = () => page.evaluate(() => { const ff = document.querySelector("#ff"), fl = ff.querySelector(".fl"), vk = ff.querySelectorAll(".vk"), go = document.querySelector("#ansGo");
      return { fl: +getComputedStyle(fl).opacity, ph: getComputedStyle(ff.querySelector("input"), "::placeholder").color, marks: vk.length, vkShown: !!vk[0] && getComputedStyle(vk[0]).display !== "none",
        bad: ff.classList.contains("bad"), cue: ff.classList.contains("cue"), arrow: !go.hidden && getComputedStyle(go).display !== "none", glyph: getComputedStyle(go.querySelector(".ico")).visibility }; });
    const shot = n => SHOTS ? page.screenshot({ path: join(SHOTS, `fl-${n}-390.png`) }) : null;
    const hidden = o => o.fl === 0 && /rgba\(.*, 0\)|transparent/.test(o.ph);
    await page.fill("#ans", "1"); await page.click("#ansGo");
    await page.waitForFunction(() => document.querySelector("#ff .vk")); await labelUp(page, false);
    let o = await st(); assert.ok(hidden(o) && o.arrow && o.vkShown && o.glyph === "hidden" && o.marks === 1, "wrong: label+placeholder gone; the 10 s wait keeps the Check up as the sweep, the x shown, the arrow glyph hidden (Tony Nov 7, A) " + JSON.stringify(o)); await shot("wrong");
    await page.fill("#ans", "12"); await labelUp(page, true);
    o = await st(); assert.ok(o.fl > 0.5 && !o.bad && !o.cue && o.arrow && o.marks === 1 && o.vkShown && o.glyph === "hidden", "edit during the wait: label back, neutral, the sweep, x shown, arrow glyph hidden " + JSON.stringify(o)); await shot("edit");
    await page.fill("#ans", ""); await page.waitForFunction(() => { const vk = document.querySelector("#ff .vk"); return !!vk && getComputedStyle(vk).display !== "none"; }, null, { timeout: 5000 });
    o = await st(); assert.ok(o.vkShown, "cleared: the x shows again " + JSON.stringify(o));
    await skipRetryWait(page);
    await page.fill("#ans", "2"); await page.click("#ansGo");
    await page.waitForFunction(() => document.querySelectorAll("#ff .vk").length >= 1); await page.waitForFunction(() => { const vb = document.querySelector("#ff"); return !!vb && vb.classList.contains("lock") && vb.querySelectorAll(".vk").length === 1; }, null, { timeout: 5000 });   // out of tries: the lock + ONE mark
    o = await st(); assert.equal(o.marks, 1, "check again: one mark " + JSON.stringify(o));
    await ctx.close();
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block", hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    await c2.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    page = await c2.newPage();
    await page.goto(`http://localhost:${OFFP}/#PHYS_XH1`); await opened(page, "PHYS_XH1");
    await page.fill("#ans", "9"); await page.waitForFunction(() => !document.querySelector("#ansGo").disabled, null, { timeout: 5000 });
    await page.click("#ansGo"); await page.waitForSelector("#ff.ok", { timeout: 8000 }); await labelUp(page, false);
    o = await st(); assert.ok(hidden(o), "right: label+placeholder gone " + JSON.stringify(o)); await shot("right");
    await c2.close();
  });
} finally {
  await browser.close();
  for (const s of srvs) s.kill();
  fake.close();
}
console.log(fails ? `${fails} FAIL` : "all ok");
process.exit(fails ? 1 : 0);
