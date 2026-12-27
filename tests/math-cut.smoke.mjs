// Math cut smoke: A tall math room without moving layout; B long hint card stays in column;
// C side scrollbar only below the Question title and survives Submit; D v7 popover uses toast tokens.
// Synthetic made-up formulas only; own serve.py, fake /check and /explain (no model/API calls).
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCR = process.env.OC_SCRATCH_DIR || join(ROOT, ".ev");
mkdirSync(SCR, { recursive: true });
const TMP = mkdtempSync(join(SCR, "mcut-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const T1 = String.raw`\left(\dfrac{a}{\dfrac{b}{c}}\right)^{2}`;
const T2 = String.raw`\sqrt{\dfrac{2GM^2}{r_1^{3/2}}}`;
const T_SUM = String.raw`\sum_{i=1}^{n}\dfrac{i^2}{n^{2^k}}`;
const T_MAT = String.raw`\begin{pmatrix}\dfrac{a}{b}&\dfrac{c}{d}\\\dfrac{e}{f}&\dfrac{g}{h}\end{pmatrix}`;
const LONG = Array(8).fill(`${T1}+${T2}+${T_SUM}+${T_MAT}`).join("+");
const EXPLAIN = `$$${T1}$$\n\n$$${T2}$$\n\n$$${T_SUM}$$\n\n$$${T_MAT}$$\n`;
const VIEW = 'root = View([g])\ng = Geometry("A 0,0; B 4,0; C 4,3", ["seg(A,B)", "seg(B,C)", "seg(A,C)", "right(B,A,C)"], "A made-up triangle.")';
const WIDE_FLAT = Array(24).fill(String.raw`\alpha_i+\beta_i^2`).join("+");
const DISPLAY_HINT = `$$${WIDE_FLAT}$$`;
const INLINE_HINT = "Synthetic (" + "$" + Array(16).fill(String.raw`\alpha_i+\beta_i^2`).join("+") + "$" + ").";
const HINT_MD = `Synthetic hint.\n\n$$${T1}$$\n\n| A | B |\n|---|---|\n| 1 | 2 |`;
const P_MC = { code: "CALC1_MCT1", title: "Synthetic wide tile", type: "mc", shuffle: false, correct: "a",
  body: [{ type: "text", md: "A made-up choice question." }],
  choices: [{ id: "a", md: `$${T1}$` }, { id: "b", md: `$${T_SUM}$` }, { id: "c", md: `$${T_MAT}$` }, { id: "d", md: `$${LONG}$` }],
  wrong: [{ choice: "b", error: "synthetic", hint: "QUACK. Made up." }], saccharine: { title: "Synthetic wide tile", part: ["MCUT"] } };
const P_NUM = { code: "CALC1_MCT2", title: "Synthetic preview", type: "num", answer: "4",
  body: [{ type: "text", md: `A made-up problem.\n\n$$${T1}$$\n\n| A | B |\n|---|---|\n| 1 | 2 |` }],
  saccharine: { title: "Synthetic preview", key: "Answer: 4", part: ["MCUT"] } };
const P_TALL = { code: "CALC1_MCT3", title: "Synthetic tall column", type: "num", answer: "4",
  body: Array.from({ length: 16 }, (_, i) => ({ type: "text", md: `Synthetic paragraph ${i + 1}: the made-up question column scrolls under the title row.` })),
  saccharine: { title: "Synthetic tall column", key: "Answer: 4" } };
const P_TALL_MC = { ...P_TALL, code: "CALC1_MCT5", title: "Synthetic tall tiles", type: "mc", answer: undefined, shuffle: false, correct: "a", choices: ["a", "b", "c"].map(id => ({ id, md: `Choice ${id}` })), wrong: [], saccharine: { title: "Synthetic tall tiles" } };
const P_TALL_ALL = { ...P_TALL_MC, code: "CALC1_MCT6", title: "Synthetic tall set", pick: "all", correct: ["a", "c"], saccharine: { title: "Synthetic tall set" } };
const P_POP2 = { code: "CALC1_MCT4", title: "Synthetic popover two", type: "num", answer: "4", body: [{ type: "text", md: `A made-up problem with another formula.\n\n$$${T2}$$` }], saccharine: { title: "Synthetic popover two", key: "Answer: 4", part: ["MCUT2"] } };
writeFileSync(join(BANKS, "BANK_CUT.json"), JSON.stringify({ v: 20261022, problems: [P_MC, P_NUM, P_TALL, P_POP2, P_TALL_MC, P_TALL_ALL] }));
writeFileSync(join(BANKS, "formula-sheet.json"), JSON.stringify({
  v: 3,
  groups: [{
    name: "Synthetic",
    rows: [
      {
        id: "MCUT",
        tex: LONG,
        doc: {
          purpose: "Made-up formula.",
          sym: [
            { s: "x", m: "made-up variable", u: "m" },
            { s: T_SUM, m: "made-up sum", u: "u" },
            { s: "y", m: "made-up below", u: "m" }
          ],
          when: "Synthetic use.",
          ex: "Synthetic example."
        }
      },
      {
        id: "MCUT2",
        tex: T2,
        doc: {
          purpose: "Second made-up formula.",
          sym: [
            { s: T_SUM, m: "made-up sum", u: "u" },
            { s: "x", m: "made-up variable", u: "m" },
            { s: "y", m: "made-up below", u: "m" }
          ],
          when: "Synthetic use.",
          ex: "Synthetic example."
        }
      }
    ]
  }]
}));
const PORT = await freePort(), BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS,
  STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
let failures = 0;
const step = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); } };
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const open = async (page, code) => {
  await page.evaluate(c => { location.hash = c; }, code);
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready); await raf(page);
};
const fresh = async (browser, width, height, { touch = false, check } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", "v7"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch {} });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: EXPLAIN }));
  await page.route("**/check", r => { const b = JSON.parse(r.request().postData() || "{}"); const j = check ? check(b) : { verdict: "wrong", triesLeft: 1, hint: HINT_MD }; r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(j) }); });
  await page.goto(`${BASE}/?ui=v7#BANK_CUT`); await page.waitForFunction(() => !!window.stemBank && document.querySelector("#pcode")?.textContent === "CALC1_MCT1" && !document.querySelector("#freeze").hidden, null, { timeout: 15000 }); await settled(page, "#freeze");
  return { ctx, page, errs };
};
const ink = (page, sels) => page.evaluate(sels => {
  const out = [];
  for (const sel of sels) for (const box of document.querySelectorAll(sel)) {
    if (!box.getClientRects().length || (box.checkVisibility && !box.checkVisibility())) continue;
    const r = box.getBoundingClientRect(); let t = Infinity, b = -Infinity;
    for (const e of box.querySelectorAll(".katex-html, .katex-html *")) { const q = e.getBoundingClientRect(); if (q.width && q.height) { t = Math.min(t, q.top); b = Math.max(b, q.bottom); } }
    out.push({ sel, top: +(r.top - t).toFixed(2), bottom: +(b - r.bottom).toFixed(2), over: box.scrollHeight - box.clientHeight });
  }
  return out;
}, sels);
const badInk = a => a.filter(x => x.top > 1.5 || x.bottom > 1.5);
const opaque = c => !!c && !/^rgba\(0, 0, 0, 0\)/.test(c);
const flow0 = async (page, sel, css) => {
  const r = await page.evaluate(([sel, css]) => { const read = () => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(), c = getComputedStyle(e), n = e.nextElementSibling; return { m: +(b.height + parseFloat(c.marginTop) + parseFloat(c.marginBottom)).toFixed(2), p: +e.parentElement.getBoundingClientRect().height.toFixed(2), n: n ? +n.getBoundingClientRect().top.toFixed(2) : null }; });
    const cur = read(), st = document.createElement("style"); st.textContent = css; document.head.append(st); const base = read(); st.remove(); return { cur, base }; }, [sel, css]);
  assert.equal(r.cur.length, r.base.length, `${sel}: flow boxes changed`); r.cur.forEach((x, i) => { const y = r.base[i]; assert.ok(Math.abs(x.p - y.p) <= 0.1 && Math.abs((x.n ?? 0) - (y.n ?? 0)) <= 0.1, `${sel}: parent/neighbour flow changed ${JSON.stringify(r)}`); assert.ok(Math.abs(x.m - y.m) <= 0.5, `${sel}: margin-box flow changed ${JSON.stringify(r)}`); });
};
const geo = page => page.evaluate(() => {
  const fz = document.querySelector("#freeze"), fi = document.querySelector("#freezeIn"), ql = document.querySelector(".freeze .q-label");
  const cs = e => getComputedStyle(e), R = e => { const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(2), r: +r.right.toFixed(2), t: +r.top.toFixed(2), b: +r.bottom.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; };
  const cands = [fi, fz].filter(Boolean), sc = cands.find(e => /auto|scroll/.test(cs(e).overflowY) && e.scrollHeight > e.clientHeight + 2) || null;
  const sr = sc ? R(sc) : null, sbw = sc ? sc.offsetWidth - sc.clientWidth : 0;
  return { scroller: sc?.id || null, freeze: R(fz), freezeIn: R(fi), qLabel: R(ql), scrollers: cands.map(e => [e.id, cs(e).overflowY, e.scrollHeight, e.clientHeight]),
    track: sr ? { top: sr.t, left: +(sr.r - sbw).toFixed(2), right: sr.r, width: sbw } : null, titleBottom: +ql.getBoundingClientRect().bottom.toFixed(2),
    scrollTop: sc?.scrollTop || 0, color: sc ? cs(sc).scrollbarColor : "", scrollY: window.scrollY,
    workOverflow: cs(document.querySelector("#work")).overflowY, pstrip: R(document.querySelector("#pstrip")), pstripDisplay: cs(document.querySelector("#pstrip")).display,
    freezeInDisplay: cs(fi).display, classes: document.documentElement.className };
});
const dragSelect = async (page, sel) => {
  await page.evaluate(() => getSelection()?.removeAllRanges());
  const q = await page.locator(sel).first().evaluate(el => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const b = [...r.getClientRects()].find(x => x.width > 1) || r.getBoundingClientRect();
    return {
      x1: b.left + 1,
      x2: Math.max(b.left + 2, b.right - 1),
      y: b.top + b.height / 2
    };
  });
  await page.mouse.move(q.x1, q.y);
  await page.mouse.down();
  await page.mouse.move(q.x2, q.y, { steps: 6 });
  await page.mouse.up();
  return page.evaluate(() => getSelection()?.toString() || "");
};
const tallestFd = page => page.evaluate(() => {
  const spans = [...document.querySelectorAll(".pop .fd-s")];
  const inkH = e => {
    let t = Infinity;
    let b = -Infinity;
    for (const k of e.querySelectorAll(".katex-html, .katex-html *")) {
      const q = k.getBoundingClientRect();
      if (q.width && q.height) {
        t = Math.min(t, q.top);
        b = Math.max(b, q.bottom);
      }
    }
    return b - t;
  };
  return spans.map((e, i) => ({ i, h: inkH(e) })).sort((a, b) => b.h - a.h)[0]?.i ?? -1;
});
try {
  await serverUp(BASE);
  const browser = await launchBrowser(pw, { args: ["--no-sandbox"], ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    await step("A @390/@1280: zero ink outside the five boxes, flow zero, fades locked, preview bottom pixel", async () => {
      for (const [w, h] of [[390, 844], [1280, 800]]) {
        const { page, ctx, errs } = await fresh(browser, w, h);
        await open(page, P_MC.code); await page.waitForSelector("#q .opt .txt .kx-scroll", { timeout: 6000 }); await settled(page, "#q");
        await page.waitForSelector("#q .choices.bento .opt[data-x] .txt", { timeout: 6000 });
        await settled(page, "#q");
        const tb = await ink(page, [".choices.bento .opt[data-x] .txt"]);
        assert.ok(tb.length > 0, `${w}: no tile .txt`);
        assert.deepEqual(badInk(tb), [], `${w} tile .txt ink outside: ${JSON.stringify(tb)}`);
        const o = await ink(page, [".opt .txt .kx-scroll"]); assert.ok(o.length > 0, `${w}: no .kx-scroll`); assert.deepEqual(badInk(o), [], `${w} kx-scroll ink outside: ${JSON.stringify(o)}`);
        await flow0(page, ".opt .txt .kx-scroll", ".opt .txt .kx-scroll{padding-block:0!important;margin-block:0!important}");
        await open(page, P_NUM.code); await page.waitForSelector("#fcard .fq", { timeout: 8000 }); await page.waitForSelector("#fcard .fm.kf-sx", { timeout: 8000 });
        const boxBefore = await page.evaluate(() => { const r = document.querySelector("#problem").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
        await page.click("#fcard .fq"); await page.waitForSelector(".pop .pop-h .katex", { timeout: 5000 }); await page.waitForSelector(".pop .fd-s .katex", { timeout: 5000 }); await settled(page, ".pop");
        const f = await page.evaluate(() => {
          const pick = { pop: document.querySelector(".pop-h.kf-sx"), fm: document.querySelector("#fcard .fm.kf-sx") };
          const sig = e => { const c = getComputedStyle(e); return [c.maskImage || c.webkitMaskImage, c.backgroundImage, e.style.getPropertyValue("--kf-l"), e.style.getPropertyValue("--kf-r")].join("|"); };
          const snap = Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, e ? sig(e) : null])); const saved = Object.values(pick).map(e => e ? e.style.cssText : "");
          for (const e of Object.values(pick)) if (e) e.style.paddingBlock = "0px";
          const noPad = Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, e ? sig(e) : null]));
          Object.values(pick).forEach((e, i) => { if (e) e.style.cssText = saved[i]; }); return { snap, noPad, names: Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, !!e])) };
        });
        assert.deepEqual(f.names, { pop: true, fm: true }, `${w}: fade targets ${JSON.stringify(f.names)}`); assert.deepEqual(f.noPad, f.snap, `${w}: padding changed a fade`);
        assert.ok(f.snap.pop && /linear-gradient/.test(f.snap.pop), `${w}: pop fade ${JSON.stringify(f.snap)}`); assert.ok(f.snap.fm && /linear-gradient/.test(f.snap.fm), `${w}: fm fade ${JSON.stringify(f.snap)}`);
        const pi = await ink(page, [".pop-h", ".fd-s"]);
        assert.equal(pi.length, 4, `${w}: pop-h+fd-s boxes ${JSON.stringify(pi)}`);
        assert.deepEqual(badInk(pi), [], `${w} pop-h/fd-s ink outside: ${JSON.stringify(pi)}`);
        await flow0(page, ".pop-h", ".pop-h{margin:0 0 var(--s2)!important;padding:0 var(--s1)!important}");
        await flow0(page, ".fd-s", ".fd-s{padding-block:0!important;margin-block:0!important}");
        await page.keyboard.press("Escape"); await page.waitForSelector(".pop", { state: "detached", timeout: 3000 });
        await flow0(page, ".preview", ".preview{margin:var(--s1) 0 0 var(--s3)!important;min-height:1.5em!important}.preview>.pvi{padding-block:0!important}");
        await page.fill("#ans", "sqrt((k*x^2)/(2*m*g*sin(theta))-x)"); await page.waitForSelector("#preview .katex", { timeout: 3000 }); await raf(page);
        const pv = await ink(page, [".preview"]); assert.deepEqual(badInk(pv), [], `${w} preview ink outside: ${JSON.stringify(pv)}`);
        const shot = await page.locator("#preview").screenshot(); writeFileSync(join(SCR, `math-cut-preview-${w}.png`), shot);
        const px = await page.evaluate(async b64 => {
          const img = new Image();
          img.src = "data:image/png;base64," + b64;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const x = c.getContext("2d");
          x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          const counts = new Map();
          for (let k = 0; k < d.length; k += 4) {
            const key = d[k] + "," + d[k + 1] + "," + d[k + 2];
            counts.set(key, (counts.get(key) || 0) + 1);
          }
          const bg = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0].split(",").map(Number);
          let n = 0;
          let b = 0;
          for (let y = 0; y < c.height; y++) {
            for (let i = 0; i < c.width; i++) {
              const k = (y * c.width + i) * 4;
              const v = Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]);
              if (v > 24) {
                n++;
                if (y >= c.height - 2) b++;
              }
            }
          }
          return { w: c.width, h: c.height, ink: n, bottom: b };
        }, shot.toString("base64"));
        assert.ok(px.ink > 20, `${w}: preview screenshot has no ink: ${JSON.stringify(px)}`); assert.equal(px.bottom, 0, `${w}: preview bottom pixel row has clipped ink: ${JSON.stringify(px)}`);
        const after = await page.evaluate(() => { const r = document.querySelector("#problem").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
        assert.deepEqual(after.map(x => +x.toFixed(2)), boxBefore.map(x => +x.toFixed(2)), `${w}: flow moved after padding`);
        await page.fill("#ans", "7"); await page.press("#ans", "Enter"); await page.waitForSelector("#fb .cluck .md .tbl", { timeout: 5000 }); await page.waitForSelector("#fb .cluck .md .katex-display", { timeout: 5000 });
        const f2 = await page.evaluate(() => {
          const pick = { disp: document.querySelector("#fb .cluck .md .katex-display"), tbl: document.querySelector("#fb .cluck .md .tbl") };
          const sig = e => { const c = getComputedStyle(e); return [c.maskImage || c.webkitMaskImage, c.backgroundImage, e.style.getPropertyValue("--kf-l"), e.style.getPropertyValue("--kf-r")].join("|"); };
          const snap = Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, e ? sig(e) : null])); const saved = Object.values(pick).map(e => e ? e.style.cssText : "");
          for (const e of Object.values(pick)) if (e) e.style.paddingBlock = "0px";
          const noPad = Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, e ? sig(e) : null]));
          Object.values(pick).forEach((e, i) => { if (e) e.style.cssText = saved[i]; }); return { snap, noPad, names: Object.fromEntries(Object.entries(pick).map(([k, e]) => [k, !!e])) };
        });
        assert.deepEqual(f2.names, { disp: true, tbl: true }, `${w}: md fade targets ${JSON.stringify(f2.names)}`); assert.deepEqual(f2.noPad, f2.snap, `${w}: padding changed md fade`); assert.ok(/gradient/.test(f2.snap.disp), `${w}: display fade ${JSON.stringify(f2.snap)}`); assert.ok(/gradient/.test(f2.snap.tbl), `${w}: table fade ${JSON.stringify(f2.snap)}`);
        await page.evaluate(() => { const c = document.querySelector("#cluck"); if (!c || c.hidden || !c.getClientRects().length) window.stemClOpen("explain", null); });
        await page.waitForSelector("#cluck .wtext .wmath .katex", { state: "visible", timeout: 8000 }); await settled(page, "#cluck");
        const wm = await ink(page, [".wtext .wmath"]); assert.ok(wm.length > 0, `${w}: no wmath`); assert.deepEqual(badInk(wm), [], `${w} wmath ink outside: ${JSON.stringify(wm)}`);
        await flow0(page, ".wtext .wmath", ".wtext .wmath{margin:20px 0!important;padding-block:0!important}.wtext>.wl:first-child{margin-top:0!important}.wtext>.wl:last-child{margin-bottom:0!important}");
        assert.deepEqual(errs, [], `${w}: page errors`); await ctx.close();
      }
    });
    await step("G space around an equation in a reply is the same as with no room added; its ink stays inside .wtext", async () => {
      // the reference = main's margins (ca257be0), room off; one real equation of the reply is cloned into each case
      const OFF = `.wtext .wmath{margin:20px 0!important;padding-block:0!important}.wtext{padding-block:0!important;margin-block:0!important}.wtext.cl-steps{margin-top:12px!important}
        .wtext .wl+.wl:not(.wgap,.wmath,.wlist,.wstep){margin-top:12px!important}.wtext .wlist{margin:var(--s2) 0!important}.wtext .wtbl{margin-bottom:var(--s3)!important}.wtext :is(.wrule,.wfig){margin:var(--s3) 0!important}.wtext .vw{margin-top:var(--s4)!important}.wtext .wstep{margin-top:var(--s3)!important}
        .wtext.wtext>.wl:first-child{margin-top:0!important}.wtext.wtext>.wl:last-child,.wtext.wtext .wsbody>:last-child{margin-bottom:0!important}`;
      for (const [w, h] of [[390, 844], [1280, 800]]) {
        const { page, ctx, errs } = await fresh(browser, w, h);
        await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: `$$${T1}$$\n\nWords.\n\n\`\`\`openui\n${VIEW}\n\`\`\`\n\nWords.` }));
        await open(page, P_NUM.code); await page.fill("#ans", "7"); await page.press("#ans", "Enter"); await page.waitForSelector("#fb .cluck", { timeout: 5000 });
        await page.evaluate(() => window.stemClOpen("explain", null)); await page.waitForSelector("#cluck .wtext .wmath .katex", { state: "visible", timeout: 8000 }); await page.waitForSelector("#cluck .wtext .wfig .vw svg", { timeout: 8000 }); await settled(page, "#cluck");
        const r = await page.evaluate(OFF => {
          const eq = `<div class="wl wmath">${document.querySelector("#cluck .wtext .weq").outerHTML}</div>`, P = '<div class="wl">words</div>', st = b => `<div class="wl wstep"><span class="wnum">1</span><div class="wsbody"><div class="wstitle">t</div>${b}</div></div>`;
          const near = { paragraph: P, "blank line": '<div class="wl wgap"></div>', list: '<ul class="wl wlist"><li>one</li></ul>', table: '<div class="wl wtbl"><table><tbody><tr><td>1</td></tr></tbody></table></div>', rule: '<hr class="wrule">', figure: '<div class="fig wfig"><svg width="100" height="50"></svg></div>', "real view": document.querySelector("#cluck .wtext .wfig").outerHTML, step: st(P) };
          const cases = { "end of a step": P + st(P + eq) + st(eq) + P, "first in the reply": eq + P, "last in the reply": P + eq, "last in the last step": P + st(P + eq), "only one equation": eq };
          for (const [k, x] of Object.entries(near)) cases[k] = P + x + eq + x + P;
          const css = document.createElement("style"); css.textContent = OFF; const out = [];
          for (const [k, html] of Object.entries(cases)) for (const cls of ["wtext", "wtext cl-steps"]) {
            const host = document.createElement("div"); host.style.cssText = "position:absolute;left:0;top:0;width:340px"; host.innerHTML = `<p style="margin:0">before</p><div class="${cls}">${html}</div><p style="margin:0">after</p>`; document.body.append(host);
            const box = host.children[1], top = host.getBoundingClientRect().top, read = () => [...host.querySelectorAll(".weq, .wl:not(.wmath), .wrule, .wfig > svg, .wfig .vw-slot, .wstitle, p")].map(e => e.getBoundingClientRect().top - top);
            const cur = read(), b = box.getBoundingClientRect(); let cut = 0;
            if (cls === "wtext") for (const e of box.querySelectorAll(".katex-html, .katex-html *")) { const q = e.getBoundingClientRect(); if (q.width && q.height) cut = Math.max(cut, b.top - q.top, q.bottom - b.bottom); }
            document.head.append(css); const base = read(); css.remove(); host.remove();
            out.push({ k: k + (cls === "wtext" ? "" : " (peek)"), moved: +Math.max(...cur.map((x, i) => Math.abs(x - base[i]))).toFixed(2), cut: +cut.toFixed(2) });
          }
          return out;
        }, OFF);
        const bad = r.filter(x => x.moved > 0.2 || x.cut > 0.25); assert.equal(r.length, 26); assert.deepEqual(bad, [], `${w}: ${bad.map(x => `${x.k} moved ${x.moved} cut ${x.cut}`).join("; ")}`);
        assert.deepEqual(errs, [], `${w}: page errors`); await ctx.close();
      }
    });
    await step("B @320/@390: long display-math hint card stays in column and scrolls; inline probe logged only", async () => {
      for (const [w, h] of [[320, 800], [390, 844]]) {
        const { page, ctx, errs } = await fresh(browser, w, h, { check: b => b.answer === "8" ? { verdict: "wrong", triesLeft: 0, hint: INLINE_HINT } : { verdict: "wrong", triesLeft: 1, hint: DISPLAY_HINT } });
        await open(page, P_NUM.code); await page.fill("#ans", "7"); await page.press("#ans", "Enter");
        await page.waitForSelector("#fb .cluck .md .katex-display .katex", { timeout: 5000 }); await settled(page, "#fb");
        const g = await page.evaluate(() => { const fb = document.querySelector("#fb"), card = fb.querySelector(".cluck"), d = card.querySelector(".md .katex-display"), R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, t: r.top, b: r.bottom }; };
          d.scrollLeft = 99999; const max = d.scrollLeft; d.scrollLeft = 0; return { fb: R(fb), card: R(card), d: R(d), ox: getComputedStyle(d).overflowX, max, dsw: d.scrollWidth, dcw: d.clientWidth, vw: innerWidth, pageW: document.documentElement.scrollWidth }; });
        assert.ok(g.card.w <= g.fb.w + 1, `${w}: hint card ${g.card.w} > fb ${g.fb.w}`); assert.ok(g.card.l >= -0.5 && g.card.r <= g.vw + 0.5 && g.d.r <= g.card.r + 0.5, `${w}: hint card/scroll runs off screen ${JSON.stringify(g)}`);
        assert.ok(g.dsw <= g.dcw + 1 || (/auto|scroll/.test(g.ox) && g.max > 0), `${w}: display formula neither fits nor scrolls: ${JSON.stringify(g)}`);
        assert.deepEqual(errs, [], `${w}: page errors`); await ctx.close();
        const q = await fresh(browser, w, h, { check: () => ({ verdict: "wrong", triesLeft: 1, hint: INLINE_HINT }) });
        await open(q.page, P_NUM.code); await q.page.fill("#ans", "8"); await q.page.press("#ans", "Enter");
        await q.page.waitForSelector("#fb .cluck .md .katex", { timeout: 5000 }); await settled(q.page, "#fb");
        const p = await q.page.evaluate(() => { const card = document.querySelector("#fb .cluck"), md = card.querySelector(".md"), k = [...md.querySelectorAll(".katex")].find(e => !e.closest(".katex-display")), cr = card.getBoundingClientRect(); let maxR = k.getBoundingClientRect().right; for (const e of k.querySelectorAll(".katex-html, .katex-html *")) { const r = e.getBoundingClientRect(); if (r.width && r.height) maxR = Math.max(maxR, r.right); } return { cardW: +cr.width.toFixed(1), maxR: +maxR.toFixed(1), cardR: +cr.right.toFixed(1), mdR: +md.getBoundingClientRect().right.toFixed(1), cut: maxR > cr.right + 1 }; });
        if (p.cut) { const line = `FINDING (not asserted): long inline $...$ hint runs past the card at ${w}: ${JSON.stringify(p)}; source app.js md() inline branch app.js:321/339 wraps it in .mx, white-space:nowrap app.css:444, no scroll box; no fix made.`; console.log(line); writeFileSync(join(SCR, "math-cut-inline-finding.txt"), line + "\n"); }
        assert.deepEqual(q.errs, [], `${w}: inline page errors`); await q.ctx.close();
      }
    });
    await step("C 1280: scroller starts below Question title line, scrolls column only, thumb stays on hover", async () => {
      const { page, ctx, errs } = await fresh(browser, 1280, 800); await open(page, P_TALL.code);
      const g0 = await geo(page); assert.equal(g0.scroller, "freezeIn", `scroller is ${g0.scroller}: ${JSON.stringify(g0.scrollers)}`);
      assert.ok(g0.track.width > 0, `no classic scrollbar width: ${JSON.stringify(g0.track)}`); assert.ok(g0.track.top >= g0.titleBottom - 0.5, `scrollbar starts in title line: top ${g0.track.top} vs title bottom ${g0.titleBottom}`);
      const q = await page.locator("#freezeIn").boundingBox(); await page.mouse.move(q.x + q.width / 2, q.y + 60); for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 200);
      await page.waitForFunction(() => { const fi = document.querySelector("#freezeIn"); return fi.scrollTop > 0; }, null, { timeout: 4000 }); await raf(page);
      const g1 = await geo(page); assert.ok(g1.scrollTop > 0, "column did not scroll"); assert.equal(g1.scrollY, 0, "page scrolled"); assert.ok(g1.track.top >= g1.titleBottom - 0.5, "scrolled scrollbar in title line");
      assert.ok(opaque(g1.color), "thumb not visible on hover: " + g1.color);
      await page.mouse.move(q.x + q.width / 2, g1.titleBottom - 6); await page.mouse.wheel(0, -120);   // over the title row, above the scroller
      await page.waitForFunction(t => document.querySelector("#freezeIn").scrollTop < t, g1.scrollTop, { timeout: 4000 });
      assert.deepEqual(errs, []); await ctx.close();
    });
    await step("C after Submit: hover, scroll, move mouse away, press Enter: thumb stays out of title", async () => {
      const { page, ctx, errs } = await fresh(browser, 1280, 800, { check: b => b.answer === "6" ? { verdict: "correct", triesLeft: 1 } : { verdict: "wrong", triesLeft: 1, hint: "Synthetic hint." } });
      await open(page, P_TALL.code); const g0 = await geo(page); assert.equal(g0.scroller, "freezeIn", `scroller is ${g0.scroller}: ${JSON.stringify(g0.scrollers)}`);
      const q0 = await page.locator("#freezeIn").boundingBox(); await page.mouse.move(q0.x + q0.width / 2, q0.y + 60); for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 200);
      await page.waitForFunction(() => document.querySelector("#freezeIn").scrollTop > 0, null, { timeout: 4000 }); await page.mouse.move(2, 2);
      await page.fill("#ans", "5"); await page.press("#ans", "Enter"); await page.waitForSelector("#fb .cluck", { timeout: 5000 }); await raf(page);
      const g1 = await geo(page); assert.ok(opaque(g1.color), `after Submit mouse away: thumb hidden ${JSON.stringify({ color: g1.color, scroller: g1.scroller, active: await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName) })}`); assert.ok(g1.track.top >= g1.titleBottom - 0.5, `after Submit scrollbar in title line ${JSON.stringify(g1.track)} ${g1.titleBottom}`);
      assert.deepEqual(errs, []); await ctx.close();
      const h = await fresh(browser, 1280, 800, { check: () => ({ verdict: "wrong", triesLeft: 1, hint: "Synthetic hint." }) }); await open(h.page, P_TALL.code);
      const b = await h.page.locator("#freezeIn").boundingBox(); await h.page.mouse.move(b.x + b.width / 2, b.y + 60); for (let i = 0; i < 8; i++) await h.page.mouse.wheel(0, 200);
      await h.page.waitForFunction(() => document.querySelector("#freezeIn").scrollTop > 0, null, { timeout: 4000 });
      await h.page.fill("#ans", "5"); await h.page.press("#ans", "Enter"); await h.page.waitForSelector("#fb .cluck", { timeout: 5000 }); await raf(h.page);
      const gh = await geo(h.page); assert.ok(opaque(gh.color), `after Submit pointer left on column: thumb hidden ${JSON.stringify({ color: gh.color, scroller: gh.scroller })}`); assert.ok(gh.track.top >= gh.titleBottom - 0.5, `hover Submit scrollbar in title line ${JSON.stringify(gh.track)}`);
      assert.deepEqual(h.errs, []); await h.ctx.close();
    });
    await step("C mouse Submit: a visible bar stays when the pointer leaves, a hidden one stays hidden, pointer back in and out hides it", async () => {
      const bad = [];
      for (const [name, prob, key, seen] of [["typed answer", P_TALL, "#ansGo", true], ["choice tile", P_TALL_MC, "#mcGo", true], ["choose-all", P_TALL_ALL, "#mcGo", true], ["not visible before", P_TALL, "#ansGo", false]]) {
        const { page, ctx, errs } = await fresh(browser, 1280, 800, { check: () => ({ verdict: "wrong", triesLeft: 1, hint: "Synthetic hint." }) }); await open(page, prob.code);
        const shown = async () => { await raf(page); return opaque((await geo(page)).color); }, q = await page.locator("#freezeIn").boundingBox();
        if (prob.type === "mc") await page.locator("#q .opt").nth(1).click(); else await page.fill("#ans", "5");
        const graded = page.waitForResponse("**/check"); if (seen) await page.click(`#q ${key}`);
        else { await page.evaluate(() => document.activeElement.blur()); await page.mouse.move(2, 2); assert.equal(await shown(), false, "bar visible before Submit"); await page.locator(`#q ${key}`).evaluate(e => e.click()); }
        await graded; await page.waitForFunction(() => !document.documentElement.hasAttribute("data-check-live"), null, { timeout: 5000 }); await settled(page, "#freeze"); await page.mouse.move(2, 2);
        const focus = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        if (await shown() !== seen) bad.push(`${name}: bar ${seen ? "gone" : "appeared"} after Submit, focus on ${focus}`);
        if (name === "typed answer") {   // still kept here: another question starts without it
          await open(page, P_POP2.code); await open(page, prob.code); await page.evaluate(() => document.activeElement.blur()); if (await shown()) bad.push("another question opened with the bar kept");
        } else {
          await page.mouse.move(q.x + 40, q.y + 60); if (!await shown()) bad.push(`${name}: no bar on hover`);
          await page.mouse.move(2, 2); if (focus === "BODY" && await shown()) bad.push(`${name}: bar still there after the pointer came back and left`);
        }
        assert.deepEqual(errs, []); await ctx.close();
      }
      assert.deepEqual(bad, [], bad.join("; "));
    });
    await step("C modes: 820px touch dock-bottom and forced mt-r0 strip keep their layout", async () => {
      const t = await fresh(browser, 820, 800, { touch: true }); await open(t.page, P_TALL.code);
      const g = await geo(t.page); assert.ok(/side/.test(g.classes) && /dock-bottom/.test(g.classes), "not touch side+dock-bottom: " + g.classes); assert.equal(g.scroller, "freezeIn", `touch scroller ${g.scroller}`); assert.ok(g.track.top >= g.titleBottom - 0.5, `touch scrollbar in title line ${g.track.top}/${g.titleBottom}`); await t.ctx.close();
      const m = await fresh(browser, 1280, 800); await open(m.page, P_TALL.code);
      await m.page.evaluate(() => { document.documentElement.classList.add("mt-r0"); document.querySelector("#pstrip").hidden = false; }); await raf(m.page);
      const g2 = await geo(m.page); assert.equal(g2.pstripDisplay, "grid", "pstrip hidden in forced mt-r0"); assert.equal(g2.freezeInDisplay, "none", "freezeIn visible in forced mt-r0");
      assert.ok(g2.pstrip.w > 40 && g2.pstrip.h > 100, `pstrip box ${JSON.stringify(g2.pstrip)}`); assert.ok(g2.freeze.w >= 50 && g2.freeze.w <= 54, `freeze strip width ${g2.freeze.w}`); await m.ctx.close();
    });
    await step("D: v7 popover has border 0, four 16px radii, --shadow-3; POPOVER.md matches", async () => {
      const d = await fresh(browser, 390, 844); await open(d.page, P_NUM.code); await d.page.waitForSelector("#fcard .fq", { timeout: 8000 });
      await d.page.click("#fcard .fq"); await d.page.waitForSelector(".pop", { timeout: 5000 }); await settled(d.page, ".pop");
      const s = await d.page.evaluate(() => { const p = document.querySelector(".pop"), cs = getComputedStyle(p), e = document.createElement("i"); e.style.boxShadow = "var(--shadow-3)"; document.body.append(e); const want = getComputedStyle(e).boxShadow; e.remove();
        return { border: cs.borderTopWidth, radii: ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"].map(k => cs[k]), shadow: cs.boxShadow, want }; });
      await d.ctx.close();
      assert.equal(s.border, "0px", "popover border " + s.border); assert.deepEqual(s.radii, ["16px", "16px", "16px", "16px"], "popover radii " + JSON.stringify(s.radii)); assert.equal(s.shadow, s.want, "popover shadow is not --shadow-3: " + s.shadow);
      const doc = (await import("node:fs")).readFileSync(join(ROOT, "docs/design/POPOVER.md"), "utf8");
      assert.match(doc, /surface \|.*--r-surface.*16px.*--shadow-3/); assert.match(doc, /flag off:.*radius 6px/);
    });
    await step("E AC3: tile edge taps hit/select their own tile; popover lines above and below tall .fd-s stay selectable", async () => {
      for (const [w, h] of [[390, 844], [1280, 800]]) {
        const { page, ctx, errs } = await fresh(browser, w, h);
        await open(page, P_MC.code);
        await page.waitForSelector("#q .choices.bento .opt[data-x] .txt", { timeout: 6000 });
        await settled(page, "#q");
        const tiles = page.locator("#q .choices.bento .ch > .opt");
        const n = await tiles.count();
        const dx = await page.evaluate(() => [...document.querySelectorAll("#q .choices.bento .ch > .opt")].findIndex(o => o.hasAttribute("data-x")));
        assert.ok(n >= 2, `${w}: need 2+ tiles`);
        for (let i = 0; i < n; i++) {
          const tile = tiles.nth(i);
          await tile.scrollIntoViewIfNeeded();
          const r = await tile.evaluate(el => {
            const b = el.getBoundingClientRect();
            return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, l: b.left + 2, r: b.right - 2, t: b.top + 2, b: b.bottom - 2 };
          });
          const hits = await page.evaluate(({ r, i }) => {
            const ts = [...document.querySelectorAll("#q .choices.bento .ch > .opt")];
            const out = {};
            const pts = [["left", r.l, r.cy], ["right", r.r, r.cy], ["top", r.cx, r.t], ["bottom", r.cx, r.b]];
            for (const [k, x, y] of pts) {
              const el = document.elementFromPoint(x, y);
              const o = el && el.closest(".opt");
              out[k] = { x: +x.toFixed(1), y: +y.toFixed(1), idx: o ? ts.indexOf(o) : -1 };
            }
            return out;
          }, { r, i });
          for (const [k, q] of Object.entries(hits)) {
            assert.equal(q.idx, i, `${w}: tile ${i} ${k} edge 2px inside hits tile ${q.idx} (${JSON.stringify(q)})`);
          }
        }
        const target = dx === 0 ? 1 : 0;
        const tt = tiles.nth(target);
        await tt.scrollIntoViewIfNeeded();
        const pt = await tt.evaluate(el => {
          const b = el.getBoundingClientRect();
          return { x: b.right - 2, y: b.top + b.height / 2 };
        });
        await page.mouse.click(pt.x, pt.y);
        await raf(page);
        const checked = await page.evaluate(() => [...document.querySelectorAll("#q .choices.bento .ch > .opt")].map((o, i) => o.getAttribute("aria-checked") === "true" ? i : -1).filter(i => i >= 0));
        assert.deepEqual(checked, [target], `${w}: edge click selected ${JSON.stringify(checked)} not neighbour ${target}`);
        await open(page, P_NUM.code);
        await page.waitForSelector("#fcard .fq", { timeout: 8000 });
        await page.click("#fcard .fq");
        await page.waitForSelector(".pop .fd-sym .fd-s .katex", { timeout: 5000 });
        await settled(page, ".pop");
        assert.equal(await tallestFd(page), 1, `${w}: case 1 tallest .fd-s row`);
        const want1 = await page.locator(".pop .fd-sym li:nth-child(1) .fd-m").evaluate(el => el.textContent.trim());
        const got1 = (await dragSelect(page, ".pop .fd-sym li:nth-child(1) .fd-m")).replace(/\s+/g, " ");
        assert.ok(got1.includes(want1), `${w}: popover line above tall .fd-s not selectable: got ${JSON.stringify(got1)} want ${JSON.stringify(want1)}`);
        const want1Formula = await page.locator(".pop .fd-sym li:nth-child(1) .fd-s .katex-html").evaluate(el => el.textContent.trim());
        const got1Formula = (await dragSelect(page, ".pop .fd-sym li:nth-child(1) .fd-s .katex-html")).replace(/\s+/g, " ");
        assert.ok(got1Formula.includes(want1Formula), `${w}: popover formula above tall .fd-s not selectable: got ${JSON.stringify(got1Formula)} want ${JSON.stringify(want1Formula)}`);
        const wantBelow = await page.locator(".pop .fd-sym li:nth-child(3) .fd-m").evaluate(el => el.textContent.trim());
        const gotBelow = (await dragSelect(page, ".pop .fd-sym li:nth-child(3) .fd-m")).replace(/\s+/g, " ");
        assert.ok(gotBelow.includes(wantBelow), `${w}: popover line below tall .fd-s not selectable: got ${JSON.stringify(gotBelow)} want ${JSON.stringify(wantBelow)}`);
        const wantBelowFormula = await page.locator(".pop .fd-sym li:nth-child(3) .fd-s .katex-html").evaluate(el => el.textContent.trim());
        const gotBelowFormula = (await dragSelect(page, ".pop .fd-sym li:nth-child(3) .fd-s .katex-html")).replace(/\s+/g, " ");
        assert.ok(gotBelowFormula.includes(wantBelowFormula), `${w}: popover formula below tall .fd-s not selectable: got ${JSON.stringify(gotBelowFormula)} want ${JSON.stringify(wantBelowFormula)}`);
        await page.keyboard.press("Escape");
        await page.waitForSelector(".pop", { state: "detached", timeout: 3000 });
        await open(page, P_POP2.code);
        await page.waitForSelector("#fcard .fq", { timeout: 8000 });
        await page.click("#fcard .fq");
        await page.waitForSelector(".pop .fd-sym .fd-s .katex", { timeout: 5000 });
        await settled(page, ".pop");
        assert.equal(await tallestFd(page), 0, `${w}: case 2 tallest .fd-s row`);
        const want2 = await page.locator(".pop .pop-t").evaluate(el => el.textContent.trim());
        const got2 = (await dragSelect(page, ".pop .pop-t")).replace(/\s+/g, " ");
        assert.ok(got2.includes(want2), `${w}: popover line above first tall .fd-s not selectable: got ${JSON.stringify(got2)} want ${JSON.stringify(want2)}`);
        const want2Below = await page.locator(".pop .fd-sym li:nth-child(2) .fd-m").evaluate(el => el.textContent.trim());
        const got2Below = (await dragSelect(page, ".pop .fd-sym li:nth-child(2) .fd-m")).replace(/\s+/g, " ");
        assert.ok(got2Below.includes(want2Below), `${w}: popover line below first tall .fd-s not selectable: got ${JSON.stringify(got2Below)} want ${JSON.stringify(want2Below)}`);
        assert.deepEqual(errs, [], `${w}: page errors`);
        await ctx.close();
      }
    });
    await step("F resize 1280 scrolled -> 390 -> 1280: scrolled/clipped match a fresh page at the same scroll position", async () => {
      const cls = p => p.evaluate(() => {
        const fi = document.querySelector("#freezeIn");
        return {
          scrolled: document.documentElement.classList.contains("scrolled"),
          clipped: document.querySelector("#freeze").classList.contains("clipped"),
          y: scrollY,
          fi: fi.scrollTop
        };
      });
      const freshAt = async (vp, pos) => {
        const { ctx, page } = await fresh(browser, vp.width, vp.height);
        await open(page, P_TALL.code);
        await page.evaluate(([y, fi]) => {
          scrollTo(0, y);
          document.querySelector("#freezeIn").scrollTop = fi;
        }, [pos.y, pos.fi]);
        await raf(page);
        const out = await cls(page);
        await ctx.close();
        return out;
      };
      const { page, ctx, errs } = await fresh(browser, 1280, 800);
      await open(page, P_TALL.code);
      const max = await page.evaluate(() => {
        const fi = document.querySelector("#freezeIn");
        return fi.scrollHeight - fi.clientHeight;
      });
      assert.ok(max > 4, `1280 column does not scroll: max ${max}`);
      await page.evaluate(() => {
        const fi = document.querySelector("#freezeIn");
        fi.scrollTop = Math.floor((fi.scrollHeight - fi.clientHeight) / 2);
      });
      await raf(page);
      let a = await cls(page);
      let f = await freshAt({ width: 1280, height: 800 }, a);
      assert.deepEqual({ s: a.scrolled, c: a.clipped }, { s: f.scrolled, c: f.clipped }, `1280 start: actual ${JSON.stringify(a)} fresh ${JSON.stringify(f)}`);
      assert.deepEqual([a.scrolled, a.clipped], [true, true], `1280 start not scrolled+clipped: ${JSON.stringify(a)}`);
      for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
        await page.setViewportSize(vp);
        await raf(page);
        await raf(page);
        a = await cls(page);
        f = await freshAt(vp, a);
        assert.deepEqual({ s: a.scrolled, c: a.clipped }, { s: f.scrolled, c: f.clipped }, `${vp.width}: actual ${JSON.stringify(a)} fresh ${JSON.stringify(f)}`);
      }
      assert.deepEqual(errs, [], "page errors");
      await ctx.close();
    });
  } finally { await browser.close(); }
} finally { srv.kill(); }
console.log(failures ? `${failures} FAIL` : "math-cut: all ok");
process.exit(failures ? 1 : 0);
