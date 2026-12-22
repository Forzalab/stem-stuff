// Cluck sheet pin / typing stability smoke (phone 412x839). Proves the Cluck sheet pin bug on main:
//   node tests/cluck-pin.smoke.mjs <port>                  -> RED on main 8f8edb36 (end jump + pin)
//   MUTANT=scroll node tests/cluck-pin.smoke.mjs <port>    -> RED, catches a >0.08rem move while typing
//   MUTANT=space  node tests/cluck-pin.smoke.mjs <port>    -> RED, catches scroll-past-last-line slack >0.35rem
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
if (MUTANT && MUTANT !== "scroll" && MUTANT !== "space") { console.error(`MUTANT must be "scroll" or "space" (got ${JSON.stringify(MUTANT)})`); process.exit(2); }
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
const VP = { width: 412, height: 839 };
const norm = s => String(s || "").replace(/\s+/g, " ").trim();
const normExp = SCENARIOS.map(s => s.replies.map(norm));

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
  const readingBottom = br.bottom - padB;
  const scrollHidden = bd.scrollHeight - bd.scrollTop - bd.clientHeight;
  const textBelow = Math.max(0, (lastBottom == null ? readingBottom : lastBottom) - readingBottom);   // hidden reply text below the reading box; excludes the .cl-pin-rs spare room
  const raw = scrollHidden - textBelow;
  return { rem, pastRem: +(Math.max(0, raw) / rem).toFixed(3), raw: +raw.toFixed(2), hidden: +textBelow.toFixed(2), scrollHidden: +scrollHidden.toFixed(2), below: bd.classList.contains("below"), lastBottom: lastBottom == null ? null : +lastBottom.toFixed(2), readingBottom: +readingBottom.toFixed(2), scrollTop: +bd.scrollTop.toFixed(2), scrollHeight: bd.scrollHeight, clientHeight: bd.clientHeight };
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
  const disc = mr ? { l: mr.l + 8, r: mr.r - 8, t: mr.t + 8, b: mr.b - 8 } : null;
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
  return { fb, fz, ft, bt, topY: +topY.toFixed(2), topEnd: +topEnd.toFixed(2), q, qFaded, visBottom: +visBottom.toFixed(2), solidY: +solidY.toFixed(2), ask, ver, disc,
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
        const r = ep.querySelector(".cl-thread .wtext.wreply .wcaret");
        if (!r) return;                                              // only while a reply is typing (caret present)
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
          caret: !!ep.querySelector(".cl-thread .wcaret"),
          wrun: !!ep.querySelector(".wrun"),
          stgRun: !!ep.querySelector(".stg-tx.stg-run"),
          stgTx: !!ep.querySelector(".stg-tx"),
          sendDis: !!(cl.querySelector(".cl-ft .send") && cl.querySelector(".cl-ft .send").disabled),
          qs: qs.map(m => { const r = m.getBoundingClientRect(); return [r2(r.top), r2(r.bottom)]; }),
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
      if (MUTANT === "space") {
        await page.evaluate(() => {
          const w = document.querySelector("#clTabEP .cl-thread > .msg:not(.me):last-child .wtext.wreply");
          if (w && !w.querySelector(".cpin-empty")) {
            const d = document.createElement("div"); d.className = "cpin-empty"; d.style.height = "5rem"; d.style.width = "1px"; d.setAttribute("aria-hidden", "true"); w.append(d);
          }
        });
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
      const mine = changes.filter(c => c.idx >= win[0] && c.idx < win[1]);
      for (const c of mine) {
        const last = eps[eps.length - 1];
        // a headless rAF stall (>150 ms) inside one ease-out glide: keep a smaller same-direction tail in the same episode
        const stallTail = last && c.t - last.endT > 150 && c.t - last.endT <= 300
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
  return {
    qIdx, doneIdx, firstWordIdx, typingAt, changes: changes.length, movedTypingFrames, movedTypingMaxRem,
    glides, episodesBySend, pinGapEm, pinFrameIdx, firstWordDeltaMs, endJumpFrames, endJumpMaxRem, endJumpSend, endJumpEvents, reversals,
    typingScrollPastMax: +typingScrollPastMax.toFixed(3), typingScrollPastAt,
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

await browser.close().catch(() => {});
kill();
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
