// Smoke (feature-local): a /chat reply shows the same thinking line (stages.js step rows) as an /explain reply, until the reply finishes.
// Bug (Nov 27): the free starter chip (pre-try, locked strip) streamed its reply with no step rows: clSend never asked for stages.
// /chat is stubbed in the page as a stream the test writes (stage lines "\x1e"+JSON, then text). Phone width 390, ui-v7.
//   node tests/chat-stages.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
import { skipRetryWait } from "./lib/clock.mjs";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8893", BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "chatstg-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const STARTER = "How do I get angular frequency from a graph?";
writeFileSync(join(BANKS, "BANK_CST.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_CST1", title: "CST", type: "num", answer: "42", starter: STARTER,
  body: [{ type: "text", md: "How many students are in the lab? Say it as a number." }], saccharine: { title: "CST", key: "Tick: 42" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ }
    const f0 = window.fetch;   // POST chat: a stream the test writes through window.__chat
    window.fetch = (u, o) => {
      if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
      window.__chatBody = JSON.parse(o.body); (window.__chats ||= []).push(window.__chatBody.history.map(t => t.role[0]).join(""));
      const enc = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({ start(c) { window.__chat = { w: s => c.enqueue(enc.encode(s)), end: () => c.close() }; } }), { status: 200, headers: { "content-type": "text/plain" } }));
    };
  });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?ui=v7#BANK_CST`);
  await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_CST1" && !document.getElementById("splash"), null, { timeout: 15000 });
  await settled(page);
  await page.click("#cluckBtn");
  await page.waitForSelector("#cluck .cl-starter", { state: "visible", timeout: 8000 });
  await page.click("#cluck .cl-starter");
  await page.waitForFunction(() => !!window.__chat, null, { timeout: 5000 });
  const RS = "\x1e", ev = (stage, at) => RS + JSON.stringify({ stage, at }) + "\n";
  const line = () => page.evaluate(() => { const m = [...document.querySelectorAll("#clTabEP .cl-thread .msg:not(.me)")].at(-1), h = m && m.querySelector(".stg");
    return { rows: h && h.querySelector(".stg-tx") && h.querySelector(".stg-tx").getClientRects().length ? 1 : 0, run: !!(h && h.querySelector(".stg-tx.stg-run")) }; });
  try {
    assert.equal(await page.evaluate(() => window.__chatBody.stages), true, "the free /chat ask does not ask for stages");
    await page.evaluate(s => window.__chat.w(s), ev("note", "start"));
    await page.waitForTimeout(150);
    let x = await line(); assert.ok(x.rows >= 1 && x.run, "no thinking line in the wait: " + JSON.stringify(x));
    await page.evaluate(s => window.__chat.w(s), ev("note", "end") + ev("write", "start") + "You read one thing off the graph: the period.");
    await page.waitForTimeout(150);
    x = await line(); assert.ok(x.rows >= 1 && !x.run, "the thinking line must stay and be quiet from the first word (mock 8): " + JSON.stringify(x));
    await page.evaluate(s => { window.__chat.w(s); window.__chat.end(); }, ev("write", "end"));
    await page.waitForFunction(() => !document.querySelector("#clTabEP .cl-thread .msg:not(.me):last-child .stg-tx.stg-run"), null, { timeout: 8000 });
    console.log("ok   390 free starter /chat: ONE status line while streaming, sweep stops at the first word");
  } catch (e) { fails++; console.log("FAIL 390 free starter /chat thinking line\n     ", String(e.message).slice(0, 600)); }
  /* the steps (POST /explain) asked while a chat reply still runs: the field stays shut until that reply ends, so two student turns never go out in a row (400) */
  try {
    let asked = 0; await ctx.route("**/explain", r => { asked++; return r.fulfill({ status: 200, contentType: "text/plain", headers: { "X-Cluck-Reveal": "0" }, body: `Explain number ${asked}.\n` }); });
    const p = await ctx.newPage(), box = "#cluck .ask textarea", chats = () => p.evaluate(() => window.__chats || []);
    const has = (sel, t) => p.waitForFunction(([sel, t]) => [...document.querySelectorAll(sel)].some(e => e.textContent.includes(t)), [sel, t], { timeout: 9000 });
    const answer = async (v, n) => { await skipRetryWait(p); await p.fill("#ans", v); await p.press("#ans", "Enter"); await p.waitForFunction(n => window.__drill.state.tries.length === n, n, { timeout: 6000 }); };
    const ask = async t => { await p.fill(box, t); await p.press(box, "Enter"); };
    await p.goto(`${BASE}/?ui=v7#BANK_CST`);
    await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_CST1" && !document.getElementById("splash"), null, { timeout: 15000 }); await settled(p);
    await answer("7", 1); await p.evaluate(() => window.stemCluckAsk.enter());
    await has("#cluck .wtext", "Explain number 1"); await p.waitForFunction(s => !document.querySelector(s)?.disabled, box, { timeout: 9000 }); await settled(p, "#cluck");
    await ask("why seven?"); await p.waitForFunction(() => window.__chats?.length === 1, null, { timeout: 5000 });
    await p.evaluate(() => window.stemCluckClose()); await p.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 6000 });
    await answer("42", 2); await p.evaluate(() => window.stemCluckAsk.enter());
    await has("#cluck .cl-cmp .wtext", "Explain number 2"); await settled(p, "#cluck");
    await ask("and then?"); assert.deepEqual(await chats(), ["auau"], "a question went out while the one before had no answer (a = Cluck, u = student; the first pair is the free chip above)");
    await p.evaluate(() => { window.__chat.w("Reply one.\n"); window.__chat.end(); }); await has("#cluck .cl-thread .wtext", "Reply one");
    await p.waitForFunction(() => !document.querySelector("#cluck .ask .send").disabled, null, { timeout: 9000 });
    await p.press(box, "Enter"); await p.waitForFunction(() => window.__chats.length === 2, null, { timeout: 5000 });
    assert.deepEqual([(await chats())[1], asked], ["auauau", 2], "the turns take turns; two /explain");
    console.log("ok   390 the steps asked while a chat reply runs: the next question waits for that reply");
  } catch (e) { fails++; console.log("FAIL 390 the steps asked while a chat reply runs\n     ", String(e.message).slice(0, 600)); }
  await ctx.close();
} finally { await browser.close(); srv.kill(); }
process.exit(fails ? 1 : 0);
