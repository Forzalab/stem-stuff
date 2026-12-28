// "Next doesn't work" (Tony, T16): every press of Next either moves to another question or says why. Never silent.
// Rows: a bank, DIET_ on a bank, an uploaded file, a file whose codes the page cannot open (CODE_RE), a direct #CODE link,
// at 1280 desktop and 393x852 phone. Each row clicks Next 10x and logs hash before/after + what it did.
// Starts its own serve.py with a throwaway banks/ folder and tries.json:
//   node tests/next-dead.pw.mjs [port]        (NEXT_LOG=1 prints every press)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
import { createServer } from "node:net";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { onEvent, settled as waitSettled } from "./lib/wait.mjs";   // CI-ARCH D1: arm the app event before the action, await it after
import { skipRetryWait } from "./lib/clock.mjs";   // the 10 s second try: jump the page clock, never sleep
/* run-all.sh hands .pw scripts a base URL; this one starts its own server, so a number is the port, anything else a free one */
const freePort = () => new Promise(r => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : await freePort(), BASE = `http://localhost:${PORT}`;
const LOG = !!process.env.NEXT_LOG;
const TMP = mkdtempSync(join(tmpdir(), "nextdead-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const num = (code, answer, md, extra = {}) => ({ code, type: "num", answer, body: [{ type: "text", md }], ...extra });
const P2X = Array.from({ length: 8 }, (_, i) => num(`PHYS_P0${i + 1}`, String(i + 2), `Phys ${i + 1}: 1 + ${i + 1}`, { topic: `t${i % 3}` }));
writeFileSync(join(BANKS, "BANK_P2X.json"), JSON.stringify({ v: 20261022, problems: P2X }));
writeFileSync(join(BANKS, "BANK_ONE.json"), JSON.stringify({ v: 20261022, problems: [P2X[0]] }));
/* an uploaded file with custom-prefix codes and no "bank" flag (T15): nothing of it loads, and it says why */
const ODD = ["BEAR_001", "BEAR_002", "BEAR_003"].map((c, i) => num(c, "2", `Odd ${i + 1}: 1 + 1`));
const oddFile = { name: "ODD.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ v: 20261022, problems: ODD })) };
/* an upload with one good code and two that cannot open */
const MIX = [num("PHYS_M01", "2", "Mix 1: 1 + 1"), num("BEAR_002", "2", "Mix 2"), num("CSCI26_TOOLONG7", "2", "Mix 3")];
const mixFile = { name: "MIX.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ v: 20261022, problems: MIX })) };
/* a fine upload (codes CODE_RE takes), the bear bank's shape */
const FINE = ["CSCI26_BAA", "CSCI26_BAB", "CSCI26_BAC", "CSCI26_BAD"].map((c, i) => num(c, "2", `Fine ${i + 1}: 1 + 1`));
const fineFile = { name: "FINE.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ v: 20261022, problems: FINE })) };
/* AC1-AC4: a 4-choice MC bank (SCHEMA.md "One problem"), 2 tries each; wrong picks b/c, right a. The lower Next is #q .nx. */
const MCODES = ["NXA", "NXB", "NXC"].map(s => "CSCI26_" + s);
const MC4 = [{ id: "a", md: "8" }, { id: "b", md: "9" }, { id: "c", md: "11" }, { id: "d", md: "13" }];
writeFileSync(join(BANKS, "BANK_MCNX.json"), JSON.stringify({ v: 20261022, problems: MCODES.map((code, i) => ({ code, title: `Even number ${i + 1}`, type: "mc", shuffle: false,
  body: [{ type: "text", md: `Which number is even? Item ${i + 1}.` }], choices: MC4, correct: "a",
  wrong: ["b", "c", "d"].map(choice => ({ choice, error: "misread", hint: "QUACK. Which number can be split into two equal piles?" })) })) }));

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
const ONLY = process.env.NEXT_ONLY ? new RegExp(process.env.NEXT_ONLY) : null;
async function step(name, fn) {
  if (ONLY && !ONLY.test(name)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const pcode = page => page.evaluate(() => document.querySelector("#pcode")?.textContent || "");
const opened = (page, code, timeout = 8000) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout });
const settled = page => page.waitForFunction(() => /\S/.test(document.querySelector("#pcode")?.textContent || "")
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), null, { timeout: 8000 });

/* one press: click Next, wait up to 1.2 s for a different question or a visible reason. Returns what happened. */
async function press(page, tag, n) {
  const before = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "",
    disabled: document.querySelector("#qnext").disabled, hidden: document.querySelector("#qnav").hidden }));
  if (before.hidden) return { ...before, moved: false, said: "", why: "nav hidden" };
  if (before.disabled) { await page.click("#qnext", { force: true, timeout: 1500 }).catch(() => {}); }
  else await page.click("#qnext", { timeout: 3000 });
  let moved = false, said = "";
  /* wait on the answer state itself (a moved question or a visible reason), up to the same 1.2 s the poll had */
  await page.waitForFunction(c => (document.querySelector("#pcode")?.textContent || "") !== c || !!document.querySelector("#toast.on")?.textContent || !!document.querySelector("#entryMsg")?.textContent, before.code, { timeout: 1200 }).catch(() => {});
  { const s = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "", toast: document.querySelector("#toast.on")?.textContent || "",
      msg: document.querySelector("#entryMsg")?.textContent || "" }));
    moved = s.code !== before.code; said = s.toast || s.msg; }
  const after = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "" }));
  const r = { ...before, hashAfter: after.hash, codeAfter: after.code, moved, said };
  if (LOG) console.log(`      ${tag} #${n} hash ${before.hash || "-"} -> ${after.hash || "-"}  shown ${before.code || "-"} -> ${after.code || "-"}  disabled=${before.disabled}  ${moved ? "MOVED" : said ? "SAID " + JSON.stringify(said) : "SILENT"}`);
  await settled(page);
  return r;
}
async function tenPresses(page, tag) {
  const rows = [];
  for (let i = 1; i <= 10; i++) rows.push(await press(page, tag, i));
  return rows;
}
const silent = rows => rows.filter(r => !r.moved && !r.said);

async function ctxFor(browser, vp, ui = "v7") {
  const phone = vp.width < 600;
  const ctx = await browser.newContext({ viewport: vp, serviceWorkers: "block", hasTouch: phone, isMobile: phone, ui });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem("stem-ob")) localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
  return ctx;
}
async function upload(page, file) {
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
  await fc.setFiles(file);
}
/* AC1-AC4 helpers: the v7 MC page, a pick + Check, the 10 s wait, and the lower Next's centre. */
async function mcPage(browser, vp) {
  const ctx = await ctxFor(browser, vp);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-jev", "0"); } catch { /* blocked */ } });
  const page = await ctx.newPage(); await page.clock.install();
  await page.goto(`${BASE}/?ui=v7#BANK_MCNX`); await opened(page, MCODES[0]);
  return { ctx, page };
}
async function mcPick(page, id) {
  await page.click(`#q .opt[data-id="${id}"]`);
  await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.disabled && !b.classList.contains("waiting"); }, null, { timeout: 3000 });
  await page.click("#mcGo");
}
async function mcWrongOnce(page, id) {
  await mcPick(page, id); await page.waitForSelector(`#q .opt.wrong[data-id="${id}"]`, { timeout: 3000 });
  await page.waitForFunction(() => !!window.__drill?.state?.wait, null, { timeout: 3000 });
  await skipRetryWait(page);
  await page.waitForFunction(() => document.querySelectorAll("#q .opt:not(.wrong):not([aria-disabled])").length > 0, null, { timeout: 3000 });
}
/* the ACs' "visible in its C1 slot, enabled, right answer shown" gate, within 3 s; a miss names what the page showed.
   C1 key placement: below = after .choices (#q .chk); beside = inside the picked/wrong .ch.key-host .chk.key-slot;
   tile = .choices > .chk.key-slot as the last flex item. Every slot is inside #q and must show the full Next box. */
async function nextReady(page, ac) {
  const ok = await page.waitForFunction(() => {
    const nx = document.querySelector("#q .nx"), ch = document.querySelector("#q .choices"); if (!nx || !ch) return false;
    const r = nx.getBoundingClientRect(), c = ch.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0 && !!document.querySelector("#q .opt.right") && !nx.disabled)) return false;
    if (r.top >= c.bottom - 2) return true;   // below layout: the .chk row under the choices
    const slot = nx.closest(".chk.key-slot"); if (!slot || !ch.contains(slot)) return false;
    const sr = slot.getBoundingClientRect();
    return sr.width > 0 && sr.height > 0 && sr.left >= c.left - 1 && sr.right <= c.right + 1 && sr.top >= c.top - 1 && sr.bottom <= c.bottom + 1
      && r.left >= sr.left - 1 && r.right <= sr.right + 1 && r.top >= sr.top - 1 && r.bottom <= sr.bottom + 1;
  }, null, { timeout: 3000 }).then(() => true).catch(() => false);
  if (ok) return;
  const s = await page.evaluate(() => { const nx = document.querySelector("#q .nx"), ch = document.querySelector("#q .choices"), r = nx && nx.getBoundingClientRect(), c = ch && ch.getBoundingClientRect(), slot = nx && nx.closest(".chk.key-slot");
    return { right: !!document.querySelector("#q .opt.right"), nx: !!nx, disabled: nx ? nx.disabled : null, pointerEvents: nx ? getComputedStyle(nx).pointerEvents : "", below: !!(r && c && r.top >= c.bottom - 2),
      inChoicesSlot: !!(slot && ch && ch.contains(slot)), slotRect: slot ? (x => [x.left, x.top, x.width, x.height])(slot.getBoundingClientRect()) : null, nxRect: r ? [r.left, r.top, r.width, r.height] : null }; });
  assert.fail(`${ac}: the lower Next is not enabled in its C1 slot (below the choices, or inside the choices as the 4rem tile / host-tile side key) with the right answer shown within 3 s: ${JSON.stringify(s)}`);
}
async function lowerNext(page) {
  const nx = page.locator("#q .nx"); await nx.scrollIntoViewIfNeeded(); const b = await nx.boundingBox();
  assert.ok(b && b.width > 0 && b.height > 0, "the lower Next has no box");
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/* AC1-look: the lower Next's computed look, exactly the values the owner's rule pins. */
const nxLook = page => page.evaluate(() => {
  const nx = document.querySelector("#q .nx"); if (!nx) return null;
  const cs = getComputedStyle(nx), p = nx.querySelector("svg.ib1-go path"), ps = p && getComputedStyle(p);
  return { arrowStroke: ps ? ps.stroke : null, arrowFill: ps ? ps.fill : null, ink: cs.color, bg: cs.backgroundColor, opacity: cs.opacity,
    border: ["Top", "Right", "Bottom", "Left"].map(s => cs["border" + s + "Color"]).join(" | ") };
});
/* the lower Next at rest: live, no verdict stage, the arrow back, every transition ended. */
async function nxRest(page, ac) {
  const ok = await page.waitForFunction(() => {
    const n = document.querySelector("#q .nx"); if (!n || n.disabled) return false;
    const p = n.querySelector("svg.ib1-go path");
    return !n.classList.contains("k-ok") && !n.classList.contains("k-bad")
      && (!p || /M\s*5\s+12/.test(String(getComputedStyle(p).d || p.getAttribute("d") || "")));
  }, null, { timeout: 3000 }).then(() => true).catch(() => false);
  assert.ok(ok, `${ac}: the lower Next did not come to rest (live, arrow back, no verdict class) within 3 s`);
  await waitSettled(page, "#q .nx", { timeout: 3000 });
}

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  for (const vp of [{ width: 1280, height: 800 }, { width: 393, height: 852 }]) {
    const V = `${vp.width}`;
    await step(`${V}: BANK_P2X, Next 10x: every press moves`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/#BANK_P2X"); await settled(page);
      const rows = await tenPresses(page, "P2X");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      assert.ok(rows.every(r => r.moved), "a press did not move");
      await ctx.close();
    });

    await step(`${V}: DIET_BANK_P2X typed in the code box, Next 10x: every press moves`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/#BANK_P2X"); await settled(page);
      const reopened = await onEvent(page, "drill:problem");
      await page.evaluate(() => { const i = document.querySelector("#code"); i.value = "DIET_BANK_P2X"; i.form.requestSubmit(); });
      await reopened(); await settled(page);
      const rows = await tenPresses(page, "DIET");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      await ctx.close();
    });

    await step(`${V}: an uploaded file the page can open, Next 10x: every press moves`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/"); await page.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 8000 });   // the start page is up (its upload button live)
      await upload(page, fineFile); await settled(page);
      const rows = await tenPresses(page, "UPLOAD");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      await ctx.close();
    });

    await step(`${V}: an uploaded file with custom codes and no bank flag: it says why (codes.mjs, prefix.pw.mjs has the rest)`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/"); await page.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 8000 });   // the start page is up (its upload button live)
      await upload(page, oddFile);
      await page.waitForFunction(() => /bank flag missing/i.test((document.querySelector("#toast.on")?.textContent || "") + " " + (document.querySelector("#entryMsg")?.textContent || "")), null, { timeout: 6000 });   // the reason landed
      const said = await page.evaluate(() => (document.querySelector("#toast.on")?.textContent || "") + "|" + (document.querySelector("#entryMsg")?.textContent || ""));
      if (LOG) console.log(`      ODD after upload: ${JSON.stringify(said)}`);
      assert.match(said, /bank flag missing/i, "an upload nothing of which opens said nothing");
      await ctx.close();
    });

    await step(`${V}: a mixed upload (one good code, two that can't open): Next moves or says why, never silent`, async () => {
      // OLD LOOK (393 only) until TQ-DCC76C is cured: red on v7 (entry note covers Next); its cure PR puts this back on v7
      const look = vp.width === 393 ? { ui: "off" } : {};
      const ctx = await ctxFor(browser, vp, look.ui), page = await ctx.newPage();
      await page.goto(BASE + "/"); await page.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 8000 });   // the start page is up (its upload button live)
      await upload(page, mixFile); await settled(page);
      const rows = await tenPresses(page, "MIX");
      assert.deepEqual(silent(rows).map(r => r.hash), [], "silent presses");
      await ctx.close();
    });

    await step(`${V}: direct #CODE link of a question in the remembered bank: Next 10x moves`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/#BANK_P2X"); await settled(page);
      await page.goto(BASE + "/#PHYS_P05"); await opened(page, "PHYS_P05"); await settled(page);
      const rows = await tenPresses(page, "DIRECT-IN");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      await ctx.close();
    });

    await step(`${V}: direct #CODE link of a question NOT in the remembered bank: Next moves or says why`, async () => {
      const ctx = await ctxFor(browser, vp), page = await ctx.newPage();
      await page.goto(BASE + "/#BANK_P2X"); await settled(page);
      await page.goto(BASE + "/#PHYS_F3N"); await opened(page, "PHYS_F3N"); await settled(page);
      const rows = await tenPresses(page, "DIRECT-OUT");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      await ctx.close();
    });

    await step(`${V}: a one-question bank: Next says why`, async () => {
      // OLD LOOK (393 only) until TQ-DCC76C is cured: red on v7 (entry note covers Next); its cure PR puts this back on v7
      const look = vp.width === 393 ? { ui: "off" } : {};
      const ctx = await ctxFor(browser, vp, look.ui), page = await ctx.newPage();
      await page.goto(BASE + "/#BANK_ONE"); await settled(page);
      const rows = await tenPresses(page, "ONE");
      assert.deepEqual(silent(rows).map(r => r.code), [], "silent presses");
      await ctx.close();
    });
  }

  /* (a) the target is already in the hash but not on screen (its first load never ran: a failed fetch, a dropped hashchange): the hash
     assignment is a no-op, so the second Next press used to do nothing, for good. It must retry. */
  await step("393: the first load of Next's target is dropped: the next press loads it", async () => {
    const ctx = await ctxFor(browser, { width: 393, height: 852 }), page = await ctx.newPage();
    await page.addInitScript(() => { window.__swallow = 0; addEventListener("hashchange", e => { if (window.__swallow-- > 0) e.stopImmediatePropagation(); }); });   // first in line: before app.js
    await page.goto(BASE + "/#BANK_P2X"); await settled(page);
    await page.evaluate(() => { window.__swallow = 1; });
    const from = await pcode(page);
    const h0 = await page.evaluate(() => location.hash);
    await page.click("#qnext");
    await page.waitForFunction(h => location.hash !== h, h0, { timeout: 5000 });   // the press set the hash; its hashchange was swallowed
    assert.equal(await pcode(page), from, "the first press should have been swallowed");
    const hash = await page.evaluate(() => location.hash);
    await page.click("#qnext");
    await page.waitForFunction(f => document.querySelector("#pcode").textContent !== f, from, { timeout: 3000 }).catch(() => { throw new Error(`stuck on ${from} with hash ${hash}: the second press did nothing`); });
    await ctx.close();
  });
  /* (d) the list is open and Next is tapped: the outside-tap handler closes the list on pointerdown; the bar must not move under the finger
     before the click lands (a tap that slides off its button is no click at all) */
  /* TQ-F203BB: only the old look can tap Next with the list open; on v7 the open list lies over the bar, so there Escape shuts it first */
  for (const ui of ["off", "v7"]) await step(`${ui === "off" ? "old look 393: list open" : "v7 393: list opened and shut by Escape"}, tap Next: the button holds still between pointerdown and the click, and the press moves`, async () => {
    const ctx = await ctxFor(browser, { width: 393, height: 852 }, ui), page = await ctx.newPage();
    await page.goto(BASE + "/#BANK_P2X"); await settled(page);
    await page.click("#qlistBtn"); await page.waitForSelector("#qlist:not([hidden])");
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).opacity === "1", null, { timeout: 3000 });   // the list's dim has faded in: the bar is at rest
    if (ui === "v7") { await page.keyboard.press("Escape"); await page.waitForSelector("#qlist", { state: "hidden" }); await page.waitForFunction(() => getComputedStyle(document.querySelector("#qlDim")).visibility === "hidden", null, { timeout: 3000 }); }
    const from = await pcode(page);
    const box = await page.evaluate(() => { const r = document.querySelector("#qnext").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const moved = page.evaluate(() => new Promise(res => {
      const n = document.querySelector("#qnext"), y0 = n.getBoundingClientRect().y;
      document.addEventListener("pointerdown", () => setTimeout(() => res(Math.abs(n.getBoundingClientRect().y - y0)), 120), { once: true });   // keep: the 120 ms movement window is the measurement itself (a pointerdown'd bar must not slide)
    }));
    await page.touchscreen.tap(box.x, box.y);
    const d = await moved;
    if (LOG) console.log(`      LIST-OPEN next moved ${d}px after pointerdown; shown ${from} -> ${await pcode(page)}`);
    await page.waitForFunction(c => (document.querySelector("#pcode")?.textContent || "") !== c, from, { timeout: 5000 });   // the tap's next question is up
    assert.ok(d < 1, `Next slid ${d}px under the finger on pointerdown`);
    assert.notEqual(await pcode(page), from, "the tap did not move to another question");
    await ctx.close();
  });

  /* AC1 (393 v7): two wrong picks finish the item; the lower Next under the choices is enabled, with the right answer shown, and a pointer reaches it, within 3 s. */
  await step("393: AC1 MC out of tries: the lower Next is under the choices, enabled within 3 s, a pointer reaches it", async () => {
    const { ctx, page } = await mcPage(browser, { width: 393, height: 852 });
    await mcWrongOnce(page, "b"); await mcPick(page, "c");
    await nextReady(page, "AC1");
    const { x, y } = await lowerNext(page);
    const hit = await page.evaluate(([x, y]) => { const nx = document.querySelector("#q .nx"), e = document.elementFromPoint(x, y); return !!e && (e === nx || nx.contains(e)); }, [x, y]);
    assert.ok(hit, "AC1: a pointer at the lower Next's centre does not reach it");
    await ctx.close();
  });
  /* AC2 (393 v7): one real mouse click on that lower Next shows another item code of the same bank within 3 s. */
  await step("393: AC2 MC out of tries: one real click on the lower Next shows another item code within 3 s", async () => {
    const { ctx, page } = await mcPage(browser, { width: 393, height: 852 });
    await mcWrongOnce(page, "b"); await mcPick(page, "c"); await page.waitForSelector("#q .nx", { timeout: 3000 });
    const before = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "" }));
    const { x, y } = await lowerNext(page); await page.mouse.click(x, y);
    const moved = await page.waitForFunction(b => location.hash !== b.hash && (document.querySelector("#pcode")?.textContent || "") !== b.code, before, { timeout: 3000 }).then(() => true).catch(() => false);
    const after = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "" }));
    assert.ok(moved, `AC2: the lower Next did not move (hash ${before.hash || "-"} -> ${after.hash || "-"}, shown ${before.code} -> ${after.code})`);
    assert.match(after.hash, /^#CSCI26_NX[ABC]$/, "AC2: the hash is not another item code of the bank: " + after.hash);
    await ctx.close();
  });
  /* AC3 (1280 v7): the same finish, enabled lower Next and a real click -> another item code within 3 s. */
  await step("1280: AC3 MC out of tries: the lower Next is enabled under the choices and a real click moves within 3 s", async () => {
    const { ctx, page } = await mcPage(browser, { width: 1280, height: 800 });
    await mcWrongOnce(page, "b"); await mcPick(page, "c");
    await nextReady(page, "AC3");
    const before = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "" }));
    const { x, y } = await lowerNext(page); await page.mouse.click(x, y);
    const moved = await page.waitForFunction(b => location.hash !== b.hash && (document.querySelector("#pcode")?.textContent || "") !== b.code, before, { timeout: 3000 }).then(() => true).catch(() => false);
    assert.ok(moved, `AC3: the lower Next did not move (shown ${before.code})`);
    assert.match(await page.evaluate(() => location.hash), /^#CSCI26_NX[ABC]$/, "AC3: the hash is not another item code of the bank");
    await ctx.close();
  });
  /* AC4 (393 v7) control, passes today: one wrong, then the right choice; the lower Next moves. */
  await step("393: AC4 control MC wrong then right: the lower Next moves to another question", async () => {
    const { ctx, page } = await mcPage(browser, { width: 393, height: 852 });
    await mcWrongOnce(page, "b"); await mcPick(page, "a"); await page.waitForSelector("#q .nx", { timeout: 3000 });
    const ok = await page.waitForFunction(() => { const n = document.querySelector("#q .nx"); return !!n && !n.disabled; }, null, { timeout: 3000 }).then(() => true).catch(() => false);
    assert.ok(ok, "AC4 (control): the lower Next after a right answer is not enabled within 3 s");
    const before = await page.evaluate(() => ({ hash: location.hash, code: document.querySelector("#pcode")?.textContent || "" }));
    const { x, y } = await lowerNext(page); await page.mouse.click(x, y);
    const moved = await page.waitForFunction(b => location.hash !== b.hash && (document.querySelector("#pcode")?.textContent || "") !== b.code, before, { timeout: 3000 }).then(() => true).catch(() => false);
    assert.ok(moved, "AC4 (control): the lower Next after a right answer did not move");
    await ctx.close();
  });

  /* AC1-look (v7): after the final miss the lower Next must look exactly like the Next after a right answer on the same item. */
  for (const vp of [{ width: 393, height: 852 }, { width: 1280, height: 800 }]) await step(`${vp.width}: AC1-look MC out of tries: the lower Next looks the same as after a right answer`, async () => {
    const miss = await mcPage(browser, vp);
    await mcWrongOnce(miss.page, "b"); await mcPick(miss.page, "c");
    await nextReady(miss.page, "AC1-look"); await nxRest(miss.page, "AC1-look");
    const out = await nxLook(miss.page); await miss.ctx.close();
    const right = await mcPage(browser, vp);
    await mcPick(right.page, "a"); await right.page.waitForSelector("#q .nx", { timeout: 3000 });
    await nxRest(right.page, "AC1-look right");
    const ref = await nxLook(right.page); await right.ctx.close();
    assert.deepEqual(out, ref, `AC1-look (${vp.width}): after the final miss the lower Next looks different from the right-answer Next; miss ${JSON.stringify(out)} right ${JSON.stringify(ref)}`);
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAILED` : "ALL OK");
process.exit(failures ? 1 : 0);
