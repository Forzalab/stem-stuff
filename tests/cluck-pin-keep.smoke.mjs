// Cluck sheet pin smoke, second half (the first: tests/cluck-pin.smoke.mjs; two files because tests/smokes.pw.mjs stops a smoke at 240 s).
//   node tests/cluck-pin-keep.smoke.mjs <port>
// The sent question keeps its place while the sheet moves (keep), at the half stop (half), and after a reopen or a reload.
// Own serve.py + fixture banks; POST /chat is stubbed in the page.
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8914", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "cpin-keep-")), banks = join(tmp, "banks");
mkdirSync(banks);
const txt = md => [{ type: "text", md }];
const CODE = "CALC1_CPIN1";
writeFileSync(join(banks, "BANK_CPIN.json"), JSON.stringify({ v: 20261022, problems: [{
  code: CODE, title: "Cluck pin", type: "mc", shuffle: false, body: txt("A gas cycle goes counterclockwise on a PV plot. Pick one."), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })),
  saccharine: { title: "Cluck pin", key: "Tick: a", slip: { b: "Two is not one." } } }] }));
const VP = { width: 390, height: 844 };
writeFileSync(join(banks, "BANK_NBCK.json"), JSON.stringify({ v: 20261022, problems: ["CALC1_NBCK1", "CALC1_NBCK2"].map(code => ({ code, title: code, type: "mc", shuffle: false, body: txt("A gas cycle runs counterclockwise on a PV plot. Pick one."), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: code, key: "Tick: a", slip: { b: "Two is not one." } } })) }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-30", STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
const kill = () => { try { srv.kill(); } catch { /* */ } };
process.on("exit", kill); process.on("SIGINT", () => { kill(); process.exit(130); }); process.on("SIGTERM", () => { kill(); process.exit(143); });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1400)); }
}

const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
/* ---- the sent question and the first line of its answer stay between the header and the ask bar when the sheet changes height, the phone turns, or the sheet is closed and opened (TQ-A65410, TQ-0AE292) ---- */
const KEEP_REPLY = "The sign follows the direction of the loop. ".repeat(4), KEEP_LONG = "The sign follows the direction of the loop. ".repeat(9);
const framesFor = (page, n) => page.evaluate(n => new Promise(r => { const f = () => --n <= 0 ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);
/* each viewport gets a browser of its own, so both run beside the reopen steps (two pages of ONE browser disturb each other's touches) */
const keepBrowsers = {};
async function keepBoot(vp, explain = "") {
  const ctx = await (keepBrowsers[vp.width] || browser).newContext({ viewport: vp, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(code => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, CODE);
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
  if (explain) {   // a miss, so Cluck's first reply comes with no send
    await page.evaluate(t => { const f = window.fetch; window.fetch = (u, o) => /(^|\/)explain$/.test(String(u)) ? Promise.resolve(new Response(t, { status: 200, headers: { "content-type": "text/plain" } })) : f(u, o); }, explain);
    await page.click('#q .opt[data-id="b"]'); await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await page.click("#mcGo");
    await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 });
  }
  await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
  await page.waitForFunction(() => { const b = document.querySelector("#cluck .cl-ft .ask .send"), ta = document.querySelector("#cluck .cl-ft .ask textarea"); return !!b && !!ta && !ta.disabled; }, null, { timeout: 8000 });
  page.cdp = await ctx.newCDPSession(page);
  return page;
}
/* at a stop, and the newest question has not moved for 20 frames */
const keepRest = page => page.waitForFunction(() => { const el = document.getElementById("cluck"), q = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me")].at(-1); const y = q ? Math.round(q.getBoundingClientRect().top) : 0, k = el.dataset.state + y;
  window.__still = window.__stillK === k ? (window.__still || 0) + 1 : 0; window.__stillK = k; return (el.dataset.state === "peek" || el.dataset.state === "full") && window.__still > 20; }, null, { timeout: 8000, polling: "raf" });
async function keepSend(page, text = KEEP_REPLY, msg = "Why is it negative?") {
  const n = await page.evaluate(() => window.__s.length), ta = page.locator("#cluck .cl-ft .ask textarea");
  await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"); return !!t && !t.disabled; }, null, { timeout: 8000 });
  await ta.fill(msg); await ta.press("Enter");
  await page.waitForFunction(n => window.__s.length > n && document.getElementById("cluck").dataset.state === "full", n, { timeout: 8000 });
  await keepRest(page);
  if (text) await keepReply(page, text);
}
async function keepReply(page, text = KEEP_REPLY) {
  await page.evaluate(t => { const h = window.__s.at(-1); h.push(t); h.close(); }, text);
  await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 20000 });
  await framesFor(page, 20);
}
async function keepSwipe(page, x, y0, y1) {
  const t = (type, y) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await t("touchStart", y0); for (let i = 1; i <= 6; i++) { await t("touchMove", y0 + (y1 - y0) * i / 6); await framesFor(page, 1); } await t("touchEnd");
}
const keepBarY = page => page.evaluate(() => { const r = document.querySelector("#cluck .cl-bar").getBoundingClientRect(); return r.top + r.height / 2; });
const keepSee = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), R = e => e.getBoundingClientRect();
  const q = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me")].at(-1), re = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .wreply")].at(-1);
  const w = document.createTreeWalker(re, NodeFilter.SHOW_TEXT); let line = null;
  for (let t; !line && (t = w.nextNode());) if (t.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); line = g.getClientRects()[0]; }
  const bd = el.querySelector(":scope > .cl-bd:not(.ag-clone)"), more = el.querySelector(".cl-more"), end = Math.min(R(bd).bottom - (parseFloat(getComputedStyle(bd).getPropertyValue("--fb")) || 0), bd.classList.contains("below") ? R(more).top + 4 : 1e9, R(el.querySelector(".cl-ft")).top);
  const rows = []; { const tw = document.createTreeWalker(re, NodeFilter.SHOW_TEXT); for (let t; (t = tw.nextNode());) { const g = document.createRange(); g.selectNodeContents(t); for (const r of g.getClientRects()) if (r.width > 1 && !rows.some(l => Math.abs(l.top - r.top) < 6)) rows.push(r); } }
  const hdrY = R(el.querySelector(".cl-bar")).bottom, whole = rows.filter(r => r.top >= hdrY - 1 && r.bottom <= end + 0.5).length;
  return { lines: rows.length, whole, sheet: el.dataset.state, hdr: Math.round(R(el.querySelector(".cl-bar")).bottom), ask: Math.round(R(el.querySelector(".cl-ft")).top), q: [Math.round(R(q).top), Math.round(R(q).bottom)], line: line ? [Math.round(line.top), Math.round(line.bottom)] : null, pill: el.querySelector(":scope > .cl-bd:not(.ag-clone)").classList.contains("below") };
});
/* at a stop: the question under the header with 2 whole reply lines, or, where those do not fit, the reply's first line there */
function keepSeen(s) {
  const msg = JSON.stringify(s);
  assert.ok(s.line, "the reply has a first line: " + msg);
  if (s.line[0] - s.hdr < 30 && s.line[0] >= s.hdr - 1) { assert.ok(s.q[1] <= s.line[0], "the question is above, one short scroll up: " + msg); return; }
  assert.ok(s.q[0] >= s.hdr - 1 && s.q[1] <= s.ask + 1 && s.q[0] - s.hdr < 30, "the question stands right under the header, or the reply does: " + msg);
  assert.ok(s.whole >= Math.min(2, s.lines), "with the question on top, 2 whole reply lines clear of fade and pill: " + msg);
}
/* a finished reply at full is where the next case starts */
const keepFull = async page => { if (await page.evaluate(() => document.getElementById("cluck").dataset.state) !== "full") await page.locator("#cluck .cl-grab").tap(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 8000 }); await keepRest(page); };
/* in this order on ONE page per viewport: four sends (serve.py allows five), the first three cases share the first reply */
const KEEP_CASES = {
  "keyboard up and down": async p => { await keepSend(p); const vp = p.viewportSize(); await p.locator("#cluck .cl-ft .ask textarea").tap(); await p.setViewportSize({ width: vp.width, height: vp.height - 260 }); await framesFor(p, 15);
    assert.ok(await p.evaluate(() => { const r = document.querySelector("#cluck .cl-ft .ask textarea").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), "the field stays above the keyboard"); await p.setViewportSize(vp); await framesFor(p, 15); },
  "F1 swipe down on the body": async p => { await keepFull(p); await keepSwipe(p, 195, 300, p.viewportSize().height - 40); },   // far enough to settle at half at ANY finger speed: 300 px on 844 sprang back on a slow runner (a slow short swipe is a scroll, by design)
  "F1b tap the reply, drag the header": async p => { await keepFull(p); await keepSwipe(p, 195, 230, 231); await framesFor(p, 5); const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); },
  "F2 turn and back before the words": async p => { await keepSend(p, ""); const clTopPx = () => p.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top"))); const top0 = await clTopPx(), vp = p.viewportSize(); await p.setViewportSize({ width: 844, height: 390 }); await framesFor(p, 10); await p.setViewportSize(vp); await keepRest(p); const top1 = await clTopPx(); console.log(`     F2 ${vp.width}x${vp.height} turn: --cl-top ${top0}px -> ${top1}px`); await keepReply(p); assert.ok(Math.abs(top1 - top0) <= 1, `--cl-top moved after a turn and back: ${top0}px -> ${top1}px`); },
  "F3 close and reopen before the reply": async p => { await keepSend(p, ""); await p.evaluate(() => document.querySelector("#cluck .cl-x").click()); await p.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await p.evaluate(() => window.stemClOpen("explain", null)); await keepRest(p); await keepReply(p); },
  "F5 header drag while the reply stalls": async p => { await keepSend(p, ""); const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); await keepRest(p); await keepReply(p); },
};
const keepCases = async vp => {
  const page = await keepBoot(vp);
  try {
    for (const [name, act] of Object.entries(KEEP_CASES)) await step(`keep ${vp.width}x${vp.height} ${name}`, async () => { await act(page); await keepRest(page); keepSeen(await keepSee(page)); assert.deepEqual(page.errs, []); });
  } finally { await page.context().close(); }
};
/* the settle after the finger is up, frame by frame: the question travels one way, with the sheet */
const keepSettle = async () => {
  const page = await keepBoot(VP);
  try {
    await keepSend(page);
    for (const [name, act] of [["drag", async p => { const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); }], ["drag a short way", async p => { const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 130); }], ["handle tap", async p => { await p.locator("#cluck .cl-grab").tap(); }]]) await step(`keep settle after ${name}: the question moves one way only`, async () => {
      await keepFull(page);
      await page.evaluate(() => { window.__fr = []; const el = document.getElementById("cluck"); const f = () => { const q = el.querySelector(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me").getBoundingClientRect(); window.__fr.push({ t: performance.now(), s: el.dataset.state, q: q.top, b: q.bottom, h: el.querySelector(".cl-bar").getBoundingClientRect().bottom }); if (window.__fr.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await act(page); await keepRest(page);
      const fr = await page.evaluate(() => window.__fr), a = fr.findIndex(f => f.s === "moving"), b = fr.findIndex((f, i) => i > a && f.s === "peek"), set = fr.slice(a, b + 1);
      assert.ok(a >= 0 && b > a, "the sheet settled to half");
      const d = set.slice(1).map((f, i) => f.q - set[i].q), hid = set.filter(f => f.b <= f.h + 1), last = set.at(-1).q - set.at(-2).q;
      console.log(`     settle ${name}: ${set.length} frames, ${Math.round(set.at(-1).t - set[0].t)} ms, q ${Math.round(set[0].q)} -> ${Math.round(set.at(-1).q)}, fully hidden ${hid.length} frames (${hid.length ? Math.round(hid.at(-1).t - hid[0].t) : 0} ms), rest-frame step ${last.toFixed(1)} px, max step ${Math.max(...d.map(Math.abs)).toFixed(1)} px`);
      assert.ok(d.every(x => x >= -1) || d.every(x => x <= 1), "one direction: " + d.map(Math.round).join(","));
      assert.ok(Math.abs(last) <= 8, "no second step in the rest frame: " + last);
      keepSeen(await keepSee(page));
    });
    await step("keep a pull at full that springs back leaves the text where the finger put it", async () => {
      await keepFull(page);
      const top = () => page.evaluate(() => Math.round(document.querySelector("#cluck > .cl-bd .cl-thread .msg.me").getBoundingClientRect().top));
      const was = await top(), scrolled = await page.evaluate(() => Math.round(document.querySelector("#cluck > .cl-bd").scrollTop));
      const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")));
      const t = (type, y) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y, id: 1 }] }), y1 = 200 + scrolled + Math.round(half * 0.3);
      await t("touchStart", 200); for (let i = 1; i <= 6; i++) { await t("touchMove", 200 + (y1 - 200) * i / 6); await framesFor(page, 1); } await framesFor(page, 12); await t("touchEnd"); await keepRest(page);
      assert.equal(await page.evaluate(() => document.getElementById("cluck").dataset.state), "full", "the sheet sprang back");
      const now = await top(); assert.ok(Math.abs(now - was - scrolled) <= 2, `the finger moved the text ${scrolled} px down, it ended ${now - was} px from where it was`);
    });
  } finally { await page.context().close(); }
};
/* the line first fully under the header: where the student reads */
const keepReading = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), top = el.querySelector(".cl-bar").getBoundingClientRect().bottom, w = document.createTreeWalker(el.querySelector(":scope > .cl-bd:not(.ag-clone)"), NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) { if (!t.textContent.trim() || t.parentElement.closest(".sr-only, [hidden], .stg")) continue; const g = document.createRange(); g.selectNodeContents(t);
    const rs = [...g.getClientRects()], i = rs.findIndex(r => r.width > 1 && r.top >= top - 0.5); if (i >= 0) { window.__line = [t, i]; return Math.round(rs[i].top - top); } }
  return null;
});
const keepLineNow = page => page.evaluate(() => { const [t, i] = window.__line, g = document.createRange(); g.selectNodeContents(t); return Math.round(g.getClientRects()[i].top - document.querySelector("#cluck .cl-bar").getBoundingClientRect().bottom); });
const keepHand = vp => step(`keep ${vp.width}x${vp.height} a real scroll up to an older message survives a drag and a reopen; no pin after a reload`, async () => {
  const page = await keepBoot(vp);
  try {
    await step(`keep ${vp.width}x${vp.height} long answer, swipe down: pill and first line`, async () => { await keepSend(page, KEEP_LONG); await keepSwipe(page, 195, 300, page.viewportSize().height - 40); await keepRest(page); const seen = await keepSee(page); assert.ok(seen.pill, "the scroll pill shows"); keepSeen(seen); });
    await keepFull(page); await keepSend(page, KEEP_REPLY, "And now?");
    await keepSwipe(page, 195, 200, 420); await framesFor(page, 30); await keepRest(page);
    assert.ok((await keepSee(page)).q[0] > vp.height / 3, "the swipe scrolled to older text: " + JSON.stringify(await keepSee(page)));
    const from = await keepReading(page);   // where the swipe's momentum left the line, px under the header
    const y = await keepBarY(page); await keepSwipe(page, 195, y, y + 330); await keepRest(page);
    assert.equal(await page.evaluate(() => document.getElementById("cluck").dataset.state), "peek");
    const a = await keepLineNow(page); assert.ok(Math.abs(a - from) <= 2, `after the drag the line being read keeps its place under the header: ${from} px before, got ${a}`);
    await page.evaluate(() => document.querySelector("#cluck .cl-x").click()); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await page.evaluate(() => window.stemClOpen("explain", null)); await keepRest(page);
    const b = await keepLineNow(page); assert.ok(Math.abs(b - from) <= 2, `after a reopen the line being read keeps its place under the header: ${from} px before, got ${b}`);
    const pinned = () => page.evaluate(() => document.getElementById("cluck")?.classList.contains("cl-pin") ?? false);
    const open = async () => { await page.evaluate(() => window.stemClOpen("explain", null)); await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek", null, { timeout: 8000 }); await framesFor(page, 30); };
    if (vp !== VP) return;                                             // once is enough: the reload path has no size in it
    await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 }); await open();
    assert.equal(await pinned(), false, "no pin after a reload");
  } finally { await page.context().close(); }
});

/* an iPhone 390 in Safari with its bars: the half stop is high enough for 2 reply lines */
const keepShort = vp => step(`keep ${vp.width}x${vp.height} half: 2 whole reply lines after a swipe and after a reopen in the wait, and the first line stays put while it types`, async () => {
  const page = await keepBoot(vp);
  try {
    const two = async tag => { const s = await keepSee(page); assert.equal(s.sheet, "peek", tag); keepSeen(s); assert.ok(s.whole >= 2, `${tag}: 2 whole reply lines clear of header, fade and pill: ` + JSON.stringify(s)); };
    await keepSend(page); await keepSwipe(page, 195, 240, page.viewportSize().height - 40); await keepRest(page); await two("after the swipe");
    await keepSend(page, "", "And now?"); await page.evaluate(() => document.querySelector("#cluck .cl-x").click()); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await page.evaluate(() => window.stemClOpen("explain", null)); await keepRest(page);
    await page.evaluate(() => { window.__ys = []; const el = document.getElementById("cluck"); const f = () => { const re = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .wreply")].at(-1), t = document.createTreeWalker(re, NodeFilter.SHOW_TEXT).nextNode(); if (t?.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); const r = g.getClientRects()[0]; if (r) window.__ys.push(r.top); } if (window.__ys.length < 900) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await keepReply(page); await keepRest(page); await two("reopened in the wait, then answered");
    const ys = await page.evaluate(() => window.__ys);
    assert.ok(ys.length > 5 && Math.max(...ys) - Math.min(...ys) <= 0.5, `the first reply line moved ${Math.max(...ys) - Math.min(...ys)} px after the first word (${ys.length} frames)`);
    assert.deepEqual(page.errs, []);
  } finally { await page.context().close(); }
});
const keepViewport = async vp => {
  keepBrowsers[vp.width] = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
  try { await keepCases(vp); await keepHand(vp); if (vp === VP) await keepShort({ width: 390, height: 664 }); } finally { await keepBrowsers[vp.width].close().catch(() => {}); delete keepBrowsers[vp.width]; }
};
/* the phone's half stop: a touch moves nothing, and 2 lines stand whole above the "N lines" pill */
const HALF_LONG = Array.from({ length: 13 }, (_, i) => `Point ${i + 1}: more work goes in than comes out here.`).join("\n\n");
const HALF_FORMULA = "The work over one cycle is the loop area:\n\n$$W = -\\oint P\\,dV$$\n\nSo the net work done by the gas is negative and heat flows out into the room around it, which is why the sign is negative.\n\nThe loop runs counterclockwise, so more work goes in than comes out.";
/* every drawn line of the sheet's body (screen y); a drawn formula is one line, with its box */
const halfSee = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), bd = el.querySelector(":scope > .cl-bd:not(.ag-clone)"), rows = [], seen = new Set();
  const w = document.createTreeWalker(bd, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const p = t.parentElement; if (!t.textContent.trim() || p.closest(".sr-only, .katex-mathml, [hidden]")) continue;
    const box = p.closest(".katex-display"); if (box && seen.has(box)) continue; seen.add(box);
    const g = document.createRange(); g.selectNodeContents(t);
    let base = 0;   // from a text rect's top to its baseline: a zero-height inline box sits on it
    if (!box) { const m = document.createElement("span"); m.style.display = "inline-block"; t.before(m); const r = g.getClientRects()[0]; if (r) base = m.getBoundingClientRect().bottom - r.top; m.remove(); g.selectNodeContents(t); }
    for (const r of box ? [box.getBoundingClientRect()] : g.getClientRects()) if (r.width > 1) rows.push({ t: r.top, b: r.bottom, base: box ? r.bottom : r.top + base, box: !!box, reply: !!p.closest(".wreply") });
  }
  const re = []; for (const r of rows.filter(r => r.reply)) { const l = re.at(-1); if (l && r.t < l.b - 2) { l.b = Math.max(l.b, r.b); l.base = Math.max(l.base, r.base); } else re.push({ ...r }); }
  const hdr = el.querySelector(".cl-bar").getBoundingClientRect().bottom, first = rows.find(r => r.b > hdr + 1);
  const more = el.querySelector(".cl-more"), q = [...bd.querySelectorAll(".msg.me")].at(-1)?.getBoundingClientRect();
  return { state: el.dataset.state, q: q ? [q.top, q.bottom] : null, hdr, gap: first ? first.t - hdr : 0, tops: rows.map(r => r.t), re, pill: bd.classList.contains("below") ? more.getBoundingClientRect().top + parseFloat(getComputedStyle(more, "::before").top) : null };   // the pill as it is seen
});
async function halfTouch(page, tag) {   // the text rides with the header: each line keeps its place under it (TQ-23CFC2)
  const y = await keepBarY(page), t = (type, at) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 120, y: at, id: 1 }] });
  for (const dy of [-6, -150, 6]) {
    const a = await halfSee(page); assert.equal(a.state, "peek", tag);
    await t("touchStart", y); await framesFor(page, 2); await t("touchMove", y + dy); await framesFor(page, 3);
    const d = await halfSee(page), all = d.hdr - a.hdr, moved = Math.max(...a.tops.map((v, i) => Math.abs(d.tops[i] - v - all)));
    await t("touchMove", y); await framesFor(page, 12); await t("touchEnd"); await keepRest(page);
    assert.equal(d.state, "dragging", tag);
    assert.ok(moved <= 1, `${tag}: a header touch and ${dy} px moved a line ${moved.toFixed(1)} px`);
  }
}
const toHalf = async page => { const y = await keepBarY(page); await keepSwipe(page, 195, y, y + 330); await keepRest(page); assert.equal((await halfSee(page)).state, "peek", "at half"); };
const keepHalf = async () => {
  const with_ = async (vp, explain, fn) => { const page = await keepBoot(vp, explain); try { await fn(page); assert.deepEqual(page.errs, []); } finally { await page.context().close(); } };
  await step("half: a touch on the header keeps every line at its place under the header (long reply after a send)", () => with_(VP, "", async page => {
    await keepSend(page, HALF_LONG); await toHalf(page); await halfTouch(page, "after a send");
  }));
  await step("half: a touch on the header keeps every line at its place under the header (long reply, opened and rested, no send)", () => with_(VP, HALF_LONG, async page => {
    await page.waitForFunction(() => /Point 13/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 20000 }); await keepRest(page);
    await halfTouch(page, "no send");
  }));
  await step("half to full by the grab, no send: the text travels with the sheet and no dead space stays under the header", () => with_(VP, HALF_LONG + "\n\nPoint 14: and more.\n\nPoint 15: and more.\n\nPoint 16: the end.", async page => {   // longer than the full sheet: no free room
    await page.waitForFunction(() => /Point 16: the end/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 20000 }); await keepRest(page);
    await page.evaluate(() => { window.__fr = []; const el = document.getElementById("cluck"), w = el.querySelector(":scope > .cl-bd:not(.ag-clone) .wtext"), n = document.createTreeWalker(w, NodeFilter.SHOW_TEXT).nextNode(), g = document.createRange(); g.selectNodeContents(n);
      const f = () => { window.__fr.push([g.getClientRects()[0].top, el.querySelector(".cl-bar").getBoundingClientRect().bottom]); if (window.__fr.length < 200) requestAnimationFrame(f); }; f(); });
    await page.locator("#cluck .cl-grab").tap(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 8000 }); await keepRest(page);
    const fr = await page.evaluate(() => window.__fr), step_ = i => Math.max(...fr.slice(1).map((f, k) => Math.abs(f[i] - fr[k][i]))), s = await halfSee(page);
    console.log(`     no send, half to full: gap ${s.gap.toFixed(1)}, biggest step text ${step_(0).toFixed(1)}, header ${step_(1).toFixed(1)}`);
    const card = await page.evaluate(() => { const el = document.getElementById("cluck"), c = el.querySelector(":scope > .cl-bd:not(.ag-clone) .vc-slot"); return c ? c.getBoundingClientRect().top - el.querySelector(".cl-bar").getBoundingClientRect().bottom : Infinity; });
    const gap = Math.min(s.gap, card);   // TQ-A1B0C1: the card stands first now, above its reply: the space is measured to it (its words start a padding lower)
    assert.ok(gap <= 16 && gap >= -1, `dead space under the header at full: ${gap.toFixed(1)} px`);
    assert.ok(step_(0) <= step_(1) + 8, `the text jumped ${step_(0).toFixed(1)} px in one frame, the sheet ${step_(1).toFixed(1)}`);
  }));
  const halfPill = (name, vp, text, check) => step(`half ${vp.width}x${vp.height} ${name}`, () => with_(vp, "", async page => {
    await keepSend(page, text); await toHalf(page);
    const s = await halfSee(page);
    assert.ok(s.pill !== null, "the pill shows");
    check(s, s.re.filter(l => l.t >= s.hdr - 1), JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q, re: s.re.slice(0, 3) }));
  }));
  const twoFree = (s, re, msg) => assert.ok(re.length >= 2 && re[1].base <= s.pill + 0.5, "2 reply lines clear of the pill to their baseline: " + msg);
  await halfPill("long: the question stays whole under the header and 2 reply lines are clear of the pill", VP, HALF_LONG, (s, re, msg) => {
    assert.ok(s.q[0] >= s.hdr - 1 && s.q[0] - s.hdr < 30 && s.q[1] <= s.pill, "the question stands whole under the header: " + msg); twoFree(s, re, msg);
  });
  await halfPill("long: 2 reply lines are clear of the pill", { width: 390, height: 664 }, HALF_LONG, twoFree);
  await halfPill("formula: the drawn formula is whole above the pill", VP, HALF_FORMULA, (s, re, msg) => {
    const f = re.find(l => l.box); assert.ok(f && f.b <= s.pill + 0.5, "the formula is whole: " + msg);
  });
};
/* lanes, one browser each (time: a smoke is stopped at 240 s) */
/* TQ-D07A96: chat, next problem, back: the sheet opens on the student's question with the reply under it, not on the oldest text */
const reopen = async () => { for (const reload of [false, true]) for (const vp of [VP, { width: 390, height: 664 }]) await step(`${reload ? "reload" : "next + back"} ${vp.width}x${vp.height}: the sheet opens on the last question and its reply`, async () => {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); for (const c of [1, 2]) localStorage.setItem("stem-welcome-done-CALC1_NBCK" + c, "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; });
  try {
    const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    const at = code => page.waitForFunction(c => !document.getElementById("splash") && window.stemBank?.code && location.hash === "#" + c && !document.getElementById("freeze").hidden, code, { timeout: 15000 });
    const openSheet = async () => { await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .cl-ft .ask textarea"), null, { timeout: 8000 }); };
    await page.goto(`${BASE}/?ui=v7#BANK_NBCK`); await at("CALC1_NBCK1");
    await openSheet(); await keepSend(page, HALF_LONG);
    if (reload) { await page.reload(); await at("CALC1_NBCK1"); }
    else for (const code of ["CALC1_NBCK2", "CALC1_NBCK1"]) { await page.evaluate(c => { location.hash = "#" + c; }, code); await at(code); await framesFor(page, 30); }
    await openSheet(); await keepRest(page);
    const s = await halfSee(page), re = s.re.filter(l => l.t >= s.hdr - 1), msg = JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q, re: s.re.slice(0, 3) });
    assert.ok(re.length >= 2 && re[1].base <= (s.pill ?? vp.height) + 0.5, "2 reply lines: " + msg);
    if (vp === VP) assert.ok(s.q[0] - s.hdr >= 0 && s.q[0] - s.hdr <= 16, "the question stands under the header: " + msg);
    else assert.ok(re[0].t - s.hdr <= 60, "the last question or its reply is at the header: " + msg);
    if (reload) { assert.equal(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-pin")), false, "placed, not pinned"); page.cdp = await ctx.newCDPSession(page); await halfTouch(page, "after a reload"); }
    assert.deepEqual(page.errs, []);
  } finally { await ctx.close(); }
}); };
/* the first reply above the question is not cached: after a reload it arrives after the one placement and grows the list */
const twoCards = async () => { for (const [height, reducedMotion] of [[844, "reduce"], [844, "no-preference"], [664, "no-preference"]]) await step(`reload ${VP.width}x${height}, 2 verdict cards, 3 line first reply, motion ${reducedMotion}: the question ends under the header`, async () => {
  const ctx = await browser.newContext({ viewport: { width: VP.width, height }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-CALC1_NBCK1", "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; });
  await ctx.route(/\/explain$/, r => r.fulfill({ status: 200, contentType: "text/plain", body: "QUACK. Check the direction of the loop on the plot first. Then decide which way the area counts, and look at the sign once more before you pick." }));
  try {
    const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    const at = () => page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    const typed = () => page.waitForFunction(() => /before you pick/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 20000 });
    await page.goto(`${BASE}/?ui=v7#BANK_NBCK`); await at();
    for (const [i, id] of ["b", "c"].entries()) { await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo"); await page.waitForFunction(n => window.__drill.state.tries.length === n, i + 1, { timeout: 8000 }); }
    await page.locator("#cluckBtn").tap(); await typed(); await keepSend(page, HALF_LONG);
    await page.reload(); await at(); await framesFor(page, 60); await page.locator("#cluckBtn").tap(); await typed(); await keepRest(page);
    const s = await halfSee(page), re = s.re.filter(l => l.t >= s.hdr - 1), msg = JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q });
    assert.equal(await page.locator("#clTabEP .vc-slot").count(), 2, "2 cards");
    if (height === 844) assert.ok(s.q[0] - s.hdr >= 0 && s.q[0] - s.hdr <= 16, "the question stands under the header: " + msg);
    else assert.ok(s.q[0] - s.hdr <= 16 && re.length >= 2 && re[0].t - s.hdr <= 60 && re[1].base <= s.pill + 0.5, "the question or its reply is at the header, 2 lines free: " + msg);
    assert.equal(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-pin")), false, "no pin left");
    assert.deepEqual(page.errs, []);
  } finally { await ctx.close(); }
}); };
await Promise.all([reopen(), keepViewport(VP), keepViewport({ width: 360, height: 640 })]);
keepBrowsers[VP.width] = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
try { await Promise.all([twoCards(), keepSettle().then(keepHalf)]); } finally { await keepBrowsers[VP.width].close().catch(() => {}); }
await browser.close().catch(() => {});
kill();
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
