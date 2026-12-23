// kind-flow.js — Flowchart drawing, Dec 23 mock look: diamond and boxes rx14, soft wires with open arrow heads,
// one amber (asked), one pattern (next to it), white way edges. Text nodes only; null = alt fallback.
import { layout, E, measureText, softPath, arrowPath, wire, head, label, patternDef, pickTwo, wayEdges, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420;

function tryRefFrame(data, doc, scene) {
  if (!scene || data.nodes.length !== 4 || data.edges.length !== 4) return null;
  const dias = data.nodes.filter(n => n.shape === "diamond"); if (dias.length !== 1) return null;
  const d = dias[0], byId = new Map(data.nodes.map(n => [n.id, n])), out = id => data.edges.filter(e => e.from === id), inc = id => data.edges.filter(e => e.to === id);
  if (inc(d.id).length || out(d.id).length !== 2) return null;
  const do0 = out(d.id), u = byId.get(do0[0].to), f = byId.get(do0[1].to);
  if (!u || !f || u === f || u.shape === "diamond" || f.shape === "diamond" || u.id === d.id || f.id === d.id) return null;
  const rest = data.nodes.filter(n => n !== d && n !== u && n !== f); if (rest.length !== 1) return null;
  const q = rest[0];
  const has = (a, b) => data.edges.some(e => e.from === a && e.to === b);
  if (!has(u.id, q.id) || !has(f.id, q.id) || inc(d.id).length || inc(u.id).length !== 1 || inc(f.id).length !== 1 || out(u.id).length !== 1 || out(f.id).length !== 1 || inc(q.id).length !== 2 || out(q.id).length) return null;
  if (new Set([d.id, u.id, f.id, q.id]).size !== 4) return null;
  const spec = [{ n: d, x: 146, y: 42, w: 210, h: 70 }, { n: u, x: 146, y: 142, w: 176, h: 44 }, { n: f, x: 356, y: 142, w: 120, h: 44 }, { n: q, x: 146, y: 236, w: 176, h: 48 }];
  for (const s of spec) if (/[\n\r]/.test(s.n.label) || measureText(doc, s.n.label, 18, 560) > s.w - (s.n === d ? 30 : 20)) return null;
  const eIdx = (a, b) => data.edges.findIndex(e => e.from === a && e.to === b), eL = (a, b) => (data.edges[eIdx(a, b)] || {}).label || "";
  const du = eL(d.id, u.id), df = eL(d.id, f.id);
  if (eL(u.id, q.id) || eL(f.id, q.id)) return null;
  if ([du, df].some(s => /[\n\r]/.test(s) || measureText(doc, s, 17, 450) > 120)) return null;
  return {
    H: 262,
    nodes: spec.map(s => ({ ...s, shape: s.n.shape })),
    edges: [
      { raw: eIdx(d.id, u.id), pts: [[146, 86], [146, 114]], label: du, lx: 160, ly: 105, anchor: "start" },
      { raw: eIdx(u.id, q.id), pts: [[146, 170], [146, 206]], label: "" },
      { raw: eIdx(d.id, f.id), pts: [[260, 42], [356, 42], [356, 114]], label: df, lx: 300, ly: 33, anchor: "middle" },
      { raw: eIdx(f.id, q.id), pts: [[356, 170], [356, 236], [241, 236]], label: "" }
    ]
  };
}

function nodeMark(doc, n, on, nr, pid) {
  const fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box, g = E(doc, "g");
  if (n.shape === "diamond") {
    g.appendChild(E(doc, "path", { d: `M${r2(n.x)} ${r2(n.y - n.h / 2)}L${r2(n.x + n.w / 2)} ${r2(n.y)}L${r2(n.x)} ${r2(n.y + n.h / 2)}L${r2(n.x - n.w / 2)} ${r2(n.y)}Z`, fill, stroke: fill, "stroke-width": 8, "stroke-linejoin": "round" }));
  } else g.appendChild(E(doc, "rect", { x: r2(n.x - n.w / 2), y: r2(n.y - n.h / 2), width: n.w, height: n.h, rx: 14, fill }));
  return g;
}

export default async function drawFlow(data, host, emphasis) {
  const scene = layout(data, "flowchart", emphasis); if (!scene) return null;
  await awaitFonts(host);
  const doc = host.ownerDocument, { one, near } = pickTwo(data.nodes, emphasis), way = one != null && near != null ? wayEdges(data.nodes, data.edges, near, one) : new Set();
  const ref = tryRefFrame(data, doc, scene);
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${ref ? ref.H : scene.h}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "flowchart" });
  let pid = null;
  if (near != null) { const p = patternDef(doc, "flowchart"); svg.appendChild(p.defs); pid = p.id; }
  if (ref) {
    for (const e of ref.edges) {
      const isWay = way.has(e.raw), color = isWay ? TOK.w : one != null ? TOK.line : TOK.m;
      svg.appendChild(wire(doc, softPath(e.pts), color));
      svg.appendChild(head(doc, arrowPath(e.pts), color));
      if (e.label) svg.appendChild(label(doc, e.label, e.lx, e.ly, { size: 17, weight: isWay ? 650 : 450, fill: isWay ? TOK.w : TOK.m, anchor: e.anchor, cls: "kf-word" }));
    }
    for (const n of ref.nodes) {
      const on = n.n.id === one, nr = n.n.id === near;
      svg.appendChild(nodeMark(doc, n, on, nr, pid));
      svg.appendChild(label(doc, n.n.label, n.x, n.y + 6.3, { size: 18, weight: on || nr ? 650 : 560, fill: on ? TOK.ink : nr ? TOK.twoW : TOK.w, anchor: "middle", cls: "kf-name" }));
    }
  } else {
    scene.edges.forEach((e, i) => {
      const isWay = way.has(i), color = isWay ? TOK.w : one != null ? TOK.line : TOK.m;
      svg.appendChild(wire(doc, softPath(e.pts), color, e.style === "dotted" ? "8 8" : null));
      if (e.arrow !== false) svg.appendChild(head(doc, arrowPath(e.pts), color));
      if (e.labelBox) e.labelBox.lines.forEach((line, k) => svg.appendChild(label(doc, line, e.labelBox.x, e.labelBox.y + 16.3 + k * 20, { size: 17, weight: isWay ? 650 : 450, fill: isWay ? TOK.w : TOK.m, cls: "kf-word" })));
    });
    for (const n of scene.nodes) {
      const on = n.id === one, nr = n.id === near;
      svg.appendChild(nodeMark(doc, { x: n.cx, y: n.cy, w: n.w, h: n.h, shape: n.shape }, on, nr, pid));
      n.lines.forEach((line, k) => svg.appendChild(label(doc, line, n.cx, n.cy + 6.3 + (k - (n.lines.length - 1) / 2) * 26, { size: 18, weight: on || nr ? 650 : 560, fill: on ? TOK.ink : nr ? TOK.twoW : TOK.w, anchor: "middle", cls: "kf-name" })));
    }
  }
  svg._figW = W; return svg;
}
