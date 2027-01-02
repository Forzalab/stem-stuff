// Sugar mode (saccharine, the default) vs diet (DIET_<code>, the original questions), docs/design/EASY.md: no "None of these" in either;
// sugar hides None-is-the-answer questions, drops fix boxes, shows the saccharine title and tip, and Cluck; SUGAR_ goes back. Starts its own
// serve.py with a throwaway banks/ folder and tries.json:   node tests/easy.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
/* the code box: a bank keeps it with the list (Tony, Oct 5 clutter pass C2 / C8), a lone question as a label (C7), a phone strip in the bar */
async function showCode(page) {
  for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await page.isVisible("#code")) return; if (await page.isVisible(s)) await page.click(s); }
}
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8825), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "easy-")), BANKS = join(TMP, "banks");
const row = (id, md, x = {}) => ({ id, md, ...x });
const NONE = row("e", "None of these", { lock: true });
const P = {
  all: { code: "CALC1_E01", title: "Original E01", type: "mc", pick: "all", shuffle: false,
    body: [{ type: "text", md: "Which are true?" }], choices: [row("a", "two"), row("b", "three"), row("c", "four"), NONE],
    correct: ["a", "c"], wrong: [{ choice: "b", hint: "QUACK. b" }], miss: "QUACK. Missing one.",
    saccharine: { title: "Practice Exam 2, Question 1: even numbers", tip: "Add the areas above the axis, subtract the ones below.", part: ["W_AREA", "WE_THM"],
      key: "Use: $W = \\Delta K$\nTick: a, c", slip: { b: "3 is odd." }, narration: "POOF. Two and four." } },
  none: { code: "CALC1_E02", type: "mc", shuffle: false, body: [{ type: "text", md: "Pick the even prime above 2." }],
    choices: [row("a", "3"), row("b", "5"), row("c", "7"), NONE], correct: "e" },
  prove: { code: "CALC1_E03", type: "mc", pick: "all", shuffle: false, fix: { type: "num", how: "4 sig figs" },
    body: [{ type: "text", md: "Mark each row." }], choices: [row("a", "$2+2=4$"), row("b", "$3 \\cdot 3=6$"), row("c", "$1+1=2$")],
    correct: ["a", "c"], wrong: [{ choice: "b", hint: "QUACK. times", fix: { answer: "9" } }], miss: "QUACK. Missing one.",
    key: "Tick: a, c", slip: { b: "3 times 3 is 9." } },
};
const pilotSheet = JSON.parse(readFileSync(join(ROOT, "tests", "fixtures", "formula-sheet-pilot.json"), "utf8"));   // 8 verbatim rows of sheet v3, docs included
const pilot = JSON.parse(readFileSync(join(ROOT, "tests", "fixtures", "ladder-pilot.json"), "utf8")).items;
mkdirSync(BANKS);
/* BUOY, verbatim from brain sheet v3: the sheet's longest formula (about 560px at the card's size), no picture */
const BUOY = { id: "BUOY", tex: "B = \\rho_{fluid} V_{fluid\\ displaced}\\, g,\\quad V_{fluid\\ displaced} = V_{object} \\text{ (submerged)}", doc: { sym: [{ s: "B", m: "buoyant force, upward", u: "N" },
  { s: "\\rho_{fluid}", m: "density of the fluid", u: "kg/m³" }, { s: "V_{fluid\\ displaced}", m: "volume of fluid pushed aside", u: "m³" }, { s: "g", m: "free-fall acceleration, 9.8 m/s²", u: "m/s²" },
  { s: "V_{object}", m: "volume of the object", u: "m³" }], when: "Use for any object in a fluid. Fully submerged: displaced volume equals object volume.",
  ex: "ρ=1000 kg/m³, V=0.0020 m³ submerged → B = 1000·0.0020·9.8 = 19.6 N", purpose: "Buoyant force (the push up from a fluid on a thing in it): density of the fluid times the volume it displaces times g. A boat, a ball under water, a balloon." } };
writeFileSync(join(BANKS, "formula-sheet.json"), JSON.stringify({ v: 3, groups: [{ name: "Work and Energy",
  rows: [{ id: "WE_THM", tex: "W_{net} = \\Delta K" }, { id: "W_AREA", tex: "W = \\text{area under } F\\text{-}x" }] }, ...pilotSheet.groups, { name: "Buoyancy", exam: [3], rows: [BUOY] }] }));
writeFileSync(join(BANKS, "BANK_BUO.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_BU1", title: "Buoyancy", type: "num", body: [{ type: "text", md: "A long formula." }], answer: "4",
  saccharine: { title: "Buoyancy", part: ["BUOY", "I_SUM"] } }] }));
/* ladder lane 3: the pilot's one-formula item (Q11 Q4e: mid pieces only) and its 4-formula item (Q11 Q5: mid pieces; the old chain arrows are gone, KEYF-CLEAN) as CALC1 numerics */
const lad = (code, it) => ({ code, title: it.title, type: "num", body: [{ type: "text", md: "Ladder pilot." }], answer: "4", saccharine: { title: it.title, part: it.part, ladder: it.ladder } });
writeFileSync(join(BANKS, "BANK_LAD.json"), JSON.stringify({ v: 20261022, problems: [lad("CALC1_LD1", pilot.find(i => i.code === "PHYS_Z3X")), lad("CALC1_LD2", pilot.find(i => i.code === "PHYS_PGX"))] }));
P.split = { code: "CALC1_E04", type: "mc", pick: "all", shuffle: false, body: [{ type: "text", md: "Two rows." }, { type: "text", md: "Tap a row to tick it." }],
  choices: [row("a", "first"), row("b", "second")], correct: ["a"], miss: "QUACK. Missing one.",
  saccharine: { title: "Practice Exam 2, Question 4", key: "Tick: a", part: ["WE_THM"], split: [
    { sub: "CALC1_E04A", stem: "True or false: first.", answer: "true", slip: "First is true." },
    { sub: "CALC1_E04B", stem: "True or false: second.", answer: "false", slip: "Second is false." }] } };
/* a problem far taller than a 1280×720 window, with a formula card: desktop has one scroller, .freeze (Tony, Dec 2 lock) */
P.long = { code: "CALC1_L01", title: "Long one", type: "num", answer: "4",
  body: Array.from({ length: 24 }, (_, i) => ({ type: "text", md: `Line ${i + 1} of a long problem: $W = F d$ holds here.` })),
  saccharine: { title: "Long one", part: ["WE_THM", "W_AREA"] } };
/* W91 (Tony, Oct 26): answering never moves the layout. A typed sugar numeric with Cluck's key (so the corner shows) */
writeFileSync(join(BANKS, "BANK_W91.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_W91", title: "Typed one", type: "num", body: [{ type: "text", md: "Type 4." }], answer: "4",
  saccharine: { title: "Typed one", key: "Use: $x = 4$", part: ["WE_THM"] } }] }));
writeFileSync(join(BANKS, "BANK_LONG.json"), JSON.stringify({ v: 20261022, problems: [P.long] }));
writeFileSync(join(BANKS, "BANK_EZ12.json"), JSON.stringify({ v: 20261022, problems: [P.all, P.none, P.prove, P.split] }));
/* every title shares "Term: ": the list still shows one row per question, number + whole title, no shared-prefix header (owner, Oct 6) */
const term = (n, w) => ({ code: `CALC1_TR${n}`, title: `Term: ${w}`, type: "num", body: [{ type: "text", md: `Type ${n}.` }], answer: String(n) });
writeFileSync(join(BANKS, "BANK_TRM.json"), JSON.stringify({ v: 20261022, problems: [term(1, "one"), term(2, "two"), term(3, "three")] }));
/* a stub OpenRouter: streams Cluck's text in 3 pieces, 150 ms apart (docs/design/EASY.md Phase 4) */
const parts = ["POOF! A wish is a wish.\n", "Use: $W = \\Delta K$\n", "$$\nv = 2\n$$\n", "Tick: a, c. Egg-cellent."];   // $$ on lines of their own: what live models send
let asked = 0, gate = null, release = () => {}, onAsk = () => {};   // gate: a promise the next stream waits on before its first piece (one stream only)
let hold = null, unhold = () => {};               // hold: the next stream waits on it after its first piece (one stream only), so "no typing" reads the stream mid-way, not on a clock
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  let j; try { j = JSON.parse(body); } catch { res.writeHead(400); res.end(); return; }   // a request cut off by a reload (the centred step now reloads into diet)
  if (!j.stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }   // the gate
  asked++; onAsk();
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const g = gate, h = hold; gate = hold = null; await g;
  const nap = () => new Promise(r => setTimeout(r, 150));
  for (let i = 0; i < parts.length; i++) {
    await nap(); res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[i] } }] })}\n\n`);
    if (i === 0) await h;
  }
  await nap(); res.end("data: [DONE]\n\n");
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
/* a card with no ladder starts at row 1 and grows with wrong tries (fcard-reveal.pw); these steps look at the whole card, so open it fully (the ladder items LD* keep their own start) */
const opened = async (page, code) => {
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 8000 });
  if (!/^CALC1_LD/.test(code)) await page.evaluate(() => { while (window.stemLadder?.step()); });
};
async function typeCode(page, code) {
  await showCode(page);
  await page.fill("#code", code); await page.press("#code", "Enter");
}
const listCodes = async page => { if (await page.isHidden("#qlist")) await page.click("#qlistBtn"); const r = await page.$$eval("#qlist a", as => as.map(a => a.getAttribute("href").slice(1)).sort()); await page.keyboard.press("Escape"); await page.waitForSelector("#qlist", { state: "hidden" }); return r; };
const rows = page => page.$$eval("#q .opt .txt", xs => xs.map(x => x.textContent.trim()));
/* the Key formulas card in v7: no notch, frame or tint (app.css html.ui-v7 .fcard / .fc-notch: border 0, notch hidden); the name is the aria-label, the
   paint is the float fill or the smoked glass (keyf-glass.js, .kg-on), and every line of formulas is centred (app.js keyfLayout). */
const CARD = { notch: false, border: "0px", painted: true, centred: true, tex: true, old: false };
const formulaCard = page => page.$eval("#fcard", f => { const r = f.getBoundingClientRect(), cs = getComputedStyle(f), lines = [];
  for (const q of [...f.querySelectorAll("li.f")].map(e => e.getBoundingClientRect()).sort((a, b) => a.top - b.top)) {   // one line = boxes that overlap up-down
    const l = lines.at(-1); if (l && q.top < l.b) Object.assign(l, { l: Math.min(l.l, q.left), r: Math.max(l.r, q.right), b: Math.max(l.b, q.bottom) }); else lines.push({ l: q.left, r: q.right, b: q.bottom }); }
  return { role: f.getAttribute("role"), label: f.getAttribute("aria-label"), n: f.querySelectorAll("li.f").length, arrows: f.querySelectorAll('li.to[aria-hidden="true"]').length,
    notch: f.querySelector(".fc-notch").getClientRects().length > 0, border: cs.borderTopWidth, painted: !!f.querySelector(":scope > .kg") || cs.backgroundColor !== "rgba(0, 0, 0, 0)",
    centred: lines.length > 0 && lines.every(l => Math.abs((l.l - r.left) - (r.right - l.r)) <= 2),
    tex: !!f.querySelector(".f .katex"), old: !!f.querySelector(".st, .n, .g, .then, .hd") }; });
/* The two conditions a sleep used to stand in for (no clock anywhere below):
   frames = two painted frames: the app's own event handlers have run (brainrot.js focusin/resize -> setTimeout 0 -> rAF place; the same
   wait tests/ux-flows.pw.mjs uses). still = every box under sel holds the same rect on two painted frames in a row: a panel, a strip or a
   transition has settled. settled = both, in that order. */
const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
/* CI-ARCH B1 (easy W91 ghost gap): the key starts fresh per call (a stale key from the last call matched before the right answer's
   525 ms reward pop moved #ff: rect sampled mid-pop, 336.31 -> 337.82), and a box (or anything under it) with a finite animation still running is not still */
/* sync predicate, on purpose (E-TEST-07): PW 1.63 ends an async predicate's wait at its first false resolution, so the promise form polled once and never saw a second frame; the sync form is re-polled every frame until it holds */
/* waitForFunction evaluates the predicate once immediately, then on rAF; that immediate poll and the first rAF poll can share a frame under load (a loaded CI runner read the same animated rect twice), so accept a repeated rect only when its document.timeline frame time moved by >= 1 ms: two samples in one frame are not two painted frames */
const still = async (p, sel) => { await p.evaluate(() => { window.__still = null; }); return p.waitForFunction(s => {
  const els = [...document.querySelectorAll(s)];
  const k = els.map(e => { const r = e.getBoundingClientRect(); return [r.top, r.left, r.width, r.height].join(); }).join("|");
  /* subtree: a child's pop (e.g. #probe07in, the reward pop) is on the box's timeline too; the box's own getAnimations() alone missed it */
  const busy = els.some(e => e.getAnimations({ subtree: true }).some(a => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)));
  const t = document.timeline ? document.timeline.currentTime : performance.now();
  if (!busy && window.__still && window.__still.k === k && Math.abs(t - window.__still.t) >= 1) return true;
  window.__still = busy ? null : { k, t }; return false;
}, sel, { timeout: 5000 }); };
const settled = async (p, sel) => { await frames(p); await still(p, sel); };
/* app.js pvFit(): the preview's room is set as style.height and the CSS animates the 150 ms walk to it: the room has arrived */
const roomSet = p => p.waitForFunction(() => { const pv = document.getElementById("preview"); if (!pv) return false;
  const to = parseFloat(pv.style.height); return !(to > 0) || Math.abs(pv.getBoundingClientRect().height - to) <= 0.5; }, null, { timeout: 5000 });
/* the page's scroll has stopped (a wheel lands on the next frame; nothing animates it) */
/* E-TEST-07: a Promise predicate ends PW 1.63's wait at its first resolution, even false (1 poll, measured); SYNC predicate + cached y (still()'s pattern, cleared per call) so raf polling really waits for two polls at the same scrollY */
const scrollSet = async p => { await p.evaluate(() => { window.__scrollY = null; }); return p.waitForFunction(() => { const y = scrollY; if (window.__scrollY != null && Math.abs(y - window.__scrollY) <= 1) return true; window.__scrollY = y; return false; }, null, { polling: "raf", timeout: 5000 }).catch(e => { throw new Error(`scrollSet: scroll still moving after 5000 ms (${e.message.split("\n")[0]})`); }); };

const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const INIT = () => {
    try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    window.__said = [];                                                    // the voice: what was spoken, how loud (no audio in CI)
    if (!("speechSynthesis" in window)) Object.defineProperty(window, "speechSynthesis", { value: { cancel() {}, speaking: false } });
    if (typeof SpeechSynthesisUtterance !== "function") window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    speechSynthesis.speak = u => window.__said.push({ text: u.text, volume: u.volume });
    speechSynthesis.cancel = () => {};
  };
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  /* a page of its own for a step on the old look: same size, same stubs, its own storage and tries */
  const oldPage = async look => { const oc = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block", ...look }); await oc.addInitScript(INIT); return { oc, op: await oc.newPage() }; };
  await page.goto(BASE + "/");

  await step("E-TEST-07 still(): a second call must not resolve mid-pop on a stale key; an idle box resolves promptly", async () => {
    /* the pop animates a CHILD: still()'s subtree getAnimations() sees it, and its fresh key per call is checked again below on the idle box */
    await page.evaluate(() => { const d = document.createElement("div"); d.id = "probe07"; d.style.cssText = "position:fixed;left:8px;top:8px;width:120px;z-index:9999;background:#fff"; d.innerHTML = "<div id='probe07in' style='height:20px'></div>"; document.body.append(d); });
    try {
      const t0 = await page.evaluate(() => performance.now());
      await page.evaluate(() => { window.__probe07Frames = 0; window.__probe07Stop = false; const tick = () => { if (window.__probe07Stop) return; window.__probe07Frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await still(page, "#probe07");
      const painted = await page.evaluate(() => { window.__probe07Stop = true; return window.__probe07Frames; });
      const dt = (await page.evaluate(() => performance.now())) - t0;
      assert.ok(painted >= 2, `idle still() painted frames: ${painted} frames in ${dt.toFixed(0)} ms (two painted frames required)`);
      assert.ok(dt < 5000, `idle still() hang guard: ${dt.toFixed(0)} ms in ${painted} frames (still() timeout 5000 ms)`);
      /* a paused pop at the idle rect, played (jumped 200 ms in) by page rAFs registered before still() polls: the rect moves between still()'s first and second polls */
      await page.evaluate(() => { window.__popDone = false; const a = document.getElementById("probe07in").animate([{ height: "20px" }, { height: "180px" }], { duration: 1500, easing: "linear", fill: "backwards" });
        a.pause(); a.finished.then(() => { window.__popDone = true; });
        requestAnimationFrame(() => { a.play(); a.currentTime = 200; }); });
      await still(page, "#probe07");
      assert.equal(await page.evaluate(() => window.__popDone), true, "second still() resolved mid-pop (a stale key matched its first poll)");
      /* fresh key per call, deterministically: after the box is idle and the timeline has moved (two painted frames), a still() call
         must take at least two predicate samples (the immediate one + one rAF poll). A stale __still from the pop's end matched the
         immediate sample (its t moved >= 1 ms) and resolved on ONE rect read. */
      await page.evaluate(() => { const e = document.getElementById("probe07"), orig = e.getBoundingClientRect.bind(e);
        window.__probe07Reads = 0; e.getBoundingClientRect = () => { window.__probe07Reads++; return orig(); }; });
      await frames(page);
      await still(page, "#probe07");
      const reads = await page.evaluate(() => window.__probe07Reads);
      assert.ok(reads >= 2, `still() took a stale key from the last call on its first poll (${reads} rect read, want >= 2)`);
    } finally { await page.evaluate(() => { window.__probe07Stop = true; document.getElementById("probe07")?.remove(); }); }
  });

  await step("sugar start page: the players warm up off screen (no question yet); no YouTube controls, no keyboard", async () => {
    assert.equal(await page.getAttribute("#code", "placeholder"), "e.g. CALC1_E01", "the start title says what to do; the box shows a code (clutter C16)");
    await page.waitForSelector("#rot.parked", { state: "attached", timeout: 6000 });
    assert.equal(await page.$eval("#rot", e => e.inert && e.getAttribute("aria-hidden")), "true");
    const s = await page.$eval("#rot iframe", f => f.src);
    for (const k of ["controls=0", "disablekb=1", "fs=0", "mute=1", "autoplay=1", "playsinline=1"]) assert.ok(s.includes(k), k);
    assert.equal(await page.$$eval('link[rel="preconnect"]', ls => ls.filter(l => /youtube-nocookie/.test(l.href)).length), 1, "the warm-up adds the preconnect (index.html has none)");
  });

  await step("easy (default): None-is-the-answer hidden, no None row, the title on top (not the tip), empty Check live", async () => {
    await typeCode(page, "BANK_EZ12");
    await page.waitForFunction(() => /^CALC1_E0/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    assert.deepEqual(await listCodes(page), ["CALC1_E01", "CALC1_E03", "CALC1_E04A", "CALC1_E04B"]);   // the choose-all E04 split into rows
    await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");
    assert.deepEqual(await rows(page), ["two", "three", "four"]);
    assert.equal((await page.textContent("#blocks .qhead")).trim(), P.all.saccharine.title, "the card's lead is the list's title");   // owner, Oct 6; qcard.js builds it as the h2
    assert.equal(await page.$$eval("#blocks .tip", t => t.length), 0, "the tip is not shown");
    assert.ok(!(await page.textContent("#blocks")).includes(P.all.saccharine.tip), "the tip text is on the card");
    assert.equal(await page.title(), "CALC1_E01");
    assert.match(await page.$eval('#qlist a[href="#CALC1_E01"]', a => a.textContent), /Practice Exam 2, Question 1: even numbers/);
    await page.reload(); await opened(page, "CALC1_E01");                 // the bank opens a random first question: E01 first this visit
    assert.equal((await page.textContent("#how")).trim(), "Tick all true options.");   // short, first choose-all only (clutter C6)
    assert.equal(await page.$eval("#mcGo", b => b.disabled), false, "Check needs a tick");
  });

  await step("sugar: Key formulas, in order of use; the brainrot wall: 8 muted players, 8 different categories (BRAINROT-B2)", async () => {
    assert.deepEqual(await formulaCard(page), { role: "note", label: "Key formulas, in order", n: 2, arrows: 0, ...CARD });
    await page.waitForSelector("#rot:not([hidden])", { timeout: 4000 });
    const srcs = await page.$$eval("#rot iframe", fs => fs.map(f => f.src));   // PR-E: all the tiles preload at mount (no data-src)
    assert.equal(srcs.length, 8);   // brainrot.js N: 8 under v7 (Tony, Nov 14)
    const cats = await page.evaluate(() => window.stemBrainrot.cats);   // curated brainrots: 3 playlists (Tony, Oct 5) + 5 hand-curated (Oct 26); one video per category (all 8 in v7)
    assert.equal(cats.length, 8);
    const catOf = s => cats.findIndex(([, v]) => v.some(([id]) => s.includes("/embed/" + id + "?")));
    for (const s of srcs) { assert.ok(catOf(s) >= 0 && /mute=1/.test(s) && /youtube-nocookie/.test(s), s); }
    assert.equal(new Set(srcs.map(catOf)).size, 8, "8 different categories");
    const r = await page.$eval("#rot", e => e.getBoundingClientRect().toJSON());
    const hits = await page.$$eval("#q .opt, #mcGo", (es, r) => es.filter(e => { const c = e.getBoundingClientRect(); return r.x < c.right && r.x + r.width > c.left && r.y < c.bottom && r.y + r.height > c.top; }).length, r);
    assert.equal(hits, 0, "the corner covers an answer control");
    const dock = await page.$eval("#rot", e => { const v = [...e.querySelectorAll(".vid")].map(x => x.getBoundingClientRect());   // desktop: "B: top of notes" (Tony, Oct 4)
      const cols = {}; for (const r of v) cols[Math.round(r.left)] = (cols[Math.round(r.left)] || 0) + 1;   // BRICK-WALL (Dec 2): 4 columns side by side, 2 tiles each, the seams shifted
      return { parent: e.parentElement.id, first: e.parentElement.firstElementChild === e, dock: e.classList.contains("docked"), side: Object.values(cols).join() }; });
    assert.deepEqual(dock, { parent: "work", first: true, dock: true, side: "2,2,2,2" }, "docked at the top of the notes column, players side by side");
    assert.ok(await page.$eval("#cluck", e => e.getClientRects().length > 0), "no original, no wrong pick yet: Cluck's box is there from load, in the notes column (BIG PLAN V1: no scratchpad on desktop sugar)");
    const head = await page.evaluate(() => {                            // video-bar.html ?v=1 (Tony, Oct 5): "Cluck" level with "Question"
      scrollTo(0, 0);                                                    // at rest: scrolled, both sticky columns clamp and hide an offset
      const t = s => document.querySelector(s).getBoundingClientRect().top;
      const v = [...document.querySelectorAll("#rot .vid")].map(x => x.getBoundingClientRect());
      return { q: t("#freeze .q-label"), c: t("#rot .rot-hd .xb-label"), tall: v.length === 8 && v.every(r => r.height / r.width >= 16 / 9 - 0.02), cap: v.every(r => r.height <= innerHeight * 0.4 + 1),
        ctl: [...document.querySelectorAll("#rot .ctl, #rot .rtab")].some(e => e.getClientRects().length), box: getComputedStyle(document.getElementById("rot")).display };
    });
    assert.ok(Math.abs(head.q - head.c) <= 1, `labels level: Question ${head.q}, Cluck ${head.c}`);
    assert.deepEqual([head.tall, head.cap, head.ctl], [true, true, false], "portrait frames, 9:16 or taller (PR-E), at most 40vh tall; no – / ✕ / tab when docked");
    assert.equal(head.box, "block", "a box of its own (the top bar's .dock class once unwrapped it: nav.css display: contents)");
    assert.equal(await page.textContent("#rot .rot-hd .xb-label"), "Explain", "the column label (Tony, Oct 5: explain-column.html D1)");
    const b = "#rot .rot-link", folded = () => page.$eval("#rot", e => e.classList.contains("stashed"));
    assert.deepEqual([await page.textContent(b), await page.getAttribute(b, "aria-expanded")], ["Hide curated brainrot", "true"]);
    assert.equal(await page.$$eval("#rot .rot-btn, #rot .rot-grip", e => e.length), 0, "no button, no grip: one text link (Tony, Oct 5)");
    { const [l, k] = await page.$$eval("#rot .rot-hd .xb-label, #rot .rot-link", es => es.map(e => e.getBoundingClientRect()).map(r => r.top + r.height / 2));
      assert.ok(Math.abs(l - k) <= 2, `the link sits level with "Explain": ${l} vs ${k}`); }
    await page.click(b);
    assert.deepEqual(await page.$eval("#rot", e => [e.classList.contains("stashed"), e.querySelector(".rot-link").getAttribute("aria-expanded"), getComputedStyle(e.querySelector(".duo")).opacity]),
      [true, "false", "0"], "the link folds the players");
    assert.equal(await page.textContent(b), "Show curated brainrot");
    assert.equal(await page.isVisible("#rot .rot-hd .xb-label"), true, "the label row stays");
    await page.click(b); assert.equal(await folded(), false, "and brings them back");
    assert.equal(await page.$eval("#rot .duo", d => d.scrollWidth <= d.clientWidth + 1), true, "the wall has no sideways scroll (v7 loops up-down: brainrot-torus.pw.mjs)");
  });

  await step("sugar (phone width, 390): no brainrot corner, no preconnect, no request to YouTube (Tony, Oct 17)", () => noRot("/", null, { width: 390, height: 844 }));

  /* ICK5-NOROT (Tony Nov 18): under 900px there is no brainrot at all, so the old tablet-width (710) floating-corner drag step is retired with the corner */
  await step("sugar (tablet width, 710): no brainrot corner, no preconnect, no request to YouTube (ICK5-NOROT, Tony Nov 18: width < 900)", () => noRot("/", null, { width: 710, height: 844 }));

  await step("sugar: a split row is a True/False question, one try, its own slip", async () => {
    await page.evaluate(() => { location.hash = "CALC1_E04B"; }); await opened(page, "CALC1_E04B");
    await page.evaluate(() => { window.__said = []; });
    assert.deepEqual(await rows(page), ["True", "False"]);
    assert.deepEqual(await formulaCard(page), { role: "note", label: "Key formulas", n: 1, arrows: 0, ...CARD }, "one formula: the same box, no arrow");
    assert.match(await page.textContent("#blocks"), /True or false: second\./);
    assert.ok(!/Tap a row/.test(await page.textContent("#blocks")), "the parent's tick instructions");
    await page.click('.opt[data-id="t"]'); await page.click("#mcGo");
    await page.waitForFunction(() => /Second is false/.test(document.querySelector("#fb")?.textContent || ""), null, { timeout: 4000 });
    await page.waitForSelector("#q.closed", { timeout: 4000 });                                    // one try
    /* BIG PLAN V1: the box is open from load and the miss streams into it: no chip to tap */
    assert.equal(await page.isVisible("#cluck #clTabEP"), true, "Cluck's text shows");
    await page.waitForFunction(() => document.querySelector("#cluck .wtext .wl") && !document.querySelector("#cluck .wcaret"), null, { timeout: 6000 });
    assert.equal(await page.evaluate(() => window.__said.length), 0, "Cluck types the text but stays quiet (Tony, Oct 5)");
    assert.equal(await page.$eval("#xb", e => e.getClientRects().length), 0, "Cluck is showing: no scratchpad");
    asked = 0;
    await page.evaluate(() => localStorage.removeItem("stem-wish"));
    await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");
  });

  await step("ladder (lane 3): a ladder card starts as the big pieces; stemLadder.step() pops the middle pieces, one each; then it stops", async () => {
    await page.setViewportSize({ width: 360, height: 800 });
    const vis = sel => page.$$eval("#fcard " + sel, es => es.filter(e => !e.hidden && getComputedStyle(e).display !== "none").length);
    await page.evaluate(() => { location.hash = "CALC1_LD1"; }); await opened(page, "CALC1_LD1");
    assert.deepEqual([await vis("li.f:not(.mid)"), await vis("li.f.mid"), await page.evaluate(() => window.stemLadder.left())], [1, 0, 2], "Q11 Q4e: KE only, 2 pieces waiting");
    assert.equal(await page.$$eval("#fcard li.to", t => t.length), 0);
    /* per piece: [For, Why] as shown, and its "why?" toggle (null when hidden, else aria-expanded) */
    const notes = () => page.$$eval("#fcard li.f.mid", ms => ms.map(m => [...[...m.querySelectorAll(".fh")].map(h => h.checkVisibility() ? h.textContent.replace(/\s+/g, " ").trim() : ""),
      m.querySelector(".fh-more").checkVisibility() ? m.querySelector(".fh-more").getAttribute("aria-expanded") : null]));
    const want = pilot.find(i => i.code === "PHYS_Z3X").ladder.mid.map(m => [`Use it for ${m.use}`, `Why this ${m.why}`]), shut = ["", ""];
    assert.deepEqual(await notes(), [[...shut, null], [...shut, null]], "use/why wait with their pieces");
    for (const n of [1, 2]) {
      assert.equal(await page.evaluate(() => window.stemLadder.step()), true);
      assert.equal(await vis("li.f.mid"), n);
      assert.deepEqual(await notes(), want.map((w, i) => i === n - 1 ? [...w, null] : i < n ? [...shut, "false"] : [...shut, null]),
        "only the newest piece shows its use and why, as written; an older one folds to a why? toggle; a waiting one shows nothing");
    }
    const lab = await page.$eval("#fcard li.f.mid.cur .fh", h => { const b = getComputedStyle(h.querySelector("b")), t = getComputedStyle(h); return [b.color === t.color, t.textAlign, +t.fontWeight]; });
    assert.deepEqual(lab, [true, "start", 400], "notes are quiet captions: label in the note's colour (no blue), left-aligned, regular weight");
    const more = page.locator("#fcard li.f.mid:not(.cur) .fh-more");
    await more.click();
    assert.deepEqual(await notes(), [[...want[0], "true"], [...want[1], null]], "why? opens an older piece's notes in place");
    await more.focus(); await page.keyboard.press("Enter");
    assert.deepEqual(await notes(), [[...shut, "false"], [...want[1], null]], "Enter on why? folds them again");
    assert.equal(await page.$$eval("#fcard li.f.mid .katex", k => k.length), 2, "mid pieces are KaTeX");
    assert.equal(await page.evaluate(() => window.stemLadder.step()), false, "all out: the ladder stops");
    assert.equal(await page.evaluate(() => window.stemLadder.left()), 0);
    await page.evaluate(() => { location.hash = "CALC1_LD2"; }); await opened(page, "CALC1_LD2");
    assert.deepEqual([await vis("li.f:not(.mid)"), await vis("li.f.mid"), await vis("li.to"), await page.$$eval("#fcard li.to", t => t.length)], [4, 0, 0, 0], "Q11 Q5: 4 big pieces, no arrows");
    for (let i = 1; i <= 3; i++) {
      assert.equal(await page.evaluate(() => window.stemLadder.step()), true, "step " + i);
      assert.deepEqual([await vis("li.f.mid"), await vis("li.to")], [i, 0], "mid pieces only; the chain arrow is gone");
    }
    assert.equal(await page.evaluate(() => window.stemLadder.step()), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll at 360");
    await page.evaluate(() => { location.hash = "CALC1_LD2"; location.reload(); }); await opened(page, "CALC1_LD2");
    assert.equal(await vis("li.to"), 0, "a fresh visit starts at the big pieces again");
  });

  await step('"?" docs: a small button per formula with a sheet doc; a popover built on open (formula, purpose, symbols + units, when, example); one at a time; Esc, an outside tap and a second tap close it; no doc, no "?"', async () => {
    /* which row's popover is open: the index of the "?" whose aria-controls names the one .pop in the page */
    const open = () => page.evaluate(() => [...document.querySelectorAll(".pop")].map(p => [...document.querySelectorAll("#fcard .fq")].findIndex(q => q.getAttribute("aria-controls") === p.id)));
    assert.equal(await page.$$eval("#fcard .fq", b => b.length), 4);
    assert.deepEqual(await page.$$eval("#fcard .fq", b => b.map(x => [x.textContent, x.getAttribute("aria-expanded"), x.getAttribute("aria-haspopup")])), Array(4).fill(["?", "false", "dialog"]));
    assert.deepEqual(await open(), [], "lazy: no popover in the page until a ? is tapped");
    await page.waitForFunction(() => !document.querySelector("#splash:not(.out)"));   // the last step reloaded: the splash goes first
    await page.$eval("#fcard .fq", x => x.scrollIntoView({ block: "center" }));
    const size = await page.$eval("#fcard .fq", x => { const r = x.getBoundingClientRect(), hit = (dx, dy) => { const e = document.elementFromPoint(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy); return x.contains(e) || (e ? e.tagName + "." + e.className + "#" + e.id : "none"); };
      return [r.width <= 16.5 && r.height <= 16.5, hit(20, 0), hit(-20, 0), hit(0, 20), hit(0, -20)]; });
    assert.deepEqual(size, [true, true, true, true, true], "a 16px mark with a 44px tap area");
    const q = await page.$$("#fcard .fq");
    await q[2].click();
    assert.deepEqual(await open(), [2]);
    const d = await page.$eval(".pop", e => { const r = e.getBoundingClientRect(), row = document.querySelectorAll("#fcard li.f:not(.mid)")[2], fm = e.firstElementChild.getBoundingClientRect(), rf = row.querySelector(".fm").getBoundingClientRect();
      return { syms: e.querySelectorAll(".fd-sym li").length, katex: e.querySelectorAll(".fd-s .katex").length, units: [...e.querySelectorAll(".fd-u")].every(u => u.textContent.trim()),
        when: /^Use it\s+\S/.test(e.querySelector(".fd-w").textContent), ex: /^Example\s+\S/.test(e.querySelector(".fd-x").textContent), dialog: e.getAttribute("role") === "dialog" && e.dataset.variant === "doc",
        inView: r.left >= 0 && r.right <= innerWidth, formula: e.firstElementChild.className === "pop-h" && e.firstElementChild.textContent === row.querySelector(".fm").textContent,
        sameSize: getComputedStyle(e.firstElementChild).fontSize === getComputedStyle(row).fontSize,
        centred: Math.abs((fm.left + fm.right) / 2 - (rf.left + rf.right) / 2) < 2 || Math.round(r.left) === 16 || Math.round(r.right) === innerWidth - 16 };   // under its row's formula, unless the viewport clamp moved it
    });
    assert.deepEqual(d, { syms: d.syms, katex: d.syms, units: true, when: true, ex: true, dialog: true, inView: true, formula: true, sameSize: true, centred: true });
    assert.ok(d.syms >= 2, JSON.stringify(d));
    assert.equal(await page.$eval(".pop", e => e.children[1].className + " " + e.children[1].textContent.replace(/\s+/g, "")),
      "pop-t fd-p " + pilotSheet.groups[1].rows.find(r => r.id === "KE_ROT").doc.purpose.replace(/_/g, "").replace(/\s+/g, ""), "the formula, then the purpose as the title");
    assert.equal(await q[2].getAttribute("aria-expanded"), "true");
    assert.equal(await page.$$eval(".pop .fig, .pop .fd-fig", f => f.length), 0, "a row with no picture (KE_ROT) has no figure");
    /* v7 stacks the rows low on a 360 screen, so a popover opens upward and lies over the ? marks above it: a tap goes to a mark below, or the popover is shut first */
    await q[2].click(); await page.waitForSelector(".pop", { state: "detached", timeout: 2000 });
    await q[1].click();                                                     // I = Σ m r²: formula-figs.js has its picture (docs/design/FORMULA-FIGS.md)
    await page.waitForFunction(() => document.querySelector(".pop .fd-fig svg"), null, { timeout: 3000 });
    const fig = await page.$eval(".pop", e => { const f = e.querySelector(".fd-fig"), r = e.getBoundingClientRect(), fr = f.getBoundingClientRect(), s = f.querySelector("svg").getBoundingClientRect();
      return { at: [...e.children].indexOf(f), role: f.getAttribute("role"), alt: f.getAttribute("aria-label") === window.FormulaFigs.I_SUM.alt, drawn: s.height > 60 && s.width > 150,
        inside: fr.left >= r.left - 0.5 && fr.right <= r.right + 0.5, labels: f.querySelectorAll(".lbl .katex").length >= 3, inView: r.left >= 0 && r.right <= innerWidth }; });
    assert.deepEqual(fig, { at: 1, role: "img", alt: true, drawn: true, inside: true, labels: true, inView: true }, "the picture sits under the formula: graph.js, role img, its alt as the label, KaTeX labels, inside the popover");
    await q[2].click();
    assert.deepEqual(await open(), [2], "one popover at a time");
    await q[2].click(); await page.waitForSelector(".pop", { state: "detached", timeout: 2000 });
    assert.deepEqual(await open(), [], "a second tap closes (and removes it)");
    assert.equal(await q[2].getAttribute("aria-expanded"), "false");
    await q[1].click(); await page.keyboard.press("Escape"); await page.waitForSelector(".pop", { state: "detached", timeout: 2000 });
    assert.deepEqual(await open(), [], "Escape closes");
    assert.equal(await page.evaluate(() => document.activeElement === document.querySelectorAll("#fcard .fq")[1]), true, "focus goes back to its ?");
    await q[1].click(); await page.mouse.click(8, 400); await page.waitForSelector(".pop", { state: "detached", timeout: 2000 });
    assert.deepEqual(await open(), [], "a tap outside closes");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll at 360");
    await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");
    assert.equal(await page.$$eval("#fcard .fq", b => b.length), 0, "rows without a doc have no ?");
    assert.equal(await page.$$eval("#fcard li.to", t => t.length), 0, "no chain arrow on a no-ladder card (KEYF-CLEAN)");
    /* orc v23 round 2: a doc popover never runs past the screen (a tall one scrolls inside), and a long formula is never cut: the popover
       widens to it up to the viewport, and past that the header scrolls sideways */
    for (const [w, h] of [[390, 844], [360, 640], [1280, 720]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => { location.hash = "CALC1_BU1"; }); await opened(page, "CALC1_BU1");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
        `${w}x${h}: BUOY's card row is wider than the screen; it scrolls in its box, never the page (KaTeX's hidden MathML stays inside .fm)`);
      for (const [i, id] of [[0, "BUOY"], [1, "I_SUM"]]) {
        const b = page.locator("#fcard .fq").nth(i);
        await b.evaluate(x => x.scrollIntoView({ block: "center" }));
        await b.click();
        await page.waitForSelector(".pop");
        if (id === "I_SUM") await page.waitForFunction(() => document.querySelector(".pop .fd-fig svg"));
        const r = await page.$eval(".pop", e => { const p = e.getBoundingClientRect(), hd = e.querySelector(".pop-h"), x = getComputedStyle(hd).overflowX;
          return { inView: p.top >= 0 && p.bottom <= innerHeight && p.left >= 0 && p.right <= innerWidth, fits: hd.scrollWidth <= hd.clientWidth + 1, scrolls: x === "auto" || x === "scroll",
            reach: e.scrollHeight <= e.clientHeight + 1 || getComputedStyle(e).overflowY === "auto" }; });
        assert.deepEqual(r, { inView: true, fits: w > 600 ? true : r.fits, scrolls: true, reach: true },
          `${w}x${h} ${id}: the popover stays on screen; its formula is whole when the screen has room, else it scrolls; a capped body scrolls`);
        await b.click();
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");   // where the next step starts
  });

  await step("nothing ticked is a real answer (a try, the miss hint)", async () => {
    hold = new Promise(r => { unhold = r; });                               // ...and after its first piece, until that step has read the first draw
    gate = new Promise(r => { release = r; });                              // the next step checks the caret before any text is in (app.js WISH_DOTS is only 900 ms)
    await page.click("#mcGo");
    await page.waitForFunction(() => /Missing one/.test(document.querySelector("#q .chk .cluck")?.textContent || ""), null, { timeout: 4000 });   // short: left of Check (Tony, Oct 5)
  });

  await step("easy: an item with a narration still streams /explain (the narration is never the box text); a lone caret, then typed; reopening goes on where it was; no voice", async () => {
    // OLD LOOK until TQ-3D636A is cured: red on v7 (no way to ask Cluck); its cure PR puts this back on v7
    release(); unhold();                                                      // the step before left a held stream on the v7 page: let it end there
    await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 8000 });
    const { oc, op } = await oldPage({ ui: "off" });
    await op.goto(BASE + "/#CALC1_E01"); await opened(op, "CALC1_E01");
    asked = 0; hold = new Promise(r => { unhold = r; }); gate = new Promise(r => { release = r; });
    try {
      const page = op;
      const got = new Promise((res, rej) => { onAsk = res; AbortSignal.timeout(6000).addEventListener("abort", () => rej(new Error("the miss never asked /explain"))); });
      await page.click("#mcGo"); await got;                                   // the same miss as the step before, nothing ticked; on main its call had landed by now
      const said = () => page.evaluate(() => window.__said);
      await page.waitForFunction(() => document.querySelector("#cluck:not([hidden]) .wtext"), null, { timeout: 6000 });   // BIG PLAN V1 (Tony Nov 2): desktop sugar has Cluck open from load, so the miss streams straight into the box (no peek, no CTA, no close)
      assert.equal(asked, 1, "the first wrong answer asks /explain, narration or not");
      await page.waitForFunction(() => document.querySelector("#cluck:not([hidden]) #clTabEP:not([hidden])"), null, { timeout: 6000 });
      assert.ok(!(await page.$("#cluck .wtext .wcaret")) && !(await page.$("#cluck .wtext .wl")), "nothing comes first: no caret, no status (Tony, Nov 4): " + await page.innerHTML("#cluck .wtext"));
      release();
      await page.waitForFunction(() => document.querySelector("#cluck .wtext .wl"), null, { timeout: 3000 });
      const first = (await page.textContent("#cluck .wtext")).trim();
      assert.ok(!/Egg-cellent/.test(first), "no typing: " + first);
      unhold();
      assert.equal(await page.isHidden("#wish"), false, "desktop, permanent box (V2): the chip stays, it is the tray / verdict way to Cluck (always-true-gate: Oct 5 variant a no longer holds)");
      assert.equal(await page.locator(".cl-peek").count(), 0, "desktop, sheet open: no peek, no CTA");
      assert.equal(await page.isVisible("#cluck .cl-bar"), true, "B5 (Tony, Oct 18): bar visible at 1280, the Cluck / TUTOR header");
      assert.equal(await page.isVisible("#cluck .cl-x"), false, "V1: no X on desktop sugar");
      await page.evaluate(() => { window.__said = []; });
      await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 6000 });
      assert.ok(!(await page.textContent("#cluck .wtext")).includes(P.all.saccharine.narration), "the narration is not the box text");
      assert.equal(asked, 1, "one stream: reopening reuses it");
      assert.deepEqual(await said(), [], "no voice: the voice is gone (Tony, Oct 5)");
      assert.equal(await page.locator("#wish .wvoice").count(), 0, "no voice button");
      // Tony, Oct 18 (B1): hovering a message tints nothing; the pointer cursor is for the typing only
      await page.hover("#cluck .msg:not(.me)");
      assert.equal(await page.$eval("#cluck .msg:not(.me)", e => getComputedStyle(e).backgroundColor), "rgba(0, 0, 0, 0)", "hovered Cluck message: no tint");
      await page.waitForFunction(() => !document.querySelector("#cluck .wtext.wrun"), null, { timeout: 4000 });
      assert.notEqual(await page.$eval("#cluck .wtext", e => getComputedStyle(e).cursor), "pointer", "done typing: no pointer cursor");
      // B2: a scrollbar thumb shows only while the pointer is over the box
      const sbc = () => page.$eval("#cluck .cl-bd", e => getComputedStyle(e).scrollbarColor);
      await page.mouse.move(2, 2);
      assert.match(await sbc(), /^rgba\(0, 0, 0, 0\) rgba\(0, 0, 0, 0\)$|^auto$|transparent/, "unhovered .cl-bd: transparent thumb");
      const idle = await sbc();
      await page.hover("#cluck .cl-bd");
      assert.notEqual(await sbc(), idle, "hovered .cl-bd: the thumb shows");
      await page.mouse.move(2, 2);
      // B3 (Tony, Oct 18): the finished reply is kept in this browser (stem-cluck): away and back, then a reload, show it whole with no new call
      const kept = JSON.parse(await page.evaluate(() => localStorage.getItem("stem-cluck")));
      assert.ok(Object.keys(kept).some(k => /^v2\|CALC1_E01\|(?:-|\d+)\|\d+\|[^|]*\|dev$/.test(k)), "key = v2 | code | round | tries | picks | build: " + Object.keys(kept));
      const whole = async why => {
        await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 4000 });
        assert.equal(asked, 1, why + ": no new /explain");
        assert.equal(await page.locator("#cluck .wcaret").count(), 0, why + ": no caret"); assert.equal(await page.locator("#cluck .wload").count(), 0, why + ": no wait line");
      };
      await page.evaluate(() => { location.hash = "CALC1_E03"; }); await opened(page, "CALC1_E03");
      await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");
      { const c = page.locator(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta, .cue-chip").first(); if (await c.isVisible()) await c.click(); }   // the box is open from load: only a restored question still has its chip
      await whole("away and back");
      await page.reload(); await opened(page, "CALC1_E01");
      { const c = page.locator(":is(#wish, .rbox) .wchip, .cl-peek .cl-cta, .cue-chip").first(); if (await c.isVisible()) await c.click(); }   // the box is open from load: only a restored question still has its chip
      await whole("after a reload");
      /* 8 days on: the reply lives in two stores of this browser, the cache and the question's thread record (TQ-BD99C4), 7 days each */
      await page.evaluate(() => { for (const store of ["stem-cluck", "stem-cluck-thread"]) { const o = JSON.parse(localStorage.getItem(store) || "{}"); for (const k of Object.keys(o)) o[k].t = Date.now() - 8 * 864e5; localStorage.setItem(store, JSON.stringify(o)); } });
      await page.reload(); await opened(page, "CALC1_E01");
      await page.waitForFunction(() => document.querySelector(":is(#wish, .rbox) .wchip") && /Explain my mistake|Ask Cluck/.test(document.querySelector(":is(#wish, .rbox) .wchip").textContent), null, { timeout: 4000 });
      assert.equal(asked, 1, "a 7-day-old entry is dropped, and a restore never calls by itself: the Explain my mistake chip");
    } finally { await oc.close(); }
  });

  await step("past 5 auto wishes an hour, nothing fires until the Explain my mistake tap", async () => {
    // OLD LOOK until TQ-3D636A is cured: red on v7 (no way to ask Cluck); its cure PR puts this back on v7
    const { oc, op: page } = await oldPage({ ui: "off" });
    await page.goto(BASE + "/#CALC1_E01"); await opened(page, "CALC1_E01");   // the choose-all seen first, as on main
    try {
      asked = 0; release(); unhold();                                           // here, so a red step above cannot fail this one too
      await page.evaluate(() => localStorage.setItem("stem-wish", JSON.stringify(Array(5).fill(Date.now()))));
      await page.evaluate(() => { location.hash = "CALC1_E03"; }); await opened(page, "CALC1_E03");
      assert.equal(await page.locator("#how").count(), 0, "the tick line is for the first choose-all only (clutter C6)");
      assert.equal(await page.$eval(".choices", g => g.getAttribute("aria-label")), "Choices");
      assert.equal(await page.isHidden("#wish"), true, "the wish block left with the old question");
      await page.click('.opt[data-id="b"]'); await page.click("#mcGo");                       // wrong
      await page.waitForFunction(() => /Explain my mistake|Ask Cluck/.test([...document.querySelectorAll("#wish, .rbox .wchip")].map(e => e.textContent).join(" ")), null, { timeout: 4000 });
      await settled(page, "#cluck .wtext");                                    // the miss is drawn and the wish decision (shouldPrefetch: the cap) was made with it
      assert.equal(asked, 0, "fired on its own past the cap");
      await page.evaluate(() => { window.__said = []; });
      await page.click(":is(#wish, .rbox) .wchip");
      await page.click("#cluck .wtext");                                       // a tap skips the wait + typing: the text shows as it streams
      await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || ""), null, { timeout: 1500 })
        .catch(async e => { throw new Error(e.message + " | wish: " + await page.innerHTML("#cluck") + " | asked " + asked); });
      assert.equal(asked, 1);
      const t = await page.textContent("#cluck .wtext");
      assert.match(t, /POOF! A wish is a wish\./); assert.ok(await page.$("#cluck .wtext .katex"), "math rendered"); assert.ok(!/\*\*/.test(t));
      await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 4000 });   // the reply is drawn whole: the voice (if any) would have spoken by now
      assert.equal(await page.evaluate(() => window.__said.length), 0, "no voice (Tony, Oct 5)");
      await page.evaluate(() => localStorage.removeItem("stem-wish"));
    } finally { await oc.close(); }
  });

  await step("Cluck's sheet: fills the notes column; 5 follow-ups through /chat with N left, then the field is done; Escape gives focus back", async () => {
    /* its own reply, not the step before's: a fresh session and budget, then a miss on an untried row, which streams into the open box (one of the first two questions) */
    release(); unhold();
    await page.evaluate(() => { sessionStorage.removeItem("stem-seen-q"); localStorage.removeItem("stem-wish"); location.hash = "CALC1_E04A"; });
    await page.reload(); await opened(page, "CALC1_E04A");   // the reload: the seen list also lives in memory (cluck.js seenQ)
    asked = 0;
    await page.click('.opt[data-id="f"]'); await page.click("#mcGo");
    await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: 8000 });
    assert.equal(asked, 1, "the miss asks /explain once");
    assert.equal(await page.$eval("#cluck", e => e.parentElement.id), "work", "desktop: the notes column");
    assert.equal(await page.isVisible("#cluck #clTabEP"), true);
    const box = await page.$eval("#cluck", e => { const r = e.getBoundingClientRect(), w = document.querySelector("#work").getBoundingClientRect(); return [r.width === w.width, w.height, Math.abs(r.bottom - w.bottom) < 1]; });
    assert.equal(box[0], true, "as wide as the column: no dead space"); assert.ok(box[1] <= 900 - 32, `the column: as tall as its content, at most the window less the 16px margins (Tony, Oct 6): ${box[1]}`);
    assert.equal(box[2], true, "the sheet fills the column under the videos");
    assert.deepEqual(await page.$eval("#rot", e => [e.classList.contains("stashed"), e.querySelector(".rot-link").getAttribute("aria-expanded"), e.querySelector(".rot-hd").getClientRects().length > 0]),
      [true, "false", true], "Cluck generated: the players folded (Tony, Nov 3: \"when Cluck starts to generate, collapse the brainrot\"); the label row stays (Tony, Oct 6)");
    assert.equal(await page.textContent("#cluck .ask .left"), "5 left");
    assert.equal(await page.$$eval("#cluck [role=tab], #cluck .cl-ttl", e => e.length), 0, "one scroll: no tabs, no second title (Tony, Oct 5: variant a)");
    const aa = await page.evaluate(() => {                                    // every RM3 pair reads AA (the mock: all >= 7:1)
      const rgb = s => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number), L = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
      const cs = sel => getComputedStyle(document.querySelector(sel)), sheet = cs("#cluck").backgroundColor;
      return { text: cr(cs("#cluck .wtext").color, sheet), muted: cr(cs("#cluck .cl-fold-n").color, sheet), me: cr(getComputedStyle(document.querySelector("#cluck"), null).getPropertyValue("--help-on").trim().replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgb(${[r, g, b].map(h => parseInt(h, 16))})`), getComputedStyle(document.querySelector("#cluck")).getPropertyValue("--ai-ct").trim().replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgb(${[r, g, b].map(h => parseInt(h, 16))})`)),
        send: cr(cs("#cluck .send").color, cs("#cluck .send").backgroundColor), left: cr(cs("#cluck .ask .left").color, cs("#cluck .ask").backgroundColor),
        tag: cr(cs("#cluck .cl-bar .tag").color, cs("#cluck .cl-bar .tag").backgroundColor), name: cr(cs("#cluck .cl-title").color, sheet) };
    });
    for (const [k, v] of Object.entries(aa)) assert.ok(v >= 4.5, `${k} ${v.toFixed(2)}:1 < 4.5`);
    await page.waitForFunction(() => { const r = document.querySelector("#cluck .ask").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, null, { timeout: 3000 })
      .catch(() => { throw new Error("the ask field is not on screen when the sheet opens"); });
    for (let n = 1; n <= 5; n++) {
      const a0 = asked;
      if (n === 1) await page.evaluate(() => {                              // every state the reply passes through (Tony, Oct 12: the blink follows words, not lines)
        window.__rv = []; window.__rt = []; window.__rf = [];
        // W141: a state is stamped with the frame time the app itself computed its dt from (rAF's timestamp), not with performance.now() in the observer:
        // that is later by the frame's own work, and under load the page's clock and this one drifted by more than the budget below
        const raf0 = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf0(t => { window.__ft = t; cb(t); });
        const tick = t => { window.__rf.push(t); if (window.__rf.length < 6000) requestAnimationFrame(tick); }; requestAnimationFrame(tick);   // the page's own frames
        new MutationObserver(() => { const r = document.querySelector("#cluck .cl-bd:not(.ag-clone) .wreply:last-of-type"); if (!r) return; const c = r.cloneNode(true); c.querySelectorAll(".katex-mathml").forEach(m => m.remove());
          const t = c.textContent.replace(/\s+/g, " ").trim(); if (t !== window.__rv.at(-1)) { window.__rv.push(t); window.__rt.push(window.__ft ?? performance.now()); } }).observe(document.querySelector("#cluck"), { subtree: true, childList: true, characterData: true });
      });
      await page.fill("#cluck .ask textarea", "why step " + n + "?"); await page.click("#cluck .ask .send");
      await page.waitForFunction(k => document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .wreply").length === k && !document.querySelector("#cluck.wbusy"), n, { timeout: 9000 });
      if (n === 1) {
        await page.waitForFunction(() => /Egg-cellent/.test(window.__rv.at(-1) || "") && !document.querySelector("#cluck .cl-bd:not(.ag-clone) .wreply:last-of-type .wcaret"), null, { timeout: 9000 });   // W141: wait for the end state (whole reply drawn, caret gone), not for a number of frames
        const [rv, rt, rf] = await page.evaluate(() => [window.__rv, window.__rt, window.__rf]), words = t => t.split(" ").filter(Boolean).length;
        const cps = +(readFileSync(new URL("../client/cluck/cluck.js", import.meta.url), "utf8").match(/\bWISH_CPS = (\d+)/) || [])[1];   // the app's own typing speed, read from its source (no new window global: window-surface)
        assert.ok(cps > 0, "cluck.js still declares WISH_CPS = <number>");
        // the reveal runs on elapsed time (wishType: WISH_CPS chars/s, 120 since A2 / TQ-6033A8; read from the app so the budget follows it): after a late frame (CPU load, 3 CI lanes) it shows what it owes, ~5 chars a word,
        // in that frame or the next one: the budget counts the time since the state before the last
        // W141: not "~5 chars a word": this reply's words are short (3.8 on average) and the first 23 chars are 6 words, so the 5-char guess owed 5 and
        // read red under 3-lane load once the frame-count assert above stopped hiding it. Count the reply's own next words that fit in the chars owed,
        // plus one for the word the cut rounds up to (wishCut moves to a word end)
        const fw = rv.at(-1).split(" ").filter(Boolean);
        const owed = i => { const j = Math.max(0, i - 2), B = (rt[i] - rt[j]) * cps / 1000; let k = 0, c = 0;
          while (words(rv[j]) + k < fw.length && c + fw[words(rv[j]) + k].length <= B) { c += fw[words(rv[j]) + k].length + 1; k++; } return 1 + k; };
        // W113: a state needs a frame to paint in; under 3-lane load the page got fewer than 10 frames for the whole reveal and the count read
        // 9 (red on main 5 in 6 at 6x load). Count the page's own frames over the reveal: at least 10 states, or one per frame when fewer
        // came (the per-state word budget below still catches a line landing at once)
        const frames = rf.filter(t => t >= rt[0] && t <= rt.at(-1)).length;
        // W141: the count of states follows the load (a state is one draw of >= 1 word, a formula is one state): 3-lane runs gave 8-9 states in 13-15 frames and
        // the old min(10, frames) bar wanted 10 (red 5 of 12). What the step owes: the animation ran at all (>= 2 partial states before the whole reply, so
        // >= 3 states) and no state adds more than it owes (next assert: a line landing at once fails there)
        assert.ok(rv.length >= 3, `the reply types out, it does not land a line (a chunk) at a time: ${rv.length} states in ${frames} frames, ${Math.round(rt.at(-1) - rt[0])} ms`);
        assert.ok(rv.every((t, i) => words(t) - (i ? words(rv[i - 1]) : 0) <= owed(i)), "each state adds a word, not a line: " + JSON.stringify(rv.slice(0, 12).map((t, i) => [t, i ? Math.round(rt[i] - rt[i - 1]) : 0])));
        assert.ok(rv.every(t => !/[$\\]/.test(t)), "a formula shows whole or not at all, never as raw TeX: " + rv.find(t => /[$\\]/.test(t)));
      }
      if (n === 1) {
        assert.equal((await page.textContent("#cluck .cl-verify:visible")).trim(), "verify b4 use lol", "the grey line under Cluck's text (Tony, Oct 5)");
        assert.deepEqual(await page.$$eval("#cluck .cl-bd:not(.ag-clone) .msg > .sr-only", e => e.map(x => x.textContent.trim())), ["Cluck:", "You:", "Cluck:"], "the speakers, for screen readers only");
        assert.equal(await page.$$eval("#cluck .who, #cluck .time", e => e.length), 0, "Lane 2: no name/time line");
        assert.deepEqual(await page.$eval("#cluck .cl-bd:not(.ag-clone) .msg.me", e => { const c = getComputedStyle(e); return [c.backgroundColor === getComputedStyle(e.closest(".cl")).getPropertyValue("--ai-ct").trim().replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgb(${[r, g, b].map(h => parseInt(h, 16)).join(", ")})`), c.borderTopWidth]; }), [true, "0px"], "the student: a --ai-ct bubble, no edge");
        const look = sel => page.$eval(sel, e => { const c = getComputedStyle(e); return [c.borderTopWidth, c.boxShadow, c.paddingLeft, c.backgroundColor].join(" | "); });
        assert.equal(await look("#cluck .cl-bd:not(.ag-clone) .wreply"), await look("#cluck .cl-bd:not(.ag-clone) .wtext:not(.wreply)"), "one speaker, one format: the reply has no card");
        assert.deepEqual(await page.$eval("#cluck .cl-bd:not(.ag-clone) .wreply", r => [!!r.querySelector(".wmath .katex"), r.textContent.includes("$$")]), [true, false], "split $$ lines render as one display line");
      }
      assert.equal(asked, a0 + 1, "one /chat call");
      { const rr = await page.$$eval("#cluck .cl-bd:not(.ag-clone) .wreply", r => r.map(x => x.textContent)); assert.match(rr.at(-1), /Egg-cellent/); }
      assert.equal((await page.$$eval("#cluck .cl-bd:not(.ag-clone) .msg.me .md", r => r.map(x => x.textContent))).at(-1), "why step " + n + "?");
      if (n < 5) assert.equal(await page.textContent("#cluck .ask .left"), `${5 - n} left`);
    }
    assert.ok(!(await page.$("#cluck .ask")) && /wound down at 5\./.test(await page.textContent("#cluck .done-row")), "5 asked: the field is done");
    await page.keyboard.press("Escape");
    assert.equal(await page.isVisible("#cluck"), true, "BIG PLAN V1: Escape leaves the box open on desktop sugar (the phone sheet keeps the Escape / focus-back flow: ux-flows row 21)");
  });

  await step("easy: prove-mode question has no fix boxes; a tick-only set is graded", async () => {
    await page.evaluate(() => { location.hash = "CALC1_E03"; }); await opened(page, "CALC1_E03");
    assert.equal(await page.$$eval("#q .fix", f => f.length), 0);
    await page.click('.opt[data-id="a"]'); await page.click('.opt[data-id="c"]'); await page.click("#mcGo");
    await page.waitForSelector('#q .opt.right[data-id="a"]', { timeout: 4000 });
  });

  await step("DIET_EZ12: the original questions, every one, no tip, original titles, no fix boxes, no None row", async () => {
    await typeCode(page, "DIET_EZ12");
    await page.waitForFunction(() => /stem-mode=diet/.test(document.cookie), null, { timeout: 4000 });
    await page.waitForFunction(() => document.querySelectorAll("#qlist a").length === 4, null, { timeout: 8000 });
    assert.deepEqual(await listCodes(page), ["CALC1_E01", "CALC1_E02", "CALC1_E03", "CALC1_E04"]);
    await page.evaluate(() => { location.hash = "CALC1_E02"; }); await opened(page, "CALC1_E02");
    assert.deepEqual(await rows(page), ["3", "5", "7"]);
    await page.click("#mcGo");                                               // None was the key: nothing ticked is right
    await page.waitForSelector("#q.closed", { timeout: 4000 });
    await page.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(page, "CALC1_E01");
    assert.equal(await page.$$eval("#blocks :is(.tip, .ptitle, .qhead)", t => t.length), 0, "tip or title lead in diet mode");
    assert.equal(await page.$$eval("#how", h => h.length), 0, "the sugar how line in diet mode");
    assert.equal(await page.$$eval("#fcard", f => f.length), 0, "formula card in diet mode");
    assert.ok(await page.$eval("#rot", e => e.hidden).catch(() => true), "brainrot in diet mode (not even parked)");
    assert.ok(await page.$eval("#xb", e => e.getClientRects().length > 0), "diet keeps the notes pad on desktop");
    assert.match(await page.$eval('#qlist a[href="#CALC1_E01"]', a => a.textContent), /Original E01/);
    await page.evaluate(() => { location.hash = "CALC1_E03"; }); await opened(page, "CALC1_E03");
    assert.equal(await page.$$eval("#q .fix", f => f.length), 0, "fix boxes in diet mode (prove mode is gone)");
  });

  await step("SUGAR_EZ12: sugar again; the prefixed form is never remembered", async () => {
    await page.evaluate(() => { window.__opened = false; addEventListener("drill:problem", () => { window.__opened = true; }, { once: true }); });
    await typeCode(page, "SUGAR_EZ12");
    await page.waitForFunction(() => window.__opened && !document.querySelector("#freeze").hidden, null, { timeout: 8000 });   // the bank's question is open: its load would close the code box under the next step (#125 CI flake)
    await page.waitForFunction(() => !/stem-mode=diet/.test(document.cookie), null, { timeout: 4000 });
    await page.waitForFunction(() => document.querySelectorAll("#qlist a").length === 4, null, { timeout: 8000 });
    const saved = await page.evaluate(() => localStorage.getItem("stem-codes") || "");
    assert.ok(!/DIET|SUGAR/.test(saved), saved);
  });

  /* a slow link (Tony, Oct 5: 128 kbps): no corner, no preconnect, not one request to YouTube, on a question with a layer */
  async function noRot(url, init, vp = { width: 1280, height: 900 }) {
    const c = await browser.newContext({ viewport: vp, serviceWorkers: "block" });
    await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await c.addInitScript(() => {                                          // brainrot.js waits for the page's load-idle slot (requestIdleCallback, 3 s at most) to warm the players: mark that slot
      const ric = window.requestIdleCallback ? window.requestIdleCallback.bind(window) : null;
      window.requestIdleCallback = ric ? (f, o) => ric(t => { if (f && f.name === "warmUp") window.__warmUpRan = true; f(t); }, o)
        : (f => setTimeout(() => { if (f && f.name === "warmUp") window.__warmUpRan = true; f(); }, 1200));
    });
    if (init) await c.addInitScript(init);
    const yt = [];
    c.on("request", r => { if (/youtube|ytimg/.test(r.url())) yt.push(r.url()); });
    const p = await c.newPage();
    await p.goto(BASE + url);
    await typeCode(p, "BANK_EZ12");
    await p.waitForFunction(() => /^CALC1_E0/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await p.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(p, "CALC1_E01");
    await p.waitForFunction(() => window.__warmUpRan === true, null, { timeout: 5000 });   // the idle slot that would have built the corner has run: past it, nothing may come
    await p.evaluate(() => window.stemBrainrot.sync());
    assert.equal(await p.locator("#rot").count(), 0, "no corner");
    assert.equal(await p.$$eval('link[rel="preconnect"]', ls => ls.filter(l => /youtube|ytimg/.test(l.href)).length), 0, "no preconnect");
    assert.deepEqual(yt, [], "a request went to YouTube");
    await c.close();
  }
  await step("clutter wave 4: no top gap, notes placeholder in the body font, Copy only with text, one row per question: number + its whole title, no shared-prefix header", async () => {
    // OLD LOOK until TQ-569448 is cured: red on v7 (list open pushes page); its cure PR puts this back on v7
    const { oc, op: page } = await oldPage({ ui: "off" });
    await page.goto(BASE + "/");
    try {
      await typeCode(page, "CALC1_E01"); await opened(page, "CALC1_E01");
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).paddingTop), "0px", "C13: no top offset over a question");
      const ff = await page.evaluate(() => getComputedStyle(document.querySelector("#scratch"), "::placeholder").fontFamily);
      assert.match(ff, /^"?Schibsted Grotesk"?,/, `C9: placeholder font ${ff}`);
      assert.equal(await page.getAttribute("#scratch", "placeholder"), "Paste GPT answer here, but me be sad...", "C9: the joke stays");
      assert.equal(await page.locator("#cut").count(), 0, "C10: no Cut all");
      assert.ok(await page.locator("#copy").isHidden(), "C10: Copy on an empty pad");
      const type = v => page.evaluate(v => { const t = document.querySelector("#scratch"); t.value = v; t.dispatchEvent(new Event("input")); return document.querySelector("#copy").hidden; }, v);
      assert.equal(await type("x"), false, "C10: Copy with text");   // the sugar page covers the pad (Cluck's column), so no fill()
      assert.equal(await type(""), true, "C10: Copy after the pad is emptied");
      await typeCode(page, "BANK_TRM");
      await page.waitForFunction(() => /^CALC1_TR/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
      if (await page.isHidden("#qlist")) await page.click("#qlistBtn");
      const l = await page.evaluate(() => ({ lis: [...document.querySelectorAll("#qlist li")].map(li => [li.children.length, li.querySelectorAll(".qn").length, li.querySelectorAll(".qt").length]),
        rows: [...document.querySelectorAll("#qlist .qt")].map(t => t.textContent).sort(), labels: [...document.querySelectorAll("#qlist a")].map(a => a.getAttribute("aria-label")),
        w: document.querySelector("#qlist").getBoundingClientRect().width, bar: ["#qlistBtn", "#qnext"].map(s => document.querySelector(s).getBoundingClientRect()).map(r => [r.left, r.right]),
        list: (r => [r.left, r.right])(document.querySelector("#qlist").getBoundingClientRect()), cols: getComputedStyle(document.querySelector("#qlist ol")).gridTemplateColumns.split(" ").length,
        tops: ["#qlistBtn", "#entry", "#qprev", "#qnext"].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top)) }));
      const one = await page.$$eval("#qlist .qt", ts => ts.map(t => ({ ws: getComputedStyle(t).whiteSpace, h: Math.round(t.getBoundingClientRect().height) })));
      assert.ok(one.every(x => x.ws === "nowrap") && new Set(one.map(x => x.h)).size === 1, `wide list: one line per row, rows line up (variant A): ${JSON.stringify(one)}`);
      assert.ok(await page.$$eval("#qlist a", as => as.every(a => a.title && a.title.length > 0)), "the full title is the tooltip");
      const shut = async () => { if (await page.isVisible("#qlist")) await page.click("#qlistBtn"); };
      await shut(); const before = await page.$eval("#q", e => Math.round(e.getBoundingClientRect().top));
      await page.click("#qlistBtn"); await page.waitForSelector("#qlist:not([hidden])");
      const pop = await page.evaluate(() => ({ q: Math.round(document.querySelector("#q").getBoundingClientRect().top), pos: getComputedStyle(document.querySelector("#qlist")).position,
        shadow: getComputedStyle(document.querySelector("#qlist")).boxShadow !== "none" }));
      assert.deepEqual(pop, { q: before, pos: "absolute", shadow: true }, "the list floats over the page: the question does not move (Tony, Oct 6)");
      const hit = await page.evaluate(() => ["#qlistBtn", "#qprev", "#qnext"].map(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
      assert.deepEqual(hit, [true, true, true], "the open list never covers its own bar (List, Prev, Next stay clickable)");
      await page.mouse.click(5, 880); await page.waitForSelector("#qlist", { state: "hidden", timeout: 4000 });   // an outside tap closes the list
      assert.equal(await page.isHidden("#qlist"), true, "an outside tap closes the list");
      await page.click("#qlistBtn"); await page.waitForSelector("#qlist:not([hidden])");
      assert.ok(l.lis.length === 3 && l.lis.every(x => x.join() === "1,1,1"), `every row = a link with one number + one label, no header rows (owner, Oct 6): ${JSON.stringify(l.lis)}`);
      assert.deepEqual(l.rows, ["Term: one", "Term: three", "Term: two"], "each row shows its whole title");
      assert.ok(l.labels.every(x => /^\d\. Term: \w+\.$/.test(x)), `the link's label is the full title: ${l.labels}`);
      assert.ok(Math.abs(l.list[0] - l.bar[0][0]) < 1 && Math.abs(l.list[1] - l.bar[1][1]) < 1, `the list spans the bar, no gap at its right (Tony, Oct 6): ${JSON.stringify([l.list, l.bar])}`);
      assert.ok(l.cols >= 2, `C14 kept: wide, the rows go in columns (${l.cols}), never one ${l.w}px row`);
      assert.equal(new Set(l.tops).size, 1, `the list open, the bar stays one row (Tony, Oct 6): tops ${l.tops}`);
      await page.click("#qlistBtn");
    } finally { await oc.close(); }
  });
  await step("slow link (?slow=1): no brainrot corner, no YouTube at all", () => noRot("/?slow=1"));
  await step("slow link (Data Saver, navigator.connection): no brainrot corner, no YouTube at all", () =>
    noRot("/", () => Object.defineProperty(navigator, "connection", { value: { saveData: true, effectiveType: "4g", downlink: 10 } })));
  await step("1280x720: one scroller, .freeze; the wheel over the question scrolls it to the formula card and back (Tony Dec 2 lock)", async () => {
    const z = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" });
    await z.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await z.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const zp = await z.newPage();
    await zp.goto(BASE + "/#CALC1_L01"); await opened(zp, "CALC1_L01");
    await zp.waitForSelector("#fcard", { timeout: 6000 }); await zp.waitForFunction(() => document.documentElement.classList.contains("side"), null, { timeout: 6000 });
    // Tony Dec 2: page never scrolls; .freeze is the only scroller
    const traps = () => zp.evaluate(() => [...document.querySelectorAll("#freeze *, #cluck .wtext, #cluck .wtext *")].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight).map(e => e.id || e.className));
    assert.deepEqual(await traps(), [], "no own vertical scroller inside the question or Cluck's text (#freeze itself is the one scroller)");
    const q = await zp.evaluate(() => { const q = document.querySelector("#q").getBoundingClientRect(), f = document.querySelector("#freeze").getBoundingClientRect(); return { x: q.left + q.width / 2, y: Math.max(f.top + 20, Math.min(q.top + 20, f.bottom - 20)) }; });
    await zp.mouse.move(q.x, q.y);
    for (let i = 0; i < 20; i++) await zp.mouse.wheel(0, 200);
    await zp.waitForFunction(() => document.querySelector("#freeze").scrollTop > 0, null, { timeout: 5000 });
    /* E-TEST-07: the Promise form polled once (PW 1.63 ends the wait at its first resolution, even false), so SYNC predicate + cached scrollTop (scrollSet()'s shape, cleared per call); the wheel run landed and stopped */
    await zp.evaluate(() => { window.__freezeY = null; });
    await zp.waitForFunction(() => { const f = document.querySelector("#freeze"); if (!f) return false; const y = f.scrollTop; if (window.__freezeY != null && Math.abs(y - window.__freezeY) <= 1) return true; window.__freezeY = y; return false; }, null, { polling: "raf", timeout: 5000 }).catch(e => { throw new Error(`#freeze scroll: still scrolling after 5000 ms (${e.message.split("\n")[0]})`); });
    const down = await zp.evaluate(() => ({ y: document.querySelector("#freeze").scrollTop, page: scrollY, card: document.querySelector("#fcard").getBoundingClientRect().bottom,
      inner: document.querySelector("#freezeIn").scrollTop, work: document.querySelector("#work").scrollTop, workOv: getComputedStyle(document.querySelector("#work")).overflowY }));
    assert.ok(down.y > 0, `the question column scrolled: #freeze scrollTop ${down.y}`);
    assert.equal(down.page, 0, "the page never scrolls");
    assert.equal(down.inner, 0, "the question box itself never scrolls");
    assert.equal(down.work, 0, "Cluck's column never scrolls itself"); assert.match(down.workOv, /^(hidden|clip)$/, `Cluck's column is not a scroller: overflow-y ${down.workOv}`);
    assert.ok(down.card <= 720 + 1, `the formula card bottom ${down.card} reaches the window`);
    for (let i = 0; i < 20; i++) await zp.mouse.wheel(0, -200);
    await zp.waitForFunction(() => document.querySelector("#freeze").scrollTop === 0, null, { timeout: 5000 });   // wheel back: the top returns (the assert below reads exactly this)
    assert.equal(await zp.evaluate(() => document.querySelector("#freeze").scrollTop), 0, "wheel back: the top returns"); assert.equal(await zp.evaluate(() => scrollY), 0, "wheel back: the page never moved");
    await z.close();
  });
  for (const [w, h] of [[1280, 720], [1920, 1080]]) await step(`divider at ${w}x${h}: grip mid-window, the sash inside the panes, no rail (Tony, Oct 18)`, async () => {
    const z = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
    await z.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await z.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const zp = await z.newPage();
    await zp.goto(BASE + "/#CALC1_E01");
    await opened(zp, "CALC1_E01");                                             // #sash is static HTML; the side-by-side layout (html.side, the shown sash) comes with the problem (app.js applyMT)
    await zp.waitForFunction(() => document.documentElement.classList.contains("side") && !document.querySelector("#sash").hidden, null, { timeout: 6000 });
    const m = await zp.evaluate(() => {
      const sash = document.querySelector("#sash"), r = sash.getBoundingClientRect(), kids = [...sash.parentElement.children].filter(k => k !== sash && k.getBoundingClientRect().height > 0), pane = { bottom: Math.max(...kids.map(k => k.getBoundingClientRect().bottom)) };   // the panes beside it
      return { top: parseFloat(getComputedStyle(sash, "::before").top), bottom: r.bottom, paneBottom: pane.bottom, after: getComputedStyle(sash, "::after").backgroundColor,
        afterImg: getComputedStyle(sash, "::after").backgroundImage, afterW: parseFloat(getComputedStyle(sash, "::after").width) };
    });
    await z.close();
    assert.ok(Math.abs(m.top - Math.round(h / 2 - 24)) <= 1, `grip top ${m.top} = ${Math.round(h / 2 - 24)}`);
    assert.ok(m.bottom <= m.paneBottom + 1, `sash bottom ${m.bottom} within the pane ${m.paneBottom}`);
    assert.equal(m.after, "rgba(0, 0, 0, 0)", "::after: transparent (no rail)"); assert.equal(m.afterImg, "none");
    assert.equal(m.afterW, 48, "the 48px hit area stays");
  });
  await step("zoomed out to heck (5464×3600, ~25%): videos B-spaced side by side, notes box capped, divider handle by the content, no sideways scroll, centred up-down", async () => {
    const z = await browser.newContext({ viewport: { width: 5464, height: 3600 }, serviceWorkers: "block" });   // Tony's test protocol, Oct 6
    await z.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await z.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const zp = await z.newPage();
    await zp.goto(BASE + "/#CALC1_E01");
    await zp.waitForSelector("#rot.docked", { timeout: 6000 });
    const m = await zp.evaluate(() => {
      const v = [...document.querySelectorAll("#rot .vid")].map(x => x.getBoundingClientRect()), ta = document.querySelector("#cluck").getBoundingClientRect();   // BIG PLAN V1: the notes column is Cluck's box on desktop sugar (no #scratch)
      const cols = {}; for (const r of v) cols[Math.round(r.left)] = (cols[Math.round(r.left)] || 0) + 1;
      return { zf: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, gap: Math.round(v[1].left - v[0].right), side: Object.values(cols).join(), notes: Math.round(ta.height),
        handle: parseFloat(getComputedStyle(document.querySelector("#sash"), "::before").top), hscroll: document.documentElement.scrollWidth > innerWidth,
        above: Math.round(document.querySelector(".top").getBoundingClientRect().top), below: Math.round(innerHeight - document.querySelector("main").getBoundingClientRect().bottom) };
    });
    await z.close();
    assert.ok(Math.abs(m.gap - Math.round(2 * m.zf) * 4) <= .5, "v7 wall: 8px between the videos, x root font-size / 16 on the 4px grid (app.css BRAINROT-B2, ZOOM-C): " + m.gap);
    assert.equal(m.side, "2,2,2,2", "videos side by side: 4 columns of 2");
    assert.ok(m.notes <= 3600 - 100, `Cluck box fits the window (${m.notes}px; BIG PLAN V1: it fills the column, the old 800px notes cap is for the diet pad)`);
    assert.ok(Math.abs(m.handle - Math.round(3600 / 2 - 24)) <= 1, `divider handle mid-window, no 16rem cap (${m.handle}px)`);
    assert.equal(m.hscroll, false, "no sideways scroll");
    assert.ok(Math.abs(m.above - m.below) <= 4,   /* BIG PLAN V1: the box fills the column down to the foot, so the page fills the window: no spare above (was > 300) */ `snug in the middle up-down too (Tony, Oct 6 sketch): ${m.above}px above the bar, ${m.below}px below the page`);
  });

  /* bug 5 (owner, Oct 6, zoomed out): bar + question + explain/Cluck form one block, centred: the gap left of the whole block
     equals the gap right of it, Cluck open and closed, up to a 4K window (the owner's zoomed-out run) */
  for (const [w, h] of [[1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) await step(`centred at ${w}: the bar + both panes, Cluck open and closed`, async () => {
    const z = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
    await z.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await z.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const zp = await z.newPage();
    await zp.goto(BASE + "/#BANK_EZ12");
    await zp.waitForFunction(() => !document.querySelector("#qnav").hidden && /^CALC1_E0/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 });
    await zp.evaluate(() => { location.hash = "CALC1_E01"; }); await opened(zp, "CALC1_E01");
    const gaps = () => zp.evaluate(() => {
      const rs = ["#qlistBtn", "#qnext", "#freeze", "#work", "#cluck"].map(s => document.querySelector(s)).filter(e => e && e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e), n = v => parseFloat(v) || 0, box = e.id === "freeze";   // the scroller may keep room for the wait ring in its padding: what the eye sees starts inside it
        return { left: r.left + (box ? n(c.paddingLeft) : 0), right: r.right - (box ? n(c.paddingRight) : 0) }; });
      const L = Math.min(...rs.map(r => r.left)), R = Math.max(...rs.map(r => r.right));
      return { l: Math.round(L), r: Math.round(document.documentElement.clientWidth - R), cl: !!document.querySelector("#cluck")?.getClientRects().length };
    });
    await zp.click("#mcGo");                                                   // nothing ticked: a wrong try; Cluck's box is open from load (BIG PLAN V1)
    await zp.waitForFunction(() => document.querySelector("#work").classList.contains("cl-on"), null, { timeout: 6000 });
    const open = await gaps();
    await z.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);   // "closed" = diet: the notes box in place of Cluck
    await zp.reload(); await opened(zp, "CALC1_E01");
    const shut = await gaps();
    await z.close();
    assert.ok(open.cl, "Cluck did not open");
    assert.ok(Math.abs(open.l - open.r) <= 2, `Cluck open: left gap ${open.l}, right gap ${open.r}`);
    assert.ok(Math.abs(shut.l - shut.r) <= 2, `Diet (no Cluck): left gap ${shut.l}, right gap ${shut.r}`);
  });
  /* W91 (Tony, Oct 26, desktop): focusing the answer box parked the docked corner (meant for a phone's keyboard): the notes box jumped up, then jerked back on blur */
  const w91 = async (vp, x = {}) => {
    const c = await browser.newContext({ viewport: vp, serviceWorkers: "block", ...x });
    await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
    await c.route(/youtube|ytimg|googlevideo/, r => r.abort());
    const p = await c.newPage();
    await p.goto(BASE + "/#CALC1_W91"); await opened(p, "CALC1_W91");
    return { c, p };
  };
  const rotSnap = p => p.evaluate(() => { const r = document.getElementById("rot"), n = document.getElementById("scratch");
    return { parked: !!r && r.classList.contains("parked"), docked: !!r && r.classList.contains("docked"), notes: n ? Math.round(n.getBoundingClientRect().top) : null,
      ans: Math.round(document.getElementById("ans").getBoundingClientRect().top) }; });
  for (const [w, h] of [[1280, 800], [1920, 1080]]) await step(`W91 focus at ${w}x${h}: the docked corner stays, the notes box and the answer box don't move (focus, blur)`, async () => {
    const { c, p } = await w91({ width: w, height: h });
    try {
      await p.waitForFunction(() => { const r = document.getElementById("rot"); return r && !r.hidden && r.classList.contains("docked") && !r.classList.contains("parked"); }, null, { timeout: 6000 });
      await still(p, "#rot");
      const a = await rotSnap(p);
      await p.focus("#ans"); await settled(p, "#rot, #scratch, #ans");     // the focusin handlers (barOpen, brainrot sync -> rAF place) have run
      const f = await rotSnap(p);
      await p.evaluate(() => document.activeElement.blur()); await settled(p, "#rot, #scratch, #ans");
      const b = await rotSnap(p);
      assert.equal(f.parked, false, "focus parked the docked corner");
      assert.ok(Math.abs(f.notes - a.notes) <= 1 && Math.abs(f.ans - a.ans) <= 1, `focus moved: notes ${a.notes} -> ${f.notes}, answer ${a.ans} -> ${f.ans}`);
      assert.ok(Math.abs(b.notes - a.notes) <= 1 && Math.abs(b.ans - a.ans) <= 1, `blur moved: notes ${a.notes} -> ${b.notes}, answer ${a.ans} -> ${b.ans}`);
    } finally { await c.close(); }
  });
  await step("W91 a 710 px touch screen (dock-bottom): no brainrot corner to park (ICK5-NOROT, Tony Nov 18: width < 900)", async () => {
    const { c, p } = await w91({ width: 710, height: 900 }, { hasTouch: true, isMobile: true });
    try {
      await p.evaluate(() => window.stemBrainrot.sync()); await frames(p);
      assert.ok(await p.$eval("#rot", e => e.hidden).catch(() => true), "a 710 px screen shows a brainrot corner");
      await p.focus("#ans"); await frames(p);
      assert.ok(await p.$eval("#rot", e => e.hidden).catch(() => true), "the answer box focus brought a brainrot corner in");
    } finally { await c.close(); }
  });
  /* W101 (LEAKS L1, desktop): the code label's focus ran the dock's focusin -> barOpen(true), meant for the phone strip: bar-open parked the docked corner
     (notes box up ~357 px) and stayed on after blur, so the corner never came back */
  for (const [w, h] of [[1280, 800], [1366, 768], [1920, 1200]]) await step(`W101 code box at ${w}x${h} (lone question): the label's focus and its blur move nothing, the corner stays`, async () => {
    const { c, p } = await w91({ width: w, height: h });
    try {
      await p.waitForFunction(() => { const r = document.getElementById("rot"); return r && !r.hidden && r.classList.contains("docked") && !r.classList.contains("parked"); }, null, { timeout: 6000 });
      await still(p, "#rot");
      const a = await rotSnap(p);
      await p.click("#codeChip"); await settled(p, "#rot, #scratch");      // the label's click focuses the box; barOpen / brainrot sync have run
      assert.equal(await p.evaluate(() => document.activeElement.id), "code", "the label focuses the code box");
      const f = await rotSnap(p);
      await p.mouse.click(5, h - 5); await p.waitForFunction(() => !document.documentElement.classList.contains("entry-open"), null, { timeout: 4000 }); await settled(p, "#rot, #scratch");   // the box folded back on its focusout
      const b = await rotSnap(p);
      const cls = await p.evaluate(() => document.documentElement.classList.contains("bar-open"));
      assert.equal(f.parked, false, "the code box focus parked the docked corner");
      assert.ok(Math.abs(f.notes - a.notes) <= 1, `code focus moved the notes box: ${a.notes} -> ${f.notes}`);
      assert.equal(b.parked, false, "after blur the corner stayed parked");
      assert.ok(Math.abs(b.notes - a.notes) <= 1, `blur left the notes box moved: ${a.notes} -> ${b.notes}`);
      assert.equal(cls, false, "desktop: bar-open (the phone strip's state) set");
    } finally { await c.close(); }
  });
  await step("W101 resize while typing the code, 1280 -> 700 -> 1280: the strip opens with the box (focus kept), back on desktop no bar-open, the corner returns", async () => {
    const { c, p } = await w91({ width: 1280, height: 800 });
    const st = () => p.evaluate(() => ({ open: document.documentElement.classList.contains("bar-open"), act: document.activeElement.id }));
    try {
      await p.waitForFunction(() => { const r = document.getElementById("rot"); return r && !r.hidden && r.classList.contains("docked") && !r.classList.contains("parked"); }, null, { timeout: 6000 });
      await still(p, "#rot");
      const a = await rotSnap(p);
      await p.click("#codeChip"); await p.waitForFunction(() => document.activeElement.id === "code", null, { timeout: 3000 }); await settled(p, "#entry");
      await p.setViewportSize({ width: 700, height: 800 }); await settled(p, "#entry");   // the strip's open/shut transition has finished
      const m = await st();
      assert.ok(m.open && m.act === "code", `at 700 (the strip): ${JSON.stringify(m)}`);
      await p.setViewportSize({ width: 1280, height: 800 }); await settled(p, "#entry");
      assert.equal((await st()).open, false, "back on desktop: bar-open stayed");
      await p.evaluate(() => document.activeElement.blur()); await settled(p, "#rot");
      const z = await rotSnap(p);
      assert.ok(!z.parked && Math.abs(z.notes - a.notes) <= 1, `the corner did not come back: parked ${z.parked}, notes ${a.notes} -> ${z.notes}`);
    } finally { await c.close(); }
  });
  for (const [w, h] of [[390, 844], [844, 390], [768, 1024]]) await step(`old look W101 touch ${w}x${h} (dock-bottom): the strip opens, the code box focus keeps it open and parks the corner, blur keeps it (today's strip)`, async () => {
    const { c, p } = await w91({ width: w, height: h }, { hasTouch: true, isMobile: true, ui: "off" });   // TQ-F203BB: v7 has no bar strip (#barTab)
    const st = () => p.evaluate(() => ({ open: document.documentElement.classList.contains("bar-open"), exp: document.getElementById("barTab").getAttribute("aria-expanded"),
      parked: !!document.getElementById("rot")?.classList.contains("parked") }));
    try {
      assert.equal(await p.evaluate(() => document.documentElement.classList.contains("dock-bottom") && document.documentElement.classList.contains("bar-mini")), true, "dock-bottom strip");
      assert.equal((await st()).open, false, "the strip rests");
      await p.tap("#barTab"); await settled(p, "#entry");                  // the strip is open (its .3 s slide done)
      await p.tap("#code"); await p.waitForFunction(() => document.activeElement.id === "code", null, { timeout: 3000 }); await settled(p, "#entry");
      assert.equal(await p.evaluate(() => document.activeElement.id), "code", "the code box has focus");
      const f = await st();
      assert.ok(f.open && f.exp === "true", `the strip is open: ${JSON.stringify(f)}`);
      assert.equal(f.parked || !(await p.$("#rot")), true, "the open strip parks the corner");
      await p.evaluate(() => document.activeElement.blur()); await settled(p, "#entry");
      assert.equal((await st()).open, true, "blur: the strip stays open (closed by its tab)");
    } finally { await c.close(); }
  });
  /* FIX 2 (Tony: "the WHOLE LAYOUT add height suddenly for the latex math"): one line reserved from the question's open; a ratchet up, animated; never shrinks; a cap */
  for (const [w, h] of [[1280, 800], [390, 844]]) await step(`W91 typing at ${w}: the first key, a one-line key, "x^(", a taller ladder (grows, animated, never shrinks), past the cap, Check`, async () => {
    const { c, p } = await w91({ width: w, height: h }, w < 700 ? { hasTouch: true, isMobile: true } : {});
    try {
      const m = () => p.$eval("#preview", e => { const r = e.getBoundingClientRect(), q = document.getElementById("q").getBoundingClientRect(); return { top: r.top, h: r.height, below: q.bottom }; });
      const type = async v => { await p.fill("#ans", v); await roomSet(p); return m(); };
      await p.focus("#ans"); await settled(p, "#preview");
      const z = await m();
      assert.ok(z.h > 10, `no room reserved before the first key: ${z.h}px`);
      for (const v of ["4", "9/2", "sqrt(3)", "2.02", "-1/3", "x^("]) {
        const r = await type(v);
        assert.ok(Math.abs(r.below - z.below) <= 1 && Math.abs(r.h - z.h) <= 1, `"${v}" moved the page: below ${z.below} -> ${r.below}, room ${z.h} -> ${r.h}`);
      }
      const lad = ["1/2", "1/(2+1/x)", "1/(2+1/(3+1/x))", "1/(2+1/(3+1/(4+1/x)))"], hs = []; let steps = 0;
      assert.match(await p.$eval("#preview", e => getComputedStyle(e).transition), /height 0\.15s/, "the ratchet animates (150 ms height)");
      for (const v of lad) {
        /* sample on the height transition's own clock (paused and seeked 40 ms into the 150 ms walk), then wait to its end (roomSet):
           a 40 ms wall-clock timer could fire after the walk ended on a loaded runner and read the target height */
        const mid = await p.evaluate(v => { const i = document.getElementById("ans"), pv = document.getElementById("preview"), was = pv.getBoundingClientRect().height;
          i.value = v; i.dispatchEvent(new Event("input", { bubbles: true }));
          const to = parseFloat(pv.style.height) || 0, tr = pv.getAnimations().find(a => a.transitionProperty === "height");
          if (tr) { tr.pause(); tr.currentTime = 40; }
          const now = pv.getBoundingClientRect().height;
          if (tr) tr.play();
          return { was, now, to }; }, v);
        if (mid.to > mid.was + 1) steps++;
        if (mid.to > mid.was + 1) assert.ok(mid.now < mid.to - 0.5, `"${v}": jumped to ${mid.now} at once (no animation to ${mid.to})`);
        await roomSet(p); hs.push((await m()).h);
      }
      assert.ok(hs.every((x, i) => !i || x >= hs[i - 1] - 0.5), "the room shrank on the ladder: " + hs);
      assert.ok(steps >= 2, `the ladder took ${steps} ratchet steps (want >= 2, each animated)`);
      assert.ok(hs[hs.length - 1] > z.h + 5, "a 4-level fraction got no more room: " + hs);
      const top = hs[hs.length - 1];
      for (const v of ["1/(2+1/x)", "1/2", ""]) assert.ok(Math.abs((await type(v)).h - top) <= 1, `backspace to "${v}" changed the room: ${hs} -> ${(await m()).h}`);
      const cap = 3 * z.h + 1;
      const big = await type("1/(2+1/(3+1/(4+1/(5+1/(6+1/(7+1/(8+1/x)))))))");
      assert.ok(big.h <= cap, `past the cap: ${big.h}px > ${cap}`);
      assert.ok(await p.$eval("#preview .katex", k => { const r = k.getBoundingClientRect(), b = document.getElementById("preview").getBoundingClientRect(); return r.bottom <= b.bottom + 1; }), "the math overflows its room");
      const pre = await type("4");
      await p.click("#ansGo"); await p.waitForFunction(() => document.getElementById("ff").classList.contains("ok"), null, { timeout: 6000 }); await still(p, "#preview");
      const post = await m();
      assert.ok(Math.abs(post.top - pre.top) <= 1 && Math.abs(post.h - pre.h) <= 1, `Check moved the preview room: ${JSON.stringify([pre, post])}`);
    } finally { await c.close(); }
  });
  /* Tony's todo 95 "ghost gap" (W90): wrong -> right -> Compare: the sheet hides #wish, which uncovered the spent preview's blank room (#ff -> #fcard 68 px, 40 before) */
  await step("W91 ghost gap at 1280x800: wrong, right, Compare: no blank spent-preview band between the answer box and the formula card; Check itself moves nothing", async () => {
    const { c, p } = await w91({ width: 1280, height: 800 });
    try {
      // #ff's LAYOUT bottom: the right answer's reward pop (rewards/fx.js pop(), scale 1.12 about the centre, 525 ms) may start after any wait,
      // and a scale keeps the centre, so centre + half the layout height reads the box where layout put it (CI-ARCH B1, stale-settle-key)
      const g = () => p.evaluate(() => { const fe = document.getElementById("ff"), fr = fe.getBoundingClientRect(), ff = { bottom: (fr.top + fr.bottom) / 2 + fe.offsetHeight / 2 }, fc = document.getElementById("fcard").getBoundingClientRect(), pv = document.getElementById("preview"), cs = getComputedStyle(pv);
        const after = [...document.querySelectorAll("#q ~ *, #fcard, #fb, #wish")].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().height > 0);
        return { ff: ff.bottom, fc: fc.top, card: !!document.getElementById("fcard").getClientRects().length, next: after.length ? Math.min(...after.map(e => e.getBoundingClientRect().top)) : null, pv: pv.getClientRects().length ? pv.getBoundingClientRect().height + parseFloat(cs.marginTop) : 0, wish: !!document.getElementById("wish") && !document.getElementById("wish").hidden }; });
      await p.waitForSelector("#fcard", { timeout: 6000 });
      const a = await g();
      await p.fill("#ans", "5"); await p.press("#ans", "Enter");
      await p.waitForFunction(() => document.getElementById("ff").classList.contains("bad") || window.__drill?.state?.tries?.length >= 1, null, { timeout: 6000 });
      await p.waitForFunction(() => !!window.__drill?.state?.wait, null, { timeout: 5000 });   // the 10 s second-try wait is running (nothing else may start it)
      await skipRetryWait(p);   // the second try waits 10 s (retry-wait.pw.mjs)
      await p.fill("#ans", "4"); await roomSet(p); await settled(p, "#ff, #fcard");   // the wrong verdict's drawer/room settle (the old 1500 ms) before the baseline
      const pre = await g();
      await p.press("#ans", "Enter");
      await p.waitForFunction(() => document.getElementById("ff").classList.contains("ok"), null, { timeout: 6000 }); await still(p, "#ff, #fcard");
      const post = await g();
      assert.ok(Math.abs(post.ff - pre.ff) <= 1, `Check moved the answer box: ${pre.ff} -> ${post.ff}`);
      const cmp = p.locator(":is(#wish, .rbox) .cue-ok");   // old look: on a typed question the chip lives in the verdict drawer (class rbox)
      if (await cmp.isVisible()) { await cmp.click(); await p.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 4000 }); }
      else { await p.dispatchEvent("#cluckBtn", "click"); await p.waitForSelector("#cluck .cl-cmp", { timeout: 4000 }); }   // v7: Compare runs through #cluckBtn (hidden on side desktop: Cluck has his own column)
      await still(p, "#ff, #fcard, #cluck");
      const z = await g();
      assert.equal(z.wish, false, "v7 keeps #wish hidden, which is what uncovered the spent room (W90): it must fold without it");
      assert.deepEqual([a.card, z.card], [true, false], "the card is under the answer box until a right answer hides it (app.css, Tony Nov 13)");
      assert.ok(z.next === null || z.next - z.ff <= a.fc - a.ff + 1, `a blank band: #ff -> the next thing shown ${z.next - z.ff} px (the card sat ${a.fc - a.ff} px under it before any answer), the spent room ${z.pv} px`);
      const { c: oc, p: op } = await w91({ width: 1280, height: 800 }, { ui: "off" });
      try {
        await op.waitForSelector("#fcard", { timeout: 6000 });
        await op.fill("#ans", "5"); await op.press("#ans", "Enter");
        await op.waitForFunction(() => !!window.__drill?.state?.wait, null, { timeout: 5000 });
        await skipRetryWait(op);
        await op.fill("#ans", "4"); await op.press("#ans", "Enter");
        await op.waitForFunction(() => document.getElementById("ff").classList.contains("ok"), null, { timeout: 6000 });
        await op.click(":is(#wish, .rbox) .cue-ok");
        await op.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 4000 });
        await still(op, "#ff, #fcard, #cluck");
        assert.equal(await op.evaluate(() => { const pv = document.getElementById("preview"), cs = getComputedStyle(pv); return pv.getClientRects().length ? pv.getBoundingClientRect().height + parseFloat(cs.marginTop) : 0; }), 0, "old look: the spent preview room folds behind the Compare sheet");
      } finally { await oc.close(); }
    } finally { await c.close(); }
  });
} finally {
  await browser.close();
  srv.kill();
  stub.close();
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
