// Done questions (docs/design/DONE.md): list marks, read-only reopen, state across reloads, server restarts and hand resets.
// Starts its own serve.py (it restarts it), with a throwaway tries.json (the no-KV store's file: hashes keyed t:<sid>):
//   node tests/done.pw.mjs [port] [shotDir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on the verdict's own animations, not a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8817), BASE = `http://localhost:${PORT}`;
const SHOTS = process.argv[3] || "";
const TRIES = join(mkdtempSync(join(tmpdir(), "done-")), "tries.json");

let srv = null;
async function start() {
  srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_TRIES: TRIES }, stdio: "ignore" });
  await serverUp(BASE);
}
async function stop() { if (!srv) return; const s = srv; srv = null; s.kill(); await new Promise(r => s.once("exit", r)); }
const restart = async () => { await stop(); await start(); };

const num = (code, answer, md, wrong) => ({ code, type: "num", answer, body: [{ type: "text", md }], ...(wrong ? { wrong } : {}) });
const BANK = { v: 20261022, problems: [
  num("CALC1_D01", "2", "Fresh: 1 + 1"),
  num("CALC1_D02", "3", "One X: 1 + 2", [{ match: "4", hint: "HINT-D02 you added one too many", error: "arith" }]),
  num("CALC1_D03", "4", "XX: 2 + 2"),
  { code: "CALC1_D04", type: "mc", correct: "a", shuffle: false, body: [{ type: "text", md: "Tick: pick A" }],
    choices: [{ id: "a", md: "right" }, { id: "b", md: "nope" }, { id: "c", md: "nah" }, { id: "d", md: "no" }] },
  { code: "CALC1_D05", type: "mc", correct: "t", shuffle: false, body: [{ type: "text", md: "True or false: 1 = 1" }],
    choices: [{ id: "t", md: "True" }, { id: "f", md: "False" }], wrong: [{ choice: "f", hint: "HINT-D05" }] },
  num("CALC1_D06", "6", "X then tick: 3 + 3"),
  { code: "CALC1_D07", type: "mc", correct: "b", shuffle: false, body: [{ type: "text", md: "Out: pick B" }],
    choices: [{ id: "a", md: "one" }, { id: "b", md: "two" }, { id: "c", md: "three" }] },
  { code: "CALC1_D08", type: "multi", body: [{ type: "text", md: "Multi" }],
    parts: [{ type: "num", answer: "1", prompt: "one" }, { type: "num", answer: "2", prompt: "two", wrong: [{ match: "3", hint: "HINT-D08b" }] }] }] };

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout: 8000 });
const go = async (page, code) => { await page.goto("about:blank"); await page.goto(`${BASE}/#${code}`); await opened(page, code); };
/* graded: one more try recorded (the verdict is an icon in the box / badge, no words in #fb) */
const tries = page => page.evaluate(() => window.__drill.state.tries.length);
const graded = (page, n) => page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 4000 });
async function typed(page, v) { const n = await tries(page); await page.fill("#ans", v); await page.click("#ansGo"); await graded(page, n); await settled(page, "#ff, #q"); }
async function pick(page, id) {
  const n = await tries(page);
  await page.click(`.opt[data-id="${id}"]`);
  await page.click(`.ch[data-id="${id}"] .send`);
  await graded(page, n); await settled(page, "#ff, #q");
}
/* the rows in code order (CALC1_D01 = r[0] ...): the list is file order (docs/design/NAV.md); sorted by code to stay independent of that */
const rows = page => page.$$eval("#qlist a", as => as.sort((a, b) => a.getAttribute("href") < b.getAttribute("href") ? -1 : 1).map(a => ({
  x: a.querySelectorAll(".mk-x").length, ok: a.querySelectorAll(".mk-ok").length, gone: a.classList.contains("gone"),
  label: a.getAttribute("aria-label"), line: getComputedStyle(a.querySelector(".qt")).textDecorationLine,
  disabled: a.getAttribute("aria-disabled"), text: a.textContent.trim() })));
async function openList(page) { if (await page.isHidden("#qlist")) await page.click("#qlistBtn"); await page.waitForSelector("#qlist:not([hidden])"); }
const qstate = page => page.evaluate(() => ({
  finished: window.__drill.state.finished, closed: document.querySelector("#q").classList.contains("closed"),
  right: [...document.querySelectorAll("#q .opt.right")].map(o => o.dataset.id),
  wrong: [...document.querySelectorAll("#q .opt.wrong")].map(o => o.dataset.id),
  live: [...document.querySelectorAll("#q .opt:not(:disabled), #q .ans:not(:disabled)")].length,
  ans: document.querySelector("#ans")?.value ?? null, fb: document.querySelector("#fb").textContent,
  mark: document.querySelector("#ff .vk")?.dataset.v ?? null,
  sendShown: [...document.querySelectorAll("#q .send")].some(b => !b.hidden && b.offsetParent) }));

async function upload(page) {
  await page.goto(BASE + "/");
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
  await fc.setFiles({ name: "done.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(BANK)) });
  await page.waitForFunction(() => /^CALC1_D0\d$/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });   // the first in the shuffled list
}

await start();
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  /* ---------------- upload mode ---------------- */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await step("upload: play every row state", async () => {
    await upload(page);
    await go(page, "CALC1_D02"); await typed(page, "4");
    await go(page, "CALC1_D03"); await typed(page, "1"); await typed(page, "5");
    await go(page, "CALC1_D04"); await pick(page, "a");
    await go(page, "CALC1_D05"); await pick(page, "f");
    await go(page, "CALC1_D06"); await typed(page, "7"); await typed(page, "6");
    await go(page, "CALC1_D07"); await pick(page, "a"); await pick(page, "c");
  });

  const part = async (pg, i, v) => {
    await pg.fill(`#q .part[data-i="${i}"] .ans`, v); await pg.press(`#q .part[data-i="${i}"] .ans`, "Enter"); await settled(pg, "#q .part");
  };
  const partState = pg => pg.$$eval("#q .part", ps => ps.map(p => ({ shut: p.querySelector(".ff").classList.contains("shut"),
    ok: p.querySelector(".ff").classList.contains("ok"), val: p.querySelector(".ans").value, dis: p.querySelector(".ans").disabled,
    hint: p.querySelector(".phint").textContent })));
  await step("upload multi: parts keep their own state across a reload", async () => {
    await go(page, "CALC1_D08"); await part(page, 0, "1"); await part(page, 1, "3");
    await page.reload(); await opened(page, "CALC1_D08");
    const ps = await partState(page);
    assert.ok(ps[0].shut && ps[0].ok && ps[0].dis, "part a right, closed");
    assert.ok(!ps[1].shut && !ps[1].dis, "part b still open"); assert.match(ps[1].hint, /HINT-D08b/);
    assert.equal((await qstate(page)).finished, false);
    await openList(page); const r = await rows(page);
    assert.equal(r[7].x, 1); assert.equal(r[7].gone, false);
    await part(page, 1, "5");
    await page.reload(); await opened(page, "CALC1_D08");
    const s2 = await qstate(page); assert.ok(s2.finished); assert.match(s2.fb, /1 of 2 right/);
    await openList(page); const r2 = await rows(page);
    assert.equal(r2[7].x, 2); assert.equal(r2[7].gone, true); assert.match(r2[7].label, /No tries left\.$/);
    await page.click('#qlistBtn');
  });

  const expectRows = async () => {
    await openList(page);
    const r = await rows(page);
    const want = [[0, 0, false], [1, 0, false], [2, 0, true], [0, 1, true], [1, 0, true], [1, 1, true], [2, 0, true]];
    want.forEach(([x, ok, gone], i) => {
      assert.equal(r[i].x, x, `row ${i + 1} X count`); assert.equal(r[i].ok, ok, `row ${i + 1} tick`);
      assert.equal(r[i].gone, gone, `row ${i + 1} crossed`);
      assert.equal(r[i].line.includes("line-through"), gone, `row ${i + 1} line-through`);
      assert.equal(r[i].disabled, null, `row ${i + 1} not disabled`);
    });
    assert.match(r[1].label, /1 wrong, 1 try left\.$/);
    assert.match(r[2].label, /No tries left\.$/);
    assert.match(r[3].label, /Correct\.$/);
    assert.match(r[4].label, /No tries left\.$/, "2-choice, 1 try: a single X is out");
  };
  await step("upload: list marks, before reload", expectRows);

  await step("upload: list marks survive a reload", async () => {
    await page.reload(); await opened(page, "CALC1_D08");
    await expectRows();
    if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/done-list-390.png` });
      await page.setViewportSize({ width: 1920, height: 1080 }); await settled(page);
      await page.screenshot({ path: `${SHOTS}/done-list-1920.png` });
      await page.setViewportSize({ width: 390, height: 844 });
    }
  });

  await step("upload: a crossed row stays tappable and opens read-only (XX, answer not shown)", async () => {
    await openList(page);
    await page.click('#qlist a[href="#CALC1_D03"]'); await opened(page, "CALC1_D03");
    const s = await qstate(page);
    assert.ok(s.finished && s.closed, "read-only"); assert.equal(s.live, 0); assert.equal(s.sendShown, false);
    assert.equal(s.ans, "5", "the student's last answer, not the right one");
    assert.equal(s.mark, "i-lock"); assert.doesNotMatch(s.fb, /Out of tries|comes back around/);   // T17b-1 / Q13: the lock says it, no line
  });

  await step("upload: reopened correct MC shows the student's pick, read-only", async () => {
    await go(page, "CALC1_D04");
    const s = await qstate(page);
    assert.deepEqual(s.right, ["a"]); assert.ok(s.finished); assert.equal(s.live, 0); assert.equal(s.fb.trim(), "", "no verdict words");
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/done-open-correct-390.png` }); }
  });

  await step("upload: reopened out-of-tries MC never marks the right choice", async () => {
    await go(page, "CALC1_D07");
    const s = await qstate(page);
    assert.deepEqual(s.right, [], "no right choice revealed"); assert.deepEqual(s.wrong.sort(), ["a", "c"]);
    assert.ok(s.finished); assert.equal(s.live, 0); assert.doesNotMatch(s.fb, /Out of tries|comes back around/);   // T17b-1 / Q13
    assert.equal(await page.isVisible("#q .nx"), await page.isVisible("#qnav"), "a reopened closed question shows Next in its Check slot (list on)");
    const html = await page.innerHTML("#q");
    assert.doesNotMatch(html, /\bright\b/, "no .right anywhere");
    if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/done-open-out-390.png` });
      await page.setViewportSize({ width: 1920, height: 1080 }); await settled(page);
      await page.screenshot({ path: `${SHOTS}/done-open-out-1920.png` });
      await page.setViewportSize({ width: 390, height: 844 });
    }
  });

  await step("upload: 2-choice 1-try reopen is out, hint for the student's own wrong pick", async () => {
    await go(page, "CALC1_D05");
    const s = await qstate(page);
    assert.deepEqual(s.wrong, ["f"]); assert.deepEqual(s.right, []); assert.ok(s.finished);
    assert.match(s.fb, /HINT-D05/);
  });

  await step("upload: one try left reopens live, old hint shown, grading continues", async () => {
    await go(page, "CALC1_D02");
    const s = await qstate(page);
    assert.equal(s.finished, false); assert.ok(s.live > 0, "can still answer");
    assert.equal(s.mark, "i-x"); assert.doesNotMatch(s.fb, /comes back around/); assert.match(s.fb, /HINT-D02/);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/done-open-tryleft-390.png` });
    await typed(page, "9");
    assert.equal((await qstate(page)).mark, "i-lock", "the try before the reload counted");
    await openList(page);
    const r = await rows(page);
    assert.equal(r[1].x, 2); assert.equal(r[1].gone, true);
  });

  await step("upload: the same file uploaded again keeps its state; an edited problem starts fresh", async () => {
    const edited = structuredClone(BANK); edited.problems[2].answer = "40";
    await page.goto(BASE + "/");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
    await fc.setFiles({ name: "done.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(edited)) });
    await page.waitForFunction(() => /^CALC1_D0\d$/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });   // the upload landed and opened its first problem
    await go(page, "CALC1_D04"); assert.ok((await qstate(page)).finished, "unchanged problem keeps its tick");
    await go(page, "CALC1_D03"); assert.equal((await qstate(page)).finished, false, "edited problem is fresh");
  });
  await ctx.close();

  await step("upload: left while the record is read = nothing graded, nothing counted (TQ-FA5B0F)", async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), a = await c.newPage();
    await upload(a); await go(a, "CALC1_D03");
    await a.evaluate(() => { const o = window.stemOffline, real = o.doneFresh, gate = new Promise(r => { window.__let = r; });
      o.doneFresh = async code => { o.doneFresh = real; await gate; return real(code); }; });   // hold the one read
    await a.fill("#ans", "4"); await a.click("#ansGo");
    await a.evaluate(() => { location.hash = "CALC1_D01"; }); await opened(a, "CALC1_D01");
    await a.evaluate(() => window.__let());
    await a.evaluate(() => { location.hash = "CALC1_D03"; }); await opened(a, "CALC1_D03");
    await typed(a, "4");
    assert.equal((await qstate(a)).mark, "i-ok");
    await c.close();
  });

  await step("upload: two tabs share one count of tries (TQ-FA5B0F)", async () => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), a = await c.newPage();
    await upload(a); await go(a, "CALC1_D03");
    const b = await c.newPage(); await go(b, "CALC1_D03");   // open before the first try
    await typed(a, "1"); await typed(b, "2");
    assert.equal((await qstate(b)).mark, "i-lock", "the second try over both tabs is the last");
    await typed(a, "4");   // the right answer, from the tab that saw one try only
    const s = await qstate(a); assert.equal(s.mark, "i-lock", "refused"); assert.ok(s.finished);
    assert.equal(await a.evaluate(() => window.stemOffline.doneGet("CALC1_D03").done), "out");
    const shows = (p, want) => p.waitForFunction(w => window.__drill.state.tries.map(t => t.a + ":" + t.v).join() === w, want, { timeout: 4000 });
    await shows(a, "1:wrong,2:wrong");   // the refused tab repaints from the record: both tabs' tries
    await a.evaluate(() => new Promise(r => { const t0 = performance.now(); (function f() { performance.now() - t0 < 300 ? requestAnimationFrame(f) : r(); })(); }));
    assert.match(await a.evaluate(() => document.querySelector("#preview .ansl")?.textContent || ""), /4/, "out of tries: the answer is shown and stays");
    await go(a, "CALC1_D01"); await go(b, "CALC1_D01"); await typed(a, "2"); await typed(b, "9");
    await shows(b, "2:correct");
    assert.equal((await qstate(b)).mark, "i-ok", "solved in the other tab: the tick, not the lock");
    await c.close();
  });

  /* ---------------- server mode ---------------- */
  const sctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const sp = await sctx.newPage();
  const sstate = async (ctxx, code) => (await ctxx.request.get(`${BASE}/state/${code}`)).json();

  await step("server: one wrong MC try survives a reload (struck, hint, one try left)", async () => {
    await go(sp, "CALC1_X2P"); await pick(sp, "a");
    await sp.reload(); await opened(sp, "CALC1_X2P");
    const s = await qstate(sp);
    assert.deepEqual(s.wrong, ["a"]); assert.equal(s.finished, false); assert.doesNotMatch(s.fb, /comes back around/);
  });

  await step("server: out of tries, then a server restart: still locked (tries.json)", async () => {
    await pick(sp, "c");
    assert.ok(existsSync(TRIES), "tries.json written");
    await restart();
    const st = await sstate(sctx, "CALC1_X2P");
    assert.equal(st.wrong, 2);
    await sp.reload(); await opened(sp, "CALC1_X2P");
    const s = await qstate(sp);
    assert.ok(s.finished); assert.doesNotMatch(s.fb, /Out of tries|comes back around/);
    await sp.waitForSelector("#q .opt.reveal", { timeout: 6000 });   // T19: sugar, out of tries: /state hands the answer back after a reload
    assert.deepEqual((await qstate(sp)).right, ["b"]);
    await settled(sp, "#q");
    assert.ok((await qstate(sp)).finished, "still locked after /state");
  });

  await step("server multi: a wrong part survives a restart; the other part stays open", async () => {
    await go(sp, "CSCI26_M5V");
    await sp.fill('#q .part[data-i="0"] .ans', "17"); await sp.press('#q .part[data-i="0"] .ans', "Enter"); await sp.waitForSelector('#q .part[data-i="0"] .ff.bad', { timeout: 5000 });
    const before = await sp.$eval('#q .part[data-i="0"] .phint', e => e.textContent);
    await restart();
    await sp.reload(); await opened(sp, "CSCI26_M5V"); await settled(sp, "#q .part");
    const st = await sstate(sctx, "CSCI26_M5V");
    assert.ok(Array.isArray(st.parts)); assert.equal(st.parts[0].wrong, 1); assert.match(before, /overlap twice/);
    const hint = await sp.$eval('#q .part[data-i="0"] .phint', e => e.textContent);
    assert.equal(hint, before, "same feedback after reload");
    assert.equal(await sp.$eval('#q .part[data-i="1"] .ans', e => e.disabled), false);
  });

  await step("server: correct answer reopens read-only after a reload", async () => {
    await go(sp, "CALC1_T6B"); await typed(sp, "12");
    await sp.reload(); await opened(sp, "CALC1_T6B");
    const s = await qstate(sp);
    assert.ok(s.finished); assert.equal(s.ans, "12"); assert.equal(s.mark, "i-ok");
  });

  await step("server further than the cache (same cookie, empty cache): server wins", async () => {
    const other = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await other.addCookies(await sctx.cookies());
    const op = await other.newPage();
    await go(op, "CALC1_X2P");
    await op.waitForFunction(() => window.__drill.state.finished, null, { timeout: 9000 });
    const s = await qstate(op);
    assert.doesNotMatch(s.fb, /Out of tries|comes back around/);
    await op.waitForSelector("#q .opt.reveal", { timeout: 6000 });   // T19: the server (sugar) hands the answer back with the lockout state
    assert.deepEqual((await qstate(op)).right, ["b"]);
    await other.close();
  });

  await step("server: Tony deletes the entry in tries.json -> newer gen -> page drops its cache", async () => {
    await stop();
    const data = JSON.parse(readFileSync(TRIES, "utf8"));
    const hash = Object.keys(data.hashes).find(k => Object.prototype.hasOwnProperty.call(data.hashes[k], "CALC1_X2P"));
    assert.ok(hash, "a tries hash holds CALC1_X2P");
    delete data.hashes[hash].CALC1_X2P;
    writeFileSync(TRIES, JSON.stringify(data));
    await start();
    await go(sp, "CALC1_X2P");
    await sp.waitForFunction(() => !window.__drill.state.finished, null, { timeout: 9000 });
    const s = await qstate(sp);
    assert.deepEqual(s.wrong, []); assert.ok(s.live > 0); assert.equal(s.fb.trim(), "");
  });

  await step("server: tries.json lost -> the cache stays locked (not a reset)", async () => {
    await go(sp, "CALC1_A9R"); await typed(sp, "1"); await typed(sp, "2");
    await stop(); rmSync(TRIES, { force: true }); await start();
    await go(sp, "CALC1_A9R");
    await sp.waitForLoadState("networkidle");   // the lost tries.json's /state round trip is over, and the cache still holds the lock
    const s = await qstate(sp);
    assert.ok(s.finished, "stays read-only"); assert.equal(s.mark, "i-lock");
  });

  await step("server: unreachable -> cache still shows the done state", async () => {
    await sp.route("**/state/**", r => r.abort());
    await go(sp, "CALC1_T6B");
    const s = await qstate(sp);
    assert.ok(s.finished); assert.equal(s.mark, "i-ok");
    await sp.unrouteAll({ behavior: "ignoreErrors" });
  });
  await sctx.close();

  /* ---------------- two tabs on one question (TQ-F119B7) ---------------- */
  const tab = async (c, code, init) => { const p = await c.newPage(); if (init) await p.addInitScript(init, code); await go(p, code); return p; };
  const fresh = () => browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const answers = p => p.evaluate(() => window.__drill.state.tries.map(t => t.a));
  const send = async (p, v) => { await p.fill("#ans", v); await p.click("#ansGo"); };
  const again = async (p, code) => { await p.reload(); await opened(p, code); await p.waitForLoadState("networkidle"); };

  await step("two tabs: the tab that saves last keeps the other tab's try", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B"), b = await tab(c, "CALC1_T6B");
    await typed(a, "1"); await typed(b, "2");
    await again(a, "CALC1_T6B");
    assert.deepEqual(await answers(a), ["1", "2"]);
    await c.close();
  });

  await step("two tabs: a refused try in the other tab does not erase the right one", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B"), b = await tab(c, "CALC1_T6B");
    await typed(a, "12"); await send(b, "7");
    await b.waitForFunction(() => window.__drill.state.finished && window.__drill.state.tries.map(t => t.a).join() === "12", null, { timeout: 6000 });
    await again(a, "CALC1_T6B");
    assert.deepEqual(await answers(a), ["12"]);
    await c.close();
  });

  await step("two tabs: after a hand reset a stale tab does not bring the old try back", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B"); await typed(a, "1");
    const b = await tab(c, "CALC1_T6B", code => { try { sessionStorage.setItem("stem-wait", JSON.stringify({ code, until: 1, t0: 0 })); } catch { /* about:blank */ } });   // no 10 s wait in this tab
    await stop();
    const data = JSON.parse(readFileSync(TRIES, "utf8"));   // the one browser with exactly the try "1" so far
    const hash = Object.keys(data.hashes).find(k => /"wrong":\s*\[1(\.0)?\]/.test(data.hashes[k].CALC1_T6B || ""));
    assert.ok(hash, "this browser's tries hash holds CALC1_T6B");
    delete data.hashes[hash].CALC1_T6B;
    writeFileSync(TRIES, JSON.stringify(data));
    await start();
    await send(b, "3");
    await b.waitForFunction(() => window.__drill.state.tries.some(t => t.a === "3" && t.v === "wrong"), null, { timeout: 6000 });
    await again(a, "CALC1_T6B");
    assert.deepEqual(await answers(a), ["3"]);
    await c.close();
  });

  await step("storage blocked: one tab grades and keeps its tries for the page's life", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B", () => Object.defineProperty(window, "indexedDB", { value: undefined }));
    await typed(a, "1"); await typed(a, "2");
    assert.deepEqual(await answers(a), ["1", "2"]);
    assert.equal(await a.evaluate(() => window.stemOffline.doneGet("CALC1_T6B").x), 2);
    await c.close();
  });

  /* the server grades, the page reloads before the reply: the used try still shows (the "sent" marker) */
  const cut = async (p, v) => {
    let hit; const graded = new Promise(r => { hit = r; });
    await p.route("**/check", async r => { await r.fetch(); hit(); });   // never answered
    await send(p, v); await graded;
    await again(p, "CALC1_T6B");
    await p.unrouteAll({ behavior: "ignoreErrors" });
  };
  const sent = p => p.evaluate(() => sessionStorage.getItem("sent"));

  await step("reload while grading: the used try is back on the page (one try = one card), wrong or right", async () => {
    for (const [v, want] of [["1", "wrong"], ["12", "correct"]]) {
      const c = await fresh(), a = await tab(c, "CALC1_T6B");
      await cut(a, v);
      assert.deepEqual(await a.evaluate(() => window.__drill.state.tries.map(t => [t.a, t.v])), [[v, want]]);
      assert.equal(await sent(a), null, "marker used up");
      await c.close();
    }
  });

  await step("the marker goes on a reply or a network error, and stays with its own question", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B");
    await a.route("**/check", r => r.abort());
    await send(a, "1"); await a.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 6000 });
    await a.waitForFunction(() => sessionStorage.getItem("sent") === null, null, { timeout: 4000 }); await a.unrouteAll({ behavior: "ignoreErrors" });
    await again(a, "CALC1_T6B"); await typed(a, "1");
    assert.equal(await sent(a), null, "reply");
    const other = JSON.stringify({ code: "CALC1_A9R", part: 0, rec: { a: "9" }, x0: 0, t: 1 });
    await a.evaluate(m => sessionStorage.setItem("sent", m), other);
    await again(a, "CALC1_T6B");
    assert.deepEqual(await answers(a), ["1"]); assert.equal(await sent(a), other);
    await c.close();
  });

  await step("pick all cut by a reload, the same ticks checked again: still one card, the row struck as usual", async () => {
    const c = await fresh(), a = await tab(c, "CSCI26_A7K");
    for (const id of ["a", "b"]) await a.click(`#q .opt[data-id="${id}"]`);
    let hit; const done = new Promise(r => { hit = r; });
    await a.route("**/check", async r => { await r.fetch(); hit(); });
    await a.click("#mcGo"); await done;
    await a.evaluate(() => sessionStorage.setItem("stem-wait", JSON.stringify({ code: "CSCI26_A7K", until: 1, t0: 0 })));   // no 10 s second-try wait
    await again(a, "CSCI26_A7K"); await a.unrouteAll({ behavior: "ignoreErrors" });
    await a.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 6000 });
    if (SHOTS) await a.screenshot({ path: `${SHOTS}/pall-cut.png` });
    const reply = a.waitForResponse("**/check");
    await a.click("#mcGo"); await reply; await a.waitForFunction(() => !!window.__drill.state.tries[0]?.s, null, { timeout: 6000 }).catch(() => {});
    if (SHOTS) { await settled(a, "#q"); await a.screenshot({ path: `${SHOTS}/pall-again.png` }); }
    const look = () => a.evaluate(() => ({ n: window.__drill.state.tries.length, hints: window.__drill.state.hints.length, struck: window.__drill.state.tries[0].s,
      off: [...document.querySelectorAll("#q .opt:disabled")].map(o => o.dataset.id) }));
    const want = { n: 1, hints: 1, struck: "b", off: ["b"] };
    assert.deepEqual(await look(), want);
    await again(a, "CSCI26_A7K");
    assert.deepEqual(await look(), want, "after a reload");
    await c.close();
  });

  await step("a tab duplicated while grading: one try, one card in both", async () => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B");
    let hit, release; const got = new Promise(r => { hit = r; }), held = new Promise(r => { release = r; });
    await a.route("**/check", async r => { const res = await r.fetch(); hit(); await held; await r.fulfill({ response: res }); });
    await send(a, "1"); await got;
    const [b] = await Promise.all([c.waitForEvent("page"), a.evaluate(() => { window.open(location.href); })]);   // sessionStorage is copied
    await opened(b, "CALC1_T6B"); await b.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 6000 });
    release(); await a.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 6000 }); await a.unrouteAll({ behavior: "ignoreErrors" });
    for (const p of [a, b]) { await again(p, "CALC1_T6B"); assert.deepEqual(await answers(p), ["1"]); }
    await c.close();
  });

  /* donePut from two pages of one browser: B's Map never saw A's write */
  const unit = (x, done = "open") => ({ x, done, gen: 1, hint: null });
  const rec = (x, done, tries = [], hints = [], more = {}) => ({ v: 2, units: [unit(x, done)], x, done, tries, hints, ...more });
  const tr = (t, a, more = {}) => ({ t, a, v: "wrong", ...more });
  const both = async rows => {
    const c = await fresh(), a = await tab(c, "CALC1_T6B"), b = await tab(c, "CALC1_T6B");
    const put = (p, code, r) => p.evaluate(([code, r]) => window.stemOffline.donePut(code, r), [code, r]);
    for (const [i, [name, first, second, get, want]] of rows.entries()) {
      await put(a, `CALC1_Z${i}`, first);
      assert.deepEqual(get(await put(b, `CALC1_Z${i}`, second)), want, name);
    }
    await c.close();
  };

  await step("the merge table: larger x, the further done, both hints, the higher round whole", () => both([
    ["larger x wins", rec(2, "open"), rec(1, "open"), r => [r.x, r.units[0].x], [2, 2]],
    ["correct before open", rec(0, "correct"), rec(1, "open"), r => [r.done, r.units[0].done], ["correct", "correct"]],
    ["out before open", rec(2, "out"), rec(1, "open"), r => r.done, "out"],
    ["hints of both", rec(1, "open", [tr(1, "p")], [{ t: 1, n: 1 }]), rec(1, "open", [tr(2, "q")], [{ t: 2, n: 1 }]), r => r.hints.map(h => [h.t, h.n]), [[1, 1], [2, 2]]],
    ["both infinities stay two", { ...rec(1, "open"), units: [{ ...unit(1), sigs: [Infinity] }] }, { ...rec(1, "open"), units: [{ ...unit(1), sigs: [-Infinity] }] }, r => r.units[0].sigs.length, 2],
    ["higher round whole", rec(1, "open", [tr(1, "p")], [], { round: 2 }), rec(2, "out", [tr(2, "q")]), r => [r.round, r.x, r.tries.map(t => t.a)], [2, 1, ["p"]]]]));

  await step("the same try written again keeps what only one copy has", () => both([
    ["struck and kept survive a bare write", rec(1, "open", [tr(5, "p", { c: ["a"], s: "a", k: ["b"], w: "c" })]), rec(1, "open", [tr(5, "p", { c: ["a"] })]),
      r => [r.tries.length, r.tries[0].s, r.tries[0].k, r.tries[0].w], [1, "a", ["b"], "c"]]]));
} finally {
  await browser.close();
  await stop();
}
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
