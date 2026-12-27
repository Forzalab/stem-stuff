// Smoke: the row reward toast under html.ui-v7 (DUCK-V8-TOAST, TOAST-GAP, tray9 C2). Every beat at 390 + 1366: the duck sits in the one shared slot
// (80 px square, 12 px from the card's left), the words start 12 px after it (+-1), the duck is the beat's mood webp, the title is one line at 390, the close never sits on a word.
// Flag off: the plain toast, unchanged. Own serve.py with a fixture bank:  node tests/toast-gap.pw.mjs [port] [shots dir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state (animations ended + 2 frames), not a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8893), BASE = `http://localhost:${PORT}`;
const SHOTS = process.argv[3] || join(ROOT, "tests", "out");
const TMP = mkdtempSync(join(tmpdir(), "toast-gap-")), BANKS = join(TMP, "banks");
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
const real = (code, n) => ({ code, type: "mc", shuffle: false, body: [{ type: "text", md: `Real ${n}: pick a.` }], choices: ch("one", "two", "three", "four", "five"),
  correct: "a", wrong: [{ choice: "b", hint: "QUACK. Not b." }, { choice: "c", hint: "QUACK. Not c." }],
  saccharine: { title: `Practice Exam 2, Question ${n}`, key: "Use: a\nAnswer: a", slip: { b: "b slip" } } });
mkdirSync(BANKS, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
writeFileSync(join(BANKS, "BANK_TG01.json"), JSON.stringify({ v: 20261022, problems: [real("CALC1_R01", 1), real("CALC1_R02", 2), real("CALC1_R03", 3), real("CALC1_R04", 4)] }));
/* CLEAR-FLOAT: six question lengths + a typed answer, one bank each */
const GAS = "One mole of an ideal gas doubles its volume at a constant temperature of 300 K. The piston moves slowly, so the gas stays in balance the whole time. How much work is done on the gas?";
const kj = ["-1.73 kJ", "+1.73 kJ", "0 kJ", "-3.46 kJ"], says = ["The gas does work on the piston and its energy stays the same", "The piston does work on the gas and its energy goes up", "No work is done because the temperature never changes", "The gas loses energy because it takes up more space"];
const LENS = { short: ["How much work is done on the gas?", kj], medium: [GAS, kj], long: [GAS + "\n\n" + GAS, kj], answers: [GAS, says], verylong: [[GAS, GAS, GAS].join("\n\n"), says], longest: [Array(7).fill(GAS).join("\n\n"), kj], typed: [GAS] };
const CLEAR = Object.entries(LENS).map(([name, [md, c]], i) => { const code = `CALC1_F0${i}`, bank = `BANK_TF0${i}`, q = c ? { ...real(code, i + 1), choices: ch(...c) } : { ...real(code, i + 1), type: "num", answer: "42", choices: undefined, correct: undefined, wrong: undefined, shuffle: undefined };
  writeFileSync(join(BANKS, bank + ".json"), JSON.stringify({ v: 20261022, problems: [{ ...q, body: [{ type: "text", md }] }] })); return [name, bank, code]; });
writeFileSync(join(BANKS, "BANK_TG09.json"), JSON.stringify({ v: 20261022, problems: [
  { ...real("CALC1_S01", 1), repair: { steps: [{ id: "who", label: "Which one presses down on the gas in this cylinder, the load or the air?", kind: "pick", opts: ch("the load on the piston", "the air outside"), ok: "a",
    why: { q: "Why does that one press down on it?", opts: ["it has weight and it sits on top of it", "it is warmer than the gas inside"], ok: 0 } }, { id: "answer", label: "Final answer", kind: "pick", opts: ch("one", "two", "three"), ok: "a" }] } },
  { ...real("CALC1_S02", 2), type: "num", answer: "4", choices: undefined, correct: undefined, wrong: undefined, how: "Type the number only, with no unit and no words after it. Use two decimals if it is not whole, and keep the sign in front." },
  { ...real("CALC1_S03", 3), type: "multi", choices: undefined, correct: undefined, wrong: undefined, how: "Type the number only, with no unit. Use two decimals if it is not whole, and keep the sign in front.",
    parts: [{ type: "num", answer: "4", prompt: "First, find the work done on the gas in joules while the piston moves down." }, { type: "num", answer: "5", prompt: "Second, find the change of the internal energy of the gas in the same step." }] }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* a page on the fixture bank; ui = true turns the row on (localStorage stem-ui, read by fx.js before first paint) */
async function fresh(w, ui, hh) {
  const h = 800, mobile = w < 600;
  const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? (hh || 844) : h }, serviceWorkers: "block", isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 });
  await ctx.addInitScript((ui) => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    if (ui) localStorage.setItem("stem-ui", "v7"); else localStorage.removeItem("stem-ui"); } catch { /* blocked */ } }, ui);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(BASE + "/");
  for (const s of ["#qlistBtn", "#codeChip", "#barTab"]) { if (await p.isVisible("#code")) break; if (await p.isVisible(s)) await p.click(s); }
  await p.fill("#code", "BANK_TG01"); await p.press("#code", "Enter");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 8000 }).catch(async e => { throw new Error(e.message + " | " + JSON.stringify(await p.evaluate(() => [document.querySelector("#pcode")?.textContent, document.querySelector("#code")?.value, document.body.innerText.slice(0, 300)]))); });
  return { ctx, p, errs };
}
/* the words, the box and the close, measured on the shown toast (after its slide, so the rects are at rest) */
const geo = p => p.evaluate(() => {
  const t = document.querySelector(".stoast.on"); if (!t) return null;
  const r = s => { const e = t.querySelector(s); return e ? e.getBoundingClientRect().toJSON() : null; };
  const img = t.querySelector(".stoast-duck img");
  return { z: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, card: t.getBoundingClientRect().toJSON(), box: r(".stoast-duck"), words: r(".stoast-b"), title: r(".stoast-t"), x: r(".stoast-x"), src: img ? img.getAttribute("src") : null,
    titleH: t.querySelector(".stoast-t").getBoundingClientRect().height, row: t.classList.contains("stoast-v7"), text: t.querySelector(".stoast-t").textContent };
});
const shown = p => p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && !t.getAnimations({ subtree: true }).length && t.dataset.done === "1"; }, null, { timeout: 9000 });
/* one beat: show it through the one toast API (the same call the engine makes), wait for it to land, check the geometry */
async function beat(p, o, w, mood, opts = {}) {
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(o => window.stemToast.show(Object.assign({ at: () => document.querySelector("#q"), ms: 60000, from: 0, to: 0.6 }, o)), { ...o, duck: mood, row: true, segs: 5 });
  await shown(p);
  const g = await geo(p);
  assert.ok(g && g.row, `${w} ${mood}: the row toast is on`);
  assert.equal(g.src, `client/rewards/icons/duck8-${mood}.webp`, `${w} ${mood}: duck img`);
  geom(g, `${w} ${mood}`);
  assert.ok(g.words.right <= g.card.right - 40 + 1, `${w} ${mood}: no word under the close`);
  if (w < 600) assert.ok(g.titleH <= ONE_LINE, `${w} ${mood}: title is one line at 390, got ${g.titleH}px`);
  return g;
}
/* ONE SLOT (Tony, Dec 21 2026, replaces TOAST-DYN's 44 / 64 boxes): every row toast has the same square 80 box, 12 from the card's left, words 12 after it */
function geom(g, tag) {
  const want = 80 * g.z, gap = 12 * g.z;   // ZOOM-C (Tony Nov 28): the row toast's box and gap are rem
  assert.ok(Math.abs(g.box.width - g.box.height) < 0.5 && Math.abs(g.box.width - want) < 0.5, `${tag}: duck box ${want.toFixed(1)} square, got ${g.box.width}x${g.box.height}`);
  assert.ok(Math.abs(g.box.left - g.card.left - 12 * g.z) <= 1, `${tag}: duck box 12 from the card's left, got ${g.box.left - g.card.left}`);
  assert.ok(Math.abs(g.words.left - (g.box.right + gap)) <= 1, `${tag}: words start at box right + ${gap} (box ${g.box.right}, words ${g.words.left})`);
  assert.ok(g.x.width >= 44 * g.z - .5 && g.x.height >= 44 * g.z - .5, `${tag}: close hit area >= 44`);
}
/* one title line = its line-height + 1px of rounding. typescale Major Third, Tony Nov 25: the title is step 1, 20/28 (was 18/24, so 25); two lines would be 56 */
const ONE_LINE = 29;
const SH = (p, name) => p.screenshot({ path: join(SHOTS, name) });

for (const w of [390, 1366]) {
  await step(`${w}: start beat (0 done): duck8-start, the 80 px slot, words at box right + gap, title one line`, async () => {
    const { ctx, p, errs } = await fresh(w, true);
    await shown(p);
    const g = await geo(p);
    assert.ok(g && g.row && g.src.endsWith("duck8-start.webp"), "start row");
    assert.equal(g.text, "Ready when you are", "start line");
    geom(g, "start");
    if (w < 600) assert.ok(g.titleH <= ONE_LINE, "start title one line at 390");
    await SH(p, `toast-start-${w}.png`);
    assert.deepEqual(errs, [], "no page errors");
    await ctx.close();
  });
  await step(`${w}: landmark beat (1 of 4 crossed): duck8-landmark, title + dim subtitle`, async () => {
    const { ctx, p } = await fresh(w, true);
    await shown(p);
    await p.evaluate(() => window.Rewards.config({ goal: 4 }));
    await p.evaluate(() => window.stemToast && window.stemToast.clear());
    await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
    await p.evaluate(() => { const R = window.Rewards; R.mastery({ type: "miss", tpl: "Q1", b: false }); R.mastery({ type: "repair_done", tpl: "Q1" }); R.mastery({ type: "twin_a", tpl: "Q1", ok: true }); });
    await shown(p);
    const g = await geo(p);
    assert.ok(g.src.endsWith("duck8-landmark.webp"), "landmark duck");
    assert.equal(g.text, "1 question done.", "title");
    geom(g, "landmark");
    if (w < 600) assert.ok(g.titleH <= ONE_LINE, "landmark title one line");
    await SH(p, `toast-landmark-${w}.png`);
    await ctx.close();
  });
  await step(`${w}: miss, twist, cram, late beats: mood duck, same box and words geometry`, async () => {
    const { ctx, p } = await fresh(w, true);
    await shown(p);
    await beat(p, { text: "Close call", sub: "Let's retry next turn!" }, w, "miss");
    await SH(p, `toast-miss-${w}.png`);
    await beat(p, { text: "Found a twist.", sub: "" }, w, "twist");
    await beat(p, { text: "Cram day", sub: "Tap Cluck to draw intel, step by step." }, w, "cram");
    await beat(p, { text: "Only 3 to go!", sub: "You got this!" }, w, "late");
    await ctx.close();
  });
  await step(`${w}: flag off: the plain toast, no duck, the old words`, async () => {
    const { ctx, p } = await fresh(w, false);
    await shown(p);
    await p.evaluate(() => window.stemToast.clear());
    await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
    await p.evaluate(() => window.Rewards.config({ goal: 4 }));
    await p.evaluate(() => { const R = window.Rewards; R.mastery({ type: "miss", tpl: "Q1", b: false }); R.mastery({ type: "repair_done", tpl: "Q1" }); R.mastery({ type: "twin_a", tpl: "Q1", ok: true }); });
    await shown(p);
    const g = await geo(p);
    assert.equal(g.row, false, "no row class");
    assert.equal(g.box, null, "no duck box");
    assert.equal(g.text, "1 question done. Quack on!", "the old stage line");
    await ctx.close();
  });
}
await step("360x640: the landmark row toast (title + subtitle) docks clear of the question body: no overlap, words at box right + gap, close off the words, title on one line (two beside the submit key)", async () => {
  const { ctx, p } = await fresh(360, true, 640);
  await shown(p);
  await p.evaluate(() => window.Rewards.config({ goal: 4 }));
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(() => { const R = window.Rewards; R.mastery({ type: "miss", tpl: "Q1", b: false }); R.mastery({ type: "repair_done", tpl: "Q1" }); R.mastery({ type: "twin_a", tpl: "Q1", ok: true }); });
  if (!await p.waitForFunction(() => document.querySelector(".stoast.on"), null, { timeout: 1500 }).then(() => true, () => false)) await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));   // CLEAR-FLOAT: no free spot at the top, so it waits for this scroll
  await shown(p);
  const g = await geo(p);
  assert.ok(g && g.row && g.src.endsWith("duck8-landmark.webp"), "360: landmark row toast is on");
  assert.equal(g.text, "1 question done.", "360: landmark title");
  geom(g, "360 landmark");
  assert.ok(g.words.right <= g.card.right - 40 + 1, "360: no word under the close");
  assert.ok(g.titleH <= (g.card.width < 300 ? 2 : 1) * ONE_LINE, `360: title is one line, two beside the submit key, got ${g.titleH}px`);
  const ov = await p.evaluate(() => {
    const t = document.querySelector(".stoast.on"), s = document.querySelector(".qlead");
    if (!t || !s) return null;
    const a = t.getBoundingClientRect(), b = s.getBoundingClientRect();
    return { ox: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), oy: Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)), stemBottom: b.bottom, toastTop: a.top, side: t.dataset.side };
  });
  assert.ok(ov, "360: question body (.qlead) found");
  assert.ok(ov.side === "float" || ov.side === "foot", `360: toast docks at the viewport foot, got side ${ov.side}`);
  assert.ok(!ov.ox || !ov.oy, `360: toast overlaps the question body by ${ov.ox.toFixed(1)}x${ov.oy.toFixed(1)}px (stem bottom ${ov.stemBottom}, toast top ${ov.toastTop}, side ${ov.side})`);
  await ctx.close();
});
/* CLEAR-FLOAT (Tony's 80 px duck slot made the start toast 24 px taller): with no room under the question it floats at the foot, never on the submit key, an answer or the question; no such spot = it waits for a scroll (o.quiet) */
for (const [w, h] of [[390, 844], [390, 664], [360, 640]]) await step(`${w}x${h}: the start toast covers no submit key, no answer and no question text, at 6 question lengths + a typed answer`, async () => {
  const { ctx, p } = await fresh(w, true, h), bad = [];
  for (const [name, bank, code] of CLEAR) {
    await p.goto("about:blank"); await p.goto(`${BASE}/#${bank}`);
    await p.waitForFunction(c => document.querySelector("#pcode")?.textContent.includes(c), code, { timeout: 8000 });
    const on = () => p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && !t.getAnimations({ subtree: true }).length; }, null, { timeout: 2500 }).then(() => true, () => false);
    if (!await on()) {   // no free spot at the top of a long question: it waits, and shows once the key is on screen
      await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      assert.ok(await on(), `${name}: the start toast shows once the submit key is on screen`);
    }
    const r = await p.evaluate(() => { const a = document.querySelector(".stoast.on").getBoundingClientRect(), keys = [...document.querySelectorAll("#q .opt, #q .send, #q input, #q textarea, #problem")].filter(e => e.getBoundingClientRect().width > 1);
      return { n: keys.length, top: a.top, h: a.height, on: keys.filter(e => { const b = e.getBoundingClientRect(); return b.right > a.left && b.left < a.right && b.bottom > a.top && b.top < a.bottom; }).map(e => e.id || e.className) }; });
    assert.ok(r.n >= 2, `${name}: the answers are there`);
    if (r.on.length) bad.push(`${name}: over ${r.on} (top ${r.top}, ${r.h} high)`);
  }
  assert.deepEqual(bad, []);
  await ctx.close();
});
await step("390x664: the toast goes by the submit key's real place: the key moves onto it (beside a picked tile, say) and the toast steps off it", async () => {
  const { ctx, p } = await fresh(390, true, 664), [, bank, code] = CLEAR.find(c => c[0] === "medium");
  await p.goto("about:blank"); await p.goto(`${BASE}/#${bank}`);
  await p.waitForFunction(c => document.querySelector("#pcode")?.textContent.includes(c), code, { timeout: 8000 });
  await shown(p);
  const OVER = () => { const t = document.querySelector(".stoast.on"), k = document.querySelector("#q .send").getBoundingClientRect(); if (!t) return false; const a = t.getBoundingClientRect(); return k.right > a.left && k.left < a.right && k.bottom > a.top && k.top < a.bottom; };
  const over = () => p.evaluate(OVER);
  assert.equal(await over(), false, "clear before the move");
  await p.evaluate(() => { const a = document.querySelector(".stoast.on").getBoundingClientRect(), k = document.querySelector("#q .send"), b = k.getBoundingClientRect(); k.style.translate = `${a.left + 60 - b.left}px ${a.top + 10 - b.top}px`; });
  assert.equal(await over(), true, "the move puts the key under the toast");
  assert.ok(await p.waitForFunction(`!(${OVER})()`, null, { timeout: 1000 }).then(() => true, () => false), "the toast left the key");
  await ctx.close();
});
await step("390: a float row toast keeps a 40 px scroll and yields to 60 px (the 48 px rule), same as a clear-box tap", async () => {
  const { ctx, p } = await fresh(390, true);
  await shown(p);
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(() => { const s = document.createElement("div"); s.style.height = "1200px"; document.body.appendChild(s); });   // room to page-scroll
  await p.evaluate(() => { document.querySelector("#q").style.minHeight = innerHeight + "px"; });   // the flow grid (mixed rows) is short: keep #q tall so the toast has no room under it and floats, as with the old tall grid
  await p.evaluate(() => window.stemToast.show({ row: true, duck: "twist", text: "Float yield probe " + "x".repeat(80), bar: false, ms: 60000, clear: "#q",
    at: () => document.querySelector("#q") }));
  await shown(p);
  assert.equal(await p.evaluate(() => document.querySelector(".stoast.on").dataset.side), "float", "the probe floats");
  const y0 = await p.evaluate(() => window.scrollY);
  await p.evaluate(() => window.scrollBy(0, 40));
  await p.waitForFunction(y => window.scrollY >= y + 40, y0, { timeout: 1000 });
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // a scroll tick's re-place: the event lands before the next frame
  assert.equal(await p.evaluate(() => !!document.querySelector(".stoast.on:not(.out)")), true, "40 px since it showed: still up");
  await p.evaluate(() => window.scrollBy(0, 20));   // 60 px since it showed
  await p.waitForFunction(y => window.scrollY >= y + 60, y0, { timeout: 1000 });
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 1200 });
  await ctx.close();
});
await step("E-TEST-54: a place() miss under 250 ms (a FLIP-sweep transient) keeps the toast; a real overlap on its clear box hides it at once", async () => {
  const { ctx, p, errs } = await fresh(1366, true);
  await shown(p);
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(() => {
    const mk = (id, css) => { const d = document.createElement("div"); d.id = id; d.style.cssText = css; document.body.append(d); return d; };
    window.__ta54 = mk("ta54", "position:fixed;left:400px;top:120px;width:200px;height:40px");
    mk("tc54", "position:fixed;left:900px;top:600px;width:120px;height:40px");
  });
  const show54 = () => p.evaluate(() => window.stemToast.show({ text: "E54 probe toast", num: [0, 0], from: 0, to: 0, ms: 60000, clear: "#tc54", at: () => window.__ta54 }));
  await show54(); await shown(p);
  const at400 = await p.evaluate(() => { const t = document.querySelector(".stoast.on"); return t && t.style.left; });
  assert.equal(at400, "400px", "probe toast placed at its anchor's x");
  /* transient miss (the FLIP sweep): no anchor for 170 ms; a 120 ms follow tick runs inside it, the 250 ms debounce must hold (80 ms margin) */
  await p.evaluate(() => { window.__ta54el = window.__ta54; window.__ta54 = null; window.__missAt = Date.now(); });
  await p.waitForFunction(() => Date.now() - window.__missAt > 170, null, { timeout: 3000 });
  await p.evaluate(() => { window.__ta54el.style.left = "520px"; window.__ta54 = window.__ta54el; });
  await p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && t.style.left === "520px"; }, null, { timeout: 4000 });   // a post-restore place() tick ran
  assert.match(await p.evaluate(() => document.querySelector(".stoast.on .stoast-t")?.textContent || ""), /E54 probe toast/, "the toast survived the transient miss");
  /* real overlap: the clear box moves onto the toast while place() has no anchor: hidden at once, inside the 250 ms */
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await show54(); await shown(p);
  await p.evaluate(() => { const t = document.querySelector(".stoast.on"), c = document.getElementById("tc54"), r = t.getBoundingClientRect();
    c.style.left = r.left + "px"; c.style.top = r.top + "px"; c.style.width = r.width + "px"; c.style.height = r.height + "px";
    window.__ta54el = window.__ta54; window.__ta54 = null; window.__hitAt = Date.now(); });
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  const elapsed = await p.evaluate(() => Date.now() - window.__hitAt);
  assert.ok(elapsed < 250, `clear-box overlap hid the toast in ${elapsed} ms (must beat the 250 ms debounce)`);
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("TQ-AD7167: a place() miss coinciding with a clear-box mutation does not hide at once (shared 250 ms noRoom window); still unplaceable after the window it hides, and a real clear-box overlap still hides within 2 frames", async () => {
  const { ctx, p, errs } = await fresh(1366, true);
  await shown(p);
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(() => {
    const mk = (id, css) => { const d = document.createElement("div"); d.id = id; d.style.cssText = css; document.body.append(d); return d; };
    window.__ta167 = mk("ta167", "position:fixed;left:400px;top:120px;width:200px;height:40px");
    mk("tc167", "position:fixed;left:900px;top:600px;width:120px;height:40px");
  });
  const show167 = () => p.evaluate(() => window.stemToast.show({ text: "AD7167 probe toast", num: [0, 0], from: 0, to: 0, ms: 60000, clear: "#tc167", at: () => window.__ta167 }));
  /* real overlap (the must-not-break pin, green pre- and post-fix): the clear box is moved/resized actually under the toast's rect and mutated in the same task, with place() given no anchor, so only onClear() can hide it -- gone within 2 painted frames, not after a 250 ms debounce */
  await show167(); await shown(p);
  await p.evaluate(() => new Promise(doneR => {
    const t = document.querySelector(".stoast.on"), c = document.getElementById("tc167"), r = t.getBoundingClientRect();
    c.style.left = r.left + "px"; c.style.top = r.top + "px"; c.style.width = r.width + "px"; c.style.height = r.height + "px";
    window.__ta167el = window.__ta167; window.__ta167 = null;
    c.appendChild(document.createTextNode("z"));
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__adGone2f = !document.querySelector(".stoast.on:not(.out)"); window.__ta167 = window.__ta167el; doneR(); }));
  }));
  assert.equal(await p.evaluate(() => window.__adGone2f), true, "real clear-box overlap: gone within 2 painted frames (onClear instant path)");
  /* transient miss + clear-box mutation in the same task: two frames later (the MutationObserver has run) the toast is still up, and a placeable-again anchor inside the window keeps it */
  await show167(); await shown(p);
  await p.evaluate(() => new Promise(doneR => {
    window.__ta167el = window.__ta167; window.__ta167 = null;
    document.getElementById("tc167").appendChild(document.createTextNode("x"));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.__adUp = !!document.querySelector(".stoast.on:not(.out)");
      window.__ta167el.style.left = "520px"; window.__ta167 = window.__ta167el; doneR();
    }));
  }));
  assert.equal(await p.evaluate(() => window.__adUp), true, "transient miss: still up 2 frames after the clear-box mutation");
  await p.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && t.style.left === "520px"; }, null, { timeout: 4000 });   // a post-restore place() tick ran
  assert.match(await p.evaluate(() => document.querySelector(".stoast.on .stoast-t")?.textContent || ""), /AD7167 probe toast/, "the toast survived the transient miss + mutation");
  /* persistent miss + mutation: still up inside the window, gone only after it */
  await p.evaluate(() => window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await show167(); await shown(p);
  await p.evaluate(() => new Promise(doneR => {
    window.__ta167el = window.__ta167; window.__ta167 = null; window.__adAt2 = Date.now();
    document.getElementById("tc167").appendChild(document.createTextNode("y"));
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__adUp2 = !!document.querySelector(".stoast.on:not(.out)"); doneR(); }));
  }));
  assert.equal(await p.evaluate(() => window.__adUp2), true, "persistent miss: still up 2 frames after the mutation");
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  const elapsed2 = await p.evaluate(() => Date.now() - window.__adAt2);
  assert.ok(elapsed2 >= 250, `persistent miss hid the toast after ${elapsed2} ms (must wait out the 250 ms window from mutation dispatch)`);
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
const textOverlap = (p, sel = "#problem, #q .md, #fb .md, #work, .wtext") => p.evaluate(sel => {
  const t = document.querySelector(".stoast.on"); if (!t) return null;
  const a = t.getBoundingClientRect(), roots = document.querySelectorAll(sel), hits = [];
  for (const root of roots) {
    if (root.closest("[hidden], [inert]")) continue;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) {
      if (!/\S/.test(n.nodeValue || "")) continue;
      const par = n.parentElement;
      if (!par || par.closest("[hidden], [inert], .sr-only, [aria-hidden='true'], script, style, noscript")) continue;
      if (par.checkVisibility && !par.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1 && r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom) { hits.push(n.nodeValue.trim().slice(0, 30)); break; }
    }
  }
  return { side: t.dataset.side, top: +a.top.toFixed(1), bottom: +a.bottom.toFixed(1), hits };
}, sel);
await step("TQ-CD0206: a desktop praise toast never lies over readable question/hint text; long card yields to no-toast, short card still shows clear", async () => {
  const { ctx, p, errs } = await fresh(1280, true);
  const [, bank, code] = CLEAR.find(c => c[0] === "longest");
  await p.goto("about:blank"); await p.goto(`${BASE}/#${bank}`);
  await p.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.getElementById("freeze").hidden, code, { timeout: 10000 });
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  const showCard = () => p.evaluate(() => window.stemToast.show({ row: true, duck: "start", praise: true, text: "Ready when you are", bar: false, clear: "#fb, #q .cc-welcome", at: () => document.querySelector("#q"), ms: 60000 }));
  await showCard(); await settled(p);
  const long = await textOverlap(p);
  assert.ok(!long || long.hits.length === 0, "long desktop card: toast must not cover readable text: " + JSON.stringify(long));
  /* short card: the same toast still shows, clear of body text (the rule must not suppress every desktop toast) */
  await p.goto("about:blank"); await p.goto(`${BASE}/#BANK_TG01`);
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || "") && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await showCard(); await shown(p);
  const short = await textOverlap(p);
  assert.ok(short && short.hits.length === 0, "short desktop card: toast shows without covering text: " + JSON.stringify(short));
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("TQ-A8FDD3: a phone float praise toast never covers Cluck reply text (shared text obstacle includes #cluck .wtext)", async () => {
  const { ctx, p, errs } = await fresh(390, true);
  await shown(p);
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await p.evaluate(() => {
    const h = document.createElement("div"); h.id = "cluck";
    h.innerHTML = '<div class="wtext wreply" style="position:fixed;left:12px;right:12px;top:680px;bottom:0;overflow:hidden;font:16px/24px sans-serif;color:#ece6df;background:#17130f;padding:12px;z-index:2">The gas expands and does work while heat flows in over one full cycle the net change in internal energy is zero so the heat added equals the work done by the gas along the path from the first state back to the start where pressure and temperature return to their values before the cycle began.</div>';
    document.body.append(h);
  });
  await p.evaluate(() => window.stemToast.show({ row: true, duck: "twist", praise: true, text: "breathe~ read it once more", bar: false, clear: "#fb, #q .cc-welcome", at: () => document.querySelector("#cluck .wtext"), ms: 60000 }));
  await settled(p);
  const ov = await textOverlap(p);
  assert.ok(!ov || ov.hits.length === 0, "phone float toast must never cover Cluck reply text: " + JSON.stringify(ov));
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("TQ-CD0206: a float praise toast never covers a formula (the KaTeX glyphs the student sees are aria-hidden)", async () => {
  const { ctx, p, errs } = await fresh(390, true);
  await shown(p);
  await p.evaluate(() => window.stemToast && window.stemToast.clear());
  await p.waitForFunction(() => !document.querySelector(".stoast.on") && window.katex, null, { timeout: 3000 });
  /* only the fixture is left on the page: a narrow anchor, and 12 px under it a centred formula wider than the toast */
  await p.evaluate(() => {
    document.head.insertAdjacentHTML("beforeend", "<style>body > :not(#kx):not(.stoast) { display: none !important }</style>");
    const h = document.createElement("div"); h.id = "kx";
    h.innerHTML = '<div class="kx-at" style="position:fixed;left:12px;width:200px;top:300px;height:40px"></div><div class="wtext" style="position:fixed;left:0;width:560px;top:352px;font-size:18px"></div>';
    document.body.append(h);
    h.lastChild.innerHTML = window.katex.renderToString("W = nRT\\ln\\frac{V_2}{V_1} = 8.314 \\cdot 300 \\cdot \\ln 2 = 1.73\\,\\mathrm{kJ}", { displayMode: true });
  });
  await p.evaluate(() => window.stemToast.show({ praise: true, text: "breathe~", bar: false, at: () => document.querySelector(".kx-at"), ms: 60000 }));
  await settled(p);
  const ov = await p.evaluate(() => { const t = document.querySelector(".stoast.on"); if (!t) return 0; const a = t.getBoundingClientRect();
    return [...document.querySelectorAll("#kx .katex-html .base")].filter(e => { const r = e.getBoundingClientRect(); return r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom; }).length; });
  assert.equal(ov, 0, "the toast lies on " + ov + " pieces of the formula");
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
/* PRAISE vs TIPS (plan, Dec 26): a page with text everywhere = no free band. A sampler keeps every toast title that was on screen, with the question's code. */
const cover = p => p.evaluate(() => { const c = document.createElement("div"); c.className = "wtext"; c.id = "cover";
  c.style.cssText = "position:fixed;left:0;right:0;top:0;bottom:0;max-width:none;padding:0;overflow:hidden;font:16px/24px sans-serif;pointer-events:none";
  c.textContent = "a line of text a toast could lie on ".repeat(200); document.body.append(c); });
for (const [w, h] of [[390, 844], [360, 640], [1280, 800]]) await step(`${w}: praise never lies on ANY text of the page: the step list after a miss, the how lines of a number question and of parts`, async () => {
  const { ctx, p, errs } = await fresh(w, true, h);
  let up = 0;
  const praise = async (what, sel) => { for (const f of [0, 0.3, 0.6, 1]) {
    await p.evaluate(() => window.stemToast.clear()); await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
    await p.evaluate(f => { const s = document.querySelector("#freeze"), e = s.scrollHeight > s.clientHeight + 1 && getComputedStyle(s).overflowY !== "visible" ? s : document.documentElement; e.scrollTop = f * (e.scrollHeight - e.clientHeight); }, f); await settled(p);
    await p.evaluate(sel => window.stemToast.show({ row: true, duck: "landmark", praise: true, text: "1 question done.", sub: "Keep going, quack.", bar: false, at: () => document.querySelector(sel), ms: 60000 }), sel); await settled(p);
    const o = await textOverlap(p, "#freeze"); if (o) up++;
    assert.deepEqual(o ? o.hits : [], [], `${what}, scrolled ${f}`); } };
  await p.goto("about:blank"); await p.goto(`${BASE}/#BANK_TG09`);
  await p.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_S01" && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await p.click('#q .opt[data-id="b"]'); await p.waitForSelector("#rpHost .rp-step, #mcGo:not([disabled])"); if (!(await p.$("#rpHost .rp-step"))) await p.click("#mcGo");
  await p.waitForSelector("#rpHost .rp-step"); await settled(p);
  await praise("step list", "#fb"); await praise("step list, from the question", "#q");
  await p.evaluate(() => { location.hash = "CALC1_S02"; }); await p.waitForFunction(() => document.querySelector("#pcode").textContent === "CALC1_S02" && document.querySelector("#howb"), null, { timeout: 8000 }); await settled(p);
  await praise("how line", "#q"); await praise("how line, from itself", "#howb");
  await p.evaluate(() => { location.hash = "CALC1_S03"; }); await p.waitForFunction(() => document.querySelector("#pcode").textContent === "CALC1_S03" && document.querySelector("#how1"), null, { timeout: 8000 }); await settled(p);
  await praise("how lines of the parts", "#q");
  assert.ok(up > 0 || w === 360, "the praise shows where there is room, else this step proves nothing");
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
const sample = p => p.evaluate(() => { window.__seen = []; setInterval(() => { const t = document.querySelector(".stoast.on:not(.out) .stoast-t"); if (t) window.__seen.push([Date.now(), document.querySelector("#pcode").textContent, t.textContent]); }, 40); });
const after = async (p, ms) => p.waitForFunction(t => Date.now() > t, await p.evaluate(ms => Date.now() + ms, ms), { timeout: ms + 5000 });   // the app's own clocks (a toast's end time)
const quiet = async p => { await p.evaluate(() => window.stemToast.clear()); await p.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 }); };
const titles = p => p.evaluate(() => [...new Set(window.__seen.map(s => s[2]))]);
const say = (p, o) => p.evaluate(o => window.stemToast.show(Object.assign({ row: true, bar: false, ms: 60000, at: () => document.querySelector("#q") }, o, o.ttl ? { until: Date.now() + o.ttl } : {}, o.noAnchor ? { at: () => null } : {})), o);
await step("PRAISE: on a page without a free band it never lies on text and is gone after its end time; a tip on the same page shows", async () => {
  const { ctx, p, errs } = await fresh(390, true);
  await shown(p); await quiet(p); await cover(p); await sample(p);
  await say(p, { text: "praise line", praise: true, ttl: 1000 });
  await after(p, 1500);
  await p.evaluate(() => document.getElementById("cover").remove());
  await after(p, 800);
  assert.deepEqual(await titles(p), [], "praise: not on the text, and not once the room is back after its end time");
  await cover(p);
  await say(p, { text: "tip line" });
  await p.waitForFunction(() => window.__seen.some(s => s[2] === "tip line"), null, { timeout: 3000 });
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("QUEUE: a toast with no place, and one with no anchor, do not hold back the next one", async () => {
  const { ctx, p, errs } = await fresh(390, true);
  await shown(p); await quiet(p); await cover(p); await sample(p);
  await say(p, { text: "praise line", praise: true, ttl: 30000 });
  await say(p, { text: "lost line", noAnchor: true });
  await say(p, { text: "tip line" });
  await p.waitForFunction(() => window.__seen.some(s => s[2] === "tip line"), null, { timeout: 4000 });
  assert.deepEqual(await titles(p), ["tip line"]);
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
await step("BOUND: a reward toast is not on the screen of the next question after a fast Next", async () => {
  const { ctx, p, errs } = await fresh(390, true);
  await shown(p); await quiet(p); await sample(p);
  await p.evaluate(() => { const s = window.stemToast.show; window.__asked = []; window.stemToast.show = o => { if (o.praise) window.__asked.push(o.text); return s(o); };
    window.Rewards.config({ minDwell: 0 }); const a = window.Rewards.answer; window.Rewards.answer = o => { const m = Math.random; Math.random = () => 0.43; try { return a(o); } finally { Math.random = m; } }; });
  const first = await p.textContent("#pcode");
  await p.click('#q .opt[data-id="a"]');
  await p.waitForSelector("#q .opt.right, #mcGo:not([disabled])");
  if (!(await p.$("#q .opt.right"))) await p.click("#mcGo");
  await p.waitForFunction(() => window.__asked.length > 0, null, { timeout: 5000 });
  await p.click("#qnext");
  await p.waitForFunction(c => document.querySelector("#pcode").textContent !== c, first, { timeout: 5000 });
  const moved = await p.evaluate(() => Date.now());
  await after(p, 2000);
  const late = await p.evaluate(([t, first]) => window.__seen.filter(s => s[1] !== first && s[0] > t + 700 && window.__asked.includes(s[2])).map(s => s[2]), [moved, first]);
  assert.deepEqual([...new Set(late)], [], "the praise of " + first + " is still up on the next question");
  assert.deepEqual(errs, [], "no page errors");
  await ctx.close();
});
if (process.env.TILT_SHOT !== "0") {
  await step("390 + 1366 shot: the start, miss and landmark cards, plus one tilted corner-duck card (demo fixture only)", async () => {
    // DUCK-CORNER-TILT: no production card on main has a duck at its bottom-right, so the tilt is shown on a fixture card only.
    for (const w of [390, 1366]) {
      const { ctx, p } = await fresh(w, true);
      await shown(p);
      await p.evaluate(() => { const s = document.createElement("style"); s.textContent = `
        .tilt-demo{position:fixed;left:16px;bottom:120px;width:min(358px,calc(100vw - 32px));height:112px;border-radius:24px;background:var(--float);box-shadow:var(--shadow-3);overflow:hidden;z-index:40;padding:24px}
        .tilt-demo img{position:absolute;right:-22px;bottom:-30px;width:96px;height:96px;transform:rotate(-20deg);pointer-events:none}
        .tilt-demo b{display:block;font:700 18px/24px var(--font,system-ui,sans-serif)}`; document.head.appendChild(s);
        const c = document.createElement("div"); c.className = "tilt-demo"; c.innerHTML = '<b>Peek corner</b><img alt="" src="client/rewards/icons/duck8-cram.webp">'; document.body.appendChild(c); });
      await settled(p, ".tilt-demo");   // the injected card is laid out (no animation under it) before the shot
      await SH(p, `toast-tilt-${w}.png`);
      await ctx.close();
    }
  });
}
await browser.close(); srv.kill();
console.log(failures ? `\n${failures} failed` : "\nall toast-gap checks passed");
process.exit(failures ? 1 : 0);
