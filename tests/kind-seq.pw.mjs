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
import { measureGeometry, measureRules, measurePlaces, plantFault, measureRepair, plantRepair } from "./fixtures/kind-mock/geometry.mjs";
import { RED, namesOf } from "./fixtures/kind-mock/cases.mjs";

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
ctx = livefig.context("KIND2", "The loss is 40, 30, 99, 55, 15, 1, 2, 3, 4, 5, 50, 44.5, 10, 20, 70 points.", "", [9876.5])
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
FIX.locked.sequence = { name: "Sequence", kind: "sequence", source: "sequenceDiagram\n  participant S as Student\n  participant C as Cluck\n  participant G as Grader\n  S->>C: Answer\n  C->>G: Check step 4\n  G-->>C: Sign wrong\n  C-->>S: Explain\n", alt: "A wrong answer", emphasis: ["Cluck"], words: ["Student", "Cluck", "Grader", "Answer", "Check step 4", "Sign wrong", "Explain"] };
FIX.locked.pie = { name: "Pie", kind: "pie", source: "pie\n  \"Units\" : 55\n  \"Sign\" : 30\n  \"Moles\" : 15\n", alt: "Points lost by mistake", emphasis: ["Units"], labels: ["Units", "Sign", "Moles"], values: ["55%", "30%", "15%"] };
FIX.samples.push({ name: "seq long actor and message", kind: "sequence", source: "sequenceDiagram\n  participant A as Very long actor name\n  participant B as Bob\n  A->>B: A long message that wraps across several lines between the two actors", alt: "Long actor and long message.", emphasis: [], long: "A long message that wraps across several lines between the two actors" }, { name: "pie long labels", kind: "pie", source: "pie\n  \"Units and prefix slips\" : 10\n  \"Sign and unit errors\" : 20\n  \"Moles and balancing\" : 70", alt: "Three long slice names.", emphasis: [] });
FIX.samples.push({ name: "seq course words message", kind: "sequence", source: "sequenceDiagram\n  participant Ana\n  participant Ben\n  Ana->>Ben: Thermodynamics links equilibrium constant and stoichiometry\n  Ben-->>Ana: check the signs", alt: "Course words in a message.", emphasis: [] }, { name: "pie course words", kind: "pie", source: "pie\n  \"Thermodynamics\" : 40\n  \"Equilibrium constant\" : 30\n  \"Stoichiometry\" : 30", alt: "Course words in a pie.", emphasis: [] });
FIX.samples.push({"name": "seq largest", "kind": "sequence", "source": "sequenceDiagram\n  participant Ana\n  participant Ben\n  participant Cal\n  Ana->>Ben: alpha\n  Ben->>Cal: beta\n  Cal-->>Ben: gamma\n  Ben-->>Ana: delta\n  Ana->>Cal: epsilon\n  Cal-->>Ana: zeta", "alt": "Three actors and six messages.", "emphasis": []},{"name": "seq sixty letter name", "kind": "sequence", "source": "sequenceDiagram\n  participant A as Thermodynamics equilibrium constant and stoichiometry entropy work\n  participant B as Ben\n  A->>B: Thermodynamics equilibrium constant and stoichiometry entropy work", "alt": "A sixty letter actor and message.", "emphasis": [], "long": "Thermodynamics equilibrium constant and stoichiometry entropy work"},{"name": "seq no path", "kind": "sequence", "source": "sequenceDiagram\n  participant Ana\n  participant Ben", "alt": "Two actors with no messages between them.", "emphasis": []});
FIX.samples.push({ name: "Sequence B: three actors six messages", kind: "sequence", source: "sequenceDiagram\n  participant A as Ana\n  participant B as Ben\n  participant C as Cleo\n  A->>B: Open file\n  B->>C: Check result\n  C-->>B: Mark error\n  B->>A: Ask fix\n  A->>C: Send update\n  C-->>A: Confirm done\n", alt: "Three actors and six messages with crossing words.", emphasis: [] });
const MOCK_MUTATED = [
  { kind: "sequence", base: 0, alt: FIX.locked.sequence.alt, source: "sequenceDiagram\n  participant S as Tuvefou\n  participant C as Dmvdl\n  participant G as Hsbefs\n  S->>C: Botxfs\n  C->>G: Difdl tufq 5\n  G-->>C: Tjho xspoh\n  C-->>S: Fyqmbjo\n", emphasis: ["Dmvdl"] },
  { kind: "pie", base: 1, alt: FIX.locked.pie.alt, source: "pie\n  \"Vojut\" : 55\n  \"Tjho\" : 30\n  \"Npmft\" : 15\n", emphasis: ["Vojut"] }
];
function svgFrame() {
  const svg = document.querySelector(".vw-fig svg"), vb = svg.viewBox.baseVal;
  return {
    viewBox: [vb.x, vb.y, vb.width, vb.height],
    marks: [...svg.querySelectorAll("*")].map(el => ({ tag: el.tagName.toLowerCase(), attrs: Object.fromEntries([...el.attributes].map(a => [a.name, a.value.replace(/kf-p-pie-\d+-/g, "kf-p-pie-N-")])) })),   // a pie has new pattern ids in each drawing
    texts: [...svg.querySelectorAll("text")].map(t => t.textContent)
  };
}
function measureFigure() {
  const fig = document.querySelector(".vw-fig"), svg = fig?.querySelector("svg"); if (!svg) return { missing: "fallback", alt: fig?.getAttribute("aria-label"), cap: fig?.querySelector("figcaption")?.textContent };
  const cs = el => getComputedStyle(el), vb = svg.viewBox.baseVal, shapeEls = [...svg.querySelectorAll("rect,circle,path")];
  const shapes = shapeEls.map((el, i) => { const b = el.getBBox(); return { el, i, tag: el.tagName.toLowerCase(), cls: el.getAttribute("class") || "", fill: cs(el).fill, stroke: cs(el).stroke, sw: parseFloat(cs(el).strokeWidth), dash: el.getAttribute("stroke-dasharray") || "", rx: el.getAttribute("rx") || "", bbox: { x: b.x, y: b.y, w: b.width, h: b.height }, d: el.getAttribute("d") || "" }; });
  const filled = shapes.filter(s => s.fill && s.fill !== "none" && s.fill !== "rgba(0, 0, 0, 0)"), texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(); return { text: el.textContent, cls: el.getAttribute("class") || "", at: +el.getAttribute("y"), x: b.x, y: b.y, w: b.width, h: b.height, fs: +el.getAttribute("font-size"), family: cs(el).fontFamily, weight: cs(el).fontWeight, spacing: el.getAttribute("letter-spacing") || "", fill: cs(el).fill, fillAttr: el.getAttribute("fill") || "", anchor: el.getAttribute("text-anchor") || "start" }; });
  const ov = (a, b, tol = .15) => Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w) - tol && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h) - tol, parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); return m ? { r: +m[1].split(/[,\s/]+/)[0], g: +m[1].split(/[,\s/]+/)[1], b: +m[1].split(/[,\s/]+/)[2] } : null; };
  const lum = c => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); }, ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  const textOverlaps = [], wordsOutside = [], badContrast = [], shortFont = [];
  const pie = svg.dataset.kind === "pie", sameName = (a, b) => pie && a.cls === "kf-name" && b.cls === "kf-name" && Math.abs(b.at - a.at) >= 20.9;   // lines of one pie name are 21 apart, their font boxes 23 high
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (ov(texts[i], texts[j]) && !sameName(texts[i], texts[j])) textOverlaps.push([texts[i].text, texts[j].text]);
  for (const t of texts) {
    if (t.fs < (pie ? 15 : 16)) shortFont.push(`${t.text}:${t.fs}`); if (t.x < -.6 || t.y < -.6 || t.x + t.w > vb.width + .6 || t.y + t.h > vb.height + .6) wordsOutside.push(t.text);
    const fg = parse(t.fill), p = new DOMPoint(t.x + t.w / 2, t.y + t.h / 2); let bg = null;
    for (const s of filled) if (!s.el.closest("defs") && (s.tag === "rect" || s.tag === "circle")) { try { if (s.el.isPointInFill(p)) { bg = /^url/.test(s.fill) ? { r: 61, g: 87, b: 26 } : parse(s.fill); break; } } catch {} }
    if (!bg) for (let n = fig; n && n.nodeType === 1; n = n.parentElement) { const raw = cs(n).backgroundColor, c = parse(raw); if (c && raw !== "rgba(0, 0, 0, 0)") { bg = c; break; } }
    if (!fg || !bg || ratio(fg, bg) < 4.5) badContrast.push(`${t.text}:${fg && bg ? ratio(fg, bg).toFixed(2) : "?"}`);
  }
  const sr = svg.getBoundingClientRect(), fr = fig.getBoundingClientRect();
  return { texts, shapes, textOverlaps, wordsOutside, badContrast, shortFont, patterns: svg.querySelectorAll("defs pattern").length, viewBox: [vb.width, vb.height], svgWidth: sr.width, figWidth: fr.width, scrollW: fig.scrollWidth, clientW: fig.clientWidth, docW: document.documentElement.scrollWidth, winW: innerWidth, alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), title: fig.querySelector(".kf-title")?.textContent || "", titleInSvg: !!svg.querySelector(".kf-title") };
}
function auditFigure({ words, pieRing, kind }) {
  const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), vb = svg.viewBox.baseVal;
  const texts = [...svg.querySelectorAll("text")].map(el => { const b = el.getBBox(), fs = +el.getAttribute("font-size"), at = +el.getAttribute("y"); return { el, cls: el.getAttribute("class"), text: el.textContent, x: b.x, y: pieRing ? at - fs * .74 : b.y, w: b.width, h: pieRing ? fs * (el.getAttribute("class") === "kf-num" ? .74 : .96) : b.height }; });   // pie: the ink of the line (digits do not go under it), its lines are 21 apart
  const shapes = [...svg.querySelectorAll("rect,circle,path")].filter(el => !el.closest("defs")).map(el => { const b = el.getBBox(); return { el, tag: el.tagName.toLowerCase(), x: b.x, y: b.y, w: b.width, h: b.height, d: el.getAttribute("d") || "" }; });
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
  const boxes = shapes.filter(s => s.tag === "rect"), circles = shapes.filter(s => s.tag === "circle"), RO = 86, RI = 38, pcx = +svg.dataset.cx, pcy = +svg.dataset.cy, free = pieRing ? 0 : 4;   // a pie number ends at 418.5 of 420, as in the refs
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    if (t.x < free || t.y < free || t.x + t.w > vb.width - free || t.y + t.h > vb.height - free) edgeBad.push(t.text);
    for (let j = i + 1; j < texts.length; j++) { if ((kind === "timeline" || pieRing) && t.el.getAttribute("x") === texts[j].el.getAttribute("x")) continue; if (near(t, texts[j], 4)) collisions.push([t.text, texts[j].text, "text"]); }
    if (pieRing && t.cls === "kf-hole") {
      for (const x of [t.x, t.x + t.w]) if (Math.hypot(x - pcx, t.y + t.h / 2 - pcy) > RI) holeBad.push(t.text);
      continue;
    }
    let own = null;
    for (const b of boxes) if (t.x + t.w / 2 >= b.x && t.x + t.w / 2 <= b.x + b.w && t.y + t.h / 2 >= b.y && t.y + t.h / 2 <= b.y + b.h) { own = b; break; }
    if (own) {
      if (t.x < own.x - 0.01 || t.y < own.y - 0.01 || t.x + t.w > own.x + own.w + 0.01 || t.y + t.h > own.y + own.h + 0.01) collisions.push([t.text, "outside-own-box", "box"]);
      for (const b of boxes) if (b !== own && near(t, b, 4)) collisions.push([t.text, "box", "box"]);
    } else for (const b of boxes) if (near(t, b, 4)) collisions.push([t.text, "box", "box"]);
    for (const c of circles) if (near(t, c, 4)) collisions.push([t.text, "circle", "station"]);
    if (pieRing && !own && Math.hypot(Math.max(t.x - pcx, pcx - t.x - t.w, 0), Math.max(t.y - pcy, pcy - t.y - t.h, 0)) < RO) collisions.push([t.text, "ring", "ring"]);
  }
  let minY = Infinity, maxY = -Infinity;
  for (const s of shapes) { minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y + s.h); }
  for (const t of texts) { minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y + t.h); }
  return { broken, collisions, holeBad, edgeBad, emptyTop: minY, emptyBottom: vb.height - maxY };
}
function specWords(kind, parsed) {
  const out = [], add = (text, fs, mono = false) => String(text).split(/\s+/).filter(Boolean).forEach(w => out.push({ w, fs, mono }));
  if (kind === "sequence") { parsed.actors.forEach(a => add(a.label, 16)); parsed.messages.forEach(m => add(m.text, 16)); }
  else if (kind === "pie") parsed.slices.forEach(s => add(s.label, 18));
  else if (kind === "timeline") parsed.periods.forEach(p => { add(p.label, 25, true); p.events.forEach((e, i) => add(e, i === 0 ? 17 : 16)); });
  else (function walk(n, d) { add(n.label, d === 0 ? 20 : 16); for (const c of n.children || []) walk(c, d + 1); })(parsed.root, 0);
  return out;
}
const clean = (m, why) => { assert.deepEqual([m.textOverlaps, m.wordsOutside, m.badContrast, m.shortFont], [[], [], [], []], `${why} geometry/contrast`); assert.ok(m.svgWidth <= m.figWidth + .6 && m.scrollW <= m.clientW + 1 && m.docW <= m.winW + 1, `${why} width`); assert.ok(m.viewBox[1] <= 640.01, `${why} height ${m.viewBox[1]}`); };
try {
  await serverUp(BASE);
  const all = [...Object.values(FIX.locked), ...FIX.samples], gated = runGate(all.map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), true), progs = gated.map(g => fenceOf(g.text));
  progs.forEach((p, i) => assert.ok(p && p.includes("Diagram("), `${all[i].name}: gate dropped (${JSON.stringify(gated[i].log)})`));
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, serviceWorkers: "block" }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(String(e.message || e)));
    await page.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE })); await page.goto(BASE + "/__kind_test__.html"); await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); await page.evaluate(() => document.fonts.ready);
    const render = async p => { assert.deepEqual(await page.evaluate(x => window.__render(x), p), []); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); };
    await step(`${width}: Sequence mock look through gate`, async () => {
      const spec = FIX.locked.sequence; await render(progs[0]); const m = await page.evaluate(measureFigure); assert.equal(m.alt, spec.alt); assert.equal(m.role, "img"); assert.equal(m.title, ""); assert.equal(m.titleInSvg, false); assert.deepEqual([...m.texts.map(t => t.text)].sort(), [...spec.words].sort()); clean(m, "locked seq"); assert.deepEqual(m.viewBox, [420, 262]); assert.equal(m.patterns, 0);
      const rects = m.shapes.filter(s => s.tag === "rect"), wires = m.shapes.filter(s => s.cls.includes("kf-wire")), lives = wires.filter(s => s.dash === "0 8"), msgLines = wires.filter(s => s.dash !== "0 8"), heads = m.shapes.filter(s => s.cls.includes("kf-arrow"));
      assert.deepEqual(rects.map(r => [r.bbox.x, r.bbox.y, r.bbox.w, r.bbox.h, r.rx, r.fill]), [[2, 0, 116, 44, "14", "rgb(51, 41, 31)"], [152, 0, 116, 44, "14", "rgb(255, 166, 62)"], [302, 0, 116, 44, "14", "rgb(51, 41, 31)"]]);
      assert.deepEqual(lives.map(l => [l.d, l.stroke, l.dash]), [["M60,54L60,258", "rgb(138, 125, 112)", "0 8"], ["M210,54L210,258", "rgb(138, 125, 112)", "0 8"], ["M360,54L360,258", "rgb(138, 125, 112)", "0 8"]]);
      assert.deepEqual(msgLines.map(l => [l.d, l.dash, l.stroke]), [["M65,96L205,96", "", "rgb(138, 125, 112)"], ["M215,144L355,144", "", "rgb(138, 125, 112)"], ["M355,192L215,192", "8 8", "rgb(138, 125, 112)"], ["M205,240L65,240", "8 8", "rgb(138, 125, 112)"]]); assert.deepEqual(heads.map(h => [h.stroke, h.sw]), [["rgb(138, 125, 112)", 2], ["rgb(138, 125, 112)", 2], ["rgb(138, 125, 112)", 2], ["rgb(138, 125, 112)", 2]]);
      for (const t of m.texts) { assert.equal(t.spacing, ""); assert.ok(t.family.includes("Space Grotesk")); } const byText = Object.fromEntries(m.texts.map(t => [t.text, t]));
      assert.deepEqual([byText.Student.fs, byText.Student.weight, byText.Student.fill], [18, "620", "rgb(243, 236, 227)"]); assert.deepEqual([byText.Cluck.fs, byText.Cluck.weight, byText.Cluck.fill], [18, "700", "rgb(22, 17, 13)"]);
      assert.deepEqual([byText.Grader.fs, byText.Grader.weight, byText.Grader.fill], [18, "620", "rgb(243, 236, 227)"]); assert.deepEqual([byText.Answer.fs, byText.Answer.weight, byText.Answer.fill], [17, "530", "rgb(159, 147, 134)"]);
      assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, 1); await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-seq-${width}.png`) });
    });
    await step(`${width}: Sequence next look: pattern, amber, white way messages, dim lines`, async () => {
      const data = parseDiagram(FIX.locked.sequence.source); assert.equal(data.ok, true); await render(programOf("Sequence next.", data, ["Grader", "Cluck"]));
      const m = await page.evaluate(measureFigure); assert.equal(m.patterns, 1); clean(m, "seq next");
      const rects = m.shapes.filter(s => s.tag === "rect" && s.bbox.w === 116), wires = m.shapes.filter(s => s.cls.includes("kf-wire")), msg = wires.filter(s => s.dash !== "0 8"), heads = m.shapes.filter(s => s.cls.includes("kf-arrow"));
      assert.deepEqual(rects.map(r => r.bbox.x), [2, 152, 302]); assert.equal(rects[0].fill, "rgb(51, 41, 31)"); assert.ok(/^url\(/.test(rects[1].fill), rects[1].fill); assert.equal(rects[2].fill, "rgb(255, 166, 62)");
      const W = "rgb(243, 236, 227)", LINE = "rgb(138, 125, 112)";
      assert.deepEqual(msg.map(l => [l.d, l.dash, l.stroke]), [["M65,96L205,96", "", LINE], ["M215,144L355,144", "", W], ["M355,192L215,192", "8 8", W], ["M205,240L65,240", "8 8", LINE]]); assert.deepEqual(heads.map(h => h.stroke), [LINE, W, W, LINE]);
      const byText = Object.fromEntries(m.texts.map(t => [t.text, t])); assert.deepEqual([byText.Student.fill, byText.Student.weight], ["rgb(243, 236, 227)", "620"]); assert.deepEqual([byText.Cluck.fill, byText.Cluck.weight, byText.Cluck.fillAttr], ["rgb(243, 236, 227)", "700", "var(--fig2-two-w)"]);
      assert.deepEqual([byText.Grader.fill, byText.Grader.weight, byText.Grader.fillAttr], ["rgb(22, 17, 13)", "700", "var(--fig2-ink)"]); assert.deepEqual([byText.Answer.fill, byText.Answer.weight], ["rgb(159, 147, 134)", "530"]);
      assert.deepEqual([byText["Check step 4"].fill, byText["Check step 4"].weight], [W, "700"]); assert.deepEqual([byText["Sign wrong"].fill, byText["Sign wrong"].weight], [W, "700"]); assert.deepEqual([byText.Explain.fill, byText.Explain.weight], ["rgb(159, 147, 134)", "530"]);
    });
    await step(`${width}: AC6 way hard: reversed actors, two messages both ways, no messages`, async () => {
      const data = parseDiagram(FIX.locked.sequence.source); assert.equal(data.ok, true); await render(programOf("Sequence reversed.", data, ["Cluck", "Grader"]));
      let m = await page.evaluate(measureFigure); assert.equal(m.patterns, 1); clean(m, "seq reversed");
      const W = "rgb(243, 236, 227)", LINE = "rgb(138, 125, 112)", ACC = "rgb(255, 166, 62)";
      const rects = m.shapes.filter(s => s.tag === "rect" && s.bbox.w === 116), wires = m.shapes.filter(s => s.cls.includes("kf-wire")), msg = wires.filter(s => s.dash !== "0 8"), heads = m.shapes.filter(s => s.cls.includes("kf-arrow"));
      assert.equal(rects.length, 3); assert.equal(rects[0].fill, "rgb(51, 41, 31)"); assert.equal(rects[1].fill, ACC); assert.ok(/^url\(/.test(rects[2].fill), rects[2].fill);
      assert.deepEqual(msg.map(l => [l.d, l.stroke]), [["M65,96L205,96", LINE], ["M215,144L355,144", W], ["M355,192L215,192", W], ["M205,240L65,240", LINE]]); assert.deepEqual(heads.map(h => h.stroke), [LINE, W, W, LINE]);
      const byText = Object.fromEntries(m.texts.map(t => [t.text, t])); assert.deepEqual([byText.Student.fill, byText.Student.weight], ["rgb(243, 236, 227)", "620"]); assert.deepEqual([byText.Cluck.fill, byText.Cluck.weight, byText.Cluck.fillAttr], ["rgb(22, 17, 13)", "700", "var(--fig2-ink)"]);
      assert.deepEqual([byText.Grader.fill, byText.Grader.weight, byText.Grader.fillAttr], ["rgb(243, 236, 227)", "700", "var(--fig2-two-w)"]); assert.deepEqual([byText["Check step 4"].fill, byText["Sign wrong"].fill], [W, W]);
      const none = { ok: true, v: 1, kind: "sequence", actors: [{ id: "a", label: "Ana" }, { id: "b", label: "Ben" }], messages: [] }; await render(programOf("No messages.", none, ["Ben", "Ana"]));
      m = await page.evaluate(measureFigure); assert.equal(m.patterns, 1); clean(m, "seq no messages");
      const r2 = m.shapes.filter(s => s.tag === "rect" && s.bbox.w === 116), w2 = m.shapes.filter(s => s.cls.includes("kf-wire")), h2 = m.shapes.filter(s => s.cls.includes("kf-arrow"));
      assert.equal(r2.length, 2); assert.ok(/^url\(/.test(r2[0].fill) && r2[1].fill === ACC, r2.map(r => r.fill).join("|")); assert.equal(w2.length, 2); assert.ok(w2.every(x => x.dash === "0 8" && x.stroke === LINE)); assert.equal(h2.length, 0);
      const t2 = Object.fromEntries(m.texts.map(t => [t.text, t])); assert.deepEqual([t2.Ana.fill, t2.Ana.weight, t2.Ana.fillAttr, t2.Ben.fill, t2.Ben.weight], ["rgb(243, 236, 227)", "700", "var(--fig2-two-w)", "rgb(22, 17, 13)", "700"]);
    });
    await step(`${width}: Pie mock look through gate`, async () => {
      const spec = FIX.locked.pie; await render(progs[1]); const m = await page.evaluate(measureFigure); assert.equal(m.alt, spec.alt); assert.equal(m.role, "img"); assert.equal(m.title, ""); clean(m, "locked pie"); assert.deepEqual(m.viewBox, [420, 216]);
      const of = cls => m.shapes.filter(s => s.cls === cls), said = cls => m.texts.filter(t => t.cls === cls), W = "rgb(243, 236, 227)", M = "rgb(207, 198, 186)", D = "rgb(159, 147, 134)", AMBER = "rgb(255, 166, 62)";
      const slices = of("kf-part"); assert.equal(slices.length, 3); for (const s of slices) assert.ok(/A81 81 0 [01] 1 /.test(s.d) && /L.*A43 43 0 [01] 0 /.test(s.d) && s.sw === 10 && s.stroke === s.fill, s.d);
      const [big] = said("kf-hole"), names = said("kf-name"), nums = said("kf-value"), sw = of("kf-swatch");
      assert.deepEqual([big.text, big.fs, big.weight, big.spacing, big.fill], ["55%", 30, "700", "-0.6", W]); assert.deepEqual(names.map(t => [t.text, t.fs, t.weight, t.fill]), [["Units", 18, "700", W], ["Sign", 18, "620", M], ["Moles", 18, "620", M]]); assert.deepEqual(nums.map(t => [t.text, t.fs, t.weight, t.fill]), [["55%", 18, "700", W], ["30%", 18, "620", D], ["15%", 18, "620", D]]);
      assert.ok(names.every(t => t.family.includes("Space Grotesk")) && nums.every(t => t.family.includes("Geist Mono") && Math.abs(t.x + t.w - 418.5) < .6)); assert.deepEqual(names.map(t => t.at), [80.5, 114.5, 148.5]); assert.deepEqual(said("kf-num").map(t => [t.text, t.weight, t.fill]), [["30%", "530", D], ["15%", "530", D]]);
      assert.deepEqual(sw.map(s => [s.bbox.x, s.bbox.y, s.bbox.w, s.bbox.h].map(v => +v.toFixed(1))), [[218, 64, 28, 20], [218, 98, 28, 20], [218, 132, 28, 20]]); for (const set of [slices, sw]) assert.deepEqual(set.map(s => s.fill === AMBER || /^url\(/.test(s.fill) && "pattern"), [true, "pattern", "pattern"]); await page.locator(".vw-fig").screenshot({ path: join(SHOTS, `kind-pie-${width}.png`) });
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
    await step(`${width}: code word grade() is drawn and measured in Geist Mono`, async () => {
      const data = { ok: true, v: 1, kind: "sequence", actors: ["Ana", "Ben", "Cleo"].map(l => ({ id: l, label: l })), messages: [{ from: "Ana", to: "Cleo", text: "grade()", type: "solid" }] }; await render(programOf("A call.", data, []));
      const r = await page.evaluate(async () => { const svg = document.querySelector(".vw-fig svg"), t = [...svg.querySelectorAll("text")].find(e => e.textContent === "grade()"), L = await import("/client/cluck/openui_views/kind-layout.js"), b = t.getBBox(), exact = (t.style.textRendering = "geometricPrecision", t.getComputedTextLength()), back = t.removeAttribute("style"), cut = [...svg.querySelectorAll(".kf-wire")][1].getAttribute("d").match(/[\d.]+/g).map(Number); return { fam: t.getAttribute("font-family"), drawn: exact, measured: L.measureText(document, "grade()", 17, L.WQ), grotesk: L.measureText(document, "grade", 17, L.WQ) + 2 * L.measureText(document, "(", 17, L.WQ), top: b.y, bottom: b.y + b.height, cut }; });
      assert.equal(r.fam, '"Geist Mono"'); assert.ok(Math.abs(r.drawn - r.measured) < .1 && r.measured - r.grotesk > 8, `drawn ${r.drawn} measured ${r.measured} Space Grotesk ${r.grotesk}`);   // read without the screen rounding of the letter widths
      assert.ok(r.cut.length === 8 && r.cut[3] <= r.top - 3.9 + .5 && r.cut[5] >= r.bottom + 3.9 - .5, `middle life line is cut around the word ${JSON.stringify(r)}`); assert.deepEqual((await page.evaluate(measureGeometry)).wordClose, []); assert.deepEqual(await page.evaluate(measureRules), []);
    });
    await step(`${width}: AC1b Sequence B geometry`, async () => {
      const idx = FIX.samples.findIndex(s => s.name === "Sequence B: three actors six messages"), prog = progs[2 + idx];
      await render(prog); const g = await page.evaluate(measureGeometry);
      assert.deepEqual(g.wordClose, [], `Sequence B words <4 from line/head: ${g.wordClose}`); assert.deepEqual(g.shortLegs, [], `Sequence B short line legs: ${g.shortLegs}`);
    });
    await step(`${width}: rules in rest and picked: corner, halo, brightness, fonts, overlaps; nothing moves when picked; planted faults are red`, async () => {
      const draw = async (spec, data, emp) => { assert.deepEqual(await page.evaluate(p => window.__render(p), programOf(spec.alt, data, emp)), [], spec.name); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); return page.evaluate(measurePlaces); };
      let n = 0, last = null;
      for (const spec of [FIX.locked.sequence, ...FIX.samples.filter(s => s.kind === "sequence")]) {
        const data = parseDiagram(spec.source); assert.equal(data.ok, true, spec.name); const labels = data.actors.map(x => x.label), once = labels.filter(l => labels.indexOf(l) === labels.lastIndexOf(l));
        const rest = await draw(spec, data, []); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} rest`); assert.deepEqual(await draw(spec, data, []), rest, `${spec.name} drawn twice`);
        for (const emp of [[once[0]], [once.at(-1), once[0]], [once[0], once[1]]]) if (emp.every(l => l && l.length <= 64) && new Set(emp).size === emp.length) { assert.deepEqual(await draw(spec, data, emp), rest, `${spec.name} moved when ${emp} is picked`); assert.deepEqual(await page.evaluate(measureRules), [], `${spec.name} ${emp}`); n++; if (emp.length === 2 && labels.length > 2) last = [spec, data, emp]; }
      }
      assert.ok(n >= 12, `${n} picked drawings`);
      for (const [fault, want] of [["pill", /^corner/], ["halo", /^no halo/], ["bright", /^same brightness/]]) { await draw(...last); await page.evaluate(plantFault, fault); const got = await page.evaluate(measureRules); assert.ok(got.some(x => want.test(x)), `planted ${fault} not found: ${got}`); }
    });
    await step(`${width}: repair rules: whole words, side lines 12 apart without a needless crossing, no start in an arrow head; planted faults are red`, async () => {
      const draw = async (data, emp, why) => { assert.deepEqual(await page.evaluate(p => window.__render(p), programOf("Repair.", data, emp)), [], why); await page.waitForSelector(".vw-fig svg", { timeout: 10000 }); await page.evaluate(() => document.fonts.ready); }, bad = [];
      let last = null;
      for (const spec of [...RED.filter(r => ["sequence"].includes(r.kind)), { name: "word that just fits stays 4 from its arrow head", src: "sequenceDiagram\n  participant A as Ana\n  participant B as Ben\n  participant C as Cy\n  B->>A: phosphorylation\n", picks: ["Ana", "Ben"] }]) {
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
    await step(`${width}: AC4 long samples (${FIX.samples.length})`, async () => {
      for (let j = 0; j < FIX.samples.length; j++) {
        const spec = FIX.samples[j], why = `${spec.name}@${width}`; await render(progs[2 + j]); const m = await page.evaluate(measureFigure); assert.equal(m.alt, spec.alt, why); assert.equal(m.role, "img", why); assert.ok(m.texts.length > 0, why); clean(m, why);
        if (spec.kind === "sequence") { const g = await page.evaluate(measureGeometry); assert.deepEqual(g.wordClose, [], `${why} words <4 from line/head: ${g.wordClose}`); assert.deepEqual(g.shortLegs, [], `${why} short line legs: ${g.shortLegs}`); }
        const sc = await page.evaluate(async () => { const ls = [...document.querySelectorAll(".vw-fig svg text")]; document.documentElement.style.fontSize = "16px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = ls.map(t => t.getBoundingClientRect().width); document.documentElement.style.fontSize = "32px"; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const b = ls.map(t => t.getBoundingClientRect().width); return { a, b }; });
        const m32 = await page.evaluate(measureFigure); await page.evaluate(() => { document.documentElement.style.fontSize = ""; }); const ratio = sc.b.reduce((x, y) => x + y, 0) / sc.a.reduce((x, y) => x + y, 0); assert.ok(sc.a.length > 0 && sc.a.every(w => w > 0) && ratio >= 1.9, `${why} growth ${ratio.toFixed(3)}`); assert.deepEqual([m32.textOverlaps, m32.wordsOutside, m32.badContrast, m32.shortFont], [[], [], [], []], `${why} at 32px`);
        const parsed = parseDiagram(spec.source); assert.equal(parsed.ok, true, why);
        const a = await page.evaluate(auditFigure, { words: specWords(spec.kind, parsed), pieRing: spec.kind === "pie", kind: spec.kind });
        assert.deepEqual(a.broken, [], `${why} broken words`); assert.deepEqual(a.collisions, [], `${why} collisions`); assert.deepEqual(a.holeBad, [], `${why} hole corners`); assert.deepEqual(a.edgeBad, [], `${why} edge (4 free)`); assert.ok(a.emptyTop <= 40 && a.emptyBottom <= 40, `${why} empty space top ${a.emptyTop} bottom ${a.emptyBottom}`);
        if (spec.kind === "sequence") { assert.equal(m.shapes.filter(s => s.tag === "rect").length, parsed.actors.length, `${why} pills`); for (const msg of parsed.messages) for (const word of msg.text.split(/\s+/)) assert.ok(m.texts.some(t => t.text.includes(word)), `${why} word ${word}`); if (spec.long) assert.ok(m.texts.filter(t => spec.long.split(/\s+/).some(w => t.text.includes(w))).length >= 2, `${why} wraps`); }
        else { assert.equal(m.shapes.filter(s => s.cls === "kf-part").length, parsed.slices.length, `${why} slices`); if (spec.equal) assert.deepEqual(m.shapes.filter(s => s.cls === "kf-part").map(s => (s.d.match(/A/g) || []).length), [2, 2], `${why} equal arcs`); }
      }
      assert.deepEqual(errs, []);
    });
    await step(`${width}: AC5 percent exact 100 only`, async () => {
      const data = vals => ({ ok: true, v: 1, kind: "pie", title: "", slices: vals.map((value, i) => ({ label: "S" + i, value })) });
      for (const [vals, want] of [[[55, 30, 15], ["55%", "30%", "15%"]], [[50, 30], ["50", "30"]], [[55.5, 44.5], ["55.5%", "44.5%"]]]) {
        for (const pick of [null, ["S0"]]) {
          await render(programOf("Percent.", data(vals), pick)); const m = await page.evaluate(measureFigure), said = cls => m.texts.filter(t => t.cls === cls).map(t => t.text); assert.deepEqual(said("kf-value"), want); assert.deepEqual(said("kf-hole"), pick ? [want[0]] : [], `${vals} hole ${pick}`);
          if (!want[0].endsWith("%")) assert.ok(m.texts.every(t => !t.text.includes("%")), `${vals} no percent`); clean(m, `percent ${vals} ${pick}`);
        }
      }
    });
    await step(`${width}: A2 title outside svg only with data.title`, async () => {
      const data = { ok: true, v: 1, kind: "pie", title: "Trips by mode", slices: [{ label: "Units", value: 55 }, { label: "Sign", value: 30 }, { label: "Moles", value: 15 }] }; await render(programOf("Points lost by mistake", data));
      const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), t = fig.querySelector(".kf-title"), cs = t && getComputedStyle(t); return { title: t?.textContent, inSvg: !!svg.querySelector(".kf-title"), before: t && svg ? !!(t.compareDocumentPosition(svg) & Node.DOCUMENT_POSITION_FOLLOWING) : false, fs: cs?.fontSize, color: cs?.color, display: cs?.display, figText: fig.textContent, svgText: svg.textContent }; });
      assert.deepEqual([r.title, r.inSvg, r.before, r.display, r.color], ["Trips by mode", false, true, "block", "rgb(207, 198, 186)"]); assert.ok(Math.abs(parseFloat(r.fs) - parseFloat(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize))) < .05); assert.equal(r.svgText.includes("Trips by mode"), false); assert.equal(r.figText.includes("Points lost by mistake"), false); assert.equal(r.figText.includes("Pie chart"), false); await render(progs[0]); assert.equal(await page.evaluate(() => document.querySelectorAll(".vw-fig .kf-title").length), 0);
    });
    await step(`${width}: pie warm grey patterns at rest`, async () => {   // the gaps are checked in kind-touch.smoke.mjs
      await render(programOf("Rest.", parseDiagram(FIX.locked.pie.source))); const r = await page.evaluate(() => {
        const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"), cs = el => getComputedStyle(el); let ground = "rgba(0, 0, 0, 0)"; for (let n = fig; n; n = n.parentElement) { const raw = cs(n).backgroundColor; if (raw && raw !== "rgba(0, 0, 0, 0)") { ground = raw; break; } }
        return { ground, marks: [...svg.querySelectorAll(".kf-part")].map(p => { const id = /url\(["']?#([^"')]+)/.exec(cs(p).fill)?.[1], pat = id && svg.querySelector("#" + id); return pat ? cs(pat.children[1]).fill : null; }) };
      });
      const contrast = r.marks.map(f => contrastOf(f, r.ground)); assert.equal(r.marks.length, 3); assert.equal(new Set(r.marks).size, 3); assert.ok(contrast.every(c => c >= 3), JSON.stringify([r, contrast]));
    });
    await step(`${width}: amber rule`, async () => {
      const seqData = parseDiagram(FIX.locked.sequence.source), pieData = parseDiagram(FIX.locked.pie.source); await render(programOf("No emphasis.", seqData, [])); let m = await page.evaluate(measureFigure); assert.equal(m.shapes.filter(s => s.tag === "rect" && s.fill === "rgb(255, 166, 62)").length, 0); await render(programOf("No emphasis.", pieData, [])); m = await page.evaluate(measureFigure); assert.equal(m.shapes.filter(s => s.fill === "rgb(255, 166, 62)").length, 0);
      const dupPie = { ok: true, v: 1, kind: "pie", title: "", slices: [{ label: "Same", value: 1 }, { label: "Same", value: 2 }, { label: "Other", value: 3 }] };
      for (const [emp, lit] of [[["Same"], null], [["Other"], 2], [["Nope"], null], [["Nope", "Other"], 2], [["Other", "Other"], 2]]) { await render(programOf("Dup pie.", dupPie, emp)); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".vw-fig svg *")].filter(e => !e.closest("defs") && getComputedStyle(e).fill === "rgb(255, 166, 62)").map(e => [e.getAttribute("class"), +e.dataset.part])), lit == null ? [] : [["kf-part", lit], ["kf-swatch", lit]], `pie ${emp}`); }
      const dupSeq = { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "Same" }, { id: "n1", label: "Same" }, { id: "n2", label: "Other" }], messages: [{ from: "n0", to: "n2", text: "hi", type: "solid" }] };
      for (const [emp, want] of [[["Same"], 0], [["n2"], 1], [["Other"], 1], [["n1"], 1], [["Nope"], 0]]) { await render(programOf("Dup sequence.", dupSeq, emp)); assert.equal(await page.evaluate(() => document.querySelectorAll('.vw-fig svg rect[fill="var(--fig2-acc)"]').length), want, `seq ${emp}`); }
    });
    await step(`${width}: alt/injection text only; bad data/overcap; lazy; flag off`, async () => {
      const label = "<img src=x onerror=1>", seq = { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label }, { id: "n1", label: "Bob" }], messages: [{ from: "n0", to: "n1", text: label, type: "solid" }] }, pie = { ok: true, v: 1, kind: "pie", title: "Injection", slices: [{ label, value: 2 }, { label: "Other", value: 3 }] };
      for (const [kind, data, alt] of [["seq", seq, "Injection sequence."], ["pie", pie, "Injection pie."]]) { await render(programOf(alt, data)); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), svg = fig.querySelector("svg"); return { alt: fig.getAttribute("aria-label"), role: fig.getAttribute("role"), text: [...svg.querySelectorAll("text")].map(t => t.textContent).join(" "), imgs: fig.querySelectorAll("img").length }; }); assert.deepEqual([r.alt, r.role, r.imgs], [alt, "img", 0]); assert.ok(r.text.replace(/\s+/g, "").includes(label.replace(/\s+/g, "")), `${kind} label`); }
      const seqBad = [{}, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }] }, { ok: true, v: 1, kind: "sequence", actors: "x", messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [], messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }], messages: [{ from: "n0", to: "nope", text: "hi", type: "solid" }] }, { ok: true, v: 1, kind: "sequence", actors: Array.from({ length: 50 }, (_, i) => ({ id: `n${i}`, label: `A${i}` })), messages: [] }, { ok: true, v: 1, kind: "sequence", actors: Array.from({ length: 4 }, (_, i) => ({ id: `n${i}`, label: `A${i}` })), messages: [] }, { ok: true, v: 1, kind: "sequence", actors: [{ id: "n0", label: "A" }, { id: "n1", label: "B" }], messages: Array.from({ length: 7 }, () => ({ from: "n0", to: "n1", text: "x", type: "solid" })) }];
      const pieBad = [{}, { ok: true, v: 1, kind: "pie", title: "T" }, { ok: true, v: 1, kind: "pie", title: 5, slices: [{ label: "A", value: 1 }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: "x" }, { ok: true, v: 1, kind: "pie", title: "T", slices: [] }, { ok: true, v: 1, kind: "pie", title: "T", slices: [{ label: "A", value: "3" }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: [{ label: "A", value: -1 }, { label: "B", value: 2 }] }, { ok: true, v: 1, kind: "pie", title: "T", slices: Array.from({ length: 50 }, (_, i) => ({ label: `S${i}`, value: 1 })) }, { ok: true, v: 1, kind: "pie", title: "T", slices: Array.from({ length: 6 }, (_, i) => ({ label: `S${i}`, value: 1 })) }];
      for (const [kind, arr, alt] of [["seq", seqBad, "Bad sequence."], ["pie", pieBad, "Bad pie."]]) for (const data of arr) { const prog = `root = View([bad, sib])\nbad = Diagram("", ${JSON.stringify(alt)}, null, ${JSON.stringify(data)})\nsib = Text("Sibling still here.")`; assert.deepEqual(await page.evaluate(p => window.__render(p), prog), [], kind); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const r = await page.evaluate(() => { const fig = document.querySelector(".vw-fig"), cap = fig?.querySelector("figcaption"); return { role: fig?.getAttribute("role"), alt: fig?.getAttribute("aria-label"), cap: cap?.textContent, svg: fig?.querySelectorAll("svg").length, sibling: document.querySelector(".vw")?.textContent.includes("Sibling still here.") }; }); assert.deepEqual(r, { role: "img", alt, cap: alt, svg: 0, sibling: true }); }
      if (width === 390) {
        const off = runGate(Object.values(FIX.locked).map(c => ({ kind: "diagram", source: c.source, alt: c.alt, emphasis: c.emphasis })), false); for (const o of off) assert.ok(!o.text.includes("Diagram(") && !o.text.includes("sequenceDiagram") && !o.text.includes("pie"));
        const fresh = async program => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p = await c.newPage(), reqs = []; p.on("request", r => { const m = /\/openui_views\/(kind-[^/]+\.js)$/.exec(new URL(r.url()).pathname); if (m) reqs.push(m[1]); }); await p.route(BASE + "/__kind_test__.html", r => r.fulfill({ contentType: "text/html", body: PAGE })); await p.goto(BASE + "/__kind_test__.html"); await p.waitForFunction(() => window.__ready === true, null, { timeout: 10000 }); assert.deepEqual(await p.evaluate(x => window.__render(x), program), []); for (let i = 0; i < 4; i++) await p.evaluate(() => new Promise(r => requestAnimationFrame(r))); await c.close(); return reqs; };
        assert.deepEqual(await fresh(`root = View([t])\nt = Text("No diagram here.")`), []);
        const sr = await fresh(programOf("Seq only.", parseDiagram(FIX.samples[0].source), null)), pr = await fresh(programOf("Pie only.", parseDiagram(FIX.samples[6].source), null)); assert.ok(sr.includes("kind-seq.js") && !["kind-pie.js", "kind-flow.js", "kind-state.js"].some(x => sr.includes(x)), `seq ${sr}`); assert.ok(pr.includes("kind-pie.js") && !["kind-seq.js", "kind-flow.js", "kind-state.js"].some(x => pr.includes(x)), `pie ${pr}`);
        const items = Object.values(FIX.overCap).map(source => ({ kind: "diagram", source, alt: "Over cap." })); for (const r of runGate(items, true)) assert.ok(!r.text.includes("Diagram(") && r.log.some(x => String(x).includes("too_big")));
      }
      assert.deepEqual(errs, []);
    });
    await ctx.close();
  }
} finally { await browser.close(); server.kill(); }
console.log(failures ? `${failures} FAIL` : "all ok"); process.exit(failures ? 1 : 0);
