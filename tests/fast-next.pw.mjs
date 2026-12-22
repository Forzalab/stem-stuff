// TQ-5266FB: rapid Next presses at 390x844 must keep press integrity (each press takes the next queue slot,
// no repeats/lost slots, final page = last press) and must not rebuild the closed question list.
// Starts its own serve.py with a throwaway banks/ folder and tries.json:
//   node tests/fast-next.pw.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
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
  body: [{ type: "text", md: `Fast ${i + 1}: 1 + ${i + 1}` }], ...(i === 0 ? { wish: true } : {})
}));
const CODES = ITEMS.map(p => p.code);
const EXTRA = { code: "CALC1_ZX1", type: "num", answer: "7", title: "Extra: add", body: [{ type: "text", md: "Extra: 3 + 4" }] };
const SALT = "fastnext-salt";
writeFileSync(join(BANKS, "BANK_FN12.json"), JSON.stringify({ v: 20261022, problems: ITEMS }));
writeFileSync(join(BANKS, "BANK_FNX.json"), JSON.stringify({ v: 20261022, problems: [EXTRA] }));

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
const slow = (page, ms = 300) => page.evaluate(ms => {
  const real = window.structuredClone; window.__slow = { started: 0, done: 0 };
  window.structuredClone = v => { window.__slow.started++; return new Promise(r => setTimeout(() => { window.__slow.done++; r(real(v)); }, ms)); };
}, ms);
const burst = (page, sel, n) => page.evaluate(([s, k]) => { for (let i = 0; i < k; i++) document.querySelector(s).click(); }, [sel, n]);
const slowAt = page => page.evaluate(() => window.__slow.started);
const slowLanded = async (page, before, code, timeout = 5000) => {
  await page.waitForFunction(([b, c]) => window.__slow?.started > b && window.__slow.done === window.__slow.started
    && location.hash === "#" + c && document.querySelector("#pcode")?.textContent === c, [before, code], { timeout });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
};
const clean = page => page.evaluate(() => ({ msg: document.querySelector("#entryMsg")?.textContent || "", retry: !document.querySelector("#retryLoad")?.hidden }));
const cleanOk = async (page, label) => {
  const c = await clean(page);
  assert.equal(c.msg, "", `${label}: entry text stayed ${JSON.stringify(c.msg)}`);
  assert.equal(c.retry, false, `${label}: retry button stayed`);
};
const keyOk = async (page, code) => {
  const p = code === EXTRA.code ? EXTRA : ITEMS.find(x => x.code === code);
  await page.fill("#ans", p.answer); await page.press("#ans", "Enter");
  await page.waitForSelector('#ff .vk[data-v="i-ok"]', { timeout: 4000 });
};
async function newPage(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(s => { try {
    window.__nf = window.fetch.bind(window);
    localStorage.setItem("stem-q-BANK_FN12", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 }));
    localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    localStorage.setItem("stem-voice", "off");
  } catch { /* blocked */ } }, SALT);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto(BASE + "/" + flag + "#BANK_FN12");
  await opened(page, CODES[0]);
  return { ctx, page, errors };
}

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
  /* a load that is really under way: app.js copies the item with structuredClone, so a held copy holds the load */
  const hold = page => page.evaluate(() => { const real = window.structuredClone; window.__held = []; window.structuredClone = v => new Promise(r => window.__held.push(() => r(real(v)))); window.__unhold = () => { window.structuredClone = real; window.__held.forEach(f => f()); }; });
  const unhold = page => page.evaluate(async () => { window.__unhold(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
  for (const [how, back] of [["Prev", page => page.click("#qprev")], ["browser Back or a list row (the hash alone)", (page, c) => page.evaluate(c => { location.hash = c; }, c)]])
    await step(`390x844 v7: Next, then ${how} while the next question still loads = the first question stays, the late load never lands, the queue stands on it`, async () => {
      const { ctx, page, errors } = await newPage(browser, "?ui=v7");
      try {
        await hold(page); await page.click("#qnext");
        if (how !== "Prev") { await page.waitForFunction(() => window.__held.length === 1, null, { timeout: 4000 }); await page.evaluate(() => { location.hash = "#%"; }); }   // a broken link in between must not wedge the load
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
  await step("390x844 v7 weak: broken hash during a held load lands on the target with the right hash and no error text", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await hold(page); await page.click("#qnext");
      await page.waitForFunction(() => window.__held.length === 1, null, { timeout: 4000 });
      await page.evaluate(() => { location.hash = "#%"; });
      await unhold(page);
      await opened(page, EXPECTED[0], 4000);
      assert.equal(await page.evaluate(() => location.hash), "#" + EXPECTED[0]);
      assert.equal(await page.$eval("#entryMsg", e => e.textContent), "");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7 weak: back to the open question after a 404 clears the error text", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await page.evaluate(() => { location.hash = "#CALC1_ZZZ"; });
      await page.waitForFunction(() => /not found/i.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 4000 });
      await page.evaluate(c => { location.hash = "#" + c; }, CODES[0]);
      const ok = await page.waitForFunction(c => location.hash === "#" + c && document.querySelector("#entryMsg")?.textContent === "", CODES[0], { timeout: 1500 }).then(() => true, () => false);
      const bad = await page.evaluate(() => ({ hash: location.hash, msg: document.querySelector("#entryMsg")?.textContent || "", retry: !document.querySelector("#retryLoad")?.hidden }));
      assert.ok(ok, "error text/retry stayed after returning: " + JSON.stringify(bad));
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7: 4 Next then tapping a seen list row adds one queue entry at the tail; next Next is a new question", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      const shown = [CODES[0]];
      for (let i = 0; i < 4; i++) { await page.click("#qnext"); await opened(page, EXPECTED[i]); shown.push(EXPECTED[i]); }
      const tapped = EXPECTED[1], before = await snap(page);
      await page.click("#qlistBtn");
      await page.waitForFunction(() => !document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      await page.click(`#qlist a[href="#${tapped}"]`);
      await opened(page, tapped);
      assert.equal(await page.evaluate(() => location.hash), "#" + tapped);
      const s = await snap(page);
      assert.equal(s.hist.length, before.hist.length + 1, "list row tap must add exactly one queue entry: " + JSON.stringify(s.hist));
      assert.equal(s.at, s.hist.length - 1, "new queue entry must be at the tail: " + JSON.stringify(s));
      assert.equal(s.hist.at(-1), tapped, "tail entry must be the tapped question");
      await page.click("#qnext");
      await page.waitForFunction(c => { const now = document.querySelector("#pcode")?.textContent || ""; return now && now !== c && location.hash === "#" + now; }, tapped, { timeout: 5000 });
      const n = await snap(page);
      assert.ok(!shown.includes(n.code), "Next after the list row tap returned an old question: " + n.code + " seen=" + shown.join(","));
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7 AC2 slow (300 ms): 10 fast Next, final 10th, no wrong paint, scratch+Cluck drafts come back on Prev", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await page.evaluate(c => localStorage.setItem("stem-welcome-done-" + c, "1"), CODES[0]);
      await page.evaluate(() => { const ta = document.querySelector("#scratch"); ta.value = "draft on q1"; ta.dispatchEvent(new Event("input", { bubbles: true })); });
      await page.click("#cluckBtn");
      await page.waitForSelector("#cluck .ask textarea:not(:disabled)", { timeout: 5000 });
      await page.fill("#cluck .ask textarea", "ask draft on q1");
      await slow(page, 300);
      await page.evaluate(() => { window.__pcodeSeen = []; new MutationObserver(() => window.__pcodeSeen.push(document.querySelector("#pcode").textContent)).observe(document.querySelector("#pcode"), { childList: true, characterData: true, subtree: true }); });
      const t0 = Date.now();
      const b0 = await slowAt(page);
      await burst(page, "#qnext", 10);
      await slowLanded(page, b0, EXPECTED[9]);
      const dt = Date.now() - t0, s = await snap(page), seen = await page.evaluate(() => window.__pcodeSeen);
      console.log(`      slow10: ${dt} ms final=${s.code} expected=${EXPECTED[9]} seen=${JSON.stringify(seen)}`);
      assert.deepEqual(s.hist.slice(1), EXPECTED, "history after slow 10 Next");
      assert.equal(s.code, EXPECTED[9]); assert.equal(s.hash, "#" + EXPECTED[9]); assert.equal(s.at, s.hist.length - 1);
      assert.ok(seen.length >= 1 && seen.every(c => c === EXPECTED[9]), "wrong/old code painted during slow 10 Next: " + JSON.stringify(seen));
      await cleanOk(page, "slow10");
      const b1 = await slowAt(page);
      await burst(page, "#qprev", 10);
      await slowLanded(page, b1, CODES[0]);
      assert.equal(await page.inputValue("#scratch"), "draft on q1", "scratchpad draft lost on return");
      await page.click("#cluckBtn");
      await page.waitForSelector("#cluck .ask textarea:not(:disabled)", { timeout: 5000 });
      assert.equal(await page.inputValue("#cluck .ask textarea"), "ask draft on q1", "Cluck ask draft lost on return");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7 AC2 short run, no bank in memory, real slow server: late direct load never overwrites the latest hash", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-voice", "off"); } catch { /* blocked */ } });
    const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
    const route = async r => { await new Promise(res => setTimeout(res, 350)); await r.continue(); };
    try {
      await page.route("**/p/*.json", route);
      await page.goto(BASE + "/?ui=v7#CALC1_N01");
      await opened(page, "CALC1_N01", 5000);
      assert.equal(await page.evaluate(() => window.stemBank.code), null, "a bank should not be in memory");
      const qy = page.waitForRequest(r => r.url().endsWith("/p/CALC1_Y01.json"));
      const ry = page.waitForResponse(r => r.url().endsWith("/p/CALC1_Y01.json"));
      const rt = page.waitForResponse(r => r.url().endsWith("/p/CALC1_T01.json"));
      await page.evaluate(() => { location.hash = "#CALC1_Y01"; }); await qy;
      await page.evaluate(() => { location.hash = "#CALC1_T01"; });
      await Promise.all([ry, rt]);
      await opened(page, "CALC1_T01", 4000);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
      assert.equal(await page.$eval("#pcode", e => e.textContent), "CALC1_T01");
      assert.equal(await page.evaluate(() => location.hash), "#CALC1_T01");
      await cleanOk(page, "no-bank slow");
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  await step("390x844 v7 AC3 slow: 5 fast Next then 3 fast Prev = 2nd after start, one queue slot each, clean, key works", async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await slow(page, 300);
      const b0 = await slowAt(page);
      await burst(page, "#qnext", 5);
      await page.waitForFunction(b => window.__slow.started > b, b0, { timeout: 1500 });
      const b1 = await slowAt(page);
      await burst(page, "#qprev", 3);
      await slowLanded(page, b1, EXPECTED[1]);
      const end = EXPECTED[1], s = await snap(page);
      assert.equal(s.code, end); assert.equal(s.hash, "#" + end);
      assert.deepEqual(s.hist, [CODES[0], ...EXPECTED.slice(0, 5)], "queue history after 5 Next");
      assert.equal(s.at, 2, "queue slot after 3 Prev");
      await cleanOk(page, "5 Next 3 Prev");
      await keyOk(page, end);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  for (const [kind, bad, setup] of [["broken #%", "#%", false], ["missing 404", "#CALC1_ZZZ", true]]) await step(`390x844 v7 slow AC3: Next, ${kind} hash in the middle, Prev = first question, #first, clean, key works`, async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await slow(page, 300);
      const b0 = await slowAt(page);
      await page.click("#qnext");
      await page.waitForFunction(b => window.__slow.started > b, b0, { timeout: 1500 });
      const b1 = await slowAt(page);
      await page.evaluate(h => { location.hash = h; }, bad);
      if (setup) await page.waitForFunction(() => /not found/i.test(document.querySelector("#entryMsg")?.textContent || ""), null, { timeout: 4000 });
      await page.evaluate(() => document.querySelector("#qprev").click());
      const ok = await page.waitForFunction(([b, c]) => window.__slow.done === window.__slow.started && window.__slow.started >= b
        && location.hash === "#" + c && document.querySelector("#pcode")?.textContent === c, [b1, CODES[0]], { timeout: 4000 }).then(() => true, () => false);
      const badState = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "", hash: location.hash, msg: document.querySelector("#entryMsg")?.textContent || "", retry: !document.querySelector("#retryLoad")?.hidden }));
      assert.ok(ok, "after " + kind + " + Prev: " + JSON.stringify(badState));
      await cleanOk(page, kind + " Prev");
      await keyOk(page, CODES[0]);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
  for (const way of ["next", "prev", "retry"]) await step(`390x844 v7 AC3: one question load 500s once then works; ${way} ends on the right page, hash, clean, key`, async () => {
    const { ctx, page, errors } = await newPage(browser, "?ui=v7");
    try {
      await page.evaluate(() => { window.fetch = window.__nf; });
      if (way === "prev") { await page.click("#qnext"); await opened(page, EXPECTED[0]); }
      let hits = 0;
      await page.route("**/p/CALC1_ZX1.json", r => (++hits === 1 ? r.fulfill({ status: 500, contentType: "text/plain", body: "no" }) : r.continue()));
      await page.evaluate(() => { location.hash = "#CALC1_ZX1"; });
      await page.waitForFunction(() => /Failed to load/.test(document.querySelector("#entryMsg")?.textContent || "") && !document.querySelector("#retryLoad")?.hidden, null, { timeout: 4000 });
      if (way === "next") { await page.$eval("#qnext", b => b.click()); await opened(page, EXPECTED[0]); }
      else if (way === "prev") { await page.$eval("#qprev", b => b.click()); await opened(page, CODES[0]); }
      else { await page.click("#retryLoad"); await opened(page, EXTRA.code); }
      const want = way === "next" ? EXPECTED[0] : way === "prev" ? CODES[0] : EXTRA.code;
      assert.equal(await page.$eval("#pcode", e => e.textContent), want, way + ": wrong question");
      assert.equal(await page.evaluate(() => location.hash), "#" + want, way + ": wrong hash");
      await cleanOk(page, "500 once " + way);
      await keyOk(page, want);
      assert.deepEqual(errors, [], "page errors: " + errors.join("; "));
    } finally { await ctx.close(); }
  });
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAIL` : "ALL PASS");
process.exit(failures ? 1 : 0);
