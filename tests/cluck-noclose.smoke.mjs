// NO-CLOSE smoke (Tony Nov 30): on desktop (html.side) NO user path closes Cluck's column, in sugar AND diet; phones unchanged.
//   1280 sugar: no close control in the DOM (red-first); Escape is a guard (main already kept the sugar box open).
//   1280 sugar -> diet: the mode flip through the code bar (DIET_<code>) keeps the sheet, the box and the column open.
//   1280 diet:  no X / no return row; Escape keeps the sheet and the column; #qlistBtn closes the list, not Cluck; no #qback;
//              the strip drawer's Escape closes the drawer while Cluck stays (the stale stemCluckModal signal).
//   1280/900 (v7) + 721 (old look, TQ-654228) diet: the sash dragged fully right leaves Cluck's column >= 320px; 721 is the JS floor (the test drops the CSS backstop in-page).
//   1280->721 diet: a desktop resize with no drag re-applies the floor (Cluck >= 320); a full-left drag leaves the question >= 300px at both widths.
//   390 diet: a finger drag to the top keeps the old 6% phone floor (the question tile never folds mid-drag).
//   1280 diet first paint: --r is the 3/5 default (0.6) before any interaction; 721 with the CSS backstops has no sideways scroll.
// Own serve.py + fixture bank.   node tests/cluck-noclose.smoke.mjs [port]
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
const PROB = { code: "CALC1_NC1", title: "No close", type: "mc", shuffle: false, wish: true,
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
async function open({ diet = false, width = 1280, record = false, col = 0, ui = "v7" } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: "block", ui });
  if (col) await ctx.addInitScript(v => { addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("--col", v + "px")); }, col);   // test page only: a narrow main
  if (record) await ctx.addInitScript(() => { window.__rs = []; try {
    new MutationObserver(() => { const v = document.documentElement.style.getPropertyValue("--r"); if (v && window.__rs.at(-1) !== v) window.__rs.push(v); })
      .observe(document, { attributes: true, subtree: true, attributeFilter: ["style"] });
  } catch { /* */ } });
  await ctx.addInitScript(() => { try {
    localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    localStorage.setItem("stem-wish", JSON.stringify([0, 0, 0, 0, 0].map(() => Date.now())));   // the prefetch cap: a wrong answer keeps the chip, no /explain call
  } catch { /* */ } });
  if (diet) await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(BASE + "/#BANK_NC1");
  await page.waitForFunction(() => !document.getElementById("splash") && !!(window.stemBank && window.stemBank.code) && /^#CALC1_/.test(location.hash) && !document.getElementById("freeze").hidden, null, { timeout: 10000 });
  await settled(page);
  if (!diet) await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 5000 });   // the permanent sugar box opens by itself
  return page;
}
async function cluckOpen(page) {
  await page.evaluate(() => window.stemClOpen("explain", null, false));
  await page.waitForFunction(() => window.stemCluckOpen(), null, { timeout: 5000 });
  await settled(page, "#cluck");
}
const state = page => page.evaluate(() => {
  const vis = s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none"; };
  const w = document.querySelector("#work").getBoundingClientRect(), d = document.querySelector(".vdrawer:not([hidden])");
  const q = document.querySelector("#freeze").getBoundingClientRect();
  return { side: document.documentElement.classList.contains("side"), gone: document.documentElement.classList.contains("cl-gone"),
    open: window.stemCluckOpen(), box: vis("#cluck"), work: vis("#work"), workW: Math.round(w.width), qW: Math.round(q.width), sash: vis("#sash"),
    x: document.querySelectorAll("#cluck .cl-x").length, xShown: [...document.querySelectorAll("#cluck .cl-x")].some(e => e.getClientRects().length > 0),
    back: document.querySelectorAll("#clBack").length,
    qback: vis("#qback"), list: !!document.querySelector("#qlist") && !document.querySelector("#qlist").hidden,
    drawer: !!d && d.getClientRects().length > 0 };
});
const noClose = s => {
  assert.ok(s.side && s.box && s.open, "the sheet is open on desktop: " + JSON.stringify(s));
  assert.equal(s.x, 0, "no close control in the DOM at 1280: " + JSON.stringify(s));
  assert.equal(s.xShown, false, "no visible close control at 1280: " + JSON.stringify(s));
  assert.equal(s.back, 0, "no Show him return row: " + JSON.stringify(s));
};
const dragRight = async (page, width) => {
  const b = await page.locator("#sash").boundingBox();
  assert.ok(b && b.width > 0, "the sash is on screen: " + JSON.stringify(b));
  const y = b.y + Math.min(200, b.height / 2), x0 = b.x + b.width / 2;
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + (width - 10 - x0) * i / 12, y);
  await page.mouse.up(); await settled(page);
};
const dragLeft = async (page) => {
  const b = await page.locator("#sash").boundingBox();
  assert.ok(b && b.width > 0, "the sash is on screen: " + JSON.stringify(b));
  const y = b.y + Math.min(200, b.height / 2), x0 = b.x + b.width / 2;
  await page.mouse.move(x0, y); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + (10 - x0) * i / 12, y);
  await page.mouse.up(); await settled(page);
};

await step("1280 sugar: no close control in the DOM (red); Escape stays (guard)", async () => {
  const page = await open();
  noClose(await state(page));
  await page.keyboard.press("Escape"); await settled(page);
  const s = await state(page);
  assert.ok(s.open && s.box && s.work && s.workW > 0 && !s.gone, "Escape guard: Cluck and the column stay: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 sugar -> diet: the mode flip keeps Cluck's sheet open", async () => {
  const page = await open();
  let s = await state(page);
  assert.ok(s.side && s.open && s.box, "sugar: the sheet is open: " + JSON.stringify(s));
  await page.evaluate(() => { document.querySelector("#code").value = "DIET_CALC1_NC1"; document.querySelector("#entry").requestSubmit(); });   // the app's own mode flip (the bar may be folded: no typing)
  await settled(page);
  await page.waitForFunction(() => document.cookie.includes("stem-mode=diet"), null, { timeout: 5000 });
  await settled(page);
  s = await state(page);
  assert.ok(s.open && s.box && s.work, "diet flip: the sheet, the box and the column stay: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 diet: no X / no row; Escape keeps the sheet and the column", async () => {
  const page = await open({ diet: true });
  await cluckOpen(page);
  noClose(await state(page));
  await page.keyboard.press("Escape"); await settled(page);
  const s = await state(page);
  assert.ok(s.open && s.box && s.work && s.workW > 0 && !s.gone, "Escape keeps the sheet and the column: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 diet: no #qback; #qlistBtn closes the list, never Cluck", async () => {
  const page = await open({ diet: true });
  await page.click("#qlistBtn");
  await page.waitForFunction(() => !document.querySelector("#qlist").hidden, null, { timeout: 3000 });
  await cluckOpen(page);
  let s = await state(page);
  assert.ok(s.open && s.list, "Cluck and the list are open: " + JSON.stringify(s));
  assert.equal(await page.evaluate(() => document.querySelectorAll("#qback").length), 0, "no in-app Back button");
  await page.evaluate(() => document.querySelector("#qlistBtn").click()); await settled(page);
  s = await state(page);
  assert.ok(s.open && s.box && !s.gone, "#qlistBtn leaves Cluck open: " + JSON.stringify(s));
  assert.equal(s.list, false, "#qlistBtn closed the list: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await step("1280 diet, old look: the strip drawer's Escape closes the drawer, Cluck stays", async () => {   // v7 has no strip drawer
  const page = await open({ ui: "off" });                                     // sugar first: the verdict drawer needs its chip
  await page.click('.opt[data-id="b"]'); await page.click('.ch[data-id="b"] .send');
  await page.waitForFunction(() => { const d = document.querySelector(".vdrawer:not([hidden])"); return !!d && d.getClientRects().length > 0; }, null, { timeout: 5000 });
  await page.evaluate(() => { document.cookie = "stem-mode=diet; Path=/; SameSite=Lax"; document.cookie = "stem-mode-v=2; Max-Age=31536000; Path=/; SameSite=Lax"; });   // the drawer is still up; Cluck re-opens as diet (perm false)
  await cluckOpen(page);
  let s = await state(page);
  assert.ok(s.drawer && s.open, "drawer and diet Cluck both open: " + JSON.stringify(s));
  await page.keyboard.press("Escape"); await settled(page);
  s = await state(page);
  assert.equal(s.drawer, false, "Escape closed the strip drawer: " + JSON.stringify(s));
  assert.ok(s.open && s.box && !s.gone, "Cluck stayed open: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* v7 keeps empty strips of 8% at both sides, so under about 830px its two columns are smaller than their floors: LIVE BUG TQ-654228.
   Until it is cured: 721 on the old look, 900 on v7. The cure puts 721 back on v7. */
const NARROW = [[1280, "v7"], [900, "v7"], [721, "off"]];
for (const [width, ui] of NARROW) {
  await step(`${width} diet${ui === "off" ? ", old look" : ""}: the sash dragged fully right leaves Cluck >= 320px (no fold)`, async () => {
    const page = await open({ diet: true, width, ui });
    await cluckOpen(page);
    await page.evaluate(() => document.documentElement.style.setProperty("--col-min", "0px"));   // test page only: isolate the JS floor from the CSS backstop
    await dragRight(page, width);
    const s = await state(page);
    assert.ok(s.work && s.workW >= 320, `Cluck's column >= 320 after a fully-right drag: ${JSON.stringify(s)}`);
    assert.ok(!s.gone && s.open, "the column and the sheet stay: " + JSON.stringify(s));
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
}

for (const [width, ui] of NARROW.slice(1)) await step(`1280->${width} diet${ui === "off" ? ", old look" : ""}: a desktop resize re-applies Cluck's floor (no drag)`, async () => {
  const page = await open({ diet: true, ui });
  await cluckOpen(page);
  await page.evaluate(() => document.documentElement.style.setProperty("--col-min", "0px"));   // test page only: the JS resize clamp is what is under test
  await page.setViewportSize({ width, height: 800 });
  await page.waitForFunction(() => document.querySelector("#work").getBoundingClientRect().width >= 320, null, { timeout: 2000 });   // the step fails on timeout
  await settled(page);
  const s = await state(page);
  assert.ok(s.work && s.workW >= 320, `after 1280->${width} Cluck >= 320: ${JSON.stringify(s)}`);
  assert.ok(!s.gone && s.open, "the column and the sheet stay: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

for (const [width, ui] of NARROW) {
  await step(`${width} diet${ui === "off" ? ", old look" : ""}: a full-left drag leaves the question >= 300px (never the 52px strip)`, async () => {
    const page = await open({ diet: true, width, ui });
    await cluckOpen(page);
    await page.evaluate(() => document.documentElement.style.setProperty("--q-min", "0px"));    // test page only: isolate the JS question floor
    await dragLeft(page);
    const s = await state(page);
    assert.ok(s.qW >= 300, `question column >= 300 after a full-left drag: ${JSON.stringify(s)}`);
    assert.ok(!s.gone && s.open, "the column and the sheet stay: " + JSON.stringify(s));
    assert.deepEqual(page.errs, [], "no page errors");
    await page.context().close();
  });
}

/* round 5 (ask 5a): a phone finger drag to the top keeps the old 6% sliver; the question tile never folds mid-drag */
await step("390 diet: a drag to the top keeps the question above 0 (phone floor 6%)", async () => {
  const page = await open({ diet: true, width: 390 });
  await page.waitForSelector("#padFab", { state: "visible", timeout: 5000 });
  await page.click("#padFab");
  await page.waitForFunction(() => document.documentElement.classList.contains("mt"), null, { timeout: 3000 });
  await settled(page, "#work");
  const b = await page.locator("#sash").boundingBox();
  assert.ok(b && b.height > 0, "the sash is on screen: " + JSON.stringify(b));
  const x = b.x + b.width / 2, y0 = b.y + b.height / 2;
  await page.mouse.move(x, y0); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x, y0 + (6 - y0) * i / 12);
  const mid = await page.evaluate(() => ({ h: document.querySelector("#freeze").getBoundingClientRect().height,
    r: parseFloat(document.documentElement.style.getPropertyValue("--r")) }));
  await page.mouse.up(); await settled(page);
  assert.ok(mid.h > 0, "the question tile keeps height mid-drag: " + JSON.stringify(mid));
  assert.ok(mid.r >= 0.06 - 1e-6, "the phone drag floor is 6%: " + JSON.stringify(mid));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* round 5 (ask 5b): the first --r ever written at 1280 is the 3/5 default; every width class is on before the clamp reads main.
   --col is narrowed in the test page only: it makes the pre-side main (700) narrower than the side grid (1.7 x 700), the ordering bug's trigger */
await step("1280 first paint: --r is the 3/5 default (0.6), no interaction", async () => {
  const page = await open({ diet: true, record: true, col: 700 });
  const s = await page.evaluate(() => ({ side: document.documentElement.classList.contains("side"), r: parseFloat(document.documentElement.style.getPropertyValue("--r")),
    first: parseFloat((window.__rs || [])[0]) }));
  assert.ok(s.side, "html.side is on at 1280: " + JSON.stringify(s));
  assert.ok(Math.abs(s.first - 0.6) < 0.01, "the first paint is the 3/5 default: " + JSON.stringify(s));
  assert.ok(Math.abs(s.r - 0.6) < 0.01, "the settled ratio is the 3/5 default: " + JSON.stringify(s));
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

/* round 5 (ask 5c): the CSS backstops really fit at 721; 300 + 32 + 328 depends on main's padding and the scrollbar */
await step("721 diet: the CSS backstops keep the page inside the window (no sideways scroll)", async () => {
  const page = await open({ diet: true, width: 721 });
  await cluckOpen(page);
  await dragRight(page, 721);
  const s = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(s.sw <= s.cw, `no horizontal overflow at 721: ${JSON.stringify(s)}`);
  assert.deepEqual(page.errs, [], "no page errors");
  await page.context().close();
});

await browser.close(); srv.kill();
console.log(failures ? `${failures} FAILED` : "cluck-noclose smoke: all ok");
process.exit(failures ? 1 : 0);
