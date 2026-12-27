// Code entry (A5). TQ-1AC52D (UIUX A-10): invalid bank code on a phone keeps the field/error fully on screen.
// Own serve.py with a fixture bank: node tests/code-entry.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8896), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "code-entry-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
const probs = [1, 2, 3, 4].map(n => ({ code: `CALC1_AS${n}`, type: "mc", shuffle: false, body: [{ type: "text", md: `Small fix ${n}: pick a.` }],
  choices: ch("one", "two", "three", "four"), correct: "a", wrong: [{ choice: "b", hint: "QUACK. Not b." }],
  saccharine: { title: `Practice Exam 2, Question ${n}`, key: "Use: a\nAnswer: a", slip: { b: "b slip" } } }));
writeFileSync(join(BANKS, "BANK_AS1.json"), JSON.stringify({ v: 20261022, problems: probs }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)],
  { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(w, h, phone) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    localStorage.setItem("stem-ui", "v7"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(BASE + "/#BANK_AS1");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || "") && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await settled(p);
  return { ctx, p, errs };
}
const rect = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, sel);
try {
  await step("TQ-1AC52D: an invalid bank code on a phone keeps the code field and error fully on screen (ui-v7)", async () => {
    const { ctx, p, errs } = await open(393, 659, true);
    await p.click("#qlistBtn");
    await p.waitForFunction(() => !document.querySelector("#qlist").hidden && document.querySelector("#code")?.getClientRects().length, null, { timeout: 4000 });
    await p.fill("#code", "BANK_ZZZZZZ");
    await p.press("#code", "Enter");
    await p.waitForFunction(() => /code not found/.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 6000 });
    await settled(p);
    const m = await p.evaluate(() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
      return { vw: innerWidth, vh: innerHeight, code: r("#code"), entry: r("#entry"), msg: r("#entryMsg"), msgText: document.querySelector("#entryMsg")?.textContent, html: document.documentElement.className };
    });
    assert.match(m.msgText, /code not found/, "the error is shown: " + JSON.stringify(m));
    assert.ok(m.code && m.code.top >= 0 && m.code.bottom <= m.vh, "code field fully on screen: " + JSON.stringify(m));
    assert.ok(m.entry && m.entry.top >= 0 && m.entry.bottom <= m.vh, "entry box fully on screen: " + JSON.stringify(m));
    assert.ok(m.msg && m.msg.top >= m.entry.bottom && m.msg.bottom <= m.vh, "error line under the field and on screen: " + JSON.stringify(m));
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step("TQ-1AC52D: a badly formed code keeps the field on screen while the keyboard stays up (ui-v7; keyboard = shorter viewport)", async () => {
    const { ctx, p, errs } = await open(390, 844, true);
    const show = async () => { if (!await p.isVisible("#code")) await p.click(await p.isVisible("#qlistBtn") ? "#qlistBtn" : "#barTab"); await p.locator("#code").focus(); };
    const send = async () => { await p.fill("#code", "!!"); await p.press("#code", "Enter");
      await p.waitForFunction(() => /not a valid code/.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 6000 }); };
    await show(); await send();
    await show(); await p.setViewportSize({ width: 390, height: 420 }); await settled(p); await send(); await settled(p);
    const m = await p.evaluate(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; };
      return { vh: innerHeight, focus: document.activeElement?.id, code: r("#code"), msg: r("#entryMsg") }; });
    assert.equal(m.focus, "code", "the keyboard case: the caret stays in the field " + JSON.stringify(m));
    assert.ok(m.code.top >= 0 && m.code.bottom <= m.vh, "code field fully on screen: " + JSON.stringify(m));
    assert.ok(m.msg.top >= m.code.bottom && m.msg.bottom <= m.vh, "error line under the field and on screen: " + JSON.stringify(m));
    assert.deepEqual(errs, []);
    await ctx.close();
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} failed` : "code-entry: all ok");
process.exit(failures ? 1 : 0);
