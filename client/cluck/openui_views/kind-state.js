// kind-state.js — State drawing, Dec 23 mock look: start/end rings, named boxes rx14, soft wires with open
// arrow heads, one amber (asked), one pattern (next to it), white way edges. Null = alt fallback.
import { layout, E, measureText, softPath, arrowPath, wire, head, nameWords, lineWord, boxWords, WP, CORNER, patternDef, pickTwo, wayEdges, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420;

function tryRefFrame(data, doc, scene) {
  if (!scene || data.nodes.length !== 6 || data.edges.length !== 5) return null;
  const marks = data.nodes.filter(n => n.type === "start" || n.type === "end");
  const start = marks.find(n => n.type === "start"), end = marks.find(n => n.type === "end");
  if (!start || !end || marks.length !== 2) return null;
  const byId = new Map(data.nodes.map(n => [n.id, n])), out = id => data.edges.filter(e => e.from === id), inc = id => data.edges.filter(e => e.to === id);
  if (inc(start.id).length || out(start.id).length !== 1 || inc(end.id).length !== 1 || out(end.id).length) return null;
  const A = byId.get(out(start.id)[0].to), B = A && byId.get((out(A.id)[0] || {}).to);
  if (!A || A.type !== "plain" || inc(A.id).length !== 1 || out(A.id).length !== 1 || !B || B.type !== "plain" || inc(B.id).length !== 1 || out(B.id).length !== 2) return null;
  const kids = out(B.id).map(e => byId.get(e.to));
  if (kids.some(n => !n || n.type !== "plain") || kids[0].id === kids[1].id) return null;
  const C = kids.find(n => out(n.id).length === 1 && out(n.id)[0].to === end.id && inc(n.id).length === 1), D = kids.find(n => n !== C);
  if (!C || !D || out(D.id).length || inc(D.id).length !== 1 || new Set([A.id, B.id, C.id, D.id, start.id, end.id]).size !== 6) return null;
  const nodes = [
    { id: start.id, label: "", type: "start", x: 14, y: 30 },
    { id: A.id, label: A.label, x: 110, y: 30, w: 108, h: 48 },
    { id: B.id, label: B.label, x: 296, y: 30, w: 150, h: 48 },
    { id: C.id, label: C.label, x: 100, y: 146, w: 144, h: 48 },
    { id: D.id, label: D.label, x: 326, y: 146, w: 180, h: 48 },
    { id: end.id, label: "", type: "end", x: 100, y: 226 }
  ];
  for (const n of nodes.slice(1, 5)) if (/[\n\r]/.test(n.label) || measureText(doc, n.label, 18, WP) > n.w - 16) return null;
  const eIdx = (f, t) => data.edges.findIndex(e => e.from === f && e.to === t), eL = (f, t) => (data.edges[eIdx(f, t)] || {}).label || "";
  const pairs = [[start.id, A.id], [A.id, B.id], [B.id, C.id], [B.id, D.id], [C.id, end.id]];
  if (pairs.some(([f, t]) => eIdx(f, t) < 0)) return null;
  // the frame draws a word on the two branch lines only: a source with a word on another line takes the general path
  if ([eL(start.id, A.id), eL(A.id, B.id), eL(C.id, end.id)].some(Boolean)) return null;
  const wordW = s => measureText(doc, s, 17, WP) + 0.4 * s.length;   // Chrome 141 draws wider than it measures
  if ([eL(B.id, C.id), eL(B.id, D.id)].some(s => /[\n\r]/.test(s) || wordW(s) > 120)) return null;
  if (wordW(eL(B.id, D.id)) > W - 350) return null;   // the second word starts at x 350 and must end inside the frame
  const edges = [
    { raw: eIdx(start.id, A.id), pts: [[28, 30], [50, 30]], label: "" },
    { raw: eIdx(A.id, B.id), pts: [[170, 30], [215, 30]], label: "" },
    { raw: eIdx(B.id, C.id), pts: [[254, 60], [254, 88], [100, 88], [100, 116]], label: eL(B.id, C.id), lx: 177, ly: 80, anchor: "middle" },
    { raw: eIdx(B.id, D.id), pts: [[338, 60], [338, 116]], label: eL(B.id, D.id), lx: 350, ly: 93, anchor: "start" },
    { raw: eIdx(C.id, end.id), pts: [[100, 176], [100, 207]], label: "" }
  ];
  return { H: 246, nodes, edges };
}

function drawRing(doc, n) {
  const g = E(doc, "g");
  g.appendChild(E(doc, "circle", { cx: n.x, cy: n.y, r: 12, fill: TOK.panel }));
  g.appendChild(E(doc, "circle", { cx: n.x, cy: n.y, r: 6.1, fill: TOK.panel, stroke: TOK.m, "stroke-width": 5 }));
  if (n.type === "end") g.appendChild(E(doc, "circle", { cx: n.x, cy: n.y, r: 13, fill: "none", stroke: TOK.m, "stroke-width": 2 }));
  return g;
}

export default async function drawState(data, host, emphasis) {
  await awaitFonts(host);
  const doc = host.ownerDocument, scene = layout(data, "state", doc); if (!scene) return null;
  const { one, near } = pickTwo(data.nodes, emphasis), way = one != null && near != null ? wayEdges(data.nodes, data.edges, near, one) : new Set();
  const ref = tryRefFrame(data, doc, scene);
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${ref ? ref.H : scene.h}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "state" });
  let pid = null;
  if (near != null) { const p = patternDef(doc, "state"); svg.appendChild(p.defs); pid = p.id; }
  const paint = { one, near, pid, way };
  if (ref) {
    for (const e of ref.edges) {
      const isWay = way.has(e.raw), color = isWay ? TOK.w : one != null ? TOK.line : TOK.m;
      svg.appendChild(wire(doc, softPath(e.pts), color));
      svg.appendChild(head(doc, arrowPath(e.pts), color));
      if (e.label) svg.appendChild(lineWord(doc, e.label, e.lx, e.ly, isWay, one != null, e.anchor));
    }
    for (const n of ref.nodes) {
      if (n.type === "start" || n.type === "end") { svg.appendChild(drawRing(doc, n)); continue; }
      const on = n.id === one, nr = n.id === near, fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box;
      svg.appendChild(E(doc, "rect", { x: r2(n.x - n.w / 2), y: r2(n.y - n.h / 2), width: n.w, height: n.h, rx: CORNER, fill }));
      svg.append(...nameWords(doc, [n.label], n.x, n.y, 26, on ? "one" : nr ? "near" : ""));
    }
  } else {
    scene.edges.forEach((e, i) => {
      const isWay = way.has(i), color = isWay ? TOK.w : one != null ? TOK.line : TOK.m;
      svg.appendChild(wire(doc, softPath(e.pts), color));
      svg.appendChild(head(doc, arrowPath(e.pts), color));
      if (e.labelBox) svg.append(...boxWords(doc, e.labelBox, isWay, one != null));
    });
    for (const n of scene.nodes) {
      if (n.isMark) { svg.appendChild(drawRing(doc, { x: n.cx, y: n.cy, type: n.type })); continue; }
      const on = n.id === one, nr = n.id === near, fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box;
      svg.appendChild(E(doc, "rect", { x: r2(n.cx - n.w / 2), y: r2(n.cy - n.h / 2), width: n.w, height: n.h, rx: CORNER, fill }));
      svg.append(...nameWords(doc, n.lines, n.cx, n.cy, 26, on ? "one" : nr ? "near" : "", TOK.w, n.fs));
    }
  }
  svg._figW = W; return svg;
}
