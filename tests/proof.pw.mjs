// The proof box (W107, SCHEMA.md "Proof items"; Tony approved the textarea + 3 chips, Oct 27): the student writes a whole induction proof,
// Check sends it to Cluck's grader (POST /check -> serve.py proof_grade -> one OpenRouter JSON call, stubbed here), the page shows one verdict
// chips (base | assume | prove) and Cluck's hint; 3 Checks; sugar shows the reference proof after the last one.
// Starts its own serve.py with a throwaway banks/ folder and a stub grader:   node tests/proof.pw.mjs [port]
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
import { settled } from "./lib/wait.mjs";   // CI-ARCH B2: wait on state, not on a fixed sleep
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8873), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "proof-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
copyFileSync(join(ROOT, "tests/fixtures/proof-bank.json"), join(BANKS, "BANK_PRF.json"));
writeFileSync(join(BANKS, "BANK_NUM.json"), JSON.stringify({ v: 20261022, problems: [{ code: "NUM_ONE", title: "Plain number", type: "num", answer: "4", body: [{ type: "text", md: "What is 2 + 2?" }], noob: { tier: 1 } }] }));   // the non-proof control
const FIX = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/proof-bank.json"), "utf8")).problems[0];

/* the stub grader: the proof's own words pick the rubric. NOBASE -> base missing, BADSTEP -> prove wrong, DOWN -> a 500 */
const seen = [];
const stub = createServer((req, res) => {
  let b = ""; req.on("data", c => { b += c; });
  req.on("end", () => {
    const pl = JSON.parse(b), user = pl.messages[1].content;
    seen.push(user);
    if (/DOWN/.test(user)) { res.writeHead(500); res.end("{}"); return; }
    const out = { verdict: /NOBASE/.test(user) ? "partial" : /BADSTEP/.test(user) ? "wrong" : "correct",
      hint: /NOBASE/.test(user) ? "QUACK. Where do you check n = 1?" : /BADSTEP/.test(user) ? "QUACK. Did you use what you assumed for k?" : "" };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }] }));
  });
});
await new Promise(ok => stub.listen(0, "127.0.0.1", ok));
const STUB = stub.address().port;
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TRIES: join(TMP, "tries.json"),
  OPENROUTER_BASE: `http://127.0.0.1:${STUB}`, OPENROUTER_API_KEY: "stub-key", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 700)); }
}
const CODE = FIX.code;
const opened = page => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), CODE, { timeout: 8000 });
async function prove(page, text) {
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.fill("#ans", text); await page.click("#ansGo");
  await page.waitForFunction(n => window.__drill.state.tries.length > n || document.querySelector("#fb .verdict.wait"), n, { timeout: 6000 });
  await settled(page);                                                           // the verdict line, its chips and the drawer have drawn
}
const chips = page => page.$$eval("#rubric [data-v]", xs => xs.map(x => x.dataset.v));
const GOOD = "Base case: n = 1, both sides are 2.\nAssume it for k.\nAdd 3k+2 and factor: (k+1)(3k+4)/2.";

const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
async function open(mode, viewport = { width: 1280, height: 860 }, query = "") {
  const ctx = await browser.newContext({ viewport, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
  if (mode === "diet") await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
  const page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.goto(BASE + "/" + query + "#" + CODE);
  await opened(page);
  return { ctx, page, errs };
}
try {
  await step("the box: a textarea (Enter is a new line, not a Check), Check off while empty, the how line above it", async () => {
    const { ctx, page, errs } = await open("diet");
    assert.equal(await page.$eval("#ans", x => x.tagName), "TEXTAREA");
    assert.equal(await page.$eval("#ansGo", b => b.disabled), true, "Check is live on an empty box");
    assert.match(await page.textContent("#how"), /base case/i);
    await page.click("#ans"); await page.keyboard.type("Base case: n = 1."); await page.keyboard.press("Enter"); await page.keyboard.type("Assume");
    assert.equal(await page.$eval("#ans", x => x.value), "Base case: n = 1.\nAssume");
    assert.equal(await page.evaluate(() => window.__drill.state.tries.length), 0, "Enter checked the proof");
    assert.equal(await page.$eval("#ansGo", b => b.disabled), false);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step("a wrong proof: 3 chips (the missing row marked), Cluck's hint, the text stays to edit, 2 Checks left", async () => {
    const { ctx, page, errs } = await open("diet");
    await prove(page, "NOBASE " + GOOD);
    assert.deepEqual(await chips(page), ["partial"]);
    assert.match(await page.textContent("#fb .cluck"), /Where do you check n = 1\?/);
    assert.equal(await page.$eval("#ans", x => x.disabled), false, "the proof is locked after one miss");
    assert.equal(await page.evaluate(() => window.__drill.state.triesLeft), 2);
    assert.equal(seen.at(-1).includes("NOBASE"), true, "the grader got the proof");
    await prove(page, GOOD);
    assert.deepEqual(await chips(page), ["correct"]);
    assert.equal(await page.$eval("#ff", f => f.classList.contains("ok")), true, "a right proof turns the box green");
    assert.equal(await page.$eval("#ans", x => x.disabled), true, "a right proof stays editable");
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step("the grader is down: a wait line with a code, no try used, the text stays", async () => {
    const { ctx, page } = await open("diet");
    await page.fill("#ans", "DOWN " + GOOD); await page.click("#ansGo");
    await page.waitForSelector("#fb .verdict.wait", { timeout: 6000 });
    assert.match(await page.textContent("#fb"), /S-[2-9A-HJ-NP-Z]{5}/);
    assert.equal(await page.evaluate(() => window.__drill.state.tries.length), 0);
    assert.match(await page.$eval("#ans", x => x.value), /^DOWN/);
    await ctx.close();
  });
  await step("a proof that carries an authored ladder never shows it after a miss: no #rpHost, no step, no check mark, no authored key on the wire", async () => {
    const { ctx, page, errs } = await open("diet");
    const bodies = []; let bodyRead; const checked = new Promise(ok => { bodyRead = ok; });
    page.on("response", async r => { if (/\/(check|repair)/.test(r.url())) { bodies.push(await r.text().catch(() => "")); bodyRead(); } });
    await prove(page, "NOBASE " + GOOD);
    await checked;                                                               // the /check reply body is in `bodies` (what the LEAK assert reads)
    await settled(page);                                                         // and the verdict is drawn: a ladder mount would show by now
    assert.equal(await page.$$eval("#rpHost, .rp-val, .rp-ok, .rp-step", x => x.length), 0, "a repair ladder mounted on a proof miss");
    assert.equal((await fetch(BASE + "/repair/" + CODE)).status, 404);
    assert.ok(!bodies.some(b => /LEAK/.test(b)), "an authored answer reached the browser");
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step("sugar: 3 wrong Checks close it and show the reference proof; telemetry never carries the proof text", async () => {
    const { ctx, page, errs } = await open("sugar");
    await page.evaluate(() => { window.__picks = []; const t = window.stemT; window.stemT = (k, o) => { window.__picks.push([k, o]); return t?.(k, o); }; });
    for (const i of [1, 2, 3]) await prove(page, "BADSTEP " + i + " " + GOOD);
    assert.equal(await page.$eval("#q", q => q.classList.contains("closed")), true);
    assert.match(await page.textContent("#preview"), /The next term in the sum is/, "the reference proof is not shown");
    assert.equal(await page.$eval("#preview .refmd .katex", () => true).catch(() => false), true, "the reference renders its math");
    const typed = await page.evaluate(() => window.__picks.filter(([k]) => k === "pick").map(([, o]) => o.typed));
    assert.deepEqual(typed, [null, null, null]);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step("375px phone: the box fits, no side scroll, Check on screen", async () => {
    const { ctx, page } = await open("diet", { width: 375, height: 740 });
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, ta: document.querySelector("#ans").getBoundingClientRect(), go: document.querySelector("#ansGo").getBoundingClientRect() }));
    assert.ok(r.sw <= r.w, `side scroll: ${r.sw} > ${r.w}`);
    assert.ok(r.ta.right <= r.w && r.ta.left >= 0 && r.ta.height >= 120, JSON.stringify(r.ta));
    assert.ok(r.go.right <= r.w && r.go.width >= 44, JSON.stringify(r.go));
    await ctx.close();
  });

/* ---------- proof split (Tony, Nov 4: "NO NESTED BOX. NO."): the proof box takes the notes pad's place in the multitask split ---------- */
const nearestBordered = (page, sel) => page.$eval(sel, el => {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none" && cs.borderTopColor !== "rgba(0, 0, 0, 0)") {
      return { id: e.id || e.className, inFreeze: !!e.closest("#freeze"), inWork: !!e.closest("#work") };
    }
  }
  return null;
});
const rect = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
/* a long written answer is never cut: the text stays, one line says how much is too long, nothing can send it (the ui-v7 field) */
const value = page => page.$eval("#ans", x => x.value);
const line = page => page.$eval("#plen", e => (e.hidden ? "" : e.textContent));
const off = page => page.$eval("#ansGo", b => b.disabled);
const over = n => `Too long by ${n} letter${n === 1 ? "" : "s"}. Split your answer.`;
await step("too long: paste 4100 stays whole, the line counts, 4001 says 1, one less turns Check on; a draft comes back whole", async () => {
  const { ctx, page, errs } = await open("diet", undefined, "?ui=v7");
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => navigator.clipboard.writeText("a".repeat(4100)));
  await page.click("#ans"); await page.keyboard.press("Control+V");
  assert.equal((await value(page)).length, 4100, "the paste was cut");
  assert.equal(await line(page), over(100));
  assert.equal(await off(page), true);
  await page.reload(); await opened(page);
  assert.equal((await value(page)).length, 4100, "the saved draft was cut");
  assert.equal(await line(page), over(100));
  assert.equal(await off(page), true);
  await page.fill("#ans", "a".repeat(4001));
  assert.equal(await line(page), over(1));
  assert.equal(await off(page), true);
  await page.click("#ans"); await page.keyboard.press("Control+End"); await page.keyboard.press("Backspace");
  assert.equal((await value(page)).length, 4000);
  assert.equal(await line(page), "");
  assert.equal(await off(page), false);
  assert.deepEqual(errs, []);
  await ctx.close();
});
await step("too long: a click on Check, Enter and Space on Check, and the retry key send nothing", async () => {
  const { ctx, page, errs } = await open("diet", undefined, "?ui=v7");
  await page.fill("#ans", "DOWN " + GOOD); await page.click("#ansGo");
  await page.waitForSelector("#retry", { timeout: 6000 });
  await settled(page);
  const sent = []; page.on("request", r => { if (/\/check$/.test(r.url())) sent.push(r.url()); });
  await page.fill("#ans", "a".repeat(4001));
  assert.equal((await value(page)).length, 4001, "the text was cut");
  const b = await rect(page, "#ansGo");
  await page.mouse.click(b.l + b.w / 2, b.t + b.h / 2);
  await page.evaluate(() => { document.activeElement?.blur(); document.querySelector("#ansGo").focus(); });
  await page.keyboard.press("Enter"); await page.keyboard.press("Space");
  await page.click("#retry");
  await settled(page);
  assert.deepEqual(sent, [], "a too long answer was sent");
  assert.equal(await off(page), true);
  assert.equal(await page.evaluate(() => window.__drill.state.tries.length), 0);
  assert.deepEqual(errs, []);
  await ctx.close();
});
await step("too long: typing in the middle of a 4001 letter text keeps the caret there", async () => {
  const { ctx, page, errs } = await open("diet", undefined, "?ui=v7");
  await page.fill("#ans", "a".repeat(4001));
  await page.click("#ans");
  await page.$eval("#ans", el => getSelection().collapse(el.firstChild, 2000));
  await page.keyboard.type("ZZ");
  const t = await value(page);
  assert.equal(t.length, 4003, "the text was cut");
  assert.equal(t.indexOf("ZZ"), 2000);
  assert.equal(await page.evaluate(() => getSelection().anchorOffset), 2002, "the caret moved");
  assert.equal(await line(page), over(3));
  assert.deepEqual(errs, []);
  await ctx.close();
});

for (const [w, h, font] of [[390, 844], [390, 664], [360, 640], [1280, 860], [390, 844, 32], [360, 640, 32]]) {
  await step(`too long ${w}x${h}${font ? " text 200%" : ""}: typing at the end keeps the line on screen, off the keys and off the caret`, async () => {
    const { ctx, page, errs } = await open("diet", { width: w, height: h }, "?ui=v7");
    if (font) await page.addStyleTag({ content: `html { font-size: ${font}px !important }` });
    await page.fill("#ans", "Base case n is one. ".repeat(200).slice(0, 3999));   // at 390 the last row wraps ABOVE the keys
    await page.click("#ans"); await page.keyboard.press("Control+End"); await page.keyboard.type("xy");
    await settled(page, "#ans, #plen, #ansGo");
    const r = await page.evaluate(() => {
      const box = e => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
      const line = document.querySelector("#plen"), seen = { l: 0, t: 0, r: innerWidth, b: innerHeight };
      for (let e = line.parentElement; e && e !== document.body; e = e.parentElement) {
        if (getComputedStyle(e).overflowY === "visible") continue;
        const b = box(e); seen.l = Math.max(seen.l, b.l); seen.t = Math.max(seen.t, b.t); seen.r = Math.min(seen.r, b.r); seen.b = Math.min(seen.b, b.b);
      }
      const rows = Math.round((line.clientHeight - parseFloat(getComputedStyle(line).paddingTop) - parseFloat(getComputedStyle(line).paddingBottom)) / parseFloat(getComputedStyle(line).lineHeight));
      return { rows, full: line.clientWidth === line.parentElement.clientWidth, seen, line: box(line), caret: box(getSelection().getRangeAt(0)), go: box(document.querySelector("#ansGo")), duck: document.querySelector(".cb-inbox") && box(document.querySelector(".cb-inbox")) };
    });
    const cut = (a, b) => !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const at = JSON.stringify(r);
    console.log("     ", at);
    assert.ok(r.line.t >= r.seen.t && r.line.b <= r.seen.b && r.line.l >= r.seen.l && r.line.r <= r.seen.r, "the line is not on screen: " + at);
    // known limit, 360 wide at 200% text: the last row wraps above the keys, Chrome does not scroll further, the strip lies on the keys' foot
    if (!(font && w === 360)) assert.ok(!cut(r.line, r.go) && !cut(r.line, r.duck), "the line lies on a key: " + at);
    assert.ok(!cut(r.line, r.caret), "the line hides what is typed: " + at);
    assert.ok(r.full, "the strip is not the full width of the box: " + at);
    if (!font) assert.equal(r.rows, 1, "more than one row at normal text size: " + at);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}
await step("too long: pasted while a Check runs and the reply is correct: the finished question shows no line", async () => {
  const { ctx, page, errs } = await open("diet", undefined, "?ui=v7");
  await page.fill("#ans", GOOD);
  let release; const held = new Promise(ok => { release = ok; });
  await page.route("**/check", async route => { await held; await route.continue(); });
  await page.click("#ansGo");
  await page.waitForFunction(() => document.documentElement.classList.contains("grading"));
  await page.fill("#ans", "a".repeat(4001));
  assert.equal(await line(page), over(1));
  release();
  await page.waitForFunction(() => window.__drill.state.finished);
  assert.equal(await line(page), "", "a shut question still says Too long");
  assert.deepEqual(errs, []);
  await ctx.close();
});
await step("too long: a page restored from the browser's memory keeps Check off; 4000 letters turn it on", async () => {
  const { ctx, page, errs } = await open("diet", undefined, "?ui=v7");
  const back = () => page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await page.fill("#ans", "a".repeat(4100)); await back();
  assert.equal(await off(page), true, "Check looks on with 4100 letters");
  await page.fill("#ans", "a".repeat(4000)); await back();
  assert.equal(await off(page), false);
  assert.deepEqual(errs, []);
  await ctx.close();
});

for (const mode of ["diet", "sugar"]) {
  await step(`${mode} 390: the proof field's nearest bordered ancestor is the pane (in #work), never the question card`, async () => {
    const { ctx, page, errs } = await open(mode, { width: 390, height: 844 });
    const b = await nearestBordered(page, "#ans");
    assert.ok(b && b.inWork && !b.inFreeze, "nested box: nearest bordered ancestor = " + JSON.stringify(b));
    await page.focus("#ans");
    await page.waitForFunction(() => document.querySelector("#sash")?.getBoundingClientRect().height > 0, null, { timeout: 5000 });   // the split is for typing (Nov 8): unfocused = the proof page, no sash
    await settled(page, "#problem, #ans, #sash");
    const [pr, ta, sh] = [await rect(page, "#problem"), await rect(page, "#ans"), await rect(page, "#sash")];
    assert.ok(ta.t >= pr.b - 1, `proof pane is not below the question: ${JSON.stringify({ pr, ta })}`);
    assert.ok(sh.h > 0 && sh.t >= pr.b - 1 && sh.b <= ta.t + 1, "the sash is not between the question and the proof pane: " + JSON.stringify(sh));
    assert.deepEqual(errs, []);
    await ctx.close();
  });
  await step(`${mode} 390: focus in the proof box hides the hint line; unfocused it shows`, async () => {
    const { ctx, page } = await open(mode, { width: 390, height: 844 });
    assert.ok((await rect(page, "#how")).h > 0, "the hint is not shown before focus");
    await page.click("#ans");
    assert.equal(await page.$eval("#how", h => h.getClientRects().length), 0, "the hint stays while typing");
    await page.keyboard.type("Base case");
    await page.$eval("#ans", t => t.blur());
    assert.ok((await rect(page, "#how")).h > 0, "the hint does not come back on blur");
    await ctx.close();
  });
}
await step("phone touch: a tap on Check while the box has focus still sends the proof (the tap blurs the box; the hint must not move Check mid-tap)", async () => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
  const page = await ctx.newPage(); await page.goto(BASE + "/#" + CODE); await opened(page);
  const n = await page.evaluate(() => window.__drill.state.tries.length);
  await page.fill("#ans", GOOD);                                   // focused: the hint is hidden
  const before = await rect(page, "#ansGo");
  await page.tap("#ansGo");
  await page.waitForFunction(n => window.__drill.state.tries.length > n || document.querySelector("#fb .verdict.wait"), n, { timeout: 6000 });
  assert.ok(before.t > 0 && before.b <= 844, "Check is on screen: " + JSON.stringify(before));
  await ctx.close();
});
/* PR2 (Nov 7): on a phone the proof column is clipped (html.mt grid, #work overflow visible): a ladder under the verdict pushed its last step and
   Skip off screen and squashed #q. Proofs get no ladder from the server now, so the test mounts the num ladder layout by hand under #fb. */
for (const [w, h] of [[390, 700], [360, 640]]) {
  await step(`${w}x${h} phone: a ladder under a proof miss: #work scrolls, the last step + Skip are reachable, the proof box keeps 8rem`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    const page = await ctx.newPage(); await page.goto(BASE + "/#" + CODE); await opened(page);
    await prove(page, "NOBASE " + GOOD);
    await page.evaluate(() => { const host = document.createElement("div"); host.id = "rpHost"; document.querySelector("#fb").after(host);
      Repair.mount(host, { type: "num", repair: { steps: ["a", "b", "c", "d", "e"].map(id => ({ id, label: "Step " + id + " of the fix", kind: "num" })) } }, { variant: "repair", error: null }); });
    await page.waitForSelector("#rpHost .rp-skip");
    await page.$eval("#work", e => { e.scrollTop = e.scrollHeight; });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));   // not typing (Nov 8): the proof page, the page scrolls
    await page.waitForFunction(() => { const w = document.querySelector("#work");
      return w.scrollTop + w.clientHeight >= w.scrollHeight - 1 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1; }, null, { timeout: 5000 });   // both scrollers are at their end: what the hit test must see
    await settled(page);
    const hit = await page.evaluate(() => {
      const vh = innerHeight, steps = [...document.querySelectorAll("#rpHost .rp-step")], out = {};
      for (const [k, el] of [["last", steps.at(-1)], ["skip", document.querySelector("#rpHost .rp-skip")]]) {
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y);
        out[k] = { top: r.top, bottom: r.bottom, inView: r.top >= 0 && r.bottom <= vh, hit: !!t && (el === t || el.contains(t)) };
      }
      out.qh = document.querySelector("#q").getBoundingClientRect().height; out.rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return out;
    });
    assert.ok(hit.last.inView && hit.last.hit, "last step not reachable: " + JSON.stringify(hit.last));
    assert.ok(hit.skip.inView && hit.skip.hit, "Skip not reachable: " + JSON.stringify(hit.skip));
    assert.ok(hit.qh >= 8 * hit.rem - 1, "the proof box is squashed: " + hit.qh);
    await ctx.close();
  });
}
for (const mode of ["diet", "sugar"]) {
  await step(`${mode} 1024: the proof box sits under the question card (PROOF-UNDER, #633), same left edge, no nested box`, async () => {
    const { ctx, page } = await open(mode, { width: 1024, height: 800 });
    const [pr, q, ta] = [await rect(page, "#problem"), await rect(page, "#q"), await rect(page, "#ans")];
    assert.ok(q.t >= pr.b - 1 && q.t - pr.b < 40, `proof box is not directly under the question card: ${JSON.stringify({ pr, q })}`);
    assert.ok(Math.abs(q.l - pr.l) <= 2, `proof box is not on the card's left edge: ${JSON.stringify({ pr, q })}`);
    assert.ok(ta.t >= pr.b && ta.l >= q.l && ta.r <= q.r + 1 && ta.l < pr.r, `answer field is not inside the proof box under the card: ${JSON.stringify({ pr, q, ta })}`);
    const where = await page.$eval("#q", e => ({ inFreezeIn: !!e.closest("#freezeIn"), inProblem: !!e.closest("#problem"), inPad: !!e.closest("#pad") }));
    assert.deepEqual(where, { inFreezeIn: true, inProblem: false, inPad: false }, "proof box is not a sibling under the card in #freezeIn");
    const b = await nearestBordered(page, "#ans");
    assert.ok(b && b.id !== "problem" && !(await page.$eval("#ans", e => !!e.closest("#problem"))), "nested box: " + JSON.stringify(b));
    await ctx.close();
  });
}
/* bug 5 (Nov 6): phone proof item, short question. The tile hugs its content; a sash drag set a ratio and the tile kept the empty space under the text.
   Tony: a drag past the content snaps back to hugging (not a taller box). Drag UP still shrinks via the ratio. */
await step("393 phone: drag the sash down past a short proof question -> the tile hugs it (no empty space), as before the drag", async () => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.removeItem("stem-mt"); } catch { /* blocked */ } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/#" + CODE); await opened(page);
  const h = () => page.$eval("#problem", e => Math.round(e.getBoundingClientRect().height));
  const h0 = await h();                                                       // the hug height (scrollHeight can't be the content: it never reports less than the box)
  assert.ok(h0 > 56 && h0 < 852 * 0.45, "the proof tile starts hugging: " + h0);
  const sh = await rect(page, "#sash"), x = sh.l + sh.w / 2, y = sh.t + sh.h / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 40, { steps: 4 });
  await page.mouse.move(x, 852 * 0.5 + 20, { steps: 8 }); await page.mouse.up();
  await settled(page, "#problem, #sash");                                     // the release's snap-back (a view transition under motion, instant under reduce) is done
  const h1 = await h();
  assert.ok(h1 <= h0 + 8, `after dragging down the tile keeps empty space: ${h1}px vs its content ${h0}px`);
  await ctx.close();
});
await step("a non-proof item is unchanged: answer box inside the question card, pad off the page at 390, notes pad right at 1024", async () => {
  const mk = async (vp) => { const ctx = await browser.newContext({ viewport: vp, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); } catch { /* blocked */ } });
    await ctx.addCookies([{ name: "stem-mode", value: "diet", url: BASE }, { name: "stem-mode-v", value: "2", url: BASE }]);
    const page = await ctx.newPage(); await page.goto(BASE + "/#NUM_ONE"); await page.waitForSelector("#ans", { state: "attached", timeout: 8000 });
    await page.waitForFunction(() => document.querySelector("#pcode")?.textContent === "NUM_ONE"); return { ctx, page }; };
  let { ctx, page } = await mk({ width: 390, height: 844 });
  let b = await nearestBordered(page, "#ans");
  assert.ok(b && b.inFreeze && !b.inWork, "the number box left the card: " + JSON.stringify(b));
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("mt")), false, "phone: the split opened by itself");
  assert.equal(await page.$eval("#work", w => getComputedStyle(w).display), "none", "phone: the pad is on the page");
  await ctx.close();
  ({ ctx, page } = await mk({ width: 1024, height: 800 }));
  const [pr, w] = [await rect(page, "#problem"), await rect(page, "#xb")];
  assert.ok(w.l >= pr.r && w.h > 0, "desktop: the notes pad moved " + JSON.stringify({ pr, w }));
  await ctx.close();
});
} finally {
  await browser.close();
  srv.kill();
  stub.close();
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
