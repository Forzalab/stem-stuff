// VERDICT-CARD smoke (Tony Nov 14, #563; CLUCK-BTN): under html.ui-v7 there is NO verdict tray and NO Cluck entry in the verdict: the slot (tick / X square) is a plain status icon (no duck, no button role),
// the judged box keeps its typed look and Next is the Check key in its outside slot (KEY-ONE, Nov 26: was "row + Next = one borderless pill"; verdict-v7.css §key), and the "That's it!" / "Not it." line stays in the DOM, visually hidden (live region).
// Flag off: the loose line, the tray and the gap before Next as before.
// Own serve.py, throwaway bank, a stub OpenRouter.   node tests/verdict-card.pw.mjs [port]   (SHOTS=<dir> saves screenshots)
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { skipRetryWait } from "./lib/clock.mjs";
import { settled, rectStable } from "./lib/wait.mjs";   // CI-ARCH D1: wait on state (animations ended + 2 frames), not a fixed sleep
import { serverUp, freePort } from "./lib/boot.mjs";   // CI-ARCH B3: a dead serve.py fails at once, with its URL
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = /^\d+$/.test(process.argv[2] || "") ? +process.argv[2] : await freePort(), BASE = `http://127.0.0.1:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "fport-lv-")), BANKS = join(TMP, "banks"), SHOTS = process.env.SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const welcome = {
  code: "PHYS_FP1", type: "num", answer: "3.74", tol: 0.01, welcome: true, noob: { tier: 1 }, saccharine: { title: "Lift", tip: "Pressure = force / area.", key: "$P=F/A$\nAnswer: 3.74" },
  body: [{ type: "text", md: "A $70\\ \\text{kg}$ student on the small piston of a hydraulic lift balances a $1200\\ \\text{kg}$ elephant on the big piston, of diameter $2.0\\ \\text{m}$. Find the pressure." }],
  repair: { steps: [
    { id: "who", label: "Which weight presses on the big piston?", kind: "pick", opts: [{ id: "a", md: "the load's" }, { id: "b", md: "the air's" }], ok: "a" },
    { id: "answer", label: "Final answer", kind: "num", unit: "m/s" }
  ] }
};
const roll = { code: "PHYS_FP2", title: "Roll", type: "num", answer: "1.38", tol: 0.01, unit: "m/s", how: "Number only, in m/s.",
  body: [{ type: "text", md: "A solid sphere rolls without slipping down a 1.0 m ramp. How fast is it moving at the bottom?" }],
  wrong: [{ value: "1.636", error: "spin", hint: "QUACK. A rolling ball also spins." }, { value: "0.650", error: "trig", hint: "QUACK. Which trig function?" }],
  saccharine: { title: "Roll", key: "Use: energy with spin\nAnswer: 1.38", slip: { "1.636": "Left out the spin." } } };
const seq = { code: "PHYS_SEQ", title: "Zebra", type: "num", answer: "3.33", tol: 0.01, unit: "m", how: "Number only, in m.", body: [{ type: "text", md: "ZEBRA MARKER question." }], wrong: [{ value: "1.11", error: "a", hint: "QUACK. hint a." }, { value: "2.22", error: "b", hint: "QUACK. hint b." }], saccharine: { title: "Zebra", key: "ZEBRA MARKER key\nAnswer: 3.33", slip: { "1.11": "a slip" } } };
const seq3 = { ...seq, code: "PHYS_SEQ3", tries: 3 }, other = { code: "PHYS_OTH", title: "Other", type: "num", answer: "5", tol: 0.01, body: [{ type: "text", md: "Other question." }], saccharine: { title: "Other", key: "Answer: 5" } };
const many = Array.from({ length: 11 }, (_, i) => ({ code: `PHYS_LK${String(i + 1).padStart(2, "0")}`, title: `Leak ${i + 1}`, type: "num", answer: "42", tol: 0.01, body: [{ type: "text", md: `Question ${i + 1}: type 42.` }], wrong: [{ value: "7", error: "x", hint: "QUACK. Try 42." }], saccharine: { title: `Leak ${i + 1}`, key: "Answer: 42" } }));
const sig = { code: "PHYS_SIG", title: "Sign", type: "num", answer: "-12.6", tol: 0.01, unit: "kJ", tries: 3, how: "Number only, in kJ.", body: [{ type: "text", md: "ZEBRA sign probe." }], wrong: [{ re: "^\\s*2\\s*-\\s*3\\s*$", error: "sign", hint: "QUACK. Sign." }, { match: "12.6", error: "sign", hint: "QUACK. Sign." }], saccharine: { title: "Sign", key: "Answer: -12.6" } }; const sigm = { ...sig, code: "PHYS_SIGM", answer: "12.6", wrong: [{ match: "-12.6", error: "sign", hint: "QUACK. Sign." }], saccharine: { title: "SignM", key: "Answer: 12.6" } };
const unit = { code: "PHYS_UNIT", title: "Unit", type: "num", answer: "42", tol: 0.01, unit: "m/s^2", body: [{ type: "text", md: "ZEBRA unit probe." }], wrong: [{ match: "-12.6", error: "units", hint: "QUACK. Units." }], saccharine: { title: "Unit", key: "Answer: 42" } }; const unitn = { ...unit, code: "PHYS_UNITN", unit: "", saccharine: { title: "UnitN", key: "Answer: 42" } };
const unk = { code: "PHYS_UNK", title: "Unknown", type: "num", answer: "42", tol: 0.01, tries: 3, body: [{ type: "text", md: "ZEBRA unknown probe." }], wrong: [{ match: "7", error: "spin", hint: "QUACK. The answer is 42." }, { match: "8", hint: "QUACK. No reason." }], saccharine: { title: "Unknown", key: "Answer: 42" } }; const rep = { ...sig, code: "PHYS_REP", title: "Repeat", wrong: [{ match: "12.6", error: "sign", hint: "QUACK. Sign." }], saccharine: { title: "Repeat", key: "Answer: -12.6" } };
const check = { code: "PHYS_CHECK", title: "Check", type: "num", answer: "-12.6", tol: 0.01, unit: "kJ", how: "Number only, in kJ.", body: [{ type: "text", md: "ZEBRA check probe." }], saccharine: { title: "Check", key: "Answer: -12.6" } }; const mc = { code: "PHYS_MCC", title: "Choice", type: "mc", correct: "a", how: "Choose one.", body: [{ type: "text", md: "ZEBRA choice probe." }], choices: ["one", "two", "three", "four"].map((md, i) => ({ id: "abcd"[i], md })), wrong: [{ choice: "b", error: "x", hint: "QUACK. Not b." }], saccharine: { title: "Choice", key: "Answer: a" } };
const multi = { code: "PHYS_MULTI", title: "Parts", type: "multi", tries: 3, body: [{ type: "text", md: "ZEBRA parts probe." }], saccharine: { title: "Parts", key: "a 42, b 7, c 3" }, parts: [{ label: "a", prompt: "Part a.", type: "num", answer: "42", tol: 0.01, unit: "m" }, { label: "b", prompt: "Part b.", type: "num", answer: "7", tol: 0.01, unit: "m" }, { label: "c", prompt: "Part c.", type: "num", answer: "3", tol: 0.01, unit: "m" }] };
const multi2 = { ...multi, code: "PHYS_MULTI2", title: "Parts two tries", tries: 2 };
const multiN = { ...multi, code: "PHYS_MULTIN", title: "Numbered parts", parts: multi.parts.map((p, i) => ({ ...p, label: String(i + 1) })) };
const fc = md => md.map((md, i) => ({ id: "abcdefg"[i], md })), ft = { body: [{ type: "text", md: "ZEBRA type probe." }], saccharine: { title: "Type", key: "Answer: see bank" } };
const fmc = (code, md, more) => ({ code, type: "mc", correct: "b", shuffle: false, ...ft, choices: fc(md), ...more });
const LONGP = "a tendency to favour information that agrees with what you already believe and to discount the rest";
const TYPES = [fmc("PHYS_TTEX", ["$150\\ \\text{N/m}$", "$200\\ \\text{N/m}$", "three"]), fmc("PHYS_TFRAC", ["$\\dfrac{mv^2}{r}$", "$\\dfrac{1}{2}kx^2$", "three"]), fmc("PHYS_TLONG", [LONGP, LONGP + " again", "no"]),
  fmc("PHYS_TALL", ["$a$", "$b^2$", "c", "d", "e", "f", "g"], { pick: "all", correct: ["a", "c", "d", "e", "f", "g"], miss: "QUACK. Look again." }),
  { code: "PHYS_TEXPR", type: "expr", var: "x", answer: "x^2/2", points: [1.5, 2.2, 3.1], how: "In x.", ...ft }, { code: "PHYS_TTEXT", type: "text", answer: LONGP, how: "Type the term.", ...ft },
  { code: "PHYS_TPRF", type: "proof", how: "Say it.", proof: { reference: "A mental frame.", keys: ["frame"], hint: "QUACK. Think of a frame." }, ...ft }];
const desk = { ...seq, code: "PHYS_DESK", tries: 6, body: [{ type: "text", md: "DESKLONG probe." }] }, deskL = { ...desk, code: "PHYS_DESKL", body: [{ type: "text", md: "DESKLONG TALLREPLY probe." }] };
const mcStarter = { ...mc, code: "PHYS_MCST", title: "Starter choice", starter: "Which one is it?" };
mkdirSync(BANKS); writeFileSync(join(BANKS, "BANK_FPV.json"), JSON.stringify({ v: 20261022, problems: [welcome, roll, seq, seq3, desk, deskL, { ...seq, code: "PHYS_SEQ6", tries: 6 }, other, ...many, sig, sigm, unit, unitn, unk, rep, check, mc, mcStarter, multi, multi2, multiN, ...TYPES, { ...desk, code: "PHYS_DESKX", body: [{ type: "text", md: "DESKLONG TALLREPLY XTALL probe." }] }] }));
const stub = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  if (!JSON.parse(body || "{}").stream) { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ choices: [{ message: { content: body.includes("PROOFRIGHT") ? '{"verdict": "correct", "hint": "ok"}' : '{"verdict": "on"}' } }] })); return; }
  const chatMarks = [["Chat before second try", "ZEBRA chat reply one. End mark."], ["Chat after right try", "ZEBRA chat reply two. End mark."], ["What is this asking?", "ZEBRA starter reply. End mark."]];
  let chatText = "", chatAt = -1; for (const [m, out] of chatMarks) { const i = body.lastIndexOf(m); if (i > chatAt) { chatAt = i; chatText = out; } }
  const text = chatText || (body.includes("TALLREPLY") ? "Look at the pressure and the volume on this path again. ".repeat(body.includes("XTALL") ? 26 : 10) + "End mark." : body.includes("DESKLONG") ? "Look at the pressure and the volume on this path, then read the question once more. Which area does the weight press on? Say it in your own words first. End mark." : body.includes("STUDENT PICKED: 1.11") ? "ZEBRA first reply. End mark." : body.includes("STUDENT PICKED: 2.22") ? "ZEBRA second wrong reply. End mark." : body.includes("STUDENT PICKED: 9.99") ? "ZEBRA third wrong reply. End mark." : body.includes("STUDENT PICKED: 3.33") ? "ZEBRA second right reply. End mark." : "The ball also spins.");
  res.writeHead(200, { "Content-Type": "text/event-stream" }); res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`);
});
await new Promise(r => stub.listen(0, "127.0.0.1", r));
const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_FPV", STEM_FRONT_TITLE: "Exam 3",
  STEM_TODAY: "2026-11-03", STEM_TRIES: join(TMP, "tries.json"), OPENROUTER_BASE: `http://127.0.0.1:${stub.address().port}`, OPENROUTER_API_KEY: "sk-test", CLAUDE_API: "" }, stdio: "ignore" });
await serverUp(BASE);

let failures = 0, ran = 0;
// VC_ONLY=<regex>: run only the steps whose name matches (the CI parts verdict-card@1..4, tests/run-all.sh PART_ENV; every step opens its own context). Every run,
// a part too, checks EVERY step name against the table: a step that no part runs, or two parts run, fails. ONLY=<words> is for a run by hand.
const PARTS = [...readFileSync(join(ROOT, "tests", "run-all.sh"), "utf8").matchAll(/^\s*\[(verdict-card@\d+)\]="VC_ONLY=([^"]+)"/gm)].map(m => [m[1], new RegExp(m[2])]);
const VC_ONLY = process.env.VC_ONLY ? new RegExp(process.env.VC_ONLY) : null;
async function step(name, fn) {
  const mine = PARTS.filter(([, re]) => re.test(name)).map(([n]) => n);
  if (mine.length !== 1) { failures++; console.log(`FAIL the parts in tests/run-all.sh: step "${name}" is in ${mine.join(" and ") || "no part"}, want exactly one`); }
  if (VC_ONLY && !VC_ONLY.test(name)) return;
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  ran++;
  try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message).slice(0, 2500)); }
}
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
/* Live page nodes only: #cluck also holds ask-glass's .g-copy mirror clone of .cl-bd (ask-glass.js rebuilds it while a reply types). */
const liveInit = () => {
  window.__live = { one: s => [...document.querySelectorAll(s)].find(e => !e.closest(".g-copy")) || null, all: s => [...document.querySelectorAll(s)].filter(e => !e.closest(".g-copy")) };
  window.__cardLayout = () => {
    const ep = document.querySelector("#cluck #clTabEP"); if (!ep) return { dom: [], y: [], cards: 0 };
    const bd = document.querySelector("#cluck .cl-bd:not(.ag-clone)"); if (bd) bd.scrollTop = 0;
    const clean = s => String(s || "").replace(/\s+/g, " ").trim(), tag = t => /ZEBRA first reply\. End mark\./i.test(t) ? "reply:first" : /ZEBRA second wrong reply\. End mark\./i.test(t) ? "reply:secondWrong" : /ZEBRA third wrong reply\. End mark\./i.test(t) ? "reply:thirdWrong" : /ZEBRA second right reply\. End mark\./i.test(t) ? "reply:secondRight" : /What is this asking\?/i.test(t) ? "chatQ:starter" : /ZEBRA starter reply\. End mark\./i.test(t) ? "chatA:starter" : /Chat before second try/i.test(t) ? "chatQ:before" : /Chat after right try/i.test(t) ? "chatQ:after" : /ZEBRA chat reply one\. End mark\./i.test(t) ? "chatA:before" : /ZEBRA chat reply two\. End mark\./i.test(t) ? "chatA:after" : "";
    const raw = [], add = (el, label) => { if (!el || !label || el.closest(".g-copy")) return; const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) raw.push({ el, label, top: +r.top.toFixed(1) }); };
    for (const m of ep.querySelectorAll(":scope > .msg")) add(m, tag(clean(m.querySelector(".wtext")?.textContent)));
    for (const m of ep.querySelectorAll(".cl-thread > .msg")) add(m, tag(clean(m.querySelector(m.classList.contains("me") ? ".md" : ".wtext")?.textContent)));
    for (const s of ep.querySelectorAll(":scope > .vc-slot")) { const st = s.querySelector(".vc-card")?.dataset.vcState; if (st) add(s, "card:" + st); }
    raw.sort((a, b) => a.el === b.el ? 0 : (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)); return { dom: raw.map(x => x.label), y: [...raw].sort((a, b) => a.top - b.top).map(x => x.label), cards: raw.filter(x => x.label.startsWith("card:")).length };
  };
};
async function open(w, flag, hash = "") {
  const phone = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 852 : 800 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(liveInit);
  await ctx.addInitScript(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
  await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  await page.goto(`${BASE}/?ui=${flag}&vc=0${hash}`);   // vc=0: this spec measures the question strip's verdict, not the Cluck verdict card (on by default since #923), so the card stays off and settled() never waits on its animations
  await page.evaluate(() => document.fonts && document.fonts.ready);
  return page;
}

async function judge(w, flag, right, tries = 1) {
  const page = await open(w, flag, "#PHYS_FP2");
  await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
  await page.evaluate(() => { window.__ib4RestBg = getComputedStyle(document.querySelector("#ff")).backgroundColor; });
  const typeAnswer = async v => { await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill(v); await f.press("Enter"); };
  if (right) { await typeAnswer("1.38"); await page.waitForSelector("#q .ff.ok .vk", { timeout: 8000 }); }   // KEY-ONE: ui-v7 builds no reveal pill (.rbox)
  else {
    await typeAnswer("1.636");
    await page.waitForSelector("#q .ff.bad .vk, #q .ff.rbox.cue .vk", { state: "attached", timeout: 8000 });
    for (let i = 1; i < tries; i++) { await page.waitForFunction(k => (window.__drill?.state?.tries?.length ?? 0) >= k, i, { timeout: 8000 }); await typeAnswer(["0.650", "2.2", "3.3"][i - 1]); }
  }
  if (flag === "v7") await page.waitForFunction(() => { const b = document.querySelector("#cluckBtn"); return !!b && !b.hasAttribute("aria-disabled"); }, null, { timeout: 8000 });
  else await page.waitForSelector("#q .vdrawer .wchip", { state: "attached", timeout: 8000 });
  await settled(page);   // the verdict card is at rest (animations + transitions ended) before the geometry reads
  if (flag === "v7") {   // SHIPPED KEY: wait for the 600ms hold + 200ms exit (timer throttling makes a fixed sleep flaky)
    await page.waitForFunction(() => { const n = document.querySelector("#q .nx"); return !n || (!n.classList.contains("k-ok") && !n.classList.contains("k-bad")); }, null, { timeout: 4000 }).catch(() => {});
    /* the hold only starts the exit: wait on the exit's end state, the one path back to the arrow (computed d; the attribute on engines without CSS d) */
    await page.waitForFunction(() => {
      const n = document.querySelector("#q .nx"); if (!n) return true;
      const p = n.querySelector("svg.ib1-go path"); if (!p) return true;
      return /M\s*5\s+12/.test(String(getComputedStyle(p).d || p.getAttribute("d") || ""));
    }, null, { timeout: 4000 }).catch(() => {});
    await settled(page, "#q .nx");   // its 200 ms exit transitions (d, face, opacity) have ended
  }
  return page;
}
/* the geometry: the row (.ff) + Next (.nx) = the pill, the slot (.vk), the (never shown) tray, the verdict line */
const geo = page => page.evaluate(() => {
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: +r.left.toFixed(1), r: +r.right.toFixed(1), t: +r.top.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
  const B = e => e && ["Top", "Right", "Bottom", "Left"].map(x => getComputedStyle(e)["border" + x + "Width"]).join(" ");
  const d = document.querySelector("#q .vdrawer, #q .vk[role=button], #q .vkb, #wish .wchip"), ff = document.querySelector("#q .ff.ok, #q .ff.bad, #q #ff"), nx = document.querySelector("#q .nx"), q = document.querySelector("#q"), vk = ff.querySelector(".vk");
  const lines = [...document.querySelectorAll("#q .ansl")].map(l => ({ inDrawer: !!l.closest(".vdrawer"), shown: l.getBoundingClientRect().width > 2 && l.getBoundingClientRect().height > 2, text: l.textContent.replace(/\s+/g, " ").trim() }));
  const cs = getComputedStyle(ff);
  return { d: R(d), dShown: !!d && d.getClientRects().length > 0, ff: R(ff), nx: R(nx), nf: R(nx && nx.querySelector(".nf")), q: R(q), vk: R(vk), lines, bg: cs.backgroundColor, restBg: window.__ib4RestBg, radius: cs.borderRadius, ffBw: B(ff), nxBw: B(nx), nfBw: nx && B(nx.querySelector(".nf")),
    nfBg: nx && getComputedStyle(nx.querySelector(".nf")).backgroundColor, nxKv: nx && nx.dataset.kv, nxCls: nx && nx.className, nxOp: nx && +getComputedStyle(nx).opacity,
    nxBg: nx && getComputedStyle(nx).backgroundColor, nxColor: nx && getComputedStyle(nx).color, nxD: nx && (getComputedStyle(nx.querySelector("svg.ib1-go path")).d || ""),
    nxStroke: nx && getComputedStyle(nx.querySelector("svg.ib1-go path")).stroke, nxFill: nx && getComputedStyle(nx.querySelector("svg.ib1-go path")).fill, nxBorder: nx && ["Top", "Right", "Bottom", "Left"].map(s => getComputedStyle(nx)["border" + s + "Color"]).join(" | "), vkBg: vk && getComputedStyle(vk).backgroundColor, vkLabel: vk && vk.getAttribute("aria-label"), vkDuck: !!(vk && vk.querySelector(".vk-duck")), vw: innerWidth, sw: document.documentElement.scrollWidth };
});
const mkPhone = async (init, opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", ...opts });
  await ctx.addInitScript(liveInit); await ctx.addInitScript(init); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
  return { ctx, page };
};
const tapCluck = async page => (await page.evaluate(() => { const b = document.getElementById("cluckBtn"); return !!b && b.getClientRects().length > 0; })) ? page.click("#cluckBtn") : page.evaluate(() => window.stemCluckAsk.enter());
async function cluckOpen(page) { if (!(await page.evaluate(() => !!window.stemCluckOpen?.()))) await tapCluck(page); await page.waitForFunction(() => window.stemCluckOpen?.() && !!document.querySelector("#cluck #clTabEP"), null, { timeout: 8000 }); }
const seqInit = () => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } };
async function seqPage(w, init, hash = "#PHYS_SEQ") {
  const phone = w < 500, ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "no-preference" });
  await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); if (init) await ctx.addInitScript(init); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e))); await page.clock.install(); await page.goto(`${BASE}/?ui=v7${hash}`);
  await page.waitForFunction(c => !document.getElementById("splash") && window.__drill?.state?.code === c && !!document.querySelector("#ff input, #ff textarea, #q .choices .opt"), hash.slice(1), { timeout: 15000 }); return { ctx, page };
}
async function mkSeqPhone(init, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block", ...opts });
  await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); await ctx.addInitScript(init); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
  const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e))); return { ctx, page };
}
async function answerSeq(page, v, n) { const f = page.locator("#ff :is(input, textarea)").first(); await f.fill(v); await f.press("Enter"); await page.waitForFunction(n => window.__drill?.state?.tries?.length === n, n, { timeout: 8000 }); }
async function waitLayout(page, want, when) { await page.waitForFunction(want => { const g = window.__cardLayout(); return !document.querySelector("#cluck .wrun, #cluck .wcaret") && g.dom.join("|") === want.join("|") && g.y.join("|") === want.join("|"); }, want, { timeout: 10000 }).catch(async () => { throw new Error(`${when}: layout not ${JSON.stringify(want)}: ${JSON.stringify(await page.evaluate(() => window.__cardLayout()))}`); }); }
async function sendChat(page, msg, reply) {
  await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 });
  const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill(msg); await ta.press("Enter"); await page.waitForFunction(r => [...document.querySelectorAll("#cluck .cl-thread .msg:not(.me) .wtext")].some(e => !e.closest(".g-copy") && (e.textContent || "").includes(r)) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), reply, { timeout: 15000 });
}
async function reloadSaved(page, want, when) {
  let n = 0; const on = r => { if (/\/(explain|chat)(\?|$)/.test(r.url())) n++; }; page.on("request", on); await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_SEQ" && window.__drill?.state?.tries?.length === 2 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 15000 });
  await cluckOpen(page); await waitLayout(page, want, when + " after reload"); assert.equal(n, 0, `${when}: reload must send no /explain or /chat (sent ${n})`); page.off("request", on);
}
async function reloadOrder(page, code, tries, want, when) {
  let n = 0; const on = r => { if (/\/(explain|chat)(\?|$)/.test(r.url())) n++; }; page.on("request", on); await page.reload();
  await page.waitForFunction(([c, t]) => !document.getElementById("splash") && window.__drill?.state?.code === c && window.__drill?.state?.tries?.length === t && !!document.querySelector("#ff input, #ff textarea"), [code, tries], { timeout: 15000 });
  await cluckOpen(page); await waitLayout(page, want, when + " after reload"); assert.equal(n, 0, `${when}: reload must send no /explain or /chat (sent ${n})`); page.off("request", on);
}
async function sendChatTimes(page, msg, reply, count) {
  await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 });
  const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill(msg); await ta.press("Enter");
  await page.waitForFunction(([r, n]) => [...document.querySelectorAll("#cluck .cl-thread .msg:not(.me) .wtext")].filter(e => !e.closest(".g-copy") && (e.textContent || "").includes(r)).length >= n && !document.querySelector("#cluck .wrun, #cluck .wcaret"), [reply, count], { timeout: 15000 });
}
async function checkStates(page, w, code, tries, want, when) {
  await page.evaluate(() => { location.hash = "#PHYS_OTH"; });
  await page.waitForFunction(() => window.__drill?.state?.code === "PHYS_OTH" && window.__drill?.state?.tries?.length === 0 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 10000 });
  await page.evaluate(c => { location.hash = "#" + c; }, code);
  await page.waitForFunction(([c, n]) => window.__drill?.state?.code === c && window.__drill?.state?.tries?.length === n && !!document.querySelector("#ff input, #ff textarea"), [code, tries], { timeout: 10000 });
  await cluckOpen(page); await waitLayout(page, want, `${when} other-and-back`);
  if (w === 390) {
    if (await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
    await tapCluck(page); await waitLayout(page, want, `${when} close-open`);
  }
}

const cards = page => page.evaluate(() => window.__live.all("#cluck #clTabEP > .vc-slot > .vc-card").map(c => {
  const hero = c.querySelector(".vc-hero"), hc = hero?.cloneNode(true); if (hc) hc.querySelectorAll(".vc-u:last-child, .vc-bad").forEach(e => { if (e.matches(".vc-u:last-child") || e.parentElement === hc) e.remove(); });
  const u = hero?.querySelector(":scope > .vc-u:last-child"), sw = hero?.querySelector(".vc-sw"), one = c.querySelector(".vc-one");
  return { id: c.dataset.vcState, title: (one?.textContent || "").replace(/\s+/g, " ").trim(), bold: (one?.querySelector("b")?.textContent || "").trim().split(/\s+/).pop() || "", val: (hc?.textContent || "").replace(/\s+/g, " ").trim(), badge: hero?.querySelector(":scope > .vc-bad")?.getAttribute("aria-label") || "", badgeCount: hero ? hero.querySelectorAll(".vc-bad").length : 0, unit: (u?.textContent || "").replace(/\s+/g, " ").trim(), unitCls: u?.className || "", unitBadge: !!u?.querySelector(".vc-bad"), dots: c.querySelectorAll(".vc-el i").length, sw: !!sw, swAnim: sw ? getComputedStyle(sw).animationName : "", parts: [...c.querySelectorAll(".vc-parts i")].map(i => ({ cls: i.className, svg: !!i.querySelector("svg") })), hasParts: !!c.querySelector(".vc-parts"), hasNote: !!c.querySelector(".vc-note"), hint: (c.querySelector(".vc-hint")?.textContent || "").trim(), text: (c.textContent || "").replace(/\s+/g, " ").trim() };
}));
const waitCards = (page, n) => page.waitForFunction(n => window.__live.all("#cluck #clTabEP > .vc-slot > .vc-card").length === n, n, { timeout: 8000 });
async function reloadCode(page, code, tries) { await page.reload(); await page.waitForFunction(([c, n]) => !document.getElementById("splash") && window.__drill?.state?.code === c && window.__drill?.state?.tries?.length === n && !!document.querySelector("#ff input, #ff textarea"), [code, tries], { timeout: 15000 }); }


const W = [360, 390, 768, 1366];
const ZOf = w => w >= 1080 ? Math.min(1.1, 1 + (w - 1080) / 8400) : 1;   // ZOOM-C: root font / 16 at a viewport width (keys, tiles, bars are rem, Tony Nov 28)
const near = (a, b, m) => assert.ok(Math.abs(a - b) <= 1, `${m}: ${a} vs ${b}`);
try {
  if (process.env.GEO) for (const w of W) for (const right of [true, false]) { const p = await judge(w, "v7", right); console.log(w, right ? "right" : "wrong", JSON.stringify(await geo(p))); await p.context().close(); }
  for (const w of W) for (const right of [true, false]) await step(`${w}: flag on: ${right ? "right" : "wrong"} = no tray, the slot is the Cluck button${right ? ", Next = the key beside the box" : ""}`, async () => {
    const page = await judge(w, "v7", right);
    try {
      const g = await geo(page);
      assert.ok(!g.d, "no tray, no chip, no slot button exists under the row: " + JSON.stringify(g.d));
      if (right) {
        assert.equal(g.lines.length, 1, JSON.stringify(g.lines)); assert.ok(!g.lines[0].inDrawer && !g.lines[0].shown && /That's it! The answer is 1\.38/.test(g.lines[0].text), "the verdict line stays in the DOM (live region), visually hidden: " + JSON.stringify(g.lines));
        // KEY-ONE (was: one pill, row + Next touch, verdict fill, green Next): the box keeps its resting ground and full squircle; Next is the 60px key 12px right of it, in the green verdict tint
        near(g.nx.w, 60 * ZOf(w), "Next is the 60px key (3.75rem)"); near(g.nx.h, 60 * ZOf(w), "Next is the 60px key (3.75rem)"); near(g.nx.t, g.ff.t, "same top"); near(g.nx.b, g.ff.b, "same bottom");
        assert.ok(g.nx.l - g.ff.r >= 11 && g.nx.l - g.ff.r <= 13.5, `Next sits one key gap right of the box: ${g.nx.l - g.ff.r}`); assert.ok(g.nx.r <= g.q.r + 1, "the key ends inside the group");
        near(g.ff.l, g.q.l, "the box starts at the row's left edge");
        assert.equal(g.nxBw, "0px 0px 0px 0px"); assert.equal(g.nfBw, "0px 0px 0px 0px", "no plate edge in the key");
        assert.ok(!/ 0px/.test(g.radius), "the box keeps all four corners (no flat join): " + g.radius);
        assert.equal(g.bg, g.restBg, "right: the box keeps its resting ground (SPEC §7 BACKGROUND now covers the closed box too)"); assert.equal(g.vkBg, "rgba(0, 0, 0, 0)", "the mark is a plain glyph, no slot tile (VERDICT-MARK-INERT, Tony Nov 15)");
        assert.ok(g.nf.w > 0 && g.nfBg === "rgba(0, 0, 0, 0)" && !g.nxKv, "Next has no plate of its own and no verdict tint: " + g.nfBg + " " + g.nxKv);
        assert.equal(g.nxBg, "rgb(185, 211, 251)", "every Next is ice (was --chip rgb(40,51,82); Dec 29): " + g.nxBg);
        assert.match(String(g.nxD), /M\s*5\s+12/, "SHIPPED KEY: the arrow is back: " + g.nxD);
      } else {
        assert.equal(g.bg, g.restBg, "wrong: SPEC §7 BACKGROUND (Tony Nov 25 07:38): the box keeps its resting ground"); assert.equal(g.ffBw, "0px 0px 0px 0px");
        near(g.vk.r, g.ff.r - 17.5, "the mark sits 17.5px in from the row end (IB-1 24px grid, SPEC §5)");
      }
      assert.ok(!g.vkDuck && g.vkLabel === null && g.vk.w > 0 && g.vk.h > 0, "the slot is a plain tick / X, no duck, no button label (inert glyph, no 44px target: VERDICT-MARK-INERT, Tony Nov 15): " + JSON.stringify(g.vk));
      assert.ok(g.ff.r <= g.vw - 8, "right gutter kept"); assert.ok(g.nx ? g.nx.r <= g.vw - 8 : true, "right gutter kept"); assert.ok(g.sw <= g.vw, "no sideways scroll");
      if (SHOTS && (w === 390 || (w === 1366 && right))) { await page.locator("#q").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, `vcard-${right ? "right" : "wrong"}-${w}.png`) }); }
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await page.context().close(); }
  });
  for (const right of [true, false]) await step(`1366: flag on: ${right ? "right" : "wrong"}: the one Ask Cluck button on the card opens Cluck`, async () => {
    const page = await judge(1366, "v7", right);
    try {
      const h = await page.evaluate(() => { const b = document.getElementById("cluckBtn"); return { side: document.documentElement.classList.contains("side"), display: b && getComputedStyle(b).display, offset: !!(b && b.offsetParent) }; });
      assert.ok(h.side && h.display === "none" && !h.offset, "1366 (html.ui-v7.side): Ask Cluck is not displayed: " + JSON.stringify(h));
      await page.evaluate(() => window.stemCluckAsk.enter());   // L2: the hidden #cluckBtn's press action; Cluck's column is already there
      await page.waitForFunction(() => { const c = document.querySelector("#cluck"); return c && !c.hidden && c.getClientRects().length > 0; }, null, { timeout: 8000 });
    } finally { await page.context().close(); }
  });
  await step("390: flag on: out of tries = 'Not it. The answer is ...' kept hidden for screen readers, resting ground + live-look Next (no reveal pill), no tray", async () => {
    const page = await open(390, "v7", "#PHYS_FP2");
    let ref;
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await page.evaluate(() => { window.__ib4RestBg = getComputedStyle(document.querySelector("#ff")).backgroundColor; });
      for (let i = 0; i < 5&& !await page.evaluate(() => !!document.querySelector("#q .ansl")); i++) {
        await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); const n0 = await page.evaluate(() => window.__drill.state.tries.length); await f.fill(["1.636", "0.650", "2.2", "3.3", "4.4"][i]); await f.press("Enter"); await page.waitForFunction(k => (window.__drill?.state?.tries?.length ?? 0) > k, n0, { timeout: 8000 });
      }
      await page.waitForSelector("#q .ansl", { state: "attached", timeout: 8000 });
      await page.waitForSelector("#q .nx.k-wait", { timeout: 3000 }).catch(() => {});
      await settled(page);
      const g = await geo(page);
      ref = await judge(390, "v7", true);   // the same item's right-answer Next, at rest
      const r = await geo(ref);
      assert.ok(g.lines.length === 1 && !g.lines[0].shown && /^Not it\. The answer is/.test(g.lines[0].text), JSON.stringify(g.lines));
      assert.notEqual(g.bg, "rgb(62, 20, 30)", "out of tries: no red reveal pill under ui-v7 (KEY-ONE); the box is the plain locked typed box"); assert.ok(!g.nxKv, "Next carries no verdict tint attr");
      assert.equal(g.nxOp, r.nxOp, `out of tries: the lower Next matches the right-answer Next's opacity (${g.nxOp} vs ${r.nxOp})`);
      assert.equal(g.nxColor, r.nxColor, `out of tries: the lower Next matches the right-answer Next's ink (${g.nxColor} vs ${r.nxColor})`);
      assert.equal(g.nxBg, r.nxBg, `out of tries: the lower Next matches the right-answer Next's background (${g.nxBg} vs ${r.nxBg})`);
      assert.equal(g.nxBorder, r.nxBorder, `out of tries: the lower Next matches the right-answer Next's border (${g.nxBorder} vs ${r.nxBorder})`);
      assert.equal(g.nxStroke, r.nxStroke, `out of tries: the lower Next matches the right-answer Next's arrow stroke (${g.nxStroke} vs ${r.nxStroke})`);
      assert.equal(g.nxFill, r.nxFill, `out of tries: the lower Next matches the right-answer Next's arrow fill (${g.nxFill} vs ${r.nxFill})`);
      assert.match(String(g.nxD), /M\s*5\s+12/, "the out-of-tries Next still shows the arrow: " + g.nxD); assert.ok(!g.d);
      if (SHOTS) { await page.locator("#q").scrollIntoViewIfNeeded(); await page.screenshot({ path: join(SHOTS, "vcard-notit-390.png") }); }
    } finally { if (ref) await ref.context().close(); await page.context().close(); }
  });
  await step("flag off: the verdict line stays a loose line under the row, the tray is shown, row and Next stay apart", async () => {
    const page = await open(390, "off", "#PHYS_FP2");
    try {
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.38"); await f.press("Enter");
      await page.waitForSelector("#q .vdrawer:not([hidden])", { state: "visible", timeout: 8000 }); await settled(page);
      const g = await geo(page);
      assert.ok(g.lines.length === 1 && !g.lines[0].inDrawer && g.lines[0].shown, JSON.stringify(g.lines));
      assert.ok(g.dShown && g.nx.l - g.ff.r > 4, "the old tray and the gap before Next: " + JSON.stringify({ d: g.d, ff: g.ff, nx: g.nx }));
    } finally { await page.context().close(); }
  });
  /* TQ-394497: every question type shows something true and readable: drawn formulas, no raw source, nothing wider than the card */
  await step("360 card on: every question type: formulas drawn, no raw source, text inside the card, duck whole", async () => {
    const bad = [];
    const run = async (code, how, act, want) => {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion: "reduce" });
      await ctx.addInitScript(seqInit); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
      try {
        const page = await ctx.newPage(); await page.goto(`${BASE}/?ui=v7#${code}`);
        await page.waitForFunction(c => !document.getElementById("splash") && window.__drill?.state?.code === c && !!document.querySelector("#ans, #q .choices .opt"), code, { timeout: 15000 });
        await act(page);
        if (!(await page.evaluate(() => !!window.stemCluckOpen?.()))) await tapCluck(page);
        await page.waitForSelector("#cluck #clTabEP > .vc-slot > .vc-card");
        await page.evaluate(() => document.fonts.ready); await settled(page);
        const got = await page.evaluate(() => {
          const c = [...document.querySelectorAll("#cluck #clTabEP > .vc-slot > .vc-card")].filter(e => !e.closest(".g-copy")).at(-1), bd = c.querySelector(".vc-bd"), pad = parseFloat(getComputedStyle(bd).paddingRight);
          const R = c.getBoundingClientRect(), d = c.querySelector(".vc-dk").getBoundingClientRect(), k = c.cloneNode(true); k.querySelectorAll(".katex, [hidden]").forEach(x => x.remove());
          const out = [...c.querySelectorAll(".vc-one, .vc-hero, .vc-hint")].filter(e => e.getBoundingClientRect().right > R.right - pad + 1 || (e.matches(".vc-hero, .vc-hint") && e.scrollWidth > e.clientWidth + 1 && !e.querySelector(".vc-typed"))).map(e => e.className);
          const line = c.querySelector(".vc-one");
          const h = c.querySelector(".vc-ans .vc-a") || c.querySelector(".vc-hero");   // a drawn formula reads by its TeX annotation
          const tex = h && [...h.querySelectorAll("annotation")].map(x => `$${x.textContent.replace("\\displaystyle ", "")}$`).join("");
          const ans = c.querySelector(".vc-ans");
          if (ans && ans.scrollWidth > ans.clientWidth + 1) out.push("hero box " + ans.scrollWidth + " in " + ans.clientWidth);
          return { box: ans ? ans.offsetHeight : 0, high: c.querySelector(".vc-ans, .vc-pick") && !c.querySelector(".vc-math") && c.offsetHeight > 108.5 ? c.offsetHeight : 0, text: k.textContent, one: k.querySelector(".vc-one").textContent.trim(), line: line.getBoundingClientRect().height, hero: h ? tex || h.textContent : null, math: [...c.querySelectorAll(".vc-one .katex, .vc-hint .katex")].filter(e => e.getClientRects().length).length, out, duck: d.left >= R.left - 1 && d.right <= R.right + 1 };
        });
        const miss = [];
        if (/\$|\\|\[object/.test(got.text)) miss.push("raw: " + got.text);
        if (got.out.length) miss.push("too wide: " + got.out);
        if (!got.duck) miss.push("duck outside");
        if (got.high > (want.high || 0)) miss.push("card " + got.high + "px, the multiple choice card with a 2 line hint is 108" + (want.high ? ", this one may be " + want.high : ""));
        if (got.box > (want.high ? 84 : 49)) miss.push("answer box " + got.box + "px high");
        if (got.line > 35) miss.push("small line " + got.line);
        for (const [key, val] of Object.entries(want)) if (key !== "high" && got[key] !== val) miss.push(`${key} ${JSON.stringify(got[key])} != ${JSON.stringify(val)}`);
        if (miss.length) bad.push(`${code} ${how}: ${miss.join("; ")}`);
      } catch (e) { bad.push(`${code} ${how}: ${e.message.split("\n")[0]}`); } finally { await ctx.close(); }
    };
    const tried = page => page.waitForFunction(() => window.__drill?.state?.tries?.length && !document.documentElement.classList.contains("grading"));
    const pick = (...ids) => async page => { for (const id of ids) await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo"); await tried(page); };
    const hinted = hint => async page => { await page.route("**/check", async r => { const res = await r.fetch(); await r.fulfill({ response: res, json: { ...(await res.json()), hint } }); }); await pick("a")(page); };
    const type = v => async page => { await page.fill("#ans", v); await page.press("#ans", "Enter"); await tried(page); };
    await run("PHYS_TTEX", "wrong", pick("a"), { math: 1 });
    await run("PHYS_TTEX", "wrong, restored by a reload", async page => { await pick("a")(page); await page.reload(); await tried(page); }, { math: 1 });
    await run("PHYS_TTEX", "right", pick("b"), { hero: "$200\\ \\text{N/m}$" });
    await run("PHYS_TTEX", "formula hint", hinted("Use $F = \\dfrac{G M m}{r^2} + \\dfrac{1}{2} k x^2 + \\dfrac{mv^2}{r} + mgh + \\int_0^L P\\,dV$ here."), { math: 2 });
    await run("PHYS_TFRAC", "wrong, tall formula under a 1 line hint", hinted("Check the pressure."), { one: "You picked A ·", math: 1 });
    await run("PHYS_TFRAC", "wrong, tall formula under a 2 line hint: letter only", hinted("Think about which force must point to the centre of the circle here."), { one: "You picked A", math: 0 });
    await run("PHYS_TLONG", "wrong", pick("a"), {});
    await run("PHYS_TLONG", "right", pick("b"), { hero: LONGP + " again" });
    await run("PHYS_TFRAC", "right, tall formula drawn smaller", pick("b"), { hero: "$\\dfrac{1}{2}kx^2$" });
    await run("PHYS_TALL", "wrong", pick("a", "b", "c", "d", "e", "f"), { one: "You picked A, B, C, D, E, F" });
    await run("PHYS_TALL", "right", pick("a", "c", "d", "e", "f", "g"), { hero: "A, C, D, E, F, G" });
    await run("PHYS_TALL", "nothing ticked", pick(), { one: "You picked none" });
    await run("PHYS_TEXPR", "wrong, long typed", type("(x^3+3*x^2+3*x+1)/(3*x+1)+sqrt(x)"), { hero: "(x^3+3*x^2+3*x+1)/(3*x+1)+sqrt(x)", high: 140 });   // Tony Jan 1 2027 "card ok": a long formula keeps 1.625rem and takes more lines (3 at 360), never a third smaller size
    await run("PHYS_TEXPR", "wrong, long number: drawn smaller, not under the duck", type("0.0033333333"), { hero: "0.0033333333" });
    await run("PHYS_TTEXT", "right", type(LONGP), { hero: LONGP, one: "You got it right" });
    await run("PHYS_TPRF", "right", async page => { await page.fill("#ans", "PROOFRIGHT a schema is a frame in the mind that sorts new facts and fills the gaps."); await page.click("#ansGo"); await tried(page); }, { hero: "PROOFRIGHT a schema is a frame in the mind that sorts new facts and fills the gaps." });
    assert.deepEqual(bad, [], bad.join("\n      "));
  });
  await step("360 card on: the last try of a choice question says what was picked, then No tries left, uncut, same after a reload", async () => {
    for (const [code, sets, want] of [["PHYS_TTEX", [["a"], ["c"]], "You picked C \u00b7 No tries left"], ["PHYS_TALL", [["a", "b"], ["a", "b", "c", "d", "e", "f"]], "No tries left"]]) {
      const { ctx, page } = await mkPhone(seqInit, { viewport: { width: 360, height: 780 } });
      try {
        await page.goto(`${BASE}/?ui=v7#${code}`); await page.waitForSelector('#q .opt[data-id="a"]', { timeout: 15000 });
        for (const [n, ids] of sets.entries()) {
          await skipRetryWait(page); for (const id of ids) await page.click(`#q .opt[data-id="${id}"]`); await page.click("#mcGo");
          await page.waitForFunction(k => window.__drill?.state?.tries?.length === k && !document.documentElement.classList.contains("grading"), n + 1, { timeout: 8000 });
          if (await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); }
        }
        const line = async when => { await cluckOpen(page); await waitCards(page, 2); await page.evaluate(() => document.fonts.ready);
          const g = await page.evaluate(() => { const e = window.__live.all("#cluck #clTabEP > .vc-slot > .vc-card").at(-1).querySelector(".vc-one > span"); return { text: e.textContent.replace(/\s+/g, " ").trim(), cut: e.scrollWidth - e.clientWidth }; });
          assert.ok(g.text === want && g.cut <= 0, `${code} ${when}: ${JSON.stringify(g)} want ${want}`); };
        await line("live"); await page.reload(); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 10000 }); await line("after a reload");
      } finally { await ctx.close(); }
    }
  });
  await step("390 card on: an earlier wrong try does not fold (no typed/chose divider anywhere), its Cluck text and both verdict cards stay; same after a reload", async () => {
    const { ctx, page } = await mkPhone(() => { try { if (!sessionStorage.getItem("vc-fold-init")) { sessionStorage.setItem("vc-fold-init", "1"); localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } } catch { /* blocked */ } });
    // what the panel shows: no try divider (no .cl-st with a button or with any height/text), the first reply message not hidden, both cards visible
    const look = () => page.evaluate(() => {
      const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"), st = bd?.scrollTop || 0;
      if (bd) bd.scrollTop = 0;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const sts = window.__live.all("#cluck #clTabEP .cl-st").map(e => ({ btn: !!e.querySelector("button"), h: e.getBoundingClientRect().height, txt: (e.innerText || "").trim() }));
      const box = window.__live.one("#cluck #clTabEP > .msg");
      const cards = window.__live.all("#cluck .vc-card").map(c => {
        const rects = c.getClientRects().length > 0, cs = getComputedStyle(c);
        return { state: c.dataset.vcState, visible: rects && cs.visibility !== "hidden" && !c.closest("[hidden]") };
      });
      const hiddenMsgs = window.__live.all("#cluck #clTabEP .msg, #cluck .cl-thread > *").filter(e => e.hidden).length;
      const r1 = window.__live.one("#cluck #clTabEP > .msg"), r2 = window.__live.one("#cluck .cl-thread > .msg.cl-cmp");
      const c1 = window.__live.all("#cluck .vc-card").find(c => c.dataset.vcState === "wrong");
      const c2 = window.__live.all("#cluck .vc-card").find(c => c.dataset.vcState === "right");
      const items = [["reply1", r1], ["card1", c1], ["reply2", r2], ["card2", c2]], have = items.every(([, e]) => e);
      const top = e => +e.getBoundingClientRect().top.toFixed(1);
      const order = have ? {
        dom: [...items].sort((a, b) => a[1].compareDocumentPosition(b[1]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).map(x => x[0]).join(" < "),
        y: [...items].sort((a, b) => top(a[1]) - top(b[1])).map(x => x[0]).join(" < "),
        tops: Object.fromEntries(items.map(([k, e]) => [k, top(e)])),
      } : { dom: "", y: "", tops: null };
      const gap = (a, b) => +((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) / rem).toFixed(3);
      const held = have ? Math.min(gap(c1, r1), gap(c2, r2)) : null, slots = window.__live.all("#cluck #clTabEP > .vc-slot");   // as drawn: a held card never covers its reply
      slots.forEach(e => { e.style.position = "static"; e.style.translate = "none"; });   // the layout gap: each card at its own place, not held at the top
      const gaps = have ? { turn1: gap(c1, r1), turn2: gap(c2, r2), held } : null;
      slots.forEach(e => { e.style.position = ""; e.style.translate = ""; });
      const text = window.__live.one("#cluck .cl-bd")?.innerText || "";
      if (bd) bd.scrollTop = st;
      return { sts, firstMsgHidden: !!box?.hidden, hiddenMsgs, cards, text, order, gaps };
    });
    const check = (r, when) => {
      assert.ok(r.sts.every(s => !s.btn && s.h < 1 && !s.txt), `${when}: no typed/chose divider or fold button in the panel: ` + JSON.stringify(r.sts));
      assert.ok(!/\b(typed|chose)\b/i.test(r.text), `${when}: no typed/chose words anywhere in the panel: ` + JSON.stringify(r.text.slice(0, 300)));
      assert.equal(r.firstMsgHidden, false, `${when}: the earlier wrong turn's Cluck text stays (no fold): ` + JSON.stringify(r));
      assert.equal(r.hiddenMsgs, 0, `${when}: nothing in the thread is folded away: ` + JSON.stringify(r));
      assert.ok(r.cards.filter(c => c.visible).length >= 2 && r.cards.some(c => c.visible && c.state === "wrong") && r.cards.some(c => c.visible && c.state === "right"),
        `${when}: both verdict cards stay visible: ` + JSON.stringify(r.cards));
      const want = "card1 < reply1 < card2 < reply2";
      assert.notEqual(r.order.tops, null, `${when}: reply1, reply2, card1 and card2 all exist: ` + JSON.stringify(r.order));
      assert.equal(r.order.dom, want, `${when}: DOM order card1 < reply1 < card2 < reply2 (got ${r.order.dom}; tops ${JSON.stringify(r.order.tops)})`);
      assert.equal(r.order.y, want, `${when}: y order card1 < reply1 < card2 < reply2 (got ${r.order.y}; tops ${JSON.stringify(r.order.tops)})`);
      assert.ok(r.gaps && r.gaps.held >= 1.4 && Math.abs(r.gaps.turn1 - r.gaps.turn2) < 0.01 && Math.abs(r.gaps.turn1 - 2) < 0.01, `${when}: card->reply gaps equal 2rem (${JSON.stringify(r.gaps)})`);
    };
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`);   // no vc=0: this spec really tests the card
      await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const f = page.locator("#ff :is(input, textarea)").first();
      await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter");
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 });
      await tapCluck(page);   // the sheet is built on first open; the pending card mounts here
      await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="wrong"]'), null, { timeout: 8000 });
      await page.waitForFunction(() => window.stemCluckOpen() && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      await skipRetryWait(page); await f.fill("1.38"); await f.press("Enter");
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 });
      await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="right"]'), null, { timeout: 8000 });
      await page.click("#cluck .cl-x");   // phone close; reopening enters Compare, the later turn after the wrong one (where clHist used to fold it)
      await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
      await tapCluck(page);
      await page.waitForFunction(() => {
        const th = window.__live.one("#cluck .cl-thread");
        return window.stemCluckOpen() && th && /ball also spins/i.test(th.textContent || "") && !document.querySelector("#cluck .wrun");
      }, null, { timeout: 10000 });
      const two = await look(); check(two, "two turns"); console.log("     gaps reply->card rem", JSON.stringify(two.gaps));
      await page.reload();   // restored thread: the saved tries paint again, cards re-added, still no divider
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 10000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 });
      if (!(await page.evaluate(() => window.stemCluckOpen()))) await tapCluck(page);
      await page.waitForFunction(() => window.stemCluckOpen() && window.__live.all('#cluck .vc-card[data-vc-state]').length >= 2 && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      check(await look(), "after a reload");
      await page.goto(`${BASE}/?ui=v7&vc=0#PHYS_FP2`);
      await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 10000 });
      if (!(await page.evaluate(() => window.stemCluckOpen()))) await tapCluck(page);
      await page.waitForFunction(() => {
        const st = window.__live.all("#cluck #clTabEP .cl-st");
        return window.stemCluckOpen() && st.some(e => e.getBoundingClientRect().height > 1 && /typed|chose/i.test(e.innerText || "")) && !document.querySelector("#cluck .wrun");
      }, null, { timeout: 10000 });
      const off = await page.evaluate(() => window.__live.all("#cluck #clTabEP .cl-st").map(e => ({ h: +e.getBoundingClientRect().height.toFixed(1), txt: (e.innerText || "").trim(), btn: !!e.querySelector("button") })));
      console.log("     vc=0 .cl-st", JSON.stringify(off));
      assert.ok(off.some(s => s.h > 1 && /typed|chose/i.test(s.txt)), "with ?vc=0 Cluck's .cl-st divider is shown: " + JSON.stringify(off));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: reply->card and card->next reply gaps are 2rem (1cbc94c3 CSS had 0rem)", async () => {
    const { ctx, page } = await mkPhone(() => { try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ } });
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const f = page.locator("#ff :is(input, textarea)").first();
      await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await skipRetryWait(page); await f.fill("0.650"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page);
      await page.waitForFunction(() => window.stemCluckOpen() && window.__live.all('#cluck .vc-card[data-vc-state]').length >= 2 && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
      const g = await page.evaluate(() => {
        const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"); bd.scrollTop = 0;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, r1 = window.__live.one("#cluck #clTabEP > .msg"), r2 = window.__live.one("#cluck #clTabEP > .msg:not(.cl-old)"), slots = window.__live.all("#cluck #clTabEP > .vc-slot");
        const gap = (a, b) => +(((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) / rem).toFixed(3));
        return { textToCard: gap(r1, slots[1]?.firstElementChild), cardToReply: gap(slots[0]?.firstElementChild, r1), text2ToCard: gap(slots[1]?.firstElementChild, r2), rem, n: slots.length };
      });
      console.log("     gaps rem (textToCard = reply1->card2, cardToReply = card1->reply1, text2ToCard = card2->reply2)", JSON.stringify(g));
      assert.ok(g.n === 2 && [g.textToCard, g.text2ToCard].every(x => Math.abs(x - 2) < 0.01) && Math.abs(g.cardToReply - 2) < 0.01, "reply->card 2rem, card->next reply 2rem (app.css --s6): " + JSON.stringify(g));
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  for (const [vw, vh] of [[390, 844], [390, 664], [360, 640]]) for (const mode of ["half", "closed", "full"]) await step(`${vw}x${vh} ${mode} two cards: a second wrong try while the reply types leaves the thinking line on its y (TQ-F51854)`, async () => {
    const { ctx, page } = await mkPhone(() => {
      try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ }
      const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)explain$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response("It rolls down the ramp with friction turning its spin. ".repeat(8) + "End mark.", { status: 200, headers: { "content-type": "text/plain" } }));
    }, { reducedMotion: "no-preference" });
    await page.setViewportSize({ width: vw, height: vh });
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      const f = page.locator("#ff :is(input, textarea)").first(), tryIt = async v => { await skipRetryWait(page); await f.fill(v); await f.press("Enter"); };
      await tryIt("1.636"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page);
      await page.waitForFunction(() => document.getElementById("cluck")?.dataset.state === "peek" && !!document.querySelector("#cluck .wrun") && !!document.querySelector("#cluck #clTabEP > .msg .stg-tx"), null, { timeout: 8000 });
      const shut = async () => { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); };
      if (mode === "closed") await shut();
      await tryIt("1.2"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 });
      if (mode === "closed") {
        await page.evaluate(() => { window.__first = new Promise(res => { const tick = () => { const bd = document.querySelector("#cluck:not([hidden]) .cl-bd:not(.ag-clone)"); if (!bd?.clientHeight) return requestAnimationFrame(tick); setTimeout(() => res(Math.round([...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) #clTabEP > .vc-slot")].at(-1).getBoundingClientRect().top - document.querySelector("#cluck .cl-bar").getBoundingClientRect().bottom)), 0); }; requestAnimationFrame(tick); }); });
        await tapCluck(page);
        const first = await page.evaluate(() => window.__first); assert.ok(first >= 0 && first <= 16, `first frame of the open: card 2 top ${first}px under the header (0..16)`);
      }
      await page.waitForFunction(() => document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) #clTabEP > .vc-slot").length === 2, null, { timeout: 8000 });
      if (mode === "full") await page.locator("#cluck .cl-grab").click();
      /* the start moment (TQ-A1B0C1: the turn begins with card 2, reply 2 under it): the card at the header, the new line at rest */
      const under = await page.evaluate(() => new Promise(res => { let last = NaN, same = 0; const tick = () => { const t = document.querySelector("#cluck .cl-bd:not(.ag-clone) #clTabEP > .msg:not(.cl-old) .stg-tx"), y = t?.getBoundingClientRect().top ?? NaN; same = Math.abs(y - last) < .5 ? same + 1 : 0; last = y; if (same < 8 || document.getElementById("cluck").dataset.state === "moving") return requestAnimationFrame(tick);
        const rec = window.__line = []; const run = () => { rec.push(t.getBoundingClientRect().top); if (t.isConnected) requestAnimationFrame(run); }; run();
        res(Math.round([...document.querySelectorAll("#cluck .cl-bd:not(.ag-clone) #clTabEP > .vc-slot")].at(-1).getBoundingClientRect().top - document.querySelector("#cluck .cl-bar").getBoundingClientRect().bottom)); }; tick(); }));
      await page.waitForFunction(() => /End mark\./.test(document.querySelector("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 20000 });
      console.log(`     ${vw}x${vh} ${mode}: card 2 top ${under}px under the header`); assert.ok(under >= 0 && under <= 16, `card 2 top ${under}px under the header (0..16)`);
      const ys = await page.evaluate(() => window.__line), move = Math.max(...ys.map(y => Math.abs(y - ys[0])));
      if (process.env.SHOTS2) await page.screenshot({ path: `${process.env.SHOTS2}/${vw}x${vh}-${mode}.png` });
      assert.ok(move <= 1, `the line moved ${move.toFixed(1)}px over ${ys.length} frames`); assert.deepEqual(page.errs, []);
    } finally { await ctx.close(); }
  });
  await step("390 pin: a graded try's verdict card leaves the pinned chat question still and its end scrolls above the ask bar", async () => {
    const LONG = "The ball also spins. " + "It rolls down the ramp with friction turning its spin, trading height for speed and rotation. ".repeat(5) + "End mark.";
    const chat = () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return { len: t.length, end: /End mark\.$/.test(t), run: !!document.querySelector("#cluck .wrun, #cluck .wcaret") }; };
    const done = () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return /End mark\.$/.test(t) && !document.querySelector("#cluck .wrun, #cluck .wcaret"); };
    // TQ-B6618D: what is really SEEN. Points over the newest question and its answer, inside the box between header and ask bar; a card on top counts against it.
    const seen = page => page.evaluate(() => {
      const one = s => window.__live.one(s), bar = one("#cluck .cl-bar").getBoundingClientRect().bottom, ask = one("#cluck .cl-ft .ask").getBoundingClientRect().top;
      const pct = (e, all) => { const r = document.createRange(); r.selectNodeContents(e); let n = 0, ok = 0; for (const b of r.getClientRects()) for (let x = b.left + 3; x < b.right - 2; x += 8) { const y = (b.top + b.bottom) / 2, inBox = y > bar && y < ask; if (!inBox && !all) continue; const h = inBox && document.elementFromPoint(x, y); n++; if (h && (all ? e.contains(h) : !h.closest(".vc-slot"))) ok++; } return n ? Math.floor(100 * ok / n) : 0; };
      return { q: pct(window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1), true), a: pct(window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1).nextElementSibling.querySelector(".wtext"), false) };   // the question's own answer: a Compare now stands under the next card
    });
    const allSeen = async (page, at) => { const v = await seen(page); assert.ok(v.q === 100 && v.a === 100, `${at}: question ${v.q}% and answer ${v.a}% seen (100 / 100 wanted)`); };
    // scroll by hand up by d px and back, 10px a frame: no card moves further in a frame than the list did
    const handScroll = async (page, d) => { const r = await page.evaluate(async d => {
      const bd = window.__live.one("#cluck .cl-bd"), cards = window.__live.all("#cluck #clTabEP > .vc-slot"), frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      const read = () => ({ S: bd.scrollTop, y: cards.map(c => c.getBoundingClientRect().top) }); let was = read(), jump = 0;
      for (const dir of [-1, 1]) for (let k = 0; k < d / 10; k++) { bd.scrollTop += 10 * dir; await frame(); const now = read(); now.y.forEach((y, n) => { jump = Math.max(jump, Math.abs(y - was.y[n]) - Math.abs(now.S - was.S)); }); was = now; }
      return { jump: +jump.toFixed(2) };
    }, d); assert.ok(r.jump <= 1, `hand scroll ${d}px: a card jumped ${r.jump}px more than the list`); };
    // the newest question brought by hand to just under the header (as far as the list goes)
    const toQuestion = page => page.evaluate(() => new Promise(r => { const bd = window.__live.one("#cluck .cl-bd"), q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1); bd.scrollTop += q.getBoundingClientRect().top - window.__live.one("#cluck .cl-bar").getBoundingClientRect().bottom - 6; requestAnimationFrame(() => requestAnimationFrame(r)); }));
    const run = async (after, viewport = { width: 390, height: 844 }) => {
      const { ctx, page } = await mkPhone(() => {
        try { localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.removeItem("stem-verdict-card"); for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9"); } catch { /* blocked */ }
        window.__pinReply = ""; const f0 = window.fetch;
        window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(window.__pinReply)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } }));
      }, { reducedMotion: "no-preference", viewport });
      try {
        await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
        const f = page.locator("#ff :is(input, textarea)").first();
        await skipRetryWait(page); await f.fill("1.636"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
        await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page);
        await page.waitForFunction(() => !!window.__live.one('#cluck .vc-card[data-vc-state="wrong"]'), null, { timeout: 8000 });
        await page.waitForFunction(() => window.stemCluckOpen() && /ball also spins/i.test(document.querySelector("#cluck .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun"), null, { timeout: 10000 });
        await skipRetryWait(page);   // the 10s second-try wait is over before the chat send (so the card lands mid-typing)
        await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 });
        await page.evaluate(s => { window.__pinReply = s; }, LONG);
        const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why does the ball spin?"); await ta.press("Enter");
        await page.waitForFunction(() => { const cl = document.getElementById("cluck"), q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1), bar = cl?.querySelector(".cl-bar"); if (!cl?.classList.contains("cl-pin") || !q || !bar) return false; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; return Math.abs(q.getBoundingClientRect().top - (bar.getBoundingClientRect().bottom + .4 * rem)) <= .75; }, null, { timeout: 8000 });
        await page.waitForFunction(after ? done : () => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return t.length > 20 && !/End mark\.$/.test(t) && document.getElementById("cluck").classList.contains("wbusy"); }, null, { timeout: 15000 });
        await allSeen(page, `${viewport.width} ${after ? "end" : "typing"}`);
        const base = await page.evaluate(() => { const q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1); return +q.getBoundingClientRect().top.toFixed(2); }), before = await page.evaluate(chat);
        await page.evaluate(b => {
          const rec = window.__pinMove = { base: b, max: 0, n: 0, rep: 0, miss: 0, el: null };
          const tick = () => {
            if (window.__pinMove !== rec) return;
            const q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1), r = q && q.getBoundingClientRect();
            const vis = !!q && q.isConnected && r.width > 0 && r.height > 0 && getComputedStyle(q).visibility !== "hidden" && !q.closest("[hidden]") && r.bottom > 0 && r.top < innerHeight;
            if (q && rec.el && q !== rec.el) rec.rep++;
            if (q) rec.el = q;
            if (!vis) rec.miss++;
            else { const d = Math.abs(r.top - rec.base); if (d > rec.max) rec.max = d; }
            rec.n++;
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, base);
        await f.fill("1.38"); await f.press("Enter");
        await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2 && !!window.__live.one('#cluck .vc-card[data-vc-state="right"]'), null, { timeout: 8000 });
        const atMount = await page.evaluate(chat);
        await page.waitForFunction(done, null, { timeout: 15000 }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const moved = await page.evaluate(() => { const rec = window.__pinMove, q = window.__live.all("#cluck #clTabEP > .cl-thread > .msg.me").at(-1); window.__pinMove = null; return { max: +rec.max.toFixed(3), n: rec.n, rep: rec.rep, miss: rec.miss, qNow: q ? +q.getBoundingClientRect().top.toFixed(1) : null }; });
        await allSeen(page, `${viewport.width} end, after the second card (${after ? "after reply" : "while typing"})`);
        for (const d of [30, 100, 300]) await handScroll(page, d);
        await toQuestion(page); await allSeen(page, `${viewport.width} back from the hand scroll`);
        await page.locator("#cluck .cl-grab").click(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state !== "full" && document.getElementById("cluck").dataset.state !== "moving");
        await toQuestion(page); await allSeen(page, `${viewport.width} half sheet`);
        await page.locator("#cluck .cl-grab").click(); await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full");
        const reach = await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd"), card = window.__live.all("#cluck .vc-card").filter(c => c.dataset.vcState === "right").at(-1), ask = document.querySelector("#cluck .cl-ft .ask"); bd.scrollTop = bd.scrollHeight; return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => { const cr = card.getBoundingClientRect(), ar = ask.getBoundingClientRect(), br = bd.getBoundingClientRect(); resolve({ cardBottom: +cr.bottom.toFixed(2), askTop: +ar.top.toFixed(2), visible: cr.top < br.bottom && cr.bottom > br.top }); }))); });
        console.log(`     pin after=${after ? "reply ended" : "typing"} before=${JSON.stringify(before)} atMount=${JSON.stringify(atMount)} move=${moved.max}px/${moved.n}f replaced=${moved.rep} missing=${moved.miss} (base ${base}, qNow ${moved.qNow}); card bottom ${reach.cardBottom} ask top ${reach.askTop} visible ${reach.visible}`);
        assert.ok(atMount.end === after, `card mounted ${after ? "after the reply ended" : "while the reply was still typing"}: ${JSON.stringify(atMount)}`);
        assert.equal(moved.miss, 0, `question was not visible on ${moved.miss}/${moved.n} frames (${after ? "after reply" : "while typing"})`);
        assert.ok(moved.max <= 1, `pinned question moved ${moved.max}px when the card mounted (${after ? "after reply" : "while typing"}); limit 1px (base ${base})`);
        assert.ok(reach.visible && reach.cardBottom <= reach.askTop + .5, "verdict card end not reachable above the ask bar: " + JSON.stringify(reach));
        // the pin ends at a reload: the newest question still wins
        await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.tries?.length === 2, null, { timeout: 15000 }); await cluckOpen(page);
        await page.waitForFunction(() => !!window.__live.one("#cluck #clTabEP > .cl-thread > .msg.me") && !!window.__live.one("#cluck .vc-card"), null, { timeout: 8000 });
        if (await page.evaluate(() => document.getElementById("cluck").dataset.state) !== "full") await page.locator("#cluck .cl-grab").click();
        await page.waitForFunction(() => document.getElementById("cluck").dataset.state === "full" && !document.querySelector("#cluck .wrun, #cluck .wcaret"));
        await toQuestion(page); await allSeen(page, `${viewport.width} after a reload`);
      } finally { await ctx.close(); }
    };
    await run(false); await run(true); await run(false, { width: 360, height: 640 }); await run(true, { width: 360, height: 640 });
  });
  const seqFlows = [
    { id: "ww", name: "wrong > chat > wrong", chat: true, ans: "2.22", want: ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:last", "reply:secondWrong"] },
    { id: "wr", name: "wrong > chat > right with Compare", chat: true, ans: "3.33", right: true, want: ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:right", "reply:secondRight"] },
    { id: "ww0", name: "wrong > wrong", ans: "2.22", want: ["card:wrong", "reply:first", "card:last", "reply:secondWrong"] },
    { id: "wwc", name: "wrong > wrong > chat", late: true, ans: "2.22", want: ["card:wrong", "reply:first", "card:last", "reply:secondWrong", "chatQ:before", "chatA:before"] },
    { id: "wcrw", name: "wrong > chat > reload > wrong", mid: true, chat: true, ans: "2.22", want: ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:last", "reply:secondWrong"] },
    { id: "wr0", name: "wrong > right with Compare", ans: "3.33", right: true, want: ["card:wrong", "reply:first", "card:right", "reply:secondRight"] },
    { id: "wrc", name: "wrong > right with Compare > chat after right", ans: "3.33", right: true, chatAfter: true, want: ["card:wrong", "reply:first", "card:right", "reply:secondRight", "chatQ:after", "chatA:after"] },
  ];
  for (const w of [390, 1280]) for (const fl of seqFlows) await step(`${w} card on: ${fl.name}: one turn each, reply/card order live, reload, switch and phone reopen`, async () => {
    const { ctx, page } = await seqPage(w); const done = (re, sel = "#cluck #clTabEP > .msg:not(.cl-old) .wtext") => page.waitForFunction(([re, sel]) => new RegExp(re).test((window.__live.one(sel)?.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), [re, sel], { timeout: 10000 });
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='wrong']"), null, { timeout: 8000 }); await done("ZEBRA first reply\\. End mark\\.");
      if (fl.chat) await sendChat(page, "Chat before second try", "ZEBRA chat reply one. End mark.");
      if (fl.mid) { await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_SEQ" && window.__drill?.state?.tries?.length === 1 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 15000 }); await cluckOpen(page); await waitLayout(page, ["card:wrong", "reply:first", "chatQ:before", "chatA:before"], `${w} ${fl.id} mid reload`); }
      await skipRetryWait(page); await answerSeq(page, fl.ans, 2);
      if (!fl.right) { await done("ZEBRA second wrong reply\\. End mark\\."); if (fl.late) await sendChat(page, "Chat before second try", "ZEBRA chat reply one. End mark."); }
      else { await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='right']"), null, { timeout: 8000 }); await page.evaluate(() => window.stemCluckAsk.enter()); await done("ZEBRA second right reply\\. End mark\\.", "#cluck .cl-thread .msg.cl-cmp .wtext"); if (fl.chatAfter) await sendChat(page, "Chat after right try", "ZEBRA chat reply two. End mark."); }
      await waitLayout(page, fl.want, `${w} ${fl.id} live`); if (SHOTS && fl.id === "ww") await page.screenshot({ path: join(SHOTS, `923-chat-${w}.png`) });
      await reloadSaved(page, fl.want, `${w} ${fl.id}`); if (SHOTS && fl.id === "ww" && w === 390) await page.screenshot({ path: join(SHOTS, "923-chat-390-reload.png") });
      await page.evaluate(() => { location.hash = "#PHYS_OTH"; }); await page.waitForFunction(() => window.__drill?.state?.code === "PHYS_OTH" && window.__drill?.state?.tries?.length === 0 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 10000 });
      await page.evaluate(() => { location.hash = "#PHYS_SEQ"; }); await page.waitForFunction(() => window.__drill?.state?.code === "PHYS_SEQ" && window.__drill?.state?.tries?.length === 2 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 10000 });
      await cluckOpen(page); await waitLayout(page, fl.want, `${w} ${fl.id} other-and-back`); if (w === 390) { if (await page.evaluate(() => !!window.stemCluckOpen?.())) { await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); } await tapCluck(page); await waitLayout(page, fl.want, `${w} ${fl.id} close-open`); }
      assert.deepEqual(page.errs, [], `${w} ${fl.id} page errors`);
    } finally { await ctx.close(); }
  });
  const firstOrder = ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:wrong", "reply:secondWrong", "chatQ:before", "chatA:before", "card:last", "reply:thirdWrong", "chatQ:before", "chatA:before"];
  for (const w of [390, 1280]) await step(`${w} card on: AC1 wrong > chat x3: card1, chat1, card2, chat2, card3, chat3 live, reload, switch, reopen`, async () => {
    const { ctx, page } = await seqPage(w, null, "#PHYS_SEQ3");
    const done = re => page.waitForFunction(r => new RegExp(r).test((window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), re, { timeout: 10000 });
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='wrong']"), null, { timeout: 8000 }); await done("ZEBRA first reply\\. End mark\\.");
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 1);
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await done("ZEBRA second wrong reply\\. End mark\\.");
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 2);
      await skipRetryWait(page); await answerSeq(page, "9.99", 3); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='last']"), null, { timeout: 8000 }); await done("ZEBRA third wrong reply\\. End mark\\.");
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 3);
      await waitLayout(page, firstOrder, `${w} AC1 first live`);
      await reloadOrder(page, "PHYS_SEQ3", 3, firstOrder, `${w} AC1 first`);
      await checkStates(page, w, "PHYS_SEQ3", 3, firstOrder, `${w} AC1 first`);
      assert.deepEqual(page.errs, [], `${w} AC1 first page errors`);
    } finally { await ctx.close(); }
  });
  const thirdOrder = ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:wrong", "reply:secondWrong", "chatQ:before", "chatA:before", "card:right", "reply:secondRight", "chatQ:after", "chatA:after"];
  for (const w of [390, 1280]) await step(`${w} card on: AC1 wrong > chat > wrong > chat > right with Compare > chat: Compare before right, chat after, live, reload, switch, reopen`, async () => {
    const { ctx, page } = await seqPage(w, null, "#PHYS_SEQ3");
    const done = re => page.waitForFunction(r => new RegExp(r).test((window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), re, { timeout: 10000 });
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='wrong']"), null, { timeout: 8000 }); await done("ZEBRA first reply\\. End mark\\.");
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 1);
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await done("ZEBRA second wrong reply\\. End mark\\.");
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 2);
      await skipRetryWait(page); await answerSeq(page, "3.33", 3); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='right']"), null, { timeout: 8000 });
      await page.evaluate(() => window.stemCluckAsk.enter());
      await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-thread .msg.cl-cmp .wtext")].some(e => !e.closest(".g-copy") && /ZEBRA second right reply\. End mark\./.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await sendChatTimes(page, "Chat after right try", "ZEBRA chat reply two. End mark.", 1);
      await waitLayout(page, thirdOrder, `${w} AC1 third live`);
      await reloadOrder(page, "PHYS_SEQ3", 3, thirdOrder, `${w} AC1 third`);
      await checkStates(page, w, "PHYS_SEQ3", 3, thirdOrder, `${w} AC1 third`);
      assert.deepEqual(page.errs, [], `${w} AC1 third page errors`);
    } finally { await ctx.close(); }
  });
  const starterOrder = ["chatQ:starter", "chatA:starter", "card:wrong", "reply:first"];
  for (const w of [390, 1280]) await step(`${w} card on: AC1 starter chip chat before any try then wrong: d02bfc4 order live, reload, switch, reopen`, async () => {
    const { ctx, page } = await seqPage(w, null, "#PHYS_SEQ");
    try {
      await cluckOpen(page); await page.waitForSelector("#cluck .cl-starter", { state: "visible", timeout: 8000 }); await page.click("#cluck .cl-starter");
      await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-thread .msg.me")].some(e => !e.closest(".g-copy") && /What is this asking\?/.test(e.textContent || "")) && [...document.querySelectorAll("#cluck .cl-thread .msg:not(.me) .wtext")].some(e => !e.closest(".g-copy") && /ZEBRA starter reply\. End mark\./.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await skipRetryWait(page); await answerSeq(page, "1.11", 1);
      await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='wrong']") && /ZEBRA first reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      const live = await page.evaluate(() => window.__cardLayout()); console.log(`     ${w} AC1 starter live order ${JSON.stringify(live.dom)}`);
      assert.equal(live.dom.join("|"), starterOrder.join("|"), `${w} AC1 starter live order`);
      await waitLayout(page, starterOrder, `${w} AC1 starter live`);
      await reloadOrder(page, "PHYS_SEQ", 1, starterOrder, `${w} AC1 starter`);
      await checkStates(page, w, "PHYS_SEQ", 1, starterOrder, `${w} AC1 starter`);
      assert.deepEqual(page.errs, [], `${w} AC1 starter page errors`);
    } finally { await ctx.close(); }
  });
  await step("390 card on: AC5 /chat and /explain bodies and counts match d02bfc4; reload sends none", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_SEQ");
    const reqs = [];
    page.on("request", r => { const u = new URL(r.url()); if (/\/(explain|chat)$/.test(u.pathname)) reqs.push({ path: u.pathname, body: r.postData() }); });
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => /ZEBRA first reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 1);
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await page.waitForFunction(() => /ZEBRA second wrong reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await sendChatTimes(page, "Chat before second try", "ZEBRA chat reply one. End mark.", 2);
      assert.deepEqual(reqs.map(r => r.path), ["/explain", "/chat", "/explain", "/chat"], "AC5 request paths/counts");
      assert.deepEqual(reqs.map(r => r.body), [
        '{"code":"PHYS_SEQ","answer":"1.11","auto":true,"scratch":"","stages":true}',
        '{"code":"PHYS_SEQ","answer":"1.11","scratch":"","stages":true,"history":[{"role":"assistant","content":"ZEBRA first reply. End mark."},{"role":"user","content":"Chat before second try"}]}',
        '{"code":"PHYS_SEQ","answer":"2.22","auto":true,"scratch":"","stages":true}',
        '{"code":"PHYS_SEQ","answer":"2.22","scratch":"","stages":true,"history":[{"role":"assistant","content":"ZEBRA second wrong reply. End mark."},{"role":"user","content":"Chat before second try"},{"role":"assistant","content":"ZEBRA chat reply one. End mark."},{"role":"user","content":"Chat before second try"}]}',
      ], "AC5 request bodies byte for byte as d02bfc4");
      const n = reqs.length;
      await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_SEQ" && window.__drill?.state?.tries?.length === 2 && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 15000 });
      await cluckOpen(page); await page.waitForFunction(() => window.__live.all("#cluck .cl-thread .msg.me").length === 2 && window.__live.all("#cluck .cl-thread .wtext.wreply").filter(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")).length === 2, null, { timeout: 10000 });
      assert.equal(reqs.length, n, "AC5 reload makes no /explain or /chat request");
      assert.deepEqual(page.errs, [], "AC5 page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: 3 tries: no turn doubles and no card is lost", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_SEQ3"); const ask = async () => { await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 }); const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Chat before second try"); await ta.press("Enter"); };
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => /ZEBRA first reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 }); await ask(); await page.waitForFunction(() => window.__live.all("#cluck .cl-thread .msg.me").length === 1 && window.__live.all("#cluck .cl-thread .msg:not(.me) .wtext").some(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")), null, { timeout: 15000 });
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await page.waitForFunction(() => /ZEBRA second wrong reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 }); await ask(); await page.waitForFunction(() => window.__live.all("#cluck .cl-thread .msg.me").length === 2 && window.__live.all("#cluck .cl-thread .msg:not(.me) .wtext").filter(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")).length === 2, null, { timeout: 15000 });
      await skipRetryWait(page); await answerSeq(page, "3.33", 3); await page.waitForFunction(() => !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='right']"), null, { timeout: 8000 }); await page.evaluate(() => window.stemCluckAsk.enter()); await page.waitForFunction(() => [...document.querySelectorAll("#cluck .cl-thread .msg.cl-cmp .wtext")].some(e => !e.closest(".g-copy") && /ZEBRA second right reply\. End mark\./.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      const n = await page.evaluate(() => { const cards = window.__live.all("#cluck .vc-card").map(c => c.dataset.vcState), t = window.__live.all("#cluck .cl-thread .wtext.wreply").map(e => (e.textContent || "").trim()), main = window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || ""; return { cards, q: window.__live.all("#cluck .cl-thread .msg.me").length, a: t.filter(x => /ZEBRA chat reply one\. End mark\./.test(x)).length, r2: t.filter(x => /ZEBRA second wrong reply\. End mark\./.test(x)).length + (/ZEBRA second wrong reply\. End mark\./.test(main) ? 1 : 0), r3: t.filter(x => /ZEBRA second right reply\. End mark\./.test(x)).length + (/ZEBRA second right reply\. End mark\./.test(main) ? 1 : 0) }; }); assert.equal(n.cards.length, 3, "3 tries keep 3 cards: " + JSON.stringify(n)); assert.equal(n.cards.filter(s => s === "right").length, 1, "one right card: " + JSON.stringify(n)); assert.equal(n.q, 2, "two chat questions once each: " + JSON.stringify(n)); assert.equal(n.a, 2, "two chat replies once each: " + JSON.stringify(n)); assert.equal(n.r2, 1, "reply2 once: " + JSON.stringify(n)); assert.equal(n.r3, 1, "right reply once: " + JSON.stringify(n)); assert.deepEqual(page.errs, [], "3-try page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: a chat reply still arriving when the second try is sent is kept once (not lost or doubled)", async () => {
    const init = () => { const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { const enc = new TextEncoder(); c.enqueue(enc.encode("ZEBRA chat reply one. ")); window.__chatRelease = () => { c.enqueue(enc.encode("End mark.")); c.close(); }; } }), { status: 200, headers: { "content-type": "text/plain" } })); };
    const { ctx, page } = await seqPage(390, init); try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => /ZEBRA first reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 }); const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Chat before second try"); await ta.press("Enter");
      await page.waitForFunction(() => typeof window.__chatRelease === "function" && [...window.__live.all("#cluck .cl-thread .msg.me")].some(e => /Chat before second try/.test(e.textContent || "")) && !!window.__live.one("#cluck .cl-thread .wtext.wreply")?.textContent.trim() && document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 8000 });
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await page.waitForFunction(() => /ZEBRA second wrong reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "") && !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='last']"), null, { timeout: 10000 });
      await page.evaluate(() => window.__chatRelease()); await page.waitForFunction(() => [...window.__live.all("#cluck .cl-thread .wtext.wreply")].some(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await waitLayout(page, ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:last", "reply:secondWrong"], "390 midstream chat live"); assert.equal(await page.evaluate(() => window.__live.all("#cluck .cl-thread .wtext.wreply").filter(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")).length), 1, "chat reply must be on the page exactly once");
      assert.deepEqual(page.errs, [], "390 midstream chat page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: AC4 second try while a chat answer types: types to end, saved once, ask unlocks, turn moves 0 px", async () => {
    const init = () => { const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { const enc = new TextEncoder(); c.enqueue(enc.encode("ZEBRA chat reply one. ")); window.__chatRelease = () => { c.enqueue(enc.encode("End mark.")); c.close(); }; } }), { status: 200, headers: { "content-type": "text/plain" } })); };
    const { ctx, page } = await seqPage(390, init);
    try {
      await answerSeq(page, "1.11", 1); await cluckOpen(page); await page.waitForFunction(() => /ZEBRA first reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || "") && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 10000 });
      await page.waitForFunction(() => { const t = document.querySelector("#cluck .cl-ft .ask textarea"), b = document.querySelector("#cluck .cl-ft .ask .send"); return !!t && !t.disabled && !!b && !b.disabled; }, null, { timeout: 8000 });
      const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Chat before second try"); await ta.press("Enter");
      await page.waitForFunction(() => typeof window.__chatRelease === "function" && window.__live.all("#cluck .cl-thread .msg.me").some(e => /Chat before second try/.test(e.textContent || "")) && !!window.__live.one("#cluck .cl-thread .wtext.wreply")?.textContent.trim() && document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 8000 });
      await skipRetryWait(page); await answerSeq(page, "2.22", 2); await page.waitForFunction(() => /ZEBRA second wrong reply\. End mark\./.test(window.__live.one("#cluck #clTabEP > .msg:not(.cl-old) .wtext")?.textContent || "") && !!document.querySelector("#cluck #clTabEP .vc-card[data-vc-state='last']"), null, { timeout: 10000 });
      await page.evaluate(() => { window.__rest = null; });
      await page.waitForFunction(() => { const y = window.__live.all("#cluck .cl-thread .msg.me").at(-1).getBoundingClientRect().top, same = window.__rest === y; window.__rest = y; return same; }, null, { polling: "raf", timeout: 8000 });   // the one move for the new reply has ended
      const before = await page.evaluate(() => {
        const me = window.__live.all("#cluck .cl-thread .msg.me").at(-1), box = window.__live.all("#cluck .cl-thread .msg:not(.me)").at(-1);
        window.__ac4 = { me, box };
        return { meTop: +me.getBoundingClientRect().top.toFixed(2), boxTop: +box.getBoundingClientRect().top.toFixed(2) };
      });
      await page.evaluate(() => window.__chatRelease());
      await page.waitForFunction(() => [...window.__live.all("#cluck .cl-thread .wtext.wreply")].some(e => /ZEBRA chat reply one\. End mark\./.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret") && !document.getElementById("cluck").classList.contains("wbusy") && !!document.querySelector("#cluck .cl-ft .ask textarea:not(:disabled)"), null, { timeout: 10000 });
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const after = await page.evaluate(() => {
        const { me, box } = window.__ac4, rec = JSON.parse(localStorage.getItem("stem-cluck-thread") || "{}").PHYS_SEQ, chat = rec?.chat || [];
        return { sameMe: me.isConnected && window.__live.all("#cluck .cl-thread .msg.me").at(-1) === me, sameBox: box.isConnected && window.__live.all("#cluck .cl-thread .msg:not(.me)").at(-1) === box,
          meTop: +me.getBoundingClientRect().top.toFixed(2), boxTop: +box.getBoundingClientRect().top.toFixed(2), text: box.querySelector(".wtext")?.textContent || "",
          saved: chat.map(t => ({ role: t.role, content: t.content, n: t.n })), busy: document.getElementById("cluck").classList.contains("wbusy"), taOn: !!document.querySelector("#cluck .cl-ft .ask textarea:not(:disabled)") };
      });
      await waitLayout(page, ["card:wrong", "reply:first", "chatQ:before", "chatA:before", "card:last", "reply:secondWrong"], "390 AC4 midstream chat live");
      assert.ok(after.sameMe && after.sameBox && /End mark\.$/.test(after.text.trim()), "AC4 same typing turn reaches End mark: " + JSON.stringify(after));
      assert.ok(Math.abs(after.meTop - before.meTop) <= 0.5 && Math.abs(after.boxTop - before.boxTop) <= 0.5, "AC4 turn moved at end: " + JSON.stringify({ before, after }));
      assert.equal(after.saved.length, 2, "AC4 saved once: " + JSON.stringify(after.saved));
      assert.ok(after.saved.every(t => t.n === 1) && after.saved.filter(t => t.role === "user").length === 1 && after.saved.filter(t => t.role === "assistant").length === 1, "AC4 saved both turns once with n=1: " + JSON.stringify(after.saved));
      assert.ok(!after.busy && after.taOn, "AC4 ask bar unlocks: " + JSON.stringify(after));
      assert.deepEqual(page.errs, [], "AC4 page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: F3 idle starter reply still typing when the first wrong answer lands: its pin lets go, the card takes the top", async () => {
    const LONG = "The ball also spins. " + "It rolls down the ramp with friction turning its spin, trading height for speed and rotation. ".repeat(5) + "End mark.";
    const { ctx, page } = await mkSeqPhone(() => { window.__pinReply = ""; const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(window.__pinReply)); c.close(); } }), { status: 200, headers: { "content-type": "text/plain" } })); }, { reducedMotion: "no-preference" }); try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 }); await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page); await page.waitForSelector("#cluck .cl-starter", { state: "visible", timeout: 8000 }); await page.evaluate(s => { window.__pinReply = s; }, LONG); await page.click("#cluck .cl-starter");
      await page.waitForFunction(() => window.__live.all("#cluck #clTabEP .cl-thread > .msg.me").length === 1 && document.getElementById("cluck").classList.contains("cl-pin"), null, { timeout: 8000 }); await page.waitForFunction(() => { const r = window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1), t = (r?.textContent || "").trim(); return t.length > 20 && !/End mark\.$/.test(t) && document.getElementById("cluck").classList.contains("wbusy"); }, null, { timeout: 15000 });
      const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("1.636"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const g = await page.evaluate(() => { const cl = document.getElementById("cluck"), rs = document.querySelector("#cluck #clTabEP > .cl-pin-rs"); return { card: +(document.querySelector("#cluck #clTabEP > .vc-slot").getBoundingClientRect().top - cl.querySelector(".cl-bar").getBoundingClientRect().bottom).toFixed(1), h: rs ? +rs.getBoundingClientRect().height.toFixed(1) : null }; }); console.log("     F3 pin spare", JSON.stringify(g)); assert.ok(g.card >= -1 && g.card <= 16, "idle starter replaced by a real wish: the pin lets go of its question and the new card takes the top: " + JSON.stringify(g)); assert.deepEqual(page.errs, [], "F3 page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: F2 after 10 questions the pin ResizeObserver holds at most the slots on the page", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); await ctx.addInitScript(() => {
      const Native = window.ResizeObserver, counts = new Map(); window.__roCounts = counts;
      function RO(cb) { const ro = new Native(cb), mine = new Set(), ob = ro.observe, un = ro.unobserve, dc = ro.disconnect, drop = t => { const n = counts.get(t) || 0; if (n <= 1) counts.delete(t); else counts.set(t, n - 1); }; ro.observe = function (t, o) { if (!mine.has(t)) { mine.add(t); counts.set(t, (counts.get(t) || 0) + 1); } return ob.call(this, t, o); }; ro.unobserve = function (t) { if (mine.delete(t)) drop(t); return un.call(this, t); }; ro.disconnect = function () { for (const t of mine) drop(t); mine.clear(); return dc.call(this); }; return ro; }
      RO.prototype = Native.prototype; window.ResizeObserver = RO;
    });
    await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort()); const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_LK01`); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_LK01" && !!document.querySelector("#ff input, #ff textarea"), null, { timeout: 15000 }); await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page); await page.waitForFunction(() => window.stemCluckOpen() && !!document.querySelector("#cluck #clTabEP"), null, { timeout: 8000 }); await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 });
      const count = () => page.evaluate(() => { const all = [...window.__roCounts.keys()].filter(e => e.classList?.contains("vc-slot")); return { observed: all.length, dom: document.querySelectorAll(".vc-slot").length, detached: all.filter(e => !e.isConnected).length }; });
      for (let i = 1; i <= 11; i++) {
        if (i > 1) { const code = `PHYS_LK${String(i).padStart(2, "0")}`; await page.evaluate(c => { location.hash = "#" + c; }, code); await page.waitForFunction(c => window.__drill?.state?.code === c && window.__drill?.state?.tries?.length === 0 && !!document.querySelector("#ff input, #ff textarea"), code, { timeout: 10000 }); } if (i <= 10) { const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("42"); await f.press("Enter"); await page.waitForFunction(n => window.__drill?.state?.tries?.length === 1 && !!document.querySelector("#cluck #clTabEP .vc-card"), i, { timeout: 8000 }); } if (i === 10 || i === 11) { const g = await count(); console.log(`     F2 ${i === 10 ? "after 10 questions" : "fresh question 11"}`, JSON.stringify(g)); assert.ok(g.observed <= g.dom, `${i === 10 ? "after 10 questions" : "fresh question with no cards"} observer must hold only slots on the page: ` + JSON.stringify(g)); }
      }
      assert.deepEqual(page.errs, [], "F2 page errors");
    } finally { await ctx.close(); }
  });
  await step("1280 card on: the newest card lands whole above the ask bar with nothing behind the small text; after a scroll up by hand the next graded try brings its card whole into view; a still-typing list is not moved, and at its end the card comes whole", async () => {
    const run = async mode => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
      await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); await ctx.addInitScript(() => { const f0 = window.fetch; window.fetch = (u, o) => !/(^|\/)chat$/.test(String(u)) ? f0(u, o) : Promise.resolve(new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("ZEBRA chat reply one. ")); window.__chatRelease = () => { c.enqueue(new TextEncoder().encode("Look at the volume on this path again. ".repeat(12) + "End mark.")); c.close(); }; } }), { status: 200, headers: { "content-type": "text/plain" } })); }); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
      const page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
      try {
        await page.goto(`${BASE}/?ui=v7#PHYS_MULTI`); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_MULTI" && !!document.querySelector("#q .part input"), null, { timeout: 15000 });
        const rest = () => page.evaluate(() => new Promise(r => { const bd = window.__live.one("#cluck .cl-bd"); let last = -1, same = 0; const tick = () => { const now = `${bd.scrollTop} ${bd.scrollHeight}`; same = now === last ? same + 1 : 0; last = now; same < 20 ? requestAnimationFrame(tick) : r(); }; tick(); }));
        const answer = async (k, v, n) => { await skipRetryWait(page); const f = page.locator("#q .part :is(input, textarea)").nth(k); await f.fill(v); await f.press("Enter"); await page.waitForFunction(n => window.__drill?.state?.tries?.length === n, n, { timeout: 8000 }); await cluckOpen(page); await waitCards(page, n); await rest(); };
        const geom = () => page.evaluate(() => { const cl = document.getElementById("cluck"), bd = window.__live.one("#cluck .cl-bd"), cards = window.__live.all("#cluck #clTabEP .vc-card").map(c => c.getBoundingClientRect()), b = bd.getBoundingClientRect(), v = cl.querySelector(".cl-verify").getBoundingClientRect(), last = cards.at(-1);
          return { scroll: Math.round(bd.scrollTop), max: bd.scrollHeight - bd.clientHeight, cardTop: Math.round(last.top), cardBottom: Math.round(last.bottom), headerBottom: Math.round(cl.querySelector(".cl-bar").getBoundingClientRect().bottom), inputTop: Math.round(cl.querySelector(".cl-fi .ask").getBoundingClientRect().top), behindSmallText: cards.filter(r => Math.min(r.bottom, b.bottom, v.bottom) - Math.max(r.top, b.top, v.top) > 0).length }; });
        await answer(0, "42", 1); await answer(2, "3", 2);
        if (mode === "up") { const before = (await geom()).scroll; const b = await page.locator("#cluck .cl-bd").first().boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + 60); await page.mouse.wheel(0, -60); await page.waitForFunction(y => window.__live.one("#cluck .cl-bd").scrollTop < y, before, { timeout: 5000 }); await rest(); }
        if (mode === "typing") { const ta = page.locator("#cluck .cl-ft .ask textarea"); await page.waitForFunction(() => !!document.querySelector("#cluck .cl-ft .ask textarea:not(:disabled)"), null, { timeout: 8000 }); await ta.fill("Chat before third try"); await ta.press("Enter"); await page.waitForFunction(() => !!window.__live.one("#cluck .cl-thread .wtext.wreply")?.textContent.trim() && document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 8000 }); await rest(); }
        const was = await geom(); await answer(1, "0", 3); const now = await geom();
        console.log("     1280", mode, JSON.stringify(now));
        if (mode !== "typing") assert.ok(now.cardBottom <= now.inputTop && now.cardTop >= now.headerBottom && now.behindSmallText === 0, `${mode}: newest card whole above the ask bar, nothing behind the small text: ` + JSON.stringify({ was, now }));
        else assert.equal(now.scroll, was.scroll, `${mode}: the list is not moved by the new card: ` + JSON.stringify({ was, now }));
        if (mode === "typing") { await page.evaluate(() => window.__chatRelease()); await page.waitForFunction(() => !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 10000 }); await rest(); const end = await geom(); assert.ok(end.cardBottom <= end.inputTop && end.cardTop >= end.headerBottom, "at the end of the reply the newest card comes whole: " + JSON.stringify(end)); }
        assert.deepEqual(page.errs, [], "1280 page errors");
      } finally { await ctx.close(); }
    };
    await run("rest"); await run("up"); await run("typing");
  });
  await step("390 card on: AC5 an old-form stem-cluck-thread opens once with no error", async () => {
    const { ctx, page } = await mkSeqPhone(() => { try { localStorage.setItem("stem-cluck-thread", JSON.stringify({ PHYS_FP2: { chat: [{ role: "user", content: "Old question?" }, { role: "assistant", content: "Old reply." }], spent: 0, free: 0, out: false, t: Date.now() } })); } catch { /* blocked */ } }); try {
      await page.goto(`${BASE}/?ui=v7#PHYS_FP2`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 }); await page.waitForSelector("#cluckBtn", { state: "attached", timeout: 5000 }); await tapCluck(page); await page.waitForFunction(() => window.stemCluckOpen() && [...document.querySelectorAll("#cluck .cl-thread .msg.me")].filter(e => !e.closest(".g-copy")).length === 1 && [...document.querySelectorAll("#cluck .cl-thread .wtext.wreply")].filter(e => !e.closest(".g-copy")).some(e => /Old reply\./.test(e.textContent || "")), null, { timeout: 8000 });
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const n = await page.evaluate(() => ({ q: window.__live.all("#cluck .cl-thread .msg.me").filter(e => /Old question\?/.test(e.textContent || "")).length, a: window.__live.all("#cluck .cl-thread .wtext.wreply").filter(e => /Old reply\./.test(e.textContent || "")).length }));
      assert.deepEqual(n, { q: 1, a: 1 }, "old saved thread must paint one turn once: " + JSON.stringify(n)); assert.deepEqual(page.errs, [], "AC5 page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: sign: real error=sign shows Check your sign with the student's own sign (missing=+, minus, plus, nonplain fallback), reload, out priority", async () => {
    let { ctx, page } = await seqPage(390, null, "#PHYS_SIG");
    try { await answerSeq(page, "12.6", 1); await cluckOpen(page); await waitCards(page, 1); let c = (await cards(page))[0]; assert.equal(c.id, "wrong"); assert.equal(c.title, "Check your sign"); assert.equal(c.bold, "sign"); assert.equal(c.badge, "plus"); assert.equal(c.val, "12.6"); assert.equal(c.unit, "kJ"); assert.equal(c.badgeCount, 1);
      await reloadCode(page, "PHYS_SIG", 1); await cluckOpen(page); await waitCards(page, 1); c = (await cards(page))[0]; assert.equal(c.title, "Check your sign"); assert.equal(c.badge, "plus"); assert.equal(c.val, "12.6"); assert.equal(c.unit, "kJ"); await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("2-3"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 }); await waitCards(page, 2); let cs = await cards(page); c = cs[1]; assert.equal(c.title, "Check your sign"); assert.equal(c.badge, ""); assert.equal(c.badgeCount, 0); assert.equal(c.val, "2-3"); await skipRetryWait(page); await f.fill("1"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 3, null, { timeout: 8000 }); await waitCards(page, 3); cs = await cards(page); c = cs[2]; assert.equal(c.id, "last"); assert.equal(c.title, "No tries left"); assert.equal(c.badge, ""); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_SIGM"));
    try { await answerSeq(page, "-12.6", 1); await cluckOpen(page); await waitCards(page, 1); let c = (await cards(page))[0]; assert.equal(c.title, "Check your sign"); assert.equal(c.badge, "minus"); assert.equal(c.val, "12.6"); assert.equal(c.unit, "kJ"); await reloadCode(page, "PHYS_SIGM", 1); await cluckOpen(page); await waitCards(page, 1); c = (await cards(page))[0]; assert.equal(c.badge, "minus"); assert.equal(c.val, "12.6"); assert.equal(c.title, "Check your sign"); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_SIG"));
    try { await answerSeq(page, "+12.6", 1); await cluckOpen(page); await waitCards(page, 1); const c = (await cards(page))[0]; assert.equal(c.title, "Check your sign"); assert.equal(c.badge, "plus"); assert.equal(c.val, "12.6"); } finally { await ctx.close(); }
  });
  await step("390 card on: unit: real error=units shows Check your unit + printed unit chip (^n sup), no unit plain answer no chip, reload, never key", async () => {
    let { ctx, page } = await seqPage(390, null, "#PHYS_UNIT");
    try { await answerSeq(page, "-12.6", 1); await cluckOpen(page); await waitCards(page, 1); let c = (await cards(page))[0]; assert.equal(c.id, "wrong"); assert.equal(c.title, "Check your unit"); assert.equal(c.bold, "unit"); assert.equal(c.val, "−12.6"); assert.equal(c.unitBadge, true); assert.equal(c.unit, "m/s2");
      const sup = await page.evaluate(() => { const u = window.__live.one("#cluck #clTabEP .vc-card .vc-hero > .vc-u"); return { sup: u?.querySelector(".vc-bad sup")?.textContent || "", html: u?.innerHTML || "", caret: /\^/.test(u?.textContent || "") }; }); assert.equal(sup.sup, "2"); assert.equal(sup.caret, false); assert.ok(/<sup>2<\/sup>/.test(sup.html)); assert.ok(!/42/.test(c.text), "never prints the right answer/key: " + c.text); await reloadCode(page, "PHYS_UNIT", 1); await cluckOpen(page); await waitCards(page, 1); c = (await cards(page))[0]; assert.equal(c.title, "Check your unit"); assert.equal(c.val, "−12.6"); assert.equal(c.unitBadge, true); assert.equal(c.unit, "m/s2"); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_UNITN"));
    try { await answerSeq(page, "-12.6", 1); await cluckOpen(page); await waitCards(page, 1); const c = (await cards(page))[0]; assert.equal(c.title, "Check your unit"); assert.equal(c.bold, "unit"); assert.equal(c.val, "−12.6"); assert.equal(c.unit, ""); assert.equal(c.unitBadge, false); assert.equal(c.badgeCount, 0); assert.ok(!/42/.test(c.text)); } finally { await ctx.close(); }
  });
  await step("390 card on: AC6 unknown error and hint without reason show Check your answer never the key/hint; repeat reuses reason only for identical trimmed text", async () => {
    let { ctx, page } = await seqPage(390, null, "#PHYS_UNK");
    try { await answerSeq(page, "7", 1); await cluckOpen(page); await waitCards(page, 1); let c = (await cards(page))[0]; assert.equal(c.id, "wrong"); assert.equal(c.title, "Check your answer"); assert.equal(c.bold, "answer"); assert.equal(c.val, "7"); assert.equal(c.hint, ""); assert.ok(!/42|spin|QUACK/i.test(c.text), c.text);
      await reloadCode(page, "PHYS_UNK", 1); await cluckOpen(page); await waitCards(page, 1); c = (await cards(page))[0]; assert.equal(c.title, "Check your answer"); assert.equal(c.hint, ""); assert.ok(!/42|QUACK/i.test(c.text)); await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("8"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 }); await waitCards(page, 2); const cs = await cards(page); c = cs[1]; assert.equal(c.title, "Check your answer"); assert.equal(c.hint, ""); assert.equal(c.val, "8"); assert.ok(!/42|QUACK/i.test(c.text)); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_REP"));
    try { await answerSeq(page, "12.6", 1); await cluckOpen(page); await waitCards(page, 1); let cs = await cards(page); assert.equal(cs[0].title, "Check your sign"); assert.equal(cs[0].badge, "plus"); assert.equal(cs[0].val, "12.6");
      await skipRetryWait(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("12.60"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 }); await waitCards(page, 2); cs = await cards(page); assert.equal(cs[1].title, "Check your answer"); assert.equal(cs[1].badge, ""); assert.equal(cs[1].val, "12.60"); await skipRetryWait(page); await f.fill("12.6"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 3, null, { timeout: 8000 }); await waitCards(page, 3); cs = await cards(page); assert.equal(cs[2].title, "Check your sign"); assert.equal(cs[2].badge, "plus"); assert.equal(cs[2].val, "12.6"); await reloadCode(page, "PHYS_REP", 3); await cluckOpen(page); await waitCards(page, 3); cs = await cards(page); assert.deepEqual(cs.map(c => [c.title, c.badge, c.val]), [["Check your sign", "plus", "12.6"], ["Check your answer", "", "12.60"], ["Check your sign", "plus", "12.6"]]); } finally { await ctx.close(); }
  });
  for (const w of [390, 1280]) await step(`${w} card on: AC4 parts: per-try statuses (unanswered paper no glyph, right tick, wrong X), count, bold part, right no parts row; reload`, async () => {
    const { ctx, page } = await seqPage(w, null, "#PHYS_MULTI");
    try { const part = async (i, v, n) => { const inp = page.locator(`#q .part[data-i="${i}"] .ans`); await inp.fill(v); await inp.press("Enter"); await page.waitForFunction(n => window.__drill?.state?.tries?.length === n, n, { timeout: 8000 }); };
      await part(0, "1", 1); await cluckOpen(page); await waitCards(page, 1); let c = (await cards(page))[0]; assert.equal(c.id, "wrong"); assert.equal(c.title, "Check your part a"); assert.equal(c.bold, "a"); assert.equal(c.val.replace(/\s+/g, ""), "0of3"); assert.deepEqual(c.parts.map(p => p.cls), ["vc-x", "vc-none", "vc-none"]); assert.deepEqual(c.parts.map(p => p.svg), [true, false, false]); await skipRetryWait(page); await part(1, "2", 2); await waitCards(page, 2); let cs = await cards(page); c = cs[1]; assert.equal(c.title, "Check your part b"); assert.equal(c.bold, "b"); assert.equal(c.val.replace(/\s+/g, ""), "0of3"); assert.deepEqual(c.parts.map(p => p.cls), ["vc-x", "vc-x", "vc-none"]); assert.deepEqual(c.parts.map(p => p.svg), [true, true, false]); await skipRetryWait(page); await part(2, "3", 3); await waitCards(page, 3); cs = await cards(page); c = cs[2]; assert.equal(c.id, "right"); assert.equal(c.title, "You got it right"); assert.equal(c.bold, "right"); assert.equal(c.hasParts, false); assert.equal(c.val, "3"); assert.equal(c.unit, "m"); assert.equal(c.badgeCount, 0); await skipRetryWait(page); await part(1, "2", 4); await waitCards(page, 4); cs = await cards(page); c = cs[3]; assert.equal(c.title, "Check your part b"); assert.equal(c.bold, "b"); assert.equal(c.val.replace(/\s+/g, ""), "1of3"); assert.deepEqual(c.parts.map(p => p.cls), ["vc-x", "vc-x", "vc-okp"]); assert.deepEqual(c.parts.map(p => p.svg), [true, true, true]); await reloadCode(page, "PHYS_MULTI", 4); await cluckOpen(page); await waitCards(page, 4); cs = await cards(page); assert.deepEqual(cs.map(c => [c.id, c.hasParts, c.title, c.bold, c.val.replace(/\s+/g, ""), c.unit, c.parts.map(p => p.cls).join(",")]), [
        ["wrong", true, "Check your part a", "a", "0of3", "", "vc-x,vc-none,vc-none"], ["wrong", true, "Check your part b", "b", "0of3", "", "vc-x,vc-x,vc-none"], ["right", false, "You got it right", "right", "3", "m", ""], ["wrong", true, "Check your part b", "b", "1of3", "", "vc-x,vc-x,vc-okp"]]); } finally { await ctx.close(); }
  });
  /* tries left of a part: every card says the same live and after a reload. seq = [part, answer]; part null = a single question */
  const face = c => [c.title, c.val.replace(/\s+/g, ""), c.parts.map(p => p.cls.replace("vc-", "")).join(",")].filter(Boolean).join(" | ");
  const A = "Check your part a", B = "Check your part b", OUT = "No tries left", OK = "You got it right";
  for (const [name, code, seq, want] of [
    ["b wrong, b wrong, a right", "PHYS_MULTI2", [[1, "1"], [1, "2"], [0, "42"]], [B + " | 0of3 | none,x,none", OUT + " | 2", OK + " | 42"]],
    ["b wrong, b wrong", "PHYS_MULTI2", [[1, "1"], [1, "2"]], [B + " | 0of3 | none,x,none", OUT + " | 2"]],
    ["guard: b wrong, a wrong, b right", "PHYS_MULTI2", [[1, "1"], [0, "2"], [1, "7"]], [B + " | 0of3 | none,x,none", A + " | 0of3 | x,x,none", OK + " | 7"]],
    ["guard: b 9, b 9 again (no try used), a right", "PHYS_MULTI2", [[1, "9"], [1, "9"], [0, "42"]], [B + " | 0of3 | none,x,none", B + " | 0of3 | none,x,none", OK + " | 42"]],
    ["single: 5, 5 again (no try used), right", "PHYS_CHECK", [[null, "5"], [null, "5"], [null, "-12.6"]], ["Check your answer | 5", "Check your answer | 5", OK + " | \u221212.6"]],
  ]) await step(`390 card on: tries left, live = after a reload: ${name}`, async () => {
    const { ctx, page } = await seqPage(390, null, "#" + code);
    try {
      for (const [i, [part, v]] of seq.entries()) {
        await skipRetryWait(page);
        const inp = page.locator(part == null ? "#ff :is(input, textarea)" : `#q .part[data-i="${part}"] .ans`).first(); await inp.fill(v); await inp.press("Enter");
        await page.waitForFunction(n => window.__drill?.state?.tries?.length === n, i + 1, { timeout: 8000 });
        if (!i) await cluckOpen(page);
        await waitCards(page, i + 1);
      }
      assert.deepEqual((await cards(page)).map(face), want, "live");
      await reloadCode(page, code, seq.length); await cluckOpen(page); await waitCards(page, seq.length);
      assert.deepEqual((await cards(page)).map(face), want, "after a reload");
    } finally { await ctx.close(); }
  });
  await step("390 card on: the cards say what the server sync says after a reload: tries used up, then a reset and a right answer", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_UNK");
    const faces = async () => (await cards(page)).map(c => `${c.title} | ${c.val}`);
    const synced = async (json, left) => {
      await page.unroute("**/state/PHYS_UNK"); await page.route("**/state/PHYS_UNK", r => r.fulfill({ json }));
      await page.reload(); await page.waitForFunction(n => !document.getElementById("splash") && window.__drill?.state?.triesLeft === n && !!document.querySelector("#ff input, #ff textarea"), left, { timeout: 15000 }); await cluckOpen(page);
    };
    try {
      await answerSeq(page, "5", 1); await cluckOpen(page); await waitCards(page, 1);
      await synced({ wrong: 3, done: false, gen: 1 }, 0); await waitCards(page, 1); assert.deepEqual(await faces(), ["No tries left | 5"], "tries used up elsewhere");
      await synced({ wrong: 0, done: false, gen: 99 }, 3); assert.deepEqual(await faces(), [], "reset");
      await answerSeq(page, "42", 1); await waitCards(page, 1); assert.deepEqual(await faces(), ["You got it right | 42"], "right after the reset");
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: a part is named by its label, and each chip says its state to a screen reader", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_MULTIN");
    try {
      const f = page.locator('#q .part[data-i="1"] .ans'); await f.fill("1"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 });
      await cluckOpen(page); await waitCards(page, 1); const c = (await cards(page))[0]; assert.equal(c.title, "Check your part 2");
      const chips = await page.evaluate(() => window.__live.all("#cluck #clTabEP .vc-card .vc-parts i").map(i => [i.textContent, i.getAttribute("aria-label")]));
      assert.deepEqual(chips, [["1", "part 1: not tried yet"], ["2", "part 2: wrong"], ["3", "part 3: not tried yet"]]);
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("390 card on: the chip of the wrong part does not pulse (mock: animation none)", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_MULTI2");
    try {
      const inp = page.locator('#q .part[data-i="1"] .ans'); await inp.fill("1"); await inp.press("Enter"); await cluckOpen(page); await waitCards(page, 1);
      assert.deepEqual(await page.evaluate(() => ({ motion: matchMedia("(prefers-reduced-motion: no-preference)").matches, anim: getComputedStyle(window.__live.one("#cluck .vc-parts .vc-x")).animationName })), { motion: true, anim: "none" });
    } finally { await ctx.close(); }
  });
  await step("390 card on: AC5 unit chip sits on the bottom of the digits within 1px (class, not :has)", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_UNIT");
    try { await answerSeq(page, "-12.6", 1); await cluckOpen(page); await waitCards(page, 1); const g = await page.evaluate(() => { const c = window.__live.one("#cluck #clTabEP .vc-card"), h = c.querySelector(".vc-hero"), u = h.querySelector(":scope > .vc-u:last-child"), chip = u?.querySelector(".vc-bad"); const tn = [...h.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()), rg = document.createRange(); rg.selectNodeContents(tn); const rr = rg.getBoundingClientRect(), cs = getComputedStyle(h), cv = document.createElement("canvas").getContext("2d"); cv.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const m = cv.measureText(tn.textContent); const ink = rr.bottom - ((m.fontBoundingBoxDescent || 0) - (m.actualBoundingBoxDescent || 0)), br = chip?.getBoundingClientRect(); return { diff: br ? Math.abs(br.bottom - ink) : 999, chipBottom: br?.bottom ?? null, inkBottom: ink, cls: u?.className || "", font: cv.font }; }); console.log("     AC5 geometry", JSON.stringify(g)); assert.ok(g.diff <= 1, "unit chip bottom within 1px of digits: " + JSON.stringify(g)); assert.match(g.cls, /\bvc-ub\b/); } finally { await ctx.close(); }
  });
  await step("390 card on: checking: delayed grade shows Checking on typed answer, replaces it in the same slot (0px above, no second card); panel opened mid-check shows it; instant grade never flashes; failed check removes it", async () => {
    const hold = async page => { let release; const gate = new Promise(r => { release = r; }); await page.route("**/check", async route => { await gate; await route.continue(); }); return release; }; let { ctx, page } = await seqPage(390, null, "#PHYS_CHECK");
    try { await cluckOpen(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("0"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 }); await waitCards(page, 1); assert.equal((await cards(page))[0].id, "wrong");
      await page.waitForFunction(() => !document.querySelector("#cluck.wbusy, #cluck .wrun, #cluck .wcaret") && !!window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent.trim(), null, { timeout: 8000 });   // the first reply is whole: it types nothing into the list any more
      const release = await hold(page); await skipRetryWait(page); await f.fill("-12.6"); await f.press("Enter"); await page.waitForFunction(() => document.documentElement.classList.contains("grading"), null, { timeout: 5000 }); await page.waitForFunction(() => !!window.__live.one('#cluck #clTabEP .vc-card[data-vc-state="pending"]'), null, { timeout: 5000 }); let cs = await cards(page), c = cs[1]; assert.equal(cs.length, 2); assert.equal(c.id, "pending"); assert.equal(c.title, "Checking your answer..."); assert.equal(c.val, "−12.6"); assert.equal(c.unit, "kJ"); assert.equal(c.sw, true); assert.match(c.swAnim, /vc-sweep/); assert.equal(c.dots, 3);
      const pre = await page.evaluate(() => { const ep = document.querySelector("#cluck #clTabEP"), slots = [...ep.querySelectorAll(":scope > .vc-slot")], slot = slots[1]; const above = [...ep.children].filter(e => e !== slot && (e.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING)); const was = above.map(e => [e, e.getBoundingClientRect().toJSON()]), ac = window.__ac2 = { slot, card: slot.firstElementChild, above: was, msg: above.findLast(e => e.matches(".msg")) };
        ac.gap = () => slot.getBoundingClientRect().top - ac.msg.getBoundingClientRect().bottom; ac.gap0 = ac.gap();
        /* read in the swap itself: from the next frame on the list glides and takes the new card to the top (TQ-A1B0C1), a read after it met the glide or not */
        new MutationObserver((_, mo) => { if (!slot.querySelector('.vc-card[data-vc-state="right"]')) return; mo.disconnect(); ac.swap = { slotTop: slot.getBoundingClientRect().top, above: was.map(([e, r]) => { const n = e.getBoundingClientRect(); return { same: e.isConnected && ep.contains(e), dTop: Math.abs(n.top - r.top), dBottom: Math.abs(n.bottom - r.bottom), dLeft: Math.abs(n.left - r.left), dH: Math.abs(n.height - r.height) }; }) }; }).observe(slot, { childList: true, subtree: true }); return { slotTop: slot.getBoundingClientRect().top, above: above.map(e => ({ top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom, left: e.getBoundingClientRect().left, height: e.getBoundingClientRect().height })) }; }); release(); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 2, null, { timeout: 8000 }); await page.waitForFunction(() => !!window.__live.one('#cluck #clTabEP .vc-card[data-vc-state="right"]'), null, { timeout: 8000 }); await waitCards(page, 2); const post = await page.evaluate(() => { const ep = document.querySelector("#cluck #clTabEP"), slots = [...ep.querySelectorAll(":scope > .vc-slot")], slot = slots[1], { slot: old, card: oldCard, swap } = window.__ac2; return { same: old === slot, slotCards: slot.querySelectorAll(".vc-card").length, slots: slots.length, state: slot.querySelector(".vc-card").dataset.vcState, oldGone: !oldCard.isConnected, ...swap }; }); assert.ok(post.same, "result stays in the same .vc-slot"); assert.equal(post.slots, 2); assert.equal(post.slotCards, 1); assert.equal(post.state, "right"); assert.ok(post.oldGone, "pending card replaced"); assert.ok(Math.abs(post.slotTop - pre.slotTop) <= .01, "slot top moved " + (post.slotTop - pre.slotTop)); assert.equal(post.above.length, pre.above.length); post.above.forEach((a, i) => { assert.ok(a.same, "above node kept"); assert.ok(a.dTop <= .01 && a.dBottom <= .01 && a.dLeft <= .01 && a.dH <= .01, "above moved/changed: " + JSON.stringify(a) + " was " + JSON.stringify(pre.above[i])); });
      /* and after the glide: at the top, still the same gap under the reply above it */
      await page.evaluate(() => { const { slot } = window.__ac2; slot.dataset.ac2 = "1"; }); await rectStable(page, "#cluck .cl-bd:not(.ag-clone) [data-ac2]");
      const rest = await page.evaluate(() => { const { slot, gap, gap0 } = window.__ac2; return { up: slot.getBoundingClientRect().top, dGap: Math.abs(gap() - gap0) }; }); assert.ok(rest.up < pre.slotTop && rest.dGap <= .01, "at rest the card is higher up, the list above it as it was: " + JSON.stringify(rest)); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_CHECK"));
    try { const release = await hold(page); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("-12.6"); await f.press("Enter"); await page.waitForFunction(() => document.documentElement.classList.contains("grading"), null, { timeout: 5000 }); assert.equal(await page.evaluate(() => !!window.__live.one('#cluck .vc-card[data-vc-state="pending"]')), false, "no pending card while the panel is closed"); await cluckOpen(page); await page.waitForFunction(() => !!window.__live.one('#cluck #clTabEP .vc-card[data-vc-state="pending"]'), null, { timeout: 5000 }); let c = (await cards(page))[0]; assert.equal(c.title, "Checking your answer..."); assert.equal(c.val, "−12.6"); release(); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 }); await waitCards(page, 1); c = (await cards(page))[0]; assert.equal(c.id, "right"); assert.equal(c.val, "−12.6"); assert.equal(c.unit, "kJ"); } finally { await ctx.close(); }
    ({ ctx, page } = await seqPage(390, null, "#PHYS_CHECK"));
    try { await cluckOpen(page); await page.evaluate(() => { window.__pendSeen = { grading: false, card: false }; const mo = new MutationObserver(() => { if (document.documentElement.classList.contains("grading")) window.__pendSeen.grading = true; if (window.__live.one('#cluck .vc-card[data-vc-state="pending"]')) window.__pendSeen.card = true; }); mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] }); window.__pendMO = mo; }); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("-12.6"); await f.press("Enter"); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 }); await waitCards(page, 1); const seen = await page.evaluate(() => { const s = window.__pendSeen; window.__pendMO.disconnect(); return s; }); assert.deepEqual(seen, { grading: false, card: false }, "a grade under 150ms never flashes checking: " + JSON.stringify(seen)); assert.equal((await cards(page))[0].id, "right"); } finally { await ctx.close(); }
    for (const mode of ["abort", "invalid"]) {
      ({ ctx, page } = await seqPage(390, null, "#PHYS_CHECK"));
      try { let gateRelease; const gate = new Promise(r => { gateRelease = r; }); await page.route("**/check", async route => { await gate; if (mode === "abort") await route.abort(); else await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verdict: "invalid", triesLeft: 2 }) }); }); await cluckOpen(page); await page.waitForFunction(() => document.querySelectorAll("#cluck #clTabEP > .cl-starters > .cl-starter").length === 3, null, { timeout: 5000 }); /* the starters come a moment after the panel */ const kids = () => page.evaluate(() => [...document.querySelector("#cluck #clTabEP").children].filter(e => !e.classList.contains("vc-slot")).map(e => e.className + ":" + e.children.length).join("|")); const before = await kids(); const f = page.locator("#ff :is(input, textarea)").first(); await f.fill("-12.6"); await f.press("Enter"); await page.waitForFunction(() => document.documentElement.classList.contains("grading"), null, { timeout: 5000 }); await page.waitForFunction(() => !!window.__live.one('#cluck #clTabEP .vc-card[data-vc-state="pending"]'), null, { timeout: 5000 }); gateRelease(); await page.waitForFunction(() => !document.documentElement.classList.contains("grading") && !document.querySelector("#cluck #clTabEP .vc-slot") && !document.querySelector("#cluck .vc-card"), null, { timeout: 8000 }); /* the ask bar's glass copy drops the card about 10 ms later */ const after = await page.evaluate(() => ({ slots: document.querySelectorAll("#cluck #clTabEP > .vc-slot").length, cards: document.querySelectorAll("#cluck .vc-card").length })); assert.equal(after.slots, 0, "failed check removes pending slot (" + mode + "): " + JSON.stringify(after)); assert.equal(after.cards, 0, "no card left (" + mode + ")"); assert.equal(await kids(), before, "thread as before (" + mode + ")"); } finally { await ctx.close(); }
    }
  });
  await step("390 card on: checking is only for typed answers, not mc", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_MCC");
    try { let release; const gate = new Promise(r => { release = r; }); await page.route("**/check", async route => { await gate; await route.continue(); }); await page.click('#q .opt[data-id="b"]'); await page.click('#mcGo'); await page.waitForFunction(() => document.documentElement.classList.contains("grading"), null, { timeout: 5000 }); await cluckOpen(page); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); assert.equal(await page.evaluate(() => !!window.__live.one('#cluck .vc-card[data-vc-state="pending"]')), false, "mc check must not show the Checking card even when the panel opens mid-check"); release(); await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 8000 }); await waitCards(page, 1); assert.equal((await cards(page))[0].id, "mc"); } finally { await ctx.close(); }
  });
  await step("390 card on: AC10 card on shows 0 visible .cl-st lines incl reload and reopened thread; ?vc=0 shows the line", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_REP"); const lines = () => page.evaluate(() => window.__live.all("#cluck #clTabEP .cl-st").map(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { h: r.height, w: r.width, txt: (e.textContent || "").trim(), shown: r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0" }; }));
    try { await answerSeq(page, "12.6", 1); await cluckOpen(page); await waitCards(page, 1); await page.waitForFunction(() => window.__live.all("#cluck #clTabEP .cl-st").length >= 1 && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 8000 }); let ls = await lines(); assert.ok(ls.length >= 1 && ls.every(x => !x.shown), "card on: 0 visible .cl-st lines: " + JSON.stringify(ls)); await page.click("#cluck .cl-x"); await page.waitForFunction(() => !window.stemCluckOpen(), null, { timeout: 5000 }); await tapCluck(page); await waitCards(page, 1); ls = await lines(); assert.ok(ls.every(x => !x.shown), "reopened thread: 0 visible .cl-st lines: " + JSON.stringify(ls)); await reloadCode(page, "PHYS_REP", 1); await cluckOpen(page); await waitCards(page, 1); ls = await lines(); assert.ok(ls.every(x => !x.shown), "after reload: 0 visible .cl-st lines: " + JSON.stringify(ls)); await page.goto(`${BASE}/?ui=v7&vc=0#PHYS_REP`); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_REP" && window.__drill?.state?.tries?.length === 1, null, { timeout: 15000 }); await cluckOpen(page); await page.waitForFunction(() => window.__live.all("#cluck #clTabEP .cl-st").some(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.height > 1 && r.width > 1 && cs.visibility !== "hidden" && /typed|chose/i.test(e.textContent || ""); }), null, { timeout: 8000 }); ls = await lines(); assert.ok(ls.some(x => x.shown && /typed|chose/i.test(x.txt)), "?vc=0 shows the .cl-st line: " + JSON.stringify(ls)); assert.deepEqual(page.errs, [], "AC10 page errors"); } finally { await ctx.close(); }
  });
  /* TQ-6CAE22: the stack is right in the first painted frame after an open, whatever was graded while the panel was closed */
  const closePanel = async page => { await page.locator("#cluck .cl-x").click(); await page.waitForFunction(() => !window.stemCluckOpen?.() && document.querySelector("#cluck").hidden); };
  /* a card may fade / clip / hide only if its own place in the flow is above the stick line; `after` = what makes the panel change */
  async function stackFaults(page, after) {
    await page.evaluate(() => { window.__frame = new Promise(res => { const tick = () => { const cl = document.querySelector("#cluck"), bd = cl && !cl.hidden && cl.querySelector(".cl-bd:not(.ag-clone)");
      if (!bd || !bd.clientHeight) return requestAnimationFrame(tick);
      setTimeout(() => { const box = bd.getBoundingClientRect(), slots = window.__live.all("#cluck #clTabEP > .vc-slot"), bad = [];
        const seen = slots.map(w => { const c = getComputedStyle(w); return { o: c.opacity * getComputedStyle(w.firstElementChild).opacity, v: c.visibility, cut: +(/inset\(([\d.]+)px/.exec(c.clipPath) || [0, 0])[1] }; });
        const css = slots.map(w => w.style.cssText); slots.forEach(w => { w.style.position = "static"; w.style.transform = "none"; w.style.translate = "none"; });
        const flow = slots.map(w => w.getBoundingClientRect().top - box.top); slots.forEach((w, i) => w.style.cssText = css[i]);
        seen.forEach((s, i) => { if (flow[i] > 9 && (s.o < .999 || s.v === "hidden" || s.cut > 1)) bad.push(`card ${i + 1} ${Math.round(flow[i])}px below the top: opacity ${s.o} ${s.v} cut ${s.cut}`); });
        const on = e => { if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.visibility !== "hidden" && +c.opacity * (e.matches(".vc-slot") ? +getComputedStyle(e.firstElementChild).opacity : 1) > .99 && r.bottom > box.top + 24 && r.top < box.bottom - 24; };
        const newest = [window.__live.all("#cluck #clTabEP .cl-thread .msg:not(.me)").at(-1), window.__live.all("#cluck #clTabEP > .msg:not(.cl-old)").at(-1)].filter(Boolean).sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).at(-1);   // the later one (TQ-BD99C4)
        if (!on(slots.at(-1)) && !on(newest)) bad.push("neither the newest card nor the newest reply is on screen");
        res(bad); }, 0); }; requestAnimationFrame(tick); }); });
    await after();
    return page.evaluate(() => window.__frame);
  }
  const closedTry = async (page, v, n) => { await closePanel(page); await skipRetryWait(page); await answerSeq(page, v, n); };
  await step("390 card on: tries graded while the panel is closed: nothing faded or cut at the open, also at 390x664", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_SEQ3");
    try { await answerSeq(page, "1.11", 1); await cluckOpen(page); await waitCards(page, 1);
      for (const [v, n] of [["2.22", 2], ["9", 3]]) { await closedTry(page, v, n); assert.deepEqual(await stackFaults(page, () => cluckOpen(page)), [], `open after try ${n}`); }
      assert.deepEqual(await stackFaults(page, () => page.setViewportSize({ width: 390, height: 664 })), [], "390x664");
    } finally { await ctx.close(); }
  });
  await step("390 card on: four tries and a chat turn, close, reopen: the panel is not empty", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_SEQ6");
    try { await answerSeq(page, "1.11", 1); await cluckOpen(page); await waitCards(page, 1);
      for (const [v, n] of [["2.22", 2], ["7", 3], ["8", 4]]) { await closedTry(page, v, n); await cluckOpen(page); await waitCards(page, n); }
      await sendChat(page, "What is this asking?", "ZEBRA starter reply. End mark."); await closePanel(page);
      assert.deepEqual(await stackFaults(page, () => cluckOpen(page)), []);
    } finally { await ctx.close(); }
  });
  /* TQ-14034F: a wrong pick echoes the hint box (without its QUACK), live and after a reload; each card keeps its own try's */
  await step("390 card on: a wrong pick shows the hint the box showed, same after a reload", async () => {
    const { ctx, page } = await seqPage(390, null, "#PHYS_MCC");
    try { const pick = async (id, n) => { await skipRetryWait(page); await page.click(`#q .opt[data-id="${id}"]`); if (await page.locator("#mcGo").isVisible()) await page.click("#mcGo"); await page.waitForFunction(n => window.__drill.state.tries.length === n, n, { timeout: 8000 }); };
      await pick("b", 1); const box = (await page.locator("#fb .cluck .md, #q .chk .cluck .md").textContent()).trim();
      await cluckOpen(page); await waitCards(page, 1); const live = (await cards(page))[0].hint;
      assert.equal(live, "Not b."); assert.ok(box.endsWith(live), `box ${box} / card ${live}`);
      await closePanel(page); await pick("c", 2); await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.tries?.length === 2, null, { timeout: 15000 }); await cluckOpen(page); await waitCards(page, 2);
      assert.equal((await cards(page))[0].hint, live, "after a reload");
    } finally { await ctx.close(); }
  });
  /* desktop 1280x800: the three faults of PR #923 */
  const deskPage = async (code, rm = "no-preference") => {
    const { ctx, page } = await (async () => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block", reducedMotion: rm }); await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort()); const page = await ctx.newPage(); return { ctx, page }; })();
    page.errs = []; page.on("pageerror", e => page.errs.push(String(e)));
    await page.goto(`${BASE}/?ui=v7#${code}`); await page.waitForFunction(c => !document.getElementById("splash") && window.__drill?.state?.code === c && !!document.querySelector("#ff input, #q .part input"), code, { timeout: 15000 });
    return { ctx, page };
  };
  /* the panel at rest: no reply typing, and the list's place and height unchanged for 20 frames */
  const deskRest = async page => { await page.waitForFunction(() => !document.querySelector("#cluck .wrun, #cluck .wcaret") && !document.getElementById("cluck").classList.contains("wbusy"), null, { timeout: 15000 });
    await page.evaluate(() => new Promise(r => { const bd = window.__live.one("#cluck .cl-bd"); let last = "", same = 0; const tick = () => { const now = `${bd.scrollTop} ${bd.scrollHeight}`; same = now === last ? same + 1 : 0; last = now; same < 20 ? requestAnimationFrame(tick) : r(); }; tick(); })); };
  const deskTry = async (page, v, n) => { await answerSeq(page, v, n); await cluckOpen(page); await waitCards(page, n); await page.waitForFunction(() => /End mark\./.test(window.__live.one("#cluck #clTabEP > .msg .wtext")?.textContent || ""), null, { timeout: 15000 }); await deskRest(page); };
  await step("1280x800 card on: after each wrong try the newest card rests whole above the input, after the reply has typed again", async () => {
    for (const [code, tries] of [["PHYS_DESK", 5], ["PHYS_DESKL", 3], ["PHYS_DESKX", 2]]) { const { ctx, page } = await deskPage(code); try {
      for (let n = 1; n <= tries; n++) { await deskTry(page, `${n + 1}.5`, n);
        const g = await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd"), card = window.__live.all("#cluck #clTabEP .vc-card").at(-1), re = window.__live.one("#cluck #clTabEP > .msg:not(.cl-old)"), input = window.__live.one("#cluck .cl-fi .ask").getBoundingClientRect().top, head = window.__live.one("#cluck .cl-bar").getBoundingClientRect().bottom;
          const c = card.getBoundingClientRect(), r = re.getBoundingClientRect(), top = r.top - head, need = c.bottom - r.top, room = input - head;
          const was = bd.scrollTop; bd.scrollTop = 1e6; const endCard = card.getBoundingClientRect().bottom; bd.scrollTop = was;
          return { card: c.bottom, input, top, need: Math.round(need), room: Math.round(room), endCard }; });
        if (code === "PHYS_DESK" || n > 1) { const fits = g.need <= g.room; console.log(`     ${code} try ${n}: ${fits ? "fits" : "no room"} (reply+gap+card ${g.need}, room ${g.room}, reply top ${Math.round(g.top)})`);
          if (fits) assert.ok(g.card <= g.input, `${code} try ${n}: card bottom ${g.card} above the input ${g.input}`);
          else assert.ok(Math.round(g.top) >= 0 && Math.round(g.top) <= 16 && g.endCard <= g.input, `${code} try ${n}: reply at the top, card whole at the end: ` + JSON.stringify(g)); } }
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); } }
  });
  await step("1280x800 card on: a try graded while a long chat reply types leaves no card painted from a stale place", async () => {
    const { ctx, page } = await deskPage("PHYS_DESKL"); try {
      await deskTry(page, "2.5", 1);
      await page.waitForFunction(() => !!document.querySelector("#cluck .cl-ft .ask textarea:not(:disabled)"), null, { timeout: 8000 }); const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill("Why is that?"); await ta.press("Enter");
      await page.waitForFunction(() => !!window.__live.one("#cluck .cl-thread .wtext.wreply")?.textContent.trim(), null, { timeout: 8000 });
      await answerSeq(page, "3.5", 2); await waitCards(page, 2); await page.waitForFunction(() => /End mark\./.test(window.__live.one("#cluck .cl-thread .wtext.wreply")?.textContent || ""), null, { timeout: 20000 }); await deskRest(page);
      const paint = () => page.evaluate(() => window.__live.all("#cluck #clTabEP .vc-slot").map(s => { const r = s.getBoundingClientRect(), m = /inset\(([\d.]+)px/.exec(getComputedStyle(s).clipPath); return `${Math.round(r.top + (m ? +m[1] : 0))}..${Math.round(r.bottom)}`; }));
      const seen = await paint(); await page.evaluate(() => dispatchEvent(new Event("resize"))); await deskRest(page); assert.deepEqual(seen, await paint(), "a stale place paints a strip of a card over the reply");
    } finally { await ctx.close(); }
  });
  await step("1280x800 card on: no reply text shows through a faded stacked card", async () => {
    const { ctx, page } = await deskPage("PHYS_DESK"); try {
      const chat = async msg => { await page.waitForFunction(() => !!document.querySelector("#cluck .cl-ft .ask textarea:not(:disabled)"), null, { timeout: 8000 }); const ta = page.locator("#cluck .cl-ft .ask textarea"); await ta.fill(msg); await ta.press("Enter"); await page.waitForFunction(m => window.__live.all("#cluck .cl-thread .msg.me").some(e => e.textContent.includes(m)) && /End mark\./.test(window.__live.all("#cluck .cl-thread .wtext.wreply").at(-1)?.textContent || ""), msg, { timeout: 15000 }); await deskRest(page); };
      await deskTry(page, "2.5", 1); await chat("First question here"); await deskTry(page, "3.5", 2); await chat("Second question here");
      /* a faded card with text of a reply behind it: the strip above the next card. Scroll until there is one */
      const find = () => page.evaluate(() => { const [a, b] = window.__live.all("#cluck #clTabEP > .vc-slot"), A = a.firstElementChild.getBoundingClientRect(), B = b.firstElementChild.getBoundingClientRect(), bd = window.__live.one("#cluck .cl-bd").getBoundingClientRect();
        const op = +getComputedStyle(a).opacity * +getComputedStyle(a.firstElementChild).opacity, top = Math.max(A.top, bd.top) + 6, bottom = Math.min(B.top, A.bottom) - 6, clip = { x: A.left + 24, y: top, width: A.width - 48, height: bottom - top };
        const hit = a.classList.contains("vc-stuck") && op < .99 && clip.height > 8 && window.__live.all("#cluck #clTabEP .wtext").some(t => [...t.getClientRects()].some(r => r.bottom > top && r.top < bottom));
        return { hit, op, clip }; });
      await page.evaluate(() => { window.__live.one("#cluck .cl-bd").scrollTop = 0; }); let f = await find();
      for (let y = 20; !f.hit && y < 1200; y += 20) { await page.evaluate(y => { window.__live.one("#cluck .cl-bd").scrollTop = y; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, y); f = await find(); }
      assert.ok(f.hit, "a faded stacked card with reply text behind it: " + JSON.stringify(f));
      /* the duck stands still: its endless bob / tilt / blink moves 6 edge pixels of its head by 1 of 255 between two shots of the same page (animations: "disabled" stops and restarts them) */
      await page.addStyleTag({ content: ".vc-dk, .vc-dk * { animation: none !important; }" });
      const shot = () => page.screenshot({ clip: f.clip, animations: "disabled" });
      const withText = await shot();
      await page.evaluate(() => window.__live.all("#cluck #clTabEP .msg").forEach(m => { m.style.visibility = "hidden"; }));
      assert.ok(withText.equals(await shot()), `the text behind changes the pixels of the card faded to ${f.op}`);
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("1280x800 card on: multi part with tiles open, the starter chips stay under the opening text and above the input, live and after a reload", async () => {
    const { ctx, page } = await deskPage("PHYS_MULTI"); try {
      const part = async (k, v, n) => { await skipRetryWait(page); const f = page.locator("#q .part :is(input, textarea)").nth(k); if (!(await f.isVisible())) await page.locator("#q .mparts .part").nth(k).click(); await f.fill(v); await f.press("Enter"); await page.waitForFunction(n => window.__drill?.state?.tries?.length === n, n, { timeout: 8000 }); await cluckOpen(page); await waitCards(page, n); await deskRest(page); };
      const geom = () => page.evaluate(() => { const R = e => e.getBoundingClientRect(), chips = window.__live.all("#cluck .cl-starter").map(R); return { n: chips.length, chipTop: Math.min(...chips.map(r => r.top)), chipBottom: Math.max(...chips.map(r => r.bottom)), card: R(window.__live.all("#cluck #clTabEP .vc-card")[0]).top, input: R(window.__live.one("#cluck .cl-fi .ask")).top }; });
      const check = async when => { const g = await geom(); assert.ok(g.n === 3 && g.chipBottom <= g.input && g.chipBottom <= g.card, `${when}: chips above the first card and the input: ` + JSON.stringify(g)); };
      const reload = async () => { await page.reload(); await page.waitForFunction(() => !document.getElementById("splash") && !!document.querySelector("#q .part input"), null, { timeout: 15000 }); await cluckOpen(page); await deskRest(page); };
      await part(1, "9", 1); await check("1 part live"); await reload(); await check("1 part reload");
      await part(0, "9", 2); await reload(); await check("2 parts reload");
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
  await step("1280x800 card on: a right-answer card stays whole above the fade (videos open/closed, 1366x650, 390x844)", async () => {
    const run = async ({ w, h, phone = false, closeVideos = false }) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, serviceWorkers: "block", reducedMotion: "no-preference" });
      await ctx.addInitScript(liveInit); await ctx.addInitScript(seqInit); await ctx.route(/youtube|ytimg|googlevideo/, r => r.abort());
      const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e)));
      try {
        await page.goto(`${BASE}/?ui=v7#PHYS_MCST`);
        await page.waitForFunction(() => !document.getElementById("splash") && window.__drill?.state?.code === "PHYS_MCST" && !!document.querySelector('#q .opt[data-id="a"]'), null, { timeout: 15000 });
        if (!phone) {
          await page.waitForFunction(() => window.stemCluckOpen?.() && !!document.querySelector("#cluck #clTabEP"), null, { timeout: 8000 });
          await page.waitForFunction(() => !!document.querySelector("#cluck .cl-starter.has-free"), null, { timeout: 8000 });
          await page.waitForSelector("#rot.docked", { state: "attached", timeout: 8000 });
          if (closeVideos) {
            await page.waitForFunction(() => /^Hide /.test(document.querySelector("#rot .rot-link")?.textContent || ""), null, { timeout: 8000 });
            await page.click("#rot .rot-link");
            await page.waitForFunction(() => /^Show /.test(document.querySelector("#rot .rot-link")?.textContent || ""), null, { timeout: 8000 });
          }
        }
        await page.click('#q .opt[data-id="a"]');
        if (await page.locator("#mcGo").isVisible().catch(() => false)) await page.click("#mcGo");
        await page.waitForFunction(() => window.__drill?.state?.tries?.length === 1, null, { timeout: 9000 });
        if (phone) {
          await cluckOpen(page);
          await page.waitForFunction(() => [...document.querySelectorAll("#cluck .wtext")].some(e => !e.closest(".g-copy") && /ball also spins/i.test(e.textContent || "")) && !document.querySelector("#cluck .wrun, #cluck .wcaret"), null, { timeout: 12000 });
          if (await page.locator("#cluck .cl-more").isVisible().catch(() => false)) await page.click("#cluck .cl-more");
          else await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd"); bd.scrollTop = bd.scrollHeight; });
          await page.waitForFunction(() => { const bd = window.__live.one("#cluck .cl-bd"); return bd.scrollTop >= bd.scrollHeight - bd.clientHeight - 1.5; }, null, { timeout: 6000 });
        }
        await page.waitForFunction(() => !!document.querySelector('#cluck #clTabEP .vc-card[data-vc-state="right"]'), null, { timeout: 8000 });
        // hold still for 12 frames: scroll, sizes, card bottom and the fade value (state, not a fixed sleep)
        await page.evaluate(() => new Promise(r => {
          const bd = window.__live.one("#cluck .cl-bd"), card = () => window.__live.all("#cluck #clTabEP .vc-card").at(-1);
          let last = "", n = 0;
          const tick = () => {
            const c = card(), k = `${bd.scrollTop}/${bd.scrollHeight}/${bd.clientHeight}/${c?.getBoundingClientRect().bottom}/${getComputedStyle(bd).getPropertyValue("--fb")}`;
            n = k === last ? n + 1 : 0; last = k;
            n < 12 ? requestAnimationFrame(tick) : r();
          };
          tick();
        }));
        const g = await page.evaluate(() => {
          const bd = window.__live.one("#cluck .cl-bd"), card = window.__live.all("#cluck #clTabEP .vc-card").at(-1);
          const cs = getComputedStyle(bd), b = bd.getBoundingClientRect(), c = card.getBoundingClientRect();
          const fb = parseFloat(cs.getPropertyValue("--fb")), fz = parseFloat(cs.getPropertyValue("--fz"));
          return { room: +(b.bottom - fb - window.__live.one("#cluck .cl-bar").getBoundingClientRect().bottom).toFixed(2), cardH: +c.height.toFixed(2), under: +(c.top - window.__live.one("#cluck .cl-bar").getBoundingClientRect().bottom).toFixed(2), cardBottom: +c.bottom.toFixed(2), fadeStart: +(b.bottom - fb).toFixed(2), fadeEnd: +(b.bottom - fz).toFixed(2), gap: +((b.bottom - fb) - c.bottom).toFixed(2), below: bd.classList.contains("below"), scroll: `${bd.scrollTop.toFixed(1)}/${(bd.scrollHeight - bd.clientHeight).toFixed(1)}` };
        });
        console.log(`     card bottom ${g.cardBottom} vs fade start ${g.fadeStart} (ends ${g.fadeEnd}), card above fade ${g.gap}, below ${g.below}, scroll ${g.scroll}`);
        if (g.room < g.cardH) assert.ok(g.under >= -1 && g.under <= 16, `${w}x${h}: no room for a whole card (${g.room}px), its head stands under the header: ${g.under}px`);   // TQ-A1B0C1
        else assert.ok(g.gap >= -1, `${w}x${h}${phone ? " phone" : ""}${closeVideos ? " videos closed" : ""}: card bottom ${g.cardBottom} must be above the fade start ${g.fadeStart} (gap ${g.gap})`);
        assert.deepEqual(errs, [], "page errors");
      } finally { await ctx.close(); }
    };
    await run({ w: 1280, h: 800 });
    await run({ w: 1280, h: 800, closeVideos: true });
    await run({ w: 1366, h: 650 });
    await run({ w: 390, h: 844, phone: true });
  });
  await step("390 pin sheet: 3 graded tries, half to full: after a scroll to the end the last card is whole above the ask bar and no \"N lines\" button is left", async () => {
    const { ctx, page } = await mkSeqPhone(() => {});
    try {
      await page.goto(`${BASE}/?ui=v7#PHYS_SEQ6`); await page.waitForSelector("#ff input, #ff textarea", { timeout: 10000 });
      for (const [i, v] of ["1", "2", "4"].entries()) await answerSeq(page, v, i + 1);
      await cluckOpen(page);
      const look = () => page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"), card = window.__live.all("#cluck .vc-slot").at(-1).getBoundingClientRect();
        return { state: document.getElementById("cluck").dataset.state, more: bd.classList.contains("below"), gap: Math.round(document.querySelector("#cluck form.ask").getBoundingClientRect().top - card.bottom) }; });
      const rest = (state, more) => page.waitForFunction(([s, more]) => { const c = document.getElementById("cluck"); return c.dataset.state === s && !c.classList.contains("wbusy") && (!more || window.__live.one("#cluck .cl-bd:not(.ag-clone)").classList.contains("below")); }, [state, more], { timeout: 15000 });
      await rest("peek");   // half height: the newest reply stands at the top (TQ-BD99C4), a button only if lines are below (checked at full and here)
      const half = await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"), c = window.__live.all("#cluck .vc-slot").at(-1).getBoundingClientRect(); return { more: bd.classList.contains("below"), hidden: c.bottom > document.querySelector("#cluck form.ask").getBoundingClientRect().top }; });
      console.log("     half", JSON.stringify(half)); assert.ok(!half.more || half.hidden, "half: a button only when something is below: " + JSON.stringify(half));
      await page.locator("#cluck .cl-grab").click(); await rest("full");
      const low = await page.evaluate(() => { const bd = window.__live.one("#cluck .cl-bd:not(.ag-clone)"), c = window.__live.all("#cluck .vc-slot").at(-1).getBoundingClientRect(); return { more: bd.classList.contains("below"), hidden: c.bottom > document.querySelector("#cluck form.ask").getBoundingClientRect().top }; });
      assert.ok(!low.more || low.hidden, "a button shows only when something is below: " + JSON.stringify(low));
      await page.evaluate(() => { window.__live.one("#cluck .cl-bd:not(.ag-clone)").scrollTop = 1e6; });
      await page.waitForFunction(() => !window.__live.one("#cluck .cl-bd:not(.ag-clone)").classList.contains("below"), null, { timeout: 5000 });
      const full = await look(); assert.ok(!full.more && full.gap >= 8, `full height: ${JSON.stringify(full)}`);
      assert.deepEqual(page.errs, [], "page errors");
    } finally { await ctx.close(); }
  });
} finally {
  await browser.close(); srv.kill(); stub.close();
}
if (VC_ONLY && !ran) { failures++; console.log(`FAIL VC_ONLY /${process.env.VC_ONLY}/ matches no step`); }
console.log(`steps run: ${ran}`);
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log("all ok");
