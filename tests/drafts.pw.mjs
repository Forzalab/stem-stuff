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
];
writeFileSync(join(banks, "BANK_DRB.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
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
  for (const ui of ["v7", "off"]) for (const [name, run] of Object.entries(during)) {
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
  }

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
