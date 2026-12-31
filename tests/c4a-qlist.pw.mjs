// c4a-qlist.pw.mjs (C4a ROUND 3 / phone fixes): ui-v7 question list — no search; wide one-row header (#entry upload+code well
//   inside .qlhead before #qGroups, group well equal tabs), panel #0d142a radius 1.5rem full width (no 54rem cap), 3 columns wide,
//   free viewport height (30 rows = 10x3, no scroll at 1280x800 for N=142), group fit k*(widest+1rem)+(k-1)*.25rem <= well-.5rem
//   (142=5x30, 300=6x50, 500=5x100, 1000=5x200 at 1280; N<=30 none), ArrowLeft/ArrowRight tabs + only open tab tabindex 0,
//   .on/.here/.cur + aria-selected, click switches stays open, open follows current group, Next switches group,
//   rows: 3-col grid --qn-w tight measured rem column (gap row-left to widest number <= 1rem), min-height 3rem, radius 1rem, padding .75/.75/.75/.5rem, column-gap .75rem,
//   number 750 1.25rem/1.5rem right, current fill --action-fill (ICE) title 650 number 1.56rem grows .4375rem left (right edge fixed), 0px title move when current
//   changes within a group, no borders/inset hairlines in panel/code box/rows, ink #f3f7fc/#8492b6, "1 left" only miss+one try left,
//   twin tree: letters weight 500, chevron at right end after marks (qrow: anchor then chev; qkn: kind label then chev), a/b right edge
//   on root number, leaf title on root title line;
//   phone 390: no groups, all rows visible, one card panel: #entry header at top (--card, radius 1.5rem 1.5rem 0 0, padding
//   .75rem .75rem .5rem 0, gap 0, upload 2.75rem static beside 3rem code well #02040d radius 1rem; icon .75rem each side), #qlist hangs off entry's bottom
//   (same width/x, radius 0 0 1.5rem 1.5rem, border 0, bg #0d142a), #dock transparent/no shadow; dynamic bottom fade (.fade-b on
//   #qlist only while rows are hidden below: top/mid yes, end/fits/kbup/close/wide no); rows show the FULL title (nav.js fullTitle,
//   no 60-char clip/…), phone wraps never cut, wide same DOM text + CSS nowrap ellipsis; flag off builds none of it.
//   Shots by mouse click (no focus ring): 4 phone 390x844 r3 shots.
// Starts its own serve.py with a throwaway banks/ folder and tries.json:
//   node tests/c4a-qlist.pw.mjs [port] [shotDir]
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./pw-browser.mjs";
import { serverUp } from "./lib/boot.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +(process.argv[2] || 8839), BASE = `http://localhost:${PORT}`;
const SHOTS = process.argv[3] || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TMP = mkdtempSync(join(tmpdir(), "c4aqlist-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);

const LONG = "A very long question title about simplifying rational expressions with common denominators and factoring quadratics completely";
const item = (code, i, title) => ({ code, type: "num", answer: "2", title: title || `Practice question ${i + 1} about algebra`, body: [{ type: "text", md: `${i + 1}: 1 + 1` }] });
const bank = (n, pre, titleOf = () => null) => ({ v: 20261022, problems: Array.from({ length: n }, (_, i) => item(`CALC1_${pre}${String(i + 1).padStart(pre === "G" ? 4 : 3, "0")}`, i, titleOf(i))) });
const codesOf = (n, pre) => bank(n, pre).problems.map(p => p.code);
const CODES142 = codesOf(142, "H");
const BANKS_CFG = [
  { bank: "BANK_C47", pre: "Q", n: 7 },
  { bank: "BANK_C430", pre: "B", n: 30 },
  { bank: "BANK_C431", pre: "D", n: 31 },
  { bank: "BANK_C4142", pre: "H", n: 142 },
  { bank: "BANK_C4300", pre: "M", n: 300 },
  { bank: "BANK_C4500", pre: "N", n: 500 },
  { bank: "BANK_C4K", pre: "G", n: 1000 },
];
writeFileSync(join(BANKS, "BANK_C4A.json"), JSON.stringify(bank(40, "A", i => i === 0 ? LONG : null)));
writeFileSync(join(BANKS, "BANK_C43.json"), JSON.stringify(bank(3, "S")));
writeFileSync(join(BANKS, "BANK_C47.json"), JSON.stringify(bank(7, "Q")));
writeFileSync(join(BANKS, "BANK_C430.json"), JSON.stringify(bank(30, "B")));
writeFileSync(join(BANKS, "BANK_C431.json"), JSON.stringify(bank(31, "D")));
writeFileSync(join(BANKS, "BANK_C4142.json"), JSON.stringify(bank(142, "H")));
writeFileSync(join(BANKS, "BANK_C4300.json"), JSON.stringify(bank(300, "M")));
writeFileSync(join(BANKS, "BANK_C4500.json"), JSON.stringify(bank(500, "N")));
writeFileSync(join(BANKS, "BANK_C4K.json"), JSON.stringify(bank(1000, "G")));
const twin = (code, extra = {}) => ({ code, type: "num", answer: "2", title: "Twin title " + code, body: [{ type: "text", md: "1 + 1" }], ...extra });
writeFileSync(join(BANKS, "BANK_C4T.json"), JSON.stringify({ v: 20261022, problems: [
  twin("CALC1_T01"), twin("CALC1_T01A", { twin: "a", parent_template: "CALC1_T01", twin_topic: "Variants" }),
  twin("CALC1_T01B", { twin: "b", parent_template: "CALC1_T01", twin_topic: "Signs" }), twin("CALC1_T02")] }));
const multiProblem = (code, title) => ({ code, type: "multi", title, body: [{ type: "text", md: "Answer both parts." }],
  parts: [{ type: "num", answer: "2" }, { type: "num", answer: "2" }] });
writeFileSync(join(BANKS, "BANK_C4U.json"), JSON.stringify({ v: 20261022, problems: [
  multiProblem("CALC1_U001", "Multi one miss"), multiProblem("CALC1_U002", "Multi two wrong open"),
  multiProblem("CALC1_U003", "Multi out units"), multiProblem("CALC1_U004", "Multi out bare"),
  multiProblem("CALC1_U005", "Multi none wrong"),
] }));

const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)],
  { env: { ...process.env, STEM_BANKS: BANKS, STEM_FRONT: "BANK_C47", STEM_FRONT_TITLE: "Exam C47", STEM_TODAY: process.env.STEM_TODAY || "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
await serverUp(BASE);

const { qNew, qShow, qPick } = await import("../client/pure_logic_modules/shuffle.mjs");
const nextOf = s => { const st = qNew(s); qShow(st, CODES142[0]); return qPick(st, CODES142).code; };
const SALT = Array.from({ length: 5000 }, (_, i) => "c4a" + i).find(s => { const i = CODES142.indexOf(nextOf(s)); return i >= 30 && i < 60; });
assert.ok(SALT, "no queue salt sends H001 next into group 1");

const opened = (page, code, timeout = 8000) => page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), code, { timeout });
const anyOpened = (page, re, timeout = 8000) => page.waitForFunction(src => new RegExp(src).test(document.querySelector("#pcode")?.textContent || "") && !document.querySelector("#freeze").hidden
  && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), re.source, { timeout });
const listOpen = page => page.waitForFunction(() => !document.querySelector("#qlist").hidden && document.documentElement.classList.contains("ql-open"), null, { timeout: 5000 });
const raf = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function openList(page) {
  if (await page.$eval("#qlist", p => p.hidden)) await page.evaluate(() => document.querySelector("#qlistBtn").click());
  await listOpen(page); await raf(page);
}
async function closeList(page) {
  if (!(await page.$eval("#qlist", p => p.hidden))) await page.evaluate(() => document.querySelector("#qlistBtn").click());
  await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 5000 });
}
async function gotoBank(page, bank, pre, n, timeout = 15000) {
  await page.evaluate(b => { location.hash = "#" + b; }, bank);
  await page.waitForFunction(([b, p, cnt]) => window.stemBank?.code === b && (document.querySelector("#pcode")?.textContent || "").startsWith(p)
    && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0")
    && document.querySelectorAll("#qlist ol > li").length === cnt, [bank, pre, n], { timeout });
  await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
  await raf(page);
}
/* gen 99: server /state answers an untried code with gen+1 (a newer gen = a hand reset); a cached record with gen 0 would be
   dropped by app.js syncServer when its question is loaded as the current one, so seed a gen above the server's. */
const rec = (x, done) => ({ v: 2, units: [{ x, done, hint: null, gen: 99 }], x, done, tries: [], hints: [] });
const DONE_RECS = {
  "s:CALC1_A002": rec(1, "open"),       // one miss, one try left -> "1 left", open/bright
  "s:CALC1_A003": rec(0, "correct"),    // done, tick, dim, no line-through
  "s:CALC1_A004": rec(2, "out"),        // out of tries, 2 X, dim, no line-through
  "s:CALC1_A006": rec(1, "correct"),    // correct with a miss: no "1 left"
};
const multiRec = (units, done) => {
  const x = units.reduce((a, u) => a + u.x, 0);
  return { v: 2, units, x, done, tries: [], hints: [] };
};
const MULTI_RECS = {
  "s:CALC1_U001": multiRec([{ x: 1, done: "open", hint: null, gen: 99 }, { x: 0, done: "open", hint: null, gen: 99 }], "open"),
  "s:CALC1_U002": { x: 2, done: "open" },                        // bare server mark: no units/tries
  "s:CALC1_U003": multiRec([{ x: 2, done: "out", hint: null, gen: 99 }, { x: 2, done: "out", hint: null, gen: 99 }], "out"),
  "s:CALC1_U004": { x: 4, done: "out" },                         // bare server mark, really out
  "s:CALC1_U005": multiRec([{ x: 0, done: "open", hint: null, gen: 99 }, { x: 0, done: "open", hint: null, gen: 99 }], "open"),
};
async function seedDone(page, recs) {
  await page.evaluate(recs => new Promise((res, rej) => {
    const o = indexedDB.open("stem-stuff", 2);
    o.onupgradeneeded = () => { for (const n of ["bank", "done"]) if (!o.result.objectStoreNames.contains(n)) o.result.createObjectStore(n); };
    o.onerror = () => rej(o.error);
    o.onsuccess = () => {
      const db = o.result, tx = db.transaction("done", "readwrite"), st = tx.objectStore("done");
      for (const [k, v] of Object.entries(recs)) st.put(v, k);
      tx.oncomplete = () => { db.close(); res(); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error || new Error("idb abort")); };
    };
  }), recs);
}

/* one round trip: every list metric the steps assert on */
const inspect = page => page.evaluate(() => {
  const q = s => document.querySelector(s), cs = e => getComputedStyle(e);
  const R = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), t: +b.top.toFixed(2), b: +b.bottom.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; };
  const bw = e => e ? [cs(e).borderTopWidth, cs(e).borderRightWidth, cs(e).borderBottomWidth, cs(e).borderLeftWidth] : null;
  const base = e => { if (!e) return null; const s = document.createElement("span"); s.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline;pointer-events:none"; e.insertBefore(s, e.firstChild); const y = s.getBoundingClientRect().top; s.remove(); return +y.toFixed(2); };
  const ql = q("#qlist"), ol = ql.querySelector("ol"), qlhead = ql.querySelector(".qlhead"), qg = q("#qGroups") || q(".qgs");
  const entry = q("#entry"), upload = q("#upload"), codeBox = q("#entry .code-box") || q(".code-box");
  const upIco = upload?.querySelector(".ico"), codeInput = codeBox?.querySelector("input"), paste = q("#codePaste"), pasteIco = paste?.querySelector(".ico");
  const lis = [...ol.children], doBase = lis.length <= 60;
  const visLis = lis.filter(li => !li.hidden && cs(li).display !== "none");
  const rows = [...ol.querySelectorAll("a")].map(a => {
    const li = a.closest("ol > li"), qt = a.querySelector(".qt"), qn = a.querySelector(".qn"), qa = a.querySelector(".qa"), mk = a.querySelector(".mk"), mkLeft = a.querySelector(".mk-left"), qnEl = qn || qa;
    const csa = cs(a), csq = qnEl ? cs(qnEl) : null, cst = qt ? cs(qt) : null;
    return { href: a.getAttribute("href"), cur: a.hasAttribute("aria-current"), gone: a.classList.contains("gone"),
      vis: !a.closest("li[hidden], ul[hidden]") && a.getBoundingClientRect().height > 0,
      rect: R(a), liRect: li ? R(li) : null, liLeft: li ? R(li).l : null,
      border: bw(a), shadow: csa.boxShadow, bg: csa.backgroundColor, display: csa.display, cols: csa.gridTemplateColumns, colGap: csa.columnGap, align: csa.alignItems, pad: csa.padding, radius: csa.borderTopLeftRadius, minH: csa.minHeight, pos: csa.position,
      qn: qnEl ? { text: qnEl.textContent, l: R(qnEl).l, r: R(qnEl).r, w: R(qnEl).w, h: R(qnEl).h, color: csq.color, align: csq.textAlign, weight: csq.fontWeight, fs: csq.fontSize, lh: csq.lineHeight, mt: csq.marginTop, mb: csq.marginBottom, fvn: csq.fontVariantNumeric, base: doBase ? base(qnEl) : null, alignSelf: csq.alignSelf, transform: csq.transform, rg: (() => { const g = document.createRange(); g.selectNodeContents(qnEl); const b = g.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), w: +b.width.toFixed(2) }; })() } : null,
      qt: qt ? { text: qt.textContent, l: R(qt).l, r: R(qt).r, w: R(qt).w, h: R(qt).h, color: cst.color, weight: cst.fontWeight, deco: cst.textDecorationLine, ws: cst.whiteSpace, ov: cst.overflow, to: cst.textOverflow, sw: qt.scrollWidth, cw: qt.clientWidth, lh: parseFloat(cst.lineHeight), base: doBase ? base(qt) : null } : null,
      titleAttr: a.getAttribute("title"), label: a.getAttribute("aria-label"),
      mk: mk ? { r: R(mk).r, l: R(mk).l, rect: R(mk), text: mk.textContent } : null,
      mkLeft: mkLeft ? { text: mkLeft.textContent, color: cs(mkLeft).color, inMk: !!a.querySelector(".mk .mk-left"), rect: R(mkLeft) } : null,
      mkOp: mk ? cs(mk).opacity : null, mkLeftFont: mkLeft ? [cs(mkLeft).fontWeight, cs(mkLeft).fontSize] : null,
      mkLines: mk ? [...mk.querySelectorAll(".mk-x, .mk-ok")].map(i => { const p = i.querySelector("path"); return p ? cs(p).strokeWidth + " " + p.getAttribute("d") : "sprite"; }) : [],
      ok: a.querySelector(".mk-ok") ? cs(a.querySelector(".mk-ok")).color : null,
      x: a.querySelector(".mk-x") ? cs(a.querySelector(".mk-x")).color : null,
      nX: a.querySelectorAll(".mk-x").length, nOk: a.querySelectorAll(".mk-ok").length };
  });
  const tabs = qg ? [...qg.querySelectorAll(".qgrp")].map(b => {
    const rg = document.createRange(); rg.selectNodeContents(b);
    const rgr = rg.getBoundingClientRect(), c = cs(b);
    return { text: b.textContent, on: b.classList.contains("on"), here: b.classList.contains("here"), cur: b.classList.contains("cur"), sel: b.getAttribute("aria-selected"), tabIndex: b.tabIndex,
      styleW: b.style.width, styleAttr: b.getAttribute("style") || "",
      rect: R(b), textRect: { l: +rgr.left.toFixed(2), r: +rgr.right.toFixed(2), w: +rgr.width.toFixed(2), t: +rgr.top.toFixed(2), b: +rgr.bottom.toFixed(2), h: +rgr.height.toFixed(2) }, textW: +rgr.width.toFixed(2),
      color: c.color, bg: c.backgroundColor, ws: c.whiteSpace, fontW: c.fontWeight, fs: c.fontSize, fvn: c.fontVariantNumeric, lh: parseFloat(c.lineHeight), fg: c.flexGrow, fb: c.flexBasis, minW: c.minWidth, h: c.height, radius: c.borderTopLeftRadius, pad: c.padding, padL: parseFloat(c.paddingLeft), padR: parseFloat(c.paddingRight), border: bw(b), sw: b.scrollWidth, cw: b.clientWidth, ov: c.overflow };
  }) : [];
  const rootCs = cs(document.documentElement);
  const probeCol = (v) => { const d = document.createElement("span"); d.style.color = v; document.body.appendChild(d); const c = cs(d).color; d.remove(); return c; };
  const cur = ol.querySelector("a[aria-current]");
  const qhCs = qlhead ? cs(qlhead) : null, qlCs = cs(ql), qgCs = qg ? cs(qg) : null, cbCs = codeBox ? cs(codeBox) : null, upCs = upload ? cs(upload) : null, olCs = cs(ol);
  const entryCs = entry ? cs(entry) : null, dockEl = q("#dock"), dockCs = dockEl ? cs(dockEl) : null;
  const radii = c => [c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomRightRadius, c.borderBottomLeftRadius];
  const pads = c => [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft];
  return {
    open: !ql.hidden, qlOpen: document.documentElement.classList.contains("ql-open"), dockBottom: document.documentElement.classList.contains("dock-bottom"),
    kbup: document.documentElement.classList.contains("kbup"),
    rootFs: parseFloat(rootCs.fontSize), tokCorrect: probeCol("var(--correct)"), tokWrong: probeCol("var(--wrong)"),
    hasSearch: !!q("#qSearch") || !!q(".qsearch"),
    ql: R(ql), qlBg: qlCs.backgroundColor, qlRadius: qlCs.borderTopLeftRadius, qlRadii: radii(qlCs), qlBorder: bw(ql), qlShadow: qlCs.boxShadow, qlMaxW: qlCs.maxWidth, qlMaxH: qlCs.maxHeight, qlPad: qlCs.padding,
    qlOverflowY: qlCs.overflowY, qlScroll: [ql.scrollHeight, ql.clientHeight], qlScrollTop: ql.scrollTop,
    qlMask: qlCs.maskImage, qlWebkitMask: qlCs.webkitMaskImage, olMask: olCs.maskImage, olWebkitMask: olCs.webkitMaskImage,
    fadeB: ql.classList.contains("fade-b"), qlClass: ql.className,
    scrim: getComputedStyle(document.querySelector(".ql-dim")).backgroundColor,
    barTiles: [...document.querySelectorAll("#qnav > *")].filter(e => e.getClientRects().length && getComputedStyle(e).opacity !== "0").map(e => e.id || e.className),
    pbTiles: [...document.querySelectorAll("#qnav .pb-list, #qnav .pb, #qnav .pb-nav")].filter(e => !e.hidden && e.getClientRects().length).map(e => R(e)),
    dock: R(dockEl), dockBg: dockCs ? dockCs.backgroundColor : null, dockShadow: dockCs ? dockCs.boxShadow : null,
    qlhead: R(qlhead), qheadCls: qlhead?.className || "", qheadDisplay: qlhead ? qhCs.display : null, qheadBorder: bw(qlhead), qheadShadow: qlhead ? qhCs.boxShadow : null,
    qheadGap: qlhead ? qhCs.columnGap : null, qheadPad: qlhead ? [qhCs.paddingTop, qhCs.paddingRight, qhCs.paddingBottom, qhCs.paddingLeft] : null, qheadAlign: qlhead ? qhCs.alignItems : null, qheadWrap: qlhead ? qhCs.flexWrap : null,
    qheadScroll: qlhead ? [qlhead.scrollWidth, qlhead.clientWidth] : null, qheadOffset: qlhead ? qlhead.offsetTop : null, olOffset: ol.offsetTop, qheadBeforeOl: qlhead ? !!(qlhead.compareDocumentPosition(ol) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
    qlFirstCls: ql.firstElementChild?.className || "",
    entryInQhead: !!entry?.closest(".qlhead"), entryParentId: entry?.parentElement?.id || "", entryParentCls: entry?.parentElement?.className || "", entryNextId: entry?.nextElementSibling?.id || "", entryNextCls: entry?.nextElementSibling?.className || "",
    entryBeforeGroups: !!(entry && qg && (entry.compareDocumentPosition(qg) & Node.DOCUMENT_POSITION_FOLLOWING) && entry.nextElementSibling === qg),
    entryRect: R(entry), entryDisplay: entry ? entryCs.display : null, entryGap: entry ? entryCs.columnGap : null, entryPad: entry ? pads(entryCs) : null, entryPadStr: entry ? entryCs.padding : null,
    entryBg: entry ? entryCs.backgroundColor : null, entryRadii: entry ? radii(entryCs) : null,
    upload: R(upload), uploadBg: upCs ? upCs.backgroundColor : null, uploadBorder: bw(upload), uploadPos: upCs ? upCs.position : null,
    uploadIco: upIco ? { ...R(upIco), color: cs(upIco).color } : null,
    codeTextColor: codeInput ? cs(codeInput).color : null, codePhColor: codeInput ? getComputedStyle(codeInput, "::placeholder").color : null,
    pasteColor: paste ? cs(paste).color : null, pasteIco: pasteIco ? { ...R(pasteIco), color: cs(pasteIco).color } : null,
    uploadDirectEntry: !!upload && !!entry && upload.parentElement === entry, uploadInCodeBox: !!upload?.closest(".code-box"),
    codeBox: R(codeBox), codeBoxBg: cbCs?.backgroundColor, codeBoxRadius: cbCs?.borderTopLeftRadius, codeBoxBorder: bw(codeBox), codeBoxShadow: cbCs?.boxShadow, codeBoxCorner: cbCs?.cornerShape, codeBoxPadLeft: cbCs ? cbCs.paddingLeft : null,
    qg: R(qg), qgHidden: qg ? qg.hidden : null, qgDisplay: qg ? qgCs.display : null, qgBg: qgCs?.backgroundColor, qgRadius: qgCs?.borderTopLeftRadius, qgPad: qgCs ? [qgCs.paddingTop, qgCs.paddingRight, qgCs.paddingBottom, qgCs.paddingLeft] : null, qgGap: qgCs ? qgCs.columnGap : null, qgBorder: bw(qg), qgScroll: qg ? [qg.scrollWidth, qg.clientWidth] : null, qgFlex: qgCs ? [qgCs.flexGrow, qgCs.flexShrink, qgCs.flexBasis] : null, qgMinW: qgCs?.minWidth, qgH: qgCs?.height,
    tabs, nTabs: tabs.length,
    olRect: R(ol), olStyleQnw: ol.style.getPropertyValue("--qn-w"), olCols: olCs.gridTemplateColumns, olColGap: olCs.columnGap, olRowGap: olCs.rowGap, olPad: olCs.padding, olDisplay: olCs.display,
    nLi: lis.length, nVisLi: visLis.length, rows,
    cur: cur ? { href: cur.getAttribute("href"), bg: cs(cur).backgroundColor, shadow: cs(cur).boxShadow, rect: R(cur) } : null,
    posNonStatic: [...ol.querySelectorAll("*")].filter(e => cs(e).position !== "static").map(e => e.tagName + "." + (e.className.baseVal ?? e.className)),
    nestedScroll: [...ql.querySelectorAll(".qlhead, #qGroups, .qgs, ol, ol li, ol ul, ol ul li")].filter(e => { const c = cs(e); return /auto|scroll/.test(c.overflowY) || /auto|scroll/.test(c.overflowX); }).map(e => e.tagName + "." + (e.className.baseVal ?? e.className)),
    nestedTall: [...ql.querySelectorAll(".qlhead, #qGroups, .qgs, ol, ol li, ol ul, ol ul li")].filter(e => e.scrollHeight > e.clientHeight + 1).map(e => e.tagName + "." + (e.className.baseVal ?? e.className) + " " + e.scrollHeight + ">" + e.clientHeight),
    active: document.activeElement ? { tag: document.activeElement.tagName, cls: document.activeElement.className?.baseVal ?? document.activeElement.className, href: document.activeElement.getAttribute?.("href"), fv: document.activeElement.matches?.(":focus-visible"), outline: cs(document.activeElement).outlineStyle + " " + cs(document.activeElement).outlineWidth + " " + cs(document.activeElement).outlineColor } : null,
    docOverflow: document.documentElement.scrollWidth > innerWidth + 1, docSW: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight,
  };
});

/* expected group size by SPEC2: k*(widest label + 1rem) + (k-1)*.25rem <= well width - .5rem */
const expectedSize = (page, n) => page.evaluate(n => {
  const q = s => document.querySelector(s), cs = e => getComputedStyle(e);
  const rootFs = parseFloat(cs(document.documentElement).fontSize);
  const qlhead = q("#qlist .qlhead"), qg = q("#qGroups") || q(".qgs"), entry = q("#entry");
  if (n <= 30 || !qlhead) return 0;
  const hcs = cs(qlhead), hr = qlhead.getBoundingClientRect();
  const inner = hr.width - parseFloat(hcs.paddingLeft) - parseFloat(hcs.paddingRight) - parseFloat(hcs.borderLeftWidth) - parseFloat(hcs.borderRightWidth);
  const ew = entry && entry.parentElement === qlhead ? entry.getBoundingClientRect().width : 0;
  const gapH = hcs.columnGap && hcs.columnGap !== "normal" ? parseFloat(hcs.columnGap) : 0;
  const well = inner - ew - gapH;
  const tab = qg && qg.querySelector(".qgrp");
  let c;
  if (tab) c = cs(tab);
  else { const b = document.createElement("button"); b.className = "qgrp"; b.textContent = "1"; b.style.cssText = "position:absolute;visibility:hidden;left:-9999px;top:0"; qlhead.appendChild(b); c = cs(b); b.remove(); }
  const probe = document.createElement("span");
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0;pointer-events:none;";
  probe.style.fontFamily = c.fontFamily; probe.style.fontSize = c.fontSize; probe.style.fontWeight = c.fontWeight; probe.style.fontStyle = c.fontStyle;
  probe.style.letterSpacing = c.letterSpacing; probe.style.wordSpacing = c.wordSpacing; probe.style.fontVariantNumeric = c.fontVariantNumeric;
  document.body.appendChild(probe);
  let out = 0;
  for (const size of [30, 50, 100, 150, 200, 250, 500]) {
    const gc = Math.ceil(n / size); let maxW = 0;
    for (let g = 0; g < gc; g++) { const s = g * size + 1, e = Math.min(n, s + size - 1); probe.textContent = s === e ? String(s) : `${s}\u2013${e}`; maxW = Math.max(maxW, probe.getBoundingClientRect().width); }
    if (gc * (maxW + rootFs) + (gc - 1) * 0.25 * rootFs <= well - 0.5 * rootFs + 0.01) { out = size; break; }
  }
  probe.remove();
  return out;
}, n);

const r3 = s => String(s).replace(/-?\d+\.\d{4,}/g, n => (+n).toFixed(3));   // computed oklab(): 3 decimals (under 1 of 255), the last digits differ between machines
const BRIGHT = "rgb(243, 247, 252)", DIM = "rgb(132, 146, 182)", FILL = "oklab(0.344 -0.003 -0.049)", FOCUS = "rgb(185, 211, 251)";
const px = v => parseFloat(v);
const near = (v, remVal, fs, tol = 0.15) => Math.abs(px(v) - remVal * fs) <= tol;
const PANEL = "rgb(13, 20, 42)", WELL = "rgb(2, 4, 13)", TABON = "rgb(40, 50, 79)";
const qnRem = n => n <= 99 ? "2.25rem" : n <= 999 ? "3.25rem" : "4.25rem";
const qnColW = (s, r) => parseFloat(s.olStyleQnw) * s.rootFs + (r.cur ? 0.4375 * s.rootFs : 0);
const rowOf = (s, href) => s.rows.find(r => r.href === "#" + href);
const labelsFor = (n, size) => { const out = []; for (let s = 1; s <= n; s += size) { const e = Math.min(n, s + size - 1); out.push(s === e ? String(s) : `${s}\u2013${e}`); } return out; };
function colBuckets(rows) {
  const m = new Map();
  for (const r of rows) { const k = Math.round(r.liLeft / 4); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m.values()];
}
function assertAligned(rows, label) {
  for (const rs of colBuckets(rows)) {
    const qr = rs.map(r => r.qn.r), ql = rs.map(r => r.qt.l);
    assert.ok(Math.max(...qr) - Math.min(...qr) <= 0.55, `${label}: number right edges spread ${(Math.max(...qr) - Math.min(...qr)).toFixed(2)}px > 0.5: ${JSON.stringify(rs.slice(0, 6).map(r => [r.qn.text, r.qn.r]))}`);
    assert.ok(Math.max(...ql) - Math.min(...ql) <= 0.55, `${label}: title left edges spread ${(Math.max(...ql) - Math.min(...ql)).toFixed(2)}px > 0.5: ${JSON.stringify(rs.slice(0, 6).map(r => [r.qn.text, r.qt.l]))}`);
  }
}
function assertTightNumbers(s, label) {
  const vis = s.rows.filter(r => r.vis);
  const widest = vis.reduce((a, b) => b.qn.rg.w > a.qn.rg.w ? b : a);
  const gap = widest.qn.rg.l - widest.rect.l;
  assert.ok(gap <= s.rootFs + 0.01, `${label}: gap row-left to widest number (${widest.qn.text}) ${gap.toFixed(2)}px > 1rem (${s.rootFs}px)`);
  assert.ok(/rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) * s.rootFs >= widest.qn.rg.w - 0.6, `${label}: --qn-w ${s.olStyleQnw} narrower than widest number ${widest.qn.rg.w}px`);
  for (const rs of colBuckets(vis)) {
    assert.ok(Math.max(...rs.map(r => r.qn.rg.r)) - Math.min(...rs.map(r => r.qn.rg.r)) <= 0.5, `${label}: number text right edges do not align`);
  }
}
function assertListOnTiles(s, label) {
  const tl = Math.min(...s.pbTiles.map(t => t.l)), tr = Math.max(...s.pbTiles.map(t => t.r));
  assert.ok(s.pbTiles.length > 0 && Math.abs(s.ql.l - tl) <= 0.5 && Math.abs(s.ql.r - tr) <= 0.5, `${label}: open list [${s.ql.l}, ${s.ql.r}] != top bar tile outer edges [${tl}, ${tr}]`);
}
function assertNoSearch(s, label) {
  assert.equal(s.hasSearch, false, `${label}: a search field (#qSearch/.qsearch) is still in the DOM`);
}
function assertBorders(s, label) {
  assert.ok(s.qlBorder.every(w => w === "0px"), `${label}: #qlist has a border ${JSON.stringify(s.qlBorder)}`);
  assert.ok(!/inset/.test(s.qlShadow), `${label}: #qlist has an inset shadow ${s.qlShadow}`);
  assert.ok(s.codeBoxBorder.every(w => w === "0px"), `${label}: code box has a border ${JSON.stringify(s.codeBoxBorder)}`);
  assert.ok(!/inset/.test(s.codeBoxShadow || "none"), `${label}: code box has an inset shadow ${s.codeBoxShadow}`);
  assert.equal(s.qlBg, PANEL, `${label}: panel bg ${s.qlBg} != ${PANEL}`);
  assert.ok(near(s.qlRadius, 1.5, s.rootFs), `${label}: panel radius ${s.qlRadius} != 1.5rem (${1.5 * s.rootFs}px)`);
  assert.equal(s.codeBoxBg, WELL, `${label}: code box bg ${s.codeBoxBg} != ${WELL}`);
  assert.ok(near(s.codeBoxRadius, 1, s.rootFs), `${label}: code box radius ${s.codeBoxRadius} != 1rem (${s.rootFs}px)`);
  for (const r of s.rows.filter(r => r.vis)) {
    assert.ok(r.border.every(w => w === "0px"), `${label}: row ${r.href} has a border ${JSON.stringify(r.border)}`);
  }
}
function assertFade(s, label, want) {
  const [sh, ch] = s.qlScroll;
  const more = sh > ch + 1 && s.qlScrollTop + ch < sh - 1;
  assert.equal(more, want, `${label}: fixture expected more=${want}, got ${more} (scroll ${s.qlScroll}, top ${s.qlScrollTop})`);
  assert.equal(s.fadeB, more, `${label}: #qlist .fade-b ${s.fadeB} != more ${more}`);
  const masks = [s.qlMask, s.qlWebkitMask].join(" ");
  if (more) {
    assert.ok(/gradient/.test(masks), `${label}: .fade-b has no mask-image gradient: ${masks}`);
  } else {
    assert.ok(!/gradient/.test(masks), `${label}: no .fade-b but mask-image still set: ${masks}`);
    assert.equal(s.qlMask, "none", `${label}: mask-image ${s.qlMask} != none without .fade-b`);
    assert.equal(s.qlWebkitMask, "none", `${label}: -webkit-mask-image ${s.qlWebkitMask} != none without .fade-b`);
  }
}
function assertEntryLook(s, label) {
  const fs = s.rootFs;
  assert.ok(s.uploadIco && near(s.uploadIco.w, 1.25, fs) && near(s.uploadIco.h, 1.25, fs), `${label}: upload icon ${JSON.stringify(s.uploadIco)} != 1.25rem`);
  assert.equal(s.uploadIco?.color, DIM, `${label}: upload icon colour ${s.uploadIco?.color} != dim ${DIM}`);
  assert.equal(s.codePhColor, DIM, `${label}: code placeholder colour ${s.codePhColor} != dim ${DIM}`);
  assert.equal(s.codeTextColor, BRIGHT, `${label}: code value colour ${s.codeTextColor} != bright ${BRIGHT}`);
  assert.equal(s.pasteColor, DIM, `${label}: paste icon colour ${s.pasteColor} != dim ${DIM}`);
  assert.ok(s.pasteIco && near(s.pasteIco.w, 1.25, fs) && near(s.pasteIco.h, 1.25, fs), `${label}: paste icon ${JSON.stringify(s.pasteIco)} != 1.25rem`);
}
function assertPhonePanel(s, label) {
  assert.equal(s.dockBottom, true, `${label}: not phone dock layout`);
  const fs = s.rootFs;
  /* entry = card header at the top of the panel */
  assert.equal(s.entryBg, PANEL, `${label}: #entry bg ${s.entryBg} != ${PANEL}`);
  assert.ok(near(s.entryRadii[0], 1.5, fs) && near(s.entryRadii[1], 1.5, fs), `${label}: #entry top radius ${JSON.stringify(s.entryRadii)} != 1.5rem (${1.5 * fs}px)`);
  assert.equal(px(s.entryRadii[2]), 0, `${label}: #entry bottom-right radius ${s.entryRadii[2]} != 0`);
  assert.equal(px(s.entryRadii[3]), 0, `${label}: #entry bottom-left radius ${s.entryRadii[3]} != 0`);
  assert.ok([0.75, 0.75, 0.5, 0].every((v, i) => near(s.entryPad[i], v, fs)), `${label}: #entry padding ${JSON.stringify(s.entryPad)} != .75rem .75rem .5rem 0`);
  assert.ok(near(s.entryGap, 0, fs), `${label}: #entry gap ${s.entryGap} != 0 (${s.entryGap})`);
  assert.equal(s.entryDisplay, "flex", `${label}: #entry display ${s.entryDisplay} != flex`);
  /* panel hangs off entry's bottom edge, same width/x, no seam/overlap */
  assert.ok(Math.abs(s.entryRect.w - s.ql.w) <= 0.5, `${label}: entry width ${s.entryRect.w} != qlist width ${s.ql.w}`);
  assert.ok(Math.abs(s.entryRect.l - s.ql.l) <= 0.5, `${label}: entry x ${s.entryRect.l} != qlist x ${s.ql.l}`);
  assertListOnTiles(s, label);
  assert.ok(Math.abs(s.ql.t - s.entryRect.b) <= 0.5, `${label}: qlist top ${s.ql.t} != entry bottom ${s.entryRect.b}`);
  assert.equal(s.qlBg, PANEL, `${label}: #qlist bg ${s.qlBg} != ${PANEL}`);
  assert.equal(px(s.qlRadii[0]), 0, `${label}: #qlist top-left radius ${s.qlRadii[0]} != 0`);
  assert.equal(px(s.qlRadii[1]), 0, `${label}: #qlist top-right radius ${s.qlRadii[1]} != 0`);
  assert.ok(near(s.qlRadii[2], 1.5, fs) && near(s.qlRadii[3], 1.5, fs), `${label}: #qlist bottom radius ${JSON.stringify(s.qlRadii)} != 1.5rem (${1.5 * fs}px)`);
  assert.ok(s.qlBorder.every(w => w === "0px"), `${label}: #qlist has a border ${JSON.stringify(s.qlBorder)}`);
  /* the top bar's tiles never peek out behind the panel's corners */
  assert.equal(s.scrim, "rgba(0, 0, 0, 0.55)", `${label}: the page behind the list is dimmed dark (--ql-dim), never the list ink`);
  assert.deepEqual(s.barTiles, [], `${label}: bar tiles still painted under the open list`);
  /* no black bar behind the panel */
  assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.dockBg || ""), `${label}: #dock has a fill ${s.dockBg}`);
  assert.equal(s.dockShadow, "none", `${label}: #dock has a shadow ${s.dockShadow}`);
  /* code well: 3rem tall, #02040d, radius 1rem, no border, text pad-left 1rem (mock .cb padding 0 1rem) */
  assert.ok(Math.abs(s.codeBox.h - 3 * fs) <= 1, `${label}: code box height ${s.codeBox.h} != 3rem (${3 * fs}px)`);
  assert.equal(s.codeBoxBg, WELL, `${label}: code box bg ${s.codeBoxBg} != ${WELL}`);
  assert.ok(near(s.codeBoxRadius, 1, fs), `${label}: code box radius ${s.codeBoxRadius} != 1rem (${fs}px)`);
  assert.ok(s.codeBoxBorder.every(w => w === "0px"), `${label}: code box has a border ${JSON.stringify(s.codeBoxBorder)}`);
  assert.ok(near(s.codeBoxPadLeft, 1, fs), `${label}: code box padding-left ${s.codeBoxPadLeft} != 1rem (${fs}px)`);
  /* upload: 2.75rem (44px) static square, direct child of #entry (not inside .code-box), beside the code well; icon empty space <= .75rem each side */
  assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.uploadBg || ""), `${label}: upload has a fill ${s.uploadBg}`);
  assert.ok(s.uploadBorder.every(w => w === "0px"), `${label}: upload has a border ${JSON.stringify(s.uploadBorder)}`);
  assert.ok(s.upload && Math.abs(s.upload.w - 2.75 * fs) <= 1 && Math.abs(s.upload.h - 2.75 * fs) <= 1, `${label}: upload ${JSON.stringify(s.upload)} != 2.75rem x 2.75rem`);
  assert.ok(s.upload.w >= 44 && s.upload.h >= 44, `${label}: upload touch area ${s.upload.w}x${s.upload.h} < 44px`);
  assert.ok(s.uploadIco.l - s.entryRect.l <= 0.75 * fs + 0.5 && s.codeBox.l - s.uploadIco.r <= 0.75 * fs + 0.5, `${label}: upload icon empty space ${(s.uploadIco.l - s.entryRect.l).toFixed(2)}/${(s.codeBox.l - s.uploadIco.r).toFixed(2)}px > .75rem`);
  assert.ok(s.uploadIco.l - s.upload.l <= 0.75 * fs + 0.5 && s.upload.r - s.uploadIco.r <= 0.75 * fs + 0.5, `${label}: upload icon inside-button padding ${(s.uploadIco.l - s.upload.l).toFixed(2)}/${(s.upload.r - s.uploadIco.r).toFixed(2)}px > .75rem`);
  assert.equal(s.uploadPos, "static", `${label}: upload position ${s.uploadPos} != static`);
  assert.equal(s.uploadDirectEntry, true, `${label}: upload is not a direct child of #entry`);
  assert.equal(s.uploadInCodeBox, false, `${label}: upload is inside .code-box`);
  assert.ok(Math.abs(s.upload.r - s.codeBox.l) <= 0.5, `${label}: upload (right ${s.upload.r}) does not meet code box (left ${s.codeBox.l})`);
}
function assertWideHeader(s, label) {
  assert.equal(s.dockBottom, false, `${label}: not wide desktop`);
  assert.equal(s.fadeB, false, `${label}: wide #qlist has .fade-b`);
  assert.ok(!/gradient/.test([s.qlMask, s.qlWebkitMask].join(" ")), `${label}: wide #qlist has a mask gradient ${s.qlMask} / ${s.qlWebkitMask}`);
  assert.equal(s.entryInQhead, true, `${label}: #entry is not inside .qlhead (parent ${s.entryParentId || s.entryParentCls})`);
  assert.ok(s.qlFirstCls.includes("qlhead"), `${label}: .qlhead is not the first child of #qlist (${s.qlFirstCls})`);
  assert.equal(s.qheadBeforeOl, true, `${label}: .qlhead is not before ol`);
  assert.equal(s.entryBeforeGroups, true, `${label}: #entry is not before #qGroups inside .qlhead (next ${s.entryNextId || s.entryNextCls})`);
  assert.equal(s.qheadDisplay, "flex", `${label}: .qlhead display ${s.qheadDisplay}`);
  assert.equal(s.qheadWrap, "nowrap", `${label}: .qlhead wraps (${s.qheadWrap})`);
  assert.equal(s.qheadAlign, "center", `${label}: .qlhead align ${s.qheadAlign}`);
  assert.ok(near(s.qheadGap, 0.75, s.rootFs), `${label}: .qlhead gap ${s.qheadGap} != .75rem (${0.75 * s.rootFs}px)`);
  assert.ok([0.75, 0.75, 0.5, 0.75].every((v, i) => near(s.qheadPad[i], v, s.rootFs)), `${label}: .qlhead padding ${JSON.stringify(s.qheadPad)} != .75/.75/.5/.75rem`);
  assert.ok(s.qheadBorder.every(w => w === "0px"), `${label}: .qlhead has a border ${JSON.stringify(s.qheadBorder)}`);
  assert.ok(!/inset/.test(s.qheadShadow || "none"), `${label}: .qlhead has an inset shadow ${s.qheadShadow}`);
  assert.ok(s.qheadScroll[0] <= s.qheadScroll[1] + 1, `${label}: .qlhead overflows (${s.qheadScroll})`);
  assert.ok(s.qlhead.h <= 4.5 * s.rootFs, `${label}: .qlhead is not one row (height ${s.qlhead.h})`);
  assert.ok(s.upload && Math.abs(s.upload.w - 3 * s.rootFs) <= 1 && Math.abs(s.upload.h - 3 * s.rootFs) <= 1, `${label}: upload ${JSON.stringify(s.upload)} != 3rem x 3rem`);
  assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.uploadBg), `${label}: upload has a fill ${s.uploadBg}`);
  assert.ok(s.uploadBorder.every(w => w === "0px"), `${label}: upload has a border ${JSON.stringify(s.uploadBorder)}`);
  assert.ok(Math.abs(s.codeBox.w - 20 * s.rootFs) <= 1 && Math.abs(s.codeBox.h - 3 * s.rootFs) <= 1, `${label}: code box ${s.codeBox.w}x${s.codeBox.h} != 20rem x 3rem`);
  assert.ok(s.entryRect && Math.abs(s.entryRect.h - 3 * s.rootFs) <= 1.5, `${label}: entry height ${s.entryRect?.h} != 3rem`);
  assert.equal(s.entryDisplay, "flex", `${label}: entry display ${s.entryDisplay}`);
  if (s.qgHidden === false) {
    assert.ok(s.qg && s.qg.t >= s.qlhead.t - 1 && s.qg.b <= s.qlhead.b + 1, `${label}: group well outside .qlhead`);
    const ec = (s.entryRect.t + s.entryRect.b) / 2, gc = (s.qg.t + s.qg.b) / 2;
    assert.ok(Math.abs(ec - gc) <= 2, `${label}: entry and group well are not on one row (centers ${ec} vs ${gc})`);
    assert.ok(s.entryRect.r <= s.qg.l + 1, `${label}: entry overlaps group well`);
  }
}
function assertGroupsFit(s, label, expectedLabels, expectedSizeVal) {
  assert.equal(s.qgHidden, false, `${label}: #qGroups hidden`);
  assert.equal(s.qgDisplay, "flex", `${label}: #qGroups display ${s.qgDisplay}`);
  assert.equal(s.qgBg, WELL, `${label}: group well bg ${s.qgBg} != ${WELL}`);
  assert.ok(near(s.qgRadius, 1, s.rootFs), `${label}: group well radius ${s.qgRadius} != 1rem`);
  assert.ok(s.qgPad.every(v => near(v, 0.25, s.rootFs)), `${label}: group well padding ${JSON.stringify(s.qgPad)} != .25rem`);
  assert.ok(near(s.qgGap, 0.25, s.rootFs), `${label}: group well gap ${s.qgGap} != .25rem`);
  assert.ok(near(s.qgH, 3, s.rootFs), `${label}: group well height ${s.qgH} != 3rem`);
  assert.ok(s.qgBorder.every(w => w === "0px"), `${label}: group well has a border ${JSON.stringify(s.qgBorder)}`);
  assert.equal(s.qgFlex[0], "1", `${label}: group well flex-grow ${s.qgFlex[0]}`);
  assert.equal(s.qgFlex[2], "0px", `${label}: group well flex-basis ${s.qgFlex[2]} != 0`);
  assert.equal(s.qgMinW, "0px", `${label}: group well min-width ${s.qgMinW}`);
  assert.deepEqual(s.tabs.map(t => t.text), expectedLabels, `${label}: tab labels`);
  assert.equal(s.nTabs, expectedLabels.length, `${label}: tab count`);
  const tops = s.tabs.map(t => t.rect.t);
  assert.ok(Math.max(...tops) - Math.min(...tops) <= 0.5, `${label}: tabs wrap onto more than one line: tops ${JSON.stringify(tops)}`);
  const widths = s.tabs.map(t => t.rect.w);
  assert.ok(Math.max(...widths) - Math.min(...widths) <= 0.5, `${label}: tabs are not equal width: ${JSON.stringify(widths)}`);
  const contentL = s.qg.l + 0.25 * s.rootFs, contentR = s.qg.r - 0.25 * s.rootFs;
  assert.ok(Math.min(...s.tabs.map(t => t.rect.l)) >= contentL - 0.5, `${label}: tabs start before well content (${Math.min(...s.tabs.map(t => t.rect.l))} < ${contentL})`);
  assert.ok(Math.max(...s.tabs.map(t => t.rect.r)) <= contentR + 0.5, `${label}: tabs run past well content (${Math.max(...s.tabs.map(t => t.rect.r))} > ${contentR})`);
  assert.ok(s.qgScroll[0] <= s.qgScroll[1] + 1, `${label}: #qGroups overflows (${s.qgScroll})`);
  assert.ok(s.qheadScroll[0] <= s.qheadScroll[1] + 1, `${label}: .qlhead overflows (${s.qheadScroll})`);
  const maxText = Math.max(...s.tabs.map(t => t.textW));
  const k = s.tabs.length;
  assert.ok(k * (maxText + s.rootFs) + (k - 1) * 0.25 * s.rootFs <= s.qg.w - 0.5 * s.rootFs + 0.5, `${label}: tabs do not fit formula (${k} x (${maxText}+${s.rootFs}) + ${(k - 1) * 0.25 * s.rootFs} > ${s.qg.w} - ${0.5 * s.rootFs})`);
  for (const t of s.tabs) {
    assert.equal(t.ws, "nowrap", `${label}: tab "${t.text}" can wrap`);
    assert.ok(Math.abs(parseFloat(t.h) - 2.5 * s.rootFs) <= 0.5, `${label}: tab "${t.text}" height ${t.h} != 2.5rem`);
    assert.ok(near(t.radius, 0.75, s.rootFs), `${label}: tab "${t.text}" radius ${t.radius} != .75rem`);
    assert.ok(t.border.every(w => w === "0px"), `${label}: tab "${t.text}" has a border ${JSON.stringify(t.border)}`);
    assert.equal(t.fontW, "600", `${label}: tab "${t.text}" weight ${t.fontW} != 600`);
    assert.equal(t.fg, "1", `${label}: tab "${t.text}" flex-grow ${t.fg} != 1`);
    assert.equal(t.fb, "0px", `${label}: tab "${t.text}" flex-basis ${t.fb} != 0`);
    assert.equal(t.minW, "0px", `${label}: tab "${t.text}" min-width ${t.minW} != 0`);
    assert.equal(t.styleW, "", `${label}: tab "${t.text}" has an inline width (${t.styleAttr})`);
    assert.ok(!/width\s*:/.test(t.styleAttr), `${label}: tab "${t.text}" has an inline width (${t.styleAttr})`);
    assert.ok(t.sw <= t.cw + 0.5, `${label}: tab "${t.text}" label is cut (scrollWidth ${t.sw} > clientWidth ${t.cw})`);
    assert.ok(near(t.fs, 1, s.rootFs), `${label}: tab "${t.text}" font-size ${t.fs} != 1rem`);
    assert.ok(near(t.lh, 1.5, s.rootFs), `${label}: tab "${t.text}" line-height ${t.lh} != 1.5rem`);
    assert.equal(t.fvn, "tabular-nums", `${label}: tab "${t.text}" font-variant-numeric ${t.fvn} != tabular-nums`);
    assert.ok(t.textRect.l >= t.rect.l - 0.5 && t.textRect.r <= t.rect.r + 0.5, `${label}: tab "${t.text}" text spills outside its button (${JSON.stringify(t.textRect)} vs ${JSON.stringify(t.rect)})`);
    assert.ok(t.textW <= t.cw - t.padL - t.padR + 0.5, `${label}: tab "${t.text}" text ${t.textW} > content ${t.cw - t.padL - t.padR}`);
  }
  const chosen = parseInt(/(\d+)$/.exec(s.tabs[0].text)?.[1] || "0", 10);
  const firstEnd = /^(\d+)\u2013(\d+)$/.exec(s.tabs[0].text);
  const actualSize = firstEnd ? +firstEnd[2] - +firstEnd[1] + 1 : chosen;
  assert.equal(actualSize, expectedSizeVal, `${label}: chosen group size ${actualSize} != first fitting ${expectedSizeVal}`);
}
function assertNoNestedScroll(s, label, { scrolls = null } = {}) {
  assert.ok(/auto|scroll/.test(s.qlOverflowY), `${label}: #qlist is not the scroller (overflow-y ${s.qlOverflowY})`);
  assert.deepEqual(s.nestedScroll, [], `${label}: nested scroll containers inside #qlist`);
  assert.deepEqual(s.nestedTall, [], `${label}: elements taller than their box inside #qlist`);
  if (scrolls === false) assert.ok(s.qlScroll[0] <= s.qlScroll[1] + 1, `${label}: #qlist scrolls but should not (${s.qlScroll})`);
  if (scrolls === true) assert.ok(s.qlScroll[0] > s.qlScroll[1] + 1, `${label}: #qlist does not scroll (${s.qlScroll})`);
}
function assertStaticRows(s, label) { assert.deepEqual(s.posNonStatic, [], `${label}: positioned elements inside the list`); }
function assertThreeCols(s, label) {
  assert.equal(s.dockBottom, false, `${label}: not wide`);
  assert.equal(s.olCols.split(" ").filter(Boolean).length, 3, `${label}: wide ol is not 3 columns (${s.olCols})`);
  assert.ok(near(s.olColGap, 1, s.rootFs), `${label}: wide ol column-gap ${s.olColGap} != 1rem`);
  const vis = s.rows.filter(r => r.vis);
  const cols = colBuckets(vis);
  assert.equal(cols.length, Math.min(3, vis.length), `${label}: visible rows sit in ${cols.length} columns, expected ${Math.min(3, vis.length)}`);
  return cols;
}
function assertRowStyle(r, label, fs) {
  assert.equal(r.display, "grid", `${label}: row ${r.href} display ${r.display} != grid`);
  assert.equal(r.cols.split(" ").filter(Boolean).length, 3, `${label}: row ${r.href} grid cols ${r.cols} != 3 tracks`);
  assert.ok(near(r.colGap, 0.75, fs), `${label}: row ${r.href} column-gap ${r.colGap} != .75rem`);
  assert.equal(r.align, "baseline", `${label}: row ${r.href} align ${r.align} != baseline`);
  const pads = r.pad.split(" ").map(px);
  assert.ok(pads.length === 4 && [0.75, 0.75, 0.75, 0.5].every((v, i) => near(pads[i], v, fs)), `${label}: row ${r.href} padding ${r.pad} != .75/.75/.75/.5rem`);
  assert.ok(near(r.radius, 1, fs), `${label}: row ${r.href} radius ${r.radius} != 1rem`);
  assert.ok(near(r.minH, 3, fs), `${label}: row ${r.href} min-height ${r.minH} != 3rem`);
  assert.ok(near(r.qt.lh, 1.5, fs), `${label}: row ${r.href} title line-height ${r.qt.lh} != 1.5rem (${1.5 * fs}px)`);
  assert.equal(r.qn.alignSelf, "auto", `${label}: row ${r.href} number align-self ${r.qn.alignSelf} != auto (baseline)`);
  assert.equal(r.qn.transform, "none", `${label}: row ${r.href} number transform ${r.qn.transform} != none`);
  if (r.qn.base != null && r.qt.base != null) assert.ok(Math.abs(r.qn.base - r.qt.base) <= 0.5, `${label}: row ${r.href} number baseline ${r.qn.base} != first title baseline ${r.qt.base}`);
}

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 1200)); }
}

let browser;
try {
  browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
  await step("phone 390x844 ?ui=v7: no search/groups, one-card entry header + panel no seam/no black bar, all 40 rows wrap never cut with full titles, dynamic fade-b, ink/fill/1 left, kbup/close no fade", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4A");
      await anyOpened(page, /^CALC1_A/);
      await seedDone(page, DONE_RECS);
      await page.reload(); await anyOpened(page, /^CALC1_A/);
      await page.evaluate(() => { location.hash = "#CALC1_A002"; });
      await opened(page, "CALC1_A002");
      await openList(page);
      const s = await inspect(page);

      assert.equal(s.dockBottom, true, "390 is not the phone dock layout");
      assertNoSearch(s, "phone");
      assert.equal(s.qgHidden, true, "#qGroups is not hidden on the phone");
      assert.equal(s.qgDisplay, "none", "#qGroups display is not none on the phone");
      assert.equal(s.nTabs, 0, "group tabs were built on the phone");
      assert.equal(s.qheadDisplay, "none", `phone .qlhead display ${s.qheadDisplay} != none`);
      assert.equal(s.entryParentId, "dock", "the entry left the dock on the phone");
      assert.ok(s.qlhead && s.qheadBeforeOl && s.olRect.t >= s.qlhead.b - 1, `the .qlhead header is missing or not above the list (beforeOl ${s.qheadBeforeOl}, rects ${s.qlhead?.b}/${s.olRect?.t})`);
      assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.uploadBg), `phone upload has a fill ${s.uploadBg}`);
      assert.ok(s.codeBox.b <= s.ih + 1, `phone code box outside viewport: ${JSON.stringify(s.codeBox)}`);
      assert.ok(!/inset/.test(s.qlShadow), `phone panel has an inset shadow: ${s.qlShadow}`);
      assert.ok(!/inset/.test(s.qheadShadow || "none"), `phone .qlhead has an inset shadow ${s.qheadShadow}`);
      assertPhonePanel(s, "phone");
      assertEntryLook(s, "phone");
      assertFade(s, "phone top", true);
      assert.equal(s.qlScrollTop, 0, `phone list should open at the top for A002 (scrollTop ${s.qlScrollTop})`);

      assert.equal(s.nLi, 40, "not 40 rows");
      assert.equal(s.nVisLi, 40, "not all 40 rows visible on the phone");
      assert.equal(s.rows.length, 40, "not 40 row links");
      for (const r of s.rows) {
        assert.ok(r.vis && r.rect.h >= 47.5, `row ${r.href} is hidden or shorter than 3rem (${r.rect.h})`);
        assert.equal(r.qt.ws, "normal", `phone title ${r.href} does not wrap (white-space ${r.qt.ws})`);
        assert.equal(r.qt.ov, "visible", `phone title ${r.href} overflow ${r.qt.ov} != visible`);
        assert.equal(r.qt.to, "clip", `phone title ${r.href} text-overflow ${r.qt.to} != clip`);
        assert.ok(r.qt.sw <= r.qt.cw + 1, `phone title ${r.href} is cut (scrollWidth ${r.qt.sw} > clientWidth ${r.qt.cw})`);
        assert.ok(r.qt.text && !r.qt.text.includes("…"), `phone title ${r.href} clipped with an ellipsis by nav.js: ${JSON.stringify(r.qt.text)}`);
        assert.ok(Math.abs(r.qn.w - qnColW(s, r)) <= 0.6, `number column width ${r.qn.w} != ${r.cur ? "--qn-w + .4375rem" : "--qn-w"} (${qnColW(s, r)}px)`);
        assert.equal(r.qn.align, "right", "numbers are not right-aligned");
        assert.equal(r.qn.weight, "750", `number weight ${r.qn.weight} != 750`);
        if (!r.cur) assert.ok(Math.abs(parseFloat(r.qn.fs) - 1.25 * s.rootFs) <= 0.15, `number font-size ${r.qn.fs} != 1.25rem`);
        assertRowStyle(r, "phone", s.rootFs);
        if (r.qt.h <= r.qt.lh * 1.5) assert.ok(near(r.rect.h, 3.125, s.rootFs, 0.6), `phone one-line row ${r.href} height ${r.rect.h} != 3.125rem (${3.125 * s.rootFs}px)`);
      }
      assert.equal(parseFloat(s.olRowGap), 0, `phone ol row-gap ${s.olRowGap} != 0`);
      for (let i = 1; i < s.rows.length; i++) assert.ok(Math.abs(s.rows[i].rect.t - s.rows[i - 1].rect.b) <= 0.5, `phone row gap ${s.rows[i - 1].href}->${s.rows[i].href}: ${s.rows[i].rect.t} - ${s.rows[i - 1].rect.b}`);
      assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < 2.25, `--qn-w is ${s.olStyleQnw}, expected a tight rem column for 40 rows`);
      { const widest = s.rows.reduce((a, b) => b.qn.rg.w > a.qn.rg.w ? b : a); const gap = widest.qn.rg.l - widest.rect.l;
        assert.ok(gap <= s.rootFs + 0.01, `phone 40: gap row-left to widest number ${gap.toFixed(2)}px > 1rem`);
        assert.ok(Math.max(...s.rows.map(r => r.qn.rg.r)) - Math.min(...s.rows.map(r => r.qn.rg.r)) <= 0.5, "phone 40: number text right edges do not align"); }
      assertAligned(s.rows, "phone 40");
      const long = rowOf(s, "CALC1_A001");
      assert.equal(long.qt.text, LONG, `phone long title .qt text is not the whole title: ${JSON.stringify(long.qt.text)}`);
      assert.equal(long.titleAttr, LONG, `phone long title attr is not the whole title: ${JSON.stringify(long.titleAttr)}`);
      assert.equal(long.label, `1. ${LONG}.`, `phone long aria-label is not the whole title: ${JSON.stringify(long.label)}`);
      assert.ok(long.qt.h > long.qt.lh * 1.5 && long.rect.h > 60 && long.rect.h > 3 * s.rootFs + 8, `long phone title did not wrap: .qt ${long.qt.h}px (line ${long.qt.lh}px), row ${long.rect.h}px`);
      assert.ok(Math.round(long.qt.h / long.qt.lh) >= 2, `phone long title did not wrap to 2+ lines (${long.qt.h}/${long.qt.lh})`);
      assert.ok(Math.abs(long.rect.h - (long.qt.h + 1.625 * s.rootFs)) <= 0.6, `phone wrapped row height ${long.rect.h} != title ${long.qt.h} + 1.625rem padding+baseline (${1.625 * s.rootFs})`);
      assert.ok(long.qt.sw <= long.qt.cw + 1, `long phone title cut (${long.qt.sw} > ${long.qt.cw})`);
      assert.equal(rowOf(s, "CALC1_A002").qt.text, "Practice question 2 about algebra", "phone row title text changed");

      assert.equal(s.cur.href, "#CALC1_A002", "the current row is not A002");
      assert.equal(r3(s.cur.bg), FILL, `current row fill ${s.cur.bg} != ${FILL}`);
      assert.equal(s.cur.shadow, "none", `current row has a shadow/hairline: ${s.cur.shadow}`);
      const curRow = rowOf(s, "CALC1_A002");
      assert.equal(curRow.qt.color, BRIGHT, "current row title is not bright");
      assert.equal(curRow.qn.color, BRIGHT, "current row number is not bright");
      assert.equal(curRow.qt.weight, "650", `current row title weight ${curRow.qt.weight} != 650`);
      assert.ok(Math.abs(parseFloat(curRow.qn.fs) - 1.56 * s.rootFs) <= 0.15, `current number font-size ${curRow.qn.fs} != 1.56rem (${1.56 * s.rootFs})`);
      assert.ok(near(curRow.qn.mt, 0, s.rootFs), `current number margin-top ${curRow.qn.mt} != 0 (0px movement)`);
      assert.ok(near(curRow.qn.mb, 0, s.rootFs), `current number margin-bottom ${curRow.qn.mb} != 0 (0px movement)`);
      assert.ok(near(curRow.qn.h, 1.5, s.rootFs), `current number height ${curRow.qn.h} != 1.5rem (0px movement)`);
      assert.equal(rowOf(s, "CALC1_A001").qt.color, BRIGHT, "open row title is not bright");
      assert.equal(rowOf(s, "CALC1_A005").qt.color, BRIGHT, "open row title is not bright");

      const okRow = rowOf(s, "CALC1_A003"), outRow = rowOf(s, "CALC1_A004"), leftRow = rowOf(s, "CALC1_A002"), okX = rowOf(s, "CALC1_A006");
      assert.ok(okRow.gone && outRow.gone && okX.gone, "done rows are not .gone");
      for (const [name, r] of [["correct", okRow], ["out", outRow], ["correct+x", okX]]) {
        assert.equal(r.qt.color, DIM, `${name} row title colour ${r.qt.color} != dim ${DIM}`);
        assert.equal(r.qn.color, DIM, `${name} row number colour ${r.qn.color} != dim ${DIM}`);
        assert.equal(r.qt.deco, "none", `${name} row has a line-through: ${r.qt.deco}`);
      }
      assert.equal(okRow.nOk, 1, "correct row has no tick"); assert.equal(okRow.nX, 0, "correct row has an x");
      assert.equal(outRow.nX, 2, "out row should have 2 x"); assert.equal(outRow.nOk, 0, "out row has a tick");
      assert.equal(s.tokCorrect, "rgb(78, 230, 175)", "the --correct token moved"); assert.equal(okRow.ok, s.tokCorrect, `tick colour ${okRow.ok} != --correct ${s.tokCorrect}`);
      assert.equal(s.tokWrong, "rgb(240, 102, 122)", "the --wrong token moved"); assert.equal(leftRow.x, s.tokWrong, `x colour ${leftRow.x} != --wrong ${s.tokWrong}`);

      assert.ok(leftRow.mkLeft, 'no "1 left" on A002 (one miss, one try left)');
      assert.equal(leftRow.mkLeft.text, "1 left", `"1 left" text is ${JSON.stringify(leftRow.mkLeft.text)}`);
      assert.equal(leftRow.mkLeft.inMk, true, '"1 left" is not inside .mk');
      assert.equal(leftRow.mkLeft.color, BRIGHT, `"1 left" colour ${leftRow.mkLeft.color} != bright ${BRIGHT}`);
      assert.ok(leftRow.mkLeft.rect.w > 0 && leftRow.mkLeft.rect.h > 0, '"1 left" is not visible');
      for (const r of s.rows.filter(r => r.mk)) assert.equal(r.mkOp, "1", `${r.href}: marks are faded (${r.mkOp}), the mock has full strength`);
      assert.deepEqual(leftRow.mkLines, ["2.25px M7 7l10 10M17 7L7 17"], "the x is not the mock's drawing"); assert.deepEqual(okRow.mkLines, ["2.25px M5 13l4 4L19 7"], "the tick is not the mock's drawing");
      assert.deepEqual(leftRow.mkLeftFont, ["400", `${.8 * s.rootFs}px`], '"1 left" is not the mock\'s small text');
      assert.ok(["round", "superellipse(1)"].includes(s.codeBoxCorner), "code box corners are not plain round: " + s.codeBoxCorner);   // one value, two spellings: Chromium 141 (CI) prints round, newer ones superellipse(1)
      assert.equal(leftRow.gone, false, "A002 (one try left) is .gone");
      assert.equal(leftRow.qt.color, BRIGHT, "A002 (open) title is not bright");
      assert.equal(leftRow.nX, 1, "A002 should show one X");
      assert.deepEqual(s.rows.filter(r => r.mkLeft).map(r => r.href), ["#CALC1_A002"], '"1 left" is not only on the one-try-left row');
      for (const h of ["CALC1_A001", "CALC1_A003", "CALC1_A004", "CALC1_A005", "CALC1_A006", "CALC1_A007"]) assert.equal(rowOf(s, h).mkLeft, null, `"1 left" shown on ${h}`);
      assertStaticRows(s, "phone");
      assertNoNestedScroll(s, "phone", { scrolls: true });
      assert.equal(s.docOverflow, false, `page overflows horizontally at 390: ${s.docSW} > ${s.iw}`);
      await page.focus("#code"); await raf(page);
      const sf = await inspect(page);
      assert.equal(sf.codeTextColor, BRIGHT, `focused code value colour ${sf.codeTextColor} != bright ${BRIGHT}`);
      assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(sf.codePhColor), `focused code placeholder colour ${sf.codePhColor} should stay as today (transparent)`);
      await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); await raf(page);

      /* fade: at the bottom no fade; back at the top the fade returns */
      await page.evaluate(() => { const p = document.querySelector("#qlist"); p.scrollTop = p.scrollHeight; });
      await page.waitForFunction(() => { const p = document.querySelector("#qlist"); return p.scrollTop + p.clientHeight >= p.scrollHeight - 1 && !p.classList.contains("fade-b"); }, null, { timeout: 4000 });
      let sb = await inspect(page);
      assert.ok(sb.qlScrollTop + sb.qlScroll[1] >= sb.qlScroll[0] - 1, `phone list not scrolled to the end: ${sb.qlScrollTop} + ${sb.qlScroll[1]} < ${sb.qlScroll[0]}`);
      assertFade(sb, "phone bottom", false);
      await page.evaluate(() => { document.querySelector("#qlist").scrollTop = 0; });
      await page.waitForFunction(() => { const p = document.querySelector("#qlist"); return p.scrollTop === 0 && p.classList.contains("fade-b"); }, null, { timeout: 4000 });
      sb = await inspect(page);
      assertFade(sb, "phone top again", true);

      /* keyboard up (kbup): no fade; down again: fade returns at the top */
      await page.focus("#code");
      await page.setViewportSize({ width: 390, height: 420 });
      await page.waitForFunction(() => document.documentElement.classList.contains("kbup") && !document.querySelector("#qlist").classList.contains("fade-b"), null, { timeout: 5000 });
      const sk = await inspect(page);
      assert.equal(sk.kbup, true, "kbup class did not land");
      assert.equal(sk.fadeB, false, "phone kbup: #qlist still has .fade-b");
      assert.ok(!/gradient/.test([sk.qlMask, sk.qlWebkitMask].join(" ")), `phone kbup: mask gradient still set: ${sk.qlMask} / ${sk.qlWebkitMask}`);
      await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => !document.documentElement.classList.contains("kbup") && document.querySelector("#qlist").classList.contains("fade-b"), null, { timeout: 5000 });
      sb = await inspect(page);
      assertFade(sb, "phone after kbup down", true);

      await page.$eval("#qlistBtn", b => b.click());                   // close (the phone entry header lies over the bar button: no hit test)
      await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => document.querySelector("#entry").parentElement.id), "dock", "entry not in dock after close on phone");
      assert.equal(await page.evaluate(() => document.querySelector("#qlist").classList.contains("fade-b")), false, "#qlist kept .fade-b after close");
    } finally { await ctx.close(); }
  });

  await step("phone 390x844 ?ui=v7 small bank N=3: all rows fit, no .fade-b, mask-image none, same one-card panel", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C43");
      await anyOpened(page, /^CALC1_S/);
      await openList(page);
      const s = await inspect(page);
      assert.equal(s.dockBottom, true, "390 is not the phone dock layout");
      assertNoSearch(s, "phone N=3");
      assert.equal(s.qgHidden, true, "#qGroups is not hidden on the phone");
      assert.equal(s.qheadDisplay, "none", `phone .qlhead display ${s.qheadDisplay} != none`);
      assert.equal(s.nLi, 3, "not 3 rows");
      assert.equal(s.nVisLi, 3, "not all 3 rows visible");
      assert.equal(s.rows.length, 3, "not 3 row links");
      assertPhonePanel(s, "phone N=3");
      assert.ok(s.qlScroll[0] <= s.qlScroll[1] + 1, `N=3 rows should fit the phone panel (${s.qlScroll})`);
      assertFade(s, "phone N=3", false);
      for (const r of s.rows) {
        assert.equal(r.qt.ws, "normal", `phone N=3 title ${r.href} does not wrap`);
        assert.equal(r.qt.ov, "visible", `phone N=3 title ${r.href} overflow ${r.qt.ov} != visible`);
        assert.ok(r.qt.sw <= r.qt.cw + 1, `phone N=3 title ${r.href} cut`);
        assert.ok(!r.qt.text.includes("…"), `phone N=3 title ${r.href} has an ellipsis`);
      }
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => document.querySelector("#qlist").classList.contains("fade-b")), false, "#qlist kept .fade-b after close (N=3)");
    } finally { await ctx.close(); }
  });

  await step("phone 390x844 TQ-9ED632 N=7/142/1000: gap row-left to widest number <= 1rem, one right edge, tight --qn-w", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C47"); await anyOpened(page, /^CALC1_Q/);
      await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
      for (const cfg of [{ bank: "BANK_C47", pre: "Q", n: 7 }, { bank: "BANK_C4142", pre: "H", n: 142 }, { bank: "BANK_C4K", pre: "G", n: 1000 }]) {
        await gotoBank(page, cfg.bank, `CALC1_${cfg.pre}`, cfg.n); await openList(page);
        const s = await inspect(page), rs = s.rows.filter(r => r.vis);
        const widest = rs.reduce((a, b) => b.qn.rg.w > a.qn.rg.w ? b : a);
        const gap = widest.qn.rg.l - widest.rect.l;
        assert.ok(gap <= s.rootFs + 0.01, `N=${cfg.n}: gap row-left to widest number (${widest.qn.text}) ${gap.toFixed(2)}px > 1rem (${s.rootFs}px)`);
        assert.ok(Math.max(...rs.map(r => r.qn.rg.r)) - Math.min(...rs.map(r => r.qn.rg.r)) <= 0.5, `N=${cfg.n}: number right edges spread > 0.5px`);
        assert.ok(/rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) * s.rootFs >= widest.qn.rg.w - 0.6, `N=${cfg.n}: --qn-w ${s.olStyleQnw} narrower than widest number ${widest.qn.rg.w}px`);
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      }
    } finally { await ctx.close(); }
  });

  await step("TQ-3A0941 front bank: no Shuffle/Skip on ui-v7, old look keeps both, rows + Next + Back work", async () => {
    for (const [ui, want] of [["v7", 0], ["off", 2]]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + `/?ui=${ui}#BANK_C47`); await anyOpened(page, /^CALC1_Q/);
        await openList(page);
        const vis = await page.evaluate(() => { const show = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden"; return [document.querySelector("#qmix"), document.querySelector("#qskip")].filter(show).length; });
        assert.equal(vis, want, `?ui=${ui}: visible Shuffle/Skip buttons ${vis} != ${want}`);
        if (ui === "v7") {
          const cur = await page.textContent("#pcode");
          const target = await page.evaluate(c => [...document.querySelectorAll("#qlist a")].find(a => a.getAttribute("href") !== "#" + c).getAttribute("href").slice(1), cur);
          await page.click(`#qlist a[href="#${target}"]`); await opened(page, target);
          await page.click("#qnext"); await page.waitForFunction(c => document.querySelector("#pcode")?.textContent !== c, target, { timeout: 6000 });
          await page.click("#qprev"); await opened(page, target);
        }
      } finally { await ctx.close(); }
    }
  });

  await step("TQ-9FA1C7 touch 980: open list edges = top bar tile outer edges, entry same width/x", async () => {
    const ctx = await browser.newContext({ viewport: { width: 980, height: 800 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4142"); await anyOpened(page, /^CALC1_H/);
      await openList(page); const s = await inspect(page);
      assertListOnTiles(s, "touch 980");
      assert.ok(Math.abs(s.entryRect.w - s.ql.w) <= 0.5 && Math.abs(s.entryRect.l - s.ql.l) <= 0.5, `touch 980: entry ${JSON.stringify(s.entryRect)} != list ${JSON.stringify(s.ql)}`);
    } finally { await ctx.close(); }
  });

  await step("desktop 1280x800 ?ui=v7: one-row header, 3 cols, mock row/tab styles, ellipsis, entry move, 0px current move, focus, arrows, click tabs, close", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4A");
      await anyOpened(page, /^CALC1_A/);
      await seedDone(page, DONE_RECS);
      await page.reload(); await anyOpened(page, /^CALC1_A/);
      await page.evaluate(() => { location.hash = "#CALC1_A001"; });
      await opened(page, "CALC1_A001");
      await openList(page);
      let s = await inspect(page);

      assert.equal(s.dockBottom, false, "1280 is not wide desktop");
      assertNoSearch(s, "1280/40");
      assertWideHeader(s, "1280/40");
      assertEntryLook(s, "1280/40");
      assertBorders(s, "1280/40");
      assert.equal(s.qlMaxW, "none", `panel max-width ${s.qlMaxW} != none (54rem cap must be gone)`);
      assert.ok(s.ql.w > 54 * s.rootFs, `panel width ${s.ql.w} still capped near 54rem (${54 * s.rootFs})`);
      assert.equal(s.qlPad, "0px", `panel padding ${s.qlPad} != 0`);
      { const p = s.olPad.split(" ").map(px); assert.ok(p.length === 3 && near(p[0], 0.25, s.rootFs) && near(p[1], 0.75, s.rootFs) && near(p[2], 1, s.rootFs), `ol padding ${s.olPad} != .25rem .75rem 1rem`); }

      assert.equal(s.qgHidden, false, "#qGroups is hidden on wide desktop with 40 rows");
      assert.deepEqual(s.tabs.map(t => t.text), ["1\u201330", "31\u201340"], "group labels for 40 rows");
      assertGroupsFit(s, "1280/40", ["1\u201330", "31\u201340"], 30);
      assert.ok(s.tabs[0].on && s.tabs[0].here && s.tabs[0].cur, "tab 0 should be .on .here .cur at the first question");
      assert.equal(s.tabs[0].sel, "true", "tab 0 aria-selected");
      assert.equal(s.tabs[0].tabIndex, 0, "open tab tabindex != 0");
      assert.equal(s.tabs[1].tabIndex, -1, "closed tab tabindex != -1");
      assert.equal(s.tabs[0].bg, TABON, `open tab bg ${s.tabs[0].bg} != ${TABON}`);
      assert.equal(s.tabs[0].color, BRIGHT, "active tab is not bright");
      assert.equal(s.tabs[1].color, DIM, "inactive tab is not dim");
      assert.equal(s.nVisLi, 30, "group 1 should show 30 rows");
      const cols = assertThreeCols(s, "1280/40");
      assert.equal(new Set(s.rows.filter(r => r.vis).map(r => Math.round(r.rect.t))).size, 10, "30 rows should be 10 grid rows in 3 cols");
      assert.equal(cols.length, 3, "3 columns expected");
      assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < 2.25, `--qn-w is ${s.olStyleQnw}, expected a tight rem column for 40 rows`);
      assert.equal(parseFloat(s.olRowGap), 0, `desktop ol row-gap ${s.olRowGap} != 0`);

      for (const r of s.rows.filter(r => r.vis)) {
        assert.ok(near(r.rect.h, 3.125, s.rootFs, 0.6), `row ${r.href} height ${r.rect.h} != 3.125rem (${3.125 * s.rootFs}px)`);
        assert.equal(r.qt.ws, "nowrap", `desktop title ${r.href} can wrap`);
        assert.equal(r.qt.ov, "hidden", `desktop title ${r.href} overflow ${r.qt.ov} != hidden`);
        assert.equal(r.qt.to, "ellipsis", `desktop title ${r.href} text-overflow ${r.qt.to} != ellipsis`);
        assert.ok(Math.abs(r.qn.w - qnColW(s, r)) <= 0.6, `number col ${r.qn.w} != ${r.cur ? "--qn-w + .4375rem" : "--qn-w"} (${qnColW(s, r)}px)`);
        assert.equal(r.qn.weight, "750", `number weight ${r.qn.weight} != 750`);
        if (r.cur) {
          assert.ok(near(r.qn.lh, 1.3125, s.rootFs), `current number line-height ${r.qn.lh} != 1.3125rem (0px movement)`);
          assert.ok(near(r.qn.h, 1.5, s.rootFs), `current number height ${r.qn.h} != 1.5rem (0px movement)`);
        } else assert.ok(near(r.qn.lh, 1.5, s.rootFs), `number line-height ${r.qn.lh} != 1.5rem`);
        assert.equal(r.qn.align, "right", "number not right-aligned");
        assert.equal(r.qn.fvn, "tabular-nums", `number font-variant-numeric ${r.qn.fvn}`);
        assertRowStyle(r, "1280/40", s.rootFs);
      }
      const long = rowOf(s, "CALC1_A001");
      assert.ok(long.qt.sw > long.qt.cw + 5, `long title is not ellipsized (scrollWidth ${long.qt.sw} <= clientWidth ${long.qt.cw})`);
      assertAligned(s.rows.filter(r => r.vis), "1280/40");
      assertTightNumbers(s, "1280/40");

      assert.equal(s.cur.href, "#CALC1_A001", "current row is not A001");
      assert.equal(r3(s.cur.bg), FILL, `current fill ${s.cur.bg} != ${FILL}`);
      assert.equal(s.cur.shadow, "none", `current row has a shadow/hairline: ${s.cur.shadow}`);
      assert.equal(long.qt.weight, "650", `current title weight ${long.qt.weight} != 650`);
      assert.ok(Math.abs(parseFloat(long.qn.fs) - 1.56 * s.rootFs) <= 0.15, `current number font-size ${long.qn.fs} != 1.56rem`);
      assert.ok(near(long.qn.mt, 0, s.rootFs), `current number margin-top ${long.qn.mt} != 0 (0px movement)`);
      assert.ok(near(long.qn.mb, 0, s.rootFs), `current number margin-bottom ${long.qn.mb} != 0 (0px movement)`);
      assert.ok(near(long.qn.h, 1.5, s.rootFs), `current number height ${long.qn.h} != 1.5rem (0px movement)`);
      assert.equal(rowOf(s, "CALC1_A002").qt.color, BRIGHT, "open row not bright");
      assert.equal(rowOf(s, "CALC1_A003").qt.color, DIM, "done row not dim");
      assert.equal(rowOf(s, "CALC1_A003").qt.deco, "none", "done row has line-through");
      assert.deepEqual(s.rows.filter(r => r.mkLeft).map(r => r.href), ["#CALC1_A002"], '"1 left" rows on desktop');

      const a1 = await page.$eval('#qlist a[href="#CALC1_A001"]', a => ({ title: a.getAttribute("title"), qt: a.querySelector(".qt").textContent, label: a.getAttribute("aria-label") }));
      assert.ok(a1.title && a1.title === a1.qt && a1.title.startsWith("A very long question title"), `row title attribute changed: ${JSON.stringify(a1)}`);
      assert.equal(a1.qt, LONG, `desktop .qt text is not the whole title (nav.js must not clip): ${JSON.stringify(a1.qt)}`);
      assert.equal(a1.title, LONG, `desktop title attr is not the whole title: ${JSON.stringify(a1.title)}`);
      assert.equal(a1.label, `1. ${LONG}.`, `desktop aria-label is not the whole title: ${JSON.stringify(a1.label)}`);
      assert.equal(long.qt.text, LONG, "desktop long row .qt text is not the whole title");
      assert.ok(!s.rows.some(r => r.qt.text.includes("…")), "desktop row text has an ellipsis added by nav.js");
      assert.ok(a1.label && a1.label.startsWith("1. A very long question title") && a1.label.endsWith("."), `row aria-label changed: ${a1.label}`);
      assert.equal(await page.$eval('#qlist a[href="#CALC1_A002"]', a => a.getAttribute("aria-label")), "2. Practice question 2 about algebra. 1 wrong, 1 try left.", "row aria-label changed");
      assert.ok(await page.isVisible("#upload") && await page.isVisible("#code"), "upload / code box are not visible inside the open panel header");
      assert.equal(s.qlScrollTop, 0, "list scrolled at 1280 with 30 rows");
      assertNoNestedScroll(s, "1280/40", { scrolls: false });
      assertStaticRows(s, "1280/40");

      /* 0 px move when the current row changes within the same group (A001 -> A005) */
      const before = await page.evaluate(() => {
        const rb = e => { const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), t: +b.top.toFixed(2), b: +b.bottom.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; };
        return [...document.querySelectorAll("#qlist ol > li:not([hidden]) a")].map(a => ({ href: a.getAttribute("href"), a: rb(a), qt: rb(a.querySelector(".qt")), qn: rb(a.querySelector(".qn") || a.querySelector(".qa")) }));
      });
      await page.click('#qlist a[href="#CALC1_A005"]');
      await opened(page, "CALC1_A005");
      await openList(page);
      const after = await page.evaluate(() => {
        const rb = e => { const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), t: +b.top.toFixed(2), b: +b.bottom.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; };
        return [...document.querySelectorAll("#qlist ol > li:not([hidden]) a")].map(a => ({ href: a.getAttribute("href"), a: rb(a), qt: rb(a.querySelector(".qt")), qn: rb(a.querySelector(".qn") || a.querySelector(".qa")) }));
      });
      assert.equal(before.length, 30, "before-current-change rows != 30");
      assert.equal(after.length, 30, "after-current-change rows != 30");
      s = await inspect(page);
      const afterBy = new Map(after.map(r => [r.href, r])), curChanged = new Set(["#CALC1_A001", "#CALC1_A005"]);
      let maxDelta = 0, worst = "", grow = [];
      for (const b of before) {
        const a = afterBy.get(b.href);
        assert.ok(a, `row ${b.href} missing after current change`);
        for (const k of ["a", "qt", "qn"]) for (const p of ["l", "r", "t", "b", "w", "h"]) {
          if (k === "qn" && curChanged.has(b.href) && (p === "l" || p === "w")) { grow.push(Math.abs(a.qn[p] - b.qn[p])); continue; }
          const d = Math.abs(a[k][p] - b[k][p]);
          if (d > maxDelta) { maxDelta = d; worst = `${b.href}.${k}.${p} ${b[k][p]} -> ${a[k][p]}`; }
        }
      }
      assert.ok(maxDelta <= 0.1, `current row change moved layout by ${maxDelta.toFixed(2)}px > 0.1 (${worst})`);
      assert.equal(grow.length, 4, `current number changed box fields ${grow.length} != 4`);
      for (const d of grow) assert.ok(Math.abs(d - 0.4375 * s.rootFs) <= 0.75, `current number grow delta ${d.toFixed(2)} != .4375rem (${0.4375 * s.rootFs})`);
      assert.equal(s.cur.href, "#CALC1_A005", "current row is not A005 after click");
      assert.equal(s.qlScrollTop, 0, "list scrolled after current change");
      assert.equal(rowOf(s, "CALC1_A005").qt.weight, "650", "new current title weight != 650");
      assert.ok(Math.abs(parseFloat(rowOf(s, "CALC1_A005").qn.fs) - 1.56 * s.rootFs) <= 0.15, "new current number font-size != 1.56rem");
      assert.equal(rowOf(s, "CALC1_A001").qt.weight !== "650", true, "old current title kept weight 650");
      assert.ok(Math.abs(parseFloat(rowOf(s, "CALC1_A001").qn.fs) - 1.25 * s.rootFs) <= 0.15, "old current number did not return to 1.25rem");
      assert.equal(rowOf(s, "CALC1_A001").qn.mt, "0px", "old current number margin-top not reset");
      assert.equal(s.tabs[0].on && s.tabs[0].here && s.tabs[0].cur && s.tabs[0].sel === "true", true, "tab 0 classes/selected after current change");
      assertNoNestedScroll(s, "1280/40 after current", { scrolls: false });

      /* focus rings: row via ArrowDown, tab via Shift+Tab */
      assert.equal(s.active.href, "#CALC1_A005", "open() did not focus the current row");
      await page.keyboard.press("ArrowDown");
      s = await inspect(page);
      assert.ok(s.active.tag === "A" && s.active.href && s.active.href !== "#CALC1_A005", `ArrowDown did not move to a row: ${JSON.stringify(s.active)}`);
      assert.equal(s.active.fv, true, "keyboard-focused row does not match :focus-visible");
      assert.equal(s.active.outline, `solid 2px ${FOCUS}`, `row focus ring is ${s.active.outline}`);
      await page.keyboard.press("Home");
      await page.keyboard.press("Shift+Tab");
      s = await inspect(page);
      assert.ok(s.active.cls.includes("qgrp"), `Shift+Tab from the first row did not reach a group tab: ${JSON.stringify(s.active)}`);
      assert.equal(s.active.fv, true, "keyboard-focused tab does not match :focus-visible");
      assert.equal(s.active.outline, `solid 2px ${FOCUS}`, `tab focus ring is ${s.active.outline}`);

      /* ArrowRight/ArrowLeft move between group tabs (open tab follows, only it has tabindex 0) */
      await page.keyboard.press("ArrowRight");
      await raf(page);
      s = await inspect(page);
      assert.equal(s.open && s.qlOpen, true, "ArrowRight closed the list");
      assert.ok(s.tabs[1].on && s.tabs[1].sel === "true" && s.tabs[1].tabIndex === 0, `ArrowRight: tab 1 not open: ${JSON.stringify(s.tabs.map(t => [t.text, t.on, t.here, t.cur, t.sel, t.tabIndex]))}`);
      assert.equal(s.tabs[1].bg, TABON, `ArrowRight: open tab bg ${s.tabs[1].bg} != ${TABON}`);
      assert.equal(s.tabs[1].color, BRIGHT, "ArrowRight: open tab not bright");
      assert.equal(s.tabs[0].tabIndex, -1, "ArrowRight: tab 0 tabindex != -1");
      assert.ok(s.tabs[0].here && s.tabs[0].cur && s.tabs[0].sel === "false", "ArrowRight: current group tab should be .here .cur aria-selected=false");
      assert.equal(s.tabs[0].color, BRIGHT, ".here current-group tab is not bright");
      assert.equal(s.active.cls.includes("qgrp") && s.active.href == null, true, "ArrowRight did not keep focus on tabs");
      assert.equal(s.nVisLi, 10, "ArrowRight: tab 1 should show 10 rows");
      assert.deepEqual(s.rows.filter(r => r.vis).map(r => r.qn.text), Array.from({ length: 10 }, (_, i) => String(i + 31)), "ArrowRight: tab 1 rows");
      await page.keyboard.press("ArrowLeft");
      await raf(page);
      s = await inspect(page);
      assert.ok(s.tabs[0].on && s.tabs[0].here && s.tabs[0].cur && s.tabs[0].sel === "true" && s.tabs[0].tabIndex === 0, "ArrowLeft did not return to tab 0");
      assert.equal(s.tabs[1].tabIndex, -1, "ArrowLeft: tab 1 tabindex != -1");
      assert.equal(s.nVisLi, 30, "ArrowLeft: tab 0 should show 30 rows again");

      /* click a tab: switches, stays open; .on/here/cur + aria-selected */
      await page.click('.qgrp[data-g="1"]'); await raf(page);
      s = await inspect(page);
      assert.equal(s.open && s.qlOpen, true, "clicking a group tab closed the list");
      assert.ok(s.tabs[1].on && s.tabs[1].sel === "true" && s.tabs[1].tabIndex === 0, "clicked tab 1 not open");
      assert.equal(s.tabs[1].bg, TABON, `clicked tab bg ${s.tabs[1].bg} != ${TABON}`);
      assert.ok(s.tabs[0].here && s.tabs[0].cur, "clicked tab 1: tab 0 lost .here/.cur");
      assert.equal(s.nVisLi, 10, "clicked tab 1 should show 10 rows");
      assert.deepEqual(s.rows.filter(r => r.vis).map(r => r.qn.text), Array.from({ length: 10 }, (_, i) => String(i + 31)), "clicked tab 1 rows");
      await page.click('.qgrp[data-g="0"]'); await raf(page);
      s = await inspect(page);
      assert.equal(s.nVisLi, 30, "tab 0 should show 30 rows again");

      /* close: entry back in .dock; reopen (mouse): entry inside .qlhead before #qGroups; button close */
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      let e = await page.evaluate(() => ({ parent: document.querySelector("#entry").parentElement.id, next: document.querySelector("#entry").nextElementSibling?.id, inList: !!document.querySelector("#qlist #entry"), open: document.documentElement.classList.contains("ql-open") }));
      assert.equal(e.parent, "dock", "#entry did not return to .dock after close"); assert.equal(e.next, "codeChip", "#entry order in .dock changed");
      assert.equal(e.inList, false, "#entry is still inside #qlist after close"); assert.equal(e.open, false, "ql-open stayed on");
      await page.click("#qlistBtn"); await listOpen(page); await raf(page);
      s = await inspect(page);
      assert.equal(s.entryInQhead, true, "#entry not inside .qlhead on reopen");
      assert.equal(s.entryBeforeGroups, true, "#entry not before #qGroups on reopen");
      await page.click("#qlistBtn");
      await page.waitForFunction(() => document.querySelector("#qlist").hidden, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => document.querySelector("#entry").parentElement.id), "dock", "#entry not back in .dock after button close");
    } finally { await ctx.close(); }
  });

  await step("142 bank 390/1280: second title left stays put and current number right aligns as current goes 5, 10, 30 (390 + 100)", async () => {
    for (const [w, h, ns] of [[390, 844, [5, 10, 30, 100]], [1280, 800, [5, 10, 30]]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", ...(w < 600 ? { hasTouch: true, isMobile: true } : {}) }), page = await ctx.newPage();
      try {
        await page.goto(BASE + "/?ui=v7#BANK_C4142"); await anyOpened(page, /^CALC1_H/);
        const lefts = []; await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
        for (const n of ns) {
          const code = "CALC1_H" + String(n).padStart(3, "0");
          await page.evaluate(c => { location.hash = "#" + c; }, code);
          await opened(page, code); await openList(page);
          const s = await inspect(page), vis = s.rows.filter(r => r.vis);
          const second = vis.find(r => r.qn.text === "2"), cr = vis.find(r => r.cur);
          assert.ok(second && cr && cr.qn.text === String(n), `${w} H${n}: second/current row missing`); lefts.push(second.qt.l);
          const spread = Math.max(...lefts) - Math.min(...lefts);
          assert.ok(spread <= 0.5, `${w} H${n}: second title left spread ${spread.toFixed(2)}px > 0.5 (${lefts.map(x => x.toFixed(2)).join(", ")})`);
          const sameCol = vis.filter(r => Math.abs(r.rect.l - cr.rect.l) <= 1), others = sameCol.filter(r => !r.cur);
          assert.ok(others.length > 0, `${w} H${n}: no other numbers in current column`);
          const dx = Math.max(...others.map(r => Math.abs(r.qn.rg.r - cr.qn.rg.r)));
          assert.ok(dx <= 0.5, `${w} H${n}: current number right edge off by ${dx.toFixed(2)}px > 0.5 (current ${cr.qn.rg.r})`);
        }
      } finally { await ctx.close(); }
    }
  });

  await step("1280x800 ?ui=v7: code box keys stay in the box; suggestions and Escape keep their order; arrows never jump to rows", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    const box = () => page.evaluate(() => {
      const c = document.querySelector("#code"), a = document.activeElement;
      return { id: a?.id || "", tag: a?.tagName || "", row: !!(a && a.closest && a.closest("#qlist a")),
        listOpen: !document.querySelector("#qlist").hidden, sugOpen: !document.querySelector("#codeSug").hidden,
        sel: [c.selectionStart, c.selectionEnd], ad: c.getAttribute("aria-activedescendant") };
    });
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4A");
      await anyOpened(page, /^CALC1_A/);
      await openList(page);
      await page.fill("#code", "abcd efgh");
      await page.evaluate(() => { const c = document.querySelector("#code"); c.focus(); c.setSelectionRange(4, 4); });
      let s = await box();
      assert.equal(s.id, "code", "setup: code box not focused");
      await page.keyboard.press("ArrowLeft"); s = await box();
      assert.deepEqual([s.id, s.sel[0], s.sel[1], s.listOpen], ["code", 3, 3, true], `ArrowLeft: ${JSON.stringify(s)}`);
      await page.keyboard.press("ArrowRight"); s = await box();
      assert.deepEqual([s.id, s.sel[0], s.sel[1], s.listOpen], ["code", 4, 4, true], `ArrowRight: ${JSON.stringify(s)}`);
      await page.keyboard.press("Home"); s = await box();
      assert.deepEqual([s.id, s.sel[0], s.sel[1], s.listOpen], ["code", 0, 0, true], `Home: ${JSON.stringify(s)}`);
      await page.keyboard.press("End"); s = await box();
      assert.deepEqual([s.id, s.sel[0], s.sel[1], s.listOpen], ["code", 9, 9, true], `End: ${JSON.stringify(s)}`);
      assert.equal(s.sugOpen, false, "setup: unexpected suggestions for plain text");
      await page.keyboard.press("ArrowDown"); s = await box();
      assert.equal(s.id, "code", `ArrowDown (no suggestions) moved focus: ${JSON.stringify(s)}`);
      assert.equal(s.row, false, "ArrowDown (no suggestions) focused a row");
      await page.keyboard.press("ArrowUp"); s = await box();
      assert.equal(s.id, "code", `ArrowUp (no suggestions) moved focus: ${JSON.stringify(s)}`);
      assert.equal(s.row, false, "ArrowUp (no suggestions) focused a row");
      assert.equal(s.listOpen, true, "Arrow keys closed the list");
      await page.fill("#code", "CALC1_A0");
      await page.waitForFunction(() => !document.querySelector("#codeSug").hidden, null, { timeout: 4000 });
      await page.keyboard.press("ArrowDown"); s = await box();
      assert.equal(s.id, "code", `ArrowDown (suggestions) moved focus: ${JSON.stringify(s)}`);
      assert.ok(s.ad && s.ad.startsWith("sug"), `ArrowDown (suggestions) did not mark an option: ${JSON.stringify(s)}`);
      assert.equal(s.listOpen, true, "ArrowDown (suggestions) closed the list");
      await page.keyboard.press("ArrowUp"); s = await box();
      assert.equal(s.id, "code", `ArrowUp (suggestions) moved focus: ${JSON.stringify(s)}`);
      assert.equal(s.listOpen, true, "ArrowUp (suggestions) closed the list");
      assert.equal(s.sugOpen, true, "setup: suggestions not open before Escape");
      await page.keyboard.press("Escape"); s = await box();
      assert.equal(s.sugOpen, false, "first Escape did not close suggestions");
      assert.equal(s.listOpen, true, "first Escape closed the list");
      assert.equal(s.id, "code", `first Escape moved focus: ${JSON.stringify(s)}`);
      await page.keyboard.press("Escape"); s = await box();
      assert.equal(s.listOpen, false, "second Escape did not close the list");
      assert.equal(s.id, "qlistBtn", `second Escape focus ${s.id} != qlistBtn`);
      await openList(page);
      await page.fill("#code", "zzzz no match");
      await page.waitForFunction(() => document.querySelector("#codeSug").hidden, null, { timeout: 4000 });
      await page.keyboard.press("Escape"); s = await box();
      assert.equal(s.listOpen, false, "Escape without suggestions did not close the list");
      assert.equal(s.id, "qlistBtn", `Escape without suggestions focus ${s.id} != qlistBtn`);
    } finally { await ctx.close(); }
  });

  await step("multi-part rows: open rows say N wrong, tries left (units + bare server marks), never 1 left; really out still says No tries left", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4U");
      await anyOpened(page, /^CALC1_U/);
      await seedDone(page, MULTI_RECS);
      await page.reload(); await anyOpened(page, /^CALC1_U/);
      await gotoBank(page, "BANK_C4U", "CALC1_U", 5);
      await openList(page);
      const s = await inspect(page);
      assert.equal(s.nLi, 5, "multi bank row count changed");
      for (const [code, re, nX] of [["CALC1_U001", /\. 1 wrong, tries left\.$/, 1], ["CALC1_U002", /\. 2 wrong, tries left\.$/, 2]]) {
        const r = rowOf(s, code);
        assert.ok(r, `multi row ${code} missing`);
        assert.equal(r.gone, false, `${code}: open multi row is crossed out/dim`);
        assert.equal(r.nX, nX, `${code}: X count ${r.nX} != ${nX}`);
        assert.equal(r.mkLeft, null, `${code}: open multi row shows "1 left" badge (${JSON.stringify(r.mkLeft)})`);
        assert.ok(!/1 left|No tries left/i.test(r.mk?.text || ""), `${code}: visible mark text says tries: ${JSON.stringify(r.mk?.text)}`);
        assert.match(r.label, re, `${code}: spoken label ${JSON.stringify(r.label)}`);
      }
      const fresh = rowOf(s, "CALC1_U005");
      assert.ok(fresh && !fresh.gone && fresh.nX === 0 && fresh.mkLeft === null, `CALC1_U005 (x=0) changed: ${JSON.stringify(fresh)}`);
      assert.equal(fresh.label, "5. Multi none wrong.", "CALC1_U005 (x=0) label not as today");
      for (const [code, units] of [["CALC1_U003", true], ["CALC1_U004", false]]) {
        const r = rowOf(s, code);
        assert.ok(r, `multi out row ${code} missing`);
        assert.equal(r.gone, true, `${code}: truly out multi row not .gone (${units ? "units" : "bare server"} shape)`);
        assert.equal(r.mkLeft, null, `${code}: truly out row shows a 1 left badge`);
        assert.equal(r.nX, 4, `${code}: truly out row should show 4 X`);
        assert.match(r.label, /\. No tries left\.$/, `${code}: truly out spoken label ${JSON.stringify(r.label)}`);
      }
      const visible = await page.$$eval("#qlist ol a", as => as.map(a => ({ href: a.getAttribute("href"), text: a.textContent })));
      for (const v of visible) assert.ok(!/1 left|No tries left/i.test(v.text), `${v.href}: visible row text claims tries: ${JSON.stringify(v.text)}`);
    } finally { await ctx.close(); }
  });

  await step("1100/1280/1440 x N=7,30,31,142,300,500,1000: fit rule, tabs one line uncut, 3 cols, aligned, no borders, 142@1280 5 groups no scroll", async () => {
    for (const [w, h] of [[1100, 800], [1280, 800], [1440, 900]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + "/?ui=v7#BANK_C47");
        await anyOpened(page, /^CALC1_Q/);
        await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
        for (const cfg of BANKS_CFG) {
          const label = `${w}x${h} N=${cfg.n}`;
          await gotoBank(page, cfg.bank, `CALC1_${cfg.pre}`, cfg.n);
          await openList(page);
          const s = await inspect(page);
          const exp = await expectedSize(page, cfg.n);
          assert.equal(s.open && s.qlOpen, true, `${label}: list did not open`);
          assertNoSearch(s, label);
          assertWideHeader(s, label);
          assertBorders(s, label);
          assert.equal(s.qlMaxW, "none", `${label}: panel max-width ${s.qlMaxW} != none`);
          assertListOnTiles(s, label);
          assert.ok(s.ql.b <= s.ih + 1, `${label}: panel bottom ${s.ql.b} > viewport ${s.ih}`);
          assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < parseFloat(qnRem(cfg.n)), `${label}: --qn-w ${s.olStyleQnw}, expected a tight rem column under ${qnRem(cfg.n)}`);
          const maxH = s.qlMaxH === "none" ? Infinity : parseFloat(s.qlMaxH);
          assert.ok(maxH >= s.ih - s.ql.t - 64, `${label}: qlist max-height ${s.qlMaxH} is still capped (top ${s.ql.t}, viewport ${s.ih})`);
          if (cfg.n <= 30) {
            assert.equal(s.qgHidden, true, `${label}: groups should be hidden for N<=30`);
            assert.equal(s.nTabs, 0, `${label}: tabs built for N<=30`);
            assert.equal(exp, 0, `${label}: expectedSize should be 0 for N<=30`);
            assert.equal(s.nVisLi, cfg.n, `${label}: all rows should be visible`);
            assert.equal(s.rows.filter(r => r.vis).length, cfg.n, `${label}: visible row links`);
            assertNoNestedScroll(s, label, { scrolls: false });
          } else {
            assert.ok(exp > 0, `${label}: no candidate group size fits`);
            const labs = labelsFor(cfg.n, exp);
            assertGroupsFit(s, label, labs, exp);
            const g = Math.floor(0 / exp);
            assert.ok(s.tabs[g].on && s.tabs[g].here && s.tabs[g].cur && s.tabs[g].sel === "true", `${label}: tab 0 not open/current/selected`);
            assert.equal(s.tabs[g].tabIndex, 0, `${label}: open tab tabindex`);
            assert.equal(s.nVisLi, Math.min(cfg.n, exp), `${label}: group rows`);
          }
          const cols = assertThreeCols(s, label);
          const vis = s.rows.filter(r => r.vis);
          assert.equal(vis.length, s.nVisLi, `${label}: visible row links != visible li`);
          for (let k = 0; k < vis.length; k++) assert.equal(vis[k].qn.text, String(k + 1), `${label}: row ${k} number`);
          for (const r of vis) {
            assert.ok(r.rect.h >= 3 * s.rootFs - 0.75, `${label}: row ${r.href} h ${r.rect.h} < 3rem`);
            assert.ok(Math.abs(r.qn.w - qnColW(s, r)) <= 0.75, `${label}: number col ${r.qn.w} != ${r.cur ? "--qn-w + .4375rem" : "--qn-w"} (${qnColW(s, r)}px)`);
            assert.equal(r.qn.align, "right", `${label}: number not right-aligned`);
            assertRowStyle(r, label, s.rootFs);
          }
          assertAligned(vis, label);
          assertStaticRows(s, label);
          if (cfg.n === 142 && w === 1280) {
            assert.deepEqual(s.tabs.map(t => t.text), ["1\u201330", "31\u201360", "61\u201390", "91\u2013120", "121\u2013142"], "142@1280 labels");
            assert.equal(s.tabs.length, 5, "142@1280 should have 5 groups");
            assert.equal(s.nVisLi, 30, "142@1280 group 1 should show 30 rows");
            assert.equal(cols.length, 3, "142@1280 group 1 should be 3 columns");
            assert.equal(new Set(vis.map(r => Math.round(r.rect.t))).size, 10, "142@1280 group 1 should be 10 rows x 3 cols");
            assertNoNestedScroll(s, "142@1280", { scrolls: false });
            assert.ok(s.qlScroll[0] <= s.qlScroll[1] + 1, `142@1280 must not scroll (${s.qlScroll})`);
          }
          assertTightNumbers(s, label);
          if (cfg.n > 30) {
            await page.click(`.qgrp[data-g="${s.nTabs - 1}"]`); await raf(page);
            const last = await inspect(page);
            assertTightNumbers(last, `${label} last group`);
          }
          await closeList(page);
        }
      } finally { await ctx.close(); }
    }
  });

  await step("1280x800 groups: 31=2x30, 142=5x30, 300=6x50, 500=5x100, 1000=5x200; click last tab stays open; number col rem", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C431");
      await anyOpened(page, /^CALC1_D/);
      await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
      for (const cfg of [
        { bank: "BANK_C431", pre: "D", n: 31, size: 30, groups: 2 },
        { bank: "BANK_C4142", pre: "H", n: 142, size: 30, groups: 5 },
        { bank: "BANK_C4300", pre: "M", n: 300, size: 50, groups: 6 },
        { bank: "BANK_C4500", pre: "N", n: 500, size: 100, groups: 5 },
        { bank: "BANK_C4K", pre: "G", n: 1000, size: 200, groups: 5 },
      ]) {
        const label = `N=${cfg.n}`;
        await gotoBank(page, cfg.bank, `CALC1_${cfg.pre}`, cfg.n);
        await openList(page);
        let s = await inspect(page);
        assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < parseFloat(qnRem(cfg.n)), `${label}: --qn-w ${s.olStyleQnw}, expected a tight rem column under ${qnRem(cfg.n)}`);
        const labs = labelsFor(cfg.n, cfg.size);
        assert.equal(labs.length, cfg.groups, `${label}: fixture labels`);
        assertGroupsFit(s, label, labs, cfg.size);
        assert.equal(s.nVisLi, cfg.size, `${label}: first group rows`);
        for (const r of s.rows.filter(r => r.vis)) assert.ok(Math.abs(r.qn.w - qnColW(s, r)) <= 0.75, `${label}: number col ${r.qn.w} != ${r.cur ? "--qn-w + .4375rem" : "--qn-w"} (${qnColW(s, r)}px)`);
        assertAligned(s.rows.filter(r => r.vis), label);
        assertTightNumbers(s, label);
        assertStaticRows(s, label);
        assert.ok(s.cur.rect.t >= s.ql.t - 1 && s.cur.rect.b <= s.ql.b + 1, `${label}: current row not in view after open`);
        assertNoNestedScroll(s, label);
        await page.click(`.qgrp[data-g="${cfg.groups - 1}"]`); await raf(page);
        s = await inspect(page);
        const lastN = cfg.n - (cfg.groups - 1) * cfg.size;
        assert.equal(s.open && s.qlOpen, true, `${label}: clicking last tab closed the list`);
        assert.ok(s.tabs.at(-1).on && s.tabs.at(-1).sel === "true" && s.tabs.at(-1).tabIndex === 0, `${label}: last tab not open`);
        assert.ok(s.tabs[0].here && s.tabs[0].cur && s.tabs[0].sel === "false", `${label}: tab 0 should be .here/.cur`);
        assert.equal(s.tabs.at(-1).bg, TABON, `${label}: last tab selected bg`);
        assert.equal(s.nVisLi, lastN, `${label}: last group rows`);
        const vis = s.rows.filter(r => r.vis);
        assert.equal(vis[0].qn.text, String(cfg.n - lastN + 1), `${label}: last group first row`);
        assert.equal(vis.at(-1).qn.text, String(cfg.n), `${label}: last group last row`);
        assertAligned(vis, label + " last");
        assertTightNumbers(s, label + " last");
        assertStaticRows(s, label + " last");
        assertNoNestedScroll(s, label + " last");
        await closeList(page);
      }
    } finally { await ctx.close(); }
  });

  await step("1280x800: opening the list switches to the current question's group (H100 -> 91-120), current row in view", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4142");
      await anyOpened(page, /^CALC1_H/);
      await page.evaluate(() => { location.hash = "#CALC1_H100"; });
      await opened(page, "CALC1_H100");
      await openList(page);
      const s = await inspect(page);
      assertNoSearch(s, "H100");
      assertWideHeader(s, "H100");
      assert.equal(s.entryInQhead, true, "#entry not in .qlhead on wide open");
      assert.deepEqual(s.tabs.map(t => t.text), ["1\u201330", "31\u201360", "61\u201390", "91\u2013120", "121\u2013142"], "tabs for 142");
      assert.ok(s.tabs[3].on && s.tabs[3].here && s.tabs[3].cur && s.tabs[3].sel === "true" && s.tabs[3].tabIndex === 0, `.on/.here/.cur/sel should be tab 3 (91-120), got ${JSON.stringify(s.tabs.map(t => [t.text, t.on, t.here, t.cur, t.sel]))}`);
      assert.equal(s.tabs[3].bg, TABON, "current group tab selected bg");
      assert.equal(s.tabs[3].color, BRIGHT, "current group tab not bright");
      assert.equal(s.tabs[1].color, DIM, "other group tab not dim");
      assert.equal(s.tabs[1].tabIndex, -1, "other tab tabindex");
      assert.equal(s.nVisLi, 30, "group 3 should show 30 rows");
      const vis = s.rows.filter(r => r.vis);
      assert.equal(vis[0].qn.text, "91", "group 3 first row"); assert.equal(vis.at(-1).qn.text, "120", "group 3 last row");
      assert.equal(s.cur.href, "#CALC1_H100", "current row is not H100");
      assert.ok(s.cur.rect.t >= s.ql.t - 1 && s.cur.rect.b <= s.ql.b + 1, `current row not in view: row ${JSON.stringify(s.cur.rect)} panel ${JSON.stringify(s.ql)}`);
      assertThreeCols(s, "H100");
      assertAligned(vis, "H100");
      assertNoNestedScroll(s, "142 group 3", { scrolls: false });
    } finally { await ctx.close(); }
  });

  await step("1280x800: Next into another group switches the active group (reopening the list shows the new group)", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    await ctx.addInitScript(s => { try { if (!localStorage.getItem("stem-q-BANK_C4142")) localStorage.setItem("stem-q-BANK_C4142", JSON.stringify({ v: 1, salt: s, pos: 0, seen: {}, hist: [], at: -1 })); } catch { /* blocked */ } }, SALT);
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4142");
      await opened(page, "CALC1_H001");
      await openList(page);
      let s = await inspect(page);
      assert.ok(s.tabs[0].on && s.tabs[0].here && s.tabs[0].cur && s.tabs[0].sel === "true", "before Next: tab 0 should be open/current");
      const want = nextOf(SALT), idx = CODES142.indexOf(want);
      assert.ok(idx >= 30 && idx < 60, `fixture salt did not land in group 1 (${want}, idx ${idx})`);
      await page.click("#qnext");
      await opened(page, want);
      assert.equal(await page.evaluate(() => document.querySelector("#qlist").hidden), true, "Next should close the list");
      await openList(page);
      s = await inspect(page);
      const g = Math.floor(idx / 30);
      assert.ok(s.tabs[g].on && s.tabs[g].here && s.tabs[g].cur && s.tabs[g].sel === "true" && s.tabs[g].tabIndex === 0, `after Next (${want}, group ${g}): .on/.here/.cur/sel should be tab ${g}, got ${JSON.stringify(s.tabs.map(t => [t.text, t.on, t.here, t.cur, t.sel, t.tabIndex]))}`);
      assert.equal(s.tabs[g].bg, TABON, "new group tab selected bg");
      assert.equal(s.nVisLi, 30, "the new group should show 30 rows");
      const vis = s.rows.filter(r => r.vis);
      assert.equal(vis[0].qn.text, String(g * 30 + 1), "new group first row"); assert.equal(vis.at(-1).qn.text, String(g * 30 + 30), "new group last row");
      assert.equal(s.cur.href, "#" + want, "current row is not the Next question");
      assert.ok(s.cur.rect.t >= s.ql.t - 1 && s.cur.rect.b <= s.ql.b + 1, "Next question row not in view after open");
    } finally { await ctx.close(); }
  });

  await step("resize 1280 -> 390 hides groups and shows all 142 rows (entry back in dock, fade), resize back restores 5 groups/3 cols", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4142");
      await anyOpened(page, /^CALC1_H/);
      await openList(page);
      await page.click('.qgrp[data-g="2"]'); await raf(page);
      let s = await inspect(page);
      assert.equal(s.nVisLi, 30, "group 2 should show 30 rows before the resize");
      assert.equal(s.entryInQhead, true, "entry should be in .qlhead before the resize");
      const qnBefore = s.olStyleQnw;
      assert.ok(/^[\d.]+rem$/.test(qnBefore) && parseFloat(qnBefore) < 3.25, `1280 before resize: --qn-w ${qnBefore}, expected a tight rem column`);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.querySelector("#qGroups").hidden && !document.querySelector("#qlist").hidden
        && [...document.querySelectorAll("#qlist ol > li")].filter(li => !li.hidden).length === 142
        && document.querySelector("#entry").parentElement.id === "dock", null, { timeout: 5000 });
      await raf(page);
      s = await inspect(page);
      assert.equal(s.dockBottom, true, "390 after resize is not dock-bottom");
      assert.equal(s.qgHidden, true, "#qGroups still visible at 390");
      assert.equal(s.qheadDisplay, "none", "phone .qlhead should be hidden");
      assert.equal(s.nVisLi, 142, "all 142 rows should show at 390");
      assert.equal(s.rows.filter(r => r.vis).every(r => r.qt.ws === "normal" && r.qt.ov === "visible" && r.qt.sw <= r.qt.cw + 1), true, "titles should wrap never cut at 390 after resize");
      assert.equal(s.entryParentId, "dock", "#entry did not return to .dock at 390");
      assert.ok(s.ql.l >= -1 && s.ql.r <= 391, `panel outside the 390 viewport: ${JSON.stringify(s.ql)}`);
      assert.equal(s.docOverflow, false, `page overflows horizontally at 390: ${s.docSW} > ${s.iw}`);
      assert.equal(s.cur.href, "#" + CODES142[0], "current row changed across resize");
      assertPhonePanel(s, "390 after resize");
      assertFade(s, "390 after resize", true);
      assertStaticRows(s, "390 after resize");
      assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < 3.25, `390 after resize: --qn-w ${s.olStyleQnw}, expected a tight rem column`);
      assertTightNumbers(s, "390 after resize");

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForFunction(() => !document.querySelector("#qGroups").hidden && document.querySelectorAll("#qGroups .qgrp").length === 5
        && document.querySelector("#entry").parentElement.id !== "dock" && !!document.querySelector("#qlist .qlhead #entry"), null, { timeout: 5000 });
      await raf(page);
      s = await inspect(page);
      assert.equal(s.dockBottom, false, "1280 after resize is not wide desktop");
      assert.equal(s.nTabs, 5, "5 group tabs should come back");
      assert.deepEqual(s.tabs.map(t => t.text), ["1\u201330", "31\u201360", "61\u201390", "91\u2013120", "121\u2013142"], "tabs after resize back");
      assertGroupsFit(s, "resize back", ["1\u201330", "31\u201360", "61\u201390", "91\u2013120", "121\u2013142"], 30);
      assert.equal(s.nVisLi, 30, "a 30-row group should show after resize back");
      assert.equal(s.rows.filter(r => r.vis).every(r => r.qt.ws === "nowrap" && r.qt.ov === "hidden" && r.qt.to === "ellipsis"), true, "titles should be nowrap/ellipsis at 1280 after resize");
      assert.ok(s.tabs[0].cur && s.tabs[0].here, "tab 0 should keep .cur/.here after resize back");
      assert.equal(s.tabs.filter(t => t.on && t.sel === "true" && t.tabIndex === 0).length, 1, "exactly one open tab after resize back");
      assert.equal(s.entryInQhead, true, "#entry did not return into .qlhead at 1280");
      assertWideHeader(s, "resize back");
      assertThreeCols(s, "resize back");
      assertAligned(s.rows.filter(r => r.vis), "resize back");
      assert.ok(/^[\d.]+rem$/.test(s.olStyleQnw) && parseFloat(s.olStyleQnw) < 3.25, `1280 after resize: --qn-w ${s.olStyleQnw}, expected a tight rem column`);
      for (const r of s.rows.filter(r => r.vis)) assert.ok(Math.abs(r.qn.w - qnColW(s, r)) <= 0.6, `1280 after resize: number col ${r.qn.w} != ${r.cur ? "--qn-w + .4375rem" : "--qn-w"} (${qnColW(s, r)}px)`);
      assertTightNumbers(s, "resize back");
      assertNoNestedScroll(s, "resize back", { scrolls: false });
      await page.click(`.qgrp[data-g="${s.nTabs - 1}"]`); await raf(page);
      const last = await inspect(page);
      assertTightNumbers(last, "resize back last group");
    } finally { await ctx.close(); }
  });

  await step("1280x800 twin tree: letters weight 500, chevron right end after marks (qrow anchor then chev; qkn label then chev), a/b on root number/title line", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => { try { localStorage.setItem("stem-q-BANK_C4T", JSON.stringify({ v: 1, salt: "s", pos: 2, seen: { CALC1_T01A: { n: 1, f: 1 }, CALC1_T01B: { n: 1, f: 2 } }, hist: [], at: -1 })); } catch { /* blocked */ } });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=v7#BANK_C4T");
      await opened(page, "CALC1_T01");
      await seedDone(page, { "s:CALC1_T01A": rec(1, "open") });
      await page.reload(); await opened(page, "CALC1_T01");
      await openList(page);
      const s = await inspect(page);
      assertNoSearch(s, "twins");
      assert.equal(await page.evaluate(() => !!document.querySelector("#qlist ol.qtree")), true, "twin bank did not render ol.qtree");
      const root = rowOf(s, "CALC1_T01"), a = rowOf(s, "CALC1_T01A"), b = rowOf(s, "CALC1_T01B");
      assert.ok(root && a && b, "tree rows missing: " + JSON.stringify(s.rows.map(r => r.href)));
      assert.equal(root.qn.text, "1", "root number"); assert.equal(a.qn.text, "a", "leaf a letter"); assert.equal(b.qn.text, "b", "leaf b letter");
      const tree = await page.evaluate(() => {
        const q = s => document.querySelector(s), cs = e => getComputedStyle(e);
        const R = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), t: +b.top.toFixed(2), b: +b.bottom.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; };
        const rootLi = q('#qlist a[href="#CALC1_T01"]').closest("li"), qrow = rootLi.querySelector(":scope > .qrow"), anchor = qrow.querySelector(":scope > a"), chev = qrow.querySelector(":scope > .qchev");
        const kns = [...rootLi.querySelectorAll(":scope > .qkids > .qkind > .qkn")];
        const qkn = kns.find(k => k.querySelector(".qkt")?.textContent === "Variants") || kns[0];
        const qkt = qkn ? qkn.querySelector(".qkt") : null, kchev = qkn ? qkn.querySelector(":scope > .qchev") : null;
        const rootMk = anchor.querySelector(".mk"), rootQn = anchor.querySelector(".qn"), rootQt = anchor.querySelector(".qt");
        const leafA = q('#qlist a[href="#CALC1_T01A"]'), leafB = q('#qlist a[href="#CALC1_T01B"]');
        const qaA = leafA.querySelector(".qa"), qaB = leafB.querySelector(".qa");
        const ol = q("#qlist ol"), qkids = rootLi.querySelector(":scope > .qkids");
        return {
          kindLabels: kns.map(k => k.querySelector(".qkt")?.textContent),
          qrowChildren: [...qrow.children].map(e => e.tagName + "." + (e.className.baseVal ?? e.className)),
          anchorFirst: qrow.children[0] === anchor, chevSecond: qrow.children[1] === chev,
          qknChildren: qkn ? [...qkn.children].map(e => e.tagName + "." + (e.className.baseVal ?? e.className)) : [],
          ktFirst: !!qkn && qkn.children[0] === qkt, kchevSecond: !!qkn && qkn.children[1] === kchev,
          qrow: R(qrow), anchor: R(anchor), chev: R(chev), mk: rootMk ? R(rootMk) : null, mkText: rootMk ? rootMk.textContent : null,
          qkn: R(qkn), qkt: R(qkt), qktText: qkt?.textContent, qktColor: qkt ? cs(qkt).color : null, qktW: qkt ? cs(qkt).fontWeight : null, qktVisible: !!qkt && qkt.getBoundingClientRect().height > 0 && cs(qkt).display !== "none",
          kchev: R(kchev), kchevColor: kchev ? cs(kchev).color : null, chevColor: cs(chev).color,
          qaA: { w: R(qaA).w, weight: cs(qaA).fontWeight, color: cs(qaA).color, r: R(qaA).r }, qaB: { w: R(qaB).w, weight: cs(qaB).fontWeight, color: cs(qaB).color, r: R(qaB).r },
          rootQn: { r: R(rootQn).r, w: R(rootQn).w }, rootQt: { l: R(rootQt).l },
          leafAQt: { l: R(leafA.querySelector(".qt")).l }, leafBQt: { l: R(leafB.querySelector(".qt")).l },
          leafAR: R(leafA), leafBR: R(leafB),
          rootRowBg: cs(qrow).backgroundColor, rootACur: anchor.hasAttribute("aria-current"),
          olQnw: ol.style.getPropertyValue("--qn-w"), qkidsMl: parseFloat(cs(qkids).marginLeft), rootFs: parseFloat(cs(document.documentElement).fontSize),
        };
      });
      assert.equal(tree.anchorFirst, true, `root .qrow children order: ${JSON.stringify(tree.qrowChildren)} (want anchor then chev)`);
      assert.equal(tree.chevSecond, true, `root .qrow children order: ${JSON.stringify(tree.qrowChildren)} (want anchor then chev)`);
      assert.ok(tree.kindLabels.includes("Variants") && tree.kindLabels.includes("Signs"), `kind labels ${JSON.stringify(tree.kindLabels)} missing Variants/Signs`);
      assert.equal(tree.ktFirst, true, `kind .qkn children order: ${JSON.stringify(tree.qknChildren)} (want kind label then chev)`);
      assert.equal(tree.kchevSecond, true, `kind .qkn children order: ${JSON.stringify(tree.qknChildren)} (want kind label then chev)`);
      assert.equal(tree.qktText, "Variants", `kind label text ${JSON.stringify(tree.qktText)}`);
      assert.equal(tree.qktVisible, true, "kind label is not visible");
      assert.equal(tree.qktColor, DIM, `kind label colour ${tree.qktColor} != dim ${DIM}`);
      assert.equal(tree.qktW, "600", `kind label weight ${tree.qktW} != 600`);
      assert.ok(tree.mk && /1 left/.test(tree.mkText), `root family mark missing: ${JSON.stringify(tree.mkText)}`);
      assert.ok(tree.chev.l >= tree.mk.r - 0.5, `chevron is not after the marks (chev.l ${tree.chev.l} < mk.r ${tree.mk.r})`);
      assert.ok(tree.chev.r >= tree.qrow.r - 1.5, `root chevron is not at the right end (${tree.chev.r} vs row ${tree.qrow.r})`);
      assert.ok(tree.anchor.r <= tree.chev.l + 1, `root anchor overlaps chevron (${tree.anchor.r} > ${tree.chev.l})`);
      assert.ok(tree.kchev.r >= tree.qkn.r - 1.5, `kind chevron is not at the right end (${tree.kchev.r} vs ${tree.qkn.r})`);
      assert.ok(tree.qkt.r <= tree.kchev.l + 0.5, `kind label overlaps chevron (${tree.qkt.r} > ${tree.kchev.l})`);
      assert.equal(tree.chevColor, DIM, `chevron icon colour ${tree.chevColor} != dim ${DIM}`);
      assert.equal(tree.kchevColor, DIM, `kind chevron icon colour ${tree.kchevColor} != dim ${DIM}`);
      assert.equal(tree.qaA.weight, "500", `twin letter a weight ${tree.qaA.weight} != 500`);
      assert.equal(tree.qaB.weight, "500", `twin letter b weight ${tree.qaB.weight} != 500`);
      const indent = tree.qkidsMl, qnw = parseFloat(tree.olQnw) * tree.rootFs;
      assert.ok(Math.abs(tree.qaA.w - (qnw - indent)) <= 0.75, `leaf a .qa width ${tree.qaA.w} != --qn-w ${qnw} - --qt-ind ${indent}`);
      assert.ok(Math.abs(tree.qaB.w - (qnw - indent)) <= 0.75, `leaf b .qa width ${tree.qaB.w} != --qn-w ${qnw} - --qt-ind ${indent}`);
      assert.ok(Math.abs(tree.qaA.r - tree.rootQn.r) <= 0.55, `leaf a right edge ${tree.qaA.r} != root number right edge ${tree.rootQn.r}`);
      assert.ok(Math.abs(tree.qaB.r - tree.rootQn.r) <= 0.55, `leaf b right edge ${tree.qaB.r} != root number right edge ${tree.rootQn.r}`);
      assert.ok(Math.abs(tree.leafAQt.l - tree.rootQt.l) <= 0.55, `leaf a title left ${tree.leafAQt.l} != root title left ${tree.rootQt.l}`);
      assert.ok(Math.abs(tree.leafBQt.l - tree.rootQt.l) <= 0.55, `leaf b title left ${tree.leafBQt.l} != root title left ${tree.rootQt.l}`);
      assert.equal(tree.rootACur, true, "root anchor not aria-current");
      assert.equal(r3(tree.rootRowBg), FILL, `root current .qrow fill ${tree.rootRowBg} != ${FILL}`);
      assert.equal(root.qt.ws, "nowrap", "tree root title not nowrap on wide");
      assert.equal(a.qt.ws, "nowrap", "tree leaf title not nowrap on wide");
      for (const [name, r] of [["leaf a", tree.leafAR], ["leaf b", tree.leafBR], ["kind", tree.qkn]]) assert.ok(r && r.h >= 3 * s.rootFs - 0.75, `tree ${name} row shorter than 3rem (${r?.h})`);
      assert.ok(tree.qrow.h >= 3 * s.rootFs - 0.75, `tree root .qrow shorter than 3rem (${tree.qrow.h})`);
      assertStaticRows(s, "twin tree");
      assertNoNestedScroll(s, "twin tree", { scrolls: false });
    } finally { await ctx.close(); }
  });

  await step("flag off 1280x800: no .qlhead / #qGroups / #qSearch / .qsearch, #entry stays in .dock, no --qn-w", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await ctx.newPage();
    try {
      await page.goto(BASE + "/?ui=off#BANK_C4A");
      await anyOpened(page, /^CALC1_A/);
      await openList(page);
      const f = await page.evaluate(() => ({
        ui: document.documentElement.classList.contains("ui-v7"), qlhead: !!document.querySelector("#qlist .qlhead"),
        search: !!document.querySelector("#qSearch") || !!document.querySelector(".qsearch"), groups: !!document.querySelector("#qGroups"),
        qnw: document.querySelector("#qlist ol").style.getPropertyValue("--qn-w"),
        entryParent: document.querySelector("#entry").parentElement.id, nLi: document.querySelectorAll("#qlist ol > li").length,
        curBg: getComputedStyle(document.querySelector("#qlist a[aria-current]")).backgroundColor }));
      assert.equal(f.ui, false, "ui-v7 is on without ?ui=v7");
      assert.equal(f.qlhead, false, "flag off built .qlhead"); assert.equal(f.search, false, "flag off built a search field"); assert.equal(f.groups, false, "flag off built #qGroups");
      assert.equal(f.qnw, "", "flag off set --qn-w"); assert.equal(f.entryParent, "dock", "flag off moved #entry"); assert.equal(f.nLi, 40, "flag off row count");
      assert.notEqual(r3(f.curBg), FILL, "flag off got the v7 current fill");
    } finally { await ctx.close(); }
  });

  if (SHOTS) await step("933-after shots: open list with a multi-part row at 390 and 1280", async () => {
    for (const [w, h, name] of [[390, 844, "933-after-390.png"], [1280, 800, "933-after-1280.png"]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", ...(w === 390 ? { hasTouch: true, isMobile: true } : {}) });
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + "/?ui=v7#BANK_C4U");
        await anyOpened(page, /^CALC1_U/);
        await seedDone(page, MULTI_RECS);
        await page.reload(); await anyOpened(page, /^CALC1_U/);
        await gotoBank(page, "BANK_C4U", "CALC1_U", 5);
        await page.evaluate(() => { location.hash = "#CALC1_U001"; });
        await opened(page, "CALC1_U001");
        await page.click("#qlistBtn");
        await listOpen(page); await raf(page);
        const s = await inspect(page);
        const r = rowOf(s, "CALC1_U001");
        assert.ok(r && r.vis, `933 shot ${name}: multi row not visible`);
        assert.equal(r.mkLeft, null, `933 shot ${name}: multi row shows 1 left`);
        await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await raf(page);
        const path = join(SHOTS, name);
        await page.screenshot({ path });
        assert.ok(existsSync(path) && statSync(path).size > 2000, `933 shot ${name} missing/empty`);
      } finally { await ctx.close(); }
    }
  });

  if (SHOTS) await step("shots by mouse click (no focus ring): 390x844 142 top (fade), twins, long title whole, 142 scrolled to end (no fade)", async () => {
    const want = [];
    for (const spec of [
      { name: "c4a-r3-390-142.png", bank: "BANK_C4142", re: /^CALC1_H001$/, check: async (page, s) => {
        assert.equal(s.dockBottom, true, "142 shot: not phone layout");
        assertPhonePanel(s, "142 shot");
        assert.equal(s.nLi, 142, "142 shot row count");
        assert.equal(s.nVisLi, 142, "142 shot visible rows");
        assert.equal(s.qlScrollTop, 0, `142 shot should be at the top (scrollTop ${s.qlScrollTop})`);
        assertFade(s, "142 shot top", true);
      } },
      { name: "c4a-r3-390-twins.png", bank: "BANK_C4T", re: /^CALC1_T01$/, seedTwin: true, check: async (page, s) => {
        assert.equal(s.dockBottom, true, "twins shot: not phone layout");
        assertPhonePanel(s, "twins shot");
        const t = await page.evaluate(() => { const ks = [...document.querySelectorAll("#qlist .qkt")]; const v = ks.find(k => k.textContent === "Variants"); return { labels: ks.map(k => k.textContent), vVis: !!v && v.getBoundingClientRect().height > 0 && getComputedStyle(v).display !== "none", a: !!document.querySelector('#qlist a[href="#CALC1_T01A"]'), b: !!document.querySelector('#qlist a[href="#CALC1_T01B"]') }; });
        assert.ok(t.labels.includes("Variants"), "twins shot missing kind label Variants"); assert.equal(t.vVis, true, "twins shot kind label hidden"); assert.ok(t.a && t.b, "twins shot missing leaves a/b");
      } },
      { name: "c4a-r3-390-long.png", bank: "BANK_C4A", re: /^CALC1_A001$/, check: async (page, s) => {
        assert.equal(s.dockBottom, true, "long shot: not phone layout");
        assertPhonePanel(s, "long shot");
        const r = rowOf(s, "CALC1_A001");
        assert.ok(r && r.vis, "long shot missing A001 row");
        assert.equal(r.qt.text, LONG, `long shot title not whole: ${JSON.stringify(r.qt.text)}`);
        assert.equal(r.qt.ws, "normal", "phone long shot title not wrapping");
        assert.equal(r.qt.ov, "visible", "phone long shot title not overflow visible");
        assert.equal(r.qt.to, "clip", "phone long shot title text-overflow not clip");
        assert.ok(r.qt.h > r.qt.lh * 1.5 && r.rect.h > 60, `phone long shot title not wrapped: .qt ${r.qt.h}px row ${r.rect.h}px`);
        assert.ok(r.qt.sw <= r.qt.cw + 1, "phone long shot title cut");
      } },
      { name: "c4a-r3-390-142-end.png", bank: "BANK_C4142", re: /^CALC1_H001$/, scrollEnd: true, check: async (page, s) => {
        assert.equal(s.dockBottom, true, "142 end shot: not phone layout");
        assertPhonePanel(s, "142 end shot");
        assert.equal(s.nVisLi, 142, "142 end shot visible rows");
        assert.ok(s.qlScrollTop + s.qlScroll[1] >= s.qlScroll[0] - 1, `142 end shot not scrolled to the end: ${s.qlScrollTop} + ${s.qlScroll[1]} < ${s.qlScroll[0]}`);
        assertFade(s, "142 end shot", false);
      } },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
      if (spec.seedTwin) await ctx.addInitScript(() => { try { if (!localStorage.getItem("stem-q-BANK_C4T")) localStorage.setItem("stem-q-BANK_C4T", JSON.stringify({ v: 1, salt: "s", pos: 2, seen: { CALC1_T01A: { n: 1, f: 1 }, CALC1_T01B: { n: 1, f: 2 } }, hist: [], at: -1 })); } catch { /* blocked */ } });
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + "/?ui=v7#" + spec.bank);
        await anyOpened(page, spec.re);
        await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
        await raf(page);
        await page.click("#qlistBtn");                                   // mouse click opens the list
        await listOpen(page);
        await raf(page);
        if (spec.scrollEnd) {
          await page.evaluate(() => { const q = document.querySelector("#qlist"); q.scrollTop = q.scrollHeight; });
          await page.waitForFunction(() => { const q = document.querySelector("#qlist"); return q.scrollTop + q.clientHeight >= q.scrollHeight - 1 && !q.classList.contains("fade-b"); }, null, { timeout: 4000 });
          await raf(page);
        }
        const s = await inspect(page);
        assert.equal(s.hasSearch, false, `${spec.name}: search field present`);
        await spec.check(page, s);
        await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await raf(page);
        const focus = await page.evaluate(() => ({ activeInList: !!(document.activeElement && document.activeElement.closest && document.activeElement.closest("#qlist")), fv: !!(document.activeElement && document.activeElement.matches && document.activeElement.matches(":focus-visible")), ring: document.querySelectorAll("#qlist :focus-visible").length }));
        assert.equal(focus.activeInList, false, `${spec.name}: an element inside #qlist still has focus`);
        assert.equal(focus.fv, false, `${spec.name}: focused element matches :focus-visible`);
        assert.equal(focus.ring, 0, `${spec.name}: focus-visible ring inside #qlist`);
        const path = join(SHOTS, spec.name);
        await page.screenshot({ path });
        assert.ok(existsSync(path) && statSync(path).size > 2000, `shot ${spec.name} missing/empty`);
        want.push(spec.name);
      } finally { await ctx.close(); }
    }
    assert.equal(want.length, 4, "expected 4 shots");
    console.log("     shots:", want.join(", "));
  });
} finally {
  if (browser) await browser.close();
  srv.kill();
  rmSync(TMP, { recursive: true, force: true });
}
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
