// mc pick all (docs/design/CHOOSE-ALL.md §4) in HARD mode (docs/design/EASY.md: the stem-mode=hard cookie, as ADMIN_ sets it): checkboxes, no
// "None of these" row (nothing ticked is the answer "none"), keys, strike + ticks kept, miss, prove mode, restore on reload.
// Server mode uses CSCI26_A7K from problems.json; upload mode an inline file. Starts its own serve.py with a throwaway tries.json:
//   node tests/choose-all.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { skipRetryWait } from "./lib/clock.mjs";
import { settled } from "./lib/wait.mjs";   // CI-ARCH B2: wait on state (animations ended + two frames), not on a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8819), BASE = `http://localhost:${PORT}`;
const TRIES = join(mkdtempSync(join(tmpdir(), "chooseall-")), "tries.json");
const CODE = "CSCI26_A7K";
const FILE = { v: 20261022, problems: [{ code: "CSCI26_U01", type: "mc", pick: "all", shuffle: false, body: [{ type: "text", md: "Even numbers?" }],
  choices: [{ id: "a", md: "2" }, { id: "b", md: "3" }, { id: "c", md: "4" }, { id: "d", md: "5" }, { id: "e", md: "None of these", lock: true }],
  correct: ["a", "c"], miss: "QUACK. U01 miss", wrong: ["b", "d", "e"].map(c => ({ choice: c, error: "misread", hint: `QUACK. U01 ${c}` })) }] };
/* its own file: an upload opens the first problem in this browser's shuffled list order (offline.js first()), so a second problem in
   FILE would open instead of U01 half the time.
   prove mode + a locked "None of these" (PHYS_NPT, Oct 3: ticking None left the other rows blank, so Check never lit up) */
const FILE2 = { v: 20261022, problems: [{ code: "CSCI26_U02", type: "mc", pick: "all", shuffle: false, fix: { type: "num", how: "a number" }, body: [{ type: "text", md: "Squares?" }],
    choices: [{ id: "a", md: "$2^2 = 4$" }, { id: "b", md: "$3^2 = 8$" }, { id: "c", md: "None of these", lock: true }, { id: "d", md: "$4^2 = 15$" }],
    correct: ["a"], miss: "QUACK. U02 miss",
    wrong: [{ choice: "b", error: "misread", hint: "QUACK. U02 b", fix: { answer: "9" } }, { choice: "d", error: "misread", hint: "QUACK. U02 d", fix: { answer: "16" } },
      { choice: "c", error: "other", hint: "QUACK. U02 none" }] }] };

/* a quiz grid (CHOOSE-ALL.md §2b): 2 rows, the key is "neither" (nothing ticked); its own file, as above */
const FILE3 = { v: 20261022, problems: [{ code: "CSCI26_U03", type: "mc", pick: "all", grid: true, shuffle: false, body: [{ type: "text", md: "Base and step?" }],
  choices: [{ id: "a", md: "Good base case" }, { id: "b", md: "Good inductive step" }], correct: [], miss: "QUACK. U03 miss",
  wrong: ["a", "b"].map(c => ({ choice: c, error: "misread", hint: `QUACK. U03 ${c}` })) }] };

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_TRIES: TRIES }, stdio: "ignore" });
await serverUp(BASE);

let fails = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const opened = (page, code) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout: 8000 });
const row = (page, id) => page.locator(`#q .opt[data-id="${id}"]`);
const st = page => page.evaluate(() => ({
  on: [...document.querySelectorAll("#q .opt")].filter(o => o.getAttribute("aria-checked") === "true").map(o => o.dataset.id).sort(),
  wrong: [...document.querySelectorAll("#q .opt.wrong")].map(o => o.dataset.id), right: [...document.querySelectorAll("#q .opt.right")].map(o => o.dataset.id).sort(),
  dis: [...document.querySelectorAll("#q .opt:disabled")].map(o => o.dataset.id).sort(), go: document.querySelector("#mcGo")?.disabled,
  fb: document.querySelector("#fb").textContent + (document.querySelector("#q .chk .cluck")?.textContent || ""), finished: window.__drill.state.finished, focus: document.activeElement?.dataset?.id || document.activeElement?.id }));
/* graded: take 5f put no verdict words on the page (rows / boxes carry the icons, try pips say a try is left), so wait for
   the feedback area (hint, lock or can't-read line) or a right row instead of "#fb .verdict" */
async function check(page) {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.click("#mcGo");
  await page.waitForFunction(() => document.querySelector("#fb").textContent.trim() || document.querySelector("#q .chk .cluck") || document.querySelector("#q .opt.right"), null, { timeout: 4000 });
  /* the previous try's hint already fills #fb, so that wait can pass before this Check is graded (CI, PR #91): also wait for the new try */
  await page.waitForFunction(k => window.__drill.state.tries.length > k, n, { timeout: 4000 }).catch(() => {});
  await settled(page);
}
/* v7 draws the right mark as its own path (app.js IB1_V["i-ok"]), not the sprite's <use> */
const OK_MARK = '.badge path[d="M5 12.5l4.5 4.5L19 7.5"], .badge use[href="#i-ok"]';
const okRows = page => page.$$eval("#q .opt.right", (os, m) => os.filter(o => o.querySelector(m)).map(o => o.dataset.id).sort(), OK_MARK);

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
const newCtx = browser.newContext.bind(browser);
browser.newContext = async o => { const c = await newCtx(o); await c.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]); return c; };
try {
  for (const [name, viewport, touch] of [["phone", { width: 390, height: 844 }, true], ["desktop", { width: 1280, height: 900 }, false]]) {
    const ctx = await browser.newContext({ viewport, hasTouch: touch, serviceWorkers: "block" }), page = await ctx.newPage();
    const tap = l => touch ? l.tap() : l.click();
    await page.goto(`${BASE}/#${CODE}`); await opened(page, CODE);

    await step(`${name}: checkbox group, no default how line in diet, no None row, Check live with nothing ticked, never one row`, async () => {
      const a = await page.evaluate(() => {
        const g = document.querySelector("#q .choices");
        return { role: g.getAttribute("role"), lab: g.getAttribute("aria-label"), how: document.querySelector("#how")?.textContent,
          roles: [...g.querySelectorAll(".opt")].map(o => o.getAttribute("role")), inline: g.classList.contains("inline"),
          radius: getComputedStyle(g.querySelector(".badge")).borderRadius, letters: [...g.querySelectorAll(".lt")].map(x => x.textContent).join(""),
          arrows: g.querySelectorAll(".send").length };
      });
      assert.deepEqual([a.role, a.lab, a.inline, a.letters, a.arrows], ["group", "Choices", false, "ABCD", 0]);
      assert.equal(a.how, undefined, "diet shows the question as authored: no default how line");
      assert.ok(a.roles.every(r => r === "checkbox"));
      assert.equal(a.radius, "4px", "square badge");
      assert.equal((await st(page)).go, false, "nothing ticked = none true: Check is live");
    });
    await step(`${name}: ticks toggle; no lock-in dimming; back to none keeps Check live`, async () => {
      await tap(row(page, "a")); await tap(row(page, "c"));
      let s = await st(page); assert.deepEqual(s.on, ["a", "c"]); assert.equal(s.go, false);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#problem")).filter), "none");
      assert.equal(await row(page, "e").count(), 0, "None of these row");
      await tap(row(page, "b")); assert.deepEqual((await st(page)).on, ["a", "b", "c"]);
      for (const id of ["a", "b", "c"]) await tap(row(page, id));
      s = await st(page); assert.deepEqual(s.on, []); assert.equal(s.go, false);
    });
    await step(`${name}: keys: arrows move focus only, Space / letter / digit toggle`, async () => {
      const first = page.locator("#q .opt").first(), ids = await page.$$eval("#q .opt", os => os.map(o => o.dataset.id));
      await first.focus();
      await page.keyboard.press("ArrowDown");
      let s = await st(page); assert.equal(s.focus, ids[1]); assert.deepEqual(s.on, []);
      await page.keyboard.press(" "); assert.deepEqual((await st(page)).on, [ids[1]]);
      await page.keyboard.press(" "); assert.deepEqual((await st(page)).on, []);
      await page.keyboard.press("c"); s = await st(page); assert.deepEqual(s.on, [ids[2]]); assert.equal(s.focus, ids[2]);
      await page.keyboard.press("3"); assert.deepEqual((await st(page)).on, []);
    });
    await step(`${name}: wrong set: first distractor (authored order) struck, other ticks stay; Enter = Check`, async () => {
      await tap(row(page, "d")); await tap(row(page, "a")); await tap(row(page, "b"));
      const n0 = await page.evaluate(() => window.__drill.state.tries.length);
      await row(page, "a").focus(); await page.keyboard.press("Enter");
      await page.waitForFunction(k => window.__drill.state.tries.length > k, n0, { timeout: 4000 }); await page.waitForSelector("#fb .cluck, #q .chk .cluck"); await settled(page);
      const s = await st(page);
      assert.deepEqual(s.wrong, ["b"]); assert.deepEqual(s.dis, ["b"]); assert.deepEqual(s.on, ["a", "d"]);
      assert.doesNotMatch(await page.evaluate(() => document.querySelector("#toast.on")?.textContent || ""), /try|wisely/i, "no try toast over the choices (Tony, Oct 5)");   // text, never a handle: a failing assert on a handle inspects the whole Playwright graph assert.match(s.fb, /qu+a+c+k/i); assert.equal(s.finished, false);
      assert.equal(await page.locator("#q .pips").count(), 0, "try pips are back (Tony, Nov 3 16:23: hidden)");
      const sel = touch ? "#fb .cluck" : "#q .chk .cluck";
      if (touch) assert.equal(await page.$("#q .chk .cluck"), null, "phones: the Scratchpad button sits on Check's row, so the hint goes under the question");
      else {
        const [hint, go] = await page.evaluate(() => [document.querySelector("#q .chk .cluck"), document.querySelector("#mcGo")].map(e => e && (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(e.getBoundingClientRect())));
        assert.ok(hint && hint.right <= go.left && hint.top < go.bottom && hint.bottom > go.top, "a short hint sits left of Check, on its row (Tony, Oct 5) " + JSON.stringify([hint, go]));
        assert.equal(await page.$("#fb .cluck"), null, "not twice");
      }
      assert.equal(await page.$eval(sel, e => getComputedStyle(e).backgroundColor), await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--float").trim().replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgb(${[r, g, b].map(h => parseInt(h, 16)).join(", ")})`)), "the v7 hint card (app.css html.ui-v7 .chk .cluck: --float); the site's blue, not Cluck's orange");
      const t = await page.evaluate(() => window.__drill.state.tries.at(-1));
      assert.deepEqual([[...t.c].sort(), t.v, t.s, t.a.length], [["a", "b", "d"], "wrong", "b", 3]);   // copy payload: ids + letters per try
      const ls = await page.$$eval("#q .opt", (os, c) => c.map(id => os.find(o => o.dataset.id === id).dataset.l), t.c);
      assert.deepEqual(t.l, ls);
    });
    await step(`${name}: reload restores the strike and the ticks`, async () => {
      await page.reload(); await opened(page, CODE);
      await page.waitForFunction(() => document.querySelector('#q .opt.wrong[data-id="b"]') && document.querySelector('#q .opt[data-id="a"]')?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
      const s = await st(page);
      assert.deepEqual(s.wrong, ["b"]); assert.deepEqual(s.on, ["a", "d"]); assert.equal(s.go, false); assert.match(s.fb, /qu+a+c+k/i);
    });
    await step(`${name}: subset of correct = miss, out of tries, closed`, async () => {
      await tap(row(page, "d")); await check(page);
      const s = await st(page);
      assert.equal(s.finished, true); assert.match(s.fb, /Any unticked options\? Hmmm\./); assert.doesNotMatch(s.fb, /Out of tries|comes back around/);   // T17b-1 / Q13: no out-of-tries line
      assert.deepEqual(s.wrong, ["b"]); assert.deepEqual(s.right, [], "out of tries reveals no right row");
      assert.equal(await page.isVisible("#mcGo"), false);
      assert.equal(await page.isVisible("#q .chk .nx"), await page.isVisible("#qnav"), "closed: the labelled Next takes the Check slot (whenever the list is on)");
    });
    await ctx.close();

    const c2 = await browser.newContext({ viewport, hasTouch: touch, serviceWorkers: "block" }), p2 = await c2.newPage();
    await step(`${name}: right set = correct; survives a reload`, async () => {
      await p2.goto(`${BASE}/#${CODE}`); await opened(p2, CODE);
      await (touch ? row(p2, "c").tap() : row(p2, "c").click()); await (touch ? row(p2, "a").tap() : row(p2, "a").click());
      await check(p2);
      let s = await st(p2); assert.deepEqual(s.right, ["a", "c"]); assert.equal(s.finished, true); assert.deepEqual(await okRows(p2), ["a", "c"]);
      await p2.reload(); await opened(p2, CODE);
      await p2.waitForFunction(() => document.querySelector('#q .opt.right[data-id="a"]') && document.querySelector('#q .opt.right[data-id="c"]') && window.__drill.state.finished === true, null, { timeout: 5000 });
      s = await st(p2); assert.deepEqual(s.right, ["a", "c"]); assert.equal(s.finished, true); assert.deepEqual(await okRows(p2), ["a", "c"]);
    });
    await c2.close();

    /* prove mode (X + typed fix boxes) is gone in both modes (Tony, Oct 3): a prove-mode question is plain tick-the-true-ones */
    const c3 = await browser.newContext({ viewport, hasTouch: touch, serviceWorkers: "block" }), p3 = await c3.newPage();
    await step(`${name}: a prove-mode question has no X and no boxes; nothing ticked can be checked`, async () => {
      await p3.goto(`${BASE}/#CSCI26_A8F`); await opened(p3, "CSCI26_A8F");
      const r = row(p3, "a"); await (touch ? r.tap() : r.click()); await (touch ? r.tap() : r.click());
      assert.equal(await r.getAttribute("aria-checked"), "false"); assert.equal(await r.getAttribute("data-mark"), null, "X mark");
      assert.equal(await p3.locator("#q .fix").count(), 0);
      assert.equal((await st(p3)).go, false, "Check off");
    });
    await c3.close();
  }

  /* upload mode: gradeLocal + its saved signatures */
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), page = await ctx.newPage();
  await step("upload: miss, a repeat is free, reload keeps state, then the right set", async () => {
    await page.goto(BASE + "/");
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#upload")]);
    await fc.setFiles({ name: "all.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(FILE)) });
    await opened(page, "CSCI26_U01");
    await row(page, "a").click(); await check(page);
    let s = await st(page); assert.match(s.fb, /U01 miss/); assert.deepEqual(s.on, ["a"]); assert.deepEqual(s.wrong, []);
    assert.equal(await page.isDisabled("#mcGo"), true, "v7: after a wrong check the key sleeps until a tick changes, so the same set cannot be sent again");
    assert.equal(await page.evaluate(() => window.__drill.state.triesLeft), 1, "one try spent");
    await page.reload(); await opened(page, "CSCI26_U01");
    await page.waitForFunction(() => document.querySelector('#q .opt[data-id="a"]')?.getAttribute("aria-checked") === "true" && /U01 miss/.test(document.querySelector("#fb").textContent), null, { timeout: 5000 });
    s = await st(page); assert.deepEqual(s.on, ["a"]); assert.match(s.fb, /U01 miss/); assert.equal(s.finished, false);
    await row(page, "c").click(); await check(page);
    s = await st(page); assert.deepEqual(s.right, ["a", "c"]); assert.deepEqual(await okRows(page), ["a", "c"]);
  });

  await ctx.close();

  /* the hint beside Check: up to 2 lines, measured (Tony, Oct 5); longer goes under the question */
  const said = n => `QUACK. ${"Count the even ones again, then look at what you ticked last. ".repeat(n).trim()}`;
  for (const [n, where] of [[1, "row"], [8, "fb"]]) {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" }), p2 = await c2.newPage();
    await step(`desktop hint ${where === "row" ? "of 2 lines sits beside Check" : "longer than 2 lines goes under the question"}`, async () => {
      const f = structuredClone(FILE); f.problems[0].wrong[0].hint = said(n);
      await p2.goto(BASE + "/");
      const [fc] = await Promise.all([p2.waitForEvent("filechooser"), p2.click("#upload")]);
      await fc.setFiles({ name: "all.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(f)) });
      await opened(p2, "CSCI26_U01");
      await row(p2, "a").click(); await row(p2, "b").click(); await check(p2);
      await p2.waitForSelector(".cluck");
      const g = await p2.evaluate(() => { const m = document.querySelector(".cluck .md"), lh = parseFloat(getComputedStyle(m).lineHeight);
        return { row: !!document.querySelector("#q .chk .cluck"), fb: !!document.querySelector("#fb .cluck"), lines: Math.round(m.offsetHeight / lh), over: m.scrollWidth > m.clientWidth }; });
      assert.equal(g.row, where === "row", JSON.stringify(g)); assert.equal(g.fb, where === "fb", JSON.stringify(g));
      if (where === "row") { assert.equal(g.lines, 2, "the 2-line case: " + JSON.stringify(g)); assert.equal(g.over, false); }
    });
    await c2.close();
  }
  /* sugar kept rows (look B, Tony Oct 20; 1px since Nov 2, one line weight): a miss whose ticks are all right keeps those rows green and fixed; unticked right rows stay
     plain; a tap toasts once; arrows skip them; a reload keeps them. Diet, a struck try and ?keep=0 never keep. A7K: a, c are right */
  const replies = page => { const log = []; page.on("response", async r => { if (/\/check$/.test(r.url())) log.push(await r.json().catch(() => null)); }); return log; };
  const look = (page, id) => page.$eval(`#q .opt[data-id="${id}"]`, o => { const c = getComputedStyle(o), b = getComputedStyle(o.querySelector(".badge")), lt = getComputedStyle(o.querySelector(".lt"));
    return { kept: o.classList.contains("kept"), on: o.getAttribute("aria-checked"), ad: o.getAttribute("aria-disabled"), dis: o.disabled, ring: c.borderTopColor, bw: c.borderTopWidth,
      bg: c.backgroundColor, ink: c.color, lt: lt.color, badge: b.borderTopColor, badgeBg: b.backgroundColor, ok: !!o.querySelector('.badge path[d="M5 12.5l4.5 4.5L19 7.5"], .badge use[href="#i-ok"]'), label: o.getAttribute("aria-label") }; });
  const tok = (page, n) => page.evaluate(n => { const d = document.createElement("i"); d.style.color = `var(${n})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, n);
  const toastOn = page => page.evaluate(() => document.querySelector("#toast.on")?.textContent || "");
  for (const [name, viewport, touch] of [["phone", { width: 390, height: 844 }, true], ["desktop", { width: 1280, height: 900 }, false]]) {
    const ctx = await newCtx({ viewport, hasTouch: touch, serviceWorkers: "block" }), page = await ctx.newPage(), log = replies(page);
    const tap = (l, o) => touch ? l.tap(o) : l.click(o);
    await page.goto(`${BASE}/#${CODE}`); await opened(page, CODE);
    await step(`${name} sugar: a miss keeps only the ticked right row; the unticked right row stays plain`, async () => {
      const plain = await look(page, "a");
      await tap(row(page, "c")); await check(page);
      assert.deepEqual(log.at(-1).kept, ["c"], "the server sends the ticked right ids only");
      const c = await look(page, "c"), a = await look(page, "a"), [green, on] = await Promise.all(["--correct", "--correct-on"].map(n => tok(page, n)));
      const fill = await page.$eval('#q .opt[data-id="c"]', o => { const d = document.createElement("i"); d.style.color = "var(--mc-right)"; o.append(d); const v = getComputedStyle(d).color; d.remove(); return v; });   // v7 bento.css: the kept row fills with --mc-right (scoped to the rows)
      assert.deepEqual([c.kept, c.on, c.ad, c.dis, c.ok], [true, "true", "true", false, true]);
      assert.deepEqual([c.bw, c.bg, c.ink, c.lt, c.badge], ["0px", fill, on, on, green], "v7: no ring, a green fill, green-on words and letter");
      assert.equal(c.badgeBg, "rgba(0, 0, 0, 0)", "no blue fill in the square");
      assert.match(c.label, /, right, kept$/);
      assert.deepEqual(a, plain, "the unticked right row looks like any empty row");
      assert.doesNotMatch((await st(page)).fb, /\d\s*(of|\/)\s*\d/, "never a count");
    });
    // OLD LOOK until TQ-B625A2 is cured: red on v7 (no toast on kept row); its cure PR puts this back on v7
    const co = await newCtx({ viewport, hasTouch: touch, serviceWorkers: "block", ui: "off" }), po = await co.newPage();   // its own page: the steps around stay on v7
    const tapo = (l, o) => touch ? l.tap(o) : l.click(o);
    try { await po.goto(`${BASE}/#${CODE}`); await opened(po, CODE); await tapo(row(po, "c")); await check(po); }   // the same miss: c is kept
    catch (e) { console.log("     old-look kept row not set up:", e.message.split("\n")[0]); }   // the two steps below then say FAIL themselves
    await step(`${name} sugar: tapping a kept row changes nothing and toasts once`, async () => {
      await tapo(row(po, "c"), { force: true });
      assert.equal(await toastOn(po), "That one's already correct!");
      assert.equal((await look(po, "c")).on, "true");
      await po.evaluate(() => document.querySelector("#toast").classList.remove("on"));
      await tapo(row(po, "c"), { force: true });
      assert.equal(await toastOn(po), "", "once per question");
      await row(po, "c").focus(); await po.keyboard.press(" ");
      assert.deepEqual((await st(po)).on, ["c"], "Space on a kept row: no change");
    });
    /* W102 blur (TOAST.md round 5, the #317 rule on the old #toast): at rest no transform and no held animation (fill `backwards`, never
       `both`), on whole px, so Windows keeps subpixel AA on the words. The MC row toast: its top is the row's middle, the one fractional case */
    await step(`${name} W102 blur: the #toast on a kept row rests untransformed, with no held animation, on whole px`, async () => {
      await po.evaluate(() => { window.__drill.state.keptTold = false; });
      await tapo(row(po, "c"), { force: true });
      await po.waitForFunction(() => { const t = document.querySelector("#toast.on"); if (t) t.dispatchEvent(new PointerEvent("pointerenter")); return !!t; });
      await settled(po, "#toast");                                          // the .3 s toast-in has ended: no animation holds the card
      const t = await po.evaluate(() => { const e = document.querySelector("#toast"), r = e.getBoundingClientRect();
        return { on: e.classList.contains("on"), row: e.classList.contains("row"), tf: getComputedStyle(e).transform, anim: e.getAnimations().length, px: [e.style.left, e.style.top, r.left, r.top] }; });
      assert.deepEqual([t.on, t.row], [true, true], "the row toast is up " + JSON.stringify(t));
      assert.equal(t.tf, "none", "the words rest untransformed");
      assert.equal(t.anim, 0, "no animation holds the card");
      assert.ok(t.px.map(parseFloat).every(Number.isInteger), "whole px " + t.px);
      await po.evaluate(() => document.querySelector("#toast").click());   // tap closes it (STYLE §3)
    });
    await co.close();
    await step(`${name} sugar: arrows skip the kept row`, async () => {
      const ids = await page.$$eval("#q .opt", os => os.map(o => o.dataset.id)), live = ids.filter(x => x !== "c");
      await row(page, live[0]).focus();
      for (let i = 1; i < live.length; i++) { await page.keyboard.press("ArrowDown"); assert.equal((await st(page)).focus, live[i]); }
      await page.keyboard.press("ArrowDown"); assert.equal((await st(page)).focus, live[0], "wraps, never lands on c");
    });
    await step(`${name} sugar: a reload keeps the row; the right set then turns it right`, async () => {
      await page.reload(); await opened(page, CODE);
      await page.waitForFunction(() => !!document.querySelector('#q .opt.kept[data-id="c"]'), null, { timeout: 5000 });
      const c = await look(page, "c"); assert.deepEqual([c.kept, c.on, c.ad], [true, "true", "true"]);
      assert.equal((await look(page, "a")).kept, false);
      await tap(row(page, "a")); await check(page);
      const s = await st(page); assert.deepEqual(s.right, ["a", "c"]); assert.equal(s.finished, true);
      assert.equal(await page.locator("#q .opt.kept").count(), 0, "kept turns right in place");
    });
    await ctx.close();

    const c2 = await newCtx({ viewport, hasTouch: touch, serviceWorkers: "block" }), p2 = await c2.newPage(), l2 = replies(p2);
    await step(`${name} sugar: a struck try keeps nothing (its other ticks are not proven right)`, async () => {
      await p2.goto(`${BASE}/#${CODE}`); await opened(p2, CODE);
      await (touch ? row(p2, "c").tap() : row(p2, "c").click()); await (touch ? row(p2, "b").tap() : row(p2, "b").click()); await check(p2);
      assert.equal(l2.at(-1).struck, "b"); assert.equal(l2.at(-1).kept, undefined);
      assert.equal(await p2.locator("#q .opt.kept").count(), 0); assert.deepEqual((await st(p2)).on, ["c"]);
    });
    await c2.close();

    for (const [what, mk, url] of [["diet", browser.newContext, `${BASE}/#${CODE}`], ["?keep=0", newCtx, `${BASE}/?keep=0#${CODE}`]]) {
      const c3 = await mk({ viewport, hasTouch: touch, serviceWorkers: "block" }), p3 = await c3.newPage(), l3 = replies(p3);
      await step(`${name} ${what}: a miss keeps nothing; the tick stays a plain blue tick`, async () => {
        await p3.goto(url); await opened(p3, CODE);
        await (touch ? row(p3, "c").tap() : row(p3, "c").click()); await check(p3);
        assert.equal(l3.at(-1).error, "incomplete");
        if (what === "diet") assert.equal(l3.at(-1).kept, undefined, "diet: the server never sends kept");
        const c = await look(p3, "c"); assert.deepEqual([c.kept, c.on, c.ad], [false, "true", null]);
        await (touch ? row(p3, "c").tap() : row(p3, "c").click()); assert.equal((await look(p3, "c")).on, "false", "unticks as today");
      });
      await c3.close();
    }
  }
  const c4 = await newCtx({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p4 = await c4.newPage();
  await step("upload sugar: gradeLocal keeps the ticked right row the same way", async () => {
    await p4.goto(BASE + "/");
    const [fc] = await Promise.all([p4.waitForEvent("filechooser"), p4.click("#upload")]);
    await fc.setFiles({ name: "all.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(FILE)) });
    await opened(p4, "CSCI26_U01");
    await row(p4, "a").click(); await check(p4);
    assert.deepEqual(await p4.$$eval("#q .opt.kept", os => os.map(o => o.dataset.id)), ["a"]);
    assert.deepEqual(await p4.evaluate(() => window.__drill.state.tries.at(-1).k), ["a"]);
    await row(p4, "a").click({ force: true }); assert.deepEqual((await st(p4)).on, ["a"]);
    await row(p4, "b").click(); await check(p4);                 // out of tries: the T19 reveal. Kept = yours, solid; the missed c dashed
    await p4.waitForSelector('#q .opt.right[data-id="c"]');
    const cls = await p4.$$eval("#q .opt.right", os => Object.fromEntries(os.map(o => [o.dataset.id, o.classList.contains("reveal")])));
    assert.deepEqual(cls, { a: false, c: true });
    assert.equal(await p4.locator('#q .opt.kept[data-id="c"]').count(), 0, "the unticked right row never keeps");
  });
  await c4.close();
  const c5 = await newCtx({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p5 = await c5.newPage();
  await step("upload grid: 2 rows get two tries, the how line says any set of ticks is an answer, nothing ticked can be right", async () => {
    await p5.goto(BASE + "/");
    const [fc] = await Promise.all([p5.waitForEvent("filechooser"), p5.click("#upload")]);
    await fc.setFiles({ name: "grid.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(FILE3)) });
    await opened(p5, "CSCI26_U03");
    assert.match(await p5.textContent("#how"), /There may be none, some, or all\./);
    await row(p5, "b").click(); await check(p5);
    let s = await st(p5); assert.deepEqual(s.wrong, ["b"]); assert.match(s.fb, /U03 b/); assert.equal(s.finished, false, "a 2-row grid keeps two tries");
    assert.equal(await p5.evaluate(() => window.__drill.state.triesLeft), 1);
    await skipRetryWait(p5);                                      // v7: the key sleeps 10 s after a wrong check and wakes only on a tick change
    await row(p5, "a").click(); await row(p5, "a").click();       // ticked and unticked: still "none"
    await p5.click("#mcGo");                                      // nothing ticked now: the key (no right row lights up, so no check() wait)
    await p5.waitForFunction(() => window.__drill.state.finished, null, { timeout: 4000 });
    s = await st(p5); assert.equal(s.finished, true); assert.deepEqual(s.wrong, ["b"]);
    assert.equal(await p5.evaluate(() => window.__drill.state.tries.at(-1).c.length), 0);
  });
  await c5.close();
  const c6 = await newCtx({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p6 = await c6.newPage();
  await step("upload grid: a right 'tick none' turns every row and Next to the right look (live and after a reload)", async () => {
    await p6.goto(BASE + "/");
    const [fc] = await Promise.all([p6.waitForEvent("filechooser"), p6.click("#upload")]);
    await fc.setFiles({ name: "grid.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ v: 20261022, problems: [{ ...FILE3.problems[0], code: "CSCI26_U04" }] })) });
    await opened(p6, "CSCI26_U04");
    await p6.click("#mcGo");                                      // zero ticks = the key
    await p6.waitForFunction(() => window.__drill.state.finished, null, { timeout: 4000 });
    const CHIP = "rgb(185, 211, 251)";   // every Next is ice (--action; was --chip rgb(40,51,82), Dec 29), no green face (twin: verdict-card.pw)
    const look = () => p6.evaluate(() => {
      const nx = document.querySelector("#q .nx");
      return { rows: [...document.querySelectorAll("#q .opt")].map(o => o.classList.contains("right")), nx: nx && getComputedStyle(nx).backgroundColor, bad: !!nx && nx.matches(".k-bad, .k-wait") };
    });
    const rest = async () => { await p6.waitForSelector("#q .nx:not(.k-ok)"); await p6.mouse.move(1, 1); await settled(p6, "#q .nx"); };   // v7: the key holds its green tick 600 ms, then exits to Next
    await rest();
    let l = await look(); assert.deepEqual(l.rows, [true, true], "every unticked row wears the right look"); assert.deepEqual([l.nx, l.bad], [CHIP, false], "Next is the right-answer Next");
    await p6.reload(); await opened(p6, "CSCI26_U04"); await p6.waitForSelector("#q .nx");
    await rest(); l = await look(); assert.deepEqual(l.rows, [true, true], "restored: the same"); assert.deepEqual([l.nx, l.bad], [CHIP, false], "restored: Next the same");
  });
  await c6.close();
} finally { await browser.close(); srv.kill(); }
if (fails) { console.log(`${fails} failing`); process.exit(1); }
console.log("all ok");
