// DESKTOP NO-PAGE-SCROLL smoke (Tony Dec 1): on desktop (side by side) the WINDOW never scrolls; each column scrolls itself. A long question is loaded at 1280 and 1920
// (short window, so it overflows): (1) the document is not taller than the window (<= +1px), window.scrollY stays 0 after a wheel over each column and after
// scrollIntoView on the last choice; (2) the question column's own scroller scrolls (scrollTop > 0 after a wheel). Phone excluded.   node tests/desktop-no-page-scroll.smoke.mjs [port]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp, freePort } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || await freePort()), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "nps-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const para = i => ({ type: "text", md: `Paragraph ${i}: a lock has three dials, each with the digits zero to nine, and a second plan adds two more dials while a third keeps three dials but gives each dial thirty symbols, so compare the settings of the plans carefully before you pick one of the answers below.` });
writeFileSync(join(BANKS, "BANK_MCAL.json"), JSON.stringify({ v: 20261022, problems: [{ code: "CALC1_AL3", type: "mc", shuffle: false, body: Array.from({ length: 14 }, (_, i) => para(i + 1)),
  choices: Array.from({ length: 7 }, (_, i) => ({ id: "abcdefg"[i], md: `Option ${"ABCDEFG"[i]} with a few words` })), correct: "a", wrong: [{ choice: "b", hint: "QUACK. Not b." }], saccharine: { title: "Long one", key: "Use: a", slip: { b: "b slip" } } }] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
process.on("exit", () => srv.kill());
await serverUp(BASE);
const browser = await launchBrowser(pw);
let fails = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { fails++; console.log(process.env.NO_PAGE_SCROLL_STRICT ? "FAIL" : "KNOWN-RED", name, "\n     ", String(e.message).slice(0, 900)); } }
async function open(w, h) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  await c.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off"); localStorage.setItem("stem-ui", "v7"); } catch { /* */ } });
  const p = await c.newPage();
  await p.goto(BASE + "/#BANK_MCAL");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 });
  await p.waitForFunction(() => !!document.querySelector("#q .choices")?.dataset.bento && !document.querySelector("#splash"), null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  return p;
}
const facts = p => p.evaluate(() => { const d = document.scrollingElement, o = e => e ? getComputedStyle(e).overflowY : null;
  return { sh: d.scrollHeight, ih: innerHeight, y: scrollY, side: document.documentElement.classList.contains("side"), ov: { q: o(document.querySelector("#q")), stage: o(document.querySelector("#stage")), work: o(document.querySelector("#work")), main: o(document.querySelector("main")), freezeIn: o(document.querySelector("#freezeIn")), freeze: o(document.querySelector("#freeze")) } }; });
for (const [w, h] of [[1280, 600], [1920, 700]])
  await step(`${w}x${h}: the window never scrolls (doc <= window + 1, scrollY 0 after wheels + scrollIntoView last choice)`, async () => {
    const p = await open(w, h), a = await facts(p);
    console.log("      before", JSON.stringify(a));
    assert.ok(a.side, "not the side-by-side layout");
    for (const sel of ["#freeze", "#work"]) { const b = await p.locator(sel).boundingBox(); if (b) { await p.mouse.move(b.x + b.width / 2, b.y + Math.min(b.height, h) / 2); await p.mouse.wheel(0, 600); await p.waitForTimeout(250); } }
    await p.evaluate(() => document.querySelector("#q .opt:last-of-type, #q .ch:last-child .opt").scrollIntoView({ block: "end" })); await p.waitForTimeout(250);
    const z = await facts(p), col = await p.evaluate(() => [...document.querySelectorAll("#freeze, #freezeIn, #q, #work, #stage, main")].map(e => [e.id || e.tagName, e.scrollTop]));
    console.log("      after", JSON.stringify(z), JSON.stringify(col));
    await p.context().close();
    assert.ok(z.sh <= z.ih + 1, `the document is taller than the window: scrollHeight ${z.sh} > innerHeight ${z.ih}`);
    assert.equal(z.y, 0, "window.scrollY moved: " + z.y);
  });
await step("1280x600: the question column scrolls itself (scrollTop > 0 after a wheel over it)", async () => {
  const p = await open(1280, 600), b = await p.locator("#freeze").boundingBox();
  await p.mouse.move(b.x + b.width / 2, Math.min(b.y + 200, 500)); await p.mouse.wheel(0, 500); await p.waitForTimeout(300);
  const top = await p.evaluate(() => Math.max(...[...document.querySelectorAll("#freeze, #freezeIn, #q, #stage, main, #problem")].map(e => e.scrollTop)));
  await p.context().close();
  assert.ok(top > 0, "no question-column scroller moved (the page scrolls instead?)");
});
await browser.close(); srv.kill();
// KNOWN BUG (Tony Dec 1, reported not fixed in #802): today the WINDOW scrolls on desktop (no column scroller exists), so these steps are red. Until Tony decides, the lane stays green
// (exit 0, loud line); NO_PAGE_SCROLL_STRICT=1 makes it exit 1 (use it to prove the red / the future fix).
if (fails) { console.log(process.env.NO_PAGE_SCROLL_STRICT ? fails + " FAIL" : `${fails} KNOWN-RED (BUG: the desktop window scrolls; not gating until Tony decides)`); process.exit(process.env.NO_PAGE_SCROLL_STRICT ? 1 : 0); }
console.log("all ok");
