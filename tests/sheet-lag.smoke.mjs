// SHEET-LAG smoke (CLUCK-SHEET-LAG): dragging Cluck's phone sheet was laggy (390x844 touch, html.ui-v7). Deterministic counters (no timing asserts):
//   a  a press under 3px leaves the sheet at rest; the 3px cut starts the drag on the sheet's frozen height (--cl-h), with no viewport reads
//   b  the REAL sheet moves by transform only: no inherited style writes (--rr / --pp) during the drag; the appearance applies at the settle
//   c  cl-flat is for motion only: during a drag the glass is off and no copy work runs; at rest the glass is back on (not cl-flat) and the copy may be rebuilt for the box after it settles
//   d  sanity: the sheet settles to the expected snap state and the ask bar stays pinned at its fixed bottom inset
// Own serve.py + a throwaway bank; /explain is stubbed in the page (no LLM).   node tests/sheet-lag.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp, freePort } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : String(await freePort()), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "sheetlag-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_SHL.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_SHL1", title: "SHL 1", type: "num", answer: "42", body: [{ type: "text", md: "How many students are in the lab? Say it as a number." }],
  saccharine: { title: "SHL 1", key: "Tick: 42" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });

async function openSheet() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = [];
  page.on("pageerror", e => page.errs.push(String(e)));
  await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }));
  await page.goto(`${BASE}/?ui=v7#BANK_SHL`);
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_SHL1", null, { timeout: 8000 });
  await settled(page);
  await page.click("#ans"); await page.keyboard.type("7"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 10000 });
  const opening = await page.evaluate(() => new Promise(resolve => {
    window.stemClOpen("explain", null);
    const el = document.getElementById("cluck"), finalTop = parseFloat(el.style.getPropertyValue("--cl-top"));
    requestAnimationFrame(() => resolve({ firstTop: el.getBoundingClientRect().top, finalTop }));
  }));
  assert.ok(opening.firstTop > opening.finalTop + 1, "sheet rises on its first frame: " + JSON.stringify(opening));
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "peek", null, { timeout: 6000 });   // the rise has settled
  // Wait for the finished reply in the real sheet body (the source the glass copy mirrors once the sheet rests).
  await page.waitForFunction(() => document.querySelector("#cluck .cl-bd .wtext:not(.wrun)")?.textContent.includes("A short canned reply."), null, { timeout: 8000 });
  await settled(page, "#cluck");
  await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.classList.contains("cl-live") && el.style.getPropertyValue("--cl-h") !== ""; }, null, { timeout: 3000 });
  await glassDone(page);
  return page;
}
/* glassDone: the opening's own glass work is over, so a later copy of the reply belongs to the drag. A copy still pending at the press is not lost: ask-glass.js keeps s.dirty
   while the sheet is cl-flat and copies at the release, which reads as "1 !== 0" (TQ-35F198). Done = the copy holds the reply's text, and none of ask-glass's sources is pending:
   its copy timer (timer / dirty / chk), the unlock (onEnd), its 150 ms resize timer (rt). rt keeps its id after it fires, so it needs an order proof: a 150 ms timer set after
   rt was read runs after rt's; the same id then = rt has fired and no new one was set. Any change in between = go round again. */
const glassDone = page => page.evaluate(async () => {
  const sc = document.querySelector("#cluck .cl-bd"), t0 = performance.now();
  for (;;) {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // a size change already made has reached the ResizeObserver
    const s = sc._ag, rt = s?.rt;
    await new Promise(r => setTimeout(r, 150));
    if (s?.clone?.isConnected && s.clone.textContent === sc.textContent && !s.timer && !s.dirty && !s.chk && !s.onEnd && s.rt === rt) return;
    if (performance.now() - t0 > 8000) throw new Error("the opening's glass copy never finished: " + JSON.stringify(s && { clone: !!s.clone, same: s.clone?.textContent === sc.textContent, timer: s.timer, dirty: s.dirty, chk: s.chk, unlock: !!s.onEnd, rt: [rt, s.rt] }));
  }
});
/* the counters, all in the page */
const instrument = page => page.evaluate(() => {
  const W = window.__sl = { ih: 0, own: 0, props: [], clones: 0 };
  const d = Object.getOwnPropertyDescriptor(window, "innerHeight");
  Object.defineProperty(window, "innerHeight", { configurable: true, enumerable: true, get() { W.ih++; if (/cluck\/cluck\.js/.test(new Error().stack.split("\n")[2] || "")) W.own++; return d.get.call(window); } });
  const sp = CSSStyleDeclaration.prototype.setProperty, cl = document.getElementById("cluck");
  CSSStyleDeclaration.prototype.setProperty = function (k, v, ...r) { if (this === cl.style && (k === "--rr" || k === "--pp")) W.props.push([k, String(v)]); return sp.call(this, k, v, ...r); };
  const cn = Node.prototype.cloneNode;
  Node.prototype.cloneNode = function (deep, ...r) { if (deep && this.classList && this.classList.contains("cl-bd")) W.clones++; return cn.call(this, deep, ...r); };
});
const geo = page => page.evaluate(() => { const el = document.getElementById("cluck"), f = el.querySelector(".cl-ft");
  return { top: Math.round(el.getBoundingClientRect().top * 10) / 10, state: el.dataset.state || "", clTop: el.style.getPropertyValue("--cl-top"),
    transform: el.style.transform || "", ftBottom: Math.round(f.getBoundingClientRect().bottom * 10) / 10, innerH: innerHeight }; });
const ticks = (page, ms = 300) => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);   // the ask-glass timer is 40 ms: let it run, then count

await step("real-sheet drag: the 3px cut moves the sheet by transform, no glass or live shadows on the drag layers, no style writes during the drag, no copy work at release; the sheet follows the finger and settles back; the reply copy returns at rest", async () => {
  const page = await openSheet();
  const before = await geo(page);
  assert.equal(before.state, "peek", "the sheet is docked at rest: " + JSON.stringify(before));
  assert.ok(before.top > 0 && before.ftBottom > 0, "the real sheet and its ask bar are laid out: " + JSON.stringify(before));
  await instrument(page);
  const b = await page.locator("#cluck .cl-bar").boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x, y + 2);
  assert.equal((await geo(page)).state, "peek", "a press and 2px movement leave the sheet at rest");
  await page.mouse.move(x, y + 3);
  assert.equal((await geo(page)).state, "dragging", "the drag starts at the 3px cut");
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const cut = await geo(page);
  assert.match(cut.transform, /^translateY\(/, "the real sheet moves by transform after the cut: " + cut.transform);
  assert.ok(cut.top > before.top, "the real sheet follows the finger: " + JSON.stringify({ dock: before.top, cut: cut.top }));
  const effects = await page.evaluate(() => {
    const live = document.getElementById("cluck");
    const ask = live.querySelector(".ask");
    return [live, ask, ask.querySelector(".g-copy")].map(node => {
      const css = getComputedStyle(node);
      return [css.filter, css.backdropFilter, css.boxShadow];
    });
  });
  assert.ok(effects.every(e => e[0] === "none" && e[1] === "none" && e[2] === "none"), "no active glass or live shadows on the phone drag layers: " + JSON.stringify(effects));
  assert.ok(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-flat")), "the sheet is glass-off (cl-flat) while it moves");
  await page.evaluate(() => { window.__sl.ih = 0; window.__sl.own = 0; window.__sl.props = []; });   // count from the press: the 60 moves below
  for (let i = 4; i <= 30; i++) await page.mouse.move(x, y + i);          // down 30 px (below the dock: radius and progress stay put)
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const downTop = await page.evaluate(() => Math.round(document.getElementById("cluck").getBoundingClientRect().top * 10) / 10);
  assert.ok(downTop > before.top + 20, "the real sheet follows the finger down: " + JSON.stringify({ dock: before.top, down: downTop }));
  for (let i = 29; i >= 0; i--) await page.mouse.move(x, y + i);          // and back to where it started
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const backTop = await page.evaluate(() => Math.round(document.getElementById("cluck").getBoundingClientRect().top * 10) / 10);
  assert.ok(Math.abs(backTop - before.top) < 1.5, "the real sheet comes back with the finger: " + JSON.stringify({ dock: before.top, back: backTop }));
  const dur = await page.evaluate(() => ({ ih: window.__sl.ih, own: window.__sl.own, props: window.__sl.props.slice() }));
  await page.waitForTimeout(120);   // a slow release: the snap rule sees v = 0
  await page.evaluate(() => { window.__sl.clones = 0; });
  await page.mouse.up();
  await page.waitForFunction(() => { const s = document.getElementById("cluck").dataset.state; return s === "full" || s === "peek"; }, null, { timeout: 5000 });
  await settled(page, "#cluck"); await ticks(page);
  const clonesAfter = await page.evaluate(() => window.__sl.clones);
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };   // every counter is reported, not only the first to fail
  // a
  ok(dur.own <= 3, `cluck.js read innerHeight ${dur.own}x during a 60-move drag (want <= 3)`);
  ok(dur.ih <= 10, `innerHeight read ${dur.ih}x in all during a 60-move drag (shell.js layoutFreeze reads it per state change, a small constant; want < 60)`);
  // b
  ok(dur.props.length === 0, "live --rr / --pp writes during the drag: " + JSON.stringify(dur.props));
  // c: no rebuild at release when the box did not move
  ok(clonesAfter === 0, `the sheet cloned the reply ${clonesAfter}x from release to settled (same box: want 0)`);
  // d
  const after = await geo(page);
  assert.deepEqual(bad, [], "counters:\n      " + bad.join("\n      "));
  assert.equal(after.state, "peek", "released where it started: docked");
  assert.equal(after.top, before.top, "same docked top as before the drag");
  const cp = await page.evaluate(() => {
    const el = document.getElementById("cluck"), c = el.querySelector(".cl-fi .ask .g-copy");
    return { has: !!c, flat: el.classList.contains("cl-flat") };
  });
  assert.ok(cp.has, "the ask bar keeps its copy element: " + JSON.stringify(cp));
  assert.ok(!cp.flat, "the sheet is glass-on again at rest (not cl-flat): " + JSON.stringify(cp));
  // c: at rest (glass on) a reflow on a state flip, a reply change and a resize each rebuild the copy for the box
  const sh = await page.evaluate(async () => {
    const sc = document.querySelector("#cluck .cl-bd"), cl = document.getElementById("cluck"), h0 = sc.scrollHeight;
    window.__sl.clones = 0; for (const c of sc.children) c.style.paddingBottom = "900px";
    const h1 = sc.scrollHeight; cl.dataset.state = "moving"; await new Promise(r => setTimeout(r, 0)); cl.dataset.state = "peek";
    return { h0, h1 };
  });
  assert.notEqual(sh.h0, sh.h1, "the restyle must change scrollHeight: " + JSON.stringify(sh));
  await page.waitForFunction(() => window.__sl.clones >= 1, null, { timeout: 3000 }).catch(() => { throw new Error("a reflow without a DOM mutation did not rebuild the copy"); });
  await page.evaluate(() => { [...document.querySelector("#cluck .cl-bd").children].forEach(c => { c.style.paddingBottom = ""; }); });
  await ticks(page);
  // c: a changed reply rebuilds
  await page.evaluate(() => { window.__sl.clones = 0; const bd = document.querySelector("#cluck .cl-bd"); const p = document.createElement("p"); p.textContent = "A new line in the reply."; bd.appendChild(p); });
  await page.waitForFunction(() => window.__sl.clones >= 1, null, { timeout: 3000 }).catch(() => { throw new Error("a changed reply did not rebuild the copy"); });
  // c: a changed size rebuilds
  await ticks(page); await page.evaluate(() => { window.__sl.clones = 0; });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForFunction(() => window.__sl.clones >= 1, null, { timeout: 3000 }).catch(() => { throw new Error("a resize did not rebuild the copy"); });
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("sheet drag up to full: the real sheet rises with the finger and the ask bar stays pinned at its fixed bottom inset; settles at full with the pinned body's ask-glass copy kept", async () => {
  const page = await openSheet();
  await instrument(page);
  const before = await geo(page);
  const b = await page.locator("#cluck .cl-bar").boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(x, y - i * 8);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const mid = await geo(page);
  assert.equal(mid.state, "dragging", "the real sheet is dragging: " + JSON.stringify(mid));
  assert.ok(mid.top < before.top - 100, "the real sheet rose with the finger: " + JSON.stringify({ dock: before.top, mid: mid.top }));
  const inset = Math.round((before.innerH - before.ftBottom) * 10) / 10;
  assert.ok(Math.abs(mid.ftBottom - before.ftBottom) < 1.5, `the ask bar stays pinned while the sheet rises (bottom inset ${inset}px): ` + JSON.stringify({ dock: before.ftBottom, mid: mid.ftBottom }));
  await page.evaluate(() => { window.__sl.clones = 0; });
  await page.waitForTimeout(120);   // a slow release: the snap rule sees v = 0
  await page.mouse.up();
  await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 5000 });
  await settled(page, "#cluck"); await ticks(page);
  const r = await page.evaluate(() => ({ top: Math.round(document.getElementById("cluck").getBoundingClientRect().top * 10) / 10,
    state: document.getElementById("cluck").dataset.state, clones: window.__sl.clones,
    ftBottom: Math.round(document.querySelector("#cluck .cl-ft").getBoundingClientRect().bottom * 10) / 10 }));
  assert.equal(r.top, 0, "full: top edge 0");
  assert.equal(r.state, "full", "settled at full");
  assert.ok(Math.abs(r.ftBottom - before.ftBottom) < 1.5, `the ask bar stays pinned at full (same ${inset}px inset): ` + JSON.stringify({ dock: before.ftBottom, full: r.ftBottom }));
  // W1 pinned the body + footer, so sigOf is unchanged peek -> full and the ask-glass copy is not rebuilt at rest.
  assert.equal(r.clones, 0, "the box moved (peek -> full) but the pinned body kept the same box: no copy rebuild at rest");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill();
console.log(fails ? `${fails} FAIL` : "all ok");
process.exit(fails ? 1 : 0);
