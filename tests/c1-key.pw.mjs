// C1 KEY PLACEMENT smoke (submit key visual, TQ-4DFBCC): the MC key placement in all 3 layouts under ui-v7:
//   beside = single-choice text cell >= 15rem (1 col at 390 / 2 col at 1280) and math 1-col: idle = whole full-width tile, key hidden after the choices;
//            on pick the tile splits: .opt gives up 4.5rem (margin-right), right padding 5.5rem -> 1rem at once, key = 4rem x full tile height, 1rem radius,
//            --chip face, flush right; what MOVES is the joint (seam 0 -> .5rem, inner corners 0 -> 1rem, bento.css §split, frozen frames on drawn pixels);
//            pill arrow fades in c1-arrow-in .16s ease-out .06s; deselect = the same way back, .key-leaving 200ms then returns below.
//   tile   = math with 2+ tiles per row: wrapping flex row, key = last 4rem x 4.5rem flex item, tile face + arrow .45 before pick, --chip + arrow 1 after.
//   below  = pick-all and narrow text 2-col: unchanged 60px key in the .chk row after .choices.
// Checks group heights at 390 (PSY4_AA2 280, CTC_TAQ 328 two-line, CALC1_C1X 424 three-line), exact geometry/colours/radius/motion, 0px text/tile move on
// pick, check spinner + Next in the same slot, wrong retry re-arm, deselect reverse, reduced motion / borders / tap highlight, and (SHOTS=<dir>) frames.
// Also /state restore with empty local tries (beside finished/correct and out-of-tries): Next visible; unanswered beside still hidden.
// Own serve.py + throwaway bank; fixtures use the real choice texts (PSY4_AA2 / PSY4_CXC from BANK_PSY4, PHYS_5W9 / P4X_TBK math values, CTC_TAQ text).
//   node tests/c1-key.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : await freePort(), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "c1key-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const SHOTS = process.env.SHOTS || "";
const shot = async (p, name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name + ".png") }); };
const rgb = h => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const COL = { idle: rgb("#0d142a"), picked: rgb("#102542"), key: rgb("#283352"), right: rgb("#0c2c22"), wrong: rgb("#3e141e") };

/* ---- real fixtures (choice text from BANK_PSY4; math values from the named problems) ---- */
const PSY4_AA2 = {
  code: "PSY4_AA2", title: "Beliefs about groups", type: "mc", choice_style: "text", shuffle: false,
  body: [{ type: "text", md: "My uncle believes people from one town are all good with money." }],
  starter: "What is his belief called?", ask: "What do we call his belief about the group?",
  choices: [{ id: "a", md: "a stereotype" }, { id: "b", md: "prejudice" }, { id: "c", md: "discrimination" }, { id: "d", md: "ethnocentrism" }],
  correct: "a",
  wrong: [
    { choice: "b", error: "misread", hint: "QUACK. Does this choice describe a feeling or a belief?" },
    { choice: "c", error: "misread", hint: "QUACK. Does this choice describe treatment or a belief?" },
    { choice: "d", error: "misread", hint: "QUACK. Does the definition say anything about your own group?" },
  ],
  saccharine: { title: "Beliefs about groups", key: "Answer: a. A stereotype is a belief that a group has certain traits, and the uncle's claim about people from one town is that kind of belief." },
  twin: null,
};
const PSY4_CXC = {
  code: "PSY4_CXC", title: "A hurtful rumor", type: "mc", choice_style: "text", shuffle: false,
  body: [{ type: "text", md: "A girl spreads a false rumor about a rival to hurt her social standing. She wants the rival left out of the group." }],
  starter: "What kind of harm is this?", ask: "What kind of aggression is this?",
  choices: [{ id: "a", md: "physical aggression" }, { id: "b", md: "culture of honor" }, { id: "c", md: "inclusive fitness" }, { id: "d", md: "relational aggression" }],
  correct: "d",
  wrong: [
    { choice: "a", error: "misread", hint: "QUACK. Was the harm physical or social?" },
    { choice: "b", error: "misread", hint: "QUACK. Was a weapon involved?" },
    { choice: "c", error: "misread", hint: "QUACK. Is the rumor about helping relatives?" },
  ],
  saccharine: { title: "A hurtful rumor", key: "Answer: d. A false rumor meant to hurt social standing and cause exclusion is relational aggression." },
  twin: null,
};
const PHYS_5W9 = {
  code: "PHYS_5W9", title: "Practice Exam 2, Question 1: friction added, numbers", type: "mc", choice_style: "math", shuffle: false,
  body: [{ type: "text", md: "An object of mass $1.8\\ \\text{kg}$ slides down an incline of $28^\\circ$ and compresses a spring (k = 640 N/m). Find the initial separation $d$." }],
  choices: [{ id: "a", md: "$0.655\\ \\text{m}$" }, { id: "b", md: "$0.314\\ \\text{m}$" }, { id: "c", md: "$0.436\\ \\text{m}$" }, { id: "d", md: "$0.775\\ \\text{m}$" }, { id: "e", md: "$0.201\\ \\text{m}$" }],
  correct: "a",
  wrong: [{ choice: "b", error: "sign", hint: "QUACK. Friction opposes the motion." }, { choice: "c", error: "misread", hint: "QUACK. Did friction's work make it into the energy balance?" }],
  saccharine: { title: "Friction and spring", key: "Use energy with friction." },
};
const P4X_TBK = {
  code: "P4X_TBK", title: "Q7 · Two reservoirs: net entropy change", type: "mc", choice_style: "math", shuffle: false,
  body: [{ type: "text", md: "A hot reservoir at $4200\\ \\text{K}$ gives $6500\\ \\text{J}$ to a cold reservoir at $310\\ \\text{K}$. What is the net entropy change, in J/K?" }],
  choices: ["$21.0$", "$1.67$", "$19.4$", "$2.88$", "$-19.4$", "$13.2$", "$22.5$"].map((md, i) => ({ id: "abcdefg"[i], md })),
  correct: "c",
  wrong: [{ choice: "a", error: "incomplete", hint: "QUACK. You counted only the cold reservoir." }, { choice: "b", error: "misread", hint: "QUACK. Find each reservoir's entropy change separately." }],
  saccharine: { title: "Reservoir entropy", key: "Use dS = Q/T for each reservoir." },
};
const CTC_TAQ = {
  code: "CTC_TAQ", title: "CTC TAQ", type: "mc", choice_style: "text", shuffle: false,
  body: [{ type: "text", md: "Which statement best describes the concept?" }],
  choices: [{ id: "a", md: "a tendency to favor one's own group" }, { id: "b", md: "a negative attitude toward a group" }, { id: "c", md: "unequal treatment of a group in society" }, { id: "d", md: "judging another culture by one's own" }],
  correct: "a",
  wrong: [{ choice: "b", error: "misread", hint: "QUACK. Not b." }],
  saccharine: { title: "CTC TAQ", key: "Answer: a." },
};
/* four text choices tuned to wrap to exactly 3 lines at 390 (tile height 100px: 3*24 + 28 padding): group height 4*100 + 3*8 = 424px */
const CALC1_C1X = {
  code: "CALC1_C1X", title: "Three-line rows", type: "mc", choice_style: "text", shuffle: false,
  body: [{ type: "text", md: "Which row wraps to three lines?" }],
  choices: [
    { id: "a", md: "This answer is long enough to wrap onto exactly three lines on the phone tile today" },
    { id: "b", md: "This choice is deliberately long so it wraps onto exactly three lines in the phone tile today" },
    { id: "c", md: "This answer is long enough to wrap onto exactly three lines in the narrow phone tile" },
    { id: "d", md: "This choice is long enough that it wraps onto exactly three lines in the narrow phone tile today" },
  ],
  correct: "a", wrong: [{ choice: "b", error: "misread", hint: "QUACK. Not b." }],
  saccharine: { title: "Three-line rows", key: "Answer: a." },
};
const CALC1_PA4 = {
  code: "CALC1_PA4", title: "Pick all", type: "mc", pick: "all", shuffle: false,
  body: [{ type: "text", md: "Tick every even number." }],
  choices: [{ id: "a", md: "2" }, { id: "b", md: "3" }, { id: "c", md: "4" }, { id: "d", md: "5" }],
  correct: ["a", "c"], miss: "QUACK. miss", wrong: [{ choice: "b", error: "misread", hint: "QUACK. Not b." }],
  saccharine: { title: "Pick all", key: "Answer: a, c." },
};
writeFileSync(join(BANKS, "BANK_C1K.json"), JSON.stringify({ v: 20261022, problems: [PSY4_AA2, CTC_TAQ, PSY4_CXC, PHYS_5W9, P4X_TBK, CALC1_C1X, CALC1_PA4] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); console.log("ok  ", name, `[${((Date.now() - t) / 1e3).toFixed(1)}s]`); }
  catch (e) { fails++; console.log("FAIL", name, `[${((Date.now() - t) / 1e3).toFixed(1)}s]`, "\n     ", String(e.message).slice(0, 1400)); }
}
const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });

const init = () => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-ui", "v7");
  for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } };
async function open(code, w, h, { reduced = false, state = null, dsf = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, serviceWorkers: "block", hasTouch: w < 500, isMobile: w < 500, ...(reduced ? { reducedMotion: "reduce" } : { reducedMotion: "no-preference" }) });
  await ctx.addInitScript(init);
  const page = await ctx.newPage();
  if (state) await page.route("**/state/**", route => {
    const u = new URL(route.request().url());
    return u.pathname.endsWith("/" + code) ? route.fulfill({ contentType: "application/json", body: JSON.stringify(state) }) : route.continue();
  });
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7#BANK_C1K`);
  await page.waitForFunction(() => /^[A-Z0-9_]+$/.test(document.querySelector("#pcode")?.textContent || "") && !!document.querySelector("#q .choices"), null, { timeout: 10000 });
  if (code) {
    const cur = await page.evaluate(() => document.querySelector("#pcode")?.textContent || "");
    if (cur !== code) await page.evaluate(c => { location.hash = c; }, code);
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, code, { timeout: 8000 });
  }
  await page.waitForSelector("#qnav:not([hidden])", { timeout: 10000 });
  await page.evaluate(() => window.document.fonts?.ready || true);
  await page.waitForFunction(() => !!document.querySelector("#q .choices")?.dataset.bento && !!document.querySelector("#q #mcGo") && !document.querySelector("#splash"), null, { timeout: 10000 });
  // the tile key's disabled arrow eases to .45 over .2s when its slot styles land: wait for the resting value, never a mid-transition sample
  await page.waitForFunction(() => { const g = document.querySelector("#q .choices"), k = document.querySelector("#q #mcGo"), a = k?.querySelector(".ib1-go"); if (!g || !k) return false; if (g.dataset.key === "tile") return !!a && Math.abs(parseFloat(getComputedStyle(a).opacity) - .45) < .02 && getComputedStyle(k).backgroundColor === "rgb(13, 20, 42)"; return true; }, null, { timeout: 2000 });
  // layout / placeKey second pass: the key and the answers hold the same place for 6 frames in a row
  await page.waitForFunction(() => new Promise(done => { let last = "", n = 0, left = 90; const f = () => {
    const now = [document.querySelector("#q .choices"), document.querySelector("#q #mcGo")].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }).join();
    n = now === last ? n + 1 : 0; last = now; if (n >= 6) done(true); else if (--left <= 0) done(false); else requestAnimationFrame(f); }; f(); }), null, { timeout: 5000 });
  return { ctx, page };
}
/* one snapshot of the key/tile geometry + computed styles */
const state = page => page.evaluate(() => {
  const q = document.querySelector("#q"), g = q.querySelector(".choices"), chk = q.querySelector(".chk.key-slot"), mc = q.querySelector("#mcGo"), arrow = mc?.querySelector(".ib1-go");
  const rr = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const cs = e => e ? getComputedStyle(e) : null;
  const opt = g?.querySelector(".opt"), ochk = g?.querySelector(".ch.key-host"), oc = cs(opt), kc = cs(mc), sc = cs(chk), ac = cs(arrow);
  const split = s => s ? s.split(",").map(x => x.trim()) : [];
  return {
    pcode: document.querySelector("#pcode")?.textContent || "", root: parseFloat(getComputedStyle(document.documentElement).fontSize),
    key: g?.dataset.key || null, cols: g?.dataset.cols || null, rows: g?.dataset.rows || null, cs: g?.dataset.cs || null,
    g: rr(g), host: ochk?.dataset.id || null, hostCls: ochk?.className || null, hostKeyInside: !!(ochk && chk && ochk.contains(chk)),
    chk: { r: rr(chk), disp: sc?.display || null, pos: sc?.position || null, cls: chk?.className || null, parent: chk ? (chk.parentElement === q ? "#q" : chk.parentElement === g ? ".choices" : chk.parentElement.classList.contains("ch") ? ".ch:" + chk.parentElement.dataset.id : chk.parentElement.tagName) : null,
      transition: sc?.transition || null, transDur: sc?.transitionDuration || null, transProp: sc?.transitionProperty || null, opacity: sc ? +sc.opacity : null,
      afterChoices: !!(g && g.nextElementSibling === chk), inChoices: !!(g && g.contains(chk)), lastChoiceChild: !!(g && g.lastElementChild === chk) },
    m: { exists: !!mc, classes: mc ? [...mc.classList] : [], sendCount: q.querySelectorAll(".send").length, sendFinds: !!mc && [...q.querySelectorAll(".send")].includes(mc), parentChk: !!mc?.closest(".chk.key-slot"), r: rr(mc), cls: mc?.className || null, hidden: mc?.hidden, disabled: mc?.disabled,
      bg: kc?.backgroundColor, rad: kc ? parseFloat(kc.borderTopLeftRadius) : null, op: kc ? +kc.opacity : null, border: kc?.borderTopWidth, borderR: kc?.borderRightWidth, borderB: kc?.borderBottomWidth, borderL: kc?.borderLeftWidth,
      shadow: kc?.boxShadow, tap: kc?.webkitTapHighlightColor, anim: kc?.animationName, animDur: kc?.animationDuration, animDelay: kc?.animationDelay, animTiming: kc?.animationTimingFunction },
    arrow: arrow ? { op: +ac.opacity, bg: ac.backgroundColor, anim: ac.animationName, animDur: ac.animationDuration, animDelay: ac.animationDelay, animTiming: ac.animationTimingFunction, transProp: ac.transitionProperty, transDur: ac.transitionDuration, transTiming: ac.transitionTimingFunction, w: rr(arrow).w, h: rr(arrow).h } : null,
    opt: opt ? { r: rr(opt), bg: oc.backgroundColor, rad: parseFloat(oc.borderTopLeftRadius), border: [oc.borderTopWidth, oc.borderRightWidth, oc.borderBottomWidth, oc.borderLeftWidth].join(" "), tap: oc.webkitTapHighlightColor,
      padL: parseFloat(oc.paddingLeft), padR: parseFloat(oc.paddingRight), marR: parseFloat(oc.marginRight), trans: oc.transition, transProp: oc.transitionProperty, transDur: oc.transitionDuration, transTiming: oc.transitionTimingFunction, transRaw: oc.transition } : null,
    chs: [...q.querySelectorAll("#q .ch")].map(c => { const o = c.querySelector(".opt"), t = c.querySelector(".txt"), cr = rr(c), or = rr(o), tr = rr(t), st = getComputedStyle(t), ocs = getComputedStyle(o), z = parseFloat(st.lineHeight);
      return { id: c.dataset.id, cls: c.className, ch: cr, opt: or, txt: tr, optBg: ocs.backgroundColor, optBorder: [ocs.borderTopWidth, ocs.borderRightWidth, ocs.borderBottomWidth, ocs.borderLeftWidth].join(" "), optRad: parseFloat(ocs.borderTopLeftRadius), lines: z ? Math.round(tr.h / z) : 0, lh: z, fs: st.fontSize, txtW: tr.w }; }),
    sendClasses: mc ? ["btn", "btn-go", "send"].every(k => mc.classList.contains(k)) : false,
  };
});
const assertSend = (s, where) => {
  assert.ok(s.m.exists && s.sendClasses && s.m.sendFinds && s.m.sendCount === 1, `${where}: #mcGo keeps .btn.btn-go.send and #q .send finds it (count ${s.m.sendCount}): ${JSON.stringify(s.m.classes)}`);
  assert.ok(s.m.parentChk, `${where}: #mcGo stays inside .chk.key-slot`);
};
/* all .ch cells and their .txt boxes in document coordinates (scroll-safe), rounded to 0.01px */
const docRects = page => page.evaluate(() => [...document.querySelectorAll("#q .ch")].flatMap(c => {
  const p = (kind, e) => { const r = e.getBoundingClientRect(); return [`${kind}:${c.dataset.id}`, [r.left + scrollX, r.top + scrollY, r.width, r.height].map(v => Math.round(v * 100) / 100)]; };
  return [p("ch", c), p("txt", c.querySelector(".txt"))];
}));
const closeEnough = (a, b, tol) => Math.abs(a - b) <= tol;
/* KEYFIX (Tony Dec 22: "must match mock to the pixel", MOCK-KEY-LIVE.html): letters, resting tiles, arrow line and corners, as drawn. picked = the picked id or null */
const drawn = page => page.evaluate(() => {
  const css = (e, k) => getComputedStyle(e)[k], q = document.querySelector("#q"), key = q.querySelector("#mcGo"), opts = [...q.querySelectorAll(".ch > .opt")];
  const cs = e => CSS.supports("corner-shape: superellipse(2)") ? css(e, "cornerTopLeftShape") || css(e, "cornerShape") : "superellipse(1)";   // no corner-shape in the browser = a plain round corner
  return { letters: Object.fromEntries(opts.map(o => [o.dataset.id, css(o.querySelector(".badge"), "color")])),
    shadows: [...new Set([...opts, key].map(e => css(e, "boxShadow")))], line: [...new Set([...key.querySelectorAll(".ib1-go path")].map(e => css(e, "strokeWidth")))],
    corners: [...new Set([...opts, key].map(cs))].map(c => c === "round" ? "superellipse(1)" : c),
    arrow: (() => { const a = key.querySelector(".ib1-go"); return a ? [parseFloat(css(a, "width")), parseFloat(css(a, "height"))] : null; })(), root: parseFloat(css(document.documentElement, "fontSize")) };
});
async function assertMockLook(page, where, picked) {
  const ids = Object.keys((await drawn(page)).letters);
  const want = { letters: Object.fromEntries(ids.map(id => [id, id === picked ? "rgb(122, 184, 255)" : "rgb(100, 114, 154)"])), shadows: ["none"], line: ["2px"], corners: ["superellipse(1)"] };
  let got; for (const end = Date.now() + 3000; ;) {
    got = await drawn(page);
    const lookOk = JSON.stringify({ letters: got.letters, shadows: got.shadows, line: got.line, corners: got.corners }) === JSON.stringify(want);
    const sizeOk = !!got.arrow && got.arrow.every(v => Math.abs(v - 1.5 * got.root) <= .15);
    if ((lookOk && sizeOk) || Date.now() > end) break;
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
  }   // the colours fade for .2s
  assert.deepEqual({ letters: got.letters, shadows: got.shadows, line: got.line, corners: got.corners }, want, `${where}: letters, shadow, arrow line and corners as in the mock`);
  assert.ok(!!got.arrow && got.arrow.every(v => Math.abs(v - 1.5 * got.root) <= .15), `${where}: key arrow drawing 1.5rem = ${(1.5 * got.root).toFixed(2)}px, got ${JSON.stringify(got.arrow)}`);
}
/* a pick must not move any tile or text box in document space; the picked .opt grows/shrinks only its right part */
async function assertZeroMove(page, id) {
  await page.locator(`#q .opt[data-id="${id}"]`).scrollIntoViewIfNeeded();
  const before = await docRects(page);
  const optBefore = await page.evaluate(id => { const o = document.querySelector(`#q .opt[data-id="${id}"]`); const r = o.getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, h: r.height }; }, id);
  await page.click(`#q .opt[data-id="${id}"]`);
  await page.waitForFunction(id => { const c = document.querySelector("#q .ch.key-host"), o = c?.querySelector(".opt"), k = document.querySelector("#q #mcGo"), z = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return !!c && c.dataset.id === id && !!k && c.contains(k) && Math.abs(o.getBoundingClientRect().width - (c.getBoundingClientRect().width - 4.5 * z)) < .6 && Math.abs(parseFloat(getComputedStyle(o).paddingRight) - z) < .6; }, id, { timeout: 4000 });
  await page.waitForFunction(id => getComputedStyle(document.querySelector(`#q .opt[data-id="${id}"]`)).backgroundColor === "rgb(16, 37, 66)", id, { timeout: 3000 });
  const after = await docRects(page);
  assert.equal(after.length, before.length, "same .ch/.txt boxes before and after pick");
  let maxMove = 0;
  for (let i = 0; i < before.length; i++) {
    assert.equal(after[i][0], before[i][0]);
    for (let j = 0; j < 4; j++) { const d = after[i][1][j] - before[i][1][j]; maxMove = Math.max(maxMove, Math.abs(d)); assert.ok(Math.abs(d) < 0.005 || Math.abs(d) <= 0.05, `0px move on tap: ${before[i][0]} changed ${before[i][1]} -> ${after[i][1]}`); }
  }
  assert.ok(maxMove <= 0.05, `0px move on tap (max subpixel delta ${maxMove})`);
  const optAfter = await page.evaluate(id => { const o = document.querySelector(`#q .opt[data-id="${id}"]`); const r = o.getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, h: r.height }; }, id);
  assert.ok(closeEnough(optAfter.l, optBefore.l, .01) && closeEnough(optAfter.t, optBefore.t, .01) && closeEnough(optAfter.h, optBefore.h, .01), "picked .opt left/top/height unchanged: " + JSON.stringify({ optBefore, optAfter }));
  return { before, after };
}

/* ---- SPLIT (TQ-640017, MOCK-KEY-LIVE.html @f54a16325c): the text tile parts at a fixed joint. Frozen frames (Web Animations API), measured on the DRAWN pixels, so no rule name is trusted. ---- */
/* do `act` and hold every animation it starts at 0 ms; app.js placeKey's 200 ms "key goes back" timer is held too */
const freeze = (page, id) => page.evaluate(async id => {
  const st = window.__st ||= window.setTimeout; window.__held ||= [];
  window.setTimeout = (f, ms, ...a) => ms === 200 ? (window.__held.push(f), 0) : st(f, ms, ...a);
  const g = document.querySelector("#q"), grab = () => { const l = g.getAnimations({ subtree: true }).filter(a => a.playState === "running" || a.playState === "paused"); l.forEach(a => a.pause()); return l; };
  const old = new Map((window.__anims || []).map(a => [a, a.currentTime]));   // a tap into a frozen split: what still runs from before goes on from where it is
  document.querySelector(`#q .opt[data-id="${id}"]`).click(); g.offsetWidth; const first = grab();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__anims = [...new Set([...first, ...grab()])].filter(a => {   // a script-paused keyframe animation outlives its rule in Chrome: end the ones the styles no longer name, as the running clock does
    const gone = a.animationName && !getComputedStyle(a.effect.target, a.effect.pseudoElement).animationName.split(", ").includes(a.animationName);
    if (gone) a.cancel(); return !gone && a.playState !== "idle"; });
  window.__base = new Map(window.__anims.map(a => [a, old.get(a) || 0])); window.__anims.forEach(a => { a.currentTime = window.__base.get(a); });
}, id);
const frameAt = (page, t) => page.evaluate(t => { window.__anims.forEach(a => { if (a.playState !== "idle") a.currentTime = window.__base.get(a) + t; }); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
/* end what is frozen: transitions jump to their end; a keyframe animation is cancelled (each one here ends on the plain style) */
const thaw = page => page.evaluate(() => { window.__anims.filter(a => a.playState !== "idle").forEach(a => { if (a.animationName) a.cancel(); else a.finish(); }); window.__anims = []; window.setTimeout = window.__st; window.__held.splice(0).forEach(f => f()); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
/* the drawn tile `id`: joint seam (px), corner radius of the four inner corners (px, from the missing corner area), and how uneven each half's face is (an overlap of tile and key = uneven) */
async function drawnSplit(page, id, dsf) {
  const box = await page.evaluate(id => { const r = document.querySelector(`#q .ch[data-id="${id}"]`).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, z: parseFloat(getComputedStyle(document.documentElement).fontSize) }; }, id);
  const clip = { x: Math.floor(box.x) - 4, y: Math.floor(box.y) - 3, width: Math.ceil(box.w) + 8, height: Math.ceil(box.h) + 6 };
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async ({ png, box, clip, dsf }) => {
    const im = new Image(); im.src = "data:image/png;base64," + png; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x2 = c.getContext("2d", { willReadFrequently: true }); x2.drawImage(im, 0, 0);
    const D = x2.getImageData(0, 0, c.width, c.height).data, px = (x, y) => { const i = 4 * (y * c.width + x); return [D[i], D[i + 1], D[i + 2]]; };
    const L = (box.x - clip.x) * dsf, T = (box.y - clip.y) * dsf, W = box.w * dsf, H = box.h * dsf, z = box.z * dsf, R = L + W, y0 = Math.round(T + H * .74) /* under the verdict mark and the arrow */, X = v => Math.round(v);
    const bg = px(1, y0), tile = px(X(R - 5 * z), y0), key = px(X(R - .75 * z), y0), joint = X(R - 4 * z);
    const cov = (p, face) => { const n = p.reduce((a, v, i) => a + (v - bg[i]) * (face[i] - bg[i]), 0), d = face.reduce((a, v, i) => a + (v - bg[i]) ** 2, 0); return Math.max(0, Math.min(1, n / d)); };
    let seam = 0, l = joint, r = joint;
    for (let x = X(R - 4.75 * z); x < X(R - 3.5 * z); x++) { const m = 1 - Math.max(cov(px(x, y0), tile), cov(px(x, y0), key)); seam += m; if (m > .5) { l = Math.min(l, x); r = Math.max(r, x + 1); } }
    /* missing pixels of a corner, counted from the DRAWN top / bottom line (a cell can end on half a pixel); a straight column's own part is taken off */
    const line = (x, face, bottom) => { let y = bottom ? c.height - 1 : 0; while (y >= 0 && y < c.height && cov(px(x, y), face) < .5) y += bottom ? -1 : 1; return y; };
    const area = (x0, x1, face, bottom) => { const s = face === tile ? x0 - 2 : x1 + 2, e = line(s, face, bottom), gone = x => { let a = 0; for (let y = 0; y < X(1.1 * z); y++) a += 1 - cov(px(x, bottom ? e - y : e + y), face); return a; }, flat = gone(s);
      let a = 0; for (let x = x0; x < x1; x++) a += gone(x) - flat; return a; };
    const rad = a => Math.sqrt(Math.max(0, a) / (1 - Math.PI / 4)) / dsf, q = X(1.1 * z);
    const far = (a, b, face) => { let m = 0; for (let x = a; x < b; x++) m = Math.max(m, ...px(x, y0).map((v, i) => Math.abs(v - face[i]))); return m; };
    let sum = 0; for (let i = 0; i < D.length; i += 4) sum += D[i] + D[i + 1] + D[i + 2];
    return { seam: seam / dsf, corners: [rad(area(l - q, l, tile)), rad(area(l - q, l, tile, true)), rad(area(r, r + q, key)), rad(area(r, r + q, key, true))].map(v => +v.toFixed(2)),
      uneven: Math.max(far(X(R - 5.4 * z), l - 2, tile), far(r + 2, X(R) - 2, key)), tile, key, bright: sum / (D.length / 4), z: box.z };
  }, { png, box, clip, dsf });
}
const T5 = [0, 50, 100, 150, 200];
/* nothing finite runs and the answers' picture is the same twice */
async function still(page) {
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => !document.querySelector("#q").getAnimations({ subtree: true }).some(a => a.playState === "running" && a.effect.getTiming().iterations !== Infinity), null, { timeout: 5000 });
  await page.evaluate(() => document.querySelector("#q").getAnimations({ subtree: true }).forEach(a => { if (/^(g-next-fade|c1-arrow-in)$/.test(a.animationName) && a.playState === "finished") a.cancel(); }));   // the same end state however it got there
  const shotNow = () => page.locator("#q .choices").screenshot(); let a = await shotNow(), b = await shotNow();
  for (let n = 0; n < 40 && !a.equals(b); n++) { a = b; b = await shotNow(); }
  return b;
}
/* draw the answers anew, nothing restarts: Chrome keeps the red cross as first drawn, and one stroke of it has two smoothings (25 of 255 apart; same styles, and 0 apart drawn anew) */
const repaint = page => page.evaluate(() => new Promise(done => { const g = document.querySelector("#q .choices"), two = f => requestAnimationFrame(() => requestAnimationFrame(f)); g.style.visibility = "hidden"; two(() => { g.style.visibility = ""; two(done); }); }));
const inkOf = (page, id) => page.evaluate(id => ({ letter: getComputedStyle(document.querySelector(`#q .opt[data-id="${id}"] .badge`)).color.match(/[\d.]+/g).map(Number) }), id);

/* the tile under a REAL mouse (1280) / a tap (390, :hover sticks): what is painted of face and strips at one moment */
async function paint(page, id) {
  const box = await page.locator(`#q .ch[data-id="${id}"]`).boundingBox();
  const s = await page.evaluate(id => { const c = document.querySelector(`#q .ch[data-id="${id}"]`), o = c.querySelector(".opt"), r = c.getBoundingClientRect(), j = getComputedStyle(o, "::before"), h = getComputedStyle(c, "::before");
    return { opt: getComputedStyle(o).backgroundColor, joint: j.content === "none" ? null : j.backgroundColor, half: h.content === "none" ? null : h.backgroundColor, host: c.classList.contains("key-host"), hover: o.matches(":hover"), w: r.width, ow: o.getBoundingClientRect().width, h: r.height }; }, id);
  const png = (await page.screenshot({ clip: box })).toString("base64");
  s.px = await page.evaluate(async ({ png, s }) => { const im = new Image(); im.src = "data:image/png;base64," + png; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0);
    const k = im.width / s.w; return [6, s.ow - 8, s.w - 8].map(x => [...g.getImageData(Math.round(x * k), Math.round(s.h * .8 * k), 1, 1).data].slice(0, 3)); }, { png, s });   // face, the face's right end, the tile's right end
  return s;
}
/* one colour: the face, its joint strip (.opt::before) and, unless the key is there, the other half (.ch::before + the drawn right end) */
function oneColour(s, at, bad, closed = true) {   // closed: false while the right half still eases from the key's colour
  const far = (a, b) => a.some((v, i) => Math.abs(v - b[i]) > 2), no = m => bad.push(`${at}: ${m}`);
  if (s.joint && s.joint !== s.opt) no(`face ${s.opt}, strip ${s.joint}`);
  if (far(s.px[0], s.px[1])) no(`drawn face ${s.px[0]}, its right end ${s.px[1]}`);
  if (closed && !s.host && s.half && s.half !== s.opt) no(`face ${s.opt}, right half ${s.half}`);
  if (closed && !s.host && far(s.px[0], s.px[2])) no(`drawn face ${s.px[0]}, tile's right end ${s.px[2]}`);
}
/* two frames on: nothing finite moves in the question (the 10 s drain aside) and no key is on its way back */
const quiet = async page => { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForFunction(() => !document.querySelector("#q .key-leaving") && !document.querySelector("#q").getAnimations({ subtree: true }).some(a => a.playState === "running" && a.animationName !== "drain" && a.effect.getTiming().iterations !== Infinity), null, { timeout: 5000 }); };
/* a real click / tap on tile `id`, every animation it starts held at 0 ms (and app.js 200 ms "key goes back" timer) */
async function realFreeze(page, id, touch) {
  await page.locator(`#q .opt[data-id="${id}"]`).evaluate(e => e.scrollIntoView({ block: "center" }));   // clear of the floating bar, or the tap's :hover lands on it
  const b = await page.locator(`#q .opt[data-id="${id}"]`).boundingBox(), x = b.x + Math.min(60, b.width / 3), y = b.y + b.height / 2;
  // on a phone too: a real tap leaves :hover on the tile, but Chromium's touch emulation drops it at the next layout change (a made-up mouse move at 0,0),
  // so the emulator's pointer is parked where the finger lands
  await page.mouse.move(x, y); await quiet(page);
  await page.evaluate(() => { const st = window.__st ||= window.setTimeout; window.__held ||= [];
    window.setTimeout = (f, ms, ...a) => ms === 200 ? (window.__held.push(f), 0) : st(f, ms, ...a);
    addEventListener("click", () => { document.body.offsetWidth; window.__anims = document.getAnimations().filter(a => a.playState === "running"); window.__anims.forEach(a => a.pause()); }, { once: true }); });
  if (touch) await page.touchscreen.tap(x, y); else { await page.mouse.down(); await page.mouse.up(); }
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.evaluate(() => { const more = document.getAnimations().filter(a => a.playState === "running"); more.forEach(a => a.pause());
    window.__anims = [...new Set([...window.__anims, ...more])].filter(a => { const gone = a.animationName && !getComputedStyle(a.effect.target, a.effect.pseudoElement).animationName.split(", ").includes(a.animationName); if (gone) a.cancel(); return !gone && a.playState !== "idle"; });
    window.__base = new Map(window.__anims.map(a => [a, 0])); window.__anims.forEach(a => { a.currentTime = 0; }); });
}

try {
  await step("390/1280 group heights + layouts: PSY4_AA2 280 beside (1/2 col), CTC_TAQ 328 beside, CALC1_C1X 424 (3-line) beside, key classes/send", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h);
      const s = await state(page);
      assertSend(s, `${w} PSY4_AA2 beside`);
      assert.equal(s.key, "beside", `${w} PSY4_AA2 key beside`);
      assert.equal(s.cols, w === 390 ? "1" : "2", `${w} PSY4_AA2 cols`);
      if (w === 390) assert.ok(closeEnough(s.g.h, 280, .5), `PSY4_AA2 group height at 390: ${s.g.h} != 280`);
      assert.ok(s.chs.every(c => closeEnough(c.opt.w, c.ch.w, .5)), `beside idle whole tile full width: ${JSON.stringify(s.chs.map(c => [c.id, c.ch.w, c.opt.w]))}`);
      assert.ok(s.chk.disp === "none" || s.chk.r.w === 0, `beside idle key hidden before pick: ${JSON.stringify(s.chk)}`);
      assert.equal(s.host, null, "no key-host before pick");
      assert.ok(s.chs.every(c => c.optBg === COL.idle), `idle tile bg ${COL.idle}: ${s.chs.map(c => c.optBg)}`);
      assert.ok(s.chs.every(c => c.optBorder === "0px 0px 0px 0px"), "tile border 0");
      assert.equal(s.opt.tap, "rgba(0, 0, 0, 0)", "tile tap highlight transparent");
      await ctx.close();

      const ct = await open("CTC_TAQ", w, h); const st = await state(ct.page);
      assertSend(st, `${w} CTC_TAQ beside`);
      assert.equal(st.key, "beside", `${w} CTC_TAQ key beside`);
      if (w === 390) {
        assert.ok(closeEnough(st.g.h, 328, .5), `CTC_TAQ group height at 390: ${st.g.h} != 328`);
        assert.ok(st.chs.every(c => c.lines === 2), `CTC_TAQ synthetic 2-line choices: ${JSON.stringify(st.chs.map(c => [c.id, c.lines, c.ch.h]))}`);
      }
      await ct.ctx.close();

      const cl = await open("CALC1_C1X", w, h); const sl = await state(cl.page);
      assertSend(sl, `${w} CALC1_C1X beside`);
      assert.equal(sl.key, "beside", `${w} CALC1_C1X key beside`);
      if (w === 390) {
        assert.ok(sl.chs.every(c => c.lines === 3), `CALC1_C1X must wrap 3 lines at 390: ${JSON.stringify(sl.chs.map(c => [c.id, c.lines, c.ch.h]))}`);
        assert.ok(closeEnough(sl.g.h, 424, .5), `3-line 4-choice group height at 390: ${sl.g.h} != 424`);
      }
      await cl.ctx.close();
    }
  });

  await step("beside key: whole-tile -> split geometry, colours, 1rem radius, 4rem key, .5rem seam, 0.2s ease-out, arrow .16s/.06s, 0px move (390+1280)", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h);
      const idle = await state(page), z = idle.root;
      assert.equal(idle.key, "beside"); assertSend(idle, `${w} PSY4_AA2 idle`);
      assert.ok(idle.chk.disp === "none" || idle.chk.r.w === 0, "whole-tile before pick: idle key hidden");
      assert.ok(idle.chs.every(c => closeEnough(c.opt.w, c.ch.w, .5) && closeEnough(c.ch.h, c.opt.h, .5)), "whole-tile before pick: every option is the full tile");
      assert.ok(idle.chs.every(c => c.optBg === COL.idle), `tile rgb(13,20,42): ${idle.chs.map(c => c.optBg)}`);
      assert.ok(closeEnough(idle.opt.rad, 1 * z, .5), `before pick tile radius 1rem (${idle.opt.rad} vs ${z})`);
      assert.equal(idle.opt.bg, COL.idle, `idle tile rgb(13,20,42): ${idle.opt.bg}`);
      const how = (o, p) => { const k = o.transProp.split(",").findIndex(x => x.trim() === p), n = (v, d) => { const l = v.split(/,(?![^(]*\))/); return k < 0 ? d : l[k % l.length].trim(); }; return [n(o.transDur, null), n(o.transTiming, null)]; };
      const half = () => page.evaluate(() => { const c = document.querySelector('#q .ch[data-id="a"]'), f = (e, w) => { const x = getComputedStyle(e, w); return { transProp: x.transitionProperty, transDur: x.transitionDuration, transTiming: x.transitionTimingFunction, delay: x.transitionDelay }; }; return { key: f(c, "::before"), tile: f(c.querySelector(".opt"), "::before") }; });
      const assertJoint = async when => { const j = await half();
        for (const [n, p] of [["key", "border-radius"], ["key", "background-color"], ["tile", "clip-path"], ["tile", "background-color"]]) { const q = p === "border-radius" && !j[n].transProp.includes(p) ? "border-top-left-radius" : p; assert.deepEqual(how(j[n], q), ["0.2s", "ease-out"], `${w} ${when}: the ${n} half's ${p} moves .2s ease-out: ${JSON.stringify(j[n])}`); } };
      await assertJoint("idle");
      assert.deepEqual([how(idle.opt, "margin-right")[0], how(idle.opt, "padding-right")[0]], ["0s", "0s"], "the tile's box never slides: " + idle.opt.trans);
      assert.equal(idle.opt.border, "0px 0px 0px 0px"); assert.equal(idle.opt.tap, "rgba(0, 0, 0, 0)");
      assert.equal(idle.m.border + " " + idle.m.borderR + " " + idle.m.borderB + " " + idle.m.borderL, "0px 0px 0px 0px", "key border 0");
      assert.equal(idle.m.tap, "rgba(0, 0, 0, 0)", "key tap highlight transparent");
      await assertMockLook(page, `${w} PSY4_AA2 idle`, null);
      await assertZeroMove(page, "a");
      const s = await state(page), zz = s.root;
      assert.equal(s.host, "a"); assert.equal(s.hostCls, "ch key-host"); assert.ok(s.hostKeyInside && s.chk.parent === ".ch:a" && s.chk.pos === "absolute", "key moved into picked host: " + JSON.stringify(s.chk));
      assertSend(s, `${w} PSY4_AA2 picked`);
      const host = s.chs.find(c => c.id === "a"), opt = host.opt, tile = host.ch, kr = s.m.r;
      assert.ok(closeEnough(host.opt.w, tile.w - 4.5 * zz, .6), `opt gives up 4.5rem: ${tile.w - host.opt.w} vs ${4.5 * zz}`);
      assert.ok(closeEnough(tile.w - opt.w, 4.5 * zz, .6), `split: tile - opt = 4.5rem (${tile.w - opt.w} vs ${4.5 * zz})`);
      assert.ok(closeEnough(kr.l - opt.r, .5 * zz, .6), `seam .5rem (${kr.l - opt.r} vs ${.5 * zz})`);
      assert.ok(closeEnough(tile.r - kr.r, 0, .6), `key flush right (${tile.r - kr.r})`);
      assert.ok(closeEnough(kr.w, 4 * zz, .6) && closeEnough(kr.h, tile.h, .6) && closeEnough(kr.t, tile.t, .6) && closeEnough(kr.b, tile.b, .6), `key 4rem wide, full tile height: ${JSON.stringify({ kr, tile })}`);
      assert.ok(closeEnough(s.opt.padR, 1 * zz, .6) && closeEnough(s.opt.marR, 4.5 * zz, .6), `padding-right 1rem, margin-right 4.5rem: ${JSON.stringify({ padR: s.opt.padR, marR: s.opt.marR, zz })}`);
      assert.equal(host.optBg, COL.picked, "picked tile rgb(16,37,66)");
      assert.equal(s.m.bg, COL.key, "key face rgb(40,51,82)");
      assert.ok(closeEnough(s.m.rad, 1 * zz, .5) && closeEnough(s.opt.rad, 1 * zz, .5), `picked radius 1rem (${s.m.rad} / ${s.opt.rad} vs ${zz})`);
      assert.equal(s.m.border + " " + s.m.borderR + " " + s.m.borderB + " " + s.m.borderL, "0px 0px 0px 0px", "key border 0");
      assert.ok(s.opt.border === "0px 0px 0px 0px", "picked tile border 0");
      assert.equal(s.arrow.anim, "c1-arrow-in", "arrow c1-arrow-in animation: " + JSON.stringify(s.arrow));
      assert.ok(s.arrow.animDur === ".16s" || s.arrow.animDur === "0.16s", "arrow .16s: " + s.arrow.animDur);
      assert.ok(s.arrow.animTiming === "ease-out" || s.arrow.animTiming === "cubic-bezier(0, 0, 0.58, 1)", "arrow ease-out: " + s.arrow.animTiming);
      assert.ok(s.arrow.animDelay === ".06s" || s.arrow.animDelay === "0.06s", "arrow .06s delay: " + s.arrow.animDelay);
      assert.equal(s.m.anim, "g-next-fade", "key face keeps existing g-next-fade: " + s.m.anim);
      for (const p of ["background-color", "color"]) assert.deepEqual(how(s.opt, p), ["0.2s", "ease-out"], `computed .2s ease-out on ${p}: ${s.opt.trans}`);
      assert.deepEqual([how(s.opt, "margin-right")[0], how(s.opt, "padding-right")[0]], ["0s", "0s"], "picked: the tile's box never slides: " + s.opt.trans);
      await assertJoint("picked");
      await assertMockLook(page, `${w} PSY4_AA2 picked`, "a");
      assert.deepEqual(page.errs, []);
      await ctx.close();
    }
  });

  await step("math tile key PHYS_5W9 / P4X_TBK: last flex item, 4rem x 4.5rem, radius 1rem, tile face + arrow .45 before / --chip + arrow 1 after (390+1280)", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) for (const [code, rows] of [["PHYS_5W9", "3+2"], ["P4X_TBK", "3+2+2"]]) {
      const { ctx, page } = await open(code, w, h), z = (await state(page)).root;
      const s0 = await state(page);
      assertSend(s0, `${w} ${code} tile`); assert.equal(s0.key, "tile", `${w} ${code} data-key tile`); assert.equal(s0.cs, "math"); assert.equal(s0.rows, rows, `${w} ${code} rows ${rows}`);
      const slot = s0.chk, m = s0.m, z0 = s0.root;
      assert.ok(slot.inChoices && slot.lastChoiceChild && slot.parent === ".choices", `${w} ${code}: .chk.key-slot is the last flex item of .choices (${JSON.stringify(slot)})`);
      assert.ok(closeEnough(m.r.w, 4 * z0, .5) && closeEnough(m.r.h, 4.5 * z0, .5), `${w} ${code}: key 4rem x 4.5rem (${m.r.w} x ${m.r.h}, root ${z0})`);
      assert.ok(closeEnough(s0.opt.rad, 1 * z0, .5), `${w} ${code}: radius 1rem`);
      assert.ok(closeEnough(m.r.r, s0.g.r, .6), `${w} ${code}: key flush with choices right edge`);
      assert.equal(m.bg, COL.idle, `${w} ${code}: before a pick the key wears the tile face rgb(13,20,42)`);
      assert.equal(m.op, 1, `${w} ${code}: key face full opacity before pick (not the disabled .35)`);
      assert.ok(m.disabled === true, `${w} ${code}: key inert before pick`);
      assert.ok(s0.arrow && closeEnough(s0.arrow.op, .45, .02), `${w} ${code}: arrow .45 before pick (${s0.arrow?.op})`);
      assert.ok(closeEnough(m.rad, z0, .5), `${w} ${code}: key radius 1rem`);
      assert.equal(s0.opt.border, "0px 0px 0px 0px"); assert.equal(m.border, "0px");
      await assertMockLook(page, `${w} ${code} idle`, null);
      const last = s0.chs[s0.chs.length - 1];
      assert.ok(closeEnough(last.ch.t, m.r.t, 1.5) && closeEnough(last.ch.b, m.r.b, 1.5), `${w} ${code}: key shares the last row's top/bottom with the last tile`);
      const rowTops = [...new Set(s0.chs.map(c => Math.round(c.ch.t)))].sort((a, b) => a - b), lastRowTop = rowTops[rowTops.length - 1];
      const lastRow = s0.chs.filter(c => Math.abs(c.ch.t - lastRowTop) < 2).sort((a, b) => a.ch.l - b.ch.l);
      assert.ok(closeEnough(lastRow[lastRow.length - 1].ch.r + .5 * z0, m.r.l, 1), `${w} ${code}: .5rem gap from the last tile to the key (${lastRow[lastRow.length - 1].ch.r} + ${.5 * z0} vs ${m.r.l})`);
      await shot(page, `c1-${w}-${code}-idle`);
      await page.click(`#q .opt[data-id="${lastRow[0].id}"]`);
      await page.waitForFunction(() => { const k = document.querySelector("#q #mcGo"); const a = k?.querySelector(".ib1-go"); return !!k && !k.disabled && a && Math.abs(parseFloat(getComputedStyle(a).opacity) - 1) < .001 && getComputedStyle(k).backgroundColor === "rgb(40, 51, 82)"; }, null, { timeout: 4000 });
      const s1 = await state(page);
      const sameKey = s1.m.r.l === m.r.l && s1.m.r.t === m.r.t && s1.m.r.w === m.r.w && s1.m.r.h === m.r.h;
      assert.ok(sameKey, `${w} ${code}: picking a tile does not move the key tile: ${JSON.stringify([m.r, s1.m.r])}`);
      assert.ok(closeEnough(s1.arrow.op, 1, .02), `${w} ${code}: arrow 1 after pick (${s1.arrow.op})`);
      assert.equal(s1.m.bg, COL.key, "a pick lights the key face to rgb(40,51,82)");
      const pickedTiles = s1.chs.filter(c => c.id === lastRow[0].id);
      assert.equal(pickedTiles[0].optBg, COL.picked, `${w} ${code}: picked tile rgb(16,37,66)`);
      assert.equal(s1.arrow.transDur, "0.2s", "tile arrow opacity transition .2s");
      await shot(page, `c1-${w}-${code}-picked`);
      await ctx.close();
    }
  });

  await step("PSY4_CXC below at 390 (2 cols, 60px key under choices) and beside at 1280 (idle/picked stills)", async () => {
    {
      const { ctx, page } = await open("PSY4_CXC", 390, 844), s0 = await state(page), z = s0.root;
      assertSend(s0, "390 PSY4_CXC below"); assert.equal(s0.key, "below"); assert.equal(s0.cols, "2");
      assert.ok(s0.chk.parent === "#q" && s0.chk.afterChoices && !s0.chk.inChoices, "below: .chk.key-slot sits after .choices in #q: " + JSON.stringify(s0.chk));
      assert.ok(s0.chk.r.t >= s0.g.b, `below key under choices: ${s0.chk.r.t} >= ${s0.g.b}`);
      assert.ok(closeEnough(s0.m.r.w, 3.75 * z, .6) && closeEnough(s0.m.r.h, 3.75 * z, .6), `below key 60px (3.75rem * ${z}): ${JSON.stringify(s0.m.r)}`);
      assert.equal(s0.m.bg, COL.key);
      assert.ok(s0.chs.every(c => c.optBg === COL.idle && closeEnough(c.opt.w, c.ch.w, .5)), "below idle tiles full, navy-800");
      await shot(page, "c1-390-PSY4_CXC-idle");
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => !document.querySelector("#q #mcGo").disabled, null, { timeout: 3000 });
      const s1 = await state(page);
      assert.ok(s1.chk.parent === "#q" && s1.chk.afterChoices && s1.host === null, "below: pick keeps the key in the .chk row under choices (no split/key-host)");
      assert.ok(s1.chs.every(c => closeEnough(c.opt.w, c.ch.w, .5)), "below: picked tile keeps full width");
      assert.equal(s1.m.bg, COL.key);
      await shot(page, "c1-390-PSY4_CXC-picked");
      await ctx.close();
    }
    {
      const { ctx, page } = await open("PSY4_CXC", 1280, 800), s0 = await state(page), z = s0.root;
      assertSend(s0, "1280 PSY4_CXC beside"); assert.equal(s0.key, "beside"); assert.equal(s0.cols, "2");
      assert.ok(s0.chk.disp === "none" || s0.chk.r.w === 0, "1280 PSY4_CXC beside idle key hidden");
      await shot(page, "c1-1280-PSY4_CXC-idle");
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"); return !!c && c.dataset.id === "a" && !!k && c.contains(k); }, null, { timeout: 3000 });
      const s1 = await state(page);
      assert.ok(closeEnough(s1.m.r.w, 4 * z, .6) && closeEnough(s1.m.r.h, s1.chs.find(c => c.id === "a").ch.h, .6), "1280 PSY4_CXC beside: key 4rem full tile height in the host");
      await shot(page, "c1-1280-PSY4_CXC-picked");
      await ctx.close();
    }
  });

  await step("pick-all below at 390 + 1280: 60px key in the .chk row under choices, tick + Check + Next stays in that row", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("CALC1_PA4", w, h), s0 = await state(page), z = s0.root;
      assertSend(s0, `${w} pick-all below`); assert.equal(s0.key, "below");
      assert.ok(s0.chk.parent === "#q" && s0.chk.afterChoices, `${w} pick-all: .chk after choices`);
      assert.ok(s0.chk.r.t >= s0.g.b, `${w} pick-all key below choices`);
      assert.ok(closeEnough(s0.m.r.w, 3.75 * z, .6) && closeEnough(s0.m.r.h, 3.75 * z, .6), `${w} pick-all key is 3.75rem (60px at 16): ${JSON.stringify(s0.m.r)}`);
      assert.equal(s0.m.bg, COL.key);
      await page.click("#q .opt[data-id='a']"); await page.click("#q .opt[data-id='c']");
      await page.click("#q #mcGo");
      await page.waitForSelector("#q .nx", { timeout: 5000 });
      await settled(page, "#q .nx", { timeout: 5000 });
      const s1 = await state(page);
      assert.ok(s1.chk.parent === "#q" && s1.chk.afterChoices, `${w} pick-all: Next stays in the below .chk row after .choices`);
      const nx = await page.evaluate(() => { const n = document.querySelector("#q .nx"); const r = n.getBoundingClientRect(); return { r: { t: r.top, l: r.left, w: r.width, h: r.height }, inChk: n.parentElement.classList.contains("chk"), classes: n.className }; });
      assert.ok(nx.inChk && nx.r.t >= s0.g.b - 1, `${w} pick-all: Next in .chk below choices: ${JSON.stringify(nx)}`);
      assert.ok(closeEnough(nx.r.w, 3.75 * z, .6) && closeEnough(nx.r.h, 3.75 * z, .6), `${w} pick-all Next 3.75rem: ${JSON.stringify(nx)}`);
      assert.deepEqual(page.errs, []);
      await ctx.close();
    }
  });

  await step("restored /state with empty local tries: beside finished/correct and out-of-tries show Next; unanswered beside stays hidden (390+1280)", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const idle = await open("PSY4_AA2", w, h), si = await state(idle.page);
      console.log(`      ${w} unanswered: slot.display=${si.chk.disp} slot.w=${si.chk.r.w}`);
      assert.equal(si.key, "beside");
      assert.ok(si.chk.disp === "none" && si.chk.r.w === 0, `${w}: unanswered beside still no lone key below choices: ${JSON.stringify(si.chk)}`);
      await idle.ctx.close();

      for (const [label, rec, solved] of [["finished correct", { wrong: 0, done: true, gen: 0 }, true], ["out of tries", { wrong: 2, done: false, gen: 0 }, false]]) {
        const { ctx, page } = await open("PSY4_AA2", w, h, { state: rec });
        await page.waitForFunction(({ solved }) => { const q = document.querySelector("#q"), s = window.__drill?.state; return !!s && s.finished && s.tries.length === 0 && !!q?.classList.contains("closed") && q.classList.contains("solved") === solved && !!q.querySelector(".chk.key-slot.cue .nx"); }, { solved }, { timeout: 8000 });
        const k = await page.evaluate(() => { const chk = document.querySelector("#q .chk.key-slot"), nx = chk?.querySelector(".nx"), mc = chk?.querySelector("#mcGo"), r = nx?.getBoundingClientRect(), cs = getComputedStyle(chk); return { disp: cs.display, afterChoices: chk?.previousElementSibling === document.querySelector("#q .choices"), parent: chk?.parentElement?.id, cls: chk?.className, mcHidden: !!mc && mc.hidden, nx: nx ? { w: r.width, h: r.height, disp: getComputedStyle(nx).display, disabled: nx.disabled, cls: nx.className } : null }; });
        console.log(`      ${w} ${label}: slot.display=${k.disp} slot.cls=${k.cls} nx=${JSON.stringify(k.nx)}`);
        assert.ok(k.afterChoices && k.parent === "q" && /\bcue\b/.test(k.cls), `${w} ${label}: restored beside slot is after .choices and carries .cue: ${JSON.stringify(k)}`);
        assert.notEqual(k.disp, "none", `${w} ${label}: .chk.key-slot must be visible (display ${k.disp}), not hidden by the beside idle rule`);
        assert.ok(k.mcHidden && k.nx && k.nx.disp !== "none" && k.nx.w > 0 && k.nx.h > 0 && !k.nx.disabled, `${w} ${label}: Next is the one visible live key: ${JSON.stringify(k)}`);
        const before = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "", hash: location.hash }));
        await page.click("#q .nx");
        await page.waitForFunction(b => (document.querySelector("#pcode")?.textContent || "") !== b.code && (location.hash || "") !== b.hash, before, { timeout: 5000 });
        const after = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "" }));
        assert.match(after.code, /^(PSY4_|PHYS_|P4X_|CTC_|CALC1_)/, `${w} ${label}: Next moved to another bank item: ${JSON.stringify({ before, after })}`);
        assert.deepEqual(page.errs, []);
        await ctx.close();
      }
    }
  });

  await step("check + spinner + Next in the same slot (PSY4_AA2 beside, 390+1280) + 5-frame shots", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h), z = (await state(page)).root;
      let gate = null, release = null;
      await page.route("**/check", async route => { const g = gate; if (g) await g; await route.continue(); });
      await page.evaluate(() => document.querySelector("#q")?.scrollIntoView({ block: "start" }));
      await settled(page, "#q", { timeout: 3000 });
      await shot(page, `c1-${w}-PSY4_AA2-1-idle`);
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"), z = parseFloat(getComputedStyle(document.documentElement).fontSize), o = c?.querySelector(".opt");
        return !!c && c.dataset.id === "a" && !!k && c.contains(k) && Math.abs(o.getBoundingClientRect().width - (c.getBoundingClientRect().width - 4.5 * z)) < .6; }, null, { timeout: 4000 });
      await page.waitForFunction(() => getComputedStyle(document.querySelector("#q .opt[data-id='a']")).backgroundColor === "rgb(16, 37, 66)", null, { timeout: 3000 });
      await settled(page, "#q", { timeout: 3000 });
      await shot(page, `c1-${w}-PSY4_AA2-2-picked`);
      const beforeCheck = await state(page), slotR = beforeCheck.chk.r;
      assert.equal(beforeCheck.m.disabled, false, `${w}: Check live after pick`);
      gate = new Promise(r => { release = r; });
      await page.click("#q #mcGo");
      await page.mouse.move(0, 0);   // leave hover: the key face stays --chip while busy at desktop hover widths
      await page.waitForFunction(() => document.documentElement.classList.contains("grading"), null, { timeout: 3000 });
      await page.waitForFunction(() => { const a = document.querySelector("#q #mcGo .ib1-go"), k = document.querySelector("#q #mcGo"); return !!a && getComputedStyle(a).animationName === "key-spin" && k && getComputedStyle(k).backgroundColor === "rgb(40, 51, 82)"; }, null, { timeout: 3000 });
      const busy = await state(page);
      assert.equal(busy.arrow.anim, "key-spin", `${w}: grading spins the key: ${busy.arrow.anim}`);
      assert.ok(busy.m.op === 1 && busy.m.bg === COL.key, `${w}: busy key face stays --chip full: ${JSON.stringify({ op: busy.m.op, bg: busy.m.bg })}`);
      assert.ok(busy.hostKeyInside && busy.host === "a", `${w}: busy key stays beside the picked tile`);
      await shot(page, `c1-${w}-PSY4_AA2-3-checking`);
      release(); gate = null;      await page.waitForSelector("#q .nx.k-ok", { timeout: 6000 });
      // g-next-in starts with translateX(-8px): wait for the landing animation to settle before comparing the slot rect
      await page.waitForFunction(l => { const n = document.querySelector("#q .nx"); if (!n) return false; const r = n.getBoundingClientRect(); return Math.abs(r.left - l) < .6 && n.getAnimations({ subtree: false }).every(a => a.playState === "finished" || a.effect?.getTiming().iterations === Infinity); }, slotR.l, { timeout: 3000 });
      const hold = await state(page);
      const nxHold = await page.evaluate(() => { const n = document.querySelector("#q .nx"), r = n.getBoundingClientRect(), s = n.closest(".chk.key-slot"), c = n.closest(".ch"); return { r: { l: r.left, t: r.top, w: r.width, h: r.height }, slot: !!s && s.parentElement === c, host: c?.dataset.id, classes: n.className }; });
      assert.ok(nxHold.slot && nxHold.host === "a", `${w}: Next takes the Check slot in the same host tile: ${JSON.stringify(nxHold)}`);
      assert.ok(closeEnough(nxHold.r.l, slotR.l, .6) && closeEnough(nxHold.r.t, slotR.t, .6) && closeEnough(nxHold.r.w, slotR.w, .6) && closeEnough(nxHold.r.h, slotR.h, .6), `${w}: Next rect == Check slot rect ${JSON.stringify({ slotR, nx: nxHold.r })}`);
      await shot(page, `c1-${w}-PSY4_AA2-4-next-hold`);
      await page.waitForFunction(() => { const n = document.querySelector("#q .nx"); return !!n && !n.classList.contains("k-ok") && !n.classList.contains("k-bad") && !n.classList.contains("k-spin"); }, null, { timeout: 4000 });
      await settled(page, "#q .nx", { timeout: 5000 });
      const fin = await state(page);
      const nxFin = await page.evaluate(() => { const n = document.querySelector("#q .nx"), r = n.getBoundingClientRect(), p = n.querySelector("svg.ib1-go path"), cs = getComputedStyle(n); return { r: { l: r.left, t: r.top, w: r.width, h: r.height }, bg: cs.backgroundColor, cls: n.className, d: p && getComputedStyle(p).d, disabled: n.disabled }; });
      assert.ok(closeEnough(nxFin.r.l, slotR.l, .6) && closeEnough(nxFin.r.t, slotR.t, .6) && closeEnough(nxFin.r.w, slotR.w, .6) && closeEnough(nxFin.r.h, slotR.h, .6), `${w}: final Next stays in Check's slot ${JSON.stringify({ slotR, nxFin })}`);
      assert.equal(nxFin.bg, COL.key, `${w}: final Next face --chip: ${nxFin.bg}`);
      assert.ok(!nxFin.disabled && /M\s*5\s+12/.test(String(nxFin.d || nxFin.cls)), `${w}: final Next live with arrow: ${JSON.stringify(nxFin)}`);
      await shot(page, `c1-${w}-PSY4_AA2-5-next`);
      const before = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "", hash: location.hash }));
      await page.click("#q .nx");
      await page.waitForFunction(b => (document.querySelector("#pcode")?.textContent || "") !== b.code && (location.hash || "") !== b.hash, before, { timeout: 5000 });
      const after = await page.evaluate(() => ({ code: document.querySelector("#pcode")?.textContent || "", hash: location.hash }));
      assert.notEqual(after.code, before.code, `${w}: Next moved to another item (${before.code} -> ${after.code})`);
      assert.match(after.code, /^(PSY4_|PHYS_|P4X_|CTC_|CALC1_)/, "Next landed on another item of the bank: " + after.code);
      assert.deepEqual(page.errs, []);
      await ctx.close();
    }
  });

  await step("wrong retry path: key stays beside the wrong tile, re-arms on the next pick (390+1280)", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h);
      await page.click("#q .opt[data-id='b']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"); return !!c && c.dataset.id === "b" && !!k && c.contains(k) && !k.disabled; }, null, { timeout: 3000 });
      await page.click("#q #mcGo");
      await page.waitForFunction(() => { const w = document.querySelector("#q .opt[data-id='b'].wrong"), c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"); return !!w && !!c && c.dataset.id === "b" && !!k && c.contains(k) && k.disabled; }, null, { timeout: 6000 });
      await page.waitForFunction(() => { const k = document.querySelector("#q #mcGo"); return !!k && (k.classList.contains("k-bad") || k.classList.contains("k-wait")); }, null, { timeout: 4000 });
      const wrong = await state(page);
      assert.ok(wrong.host === "b" && wrong.hostKeyInside, `${w}: wrong verdict keeps the key beside the wrong tile b: ${JSON.stringify({ host: wrong.host, inside: wrong.hostKeyInside })}`);
      assert.equal(wrong.m.disabled, true, `${w}: retry Check inert until another pick`);
      assert.ok(wrong.m.r.w > 0 && wrong.chk.disp === "flex", `${w}: wrong key visible in host tile`);
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"); return !!c && c.dataset.id === "a" && !!k && c.contains(k) && !k.disabled; }, null, { timeout: 3000 });
      const ok = await state(page);
      assert.ok(ok.host === "a" && ok.hostKeyInside && !ok.m.disabled, `${w}: next pick re-arms the key beside the new tile a: ${JSON.stringify({ host: ok.host, disabled: ok.m.disabled })}`);
      assert.ok(!ok.chs.find(c => c.id === "b").cls.includes("key-host"), `${w}: old host b released`);
      await ctx.close();
    }
  });

  await step("deselect: key fades .key-leaving in the old tile (200ms) then returns hidden after the choices (390+1280)", async () => {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h), z = (await state(page)).root;
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"), z = parseFloat(getComputedStyle(document.documentElement).fontSize), o = c?.querySelector(".opt");
        return !!c && c.dataset.id === "a" && !!k && c.contains(k) && Math.abs(o.getBoundingClientRect().width - (c.getBoundingClientRect().width - 4.5 * z)) < .6 && Math.abs(parseFloat(getComputedStyle(o).paddingRight) - z) < .6; }, null, { timeout: 3000 });
      await page.evaluate(() => { window.__keyLeave = null; const chk = document.querySelector("#q .chk"); new MutationObserver(() => { if (chk.classList.contains("key-leaving") && !window.__keyLeave) window.__keyLeave = { cls: chk.className, parent: chk.parentElement.dataset.id || chk.parentElement.id, transition: getComputedStyle(chk).transition, transDur: getComputedStyle(chk).transitionDuration, opacity: getComputedStyle(chk).opacity }; }).observe(document.querySelector("#q"), { attributes: true, subtree: true, attributeFilter: ["class"] }); });
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => !!window.__keyLeave, null, { timeout: 2000 });
      const leaving = await page.evaluate(() => window.__keyLeave);
      assert.ok(leaving.cls.includes("key-leaving") && leaving.parent === "a", `${w}: deselect starts .key-leaving in place in the old tile: ${JSON.stringify(leaving)}`);
      assert.ok(/opacity 0\.2s ease-out|opacity 0.2s ease-out/.test(leaving.transition || "") && leaving.transDur.split(",").every(d => parseFloat(d) === 0.2), `${w}: key slot opacity fade 0.2s ease-out: ${JSON.stringify(leaving)}`);
      await page.waitForFunction(() => { const chk = document.querySelector("#q .chk.key-slot"), g = document.querySelector("#q .choices"), z = parseFloat(getComputedStyle(document.documentElement).fontSize); const o = document.querySelector("#q .opt[data-id='a']"); const c = document.querySelector("#q .ch[data-id='a']");
        return !!chk && chk.parentElement === document.querySelector("#q") && g.nextElementSibling === chk && !chk.classList.contains("key-leaving") && Math.abs(o.getBoundingClientRect().width - c.getBoundingClientRect().width) < .6 && Math.abs(parseFloat(getComputedStyle(o).paddingRight) - 5.5 * z) < .6; }, null, { timeout: 2500 });
      const back = await state(page);
      assert.ok(back.chk.parent === "#q" && back.chk.afterChoices && !back.chk.cls.includes("key-leaving"), `${w}: key returned after .choices once the 200ms fade ended: ${JSON.stringify(back.chk)}`);
      assert.ok(back.host === null && back.chs.every(c => closeEnough(c.opt.w, c.ch.w, .5)), `${w}: host releases and the tile expands back to the whole tile`);
      assert.ok(back.chk.disp === "none" || back.chk.r.w === 0, `${w}: returned key is hidden in beside idle`);
      await ctx.close();
    }
  });

  await step("split: 5 frozen frames of select and let go, no overlap, corners 0 -> 1rem and seam 0 -> .5rem one way, letter + number key ease with the tile (390+1280)", async () => {
    const dsf = 2, bad = [], want = (ok, msg) => { if (!ok) bad.push(msg); };
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const { ctx, page } = await open("PSY4_AA2", w, h, { dsf });
      const rest = await docRects(page);
      for (const act of ["select", "let go"]) {
        await freeze(page, "b");
        const fr = [], ink = [];
        for (const t of T5) { await frameAt(page, t); fr.push(await drawnSplit(page, "b", dsf)); ink.push(await inkOf(page, "b")); const now = await docRects(page), mv = Math.max(...now.flatMap(([, r], n) => r.map((v, j) => Math.abs(v - rest[n][1][j])))); want(mv <= .05, `${w} ${act} ${t}ms: no cell and no text moves (${mv.toFixed(2)}px)`); }
        await thaw(page); await page.mouse.move(0, 0);
        const f = act === "select" ? fr : [...fr].reverse(), i = act === "select" ? ink : [...ink].reverse(), z = f[0].z, at = act === "select" ? T5 : [...T5].reverse(), name = k => `${w} ${act} ${at[k]}ms`;
        console.log(`      ${w} ${act}: ` + f.map((x, k) => `${at[k]}ms seam ${x.seam.toFixed(1)} r ${Math.min(...x.corners)}..${Math.max(...x.corners)} uneven ${x.uneven}`).join(" | "));
        f.forEach((x, k) => want(x.uneven <= 3, `${name(k)}: tile and key overlap (face uneven by ${x.uneven})`));
        want(f[0].corners.every(v => v < 2) && f[0].seam < .5, `${name(0)}: closed joint, square corners: ${JSON.stringify([f[0].seam, f[0].corners])}`);
        want(f[4].corners.every(v => closeEnough(v, z, 1)) && closeEnough(f[4].seam, .5 * z, .6), `${name(4)}: seam .5rem, corners 1rem: ${JSON.stringify([f[4].seam, f[4].corners])}`);
        for (let k = 1; k < 5; k++) {
          want(f[k].seam > f[k - 1].seam - .05, `${name(k)}: seam goes one way (${f[k - 1].seam} -> ${f[k].seam})`);
          want(f[k].corners.every((v, j) => v > f[k - 1].corners[j] - .3), `${name(k)}: corners go one way (${f[k - 1].corners} -> ${f[k].corners})`);
          want(f[k].bright > f[k - 1].bright - .05, `${name(k)}: brightness goes one way (${f[k - 1].bright} -> ${f[k].bright})`);
        }
        want(f[2].seam > 1 && f[2].corners.every(v => v > 3 && v < z - 1), `${name(2)}: half way the corners are half round: ${JSON.stringify([f[2].seam, f[2].corners])}`);
        const lo = i[0].letter[0], hi = i[4].letter[0], mid = (i[2].letter[0] - lo) / (hi - lo);
        want(hi !== lo && mid > .1 && mid < .9, `${name(2)}: the letter fades (${i.map(x => x.letter[0])})`);
      }
      assert.deepEqual(page.errs, []); await ctx.close();
      const m = await open("PHYS_5W9", w, h);
      for (const act of ["pick", "let go"]) {   // the number key lights with the tile: one curve
        await freeze(m.page, "b");
        const c = [];
        for (const t of T5) { await frameAt(m.page, t); c.push(await m.page.evaluate(() => [".opt[data-id='b']", "#mcGo"].map(s => +getComputedStyle(document.querySelector("#q " + s)).backgroundColor.match(/\d+/g)[2]))); }
        await thaw(m.page);
        const e = (k, j) => (c[k][j] - c[0][j]) / (c[4][j] - c[0][j]);
        console.log(`      ${w} number key ${act}: tile ${[1, 2, 3].map(k => e(k, 0).toFixed(2))} key ${[1, 2, 3].map(k => e(k, 1).toFixed(2))}`);
        for (const k of [1, 2, 3]) want(closeEnough(e(k, 0), e(k, 1), .05), `${w} number key ${act} ${T5[k]}ms: key ${e(k, 1).toFixed(2)} of the way, tile ${e(k, 0).toFixed(2)}`);
      }
      await m.ctx.close();
    }
    assert.ok(!bad.length, `${bad.length} wrong:\n       ` + bad.join("\n       "));
  });

  await step("split, break cases: taps into a running split, both orders, key and Check during it, red tile, tall tile, 2 columns, key below, reduced motion", async () => {
    const dsf = 2, bad = [], want = (ok, msg) => { if (!ok) bad.push(msg); };
    const same = (page, a, b) => page.evaluate(async ([a, b]) => {   // no pixel differs by more than 2 of 255 (the page's soft edge under the tiles moves by 1 with the scroll place), but for up to 40 colour values off by 24 or less: Chrome smooths one stroke of the red cross in two ways (seen: 27 values, 17 at most)
      const D = await Promise.all([a, b].map(async s => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); }));
      return D[0].width === D[1].width && D[0].height === D[1].height && D[0].data.reduce((n, v, i) => { const d = Math.abs(v - D[1].data[i]); return n + (d > 24 ? 1e9 : d > 2 ? 1 : 0); }, 0) <= 40; }, [a, b].map(x => x.toString("base64")));
    /* the same picture right before and right after a tap. 1280: the root is 16.38px, edges lie between pixels and may be drawn half a device pixel (.25px) off */
    const near = (a, b) => { const f = a.z % 1 ? 3 : 1; return Math.abs(a.seam - b.seam) < .3 && (f > 1 && a.seam < .3 && b.seam < .3 || a.corners.every((v, i) => Math.abs(v - b.corners[i]) < .7 * f))   /* a joint thinner than a device pixel has no corner to read */ && Math.abs(a.bright - b.bright) < .35 * f && a.uneven <= 3 && b.uneven <= 3; };
    const slack = z => z % 1 ? .3 : .05, say = x => JSON.stringify([+x.seam.toFixed(2), x.corners, +x.bright.toFixed(2), x.uneven]);
    const picked = new Map();   // the clean resting picture per picked tile
    const clean = async (code, w, h, id) => { const k = [code, w, id].join(); if (!picked.has(k)) { const o = await open(code, w, h, { dsf }); if (id) await o.page.click(`#q .opt[data-id="${id}"]`); picked.set(k, await still(o.page)); await o.ctx.close(); } return picked.get(k); };
    for (const [w, h, code, A, B] of [[390, 844, "PSY4_AA2", "a", "b"], [390, 844, "CALC1_C1X", "c", "b"], [1280, 800, "PSY4_AA2", "b", "a"], [1280, 800, "PSY4_CXC", "a", "d"]]) for (const mid of code === "PSY4_AA2" ? [60, 130] : [90]) {
      const tag = `${w} ${code} ${A}>${B} at ${mid}ms`, { ctx, page } = await open(code, w, h, { dsf });
      await page.locator(`#q .opt[data-id="${B}"]`).scrollIntoViewIfNeeded(); await page.locator(`#q .opt[data-id="${A}"]`).scrollIntoViewIfNeeded();
      const rest = await docRects(page);
      await freeze(page, A); await frameAt(page, mid);
      const a0 = await drawnSplit(page, A, dsf);
      await freeze(page, B);   // to another tile: A goes on from where it is and closes, B opens
      let pa = await drawnSplit(page, A, dsf), pb = await drawnSplit(page, B, dsf);
      want(near(a0, pa), `${tag}: the left tile jumps on the second tap ${say(a0)} -> ${say(pa)}`);
      want(pb.seam < .5 && pb.uneven <= 3, `${tag}: the new tile starts closed ${say(pb)}`);
      for (const t of [50, 100, 150, 200]) { await frameAt(page, t); const na = await drawnSplit(page, A, dsf), nb = await drawnSplit(page, B, dsf);
        want(na.seam <= pa.seam + slack(na.z) && na.uneven <= 3, `${tag} +${t}: the old tile only closes ${say(pa)} -> ${say(na)}`); want(nb.seam >= pb.seam - slack(nb.z) && nb.uneven <= 3, `${tag} +${t}: the new tile only opens ${say(pb)} -> ${say(nb)}`); pa = na; pb = nb; }
      want(pa.seam < .3 && closeEnough(pb.seam, .5 * pb.z, .8), `${tag}: old tile closed, new tile open ${say(pa)} ${say(pb)}`);
      const mv = (await docRects(page)).flatMap(([, r], n) => r.map((v, j) => Math.abs(v - rest[n][1][j]))); want(Math.max(...mv) <= .05, `${tag}: no text moves`);
      await thaw(page); want(await same(page, await still(page), await clean(code, w, h, B)), `${tag}: ends on the clean picture of ${B}`);
      await freeze(page, B); await frameAt(page, mid); const c0 = await drawnSplit(page, B, dsf);   // let go, and pick again before it is closed
      await freeze(page, B); const c1 = await drawnSplit(page, B, dsf); want(near(c0, c1), `${tag}: a pick into a let go jumps ${say(c0)} -> ${say(c1)}`);
      await frameAt(page, mid); const d0 = await drawnSplit(page, B, dsf); await freeze(page, B); const d1 = await drawnSplit(page, B, dsf); want(near(d0, d1), `${tag}: a let go into a pick jumps ${say(d0)} -> ${say(d1)}`);
      await frameAt(page, 200); await thaw(page); want(await same(page, await still(page), await clean(code, w, h, null)), `${tag}: ends on the clean resting picture`);
      for (const id of [A, B, A, B, B, A, B]) await page.evaluate(id => document.querySelector(`#q .opt[data-id="${id}"]`).click(), id);   // seven taps in a row, clock running
      want(await same(page, await still(page), await clean(code, w, h, B)), `${tag}: seven quick taps end on the clean picture of ${B}`);
      assert.deepEqual(page.errs, []); await ctx.close();
    }
    for (const [w, h] of [[390, 844], [1280, 800]]) {   // the key during the split, then a new pick beside the red tile
      const ends = await Promise.all([false, true].map(async fast => {   // side by side: each has the app's 10 s wait after a miss
        const { ctx, page } = await open("PSY4_AA2", w, h, { dsf });
        await page.route("**/check", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ verdict: "wrong", triesLeft: 1, hint: "QUACK. Not b." }) }));
        if (fast) { await freeze(page, "b"); await frameAt(page, 50); } else { await page.click("#q .opt[data-id='b']"); await still(page); }
        const k = await page.evaluate(() => { const r = document.querySelector("#q #mcGo").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await page.mouse.click(...k); if (fast) await thaw(page);
        await page.waitForFunction(() => !!document.querySelector("#q .opt[data-id='b'].wrong") && document.querySelector("#q #mcGo").classList.contains("k-wait") && !document.documentElement.classList.contains("grading") && !document.querySelector("#q .choices").classList.contains("waiting"), null, { timeout: 16000 });   // the 10 s wait after a miss is over: a new pick is allowed
        await repaint(page); const end = await still(page);
        if (fast) { const b0 = await drawnSplit(page, "b", dsf); await freeze(page, "a"); let p = await drawnSplit(page, "b", dsf); want(near(b0, p), `${w} red tile: jumps on the next pick ${say(b0)} -> ${say(p)}`);
          for (const t of [50, 100, 150, 200]) { await frameAt(page, t); const n = await drawnSplit(page, "b", dsf); want(n.seam <= p.seam + slack(n.z) && n.uneven <= 3, `${w} red tile +${t}: only closes ${say(p)} -> ${say(n)}`); p = n; }
          want(p.seam < .3 && p.tile[0] > p.tile[2] && p.tile.every((v, i) => Math.abs(v - p.key[i]) <= 1), `${w} red tile: closed and red all over ${JSON.stringify([p.tile, p.key])}`); await thaw(page); }
        await ctx.close(); return end;
      }));
      const cmp = await browser.newPage(); want(await same(cmp, ...ends), `${w}: Check during the split ends on the same picture as Check after it`); await cmp.close();
    }
    { const { ctx, page } = await open("PSY4_CXC", 390, 844);   // the key stays below: no halves
      want(await page.evaluate(() => getComputedStyle(document.querySelector("#q .ch"), "::before").content) === "none", "key below: the tile has no halves");
      const b0 = await docRects(page); await page.click("#q .opt[data-id='a']"); await still(page); assert.deepEqual(await docRects(page), b0, "key below: a pick moves nothing"); await ctx.close(); }
    { const { ctx, page } = await open("PSY4_AA2", 390, 844, { reduced: true });
      const run = await page.evaluate(() => { const o = document.querySelector("#q .opt[data-id='a']"), n = () => document.querySelector("#q .choices").getAnimations({ subtree: true }).length, w = () => Math.round(o.getBoundingClientRect().right), l = [w()]; o.click(); o.offsetWidth; l.push(n(), w()); o.click(); o.offsetWidth; l.push(n(), w()); return l; });
      want(run[1] === 0 && run[3] === 0 && run[2] === run[0] - 72 && run[4] === run[0], `reduced motion: the resting look at once, nothing runs ${JSON.stringify(run)}`); await ctx.close(); }
    assert.ok(!bad.length, `${bad.length} wrong:\n       ` + bad.join("\n       "));
  });

  await step("motion / reduced motion / borders / tap highlight", async () => {
    {
      const { ctx, page } = await open("PHYS_5W9", 390, 844), s = await state(page), z = s.root;
      const t = s.opt.transProp.split(",").map(x => x.trim());
      const dur = s.opt.transDur.split(","), tim = s.opt.transTiming.split(",");
      assert.ok(["background-color", "color"].every(p => { const i = t.indexOf(p); return i >= 0 && dur[i].trim() === "0.2s" && tim[i].trim() === "ease-out"; }), "tile .opt computed transition .2s ease-out: " + s.opt.trans);
      assert.ok(s.opt.border === "0px 0px 0px 0px" && s.arrow && closeEnough(s.arrow.op, .45, .02), "tile border 0 and arrow .45 idle");
      assert.equal(s.opt.tap, "rgba(0, 0, 0, 0)"); assert.equal(s.m.tap, "rgba(0, 0, 0, 0)");
      assert.ok(s.arrow.transDur.includes("0.2s") && /ease-out/.test(s.arrow.transTiming), "tile arrow opacity transition .2s ease-out: " + s.arrow.transDur + " " + s.arrow.transTiming);
      await ctx.close();
    }
    {
      const { ctx, page } = await open("PSY4_AA2", 390, 844, { reduced: true }), s0 = await state(page);
      const dur0 = s0.opt.transDur.split(",").map(x => x.trim());
      assert.ok(dur0.every(d => parseFloat(d) === 0), "prefers-reduced-motion disables .opt transition: " + s0.opt.trans);
      await page.click("#q .opt[data-id='a']");
      await page.waitForFunction(() => { const c = document.querySelector("#q .ch.key-host"), k = document.querySelector("#q #mcGo"); return !!c && c.contains(k); }, null, { timeout: 3000 });
      const s1 = await state(page);
      assert.equal(s1.arrow.anim, "none", "reduced motion: c1-arrow-in animation none: " + JSON.stringify(s1.arrow));
      const dur1 = s1.opt.transDur.split(",").map(x => x.trim());
      assert.ok(dur1.every(d => parseFloat(d) === 0), "reduced motion picked .opt transition off: " + s1.opt.trans);
      assert.ok(s1.chk.transDur.split(",").map(x => x.trim()).every(d => parseFloat(d) === 0), "reduced motion key-slot transition off: " + s1.chk.transD);
      await ctx.close();
    }
    {
      const { ctx, page } = await open("PHYS_5W9", 390, 844, { reduced: true }), s = await state(page);
      assert.ok(s.arrow && s.arrow.transDur.split(",").map(x => x.trim()).every(d => parseFloat(d) === 0), "reduced motion disables tile key arrow opacity transition: " + s.arrow.transDur);
      assert.equal(s.arrow.anim, "none", "reduced motion tile key arrow animation none");
      await ctx.close();
    }
  });

  await step("split under a real mouse / tap: face = strip in every frame of pick and let go, and with wrong, right, reveal, pick-all (390+1280)", async () => {
    const bad = [], FR = [0, 100, 200];
    const to = async (page, code) => {   // another problem, same page
      await page.evaluate(c => { location.hash = c; }, code);
      await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !!document.querySelector("#q .choices")?.dataset.bento && !!document.querySelector("#q #mcGo"), code, { timeout: 8000 });
    };
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const touch = w < 500, { ctx, page } = await open("PSY4_AA2", w, h, { dsf: 2 });
      let reply = { verdict: "wrong", triesLeft: 1 };
      await page.addStyleTag({ content: ".fx-layer { visibility: hidden !important; }" });   // confetti falls at random and can lie on the pixel that paint() reads (tan 211,176,127 on the green tile)
      await page.route("**/check", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ hint: "QUACK.", ...reply }) }));
      const tile = id => page.locator(`#q .opt[data-id="${id}"]`);
      const pick = async id => { await realFreeze(page, id, touch); await thaw(page); await quiet(page); };
      const key = async (id, k) => { await tile(id).focus(); await page.keyboard.press(k); await quiet(page); };   // the pointer stays where it is
      const look = async (id, at, closed = true) => { const s = await paint(page, id); assert.ok(s.hover, `${w} ${at}: the tile is under the pointer`); oneColour(s, `${w} ${at}`, bad, closed); return s; };
      for (const act of ["pick", "let go"]) {
        await realFreeze(page, "b", touch);
        for (const t of FR) { await frameAt(page, t); await look("b", `${act} ${t}ms`, t === 200); }
        await thaw(page); await quiet(page); await look("b", `${act} at rest`);
      }
      await pick("b");
      await page.evaluate(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms > 9000 ? 1500 : ms, ...a); });   // the app's 10 s wait after a miss, cut short
      await key("b", "Enter"); await tile("b").and(page.locator(".wrong")).waitFor({ timeout: 5000 });
      assert.ok(await page.evaluate(() => !!document.querySelector("#q .choices.waiting")), `${w} wrong: the others are draining`);
      await look("b", "wrong");
      await page.waitForFunction(() => !document.querySelector("#q .choices.waiting"), null, { timeout: 5000 });
      await tile("c").focus(); await page.keyboard.press("Space");   // another tile takes the key: the struck one closes under the pointer
      await page.evaluate(() => { window.__anims = document.getAnimations().filter(a => a.playState === "running"); window.__anims.forEach(a => { a.pause(); a.currentTime = 0; }); window.__base = new Map(window.__anims.map(a => [a, 0])); window.__st = window.setTimeout; window.__held = []; });
      for (const t of FR) { await frameAt(page, t); const s = await look("b", `wrong, closing ${t}ms`, t === 200); assert.ok(!s.host, `${w} wrong, closing: the struck tile let the key go`); }
      await thaw(page); await quiet(page);
      reply = { verdict: "wrong", triesLeft: 0, correct: "a" };   // reveal: the pointer rests on the right answer, the keyboard picks a wrong one
      await tile("a").evaluate(e => e.scrollIntoView({ block: "center" }));
      const a = await tile("a").boundingBox(); await page.mouse.move(a.x + 60, a.y + a.height / 2);
      await key("d", "Space"); await key("d", "Enter"); await tile("a").and(page.locator(".reveal")).waitFor({ timeout: 5000 }); await quiet(page);
      await look("a", "reveal");
      reply = { verdict: "correct" };
      await to(page, "CTC_TAQ"); await pick("a"); await key("a", "Enter"); await tile("a").and(page.locator(".right")).waitFor({ timeout: 5000 }); await quiet(page);
      await look("a", "right");
      await to(page, "CALC1_PA4"); await pick("a");
      const s = await look("a", "pick-all"); assert.ok(s.joint === null && s.half === null, `${w} pick-all: no strip to paint ${JSON.stringify(s)}`);
      await ctx.close();
    }
    assert.ok(!bad.length, `${bad.length} wrong:\n       ` + bad.join("\n       "));
  });
} finally {
  await browser.close(); srv.kill();
}
console.log(fails ? `${fails} failing` : "all ok");
process.exit(fails ? 1 : 0);
