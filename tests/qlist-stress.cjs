// qlist-stress.cjs (C4a ROUND 3 / phone fixes): 22 amounts x 6 widths x 3 positions = 396 combinations of the ui-v7 question list.
// For each: a generated bank (CALC1_P0001..), load ?ui=v7, open the list at the first / middle / last question and check:
//   no page horizontal overflow; #qlist visible inside the viewport; no search field (#qSearch/.qsearch);
//   panel/code box borderless (0 borders, no inset hairline), panel bg #0d142a radius 1.5rem edges on top bar tile outer edges (no 54rem cap),
//   code box #02040d radius 1rem; wide header ONE row: #entry in .qlhead before #qGroups, upload 3rem no fill, code box 20rem x 3rem,
//   group well #02040d radius 1rem, equal flex tabs 2.5rem tall, open tab bg #28324f/aria-selected/.on, current group .here/.cur,
//   only open tab tabindex 0, labels not cut, tabs one line, fit rule k*(widest+1rem)+(k-1)*.25rem <= well-.5rem;
//   phone one-card panel: #entry header at top (--card, radius 1.5rem 1.5rem 0 0, padding .75rem .75rem .5rem 0, gap 0,
//   upload 2.75rem static beside a 3rem code well #02040d radius 1rem padding-left 1rem; upload meets code well), #qlist hangs off entry's bottom (same width/x,
//   radius 0 0 1.5rem 1.5rem, border 0, bg #0d142a), #dock transparent/no shadow; dynamic .fade-b + mask gradient ONLY while rows are
//   hidden below the fold (computed from scrollHeight/clientHeight/scrollTop; none when it fits or at the end);
//   3 columns wide (distinct row lefts = 3) / single column phone; rows min-height 3rem, 3-track grid, .75rem col-gap, baseline,
//   number/letter right edges aligned and titles left aligned per column, number col tight measured --qn-w (widest visible number
//   + .4375rem rounded), current row fill #102542 and flat number col .4375rem wider left, title weight 650,
//   number 1.56rem margin-block 0; visible rows = group chunk / all on phone; current row in view;
//   no positioned row element; no nested scroller; wide qlist free viewport height, 142@1280 no scroll; phone titles wrap never cut;
//   zero console/page errors.
//   node tests/qlist-stress.cjs [port]
const { createRequire } = require("node:module");
const { spawn } = require("node:child_process");
const { mkdirSync, mkdtempSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, dirname } = require("node:path");
const { pathToFileURL } = require("node:url");
const require_ = createRequire(__filename);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }

const ROOT = join(__dirname, "..");
const PORT = +(process.argv[2] || 8841), BASE = `http://localhost:${PORT}`;
const TMP = mkdtempSync(join(tmpdir(), "c4a-stress-")), BANKS = join(TMP, "banks");
mkdirSync(BANKS);
const AMOUNTS = process.env.STRESS_AMOUNTS ? process.env.STRESS_AMOUNTS.split(",").map(Number) : [1, 2, 3, 5, 7, 10, 20, 29, 30, 31, 40, 50, 100, 142, 150, 200, 250, 300, 500, 999, 1000, 1200];
const WIDTHS = process.env.STRESS_WIDTHS ? process.env.STRESS_WIDTHS.split(",").map(x => x.split("x").map(Number)) : [[390, 844], [768, 1024], [1100, 800], [1280, 800], [1440, 900], [1920, 1080]];
const POSITIONS = ["first", "middle", "last"];
const SIZES = [30, 50, 100, 150, 200, 250, 500];
const bankCode = i => "BANK_S" + String(i + 1).padStart(2, "0");
const codeOf = i => "CALC1_P" + String(i + 1).padStart(4, "0");
const codesFor = n => Array.from({ length: n }, (_, i) => codeOf(i));
for (let a = 0; a < AMOUNTS.length; a++) {
  const n = AMOUNTS[a];
  const problems = Array.from({ length: n }, (_, i) => ({
    code: codeOf(i), type: "num", answer: "2",
    title: i % 9 === 4 ? `Generated item ${i + 1}: a deliberately long title that should wrap on a phone and ellipsize on a wide desktop window` : `Generated item ${i + 1}`,
    body: [{ type: "text", md: `Item ${i + 1}: 1 + 1` }],
  }));
  writeFileSync(join(BANKS, bankCode(a) + ".json"), JSON.stringify({ v: 20261022, problems }));
}

/* One synchronous round trip per combo. Geometry (rects, scrollWidth) is read for every visible row; computed-style
   checks run on a sample that always includes first/last/current/longest-title/one-per-column rows (keeps 1200-row combos fast). */
const probe = () => {
  const q = s => document.querySelector(s), cs = e => getComputedStyle(e);
  if (q("#qlist").hidden) q("#qlistBtn").click();
  const R = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), t: +b.top.toFixed(2), b: +b.bottom.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; };
  const rng = e => { if (!e) return null; const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(); return { l: +b.left.toFixed(2), r: +b.right.toFixed(2), w: +b.width.toFixed(2) }; };
  const ql = q("#qlist"), ol = ql.querySelector("ol"), qlhead = ql.querySelector(".qlhead"), qg = q("#qGroups") || q(".qgs");
  const entry = q("#entry"), upload = q("#upload"), codeBox = q("#entry .code-box") || q(".code-box");
  const rootCs = cs(document.documentElement), rootFs = parseFloat(rootCs.fontSize);
  const wide = !document.documentElement.classList.contains("dock-bottom");
  const n = ol.children.length;
  const qlCs = cs(ql), olCs = cs(ol), qhCs = qlhead ? cs(qlhead) : null, qgCs = qg ? cs(qg) : null;
  const radii = c => [c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomRightRadius, c.borderBottomLeftRadius];
  const pads = c => [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft];
  const dockEl = q("#dock"), entryCs = entry ? cs(entry) : null, upCs = upload ? cs(upload) : null, cbCs = codeBox ? cs(codeBox) : null;
  const lis = [...ol.children];
  let nVisLi = 0;
  for (const li of lis) if (!li.hidden && li.getBoundingClientRect().height > 0) nVisLi++;
  const tabs = qg ? [...qg.querySelectorAll(".qgrp")].map(b => {
    const rg = document.createRange(); rg.selectNodeContents(b);
    const rgr = rg.getBoundingClientRect(), c = cs(b);
    return { text: b.textContent, on: b.classList.contains("on"), here: b.classList.contains("here"), cur: b.classList.contains("cur"), sel: b.getAttribute("aria-selected"), tabIndex: b.tabIndex, styleW: b.style.width, styleAttr: b.getAttribute("style") || "",
      rect: R(b), textL: +rgr.left.toFixed(2), textR: +rgr.right.toFixed(2), textW: +rgr.width.toFixed(2),
      color: c.color, bg: c.backgroundColor, ws: c.whiteSpace, fontW: c.fontWeight, fg: c.flexGrow, fb: c.flexBasis, minW: c.minWidth, h: c.height, radius: c.borderTopLeftRadius, padL: parseFloat(c.paddingLeft), padR: parseFloat(c.paddingRight), border: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth], sw: b.scrollWidth, cw: b.clientWidth };
  }) : [];
  /* SPEC2 group fit: k*(widest label + 1rem) + (k-1)*.25rem <= well width - .5rem; well = qlhead inner - entry - qlhead gap */
  let expectedSize = 0;
  const SIZES_P = [30, 50, 100, 150, 200, 250, 500];
  if (wide && n > 30 && qlhead && entry && entry.parentElement === qlhead) {
    const hr = qlhead.getBoundingClientRect(), hcs = cs(qlhead);
    const inner = hr.width - parseFloat(hcs.paddingLeft) - parseFloat(hcs.paddingRight) - parseFloat(hcs.borderLeftWidth) - parseFloat(hcs.borderRightWidth);
    const ew = entry.getBoundingClientRect().width;
    const gapH = hcs.columnGap && hcs.columnGap !== "normal" ? parseFloat(hcs.columnGap) : 0;
    const well = inner - ew - gapH;
    let c;
    const FONT = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "wordSpacing", "fontVariantNumeric"], font = e => Object.fromEntries(FONT.map(k => [k, cs(e)[k]]));   // copied while the button is in the page (a removed one reads empty); tabular digits count: labels full of 1s are wider with them
    if (tabs.length) c = font(qg.querySelector(".qgrp"));
    else { const b = document.createElement("button"); b.className = "qgrp"; b.textContent = "1"; b.style.cssText = "position:absolute;visibility:hidden;left:-9999px;top:0"; qg.appendChild(b); const hid = qg.hidden; qg.hidden = false; c = font(b); qg.hidden = hid; b.remove(); }
    const span = document.createElement("span");
    span.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;left:-9999px;top:0;pointer-events:none;";
    Object.assign(span.style, c);
    document.body.appendChild(span);
    if (!window.__qlW) window.__qlW = {};
    const cache = window.__qlW;
    for (const size of SIZES_P) {
      const gc = Math.ceil(n / size); let maxW = 0;
      for (let g = 0; g < gc; g++) {
        const s = g * size + 1, e = Math.min(n, s + size - 1), lab = s === e ? String(s) : `${s}\u2013${e}`;
        let w = cache[lab];
        if (w === undefined) { span.textContent = lab; w = span.getBoundingClientRect().width; cache[lab] = w; }
        if (w > maxW) maxW = w;
      }
      if (gc * (maxW + rootFs) + (gc - 1) * 0.25 * rootFs <= well - 0.5 * rootFs + 0.01) { expectedSize = size; break; }
    }
    span.remove();
  }
  const visRows = [], els = [];
  for (const a of ol.querySelectorAll("a")) {
    if (a.closest("li[hidden], ul[hidden]")) continue;
    const ab = a.getBoundingClientRect();
    if (!(ab.height > 0)) continue;
    const li = a.closest("ol > li"), qt = a.querySelector(".qt"), qn = a.querySelector(".qn") || a.querySelector(".qa"), mk = a.querySelector(".mk");
    const rA = R(a), rQn = R(qn), rQnRng = rng(qn), rQt = R(qt), rLi = li ? R(li) : null;
    visRows.push({ href: a.getAttribute("href"), cur: a.hasAttribute("aria-current"), qnText: qn ? qn.textContent : "", qnR: rQn ? rQn.r : 0, qnW: rQn ? rQn.w : 0, qnTextW: rQnRng ? rQnRng.w : 0, qnTextL: rQnRng ? rQnRng.l : 0, qtL: rQt ? rQt.l : 0, qtR: rQt ? rQt.r : 0, qtW: rQt ? rQt.w : 0, qtH: rQt ? rQt.h : 0, qtSw: qt ? qt.scrollWidth : 0, qtCw: qt ? qt.clientWidth : 0, h: rA.h, rect: rA, liL: rLi ? rLi.l : 0, liRect: rLi, st: null });
    els.push({ a, qt, qn, mk, li });
  }
  const sampleIdx = new Set();
  if (visRows.length) {
    const add = i => { if (i >= 0 && i < visRows.length) sampleIdx.add(i); };
    add(0); add(1); add(visRows.length - 1); add(visRows.length - 2); add(Math.floor(visRows.length / 2));
    const curI = visRows.findIndex(r => r.cur); add(curI); add(curI - 1); add(curI + 1);
    let longI = 0; for (let i = 1; i < visRows.length; i++) if (visRows[i].qtSw > visRows[longI].qtSw) longI = i;
    add(longI);
    const seenCols = new Set();
    for (let i = 0; i < visRows.length; i++) { const k = Math.round(visRows[i].liL / 4); if (!seenCols.has(k)) { seenCols.add(k); add(i); if (seenCols.size >= 3) break; } }
  }
  const nonStatic = [];
  for (const i of sampleIdx) {
    const r = visRows[i], { a, qt, qn, mk, li } = els[i];
    const csa = cs(a), cst = qt ? cs(qt) : null, csq = qn ? cs(qn) : null, csm = mk ? cs(mk) : null, csl = li ? cs(li) : null;
    if (csa.position !== "static") nonStatic.push("A:" + csa.position);
    if (csq && csq.position !== "static") nonStatic.push("QN:" + csq.position);
    if (cst && cst.position !== "static") nonStatic.push("QT:" + cst.position);
    if (csm && csm.position !== "static") nonStatic.push("MK:" + csm.position);
    if (csl && csl.position !== "static") nonStatic.push("LI:" + csl.position);
    r.st = {
      bg: csa.backgroundColor, shadow: csa.boxShadow, border: [csa.borderTopWidth, csa.borderRightWidth, csa.borderBottomWidth, csa.borderLeftWidth], display: csa.display, cols: csa.gridTemplateColumns, colGap: csa.columnGap, align: csa.alignItems, pad: csa.padding, radius: csa.borderTopLeftRadius, minH: csa.minHeight, pos: csa.position,
      qnAlign: csq ? csq.textAlign : "", qnWeight: csq ? csq.fontWeight : "", qnFs: csq ? csq.fontSize : "", qnMt: csq ? csq.marginTop : "", qnMb: csq ? csq.marginBottom : "",
      qtWeight: cst ? cst.fontWeight : "", qtWs: cst ? cst.whiteSpace : "", qtOv: cst ? cst.overflow : "", qtTo: cst ? cst.textOverflow : "", qtLh: cst ? parseFloat(cst.lineHeight) : 0,
    };
  }
  const curIdx = visRows.findIndex(r => r.cur);
  const cur = curIdx >= 0 ? { href: visRows[curIdx].href, rect: visRows[curIdx].rect, bg: visRows[curIdx].st ? visRows[curIdx].st.bg : "", shadow: visRows[curIdx].st ? visRows[curIdx].st.shadow : "" } : null;
  const qhR = R(qlhead), qgR = R(qg), qlR = R(ql), cbR = R(codeBox), upR = R(upload), enR = R(entry);
  const small = [...ql.querySelectorAll(".qlhead, #qGroups, .qgs, ol, ol ul, .qkids")];
  const nestedScroll = [], nestedTall = [];
  for (const e of small) {
    const c = cs(e);
    if (/auto|scroll/.test(c.overflowY) || /auto|scroll/.test(c.overflowX)) nestedScroll.push(e.tagName + "." + (e.className.baseVal ?? e.className));
    if (e.scrollHeight > e.clientHeight + 1) nestedTall.push(e.tagName + "." + (e.className.baseVal ?? e.className));
  }
  const out = {
    open: !ql.hidden, qlOpen: document.documentElement.classList.contains("ql-open"),
    n, wide, rootFs, iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth,
    noSearch: !q("#qSearch") && !q(".qsearch"),
    pbTiles: [...document.querySelectorAll("#qnav .pb-list, #qnav .pb, #qnav .pb-nav")].filter(e => !e.hidden && e.getClientRects().length).map(e => R(e)),
    ql: qlR, qlBg: qlCs.backgroundColor, qlRadius: qlCs.borderTopLeftRadius, qlRadii: radii(qlCs), qlBorder: [qlCs.borderTopWidth, qlCs.borderRightWidth, qlCs.borderBottomWidth, qlCs.borderLeftWidth], qlShadow: qlCs.boxShadow, qlMaxW: qlCs.maxWidth, qlMaxH: qlCs.maxHeight,
    qlOverflowY: qlCs.overflowY, qlScroll: [ql.scrollHeight, ql.clientHeight], qlScrollTop: ql.scrollTop,
    qlMask: [qlCs.maskImage, qlCs.webkitMaskImage].join(" "), fadeB: ql.classList.contains("fade-b"),
    dockBg: dockEl ? cs(dockEl).backgroundColor : null, dockShadow: dockEl ? cs(dockEl).boxShadow : null,
    qlhead: qhR, qheadBorder: qhCs ? [qhCs.borderTopWidth, qhCs.borderRightWidth, qhCs.borderBottomWidth, qhCs.borderLeftWidth] : null, qheadDisplay: qhCs?.display, qheadWrap: qhCs?.flexWrap, qheadAlign: qhCs?.alignItems, qheadGap: qhCs?.columnGap, qheadPad: qhCs ? [qhCs.paddingTop, qhCs.paddingRight, qhCs.paddingBottom, qhCs.paddingLeft] : null,
    qheadScroll: qlhead ? [qlhead.scrollWidth, qlhead.clientWidth] : null, qheadShadow: qhCs?.boxShadow,
    entryInQhead: !!entry?.closest(".qlhead"), entryParentId: entry?.parentElement?.id || "", entryNextId: entry?.nextElementSibling?.id || "", entryNextCls: entry?.nextElementSibling?.className || "", entryBeforeGroups: !!(entry && qg && (entry.compareDocumentPosition(qg) & Node.DOCUMENT_POSITION_FOLLOWING) && entry.parentElement === qlhead && qg.parentElement === qlhead),
    entry: enR, entryDisplay: entry ? entryCs.display : null, entryBg: entry ? entryCs.backgroundColor : null, entryRadii: entry ? radii(entryCs) : null,
    entryGap: entry ? entryCs.columnGap : null, entryPad: entry ? pads(entryCs) : null,
    upload: upR, uploadBg: upload ? upCs.backgroundColor : null, uploadBorder: upload ? [upCs.borderTopWidth, upCs.borderRightWidth, upCs.borderBottomWidth, upCs.borderLeftWidth] : null,
    uploadPos: upload ? upCs.position : null, uploadDirectEntry: !!upload && !!entry && upload.parentElement === entry, uploadInCodeBox: !!upload?.closest(".code-box"),
    codeBox: cbR, codeBoxBg: codeBox ? cbCs.backgroundColor : null, codeBoxRadius: codeBox ? cbCs.borderTopLeftRadius : null, codeBoxBorder: codeBox ? [cbCs.borderTopWidth, cbCs.borderRightWidth, cbCs.borderBottomWidth, cbCs.borderLeftWidth] : null, codeBoxShadow: codeBox ? cbCs.boxShadow : null, codeBoxPadLeft: codeBox ? cbCs.paddingLeft : null,
    qgHidden: qg.hidden, qgDisplay: qgCs?.display, qg: qgR, qgBg: qgCs?.backgroundColor, qgRadius: qgCs?.borderTopLeftRadius, qgPad: qgCs ? [qgCs.paddingTop, qgCs.paddingRight, qgCs.paddingBottom, qgCs.paddingLeft] : null, qgGap: qgCs?.columnGap, qgBorder: qgCs ? [qgCs.borderTopWidth, qgCs.borderRightWidth, qgCs.borderBottomWidth, qgCs.borderLeftWidth] : null, qgScroll: [qg.scrollWidth, qg.clientWidth], qgFlex: qgCs ? [qgCs.flexGrow, qgCs.flexShrink, qgCs.flexBasis] : null, qgMinW: qgCs?.minWidth, qgH: qgCs?.height,
    tabs, expectedSize,
    qnw: ol.style.getPropertyValue("--qn-w"), olCols: olCs.gridTemplateColumns, olColGap: olCs.columnGap, olDisplay: olCs.display, olPad: olCs.padding,
    nVisLi, visRows,
    cur, posNonStatic: nonStatic, nestedScroll, nestedTall,
  };
  if (!ql.hidden) q("#qlistBtn").click();
  return out;
};

function check(s, { n, w, idx, code }) {
  const errs = [];
  const ok = (c, msg) => { if (!c) errs.push(msg); };
  const wide = w > 700;
  const rem = s.rootFs;
  ok(s.open && s.qlOpen, `list did not open (open=${s.open} ql-open=${s.qlOpen})`);
  ok(s.noSearch, "search field (#qSearch/.qsearch) is present");
  ok(s.docSW <= s.iw + 1 && s.bodySW <= s.iw + 1, `horizontal overflow: doc ${s.docSW} body ${s.bodySW} > ${s.iw}`);
  ok(s.ql.l >= -1 && s.ql.r <= s.iw + 1 && s.ql.t >= -1 && s.ql.b <= s.ih + 1 && s.ql.w > 0 && s.ql.h > 0, `#qlist outside viewport: ${JSON.stringify(s.ql)} vs ${s.iw}x${s.ih}`);
  ok(s.wide === wide, `wide/dock-bottom mismatch: wide=${s.wide} at ${w}px`);
  /* panel + code box: no borders / inset hairlines, panel #0d142a r1.5rem, codebox #02040d r1rem */
  ok(s.qlBorder.every(x => x === "0px"), `#qlist border ${JSON.stringify(s.qlBorder)}`);
  ok(!/inset/.test(s.qlShadow), `#qlist inset shadow ${s.qlShadow}`);
  ok(s.qlBg === "rgb(13, 20, 42)", `#qlist bg ${s.qlBg} != rgb(13, 20, 42)`);
  if (wide) {
    ok(Math.abs(parseFloat(s.qlRadius) - 1.5 * rem) <= 0.15, `#qlist radius ${s.qlRadius} != 1.5rem`);
    ok(!s.fadeB, `wide #qlist has .fade-b`);
    ok(!/gradient/.test(s.qlMask), `wide #qlist has a mask gradient: ${s.qlMask}`);
  } else {
    ok(Math.abs(parseFloat(s.qlRadii[0])) <= 0.01 && Math.abs(parseFloat(s.qlRadii[1])) <= 0.01, `phone #qlist top radius ${s.qlRadii[0]}/${s.qlRadii[1]} != 0`);
    ok(Math.abs(parseFloat(s.qlRadii[2]) - 1.5 * rem) <= 0.15 && Math.abs(parseFloat(s.qlRadii[3]) - 1.5 * rem) <= 0.15, `phone #qlist bottom radius ${s.qlRadii[2]}/${s.qlRadii[3]} != 1.5rem`);
  }
  ok(s.codeBoxBorder.every(x => x === "0px"), `code box border ${JSON.stringify(s.codeBoxBorder)}`);
  ok(!/inset/.test(s.codeBoxShadow || "none"), `code box inset shadow ${s.codeBoxShadow}`);
  ok(s.codeBoxBg === "rgb(2, 4, 13)", `code box bg ${s.codeBoxBg} != rgb(2, 4, 13)`);
  ok(Math.abs(parseFloat(s.codeBoxRadius) - rem) <= 0.15, `code box radius ${s.codeBoxRadius} != 1rem`);
  if (wide) {
    ok(s.qlMaxW === "none", `wide panel max-width ${s.qlMaxW} != none`);
    { const tl = Math.min(...s.pbTiles.map(t => t.l)), tr = Math.max(...s.pbTiles.map(t => t.r));
      ok(s.pbTiles.length > 0 && Math.abs(s.ql.l - tl) <= 0.5 && Math.abs(s.ql.r - tr) <= 0.5, `wide panel [${s.ql.l}, ${s.ql.r}] != top bar tile outer edges [${tl}, ${tr}]`); }
    ok(s.qlMaxH === "none" || parseFloat(s.qlMaxH) >= s.ih - s.ql.t - 64, `wide qlist max-height ${s.qlMaxH} still capped (top ${s.ql.t}, viewport ${s.ih})`);
    ok(s.entryInQhead, `#entry not in .qlhead on wide open (parent ${s.entryParentId})`);
    ok(s.entryBeforeGroups, `#entry not before #qGroups inside .qlhead (next ${s.entryNextId || s.entryNextCls})`);
    ok(s.qheadDisplay === "flex" && s.qheadWrap === "nowrap" && s.qheadAlign === "center", `.qlhead layout display=${s.qheadDisplay} wrap=${s.qheadWrap} align=${s.qheadAlign}`);
    ok(Math.abs(parseFloat(s.qheadGap) - 0.75 * rem) <= 0.15, `.qlhead gap ${s.qheadGap} != .75rem`);
    ok([0.75, 0.75, 0.5, 0.75].every((v, i) => Math.abs(parseFloat(s.qheadPad[i]) - v * rem) <= 0.15), `.qlhead padding ${JSON.stringify(s.qheadPad)}`);
    ok(s.qheadBorder.every(x => x === "0px"), `.qlhead border ${JSON.stringify(s.qheadBorder)}`);
    ok(!/inset/.test(s.qheadShadow || "none"), `.qlhead inset shadow ${s.qheadShadow}`);
    ok(s.qheadScroll[0] <= s.qheadScroll[1] + 1, `.qlhead overflows ${s.qheadScroll}`);
    ok(s.qlhead.h <= 4.5 * rem, `.qlhead not one row (height ${s.qlhead.h})`);
    ok(s.upload && Math.abs(s.upload.w - 3 * rem) <= 1 && Math.abs(s.upload.h - 3 * rem) <= 1, `upload ${JSON.stringify(s.upload)} != 3rem x 3rem`);
    ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.uploadBg || ""), `upload has a fill ${s.uploadBg}`);
    ok(s.uploadBorder && s.uploadBorder.every(x => x === "0px"), `upload border ${JSON.stringify(s.uploadBorder)}`);
    ok(Math.abs(s.codeBox.w - 20 * rem) <= 1 && Math.abs(s.codeBox.h - 3 * rem) <= 1, `code box ${s.codeBox.w}x${s.codeBox.h} != 20rem x 3rem`);
    ok(s.entryDisplay === "flex", `entry display ${s.entryDisplay}`);
    if (s.qgHidden === false) {
      ok(s.qg.t >= s.qlhead.t - 1 && s.qg.b <= s.qlhead.b + 1, `group well outside .qlhead: qg ${JSON.stringify(s.qg)} qlhead ${JSON.stringify(s.qlhead)}`);
      ok(Math.abs((s.entry.t + s.entry.b) / 2 - (s.qg.t + s.qg.b) / 2) <= 2, `entry and group well not on one row (${s.entry.t}..${s.entry.b} vs ${s.qg.t}..${s.qg.b})`);
      ok(s.entry.r <= s.qg.l + 1, `entry overlaps group well (${s.entry.r} > ${s.qg.l})`);
    }
  } else {
    ok(s.entryParentId === "dock", `phone #entry left the dock (parent ${s.entryParentId})`);
    ok(s.qheadDisplay === "none", `phone .qlhead display ${s.qheadDisplay} != none`);
    /* one-card panel: entry header + qlist hanging off its bottom, same width/x, no seam, no black bar */
    ok(s.entryBg === "rgb(13, 20, 42)", `phone #entry bg ${s.entryBg} != rgb(13, 20, 42)`);
    ok(Math.abs(parseFloat(s.entryRadii[0]) - 1.5 * rem) <= 0.15 && Math.abs(parseFloat(s.entryRadii[1]) - 1.5 * rem) <= 0.15, `phone #entry top radius ${s.entryRadii[0]}/${s.entryRadii[1]} != 1.5rem`);
    ok(Math.abs(parseFloat(s.entryRadii[2])) <= 0.01 && Math.abs(parseFloat(s.entryRadii[3])) <= 0.01, `phone #entry bottom radius ${s.entryRadii[2]}/${s.entryRadii[3]} != 0`);
    ok([0.75, 0.75, 0.5, 0].every((v, i) => Math.abs(parseFloat(s.entryPad[i]) - v * rem) <= 0.15), `phone #entry padding ${JSON.stringify(s.entryPad)} != .75rem .75rem .5rem 0`);
    ok(Math.abs(parseFloat(s.entryGap)) <= 0.15, `phone #entry gap ${s.entryGap} != 0`);
    ok(s.entryDisplay === "flex", `phone #entry display ${s.entryDisplay} != flex`);
    ok(Math.abs(s.entry.w - s.ql.w) <= 0.5, `phone entry width ${s.entry.w} != qlist width ${s.ql.w}`);
    ok(Math.abs(s.entry.l - s.ql.l) <= 0.5, `phone entry x ${s.entry.l} != qlist x ${s.ql.l}`);
    ok(Math.abs(s.ql.t - s.entry.b) <= 0.5, `phone qlist top ${s.ql.t} != entry bottom ${s.entry.b}`);
    ok(/rgba\(0, 0, 0, 0\)|transparent/.test(s.dockBg || ""), `phone #dock has a fill ${s.dockBg}`);
    ok(s.dockShadow === "none", `phone #dock has a shadow ${s.dockShadow}`);
    ok(s.upload && s.upload.w >= 44 && s.upload.h >= 44, `phone upload missing ${JSON.stringify(s.upload)}`);
    ok(s.upload && Math.abs(s.upload.w - 2.75 * rem) <= 1 && Math.abs(s.upload.h - 2.75 * rem) <= 1, `phone upload ${JSON.stringify(s.upload)} != 2.75rem x 2.75rem`);
    ok(s.uploadPos === "static", `phone upload position ${s.uploadPos} != static`);
    ok(s.uploadDirectEntry, `phone upload is not a direct child of #entry`);
    ok(!s.uploadInCodeBox, `phone upload is inside .code-box`);
    ok(s.upload && Math.abs(s.upload.r - s.codeBox.l) <= 0.5, `phone upload right ${s.upload?.r} does not meet code box left ${s.codeBox.l}`);
    ok(Math.abs(s.codeBox.h - 3 * rem) <= 1, `phone code box height ${s.codeBox.h} != 3rem`);
    ok(s.codeBoxBg === "rgb(2, 4, 13)", `phone code box bg ${s.codeBoxBg} != rgb(2, 4, 13)`);
    ok(Math.abs(parseFloat(s.codeBoxRadius) - rem) <= 0.15, `phone code box radius ${s.codeBoxRadius} != 1rem`);
    ok(s.codeBoxBorder.every(x => x === "0px"), `phone code box border ${JSON.stringify(s.codeBoxBorder)}`);
    ok(Math.abs(parseFloat(s.codeBoxPadLeft) - rem) <= 0.15, `phone code box padding-left ${s.codeBoxPadLeft} != 1rem`);
    /* dynamic bottom fade: .fade-b + mask gradient ONLY while rows are hidden below the fold */
    const [sh, ch] = s.qlScroll;
    const more = sh > ch + 1 && s.qlScrollTop + ch < sh - 1;
    ok(s.fadeB === more, `phone #qlist .fade-b ${s.fadeB} != more ${more} (scroll ${s.qlScroll}, top ${s.qlScrollTop})`);
    if (more) ok(/gradient/.test(s.qlMask), `phone .fade-b has no mask gradient: ${s.qlMask}`);
    else {
      ok(!/gradient/.test(s.qlMask), `phone no .fade-b but mask gradient set: ${s.qlMask}`);
      ok(/^none( none)?$/.test(s.qlMask), `phone mask-image ${s.qlMask} != none without .fade-b`);
    }
  }
  /* groups visibility / fit rule */
  const wantGroups = s.expectedSize > 0;
  if (wantGroups) {
    ok(s.qgHidden === false && s.qgDisplay === "flex", `groups hidden on wide desktop with N=${n} (expected size ${s.expectedSize})`);
    ok(s.qgBg === "rgb(2, 4, 13)", `group well bg ${s.qgBg} != rgb(2, 4, 13)`);
    ok(Math.abs(parseFloat(s.qgRadius) - rem) <= 0.15, `group well radius ${s.qgRadius} != 1rem`);
    ok(s.qgPad.every(v => Math.abs(parseFloat(v) - 0.25 * rem) <= 0.15), `group well padding ${JSON.stringify(s.qgPad)}`);
    ok(Math.abs(parseFloat(s.qgGap) - 0.25 * rem) <= 0.15, `group well gap ${s.qgGap} != .25rem`);
    ok(Math.abs(parseFloat(s.qgH) - 3 * rem) <= 0.15, `group well height ${s.qgH} != 3rem`);
    ok(s.qgBorder.every(x => x === "0px"), `group well border ${JSON.stringify(s.qgBorder)}`);
    ok(s.qgFlex[0] === "1" && s.qgFlex[2] === "0px" && s.qgMinW === "0px", `group well flex ${JSON.stringify(s.qgFlex)} min-width ${s.qgMinW}`);
    ok(s.tabs.length > 0, "no group tabs built");
    const first = s.tabs[0]?.text || "";
    const m = /^(\d+)\u2013(\d+)$/.exec(first);
    const actualSize = m ? +m[2] - +m[1] + 1 : +first;
    ok(actualSize === s.expectedSize, `chosen size ${actualSize} != first fitting ${s.expectedSize} (tabs ${s.tabs.length})`);
    const size = actualSize || 1;
    const gc = Math.ceil(n / size);
    ok(s.tabs.length === gc, `tab count ${s.tabs.length} != ${gc}`);
    for (let g = 0; g < gc; g++) { const a = g * size + 1, b = Math.min(n, a + size - 1); const want = a === b ? String(a) : `${a}\u2013${b}`; ok(s.tabs[g]?.text === want, `tab ${g} "${s.tabs[g]?.text}" != "${want}"`); }
    const tops = s.tabs.map(t => t.rect.t);
    ok(tops.length && Math.max(...tops) - Math.min(...tops) <= 0.5, `tabs wrap: tops ${JSON.stringify(tops)}`);
    const widths = s.tabs.map(t => t.rect.w);
    ok(Math.max(...widths) - Math.min(...widths) <= 0.5, `tabs not equal width: ${JSON.stringify(widths)}`);
    const cL = s.qg.l + 0.25 * rem, cR = s.qg.r - 0.25 * rem;
    ok(Math.min(...s.tabs.map(t => t.rect.l)) >= cL - 0.5 && Math.max(...s.tabs.map(t => t.rect.r)) <= cR + 0.5, `tabs outside well content (${JSON.stringify(s.tabs.map(t => [t.rect.l, t.rect.r]))} vs ${cL}..${cR})`);
    ok(s.qgScroll[0] <= s.qgScroll[1] + 1 && s.qheadScroll[0] <= s.qheadScroll[1] + 1, `header overflows: qgroups ${s.qgScroll} qlhead ${s.qheadScroll}`);
    const maxText = Math.max(...s.tabs.map(t => t.textW));
    ok(gc * (maxText + rem) + (gc - 1) * 0.25 * rem <= s.qg.w - 0.5 * rem + 0.5, `fit formula fails: ${gc}*(${maxText.toFixed(1)}+${rem})+${((gc - 1) * 0.25 * rem).toFixed(1)} > well ${s.qg.w}-${0.5 * rem}`);
    for (const t of s.tabs) {
      ok(t.ws === "nowrap", `tab "${t.text}" white-space ${t.ws}`);
      ok(Math.abs(parseFloat(t.h) - 2.5 * rem) <= 0.5, `tab "${t.text}" height ${t.h} != 2.5rem`);
      ok(Math.abs(parseFloat(t.radius) - 0.75 * rem) <= 0.15, `tab "${t.text}" radius ${t.radius} != .75rem`);
      ok(t.border.every(x => x === "0px"), `tab "${t.text}" border ${JSON.stringify(t.border)}`);
      ok(t.fontW === "600", `tab "${t.text}" weight ${t.fontW} != 600`);
      ok(t.fg === "1" && t.fb === "0px" && t.minW === "0px", `tab "${t.text}" flex ${t.fg} ${t.fb} min ${t.minW}`);
      ok(t.styleW === "" && !/width\s*:/.test(t.styleAttr), `tab "${t.text}" has inline width (${t.styleAttr})`);
      ok(t.sw <= t.cw + 0.5, `tab "${t.text}" label cut (scrollWidth ${t.sw} > clientWidth ${t.cw})`);
      ok(t.textL >= t.rect.l - 0.5 && t.textR <= t.rect.r + 0.5, `tab "${t.text}" text outside button (${t.textL}..${t.textR} vs ${t.rect.l}..${t.rect.r})`);
      ok(t.textW <= t.cw - t.padL - t.padR + 0.5, `tab "${t.text}" text ${t.textW} > content ${t.cw - t.padL - t.padR}`);
    }
    const g = Math.floor(idx / size);
    ok(s.tabs[g]?.sel === "true", `current group tab ${g} aria-selected=${s.tabs[g]?.sel} != true`);
    ok(s.tabs[g]?.on === true, `current group tab ${g} missing .on`);
    ok(s.tabs[g]?.bg === "rgb(40, 50, 79)", `open tab ${g} bg ${s.tabs[g]?.bg} != rgb(40, 50, 79)`);
    ok(s.tabs[g]?.color === "rgb(243, 247, 252)", `open tab ${g} color ${s.tabs[g]?.color} != bright`);
    ok(s.tabs[g]?.here === true && s.tabs[g]?.cur === true, `current group tab ${g} missing .here/.cur`);
    ok(s.tabs[g]?.tabIndex === 0, `open tab ${g} tabindex ${s.tabs[g]?.tabIndex} != 0`);
    for (let i = 0; i < s.tabs.length; i++) {
      if (i === g) continue;
      ok(s.tabs[i].sel === "false", `inactive tab ${i} aria-selected=${s.tabs[i].sel} != false`);
      ok(s.tabs[i].on === false, `inactive tab ${i} has .on`);
      ok(s.tabs[i].tabIndex !== 0, `inactive tab ${i} has tabindex 0`);
      ok(s.tabs[i].color === "rgb(132, 146, 182)", `inactive tab ${i} color ${s.tabs[i].color} != dim`);
    }
  } else {
    ok(s.qgHidden === true && s.tabs.length === 0, `groups shown at ${w}px for N=${n} (expected none): hidden=${s.qgHidden} tabs=${s.tabs.length}`);
  }
  /* visible rows / current row */
  let start = 1, end = n;
  if (wantGroups) {
    const m = /^(\d+)\u2013(\d+)$/.exec(s.tabs[0]?.text || "");
    const size = m ? +m[2] - +m[1] + 1 : 1;
    const g = Math.floor(idx / size); start = g * size + 1; end = Math.min(n, (g + 1) * size);
  }
  const wantCount = end - start + 1;
  ok(s.nVisLi === wantCount, `visible rows ${s.nVisLi} != ${wantCount}`);
  ok(s.visRows.length === wantCount, `visible row links ${s.visRows.length} != ${wantCount}`);
  for (let k = 0; k < wantCount; k++) {
    const r = s.visRows[k];
    ok(r?.qnText === String(start + k), `visible row ${k} number "${r?.qnText}" != "${start + k}"`);
    ok(r?.href === "#" + codeOf(start - 1 + k), `visible row ${k} href ${r?.href} != #${codeOf(start - 1 + k)}`);
  }
  ok(s.cur && s.cur.href === "#" + code, `current row ${s.cur?.href} != #${code}`);
  ok(s.cur && s.cur.rect.t >= s.ql.t - 1 && s.cur.rect.b <= s.ql.b + 1, `current row not in view: ${JSON.stringify(s.cur?.rect)} panel ${JSON.stringify(s.ql)}`);
  ok(s.cur && s.cur.bg === "rgb(16, 37, 66)", `current row fill ${s.cur?.bg} != rgb(16, 37, 66)`);
  ok(s.cur && !/inset/.test(s.cur.shadow || "none"), `current row inset shadow ${s.cur?.shadow}`);
  const minH = 3 * rem - 0.75;
  for (const r of s.visRows) {
    ok(r.h >= minH, `row ${r.href} height ${r.h.toFixed(2)} < 3rem (${minH.toFixed(2)})`);
    ok(r.rect.l >= s.ql.l - 1 && r.rect.r <= s.ql.r + 1, `row ${r.href} outside panel horizontally (${JSON.stringify(r.rect)} vs ${JSON.stringify(s.ql)})`);
    if (!wide) ok(r.qtSw <= r.qtCw + 1, `phone title ${r.href} cut (${r.qtSw} > ${r.qtCw})`);
    if (r.st) {
      const st = r.st;
      ok(st.border.every(x => x === "0px"), `row ${r.href} border ${JSON.stringify(st.border)}`);
      ok(st.display === "grid" && st.cols.split(" ").filter(Boolean).length === 3, `row ${r.href} grid display=${st.display} cols=${st.cols}`);
      ok(Math.abs(parseFloat(st.colGap) - 0.75 * rem) <= 0.15, `row ${r.href} column-gap ${st.colGap} != .75rem`);
      ok(st.align === "baseline", `row ${r.href} align ${st.align} != baseline`);
      const p = st.pad.split(" ").map(parseFloat);
      ok(p.length === 4 && [0.75, 0.75, 0.75, 0.5].every((v, i) => Math.abs(p[i] - v * rem) <= 0.15), `row ${r.href} padding ${st.pad} != .75/.75/.75/.5rem`);
      ok(Math.abs(parseFloat(st.radius) - rem) <= 0.15, `row ${r.href} radius ${st.radius} != 1rem`);
      ok(Math.abs(parseFloat(st.minH) - 3 * rem) <= 0.15, `row ${r.href} min-height ${st.minH} != 3rem`);
      ok(st.pos === "static", `row ${r.href} position ${st.pos}`);
      ok(st.qnAlign === "right", `number not right-aligned (${st.qnAlign})`);
      ok(st.qnWeight === "750", `number weight ${st.qnWeight} != 750`);
      if (!r.cur) ok(Math.abs(parseFloat(st.qnFs) - 1.25 * rem) <= 0.15, `number font-size ${st.qnFs} != 1.25rem`);
      if (wide) ok(st.qtWs === "nowrap" && st.qtOv === "hidden" && st.qtTo === "ellipsis", `wide title ${r.href} ws=${st.qtWs} ov=${st.qtOv} to=${st.qtTo}`);
      else ok(st.qtWs === "normal" && st.qtOv === "visible", `phone title ${r.href} ws=${st.qtWs} ov=${st.qtOv}`);
      if (r.cur) {
        ok(st.qtWeight === "650", `current title weight ${st.qtWeight} != 650`);
        ok(Math.abs(parseFloat(st.qnFs) - 1.56 * rem) <= 0.15, `current number font-size ${st.qnFs} != 1.56rem`);
        ok(Math.abs(parseFloat(st.qnMt)) <= 0.15 && Math.abs(parseFloat(st.qnMb)) <= 0.15, `current number margin-block ${st.qnMt}/${st.qnMb} != 0`);
      }
    }
  }
  const widest = s.visRows.reduce((a, b) => !a || b.qnTextW > a.qnTextW ? b : a, null);
  const widestW = widest ? widest.qnTextW * (widest.cur && widest.st ? 1.25 * rem / parseFloat(widest.st.qnFs) : 1) : 0;
  if (widest) {
    const gap = widest.qnTextL - widest.rect.l;
    ok(gap <= rem + 0.01, `gap row-left to widest number (${widest.qnText}) ${gap.toFixed(2)}px > 1rem (${rem}px)`);
  }
  const wantRem = `${Math.ceil((widestW / rem) * 64) / 64 + 0.4375}rem`;
  ok(/^[\d.]+rem$/.test(s.qnw) && Math.abs(parseFloat(s.qnw) * rem - parseFloat(wantRem) * rem) <= 0.75, `--qn-w "${s.qnw}" != "${wantRem}" for N=${n}`);
  const wantPx = parseFloat(wantRem) * rem;
  for (const r of s.visRows) {
    const curGrow = r.cur ? 0.4375 * rem : 0;
    ok(Math.abs((r.qnW - curGrow) - wantPx) <= 0.75, `number col ${r.qnW.toFixed(2)}px != ${wantPx.toFixed(2)}px${r.cur ? " + .4375rem" : ""} for N=${n}`);
  }
  /* columns + alignment + no overlap */
  const cols = new Map();
  for (const r of s.visRows) { const k = Math.round(r.liL / 4); if (!cols.has(k)) cols.set(k, []); cols.get(k).push(r); }
  if (wide) {
    ok(s.olCols.split(" ").filter(Boolean).length === 3, `wide ol grid cols ${s.olCols} != 3 tracks`);
    ok(Math.abs(parseFloat(s.olColGap) - rem) <= 0.15, `wide ol column-gap ${s.olColGap} != 1rem`);
    ok(cols.size === Math.min(3, wantCount), `wide distinct row columns ${cols.size} != ${Math.min(3, wantCount)}`);
  } else {
    ok(cols.size === 1, `phone distinct row columns ${cols.size} != 1`);
  }
  for (const rs of cols.values()) {
    const qr = rs.map(r => r.qnR), tl = rs.map(r => r.qtL);
    ok(Math.max(...qr) - Math.min(...qr) <= 0.55, `number right edges spread ${(Math.max(...qr) - Math.min(...qr)).toFixed(2)}px > 0.5`);
    ok(Math.max(...tl) - Math.min(...tl) <= 0.55, `title left edges spread ${(Math.max(...tl) - Math.min(...tl)).toFixed(2)}px > 0.5`);
    const byTop = [...rs].sort((a, b) => a.rect.t - b.rect.t);
    for (let k = 1; k < byTop.length; k++) ok(byTop[k].rect.t >= byTop[k - 1].rect.b - 1, `rows overlap vertically in a column: ${byTop[k - 1].href} ${byTop[k - 1].rect.b} > ${byTop[k].href} ${byTop[k].rect.t}`);
  }
  ok(s.posNonStatic.length === 0, `positioned elements in rows: ${s.posNonStatic.slice(0, 3).join(",")}`);
  ok(/auto|scroll/.test(s.qlOverflowY), `#qlist overflow-y ${s.qlOverflowY}`);
  ok(s.nestedScroll.length === 0, `nested scroll containers: ${s.nestedScroll.slice(0, 3).join(",")}`);
  ok(s.nestedTall.length === 0, `elements taller than box inside #qlist: ${s.nestedTall.slice(0, 3).join(",")}`);
  if (wide) ok(s.ql.b <= s.ih + 1, `wide qlist bottom ${s.ql.b} > viewport ${s.ih}`);
  if (n === 142 && w === 1280) {
    ok(s.qlScroll[0] <= s.qlScroll[1] + 1, `142@1280 group scrolls (${s.qlScroll})`);
    if (wantCount === 30) {
      const tops = new Set(s.visRows.map(r => Math.round(r.rect.t)));
      ok(cols.size === 3 && tops.size === 10, `142@1280 group 1 should be 3 cols x 10 rows (cols ${cols.size}, rows ${tops.size})`);
    }
  }
  return errs;
}

(async () => {
  const { launchBrowser } = await import(pathToFileURL(join(ROOT, "tests", "pw-browser.mjs")).href);
  const { serverUp } = await import(pathToFileURL(join(ROOT, "tests", "lib", "boot.mjs")).href);
  const srv = spawn("python3", [join(ROOT, "server", "http_server", "serve.py"), String(PORT)],
    { env: { ...process.env, STEM_BANKS: BANKS, STEM_TODAY: process.env.STEM_TODAY || "2026-10-23", STEM_TRIES: join(TMP, "tries.json") }, stdio: "ignore" });
  await serverUp(BASE);
  let browser = null;
  const problems = [];
  let combos = 0;
  const t0 = Date.now();
  try {
    browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
    const runWidth = async ([w, h]) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      let errs = [];
      page.on("pageerror", e => errs.push("pageerror: " + String(e).slice(0, 200)));
      page.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 200)); });
      let curBank = "";
      await page.goto(BASE + "/?ui=v7#" + bankCode(0));
      await page.waitForFunction(() => window.stemBank && window.stemBank.code && document.querySelector("#pcode")?.textContent
        && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), null, { timeout: 15000 });
      await page.evaluate(() => (document.fonts && document.fonts.ready) || true);
      curBank = bankCode(0);
      for (let a = 0; a < AMOUNTS.length; a++) {
        const n = AMOUNTS[a], bc = bankCode(a), codes = codesFor(n);
        for (const pos of POSITIONS) {
          const idx = pos === "first" ? 0 : pos === "middle" ? Math.floor(n / 2) : n - 1;
          const code = codes[idx], label = `N=${n} w=${w}x${h} ${pos}(${idx})`;
          combos++; errs = []; const ct0 = Date.now();
          try {
            if (curBank !== bc) {
              await page.evaluate(b => { location.hash = "#" + b; }, bc);
              await page.waitForFunction(([b, cnt]) => window.stemBank?.code === b && (document.querySelector("#pcode")?.textContent || "").startsWith("CALC1_P")
                && document.querySelectorAll("#qlist ol > li").length === cnt
                && !document.querySelector("#freeze").hidden && (!document.querySelector("#splash") || getComputedStyle(document.querySelector("#splash")).opacity === "0"), [bc, n], { timeout: 15000 });
              curBank = bc;
            }
            if (await page.textContent("#pcode") !== code) {
              await page.evaluate(c => { location.hash = "#" + c; }, code);
              await page.waitForFunction(c => document.querySelector("#pcode")?.textContent === c && !document.querySelector("#freeze").hidden, code, { timeout: 10000 });
            }
            const s = await page.evaluate(probe);
            const e = check(s, { n, w, idx, code });
            if (errs.length) e.push("errors: " + errs.slice(0, 2).join(" | "));
            if (e.length) problems.push(`${label}: ${e.join("; ")}`);
            if (process.env.STRESS_PROGRESS) console.error(`${label} ${Date.now() - ct0}ms ${e.length ? "FAIL " + e.slice(0, 4).join("; ") : "ok"}`);
          } catch (ex) {
            problems.push(`${label}: EXCEPTION ${String(ex.message || ex).slice(0, 300)}`);
          }
        }
      }
      await ctx.close();
      if (process.env.STRESS_PROGRESS) console.error(`WIDTH ${w}x${h} done at ${((Date.now() - t0) / 1000).toFixed(1)}s (${problems.length} problems)`);
    };
    await Promise.all(WIDTHS.map(runWidth));
  } finally {
    if (browser) await browser.close();
    srv.kill();
    rmSync(TMP, { recursive: true, force: true });
  }
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${combos} combinations (${AMOUNTS.length} amounts x ${WIDTHS.length} widths x ${POSITIONS.length} positions) in ${secs}s`);
  if (problems.length) {
    console.log(`${problems.length} problems`);
    for (const p of problems.slice(0, 40)) console.log("  " + p);
    if (problems.length > 40) console.log(`  ... ${problems.length - 40} more`);
    process.exit(1);
  }
  console.log("0 problems");
})().catch(e => { console.error(e); process.exit(1); });
