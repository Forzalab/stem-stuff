// Cluck sheet pin / typing stability smoke (phone 412x839). Proves the Cluck sheet pin bug on main:
//   node tests/cluck-pin.smoke.mjs <port>                  -> RED on main 8f8edb36 (end jump + pin)
//   MUTANT=scroll node tests/cluck-pin.smoke.mjs <port>    -> RED, catches a >0.08rem move while typing
//   MUTANT=space  node tests/cluck-pin.smoke.mjs <port>    -> RED, catches scroll-past-last-line slack >0.35rem
//   MUTANT=glide2 node tests/cluck-pin.smoke.mjs <port>    -> RED, catches one extra 30px scroll after the pin glide
// Scenarios: LSL = short, long, short; SSL = short, short, long (each in a fresh phone context).
// Own serve.py + fixture bank; POST /chat is stubbed in the page and streams the scripted reply at once
// (the client types it word by word via wishType). The rAF recorder is scoped to the REAL pane #clTabEP and
// #cluck > .cl-bd (never the aria-hidden .ag-clone inside .g-copy). All geometry is measured in rem.
//
// Assertions (printed ok/FAIL; exit rc=1 if any FAIL):
//   R1/R3 end jump   no visible line moves >0.08rem in one frame at reply end
//   typing           movedFrames == 0 while a reply is typing (busy/partial)
//   pin              after a send's glide settles, the question top is 0.4em (+-0.08) under the header bottom
//   glides           exactly 1 movement episode ("glide") per send
//   first word       first reply word paints no earlier than the send glide's end
//   scroll past line max(0, scrollHeight - scrollTop - clientHeight - max(0, lastLineBottom - readingBottom)) <= 0.35rem
//                    while typing, after each reply end, after a scroll-up, after a late 12rem block on the last .wtext
//   chevron          .cl-bd.below true with hidden text below (late 12rem block), false when at the bottom (none)
//   bar/disc         no reply text in the ask bar, disclaimer, or under the chevron disc (even faded text); the
//                    pinned question is never under the top fade (posts + typing frames), and the fade returns once
//                    the question scrolls out of the top band; hidden ignores the .cl-pin-rs spare room
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled as animSettled } from "./lib/wait.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8913", BASE = `http://127.0.0.1:${PORT}`;
const MUTANT = process.env.MUTANT || "";
if (MUTANT && MUTANT !== "scroll" && MUTANT !== "space" && MUTANT !== "glide2") { console.error(`MUTANT must be "scroll", "space" or "glide2" (got ${JSON.stringify(MUTANT)})`); process.exit(2); }
const tmp = mkdtempSync(join(tmpdir(), "cpin-")), banks = join(tmp, "banks");
mkdirSync(banks);
const txt = md => [{ type: "text", md }];
const CODE = "CALC1_CPIN1";
writeFileSync(join(banks, "BANK_CPIN.json"), JSON.stringify({ v: 20261022, problems: [{
  code: CODE, title: "Cluck pin", type: "mc", shuffle: false, body: txt("A gas cycle goes counterclockwise on a PV plot. Pick one."), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })),
  saccharine: { title: "Cluck pin", key: "Tick: a", slip: { b: "Two is not one." } } }] }));
const SHORT = "Yes: negative. Endk.";
const LONG = "The direction sets the sign of the work. Counterclockwise on a PV plot means the gas is squeezed at high pressure and expands at low pressure, so more work goes in than comes out. Net work done BY the gas is negative. Over one full cycle ΔU = 0, so Q = W and heat flows out. Check your sign before you type the answer. If the loop ran clockwise, every sign above would flip. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.";
const ASKS = ["Why is the work negative?", "Which way does the heat flow?", "Does the sign flip clockwise?"];
const SCENARIOS = [
  { name: "LSL", replies: [SHORT, LONG, SHORT] },
  { name: "SSL", replies: [SHORT, SHORT, LONG] },
];
const VP = { width: 390, height: 844 };
const norm = s => String(s || "").replace(/\s+/g, " ").trim();
const normExp = SCENARIOS.map(s => s.replies.map(norm));

writeFileSync(join(banks, "BANK_NBCK.json"), JSON.stringify({ v: 20261022, problems: ["CALC1_NBCK1", "CALC1_NBCK2"].map(code => ({ code, title: code, type: "mc", shuffle: false, body: txt("A gas cycle runs counterclockwise on a PV plot. Pick one."), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: code, key: "Tick: a", slip: { b: "Two is not one." } } })) }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-30", STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
const kill = () => { try { srv.kill(); } catch { /* */ } };
process.on("exit", kill); process.on("SIGINT", () => { kill(); process.exit(130); }); process.on("SIGTERM", () => { kill(); process.exit(143); });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1400)); }
}

const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
setTimeout(() => console.log("WARN: long run", MUTANT || "plain"), 120000).unref?.();

const SCROLL_PAST_FN = () => {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const ep = document.getElementById("clTabEP");
  const bd = ep && ep.parentElement && ep.parentElement.classList.contains("cl-bd") ? ep.parentElement : document.querySelector("#cluck > .cl-bd");
  const rs = ep ? [...ep.querySelectorAll(".cl-thread > .msg:not(.me)")] : [];
  const last = rs[rs.length - 1];
  let lastBottom = null;
  if (last) {
    const w = last.querySelector(".wtext");
    if (w) for (const c of w.children) {
      if (!c.textContent || !c.textContent.trim()) continue;
      const cs = getComputedStyle(c);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = c.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) lastBottom = lastBottom == null ? r.bottom : Math.max(lastBottom, r.bottom);
    }
  }
  const br = bd.getBoundingClientRect(), padB = parseFloat(getComputedStyle(bd).paddingBottom) || 0;
  const padT = parseFloat(getComputedStyle(bd).paddingTop) || 0;
  const bar = document.querySelector("#cluck .cl-bar"), barB = bar ? bar.getBoundingClientRect().bottom : br.top + padT;
  const readingBottom = br.bottom - padB;
  const scrollHidden = bd.scrollHeight - bd.scrollTop - bd.clientHeight;
  const textBelow = Math.max(0, (lastBottom == null ? readingBottom : lastBottom) - readingBottom);   // hidden reply text below the reading box; excludes the .cl-pin-rs spare room
  const raw = scrollHidden - textBelow;
  let visibleLines = 0, lh = 24;
  if (last) {
    const w = last.querySelector(".wtext.wreply") || last.querySelector(".wtext");
    if (w) {
      lh = parseFloat(getComputedStyle(w).lineHeight) || lh; const tops = [], walk = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
      for (let t; (t = walk.nextNode());) { if (!t.textContent.trim() || !t.parentElement.checkVisibility()) continue; const rg = document.createRange(); rg.selectNodeContents(t); for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) { const mid = (q.top + q.bottom) / 2; if (mid >= barB - 0.5 && mid <= readingBottom + 0.5) tops.push(q.top); } }
      tops.sort((a, b) => a - b); let prev = -1e9; for (const t of tops) if (t - prev > 3) { visibleLines++; prev = t; }
    }
  }
  return { rem, pastRem: +(Math.max(0, raw) / rem).toFixed(3), raw: +raw.toFixed(2), hidden: +textBelow.toFixed(2), scrollHidden: +scrollHidden.toFixed(2), below: bd.classList.contains("below"), lastBottom: lastBottom == null ? null : +lastBottom.toFixed(2), readingBottom: +readingBottom.toFixed(2), scrollTop: +bd.scrollTop.toFixed(2), scrollHeight: bd.scrollHeight, clientHeight: bd.clientHeight, visibleLines, lh };
};
const measureNow = page => page.evaluate(SCROLL_PAST_FN);
const BAR_STATE_FN = () => {
  const cl = document.getElementById("cluck"), ep = document.getElementById("clTabEP");
  if (!cl || !ep) return null;
  const bd = ep.parentElement && ep.parentElement.classList.contains("cl-bd") ? ep.parentElement : cl.querySelector(".cl-bd:not(.ag-clone)");
  const cs = getComputedStyle(bd);
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const ask = R(cl.querySelector(".cl-fi .ask") || cl.querySelector(".cl-ft .ask"));
  const ver = R(cl.querySelector(".cl-ft > .cl-verify"));
  const more = cl.querySelector(".cl-ft .cl-more"), mr = R(more);
  const disc = mr ? { l: mr.l, r: mr.r, t: mr.t + 4, b: mr.b - 4 } : null;   // phone v7 pill visual (::before inset 4px 0); touch box = mr (44px)
  const moreText = more ? (more.querySelector(".cl-more-n")?.textContent || "") : "";
  const moreH = mr ? +(mr.b - mr.t).toFixed(2) : 0;
  const fb = parseFloat(cs.getPropertyValue("--fb")) || 0, fz = parseFloat(cs.getPropertyValue("--fz")) || 0;
  const ft = parseFloat(cs.getPropertyValue("--ft")) || 0, bt = parseFloat(cs.getPropertyValue("--cl-bt")) || 0;
  const br = bd.getBoundingClientRect();
  const visBottom = br.bottom - Math.max(0, fz);      // mask is fully transparent at and below this y
  const solidY = br.bottom - Math.max(0, fb);         // mask is opaque above this y
  const topY = br.top + bt;                           // top fade starts at the reading top (--cl-bt = dock lift)
  const topEnd = topY + Math.max(0, ft);              // mask is opaque at and below this y
  const qs = [...ep.querySelectorAll(".cl-thread > .msg.me")], q = R(qs[qs.length - 1]);
  const qFaded = !!(q && ft > 0 && q.b > topY && q.t < topEnd - 0.5);
  const lines = [];
  for (const m of ep.querySelectorAll(".cl-thread > .msg:not(.me)")) {
    const walk = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode());) {
      if (!t.textContent.trim() || !t.parentElement.checkVisibility()) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) lines.push({ l: q.left, r: q.right, t: q.top, b: q.bottom, text: t.textContent.trim().slice(0, 24) });
    }
  }
  const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
  const clip = (q, bottom) => { const b = Math.min(q.b, bottom); return b - q.t > 0.5 ? { l: q.l, r: q.r, t: q.t, b, text: q.text } : null; };
  const hits = (box, bottom) => box ? lines.map(q => clip(q, bottom)).filter(Boolean).filter(q => area(q, box) > 0.5).map(q => q.text) : [];
  return { fb, fz, ft, bt, topY: +topY.toFixed(2), topEnd: +topEnd.toFixed(2), q, qFaded, visBottom: +visBottom.toFixed(2), solidY: +solidY.toFixed(2), ask, ver, disc, more: mr, moreText, moreH,
    hitsAsk: hits(ask, visBottom), hitsVer: hits(ver, visBottom), hitsDisc: hits(disc, visBottom),
    below: bd.classList.contains("below"), moreOp: more ? getComputedStyle(more).opacity : null, moreVis: more ? getComputedStyle(more).visibility : null };
};
const measureBar = page => page.evaluate(BAR_STATE_FN);
const twoFrames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function runScenario(sc, expNorm) {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(({ code, mutant }) => {
    try {
      localStorage.setItem("stem-ob", "done");
      for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9");
      localStorage.setItem("stem-welcome-done-" + code, "1");
    } catch { /* */ }
    window.__cpinScripts = [];
    window.__cpinStreams = 0;
    window.__cpinMutant = mutant;
    const f0 = window.fetch;
    window.fetch = (u, o) => {
      if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
      const body = window.__cpinScripts.shift();
      if (typeof body !== "string") return f0(u, o);
      window.__cpinStreams++;
      const enc = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({ start(c) { if (body) c.enqueue(enc.encode(body)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } }));
    };
    if (mutant === "scroll") {
      window.__cpinMutScroll = { ticks: 0, total: 0 };
      setInterval(() => {
        const ep = document.getElementById("clTabEP");
        if (!ep) return;
        const r = ep.querySelector(".cl-thread .wtext.wreply");
        if (!r || !r.textContent.trim() || !ep.querySelector('.cl-thread .stg-line[data-state="run"]')) return;   // first word while the thinking line still runs (the old caret window)
        const bd = ep.parentElement && ep.parentElement.classList.contains("cl-bd") ? ep.parentElement : document.querySelector("#cluck > .cl-bd");
        if (!bd) return;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const max = bd.scrollHeight - bd.clientHeight;
        if (max <= bd.scrollTop) return;
        const before = bd.scrollTop;
        bd.scrollTop = Math.min(max, before + 2.5 * rem);            // the mutant: add 2.5rem of scrollTop during typing
        if (bd.scrollTop > before) { window.__cpinMutScroll.ticks++; window.__cpinMutScroll.total += bd.scrollTop - before; }
      }, 50);
    }
    if (mutant === "glide2") {
      document.addEventListener("submit", e => {
        if (!e.target || !e.target.closest || !e.target.closest("#cluck .ask")) return;
        setTimeout(() => {
          const ep = document.getElementById("clTabEP");
          const bd = ep && ep.parentElement && ep.parentElement.classList.contains("cl-bd") ? ep.parentElement : document.querySelector("#cluck > .cl-bd");
          if (bd) bd.scrollTop -= 30;                                // the mutant: one extra 30 px scroll after the pin glide ended
        }, 2500);
      }, true);
    }
  }, { code: CODE, mutant: MUTANT });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  const post = { afterReply: [], afterScrollUp: null, afterLate: null, afterBottom: null };
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`);
    await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.waitForFunction(() => document.documentElement.classList.contains("ui-v7"), null, { timeout: 5000 });
    await animSettled(page, "body");

    // Open the idle phone sheet (v7 Ask Cluck button). stem-welcome-done-<code> unlocks the ask field before any try.
    await page.locator("#cluckBtn").tap();
    await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await animSettled(page, "#cluck");
    await page.waitForFunction(() => {
      const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send");
      return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && cl.dataset.state === "peek" && !!ta && !ta.disabled && !!b && !b.disabled && !!cl.querySelector("#clTabEP .cl-starter") && cl.querySelector("#clTabEP .cl-starter").getClientRects().length > 0;
    }, null, { timeout: 8000 });
    await twoFrames(page);

    await page.evaluate(scripts => { window.__cpinScripts = scripts.slice(); }, sc.replies);

    // rAF recorder (whole scenario, scoped to the real #clTabEP + #cluck > .cl-bd; never the .ag-clone)
    await page.evaluate(expected => {
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const rec = window.__pinRec = { on: true, t0: performance.now(), frames: [], exp: expected.map(clean) };
      const r2 = n => +n.toFixed(2);
      const sample = now => {
        if (!rec.on) return;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const cl = document.getElementById("cluck");
        const ep = document.getElementById("clTabEP");
        const bd = ep && ep.parentElement && ep.parentElement.classList.contains("cl-bd") ? ep.parentElement : cl && (cl.querySelector(":scope > .cl-bd") || cl.querySelector(".cl-bd:not(.ag-clone)"));
        const bar = cl && cl.querySelector(".cl-bar");
        if (!cl || !ep || !bd) { rec.frames.push({ t: +(now - rec.t0).toFixed(1), rem, bad: true }); requestAnimationFrame(sample); return; }
        const vis = el => {
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const br = bd.getBoundingClientRect();
        const th = ep.querySelector(".cl-thread");
        const qs = th ? [...th.querySelectorAll(":scope > .msg.me")] : [];
        const rs = th ? [...th.querySelectorAll(":scope > .msg:not(.me)")] : [];
        const lines = [];
        [...ep.querySelectorAll(".msg")].forEach((m, mi) => {
          if (!vis(m)) return;
          const r = m.getBoundingClientRect();
          if (m.classList.contains("me")) { lines.push([`m${mi}`, r2(r.top), r2(r.bottom)]); return; }
          lines.push([`m${mi}:box`, r2(r.top), r2(r.bottom)]);
          const w = m.querySelector(".wtext");
          if (!w) return;
          [...w.children].forEach((c, li) => {
            if (!vis(c)) return;
            if (!(c.classList.contains("wl") || c.classList.contains("wfig") || c.classList.contains("wmath") || c.classList.contains("wstep") || c.classList.contains("wtbl"))) return;
            const cr = c.getBoundingClientRect();
            lines.push([`m${mi}:l${li}`, r2(cr.top), r2(cr.bottom)]);
          });
        });
        const reps = rs.map((m, i) => {
          const w = m.querySelector(".wtext.wreply") || m.querySelector(".wtext");
          const t = clean(w && w.textContent);
          const exp = rec.exp[i] || "";
          return { n: t.length, full: !!exp && t === exp, head: t.slice(0, 16) };
        });
        let lastLineBottom = null;
        if (rs.length) {
          const w = rs[rs.length - 1].querySelector(".wtext");
          if (w) for (const c of w.children) {
            if (!c.textContent || !c.textContent.trim() || !vis(c)) continue;
            const cr = c.getBoundingClientRect();
            lastLineBottom = lastLineBottom == null ? cr.bottom : Math.max(lastLineBottom, cr.bottom);
          }
        }
        const cs = getComputedStyle(bd);
        rec.frames.push({
          t: +(now - rec.t0).toFixed(1), rem,
          bd: { t: r2(br.top), b: r2(br.bottom), st: r2(bd.scrollTop), sh: bd.scrollHeight, ch: bd.clientHeight, pb: parseFloat(cs.paddingBottom) || 0,
            bt: parseFloat(cs.getPropertyValue("--cl-bt")) || 0, ft: parseFloat(cs.getPropertyValue("--ft")) || 0,
            below: bd.classList.contains("below"), above: bd.classList.contains("above") },
          pin: cl.classList.contains("cl-pin"),
          barB: bar ? r2(bar.getBoundingClientRect().bottom) : null,
          state: cl.dataset.state || "",
          busy: cl.classList.contains("wbusy"),
          sheetTop: r2(cl.getBoundingClientRect().top), flat: cl.classList.contains("cl-flat"),
          caret: !!ep.querySelector(".cl-thread .wcaret"), sheetCaret: !!cl.querySelector(".wcaret"),
          wrun: !!ep.querySelector(".wrun"),
          stgRun: !!ep.querySelector(".stg-tx.stg-run"),
          stgTx: !!ep.querySelector(".stg-tx"),
          sendDis: !!(cl.querySelector(".cl-ft .send") && cl.querySelector(".cl-ft .send").disabled),
          qs: qs.map(m => { const r = m.getBoundingClientRect(); return [r2(r.top), r2(r.bottom)]; }),
          meR: (() => { const q = qs.at(-1); if (!q) return null; const r = q.getBoundingClientRect(), s = getComputedStyle(q); return { r: [r2(r.left), r2(r.top), r2(r.width), r2(r.height)], hid: s.visibility === "hidden" || +s.opacity === 0 }; })(),
          flyR: (() => { const f = document.querySelector("body > .ag-fly"); if (!f) return null; const r = f.getBoundingClientRect(); return [r2(r.left), r2(r.top), r2(r.width), r2(r.height)]; })(),
          reps,
          lastLineBottom: lastLineBottom == null ? null : r2(lastLineBottom),
          lines,
        });
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }, expNorm);

    // Send three typed asks; wait for each reply to finish typing and for the UI to be ready again.
    for (let i = 0; i < 3; i++) {
      const qtext = ASKS[i], exp = sc.replies[i];
      const ta = page.locator("#cluck .cl-ft .ask textarea");
      await ta.fill(qtext);
      await page.waitForFunction(() => {
        const cl = document.getElementById("cluck"), t = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send");
        return !!t && t.value.length > 0 && !!b && !b.disabled;
      }, null, { timeout: 5000 });
      await ta.press("Enter");
      await page.waitForFunction(({ i, expNorm }) => {
        const rs = [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me)")];
        if (rs.length < i + 1) return false;
        const r = rs[i], w = r.querySelector(".wtext.wreply");
        if (!w) return false;
        const clean = s => String(s || "").replace(/\s+/g, " ").trim();
        const full = clean(w.textContent) === expNorm;
        const cl = document.getElementById("cluck");
        const b = cl.querySelector(".cl-ft .ask .send"), t = cl.querySelector(".cl-ft .ask textarea");
        return full && !r.querySelector(".wcaret") && !document.querySelector("#clTabEP .wrun") && !cl.classList.contains("wbusy") && !!b && !b.disabled && !!t && !t.disabled;
      }, { i, expNorm: norm(exp) }, { timeout: 60000 });
      // painted frames after reply end: capture any end jump and leave a stillness gap before the next send
      await page.evaluate(() => new Promise(r => { let n = 0; const f = () => { if (++n >= 14) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
      await page.waitForFunction(() => !document.querySelector("body > .ag-fly"), null, { timeout: 3000 }).catch(() => {});
      if (MUTANT === "space") {
        await page.evaluate(() => { document.querySelector("#clTabEP").style.paddingBottom = "5rem"; });   // not inside the reply: there the spare room shrinks by as much and nothing is seen
        await twoFrames(page);
      }
      const mm = await measureNow(page); mm.bar = await measureBar(page); post.afterReply.push(mm);
    }

    const frames = await page.evaluate(() => { window.__pinRec.on = false; return window.__pinRec.frames; });
    const mutScroll = await page.evaluate(() => window.__cpinMutScroll || null);

    // A scroll-up, then a late 12rem text block appended to the last reply's .wtext after the reply ended.
    await page.evaluate(() => {
      const ep = document.getElementById("clTabEP"), bd = ep.parentElement, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      bd.scrollTop = Math.max(0, bd.scrollTop - 3 * rem);
    });
    await twoFrames(page);
    post.afterScrollUp = await measureNow(page);
    post.afterScrollUp.bar = await measureBar(page);
    await page.evaluate(() => {
      const w = document.querySelector("#clTabEP .cl-thread > .msg:not(.me):last-child .wtext.wreply");
      if (!w) return;
      const d = document.createElement("div"); d.className = "wl cpin-late";
      d.style.height = "12rem"; d.style.minHeight = "12rem";
      d.textContent = "Late note: the reading continues below the reply that already ended. Saturation and superheat change the cycle; the area inside the loop is still the net work. Check units before you sign it.";
      w.append(d);
    });
    await page.waitForFunction(() => document.getElementById("clTabEP").parentElement.classList.contains("below"), null, { timeout: 4000 }).catch(() => {});
    post.afterLate = await measureNow(page);
    post.afterLate.bar = await measureBar(page);
    post.pill = null;
    if (post.afterLate.below) {
      await page.evaluate(() => { const bd = document.getElementById("clTabEP").parentElement; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; bd.scrollTop = Math.max(0, bd.scrollTop - 2 * rem); }); await twoFrames(page);
      const bigBar = await measureBar(page), bigNow = await measureNow(page), before = bigBar.moreText, lh = bigNow.lh || 24, step = Math.max(12, Math.round((bigNow.hidden || 0) * 0.4));
      await page.evaluate(d => { const bd = document.getElementById("clTabEP").parentElement; bd.scrollTop += d; }, step); await twoFrames(page);
      const midBar = await measureBar(page), midNow = await measureNow(page);
      await page.evaluate(() => { const m = document.querySelector("#cluck .cl-more"); if (m) m.click(); });
      await page.waitForFunction(() => { const bd = document.getElementById("clTabEP").parentElement; return !bd.classList.contains("below") && bd.scrollHeight - bd.scrollTop - bd.clientHeight <= 8; }, null, { timeout: 4000 }).catch(() => {}); await twoFrames(page);
      const endBar = await measureBar(page), endNow = await measureNow(page);
      post.pill = { before, after: midBar.moreText, hiddenBefore: bigNow.hidden, lh, moreH: bigBar.moreH, midHidden: midNow.hidden, endBelow: endBar.below, endHidden: endNow.hidden, endOp: endBar.moreOp, endMore: endBar.more, endText: endBar.moreText };
    }
    await page.evaluate(() => { const bd = document.getElementById("clTabEP").parentElement; bd.scrollTop = bd.scrollHeight; });
    await page.waitForFunction(() => { const bd = document.getElementById("clTabEP").parentElement; return !bd.classList.contains("below") && bd.scrollHeight - bd.scrollTop - bd.clientHeight <= 8; }, null, { timeout: 4000 }).catch(() => {});
    await twoFrames(page);
    post.afterBottom = await measureNow(page);
    post.afterBottom.bar = await measureBar(page);

    return { frames, post, errs: page.errs, mutScroll, streams: await page.evaluate(() => window.__cpinStreams) };
  } finally { await ctx.close().catch(() => {}); }
}

/* ---- derive from the per-frame trace ---- */
const EPS_REM = 0.08;
function analyze(frames, sc) {
  const qIdx = [], doneIdx = [], firstWordIdx = [];
  for (let i = 0; i < 3; i++) {
    qIdx[i] = frames.findIndex(f => (f.qs && f.qs.length) >= i + 1);
    doneIdx[i] = frames.findIndex(f => f.reps && f.reps[i] && f.reps[i].full);
    firstWordIdx[i] = frames.findIndex(f => f.reps && f.reps[i] && f.reps[i].n > 0);
  }
  const base = qIdx[0] >= 0 ? qIdx[0] : 0;
  const changes = [];
  for (let idx = Math.max(1, base); idx < frames.length; idx++) {
    const a = frames[idx - 1], b = frames[idx];
    if (!a || !b || b.bad || a.bad || !b.lines || !a.lines) continue;
    const rem = b.rem || 16;
    const prev = new Map(a.lines.map(([k, t, bot]) => [k, [t, bot]]));
    let max = 0, key = null;
    for (const [k, t, bot] of b.lines) {
      const p = prev.get(k); if (!p) continue;
      const [pt, pb] = p;
      const visible = (pt < a.bd.b && pb > a.bd.t) || (t < b.bd.b && bot > b.bd.t);
      if (!visible) continue;
      const d = t - pt;
      if (Math.abs(d) > Math.abs(max)) { max = d; key = k; }
    }
    if (Math.abs(max) / rem > EPS_REM) changes.push({ idx, t: b.t, dt: +(b.t - a.t).toFixed(1), moveRem: +(Math.abs(max) / rem).toFixed(3), signedRem: +(max / rem).toFixed(3), key });
  }
  const typingAt = idx => {
    const f = frames[idx]; if (!f || !f.reps || !f.reps.length) return false;
    const r = f.reps[f.reps.length - 1];
    if (r.full) return false;
    return (r.n > 0) || !!f.caret;
  };
  const movedTyping = changes.filter(c => typingAt(c.idx));
  const movedTypingFrames = new Set(movedTyping.map(c => c.idx)).size;
  const movedTypingMaxRem = movedTyping.reduce((m, c) => Math.max(m, c.moveRem), 0);

  const sendWin = i => {
    const lo = qIdx[i]; if (lo < 0) return null;
    const hi = i + 1 < 3 && qIdx[i + 1] >= 0 ? qIdx[i + 1] : frames.length;
    return [lo, hi];
  };
  const episodesBySend = [], glides = [], pinGapEm = [], pinFrameIdx = [], firstWordDeltaMs = [], endJumpEvents = [];
  let reversals = 0;
  for (let i = 0; i < 3; i++) {
    const win = sendWin(i);
    const eps = [];
    if (win) {
      // the question-added frame is a one-frame layout move, not a scroll, unless scrollTop jumped in that frame
      const mine = changes.filter(c => c.idx >= win[0] && c.idx < win[1]
        && !(c.idx === win[0] && frames[c.idx - 1] && frames[c.idx] && frames[c.idx - 1].bd && frames[c.idx].bd && frames[c.idx].bd.st === frames[c.idx - 1].bd.st));
      for (const c of mine) {
        const last = eps[eps.length - 1];
        // a headless rAF stall (>150 ms; 318 ms seen with 2 CPU hogs) inside one ease-out glide: keep a smaller same-direction tail in the same episode
        const stallTail = last && c.t - last.endT > 150 && c.t - last.endT <= 450
          && Math.sign(c.signedRem) === Math.sign(last.frames[last.frames.length - 1].signedRem)
          && c.moveRem <= last.maxMoveRem + 0.01;
        if (!last || (c.t - last.endT > 150 && !stallTail)) eps.push({ startT: c.t, endT: c.t, frames: [c], maxMoveRem: c.moveRem, lastIdx: c.idx });
        else { last.frames.push(c); last.endT = c.t; last.lastIdx = c.idx; last.maxMoveRem = Math.max(last.maxMoveRem, c.moveRem); }
      }
    }
    for (const ep of eps) {
      let sign = 0, lastSign = 0;
      for (const c of ep.frames) {
        sign = Math.sign(c.signedRem);
        if (lastSign && sign && sign !== lastSign && Math.abs(c.signedRem) > 0.08 && (Math.abs(c.signedRem) + Math.abs(ep.frames[Math.max(0, ep.frames.indexOf(c) - 1)].signedRem)) > 0.25) reversals++;
        if (sign) lastSign = sign;
      }
    }
    episodesBySend.push(eps);
    glides.push(eps.length);
    const fw = firstWordIdx[i];
    const preWord = fw >= 0 ? eps.filter(ep => ep.frames[0].idx <= fw) : eps;
    const pinEp = preWord.length ? preWord[preWord.length - 1] : null;
    // Pin is measured once the question's screen y has actually settled (5 painted frames within 0.02rem),
    // starting after the last >0.08rem glide frame so an eased-out tail below the threshold cannot bias it.
    const qTopAt = idx => { const f = frames[idx], q = f && f.qs && f.qs[i]; return q ? q[0] : null; };
    const sendEnd = win ? win[1] : frames.length;
    const searchLimit = sendEnd;   // the question stays put through the reply and the post-reply stillness on a fixed build; an end jump on a buggy build only moves it to another wrong pin
    let pIdx = -1;
    const STABLE_N = 5;
    for (let idx = pinEp ? pinEp.lastIdx + 1 : (qIdx[i] >= 0 ? qIdx[i] : 0); idx + STABLE_N <= searchLimit; idx++) {
      let mn = Infinity, mx = -Infinity, ok = true;
      for (let j = 0; j < STABLE_N; j++) { const v = qTopAt(idx + j); if (v == null) { ok = false; break; } mn = Math.min(mn, v); mx = Math.max(mx, v); }
      if (ok && (mx - mn) <= 0.02 * (frames[idx].rem || 16)) { pIdx = idx + STABLE_N - 1; break; }
    }
    if (pIdx < 0) pIdx = pinEp ? Math.min(pinEp.lastIdx + 1, frames.length - 1) : Math.min(qIdx[i] >= 0 ? qIdx[i] + 1 : frames.length - 1, frames.length - 1);
    pinFrameIdx.push(pIdx);
    const pf = frames[pIdx] || frames[frames.length - 1];
    const q = pf && pf.qs && pf.qs[i];
    const gap = pf && q && pf.barB != null ? (q[0] - pf.barB) / (pf.rem || 16) : NaN;
    pinGapEm.push(gap);
    if (fw >= 0) {
      const firstT = frames[fw].t;
      const pre = eps.filter(ep => ep.frames[0].idx <= fw);
      const glideEnd = pre.length ? Math.max(...pre.map(ep => ep.endT)) : frames[qIdx[i]] ? frames[qIdx[i]].t : firstT;
      firstWordDeltaMs.push(firstT - glideEnd);
    } else firstWordDeltaMs.push(NaN);
    if (doneIdx[i] >= 0) {
      const lo = doneIdx[i], hi = i + 1 < 3 && qIdx[i + 1] >= 0 ? qIdx[i + 1] : frames.length;
      const chs = changes.filter(c => c.idx >= lo && c.idx < hi);
      if (chs.length) endJumpEvents.push({ send: i + 1, frames: chs.length, maxRem: Math.max(...chs.map(c => c.moveRem)), t: chs[0].t, keys: [...new Set(chs.map(c => c.key))].slice(0, 4) });
    }
  }
  const endJumpFrames = endJumpEvents.reduce((n, e) => n + e.frames, 0);
  const endJumpMaxRem = endJumpEvents.reduce((m, e) => Math.max(m, e.maxRem), 0);
  const endJumpSend = endJumpEvents[0]?.send || null;
  let typingScrollPastMax = 0, typingScrollPastAt = null;
  for (let idx = 0; idx < frames.length; idx++) {
    const f = frames[idx];
    if (!typingAt(idx) || !f || f.bad || f.lastLineBottom == null) continue;
    const readingBottom = f.bd.b - (f.bd.pb || 0);
    const past = Math.max(0, (f.bd.sh - f.bd.st - f.bd.ch) - Math.max(0, f.lastLineBottom - readingBottom)) / (f.rem || 16);
    if (past > typingScrollPastMax) { typingScrollPastMax = past; typingScrollPastAt = f.t; }
  }
  const slides = [];
  for (let i = 0; i < 3; i++) { const win = sendWin(i); let n = 0, prev = win && win[0] > 0 ? (frames[win[0] - 1].state || "") : ""; if (win) for (let idx = win[0]; idx < win[1]; idx++) { const st = frames[idx].state || ""; if (st === "moving" && prev !== "moving") n++; prev = st; } slides.push(n); }
  const fullStates = doneIdx.map(di => { const f = di >= 0 ? frames[di] : null; return { state: f?.state || "", top: f?.sheetTop, flat: !!f?.flat }; });
  const flights = [];
  for (let i = 0; i < 3; i++) {
    const win = sendWin(i); let seen = 0, lastI = -1; if (win) for (let idx = win[0]; idx < win[1]; idx++) if (frames[idx].flyR) { seen++; lastI = idx; }
    let land = 0, jump = 0, hid = true;
    if (lastI >= 0) {
      const lf = frames[lastI], me = lf.meR?.r, fly = lf.flyR; hid = !!lf.meR?.hid; if (me && fly) land = Math.max(...me.map((v, k) => Math.abs(v - fly[k])));
      let ni = -1; for (let idx = lastI + 1; idx < (win ? win[1] : frames.length); idx++) if (!frames[idx].flyR) { ni = idx; break; }
      if (ni >= 0 && me && frames[ni].meR?.r) jump = Math.max(...me.map((v, k) => Math.abs(v - frames[ni].meR.r[k])));
    }
    flights.push({ seen, land: +land.toFixed(2), jump: +jump.toFixed(2), hid, ok: seen > 0 && land <= 1.1 && jump <= 1.1 });
  }
  const caretFrames = frames.filter(f => f.caret || f.sheetCaret).length, typingFrames = frames.filter(f => { const r = f.reps && f.reps[f.reps.length - 1]; return r && !r.full && r.n > 0; }), typingNoThink = typingFrames.filter(f => !f.stgTx).length;
  return {
    qIdx, doneIdx, firstWordIdx, typingAt, changes: changes.length, movedTypingFrames, movedTypingMaxRem,
    glides, episodesBySend, pinGapEm, pinFrameIdx, firstWordDeltaMs, endJumpFrames, endJumpMaxRem, endJumpSend, endJumpEvents, reversals,
    typingScrollPastMax: +typingScrollPastMax.toFixed(3), typingScrollPastAt, slides, fullStates, flights, caretFrames, typingFrames: typingFrames.length, typingNoThink,
  };
}

const lateChevrons = [];
function checkScenario(sc, data) {
  const A = analyze(data.frames, sc), post = data.post, tag = `[${sc.name}${MUTANT ? " " + MUTANT : ""}]`;
  const barStates = [["reply1", post.afterReply[0]], ["reply2", post.afterReply[1]], ["reply3", post.afterReply[2]], ["scrollUp", post.afterScrollUp], ["late12rem", post.afterLate], ["bottom", post.afterBottom]];
  lateChevrons.push({ scenario: sc.name, hidden: post.afterLate.hidden, below: post.afterLate.below });
  console.log(`     ${tag} frames=${data.frames.length} streams=${data.streams} mutScroll=${data.mutScroll ? JSON.stringify(data.mutScroll) : "-"}`);
  const steps = [];
  steps.push([`${tag} R1/R3 end jump: no visible line moves >0.08rem in one frame at reply end`, async () => {
    console.log(`     ${tag} end-jump frames=${A.endJumpFrames} max=${A.endJumpMaxRem.toFixed(2)}rem send=${A.endJumpSend} events=${JSON.stringify(A.endJumpEvents)}`);
    assert.equal(A.endJumpFrames, 0, `end jump: reply lines moved ${A.endJumpMaxRem.toFixed(2)} rem in one frame at reply end (send ${A.endJumpSend}, ${A.endJumpFrames} frame(s); events=${JSON.stringify(A.endJumpEvents)})`);
  }]);
  steps.push([`${tag} typing: movedFrames == 0 while a reply is typing`, async () => {
    console.log(`     ${tag} movedFrames=${A.movedTypingFrames} maxMove=${A.movedTypingMaxRem.toFixed(3)}rem`);
    assert.equal(A.movedTypingFrames, 0, `visible lines moved while typing: movedFrames=${A.movedTypingFrames} (max ${A.movedTypingMaxRem.toFixed(3)} rem in one frame while typing; want 0 frames >0.08rem)`);
  }]);
  steps.push([`${tag} pin: question top is 0.4em (+-0.08) under header bottom after each send glide settles`, async () => {
    console.log(`     ${tag} pin em=[${A.pinGapEm.map(x => Number.isFinite(x) ? x.toFixed(2) : "NaN").join(", ")}]`);
    const bad = A.pinGapEm.map((x, i) => ({ send: i + 1, x })).filter(({ x }) => !(Number.isFinite(x) && Math.abs(x - 0.4) <= 0.08));
    assert.equal(bad.length, 0, `pin: question top measured [${A.pinGapEm.map(x => Number.isFinite(x) ? x.toFixed(2) : "NaN").join(", ")}] em under header bottom (want 0.4 +-0.08 each; bad=${JSON.stringify(bad)})`);
  }]);
  steps.push([`${tag} glides: 1 glide per send`, async () => {
    console.log(`     ${tag} glides=${A.glides.join(", ")} reversals=${A.reversals} episodes=${JSON.stringify(A.episodesBySend.map(eps => eps.map(e => ({ t: +e.startT.toFixed(0), dur: +(e.endT - e.startT).toFixed(0), max: +e.maxMoveRem.toFixed(2), n: e.frames.length }))))}`);
    assert.deepEqual(A.glides, [1, 1, 1], `glides per send [${A.glides.join(", ")}] (want [1, 1, 1]; episodes=${JSON.stringify(A.episodesBySend.map(eps => eps.map(e => ({ t: +e.startT.toFixed(0), max: +e.maxMoveRem.toFixed(2), n: e.frames.length }))))})`);
  }]);
  steps.push([`${tag} first word: not before the send glide ends`, async () => {
    console.log(`     ${tag} firstWord-glideEnd ms=[${A.firstWordDeltaMs.map(x => Number.isFinite(x) ? Math.round(x) + "" : "NaN").join(", ")}]`);
    const bad = A.firstWordDeltaMs.map((x, i) => ({ send: i + 1, d: Number.isFinite(x) ? Math.round(x) : null })).filter(({ d }) => d == null || d < 0);
    assert.equal(bad.length, 0, `first word painted before glide end: deltas [${A.firstWordDeltaMs.map(x => Number.isFinite(x) ? Math.round(x) : "NaN").join(", ")}] ms (want >= 0; bad=${JSON.stringify(bad)})`);
  }]);
  steps.push([`${tag} scroll past last line <= 0.35rem (typing, after reply end, scroll-up, late 12rem block)`, async () => {
    console.log(`     ${tag} scrollPast rem: typing=${A.typingScrollPastMax.toFixed(3)} afterReply=[${post.afterReply.map(x => x.pastRem.toFixed(3)).join(", ")}] afterScrollUp=${post.afterScrollUp.pastRem.toFixed(3)} afterLate12rem=${post.afterLate.pastRem.toFixed(3)}`);
    const vals = [["typing", A.typingScrollPastMax], ...post.afterReply.map((x, i) => [`afterReply[${i + 1}]`, x.pastRem]), ["afterScrollUp", post.afterScrollUp.pastRem], ["afterLate12rem", post.afterLate.pastRem]];
    const bad = vals.filter(([, v]) => !(typeof v === "number" && v <= 0.35));
    assert.ok(bad.length === 0, `scroll past last line > 0.35rem: ${bad.map(([k, v]) => `${k}=${typeof v === "number" ? v.toFixed(3) : v}rem`).join(", ")}`);
  }]);
  steps.push([`${tag} AC1: full stop after send (top 0, not flat), slide count 1 then 0 when already full, pin 0.4em, long reply >= 12 visible lines`, async () => {
    const badFull = A.fullStates.map((s, i) => ({ send: i + 1, ...s })).filter(s => s.state !== "full" || !(Math.abs(s.top) <= 0.75) || s.flat), longIdx = sc.replies.findIndex(r => r === LONG), longPost = longIdx >= 0 ? post.afterReply[longIdx] : null;
    console.log(`     ${tag} AC1 full=${JSON.stringify(A.fullStates)} slides=[${A.slides.join(", ")}] longVisibleLines=${longPost ? longPost.visibleLines : "n/a"} lh=${longPost ? longPost.lh : "n/a"}`);
    assert.deepEqual(badFull, [], `not at full stop after send: ${JSON.stringify(badFull)}`); assert.deepEqual(A.slides, [1, 0, 0], `sheet slides per send [${A.slides.join(", ")}]`); assert.ok(longPost && longPost.visibleLines >= 12, `long reply visible lines ${longPost ? longPost.visibleLines : 0} (want >= 12 at 390x844)`);
  }]);
  steps.push([`${tag} AC4: 0 carets in the sheet/thread while a reply types; thinking line on`, async () => {
    console.log(`     ${tag} AC4 caretFrames=${A.caretFrames} typingFrames=${A.typingFrames} typingNoThink=${A.typingNoThink}`); assert.equal(A.caretFrames, 0, `caret rendered ${A.caretFrames} frame(s) on phone v7`); assert.ok(A.typingFrames > 0, "no typing frames recorded"); assert.equal(A.typingNoThink, 0, `thinking line missing on ${A.typingNoThink} typing frame(s)`);
  }]);
  steps.push([`${tag} bubble: send-morph clone lands on the real bubble within 1px with no second jump`, async () => {
    const bad = A.flights.map((f, i) => ({ send: i + 1, ...f })).filter(f => !f.ok || !f.hid); console.log(`     ${tag} bubble flights=${JSON.stringify(A.flights)}`); assert.deepEqual(bad, [], `send morph landing/jump off: ${JSON.stringify(bad)}`);
  }]);
  if (post.pill) steps.push([`${tag} AC5: pill count, >=44px touch, count down on scroll, tap ends at the end with last line clear`, async () => {
    const lh = post.pill.lh || 24, want = n => n + (n > 1 ? " lines" : " line"), num = t => { const m = /^(\d+)/.exec(t || ""); return m ? +m[1] : 0; }, n0 = Math.max(1, Math.round(post.pill.hiddenBefore / lh));
    console.log(`     ${tag} AC5 pill=${JSON.stringify(post.pill)} hiddenBefore=${post.pill.hiddenBefore} lh=${lh} want="${want(n0)}" moreH=${post.pill.moreH}`);
    assert.equal(post.pill.before, want(n0), `pill count "${post.pill.before}"`); assert.ok(post.pill.moreH >= 44, `pill touch height ${post.pill.moreH}px`); assert.ok(num(post.pill.after) < num(post.pill.before), `count did not go down: "${post.pill.before}" -> "${post.pill.after}"`); assert.equal(post.pill.endBelow, false, "pill still below at the end"); assert.ok(post.pill.endHidden <= 8, `last line hidden at end: ${post.pill.endHidden}px`); assert.ok(post.pill.endMore && Math.abs(post.pill.endMore.b - (post.pill.endMore.t + 44)) <= 1, `pill touch height after end`);
  }]);
  steps.push([`${tag} chevron: .cl-bd.below true when hidden text below, false when none`, async () => {
    console.log(`     ${tag} chevron: late hidden=${post.afterLate.hidden}px below=${post.afterLate.below} (want below===(hidden>8)) | bottom hidden=${post.afterBottom.hidden}px below=${post.afterBottom.below}`);
    assert.ok(post.afterLate.below === (post.afterLate.hidden > 8), `chevron: .cl-bd.below must be true iff hidden text is below after the late 12rem block (hidden=${post.afterLate.hidden}px, below=${post.afterLate.below}; want below === (hidden > 8))`);
    assert.ok(post.afterBottom.hidden <= 8 && post.afterBottom.below === false, `chevron: .cl-bd.below should be false when no text is hidden below (hidden=${post.afterBottom.hidden}px, below=${post.afterBottom.below})`);
  }]);
  steps.push([`${tag} bar: no reply text visible inside the ask bar or the disclaimer (rest, scroll-up, late block, bottom)`, async () => {
    const states = barStates;
    const bad = [];
    for (const [name, st] of states) if (st && st.bar && ((st.bar.hitsAsk && st.bar.hitsAsk.length) || (st.bar.hitsVer && st.bar.hitsVer.length))) bad.push({ name, ask: st.bar.hitsAsk.slice(0, 3), ver: st.bar.hitsVer.slice(0, 3), fb: st.bar.fb, fz: st.bar.fz });
    console.log(`     ${tag} bar overlap: ${JSON.stringify(states.map(([n, st]) => [n, st && st.bar ? { ask: st.bar.hitsAsk.length, ver: st.bar.hitsVer.length, fb: st.bar.fb, fz: st.bar.fz } : null]))}`);
    assert.deepEqual(bad, [], "reply text visible inside the ask bar/disclaimer: " + JSON.stringify(bad.slice(0, 4)));
  }]);
  steps.push([`${tag} chevron disc: no reply text (even faded) under the down arrow`, async () => {
    const states = barStates;
    const bad = [];
    for (const [name, st] of states) if (st && st.bar && st.bar.hitsDisc && st.bar.hitsDisc.length) bad.push({ name, hits: st.bar.hitsDisc.slice(0, 3), visBottom: st.bar.visBottom, disc: st.bar.disc });
    console.log(`     ${tag} chevron disc hits: ${JSON.stringify(states.map(([n, st]) => [n, st && st.bar ? { hits: st.bar.hitsDisc.length, visBottom: st.bar.visBottom, discTop: st.bar.disc ? +st.bar.disc.t.toFixed(2) : null } : null]))}`);
    assert.deepEqual(bad, [], "reply text visible under the chevron disc: " + JSON.stringify(bad.slice(0, 4)));
  }]);
  steps.push([`${tag} top fade: pinned question never under the top fade (post states + typing frames), fade returns after it leaves the band`, async () => {
    const bad = [];
    for (const [name, st] of barStates) if (st && st.bar && st.bar.qFaded) bad.push({ name, ft: st.bar.ft, q: st.bar.q, topY: st.bar.topY, topEnd: st.bar.topEnd });
    let fbad = 0, first = null;
    for (const f of data.frames) {
      if (!f || f.bad || !f.bd || !f.pin || !f.qs || !f.qs.length) continue;
      const q = f.qs[f.qs.length - 1], ft = f.bd.ft || 0, topY = f.bd.t + (f.bd.bt || 0);
      if (ft > 0.01 && q[1] > topY && q[0] < topY + ft - 0.5) { fbad++; if (!first) first = { t: f.t, ft, q, topY, state: f.state }; }
    }
    const up = post.afterScrollUp && post.afterScrollUp.bar;
    console.log(`     ${tag} top fade: post-bad=${bad.length} frame-bad=${fbad}${first ? " first=" + JSON.stringify(first) : ""} | scrollUp ft=${up ? up.ft : null} qTop=${up && up.q ? +up.q.t.toFixed(1) : null} topY=${up ? up.topY : null} qFaded=${up ? up.qFaded : null}`);
    assert.equal(bad.length + fbad, 0, `pinned question under the top fade: post=${JSON.stringify(bad.slice(0, 3))} frames=${JSON.stringify(first)} (${fbad} frames)`);
    assert.ok(!up || (up.ft > 0.5 && !up.qFaded), `top fade should return once the pinned question is below/out of the top band after scroll-up: ${JSON.stringify({ ft: up && up.ft, q: up && up.q, topY: up && up.topY, qFaded: up && up.qFaded })}`);
  }]);
  steps.push([`${tag} chevron: .below never set while no text is hidden below the reading box`, async () => {
    const bad = [];
    for (const f of data.frames) {
      if (!f || f.bad || !f.bd || !f.lines) continue;
      const rb = f.bd.b - f.bd.pb; let maxB = null;
      for (const l of f.lines) { const bb = typeof l[2] === "number" ? l[2] : null; if (bb != null && (maxB == null || bb > maxB)) maxB = bb; }
      const hidden = maxB == null ? 0 : Math.max(0, maxB - rb);
      if (f.bd.below && hidden <= 8) bad.push({ t: f.t, hidden: +hidden.toFixed(1), rb: +rb.toFixed(1), maxB: maxB == null ? null : +maxB.toFixed(1), state: f.state });
    }
    console.log(`     ${tag} chevron-empty frames=${bad.length}${bad.length ? " first=" + JSON.stringify(bad[0]) : ""}`);
    assert.equal(bad.length, 0, `below=true with no hidden text (${bad.length} frames): ${JSON.stringify(bad.slice(0, 3))}`);
  }]);
  steps.push([`${tag} no page errors`, async () => assert.deepEqual(data.errs, [], "page errors: " + data.errs.join("; "))]);
  return steps;
}

/* ---- ?clpin=1 skip-short-turns flag cases (fresh phone contexts) ---- */
async function flagOneLiner({ slowClose }) {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(({ code, slow, short }) => {
    try {
      localStorage.setItem("stem-ob", "done");
      for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9");
      localStorage.setItem("stem-welcome-done-" + code, "1");
    } catch { /* */ }
    window.__cpinFlagStreams = 0;
    const f0 = window.fetch;
    window.fetch = (u, o) => {
      if (!/(^|\/)chat$/.test(String(u))) return f0(u, o);
      window.__cpinFlagStreams++;
      const enc = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({
        start(c) {
          c.enqueue(enc.encode(short));
          if (slow) setTimeout(() => { try { c.close(); } catch { /* */ } }, 700);   // first text now, stream closes ~700 ms later (> 300 ms)
          else c.close();
        }
      }), { status: 200, headers: { "content-type": "text/plain" } }));
    };
  }, { code: CODE, slow: !!slowClose, short: SHORT });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7&clpin=1#BANK_CPIN`);
    await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.waitForFunction(() => document.documentElement.classList.contains("ui-v7"), null, { timeout: 5000 });
    await animSettled(page, "body");
    await page.locator("#cluckBtn").tap();
    await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await animSettled(page, "#cluck");
    await page.waitForFunction(() => {
      const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send");
      return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && cl.dataset.state === "peek" && !!ta && !ta.disabled && !!b && !b.disabled && !!cl.querySelector("#clTabEP .cl-starter") && cl.querySelector("#clTabEP .cl-starter").getClientRects().length > 0;
    }, null, { timeout: 8000 });
    await twoFrames(page);
    const ta = page.locator("#cluck .cl-ft .ask textarea");
    await ta.fill(ASKS[0]);
    await page.waitForFunction(() => {
      const cl = document.getElementById("cluck"), t = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send");
      return !!t && t.value.length > 0 && !!b && !b.disabled;
    }, null, { timeout: 5000 });
    await ta.press("Enter");
    await page.waitForFunction(exp => {
      const rs = [...document.querySelectorAll("#clTabEP .cl-thread > .msg:not(.me)")];
      if (rs.length < 1) return false;
      const r = rs[0], w = r.querySelector(".wtext.wreply");
      if (!w) return false;
      const clean = s => String(s || "").replace(/\s+/g, " ").trim();
      const full = clean(w.textContent) === exp;
      const cl = document.getElementById("cluck");
      const b = cl.querySelector(".cl-ft .ask .send"), t = cl.querySelector(".cl-ft .ask textarea");
      return full && !r.querySelector(".wcaret") && !document.querySelector("#clTabEP .wrun") && !cl.classList.contains("wbusy") && !!b && !b.disabled && !!t && !t.disabled;
    }, norm(SHORT), { timeout: 20000 });
    await twoFrames(page);
    const m = await page.evaluate(() => {
      const cl = document.getElementById("cluck"), bar = cl.querySelector(".cl-bar"), q = document.querySelector("#clTabEP .cl-thread > .msg.me");
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const rr = document.querySelector("#clTabEP .cl-thread > .msg:not(.me) .wtext.wreply");
      return { rem, gapEm: (q.getBoundingClientRect().top - bar.getBoundingClientRect().bottom) / rem, pin: cl.classList.contains("cl-pin"), reply: (rr ? rr.textContent : "").replace(/\s+/g, " ").trim(), streams: window.__cpinFlagStreams };
    });
    return { m, errs: page.errs };
  } finally { await ctx.close().catch(() => {}); }
}

const allResults = [];
try {
  for (let s = 0; s < SCENARIOS.length; s++) {
    const sc = SCENARIOS[s];
    console.log(`--- scenario ${sc.name} (${sc.replies.map(r => r === SHORT ? "short" : "long").join(",")}) ---`);
    const data = await runScenario(sc, normExp[s]);
    allResults.push(checkScenario(sc, data));
  }
} catch (e) {
  failures++;
  console.log("FAIL setup/run", "\n     ", String(e && e.stack || e).slice(0, 1600));
}
for (const steps of allResults) for (const [name, fn] of steps) await step(name, fn);
await step(`late 12rem chevron shows when text is hidden (at least one scenario, SSL long last reply)`, async () => {
  const hit = lateChevrons.filter(x => x.hidden > 8 && x.below === true);
  console.log(`     late chevron hidden/below per scenario=${JSON.stringify(lateChevrons)} hit=${hit.map(x => x.scenario).join(",") || "none"}`);
  assert.ok(hit.length >= 1, `no scenario had hidden text below (hidden > 8px) with .cl-bd.below true after the late 12rem block: ${JSON.stringify(lateChevrons)}`);
});
await step("flag skips a one-liner", async () => {
  const { m, errs } = await flagOneLiner({ slowClose: false });
  console.log(`     flag skip: gap=${m.gapEm.toFixed(2)}em pin=${m.pin} reply="${m.reply}" streams=${m.streams}`);
  assert.equal(m.pin, false, `cl-pin must be OFF when the complete one-line stream skips the pin: ${JSON.stringify(m)}`);
  assert.ok(Number.isFinite(m.gapEm) && m.gapEm > 1, `question must not be pinned 0.4em under the header on a skipped one-liner: gap=${m.gapEm.toFixed(2)}em (want > 1em)`);
  assert.equal(m.reply, norm(SHORT), `the one-line reply text is shown: "${m.reply}"`);
  assert.deepEqual(errs, [], "no page errors: " + errs.join("; "));
});
await step("flag pins a slow short reply", async () => {
  const { m, errs } = await flagOneLiner({ slowClose: true });
  console.log(`     flag slow: gap=${m.gapEm.toFixed(2)}em pin=${m.pin} reply="${m.reply}" streams=${m.streams}`);
  assert.equal(m.pin, true, `cl-pin must be ON when the short reply stream closes >300ms after its first text: ${JSON.stringify(m)}`);
  assert.ok(Number.isFinite(m.gapEm) && Math.abs(m.gapEm - 0.4) <= 0.08, `question must be pinned 0.4em (+-0.08) under the header bottom on a slow short reply: gap=${Number.isFinite(m.gapEm) ? m.gapEm.toFixed(2) : "NaN"}em`);
  assert.equal(m.reply, norm(SHORT), `the one-line reply text is shown: "${m.reply}"`);
  assert.deepEqual(errs, [], "no page errors: " + errs.join("; "));
});


/* ---- AC3: drag down while typing stays put; next send opens full again ---- */
await step("AC3: drag down while typing stays at the half stop for the rest of the reply; next send slides full again", async () => {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  const rep1 = Array.from({ length: 140 }, (_, i) => "word" + (i + 1)).join(" ");
  await ctx.addInitScript(({ code, rep }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ } window.__dragReplies = [rep, "Short done."]; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), body = window.__dragReplies.shift() || "Done."; return Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(body)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, { code: CODE, rep: rep1 });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && document.documentElement.classList.contains("ui-v7") && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await page.waitForFunction(() => { const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send"); return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && !!ta && !ta.disabled && !!b; }, null, { timeout: 8000 });
    const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why does the sign flip?"); await ta.press("Enter");
    await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 5000 });
    await page.waitForFunction(() => { const w = document.querySelector("#clTabEP .cl-thread .wtext.wreply"); return w && w.textContent.trim().length > 0 && document.getElementById("cluck").classList.contains("wbusy"); }, null, { timeout: 6000 });
    const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")) || 0);
    const b = await page.locator("#cluck .cl-bar").boundingBox(), x = Math.round(b.x + Math.min(40, b.width * 0.1)), y = Math.round(b.y + b.height * 0.7), cdp = await page.context().newCDPSession(page), touch = (type, ty) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: ty, id: 1 }] });
    await touch("touchStart", y); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    for (const frac of [0.35, 0.7, 1]) { await touch("touchMove", Math.min(VP.height - 4, y + Math.round(half * frac))); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }
    await page.evaluate(() => { window.__lm = performance.now(); }); await page.waitForFunction(() => performance.now() - window.__lm > 90); await touch("touchEnd");
    await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.dataset.state === "peek" && !el.classList.contains("cl-flat"); }, null, { timeout: 5000 });
    const st = await page.evaluate(() => ({ top: +document.getElementById("cluck").getBoundingClientRect().top.toFixed(2), peek: +parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")).toFixed(2), len: (document.querySelector("#clTabEP .cl-thread .wtext.wreply")?.textContent || "").trim().length }));
    await page.waitForFunction(n => (document.querySelector("#clTabEP .cl-thread .wtext.wreply")?.textContent || "").trim().length > n, st.len, { timeout: 5000 });
    const mid = await page.evaluate(() => ({ state: document.getElementById("cluck").dataset.state, top: +document.getElementById("cluck").getBoundingClientRect().top.toFixed(2), qgap: (() => { const q = [...document.querySelectorAll("#clTabEP .cl-thread .msg.me")].at(-1), bar = document.querySelector("#cluck .cl-bar"); return q && bar ? +((q.getBoundingClientRect().top - bar.getBoundingClientRect().bottom) / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)).toFixed(2) : null; })() }));
    assert.equal(mid.state, "peek", "still at the half stop while the same reply types: " + JSON.stringify(mid)); assert.ok(Math.abs(mid.top - st.peek) <= 1, `sheet moved after drag-down: ${st.top} -> ${mid.top} (peek ${st.peek})`); assert.ok(mid.qgap != null && Math.abs(mid.qgap - 0.4) <= 0.12, `question pinned at the half stop: ${mid.qgap}em`);
    await page.waitForFunction(() => { const cl = document.getElementById("cluck"), t = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send"); return t && !t.disabled && b && !b.disabled && !cl.classList.contains("wbusy") && cl.dataset.state === "peek"; }, null, { timeout: 12000 });
    await ta.fill("Second send opens full?"); await ta.press("Enter"); await page.waitForFunction(() => { const el = document.getElementById("cluck"); return el.dataset.state === "full" && Math.abs(el.getBoundingClientRect().top) <= 0.75; }, null, { timeout: 5000 });
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close().catch(() => {}); }
});
/* ---- AC4: first wish on phone v7 (normal + reduced motion): 0 carets, thinking line only ---- */
for (const reduced of [false, true]) await step(`AC4 first wish (${reduced ? "reduced motion" : "normal"}): 0 carets, thinking line on`, async () => {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: reduced ? "reduce" : "no-preference" });
  await ctx.addInitScript(({ code }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } const f0 = window.fetch, reply = "POOF! A wish is a wish. The spring keeps the rest as stored energy. Done."; window.fetch = (u, o) => { if (!/(^|\/)explain$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(); return Promise.resolve(new Response(new ReadableStream({ start(c) { setTimeout(() => { try { c.enqueue(enc.encode(reply)); c.close(); } catch { /* */ } }, 200); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, { code: CODE });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && document.documentElement.classList.contains("ui-v7") && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.click('#q .opt[data-id="b"]'); await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await page.click("#mcGo");
    await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 }); await page.evaluate(() => window.stemClOpen("explain", null)); await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .wtext"), null, { timeout: 6000 });
    await page.evaluate(() => { window.__fw = { caret: 0, typing: 0, think: 0, bad: [], done: false }; const tick = () => { const cl = document.getElementById("cluck"); if (cl) { const x = cl.querySelector(".wtext"), words = (x?.textContent || "").trim(); if (cl.querySelector(".wcaret")) window.__fw.caret++; if (words && x.classList.contains("wrun")) { window.__fw.typing++; if (cl.querySelector(".stg .stg-tx")) window.__fw.think++; else window.__fw.bad.push("no think"); } if (/Done\./.test(words) && !x.classList.contains("wrun")) window.__fw.done = true; } if (!window.__fw.done) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await page.waitForFunction(() => window.__fw?.done, null, { timeout: 12000 });
    const r = await page.evaluate(() => ({ ...window.__fw, finalCaret: document.querySelectorAll("#cluck .wcaret").length, stg: document.querySelector("#cluck .stg .stg-tx")?.textContent || "" }));
    console.log(`     AC4 first ${reduced ? "reduce" : "normal"}: caret=${r.caret} typing=${r.typing} think=${r.think} finalCaret=${r.finalCaret} stg="${r.stg}"`);
    assert.equal(r.caret, 0, "caret frames in first wish: " + r.caret); assert.equal(r.finalCaret, 0, "caret elements after first wish: " + r.finalCaret); assert.equal(r.bad.length, 0, "thinking line missing while words type: " + r.bad.join("; ")); assert.ok(reduced || (r.typing > 0 && r.think === r.typing), `thinking line while words type: ${r.think}/${r.typing}`); assert.ok(r.stg.length > 0, "thinking line missing at the end"); assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close().catch(() => {}); }
});
/* ---- flying bubble proof: lands within 1px, no second jump, at 390x844 and 360x740, keyboard open and closed ---- */
for (const [vp, kb] of [[{ width: 390, height: 844 }, false], [{ width: 390, height: 844 }, true], [{ width: 360, height: 740 }, false], [{ width: 360, height: 740 }, true]]) await step(`bubble proof ${vp.width}x${vp.height} keyboard ${kb ? "open" : "closed"}: lands within 1px, no second jump, sheet full`, async () => {
  const h0 = kb ? vp.height - 320 : vp.height, ctx = await browser.newContext({ viewport: { width: vp.width, height: h0 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(({ code }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ } const f0 = window.fetch, body = "Yes: negative. Endk."; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(); return Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(body)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, { code: CODE });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && document.documentElement.classList.contains("ui-v7") && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await page.waitForFunction(() => { const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send"); return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && !!ta && !ta.disabled && !!b; }, null, { timeout: 8000 });
    const recP = page.evaluate(`new Promise(res => { const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }; const fr = []; let seen = false, gone = 0; const tick = () => { const cl = document.getElementById("cluck"), fly = document.querySelector("body > .ag-fly"), me = [...document.querySelectorAll("#clTabEP .cl-thread > .msg.me")].at(-1); const cs = me && getComputedStyle(me); fr.push({ fly: R(fly), me: R(me), hid: !!cs && (cs.visibility === "hidden" || +cs.opacity === 0), st: cl?.dataset.state || "", top: cl ? +cl.getBoundingClientRect().top.toFixed(2) : null }); if (fly) { seen = true; gone = 0; } else if (seen) gone++; if ((seen && gone >= 4) || fr.length > 600) res(fr); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })`);
    const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why is work negative?"); await page.waitForFunction(() => { const b = document.querySelector("#cluck .cl-ft .ask .send"); return b && !b.disabled; }, null, { timeout: 4000 }); await ta.press("Enter"); if (kb) await page.setViewportSize({ width: vp.width, height: vp.height });
    const fr = await recP, i1 = fr.length - 1 - [...fr].reverse().findIndex(f => f.fly), last = fr[i1], nextIdx = fr.findIndex((f, i) => i > i1 && !f.fly);
    assert.ok(i1 >= 0, "no send-morph clone seen"); const land = Math.max(...last.me.map((v, k) => Math.abs(last.fly[k] - v))), next = fr[nextIdx], jump = next ? Math.max(...last.me.map((v, k) => Math.abs(v - next.me[k]))) : 99;
    console.log(`     bubble ${vp.width}x${vp.height} kb=${kb ? "open" : "closed"}: frames=${fr.length} land=${land.toFixed(2)} jump=${jump.toFixed(2)} hid=${last.hid} end=${JSON.stringify({ state: fr[fr.length - 1].st, top: fr[fr.length - 1].top })}`);
    assert.ok(land <= 1.05, `clone landed ${land.toFixed(2)}px from the bubble`); assert.ok(jump <= 1.05, `bubble jumped ${jump.toFixed(2)}px after the clone left`); assert.equal(last.hid, true, "real bubble visible during the flight"); assert.equal(fr[fr.length - 1].st, "full", "sheet not full at the end"); assert.ok(Math.abs(fr[fr.length - 1].top) <= 0.75, "sheet top not 0 at the end: " + fr[fr.length - 1].top); assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close().catch(() => {}); }
});
/* ---- F1: one movement: no reply word while .ag-fly is visible (fast + slow reply); fly never overlaps thinking line or reply ---- */
for (const [slow, cpu] of [[false, 1], [true, 1], [false, 6]]) await step(`F1 ${slow ? "slow" : "fast"} reply${cpu > 1 ? `, CPU ${cpu}x slower` : ""}: 0 frames with .ag-fly + reply text; 0 fly overlaps thinking/reply; words wait for land + full sheet`, async () => {
  const ctx = await browser.newContext({ viewport: VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(({ code, slow }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ } const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), body = "The direction sets the sign of the work. Counterclockwise means work goes in.", a = body.slice(0, 34), b = body.slice(34); return Promise.resolve(new Response(new ReadableStream({ start(c) { if (!slow) { c.enqueue(enc.encode(body)); c.close(); } else { setTimeout(() => c.enqueue(enc.encode(a)), 180); setTimeout(() => { c.enqueue(enc.encode(b)); c.close(); }, 340); } } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, { code: CODE, slow });
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && document.documentElement.classList.contains("ui-v7") && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await page.waitForFunction(() => { const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"), b = cl.querySelector(".cl-ft .ask .send"); return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && !!ta && !ta.disabled && !!b; }, null, { timeout: 8000 });
    await page.evaluate(() => { window.__f1 = { t0: null, fr: [] }; const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }; const ov = (a, b) => !!a && !!b && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
      const tick = () => { const ep = document.getElementById("clTabEP"), cl = document.getElementById("cluck"), fly = document.querySelector("body > .ag-fly"), fs = fly && getComputedStyle(fly), flyVis = !!fly && fs.display !== "none" && fs.visibility !== "hidden" && +fs.opacity > 0, flyR = flyVis ? R(fly) : null;
        const th = ep?.querySelector(".cl-thread"), rep = th ? [...th.querySelectorAll(".msg:not(.me) .wtext.wreply")].at(-1) : null, txt = (rep?.textContent || "").trim(), stg = ep?.querySelector(".stg-tx"), stgR = stg ? R(stg) : null;
        let repR = null; if (rep && txt) { const rg = document.createRange(); rg.selectNodeContents(rep); const qs = [...rg.getClientRects()].filter(q => q.width > 1 && q.height > 1); if (qs.length) repR = { l: Math.min(...qs.map(q => q.left)), t: Math.min(...qs.map(q => q.top)), r: Math.max(...qs.map(q => q.right)), b: Math.max(...qs.map(q => q.bottom)) }; }
        if (window.__f1.t0 != null) window.__f1.fr.push({ t: performance.now() - window.__f1.t0, fly: !!fly, flyVis, n: txt.length, think: !!stgR, ov: flyVis && ((ov(flyR, stgR)) || (ov(flyR, repR))), state: cl.dataset.state, top: cl.getBoundingClientRect().top });
        requestAnimationFrame(tick); }; document.querySelector("#cluck .ask").addEventListener("submit", () => { window.__f1.t0 = performance.now(); }, true); requestAnimationFrame(tick); });
    const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why is the work negative?");
    if (cpu > 1) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await ta.press("Enter");
    await page.waitForFunction(() => { const fr = window.__f1.fr, seen = fr.some(f => f.fly); return seen && fr.slice(-4).every(f => !f.fly) && fr.some(f => f.n > 0) && fr.at(-1).state === "full"; }, null, { timeout: 12000 });
    await twoFrames(page);
    const fr = { fr: await page.evaluate(() => window.__f1.fr), errs: page.errs };
    const f = fr.fr, flyI = f.findIndex(x => x.fly), lastFly = f.length - 1 - [...f].reverse().findIndex(x => x.fly), landI = f.findIndex((x, i) => i > lastFly && !x.fly), firstWordI = f.findIndex(x => x.n > 0), fullI = f.findIndex(x => x.state === "full" && Math.abs(x.top) <= 0.75);
    const withFlyReply = f.filter(x => x.flyVis && x.n > 0).length, overlaps = f.filter(x => x.ov).length, thinkFirst = !!(f[0] && f[0].think);
    const ms = { landed: f[landI]?.t, firstWord: f[firstWordI]?.t, full: f[fullI]?.t };
    console.log(`     F1 ${slow ? "slow" : "fast"} cpu=${cpu}: frames=${f.length} flyFrames=${f.filter(x => x.fly).length} withFly+reply=${withFlyReply} overlaps=${overlaps} thinkFirst=${thinkFirst} ms=${JSON.stringify(ms)}`);
    assert.ok(flyI >= 0 && landI > lastFly, "no flight seen"); assert.equal(withFlyReply, 0, `frames with visible .ag-fly AND reply text: ${withFlyReply}`); assert.equal(overlaps, 0, `frames where .ag-fly overlaps thinking line/reply: ${overlaps}`); assert.ok(thinkFirst, "thinking line not shown on first send frame"); assert.ok(ms.firstWord != null && ms.firstWord + 0.01 >= ms.landed, `first word ${ms.firstWord} before land ${ms.landed}`); assert.ok(ms.firstWord != null && ms.firstWord + 0.01 >= ms.full, `first word ${ms.firstWord} before full sheet ${ms.full}`); assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close().catch(() => {}); }
});
/* ---- F4: the words wait for the landing and for nothing else, so the landing must always come: disturb the flight, the reply still types ---- */
const F4_REPLY = "The direction sets the sign of the work. Counterclockwise means work goes in.";
const F4 = {
  "sheet closed in mid-flight": async page => { await page.evaluate(() => document.querySelector("#cluck .cl-x").click()); },
  "sheet dragged down in mid-flight": async page => {
    const cdp = await page.context().newCDPSession(page), pt = y => [{ x: 195, y }];
    const y = await page.evaluate(() => { const r = document.querySelector("#cluck .cl-bar").getBoundingClientRect(); return r.top + r.height / 2; });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(y) });
    for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(y + i * 30) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  },
  "screen rotated in mid-flight": async page => { await page.setViewportSize({ width: 740, height: 390 }); await twoFrames(page); await page.setViewportSize(VP); },
  "keyboard closes in mid-flight": async page => { await page.setViewportSize(VP); },
  "network error": async () => {},
  "pinned place out of reach": async () => {},
};
for (const [name, act] of Object.entries(F4)) await step(`F4 ${name}: the flight ends, the question shows, the reply comes`, async () => {
  const ctx = await browser.newContext({ viewport: name.startsWith("keyboard") ? { width: VP.width, height: 520 } : VP, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(({ code, body, fail }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ } const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : fail ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(new Response(body, { status: 200, headers: { "content-type": "text/plain" } })); }, { code: CODE, body: F4_REPLY, fail: name === "network error" });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
  try {
    await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && document.documentElement.classList.contains("ui-v7") && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
    await page.waitForFunction(() => { const cl = document.getElementById("cluck"), ta = cl.querySelector(".cl-ft .ask textarea"); return cl.classList.contains("cl-live") && !cl.classList.contains("cl-flat") && !!ta && !ta.disabled; }, null, { timeout: 8000 });
    if (name.startsWith("pinned place")) await page.addStyleTag({ content: "#cluck .cl-pin-rs { display: none !important; }" });   // no spare room: the body can not scroll that far
    const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why is the work negative?"); await ta.press("Enter");
    if (name !== "network error") await page.waitForSelector("body > .ag-fly", { state: "attached", timeout: 3000 });
    await act(page);
    const seen = () => page.waitForFunction(({ body, fail }) => {
      const me = [...document.querySelectorAll("#clTabEP .msg.me")].at(-1), th = document.querySelector("#clTabEP .cl-thread");
      const text = (th?.textContent || "").replace(/\s+/g, " ");
      return !document.querySelector("body > .ag-fly") && !!me && getComputedStyle(me).visibility === "visible" && text.includes(fail ? "didn't load" : body);
    }, { body: F4_REPLY, fail: name === "network error" }, { timeout: 8000 }).then(() => true, () => false);
    const ok = await seen();
    const st = await page.evaluate(() => { const th = document.querySelector("#clTabEP .cl-thread"); return { fly: document.querySelectorAll("body > .ag-fly").length, text: (th?.textContent || "").slice(-160), state: document.getElementById("cluck").dataset.state }; });
    console.log(`     F4 ${name}: ${JSON.stringify(st)}`);
    assert.ok(ok, `the reply never came: ${JSON.stringify(st)}`); assert.deepEqual(errs, [], "page errors: " + errs.join("; "));
  } finally { await ctx.close().catch(() => {}); }
});
/* ---- desktop: a reply too long to show with its question stops with the question at the top (TQ-9D9FF8); the pin never follows the thread to the desktop width ---- */
/* ---- the sent question and the first line of its answer stay between the header and the ask bar when the sheet changes height, the phone turns, or the sheet is closed and opened (TQ-A65410, TQ-0AE292) ---- */
const KEEP_REPLY = "The sign follows the direction of the loop. ".repeat(4), KEEP_LONG = "The sign follows the direction of the loop. ".repeat(9);
const framesFor = (page, n) => page.evaluate(n => new Promise(r => { const f = () => --n <= 0 ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);
/* each viewport gets a browser of its own, so both run beside the desktop-width steps (two pages of ONE browser disturb each other's touches) */
const keepBrowsers = {};
async function keepBoot(vp, explain = "") {
  const ctx = await (keepBrowsers[vp.width] || browser).newContext({ viewport: vp, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(code => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, CODE);
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
  if (explain) {   // a miss, so Cluck's first reply comes with no send
    await page.evaluate(t => { const f = window.fetch; window.fetch = (u, o) => /(^|\/)explain$/.test(String(u)) ? Promise.resolve(new Response(t, { status: 200, headers: { "content-type": "text/plain" } })) : f(u, o); }, explain);
    await page.click('#q .opt[data-id="b"]'); await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await page.click("#mcGo");
    await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 });
  }
  await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && document.getElementById("cluck").dataset.state === "peek", null, { timeout: 8000 });
  await page.waitForFunction(() => { const b = document.querySelector("#cluck .cl-ft .ask .send"), ta = document.querySelector("#cluck .cl-ft .ask textarea"); return !!b && !!ta && !ta.disabled; }, null, { timeout: 8000 });
  page.cdp = await ctx.newCDPSession(page);
  return page;
}
/* at a stop, and the newest question has not moved for 20 frames */
const keepRest = page => page.waitForFunction(() => { const el = document.getElementById("cluck"), q = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me")].at(-1); const y = q ? Math.round(q.getBoundingClientRect().top) : 0, k = el.dataset.state + y;
  window.__still = window.__stillK === k ? (window.__still || 0) + 1 : 0; window.__stillK = k; return (el.dataset.state === "peek" || el.dataset.state === "full") && window.__still > 20; }, null, { timeout: 8000, polling: "raf" });
async function keepSend(page, text = KEEP_REPLY, msg = "Why is it negative?") {
  const n = await page.evaluate(() => window.__s.length), ta = page.locator("#cluck .cl-ft .ask textarea");
  await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"); return !!t && !t.disabled; }, null, { timeout: 8000 });
  await ta.fill(msg); await ta.press("Enter");
  await page.waitForFunction(n => window.__s.length > n && document.getElementById("cluck").dataset.state === "full", n, { timeout: 8000 });
  await keepRest(page);
  if (text) await keepReply(page, text);
}
async function keepReply(page, text = KEEP_REPLY) {
  await page.evaluate(t => { const h = window.__s.at(-1); h.push(t); h.close(); }, text);
  await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 20000 });
  await framesFor(page, 20);
}
async function keepSwipe(page, x, y0, y1) {
  const t = (type, y) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  await t("touchStart", y0); for (let i = 1; i <= 6; i++) { await t("touchMove", y0 + (y1 - y0) * i / 6); await framesFor(page, 1); } await t("touchEnd");
}
const keepBarY = page => page.evaluate(() => { const r = document.querySelector("#cluck .cl-bar").getBoundingClientRect(); return r.top + r.height / 2; });
const keepSee = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), R = e => e.getBoundingClientRect();
  const q = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me")].at(-1), re = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .wreply")].at(-1);
  const w = document.createTreeWalker(re, NodeFilter.SHOW_TEXT); let line = null;
  for (let t; !line && (t = w.nextNode());) if (t.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); line = g.getClientRects()[0]; }
  const bd = el.querySelector(":scope > .cl-bd:not(.ag-clone)"), more = el.querySelector(".cl-more"), end = Math.min(R(bd).bottom - (parseFloat(getComputedStyle(bd).getPropertyValue("--fb")) || 0), bd.classList.contains("below") ? R(more).top + 4 : 1e9, R(el.querySelector(".cl-ft")).top);
  const rows = []; { const tw = document.createTreeWalker(re, NodeFilter.SHOW_TEXT); for (let t; (t = tw.nextNode());) { const g = document.createRange(); g.selectNodeContents(t); for (const r of g.getClientRects()) if (r.width > 1 && !rows.some(l => Math.abs(l.top - r.top) < 6)) rows.push(r); } }
  const hdrY = R(el.querySelector(".cl-bar")).bottom, whole = rows.filter(r => r.top >= hdrY - 1 && r.bottom <= end + 0.5).length;
  return { lines: rows.length, whole, sheet: el.dataset.state, hdr: Math.round(R(el.querySelector(".cl-bar")).bottom), ask: Math.round(R(el.querySelector(".cl-ft")).top), q: [Math.round(R(q).top), Math.round(R(q).bottom)], line: line ? [Math.round(line.top), Math.round(line.bottom)] : null, pill: el.querySelector(":scope > .cl-bd:not(.ag-clone)").classList.contains("below") };
});
/* at a stop: the question under the header with 2 whole reply lines, or, where those do not fit, the reply's first line there */
function keepSeen(s) {
  const msg = JSON.stringify(s);
  assert.ok(s.line, "the reply has a first line: " + msg);
  if (s.line[0] - s.hdr < 30 && s.line[0] >= s.hdr - 1) { assert.ok(s.q[1] <= s.line[0], "the question is above, one short scroll up: " + msg); return; }
  assert.ok(s.q[0] >= s.hdr - 1 && s.q[1] <= s.ask + 1 && s.q[0] - s.hdr < 30, "the question stands right under the header, or the reply does: " + msg);
  assert.ok(s.whole >= Math.min(2, s.lines), "with the question on top, 2 whole reply lines clear of fade and pill: " + msg);
}
/* a finished reply at full is where the next case starts */
const keepFull = async page => { if (await page.evaluate(() => document.getElementById("cluck").dataset.state) !== "full") await page.locator("#cluck .cl-grab").tap(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 8000 }); await keepRest(page); };
/* in this order on ONE page per viewport: four sends (serve.py allows five), the first three cases share the first reply */
const KEEP_CASES = {
  "keyboard up and down": async p => { await keepSend(p); const vp = p.viewportSize(); await p.locator("#cluck .cl-ft .ask textarea").tap(); await p.setViewportSize({ width: vp.width, height: vp.height - 260 }); await framesFor(p, 15);
    assert.ok(await p.evaluate(() => { const r = document.querySelector("#cluck .cl-ft .ask textarea").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), "the field stays above the keyboard"); await p.setViewportSize(vp); await framesFor(p, 15); },
  "F1 swipe down on the body": async p => { await keepFull(p); await keepSwipe(p, 195, 300, p.viewportSize().height - 40); },   // far enough to settle at half at ANY finger speed: 300 px on 844 sprang back on a slow runner (a slow short swipe is a scroll, by design)
  "F1b tap the reply, drag the header": async p => { await keepFull(p); await keepSwipe(p, 195, 230, 231); await framesFor(p, 5); const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); },
  "F2 turn and back before the words": async p => { await keepSend(p, ""); const clTopPx = () => p.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top"))); const top0 = await clTopPx(), vp = p.viewportSize(); await p.setViewportSize({ width: 844, height: 390 }); await framesFor(p, 10); await p.setViewportSize(vp); await keepRest(p); const top1 = await clTopPx(); console.log(`     F2 ${vp.width}x${vp.height} turn: --cl-top ${top0}px -> ${top1}px`); await keepReply(p); assert.ok(Math.abs(top1 - top0) <= 1, `--cl-top moved after a turn and back: ${top0}px -> ${top1}px`); },
  "F3 close and reopen before the reply": async p => { await keepSend(p, ""); await p.evaluate(() => document.querySelector("#cluck .cl-x").click()); await p.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await p.evaluate(() => window.stemClOpen("explain", null)); await keepRest(p); await keepReply(p); },
  "F5 header drag while the reply stalls": async p => { await keepSend(p, ""); const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); await keepRest(p); await keepReply(p); },
};
const keepCases = async vp => {
  const page = await keepBoot(vp);
  try {
    for (const [name, act] of Object.entries(KEEP_CASES)) await step(`keep ${vp.width}x${vp.height} ${name}`, async () => { await act(page); await keepRest(page); keepSeen(await keepSee(page)); assert.deepEqual(page.errs, []); });
  } finally { await page.context().close(); }
};
/* the settle after the finger is up, frame by frame: the question travels one way, with the sheet */
const keepSettle = async () => {
  const page = await keepBoot(VP);
  try {
    await keepSend(page);
    for (const [name, act] of [["drag", async p => { const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 330); }], ["drag a short way", async p => { const y = await keepBarY(p); await keepSwipe(p, 195, y, y + 130); }], ["handle tap", async p => { await p.locator("#cluck .cl-grab").tap(); }]]) await step(`keep settle after ${name}: the question moves one way only`, async () => {
      await keepFull(page);
      await page.evaluate(() => { window.__fr = []; const el = document.getElementById("cluck"); const f = () => { const q = el.querySelector(":scope > .cl-bd:not(.ag-clone) .cl-thread .msg.me").getBoundingClientRect(); window.__fr.push({ t: performance.now(), s: el.dataset.state, q: q.top, b: q.bottom, h: el.querySelector(".cl-bar").getBoundingClientRect().bottom }); if (window.__fr.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await act(page); await keepRest(page);
      const fr = await page.evaluate(() => window.__fr), a = fr.findIndex(f => f.s === "moving"), b = fr.findIndex((f, i) => i > a && f.s === "peek"), set = fr.slice(a, b + 1);
      assert.ok(a >= 0 && b > a, "the sheet settled to half");
      const d = set.slice(1).map((f, i) => f.q - set[i].q), hid = set.filter(f => f.b <= f.h + 1), last = set.at(-1).q - set.at(-2).q;
      console.log(`     settle ${name}: ${set.length} frames, ${Math.round(set.at(-1).t - set[0].t)} ms, q ${Math.round(set[0].q)} -> ${Math.round(set.at(-1).q)}, fully hidden ${hid.length} frames (${hid.length ? Math.round(hid.at(-1).t - hid[0].t) : 0} ms), rest-frame step ${last.toFixed(1)} px, max step ${Math.max(...d.map(Math.abs)).toFixed(1)} px`);
      assert.ok(d.every(x => x >= -1) || d.every(x => x <= 1), "one direction: " + d.map(Math.round).join(","));
      assert.ok(Math.abs(last) <= 8, "no second step in the rest frame: " + last);
      keepSeen(await keepSee(page));
    });
    await step("keep a pull at full that springs back leaves the text where the finger put it", async () => {
      await keepFull(page);
      const top = () => page.evaluate(() => Math.round(document.querySelector("#cluck > .cl-bd .cl-thread .msg.me").getBoundingClientRect().top));
      const was = await top(), scrolled = await page.evaluate(() => Math.round(document.querySelector("#cluck > .cl-bd").scrollTop));
      const half = await page.evaluate(() => parseFloat(document.getElementById("cluck").style.getPropertyValue("--cl-top")));
      const t = (type, y) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y, id: 1 }] }), y1 = 200 + scrolled + Math.round(half * 0.3);
      await t("touchStart", 200); for (let i = 1; i <= 6; i++) { await t("touchMove", 200 + (y1 - 200) * i / 6); await framesFor(page, 1); } await framesFor(page, 12); await t("touchEnd"); await keepRest(page);
      assert.equal(await page.evaluate(() => document.getElementById("cluck").dataset.state), "full", "the sheet sprang back");
      const now = await top(); assert.ok(Math.abs(now - was - scrolled) <= 2, `the finger moved the text ${scrolled} px down, it ended ${now - was} px from where it was`);
    });
  } finally { await page.context().close(); }
};
/* the line first fully under the header: where the student reads */
const keepReading = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), top = el.querySelector(".cl-bar").getBoundingClientRect().bottom, w = document.createTreeWalker(el.querySelector(":scope > .cl-bd:not(.ag-clone)"), NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) { if (!t.textContent.trim() || t.parentElement.closest(".sr-only, [hidden], .stg")) continue; const g = document.createRange(); g.selectNodeContents(t);
    const rs = [...g.getClientRects()], i = rs.findIndex(r => r.width > 1 && r.top >= top - 0.5); if (i >= 0) { window.__line = [t, i]; return Math.round(rs[i].top - top); } }
  return null;
});
const keepLineNow = page => page.evaluate(() => { const [t, i] = window.__line, g = document.createRange(); g.selectNodeContents(t); return Math.round(g.getClientRects()[i].top - document.querySelector("#cluck .cl-bar").getBoundingClientRect().bottom); });
const keepHand = vp => step(`keep ${vp.width}x${vp.height} a real scroll up to an older message survives a drag and a reopen; no pin after a reload`, async () => {
  const page = await keepBoot(vp);
  try {
    await step(`keep ${vp.width}x${vp.height} long answer, swipe down: pill and first line`, async () => { await keepSend(page, KEEP_LONG); await keepSwipe(page, 195, 300, page.viewportSize().height - 40); await keepRest(page); const seen = await keepSee(page); assert.ok(seen.pill, "the scroll pill shows"); keepSeen(seen); });
    await keepFull(page); await keepSend(page, KEEP_REPLY, "And now?");
    await keepSwipe(page, 195, 200, 420); await framesFor(page, 30); await keepRest(page);
    assert.ok((await keepSee(page)).q[0] > vp.height / 3, "the swipe scrolled to older text: " + JSON.stringify(await keepSee(page)));
    const from = await keepReading(page);   // where the swipe's momentum left the line, px under the header
    const y = await keepBarY(page); await keepSwipe(page, 195, y, y + 330); await keepRest(page);
    assert.equal(await page.evaluate(() => document.getElementById("cluck").dataset.state), "peek");
    const a = await keepLineNow(page); assert.ok(Math.abs(a - from) <= 2, `after the drag the line being read keeps its place under the header: ${from} px before, got ${a}`);
    await page.evaluate(() => document.querySelector("#cluck .cl-x").click()); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await page.evaluate(() => window.stemClOpen("explain", null)); await keepRest(page);
    const b = await keepLineNow(page); assert.ok(Math.abs(b - from) <= 2, `after a reopen the line being read keeps its place under the header: ${from} px before, got ${b}`);
    const pinned = () => page.evaluate(() => document.getElementById("cluck")?.classList.contains("cl-pin") ?? false);
    const open = async () => { await page.evaluate(() => window.stemClOpen("explain", null)); await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek", null, { timeout: 8000 }); await framesFor(page, 30); };
    if (vp !== VP) return;                                             // once is enough: the reload path has no size in it
    await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 }); await open();
    assert.equal(await pinned(), false, "no pin after a reload");
  } finally { await page.context().close(); }
});

/* an iPhone 390 in Safari with its bars: the half stop is high enough for 2 reply lines */
const keepShort = vp => step(`keep ${vp.width}x${vp.height} half: 2 whole reply lines after a swipe and after a reopen in the wait, and the first line stays put while it types`, async () => {
  const page = await keepBoot(vp);
  try {
    const two = async tag => { const s = await keepSee(page); assert.equal(s.sheet, "peek", tag); keepSeen(s); assert.ok(s.whole >= 2, `${tag}: 2 whole reply lines clear of header, fade and pill: ` + JSON.stringify(s)); };
    await keepSend(page); await keepSwipe(page, 195, 240, page.viewportSize().height - 40); await keepRest(page); await two("after the swipe");
    await keepSend(page, "", "And now?"); await page.evaluate(() => document.querySelector("#cluck .cl-x").click()); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 4000 }); await page.evaluate(() => window.stemClOpen("explain", null)); await keepRest(page);
    await page.evaluate(() => { window.__ys = []; const el = document.getElementById("cluck"); const f = () => { const re = [...el.querySelectorAll(":scope > .cl-bd:not(.ag-clone) .cl-thread .wreply")].at(-1), t = document.createTreeWalker(re, NodeFilter.SHOW_TEXT).nextNode(); if (t?.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(t); const r = g.getClientRects()[0]; if (r) window.__ys.push(r.top); } if (window.__ys.length < 900) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await keepReply(page); await keepRest(page); await two("reopened in the wait, then answered");
    const ys = await page.evaluate(() => window.__ys);
    assert.ok(ys.length > 5 && Math.max(...ys) - Math.min(...ys) <= 0.5, `the first reply line moved ${Math.max(...ys) - Math.min(...ys)} px after the first word (${ys.length} frames)`);
    assert.deepEqual(page.errs, []);
  } finally { await page.context().close(); }
});
const keepViewport = async vp => {
  keepBrowsers[vp.width] = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
  try { await keepCases(vp); await keepHand(vp); if (vp === VP) await keepShort({ width: 390, height: 664 }); } finally { await keepBrowsers[vp.width].close().catch(() => {}); delete keepBrowsers[vp.width]; }
};
const deskWidth = async () => {
  for (const from of ["desktop", "phone, then desktop width"]) await step(`${from}: a long finished reply stops with the question at the top and reply lines under it, no pin left at 1280`, async () => {
    const phone = from !== "desktop", ctx = await browser.newContext({ viewport: phone ? VP : { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "no-preference" });
    await ctx.addInitScript(({ code }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ } const f0 = window.fetch, long = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the work.`).join("\n") + "\nEndk."; window.fetch = (u, o) => { const m = /(^|\/)(explain|chat)$/.exec(String(u)); return m ? Promise.resolve(new Response(m[2] === "chat" ? long : "First text. Done.", { status: 200, headers: { "content-type": "text/plain" } })) : f0(u, o); }; }, { code: CODE });
    const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
    try {
      await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
      await page.click('#q .opt[data-id="b"]'); await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await page.click("#mcGo");
      await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 }); await page.evaluate(() => window.stemClOpen("explain", null));
      const ready = () => page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !document.querySelector("#cluck .wrun") && /Done\./.test(document.querySelector("#cluck .wtext")?.textContent || ""); }, null, { timeout: 15000 });
      const ask = async n => { const t = page.locator("#cluck .cl-ft .ask textarea"); await t.fill("Why is the work negative?"); await t.press("Enter"); await page.waitForFunction(n => { const r = [...document.querySelectorAll("#clTabEP .cl-thread .wreply")]; return r.length === n && /Endk\./.test(r.at(-1).textContent) && !document.querySelector("body > .ag-fly") && !document.querySelector("#cluck .cl-thread > .msg:last-child .stg-line[data-state=run]"); }, n, { timeout: 25000 }); };
      await ready(); await ask(1);
      if (phone) { assert.ok(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-pin")), "the phone turn is pinned"); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForFunction(() => document.documentElement.classList.contains("side"), null, { timeout: 5000 }); await ready(); await ask(2); }
      const m = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { const cl = document.getElementById("cluck"), bd = document.querySelector("#clTabEP").parentElement; r({ pin: cl.classList.contains("cl-pin"), spare: document.querySelector("#clTabEP > .cl-pin-rs").getBoundingClientRect().height, over: +([...document.querySelectorAll("#clTabEP .cl-thread .wreply")].at(-1).getBoundingClientRect().bottom - (bd.getBoundingClientRect().bottom - parseFloat(getComputedStyle(bd).paddingBottom))).toFixed(1), q: +([...document.querySelectorAll("#clTabEP .cl-thread .msg.me")].at(-1).getBoundingClientRect().top - bd.getBoundingClientRect().top).toFixed(1), more: bd.classList.contains("below"), at: +([...document.querySelectorAll("#clTabEP .cl-thread .msg.me")].at(-1).getBoundingClientRect().top - bd.getBoundingClientRect().top - parseFloat(getComputedStyle(bd).paddingTop)).toFixed(1), lines: (() => { const g = document.createRange(); g.selectNodeContents([...document.querySelectorAll("#clTabEP .cl-thread .wreply")].at(-1)); const b = bd.getBoundingClientRect().bottom - parseFloat(getComputedStyle(bd).paddingBottom); return new Set([...g.getClientRects()].filter(r => r.width > 1 && r.height > 1 && r.bottom <= b + 0.5).map(r => Math.round(r.top))).size; })() }); }))));
      console.log(`     ${from}: ${JSON.stringify(m)}`);
      assert.equal(m.pin, false, "a pin at 1280"); assert.equal(m.spare, 0, "spare room at 1280"); assert.ok(Math.abs(m.at) <= 2 && m.lines >= 3, "the question is not at the top edge with 3 reply lines under it: " + JSON.stringify(m)); assert.ok(m.over > 1 && m.more, "more below, and the arrow says so: " + JSON.stringify(m)); assert.deepEqual(errs, []);
    } finally { await ctx.close().catch(() => {}); }
  });
};
/* desktop: once the student moves the list by hand while a reply types, the finished reply moves nothing; with no hand it stops at the question (TQ-9D9FF8) */
const deskHand = async () => {
  for (const hand of ["no hand", "a click in the list", "wheel down", "wheel up", "tap on the arrow"]) await step(`desktop, ${hand} while the reply types: the end of the reply ${/no hand|click/.test(hand) ? "puts the question at the top" : "moves nothing"}`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "reduce" });
    await ctx.addInitScript(({ code }) => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-" + code, "1"); } catch { /* */ }
      const f0 = window.fetch; window.fetch = (u, o) => { const m = /(^|\/)(explain|chat)$/.exec(String(u)); if (!m) return f0(u, o); if (m[2] === "explain") return Promise.resolve(new Response("First text. Done.", { status: 200, headers: { "content-type": "text/plain" } }));
        const enc = new TextEncoder(); return Promise.resolve(new Response(new ReadableStream({ start(c) { window.__h = { push: t => c.enqueue(enc.encode(t)), close: () => c.close() }; } }), { status: 200, headers: { "content-type": "text/plain" } })); }; }, { code: CODE });
    const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
    try {
      await page.goto(`${BASE}/?ui=v7#BANK_CPIN`); await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
      await page.click('#q .opt[data-id="b"]'); await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 }); await page.click("#mcGo");
      await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 5000 }); await page.evaluate(() => window.stemClOpen("explain", null));
      await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"); return !!t && !t.disabled && !document.querySelector("#cluck .wrun") && /Done\./.test(document.querySelector("#cluck .wtext")?.textContent || ""); }, null, { timeout: 15000 });
      const body = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the work.`).join("\n") + "\n";
      const send = async () => { await page.evaluate(() => { window.__h = null; }); const t = page.locator("#cluck .cl-ft .ask textarea"); await t.fill("Why is the work negative?"); await t.press("Enter"); await page.waitForFunction(() => !!window.__h, null, { timeout: 5000 }); await page.evaluate(b => window.__h.push(b), body); await page.waitForFunction(() => /Line 30 of/.test([...document.querySelectorAll("#clTabEP .cl-thread .wreply")].at(-1)?.textContent || ""), null, { timeout: 25000 }); };
      const end = async () => { await page.evaluate(() => { window.__h.push("Endk."); window.__h.close(); }); await page.waitForFunction(() => /Endk\./.test([...document.querySelectorAll("#clTabEP .cl-thread .wreply")].at(-1)?.textContent || "") && !document.querySelector("#cluck .wrun") && !document.querySelector("#cluck .cl-thread > .msg:last-child .stg-line[data-state=run]"), null, { timeout: 25000 }); await framesFor(page, 4); };
      const see = () => page.evaluate(() => { const bd = document.querySelector("#clTabEP").parentElement; return { st: Math.round(bd.scrollTop), q: +([...document.querySelectorAll("#clTabEP .cl-thread .msg.me")].at(-1).getBoundingClientRect().top - bd.getBoundingClientRect().top - parseFloat(getComputedStyle(bd).paddingTop)).toFixed(1) }; });
      if (hand === "wheel up") { await send(); await end(); }   // older text to scroll up to
      await send();
      const before = await see();
      if (hand === "tap on the arrow") await page.locator("#cluck .cl-more").click();
      else if (hand === "a click in the list") await page.locator("#cluck > .cl-bd:not(.ag-clone) .cl-thread .wreply").last().click({ position: { x: 20, y: 8 } });
      else if (hand !== "no hand") { const r = await page.locator("#cluck > .cl-bd:not(.ag-clone)").boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.wheel(0, hand === "wheel up" ? -3000 : 3000); }
      if (!/no hand|click/.test(hand)) await page.waitForFunction(v => Math.abs(document.querySelector("#clTabEP").parentElement.scrollTop - v) > 20, before.st, { timeout: 5000 });
      await page.evaluate(() => new Promise(r => { const bd = document.querySelector("#clTabEP").parentElement; let was = -1, same = 0; const f = () => { same = bd.scrollTop === was ? same + 1 : 0; was = bd.scrollTop; same > 20 ? r() : requestAnimationFrame(f); }; requestAnimationFrame(f); }));   // the hand's own scroll has ended
      const held = await see(); await end(); const after = await see();
      console.log(`     ${hand}: ${JSON.stringify({ before, held, after })}`);
      if (/no hand|click/.test(hand)) assert.ok(Math.abs(after.q) <= 2, "the question is not at the top: " + JSON.stringify(after));
      else assert.ok(Math.abs(after.st - held.st) <= 1, `the finished reply moved the list: scrollTop ${held.st} -> ${after.st}`);
      assert.deepEqual(errs, []);
    } finally { await ctx.close().catch(() => {}); }
  });
};
/* the phone's half stop: a touch moves nothing, and 2 lines stand whole above the "N lines" pill */
const HALF_LONG = Array.from({ length: 13 }, (_, i) => `Point ${i + 1}: more work goes in than comes out here.`).join("\n\n");
const HALF_FORMULA = "The work over one cycle is the loop area:\n\n$$W = -\\oint P\\,dV$$\n\nSo the net work done by the gas is negative and heat flows out into the room around it, which is why the sign is negative.\n\nThe loop runs counterclockwise, so more work goes in than comes out.";
/* every drawn line of the sheet's body (screen y); a drawn formula is one line, with its box */
const halfSee = page => page.evaluate(() => {
  const el = document.getElementById("cluck"), bd = el.querySelector(":scope > .cl-bd:not(.ag-clone)"), rows = [], seen = new Set();
  const w = document.createTreeWalker(bd, NodeFilter.SHOW_TEXT);
  for (let t; (t = w.nextNode());) {
    const p = t.parentElement; if (!t.textContent.trim() || p.closest(".sr-only, .katex-mathml, [hidden]")) continue;
    const box = p.closest(".katex-display"); if (box && seen.has(box)) continue; seen.add(box);
    const g = document.createRange(); g.selectNodeContents(t);
    let base = 0;   // from a text rect's top to its baseline: a zero-height inline box sits on it
    if (!box) { const m = document.createElement("span"); m.style.display = "inline-block"; t.before(m); const r = g.getClientRects()[0]; if (r) base = m.getBoundingClientRect().bottom - r.top; m.remove(); g.selectNodeContents(t); }
    for (const r of box ? [box.getBoundingClientRect()] : g.getClientRects()) if (r.width > 1) rows.push({ t: r.top, b: r.bottom, base: box ? r.bottom : r.top + base, box: !!box, reply: !!p.closest(".wreply") });
  }
  const re = []; for (const r of rows.filter(r => r.reply)) { const l = re.at(-1); if (l && r.t < l.b - 2) { l.b = Math.max(l.b, r.b); l.base = Math.max(l.base, r.base); } else re.push({ ...r }); }
  const hdr = el.querySelector(".cl-bar").getBoundingClientRect().bottom, first = rows.find(r => r.b > hdr + 1);
  const more = el.querySelector(".cl-more"), q = [...bd.querySelectorAll(".msg.me")].at(-1)?.getBoundingClientRect();
  return { state: el.dataset.state, q: q ? [q.top, q.bottom] : null, hdr, gap: first ? first.t - hdr : 0, tops: rows.map(r => r.t), re, pill: bd.classList.contains("below") ? more.getBoundingClientRect().top + parseFloat(getComputedStyle(more, "::before").top) : null };   // the pill as it is seen
});
async function halfTouch(page, tag) {   // the text rides with the header: each line keeps its place under it (TQ-23CFC2)
  const y = await keepBarY(page), t = (type, at) => page.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 120, y: at, id: 1 }] });
  for (const dy of [-6, -150, 6]) {
    const a = await halfSee(page); assert.equal(a.state, "peek", tag);
    await t("touchStart", y); await framesFor(page, 2); await t("touchMove", y + dy); await framesFor(page, 3);
    const d = await halfSee(page), all = d.hdr - a.hdr, moved = Math.max(...a.tops.map((v, i) => Math.abs(d.tops[i] - v - all)));
    await t("touchMove", y); await framesFor(page, 12); await t("touchEnd"); await keepRest(page);
    assert.equal(d.state, "dragging", tag);
    assert.ok(moved <= 1, `${tag}: a header touch and ${dy} px moved a line ${moved.toFixed(1)} px`);
  }
}
const toHalf = async page => { const y = await keepBarY(page); await keepSwipe(page, 195, y, y + 330); await keepRest(page); assert.equal((await halfSee(page)).state, "peek", "at half"); };
const keepHalf = async () => {
  const with_ = async (vp, explain, fn) => { const page = await keepBoot(vp, explain); try { await fn(page); assert.deepEqual(page.errs, []); } finally { await page.context().close(); } };
  await step("half: a touch on the header keeps every line at its place under the header (long reply after a send)", () => with_(VP, "", async page => {
    await keepSend(page, HALF_LONG); await toHalf(page); await halfTouch(page, "after a send");
  }));
  await step("half: a touch on the header keeps every line at its place under the header (long reply, opened and rested, no send)", () => with_(VP, HALF_LONG, async page => {
    await page.waitForFunction(() => /Point 13/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 20000 }); await keepRest(page);
    await halfTouch(page, "no send");
  }));
  await step("half to full by the grab, no send: the text travels with the sheet and no dead space stays under the header", () => with_(VP, HALF_LONG + "\n\nPoint 14: and more.\n\nPoint 15: and more.\n\nPoint 16: the end.", async page => {   // longer than the full sheet: no free room
    await page.waitForFunction(() => /Point 16: the end/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 20000 }); await keepRest(page);
    await page.evaluate(() => { window.__fr = []; const el = document.getElementById("cluck"), w = el.querySelector(":scope > .cl-bd:not(.ag-clone) .wtext"), n = document.createTreeWalker(w, NodeFilter.SHOW_TEXT).nextNode(), g = document.createRange(); g.selectNodeContents(n);
      const f = () => { window.__fr.push([g.getClientRects()[0].top, el.querySelector(".cl-bar").getBoundingClientRect().bottom]); if (window.__fr.length < 200) requestAnimationFrame(f); }; f(); });
    await page.locator("#cluck .cl-grab").tap(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full", null, { timeout: 8000 }); await keepRest(page);
    const fr = await page.evaluate(() => window.__fr), step_ = i => Math.max(...fr.slice(1).map((f, k) => Math.abs(f[i] - fr[k][i]))), s = await halfSee(page);
    console.log(`     no send, half to full: gap ${s.gap.toFixed(1)}, biggest step text ${step_(0).toFixed(1)}, header ${step_(1).toFixed(1)}`);
    const card = await page.evaluate(() => { const el = document.getElementById("cluck"), c = el.querySelector(":scope > .cl-bd:not(.ag-clone) .vc-slot"); return c ? c.getBoundingClientRect().top - el.querySelector(".cl-bar").getBoundingClientRect().bottom : Infinity; });
    const gap = Math.min(s.gap, card);   // TQ-A1B0C1: the card stands first now, above its reply: the space is measured to it (its words start a padding lower)
    assert.ok(gap <= 16 && gap >= -1, `dead space under the header at full: ${gap.toFixed(1)} px`);
    assert.ok(step_(0) <= step_(1) + 8, `the text jumped ${step_(0).toFixed(1)} px in one frame, the sheet ${step_(1).toFixed(1)}`);
  }));
  const halfPill = (name, vp, text, check) => step(`half ${vp.width}x${vp.height} ${name}`, () => with_(vp, "", async page => {
    await keepSend(page, text); await toHalf(page);
    const s = await halfSee(page);
    assert.ok(s.pill !== null, "the pill shows");
    check(s, s.re.filter(l => l.t >= s.hdr - 1), JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q, re: s.re.slice(0, 3) }));
  }));
  const twoFree = (s, re, msg) => assert.ok(re.length >= 2 && re[1].base <= s.pill + 0.5, "2 reply lines clear of the pill to their baseline: " + msg);
  await halfPill("long: the question stays whole under the header and 2 reply lines are clear of the pill", VP, HALF_LONG, (s, re, msg) => {
    assert.ok(s.q[0] >= s.hdr - 1 && s.q[0] - s.hdr < 30 && s.q[1] <= s.pill, "the question stands whole under the header: " + msg); twoFree(s, re, msg);
  });
  await halfPill("long: 2 reply lines are clear of the pill", { width: 390, height: 664 }, HALF_LONG, twoFree);
  await halfPill("formula: the drawn formula is whole above the pill", VP, HALF_FORMULA, (s, re, msg) => {
    const f = re.find(l => l.box); assert.ok(f && f.b <= s.pill + 0.5, "the formula is whole: " + msg);
  });
};
await Promise.all([deskWidth().then(deskHand), keepViewport(VP), keepViewport({ width: 360, height: 640 })]);
/* TQ-D07A96: chat, next problem, back: the sheet opens on the student's question with the reply under it, not on the oldest text */
for (const reload of [false, true]) for (const vp of [VP, { width: 390, height: 664 }]) await step(`${reload ? "reload" : "next + back"} ${vp.width}x${vp.height}: the sheet opens on the last question and its reply`, async () => {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); for (const c of [1, 2]) localStorage.setItem("stem-welcome-done-CALC1_NBCK" + c, "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; });
  try {
    const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    const at = code => page.waitForFunction(c => !document.getElementById("splash") && window.stemBank?.code && location.hash === "#" + c && !document.getElementById("freeze").hidden, code, { timeout: 15000 });
    const openSheet = async () => { await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck .cl-ft .ask textarea"), null, { timeout: 8000 }); };
    await page.goto(`${BASE}/?ui=v7#BANK_NBCK`); await at("CALC1_NBCK1");
    await openSheet(); await keepSend(page, HALF_LONG);
    if (reload) { await page.reload(); await at("CALC1_NBCK1"); }
    else for (const code of ["CALC1_NBCK2", "CALC1_NBCK1"]) { await page.evaluate(c => { location.hash = "#" + c; }, code); await at(code); await framesFor(page, 30); }
    await openSheet(); await keepRest(page);
    const s = await halfSee(page), re = s.re.filter(l => l.t >= s.hdr - 1), msg = JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q, re: s.re.slice(0, 3) });
    assert.ok(re.length >= 2 && re[1].base <= (s.pill ?? vp.height) + 0.5, "2 reply lines: " + msg);
    if (vp === VP) assert.ok(s.q[0] - s.hdr >= 0 && s.q[0] - s.hdr <= 16, "the question stands under the header: " + msg);
    else assert.ok(re[0].t - s.hdr <= 60, "the last question or its reply is at the header: " + msg);
    if (reload) { assert.equal(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-pin")), false, "placed, not pinned"); page.cdp = await ctx.newCDPSession(page); await halfTouch(page, "after a reload"); }
    assert.deepEqual(page.errs, []);
  } finally { await ctx.close(); }
});
/* the first reply above the question is not cached: after a reload it arrives after the one placement and grows the list */
for (const [height, reducedMotion] of [[844, "reduce"], [844, "no-preference"], [664, "no-preference"]]) await step(`reload ${VP.width}x${height}, 2 verdict cards, 3 line first reply, motion ${reducedMotion}: the question ends under the header`, async () => {
  const ctx = await browser.newContext({ viewport: { width: VP.width, height }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); localStorage.setItem("stem-welcome-done-CALC1_NBCK1", "1"); } catch { /* */ }
    window.__s = []; const f0 = window.fetch; window.fetch = (u, o) => { if (!/(^|\/)chat$/.test(String(u))) return f0(u, o); const enc = new TextEncoder(), h = {}; window.__s.push(h);
      return Promise.resolve(new Response(new ReadableStream({ start(c) { h.push = t => c.enqueue(enc.encode(t)); h.close = () => c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }; });
  await ctx.route(/\/explain$/, r => r.fulfill({ status: 200, contentType: "text/plain", body: "QUACK. Check the direction of the loop on the plot first. Then decide which way the area counts, and look at the sign once more before you pick." }));
  try {
    const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    const at = () => page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden, null, { timeout: 15000 });
    const typed = () => page.waitForFunction(() => /before you pick/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 20000 });
    await page.goto(`${BASE}/?ui=v7#BANK_NBCK`); await at();
    for (const [i, id] of ["b", "c"].entries()) { await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo"); await page.waitForFunction(n => window.__drill.state.tries.length === n, i + 1, { timeout: 8000 }); }
    await page.locator("#cluckBtn").tap(); await typed(); await keepSend(page, HALF_LONG);
    await page.reload(); await at(); await framesFor(page, 60); await page.locator("#cluckBtn").tap(); await typed(); await keepRest(page);
    const s = await halfSee(page), re = s.re.filter(l => l.t >= s.hdr - 1), msg = JSON.stringify({ hdr: s.hdr, pill: s.pill, q: s.q });
    assert.equal(await page.locator("#clTabEP .vc-slot").count(), 2, "2 cards");
    if (height === 844) assert.ok(s.q[0] - s.hdr >= 0 && s.q[0] - s.hdr <= 16, "the question stands under the header: " + msg);
    else assert.ok(s.q[0] - s.hdr <= 16 && re.length >= 2 && re[0].t - s.hdr <= 60 && re[1].base <= s.pill + 0.5, "the question or its reply is at the header, 2 lines free: " + msg);
    assert.equal(await page.evaluate(() => document.getElementById("cluck").classList.contains("cl-pin")), false, "no pin left");
    assert.deepEqual(page.errs, []);
  } finally { await ctx.close(); }
});
await keepSettle();
await keepHalf();
await browser.close().catch(() => {});
kill();
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
