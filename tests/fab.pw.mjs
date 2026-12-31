// The Scratchpad button holds its place on the screen (phones): scrolling, the URL bar sliding (viewport height +-56px) and the bottom bar
// moving must not make it jump, and a resize or a drag end must never step it off answer controls (only (re)appearing does).
// Needs a running server and Playwright:
//   python3 serve.py 8812 &   then   node tests/fab.pw.mjs http://localhost:8812 [shotDir]
// With a shotDir it saves fab-{top,mid,end}-390.png (the button at three scroll positions).
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const BASE = process.argv[2] || "http://localhost:8812";
const SHOTS = process.argv[3] || "";
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const lorem = n => Array.from({ length: n }, (_, i) => `Claim ${i + 1}: a block of ${i + 2} kg slides along a rough track, and the friction force on it changes as the angle of the track is changed.`);
const CA = { code: "CSCI26_FB1", type: "mc", pick: "all", shuffle: false, body: [{ type: "text", md: lorem(14).join("\n\n") }],
  choices: ["a", "b", "c", "d", "e", "f"].map(id => ({ id, md: `Option ${id}: raising the angle changes the force on the block by some amount` })).concat([{ id: "g", md: "None of these", lock: true }]) };

const URL_BAR = 56;
/* nothing moved between two frames: the scroll offset, the window and the button's place (its own rAF re-place included).
   E-TEST-07: the Promise form polled once (PW 1.63 ends the wait at its first resolution, even false), so this is a
   SYNC predicate with the key cached on window (still()'s shape in easy.pw.mjs, cleared per call against a stale key) */
const settleFor = p => async () => { await p.evaluate(() => { window.__fabKey = null; }); return p.waitForFunction(() => {
  const k = `${Math.round(scrollY)}|${innerWidth}|${innerHeight}|${Math.round((document.querySelector("#padFab")?.getBoundingClientRect().top ?? 0) * 10)}`;
  if (window.__fabKey === k) return true; window.__fabKey = k; return false;
}, null, { polling: "raf", timeout: 5000 }).catch(e => { throw new Error(`settleFor(#padFab): still moving after 5000 ms (${e.message.split("\n")[0]})`); }); };
/* the button is diet's on phones: phone sugar has no pad at all (Tony, Oct 14; the last block below) */
const DIET = [{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }];
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
let n = 0;
for (const [W, H] of [[390, 844], [375, 667]]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addCookies(DIET);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.route(`**/p/${CA.code}.json`, r => r.fulfill({ json: CA }));
  const T = `${W}x${H}`;
  const fabTop = () => page.evaluate(() => Math.round(document.querySelector("#padFab").getBoundingClientRect().top * 10) / 10);
  const geo = () => page.evaluate(() => { const f = document.querySelector("#padFab").getBoundingClientRect(), d = document.querySelector("#dock").getBoundingClientRect();
    return { top: f.top, bottom: f.bottom, left: f.left, dockTop: d.bottom > 0 ? d.top : innerHeight, vh: innerHeight, sy: Math.round(scrollY) }; });   // v7: no bar strip (#dock sits above the screen): the floor is the screen's edge
  const settle = settleFor(page);
  const shot = async name => { if (SHOTS && W === 390) { await settle(); await page.screenshot({ path: `${SHOTS}/fab-${name}-390.png` }); } };
  const range = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

  await page.goto(`${BASE}/#${CA.code}`, { waitUntil: "load" }); await page.waitForSelector("#entry, #pcode", { state: "attached" });
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, CA.code, { timeout: 8000 });
  await page.waitForFunction(() => document.fonts.status === "loaded" && !!document.querySelector("#padFab") && document.querySelector("#padFab").style.bottom !== "", null, { timeout: 5000 });   // text metrics final, the button placed
  await settle();
  await page.evaluate(() => scrollTo(0, 0)); await settle();
  const start = await fabTop();

  await step(`${T} bottom of the page: no dead gap above the bar, last control clear of the bar and of the button (bottom right + room at the end: Tony, Oct 5 ~10:0x)`, async () => {
    await page.evaluate(() => scrollTo(0, 1e6)); await settle();
    const g = await page.evaluate(() => { const r = e => e.getBoundingClientRect(), d = r(document.querySelector("#dock")), f = r(document.querySelector("#padFab"));
      const c = [...document.querySelectorAll("#q .opt, #q .ff, #q .send, #mcGo")].filter(e => e.offsetParent).map(r).sort((a, b) => b.bottom - a.bottom)[0];
      return { cb: c.bottom, ct: c.top, cl: c.left, cr: c.right, dockTop: d.bottom > 0 ? d.top : innerHeight, floor: d.bottom > 0 ? d.top : f.top, fabTop: f.top, fabBottom: f.bottom, fl: f.left, fr: f.right }; });
    /* v7 has no bar under a lone question (bar strip gone): the button is the one fixed thing at the bottom, the gap is measured to it */
    assert.ok(g.floor - g.cb <= 90, `dead gap ${Math.round(g.floor - g.cb)}px between the last control and the bar / button (max 90)`);
    assert.ok(g.cb <= g.dockTop, `last control under the bar: bottom ${g.cb} vs bar top ${g.dockTop}`);
    assert.ok(g.cb <= g.fabTop || g.cr <= g.fl || g.cl >= g.fr, `last control under the button: ${g.cb} vs ${g.fabTop}`);
    await page.evaluate(() => scrollTo(0, 0)); await settle();
  });

  await step(`${T} first visit: the button starts bottom right, clear of Check at the bottom of the page (Tony, Oct 5)`, async () => {
    await page.evaluate(() => scrollTo(0, 1e6)); await settle();
    const g = await page.evaluate(() => { const r = e => e.getBoundingClientRect(), f = r(document.querySelector("#padFab")), c = r(document.querySelector("#mcGo"));
      return { fr: innerWidth - f.right, overlap: c.right > f.left && c.left < f.right && c.bottom > f.top && c.top < f.bottom }; });
    assert.ok(g.fr <= 24, `not on the right edge: ${g.fr}`); assert.equal(g.overlap, false, "covers Check");
    await page.evaluate(() => scrollTo(0, 0)); await settle();
  });

  await step(`${T} setup: the page scrolls and the button is shown`, async () => {
    assert.ok(await page.locator("#padFab").isVisible(), "button hidden");
    assert.ok(await range() > 600, `page too short to scroll: ${await range()}`);
  });

  await step(`${T} scrolling alone (scrollTo and wheel) never moves the button`, async () => {
    const max = await range();
    for (const y of [120, max * 0.3, max * 0.55, max * 0.8, max, 0]) {
      await page.evaluate(y => scrollTo(0, y), y); await settle();
      assert.ok(Math.abs(await fabTop() - start) <= 1, `scrollTo ${Math.round(y)}: top ${await fabTop()} vs ${start}`);
    }
    await page.mouse.move(W / 2, H / 3);
    for (let i = 0; i < 12; i++) { const y0 = await page.evaluate(() => scrollY); await page.mouse.wheel(0, 90);
      await page.waitForFunction(y => scrollY > y || scrollY >= document.documentElement.scrollHeight - innerHeight - 1, y0, { timeout: 5000 });   // the wheel landed on the page
      assert.ok(Math.abs(await fabTop() - start) <= 1, `wheel step ${i}: ${await fabTop()}`); }
  });
  await page.evaluate(() => scrollTo(0, 0)); await settle();
  await shot("top");

  await step(`${T} the URL bar sliding at any scroll offset (height -${URL_BAR}px and back, fast and slow) puts the button back exactly`, async () => {
    const max = await range(), seen = [];
    for (const y of [0, 140, 260, 380, max * 0.5, max * 0.7, max * 0.9, max]) {
      await page.evaluate(y => scrollTo(0, y), y); await settle();
      const before = await fabTop();
      await page.setViewportSize({ width: W, height: H - URL_BAR }); await settle();   // the new height, and the button re-placed for it
      const g = await geo();
      assert.ok(g.top >= 0 && g.bottom <= g.dockTop + 0.5, `scroll ${g.sy}: out of bounds with the bar shown: ${g.top}..${g.bottom} dock ${g.dockTop}`);
      await page.setViewportSize({ width: W, height: H }); await settle();
      const after = await fabTop(); seen.push(`${g.sy}:${before}->${after}`);
      assert.ok(Math.abs(after - before) <= 1, `scroll ${g.sy}: button ${before} -> ${after} after the bar went and came back (${seen.join(" ")})`);
      assert.ok(Math.abs(after - start) <= 1, `scroll ${g.sy}: button ${after}, started at ${start}`);
    }
  });
  await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.5)); await settle();
  await shot("mid");

  await step(`${T} no step-off on resize: the shifted place is the same at every scroll offset`, async () => {
    const max = await range(), tops = [];
    for (const y of [0, 200, 420, max * 0.6, max]) {
      await page.evaluate(y => scrollTo(0, y), y); await settle();
      await page.setViewportSize({ width: W, height: H - URL_BAR }); await settle();
      tops.push(await fabTop());
      await page.setViewportSize({ width: W, height: H }); await settle();
    }
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `with the bar shown the button sits at ${tops.join(", ")}`);
  });

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await settle();
  await shot("end");

  await step(`${T} drag to the left, mid-screen: it snaps left, keeps its height after reload, and scrolling still does not move it`, async () => {
    await page.evaluate(() => scrollTo(0, 0)); await settle();
    const f = await page.locator("#padFab").boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const x0 = f.x + f.width / 2, y0 = f.y + f.height / 2, ty = H * 0.45;
    await touch("touchStart", x0, y0);
    for (let i = 1; i <= 8; i++) await touch("touchMove", x0 - i * (W * 0.6) / 8, y0 + i * (ty - y0) / 8);
    await touch("touchEnd"); await page.waitForFunction(() => { let m = {}; try { m = JSON.parse(localStorage.getItem("stem-mt") || "{}") || {}; } catch { /* */ }
      return !!m.fab && m.fab.side === "l" && !document.querySelector("#padFab").classList.contains("dragging"); }, null, { timeout: 5000 });   // the drop is saved, snapped left: the drag ended
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("mt")), false, "a drag opened the pad page");
    const g = await geo(), placed = g.top;
    assert.ok(g.left <= 24, `not on the left edge: ${g.left}`);
    for (const y of [200, 500, 0]) { await page.evaluate(y => scrollTo(0, y), y); await settle(); assert.ok(Math.abs(await fabTop() - placed) <= 1, `scroll ${y}: ${await fabTop()} vs ${placed}`); }
    await page.setViewportSize({ width: W, height: H - URL_BAR }); await settle(); await page.setViewportSize({ width: W, height: H }); await settle();
    assert.ok(Math.abs(await fabTop() - placed) <= 1, `after the URL bar: ${await fabTop()} vs ${placed}`);
    await page.reload({ waitUntil: "networkidle" }); await page.waitForFunction(c => { const f = document.querySelector("#padFab");
      return document.querySelector("#pcode")?.textContent === c && !!f && !f.hidden && f.classList.contains("left") && f.style.bottom !== ""; }, CA.code, { timeout: 5000 });   // back from the reload, the button at its saved side and place
    const g2 = await geo();
    assert.ok(g2.left <= 24, "side not kept after reload");
    assert.ok(Math.abs(g2.top - placed) <= 24, `height not kept after reload: ${g2.top} vs ${placed}`);
  });

  if (W === 390) await step(`${T} drop on the answer choices: it stays where it was dropped (no step-off after a drag), also while scrolling`, async () => {
    /* a drop is the user's explicit choice: drag end keeps the spot (clamped, side snap only); the step-off is for (re)appearing only */
    const opts = page.locator("#q .opt");
    await opts.nth(2).evaluate(e => e.scrollIntoView({ block: "center" })); await settle();
    const c = await page.evaluate(() => { const r = [...document.querySelectorAll("#q .opt")].map(e => e.getBoundingClientRect()).filter(q => q.bottom > 0 && q.top < innerHeight);
      return { top: Math.min(...r.map(q => q.top)), bottom: Math.max(...r.map(q => q.bottom)) }; });
    const f = await page.locator("#padFab").boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const x0 = f.x + f.width / 2, y0 = f.y + f.height / 2, ty = (c.top + c.bottom) / 2, tx = W * 0.75;
    await touch("touchStart", x0, y0);
    for (let i = 1; i <= 8; i++) await touch("touchMove", x0 + i * (tx - x0) / 8, y0 + i * (ty - y0) / 8);
    await touch("touchEnd"); await page.waitForFunction(() => { let m = {}; try { m = JSON.parse(localStorage.getItem("stem-mt") || "{}") || {}; } catch { /* */ }
      return !!m.fab && m.fab.side === "r" && !document.querySelector("#padFab").classList.contains("dragging"); }, null, { timeout: 5000 });   // the drop is saved, snapped right: the drag ended
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains("mt")), false, "a drag opened the pad page");
    const want = f.y + (ty - y0), g = await geo();
    const over = await page.evaluate(() => { const f = document.querySelector("#padFab").getBoundingClientRect();
      return [...document.querySelectorAll("#q .opt")].map(e => e.getBoundingClientRect()).some(q => q.right > f.left && q.left < f.right && q.bottom > f.top && q.top < f.bottom); });
    assert.ok(Math.abs(g.top - want) <= 2, `moved off the drop point: top ${g.top} vs dropped at ${Math.round(want)} (choices ${Math.round(c.top)}..${Math.round(c.bottom)})`);
    assert.ok(over, `rests over no choice: fab ${g.top}..${g.bottom}, choices ${c.top}..${c.bottom}`);
    for (const y of [0, 300, await range()]) { await page.evaluate(y => scrollTo(0, y), y); await settle(); assert.ok(Math.abs(await fabTop() - want) <= 2, `scroll ${y}: ${await fabTop()} vs ${Math.round(want)}`); }
  });

  await step(`${T} no page errors`, async () => assert.deepEqual(errors, []));
  await ctx.close();
}
/* a 5-choice question with a figure, phone 393x852: the button (re)appearing steps off the answer controls, but never up onto the question text
   (the old loop climbed over every choice onto the text). Its place also persists: a drag, a reload, the same place. */
{
  const FQ = { code: "CSCI26_FB2", type: "mc", pick: "one", shuffle: false,
    body: [{ type: "text", md: lorem(1)[0] },
      { type: "graph", kind: "cartesian", alt: "force against angle", x: { min: 0, max: 8, step: 1 }, y: { min: 0, max: 5, step: 1 },
        marks: [{ mark: "seg", from: [0, 1], to: [8, 4], color: "c1" }] },
      { type: "text", md: "Which option describes the force on the block?" }],
    choices: ["a", "b", "c", "d", "e"].map(id => ({ id, md: `Option ${id}: raising the angle changes the force on the block by some amount` })) };
  const W = 393, H = 852;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addCookies(DIET);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.route(`**/p/${FQ.code}.json`, r => r.fulfill({ json: FQ }));
  const settle = settleFor(page);
  const rectsOf = () => page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
    return { fab: r(document.querySelector("#padFab")), text: [...document.querySelectorAll("#blocks .md")].filter(e => e.offsetParent).map(r),
      opts: [...document.querySelectorAll("#q .opt")].filter(e => e.offsetParent).map(r) }; });
  const hit = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
  await page.goto(`${BASE}/#${FQ.code}`, { waitUntil: "load" }); await page.waitForSelector("#entry, #pcode", { state: "attached" });
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, FQ.code, { timeout: 8000 });
  await page.waitForFunction(() => !document.querySelector("#padFab").hidden, null, { timeout: 8000 });
  await page.waitForFunction(() => document.fonts.status === "loaded" && document.querySelector("#padFab").style.bottom !== "", null, { timeout: 5000 });   // text metrics final, the button placed
  await settle();

  await step(`${W}x${H} 5 choices + figure: the button (re)appears clear of the question text and of every choice`, async () => {
    const g = await rectsOf();
    assert.ok(g.text.length >= 1 && g.opts.length === 5, `setup: ${g.text.length} text blocks, ${g.opts.length} choices`);
    const onText = g.text.findIndex(t => hit(g.fab, t)), onOpt = g.opts.findIndex(o => hit(g.fab, o));
    assert.equal(onText, -1, `button ${Math.round(g.fab.top)}..${Math.round(g.fab.bottom)} on the question text ${onText}`);
    assert.equal(onOpt, -1, `button ${Math.round(g.fab.top)}..${Math.round(g.fab.bottom)} on choice ${onOpt}`);
  });

  await step(`${W}x${H} drag the button to a free place: it stays there after a reload`, async () => {
    const g0 = await rectsOf(), f = g0.fab, cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const x0 = (f.left + f.right) / 2, y0 = (f.top + f.bottom) / 2, tx = 0.2 * W;
    /* the drop target: a free strip of the bottom half, left side (checked below, not assumed) */
    await touch("touchStart", x0, y0);
    for (let i = 1; i <= 8; i++) await touch("touchMove", x0 + i * (tx - x0) / 8, y0);
    await touch("touchEnd"); await page.waitForFunction(() => { let m = {}; try { m = JSON.parse(localStorage.getItem("stem-mt") || "{}") || {}; } catch { /* */ }
      return !!m.fab && m.fab.side === "l" && !document.querySelector("#padFab").classList.contains("dragging"); }, null, { timeout: 5000 });   // the drop is saved, snapped left: the drag ended
    const before = await page.evaluate(() => document.querySelector("#padFab").getBoundingClientRect().top);
    const g1 = await rectsOf();
    assert.ok(g1.fab.left <= 24, `not snapped to the left edge: ${g1.fab.left}`);
    await page.reload({ waitUntil: "networkidle" }); await page.waitForFunction(c => { const f = document.querySelector("#padFab");
      return document.querySelector("#pcode")?.textContent === c && !!f && !f.hidden && f.classList.contains("left") && f.style.bottom !== ""; }, FQ.code, { timeout: 5000 });   // back from the reload, the button at its saved side and place
    const after = await page.evaluate(() => document.querySelector("#padFab").getBoundingClientRect().top);
    const g2 = await rectsOf();
    assert.ok(g2.fab.left <= 24, "side not kept after reload");
    assert.ok(Math.abs(after - before) <= 2, `place not kept after reload: ${after} vs dropped ${before}`);
  });
  await step(`${W}x${H} no page errors`, async () => assert.deepEqual(errors, []));
  await ctx.close();
}
/* a question list has a bar at the top: a drop on it rests under it, else the button takes the taps of Next and of the list (TQ-316862) */
{
  const W = 390, H = 844, BANK = "BANK_FABTOP", P = ["CSCI26_FB4", "CSCI26_FB5"].map(code => ({ ...CA, code, body: [{ type: "text", md: "One short line." }] }));
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addCookies(DIET);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  await page.route(`**/b/${BANK}.json`, r => r.fulfill({ json: { code: BANK, problems: P, marks: {}, at: P[0].code } }));
  const settle = settleFor(page), up = async () => { await page.waitForFunction(() => { const f = document.querySelector("#padFab"), n = document.querySelector("#qnav");
    return !!f && !f.hidden && f.style.bottom !== "" && !!n && !n.hidden && document.fonts.status === "loaded" && !document.querySelector("#splash"); }, null, { timeout: 9000 }); await settle(); };
  const free = () => page.evaluate(() => { const f = document.querySelector("#padFab").getBoundingClientRect();
    const got = ["#qnext", "#qlistBtn"].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(s); });
    return { got, top: Math.round(f.top), bar: Math.round(document.querySelector("#qnav").getBoundingClientRect().bottom) }; });
  await page.goto(`${BASE}/#${BANK}`, { waitUntil: "load" }); await up();
  const cdp = await ctx.newCDPSession(page), touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  for (const [side, tx] of [["right", W - 40], ["left", 40]]) await step(`${W}x${H} question list: dropped on the top bar (${side}) the button rests under it, Next and the list take a tap, also after a reload`, async () => {
    const f = await page.evaluate(() => { const r = document.querySelector("#padFab").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch("touchStart", f.x, f.y);
    for (let i = 1; i <= 8; i++) await touch("touchMove", f.x + i * (tx - f.x) / 8, f.y + i * (36 - f.y) / 8);
    await touch("touchEnd"); await page.waitForFunction(l => { const c = document.querySelector("#padFab").classList; return !c.contains("dragging") && c.contains("left") === l; }, side === "left", { timeout: 5000 }); await settle();
    const a = await free(); assert.deepEqual(a.got, [true, true], "after the drop [Next, list]: " + JSON.stringify(a));
    await page.reload({ waitUntil: "load" }); await up();
    const b = await free(); assert.deepEqual(b.got, [true, true], "after a reload [Next, list]: " + JSON.stringify(b));
  });
  await ctx.close();
}
/* phone sugar: no scratchpad (Tony, Oct 14: "HIDE THE SCRATCHPAD ON MOBILE SUGAR MODE"). No button, no pad, no peek, no room kept for
   them, no sideways scroll at 360px, no pad peek above the keyboard. Desktop sugar keeps its pad on a plain question. */
for (const [W, H, phone] of [[360, 740, true], [1280, 800, false]]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.route(`**/p/${CA.code}.json`, r => r.fulfill({ json: CA }));
  await page.goto(`${BASE}/#${CA.code}`, { waitUntil: "load" }); await page.waitForSelector("#entry, #pcode", { state: "attached" });
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, CA.code, { timeout: 8000 });
  const settle = settleFor(page);
  await page.waitForFunction(p => { const r = document.documentElement;   // rendered, and the pad decision (sugar, side or phone) applied
    return r.classList.contains("sugar") && r.classList.contains("side") === !p && [...document.querySelectorAll("#blocks .md")].some(e => e.offsetParent); }, phone, { timeout: 5000 });
  await settle();
  const g = () => page.evaluate(() => { const shown = s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; };
    return { fab: shown("#padFab"), work: shown("#work"), peek: shown("#padPeek"), scratch: shown("#scratch"), fabOn: document.documentElement.classList.contains("fab-on"),
      sideways: document.documentElement.scrollWidth - innerWidth }; });
  if (phone) {
    await step(`${W}x${H} sugar: no Scratchpad button, no pad, no room kept for the button, no sideways scroll`, async () => {
      const r = await g();
      assert.deepEqual({ fab: r.fab, work: r.work, scratch: r.scratch, fabOn: r.fabOn }, { fab: false, work: false, scratch: false, fabOn: false });
      assert.ok(r.sideways <= 0, `scrolls sideways by ${r.sideways}px`);
    });
    await step(`${W}x${H} sugar: the pad page cannot be opened, and the keyboard-up problem pane has no pad peek`, async () => {
      await page.evaluate(() => document.querySelector("#padFab").click());
      await page.waitForTimeout(200);   // keep: observation window (the click must open nothing; no condition to wait on, the assert below is the check)
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("mt")), false, "the pad page opened");
      await page.evaluate(() => { const root = document.documentElement; root.classList.add("swap", "swap-problem"); });   // the keyboard-up PROBLEM pane, as CSS sees it
      assert.equal((await g()).peek, false, "pad peek shown");
      await page.evaluate(() => document.documentElement.classList.remove("swap", "swap-problem"));
    });
  } else {
    await step(`${W}x${H} desktop sugar, plain question: the notes column is Cluck's box, no pad`, async () => {
      const r = await g();
      assert.deepEqual({ scratch: r.scratch, work: r.work }, { scratch: false, work: true }, "BIG PLAN V1 (Tony Nov 2, Q3): even a question with no Cluck key keeps Cluck's box in the notes column, so no pad on desktop sugar");
    });
  }
  await step(`${W}x${H} sugar: no page errors`, async () => assert.deepEqual(errors, []));
  await ctx.close();
}
await browser.close();
console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
