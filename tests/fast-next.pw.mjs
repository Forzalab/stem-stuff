// TQ-5266FB: rapid Next presses at 390x844 must keep press integrity (each press takes the next queue slot,
// no repeats/lost slots, final page = last press) and must not rebuild the closed question list.
// Starts its own serve.py with a throwaway banks/ folder and tries.json:
//   node tests/fast-next.pw.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const freePort = () => new Promise(r => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : await freePort(), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "fastnext-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const LETTERS = "NPQRSTUVWXYZ";                              // one distinct family per question
const ITEMS = LETTERS.split("").map((L, i) => ({
  code: `CALC1_${L}01`, type: "num", answer: String(i + 2), title: `Item ${i + 1}: add one`,
  body: [{ type: "text", md: `Fast ${i + 1}: 1 + ${i + 1}` }]
}));
const CODES = ITEMS.map(p => p.code);
const SALT = "fastnext-salt";
writeFileSync(join(BANKS, "BANK_FN12.json"), JSON.stringify({ v: 20261022, problems: ITEMS }));
const MK23 = "BCDEFGHJKLMNPQRSTUVWXYZ";
const mkBankItems = (prefix, n) => MK23.slice(0, n).split("").map((L, i) => ({
  code: `${prefix}_${L}01`, type: "num", answer: String(i + 2), title: `Item ${i + 1}: add one`,
  body: [{ type: "text", md: `Fast ${i + 1}: 1 + ${i + 1}` }]
}));
const ITEMS8 = mkBankItems("PHYS", 8), ITEMS23 = mkBankItems("CSCI26", 23);
const CODES8 = ITEMS8.map(p => p.code), CODES23 = ITEMS23.map(p => p.code);
writeFileSync(join(BANKS, "BANK_FA8.json"), JSON.stringify({ v: 20261022, problems: ITEMS8 }));
writeFileSync(join(BANKS, "BANK_FB23.json"), JSON.stringify({ v: 20261022, problems: ITEMS23 }));
copyFileSync(join(ROOT, "server", "data", "banks", "BANK_PSY8.json"), join(BANKS, "BANK_PSY8.json"));
const PSY8 = JSON.parse(readFileSync(join(BANKS, "BANK_PSY8.json"), "utf8")).problems.map(p => p.code);
const mk = (c, x) => ({ code: c, type: "num", answer: "3", title: "Fast " + c, body: [{ type: "text", md: "Fast " + c }], ...x }), TW = "CALC1_T41", TWN = "CALC1_T42", TWW = "CALC1_W45", TY = "CALC1_Y31";
writeFileSync(join(BANKS, "BANK_TW12.json"), JSON.stringify({ v: 20261022, problems: [mk(TW), mk(TWN, { twin: "a", parent_template: TW, twin_topic: "Variant" }), mk(TY), ...["U43", "V44", "W45", "X46", "Y47", "Z48"].map(s => mk("CALC1_" + s))] }));
const rec = x => ({ n: 1, right: 0, miss: 0, last: 0, wait: 30, gapIdx: 0, owe: false, first: "right", redeem: false, retry: 0, f: 0, ...x }), SEED = { v: 1, salt: "p4salt", pos: 3, seen: { [TW]: rec({ wait: 3, gapIdx: 1, owe: true, first: "wrong", miss: 1 }), "CALC1_U43": rec({ last: 1, f: 1 }), "CALC1_V44": rec({ last: 2, f: 2 }), [TWW]: rec({ last: 3, f: 3 }) }, hist: [{ c: TWW, r: 0, redeem: false }], at: 0 };
const seenT = s => { const r = s.seen[TW]; return { n: r.n, owe: r.owe, wait: r.wait, gapIdx: r.gapIdx, last: r.last }; };

/* the expected ten Next slots: same replay as nav.js (qNew -> qShow opener -> qPick/qShow per press) */
const { qNew, qShow, qPick, family, familyOf, twinGate } = await import("../client/pure_logic_modules/shuffle.mjs");
const byCode = new Map(ITEMS.map(p => [p.code, p]));
const topicOf = c => family(c), famOf = familyOf(c => byCode.get(c), topicOf);
const st = qNew(SALT);
qShow(st, CODES[0]);
const EXPECTED = [];
for (let i = 0; i < 10; i++) {
  const p = qPick(st, twinGate(CODES, c => byCode.get(c), st.seen), topicOf, famOf);
  assert.ok(p, `qPick returned no pick at slot ${i + 1}`);
  EXPECTED.push(p.code);
  qShow(st, p.code);
}
assert.equal(new Set(EXPECTED).size, 10, `expected 10 different codes, got ${EXPECTED}`);

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)],
  { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1200)); }
}
const opened = (page, code, timeout = 8000) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout });
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const waitHit = (p, msg) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), 4000); })]).finally(() => clearTimeout(t)); };
const instrument = page => page.evaluate(() => {
  const ol = document.querySelector("#qlist ol");
  if (!ol) return false;
  const d = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
  window.__olSets = 0; window.__olMut = 0;
  Object.defineProperty(ol, "innerHTML", {
    configurable: true,
    get() { return d.get.call(this); },
    set(v) { window.__olSets += 1; d.set.call(this, v); }
  });
  new MutationObserver(ms => { window.__olMut += ms.length; }).observe(ol, { childList: true });
  return true;
});
const snap = page => page.evaluate(() => {
  const s = window.stemQueue.state();
  return { code: document.querySelector("#pcode")?.textContent || "", hash: location.hash, hist: s.hist.map(h => h.c), at: s.at, pos: s.pos,
    olSets: window.__olSets ?? null, olMut: window.__olMut ?? null, hidden: document.querySelector("#qlist").hidden,
    curRow: document.querySelector("#qlist a[aria-current]")?.getAttribute("href") || null };
});
async function newPage(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(s => { try {
    if (localStorage.getItem("stem-q-BANK_FN12") === null) {
      localStorage.setItem("stem-q-BANK_FN12", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 }));
    }
    localStorage.setItem("stem-ob", "done");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    localStorage.setItem("stem-voice", "off");
  } catch { /* blocked */ } }, SALT);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto(BASE + "/" + flag + "#BANK_FN12");
  await opened(page, CODES[0]);
  return { ctx, page, errors };
}
async function bankPage(browser, bankId, codes) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(([s, b]) => { try {
    if (localStorage.getItem("stem-q-" + b) === null) {
      localStorage.setItem("stem-q-" + b, JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 }));
    }
    localStorage.setItem("stem-ob", "done");
    for (const k of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + k, "9");
    localStorage.setItem("stem-voice", "off");
  } catch { /* blocked */ } }, [SALT, bankId]);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto(BASE + "/?ui=v7#" + bankId);
  await opened(page, codes[0]);
  await page.evaluate(() => { window.__came = []; addEventListener("drill:problem", e => window.__came.push(e.detail.code)); });
  return { ctx, page, errors };
}
const slowNext = async (page, prev) => {
  await page.click("#qnext");
  await page.waitForFunction(p => { const c = document.querySelector("#pcode")?.textContent; return c && c === location.hash.slice(1) && c !== p && !document.querySelector("#freeze").hidden; }, prev, { timeout: 8000 });
  return page.$eval("#pcode", e => e.textContent);
};
const holdC = page => page.evaluate(() => { const real = structuredClone; window.__real = real; window.__held = []; window.structuredClone = v => v && typeof v.code === "string" ? new Promise((res, rej) => __held.push({ code: v.code, res: () => res(real(v)), rej })) : real(v); }), unholdC = page => page.evaluate(() => { if (window.__real) window.structuredClone = window.__real; });
const SQ = page => page.evaluate(() => { const s = window.stemQueue.state(); return { code: document.querySelector("#pcode")?.textContent || "", hash: location.hash, msg: document.querySelector("#entryMsg")?.textContent || "", retry: !!document.querySelector("#retryLoad") && !document.querySelector("#retryLoad").hidden, at: s.at, pos: s.pos, hist: s.hist.map(h => h.c), seen: s.seen }; });
const twinPage = async browser => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(kv => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-voice", "off"); for (const [k, v] of Object.entries(kv)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {} }, { "stem-src": "BANK_TW12", "stem-q-BANK_TW12": JSON.stringify(SEED) });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e))); await page.goto(BASE + "/#" + TWW); await opened(page, TWW); await holdC(page); return { ctx, page, errors };
};

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  for (const [name, flag] of [["v7", "?ui=v7"], ["off", ""]]) {
    await step(`390x844 ${name}: 10 rapid Next burst = 10 different codes in queue order, final page = 10th press, closed list not rebuilt`, async () => {
      const { ctx, page, errors } = await newPage(browser, flag);
      try {
        assert.equal(await page.$eval("#qlist", p => p.hidden), true, "list should start closed");
        assert.equal(await instrument(page), true, "no #qlist ol to instrument");
        const t0 = Date.now();
        await page.evaluate(() => { for (let i = 0; i < 10; i++) document.querySelector("#qnext").click(); });   // one tick: no load commits between presses
        await page.waitForFunction(c => location.hash === "#" + c && document.querySelector("#pcode")?.textContent === c, EXPECTED[9], { timeout: 4000 }).catch(() => {});
        await page.waitForLoadState("networkidle");                            // every started load has answered: a late earlier one must not overwrite the last press
        const dt = Date.now() - t0;
        const s = await snap(page);
        const tail = s.hist.slice(1);
        const unique = [...new Set(tail)];
        console.log(`      ${name}: ${dt} ms  final=${s.code} expected=${EXPECTED[9]}  hist=[${tail.join(",")}]  olSets=${s.olSets} olMut=${s.olMut}`);
        assert.deepEqual(tail, EXPECTED, `history after 10 presses: got ${JSON.stringify(tail)}, want ${JSON.stringify(EXPECTED)}`);
        assert.equal(unique.length, 10, `repeats in 10 presses: ${JSON.stringify(tail)}`);
        assert.equal(new Set(s.hist).size, s.hist.length, `lost/duplicate history entries: ${JSON.stringify(s.hist)}`);
        assert.equal(s.code, EXPECTED[9], `final rendered #pcode ${s.code} != 10th press ${EXPECTED[9]} (hash ${s.hash})`);
        assert.equal(s.hash, "#" + EXPECTED[9], "location.hash is not the 10th press code");
        assert.equal(s.at, s.hist.length - 1, `queue history at ${s.at} is not at its head ${s.hist.length - 1}`);
        assert.equal(s.olSets, 0, `closed #qlist innerHTML rebuilt ${s.olSets} times during rapid Next (want 0)`);
        assert.equal(s.olMut, 0, `closed #qlist rows mutated (${s.olMut} records) during rapid Next (want 0)`);
        /* opening the list rebuilds lazily: fresh current row + rows/order intact, groups/aria work */
        await page.click("#qlistBtn");
        await page.waitForFunction(() => !document.querySelector("#qlist").hidden && document.documentElement.classList.contains("ql-open"), null, { timeout: 5000 });
        const open = await page.evaluate(() => ({
          hrefs: [...document.querySelectorAll("#qlist ol > li a")].map(a => a.getAttribute("href").slice(1)),
          cur: [...document.querySelectorAll("#qlist a[aria-current]")].map(a => a.getAttribute("href")),
          sets: window.__olSets, rows: document.querySelectorAll("#qlist ol > li").length
        }));
        assert.equal(open.rows, 12, "open list should have 12 rows");
        assert.deepEqual([...new Set(open.hrefs)].sort(), [...CODES].sort(), "open list is missing rows");
        assert.deepEqual(open.cur, ["#" + EXPECTED[9]], `open list aria-current ${JSON.stringify(open.cur)} is not the 10th press code`);
        assert.ok(open.sets >= 1, "opening the dirty list did not rebuild it");
        assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
      } finally { await ctx.close(); }
    });
  }
  await step("390x844 v7: bank of 8: 5 fast Next, then 20 slow Next reaches all 8 questions", async () => {
    const { ctx, page, errors } = await bankPage(browser, "BANK_FA8", CODES8);
    try {
      const came = new Set([CODES8[0]]);
      await page.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector("#qnext").click(); });
      await page.waitForFunction(() => { const c = document.querySelector("#pcode")?.textContent; return c && c === location.hash.slice(1) && !document.querySelector("#freeze").hidden; }, null, { timeout: 8000 });
      let prev = await page.$eval("#pcode", e => e.textContent);
      came.add(prev);
      for (let i = 0; i < 20 && came.size < CODES8.length; i++) {
        prev = await slowNext(page, prev);
        came.add(prev);
      }
      for (const c of await page.evaluate(() => window.__came)) came.add(c);
      assert.equal(came.size, 8, `only ${came.size} of 8 questions came after 5 fast + 20 slow Next: ${[...came]}`);
      assert.deepEqual([...came].sort(), [...CODES8].sort(), "not every question in the bank came");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7: bank of 23: 10 fast Next, a wrong answer, Next moves on, the miss comes back after 3 others", async () => {
    const { ctx, page, errors } = await bankPage(browser, "BANK_FB23", CODES23);
    try {
      await page.evaluate(() => { for (let i = 0; i < 10; i++) document.querySelector("#qnext").click(); });
      await page.waitForFunction(() => { const c = document.querySelector("#pcode")?.textContent; return c && c === location.hash.slice(1) && !document.querySelector("#freeze").hidden; }, null, { timeout: 8000 });
      const miss = await page.$eval("#pcode", e => e.textContent);
      await page.waitForFunction(() => Date.now() - window.__drill.state.start > 2100);   // not a spam guess (SPAM_MS = 2000)
      await page.fill("#ans", "99");
      await page.evaluate(() => new Promise(res => { addEventListener("drill:answer", () => res(), { once: true }); document.querySelector("#ansGo").click(); setTimeout(res, 4000); }));
      const seen = [];
      let prev = miss;
      for (let i = 0; i < 4; i++) { prev = await slowNext(page, prev); seen.push(prev); }
      assert.notEqual(seen[0], miss, "Next stayed on the missed question: " + JSON.stringify(seen));
      assert.ok(!seen.slice(0, 3).includes(miss), "the miss came back before 3 others: " + JSON.stringify(seen));
      assert.equal(seen[3], miss, "the miss did not come back after 3 others: " + JSON.stringify(seen));
      assert.equal(new Set(seen).size, 4, "the 3 questions before the miss were not 3 distinct others: " + JSON.stringify(seen));
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7: BANK_PSY8 (file order): 10 fast Next = 10 different questions in file order, Prev x3 works", async () => {
    const { ctx, page, errors } = await bankPage(browser, "BANK_PSY8", PSY8);
    try {
      await page.evaluate(() => { for (let i = 0; i < 10; i++) document.querySelector("#qnext").click(); });
      await page.waitForLoadState("networkidle");
      const tail = (await snap(page)).hist.slice(1);
      assert.deepEqual(tail, PSY8.slice(1, 11), "10 fast Next did not walk the file order");
      await opened(page, PSY8[10]);
      for (const i of [9, 8, 7]) { await page.click("#qprev"); await opened(page, PSY8[i]); }
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  /* a load that is really under way: app.js copies the item with structuredClone, so a held copy holds the load */
  const hold = page => page.evaluate(() => { const real = window.structuredClone; window.__held = []; window.structuredClone = v => new Promise(r => window.__held.push(() => r(real(v)))); window.__unhold = () => { window.structuredClone = real; window.__held.forEach(f => f()); }; });
  const unhold = page => page.evaluate(async () => { window.__unhold(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
  for (const [how, back] of [["Prev", page => page.click("#qprev")], ["browser Back or a list row (the hash alone)", (page, c) => page.evaluate(c => { location.hash = c; }, c)]])
    await step(`390x844 v7: Next, then ${how} while the next question still loads = the first question stays, the late load never lands, the queue stands on it`, async () => {
      const { ctx, page, errors } = await newPage(browser, "?ui=v7");
      try {
        await hold(page); await page.click("#qnext");
        await page.waitForFunction(() => window.__held.length === 1, null, { timeout: 4000 });
        await back(page, CODES[0]);
        await page.waitForFunction(c => location.hash === "#" + c && window.stemQueue.state().at === 0, CODES[0], { timeout: 4000 });
        await unhold(page);
        const s = await snap(page);
        assert.equal(s.code, CODES[0], `the page left the first question: ${JSON.stringify(s)}`);
        assert.equal(s.hash, "#" + CODES[0]); assert.equal(s.at, 0, "the queue stands on the first question");
        await page.click("#qnext"); await opened(page, EXPECTED[0]);        // and Next still goes on, to the same question
        assert.equal((await snap(page)).hist.length, 2, "no slot lost or doubled");
        assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
      } finally { await ctx.close(); }
    });
  await step("390x844 v7: 6 sequential Next presses at 390 keep closed list innerHTML at 0 rebuilds and open fresh", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await instrument(page);
      for (let i = 0; i < 6; i++) {
        await page.click("#qnext");
        await opened(page, EXPECTED[i]);
        const n = await page.evaluate(() => ({ sets: window.__olSets, mut: window.__olMut }));
        assert.equal(n.sets, 0, `#qlist ol innerHTML rebuilt while closed on press ${i + 1} (${n.sets})`);
        assert.equal(n.mut, 0, `#qlist ol mutated while closed on press ${i + 1} (${n.mut})`);
      }
      await page.click("#qlistBtn");
      await page.waitForFunction(() => !document.querySelector("#qlist").hidden, null, { timeout: 5000 });
      const open = await page.evaluate(() => ({
        cur: [...document.querySelectorAll("#qlist a[aria-current]")].map(a => a.getAttribute("href")),
        li: document.querySelectorAll("#qlist ol > li").length
      }));
      assert.deepEqual(open.cur, ["#" + EXPECTED[5]], "opened list current row is stale after sequential Next");
      assert.equal(open.li, 12, "opened list row count");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: failed bank clears an in-flight load's loadingCode; reopening the code fetches it again", async () => { const { ctx, page, errors } = await newPage(browser, "?ui=v7"); try {
    const hits = [], hitWait = [], nextHit = () => new Promise(r => hitWait.push(r));
    await page.route(/\/p\/CALC1_Y31\.json$/, route => new Promise(res => { hits.push(() => res(route.continue())); hitWait.splice(0).forEach(r => r()); }));
    const first = nextHit(); await page.evaluate(c => { location.hash = "#" + c; }, TY); await waitHit(first, "held first GET did not start"); assert.equal(hits.length, 1, "held first GET");
    await page.evaluate(() => { location.hash = "#BANK_NO12"; }); await page.waitForFunction(() => document.querySelector("#entryMsg").textContent.trim().length > 0, null, { timeout: 5000 });
    const firstResp = page.waitForResponse(r => r.url().endsWith("/p/CALC1_Y31.json")); await hits[0](); await (await firstResp).finished(); await frames(page);
    const second = nextHit(); await page.evaluate(() => history.back()); await page.waitForFunction(c => location.hash === "#" + c, TY, { timeout: 4000 }); await waitHit(second, "re-entry did not fetch the held code again"); assert.equal(hits.length, 2, "re-entry did not fetch the held code again");
    await hits[1](); await opened(page, TY); assert.deepEqual(errors, [], "page errors: " + errors.join("; ")); } finally { await ctx.close(); } });
  await step("v7: a twin whose load fails still counts once as offered; Retry/Prev/Next never pay twice", async () => {
    const { ctx, page, errors } = await twinPage(browser);
    try {
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => window.__held[0].code), TWN);
      await page.evaluate(() => window.__held[0].rej(new Error("network down")));
      await page.waitForFunction(() => !document.querySelector("#retryLoad").hidden, null, { timeout: 4000 });
      let s = await SQ(page);
      assert.deepEqual([s.at, s.pos, s.seen[TWN].n, s.seen[TWN].last, seenT(s)], [0, 4, 1, 4, { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 }]);
      assert.deepEqual(s.hist, [TWW, TWN]);
      await unholdC(page);
      await page.click("#retryLoad");
      await opened(page, TWN);
      s = await SQ(page);
      assert.deepEqual([s.at, s.hist], [1, [TWW, TWN]]);
      assert.deepEqual(seenT(s), { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 });
      assert.deepEqual([s.seen[TWN].n, s.seen[TWN].last, s.pos], [1, 4, 4], "Retry counted the question twice");
      await page.click("#qprev");
      await opened(page, TWW);
      await page.click("#qnext");
      await opened(page, TWN);
      s = await SQ(page);
      assert.deepEqual([s.seen[TWN].n, s.seen[TWN].last], [1, 4], "Prev then Next paid twice");
      assert.equal(s.seen[TW].last, 4);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: overtaken load already committed once; the list row is a new showing; the late failed load changes nothing (P3 A)", async () => {
    const { ctx, page, errors } = await twinPage(browser);
    try {
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => window.__held[0].code), TWN);
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 2, null, { timeout: 4000 });
      const second = await page.evaluate(() => window.__held[1].code);
      assert.ok(second !== TWN && second !== TWW, "second press picked the twin again: " + second);
      await page.evaluate(() => window.__held[1].res());
      await opened(page, second);
      let s = await SQ(page);
      assert.deepEqual([s.at, s.pos, s.hist, s.seen[TWN].n, s.seen[TWN].last, seenT(s)], [2, 5, [TWW, TWN, second], 1, 4, { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 }]);
      await page.click("#qlistBtn");
      await page.waitForFunction(() => !document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      await page.evaluate(c => {
        const a = document.querySelector(`#qlist a[href="#${c}"]`);
        const ul = a && a.closest("ul.qkids");
        if (ul && ul.hidden) ul.closest("li").querySelector(":scope > .qrow .qchev")?.click();
      }, TWN);
      await page.waitForFunction(c => {
        const a = document.querySelector(`#qlist a[href="#${c}"]`);
        return !!a && !!a.getClientRects().length;
      }, TWN, { timeout: 4000 });
      await page.click(`#qlist a[href="#${TWN}"]`);
      await page.waitForFunction(() => window.__held.length === 3, null, { timeout: 4000 });
      await page.evaluate(() => window.__held[2].res());
      await opened(page, TWN);
      s = await SQ(page);
      assert.deepEqual([s.at, s.pos, s.hist], [3, 6, [TWW, TWN, second, TWN]]);
      assert.deepEqual(seenT(s), { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 });
      assert.deepEqual([s.seen[TWN].n, s.seen[TWN].last], [2, 6]);
      await page.evaluate(() => window.__held[0].rej(new Error("network down")));
      await frames(page);
      s = await SQ(page);
      assert.deepEqual([s.seen[TWN].n, seenT(s).owe, seenT(s).last], [2, false, 4]);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: bank switch while a Next load is in flight keeps the press committed in the old bank, no held entry (P3 E)", async () => {
    const { ctx, page, errors } = await twinPage(browser);
    try {
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      await unholdC(page);
      await page.evaluate(() => { location.hash = "#BANK_FN12"; });
      await opened(page, CODES[0]);
      await page.evaluate(() => window.__held[0].res());
      await frames(page);
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("stem-q-BANK_TW12")));
      assert.deepEqual([saved.seen[TWN].n, saved.seen[TWN].last], [1, 4]);
      assert.deepEqual(seenT({ seen: saved.seen }), { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 });
      assert.equal(saved.pos, 4);
      assert.deepEqual(saved.hist.map(h => h.c), [TWW, TWN]);
      assert.equal(Object.hasOwn(saved.hist.find(h => h.c === TWN), "held"), false);
      assert.equal((await SQ(page)).seen[TWN], undefined);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: two fast presses then Back stay on the open question; reload no double; Next opens both once (K3)", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await hold(page);
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 2, null, { timeout: 4000 });
      const pressed = await page.evaluate(() => window.stemQueue.state().hist.map(h => [h.c, Object.hasOwn(h, "held")]));
      assert.deepEqual(pressed, [[CODES[0], false], [EXPECTED[0], false], [EXPECTED[1], false]]);
      await page.evaluate(c => { location.hash = "#" + c; }, CODES[0]);
      await page.waitForFunction(c => location.hash === "#" + c && window.stemQueue.state().at === 0, CODES[0], { timeout: 4000 });
      await unhold(page);
      await frames(page);
      const read = () => page.evaluate(() => {
        const s = window.stemQueue.state();
        return { at: s.at, pos: s.pos, hist: s.hist.map(h => [h.c, Object.hasOwn(h, "held")]), seen: Object.keys(s.seen).sort() };
      });
      const allSeen = [CODES[0], EXPECTED[0], EXPECTED[1]].sort();
      const three = [[CODES[0], false], [EXPECTED[0], false], [EXPECTED[1], false]];
      let s = await read();
      assert.equal(s.at, 0);
      assert.equal(s.pos, 3);
      assert.deepEqual(s.hist, three);
      assert.deepEqual(s.seen, allSeen);
      await page.reload();
      await opened(page, CODES[0]);
      s = await read();
      assert.equal(s.at, 0);
      assert.equal(s.pos, 3);
      assert.deepEqual(s.hist, three);
      assert.deepEqual(s.seen, allSeen);
      await page.click("#qnext");
      await opened(page, EXPECTED[0]);
      await page.click("#qnext");
      await opened(page, EXPECTED[1]);
      const ns = await page.evaluate(() => window.stemQueue.state());
      assert.deepEqual([ns.seen[EXPECTED[0]].n, ns.seen[EXPECTED[1]].n], [1, 1]);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: after a 404, going back clears the message, queue is at 0, reload adds no doubled entry; Next pays the twin once", async () => {
    const { ctx, page, errors } = await twinPage(browser);
    try {
      await page.click("#qnext");
      await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      await page.evaluate(() => window.__held[0].rej(Object.assign(new Error("not found"), { status: 404 })));
      await page.waitForFunction(() => document.querySelector("#entryMsg").textContent.includes("not found"), null, { timeout: 4000 });
      let s = await SQ(page);
      assert.deepEqual([s.at, s.pos, s.seen[TWN].n, s.seen[TWN].last, seenT(s)], [0, 4, 1, 4, { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 }]);
      await page.evaluate(w => { location.hash = "#" + w; }, TWW);
      await page.waitForFunction(() => document.querySelector("#entryMsg").textContent.trim() === "", null, { timeout: 4000 });
      s = await SQ(page);
      assert.deepEqual([s.at, s.hash], [0, "#" + TWW]);
      await page.reload();
      await opened(page, TWW);
      s = await SQ(page);
      assert.deepEqual([s.at, s.hist.length === new Set(s.hist).size, s.seen[TWN].n, s.seen[TWN].last, seenT(s)], [0, true, 1, 4, { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 }]);
      await page.click("#qnext");
      await opened(page, TWN);
      s = await SQ(page);
      assert.deepEqual([s.at, s.hist, s.seen[TWN].n, s.seen[TWN].last, seenT(s)], [1, [TWW, TWN], 1, 4, { n: 1, owe: false, wait: 30, gapIdx: 0, last: 4 }]);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: Back to the open question while a bank is loading keeps the bank ask", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      const hits = [], hitWait = [], nextHit = () => new Promise(r => hitWait.push(r));
      await page.route(/\/b\/BANK_FA8\.json$/, route => new Promise(res => { hits.push(() => res(route.continue())); hitWait.splice(0).forEach(r => r()); }));
      await hold(page); await page.click("#qnext"); await page.waitForFunction(() => window.__held.length === 1, null, { timeout: 4000 });
      const askHit = nextHit(); for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await page.isVisible("#code")) break; if (await page.isVisible(s)) await page.click(s); } await page.fill("#code", "BANK_FA8"); await page.press("#code", "Enter");
      await waitHit(askHit, "bank ask did not start"); assert.equal(hits.length, 1, "bank ask did not start");
      await page.evaluate(() => history.back()); await page.waitForFunction(c => location.hash === "#" + c && window.stemQueue.state().at === 0, CODES[0], { timeout: 4000 });
      await unhold(page); hits[0](); await opened(page, CODES8[0]);
      assert.equal(await page.evaluate(() => window.stemBank.code), "BANK_FA8", "the bank ask was dropped");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("v7: an old failed list row after Prev is a new showing (lost clears on every shown)", async () => {
    const { ctx, page, errors } = await bankPage(browser, "BANK_PSY8", PSY8);
    try {
      for (let i = 1; i <= 3; i++) { await page.click("#qnext"); await opened(page, PSY8[i]); }
      for (const c of [PSY8[2], PSY8[1]]) { await page.click("#qprev"); await opened(page, c); }
      let s = await SQ(page); assert.deepEqual(s.hist, PSY8.slice(0, 4), "history P, A, D, B");
      const openB = async () => { if (await page.$eval("#qlist", p => p.hidden)) await page.click("#qlistBtn"); await page.click(`#qlist a[href="#${PSY8[3]}"]`); };
      await holdC(page); await openB(); await page.waitForFunction(() => window.__held?.length === 1, null, { timeout: 4000 });
      await page.evaluate(() => window.__held[0].rej(new Error("network down"))); await page.waitForFunction(() => !document.querySelector("#retryLoad").hidden, null, { timeout: 4000 });
      s = await SQ(page); assert.deepEqual([s.at, s.hist], [1, PSY8.slice(0, 4)], "failed B stands on A, history intact");
      await unholdC(page); await page.evaluate(() => document.querySelector("#qprev").click()); await opened(page, PSY8[0]);
      s = await SQ(page); const before = s.seen[PSY8[3]].n; await openB(); await opened(page, PSY8[3]); s = await SQ(page);
      assert.deepEqual([s.at, s.hist], [1, [PSY8[0], PSY8[3]]], "B is a new showing, history P, B");
      assert.equal(s.seen[PSY8[3]].n, before + 1, "B did not count as a new showing");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAIL` : "ALL PASS");
process.exit(failures ? 1 : 0);
