// G2c-1: one Chromium walk of the student UX flows, phone 393x852 and desktop 1280x800, one screenshot per flow per width.
// Inventory: 56 phone UX flows (brain projects/calc/_files/genui-g2c-flows.md); rows 32, 40, 53, 56 are skipped or out of scope;
// 27 (redeem-showing: flow 28 retry-tag, queue-walk.pw, shuffle.test) and 45 (notes-autosave: autosave.pw) are cut as covered elsewhere.
//   node tests/ux-flows.pw.mjs [port | base-url] [outDir]       FLOWS=20,43 runs only those rows.
// Always starts its own serve.py on a free port (the arg is only a port hint; tests/run-all.sh passes its base url, which is ignored)
// on a temp banks folder of fixtures (no real bank needed) with $OPENROUTER_API_KEY empty and a throwaway tries.json.
// /explain and /chat are stubbed with page.route (no key): the sheet UI is real, the text is fake. Log + shots go to outDir
// (default: a temp folder); the log line per flow per width is `<row> <flow> <width> ok|FAIL|SKIP <detail>`.
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, readFileSync, readdirSync, writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: the spec's own serve.py boots (or fails at once with its URL)

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const freePort = () => new Promise(res => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const ARG = process.argv[2] || "";
const PORT = /^[1-9]\d*$/.test(ARG) ? Number(ARG) : await freePort(), BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "uxf-"));
const OUT = process.argv[3] || join(tmp, "out");
const ONLY = process.env.FLOWS ? new Set(process.env.FLOWS.split(",").map(Number)) : null;
// WIDTHS=393 or WIDTHS=1280 runs one width pass (run-all.sh's ux-flows@phone / ux-flows@desk lanes); default both. A bad value exits 2.
const WIDTHS = (process.env.WIDTHS || "393,1280").split(",").map(x => x.trim()).filter(Boolean).map(Number);
if (!WIDTHS.length || !WIDTHS.every(w => Number.isInteger(w) && w > 0)) { console.error(`bad WIDTHS='${process.env.WIDTHS}' (want a comma list of ints, e.g. 393,1280)`); process.exit(2); }
const LOG = join(OUT, "ux-flows-chromium.log");
mkdirSync(OUT, { recursive: true });

/* ---------- fixture banks (no real bank needed) ---------- */
const banks = join(tmp, "banks");
mkdirSync(banks);
const row = (id, md) => ({ id, md });
const abcd = () => ["one", "two", "three", "four"].map((md, i) => row("abcd"[i], md));
const q5 = n => ({ code: `CALC1_W0${n}`, type: "mc", shuffle: false, body: [{ type: "text", md: `Five ${n}: pick a.` }], correct: "a",
  choices: ["one", "two", "three"].map((md, i) => row("abc"[i], md)) });
writeFileSync(join(banks, "BANK_QW5.json"), JSON.stringify({ v: 20261022, problems: [1, 2, 3, 4, 5].map(q5) }));
/* a sugar question with a layer: Cluck, rewards, a title. correct a; b and c have hints. */
const real = (code, n, x = {}) => ({ code, type: "mc", shuffle: false, body: [{ type: "text", md: `Real ${n}: pick a.` }], choices: abcd(), correct: "a",
  wrong: [{ choice: "b", hint: "QUACK. Not b." }, { choice: "c", hint: "QUACK. Not c." }],
  saccharine: { title: `Practice Exam 2, Question ${n}`, key: "Use: $F = ma$\nAnswer: a", slip: { b: "b slip", c: "c slip" }, ...(x.sg || {}) } });
const UXS = Array.from({ length: 12 }, (_, i) => real(`CALC1_UX${String(i + 1).padStart(2, "0")}`, i + 1, i === 2 ? { sg: { part: ["WE_THM"] } } : {}));
writeFileSync(join(banks, "BANK_UXS.json"), JSON.stringify({ v: 20261022, problems: UXS }));
writeFileSync(join(banks, "formula-sheet.json"), JSON.stringify({ v: 1, groups: [{ name: "Work and Energy", rows: [{ id: "WE_THM", tex: "W_{net} = \\Delta K" }] }] }));
/* a snack with an original and its worked solution (rewards.pw.mjs shape): the "See reference solution" fold */
const SOL = ["Use: $F = kx$", "$F = 2 \\cdot 3 = 6$ N", "Answer: 6 N"];
const snack = (code, before, q) => ({ ...real(code, 9), sugar_only: true, body: [{ type: "text", md: "Snack: $k = 4\\ \\text{N/m}$, pick a." }],
  saccharine: { title: `Practice Exam 2, Question ${q}: k changed`, key: "Use: a", snack: true, before,
    original: { q, body: [{ type: "text", md: "Snack: $k = 2\\ \\text{N/m}$, pick a." }], solution: SOL } } });
writeFileSync(join(banks, "BANK_UXK.json"), JSON.stringify({ v: 20261022, problems: [real("CALC1_UK1", 1), snack("CALC1_UKS", "CALC1_UK1", 7)] }));
/* F (#97): split_alone parent with its own row titles + a plain split parent (True/False rows), easy.pw.mjs P.split shape */
const SPLIT = {
  alone: { code: "CALC1_SA1", title: "Parent title", type: "mc", pick: "all", shuffle: false,
    body: [{ type: "text", md: "A cart rolls down a ramp.\nChoose all that apply." }, { type: "text", md: "Tap a row to tick it." }],
    choices: [row("a", "first"), row("b", "second")], correct: ["a"], miss: "QUACK. Missing one.",
    saccharine: { title: "Practice Exam 2, Question 9", key: "Tick: a", split_alone: true, split: [
      { sub: "CALC1_SA1A", title: "Row one: the cart speeds up", stem: "True or false: the cart speeds up.", answer: "true", slip: "It speeds up." },
      { sub: "CALC1_SA1B", title: "Row two: energy is lost", stem: "True or false: energy is lost.", answer: "false", slip: "No friction." }] } },
  plain: { code: "CALC1_SP1", type: "mc", pick: "all", shuffle: false, body: [{ type: "text", md: "Two rows." }, { type: "text", md: "Tap a row to tick it." }],
    choices: [row("a", "first"), row("b", "second")], correct: ["a"], miss: "QUACK. Missing one.",
    saccharine: { title: "Practice Exam 2, Question 4", key: "Tick: a", split: [
      { sub: "CALC1_SP1A", stem: "True or false: first.", answer: "true", slip: "First is true." },
      { sub: "CALC1_SP1B", stem: "True or false: second.", answer: "false", slip: "Second is false." }] } },
};
writeFileSync(join(banks, "BANK_SPL.json"), JSON.stringify({ v: 20261022, problems: [SPLIT.alone, SPLIT.plain] }));
const CA1 = { code: "CALC1_CA1", type: "mc", pick: "all", shuffle: false, body: [{ type: "text", md: "Which are even?" }],
  choices: [row("a", "two"), row("b", "three"), row("c", "four")], correct: ["a", "c"],
  wrong: [{ choice: "b", hint: "QUACK. 3 is odd." }], miss: "QUACK. Missing one.", saccharine: { title: "Fixture choose-all", key: "Tick: a, c", slip: { b: "3 is odd." } } };
/* multi-part (done.pw.mjs CALC1_D08), choose-all, a free-form number */
writeFileSync(join(banks, "BANK_MLT.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_D08", type: "multi", body: [{ type: "text", md: "Multi" }],
  parts: [{ type: "num", answer: "1", prompt: "one" }, { type: "num", answer: "2", prompt: "two", wrong: [{ match: "3", hint: "HINT-D08b" }] }] },
  CA1, { code: "CALC1_N01", type: "num", answer: "13", body: [{ type: "text", md: "A free-form number: type 13." }] }] }));
/* an upload (a student's problems.json) */
const UPLOAD = join(tmp, "problems.json");
writeFileSync(UPLOAD, JSON.stringify({ v: 20261022, problems: [1, 2, 3].map(n => ({ ...q5(n), code: `CALC1_U0${n}`, body: [{ type: "text", md: `Upload ${n}: pick a.` }] })) }));

/* serve.py on a free port (tests/queue-walk.pw.mjs bootstrap; stdio ignored = non-TTY, so the Q4 guard never prompts). Killed by its own handle only. */
const serve = (root, port, tag) => spawn("python3", [join(root, "server", "http_server", "serve.py"), String(port)], { cwd: root,
  env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, `tries-${tag}.json`), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
const srv = serve(ROOT, PORT, "main");
await serverUp(BASE).catch(e => { srv.kill(); throw e; });

/* the answers (test side only) */
const KEY = new Map([...UXS, CA1, real("CALC1_UK1", 1)].map(p => [p.code, p]));
const C = { single: "CALC1_UX01", single2: "CALC1_UX02", all: "CALC1_CA1", num: "CALC1_N01", snack: "CALC1_UKS", part: "CALC1_UX03", bank: "BANK_UXS" };

/* ---------- log ---------- */
writeFileSync(LOG, [
  `# G2c-1 ux-flows, chromium ${new Date().toISOString()}`,
  `# build: HEAD ${(() => { try { return execFileSync("git", ["-C", ROOT, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "?"; } })()}`,
  `# command: node tests/ux-flows.pw.mjs ${PORT} ${OUT}   (serve.py on 127.0.0.1:${PORT}, OPENROUTER_API_KEY empty, own temp fixture banks)`,
  `# widths: 393x852 (isMobile, hasTouch) and 1280x800. Format: <row> <flow> <width> ok|FAIL|SKIP  detail`, ""].join("\n"));
const results = [];
const log = (n, slug, w, st, detail) => {
  const line = `${String(n).padStart(2, "0")} ${slug.padEnd(22)} ${w} ${st.padEnd(4)} ${detail || ""}`.trimEnd();
  results.push({ n, slug, w, st, detail }); appendFileSync(LOG, line + "\n"); console.log(line);
};
class Skip extends Error {}
/* the only rows that may skip, flow@width; any other skip is a FAIL (flow 28 skipped half its walk and counted as green) */
const MAY_SKIP = new Set(["23@1280", "32@393", "32@1280", "40@393", "40@1280", "47@1280", "48@1280", "57@1280"]);
const skip = why => { throw new Skip(why); };

/* ---------- helpers (from tests/*.pw.mjs) ---------- */
const opened = (page, code) => page.waitForFunction(c => (!c || document.querySelector("#pcode")?.textContent === c) && /_/.test(document.querySelector("#pcode")?.textContent || "")
  && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout: 10000 });
async function showCode(page) {   // easy.pw.mjs
  for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await page.isVisible("#code")) return; if (await page.isVisible(s)) await page.click(s); }
}
const homeReady = page => page.waitForFunction(() => ["#code", "#qlistBtn", "#codeChip", "#barTab"].some(s => document.querySelector(s)?.getClientRects().length), null, { timeout: 6000 });   // the start page drew its code field or the chip that opens it (showCode needs one)
const quiet = page => page.waitForFunction(() => !document.querySelector(".fx-ov"), null, { timeout: 9000 }).catch(() => {});
const nTries = page => page.evaluate(() => window.__drill.state.tries.length);
const lastV = page => page.evaluate(() => window.__drill.state.tries.at(-1)?.v);
const tap = (page, sel) => page.$eval(sel, b => b.click());       // a DOM click: a send bubble may sit over the row (queue-walk)
const vis = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }, sel);
const toastText = page => page.evaluate(() => { const t = document.querySelector("#toast"); return t.classList.contains("on") ? t.textContent.trim() : ""; });
const qstate = page => page.evaluate(() => window.stemQueue && JSON.parse(JSON.stringify({ st: window.stemQueue.state(), item: window.stemQueue.item() })));
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // two painted frames
/* a box's finite animations (transitions, keyframes, WAAPI; pseudo-elements too) have finished: an infinite one (caret blink) never does */
const settled = (page, sel) => page.waitForFunction(s => { const e = document.querySelector(s);
  return !!e && e.getAnimations({ subtree: true }).every(a => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity); }, sel, { timeout: 5000 });
/* the boot is done: the splash goes once fonts, the saved-bank restore and the #CODE problem (stemFirst) are in (index.html:68) */
const booted = page => page.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 10000 });
const home = async page => { await page.goto(BASE + "/"); await booted(page); };
/* phone: the strip tap reveals the code bar (app.js barOpen, synchronous in the click); then its chevron turn and the layout it causes (ResizeObserver, rAF) settle */
const barRevealed = async page => {
  await page.waitForFunction(() => document.documentElement.classList.contains("bar-open") && document.querySelector("#barTab").getAttribute("aria-expanded") === "true", null, { timeout: 3000 });
  await settled(page, "#dock"); await frames(page);
};
/* the 2 s anti-spam gate (nav.js SPAM_MS = 2000): a pick counts once Date.now() - the question's start > 2100.
   real-time row: wait it out. fast-time row (time: "fast", the fixture installed page.clock flowing before load): jump it. The clock is
   paused through the jump (pauseAt, fastForward, resume): a flowing clock's real-time sync can set a fastForward back (PW 1.56,
   bug class fake-clock-timing-flake; cluck-rise.pw.mjs). Never paused before load: that would stall the 300 ms splash and every app timer.
   A fast-time row whose page has no clock (or a jump that did not move the app's time) times out loudly in 1 s, well short of the gate. */
const gateDone = () => Date.now() - window.__drill.state.start > 2100;
/* pause the flowing page.clock a little ahead of its time. pauseAt into the past throws, and the clock flows between the read and the
   pauseAt call: on a loaded CI runner more than 500 ms of it went by ("Cannot fast-forward to the past", #290). Read again, aim further. */
async function pauseSoon(page) {
  for (const ahead of [500, 2000, 5000]) {
    const now = await page.evaluate(() => Date.now());
    try { return await page.clock.pauseAt(now + ahead); } catch (e) { if (!/to the past/.test(e.message)) throw e; }
  }
  throw new Error("fast-time dwell: pauseAt kept landing in the past (the page clock runs > 5 s ahead between two calls)");
}
async function dwell(page) {
  if (page.__time !== "fast") return page.waitForFunction(gateDone, null, { timeout: 6000 });
  if (!(await page.evaluate(() => !!globalThis.__pwClock))) throw new Error("fast-time dwell: no page.clock on this page (the fixture installs it before the first load)");
  /* jump from the CURRENT question's start: a bank route opens a problem, then the queue opens its first question (load() again, a new
     S.start), later on a slow 393 lane than the jump (CI #278). So: jump, and if the gate is still shut because start moved, jump again. */
  for (let k = 0; k < 3; k++) {
    await pauseSoon(page);
    const { now, start } = await page.evaluate(() => ({ now: Date.now(), start: window.__drill.state.start }));   // paused: now holds still
    await page.clock.fastForward(Math.max(0, start + 2200 - now));
    await page.clock.resume();
    if (await page.waitForFunction(gateDone, null, { timeout: 400 }).then(() => true, () => false)) return;   // shut = start moved: jump again
  }
  throw new Error("fast-time dwell: the 2.1 s gate never passed after 3 jumps (start keeps moving, or the jump does not move the app's time)");
}
/* one graded mc pick by ids; returns the verdict */
async function pick(page, ids, all) {
  const n = await nTries(page);
  await skipRetryWait(page);
  for (const id of ids) await tap(page, `#q .opt[data-id="${id}"]`);
  await page.waitForFunction(([ids, all, id0]) => ids.every(i => document.querySelector(`#q .opt[data-id="${i}"]`)?.getAttribute("aria-checked") === "true")
    && (all ? !document.querySelector("#mcGo")?.disabled : !document.querySelector(`#q .ch[data-id="${id0}"] .send`)?.hidden), [ids, all, ids[0]], { timeout: 3000 });
  if (all) await tap(page, "#mcGo"); else await tap(page, `#q .ch[data-id="${ids[0]}"] .send`);
  await page.waitForFunction(k => window.__drill.state.tries.length > k, n, { timeout: 8000 });
  await frames(page); await quiet(page);   // rewardGo shows the answer's reward in the next frame
  return lastV(page);
}
async function answerKey(page, code, right) {   // queue-walk.pw.mjs answer(): right = the key, wrong = one choice the key doesn't have
  const p = KEY.get(code) || q5(1);
  const ids = await page.$$eval("#q .opt:not(:disabled)", os => os.map(o => o.dataset.id));
  const want = [p.correct].flat(), all = p.pick === "all";
  const ids2 = right ? want.filter(i => ids.includes(i)) : ids.filter(i => !want.includes(i)).slice(0, 1);
  if (!ids2.length) return null;
  return pick(page, ids2, all);
}
const go = async (page, hash) => { await page.goto(`${BASE}/#${hash}`); await opened(page, /_/.test(hash) && !/^BANK_/.test(hash) ? hash : ""); await page.evaluate(() => window.Rewards && window.Rewards.config({ minDwell: 1e12 })); };
const xp = page => page.evaluate(() => window.Rewards?.state()?.xp ?? 0);
/* /explain + /chat stubs (no API key): a short fake stream */
const STUB_EX = "Stub text (no API key).\nUse: $F = ma$\nTick: b. Egg-cellent.";
async function stubCluck(page, { explain = 200, chat = 200, chatBody } = {}) {
  await page.route("**/explain", r => explain === 200 ? r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: STUB_EX }) : r.fulfill({ status: explain, body: "" }));
  await page.route("**/chat", r => chat === 200 ? r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Stub reply. $v = 2$" })
    : r.fulfill({ status: chat, contentType: "application/json", body: chatBody || "{}" }));
}
/* a wrong answer on a question with a presolved key (Cluck), then the sheet opened (phone: the chip; desktop: auto) */
async function cluckOpen(page, w) {
  await go(page, C.single);
  assert.equal(await answerKey(page, C.single, false), "wrong");
  await page.waitForFunction(() => !!document.querySelector(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta, #cluck:not([hidden])"), null, { timeout: 6000 });
  if (w === 393) {
    await page.waitForFunction(() => /Ask Cluck/.test(document.querySelector(".vdrawer:not([hidden]) .wchip")?.textContent || ""), null, { timeout: 6000 });   // GENMISS (Tony Nov 3): the tray's Ask Cluck is the way in (no "okay, but how?" peek)
    await page.click(".vdrawer .wchip");
  } else {                                                          // desktop sugar: the box is open from load (BIG PLAN V1, Tony Nov 2); nothing to click
    assert.ok(await vis(page, "#cluck"), "desktop: Cluck's box is already open");
  }
  await page.waitForFunction(() => { const c = document.querySelector("#cluck"); return c && !c.hidden; }, null, { timeout: 6000 });
  await page.click("#cluck .wtext").catch(() => {});             // a tap skips the typing
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 8000 });
}

/* ---------- the flows ---------- */
// { n, slug, run(page, w, ctx) -> detail string, opts: { sw, ob (onboarding fresh), perms, mobileOnly, padPhone (runs in diet: sugar has no pad on phones (Tony Oct 14) or desktop (Nov 2)),
//   time: "real" (default) | "fast" } }
// time (CI plan PR 3, per-row time tag, CEO-arch Grill 5a): "fast" = the fixture installs page.clock (flowing) before the row's first load and
// dwell() jumps the 2 s gate; "real" = the real clock. Rows 9 (slow-load-retry) and 43 (offline-sw) are real-time by design: they wait on the
// app's real network timeouts and the service worker.
const F = [];
const TIMES = ["real", "fast"];
const flow = (n, slug, run, opts = {}) => {
  const time = opts.time ?? "real";
  if (!TIMES.includes(time)) throw new Error(`row ${n} ${slug}: time "${time}" (want ${TIMES.join(" | ")})`);
  F.push({ n, slug, run, opts: { ...opts, time } });
};

flow(43, "offline-sw", async (page, w, ctx) => {
  const failed = []; page.on("requestfailed", r => { const u = new URL(r.url()); if (u.origin === new URL(BASE).origin) failed.push(u.pathname); });
  await page.goto(`${BASE}/#${C.single}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 });
  await opened(page, C.single);
  // the first problem fetch can run before the worker controls the page, so it is never cached; one controlled load caches it (test race, Nov 11)
  await page.reload();
  await opened(page, C.single);
  /* sw.js precaches the shell: wait until everything the page itself loads, plus privacy.html and telemetry.js, is in the cache */
  const need = await page.evaluate(() => [...new Set([...document.querySelectorAll("script[src], link[href]")].map(e => e.src || e.href).concat(["privacy.html", "client/shell/telemetry/telemetry.js", "client/shell/offline.js", "index.html"].map(p => new URL(p, location.href).href)))]
    .filter(u => new URL(u).origin === location.origin));
  const missing = () => page.evaluate(async urls => { const out = []; for (const u of urls) if (!(await caches.match(u))) out.push(new URL(u).pathname); return out; }, need);
  /* PW 1.63 ends an async predicate's wait at its first false resolution (measured: 1 poll, still empty) and
     caches.match is inherently async, so keep the predicate SYNC: it returns the last completed check's state
     and starts the next async check when none is in flight; Playwright's raf polling drives it. */
  await page.evaluate(() => { window.__swCacheOk = false; window.__swChecking = null; });
  await page.waitForFunction(urls => {
    if (window.__swCacheOk) return true;
    if (!window.__swChecking) {
      window.__swChecking = (async () => { let ok = true; for (const u of urls) if (!(await caches.match(u))) { ok = false; break; } window.__swCacheOk = ok; })()
        .catch(() => { window.__swCacheOk = false; }).finally(() => { window.__swChecking = null; });
    }
    return false;
  }, need, { polling: "raf", timeout: 15000 }).catch(async e => {
    const stillMiss = await missing().catch(() => []);
    throw new Error(`sw.js precache: still missing after 15000 ms: ${stillMiss.join(", ") || "unknown (recheck failed)"} (${need.length} urls checked; ${e.message.split("\n")[0]})`);
  });
  const miss = await missing();
  assert.deepEqual(miss, [], `sw.js did not precache what the app needs offline (${need.length} urls checked)`);
  await ctx.setOffline(true);
  const real = await page.evaluate(() => fetch("log/nope-" + Math.random(), { cache: "no-store" }).then(() => false, () => true));
  if (!real) skip("setOffline did not take for the page's own fetch (cannot prove offline)");
  failed.length = 0;
  await page.reload();
  await opened(page, C.single);
  const q = await page.textContent("#blocks");
  assert.ok(q.length > 20, "the question renders offline");
  const assets = failed.filter(p => /\.(js|mjs|css|woff2|html|json)$/.test(p) && !/^\/(log|k|p|b)\//.test(p));
  assert.deepEqual(assets, [], "no shell asset fails offline");
  const dyn = [...new Set(failed.filter(p => /^\/b\//.test(p)))];   // bank lists are network-only (sw.js route "pass"): noted, not asserted
  await page.screenshot({ path: join(OUT, `43-offline-sw-${w}-chromium.png`) });
  let priv = "";
  try {
    await page.goto(`${BASE}/privacy.html`, { timeout: 8000 });
    priv = await page.evaluate(() => document.querySelector("#offBtn") ? "privacy page" : document.body.innerText.slice(0, 60));
  } catch (e) { priv = "nav error " + String(e.message).split("\n")[0].slice(0, 80); }
  assert.equal(priv, "privacy page", `privacy.html offline: ${priv}`);
  await page.goto(`${BASE}/#${C.single}`).catch(() => {});
  await opened(page, C.single).catch(() => {});
  return `${need.length} shell urls cached (incl. privacy.html, telemetry.js); offline reload renders the question, privacy.html opens offline, no shell asset fails${dyn.length ? `; network-only (not cached by design): ${dyn.join(",")}` : ""}`;
}, { sw: true, noFinalShot: true, time: "real" });   // real-time by design: the worker, the network and offline

flow(20, "cluck-explain", async (page, w) => {
  await stubCluck(page);
  await cluckOpen(page, w);
  const parent = await page.$eval("#cluck", e => e.parentElement.id || e.parentElement.tagName);
  assert.equal(parent, w === 393 ? "BODY" : "work", "phone: over the page; desktop: the notes column");
  assert.ok(await vis(page, "#cluck .cl-verify"), "verify line");
  /* a manual open moves focus into the sheet (W90 r2 item 4): desktop, the ask field once Cluck's text is typed (phone: row 57; the tap on the text above blurs it here) */
  /* (desktop sugar has no manual open now: its box is open from load, auto, without focus: BIG PLAN V1) */
  return `stubbed /explain; sheet in ${parent}, text typed, verify line shown${w !== 393 ? ", focus in the ask field" : ""}`;
});

flow(21, "cluck-sheet", async (page, w) => {
  const closed = () => page.waitForFunction(() => document.querySelector("#cluck").hidden, null, { timeout: 3000 });
  const opened_ = () => page.waitForFunction(() => !document.querySelector("#cluck").hidden, null, { timeout: 3000 });
  await stubCluck(page);
  await cluckOpen(page, w);
  const r = await page.$eval("#cluck", e => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height), cls: document.documentElement.classList.contains("cl-open") }; });
  if (w === 393) assert.ok(r.l === 0 && r.w >= 390 && r.h >= 400 && r.cls, `phone: popup K1 (full width, docked under the question's first lines), html.cl-open: ${JSON.stringify(r)}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll with the sheet open");
  await page.screenshot({ path: join(OUT, `21-cluck-sheet-${w}-chromium.png`) });
  if (w !== 393) {                                                   // desktop sugar (BIG PLAN V1, Tony Nov 2): the box is a permanent fixture: no X, Escape leaves it open; the close / reopen flow below is phone-only
    assert.ok(!(await vis(page, "#cluck .cl-bar .cl-x")), "desktop: no X");
    await page.keyboard.press("Escape"); await settled(page, "#cluck");
    assert.ok(await vis(page, "#cluck"), "desktop: Escape leaves the box open");
    return "desktop: the box is open from load, no X, Escape leaves it open (the phone row covers close / reopen / fold)";
  }
  /* Esc closes (focus goes back to the chip), the chip reopens, the X closes */
  await page.keyboard.press("Escape"); await closed().catch(() => { throw new Error("Escape did not close the sheet"); });
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("cl-open")), false, "html.cl-open cleared on close");
  await page.waitForFunction(() => /Ask Cluck/.test(document.querySelector(".vdrawer:not([hidden]) .wchip")?.textContent || ""), null, { timeout: 3000 });   // GENMISS: the tray's chip, not the old peek CTA
  await page.click(".vdrawer .wchip"); await opened_();
  await page.click("#cluck .wtext").catch(() => {});
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 8000 });
  await page.click("#cluck .cl-bar .cl-x"); await closed();         // B5: the bar's X on desktop too (no corner X)
  /* fold: a snack carries the original's worked solution under Cluck's text ("See reference solution") */
  await go(page, C.snack);
  assert.equal(await answerKey(page, C.snack, false), "wrong");
  await page.waitForFunction(() => !!document.querySelector("#origHd"), null, { timeout: 6000 });
  if (w === 393) await page.click("#origHd");   // phone: the card is the one way in; desktop: it opens by itself
  await opened_();
  await page.click("#cluck .wtext").catch(() => {});
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 8000 });
  const fold = () => page.getAttribute("#clFold", "aria-expanded");
  const sol = () => vis(page, "#cluck .orig-sol");
  assert.equal(await page.textContent("#clFold .cl-fold-t"), "See reference solution");
  /* phone: the card ("Compare with a similar solution") opened the sheet, so the steps are showing; desktop: the explanation opened by itself, the fold is shut after a miss */
  const start = w === 393 ? "true" : "false", other = start === "true" ? "false" : "true";
  assert.equal(await fold(), start, `the fold starts ${start === "true" ? "open (opened from the card)" : "shut after a miss"}`);
  assert.equal(await sol(), start === "true", "the steps follow the fold");
  await page.click("#clFold"); assert.equal(await fold(), other); assert.equal(await sol(), other === "true", "the fold toggles the steps");
  await page.screenshot({ path: join(OUT, `21-cluck-sheet-${w}-fold-${other === "true" ? "open" : "shut"}-chromium.png`) });
  await page.click("#clFold"); assert.equal(await fold(), start); assert.equal(await sol(), start === "true", "toggled back");
  await page.keyboard.press("Escape"); await closed();
  await page.click("#origHd"); await opened_();     // reopen for the final shot
  await settled(page, "#cluck");
  return `${w === 393 ? `phone popup K1 ${r.w}x${r.h}, html.cl-open; ` : "desktop: sheet in the notes column; "}Esc closes, chip reopens, X closes; snack: fold ${start === "true" ? "starts open from the card" : "starts shut"}, toggles both ways, Esc closes`;
});

flow(23, "cluck-errors", async (page, w) => {
  if (w !== 393) skip("desktop sugar: Cluck's box is open from load (BIG PLAN V1), the chip this flow drives is hidden there; its error lines are V2/V4 (hint / CTA swap, miss streams into the box)");
  const out = [];
  const wishTxt = () => page.evaluate(() => ([...document.querySelectorAll("#wish, .rbox .wchip")].map(e => e.textContent).join(" ")).trim());
  const sheetTxt = () => page.evaluate(() => (document.querySelector("#cluck .wtext")?.textContent || "").trim());
  const tappable = sel => page.evaluate(s => { const b = document.querySelector(s); if (!b || !b.getClientRects().length || b.closest("[hidden]")) return false;
    const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && b.contains(e); }, sel);
  // Nov 5: the tray now floats over the page under the box, so the chip has room for the one-time "Cluck lives in Ask Cluck" note on the first close and it would eat the next Escape; this flow is about the error lines, so that note is marked seen
  // (a) the local hourly cap: 5 auto asks this hour -> no auto-open, no request, the chip says "Explain my mistake"
  await page.addInitScript(() => { try { if (!sessionStorage.getItem("ux23")) { sessionStorage.setItem("ux23", "1"); localStorage.setItem("stem-ob-cluck", "1"); localStorage.setItem("stem-wish", JSON.stringify([1, 2, 3, 4, 5].map(() => Date.now()))); } } catch { /* */ } });
  let asks = 0;
  await page.route("**/explain", r => { asks++; r.fulfill({ status: 500, body: "" }); });
  await go(page, C.single);
  assert.equal(await answerKey(page, C.single, false), "wrong");
  await page.waitForFunction(() => /Explain my mistake|Ask Cluck/.test([...document.querySelectorAll("#wish, .rbox .wchip")].map(e => e.textContent).join(" ")), null, { timeout: 6000 });
  assert.ok(await vis(page, ":is(#wish, .rbox) .wchip"), "'Explain my mistake' chip visible past the cap");
  assert.ok(page.viewportSize().width >= 720 || !(await vis(page, "#cluck")), "no auto-open past the cap (desktop sugar: the box is open from load)");
  assert.equal(asks, 0, "no auto /explain past the cap");
  out.push("local cap: chip 'Explain my mistake', no auto-open, no request");
  await page.screenshot({ path: join(OUT, `23-cluck-errors-${w}-cap-chromium.png`) });
  // (b) /explain fails (500): chip "Oops, didn't load. Tap to try again."; the open sheet says "Couldn't load Cluck." + a Try again that re-sends
  await page.click(":is(#wish, .rbox) .wchip");
  await page.waitForFunction(() => /Oops, didn't load\. Tap to try again\./.test([...document.querySelectorAll("#wish, .rbox .wchip")].map(e => e.textContent).join(" ")), null, { timeout: 6000 });
  await page.waitForFunction(() => /Couldn't load Cluck\./.test(document.querySelector("#cluck:not([hidden]) .wtext")?.textContent || ""), null, { timeout: 6000 });
  await page.waitForFunction(() => !document.querySelector("#cluck .wtext.wrun"), null, { timeout: 3000 });   // the wish loop has stopped
  assert.ok(!/typing/i.test(await sheetTxt()), "no 'typing' text left on a failure");
  assert.equal(await page.evaluate(() => document.querySelectorAll("#cluck .wtext .wcaret").length), 0, "no caret forever on a failure");
  // Nov 13: the sheet may still be rising (spring) here; elementFromPoint mid-rise hits the button's old spot. Wait until the button is tappable, don't sample once
  await page.waitForFunction(s => { const b = document.querySelector(s); if (!b || !b.getClientRects().length || b.closest("[hidden]")) return false;
    const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && b.contains(e); }, "#cluck .wtext .wretry", { timeout: 4000 });
  assert.ok(await tappable("#cluck .wtext .wretry"), "the sheet's Try again is tappable");
  assert.equal((await page.textContent("#cluck .wtext .wretry")).trim(), "Try again");
  await page.screenshot({ path: join(OUT, `23-cluck-errors-${w}-explain500-chromium.png`) });
  const before = asks;
  await page.click("#cluck .wtext .wretry");
  await page.waitForFunction(() => /Couldn't load Cluck\./.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 6000 });
  assert.ok(asks > before, "Try again sent a new /explain");
  out.push(`/explain 500: chip "Oops, didn't load. Tap to try again.", sheet "Couldn't load Cluck." + Try again (re-sends, ${asks - before} new request)`);
  // (c) the server's hourly cap on /explain (429): "Oh duck, Cluck is tired! Come back later."
  await page.unroute("**/explain");
  await page.route("**/explain", r => r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "hourly" }) }));
  await page.click("#cluck .wtext .wretry");
  await page.waitForFunction(() => /Cluck is tired/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 6000 });
  assert.match(await sheetTxt(), /Oh duck, Cluck is tired! Come back later\./);
  await page.screenshot({ path: join(OUT, `23-cluck-errors-${w}-explain429-chromium.png`) });
  out.push("/explain 429: 'Oh duck, Cluck is tired! Come back later.'");
  // (d) /chat 429 (hourly): the reply bubble says the same
  await page.unroute("**/explain");
  await stubCluck(page, { chat: 429, chatBody: "{}" });
  if (w === 393 && await vis(page, "#cluck")) { await page.keyboard.press("Escape"); await page.waitForFunction(() => document.querySelector("#cluck").hidden, null, { timeout: 3000 }); }   // desktop sugar: the box stays open (BIG PLAN V1)
  await page.click(":is(#wish, .rbox) .wchip");                       // started=false after a 429: this asks again, now stubbed ok
  await page.waitForFunction(() => !document.querySelector("#cluck").hidden, null, { timeout: 4000 });
  await page.click("#cluck .wtext").catch(() => {});
  await page.waitForSelector("#cluck .ask textarea:not([disabled])", { timeout: 8000 });
  await page.fill("#cluck .ask textarea", "why?"); await page.click("#cluck .ask .send");
  await page.waitForFunction(() => /Cluck is tired/.test(document.querySelector("#cluck .cl-thread")?.textContent || ""), null, { timeout: 5000 });
  out.push("/chat 429: 'Oh duck, Cluck is tired!'");
  // (e) no key on the server (a preview deploy has none, Oct 26): the real keyless /explain answers a plain 503. The press is never silent:
  //     the sheet stays open and says Cluck is off, the chip goes; the next miss on this page load shows no Cluck entry at all
  await page.unroute("**/explain"); await page.unroute("**/chat");
  if (w === 393 && await vis(page, "#cluck")) { await page.keyboard.press("Escape"); await page.waitForFunction(() => document.querySelector("#cluck").hidden, null, { timeout: 3000 }); }   // desktop sugar: the box stays open (BIG PLAN V1)
  await go(page, "CALC1_UX05");
  assert.equal(await answerKey(page, "CALC1_UX05", false), "wrong");
  await page.waitForFunction(() => /Explain my mistake|Ask Cluck/.test([...document.querySelectorAll("#wish, .rbox .wchip")].map(e => e.textContent).join(" ")), null, { timeout: 6000 });
  const r503 = page.waitForResponse(r => /\/explain$/.test(r.url()), { timeout: 6000 });
  await page.click(":is(#wish, .rbox) .wchip");
  assert.equal((await r503).status(), 503, "the keyless server answers a plain 503");
  await page.waitForFunction(() => /Eggs-tra help currently unavailable\./.test(document.querySelector("#cluck:not([hidden]) .wtext")?.textContent || ""), null, { timeout: 6000 })
    .catch(() => { throw new Error("keyless 503: the Explain press did nothing (no sheet / no line)"); });
  await settled(page, "#cluck");   // the sheet's rise (and the line's reveal) has finished
  assert.ok(await vis(page, "#cluck"), "keyless 503: the sheet stays open");
  assert.ok(!(await vis(page, ":is(#wish, .rbox) .wchip")), "keyless 503: the chip goes");
  assert.ok(!(await vis(page, "#cluck .wretry")), "keyless 503: no Try again (it would 503 again)");
  assert.ok(!(await vis(page, "#cluck .ask")), "keyless 503: no ask field (/chat has no key either)");
  await page.screenshot({ path: join(OUT, `23-cluck-errors-${w}-explain503-chromium.png`) });
  if (w === 393) { await page.keyboard.press("Escape"); await page.waitForFunction(() => document.querySelector("#cluck").hidden, null, { timeout: 3000 }); }
  await go(page, "CALC1_UX06");
  assert.equal(await answerKey(page, "CALC1_UX06", false), "wrong");
  await page.waitForTimeout(800);   // keep: observation window (this page load must show no Cluck entry at all; nothing positive to wait on)
  assert.ok(!(await page.evaluate(() => [...document.querySelectorAll(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta")].some(e => e.getClientRects().length && !e.closest("[hidden]")))),
    "keyless: no Cluck entry on the next miss (this page load)");
  out.push("keyless /explain 503: the press opens the sheet with 'Eggs-tra help currently unavailable.', the chip goes, no entry on the next miss");
  // (f) E-TEST-16: the Check press is never silent either: /check 503 and 404 both leave the pending note on screen.
  //     Before the press (a pick, nothing sent) the same failure stays quiet: no note, no try recorded.
  await page.route("**/check", r => r.fulfill({ status: 503, body: "" }));
  await go(page, "CALC1_UX07");
  const n0 = await nTries(page);
  await tap(page, '#q .opt[data-id="b"]');
  await page.waitForFunction(() => !document.querySelector('#q .ch[data-id="b"] .send')?.hidden, null, { timeout: 3000 });
  await frames(page);
  assert.equal(await nTries(page), n0, "E16: a pick with no press sends nothing");
  assert.ok(!(await page.evaluate(() => (document.querySelector("#fb")?.textContent || "").includes("Saved!"))), "E16: before the press, the 503 is quiet (no pending note)");
  await tap(page, '#q .ch[data-id="b"] .send');
  await page.waitForFunction(() => /Saved! Tap Copy/.test(document.querySelector("#fb")?.textContent || ""), null, { timeout: 6000 });
  assert.equal(await lastV(page), "pending", "E16: the 503 Check press is told (pending note), not silent");
  await page.unroute("**/check");
  await page.route("**/check", r => r.fulfill({ status: 404, body: "" }));
  await go(page, "CALC1_UX08");
  const n1 = await nTries(page);
  await tap(page, '#q .opt[data-id="b"]');
  await page.waitForFunction(() => !document.querySelector('#q .ch[data-id="b"] .send')?.hidden, null, { timeout: 3000 });
  await tap(page, '#q .ch[data-id="b"] .send');
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n1, { timeout: 6000 });
  await page.waitForFunction(() => /Saved! Tap Copy/.test(document.querySelector("#fb")?.textContent || ""), null, { timeout: 6000 });
  assert.equal(await lastV(page), "pending", "E16: the 404 Check press is told (pending note), not silent");
  await page.unroute("**/check");
  out.push("Check press 503/404: pending note 'Saved! Tap Copy to send to Tony.' shows; before the press, quiet");
  return "stubbed; " + out.join("; ");
});

flow(24, "disclaimer-suffix", async (page, w) => {
  await stubCluck(page);
  await cluckOpen(page, w);
  const v = await page.$eval("#cluck .cl-verify", e => ({ t: e.textContent.trim(), after: getComputedStyle(e, "::after").content, shown: e.getClientRects().length > 0 }));
  assert.ok(v.shown, "the verify line shows");
  assert.equal(v.t, "verify b4 use lol");
  assert.match(v.after, /and pls no private shit in it xoxo/);
  return `stubbed; "${v.t}" + ::after ${v.after}`;
});

flow(22, "cluck-chat-5", async (page, w) => {
  await stubCluck(page);
  await cluckOpen(page, w);
  for (let n = 1; n <= 5; n++) {
    await page.waitForSelector("#cluck .ask .send:not([disabled])", { timeout: 6000 });
    await page.fill("#cluck .ask textarea", `why step ${n}?`); await page.click("#cluck .ask .send");
    await page.waitForFunction(k => document.querySelectorAll("#cluck .wreply").length === k && !document.querySelector("#cluck.wbusy"), n, { timeout: 6000 });
  }
  await page.waitForFunction(() => /Classic Cluck, wound down at 5\. On to the next one\./.test(document.querySelector("#cluck .done-row")?.textContent || ""), null, { timeout: 3000 });
  return "stubbed /chat; 5 replies, then the done row";
});

flow(28, "retry-tag", async (page, w) => {
  /* the retry tag (lane d, PICKER 9 "Agreed"): a Redeem showing says "Pity roll" at the top of the card; right -> "Avenged!" at once,
     and the Comeback toast still plays. Walk the BANK_UXS fixture (rewards on). Two walks: streak 0, then the streak seeded to 4 so the
     right Redeem is "5 eggs cracked!" (a count note wants the toast slot on that answer): Comeback must still show, and the streak still counts. */
  /* the 5th right answer in a row, not a Redeem: the v7 row toast shows the title AND the line under it (go() sets minDwell so high that no drop rolls) */
  await go(page, `${C.bank}`);
  await page.goto(`${BASE}/?ui=v7#${C.bank}`); await opened(page, "");
  await page.waitForFunction(() => window.Rewards?.state() && window.stemToast);
  const code = await page.textContent("#pcode");
  await page.evaluate(bank => { window.Rewards.config({ minDwell: 1e12 }); localStorage.setItem("stem-rw:" + bank, JSON.stringify({ ...window.Rewards.state(), streak: 4 })); window.stemToast.clear(); }, C.bank);
  await tap(page, `#q .opt[data-id="${[KEY.get(code).correct].flat()[0]}"]`);
  await page.waitForSelector("#q .opt.right, #mcGo:not([disabled])");   // v7: the tap may only pick; the Check key then sends
  if (!(await page.$("#q .opt.right"))) await tap(page, "#mcGo");
  const line = page.locator(".stoast.on .stoast-s", { hasText: "Enough for two omelettes." });
  await line.waitFor({ state: "visible", timeout: 8000 })
    .catch(async () => { throw new Error(`no visible line under the 5-eggs toast: ${JSON.stringify(await page.evaluate(() => document.querySelector(".stoast")?.innerText ?? null))}`); });
  assert.equal(await page.locator(".stoast.on .stoast-t").textContent(), "5 eggs cracked!");
  await fresh28(page);   // back to flag off for the two walks
  const a = await walk28(page, 0);
  await fresh28(page);   // a real reload: same-hash goto would keep the old queue
  const b = await walk28(page, 4);
  return `${a} | streak sub-check: ${b} | 5th in a row: title + line`;
}, { time: "fast" });   // 26 dwells of 2.1 s each, jumped (CEO-arch idea 12)
/* a new student: the server keeps the tries per browser cookie, so without this the first question is still answered and the walk SKIPs */
const fresh28 = async page => { await page.evaluate(() => localStorage.clear()); await page.context().clearCookies(); await page.goto("about:blank"); };
async function walk28(page, seed) {
  await go(page, C.bank);
  await page.evaluate(() => { window.__toasts = []; new MutationObserver(() => { for (const t of document.querySelectorAll(".fx-toast-t")) if (!t.__seen) { t.__seen = 1; window.__toasts.push(t.textContent); } }).observe(document.body, { childList: true, subtree: true }); });
  const first = await page.textContent("#pcode");
  await dwell(page);
  const v0 = await answerKey(page, first, false);
  if (v0 !== "wrong") skip(`first question ${first} could not be answered wrong (${v0})`);
  for (let i = 0; i < 12; i++) {
    const c = await page.textContent("#pcode");
    await page.click("#qnext");
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent !== c, c, { timeout: 8000 }).catch(() => {});
    await opened(page, "");
    const { item } = await qstate(page), code = await page.textContent("#pcode");
    if (item && item.redeem) {
      const x0 = await xp(page);
      /* RTAG-TOAST (Nov 16): no chip on the card (#rtag stays hidden, keeps its words); the state shows as a toast */
      const [tag0, hid0] = await page.evaluate(() => { const t = document.querySelector("#rtag"); return [t ? t.textContent : null, !!t?.hidden]; });
      assert.match(tag0 || "", /^Pity roll$/, "a Redeem showing carries the Pity roll state: " + tag0);
      assert.ok(hid0, "no retry chip on the card");
      assert.ok(await page.$("#qlist .mk-again .mk-back"), "the list keeps the row's marks, faded, behind the history glyph");
      await dwell(page);
      if (seed) await page.evaluate(n => { for (const k of Object.keys(localStorage)) if (k.startsWith("stem-rw:")) { const j = JSON.parse(localStorage.getItem(k)); if (j && "streak" in j) { j.streak = n; localStorage.setItem(k, JSON.stringify(j)); } } }, seed);   // answer() re-reads it
      while (await page.$("#q .opt:not(:disabled)")) { const v = await answerKey(page, code, true); if (v === "correct" || v === null) break; }
      await page.waitForFunction(() => /^Avenged!$/.test(document.querySelector("#rtag")?.textContent || ""), null, { timeout: 4000 })
        .catch(async () => { throw new Error(`no "Avenged!" tag on a right Redeem of ${code}: ${await page.textContent("#rtag")}`); });
      await page.waitForFunction(() => window.__toasts.includes("HONK HONK!"), null, { timeout: 8000 })
        .catch(async () => { throw new Error(`no 'HONK HONK!' toast on a right Redeem of ${code}; fx toasts seen: ${JSON.stringify(await page.evaluate(() => window.__toasts))}`); });
      const st = await page.evaluate(() => window.Rewards?.state()?.streak);
      if (seed) assert.equal(st, seed + 1, "the streak still counts the Redeem");
      const x1 = await xp(page);
      /* XP: app.js:1446 pays a never-paid code's first right as usual (+ the toast); "no XP" is only for a code already paid (!res.xp) */
      if (seed) return `${code} Redeem after ${i} others, streak seeded ${seed} -> ${st} ("${seed + 1} eggs cracked!" on this answer); toasts ${JSON.stringify(await page.evaluate(() => window.__toasts))}`;
      return `${code} missed, back as a Redeem after ${i} others (streak kept at 0); right -> tag "Avenged!" + toast "HONK HONK!"; XP ${x0} -> ${x1} (code never paid before, so it pays: inventory's "no XP" holds only for an already-paid code)`;
    }
    await dwell(page); if (await page.$("#q .opt:not(:disabled)")) await answerKey(page, code, false);   // wrong: the streak stays 0
  }
  throw new Error("no Redeem showing within 9 Nexts");
}

flow(38, "split-alone-rows", async (page, w) => {
  await go(page, "CALC1_SA1A");
  const t = await page.textContent("#blocks");
  assert.ok(!/choose all|tap a row/i.test(t), "no parent choose-all lines on the row: " + t.slice(0, 120));
  assert.equal((await page.textContent("#blocks .ptitle")).trim(), "Row one: the cart speeds up", "the row's own title");
  assert.match(t, /A cart rolls down a ramp/); assert.match(t, /the cart speeds up\./);
  assert.deepEqual(await page.$$eval("#q .opt .txt", xs => xs.map(x => x.textContent.trim())), ["True", "False"]);
  return "fixture split_alone parent: row title, no choose-all line, True/False";
});

flow(6, "code-suggestions", async (page, w) => {
  await go(page, C.bank);
  await showCode(page);
  await page.fill("#code", ""); await page.type("#code", C.single.slice(0, 7));
  await page.waitForSelector("#codeSug:not([hidden]) li[data-code]", { timeout: 3000 });
  const opts = await page.$$eval("#codeSug li[data-code]", l => l.map(x => x.dataset.code));
  await page.screenshot({ path: join(OUT, `06-code-suggestions-${w}-dropdown-chromium.png`) });
  const target = opts.find(c => c === C.single) || opts[0];
  const hit = await page.$eval(`#codeSug li[data-code="${target}"]`, li => { const r = li.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return li.contains(e) ? "" : (e && (e.closest("[id]")?.id || e.tagName)) || "nothing"; });
  if (hit) {   // covered: try the keyboard path so the log says whether the suggestion is reachable at all
    await page.press("#code", "ArrowDown"); await page.press("#code", "Enter");
    const kb = await opened(page, target).then(() => "keyboard ArrowDown+Enter still opens it", () => "keyboard path fails too");
    throw new Error(`suggestion li under #${hit} (elementFromPoint at its centre): a tap cannot reach it; ${kb}`);
  }
  await page.click(`#codeSug li[data-code="${target}"]`);
  await opened(page, target);
  return `typed ${C.single.slice(0, 7)} -> ${opts.length} suggestions [${opts.slice(0, 4).join(",")}...]; tap opened ${target} (dropdown shot: 06-code-suggestions-${w}-dropdown-chromium.png)`;
});

flow(8, "bad-code", async (page, w) => {
  await page.goto(BASE + "/"); await page.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 10000 });   // the splash goes once the boot is done
  await showCode(page);
  await page.fill("#code", "CALC1_ZZZ"); await page.press("#code", "Enter");
  await page.waitForFunction(() => /QUACKK, code not found\./.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 8000 });
  await page.fill("#code", "%%%"); await page.press("#code", "Enter");
  await page.waitForFunction(() => /Whoops, that's not a valid code! Try CALC1_T6B instead\./.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 3000 });
  assert.ok(await vis(page, "#entryMsg"));
  return "'QUACKK, code not found.' then 'Whoops, that\'s not a valid code! Try CALC1_T6B instead.'";
});

flow(39, "update-bar", async (page, w) => {
  /* never touch the worktree: a copy of the app (no tests, no .git, no node_modules) gets its own serve.py, and the copy's app.css is edited */
  const copy = join(tmp, `app-copy-${w}`), port = await freePort(), base = `http://127.0.0.1:${port}`;
  cpSync(ROOT, copy, { recursive: true, filter: src => !/(^|\/)(\.git|node_modules|tests|banks|tmp)(\/|$)/.test(src.slice(ROOT.length)) });
  const s2 = serve(copy, port, `upd${w}`);
  try {
    await serverUp(base);
    const css = join(copy, "client", "answer", "drill_core", "app.css"), orig = readFileSync(css, "utf8");
    await page.goto(base + "/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 });
    /* no fetch of app.css by the worker still open: one that read the edit would show the bar now, not after the reload. The worker starts
       1 (precache) + 1 per page load of app.css it served (the background refresh); its own resource timing lists the finished ones.
       Counted inside the worker: Playwright's service-worker request events miss the precache in CI (PW 1.56, no experimental flag) */
    for (let t0 = Date.now(), n = -1, want = 0; n < want; await new Promise(r => setTimeout(r, 50))) {   // keep: a bounded poll of sw.js's own fetch counters (a worker-side state the page cannot wait on)
      if (Date.now() - t0 > 8000) throw new Error(`sw.js app.css fetches never settled: ${n} of ${want} done`);
      const sw = page.context().serviceWorkers().find(x => new URL(x.url()).pathname === "/sw.js");
      if (!sw) continue;
      n = await sw.evaluate(() => performance.getEntriesByType("resource").filter(e => new URL(e.name).pathname === "/client/answer/drill_core/app.css").length);
      want = 1 + await page.evaluate(() => performance.getEntriesByType("resource").filter(e => new URL(e.name).pathname === "/client/answer/drill_core/app.css" && e.workerStart > 0).length);
    }
    writeFileSync(css, orig + `\n/* g2c ${Date.now()} */\n`);
    await page.reload();
    await page.locator("#updateBar").waitFor({ state: "visible", timeout: 8000 });
    assert.equal((await page.textContent("#updateBar")).trim(), "New version's ready! Tap to update.");
    const r = await page.$eval("#updateBar", b => { const x = b.getBoundingClientRect(); return { l: x.left, r: x.right, vw: innerWidth, h: x.height }; });
    assert.ok(r.l >= 0 && r.r <= r.vw + 0.5, `bar inside the viewport: ${JSON.stringify(r)}`);
    await page.screenshot({ path: join(OUT, `39-update-bar-${w}-chromium.png`) });
    /* "bar gone" needs every background refresh the worker starts for the new load done (one that finds a changed file posts stem-update
       and the bar comes back). Counted inside the worker (its waitUntil promises), never from Playwright's SW request events (PW 1.56: not in CI) */
    const sw = page.context().serviceWorkers().find(x => new URL(x.url()).pathname === "/sw.js");
    assert.ok(sw, "sw.js runs");
    await sw.evaluate(() => { if (self.__bg) return; self.__bg = { open: 0, n: 0 }; const wu = ExtendableEvent.prototype.waitUntil;
      ExtendableEvent.prototype.waitUntil = function (p) { self.__bg.open++; self.__bg.n++; Promise.resolve(p).finally(() => self.__bg.open--); return wu.call(this, p); }; });
    const n0 = await sw.evaluate(() => self.__bg.n);
    await Promise.all([page.waitForEvent("load", { timeout: 15000 }), page.click("#updateBar")]);
    for (let t0 = Date.now(), bg = null; !(bg && bg.n > n0 && !bg.open); await new Promise(r => setTimeout(r, 50))) {   // keep: a bounded poll of sw.js's own waitUntil counters (worker-side, no page event)
      if (Date.now() - t0 > 8000) throw new Error(`sw.js background refreshes after the reload never settled: ${JSON.stringify(bg)} (started before: ${n0})`);
      bg = await sw.evaluate(() => self.__bg);
    }
    /* a stem-update those refreshes posted reaches the page before a later message from the same worker: post one, wait for it */
    await page.evaluate(() => navigator.serviceWorker.addEventListener("message", e => { if (e.data?.type === "uxf-probe") window.__probe = 1; }));
    await sw.evaluate(async () => { for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "uxf-probe" }); });
    await page.waitForFunction(() => window.__probe === 1, null, { timeout: 5000 });
    assert.equal(await page.locator("#updateBar").count(), 0, "bar gone after one tap");
    return `bar ${Math.round(r.r - r.l)}x${Math.round(r.h)} inside ${r.vw}px; one tap reloads, bar gone (shot taken with the bar up; edited a temp copy of the app, not the worktree)`;
  } finally { s2.kill(); }
}, { sw: true, noFinalShot: true });

flow(46, "copy-my-work", async (page, w) => {
  await page.addInitScript(() => {
    window.__copied = [];
    try { const wt = navigator.clipboard && navigator.clipboard.writeText.bind(navigator.clipboard); if (navigator.clipboard) navigator.clipboard.writeText = t => { window.__copied.push(t); return wt ? wt(t).catch(() => {}) : Promise.resolve(); }; } catch { /* */ }
    const ex = document.execCommand.bind(document);
    document.execCommand = (c, ...a) => { if (c === "copy") { const s = document.activeElement; window.__copied.push(s && "value" in s ? s.value : String(getSelection())); return true; } return ex(c, ...a); };
  });
  await go(page, C.single);
  if (w === 393) {   // the pad page (openMT: html.mt, synchronous in the click), then its fade-in settled
    await page.click("#padFab"); await page.waitForFunction(() => document.documentElement.classList.contains("mt"), null, { timeout: 3000 }); await settled(page, "#work");
  }
  await page.waitForSelector("#scratch", { state: "visible", timeout: 4000 });
  await page.fill("#scratch", "my work: F = ma, so a = 2");
  await page.waitForSelector("#copy:not([hidden])", { timeout: 3000 });
  await page.click("#copy");
  /* wait for the tick itself (it shows for 1.6 s, app.js copy handler): the old "tick OR payload" wait raced the class change */
  const done = await page.waitForFunction(() => document.querySelector("#copy").classList.contains("done"), null, { timeout: 3000 }).then(() => true, () => false);
  await page.waitForFunction(() => window.__copied.length, null, { timeout: 3000 }).catch(() => {});
  const got = await page.evaluate(() => window.__copied.at(-1) || "");
  assert.ok(done, "the button shows the copied tick");
  assert.ok(got.includes(C.single) && got.includes("F = ma, so a = 2"), "payload has the code and the notes: " + got.slice(0, 160));
  return `payload ${got.length} chars, has code + notes; button ticked`;
}, { padPhone: true });

flow(50, "record-again", async (page, w) => {
  await page.goto(`${BASE}/privacy.html`);
  await page.click("#offBtn");
  await page.waitForFunction(() => /Recording is off on this device\./.test(document.body.textContent) && document.querySelector("#offBtn").textContent === "Record again", null, { timeout: 3000 });
  await page.screenshot({ path: join(OUT, `50-record-again-${w}-off-chromium.png`) });
  await page.click("#offBtn");
  await page.waitForFunction(() => document.querySelector("#offBtn").textContent === "Don't record me", null, { timeout: 3000 });
  return "'Recording is off on this device.' + 'Record again' (shot 50-record-again-*-off), tap again -> 'Don't record me'";
});

flow(49, "footer-privacy", async (page, w) => {
  await home(page);
  assert.ok(await vis(page, "#privacy"), "start page: the privacy link shows");
  assert.equal(await page.$eval("#privacy", e => getComputedStyle(e, "::after").content), '"privacy"');
  await go(page, C.single);
  const over = await vis(page, "#privacy");
  if (w === 393) assert.equal(over, false, "phone over a question: no footer link");
  await home(page);
  await Promise.all([page.waitForURL(/privacy\.html/), page.click("#privacy")]);
  assert.ok(await page.$("#offBtn"));
  await page.goBack(); await page.waitForFunction(() => location.pathname === "/" && !document.querySelector("#splash"), null, { timeout: 10000 });   // the start page is back (a load or a bfcache restore)
  return `start page link shown; over a question ${over ? "shown" : "hidden"}; tap opens privacy.html`;
});

flow(1, "splash", async (page, w) => {
  await page.goto(BASE + "/");
  await page.waitForFunction(() => { const s = document.querySelector("#splash"); return (!s || getComputedStyle(s).opacity === "0" || s.hidden) && !document.querySelector('[aria-busy="true"]'); }, null, { timeout: 6000 });
  return "splash faded, aria-busy cleared";
}, { ob: true });

flow(2, "start-page", async (page, w) => {
  await home(page);
  assert.equal((await page.textContent("#startTitle")).trim(), "Type a code to start.");
  assert.ok(await vis(page, "#startTitle"));
  return "'Type a code to start.'";
}, { ob: true });

flow(3, "pick-bank-typed", async (page, w) => {
  await home(page);
  await showCode(page);
  await page.fill("#code", "uxs"); await page.press("#code", "Enter");
  await opened(page, "");
  assert.match(await page.textContent("#pcode"), /^CALC1_UX/);
  assert.ok(await vis(page, "#qlistBtn"), "the bank's list button");
  return `'uxs' -> ${await page.textContent("#pcode")}`;
});

flow(4, "pick-bank-url", async (page, w) => {
  await go(page, C.bank);
  assert.match(await page.textContent("#pcode"), /^CALC1_UX/);
  assert.ok(await vis(page, "#qnext"));
  return `/#${C.bank} -> ${await page.textContent("#pcode")}`;
});

flow(5, "open-by-code", async (page, w) => {
  await go(page, C.single);
  assert.ok((await page.textContent("#blocks")).length > 20);
  return `/#${C.single} renders`;
});

flow(7, "paste-code", async (page, w) => {
  await home(page);
  await page.evaluate(c => navigator.clipboard.writeText(c), C.single2);
  await showCode(page);
  await page.click("#codePaste");
  await page.waitForFunction(c => document.querySelector("#code").value === c, C.single2, { timeout: 3000 });
  return `paste button put ${C.single2} in the box`;
}, { perms: ["clipboard-read", "clipboard-write"] });

flow(9, "slow-load-retry", async (page, w) => {
  let stall = true;
  await page.route(new RegExp(`/p/${C.single}\\.json`), r => { if (stall) return; r.continue(); });
  await page.goto(`${BASE}/#${C.single}`);
  await page.waitForFunction(() => /Loading timed out, that's on me/.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 12000 });
  assert.ok(await vis(page, "#retryLoad"), "Try again button");
  await page.screenshot({ path: join(OUT, `09-slow-load-retry-${w}-chromium.png`) });
  stall = false; await page.click("#retryLoad"); await opened(page, C.single);
  return "'Loading timed out, that\'s on me' + retry button (shot), retry opens the question";
}, { noFinalShot: true, time: "real" });   // real-time by design: the app's own load timeout ("Loading timed out") on a stalled fetch

flow(10, "change-code", async (page, w) => {
  await go(page, C.single);
  if (w === 393 && !(await vis(page, "#codeChip")) && await vis(page, "#barTab")) { await page.click("#barTab"); await barRevealed(page); }
  if (await vis(page, "#codeChip")) await page.click("#codeChip"); else await showCode(page);
  await page.waitForSelector("#code", { state: "visible", timeout: 3000 });
  if (w === 393 && !(await page.evaluate(() => document.activeElement?.id === "code"))) await page.tap("#code");   // phone: the strip brings the box; a tap focuses it
  const sel = await page.$eval("#code", i => [i.value, i.placeholder, document.activeElement === i]);
  assert.ok(sel[2], "the box is focused");
  assert.equal(sel[1], C.single, "the open code shows as the placeholder (app.js:451: the box itself is empty)");
  return `box out + focused, empty with ${C.single} as placeholder (inventory says "code selected"; by design the value is "" since app.js:451)`;
});

flow(11, "code-bar-strip", async (page, w) => {
  await go(page, C.single);
  if (w === 1280) { assert.ok(!(await vis(page, "#barTab")), "desktop: no strip handle"); assert.ok(await vis(page, "#codeChip") || await vis(page, "#code"), "desktop: whole bar"); return "desktop: whole bar, no strip"; }
  const fz0 = await page.$eval("#freeze", e => e.getBoundingClientRect().top);
  assert.ok(await vis(page, "#barTab"), "the strip handle");
  await page.click("#barTab"); await barRevealed(page);
  assert.ok(await vis(page, "#code"), "bar slid out with the code box");
  const fz1 = await page.$eval("#freeze", e => e.getBoundingClientRect().top);
  assert.ok(Math.abs(fz1 - fz0) <= 1, `no reflow: ${fz0} -> ${fz1}`);
  return "strip tap slides the bar over the page, no reflow";
});

flow(12, "mc-right-first", async (page, w) => {
  await go(page, C.single);
  assert.equal(await answerKey(page, C.single, true), "correct");
  await page.waitForSelector("#q.closed", { timeout: 3000 });
  return "correct, closed";
});

flow(13, "mc-wrong-try-left", async (page, w) => {
  await go(page, C.single);
  assert.equal(await answerKey(page, C.single, false), "wrong");
  assert.ok(await page.$("#q .opt:not(:disabled)"), "a try left");
  assert.ok(await page.$("#q .opt:disabled"), "the wrong row struck");
  const hint = await page.evaluate(() => [...document.querySelectorAll("#q .cluck, #fb")].map(e => e.textContent.trim()).join(" ").trim());
  assert.ok(hint.length > 3, "a hint shows");
  return `wrong, row struck, try left; hint "${hint.slice(0, 60)}"`;
});

const lockout = async (page, code) => {
  await go(page, code);
  for (let i = 0; i < 6 && (await page.$("#q .opt:not(:disabled)")); i++) await answerKey(page, code, false);
  await page.waitForFunction(() => document.querySelector("#q.closed") && !document.querySelector("#q .opt:not(:disabled)"), null, { timeout: 4000 });   // T17b-1 / Q13: no out-of-tries line
  assert.ok(!/Out of tries/.test(await page.evaluate(() => document.querySelector("#q").textContent + document.querySelector("#fb").textContent)), "an out-of-tries line");
};
flow(14, "mc-lockout", async (page, w, ctx) => {
  /* SUGAR (the default), T19: out of tries shows the right row (green .opt.right + reveal, a check); it pays no XP on the closing pick */
  const x0 = await (async () => { await go(page, C.single); return xp(page); })();
  await lockout(page, C.single);
  const rows = await page.$$eval("#q .opt", os => os.map(o => ({ id: o.dataset.id, cls: o.className, badge: o.querySelector(".badge use, .vg use")?.getAttribute("href") || "" })));
  const right = rows.filter(r => /\bright\b/.test(r.cls));
  assert.deepEqual(right.map(r => [r.id, /\breveal\b/.test(r.cls), /i-ok$/.test(r.badge)]), [[KEY.get(C.single).correct, true, true]], "sugar: out of tries shows the right row, green + check");
  assert.ok(rows.filter(r => /\bwrong\b/.test(r.cls)).every(r => /i-x$/.test(r.badge)), "picked rows stay x'd");
  await settled(page, "#q"); await quiet(page);   // the reveal (and any FX) has landed: the XP check below reads "no XP paid"
  assert.ok(await xp(page) - x0 <= 1, "the revealed pick pays 0 XP (only a try's +1 before it)");
  /* DIET twin: same flow, no reveal, no answer line (diet cookie + the v2 flag, as mode.mjs sets them) */
  await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  await lockout(page, C.single2);
  assert.equal(await page.$$eval("#q .opt.right, #q .opt.reveal, #q .ansl", e => e.length), 0, "diet: out of tries revealed the right choice");
  return "sugar: closed, right row green + check, picked rows x'd, no out-of-tries line, 0 XP; diet: closed, no reveal";
});

flow(15, "choose-all", async (page, w) => {
  await go(page, C.all);
  const p = { correct: ["a", "c"] }, ids = await page.$$eval("#q .opt:not(:disabled)", os => os.map(o => o.dataset.id));
  const bad = ids.find(i => !p.correct.includes(i));
  assert.equal(await pick(page, [...p.correct.filter(i => ids.includes(i)), bad], true), "wrong");
  const struck = await page.$$eval("#q .opt", os => os.filter(o => o.disabled || /struck|x\b/.test(o.className)).length);
  assert.ok(struck >= 1, "a struck distractor");
  return `ticked key + ${bad}: wrong, ${struck} struck`;
});

flow(16, "free-form-num", async (page, w) => {
    await go(page, C.num);
  await page.fill("#ans", "abc"); await page.press("#ans", "Enter");
  await page.waitForFunction(() => /Can't read/.test(document.querySelector("#q")?.textContent + document.querySelector("#fb")?.textContent), null, { timeout: 4000 });
  await page.screenshot({ path: join(OUT, `16-free-form-num-${w}-cantread-chromium.png`) });
  await page.fill("#ans", "13"); await page.press("#ans", "Enter");
  await page.waitForFunction(() => window.__drill.state.tries.at(-1)?.v === "correct", null, { timeout: 4000 });
  return `fixture CALC1_N01: "Can't read" on abc (shot -cantread), then 13 correct`;
});

flow(17, "multi-part", async (page, w) => {
  await go(page, "CALC1_D08");
  await page.fill('#q .part[data-i="0"] .ans', "1"); await page.press('#q .part[data-i="0"] .ans', "Enter");
  await page.waitForFunction(() => document.querySelector('#q .part[data-i="0"] .ans')?.disabled, null, { timeout: 4000 });
  await page.fill('#q .part[data-i="1"] .ans', "3"); await page.press('#q .part[data-i="1"] .ans', "Enter");
  await page.waitForFunction(() => /HINT-D08b/.test(document.querySelector('#q .part[data-i="1"] .phint')?.textContent || ""), null, { timeout: 4000 });
  assert.equal(await page.$eval('#q .part[data-i="0"] .ans', e => e.disabled), true, "part 1 right: done");
  assert.match(await page.$eval('#q .part[data-i="1"] .phint', e => e.textContent), /HINT-D08b/);
  return "fixture: part 1 right (locked), part 2 wrong with its hint";
});

flow(18, "cluck-hint-quack", async (page, w) => {
  await go(page, C.all);
  assert.equal(await pick(page, [], true), "wrong");
  const t = await page.evaluate(() => [...document.querySelectorAll(".cluck, #fb")].filter(e => e.getClientRects().length && e.textContent.trim()).map(e => e.textContent.trim()).join(" | "));
  assert.match(t, /QUACK/i, "QUACK prefix: " + t);
  return `hint "${t.slice(0, 70)}"`;
});

flow(19, "hint-in-check-row", async (page, w) => {
  await go(page, C.all);
  assert.equal(await pick(page, [], true), "wrong");
  const inRow = await page.evaluate(() => (document.querySelector("#q .chk .cluck")?.textContent || "").trim());
  if (w === 1280) assert.ok(inRow.length > 0, "desktop: the hint sits in the Check row");
  else assert.ok(!inRow && await page.evaluate(() => [...document.querySelectorAll(".cluck, #fb")].some(e => e.getClientRects().length && /QUACK/.test(e.textContent))), "phone: the hint under the question, not in the Check row");
  return inRow ? `in the Check row: "${inRow.slice(0, 50)}"` : "under the question";
});

flow(25, "next-prev-queue", async (page, w) => {
  await go(page, C.bank);
  const seen = [await page.textContent("#pcode")];
  for (let i = 0; i < 5; i++) {
    await page.click("#qnext");
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent !== c, seen.at(-1), { timeout: 8000 });
    await opened(page, ""); seen.push(await page.textContent("#pcode"));
  }
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j <= i + 3 && j < seen.length; j++) assert.notEqual(seen[i], seen[j]);
  await page.click("#qprev"); await opened(page, seen.at(-2));
  return `Next x5 no repeat within 3; Prev back to ${seen.at(-2)}`;
});

flow(26, "question-list", async (page, w) => {
  await go(page, C.bank);
  await page.click("#qlistBtn");
  await page.waitForSelector("#qlist:not([hidden])", { timeout: 3000 });
  const n = await page.$$eval("#qlist a", a => a.length);
  assert.ok(n >= 10, `list rows: ${n}`);
  return `list open, ${n} rows`;
});

flow(29, "rewards-hud-xp", async (page, w) => {
  await go(page, C.single);
  const x0 = await xp(page);
  assert.equal(await answerKey(page, C.single, true), "correct");
  await page.waitForFunction(x => window.Rewards.state().xp > x, x0, { timeout: 4000 });
  assert.ok(await vis(page, "#rwHud"), "HUD visible");
  return `XP ${x0} -> ${await xp(page)}, HUD "${(await page.getAttribute("#rwHud", "aria-label")) || ""}"`;
});

flow(30, "wrong-try-quiet", async (page, w) => {
  await go(page, C.single);
  const shown = () => page.textContent("#rwHud .rw-num").catch(() => null);
  const x0 = await xp(page), s0 = await shown();
  assert.equal(await answerKey(page, C.single, false), "wrong");
  await page.waitForFunction(x => (window.Rewards?.state()?.xp ?? 0) > x, x0, { timeout: 4000 });   // the held +1 is in the state; only its display must not move
  await frames(page);
  const fx = await page.$$eval(".fx-ov, .fx-float", e => e.length);
  assert.equal(await shown(), s0, "the HUD number did not move");
  assert.equal(fx, 0, "no FX");
  return `HUD shows ${s0} before and after; state xp ${x0} -> ${await xp(page)} (the +1 is held, unshown, per rewards.pw C12)`;
});

flow(31, "snack-original", async (page, w) => {
  if (!C.snack) skip("no snack with an original served");
  await go(page, C.snack);
  const chip = await page.$eval("#blocks .chg-chip", e => e.textContent).catch(() => "");
  const orig = await page.$("#origHd");
  assert.ok(chip || orig, "a changed chip or the original card");
  return `${C.snack}: chip "${chip}", original card ${orig ? "present" : "absent"}`;
});

flow(32, "next-skips-snacks", async () => skip("needs 10 first tries above 90% (cruising); rewards.pw covers it with a fixture bank; not driven here"));

flow(33, "key-formulas", async (page, w) => {
  await go(page, C.part);
  await page.waitForSelector("#fcard", { state: "visible", timeout: 4000 });
  const n = await page.$$eval("#fcard li.f", l => l.length);
  assert.ok(n >= 1);
  return `${C.part}: formula card, ${n} rows`;
});

flow(34, "brainrot-corner", async (page, w) => {
  await go(page, C.single);
  if (w <= 700) {                                                    // phones get no corner and no video (Tony, Oct 17)
    await page.waitForTimeout(1500);   // keep: app timer the brainrot idle warm-up (requestIdleCallback / 1.2 s fallback); a phone must never build the corner
    assert.equal(await page.evaluate(() => [!!document.getElementById("rot"), document.querySelectorAll("iframe").length].join()), "false,0");
    return "phone: no corner, no players";
  }
  await page.waitForSelector("#rot:not([hidden])", { timeout: 6000 });
  const n = await page.$$eval("#rot iframe", f => f.length);
  assert.ok(n >= 1, "players");
  return `corner shown, ${n} players (YouTube requests aborted in tests)`;
});

flow(35, "sugar-vs-diet", async (page, w) => {
  await page.goto(BASE + "/"); await homeReady(page);
  await showCode(page);
  await page.fill("#code", "DIET_" + C.single); await page.press("#code", "Enter");
  await opened(page, C.single); await settled(page, "#dock");   // the bar (with the HUD slot) has landed in diet
  const hud = await vis(page, "#rwHud");
  assert.equal(hud, false, "diet: no HUD");
  return "DIET_ code: no HUD";
});

flow(36, "old-diet-cookie", async (page, w, ctx) => {
  await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }]);
  await page.goto(BASE + "/"); await homeReady(page);
  const sugar = await page.evaluate(async () => (await import("./client/pure_logic_modules/mode.mjs")).modeOf() === "sugar");
  const ck = Object.fromEntries((await ctx.cookies()).map(c => [c.name, c.value]));
  assert.equal(sugar, true); assert.equal(ck["stem-mode"], undefined); assert.equal(ck["stem-mode-v"], "2");
  return "old stem-mode=diet -> sugar, stem-mode-v=2";
});

flow(37, "split-rows-tf", async (page, w) => {
  await go(page, "CALC1_SP1B");
  assert.deepEqual(await page.$$eval("#q .opt .txt", xs => xs.map(x => x.textContent.trim())), ["True", "False"]);
  assert.match(await page.textContent("#blocks"), /True or false: second\./);
  return "fixture split row: True/False (P2X's split rows carry their own choices, so the fixture is used)";
});

flow(40, "silent-reload-idle", async () => skip("needs a stamped deploy (a new sw.js, controllerchange); serve.py dev always shows the bar. update.pw covers it with its own static server"));

flow(41, "upload-bank", async (page, w) => {
  await page.goto(BASE + "/"); await homeReady(page);
  await showCode(page);
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
  await fc.setFiles(UPLOAD);
  await opened(page, "");
  assert.match(await page.textContent("#pcode"), /^CALC1_U0/);
  return `upload -> ${await page.textContent("#pcode")}`;
});

flow(42, "upload-survives-reload", async (page, w) => {
  await page.goto(BASE + "/"); await homeReady(page);
  await showCode(page);
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
  await fc.setFiles(UPLOAD); await opened(page, "");
  const c = await page.textContent("#pcode");
  await page.reload(); await opened(page, "");
  assert.match(await page.textContent("#pcode"), /^CALC1_U0/);
  return `${c} -> after reload ${await page.textContent("#pcode")}`;
});

flow(44, "notes-pad", async (page, w) => {
  await go(page, C.single);
  if (w === 393) { assert.ok(await vis(page, "#padFab"), "the notes button"); await page.click("#padFab"); }
  await page.waitForSelector("#scratch", { state: "visible", timeout: 3000 });
  return w === 393 ? "button -> pad page" : "pad beside the question";
}, { padPhone: true });

flow(47, "swap-keyboard", async (page, w) => {
  if (w === 1280) skip("phone-only (keyboard up); shot is the desktop free-form view");
  /* Nov 8 (Tony): the keyboard never restyles a short-answer item (num here): no Swap pane, no pad peek; the page stays as it was */
  await go(page, C.num);
  const at = () => page.evaluate(() => ({ p: Math.round(document.querySelector("#problem").getBoundingClientRect().top + scrollY), a: Math.round(document.querySelector("#ans").getBoundingClientRect().top + scrollY) }));
  const before = await at();
  await page.locator("#ans").focus();
  await page.setViewportSize({ width: 393, height: Math.round(852 * 0.55) }); await page.waitForFunction(h => Math.round(visualViewport ? visualViewport.height : innerHeight) === h, Math.round(852 * 0.55), { timeout: 5000 }); await frames(page);
  assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("swap"))), "a short-answer item got the Swap restyle");
  assert.deepEqual(await at(), before, "the layout moved with the keyboard");
  assert.ok(await vis(page, "#ans"), "the answer box in view");
  await page.screenshot({ path: join(OUT, `47-swap-keyboard-393-chromium.png`) });
  await page.setViewportSize({ width: 393, height: 852 }); await frames(page);
  return "keyboard up (viewport 55%) on a num item: no restyle, the answer in view (shot at keyboard-up size)";
}, { padPhone: true, noFinalShot393: true });

flow(48, "onboarding-toasts", async (page, w) => {
  await page.goto(`${BASE}/#${C.single}`, { waitUntil: "load" }); await page.waitForSelector("#entry, #pcode", { state: "attached" });
  await page.waitForFunction(() => document.querySelector("#toast")?.classList.contains("on"), null, { timeout: 1300 }).catch(() => {});   // desktop has no notes button, so no toast: that case waits the old 1.3 s
  const t1 = await toastText(page);
  if (w === 1280 && !t1) return skip("desktop: no notes button toast (padFab is phone-only); nothing to assert");
  assert.equal(t1, "Quack up your thoughts here...");
  await page.screenshot({ path: join(OUT, `48-onboarding-toasts-${w}-first-chromium.png`) });
  await page.locator("#padFab").tap();
  await page.waitForFunction(() => document.querySelector("#toast")?.classList.contains("on") && /Switch question/.test(document.querySelector("#toast").textContent), null, { timeout: 4000 });
  const t2 = await toastText(page);
  assert.equal(t2, "Switch question/answer here.");
  return `'${t1}' (shot -first) then '${t2}'`;
}, { padPhone: true, ob: true });

flow(51, "telemetry-off", async (page, w, ctx) => {
  const ext = []; page.on("request", r => { if (/posthog|clarity\.ms/.test(r.url())) ext.push(r.url()); });
  await go(page, C.single);
  await answerKey(page, C.single, true);
  await page.waitForTimeout(800);   // keep: app timer the collector's deferred boot (posthog/clarity load on idle / 1.2 s fallback under GPC they must not load)
  assert.deepEqual(ext, []);
  return "no key + GPC: zero PostHog / Clarity requests";
}, { gpc: true });

flow(52, "ver-badge", async (page, w) => {
  await page.goto(BASE + "/"); await page.waitForSelector("#ver[data-v]", { state: "attached", timeout: 6000 });
  const v = await page.$eval("#ver", e => [e.dataset.v, getComputedStyle(e, "::after").content]);
  assert.ok(v[0], "build tag set");
  return `#ver data-v=${v[0]} ::after ${v[1]}`;
});

flow(54, "reopen-finished", async (page, w) => {
  await go(page, C.single);
  assert.equal(await answerKey(page, C.single, true), "correct");
  await page.waitForFunction(() => window.__drill.state.tries.at(-1)?.v === "correct", null, { timeout: 4000 });
  await go(page, C.single2);
  await page.evaluate(c => { location.hash = c; }, C.single); await opened(page, C.single);
  await page.waitForSelector("#q.closed", { timeout: 4000 });
  assert.equal(await page.$("#q .opt:not(:disabled)"), null, "read-only");
  return "reopened read-only, closed";
});

flow(55, "bfcache-resume", async (page, w) => {
  await go(page, C.single);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.waitForFunction(() => { const e = document.querySelector("#splash"); return !e || e.hidden || getComputedStyle(e).opacity === "0" || getComputedStyle(e).display === "none"; }, null, { timeout: 3000 });   // the resume shows no splash (the assert below reads this same state)
  const s = await page.evaluate(() => { const e = document.querySelector("#splash"); return !e || e.hidden || getComputedStyle(e).opacity === "0" || getComputedStyle(e).display === "none"; });
  assert.ok(s, "no splash on resume");
  await opened(page, C.single);
  return "pageshow persisted: no splash, question stays";
});

/* Compare after a miss (W90 r2 item 2, Tony Oct 26: "the chatbox stays as is, when i expect it to update when compare button is clicked"):
   wrong once (Cluck explains the miss), right on the 2nd try, then "See Cluck's steps" -> Cluck's solution for the RIGHT answer
   comes as a new message under the miss's text (kept above as history), scrolled into view inside the sheet (the page does not jump),
   and the manual open moves focus into the sheet (W90 r2 item 4: desktop, the ask field once the text is typed) */
const STUB_OK = "SOLUTION-RIGHT full steps.\nAnswer: a.";
flow(57, "cluck-compare", async (page, w) => {
  if (w !== 393) skip("desktop sugar: Cluck's box is always open (BIG PLAN V1, Tony Nov 2), so there is no close to come back from; the Compare entry on desktop is V2 (hint / CTA swap)");
  const asks = [];
  await page.route("**/explain", r => { const b = JSON.parse(r.request().postData() || "{}"); asks.push(b.answer);
    r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: b.answer === "a" ? STUB_OK : STUB_EX }); });
  await page.route("**/chat", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Stub reply." }));
  await cluckOpen(page, w);
  await page.click("#cluck .cl-bar .cl-x");                         // closed (desktop: the X folds the column; Compare brings it back)
  await page.waitForFunction(() => document.querySelector("#cluck").hidden, null, { timeout: 3000 });
  assert.equal(await answerKey(page, C.single, true), "correct");
  await page.waitForFunction(() => !!document.querySelector(":is(#wish, .rbox) .cue-ok")?.getClientRects().length, null, { timeout: 6000 })
    .catch(() => { throw new Error("no Compare chip after the right try"); });
  await page.waitForTimeout(1000);                                  // keep: app timer doneExit's 900 ms beat (it must not undo the open's focus either)
  await page.click(":is(#wish, .rbox) .cue-ok");
  await page.waitForFunction(() => /SOLUTION-RIGHT/.test(document.querySelector("#cluck:not([hidden]) #clTabEP")?.textContent || ""), null, { timeout: 8000 })
    .catch(async () => { throw new Error("Compare: no new solution message in the sheet; sheet text: " + JSON.stringify((await page.textContent("#cluck #clTabEP").catch(() => "")).slice(0, 160))); });
  assert.match(await page.textContent("#cluck #clTabEP > .msg .wtext"), /Egg-cellent/, "the miss's explanation stays above as history");
  await page.waitForFunction(() => /Answer: a/.test(document.querySelector("#cluck .cl-cmp .wtext")?.textContent || "") && !document.querySelector("#cluck .cl-cmp .wcaret"), null, { timeout: 8000 });
  const inView = await page.evaluate(() => { const m = document.querySelector("#cluck .cl-cmp"), bd = document.querySelector("#cluck .cl-bd"); const a = m.getBoundingClientRect(), b = bd.getBoundingClientRect();
    return a.top >= b.top - 1 && a.top < b.bottom - 20; });
  assert.ok(inView, "the new message is scrolled into view in the sheet");
  await page.waitForFunction(() => { const a = document.querySelector("#cluck .cl-cmp").getBoundingClientRect(); return a.top >= 0 && a.top < innerHeight - 20; }, null, { timeout: 3000 })
    .catch(() => { throw new Error("the new message is not on screen"); });
  await page.waitForFunction(w => w === 393 ? !!document.activeElement?.closest("#cluck") : document.activeElement?.matches("#cluck .ask textarea"), w, { timeout: 4000 })
    .catch(async () => { throw new Error("Compare: focus not in the sheet's ask field (desktop) / the sheet (phone): " + await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))); });
  assert.equal(asks.filter(a => a === "a").length, 1, "one /explain for the right answer");
  return "wrong, right, Compare: a new solution message under the miss's text, in view in the sheet, focus moves into the sheet";
});

/* priority: the ranked UNCOVERED list, then the covered rows in order */
const PRIO = [43, 21, 20, 23, 28, 38, 6, 8, 39, 24, 46, 50, 49, 52, 22];
const order = [...PRIO.map(n => F.find(f => f.n === n)), ...F.filter(f => !PRIO.includes(f.n)).sort((a, b) => a.n - b.n)].filter(f => f && (!ONLY || ONLY.has(f.n)));

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });   // JEV-DET 2: Jev only in the onboarding rows (opts.ob), seeded
try {
  for (const f of order) for (const w of WIDTHS) {
    const phone = w === 393;   // keyed on 393, not w < 600: the flow bodies branch on w === 393 / w === 1280, so a phone context at another width would disagree with them
    const ctx = await browser.newContext({ jev: f.opts.ob ? f.n : false, viewport: { width: w, height: phone ? 852 : 800 }, hasTouch: phone, isMobile: phone,
      serviceWorkers: f.opts.sw ? "allow" : "block", permissions: f.opts.perms || [], extraHTTPHeaders: f.opts.gpc ? { "Sec-GPC": "1", DNT: "1" } : undefined });
    await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
    if (!f.opts.ob) await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
    if (f.opts.padPhone) await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);   // padPhone = the flow needs the notes pad: diet at every width (phone sugar has none, Tony Oct 14; desktop sugar neither, sugar-hides-notes Nov 2)
    if (f.opts.gpc) await ctx.addInitScript(() => { try { Object.defineProperty(navigator, "globalPrivacyControl", { value: true }); } catch { /* */ } });
    const page = await ctx.newPage();
    page.__time = f.opts.time;
    if (f.opts.time === "fast") await page.clock.install();   // fast-time fixture: flowing from before the first load; dwell() pauses only around its jumps
    const errs = []; page.on("pageerror", e => errs.push(String(e).slice(0, 120)));
    const png = join(OUT, `${String(f.n).padStart(2, "0")}-${f.slug}-${w}-chromium.png`);
    let st = "ok", detail = "";
    const t0 = Date.now();
    try {
      detail = await Promise.race([f.run(page, w, ctx), new Promise((_, no) => setTimeout(() => no(new Error("flow timeout 60 s")), 60000))]);   // keep: the row's 60 s timeout guard (not a wait)
    } catch (e) {
      if (e instanceof Skip && MAY_SKIP.has(`${f.n}@${w}`)) { st = "SKIP"; detail = e.message; } else { st = "FAIL"; detail = (e instanceof Skip ? "skip that is not on MAY_SKIP: " : "") + String(e.message).replace(/\s+/g, " ").slice(0, 400); }
    }
    const custom = f.opts.noFinalShot && existsSync(png) || (f.opts.noFinalShot393 && phone && existsSync(png));
    if (!(custom && st === "ok")) await page.screenshot({ path: png }).catch(() => {});
    if (errs.length) { if (st === "ok") st = "FAIL"; detail += `  [pageerror: ${errs.join(" | ")}]`; }   // a page JS error fails the flow
    log(f.n, f.slug, w, st, `t_ms=${Date.now() - t0}${detail ? "  " + detail : ""}`);   // t_ms after the status: run-all's '^ *N FAIL' match is unchanged
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
}
const fails = results.filter(r => r.st === "FAIL").length, skips = results.filter(r => r.st === "SKIP").length;
const tail = `# done: widths ${WIDTHS.join(",")}, ${results.length} checks, ${results.length - fails - skips} ok, ${fails} FAIL, ${skips} SKIP`;
appendFileSync(LOG, tail + "\n"); console.log(tail);
process.exit(fails ? 1 : 0);
