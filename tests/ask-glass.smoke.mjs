// ASK-GLASS smoke (Nov 22): Cluck's ask field as the R3 glass Ask bar, plus the pre-try rules, under html.ui-v7, at 390 and 1280:
//   (i)   before a try the Ask Cluck button has no data-st="first" and no aria-disabled (no note); the box shows the locked strip "Available after your first try." (44px, input disabled)
//   (ii)  a bank item with `starter` shows ONE chip (the "Free" tag + its text) that sends POST /chat {starter:true} with history length 2, last entry = the text; no /explain before a try;
//         an item without `starter` keeps the 3 generic chips
//   (iii) after a graded try the bar is 56px (radius 20, the panel's width less the inset: 12px in the side column, --cl-in on the phone, no cap) and the input is enabled
//   (v)   TQ-EE2ECF: after a reload the saved graded tries unlock the bar (multi with 1 / 3 wrong tries, single with 1), it takes text, also after Next + Previous; no try, or a neighbour never tried = still locked
//   (iv)  typing sets the send button .on (the tangerine circle), clearing takes it off
//   gecko Firefox UA (engine 'gecko'): no lens, no copy of the reply, the bar is ag-frost (backdrop-filter blur(16px) saturate(1.5)); gate dim keeps ag-solid
//   think from the tap on a send (the locked strip's free starter chip AND the ready bar) until the first reply text, the bar wears the thinking sign (.think: ring opacity > .5 + glow), in lens / frost (gecko UA) / solid (fx-dim) and reduced motion
//   off   with ?ui=off nothing of the glass bar exists
//   repro the bug-log repro, RED on origin/main (button data-st="first" while the desktop Cluck box is open before a try), GREEN here:   node tests/ask-glass.smoke.mjs 8890 repro
// Own serve.py + a throwaway bank; /explain and /chat are stubbed in the page (no LLM).   node tests/ask-glass.smoke.mjs [port] [repro]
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
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8890", BASE = `http://127.0.0.1:${PORT}`, ONLY = process.argv[3] || "";
const TMP = mkdtempSync(join(tmpdir(), "askglass-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const STARTER = "Why does the torque use sin here?";
const P = (n, extra) => ({ code: `CALC1_AG${n}`, title: `AG ${n}`, type: "num", answer: "42", body: [{ type: "text", md: `How many students are in the lab (${n})? Say it as a number.` }],
  saccharine: { title: `AG ${n}`, key: "Tick: 42" }, ...extra });
const MULTI = P(3, { type: "multi", tries: 3, answer: undefined, parts: ["a", "b", "c"].map((label, i) => ({ label, prompt: `Part ${label}.`, type: "num", answer: String(i + 1) })) });
writeFileSync(join(BANKS, "BANK_AGL.json"), JSON.stringify({ v: 20261022, problems: [P(1, { starter: STARTER }), P(2, {}), MULTI, P(4, {})] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  if (ONLY && !name.includes(ONLY)) return;
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
let browser;
try { browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true }); }
catch { browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true, executablePath: "/opt/pw-browsers/chromium" }); }
const TA = "#cluck .ask textarea", SEND = "#cluck .ask .send", FORM = "#cluck .cl-fi .ask";   // .cl-fi is the slot clAsk fills (ask field or done row); pointing at the slot waits for the real form, not any .ask in the footer
const onQ = (page, n) => page.waitForFunction(c => !document.getElementById("splash") && document.querySelector("#pcode")?.textContent === c && window.__drill?.state?.code === c, "CALC1_AG" + n, { timeout: 15000 });
// a page on the bank's item n (ui: "?ui=v7" or "?ui=off"): /explain and /chat are stubbed, /chat bodies are kept in page.chats, /explain calls in page.explains
async function open(w, n = 1, ui = "?ui=v7") {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.chats = []; page.explains = 0;
  page.on("pageerror", e => page.errs.push(String(e)));
  await page.route("**/chat", r => { page.chats.push(JSON.parse(r.request().postData() || "{}")); r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Quack. Because six times seven is forty-two.\n" }); });
  await page.route("**/explain", r => { page.explains++; r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }); });
  await page.goto(`${BASE}/${ui}#BANK_AGL`);
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
  if (n > 1) { await page.evaluate(n => { location.hash = "#CALC1_AG" + n; }, n); await onQ(page, n); }
  else await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_AG1", null, { timeout: 8000 });
  await settled(page);
  return page;
}
const btn = page => page.evaluate(() => { const b = document.getElementById("cluckBtn"); return b && { st: b.dataset.st || null, aria: b.getAttribute("aria-disabled"), why: document.getElementById("cluckWhy")?.textContent || "", label: b.getAttribute("aria-label") }; });
// Cluck's box before a try: on desktop it is open from the first paint, on a phone the button opens the sheet
async function showBox(page, w) { if (w < 500) await page.click("#cluckBtn"); await page.waitForSelector(FORM, { state: "visible", timeout: 8000 }); await settled(page, "#cluck"); }
const form = page => page.evaluate(sel => { const f = document.querySelector(sel); if (!f) return null; const r = f.getBoundingClientRect(), cs = getComputedStyle(f), t = f.querySelector("textarea"), s = f.querySelector(".send");
  return { h: r.height, w: r.width, rad: parseFloat(cs.borderTopLeftRadius), col: parseFloat(getComputedStyle(document.getElementById("cluck")).borderTopLeftRadius), inL: r.left - document.getElementById("cluck").getBoundingClientRect().left, inR: document.getElementById("cluck").getBoundingClientRect().right - r.right, locked: f.classList.contains("locked"), busy: f.classList.contains("opening") || f.classList.contains("sweep"), disabled: t.disabled, on: s.classList.contains("on"),
    txt: f.querySelector(".g-lock .txt")?.textContent || "", clone: !!f.querySelector(".g-copy .ag-clone"), solid: f.classList.contains("ag-solid"), frost: f.classList.contains("ag-frost"), filt: f.querySelector(".g-copy").style.filter }; }, FORM);
const wrongTry = async (page, w) => {
  await page.click("#ans"); await page.keyboard.type("7"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 10000 });
  if (w < 500) await page.evaluate(() => window.stemClOpen("explain", null)); else await page.evaluate(() => window.stemCluckAsk.enter());   // L2: desktop hides #cluckBtn (Cluck's column is already there); enter() is the action a button press ran
  await page.waitForFunction(sel => { const f = document.querySelector(sel), t = f && f.querySelector("textarea"); return !!t && !t.disabled && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep"); }, FORM, { timeout: 12000 });
  await page.waitForTimeout(700); // keep: the unlock spring (44 -> 56) and the glass re-applied at the new size settle
};

for (const w of [390, 1280]) {
  await step(`${w} repro: the Ask Cluck button before a try is ready (no data-st="first", no aria-disabled) while Cluck's box is open`, async () => {
    const page = await open(w);
    try {
      if (w >= 720) await page.waitForSelector("#cluck", { state: "visible", timeout: 8000 });   // the desktop box is open from the first paint (the old bug: first state + an open box)
      const b = await btn(page); assert.ok(b, "no #cluckBtn");
      assert.notEqual(b.st, "first", "data-st is still 'first'"); assert.equal(b.st, "ready"); assert.equal(b.aria, null, "aria-disabled before a try");
    } finally { await page.context().close(); }
  });
  await step(`${w} (i): no note; a press opens the box on the locked strip "Available after your first try." (44px, input disabled), no /explain`, async () => {
    const page = await open(w);
    try {
      const b = await btn(page); assert.equal(b.why, "", "a note: " + b.why); assert.equal(b.label, "Ask Cluck");
      if (w < 500) await page.click("#cluckBtn");   // L2: phones keep the press
      else {
        const h = await page.evaluate(() => { const b = document.getElementById("cluckBtn"); return { side: document.documentElement.classList.contains("side"), display: b && getComputedStyle(b).display, offset: !!(b && b.offsetParent) }; });
        assert.ok(h.side && h.display === "none" && !h.offset, "desktop (html.ui-v7.side): Ask Cluck is not displayed: " + JSON.stringify(h));
        await page.evaluate(() => window.stemCluckAsk.enter());   // L2: enter() is the action a button press ran (Cluck's column is already there)
      }
      await page.waitForSelector(FORM, { state: "visible", timeout: 8000 }); await settled(page, "#cluck");
      const f = await form(page); assert.ok(f.locked, "the bar is not locked"); assert.equal(f.txt, "Available after your first try.");
      assert.ok((w >= 720 ? f.inL <= 13 && f.inR <= 13 : Math.abs(f.inL - 20) <= 1 && Math.abs(f.inR - 20) <= 1) && Math.abs(f.inL - f.inR) <= 1.5, "the locked strip is inset " + f.inL + " / " + f.inR + " from the panel sides");   // side column (Tony Nov 28): nearly the panel's full width; phone (Tony Dec 28): one edge with header and body, --cl-in = 20 at root 16
      assert.ok(Math.abs(f.h - 44) <= 1.5, "strip height " + f.h); assert.ok(Math.abs(f.rad - (w >= 720 ? Math.max(12, f.col - 12) : 14)) <= .5, "strip radius " + f.rad + " column " + f.col)   // desktop side column: concentric = the column radius (--r-card, 25) - the 12 inset, floor 12 (ask-glass.css --ask-r); assert.equal(f.disabled, true, "the field is not disabled");
      assert.equal(await page.evaluate(sel => { const t = document.querySelector(sel); t.focus(); return document.activeElement === t; }, TA), false, "the locked field took focus");
      assert.equal(page.explains, 0, "an /explain call before a try");
      if (w >= 720) assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("cl-starter")), true, "the press did not focus the chip");
      assert.deepEqual(page.errs, []);
    } finally { await page.context().close(); }
  });
  await step(`${w} (ii): a bank with a starter: ONE "Free" chip; a tap sends /chat {starter:true}, history 2, last = its text`, async () => {
    const page = await open(w);
    try {
      await showBox(page, w);
      const chips = await page.$$eval("#cluck > .cl-bd .cl-starter", els => els.filter(e => e.getClientRects().length).map(e => ({ t: e.textContent, free: e.querySelector(".free")?.textContent })));
      assert.deepEqual(chips, [{ t: "Free" + STARTER, free: "Free" }], JSON.stringify(chips));
      await page.click("#cluck > .cl-bd .cl-starter");
      await page.waitForFunction(() => /forty-two/.test(document.querySelector("#cluck > .cl-bd .cl-thread")?.innerText || ""), null, { timeout: 10000 });
      assert.equal(page.chats.length, 1); const c = page.chats[0];
      assert.equal(c.starter, true, "starter flag"); assert.equal(c.history.length, 2, "history length"); assert.equal(c.history.at(-1).content, STARTER); assert.equal(c.history.at(-1).role, "user");
      assert.equal(page.explains, 0, "an /explain call before a try");
      assert.equal(await page.evaluate(() => [...document.querySelectorAll("#cluck > .cl-bd .cl-starter")].some(e => e.getClientRects().length)), false, "the chip stays after it is used");
      assert.equal((await form(page)).locked, true, "the strip stays locked after the free ask");
    } finally { await page.context().close(); }
  });
  await step(`${w} (ii): a bank item without a starter keeps the 3 generic chips (no starter flag)`, async () => {
    const page = await open(w, 2);
    try {
      await showBox(page, w);
      const chips = await page.$$eval("#cluck > .cl-bd .cl-starter", els => els.filter(e => e.getClientRects().length).map(e => e.textContent));
      assert.deepEqual(chips, ["What is this asking?", "Which formula fits?", "Check my setup"]);
      await page.click('#cluck > .cl-bd .cl-starter:has-text("Which formula fits?")');
      await page.waitForFunction(() => /forty-two/.test(document.querySelector("#cluck > .cl-bd .cl-thread")?.innerText || ""), null, { timeout: 10000 });
      assert.equal(page.chats[0].starter, undefined, "a generic chip must not claim the free ask");
    } finally { await page.context().close(); }
  });
  await step(`${w} (iii) + (iv): after a graded try the bar is 56px with the input enabled; typing sets send .on`, async () => {
    const page = await open(w);
    try {
      await wrongTry(page, w);
      const f = await form(page); assert.equal(f.locked, false); assert.equal(f.disabled, false, "the field is still disabled");
      assert.ok(Math.abs(f.h - 56) <= 1.5, "bar height " + f.h); assert.ok(Math.abs(f.rad - (w >= 720 ? Math.max(12, f.col - 12) : 20)) <= .5, "bar radius " + f.rad + " column " + f.col);
      assert.ok((w >= 720 ? f.inL <= 13 && f.inR <= 13 : Math.abs(f.inL - 20) <= 1 && Math.abs(f.inR - 20) <= 1) && Math.abs(f.inL - f.inR) <= 1.5, "the bar is inset " + f.inL + " / " + f.inR + " from the panel sides (side column <= 12 + the panel border, phone --cl-in = 20)");   // Tony Nov 28: as wide as the panel less the small inset, ready state
      assert.ok(f.clone || f.solid || f.frost, "the glass copy is missing and no fallback class is set: " + JSON.stringify(f));
      if (!f.solid && !f.frost) assert.match(f.filt, /url\(/, "the lens filter is not applied");
      await page.fill(TA, "why sin and not cos?");
      assert.equal((await form(page)).on, true, "send is not .on with text");
      assert.equal(await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).backgroundColor, SEND), "rgba(0, 0, 0, 0)", "send has a fill at rest");
      await page.fill(TA, ""); assert.equal((await form(page)).on, false, "send is still .on when empty");
      assert.deepEqual(page.errs, []);
    } finally { await page.context().close(); }
  });
}
/* (v) TQ-EE2ECF: a reload with saved graded tries. /explain is stubbed without X-Cluck-Reveal, so no reply is cached (the case that stayed locked) */
const miss = async (page, k) => {   // the k-th wrong try: part k of a multi, else the one field
  const f = page.locator("#q .part :is(input, textarea), #ans").nth(k);
  await f.fill("99"); await f.press("Enter");
  await page.waitForFunction(k => window.__drill.state.tries.filter(t => t.v === "wrong").length === k + 1, k, { timeout: 10000 });
};
const saved = (page, code) => page.evaluate(code => new Promise((ok, no) => {   // graded tries of this question that are on disk (offline.js writes IndexedDB in the background)
  const o = indexedDB.open("stem-stuff"); o.onerror = () => no(o.error);
  o.onsuccess = () => { const db = o.result, r = db.transaction("done").objectStore("done").openCursor(); let n = 0;
    r.onsuccess = () => { const c = r.result; if (c) { if (String(c.key).endsWith(code)) n = c.value.tries.length; c.continue(); } else { db.close(); ok(n); } }; r.onerror = () => { db.close(); no(r.error); }; };
}), code);
const reload = async (page, n, tries) => { for (const t = Date.now(); await saved(page, "CALC1_AG" + n) < tries;) assert.ok(Date.now() - t < 8000, "the tries never reached IndexedDB");
  await page.reload(); await onQ(page, n); await settled(page); assert.equal(await page.evaluate(() => window.__drill.state.tries.length), tries, "saved tries after the reload"); };
const openBox = async (page, w) => { if (w < 500) await page.evaluate(() => window.stemCluckAsk.enter()); await page.waitForSelector(FORM, { state: "visible", timeout: 8000 }); await settled(page, "#cluck"); };
const takesText = async (page, w, when) => {
  await openBox(page, w);
  await page.waitForFunction(sel => { const f = document.querySelector(sel); return !!f && !f.classList.contains("locked") && !f.querySelector("textarea").disabled; }, FORM, { timeout: 8000 })
    .catch(async () => { const f = await form(page); assert.fail(`${when}: locked=${f?.locked} disabled=${f?.disabled} "${f?.txt}"`); });
  await page.click(TA); await page.keyboard.type("why?"); assert.equal(await page.inputValue(TA), "why?", when + ": the field did not take the text"); await page.fill(TA, "");
};
const code = page => page.evaluate(() => window.__drill.state.code);
const isLocked = async (page, w, when) => { await openBox(page, w); const f = await form(page); assert.deepEqual([f.locked, f.disabled], [true, true], when + ": the bar is not locked"); };
for (const w of [1280, 390]) {
  for (const [n, k, name] of [[3, 1, "multi, 1 wrong try"], [3, 3, "multi, 3 wrong tries"], [1, 1, "single, 1 wrong try"]]) await step(`${w} (v): ${name}, reload: the bar takes text`, async () => {
    const page = await open(w, n);
    try {
      for (let i = 0; i < k; i++) await miss(page, i);
      await reload(page, n, k); await takesText(page, w, "after the reload"); assert.deepEqual(page.errs, []);
    } finally { await page.context().close(); }
  });
  await step(`${w} (v): no try, reload: still locked`, async () => {
    const page = await open(w, 3);
    try { await reload(page, 3, 0); await isLocked(page, w, "no try + reload"); } finally { await page.context().close(); }
  });
  await step(`${w} (v): tried, reload, Next = locked (never tried), Previous = takes text`, async () => {
    const page = await open(w, 3), go = async id => { if (w < 500) { await page.evaluate(() => window.stemCluckClose()); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 8000 }); await settled(page); } const from = await code(page); await page.click(id); await page.waitForFunction(c => window.__drill.state.code !== c && document.querySelector("#pcode").textContent === window.__drill.state.code, from, { timeout: 8000 }); await settled(page); };
    try {
      await miss(page, 0); await reload(page, 3, 1); await takesText(page, w, "after the reload");
      await go("#qnext"); assert.equal(await page.evaluate(() => window.__drill.state.tries.length), 0, "Next is a tried question");   // the queue picks which one
      await isLocked(page, w, "Next, never tried");
      await go("#qprev"); assert.equal(await code(page), "CALC1_AG3"); await takesText(page, w, "Previous, tried"); assert.deepEqual(page.errs, []);
    } finally { await page.context().close(); }
  });
}
await step("gecko: a Firefox UA gets the plain frost: no lens filter, empty .g-copy, class ag-frost + backdrop-filter (fx-dim still wins: ag-solid)", async () => {
  const FF = "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0";
  for (const dim of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference", userAgent: FF });
    await ctx.addInitScript(dim => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ }
      if (dim) { Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 }); Object.defineProperty(navigator, "deviceMemory", { get: () => undefined }); }   // fx.js: cores <= 4 with no deviceMemory = weak = fx-dim (a Firefox phone; the stem-fx latch is gone since #761)
      Object.defineProperty(navigator, "userAgentData", { get: () => undefined }); }, dim);
    await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const page = await ctx.newPage();
    await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }));
    try {
      await page.goto(`${BASE}/?ui=v7#BANK_AGL`);
      await page.waitForFunction(() => !document.getElementById("splash") && document.querySelector("#pcode")?.textContent === "CALC1_AG1", null, { timeout: 15000 });
      await settled(page); await wrongTry(page, 390);
      const r = await page.evaluate(sel => { const f = document.querySelector(sel), gc = f.querySelector(".g-copy");
        return { cls: f.className, kids: gc.children.length, lens: [...document.querySelectorAll("#cluck *")].filter(e => /url\(/.test(getComputedStyle(e).filter)).length, bf: getComputedStyle(f).backdropFilter, defs: !!document.querySelector("svg filter feImage") }; }, FORM);
      assert.equal(r.kids, 0, "the reply copy was built: " + JSON.stringify(r)); assert.equal(r.lens, 0, "a lens filter is applied"); assert.equal(r.defs, false, "lens filter defs exist");
      if (dim) { assert.match(r.cls, /ag-solid/); assert.doesNotMatch(r.cls, /ag-frost/); assert.equal(r.bf, "none"); }
      else { assert.match(r.cls, /ag-frost/); assert.doesNotMatch(r.cls, /ag-solid/); assert.match(r.bf, /blur\(16px\)/); }
    } finally { await ctx.close(); }
  }
});
await step("side frost while busy (TQ-9FCB94): the frost ::before stays the size of the bar, no gradient, no translate (app.css turning rim: .cl.wbusy, .cl:has(.wtext.wrun))", async () => {
  const page = await open(1280);
  try {
    await showBox(page, 1280);
    const r = await page.evaluate(sel => { const f = document.querySelector(sel), c = document.getElementById("cluck"), run = Object.assign(document.createElement("span"), { className: "wtext wrun" });
      const read = () => { const s = getComputedStyle(f, "::before"); return { w: parseFloat(s.width), h: parseFloat(s.height), bg: s.backgroundImage, tr: s.translate, anim: s.animationName, bf: s.backdropFilter, after: getComputedStyle(f, "::after").content, bar: [f.offsetWidth, f.offsetHeight] }; };
      f.classList.add("ag-frost"); c.classList.add("wbusy"); const wbusy = read(); c.classList.remove("wbusy");
      c.append(run); const wrun = read(); run.remove();
      return { side: document.documentElement.classList.contains("side"), wbusy, wrun }; }, FORM);
    assert.ok(r.side, "not the side layout");
    for (const k of ["wbusy", "wrun"]) { const x = r[k], why = k + " " + JSON.stringify(x);
      assert.ok(Math.abs(x.w - x.bar[0]) <= 1 && Math.abs(x.h - x.bar[1]) <= 1, "::before is not the size of the bar: " + why);
      assert.equal(x.bg, "none", why); assert.equal(x.tr, "none", why); assert.equal(x.anim, "none", why); assert.equal(x.after, "none", why); assert.match(x.bf, /blur\(16px\)/, why); }
  } finally { await page.context().close(); }
});
/* THINK-GAP: /chat answers after 2.6 s (the server's NOTE call runs before the first word); sampled in that gap (CI lane budget: 5 locked engine cases + 2 ready ones, not 10) */
const FFUA = "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0";
async function gap({ ua, dim, locked, calm }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: calm ? "reduce" : "no-preference", ...(ua ? { userAgent: ua } : {}) });
  await ctx.addInitScript(([dim, ua]) => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* */ }
      if (dim) { Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 }); Object.defineProperty(navigator, "deviceMemory", { get: () => undefined }); }   // fx.js: cores <= 4 with no deviceMemory = weak = fx-dim (a Firefox phone; the stem-fx latch is gone since #761)
    if (ua) Object.defineProperty(navigator, "userAgentData", { get: () => undefined }); }, [!!dim, !!ua]);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }));
  await page.route("**/chat", async r => { await new Promise(res => setTimeout(res, 2600)); r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Quack. Because six times seven is forty-two.\n" }); });
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_AGL`);
    await page.waitForFunction(() => !document.getElementById("splash") && document.querySelector("#pcode")?.textContent === "CALC1_AG1", null, { timeout: 15000 });
    await settled(page);
    if (locked) { await showBox(page, 390); await page.click("#cluck > .cl-bd .cl-starter"); }
    else { await wrongTry(page, 390); await page.fill(TA, "why sin and not cos?"); await page.keyboard.press("Enter"); }
    const seen = [];
    for (const t of [500, 800, 700]) {
      await page.waitForTimeout(t);
      seen.push(await page.evaluate(sel => { const f = document.querySelector(sel), th = document.querySelector("#cluck .cl-thread"), reply = [...th.querySelectorAll(".msg:not(.me) .wtext")].map(e => e.textContent.trim()).join("");
        const hz = getComputedStyle(f.querySelector(".g-haze"));
        return { cls: f.className, ring: +getComputedStyle(f.querySelector(".g-think")).opacity, glow: hz.display !== "none" && hz.boxShadow !== "none", flat: document.getElementById("cluck").classList.contains("cl-flat"), reply: reply.length, locked: f.classList.contains("locked") }; }, FORM));
    }
    return seen;
  } finally { await ctx.close(); }
}
for (const [c, locked] of [[{ n: "blink lens" }, true], [{ n: "firefox UA (frost)", ua: FFUA }, true], [{ n: "fx-dim (solid)", dim: true }, true], [{ n: "firefox UA + fx-dim", ua: FFUA, dim: true }, true], [{ n: "reduced motion", calm: true }, true],
  [{ n: "blink lens" }, false], [{ n: "firefox UA + fx-dim", ua: FFUA, dim: true }, false]])
    await step(`think: ${c.n}, ${locked ? "locked strip (free starter chip)" : "ready bar"}: a thinking sign from the tap to the first reply text`, async () => {
      const seen = await gap({ ...c, locked });
      for (const x of seen) {
        assert.equal(x.reply, 0, "the reply text was already there (the gap is over): " + JSON.stringify(x));
        assert.match(x.cls, /\bthink\b/, "no .think on the bar in the wait: " + JSON.stringify(x));
        assert.ok(x.ring > 0.5, "thinking ring not visible: " + JSON.stringify(x)); assert.ok(x.flat || x.glow, "no thinking glow: " + JSON.stringify(x));   // cl-flat (sheet moving) turns the glow off on purpose: app.css:1281, ask-glass.css:117
        assert.equal(x.locked, locked, "the strip changed state");
      }
      assert.ok(seen.slice(-2).every(x => !x.flat), "the sheet never came to rest: " + JSON.stringify(seen));
    });
await step("off: with ?ui=off there is no glass bar (today's footer field)", async () => {
  const page = await open(1280, 1, "?ui=off");
  try {
    await wrongTry(page, 1280).catch(async () => { /* the field state of the old look: only the markup is checked */ });
    const r = await page.evaluate(() => ({ ag: document.querySelectorAll("#cluck .ask.ag, #cluck .g-copy").length, pos: getComputedStyle(document.querySelector("#cluck .cl-ft")).position }));
    assert.equal(r.ag, 0); assert.notEqual(r.pos, "absolute");
  } finally { await page.context().close(); }
});
await browser.close(); srv.kill();
console.log(fails ? `${fails} FAILED` : "all ok");
process.exit(fails ? 1 : 0);
