// F-PORT ladder + verdict smoke (PROTO-3WAY pick F, port f-port-ladder-verdict; brain ui-polish/proto3way/SPEC.md R5, REVIEW2 section 3; ui-v7-decisions VERDICT-DUCK-BLEED, CONTRAST-PORT).
// Flag ON (?ui=v7): the welcome ladder card, its chips, its Final answer input and Check button have NO border (width 0, fill steps instead), chip text >= 4.5:1, tap >= 44,
// the verdict drawer is a borderless float with only its two buttons (no duck/mask), about its flag-off height. Flag OFF (?ui=off): today's 1px edges.
// Own serve.py, throwaway banks, a stub OpenRouter (the drawer needs a live Cluck). Smoke size, feature-local:   node tests/fport-ladder-verdict.pw.mjs [port]   (SHOTS=<dir> saves screenshots)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : 8897, BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "fport-lv-")), BANKS = join(TMP, "banks"), SHOTS = process.env.SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
/* PW_MARK_LATE=1000: a slow machine on demand. The verdict ring reports "closed" that many ms late, and every read of a judged field lands right as its tick/cross starts to pop in */
const LATE = +process.env.PW_MARK_LATE || 0;
const welcome = {
  code: "PHYS_FP1", type: "num", answer: "3.74", tol: 0.01, welcome: true, noob: { tier: 1 }, saccharine: { title: "Lift", tip: "Pressure = force / area.", key: "$P=F/A$\nAnswer: 3.74" },
  body: [{ type: "text", md: "A $70\\ \\text{kg}$ student on the small piston of a hydraulic lift balances a $1200\\ \\text{kg}$ elephant on the big piston, of diameter $2.0\\ \\text{m}$. Find the pressure." }],
  repair: { steps: [
    { id: "who", label: "Which weight presses on the big piston?", kind: "pick", opts: [{ id: "a", md: "the load's" }, { id: "b", md: "the air's" }, { id: "c", md: "4" }], ok: "a" },
    { id: "answer", label: "Final answer", kind: "num", unit: "m/s" }
  ] }
};
const roll = { code: "PHYS_FP2", title: "Roll", type: "num", answer: "1.38", tol: 0.01, unit: "m/s", how: "Number only, in m/s.",
  body: [{ type: "text", md: "A solid sphere rolls without slipping down a 1.0 m ramp. How fast is it moving at the bottom?" }],
  wrong: [{ value: "1.636", error: "spin", hint: "QUACK. A rolling ball also spins." }, { value: "0.650", error: "trig", hint: "QUACK. Which trig function?" }],
  saccharine: { title: "Roll", key: "Use: energy with spin\nAnswer: 1.38", slip: { "1.636": "Left out the spin." } } };
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_FPV.json"), JSON.stringify({ v: 20261022, problems: [welcome, roll] }));
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  if (!JSON.parse(body || "{}").stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "The ball also spins." } }] })}\n\ndata: [DONE]\n\n`);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_FPV", STEM_FRONT_TITLE: "Exam 3",
  STEM_TODAY: "2026-11-03", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { motion: true, args: ["--no-sandbox"] });
async function open(w, flag, hash = "") {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 852 : 800 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  if (LATE) await ctx.addInitScript(ms => { const d = Object.getOwnPropertyDescriptor(Animation.prototype, "finished"); Object.defineProperty(Animation.prototype, "finished", { get() { return d.get.call(this).then(v => new Promise(r => setTimeout(() => r(v), ms))); } }); }, LATE);
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=${flag}${hash}`);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  return page;
}
/* the ladder: every shown control's border width, radius, height, and chip text contrast on its composited fill */
const ladder = page => page.evaluate(() => {
  const rgba = s => { const m = /rgba?\(([^)]+)\)/.exec(s) || /color\(srgb ([^)]+)\)/.exec(s); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); const k = /srgb/.test(s) ? 255 : 1; return [p[0] * k, p[1] * k, p[2] * k, p[3] == null ? 1 : p[3]]; };
  const over = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bg = el => { const ch = []; for (let e = el; e; e = e.parentElement) ch.unshift(rgba(getComputedStyle(e).backgroundColor)); return ch.reduce((b, f) => over(f, b), [0, 0, 0, 1]); };
  const card = document.querySelector("#q section.wl");
  const ctl = [...document.querySelectorAll("#q section.wl :is(.rp-chip, .rp-in, .rp-check)")].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === "visible");
  const bw = e => ["Top", "Right", "Bottom", "Left"].map(s => getComputedStyle(e)["border" + s + "Width"]).join(" ");
  return { card: card && { bw: bw(card), radius: getComputedStyle(card).borderTopLeftRadius, fill: getComputedStyle(card).backgroundColor },
    ctl: ctl.map(e => { const cs = getComputedStyle(e), fill = bg(e), t = over(rgba(cs.color), fill);
      return { cls: e.className, bw: bw(e), radius: cs.borderTopLeftRadius, h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width), cr: e.matches(".rp-chip, .rp-check") ? +ratio(t, fill).toFixed(2) : null, dashed: cs.borderTopStyle === "dashed" }; }) };
});
/* the real "done drawing" condition: el is laid out and nothing inside it is still animating (rp-in, g-nod, vd-out...) */
const settled = async (page, sel) => { await page.waitForFunction(sel => {
  const el = document.querySelector(sel);
  /* a judged field: its ring must have closed first. strip.js pops the tick/cross in (vk-in, scale .9 -> 1) only then, so "nothing running" is also true just BEFORE the pop */
  if (el && el.matches(".ff:is(.ok, .bad)") && !el.querySelector(`:scope > .ib4-ring.ib4-done[data-v="${el.matches(".ok") ? "ok" : "bad"}"]`)) return false;
  return !!el && el.getClientRects().length > 0 && el.getAnimations({ subtree: true }).every(a => a.playState !== "running" || a.animationName === "vd-wait");   // vd-wait: the 10 s second-try countdown on the key, a clock, nothing moves
}, sel, { timeout: 5000 });
  if (LATE) await page.waitForFunction(sel => { const el = document.querySelector(sel); return !el.matches(".ff:is(.ok, .bad)") || !!el.querySelector(":scope > .ib4-ring.ib4-done"); }, sel, { timeout: 5000 });
};
/* open the Roll item, miss it, and return the open verdict drawer's height (the same flow for either flag) */
async function drawerH(w, flag) {
  const page = await open(w, flag, "#PHYS_FP2");
  try {
    await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
    const typeAnswer = async v => { await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill(v); await f.press("Enter"); };
    await typeAnswer("1.636");
    if (!await page.waitForSelector("#q .vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 4000 }).then(() => true, () => false)) {
      /* the miss is recorded (S.tries pushed, then startWait sets S.wait in the same tick): only then can skipRetryWait see the 10 s wait; the .vk mark alone paints before that on a loaded runner */
      await page.waitForSelector("#q .ff.bad .vk", { state: "visible", timeout: 5000 });
      await page.waitForFunction(() => window.__drill && window.__drill.state && window.__drill.state.tries.length === 1, null, { timeout: 6000 });
      await typeAnswer("0.650");
      await page.waitForSelector("#q .vdrawer:not([hidden]) .wchip", { state: "visible", timeout: 6000 });
    }
    /* the drawer's slide-out (vd-out 380ms) must be done before its height is read */
    await page.waitForFunction(() => { const d = document.querySelector("#q .vdrawer:not([hidden])"); return !!d && d.getAnimations().every(a => a.playState !== "running"); }, null, { timeout: 5000 });
    return await page.evaluate(() => document.querySelector("#q .vdrawer:not([hidden])").getBoundingClientRect().height);
  } finally { await page.context().close(); }
}
const ZOf = w => w >= 1080 ? Math.min(1.1, 1 + (w - 1080) / 8400) : 1;   // ZOOM-C: the root font / 16 at a width; keys, fields and radii are rem (Tony Nov 28)
const ZERO = "0px 0px 0px 0px", HAIR = "1px 1px 1px 1px";   // HAIR: ICK PR-A, the one --edge-hair round a text field
const W = [390, 1366];
try {
  for (const w of W) {
    await step(`${w}: flag on (LADDER-TYPE / BG / KEY): card on --cb-well; hint card shrink-wraps; the number step's Check is the 60px arrow key, dim when empty, unit inside the box`, async () => {
      const page = await open(w, "v7");
      try {
        await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-chip', { timeout: 10000 });
        await settled(page, "#q section.wl");
        const [bg, tokenBg, shadow] = await page.evaluate(() => { const c = document.querySelector("#q section.wl"), e = document.createElement("i"); e.style.background = getComputedStyle(c).getPropertyValue("--rp-bg"); document.body.append(e); const t = getComputedStyle(e).backgroundColor; e.remove(); return [getComputedStyle(c).backgroundColor, t, getComputedStyle(c).boxShadow]; });
        assert.equal(bg, tokenBg, "the ladder card sits on --rp-bg (Tony Nov 28: a step lighter than --cb-well, no ring)");
        assert.ok(!/inset/.test(shadow) && shadow !== "none", "no 1px ring: the card is lifted by the soft drop shadow only: " + shadow);
        await page.click('#q section.wl .rp-step[data-state="active"] .rp-chip >> nth=1');              // a wrong tap: the hint card
        const hint = await page.waitForSelector("#q section.wl .rp-miss:not([hidden])", { state: "visible", timeout: 6000 });
        /* the live hint is a random line (CI drew a long one that fills the row), so the shrink-wrap is asserted on a short probe card in the same ladder */
        const hw = await hint.evaluate(e => {
          const p = e.cloneNode(true); p.querySelector(".hintcard-t").textContent = "Hmm"; p.removeAttribute("aria-live"); e.after(p);
          const out = { w: p.getBoundingClientRect().width, row: p.parentElement.getBoundingClientRect().width, c: getComputedStyle(e).color }; p.remove(); return out;
        });
        assert.ok(hw.w < hw.row - 8, "the hint card wraps its text, not the row: " + JSON.stringify(hw));
        assert.ok(!/^(rgb\(243, 247, 252\)|color\(srgb 0\.9529)/.test(hw.c), "the hint text is tinted toward the card's hue: " + hw.c);
        await page.click('#q section.wl .rp-step[data-state="active"] .rp-chip >> nth=0');
        /* LADDER-UNIFY: no row-end tick (the chip carries the verdict); a collapsed repair row's value is the same green chip as the picked welcome chip, wrong = the red chip */
        const uni = await page.evaluate(() => {
          const okShown = [...document.querySelectorAll("#q section.wl .rp-ok")].filter(e => getComputedStyle(e).display !== "none").length;
          const picked = document.querySelector("#q section.wl .rp-locked .rp-chip.rp-picked"), tried = document.querySelector("#q section.wl .rp-chip.rp-tried");
          const probe = document.createElement("section"); probe.className = "rp";
          probe.innerHTML = '<ol class="rp-steps"><li class="rp-step" data-state="done"><div class="rp-head"><span class="rp-n">1</span><span class="rp-label">q</span><span class="rp-val">y</span><span class="rp-ok">\u2713</span></div></li></ol><div class="rp-solved"><p class="rp-a"><del class="rp-wrong">w</del></p></div>';
          document.querySelector("#q").append(probe);
          const g = (e, p) => getComputedStyle(e)[p], v = probe.querySelector(".rp-val"), x = probe.querySelector(".rp-wrong");
          const out = { okShown, probeOk: g(probe.querySelector(".rp-ok"), "display"), val: [g(v, "backgroundColor"), g(v, "borderTopLeftRadius"), parseFloat(g(v, "minHeight"))], wrong: [g(x, "backgroundColor"), g(x, "borderTopLeftRadius")],
            picked: picked && [g(picked, "backgroundColor"), g(picked, "borderTopLeftRadius")], tried: tried && [g(tried, "backgroundColor"), g(tried, "borderTopLeftRadius")] };
          probe.remove(); return out;
        });
        assert.equal(uni.okShown, 0, "a row-end tick is still shown: " + JSON.stringify(uni));
        assert.equal(uni.probeOk, "none");
        assert.deepEqual(uni.val.slice(0, 2), uni.picked, "a done value is not the green verdict chip: " + JSON.stringify(uni));
        assert.ok(uni.val[2] >= 44, "value chip under 44px");
        assert.deepEqual(uni.wrong, uni.tried, "a wrong value is not the red verdict chip: " + JSON.stringify(uni));
        const inp = await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-in', { state: "visible", timeout: 6000 });
        await settled(page, "#q section.wl");
        const read = () => page.evaluate(() => {
          const key = document.querySelector('#q section.wl .rp-step[data-state="active"] .rp-check'), fld = document.querySelector('#q section.wl .rp-step[data-state="active"] .rp-field'),
            unit = fld.querySelector(".rp-unit"), k = key.getBoundingClientRect(), f = fld.getBoundingClientRect(), u = unit && unit.getBoundingClientRect(), cs = getComputedStyle(key);
          return { kw: Math.round(k.width), kh: Math.round(k.height), gap: +(k.left - f.right).toFixed(1), fh: Math.round(f.height), arrow: !!key.querySelector("svg.ib1-go") && getComputedStyle(key.querySelector("svg.ib1-go")).display !== "none",
            name: key.textContent.trim(), dis: key.disabled, op: cs.opacity, bg: cs.backgroundColor, ink: cs.color, unitIn: !!u && u.left >= f.left && u.right <= f.right, radius: cs.borderTopLeftRadius };
        });
        const idle = await read();
        assert.deepEqual([idle.kw, idle.kh, idle.gap, idle.fh, idle.arrow, idle.name, idle.dis, idle.op, idle.bg, idle.ink, idle.unitIn], [Math.round(60 * ZOf(w)), Math.round(60 * ZOf(w)), 13.5, Math.round(60 * ZOf(w)), true, "Check", true, "1", "rgb(20, 29, 54)", "rgb(85, 103, 145)", true], "idle key: " + JSON.stringify(idle));
        await inp.fill("3.7");
        await page.waitForFunction(() => +getComputedStyle(document.querySelector('#q section.wl .rp-step[data-state="active"] .rp-check')).opacity >= .999, null, { timeout: 3000 });
        const ready = await read();
        assert.deepEqual([ready.dis, ready.op], [false, "1"], "ready key: " + JSON.stringify(ready));
      } finally { await page.context().close(); }
    });
    await step(`${w}: flag on: ladder card, chips, input, Check have no border; chip text >= 4.5:1; tap >= 44`, async () => {
      const page = await open(w, "v7");
      try {
        await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-chip', { timeout: 10000 });
        await settled(page, "#q section.wl");
        const m = await ladder(page);
        if (SHOTS) await page.locator("#q section.wl").screenshot({ path: join(SHOTS, `ladder-${w}.png`) });
        assert.equal(m.card.bw, ZERO, "card border " + JSON.stringify(m.card));
        assert.equal(m.card.radius, "16px");
        assert.notEqual(m.card.fill, "rgba(0, 0, 0, 0)", "the card is a fill");
        assert.ok(m.ctl.length >= 3, "chips + input + check shown: " + JSON.stringify(m.ctl));
        const bad = m.ctl.filter(c => c.bw !== ZERO || !((c.radius.includes("%") ? parseFloat(c.radius) / 100 : parseFloat(c.radius) / c.w) < .5) || (c.cr != null && c.cr < 4.5) || c.h < 44 || (/\brp-chip\b/.test(c.cls) && c.w < 44));
        assert.deepEqual(bad, [], "a control with an edge, a circle, <4.5:1 or <44px (height or chip width, TQ-A8EE93): " + JSON.stringify(m.ctl));
        const lines = await page.evaluate(() => [...document.querySelectorAll("#q section.wl, #q section.wl *")].filter(e => !e.closest(".katex") && e.getClientRects().length && !e.matches(":focus-visible, .bad")).map(e => { const cs = getComputedStyle(e); return { cls: String(e.className).slice(0, 30) || e.tagName, bw: ["Top", "Right", "Bottom", "Left"].map(x => cs["border" + x + "Width"]).join(" ") }; }).filter(x => x.bw !== "0px 0px 0px 0px"));
        assert.deepEqual(lines, [], "a border left inside the ladder card at rest: " + JSON.stringify(lines));
        // type into the Final-answer path: pick a chip, the next step's input appears; focus ring is an outline, not a border
        await page.click('#q section.wl .rp-step[data-state="active"] .rp-chip');
        const inp = await page.waitForSelector("#q section.wl .rp-in", { state: "visible", timeout: 6000 });
        /* LADDER-FIELD: the field is the typed answer box (1.5px soft edge); the input inside is bare, and focus moves the FIELD's edge to the action blue (no ring on the input) */
        const edge = () => page.evaluate(() => { const e = document.querySelector("#q section.wl .rp-in"), cs = getComputedStyle(e), fc = getComputedStyle(e.closest(".rp-field")); return { bw: cs.borderTopWidth, ow: cs.outlineStyle, fbw: fc.borderTopWidth, fsh: fc.boxShadow }; });
        await inp.evaluate(e => e.blur()); const rest = await edge();
        await inp.focus();
        const f = await edge();
        assert.deepEqual([f.bw, f.ow, f.fbw], ["0px", "none", "0px"], "focused input: bare, and the field has no border (SHIPPED KEY): " + JSON.stringify(f));
        assert.match(f.fsh, /0px 0px 0px 2px/, "focus: the field's 2px ring: " + f.fsh);
        assert.doesNotMatch(rest.fsh, /0px 0px 0px 2px/, "rest: no ring: " + rest.fsh);
        assert.deepEqual(page.errs, [], "page errors");
      } finally { await page.context().close(); }
    });
    await step(`${w}: flag on: wrong row: no tray exists (VERDICT-CARD #563, CLUCK-BTN), the X slot is a plain status icon`, async () => {
      const page = await open(w, "v7", "#PHYS_FP2");
      try {
        await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
        const rest = await page.evaluate(() => { const ff = document.querySelector("#ff"), i = ff.querySelector("input"); return { bg: getComputedStyle(ff).backgroundColor, color: getComputedStyle(i).color }; });
        const typeAnswer = async v => { await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill(v); await f.press("Enter"); };
        await typeAnswer("1.636");
        await page.waitForFunction(() => window.__drill && window.__drill.state && window.__drill.state.tries.length === 1, null, { timeout: 6000 });
        await page.waitForFunction(() => { const b = document.querySelector("#cluckBtn"); return !!b && !b.hasAttribute("aria-disabled"); }, null, { timeout: 8000 });   // CLUCK-BTN: the one button on the card replaces the tray
        await settled(page, "#q .ff.bad");
        const d = await page.evaluate(() => { const e = document.querySelector("#q .vdrawer"); return { shown: !!e && e.getClientRects().length > 0 }; });
        const bad = await page.evaluate(() => { const e = document.querySelector("#q .ff.bad, #q .ff.rbox.cue:not(.ok)"); if (!e) return null; const cs = getComputedStyle(e), i = getComputedStyle(e.querySelector("input") || e);
          return { bw: ["Top", "Right", "Bottom", "Left"].map(x => cs["border" + x + "Width"]).join(" "), bg: cs.backgroundColor, color: i.color }; });
        const kids = await page.evaluate(() => [...document.querySelectorAll("#q .ff.bad *, #q .ff.rbox.cue:not(.ok) *")].filter(e => e.getClientRects().length && !e.matches(".ib4-ring, .ib3-ring")).map(e => { const cs = getComputedStyle(e); return { c: String(e.className.baseVal ?? e.className).slice(0, 24) || e.tagName, bw: cs.borderTopWidth + cs.borderRightWidth + cs.borderBottomWidth + cs.borderLeftWidth }; }).filter(x => x.bw !== "0px0px0px0px"));
        assert.deepEqual(kids, [], "no border inside the wrong box except the verdict ring mask (its X button has none): " + JSON.stringify(kids));
        const ringBw = await page.evaluate(() => [...document.querySelectorAll("#q .ff.bad .ib4-ring")].map(e => getComputedStyle(e).borderTopWidth));
        assert.ok(ringBw.length > 0 && ringBw.every(w => parseFloat(w) >= 2.9), "the verdict ring is the inset 0 border mask: " + JSON.stringify(ringBw));
        const slot = await page.evaluate(() => { const ff = document.querySelector("#q .ff.bad"), b = ff.querySelector(".vk"), cs = getComputedStyle(b), r = ff.getBoundingClientRect(), hit = document.elementFromPoint(r.right - 2, r.bottom - 2);
          return { bg: cs.backgroundColor, bw: cs.borderTopWidth, dotR: getComputedStyle(ff, "::after").borderTopLeftRadius, dotOutline: getComputedStyle(ff, "::after").outlineWidth, hit: !!hit && !!hit.closest(".ff"), hitDrawer: !!hit && !!hit.closest(".vdrawer"), shadow: getComputedStyle(ff).boxShadow }; });
        assert.equal(slot.bg, "rgba(0, 0, 0, 0)", "the X slot (.vk) is no raised tile (ui-v7: glyph only)"); assert.equal(slot.bw, "0px");
        assert.ok(!slot.hitDrawer, "the tray must not show in the row's rounded bottom-right corner: " + JSON.stringify(slot));
        assert.ok(slot.dotR !== "50%" && slot.dotOutline === "0px", "the Cluck dot is no circle / no ring: " + slot.dotR + " " + slot.dotOutline);
        const wait = await page.evaluate(() => { const b = document.querySelector("#q .ff.bad .btn-go"), cs = b && getComputedStyle(b, "::before"); return b && b.classList.contains("waiting") ? { bgi: cs.backgroundImage, mask: cs.maskImage || cs.webkitMaskImage, comp: cs.maskComposite || cs.webkitMaskComposite, pad: cs.paddingTop, name: cs.animationName } : null; });
        if (SHOTS && wait) await page.screenshot({ path: join(SHOTS, `waiting-${w}.png`) });
        assert.ok(!wait || (wait.bgi.startsWith("conic-gradient") && /linear-gradient.*linear-gradient/.test(wait.mask) && /^(exclude|xor)/.test(wait.comp) && wait.pad === "3px" && wait.name === "vd-wait"), "the retry wait keeps its keyframes (ui-v7: a ring on the key): " + JSON.stringify(wait));
        const ln = await page.evaluate(() => { const l = document.querySelector("#q .ansl"), d = document.querySelector("#q .vdrawer:not([hidden])"); if (!l || !d || !l.getClientRects().length) return null; const a = l.getBoundingClientRect(), b = d.getBoundingClientRect(); return { a: a.toJSON(), b: b.toJSON(), hit: !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top + 0.5 || a.top >= b.bottom) }; });
        assert.ok(!ln || !ln.hit, "the verdict line is covered by the tray: " + JSON.stringify(ln));
        assert.notEqual(slot.shadow, "none", "the row casts a shadow onto the tray");
        if (SHOTS) { const bb = await page.locator("#q .ff.bad").boundingBox(); await page.screenshot({ path: join(SHOTS, `corner-${w}.png`), clip: { x: Math.max(0, bb.x + bb.width - 120), y: bb.y + bb.height - 40, width: 120 + 8, height: 100 } }); }
        assert.ok(bad, "a judged-wrong typed box");
        assert.equal(bad.bw, ZERO, "wrong box has no dash: " + JSON.stringify(bad));
        assert.equal(bad.bg, rest.bg, "SPEC §7 BACKGROUND: the wrong box keeps its resting ground");
        assert.equal(bad.color, rest.color, "the wrong value keeps the resting ink");
        const cr = await page.evaluate(({ fg, bg }) => {
          const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
          const parse = t => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = t; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
          const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
          const a = lum(parse(fg)), b = lum(parse(bg)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        }, { fg: bad.color, bg: bad.bg });
        assert.ok(cr >= 4.5, "wrong text contrast " + cr.toFixed(2));
        if (SHOTS) { await page.locator("#q .ff.bad").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, `verdict-${w}.png`) }); }
        assert.equal(d.shown, false, "no verdict tray is shown under the row");
        assert.deepEqual(page.errs, [], "page errors");
      } finally { await page.context().close(); }
    });
  }
  for (const w of [390, 1280]) await step(`${w}: LADDER-DUCK / LADDER-FIELD: the hint duck centres on the first text line (<= 0.5px); the unit + field are the typed-answer field; a done typed step is a green verdict chip`, async () => {
    const page = await open(w, "v7");
    try {
      await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-chip', { timeout: 10000 });
      await settled(page, "#q section.wl");
      await page.click('#q section.wl .rp-step[data-state="active"] .rp-chip >> nth=1');            // a wrong tap: the hint card
      const hint = await page.waitForSelector("#q section.wl .rp-miss:not([hidden])", { state: "visible", timeout: 6000 });
      const duck = await hint.evaluate(e => {
        const line = (card, t) => { const cs = getComputedStyle(t), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2, ir = card.querySelector(".hintcard-ico").getBoundingClientRect(), r = t.getBoundingClientRect();
          return { d: +((ir.top + ir.height / 2) - (r.top + lh / 2)).toFixed(2), lh }; };
        const out = [{ name: "live", ...line(e, e.querySelector(".hintcard-t")) }];
        for (const [name, text] of [["short", "Hmm"], ["long", "QUACK. The air presses down too, so include it before you divide by the area."]]) {
          const p = e.cloneNode(true); p.querySelector(".hintcard-t").textContent = text; p.removeAttribute("aria-live"); e.after(p);
          out.push({ name, ...line(p, p.querySelector(".hintcard-t")) }); p.remove();
        }
        return out;
      });
      assert.deepEqual(duck.filter(x => Math.abs(x.d) > 0.5), [], "the duck is off the first text line's centre: " + JSON.stringify(duck));
      await page.click('#q section.wl .rp-step[data-state="active"] .rp-chip >> nth=0');            // the right pick: the Final answer field
      await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-in', { state: "visible", timeout: 6000 });
      await settled(page, "#q section.wl");
      await page.evaluate(() => document.activeElement?.blur());   // compare the REST field styles (the focus ring is a state, not the skin)
      const m = await page.evaluate(() => {
        const lf = document.querySelector('#q section.wl .rp-step[data-state="active"] .rp-field'), lu = lf.querySelector(".rp-unit"), li = lf.querySelector(".rp-in");
        if (document.querySelectorAll("#ff").length) throw new Error("the welcome item already has #ff");
        const pf = document.createElement("div"); pf.id = "ff"; pf.className = "ff";
        pf.innerHTML = '<input class="ans" value="3.74"><span class="unit">m/s</span>';
        document.querySelector("#q").append(pf);
        const pu = pf.querySelector(".unit"), pi = pf.querySelector("input");
        const read = (f, u, i) => { const fs = getComputedStyle(f), us = getComputedStyle(u), is = getComputedStyle(i), fr = f.getBoundingClientRect(), ur = u.getBoundingClientRect(), ir = i.getBoundingClientRect();
          return { h: fs.height, pt: fs.paddingTop, pr: fs.paddingRight, pl: fs.paddingLeft, bt: fs.borderTopWidth, br: fs.borderTopLeftRadius, bg: fs.backgroundColor, sh: fs.boxShadow, ai: fs.alignItems, gap: fs.gap,
            uf: us.fontFamily, us: us.fontSize, uw: us.fontWeight, ulh: us.lineHeight, uc: us.color, ub: +(ur.bottom - fr.top).toFixed(2),
            ifont: is.fontFamily, isize: is.fontSize, iw: is.fontWeight, ilh: is.lineHeight, itab: is.fontVariantNumeric, ih: is.height, it: +(ir.top - fr.top).toFixed(2) }; };
        const out = { ladder: read(lf, lu, li), probe: read(pf, pu, pi), unit: lu.textContent.trim() };
        pf.remove(); return out;
      });
      for (const k of ["h", "pt", "pr", "pl", "bt", "br", "bg", "sh", "ai", "gap", "ifont", "isize", "iw", "ilh", "itab", "ih"]) assert.equal(m.ladder[k], m.probe[k], "ladder field/input " + k + ": " + JSON.stringify(m));
      for (const k of ["uf", "us", "uw", "ulh", "uc"]) assert.equal(m.ladder[k], m.probe[k], "ladder unit " + k + ": " + JSON.stringify(m));
      assert.ok(Math.abs(m.ladder.ub - m.probe.ub) <= 0.5, "unit baseline off: " + JSON.stringify(m));
      assert.ok(Math.abs(m.ladder.it - m.probe.it) <= 0.5, "input top off: " + JSON.stringify(m));
      await page.fill('#q section.wl .rp-step[data-state="active"] .rp-in', "3.74");
      await page.press('#q section.wl .rp-step[data-state="active"] .rp-in', "Enter");
      await page.waitForSelector('#q section.wl .rp-step[data-id="answer"][data-state="done"]', { timeout: 8000 });
      const done = await page.evaluate(() => {
        const li = document.querySelector('#q section.wl .rp-step[data-id="answer"]'), v = li.querySelector(".rp-val"),
          picked = document.querySelector("#q section.wl .rp-step[data-id=\"who\"] .rp-locked .rp-chip.rp-picked"),
          cs = getComputedStyle(v), pc = getComputedStyle(picked);
        return { text: v.textContent.trim(), bg: cs.backgroundColor, r: cs.borderTopLeftRadius, ok: !!v.querySelector(".rp-vg"), pickBg: pc.backgroundColor, pickR: pc.borderTopLeftRadius,
          field: li.querySelectorAll(".rp-val-ui").length, okShown: [...li.querySelectorAll(".rp-ok")].filter(e => getComputedStyle(e).display !== "none").length };
      });
      assert.match(done.text, /3\.74\s*m\/s/, "the done value: " + JSON.stringify(done));
      assert.deepEqual([done.bg, done.r], [done.pickBg, done.pickR], "a typed done value is not the welcome picked chip: " + JSON.stringify(done));
      assert.ok(done.ok, "the verdict chip has no tick");
      assert.equal(done.field, 0, "the locked field still sits under the verdict chip");
      assert.equal(done.okShown, 0, "a row-end tick is still shown");
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on: right answer = green row (no border), tick glyph (VERDICT-MARK-INERT), verdict line stays hidden (live region), no tray`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const rest = await page.evaluate(() => { const ff = document.querySelector("#ff"), i = ff.querySelector("input"); return { bg: getComputedStyle(ff).backgroundColor, color: getComputedStyle(i).color }; });
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.38"); await f.press("Enter");
      await page.waitForSelector("#q .ff.ok .vk", { timeout: 8000 }); await settled(page, "#q .ff.ok");   // KEY-ONE: ui-v7 builds no reveal pill (.rbox); the closed box is the plain judged-right box
      const m = await page.evaluate(() => { const ff = document.querySelector("#q .ff.ok"), v = ff.querySelector(".vk"), cs = getComputedStyle(v), fs = getComputedStyle(ff);
        return { row: fs.backgroundColor, rbw: ["Top", "Right", "Bottom", "Left"].map(x => fs["border" + x + "Width"]).join(" "), ln: (() => { const l = document.querySelector("#q .ansl"), d = document.querySelector("#q .vdrawer"); if (!l || !d) return { missing: !l ? "line" : "drawer" }; const a = l.getBoundingClientRect(), b = d.getBoundingClientRect(); return { hit: !(!d || d.getClientRects().length === 0) || (a.width > 2 && a.height > 2) }; })(), slot: cs.backgroundColor, h: v.getBoundingClientRect().height, text: getComputedStyle(ff.querySelector("input")).color }; });
      assert.equal(m.slot, "rgba(0, 0, 0, 0)", "tick is a plain glyph, no tile (VERDICT-MARK-INERT)"); assert.equal(m.row, rest.bg, "KEY-ONE: the closed right box keeps the resting ground (was the reveal pill's #0c2c22 row)"); assert.equal(await page.evaluate(() => document.querySelector("#q #ff").classList.contains("rbox")), false, "no reveal pill under ui-v7");
      assert.equal(m.rbw, ZERO, "the right row has no border: " + m.rbw);
      assert.ok(m.ln && !m.ln.hit, "the verdict line must stay visually hidden and no tray shown (VERDICT-CARD): " + JSON.stringify(m.ln));
      // KEY-ONE: there is no reveal pill under ui-v7 any more; the judged-right box is the resting ground/ink (SPEC §7 BACKGROUND, Tony Nov 25 07:38)
      assert.equal(m.text, rest.color, "right text = the resting ink: " + m.text);
      const plain = await page.evaluate(() => { const ff = document.querySelector("#q .ff.ok"); const cs = getComputedStyle(ff), i = getComputedStyle(ff.querySelector("input"));
        return { bg: cs.backgroundColor, bw: cs.borderTopWidth, r: cs.borderTopLeftRadius, color: i.color }; });
      const tile = await page.evaluate(() => CSS.supports("corner-shape", "superellipse(2)") ? 20 : 16);   // ICK4-SQUIRCLE-C: --r-tile x 1.25 under corner-shape
      assert.ok(Math.abs(parseFloat(plain.r) - tile * ZOf(w)) <= .05, "tile radius (rem, ZOOM-C): " + plain.r); plain.r = "ok"; assert.deepEqual(plain, { bg: rest.bg, bw: "0px", r: "ok", color: rest.color }, "the plain judged-right box keeps the resting ground + ink (SPEC §7 BACKGROUND): " + JSON.stringify(plain));
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `right-${w}.png`) });
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on: typed field = Soft-lift outlined dish at idle; focus and typed lift in place (IB-2)`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await settled(page, "#q #ff.ff");
      const read = () => page.evaluate(() => { const ff = document.querySelector("#q #ff.ff"), cs = getComputedStyle(ff), b = getComputedStyle(ff, "::before");
        return { bw: ["Top", "Right", "Bottom", "Left"].map(x => cs["border" + x + "Width"]).join(" "), shadow: cs.boxShadow, bg: cs.backgroundColor, tr: cs.transform, edge: cs.borderTopColor,
          pb: { c: b.content, os: b.outlineStyle, w: parseFloat(b.outlineWidth), off: parseFloat(b.outlineOffset), col: b.outlineColor, cp: b.clipPath } }; });
      const idle = await read();
      assert.equal(idle.bw, ZERO, "idle: the SHIPPED KEY field has no edge " + JSON.stringify(idle));
      assert.match(idle.shadow, /rgba\(0, 0, 0, 0\.5\) 0px 2px 5px 0px inset/, "idle: the SINK inset dark well (Tony Nov 25, was the SOFT-LIFT §3 dish): " + idle.shadow);
      assert.doesNotMatch(idle.shadow, /rgba\(0, 0, 0, 0\.45\) 0px 2px 3px 0px inset/, "idle: the old well is gone: " + idle.shadow);
      await page.locator("#ff :is(input, textarea)").first().focus();
      await page.waitForFunction(() => document.activeElement === document.querySelector("#ff :is(input, textarea)"));
      await settled(page, "#q #ff.ff");
      const focus = await read();
      assert.equal(focus.bw, ZERO, "focus: still no border " + JSON.stringify(focus));
      assert.equal(focus.tr, "matrix(1.014, 0, 0, 1.014, 0, 0)", "focus: scale(1.014) in place (IB-2): " + focus.tr);
      assert.doesNotMatch(focus.shadow, /0px 0px 0px 2px/, "focus: the shadow ring is gone (inset ring): " + focus.shadow);
      assert.equal(focus.pb.os, "solid", "focus: the inset ring ::before is drawn: " + JSON.stringify(focus.pb));
      assert.equal(focus.pb.col, "rgb(185, 211, 251)", "focus ring is --focus: " + focus.pb.col);
      assert.equal(focus.pb.cp, "border-box", "focus ring is clipped to the field edge: " + focus.pb.cp);
      assert.ok(focus.pb.off <= -2.9 && focus.pb.w > Math.abs(focus.pb.off), "focus ring sits inside the edge: " + JSON.stringify(focus.pb));
      assert.match(focus.shadow, /0px 12px 26px -8px/, "focus: the shadow straight underneath: " + focus.shadow);
      assert.doesNotMatch(focus.shadow, /rgba\(0, 0, 0, 0\.45\) 0px 2px 3px 0px inset/, "focus: the old well is gone: " + focus.shadow);
      assert.doesNotMatch(focus.shadow, /0px 1px 0px 0px inset/, "focus: no lit top edge: " + focus.shadow);
      await page.locator("#ff :is(input, textarea)").first().fill("1.5");
      await page.waitForFunction(() => document.querySelector("#ff :is(input, textarea)").value === "1.5");
      await settled(page, "#q #ff.ff");
      const typed = await read();
      assert.equal(typed.bw, ZERO, "typed: still no border " + JSON.stringify(typed));
      assert.equal(typed.tr, "matrix(1.014, 0, 0, 1.014, 0, 0)", "typed keeps the lift: " + typed.tr);
      assert.match(typed.shadow, /0px 12px 26px -8px/, "typed: the shadow underneath: " + typed.shadow);
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on: the typed field's tick/cross is no button (aria-hidden, no tab stop); a tap shows the toast, opens nothing`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.636"); await f.press("Enter");
      await page.waitForSelector("#q .ff.bad .vk", { timeout: 8000 }); await settled(page, "#q .ff.bad");
      const a = await page.evaluate(() => { const v = document.querySelector("#q .ff .vk"); return { role: v.getAttribute("role"), tab: v.getAttribute("tabindex"), hidden: v.getAttribute("aria-hidden"), expanded: v.getAttribute("aria-expanded") }; });
      assert.deepEqual(a, { role: null, tab: null, hidden: "true", expanded: null }, "the mark is decoration: " + JSON.stringify(a));
      await page.locator("#q .ff .vk").first().click({ force: true });
      await page.waitForFunction(() => [...document.querySelectorAll(".stoast-t")].some(e => e.textContent.trim() === "Tap Ask Cluck for help" && e.getClientRects().length), null, { timeout: 12000 }).then(() => true, () => false)
        .then(ok => assert.ok(ok, "the tap shows the toast 'Tap Ask Cluck for help'"));
      const drawer = await page.evaluate(() => { const d = document.querySelector("#q .vdrawer:not([hidden])"); return !!d && d.getClientRects().length > 0; });
      assert.equal(drawer, false, "nothing else opens (no verdict drawer)");
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on (round 3 + Dec 29): the cross and tick sit vertically centred, no dot or bar under them (the 10 s wait ring is on the key, beside the field); no caption; a judged field gets no extra focus ring on a mouse/tap focus (the verdict ring is .ib4-ring)`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.636"); await f.press("Enter");
      await page.waitForSelector("#q .ff.bad .vk", { timeout: 8000 }); await settled(page, "#q #ff.ff");
      const geo = () => page.evaluate(() => { const ff = document.querySelector("#q #ff.ff"), v = ff.querySelector(".vk"), r = ff.getBoundingClientRect(), vr = v.getBoundingClientRect();
        const painted = [...ff.querySelectorAll("*")].filter(e => !e.closest(".vk") && !e.matches(".ib4-ring, .ib3-ring") && e.getClientRects().length && e.getBoundingClientRect().left < r.right - 2 && e.getBoundingClientRect().right > r.right - 60 && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)" && !e.classList.contains("send") && !e.classList.contains("btn-go")).map(e => String(e.className || e.tagName).slice(0, 30));
        const wb = ff.querySelector(".btn-go"), kb = wb && wb.getBoundingClientRect(), wd = wb && getComputedStyle(wb, "::before").display;
        return { dy: Math.abs((vr.top + vr.height / 2) - (r.top + r.height / 2)), right: Math.round(r.right - vr.right), painted, wd, waits: !!wb?.classList.contains("waiting"), keyGap: wb ? Math.round(kb.left - vr.right) : null }; });
      const wrong = await geo();
      assert.ok(wrong.dy <= 1, "wrong: the cross is vertically centred: " + JSON.stringify(wrong));
      /* Tony Nov 15: nothing red under the cross. Tony Dec 9 (TQ-9D3A03): the 10 s wait must show. Both hold: the wait is a ring on the edge of the key (TQ-2E1902; its look: the first ui-v7 step and retry-wait.pw), and the key is clear of the cross */
      assert.ok(wrong.waits && wrong.wd === "block", "wrong: the 10 s wait ring shows on the key: " + JSON.stringify(wrong));
      assert.ok(wrong.keyGap >= 0, "wrong: the key, so its ring too, is beside the cross, never under it: " + JSON.stringify(wrong));
      assert.deepEqual(wrong.painted, [], "wrong: nothing painted in the field's right 60px except the mark and the ring layer");
      await page.locator("#ff :is(input, textarea)").first().focus();
            // caption gone, mouse focus: no ring
      /* no force: a real tap waits until the field is the hit target. On a phone the fixed "Ready when you are" toast can sit over a field that CI fonts push down; a forced click then lands on the toast, focus never moves, and the next wait ran to 30 s */
      await page.locator("#q #ff.ff input").first().click();
      await page.waitForFunction(() => !!document.activeElement && !!document.activeElement.closest("#q #ff.ff"));
      const mouse = await page.evaluate(() => { const ff = document.querySelector("#q #ff.ff"), i = ff.querySelector("input"), cs = getComputedStyle(i), fl = ff.querySelector(".fl"), b = getComputedStyle(ff, "::before");
        return { ol: cs.outlineStyle, pb: { os: b.outlineStyle, col: b.outlineColor, cp: b.clipPath, off: parseFloat(b.outlineOffset), w: parseFloat(b.outlineWidth) }, sh: getComputedStyle(ff).boxShadow, fl: fl ? getComputedStyle(fl).display : "none", ptr: ff.hasAttribute("data-ptr") }; });
      assert.equal(mouse.fl, "none", "no caption"); assert.ok(!mouse.ol || mouse.ol === "none", "mouse focus: the input itself shows no outline: " + JSON.stringify(mouse));
      assert.equal(mouse.pb.os, "none", "judged field: no extra focus ::before ring (the verdict ring is .ib4-ring): " + JSON.stringify(mouse));
      assert.equal(mouse.ptr, false, "judged typed field carries no [data-ptr]");
      assert.ok(!/0px 0px 0px 2px/.test(mouse.sh), "mouse focus: no shadow ring: " + mouse.sh);
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on (round 4 + Dec 29): a fresh field, Tab in = the inset ::before ring on the whole field (not the input), no glow; mouse/tap focus shows the same ring`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); document.body.focus(); });
      let hit = false; for (let k = 0; k < 40 && !hit; k++) { await page.keyboard.press("Tab"); hit = await page.evaluate(() => document.activeElement.tagName === "INPUT" && !!document.activeElement.closest("#q #ff.ff")); }
      assert.ok(hit, "Tab reaches the field");
      const kb = await page.evaluate(() => { const i = document.activeElement, el = document.querySelector("#q #ff.ff"), ff = getComputedStyle(el), b = getComputedStyle(el, "::before"); return { input: getComputedStyle(i).outlineStyle, ol: ff.outlineStyle, c: b.content, os: b.outlineStyle, w: parseFloat(b.outlineWidth), off: parseFloat(b.outlineOffset), col: b.outlineColor, cp: b.clipPath, sh: ff.boxShadow }; });
      assert.equal(kb.input, "none", "input itself has no outline: " + JSON.stringify(kb));
      assert.equal(kb.ol, "none", "the field box carries no outline (the ring is ::before): " + kb.ol);
      assert.equal(kb.c, '""', "keyboard focus: the ::before ring exists: " + JSON.stringify(kb));
      assert.equal(kb.os, "solid", "keyboard focus: the inset ::before ring is drawn: " + JSON.stringify(kb));
      assert.equal(kb.col, "rgb(185, 211, 251)", "keyboard focus ring is --focus: " + kb.col);
      assert.equal(kb.cp, "border-box", "keyboard focus ring is clipped to the field edge: " + kb.cp);
      assert.ok(kb.off <= -2.9 && kb.w > Math.abs(kb.off), "keyboard focus: ring drawn inside the edge, wraps the whole field: " + JSON.stringify(kb));
      assert.ok(!/0px 0px 0px 2px/.test(kb.sh), "no glow ring: " + kb.sh);
      await page.evaluate(() => document.activeElement.blur());
      await page.locator("#q #ff.ff input").first().click();
      await page.waitForFunction(() => !!document.activeElement && !!document.activeElement.closest("#q #ff.ff"));
      const ms = await page.evaluate(() => { const el = document.querySelector("#q #ff.ff"), b = getComputedStyle(el, "::before"); return { os: b.outlineStyle, col: b.outlineColor, ptr: el.hasAttribute("data-ptr") }; });
      assert.equal(ms.os, "solid", "mouse/tap focus: the inset ring still shows: " + JSON.stringify(ms));
      assert.equal(ms.col, "rgb(185, 211, 251)", "mouse focus ring is --focus: " + ms.col);
      assert.equal(ms.ptr, false, "no [data-ptr] gate on the typed field");
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on (round 4): typed + Enter (keyboard): the judged input shows no outline; the cross and the tick are centred on the pill within 1px`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const tabTo = async () => { await page.evaluate(() => { document.activeElement && document.activeElement.blur(); document.body.focus(); }); for (let k = 0; k < 40; k++) { await page.keyboard.press("Tab"); if (await page.evaluate(() => document.activeElement.tagName === "INPUT" && !!document.activeElement.closest("#ff"))) return; } throw new Error("Tab never reached the field"); };
      const dy = () => page.evaluate(() => { const ff = document.querySelector("#q #ff.ff"), v = ff.querySelector(".vk"), r = ff.getBoundingClientRect(), vr = v.getBoundingClientRect(); return { dy: +((vr.top + vr.height / 2) - (r.top + r.height / 2)).toFixed(1), input: getComputedStyle(ff.querySelector("input")).outlineStyle, cls: ff.className }; });
      await tabTo(); await page.keyboard.type("1.636"); await page.keyboard.press("Enter");
      await page.waitForSelector("#q .ff.bad .vk", { timeout: 9000 }); await settled(page, "#q #ff.ff");
      const wrong = await dy();
      assert.ok(Math.abs(wrong.dy) <= 1, "wrong: the cross centred on the field within 1px: " + JSON.stringify(wrong));
      assert.equal(wrong.input, "none", "wrong: the judged input shows no outline (a keyboard submit): " + JSON.stringify(wrong));
      await page.waitForFunction(() => !window.__drill.state.wait, null, { timeout: 12000 });
      await tabTo(); await page.keyboard.type("1.38"); await page.keyboard.press("Enter");
      await page.waitForSelector("#q .ff.ok .vk", { timeout: 9000 }); await settled(page, "#q #ff.ff");   // KEY-ONE: no .rbox under ui-v7
      const right = await dy();
      assert.ok(Math.abs(right.dy) <= 1, "correct: the tick centred on the pill within 1px: " + JSON.stringify(right));
      assert.equal(right.input, "none", "correct: no input outline: " + JSON.stringify(right));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const w of W) await step(`${w}: flag on (round 5): the Check key = --r-key (35%, KEY-35) on the --corner-k squircle; the focused field is the Soft-lift 18px squircle on --corner-k-s (CORNER-K, IB-2)`, async () => {
    const page = await open(w, "v7", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await page.locator("#ff :is(input, textarea)").first().fill("1.5");
      await page.waitForFunction(() => document.querySelector("#ff :is(input, textarea)").value === "1.5");
      const m = await page.evaluate(() => { const b = document.querySelector("#q #ff.ff .send"), ff = document.querySelector("#q #ff.ff"), cs = getComputedStyle(b), fs = getComputedStyle(ff);
        // resolve the TOKENS (CORNER-K): a probe inside #q reads --r-key / --corner-k / --corner-k-s the same way the key does
        const pr = document.createElement("i"); pr.style.cssText = "position:absolute;visibility:hidden;border-radius:var(--r-key);corner-shape:superellipse(var(--corner-k))"; b.parentElement.appendChild(pr);
        const pk = getComputedStyle(pr), exp = { keyR: pk.borderTopLeftRadius, keyShape: pk.cornerShape }; pr.style.cssText = "position:absolute;visibility:hidden;border-radius:calc(1.125rem * var(--r-k));corner-shape:superellipse(var(--corner-k-s))";
        exp.wellR = pk.borderTopLeftRadius; exp.wellShape = pk.cornerShape; pr.remove();
        return { supports: CSS.supports("corner-shape", "superellipse(1.52)"), btn: cs.cornerShape, btnR: cs.borderTopLeftRadius, well: fs.cornerShape, wellR: fs.borderTopLeftRadius, exp }; });
      if (m.supports) { assert.equal(m.btn, m.exp.keyShape, "key corner-shape = superellipse(--corner-k): " + JSON.stringify(m)); assert.equal(m.well, m.exp.wellShape, "well corner-shape = superellipse(--corner-k-s): " + JSON.stringify(m)); }
      assert.equal(m.btnR, m.exp.keyR, "key radius = --r-key (35%): " + JSON.stringify(m));
      assert.equal(m.wellR, m.exp.wellR, "focused field = the Soft-lift 18 x --r-k squircle, not the tile (IB-2): " + JSON.stringify(m));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  await step("flag off: ladder keeps its 1px edges", async () => {
    const page = await open(1366, "off");
    try {
      await page.waitForSelector('#q section.wl .rp-step[data-state="active"] .rp-chip', { timeout: 10000 });
      const m = await ladder(page);
      assert.equal(m.card.bw, "1px 1px 1px 1px", "card keeps its rim");
      assert.ok(m.ctl.some(c => c.bw === "1px 1px 1px 1px"), "chips keep their edge: " + JSON.stringify(m.ctl));
    } finally { await page.context().close(); }
  });
} finally {
  await browser.close(); srv.kill(); stub.close();
}
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log("all ok");
