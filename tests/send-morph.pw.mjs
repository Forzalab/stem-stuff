// BUG-SEND-MORPH-SNAP (Tony, live, verbatim): "iMessage animation .... uhhh.... flies the letter up but the bubble is still
// underneath, for liek half a sec, then the text snaps back into place lol."
// The v7 glass Ask bar's send morph (ask-glass.js §flip) must fly the WHOLE student bubble: one fixed clone from the typed
// text box to the new .msg.me pill, with the real pill hidden until it lands. Frames are sampled every rAF; checks:
//   flight  the clone exists for a real stretch (~420 ms), not one frame
//   hidden  while the clone flies the real student bubble is not visible underneath (visibility hidden / opacity 0)
//   fill    the clone at its last painted frame wears the bubble's own fill (not bare letters)
//   land    that last clone rect == the bubble's rect (+-1px)
//   rest    after the clone is removed the bubble is visible again and its text has not moved (+-1px)
// 1280x800, own serve.py + a fixture bank; /explain and /chat are stubbed in the page. The reply types client-side
// (wishType, WISH_CPS = 120 since #928: a 126-char reply takes ~1 s, still longer than the ~420 ms morph), so the thread keeps growing under the morph the way it does live.
// The bubble is read from the REAL pane (#clTabEP): the glass bar keeps a cloned copy of the reply (.g-copy), ids stripped.
//   node tests/send-morph.pw.mjs <port>
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8896", BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "sendmorph-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const txt = md => [{ type: "text", md }];
writeFileSync(join(BANKS, "BANK_SMR.json"), JSON.stringify({ v: 20261022, problems: [{
  code: "CALC1_SM1", title: "Send morph", type: "num", answer: "42", body: txt("How many students are in the lab? Say it as a number."),
  saccharine: { title: "Send morph", key: "Tick: 42" } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_TODAY: "2026-10-23", STEM_BANKS: BANKS,
  STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
const kill = () => { try { srv.kill(); } catch { /* */ } };
process.on("exit", kill); process.on("SIGINT", () => { kill(); process.exit(130); }); process.on("SIGTERM", () => { kill(); process.exit(143); });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1200)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: "no-preference" });
await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", "v7"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
const page = await ctx.newPage(); page.errs = []; page.chats = [];
page.on("pageerror", e => page.errs.push(String(e)));
await page.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }));
await page.route("**/chat", r => { page.chats.push(JSON.parse(r.request().postData() || "{}")); r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8",
  body: "Because six times seven is forty-two, and the mass cancels on both sides of the equation so the car still turns around the bend.\n" }); });
await page.goto(BASE + "/?ui=v7#BANK_SMR");
await page.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank && !!window.__drill, null, { timeout: 15000 });
await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_SM1", null, { timeout: 8000 });
/* a graded wrong try: the bar unlocks (ask-glass setLocked) */
await page.click("#ans"); await page.keyboard.type("7"); await page.keyboard.press("Enter");
await page.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 10000 });
const TA = "#cluck .ask.ag textarea", BUB = "#clTabEP > .cl-thread > .msg.me";
await page.waitForFunction(sel => { const f = document.querySelector("#cluck .ask.ag"), t = document.querySelector(sel);
  return !!f && !!t && !t.disabled && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep"); }, TA, { timeout: 12000 });
/* the explain reply types out first (wishTyped gates the next ask) */
await page.waitForFunction(() => { const w = document.querySelector("#cluck .wtext"); return !!w && /POOF/.test(w.textContent || "") && !w.classList.contains("wrun"); }, null, { timeout: 10000 });

/* sample frames from before the submit until well after the clone is gone (rAF only, no waits) */
const flightP = page.evaluate(`new Promise(res => {
  const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };
  const T = el => { if (!el || !el.firstChild) return null; const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };
  const frames = [], t0 = performance.now();
  const tick = () => {
    const fly = document.querySelector('body > .ag-fly');
    const me = document.querySelector('#clTabEP > .cl-thread > .msg.me');
    const mc = me && getComputedStyle(me), fc = fly && getComputedStyle(fly);
    frames.push({ t: Math.round(performance.now() - t0), fly: !!fly, flyR: R(fly), me: R(me), md: R(me && me.querySelector('.md')),
      vis: mc ? mc.visibility : '', op: mc ? +mc.opacity : 1, mbg: mc ? mc.backgroundColor : '', bg: fc ? fc.backgroundColor : '', ftx: T(fly), mtx: T(me && me.querySelector('.md')) });
    if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(frames);
  };
  requestAnimationFrame(tick);
})`);
await page.fill(TA, "why does the mass cancel?");
await page.press(TA, "Enter");
const frames = await flightP;

const flyF = frames.filter(f => f.fly);
const i0 = frames.findIndex(f => f.fly);
const i1 = frames.length - 1 - [...frames].reverse().findIndex(f => f.fly);
const last = i1 >= 0 ? frames[i1] : null;
const next = i1 >= 0 ? frames.slice(i1 + 1).find(f => !f.fly) : null;
const rect = r => r ? [r.l.toFixed(1), r.t.toFixed(1), r.w.toFixed(1), r.h.toFixed(1)] : null;
const meRect = f => f && f.me ? rect(f.me) : null;
const near = (a, b, e = 1) => !!a && !!b && Math.abs(a.l - b.l) <= e && Math.abs(a.t - b.t) <= e && Math.abs(a.w - b.w) <= e && Math.abs(a.h - b.h) <= e;
const rgb = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); return m ? m[1].split(",").map(x => parseFloat(x)) : null; };
const sameFill = (a, b) => { const x = rgb(a), y = rgb(b); return !!x && !!y && (x[3] ?? 1) > 0.9 && Math.abs((x[3] ?? 1) - (y[3] ?? 1)) < .05
  && x.slice(0, 3).every((v, i) => Math.abs(v - y[i]) <= 4); };

await step("flight: the send morph really runs for ~420 ms", async () => {
  assert.ok(i0 >= 0 && last, "no .ag-fly clone was ever seen (chat posted: " + page.chats.length + ")");
  assert.ok(flyF.length >= 5, `only ${flyF.length} clone frames (${flyF.map(f => f.t).join(",")})`);
  assert.ok(last.t - frames[i0].t >= 250, `the clone lived ${last.t - frames[i0].t} ms (${frames[i0].t} -> ${last.t})`);
});

await step("hidden: the real student bubble is not visible under the flying clone", async () => {
  const shown = flyF.filter(f => !(f.vis === "hidden" || f.op === 0));
  assert.deepEqual(shown.slice(0, 3).map(f => ({ t: f.t, vis: f.vis, op: f.op, me: meRect(f) })), [],
    `the real bubble stayed visible during the flight (${shown.length}/${flyF.length} frames)`);
});

await step("fill: the clone wears the bubble's own fill at its last painted frame", async () => {
  assert.ok(last && last.bg, "the last clone frame has no background");
  assert.ok(sameFill(last.bg, last.mbg), `clone fill ${last.bg} != bubble fill ${last.mbg}`);
});

await step("TQ-AD081D: the student bubble wears --ai-pill (not brown), text 4.5:1 or more; other --ai-ct users keep it", async () => {
  const m = await page.evaluate(sel => { const me = document.querySelector(sel), ref = me.appendChild(document.createElement("i"));
    const bg = v => { ref.style.background = `var(${v})`; return getComputedStyle(ref).backgroundColor; };
    const pill = bg("--ai-pill"), ct = bg("--ai-ct"); ref.remove();
    return { fill: getComputedStyle(me).backgroundColor, ink: getComputedStyle(me.querySelector(".md")).color, pill, ct, tag: getComputedStyle(document.querySelector("#cluck .tag")).backgroundColor }; }, BUB);
  const lum = c => rgb(c).slice(0, 3).reduce((n, v, i) => { v /= 255; return n + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
  assert.equal(m.fill, m.pill, "bubble fill " + JSON.stringify(m));
  assert.ok((lum(m.ink) + .05) / (lum(m.fill) + .05) >= 4.5, "text contrast " + JSON.stringify(m));
  assert.equal(m.tag, m.ct, "the TUTOR tag keeps --ai-ct " + JSON.stringify(m));
});
await step("land: the clone's last painted rect == the bubble's rect (+-1px)", async () => {
  assert.ok(near(last.flyR, last.me), `clone ${rect(last.flyR)} vs bubble ${meRect(last)}`);
});

await step("text: the clone's letters land on the bubble's letters (+-1px), no snap into the pill", async () => {
  assert.ok(last && last.ftx && last.mtx, "no text rect in the last clone frame");
  assert.ok(near(last.ftx, last.mtx), `clone text ${rect(last.ftx)} vs bubble text ${rect(last.mtx)}`);
});

await step("rest: after the clone is removed the bubble shows again and its text does not move", async () => {
  assert.ok(next, "no frame after the clone was removed");
  assert.notEqual(next.vis, "hidden", "the bubble is still hidden after the clone is gone");
  assert.ok(next.op > 0, "the bubble is still transparent after the clone is gone");
  assert.ok(near(next.me, last.me), `bubble jumped on landing: ${meRect(last)} -> ${meRect(next)}`);
  assert.ok(near(next.md, last.md), `bubble text jumped on landing: ${rect(last.md)} -> ${rect(next.md)}`);
});

await step("no page errors", async () => assert.deepEqual(page.errs, []));

/* SLICE M (phone, keyboard closes mid-flight): start 393x500, send, grow to 393x852 right after the submit; the clone
   must land on the pill's FINAL box, with no teleport, no early .stg, and no document scroll. /chat sends stage lines. */
await step("phone resize mid-flight: clone lands on final pill, no teleport, no early thinking row, no document scroll", async () => {
  const ctx2 = await browser.newContext({ viewport: { width: 393, height: 500 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "no-preference" });
  try {
    await ctx2.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", "v7"); localStorage.setItem("stem-voice", "off"); } catch { /* */ } });
    const p2 = await ctx2.newPage(); p2.errs = [];
    p2.on("pageerror", e => p2.errs.push(String(e)));
    await p2.route("**/explain", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "POOF! A short canned reply.\n" }));
    await p2.route("**/chat", r => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "\x1e{\"stage\":\"note\",\"at\":\"start\"}\n\x1e{\"stage\":\"write\",\"at\":\"start\"}\nBecause six times seven is forty-two, and the mass cancels on both sides of the equation so the car still turns around the bend.\n" }));
    await p2.goto(BASE + "/?ui=v7#BANK_SMR");
    await p2.waitForFunction(() => !document.getElementById("splash") && !!window.stemBank && !!window.__drill, null, { timeout: 15000 });
    await p2.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_SM1", null, { timeout: 8000 });
    await p2.click("#ans"); await p2.keyboard.type("7"); await p2.keyboard.press("Enter");
    await p2.waitForFunction(() => window.__drill.state.tries.length > 0, null, { timeout: 10000 });
    await p2.evaluate(() => window.stemClOpen("explain", null));
    await p2.waitForFunction(sel => { const f = document.querySelector("#cluck .ask.ag"), t = document.querySelector(sel);
      return !!f && !!t && !t.disabled && !f.classList.contains("locked") && !f.classList.contains("opening") && !f.classList.contains("sweep") && t.getClientRects().length; }, TA, { timeout: 12000 });
    await p2.waitForFunction(() => { const w = document.querySelector("#cluck .wtext"); return !!w && /POOF/.test(w.textContent || "") && !w.classList.contains("wrun"); }, null, { timeout: 10000 });
    const flightP2 = p2.evaluate(`new Promise(res => {
      const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; };
      const frames = [], t0 = performance.now();
      let seen = false, gone = 0;
      const tick = () => {
        const fly = document.querySelector('body > .ag-fly'), me = document.querySelector('#clTabEP > .cl-thread > .msg.me'), box = me && me.nextElementSibling;
        frames.push({ t: Math.round(performance.now() - t0), fly: !!fly, flyR: R(fly), meR: R(me), stg: !!(box && box.querySelector(':scope > .stg')), sy: window.scrollY, snd: !!document.querySelector('#cluck .ask.sending') });
        if (fly) { seen = true; gone = 0; } else if (seen) gone++;
        if ((seen && gone >= 3) || performance.now() - t0 > 8000) res(frames); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })`);
    await p2.fill(TA, "why does the mass cancel on a phone?");
    await p2.press(TA, "Enter");
    await p2.setViewportSize({ width: 393, height: 852 });
    const fr = await flightP2;
    const near2 = (a, b) => !!a && !!b && Math.abs(a.l - b.l) <= 2 && Math.abs(a.t - b.t) <= 2 && Math.abs(a.w - b.w) <= 2 && Math.abs(a.h - b.h) <= 2;
    const fmt = r => r ? [r.l.toFixed(1), r.t.toFixed(1), r.w.toFixed(1), r.h.toFixed(1)].join(",") : "null";
    const i0 = fr.findIndex(f => f.fly), i1 = fr.length - 1 - [...fr].reverse().findIndex(f => f.fly);
    const lastFly = i1 >= 0 ? fr[i1] : null, goneAt = i1 >= 0 ? fr.slice(i1 + 1) : [];
    const finalPill = fr.length ? fr[fr.length - 1].meR : null;
    const probs = [];
    if (!lastFly) probs.push(`no .ag-fly clone was ever seen (${fr.length} frames)`);
    else if (!near2(lastFly.flyR, finalPill)) probs.push(`(a) last clone rect ${fmt(lastFly.flyR)} != final pill rect ${fmt(finalPill)}`);
    if (goneAt.length >= 3 && !near2(goneAt[0].meR, goneAt[2].meR)) probs.push(`(b) pill teleported after clone removal: ${fmt(goneAt[0].meR)} -> ${fmt(goneAt[2].meR)}`);
    const early = fr.slice(i0 >= 0 ? i0 : 0, (i1 >= 0 ? i1 : fr.length - 1) + 1).filter(f => f.stg);
    if (early.length) probs.push(`(c) thinking row (.stg) in the new reply box during the flight (${early.length} frames, first at t=${early[0].t}ms)`);
    const maxSy = Math.max(0, ...fr.slice(i0 >= 0 ? i0 : 0).map(f => f.sy));
    if (maxSy !== 0) probs.push(`(d) window.scrollY reached ${maxSy} during/after the flight`);
    const syNow = await p2.evaluate(() => window.scrollY);
    if (syNow !== 0) probs.push(`(d) window.scrollY is ${syNow} after the flight`);
    assert.deepEqual(probs, [], probs.join("; ") + ` | frames=${fr.length} fly@${i0}..${i1} firstFly=${fmt(fr[i0]?.flyR)} pillAtSend=${fmt(fr[i0]?.meR)} finalPill=${fmt(finalPill)}`);
    assert.deepEqual(p2.errs, []);
  } finally { await ctx2.close().catch(() => { /* */ }); }
});

await browser.close(); srv.kill();
console.log(fails ? `\n${fails} FAILED` : "\nall ok");
process.exit(fails ? 1 : 0);
