// kind-time.pw.mjs — AC1-AC8 for the Mermaid Timeline and Mindmap drawings through the real gate + real views.js.
import { launchBrowser } from "./pw-browser.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { freePort, serverUp } from "./lib/boot.mjs";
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
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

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

function measureFigure() {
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
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;visibility:hidden;background-color:#ffa63e"; fig.append(probe);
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
const clean = (m, why, widthCheck = true) => {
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
try {
  await serverUp(BASE);
  const all = [...Object.values(FIX.locked), ...FIX.samples];
  const gated = runGate(all.map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), true);
  const progs = gated.map(g => fenceOf(g.text));
  progs.forEach((p, i) => assert.ok(p && p.includes("Diagram("), `${all[i].name}: gate dropped (${JSON.stringify(gated[i].log)})`));
  const noEmp = runGate(Object.values(FIX.locked).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: [] })), true).map(g => fenceOf(g.text));
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, serviceWorkers: "block" });
    const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
    await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
    await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
    const render = async p => { assert.deepEqual(await page.evaluate(x => window.__render(x), p), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); };
    const timelineDetail = () => page.evaluate(() => {
      const svg = document.querySelector(".vw-fig svg"), lines = sel => [...svg.querySelectorAll(sel)];
      const periodIds = [...new Set(lines('text[data-role="period"]').map(t => t.getAttribute("data-period")))].map(Number).sort((a, b) => a - b);
      const periods = periodIds.map(i => { const ts = lines(`text[data-role="period"][data-period="${i}"]`); return { i, label: ts.map(t => t.textContent).join(" "), y: Math.min(...ts.map(t => t.getBBox().y)), weight: +ts[0].getAttribute("font-weight") }; });
      const events = periodIds.map(i => { const evs = [...new Set(lines(`text[data-role="event"][data-period="${i}"]`).map(t => t.getAttribute("data-event")))].map(Number).sort((a, b) => a - b); return evs.map(k => { const ts = lines(`text[data-role="event"][data-period="${i}"][data-event="${k}"]`); return { text: ts.map(t => t.textContent).join(" "), lines: ts.length, y: Math.min(...ts.map(t => t.getBBox().y)) }; }); });
      return { periods, events, beads: lines(".kf-shape[data-period]").map(b => ({ period: +b.getAttribute("data-period"), cls: b.getAttribute("class") })), rail: lines(".kt-rail").length, heads: lines(".kf-head, polygon").length };
    });
    const mindDetail = () => page.evaluate(() => {
      const svg = document.querySelector(".vw-fig svg"), nodes = [...svg.querySelectorAll(".km-node")].map(g => { const ts = [...g.querySelectorAll("text")].sort((a, b) => a.getBBox().y - b.getBBox().y), sh = g.querySelector(".kf-shape"); return { text: ts.map(t => t.textContent).join(" "), lines: ts.length, depth: +g.getAttribute("data-depth"), node: +g.getAttribute("data-node"), root: g.classList.contains("km-root"), lit: g.classList.contains("lit"), fill: getComputedStyle(sh).fill, rx: +sh.getAttribute("rx"), w: +sh.getAttribute("width"), h: +sh.getAttribute("height") }; }).sort((a, b) => a.node - b.node);
      return { nodes, edges: svg.querySelectorAll(".km-line").length, heads: svg.querySelectorAll(".kf-head, polygon").length };
    });
    await step(`${width}: AC1 Timeline + Mind map atlas words via gate + renderer, amber, shots`, async () => {
      const ts = FIX.locked.timeline;
      await render(progs[0]); let m = await page.evaluate(measureFigure); assert.equal(m.alt, ts.alt); assert.equal(m.role, "img"); assert.deepEqual([...m.texts].sort(), [...ts.words].sort()); assert.equal(m.amber, 1); assert.equal(m.litClass, 1); clean(m, "locked timeline");
      assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked timeline tone`); lineOk(await lineGrow(page), `${width} locked timeline`);
      let d = await timelineDetail(), ps = parseDiagram(ts.source); assert.deepEqual(d.periods.map(p => p.label), ps.periods.map(p => p.label)); assert.deepEqual(d.events.map(es => es.map(e => e.text)), ps.periods.map(p => p.events)); assert.ok(d.periods.every((p, i) => i === 0 || p.y > d.periods[i - 1].y), "timeline order top to bottom"); assert.equal(d.rail, 1); assert.equal(d.heads, 0); assert.equal(d.beads.length, 3); assert.deepEqual(d.beads.map(b => /\blit\b/.test(b.cls)), [false, false, true]); assert.equal(d.periods.find(p => p.label === ts.amber).weight, 700);
      await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-time-${width}.png`) });
      const ms = FIX.locked.mindmap;
      await render(progs[1]); m = await page.evaluate(measureFigure); assert.equal(m.alt, ms.alt); assert.equal(m.role, "img"); assert.equal(m.amber, 1); assert.equal(m.litClass, 1); clean(m, "locked mind map");
      assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked mind map tone`); lineOk(await lineGrow(page), `${width} locked mind map`);
      d = await mindDetail(); assert.deepEqual(d.nodes.map(n => n.text), ms.labels); assert.equal(d.nodes.length, 5); assert.ok(d.nodes.find(n => n.text === "T fixed, so ΔU = 0").lines >= 2, "long mindmap label wraps"); assert.equal(d.heads, 0); assert.ok(d.edges >= 4, "branch lines"); const root = d.nodes.find(n => n.root), br = d.nodes.find(n => !n.root); assert.ok(root && br && root.lit && root.fill !== br.fill && root.rx > br.rx, "root given/lit, branches plain, root bigger"); assert.equal(d.nodes.find(n => n.text === ms.amber).lit, true);
      await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-mind-${width}.png`) });
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC2/AC3/AC4 10 samples geometry, contrast, 0 amber, growth, order/depth`, async () => {
      for (let j = 0; j < FIX.samples.length; j++) {
        const spec = FIX.samples[j], why = `${spec.name}@${width}`;
        await page.evaluate(p => window.__render(p), progs[2 + j]);
        let state = "svg";
        if (spec.chain) { state = await page.evaluate(() => new Promise(res => { let n = 0; const tick = () => { if (document.querySelector(".vw-fig svg")) return res("svg"); if (++n >= 8) return res(document.querySelector(".vw-fig figcaption") ? "alt" : "none"); requestAnimationFrame(tick); }; requestAnimationFrame(tick); })); }
        else await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
        if (state === "alt") { assert.equal(spec.chain, true, `${why} fell back`); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig.querySelector("figcaption"); return { role: fig.getAttribute("role"), alt: fig.getAttribute("aria-label"), cap: cap?.textContent, svg: fig.querySelectorAll("svg").length }; }); assert.deepEqual(r, { role: "img", alt: spec.alt, cap: spec.alt, svg: 0 }, `${why} alt`); continue; }
        assert.equal(state, "svg", why);
        const m = await page.evaluate(measureFigure); assert.equal(m.alt, spec.alt, why); assert.equal(m.role, "img", why); assert.ok(m.texts.length > 0, why); assert.equal(m.amber, 0, why); assert.equal(m.litClass, 0, why); clean(m, why);
        const parsed = parseDiagram(spec.source); assert.equal(parsed.ok, true, `${why} parsed`);
        if (spec.kind === "timeline") {
          const d = await timelineDetail(); assert.deepEqual(d.periods.map(p => p.label), parsed.periods.map(p => p.label), `${why} period order`); assert.deepEqual(d.events.map(es => es.map(e => e.text)), parsed.periods.map(p => p.events), `${why} events under periods`); assert.ok(d.periods.every((p, i) => i === 0 || p.y > d.periods[i - 1].y), `${why} top to bottom`); assert.equal(d.rail, 1, `${why} rail`); assert.equal(d.heads, 0, `${why} heads`); assert.equal(d.beads.length, parsed.periods.length, `${why} beads`); assert.ok(d.beads.every(b => /\bgiven\b/.test(b.cls) && !/\blit\b/.test(b.cls)), `${why} grey beads`);
          if (spec.long) { const ev = d.events.flat().find(e => e.text === spec.long); assert.ok(ev && ev.lines >= 2, `${why} long event wraps`); }
        } else {
          const d = await mindDetail(), want = flat(parsed.root); assert.deepEqual(d.nodes.map(n => n.text), want.map(x => x.label), `${why} labels`); assert.deepEqual(d.nodes.map(n => n.depth), want.map(x => x.depth), `${why} depth`); assert.ok(d.nodes.length <= 7, `${why} nodes`); assert.equal(d.heads, 0, `${why} no arrow heads`); assert.ok(d.nodes.some(n => n.root), `${why} root`); assert.ok(d.nodes.every(n => n.lit === false && !/\blit\b/.test(n.fill)), `${why} no amber`); const root = d.nodes.find(n => n.root), br = d.nodes.find(n => !n.root); if (br) assert.ok(root.fill !== br.fill && root.rx > br.rx, `${why} root/branch fill+size`);
          if (spec.chain) { assert.equal(d.nodes.length, 7, `${why} seven`); assert.equal(Math.max(...d.nodes.map(n => n.depth)), 6, `${why} seven levels`); }
          assert.ok(d.edges >= d.nodes.length - 1, `${why} connectors`);
        }
        const sc = await page.evaluate(async () => { const labels = [...document.querySelectorAll(".vw-fig svg text")]; document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = labels.map(t => t.getBoundingClientRect().height); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = labels.map(t => t.getBoundingClientRect().height); return { a, b }; });
        assert.ok(sc.a.length > 0 && sc.a.every((h, i) => h > 0 && sc.b[i] / h >= 1.9), `${why} growth ${sc.b.map((h, i) => (h / sc.a[i]).toFixed(2))}`);
        const m32 = await page.evaluate(measureFigure); await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
        assert.deepEqual(await page.evaluate(toneAudit), [], `${why} tone`); if (spec.name === "mindmap root only") assert.equal(await lineGrow(page), null, `${why} no lines`); else lineOk(await lineGrow(page), why);
        assert.deepEqual([m32.textOverlaps, m32.textEdge, m32.overShape, m32.badContrast, m32.shortFont], [[], [], [], [], []], `${why} at 32px`);
      }
      assert.deepEqual(errs, []);
    });
    if (width === 390) {
      const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
      await step("AC3 emphasis: 1 amber unique, 0 none/unknown/duplicate; timeline periods only", async () => {
        await render(noEmp[0]); let m = await page.evaluate(measureFigure); assert.equal(m.amber, 0); assert.equal(m.litClass, 0);
        await render(noEmp[1]); m = await page.evaluate(measureFigure); assert.equal(m.amber, 0); assert.equal(m.litClass, 0);
        const tdata = parseDiagram(FIX.locked.timeline.source), mdata = parseDiagram(FIX.locked.mindmap.source);
        for (const [data, alt, emp, want] of [
          [tdata, "T", ["1850"], 1], [tdata, "T", ["1843", "1850"], 1], [tdata, "T", ["Clausius"], 0], [tdata, "T", ["Nope"], 0],
          [mdata, "M", ["First law"], 1], [mdata, "M", ["W work out"], 1], [mdata, "M", ["Nope"], 0]
        ]) { await render(programOf(alt, data, emp)); m = await page.evaluate(measureFigure); assert.equal(m.amber, want, `${data.kind} ${emp}`); assert.equal(m.litClass, want); clean(m, `emphasis ${data.kind}`); }
        const dupT = { ok: true, v: 1, kind: "timeline", title: "", periods: [{ label: "Same", events: ["a"] }, { label: "Same", events: ["b"] }, { label: "Other", events: ["c"] }] };
        for (const [e, want] of [[["Same"], 0], [["Other"], 1], [["Nope"], 0]]) { await render(programOf("Dup timeline.", dupT, e)); m = await page.evaluate(measureFigure); assert.equal(m.amber, want, `timeline dup ${e}`); }
        const dupM = { ok: true, v: 1, kind: "mindmap", root: { label: "Same", children: [{ label: "Same", children: [] }, { label: "Other", children: [] }] } };
        for (const [e, want] of [[["Same"], 0], [["Other"], 1], [["Nope"], 0]]) { await render(programOf("Dup mind.", dupM, e)); m = await page.evaluate(measureFigure); assert.equal(m.amber, want, `mind dup ${e}`); }
        const ge = runGate([{ kind: "diagram", source: FIX.locked.timeline.source, alt: "Gate event emphasis.", emphasis: ["Clausius"] }], true)[0], gf = fenceOf(ge.text) || "";
        assert.ok(/d = Diagram\("", "Gate event emphasis\.", null,/.test(gf), `gate resolves period labels only: ${gf.slice(0, 160)}`); assert.deepEqual(errs, []);
      });
      await step("AC5 aria-label alt; <img src=x onerror=1> label is text only", async () => {
        const label = "<img src=x onerror=1>", alt = "Injection label.";
        const td = { ok: true, v: 1, kind: "timeline", title: "", periods: [{ label: "Year", events: [label] }] };
        const md = { ok: true, v: 1, kind: "mindmap", root: { label, children: [{ label: "Child", children: [] }] } };
        for (const [kind, data] of [["timeline", td], ["mindmap", md]]) {
          await render(programOf(alt, data)); await frames();
          const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"); return { alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), text: [...svg.querySelectorAll("text")].map(t => t.textContent).join(" "), imgs: svg.querySelectorAll("img").length, on: [...svg.querySelectorAll("*")].some(el => [...el.attributes].some(a => /^on/i.test(a.name))) }; });
          assert.equal(r.alt, alt); assert.equal(r.role, "img"); assert.ok(r.text.replace(/\s+/g, " ").includes(label), `${kind} injection text`); assert.equal(r.imgs, 0); assert.equal(r.on, false);
        }
        assert.deepEqual(errs, []);
      });
      await step("AC7 bad data/overcap 50 items gives alt, no exception, siblings drawn", async () => {
        const tBad = [{}, { kind: "timeline" }, { kind: "timeline", title: 5, periods: [] }, { kind: "timeline", title: "", periods: [] }, { kind: "timeline", title: "", periods: "x" }, { kind: "timeline", title: "", periods: [{ label: 1, events: [] }] }, { kind: "timeline", title: "", periods: [{ label: "A", events: "x" }] }, { kind: "timeline", title: "", periods: Array.from({ length: 50 }, (_, i) => ({ label: `P${i}`, events: ["e"] })) }, { kind: "timeline", title: "", periods: [{ label: "A", events: [] }, { label: "B", events: [] }, { label: "C", events: [] }, { label: "D", events: [] }, { label: "E", events: [] }, { label: "F", events: [] }, { label: "G", events: [] }] }];
        const mBad = [{}, { kind: "mindmap" }, { kind: "mindmap", root: {} }, { kind: "mindmap", root: { label: 5, children: [] } }, { kind: "mindmap", root: { label: "R", children: "x" } }, { kind: "mindmap", root: { label: "R", children: Array.from({ length: 50 }, (_, i) => ({ label: `N${i}`, children: [] })) } }, { kind: "mindmap", root: { label: "R", children: Array.from({ length: 7 }, (_, i) => ({ label: `N${i}`, children: [] })) } }];
        for (const [kind, arr, alt] of [["timeline", tBad, "Bad timeline."], ["mindmap", mBad, "Bad mindmap."]]) for (const data of arr) {
          const prog = `root = View([bad, sib])\nbad = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})\nsib = Text("Sibling still here.")`;
          assert.deepEqual(await page.evaluate(p => window.__render(p), prog), [], kind); await frames();
          const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig?.querySelector("figcaption"); return { role: fig?.getAttribute("role"), alt: fig?.getAttribute("aria-label"), cap: cap?.textContent, svg: fig?.querySelectorAll("svg").length, sib: document.querySelector(".vw")?.textContent.includes("Sibling still here.") }; });
          assert.deepEqual(r, { role: "img", alt, cap: alt, svg: 0, sib: true }, `${kind} ${JSON.stringify(data).slice(0, 70)}`);
        }
        assert.deepEqual(errs, []);
      });
      await step("AC6 lazy kind code: no Diagram 0 kind requests; timeline only; mindmap only; flag off drops", async () => {
        const off = runGate(Object.values(FIX.locked).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), false);
        for (const o of off) assert.ok(!o.text.includes("Diagram(") && !o.text.includes("mindmap") && !o.text.includes("timeline"), "flag off drops");
        const fresh = async (program, valid) => {
          const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p = await c.newPage(), reqs = [];
          p.on("request", r => { const m = /\/openui_views\/(kind-[^/]+\.js)$/.exec(new URL(r.url()).pathname); if (m) reqs.push(m[1]); });
          await p.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
          await p.goto(BASE + "/__kind_test__.html"); await p.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
          assert.deepEqual(await p.evaluate(x => window.__render(x), program), []);
          if (valid) await p.waitForSelector(".vw-fig svg", { timeout: 10000 }); else for (let i = 0; i < 4; i++) await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
          await c.close(); return reqs;
        };
        assert.deepEqual(await fresh(`root = View([t])\nt = Text("No diagram here.")`, false), [], "no diagram requests");
        const tr = await fresh(programOf("Timeline only.", parseDiagram(FIX.locked.timeline.source), null), true);
        assert.ok(tr.includes("kind-time.js") && !["kind-mind.js", "kind-flow.js", "kind-state.js", "kind-seq.js", "kind-pie.js"].some(x => tr.includes(x)), `timeline requests ${tr}`);
        const mr = await fresh(programOf("Mindmap only.", parseDiagram(FIX.locked.mindmap.source), null), true);
        assert.ok(mr.includes("kind-mind.js") && !["kind-time.js", "kind-flow.js", "kind-state.js", "kind-seq.js", "kind-pie.js"].some(x => mr.includes(x)), `mindmap requests ${mr}`);
      });
    }
    await ctx.close();
  }
  await step("over-cap (7 periods, 8 nodes) through the real gate is stopped by the server", async () => {
    for (const [kind, source] of Object.entries(FIX.overCap)) { const ps = parseDiagram(source); assert.equal(ps.ok, false); assert.equal(ps.code, "too_big", kind); }
    const res = runGate(Object.values(FIX.overCap).map(source => ({ kind: "diagram", source, alt: "Over cap." })), true);
    for (const r of res) { assert.ok(!r.text.includes("Diagram("), `gate should drop overcap: ${r.text}`); assert.ok(r.log.some(x => String(x).includes("too_big")), `gate log ${JSON.stringify(r.log)}`); }
  });
} finally { await browser.close(); server.kill(); }
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
