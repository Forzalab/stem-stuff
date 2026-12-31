// Cluck's phone drag at 390x844 (the one v1 sheet). The REAL sheet moves by a transform
// translateY while a finger drags; the ask bar stays pinned to the screen bottom; release
// follows snapV1 (sheet.mjs): from full, more than 64px below the dock closes, a > 400 px/s
// down fling past the dock closes, anything else settles at the nearest stop. A swipe up
// that starts on the reply body rises to full, then the same finger scrolls the body.
// Own serve.py + a stub OpenRouter, like cluck-more.
//   node tests/cluck-drag.pw.mjs <port> [shots dir]
import { BROWSER, launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled as animSettled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not on time (the local `settled` below waits for the sheet's state)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8880", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "cdrag-")), banks = join(tmp, "banks"), SHOTS = process.argv[3] || tmp;
mkdirSync(banks); mkdirSync(SHOTS, { recursive: true });
const txt = md => [{ type: "text", md }];
const PROBS = [1, 2].map(n => ({ code: `CALC1_CDR${n}`, title: `Drag ${n}`, type: "mc", shuffle: false, body: txt(`A car rounds a flat curve (${n}). Pick one.`), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: `Drag ${n}`, key: "Tick: a", slip: { b: "Two is not one." } } }));
/* ui-v7 long-MC first stop (TQ: clTop must read v7 qcard .qtext, not h2.qhead) */
PROBS.push({ code: "CALC1_CDR3", title: "Long MC", type: "mc", shuffle: false, body: txt("A block slides down a frictionless ramp of height h and then crosses a rough patch of length L. Which statement best describes its motion after the patch?"), correct: "a",
  choices: ["speed rises", "energy lost", "work is μmgL"].map((md, i) => ({ id: "abc"[i], md })), wrong: [{ choice: "b", hint: "QUACK. Energy is not lost." }],
  saccharine: { title: "Long MC", key: "Use: energy conservation\nAnswer: a", slip: { b: "Energy is not lost." } } });
writeFileSync(join(banks, "BANK_CDRAG.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const REPLY = ["POOF! A wish is a wish.\n", "Tick: a. Egg-cellent."];
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  if (!JSON.parse(body).stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  let i = 0;
  const t = setInterval(() => {
    if (i < REPLY.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: REPLY[i++] } }] })}\n\n`);
    else { res.end("data: [DONE]\n\n"); clearInterval(t); }
  }, 60);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-30", STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"),   // a pre-sunset date: the v:1 fixture bank loads (serve.py bank_notice)
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
const VP = { width: 390, height: 844 };

/* a wrong pick streams Cluck's reply; the idle duck's tap opens the phone sheet on it (as cluck-more) */
/* v7: the ask bar floats .75rem above the sheet's bottom (ask-glass.css html.ui-v7 .cl > .cl-ft, Tony Nov 28), so "on the screen bottom" is exactly 12px up */
const GAP = 12;
async function openSheet({ vp = VP, code = null, ui = "" } = {}) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, ...(BROWSER !== "firefox" && { isMobile: true }), serviceWorkers: "block", ...(ui === "off" && { ui: "off" }) });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/${ui === "v7" ? "?ui=v7&vc=0" : "?vc=0"}#BANK_CDRAG`);   // vc=0: phone sheet drag spec, not the verdict card spec
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  if (code) {
    await page.evaluate(c => { location.hash = "#" + c; }, code);
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.getElementById("freeze").hidden && (document.querySelector("#q")?.textContent || "").length > 20, code, { timeout: 8000 });
  }
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  if (ui === "v7") {
    await page.click('#q .opt[data-id="b"]');
    await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 });
    await page.click("#mcGo");
  } else { await page.click('.opt[data-id="b"]'); await page.click(ui === "off" ? '.ch[data-id="b"] .send' : "#mcGo"); }
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 });
  await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });
  if (ui === "v7") await page.waitForFunction(() => !!document.querySelector("#blocks > .qtext"), null, { timeout: 5000 });   // qcard.js builds on the rAF after #blocks fills (no fixed sleep)
  await page.evaluate(() => window.stemIdleTap());
  await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 4000 });
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "peek", null, { timeout: 4000 });   // the rise has settled
  await animSettled(page, "#cluck");
  await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.classList.contains("cl-live") && el.style.getPropertyValue("--cl-h") !== ""; }, null, { timeout: 3000 });
  return page;
}
/* ---- phone sheet bug probes: TQ-D955D6 / TQ-906D19 / TQ-4DDD5E ---- */
async function newSheetPage({ chat = false } = {}) {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, ...(BROWSER !== "firefox" && { isMobile: true }), serviceWorkers: "block" });
  await ctx.addInitScript(chat => {
    try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    if (!chat) return;
    const f0 = window.fetch;
    window.fetch = (u, o) => {
      if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
      const enc = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({ start(c) { window.__chat = { w: s => c.enqueue(enc.encode(s)), end: () => c.close() }; } }), { status: 200, headers: { "content-type": "text/plain" } }));
    };
  }, chat);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7&vc=0#BANK_CDRAG`);   // vc=0: staged-chat thread helper, not the verdict card
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  return page;
}
async function openIdleSheet(page) {
  await page.locator("#cluckBtn").tap();
  await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 5000 });
  await animSettled(page, "#cluck");
  await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.classList.contains("cl-live") && el.classList.contains("cl-idle") && [...el.querySelectorAll(".cl-starter")].some(s => s.getClientRects().length); }, null, { timeout: 5000 });
}
// Since #919 the footer holds the only disclaimer: visibleVerify must find exactly one and inPane must stay false (that is how bug 2 is proven).
const visibleVerify = page => page.evaluate(() => [...document.querySelectorAll("#cluck .cl-verify")].filter(e => !e.closest('[aria-hidden="true"]') && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden").map(e => ({ inFt: !!e.closest(".cl-ft"), inPane: !!e.closest("#clTabEP"), text: (e.textContent || "").trim() })));
async function sendStagedChat(page, lines) {
  const RS = "\x1e", ev = (stage, at) => RS + JSON.stringify({ stage, at }) + "\n";
  await page.locator("#cluck .cl-starter").first().tap();
  await page.waitForFunction(() => !!window.__chat, null, { timeout: 5000 });
  await page.evaluate(s => window.__chat.w(s), ev("note", "start"));
  await page.waitForFunction(() => !!document.querySelector("#cluck .cl-thread .stg-tx.stg-run"), null, { timeout: 5000 });
  const text = lines.join("\n") + "\n", last = lines.at(-1);
  await page.evaluate(([a, b]) => { window.__chat.w(a); window.__chat.w(b); }, [ev("note", "end") + ev("write", "start"), text]);
  await page.evaluate(s => { window.__chat.w(s); window.__chat.end(); }, ev("write", "end"));
  await page.waitForFunction(last => {
    const el = document.getElementById("cluck"), w = el.querySelector(".cl-thread .msg:not(.me):last-child .wreply");
    return w && !w.classList.contains("wrun") && !el.querySelector(".stg-tx.stg-run") && (w.textContent || "").includes(last);
  }, last, { timeout: 15000 });
  await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.dataset.state === "full" && !el.classList.contains("cl-flat"); }, null, { timeout: 5000 });
  await animSettled(page, "#cluck");
}
const sheetSample = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), bar = el.querySelector(".cl-bar").getBoundingClientRect();
  const ask = (el.querySelector(".cl-fi .ask") || el.querySelector(".cl-ft .ask")).getBoundingClientRect();
  const lines = [...el.querySelectorAll(".cl-bd:not(.ag-clone) .wtext .wl")].map(e => { const r = e.getBoundingClientRect(); return { t: +r.top.toFixed(2), b: +r.bottom.toFixed(2), text: (e.textContent || "").trim().slice(0, 50) }; });
  return { state: el.dataset.state || "", live: el.classList.contains("cl-live"), flat: el.classList.contains("cl-flat"), top: +el.getBoundingClientRect().top.toFixed(2), barTop: +bar.top.toFixed(2), barBottom: +bar.bottom.toFixed(2), askTop: +ask.top.toFixed(2), askBottom: +ask.bottom.toFixed(2), lines };
});
const footerOverlap = page => page.evaluate(() => {
  const el = document.getElementById("cluck");
  const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  // `>` pins the one footer copy: before #919 a second .cl-verify sat in the pane, so a plain query could match the wrong one.
  const ask = R(el.querySelector(".cl-fi .ask") || el.querySelector(".cl-ft .ask")), ver = R(el.querySelector(".cl-ft > .cl-verify"));
  const texts = [...el.querySelectorAll(".cl-bd:not(.ag-clone) .wtext .wl, .cl-bd:not(.ag-clone) .msg.me .md")].map(e => ({ text: (e.textContent || "").trim().slice(0, 40), r: R(e) }));
  let askArea = 0, verArea = 0; const hits = [];
  for (const t of texts) { const a = area(t.r, ask), v = area(t.r, ver); askArea = Math.max(askArea, a); verArea = Math.max(verArea, v); if (a || v) hits.push({ text: t.text, ask: a, ver: v, rect: t.r }); }
  return { count: texts.length, askArea: +askArea.toFixed(2), verArea: +verArea.toFixed(2), hits: hits.slice(0, 6) };
});
/* the sheet's numbers at rest or during a drag (the real sheet and its pinned ask bar) */
const geo = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), r = el.getBoundingClientRect(), f = el.querySelector(".cl-ft").getBoundingClientRect();
  return { top: Math.round(r.top * 10) / 10, height: Math.round(r.height), opacity: getComputedStyle(el).opacity,
    clTop: el.style.getPropertyValue("--cl-top"), state: el.dataset.state || "", transform: el.style.transform || "",
    ftBottom: Math.round(f.bottom * 10) / 10, innerH: innerHeight };
});
/* every write to the sheet's style attribute, with the --cl-top it held before (MutationObserver oldValue) */
const watchTop = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), re = /--cl-top:\s*([^;]+)/; window.__ct = [];
  const seen = s => { const m = re.exec(s || ""); return m ? m[1].trim() : ""; };
  new MutationObserver(recs => { for (const r of recs) window.__ct.push(seen(r.oldValue)); }).observe(el, { attributes: true, attributeOldValue: true, attributeFilter: ["style"] });
});
const painted = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the drag's transform is painted
async function barPoint(page) {
  const b = await page.locator("#cluck .cl-bar").boundingBox();
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
}
/* a mouse drag from the header (dy < 0 = up), one move per offset, a snapshot after each (painted).
   A slow release holds > 80 ms so end() reads v = 0 and the position alone picks the stop; a
   fling releases at once and keeps the finger's last samples (one painted frame for the read). */
async function drag(page, offsets, { fling = false } = {}) {
  const { x, y } = await barPoint(page);
  await page.mouse.move(x, y); await page.mouse.down();
  const snaps = [];
  for (const dy of offsets) {
    await page.mouse.move(x, Math.max(5, y + dy), { steps: fling ? 2 : 6 });
    if (!fling) { await painted(page); snaps.push(await geo(page)); }
  }
  if (fling) await page.evaluate(() => new Promise(r => requestAnimationFrame(r)));
  else {
    await page.evaluate(() => { window.__lastMoveAt = performance.now(); });   // the last pointermove has been dispatched: the app's t1 is at or before this
    await page.waitForFunction(() => performance.now() - window.__lastMoveAt > 80);   // cluck.js §sheet end(): a sample older than 80 ms reads v = 0
  }
  const n = await page.evaluate(() => (window.__ct || []).length);
  await page.evaluate(() => {
    document.addEventListener("pointerup", () => queueMicrotask(() => {
      const el = document.getElementById("cluck"), dim = document.querySelector(".cl-dim");
      window.__release = { top: Math.round(el.getBoundingClientRect().top * 10) / 10, transform: el.style.transform || "",
        peek: parseFloat(el.style.getPropertyValue("--cl-top")), rr: parseFloat(el.style.getPropertyValue("--rr")),
        pp: parseFloat(el.style.getPropertyValue("--pp")), da: parseFloat(dim.style.getPropertyValue("--da")),
        open: window.stemCluckOpen(), hidden: el.hidden, state: el.dataset.state || "" };
    }), { once: true });
  });
  await page.mouse.up();
  const release = await page.evaluate(() => window.__release);
  const ctDuring = await page.evaluate(n => (window.__ct || []).slice(0, n), n);
  return { snaps, release, ctDuring };
}
const settled = page => page.waitForFunction(() => { const s = document.getElementById("cluck").dataset.state; return s === "full" || s === "peek"; }, null, { timeout: 4000 });

await step("ui-v7: long-MC first stop lifts below the last visible tile (qcard .qtext, not h2.qhead)", async () => {
  const page = await openSheet({ code: "CALC1_CDR3", ui: "v7" });
  await page.waitForFunction(() => document.documentElement.classList.contains("ui-v7") && !!document.querySelector("#blocks > .qtext"), null, { timeout: 5000 });
  const g = await page.evaluate(() => {
    const el = document.getElementById("cluck"), r = el.getBoundingClientRect();
    const opts = [...document.querySelectorAll("#q .choices .opt")].map(o => o.getBoundingClientRect()).filter(r => r.top >= 0 && r.bottom <= innerHeight);
    return { ui7: document.documentElement.classList.contains("ui-v7"), qtext: !!document.querySelector("#blocks > .qtext"), qhead: !!document.querySelector("#blocks > .qhead"),
      state: el.dataset.state || "", clTop: parseFloat(el.style.getPropertyValue("--cl-top")) || 0, top: Math.round(r.top * 10) / 10,
      lastBottom: opts.length ? Math.max(...opts.map(o => o.bottom)) : null, innerH: innerHeight };
  });
  assert.equal(g.ui7, true, "ui-v7 on: " + JSON.stringify(g));
  assert.equal(g.qtext, true, "v7 qcard built .qtext");
  assert.equal(g.state, "peek", "sheet docked at the first stop: " + JSON.stringify(g));
  assert.ok(g.lastBottom != null, "a visible MC tile was measured: " + JSON.stringify(g));
  // Literal copy of firstStopTop's rule (+8px lift, 40% cap) in client/pure_logic_modules/sheet.mjs: a change to that function must fail this test loudly, not pass quietly.
  const cap = g.innerH - Math.round(g.innerH * 0.4);
  const want = Math.min(Math.ceil(g.lastBottom + 8), cap);
  assert.ok(Math.abs(g.clTop - want) <= 1, `first stop ${g.clTop} lifted to the last tile ${g.lastBottom}+8 (want ${want}); ui7=${g.ui7} qtext=${g.qtext} qhead=${g.qhead}`);
  assert.ok(Math.abs(g.top - g.clTop) <= 1, `sheet top ${g.top} at the --cl-top ${g.clTop}: ${JSON.stringify(g)}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("drag up: the real sheet moves by translateY, the ask bar stays on the screen bottom, and release ends at full", async () => {
  const page = await openSheet();
  const before = await geo(page);
  assert.equal(before.state, "peek", "docked at rest: " + JSON.stringify(before));
  assert.ok(before.top > 0 && before.height > 0 && before.opacity !== "0", "the real sheet is visible at the dock: " + JSON.stringify(before));
  await watchTop(page);
  const midDy = -Math.max(20, Math.min(140, Math.round((before.top + 20) / 2)));
  const { snaps, ctDuring, release } = await drag(page, [midDy, -Math.round(before.top + 20)]);   // past the top, from wherever the dock is (v7 docks at 464 of 844)
  const [mid, during] = snaps;
  assert.deepEqual(ctDuring.filter(v => v !== before.clTop), [], "--cl-top held during the drag: " + JSON.stringify([...new Set(ctDuring)]));
  assert.equal(mid.state, "dragging", "the sheet is dragging: " + JSON.stringify(mid));
  assert.ok(mid.top < before.top - 10, "the real sheet moved up with the finger: " + JSON.stringify({ dock: before.top, mid: mid.top }));
  assert.ok(Math.abs(mid.ftBottom - (mid.innerH - GAP)) < 1.5, "the ask bar stays on the screen bottom while the sheet moves: " + JSON.stringify(mid));
  assert.equal(during.top, 0, "the sheet reaches full under the finger: " + JSON.stringify(during));
  assert.match(during.transform, /^translateY\(/, "the real sheet is moved by a transform: " + during.transform);
  const matrix = await page.locator("#cluck").evaluate(el => new DOMMatrix(getComputedStyle(el).transform).toString());
  assert.match(matrix, /^matrix\(1, 0, 0, 1,/, "no scale on the moving sheet: " + matrix);
  assert.ok(during.height > 0 && during.opacity !== "0", "the sheet stays visible while it moves: " + JSON.stringify(during));
  assert.ok(Math.abs(during.ftBottom - (during.innerH - GAP)) < 1.5, "the ask bar stays on the screen bottom at full: " + JSON.stringify(during));
  assert.equal(release.top, 0, "the release holds the finger's position: " + JSON.stringify(release));
  await settled(page);
  const after = await geo(page);
  console.log("     up-release:", JSON.stringify({ dockTop: before.top, endTop: after.top, clTop: after.clTop, state: after.state }));
  assert.equal(after.state, "full", "released up: full");
  assert.equal(after.top, 0, "full: the sheet's top edge is 0");
  assert.equal(after.clTop, before.clTop, "--cl-top stays the dock's source");
  assert.ok(Math.abs(after.ftBottom - (after.innerH - GAP)) < 1.5, "the footer sits on the bottom at full: " + JSON.stringify(after));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.screenshot({ path: join(SHOTS, "drag-up-full-390.png") });
  await page.context().close();
});

await step("the drag keeps the sheet's position and the dock appearance at release; the settle applies the snap", async () => {
  const page = await openSheet();
  await watchTop(page);
  const before = await geo(page);
  const dy = -Math.max(28, Math.min(100, before.top - 20));
  const { snaps, release } = await drag(page, [dy]);
  const during = snaps[0];
  assert.ok(during.top < before.top && during.top > 0, "the drag left the sheet between the stops: " + JSON.stringify({ dock: before.top, drag: during.top }));
  assert.equal(release.top, during.top, "release holds the drag's own top: " + JSON.stringify(release));
  const progress = Math.min(1, Math.max(0, 1 - release.top / release.peek));
  assert.ok(progress > 0.05 && progress < 0.95, "release is between snap points: " + JSON.stringify(release));
  // Dock values (--pp 0, --rr 30, --da 0.8 / 0.96) mirror radiusAt / dimAt in client/pure_logic_modules/sheet.mjs: the test checks the visible look, so it uses literals; importing the functions would let a bug in them agree with itself.
  assert.ok(Math.abs(release.pp) < 0.01 && Math.abs(release.rr - 30) < 0.3 && Math.abs(release.da - 0.8) < 0.01, "the dock appearance holds through the drag: " + JSON.stringify(release));
  await settled(page);
  await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("cl-flat"), null, { timeout: 4000 });
  const after = await page.evaluate(() => ({ flat: document.getElementById("cluck").classList.contains("cl-flat"),
    pp: parseFloat(document.getElementById("cluck").style.getPropertyValue("--pp")),
    rr: parseFloat(document.getElementById("cluck").style.getPropertyValue("--rr")),
    da: parseFloat(document.querySelector(".cl-dim").style.getPropertyValue("--da")) }));
  assert.equal(after.flat, false, "glass returns (no cl-flat) once the sheet rests");
  assert.ok((after.pp === 0 && after.rr === 30 && after.da === 0.8) || (after.pp === 1 && after.rr === 0 && after.da === 0.96), "settle applies snap appearance: " + JSON.stringify(after));
  await page.context().close();
});

await step("UIP6: a tap on the grab (no momentum) springs back to the dock with no overshoot (critical damping)", async () => {
  const page = await openSheet();
  const dock = (await geo(page)).top;
  await page.click("#cluck .cl-grab"); await settled(page);
  assert.equal((await geo(page)).state, "full", "tap: full");
  await page.evaluate(() => { window.__tops = []; const el = document.getElementById("cluck"); (function f() { window.__tops.push(el.getBoundingClientRect().top); if (window.__tops.length < 120) requestAnimationFrame(f); })(); });
  await page.click("#cluck .cl-grab"); await settled(page); await page.waitForFunction(() => window.__tops.length >= 120, null, { timeout: 8000 });   // the whole rAF trace of the spring back
  const max = Math.max(...await page.evaluate(() => window.__tops));
  console.log("     tap-back:", JSON.stringify({ dock, max }));
  assert.equal((await geo(page)).state, "peek", "second tap: peek");
  assert.ok(max <= dock + 0.05, `no overshoot past the dock: max top ${max} vs dock ${dock}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("a small pull down, then release: --cl-top holds, the sheet ends at the same docked top as before the drag", async () => {
  const page = await openSheet();
  const before = await geo(page);
  await watchTop(page);
  const { ctDuring } = await drag(page, [30]);
  assert.deepEqual(ctDuring.filter(v => v !== before.clTop), [], "--cl-top unchanged during the pull down: " + JSON.stringify([...new Set(ctDuring)]));
  await settled(page);
  const after = await geo(page);
  console.log("     down-release:", JSON.stringify({ dockTop: before.top, endTop: after.top, clTop: after.clTop, state: after.state }));
  assert.equal(after.state, "peek", "released back: docked");
  assert.equal(after.top, before.top, "ends at the same top as before the drag");
  assert.equal(after.clTop, before.clTop, "the same --cl-top as before");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("SLICE H: live sheet height follows the viewport at rest and after a resize dropped mid-drag", async () => {
  const liveGeo = page => page.evaluate(() => {
    const el = document.getElementById("cluck"), r = el.getBoundingClientRect(), f = el.querySelector(".cl-ft").getBoundingClientRect(), cs = getComputedStyle(el);
    return { clH: parseFloat(el.style.getPropertyValue("--cl-h")) || 0, h: Math.round(r.height * 10) / 10, ftBottom: Math.round(f.bottom * 10) / 10, innerH: innerHeight,
      state: el.dataset.state || "", overflow: cs.overflow, sheetBg: cs.backgroundColor, shadow: cs.boxShadow,
      afterContent: getComputedStyle(el, "::after").content };
  });
  /* a) resting resize: shrink 852 -> 500 (keyboard-ish); the frozen height and the pinned footer follow */
  let page = await openSheet({ vp: { width: 393, height: 852 } });
  assert.equal((await liveGeo(page)).clH, 852, "opens at the viewport height: " + JSON.stringify(await liveGeo(page)));
  await page.setViewportSize({ width: 393, height: 500 });
  await page.waitForFunction(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) === 500, null, { timeout: 4000 });
  const rest = await liveGeo(page);
  console.log("     rest-shrink:", JSON.stringify(rest));
  assert.equal(rest.clH, 500, "resting resize refits --cl-h");
  assert.ok(Math.abs(rest.h - 500) < 1, "box height (rect.bottom minus its transform) is the viewport height at rest");
  assert.ok(Math.abs(rest.ftBottom - (500 - GAP)) < 1.5, "the pinned footer sits on the shrunken viewport bottom: " + JSON.stringify(rest));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
  /* b) dropped resize: grow 500 -> 852 while the sheet is dragging (not resting); the fit must land at the next rest, never be dropped */
  page = await openSheet({ vp: { width: 393, height: 500 } });
  assert.equal((await liveGeo(page)).clH, 500, "opens at the small viewport height");
  const b = await page.locator("#cluck .cl-bar").boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
  await page.mouse.move(bx, by); await page.mouse.down();
  await page.mouse.move(bx, Math.max(5, by - 70), { steps: 10 });
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "dragging", null, { timeout: 4000 });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForFunction(() => innerHeight === 852, null, { timeout: 4000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // the resize has been dispatched (and dropped) by now
  await page.mouse.up();
  await settled(page);
  await page.waitForFunction(() => !document.querySelector('#cluck').classList.contains('cl-flat'), null, { timeout: 4000 });
  const dropped = await liveGeo(page);
  console.log("     dropped-resize:", JSON.stringify(dropped));
  assert.equal(dropped.clH, 852, "a resize dropped mid-drag is applied at the next rest, not lost: " + JSON.stringify(dropped));
  assert.ok(Math.abs(dropped.h - 852) < 1, "box height follows the restored viewport: " + JSON.stringify(dropped));
  assert.ok(Math.abs(dropped.ftBottom - (852 - GAP)) < 1.5, "the pinned footer sits on the restored viewport bottom");
  /* the skirt is the sheet's own box-shadow now, so overflow stays hidden and the ember ::before is cut to the rounded corners */
  assert.equal(dropped.overflow, "hidden", ".cl-live keeps the phone sheet's overflow:hidden, so nothing inside escapes the rounded clip");
  assert.ok(dropped.shadow.includes(dropped.sheetBg), "the shadow copy paints in the sheet's own colour: " + dropped.shadow);
  assert.ok(dropped.shadow.includes(`${dropped.clH}px`), "the shadow copy sits exactly one box height below (0 var(--cl-h)), filling any stale-height gap: " + dropped.shadow);
  assert.equal(dropped.afterContent, "none", "no ::after skirt pseudo paints under the live sheet");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("E-TEST-53: a visualViewport resize while rising or dragging applies --cl-h only at rest; at rest it applies at once", async () => {
  const clH = page => page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) || 0);
  /* drive visualViewport alone (no window resize, innerHeight untouched): shadow its height, then dispatch on it */
  const fakeVV = (page, h) => page.evaluate(h => { window.__vvH = h; Object.defineProperty(window.visualViewport, "height", { configurable: true, get: () => window.__vvH }); window.visualViewport.dispatchEvent(new Event("resize")); }, h);
  let page = await openSheet({ vp: { width: 393, height: 500 } });
  assert.equal(await clH(page), 500, "opens at the viewport height");
  await fakeVV(page, 650);   // at rest (peek): refits now, through visualViewport and nothing else
  await page.waitForFunction(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) === 650, null, { timeout: 3000 });
  assert.equal((await geo(page)).state, "peek", "resting refit landed while still docked (not deferred): " + JSON.stringify(await geo(page)));
  await page.click("#cluck .cl-grab");   // rise: the toggle spring sets state=moving
  const rising = await page.evaluate(() => new Promise(res => { const el = document.getElementById("cluck");
    const tick = () => { if (el.dataset.state !== "moving") return requestAnimationFrame(tick);
      window.__vvH = 700; Object.defineProperty(window.visualViewport, "height", { configurable: true, get: () => window.__vvH }); window.visualViewport.dispatchEvent(new Event("resize"));
      requestAnimationFrame(() => requestAnimationFrame(() => res({ state: el.dataset.state, clH: parseFloat(el.style.getPropertyValue("--cl-h")) || 0 }))); };
    tick(); }));
  assert.equal(rising.clH, 650, "mid-rise: --cl-h holds the old height until rest: " + JSON.stringify(rising));
  await settled(page);
  await page.waitForFunction(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) === 700, null, { timeout: 4000 });
  const b = await page.locator("#cluck .cl-bar").boundingBox(), bx = Math.round(b.x + b.width / 2), by = Math.round(b.y + b.height / 2);
  await page.mouse.move(bx, by); await page.mouse.down();
  await page.mouse.move(bx, Math.max(5, by - 60), { steps: 8 });
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "dragging", null, { timeout: 4000 });
  await fakeVV(page, 800);
  await painted(page);
  assert.equal(await clH(page), 700, "mid-drag: --cl-h still holds until rest");
  assert.equal((await geo(page)).state, "dragging", "the resize arrived while dragging: " + JSON.stringify(await geo(page)));
  await page.mouse.up();
  await settled(page);
  await page.waitForFunction(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-h")) === 800, null, { timeout: 4000 });
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("snapV1: from full, a slow drag ending more than 64px below the dock closes the sheet", async () => {
  const page = await openSheet();
  const dock = (await geo(page)).top;
  await page.click("#cluck .cl-grab"); await settled(page);
  assert.equal((await geo(page)).state, "full", "tapped to full");
  const { snaps, release } = await drag(page, [Math.round(dock + 90)]);
  assert.equal(snaps[0].state, "dragging", "the real sheet followed the finger down: " + JSON.stringify(snaps[0]));
  assert.ok(release.top > dock + 64, "the release is more than 64px below the dock: " + JSON.stringify({ dock, release }));
  await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
  const after = await page.evaluate(() => ({ open: window.stemCluckOpen(), hidden: document.getElementById("cluck").hidden, transform: document.getElementById("cluck").style.transform }));
  assert.equal(after.open, false, "the sheet is closed");
  assert.equal(after.hidden, true, "the sheet is hidden");
  assert.equal(after.transform, "", "the close resets the drag transform");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("snapV1: from full, a fast down fling past the dock closes even short of 64px below it", async () => {
  const page = await openSheet();
  const dock = (await geo(page)).top;
  await page.click("#cluck .cl-grab"); await settled(page);
  const { release } = await drag(page, [Math.round(dock + 15)], { fling: true });
  assert.ok(release.top > dock && release.top < dock + 64, "the release is just past the dock: " + JSON.stringify({ dock, release }));
  await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
  const after = await page.evaluate(() => ({ open: window.stemCluckOpen(), hidden: document.getElementById("cluck").hidden }));
  assert.equal(after.open, false, "a fast down fling past the dock closed the sheet");
  assert.equal(after.hidden, true, "the sheet is hidden after the fling close");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("snapV1: from full, a slow drag short of 64px below the dock settles at the nearest stop (the dock)", async () => {
  const page = await openSheet();
  const dock = (await geo(page)).top;
  await page.click("#cluck .cl-grab"); await settled(page);
  const { release } = await drag(page, [Math.round(dock + 20)]);
  assert.ok(release.top > dock && release.top < dock + 64, "the slow release is past the dock but under 64px: " + JSON.stringify({ dock, release }));
  await settled(page);
  const after = await geo(page);
  assert.equal(after.state, "peek", "nearest stop: the dock");
  assert.equal(after.top, dock, "back at the docked top: " + JSON.stringify({ dock, after }));
  assert.ok(Math.abs(after.ftBottom - (after.innerH - GAP)) < 1.5, "the ask bar is on the screen bottom at the dock: " + JSON.stringify(after));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* a swipe up that starts on the reply body: the CDP touch driver is Chromium-only (the CI browser) */
if (BROWSER === "chromium") {
  const V7_GAP_MAX = 23, swipe = async look => {   // worst measured rest gap 21.9px + 1.1px margin (upper bound 24)
    const page = look === "v7" ? await openSheet() : await openSheet({ ui: "off" });
    await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd"), pad = document.createElement("div"); pad.style.height = "1200px"; bd.append(pad); });   // the reply must have somewhere to scroll
    await painted(page);
    const s = await page.evaluate(() => { const el = document.getElementById("cluck"), bd = el.querySelector(".cl-bd"), r = bd.getBoundingClientRect(), ft = el.querySelector(".cl-ft").getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(Math.min(r.bottom - 24, ft.top - 24, innerHeight - 160)),
        peek: parseFloat(el.style.getPropertyValue("--cl-top")) || 0 }; });
    const endY = Math.max(20, Math.round(s.y - s.peek - 120));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await touch("touchStart", s.x, s.y);
    for (let i = 1; i <= 12; i++) await touch("touchMove", s.x, Math.round(s.y + (endY - s.y) * i / 12));
    await painted(page);
    const during = await page.evaluate(v7 => { const el = document.getElementById("cluck"), bd = el.querySelector(".cl-bd"), f = el.querySelector(".cl-ft").getBoundingClientRect();
      const o = { top: Math.round(el.getBoundingClientRect().top * 10) / 10, state: el.dataset.state || "", scrollTop: bd.scrollTop,
        ftBottom: Math.round(f.bottom * 10) / 10, innerH: innerHeight };
      if (v7) { const w = document.querySelector("#cluck > .cl-bd .wtext"), r = (w.closest(".msg") || w).getBoundingClientRect(), bar = el.querySelector(".cl-bar").getBoundingClientRect();   // v7: the reply block's first line (.msg holds the first .wtext under the stage/QUACK rows)
        o.y = Math.round(r.top * 10) / 10; o.barBottom = Math.round(bar.bottom * 10) / 10; }
      return o; }, look === "v7");
    assert.equal(during.state, "dragging", "the finger still owns the sheet: " + JSON.stringify(during));
    assert.equal(during.top, 0, "the sheet rose to full under the finger");
    assert.ok(during.scrollTop > 0, "the same finger scrolls the body at full: " + JSON.stringify(during));
    assert.ok(Math.abs(during.ftBottom - (during.innerH - (look === "v7" ? GAP : 0))) < 1.5, "the ask bar stays on the screen bottom at full: " + JSON.stringify(during));   // the ask bar floats 12px above the bottom in v7, flush in the old look
    await touch("touchEnd");
    await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 5000 });
    await animSettled(page, "#cluck");
    const after = await page.evaluate(v7 => { const el = document.getElementById("cluck"), o = { top: Math.round(el.getBoundingClientRect().top * 10) / 10,
      scrollTop: document.querySelector("#cluck .cl-bd").scrollTop, state: el.dataset.state };
      if (v7) { const w = document.querySelector("#cluck > .cl-bd .wtext"), r = (w.closest(".msg") || w).getBoundingClientRect(), bar = el.querySelector(".cl-bar").getBoundingClientRect();
        o.y = Math.round(r.top * 10) / 10; o.barBottom = Math.round(bar.bottom * 10) / 10; }
      return o; }, look === "v7");
    assert.equal(after.top, 0, "the sheet stays full after the release");
    if (look === "v7") {
      const restGap = Math.round((after.y - after.barBottom) * 10) / 10; console.log(`     v7 swipe rest gap: ${restGap}px (limit ${V7_GAP_MAX}px) · during ${JSON.stringify(during)} · after ${JSON.stringify(after)}`);
      assert.ok(after.y <= during.y + 1, "the first reply line is not lower than where the finger left it: " + JSON.stringify({ during, after }));
      assert.ok(restGap <= V7_GAP_MAX, `the first reply line is at most ${V7_GAP_MAX}px under the header at rest (gap ${restGap}px): ` + JSON.stringify({ during, after }));
    } else {
      assert.ok(after.scrollTop >= during.scrollTop, "the body keeps its scroll: " + JSON.stringify(after));
    }
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  };
  for (const look of ["off", "v7"]) await step(`${look === "off" ? "old look" : "v7"}: a swipe up from the reply body rises to full, then the same finger scrolls the body`, () => swipe(look));
} else console.log("skip  body swipe: the CDP touch driver is Chromium-only");

await step("sheet bug 2: exactly one disclaimer is visible (footer), not the old pane copy", async () => {
  const page = await newSheetPage();
  await openIdleSheet(page);
  const v = await visibleVerify(page);
  assert.equal(v.length, 1, "visible disclaimers: " + JSON.stringify(v));
  assert.equal(v[0].inFt, true, "the one disclaimer lives in the footer: " + JSON.stringify(v));
  assert.equal(v[0].inPane, false, "no old pane disclaimer: " + JSON.stringify(v));
  assert.equal(v[0].text, "verify b4 use lol", "disclaimer text");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("sheet bug 4 TQ-4DDD5E: idle sheet first content sits under the header (gap <=16px)", async () => {
  const page = await newSheetPage();
  await openIdleSheet(page);
  const g = await page.evaluate(() => {
    const el = document.getElementById("cluck"), bar = el.querySelector(".cl-bar").getBoundingClientRect();
    const cand = [...el.querySelectorAll("#clTabEP .cl-quack, #clTabEP .msg .wtext .wl, #clTabEP .cl-starter, #clTabEP .msg")]
      .find(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().height > 0);
    const r = cand.getBoundingClientRect();
    return { barBottom: +bar.bottom.toFixed(2), firstTop: +r.top.toFixed(2), gap: +(r.top - bar.bottom).toFixed(2), first: (cand.className || cand.tagName) + ":" + (cand.textContent || "").trim().slice(0, 30), starters: [...el.querySelectorAll(".cl-starter")].filter(s => s.getClientRects().length).length };
  });
  assert.ok(g.starters > 0, "idle starters are visible: " + JSON.stringify(g));
  assert.ok(g.gap <= 16, `idle header -> first content gap ${g.gap}px must be <=16px: ${JSON.stringify(g)}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("TQ-23CFC2: idle sheet, header dragged down and up: the first line keeps its distance to the header in each frame", async () => {
  const page = await newSheetPage();
  await openIdleSheet(page);
  await page.locator("#cluck .cl-grab").focus(); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 4000 });
  await animSettled(page, "#cluck");
  const gap = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.getElementById("cluck"), head = el.querySelector(".cl-bar").getBoundingClientRect().bottom;
    r({ state: el.dataset.state, gap: el.querySelector("#clTabEP .msg .wtext").getBoundingClientRect().top - head, head });
  }))));
  const was = await gap(), b = await page.locator("#cluck .cl-bar").boundingBox();
  const x = Math.round(b.x + b.width * 0.4), y = Math.round(b.y + b.height * 0.6);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ty) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: ty, id: 1 }] });
  await touch("touchStart", y);
  for (const dy of [40, 100, 180, 260, 180, 100]) {
    await touch("touchMove", y + dy);
    const now = await gap();
    assert.equal(now.state, "dragging", JSON.stringify(now));
    assert.ok(now.head - was.head > dy - 20, "the header follows the finger: " + JSON.stringify({ dy, was, now }));
    assert.ok(Math.abs(now.gap - was.gap) <= 1, `at ${dy} px the first line left its place under the header: ${was.gap.toFixed(1)} -> ${now.gap.toFixed(1)}`);
  }
  await touch("touchEnd");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("sheet bug 1 TQ-D955D6: header touch-down + 6px up keeps every reply line's place under the header (no rest/drag layout swap)", async () => {
  const page = await openSheet({ ui: "v7" });
  /* Deterministic reply state: wait until the /explain reply is fully typed (both lines) and its finished status line is in the
     sheet before the touch drag starts. On a loaded CI runner the sheet opens while the first line is still typing
     ("POOF! A wish is a"), so a fixed read right after openSheet saw only one partial line. */
  await page.waitForFunction(() => {
    const el = document.getElementById("cluck"), w = el.querySelector(".cl-bd:not(.ag-clone) .wtext");
    if (!w || w.classList.contains("wrun")) return false;
    return [...w.querySelectorAll(".wl")].length >= 2 && /Tick: a\. Egg-cellent\./.test(w.textContent || "") && !!el.querySelector(".cl-bd:not(.ag-clone) .stg-tx");
  }, null, { timeout: 15000 });
  const before = await sheetSample(page);
  assert.equal(before.state, "peek", "docked at rest: " + JSON.stringify(before));
  assert.ok(before.lines.length >= 2, "a reply is in the sheet: " + JSON.stringify(before));
  const b = await page.locator("#cluck .cl-bar").boundingBox();
  const x = Math.round(b.x + Math.min(140, b.width * 0.4)), y = Math.round(b.y + b.height * 0.72);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ty) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: ty, id: 1 }] });
  await touch("touchStart", y);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await touch("touchMove", y - 6);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const during = await sheetSample(page);
  assert.equal(during.state, "dragging", "the 6px move owns the drag: " + JSON.stringify({ before: before.state, during: during.state }));
  const headerMove = before.barTop - during.barTop;
  assert.ok(Math.abs(headerMove - 6) <= 12, "header follows the finger (moved " + headerMove.toFixed(1) + "px; <=12px from the 6px finger move)");
  const shift = Math.max(...before.lines.map((l, i) => Math.abs(during.lines[i].t - l.t + headerMove)));   // TQ-23CFC2: a short reply rides with the header
  assert.ok(shift <= 1, `reply lines left their place under the header by ${shift.toFixed(1)}px on touch-down + 6px (must stay within 1px): before=${JSON.stringify(before.lines.map(l => l.t))} during=${JSON.stringify(during.lines.map(l => l.t))}`);
  const newest = during.lines.at(-1);
  assert.ok(newest.b <= during.askTop + 0.5, "newest reply line stays above the ask bar during the drag: " + JSON.stringify({ newest, askTop: during.askTop }));
  await touch("touchEnd");
  await page.waitForFunction(() => { const s = document.getElementById("cluck").dataset.state; return s === "peek" || s === "full"; }, null, { timeout: 4000 });
  await animSettled(page, "#cluck");
  const after = await sheetSample(page);
  const sheetMove = Math.abs(after.top - during.top);
  const releaseMove = Math.max(...after.lines.map((l, i) => Math.abs(l.t - during.lines[i].t)));
  assert.ok(releaseMove <= sheetMove + 1, `release moved a reply line ${releaseMove.toFixed(1)}px vs sheet ${sheetMove.toFixed(1)}px: ${JSON.stringify({ during: during.lines.map(l => l.t), after: after.lines.map(l => l.t), duringTop: during.top, afterTop: after.top })}`);
  /* raise it to full, then take room away (the keyboard): the held reply gives way and stays above the ask bar */
  if (after.state === "peek") await page.locator("#cluck .cl-grab").focus().then(() => page.keyboard.press("Enter"));
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 4000 });
  await animSettled(page, "#cluck");
  const vp = page.viewportSize(); await page.setViewportSize({ width: vp.width, height: vp.height - 320 });
  await page.waitForFunction(h => document.getElementById("cluck").getBoundingClientRect().bottom <= h + 1, vp.height - 320, { timeout: 4000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const small = await sheetSample(page);
  console.log(`     full, 320px less room: last line ${small.lines.at(-1).b}, ask bar ${small.askTop}, first line ${small.lines[0].t}`);
  assert.ok(small.lines.at(-1).b <= small.askTop + 0.5, "the reply slid under the ask bar when the room shrank: " + JSON.stringify({ line: small.lines.at(-1), askTop: small.askTop }));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("sheet bug 3 TQ-906D19: reply text overlaps the ask bar or footer disclaimer 0px at rest/peek and full", async () => {
  const page = await newSheetPage({ chat: true });
  await openIdleSheet(page);
  const lines = ["POOF! A wish is a wish.", ...Array.from({ length: 9 }, (_, i) => `Line ${i + 1}: the normal force and gravity act on the car.`), "Line 10: newest reply line."];
  await sendStagedChat(page, lines);
  /* cluck-pin: after a send the thread is pinned at the question; reply lines below the reading box are hidden under the
     fade with the chevron (R3/R7). Bug 3's guarantee is checked at the bottom stop: scrolling to the end leaves every
     reply line above the ask bar and disclaimer (padding-bottom), 0px overlap. After the send the sheet is full; drag it
     down to the half stop, so the old checks below still run at the half stop. */
  const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")) || 0);
  if (half > 0) {
    await drag(page, [Math.round(half)]);
    await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "peek", null, { timeout: 4000 });
    await animSettled(page, "#cluck");
  }
  const toBottom = () => page.evaluate(() => { const ep = document.getElementById("clTabEP"); const bd = ep.parentElement; bd.scrollTop = bd.scrollHeight; });
  await toBottom();
  await painted(page);
  const peek = await footerOverlap(page);
  assert.ok(peek.count >= 8, "reply lines are measured: " + JSON.stringify(peek));
  assert.equal(peek.askArea, 0, "0px reply text overlaps the ask bar at peek: " + JSON.stringify(peek.hits));
  assert.equal(peek.verArea, 0, "0px reply text overlaps the footer disclaimer at peek: " + JSON.stringify(peek.hits));
  await page.click("#cluck .cl-grab");
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 4000 });
  await animSettled(page, "#cluck");
  await toBottom();
  await painted(page);
  const full = await footerOverlap(page);
  assert.equal(full.askArea, 0, "0px reply text overlaps the ask bar at full: " + JSON.stringify(full.hits));
  assert.equal(full.verArea, 0, "0px reply text overlaps the footer disclaimer at full: " + JSON.stringify(full.hits));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* after a reload or next + back a short newest turn leaves the list at its end at full: that is no chat read to its end, so it rides (TQ-23CFC2) */
for (const how of ["reload", "reload, then next + back"]) await step(`TQ-23CFC2: ${how}, then half, full, half: the last question stays under the header`, async () => {
  const page = await newSheetPage({ chat: true });
  await openIdleSheet(page);
  await sendStagedChat(page, ["Yes: the sign is negative."]);
  const ready = () => page.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await page.reload(); await ready();   // nothing sent since this load: the one-time landing, no pin
  if (how !== "reload") {
    const was = await page.evaluate(() => location.hash);
    for (const hash of [was === "#CALC1_CDR2" ? "#CALC1_CDR3" : "#CALC1_CDR2", was]) {
      await page.evaluate(h => { location.hash = h; }, hash);
      await page.waitForFunction(h => document.querySelector("#pcode")?.textContent === h.slice(1) && !document.getElementById("freeze").hidden, hash, { timeout: 8000 });
    }
  }
  const at = stop => page.waitForFunction(s => { const el = document.getElementById("cluck"); return window.stemCluckOpen() && el.dataset.state === s && !el.classList.contains("cl-flat"); }, stop, { timeout: 8000 });
  if (!await page.evaluate(() => window.stemCluckOpen())) await page.locator("#cluckBtn").tap();
  await at("peek"); await animSettled(page, "#cluck");
  const q = () => page.evaluate(() => { const el = document.getElementById("cluck"), me = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .msg.me")].at(-1); return me ? +(me.getBoundingClientRect().top - el.querySelector(".cl-bar").getBoundingClientRect().bottom).toFixed(1) : null; });
  const under = async tag => { const v = await q(); assert.ok(v !== null && v >= -1 && v <= 16, `${tag}: the last question is ${v} px under the header (0 to 16)`); };
  await page.waitForFunction(() => { const el = document.getElementById("cluck"), me = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .msg.me")].at(-1); if (!me) return false; const v = me.getBoundingClientRect().top - el.querySelector(".cl-bar").getBoundingClientRect().bottom; return v >= -1 && v <= 16; }, null, { timeout: 8000 });
  await under("half");
  await drag(page, [-500]); await at("full"); await animSettled(page, "#cluck");
  const top = await q(); assert.ok(top !== null && top >= -1, `full: the last question is on the sheet (${top} px under the header)`);   // a short chat may sit low at full
  const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")));
  await drag(page, [Math.round(half)]); await at("peek"); await animSettled(page, "#cluck"); await under("half again");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* a move between the stops never keeps px it took: full and back ends where it started, after a reload too (TQ-23CFC2) */
for (const [name, vp, chat] of [["a miss, a chat, reload", VP, 6], ["a miss with no chat, reload", { width: 390, height: 664 }, 0]]) await step(`TQ-23CFC2: ${name}: four round trips half, full, half move nothing`, async () => {
  const page = await openSheet({ ui: "v7", vp });
  const at = stop => page.waitForFunction(s => { const el = document.getElementById("cluck"); return window.stemCluckOpen() && el.dataset.state === s && !el.classList.contains("cl-flat"); }, stop, { timeout: 8000 });
  const typed = () => page.waitForFunction(() => { const el = document.getElementById("cluck"); return !el.querySelector(".wrun") && /Egg-cellent/.test(el.querySelector(".cl-bd:not(.ag-clone)").textContent); }, null, { timeout: 15000 });
  await typed();
  if (chat) {
    await page.evaluate(n => { const f0 = window.fetch; window.fetch = (u, o) => /(^|\/)chat$/.test(String(u)) ? Promise.resolve(new Response(Array.from({ length: n }, (_, i) => `Line ${i + 1} of the work says to look at the pressure here.\n\n`).join("") + "Endk.", { status: 200, headers: { "content-type": "text/plain" } })) : f0(u, o); }, chat);
    const field = page.locator("#cluck .cl-ft .ask textarea"); await field.fill("why one"); await field.press("Enter");
    await page.waitForFunction(() => /Endk/.test(document.querySelector("#cluck .cl-thread")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 15000 });
  }
  await page.reload();
  await page.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await page.evaluate(() => window.stemClOpen("explain", null)); await at("peek"); await typed(); await animSettled(page, "#cluck");
  const line = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { const el = document.getElementById("cluck"), w = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .wtext")].filter(e => e.textContent.trim()).at(-1); r(+(w.getBoundingClientRect().top - el.querySelector(".cl-bar").getBoundingClientRect().bottom).toFixed(1)); }))));
  const start = await line(), seen = [];
  for (let i = 0; i < 4; i++) {
    await drag(page, [-600]); await at("full"); await animSettled(page, "#cluck");
    const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")));
    await drag(page, [Math.round(half)]); await at("peek"); await animSettled(page, "#cluck");
    seen.push(await line());
  }
  assert.ok(seen.every(v => Math.abs(v - start) <= 1), `the newest reply moved under the header: ${start} -> ${seen.join(", ")}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill(); stub.close();
console.log(failures ? `${failures} FAIL` : "all ok", "· shots:", SHOTS);
process.exit(failures ? 1 : 0);
