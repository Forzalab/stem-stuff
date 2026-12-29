// MC-BENTO smoke (PROTO-3WAY pick F, port f-port-mc; brain ui-polish/proto3way/SPEC.md R3 + R5, REVIEW2 section 3 items 1-2).
// Flag ON (?ui=v7): single-choice mc options lay out as a bento2 mosaic (12-col grid, a fraction stands 2 rows tall, short options sit in rows of 1-3),
// and every state is a fill step: NO border on idle / hover / picked / right / wrong / revealed, no lit-top shadow on a resting tile.
// Sentence options wrap inside bento3 tiles (no holes). Flag OFF: no .bento class, today's 1px --line edge.
// PHONE-FILL (<= 480px): justified rows fill the answer area (steps below). Own serve.py, throwaway banks. Smoke size, feature-local:   node tests/mc-bento.pw.mjs [port]      (SHOTS=<dir> also saves screenshots)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8896), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "mcbento-")), BANKS = join(TMP, "banks");
const ch = (...m) => m.map((md, i) => ({ id: "abcde"[i], md }));
const sac = n => ({ title: `Practice Exam 2, Question ${n}`, key: "Use: a\nAnswer: a", slip: { b: "b slip" } });
const mc = (code, choices, correct = "b", choice_style) => ({ code, type: "mc", shuffle: false, ...(choice_style ? { choice_style } : {}), body: [{ type: "text", md: "Solve for $x$: $x+2=11$" }], choices,
  correct, wrong: [{ choice: "a", hint: "QUACK. Not a." }, { choice: "c", hint: "QUACK. Not c." }], saccharine: sac(1) });
mkdirSync(BANKS);
writeFileSync(join(BANKS, "BANK_MB1.json"), JSON.stringify({ v: 20261022, problems: [
  mc("CALC1_MB01", ch("$13$", "$9$", "$\\dfrac{11}{2}$", "$-9$", "$22$"), "b", "math"),                                                   // the bank-sets CALC1_X2P shape: a fraction opens a mosaic
  { ...mc("CALC1_MB03", ch("$13$", "A fairly long answer that wraps over a couple of lines", "$\\dfrac{11}{2}$", "$-9$", "$22$"), ["a", "c"]), pick: "all", miss: "QUACK. miss",
    wrong: ["b", "d", "e"].map(c => ({ choice: c, error: "misread", hint: "QUACK. Not " + c })) },   // pick-all: bento too
  mc("CALC1_MB02", ch("It grows without bound as x increases to infinity, then levels off", "It stays constant on the whole interval", "It decreases and then levels off after a long time", "It oscillates forever around zero", "None of these statements is true")),   // sentences: list fallback
  mc("CALC1_MB04", ch("$1.11\\ \\text{N·m}$", "$-4.47\\ \\text{N·m}$", "$8.07\\ \\text{N·m}$", "$4.47\\ \\text{N·m}$", "$-5.37\\ \\text{N·m}$"), "b", "math"),   // real torque answers: \text{N·m} used to print a red \cdotp
  { code: "CALC1_MB05", type: "num", answer: "5", unit: "m/s^2", body: [{ type: "text", md: "Compute $5 \\times 1$." }], saccharine: sac(1) },   // AC6: the typed number box
] }));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: "2026-10-23", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 700)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* the answer's geometry is final: the bento / phone-fill write is in and unchanged across two frames (the guard may re-place once).
   This is the condition the old fixed pause in open() stood in for.
   E-TEST-07: the Promise form polled once (PW 1.63 ends the wait at its first resolution, even false), so this is a
   SYNC predicate with the snapshot cached on window (still()'s shape in easy.pw.mjs, cleared per call against a stale snap) */
const settled = async p => { await p.evaluate(() => { window.__bentoSnap = null; }); return p.waitForFunction(() => {
  const g = document.querySelector("#q .choices");
  const snap = !g ? "" : (g.style.gridTemplateRows || "") + "|" + [...g.children].map(c => c.style.gridColumn + c.style.gridRow).join("|");
  if (window.__bentoSnap === snap) return true; window.__bentoSnap = snap; return false;
}, null, { polling: "raf", timeout: 5000 }).catch(e => { throw new Error(`settled(#q .choices): still changing after 5000 ms (${e.message.split("\n")[0]})`); }); };
/* the option's look reached a state: its computed fill equals the expected one (the .18s transition has landed) */
const bgIs = (p, sel, color) => p.waitForFunction(([s, c]) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).backgroundColor === c; }, [sel, color], { timeout: 5000 });
async function open(flag, code, w = 390, h = 844, rootPx) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  await c.addInitScript(([f, px]) => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* */ }
    if (f === "on") localStorage.setItem("stem-ui", "v7");
    if (px) { const iv = setInterval(() => { const r = document.documentElement; if (r && r.style.fontSize !== px + "px") r.style.fontSize = px + "px"; }, 50); setTimeout(() => clearInterval(iv), 6000); } }, [flag, rootPx]);
  const p = await c.newPage();
  p.errs = []; p.on("pageerror", e => p.errs.push(String(e.message)));
  await p.goto(BASE + "/#BANK_MB1");
  await p.waitForFunction(() => /^CALC1_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 10000 });
  await p.evaluate(h => { location.hash = h; }, code);
  await p.waitForFunction(h => document.querySelector("#pcode")?.textContent === h, code, { timeout: 8000 });
  await p.waitForSelector("#qnav:not([hidden])", { timeout: 10000 });
  await p.evaluate(() => (document.fonts && document.fonts.ready) || true);   // text is only measure-honest once the fonts are in (bento re-keys on fonts.ready)
  await p.waitForFunction(() => !document.documentElement.classList.contains("ui-v7") || !!document.querySelector("#q .choices")?.dataset.bento || !!document.querySelector("#q > .ff#ff"), null, { timeout: 5000 });
  await settled(p);
  return [c, p];
}
const shot = async (p, name) => { if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); await p.screenshot({ path: join(process.env.SHOTS, name + ".png") }); } };
/* the computed look of an option: border widths, outline, box-shadow, fill */
const look = (p, sel) => p.evaluate(s => {
  const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e);
  return { bw: ["Top", "Right", "Bottom", "Left"].map(k => cs["border" + k + "Width"]).join(" "), outline: cs.outlineStyle, shadow: cs.boxShadow, bg: cs.backgroundColor, color: cs.color };
}, sel);
const boxes = p => p.evaluate(() => [...document.querySelectorAll("#q .ch")].map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }));
const rgb = h => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };

await step("flag on: idle / hover / picked have no border, no outline, no lit top; fills = REVIEW2 steps", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  const A = "#q .opt[data-id='a']", B = "#q .opt[data-id='b']";
  const idle = await look(p, A);
  assert.equal(idle.bw, "0px 0px 0px 0px", "idle border: " + idle.bw);
  assert.equal(idle.shadow, "none", "KEYFIX (mock MOCK-KEY-LIVE, Dec 21): a resting single-choice tile is flat, no drop shadow, no lit top: " + idle.shadow);
  assert.equal(idle.bg, rgb("#0d142a"), "idle = navy-800");
  await p.hover(A); await bgIs(p, A, rgb("#141d36"));
  const hov = await look(p, A);
  assert.equal(hov.bw, "0px 0px 0px 0px"); assert.equal(hov.bg, rgb("#141d36"), "hover = navy-700 float");
  await p.mouse.move(0, 0);
  await p.click(B); await bgIs(p, B, rgb("#102542"));
  const pick = await look(p, B);
  assert.equal(pick.bw, "0px 0px 0px 0px", "picked loses its 1px outline: " + pick.bw);
  assert.equal(pick.outline, "none");
  assert.equal(pick.shadow, "none");
  assert.equal(pick.bg, rgb("#102542"), "picked = blue-800 fill");
  await shot(p, "on-390-picked");
  await c.close();
});
await step("flag on: wrong = red-900 fill, right = green-900 fill, no border (text contrast >= 4.5)", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  await p.click("#q .opt[data-id='a']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='a']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  await p.waitForFunction(() => getComputedStyle(document.querySelector("#q #mcGo")).backgroundColor === "rgb(40, 51, 82)", null, { timeout: 5000 });   // C1: the tile key lights up over .2s
  const key = await p.evaluate(() => { const q = document.querySelector("#q"), g = q.querySelector(".choices"), k = q.querySelector(".chk.key-slot #mcGo"), c = getComputedStyle(k), a = k.querySelector(".ib1-go"), r = k.getBoundingClientRect(), sr = k.closest(".chk.key-slot").getBoundingClientRect(), gr = g.getBoundingClientRect(), root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return { bg: c.backgroundColor, w: r.width, h: r.height, root, arrow: !!a && getComputedStyle(a).display !== "none" && a.getBoundingClientRect().width === 24, sprite: getComputedStyle(k.querySelector(".ico")).display, rad: parseFloat(c.borderTopLeftRadius), inChk: !!k.closest(".chk"), layout: g.dataset.key, slotLast: g.lastElementChild === k.closest(".chk.key-slot"), flushRight: Math.abs(sr.right - gr.right) <= 1, slotW: sr.width, shadow: c.boxShadow, border: c.borderTopWidth }; });
  assert.equal(key.layout, "tile", "C1: the 5 math choices lay out in tile mode (key is the last 4rem tile): " + JSON.stringify(key));
  const lt = await p.evaluate(() => { const b = document.querySelector("#q .ch:has(.opt[data-id='b']) .badge"), c = getComputedStyle(b), r = getComputedStyle(document.documentElement); return { z: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, fs: c.fontSize, fw: c.fontWeight, tt: c.textTransform, root: r.getPropertyValue("--ans-letter-fs").trim() }; });
  assert.ok(Math.abs(parseFloat(lt.fs) - 12.8 * lt.z) <= .5 && lt.fw === "600" && lt.tt === "uppercase", "answer letter on the MC tile: the shared Major Third step -1 (12.8px), 600, uppercase: " + JSON.stringify(lt));
  assert.equal(key.bg, rgb("#283352"), "SHIPPED KEY: the MC key wears the typed key's --chip face: " + JSON.stringify(key));
  assert.ok(Math.abs(key.w - 4 * key.root) <= .5 && Math.abs(key.h - 4.5 * key.root) <= .5 && key.arrow && key.sprite === "none" && key.shadow === "none" && key.border === "0px", "C1 TILE KEY: the last 4rem x 4.5rem tile key, 24-grid arrow, no border/shadow: " + JSON.stringify(key));
  assert.ok(key.inChk && key.layout === "tile" && key.slotLast && key.flushRight && Math.abs(key.slotW - 4 * key.root) <= .5, "C1 TILE KEY: .chk.key-slot is the last flex item in .choices, 4rem wide, flush right: " + JSON.stringify(key));
  assert.ok(Math.abs(key.rad - key.root) <= .5, "C1 TILE KEY: radius 1rem (the tile radius): " + JSON.stringify(key));
  await p.click("#mcGo");
  await bgIs(p, "#q .opt[data-id='a']", rgb("#3e141e"));
  const w = await look(p, "#q .opt[data-id='a']");
  assert.equal(w.bw, "0px 0px 0px 0px"); assert.equal(w.bg, rgb("#3e141e"), "wrong = red-900");
  await shot(p, "on-390-wrong");
  const lum = s => { const m = s.match(/[\d.]+/g).map(Number).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
  const [x, y] = [lum(w.color), lum(w.bg)].sort((a, b) => b - a);
  assert.ok((x + 0.05) / (y + 0.05) >= 4.5, "wrong text contrast " + (x + 0.05) / (y + 0.05));
  const lcr = (a, b) => { const [m, n] = [lum(a), lum(b)].sort((u, v) => v - u); return (m + 0.05) / (n + 0.05); };
  const wl = await p.evaluate(() => getComputedStyle(document.querySelector("#q .opt[data-id='a'] .badge")).color);
  console.log("      wrong letter " + wl + " on " + w.bg + " = " + lcr(wl, w.bg).toFixed(2) + ":1");
  assert.ok(lcr(wl, w.bg) >= 4.5, "MCX-3: the letter on the red-900 fill keeps >= 4.5:1, not the dim --ink-letter: " + wl + " on " + w.bg);
  await p.click("#q .opt[data-id='b']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector("#mcGo").disabled);
  await p.click("#mcGo");
  await bgIs(p, "#q .opt[data-id='b']", rgb("#0c2c22"));
  const r = await look(p, "#q .opt[data-id='b']");
  assert.equal(r.bw, "0px 0px 0px 0px"); assert.equal(r.bg, rgb("#0c2c22"), "right = green-900");
  const rl = await p.evaluate(() => getComputedStyle(document.querySelector("#q .opt[data-id='b'] .badge")).color);
  console.log("      right letter " + rl + " on " + r.bg + " = " + lcr(rl, r.bg).toFixed(2) + ":1");
  assert.ok(lcr(rl, r.bg) >= 4.5, "MCX-3: the letter on the green-900 fill keeps >= 4.5:1: " + rl + " on " + r.bg);
  await shot(p, "on-390-right");
  await c.close();
});
await step("KEYFIX F1: right-answer letter = --correct-on after Check, first and second try (390+1280)", async () => {
  for (const [W, H] of [[390, 844], [1280, 800]]) for (const second of [false, true]) {
    const [c, p] = await open("on", "CALC1_MB01", W, H);
    if (second) { await p.click("#q .opt[data-id='a']"); await p.click("#mcGo"); await p.waitForFunction(() => document.querySelector("#q .opt[data-id='a'].wrong"), null, { timeout: 5000 }); }
    await p.click("#q .opt[data-id='b']");
    await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b']")?.getAttribute("aria-checked") === "true" && !document.querySelector("#mcGo")?.disabled, null, { timeout: 5000 });
    await p.click("#mcGo"); await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b'].right"), null, { timeout: 5000 });
    await bgIs(p, "#q .opt[data-id='b']", rgb("#0c2c22"));
    const got = await p.evaluate(() => getComputedStyle(document.querySelector("#q .opt[data-id='b'] .badge")).color);
    assert.equal(got, rgb("#b9efd8"), `${W} ${second ? "second" : "first"} try right letter --correct-on, got ${got}`);
    await c.close();
  }
});
await step("AC2/box: shown right tile fill >=3:1 and ink >=4.5:1; number box text >=4.5:1 and focus ring >=3:1", async () => {
  const MIX = `const rgba = css => { const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = String(css); cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
    const mix = (f, b, a) => ({ r: f.r * a + b.r * (1 - a), g: f.g * a + b.g * (1 - a), b: f.b * a + b.b * (1 - a), a: 1 });
    const L = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const behind = el => { let e = el.parentElement; while (e) { const c = rgba(getComputedStyle(e).backgroundColor), op = parseFloat(getComputedStyle(e).opacity); if (c.a * op === 1) return c; e = e.parentElement; } return rgba("#ffffff"); };`;
  for (const [W, H] of [[390, 844], [1280, 800]]) {
    /* AC2: the shown right tile after the last wrong try (sugar reveal) */
    const [c, p] = await open("on", "CALC1_MB01", W, H);
    await p.route("**/check", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ verdict: "wrong", triesLeft: 0, correct: "b" }) }));
    await p.click("#q .opt[data-id='a']");
    await p.waitForFunction(() => document.querySelector("#q .opt[data-id='a']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
    await p.click("#q #mcGo");
    await p.waitForSelector("#q .opt.right.reveal", { timeout: 5000 });
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await p.waitForFunction(() => { const e = document.querySelector("#q .opt.right.reveal"); return !!e && e.getAnimations().every(a => a.playState !== "running"); }, null, { timeout: 3000 });
    const rv = await p.evaluate(`(() => { ${MIX}
      const el = document.querySelector("#q .opt.right.reveal"), cs = getComputedStyle(el), bg = behind(el);
      const op = parseFloat(cs.opacity), fr = rgba(cs.backgroundColor), fill = mix({ ...fr, a: fr.a * op }, bg, Math.min(1, fr.a * op));
      const tx = rgba(getComputedStyle(el).color), tc = rgba(getComputedStyle(el.querySelector(".vg")).color);
      const text = mix({ ...tx, a: tx.a * op }, fill, tx.a * op), tick = mix({ ...tc, a: tc.a * op }, fill, tc.a * op);
      return { bg: cs.backgroundColor, behind: "rgb(" + bg.r + ", " + bg.g + ", " + bg.b + ")", fill: ratio(fill, bg), text: ratio(text, fill), tick: ratio(tick, fill), border: cs.borderTopWidth, shadow: cs.boxShadow };
    })()`);
    console.log(`      AC2 right reveal @${W}: fill/behind ${rv.fill.toFixed(2)}:1 (${rv.bg} on ${rv.behind}), text/fill ${rv.text.toFixed(2)}:1, tick/fill ${rv.tick.toFixed(2)}:1`);
    assert.ok(rv.fill >= 3, `AC2 right reveal fill vs behind >=3:1 @${W}: ${rv.fill.toFixed(2)}:1 (${rv.bg} on ${rv.behind})`);
    assert.ok(rv.text >= 4.5, `AC2 right reveal text vs fill >=4.5:1 @${W}: ${rv.text.toFixed(2)}:1`);
    assert.ok(rv.tick >= 4.5, `AC2 right reveal tick vs fill >=4.5:1 @${W}: ${rv.tick.toFixed(2)}:1`);
    assert.equal(rv.border, "0px", `AC2 reveal stays state by fill, no border @${W}: ${rv.border}`);
    await c.close();
    /* AC3: number box measurements (no repo box change; the two-picture handoff is .ev/box-variants.png) */
    const [ct, pt] = await open("on", "CALC1_MB05", W, H);
    await pt.mouse.move(0, 0);
    const readBox = () => pt.evaluate(`(() => { ${MIX}
      const f = document.querySelector("#q > .ff#ff"), cs = getComputedStyle(f), ins = f.querySelector("input.ans"), ics = getComputedStyle(ins), bg = behind(f);
      const op = parseFloat(cs.opacity), fr = rgba(cs.backgroundColor), fill = mix({ ...fr, a: fr.a * op }, bg, Math.min(1, fr.a * op));
      const tc = rgba(ics.color), text = mix({ ...tc, a: tc.a * op }, fill, tc.a * op);
      const rm = /((?:color\\([^)]*\\)|rgba?\\([^)]*\\))) 0px 0px 0px 2px/.exec(cs.boxShadow); let ring = null;
      if (rm) { const rc = rgba(rm[1]); ring = ratio(mix({ ...rc, a: rc.a * op }, bg, Math.min(1, rc.a * op)), bg); }
      return { fillBg: cs.backgroundColor, behind: "rgb(" + bg.r + ", " + bg.g + ", " + bg.b + ")", fill: ratio(fill, bg), text: ratio(text, fill),
        border: cs.borderTopWidth + " " + cs.borderTopStyle, outline: cs.outlineStyle + " " + cs.outlineWidth, shadow: cs.boxShadow, ring, transform: cs.transform };
    })()`);
    const rest = await readBox();
    await pt.locator("#ans").focus();
    await pt.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await pt.waitForFunction(() => { const f = document.querySelector("#q > .ff#ff"), c = getComputedStyle(f); return document.activeElement?.id === "ans" && /0px 0px 0px 2px/.test(c.boxShadow) && f.getAnimations().every(a => a.playState !== "running"); }, null, { timeout: 3000 });
    const focus = await readBox();
    console.log(`      AC3 number box @${W}: rest fill/page ${rest.fill.toFixed(2)}:1 (${rest.fillBg} on ${rest.behind}), text/fill ${rest.text.toFixed(2)}:1, border ${rest.border}; focus fill/page ${focus.fill.toFixed(2)}:1, ring/page ${focus.ring?.toFixed(2)}:1, outline ${focus.outline}`);
    assert.ok(rest.text >= 4.5 && focus.text >= 4.5, `number box text >=4.5:1 @${W}: rest ${rest.text.toFixed(2)}, focus ${focus.text.toFixed(2)}`);
    assert.equal(rest.border, "0px none", `number box rest stays borderless @${W}: ${rest.border}`);
    assert.ok(/inset/.test(rest.shadow), `number box rest keeps its inset well @${W}: ${rest.shadow}`);
    assert.equal(focus.border, "0px none", `number box focus stays borderless @${W}: ${focus.border}`);
    assert.ok(focus.ring >= 3, `number box focus ring vs page >=3:1 @${W}: ${focus.ring?.toFixed(2)}`);
    await ct.close();
  }
});
await step("flag off: no mosaic, today's 1px --line edge, no change", async () => {
  const [c, p] = await open("off", "CALC1_MB01");
  assert.equal(await p.evaluate(() => document.querySelector("#q .choices").classList.contains("bento")), false);
  assert.equal(await p.evaluate(() => document.querySelector("#q .choices").hasAttribute("data-bento")), false);
  assert.equal(await p.evaluate(() => !!document.querySelector("#q .ch[style*='grid']")), false);
  assert.equal((await look(p, "#q .opt[data-id='a']")).bw, "1px 1px 1px 1px");
  await p.click("#q .opt[data-id='b']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  assert.equal((await look(p, "#q .opt[data-id='b']")).bw, "1px 1px 1px 1px", "flag off picked keeps its edge");
  await c.close();
});
/* FLOW (question #737): answers flow down, one column count per set (1, or 2 / 3 only when every option measures one line at 16px), equal widths, natural heights, never clipped */
const flowMeasure = p => p.evaluate(() => {
  const g = document.querySelector("#q .choices"), os = [...g.querySelectorAll(".opt")], rs = os.map(o => o.getBoundingClientRect()), body = document.querySelector("#problem .blocks");
  const gr = g.getBoundingClientRect(), tops = {}; rs.forEach(r => (tops[Math.round(r.top)] ||= []).push(r));
  const rowList = Object.values(tops), text = g.dataset.cs !== "math", c0 = Math.max(...rowList.map(a => a.length)), mid = (gr.left + gr.right) / 2, key = g.dataset.key;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), gap = parseFloat(getComputedStyle(g).columnGap) || 0;
  const edge = a => Math.abs(a[0].left - gr.left) < 1.5 && Math.abs(a[a.length - 1].right - gr.right) < 1.5;
  const keySlot = g.querySelector(":scope > .chk.key-slot"), keyEl = keySlot && keySlot.querySelector("#mcGo"), kr = keyEl && keyEl.getBoundingClientRect();
  // math tile (C1): .choices is a wrapping flex row, the key is the last 4rem flex item on the last row; every row's tiles are equal width, full rows run edge to edge,
  // and the last row's tiles + key fill edge to edge with the .5rem flex gap (the key is full row height). math beside (1 col): the tiles stay full-width edge to edge.
  const tileRowsOk = rowList.length > 0 && rowList.every(a => new Set(a.map(r => Math.round(r.width))).size === 1 && Math.abs(a[0].left - gr.left) < 1.5)
    && rowList.slice(0, -1).every(a => Math.abs(a[a.length - 1].right - gr.right) < 1.5)
    && !!kr && Math.abs(rowList[rowList.length - 1].slice(-1)[0].right + gap - kr.left) <= 1.5 && Math.abs(kr.right - gr.right) <= 1.5
    && Math.abs(kr.top - rowList[rowList.length - 1].slice(-1)[0].top) <= 1.5 && Math.abs(kr.width - 4 * rem) <= .5 && Math.abs(kr.height - rowList[rowList.length - 1].slice(-1)[0].height) <= 1.5 && kr.height >= 4.5 * rem - .5;
  // math: every row has equal widths and runs edge to edge (no hole). C1 tile mode adds the 4rem key as the last flex item of the last row; beside 1-col keeps full-width rows.
  // MCX-2 / MCX-4 text look (single choice AND pick-all): ALL tiles one width and one height; a full row runs edge to edge, a short last row is CENTRED (|its middle - the grid's middle| < 1.5)
  const rowsOk = text ? new Set(rs.map(r => Math.round(r.width))).size === 1 && new Set(rs.map(r => Math.round(r.height))).size === 1 && rowList.every(a => a.length === c0 ? edge(a) : Math.abs((a[0].left + a[a.length - 1].right) / 2 - mid) < 1.5)
    : key === "tile" ? tileRowsOk : rowList.every(a => new Set(a.map(r => Math.round(r.width))).size === 1 && edge(a));
  return { z: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, rowsOk, key, keyRect: kr ? [Math.round(kr.left), Math.round(kr.top), Math.round(kr.width), Math.round(kr.height)] : null, sizes: rowList.map(a => a.length), cols: Math.max(...rowList.map(a => a.length)), mode: g.dataset.bento, fill: g.dataset.fill || "", ws: [...new Set(rs.map(r => Math.round(r.width)))], xs: [...new Set(rs.map(r => Math.round(r.left)))].length,
    fs: [...new Set(os.map(o => getComputedStyle(o.querySelector(".txt")).fontSize))], bodyFs: body ? getComputedStyle(body).fontSize : "16px", sw: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    clip: os.filter(o => { const t = o.querySelector(".txt"), tr = t.getBoundingClientRect(), b = o.getBoundingClientRect(); return tr.bottom > b.bottom - 2 || tr.top < b.top || o.scrollHeight > o.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1; }).length,
    inorder: rs.every((r, i) => !i || r.top > rs[i - 1].top - 2), small: rs.filter(r => r.width < 44 || r.height < 44).length };
});
for (const [W, H] of [[390, 844], [360, 740], [768, 844], [1366, 800]]) for (const code of ["CALC1_MB01", "CALC1_MB02", "CALC1_MB03", "CALC1_MB04"]) {
  await step(`flow @${W} ${code}: equal widths, one column count, 16px text (body step), no clipping, no h-scroll (text look: equal tiles, a short last row centred)`, async () => {
    const [c, p] = await open("on", code, W, H), m = await flowMeasure(p);
    assert.equal(m.mode, "flow"); assert.equal(m.fill, "");
    assert.ok(m.rowsOk, "every row: equal widths, edge to edge, no hole: " + JSON.stringify(m)); assert.ok(m.cols >= 1 && m.cols <= 3);
    assert.ok(m.sizes.every((k, i) => i === 0 || k <= m.sizes[i - 1]), "larger rows first: " + JSON.stringify(m)); assert.ok(m.fs.length === 1 && Math.abs(parseFloat(m.fs[0]) - 16 * m.z) <= .5, "TILE-BODY-STEP: choice text = the question body step (16px) (" + m.bodyFs + "): " + JSON.stringify(m));
    assert.equal(m.clip, 0, "nothing clipped: " + JSON.stringify(m)); assert.ok(m.sw, "no h-scroll"); assert.equal(m.small, 0, "tap >= 44");
    if (code === "CALC1_MB02") assert.equal(m.cols, W <= 768 ? 1 : m.cols, "MCX-2 TEXT: 1 column where a choice would wrap to 3+ lines in a 2-column tile (phone / tablet), a 2-column grid when they fit (desktop)");
    await shot(p, `flow-${W}-${code}`);
    await c.close();
  });
}
await step("shared answer letter (LETTER-STEP-1): MC (text look) + pick-all = Major Third step -1 (--fs--1, 12.8/16), 600, uppercase, dimmer --ink-letter #64729a; the MC letter 1rem inside its tile", async () => {
  for (const [W, H] of [[390, 844], [1280, 800]]) for (const code of ["CALC1_MB02", "CALC1_MB03"]) {
    const [c, p] = await open("on", code, W, H);
    const m = await p.evaluate(() => {
      const card = document.querySelector("#problem"), cs = getComputedStyle(card), cr = card.getBoundingClientRect();
      const g = document.querySelector("#q .choices"), all = g.classList.contains("all"), o = g.querySelector(".opt"), l = o.querySelector(all ? ".lt" : ".badge");
      const ls = getComputedStyle(l), lr = l.getBoundingClientRect(), root = getComputedStyle(document.documentElement);
      return { z: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, all, gx: g.getBoundingClientRect().x, x: lr.x, w: lr.width, fs: ls.fontSize, fw: ls.fontWeight, tt: ls.textTransform, color: ls.color, edge: cr.x + parseFloat(cs.paddingLeft), cols: g.dataset.cols, opl: parseFloat(getComputedStyle(o).paddingLeft), mcpl: parseFloat(getComputedStyle(g).getPropertyValue("--mc-pl")),
        root: { fs: root.getPropertyValue("--ans-letter-fs").trim(), lh: root.getPropertyValue("--ans-letter-lh").trim(), fw: root.getPropertyValue("--ans-letter-fw").trim(), tt: root.getPropertyValue("--ans-letter-tt").trim(), color: root.getPropertyValue("--ans-letter-color").trim() } };
    });
    assert.ok(m.root.fs === "0.8rem" && /^(16px|1rem)$/.test(m.root.lh) && m.root.fw === "600" && m.root.tt === "uppercase" && m.root.color === "#64729a", "ONE answer-letter definition in app.css: " + JSON.stringify(m.root));
    assert.ok(Math.abs(parseFloat(m.fs) - 12.8 * m.z) <= .5, `shared letter size (LETTER-STEP-1: Major Third step -1, 12.8px) @${W} ${code}: ${m.fs}`);
    assert.equal(m.fw, "600", `shared letter weight @${W} ${code}: ${m.fw}`);
    assert.equal(m.tt, "uppercase", `shared letter transform @${W} ${code}: ${m.tt}`);
    assert.equal(m.color, "rgb(100, 114, 154)", `shared letter colour @${W} ${code}: ${m.color} (--ink-letter, dimmer than --ink-qnum)`);
    if (!m.all && m.cols === "1") assert.ok(Math.abs(m.x - m.edge) <= 1 && Math.abs(m.x - (m.gx + m.opl)) <= 1, `MC letter (stacked) lines up with the question card text, tile padding-left = --mc-pl (owner Dec 6) @${W} ${code}: ${m.x} vs card text ${m.edge}, grid ${m.gx} + padding ${m.opl}`);
    else if (!m.all) assert.ok(Math.abs(m.x - (m.gx + 16 * m.z)) <= 1, `MC letter (2+ columns) sits 1rem inside its tile (owner Dec 6) @${W} ${code}: ${m.x} vs grid ${m.gx} + ${16 * m.z}`);
    else assert.equal(m.mcpl, W === 390 ? 1.25 : 2, `pick-all --mc-pl @${W} (rem, ZOOM-C): ${m.mcpl}`);
    await c.close();
  }
});
await step("flow: 5 short math choices -> 3+2 at 1366 (wide) and at 390 (MCX-1: no letter column), never a hole; 2..7 fill every row", async () => {
  const exp = { 1366: { CALC1_MB01: [3, 2] }, 390: { CALC1_MB01: [3, 2] } };   // MCX-1 math look: 20 + 20 side padding (no letter column), so 3 columns fit at 390; the key takes 4rem of the last row (C1), the column choice does not count it
  for (const W of [390, 1366]) { const [c, p] = await open("on", "CALC1_MB01", W, 844), m = await flowMeasure(p); assert.deepEqual(m.sizes, exp[W].CALC1_MB01, W + " " + JSON.stringify(m)); assert.ok(m.rowsOk, "no hole"); await c.close(); }
});
await step("flow: short answers share columns (2+), sentences stack to 1; a picked tile keeps its text clear of the Check arrow", async () => {
  const [c1, p1] = await open("on", "CALC1_MB01", 390, 844); assert.ok((await flowMeasure(p1)).cols >= 2, "short tokens flow in 2+ equal columns"); await c1.close();
  const [c, p] = await open("on", "CALC1_MB02", 360, 740);
  assert.equal((await flowMeasure(p)).cols, 1);
  await p.click("#q .opt[data-id='c']");
  await p.waitForFunction(() => { const c = document.querySelector("#q .ch[data-id='c']"), k = document.querySelector("#q .chk #mcGo"), o = c?.querySelector(".opt"); const z = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return !!k && !k.hidden && !k.disabled && c.classList.contains("key-host") && c.contains(k) && Math.abs(o.getBoundingClientRect().width - (c.getBoundingClientRect().width - 4.5 * z)) < 1; }, null, { timeout: 5000 });
  assert.equal(await p.getAttribute("#q .opt[data-id='c']", "aria-checked"), "true");
  const side = await p.evaluate(() => { const q = document.querySelector("#q"), g = q.querySelector(".choices"), c = q.querySelector(".ch[data-id='c']"), o = c.querySelector(".opt"), t = o.querySelector(".txt"), k = q.querySelector(".chk.key-slot #mcGo"), slot = k.closest(".chk.key-slot"), z = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const cr = c.getBoundingClientRect(), or = o.getBoundingClientRect(), tr = t.getBoundingClientRect(), kr = k.getBoundingClientRect(), sr = slot.getBoundingClientRect(), gr = g.getBoundingClientRect();
    return { key: g.dataset.key, host: c.contains(slot) && slot.parentElement === c, below: kr.top >= gr.bottom - 1, optW: or.width, crW: cr.width, z, seam: kr.left - or.right, keyRight: cr.right - kr.right, clear: kr.left - tr.right, krW: kr.width, kH: kr.height, cH: cr.height, slotIn: sr.width > 0 && sr.height > 0, bg: getComputedStyle(k).backgroundColor }; });
  assert.ok(side.key === "beside" && side.host && !side.below && side.slotIn, "C1 BESIDE: the picked tile hosts the .chk.key-slot, not a row under the choices: " + JSON.stringify(side));
  assert.ok(Math.abs(side.optW - (side.crW - 4.5 * side.z)) <= 1 && Math.abs(side.seam - .5 * side.z) <= 1 && Math.abs(side.keyRight) <= 1 && Math.abs(side.krW - 4 * side.z) <= 1 && Math.abs(side.kH - side.cH) <= 1, "C1 BESIDE: left part gives up 4.5rem, .5rem seam, 4rem key flush right at full tile height: " + JSON.stringify(side));
  assert.ok(side.clear >= .5 * side.z - 1, "C1 BESIDE: the picked tile's text keeps clear of the side key: " + JSON.stringify(side));
  assert.equal(side.bg, "rgb(40, 51, 82)", "C1 BESIDE: key face --chip");
  assert.equal((await flowMeasure(p)).clip, 0, "no clipping with the key shown");
  await c.close();
});
await step("E-TEST-02: phone (390) math tile does not clip at 2x root when letter padding (--lg) is applied; same tile passes at 1x", async () => {
  const [c1, p1] = await open("on", "CALC1_MB01", 390, 844);
  assert.equal((await flowMeasure(p1)).clip, 0, "E-TEST-02 must-not: 1x root, same tile, no clip");
  await c1.close();
  const [c, p] = await open("on", "CALC1_MB01", 390, 844, 32);
  await p.waitForFunction(() => getComputedStyle(document.documentElement).fontSize === "32px", null, { timeout: 5000 });
  await settled(p); await p.waitForFunction(() => [...document.querySelectorAll("#q .opt")].some(o => o.style.getPropertyValue("--lg") || o.style.getPropertyValue("--mz")), null, { timeout: 5000 }); await settled(p);
  const m = await p.evaluate(() => { const g = document.querySelector("#q .choices"), os = [...g.querySelectorAll(".opt")];
    const bad = os.filter(o => { const t = o.querySelector(".txt"), tr = t.getBoundingClientRect(), b = o.getBoundingClientRect(); return tr.bottom > b.bottom - 2 || tr.top < b.top || o.scrollHeight > o.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1; }).map(o => o.dataset.id + ":overW" + (o.querySelector(".txt").scrollWidth - o.querySelector(".txt").clientWidth) + (o.hasAttribute("data-x") ? "+data-x" : ""));
    return { clip: bad.length, bad, lg: os.filter(o => o.style.getPropertyValue("--lg")).map(o => o.dataset.id + ":" + o.style.getPropertyValue("--lg")) }; });
  assert.ok(m.lg.length, "E-TEST-02 scenario: letter padding (--lg) actually applied to a tile at 2x: " + JSON.stringify(m));
  assert.equal(m.clip, 0, "E-TEST-02: no tile clips at root 200% (32px) with --lg in the fit: " + JSON.stringify(m));
  await c.close();
});
await step("E-TEST-04: px width is not in the layout seed (drag within one column count does not re-roll); a column-count change may re-roll and is not flagged", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  const r = await p.evaluate(() => {
    const L = window.stemBento.layout, msFor = C => [["s", 0, 4], ["p", 52, 6], ["p", 14, 2], ["p", 52, 6], ["p", 39, 4], ["s", 0, 1]].map(([kind, mathW, chars]) => ({ kind, by: Array.from({ length: C }, () => ({ h: 28, over: false })), mathOnly: kind === "p", mathW, chars, text: "" }));
    const sig = (R, C) => JSON.stringify(L(msFor(C), R, C, { seed: "CALC1_T04_6", W: { MS: 1e9 } }).map(x => [x.i, x.col, x.cs, x.row, x.rs]));
    return { a: sig(358, 3), b: sig(365, 3), d: sig(372, 3), c4: sig(358, 4) };
  });
  assert.ok(r.a === r.b && r.b === r.d, "E-TEST-04: same seed + same column count (3), R dragged 358->365->372px, layout must not re-roll: " + JSON.stringify(r));
  console.log("      E-TEST-04 must-not: column count 3->4 layout identical = " + (r.a === r.c4) + " (either way is allowed; only the within-count drag is pinned)");
  await c.close();
});
/* E-TEST-26 / E-TEST-55 shared sequence: pick a (wrong), Check (a is judged .wrong), then pick c (a later pick). Returns the computed ink of a/c/d. */
async function wrongThenLater(p) {
  await p.click("#q .opt[data-id='a']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='a']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  await p.click("#mcGo");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='a']")?.classList.contains("wrong"), null, { timeout: 5000 });
  await p.click("#q .opt[data-id='c']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='c']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  await bgIs(p, "#q .opt[data-id='c']", rgb("#102542"));   // picked fill landed => the .2s colour transition has landed
  return p.evaluate(() => { const ink = id => { const o = document.querySelector(`#q .opt[data-id='${id}']`), cs = getComputedStyle(o), b = o.querySelector(".badge"); return { color: cs.color, op: cs.opacity, chOp: getComputedStyle(o.parentNode).opacity, badge: b ? getComputedStyle(b).color : null, cls: o.className }; }; return { a: ink("a"), b: ink("b"), c: ink("c"), d: ink("d") }; });
}
await step("E-TEST-26: wrong-answer ink does not fade after a later pick (opacity stays 1); untried dimming and right-tile green are separate", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  const m = await wrongThenLater(p);
  assert.equal(m.a.op, "1", "E-TEST-26: judged-wrong tile opacity stays 1 after later pick c (no fade): " + JSON.stringify(m.a));
  assert.equal(m.a.chOp, "1", "E-TEST-26: judged-wrong tile's .ch opacity stays 1: " + JSON.stringify(m.a));
  assert.equal(m.d.color, rgb("#7a8aae"), "E-TEST-26 must-not: untried tile d dimming to --mc-dim is fine and is not flagged: " + JSON.stringify(m.d));
  await p.click("#q .opt[data-id='b']");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b']")?.getAttribute("aria-checked") === "true", null, { timeout: 5000 });
  await p.click("#mcGo");
  await p.waitForFunction(() => document.querySelector("#q .opt[data-id='b']")?.classList.contains("right"), null, { timeout: 5000 });
  await bgIs(p, "#q .opt[data-id='b']", rgb("#0c2c22"));
  const b = await look(p, "#q .opt[data-id='b']");
  assert.equal(b.color, rgb("#b9efd8"), "E-TEST-26 must-not: right tile stays green (--correct-on) after its check: " + JSON.stringify(b));
  assert.equal((await look(p, "#q .opt[data-id='a']")).bg, rgb("#3e141e"), "E-TEST-26 must-not: wrong tile keeps its red fill through the right check");
  await c.close();
});
await step("E-TEST-55: wrong tile ink stays the verdict colour after another option is selected; unselected non-wrong tiles still dim", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  const m = await wrongThenLater(p);
  assert.equal(m.a.color, rgb("#ffc4c9"), "E-TEST-55: judged-wrong tile keeps --wrong-on ink after later pick c: " + JSON.stringify(m.a));
  assert.equal(m.a.badge, rgb("#ffc4c9"), "E-TEST-55: judged-wrong tile letter keeps --wrong-on: " + JSON.stringify(m.a));
  assert.equal(m.d.color, rgb("#7a8aae"), "E-TEST-55 must-not: unselected non-wrong tile d still dims to --mc-dim: " + JSON.stringify(m.d));
  assert.equal(m.d.badge, rgb("#64729a"), "E-TEST-55 must-not: unselected non-wrong letter d stays the quiet letter colour (KEYFIX, as in the mock): " + JSON.stringify(m.d));
  await c.close();
});
await step("answers with \\text{N·m} render with no red KaTeX error text", async () => {
  for (const W of [390, 1024]) {
    const [c, p] = await open("on", "CALC1_MB04", W, 800);
    const bad = await p.evaluate(() => [...document.querySelectorAll("#q .choices .txt")].filter(t => t.querySelector(".katex-error, [style*='cc0000']") || /cdotp/.test(t.textContent.replace(/\s/g, ""))).length);
    assert.equal(bad, 0, `${W}: no red cdotp`);
    await c.close();
  }
});
await step("flag off at 390: no fill class", async () => {
  const [c, p] = await open("off", "CALC1_MB01"); assert.equal(await p.evaluate(() => !!document.querySelector("#q .choices").dataset.fill), false); await c.close();
});
await step("no page errors (flag on)", async () => {
  const [c, p] = await open("on", "CALC1_MB01");
  assert.deepEqual(p.errs, []);
  await c.close();
});

await browser.close(); srv.kill();
if (failures) { console.log(`\n${failures} FAILED`); process.exit(1); }
console.log("\nALL OK");
