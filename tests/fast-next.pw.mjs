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
  body: [{ type: "text", md: `Fast ${i + 1}: 1 + ${i + 1}` }]
}));
const CODES = ITEMS.map(p => p.code);
const SALT = "fastnext-salt";
writeFileSync(join(BANKS, "BANK_FN12.json"), JSON.stringify({ v: 20261022, problems: ITEMS }));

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
async function newPage(browser, flag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(s => { try {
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
} finally {
  await browser.close();
  srv.kill();
}
console.log(failures ? `${failures} FAIL` : "ALL PASS");
process.exit(failures ? 1 : 0);
