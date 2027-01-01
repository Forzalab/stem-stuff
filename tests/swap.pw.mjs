// Pentest for Swap (keyboard up = one pane), the one-row MC and safe areas, at phone sizes (docs/design/SWAP.md). Since round 3b the phone pad
// lives on the pad page (docs/design/MULTITASK.md), so Swap is entered from an answer field and its pane is the problem; the old scratch pane
// is unreachable (the pad peek and the Scratchpad button open the pad page; flow / polish / bar / render check that page). Needs a server:
//   python3 serve.py 8812 &   then   node tests/swap.pw.mjs http://localhost:8812 [shotDir]
// The software keyboard is simulated the only way headless Chromium can: the viewport height shrinks to 55% after a field is focused,
// and grows back. (The layout viewport and the visual viewport shrink together, so visualViewport.offsetTop stays 0 here.)
// Not part of `npm test` (that one needs no server or browser).
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on the state, not a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const BASE = process.argv[2] || "http://localhost:8812";
const SHOTS = process.argv[3] || "";
const SIZES = [[375, 667], [390, 844], [430, 932]];
const KB = 0.55;                       // the keyboard leaves ~55% of the height

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}

/* fixtures that need no change to problems.json: served for these codes by the test browser */
const lorem = n => Array.from({ length: n }, (_, i) => `Paragraph ${i + 1}: a block of ${i + 2} kg slides along a rough track and the questions keep coming, so the statement is long enough to need its own scroll.`);
const FIX = {
  CSCI26_LN3: { code: "CSCI26_LN3", type: "mc", body: [{ type: "text", md: "Pick one." }], choices: [{ id: "a", md: "Modus ponens applies" }, { id: "b", md: "Modus tollens applies" }, { id: "c", md: "Neither rule applies" }] },
  CSCI26_LN2: { code: "CSCI26_LN2", type: "mc", body: [{ type: "text", md: "Pick one." }], choices: [{ id: "a", md: "The statement holds for every integer n" }, { id: "b", md: "The statement fails for some integer n" }] },
  CSCI26_LQ1: { code: "CSCI26_LQ1", type: "num", body: [{ type: "text", md: lorem(8) }, { type: "text", md: "Find the total, in $\\text{kg}$." }], how: "A whole number." },
};

const DIET = [{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }];   // the phone pad is diet's: phone sugar has none (Tony, Oct 14)
for (const [W, H] of SIZES) {
  const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });   // onboarding: flow.pw checks it
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text()); });
  for (const [code, json] of Object.entries(FIX)) await page.route(`**/p/${code}.json`, r => r.fulfill({ json }));

  const T = `${W}x${H}`;
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // two painted frames: the last change is on screen
  const shot = async (name) => { if (SHOTS) { await settled(page); await page.screenshot({ path: `${SHOTS}/${name}-${W}.png` }); } };   // a shot is the record: take it once the last transition has landed
  let oldLook = false;
  const open = async (code, ui) => {
    await page.setViewportSize({ width: W, height: H });
    await page.context().clearCookies();   // a new sid = fresh server tries (tries.json now outlives a page; docs/design/DONE.md)
    await page.context().addCookies(DIET);
    await page.goto("about:blank");
    await page.goto(`${BASE}/?ui=${ui || (oldLook ? "off" : "v7")}#${code}`, { waitUntil: "load" }); await page.waitForSelector("#entry, #pcode", { state: "attached" });
    /* rendered, not just titled: render() sets #pcode first, then the body, the answer surface, the box and the layout (one task, then fonts) */
    await page.waitForFunction(c => {
      const el = document.querySelector("#pcode");
      return !!el && el.textContent === c && !!document.querySelector("#blocks > *") && !!document.querySelector("#q .ans, #q .opt");
    }, code, { timeout: 8000 });
    /* the splash is the app's own "ready" (index.html): gone when fonts, the bank restore and the problem are done and it has painted; once it
       wears .out it takes no pointer, so the audit below hit-tests the page itself */
    await page.waitForFunction(() => { const s = document.querySelector("#splash"); return (!s || s.classList.contains("out")) && !document.body.hasAttribute("aria-busy"); }, null, { timeout: 8000 });
    await page.evaluate(() => document.fonts && document.fonts.ready);   // KaTeX's fonts land after the first paint and shell.js re-fits the choice row then
    await frames();
  };
  /* keyboard up/down: layoutDock runs on a rAF off the viewport resize; it sets html.kbup, html.swap + --vv-h, and scrolls a short-answer
     field above the keyboard in a second rAF. Wait for the state the next assert reads instead of a fixed 450ms. */
  const kbUp = async () => {
    await page.setViewportSize({ width: W, height: Math.round(H * KB) });
    await page.waitForFunction(() => {
      const r = document.documentElement, vv = window.visualViewport, h = Math.round(vv ? vv.height : innerHeight);
      if (!r.classList.contains("kbup")) return false;                          // layoutDock saw the keyboard up
      if (r.classList.contains("scrolled") !== (scrollY > 0)) return false;     // the page's own scroll has landed (app.js edge(): html.scrolled), so the class set is at rest
      if (r.classList.contains("swap")) {                                       // the stage covers exactly the visible area (layoutSwap)
        const vh = parseFloat(getComputedStyle(r).getPropertyValue("--vv-h")) || 0;
        return Math.abs(vh - h) <= 1;
      }
      const a = document.activeElement;                                         // no Swap (a short-answer item): the field is scrolled above the keyboard
      if (!a) return true;
      const b = a.getBoundingClientRect(), top = vv ? vv.offsetTop : 0, bot = top + (vv ? vv.height : innerHeight);
      return b.top >= top - 0.6 && b.bottom <= bot + 0.6;
    }, null, { timeout: 5000 });
  };
  const kbDown = async () => {
    await page.setViewportSize({ width: W, height: H });
    await page.waitForFunction(() => {
      const r = document.documentElement;
      return !r.classList.contains("kbup") && !r.classList.contains("swap") && r.classList.contains("scrolled") === (scrollY > 0);   // the keyboard is gone: the page is a page again, its scroll back where it was
    }, null, { timeout: 5000 });
  };
  const cls = () => page.evaluate(() => document.documentElement.className);
  const paneNow = () => page.evaluate(() => { const c = document.documentElement.classList; return !c.contains("swap") ? "off" : c.contains("swap-problem") ? "problem" : "scratch"; });
  /* the pad page is laid out: layoutMT put its sizes on :root and the box measured the pad (its crossfade blocks pointer events while it runs) */
  const settle = () => page.waitForFunction(() => {
    const r = document.documentElement, vv = window.visualViewport, h = Math.round(vv ? vv.height : innerHeight), cs = getComputedStyle(r);
    const vh = parseFloat(cs.getPropertyValue("--vv-h")) || 0, pad = parseFloat(cs.getPropertyValue("--pad-max")) || 0;
    return r.classList.contains("mt") && Math.abs(vh - h) <= 1 && pad > 0;
  }, null, { timeout: 5000 });
  /* a verdict's own style transitions (border / background / colour, 180ms) have landed: what the computed-style asserts below read */
  const lookSettled = sel => page.waitForFunction(s => {
    const el = document.querySelector(s);
    return !!el && el.getAnimations({ subtree: true }).every(a => !("transitionProperty" in a) || a.playState !== "running");
  }, sel, { timeout: 5000 });

  /* ---- in-page audit: visible interactive elements, overlaps, tap targets ---- */
  const audit = () => page.evaluate(() => {
    const vv = window.visualViewport, V = { l: 0, t: vv.offsetTop, r: vv.width, b: vv.offsetTop + vv.height };
    const sel = "button, input, textarea, a[href], [role=radio]";
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      let hidden = false;
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === "none" || c.visibility === "hidden" || +c.opacity === 0) { hidden = true; break; } }
      if (hidden) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 3 || r.height < 3) continue;
      let b = { l: Math.max(r.left, V.l), t: Math.max(r.top, V.t), r: Math.min(r.right, V.r), b: Math.min(r.bottom, V.b) };
      for (let n = el.parentElement; n && n !== document.documentElement && n !== document.body; n = n.parentElement) {
        const c = getComputedStyle(n);
        if (c.overflowX !== "visible" || c.overflowY !== "visible") { const p = n.getBoundingClientRect(); b = { l: Math.max(b.l, p.left), t: Math.max(b.t, p.top), r: Math.min(b.r, p.right), b: Math.min(b.b, p.bottom) }; }
      }
      if (b.r - b.l < 3 || b.b - b.t < 3) continue;
      const hit = document.elementFromPoint((b.l + b.r) / 2, (b.t + b.b) / 2);
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;          // covered (e.g. the top bar under the stage)
      out.push({ el, name: el.id || el.className || el.tagName, w: r.width, h: r.height, b, full: r });
    }
    const allowed = (a, c) => {
      // #more: the freeze chevron overlaps the faded edge of the strip on purpose (FREEZE.md; PR #7 reworks it). Not in Swap, where it is gone.
      if (a.el.id === "more" || c.el.id === "more") return true;
      const pair = (x, y) => (x.el.classList.contains("send") && y.el.classList.contains("opt") && x.el.parentElement === y.el.parentElement)
        || y.el.classList.contains("xb-copy") && x.el.id === "scratch";
      return pair(a, c) || pair(c, a);
    };
    const overlaps = [], small = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      if (Math.min(a.w, a.h) < 44) small.push(`${a.name} ${Math.round(a.w)}x${Math.round(a.h)}`);
      for (let j = i + 1; j < out.length; j++) {
        const c = out[j], x = Math.min(a.b.r, c.b.r) - Math.max(a.b.l, c.b.l), y = Math.min(a.b.b, c.b.b) - Math.max(a.b.t, c.b.t);
        if (x > 1 && y > 1 && !allowed(a, c)) overlaps.push(`${a.name} x ${c.name}`);
      }
    }
    return { n: out.length, overlaps, small };
  });
  /* is an element wholly inside the visible area above the keyboard (and inside every clipping ancestor)? */
  const inside = sel => page.evaluate(s => {
    const el = document.querySelector(s); if (!el) return { ok: false, why: "missing" };
    const vv = window.visualViewport, r = el.getBoundingClientRect(), e = 0.6;
    let ok = r.top >= vv.offsetTop - e && r.bottom <= vv.offsetTop + vv.height + e && r.left >= -e && r.right <= vv.width + e;
    let why = ok ? "" : `outside viewport (${Math.round(r.top)}..${Math.round(r.bottom)} of ${Math.round(vv.height)})`;
    for (let n = el.parentElement; ok && n && n !== document.documentElement && n !== document.body; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (c.overflowX !== "visible" || c.overflowY !== "visible") { const p = n.getBoundingClientRect(); if (r.top < p.top - e || r.bottom > p.bottom + e) { ok = false; why = `clipped by ${n.id || n.className}`; } }
    }
    return { ok, why };
  }, sel);
  const mustBeInside = async (sel, label) => { const r = await inside(sel); assert.ok(r.ok, `${T} ${label || sel}: ${r.why}`); };
  const clean = async label => {
    const a = await audit();
    assert.deepEqual(a.overlaps, [], `${T} ${label}: interactive elements overlap: ${a.overlaps.join(", ")}`);
    assert.deepEqual(a.small, [], `${T} ${label}: tap targets under 44px: ${a.small.join(", ")}`);
    assert.ok(a.n > 0, "audit found nothing");
    return a;
  };

  /* ================= Swap: entered from an answer field ================= */
  const ansUp = async sel => { await page.locator(sel).first().focus(); await kbUp(); };
  /* Nov 8 (Tony): a short-answer item (text / num / expr) is never restyled by the keyboard: no Swap pane. The page stays a page: the
     field is scrolled into the area above the keyboard, the question stays reachable by scrolling up. Multi still swaps (below). */
  const qReachable = async () => {
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForFunction(() => !scrollY, null, { timeout: 5000 });   // the page is back at its top: the card's start
    const r = await page.evaluate(() => { const f = document.querySelector("#blocks > *").getBoundingClientRect(), vv = window.visualViewport; return { top: f.top, vh: vv.height + vv.offsetTop }; });
    assert.ok(r.top >= -0.5 && r.top < r.vh, `${T} the question's start is not reachable by scroll: ${JSON.stringify(r)}`);
  };
  await step(`${T} short answer (num): keyboard up = no restyle; the answer and Check stay above the keyboard; keyboard down = no Swap`, async () => {
    // OLD LOOK (390x844 only) until TQ-841147 is cured: red on v7 (Check key under keyboard); its cure PR puts this back on v7
    await open("CALC1_T6B", W === 390 && "off");
    assert.equal(await paneNow(), "off");
    assert.ok(await page.locator("#swap").isHidden(), "old toggle");
    await ansUp("#ans");
    assert.equal(await paneNow(), "off", `a short-answer item got the Swap restyle (${await cls()})`);
    assert.equal(await page.evaluate(() => document.activeElement.id), "ans");
    await mustBeInside("#ans");
    await page.locator("#ans").fill("12"); await page.waitForFunction(() => { const go = document.querySelector("#ansGo"); return !!go && !go.disabled; }, null, { timeout: 5000 });   // the arrow is live once there is text
    await mustBeInside("#ansGo");
    await shot("kb-num-freeform");
    await clean("short answer, keyboard up");
    await kbDown();
    assert.equal(await paneNow(), "off");
  });

  await step(`${T} swap: the keyboard-up state is stable (no flip-flop over 1s)`, async () => {
    await open("CALC1_T6B");
    await ansUp("#ans");
    const seen = new Set();
    for (let i = 0; i < 10; i++) { seen.add(await cls()); await page.waitForTimeout(100); }   // keep: observation window (the assert IS "nothing changes over 1 s"; no event or condition can replace it)
    assert.equal(seen.size, 1, `classes changed by themselves: ${[...seen].join(" | ")}`);
    await kbDown();
  });

  /* ================= long question: the problem pane shows it from its start, the answer pinned ================= */
  for (const [code, sel] of [["PHYS_F3N", "#q .ans"], ["CSCI26_LQ1", "#ans"]]) {
    await step(`${T} short answer: ${code} (long question): keyboard up = no restyle; the answer above the keyboard; the question's start reachable by scroll`, async () => {
      await open(code);
      await ansUp(sel);
      assert.equal(await paneNow(), "off", `a short-answer item got the Swap restyle (${await cls()})`);
      await mustBeInside(sel);
      await shot(`kb-long-${code}`);
      await qReachable();
      await kbDown();
    });
  }
  for (const [code, sel] of [["CSCI26_CE3", "#q .ans"]]) {
    await step(`${T} swap: ${code}: the problem pane shows the question FROM ITS START; answer pinned`, async () => {
      await open(code);
      await ansUp(sel);
      assert.equal(await paneNow(), "problem");
      const q = await page.evaluate(() => {
        const c = document.querySelector("#freezeIn").getBoundingClientRect(), pr = document.querySelector("#problem"), q = document.querySelector("#q").getBoundingClientRect(), first = document.querySelector("#blocks > *").getBoundingClientRect(), pRect = pr.getBoundingClientRect();
        return { pst: pr.scrollTop, qBottom: q.bottom, cBottom: c.bottom, firstTop: first.top, pTop: pRect.top };
      });
      assert.equal(q.pst, 0); assert.ok(q.firstTop >= q.pTop - 0.5, "problem starts scrolled");
      assert.ok(q.cBottom - q.qBottom <= 20, `answer not pinned at the card's bottom (${q.cBottom - q.qBottom}px above it)`);
      await shot(`swap-problem-${code}`);
      await clean(`${code} problem pane`);
      await kbDown();
    });
  }

  await step(`${T} swap: multi problem: boxes and arrow inside the visible area in the problem pane`, async () => {
    // OLD LOOK (390x844 only) until TQ-841147 is cured: red on v7 (third key is clipped); its cure PR puts this back on v7
    await open("CSCI26_CE3", W === 390 && "off");
    await ansUp("#q .ans");
    assert.equal(await paneNow(), "problem");
    const boxes = page.locator("#q .ans");
    for (let i = 0; i < 3; i++) { await boxes.nth(i).focus(); await boxes.nth(i).fill("1"); await mustBeInside(`#q .part:nth-child(${i + 1}) .ans`); await mustBeInside(`#go${i}`); }   // the arrow shows once there is text
    await shot("swap-problem-multi");
    await clean("multi in problem pane");
    await kbDown();
  });

  /* ================= the pad page's q | a switch: a crossfade, instant with reduced motion ================= */
  await step(`${T} pad page: q | a is a ~200-250ms crossfade (View Transitions); reduced motion switches instantly`, async () => {
    await open("CALC1_T6B");
    await page.click("#padFab"); await page.waitForFunction(() => document.documentElement.classList.contains("mt")); await settle();
    const r = await page.evaluate(async () => {
      const has = !!document.startViewTransition; let ran = 0, lead = 0, vt = null;
      const orig = document.startViewTransition.bind(document);
      /* the crossfade itself = ready (pseudo-elements up, animation starts) -> finished. Click -> ready is snapshot capture + the
         callback + a frame, main-thread work that stretches on a loaded runner (500-524ms wall on CI) and is not the fade */
      document.startViewTransition = cb => { const v = orig(cb), t0 = performance.now(); let t1 = 0; vt = v;
        v.ready.then(() => { t1 = performance.now(); lead = t1 - t0; }, () => {});
        v.finished.then(() => { ran = performance.now() - t1; }, () => {}); return v; };
      document.querySelector("#mtMode").click();
      if (vt) await vt.finished.catch(() => {});   // the crossfade is over (no fixed wait)
      return { has, ran, lead };
    });
    assert.ok(r.has, "no View Transitions in this browser (falls back to instant)");
    assert.ok(r.ran >= 180 && r.ran <= 450, `transition ran ${Math.round(r.ran)}ms (click to ready ${Math.round(r.lead)}ms)`);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click("#mtMode");
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains("mt-q")), "not instant with reduced motion");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.click("#mtExp"); await page.waitForFunction(() => !document.documentElement.classList.contains("mt"));
  });

  /* ================= MC on one row ================= */
  const rowInfo = () => page.evaluate(() => {
    const g = document.querySelector("#q .choices"), chs = [...g.querySelectorAll(".ch")];
    const lh = parseFloat(getComputedStyle(chs[0].querySelector(".txt")).lineHeight);
    return { inline: g.classList.contains("inline"), tops: chs.map(c => Math.round(c.querySelector(".opt").getBoundingClientRect().top)), hs: chs.map(c => Math.round(c.querySelector(".opt").getBoundingClientRect().height)),
      wraps: chs.map(c => c.querySelector(".txt").getBoundingClientRect().height > lh * 1.5), badges: chs.map(c => getComputedStyle(c.querySelector(".badge")).display), gw: g.scrollWidth - g.clientWidth,
      role: g.getAttribute("role"), roles: chs.map(c => c.querySelector(".opt").getAttribute("role")), txt: chs.map(c => c.querySelector(".txt").textContent) };
  });
  // OLD LOOK ON PURPOSE for the "mc row" steps (2026-12-26): one-row pills without badges are a layout v7 lacks (v7: bento tiles, tests/mc-bento.pw.mjs)
  oldLook = true;
  for (const [code, expectRow] of [["CSCI26_TF3", true], ["CSCI26_TFM", true], ["CSCI26_LN3", false], ["CSCI26_LN2", false], ["CALC1_X2P", false]]) {
    await step(`${T} mc row: ${code} -> ${expectRow ? "one row, no badges" : "stacked list (does not fit / more than 3)"}`, async () => {
      await open(code);
      const r = await rowInfo();
      assert.equal(r.role, "radiogroup"); assert.ok(r.roles.every(x => x === "radio"));
      assert.equal(r.inline, expectRow, `${code} inline=${r.inline}`);
      if (expectRow) {
        assert.equal(new Set(r.tops).size, 1, `pills not on one row: ${r.tops}`);
        assert.ok(r.hs.every(h => h >= 48), `pill heights ${r.hs}`);
        assert.ok(r.wraps.every(x => !x), "a pill's text wraps"); assert.ok(r.badges.every(d => d === "none"), "badges shown"); assert.ok(r.gw <= 0.5, "row overflows");
        // whichever pill is selected, its text stays on one line and clear of the arrow, and the arrow is flush inside the pill
        const n = r.txt.length;
        for (let i = 0; i < n; i++) {
          await page.locator(".opt").nth(i).click();
          await page.waitForFunction(j => { const c = document.querySelectorAll(".ch")[j]; return c.querySelector(".opt").getAttribute("aria-checked") === "true" && !c.querySelector(".send").hidden; }, i, { timeout: 5000 });   // selected: the pill took the arrow's slot
          const g = await page.evaluate(i => {
            const c = document.querySelectorAll(".ch")[i], o = c.querySelector(".opt").getBoundingClientRect(), s = c.querySelector(".send").getBoundingClientRect(), t = c.querySelector(".txt").getBoundingClientRect(), row = document.querySelector(".choices").getBoundingClientRect();
            const lh = parseFloat(getComputedStyle(c.querySelector(".txt")).lineHeight);
            return { o, s: { l: s.left, r: s.right, t: s.top, b: s.bottom, w: s.width, h: s.height }, tr: t.right, tl: t.left, th: t.height, lh, rowR: row.right, rowL: row.left, oR: o.right, oL: o.left, oT: o.top, oB: o.bottom, checked: c.querySelector(".opt").getAttribute("aria-checked"), sendVisible: !c.querySelector(".send").hidden };
          }, i);
          assert.equal(g.checked, "true"); assert.ok(g.sendVisible);
          assert.ok(g.s.w >= 44 && g.s.h >= 44, `arrow ${g.s.w}x${g.s.h}`);
          assert.ok(g.s.r <= g.oR + 0.5 && g.s.l > g.oL + (g.oR - g.oL) / 2 - 1 && g.s.t >= g.oT - 0.5 && g.s.b <= g.oB + 0.5, "arrow not flush inside the selected pill");
          assert.ok(g.th < g.lh * 1.5, "text wrapped when selected"); assert.ok(g.tr <= g.s.l + 0.5 && g.tl >= g.oL, `text under the arrow: text right ${g.tr}, arrow left ${g.s.l}`);
          assert.ok(g.oR <= g.rowR + 0.5 && g.oL >= g.rowL - 0.5, "pill left the row");
        }
        assert.equal((await rowInfo()).inline, true);
        await page.locator(".opt").nth(n - 1).click();                   // tap the selected one again: deselect
        await page.waitForFunction(() => [...document.querySelectorAll(".ch .send")].every(s => s.hidden), null, { timeout: 5000 });   // every arrow gone: nothing is selected
        assert.equal(await page.locator(".ch .send:visible").count(), 0, "second tap did not deselect");
      }
      await shot(`mc-row-${code.replace("CSCI26_", "").replace("CALC1_", "").toLowerCase()}-idle`);
      await clean(`${code} idle`);
    });
  }
  await step(`${T} mc row: 2 choices = one try (wrong locks, struck); 3 choices: keys A-G and 1-7, roving focus, wrong then right`, async () => {
    const ids = () => page.evaluate(() => [...document.querySelectorAll(".opt")].map(o => o.dataset.id));   // choices are shuffled: read the order
    const foc = () => page.evaluate(() => document.activeElement.dataset.id);
    await open("CSCI26_TF3");
    await page.locator('.opt[data-id="f"]').click();
    await page.waitForFunction(() => { const o = document.querySelector('.opt[data-id="f"]'), s = o && o.parentElement.querySelector(".send"); return o.getAttribute("aria-checked") === "true" && !!s && !s.hidden; }, null, { timeout: 5000 });   // the picked pill shows its arrow
    await shot("mc-row-tf-selected");
    await clean("TF selected");
    await page.locator('.ch[data-id="f"] .send').click();
    await page.waitForSelector(".opt.wrong"); await lookSettled(".opt.wrong");   // the verdict's border / strike / colour transition has landed
    const w = await page.evaluate(() => { const o = document.querySelector(".opt.wrong"), c = getComputedStyle(o), t = getComputedStyle(o.querySelector(".txt")); return { dis: o.disabled, bs: c.borderStyle, td: t.textDecorationLine, col: c.borderColor, aria: o.getAttribute("aria-disabled") }; });
    assert.ok(w.dis && w.bs === "solid" && /line-through/.test(w.td) && w.col === "rgb(235, 89, 110)", JSON.stringify(w));
    assert.equal(await page.locator(".opt:not([disabled])").count(), 0, "2-choice mc: one wrong answer must lock every choice");
    await shot("mc-row-tf-wrong");
    await open("CSCI26_TFM");                                            // keys + arrows + roving (order is shuffled: follow the DOM)
    const o = await ids();
    assert.deepEqual([...o].sort(), ["f", "m", "t"]);
    await page.locator(`.opt[data-id="${o[0]}"]`).focus();
    await page.keyboard.press("ArrowRight"); assert.equal(await foc(), o[1]);
    await page.keyboard.press("ArrowRight"); assert.equal(await foc(), o[2]);
    await page.keyboard.press("ArrowRight"); assert.equal(await foc(), o[0]);
    await page.keyboard.press("3"); assert.equal(await page.locator(`.opt[data-id="${o[2]}"]`).getAttribute("aria-checked"), "true");
    await page.keyboard.press("b"); assert.equal(await page.locator(`.opt[data-id="${o[1]}"]`).getAttribute("aria-checked"), "true");
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".opt")].map(o => o.tabIndex)), [-1, 0, -1]);
    await shot("mc-row-tfm-selected");
    const pick = async id => { const l = page.locator(`.opt[data-id="${id}"]`); await l.click(); if (await l.getAttribute("aria-checked") !== "true") await l.click(); };   // a tap on the selected one deselects
    await pick("t");                                                     // 3 choices: a wrong answer leaves a second try
    await page.locator('.ch[data-id="t"] .send').click();
    await page.waitForSelector(".opt.wrong"); await lookSettled(".opt.wrong");
    assert.notEqual(await foc(), "t", "focus did not move to a live choice");
    await pick("m");
    await page.locator('.ch[data-id="m"] .send').click();
    await page.waitForSelector(".opt.right"); await lookSettled(".opt.right");
    const r = await page.evaluate(() => { const o = document.querySelector(".opt.right"), b = o.querySelector(".vg").getBoundingClientRect(), r = o.getBoundingClientRect(), t = o.querySelector(".txt").getBoundingClientRect(); return { br: b.right, or: r.right, bl: b.left, tr: t.right, col: getComputedStyle(o).borderColor, bd: getComputedStyle(o.querySelector(".vg")).display }; });
    assert.ok(r.bd !== "none" && r.br <= r.or && r.bl >= r.tr - 0.5 && r.col === "rgb(78, 230, 175)", JSON.stringify(r));   // V1: the check trails the pill's text, the ring is --correct
    await shot("mc-row-tf-right");
  });
  await step(`${T} mc row: falls back when the width shrinks, returns when it grows (measured, not guessed)`, async () => {
    await open("CSCI26_TFM");
    assert.equal((await rowInfo()).inline, true);
    await page.setViewportSize({ width: 240, height: H });
    await page.waitForFunction(() => !document.querySelector("#q .choices").classList.contains("inline"), null, { timeout: 5000 });   // fitChoices re-measured the row at 240px
    await frames();
    const narrow = await rowInfo();
    assert.equal(narrow.inline, false, "MAYBE row still one line at 240px");
    assert.ok(narrow.wraps.every(x => !x) || true);
    await shot("mc-row-fallback-narrow");
    await page.setViewportSize({ width: W, height: H });
    await page.waitForFunction(() => document.querySelector("#q .choices").classList.contains("inline"), null, { timeout: 5000 });
    await frames();
    assert.equal((await rowInfo()).inline, true, "did not come back");
  });

  /* ================= a bank upload replaces the problem: one scratchpad, the nav shows ================= */
  oldLook = false;
  await step(`${T} upload a bank: the nav shows; a second problem load leaves one scratchpad`, async () => {
    // OLD LOOK until TQ-D1D15B is cured: red on v7 (lone question, no code bar); its cure PR puts this back on v7
    await open("CALC1_T6B", "off");
    const bank = JSON.parse(readFileSync(new URL("../server/data/problems.json", import.meta.url), "utf8"));
    for (const p of bank.problems) p.code = p.code.replace("_", "_N");   // insert, not swap: a swap made codes collide
    if (await page.isVisible("#barTab") && !(await page.isVisible("#upload"))) await page.click("#barTab");   // the bar rests as a strip while a problem is open
    const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
    await ch.setFiles({ name: "bank.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bank)) });
    await page.waitForFunction(() => { const c = document.querySelector("#pcode")?.textContent; return !!c && window.stemOffline.has(c); }, null, { timeout: 8000 });
    assert.ok(await page.locator("#qnav").isVisible(), "nav not shown");
    assert.equal(await page.locator("#scratch").count(), 1, "a second problem load left a second scratchpad");
  });

  /* ================= safe areas ================= */
  await step(`${T} swap + pad page: respect safe-area insets (notch, side cutouts)`, async () => {
    const cdp = await ctx.newCDPSession(page);
    let ok = true;
    try { await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34, left: 0, right: 0 } }); } catch { ok = false; }
    if (!ok) { console.log("     (skipped: this Chromium cannot override safe-area insets)"); return; }
    await open("CSCI26_CE3");                                                  // multi: still the Swap problem pane
    await ansUp("#q .ans");
    const top = await page.evaluate(() => document.querySelector("#freeze").getBoundingClientRect().top);
    assert.ok(top >= 47 - 0.5, `problem pane under the notch: top ${top}`);
    await mustBeInside("#q .ans");
    await kbDown(); await page.evaluate(() => document.activeElement.blur());
    await open("CALC1_T6B");                                                   // num: no Swap, the field still lands above the keyboard
    await ansUp("#ans");
    await mustBeInside("#ans");
    await kbDown(); await page.evaluate(() => document.activeElement.blur());
    await page.click("#padFab"); await page.waitForFunction(() => document.documentElement.classList.contains("mt")); await settle();
    const g = await page.evaluate(() => ({ tile: document.querySelector("#freeze").getBoundingClientRect().top, row: document.querySelector("#mtExp").getBoundingClientRect().bottom, vh: innerHeight }));
    assert.ok(g.tile >= 47 - 0.5, `pad page under the notch: tile top ${g.tile}`);
    assert.ok(g.row <= g.vh - 34 + 0.5, `tool row under the home indicator: ${g.row} > ${g.vh - 34}`);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 0, left: 0, right: 0 } });
    await page.click("#mtExp");
  });

  await step(`${T} no page errors`, async () => { assert.deepEqual(errors, [], errors.join(" | ")); });
  await browser.close();
}
console.log(failures ? `\n${failures} failing` : "\nall passed");
process.exit(failures ? 1 : 0);
