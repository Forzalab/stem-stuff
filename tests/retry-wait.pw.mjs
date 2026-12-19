// The second try costs 10 s (Tony Nov 5; sugar, 2-try items): after the first wrong verdict the submit IS a CCW clock-sweep progress bar,
// disabled for 10 s (typed Check, choose-all Check); a single MC's live, un-picked options each drain 100% -> 0% (no ring). One neutral subtle tone, no blue (Tony Nov 5). Diet: no wait. Reload mid-wait: keeps the deadline (sessionStorage stem-wait). Reduced motion: no sweep.
// /check is answered by the test (route); page.clock moves Date / timers (CSS animations run in real time).
//   STEM_TODAY=2026-10-23 python3 serve.py 8813 &   then   STEM_TODAY=2026-10-23 node tests/retry-wait.pw.mjs http://localhost:8813
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { jump } from "./lib/clock.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const BASE = process.argv[2] || "http://localhost:8813";
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); }
}
const WRONG = { verdict: "wrong", triesLeft: 1 }, WRONG0 = { verdict: "wrong", triesLeft: 0 }, RIGHT = { verdict: "correct", triesLeft: 1 };
const graded = (page, n) => page.waitForFunction(k => window.__drill.state.tries.length >= k, n, { timeout: 5000 });

async function mk(b, { diet = false, reduced = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: reduced ? "reduce" : "no-preference" });
  if (diet) await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date("2026-10-23T12:00:00Z") });
  page.checks = 0; page.q = [];
  // the server saw the first wrong too, but only once a check was answered (a state with a wrong at open would start the wait before the first click)
  await page.route("**/state/*", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong: page.checks > 0 && r.request().url().endsWith("/" + page.sc) ? 1 : 0, done: false, gen: 0 }) }));
  await page.route("**/check", r => { page.checks++; r.fulfill({ contentType: "application/json", body: JSON.stringify(page.q.shift() || WRONG0) }); });
  return page;
}
async function open(page, code, q = "") {
  await page.goto(BASE + "/" + q + "#" + code);
  await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 8000 });
}
const CURFEW = '.stoast[data-kind="curfew"]';
const curfewState = page => page.evaluate(sel => {
  const t = document.querySelector(sel);
  if (!t) return null;
  const title = t.querySelector(".stoast-t"), n = t.querySelector(".stoast-n"), sr = t.querySelector(".sr-only");
  return { visible: t.classList.contains("on") && getComputedStyle(t).visibility !== "hidden",
    text: title ? title.textContent : null, sr: sr ? sr.textContent : null, n: n ? +n.textContent : null,
    cls: t.className, kind: t.dataset.kind };
}, CURFEW);
const curfewTxt = s => /^Retry after ([1-9]\d*)s, quack\.$/.exec(s || "");
const noAutoToast = async page => {
  assert.equal(await page.locator(CURFEW).isVisible(), false, "no curfew toast before an attempted answer");
};
const sweep = (page, sel) => page.$eval(sel, e => parseFloat(getComputedStyle(e, "::before").getPropertyValue("--sweep")) || 0);
const dis = (page, sel) => page.$eval(sel, e => e.getAttribute("aria-disabled"));
const label = (page, sel) => page.$eval(sel, e => e.getAttribute("aria-label"));
const ff = (page, ms) => jump(page, "fastForward", ms);   // frozen jump: a raw fastForward under CI load can be rewound by an in-flight real-time tick (bug class playwright-clock-race)
/* the option's current --drain (percent), read off the computed gradient's first colour stop (-1 = no gradient) */
const drain = (page, sel) => page.$eval(sel, e => { const m = /\)\s+([\d.]+)%/.exec(getComputedStyle(e).backgroundImage); return m ? parseFloat(m[1]) : -1; });
/* does the painted layer use the --action blue (#5aa9ff = rgb(90, 169, 255))? */
const blue = (page, sel, pseudo) => page.$eval(sel, (e, ps) => /90,\s*169,\s*255/.test(getComputedStyle(e, ps || null).backgroundImage), pseudo);

async function typedFirstWrong(page, code = "CALC1_T6B") {
  page.q = [WRONG, RIGHT]; page.sc = code;
  await open(page, code);
  await page.fill("#ans", "1"); await page.click("#ansGo"); await graded(page, 1);
}

const b = await launchBrowser(pw, { args: ["--no-sandbox"] });

await step("(a) typed num: wrong -> Check is a disabled CCW sweep for 10 s", async () => {
  const page = await mk(b); await typedFirstWrong(page);
  await noAutoToast(page);
  assert.equal(await dis(page, "#ansGo"), "true"); assert.match(await label(page, "#ansGo"), /^Check \(wait \d+ s\)$/);
  assert.ok(await page.$eval("#ansGo", e => e.classList.contains("waiting")), ".waiting");
  await page.waitForFunction(sel => { const e = document.querySelector(sel); if (!e) return false; const v = parseFloat(getComputedStyle(e, "::before").getPropertyValue("--sweep")) || 0; return v > 0 && v < 360; }, "#ansGo", { timeout: 5000 });
  const sw = await sweep(page, "#ansGo"); assert.ok(sw > 0 && sw < 360, "--sweep advances: " + sw);
  assert.equal(await page.$eval("#ansGo", e => getComputedStyle(e, "::before").transform !== "none"), true, "mirrored layer");
  assert.equal(await blue(page, "#ansGo", "::before"), false, "the sweep is the neutral tone, no --action blue");
  await page.fill("#ans", "2");                                   // typing stays allowed
  await ff(page, 5000);
  await page.click("#ansGo", { force: true }); await page.press("#ans", "Enter"); await page.waitForTimeout(200);   // keep: app timer 10 s retry wait holds (no /check may fire)
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  let cs = await curfewState(page); assert.ok(curfewTxt(cs.text), "the attempted answer pops the curfew toast: " + cs.text); assert.equal(cs.sr, cs.text, "sr text matches");
  assert.equal(page.checks, 1, "no /check at 5 s");
  await ff(page, 5100);
  await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });
  assert.equal(await dis(page, "#ansGo"), null, "enabled at 10 s"); assert.equal(await label(page, "#ansGo"), "Check answer");
  await page.click("#ansGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await page.context().close();
});

await step("(b) choose-all: Check is the sweep", async () => {
  const page = await mk(b); page.q = [WRONG, RIGHT];
  await open(page, "CSCI26_A7K");
  const o = await page.$$("#q .opt"); await o[0].click(); await page.click("#mcGo"); await graded(page, 1);
  await noAutoToast(page);
  assert.equal(await dis(page, "#mcGo"), "true"); assert.match(await label(page, "#mcGo"), /^Check \(wait \d+ s\)$/);
  await page.waitForFunction(sel => { const e = document.querySelector(sel); return !!e && (parseFloat(getComputedStyle(e, "::before").getPropertyValue("--sweep")) || 0) > 0; }, "#mcGo", { timeout: 5000 }); assert.ok(await sweep(page, "#mcGo") > 0, "--sweep advances");
  await ff(page, 5000); await page.click("#mcGo", { force: true }); await page.waitForTimeout(200);   // keep: app timer 10 s retry wait holds (no /check may fire)
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  let cs = await curfewState(page); assert.ok(curfewTxt(cs.text), "the attempted check pops the curfew toast: " + cs.text); assert.equal(cs.sr, cs.text);
  assert.equal(page.checks, 1, "no /check at 5 s");
  await ff(page, 5100); await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });
  assert.equal(await dis(page, "#mcGo"), null);
  await page.click("#mcGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await page.context().close();
});

await step("(c) single MC: options ignore taps for 10 s; each live un-picked option drains 100% -> 0%, no ring", async () => {
  const page = await mk(b); page.q = [WRONG, RIGHT];
  await open(page, "CALC1_X2P");
  const live = () => page.$$("#q .opt:not(:disabled)");
  let o = await live(); await o[0].click(); await page.click("#q .ch:has(.opt[aria-checked=true]) .send"); await graded(page, 1);
  await noAutoToast(page);
  assert.equal(await page.$eval("#q .choices", e => getComputedStyle(e, "::before").content), "none", "no ring on .choices");
  await page.waitForFunction(sel => { const e = document.querySelector(sel); if (!e) return false; const m = /\)\s+([\d.]+)%/.exec(getComputedStyle(e).backgroundImage); const v = m ? parseFloat(m[1]) : -1; return v > 0 && v < 100; }, "#q .opt:not(:disabled)", { timeout: 5000 });
  const d0 = await drain(page, "#q .opt:not(:disabled)"); assert.ok(d0 > 0 && d0 < 100, "--drain is falling: " + d0);
  assert.equal(await page.$eval("#q .opt:disabled", e => getComputedStyle(e).backgroundImage), "none", "the struck wrong pick shows no drain");
  assert.equal(await blue(page, "#q .opt:not(:disabled)"), false, "the drain is the neutral tone, no --action blue");
  await page.waitForFunction(([sel, prev]) => { const e = document.querySelector(sel); if (!e) return false; const m = /\)\s+([\d.]+)%/.exec(getComputedStyle(e).backgroundImage); return !!m && parseFloat(m[1]) < prev; }, ["#q .opt:not(:disabled)", d0], { timeout: 5000 }); const d1 = await drain(page, "#q .opt:not(:disabled)"); assert.ok(d1 < d0, `drains (CSS animations run in real time): ${d0} -> ${d1}`);
  o = await live(); assert.equal(await o[0].getAttribute("aria-disabled"), "true");
  await ff(page, 5000); await o[0].click({ force: true }); await o[0].focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(200);   // keep: app timer 10 s retry wait holds (a tap at 5 s selects nothing)
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  let cs = await curfewState(page); assert.ok(curfewTxt(cs.text), "the blocked tap/Enter pops the curfew toast: " + cs.text); assert.equal(cs.sr, cs.text);
  assert.equal(await page.locator("#q .opt[aria-checked=true]").count(), 0, "a tap at 5 s selects nothing"); assert.equal(page.checks, 1);
  await ff(page, 5100);
  await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });
  o = await live(); assert.equal(await o[0].getAttribute("aria-disabled"), null);
  assert.equal(await page.$eval("#q .opt:not(:disabled)", e => getComputedStyle(e).backgroundImage), "none", "the drain is gone at 10 s");
  await o[0].click(); await page.click("#q .ch:has(.opt[aria-checked=true]) .send"); await graded(page, 2); assert.equal(page.checks, 2);
  await page.context().close();
});

await step("(d) diet mode: no wait", async () => {
  const page = await mk(b, { diet: true }); await typedFirstWrong(page);
  assert.equal(await dis(page, "#ansGo"), null); assert.equal(await page.$eval("#ansGo", e => e.classList.contains("waiting")), false);
  await page.fill("#ans", "2"); await page.click("#ansGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await page.context().close();
});

await step("(e) reload during the wait: it keeps the deadline (no restart to 10 s; tests/tab-countdown.pw.mjs)", async () => {
  const page = await mk(b); await typedFirstWrong(page);
  await ff(page, 5000);   // ~5 s stay on the clock: a slow reload (CI load; the flowing clock keeps running) cannot eat the 1 s bar below
  const deadline = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("stem-wait") || "null")?.until ?? null);
  const until0 = await deadline();
  await page.reload(); await page.waitForSelector("#ansGo", { timeout: 8000 });
  await page.waitForFunction(() => document.querySelector("#ansGo")?.getAttribute("aria-disabled") === "true", null, { timeout: 5000 });   // the state the next asserts read: still waiting
  // the flowing clock also runs through the reload, so judge against the stored deadline, not a fixed jump
  assert.equal(await deadline(), until0, "the same deadline after the reload (not a new 10 s)");
  assert.equal(await dis(page, "#ansGo"), "true", "still waiting after the reload");
  const left = await page.evaluate(u => u - Date.now(), until0);
  assert.ok(left > 1000, `the original deadline still ahead after the reload: ${left} ms`);
  await ff(page, left - 1000); assert.equal(await dis(page, "#ansGo"), "true", "still waiting 1 s before the original deadline");
  await ff(page, 1100); assert.equal(await dis(page, "#ansGo"), null, "ready when the original deadline passes");
  await page.context().close();
});

await step("(f) reduced motion: no sweep animation, unlock at 10 s, countdown announced", async () => {
  const page = await mk(b, { reduced: true }); await typedFirstWrong(page);
  assert.equal(await dis(page, "#ansGo"), "true");
  assert.equal(await page.$eval("#ansGo", e => getComputedStyle(e, "::before").animationName), "none");
  await page.waitForTimeout(700); assert.equal(await sweep(page, "#ansGo"), 0, "dim, never advances");   // keep: app timer reduced motion starts no sweep (nothing to wait for)
  assert.match(await page.textContent("#waitLive"), /10 s/);
  await jump(page, "runFor", 5100); assert.match(await page.textContent("#waitLive"), /5 s/);   /* runFor, not fastForward: the 5 s countdown line is a 1 s interval tick, and fastForward fires a due interval only once, at the end of the jump */ assert.equal(await dis(page, "#ansGo"), "true");
  await ff(page, 5000); assert.equal(await dis(page, "#ansGo"), null); assert.equal(await page.textContent("#waitLive"), "Ready");
  await page.context().close();
});

await step("(g) the wait is silent until an attempt; leaving hides the toast and the wall clock keeps running", async () => {
  const page = await mk(b); await typedFirstWrong(page);
  const code = "CALC1_T6B";
  const deadline = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("stem-wait") || "null")?.until ?? null);
  const until0 = await deadline(); assert.equal(typeof until0, "number", "the wait saved its deadline");
  await noAutoToast(page);                                                        // no automatic curfew toast any more
  await page.fill("#ans", "2"); await page.click("#ansGo", { force: true });       // try to answer inside the curfew
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  await open(page, "CALC1_X2P");                                                  // leave mid-wait
  assert.equal(await deadline(), until0, "the deadline is kept while away");
  await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });           // leaving hides the toast
  await open(page, code);                                                          // back while now < until
  await page.waitForFunction(() => !!window.__drill.state.wait, null, { timeout: 5000 });
  assert.equal(await dis(page, "#ansGo"), "true", "still waiting after the return");
  assert.ok(await page.$eval("#ansGo", e => e.classList.contains("waiting")), "the same wait, not a fresh one");
  await noAutoToast(page);                                                         // returning does not auto-show the toast
  await page.fill("#ans", "2"); await page.click("#ansGo", { force: true });        // another failed attempt pops it again
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  assert.equal(await deadline(), until0, "the same deadline, not a new 10 s");
  const left = await page.evaluate(u => u - Date.now(), until0); assert.ok(left > 1000, "time left: " + left + " ms");
  await open(page, "CALC1_X2P");                                                   // leave again
  await ff(page, left + 1100);                                                     // the deadline passes while away
  await open(page, code);
  assert.equal(await dis(page, "#ansGo"), null, "ready after the deadline");
  assert.equal(await page.$eval("#ansGo", e => e.hidden), false, "the Check is back");
  assert.equal(await page.locator(CURFEW).isVisible(), false, "no toast for an expired wait");
  await page.context().close();
});

/* (h) CONTRACT (TQ-29A163, rewritten for DUCK-TOAST, Tony Dec 18): the 10 s wait itself is unchanged and stays silent until
   the student tries to answer; then the curfew duck toast `.stoast[data-kind="curfew"]` pops with exactly `Retry after Xs, quack.`
   (X live ceil, never 0 s, sr text matches), `duck8-late.webp` in `.stoast-duck` (ui-v7 row look), only X tinted `var(--reward)`;
   no close / undismissable; driven by the same S.wait (stem-wait deadline); un-picked choices carry aria-disabled="true" and
   never :disabled (that is the struck-wrong state). */
await step("(h) curfew duck toast: silent wait, then blocked attempt pops duck + live X; same deadline; gone at wait end", async () => {
  const page = await mk(b); page.q = [WRONG, RIGHT]; page.sc = "CALC1_X2P";
  const code = "CALC1_X2P";
  await open(page, code, "?ui=v7");
  let o = await page.$$("#q .opt:not(:disabled)"); await o[0].click();
  await page.click("#mcGo"); await graded(page, 1);
  await noAutoToast(page);                                                         // no automatic toast during the wait
  const all = await page.locator("#q .opt").count(), stopped = await page.locator("#q .opt:disabled").count();
  assert.equal(stopped, 1, "the wait never .disables a choice (only the struck pick)");
  const live = await page.$$eval("#q .opt:not(:disabled)", els => els.map(e => e.getAttribute("aria-disabled")));
  assert.equal(live.length, all - stopped, "every un-picked choice");
  assert.deepEqual(live.filter(v => v !== "true"), [], "every un-picked choice is aria-disabled");
  const until0 = await page.evaluate(() => JSON.parse(sessionStorage.getItem("stem-wait") || "null")?.until ?? null);
  assert.equal(typeof until0, "number", "the wait keeps its stem-wait deadline");
  const tried = await page.evaluate(() => window.__drill.state.tries.length);
  await (await page.$$("#q .opt:not(:disabled)"))[0].click({ force: true });        // blocked attempt pops the duck toast
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  let cs = await curfewState(page), m = curfewTxt(cs.text);
  assert.ok(m, "exact curfew copy with a live seconds number: " + cs.text); assert.equal(cs.n, +m[1]);
  assert.equal(cs.sr, cs.text, "sr-only text matches the visible copy");
  assert.equal(cs.kind, "curfew", "data-kind stays curfew"); assert.match(cs.cls, /\bstoast-v7\b/, "ui-v7 row duck toast");
  const look = await page.evaluate(sel => {
    const t = document.querySelector(sel), n = t.querySelector(".stoast-n"), title = t.querySelector(".stoast-t"), img = t.querySelector(".stoast-duck img");
    const probe = document.createElement("span"); probe.style.color = "var(--reward)"; document.body.appendChild(probe);
    const out = { duck: !!t.querySelector(".stoast-duck"), src: img && img.getAttribute("src"), complete: !!img && img.complete, natW: img && img.naturalWidth,
      nColor: n && getComputedStyle(n).color, reward: getComputedStyle(probe).color, titleColor: getComputedStyle(title).color,
      num: n && getComputedStyle(n).fontVariantNumeric,
      closes: t.querySelectorAll('[aria-label*="close" i], .close').length, pointer: getComputedStyle(t).pointerEvents };
    probe.remove(); return out;
  }, CURFEW);
  assert.equal(look.duck, true, "the duck box is in the toast");
  assert.ok(/client\/rewards\/icons\/duck8-late\.webp$/.test(look.src || ""), "duck8-late.webp asset: " + look.src);
  assert.ok(look.complete && look.natW > 0, "the duck asset loaded");
  assert.equal(look.nColor, look.reward, "X takes the existing --reward token");
  assert.notEqual(look.titleColor, look.reward, "only X is tinted, not the whole line");
  assert.match(look.num, /tabular-nums/);
  assert.equal(look.closes, 0, "undismissable: no close button");
  assert.equal(look.pointer, "none", "taps pass through the curfew toast");
  const n0 = cs.n;
  await jump(page, "runFor", 1100);                                                // live tick: text + sr decrease together
  cs = await curfewState(page); m = curfewTxt(cs.text);
  assert.ok(m, "live seconds text: " + cs.text);
  assert.ok(cs.n < n0 && cs.n >= 1, `X ticks down: ${n0} -> ${cs.n}`);
  assert.equal(cs.sr, cs.text, "sr-only text stays matched on the tick");
  assert.equal(await page.locator("#q .opt[aria-checked=true]").count(), 0, "a tap during the wait picks nothing");
  assert.equal(await page.evaluate(() => window.__drill.state.tries.length), tried, "no second verdict");
  assert.equal(page.checks, 1, "no /check during the wait");
  await (await page.$$("#q .opt:not(:disabled)"))[0].click({ force: true }); await page.keyboard.press("Enter");
  await ff(page, 500);                                                             // past the toast's 300 ms "the tap that opened it" grace
  await page.mouse.click(2, 2);                                                    // an outside tap
  assert.equal(await page.locator(CURFEW).isVisible(), true, "a tap inside or outside never dismisses the curfew");
  assert.equal(page.checks, 1, "still no /check during the wait");
  await open(page, "CALC1_T6B", "?ui=v7"); await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });   // leaving hides it
  await open(page, code, "?ui=v7");                                                // back while now < until: silent until an attempt
  await page.waitForFunction(() => !!window.__drill.state.wait, null, { timeout: 5000 });
  await noAutoToast(page);
  const back = await page.$$("#q .opt:not(:disabled)"); await back[0].focus(); await page.keyboard.press("Enter");   // Enter attempt pops it
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("stem-wait") || "null")?.until ?? null), until0, "the same deadline (wall clock kept running)");
  const left = await page.evaluate(u => u - Date.now(), until0);
  assert.ok(left > 1500 && left < 9000, "time left, not a fresh 10 s: " + left + " ms");
  await page.evaluate(sel => {
    window.__curfewSeen = [];
    const t = document.querySelector(sel);
    const watch = () => { const s = t.querySelector(".stoast-t")?.textContent; if (s && window.__curfewSeen[window.__curfewSeen.length - 1] !== s) window.__curfewSeen.push(s); };
    watch(); new MutationObserver(watch).observe(t, { childList: true, subtree: true, characterData: true });
  }, CURFEW);
  await jump(page, "runFor", Math.max(0, left - 1000));                            // near the deadline: still up, live text
  cs = await curfewState(page);
  assert.equal(cs.visible, true, "toast still up before the deadline");
  assert.ok(curfewTxt(cs.text), "live text near the end: " + cs.text);
  await jump(page, "runFor", 2000);                                                // the deadline passes
  await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });          // the wait end takes it down
  const seen = await page.evaluate(() => window.__curfewSeen);
  assert.ok(seen.some(s => s === "Retry after 1s, quack."), "ticks down through 1s: " + JSON.stringify(seen));
  assert.deepEqual(seen.filter(s => /Retry after 0s/.test(s)), [], "never shows 0s: " + JSON.stringify(seen));
  assert.equal(await page.locator("#q .opt:not(:disabled)").first().getAttribute("aria-disabled"), null, "choices back");
  o = await page.$$("#q .opt:not(:disabled)"); await o[0].click();
  await page.click("#mcGo"); await graded(page, 2);
  assert.equal(page.checks, 2, "the choice click works after the wait");
  await page.context().close();
});

await b.close();
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
