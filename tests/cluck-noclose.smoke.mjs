// NO-CLOSE smoke (Tony Nov 30): Cluck's column never closes on desktop (html.side). At 1280:
//   no close control in the DOM (#cluck .cl-x, #clBack); Escape leaves the sheet and the column up; the sash dragged fully right
//   keeps Cluck's column >= the 320px floor (no html.cl-gone, no folded column). Sugar (the permanent box) + diet (a sheet opened
//   through stemClOpen, where the old X / Escape / sash-dismiss paths were still live). Phones keep the X: tests/cluck-permanent.pw.mjs @phone.
// Own serve.py + uploaded bank.   node tests/cluck-noclose.smoke.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { settled } from "./lib/wait.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? process.argv[2] : "8897", BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(join(tmpdir(), "noclose-")), banks = join(tmp, "banks");
mkdirSync(banks);
const txt = md => [{ type: "text", md }];
const PROB = { code: "CALC1_NC1", title: "No close", type: "mc", shuffle: false,
  body: txt("A 2.0 kg block starts from rest and slides 3.0 m down a frictionless ramp tilted at 30 degrees. How fast is it moving at the bottom?"), correct: "a",
  choices: ["5.4 m/s", "2.7 m/s", "7.7 m/s", "9.8 m/s"].map((md, i) => ({ id: "abcd"[i], md })) };
writeFileSync(join(banks, "BANK_NC1.json"), JSON.stringify({ v: 20261022, problems: [PROB] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), PORT], { env: { ...process.env, STEM_BANKS: banks, STEM_TRIES: join(tmp, "tries.json"), CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 900)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(diet) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ } });
  if (diet) await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/#BANK_NC1");
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await settled(page);
  if (!diet) await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 5000 });   // the permanent box opens by itself
  else {
    await page.evaluate(() => window.stemClOpen("explain", null, false));                          // diet: the sheet is the live dismiss path on main
    await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 5000 });
  }
  await settled(page, "#cluck");
  return page;
}
const state = page => page.evaluate(() => {
  const vis = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none"; };
  const w = document.querySelector("#work").getBoundingClientRect();
  return { side: document.documentElement.classList.contains("side"), gone: document.documentElement.classList.contains("cl-gone"),
    open: window.stemCluckOpen(), box: vis("#cluck"), work: vis("#work"), workW: Math.round(w.width), sash: vis("#sash"),
    x: document.querySelectorAll("#cluck .cl-x").length, xShown: [...document.querySelectorAll("#cluck .cl-x")].some(e => e.getClientRects().length > 0),
    back: document.querySelectorAll("#clBack").length };
});
const noClose = s => {
  assert.ok(s.side && s.box && s.open, "the sheet is open on desktop: " + JSON.stringify(s));
  assert.equal(s.x, 0, "no close control in the DOM at 1280: " + JSON.stringify(s));
  assert.equal(s.back, 0, "no Show him return row: " + JSON.stringify(s));
};

await step("1280 sugar: no X / no return row in the DOM; Escape keeps the column", async () => {
  const page = await open(false);
  noClose(await state(page));
  await page.keyboard.press("Escape"); await settled(page);
  const s = await state(page);
  assert.ok(s.open && s.box && s.work && s.workW > 0 && !s.gone, "Escape keeps Cluck and the column: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 diet: no X / no return row; Escape keeps the sheet and the column", async () => {
  const page = await open(true);
  noClose(await state(page));
  await page.keyboard.press("Escape"); await settled(page);
  const s = await state(page);
  assert.ok(s.open && s.box && s.work && s.workW > 0 && !s.gone, "Escape keeps the sheet and the column: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 diet: the sash dragged fully right leaves Cluck >= 320px (no fold)", async () => {
  const page = await open(true);
  const b = await page.locator("#sash").boundingBox();
  assert.ok(b && b.width > 0, "the sash is on screen: " + JSON.stringify(b));
  const y = b.y + Math.min(200, b.height / 2), x0 = b.x + b.width / 2;
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + (1280 - 10 - x0) * i / 12, y);
  await page.mouse.up(); await settled(page);
  const s = await state(page);
  assert.ok(s.work && s.workW >= 320, "Cluck's column >= 320 after a fully-right drag: " + JSON.stringify(s));
  assert.ok(!s.gone && s.open, "the column and the sheet stay: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill();
console.log(failures ? `${failures} FAILED` : "cluck-noclose smoke: all ok");
process.exit(failures ? 1 : 0);
