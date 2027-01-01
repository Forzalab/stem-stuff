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
    const f = window.fetch.bind(window); window.__posts = 0; document.addEventListener("click", () => { window.__goodAt = window.__goodAt || performance.now(); });
    window.fetch = (...a) => { if (String(a[1]?.method || "GET").toUpperCase() === "POST" && /(^|\/)check(?:\?|$)/.test(String(a[0]))) window.__posts++; return f(...a); };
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
  active: document.activeElement?.dataset?.id || document.activeElement?.id || document.activeElement?.tagName,
  posts: window.__posts || 0,
}));
const clickOpt = page => page.locator("#q .opt").first().click();
const ret = page => page.evaluate(() => { window.__goodAt = 0; document.dispatchEvent(new Event("visibilitychange")); return { t: performance.now(), reentry: document.documentElement.classList.contains("reentry") }; });
const at400 = async (page, t0) => { await page.waitForFunction(t => performance.now() - t >= 400, t0, { timeout: 2000 }); return state(page); };
const center = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const tapAt = (page, [x, y]) => page.touchscreen.tap(x, y);
const clickAt = async (page, [x, y], onDown) => { await page.mouse.move(x, y); await page.mouse.down(); if (onDown) await onDown(); await page.mouse.up(); };
async function firstTap(page, pt, ok, t0) {
  const end = Date.now() + 2500; await page.waitForFunction(t => performance.now() - t >= 1400, t0, { timeout: 2000 });
  while (Date.now() < end) { await tapAt(page, pt); if (await ok()) return page.evaluate(() => window.__goodAt || performance.now()); }
  throw new Error("no tap worked within 2.5 s");
}
const HY = () => { const orig = window.matchMedia.bind(window); window.matchMedia = q => { const r = orig(q), m = /^\s*\((any-)?pointer:\s*coarse\s*\)\s*$/.exec(q); if (!m) return r; return new Proxy(r, { get(t, p) { if (p === "matches") return !!m[1]; const v = t[p]; return typeof v === "function" ? v.bind(t) : v; } }); }; };

await step("desktop (mouse/no touch): tab return adds no reentry, opacity stays 1, click works at once, no question refetch", async () => {
  const { ctx, page } = await open();
  try {
    assert.equal(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), false, "desktop primary pointer is not coarse");
    const s0 = await state(page), r0 = page.dataReqs.length;
    assert.equal(s0.opacity, 1, "option opacity at rest is 1: " + JSON.stringify(s0));
    await returnToTab(page);
    await waitOpacity(page, 1);
    const s1 = await state(page);
    assert.equal(s1.reentry, false, "desktop tab return must not add html.reentry: " + JSON.stringify(s1));
    assert.equal(s1.opacity, 1, "desktop tab return keeps option opacity 1: " + JSON.stringify(s1));
    assert.equal(page.dataReqs.length, r0, "tab return refetched question data: " + JSON.stringify(page.dataReqs.slice(r0)));
    await clickOpt(page);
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
    await returnToTab(page); await waitOpacity(page, 1);
    const s0 = await state(page);
    assert.equal(s0.reentry, false, "hybrid any-pointer coarse must not arm the guard by itself: " + JSON.stringify(s0));
    assert.equal(s0.opacity, 1, "hybrid option opacity 1 without a touch pointerdown: " + JSON.stringify(s0));
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })));
    await returnToTab(page); await waitOpacity(page, 0.55);
    const s1 = await state(page);
    assert.equal(s1.reentry, true, "after an actual touch pointerdown the guard arms: " + JSON.stringify(s1));
    assert.ok(Math.abs(s1.opacity - 0.55) <= 0.02, "touch pointerdown dims options to .55: " + JSON.stringify(s1));
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", bubbles: true })));
    await returnToTab(page); await waitOpacity(page, 1);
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
    await waitOpacity(page, 0.55);
    const s1 = await state(page);
    assert.equal(s1.reentry, true, "touch tab return arms html.reentry: " + JSON.stringify(s1));
    assert.ok(Math.abs(s1.opacity - 0.55) <= 0.02, "touch tab return dims options to .55: " + JSON.stringify(s1));
    assert.equal(page.dataReqs.length, r0, "touch tab return refetched question data: " + JSON.stringify(page.dataReqs.slice(r0)));
    await tapAt(page, await center(page, "#q .opt"));
    let s2 = await state(page);
    assert.equal(s2.checked, false, "a click during the 1.5 s re-entry guard is swallowed: " + JSON.stringify(s2));
    await page.waitForFunction(() => !document.documentElement.classList.contains("reentry"), null, { timeout: 2500 });
    await waitOpacity(page, 1);
    const s3 = await state(page);
    assert.equal(s3.opacity, 1, "options return to opacity 1 after the guard: " + JSON.stringify(s3));
    await tapAt(page, await center(page, "#q .opt"));
    s2 = await state(page);
    assert.equal(s2.checked, true, "click works once the 1.5 s guard is over: " + JSON.stringify(s2));
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close(); }
});
await step("touch phone: the submit key dims and wakes with the tiles, and keeps its own 35% corner", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, touch: true });
  try {
    await tapAt(page, await center(page, "#q .opt"));
    await page.waitForFunction(() => document.querySelector("#mcGo") && !document.querySelector("#mcGo").disabled, null, { timeout: 1000 });
    const look = () => page.evaluate(() => ["#q .opt", "#mcGo"].map(s => { const c = getComputedStyle(document.querySelector(s)); return { o: +c.opacity, r: c.borderTopLeftRadius }; }));
    const both = t => page.waitForFunction(t => ["#q .opt", "#mcGo"].every(s => Math.abs(+getComputedStyle(document.querySelector(s)).opacity - t) <= 0.011), t, { timeout: 2500 }).catch(async () => assert.fail(`tiles and key not both at ${t}: ${JSON.stringify(await look())}`));
    const [tile, key] = await look();
    assert.deepEqual([key.r, tile.r], ["35%", "16px"], "the key under the tiles is --r-key (KEY-35), a tile keeps its 1rem");
    await returnToTab(page); await both(0.55);
    await both(1);
  } finally { await ctx.close(); }
});
const CASES = [
  { name: "phone finger", phone: true, pre: "touch", act: "touch", dim: true }, { name: "desktop mouse", pre: "mouse", act: "mouse", dim: false },
  { name: "hybrid mouse then finger", hybrid: true, pre: "mouse", act: "touch", dim: false }, { name: "hybrid finger then mouse", hybrid: true, pre: "touch", act: "mouse", dim: true },
  { name: "hybrid fresh then finger", hybrid: true, pre: null, act: "touch", dim: false }, { name: "hybrid mouse then mouse", hybrid: true, pre: "mouse", act: "mouse", dim: false },
  { name: "hybrid finger then finger", hybrid: true, pre: "touch", act: "touch", dim: true },
];
for (const c of CASES) for (const action of ["option", "check"]) await step(`${c.name} / ${action}`, async () => {
  const { ctx, page } = await open(c.phone ? { viewport: { width: 390, height: 844 }, touch: true } : c.hybrid ? { touch: true, init: HY } : {});
  try {
    if (action === "option") {
      if (c.pre === "mouse") await clickAt(page, await center(page, "#blocks")); else if (c.pre === "touch") await tapAt(page, await center(page, "#blocks"));
    } else {
      if (c.pre === "mouse") await clickOpt(page); else if (c.pre === "touch") await tapAt(page, await center(page, "#q .opt"));
      else { await page.locator("#q .opt").first().focus(); await page.keyboard.press("1"); }
      await page.waitForFunction(() => document.querySelector("#q .opt")?.getAttribute("aria-checked") === "true", null, { timeout: 800 });
    }
    await page.locator("#q .opt").nth(1).focus();
    const sel = action === "option" ? "#q .opt" : "#mcGo", pt = await center(page, sel), d0 = page.dataReqs.length, r0 = await ret(page), t0 = r0.t;
    assert.equal(r0.reentry, c.dim, "dim class at return");
    const tAct = await page.evaluate(() => performance.now()), blocked = c.act === "touch"; let dt = 0;
    if (c.act === "touch") await tapAt(page, pt);
    else await clickAt(page, pt, c.dim ? async () => assert.equal(await page.evaluate(() => document.documentElement.classList.contains("reentry")), false, "mouse pointerdown clears dim") : null);
    if (!blocked) {
      await page.waitForFunction(a => a === "option" ? document.querySelector("#q .opt")?.getAttribute("aria-checked") === "true" : window.__posts > 0, action, { timeout: 1000 });
      dt = await page.evaluate(() => performance.now()) - tAct;
      assert.ok(dt < 1000, `mouse works at once (${Math.round(dt)} ms)`);
    }
    const s = await at400(page, t0), dim400 = c.dim && c.act === "touch", op400 = dim400 ? 0.55 : 1;
    assert.equal(page.dataReqs.length, d0, "return refetched question data"); assert.equal(s.reentry, dim400, "dim at 400 ms: " + JSON.stringify(s));
    assert.ok(Math.abs(s.opacity - op400) <= 0.02, `opacity at 400 ms is ${op400}: ` + JSON.stringify(s));
    assert.equal(action === "option" ? s.checked : s.posts, blocked ? (action === "option" ? false : 0) : (action === "option" ? true : 1), JSON.stringify(s)); if (blocked) assert.equal(s.active, "b", "swallowed tap leaves focus: " + JSON.stringify(s));
    if (blocked) {
      const ok = action === "option" ? () => page.evaluate(() => document.querySelector("#q .opt")?.getAttribute("aria-checked") === "true") : () => page.evaluate(() => window.__posts > 0);
      const elapsed = (await firstTap(page, pt, ok, t0)) - t0;
      assert.ok(elapsed >= 1400 && elapsed <= 1800, `first working tap at ${Math.round(elapsed)} ms (want 1400-1800)`);
      await waitOpacity(page, 1);
      assert.equal((await state(page)).reentry, false, "dim class cleared after guard");
      dt = elapsed;
    }
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
    console.log("     ", `opacity=${s.opacity} dim=${s.reentry} checked=${s.checked} posts=${s.posts} ms=${Math.round(dt)}`);
  } finally { await ctx.close(); }
});
for (const [name, c] of [["desktop keyboard", { pre: "mouse" }], ["phone keyboard", { phone: true, pre: "touch" }]]) await step(name, async () => {
  const { ctx, page } = await open(c.phone ? { viewport: { width: 390, height: 844 }, touch: true } : {});
  try {
    if (c.pre === "mouse") await clickAt(page, await center(page, "#blocks")); else await tapAt(page, await center(page, "#blocks"));
    await page.locator("#q .opt").first().focus();
    const r = await ret(page), t0 = r.t;
    assert.equal(r.reentry, !!c.phone, "dim before keyboard");
    await page.keyboard.press("2");
    await page.waitForFunction(() => document.querySelectorAll("#q .opt")[1]?.getAttribute("aria-checked") === "true", null, { timeout: 400 });
    await page.locator("#mcGo").focus(); await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__posts > 0, null, { timeout: 1000 });
    const dt = await page.evaluate(() => performance.now()) - t0;
    assert.ok(dt < 1000, `keyboard works at once (${Math.round(dt)} ms)`); assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close(); }
});
await step("second return inside 1.5 s restarts a full 1.5 s", async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, touch: true });
  try {
    await tapAt(page, await center(page, "#blocks"));
    await page.locator("#q .opt").nth(1).focus();
    const pt = await center(page, "#q .opt"), r0 = await ret(page);
    await page.waitForFunction(t => performance.now() - t >= 700, r0.t, { timeout: 1500 });
    const r1 = await ret(page);
    assert.equal(r1.reentry, true, "second return re-arms dim");
    const doneAt = await firstTap(page, pt, () => page.evaluate(() => document.querySelector("#q .opt")?.getAttribute("aria-checked") === "true"), r1.t);
    const elapsed = doneAt - r1.t;
    assert.ok(elapsed >= 1400 && elapsed <= 1800, `full guard after second return: ${Math.round(elapsed)} ms`); await waitOpacity(page, 1); assert.equal((await state(page)).reentry, false, "dim cleared after second guard");
    assert.deepEqual(page.errs, [], "page errors: " + page.errs.join("; "));
  } finally { await ctx.close(); }
});

await browser.close(); srv.kill();
console.log(failures ? `reentry: ${failures} FAIL` : "reentry: all ok");
process.exit(failures ? 1 : 0);
