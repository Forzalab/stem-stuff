// VERDICT-CARD smoke (Tony Nov 14, #563; CLUCK-BTN): under html.ui-v7 there is NO verdict tray and NO Cluck entry in the verdict: the slot (tick / X square) is a plain status icon (no duck, no button role),
// the judged box keeps its typed look and Next is the Check key in its outside slot (KEY-ONE, Nov 26: was "row + Next = one borderless pill"; verdict-v7.css §key), and the "That's it!" / "Not it." line stays in the DOM, visually hidden (live region).
// Flag off: the loose line, the tray and the gap before Next as before.
// Own serve.py, throwaway bank, a stub OpenRouter.   node tests/verdict-card.pw.mjs [port]   (SHOTS=<dir> saves screenshots)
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
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state (animations ended + 2 frames), not a fixed sleep
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : 8897, BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "fport-lv-")), BANKS = join(TMP, "banks"), SHOTS = process.env.SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const welcome = {
  code: "PHYS_FP1", type: "num", answer: "3.74", tol: 0.01, welcome: true, noob: { tier: 1 }, saccharine: { title: "Lift", tip: "Pressure = force / area.", key: "$P=F/A$\nAnswer: 3.74" },
  body: [{ type: "text", md: "A $70\\ \\text{kg}$ student on the small piston of a hydraulic lift balances a $1200\\ \\text{kg}$ elephant on the big piston, of diameter $2.0\\ \\text{m}$. Find the pressure." }],
  repair: { steps: [
    { id: "who", label: "Which weight presses on the big piston?", kind: "pick", opts: [{ id: "a", md: "the load's" }, { id: "b", md: "the air's" }], ok: "a" },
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
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* Live page nodes only: #cluck also holds ask-glass's .g-copy mirror clone of .cl-bd (ask-glass.js rebuilds it while a reply types). */
const liveInit = () => {
  window.__live = {
    one: s => [...document.querySelectorAll(s)].find(e => !e.closest(".g-copy")) || null,
    all: s => [...document.querySelectorAll(s)].filter(e => !e.closest(".g-copy")),
  };
};
async function open(w, flag, hash = "") {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 852 : 800 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(liveInit);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=${flag}&vc=0${hash}`);   // vc=0: this spec measures the question strip's verdict, not the Cluck verdict card (on by default since #923), so the card stays off and settled() never waits on its animations
  await page.evaluate(() => document.fonts && document.fonts.ready);
  return page;
}

async function judge(w, flag, right, tries = 1) {
  const page = await open(w, flag, "#PHYS_FP2");
  await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
  await page.evaluate(() => { window.__ib4RestBg = getComputedStyle(document.querySelector("#ff")).backgroundColor; });
  const typeAnswer = async v => { await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill(v); await f.press("Enter"); };
  if (right) { await typeAnswer("1.38"); await page.waitForSelector("#q .ff.ok .vk", { timeout: 8000 }); }   // KEY-ONE: ui-v7 builds no reveal pill (.rbox)
  else {
    await typeAnswer("1.636");
    await page.waitForSelector("#q .ff.bad .vk, #q .ff.rbox.cue .vk", { state: "attached", timeout: 8000 });
    for (let i = 1; i < tries; i++) { await page.waitForFunction(k => (window.__drill?.state?.tries?.length ?? 0) >= k, i, { timeout: 8000 }); await typeAnswer(["0.650", "2.2", "3.3"][i - 1]); }
  }
  if (flag === "v7") await page.waitForFunction(() => { const b = document.querySelector("#cluckBtn"); return !!b && !b.hasAttribute("aria-disabled"); }, null, { timeout: 8000 });
  else await page.waitForSelector("#q .vdrawer .wchip", { state: "attached", timeout: 8000 });
  await settled(page);   // the verdict card is at rest (animations + transitions ended) before the geometry reads
  if (flag === "v7") {   // SHIPPED KEY: wait for the 600ms hold + 200ms exit (timer throttling makes a fixed sleep flaky)
    await page.waitForFunction(() => { const n = document.querySelector("#q .nx"); return !n || (!n.classList.contains("k-ok") && !n.classList.contains("k-bad")); }, null, { timeout: 4000 }).catch(() => {});
    /* the hold only starts the exit: wait on the exit's end state, the one path back to the arrow (computed d; the attribute on engines without CSS d) */
    await page.waitForFunction(() => {
      const n = document.querySelector("#q .nx"); if (!n) return true;
      const p = n.querySelector("svg.ib1-go path"); if (!p) return true;
      return /M\s*5\s+12/.test(String(getComputedStyle(p).d || p.getAttribute("d") || ""));
    }, null, { timeout: 4000 }).catch(() => {});
    await settled(page, "#q .nx");   // its 200 ms exit transitions (d, face, opacity) have ended
  }
  return page;
}
/* the geometry: the row (.ff) + Next (.nx) = the pill, the slot (.vk), the (never shown) tray, the verdict line */
const geo = page => page.evaluate(() => {
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(1), r: +r.right.toFixed(1), t: +r.top.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
  const B = e => e && ["Top", "Right", "Bottom", "Left"].map(x => getComputedStyle(e)["border" + x + "Width"]).join(" ");
  const d = document.querySelector("#q .vdrawer, #q .vk[role=button], #q .vkb, #wish .wchip"), ff = document.querySelector("#q .ff.ok, #q .ff.bad, #q #ff"), nx = document.querySelector("#q .nx"), q = document.querySelector("#q"), vk = ff.querySelector(".vk");
  const lines = [...document.querySelectorAll("#q .ansl")].map(l => ({ inDrawer: !!l.closest(".vdrawer"), shown: l.getBoundingClientRect().width > 2 && l.getBoundingClientRect().height > 2, text: l.textContent.replace(/\s+/g, " ").trim() }));
  const cs = getComputedStyle(ff);
  return { d: R(d), dShown: !!d && d.getClientRects().length > 0, ff: R(ff), nx: R(nx), nf: R(nx && nx.querySelector(".nf")), q: R(q), vk: R(vk), lines, bg: cs.backgroundColor, restBg: window.__ib4RestBg, radius: cs.borderRadius, ffBw: B(ff), nxBw: B(nx), nfBw: nx && B(nx.querySelector(".nf")),
    nfBg: nx && getComputedStyle(nx.querySelector(".nf")).backgroundColor, nxKv: nx && nx.dataset.kv, nxCls: nx && nx.className, nxOp: nx && +getComputedStyle(nx).opacity,
    nxBg: nx && getComputedStyle(nx).backgroundColor, nxColor: nx && getComputedStyle(nx).color, nxD: nx && (getComputedStyle(nx.querySelector("svg.ib1-go path")).d || ""),
    nxStroke: nx && getComputedStyle(nx.querySelector("svg.ib1-go path")).stroke, nxFill: nx && getComputedStyle(nx.querySelector("svg.ib1-go path")).fill, nxBorder: nx && ["Top", "Right", "Bottom", "Left"].map(s => getComputedStyle(nx)["border" + s + "Color"]).join(" | "), vkBg: vk && getComputedStyle(vk).backgroundColor, vkLabel: vk && vk.getAttribute("aria-label"), vkDuck: !!(vk && vk.querySelector(".vk-duck")), vw: innerWidth, sw: document.documentElement.scrollWidth };
});
const mkPhone = async (init, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", ...opts });
  await ctx.addInitScript(liveInit); await ctx.addInitScript(init); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  return { ctx, page };
};
const tapCluck = async page => (await page.evaluate(() => { const b = document.getElementById("cluckBtn"); return !!b && b.getClientRects().length > 0; })) ? page.click("#cluckBtn") : page.evaluate(() => window.stemCluckAsk.enter());
const W = [360, 390, 768, 1366];
const ZOf = w => w >= 1080 ? Math.min(1.1, 1 + (w - 1080) / 8400) : 1;   // ZOOM-C: root font / 16 at a viewport width (keys, tiles, bars are rem, Tony Nov 28)
const near = (a, b, m) => assert.ok(Math.abs(a - b) <= 1, `${m}: ${a} vs ${b}`);
try {
  if (process.env.GEO) for (const w of W) for (const right of [true, false]) { const p = await judge(w, "v7", right); console.log(w, right ? "right" : "wrong", JSON.stringify(await geo(p))); await p.context().close(); }
  for (const w of W) for (const right of [true, false]) await step(`${w}: flag on: ${right ? "right" : "wrong"} = no tray, the slot is the Cluck button${right ? ", Next = the key beside the box" : ""}`, async () => {
    const page = await judge(w, "v7", right);
    try {
      const g = await geo(page);
      assert.ok(!g.d, "no tray, no chip, no slot button exists under the row: " + JSON.stringify(g.d));
      if (right) {
        assert.equal(g.lines.length, 1, JSON.stringify(g.lines)); assert.ok(!g.lines[0].inDrawer && !g.lines[0].shown && /That's it! The answer is 1\.38/.test(g.lines[0].text), "the verdict line stays in the DOM (live region), visually hidden: " + JSON.stringify(g.lines));
        // KEY-ONE (was: one pill, row + Next touch, verdict fill, green Next): the box keeps its resting ground and full squircle; Next is the 60px key 12px right of it, in the green verdict tint
        near(g.nx.w, 60 * ZOf(w), "Next is the 60px key (3.75rem)"); near(g.nx.h, 60 * ZOf(w), "Next is the 60px key (3.75rem)"); near(g.nx.t, g.ff.t, "same top"); near(g.nx.b, g.ff.b, "same bottom");
        assert.ok(g.nx.l - g.ff.r >= 11 && g.nx.l - g.ff.r <= 13.5, `Next sits one key gap right of the box: ${g.nx.l - g.ff.r}`); assert.ok(g.nx.r <= g.q.r + 1, "the key ends inside the group");
        near(g.ff.l, g.q.l, "the box starts at the row's left edge");
        assert.equal(g.nxBw, "0px 0px 0px 0px"); assert.equal(g.nfBw, "0px 0px 0px 0px", "no plate edge in the key");
        assert.ok(!/ 0px/.test(g.radius), "the box keeps all four corners (no flat join): " + g.radius);
        assert.equal(g.bg, g.restBg, "right: the box keeps its resting ground (SPEC §7 BACKGROUND now covers the closed box too)"); assert.equal(g.vkBg, "rgba(0, 0, 0, 0)", "the mark is a plain glyph, no slot tile (VERDICT-MARK-INERT, Tony Nov 15)");
        assert.ok(g.nf.w > 0 && g.nfBg === "rgba(0, 0, 0, 0)" && !g.nxKv, "Next has no plate of its own and no verdict tint: " + g.nfBg + " " + g.nxKv);
        assert.equal(g.nxBg, "rgb(40, 51, 82)", "SHIPPED KEY: right exits to the plain --chip Next: " + g.nxBg);
        assert.match(String(g.nxD), /M\s*5\s+12/, "SHIPPED KEY: the arrow is back: " + g.nxD);
      } else {
        assert.equal(g.bg, g.restBg, "wrong: SPEC §7 BACKGROUND (Tony Nov 25 07:38): the box keeps its resting ground"); assert.equal(g.ffBw, "0px 0px 0px 0px");
        near(g.vk.r, g.ff.r - 17.5, "the mark sits 17.5px in from the row end (IB-1 24px grid, SPEC §5)");
      }
      assert.ok(!g.vkDuck && g.vkLabel === null && g.vk.w > 0 && g.vk.h > 0, "the slot is a plain tick / X, no duck, no button label (inert glyph, no 44px target: VERDICT-MARK-INERT, Tony Nov 15): " + JSON.stringify(g.vk));
      assert.ok(g.ff.r <= g.vw - 8, "right gutter kept"); assert.ok(g.nx ? g.nx.r <= g.vw - 8 : true, "right gutter kept"); assert.ok(g.sw <= g.vw, "no sideways scroll");
      if (SHOTS && (w === 390 || (w === 1366 && right))) { await page.locator("#q").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, `vcard-${right ? "right" : "wrong"}-${w}.png`) }); }
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const right of [true, false]) await step(`1366: flag on: ${right ? "right" : "wrong"}: the one Ask Cluck button on the card opens Cluck`, async () => {
    const page = await judge(1366, "v7", right);
    try {
      const h = await page.evaluate(() => { const b = document.getElementById("cluckBtn"); return { side: document.documentElement.classList.contains("side"), display: b && getComputedStyle(b).display, offset: !!(b && b.offsetParent) }; });
      assert.ok(h.side && h.display === "none" && !h.offset, "1366 (html.ui-v7.side): Ask Cluck is not displayed: " + JSON.stringify(h));
      await page.evaluate(() => window.stemCluckAsk.enter());   // L2: the hidden #cluckBtn's press action; Cluck's column is already there
      await page.waitForFunction(() => { const c = document.querySelector("#cluck"); return c && !c.hidden && c.getClientRects().length > 0; }, null, { timeout: 8000 });
    } finally { await page.context().close(); }
  });
  await step("390: flag on: out of tries = 'Not it. The answer is ...' kept hidden for screen readers, resting ground + live-look Next (no reveal pill), no tray", async () => {
    const page = await open(390, "v7", "#PHYS_FP2");
    let ref;
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await page.evaluate(() => { window.__ib4RestBg = getComputedStyle(document.querySelector("#ff")).backgroundColor; });
      for (let i = 0; i < 5&& !await page.evaluate(() => !!document.querySelector("#q .ansl")); i++) {
        await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); const n0 = await page.evaluate(() => window.__drill.state.tries.length); await f.fill(["1.636", "0.650", "2.2", "3.3", "4.4"][i]); await f.press("Enter"); await page.waitForFunction(k => (window.__drill?.state?.tries?.length ?? 0) > k, n0, { timeout: 8000 });
      }
      await page.waitForSelector("#q .ansl", { state: "attached", timeout: 8000 });
      await page.waitForSelector("#q .nx.k-wait", { timeout: 3000 }).catch(() => {});
      await settled(page);
      const g = await geo(page);
      ref = await judge(390, "v7", true);   // the same item's right-answer Next, at rest
      const r = await geo(ref);
      assert.ok(g.lines.length === 1 && !g.lines[0].shown && /^Not it\. The answer is/.test(g.lines[0].text), JSON.stringify(g.lines));
      assert.notEqual(g.bg, "rgb(62, 20, 30)", "out of tries: no red reveal pill under ui-v7 (KEY-ONE); the box is the plain locked typed box"); assert.ok(!g.nxKv, "Next carries no verdict tint attr");
      assert.equal(g.nxOp, r.nxOp, `out of tries: the lower Next matches the right-answer Next's opacity (${g.nxOp} vs ${r.nxOp})`);
      assert.equal(g.nxColor, r.nxColor, `out of tries: the lower Next matches the right-answer Next's ink (${g.nxColor} vs ${r.nxColor})`);
      assert.equal(g.nxBg, r.nxBg, `out of tries: the lower Next matches the right-answer Next's background (${g.nxBg} vs ${r.nxBg})`);
      assert.equal(g.nxBorder, r.nxBorder, `out of tries: the lower Next matches the right-answer Next's border (${g.nxBorder} vs ${r.nxBorder})`);
      assert.equal(g.nxStroke, r.nxStroke, `out of tries: the lower Next matches the right-answer Next's arrow stroke (${g.nxStroke} vs ${r.nxStroke})`);
      assert.equal(g.nxFill, r.nxFill, `out of tries: the lower Next matches the right-answer Next's arrow fill (${g.nxFill} vs ${r.nxFill})`);
      assert.match(String(g.nxD), /M\s*5\s+12/, "the out-of-tries Next still shows the arrow: " + g.nxD); assert.ok(!g.d);
      if (SHOTS) { await page.locator("#q").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, "vcard-notit-390.png") }); }
    } finally { if (ref) await ref.context().close(); await page.context().close(); }
  });
  await step("flag off: the verdict line stays a loose line under the row, the tray is shown, row and Next stay apart", async () => {
    const page = await open(390, "off", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.38"); await f.press("Enter");
      await page.waitForSelector("#q .vdrawer:not([hidden])", { state: "visible", timeout: 8000 }); await settled(page);
      const g = await geo(page);
      assert.ok(g.lines.length === 1 && !g.lines[0].inDrawer && g.lines[0].shown, JSON.stringify(g.lines));
      assert.ok(g.dShown && g.nx.l - g.ff.r > 4, "the old tray and the gap before Next: " + JSON.stringify({ d: g.d, ff: g.ff, nx: g.nx }));
    } finally { await page.context().close(); }
  });
  await step("390 card on: an earlier wrong try does not fold (no typed/chose divider anywhere), its Cluck text and both verdict cards stay; same after a reload", async () => {
    const { ctx, page } = await mkPhone(() => { try { if (!sessionStorage.getItem("vc-fold-init")) { sessionStorage.setItem("vc-fold-init", "1"); localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } } catch { /* blocked */ } });
    // what the panel shows: no try divider (no .cl-st with a button or with any height/text), the first reply message not hidden, both cards visible
    const look = () => page.evaluate(() => {
      const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"), st = bd?.scrollTop || 0;
      if (bd) bd.scrollTop = 0;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const sts = window.__live.all("#cluck #clTabEP .cl-st").map(e => ({ btn: !!e.querySelector("button"), h: e.getBoundingClientRect().height, txt: (e.innerText || "").trim() }));
      const box = window.__live.one("#cluck #clTabEP > .msg");
      const cards = window.__live.all("#cluck .vc-card").map(c => {
        const rects = c.getClientRects().length > 0, cs = getComputedStyle(c);
        return { state: c.dataset.vcState, visible: rects && cs.visibility !== "hidden" && !c.closest("[hidden]") };
      });
      const hiddenMsgs = window.__live.all("#cluck #clTabEP .msg, #cluck .cl-thread > *").filter(e => e.hidden).length;
      const r1 = window.__live.one("#cluck #clTabEP > .msg"), r2 = window.__live.one("#cluck .cl-thread > .msg.cl-cmp");
      const c1 = window.__live.all("#cluck .vc-card").find(c => c.dataset.vcState === "wrong");
      const c2 = window.__live.all("#cluck .vc-card").find(c => c.dataset.vcState === "right");
      const items = [["reply1", r1], ["card1", c1], ["reply2", r2], ["card2", c2]], have = items.every(([, e]) => e);
      const top = e => +e.getBoundingClientRect().top.toFixed(1);
      const order = have ? {
        dom: [...items].sort((a, b) => a[1].compareDocumentPosition(b[1]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).map(x => x[0]).join(" < "),
        y: [...items].sort((a, b) => top(a[1]) - top(b[1])).map(x => x[0]).join(" < "),
        tops: Object.fromEntries(items.map(([k, e]) => [k, top(e)])),
      } : { dom: "", y: "", tops: null };
      const gap = (a, b) => +((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) / rem).toFixed(3);
      const gaps = have ? { turn1: gap(r1, c1), turn2: gap(r2, c2) } : null;
      const text = window.__live.one("#cluck .cl-bd")?.innerText || "";
      if (bd) bd.scrollTop = st;
      return { sts, firstMsgHidden: !!box?.hidden, hiddenMsgs, cards, text, order, gaps };
    });
    const check = (r, when) => {
      assert.ok(r.sts.every(s => !s.btn && s.h < 1 && !s.txt), `${when}: no typed/chose divider or fold button in the panel: ` + JSON.stringify(r.sts));
      assert.ok(!/\b(typed|chose)\b/i.test(r.text), `${when}: no typed/chose words anywhere in the panel: ` + JSON.stringify(r.text.slice(0, 300)));
      assert.equal(r.firstMsgHidden, false, `${when}: the earlier wrong turn's Cluck text stays (no fold): ` + JSON.stringify(r));
      assert.equal(r.hiddenMsgs, 0, `${when}: nothing in the thread is folded away: ` + JSON.stringify(r));
      assert.ok(r.cards.filter(c => c.visible).length >= 2 && r.cards.some(c => c.visible && c.state === "wrong") && r.cards.some(c => c.visible && c.state === "right"),
        `${when}: both verdict cards stay visible: ` + JSON.stringify(r.cards));
      const want = "reply1 < card1 < reply2 < card2";
      assert.notEqual(r.order.tops, null, `${when}: reply1, reply2, card1 and card2 all exist: ` + JSON.stringify(r.order));
      assert.equal(r.order.dom, want, `${when}: DOM order reply1 < card1 < reply2 < card2 (got ${r.order.dom}; tops ${JSON.stringify(r.order.tops)})`);
      assert.equal(r.order.y, want, `${when}: y order reply1 < card1 < reply2 < card2 (got ${r.order.y}; tops ${JSON.stringify(r.order.tops)})`);
      assert.ok(r.gaps && Math.abs(r.gaps.turn1 - r.gaps.turn2) < 0.01 && Math.abs(r.gaps.turn1 - 2) < 0.01, `${when}: reply->card gaps equal 2rem (${JSON.stringify(r.gaps)})`);
    };
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`);   // no vc=0: this spec really tests the card
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const f = page.locator("#ff :is(input, textarea)").first();
      await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter");
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 });
      await tapCluck(page);   // the sheet is built on first open; the pending card mounts here
      await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="wrong"]'), null, { timeout: 8000 });
      await page.waitForFunction(() => window.stemCluckOpen() && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      await skipRetryWait(page); await f.fill("1.38"); await f.press("Enter");
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 });
      await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="right"]'), null, { timeout: 8000 });
      await page.click("#cluck .cl-x");   // phone close; reopening enters Compare, the later turn after the wrong one (where clHist used to fold it)
      await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
      await tapCluck(page);
      await page.waitForFunction(() => {
        const th = window.__live.one("#cluck .cl-thread");
        return window.stemCluckOpen() && th && /ball also spins/i.test(th.textContent || "") && !document.querySelector("#cluck .wrun");
      }, null, { timeout: 10000 });
      const two = await look(); check(two, "two turns"); console.log("     gaps reply->card rem", JSON.stringify(two.gaps));
      await page.reload();   // restored thread: the saved tries paint again, cards re-added, still no divider
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 10000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 });
      if (!(await page.evaluate(() => window.stemCluckOpen()))) await tapCluck(page);
      await page.waitForFunction(() => window.stemCluckOpen() && window.__live.all('#cluck .vc-card[data-vc-state]').length >= 2 && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      check(await look(), "after a reload");
      await page.goto(`${BASE}/?ui=v7&vc=0#PHYS_FP2`);
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 10000 });
      if (!(await page.evaluate(() => window.stemCluckOpen()))) await tapCluck(page);
      await page.waitForFunction(() => {
        const st = window.__live.all("#cluck #clTabEP .cl-st");
        return window.stemCluckOpen() && st.some(e => e.getBoundingClientRect().height > 1 && /typed|chose/i.test(e.innerText || "")) && !document.querySelector("#cluck .wrun");
      }, null, { timeout: 10000 });
      const off = await page.evaluate(() => window.__live.all("#cluck #clTabEP .cl-st").map(e => ({ h: +e.getBoundingClientRect().height.toFixed(1), txt: (e.innerText || "").trim(), btn: !!e.querySelector("button") })));
      console.log("     vc=0 .cl-st", JSON.stringify(off));
      assert.ok(off.some(s => s.h > 1 && /typed|chose/i.test(s.txt)), "with ?vc=0 Cluck's .cl-st divider is shown: " + JSON.stringify(off));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: reply->card and card->card gaps are equal 2rem (1cbc94c3 CSS had 0rem)", async () => {
    const { ctx, page } = await mkPhone(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const f = page.locator("#ff :is(input, textarea)").first();
      await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await skipRetryWait(page); await f.fill("0.650"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page);
      await page.waitForFunction(() => window.stemCluckOpen() && window.__live.all('#cluck .vc-card[data-vc-state]').length >= 2 && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      const g = await page.evaluate(() => {
        const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"); bd.scrollTop = 0;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, r1 = window.__live.one("#cluck #clTabEP > .msg"), slots = window.__live.all("#cluck #clTabEP > .vc-slot");
        const gap = (a, b) => +(((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) / rem).toFixed(3));
        return { textToCard: gap(r1, slots[0]?.firstElementChild), cardToCard: gap(slots[0]?.firstElementChild, slots[1]?.firstElementChild), rem, n: slots.length };
      });
      console.log("     gaps rem (reply->card1, card1->card2)", JSON.stringify(g), "(1cbc94c3: 0rem)");
      assert.ok(g.n === 2 && Math.abs(g.textToCard - g.cardToCard) < 0.01 && Math.abs(g.textToCard - 2) < 0.01, "reply->card and card->card gaps are equal 2rem: " + JSON.stringify(g));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("390 pin: a graded try's verdict card leaves the pinned chat question still and its end scrolls above the ask bar", async () => {
    const LONG = "The ball also spins. " + "It rolls down the ramp with friction turning its spin, trading height for speed and rotation. ".repeat(5) + "End mark.";
    const chat = () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return { len: t.length, end: /End mark\.$/.test(t), run: !!document.querySelector("#cluck .wrun, #cluck .wcaret") }; };
    const done = () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return /End mark\.$/.test(t) && !document.querySelector("#cluck .wrun, #cluck .wcaret"); };
    const run = async after => {
      const { ctx, page } = await mkPhone(() => {
        try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ }
        window.__pinReply = ""; const f0 = window.fetch;
        window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(window.__pinReply)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } }));
      }, { reducedMotion: "no-preference" });
      try {
        await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
        const f = page.locator("#ff :is(input, textarea)").first();
        await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
        await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page);
        await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="wrong"]'), null, { timeout: 8000 });
        await page.waitForFunction(() => window.stemCluckOpen() && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
        await skipRetryWait(page);   // the 10s second-try wait is over before the chat send (so the card lands mid-typing)
        await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 });
        await page.evaluate(s => { window.__pinReply = s; }, LONG);
        const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why does the ball spin?"); await ta.press("Enter");
        await page.waitForFunction(() => { const cl = document.getElementById("cluck"), q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1), bar = cl?.querySelector(".cl-bar"); if (!cl?.classList.contains("cl-pin") || !q || !bar) return false; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return Math.abs(q.getBoundingClientRect().top - (bar.getBoundingClientRect().bottom + .4 * rem)) <= .75; }, null, { timeout: 8000 });
        await page.waitForFunction(after ? done : () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return t.length > 20 && !/End mark\.$/.test(t) && !!document.querySelector("#cluck .wrun, #cluck .wcaret"); }, null, { timeout: 15000 });
        const base = await page.evaluate(() => { const q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1); return +q.getBoundingClientRect().top.toFixed(2); }), before = await page.evaluate(chat);
        await page.evaluate(b => {
          const rec = window.__pinMove = { base: b, max: 0, n: 0, rep: 0, miss: 0, el: null };
          const tick = () => {
            if (window.__pinMove !== rec) return;
            const q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1), r = q && q.getBoundingClientRect();
            const vis = !!q && q.isConnected && r.width > 0 && r.height > 0 && getComputedStyle(q).visibility !== "hidden" && !q.closest("[hidden]") && r.bottom > 0 && r.top < innerHeight;
            if (q && rec.el && q !== rec.el) rec.rep++;
            if (q) rec.el = q;
            if (!vis) rec.miss++;
            else { const d = Math.abs(r.top - rec.base); if (d > rec.max) rec.max = d; }
            rec.n++;
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, base);
        await f.fill("1.38"); await f.press("Enter");
        await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2 && !!window.__live.one('#cluck .vc-card[data-vc-state="right"]'), null, { timeout: 8000 });
        const atMount = await page.evaluate(chat);
        await page.waitForFunction(done, null, { timeout: 15000 }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const moved = await page.evaluate(() => { const rec = window.__pinMove, q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1); window.__pinMove = null; return { max: +rec.max.toFixed(3), n: rec.n, rep: rec.rep, miss: rec.miss, qNow: q ? +q.getBoundingClientRect().top.toFixed(1) : null }; });
        const reach = await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd"), card = window.__live.all("#cluck .vc-card").filter(c => c.dataset.vcState === "right").at(-1), ask = document.querySelector("#cluck .cl-ft .ask"); bd.scrollTop = bd.scrollHeight; return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => { const cr = card.getBoundingClientRect(), ar = ask.getBoundingClientRect(), br = bd.getBoundingClientRect(); resolve({ cardBottom: +cr.bottom.toFixed(2), askTop: +ar.top.toFixed(2), visible: cr.top < br.bottom && cr.bottom > br.top }); }))); });
        console.log(`     pin after=${after ? "reply ended" : "typing"} before=${JSON.stringify(before)} atMount=${JSON.stringify(atMount)} move=${moved.max}px/${moved.n}f replaced=${moved.rep} missing=${moved.miss} (base ${base}, qNow ${moved.qNow}); card bottom ${reach.cardBottom} ask top ${reach.askTop} visible ${reach.visible}`);
        assert.ok(atMount.end === after, `card mounted ${after ? "after the reply ended" : "while the reply was still typing"}: ${JSON.stringify(atMount)}`);
        assert.equal(moved.miss, 0, `question was not visible on ${moved.miss}/${moved.n} frames (${after ? "after reply" : "while typing"})`);
        assert.ok(moved.max <= 1, `pinned question moved ${moved.max}px when the card mounted (${after ? "after reply" : "while typing"}); limit 1px (base ${base})`);
        assert.ok(reach.visible && reach.cardBottom <= reach.askTop + .5, "verdict card end not reachable above the ask bar: " + JSON.stringify(reach));
      } finally { await ctx.close(); }
    };
    await run(false); await run(true);
  });
} finally {
  await browser.close(); srv.kill(); stub.close();
}
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log("all ok");
