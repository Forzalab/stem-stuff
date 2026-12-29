// REVEAL-TRAY (demo flow, Nov 3, shots 05/06 + INDEX: Exam 3 num item, sugar):
//   reveal  after the 2nd miss the answer strip's drawer (Ask Cluck + close; absolute, under the bar) lay on the reveal line
//           "Not it. The answer is <value>": the value was hidden behind the tray. The line must show whole, drawer open or closed,
//           and closing the drawer still moves nothing (strip-layers' reflow 0)
//   toast   the stage toast ("Ready when you are.") sat on the hint card on desktop: it may never lie on the hint card (#fb)
// 393 phone (touch) + 1280 + 721, sugar. Own serve.py + a throwaway bank (no brain bank). No page.clock.   node tests/reveal-tray.pw.mjs <port> [shots dir]
//   RT_W=393 or RT_W=1280,721 picks the widths (default all).
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";   // the second try waits 10 s (retry-wait.pw.mjs)
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state (a fixed sleep loses the race on a loaded runner)
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : 8888, BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "reveal-tray-")), BANKS = join(TMP, "banks"), SHOTS = process.argv[3] || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const txt = md => [{ type: "text", md }];
const PROBS = [1, 2].map(n => ({ code: `PHYS_RT${n}`, title: `Roll ${n}`, type: "num", answer: "1.38", tol: 0.01, unit: "m/s", how: "Number only, in m/s.",
  body: txt(`A solid sphere rolls without slipping down a ${n}.0 m ramp. How fast is it moving at the bottom?` + "\n\nThe ramp is tilted at 25.0 degrees and the sphere starts from rest at the top. ".repeat(6)),   // a long stem: the hint card lands near the viewport foot (the toast's desktop spot)
  wrong: [{ value: "1.636", error: "spin", hint: "QUACK. A rolling ball also spins. Where is the rotational kinetic energy?" }, { value: "0.650", error: "trig", hint: "QUACK. Height along a slope uses which trig function?" }],
  saccharine: { title: `Roll ${n}`, key: "Use: energy with spin\nAnswer: 1.38", slip: { "1.636": "Left out the spin." } }, ...(n === 2 ? { twist: true } : {}) }));
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_RTR.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
writeFileSync(join(BANKS, "BANK_RT3.json"), JSON.stringify({ v: 20261022, problems: [{ ...PROBS[0], code: "PHYS_RT3", title: "Roll 3", tries: 3 }] }));
const stub = createServer(async (req, res) => {                              // a stub OpenRouter (the tray needs a live Cluck), as cluck-v2
  let body = ""; for await (const c of req) body += c;
  if (!JSON.parse(body || "{}").stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "The ball also spins. Egg-cellent." } }] })}\n\ndata: [DONE]\n\n`);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
/* the drawer's open slide (vd-out 380 ms) is over: the state every check after a verdict needs (a fixed sleep alone loses the race); an
   infinite animation (a pulse) never ends, so it never blocks, as in lib/wait.mjs settled() */
const drawerSettled = page => page.waitForFunction(() => { const d = document.querySelector("#q .vdrawer"); return !!d && !d.hidden && getComputedStyle(d).display !== "none" && !d.getAnimations({ subtree: true }).some(a => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)); }, null, { timeout: 5000 });
/* the drawer is gone: hidden after its 240 ms slide and the 260 ms timer (strip.js hide) */
const drawerGone = page => page.waitForFunction(() => { const d = document.querySelector("#q .vdrawer"); return !d || d.hidden || getComputedStyle(d).display === "none"; }, null, { timeout: 5000 });
/* the synthesized touch scroll has stopped: scrollY holds across two painted frames (every touch / scroll event of the gesture has fired).
   E-TEST-07: the Promise form polled once (PW 1.63 ends the wait at its first resolution, even false), so this is a
   SYNC predicate with scrollY cached on window (scrollSet()'s shape in easy.pw.mjs, cleared per call against a stale y) */
const scrollStopped = async page => { await page.evaluate(() => { window.__rtY = null; }); return page.waitForFunction(() => { const y = scrollY; if (window.__rtY != null && Math.abs(y - window.__rtY) < 1) return true; window.__rtY = y; return false; }, null, { polling: "raf", timeout: 5000 }).catch(e => { throw new Error(`scrollStopped: scroll still moving after 5000 ms (${e.message.split("\n")[0]})`); }); };
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(w, o = {}) {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: o.h || (phone ? 852 : 800) }, hasTouch: phone, isMobile: phone, serviceWorkers: "block", ...(o.ui ? { ui: o.ui } : {}) });
  await ctx.addInitScript(keepToast => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    if (keepToast) { const t0 = Date.now(); window.__rtToast = []; setInterval(() => { const e = document.querySelector(".stoast.on"); if (e) window.__rtToast.push({ t: Date.now() - t0, r: e.getBoundingClientRect().toJSON(), fb: document.querySelector("#fb")?.getBoundingClientRect().toJSON(), fbt: !!document.querySelector("#fb")?.textContent.trim() }); }, 50); } }, !!o.toast);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/#" + (o.bank || "BANK_RTR"));
  await page.waitForFunction(() => !document.getElementById("splash") && /^#PHYS_RT/.test(location.hash) && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 10000 });
  return page;
}
const typeAnswer = async (page, v) => {
  await skipRetryWait(page);
  const f = page.locator("#ff :is(input, textarea)").first();
  await f.fill(v); await f.press("Enter");
};
/* the reveal line's value and the open drawer: rects + what is painted at the value's centre */
const reveal = page => page.evaluate(() => {
  const b = document.querySelector("#q .ansl b"), d = document.querySelector("#q .vdrawer:not([hidden])");
  if (!b) return null;
  const r = b.getBoundingClientRect(), dr = d && d.getClientRects().length ? d.getBoundingClientRect() : null;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const s = document.querySelector("#q .ansl > span")?.getBoundingClientRect();
  const hitS = s && document.elementFromPoint(s.left + 4, s.top + s.height / 2);
  return { b: r.toJSON(), d: dr && dr.toJSON(), onValue: !!hit && !!hit.closest(".ansl"), onWords: !hitS || !!hitS.closest(".ansl"), text: b.closest(".ansl").textContent.trim(),
    overlap: !!dr && !(dr.right <= r.left || dr.left >= r.right || dr.bottom <= r.top || dr.top >= r.bottom) };
});
/* the open drawer's Ask Cluck chip: its duck (the rw-chip's i-duck svg, or the cue chip's raster) is there, drawn, at least 16px, not transparent */
const duck = page => page.evaluate(() => {
  const c = document.querySelector("#q .vdrawer:not([hidden]) .wchip");
  if (!c) return { chip: false };
  const ic = c.querySelector("svg, img"), r = ic && ic.getBoundingClientRect();
  let o = 1; for (let e = ic; e && e !== c.parentElement; e = e.parentElement) o *= +getComputedStyle(e).opacity;
  const use = ic && ic.querySelector("use"), ref = use && (use.getAttribute("href") || use.getAttribute("xlink:href"));
  const rgb = s => (/rgba?\(([^)]+)\)/.exec(s) || [0, "0,0,0"])[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number);
  const lum = c => { const [a, b, d] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a + 0.7152 * b + 0.0722 * d; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  /* the body's paint vs the chip's fill (an orange duck on the orange chip is no duck): the sprite's currentColor, or the inline art's first shape */
  const body = ic && ic.tagName !== "IMG" && (use ? getComputedStyle(ic).color : getComputedStyle(ic.querySelector("ellipse, circle, path")).fill);
  const cr = body ? +ratio(rgb(body), rgb(getComputedStyle(c).backgroundColor)).toFixed(2) : null;
  return { chip: true, label: c.textContent.trim(), tag: ic && ic.tagName, w: r && Math.round(r.width), h: r && Math.round(r.height), o, cr,
    vis: !!ic && getComputedStyle(ic).visibility === "visible" && getComputedStyle(ic).display !== "none",
    drawn: !ic ? false : ic.tagName === "IMG" ? ic.complete && ic.naturalWidth > 0 : (use ? !!(ref && document.querySelector(ref)) : true) && cr >= 3, html: c.innerHTML.slice(0, 200) };
});
const hasDuck = (d, when) => assert.ok(d.chip && d.tag && d.vis && d.drawn && d.w >= 16 && d.h >= 16 && d.o > 0.9, `${when}: the Ask Cluck chip has no visible duck: ` + JSON.stringify(d));
/* OLD LOOK ON PURPOSE for the tray and tag steps (2026-12-26): v7 has no verdict tray (.vdrawer; twin tests/verdict-card.pw.mjs "no tray, the slot is
   the Cluck button") and no Twist chip (app.js §twist-chip; twin tests/twist.pw.mjs "ui-v7: no Twist chip"). The Cluck box and stage toast steps run v7. */
const OLD = { ui: "off" };
/* ICK5-NOROT (Tony Nov 18): under 900px there is no brainrot, so the "brainrot folds" step runs at >= 900 only (721 used to dock it) */
const W = (process.env.RT_W || "393,1280,721").split(",").map(Number);
try {
  for (const w of W) {
    await step(`${w}: 2nd miss: the drawer's Ask Cluck chip has its duck (2nd miss + right); closing the drawer moves nothing`, async () => {
      const page = await open(w, OLD);
      try {
        await typeAnswer(page, "1.636");
        await page.waitForFunction(() => window.__drill && window.__drill.state && window.__drill.state.tries.length === 1, null, { timeout: 6000 });
        if (await page.waitForSelector("#q .vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 4000 }).then(() => true, () => false)) {
          await drawerSettled(page); hasDuck(await duck(page), "1st miss");
        } else console.log(`     ${w}: no drawer after the 1st miss (the duck checked after the 2nd)`);
        await page.waitForFunction(() => Date.now() - window.__drill.state.start > 2100, null, { timeout: 6000 });   // the 2 s guess-spam window (nav.js SPAM_MS) is past (redo-note / queue-walk)
        await typeAnswer(page, "0.650");
        await page.waitForSelector("#q .ansl b", { timeout: 6000 });
        await page.waitForSelector("#q .vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
        await drawerSettled(page);
        await page.locator("#q .ansl").scrollIntoViewIfNeeded();
        const m = await reveal(page);
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `rt-reveal-${w}.png`) });
        assert.ok(m && m.d, "a reveal line and an open drawer: " + JSON.stringify(m));
        assert.match(m.text, /1\.38/, "the value");
        hasDuck(await duck(page), "2nd miss");
        const at = () => page.evaluate(() => { const t = s => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }; return { ff: t("#ff"), pv: t("#preview"), ansl: t("#q .ansl"), fb: t("#fb") }; });
        const a = await at();
        await page.click("#q .vdrawer .vd-x"); await drawerGone(page);
        assert.deepEqual(await at(), a, "closing the drawer moved something");
        await page.click("#q .nx");                                           // Next -> the next item, answered right first time
        await page.waitForFunction(() => location.hash === "#PHYS_RT2" && !!document.querySelector("#ff input:not([disabled]), #ff textarea:not([disabled])"), null, { timeout: 8000 });
        await typeAnswer(page, "1.38");
        await page.waitForSelector("#q .ansl b", { timeout: 6000 });
        await settled(page, "#q .ansl");   // the reveal line of the new item is placed
        await page.locator("#q .ansl").scrollIntoViewIfNeeded();
        const ok = await reveal(page);
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `rt-right-${w}.png`) });
        assert.ok(ok, "right: a reveal line");
        if (ok.d) hasDuck(await duck(page), "right");
        assert.deepEqual(page.errs, [], "page errors");
      } finally { await page.context().close(); }
    });
  }
  for (const w of W.filter(x => x < 500)) {
    await step(`${w}: the tray stays open while the page is touch-scrolled; a still tap outside still closes it`, async () => {
      const page = await open(w, OLD);
      try {
        await typeAnswer(page, "1.636");
        await page.waitForSelector("#q .vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
        await drawerSettled(page);
        const shown = () => page.evaluate(() => { const d = document.querySelector("#q .vdrawer"); return !!d && !d.hidden && !d.classList.contains("vd-shut"); });
        assert.ok(await shown(), "the tray is open");
        const cdp = await page.context().newCDPSession(page);
        const drag = async dy => cdp.send("Input.synthesizeScrollGesture", { x: 196, y: 700, yDistance: dy, gestureSourceType: "touch", speed: 600 });
        await drag(-250); await scrollStopped(page);
        assert.ok(await shown(), "a touch-drag up left the tray open");
        await drag(250); await scrollStopped(page);
        assert.ok(await shown(), "a touch-drag down left the tray open");
        const pt = await page.evaluate(() => { const d = document.querySelector("#q .vdrawer").getBoundingClientRect(); const h = document.querySelector("#q h2, #q .qtitle, #q") ; return { x: 196, y: Math.min(innerHeight - 20, 780) , d: d.toJSON() }; });
        await page.touchscreen.tap(pt.x, pt.y); await page.waitForFunction(() => { const d = document.querySelector("#q .vdrawer"); return !d || d.hidden || d.classList.contains("vd-shut"); }, null, { timeout: 5000 });   // the same state shown() reads, negated: a still tap is a tap outside
        assert.ok(!(await shown()), "a still tap outside closed it " + JSON.stringify(pt));
      } finally { await page.context().close(); }
    });
  }
  for (const w of W) {
    await step(`${w}: tags: "Pity roll" + "Twist" sit on ONE row before the title (never stacked)`, async () => {
      const page = await open(w, OLD);
      try {
        await page.goto(BASE + "/#PHYS_RT2");
        await page.waitForSelector("#twistChip", { state: "visible", timeout: 8000 });
        const m = await page.evaluate(() => {                                // the retry tag as retryTag() paints a re-showing that owes a miss
          const t = document.querySelector("#rtag"); t.hidden = false; t.className = "qtag rtag rt-owe"; t.innerHTML = "<span>Pity roll</span>";
          const r = e => e.getBoundingClientRect(), a = r(t), b = r(document.querySelector("#twistChip")), title = document.querySelector("#blocks > .ptitle");
          const rng = document.createRange(); rng.selectNodeContents(title); const words = [...rng.getClientRects()].filter(x => x.width > 1);
          return { a: [Math.round(a.left), Math.round(a.top), Math.round(a.bottom)], b: [Math.round(b.left), Math.round(b.top), Math.round(b.bottom)], firstLineTop: words.length ? Math.round(Math.min(...words.map(x => x.top))) : null };
        });
        if (SHOTS) await page.locator("#problem").screenshot({ path: join(SHOTS, `rt-tags-${w}.png`) });
        assert.ok(Math.abs(m.a[1] - m.b[1]) <= 2 && m.a[0] < m.b[0], "the two tags are not side by side on one row: " + JSON.stringify(m));
      } finally { await page.context().close(); }
    });
  }
  for (const w of W.filter(w => w >= 720)) {
    await step(`${w}: Cluck's box: the stage row and the reply's first line start at the body's inner left (no reply avatar)`, async () => {
      const page = await open(w);
      try {
        await typeAnswer(page, "1.636");
        await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck")?.innerText || ""), null, { timeout: 10000 });
        await page.waitForSelector("#cluck", { state: "attached", timeout: 5000 });
        await settled(page, "#cluck");   // Cluck's reply is drawn and its box stopped moving
        const m = await page.evaluate(() => {
          const msg = [...document.querySelectorAll("#cluck .msg:not(.me)")].find(x => /Egg-cellent/.test(x.textContent));
          const r = e => e && e.getBoundingClientRect(), bd = document.querySelector("#cluck .cl-bd"), bar = document.querySelector("#cluck .cl-bar .cl-av");
          if (!bd) return { bd: false };
          const rows = [...msg.children].filter(e => e.getClientRects().length);
          const bdL = r(bd).left + parseFloat(getComputedStyle(bd).paddingLeft);
          const out = rows.filter(e => !e.matches(".sr-only")).map(e => ({ cls: e.className, l: Math.round(r(e).left) }));
          return { av: msg.querySelectorAll(".av").length, bar: !!bar && bar.getClientRects().length > 0, bd: true, bdL: Math.round(bdL * 100) / 100, rows: out, msgL: Math.round(r(msg).left) };
        });
        if (SHOTS) await page.locator("#cluck").screenshot({ path: join(SHOTS, `rt-cluck-${w}.png`) });
        assert.ok(m.bd, "the Cluck body is missing: " + JSON.stringify(m));
        assert.equal(m.av, 0, "a reply still has the duck avatar: " + JSON.stringify(m));
        assert.ok(m.bar, "the top bar's Cluck avatar is missing: " + JSON.stringify(m));
        assert.ok(m.rows.length && m.rows.every(x => Math.abs(x.l - m.bdL) <= 1), "a row does not start at the Cluck body's inner left: " + JSON.stringify(m));
      } finally { await page.context().close(); }
    });
    if (w >= 900) await step(`${w}: Cluck starts to generate: the brainrot folds (as its Hide link does) and the box takes the room`, async () => {
      const page = await open(w);
      try {
        await page.waitForSelector("#rot.docked:not(.stashed) .vid", { timeout: 8000 });
        const h0 = await page.evaluate(() => Math.round(document.querySelector("#cluck").getBoundingClientRect().height));
        await typeAnswer(page, "1.636");
        await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck")?.innerText || ""), null, { timeout: 10000 });
        await page.waitForSelector("#cluck", { state: "attached", timeout: 5000 });
        await settled(page, "#cluck");   // the reply is drawn and the box took its room
        const m = await page.evaluate(() => ({ st: document.querySelector("#rot").classList.contains("stashed"), link: document.querySelector("#rot .rot-link")?.textContent.trim(),
          h: Math.round(document.querySelector("#cluck").getBoundingClientRect().height) }));
        assert.ok(m.st, "the brainrot is still open after Cluck started: " + JSON.stringify(m));
        assert.match(m.link || "", /Show curated brainrot/, "its link offers it back");
        assert.ok(m.h > h0, `the box is not taller: ${h0} -> ${m.h}`);
        await page.click("#rot .rot-link"); await page.waitForFunction(() => !document.querySelector("#rot").classList.contains("stashed"), null, { timeout: 5000 });   // the link's own fold-back is done
        assert.equal(await page.evaluate(() => document.querySelector("#rot").classList.contains("stashed")), false, "the student's link opens it again");
      } finally { await page.context().close(); }
    });
    for (const ui of ["off", "v7"]) await step(`${w} (${ui === "off" ? "old look" : "v7"}): the stage toast ("Ready when you are.") never lies on the hint card after a miss`, async () => {
      // old look: with 3 tries the first miss leaves the start toast up (a 2-try miss clears it in startWait); 1280x800 keeps it shown over the hint card
      // v7: 1280x900 gives the toast room (at 800 it waits and never shows); BANK_RT3 keeps it up after the miss
      const page = await open(w, { toast: true, ...(ui === "off" ? { ui: "off" } : w === 1280 ? { h: 900 } : {}), bank: "BANK_RT3" });
      try {
        await page.waitForFunction(() => window.__rtToast.length > 0, null, { timeout: 8000 });   // the start line is up
        await typeAnswer(page, "1.636");                                     // a miss while it shows: the hint card lands
        await page.waitForFunction(() => !!document.querySelector("#fb")?.textContent.trim(), null, { timeout: 6000 });
        await page.waitForTimeout(4500);                                     // keep: app timer the stage toast's 4 s lifetime (the 50 ms sampler must see the whole toast)
        const bad = await page.evaluate(() => window.__rtToast.filter(s => s.fbt && s.fb && s.fb.height > 0 && !(s.r.right <= s.fb.left || s.r.left >= s.fb.right || s.r.bottom <= s.fb.top || s.r.top >= s.fb.bottom)));
        const seen = await page.evaluate(() => window.__rtToast.filter(s => s.fbt).length);
        console.log(`     ${w} (${ui === "off" ? "old look" : "v7"}): ${seen} toast samples with the hint card up`);
        // 721 gives 0 samples in both looks: the hint card takes the toast's only side under the question, so it hides before the card shows; the overlap assert still runs
        if (w === 1280) assert.ok(seen > 0, `${w} ${ui === "off" ? "old look, 800 high" : "v7, 900 high"}: the toast never showed with the hint card up (${seen} samples)`);
        if (SHOTS && bad.length) await page.screenshot({ path: join(SHOTS, `rt-toast-${w}.png`) });
        assert.deepEqual(bad.slice(0, 2), [], `the toast lay on the hint card in ${bad.length} of ${seen} samples (50 ms) after the miss`);
      } finally { await page.context().close(); }
    });
  }
} finally { await browser.close(); srv.kill(); stub.close(); }
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
