// No in-app back button (TOPBAR-SNAP): the old iOS-only #qback control was removed. The bank button #qlistBtn must look
// and work the same on iPhone Safari UA, Android Chrome UA, and desktop; the system browser Back is the only Back.
// Starts its own serve.py with a throwaway banks/ folder:   node tests/ios-back.pw.mjs [port] [shotDir]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";
import { settled } from "./lib/wait.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8827), BASE = `http://localhost:${PORT}`, SHOTS = process.argv[3] || "";
const TMP = mkdtempSync(join(tmpdir(), "iosback-")), BANKS = join(TMP, "banks");
const num = (code, answer, md) => ({ code, type: "num", answer, body: [{ type: "text", md }] });
const CODES = ["CALC1_N01", "CALC1_N02", "CALC1_N03", "CALC1_N04"];
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_IB12.json"), JSON.stringify({ v: 20261022, problems: CODES.map((c, i) => num(c, String(i + 2), `Back ${i + 1}: 1 + ${i + 1}`)) }));

const { qFresh } = await import("../client/pure_logic_modules/shuffle.mjs");
const SEED = Array.from({ length: 2000 }, (_, i) => "k" + i).find(s => qFresh(CODES, s).every((c, i) => c === CODES[i]));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = async (page, code, timeout = 8000) => {
  try {
    await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
      && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout });
  } catch { assert.fail(`wanted ${code}, page has ${await page.textContent("#pcode").catch(() => "?")} at ${page.url()}`); }
};
const pcode = page => page.textContent("#pcode");

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function phone({ ua = IOS, w = 390, h = 844, dpr = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, userAgent: ua, serviceWorkers: "block", hasTouch: true, isMobile: true, deviceScaleFactor: dpr });
  await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  await ctx.addInitScript(([s]) => {
    try { if (!localStorage.getItem("stem-q-BANK_IB12")) localStorage.setItem("stem-q-BANK_IB12", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 })); } catch { /* blocked */ }
    try { localStorage.setItem("stem-ob", "done"); } catch { /* */ }
  }, [SEED]);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => { errors.push(String(e)); console.log("pageerror", String(e).slice(0, 300)); });
  return { ctx, page, errors };
}
async function bankNormal(page) {
  const d = await page.evaluate(() => {
    const btn = document.querySelector("#qlistBtn"), ico = btn?.querySelector(".ico"), name = document.querySelector("#qlistName");
    const r = btn?.getBoundingClientRect();
    return {
      qback: document.querySelectorAll("#qback").length, btn: !!btn, w: r?.width || 0, h: r?.height || 0,
      icon: ico ? getComputedStyle(ico).display : null, label: name ? getComputedStyle(name).display : null,
      aria: btn?.getAttribute("aria-label"), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth
    };
  });
  assert.equal(d.qback, 0, "no #qback in the DOM");
  assert.ok(d.btn && d.w >= 44 && d.h >= 44, "bank button is a >= 44 target: " + JSON.stringify(d));
  assert.notEqual(d.icon, "none", "list icon is visible");
  assert.notEqual(d.label, "none", "bank label is visible");
  assert.equal(d.aria, "Question list");
  assert.ok(d.sw <= d.cw, `no horizontal scroll ${d.sw} > ${d.cw}`);
}

try {
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const { ctx, page, errors } = await phone({ w, h });
    await page.goto(BASE + "/#BANK_IB12");
    await opened(page, CODES[0]);
    await step(`${w}: iPhone UA: no #qback after Next; bank button normal; list and Prev work`, async () => {
      const from = await pcode(page);
      await page.click("#qnext"); await page.waitForFunction(c => document.querySelector("#pcode")?.textContent !== c, from, { timeout: 8000 });
      const to = await pcode(page); await opened(page, to);
      await bankNormal(page);
      await page.click("#qlistBtn"); await page.waitForSelector("#qlist:not([hidden])");
      assert.equal(await pcode(page), to, "opening the list keeps the question");
      await page.keyboard.press("Escape"); await page.waitForSelector("#qlist", { state: "hidden" });   // v7: the open list lies over its button
      await page.click("#qprev"); await opened(page, CODES[0]);
      assert.deepEqual(errors, [], "page errors");
    });
    if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/ios-bank-${w}.png` });
    }
    await ctx.close();
  }

  await step("Android UA: no #qback; bank button normal", async () => {
    const { ctx, page, errors } = await phone({ ua: ANDROID });
    await page.goto(BASE + "/#BANK_IB12"); await opened(page, CODES[0]);
    const was = await pcode(page); await page.click("#qnext"); await page.waitForFunction(c => document.querySelector("#pcode")?.textContent && document.querySelector("#pcode").textContent !== c, was, { timeout: 8000 });
    await bankNormal(page);
    assert.deepEqual(errors, [], "page errors");
    await ctx.close();
  });

  await step("desktop at a wide window: no #qback; bank button normal", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    await page.goto(BASE + "/#BANK_IB12"); await opened(page, CODES[0]);
    const was = await pcode(page); await page.click("#qnext"); await page.waitForFunction(c => document.querySelector("#pcode")?.textContent && document.querySelector("#pcode").textContent !== c, was, { timeout: 8000 });
    await bankNormal(page);
    await ctx.close();
  });

  await step("previous page is never reachable from an in-app Back control", async () => {
    const { ctx, page } = await phone();
    await page.goto("about:blank");
    await page.goto(BASE + "/#BANK_IB12"); await opened(page, CODES[0]);
    const was = await pcode(page); await page.click("#qnext"); await page.waitForFunction(c => document.querySelector("#pcode")?.textContent && document.querySelector("#pcode").textContent !== c, was, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.querySelectorAll("#qback").length), 0);
    assert.ok(page.url().startsWith(BASE), "still in the app");
    await ctx.close();
  });
} finally {
  await browser.close(); srv.kill();
}
console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
