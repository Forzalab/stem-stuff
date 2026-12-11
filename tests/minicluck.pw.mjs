// minicluck.js (DESIGN-v3 §4, Tony #13 + #25.4): the tiny Cluck on a sub-step, driven through its lab (design/mini-lab.html?live, /mini stubbed
// here by page.route). Open: the page dims but the stem and the student's work stay clear; a chip tap sends its text; the type-in box sends;
// the reply is an OpenUI Lang program drawn by views.js, the model's raw HTML stays text; X / Esc close it (mini_dismiss), focus back on the step;
// inside a 360 viewport, no sideways scroll.
//   python3 serve.py 8830 & node tests/minicluck.pw.mjs http://localhost:8830
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.argv[2] || "http://localhost:8830";

const PROG = 'root = View([a])\na = Text("<img src=x onerror=window.pwned=1> **Which way** does the friction push?")';
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  const sent = [];
  let holdMini = null, failMini = false;   // E-TEST-33: a held /mini stays pending until the test releases it; failMini answers its release with a 500
  await page.route("**/mini", async r => { sent.push(JSON.parse(r.request().postData() || "{}")); if (holdMini) await holdMini; if (failMini) { failMini = false; r.fulfill({ status: 500, contentType: "text/plain", body: "no" }); } else r.fulfill({ status: 200, contentType: "text/plain", body: PROG }); });
  await page.goto(BASE + "/client/labs/mini-lab.html?live");
  const mini = () => page.$$eval(".ai-box .pop.mini", ps => ps.length);
  const at = sel => page.$eval(sel, el => { const b = el.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return el.contains(t) ? "clear" : t.className; });
  /* a bounded wait on what the fake /mini recorded (50 ms steps), never a fixed sleep */
  const until = async (get, tries = 60) => { for (let i = 0; i < tries; i++) { const v = get(); if (v) return v; await new Promise(r => setTimeout(r, 50)); } return null; };

  await step("open: a tiny Cluck on the step, the page dims, the stem and the student's work stay clear", async () => {
    assert.equal(await mini(), 0, "lazy");
    await page.click("#open");
    assert.equal(await mini(), 1);
    assert.equal(await page.$eval(".pop.mini", p => p.dataset.variant), "mini");
    assert.equal(await page.$$eval(".dim", d => d.length), 1, ".dim on the page");
    assert.equal(await at("#stem"), "clear", "stem undimmed");
    assert.equal(await at("#work"), "clear", "student work undimmed");
    assert.match(await at("#other"), /\bdim\b/, "the rest of the page is under the dim");
    assert.ok((await page.$$eval(".pop.mini .mini-chip", c => c.length)) >= 2, "2-3 chips");
    assert.ok(await page.$(".pop.mini input, .pop.mini textarea"), "a type-in box");
  });
  await step("a chip tap sends its text; the OpenUI Lang reply renders, raw HTML stays text", async () => {
    const chip = await page.$eval(".pop.mini .mini-chip", c => c.textContent);
    await page.click(".pop.mini .mini-chip");
    await page.waitForSelector(".pop.mini .vw p");
    assert.equal(sent.at(-1).text, chip);
    assert.equal(sent.at(-1).code, "PHYS_LAB1", "the caller's context rides along");
    const r = await page.$eval(".pop.mini", p => [p.querySelector(".vw p").textContent, !!p.querySelector("img"), p.querySelector(".vw p b")?.textContent]);
    assert.deepEqual(r, ["<img src=x onerror=window.pwned=1> Which way does the friction push?", false, "Which way"]);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
  });
  await step("the type-in box sends what the student typed", async () => {
    await page.fill(".pop.mini .mini-in", "it pushes back?");
    await page.press(".pop.mini .mini-in", "Enter");
    await until(() => sent.length >= 2);   // the page's own POST /mini (route-recorded)
    assert.equal(sent.at(-1).text, "it pushes back?");
    assert.equal(await mini(), 1, "still open");
  });
  await step("E-TEST-33: while /mini is pending the mini-wait cue shows", async () => {
    let free; holdMini = new Promise(res => free = res);
    await page.fill(".pop.mini .mini-in", "hold on, please");
    await page.press(".pop.mini .mini-in", "Enter");
    await page.waitForSelector(".pop.mini .mini-r.mini-wait", { timeout: 2000 });   // the cue while the reply is still out
    assert.equal(await page.$eval(".pop.mini .mini-r.mini-wait", r => r.textContent), "…");
    assert.equal(await page.$$eval(".pop.mini .mini-wait", x => x.length), 1);
    free(); holdMini = null;
    await page.waitForSelector(".pop.mini .vw p");
  });
  await step("E-TEST-33: the mini-wait cue clears once the reply lands, and once the error lands", async () => {
    assert.equal(await page.$$eval(".pop.mini .mini-wait", x => x.length), 0, "the reply landed: no cue left");
    let free; holdMini = new Promise(res => free = res); failMini = true;
    await page.fill(".pop.mini .mini-in", "and if it fails?");
    await page.press(".pop.mini .mini-in", "Enter");
    await page.waitForSelector(".pop.mini .mini-r.mini-wait", { timeout: 2000 });
    free(); holdMini = null;
    await page.waitForFunction(() => document.querySelector(".pop.mini .mini-r")?.textContent === "Quantum ducks just made a mess.", null, { timeout: 2000 });
    assert.equal(await page.$$eval(".pop.mini .mini-wait", x => x.length), 0, "the error landed: no cue left");
  });
  await step("fits a 360 viewport: 16px edges, no sideways scroll", async () => {
    const r = await page.$eval(".pop.mini", p => { const b = p.getBoundingClientRect(); return [Math.round(b.left) >= 16, Math.round(b.right) <= innerWidth - 16, document.documentElement.scrollWidth <= innerWidth]; });
    assert.deepEqual(r, [true, true, true]);
  });
  await step("Esc closes it: no dim, focus back on the step, mini_dismiss logged", async () => {
    await page.keyboard.press("Escape");
    await page.waitForSelector(".pop.mini", { state: "detached", timeout: 2000 });   // it leaves after its 100 ms exit (at once under reduced motion)
    await page.waitForSelector(".dim", { state: "detached", timeout: 2000 });        // the dim goes in minicluck done(), a tick after the popover node
    assert.equal(await mini(), 0);
    assert.equal(await page.$$eval(".dim", d => d.length), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), "s2");
    assert.deepEqual(await page.evaluate(() => window.ev.filter(e => e[0] === "mini_dismiss").map(e => e[1].how)), ["esc"]);
  });
  await step("X closes it too", async () => {
    await page.click("#open");
    await page.click(".pop.mini .mini-x");
    await page.waitForSelector(".pop.mini", { state: "detached", timeout: 2000 });
    assert.equal(await mini(), 0);
    assert.equal(await page.$$eval(".dim", d => d.length), 0);
    assert.deepEqual(await page.evaluate(() => window.ev.filter(e => e[0] === "mini_dismiss").map(e => e[1].how)), ["esc", "x"]);
  });
  await step("no page errors", async () => assert.deepEqual(errs, []));
} finally { await browser.close(); }
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
