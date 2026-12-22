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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), SHOTS = join(ROOT, ".scratch");
const locked = {"flowchart":{"name":"Flowchart","source":"flowchart TD\n  T{T constant?}\n  U[ΔU = 0]\n  Q[Q = W]\n  F[find ΔU]\n  T -->|yes| U\n  U --> Q\n  T -->|no| F\n  F --> Q\n","alt":"Which equation fits this process?","emphasis":["Q = W"],"words":["T constant?","yes","ΔU = 0","Q = W","no","find ΔU"],"amber":"Q = W"},"state":{"name":"State","source":"stateDiagram-v2\n  [*] --> Trying\n  Trying --> Checking\n  Checking --> Solved: right\n  Solved --> [*]\n  state \"Cluck unlocks\" as C\n  Checking --> C: wrong\n","alt":"When does Cluck open?","emphasis":["Cluck unlocks"],"words":["Trying","Checking","right","Solved","wrong","Cluck unlocks"],"amber":"Cluck unlocks"}};
const samples = [{"name":"one node","source":"flowchart TD\n  A[Start]\n","alt":"One node.","emphasis":[]},{"name":"chain of six","source":"flowchart TD\n  A[One] --> B[Two] --> C[Three] --> D[Four] --> E[Five] --> F[Six]\n","alt":"A chain of six steps.","emphasis":[]},{"name":"branches join","source":"flowchart TD\n  A{Start} --> B[Left]\n  A --> C[Right]\n  B --> D[Join]\n  C --> D\n","alt":"Two branches join.","emphasis":[]},{"name":"loop back","source":"flowchart TD\n  A[Start] --> B[Check]\n  B --> C[Next]\n  C -->|back| B\n","alt":"A loop goes back.","emphasis":[]},{"name":"two edges","source":"flowchart TD\n  A[Start] --> B[End]\n  A -->|again| B\n","alt":"Two edges between the same nodes.","emphasis":[]},{"name":"self loop","source":"flowchart TD\n  A[Idle] --> B[Work]\n  B -->|retry| B\n  B --> A\n","alt":"A self loop and a return.","emphasis":[]},{"name":"long label","source":"flowchart TD\n  A[This label has exactly forty characters.] --> B[End]\n","alt":"A long wrapped label.","emphasis":[]},{"name":"no edge labels","source":"flowchart TD\n  A[Start] --> B[Middle] --> C[End]\n","alt":"No edge labels.","emphasis":[]}];
const legacy = [{"name":"text and callout","reply":"Here is a view:\n```openui\nroot = View([t, c])\nt = Text(\"Try once more.\")\nc = Callout(\"Hint\", \"Check the sign.\")\n```\n","program":"root = View([t, c])\nt = Text(\"Try once more.\")\nc = Callout(\"Hint\", \"Check the sign.\")","sha256":"8820cc85bc62f44a031622915e01740044c341f51111a065e867e2be3b8ec6a7"},{"name":"geometry","reply":"Here is a figure:\n```openui\nroot = View([g])\ng = Geometry(\"A 0,0; B 3,0; C 3,4\", [\"seg(A,B)\", \"seg(B,C)\", \"seg(C,A)\", \"right(B,A,C)\"], \"A right triangle.\")\n```\n","program":"root = View([g])\ng = Geometry(\"A 0,0; B 3,0; C 3,4\", [\"seg(A,B)\", \"seg(B,C)\", \"seg(C,A)\", \"right(B,A,C)\"], \"A right triangle.\")","sha256":"c74c9b152c1280e138dc1d72dc30313f35420604292b0c8fc65fca7ceec4aec2"},{"name":"plain text view","reply":"plain view:\n```openui\nroot = View([t])\nt = Text(\"Plain reply.\")\n```\n","program":"root = View([t])\nt = Text(\"Plain reply.\")","sha256":"27135335032c9698a01a2f948054fa5b6ecd71349b97a28a213a1ac8fd97cc4d"}];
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

function measureFigure() {
  const fig = document.querySelector(".vw-fig"); if (!fig) return { missing: "no .vw-fig" };
  const svg = fig.querySelector("svg"), cap = fig.querySelector("figcaption");
  if (!svg) return { missing: cap ? "fallback" : "no svg", alt: fig.getAttribute("aria-label"), cap: cap ? cap.textContent : "" };
  const shapes = [...svg.querySelectorAll(".kf-shape")].map(el => {
    const tag = el.tagName.toLowerCase(); let s;
    if (tag === "rect") {
      const x = +el.getAttribute("x"), y = +el.getAttribute("y"), w = +el.getAttribute("width"), h = +el.getAttribute("height");
      s = { k: "rect", x, y, w, h, bbox: { x, y, w, h } };
    } else if (tag === "polygon") {
      const nums = (el.getAttribute("points") || "").trim().split(/[ ,]+/).map(Number), pts = [];
      for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
      s = { k: "poly", pts, bbox: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
    } else if (tag === "circle") {
      const cx = +el.getAttribute("cx"), cy = +el.getAttribute("cy"), r = +el.getAttribute("r");
      s = { k: "circle", cx, cy, r, bbox: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r } };
    } else return null;
    s.el = el; s.node = el.closest(".kf-node"); return s;
  }).filter(Boolean);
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
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { el, text: el.textContent, x: b.x, y: b.y, w: b.width, h: b.height, inNode: !!el.closest(".kf-node"), grp: el.closest(".kf-node") }; });
  const overlap = (a, b, tol = 0) => Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w) - tol && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h) - tol;
  const textOverlaps = [], textEdge = [], throughNode = [], throughLabel = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (overlap(texts[i], texts[j], 0.15)) textOverlaps.push([texts[i].text, texts[j].text]);
  for (const t of texts) {
    if (t.inNode) {
      const own = shapes.filter(s => s.node === t.grp), corners = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
      if (!own.length || !corners.every(([x, y]) => own.some(s => inside(s, x, y, 0.15)))) textEdge.push(`outside:${t.text}`);
      for (const s of shapes) if (s.node !== t.grp && overlap(t, s.bbox, 0.1)) textEdge.push(`other:${t.text}`);
    } else for (const s of shapes) if (overlap(t, s.bbox, 0.1)) textEdge.push(`edge:${t.text}`);
  }
  for (const p of svg.querySelectorAll(".kf-edge")) {
    const L = p.getTotalLength();
    for (let d = 2; d < L - 2; d += 2) {
      const q = p.getPointAtLength(d);
      for (const s of shapes) if (inside(s, q.x, q.y, 0.3)) { throughNode.push(`node@${d}`); d = L; break; }
      if (d >= L) break;
      for (const t of texts) if (q.x > t.x - 0.4 && q.x < t.x + t.w + 0.4 && q.y > t.y - 0.4 && q.y < t.y + t.h + 0.4) { throughLabel.push(t.text); d = L; break; }
    }
  }
  const distSeg = (x, y, [a, b]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2));
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  };
  const pathPts = p => { const n = (p.getAttribute("d") || "").match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [], out = []; for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]); return out; };
  const segsOf = pts => pts.slice(1).map((p, i) => [pts[i], p]);
  const paths = [...svg.querySelectorAll(".kf-edge")].map(p => { const pts = pathPts(p), L = p.getTotalLength(), samples = []; for (let d = 0; d <= L; d += 1) { const q = p.getPointAtLength(d); samples.push([q.x, q.y]); } return { p, pts, segs: segsOf(pts), L, samples }; });
  const tails = [], minTail = [], firsts = paths.map(p => { const a = p.pts[0], b = p.pts[1] || a, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: a[0], y: a[1], ux: (b[0] - a[0]) / L, uy: (b[1] - a[1]) / L, L }; });
  for (let i = 0; i < paths.length; i++) if (paths[i].p.closest(".kf-edge-g")?.querySelector(".kf-head")) {
    const pts = paths[i].pts, L = pts.length >= 2 ? Math.hypot(pts.at(-1)[0] - pts.at(-2)[0], pts.at(-1)[1] - pts.at(-2)[1]) : 0;
    tails.push(+L.toFixed(2)); if (L < 20 - 0.01) minTail.push(`${i}:${L.toFixed(1)}`);
  }
  const stems = [];
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) { const a = firsts[i], b = firsts[j]; if (Math.hypot(a.x - b.x, a.y - b.y) < 0.75 && a.ux * b.ux + a.uy * b.uy > 0.99) stems.push({ n: 2, len: +Math.min(a.L, b.L).toFixed(2) }); }
  const shareFirst = (i, j) => { const a = firsts[i], b = firsts[j]; return Math.hypot(a.x - b.x, a.y - b.y) < 0.75 && a.ux * b.ux + a.uy * b.uy > 0.99; };
  const edgeClose = [];
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) {
    if (shareFirst(i, j)) continue;   // a shared first piece (state stem / plain-node stem) is not an overlap
    let run = 0, worst = 0;
    for (const [x, y] of paths[i].samples) {
      let dmin = Infinity; for (const s of paths[j].segs) dmin = Math.min(dmin, distSeg(x, y, s));
      if (dmin < 0.5 * 20) { run += 1; worst = Math.max(worst, run); } else run = 0;
    }
    if (worst > 0.5 * 20) edgeClose.push(`${i}-${j}:${worst}`);
  }
  const headNear = [];
  for (let i = 0; i < paths.length; i++) {
    const g = paths[i].p.closest(".kf-edge-g"), head = g?.querySelector(".kf-head"); if (!head) continue;
    const raw = head.tagName.toLowerCase() === "polygon" ? head.getAttribute("points") : head.getAttribute("d");
    const nums = (raw || "").match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [], hp = [];
    for (let k = 0; k + 1 < nums.length; k += 2) hp.push([nums[k], nums[k + 1]]);
    const hs = segsOf(hp);
    for (let j = 0; j < paths.length; j++) if (j !== i) {
      let dmin = Infinity;
      for (const [x, y] of paths[j].samples) for (const s of hs) dmin = Math.min(dmin, distSeg(x, y, s));
      if (dmin < 0.25 * 20) headNear.push(`${j}->${i}:${dmin.toFixed(1)}`);
    }
  }
  const diamondLeaves = [], nearV = (p, v) => Math.hypot(p.x - v[0], p.y - v[1]) < 0.75;
  for (const s of shapes) if (s.k === "poly") {
    const xs = s.pts.map(p => p[0]), ys = s.pts.map(p => p[1]);
    const V = { top: [s.pts.find(p => p[1] === Math.min(...ys))[0], Math.min(...ys)], right: [Math.max(...xs), s.pts.find(p => p[0] === Math.max(...xs))[1]], bottom: [s.pts.find(p => p[1] === Math.max(...ys))[0], Math.max(...ys)], left: [Math.min(...xs), s.pts.find(p => p[0] === Math.min(...xs))[1]] };
    const starts = paths.map(e => e.p.getPointAtLength(0)).filter(q => inside(s, q.x, q.y, 0.05) || Math.min(...segsOf(s.pts).map(seg => distSeg(q.x, q.y, seg))) < 1.2);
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
  const badContrast = [];
  for (const t of texts) {
    const fg = parse(getComputedStyle(t.el).fill), sh = t.inNode ? t.grp.querySelector(".kf-shape") : null;
    const bg = sh ? parse(getComputedStyle(sh).fill) : bgOf(t.el), ratio = fg && bg ? contrast(fg, bg) : 0;
    if (ratio < 4.5) badContrast.push(`${t.text}:${ratio.toFixed(2)}`);
  }
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;visibility:hidden;background-color:#ffa63e"; fig.append(probe);
  const acc = getComputedStyle(probe).backgroundColor; probe.remove();
  const amber = [...svg.querySelectorAll(".kf-node")].filter(n => { const sh = n.querySelector(".kf-shape"); return sh && getComputedStyle(sh).fill === acc; }).length;
  const sr = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect();
  return { viewBox: [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height], texts: texts.map(t => t.text), amber, litClass: svg.querySelectorAll(".kf-node.lit").length,
    badContrast, textOverlaps, textEdge, throughNode, throughLabel, edgeClose, headNear, diamondLeaves, tails, tailMin: tails.length ? Math.min(...tails) : 999, minTail, stems, svgWidth: sr.width, figWidth: fr.width, scrollW: fig.scrollWidth, clientW: fig.clientWidth,
    docW: document.documentElement.scrollWidth, winW: innerWidth, alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role") };
}
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/client/answer/drill_core/app.css"><link rel="stylesheet" href="/client/cluck/openui_views/views.css">
<style>html,body{margin:0;padding:0}#stage{padding:8px;box-sizing:border-box;width:min(100vw - 32px,420px);margin:0 auto}#mount{width:100%}</style></head>
<body class="ai-skin ai-box"><div id="stage"><div class="vw" id="mount"></div></div><script type="module">
import { render } from "/client/cluck/openui_views/views.js"; window.__ready = true;
window.__render = p => { const m = document.getElementById("mount"); m.replaceChildren(); return render(p, m, {}).errors.map(e => String(e.message || e)); };
</script></body></html>`;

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
async function step(name, fn) { try { await fn(); console.log("ok  ", name); } catch (e) { failures++; console.log("FAIL", name, "\n     ", String(e.message || e).slice(0, 900)); } }
const browser = await launchBrowser(pw, { args: ["--no-sandbox"] });
try {
  await serverUp(BASE);
  const all = [...Object.values(locked), ...samples, ...Object.values(locked).map(c => ({ ...c, name: c.name + " no emphasis", emphasis: [] }))];
  const gated = runGate([...all.slice(0, 10).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), ...all.slice(10).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis }))], true);
  const progs = gated.map(g => fenceOf(g.text));
  progs.forEach((p, i) => assert.ok(p && p.includes("Diagram("), `${all[i].name}: gate dropped (${gated[i].log})`));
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
        assert.equal(m.amber, 1); assert.ok(m.litClass <= 1); assert.deepEqual(m.badContrast, []); assert.deepEqual(m.textOverlaps, []); assert.deepEqual(m.textEdge, []); assert.deepEqual(m.throughNode, []); assert.deepEqual(m.throughLabel, []); assert.deepEqual(m.edgeClose, []); assert.deepEqual(m.headNear, []); assert.deepEqual(m.diamondLeaves, []); assert.deepEqual(m.minTail, []); assert.ok(m.tailMin >= 19.99, `tailMin ${m.tailMin}`); if (i === 1) assert.ok(m.stems.some(s => s.len >= 12 && s.len <= 20.01), `state shared stem ${JSON.stringify(m.stems)}`);
        assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked ${spec.name} tone`); lineOk(await lineGrow(page), `${width} locked ${spec.name}`);
        assert.ok(m.svgWidth <= m.figWidth + 0.6 && m.scrollW <= m.clientW + 1);
        if (i === 0) { const cs = await page.evaluate(() => ["T constant?", "ΔU = 0", "Q = W"].map(t => { const n = [...document.querySelectorAll(".kf-node")].find(n => n.textContent === t), b = n.querySelector(".kf-shape").getBBox(); return b.x + b.width / 2; })); assert.ok(cs.every(x => Math.abs(x - cs[0]) < 0.01), `diamond main column ${cs}`); }
        await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-flow-${spec.name.toLowerCase()}-${width}.png`) });
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC2/AC3/AC4 8 samples: geometry, contrast, 0 amber, 1.9x growth, no overlap`, async () => {
      for (let j = 0; j < samples.length; j++) {
        const spec = samples[j], program = progs[2 + j], why = `${spec.name}@${width}`;
        assert.deepEqual(await page.evaluate(p => window.__render(p), program), [], why);
        await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        const m = await page.evaluate(measureFigure);
        assert.equal(m.alt, spec.alt, why); assert.ok(m.texts.length > 0, why); assert.equal(m.amber, 0, why);
        assert.deepEqual(m.badContrast, [], `${why}: ${m.badContrast}`); assert.deepEqual(m.textOverlaps, [], why); assert.deepEqual(m.textEdge, [], why); assert.deepEqual(m.throughNode, [], why); assert.deepEqual(m.throughLabel, [], why); assert.deepEqual(m.edgeClose, [], `${why} edgeClose`); assert.deepEqual(m.headNear, [], `${why} headNear`); assert.deepEqual(m.diamondLeaves, [], `${why} diamond`); assert.deepEqual(m.minTail, [], `${why} tail`); assert.ok(m.tailMin >= 19.99, `${why} tailMin ${m.tailMin}`);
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
        assert.ok(m32.badContrast.length === 0 && m32.textOverlaps.length === 0 && m32.textEdge.length === 0 && m32.throughNode.length === 0 && m32.throughLabel.length === 0 && m32.edgeClose.length === 0 && m32.headNear.length === 0 && m32.diamondLeaves.length === 0, `${why} at 32`);
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC3 no emphasis locked drawings = 0 amber`, async () => {
      for (let i = 0; i < 2; i++) {
        assert.deepEqual(await page.evaluate(p => window.__render(p), progs[10 + i]), []);
        await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        const m = await page.evaluate(measureFigure); assert.equal(m.amber, 0); assert.equal(m.litClass, 0);
      }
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
      assert.deepEqual([m.amber, await page.evaluate(() => document.querySelector(".kf-node.lit")?.textContent || "")], want, JSON.stringify(emp));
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
process.exit(failures ? 1 : 0);
