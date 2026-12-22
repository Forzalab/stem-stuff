// The loading splash (docs/design/SPLASH.md). Needs a running server and Playwright:
//   python3 serve.py 8812 &   then   node tests/splash.pw.mjs http://localhost:8812
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const BASE = process.argv[2] || "http://localhost:8812";
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 400)); }
}
const browser = await launchBrowser(pw, { motion: true });   // splash tests the fade + the mark animation (#636 default is reduce; the reduced step sets it per context)
const fresh = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  await ctx.addInitScript(() => { try { indexedDB.deleteDatabase("stem-stuff"); } catch { /* no idb */ } });
  return ctx;
};
// records when #splash appears and when it starts leaving (class "out") or is removed, in page time
const watch = `(() => {
  window.__sp = { seen: 0, out: 0, gone: 0 };
  new MutationObserver(() => {
    const s = document.getElementById("splash"), t = performance.now();
    if (s && !window.__sp.seen) window.__sp.seen = t;
    if (s && s.classList.contains("out") && !window.__sp.out) window.__sp.out = t;
    if (!s && window.__sp.seen && !window.__sp.gone) window.__sp.gone = t;
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
})()`;
// the splash script has run (it sets aria-busy first thing), not just the markup parsed
const up = page => page.waitForFunction(() => document.body && document.body.getAttribute("aria-busy") === "true", null, { timeout: 5000 });
// reads the splash while it is up, in the same in-page poll that sees it: a later evaluate is a round trip that can land after it left (3 CI lanes)
const during = (page, read) => page.waitForFunction(read => document.body && document.body.getAttribute("aria-busy") === "true" && document.getElementById("splash") && (0, eval)(read)(), String(read), { timeout: 5000 }).then(h => h.jsonValue());
const gone = (page, timeout) => page.waitForSelector("#splash", { state: "detached", timeout });

await step("markup is inline, before the stylesheets and scripts that load files; no text; aria-hidden", async () => {
  const html = await (await fetch(BASE + "/")).text();
  const at = s => html.indexOf(s);
  assert.ok(at('id="splash"') > 0, "no #splash in the HTML");
  assert.ok(at('id="splash"') < at('rel="stylesheet"'), "splash comes after a stylesheet link");
  const m = html.match(/<div id="splash"([^>]*)>([\s\S]*?)<\/div>/);
  assert.match(m[1], /aria-hidden="true"/);
  assert.equal(m[2].replace(/<[^>]*>/g, "").trim(), "", "the splash has text");
});

await step("visible on first paint, before app.css arrives", async () => {
  const ctx = await fresh(), page = await ctx.newPage();
  await ctx.route("**/app.css", async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
  await page.goto(BASE + "/", { waitUntil: "commit" });
  await up(page);
  // SKELETON-SPLASH: the splash is a measured skeleton of the page (static markup, bucket picked by CSS): blocks, role=status, no mark
  const sk = await page.evaluate(() => { const e = [...document.querySelectorAll("#splash .sk")].find(x => getComputedStyle(x).display !== "none"); return e && { n: e.children.length, b: e.dataset.b, role: e.getAttribute("role"), busy: e.getAttribute("aria-busy"), h: e.getBoundingClientRect().height }; });
  assert.ok(sk && sk.n > 8, "no skeleton blocks: " + JSON.stringify(sk));
  assert.equal(sk.b, "phone"); assert.equal(sk.role, "status"); assert.equal(sk.busy, "true"); assert.ok(sk.h >= 800, "skeleton not full height: " + sk.h);
  const low = await page.evaluate(() => [...document.querySelectorAll("#splash .sk[data-b='phone'] .auto-skeleton__block")].filter(e => parseFloat(e.style.top) > 650).length);
  assert.equal(low, 0, "phone splash skeleton must not include the toast notification blocks at the foot (TQ-07302F/TQ-94D36E): " + low);
  await page.waitForFunction(() => performance.getEntriesByName("first-paint").length > 0, null, { timeout: 5000 });
  await gone(page, 8000);
  const t = await page.evaluate(() => ({ paint: performance.getEntriesByName("first-paint")[0].startTime, css: performance.getEntriesByType("resource").find(r => /app\.css/.test(r.name)).responseEnd }));
  assert.ok(t.paint < t.css - 500, `first paint ${t.paint | 0} ms was not before app.css ${t.css | 0} ms`);
  await ctx.close();
});

await step("gone after load, busy cleared, shown at least 300 ms, fades out", async () => {
  const ctx = await fresh(), page = await ctx.newPage();
  await ctx.addInitScript(watch);
  await page.goto(BASE + "/#CALC1_T6B", { waitUntil: "commit" });
  assert.equal(await during(page, () => String(document.getElementById("splash").getAttribute("aria-hidden"))), "true");
  await gone(page, 4000);
  const s = await page.evaluate(() => window.__sp);
  assert.ok(await page.evaluate(() => !document.body.hasAttribute("aria-busy")), "aria-busy still set");
  assert.ok(s.out - s.seen >= 290, `left after ${(s.out - s.seen) | 0} ms, under 300`);
  assert.ok(s.gone - s.out >= 150 && s.gone - s.out < 400, `fade took ${(s.gone - s.out) | 0} ms`);
  await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "CALC1_T6B", null, { timeout: 8000 });   // the page works underneath
  await ctx.close();
});

for (const [how, handler] of [["aborted", r => r.abort()], ["hung", () => {}]]) {
  await step(`gone within 4 s even if KaTeX is ${how}`, async () => {
    const ctx = await fresh(), page = await ctx.newPage();
    await ctx.addInitScript(watch);
    await ctx.route("**/katex.min.js", handler);
    await page.goto(BASE + "/", { waitUntil: "commit" });
    await up(page);
    await gone(page, 6000);
    // page time from the navigation start: a Node clock also counts the goto and detach-poll round trips, ~200 ms idle, more under 3 CI lanes (took 4644 ms, CI plan PR 10)
    const ms = Math.round(await page.evaluate(() => window.__sp.gone));
    assert.ok(ms > 0, "the watch saw the splash go");
    assert.ok(ms < 4600, `took ${ms} ms`);
    if (how === "hung") assert.ok(ms >= 3800, `hung load should hit the cap, left at ${ms} ms`);
    assert.ok(await page.evaluate(() => !document.body.hasAttribute("aria-busy")));
    await ctx.close().catch(() => {});
  });
}

await step("reduced motion: static skeleton, no animation, no fade", async () => {
  const ctx = await fresh({ reducedMotion: "reduce" }), page = await ctx.newPage();
  await ctx.addInitScript(watch);
  await page.goto(BASE + "/", { waitUntil: "commit" });
  const r = await during(page, () => ({ anims: document.getAnimations().length, tr: getComputedStyle(document.getElementById("splash")).transitionDuration, blocks: document.querySelectorAll("#splash .sk:not([style*=none]) > div").length }));
  assert.equal(r.anims, 0); assert.ok(r.blocks > 8, "static blocks missing"); assert.equal(r.tr, "0s");
  await gone(page, 4000);
  const s = await page.evaluate(() => window.__sp);
  assert.equal(s.out, 0, "reduced motion should not fade");
  await ctx.close();
  // control: with motion the sweep is animated
  const ctx2 = await fresh(), p2 = await ctx2.newPage();
  await p2.goto(BASE + "/", { waitUntil: "commit" });
  await up(p2);
  assert.ok(await p2.evaluate(() => document.getAnimations().length) >= 2, "no sweep animation with motion on");
  await ctx2.close();
});

await step("pageshow persisted: no splash (while loading, and after)", async () => {
  const ctx = await fresh(), page = await ctx.newPage();
  await ctx.route("**/katex.min.js", () => {});   // keeps the splash up
  await page.goto(BASE + "/", { waitUntil: "commit" });
  await up(page);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await gone(page, 500);
  assert.ok(await page.evaluate(() => !document.body.hasAttribute("aria-busy")));
  await ctx.close().catch(() => {});
  const c2 = await fresh(), p2 = await c2.newPage();
  await p2.goto(BASE + "/", { waitUntil: "load" }); await gone(p2, 4000);
  await p2.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await p2.waitForSelector("#splash", { state: "detached", timeout: 3000 }).catch(() => {});   // the pageshow handler removes it; the assert below is the judge
  assert.equal(await p2.locator("#splash").count(), 0);
  await c2.close();
});

await browser.close();
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
