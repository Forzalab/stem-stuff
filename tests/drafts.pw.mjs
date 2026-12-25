// TQ-6E8B73: typed, multi and proof answer drafts survive Next / Prev and reload.
// Own serve.py + throwaway bank. Covers typed (num/text/expr), multi (per part), proof (textarea flag off / contenteditable flag on),
// submitted answer wins, clear on correct / closed / new round, storage cap + TTL, blocked localStorage (private window), flags on + off.
//   node tests/drafts.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { jump, skipRetryWait } from "./lib/clock.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8879", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "drf-")), banks = join(tmp, "banks");
mkdirSync(banks);
const txt = md => [{ type: "text", md }];
const PROBS = [
  { code: "CALC1_DRN1", title: "Draft num 1", type: "num", body: txt("Type 4."), answer: "4" },
  { code: "CALC1_DRN2", title: "Draft num 2", type: "num", body: txt("Type 5."), answer: "5" },
  { code: "CALC1_DRT1", title: "Draft text", type: "text", body: txt("Type yes."), answer: "yes", accept: ["true"] },
  { code: "CALC1_DRX1", title: "Draft expr", type: "expr", var: "x", points: [1, 2, 3], body: txt("Type x + 1."), answer: "x+1" },
  { code: "CALC1_DRM1", title: "Draft multi", type: "multi", body: txt("Multi: type 1 and 2."),
    parts: [{ type: "num", answer: "1", prompt: "one" }, { type: "num", answer: "2", prompt: "two" }] },
  { code: "CALC1_DRP1", title: "Draft proof", type: "proof", how: "Say it in your own words.", body: txt("Prove 1 + 2 + ... + n = n(n+1)/2."),
    proof: { reference: "Base case $n=1$: $1=1(2)/2$. Assume for $k$; add $k+1$.", must: ["base case", "induction step"], hint: "QUACK. Start with n = 1." } },
  { code: "CALC1_DRW1", title: "Draft wrong", type: "num", body: txt("Type 7."), answer: "7" },
  { code: "CALC1_DRC1", title: "Draft correct", type: "num", body: txt("Type 4."), answer: "4" },
  { code: "CALC1_DRQ1", title: "Draft choice", type: "mc", body: txt("Pick the even one."), choices: [{ id: "a", md: "2" }, { id: "b", md: "3" }, { id: "c", md: "5" }], correct: "a" },
  { code: "CALC1_DRA1", title: "Draft pick all", type: "mc", pick: "all", shuffle: false, body: txt("Tick each even one."), miss: "QUACK. One more is even.",
    choices: [{ id: "a", md: "2" }, { id: "b", md: "3" }, { id: "c", md: "4" }, { id: "d", md: "5" }], correct: ["a", "c"],
    wrong: [{ choice: "b", error: "misread", hint: "QUACK. 3 is odd." }, { choice: "d", error: "misread", hint: "QUACK. 5 is odd." }] },
  { code: "CALC1_DRA2", title: "Draft pick all fix", type: "mc", pick: "all", shuffle: false, body: txt("Tick each true one."), miss: "QUACK. One more is true.",
    choices: [{ id: "a", md: "1 + 1 = 2" }, { id: "b", md: "2 + 2 = 5" }, { id: "c", md: "3 + 3 = 6" }, { id: "d", md: "4 + 4 = 9" }], correct: ["a", "c"],
    wrong: [{ choice: "b", error: "misread", hint: "QUACK. Add again." }, { choice: "d", error: "misread", hint: "QUACK. Count again." }] },
];
writeFileSync(join(banks, "BANK_DRB.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
/* cases with a browser context of their own run two side by side: nearly all their time is the page boot */
async function pairs(jobs) { const next = async () => { for (let j; (j = jobs.shift());) await j(); }; await Promise.all([next(), next()]); }
const cur = page => page.evaluate(() => document.querySelector("#pcode")?.textContent || "");
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout: 10000 });
const moved = (page, from) => page.waitForFunction(c => { const t = document.querySelector("#pcode")?.textContent; return t && t !== c && !document.querySelector("#freeze").hidden; }, from, { timeout: 10000 });
async function openCode(page, code) {
  if (await cur(page) !== code) {
    await page.evaluate(c => { location.hash = "#" + c; }, code);
    await opened(page, code);
  }
  await page.waitForFunction(() => document.querySelector("#ans, #q .part, #q .choices") && !document.querySelector(".fx-ov"), null, { timeout: 8000 }).catch(() => {});
}
async function openBank(page, ui) {
  await page.goto(`${BASE}/?ui=${ui}#BANK_DRB`);
  await page.waitForFunction(() => /^CALC1_DR/.test(document.querySelector("#pcode")?.textContent || "") && !document.querySelector("#freeze").hidden
    && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), null, { timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector("#qnav")?.hidden, null, { timeout: 8000 });
  await page.evaluate(() => window.Rewards && window.Rewards.config({ minDwell: 1e12 }));
}
const arrow = async (page, sel) => { const c = await cur(page); await page.$eval(sel, b => b.click()); await moved(page, c); };
const draftVal = (page, key) => page.evaluate(k => { try { const o = JSON.parse(localStorage.getItem(k)); return o && typeof o.v === "string" ? o.v : null; } catch { return null; } }, key);
const draftObj = (page, key) => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, key);
const doneSaved = (page, code) => page.waitForFunction(c => new Promise(ok => { const o = indexedDB.open("stem-stuff", 2); o.onerror = () => ok(false); o.onsuccess = () => { const db = o.result, q = db.transaction("done", "readonly").objectStore("done").get("s:" + c); q.onsuccess = () => { db.close(); ok(!!q.result); }; q.onerror = () => { db.close(); ok(false); }; }; }), code, { timeout: 8000 });
const draftKeys = page => page.evaluate(() => { try { return Object.keys(localStorage).filter(k => k.startsWith("stem-draft-")).sort(); } catch { return []; } });
async function submitTyped(page, until) {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.$eval("#ansGo", b => b.click());
  await page.waitForFunction(k => window.__drill.state.tries.length > k, n, { timeout: 8000 });
  if (until) await page.waitForFunction(s => document.querySelector(s), until, { timeout: 8000 });
}
async function submitPart(page, i, until) {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.$eval(`#q .part[data-i="${i}"] .send`, b => b.click());
  await page.waitForFunction(k => window.__drill.state.tries.length > k, n, { timeout: 8000 });
  if (until) await page.waitForFunction(([i, sel]) => document.querySelector(sel.replace("%i", i)), [i, until], { timeout: 8000 });
}
const partVals = page => page.$$eval("#q .part .ans", a => a.map(x => x.value));

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  for (const ui of ["v7", "off"]) {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); } catch { /* blocked */ } });
    await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await openBank(page, ui);
    await step(`${ui}: flag is ${ui === "v7" ? "on" : "off"}`, async () => {
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("ui-v7")), ui === "v7");
    });

    await step(`${ui}: typed num draft survives Next/Prev and reload`, async () => {
      await openCode(page, "CALC1_DRN1");
      await page.fill("#ans", "12");
      await arrow(page, "#qnext");
      await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRN1");
      assert.equal(await page.$eval("#ans", e => e.value), "12", "Next/Prev restores the draft");
      await page.reload(); await opened(page, "CALC1_DRN1");
      assert.equal(await page.$eval("#ans", e => e.value), "12", "reload restores the draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRN1"), "12", "typed draft stored");
      assert.equal(await page.$eval("#ansGo", b => b.disabled), false, "Check is live for the restored draft");
    });

    await step(`${ui}: typed text and expr drafts survive reload; expired draft is ignored and removed`, async () => {
      await openCode(page, "CALC1_DRT1");
      await page.fill("#ans", "ye");
      await page.reload(); await opened(page, "CALC1_DRT1");
      assert.equal(await page.$eval("#ans", e => e.value), "ye", "text draft restored");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRT1"), "ye", "text draft stored");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRT1", JSON.stringify({ v: "EXPIRED", t: Date.now() - 8 * 864e5, r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRT1");
      assert.equal(await page.$eval("#ans", e => e.value), "", "expired draft not restored");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRT1"), null, "expired draft removed");
      await openCode(page, "CALC1_DRX1");
      await page.fill("#ans", "x+");
      await page.reload(); await opened(page, "CALC1_DRX1");
      assert.equal(await page.$eval("#ans", e => e.value), "x+", "expr draft restored");
    });

    await step(`${ui}: multi part drafts survive Next/Prev and reload`, async () => {
      await openCode(page, "CALC1_DRM1");
      await page.fill('#q .part[data-i="0"] .ans', "10");
      await page.fill('#q .part[data-i="1"] .ans', "20");
      await arrow(page, "#qnext");
      await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["10", "20"], "Next/Prev restores all parts");
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["10", "20"], "reload restores all parts");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#0"), "10");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#1"), "20");
    });

    await step(`${ui}: multi submitted/locked part wins, draft clears on correct and close, read-only restores none`, async () => {
      await page.fill('#q .part[data-i="0"] .ans', "1");
      await submitPart(page, 0, '#q .part[data-i="0"] .ff.shut');
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#0"), null, "right part clears its draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#1"), "20", "other part draft stays");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRM1#0", JSON.stringify({ v: "STALE", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.equal(await page.$eval('#q .part[data-i="0"] .ans', e => e.value), "1");
      assert.equal(await page.$eval('#q .part[data-i="0"] .ans', e => e.disabled), true);
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#0"), null, "closed/right part drops stale draft on reload");
      assert.deepEqual(await partVals(page), ["1", "20"], "open part draft restored, submitted part wins");
      await page.fill('#q .part[data-i="1"] .ans', "21");
      await submitPart(page, 1, '#q .part[data-i="1"] .ff.bad');
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#1"), "21", "wrong with a try left keeps the draft");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRM1#1", JSON.stringify({ v: "OLD", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.equal(await page.$eval('#q .part[data-i="1"] .ans', e => e.value), "21", "submitted last answer wins over old draft");
      await page.fill('#q .part[data-i="1"] .ans', "22");
      await submitPart(page, 1, "#q.closed");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#1"), null, "closed part clears its draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#0"), null);
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRM1#1", JSON.stringify({ v: "STALE", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["1", "22"], "read-only multi shows submitted values, never stale drafts");
      assert.ok(await page.$$eval("#q .part .ans", a => a.every(x => x.disabled)), "closed multi is read-only");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRM1#1"), null, "read-only multi clears stale draft");
    });

    await step(`${ui}: proof draft survives away/back and reload; busy submit keeps it`, async () => {
      await openCode(page, "CALC1_DRP1");
      assert.equal(await page.$eval("#ans", e => e.tagName), ui === "v7" ? "DIV" : "TEXTAREA");
      const text = "Base case n = 1 holds.\nAssume it for k.";
      await page.fill("#ans", text);
      await arrow(page, "#qnext");
      await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRP1");
      assert.ok((await page.$eval("#ans", e => e.value)).includes("Base case n = 1 holds."), "away/back restores proof draft");
      await page.reload(); await opened(page, "CALC1_DRP1");
      assert.ok((await page.$eval("#ans", e => e.value)).includes("Assume it for k."), "reload restores proof draft");
      assert.equal(await page.$eval("#ansGo", b => b.disabled), false, "Check is live for the restored proof draft");
      const saved = await draftVal(page, "stem-draft-CALC1_DRP1");
      assert.ok(saved && saved.includes("Base case n = 1 holds."), "proof typing saved the draft");
      await page.$eval("#ansGo", b => b.click());
      await page.waitForSelector("#fb .verdict.wait", { timeout: 8000 });
      assert.ok((await page.$eval("#ans", e => e.value)).includes("Base case n = 1 holds."), "not-graded busy reply keeps the proof text");
      assert.ok((await draftVal(page, "stem-draft-CALC1_DRP1") || "").includes("Base case n = 1 holds."), "busy reply keeps the proof draft");
    });

    await step(`${ui}: submitted answer wins; closed clears; read-only never restores a draft`, async () => {
      await openCode(page, "CALC1_DRW1");
      await page.fill("#ans", "9");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), "9");
      await submitTyped(page, "#ff.bad");
      assert.equal(await page.$eval("#ans", e => e.value), "9", "wrong with a try left keeps current input");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), "9", "wrong with a try left keeps draft");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRW1", JSON.stringify({ v: "OLD", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRW1");
      assert.equal(await page.$eval("#ans", e => e.value), "9", "submitted last answer wins over stale draft");
      await skipRetryWait(page);
      await page.fill("#ans", "8");
      await submitTyped(page, "#q.closed");
      assert.equal(await page.$eval("#ans", e => e.value), "8");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), null, "closed clears draft");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRW1", JSON.stringify({ v: "STALE", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRW1");
      assert.ok(await page.$eval("#q", q => q.classList.contains("closed")), "closed stays read-only");
      assert.equal(await page.$eval("#ans", e => e.value), "8", "read-only shows submitted value, not stale draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), null, "read-only clears stale draft");
    });

    await step(`${ui}: correct clears draft; reload stays correct and blank of draft`, async () => {
      await openCode(page, "CALC1_DRC1");
      await page.fill("#ans", "4");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRC1"), "4");
      await submitTyped(page, "#q.closed");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRC1"), null, "correct clears draft");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRC1", JSON.stringify({ v: "STALE", t: Date.now(), r: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRC1");
      assert.equal(await page.$eval("#ans", e => e.value), "4");
      assert.ok(await page.$eval("#q", q => q.classList.contains("closed")));
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRC1"), null, "read-only correct clears stale draft");
    });

    await step(`${ui}: a new round clears the old round draft; same round keeps it`, async () => {
      await openCode(page, "CALC1_DRN2");
      await page.fill("#ans", "55");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRN2"), "55");
      await arrow(page, "#qnext");
      await page.evaluate(() => window.stemRedo.set("CALC1_DRN2", 101));
      await openCode(page, "CALC1_DRN2");
      assert.equal(await page.$eval("#ans", e => e.value), "", "new round does not restore old round draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRN2"), null, "new round removes old round draft");
      await page.fill("#ans", "66");
      await arrow(page, "#qnext");
      await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRN2");
      assert.equal(await page.$eval("#ans", e => e.value), "66", "same round keeps its draft across nav");
      await page.evaluate(() => window.stemRedo.set("CALC1_DRN2", 102));
      await page.reload(); await opened(page, "CALC1_DRN2");
      assert.equal(await page.$eval("#ans", e => e.value), "", "newer round starts with no draft");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRN2"), null);
      await page.evaluate(() => window.stemRedo.clear());
    });

    await step(`${ui}: no page errors`, async () => assert.deepEqual(errors, []));
    await ctx.close();
  }

  for (const ui of ["v7", "off"]) {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); } catch {}
      window.__draftInputs = 0; document.addEventListener("input", e => { if (!e.isTrusted) window.__draftInputs++; }, true);
    });
    await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await openBank(page, ui);
    await step(`${ui} AC1 num new text after a wrong try wins on Next/Prev; marks = typing over the miss`, async () => {
      await openCode(page, "CALC1_DRN1");
      await page.fill("#ans", "3"); await submitTyped(page, "#ff.bad"); await skipRetryWait(page);
      await page.fill("#ans", "12");
      const snap = () => page.evaluate(() => { const f = document.querySelector("#ff"), g = document.querySelector("#ansGo"); return { bad: f.classList.contains("bad"), vk: f.querySelector(".vk")?.dataset.v || null, k: g.className, dis: g.disabled, hid: g.hidden, hint: (document.querySelector("#fb")?.textContent.trim() || "").replace(/^(?:qu+a+c+k[!.~?]?(?:\s+qu+a+c+k[!.~?]?)*)\s+\S+\s*/i, "") }; });
      const live = await snap(); await arrow(page, "#qnext"); await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRN1"); assert.equal(await page.$eval("#ans", e => e.value), "12", "new text restored by Next/Prev");
      assert.deepEqual(await snap(), live, "red mark, hint and Check after return = typing over the wrong answer");
    });
    await step(`${ui} AC2 num new text wins on reload twice; one input event; n stays the persisted try count`, async () => {
      await openCode(page, "CALC1_DRN2");
      await page.fill("#ans", "4"); await submitTyped(page, "#ff.bad"); await skipRetryWait(page);
      await page.fill("#ans", "5");
      await page.reload(); await opened(page, "CALC1_DRN2");
      assert.equal(await page.$eval("#ans", e => e.value), "5", "new text restored by reload"); assert.equal(await page.evaluate(() => window.__draftInputs), 1, "one synthetic input event");
      let d = await draftObj(page, "stem-draft-CALC1_DRN2"); assert.equal(d.v, "5"); assert.equal(d.n, 1);
      await page.reload(); await opened(page, "CALC1_DRN2");
      assert.equal(await page.$eval("#ans", e => e.value), "5", "second reload still restores it"); assert.equal(await page.evaluate(() => window.__draftInputs), 1, "still one input event");
      d = await draftObj(page, "stem-draft-CALC1_DRN2"); assert.equal(d.v, "5"); assert.equal(d.n, 1);
    });
    await step(`${ui} AC3 multi new text wins for one part; other part keeps its own draft`, async () => {
      await openCode(page, "CALC1_DRM1");
      await page.fill('#q .part[data-i="0"] .ans', "9"); await submitPart(page, 0, '#q .part[data-i="0"] .ff.bad');
      await page.fill('#q .part[data-i="0"] .ans', "10"); await page.fill('#q .part[data-i="1"] .ans', "20");
      await arrow(page, "#qnext"); await arrow(page, "#qprev");
      assert.deepEqual(await partVals(page), ["10", "20"], "part 0 new text, part 1 own draft after Next/Prev");
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["10", "20"], "part 0 new text, part 1 own draft after reload");
    });
    await step(`${ui} AC4 text, expr and proof new text wins on reload`, async () => {
      const cases = [["CALC1_DRT1", "nope", "yes indeed"], ["CALC1_DRX1", "x+2", "x+1+0"], ["CALC1_DRP1", "NOBASE proof", "Base case n = 1."]];
      for (const [code, wrong, good] of cases) {
        await openCode(page, code);
        if (code === "CALC1_DRP1") {
          await page.route("**/check", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ verdict: "wrong", triesLeft: 2, gen: 0, hint: "Try the base case." }) }));
          await page.route("**/state/CALC1_DRP1", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong: 1, done: false, gen: 0 }) }));
        }
        await page.fill("#ans", wrong); await submitTyped(page, code === "CALC1_DRP1" ? null : "#ff.bad");
        if (code === "CALC1_DRP1") await page.unroute("**/check"); else await skipRetryWait(page);
        await page.fill("#ans", good); await doneSaved(page, code);
        await page.reload(); await opened(page, code);
        assert.equal(await page.$eval("#ans", e => e.value), good, `${code} new text restored`); if (code === "CALC1_DRP1") await page.unroute("**/state/CALC1_DRP1");
      }
    });
    await step(`${ui} AC7/AC5 text typed in the 10 s wait returns and keeps the deadline; sending it clears the draft`, async () => {
      await openCode(page, "CALC1_DRW1");
      await page.fill("#ans", "9"); await submitTyped(page, "#ff.bad");
      const until = await page.evaluate(() => window.__drill.state.wait?.until); assert.equal(typeof until, "number", "wait started");
      await page.fill("#ans", "8");
      await page.reload(); await opened(page, "CALC1_DRW1");
      assert.equal(await page.$eval("#ans", e => e.value), "8", "text typed during the wait restored");
      assert.equal(await page.evaluate(() => window.__drill.state.wait?.until), until, "wait keeps its old deadline"); assert.equal(await page.evaluate(() => window.__draftInputs), 1, "one input event");
      const left = await page.evaluate(u => u - Date.now(), until);
      assert.ok(left > 1000, `deadline still ahead: ${left}`);
      await jump(page, "fastForward", left - 1000);
      assert.equal(await page.evaluate(() => !!window.__drill.state.wait), true, "still waiting 1 s before the old deadline");
      await jump(page, "fastForward", 1100);
      assert.equal(await page.evaluate(() => !!window.__drill.state.wait), false, "wait ended at the old deadline");
      await submitTyped(page, "#q.closed");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), null, "sending the new text clears the draft");
      await page.reload(); await opened(page, "CALC1_DRW1");
      assert.equal(await page.$eval("#ans", e => e.value), "8", "closed shows the submitted answer");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRW1"), null, "no old draft after coming back");
    });
    await step(`${ui} AC6 equal/stale draft loses with no input event; a pending try does not change n`, async () => {
      await openCode(page, "CALC1_DRC1");
      await page.fill("#ans", " 5 "); await submitTyped(page, "#ff.bad"); await skipRetryWait(page);
      await page.fill("#ans", " 5 "); await page.reload(); await opened(page, "CALC1_DRC1");
      assert.equal(await page.$eval("#ans", e => e.value), "5", "last answer shows when draft equals it after trim"); assert.equal(await page.evaluate(() => window.__draftInputs), 0, "no input event when last answer wins");
      await page.evaluate(() => { try { localStorage.setItem("stem-draft-CALC1_DRC1", JSON.stringify({ v: "6", t: Date.now(), r: 0, n: 0 })); } catch {} });
      await page.reload(); await opened(page, "CALC1_DRC1");
      assert.equal(await page.$eval("#ans", e => e.value), "5", "last answer shows over a draft saved before the last try"); assert.equal(await page.evaluate(() => window.__draftInputs), 0, "no input event for a stale draft");
      await page.route("**/check", r => r.abort());
      await page.fill("#ans", "6"); await page.$eval("#ansGo", b => b.click());
      await page.waitForFunction(() => window.__drill.state.tries.length === 2 && window.__drill.state.tries.at(-1).v === "pending", null, { timeout: 8000 });
      await page.unroute("**/check"); await page.reload(); await opened(page, "CALC1_DRC1");
      assert.equal(await page.$eval("#ans", e => e.value), "6", "draft wins though a pending try was in the list");
      assert.equal(await page.evaluate(() => window.__draftInputs), 1, "one input event for the winning draft");
      const d = await draftObj(page, "stem-draft-CALC1_DRC1"); assert.equal(d.v, "6"); assert.equal(d.n, 1);
    });
    await step(`${ui}: no page errors in new draft cases`, async () => assert.deepEqual(errors, []));
    await ctx.close();
  }

  /* TQ-51FD39: text typed while a check runs. A route holds /check until release(); every step has its own browser context */
  const WRONG = { verdict: "wrong", triesLeft: 2, gen: 0, hint: "Try the base case." };
  async function hold(page, reply) {   // reply null = offline (the request fails)
    let seen, release;
    const sent = new Promise(r => { seen = r; }), gate = new Promise(r => { release = r; });
    await page.route("**/check", async r => { seen(); await gate; await (reply ? r.fulfill({ contentType: "application/json", body: JSON.stringify(reply) }) : r.abort()); });
    return { sent, release: async () => { release(); await page.waitForFunction(() => !document.documentElement.classList.contains("grading") && (window.__drill.state.tries.length || document.querySelector("#fb .verdict.wait")), null, { timeout: 8000 }); } };
  }
  const val = page => page.$eval("#ans", e => e.value);
  async function heldProof(page, reply, more, wrong) {   // send "First proof.", type `more` during the check, then the reply lands
    await openCode(page, "CALC1_DRP1");
    await page.route("**/state/CALC1_DRP1", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong, done: reply?.verdict === "correct", gen: 0 }) }));
    const h = await hold(page, reply);
    await page.fill("#ans", "First proof.");
    await page.$eval("#ansGo", b => b.click()); await h.sent;
    if (more) await page.fill("#ans", more);
    await h.release();
  }
  async function awayBack(page, code) { await arrow(page, "#qnext"); await arrow(page, "#qprev"); assert.equal(await cur(page), code); }
  const LONG = "First proof. Base case n = 1 holds.";
  const during = {
    "proof: text typed during a check that ends wrong survives Next/Prev and reload": async page => {
      await heldProof(page, WRONG, LONG, 1);
      await awayBack(page, "CALC1_DRP1");
      assert.equal(await val(page), LONG, "Next/Prev restores the longer text");
      assert.equal((await draftObj(page, "stem-draft-CALC1_DRP1")).n, 1, "one try counted");
      await doneSaved(page, "CALC1_DRP1"); await page.reload(); await opened(page, "CALC1_DRP1");
      assert.equal(await val(page), LONG, "reload restores the longer text");
    },
    "proof: nothing typed during the check: the sent text shows as the last answer, never as a draft": async page => {
      await heldProof(page, WRONG, null, 1);
      assert.equal((await draftObj(page, "stem-draft-CALC1_DRP1")).n, 0, "the sent text stays the old draft");
      await page.evaluate(() => { window.__draftInputs = 0; });
      await awayBack(page, "CALC1_DRP1");
      assert.equal(await val(page), "First proof."); assert.equal(await page.evaluate(() => window.__draftInputs), 0, "no draft restored after Next/Prev");
      await doneSaved(page, "CALC1_DRP1"); await page.reload(); await opened(page, "CALC1_DRP1");
      assert.equal(await val(page), "First proof."); assert.equal(await page.evaluate(() => window.__draftInputs), 0, "no draft restored after reload");
    },
    "proof: a right verdict closes the question; the text typed during the check is no draft": async page => {
      await heldProof(page, { verdict: "correct", triesLeft: 3, gen: 0 }, LONG, 0);
      await page.waitForSelector("#q.closed");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRP1"), null, "right clears the draft");
      await doneSaved(page, "CALC1_DRP1"); await page.reload(); await opened(page, "CALC1_DRP1");
      assert.equal(await val(page), "First proof.", "closed shows the sent answer");
      assert.equal(await draftVal(page, "stem-draft-CALC1_DRP1"), null, "still no draft");
    },
    "proof: an offline check keeps the longer text and counts no try": async page => {
      await heldProof(page, null, LONG, 0);
      const d = await draftObj(page, "stem-draft-CALC1_DRP1"); assert.equal(d.v, LONG); assert.equal(d.n, 0, "no try counted");
      await awayBack(page, "CALC1_DRP1");
      assert.equal(await val(page), LONG, "Next/Prev restores the longer text");
      await page.reload(); await opened(page, "CALC1_DRP1");
      assert.equal(await val(page), LONG, "reload restores the longer text");
    },
    "multi: text typed during the check of part a stays in its own part": async page => {
      await openCode(page, "CALC1_DRM1");
      const h = await hold(page, { verdict: "wrong", triesLeft: 1, gen: 0, part: 0 }), box = i => `#q .part[data-i="${i}"] .ans`;
      await page.route("**/state/CALC1_DRM1", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ parts: [{ wrong: 1, done: false, gen: 0 }, { wrong: 0, done: false, gen: 0 }] }) }));
      await page.fill(box(0), "9");
      await page.$eval('#q .part[data-i="0"] .send', b => b.click()); await h.sent;
      await page.fill(box(0), "95"); await page.fill(box(1), "20");
      await h.release();
      assert.equal((await draftObj(page, "stem-draft-CALC1_DRM1#0")).n, 1, "part a counts its try"); assert.equal((await draftObj(page, "stem-draft-CALC1_DRM1#1")).n, 0, "part b counts none");
      await awayBack(page, "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["95", "20"], "each part has its own text after Next/Prev");
      await doneSaved(page, "CALC1_DRM1"); await page.reload(); await opened(page, "CALC1_DRM1");
      assert.deepEqual(await partVals(page), ["95", "20"], "each part has its own text after reload");
    },
  };
  const jobs = [];
  for (const ui of ["v7", "off"]) for (const [name, run] of Object.entries(during)) jobs.push(async () => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); } catch {}
      window.__draftInputs = 0; document.addEventListener("input", e => { if (!e.isTrusted) window.__draftInputs++; }, true);
    });
    await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await step(`${ui} during a check, ${name}`, async () => { await openBank(page, ui); await run(page); assert.deepEqual(errors, []); });
    await ctx.close();
  });

  /* An answer is being checked: (1) the student types more, the verdict is wrong: Check is on at once for the unsent text; (2) the student
     leaves: the verdict lands on its own question, and coming back (before or after it lands) shows what a reload shows. Num, multi and mc use the
     server's real reply (graded first, then held); proof is a fake reply (no grader here). `sent` = the /check bodies of this page */
  const KIND = {
    num: { code: "CALC1_DRN1", box: "#ans", go: "#ansGo", bad: "3", good: "4", more: "35" },
    multi: { code: "CALC1_DRM1", box: '#q .part[data-i="0"] .ans', go: '#q .part[data-i="0"] .send', bad: "9", good: "1", more: "95" },
    proof: { code: "CALC1_DRP1", box: "#ans", go: "#ansGo", bad: "First proof.", good: "First proof.", more: LONG },
    mc: { code: "CALC1_DRQ1", go: "#mcGo" },
  };
  async function gate(page, proof) {   // proof: the fake reply for the proof question
    const sent = [], opens = {}, waits = {};
    await page.route("**/check", async r => {
      const b = r.request().postDataJSON(), res = { contentType: "application/json", body: b.code === "CALC1_DRP1" ? JSON.stringify(proof) : await (await r.fetch()).text() };
      const g = new Promise(ok => { opens[b.code] = ok; }); sent.push(b); waits[b.code]?.();
      await g; await r.fulfill(res).catch(() => {});   // a reloaded page has dropped the request
    });
    if (proof) await page.route("**/state/CALC1_DRP1", r => { const n = sent.some(b => b.code === "CALC1_DRP1"); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong: n ? 3 - proof.triesLeft : 0, done: n && proof.verdict === "correct", gen: 0 }) }); });
    const grading = on => page.waitForFunction(v => document.documentElement.classList.contains("grading") === v, on, { timeout: 8000 });
    return { sent,
      /* more: typed right after the tap (v7: strip.js makes a num / multi box read-only once html.grading is on, 150 ms after it) */
      send: async (sel, box, more) => { const n = sent.length, code = await cur(page), got = new Promise(ok => { waits[code] = ok; }); await page.evaluate(([s, i, v]) => { document.querySelector(s).click(); const e = i && document.querySelector(i); if (e) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } }, [sel, box, more]); await got; assert.equal(sent.length, n + 1); await grading(true); },
      land: async code => { opens[code](); await grading(false); } };
  }
  const look = page => page.evaluate(() => {
    const S = window.__drill.state, txt = e => (e?.textContent || "").replace(/\s+/g, " ").trim().replace(/^(?:qu+a+c+k[!.~?]?(?:\s+qu+a+c+k[!.~?]?)*)\s+\S+\s*/i, "");
    return { tries: S.tries.map(t => [t.part ?? null, t.a, t.v]), left: S.triesLeft, finished: S.finished, closed: document.querySelector("#q").classList.contains("closed"), next: !!document.querySelector("#q .nx"), hint: !!txt(document.querySelector("#fb")),
      box: [...document.querySelectorAll("#q .ff")].map(f => ({ cls: [...f.classList].filter(c => /^(ok|bad|done|lock|shut)$/.test(c)).sort().join(" "), v: f.querySelector(".ans")?.value, off: f.querySelector(".ans")?.disabled, key: f.querySelector(".send")?.disabled, keyHid: f.querySelector(".send")?.hidden, mark: f.querySelector(".vk")?.dataset.v || null })),
      opt: [...document.querySelectorAll("#q .opt")].map(o => [o.disabled, /\bright\b/.test(o.className), /\bwrong\b/.test(o.className)]) };
  });
  const elsewhere = page => page.evaluate(() => ({ code: window.__drill.state.code, tries: window.__drill.state.tries.length, vals: [...document.querySelectorAll("#q .ans")].map(x => x.value), marks: document.querySelectorAll("#q .vk, #q .bad, #q .ok, #q .closed, #q .nx").length, fb: document.querySelector("#fb").textContent, toast: document.querySelector(".stem-toast, #toast")?.textContent || "", focus: document.activeElement?.id || document.activeElement?.tagName }));
  async function asAfterReload(page, code, tries) {
    const now = await look(page); assert.equal(now.tries.length, tries, "tries on the page");
    await doneSaved(page, code); await page.reload(); await opened(page, code);
    assert.deepEqual(now, await look(page), "coming back shows what a reload shows");
  }
  const proofReply = right => right ? { verdict: "correct", triesLeft: 3, gen: 0 } : WRONG;
  const flight = {};
  for (const kind of ["num", "multi", "proof"]) {
    const K = KIND[kind];
    flight[`1 ${kind}: more text typed, wrong verdict: Check is on at once and sends the whole text once`] = async page => {
      await openCode(page, K.code); const g = await gate(page, WRONG);
      await page.fill(K.box, K.bad); await g.send(K.go, K.box, K.more); await g.land(K.code);
      const key = await page.$eval(K.go, b => ({ disabled: b.disabled, hidden: b.hidden, cls: b.className }));
      assert.equal(key.disabled, false, "Check is on"); assert.equal(key.hidden, false, "Check is shown"); assert.doesNotMatch(key.cls, /k-(wait|bad)/, "Check is not dimmed");
      assert.equal(await page.$eval(K.box, e => e.value), K.more);
      await skipRetryWait(page); await g.send(K.go);
      assert.equal(g.sent.length, 2, "one tap, one check"); assert.equal(g.sent[1].answer, K.more, "the whole text"); await g.land(K.code);
      assert.equal(await page.evaluate(() => window.__drill.state.tries.length), 2);
    };
    flight[`1 ${kind}: same text as judged: Check stays as it is today`] = async (page, ui) => {
      await openCode(page, K.code); const g = await gate(page, WRONG);
      await page.fill(K.box, K.bad); await g.send(K.go); await g.land(K.code);
      const key = await page.$eval(K.go, b => ({ disabled: b.disabled, hidden: b.hidden }));
      assert.deepEqual(key, ui === "v7" ? { disabled: true, hidden: false } : { disabled: false, hidden: kind === "multi" }, "as before the change");
    };
    flight[`1 ${kind}: more text typed: the 10 s wait is what it is after any wrong answer`] = async page => {
      await openCode(page, K.code); const g = await gate(page, WRONG);
      await page.fill(K.box, K.bad); await g.send(K.go, K.box, K.more); await g.land(K.code);
      const wait = () => page.evaluate(() => window.__drill.state.wait?.until ?? null), until = await wait();
      if (kind !== "num") { assert.equal(until, null, "multi parts and proofs have no wait"); return; }
      const blocked = async () => {   // a tap and Enter: setBusy marks a live check in the same task
        const live = await page.evaluate(([go, box]) => { document.querySelector(go).click(); document.querySelector(box).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); return document.documentElement.hasAttribute("data-check-live") || document.querySelector(go).getAttribute("aria-disabled") !== "true"; }, [K.go, K.box]);
        assert.equal(live, false, "no check starts during the wait"); assert.equal(await wait(), until, "same deadline"); assert.equal(g.sent.length, 1, "nothing sent");
      };
      const span = await page.evaluate(() => window.__drill.state.wait.until - window.__drill.state.wait.t0); assert.equal(span, 10000, "10 s");
      await page.waitForFunction(() => !document.documentElement.hasAttribute("data-check-live"));
      await blocked();
      await jump(page, "fastForward", await page.evaluate(u => u - Date.now() - 2000, until)); await blocked();
      await skipRetryWait(page); assert.equal(await wait(), null); await g.send(K.go);
      assert.equal(g.sent[1].answer, K.more, "after the wait the whole text goes"); await g.land(K.code);
    };
    for (const right of [true, false]) for (const when of ["before", "after"])
      flight[`2 ${kind}: Next during the check, ${right ? "right" : "wrong"}, back ${when} the verdict`] = async page => {
        await openCode(page, K.code); const g = await gate(page, proofReply(right));
        await page.fill(K.box, right ? K.good : K.bad); await g.send(K.go, right ? null : K.box, K.more);
        await arrow(page, "#qnext");
        if (when === "after") { const was = await elsewhere(page); await g.land(K.code); assert.deepEqual(await elsewhere(page), was, "nothing on the other question moves"); }
        await arrow(page, "#qprev"); assert.equal(await cur(page), K.code);
        if (when === "before") await g.land(K.code);
        await page.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 3000 }).catch(() => {});
        assert.equal(await page.$eval(K.box, e => e.value), right ? K.good : K.more, "the box"); assert.equal(await page.$eval(K.box, e => e.disabled), right, "open only when wrong");
        if (right) assert.equal(await draftVal(page, `stem-draft-${K.code}${kind === "multi" ? "#0" : ""}`), null, "a sent answer is no draft");
        else assert.equal(await page.$eval(K.go, b => b.disabled), false, "Check is on for the unsent text");
        await asAfterReload(page, K.code, 1); assert.equal(g.sent.length, 1, "one check");
      };
  }
  for (const when of ["before", "after"]) flight[`2 mc: Next during the check, right, back ${when} the verdict`] = async page => {
    await openCode(page, KIND.mc.code); const g = await gate(page);
    await page.$eval('#q .opt[data-id="a"]', b => b.click()); await g.send(await page.$eval("#q", q => [...q.querySelectorAll("#mcGo, .ch .send")].some(b => b.id === "mcGo")) ? "#mcGo" : '#q .ch[data-id="a"] .send');
    await arrow(page, "#qprev");
    if (when === "after") await g.land(KIND.mc.code);
    await openCode(page, KIND.mc.code);
    if (when === "before") await g.land(KIND.mc.code);
    await asAfterReload(page, KIND.mc.code, 1);
  };
  /* back on the question before its verdict lands: the student is typing or picking, and the verdict must not take that away */
  const caret = page => page.evaluate(() => { const e = document.activeElement; if (!e?.matches?.("#q .ans")) return e?.tagName || null; if (typeof e.selectionStart === "number") return e.selectionStart; const x = getSelection().getRangeAt(0), r = document.createRange(); r.selectNodeContents(e); r.setEnd(x.startContainer, x.startOffset); return r.toString().length; });
  const typeIn = async (page, box, text) => { await page.fill(box, ""); await page.click(box); await page.keyboard.type(text); await page.keyboard.press("ArrowLeft"); assert.equal(await caret(page), text.length - 1); };
  for (const right of [true, false]) flight[`4 multi: back before a ${right ? "right" : "wrong"} verdict on part a, typing in part b: focus, caret and text stay`] = async page => {
    const K = KIND.multi, b = '#q .part[data-i="1"] .ans'; await openCode(page, K.code); const g = await gate(page);
    await page.fill(K.box, right ? K.good : K.bad); await g.send(K.go); await arrow(page, "#qnext"); await arrow(page, "#qprev");
    await typeIn(page, b, "207"); await page.evaluate(s => { window.__lost = 0; document.querySelector(s).addEventListener("blur", () => { window.__lost++; }); }, b);
    await g.land(K.code);
    assert.equal(await caret(page), 2, "focus and caret"); assert.equal(await page.evaluate(() => window.__lost), 0, "the box never loses focus (a phone keyboard stays up)");
    assert.deepEqual(await partVals(page), [right ? K.good : K.bad, "207"]); const l = await look(page); assert.equal(l.box[0].mark, right ? "i-ok" : "i-x", "part a shows its verdict"); assert.equal(l.box[1].mark, null);
    await page.keyboard.type("5"); assert.equal(await page.$eval(b, e => e.value), "2057", "typing goes on"); await asAfterReload(page, K.code, 1);
  };
  flight["4 mc: back before a wrong verdict: the pick made while waiting stays"] = async (page, ui) => {
    const { code } = KIND.mc, opt = id => `#q .opt[data-id="${id}"]`, go = id => ui === "v7" ? "#mcGo" : `#q .ch[data-id="${id}"] .send`; await openCode(page, code); const g = await gate(page);
    await page.click(opt("b")); await g.send(go("b")); await arrow(page, "#qprev"); await openCode(page, code); await page.click(opt("c")); await g.land(code);
    assert.equal(await page.evaluate(() => window.__drill.state.selected), "c"); assert.equal(await page.$eval(opt("c"), o => o.getAttribute("aria-checked")), "true", "the pick stays"); assert.equal(await page.$eval(opt("b"), o => o.disabled && o.classList.contains("wrong")), true, "the judged choice is struck");
    await skipRetryWait(page); await g.send(go("c")); assert.equal(g.sent[1].choice, "c"); await g.land(code); assert.equal((await look(page)).closed, true); await asAfterReload(page, code, 2);
  };
  flight["4 mc: back before a wrong verdict, the judged choice picked again: no pick is left on it"] = async (page, ui) => {
    const { code } = KIND.mc, b = '#q .opt[data-id="b"]'; await openCode(page, code); const g = await gate(page);
    await page.click(b); await g.send(ui === "v7" ? "#mcGo" : '#q .ch[data-id="b"] .send'); await arrow(page, "#qprev"); await openCode(page, code); await page.click(b); await g.land(code);
    assert.equal(await page.evaluate(() => window.__drill.state.selected), null); assert.notEqual(await page.$eval(b, o => o.getAttribute("aria-checked")), "true"); await asAfterReload(page, code, 1);
  };
  for (const kind of ["num", "multi", "proof"]) for (const right of [true, false]) flight[`4 ${kind}: back before a ${right ? "right" : "wrong"} verdict, typing in the same box`] = async (page, ui) => {
    const K = KIND[kind]; await openCode(page, K.code); const g = await gate(page, proofReply(right));
    await page.fill(K.box, right ? K.good : K.bad); await g.send(K.go); await arrow(page, "#qnext"); await arrow(page, "#qprev");
    if (kind === "num" && ui === "v7") { assert.equal(await page.$eval(K.box, e => e.readOnly), true, "v7: the box is read-only while a check runs"); return; }
    await typeIn(page, K.box, K.more); await g.land(K.code);
    if (right) { assert.equal(await page.$eval(K.box, e => e.value), K.good, "closed: the sent answer"); assert.equal(await page.$eval(K.box, e => e.disabled), true); await asAfterReload(page, K.code, 1); return; }
    assert.equal(await page.$eval(K.box, e => e.value), K.more, "the newer text"); assert.equal(await caret(page), K.more.length - 1, "focus and caret");
    assert.deepEqual(await page.$eval(K.go, b => [b.disabled, b.hidden, /k-(wait|bad)/.test(b.className)]), [false, false, false], "Check is on"); await asAfterReload(page, K.code, 1);
    await skipRetryWait(page); await g.send(K.go); assert.equal(g.sent[1].answer, K.more); await g.land(K.code);
  };
  Object.assign(flight, {
    "3 Next, Next, Previous twice while the check runs": async page => {
      const K = KIND.num; await openCode(page, K.code); const g = await gate(page);
      await page.fill(K.box, K.bad); await g.send(K.go); await arrow(page, "#qnext"); await arrow(page, "#qnext"); await arrow(page, "#qprev"); await g.land(K.code); await arrow(page, "#qprev");
      assert.equal(await cur(page), K.code); await asAfterReload(page, K.code, 1);
    },
    "3 a second question answered while the first check runs: each verdict on its own question": async page => {
      const A = KIND.num, B = KIND.multi; await openCode(page, A.code); const g = await gate(page);
      await page.fill(A.box, A.bad); await g.send(A.go); await openCode(page, B.code); await page.fill(B.box, B.good); await page.$eval(B.go, b => b.click());
      assert.equal(g.sent.length, 1, "one check at a time: the page holds the second tap"); await g.land(A.code);
      assert.equal((await look(page)).tries.length, 0); await g.send(B.go); await openCode(page, A.code); await g.land(B.code);
      await asAfterReload(page, A.code, 1); await openCode(page, B.code); await asAfterReload(page, B.code, 1);
    },
    "3 offline while the check runs, after Next: no try, the text is back": async page => {
      const K = KIND.num; await openCode(page, K.code); const h = await hold(page, null);
      await page.fill(K.box, K.bad); await page.$eval(K.go, b => b.click()); await h.sent; await arrow(page, "#qnext"); await arrow(page, "#qprev");
      await page.waitForFunction(() => document.documentElement.classList.contains("grading")); h.release().catch(() => {});
      await page.waitForFunction(() => !document.documentElement.classList.contains("grading"));
      const l = await look(page); assert.equal(l.tries.length, 0); assert.equal(l.box[0].v, K.bad); assert.equal(l.box[0].key, false, "Check is on");
    },
    "3 reload while the check runs: the server's count": async page => {
      const K = KIND.num; await openCode(page, K.code); const g = await gate(page);
      await page.fill(K.box, K.bad); await g.send(K.go); await page.reload(); await opened(page, K.code);
      await page.waitForFunction(() => window.__drill.state.triesLeft === 1, null, { timeout: 8000 });
    },
    "3 the last try is used up while away": async page => {
      const K = KIND.num; await openCode(page, K.code); const g = await gate(page);
      await page.fill(K.box, K.bad); await g.send(K.go); await g.land(K.code); await skipRetryWait(page);
      await page.fill(K.box, "8"); await g.send(K.go); await arrow(page, "#qnext"); await g.land(K.code); await arrow(page, "#qprev");
      assert.equal((await look(page)).closed, true); assert.equal(await draftVal(page, "stem-draft-" + K.code), null); await asAfterReload(page, K.code, 2);
    },
    "3 a redo round left during its check: its verdict stays out of the main record": async page => {
      const K = KIND.num; await openCode(page, "CALC1_DRN2"); await page.evaluate(c => window.stemRedo.set(c, 101), K.code); await openCode(page, K.code); const g = await gate(page);
      await page.fill(K.box, K.good); await g.send(K.go); assert.equal(g.sent[0].round, 101); await page.evaluate(() => window.stemRedo.clear()); await openCode(page, "CALC1_DRN2"); await g.land(K.code);
      assert.equal(await page.evaluate(c => window.stemOffline.doneGet(c), K.code), null);
    },
  });
  /* TQ-6D6E11: pick all, back before the late verdict: the rows are rebuilt, so ticks, fix text and focus have to come through */
  const row = id => `#q .opt[data-id="${id}"]`, fixIn = id => `#q .ch[data-id="${id}"] .fix input`;
  const picks = page => page.$$eval("#q .opt", a => a.filter(o => o.getAttribute("aria-checked") === "true").map(o => o.dataset.id));
  const at = page => page.evaluate(() => { const e = document.activeElement, id = e?.closest("#q .ch")?.dataset.id; return id ? (e.matches("input") ? "fix " : "row ") + id : e?.id || e?.tagName; });
  const tap = async (page, ...ids) => { for (const id of ids) await page.click(row(id)); };
  async function backWhileHeld(page, code, answer) {   // send `answer`, Next, Previous, wait for load()'s /state; the verdict is still held
    await openCode(page, code); const g = await gate(page); await answer(); await g.send("#mcGo"); await arrow(page, "#qnext");
    await page.evaluate(() => { window.__renders = 0; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.matches?.(".choices")) window.__renders++; }).observe(document.querySelector("#q"), { childList: true }); });
    const state = page.waitForResponse(r => r.url().endsWith("/state/" + code));
    await arrow(page, "#qprev"); const res = await state; await res.finished(); const s = await res.json();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await page.evaluate(() => window.__renders), 1, "load() draws once; /state does not repaint while the check is out");
    return g;
  }
  async function late(page, g, code) {   // the held wrong verdict lands: struck row, hint, one check
    await g.land(code);
    await page.waitForSelector(`${row("b")}.wrong:disabled`);
    assert.ok((await page.$eval("#freeze", e => e.textContent)).includes("QUACK"), "the verdict's words show");
    assert.equal(g.sent.length, 1, "one check");
  }
  /* no served question has `fix` any more (serve.py view() and mode.mjs drop it), so prove mode is put on the client's copy */
  async function proveMode(page, ui) {
    await page.route("**/b/BANK_DRB.json", async r => { const j = await (await r.fetch()).json(); j.problems.find(x => x.code === "CALC1_DRA2").fix = { how: "a number" }; await r.fulfill({ json: j }); });
    await page.goto("about:blank"); await openBank(page, ui);
  }
  const sentAB = page => () => tap(page, "a", "b");
  const sentFix = page => async () => { await tap(page, "a", "b", "c", "c", "d", "d"); await page.fill(fixIn("c"), "1"); await page.fill(fixIn("d"), "2"); };
  Object.assign(flight, {
    "5 pick all: ticks made while waiting and row focus stay; the 10 s wait still holds Check": async page => {
      const code = "CALC1_DRA1", g = await backWhileHeld(page, code, sentAB(page)); await tap(page, "c", "d"); await late(page, g, code);
      await page.$eval("#mcGo", b => b.click());
      assert.equal(g.sent.length, 1, "no send inside the wait");
      assert.deepEqual(await page.$eval("#mcGo", b => [b.classList.contains("waiting"), b.getAttribute("aria-disabled")]), [true, "true"], "the wait is on the Check");
      assert.deepEqual(await picks(page), ["c", "d"], "exactly the newer ticks");
      assert.equal(await at(page), "row d"); assert.equal(await page.$eval(row("d"), o => o.tabIndex), 0);
      assert.equal(await page.$eval("#mcGo", b => /k-(wait|bad)/.test(b.className)), false, "Check is not dimmed for unsent ticks");
      await skipRetryWait(page); await g.send("#mcGo"); assert.deepEqual(g.sent[1].choices, ["c", "d"]); await g.land(code);
    },
    "5 pick all: focus on Check stays": async page => {
      const code = "CALC1_DRA1", g = await backWhileHeld(page, code, sentAB(page)); await tap(page, "c", "d"); await page.focus("#mcGo"); await late(page, g, code);
      assert.equal(await at(page), "mcGo"); assert.deepEqual(await picks(page), ["c", "d"]);
    },
    "5 pick all: nothing ticked: the painted ticks stay, focus comes back": async page => {
      const code = "CALC1_DRA1", g = await backWhileHeld(page, code, sentAB(page)); await page.focus(row("c")); await late(page, g, code);
      assert.deepEqual(await picks(page), ["a"]); assert.equal(await at(page), "row c");
    },
    "5 pick all: focus outside the choices is not moved": async page => {
      const code = "CALC1_DRA1", g = await backWhileHeld(page, code, sentAB(page)); await tap(page, "c"); await page.focus("#qprev"); await late(page, g, code);
      assert.equal(await at(page), "qprev"); assert.deepEqual(await picks(page), ["c"]);
    },
    "5 pick all fix: X marks, fix text, fix box focus and caret stay": async (page, ui) => {
      await proveMode(page, ui); const code = "CALC1_DRA2", g = await backWhileHeld(page, code, sentFix(page)); await tap(page, "c", "a", "a", "d", "d");
      await page.fill(fixIn("d"), "8"); await page.click(fixIn("a")); await page.keyboard.type("77"); await page.keyboard.press("ArrowLeft"); await late(page, g, code);
      assert.deepEqual(await picks(page), ["c"]); assert.equal(await at(page), "fix a"); assert.equal(await page.$eval(fixIn("a"), e => e.selectionStart), 1, "caret");
      assert.deepEqual([await page.inputValue(fixIn("a")), await page.inputValue(fixIn("d"))], ["77", "8"]);
      assert.deepEqual(await page.$$eval("#q .opt", a => a.map(o => o.dataset.mark || "")), ["x", "x", "", "x"], "a and d X'd, b struck");
    },
    "5 pick all fix: focus on a Check that comes back off goes to the struck row's fix box": async (page, ui) => {
      await proveMode(page, ui); const code = "CALC1_DRA2", g = await backWhileHeld(page, code, sentFix(page)); await tap(page, "a", "b", "c", "d"); await page.focus("#mcGo"); await late(page, g, code);
      assert.equal(await page.$eval("#mcGo", b => b.disabled), true); assert.equal(await at(page), "fix b"); assert.deepEqual(await picks(page), ["a", "c", "d"]);
    },
    "5 pick all fix: a fix typed again drops the old wrong mark": async (page, ui) => {
      await proveMode(page, ui); const code = "CALC1_DRA2", answer = async () => { await tap(page, "a", "c", "b", "b", "d", "d"); await page.fill(fixIn("b"), "999"); await page.fill(fixIn("d"), "8"); };
      await openCode(page, code); const h = await hold(page, { verdict: "wrong", triesLeft: 1, gen: 0, hint: "QUACK. Add again.", fixWrong: "b" });
      await answer(); await page.$eval("#mcGo", b => b.click()); await h.sent; await arrow(page, "#qnext"); await arrow(page, "#qprev");
      await answer(); await page.fill(fixIn("b"), "4"); await h.release();
      assert.equal(await page.inputValue(fixIn("b")), "4"); assert.equal(await page.$eval(fixIn("b"), e => e.parentElement.classList.contains("bad")), false);
    },
  });
  const ONLY = process.env.DRAFTS_ONLY && new RegExp(process.env.DRAFTS_ONLY);   // one case while debugging
  for (const [ui, width, height] of [["v7", 390, 844], ["v7", 1280, 900], ["off", 390, 844]]) for (const [name, run] of Object.entries(flight)) {
    if (ONLY && !ONLY.test(`${ui} ${width} ${name}`)) continue;
    jobs.push(async () => {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); } catch {} });
    await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await step(`${ui} ${width} in flight ${name}`, async () => { await openBank(page, ui); await run(page, ui); assert.deepEqual(errors, []); });
    await ctx.close();
    });
  }
  await pairs(jobs);

  /* storage cap: newest 24 kept, oldest pruned */
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch {} });
    await ctx.addCookies([{ name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await openBank(page, "v7");
    await step("storage: cap 24 entries, expired pruned", async () => {
      await page.evaluate(() => {
        const now = Date.now();
        for (let i = 0; i < 30; i++) localStorage.setItem(`stem-draft-CALC1_ZZ${String(i).padStart(2, "0")}`, JSON.stringify({ v: "x" + i, t: now - (40 - i) * 1000, r: 0 }));
      });
      await openCode(page, "CALC1_DRN1");
      await page.fill("#ans", "12");
      const ks = await draftKeys(page);
      assert.ok(ks.length <= 24, `draft keys ${ks.length} > 24`);
      assert.ok(ks.includes("stem-draft-CALC1_DRN1"), "new draft kept");
      assert.ok(!ks.includes("stem-draft-CALC1_ZZ00"), "oldest pruned");
    });
    await step("storage: no page errors", async () => assert.deepEqual(errors, []));
    await ctx.close();
  }

  /* private window: every Storage call throws */
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => {
      try {
        for (const m of ["getItem", "setItem", "removeItem", "key", "clear"]) Storage.prototype[m] = function () { throw new DOMException("blocked", "SecurityError"); };
      } catch { /* ignore */ }
    });
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = []; page.on("pageerror", e => errors.push(String(e)));
    await step("private: banks/questions open and drafts do not persist, no errors", async () => {
      await page.goto(`${BASE}/?ui=v7#BANK_DRB`);
      await page.waitForFunction(() => /^CALC1_DR/.test(document.querySelector("#pcode")?.textContent || "") && !document.querySelector("#freeze").hidden, null, { timeout: 10000 });
      await openCode(page, "CALC1_DRN1");
      await page.fill("#ans", "12");
      await arrow(page, "#qnext");
      await arrow(page, "#qprev");
      assert.equal(await cur(page), "CALC1_DRN1");
      assert.equal(await page.$eval("#ans", e => e.value), "", "blocked storage: nothing persisted across nav");
      await page.reload(); await opened(page, "CALC1_DRN1");
      assert.equal(await page.$eval("#ans", e => e.value), "", "blocked storage: nothing persisted across reload");
      await openCode(page, "CALC1_DRM1");
      await page.fill('#q .part[data-i="0"] .ans', "10");
      await page.reload(); await opened(page, "CALC1_DRM1");
      assert.equal(await page.$eval('#q .part[data-i="0"] .ans', e => e.value), "", "blocked storage: multi draft not persisted");
      await openCode(page, "CALC1_DRP1");
      await page.fill("#ans", "Base case n = 1.");
      await page.reload(); await opened(page, "CALC1_DRP1");
      assert.equal(await page.$eval("#ans", e => e.value), "", "blocked storage: proof draft not persisted");
      assert.deepEqual(errors, [], "no page errors with blocked localStorage");
    });
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
}
console.log(failures ? `\n${failures} FAILED` : "\nALL PASS");
process.exit(failures ? 1 : 0);
