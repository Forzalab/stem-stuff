// Cluck's scroll-down hint (Tony, Oct 19, variant A; app.js clMore, app.css .cl-more): a long reply = .cl-bd.below, a fade over the ask
// field's top edge and a chevron disc in it. The disc never covers a line you can read (the mock's sat on "r = 249 m"): every text line's
// visible part (above the fade's solid part) misses the disc. A tap goes to the end on a phone, ~80% down on desktop; at the bottom it goes; a short reply never shows it.
// Jev hears cluck_more shown (once) / tap / bottom, and telemetry.js never sends it. 390x844 + 1280x800; own serve.py + a stub OpenRouter.
//   node tests/cluck-more.pw.mjs <port> [shots dir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state, not on time
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8877", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "cmore-")), banks = join(tmp, "banks"), SHOTS = process.argv[3] || tmp;
mkdirSync(banks); mkdirSync(SHOTS, { recursive: true });
const txt = md => [{ type: "text", md }];
const PROBS = [1, 2].map(n => ({ code: `CALC1_CMR${n}`, title: `More ${n}`, type: "mc", shuffle: false, body: txt(`A car rounds a flat curve at 45 m/s (${n}). Pick one.`), correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), saccharine: { title: `More ${n}`, key: "Tick: a", slip: { b: "Two is not one." } } }));
writeFileSync(join(banks, "BANK_CMORE.json"), JSON.stringify({ v: 20261022, problems: PROBS }));
/* a stub OpenRouter: a LONG reply (prose + display math, the mock's) or a short one, in pieces 60 ms apart */
const LONG = ["Friction is the only thing turning the car, so it has to supply the whole centripetal force:\n\n$$\\mu_s m g = \\frac{m v^2}{r}$$\n\n",
  "The mass cancels on both sides, so you never needed it. Solve for $r$, the smallest radius that still holds the car:\n\n$$r = \\frac{v^2}{\\mu_s g}$$\n\n",
  "Then:\n\n$$r = \\frac{45^2}{9.80 \\cdot 0.830}$$\n\n$$r = 249\\ \\text{m}$$\n\n",
  "Any tighter than 249 m and the tyres slide out. A wetter road (smaller $\\mu_s$) needs an even bigger curve.\n\n",
  "Check the units: $\\frac{(\\text{m/s})^2}{\\text{m/s}^2} = \\text{m}$, a length, as a radius should be.\n\n$$\\frac{\\text{m}^2/\\text{s}^2}{\\text{m}/\\text{s}^2} = \\text{m}$$\n\n",
  "Now picture the same car at half the speed. The radius goes with $v^2$, so it shrinks by four:\n\n$$r' = \\frac{(22.5)^2}{9.80 \\cdot 0.830} \\approx 62\\ \\text{m}$$\n\n",
  "That is why slow corners can be tight and fast ones have to be wide. Picking two? That one forgot the square on $v$.\n\n",
  "Tick: a. Egg-cellent."];
const SHORT = ["POOF! A wish is a wish.\n", "Tick: a. Egg-cellent."];
/* Tony's PHYS_SGU reply (Nov 3 16:16): a strict GFM pipe table, a blank line between its rows, split mid-table across the stream */
const TABLE = ["Here is the push and the pull side by side:\n\n| factor | what changed | effect on $P$ |\n\n|---|-", "--|---|\n\n| **V** | down to $\\frac13$ | up |\n\n| **T** | down to $\\frac12$",
  " | down |\n\nPut both into one ratio:\n\n", "Tick: a. Egg-cellent."];
const TABLE4 = ["Your slip and the fix:\n\n| step | you did | the fix |\n|---|---|---|\n| arm of W | $L$ | half of $L$ |\n| KE terms | $\\frac12Mv^2$ | $\\frac{7}{10}Mv^2$ |\n\nSo:\n\n", "Tick: a. Egg-cellent."];
const TABLE3 = "Pulls:\n\n| factor | what changed | effect on $P$ |\n|---|---|---|\n| **V** | down to $\\frac13$ | up |\n| **T** | down to $\\frac12$ | down |\n\nSo:\n\nTick: a. Egg-cellent.";
const TABLE2 = ["Units:\n\n| unit | symbol | meaning |\n|---|---|---|\n", "| newton | $N$ | force |\n| joule | $J$ | energy |\n\nSo:\n\n", "Tick: a. Egg-cellent."];
let parts = LONG;
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  let jb = null; try { jb = JSON.parse(body); } catch { /* empty/non-JSON (e.g. GET /auth/key from serve.py's /health): not a chat call */ }
  if (req.url.includes("/auth/key")) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ data: { limit: 100, usage: 0, limit_remaining: 100, is_free_tier: false } })); return; }
  if (!jb?.stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const mine = parts; let i = 0;
  const t = setInterval(() => {
    if (i < mine.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: mine[i++] } }] })}\n\n`);
    else { res.end("data: [DONE]\n\n"); clearInterval(t); }
  }, 60);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
const VPS = [["390", { width: 390, height: 844 }], ["1280", { width: 1280, height: 800 }]];

/* a wrong pick streams Cluck's reply (prefetch); the idle duck's tap opens the sheet on it; the typing is skipped */
async function cluck(vp, watch = false, old = false, vc = true, tap = true) {
  const phone = vp.width < 500;
  const look = old ? { ui: "off" } : {};
  const ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block", ...look });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.net = [];
  page.on("pageerror", e => page.errs.push(String(e)));
  page.on("request", r => { if (/cluck_more/.test(r.postData() || "")) page.net.push(r.url()); });
  await page.goto(BASE + (vc ? "" : "?vc=0") + "#BANK_CMORE");
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await page.evaluate(() => {                                           // Jev's ear: every cluck_more act, and whether .below ever showed
    window.__more = []; const o = window.stemT; window.stemT = (n, p) => { if (n === "cluck_more") window.__more.push(p.act); return o && o(n, p); };
  });
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click('.opt[data-id="b"]');
  if (old) await page.click('.ch[data-id="b"] .send');                  // the old look sends by the row arrow
  else {
    await page.waitForFunction(() => { const b = document.querySelector("#mcGo"); return !!b && !b.hidden && !b.disabled && b.getClientRects().length > 0; }, null, { timeout: 5000 });
    await page.click("#mcGo");
  }
  await page.waitForFunction(n => window.__drill.state.tries.length > n, n, { timeout: 5000 });
  if (watch) await page.evaluate(() => {                                // a table still arriving must never flash raw bars: the sheet opens mid-stream and every DOM change is checked while it types
    window.__bars = []; window.__typing = 0;
    const look = () => { const w = document.querySelector("#clTabEP .wtext"); if (!w) return; if (w.classList.contains("wrun")) window.__typing++; const k = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); for (let t; (t = k.nextNode());) if (t.textContent.includes("|") && !t.parentElement.closest(".katex")) window.__bars.push(t.textContent); };
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  else await page.waitForFunction(() => /Egg-cellent/.test(localStorage.getItem("stem-cluck") || ""), null, { timeout: 10000, polling: 100 });
  await page.evaluate(() => window.stemIdleTap());
  await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 4000 });
  await page.evaluate(() => {
    window.__below = false; const bd = document.querySelector("#cluck .cl-bd");
    new MutationObserver(() => { if (bd.classList.contains("below")) window.__below = true; }).observe(bd, { attributes: true, attributeFilter: ["class"] });
    if (bd.classList.contains("below")) window.__below = true;
  });
  if (!watch && tap) await page.click("#cluck .wtext").catch(() => {});             // a tap skips the typing
  await page.waitForFunction(() => /Egg-cellent/.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wcaret"), null, { timeout: watch ? 15000 : 6000 });
  await page.waitForTimeout(400);                                       // keep: the hint's 180 ms fade
  return page;
}
/* the hint's geometry: the disc (.cl-more's 28px ::before), where the body's mask fade starts (4rem above its bottom), and every text line's
   visible part: inside the body's box and above that line (below it the text fades out). Lines = text-node line boxes + KaTeX */
const geo = page => page.evaluate(() => {
  const bd = document.querySelector("#cluck .cl-bd"), ft = document.querySelector("#cluck .cl-ft"), b = document.querySelector("#cluck .cl-more");
  const v7 = innerWidth < 500 && document.documentElement.classList.contains("ui-v7");
  const br = b.getBoundingClientRect();
  const disc = v7 ? { left: br.left, right: br.right, top: br.top + 4, bottom: br.bottom - 4 } : { left: br.left + 8, right: br.right - 8, top: br.top + 8, bottom: br.bottom - 8 };
  // the fade is a mask on the body (Tony Nov 12, #525): text is fully clear only above its ramp; --fb eases 0 <-> 4rem (v7: --fb from ask-glass.css)
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), csb = getComputedStyle(bd), fbv = parseFloat(csb.getPropertyValue("--fb")) || 0, box = bd.getBoundingClientRect();
  const solid = v7 ? box.bottom - fbv : box.bottom - 4 * rem;
  const padB = parseFloat(csb.paddingBottom) || 0, readingBottom = box.bottom - padB;
  const lines = [], walk = document.createTreeWalker(bd, NodeFilter.SHOW_TEXT);
  for (let t; (t = walk.nextNode());) {
    if (!t.textContent.trim() || !t.parentElement.checkVisibility()) continue;
    const r = document.createRange(); r.selectNodeContents(t);
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) lines.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom, t: t.textContent.slice(0, 24) });
  }
  const seen = lines.map(l => ({ ...l, top: Math.max(l.top, box.top), bottom: Math.min(l.bottom, box.bottom, solid) })).filter(l => l.bottom - l.top > 0.5);
  const hits = seen.filter(l => Math.min(l.right, disc.right) - Math.max(l.left, disc.left) > 0.5 && Math.min(l.bottom, disc.bottom) - Math.max(l.top, disc.top) > 0.5);
  const ask = document.querySelector("#cluck .ask").getBoundingClientRect();
  let lastBottom = -Infinity;
  const consider = e => { if (!e || e.hidden) return; const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.bottom > lastBottom) lastBottom = r.bottom; };
  const scan = p => { for (const c of p.children) { if (c.id === "clTabEP" || c.classList.contains("cl-thread")) scan(c); else if (!c.classList.contains("cl-pin-rs")) consider(c); } };
  scan(bd);
  const wtx = document.querySelector("#cluck .cl-thread .wtext") || document.querySelector("#cluck .wtext"), lh = parseFloat(wtx ? getComputedStyle(wtx).lineHeight : "") || 24;
  const hidden = Math.max(0, lastBottom - readingBottom), wantN = Math.max(1, Math.round(hidden / lh));
  return { v7, below: bd.classList.contains("below"), op: +getComputedStyle(b).opacity, fade: fbv >= 4 * rem - 1 ? 1 : fbv <= 0 ? 0 : fbv / (4 * rem), vis: b.checkVisibility({ visibilityProperty: true }),
    disc, solid, ask: ask.top, n: seen.length, hits: hits.map(h => h.t), top: bd.scrollTop, h: bd.clientHeight, max: bd.scrollHeight - bd.clientHeight,
    moreText: b.querySelector(".cl-more-n")?.textContent || "", moreH: br.height, hidden, lh, want: Math.max(1, Math.round(hidden / lh)) + (Math.max(1, Math.round(hidden / lh)) > 1 ? " lines" : " line"), lastBottom };
});

for (const [tag, vp] of VPS) {
  await step(`${tag}: a long reply shows the hint; the disc covers no readable line; a tap goes to the end (phone) or ~80% down (desktop); at the bottom it goes; Jev hears it, the network does not`, async () => {
    parts = LONG;
    // 1280 = OLD LOOK until TQ-9C92BE is cured: red on v7 (hint disc over a line, 390 is green); its cure PR puts this back on v7
    const page = await cluck(vp, false, vp.width > 700);
    let g = await geo(page);
    assert.ok(g.max > g.h * 0.5, "the reply is long: " + JSON.stringify(g));
    assert.ok(g.below && g.op === 1 && g.vis && (g.v7 || g.fade === 1), "the hint shows: " + JSON.stringify(g));
    assert.ok(g.n > 5, "text lines are on screen: " + g.n);
    assert.ok(g.disc.top >= g.solid - 0.5, `the ${g.v7 ? "pill" : "disc"} sits in the fade's solid part (${g.v7 ? "pill" : "disc"} top ${g.disc.top}, solid from ${g.solid})`);
    assert.ok(g.disc.bottom <= g.ask, "the pill/disc sits above the ask field");
    assert.ok(g.ask - g.disc.bottom >= 10, `the pill/disc is gapped from the ask bar (gap ${Math.round(g.ask - g.disc.bottom)}px, TQ-7A2DFC)`);
    assert.deepEqual(g.hits, [], "no readable text line under the pill/disc");
    if (g.v7) { assert.ok(g.moreH >= 44, `pill touch height ${g.moreH}px (want >= 44)`); assert.equal(g.moreText, g.want, `pill count "${g.moreText}" (hidden ${g.hidden}px / ${g.lh}px -> "${g.want}")`); }
    else { assert.equal(g.moreText, "", "desktop disc has no count text"); }
    await page.screenshot({ path: join(SHOTS, `built-more-${tag}.png`) });
    const t0 = g.top;
    await page.click("#cluck .cl-more");
    if (g.v7) {
      await page.waitForFunction(() => { const bd = document.querySelector("#cluck .cl-bd"); return bd.scrollTop >= bd.scrollHeight - bd.clientHeight - 1; }, null, { timeout: 5000 });
      g = await geo(page);
      assert.ok(g.top >= g.max - 1, `v7 pill tap goes to the real end (${t0} -> ${g.top}, max ${g.max})`);
      assert.ok(g.hidden <= 8 && g.lastBottom <= g.ask, `v7 pill end: last line above fade/ask bar (hidden ${g.hidden}px, last ${g.lastBottom}, ask ${g.ask})`);
      await page.waitForFunction(() => { const bd = document.querySelector("#cluck .cl-bd"), b = document.querySelector("#cluck .cl-more"); return !bd.classList.contains("below") && +getComputedStyle(b).opacity === 0; }, null, { timeout: 5000 });
      g = await geo(page);
      assert.ok(!g.below && g.op === 0 && !g.vis, "v7 at the bottom the pill is gone: " + JSON.stringify(g));
    } else {
      const want = t0 + Math.min(g.max - t0, g.h * 0.8) - 4;              // the smooth scroll's end
      await page.waitForFunction(w => document.querySelector("#cluck .cl-bd").scrollTop >= w, want, { timeout: 5000 });
      g = await geo(page);
      assert.ok(g.top - t0 >= Math.min(g.max - t0, g.h * 0.8) - 4, `a tap scrolls ~80% of the body (${t0} -> ${g.top}, height ${g.h}, max ${g.max})`);
      if (g.below) assert.deepEqual(g.hits, [], "after the tap: still no readable line under the disc");
      await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd"); bd.scrollTop = bd.scrollHeight; });
      await page.waitForFunction(() => { const bd = document.querySelector("#cluck .cl-bd"), b = document.querySelector("#cluck .cl-more"); return !bd.classList.contains("below") && +getComputedStyle(b).opacity === 0; }, null, { timeout: 5000 });
      g = await geo(page);
      assert.ok(!g.below && g.op === 0 && g.fade === 0 && !g.vis, "at the bottom the hint is gone: " + JSON.stringify(g));
    }
    await page.screenshot({ path: join(SHOTS, `built-bottom-${tag}.png`) });
    await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd"); bd.scrollTop = 0; });   // back up, down again: shown/bottom once per reply
    await page.waitForFunction(() => document.querySelector("#cluck .cl-bd").classList.contains("below"), null, { timeout: 5000 });
    assert.equal((await geo(page)).below, true, "scrolled back up: it shows again");
    await page.evaluate(() => { const bd = document.querySelector("#cluck .cl-bd"); bd.scrollTop = bd.scrollHeight; });
    await page.waitForFunction(() => (window.__more || []).includes("bottom"), null, { timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => window.__more), ["shown", "tap", "bottom"], "Jev: shown once, the tap, the bottom once");
    assert.deepEqual(page.net, [], "cluck_more never leaves the device");
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  const phone = vp.width < 500;                                          // phone: two cases, with and without the verdict card (TQ-F51854)
  await step(`${tag}: a short reply never shows the hint${phone ? " (no card)" : ""}`, async () => {
    parts = SHORT;
    const page = await cluck(vp, false, false, !phone);
    await settled(page, "#cluck");
    const g = await geo(page);
    assert.ok(g.max <= 8, "the reply fits: " + JSON.stringify(g));
    assert.equal(await page.evaluate(() => window.__below), false, ".below never set (not even for a frame)");
    assert.ok(!g.below && g.op === 0 && !g.vis, "no hint");
    assert.deepEqual(await page.evaluate(() => window.__more), [], "Jev hears nothing");
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  /* time order (Tony, TQ-A1B0C1): the card stands first, its reply under it. tap = false: Playwright's click on the reply would scroll the list to it */
  if (phone) await step(`${tag}: card on: the card is whole above the pill, and one tap on the pill brings the whole short reply above the ask bar`, async () => {
    parts = SHORT;
    const page = await cluck(vp, false, false, true, false);
    await settled(page, "#cluck");
    const at = () => page.evaluate(() => {
      const bd = document.querySelector("#cluck .cl-bd"), r = document.createRange(); r.selectNodeContents(bd.querySelector("#clTabEP > .msg .wtext"));
      const c = bd.querySelector("#clTabEP > .vc-slot")?.getBoundingClientRect(), q = [...r.getClientRects()];
      return { replyTop: Math.min(...q.map(q => q.top)), replyEnd: Math.max(...q.map(q => q.bottom)), cardTop: c?.top, cardBottom: c?.bottom, headEnd: document.querySelector("#cluck .cl-bar").getBoundingClientRect().bottom };
    });
    let g = await geo(page), y = await at();
    assert.ok(y.cardTop >= y.headEnd - .5 && y.cardBottom <= Math.min(g.solid, g.disc.top) + .5, `the whole card is under the header, above the fade and the pill: ` + JSON.stringify({ ...y, solid: g.solid, pill: g.disc.top }));
    assert.ok(y.replyEnd > g.ask && g.below && g.op === 1 && g.vis, "the reply is below, so the hint shows: " + JSON.stringify({ ...y, ask: g.ask, below: g.below }));
    await page.click("#cluck .cl-more");
    await page.waitForFunction(() => !document.querySelector("#cluck .cl-bd").classList.contains("below"), null, { timeout: 5000 });
    await settled(page, "#cluck");
    g = await geo(page); y = await at();
    assert.ok(y.replyTop >= y.headEnd - .5 && y.replyEnd <= Math.min(g.solid, g.ask) + .5, "the whole reply is above the fade and the ask bar: " + JSON.stringify({ ...y, solid: g.solid, ask: g.ask }));
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  await step(`${tag}: a table that is still typing out shows no raw bars at any moment, and ends as one table`, async () => {
    parts = TABLE3.match(/[^]{1,9}/g);                                  // 9-character pieces: the header, the separator and every row arrive cut
    const page = await cluck(vp, true);
    const r = await page.evaluate(() => ({ bars: window.__bars, tables: document.querySelectorAll("#clTabEP .wtext .wtbl table").length }));
    assert.ok(await page.evaluate(() => window.__typing) > 0, "the watcher saw the typing");
    assert.deepEqual(r.bars, [], "no raw pipe text, ever, while it typed");
    assert.equal(r.tables, 1, "where: " + await page.evaluate(() => [...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) .wtbl")].map(t => { const p = []; for (let e = t; e && e.id !== "cluck"; e = e.parentElement) p.push(e.tagName + "." + e.className + (e.hidden ? "[hidden]" : "")); return p.join("<"); }).join(" || ")));
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
  for (const [kind, reply, sel] of [["a cause -> up/down pipe table renders as a styled .wtbl table (the Tug is gone)", TABLE, "tbl"], ["a step | you did | the fix pipe table renders as a styled .wtbl table (the Flip cards are gone)", TABLE4, "tbl"], ["any other strict pipe table renders as a styled .wtbl table", TABLE2, "tbl"]]) await step(`${tag}: ${kind} (no raw bars, KaTeX in the cells, no sideways scroll)`, async () => {
    parts = reply;
    const page = await cluck(vp);
    const r = await page.evaluate(() => {
      const w = document.querySelector("#clTabEP .wtext"), bars = [], walk = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
      for (let t; (t = walk.nextNode());) if (t.textContent.includes("|") && !t.parentElement.closest(".katex")) bars.push(t.textContent);
      return { tables: w.querySelectorAll(".wtbl table").length, all: w.querySelectorAll("table").length, ths: w.querySelectorAll(".wtbl thead th").length,
        rows: w.querySelectorAll(".wtbl tbody tr").length, katex: w.querySelectorAll(".wtbl td .katex").length, bars, sw: w.scrollWidth, cw: w.clientWidth,
        after: /Put both into one ratio|So:/.test(w.textContent) };
    });
    assert.deepEqual([r.tables, r.all, r.ths, r.rows], [1, 1, 3, 2], "one styled table, 3 headers, 2 body rows: " + JSON.stringify(r));
    assert.ok(r.katex >= 2, "the cells go through KaTeX: " + r.katex);
    assert.deepEqual(r.bars, [], "no raw pipe text");
    assert.ok(r.after, "the line after the table still shows");
    assert.ok(r.sw <= r.cw + 1, `the reply does not scroll sideways (${r.sw} > ${r.cw})`);
    assert.deepEqual(page.errs, [], "no page errors");
    await page.screenshot({ path: join(SHOTS, `built-${sel}-${tag}.png`) });
    await page.context().close();
  });
}

/* TQ-C304BD (Tony's two films, Dec 31): the pill, the fades and the first line are right in EVERY frame, not only at rest. A kept chat (one question, a reply of 13 lines) is opened,
   dragged and scrolled with real touches; after each frame's paint the page measures by itself, from the text's own rects, what is hidden under the reading box, and compares. */
const KEPT = "Quack quack, hi friend, Cluck is so happy you asked!\n\nYou can read two things from the graph: the **amplitude** (how far from the middle) and the **period** (time for one full cycle). Which one helps you find the **angular frequency**, $\\omega$?\n\nThen look for the *maximum acceleration* formula for simple harmonic motion, the one with $A$ and $\\omega$. Your turn, quack!";
async function kept(vp, reply) {
  const phone = vp.width < 500, ctx = await browser.newContext({ viewport: vp, hasTouch: phone, isMobile: phone, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(([code, reply]) => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-welcome-done-" + code, "1"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    localStorage.setItem("stem-cluck-thread", JSON.stringify({ [code]: { chat: [{ role: "user", content: "How do I get maximum acceleration from the graph?", n: 0 }, { role: "assistant", content: reply, n: 0 }], spent: 0, free: 1, out: false, t: Date.now() } })); } catch { /* */ } }, [PROBS[0].code, reply]);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "#BANK_CMORE");
  await page.waitForFunction(() => !document.getElementById("splash") && window.stemBank?.code && !document.getElementById("freeze").hidden && (innerWidth > 500 || document.querySelector("#cluckBtn")?.getClientRects().length), null, { timeout: 10000 });
  await page.evaluate(() => {
    const F = window.__frames = []; let ro = null;
    window.__move = "";
    const see = () => {                                                      // after the layout of a frame and after the page's own observers: what is read is what is painted
      const el = document.getElementById("cluck"), ask = el?.querySelector(".cl-ft .ask"); if (!ask || !el.getClientRects().length) return;
      const bd = el.querySelector(".cl-bd:not(.ag-clone)"), ft = el.querySelector(".cl-ft"), pill = ft.querySelector(".cl-more"), bar = el.querySelector(".cl-bar"), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), phone = innerWidth < 500;
      const cs = getComputedStyle(bd), pc = getComputedStyle(pill), a = ask.getBoundingClientRect(), p = pill.getBoundingClientRect(), edge = ft.getBoundingClientRect().bottom + .75 * rem - parseFloat(cs.paddingBottom), head = (phone ? bar.getBoundingClientRect().bottom : bd.getBoundingClientRect().top);
      let first = 1e9, last = -1e9, under = 0; const w = document.createTreeWalker(bd, NodeFilter.SHOW_TEXT), g = document.createRange();
      for (let n; (n = w.nextNode());) { if (!n.data.trim() || n.parentElement.closest(".sr-only, .katex-mathml, [hidden]")) continue; g.selectNodeContents(n); for (const r of g.getClientRects()) if (r.width > 1) { first = Math.min(first, r.top); last = Math.max(last, r.bottom); if (r.bottom > edge + 6 && r.top < innerHeight) under++; } }
      const mask = cs.maskImage !== "none", band = (e, ps) => { const s = getComputedStyle(e, ps); return s.content !== "none" && s.backgroundImage !== "none"; };
      F.push({ move: window.__move, state: el.dataset.state || "", hidden: Math.round((last - edge) * 10) / 10, line: parseFloat(getComputedStyle(bd.querySelector(".cl-thread .wtext")).lineHeight), below: bd.classList.contains("below"), op: pc.visibility === "hidden" || pc.display === "none" ? 0 : +pc.opacity, n: pill.textContent.trim(),
        dx: (p.left + p.right - a.left - a.right) / 2, gap: a.top - p.bottom, under, foot: mask ? parseFloat(cs.getPropertyValue("--fz")) > 40 : band(ft, "::before"), rim: getComputedStyle(ask.querySelector(".g-rim")).boxShadow !== "none", hole: Math.round(first - head), top: bd.classList.contains("qtop") || (mask ? bd.classList.contains("above") : band(bar, "::after")) });
    };
    const tick = () => { ro?.disconnect(); ro = new ResizeObserver(see); ro.observe(document.body); requestAnimationFrame(tick); }; requestAnimationFrame(tick);   // a new observer each frame: the last made is called last
  });
  return page;
}
const move = (page, name) => page.evaluate(n => { window.__move = n; }, name);
const frames = (page, n) => page.evaluate(n => new Promise(r => { const k = () => n-- > 0 ? requestAnimationFrame(k) : r(); k(); }), n);
const atStop = (page, s) => page.waitForFunction(s => { const e = document.getElementById("cluck"); return e.dataset.state === s && !e.classList.contains("cl-flat"); }, s, { timeout: 8000 });
async function wrong(page, phone) {
  const F = await page.evaluate(() => window.__frames), bad = {}, add = (k, f) => { (bad[`${k}, ${f.move}`] ||= { frames: 0, first: f }).frames++; };
  let gap = null, prev = null;
  for (const f of F) {
    const num = parseInt(f.n, 10);
    if (f.op > .05 && f.hidden < 0) add("a pill, nothing hidden", f);
    if (f.hidden > 16 && !f.below && prev && prev.hidden > 16 && !prev.below) add("lines hidden, no pill", f);
    if (phone && f.op > .05 && Math.abs((num || 0) - Math.max(1, Math.round(f.hidden / f.line))) > 1) add("a wrong number", f);
    if (f.op > .05) { gap ??= f.gap; if (Math.abs(f.gap - gap) > 1 || Math.abs(f.dx) > 1) add("the pill is off its place", f); }
    if (f.under && !f.foot) add("text runs behind the ask box", f);
    if (!f.rim) add("the ask box has no border", f);
    if (f.hole > 28) add("an empty hole under the header", f);
    if (f.hole < -12 && !f.top) add("text cut under the header, no fade", f);
    prev = f;
  }
  assert.ok(F.length > 60, "frames were seen: " + F.length);
  assert.deepEqual(bad, {}, "wrong frames");
}
for (const vp of [{ width: 360, height: 780 }, { width: 390, height: 844 }]) await step(`${vp.width} every frame: open, drag to full, touch the list, address bar, drag down, tap the pill, up and down from the end, close: pill, number, fades and first line are right`, async () => {
  const page = await kept(vp, KEPT), cdp = await page.context().newCDPSession(page), x = vp.width / 2;
  const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (y0, y1, n) => { await touch("touchStart", y0); for (let i = 1; i <= n; i++) { await touch("touchMove", y0 + (y1 - y0) * i / n); await frames(page, 1); } await frames(page, 8); await touch("touchEnd"); };   // held for 8 frames: no fling
  const grab = () => page.evaluate(() => document.querySelector("#cluck .cl-bar").getBoundingClientRect().top + 14);
  await move(page, "open"); await page.locator("#cluckBtn").tap(); await page.waitForFunction(() => window.stemCluckOpen()); await atStop(page, "peek"); await frames(page, 20);
  assert.match(await page.evaluate(() => document.querySelector("#cluck .cl-more-n").textContent), /^\d+ lines$/, "at the half stop lines are hidden");
  await move(page, "drag to full"); await drag(await grab(), 20, 24); await atStop(page, "full"); await frames(page, 12);
  await move(page, "touch the list"); await drag(vp.height * .45, vp.height * .45 - 40, 6); await atStop(page, "full"); await frames(page, 12);
  await move(page, "address bar"); await page.setViewportSize({ width: vp.width, height: vp.height - 56 }); await frames(page, 12); await page.setViewportSize(vp); await frames(page, 12);
  await move(page, "drag down"); await drag(await grab(), vp.height * .47, 20); await atStop(page, "peek"); await frames(page, 20);
  await move(page, "tap the pill"); await page.locator("#cluck .cl-more").tap(); await page.waitForFunction(() => !document.querySelector("#cluck .cl-bd:not(.ag-clone)").classList.contains("below"), null, { timeout: 5000 }); await frames(page, 20);
  await move(page, "up from the end"); await drag(await grab(), 20, 24); await atStop(page, "full"); await frames(page, 6);
  await move(page, "down again"); await drag(await grab(), vp.height * .47, 20); await atStop(page, "peek"); await frames(page, 6);
  await move(page, "close"); await page.locator("#cluck .cl-x").tap(); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
  await wrong(page, true);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});
await step("1280 every frame: wheel to the end and back: the arrow leaves and comes with the last line", async () => {
  const page = await kept({ width: 1280, height: 800 }, KEPT + "\n\n" + Array.from({ length: 14 }, (_, i) => `Line ${i + 1} says how to read the period from the graph, step by step.`).join("\n\n"));
  await page.evaluate(() => { if (!window.stemCluckOpen()) window.stemClOpen("explain", null, true); });
  await page.waitForFunction(() => document.querySelector("#cluck .cl-bd:not(.ag-clone)")?.classList.contains("below"), null, { timeout: 5000 });
  await page.evaluate(() => { window.__frames.length = 0; }); await move(page, "wheel");   // the opening on a computer is one step with the page's own layout
  await page.locator("#cluck .cl-bd:not(.ag-clone)").hover({ position: { x: 60, y: 60 } });
  const end = () => page.waitForFunction(() => { const b = document.querySelector("#cluck .cl-bd:not(.ag-clone)"); return b.scrollTop >= b.scrollHeight - b.clientHeight - 1; }, null, { timeout: 5000 });
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 300); await frames(page, 2); } await end(); await frames(page, 15);
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, -40); await frames(page, 2); } await frames(page, 15);
  await wrong(page, false);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill(); stub.close();
console.log(failures ? `${failures} FAIL` : "all ok", "· shots:", SHOTS);
process.exit(failures ? 1 : 0);
