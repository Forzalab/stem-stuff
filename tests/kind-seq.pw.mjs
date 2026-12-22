// kind-seq.pw.mjs — AC1-AC8 for the Mermaid Sequence and Pie drawings through the real gate + real views.js.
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
    sequence: { name: "Sequence", kind: "sequence", source: "sequenceDiagram\n  participant You\n  participant Cluck\n  participant Grader\n  You->>Cluck: why −1.73?\n  Cluck->>Grader: check step 4\n  Grader-->>Cluck: sign flipped\n  Note over You,Cluck: W is out", alt: "What happens after a wrong answer?", emphasis: ["Cluck"], words: ["You", "Cluck", "Grader", "why −1.73?", "check step 4", "sign flipped"], amber: "Cluck" },
    pie: { name: "Pie", kind: "pie", source: "pie\n  \"Units\" : 40\n  \"Sign\" : 30\n  \"Moles\" : 30", alt: "Where do students lose points?", emphasis: ["Units"], words: ["Units", "40", "Sign", "30", "Moles", "30"], amber: "Units" }
  },
  samples: [
    { name: "seq 2 actors answer", kind: "sequence", source: "sequenceDiagram\n  participant Alice\n  participant Bob\n  Alice->>Bob: ask\n  Bob-->>Alice: answer", alt: "A question and its answer between two actors.", emphasis: [], dotted: ["answer"], solid: ["ask"] },
    { name: "seq 3 actors", kind: "sequence", source: "sequenceDiagram\n  participant Ana\n  participant Ben\n  participant Cal\n  Ana->>Ben: start\n  Ben->>Cal: relay\n  Cal-->>Ana: done", alt: "Three actors pass a request along.", emphasis: [] },
    { name: "seq 6 messages", kind: "sequence", source: "sequenceDiagram\n  participant Ana\n  participant Ben\n  Ana->>Ben: one\n  Ben-->>Ana: two\n  Ana->>Ben: three\n  Ben-->>Ana: four\n  Ana->>Ben: five\n  Ben-->>Ana: six", alt: "Six messages in order.", emphasis: [] },
    { name: "seq self message", kind: "sequence", source: "sequenceDiagram\n  participant Aim\n  participant Bob\n  Aim->>Aim: think\n  Aim->>Bob: send\n  Bob-->>Aim: return", alt: "An actor thinks, then sends and gets a reply.", emphasis: [] },
    { name: "seq 40 char message", kind: "sequence", source: "sequenceDiagram\n  participant Ana\n  participant Ben\n  Ana->>Ben: This message is exactly forty chars long", alt: "One long message between two actors.", emphasis: [], long: "This message is exactly forty chars long" },
    { name: "pie 1 slice", kind: "pie", source: "pie title Only\n  \"All\" : 1", alt: "One slice fills the pie.", emphasis: [] },
    { name: "pie 2 slices", kind: "pie", source: "pie title Pets\n  \"Dogs\" : 3\n  \"Cats\" : 2", alt: "Dogs are the larger share.", emphasis: [] },
    { name: "pie 5 slices", kind: "pie", source: "pie title Scores\n  \"Alpha\" : 5\n  \"Beta\" : 4\n  \"Gamma\" : 3\n  \"Delta\" : 2\n  \"Epsilon\" : 1", alt: "Five slices from largest to smallest.", emphasis: [] },
    { name: "pie 1 and 99", kind: "pie", source: "pie\n  \"Small\" : 1\n  \"Large\" : 99", alt: "One tiny slice and one almost full slice.", emphasis: [], thin: "Small" },
    { name: "pie equal slices", kind: "pie", source: "pie\n  \"Half\" : 5\n  \"Other half\" : 5", alt: "Two equal slices.", emphasis: [], equal: [5, 5] }
  ],
  overCap: { sequence_actors: "sequenceDiagram\n  participant A\n  participant B\n  participant C\n  participant D\n  A->>B: hi", sequence_messages: "sequenceDiagram\n  participant A\n  participant B\n  A->>B: one\n  A->>B: two\n  A->>B: three\n  A->>B: four\n  A->>B: five\n  A->>B: six\n  A->>B: seven", pie_slices: "pie\n  \"A\" : 1\n  \"B\" : 1\n  \"C\" : 1\n  \"D\" : 1\n  \"E\" : 1\n  \"F\" : 1" }
};
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { try { pw = require("/opt/node22/lib/node_modules/playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); } }

const PY = `
import json, sys
sys.path.insert(0, "tests"); sys.path.insert(0, "server")
from cluck_reply_checks import livefig, views_gate
ctx = livefig.context("KIND2", "Why was −1.73 marked wrong? The loss is 40, 30 or 99 points.", "", [9876.5])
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
const norm = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const rgbOf = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); if (!m) return null; const a = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: a[0], g: a[1], b: a[2] }; };
const lumOf = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const contrastOf = (a, b) => { const A = rgbOf(a), B = rgbOf(b); return A && B ? (Math.max(lumOf(A), lumOf(B)) + 0.05) / (Math.min(lumOf(A), lumOf(B)) + 0.05) : 0; };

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
    const seqDetail = () => page.evaluate(() => {
      const svg = document.querySelector(".vw-fig svg");
      const gs = [...svg.querySelectorAll(".ks-msg-g")].map(g => { const ls = [...g.querySelectorAll(".ks-msg")].sort((a, b) => a.getBBox().y - b.getBBox().y); return { type: g.getAttribute("data-type"), text: ls.map(t => t.textContent).join(" "), lines: ls.length, y: Math.min(...ls.map(t => t.getBBox().y)), dash: g.querySelector(".kf-edge").getAttribute("stroke-dasharray") || "", pts: (g.querySelector(".kf-edge").getAttribute("d").match(/-?\d+(?:\.\d+)?/g) || []).length }; });
      const ls = [...svg.querySelectorAll(".kf-life")];
      return { actors: [...svg.querySelectorAll(".kf-node")].map(n => n.textContent), actorsX: [...svg.querySelectorAll(".kf-node")].sort((a, b) => a.getBBox().x - b.getBBox().x).map(n => n.textContent), msgGroups: gs, msgY: gs.map(g => g.y), lives: ls.length, lifeDashed: ls.every(p => (p.getAttribute("stroke-dasharray") || "") !== ""), shapes: svg.querySelectorAll(".kf-shape").length };
    });
    const pieDetail = () => page.evaluate(() => {
      const svg = document.querySelector(".vw-fig svg"), shapes = [...svg.querySelectorAll(".kf-shape[data-slice]")], labs = [...svg.querySelectorAll("text[data-slice]")];
      return { tags: shapes.map(s => s.tagName.toLowerCase()), d: shapes.map(s => s.getAttribute("d") || ""), r: shapes.map(s => s.tagName.toLowerCase() === "circle" ? +s.getAttribute("r") : +((/A([-\d.]+) ([-\d.]+)/.exec(s.getAttribute("d")) || [])[1] || 0)),
        labels: [...new Set(labs.map(t => t.getAttribute("data-slice")))].sort((a, b) => +a - +b).map(i => ({ i: +i, place: labs.find(t => t.getAttribute("data-slice") === String(i)).getAttribute("data-place"), name: labs.filter(t => t.getAttribute("data-slice") === String(i) && t.getAttribute("data-label") === "name").sort((a, b) => a.getBBox().y - b.getBBox().y).map(t => t.textContent).join(" "), value: labs.filter(t => t.getAttribute("data-slice") === String(i) && t.getAttribute("data-label") === "value").map(t => t.textContent).join("") })),
        title: svg.querySelector('text[data-role="title"]')?.textContent || "", seps: svg.querySelectorAll(".kp-sep").length, gaps: [...svg.querySelectorAll("mask .kp-gap")].map(l => +l.getAttribute("stroke-width")), masks: shapes.map(s => s.getAttribute("mask") || ""), classes: shapes.map(s => s.getAttribute("class") || ""), leads: [...svg.querySelectorAll(".kp-lead")].map(p => +p.getAttribute("data-slice")), allTexts: [...svg.querySelectorAll("text")].map(t => t.textContent), fonts: [...svg.querySelectorAll("text")].map(t => +t.getAttribute("font-size")) };
    });
    async function assertPieGeometry(spec, m, d) {
      const parsed = parseDiagram(spec.source), want = parsed.slices; assert.equal(d.tags.length, want.length, "slice count"); assert.ok(d.d.length === want.length || d.tags[0] === "circle", "slice shapes");
      d.labels.forEach((l, i) => { assert.equal(l.name, want[i].label, `slice ${i} name`); assert.equal(l.value, String(want[i].value), `slice ${i} raw value`); assert.ok(l.place === "in" || l.place === "out", "place"); });
      assert.equal(d.seps, 0, "no separator lines"); assert.ok(d.classes.every(c => /\bgiven\b|\blit\b/.test(c)), "grey/amber fills only"); assert.ok(d.allTexts.every(t => !t.includes("%")), "no percent shown"); assert.ok(d.fonts.every(f => f >= 20), "font floor");
      const xs = m.shapes.map(s => [s.x, s.x + s.w]), ys = m.shapes.map(s => [s.y, s.y + s.h]), minX = Math.min(...xs.flat(2)), maxX = Math.max(...xs.flat(2)), minY = Math.min(...ys.flat(2)), maxY = Math.max(...ys.flat(2));
      assert.ok(Math.abs((maxX - minX) - (maxY - minY)) < 0.6, `round pie bbox ${maxX - minX}x${maxY - minY}`);
      if (want.length === 1) {
        assert.equal(d.gaps.length, 0, "single slice no gap"); assert.equal(d.masks[0], "", "single slice no mask"); assert.ok(d.tags[0] === "circle" || (d.d[0].match(/A/g) || []).length >= 2, "single slice round"); return;
      }
      assert.equal(d.gaps.length, want.length, "ground gap per boundary"); assert.ok(d.gaps.every(w => w >= 2 && w <= 3), `gap widths ${d.gaps}`); assert.ok(d.masks.every(r => r.startsWith("url(#")), "masked slices");
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, total = want.reduce((s, x) => s + x.value, 0), spans = [], starts = [], R = (maxX - minX) / 2;
      for (let i = 0; i < want.length; i++) {
        const mm = /^M([-\d.]+) ([-\d.]+) L([-\d.]+) ([-\d.]+) A([-\d.]+) ([-\d.]+) 0 ([01]) 1 ([-\d.]+) ([-\d.]+) Z$/.exec(d.d[i]);
        assert.ok(mm, `slice ${i} path`); assert.ok(Math.abs(+mm[5] - R) < 1.0, `slice ${i} radius ${mm[5]} vs ${R}`);
        const x0 = +mm[3], y0 = +mm[4], x1 = +mm[8], y1 = +mm[9], a0 = Math.atan2(y0 - cy, x0 - cx), a1 = Math.atan2(y1 - cy, x1 - cx);
        let sp = norm(a1 - a0); if (sp < 1e-4) sp = 2 * Math.PI; starts.push(a0); spans.push(sp);
      }
      assert.ok(Math.min(norm(starts[0] + Math.PI / 2), norm(-Math.PI / 2 - starts[0])) < 0.02, `slice 0 starts at top (${starts[0]})`);
      let cur = -Math.PI / 2;
      spans.forEach((sp, i) => { assert.ok(Math.min(norm(starts[i] - cur), norm(cur - starts[i])) < 0.02, `slice ${i} start order`); assert.ok(Math.abs(sp / (2 * Math.PI) - want[i].value / total) < 0.002, `slice ${i} span ${sp}`); cur += sp; });
    }
    await step(`${width}: AC1 atlas Sequence + Pie via gate + renderer, words, amber, shots`, async () => {
      const seqSpec = FIX.locked.sequence;
      await render(progs[0]); let m = await page.evaluate(measureFigure); assert.equal(m.alt, seqSpec.alt); assert.equal(m.role, "img"); assert.deepEqual([...m.texts].sort(), [...seqSpec.words].sort()); assert.equal(m.amber, 1); assert.equal(m.litClass, 1); clean(m, "locked seq");
      let d = await seqDetail(); const ps = parseDiagram(seqSpec.source); assert.deepEqual(d.actors, ps.actors.map(a => a.label)); assert.deepEqual(d.actorsX, ps.actors.map(a => a.label)); assert.equal(d.shapes, ps.actors.length); assert.ok(d.lives >= 1 && d.lifeDashed, "lifelines"); assert.deepEqual(d.msgGroups.map(g => g.text), ps.messages.map(x => x.text)); assert.ok(d.msgY.every((y, i) => i === 0 || y > d.msgY[i - 1]), "messages ordered top to bottom"); assert.ok(!m.texts.some(t => /W is out/.test(t)), "parser drops notes silently");
      ps.messages.forEach((x, i) => { assert.equal(d.msgGroups[i].type, x.type); assert.equal(!!d.msgGroups[i].dash, x.type === "dotted", `dash ${x.text}`); }); assert.equal(await page.evaluate(() => { const n = [...document.querySelectorAll(".kf-node.lit")]; return n.length === 1 ? n[0].textContent : ""; }), seqSpec.amber);
      assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked seq tone`); lineOk(await lineGrow(page), `${width} locked seq`);
      await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-seq-${width}.png`) });
      const pieSpec = FIX.locked.pie;
      await render(progs[1]); m = await page.evaluate(measureFigure); assert.equal(m.alt, pieSpec.alt); assert.equal(m.role, "img"); assert.deepEqual([...m.texts].sort(), [...pieSpec.words].sort()); assert.equal(m.amber, 1); assert.equal(m.litClass, 1); clean(m, "locked pie"); d = await pieDetail(); await assertPieGeometry(pieSpec, m, d);
      assert.deepEqual(await page.evaluate(toneAudit), [], `${width} locked pie tone`); lineOk(await lineGrow(page), `${width} locked pie`);
      assert.equal(await page.evaluate(() => { const s = document.querySelector(".vw-fig svg .kf-shape.lit"); return s ? document.querySelector(`.vw-fig svg text[data-slice="${s.getAttribute("data-slice")}"]`).textContent : ""; }), pieSpec.amber);
      await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-pie-${width}.png`) }); assert.deepEqual(errs, []);
    });
    await step(`${width}: AC2/AC3/AC4 10 samples: geometry, contrast, 0 amber, 1.9x growth, no overlap`, async () => {
      for (let j = 0; j < FIX.samples.length; j++) {
        const spec = FIX.samples[j], why = `${spec.name}@${width}`; await render(progs[2 + j]); const m = await page.evaluate(measureFigure);
        assert.equal(m.alt, spec.alt, why); assert.ok(m.texts.length > 0, why); assert.equal(m.amber, 0, why); assert.equal(m.litClass, 0, why); clean(m, why);
        const sc = await page.evaluate(async () => { const labels = [...document.querySelectorAll(".vw-fig svg text")]; document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = labels.map(t => t.getBoundingClientRect().height); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = labels.map(t => t.getBoundingClientRect().height); return { a, b }; });
        assert.ok(sc.a.length > 0 && sc.a.every((h, i) => sc.b[i] / h >= 1.9), `${why} growth ${sc.b.map((h, i) => h / sc.a[i])}`); const m32 = await page.evaluate(measureFigure); await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
        assert.deepEqual(await page.evaluate(toneAudit), [], `${why} tone`); if (spec.name === "pie 1 slice") assert.equal(await lineGrow(page), null, `${why} no lines`); else lineOk(await lineGrow(page), why);
        assert.deepEqual([m32.textOverlaps, m32.textEdge, m32.badContrast, m32.shortFont], [[], [], [], []], `${why} at 32px`); assert.equal(m32.overShape.length, 0, `${why} overShape at 32`);
        if (spec.kind === "sequence") {
          const ps = parseDiagram(spec.source), d = await seqDetail(); assert.deepEqual(d.actors, ps.actors.map(a => a.label), why); assert.deepEqual(d.actorsX, ps.actors.map(a => a.label), why); assert.equal(d.shapes, ps.actors.length, `${why} no activation boxes`); assert.deepEqual(d.msgGroups.map(g => g.text), ps.messages.map(x => x.text), `${why} order`); assert.ok(d.msgY.every((y, i) => i === 0 || y > d.msgY[i - 1]), `${why} message y order`);
          ps.messages.forEach((x, i) => { assert.equal(d.msgGroups[i].type, x.type, why); assert.equal(!!d.msgGroups[i].dash, x.type === "dotted", `${why} dash ${x.text}`); if (x.from === x.to) assert.ok(d.msgGroups[i].pts >= 8, `${why} self loop`); });
          if (spec.long) assert.ok(d.msgGroups[0].text === spec.long && d.msgGroups[0].lines >= 2, `${why} long wraps`);
          assert.ok(d.lives >= 1 && d.lifeDashed, `${why} lifelines`);
        } else await assertPieGeometry(spec, m, await pieDetail());
        if (spec.thin) { const d = await pieDetail(), idx = parseDiagram(spec.source).slices.findIndex(s => s.label === spec.thin); assert.equal(d.labels[idx].place, "out", `${why} thin label beside pie`); assert.ok(d.leads.includes(idx), `${why} leader line`); }
        if (spec.equal) { const d = await pieDetail(), xs = m.shapes.map(s => [s.x, s.x + s.w]), cx = (Math.min(...xs.flat(2)) + Math.max(...xs.flat(2))) / 2, cy = (Math.min(...m.shapes.map(s => s.y)) + Math.max(...m.shapes.map(s => s.y + s.h))) / 2, sp = d.d.map(dd => { const mm = /L([-\d.]+) ([-\d.]+) A[-\d.]+ [-\d.]+ 0 [01] 1 ([-\d.]+) ([-\d.]+)/.exec(dd); return norm(Math.atan2(+mm[4] - cy, +mm[3] - cx) - Math.atan2(+mm[2] - cy, +mm[1] - cx)); }); assert.ok(Math.abs(sp[0] - sp[1]) < 0.002, `${why} equal spans`); }
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC3 no emphasis 0 amber; unique-only emphasis 1 amber`, async () => {
      for (let i = 0; i < 2; i++) { await render(noEmp[i]); const m = await page.evaluate(measureFigure); assert.equal(m.amber, 0); assert.equal(m.litClass, 0); }
      const dupPie = { ok: true, v: 1, kind: "pie", title: "", slices: [{ label: "Same", value: 1 }, { label: "Same", value: 2 }, { label: "Other", value: 3 }] };
      for (const [emp, want] of [[["Same"], 0], [["Other"], 1], [["Nope"], 0], [["Nope", "Other"], 1], [["Other", "Same"], 1]]) {
        await render(programOf("Dup pie.", dupPie, emp)); const m = await page.evaluate(measureFigure); assert.equal(m.amber, want, `pie ${emp}`); assert.equal(m.litClass, want);
      }
      const dupSeq = { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "Same" }, { id: "n1", label: "Same" }, { id: "n2", label: "Other" }], messages: [{ from: "n0", to: "n2", text: "hi", type: "solid" }] };
      for (const [emp, want] of [[["Same"], 0], [["n2"], 1], [["Other"], 1], [["n1"], 1], [["Nope"], 0]]) {
        await render(programOf("Dup sequence.", dupSeq, emp)); const m = await page.evaluate(measureFigure); assert.equal(m.amber, want, `seq ${emp}`); assert.equal(m.litClass, want);
      }
      assert.deepEqual(errs, []); await ctx.close();
    });
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
  await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
  await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await step("pie: grey fills >=3:1 vs ground (card + .ai-box), grey-grey gap seen", async () => {
    await page.evaluate(p => window.__render(p), progs[1]); await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
    const probe = () => page.evaluate(async () => {
      const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), cs = el => getComputedStyle(el), shapes = [...svg.querySelectorAll(".kf-shape[data-slice]")];
      let ground = "rgba(0, 0, 0, 0)"; for (let n = fig; n; n = n.parentElement) { const raw = cs(n).backgroundColor; if (raw && raw !== "rgba(0, 0, 0, 0)") { ground = raw; break; } }
      const fills = shapes.map(s => cs(s).fill), classes = shapes.map(s => s.getAttribute("class") || ""), gaps = [...svg.querySelectorAll("mask .kp-gap")].map(l => +l.getAttribute("stroke-width"));
      const grey = shapes.findIndex((s, i) => i > 0 && /\bgiven\b/.test(classes[i]) && /\bgiven\b/.test(classes[i - 1]));
      let gapOk = false, sidesOk = false, gapPx = null, sidePx = null, groundPx = null;
      if (grey > 0) {
        const mm = /^M([-\d.]+) ([-\d.]+) L([-\d.]+) ([-\d.]+) A([-\d.]+)/.exec(shapes[grey].getAttribute("d") || "");
        if (mm) {
          const cx = +mm[1], cy = +mm[2], R = +mm[5], a = Math.atan2(+mm[4] - cy, +mm[3] - cx);
          const clone = svg.cloneNode(true), orig = [svg, ...svg.querySelectorAll("*")], copy = [clone, ...clone.querySelectorAll("*")];
          for (let i = 0; i < orig.length; i++) { const st = cs(orig[i]); for (const k of ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-weight", "text-anchor", "dominant-baseline"]) { const v = st[k]; if (v) copy[i].setAttribute(k, v); } }
          clone.setAttribute("xmlns", "http://www.w3.org/2000/svg"); clone.setAttribute("width", svg.viewBox.baseVal.width); clone.setAttribute("height", svg.viewBox.baseVal.height);
          const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone)); await img.decode();
          const W = svg.viewBox.baseVal.width, H = svg.viewBox.baseVal.height, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
          const ctx = cv.getContext("2d"); ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
          const px = (x, y) => Array.from(ctx.getImageData(Math.max(0, Math.min(W - 1, Math.round(x))), Math.max(0, Math.min(H - 1, Math.round(y))), 1, 1).data);
          const r = R * 0.55, fx = cx + Math.cos(a) * r, fy = cy + Math.sin(a) * r, dx = -Math.sin(a) * r * 0.09, dy = Math.cos(a) * r * 0.09;
          gapPx = px(fx, fy); sidePx = px(fx + dx, fy + dy); groundPx = px(0, 0);
          const near = (p, q) => Math.abs(p[0] - q[0]) <= 10 && Math.abs(p[1] - q[1]) <= 10 && Math.abs(p[2] - q[2]) <= 10;
          gapOk = near(gapPx, groundPx); sidesOk = !near(sidePx, groundPx) && near(sidePx, px(fx - dx, fy - dy));
        }
      }
      return { ground, groundPx, fills, classes, gaps, seps: svg.querySelectorAll(".kp-sep").length, grey, gapOk, sidesOk, gapPx, sidePx };
    });
    for (const mode of ["ai-box", "card"]) {
      await page.evaluate(on => document.body.classList.toggle("ai-box", on), mode === "ai-box"); await frames();
      const r = await probe(), n = r.fills.length;
      assert.ok(n > 1 && r.seps === 0 && r.gaps.length === n && r.gaps.every(w => w >= 2 && w <= 3), `${mode} gaps ${JSON.stringify(r.gaps)}`);
      for (const f of r.fills) assert.ok(contrastOf(f, r.ground) >= 3, `${mode} fill ${f} vs ground ${r.ground} = ${contrastOf(f, r.ground)}`);
      assert.ok(r.grey > 0 && r.gapOk && r.sidesOk, `${mode} grey-grey gap ${JSON.stringify({ g: r.gapPx, s: r.sidePx, b: r.groundPx, ground: r.ground })}`);
    }
    await page.evaluate(() => document.body.classList.add("ai-box")); assert.deepEqual(errs, []);
  });
  await step("AC5: aria-label alt, text-only labels: <img src=x onerror=1> is text (seq + pie)", async () => {
    const label = "<img src=x onerror=1>";
    const seq = { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label }, { id: "n1", label: "Bob" }], messages: [{ from: "n0", to: "n1", text: label, type: "solid" }] };
    const pie = { ok: true, v: 1, kind: "pie", title: "Injection", slices: [{ label, value: 2 }, { label: "Other", value: 3 }] };
    for (const [kind, data, alt] of [["seq", seq, "Injection sequence."], ["pie", pie, "Injection pie."]]) {
      assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(alt, data)), [], kind); await page.waitForSelector(".vw-fig svg", { timeout: 10000 });
      const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"); return { alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), text: [...svg.querySelectorAll("text")].map(t => t.textContent), imgs: fig.querySelectorAll("img").length }; });
      assert.equal(r.alt, alt); assert.equal(r.role, "img"); assert.ok(r.text.join(" ").replace(/\s+/g, " ").includes(label), `${kind} label text`); assert.equal(r.imgs, 0);
    }
    assert.deepEqual(errs, []);
  });
  await step("AC7/overcap: bad data and over-cap samples give alt, no exception, siblings drawn", async () => {
    const seqBad = [{}, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }] }, { ok: true, v: 1, kind: "sequence", actors: "x", messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [], messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }], messages: [{ from: "n0", to: "nope", text: "hi", type: "solid" }] }, { ok: true, v: 1, kind: "sequence", actors: Array.from({ length: 50 }, (_, i) => ({ id: `n${i}`, label: `A${i}` })), messages: [] }, { ok: true, v: 1, kind: "sequence", actors: Array.from({ length: 4 }, (_, i) => ({ id: `n${i}`, label: `A${i}` })), messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }, { id: "n1", label: "B" }], messages: Array.from({ length: 7 }, () => ({ from: "n0", to: "n1", text: "x", type: "solid" })) }];
    const pieBad = [{}, { ok: true, v: 1, kind: "pie", title: "T" }, { ok: true, v: 1, kind: "pie", title: 5, slices: [{ label: "A", value: 1 }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: "x" }, { ok: true, v: 1, kind: "pie", title: "T", slices: [] }, { ok: true, v: 1, kind: "pie", title: "T", slices: [{ label: "A", value: "3" }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: [{ label: "A", value: -1 }, { label: "B", value: 2 }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: Array.from({ length: 50 }, (_, i) => ({ label: `S${i}`, value: 1 })) }, { ok: true, v: 1, kind: "pie", title: "T", slices: Array.from({ length: 6 }, (_, i) => ({ label: `S${i}`, value: 1 })) }];
    for (const [kind, arr, alt] of [["seq", seqBad, "Bad sequence."], ["pie", pieBad, "Bad pie."]]) {
      for (const data of arr) {
        const prog = `root = View([bad, sib])\nbad = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})\nsib = Text("Sibling still here.")`;
        assert.deepEqual(await page.evaluate(p => window.__render(p), prog), [], kind); await frames();
        const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig?.querySelector("figcaption"); return { role: fig?.getAttribute("role"), alt: fig?.getAttribute("aria-label"), cap: cap?.textContent, svg: fig?.querySelectorAll("svg").length, sibling: document.querySelector(".vw")?.textContent.includes("Sibling still here.") }; });
        assert.deepEqual(r, { role: "img", alt, cap: alt, svg: 0, sibling: true }, `${kind} ${JSON.stringify(data).slice(0, 80)}`);
      }
    }
    assert.deepEqual(errs, []);
  });
  await step("AC6: per-kind lazy load; no Diagram 0 kind requests; flag off drops", async () => {
    const off = runGate(Object.values(FIX.locked).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), false);
    for (const o of off) assert.ok(!o.text.includes("Diagram(") && !o.text.includes("sequenceDiagram") && !o.text.includes("pie"), "flag off drops");
    const fresh = async program => {
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p = await c.newPage(), reqs = [];
      p.on("request", r => { const m = /\/openui_views\/(kind-[^/]+\.js)$/.exec(new URL(r.url()).pathname); if (m) reqs.push(m[1]); });
      await p.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE }));
      await p.goto(BASE + "/__kind_test__.html"); await p.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
      assert.deepEqual(await p.evaluate(x => window.__render(x), program), []);
      for (let i = 0; i < 4; i++) await p.evaluate(() => new Promise(r => requestAnimationFrame(r)));
      await c.close(); return reqs;
    };
    assert.deepEqual(await fresh(`root = View([t])\nt = Text("No diagram here.")`), [], "no diagram requests");
    const seq = parseDiagram(FIX.samples[0].source), pie = parseDiagram(FIX.samples[5].source), sr = await fresh(programOf("Seq only.", seq, null)), pr = await fresh(programOf("Pie only.", pie, null));
    assert.ok(sr.includes("kind-seq.js") && !["kind-pie.js", "kind-flow.js", "kind-state.js"].some(x => sr.includes(x)), `seq requests ${sr}`);
    assert.ok(pr.includes("kind-pie.js") && !["kind-seq.js", "kind-flow.js", "kind-state.js"].some(x => pr.includes(x)), `pie requests ${pr}`);
  });
  await step("over-cap through the real gate is stopped by the server", async () => {
    const items = Object.values(FIX.overCap).map(source => ({ kind: "diagram", source, alt: "Over cap." }));
    const res = runGate(items, true);
    for (const r of res) { assert.ok(!r.text.includes("Diagram("), `gate should drop overcap: ${r.text}`); assert.ok(r.log.some(x => String(x).includes("too_big")), `gate log ${JSON.stringify(r.log)}`); }
  });
} finally { await browser.close(); server.kill(); }
console.log(failures ? `${failures} FAIL` : "all ok");
process.exit(failures ? 1 : 0);
