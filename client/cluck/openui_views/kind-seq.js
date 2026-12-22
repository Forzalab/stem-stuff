// kind-seq.js — sequence diagram drawing: actors on top, dotted life lines, messages top to bottom (dotted = answer), no notes.
// 20 units = 1rem, canvas 420 units wide (21rem), max 640 tall (32rem). Text nodes only; null = alt fallback.
import { E, TXT, textW, wrapLabel, pickEmphasis, nodeTexts } from "./kind-layout.js";
import { V6C, v6Text, v6Path, v6Line, v6Wrap } from "./views.js";
const W = 420, MAXH = 640, M = 26, TOP = 20, FS = 20, LH = 25, MLH = 27, PADY = 13, LOOPW = 24, LOOPH = 14;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function headPath(tx, ty, ux, uy) {
  const nx = -uy, ny = ux, bx = tx - ux * 8, by = ty - uy * 8;
  return `M${(bx + nx * 5.5).toFixed(2)} ${(by + ny * 5.5).toFixed(2)} L${tx.toFixed(2)} ${ty.toFixed(2)} L${(bx - nx * 5.5).toFixed(2)} ${(by - ny * 5.5).toFixed(2)}`;
}
function drawSeqOld(data, host, emphasis) {
  if (!data || typeof data !== "object" || data.kind !== "sequence" || !Array.isArray(data.actors) || !Array.isArray(data.messages)) return null;
  const actors = data.actors, msgs = data.messages;
  if (actors.length < 1 || actors.length > 3 || msgs.length > 6) return null;
  const ids = new Map(), labels = [];
  for (const a of actors) {
    if (!a || typeof a !== "object" || typeof a.id !== "string" || !a.id || ids.has(a.id) || typeof a.label !== "string" || !a.label.trim()) return null;
    ids.set(a.id, ids.size); labels.push(a.label);
  }
  for (const m of msgs) {
    if (!m || typeof m !== "object" || !ids.has(m.from) || !ids.has(m.to) || typeof m.text !== "string" || (m.type != null && typeof m.type !== "string")) return null;
  }
  const litId = pickEmphasis(actors, emphasis), n = actors.length, colW = (W - 2 * M) / n;
  const nodes = actors.map((a, i) => {
    const maxLine = colW - 32, lines = wrapLabel(a.label, FS, maxLine);
    if (lines.some(l => textW(l, FS) > maxLine + 0.01)) return null;
    return { id: a.id, label: a.label, lines, cx: M + colW * (i + 0.5), w: Math.min(colW - 8, Math.max(56, Math.ceil(Math.max(...lines.map(l => textW(l, FS))) + 24))) };
  });
  if (nodes.some(n => !n)) return null;
  const aw = Math.max(...nodes.map(n => (n.lines.length - 1) * LH + FS + 2 * PADY)), ah = Math.max(44, aw);
  for (const nd of nodes) { nd.cy = TOP + ah / 2; nd.h = ah; nd.fs = FS; nd.r = 12; }
  let y = TOP + ah + 24; const rows = [];
  for (const m of msgs) {
    const fi = ids.get(m.from), ti = ids.get(m.to), xf = nodes[fi].cx, xt = nodes[ti].cx, self = fi === ti, type = m.type === "dotted" ? "dotted" : "solid";
    if (!m.text) { const y0 = y, row = { fi, ti, xf, xt, self, type, lines: [], box: null, y0 }; rows.push(row); y = y0 + (self ? LOOPH : 0) + 24; continue; }
    const lines = wrapLabel(m.text, FS, W - 2 * M - 16);
    if (lines.some(l => textW(l, FS) > W - 2 * M - 16)) return null;
    const lw = Math.max(...lines.map(l => textW(l, FS))), lh = (lines.length - 1) * MLH + 24;
    let cx = self ? nodes[fi].cx + (nodes[fi].cx + LOOPW <= W - 4 ? LOOPW / 2 : -LOOPW / 2) : (xf + xt) / 2;
    cx = clamp(cx, M + lw / 2, W - M - lw / 2);
    const box = { x: cx - lw / 2, y, w: lw, h: lh, cx }, y0 = y + lh + 12;
    rows.push({ fi, ti, xf, xt, self, type, lines, box, y0 });
    y = y0 + (self ? LOOPH : 0) + 22;
  }
  const contentBottom = rows.length ? Math.max(...rows.map(r => r.y0 + (r.self ? LOOPH : 0))) : TOP + ah;
  const H = Math.ceil(Math.max(TOP + ah + 56, contentBottom + M));
  if (H > MAXH) return null;
  const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  const lifeTop = TOP + ah, lifeBottom = H - M;
  for (const nd of nodes) {
    const cuts = [];
    for (const r of rows) if (r.box && nd.cx >= r.box.x - 4 && nd.cx <= r.box.x + r.box.w + 4) cuts.push([r.box.y - 4, r.box.y + r.box.h + 4]);
    cuts.sort((a, b) => a[0] - b[0]);
    let at = lifeTop;
    for (const [a, b] of cuts) { if (a > at) svg.appendChild(E(doc, "path", { class: "kf-life", d: `M${nd.cx.toFixed(2)} ${at.toFixed(2)} L${nd.cx.toFixed(2)} ${a.toFixed(2)}`, "stroke-width": 2, "stroke-dasharray": "1 8" })); at = Math.max(at, b); }
    if (at < lifeBottom) svg.appendChild(E(doc, "path", { class: "kf-life", d: `M${nd.cx.toFixed(2)} ${at.toFixed(2)} L${nd.cx.toFixed(2)} ${lifeBottom.toFixed(2)}`, "stroke-width": 2, "stroke-dasharray": "1 8" }));
  }
  for (const r of rows) {
    const g = E(doc, "g", { class: "kf-edge-g ks-msg-g", "data-type": r.type, "data-self": r.self ? "1" : "0" });
    let d, hx, hy, hu;
    if (r.self) {
      const x = r.xf, dir = x + LOOPW <= W - 4 ? 1 : -1, xo = x + dir * LOOPW, y1 = r.y0 + LOOPH;
      d = `M${x.toFixed(2)} ${r.y0.toFixed(2)} L${xo.toFixed(2)} ${r.y0.toFixed(2)} L${xo.toFixed(2)} ${y1.toFixed(2)} L${x.toFixed(2)} ${y1.toFixed(2)}`; hx = x; hy = y1; hu = -dir;
    } else { d = `M${r.xf.toFixed(2)} ${r.y0.toFixed(2)} L${r.xt.toFixed(2)} ${r.y0.toFixed(2)}`; hx = r.xt; hy = r.y0; hu = r.xt > r.xf ? 1 : -1; }
    const pa = { class: "kf-edge", d, "stroke-width": 2 }; if (r.type === "dotted") pa["stroke-dasharray"] = "2 9";
    g.appendChild(E(doc, "path", pa));
    g.appendChild(E(doc, "path", { class: "kf-head open", d: headPath(hx, hy, hu, 0), "stroke-width": 2 }));
    if (r.box) r.lines.forEach((line, i) => g.appendChild(TXT(doc, { class: "kf-text ks-msg", x: r.box.cx, y: r.box.y + 12 + i * MLH, "font-size": FS, "font-weight": 530, "text-anchor": "middle", "dominant-baseline": "central" }, line)));
    svg.appendChild(g);
  }
  for (const nd of nodes) {
    const lit = nd.id === litId, g = E(doc, "g", { class: "kf-node" + (lit ? " lit" : "") });
    g.appendChild(E(doc, "rect", { class: `kf-shape ${lit ? "lit" : "plain"}`, x: nd.cx - nd.w / 2, y: TOP, width: nd.w, height: nd.h, rx: nd.r }));
    for (const tx of nodeTexts(doc, nd, lit, lit)) g.appendChild(tx);
    svg.appendChild(g);
  }
  svg._figW = W; return svg;
}
const drawSeqV6 = (() => {
const W = 420, TOP = 6, PILL_W = 104, PILL_MIN_H = 38, LIFE_TOP_GAP = 7, MSG_TOP_GAP = 45, ROW_STEP = 47, LINE_STEP = 22, LOOPW = 24, LOOPH = 14;
const K = "#120e0b"; // mock spur-cluck-v6.html line 6: --k
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const arrowPath = (x, y, dir) => `M${x - dir * 7} ${y - 6}l${dir * 7} 6 ${-dir * 7} 6`; function drawSeq(data, host, emphasis) { if (!data || typeof data !== "object" || data.kind !== "sequence" || !Array.isArray(data.actors) || !Array.isArray(data.messages)) return null; const actors = data.actors, msgs = data.messages;
  if (actors.length < 1 || actors.length > 3 || msgs.length > 6) return null; const ids = new Map(); for (const a of actors) { if (!a || typeof a !== "object" || typeof a.id !== "string" || !a.id || ids.has(a.id) || typeof a.label !== "string" || !a.label.trim()) return null;
    ids.set(a.id, ids.size); } for (const m of msgs) { if (!m || typeof m !== "object" || !ids.has(m.from) || !ids.has(m.to) || typeof m.text !== "string" || (m.type != null && typeof m.type !== "string")) return null;
  } const litId = pickEmphasis(actors, emphasis), n = actors.length; const centers = n === 1 ? [W / 2] : actors.map((_, i) => 62 + i * (296 / (n - 1))); const wrapped = actors.map(a => v6Wrap(a.label, 16, PILL_W - 20));
  const ah = Math.max(PILL_MIN_H, ...wrapped.map(lines => PILL_MIN_H + (lines.length - 1) * LINE_STEP)); const nodes = actors.map((a, i) => ({ id: a.id, label: a.label, lines: wrapped[i], cx: centers[i], lit: a.id === litId, h: ah })); const lifeTop = TOP + ah + LIFE_TOP_GAP; let y = TOP + ah + MSG_TOP_GAP, lastY = lifeTop;
  const rows = []; for (const m of msgs) { const fi = ids.get(m.from), ti = ids.get(m.to), xf = nodes[fi].cx, xt = nodes[ti].cx, self = fi === ti, dotted = m.type === "dotted"; if (!m.text) {
      const row = { fi, ti, xf, xt, self, dotted, lines: [], y, y0: y }; rows.push(row); lastY = y; y += self ? LOOPH + 28 : ROW_STEP; continue; } const dir = self ? (xf + LOOPW <= W - 4 ? 1 : -1) : (xt >= xf ? 1 : -1);
    const span = self ? 120 : Math.max(40, Math.abs(xt - xf) - 8); const lines = v6Wrap(m.text, 16, span); const lw = Math.max(...lines.map(l => textW(l, 16))); let cx = self ? xf + dir * LOOPW / 2 : (xf + xt) / 2;
    cx = Math.max(26 + lw / 2, Math.min(W - 26 - lw / 2, cx)); rows.push({ fi, ti, xf, xt, self, dotted, dir, lines, cx, y, y0: y }); lastY = y + (self ? LOOPH : 0); y += ROW_STEP + (lines.length - 1) * LINE_STEP + (self ? LOOPH : 0);
  } const H = Math.ceil(Math.max(248, lastY + 18)); const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "sequence" }); nodes.forEach((nd, ai) => {
    const tone = nd.lit ? V6C.A : V6C.F, tfill = nd.lit ? K : V6C.W; svg.appendChild(E(doc, "rect", { class: "v6-pill", "data-actor": ai, x: nd.cx - PILL_W / 2, y: TOP, width: PILL_W, height: ah, rx: 14, fill: tone })); nd.lines.forEach((line, i) => svg.appendChild(v6Text(doc, nd.cx, TOP + ah / 2 + 6 + (i - (nd.lines.length - 1) / 2) * LINE_STEP, line, 16, tfill))); svg.appendChild(v6Path(doc, `M${nd.cx} ${lifeTop}L${nd.cx} ${H - 9}`, G, 1, "1 7"));
  }); for (const r of rows) { if (r.self) { const x = r.xf, xo = x + r.dir * LOOPW, y1 = r.y + LOOPH;
      const d = `M${x} ${r.y}L${xo} ${r.y}L${xo} ${y1}L${x} ${y1}`; svg.appendChild(v6Path(doc, d, V6C.M, 2, r.dotted ? "10 8" : "")); svg.appendChild(v6Path(doc, arrowPath(x, y1, -r.dir), V6C.M, 2)); } else {
      svg.appendChild(v6Line(doc, r.xf, r.y, r.xt, r.y, V6C.M, 2, r.dotted ? "10 8" : "")); svg.appendChild(v6Path(doc, arrowPath(r.xt, r.y, r.dir), V6C.M, 2)); } r.lines.forEach((line, i) => svg.appendChild(v6Text(doc, r.cx, r.y - 11 - (r.lines.length - 1 - i) * LINE_STEP, line, 16, V6C.W)));
  } svg._figW = W; return svg; }
return drawSeq;
})();
export default drawSeqV6;
