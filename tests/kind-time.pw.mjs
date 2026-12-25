// kind-time.pw.mjs — AC1-AC8 for the Mermaid Timeline and Mindmap drawings through the real gate + real views.js.
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
import { measureRules, measurePlaces, plantFault, measureRepair, plantRepair } from "./fixtures/kind-mock/geometry.mjs";
import { CASES, namesOf } from "./fixtures/kind-mock/cases.mjs";
import { parseDiagram } from "../api/_mermaid/parse.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = join(ROOT, ".scratch");
const FIX = {
  locked: {
    timeline: {
      name: "Timeline", kind: "timeline",
      source: "timeline\n  1824 : Carnot : engine limit\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n",
      alt: "Who wrote the first law down?", emphasis: ["1850"],
      words: ["1824", "Carnot", "engine limit", "1843", "Joule", "heat is work", "1850", "Clausius", "first law"], amber: "1850"
    },
    mindmap: {
      name: "Mind map", kind: "mindmap",
      source: "mindmap\n  First law\n    Q heat in\n    W work out\n    ΔU energy kept\n    T fixed, so ΔU = 0\n",
      alt: "What is the first law made of?", emphasis: ["First law"],
      labels: ["First law", "Q heat in", "W work out", "ΔU energy kept", "T fixed, so ΔU = 0"], amber: "First law"
    }
  },
  samples: [
    { name: "timeline 1 period", kind: "timeline", source: "timeline\n  Only : one thing\n", alt: "One period on the rail.", emphasis: [] },
    { name: "timeline 3 periods", kind: "timeline", source: "timeline\n  Spring : Alpha\n  Summer : Beta\n  Autumn : Gamma\n", alt: "Three periods in order.", emphasis: [] },
    { name: "timeline 6 periods", kind: "timeline", source: "timeline\n  One : A\n  Two : B\n  Three : C\n  Four : D\n  Five : E\n  Six : F\n", alt: "Six periods down the rail.", emphasis: [] },
    { name: "timeline 3 events", kind: "timeline", source: "timeline\n  Era : First : Second : Third\n", alt: "One period with three events.", emphasis: [] },
    { name: "timeline 40 char event", kind: "timeline", source: "timeline\n  Era : This message is exactly forty chars long\n", alt: "A forty character event.", emphasis: [], long: "This message is exactly forty chars long" },
    { name: "mindmap root only", kind: "mindmap", source: "mindmap\n  Root\n", alt: "A single root node.", emphasis: [] },
    { name: "mindmap 3 branches", kind: "mindmap", source: "mindmap\n  Center\n    Branch A\n    Branch B\n    Branch C\n", alt: "A root with three branches.", emphasis: [] },
    { name: "mindmap 7 nodes 3 levels", kind: "mindmap", source: "mindmap\n  Root\n    Branch A\n      Leaf A1\n      Leaf A2\n    Branch B\n      Leaf B1\n      Leaf B2\n", alt: "Two branches with four leaves.", emphasis: [] },
    { name: "mindmap all on one branch", kind: "mindmap", source: "mindmap\n  Root\n    Branch\n      Leaf 1\n      Leaf 2\n      Leaf 3\n      Leaf 4\n      Leaf 5\n", alt: "One branch with five leaves.", emphasis: [] },
    { name: "mindmap chain 7 levels", kind: "mindmap", source: "mindmap\n  Level 1\n    Level 2\n      Level 3\n        Level 4\n          Level 5\n            Level 6\n              Level 7\n", alt: "A chain seven levels deep.", emphasis: [], chain: true }
  ],
  overCap: {
    timeline: "timeline\n  P1 : A\n  P2 : B\n  P3 : C\n  P4 : D\n  P5 : E\n  P6 : F\n  P7 : G\n",
    mindmap: "mindmap\n  Root\n    A\n    B\n    C\n    D\n    E\n    F\n    G\n"
  }
};
// Mindmap shapes without a reference: each goes through every rule of measureRules
const SIXTY = "Work done by the gas while the piston moves up very slowly ok", mm = (root, ...kids) => `mindmap\n  root((${root}))\n` + kids.map(([b, ...l]) => `    ${b}\n` + l.map(x => `      ${x}\n`).join("")).join("");
const SHAPES = [["1x1", mm("Gas", ["Heat", "Q in"])], ["1x5", mm("Gas", ["Signs", "Q in", "Q out", "W by gas", "W on gas", "No work"])], ["2x1 each", mm("Gas", ["Heat", "Q in"], ["Work", "W by gas"])], ["3x1", mm("Study plan", ["Reading", "Scan notes"], ["Practice", "Solve set"], ["Review", "Retest"])],
  ["5 without leaves", mm("Energy", ["Heat"], ["Work"], ["Mass"], ["Light"], ["Sound"])], ["6 without leaves", mm("Energy", ["Heat"], ["Work"], ["Mass"], ["Light"], ["Sound"], ["Spin"])], ["60 letter root", mm(SIXTY, ["Heat", "Q in"], ["Work"])], ["long words beside short ones", mm("Thermodynamics", ["Heat goes in and out", "Q in and Q out of the gas"], ["Work", "W by gas"])], ["60 letter leaf", mm("Gas", ["Heat", SIXTY], ["Work", "W by gas"])]].map(([name, source]) => ({ name, source, alt: "A shape." }));
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

// same commands, each number within 0.1 unit: Chrome 141 and newer differ by up to 0.06 in a word width; kind-pixel holds the drawing to 0 wrong pixels
const samePaths = (got, want) => { const cut = d => d.replace(/-?\d+(\.\d+)?/g, "#"), num = d => (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  assert.deepEqual(got.map(cut), want.map(cut)); got.forEach((d, i) => num(d).forEach((v, j) => assert.ok(Math.abs(v - num(want[i])[j]) <= 0.1, `${d} against ${want[i]}`))); };

const PY = `
import json, sys
sys.path.insert(0, "tests"); sys.path.insert(0, "server")
from cluck_reply_checks import livefig, views_gate
ctx = livefig.context("KIND3", "Who wrote the first law down?", "", [9876.5], more="1824, 1843, 1850")
out = []
for it in json.load(sys.stdin):
    f = views_gate.Fence(ctx)
    if it["kind"] == "diagram":
        b = "root = View([d])\\nd = Diagram(" + json.dumps(it["source"]) + ", " + json.dumps(it["alt"]) + ", " + json.dumps(it.get("emphasis") or []) + ")"
        r = "Here it is:\\n\`\`\`openui\\n" + b + "\\n\`\`\`\\n"
    else: r = it["reply"]
    out.append({"text": "".join(f.feed(r[i:i+53]) for i in range(0, len(r), 53)) + f.end(), "log": f.log})
sys.stdout.write(json.dumps(out, ensure_ascii=False))
`;
function runGate(items, flagOn) {
  const r = spawnSync("python3", ["-c", PY], { cwd: ROOT, input: JSON.stringify(items), encoding: "utf8", env: { ...process.env, STEM_TODAY: "2026-10-23", FIG_DIAGRAM: flagOn ? "1" : "" } });
  if (r.status !== 0) throw new Error(`gate failed: ${r.stderr || r.stdout}`);
  return JSON.parse(r.stdout);
}
const fenceOf = t => (/```openui\n([\s\S]*?)\n```/.exec(t || "") || [])[1] || null;

function measureFigureOld() {
  const fig = document.querySelector(".vw-fig"); if (!fig) return { missing: "no .vw-fig" };
  const svg = fig.querySelector("svg"), cap = fig.querySelector("figcaption");
  if (!svg) return { missing: "fallback", alt: fig.getAttribute("aria-label"), cap: cap ? cap.textContent : "" };
  const cs = el => getComputedStyle(el), shapeEls = [...svg.querySelectorAll(".kf-shape")];
  const shapes = shapeEls.map((el, i) => { const b = el.getBBox(); return { el, i, slice: el.getAttribute("data-slice"), bbox: { x: b.x, y: b.y, w: b.width, h: b.height }, fill: cs(el).fill }; });
  const edgeEls = [...svg.querySelectorAll(".kf-edge,.kf-life,.kf-head,.kp-sep,.kp-lead")], cache = new Map();
  const ptsOf = el => { if (cache.has(el)) return cache.get(el); const out = []; try { const L = el.getTotalLength(); if (L > 0) { const n = Math.max(2, Math.ceil(L / 0.75)); for (let i = 0; i <= n; i++) { const p = el.getPointAtLength(L * i / n); out.push([p.x, p.y]); } } } catch { /* non-geometry */ } cache.set(el, out); return out; };
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { el, text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, inNode: !!el.closest(".kf-node"), slice: el.getAttribute("data-slice"), place: el.getAttribute("data-place"), role: el.getAttribute("data-role"), fs: +el.getAttribute("font-size") }; });
  const ov = (a, b, tol = 0) => Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w) - tol && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h) - tol;
  const inFill = (el, x, y) => { try { return el.isPointInFill(new DOMPoint(x, y)); } catch { return false; } };
  const parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); if (!m) return null; const a = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: a[0], g: a[1], b: a[2] }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const textOverlaps = [], textEdge = [], overShape = [], badContrast = [], shortFont = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (ov(texts[i], texts[j], 0.15)) textOverlaps.push([texts[i].text, texts[j].text]);
  for (const t of texts) {
    if (t.fs < 20) shortFont.push(`${t.text}:${t.fs}`);
    const own = t.inNode ? t.el.closest(".kf-node").querySelector(".kf-shape") : t.place === "in" ? shapeEls.find(s => s.getAttribute("data-slice") === t.slice) : null;
    if (own) {
      const pts = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h], [t.x + t.w / 2, t.y], [t.x + t.w / 2, t.y + t.h], [t.x, t.y + t.h / 2], [t.x + t.w, t.y + t.h / 2]];
      if (!pts.every(([x, y]) => inFill(own, x, y))) textEdge.push(`outside:${t.text}`);
    } else for (const s of shapes) if (ov(t, s.bbox, 0.1)) overShape.push(`${t.text}@${s.slice ?? s.i}`);
    for (const el of [...shapeEls, ...edgeEls]) { let hit = false; for (const [x, y] of ptsOf(el)) if (x > t.x - 0.2 && x < t.x + t.w + 0.2 && y > t.y - 0.2 && y < t.y + t.h + 0.2) { textEdge.push(`edge:${t.text}`); hit = true; break; } if (hit) break; }
    const fg = parse(cs(t.el).fill); let bg = own ? parse(cs(own).fill) : null;
    if (!bg) for (let n = t.el; n && n.nodeType === 1; n = n.parentElement) { const raw = cs(n).backgroundColor, c = parse(raw); if (c && raw !== "rgba(0, 0, 0, 0)") { bg = c; break; } }
    if (!fg || !bg || ratio(fg, bg) < 4.5) badContrast.push(`${t.text}:${fg && bg ? ratio(fg, bg).toFixed(2) : "?"}`);
  }
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;visibility:hidden;background-color:var(--fig2-acc)"; fig.append(probe);
  const acc = cs(probe).backgroundColor; probe.remove();
  const amber = shapes.filter(s => s.fill === acc).length, litClass = svg.querySelectorAll(".kf-shape.lit").length;
  const sr = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  return { texts: texts.map(t => t.text), shapes: shapes.map(s => ({ slice: s.slice, x: s.bbox.x, y: s.bbox.y, w: s.bbox.w, h: s.bbox.h, fill: s.fill })), textOverlaps, textEdge, overShape, badContrast, shortFont, amber, litClass,
    viewBox: [vb.width, vb.height], svgWidth: sr.width, svgHeight: sr.height, figWidth: fr.width, scrollW: fig.scrollWidth, clientW: fig.clientWidth, docW: document.documentElement.scrollWidth, winW: innerWidth, rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize), alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role") };
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0;padding:0}#stage{padding:8px;box-sizing:border-box;width:min(100vw - 32px,420px);margin:0 auto}#mount{width:100%}</style></head>
<body class="ai-skin ai-box"><div id="stage"><div class="vw" id="mount"></div></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; window.__ready = true;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); };
</script></body></html>`;
const programOf = (alt, data, emp = null) => `root = View([d])\nd = Diagram("", ${JSON.stringify(alt)}, ${JSON.stringify(emp)}, ${JSON.stringify(data)})`;
const cleanOld = (m, why, widthCheck = true) => {
  assert.deepEqual([m.textOverlaps, m.textEdge, m.overShape, m.badContrast, m.shortFont], [[], [], [], [], []], `${why} geometry/contrast`);
  if (widthCheck) assert.ok(m.svgWidth <= m.figWidth + 0.6 && m.scrollW <= m.clientW + 1 && m.docW <= m.winW + 1, `${why} width svg=${m.svgWidth} fig=${m.figWidth} scroll=${m.scrollW}/${m.clientW}`);
  assert.ok(m.viewBox[1] <= 640.01 && m.svgHeight <= 32 * m.rootPx + 0.5, `${why} height vb=${m.viewBox[1]} px=${m.svgHeight}`);
};
const flat = (n, depth = 0, out = []) => { out.push({ label: n.label, depth }); for (const c of n.children || []) flat(c, depth + 1, out); return out; };
function toneAudit() {
  const svg = document.querySelector(".vw-fig svg"), cs = el => getComputedStyle(el), out = [], state = !!svg.querySelector(".kf-head:not(.open)"), C = { f: "rgb(51, 41, 31)", w: "rgb(243, 236, 227)", m: "rgb(207, 198, 186)", d: "rgb(159, 147, 134)", ink: "rgb(22, 17, 13)", acc: "rgb(255, 166, 62)", panel: "rgb(30, 24, 19)" };
  for (const el of svg.querySelectorAll(".kf-shape")) { const s = cs(el), cl = el.classList, want = cl.contains("plain") ? C.f : cl.contains("given") ? C.m : cl.contains("lit") ? C.acc : cl.contains("kf-mark-o") ? C.d : cl.contains("kf-mark-i") ? C.panel : null; if (want && s.fill !== want) out.push(`${[...cl].join(".")} fill ${s.fill} != ${want}`); if (s.stroke !== "none" && parseFloat(s.strokeWidth) > 0) out.push(`${[...cl].join(".")} outlined`); }
  for (const el of svg.querySelectorAll(".kf-text")) { const s = cs(el), cl = el.classList, want = cl.contains("on-light") ? C.ink : cl.contains("kf-elabel") || cl.contains("ks-msg") ? C.m : C.w; if (s.fill !== want) out.push(`${el.textContent.trim().slice(0, 12)} fill ${s.fill} != ${want}`); if (cl.contains("on-light") && el.closest(".kf-node.lit") && s.fontWeight !== "700") out.push(`lit text weight ${s.fontWeight}`); }
  const ls = svg.querySelector(".kf-shape.lit[data-slice]")?.getAttribute("data-slice"), lp = svg.querySelector(".kf-shape.lit[data-period]")?.getAttribute("data-period");
  if (ls != null) for (const el of svg.querySelectorAll(`text[data-slice="${ls}"]`)) if (cs(el).fontWeight !== "700") out.push(`lit pie weight ${cs(el).fontWeight}`);
  if (lp != null) for (const el of svg.querySelectorAll(`text[data-role="period"][data-period="${lp}"]`)) if (cs(el).fontWeight !== "700") out.push(`lit period weight ${cs(el).fontWeight}`);
  for (const el of svg.querySelectorAll(".kf-edge,.kf-life,.kf-head")) { const s = cs(el), want = state ? C.d : C.m, strokeEl = !el.classList.contains("kf-head") || el.classList.contains("open"), got = strokeEl ? s.stroke : s.fill; if (got !== want) out.push(`${el.getAttribute("class")} ${got} != ${want}`); }
  return out;
}
const lineGrow = page => page.evaluate(async () => {
  const svg = document.querySelector(".vw-fig svg"), el = [...svg.querySelectorAll(".kf-edge,.kf-life,.kf-head,.kp-gap")].find(e => { const s = getComputedStyle(e); return parseFloat(s.strokeWidth) > 0 && s.stroke !== "none"; }); if (!el) return null;
  const w = () => { const s = getComputedStyle(el), c = svg.getScreenCTM(), k = c ? Math.hypot(c.a, c.b) : svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, sw = parseFloat(s.strokeWidth); return { px: s.vectorEffect === "non-scaling-stroke" ? sw : sw * k, ve: s.vectorEffect }; };
  document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = w(); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = w(); document.documentElement.style.fontSize = ""; return { a, b, ratio: b.px / a.px };
});
const lineOk = (lg, why) => assert.ok(lg && lg.ratio >= 1.9 && lg.a.ve !== "non-scaling-stroke" && lg.b.ve !== "non-scaling-stroke", `${why} line growth ${JSON.stringify(lg)}`);
const port = await (async () => { let p; do { p = await freePort(); } while (p < 8900); return p; })(), BASE = `http://127.0.0.1:${port}`;
const server = spawn("python3", [join(ROOT, "server/http_server/serve.py"), String(port)], { env: { ...process.env, STEM_TODAY: "2026-10-23", FIG_DIAGRAM: "1" }, stdio: "ignore" });
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message || e).slice(0, 1200)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
FIX.locked.timeline = { name: "Timeline", kind: "timeline", source: "timeline\n  1824 : Carnot\n  1843 : Joule : heat is work\n  1850 : Clausius : first law\n", alt: "Thermo milestones", emphasis: ["1850"], words: ["1824", "Carnot", "1843", "Joule", "heat is work", "1850", "Clausius", "first law", "19 years", "7 years"] };
FIX.locked.mindmap = { name: "Mind map", kind: "mindmap", source: "mindmap\n  root((First law))\n    Heat\n      Q in\n      Q out\n    Work\n      W by gas\n      W on gas\n", alt: "First law anatomy", emphasis: ["First law"] };
FIX.samples.push({ name: "mindmap long labels", kind: "mindmap", source: "mindmap\n  First law of thermodynamics\n    Heat transfer and temperature\n      Energy added to the system\n      Energy removed from the system\n    Work done by the gas\n      Expansion work\n      Compression work\n", alt: "Long labels in a child map.", emphasis: [] });
FIX.samples.push({ name: "timeline course words", kind: "timeline", source: "timeline\n  1824 : Thermodynamics\n  1843 : equilibrium constant\n  1850 : stoichiometry", alt: "Course words on a timeline.", emphasis: [] }, { name: "mindmap course words", kind: "mindmap", source: "mindmap\n  Thermodynamics\n    Equilibrium constant\n      Stoichiometry\n      Entropy change\n    Reaction rate\n      Activation energy\n", alt: "Course words in a mind map.", emphasis: [] });
FIX.samples.push({"name": "mindmap largest spread", "kind": "mindmap", "source": "mindmap\n  Center\n    Branch A\n      Leaf A\n      Leaf B\n      Leaf C\n    Branch B\n      Leaf D\n", "alt": "Seven nodes with three leaves on one branch.", "emphasis": []},{"name": "mindmap sixty letter name", "kind": "mindmap", "source": "mindmap\n  Thermodynamics equilibrium constant and stoichiometry entropy work\n    Branch\n      Thermodynamics equilibrium constant and stoichiometry entropy work\n", "alt": "A sixty letter root and leaf name.", "emphasis": []});
const MOCK_MUTATED = [
  { kind: "timeline", base: 0, alt: FIX.locked.timeline.alt, source: "timeline\n  2935 : Dbsopu\n  2954 : Kpvmg : ifbu jt xpsl\n  2961 : Dmbvtjvt : gjstu mbx\n", emphasis: ["2961"] },
  { kind: "mindmap", base: 1, alt: FIX.locked.mindmap.alt, source: "mindmap\n  root((First awl))\n    eHat\n      Q ni\n      Q tuo\n    Wokr\n      W by gsa\n      W on gsa\n", emphasis: ["First awl"] }
];
function svgFrame() {
  const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal;
  return {
    viewBox: [vb.x, vb.y, vb.width, vb.height],
    marks: [...svg.querySelectorAll("*")].map(el => ({ tag: el.tagName.toLowerCase(), attrs: Object.fromEntries([...el.attributes].map(a => [a.name, a.value])) })),
    texts: [...svg.querySelectorAll("text")].map(t => t.textContent)
  };
}
function measureFigure(stops = null) {   // stops = the texts of each Timeline stop, one list per stop
  const fig = document.querySelector(".vw-fig"), svg = fig?.querySelector("svg"); if (!svg) return { missing: "fallback", alt: fig?.getAttribute("aria-label"), cap: fig?.querySelector("figcaption")?.textContent };
  const cs = el => getComputedStyle(el), vb = svg.viewBox.baseVal, shapeEls = [...svg.querySelectorAll("rect,circle,path")];
  const shapes = shapeEls.map((el, i) => { const b = el.getBBox(); return { el, i, tag: el.tagName.toLowerCase(), fill: cs(el).fill, stroke: cs(el).stroke, sw: parseFloat(cs(el).strokeWidth), dash: el.getAttribute("stroke-dasharray") || "", rx: el.getAttribute("rx") || "", bbox: { x: b.x, y: b.y, w: b.width, h: b.height }, d: el.getAttribute("d") || "", cx: +el.getAttribute("cx"), cy: +el.getAttribute("cy"), r: +el.getAttribute("r") }; });
  const filled = shapes.filter(s => s.fill && s.fill !== "none" && s.fill !== "rgba(0, 0, 0, 0)"), texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, fs: +el.getAttribute("font-size"), family: cs(el).fontFamily, weight: cs(el).fontWeight, spacing: el.getAttribute("letter-spacing") || "", fill: cs(el).fill, anchor: el.getAttribute("text-anchor") || "start", ax: +el.getAttribute("x"), ay: +el.getAttribute("y") }; });
  const ov = (a, b, tol = .15) => Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w) - tol && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h) - tol, parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); return m ? { r: +m[1].split(/[,\s/]+/)[0], g: +m[1].split(/[,\s/]+/)[1], b: +m[1].split(/[,\s/]+/)[2] } : null; };
  const lum = c => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); }, ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  const twoLines = (a, b) => svg.getAttribute("data-kind") === "mindmap" && a.ax === b.ax && Math.abs(b.ay - a.ay - 22) < .01;   // lines of one name stand 22 apart in the mock (Mindmap-fan-long)
  // Timeline, neighbours in ONE stop on the same x: two lines of one name exactly 23 apart, or a detail line exactly 21 under its name / the detail before it.
  // Their font boxes touch in the refs, so the real letters are measured: 1 unit or more must be free between them. Every other pair is checked by its font box
  const els = [...svg.querySelectorAll("text")], stopOf = el => { let k = 0; for (let p = el; (p = p.previousElementSibling);) if (p.classList.contains("kf-stop")) k++; return k; };
  const ink = i => { const c = document.createElement("canvas").getContext("2d"), z = cs(els[i]); c.font = `${z.fontWeight} ${texts[i].fs}px ${z.fontFamily}`; c.textRendering = "geometricPrecision"; const m = c.measureText(texts[i].text); return [texts[i].ay - m.actualBoundingBoxAscent, texts[i].ay + m.actualBoundingBoxDescent]; };
  const oneStop = (i, j) => { const a = texts[i], b = texts[j], ca = els[i].getAttribute("class"), cb = els[j].getAttribute("class"), dy = b.ay - a.ay; if (!stops || els[i].nextElementSibling !== els[j] || a.ax !== b.ax) return false;
    const both = a.text.endsWith("-") ? a.text.slice(0, -1) + b.text.replace(/-$/, "") : a.text + " " + b.text.replace(/-$/, ""), oneName = () => (stops[stopOf(els[i])] || []).some(t => t.trim().replace(/\s+/g, " ").includes(both));
    return (cb === "kf-name" ? ca === cb && Math.abs(dy - 23) <= .011 && oneName() : cb === "kf-word" && /^kf-(name|word)$/.test(ca) && Math.abs(dy - 21) <= .011) && ink(j)[0] - ink(i)[1] >= 1; };
  const textOverlaps = [], wordsOutside = [], badContrast = [], shortFont = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (!(j === i + 1 && (twoLines(texts[i], texts[j]) || oneStop(i, j))) && ov(texts[i], texts[j])) textOverlaps.push([texts[i].text, texts[j].text]);
  for (const t of texts) {
    if (t.fs < 16) shortFont.push(`${t.text}:${t.fs}`); if (t.x < -.6 || t.y < -.6 || t.x + t.w > vb.width + .6 || t.y + t.h > vb.height + .6) wordsOutside.push(t.text);
    const fg = parse(t.fill), p = new DOMPoint(t.x + t.w / 2, t.y + t.h / 2); let bg = null;
    for (const s of filled) if (s.tag === "rect" || s.tag === "circle") { try { if (s.el.isPointInFill(p)) { bg = /^url/.test(s.fill) ? { r: 61, g: 87, b: 26 } : parse(s.fill); break; } } catch {} }
    if (!bg) for (let n = fig; n && n.nodeType === 1; n = n.parentElement) { const raw = cs(n).backgroundColor, c = parse(raw); if (c && raw !== "rgba(0, 0, 0, 0)") { bg = c; break; } }
    if (!fg || !bg || ratio(fg, bg) < 4.5) badContrast.push(`${t.text}:${fg && bg ? ratio(fg, bg).toFixed(2) : "?"}`);
  }
  const sr = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect();
  return { texts, shapes, textOverlaps, wordsOutside, badContrast, shortFont, viewBox: [vb.width, vb.height], svgWidth: sr.width, figWidth: fr.width, scrollW: fig.scrollWidth, clientW: fig.clientWidth, docW: document.documentElement.scrollWidth, winW: innerWidth, alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), title: fig.querySelector(".kf-title")?.textContent || "", titleInSvg: !!svg.querySelector(".kf-title") };
}
function auditFigure({ words, pieRing, kind }) {
  const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), vb = svg.viewBox.baseVal;
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { el, text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height }; });
  const shapes = [...svg.querySelectorAll("rect,circle,path")].map(el => { const b = el.getBBox(); return { el, tag: el.tagName.toLowerCase(), x: b.x, y: b.y, w: b.width, h: b.height, d: el.getAttribute("d") || "" }; });
  const tokens = texts.flatMap(t => String(t.text).trim().split(/\s+/).filter(Boolean));
  const broken = [];
  for (const w of words) {
    if (!w.w || tokens.includes(w.w)) continue;
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "text");
    probe.setAttribute("font-family", w.mono ? "Geist Mono" : "Space Grotesk"); probe.setAttribute("font-size", String(w.fs)); probe.textContent = w.w; svg.appendChild(probe);
    let ww = 0; try { ww = probe.getBBox().width; } catch { /* ignore */ } probe.remove();
    if (ww > 400) continue;
    broken.push(w.w);
  }
  const near = (a, b, gap = 4) => !(a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y);
  const collisions = [], holeBad = [], edgeBad = [];
  const boxes = shapes.filter(s => s.tag === "rect"), circles = shapes.filter(s => s.tag === "circle"), rings = pieRing ? shapes.filter(s => s.tag === "path" && /A109 109/.test(s.d)) : [];
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    if (t.x < 4 || t.y < 4 || t.x + t.w > vb.width - 4 || t.y + t.h > vb.height - 4) edgeBad.push(t.text);
    for (let j = i + 1; j < texts.length; j++) { if (kind === "mindmap" && j === i + 1 && t.el.getAttribute("x") === texts[j].el.getAttribute("x") && Math.abs(texts[j].el.getAttribute("y") - t.el.getAttribute("y") - 22) < .01) continue; if (near(t, texts[j], 4)) collisions.push([t.text, texts[j].text, "text"]); }
    const holeCx = boxes.some(b => Math.abs(b.w - 16) < 0.1 && Math.abs(b.x - 24) < 0.1) ? 210 : 136;
    if (pieRing && Math.hypot(t.x + t.w / 2 - holeCx, t.y + t.h / 2 - 124) < 72) {
      for (const [cx, cy] of [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]]) if (Math.hypot(cx - holeCx, cy - 124) > 66) holeBad.push(t.text);
      continue;
    }
    let own = null;
    for (const b of boxes) if (t.x + t.w / 2 >= b.x && t.x + t.w / 2 <= b.x + b.w && t.y + t.h / 2 >= b.y && t.y + t.h / 2 <= b.y + b.h) { own = b; break; }
    if (own) {
      if (t.x < own.x - 0.01 || t.y < own.y - 0.01 || t.x + t.w > own.x + own.w + 0.01 || t.y + t.h > own.y + own.h + 0.01) collisions.push([t.text, "outside-own-box", "box"]);
      for (const b of boxes) if (b !== own && near(t, b, 4)) collisions.push([t.text, "box", "box"]);
    } else for (const b of boxes) if (near(t, b, 4)) collisions.push([t.text, "box", "box"]);
    for (const c of circles) if (near(t, c, 4)) collisions.push([t.text, "circle", "station"]);
    for (const r of rings) if (near(t, r, 4)) collisions.push([t.text, "ring", "ring"]);
  }
  let minY = Infinity, maxY = -Infinity;
  for (const s of shapes) { minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y + s.h); }
  for (const t of texts) { minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y + t.h); }
  return { broken, collisions, holeBad, edgeBad, emptyTop: minY, emptyBottom: vb.height - maxY };
}
function frame248(kind, parsed, m) {
  if (kind === "mindmap") {
    const count = n => 1 + (n.children || []).reduce((a, c) => a + count(c), 0);
    if (m.viewBox[1] !== 250 || m.texts.length !== count(parsed.root)) return false;
    const rects = m.shapes.filter(s => s.tag === "rect").sort((a, b) => (a.bbox.y + a.bbox.h / 2) - (b.bbox.y + b.bbox.h / 2));
    if (rects.length !== 3) return false;
    const cy = r => r.bbox.y + r.bbox.h / 2;
    if (!(cy(rects[0]) < cy(rects[1]) && cy(rects[2]) > cy(rects[1]) && Math.abs(cy(rects[1]) - 125) < .01)) return false;
    const ys = [...m.shapes.flatMap(s => [s.bbox.y, s.bbox.y + s.bbox.h]), ...m.texts.flatMap(t => [t.y, t.y + t.h])];
    return Math.min(...ys) >= 0 && Math.max(...ys) <= 250;
  }
  return false;
}
function specWords(kind, parsed) {
  const out = [], add = (text, fs, mono = false) => String(text).split(/\s+/).filter(Boolean).forEach(w => out.push({ w, fs, mono }));
  (function walk(n, d) { add(n.label, d === 0 ? 20 : 16); for (const c of n.children || []) walk(c, d + 1); })(parsed.root, 0);
  return out;
}
const textsOf = data => data.periods.map(p => [p.label, ...p.events]);
// room of a Timeline, the same limits as auditFigure: 4 free at the frame, 4 between a word and every other mark, 40 empty at most at the top and at the bottom, one fixed size per kind of word.
// Real screen places (discs and rings stand by transform). Exceptions, each one because a locked reference is drawn that way:
//  1 rows of ONE stop (year, name lines 23 apart, details 21 apart): font boxes touch (Timeline-look-long, Timeline-look-words); measureFigure checks their letters
//  2 a picked year stands in its own plate (Timeline-look-3, Timeline-look-long)
//  3 the outer row at the top or bottom frame (font box 0 to 2.9 free: Timeline-look-3, -6, -long, -words) and 4 "n years" beside a year (font box 0.9 free: Timeline-look-3, -long) or beside a plate (stops stand 62 apart in Timeline-look-3 and -6, that leaves 30 between two plates and the font box is 22.6 high): here the LETTERS keep 4
function auditRoom() {
  const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal, s0 = svg.getBoundingClientRect(), u = vb.width / s0.width, all = q => [...svg.querySelectorAll(q)], out = [];
  const box = el => { const b = el.getBoundingClientRect(); return { x: (b.left - s0.left) * u, r: (b.right - s0.left) * u, y: (b.top - s0.top) * u, b: (b.bottom - s0.top) * u }; }, away = (a, b) => Math.hypot(Math.max(a.x - b.r, 0, b.x - a.r), Math.max(a.y - b.b, 0, b.y - a.b));
  const stopOf = el => { let k = 0; for (let p = el; (p = p.previousElementSibling);) if (p.classList.contains("kf-stop")) k++; return k; }, gap = t => /^\d+ years?$/.test(t);
  const ink = el => { const c = document.createElement("canvas").getContext("2d"), z = getComputedStyle(el), y = +el.getAttribute("y"), b = box(el); c.font = `${z.fontWeight} ${el.getAttribute("font-size")}px ${z.fontFamily}`; const m = c.measureText(el.textContent); return { ...b, y: y - m.actualBoundingBoxAscent, b: y + m.actualBoundingBoxDescent }; };
  const words = all("text").map(el => ({ t: el.textContent, cls: el.getAttribute("class"), fs: +el.getAttribute("font-size"), ink: ink(el), k: gap(el.textContent) ? -1 : stopOf(el), ...box(el) })), plates = all(".kf-plate").map(el => ({ k: stopOf(el), ...box(el) })), rounds = all(".kf-disc,.kf-stop").map(box);
  const line = all(".kf-track").flatMap(t => { const L = t.getTotalLength(); return Array.from({ length: Math.ceil(L / 3) + 1 }, (_, k) => { const p = t.getPointAtLength(Math.min(L, k * 3)); return { x: p.x, r: p.x, y: p.y, b: p.y }; }); });
  words.forEach((w, i) => {
    if (w.x < 4 - .05 || w.r > vb.width - 4 + .05 || w.ink.y < 4 || w.ink.b > vb.height - 4) out.push(`edge ${w.t}: ${[w.x, w.ink.y, vb.width - w.r, vb.height - w.ink.b].map(v => v.toFixed(1))}`);
    for (const v of words.slice(i + 1)) if (w.k < 0 || w.k !== v.k) { const letters = (w.k < 0 && v.cls === "kf-year") || (v.k < 0 && w.cls === "kf-year"), d = letters ? away(w.ink, v.ink) : away(w, v); if (d < 4) out.push(`word ${d.toFixed(1)} from a word: ${w.t} | ${v.t}`); }
    for (const p of plates) if (p.k !== w.k && away(w.k < 0 ? w.ink : w, p) < 4) out.push(`word ${away(w.k < 0 ? w.ink : w, p).toFixed(1)} from a plate: ${w.t}`);
    for (const c of rounds) if (away(w, c) < 4) out.push(`word ${away(w, c).toFixed(1)} from a stop: ${w.t}`);
    const d = Math.min(99, ...line.map(p => away(w, p))); if (d < 4) out.push(`word ${d.toFixed(1)} from the track: ${w.t}`);
    const size = w.cls === "kf-year" ? 24 : gap(w.t) || w.cls === "kf-word" ? 17 : 20; if (w.fs !== size) out.push(`size of ${w.t}: ${w.fs}`);
  });
  const marks = [...words, ...plates, ...rounds], top = Math.min(...marks.map(m => m.y)), bottom = vb.height - Math.max(...marks.map(m => m.b)); if (top > 40 || bottom > 40) out.push(`empty: top ${top.toFixed(1)}, bottom ${bottom.toFixed(1)}`);
  return out;
}
// rules of the Timeline on the real screen places (discs are placed by transform, getBBox does not see it). One line per fault, [] = clean
function auditTimeline({ periods, on = 0 }) {
  const svg = document.querySelector(".vw-fig svg"), out = [], cs = el => getComputedStyle(el), s0 = svg.getBoundingClientRect(), u = svg.viewBox.baseVal.width / s0.width, all = q => [...svg.querySelectorAll(q)];
  const box = el => { const b = el.getBoundingClientRect(); return { x: (b.left - s0.left) * u, r: (b.right - s0.left) * u, y: (b.top - s0.top) * u, b: (b.bottom - s0.top) * u }; }, hit = (a, b, m) => a.x < b.r - m && b.x < a.r - m && a.y < b.b - m && b.y < a.b - m;
  const words = all("text").map(el => ({ el, t: el.textContent, cls: el.getAttribute("class"), ...box(el) })), plates = all(".kf-plate").map(el => ({ el, ...box(el) })), discs = all(".kf-disc").map(box), track = all(".kf-track"), stops = all(".kf-stop"), n = periods.length;
  if (stops.length !== n || discs.length !== n) out.push(`${stops.length} stops, ${discs.length} discs for ${n}`);
  if (track.length !== (n > 1 ? 5 : 0)) out.push(`${track.length} lines`);
  for (const t of track) if (cs(t).strokeWidth !== "1.4px" || cs(t).stroke !== "rgb(138, 125, 112)" || cs(t).fill !== "none") out.push(`track line ${cs(t).strokeWidth} ${cs(t).stroke}`);
  if (plates.length !== on) out.push(`${plates.length} plates for ${on}`);
  for (const p of plates) if (p.el.getAttribute("rx") !== "10") out.push(`plate corner ${p.el.getAttribute("rx")}`);
  const pts = track.filter((t, i) => i % 4 === 0).flatMap(t => { const L = t.getTotalLength(); return Array.from({ length: Math.ceil(L / 8) + 1 }, (_, k) => t.getPointAtLength(Math.min(L, k * 8))); });
  for (const w of words) {
    const home = plates.find(p => w.cls === "kf-year" && (w.y + w.b) / 2 > p.y && (w.y + w.b) / 2 < p.b), s = cs(w.el), pat = home && home.el.getAttribute("fill").startsWith("url(");
    if (pts.some(p => p.x > w.x - 1 && p.x < w.r + 1 && p.y > w.y - 1 && p.y < w.b + 1)) out.push(`word on the track: ${w.t}`);
    if (discs.some(d => hit(w, d, 0))) out.push(`word on a stop: ${w.t}`);
    for (const p of plates) if (p !== home && hit(w, p, .5)) out.push(`word on a plate: ${w.t}`);
    if (home && (w.x < home.x + 2 || w.r > home.r - 2)) out.push(`year wider than its plate: ${w.t}`);
    if (pat ? s.stroke !== cs(svg.querySelector("defs pattern rect")).fill || s.strokeWidth !== "3px" || !s.paintOrder.startsWith("stroke") || s.strokeLinejoin !== "round" : s.stroke !== "none") out.push(`${pat ? "no halo" : "outline"}: ${w.t}`);
    const mono = w.cls === "kf-year" || /^\d+ years?$/.test(w.t) || /\w\(.*\)|\(\)|\[\]|\{\}/.test(w.t); if (mono !== s.fontFamily.includes("Geist Mono")) out.push(`font of ${w.t}: ${s.fontFamily}`);
    if (!({ "kf-year": home ? ["700"] : ["530"], "kf-name": ["620", "700"], "kf-word": ["530"] }[w.cls] || []).includes(s.fontWeight)) out.push(`weight of ${w.t}: ${s.fontWeight}`);
  }
  const lum = f => { const v = f.match(/[\d.]+/g).slice(0, 3).map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] + .05; };
  for (const a of words) if (a.cls === "kf-name") for (const b of words) if (b.cls === "kf-word" && lum(cs(a.el).fill) / lum(cs(b.el).fill) < 1.4) out.push(`same brightness: ${a.t} | ${b.t}`);
  // no word is missing; a word is cut with "-" only when it is wider than its column
  const tokens = words.flatMap(w => w.t.split(/\s+/)), joined = words.map(w => w.t.replace(/-$/, "")).join(""), first = words.find(w => w.cls === "kf-name" && !/ years?$/.test(w.t)), col = first ? 420 - +first.el.getAttribute("x") - 4 : 0;
  for (const p of periods) [p.label, ...p.events].forEach((t, i) => { for (const w of t.trim().split(/\s+/)) if (!tokens.includes(w)) {
    const e = document.createElementNS("http://www.w3.org/2000/svg", "text"); e.setAttribute("font-family", i ? "Space Grotesk" : "Geist Mono"); e.setAttribute("font-size", i ? (i > 1 ? 17 : 20) : 24); e.setAttribute("font-weight", i > 1 ? 530 : 700); e.textContent = w; svg.append(e); const wide = e.getBBox().width; e.remove();
    if (wide <= (i ? col - (i > 1 ? 4 : 0) : 248) || !joined.includes(w)) out.push(`cut or missing word: ${w}`); } });
  return out;
}
// reach of each loop, measured on the drawn middle line between two stops
function loopReach() {
  const mid = document.querySelectorAll(".vw-fig .kf-track")[2], Y = [...document.querySelectorAll(".vw-fig .kf-stop")].map(c => +/translate\(126 ([\d.]+)\)/.exec(c.getAttribute("transform"))[1]), L = mid.getTotalLength(), min = Y.slice(1).map(() => 126);
  for (let q = 0; q <= L; q += 1) { const p = mid.getPointAtLength(q), i = Y.slice(1).findIndex(y => p.y <= y); if (i >= 0) min[i] = Math.min(min[i], p.x); }
  return min.map(x => 126 - x);
}
const lawOk = (reach, years, why) => { const k = reach.map((v, i) => v / years[i]).filter((v, i) => years[i] > 0); assert.ok(Math.max(...k) / Math.min(...k) <= 1.01, `${why}: reach / years ${k.map(v => v.toFixed(3))}`); return k; };
const AMBER = "rgb(255, 166, 62)", paint = m => [m.shapes.filter(s => s.fill === AMBER).length, m.shapes.filter(s => s.fill.startsWith("url(")).length];
const clean = (m, why) => { assert.deepEqual([m.textOverlaps, m.wordsOutside, m.badContrast, m.shortFont], [[], [], [], []], `${why} geometry/contrast`); assert.ok(m.svgWidth <= m.figWidth + .6 && m.scrollW <= m.clientW + 1 && m.docW <= m.winW + 1, `${why} width`); assert.ok(m.viewBox[1] <= 2000.01, `${why} height ${m.viewBox[1]}`); };
try {
  await serverUp(BASE);
  const all = [...Object.values(FIX.locked), ...FIX.samples], gated = runGate(all.map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), true), progs = gated.map(g => fenceOf(g.text));
  progs.forEach((p, i) => assert.ok(p && p.includes("Diagram("), `${all[i].name}: gate dropped (${JSON.stringify(gated[i].log)})`));
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, serviceWorkers: "block" }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
    await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE })); await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
    const render = async p => { assert.deepEqual(await page.evaluate(x => window.__render(x), p), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); };
    await step(`${width}: Timeline mock look through gate, places as in the ref`, async () => {
      const spec = FIX.locked.timeline, data = parseDiagram(spec.source); await render(progs[0]); const m = await page.evaluate(measureFigure, textsOf(data)); assert.deepEqual([m.alt, m.role, m.title, m.titleInSvg], [spec.alt, "img", "", false]); assert.deepEqual(m.texts.map(t => t.text).sort(), [...spec.words].sort()); clean(m, "locked timeline");
      const ref = await page.evaluate(src => { const d = new DOMParser().parseFromString(src, "image/svg+xml").documentElement, g = (e, ...k) => k.map(x => e.getAttribute(x)); return { view: d.getAttribute("viewBox"), paths: [...d.querySelectorAll("path")].map(p => p.getAttribute("d")), texts: [...d.querySelectorAll("text")].map(t => [t.textContent, ...g(t, "x", "y", "font-size", "font-weight")]), plates: [...d.querySelectorAll("rect")].map(p => g(p, "x", "y", "width", "height", "rx")) }; }, readFileSync(join(ROOT, "tests/fixtures/kind-mock/ref-Timeline-one-3.svg"), "utf8"));
      const got = await page.evaluate(() => { const d = document.querySelector(".vw-fig svg"), g = (e, ...k) => k.map(x => e.getAttribute(x)); return { view: d.getAttribute("viewBox"), paths: [...d.querySelectorAll("path")].map(p => p.getAttribute("d")), texts: [...d.querySelectorAll("text")].map(t => [t.textContent, ...g(t, "x", "y", "font-size", "font-weight")]), plates: [...d.querySelectorAll("rect")].map(p => g(p, "x", "y", "width", "height", "rx")) }; });
      assert.deepEqual(got, ref); assert.deepEqual(paint(m), [2, 0], "amber = one disc and one plate"); assert.deepEqual(await page.evaluate(auditTimeline, { periods: data.periods, on: 1 }), []); await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-time-${width}.png`) });
    });
    await step(`${width}: Timeline from data: 1, 2, 7, 12, 16 stops, long words, no years; law; planted faults are red`, async () => {
      const mk = periods => ({ ok: true, v: 1, kind: "timeline", title: "", periods: periods.map(([label, ...events]) => ({ label, events })) }), run = (n, more) => mk(Array.from({ length: n }, (_, i) => [String(1500 + i * i * 7), `Stop number ${i + 1}`, ...(more ? ["a second line of words that wraps"] : [])]));
      const draw = async (data, emp = null) => { await render(programOf("From data.", data, emp)); const m = await page.evaluate(measureFigure, textsOf(data)); return { m, faults: [...await page.evaluate(auditTimeline, { periods: data.periods, on: Array.isArray(emp) ? emp.length : 0 }), ...await page.evaluate(auditRoom)] }; };
      const SAMPLES = { "1 stop": run(1, true), "2 stops": run(2), "7 stops": run(7, true), "12 stops": run(12), "16 stops": run(16, true), "60 letter name": mk([["1843", SIXTY], ["1850", "Clausius", SIXTY], ["1906", "Nernst"]]), "name under the year": mk([["The Industrial Revolution", "Watt"], ["1850", "Clausius"]]), "labels 1 2 3": mk([["1", "Read"], ["2", "Solve"], ["3", "Check"]]),
        "long labels": mk([["Industrial Revolution", "Steam engine", "coal and iron"], ["Enlightenment", "Reason"], ["1914-1918", "War"]]), "one 40 letter word": mk([["1843", "a" + "bcdefghij".repeat(4)], ["1850", "Clausius"]]), "long word beside a wide label": mk([["Spring", "Electroencephalography"], ["Summer", "Beta"]]), "17 letter label": mk([["Industrialisation", "Steam", "cold water and work is done on the piston"], ["1850", "Clausius"]]), "lines up to the edge": mk([["1843", "Joule", "on the piston until the pressure falls"], ["1850", "Clausius", "a second line of words that wraps"]]), "no names": mk([["1843"], ["1850", SIXTY, SIXTY], ["1906"]]), "code word": mk([["1843", "grade() runs"], ["1850", "check"]]) };
      for (const [name, data] of Object.entries(SAMPLES)) {
        const L = data.periods.map(p => p.label), rest = await draw(data), place = await page.evaluate(measurePlaces), texts = rest.m.texts.map(t => t.text), told = texts.filter(t => /^\d+ years?$/.test(t)).length; clean(rest.m, name); assert.deepEqual(rest.faults, [], name); assert.deepEqual(paint(rest.m), [0, 0], name);
        const y = L.map(l => /^\d{3,4}$/.test(l) ? +l : NaN), real = y.every(v => v > 0); assert.equal(told, real && L.length < 9 ? L.length - 1 : 0, `${name}: years texts`);
        if (L.length > 1) { const reach = await page.evaluate(loopReach); if (real) lawOk(reach, y.slice(1).map((v, i) => v - y[i]), name); else assert.ok(reach.every(v => Math.abs(v - 64) < .1), `${name}: equal loops ${reach}`); }
        for (const emp of [[L[0]], [L.at(-1), L[0]], [L[0], L[1]]]) if (emp.every(Boolean) && new Set(emp).size === emp.length) {
          const p = await draw(data, emp); clean(p.m, `${name} ${emp}`); assert.deepEqual(p.faults, [], `${name} ${emp}`); assert.deepEqual(paint(p.m), emp.length > 1 ? [2, 2] : [2, 0], `${name} ${emp}`);
          const now = await page.evaluate(measurePlaces), still = w => w.filter(x => !/^\d+ years?\|/.test(x)); assert.deepEqual([now.view, still(now.words)], [place.view, still(place.words)], `${name}: moved when ${emp} is picked`);
          if (emp.length > 1) assert.equal(p.m.texts.filter(t => /^\d+ years?$/.test(t.text) && t.weight === "620").length, real && L.length < 9 ? 1 : 0, `${name} ${emp}: sum text`);
        }
      }
      const yearTexts = async (labels, emp) => (await draw(mk(labels.map(l => [l, "Name"])), emp)).m.texts.map(t => t.text).filter(t => / years?$/.test(t));
      assert.deepEqual(await yearTexts(["44 BC", "14 BC", "100"]), ["30 years", "113 years"]); lawOk(await page.evaluate(loopReach), [30, 113], "over BC, no year 0"); assert.deepEqual(await yearTexts(["c. 1824", "1825"]), ["1 year"]); assert.deepEqual(await yearTexts(["44 BC", "14"]), ["57 years"], "14 beside a BC label is a year"); assert.deepEqual(await yearTexts(["44 BC", "14"], ["14", "44 BC"]), ["57 years"], "both picked"); assert.deepEqual(await yearTexts(["1", "2", "3"]), [], "1 2 3 are no years"); assert.deepEqual(await yearTexts(["1850", "1843"]), []); assert.deepEqual(await yearTexts(["1850", "c. 1850", "1860"]), ["0 years", "10 years"]);
      const six = mk([["1824", "Carnot"], ["1843", "Joule"], ["1850", "Clausius"], ["1877", "Boltzmann"], ["1900", "Planck"]]), three = await draw(six, ["1850", "1824", "1900"]); assert.deepEqual(paint(three.m), [2, 0], "three names = the first one");
      const look = async emp => { await draw(six, emp); return page.evaluate(() => { const c = document.querySelector(".vw-fig svg"), fills = [...c.querySelectorAll(".kf-plate,.kf-stop")].map(e => e.getAttribute("fill")); return { fills, at: [...c.children].filter(e => e.tagName !== "defs").map(e => [e.tagName, e.textContent, ...["x", "y", "d", "r", "transform", "width", "height", "font-size", "font-weight"].map(k => e.getAttribute(k))]) }; }); };
      const ab = await look(["1824", "1877"]), ba = await look(["1877", "1824"]), swap = f => f === "var(--fig2-acc)" ? "P" : f.startsWith("url(") ? "var(--fig2-acc)" : f; assert.deepEqual(ba.at, ab.at, "other order, same places"); assert.deepEqual(ba.fills.map(f => f.startsWith("url(") ? "P" : f), ab.fills.map(swap), "other order, colours changed over");
      const long = SAMPLES["60 letter name"], plant = async (change, emp) => { await draw(long, emp); await page.evaluate(change); return { m: await page.evaluate(measureFigure, textsOf(long)), faults: [...await page.evaluate(auditTimeline, { periods: long.periods, on: emp.length }), ...await page.evaluate(auditRoom)] }; };
      const red = [["name moved onto the next line", await plant(() => { const t = document.querySelectorAll(".vw-fig .kf-name"); t[1].setAttribute("y", +t[1].getAttribute("y") + 6); }, []), r => r.m.textOverlaps.length],
        ["another text 23 under a name", await plant(() => { const t = document.querySelectorAll(".vw-fig .kf-name"); t[1].textContent = "Other words"; }, []), r => r.m.textOverlaps.length],
        ["letters of a detail touch its name, 21 apart", await plant(() => { const t = [...document.querySelectorAll(".vw-fig .kf-word")].find(e => e.previousElementSibling.classList.contains("kf-name")); t.setAttribute("font-size", 30); }, []), r => r.m.textOverlaps.length],
        ["word on the track", await plant(() => document.querySelectorAll(".vw-fig .kf-name").forEach(t => t.setAttribute("x", 100)), []), r => r.faults.some(x => /on the track|on a stop/.test(x))],
        ["word 1 from a stop", await plant(() => { const t = document.querySelector(".vw-fig .kf-year"), c = document.querySelector(".vw-fig .kf-disc"), k = document.querySelector(".vw-fig svg").viewBox.baseVal.width / document.querySelector(".vw-fig svg").getBoundingClientRect().width; t.setAttribute("x", +t.getAttribute("x") - (t.getBoundingClientRect().left - c.getBoundingClientRect().right) * k + 1); }, []), r => r.faults.some(x => /^word [01]\.\d from a stop/.test(x)) && !r.faults.some(x => /on a stop/.test(x))],
        ["halo", await plant(() => document.querySelector(".vw-fig text[paint-order]").removeAttribute("stroke"), ["1843", "1850"]), r => r.faults.some(x => /^no halo/.test(x))],
        ["brightness", await plant(() => document.querySelectorAll(".vw-fig .kf-name").forEach(t => t.setAttribute("fill", "var(--fig2-d)")), []), r => r.faults.some(x => /^same brightness/.test(x))],
        ["thick line", await plant(() => document.querySelectorAll(".vw-fig .kf-track")[2].setAttribute("stroke-width", 19), []), r => r.faults.some(x => /^track line/.test(x))]];
      for (const [name, r, found] of red) assert.ok(found(r), `planted fault not found: ${name}`);
    });
    await step(`${width}: Mindmap mock look through gate`, async () => {
      const spec = FIX.locked.mindmap; await render(progs[1]); const m = await page.evaluate(measureFigure); assert.deepEqual([m.alt, m.role, m.title], [spec.alt, "img", ""]); clean(m, "locked mind map"); assert.deepEqual(m.viewBox, [420, 250]);
      const rects = m.shapes.filter(s => s.tag === "rect" && s.rx === "14"), paths = m.shapes.filter(s => s.tag === "path"), circles = m.shapes.filter(s => s.tag === "circle");
      assert.equal(circles.length, 0); assert.deepEqual(rects.map(r => [r.bbox.x, r.bbox.y, r.bbox.w, r.bbox.h, r.rx, r.fill]), [[146, 100, 128, 50, "14", "rgb(255, 166, 62)"], [160, 22, 100, 42, "14", "rgb(51, 41, 31)"], [160, 186, 100, 42, "14", "rgb(51, 41, 31)"]]);
      samePaths(paths.map(p => p.d), ["M210,100L210,64", "M210,150L210,186", "M160 43C119.63 43 119.63 22 79.26 22", "M260 43C296.735 43 296.735 22 333.47 22", "M160 207C131.275 207 131.275 228 102.55 228", "M260 207C288.84000000000003 207 288.84000000000003 228 317.68 228"]);
      assert.deepEqual(paths.map(p => [p.stroke, p.sw, p.fill]), Array.from({ length: 6 }, () => ["rgb(138, 125, 112)", 2, "none"]));
      const byText = Object.fromEntries(m.texts.map(t => [t.text, t]));
      for (const [txt, fs, wt, ax, ay, fill] of [["First law", 18, "700", 210, 131.3, "rgb(22, 17, 13)"], ["Heat", 18, "620", 210, 49.3, "rgb(243, 236, 227)"], ["Work", 18, "620", 210, 213.3, "rgb(243, 236, 227)"], ["Q in", 18, "620", 54, 28.3, "rgb(207, 198, 186)"], ["Q out", 18, "620", 366, 28.3, "rgb(207, 198, 186)"], ["W by gas", 18, "620", 54, 234.3, "rgb(207, 198, 186)"], ["W on gas", 18, "620", 366, 234.3, "rgb(207, 198, 186)"]]) { const t = byText[txt]; assert.ok(t, `${txt} missing`); assert.deepEqual([t.fs, t.weight, t.ax, t.ay, t.fill, t.spacing, t.anchor], [fs, wt, ax, ay, fill, "", "middle"], txt); assert.ok(t.family.includes("Space Grotesk")); }
      assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, 1); await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-mind-${width}.png`) });
    });
    await step(`${width}: Mindmap next/leaf look: pattern, amber, white way edge, leaf box`, async () => {
      const data = parseDiagram(FIX.locked.mindmap.source); assert.equal(data.ok, true);
      const W = "rgb(243, 236, 227)", LINE = "rgb(138, 125, 112)", M = "rgb(207, 198, 186)", ACC = "rgb(255, 166, 62)", BOX = "rgb(51, 41, 31)";
      const audit = async (emp, kind) => {
        await render(programOf("Mind.", data, emp)); const m = await page.evaluate(measureFigure); clean(m, `mind ${kind}`);
        return page.evaluate(() => { const svg = document.querySelector(".vw-fig svg"), cs = el => getComputedStyle(el); return { patterns: svg.querySelectorAll("defs pattern").length, rects: [...svg.querySelectorAll("rect")].filter(el => !el.closest("defs")).map(el => [el.getAttribute("x"), el.getAttribute("y"), el.getAttribute("width"), el.getAttribute("height"), el.getAttribute("rx"), el.getAttribute("fill"), cs(el).fill]), wires: [...svg.querySelectorAll(".kf-wire")].map(el => [el.getAttribute("d"), cs(el).stroke]), names: [...svg.querySelectorAll(".kf-name")].map(el => [el.textContent, cs(el).fill, cs(el).fontWeight, el.getAttribute("fill") || ""]) }; });
      };
      const next = await audit(["Work", "First law"], "next"); assert.equal(next.patterns, 1); assert.deepEqual(next.rects.map(r => r.slice(0, 5)), [["146", "100", "128", "50", "14"], ["160", "22", "100", "42", "14"], ["160", "186", "100", "42", "14"]]);
      assert.ok(/^url\(/.test(next.rects[0][5]) && next.rects[0][6].startsWith("url("), "near root pattern"); assert.equal(next.rects[1][6], BOX); assert.equal(next.rects[2][6], ACC);
      assert.deepEqual(next.wires.map(w => w[1]), [LINE, W, LINE, LINE, LINE, LINE]); assert.equal(next.wires[1][0], "M210,150L210,186");
      const nr = Object.fromEntries(next.names.map(n => [n[0], n.slice(1)])); assert.deepEqual(nr["First law"], [W, "700", "var(--fig2-two-w)"]); assert.deepEqual(nr["Work"], ["rgb(22, 17, 13)", "700", "var(--fig2-ink)"]); assert.deepEqual(nr["Heat"], [W, "620", "var(--fig2-w)"]); assert.deepEqual(nr["Q in"], [M, "620", "var(--fig2-m)"]);
      const leaf = await audit(["Work", "W by gas"], "leaf"); assert.equal(leaf.patterns, 1); assert.deepEqual(leaf.rects.map(r => r.slice(0, 5)), [["146", "100", "128", "50", "14"], ["160", "22", "100", "42", "14"], ["160", "186", "100", "42", "14"], ["2", "209", "104", "38", "14"]]);
      assert.ok(/^url\(/.test(leaf.rects[3][5]), "near leaf box pattern"); assert.equal(leaf.rects[2][6], ACC);
      assert.deepEqual(leaf.wires.map(w => w[1]), [LINE, LINE, LINE, LINE, W, LINE]); samePaths([leaf.wires[4][0]], ["M160 207C131.275 207 131.275 228 102.55 228"]);
      const nl = Object.fromEntries(leaf.names.map(n => [n[0], n.slice(1)])); assert.deepEqual(nl["Work"], ["rgb(22, 17, 13)", "700", "var(--fig2-ink)"]); assert.deepEqual(nl["W by gas"], [W, "700", "var(--fig2-two-w)"]); assert.deepEqual(nl["Q in"], [M, "620", "var(--fig2-m)"]);
      const rev = await audit(["First law", "Work"], "reversed"); assert.equal(rev.patterns, 1); assert.ok(/^url\(/.test(rev.rects[2][5]) && rev.rects[1][6] === BOX && rev.rects[0][6] === ACC, "mind reversed fills");
      assert.deepEqual(rev.wires.map(w => w[1]), [LINE, W, LINE, LINE, LINE, LINE], "mind reversed way");
      const rv = Object.fromEntries(rev.names.map(n => [n[0], n.slice(1)])); assert.deepEqual(rv["First law"], ["rgb(22, 17, 13)", "700", "var(--fig2-ink)"]); assert.deepEqual(rv["Work"], [W, "700", "var(--fig2-two-w)"]); assert.deepEqual(rv["Heat"], [W, "620", "var(--fig2-w)"]); assert.deepEqual(rv["Q in"], [M, "620", "var(--fig2-m)"]);
    });
    for (const spec of MOCK_MUTATED) await step(`${width}: ${spec.kind} mock frame survives same-length words/numbers`, async () => {
      const mutated = parseDiagram(spec.source); assert.equal(mutated.ok, true, spec.kind);
      await render(progs[spec.base]); const base = await page.evaluate(svgFrame);
      await render(programOf(spec.alt, mutated, spec.emphasis)); const got = await page.evaluate(svgFrame);
      assert.deepEqual(got.viewBox, base.viewBox, `${spec.kind} viewBox`);
      assert.deepEqual(got.marks, base.marks, `${spec.kind} marks`);
      assert.equal(got.texts.length, base.texts.length, `${spec.kind} text count`);
      assert.notDeepEqual(got.texts, base.texts, `${spec.kind} text differs`);
    });
    await step(`${width}: rules in rest and picked: corner, halo, brightness, fonts, overlaps; nothing moves when picked; planted faults are red`, async () => {
      const draw = async (spec, data, emp) => { assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(spec.alt, data, emp)), [], spec.name); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); return page.evaluate(measurePlaces); };
      let n = 0, last = null;
      for (const spec of [FIX.locked.mindmap, ...FIX.samples.filter(s => s.kind === "mindmap" && !s.chain), ...SHAPES]) {
        const data = parseDiagram(spec.source); assert.equal(data.ok, true, spec.name); const labels = (function f(x) { return [x.label, ...x.children.flatMap(f)]; })(data.root), once = labels.filter(l => labels.indexOf(l) === labels.lastIndexOf(l));
        const rest = await draw(spec, data, []); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} rest`); assert.deepEqual(await draw(spec, data, []), rest, `${spec.name} drawn twice`);
        for (const emp of [[once[0]], [once.at(-1), once[0]], [once[0], once[1]]]) if (emp.every(l => l && l.length <= 64) && new Set(emp).size === emp.length) { assert.deepEqual(await draw(spec, data, emp), rest, `${spec.name} moved when ${emp} is picked`); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} ${emp}`); n++; if (emp.length === 2 && labels.length > 2) last = [spec, data, emp]; }
      }
      assert.ok(n >= 20, `${n} picked drawings`);
      for (const [fault, want] of [["pill", /^corner/], ["halo", /^no halo/], ["moved", /line through|over/]]) { await draw(...last); await page.evaluate(plantFault, fault); const got = await page.evaluate(measureRules); assert.ok(got.some(x => want.test(x)), `planted ${fault} not found: ${got}`); }
    });
    await step(`${width}: Mindmap whole words: every row holds whole words of the source; a planted cut is red`, async () => {
      const cut = async data => (await page.evaluate(measureRepair, namesOf(data))).filter(f => /^a /.test(f)), bad = []; let last = null;
      for (const spec of [...CASES.filter(c => c.K === "Mindmap" && c.id.endsWith("rest")).map(c => ({ name: c.id, source: c.src })), ...FIX.samples.filter(s => s.kind === "mindmap" && !s.chain), { name: "two very long words", source: "mindmap\n  r[\"Phosphofructokinase\"]\n    a[\"Spectrophotometer\"]\n" }, { name: "long word under a long branch", source: "mindmap\n  root((Photosynthesis))\n    Light-dependent\n      Photophosphorylation\n    Calvin\n" }]) { const data = parseDiagram(spec.source); await render(programOf("Whole words.", data, [])); bad.push(...(await cut(data)).map(f => `${spec.name}: ${f}`)); last = data; }
      assert.deepEqual(bad, []); await page.evaluate(plantRepair, "cut"); assert.ok((await cut(last)).length, "planted cut not found");
    });
    await step(`${width}: AC4 long samples (${FIX.samples.length})`, async () => {
      for (let j = 0; j < FIX.samples.length; j++) {
        const spec = FIX.samples[j], why = `${spec.name}@${width}`;
        if (spec.chain) { assert.deepEqual(await page.evaluate(x => window.__render(x), progs[2 + j]), [], why); await page.waitForFunction(() => document.querySelector(".vw-fig .vw-cap"), null, { timeout: 10000 }); await page.evaluate(() => import("/client/cluck/openui_views/kind-mind.js").then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))); assert.deepEqual(await page.evaluate(() => [document.querySelector(".vw-fig .vw-cap")?.textContent, !!document.querySelector(".vw-fig svg")]), [spec.alt, false], `${why}: deeper than 3 levels = alt text, no drawing`); continue; }
        await render(progs[2 + j]); const stops = spec.kind === "timeline" ? textsOf(parseDiagram(spec.source)) : null, m = await page.evaluate(measureFigure, stops); assert.equal(m.alt, spec.alt, why); assert.equal(m.role, "img", why); assert.ok(m.texts.length > 0, why); clean(m, why);
        const sc = await page.evaluate(async () => { const ls = [...document.querySelectorAll(".vw-fig svg text")]; document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = ls.map(t => t.getBoundingClientRect().width); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = ls.map(t => t.getBoundingClientRect().width); return { a, b }; });
        const m32 = await page.evaluate(measureFigure, stops); await page.evaluate(() => { document.documentElement.style.fontSize = ""; }); const ratio = sc.b.reduce((x, y) => x + y, 0) / sc.a.reduce((x, y) => x + y, 0); assert.ok(sc.a.length > 0 && sc.a.every(w => w > 0) && ratio >= 1.9, `${why} growth ${ratio.toFixed(3)}`); assert.deepEqual([m32.textOverlaps, m32.wordsOutside, m32.badContrast, m32.shortFont], [[], [], [], []], `${why} at 32px`);
        const parsed = parseDiagram(spec.source), joined = m.texts.map(t => t.text).join("").replace(/\s+/g, ""); assert.equal(parsed.ok, true, why);
        if (spec.kind === "timeline") { assert.deepEqual(await page.evaluate(auditTimeline, { periods: parsed.periods }), [], why); assert.deepEqual(await page.evaluate(auditRoom), [], `${why} room`); assert.deepEqual(paint(m), [0, 0], `${why} no amber`); continue; }
        const a = await page.evaluate(auditFigure, { words: specWords(spec.kind, parsed), pieRing: false, kind: spec.kind });
        assert.deepEqual(a.broken, [], `${why} broken words`); assert.deepEqual(a.collisions, [], `${why} collisions`); assert.deepEqual(a.edgeBad, [], `${why} edge (4 free)`); assert.ok(frame248(spec.kind, parsed, m) || (a.emptyTop <= 40 && a.emptyBottom <= 40), `${why} empty space top ${a.emptyTop} bottom ${a.emptyBottom}`);
        { const labels = []; (function flat(n) { labels.push(n.label); for (const c of n.children || []) flat(c); })(parsed.root); for (const label of labels) for (const w of label.split(/\s+/)) assert.ok(joined.includes(w), `${why} word ${w}`); assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, 0, `${why} no amber`); assert.ok(m.shapes.some(s => s.tag === "rect" && s.rx === "14"), `${why} pills`); assert.equal(m.shapes.filter(s => s.tag === "circle").length, 0, `${why} no leaf dots`); if (labels.length >= 2) assert.ok(m.shapes.some(s => s.tag === "path" && /[LC]/.test(s.d || "")), `${why} connections`); }
      }
      assert.deepEqual(errs, []);
    });
    if (width === 390) await step("ink of 530 < 620 < 700 in both fonts (no font file with one weight)", async () => {
      const ink = await page.evaluate(async () => { const o = {}; for (const f of ["Space Grotesk", "Geist Mono"]) { o[f] = []; for (const w of [530, 620, 700]) { await document.fonts.load(`${w} 40px "${f}"`); const x = Object.assign(document.createElement("canvas"), { width: 700, height: 70 }).getContext("2d"); x.font = `${w} 40px "${f}"`; x.fillText("Check 1824", 4, 50); const d = x.getImageData(0, 0, 700, 70).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; o[f].push(Math.round(s / 255)); } } return o; });
      for (const [f, v] of Object.entries(ink)) assert.ok(v[0] * 1.02 < v[1] && v[1] * 1.02 < v[2], `${f} ink ${v}`); console.log("     ink", JSON.stringify(ink));
    });
    await step(`${width}: title outside svg only with data.title`, async () => {
      const data = { ok: true, v: 1, kind: "timeline", title: "Thermo milestones", periods: [{ label: "1824", events: ["Carnot"] }] }; await render(programOf("Who wrote the first law down?", data)); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), t = fig.querySelector(".kf-title"), cs = t && getComputedStyle(t); return { title: t?.textContent, inSvg: !!svg.querySelector(".kf-title"), before: t && svg ? !!(t.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING) : false, fs: cs?.fontSize, color: cs?.color, display: cs?.display, figText: fig.textContent, svgText: svg.textContent }; });
      assert.deepEqual([r.title, r.inSvg, r.before, r.display, r.color], ["Thermo milestones", false, true, "block", "rgb(207, 198, 186)"]); assert.ok(Math.abs(parseFloat(r.fs) - parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize))) < .05); assert.equal(r.svgText.includes("Thermo milestones"), false); assert.equal(r.figText.includes("Who wrote the first law down?"), false); assert.equal(r.figText.includes("Timeline"), false); await render(progs[1]); assert.equal(await page.evaluate(() => document.querySelectorAll(".vw-fig .kf-title").length), 0);
    });
    await step(`${width}: amber rule`, async () => {
      const tdata = parseDiagram(FIX.locked.timeline.source), mdata = parseDiagram(FIX.locked.mindmap.source);
      for (const [data, alt, emp, want] of [[tdata, "T", ["1850"], 2], [tdata, "T", ["1843", "1850"], 2], [tdata, "T", ["Clausius"], 0], [tdata, "T", ["Nope"], 0], [mdata, "M", ["First law"], 1], [mdata, "M", ["W work out"], 0], [mdata, "M", ["Nope"], 0]]) { await render(programOf(alt, data, emp)); const m = await page.evaluate(measureFigure); assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, want, `${data.kind} ${emp}`); }
      const dupT = { ok: true, v: 1, kind: "timeline", title: "", periods: [{ label: "Same", events: ["a"] }, { label: "Same", events: ["b"] }, { label: "Other", events: ["c"] }] }; for (const [e, want] of [[["Same"], 0], [["Other"], 2], [["Nope"], 0]]) { await render(programOf("Dup timeline.", dupT, e)); let m = await page.evaluate(measureFigure); assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, want, `timeline dup ${e}`); }
      const dupM = { ok: true, v: 1, kind: "mindmap", root: { label: "Same", children: [{ label: "Same", children: [] }, { label: "Other", children: [] }] } }; for (const [e, want] of [[["Same"], 0], [["Other"], 1], [["Nope"], 0]]) { await render(programOf("Dup mind.", dupM, e)); let m = await page.evaluate(measureFigure); assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, want, `mind dup ${e}`); }
      const ge = runGate([{ kind: "diagram", source: FIX.locked.timeline.source, alt: "Gate event emphasis.", emphasis: ["Clausius"] }], true)[0], gf = fenceOf(ge.text) || ""; assert.ok(/d = Diagram\("", "Gate event emphasis\.", null,/.test(gf));
    });
    await step(`${width}: alt/injection text only; bad data/overcap; lazy; flag off`, async () => {
      const label = "<img src=x onerror=1>", alt = "Injection label.", td = { ok: true, v: 1, kind: "timeline", title: "", periods: [{ label: "Year", events: [label] }] }, md = { ok: true, v: 1, kind: "mindmap", root: { label, children: [{ label: "Child", children: [] }] } };
      for (const [kind, data] of [["timeline", td], ["mindmap", md]]) { await render(programOf(alt, data)); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"); return { alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), text: [...svg.querySelectorAll("text")].map(t => t.textContent).join(" "), imgs: svg.querySelectorAll("img").length, on: [...svg.querySelectorAll("*")].some(el => [...el.attributes].some(a => /^on/i.test(a.name))) }; }); assert.deepEqual([r.alt, r.role, r.imgs, r.on], [alt, "img", 0, false]); assert.ok(r.text.replace(/\s+/g, "").includes(label.replace(/\s+/g, ""))); }
      const tBad = [{}, { kind: "timeline" }, { kind: "timeline", title: 5, periods: [] }, { kind: "timeline", title: "", periods: [] }, { kind: "timeline", title: "", periods: "x" }, { kind: "timeline", title: "", periods: [{ label: 1, events: [] }] }, { kind: "timeline", title: "", periods: [{ label: "A", events: "x" }] }, { kind: "timeline", title: "", periods: Array.from({ length: 50 }, (_, i) => ({ label: `P${i}`, events: ["e"] })) }];
      const mBad = [{}, { kind: "mindmap" }, { kind: "mindmap", root: {} }, { kind: "mindmap", root: { label: 5, children: [] } }, { kind: "mindmap", root: { label: "R", children: "x" } }, { kind: "mindmap", root: { label: "R", children: Array.from({ length: 50 }, (_, i) => ({ label: `N${i}`, children: [] })) } }, { kind: "mindmap", root: { label: "R", children: Array.from({ length: 7 }, (_, i) => ({ label: `N${i}`, children: [] })) } }];
      for (const [kind, arr, alt2] of [["timeline", tBad, "Bad timeline."], ["mindmap", mBad, "Bad mindmap."]]) for (const data of arr) { const prog = `root = View([bad, sib])\nbad = Diagram("", ${JSON.stringify(alt2)}, null, ${JSON.stringify(data)})\nsib = Text("Sibling still here.")`; assert.deepEqual(await page.evaluate(p => window.__render(p), prog), [], kind); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig?.querySelector("figcaption"); return { role: fig?.getAttribute("role"), alt: fig?.getAttribute("aria-label"), cap: cap?.textContent, svg: fig?.querySelectorAll("svg").length, sib: document.querySelector(".vw")?.textContent.includes("Sibling still here.") }; }); assert.deepEqual(r, { role: "img", alt: alt2, cap: alt2, svg: 0, sib: true }); }
      if (width === 390) {
        const off = runGate(Object.values(FIX.locked).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), false); for (const o of off) assert.ok(!o.text.includes("Diagram(") && !o.text.includes("mindmap") && !o.text.includes("timeline"));
        const fresh = async (program, valid) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p = await c.newPage(), reqs = []; p.on("request", r => { const m = /\/openui_views\/(kind-[^/]+\.js)$/.exec(new URL(r.url()).pathname); if (m) reqs.push(m[1]); }); await p.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE })); await p.goto(BASE + "/__kind_test__.html"); await p.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); assert.deepEqual(await p.evaluate(x => window.__render(x), program), []); if (valid) await p.waitForSelector(".vw-fig svg", { timeout: 10000 }); else for (let i = 0; i < 4; i++) await p.evaluate(() => new Promise(r => requestAnimationFrame(r))); await c.close(); return reqs; };
        assert.deepEqual(await fresh(`root = View([t])\nt = Text("No diagram here.")`, false), []); const tr = await fresh(programOf("Timeline only.", parseDiagram(FIX.locked.timeline.source), null), true), mr = await fresh(programOf("Mindmap only.", parseDiagram(FIX.locked.mindmap.source), null), true); assert.ok(tr.includes("kind-time.js") && !["kind-mind.js", "kind-flow.js", "kind-state.js", "kind-seq.js", "kind-pie.js"].some(x => tr.includes(x)), `tr ${tr}`); assert.ok(mr.includes("kind-mind.js") && !["kind-time.js", "kind-flow.js", "kind-state.js", "kind-seq.js", "kind-pie.js"].some(x => mr.includes(x)), `mr ${mr}`);
        for (const [kind, source] of Object.entries(FIX.overCap)) { const ps = parseDiagram(source); assert.equal(ps.ok, false); assert.equal(ps.code, "too_big", kind); } for (const r of runGate(Object.values(FIX.overCap).map(source => ({ kind: "diagram", source, alt: "Over cap." })), true)) assert.ok(!r.text.includes("Diagram(") && r.log.some(x => String(x).includes("too_big")));
      }
      assert.deepEqual(errs, []);
    });
    await ctx.close();
  }
} finally { await browser.close(); server.kill(); }
console.log(failures ? `${failures} FAIL` : "all ok"); process.exit(failures ? 1 : 0);
