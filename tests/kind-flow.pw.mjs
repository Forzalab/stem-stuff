// kind-flow.pw.mjs — AC1-AC7 for the Mermaid Diagram renderers through the real gate and real views.js.
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
import { parseDiagram } from "../api/_mermaid/parse.mjs";
import { pickTwo, wayEdges, treePathEdges } from "../client/cluck/openui_views/kind-layout.js";
import { measureGeometry, measureRules, measurePlaces, plantFault, measureRepair, plantRepair } from "./fixtures/kind-mock/geometry.mjs";
import { RED, namesOf } from "./fixtures/kind-mock/cases.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = join(ROOT, ".scratch");
const locked = {"flowchart":{"name":"Flowchart","source":"flowchart TD\n  T{T constant?}\n  U[ΔU = 0]\n  Q[Q = W]\n  F[Find ΔU]\n  T -->|yes| U\n  U --> Q\n  T -->|no| F\n  F --> Q\n","alt":"Which equation fits this process?","emphasis":["Q = W"],"words":["T constant?","yes","ΔU = 0","Q = W","no","Find ΔU"],"amber":"Q = W"},"state":{"name":"State","source":"stateDiagram-v2\n  [*] --> Trying\n  Trying --> Checking\n  Checking --> Solved: right\n  Solved --> [*]\n  state \"Cluck unlocks\" as C\n  Checking --> C: wrong\n","alt":"When does Cluck open?","emphasis":["Cluck unlocks"],"words":["Trying","Checking","right","Solved","wrong","Cluck unlocks"],"amber":"Cluck unlocks"}};
const samples = [{"name":"one node","source":"flowchart TD\n  A[Start]\n","alt":"One node.","emphasis":[]},{"name":"chain of six","source":"flowchart TD\n  A[One] --> B[Two] --> C[Three] --> D[Four] --> E[Five] --> F[Six]\n","alt":"A chain of six steps.","emphasis":[]},{"name":"branches join","source":"flowchart TD\n  A{Start} --> B[Left]\n  A --> C[Right]\n  B --> D[Join]\n  C --> D\n","alt":"Two branches join.","emphasis":[]},{"name":"loop back","source":"flowchart TD\n  A[Start] --> B[Check]\n  B --> C[Next]\n  C -->|back| B\n","alt":"A loop goes back.","emphasis":[]},{"name":"two edges","source":"flowchart TD\n  A[Start] --> B[End]\n  A -->|again| B\n","alt":"Two edges between the same nodes.","emphasis":[]},{"name":"self loop","source":"flowchart TD\n  A[Idle] --> B[Work]\n  B -->|retry| B\n  B --> A\n","alt":"A self loop and a return.","emphasis":[]},{"name":"long label","source":"flowchart TD\n  A[This label has exactly forty characters.] --> B[End]\n","alt":"A long wrapped label.","emphasis":[]},{"name":"no edge labels","source":"flowchart TD\n  A[Start] --> B[Middle] --> C[End]\n","alt":"No edge labels.","emphasis":[]},{"name":"six node graph","source":"flowchart TD\n  A[Alpha] --> B[Beta]\n  A --> C[Gamma]\n  B --> D[Delta]\n  C --> D\n  D --> E[Epsilon]\n  E --> F[Zeta]\n  A --> F\n","alt":"Six connected nodes.","emphasis":[]},{"name":"back from last","source":"flowchart TD\n  A[Alpha] --> B[Beta] --> C[Gamma] --> D[Delta]\n  D -->|again| A\n","alt":"A loop back to the start.","emphasis":[]},{"name":"sixty letter name","source":"flowchart TD\n  A[Thermodynamics equilibrium constant and stoichiometry entropy work] --> B[End]\n","alt":"A sixty letter name.","emphasis":[]},{"name":"no path","source":"flowchart TD\n  A[Alpha] --> B[Beta]\n  C[Gamma] --> D[Delta]\n","alt":"Two parts with no path between them.","emphasis":[]},{"name":"state largest","source":"stateDiagram-v2\n  [*] --> A\n  A --> B\n  B --> C\n  C --> D\n  D --> E\n  E --> F\n  F --> [*]\n","alt":"Six states in order with start and end.","emphasis":[]},{"name":"state loop back","source":"stateDiagram-v2\n  [*] --> A\n  A --> B\n  B --> C\n  C --> B\n  C --> [*]\n","alt":"A state goes back up.","emphasis":[]},{"name":"state sixty letter name","source":"stateDiagram-v2\n  [*] --> S\n  state \"Thermodynamics equilibrium constant and stoichiometry entropy work\" as S\n  S --> [*]\n","alt":"A sixty letter state name.","emphasis":[]},{"name":"state no path","source":"stateDiagram-v2\n  [*] --> Alpha\n  Alpha --> Beta\n  Gamma --> Delta\n  Delta --> [*]\n","alt":"Two state parts with no path between them.","emphasis":[]}];
samples.push({name:"code words and shapes",source:"flowchart TD\n  A([grade\u0028\u0029]) --> B(Check units)\n  B --> C((Done))\n".replace("grade()", "\"grade()\""),alt:"A call and three shapes.",emphasis:[]});
samples.push({name:"state back line",source:"stateDiagram-v2\n  [*] --> Idle\n  Idle --> Load\n  Load --> Check\n  Check --> Idle: retry\n  Check --> Save\n  Save --> Done\n",alt:"Five states with one line back.",emphasis:[]});
samples.push({name:"Flowchart B: diamond and two ends",source:"flowchart TD\n  D{Check both sides?} -->|left| B[Add mass]\n  D -->|right| C[Drop heat]\n  B --> E1[Write balance]\n  C --> E2[Check units]\n",alt:"A diamond with two ends.",emphasis:[]});
const legacy = [{"name":"text and callout","reply":"Here is a view:\n```openui\nroot = View([t, c])\nt = Text(\"Try once more.\")\nc = Callout(\"Hint\", \"Check the sign.\")\n```\n","program":"root = View([t, c])\nt = Text(\"Try once more.\")\nc = Callout(\"Hint\", \"Check the sign.\")","sha256":"8820cc85bc62f44a031622915e01740044c341f51111a065e867e2be3b8ec6a7"},{"name":"geometry","reply":"Here is a figure:\n```openui\nroot = View([g])\ng = Geometry(\"A 0,0; B 3,0; C 3,4\", [\"seg(A,B)\", \"seg(B,C)\", \"seg(C,A)\", \"right(B,A,C)\"], \"A right triangle.\")\n```\n","program":"root = View([g])\ng = Geometry(\"A 0,0; B 3,0; C 3,4\", [\"seg(A,B)\", \"seg(B,C)\", \"seg(C,A)\", \"right(B,A,C)\"], \"A right triangle.\")","sha256":"6961f0e83cca26175620e3e4c0ed7c0e227929b049f366a0d527bbfbcc1d25c4"},{"name":"plain text view","reply":"plain view:\n```openui\nroot = View([t])\nt = Text(\"Plain reply.\")\n```\n","program":"root = View([t])\nt = Text(\"Plain reply.\")","sha256":"27135335032c9698a01a2f948054fa5b6ecd71349b97a28a213a1ac8fd97cc4d"}];
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const PY = `
import json, sys
sys.path.insert(0, "tests"); sys.path.insert(0, "server")
from cluck_reply_checks import livefig, views_gate
ctx = livefig.context("KIND1", "A ladder leans on a wall. How long is the ladder?", "", [5.0])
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

const MOCK_MUTATED = [{ kind: "flowchart", base: 0, alt: locked.flowchart.alt, source: "flowchart TD\n  T{U dpotubou?}\n  U[ΔV = 0]\n  Q[R = X]\n  F[gjob ΔV]\n  T -->|zft| U\n  U --> Q\n  T -->|op| F\n  F --> Q\n", emphasis: ["R = X"] }, { kind: "state", base: 1, alt: locked.state.alt, source: "stateDiagram-v2\n  [*] --> Usjoh\n  Usjoh --> Difdljoh\n  Difdljoh --> Tpmwfe: sjhiu\n  Tpmwfe --> [*]\n  state \"Dmvdl vompdlt\" as C\n  Difdljoh --> C: xspoh\n", emphasis: ["Dmvdl vompdlt"] }];
const programOf = (alt, data, emp = null) => `root = View([d])\nd = Diagram("", ${JSON.stringify(alt)}, ${JSON.stringify(emp)}, ${JSON.stringify(data)})`;
const svgFrame = () => { const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal; return { viewBox: [vb.x, vb.y, vb.width, vb.height], marks: [...svg.querySelectorAll("*")].map(el => ({ tag: el.tagName.toLowerCase(), attrs: Object.fromEntries([...el.attributes].map(a => [a.name, a.value])) })), texts: [...svg.querySelectorAll("text")].map(t => t.textContent) }; };

function measureFigure() {
  const fig = document.querySelector(".vw-fig"); if (!fig) return { missing: "no .vw-fig" };
  const svg = fig.querySelector("svg"), cap = fig.querySelector("figcaption");
  if (!svg) return { missing: cap ? "fallback" : "no svg", alt: fig.getAttribute("aria-label"), cap: cap ? cap.textContent : "" };
  const shapes = []; for (const el of svg.querySelectorAll("rect,circle,path")) {
    if (el.closest("defs")) continue;
    const tag = el.tagName.toLowerCase(); if (tag === "path" && (el.classList.contains("kf-wire") || el.classList.contains("kf-arrow"))) continue;
    let s;
    if (tag === "rect") { const x = +el.getAttribute("x"), y = +el.getAttribute("y"), w = +el.getAttribute("width"), h = +el.getAttribute("height"); s = { k: "rect", x, y, w, h, bbox: { x, y, w, h } }; }
    else if (tag === "circle") { const cx = +el.getAttribute("cx"), cy = +el.getAttribute("cy"), r = +el.getAttribute("r"); s = { k: "circle", cx, cy, r, bbox: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } }; }
    else { const nums = (el.getAttribute("d") || "").match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [], pts = []; for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); s = { k: "poly", pts, bbox: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }; }
    s.el = el; shapes.push(s); }

  const boxShapes = shapes.filter(s => s.k !== "circle");
  const inside = (s, x, y, inset = 0) => {
    if (s.k === "rect") return x > s.x + inset && x < s.x + s.w - inset && y > s.y + inset && y < s.y + s.h - inset;
    if (s.k === "circle") return (x - s.cx) ** 2 + (y - s.cy) ** 2 < (s.r - inset) ** 2;
    let hit = false, far = true;
    for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
      const [xi, yi] = s.pts[i], [xj, yj] = s.pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
      const dx = xj - xi, dy = yj - yi, L = Math.hypot(dx, dy) || 1;
      if (inset && Math.abs((x - xi) * dy - (y - yi) * dx) / L < inset) far = false;
    }
    return hit && far;
  };
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { el, text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, inNode: el.classList.contains("kf-name"), cls: el.getAttribute("class") || "", grp: null }; }); for (const t of texts) if (t.inNode) { const own = boxShapes.find(s => inside(s, t.x + t.w / 2, t.y + t.h / 2, 0)); t.grp = own ? own.el : null; }
  const overlap = (a, b, tol = 0) => Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w) - tol && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h) - tol;
  const textOverlaps = [], textEdge = [], throughNode = [], throughLabel = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (overlap(texts[i], texts[j], 0.15)) textOverlaps.push([texts[i].text, texts[j].text]);
  for (const t of texts) {
    if (t.inNode) {
      const own = shapes.filter(s => s.el === t.grp), corners = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
      if (!own.length || !corners.every(([x, y]) => own.some(s => inside(s, x, y, 0.15)))) textEdge.push(`outside:${t.text}`);
      for (const s of shapes) if (s.el !== t.grp && overlap(t, s.bbox, 0.1)) textEdge.push(`other:${t.text}`);
    } else for (const s of shapes) if (overlap(t, s.bbox, 0.1)) textEdge.push(`edge:${t.text}`);
  }
  const wires = [...svg.querySelectorAll("path.kf-wire")].map(p => { const L = p.getTotalLength(), n = Math.max(1, Math.ceil(L)), samples = []; for (let k = 0; k <= n; k++) { const q = p.getPointAtLength(L * k / n); samples.push([q.x, q.y]); } return { p, L, samples }; });
  const pathOrder = [...svg.querySelectorAll("path.kf-wire,path.kf-arrow")], headEls = [];
  let current = -1; for (const el of pathOrder) { if (el.classList.contains("kf-wire")) current = wires.findIndex(w => w.p === el); else if (current >= 0) headEls.push({ el, wire: current }); }
  for (const w of wires) for (const [x, y] of w.samples) {
    for (const s of shapes) if (inside(s, x, y, 0.3)) { throughNode.push(`node@${x},${y}`); break; }
    for (const t of texts) if (x > t.x - 0.4 && x < t.x + t.w + 0.4 && y > t.y - 0.4 && y < t.y + t.h + 0.4) { throughLabel.push(t.text); break; }
  }
  const shareFirst = (i, j) => {
    const a = wires[i], b = wires[j]; if (a.L < 1 || b.L < 1) return false;
    const pa = a.p.getPointAtLength(0), pb = b.p.getPointAtLength(0), qa = a.p.getPointAtLength(1), qb = b.p.getPointAtLength(1), da = Math.hypot(qa.x - pa.x, qa.y - pa.y) || 1, db = Math.hypot(qb.x - pb.x, qb.y - pb.y) || 1;
    return Math.hypot(pa.x - pb.x, pa.y - pb.y) < 0.75 && (qa.x - pa.x) / da * (qb.x - pb.x) / db + (qa.y - pa.y) / da * (qb.y - pb.y) / db > 0.99;
  };
  const edgeClose = [];
  for (let i = 0; i < wires.length; i++) for (let j = i + 1; j < wires.length; j++) {
    if (shareFirst(i, j)) continue;
    let run = 0, worst = 0; const stepI = Math.max(1, Math.ceil(wires[i].L / 500));
    for (let k = 0; k < wires[i].samples.length; k += stepI) { const [x, y] = wires[i].samples[k]; let dmin = Infinity; for (const [u, v] of wires[j].samples) { const d = Math.hypot(x - u, y - v); if (d < dmin) dmin = d; } if (dmin < 0.5 * 20) { run += stepI; worst = Math.max(worst, run); } else run = 0; }
    if (worst > 0.5 * 20) edgeClose.push(`${i}-${j}:${worst}`);
  }
  const headNear = [];
  for (const { el, wire: own } of headEls) {
    const L = el.getTotalLength(), n = Math.max(1, Math.ceil(L)), samples = []; for (let k = 0; k <= n; k++) { const q = el.getPointAtLength(L * k / n); samples.push([q.x, q.y]); }
    for (let j = 0; j < wires.length; j++) if (j !== own) { let dmin = Infinity; for (const [x, y] of samples) for (const [u, v] of wires[j].samples) { const d = Math.hypot(x - u, y - v); if (d < dmin) dmin = d; } if (dmin < 0.25 * 20) headNear.push(`${j}->${own}:${dmin.toFixed(1)}`); }
  }
  const diamondLeaves = [], nearV = (p, v) => Math.hypot(p[0] - v[0], p[1] - v[1]) < 12.6;
  for (const s of shapes) if (s.k === "poly") {
    const xs = s.pts.map(p => p[0]), ys = s.pts.map(p => p[1]);
    const V = { top: [s.pts.find(p => p[1] === Math.min(...ys))[0], Math.min(...ys)], right: [Math.max(...xs), s.pts.find(p => p[0] === Math.max(...xs))[1]], bottom: [s.pts.find(p => p[1] === Math.max(...ys))[0], Math.max(...ys)], left: [Math.min(...xs), s.pts.find(p => p[0] === Math.min(...xs))[1]] };
    const distSeg = (x, y, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
    const segs = s.pts.slice(1).map((p, i) => [s.pts[i], p]);
    const starts = wires.map(w => w.p.getPointAtLength(0)).map(q => [q.x, q.y]).filter(q => inside(s, q[0], q[1], 0.05) || Math.min(...segs.map(seg => distSeg(q[0], q[1], seg))) < 12.5);
    if (starts.length === 2) {
      if (!nearV(starts[0], V.bottom)) diamondLeaves.push("first not bottom");
      if (!nearV(starts[1], V.right) && !nearV(starts[1], V.left)) diamondLeaves.push("second not side corner");
    } else if (starts.length === 3) {
      if (!nearV(starts[0], V.bottom) || !nearV(starts[1], V.right) || !nearV(starts[2], V.left)) diamondLeaves.push("3 not bottom/right/left");
    } else if (starts.length > 3) {
      for (let k = 0; k < starts.length; k++) if (![V.bottom, V.right, V.left].some(v => nearV(starts[k], v))) diamondLeaves.push("extra not corner");
    }
  }
  const parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); if (!m) return null; const a = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: a[0], g: a[1], b: a[2] }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const bgOf = el => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (getComputedStyle(n).backgroundColor !== "rgba(0, 0, 0, 0)") { const c = parse(getComputedStyle(n).backgroundColor); if (c) return c; } return { r: 23, g: 19, b: 15 }; };
  const fillColors = el => { const raw = getComputedStyle(el).fill; if (/^url/.test(raw)) return [{ r: 61, g: 87, b: 26 }, { r: 47, g: 71, b: 15 }]; const c = parse(raw); return c ? [c] : null; };
  const badContrast = [];
  for (const t of texts) { const fg = parse(getComputedStyle(t.el).fill), bgs = t.inNode && t.grp ? fillColors(t.grp) : [bgOf(t.el)], ratio = fg && bgs ? Math.min(...bgs.map(bg => contrast(fg, bg))) : 0; if (!(ratio >= 4.5)) badContrast.push(`${t.text}:${ratio.toFixed(2)}`); }
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;visibility:hidden;background-color:var(--fig2-acc)"; fig.append(probe);
  const acc = getComputedStyle(probe).backgroundColor; probe.remove();
  const amberEls = shapes.filter(s => getComputedStyle(s.el).fill === acc).map(s => s.el), amberTexts = texts.filter(t => t.inNode && amberEls.includes(t.grp)).map(t => t.text);
  const flowKind = svg.getAttribute("data-kind") === "flowchart", tailLimit = flowKind ? 20 : 10, tails = [], minTail = [];
  for (const { el, wire } of headEls) {
    const w = wires[wire]; let tail = 0;
    if (w.samples.length >= 2) {
      const n = w.samples.length, last = w.samples[n - 1], prev = w.samples[n - 2], ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]); let j = n - 1;
      while (j > 0) { const dx = w.samples[j][0] - w.samples[j - 1][0], dy = w.samples[j][1] - w.samples[j - 1][1], a = Math.atan2(dy, dx); let diff = Math.abs(a - ang); if (diff > Math.PI) diff = 2 * Math.PI - diff; if (diff > 0.15) break; j--; }
      tail = (n - 1 - j) * (w.L / (n - 1));
    }
    tails.push(+tail.toFixed(2)); if (tail < tailLimit - 0.01) minTail.push(`${wire}:${tail.toFixed(1)}`);
  }
  const stems = [];
  for (let i = 0; i < wires.length; i++) for (let j = i + 1; j < wires.length; j++) if (shareFirst(i, j)) {
    const a = wires[i], b = wires[j], pa = a.p.getPointAtLength(0), pb = b.p.getPointAtLength(0), qa = a.p.getPointAtLength(1), qb = b.p.getPointAtLength(1), da = Math.hypot(qa.x - pa.x, qa.y - pa.y) || 1, db = Math.hypot(qb.x - pb.x, qb.y - pb.y) || 1;
    if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < 0.75 && (qa.x - pa.x) / da * (qb.x - pb.x) / db + (qa.y - pa.y) / da * (qb.y - pb.y) / db > 0.99) stems.push({ n: 2, len: +Math.min(a.L, b.L).toFixed(2) });
  }
  const sr = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect();
  return { viewBox: [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height], texts: texts.map(t => t.text), amber: amberEls.length, amberTexts, patterns: svg.querySelectorAll("defs pattern").length, badContrast, textOverlaps, textEdge, throughNode, throughLabel, edgeClose, headNear, diamondLeaves, tails, tailMin: tails.length ? Math.min(...tails) : 999, minTail, stems, svgWidth: sr.width, figWidth: fr.width, scrollW: fig.scrollWidth, clientW: fig.clientWidth, docW: document.documentElement.scrollWidth, winW: innerWidth, alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role") };
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0;padding:0}#stage{padding:8px;box-sizing:border-box;width:min(100vw - 32px,420px);margin:0 auto}#mount{width:100%}</style></head>
<body class="ai-skin ai-box"><div id="stage"><div class="vw" id="mount"></div></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; window.__ready = true;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); };
</script></body></html>`;

function toneAudit() {
  const svg = document.querySelector(".vw-fig svg"), cs = el => getComputedStyle(el), out = [], C = { box: "rgb(51, 41, 31)", line: "rgb(138, 125, 112)", w: "rgb(243, 236, 227)", m: "rgb(207, 198, 186)", d: "rgb(159, 147, 134)", ink: "rgb(22, 17, 13)", acc: "rgb(255, 166, 62)", panel: "rgb(30, 24, 19)", two: "rgb(61, 87, 26)", twoD: "rgb(47, 71, 15)", twoW: "rgb(243, 236, 227)" };
  const shapes = [...svg.querySelectorAll("rect,path,circle")].filter(el => !el.closest("defs")), nodeShapes = shapes.filter(el => { const tag = el.tagName.toLowerCase(); return tag !== "circle" && !el.classList.contains("kf-wire") && !el.classList.contains("kf-arrow"); });
  const patRects = [...svg.querySelectorAll("defs pattern rect")];
  if (patRects.length && (patRects.length !== 2 || cs(patRects[0]).fill !== C.two || cs(patRects[1]).fill !== C.twoD)) out.push("pattern colours " + patRects.map(r => cs(r).fill).join("/"));
  const amber = nodeShapes.filter(el => cs(el).fill === C.acc), near = nodeShapes.filter(el => /^url/.test(cs(el).fill)), any = amber.length > 0 || near.length > 0;
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { el, text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, cls: el.getAttribute("class") || "" }; });
  const shapeFor = t => nodeShapes.find(el => { try { return el.isPointInFill(new DOMPoint(t.x + t.w / 2, t.y + t.h / 2)); } catch { return false; } });
  for (const el of nodeShapes) {
    const tag = el.tagName.toLowerCase(), fillAttr = el.getAttribute("fill") || "", s = cs(el);
    if (tag === "rect") {
      if (el.getAttribute("rx") !== "14") out.push("rect rx " + el.getAttribute("rx")); if (s.stroke !== "none") out.push("rect outlined");
      if (fillAttr === "var(--fig2-box)") { if (s.fill !== C.box) out.push("box fill " + s.fill); } else if (fillAttr === "var(--fig2-acc)") { if (s.fill !== C.acc) out.push("acc fill " + s.fill); }
      else if (/^url\(/.test(fillAttr)) { if (!/^url/.test(s.fill) || !svg.querySelector("defs pattern")) out.push("near rect missing pattern"); } else out.push("rect fill attr " + fillAttr);
    } else {
      const isNear = /^url\(/.test(fillAttr), want = fillAttr === "var(--fig2-acc)" ? C.acc : C.box;
      if (parseFloat(s.strokeWidth) !== 8) out.push("diamond sw " + s.strokeWidth);
      if (isNear) { if (!/^url/.test(s.fill) || !/^url/.test(s.stroke) || !svg.querySelector("defs pattern")) out.push("near diamond pattern"); } else if (s.fill !== want || s.stroke !== want) out.push(`diamond ${s.fill}/${s.stroke} != ${want}`);
    }
  }
  for (const t of texts) {
    const s = cs(t.el);
    if (t.cls.includes("kf-name")) { const sh = shapeFor(t); if (!sh) { out.push(`name without shape ${t.text}`); continue; } const fillAttr = sh.getAttribute("fill") || "", wt = s.fontWeight;
      if (fillAttr === "var(--fig2-box)") { if (s.fill !== C.w || wt !== "620") out.push(`box name ${t.text} ${s.fill}/${wt}`); } else if (fillAttr === "var(--fig2-acc)") { if (s.fill !== C.ink || wt !== "700") out.push(`acc name ${t.text} ${s.fill}/${wt}`); }
      else if (/^url\(/.test(fillAttr)) { if (s.fill !== C.twoW || wt !== "700" || t.el.getAttribute("fill") !== "var(--fig2-two-w)") out.push(`near name ${t.text} ${s.fill}/${wt}/${t.el.getAttribute("fill")}`); } else out.push("name shape fill " + fillAttr); }
    else if (t.cls.includes("kf-word")) {
      if (s.fill === C.w) { if (!any) out.push("w word without emphasis"); if (s.fontWeight !== "700") out.push(`way word weight ${t.text} ${s.fontWeight}`); }
      else if (s.fill === (any ? C.d : C.m)) { if (s.fontWeight !== "530") out.push(`word weight ${t.text} ${s.fontWeight}`); } else out.push(`word fill ${t.text} ${s.fill}`);
    }
  }
  for (const el of svg.querySelectorAll(".kf-wire,.kf-arrow")) {
    const s = cs(el), st = s.stroke; if (parseFloat(s.strokeWidth) !== 2) out.push("wire sw " + s.strokeWidth); if (s.fill !== "none") out.push("wire fill " + s.fill);
    if (st === C.m) { if (any) out.push("m wire during emphasis"); } else if (st === C.line) { if (!any) out.push("line wire without emphasis"); } else if (st === C.w) { if (!any) out.push("w wire without emphasis"); } else out.push("wire stroke " + st);
  }
  for (const el of svg.querySelectorAll("circle")) { if (el.closest("defs")) continue; const s = cs(el), r = +el.getAttribute("r");
    if (r === 12) { if (s.fill !== C.panel || s.stroke !== "none") out.push("halo"); } else if (Math.abs(r - 6.1) < 0.01) { if (s.fill !== C.panel || s.stroke !== C.m || parseFloat(s.strokeWidth) !== 5) out.push("ring inner"); }
    else if (r === 13) { if (s.fill !== "none" || s.stroke !== C.m || parseFloat(s.strokeWidth) !== 2) out.push("ring outer"); } else out.push("circle r " + r);
  }
  return out;
}
const lineGrow = page => page.evaluate(async () => {
  const svg = document.querySelector(".vw-fig svg"), el = [...svg.querySelectorAll(".kf-wire,.kf-arrow")].find(e => { const s = getComputedStyle(e); return parseFloat(s.strokeWidth) > 0 && s.stroke !== "none"; }); if (!el) return null;
  const w = () => { const s = getComputedStyle(el), c = svg.getScreenCTM(), k = c ? Math.hypot(c.a, c.b) : svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, sw = parseFloat(s.strokeWidth); return { px: s.vectorEffect === "non-scaling-stroke" ? sw : sw * k, ve: s.vectorEffect }; };
  document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = w(); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = w(); document.documentElement.style.fontSize = ""; return { a, b, ratio: b.px / a.px };
});
const lineOk = (lg, why) => assert.ok(lg && lg.ratio >= 1.9 && lg.a.ve !== "non-scaling-stroke" && lg.b.ve !== "non-scaling-stroke", `${why} line growth ${JSON.stringify(lg)}`);
const port = await (async () => { let p; do { p = await freePort(); } while (p < 8900); return p; })(), BASE = `http://127.0.0.1:${port}`;
const server = spawn("python3", [join(ROOT, "server/http_server/serve.py"), String(port)], { env: { ...process.env, STEM_TODAY: "2026-10-23", FIG_DIAGRAM: "1" }, stdio: "ignore" });
let failures = 0;
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message || e).slice(0, 900)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  await serverUp(BASE);
  const all = [...Object.values(locked), ...samples, ...Object.values(locked).map(c => ({ ...c, name: c.name + " no emphasis", emphasis: [] }))];
  const gated = runGate([...all.slice(0, 10).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), ...all.slice(10).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis }))], true);
  const progs = gated.map(g => fenceOf(g.text));
  progs.forEach((p, i) => assert.ok(p && p.includes("Diagram("), `${all[i].name}: gate dropped (${gated[i].log})`));
  await step("AC6 way units: pickTwo / wayEdges / treePathEdges", async () => {
    const items = [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "A" }], nodes = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], edges = [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "d" }, { from: "a", to: "d" }], tree = [{ from: "r", to: "a" }, { from: "r", to: "b" }, { from: "a", to: "l1" }, { from: "b", to: "l2" }];
    assert.deepEqual(pickTwo(items, ["A"]), { one: null, near: null }, "ambiguous label"); assert.deepEqual(pickTwo(items, ["a"]), { one: "a", near: null }, "id wins"); assert.deepEqual(pickTwo(items, ["A", "B"]), { one: "b", near: null }, "skip ambiguous label"); assert.deepEqual(pickTwo(items, ["b", "a", "a", "c"]), { one: "b", near: "a" }, "first two unique");
    assert.deepEqual(pickTwo([{ id: "x", label: "y" }, { id: "y", label: "x" }], ["x"]), { one: "x", near: null }, "id wins over label"); assert.deepEqual(pickTwo(items, "a"), { one: "a", near: null }, "string emphasis"); assert.deepEqual(pickTwo(items, []), { one: null, near: null }, "empty");
    assert.deepEqual([...wayEdges(nodes, edges, "a", "c")].sort(), [0, 1], "forward path"); assert.deepEqual([...wayEdges(nodes, edges, "c", "a")].sort(), [0, 1], "undirected fallback"); assert.deepEqual([...wayEdges(nodes, edges, "d", "b")].sort(), [1, 2], "reverse tree path"); assert.deepEqual([...wayEdges(nodes, edges, "a", "a")], [], "same node"); assert.deepEqual([...wayEdges(nodes, edges, "a", "missing")], [], "missing node"); assert.deepEqual([...wayEdges(nodes, [{ from: "a", to: "a" }, { from: "a", to: "b" }], "a", "b")], [1], "self edges ignored");
    assert.deepEqual([...treePathEdges(tree, "r", "l2")].sort(), [1, 3], "tree down"); assert.deepEqual([...treePathEdges(tree, "l1", "l2")].sort(), [0, 1, 2, 3], "tree across"); assert.deepEqual([...treePathEdges(tree, "r", "r")], [], "tree same"); assert.deepEqual([...treePathEdges(tree, "r", "missing")], [], "tree missing");
    assert.deepEqual([...wayEdges(nodes, [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "a", to: "c" }], "a", "c")], [2], "shortest path"); assert.deepEqual([...wayEdges(nodes, [{ from: "a", to: "b" }, { from: "b", to: "d" }, { from: "a", to: "c" }, { from: "c", to: "d" }], "a", "d")].sort(), [0, 1], "tie first arrow");
    assert.deepEqual([...wayEdges(nodes, [{ from: "a", to: "c" }, { from: "c", to: "d" }, { from: "a", to: "b" }, { from: "b", to: "d" }], "a", "d")].sort(), [0, 1], "tie source order"); assert.deepEqual([...wayEdges(nodes, [{ from: "c", to: "a" }], "a", "c")], [0], "wrong direction fallback"); assert.deepEqual([...wayEdges(nodes, [{ from: "a", to: "b" }, { from: "c", to: "d" }], "a", "d")], [], "no path");
  });
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, serviceWorkers: "block" });
    const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
    await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
    await step(`${width}: AC1 locked Flowchart + State via real gate + real renderer, words, shots`, async () => {
      for (let i = 0; i < 2; i++) {
        const spec = Object.values(locked)[i], program = progs[i];
        assert.doesNotMatch(program, /source|flowchart TD|stateDiagram/, "gate keeps data only");
        assert.deepEqual(await page.evaluate(p => window.__render(p), program), []);
        await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        const m = await page.evaluate(measureFigure);
        assert.equal(m.alt, spec.alt); assert.equal(m.role, "img"); assert.deepEqual([...m.texts].sort(), [...spec.words].sort());
        assert.equal(m.amber, 1); assert.equal(m.patterns, 0); assert.deepEqual(m.amberTexts, [spec.amber]);
        assert.deepEqual(m.badContrast, []); assert.deepEqual(m.textOverlaps, []); assert.deepEqual(m.textEdge, []); assert.deepEqual(m.throughNode, []); assert.deepEqual(m.throughLabel, []); assert.deepEqual(m.edgeClose, []); assert.deepEqual(m.headNear, []); assert.deepEqual(m.diamondLeaves, []); assert.deepEqual(m.minTail, []); assert.ok(m.tailMin >= (i === 0 ? 19.99 : 9.99), `tailMin ${m.tailMin}`);
        assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked ${spec.name} tone`); lineOk(await lineGrow(page), `${width} locked ${spec.name}`);
        assert.ok(m.svgWidth <= m.figWidth + 0.6 && m.scrollW <= m.clientW + 1);
        if (i === 0) { const cs = await page.evaluate(() => ["T constant?", "ΔU = 0", "Q = W"].map(t => { const svg = document.querySelector(".vw-fig svg"), tx = [...svg.querySelectorAll("text")].find(n => n.textContent === t), b = tx.getBBox(), mx = b.x + b.width / 2, my = b.y + b.height / 2, sh = [...svg.querySelectorAll("rect,path")].filter(e => !e.closest("defs") && !e.classList.contains("kf-wire") && !e.classList.contains("kf-arrow")).find(e => { try { return e.isPointInFill(new DOMPoint(mx, my)); } catch { return false; } }), sb = sh.getBBox(); return sb.x + sb.width / 2; })); assert.ok(cs.every(x => Math.abs(x - cs[0]) < 0.01), `diamond main column ${cs}`); }
        await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-flow-${spec.name.toLowerCase()}-${width}.png`) });
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC1b Flowchart B geometry`, async () => {
      const idx = samples.findIndex(s => s.name === "Flowchart B: diamond and two ends"), prog = progs[2 + idx];
      assert.deepEqual(await page.evaluate(p => window.__render(p), prog), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
      const g = await page.evaluate(measureGeometry);
      assert.deepEqual(g.wordClose, [], `Flowchart B words <4 from line/head: ${g.wordClose}`); assert.deepEqual(g.shortLegs, [], `Flowchart B short line legs: ${g.shortLegs}`);
      const rule = await page.evaluate(() => { const svg = document.querySelector(".vw-fig svg"), shapes = [...svg.querySelectorAll("rect,path")].filter(el => !el.closest("defs") && !el.classList.contains("kf-wire") && !el.classList.contains("kf-arrow")), node = label => { const tx = [...svg.querySelectorAll("text.kf-name")].find(el => el.textContent === label), b = tx.getBBox(), cx = b.x + b.width / 2, cy = b.y + b.height / 2, sh = shapes.find(el => { try { return el.isPointInFill(new DOMPoint(cx, cy)); } catch { return false; } }), sb = sh.getBBox(); return { cx: sb.x + sb.width / 2, cy: sb.y + sb.height / 2, w: sb.width, h: sb.height }; }, wires = [...svg.querySelectorAll("path.kf-wire")].map(el => { const L = el.getTotalLength(), n = Math.max(2, Math.ceil(L / 0.5)), pts = []; for (let k = 0; k <= n; k++) { const q = el.getPointAtLength(L * k / n); pts.push([q.x, q.y]); } return pts; }), D = node("Check both sides?"), B = node("Add mass"), C = node("Drop heat"), E1 = node("Write balance"), E2 = node("Check units"), straight = (a, b) => wires.some(pts => pts.every(p => Math.abs(p[0] - pts[0][0]) < 0.01) && Math.abs(pts[0][0] - a.cx) < 0.01 && Math.abs(pts[0][1] - (a.cy + a.h / 2 + 6)) < 1 && Math.abs(pts.at(-1)[1] - (b.cy - b.h / 2 - 6)) < 1), side = wires.some(pts => pts.length > 2 && Math.abs(pts[0][0] - (D.cx + D.w / 2 + 6)) < 0.01 && Math.abs(pts[0][1] - D.cy) < 0.01 && Math.abs(pts.at(-1)[0] - C.cx) < 0.01 && Math.abs(pts.at(-1)[1] - (C.cy - C.h / 2 - 6)) < 1); return { same: [Math.abs(B.cx - D.cx) < 0.01, Math.abs(E1.cx - B.cx) < 0.01, Math.abs(E2.cx - C.cx) < 0.01], straight: [straight(D, B), straight(B, E1), straight(C, E2)], side }; }); assert.deepEqual(rule, { same: [true, true, true], straight: [true, true, true], side: true }, "Flowchart B unary centred/straight + diamond first bottom/second side");
    });
    await step(`${width}: the word of a line is nearer to its own line than to every other line`, async () => {
      const bad = [];
      for (let j = 0; j < samples.length + 2; j++) {
        assert.deepEqual(await page.evaluate(p => window.__render(p), progs[j]), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        for (const w of (await page.evaluate(measureGeometry)).wordOwn) bad.push(`${all[j].name}: ${w}`);
      }
      assert.deepEqual(bad, []);
    });
    await step(`${width}: rules in rest and picked: corner, halo, brightness, fonts, overlaps; nothing moves when picked; planted faults are red`, async () => {
      const draw = async (spec, data, emp) => { assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(spec.alt, data, emp)), [], spec.name); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); return page.evaluate(measurePlaces); };
      let n = 0, last = null;
      for (const spec of [...Object.values(locked), ...samples]) {
        const data = parseDiagram(spec.source); assert.equal(data.ok, true, spec.name); const labels = data.nodes.map(x => x.label).filter(Boolean), once = labels.filter(l => labels.indexOf(l) === labels.lastIndexOf(l));
        const rest = await draw(spec, data, []); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} rest`); assert.deepEqual(await draw(spec, data, []), rest, `${spec.name} drawn twice`);
        for (const emp of [[once[0]], [once.at(-1), once[0]], [once[0], once[1]]]) if (emp.every(l => l && l.length <= 64) && new Set(emp).size === emp.length) { assert.deepEqual(await draw(spec, data, emp), rest, `${spec.name} moved when ${emp} is picked`); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} ${emp}`); n++; if (emp.length === 2 && labels.length > 2) last = [spec, data, emp]; }
      }
      assert.ok(n >= 40, `${n} picked drawings`);
      for (const [fault, want] of [["pill", /^corner/], ["halo", /^no halo/], ["bright", /^same brightness/], ["moved", /box over box|word wider/]]) { await draw(...last); await page.evaluate(plantFault, fault); const got = await page.evaluate(measureRules); assert.ok(got.some(x => want.test(x)), `planted ${fault} not found: ${got}`); }
    });
    await step(`${width}: repair rules: whole words, side lines 12 apart without a needless crossing, no start in an arrow head; planted faults are red`, async () => {
      const draw = async (data, emp, why) => { assert.deepEqual(await page.evaluate(p => window.__render(p), programOf("Repair.", data, emp)), [], why); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); }, bad = [];
      let last = null;
      for (const spec of RED.filter(r => ["flowchart", "state"].includes(r.kind))) {
        const data = parseDiagram(spec.src); assert.equal(data.ok, true, spec.name); let rest = null;
        for (const emp of [[], spec.picks.slice(0, 1), spec.picks]) {
          const why = `${spec.name} ${emp.length} picked`; await draw(data, emp, why); const faults = [...await page.evaluate(measureRepair, namesOf(data)), ...await page.evaluate(measureRules)], g = await page.evaluate(measureGeometry); bad.push(...[...faults, ...g.wordClose, ...g.shortLegs, ...g.wordOwn].map(f => `${why}: ${f}`));
          const place = await page.evaluate(measurePlaces); rest ||= place; assert.deepEqual(place, rest, `${why} moved`);
        }
        last = data;
      }
      assert.deepEqual(bad, []);
      for (const [fault, want] of [["cut", /^a cut/], ["near", /^b near/], ["start", /^c start/]]) { await draw(last, [], fault); await page.evaluate(plantRepair, fault); const got = await page.evaluate(measureRepair, namesOf(last)); assert.ok(got.some(x => want.test(x)), `planted ${fault} not found: ${got}`); }
    });
    await step(`${width}: AC2/AC3/AC4 ${samples.length} samples: geometry, contrast, 0 amber, 1.9x growth, no overlap`, async () => {
      for (let j = 0; j < samples.length; j++) {
        const spec = samples[j], program = progs[2 + j], why = `${spec.name}@${width}`;
        assert.deepEqual(await page.evaluate(p => window.__render(p), program), [], why);
        await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        const m = await page.evaluate(measureFigure), g = await page.evaluate(measureGeometry);
        assert.equal(m.alt, spec.alt, why); assert.ok(m.texts.length > 0, why); assert.equal(m.amber, 0, why);
        assert.deepEqual(g.wordClose, [], `${why} words <4 from line/head: ${g.wordClose}`); assert.deepEqual(g.shortLegs, [], `${why} short line legs: ${g.shortLegs}`);
        assert.deepEqual(m.badContrast, [], `${why}: ${m.badContrast}`); assert.deepEqual(m.textOverlaps, [], `${why} overlaps`); assert.deepEqual(m.textEdge, [], `${why} textEdge`); assert.deepEqual(m.throughNode, [], `${why} throughNode`); assert.deepEqual(m.throughLabel, [], `${why} throughLabel`); assert.deepEqual(m.edgeClose, [], `${why} edgeClose`); assert.deepEqual(m.headNear, [], `${why} headNear`); assert.deepEqual(m.diamondLeaves, [], `${why} diamond`); assert.deepEqual(m.minTail, [], `${why} tail`); assert.ok(m.tailMin >= 19.99, `${why} tailMin ${m.tailMin}`);
        assert.ok(m.svgWidth <= m.figWidth + 0.6 && m.scrollW <= m.clientW + 1 && m.docW <= m.winW + 1, `${why}: width`);
        if (spec.name === "long label") assert.ok(m.texts.length >= 3, "long label wrapped");
        const sc = await page.evaluate(async () => {
          const labels = [...document.querySelectorAll(".vw-fig svg text")];
          document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const a = labels.map(t => t.getBoundingClientRect().height);
          document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const b = labels.map(t => t.getBoundingClientRect().height); document.documentElement.style.fontSize = "";
          return { ratios: b.map((h, k) => h / a[k]), n: a.length };
        });
        assert.ok(sc.n > 0 && sc.ratios.every(r => r >= 1.9), `${why} growth ${sc.ratios}`);
        assert.deepEqual(await page.evaluate(toneAudit), [], `${why} tone`); if (spec.name === "one node") assert.equal(await lineGrow(page), null, `${why} no lines`); else lineOk(await lineGrow(page), why);
        await page.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
        const m32 = await page.evaluate(measureFigure); await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
        assert.ok(m32.badContrast.length === 0 && m32.textOverlaps.length === 0 && m32.textEdge.length === 0 && m32.throughNode.length === 0 && m32.throughLabel.length === 0 && m32.edgeClose.length === 0 && m32.headNear.length === 0 && m32.diamondLeaves.length === 0, `${why} at 32 ${JSON.stringify({ c: m32.badContrast, o: m32.textOverlaps, e: m32.textEdge, n: m32.throughNode, l: m32.throughLabel, cl: m32.edgeClose, h: m32.headNear, d: m32.diamondLeaves })}`);
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC3 no emphasis locked drawings = 0 amber`, async () => {
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(await page.evaluate(p => window.__render(p), progs[all.length - 2 + i]), []);
        await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        const m = await page.evaluate(measureFigure); assert.equal(m.alt, Object.values(locked)[i].alt, "the locked drawing"); assert.equal(m.amber, 0); assert.equal(m.patterns, 0); assert.deepEqual(m.amberTexts, []); assert.deepEqual(await page.evaluate(toneAudit), [], `${width} rest ${i} tone`);
      }
    });
    await step(`${width}: AC6 way look (flow + state): pattern near, amber one, white way lines/words, asked lines`, async () => {
      const flowData = parseDiagram(locked.flowchart.source), stateData = parseDiagram(locked.state.source); assert.equal(flowData.ok && stateData.ok, true);
      const W = "rgb(243, 236, 227)", LINE = "rgb(138, 125, 112)", D = "rgb(159, 147, 134)", ACC = "rgb(255, 166, 62)";
      for (const [prog, kind] of [[programOf(locked.flowchart.alt, flowData, ["Q = W", "T constant?"]), "flow"], [programOf(locked.state.alt, stateData, ["Cluck unlocks", "Checking"]), "state"]]) {
        assert.deepEqual(await page.evaluate(p => window.__render(p), prog), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
        const m = await page.evaluate(measureFigure); assert.equal(m.patterns, 1, `${kind} pattern`); assert.equal(m.amber, 1, `${kind} amber`); assert.equal(m.amberTexts.length, 1, `${kind} amber text`);
        assert.deepEqual([m.badContrast, m.textOverlaps, m.textEdge, m.throughNode, m.throughLabel, m.edgeClose, m.headNear, m.diamondLeaves, m.minTail], [[], [], [], [], [], [], [], [], []], `${kind} geometry`); assert.deepEqual(await page.evaluate(toneAudit), [], `${kind} tone`);
        const r = await page.evaluate(() => { const svg = document.querySelector(".vw-fig svg"), cs = el => getComputedStyle(el); return { wires: [...svg.querySelectorAll(".kf-wire")].map(el => cs(el).stroke), heads: [...svg.querySelectorAll(".kf-arrow")].map(el => cs(el).stroke), words: [...svg.querySelectorAll(".kf-word")].map(el => [el.textContent, cs(el).fill, cs(el).fontWeight]), shapes: [...svg.querySelectorAll("rect,path")].filter(el => !el.closest("defs") && !el.classList.contains("kf-wire") && !el.classList.contains("kf-arrow")).map(el => [el.tagName.toLowerCase(), el.getAttribute("fill"), cs(el).fill, cs(el).stroke]) }; });
        if (kind === "flow") {
          assert.deepEqual(r.wires, [W, W, LINE, LINE], "flow way wires"); assert.deepEqual(r.heads, [W, W, LINE, LINE], "flow way heads"); assert.deepEqual(r.words, [["yes", W, "700"], ["no", D, "530"]], "flow way words");
          assert.ok(r.shapes.some(s => s[0] === "path" && /^url/.test(s[1]) && /^url/.test(s[2]) && /^url/.test(s[3])), "flow near diamond pattern"); assert.ok(r.shapes.some(s => s[0] === "rect" && s[1] === "var(--fig2-acc)" && s[2] === ACC), "flow amber rect");
        } else {
          assert.deepEqual(r.wires, [LINE, LINE, LINE, W, LINE], "state way wires"); assert.deepEqual(r.heads, [LINE, LINE, LINE, W, LINE], "state way heads"); assert.deepEqual(r.words, [["right", D, "530"], ["wrong", W, "700"]], "state way words");
          assert.ok(r.shapes.some(s => s[0] === "rect" && /^url/.test(s[1]) && /^url/.test(s[2])), "state near rect pattern"); assert.ok(r.shapes.some(s => s[0] === "rect" && s[1] === "var(--fig2-acc)" && s[2] === ACC), "state amber rect");
        }
      }
    });
    await step(`${width}: AC6 way hard: reversed names, no path, 0 way`, async () => {
      const flowData = parseDiagram(locked.flowchart.source), stateData = parseDiagram(locked.state.source), W = "rgb(243, 236, 227)", LINE = "rgb(138, 125, 112)";
      const check = async (prog, why) => {
        assert.deepEqual(await page.evaluate(p => window.__render(p), prog), [], why); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
        const m = await page.evaluate(measureFigure), r = await page.evaluate(() => { const svg = document.querySelector(".vw-fig svg"), cs = el => getComputedStyle(el); return { wires: [...svg.querySelectorAll(".kf-wire")].map(el => cs(el).stroke), fills: [...svg.querySelectorAll("rect,path")].filter(el => !el.closest("defs") && !el.classList.contains("kf-wire") && !el.classList.contains("kf-arrow")).map(el => el.getAttribute("fill")) }; });
        assert.deepEqual([m.badContrast, m.textOverlaps, m.textEdge, m.throughNode, m.throughLabel, m.edgeClose, m.headNear, m.diamondLeaves, m.minTail], [[], [], [], [], [], [], [], [], []], why); assert.deepEqual(await page.evaluate(toneAudit), [], `${why} tone`);
        return [m, r];
      };
      let [m, r] = await check(programOf(locked.flowchart.alt, flowData, ["T constant?", "Q = W"]), "flow reversed"); assert.deepEqual(m.amberTexts, ["T constant?"]); assert.equal(m.patterns, 1); assert.deepEqual(r.wires, [W, W, LINE, LINE]); assert.ok(r.fills.includes("var(--fig2-acc)") && r.fills.some(f => /^url\(/.test(f)), "flow reversed fills");
      [m, r] = await check(programOf(locked.state.alt, stateData, ["Checking", "Cluck unlocks"]), "state reversed"); assert.deepEqual(m.amberTexts, ["Checking"]); assert.equal(m.patterns, 1); assert.deepEqual(r.wires, [LINE, LINE, LINE, W, LINE]); assert.ok(r.fills.includes("var(--fig2-acc)") && r.fills.some(f => /^url\(/.test(f)), "state reversed fills");
      const noFlow = parseDiagram("flowchart TD\n  A[Alpha] --> B[Beta]\n  C[Gamma] --> D[Delta]\n"), noState = parseDiagram("stateDiagram-v2\n  [*] --> Alpha\n  Alpha --> Beta\n  Gamma --> Delta\n  Delta --> [*]\n");
      [m, r] = await check(programOf("No path flow.", noFlow, ["Delta", "Alpha"]), "flow no path"); assert.deepEqual(m.amberTexts, ["Delta"]); assert.equal(m.patterns, 1); assert.deepEqual(r.wires, [LINE, LINE]); assert.ok(r.wires.every(x => x !== W), "flow no way");
      [m, r] = await check(programOf("No path state.", noState, ["Delta", "Alpha"]), "state no path"); assert.deepEqual(m.amberTexts, ["Delta"]); assert.equal(m.patterns, 1); assert.deepEqual(r.wires, [LINE, LINE, LINE, LINE]); assert.ok(r.wires.every(x => x !== W), "state no way");
    });
    for (const spec of MOCK_MUTATED) await step(`${width}: ${spec.kind} mock frame survives same-length words`, async () => {
      const mutated = parseDiagram(spec.source); assert.equal(mutated.ok, true, spec.kind);
      assert.deepEqual(await page.evaluate(p => window.__render(p), progs[spec.base]), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); const base = await page.evaluate(svgFrame);
      assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(spec.alt, mutated, spec.emphasis)), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); const got = await page.evaluate(svgFrame);
      assert.deepEqual(got.viewBox, base.viewBox, `${spec.kind} viewBox`); assert.deepEqual(got.marks, base.marks, `${spec.kind} marks`); assert.equal(got.texts.length, base.texts.length, `${spec.kind} text count`); assert.notDeepEqual(got.texts, base.texts, `${spec.kind} text differs`);
    });
    await ctx.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
  await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
  await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await step("AC5: aria-label alt, text-only labels: <img src=x onerror=1> is text", async () => {
    const label = '<img src=x onerror=1>';
    for (const [data, alt] of [[{ ok: true, v: 1, kind: "flowchart", dir: "TB", nodes: [{ id: "A", label, shape: "rect" }], edges: [] }, "Injection flowchart."],
      [{ ok: true, v: 1, kind: "state", nodes: [{ id: "A", label, type: "plain" }], edges: [] }, "Injection state."]]) {
      assert.deepEqual(await page.evaluate(p => window.__render(p), `root = View([d])\nd = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})`), []);
      await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
      const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"); return { alt: fig.getAttribute("aria-label"), text: [...svg.querySelectorAll("text")].map(t => t.textContent), imgs: fig.querySelectorAll("img").length }; });
      assert.equal(r.alt, alt); assert.ok(r.text.includes(label)); assert.equal(r.imgs, 0);
    }
    assert.deepEqual(errs, []);
  });
  await step("sources a drawing once lost or cut: every word drawn inside the frame, line style and heads kept", async () => {
    for (const [name, src, dashed, heads] of [
      ["state word on a plain line", "stateDiagram-v2\n [*] --> Idle\n Idle --> Run: go\n Run --> Done: ok\n Run --> Fail: no\n Done --> [*]\n", 0, 5],
      ["state long second branch word", "stateDiagram-v2\n [*] --> Idle\n Idle --> Run\n Run --> Done: ok\n Run --> Fail: not ready\n Done --> [*]\n", 0, 5],
      ["while loop, loop line first", "flowchart TD\n A[Start] --> B{x < 10?}\n B -->|yes| C[Add one]\n C --> B\n B -->|no| D[Stop]\n", 0, 4],
      ["diamond loops to itself and has a child", "flowchart TD\n A{Try} -->|again| A\n A --> B[Stop]\n", 0, 2],
      ["diamond loop under the lowest box", "flowchart TD\n A[Start] --> B{Done?}\n B -->|no| B\n", 0, 2],
      ["dotted and open lines", "flowchart TD\n A{x > 0?} -->|yes| B[Add]\n A -.->|no| C[Skip]\n B --- D[Stop]\n C -.- D\n", 2, 2],
    ]) {
      const data = parseDiagram(src);
      assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(name, data)), [], name);
      await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
      const m = await page.evaluate(measureFigure), lines = await page.evaluate(() => [document.querySelectorAll(".vw-fig svg .kf-wire[stroke-dasharray]").length, document.querySelectorAll(".vw-fig svg .kf-arrow").length]);
      assert.deepEqual([...m.texts].sort(), [...data.nodes, ...data.edges].map(x => x.label).filter(Boolean).sort(), name);
      assert.deepEqual([m.textOverlaps, m.textEdge, m.throughNode, m.throughLabel, m.edgeClose, m.headNear], [[], [], [], [], [], []], name);
      assert.deepEqual(lines, [dashed, heads], name);
      assert.equal(await page.evaluate(() => { const s = document.querySelector(".vw-fig svg"), v = s.viewBox.baseVal; return [...s.querySelectorAll(".kf-wire")].map(e => e.getBBox()).filter(b => b.x < 0 || b.y < 0 || b.x + b.width > v.width || b.y + b.height > v.height).length; }), 0, `${name}: line outside the frame`);
    }
  });
  await step("shape variants: round, circle, stadium, other draw with no overlaps", async () => {
    const data = { ok: true, v: 1, kind: "flowchart", dir: "TB", nodes: ["round", "circle", "stadium", "other"].map((shape, i) => ({ id: `s${i}`, label: `Shape ${i}`, shape })), edges: [{ from: "s0", to: "s1", label: "", style: "solid", arrow: true }, { from: "s1", to: "s2", label: "", style: "dotted", arrow: true }, { from: "s2", to: "s3", label: "", style: "thick", arrow: false }] };
    assert.deepEqual(await page.evaluate(p => window.__render(p), `root = View([d])\nd = Diagram("", "Shapes.", null, ${JSON.stringify(data)})`), []);
    await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
    const m = await page.evaluate(measureFigure);
    assert.deepEqual([m.textOverlaps, m.textEdge, m.throughNode, m.throughLabel, m.edgeClose, m.headNear, m.diamondLeaves], [[], [], [], [], [], [], []]);
  });
  await step("emphasis ids n0... + old labels: id wins, first unique list entry, none/multi = 0 amber", async () => {
    const data = { ok: true, v: 1, kind: "flowchart", dir: "TB", nodes: [{ id: "n0", label: "n1", shape: "rect" }, { id: "n1", label: "Other", shape: "rect" }, { id: "n2", label: "Same", shape: "rect" }, { id: "n3", label: "Same", shape: "rect" }], edges: ["n0>n1", "n1>n2", "n2>n3"].map(s => ({ from: s.slice(0, 2), to: s.slice(3), label: "", style: "solid", arrow: true })) }, p = emp => `root = View([d])\nd = Diagram("", "Emphasis.", ${JSON.stringify(emp)}, ${JSON.stringify(data)})`;
    for (const [emp, want] of [[["n1"], [1, "Other"]], [["Other"], [1, "Other"]], [["n0"], [1, "n1"]], [["Same", "n0"], [1, "n1"]], [["Same"], [0, ""]], [["Nope"], [0, ""]]]) {
      assert.deepEqual(await page.evaluate(x => window.__render(x), p(emp)), []);
      await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
      const m = await page.evaluate(measureFigure);
      assert.deepEqual([m.amber, m.amberTexts.join("|")], want, JSON.stringify(emp));
    }
  });
  await step("AC7: bad data gives alt caption, no exception, siblings draw", async () => {
    const mk = (kind, count, edgeBad) => {
      const nodes = Array.from({ length: count }, (_, i) => kind === "state" ? { id: `n${i}`, label: `State ${i}`, type: "plain" } : { id: `n${i}`, label: `Node ${i}`, shape: "rect" });
      return { ok: true, v: 1, kind, ...(kind === "flowchart" ? { dir: "TB" } : {}), nodes, edges: edgeBad && nodes[0] ? [{ from: nodes[0].id, to: "missing-node", label: "", style: "solid", arrow: true }] : [] };
    };
    for (const [name, data] of [["missing node", mk("flowchart", 1, true)], ["edge nowhere", mk("state", 1, true)], ["empty nodes", mk("flowchart", 0, false)], ["fifty nodes", mk("flowchart", 50, false)]]) {
      const alt = `Bad data: ${name}.`, program = `root = View([bad, sib])\nbad = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})\nsib = Text("Sibling still here.")`;
      assert.deepEqual(await page.evaluate(p => window.__render(p), program), [], name);
      await frames(); await frames();
      const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig?.querySelector("figcaption"); return { role: fig?.getAttribute("role"), alt: fig?.getAttribute("aria-label"), cap: cap?.textContent, svg: fig?.querySelectorAll("svg").length, sibling: document.querySelector(".vw")?.textContent.includes("Sibling still here.") }; });
      assert.deepEqual(r, { role: "img", alt, cap: alt, svg: 0, sibling: true }, name);
    }
    assert.deepEqual(errs, []);
  });
  await step("AC6: no Diagram loads 0 kind requests; flag off 3 old replies keep bytes", async () => {
    const off = runGate([...legacy.map(x => ({ kind: "reply", reply: x.reply })), { kind: "diagram", source: locked.flowchart.source, alt: locked.flowchart.alt, emphasis: [] }], false);
    assert.ok(!off[3].text.includes("Diagram("), "flag off drops Diagram");
    for (let i = 0; i < 3; i++) assert.equal(fenceOf(off[i].text), legacy[i].program, legacy[i].name);
    const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p2 = await c2.newPage(), reqs = [];
    p2.on("request", r => { if (/\/openui_views\/kind-[^/]+\.js$/.test(new URL(r.url()).pathname)) reqs.push(r.url()); });
    await p2.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
    await p2.goto(BASE + "/__kind_test__.html"); await p2.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
    for (const x of legacy) {
      assert.deepEqual(await p2.evaluate(p => window.__render(p), x.program), []);
      const html = await p2.evaluate(() => document.getElementById("mount").innerHTML);
      assert.equal(createHash("sha256").update(html).digest("hex"), x.sha256, x.name);
    }
    assert.deepEqual(await p2.evaluate(p => window.__render(p), `root = View([t])\nt = Text("No diagram here.")`), []);
    await p2.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(reqs.length, 0, `kind requests without Diagram: ${reqs.join(", ")}`);
    await c2.close();
  });
  await step("promise hook: alt stays until drawn; reject/empty keeps alt; stale host untouched", async () => {
    const r = await page.evaluate(async () => {
      const V = await import("/client/cluck/openui_views/views.js"), m = document.getElementById("mount");
      const data = { ok: true, v: 1, kind: "flowchart", dir: "TB", nodes: [{ id: "A", label: "Start", shape: "rect" }], edges: [] };
      const prog = `root = View([d])\nd = Diagram("", "Alt.", null, ${JSON.stringify(data)})`, NS = "http://www.w3.org/2000/svg";
      let res; V.diagram.flowchart = () => new Promise(k => { res = k; }); m.replaceChildren(); V.render(prog, m, {});
      const fig = m.querySelector(".vw-fig"), before = fig.textContent;
      res(document.createElementNS(NS, "svg")); await Promise.resolve(); await Promise.resolve();
      const after = [!!fig.querySelector("svg"), fig.querySelectorAll("figcaption").length];
      let res2; V.diagram.flowchart = () => new Promise(k => { res2 = k; }); m.replaceChildren(); V.render(prog, m, {}); const old = m.querySelector(".vw-fig"); m.replaceChildren();
      res2(document.createElementNS(NS, "svg")); await Promise.resolve(); await Promise.resolve();
      const stale = [!!old.querySelector("svg"), old.querySelectorAll("figcaption").length];
      let rej; V.diagram.flowchart = () => new Promise((_, j) => { rej = j; }); m.replaceChildren(); V.render(prog, m, {}); const f2 = m.querySelector(".vw-fig"); rej(new Error("x")); await Promise.resolve(); await Promise.resolve();
      const rejected = f2.textContent; V.diagram.flowchart = () => Promise.resolve(null); m.replaceChildren(); V.render(prog, m, {}); const f3 = m.querySelector(".vw-fig"); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
      const empty = f3.textContent; delete V.diagram.flowchart; return { before, after, stale, rejected, empty };
    });
    assert.deepEqual(r, { before: "Alt.", after: [true, 0], stale: [false, 1], rejected: "Alt.", empty: "Alt." });
  });
  await ctx.close();
} finally { await browser.close(); server.kill(); }
console.log(failures ? `${failures} FAIL` : "all ok");
await import("./kind-plain.mjs");   // the 200 plain graphs: same unit (kind-flow), its own browser and server; a red assert there exits non-zero
process.exit(failures ? 1 : 0);
