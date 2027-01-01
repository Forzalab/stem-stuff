// The second try costs 10 s (Tony Nov 5; sugar, 2-try items): after the first wrong verdict the submit IS a CCW clock-sweep progress bar,
// disabled for 10 s (typed Check, choose-all Check); a single MC's live, un-picked options each drain 100% -> 0% (no ring). One neutral subtle tone, no blue (Tony Nov 5). Diet: no wait. Reload mid-wait: keeps the deadline (sessionStorage stem-wait). Reduced motion: no sweep.
// /check is answered by the test (route); page.clock moves Date / timers (CSS animations run in real time).
//   node tests/retry-wait.pw.mjs                 (own serve.py on a free port, STEM_TODAY=2026-10-23)
//   node tests/retry-wait.pw.mjs <base-url>      (run-all shared server)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { jump } from "./lib/clock.mjs";
import { freePort, serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
/* no URL arg (the proof command): own serve.py on a free port; a URL arg (run-all shared server) is used as is */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = process.argv[2] ? 0 : await freePort();
const BASE = process.argv[2] || `http://127.0.0.1:${PORT}`;
let srv = null, stub = null;
if (PORT) {
  stub = createServer(async (req, res) => {   // fake reply for the Cluck prefetch: never call a real model
    let body = ""; for await (const c of req) body += c;
    if (!JSON.parse(body || "{}").stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict": "on"}' } }] })); return; }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "ok" } }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise(r => stub.listen(0, "127.0.0.1", r));
  srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_TODAY: "2026-10-23", OPENROUTER_API_KEY: "sk-test", OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, CLAUDE_API: "" }, stdio: "ignore" });
  process.on("exit", () => { srv.kill(); stub.close(); });
  await serverUp(BASE);
}
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); }
}
const WRONG = { verdict: "wrong", triesLeft: 1 }, WRONG0 = { verdict: "wrong", triesLeft: 0 }, RIGHT = { verdict: "correct", triesLeft: 1 };
const graded = (page, n) => page.waitForFunction(k => window.__drill.state.tries.length >= k, n, { timeout: 5000 });

async function mk(b, { diet = false, reduced = false, v7 = false, old = false, w = 390, h = 844, real = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, reducedMotion: reduced ? "reduce" : "no-preference", ...(old ? { ui: "off" } : {}) });
  if (diet) await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  const page = await ctx.newPage();
  if (v7) { page.__errs = []; page.on("pageerror", e => page.__errs.push("pageerror: " + e.message)); page.on("console", m => { if (m.type() === "error") page.__errs.push("console: " + m.text()); }); }
  if (!real) await page.clock.install({ time: new Date("2026-10-23T12:00:00Z") });
  page.checks = 0; page.q = [];
  // the server saw the first wrong too, but only once a check was answered (a state with a wrong at open would start the wait before the first click)
  await page.route("**/state/*", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ wrong: page.checks > 0 && r.request().url().endsWith("/" + page.sc) ? 1 : 0, done: false, gen: 0 }) }));
  await page.route("**/check", r => { page.checks++; r.fulfill({ contentType: "application/json", body: JSON.stringify(page.q.shift() || WRONG0) }); });
  await page.route("**/explain", r => r.fulfill({ contentType: "text/plain; charset=utf-8", body: "ok" }));   // CI's shared server has no key: a real /explain is a 503 = a console error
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
/* does the painted layer use the --action blue (old look #5aa9ff = rgb(90, 169, 255), ui-v7 ICE #b9d3fb = rgb(185, 211, 251))? */
const blue = (page, sel, pseudo) => page.$eval(sel, (e, ps) => /90,\s*169,\s*255|185,\s*211,\s*251/.test(getComputedStyle(e, ps || null).backgroundImage), pseudo);

/* the wait ring (::before) computed cue: display / content / ring width / paint / mask / border / animation + --sweep in degrees */
const waitRing = (page, sel) => page.$eval(sel, e => {
  const cs = getComputedStyle(e, "::before");
  return { display: cs.display, content: cs.content, pad: cs.paddingTop, bgImage: cs.backgroundImage, mask: cs.maskImage, comp: cs.maskComposite,
    anim: cs.animationName, tf: cs.animationTimingFunction, dur: cs.animationDuration, deg: parseFloat(cs.getPropertyValue("--sweep")) || 0,
    bw: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(" ") };
});
const NOBORDER = "0px 0px 0px 0px";
/* 3px, cut to a ring (a dropped mask = a filled wedge), in the grey key-disabled token, no border */
const assertRing = async (page, r, who) => {
  assert.notEqual(r.display, "none", who + ": wait ring ::before is shown under ui-v7");
  assert.equal(r.content, '""', who); assert.equal(r.pad, "3px", who + ": 3px ring"); assert.equal(r.bw, NOBORDER, who + ": no border on the wait ring");
  assert.match(r.mask, /linear-gradient.*linear-gradient/, who + ": ring mask, two layers"); assert.match(r.comp, /^exclude/, who + ": the middle is cut out");
  assert.match(r.bgImage, /^conic-gradient/, who); assert.ok(r.bgImage.includes(await tokenColor(page, "--key-disabled-ink")), who + ": the grey token: " + r.bgImage);
  assert.ok(!r.bgImage.includes(await tokenColor(page, "--wrong")), who + ": not red");
};
const ringAnim = r => { assert.equal(r.anim, "vd-wait"); assert.equal(r.dur, "10s"); };
const ringGrows = async (page, sel) => {
  await page.waitForFunction(sel => { const v = parseFloat(getComputedStyle(document.querySelector(sel), "::before").getPropertyValue("--sweep")) || 0; return v > 2 && v < 360; }, sel, { timeout: 5000 });
  const s0 = (await waitRing(page, sel)).deg; assert.ok(s0 > 0 && s0 < 360, "ring fills clockwise: " + s0);
  await page.waitForFunction(([sel, prev]) => parseFloat(getComputedStyle(document.querySelector(sel), "::before").getPropertyValue("--sweep")) > prev, [sel, s0], { timeout: 5000 });
};
const stepRing = r0 => { assert.equal(r0.anim + " " + r0.tf, "vd-wait steps(10)", "the ring goes one step per second"); assert.ok(r0.deg < 180, `starts near empty: ${r0.deg}`); };
const noErrs = page => assert.deepEqual(page.__errs || [], [], "no page / console errors");
const tokenColor = (page, prop) => page.evaluate(p => { const s = document.createElement("span"); s.style.color = `var(${p})`; document.body.append(s); const c = getComputedStyle(s).color; s.remove(); return c; }, prop);

async function typedFirstWrong(page, code = "CALC1_T6B", q = "") {
  page.q = [WRONG, RIGHT]; page.sc = code;
  await open(page, code, q);
  await page.fill("#ans", "1"); await page.click("#ansGo"); await graded(page, 1);
}

const b = await launchBrowser(pw, { args: ["--no-sandbox"] });

// OLD LOOK ON PURPOSE in (a) (b) (c) (f) (2026-12-26): the .btn-go / .send CCW sweep and ring are parts v7 does not draw. v7 twins below: (i) typed bar,
// (j) pick-all bar, (k) single-MC drain, (m) reduced motion
await step("(a) typed num: wrong -> Check is a disabled CCW sweep for 10 s", async () => {
  const page = await mk(b, { old: true }); await typedFirstWrong(page);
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
  const page = await mk(b, { old: true }); page.q = [WRONG, RIGHT];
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
  const page = await mk(b, { old: true }); page.q = [WRONG, RIGHT];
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
  const page = await mk(b, { reduced: true, old: true }); await typedFirstWrong(page);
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

/* (i)-(m) ui-v7 wait cue (B6 TQ-9D3A03, TQ-2E1902): under html.ui-v7 the key itself wears a grey 3px ring on its edge (verdict-v7.css)
   that fills clockwise, for typed / multi / pick-all and for single MC (on #mcGo; the tiles do not drain); reduced motion = one step
   per second. Flag off (a)-(h) above is unchanged. */
await step("(i) ui-v7 typed: wait ring shows and fills over the 10 s wait, countdown ends, no errors", async () => {
  const page = await mk(b, { v7: true }); await typedFirstWrong(page, "CALC1_T6B", "?ui=v7");
  assert.equal(await page.$eval("html", e => e.classList.contains("ui-v7")), true, "ui-v7 on");
  assert.equal(await dis(page, "#ansGo"), "true"); assert.match(await label(page, "#ansGo"), /^Check \(wait \d+ s\)$/);
  const r0 = await waitRing(page, "#ansGo");
  await assertRing(page, r0, "#ansGo"); ringAnim(r0);
  await ringGrows(page, "#ansGo");
  await jump(page, "runFor", 5100);
  assert.match(await label(page, "#ansGo"), /^Check \(wait [1-5] s\)$/, "countdown ticks down mid-wait");
  await ff(page, 5100);
  assert.equal(await dis(page, "#ansGo"), null, "enabled at 10 s");
  assert.equal(await page.$eval("#ansGo", e => e.classList.contains("waiting")), false, "wait cleared at 10 s");
  await page.fill("#ans", "2"); await page.click("#ansGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await noErrs(page); await page.context().close();
});

await step("(j) ui-v7 pick-all: #mcGo wait ring shows and fills over the 10 s wait", async () => {
  const page = await mk(b, { v7: true }); page.q = [WRONG, RIGHT];
  await open(page, "CSCI26_A7K", "?ui=v7");
  const o = await page.$$("#q .opt"); await o[0].click(); await page.click("#mcGo"); await graded(page, 1);
  assert.equal(await dis(page, "#mcGo"), "true"); assert.match(await label(page, "#mcGo"), /^Check \(wait \d+ s\)$/);
  const r0 = await waitRing(page, "#mcGo");
  await assertRing(page, r0, "#mcGo"); ringAnim(r0);
  await ringGrows(page, "#mcGo");
  await jump(page, "runFor", 5100);
  assert.match(await label(page, "#mcGo"), /^Check \(wait [1-5] s\)$/, "countdown ticks down mid-wait");
  await ff(page, 5100);
  assert.equal(await dis(page, "#mcGo"), null, "enabled at 10 s");
  assert.equal(await page.$eval("#mcGo", e => e.classList.contains("waiting")), false, "wait cleared at 10 s");
  const live = await page.$$("#q .opt:not(:disabled)"); await live[0].click();   // tick change re-arms the key
  await page.click("#mcGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await noErrs(page); await page.context().close();
});

await step("(k) ui-v7 single MC: the #mcGo ring fills over the 10 s wait, no tile drains, no border", async () => {
  const page = await mk(b, { v7: true }); page.q = [WRONG, RIGHT];
  await open(page, "CALC1_X2P", "?ui=v7");
  const live = () => page.$$("#q .opt:not(:disabled)");
  let o = await live(); await o[0].click(); await page.click("#mcGo"); await graded(page, 1);
  assert.equal(await page.$eval("#q .choices", e => e.classList.contains("waiting")), true, "choices waiting");
  await noAutoToast(page);
  const r0 = await waitRing(page, "#mcGo");
  await assertRing(page, r0, "single MC"); ringAnim(r0);
  assert.equal(await page.$eval("#mcGo", e => e.classList.contains("waiting")), false, "the MC key never has .waiting");
  const opt0 = await page.$eval("#q .opt:not(:disabled)", e => { const cs = getComputedStyle(e); return { bgImage: cs.backgroundImage, anim: cs.animationName, bw: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(" ") }; });
  assert.equal(opt0.bgImage + " " + opt0.anim, "none none", "no tile drain under ui-v7");
  assert.equal(opt0.bw, NOBORDER, "no border on the waiting tile");
  assert.equal(await blue(page, "#mcGo", "::before"), false, "ring is neutral, no --action blue");
  assert.ok(await page.$eval("#mcGo", e => /ms$/.test(e.style.getPropertyValue("--wd"))), "the key holds the elapsed time itself (a key below the tiles is their sibling)");
  await ringGrows(page, "#mcGo");
  assert.equal(await page.$eval("#q .opt:disabled", e => getComputedStyle(e).backgroundImage), "none", "the struck wrong pick shows no drain");
  assert.equal(await page.$eval("#q .opt:not(:disabled)", e => e.getAttribute("aria-disabled")), "true");
  await jump(page, "runFor", 5100);
  o = await live(); await o[0].click({ force: true });
  await page.waitForSelector(CURFEW + ".on", { state: "visible", timeout: 5000 });
  const cs = await curfewState(page), m = curfewTxt(cs.text); assert.ok(m, "curfew shows live seconds: " + cs.text);
  assert.ok(+m[1] > 0 && +m[1] <= 5, "seconds left mid-wait: " + m[1]);
  assert.equal(await page.locator("#q .opt[aria-checked=true]").count(), 0, "a tap at 5 s selects nothing");
  assert.equal(page.checks, 1, "no /check during the wait");
  await ff(page, 5100);
  await page.waitForSelector(CURFEW, { state: "hidden", timeout: 5000 });
  assert.equal(await page.$eval("#mcGo", e => getComputedStyle(e, "::before").content + e.style.getPropertyValue("--wd")), "none", "ring and --wd gone at 10 s");
  assert.equal(await page.$eval("#q .opt:not(:disabled)", e => e.getAttribute("aria-disabled")), null);
  o = await live(); await o[0].click(); await page.click("#mcGo"); await graded(page, 2); assert.equal(page.checks, 2);
  await noErrs(page); await page.context().close();
});

await step("(l) ui-v7 multi-part key: .waiting shows the wait ring (multi has no app 10 s wait; CSS state)", async () => {
  const page = await mk(b, { v7: true });
  await open(page, "CSCI26_M5V", "?ui=v7");
  const sel = "#q .mparts .part[data-i='0'] .send";
  assert.equal(await page.locator(sel).count(), 1, "multi key exists");
  await page.$eval(sel, e => e.classList.add("waiting"));
  const r0 = await waitRing(page, sel);
  await assertRing(page, r0, "multi"); ringAnim(r0);
  await ringGrows(page, sel);
  await noErrs(page); await page.context().close();
});

await step("(m) ui-v7 reduced motion: the wait ring goes in 10 steps, one per second (Tony Dec 23), unlock at 10 s", async () => {
  let page = await mk(b, { reduced: true, v7: true }); await typedFirstWrong(page, "CALC1_T6B", "?ui=v7");
  let r0 = await waitRing(page, "#ansGo");
  await assertRing(page, r0, "typed step ring"); stepRing(r0);
  assert.match(await page.textContent("#waitLive"), /10 s/);
  await jump(page, "runFor", 5100); assert.match(await page.textContent("#waitLive"), /5 s/);
  await ff(page, 5100); assert.equal(await dis(page, "#ansGo"), null); assert.equal(await page.textContent("#waitLive"), "Ready");
  await noErrs(page); await page.context().close();

  page = await mk(b, { reduced: true, v7: true }); page.q = [WRONG, RIGHT];
  await open(page, "CSCI26_A7K", "?ui=v7"); let o = await page.$$("#q .opt"); await o[0].click(); await page.click("#mcGo"); await graded(page, 1);
  r0 = await waitRing(page, "#mcGo");
  await assertRing(page, r0, "pick-all step ring"); stepRing(r0);
  await noErrs(page); await page.context().close();

  page = await mk(b, { reduced: true, v7: true }); page.q = [WRONG, RIGHT];
  await open(page, "CALC1_X2P", "?ui=v7"); o = await page.$$("#q .opt:not(:disabled)"); await o[0].click(); await page.click("#mcGo"); await graded(page, 1);
  const mc = await page.$eval("#q .opt:not(:disabled)", e => { const cs = getComputedStyle(e); return { bgImage: cs.backgroundImage, anim: cs.animationName, bw: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(" ") }; });
  r0 = await waitRing(page, "#mcGo");
  await assertRing(page, r0, "single MC step ring"); stepRing(r0);
  assert.equal(mc.bgImage + " " + mc.anim, "none none", "no tile drain with reduced motion either");
  assert.equal(mc.bw, NOBORDER);
  await noErrs(page); await page.context().close();

  page = await mk(b, { reduced: true, v7: true });
  await open(page, "CSCI26_M5V", "?ui=v7"); const sel = "#q .mparts .part[data-i='0'] .send";
  await page.$eval(sel, e => e.classList.add("waiting"));
  r0 = await waitRing(page, sel);
  await assertRing(page, r0, "multi step ring"); stepRing(r0);
  await noErrs(page); await page.context().close();
});

/* (n)-(o) RETRY-WAIT 938 + TQ-2E1902: the key ring measured at 3 s and 7 s (animation seeked, no sleep) at 390 and 1280, all four
   families: 108deg -> 252deg, on the key's edge and its corner, no tile drain. Contrast: ring vs key face (report only if < 3:1).
   AC4 reduced motion: what SEES at 3 s vs 7 s. */
const WAIT_FAM = [["typed", "CALC1_T6B"], ["text choice", "PSY4_AA2"], ["pick-all", "CSCI26_A7K"], ["number choice", "CALC1_X2P"]];
async function waitFirstWrong(page, fam, code) {
  page.q = [WRONG, RIGHT]; page.sc = code;
  await open(page, code, "?ui=v7");
  if (fam === "typed") { await page.fill("#ans", "1"); await page.click("#ansGo"); }
  else { await (await page.$$("#q .opt"))[0].click(); await page.click("#mcGo"); }
  await graded(page, 1);
  await page.waitForFunction(() => !!document.querySelector("#q .choices.waiting") || !!document.querySelector("#ansGo.waiting") || !!document.querySelector("#mcGo.waiting"), null, { timeout: 5000 });
}
const waitSecondTry = async (page, fam) => {
  if (fam === "typed") { await page.fill("#ans", "2"); await page.click("#ansGo"); }
  else { await (await page.$$("#q .opt:not(:disabled)"))[0].click(); await page.click("#mcGo"); }
  await graded(page, 2); assert.equal(page.checks, 2, "second try is graded");
};
const cueInfo = page => page.evaluate(() => {
  const key = document.querySelector("#ansGo:not([hidden])") || document.querySelector("#mcGo");
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = css => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = css; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const a = document.getAnimations().find(x => x.animationName === "vd-wait" && x.effect?.target === key), delay = a.effect.getTiming().delay;
  a.pause();
  const read = t => {
    a.currentTime = t + delay;
    const ps = getComputedStyle(key, "::before"), ks = getComputedStyle(key), kr = key.getBoundingClientRect();
    const opts = [...document.querySelectorAll("#q .opt[data-w]:not(:disabled)")];
    return { deg: parseFloat(ps.getPropertyValue("--sweep")), pad: ps.paddingTop, content: ps.content, disp: ps.display, mask: ps.maskImage,
      box: [ps.top, ps.right, ps.bottom, ps.left, ps.width, ps.height].map(parseFloat), key: [kr.left, kr.top, kr.width, kr.height], own: [key.offsetWidth, key.offsetHeight],
      corner: [ps.borderTopLeftRadius, ps.cornerShape], keyCorner: [ks.borderTopLeftRadius, ks.cornerShape], keyBg: ks.backgroundColor,
      drains: opts.filter(o => getComputedStyle(o).backgroundImage !== "none").length };
  };
  const r3 = read(3000), r39 = read(3900), r7 = read(7000);
  const kr = key.getBoundingClientRect(), el = document.elementFromPoint(kr.left + kr.width / 2, kr.bottom - 1.5);
  const hit = { ok: !!el && (el === key || key.contains(el) || el.contains(key)), tag: el ? el.id || el.tagName : null };
  const grey = document.createElement("span"); grey.style.color = "var(--key-disabled-ink)"; key.append(grey); const ink = getComputedStyle(grey).color; grey.remove();
  return { r3, r39, r7, hit, contrast: cr(rgba(ink), rgba(r3.keyBg)) };
});

await step("(n) 938 AC2/AC3: wait cue at 3 s and 7 s, 390+1280 ?ui=v7 (ring on the key, no tile drain); contrast; clears + second try graded", async () => {
  for (const [fam, code] of WAIT_FAM) for (const [w, h] of [[390, 844], [1280, 800]]) {
    const page = await mk(b, { v7: true, w, h }); await waitFirstWrong(page, fam, code);
    const sel = fam === "typed" ? "#ansGo" : "#q #mcGo";
    await page.waitForFunction(sel => { const t = document.querySelector(sel); if (!t) return false; const a = document.getAnimations().find(x => x.animationName === "vd-wait" && x.effect?.target === t); if (!a || a.currentTime == null) return false; if (!window.__grow || window.__grow.a !== a) { window.__grow = { a, t0: Number(a.currentTime) }; return false; } return Number(a.currentTime) > window.__grow.t0; }, sel, { timeout: 5000 });
    const m = await cueInfo(page);
    assert.ok(m.r3.disp !== "none" && m.r3.content === '""' && m.r3.pad === "3px" && /linear-gradient/.test(m.r3.mask), `${fam} @${w}: 3px ring visible: ${JSON.stringify(m.r3)}`);
    assert.ok(Math.abs(m.r3.deg - 108) < 4 && Math.abs(m.r7.deg - 252) < 4, `${fam} @${w}: --sweep 108 -> 252: ${m.r3.deg}/${m.r7.deg}`);
    assert.deepEqual(m.r3.box.slice(0, 4), [0, 0, 0, 0], `${fam} @${w}: ring on the key's edge`);
    assert.ok(Math.abs(m.r3.box[4] - m.r3.own[0]) <= .5 && Math.abs(m.r3.box[5] - m.r3.own[1]) <= .5, `${fam} @${w}: ring as big as the key: ${m.r3.box} / ${m.r3.own}`);
    assert.deepEqual(m.r3.corner, m.r3.keyCorner, `${fam} @${w}: the ring takes the key's corner`);
    assert.deepEqual(m.r7.key, m.r3.key, `${fam} @${w}: the key stays put`);
    assert.equal(m.r3.drains + m.r7.drains, 0, `${fam} @${w}: no tile drain`);
    assert.ok(m.hit.ok, `${fam} @${w}: ring on the key, no overlay: ${JSON.stringify(m.hit)}`);
    if (fam !== "typed" && fam !== "pick-all") {
      const t = await page.evaluate(() => { const o = document.querySelector("#q .opt[data-w]:not(:disabled)"), r = o.getBoundingClientRect(), k = document.querySelector("#mcGo").getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: !!el && (el === o || o.contains(el)), keyOver: !(r.right <= k.left || r.left >= k.right || r.bottom <= k.top || r.top >= k.bottom) }; });
      assert.ok(t.ok && !t.keyOver, `${fam} @${w}: live tile visible, key clear: ${JSON.stringify(t)}`);
    }
    console.log(`      ${fam} @${w}: ring ${m.r3.deg}deg@3s -> ${m.r7.deg}deg@7s; key ${m.r3.key[2]}x${m.r3.key[3]} r ${m.r3.corner[0]}; hit ${m.hit.tag}; ring/key contrast ${m.contrast.toFixed(2)}:1${m.contrast < 3 ? " (<3:1 report)" : ""}`);
    await ff(page, 10100);
    await page.waitForFunction(() => !document.querySelector("#q .waiting") && !document.querySelector("#q [data-w]"), null, { timeout: 3000 });
    const after = await page.evaluate(() => { const key = document.querySelector("#ansGo:not([hidden])") || document.querySelector("#mcGo"), ps = getComputedStyle(key, "::before"), opt = document.querySelector("#q .opt:not(:disabled)"); return { bar: ps.content, anims: document.getAnimations().filter(a => ["vd-wait", "sweep", "drain"].includes(a.animationName)).length, bgi: opt ? getComputedStyle(opt).backgroundImage : "none", aria: key.getAttribute("aria-disabled") }; });
    assert.ok(after.bar === "none" && after.anims === 0 && after.bgi === "none" && after.aria === null, `${fam} @${w}: nothing stays after wait: ${JSON.stringify(after)}`);
    await waitSecondTry(page, fam); await noErrs(page); await page.context().close();
  }
});

await step("(o) 938 AC4 reduced motion 390+1280: the cue shows the time left, one step per second (3 s = 3.9 s, then 7 s); clears + second try graded", async () => {
  for (const [fam, code] of WAIT_FAM) for (const [w, h] of [[390, 844], [1280, 800]]) {
    const page = await mk(b, { v7: true, reduced: true, w, h }); await waitFirstWrong(page, fam, code);
    const m = await cueInfo(page), v = [m.r3, m.r39, m.r7].map(r => r.deg);
    const want = [108, 108, 252], tol = 1;
    assert.ok(v.every((x, i) => x != null && Math.abs(x - want[i]) <= tol), `${fam} @${w}: at 3 / 3.9 / 7 s want ${want}, got ${v}`);
    console.log(`      reduced ${fam} @${w}: 3 s ${v[0]}, 3.9 s ${v[1]}, 7 s ${v[2]}`);
    await ff(page, 10100);
    await page.waitForFunction(() => !document.querySelector("#q .waiting") && !document.querySelector("#q [data-w]"), null, { timeout: 3000 });
    await waitSecondTry(page, fam); await noErrs(page); await page.context().close();
  }
});

await step("(p) ui-v7 1280: the key (with its ring) and the lifted field stay inside #freeze while the retry is typed or emptied", async () => {
  const page = await mk(b, { v7: true, w: 1280, h: 800 }); await typedFirstWrong(page, "CALC1_T6B", "?ui=v7");
  for (const v of ["2", ""]) {
    await page.focus("#ans"); await page.fill("#ans", v);
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#ff")).transform !== "none" && !document.querySelector("#ff").getAnimations({ subtree: true }).some(a => a instanceof CSSTransition && a.playState === "running"), null, { timeout: 5000 });
    const k = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { key: r("#ansGo").right, field: r("#ff").left, from: r("#freeze").left, to: r("#freeze").right }; });
    assert.ok(k.key <= k.to + .5, `"${v}": key right ${k.key.toFixed(1)} past the clip edge ${k.to.toFixed(1)}`);
    assert.ok(k.field >= k.from - .5, `"${v}": field left ${k.field.toFixed(1)} past the clip edge ${k.from.toFixed(1)}`);
  }
  await noErrs(page); await page.context().close();
});

await step("(q) ui-v7 reload with a late first frame: the ring's time is the app clock (within 150 ms)", async () => {
  const page = await mk(b, { v7: true, real: true }); await typedFirstWrong(page, "CALC1_T6B", "?ui=v7");
  await page.addInitScript(() => {   // hold the main thread 600 ms between the wait class and the first frame, as a slow phone does
    const hold = new MutationObserver(() => { if (!document.querySelector("#ansGo.waiting")) return; hold.disconnect(); const end = performance.now() + 600; while (performance.now() < end); window.__held = true; });
    hold.observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  });
  await page.reload();
  await page.waitForFunction(() => window.__held && document.querySelector("#ansGo").getAnimations({ subtree: true }).some(a => a.animationName === "vd-wait" && a.startTime !== null), null, { timeout: 8000 });
  const late = await page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => {
    const a = document.querySelector("#ansGo").getAnimations({ subtree: true }).find(a => a.animationName === "vd-wait");
    ok(Date.now() - window.__drill.state.wait.t0 - (a.currentTime - a.effect.getTiming().delay));
  }))));
  assert.ok(Math.abs(late) <= 150, `the ring is ${Math.round(late)} ms behind the app clock`);
  await noErrs(page); await page.context().close();
});

await b.close();
if (srv) srv.kill();
console.log(failures ? `${failures} failed` : "all ok");
process.exit(failures ? 1 : 0);
