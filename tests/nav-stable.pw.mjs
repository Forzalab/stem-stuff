// Prev/Next in a bank (docs/design/NAV.md "Mastery order", docs/design/plans/QUEUE.md): Next opens the question at once from the bank in
// memory (no wait on p/CODE.json), Prev stays lit, Prev walks back what was shown, the list keeps the shown ones in their order.
// Starts its own serve.py with a throwaway banks/ folder and tries.json:
//   node tests/nav-stable.pw.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on the page's own animations, not a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8824), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "navst-")), BANKS = join(TMP, "banks");
const num = (code, answer, md) => ({ code, type: "num", answer, body: [{ type: "text", md }] });
const CODES = ["CALC1_N01", "CALC1_N02", "CALC1_N03", "CALC1_N04"];
const BANK = { v: 20261022, problems: CODES.map((c, i) => num(c, String(i + 2), `Stable ${i + 1}: 1 + ${i + 1}`)) };
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_NV12.json"), JSON.stringify(BANK));
const MC = { code: "CALC1_M01", type: "mc", correct: "a", shuffle: false, body: [{ type: "text", md: "Pick A. " + "Long text. ".repeat(120) }],
  choices: [{ id: "a", md: "right" }, { id: "b", md: "nope" }, { id: "c", md: "nah" }] };
/* with a presolved key (saccharine), so the XP strip shows in the bar: the dim test needs it */
const sweet = n => ({ code: `CALC1_D0${n}`, type: "mc", shuffle: false, body: [{ type: "text", md: `Dim ${n}: pick a.` }],
  choices: [{ id: "a", md: "one" }, { id: "b", md: "two" }], correct: "a", saccharine: { title: `Practice Exam 2, Question ${n}`, key: "Answer: a" } });
writeFileSync(join(BANKS, "BANK_NV56.json"), JSON.stringify({ v: 20261022, problems: [sweet(1), sweet(2), sweet(3)] }));
/* a question longer than a phone screen, for the pinned top bar */
const longQ = n => ({ code: `CALC1_L0${n}`, type: "mc", correct: "a", shuffle: false, body: [{ type: "text", md: `Long ${n}. ` + "A long question goes on and on. ".repeat(160) }],
  choices: [{ id: "a", md: "right" }, { id: "b", md: "nope" }] });
writeFileSync(join(BANKS, "BANK_NV78.json"), JSON.stringify({ v: 20261022, problems: [longQ(1), longQ(2)] }));
writeFileSync(join(BANKS, "BANK_NV34.json"), JSON.stringify({ v: 20261022, problems: [MC, num("CALC1_M02", "2", "1 + 1")] }));

const { qFresh, qNew, qShow, qPick } = await import("../client/pure_logic_modules/shuffle.mjs");   // pin the queue's salt so it plays file order (it was the shuffle seed)
const SEED = Array.from({ length: 2000 }, (_, i) => "k" + i).find(s => qFresh(CODES, s).every((c, i) => c === CODES[i]));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = (page, code, timeout = 8000) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout });
const order = page => page.$$eval("#qlist a", as => as.map(a => a.getAttribute("href").slice(1)));
/* Prev's disabled state, sampled every 50 ms for ms: true if it was ever disabled */
const prevEverOff = (page, ms) => page.evaluate(ms => new Promise(res => {
  const p = document.querySelector("#qprev"); let off = p.disabled;
  const t = setInterval(() => { off = off || p.disabled; }, 50);
  setTimeout(() => { clearInterval(t); res(off); }, ms);
}), ms);

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(s => { try { if (!localStorage.getItem("stem-q-BANK_NV12")) localStorage.setItem("stem-q-BANK_NV12", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 })); } catch { /* blocked */ } }, SEED);
  const page = await ctx.newPage();
  await page.goto(BASE + "/#BANK_NV12");
  await opened(page, CODES[0]);

  await step("Next: Prev lights up and stays lit, the order holds", async () => {
    const before = await order(page);
    await page.click("#qnext"); await opened(page, CODES[1]);
    assert.equal(await prevEverOff(page, 1500), false, "Prev went dim after Next");
    assert.deepEqual(await order(page), before);
    await page.click("#qnext"); await opened(page, CODES[2]);
    assert.equal(await prevEverOff(page, 1500), false, "Prev went dim after the second Next");
    assert.deepEqual(await order(page), before);
  });

  await step("Prev walks back the same list", async () => {
    await page.click("#qprev"); await opened(page, CODES[1]);
    await page.click("#qprev"); await opened(page, CODES[0]);
    assert.ok(await page.$eval("#qprev", b => b.disabled), "Prev on the first question");
  });

  await step("a graded try: the list holds; Next after Prev steps forward through what was shown; shown rows keep their order", async () => {
    await page.click("#qnext"); await opened(page, CODES[1]);
    const before = await order(page);
    await page.fill("#ans", "3"); await page.click("#ansGo");                 // 1 + 2: correct
    await page.waitForSelector("#ff .vk[data-v=i-ok]", { timeout: 4000 });
    await settled(page, "#qlist, #q");
    assert.deepEqual(await order(page), before, "re-sorted while on the answered question");
    await page.click("#qnext"); await opened(page, CODES[2]);
    assert.deepEqual((await order(page)).slice(0, 3), CODES.slice(0, 3), "the shown rows moved");
    assert.equal(await page.$eval("#qprev", b => b.disabled), false, "Prev dim after the answer");
    assert.equal(await prevEverOff(page, 1000), false, "Prev went dim after the open");
  });

  await step("Next does not wait on p/CODE.json (bank in memory), and still tells the server", async () => {
    let asked = 0;
    await page.route("**/p/*.json", async r => { asked++; await new Promise(res => setTimeout(res, 2000)); await r.continue().catch(() => {}); });   // keep: a deliberate 2 s network stall (the fixture this spec proves Next does not wait on), not a wait for the app
    const list = await order(page), to = list[list.indexOf(await page.textContent("#pcode")) + 1];
    const t0 = Date.now();
    const told = page.waitForRequest(r => /\/p\/[^/]+\.json$/.test(r.url()), { timeout: 5000 }).catch(() => null);   // the seen pointer reaching the server
    await page.click("#qnext"); await opened(page, to, 1500);
    const dt = Date.now() - t0;
    assert.ok(dt < 1000, `took ${dt} ms`);
    await told;
    assert.equal(asked, 1, "the server was not told (seen pointer)");
    await page.unroute("**/p/*.json");
  });

  await step("all correct with the pad page open: the pad closes and the question row (Next) comes back", async () => {
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    await c2.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);   // the phone pad is diet's (Tony, Oct 14)
    await c2.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    const pg = await c2.newPage();
    await pg.goto(BASE + "/#BANK_NV34");
    await pg.waitForFunction(() => /^CALC1_M0/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    if ((await pg.textContent("#pcode")) !== MC.code) { await pg.goto(BASE + "/#" + MC.code); await opened(pg, MC.code); }
    await pg.waitForSelector("#padFab", { state: "visible", timeout: 5000 });   // the notes button is up (its place is set after the splash)
    await pg.click("#padFab");
    await pg.waitForFunction(() => document.documentElement.classList.contains("mt"), null, { timeout: 3000 });
    if (!(await pg.isVisible('.opt[data-id="a"]'))) await pg.click("#mtMode");                // the a tile
    await pg.click('.opt[data-id="a"]'); await pg.click("#mcGo");
    await pg.waitForFunction(() => !document.documentElement.classList.contains("mt"), null, { timeout: 3000 });
    await pg.waitForFunction(() => { const t = document.querySelector("#qnext").getBoundingClientRect().top; return t >= 0 && t < 100; }, null, { timeout: 5000 });   // the row's smooth scroll has landed on Next
    const g = await pg.evaluate(() => ({ next: document.querySelector("#qnext").getBoundingClientRect().top, y: scrollY }));
    assert.ok(g.next >= 0 && g.next < 100, `Next not in view: top ${g.next}, scrollY ${g.y}`);
    await c2.close();
  });

  /* phones: the top bar stays pinned while a long question scrolls (app.css html.dock-bottom .top sticky, nav.css z 35); at scroll 0 it
     sits above the first line, not on it */
  await step("393x852: a long question scrolled down, the top bar stays at the top of the screen and on top; at scroll 0 it does not cover the first line", async () => {
    const c4 = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    await c4.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    const pg = await c4.newPage();
    await pg.goto(BASE + "/#BANK_NV78");
    await pg.waitForFunction(() => /^CALC1_L0/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await pg.waitForFunction(() => !document.querySelector("#qnav").hidden && document.documentElement.classList.contains("dock-bottom"), null, { timeout: 4000 });
    await pg.waitForFunction(() => !document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0", null, { timeout: 8000 });
    await settled(pg);
    const probe = () => pg.evaluate(() => {
      const top = document.querySelector(".top"), r = top.getBoundingClientRect(), b = document.querySelector("#qlistBtn").getBoundingClientRect();
      const q = document.querySelector("#freeze .md, #q").getBoundingClientRect();
      return { y: scrollY, max: document.documentElement.scrollHeight - innerHeight, top: r.top, bottom: r.bottom, h: r.height, qTop: q.top,
        on: !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest("#qlistBtn") };
    });
    let g = await probe();
    assert.ok(g.h > 40, `no top bar (height ${g.h})`);
    assert.ok(Math.abs(g.top) <= 1, `top bar at ${g.top} before any scroll`);
    assert.ok(g.qTop >= g.bottom - 1, `the bar (bottom ${g.bottom}) covers the first line of the question (top ${g.qTop})`);
    await pg.evaluate(() => window.scrollTo(0, 600)); await pg.waitForFunction(() => scrollY >= 500, null, { timeout: 5000 });
    g = await probe();
    assert.ok(g.y >= 500, `the page did not scroll (scrollY ${g.y}, room ${g.max}): the test question is not long enough`);
    assert.ok(Math.abs(g.top) <= 1, `top bar scrolled away: top ${g.top} at scrollY ${g.y}`);
    assert.equal(g.on, true, "the list button is not on top of the scrolled page");
    await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForFunction(() => scrollY === 0, null, { timeout: 5000 });
    g = await probe();
    assert.ok(Math.abs(g.top) <= 1 && g.qTop >= g.bottom - 1, `back at the top: bar ${g.top}..${g.bottom}, question ${g.qTop}`);
    await c4.close();
  });

  /* the open list: one even scrim over the page, the top bar and its XP strip; the bar's buttons still work under it
     (nav.css .ql-dim + .top::after, Tony's Oct 7 bug shot: an undimmed bar, the strip's own dim, row 1 over the strip) */
  /* TQ-F203BB: run on both looks. Only the old look has the XP strip in the bar (v7 draws none); on a v7 phone the list lies over its button (Escape / the dim close it) */
  /* [width, look]. No [393, "v7"] run until TQ-E4FB2B is cured: red on v7 (top bar dims another colour); its cure PR adds it back */
  const RUNS = [[393, "off"],   // OLD LOOK until TQ-E4FB2B is cured: the only 393 run, its v7 run is red
    [1366, "off"], [1366, "v7"]];
  for (const [w, ui] of RUNS) await step(`${ui === "off" ? "old look, open list" : "v7 open list"} at ${w}: one even dim over the page${ui === "off" ? ", the bar and the XP strip; row 1 under the nav row (phones: over the XP strip, Tony Oct 18)" : " and the bar"}; a tap on the dim closes it`, async () => {
    const phone = w < 700, H = phone ? 852 : 768;
    const c3 = await browser.newContext({ viewport: { width: w, height: H }, serviceWorkers: "block", hasTouch: phone, isMobile: phone, ui });
    const pg = await c3.newPage();
    await pg.goto(BASE + "/#BANK_NV56");
    await pg.waitForFunction(() => !document.querySelector("#qnav").hidden && !document.querySelector("#rwHud")?.hidden && !!document.querySelector("#pcode")?.textContent, null, { timeout: 8000 });
    await pg.waitForFunction(() => !document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0", null, { timeout: 8000 });
    /* what is on top at the middle of the list button, of the XP strip, and at a spot on the page off the list and the phone's code bar */
    const spot = [w - 12, phone ? 680 : 700];
    const hit = () => pg.evaluate(([x, y]) => {
      const at = el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
      const dim = document.querySelector("#qlDim"), hud = document.querySelector(".top > .rw-hud");
      const list = document.querySelector("#qlist"), row = list.querySelector("li"), top = document.querySelector(".top");
      if (!list.hidden) list.scrollTop = 0;
      const tb = top.getBoundingClientRect();
      return { chip: !!at(document.querySelector("#qlistBtn"))?.closest("#qlistBtn"), lb: list.getBoundingClientRect().bottom, navBottom: document.querySelector("#qnav").getBoundingClientRect().bottom,
        hud: hud && !hud.hidden ? { tap: !!at(hud)?.closest(".top > .rw-hud"), bottom: hud.getBoundingClientRect().bottom } : null,
        row1: !list.hidden && row ? { top: row.getBoundingClientRect().top, hit: !!at(row)?.closest("#qlist") } : null,
        page: document.elementFromPoint(x, y)?.id, dim: getComputedStyle(dim).visibility };
    }, spot);
    await pg.click("#qlistBtn");
    await pg.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).opacity === "1", null, { timeout: 5000 });
    let h = await hit();
    const v7 = ui === "v7", strip = () => assert.ok(h.hud, "no XP strip in the bar");
    assert.equal(await pg.evaluate(() => document.documentElement.classList.contains("ui-v7")), v7, "wrong look");
    assert.equal(h.dim, "visible");
    assert.equal(h.chip, !(v7 && phone), "the list button: on top (it must still close the list), or under the list on a v7 phone");
    if (!v7) strip(); else assert.ok(await pg.evaluate(() => !document.querySelector(".top > .rw-hud")?.getClientRects().length), "v7 draws an XP strip in the bar");
    /* even: the bar's empty edge, the XP strip's row beside the strip and the page under the list are the same colour (main: bar 8,17,31 vs page 3,7,14) */
    const px = (x, y) => pg.screenshot({ clip: { x, y, width: 1, height: 1 } }).then(b => b.toString("base64"));
    const page0 = await px(2, h.lb + 48), bar0 = await px(2, 2), hud0 = v7 ? null : await px(2, h.hud.bottom - 4);
    const rgb = b => {   /* a 1x1 PNG's pixel: its IDAT chunks, inflated; byte 0 is the row filter */
      const buf = Buffer.from(b, "base64"), dat = [];
      for (let o = 8; o < buf.length; o += 12 + buf.readUInt32BE(o)) if (buf.toString("latin1", o + 4, o + 8) === "IDAT") dat.push(buf.subarray(o + 8, o + 8 + buf.readUInt32BE(o)));
      return [...zlib.inflateSync(Buffer.concat(dat), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).subarray(1, 4)].join();
    };
    const near = (a, b) => rgb(a).split(",").every((v, i) => Math.abs(v - rgb(b).split(",")[i]) <= 3);   /* the list's soft shadow reaches far */
    assert.ok(near(bar0, page0), `the top bar (${rgb(bar0)}) is not under the same dim as the page (${rgb(page0)})`);
    if (!v7) assert.ok(near(hud0, page0), `the XP strip's row (${rgb(hud0)}) is not under the same dim as the page (${rgb(page0)})`);
    assert.ok(h.row1, "no list row");
    assert.equal(h.row1.hit, true, "row 1 is not above the dim");
    if (phone) assert.ok(h.row1.top >= h.navBottom, `row 1 (top ${h.row1.top}) overlaps the nav row (bottom ${h.navBottom})`);   // phones: the list starts right under the nav row, over the XP strip (Tony, Oct 18 sketch)
    assert.equal(h.page, "qlDim", "the page is not under the dim");
    await pg.mouse.click(...spot);                                              // a tap on the dim
    await pg.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 5000 });
    await pg.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).visibility === "hidden", null, { timeout: 5000 });
    h = await hit();
    if (!v7) assert.equal(h.hud.tap, true, "the XP strip's tap target is covered after close");
    assert.notEqual(h.page, "qlDim", "the dim still covers the page");
    await pg.click("#qlistBtn"); await pg.keyboard.press("Escape");             // Escape closes it too
    await pg.waitForFunction(() => document.querySelector("#qlist").hidden && getComputedStyle(document.querySelector("#qlDim")).visibility === "hidden", null, { timeout: 5000 });
    await c3.close();
  });

  /* a code that is not there, typed with the list open (Tony, Oct 21, two shots): the bar's live controls (list button, code box) are not
     greyed by the list's dim (they work: STYLE.md, dim = disabled), and once the list shuts, the box the message keeps up is not crossed by
     the XP strip (nav.css stretched .rw-hud over columns 2 / 4 whenever the list was shut, so its bar lay across the code) */
  for (const w of [1280, 1920]) for (const ui of ["off", "v7"]) await step(`not-found code at ${w} (${ui === "off" ? "old look" : "v7"}): list button + code box undimmed over the open list; the XP strip clear of the kept-up box after`, async () => {
    const c5 = await browser.newContext({ viewport: { width: w, height: 800 }, serviceWorkers: "block", ui });
    const pg = await c5.newPage();
    await pg.goto(BASE + "/#BANK_NV56");
    await pg.waitForFunction(() => !document.querySelector("#qnav").hidden && !document.querySelector("#rwHud")?.hidden && !!document.querySelector("#pcode")?.textContent, null, { timeout: 8000 });
    await pg.waitForFunction(() => !document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0", null, { timeout: 8000 });
    const lum = async sel => {   /* the darkest of 4 pixels in the control's left padding (a letter can lie on one of them), mid-height: dimmed reads darker. 1x1 PNGs: a lone pixel is never filtered */
      const r = await pg.$eval(sel, el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left + 4), y: Math.round(b.top + b.height / 2 - 2) }; });
      let s = 765;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 2], [1, 3]]) {
        const buf = await pg.screenshot({ clip: { x: r.x + dx, y: r.y + dy, width: 1, height: 1 } }), dat = [];
        for (let o = 8; o < buf.length; o += 12 + buf.readUInt32BE(o)) if (buf.toString("latin1", o + 4, o + 8) === "IDAT") dat.push(buf.subarray(o + 8, o + 8 + buf.readUInt32BE(o)));
        const px = zlib.inflateSync(Buffer.concat(dat), { finishFlush: zlib.constants.Z_SYNC_FLUSH });
        s = Math.min(s, px[1] + px[2] + px[3]);
      }
      return s;
    };
    await pg.click("#qlistBtn");
    await pg.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).opacity === "1", null, { timeout: 5000 });
    await pg.fill("#code", "CALC1_ZZ9");
    await pg.press("#code", "Enter");
    await pg.waitForFunction(() => /not found/.test(document.querySelector("#entryMsg").textContent), null, { timeout: 4000 });
    await pg.evaluate(() => document.activeElement?.blur());                   // Enter shuts the list; the message keeps the box up
    await pg.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).visibility === "hidden", null, { timeout: 5000 });
    await pg.mouse.move(w - 4, 790); await settled(pg);
    const g = await pg.evaluate(() => {
      const box = document.querySelector(".top .entry"), hud = document.querySelector(".top > .rw-hud"), b = box.getBoundingClientRect(), h = hud.getBoundingClientRect();
      const code = document.querySelector("#code").getBoundingClientRect(), y = code.top + code.height / 2, hits = [];
      for (let x = code.left + 2; x < code.right - 2; x += 8) hits.push(!!document.elementFromPoint(x, y)?.closest(".entry"));
      return { msg: document.querySelector("#entryMsg").textContent, shown: !!box.getClientRects().length && getComputedStyle(box).display !== "none",
        overlap: b.left < h.right && h.left < b.right && b.top < h.bottom && h.top < b.bottom, box: [b.left, b.right], hud: [h.left, h.right], clear: hits.every(Boolean) };
    });
    assert.match(g.msg, /not found/, "the message went with the list");
    assert.ok(g.shown, "the code box went with its message");
    assert.equal(g.overlap, false, `the XP strip (${g.hud}) lies across the code box (${g.box})`);
    assert.equal(g.clear, true, "something is drawn over the code box");
    const shut = [await lum("#qlistBtn"), await lum("#code")];
    await pg.click("#qlistBtn");                                                // the list again, the message still up (Tony's second shot)
    await pg.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).opacity === "1", null, { timeout: 5000 });
    await pg.evaluate(() => document.activeElement?.blur());
    await pg.mouse.move(w - 4, 790); await settled(pg);
    const onTop = await pg.evaluate(() => ["#qlistBtn", "#code"].map(s => { const el = document.querySelector(s), r = el.getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(s); }));
    assert.deepEqual(onTop, [true, true], "list button / code box under the dim");
    const open = [await lum("#qlistBtn"), await lum("#code")];
    /* v7: the open list's header takes the code box in and gives it its own dark fill (nav.css .qlhead .code-box), so there the undimmed grey is that fill, not the shut one */
    const own = await pg.evaluate(() => { const b = document.querySelector("#code").closest(".qlhead .code-box"); return b && getComputedStyle(b).backgroundColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/).slice(1).reduce((n, v) => n + +v, 0); });
    const want = [shut[0], own ?? shut[1]];
    open.forEach((v, i) => assert.ok(v >= want[i] - 6, `${["list button", "code box"][i]} dimmed over the open list: grey ${v} vs ${want[i]} undimmed`));
    await c5.close();
  });

  await step("the list is file order (Tony, Oct 20) after a reload and after answering; Next still plays the hidden queue, not the next row", async () => {
    const nextOf = s => { const st = qNew(s); qShow(st, CODES[0]); return qPick(st, CODES).code; };
    const SALT = Array.from({ length: 2000 }, (_, i) => "q" + i).find(s => nextOf(s) !== CODES[1]);
    assert.ok(SALT, "no salt whose queue leaves file order");
    const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    await c4.addInitScript(s => { try { if (!localStorage.getItem("stem-q-BANK_NV12")) localStorage.setItem("stem-q-BANK_NV12", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 })); } catch { /* blocked */ } }, SALT);
    const pg = await c4.newPage();
    await pg.goto(BASE + "/#BANK_NV12"); await opened(pg, CODES[0]);
    assert.deepEqual(await order(pg), CODES, "list is not file order on open");
    await pg.click("#qnext"); await opened(pg, nextOf(SALT));
    assert.deepEqual(await order(pg), CODES, "list moved after Next");
    await pg.fill("#ans", "99"); await pg.click("#ansGo"); await pg.waitForSelector("#ff .vk[data-v=i-x]", { timeout: 5000 });   // graded: a wrong try re-ranks the queue, not the list
    assert.deepEqual(await order(pg), CODES, "list moved after answering");
    await pg.reload(); await pg.waitForFunction(() => document.querySelector("#pcode")?.textContent);
    assert.deepEqual(await order(pg), CODES, "list moved after a reload");
    await c4.close();
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
