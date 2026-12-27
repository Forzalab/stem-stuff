// Grab handle (replaces the #more chevron) and the bottom code bar strip (phones). Needs a running server and Playwright:
//   python3 serve.py 8816 &   then   node tests/bar.pw.mjs http://localhost:8816 [shotDir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.argv[2] || "http://localhost:8816";
const SHOTS = process.argv[3] || "";
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); }
}
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 8000 });
const cls = page => page.evaluate(() => document.documentElement.className);
/* caret position on screen: a mirror of the textarea up to the caret */
const caret = page => page.$eval("#scratch", t => {
  const m = document.createElement("div"), cs = getComputedStyle(t), r = t.getBoundingClientRect();
  for (const k of ["font", "letterSpacing", "padding", "border", "boxSizing", "whiteSpace", "overflowWrap", "tabSize", "lineHeight"]) m.style[k] = cs[k];
  Object.assign(m.style, { position: "fixed", visibility: "hidden", left: r.left + "px", top: r.top + "px", width: r.width + "px" });
  m.textContent = t.value.slice(0, t.selectionEnd); const s = document.createElement("span"); s.textContent = "|"; m.append(s);
  document.body.append(m); const y = s.getBoundingClientRect().top - t.scrollTop; m.remove();
  const bar = document.querySelector("#dock").getBoundingClientRect();
  return { y: Math.round(y), top: Math.round(r.top), h: Math.round(r.height), barTop: Math.round(bar.top), focus: document.activeElement === t };
});
/* long enough to freeze and clip, so the handle shows */
const LONG = { code: "PHYS_ZZ1", type: "num", body: [
  ...Array.from({ length: 14 }, (_, i) => i + 1).map(i => ({ type: "text", md: `Part ${i} of the setup: the ramp is fixed, the block starts from rest, and air drag is small enough to ignore.` })),
  { type: "text", md: "Find the acceleration, in $\\text{m/s}^2$." }] };

const DIET = [{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }];   // the phone pad is diet's: phone sugar has none (Tony, Oct 14)
for (const [W, H] of [[375, 667], [390, 844], [430, 932], [1920, 1080]]) {
  const phone = W < 1000;
  const b = await launchBrowser(pw, { args: ["--no-sandbox"] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  if (phone) await ctx.addCookies(DIET);
  const page = await ctx.newPage();
  await page.route("**/p/PHYS_ZZ1.json", r => r.fulfill({ json: LONG }));
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/bar-${n}-${W}.png` }); };

  await step(`${W} (e) no strip handle: phones show the whole problem in the page (pad off); desktop is side by side`, async () => {
    await page.goto(BASE + "/#PHYS_ZZ1"); await opened(page, "PHYS_ZZ1");
    if (phone) { await page.mouse.wheel(0, 600); await page.waitForFunction(() => scrollY > 0, null, { timeout: 5000 }); }   // the wheel landed on the page (desktop: the page never scrolls, Tony Dec 2)
    const more = page.locator("#more");
    if (!phone) {   // desktop is side by side now (docs/design/MULTITASK.md "Desktop, revised"): no frozen strip over the pad, so no strip handle
      assert.ok(await more.isHidden(), "no strip handle side by side");
      const g = await page.evaluate(() => [document.querySelector("#freeze").getBoundingClientRect().right, document.querySelector("#work").getBoundingClientRect().left]);
      assert.ok(g[1] > g[0], "pad beside the problem");
      return;
    }
    /* phones since round 3b: the pad is off the page, so nothing below needs room: no frozen strip, no handle (Tony, Oct 3: "big ass
       dark space"); the whole problem reads in the page flow */
    assert.ok(await more.isHidden(), "no strip handle on phones (pad off)");
    const fz = await page.evaluate(() => ({ clipped: document.querySelector("#freeze").classList.contains("clipped"), sh: document.querySelector("#freezeIn").scrollHeight, ch: document.querySelector("#freezeIn").clientHeight }));
    assert.ok(!fz.clipped && fz.sh <= fz.ch + 1, `problem clipped on the phone page: ${JSON.stringify(fz)}`);
  });

  if (!phone) {
    await step(`${W} (f) desktop: the bar stays at the top, whole`, async () => {
      assert.ok(!/bar-mini/.test(await cls(page)));
      assert.ok(await page.isVisible("#codeChip") && !(await page.isVisible("#code")), "C7 (Tony, Oct 5): a lone question: the code rests as a label");
      await page.click("#codeChip"); assert.ok(await page.isVisible("#code"), "the label opens the box");
      assert.equal(await page.evaluate(() => document.activeElement.id), "code", "focus in the box");
      await page.evaluate(() => document.activeElement.blur()); await page.waitForFunction(() => !document.documentElement.classList.contains("entry-open"), null, { timeout: 5000 });
      assert.ok(await page.isVisible("#codeChip") && !(await page.isVisible("#code")), "focus gone: the label again");
      assert.ok(!(await page.isVisible("#barTab")));
    });
  } else {
    /* the strip (#barTab) is the old look's: v7 puts it off the screen and has the top bar instead (v7 twin: progbar-bar.pw), so these two steps open the old look */
    const octx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, serviceWorkers: "block", ui: "off" });
    await octx.addCookies(DIET);
    const op = await octx.newPage();
    await step(`${W} (f) no problem: the full bar; problem open: a strip with the up-chevron`, async () => {
      await op.goto(BASE + "/"); await op.locator("#code").waitFor({ state: "visible", timeout: 5000 });
      assert.ok(await op.isVisible("#code"), "full bar with nothing open");
      assert.ok(!(await op.isVisible("#barTab")));
      await op.fill("#code", "CALC1_X2P"); await op.press("#code", "Enter"); await opened(op, "CALC1_X2P");
      await op.waitForFunction(() => document.documentElement.classList.contains("bar-mini") && !document.documentElement.classList.contains("bar-open"), null, { timeout: 5000 });
      assert.ok(!(await op.isVisible("#code")), "code box put away");
      const tab = await op.locator("#barTab").boundingBox();
      assert.ok(tab.height <= 44 && tab.y + tab.height >= H - 2, `strip at the bottom: ${JSON.stringify(tab)}`);
      assert.equal(await op.getAttribute("#barTab", "aria-expanded"), "false");
      if (SHOTS) await op.screenshot({ path: `${SHOTS}/bar-strip-${W}.png` });
    });
    await step(`${W} (f) tap and swipe up reveal it over the page (no reflow); tap and swipe down put it away`, async () => {
      const at = () => op.$eval("#xb", e => Math.round(e.getBoundingClientRect().top + scrollY));
      const y0 = await at(), docH = await op.evaluate(() => document.documentElement.scrollHeight);
      await op.tap("#barTab"); await op.waitForFunction(() => document.documentElement.classList.contains("bar-open"), null, { timeout: 5000 });
      assert.ok(await op.isVisible("#code"), "tap reveals");
      assert.equal(await at(), y0, "nothing moved"); assert.equal(await op.evaluate(() => document.documentElement.scrollHeight), docH, "page height kept");
      if (SHOTS) await op.screenshot({ path: `${SHOTS}/bar-revealed-${W}.png` });
      await op.tap("#barTab"); await op.waitForFunction(() => !document.documentElement.classList.contains("bar-open"), null, { timeout: 5000 });
      assert.ok(!(await op.isVisible("#code")), "tap hides");
      const swipe = async (dy, open) => { const r = await op.locator("#barTab").boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        await op.mouse.move(x, y); await op.mouse.down(); await op.mouse.move(x, y + dy, { steps: 4 }); await op.mouse.up();
        await op.waitForFunction(o => document.documentElement.classList.contains("bar-open") === o, open, { timeout: 5000 }); };
      await swipe(-40, true); assert.ok(await op.isVisible("#code"), "swipe up reveals");
      await swipe(40, false); assert.ok(!(await op.isVisible("#code")), "swipe down hides");
    });
    /* phones since round 3b: the pad lives on the pad page (Scratchpad button), the code bar is away there; the pad fills to the
       bottom and scrolls inside itself, the caret always visible */
    await step(`${W} (grow) pad page: the pad fills to the bottom and scrolls; the code bar is away; the caret stays visible`, async () => {
      await page.goto(BASE + "/#PHYS_ZZ1"); await opened(page, "PHYS_ZZ1");
      await page.tap("#padFab"); await page.waitForFunction(() => document.documentElement.classList.contains("mt"));
      await page.locator("#scratch").focus();
      for (let i = 1; i <= 40; i++) await page.keyboard.type(i === 1 ? "line 1" : `\nline ${i}`);
      await page.waitForFunction(() => { const t = document.querySelector("#scratch"); return !!t && t.value.split("\n").length === 40 && t.value.endsWith("line 40"); }, null, { timeout: 5000 });
      const g = await page.evaluate(() => { const v = visualViewport, t = document.querySelector("#scratch"), r = t.getBoundingClientRect();
        return { bottom: r.bottom, vb: v.offsetTop + v.height, sh: t.scrollHeight, ch: t.clientHeight, away: document.documentElement.classList.contains("dock-away") }; });
      assert.ok(g.bottom <= g.vb + 0.5, `pad past the visible bottom: ${g.bottom} > ${g.vb}`);
      assert.ok(g.sh > g.ch, "the pad scrolls inside itself");
      assert.ok(g.away, "the code bar is away on the pad page");
      const c = await caret(page);
      assert.ok(c.focus && c.y >= c.top && c.y < c.top + c.h, `caret not visible: ${JSON.stringify(c)}`);
      await shot("pad-page-typing");
    });
  }
  if (phone && W === 390) {
    // OLD LOOK until TQ-D1D15B is cured: red on v7 (lone question, no code box); its cure PR puts this back on v7
    const sctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, serviceWorkers: "block", ui: "off" });
    await sctx.addCookies(DIET);
    const page = await sctx.newPage();
    await page.route("**/p/PHYS_ZZ1.json", r => r.fulfill({ json: LONG }));
    const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/bar-${n}-${W}.png` }); };
    await step(`search mode: card hidden while the code field has focus, list inside the visual viewport (${W})`, async () => {
      await page.goto(BASE + "/#PHYS_ZZ1"); await opened(page, "PHYS_ZZ1");
      await page.evaluate(() => { localStorage.setItem("stem-codes", JSON.stringify(["PHYS_ZZ1", "PHYS_ZZ2", "PHYC_MCQ", "PHYC_AAA", "PHYC_BBB", "PHYC_CCC", ...Array.from({ length: 14 }, (_, i) => "PHYX_" + String.fromCharCode(65 + i))])); });
      const y0 = await page.evaluate(() => { scrollTo(0, 120); return scrollY; });
      await page.click("#barTab").catch(() => {});
      await page.focus("#code");
      await page.setViewportSize({ width: 390, height: 450 });
      await page.fill("#code", "PHY");
      await page.locator("#codeSug").waitFor({ state: "visible", timeout: 5000 });
      const g = await page.evaluate(() => {
        const vis = sel => getComputedStyle(document.querySelector(sel)).visibility, v = visualViewport, r = document.querySelector("#codeSug").getBoundingClientRect();
        const cx = r.left + r.width / 2, hit = document.elementsFromPoint(cx, r.top + 4)[0];
        return { coding: document.documentElement.classList.contains("coding"), problem: vis("#problem"), qnav: vis("#qnav"), hud: document.querySelector(".rw-hud") ? vis(".rw-hud") : "hidden", main: vis("#main"), n: document.querySelectorAll("#codeSug li").length,
          top: r.top, bottom: r.bottom, vtop: v.offsetTop, vb: v.offsetTop + v.height, hit: hit && (hit.closest("#codeSug") ? "list" : hit.id || hit.tagName) };
      });
      await shot("search-mode");
      assert.ok(g.coding && g.problem === "hidden" && g.main === "hidden" && g.qnav === "hidden" && g.hud === "hidden", `card not hidden: ${JSON.stringify(g)}`);
      assert.ok(g.n > 0 && g.top >= g.vtop - 0.5 && g.bottom <= g.vb + 0.5, `list outside the visual viewport: ${JSON.stringify(g)}`);
      assert.ok(g.top - g.vtop <= 12, `list top not at the viewport top: ${JSON.stringify(g)}`);
      assert.equal(g.hit, "list", `something over the list: ${JSON.stringify(g)}`);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => document.activeElement.blur());
      await page.waitForFunction(y => !document.documentElement.classList.contains("coding") && Math.abs(scrollY - y) <= 1, y0, { timeout: 5000 });
      const e = await page.evaluate(() => ({ coding: document.documentElement.classList.contains("coding"), problem: getComputedStyle(document.querySelector("#problem")).visibility, y: scrollY }));
      assert.ok(!e.coding && e.problem === "visible" && Math.abs(e.y - y0) <= 1, `not restored: ${JSON.stringify(e)} y0=${y0}`);
    });
  }
  await b.close();
}
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
