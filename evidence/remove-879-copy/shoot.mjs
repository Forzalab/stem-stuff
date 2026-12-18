// REMOVE-879-COPY before/after evidence: finished Cluck reply in a clean build, ui-v7 forced.
//   node evidence/remove-879-copy/shoot.mjs <beforeBase> <afterBase> <outDir> <beforeSha> <afterSha>
// Local box sets NODE_PATH and PW_EXECUTABLE when Playwright/browser paths differ.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const [BEFORE = "http://127.0.0.1:8860", AFTER = "http://127.0.0.1:8861", OUT = "evidence/remove-879-copy", BEFORE_SHA = "", AFTER_SHA = ""] = process.argv.slice(2);
if (!BEFORE_SHA || !AFTER_SHA) { console.error("usage: node shoot.mjs <beforeBase> <afterBase> <outDir> <beforeSha> <afterSha>"); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const CODE = "CALC1_R879";
const REPLY = "Because the pattern gives 4.";
const VIEWS = [{ name: "390x844", width: 390, height: 844, phone: true }, { name: "1280x800", width: 1280, height: 800, phone: false }];
const TARGETS = [{ name: "before", base: BEFORE, sha: BEFORE_SHA, expectCopy: true }, { name: "after", base: AFTER, sha: AFTER_SHA, expectCopy: false }];
const COPY_SEL = '.cl-copyrow, .cl-copy, .cl-copied, [aria-label="Copy reply"]';
function assert(ok, msg) { if (!ok) throw new Error(msg); }
const launchOpts = { args: ["--no-sandbox"] };
if (process.env.PW_EXECUTABLE) launchOpts.executablePath = process.env.PW_EXECUTABLE;
const browser = await pw.chromium.launch(launchOpts);
const metrics = { code: CODE, reply: REPLY, playwright: require("playwright/package.json").version, views: {}, requests: [], externalBlocked: [] };
try {
  for (const v of VIEWS) {
    metrics.views[v.name] = {};
    for (const t of TARGETS) {
      const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, hasTouch: v.phone, isMobile: v.phone,
        serviceWorkers: "block", reducedMotion: "no-preference" });
      await ctx.addInitScript(({ code, reply }) => {
        try {
          localStorage.setItem("stem-ob", "done");
          localStorage.setItem("stem-jev", "0");
          localStorage.setItem("stem-ob-cluck", "1");
          localStorage.setItem("stem-key-moved-1", "1");
          localStorage.setItem("stem-cluck-thread", JSON.stringify({ [code]: { chat: [
            { role: "user", content: "Why is the answer 4?" },
            { role: "assistant", content: reply },
          ], spent: 0, free: 0, out: false, t: Date.now() } }));
        } catch { /* */ }
      }, { code: CODE, reply: REPLY });
      const page = await ctx.newPage();
      page.on("request", r => { const u = r.url(); if (!metrics.requests.includes(u)) metrics.requests.push(u); });
      await ctx.route("**/*", route => {
        const u = route.request().url();
        if (u.startsWith(t.base) || u.startsWith("data:") || u.startsWith("blob:")) return route.continue();
        if (!metrics.externalBlocked.includes(u)) metrics.externalBlocked.push(u);
        return route.abort();
      });
      await page.goto(`${t.base}/?ui=v7#${CODE}`);
      await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, CODE, { timeout: 8000 });
      await page.evaluate(() => document.fonts.ready);
      assert(await page.evaluate(() => document.documentElement.classList.contains("ui-v7")), "ui-v7 flag not on");
      if (v.phone) {
        await page.waitForFunction(() => { const b = document.querySelector("#cluckBtn"); return !!b && !b.hasAttribute("aria-disabled"); }, null, { timeout: 8000 });
        await page.click("#cluckBtn");
      } else {
        await page.evaluate(() => window.stemCluckAsk?.enter?.());
      }
      await page.waitForFunction(reply => [...document.querySelectorAll("#cluck .cl-thread .wreply")].some(e => e.getClientRects().length && e.textContent.includes(reply)), REPLY, { timeout: 10000 });
      await page.evaluate(() => { window.stemToast?.clear?.(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
      await page.waitForTimeout(600);
      const info = await page.evaluate(({ copySel, reply }) => {
        const cl = document.querySelector("#cluck");
        const replies = [...document.querySelectorAll("#cluck .cl-thread .wreply")];
        const copyEls = [...document.querySelectorAll(copySel)];
        const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
        const copyRects = copyEls.map(e => { const r = e.getBoundingClientRect(); return { cls: e.className || "", aria: e.getAttribute("aria-label"), visible: vis(e), x: r.x, y: r.y, w: r.width, h: r.height }; });
        const rr = cl ? cl.getBoundingClientRect() : null;
        return { uiV7: document.documentElement.classList.contains("ui-v7"), open: !!window.stemCluckOpen?.(), replyText: replies.map(e => e.textContent).find(s => s.includes(reply)) || null,
          copyCount: copyEls.length, copyRows: document.querySelectorAll(".cl-copyrow").length, copyButtons: document.querySelectorAll('button[aria-label="Copy reply"]').length,
          copyVisible: copyRects.some(r => r.visible), copyRects,
          cluckRect: rr && { x: rr.x, y: rr.y, w: rr.width, h: rr.height }, gCopyCount: document.querySelectorAll(".g-copy").length,
          bodyScrollW: document.documentElement.scrollWidth, innerW: innerWidth };
      }, { copySel: COPY_SEL, reply: REPLY });
      assert(info.uiV7 && info.open && info.replyText, "finished reply not visible: " + JSON.stringify(info));
      if (t.expectCopy) assert(info.copyCount > 0 && info.copyVisible, "expected Copy button before: " + JSON.stringify(info.copyRects));
      else assert(info.copyCount === 0, "Copy button still present after: " + JSON.stringify(info.copyRects));
      const file = `remove-879-copy-${v.name}-${t.name}-${t.sha}.png`;
      await page.screenshot({ path: join(OUT, file) });
      metrics.views[v.name][t.name] = { sha: t.sha, base: t.base, viewport: { width: v.width, height: v.height }, deviceScaleFactor: 1, hasTouch: v.phone, isMobile: v.phone, screenshot: file, ...info };
      await ctx.close();
    }
  }
} finally { await browser.close(); }
assert(metrics.externalBlocked.every(u => !/vercel\.app/.test(u)), "vercel external attempted: " + metrics.externalBlocked.join(", "));
assert(metrics.requests.every(u => !/vercel\.app/.test(u)), "vercel request made: " + metrics.requests.join(", "));
writeFileSync(join(OUT, "metrics.json"), JSON.stringify(metrics, null, 2) + "\n");
console.log(JSON.stringify(metrics, null, 2));
