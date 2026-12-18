// DUCK-TOAST clean-build screenshots (ui-v7 forced): silent wait before an attempt, duck toast after a blocked attempt.
// Run from a clean checkout of the branch head with a local serve.py running on <base>:
//   node evidence/duck-toast/shoot.mjs <base> <outDir> <headSha>
// Needs Playwright; local box sets NODE_PATH and PW_EXECUTABLE when the default module/browser path differs.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const [BASE = "http://127.0.0.1:8850", OUT = "evidence/duck-toast", SHA = ""] = process.argv.slice(2);
if (!SHA) { console.error("usage: node shoot.mjs <base> <outDir> <headSha>"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const CODE = "CALC1_T6B";
const WRONG = { verdict: "wrong", triesLeft: 1 }, RIGHT = { verdict: "correct", triesLeft: 1 };
const VIEWS = [{ name: "390x844", width: 390, height: 844, phone: true }, { name: "1280x800", width: 1280, height: 800, phone: false }];
const COPY = /^Retry after ([1-9]\d*)s, quack\.$/;
function assert(ok, msg) { if (!ok) throw new Error(msg); }
const launchOpts = { args: ["--no-sandbox"] };
if (process.env.PW_EXECUTABLE) launchOpts.executablePath = process.env.PW_EXECUTABLE;
const browser = await pw.chromium.launch(launchOpts);
const metrics = { sha: SHA, base: BASE, code: CODE, uiV7: true, playwright: require("playwright/package.json").version, views: {}, requests: [], externalBlocked: [] };
try {
  for (const v of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, hasTouch: v.phone, isMobile: v.phone,
      serviceWorkers: "block", reducedMotion: "no-preference" });
    const page = await ctx.newPage();
    let checks = 0;
    page.on("request", r => { const u = r.url(); if (!metrics.requests.includes(u)) metrics.requests.push(u); });
    await ctx.route("**/*", route => {
      const u = route.request().url();
      if (u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
      if (!metrics.externalBlocked.includes(u)) metrics.externalBlocked.push(u);
      return route.abort();
    });
    await page.route("**/state/*", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong: checks > 0 && r.request().url().endsWith("/" + CODE) ? 1 : 0, done: false, gen: 0 }) }));
    await page.route("**/check", r => { checks++; r.fulfill({ contentType: "application/json", body: JSON.stringify(checks === 1 ? WRONG : RIGHT) }); });
    await page.goto(`${BASE}/?ui=v7#${CODE}`);
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, CODE, { timeout: 8000 });
    await page.evaluate(() => document.fonts.ready);
    assert(await page.evaluate(() => document.documentElement.classList.contains("ui-v7")), "ui-v7 flag not on");
    await page.fill("#ans", "1"); await page.click("#ansGo");
    await page.waitForFunction(() => window.__drill.state.tries.length >= 1 && !!window.__drill.state.wait, null, { timeout: 5000 });
    await page.waitForSelector("#ansGo.waiting[aria-disabled=true]", { timeout: 5000 });
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await page.waitForTimeout(350);
    const before = await page.evaluate(() => {
      const t = document.querySelector('.stoast[data-kind="curfew"]');
      return { uiV7: document.documentElement.classList.contains("ui-v7"), waiting: !!window.__drill.state.wait,
        ansGoAriaDisabled: document.querySelector("#ansGo")?.getAttribute("aria-disabled"),
        ansGoLabel: document.querySelector("#ansGo")?.getAttribute("aria-label"),
        curfewToastOn: !!t && t.classList.contains("on") && getComputedStyle(t).visibility !== "hidden" };
    });
    assert(before.curfewToastOn === false, "curfew toast showed before any attempt");
    const beforeFile = `duck-toast-${v.name}-before-${SHA}.png`;
    await page.screenshot({ path: join(OUT, beforeFile) });
    await page.fill("#ans", "2"); await page.click("#ansGo", { force: true });
    await page.waitForSelector('.stoast[data-kind="curfew"].on', { state: "visible", timeout: 5000 });
    await page.waitForFunction(() => { const img = document.querySelector('.stoast[data-kind="curfew"] .stoast-duck img'); return !!img && img.complete && img.naturalWidth > 0; }, null, { timeout: 5000 });
    await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await page.waitForTimeout(400);
    const readAfter = () => page.evaluate(() => {
      const t = document.querySelector('.stoast[data-kind="curfew"]');
      if (!t) return null;
      const title = t.querySelector(".stoast-t"), n = t.querySelector(".stoast-n"), sr = t.querySelector(".sr-only"), img = t.querySelector(".stoast-duck img"), duck = t.querySelector(".stoast-duck");
      const probe = document.createElement("span"); probe.style.color = "var(--reward)"; document.body.appendChild(probe);
      const r = t.getBoundingClientRect(), tr = title.getBoundingClientRect(), dr = duck && duck.getBoundingClientRect();
      const out = { uiV7: document.documentElement.classList.contains("ui-v7"),
        visible: t.classList.contains("on") && getComputedStyle(t).visibility !== "hidden",
        cls: t.className, kind: t.dataset.kind, side: t.dataset.side,
        text: title.textContent, sr: sr.textContent, n: +n.textContent,
        nColor: getComputedStyle(n).color, reward: getComputedStyle(probe).color, titleColor: getComputedStyle(title).color,
        fontVariantNumeric: getComputedStyle(n).fontVariantNumeric,
        duck: !!duck, duckSrc: img && img.getAttribute("src"), duckComplete: !!(img && img.complete), duckNatural: img && img.naturalWidth,
        duckRect: dr && { x: dr.x, y: dr.y, w: dr.width, h: dr.height },
        titleOverflow: title.scrollWidth > title.clientWidth + 1 || title.scrollHeight > title.clientHeight + 1,
        toastRect: { x: r.x, y: r.y, w: r.width, h: r.height }, titleRect: { x: tr.x, y: tr.y, w: tr.width, h: tr.height },
        closes: t.querySelectorAll('[aria-label*="close" i], .close').length, pointer: getComputedStyle(t).pointerEvents };
      probe.remove(); return out;
    });
    let after = await readAfter(), m = COPY.exec(after.text || "");
    assert(after.uiV7 && after.visible, "duck toast not visible after attempt");
    assert(m, "copy mismatch: " + after.text);
    assert(after.sr === after.text && after.n === +m[1], "sr/number mismatch");
    assert(after.nColor === after.reward && after.titleColor !== after.reward, "number tint mismatch: " + JSON.stringify([after.nColor, after.reward, after.titleColor]));
    assert(after.duck && /client\/rewards\/icons\/duck8-late\.webp$/.test(after.duckSrc || "") && after.duckComplete && after.duckNatural === 256, "duck asset mismatch");
    assert(after.kind === "curfew" && /\bstoast-v7\b/.test(after.cls), "row/kind mismatch: " + after.cls);
    assert(after.closes === 0 && after.pointer === "none", "curfew should have no close and pass taps through");
    assert(after.titleOverflow === false, "exact copy clipped/overflowed");
    const afterFile = `duck-toast-${v.name}-after-${SHA}.png`;
    await page.screenshot({ path: join(OUT, afterFile) });
    await page.waitForTimeout(1100);
    const tick = await readAfter(), tm = COPY.exec(tick.text || "");
    assert(tick.visible && tm && tick.n < after.n && tick.n >= 1, `live tick failed: ${after.n} -> ${tick && tick.n}`);
    assert(tick.sr === tick.text, "tick sr mismatch");
    metrics.views[v.name] = { viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, hasTouch: v.phone, isMobile: v.phone,
      shots: { before: beforeFile, after: afterFile }, before, after, tick: { text: tick.text, n: tick.n, sr: tick.sr, visible: tick.visible } };
    await ctx.close();
  }
} finally {
  await browser.close();
}
assert(metrics.externalBlocked.every(u => !/vercel\.app/.test(u)), "vercel request attempted: " + metrics.externalBlocked.join(", "));
assert(metrics.requests.every(u => !/vercel\.app/.test(u)), "vercel request made: " + metrics.requests.join(", "));
writeFileSync(join(OUT, "metrics.json"), JSON.stringify(metrics, null, 2) + "\n");
console.log(JSON.stringify(metrics, null, 2));
