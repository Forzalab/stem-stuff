// RE-ENTRY GUARD smoke (TQ-1474E5 / TQ-0D5924): the Nov 17 tab-return guard (html.reentry dim .55 + 1.5 s tap
// swallow on #q .opt/.send/.btn-go/.nx/#codeGo) applies to TOUCH devices only. Desktop/mouse: tab return adds no dim,
// swallows no click, and refetches no question data on return.
// Detection under test: last pointerdown.pointerType refines matchMedia("(pointer: coarse)"); "(any-pointer: coarse)"
// (hybrid touchscreen laptops) never triggers the guard by itself; an actual touch pointerdown on a hybrid does.
// Own serve.py + throwaway MC bank; visibilitychange is dispatched in-page (no tab switch needed). node tests/reentry.smoke.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp, freePort } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : await freePort(), BASE = `http://localhost:${PORT}`;
const CODE = "CALC1_REE1";
const tmp = mkdtempSync(join(tmpdir(), "reentry-")), banks = join(tmp, "banks");
mkdirSync(banks);
writeFileSync(join(banks, "BANK_RNT.json"), JSON.stringify({ v: 20261022, problems: [{
  code: CODE, title: "Re-entry guard", type: "mc", shuffle: false,
  body: [{ type: "text", md: "Tab return guard smoke question. Pick one." }], correct: "a",
  choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })),
  saccharine: { title: "Re-entry guard", key: "Tick: a", slip: { b: "Two is not one." } } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), OPENROUTER_API_KEY: "", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 1200)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"], motion: true });

async function open({ viewport = { width: 1280, height: 900 }, touch = false, init = null } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(() => {
    try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-ui", "v7"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
  });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  page.dataReqs = [];
  page.on("request", r => { if (/\/(p\/CALC1_REE1|state\/CALC1_REE1|b\/BANK_RNT)/.test(r.url())) page.dataReqs.push(r.method() + " " + r.url()); });
  await page.goto(`${BASE}/?ui=v7#BANK_RNT`);
  await page.waitForFunction(c => !document.getElementById("splash") && document.querySelector("#pcode")?.textContent === c && !document.getElementById("freeze").hidden, CODE, { timeout: 12000 });
  await page.waitForFunction(() => { const o = [...document.querySelectorAll("#q .opt")]; return o.length === 4 && o.every(x => !x.disabled); }, null, { timeout: 10000 });
  return { ctx, page };
}
const returnToTab = page => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const waitOpacity = (page, target) => page.waitForFunction(t => { const el = document.querySelector("#q .opt"); return el && Math.abs(+getComputedStyle(el).opacity - t) <= 0.011; }, target, { timeout: 1500 });
const state = page => page.evaluate(() => ({
  reentry: document.documentElement.classList.contains("reentry"),
  opacity: +(+getComputedStyle(document.querySelector("#q .opt")).opacity).toFixed(3),
  checked: document.querySelector("#q .opt").getAttribute("aria-checked") === "true",
}));
const clickOpt = page => page.locator("#q .opt").first().click();

await step("desktop (mouse/no touch): tab return adds no reentry, opacity stays 1, click works at once, no question refetch", async () => {
  const { ctx, page } = await open();
  try {
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), false, "desktop primary pointer is not coarse");
    const s0 = await state(page), r0 = page.dataReqs.length;
    assert.equal(s0.opacity, 1, "option opacity at rest is 1: " + JSON.stringify(s0));
    await returnToTab(page);
    await page.waitForTimeout(80);
    await waitOpacity(page, 1).catch(() => {});
    const s1 = await state(page);
    assert.equal(s1.reentry, false, "desktop tab return must not add html.reentry: " + JSON.stringify(s1));
    assert.equal(s1.opacity, 1, "desktop tab return keeps option opacity 1: " + JSON.stringify(s1));
    assert.equal(page.dataReqs.length, r0, "tab return refetched question data: " + JSON.stringify(page.dataReqs.slice(r0)));
    await clickOpt(page);
    await page.waitForTimeout(60);
    const s2 = await state(page);
    assert.equal(s2.checked, true, "desktop click right after tab return must select the option immediately: " + JSON.stringify(s2));
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close(); }
});

await step("hybrid trap: any-pointer coarse alone does not trigger; an actual touch pointerdown does, then mouse clears it", async () => {
  const { ctx, page } = await open({ init: () => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = q => {
      const r = orig(q);
      if (/^\s*\(any-pointer:\s*coarse\s*\)\s*$/.test(q)) return new Proxy(r, { get(t, p) { if (p === "matches") return true; const v = t[p]; return typeof v === "function" ? v.bind(t) : v; } });
      return r;
    };
  } });
  try {
    const mq = await page.evaluate(() => ({ coarse: matchMedia("(pointer: coarse)").matches, anyCoarse: matchMedia("(any-pointer: coarse)").matches }));
    assert.deepEqual(mq, { coarse: false, anyCoarse: true }, "hybrid fixture: primary fine, any-pointer coarse true");
    await returnToTab(page); await page.waitForTimeout(80); await waitOpacity(page, 1).catch(() => {});
    const s0 = await state(page);
    assert.equal(s0.reentry, false, "hybrid any-pointer coarse must not arm the guard by itself: " + JSON.stringify(s0));
    assert.equal(s0.opacity, 1, "hybrid option opacity 1 without a touch pointerdown: " + JSON.stringify(s0));
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })));
    await returnToTab(page); await page.waitForTimeout(80); await waitOpacity(page, 0.55).catch(() => {});
    const s1 = await state(page);
    assert.equal(s1.reentry, true, "after an actual touch pointerdown the guard arms: " + JSON.stringify(s1));
    assert.ok(Math.abs(s1.opacity - 0.55) <= 0.02, "touch pointerdown dims options to .55: " + JSON.stringify(s1));
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", bubbles: true })));
    await returnToTab(page); await page.waitForTimeout(80); await waitOpacity(page, 1).catch(() => {});
    const s2 = await state(page);
    assert.equal(s2.reentry, false, "mouse pointerdown clears touch mode before the next return: " + JSON.stringify(s2));
    assert.equal(s2.opacity, 1, "mouse clears the dim: " + JSON.stringify(s2));
  } finally { await ctx.close(); }
});

await step("touch phone: tab return keeps guard: dim .55, click swallowed, live after 1.5 s, no question refetch", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, touch: true });
  try {
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), true, "touch phone primary pointer is coarse");
    const r0 = page.dataReqs.length;
    await returnToTab(page);
    await page.waitForFunction(() => document.documentElement.classList.contains("reentry"), null, { timeout: 1000 });
    await waitOpacity(page, 0.55).catch(() => {});
    const s1 = await state(page);
    assert.equal(s1.reentry, true, "touch tab return arms html.reentry: " + JSON.stringify(s1));
    assert.ok(Math.abs(s1.opacity - 0.55) <= 0.02, "touch tab return dims options to .55: " + JSON.stringify(s1));
    assert.equal(page.dataReqs.length, r0, "touch tab return refetched question data: " + JSON.stringify(page.dataReqs.slice(r0)));
    await page.evaluate(() => document.querySelector("#q .opt").click());     // click event only, no pointerdown changing modality
    await page.waitForTimeout(60);
    let s2 = await state(page);
    assert.equal(s2.checked, false, "a click during the 1.5 s re-entry guard is swallowed: " + JSON.stringify(s2));
    await page.waitForFunction(() => !document.documentElement.classList.contains("reentry"), null, { timeout: 2500 });
    await waitOpacity(page, 1).catch(() => {});
    const s3 = await state(page);
    assert.equal(s3.opacity, 1, "options return to opacity 1 after the guard: " + JSON.stringify(s3));
    await page.evaluate(() => document.querySelector("#q .opt").click());
    await page.waitForTimeout(60);
    s2 = await state(page);
    assert.equal(s2.checked, true, "click works once the 1.5 s guard is over: " + JSON.stringify(s2));
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close(); }
});

await browser.close(); srv.kill();
console.log(failures ? `reentry: ${failures} FAIL` : "reentry: all ok");
process.exit(failures ? 1 : 0);
