// W2 (Nov 5): Cluck's sheet reads as a history of the student's picks. Each answer turn starts with a status line ("chose 1.80 J ✓",
// the choice's VALUE, never its letter); once a later turn exists, an earlier WRONG reply folds under its line (the line toggles it);
// the latest reply and every right one stay open. Also: the busy ring's rim follows the field's radius (--ask-r) at 390 and 1280.
// Own serve.py + a stub OpenRouter (as cluck-more.pw.mjs).   node tests/cluck-history.pw.mjs <port> [shots dir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not on time
import { skipRetryWait } from "./lib/clock.mjs";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8878", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "chist-")), banks = join(tmp, "banks"), SHOTS = process.argv[3] || tmp;
mkdirSync(banks); mkdirSync(SHOTS, { recursive: true });
const VALUES = ["1.20 J", "1.80 J", "2.40 J", "3.60 J"];
const PROBS = [{ code: "CALC1_CHIST1", title: "History", type: "mc", shuffle: false, body: [{ type: "text", md: "A force does work on a block. How much work? Pick one." }], correct: "b",
  choices: VALUES.map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: "History", key: "Tick: b", slip: { c: "Three is not two." } } }];
const LONGC = "for (int i = 0; i < n; i++) { total += fib(i) * 2; } return total;";   // 63 chars of code
PROBS.push({ code: "CALC1_CHIST2", title: "Long", type: "mc", shuffle: false, body: [{ type: "text", md: "Which line? Pick one." }], correct: "a",
  choices: [{ id: "a", md: "return 1;" }, { id: "b", md: LONGC }, { id: "c", md: "x" }, { id: "d", md: "y" }], saccharine: { title: "Long", key: "Tick: a", slip: { b: "No loop." } } });
PROBS.push({ code: "CALC1_CHIST3", title: "Grid", type: "mc", pick: "all", grid: true, shuffle: false, body: [{ type: "text", md: "Tick every true option." }], correct: ["a"],
  choices: [{ id: "a", md: "Good base" }, { id: "b", md: "Good step" }], saccharine: { title: "Grid", key: "Tick: a", slip: { b: "The step is not good." } } });
PROBS.push({ ...PROBS[0], code: "CALC1_CHIST4", title: "Starter", starter: "why a zebra at all?" });
PROBS.push({ ...PROBS[0], code: "CALC1_CHIST5", title: "Three tries", tries: 3 });
const WORDS = ["ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO", "FOXTROT"];   // TQ-BD99C4: one word per /explain call names its reply
let explained = 0;
writeFileSync(join(banks, "BANK_CHIST.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  let jb = null; try { jb = JSON.parse(body); } catch { /* empty/non-JSON (e.g. GET /auth/key from serve.py's /health): not a chat call */ }
  if (req.url.includes("/auth/key")) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ data: { limit: 100, usage: 0, limit_remaining: 100, is_free_tier: false } })); return; }
  if (!jb?.stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const tick = (/Tick: ([a-d])/.exec(body) || [, "b"])[1];                // the stub's reply names the item's own key letter (the server's leak gate checks it)
  const parts = [`POOF! A reply with some words in it, ${WORDS[explained++ % WORDS.length]}.\n`, `Tick: ${tick}. Egg-cellent.`]; let i = 0;
  if (globalThis.oneLine && explained === 1) return res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[0].trim() + " Then the energy keeps growing and " } }] })}\n\n`);   // held inside its first line
  const t = setInterval(() => {
    if (i < parts.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[i++] } }] })}\n\n`);
    else { res.end("data: [DONE]\n\n"); clearInterval(t); }
  }, 60);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* v7: the Ask Cluck button is the one way to Cluck's steps for the right answer (cluck.js clEnter -> clCompare) */
const seeSteps = page => page.click("#cluckBtn", { timeout: 6000 });
const pick = async (page, id, old = false) => {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click(`.opt[data-id="${id}"]`); await page.click(old ? `.ch[data-id="${id}"] .send` : "#mcGo");   // the old look sends by the row arrow
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 });
};
async function flow(vp, compare = true, old = false) {
  const phone = vp.width < 500;
  const look = old ? { ui: "off" } : {};
  const ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block", ...look });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = [];
  page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/?vc=0#BANK_CHIST");   // the fold of an old wrong turn is the card-off flow; card on, it never folds (verdict-card.pw.mjs)
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await pick(page, "c", old);                                             // wrong: 2.40 J
  await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });
  await pick(page, "b", old);                                             // right: 1.80 J
  if (!compare) { await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .ask"), null, { timeout: 8000 }); await settled(page, "#cluck"); return page; }   // the wide window's column, open from the miss
  if (old) { await page.waitForSelector(".cue-ok", { timeout: 5000 }); await page.click(".cue-ok"); }   // See Cluck's steps
  else await seeSteps(page);                                              // the right reply comes under the miss
  await page.waitForFunction(() => document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-st").length === 2, null, { timeout: 5000 });
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-cmp .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 8000 });
  await settled(page, "#cluck");
  return page;
}
for (const [tag, vp] of [["390", { width: 390, height: 844 }], ["1280", { width: 1280, height: 800 }]]) {
  await step(`${tag}: wrong then right: "chose 2.40 J ✗" folds its reply, "chose 1.80 J ✓" stays open, no letter in either line`, async () => {
    // OLD LOOK until TQ-715051 is cured: red on v7 (1280 has no way to steps); its cure PR puts this back on v7
    const page = await flow(vp, true, tag === "1280");
    const info = await page.evaluate(() => {
      const sts = [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-st")];
      const vis = e => !!e && e.checkVisibility();
      return { texts: sts.map(s => s.textContent.trim()), first: vis(document.querySelector("#cluck #clTabEP > .msg")), cmp: vis(document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-cmp")),
        btn: sts.map(s => s.querySelector("button")?.getAttribute("aria-expanded") ?? null) };
    });
    assert.deepEqual(info.texts, ["▸ chose 2.40 J ✗", "chose 1.80 J ✓"], JSON.stringify(info));
    assert.equal(info.first, false, "the miss's reply is collapsed");
    assert.equal(info.cmp, true, "the right reply is visible");
    assert.deepEqual(info.btn, ["false", null], "the miss line is the toggle, the right one is plain");
    assert.ok(info.texts.every(t => !/\b[a-d]\b/i.test(t.replace(/[▸▾]/g, ""))), "no choice letter in a status line");
    await page.click("#cluck .cl-bd:not(.ag-clone) .cl-st button");                              // open the miss again: it reads as history
    assert.equal(await page.evaluate(() => document.querySelector("#cluck #clTabEP > .msg").checkVisibility()), true);
    assert.equal(await page.evaluate(() => document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-st button").getAttribute("aria-expanded")), "true");
    assert.deepEqual(page.errs, []);
    await page.context().close();
  });
  await step(`${tag}: the busy ring follows the field's radius`, async () => {
    const page = await flow(vp, vp.width < 500);
    await page.evaluate(() => setInterval(() => document.querySelector("#cluck").classList.add("wbusy"), 16));   // clAsk() may clear it: keep it on
    const r = await page.evaluate(() => { const a = document.querySelector("#cluck .ask"), c = getComputedStyle(a); return { v: c.getPropertyValue("--ask-r").trim(), r: c.borderBottomLeftRadius + "/" + c.borderTopLeftRadius }; });
    assert.ok(r.v !== "", "--ask-r is set on the field: " + JSON.stringify(r));
    await page.waitForSelector("#cluck.wbusy", { timeout: 5000 });
    await settled(page, "#cluck");
    await page.screenshot({ path: join(SHOTS, `w2-ring-${tag}.png`), clip: { x: 0, y: vp.height - 130, width: vp.width, height: 130 } });
    await page.context().close();
  });
}
/* status line edge cases (BANK_CER-shaped fixtures): long code choice, pick-all joins, empty selection, no line for a proof */
async function openAt(vp, code) {
  const phone = vp.width < 500;
  const ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE + "/?vc=0#BANK_CHIST");   // the fold of an old wrong turn is the card-off flow; card on, it never folds (verdict-card.pw.mjs)
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await page.evaluate(c => { location.hash = "#" + c; }, code);
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !!document.querySelector("#q .opt"), code, { timeout: 8000 });
  await settled(page, "#q");
  return page;
}
async function sheetLine(page) {
  await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });   // the prefetch has finished (the line needs the try, not the reply)
  await page.evaluate(() => window.stemIdleTap());
  await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-st"), null, { timeout: 5000 });
  return page.evaluate(() => { const st = document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-st"), b = st.querySelector(".cl-st-b"), r = b.getBoundingClientRect(), cs = getComputedStyle(b);
    return { text: st.textContent.trim(), title: b.title, h: r.height, lh: parseFloat(cs.lineHeight) || 17, right: r.right, vw: innerWidth, cut: b.scrollWidth > b.clientWidth + 1 }; });
}
for (const [tag, vp] of [["390", { width: 390, height: 844 }]]) {
  await step(`${tag}: a long code choice is cut near 28 chars with an ellipsis, the full text in the title, the mark stays visible on one line`, async () => {
    const page = await openAt(vp, "CALC1_CHIST2");
    await pick(page, "b");
    const g = await sheetLine(page);
    assert.match(g.text, /^chose .{1,29}… ✗$/u, g.text);
    assert.equal(g.title, `chose ${LONGC} ✗`);
    assert.ok(g.h < g.lh * 1.6, "one line: " + JSON.stringify(g)); assert.ok(g.right <= g.vw - 8 && !g.cut, "the mark is inside the screen: " + JSON.stringify(g));
    await page.context().close();
  });
  await step(`${tag}: pick-all joins with ", " (cut the same way); an empty selection reads "chose none"`, async () => {
    let page = await openAt(vp, "CALC1_CHIST3");
    await page.click('.opt[data-id="a"]'); await page.click('.opt[data-id="b"]'); await page.click("#mcGo");
    await page.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 5000 });
    let g = await sheetLine(page);
    assert.equal(g.text, "chose Good base, Good step ✗");
    await page.context().close();
    page = await openAt(vp, "CALC1_CHIST3");                               // Check is disabled with nothing ticked here, so the label is asked directly
    const none = await page.evaluate(() => ({ w: window.__clTry({ v: "wrong", c: [] }), r: window.__clTry({ v: "correct", c: [] }) }));
    assert.equal(none.w.label, "chose none"); assert.equal(none.r.label, "chose none"); assert.equal(none.r.v, "correct");
    await page.context().close();
  });
  await step(`${tag}: a proof gets no status line`, async () => {
    const page = await openAt(vp, "CALC1_CHIST1");
    const r = await page.evaluate(() => { const p = window.__drill.state.prob, ty = p.type; const ok = window.__clTry({ v: "wrong", c: "a" }); p.type = "proof"; const pr = window.__clTry({ v: "wrong", a: "Base case: ..." }); p.type = ty; return { ok, pr }; });
    assert.ok(r.ok && /^chose /.test(r.ok.label), JSON.stringify(r)); assert.equal(r.pr, null);
    await page.context().close();
  });
  /* TQ-E528ED + TQ-5F5478/TQ-F8F442: an unsent ask is a per-question draft; the finished thread (miss, Compare, follow-up) survives a reload */
  await step(`${tag}: draft + thread survive a reload; sending clears the draft`, async () => {
    const page = await flow(vp);
    const api = []; page.on("request", r => { if (/\/(explain|chat)(\?|$)/.test(r.url())) api.push(r.url()); });   // TQ-5F5478: the reloads below must make no new /explain or /chat calls
    await page.waitForSelector("#cluck .ask textarea:not(:disabled)", { timeout: 8000 });
    await page.fill("#cluck .ask textarea", "why does friction cancel out?");
    await page.waitForFunction(() => /why does friction/.test(localStorage.getItem("stem-cluck-draft") || ""), null, { timeout: 5000 });
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await seeSteps(page);
    await page.waitForFunction(() => window.stemCluckOpen() && document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-st").length === 2 && /Egg-cellent/.test(document.querySelector("#cluck .cl-bd:not(.ag-clone) .cl-cmp .wtext")?.textContent || ""), null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector("#cluck .ask textarea")?.value === "why does friction cancel out?", null, { timeout: 8000 });
    await page.click("#cluck .ask .send");
    await page.waitForFunction(() => !/why does friction/.test(localStorage.getItem("stem-cluck-draft") || ""), null, { timeout: 5000 });
    await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .msg.me")].some(m => /why does friction/.test(m.textContent)), null, { timeout: 8000 });
    await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .wreply")].filter(m => /Egg-cellent/.test(m.textContent)).length >= 2, null, { timeout: 15000 });
    await page.waitForFunction(() => /why does friction cancel out\?/.test(localStorage.getItem("stem-cluck-thread") || "") && /Egg-cellent/.test(localStorage.getItem("stem-cluck-thread") || ""), null, { timeout: 8000 });   // the finished turn is in the one thread store (typed DOM text can show a frame before clThreadSave lands; a reload before it loses the turn by design)
    const apiBeforeReload = api.length;
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await seeSteps(page);
    await page.waitForFunction(() => window.stemCluckOpen() && [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .msg.me")].some(m => /why does friction/.test(m.textContent)) && [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .wreply")].filter(m => /Egg-cellent/.test(m.textContent)).length >= 2 && /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && document.querySelector("#cluck .ask textarea"), null, { timeout: 10000 });   // phone: clTab/clThreadPaint are deferred past the first frame (T1) — stemCluckOpen() alone is true before any of it paints
    const back = await page.evaluate(() => ({
      me: [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .msg.me")].map(m => m.textContent.trim()),
      replies: [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .cl-thread .wreply")].filter(m => /Egg-cellent/.test(m.textContent)).length,
      draft: document.querySelector("#cluck .ask textarea")?.value ?? null,
      box: /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || ""),
    }));
    assert.deepEqual(back.me.map(t => t.replace(/^You:\s*/, "")), ["why does friction cancel out?"], "the follow-up bubble is back: " + JSON.stringify(back));
    assert.equal(back.replies, 2, "Compare + follow-up replies are back: " + JSON.stringify(back));
    assert.equal(back.draft, "", "the sent draft stayed cleared: " + JSON.stringify(back));
    assert.ok(back.box, "the box reply is back: " + JSON.stringify(back));
    assert.equal(api.length, apiBeforeReload, "no new /explain or /chat after the reload: " + JSON.stringify(api));
    assert.deepEqual(page.errs, []);
    await page.context().close();
  });
}
/* TQ-0703A8, a sent question never vanishes without an answer. /chat is faked in the page: __mode "ok" answers, "mid" sends a first half and holds,
   "first" holds before any word, "fail" is a 500; __release() ends a held one; __chats counts the calls. Every check reads the screen */
const fakeChat = () => {
  window.__mode = "ok"; window.__chats = 0; const f0 = window.fetch;
  window.fetch = (u, o) => {
    if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
    if (window.__mode === "real") return f0(u, o);
    window.__chats++; const mode = window.__mode, enc = new TextEncoder();
    if (mode === "fail") return Promise.resolve(new Response("", { status: 500 }));
    return new Promise((res, rej) => {
      let ctl; o.signal?.addEventListener("abort", () => { const e = new DOMException("aborted", "AbortError"); rej(e); try { ctl.error(e); } catch { /* closed */ } });
      const body = new ReadableStream({ start(c) { ctl = c; const put = t => c.enqueue(enc.encode(t));
        if (mode === "ok") { put("ZEBRA whole answer."); c.close(); return; }
        if (mode === "mid") put("ZEBRA half ");
        window.__release = () => { put(mode === "mid" ? "answer." : "ZEBRA whole answer."); c.close(); }; } });
      res(new Response(body, { status: 200, headers: { "content-type": "text/plain" } }));
    });
  };
};
const Q = "why is it zebra?", LIVE = "#cluck .ask textarea";
const screen = page => page.evaluate(() => {
  const all = s => [...document.querySelectorAll(s)].filter(e => !e.closest(".g-copy") && e.getBoundingClientRect().height > 1);
  return { me: all("#cluck .cl-thread .msg.me .md").map(e => e.textContent.trim()), a: all("#cluck .cl-thread .wtext.wreply").map(e => e.textContent.trim()), field: document.querySelector("#cluck .ask textarea")?.value ?? null };
});
const openCluck = async page => {
  if (!(await page.evaluate(() => !!window.stemCluckOpen?.()))) await page.evaluate(() => { const b = document.getElementById("cluckBtn"); if (b?.getClientRects().length) b.click(); else window.stemCluckAsk.enter(); });
  await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .ask textarea, #cluck .cl-fi .done-row"), null, { timeout: 8000 });
};
const onQ = (page, code) => page.waitForFunction(c => !document.getElementById("splash") && window.__drill?.state?.code === c && !!document.querySelector("#q .opt"), code, { timeout: 15000 });
async function fresh(vp) {
  const phone = vp.width < 500, ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.addInitScript(fakeChat); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/?ui=v7#CALC1_CHIST1"); await onQ(page, "CALC1_CHIST1");
  return page;
}
async function miss(page, id = "c") {                                              // a phone student closes the sheet to reach the choices
  if (page.viewportSize().width < 500 && await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
  await skipRetryWait(page);
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo");
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 }); await openCluck(page);
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck #clTabEP > .msg .wtext")?.textContent || ""), null, { timeout: 10000 });
}
async function send(page, mode, text = Q) {
  await page.evaluate(m => { window.__mode = m; delete window.__release; }, mode);
  await page.waitForSelector(LIVE + ":not(:disabled)", { timeout: 8000 });
  await page.fill(LIVE, text); if (mode === "enter") { await page.evaluate(() => { window.__mode = "ok"; }); await page.press(LIVE, "Enter"); } else await page.click("#cluck .ask .send");
  if (mode === "mid" || mode === "first") await page.waitForFunction(m => !!window.__release && (m === "first" || /ZEBRA half/.test(document.querySelector("#cluck .cl-thread")?.textContent || "")), mode, { timeout: 8000 });
}
const answered = page => page.waitForFunction(() => /ZEBRA.*answer\./.test(document.querySelector("#cluck .cl-thread")?.textContent || "") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 10000 });
const reload = async page => { await page.reload(); await onQ(page, "CALC1_CHIST1"); await openCluck(page); };
const away = async page => { for (const c of ["CALC1_CHIST2", "CALC1_CHIST1"]) { await page.evaluate(h => { location.hash = "#" + h; }, c); await onQ(page, c); } await openCluck(page); };
const fieldIs = (page, v) => page.waitForFunction(v => document.querySelector("#cluck .ask textarea")?.value === v, v, { timeout: 4000 }).catch(async () => assert.fail("field: want " + JSON.stringify(v) + ", screen " + JSON.stringify(await screen(page))));
/* the question stands in the field; one tap = one call, answered, on screen once */
async function oneTap(page) {
  await fieldIs(page, Q);
  const n = await page.evaluate(() => { window.__mode = "ok"; return window.__chats; });
  await page.click("#cluck .ask .send"); await answered(page);
  const s = await screen(page);
  assert.deepEqual([s.me, s.a, s.field], [[Q], ["ZEBRA whole answer."], ""], JSON.stringify(s));
  assert.equal(await page.evaluate(() => window.__chats), n + 1, "one /chat call for one tap");
}
async function lost(tag, name, vp, fn) {
  await step(`${tag}: ${name}`, async () => { const page = await fresh(vp); try { await fn(page); assert.deepEqual(page.errs, []); } finally { await page.context().close(); } });
}
for (const [tag, vp] of [["390", { width: 390, height: 844 }], ["1280", { width: 1280, height: 800 }]]) {
  await lost(tag, "(h) a typed question streams through a 2nd miss: once, ends, also after a reload", vp, async page => {
    await miss(page); await send(page, "mid"); await miss(page, "a");
    await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem("stem-cluck") || "{}")).length >= 2, null, { timeout: 15000 });   // sync only: a reload before the 2nd reply is cached shows no thread yet (today's restore rule)
    await page.evaluate(() => { try { window.__release(); } catch { /* aborted: the screen check says it */ } });
    await answered(page).catch(() => {});
    const once = async when => { const s = await screen(page); assert.deepEqual([s.me, s.a, s.field], [[Q], ["ZEBRA half answer."], ""], when + ": " + JSON.stringify(s)); };
    await once("live"); await reload(page); await page.waitForFunction(() => document.querySelector("#cluck .cl-thread .msg.me"), null, { timeout: 5000 }).catch(() => {}); await once("after reload");
  });
  await lost(tag, "(g) the 5th question is lost and sent again: the server's limit shows the wound-down line, once and for good", vp, async page => {
    await miss(page);
    const real = async text => { await page.evaluate(() => { window.__mode = "real"; }); await page.waitForSelector(LIVE + ":not(:disabled)", { timeout: 8000 }); await page.fill(LIVE, text); await page.click("#cluck .ask .send"); };
    for (let i = 1; i <= 4; i++) { await real("question " + i); await page.waitForFunction(i => document.querySelectorAll("#cluck .cl-thread .msg.me").length >= i && !document.getElementById("cluck").classList.contains("wbusy") && !document.querySelector("#cluck .wcaret"), i, { timeout: 15000 }); }
    let counted; const took = new Promise(r => { counted = r; });
    await page.route("**/chat", async route => { const res = await route.fetch(); counted(res.status()); });   // the server takes and counts it, the browser never gets a word
    await real(Q); assert.equal(await took, 200); await reload(page); await page.unroute("**/chat"); await fieldIs(page, Q);
    await real(Q);
    const down = when => page.waitForFunction(() => /wound down/.test(document.querySelector("#cluck .cl-fi .done-row")?.textContent || ""), null, { timeout: 8000 }).catch(async () => assert.fail(when + ": no wound-down line, screen " + JSON.stringify(await screen(page)) + " " + await page.evaluate(() => JSON.stringify([window.stemCluckOpen(), document.querySelector("#cluck .cl-fi")?.innerText]))));
    await down("after the tap"); await page.reload(); await onQ(page, "CALC1_CHIST1");
    if (vp.width < 500) await page.waitForSelector('#cluckBtn[aria-disabled="true"]', { timeout: 8000 });   // today's rule (clAvail): a spent question's sheet does not reopen on a phone
    else { await openCluck(page); await down("after a reload"); }
    assert.equal((await screen(page)).field, null, "no field, no draft coming back");
  });
  await lost(tag, "(a) no word yet, reload: the question is back in the field", vp, async page => {
    await miss(page); await send(page, "first"); await page.focus(LIVE); await page.evaluate(() => document.activeElement.blur());   // a tap elsewhere while waiting
    await reload(page); await oneTap(page);
  });
  await lost(tag, "(b) no word yet, next + previous: the question is back in the field", vp, async page => { await miss(page); await send(page, "first"); await away(page); await oneTap(page); });
  await lost(tag, "(b2) half an answer, next + previous: the question is back in the field", vp, async page => { await miss(page); await send(page, "mid"); await away(page); await oneTap(page); });
  for (const [mode, what] of [["mid", "mid-stream"], ["first", "before the first word"]]) {
    await lost(tag, `(c) starter chip ${what}, then the first miss: it goes on and stands once`, vp, async page => {
      await openCluck(page); await page.evaluate(m => { window.__mode = m; }, mode); await page.locator("#cluck .cl-starter").first().click();
      await page.waitForFunction(() => !!window.__release, null, { timeout: 8000 });
      await miss(page); await page.evaluate(() => { try { window.__release(); } catch { /* aborted: the screen check says it */ } });
      await answered(page).catch(() => {});
      const s = await screen(page);
      assert.deepEqual([s.me.length, s.a.length, /^ZEBRA.*answer\.$/.test(s.a[0] || ""), s.field], [1, 1, true, ""], JSON.stringify(s));
      assert.equal(await page.evaluate(() => window.__chats), 1, "one /chat call for one tap");
      await page.waitForFunction(() => !!document.querySelector("#cluck .ask textarea:not(:disabled)"), null, { timeout: 5000 });
    });
  }
  await lost(tag, "(d) the reply fails: the same words are back in the field", vp, async page => { await miss(page); await send(page, "fail"); await fieldIs(page, Q); const n = await page.evaluate(() => { window.__mode = "ok"; return window.__chats; }); await page.click("#cluck .ask .send"); await answered(page); const s = await screen(page); assert.deepEqual([s.me.at(-1), s.a.at(-1), s.field, await page.evaluate(() => window.__chats)], [Q, "ZEBRA whole answer.", "", n + 1], JSON.stringify(s)); });
  await lost(tag, "(d2) the reply fails after new text was typed: the new text stays", vp, async page => {
    await miss(page); await page.evaluate(() => { const f0 = window.fetch; window.fetch = (u, o) => /(^|\/)chat$/.test(String(u)) ? new Promise(r => { window.__release = () => r(new Response("", { status: 500 })); }) : f0(u, o); });
    await send(page, "first"); await page.fill(LIVE, "a new one"); await page.evaluate(() => window.__release());
    await page.waitForFunction(() => /didn't load/.test(document.querySelector("#cluck .cl-thread")?.textContent || "") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 8000 });
    await fieldIs(page, "a new one");
  });
  await lost(tag, "(e) answered, reload: the field is empty, the turn is there once", vp, async page => {
    await miss(page); await send(page, "ok"); await answered(page); await reload(page);
    await page.waitForFunction(() => document.querySelector("#cluck .cl-thread .msg.me"), null, { timeout: 8000 });
    const s = await screen(page);
    assert.deepEqual([s.me, s.a, s.field], [[Q], ["ZEBRA whole answer."], ""], JSON.stringify(s));
  });
  await lost(tag, "(e2) sent with Enter (the field keeps the focus), answered, reload: the field is empty", vp, async page => {
    await miss(page); await send(page, "enter"); await answered(page); await reload(page);
    await page.waitForFunction(() => document.querySelector("#cluck .cl-thread .msg.me"), null, { timeout: 8000 });
    const s = await screen(page);
    assert.deepEqual([s.me, s.a, s.field], [[Q], ["ZEBRA whole answer."], ""], JSON.stringify(s));
  });
  await lost(tag, "(f) new text typed while the answer comes: it stays, also after a reload", vp, async page => {
    await miss(page); await send(page, "mid"); await page.fill(LIVE, "a new one"); await page.evaluate(() => window.__release()); await answered(page);
    await fieldIs(page, "a new one"); await reload(page); await fieldIs(page, "a new one");
  });
  /* TQ-EEB69D: the field has other words (or the question came from a chip), and the sent question has no answer at the reload */
  const LOST = "Oops, didn't load. Ask again?", left = page => page.evaluate(() => document.querySelector("#cluck .cl-fi .left")?.textContent);
  const shows = async (page, me, a, field, when) => {
    await page.waitForFunction(n => document.querySelectorAll("#cluck .cl-thread .msg.me:not(.g-copy *)").length >= n, me.length, { timeout: 5000 }).catch(() => {});
    const s = await screen(page); assert.deepEqual([s.me, s.a, s.field], [me, a, field], when + ": " + JSON.stringify(s));
  };
  await lost(tag, "(i) new text typed before the first word, reload: the old question stands as a bubble, the field keeps the new text", vp, async page => {
    await miss(page); const n = await left(page); await send(page, "first"); await page.fill(LIVE, "a new one"); await reload(page);
    await shows(page, [Q], [LOST], "a new one", "after reload"); assert.equal(await left(page), n, "the reload changes no count");
    await page.fill(LIVE, ""); await reload(page); await shows(page, [Q], [LOST], "", "emptied field, reload: it stays empty");
    await send(page, "first", "second one"); await shows(page, ["second one"], [""], "", "the next question is sent: the old bubble goes");
    await page.evaluate(() => window.__release()); await answered(page); await reload(page); await shows(page, ["second one"], ["ZEBRA whole answer."], "", "answered, reload");
  });
  const chip = async page => { await openCluck(page); await page.evaluate(() => { window.__mode = "first"; delete window.__release; }); const b = page.locator("#cluck .cl-starter").first(), t = (await b.textContent()).trim(); await b.click(); await page.waitForFunction(() => !!window.__release, null, { timeout: 8000 }); return t; };
  await lost(tag, "(j) starter chip, first miss, reload before the first word: the question is back in the field", vp, async page => {
    const t = await chip(page); await miss(page); await reload(page); await fieldIs(page, t);
    await page.click("#cluck .ask .send"); await answered(page); await shows(page, [t], ["ZEBRA whole answer."], "", "one tap");
  });
  await lost(tag, "(j2) starter chip, first miss, new text, reload: the chip's question stands as a bubble", vp, async page => {
    const t = await chip(page); await miss(page); await page.fill(LIVE, "a new one"); await reload(page); await shows(page, [t], [LOST], "a new one", "after reload");
  });
  await lost(tag, "(j3) starter chip, reload before any try: the chip is back, the field is empty, no bubble", vp, async page => {
    const t = await chip(page); await reload(page); await page.waitForSelector("#cluck .cl-starter", { timeout: 5000 });
    await shows(page, [], [], "", "after reload"); assert.equal((await page.locator("#cluck .cl-starter").first().textContent()).trim(), t);
  });
  /* a Compare that ends while a question waits saves that turn with no answer; serve.py chat_history refuses two student turns in a row */
  const compare = async page => {
    await miss(page); await send(page, "first");
    if (vp.width < 500) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen()); }
    await page.click('#q .opt[data-id="b"]'); await page.click("#mcGo"); await page.waitForFunction(() => window.__drill.state.tries.length > 1);
    await page.evaluate(() => window.stemCluckAsk.enter());
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem("stem-cluck-thread") || "{}").CALC1_CHIST1?.cmp, null, { timeout: 15000 });
  };
  const taken = async (page, text) => {                                  // a real /chat through serve.py: its status
    await page.evaluate(() => { window.__mode = "real"; }); await page.waitForSelector(LIVE + ":not(:disabled)", { timeout: 8000 });
    const res = page.waitForResponse(r => /\/chat$/.test(r.url()), { timeout: 10000 }); await page.fill(LIVE, text); await page.click("#cluck .ask .send");
    assert.equal((await res).status(), 200, "the next send");
  };
  await lost(tag, "(k) Compare ends while a question waits, reload: the question shows once, the next send is taken", vp, async page => {
    await compare(page); const n = await left(page); await reload(page); await fieldIs(page, Q); assert.deepEqual((await screen(page)).me, [], "once: in the field, no bubble"); assert.equal(await left(page), n, "the count of questions left");
    await taken(page, Q);
  });
  await lost(tag, "(k2) an old record with two student turns in a row: the next send is taken", vp, async page => {
    await miss(page); await page.evaluate(() => localStorage.setItem("stem-cluck-thread", JSON.stringify({ CALC1_CHIST1: { chat: [{ role: "user", content: "old one", n: 1 }, { role: "user", content: "old two", n: 1 }], spent: 0, free: 0, out: false, t: Date.now() } })));
    await reload(page); await shows(page, ["old two"], [LOST], "", "after reload"); assert.equal(await left(page), "3 left", "both stay counted");
    await taken(page, "next one");
    await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 10000 }); await taken(page, "and one more");
  });
  await lost(tag, "(k3) the reply still runs when Compare ends: it is saved and shown", vp, async page => {
    await compare(page); await page.evaluate(() => window.__release()); await answered(page);
    const once = async when => { await page.waitForFunction(() => document.querySelector("#cluck .cl-thread .msg.me"), null, { timeout: 8000 }); const s = await screen(page); assert.deepEqual([s.me, s.a.filter(t => /ZEBRA/.test(t)), s.field], [[Q], ["ZEBRA whole answer."], ""], when + ": " + JSON.stringify(s)); };
    await once("live"); await reload(page); await once("after reload"); await taken(page, "next one");
  });
  /* TQ-CB1D8E: serve.py frees the starter once per browser and item, so the chip says Free only while that ask is unsent (or was given back) */
  const starter = async page => { await page.evaluate(() => { location.hash = "#CALC1_CHIST4"; }); await onQ(page, "CALC1_CHIST4"); await openCluck(page); };
  const chipIs = async (page, want, n, when) => {
    await page.waitForSelector("#cluck .cl-starters:not([hidden]) .cl-starter", { timeout: 8000 });
    const got = await page.evaluate(() => { const b = document.querySelector("#cluck .cl-starters .cl-starter"); return [!!b.querySelector(".free"), b.textContent.replace(/^Free/, ""), document.querySelector("#cluck .cl-fi .left")?.textContent]; });
    assert.deepEqual(got, [want, "why a zebra at all?", n], when);
  };
  const again = async page => { await page.reload(); await onQ(page, "CALC1_CHIST4"); await openCluck(page); };
  const tapChip = async page => { await page.evaluate(() => { window.__mode = "real"; }); await page.locator("#cluck .cl-starter").first().click(); };
  await lost(tag, "(l) free chip sent, reload before the first word: no Free, and page and server count the same", vp, async page => {
    await starter(page); await chipIs(page, true, "5 left", "never tapped");
    let took; const first = new Promise(r => { took = r; });
    await page.route("**/chat", async route => { const res = await route.fetch(); took(res.status()); });   // the server takes it, the page never gets a word
    await tapChip(page); assert.equal(await first, 200); await again(page); await page.unroute("**/chat");
    await chipIs(page, false, "5 left", "after reload");
    await tapChip(page); await page.waitForFunction(() => document.querySelector("#cluck .cl-fi .left")?.textContent === "4 left" && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 15000 });
    await miss(page);
    for (let i = 4; i >= 1; i--) {
      assert.equal(await page.evaluate(() => document.querySelector("#cluck .cl-fi .left")?.textContent), i + " left");
      await page.waitForSelector(LIVE + ":not(:disabled)", { timeout: 8000 }); const res = page.waitForResponse(r => /\/chat$/.test(r.url()), { timeout: 10000 });
      await page.fill(LIVE, "question " + i); await page.click("#cluck .ask .send"); assert.equal((await res).status(), 200, "the server takes what the page offers, at " + i + " left");
      await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("wbusy") && !document.querySelector("#cluck .wcaret"), null, { timeout: 15000 });
    }
  });
  await lost(tag, "(l2) an answered starter stays free", vp, async page => {
    await starter(page); await tapChip(page); const five = () => page.waitForFunction(() => document.querySelector("#cluck .cl-fi .left")?.textContent === "5 left" && !document.getElementById("cluck").classList.contains("wbusy") && !!document.querySelector("#cluck .cl-thread .msg.me"), null, { timeout: 15000 });
    await five(); await again(page); await five();
  });
  await lost(tag, "(l3) the hourly cap refuses the starter (the server gives it back): the chip still says Free", vp, async page => {
    await starter(page); await page.route("**/chat", r => r.fulfill({ status: 429, contentType: "application/json", body: '{"error":"hourly"}' }));
    await tapChip(page); await page.waitForFunction(() => /tired/.test(document.querySelector("#cluck .cl-thread")?.textContent || ""), null, { timeout: 8000 });
    await chipIs(page, true, "5 left", "live"); await again(page); await chipIs(page, true, "5 left", "after reload");
  });
}
/* TQ-BD99C4: one list in time order, no reply is thrown away. A right-answer or out-of-tries reply is forced to reveal 1 (never in the reply cache) */
const order = page => page.evaluate(w => {
  document.querySelector("#cluck .cl-bd:not(.ag-clone)").scrollTop = 0;   // sticky cards: measure from the top
  const out = [], tag = e => { const t = e?.textContent || ""; return /ZEBRA/.test(t) ? "chat" : w.filter(x => t.includes(x + ".")).join("+") || null; };
  const add = (e, l) => { if (l && e.getBoundingClientRect().height > 1) out.push([l, e.getBoundingClientRect().top]); };
  for (const c of document.querySelector("#cluck #clTabEP").children) {
    if (c.matches(".msg")) add(c, tag(c.querySelector(".wtext")));
    else if (c.matches(".vc-slot")) add(c, "card");
    else if (c.matches(".cl-thread")) for (const m of c.children) { if (m.matches(".me")) add(m, "me"); else if (m.matches(".msg")) add(m, tag(m.querySelector(".wtext"))); }
  }
  const text = out.filter(x => x[0] !== "card"), dom = out.map(x => x[0]).join(" ");   // y order of the words only: a held card is moved on purpose
  return text.every((x, i) => !i || text[i - 1][1] < x[1]) ? dom : `dom[${dom}] y[${[...text].sort((a, b) => a[1] - b[1]).map(x => x[0]).join(" ")}]`;
}, WORDS);
/* the same list as kind + try number per child, read by the top edge (cards with sticky off, so a held card counts at its own place) */
const kids = page => page.evaluate(() => {
  const ep = document.querySelector("#cluck #clTabEP"), out = [], cards = [...ep.querySelectorAll(":scope > .vc-slot")];
  const add = (e, l) => { if (e.getBoundingClientRect().height > 1 && e.textContent.trim()) out.push([l, e.getBoundingClientRect().top]); };
  cards.forEach(c => { c.style.position = "static"; c.style.translate = "none"; });
  for (const c of ep.children) {
    if (c.matches(".vc-slot")) add(c, "card" + (cards.indexOf(c) + 1));
    else if (c.matches(".msg")) add(c, "reply" + (c.dataset.k || 0));
    else if (c.matches(".cl-thread")) for (const m of c.children) if (m.matches(".msg")) add(m, (m.matches(".me") ? "me" : m.matches(".cl-cmp") ? "reply" : "chat") + (c.dataset.k || 0));   // a Compare is the reply of its try
  }
  const got = out.sort((a, b) => a[1] - b[1]).map(x => x[0]).join(" ");
  cards.forEach(c => { c.style.position = ""; c.style.translate = ""; });
  return got;
});
const idle = page => page.waitForFunction(() => !document.querySelector("#cluck .wrun, #cluck .wcaret") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 10000 });
async function sees(page, want, when) {
  await idle(page);
  await page.waitForFunction(w => w.some(x => document.querySelector("#cluck").textContent.includes(x + ".")), WORDS, { timeout: 4000 }).catch(() => {});
  const got = await order(page);
  assert.equal(got, want, when);
}
async function answer(page, id, word) {                                            // pick, open Cluck, wait for that reply
  if (page.viewportSize().width < 500 && await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
  await skipRetryWait(page);
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo");
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 });
  if (id === "b") await page.evaluate(() => window.stemCluckAsk.enter()); else await openCluck(page);
  await page.waitForFunction(w => [...document.querySelectorAll("#cluck .wtext")].some(e => !e.closest(".g-copy") && e.textContent.includes(w + ".")), word, { timeout: 10000 });
  await idle(page);
}
const zchat = async (page, text) => { await send(page, "ok", text); await idle(page); };
const CASES = [
  ["chat then miss", "CALC1_CHIST4", "me chat card ALPHA", "me0 chat0 card1 reply1", async page => {
    await openCluck(page); await page.evaluate(() => { window.__mode = "ok"; }); await page.locator("#cluck .cl-starter").first().click();
    await page.waitForFunction(() => /ZEBRA/.test(document.querySelector("#cluck .cl-thread")?.textContent || ""), null, { timeout: 8000 }); await idle(page);
    await answer(page, "c", "ALPHA");
  }],
  ["miss, chat, miss (out)", "CALC1_CHIST1", "card ALPHA me chat card BRAVO", "card1 reply1 me1 chat1 card2 reply2", async page => { await answer(page, "c", "ALPHA"); await zchat(page, "q one"); await answer(page, "d", "BRAVO"); }],
  ["miss, right, chat", "CALC1_CHIST1", "card ALPHA card BRAVO me chat", "card1 reply1 card2 reply2 me2 chat2", async page => { await answer(page, "c", "ALPHA"); await answer(page, "b", "BRAVO"); await zchat(page, "q one"); }],
  ["three misses", "CALC1_CHIST5", "card ALPHA me chat card BRAVO me chat card CHARLIE", "card1 reply1 me1 chat1 card2 reply2 me2 chat2 card3 reply3", async page => { await answer(page, "c", "ALPHA"); await zchat(page, "q one"); await answer(page, "d", "BRAVO"); await zchat(page, "q two"); await answer(page, "a", "CHARLIE"); }],
  ["miss while a chat reply types", "CALC1_CHIST1", "card ALPHA me chat card BRAVO", "card1 reply1 me1 chat1 card2 reply2", async page => {
    await answer(page, "c", "ALPHA"); await send(page, "mid", "q one");
    if (page.viewportSize().width < 500) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
    await skipRetryWait(page); await page.click('#q .opt[data-id="d"]'); await page.click("#mcGo");
    await page.waitForFunction(() => window.__drill.state.tries.length > 1, null, { timeout: 5000 });
    await page.evaluate(() => window.__release()); await openCluck(page);
    await page.waitForFunction(() => /BRAVO\./.test(document.querySelector("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || ""), null, { timeout: 10000 });
  }],
];
/* a redo counts its tries from 1 again: a chat of the round before (n 2) must not land after the redo's own chat (n 1) at a reload */
await step("390: order: chats of a redo round keep their time order after a reload", async () => {
  explained = 0;
  const page = await fresh({ width: 390, height: 844 });
  try {
    await answer(page, "c", "ALPHA"); await answer(page, "d", "BRAVO");
    await page.evaluate(() => { const all = JSON.parse(localStorage.getItem("stem-cluck-thread") || "{}"), T = (q, n) => [{ role: "user", content: q, n }, { role: "assistant", content: "ZEBRA " + q, n }];
      all.CALC1_CHIST1 = { ...all.CALC1_CHIST1, chat: [...T("old round", 2), ...T("redo one", 1), ...T("redo two", 2)], spent: 0, free: 0, out: false, t: Date.now() }; localStorage.setItem("stem-cluck-thread", JSON.stringify(all)); });
    await reload(page); await page.waitForFunction(() => /ZEBRA redo two/.test(document.querySelector("#clTabEP")?.textContent || ""), null, { timeout: 8000 });
    const at = await page.evaluate(() => { const t = document.querySelector("#clTabEP").textContent; return ["ALPHA", "ZEBRA old round", "ZEBRA redo one", "BRAVO", "ZEBRA redo two"].map(w => t.indexOf(w)); });
    assert.ok(at.every((x, k) => x >= 0 && (!k || at[k - 1] < x)), "place of each text in the list: " + at.join(" "));
  } finally { await page.context().close(); }
});
/* no chat after the redo: only the round saved with a turn (rd) can tell the old ones. This page has no bank, so its round is 0: rd -1 = an earlier round, 7 = a later one */
await step("390: order: chats of the round before stand above this round's replies", async () => {
  explained = 0;
  const page = await fresh({ width: 390, height: 844 });
  try {
    await answer(page, "c", "ALPHA"); await answer(page, "d", "BRAVO");
    await page.evaluate(() => { const all = JSON.parse(localStorage.getItem("stem-cluck-thread") || "{}"), T = (q, n, rd) => [{ role: "user", content: q, n, rd }, { role: "assistant", content: "ZEBRA " + q, n, rd }];
      all.CALC1_CHIST1 = { ...all.CALC1_CHIST1, chat: [...T("old one", 1, -1), ...T("old two", 2, -1)], spent: 0, free: 0, out: false, t: Date.now() }; localStorage.setItem("stem-cluck-thread", JSON.stringify(all)); });
    await reload(page); await page.waitForFunction(() => /ZEBRA old two/.test(document.querySelector("#clTabEP")?.textContent || ""), null, { timeout: 8000 });
    if (await page.evaluate(() => document.getElementById("cluck").dataset.state === "peek")) await page.click("#cluck .cl-grab");
    await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.dataset.state === "full" && !el.classList.contains("cl-flat"); }, null, { timeout: 5000 });
    const empty = await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd:not(.ag-clone)"); return [bd.querySelector(".cl-tail").offsetHeight, bd.scrollHeight - bd.clientHeight - bd.scrollTop].map(Math.round); });
    assert.ok(Math.min(...empty) <= 1, "after a move to full the drag's spare block leaves empty room to scroll into: " + empty.join(", "));
    const at = await page.evaluate(() => { const t = document.querySelector("#clTabEP").textContent; return ["ZEBRA old one", "ZEBRA old two", "ALPHA", "BRAVO"].map(w => t.indexOf(w)); });
    assert.ok(at.every((x, k) => x >= 0 && (!k || at[k - 1] < x)), "place of each text in the list: " + at.join(" "));
  } finally { await page.context().close(); }
});
await step("390: order: after the redo has ended its chats stand last", async () => {
  explained = 0;
  const page = await fresh({ width: 390, height: 844 });
  try {
    await answer(page, "c", "ALPHA"); await answer(page, "d", "BRAVO");
    await page.evaluate(() => { const all = JSON.parse(localStorage.getItem("stem-cluck-thread") || "{}"), T = (q, n, rd) => [{ role: "user", content: q, n, rd }, { role: "assistant", content: "ZEBRA " + q, n, rd }];
      all.CALC1_CHIST1 = { ...all.CALC1_CHIST1, chat: [...T("main", 1, 0), ...T("redo", 1, 7)], spent: 0, free: 0, out: false, t: Date.now() }; localStorage.setItem("stem-cluck-thread", JSON.stringify(all)); });
    await reload(page); await page.waitForFunction(() => /ZEBRA redo/.test(document.querySelector("#clTabEP")?.textContent || ""), null, { timeout: 8000 });
    const at = await page.evaluate(() => { const t = document.querySelector("#clTabEP").textContent; return ["ALPHA", "ZEBRA main", "BRAVO", "ZEBRA redo"].map(w => t.indexOf(w)); });
    assert.ok(at.every((x, k) => x >= 0 && (!k || at[k - 1] < x)), "place of each text in the list: " + at.join(" "));
  } finally { await page.context().close(); }
});
for (const [tag, vp] of [["390", { width: 390, height: 844 }], ["1280", { width: 1280, height: 800 }]]) for (const [name, code, want, kinds, go] of CASES) {
  await step(`${tag}: order: ${name}: live and after a reload`, async () => {
    explained = 0;
    const page = await fresh(vp);
    try {
      const reveals = [];
      await page.route("**/explain", async route => {
        const closed = await page.evaluate(() => !!window.__drill.state.finished), res = await route.fetch(), headers = { ...res.headers() };
        if (closed) headers["x-cluck-reveal"] = "1";
        reveals.push(headers["x-cluck-reveal"]); await route.fulfill({ response: res, headers });
      });
      if (code !== "CALC1_CHIST1") { await page.evaluate(c => { location.hash = "#" + c; }, code); await onQ(page, code); }
      await go(page); await sees(page, want, "live"); assert.equal(await kids(page), kinds, "kinds, live"); await page.screenshot({ path: join(SHOTS, `bd99-${tag}-${name.replace(/\W+/g, "-")}.png`) });
      await page.reload(); await onQ(page, code); await openCluck(page); await sees(page, want, "after reload (reveal " + reveals.join(",") + ")"); assert.equal(await kids(page), kinds, "kinds, after reload");
      console.log("     reveal", reveals.join(","));
      assert.deepEqual(page.errs, []);
    } finally { await page.context().close(); }
  });
}
for (const [tag, vp] of [["390", { width: 390, height: 844 }], ["1280", { width: 1280, height: 800 }]]) {
  await step(`${tag}: order: second miss inside reply 1's first line keeps its finished sentence: live and after a reload`, async () => {
    explained = 0; globalThis.oneLine = true;
    const page = await fresh(vp), pick = async id => {
      if (vp.width < 500 && await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
      await skipRetryWait(page); await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo"); await openCluck(page);
    };
    try {
      await pick("c"); await page.waitForFunction(() => /keeps growing/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 8000 });
      await pick("d"); await page.waitForFunction(() => /BRAVO\./.test(document.querySelector("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || ""), null, { timeout: 8000 });
      await sees(page, "card ALPHA card BRAVO", "live");
      await page.reload(); await onQ(page, "CALC1_CHIST1"); await openCluck(page); await sees(page, "card ALPHA card BRAVO", "after reload");
      assert.deepEqual(page.errs, []);
    } finally { globalThis.oneLine = false; await page.context().close(); }
  });
}
await browser.close(); srv.kill(); stub.closeAllConnections(); stub.close();
console.log(failures ? `${failures} failed` : "all ok", "· shots:", SHOTS);
process.exit(failures ? 1 : 0);
