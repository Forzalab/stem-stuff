// MC-FONT-PROBE (Tony Dec 5; LETTER-STEP-1 V2 Dec 6): the MC tile words sit at the question body's type step, the A/B/C letter one Major Third step below them (step -1, 12.8/16 at 390; rem-scaled by ZOOM-C at 1280), and unshrunk tile KaTeX one Major Third step above the words = 1.25x the body em (TQ-83AE6C, Tony Dec 10 11:08 kept the 20px tile math; --mz-shrunk / data-x tiles are skipped).
//   node tools/audits/mc-font-probe.mjs [port]            probe BANK_PSY4 (text MC) + BANK_P4X (physics KaTeX MC) at 390x844 and 1280x800
//   SHOTS=1 node tools/audits/mc-font-probe.mjs [port]    also save ./shots/V0..V4-{psy4,p4x}.png for the four look variants
// Exits 1 when a tile's words font-size / line-height differ from the question body's, a tile letter's size / line-height differs from Major Third step -1 (0.8rem / 1rem), or an unshrunk non-data-x tile's KaTeX size differs from 1.25x the body KaTeX size by > 0.05px.
// BANK_P4X is a local fixture: cp tmp-BANK_P4X.json server/data/banks/BANK_P4X.json before running; never commit it.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serverUp } from "../../tests/lib/boot.mjs";

const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = +(process.argv[2] || 8951), BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.SHOTS === "1", SHOTDIR = join(ROOT, "shots");
const PSY = ["PSY4_AA2", "PSY4_TAA", "PSY4_AA3"], P4X = ["P4X_TBK", "P4X_KXT", "P4X_9SG"];
const LABEL = { PSY4_AA2: "text · beliefs about groups", PSY4_TAA: "text · a neighbor's claim", PSY4_AA3: "text · the empty apartment",
  P4X_TBK: "math · entropy numbers", P4X_KXT: "math · fraction formula", P4X_9SG: "math · train frequency" };

/* the four candidate looks, injected only (nothing here is committed CSS). Every size is an app Major Third step:
   -1 = 12.8/16, 0 = 16/24 (body), 1 = 20/28, 2 = 25/32. */
const V = {
  V1: `/* V1: tile words = body step; letter = the words' step */ html.ui-v7 .choices.bento.flow:not([data-cs="math"]) .opt .txt,
    html.ui-v7 .choices.bento.flow.all .opt .txt, html.ui-v7 .choices.bento.flow[data-cs="math"]:not(.all) .opt .txt { font-size: var(--fs-0); line-height: var(--lh-0); }
    :root { --ans-letter-fs: var(--fs-0); --ans-letter-lh: var(--lh-0); }`,
  V2: `/* V2: tile words = body step; letter = step -1 caps */ html.ui-v7 .choices.bento.flow:not([data-cs="math"]) .opt .txt,
    html.ui-v7 .choices.bento.flow.all .opt .txt, html.ui-v7 .choices.bento.flow[data-cs="math"]:not(.all) .opt .txt { font-size: var(--fs-0); line-height: var(--lh-0); }
    :root { --ans-letter-fs: var(--fs--1); --ans-letter-lh: var(--lh--1); }`,
  V3: `/* V3: keep tile words at step 1; on the phone raise body + ask to step 1 */ @media (max-width: 480px) {
    html.ui-v7 #problem.qc7 > .blocks, html.ui-v7 #problem.qc7 .qtext { font-size: var(--fs-1); line-height: var(--lh-1); }
    html.ui-v7 #problem.qc7 .qtext > .md.qlead, html.ui-v7 #problem.qc7 .qtext > .md.qlead > :is(p, li) { font-size: var(--fs-1); line-height: var(--lh-1); } }`,
  V4: `/* V4 (pick): words = body step; the ASK takes step 1 so the question still leads the answers; letter = body step */ html.ui-v7 .choices.bento.flow:not([data-cs="math"]) .opt .txt,
    html.ui-v7 .choices.bento.flow.all .opt .txt, html.ui-v7 .choices.bento.flow[data-cs="math"]:not(.all) .opt .txt { font-size: var(--fs-0); line-height: var(--lh-0); }
    :root { --ans-letter-fs: var(--fs-0); --ans-letter-lh: var(--lh-0); }
    html.ui-v7 #problem.qc7 .qtext > .md.qlead, html.ui-v7 #problem.qc7 .qtext > .md.qlead > :is(p, li) { font-size: var(--fs-1); line-height: var(--lh-1); }`,
};

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)], { env: { ...process.env, OPENROUTER_API_KEY: "" }, stdio: "ignore" });
await serverUp(BASE);
const browser = await pw.chromium.launch();

async function open(code, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(() => { try {
    localStorage.setItem("stem-ob", "done"); localStorage.setItem("stem-jev", "0"); localStorage.setItem("stem-voice", "off");
    for (const b of ["right", "miss", "three", "redo"]) localStorage.setItem("stem-ob-rw-" + b, "9");
    localStorage.setItem("stem-ui", "v7");
  } catch { /* */ } });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/#${code.slice(0, 4) === "PSY4" ? "BANK_PSY4" : "BANK_P4X"}`);
  await p.waitForFunction(() => /^[A-Z0-9]+_/.test(document.querySelector("#pcode")?.textContent || ""), null, { timeout: 15000 });
  await p.evaluate(c => { location.hash = c; }, code);
  await p.waitForFunction(c => document.querySelector("#pcode")?.textContent === c, code, { timeout: 10000 });
  await p.waitForSelector("#qnav:not([hidden])", { timeout: 10000 });
  await p.waitForSelector("#q .choices .opt .txt", { timeout: 10000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => !!document.querySelector("#q .choices")?.dataset.bento, null, { timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector("#splash"), null, { timeout: 15000 });
  return p;
}

const fmt = s => `${s.size}/${s.lh}/${s.fw}`;
async function measure(p) {
  return p.evaluate(() => {
    const s = el => { if (!el) return null; const c = getComputedStyle(el); return { size: c.fontSize, lh: c.lineHeight, fw: c.fontWeight }; };
    const q = document.querySelector("#problem .qtext");
    const body = q && q.querySelector(":scope > .md:not(.qlead), :scope > p, :scope > li");
    const ask = q && q.querySelector(":scope > .md.qlead, :scope > .qlead");
    const bodyK = q && q.querySelector(".katex");
    const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize);   // ZOOM-C: step -1 = .8rem, its leading = 1rem
    const tiles = [...document.querySelectorAll("#q .choices:not(.all) .opt")].map(o => {
      const t = o.querySelector(".txt"), l = o.querySelector(".badge, .lt"), k = t && t.querySelector(".katex");
      return { l: o.dataset.l || "", words: s(t), letter: s(l), katex: k ? { ...s(k), mz: getComputedStyle(k).getPropertyValue("--mz").trim() || "1", x: !!o.closest(".opt[data-x]") || o.hasAttribute("data-x") } : null };
    });
    return { body: s(body), ask: s(ask), bodyK: s(bodyK), step: { size: .8 * rootFs, lh: rootFs }, tiles };
  });
}

let bad = 0;
const rows = [];
for (const [w, h] of [[390, 844], [1280, 800]]) for (const [bank, codes] of [["PSY4", PSY], ["P4X", P4X]]) {
  console.log(`\n== ${w}x${h} BANK_${bank}`);
  for (const code of codes) {
    const p = await open(code, w, h), m = await measure(p);
    await p.context().close();
    if (!m.body) { rows.push(`${code}: NO QUESTION BODY`); bad++; continue; }
    const tag = `${w} BANK_${bank} ${code} (${LABEL[code]})`;
    console.log(`${code}: body ${fmt(m.body)} | letter step ${m.step.size.toFixed(1)}/${m.step.lh.toFixed(1)} | ask ${m.ask ? fmt(m.ask) : "-"} | bodyKaTeX ${m.bodyK ? m.bodyK.size : "-"}`);
    for (const t of m.tiles) {
      const dFs = t.words && m.body && t.words.size !== m.body.size, dLh = t.words && m.body && t.words.lh !== m.body.lh;
      const dLt = !t.letter || Math.abs(parseFloat(t.letter.size) - m.step.size) > .05, dLtLh = !t.letter || Math.abs(parseFloat(t.letter.lh) - m.step.lh) > .05;
      const dK = t.katex && !t.katex.x && (parseFloat(t.katex.mz) > .999) && m.bodyK && Math.abs(parseFloat(t.katex.size) - 1.25 * parseFloat(m.bodyK.size)) > .05;
      console.log(`  ${t.l}: words ${fmt(t.words)} letter ${t.letter ? fmt(t.letter) : "-"}${t.katex ? ` katex ${t.katex.size}${t.katex.mz !== "1" ? ` (mz ${t.katex.mz})` : ""}` : ""}${dFs ? " <<SIZE" : ""}${dLh ? " <<LH" : ""}${dLt ? " <<LETTER" : ""}${dLtLh ? " <<LETTER-LH" : ""}${dK ? " <<KATEX" : ""}`);
      if (dFs || dLh || dLt || dLtLh || dK) { bad++; rows.push(`${tag} ${t.l}: words ${fmt(t.words)} body ${fmt(m.body)} letter ${t.letter ? t.letter.size : "-"} step ${m.step.size.toFixed(1)} katex ${t.katex ? t.katex.size : "-"}${dFs ? " SIZE" : ""}${dLh ? " LH" : ""}${dLt ? " LETTER" : ""}${dLtLh ? " LETTER-LH" : ""}${dK ? " KATEX" : ""}`); }
    }
  }
}

if (SHOTS) {
  mkdirSync(SHOTDIR, { recursive: true });
  for (const [bank, code] of [["psy4", "PSY4_ADJ"], ["p4x", "P4X_KXT"]]) for (const [name, css] of [["V0", ""], ...Object.entries(V)]) {
    const p = await open(code, 390, 844);
    await p.evaluate(() => { for (const e of document.querySelectorAll("body *")) if (e.children.length === 0 && /Ready when you are/.test(e.textContent)) { let b = e; while (b && getComputedStyle(b).position !== "fixed") b = b.parentElement; if (b) b.style.visibility = "hidden"; } });   // the rewards banner floats over the first tile row
    if (css) { const h = await p.addStyleTag({ content: css }); await h.evaluate(e => document.body.appendChild(e)); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }   // addStyleTag lands at the HEAD start; move it after app.css so equal-specificity overrides win
    const clip = await p.evaluate(() => {
      const a = document.querySelector("#problem").getBoundingClientRect(), b = document.querySelector("#q .choices").getBoundingClientRect();
      return { x: 0, y: Math.max(0, Math.min(a.top, b.top) + scrollY), width: innerWidth, height: Math.ceil(Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top)) };
    });
    await p.screenshot({ path: join(SHOTDIR, `${name}-${bank}.png`), fullPage: true, clip });
    await p.context().close();
  }
  console.log(`\nshots -> ${SHOTDIR}`);
}

await browser.close(); srv.kill();
if (bad) { console.log(`\nMC-FONT: RED — ${bad} tile mismatch(es)`); console.log(rows.join("\n")); process.exit(1); }
console.log("\nMC-FONT: GREEN — every tile word on the question body step, every letter at Major Third step -1, every unshrunk tile KaTeX at 1.25x the body em");
