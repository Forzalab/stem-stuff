import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

const require = createRequire(import.meta.url);
const { chromium } = require("/home/ow-r1/.tmp/topbar-snap/tests/node_modules/playwright");

const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
const TAG = args.tag || "run";
const ROOT = args.repo || "/home/ow-r1/.tmp/pr879-after";
const SHOTS = args.out || "/home/ow-r1/.tmp/audit879-ba";
mkdirSync(SHOTS, { recursive: true });
const METRICS = `/home/ow-r1/.tmp/audit879-ba-${TAG}.json`;

const TMP = mkdtempSync(join(tmpdir(), "audit879-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const txt = md => [{ type: "text", md }];
const P = [
  { code: "CALC1_FFD1", title: "FFD 1", type: "num", answer: "42", body: txt("How many students are in the lab? Say it as a number."), saccharine: { title: "FFD 1", key: "Tick: 42" } },
  { code: "CALC1_CPY1", title: "Copy 1", type: "mc", shuffle: false, body: txt("Which one is the vector quantity?"), choices: [{ id: "a", md: "velocity" }, { id: "b", md: "speed" }, { id: "c", md: "mass" }], correct: "a", wrong: [{ choice: "b", hint: "QUACK. Speed has no direction." }], saccharine: { title: "Copy 1", key: "Use: vector has direction\nAnswer: a", slip: { b: "Speed has no direction." } } },
  { code: "CALC1_IDLE1", title: "Idle 1", type: "num", answer: "42", body: txt("How many students are in the lab? Say it as a number."), starter: "Why does the normal force do no work on the block as it slides down the frictionless ramp even though the ramp pushes on it the whole time, and how do I know the energy lost to friction on the rough patch equals the work done by friction rather than something else? Please walk me through the energy accounting step by step.", saccharine: { title: "Idle 1", key: "Tick: 42" } },
];
writeFileSync(join(BANKS, "BANK_AUD.json"), JSON.stringify({ v: 20261022, problems: P }));

const LONG_HINT = "QUACK. Keep the whole energy budget in one line:\n\n$$\\displaystyle \\Delta K = \\int_{0}^{L} \\frac{\\mu_k m g \\left(1+\\frac{v^2}{gR}\\right)}{\\sqrt{1+\\left(\\frac{2\\pi x}{\\lambda}\\right)^2}} \\left[\\sum_{i=1}^{N}\\frac{\\partial^2\\Phi}{\\partial x_i\\,\\partial x_j}+\\frac{1}{2}\\rho v^2 A C_D\\right] dx = W_{\\mathrm{net}}+\\Delta U+\\Delta E_{\\mathrm{th}}$$";
const COPY_REPLY = "QUACK~ (•ω•)9\nPOOF! A short canned reply.\n1. On the ramp, gravitational potential energy becomes kinetic energy.\nTick: a. Egg-cellent.";

const freePort = () => new Promise((res, rej) => { const s = createServer(); s.on("error", rej); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const PORT = await freePort(), BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], {
  env: { ...process.env, STEM_TODAY: "2026-12-18", STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), STEM_FRONT: "BANK_AUD", OPENROUTER_API_KEY: "", CLAUDE_API: "" },
  stdio: ["ignore", "ignore", "pipe"],
});
let srvErr = ""; srv.stderr.on("data", d => { srvErr += d; });
for (let i = 0; i < 100; i++) { try { const r = await fetch(BASE + "/"); if (r.ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
const painted = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const results = { tag: TAG, repo: ROOT };

async function makePage({ width, height, phone, stubCheck = false, stubExplain = false }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: phone, ...(phone ? { isMobile: true } : {}), serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch {} });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  if (stubExplain) await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: COPY_REPLY }));
  if (stubCheck) await page.route("**/check", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verdict: "wrong", triesLeft: 1, hint: LONG_HINT }) }));
  return { ctx, page };
}
async function gotoBank(page, bank = "BANK_AUD", code = "CALC1_FFD1") {
  await page.goto(`${BASE}/?ui=v7#${bank}`);
  await page.waitForFunction(() => !document.getElementById("splash") && !document.getElementById("freeze").hidden && !!window.__drill?.state && !!window.stemBank?.code, null, { timeout: 15000 });
  if ((await page.textContent("#pcode")) !== code) {
    await page.evaluate(c => { location.hash = c; }, code);
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, code, { timeout: 8000 });
  }
  await page.evaluate(() => document.fonts?.ready);
  await sleep(350);
}
const checkUI = async page => {
  const v = await page.evaluate(() => ({ ui7: document.documentElement.classList.contains("ui-v7"), pb: !!document.querySelector("#pbTile"), pbHidden: document.querySelector("#pbTile")?.hidden, url: location.href }));
  if (!v.ui7 || !v.pb || v.pbHidden) throw new Error("not v7: " + JSON.stringify(v));
  return v;
};
const snap = async (page, name) => { await painted(page); await checkUI(page); await page.screenshot({ path: join(SHOTS, name) }); return name; };

/* 1. desktop 1280 mid-drag Chromium */
{
  const { ctx, page } = await makePage({ width: 1280, height: 800, phone: false });
  await gotoBank(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("side") && !document.getElementById("sash").hidden && !!document.querySelector("#problem.qc7 > .qfrost"), null, { timeout: 8000 });
  await painted(page); await sleep(400);
  const look = () => page.evaluate(() => {
    const cs = (s, p) => getComputedStyle(document.querySelector(s), p || null);
    const topBefore = cs(".top", "::before"), qf = cs("#problem.qc7 > .qfrost"), copy = cs(".ask > .g-copy"), haze = cs(".ask > .g-haze");
    return { drag: document.documentElement.classList.contains("mt-drag"), topBf: cs(".top").backdropFilter, askBf: cs(".ask").backdropFilter, topBeforeBf: topBefore.backdropFilter, qfBf: qf.backdropFilter,
      opacity: [topBefore.opacity, qf.opacity, copy.opacity, haze.opacity], visibility: [topBefore.visibility, qf.visibility, copy.visibility, haze.visibility],
      shadow: [cs("#problem.qc7").boxShadow, cs("#cluck").boxShadow, cs(".ask").boxShadow] };
  });
  const before = await look();
  const b = await page.locator("#sash").boundingBox();
  const x = b.x + b.width / 2, y = b.y + Math.min(200, b.height / 2);
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(x - 4 * i, y);
  await page.waitForFunction(() => document.documentElement.classList.contains("mt-drag"), null, { timeout: 3000 });
  await sleep(400);
  const mid = await look();
  await snap(page, `${TAG}-1-desktop-1280-middrag.png`);
  results["1_desktop_1280_middrag"] = { before, mid, screenshot: `${TAG}-1-desktop-1280-middrag.png` };
  await page.mouse.up();
  await page.waitForFunction(() => !document.documentElement.classList.contains("mt-drag"), null, { timeout: 5000 });
  await sleep(500);
  results["1_desktop_1280_middrag"].afterRelease = await look();
  if (page.errs.length) throw new Error("desktop drag errors: " + page.errs.join(" | "));
  await ctx.close();
}

/* 2. duck toast 390 */
{
  const { ctx, page } = await makePage({ width: 390, height: 844, phone: true });
  await gotoBank(page);
  await page.waitForFunction(() => !!window.stemToast, null, { timeout: 8000 });
  await page.evaluate(() => window.stemToast.clear());
  await page.waitForFunction(() => !document.querySelector(".stoast.on"), null, { timeout: 3000 });
  await page.evaluate(() => window.stemToast.show({ text: "Ready when you are", num: [0, 0], at: () => document.querySelector("#q"), ms: 60000, from: 0, to: 0.6, duck: "start", row: true, segs: 5 }));
  await page.waitForFunction(() => { const t = document.querySelector(".stoast.on"); return t && t.dataset.done === "1" && !t.getAnimations({ subtree: true }).length; }, null, { timeout: 9000 });
  const info = await page.evaluate(() => { const t = document.querySelector(".stoast.on"), img = t.querySelector(".stoast-duck img"); const r = t.getBoundingClientRect(), ir = img.getBoundingClientRect(); return { row: t.classList.contains("stoast-v7"), text: t.querySelector(".stoast-t")?.textContent, filter: getComputedStyle(img).filter, outline: getComputedStyle(img).outline, box: [ir.width, ir.height], rect: [r.x, r.y, r.width, r.height], src: img.getAttribute("src") }; });
  await snap(page, `${TAG}-2-duck-toast-390.png`);
  results["2_duck_toast_390"] = { ...info, screenshot: `${TAG}-2-duck-toast-390.png` };
  if (page.errs.length) throw new Error("toast errors: " + page.errs.join(" | "));
  await ctx.close();
}

/* 3. finished Cluck reply 390 (Copy button) */
{
  const { ctx, page } = await makePage({ width: 390, height: 844, phone: true, stubExplain: true });
  await gotoBank(page, "BANK_AUD", "CALC1_CPY1");
  await page.click('#q .opt[data-id="b"]');
  await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && getComputedStyle(b).display !== "none"; }, null, { timeout: 4000 });
  await page.click("#mcGo");
  await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 6000 });
  await sleep(250);
  await page.click("#cluckBtn");
  await page.waitForFunction(() => window.stemCluckOpen?.(), null, { timeout: 4000 });
  await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek", null, { timeout: 5000 });
  await page.waitForFunction(() => { const w = document.querySelector("#cluck .wtext"); return !!w && (/Egg-cellent/.test(w.textContent || "") || w.classList.contains("wrun")); }, null, { timeout: 10000 });
  await page.evaluate(() => { const w = document.querySelector("#cluck .wtext"); if (w?.classList.contains("wrun")) w.click(); });
  await page.waitForFunction(() => { const w = document.querySelector("#cluck .wtext"); return !!w && !w.classList.contains("wrun") && /Egg-cellent/.test(w.textContent || ""); }, null, { timeout: 10000 });
  await sleep(500);
  const info = await page.evaluate(() => {
    const all = [...document.querySelectorAll("#cluck .cl-copy")];
    const real = document.querySelector("#cluck #clTabEP .cl-copy");
    const clone = document.querySelector("#cluck .g-copy .cl-copy");
    const rr = real?.getBoundingClientRect(), cr = clone?.getBoundingClientRect();
    return { countAll: all.length, countReal: document.querySelectorAll("#cluck #clTabEP .cl-copy").length, countClone: document.querySelectorAll("#cluck .g-copy .cl-copy").length,
      label: real?.getAttribute("aria-label"), title: real?.getAttribute("title"), realBox: rr ? [rr.width, rr.height] : null, realDisplay: real ? getComputedStyle(real).display : null,
      realVisible: real ? !!(rr && rr.width && rr.height && getComputedStyle(real).visibility !== "hidden") : false, cloneBox: cr ? [cr.width, cr.height] : null,
      cloneTab: clone?.getAttribute("tabindex"), cloneInert: clone?.closest("[inert]") !== null, wtextText: document.querySelector("#cluck #clTabEP .wtext")?.innerText?.slice(0, 160) };
  });
  await snap(page, `${TAG}-3-copy-reply-390.png`);
  if (info.realVisible) {
    await page.click("#cluck #clTabEP .cl-copy");
    await sleep(150);
    info.afterClick = await page.evaluate(() => ({ copied: document.querySelector("#cluck #clTabEP .cl-copied")?.textContent, done: document.querySelector("#cluck #clTabEP .cl-copy")?.classList.contains("done"), href: document.querySelector("#cluck #clTabEP .cl-copy use")?.getAttribute("href") }));
  }
  results["3_copy_reply_390"] = { ...info, screenshot: `${TAG}-3-copy-reply-390.png` };
  if (page.errs.length) throw new Error("copy errors: " + page.errs.join(" | "));
  await ctx.close();
}

/* 4. idle sheet 360x740 starter chips */
{
  const { ctx, page } = await makePage({ width: 360, height: 740, phone: true });
  await gotoBank(page, "BANK_AUD", "CALC1_IDLE1");
  await page.click("#cluckBtn");
  await page.waitForFunction(() => window.stemCluckOpen?.(), null, { timeout: 4000 });
  await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek", null, { timeout: 5000 });
  await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-starter")].some(e => e.getClientRects().length), null, { timeout: 5000 }).catch(() => {});
  await sleep(500);
  const info = await page.evaluate(() => {
    const cl = document.getElementById("cluck"), more = cl.querySelector(".cl-more"), chips = [...cl.querySelectorAll(".cl-starter")];
    const mr = more.getBoundingClientRect(), ms = getComputedStyle(more);
    const rects = chips.map(c => { const r = c.getBoundingClientRect(); return { text: c.textContent.trim(), x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, visible: r.width > 0 && r.height > 0 && getComputedStyle(c).visibility !== "hidden" }; });
    const visibleChips = rects.filter(c => c.visible);
    const disc = { left: mr.left + 8, right: mr.right - 8, top: mr.top + 8, bottom: mr.bottom - 8 };
    const overlaps = mr.width > 0 && mr.height > 0 ? visibleChips.map(c => { const w = Math.min(c.x + c.w, disc.right) - Math.max(c.x, disc.left); const h = Math.min(c.y + c.h, disc.bottom) - Math.max(c.y, disc.top); return w > 0 && h > 0 ? { text: c.text, w: +w.toFixed(1), h: +h.toFixed(1), area: +(w * h).toFixed(1) } : null; }).filter(Boolean) : [];
    const bd = cl.querySelector(".cl-bd"), ft = cl.querySelector(".cl-ft"), br = bd.getBoundingClientRect(), sr = cl.getBoundingClientRect();
    return { idleClass: cl.classList.contains("cl-idle"), sheetTop: +sr.top.toFixed(1), moreDisplay: ms.display, moreVisibility: ms.visibility, moreOpacity: ms.opacity, moreBox: [mr.width, mr.height, mr.x, mr.y], moreRects: more.getClientRects().length,
      chipCount: chips.length, visibleChipCount: visibleChips.length, chips: visibleChips, disc: mr.width > 0 ? disc : null, overlaps, chipMaxBottom: visibleChips.length ? Math.max(...visibleChips.map(r => r.bottom)) : null, askTop: ft.getBoundingClientRect().top,
      bdBelow: bd.classList.contains("below"), fb: getComputedStyle(bd).getPropertyValue("--fb"), bdTop: +br.top.toFixed(1), bdBottom: +br.bottom.toFixed(1), bdScrollH: bd.scrollHeight, bdClientH: bd.clientHeight };
  });
  await snap(page, `${TAG}-4-idle-sheet-360x740.png`);
  results["4_idle_sheet_360x740"] = { ...info, screenshot: `${TAG}-4-idle-sheet-360x740.png` };
  if (page.errs.length) throw new Error("idle errors: " + page.errs.join(" | "));
  await ctx.close();
}

/* 5. long-formula hint card 390 and 1280 */
for (const [tag, width, height, phone] of [["390", 390, 844, true], ["1280", 1280, 800, false]]) {
  const { ctx, page } = await makePage({ width, height, phone, stubCheck: true });
  await gotoBank(page);
  await page.click("#ans"); await page.keyboard.type("7"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 6000 });
  await page.waitForSelector("#fb > .cluck", { timeout: 6000 });
  await sleep(500);
  const info = await page.evaluate(() => {
    const card = document.querySelector("#fb > .cluck"), fb = document.querySelector("#fb"), md = card.querySelector(".md"), kd = card.querySelector(".katex-display");
    const r = card.getBoundingClientRect(), fr = fb.getBoundingClientRect(), kr = kd?.getBoundingClientRect(), d = document.documentElement;
    const cs = getComputedStyle(card);
    return { cardW: +r.width.toFixed(1), fbW: +fr.width.toFixed(1), cardLeft: +r.left.toFixed(1), cardRight: +r.right.toFixed(1), pageScrollWidth: d.scrollWidth, viewportW: innerWidth, pageHScroll: d.scrollWidth > innerWidth,
      katexDisplayW: kr ? +kr.width.toFixed(1) : null, katexDisplayScrollW: kd?.scrollWidth ?? null, katexDisplayClientW: kd?.clientWidth ?? null, katexDisplayOverflowX: kd ? getComputedStyle(kd).overflowX : null,
      mdScrollW: md?.scrollWidth ?? null, mdClientW: md?.clientWidth ?? null, mdOverflowX: md ? getComputedStyle(md).overflowX : null, cardOverflow: cs.overflow, cardMinWidth: cs.minWidth, cardMaxWidth: cs.maxWidth,
      ui7: document.documentElement.classList.contains("ui-v7"), side: document.documentElement.classList.contains("side"), cluckOpen: window.stemCluckOpen?.() };
  });
  await snap(page, `${TAG}-5-long-hint-${tag}.png`);
  results[`5_long_hint_${tag}`] = { ...info, screenshot: `${TAG}-5-long-hint-${tag}.png` };
  if (page.errs.length) throw new Error("hint errors " + tag + ": " + page.errs.join(" | "));
  await ctx.close();
}

writeFileSync(METRICS, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
await browser.close();
srv.kill();
console.log("DONE", srvErr.slice(-200));
