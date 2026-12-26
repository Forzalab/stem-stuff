// Geometry marks (graph.js: right, dim, angle, circle; SCHEMA.md cartesian + scene tables): each fixture in tests/fixtures/livefig.json
// "geom" draws its own SVG element (data-mark) with finite coordinates at 360 and 1280 wide, in light and dark. No server needed:
// the page is graph.js + math.js + app.css inline.   node tests/geomarks.pw.mjs [ignored base url]
// Contact (fable audit 2026-10-29 U1, I-INC-1): the physics-b figure (livefig.json valid[0]) and the planted sunk / floating ramps at
// 1440 and 390 on chromium, firefox and webkit: the drawn block never cuts into the drawn ramp and touches it (SAT on getScreenCTM
// points, <= 1 px). Chromium is required; a missing firefox / webkit prints NOT COVERED (run-all lists it).
import { launchBrowser, LIVE_CLOSED_ARGS, liveClosedEnv } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIX = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/livefig.json"), "utf8"));
const read = p => readFileSync(join(ROOT, p), "utf8");
const MARKS = ["right", "dim", "angle", "circle"];

let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log("ok  ", name); }
  catch (e) { failures++; console.log("FAIL", name, "\n     ", e.message.slice(0, 600)); }
}

const browser = await launchBrowser(pw, );
for (const width of [360, 1280]) for (const scheme of ["light", "dark"]) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
  const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => m.type() === "warning" && errs.push(m.text()));
  await page.setContent(`<!doctype html><html><head><style>${read("client/answer/drill_core/app.css")}</style></head><body><div id="f0" class="fig"></div><div id="f1" class="fig"></div></body></html>`);
  await page.addScriptTag({ content: read("client/vendor/math.min.js") });
  await page.addScriptTag({ content: read("client/cluck/figures/graph.js") });
  for (const [i, g] of FIX.geom.valid.entries()) {
    await step(`${g.kind} geometry marks at ${width} ${scheme}`, async () => {
      const r = await page.evaluate(([i, g, marks]) => {
        const el = document.getElementById("f" + i);
        Graph.render(el, g);
        const svg = el.querySelector("svg"), out = {};
        for (const m of marks) {
          const e = svg && svg.querySelector(`[data-mark="${m}"]`);
          const b = e && e.getBBox();
          out[m] = e ? { tag: e.tagName, w: b.width, h: b.height, html: e.outerHTML.slice(0, 200), stroke: getComputedStyle(e.tagName === "g" ? e.firstElementChild : e).stroke } : null;
        }
        return { out, svgW: svg && +svg.getAttribute("width"), labels: el.querySelectorAll(".lbl").length };
      }, [i, g, MARKS]);
      assert.ok(r.svgW > 0 && r.svgW <= width, `svg width ${r.svgW}`);
      for (const m of MARKS) {
        const x = r.out[m];
        assert.ok(x, `${m}: no SVG element`);
        assert.ok(!/NaN|Infinity/.test(x.html), `${m}: non-finite coords ${x.html}`);
        assert.ok(x.w > 0 || x.h > 0, `${m}: empty box`);
        assert.ok(x.stroke && x.stroke !== "none", `${m}: no stroke color (${x.stroke})`);
      }
      assert.equal(r.labels, g.marks.filter(m => m.label).length, "every label drawn");
      assert.deepEqual(errs, []);
    });
  }
  await page.close();
}
await browser.close();

/* SAT on two convex polygons in screen px: > 0 = the gap between them, < 0 = how deep they cut into each other */
function separation(A, B) {
  let best = -Infinity;
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(L > 1e-9)) continue;
    const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], pr = Q => Q.map(p => p[0] * n[0] + p[1] * n[1]);
    const pa = pr(A), pb = pr(B);
    best = Math.max(best, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
  }
  return best;
}
const RAMPS = [{ name: "physics-b (valid[0])", fig: FIX.valid[0] },
  ...FIX.contact.cases.filter(c => c.fig.marks.some(m => m.mark === "incline") && c.fig.marks.some(m => m.shape === "box") && c.codes.includes("contact"))];
for (const [label, type] of [["chromium", pw.chromium], ["firefox", pw.firefox], ["webkit", pw.webkit]]) {
  let b;
  try { b = await type.launch({ args: label === "chromium" ? [...LIVE_CLOSED_ARGS] : [], env: liveClosedEnv() }); }
  catch (e) {
    if (label === "chromium") { failures++; console.log("FAIL chromium: no browser", e.message.split("\n")[0]); continue; }
    console.log(`NOT COVERED ${label}: no browser (${e.message.split("\n")[0]})`); continue;
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await b.newPage({ viewport: { width, height }, colorScheme: "dark" });
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.setContent(`<!doctype html><html><head><style>${read("client/answer/drill_core/app.css")}</style></head><body><div id="f" class="fig"></div></body></html>`);
    await page.addScriptTag({ content: read("client/vendor/math.min.js") });
    await page.addScriptTag({ content: read("client/cluck/figures/graph.js") });
    for (const c of RAMPS) {
      await step(`block rests on the ramp, ${c.name}, ${label} ${width}`, async () => {
        const r = await page.evaluate(g => {
          const el = document.getElementById("f"); el._g = null; el.innerHTML = "";
          Graph.render(el, g);
          const svg = el.querySelector("svg"), pt = svg.createSVGPoint();
          const scr = (e, xs) => { const m = e.getScreenCTM(); return xs.map(([x, y]) => { pt.x = x; pt.y = y; const q = pt.matrixTransform(m); return [q.x, q.y]; }); };
          const ramp = svg.querySelector('[data-mark="incline"]'), box = svg.querySelector('rect[data-mark="body"]');
          if (!ramp || !box) return null;
          const v = ramp.getAttribute("points").trim().split(/\s+/).map(p => p.split(",").map(Number));
          const x = +box.getAttribute("x"), y = +box.getAttribute("y"), w = +box.getAttribute("width"), h = +box.getAttribute("height");
          return { ramp: scr(ramp, v), box: scr(box, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) };
        }, c.fig);
        assert.ok(r, "no incline polygon / body rect drawn");
        const sep = separation(r.ramp, r.box);
        assert.ok(sep >= -0.5, `the block cuts ${(-sep).toFixed(2)} px into the ramp`);
        assert.ok(sep <= 1, `the block floats ${sep.toFixed(2)} px over the ramp`);
        assert.deepEqual(errs, []);
      });
    }
    await page.close();
  }
  await b.close();
}
/* Labels (fable audit 2026-10-29 U3, I-LBL-1/2): graph.js mount() and views.js Geometry place every label with figcheck.js place():
   no two labels overlap, none crosses a stroke unless the placer knocked it out (class knock), all inside the svg; physics-b's labels
   cross no stroke at all (mg vs the ramp hatching). graph.js render() leaves figcheck's finding codes on the figure (data-fig-findings).
   Real page assets (KaTeX, math.js, figcheck.js as a module, graph.js, views.js) served from the repo by a route. */
const TIP = { type: "graph", kind: "scene", alt: "two forces at one tip", marks: [
  { mark: "body", at: [0, 0], shape: "box", w: 1, h: 0.6 },
  { mark: "force", at: [0, 0], angle: 90, len: 1.2, label: "$T_1$" },
  { mark: "force", at: [0, 0], angle: 90, len: 1.2, label: "$T_2$", color: "c2" },
  { mark: "force", at: [0, 0], angle: 0, len: 1.2, label: "$F$" }] };
/* todo 124 W124, I-LBL-1 against strokes: a label centred ON a dashed axis line (5TF 2b), and one whose background hides a short solid rod */
const DASHED = { type: "graph", kind: "scene", alt: "a dashed x axis with a label on it", marks: [
  { mark: "seg", from: [-3, 0], to: [3, 0], dash: true }, { mark: "text", at: [0, 0], text: "$x_2$" }, { mark: "seg", from: [-3, 2], to: [3, 2] }] };
const MASKED = { type: "graph", kind: "scene", alt: "a short rod under a wide label", marks: [
  { mark: "seg", from: [-0.2, 0], to: [0.2, 0] }, { mark: "text", at: [0, 0], text: "$m_{1}+m_{2}$" }, { mark: "seg", from: [-3, 2], to: [3, 2] }] };
const CLASH = { type: "graph", kind: "scene", alt: "two boxes in each other", marks: [
  { mark: "body", at: [0, 3], shape: "box", w: 1, h: 1 }, { mark: "body", at: [0.5, 3.2], shape: "box", w: 1, h: 1 }] };
/* W340 §2: the crowded triangle as #343 wrote it drew "90°" at B while the square corner is A (Tony: "bruh"). Corrected good = the
   vertex first, as views.js reads it (90° at A, θ at B); planted bad = 90° at B where no reading fits (BAD_GEO: degrades, I-ANG-1c) */
const GEO = [
  ["crowded right triangle", 'root = View([g])\ng = Geometry("A 0,0; B 4,0; C 0,3; M 2,0", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(A,B,C)", "angle(A,B,C,90°)", "angle(B,A,C,$\\\\theta$)", "dim(A,B,4 m)", "dim(A,C,3 m)", "arrow(A,M,F)", "label(A,origin)"], "A crowded right triangle.")'],
  ["ramp (views-static)", 'root = View([ramp])\nramp = Geometry("A 0,0; B 4,0; C 4,2.3; P 2,1.15", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(B,A,C)", "angle(A,B,C,30°)", "dim(A,C,1.2 m)", "arrow(P,C,push)"], "The ramp at 30 degrees, the push up it.")'],
  // W340 mc-a: Opus's own slope (right(B,A,C) = the box at B; angle(B,A,C,θ) = ∠BAC: θ at A, never at the square corner B)
  ["mc-a slope", 'root = View([fig])\nfig = Geometry("A 0,0; B 4,0; C 4,3", ["seg(A,B)", "seg(B,C)", "seg(A,C)", "right(B,A,C)", "angle(B,A,C,θ)", "dim(A,C,d + x)", "dim(B,C,h = ?)"], "The slope and the height.")'],
];
const AT = { "crowded right triangle": { "90°": "A", "θ": "B" }, "ramp (views-static)": { "30°": "A" }, "mc-a slope": { "θ": "A" } };
const CLEAR = { "mc-a slope": { 1440: 10, 390: 8, 360: 8 } };   // px from every stroke and dot (the brief: mc-a; a 30° wedge has no such room)
const BAD_GEO = [
  ["90° at B (the square corner is A)", 'root = View([g])\ng = Geometry("A 0,0; B 4,0; C 0,3", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "right(A,B,C)", "angle(C,B,A,90°)"], "A right triangle.")', "I-ANG-1c"],
  ["40° where 36.9° is drawn", 'root = View([g])\ng = Geometry("A 0,0; B 4,0; C 0,3", ["seg(A,B)", "seg(B,C)", "seg(C,A)", "angle(B,A,C,40°)"], "A right triangle.")', "I-ANG-1d"],
  ["θ on a right-angle box", 'root = View([g])\ng = Geometry("A 0,0; B 4,0; C 4,3; D 0,3", ["seg(A,B)", "seg(B,C)", "seg(A,C)", "right(A,B,D)", "right(B,A,C)", "angle(A,B,C,θ)"], "A rectangle cut.")', "I-ANG-1b"],
];
/* in the page: each label's smallest distance (screen px) to a stroke or a dot of the svg (leader lines are the label's own) */
function clearance(root) {
  const svg = root.querySelector("svg"), pt = svg.createSVGPoint(), segs = [];
  for (const e of svg.querySelectorAll("line, path, circle, polygon")) {
    if (e.classList.contains("gm-lead")) continue;
    const m = e.getScreenCTM(), T = (x, y) => { pt.x = x; pt.y = y; const q = pt.matrixTransform(m); return [q.x, q.y]; };
    let P = [];
    if (e.tagName === "line") P = [T(+e.getAttribute("x1"), +e.getAttribute("y1")), T(+e.getAttribute("x2"), +e.getAttribute("y2"))];
    else if (e.tagName === "polygon") { P = e.getAttribute("points").trim().split(/\s+/).map(p => T(...p.split(",").map(Number))); P.push(P[0]); }
    else { const L = e.getTotalLength(); for (let i = 0; i <= 24; i++) { const q = e.getPointAtLength(L * i / 24); P.push(T(q.x, q.y)); } }
    const what = (e.getAttribute("class") || e.parentNode.getAttribute("class") || e.tagName).split(" ").join(".");
    for (let i = 0; i + 1 < P.length; i++) segs.push([P[i], P[i + 1], what]);
  }
  const dPS = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const cross = (p, r, s, t) => { const d = (r[0] - p[0]) * (t[1] - s[1]) - (r[1] - p[1]) * (t[0] - s[0]); if (!d) return false;
    const u = ((s[0] - p[0]) * (t[1] - s[1]) - (s[1] - p[1]) * (t[0] - s[0])) / d, v = ((s[0] - p[0]) * (r[1] - p[1]) - (s[1] - p[1]) * (r[0] - p[0])) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
  const dBox = (q, a, b) => {                                // 0 if the segment enters the box, else the gap
    const inB = p => p[0] >= q.x && p[0] <= q.x + q.width && p[1] >= q.y && p[1] <= q.y + q.height;
    if (inB(a) || inB(b)) return 0;
    const C = [[q.x, q.y], [q.x + q.width, q.y], [q.x + q.width, q.y + q.height], [q.x, q.y + q.height]];
    for (let i = 0; i < 4; i++) if (cross(a, b, C[i], C[(i + 1) % 4])) return 0;
    return Math.min(...C.map(c => dPS(c, a, b)), ...[0, 1, 2, 3].flatMap(i => [a, b].map(p => dPS(p, C[i], C[(i + 1) % 4]))));
  };
  return [...svg.querySelectorAll("text")].map(t => { const q = t.getBoundingClientRect(); let best = [1e9, ""];
    for (const [a, b, w] of segs) { const d = dBox(q, a, b); if (d < best[0]) best = [d, w]; }
    return { t: t.textContent.trim(), at: t.dataset.at || null, d: +best[0].toFixed(1), what: best[1] }; });
}
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2" };
const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="client/answer/drill_core/app.css"><link rel="stylesheet" href="client/cluck/openui_views/views.css"><link rel="stylesheet" href="client/vendor/katex/katex.min.css"><style>body{padding:16px;max-width:720px;margin:auto}</style></head>
<body class="ai-box"><div id="f" class="fig"></div><div id="v" class="vw"></div>
<script src="client/vendor/katex/katex.min.js"></script><script src="client/vendor/math.min.js"></script><script type="module" src="client/cluck/figures/figcheck.js"></script><script src="client/cluck/figures/graph.js" defer></script></body></html>`;
/* in the page: every label box (screen px) of a root, every stroke segment of its svg, and what collides */
function audit(root, sel) {
  const svg = root.querySelector("svg"), pt = svg.createSVGPoint(), segs = [];
  for (const e of svg.querySelectorAll("line, polyline, polygon, path, rect, circle")) {
    if (e.closest("defs") || getComputedStyle(e).stroke === "none" && getComputedStyle(e).fill === "none") continue;
    const m = e.getScreenCTM(), T = ([x, y]) => { pt.x = x; pt.y = y; const q = pt.matrixTransform(m); return [q.x, q.y]; };
    let P = [];
    if (e.tagName === "line") P = [[+e.getAttribute("x1"), +e.getAttribute("y1")], [+e.getAttribute("x2"), +e.getAttribute("y2")]];
    else if (e.tagName === "polyline" || e.tagName === "polygon") { P = e.getAttribute("points").trim().split(/\s+/).map(p => p.split(",").map(Number)); if (e.tagName === "polygon") P.push(P[0]); }
    else if (e.tagName === "rect") { const x = +e.getAttribute("x"), y = +e.getAttribute("y"), w = +e.getAttribute("width"), h = +e.getAttribute("height"); P = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]; }
    else { const L = e.getTotalLength(); for (let i = 0; i <= 32; i++) { const q = e.getPointAtLength(L * i / 32); P.push([q.x, q.y]); } }
    const what = e.tagName + (e.getAttribute("class") ? "." + e.getAttribute("class").split(" ").join(".") : "") + (e.closest("[data-mark]") ? `[${e.closest("[data-mark]").dataset.mark}]` : "");
    for (let i = 0; i + 1 < P.length; i++) segs.push({ what, a: T(P[i]), b: T(P[i + 1]) });
  }
  const hits = (s, q) => {                                   // Liang-Barsky on the box shrunk 1 px (a stroke grazing the edge is fine)
    const x0 = q.x + 1, y0 = q.y + 1, x1 = q.x + q.w - 1, y1 = q.y + q.h - 1, dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    let t0 = 0, t1 = 1;
    for (const [p, v] of [[-dx, s.a[0] - x0], [dx, x1 - s.a[0]], [-dy, s.a[1] - y0], [dy, y1 - s.a[1]]]) {
      if (p === 0) { if (v < 0) return false; continue; }
      const r = v / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t1 - t0 > 1e-9;
  };
  const L = [...root.querySelectorAll(sel)].map(e => { const q = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 12), knock: e.classList.contains("knock"), x: q.x, y: q.y, w: q.width, h: q.height }; });
  const R = svg.getBoundingClientRect(), out = { n: L.length, pairs: [], strokes: [], unknocked: [], outside: [] };
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      const ow = Math.min(L[i].x + L[i].w, L[j].x + L[j].w) - Math.max(L[i].x, L[j].x), oh = Math.min(L[i].y + L[i].h, L[j].y + L[j].h) - Math.max(L[i].y, L[j].y);
      if (ow > 0.5 && oh > 0.5) out.pairs.push(`${L[i].t} x ${L[j].t} (${ow.toFixed(1)} x ${oh.toFixed(1)} px)`);
    }
    const on = [...new Set(segs.filter(s => hits(s, L[i])).map(s => s.what))];
    if (on.length) { out.strokes.push(`${L[i].t} on ${on.join(", ")}`); if (!L[i].knock) out.unknocked.push(`${L[i].t} on ${on.join(", ")}`); }
    if (L[i].x < R.x - 0.5 || L[i].y < R.y - 0.5 || L[i].x + L[i].w > R.right + 0.5 || L[i].y + L[i].h > R.bottom + 0.5) out.outside.push(L[i].t);
  }
  return out;
}
for (const [label, type] of [["chromium", pw.chromium], ["firefox", pw.firefox], ["webkit", pw.webkit]]) {
  let b;
  try { b = await type.launch({ args: label === "chromium" ? [...LIVE_CLOSED_ARGS] : [], env: liveClosedEnv() }); }
  catch (e) {
    if (label === "chromium") { failures++; console.log("FAIL chromium: no browser", e.message.split("\n")[0]); continue; }
    console.log(`NOT COVERED ${label}: no browser (${e.message.split("\n")[0]})`); continue;
  }
  for (const [width, height] of [[1440, 900], [390, 844], [360, 800]]) {
    const page = await b.newPage({ viewport: { width, height }, colorScheme: "dark" });
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.route("http://geo.test/**", r => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname.slice(1));
      if (p === "page.html") return r.fulfill({ contentType: "text/html", body: PAGE });
      let body; try { body = readFileSync(join(ROOT, p)); } catch { return r.fulfill({ status: 404 }); }
      return r.fulfill({ body, contentType: TYPES[p.slice(p.lastIndexOf("."))] || "application/octet-stream" });
    });
    await page.goto("http://geo.test/page.html");
    await page.waitForFunction(() => window.Graph && window.FigCheck && window.katex);
    const fig = (g, sel = ".lbl") => page.evaluate(([g, sel, src]) => {
      const el = document.getElementById("f"); el._g = null; el.innerHTML = ""; delete el.dataset.figFindings;
      Graph.render(el, g);
      const fig = { findings: el.dataset.figFindings ?? null, svg: !!el.querySelector("svg"), alt: el.classList.contains("fig-alt") ? el.textContent : null };
      return fig.svg ? { ...new Function("return " + src)()(el, sel), ...fig } : fig;   // degraded (U7): no svg to audit
    }, [g, sel, audit.toString()]);
    await step(`labels: physics-b, no overlap, no label on a stroke (mg vs the ramp hatching), inside, ${label} ${width}`, async () => {
      const r = await fig(FIX.valid[0]);
      assert.equal(r.n, 4, "four force labels");
      assert.deepEqual(r.pairs, [], "labels overlap"); assert.deepEqual(r.strokes, [], "labels on strokes"); assert.deepEqual(r.outside, [], "labels outside the svg");
      assert.equal(r.findings, "", "figcheck: physics-b after Graph.fix has no findings");
      assert.equal(r.svg, true, "a finding-free figure draws as before");
    });
    await step(`labels: two force labels at one tip, apart, ${label} ${width}`, async () => {
      const r = await fig(TIP);
      assert.equal(r.n, 3);
      assert.deepEqual(r.pairs, [], "labels overlap"); assert.deepEqual(r.unknocked, [], "a label on a stroke without a knockout"); assert.deepEqual(r.outside, []);
    });
    await step(`figcheck findings on the figure: codes only (two boxes in each other -> I-BODY-1), ${label} ${width}`, async () => {
      const r = await fig(CLASH);
      assert.match(r.findings || "", /^I-[A-Z]+-\d+( I-[A-Z]+-\d+)*$/, "codes only, space separated");
      assert.ok(r.findings.split(" ").includes("I-BODY-1"), r.findings);
      assert.equal(r.svg, false, "U7: a finding nothing fixed degrades: no svg");
      assert.equal(r.alt, CLASH.alt, "U7: the alt text in the plain box");
    });
    await step(`figcheck strokes: a label on a dashed axis is seen (I-LBL-1:stroke), the figure still draws, ${label} ${width}`, async () => {
      const r = await page.evaluate(g => { const el = document.getElementById("f"); el._g = null; el.innerHTML = ""; delete el.dataset.figFindings; delete el.dataset.figSoft; Graph.render(el, g);
        return { soft: el.dataset.figSoft ?? null, findings: el.dataset.figFindings ?? null, svg: !!el.querySelector("svg") }; }, DASHED);
      assert.ok((r.soft || "").split(" ").includes("I-LBL-1:stroke"), `soft: ${r.soft}`);
      assert.equal(r.findings, "", "a soft finding never degrades"); assert.equal(r.svg, true);
    });
    await step(`figcheck strokes: a label hiding a solid rod is seen (I-LBL-1:mask), ${label} ${width}`, async () => {
      const r = await page.evaluate(g => { const el = document.getElementById("f"); el._g = null; el.innerHTML = ""; delete el.dataset.figSoft; Graph.render(el, g); return { soft: el.dataset.figSoft ?? null, svg: !!el.querySelector("svg") }; }, MASKED);
      assert.ok((r.soft || "").split(" ").includes("I-LBL-1:mask"), `soft: ${r.soft}`); assert.equal(r.svg, true);
    });
    for (const [name, prog] of GEO) {
      await step(`labels: Geometry ${name}, no overlap, none on a stroke without a knockout, inside, ${label} ${width}`, async () => {
        const r = await page.evaluate(async ([prog, src, csrc]) => {
          const V = await import("/client/cluck/openui_views/views.js"), v = document.getElementById("v"); v.innerHTML = "";
          const h = V.render(prog, v, { document });
          const at = Object.fromEntries([...v.querySelectorAll("text[data-at]")].map(t => [t.textContent.trim(), t.dataset.at]));
          return { errors: h.errors.map(e => String(e.code || e.message || e)), findings: v.querySelector(".vw-geo")?.dataset.figFindings ?? null, at,
            clear: new Function("return " + csrc)()(v), ...new Function("return " + src)()(v, "text") };
        }, [prog, audit.toString(), clearance.toString()]);
        assert.deepEqual(r.errors, []);
        assert.ok(r.n >= 6, `${r.n} texts`);
        assert.deepEqual(r.pairs, [], "labels overlap"); assert.deepEqual(r.unknocked, [], "a label on a stroke without a knockout"); assert.deepEqual(r.outside, [], "labels outside the svg");
        assert.equal(r.findings, "", "figcheck: no finding on the figure");
        for (const [t, v] of Object.entries(AT[name] || {})) assert.equal(r.at[t], v, `I-ANG-1a: "${t}" sits at its own vertex ${v}: ${JSON.stringify(r.at)}`);
        if (CLEAR[name]) {
          const tight = r.clear.filter(c => c.d < CLEAR[name][width]);
          assert.deepEqual(tight, [], `mc-a: every label >= ${CLEAR[name][width]} px from every stroke`);
        }
      });
    }
    for (const [name, prog, code] of BAD_GEO) await step(`planted bad Geometry: ${name} -> ${code}, the figure never draws, ${label} ${width}`, async () => {
      const r = await page.evaluate(async prog => {
        const V = await import("/client/cluck/openui_views/views.js"), v = document.getElementById("v"); v.innerHTML = "";
        const h = V.render(prog, v, { document });
        return { errors: h.errors.map(e => `${e.code} ${e.message}`), svg: !!v.querySelector(".vw-geo svg") };
      }, prog);
      assert.equal(r.svg, false, "no drawing");
      assert.ok(r.errors.some(e => e.startsWith("fig-finding") && e.includes(code)), JSON.stringify(r.errors));
    });
    await step(`no page errors, ${label} ${width}`, async () => assert.deepEqual(errs, []));
    await page.close();
  }
  await b.close();
}

console.log(failures ? `${failures} FAILED` : "ALL OK");
process.exit(failures ? 1 : 0);
