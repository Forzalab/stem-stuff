// BIG PLAN V2 (Tony, Nov 2 23:01): the permanent Cluck box on desktop sugar (>= 720), what it holds and where Ask Cluck lives. Builds on cluck-permanent (V1).
//   idle      before any miss: Cluck's one-line opener + 3 starter chips (What is this asking? / Which formula fits? / Check my setup), the ask field "5 left"
//   chip      a starter sends through the ask pipe (POST /chat, the opener as Cluck's first turn) and counts: "4 left", the chips go, the reply lands in the thread
//   hint      a miss: the LEFT hint box shows the bank's hint (wrong[].hint) and no live peek: no .cl-peek, no "okay, but how?" CTA anywhere
//   tray      the strip tray (drawer under the answer) appears with the hint box and its "Ask Cluck" is reachable at once; a tap puts the cursor in the box's ask field
//   steps     after a right try the "See Cluck's steps" chip is back on the page (V1 lost it)
//   nokey     a question with no Cluck key keeps the box and shows the note (CL_COPY.nokey: COPY-PENDING); no chips
//   latest    a 2nd miss on a numeric item asks /explain again with the NEW value (the box never keeps explaining the first wrong value)
//   guard     phone sugar (393): no starters, no box on load
//   genmiss   every width, matched / generic / freeform miss, tries left or out of tries (MC + freeform): v7 has no tray and no chip;
//             the one Cluck entry is the Ask Cluck button (#cluckBtn) on the phone and Cluck's own column on a wide window;
//             no peek, no "okay, but how?"; out of tries, no "Try again" anywhere
//   focus     ask field: a phone tap draws no orange ring (Tab does), and a finished /chat reply refocuses
//             the field on desktop only (phone: the keyboard must stay closed)
// CV_W=1280,721 (desk) or 393 (phone); default all. run-all splits them: cluck-v2@desk, cluck-v2@phone. Own serve.py + a stub OpenRouter. No page.clock jumps (nothing here waits on time).
//   node tests/cluck-v2.pw.mjs <port> [shots dir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not on time
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8884", BASE = `http://127.0.0.1:${PORT}`;
const W = (process.env.CV_W || "1280,721,393").split(",").map(Number);
const tmp = mkdtempSync(join(tmpdir(), "cv2-")), banks = join(tmp, "banks"), SHOTS = process.argv[3] || tmp;
mkdirSync(banks); mkdirSync(SHOTS, { recursive: true });
const txt = md => [{ type: "text", md }];
const HINT = "Which part of gravity pushes along the ramp?";   // the tail of the bank hint (the page dresses it as "quack. (kaomoji) ...")
const PROBS = [1, 2, 3].map(n => ({ code: `CALC1_CVT${n}`, title: `V2 ${n}`, type: "mc", shuffle: false,
  body: txt(`A 2.0 kg block starts from rest and slides 3.0 m down a frictionless ramp tilted at 30 degrees (${n}). How fast is it moving at the bottom?`), correct: "a",
  choices: ["5.4 m/s", "2.7 m/s", "7.7 m/s", "9.8 m/s"].map((md, i) => ({ id: "abcd"[i], md })),
  wrong: [{ choice: "b", error: "half", hint: "QUACK. " + HINT }],
  saccharine: n === 3 ? { title: `V2 ${n}` } : { title: `V2 ${n}`, key: "Tick: a", slip: { b: "Half of it." } } }));   // CV3: no Cluck key
PROBS.push({ code: "CALC1_CVT4", title: "V2 4", type: "num", answer: "42", body: txt("How many students are in the lab (4)?"),
  saccharine: { title: "V2 4", key: "Tick: 42" } });   // a numeric item: the wrong values are free text
PROBS.push({ ...PROBS[0], code: "CALC1_CVT5", title: "V2 5", starter: "Why a ramp?" });
writeFileSync(join(banks, "BANK_CVT.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
const SHORT = ["Only the part of gravity along the ramp speeds it up.\n", "Tick: a. Egg-cellent."];
const stubPicks = [];
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  if (!body) { res.writeHead(200, { "Content-Type": "application/json" }); res.end("{}"); return; }   // GET /auth/key: a failed reply makes the page ask /health
  const jb = JSON.parse(body);
  const picked = /STUDENT PICKED: ([^\n]*)/.exec(JSON.stringify(jb.messages || []).replace(/\\n/g, "\n"))?.[1];   // the try /explain was asked about
  if (picked && jb.stream) stubPicks.push(picked);
  if (!jb.stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  let i = 0;
  const t = setInterval(() => {
    if (i < SHORT.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: (i === 0 && picked ? `You picked ${picked}.\n` : "") + SHORT[i++] } }] })}\n\n`);
    else { res.end("data: [DONE]\n\n"); clearInterval(t); }
  }, 60);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* v7 (the default look, TQ-F203BB) for the box and the entries; a step about the verdict tray opens the OLD look (OLD): v7 has no tray at all,
   its one entry is Ask Cluck (v7 twin: cluck-btn.pw, "a wrong try unlocks it ... a press opens Cluck") */
const OLD = false;
async function open(w, hash = "#BANK_CVT", v7 = true) {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 852 : 800 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  await ctx.addInitScript(v => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", v ? "v7" : "off"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    window.__idleTrace = { soft: 0, softWithChips: 0, texts: [], maxLen: 0 };
    const note = () => {
      const w = document.querySelector("#cluck .wtext"), st = document.querySelector("#cluck .cl-starters"); if (!w) return;
      const txt = (w.innerText || "").replace(/\s+/g, " ").trim(), n = w.querySelectorAll(".wsoft").length;
      if (n) { window.__idleTrace.soft += n; if (st && !st.hidden && st.querySelectorAll(".cl-starter").length >= 3) window.__idleTrace.softWithChips += n; }
      if (txt) {
        if (window.__idleTrace.texts.at(-1) !== txt && window.__idleTrace.texts.length < 40) window.__idleTrace.texts.push(txt);
        if (txt.length > window.__idleTrace.maxLen) window.__idleTrace.maxLen = txt.length;
      }
    };
    new MutationObserver(note).observe(document, { subtree: true, childList: true, characterData: true }); note();
  }, v7 !== "off" && v7);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  page.chats = []; page.on("request", r => { if (/\/chat$/.test(r.url()) && r.method() === "POST") page.chats.push(JSON.parse(r.postData() || "{}")); });
  await page.goto(BASE + "/?vc=0" + hash);   // vc=0: permanent-box content/budget spec, not the verdict card
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 }).catch(async e => { throw new Error(e.message.split("\n")[0] + " " + JSON.stringify(await page.evaluate(() => ({ h: location.hash, b: window.stemBank && window.stemBank.code, f: document.getElementById("freeze")?.hidden, s: !!document.getElementById("splash") })))); });
  await settled(page);
  return page;
}
const vis = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"), sel);
const boxText = page => page.evaluate(() => document.querySelector("#cluck")?.innerText || "");
/* v7 has one key (#mcGo); the old look (the OLD steps) has a send on each tile */
const send = async (page, id) => page.click(await page.evaluate(() => document.documentElement.classList.contains("ui-v7")) ? "#mcGo" : `#q .ch[data-id="${id}"] .send`);
const wrong = async page => { await skipRetryWait(page); await page.click('.opt[data-id="b"]'); await send(page, "b"); };
const right = async page => { await skipRetryWait(page); await page.click('.opt[data-id="a"]'); await send(page, "a"); };
const num = async (page, v) => { await skipRetryWait(page); await page.fill("#ans", v); await page.press("#ans", "Enter"); };
const streamedPick = (page, v) => page.waitForFunction(v => { const t = document.querySelector("#cluck")?.innerText || "", p = document.querySelector("#fb")?.innerText || ""; return t.includes("You picked " + v + ".") && /Egg-cellent/.test(t + p); }, v, { timeout: 10000 });
const toNum = async page => { await page.evaluate(() => { location.hash = "#CALC1_CVT4"; }); await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_CVT4" && !!document.querySelector("#ans"), null, { timeout: 8000 }); await settled(page, "#q"); };
const streamed = page => page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck")?.innerText || ""), null, { timeout: 10000 });

for (const w of W.filter(w => w >= 720)) {
  await step(`@desk ${w}: idle box = one line + 3 starter chips, "5 left", before any miss`, async () => {
    const page = await open(w);
    const t = await boxText(page);
    assert.match(t, /QUACKK QUACK QUACK\. quack\./, "the one-line opener: " + t);
    const chips = await page.$$eval("#cluck .cl-starters .cl-starter", els => els.filter(e => e.getClientRects().length && !e.closest(".ag-clone")).map(e => e.textContent));
    assert.deepEqual(chips, ["What is this asking?", "Which formula fits?", "Check my setup"], "the 3 starters");
    assert.match(t, /5 left/, "the budget shows: " + t);
    const fit = await page.evaluate(() => {
      const cs = [...document.querySelectorAll("#cluck .cl-starter")].filter(e => !e.closest(".ag-clone")).map(e => e.getBoundingClientRect()), ft = document.querySelector("#cluck .cl-ft").getBoundingClientRect();
      const wt = document.querySelector("#cluck .wtext"), wcs = wt && getComputedStyle(wt), fs = parseFloat(wcs?.fontSize) || 16;
      const raw = (wcs?.getPropertyValue("--w-fade") || "").trim(), m = /^(-?[0-9.]+)(em|rem)?$/.exec(raw);
      const rootF = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const fade = m ? Math.max(0, parseFloat(m[1]) * (m[2] === "rem" ? rootF : fs)) : 4 * fs;   // the same ramp as cluck.js wishFade (TQ-29B85E: --w-fade 4em = 4 * .wtext font-size)
      const bottom = Math.max(...cs.map(r => r.bottom));
      return { bottom, ft: ft.top, gap: ft.top - bottom, fade, fadeRaw: raw, fs, rot: document.querySelector("#rot")?.getBoundingClientRect().height };
    });
    assert.ok(fit.bottom + fit.fade <= fit.ft, `all 3 chips sit clear of the ask field's ${+fit.fade.toFixed(2)}px (${+(fit.fade / fit.fs).toFixed(2)}em) typing fade: gap ${+fit.gap.toFixed(2)}px (${+(fit.gap / fit.fs).toFixed(2)}em) < fade: ` + JSON.stringify(fit));
    await page.screenshot({ path: join(SHOTS, `cv2-idle-${w}.png`) });
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  await step(`@desk ${w}: idle greeting is whole at once—no typing fade while the starter chips show`, async () => {
    const page = await open(w);
    const samples = await page.evaluate(async () => {
      const out = [], t0 = performance.now();
      while (performance.now() - t0 < 500) {
        const st = document.querySelector("#cluck .cl-starters"), wt = document.querySelector("#cluck .wtext");
        const txt = wt ? (wt.innerText || "").replace(/\s+/g, " ").trim() : "";
        out.push({ t: Math.round(performance.now() - t0), chips: !!st && !st.hidden ? st.querySelectorAll(".cl-starter").length : 0,
          wtext: txt, len: txt.length, soft: wt ? wt.querySelectorAll(".wsoft").length : 0, caret: wt ? wt.querySelectorAll(".wcaret").length : 0 });
        await new Promise(r => requestAnimationFrame(r));
      }
      return out;
    });
    const tr = await page.evaluate(() => window.__idleTrace);
    assert.equal(tr.soft, 0, "no typing-fade span ever appeared on the idle greeting during load: " + JSON.stringify(tr));
    assert.equal(tr.softWithChips, 0, "no fade span ever coexisted with the 3 starter chips: " + JSON.stringify(tr));
    assert.ok(tr.texts.length > 0 && tr.texts.every(t => t.length === tr.maxLen), "idle greeting never types in growth steps (all seen DOM texts are full length): " + JSON.stringify(tr));
    assert.ok(samples.length >= 5, "sampled frames: " + samples.length);
    const base = samples[0].wtext;
    assert.ok(base.length > 0, "idle greeting text shown: " + JSON.stringify(samples[0]));
    for (const s of samples) {
      assert.ok(s.chips >= 3, "starter chips stay visible through the idle sample: " + JSON.stringify(s));
      assert.equal(s.soft, 0, "idle greeting never gets typing-fade spans while chips show: " + JSON.stringify(s));
      assert.equal(s.caret, 0, "idle greeting has no typing caret: " + JSON.stringify(s));
      assert.equal(s.wtext, base, "idle greeting never grows/types while chips show (chip check uses the CSS ramp, not max(ramp, newest 3 words)): " + JSON.stringify(s));
    }
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  await step(`@desk ${w}: a starter sends through /chat and counts against the 5`, async () => {
    const page = await open(w);
    await page.click('#cluck .cl-starter:has-text("Which formula fits?")');
    await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .cl-thread")?.innerText || ""), null, { timeout: 10000 });
    assert.equal(page.chats.length, 1, "one /chat call");
    const h = page.chats[0].history;
    assert.equal(h.at(-1).content, "Which formula fits?", "the chip's text is the student's turn");
    assert.equal(h[0].role, "assistant", "Cluck's opener is the first turn");
    assert.match(page.chats[0].code, /^CALC1_CVT1$/, "this question's code");
    const t = await boxText(page);
    assert.match(t, /4 left/, "5 -> 4: " + t);
    assert.ok(!(await vis(page, "#cluck .cl-starter")), "the chips go after one is used");
    await page.context().close();
  });
  await step(`@desk ${w}: after a miss the left hint box is the bank hint, no live peek, no "okay, but how?"; the opener+chips give way to the stream`, async () => {
    const page = await open(w);
    await wrong(page); await streamed(page);
    const fb = await page.evaluate(() => document.querySelector("#fb")?.innerText || "");
    assert.ok(fb.includes(HINT), "the bank hint is in the left hint box: " + fb);
    assert.ok(!fb.includes("Egg-cellent") && !fb.includes("ramp speeds"), "no live stream in the hint box: " + fb);
    assert.ok(!(await vis(page, ".cl-peek, .cl-cta")), "no peek, no 'okay, but how?' CTA");
    const t = await boxText(page);
    assert.ok(!/Ask me anything/.test(t) && !(await vis(page, "#cluck .cl-starter")), "the idle opener and chips are gone: " + t);
    await page.screenshot({ path: join(SHOTS, `cv2-miss-${w}.png`) });
    await page.context().close();
  });
  await step(`@desk ${w}: a 2nd miss on a numeric item explains the NEW value, not the first`, async () => {
    const page = await open(w); await toNum(page);
    stubPicks.length = 0;
    await num(page, "3"); await streamedPick(page, "3");
    await num(page, "7");
    await page.waitForFunction(() => (document.querySelector("#cluck")?.innerText || "").includes("You picked 7."), null, { timeout: 10000 });
    const t = await page.evaluate(() => document.querySelector("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "");   // TQ-BD99C4: reply 1 stays, above; the live box is the new one
    assert.match(t, /You picked 7/, "the new box has the new reply: " + t);
    assert.ok(!t.includes("You picked 3"), "the box still explains the first miss: " + t);
    assert.match(await page.evaluate(() => document.querySelector("#cluck #clTabEP > .msg.cl-old .wtext")?.textContent || ""), /You picked 3/, "reply 1 is kept");
    assert.deepEqual(stubPicks.filter(x => /^(3|7)$/.test(x)), ["3", "7"], "/explain was asked about each miss, newest last: " + stubPicks);
    await page.context().close();
  });
  await step(`@desk ${w}: a check with no verdict is no try: the reply to the next wrong one stands after a reload, no second /explain`, async () => {
    const page = await open(w); await toNum(page);
    let asked = 0; page.on("request", r => { if (/\/explain$/.test(r.url())) asked++; });
    await page.route("**/check", r => r.fulfill({ status: 500, body: "" }));
    await num(page, "7"); await page.waitForFunction(() => window.__drill.state.tries.at(-1)?.v === "pending", null, { timeout: 8000 });
    await page.unroute("**/check"); await num(page, "7"); await streamedPick(page, "7");
    await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck-thread") || ""), null, { timeout: 8000 });
    await page.reload(); await page.waitForFunction(() => window.__drill?.state?.tries.length === 1, null, { timeout: 10000 }); await settled(page);
    assert.match(await page.evaluate(() => document.querySelector("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || ""), /You picked 7/, "the reply is back");
    assert.equal(asked, 1, "no second /explain");
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  await step(`@desk ${w}: the tray appears with the hint box, Ask Cluck in it, a tap lands in the box's ask field`, async () => {
    const page = await open(w, "#BANK_CVT", OLD);
    await wrong(page);
    await page.waitForSelector(".vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
    const lab = await page.textContent(".vdrawer .wchip");
    assert.match(lab, /Ask Cluck/, "the tray's chip: " + lab);
    await streamed(page);
    await page.click(".vdrawer .wchip");
    await page.waitForFunction(() => document.activeElement?.matches?.("#cluck .ask textarea"), null, { timeout: 3000 });
    assert.ok(await page.evaluate(() => window.stemCluckOpen()), "the box is still open");
    await page.context().close();
  });
  await step(`@desk ${w}: right after a miss, "See Cluck's steps" is on the page`, async () => {
    // OLD LOOK until TQ-715051 is cured: red on v7 (no way to Cluck's steps); its cure PR puts this back on v7
    const page = await open(w, "#BANK_CVT", "off");
    await wrong(page); await streamed(page);
    await right(page);
    await page.waitForFunction(() => [...document.querySelectorAll(".cue-ok, .vdrawer .wchip")].some(e => e.getClientRects().length && /steps/i.test(e.textContent)), null, { timeout: 6000 });
    await page.context().close();
  });
  await step(`@desk ${w}: right on the first try, the chip is there too`, async () => {
    // OLD LOOK until TQ-715051 is cured: red on v7 (no way to Cluck's steps); its cure PR puts this back on v7
    const page = await open(w, "#BANK_CVT", "off");
    await right(page);
    await page.waitForFunction(() => [...document.querySelectorAll(".cue-ok, .vdrawer .wchip")].some(e => e.getClientRects().length && /steps/i.test(e.textContent)), null, { timeout: 6000 });
    await page.context().close();
  });
  await step(`@desk ${w}: a question with no Cluck key keeps the box and the note (COPY-PENDING)`, async () => {
    const page = await open(w);
    await page.evaluate(() => { location.hash = "#CALC1_CVT3"; });
    await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_CVT3", null, { timeout: 8000 });
    await page.waitForSelector("#work.cl-on #cluck", { state: "visible", timeout: 5000 });
    await settled(page, "#work");
    assert.ok(await vis(page, "#work.cl-on #cluck"), "the box stays");
    const t = await boxText(page);
    assert.match(t, /can't help on this one yet/, "the note: " + t);
    assert.doesNotMatch(t, /404/, "no 404 in the note: " + t);
    assert.ok(!(await vis(page, "#cluck .cl-starter")), "no chips without a key");
    await page.screenshot({ path: join(SHOTS, `cv2-nokey-${w}.png`) });
    await page.context().close();
  });
}
for (const w of W.filter(w => w < 720)) {
  await step(`@phone ${w}: no starters, no box on load`, async () => {
    const page = await open(w);
    assert.ok(!(await vis(page, "#cluck, .cl-starter")), "nothing of the box on load");
    await wrong(page);
    await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000 });
    assert.ok(!(await vis(page, ".cl-starter")), "no starters on a phone");
    await page.context().close();
  });
  await step(`@phone ${w}: a 2nd miss on a numeric item asks about the NEW value too`, async () => {
    const page = await open(w); await toNum(page);
    stubPicks.length = 0;
    await num(page, "3");
    await page.waitForFunction(() => /You picked 3\./.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000 });
    await num(page, "7");
    await page.waitForFunction(() => /You picked 7\./.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000 });
    assert.deepEqual(stubPicks.filter(x => /^(3|7)$/.test(x)), ["3", "7"], "/explain per miss: " + stubPicks);
    await page.context().close();
  });
}
for (const w of W) {
/* Tony, Nov 3 19:31: "the tray ARE ALLOWED to overlay elements": it may lie over the rows below the pick, but opening it and dismissing it move nothing (no room is kept, none is left behind) */
await step(`@${w < 720 ? "phone" : "desk"} ${w}: wrong MC pick -> tray -> dismiss: no row moves, no gap is left between the picked row and the next (Tony's D / E shot)`, async () => {
  const page = await open(w, "#BANK_CVT", OLD);
  const tops = () => page.evaluate(() => [...document.querySelectorAll("#q .opt")].map(o => [o.dataset.id, Math.round(o.getBoundingClientRect().top + scrollY)]));
  const t0 = await tops();
  await wrong(page);
  await page.waitForSelector(".vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
  await settled(page, ".vdrawer");                                    // the drawer's slide (380 ms) settles
  assert.deepEqual(await tops(), t0, "opening the tray moved a row");
  await page.click(".vdrawer:not([hidden]) .vd-x"); await settled(page, ".vdrawer");
  assert.deepEqual(await tops(), t0, "dismissing the tray left a gap / moved a row");
  await page.context().close();
});
}
// Tony Nov 3 19:35: "when clicking on Ask Cluck the first time, it DISMISSES the box instead": the FIRST tap on the tray's chip opens Cluck (never closes the
// tray or the box), at every width, whether or not the reply has streamed yet.
for (const w of W) for (const early of [true, false]) {
  await step(`@${w < 720 ? "phone" : "desk"} ${w}: the first tap on the tray's Ask Cluck opens Cluck${early ? " (before the reply streamed)" : ""}, the tray stays`, async () => {
    const page = await open(w, "#BANK_CVT", OLD);
    await wrong(page);
    await page.waitForSelector(".vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
    if (!early) await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });   // the stub's reply has streamed by now (the closed phone sheet shows no text to wait on, its cache does)
    await settled(page, ".vdrawer");
    await page.click(".vdrawer .wchip");
    await page.waitForFunction(() => { const e = document.querySelector("#cluck"); return !!window.stemCluckOpen() && !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }, null, { timeout: 5000 });
    const g = await page.evaluate(() => ({ open: !!window.stemCluckOpen(), cl: (() => { const e = document.querySelector("#cluck"); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; })(), tray: !!document.querySelector(".vdrawer:not([hidden])") }));
    assert.ok(g.open && g.cl, "the first tap did not open Cluck: " + JSON.stringify(g));
    await page.context().close();
  });
}
// GENMISS (Tony Nov 3 16:13, "a generic error still show 'ok but how' when it should show a tray with the cluck button ONLY (one entry)"): on EVERY wrong try, at every width,
// matched (wrong[] hint) or generic (a value no wrong[] row names), the only Cluck entry is the tray's Ask Cluck chip. No peek card, no "okay, but how?" anywhere.
const generic = async page => { await skipRetryWait(page); if (await page.locator('.vdrawer:not([hidden]) .vd-x').count()) await page.click('.vdrawer:not([hidden]) .vd-x'); if (await page.locator('#toast.on').count()) await page.click('#toast.on'); await page.click('.opt[data-id="c"]');   // the one-time tray tip (a tap closes it)
     // the tray may lie over the rows (Tony, Nov 3 19:31): dismiss it first
   await page.click("#mcGo"); };
const numMiss = async page => { await toNum(page); await num(page, "7"); };
const mcOut = async page => { await wrong(page); await page.waitForFunction(() => window.__drill.state.tries.length >= 1, null, { timeout: 5000 }); await generic(page); };
const numOut = async page => { await numMiss(page); await page.waitForFunction(() => window.__drill.state.tries.length >= 1, null, { timeout: 5000 }); await num(page, "8"); };
for (const w of W) for (const [kind, miss] of [["matched", wrong], ["generic", generic], ["freeform", numMiss], ["mc out-of-tries", mcOut], ["freeform out-of-tries", numOut]]) {
  await step(`@${w < 720 ? "phone" : "desk"} ${w}: a ${kind} miss: no second Cluck entry: Ask Cluck on a phone, his own column on a wide window (no tray chip, no peek, no "okay, but how?")`, async () => {
    const page = await open(w);
    await miss(page);
    await page.waitForFunction(() => window.__drill.state.tries.length >= 1, null, { timeout: 5000 });
    await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000 }).catch(() => { /* the stream may be off; the entries are what is asserted */ });
    await settled(page, "#q");
    const g = await page.evaluate(() => {
      const shown = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
      const ent = [...document.querySelectorAll(".wchip, .cl-cta, .cl-peek, .cue-chip, #clBack, .vdrawer")].filter(shown);
      return { ent: ent.map(e => (e.className + ":" + (e.textContent || "").trim().replace(/\s+/g, " ")).slice(0, 60)), btn: [...document.querySelectorAll("#cluckBtn")].filter(shown).map(e => e.textContent.replace(/\s+/g, " ").trim()),
        box: [...document.querySelectorAll("#work.cl-on #cluck")].filter(shown).length, body: document.body.innerText };
    });
    assert.deepEqual(g.ent, [], "no old entry: " + JSON.stringify(g.ent));
    if (w < 720) assert.deepEqual(g.btn, ["Ask Cluck"], "one Ask Cluck button: " + JSON.stringify(g));
    else assert.deepEqual([g.btn, g.box], [[], 1], "the column, no button: " + JSON.stringify({ btn: g.btn, box: g.box }));
    assert.ok(!/okay, but how/i.test(g.body), "'okay, but how?' is on the page");
    if (kind === "matched") assert.ok(g.body.includes(HINT), "the bank hint stays in the left hint card");
    if (/out-of-tries/.test(kind)) assert.ok(!/try again/i.test(g.body), "a locked question offers no Try again: " + (g.body.match(/.{0,60}try again.{0,30}/i) || [""])[0]);
    await page.context().close();
  });
}
// ask-field focus (TQ-FAE85A/TQ-50B051): the /chat mock is serve.py + the stub above.
const askSel = "#cluck .ask textarea", formSel = "#cluck .ask.ag";
const chatDone = page => page.waitForFunction(() => {
  const f = document.querySelector("#cluck .ask.ag"), send = f?.querySelector(".send"), ta = f?.querySelector("textarea");
  return /Egg-cellent/.test(document.querySelector("#cluck .cl-thread")?.innerText || "") && !document.querySelector("#cluck")?.classList.contains("wbusy") && send && !send.disabled && ta && !ta.disabled;
}, null, { timeout: 10000 });
const pw_ = W.find(w => w < 720);
if (pw_) await step(`@phone ${pw_}: tap focus draws no orange ring, Tab does, and a finished reply does not refocus the field`, async () => {
  const page = await open(pw_, "#BANK_CVT", true);
  await toNum(page); await num(page, "7");
  await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000 });
  await page.evaluate(() => window.stemClOpen("explain", null));
  await page.waitForFunction(sel => { const f = document.querySelector("#cluck .ask.ag"), ta = document.querySelector(sel); return f && ta && !ta.disabled && ta.getClientRects().length && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep"); }, askSel, { timeout: 12000 });
  await page.tap(askSel);
  await page.waitForFunction(sel => document.activeElement?.matches?.(sel), askSel, { timeout: 3000 });
  const tapOutline = await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).outlineStyle, formSel);
  assert.equal(tapOutline, "none", "tap focus must not draw the orange ring: " + tapOutline);
  const prev = await page.evaluate(sel => {
    const ta = document.querySelector(sel);
    const els = [...document.querySelectorAll("#cluck button:not([disabled]), #cluck textarea:not([disabled]), #cluck a[href], #cluck [tabindex]")]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none" && !e.closest("[inert]") && e.tabIndex >= 0);
    const p = els[els.indexOf(ta) - 1];
    if (!p) return "";
    p.focus({ preventScroll: true });
    return p.className || p.tagName;
  }, askSel);
  assert.ok(prev, "no previous focusable control to Tab from");
  await page.keyboard.press("Tab");
  await page.waitForFunction(sel => document.activeElement?.matches?.(sel), askSel, { timeout: 3000 });
  const kbOutline = await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).outlineStyle, formSel);
  assert.equal(kbOutline, "solid", "Tab focus must draw the orange ring: " + kbOutline + " (prev=" + prev + ")");
  await page.keyboard.type("why?");
  await page.keyboard.press("Enter");
  await chatDone(page);
  assert.equal(page.chats.length, 1, "one /chat call");
  const focused = await page.evaluate(sel => document.activeElement?.matches?.(sel), askSel);
  assert.equal(focused, false, "phone: the field refocused after the reply (the keyboard would pop back up)");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});
const dw_ = W.find(w => w >= 720);
if (dw_) await step(`@desk ${dw_}: a finished reply refocuses the ask field (desktop keeps today's behaviour)`, async () => {
  const page = await open(dw_, "#BANK_CVT", true);
  await toNum(page); await num(page, "7"); await streamed(page);
  assert.equal(await page.locator("#cluck .cl-copyrow, #cluck .cl-copy, #cluck .cl-copied, #cluck [aria-label='Copy reply']").count(), 0, "no Copy button on a finished reply");
  await page.waitForFunction(sel => { const f = document.querySelector("#cluck .ask.ag"), ta = document.querySelector(sel); return f && ta && !ta.disabled && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep"); }, askSel, { timeout: 12000 });
  await page.click(askSel);
  await page.waitForFunction(sel => document.activeElement?.matches?.(sel), askSel, { timeout: 3000 });
  const deskClickOutline = await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).outlineStyle, formSel);
  assert.equal(deskClickOutline, "none", "E-TEST-52 desk: click focus must not draw the ring: " + deskClickOutline);
  const deskPrev = await page.evaluate(sel => {
    const ta = document.querySelector(sel);
    /* G2: .cl-verify moved to the footer, so in this short panel state the ask field can be the first focusable
       in #cluck; walk the document order instead so the Tab-focus ring check still starts from a real prior control. */
    const els = [...document.querySelectorAll("button:not([disabled]), textarea:not([disabled]), a[href], [tabindex]")]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none" && !e.closest("[inert]") && e.tabIndex >= 0);
    const p = els[els.indexOf(ta) - 1];
    if (!p) return "";
    p.focus({ preventScroll: true });
    return p.className || p.tagName;
  }, askSel);
  assert.ok(deskPrev, "E-TEST-52 desk: no previous focusable control to Tab from");
  await page.keyboard.press("Tab");
  await page.waitForFunction(sel => document.activeElement?.matches?.(sel), askSel, { timeout: 3000 });
  const deskKbOutline = await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).outlineStyle, formSel);
  assert.equal(deskKbOutline, "solid", "E-TEST-52 desk: Tab focus must draw the orange ring: " + deskKbOutline + " (prev=" + deskPrev + ")");
  await page.keyboard.type("why?");
  await page.keyboard.press("Enter");
  await chatDone(page);
  await page.waitForFunction(sel => document.activeElement?.matches?.(sel), askSel, { timeout: 3000 });
  assert.equal(page.chats.length, 1, "one /chat call");
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});
/* the free chip's reply ends after a graded try made a new wish: the number is still the server's (spent starter = 5, limit = closed) */
for (const [name, want, reply] of [["fails", /5 left/, { status: 200, contentType: "text/plain", body: '\x1e{"error":"S-AAAAA","why":"upstream"}\n' }], ["is the limit", /wound down/, { status: 429, contentType: "application/json", body: '{"error": "limit"}' }]])
  if (dw_) await step(`@desk ${dw_}: a try graded while the free chip's reply runs, then the reply ${name}: the count is the server's`, async () => {
    const page = await open(dw_, "#BANK_CVT", true);
    await page.evaluate(() => { location.hash = "#CALC1_CVT5"; }); await page.waitForFunction(() => document.querySelector("#cluck .cl-starter")?.textContent === "FreeWhy a ramp?", null, { timeout: 8000 }); await settled(page, "#q");
    let end, sent; const held = new Promise(r => { end = r; }), asked = new Promise(r => { sent = r; });
    await page.route("**/chat", async r => { sent(); await held; await r.fulfill(reply); });
    await page.click("#cluck .cl-starter"); await asked;
    await wrong(page); await page.waitForFunction(() => window.__drill.state.tries.length === 1, null, { timeout: 5000 });
    end(); await page.waitForFunction(() => !document.querySelector("#cluck").classList.contains("wbusy"), null, { timeout: 8000 });
    await settled(page, "#cluck .cl-fi");
    assert.match(await page.evaluate(() => document.querySelector("#cluck .cl-fi").textContent), want);
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
/* the page counts as the server does: a free ask that never left the device is not spent; one sent with no answer may be, so it stays spent */
for (const [name, tag] of [["with no net is never sent: Free is back and the next one is free", true], ["is sent and the line breaks: no Free, as the server may have counted it", false]])
  if (dw_) await step(`@desk ${dw_}: the free chip ${name}`, async () => {
    const page = await open(dw_, "#BANK_CVT", true), chip = () => page.evaluate(() => document.querySelector("#cluck .cl-starters:not([hidden]) .cl-starter")?.textContent);
    await page.evaluate(() => { location.hash = "#CALC1_CVT5"; }); await page.waitForFunction(() => document.querySelector("#cluck .cl-starter")?.textContent === "FreeWhy a ramp?", null, { timeout: 8000 }); await settled(page, "#q");
    if (tag) await page.context().setOffline(true); else await page.route("**/chat", r => r.abort("connectionreset"));
    await page.click("#cluck .cl-starter");
    await page.waitForFunction(() => /Oops, didn't load/.test(document.querySelector("#cluck .cl-thread")?.textContent || "") && !document.querySelector("#cluck").classList.contains("wbusy"), null, { timeout: 8000 });
    await page.context().setOffline(false); await page.unroute("**/chat"); await settled(page, "#cluck .cl-fi");
    assert.equal(await chip(), (tag ? "Free" : "") + "Why a ramp?", "the chip after the failure");
    await page.click("#cluck .cl-starter"); await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .cl-thread")?.textContent || "") && !document.querySelector("#cluck").classList.contains("wbusy"), null, { timeout: 10000 });
    assert.deepEqual([!!page.chats.at(-1).starter, await page.evaluate(() => document.querySelector("#cluck .cl-fi .left").textContent)], tag ? [true, "5 left"] : [false, "4 left"], "starter sent, count");
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
await browser.close(); srv.kill(); stub.close();
console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
