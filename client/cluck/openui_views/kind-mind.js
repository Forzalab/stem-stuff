// kind-mind.js — mindmap drawing: indented tree, root at left, grey fills (given root, plain branches), no arrow heads; null = alt fallback.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Text nodes only.
import { E, textW, wrapLabel, pickEmphasis, nodeTexts } from "./kind-layout.js";
import { V6C, v6Text, v6Bold, v6Path, v6Line, v6Dot, v6Box, v6Wrap } from "./views.js";
const W = 420, MAXH = 640, M = 26, TOP = 20, BOTTOM = 20, FS = 20, LH = 25, INDENT = 26, VGAP = 12;
const STYLE = { root: { px: 16, py: 14, minW: 108, rx: 15, maxText: 220 }, node: { px: 12, py: 10, minW: 56, rx: 9, maxText: 180 } };
function treeOf(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "mindmap") return null;
  const seen = new Set(); let n = 0;
  const walk = (raw, depth) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || seen.has(raw)) return null;
    seen.add(raw); if (++n > 7) return null;
    if (typeof raw.label !== "string" || !raw.label.trim() || !Array.isArray(raw.children)) return null;
    const children = [];
    for (const ch of raw.children) { const c = walk(ch, depth + 1); if (!c) return null; children.push(c); }
    return { label: raw.label, depth, children };
  };
  return walk(data.root, 0);
}
function drawMindOld(data, host, emphasis) {
  const root = treeOf(data); if (!root) return null;
  const all = [];
  const place = n => {
    const st = n.depth === 0 ? STYLE.root : STYLE.node, x = M + n.depth * INDENT, avail = W - M - x;
    const maxText = Math.min(st.maxText, avail - 2 * st.px - 4);
    if (maxText < 40) return null;
    const lines = wrapLabel(n.label, FS, maxText);
    if (lines.some(l => textW(l, FS) > maxText + 0.01)) return null;
    const tw = Math.max(...lines.map(l => textW(l, FS))), w = Math.ceil(Math.max(st.minW, tw + 2 * st.px + 4));
    if (w > avail) return null;
    Object.assign(n, { x, w, h: Math.ceil(FS + (lines.length - 1) * LH + 2 * st.py), lines, rx: st.rx, index: all.length });
    all.push(n);
    for (const c of n.children) if (!place(c)) return null;
    return n;
  };
  if (!place(root)) return null;
  let cursor = TOP;
  const rows = n => { n.y = cursor; cursor += n.h + VGAP; for (const c of n.children) rows(c); };
  rows(root);
  const H = Math.ceil(cursor - VGAP + BOTTOM);
  if (H > MAXH) return null;
  const flat = [];
  const collect = n => { flat.push({ id: n.label, label: n.label }); for (const c of n.children) collect(c); };
  collect(root);
  const litLabel = pickEmphasis(flat, emphasis), doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  const edges = n => {
    if (!n.children.length) return;
    const tx = n.x + 13, y0 = n.y + n.h, last = n.children.at(-1), y1 = last.y + last.h / 2;
    svg.appendChild(E(doc, "path", { class: "kf-edge km-line", d: `M${tx.toFixed(2)} ${y0.toFixed(2)} L${tx.toFixed(2)} ${y1.toFixed(2)}`, "stroke-width": 2 }));
    for (const c of n.children) {
      const cy = c.y + c.h / 2;
      svg.appendChild(E(doc, "path", { class: "kf-edge km-line", d: `M${tx.toFixed(2)} ${cy.toFixed(2)} L${c.x.toFixed(2)} ${cy.toFixed(2)}`, "stroke-width": 2 }));
      edges(c);
    }
  };
  edges(root);
  for (const n of all) {
    const lit = litLabel != null && n.label === litLabel, tone = lit ? "lit" : n.depth === 0 ? "given" : "plain";
    const g = E(doc, "g", { class: "kf-node km-node" + (n.depth === 0 ? " km-root" : "") + (lit ? " lit" : ""), "data-depth": n.depth, "data-node": n.index });
    g.appendChild(E(doc, "rect", { class: `kf-shape ${tone}`, x: n.x, y: n.y, width: n.w, height: n.h, rx: n.rx }));
    for (const t of nodeTexts(doc, { lines: n.lines, cx: n.x + n.w / 2, cy: n.y + n.h / 2, fs: FS }, lit, tone !== "plain")) g.appendChild(t);
    svg.appendChild(g);
  }
  svg._figW = W; return svg;
}
const drawMindV6 = (() => {
const W = 420, ROOT_W = 136, BR_W = 118, K = "#120e0b", G = "#8a7d70"; // K/G: mock spur-cluck-v6.html line 6
function readTree(data) { if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "mindmap") return null; const seen = new Set(); let n = 0; const walk = raw => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || seen.has(raw)) return null; seen.add(raw); if (++n > 7) return null; if (typeof raw.label !== "string" || !raw.label.trim() || !Array.isArray(raw.children)) return null; const node = { label: raw.label, children: [] };
    for (const ch of raw.children) { const c = walk(ch); if (!c) return null; node.children.push(c); } return node; }; return walk(data.root);
} function sizeNode(n, root) { const w = root ? ROOT_W : BR_W, fs = root ? 20 : 16, minH = root ? 44 : 38, lh = root ? 27 : 22; n.lines = v6Wrap(n.label, fs, w - 20);
  n.w = w; n.fs = fs; n.h = minH + (n.lines.length - 1) * lh; n.rx = n.h / 2; n.lh = lh; n.textOff = root ? 7 : 6; } function drawMind(data, host, emphasis) { const root = readTree(data); if (!root) return null;
  const all = [], flat = []; const walkSizes = (n, d) => { n.depth = d; sizeNode(n, d === 0); all.push(n); flat.push({ id: n.label, label: n.label }); for (const c of n.children) walkSizes(c, d + 1); }; walkSizes(root, 0); root.x = 210; root.y = 0;
  const litLabel = pickEmphasis(flat, emphasis); const leaves = [], edges = [], pills = [], rootBranches = []; let minX = 210, maxX = 210, minY = -root.h / 2, maxY = root.h / 2; const grow = (x0, y0, x1, y1) => { if (x0 < minX) minX = x0; if (x1 > maxX) maxX = x1; if (y0 < minY) minY = y0; if (y1 > maxY) maxY = y1; };
  const textBox = (x, y, lines, fs, anchor, lh) => { const w = Math.max(...lines.map(l => textW(l, fs))); const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x, top = y - fs * .75 - (lines.length - 1) * lh / 2, bot = y + fs * .2 + (lines.length - 1) * lh / 2; grow(x0, top, x0 + w, bot); return { x0, x1: x0 + w, y0: top, y1: bot };
  }; const addPillBox = (n, x, y) => { n.x = x; n.y = y; grow(x - n.w / 2, y - n.h / 2, x + n.w / 2, y + n.h / 2); pills.push(n); }; const addLeaf = (parent, child, x, y, side, dir) => { const maxW = side < 0 ? Math.max(20, x - 11 - 4) : Math.max(20, W - 4 - (x + 11));
    const lines = v6Wrap(child.label, 16, maxW); const textX = x + (side < 0 ? -11 : 11), anchor = side < 0 ? "end" : "start"; const ys = lines.map((_, i) => y + 5 + (i - (lines.length - 1) / 2) * 22); for (let i = 0; i < lines.length; i++) textBox(textX, ys[i], [lines[i]], 16, anchor, 22);
    grow(x - 5, y - 5, x + 5, y + 5); leaves.push({ parent, child, x, y, side, dir, lines, textX, anchor, ys }); }; const placeLeaves = (parent, list, dir) => {
    if (!list.length) return; const offset = Math.min(112, Math.max(36, Math.min(parent.x - 75, 405 - parent.x - 75))); const rows = []; list.forEach((child, seq) => { const side = seq % 2 ? 1 : -1, row = Math.floor(seq / 2), x = parent.x + side * offset; (rows[row] = rows[row] || []).push({ child, side, x }); });
    let dist = parent.h / 2 + 32, prevH = 0; const out = []; rows.forEach((row, r) => { if (r > 0) dist += prevH + 24;
      let rh = 22; for (const item of row) { const maxW = item.side < 0 ? Math.max(20, item.x - 15) : Math.max(20, W - 4 - (item.x + 11)); rh = Math.max(rh, v6Wrap(item.child.label, 16, maxW).length * 22); } prevH = rh; for (const item of row) out.push([item, parent.y + dir * dist]);
    }); list.forEach(child => { const hit = out.find(([item]) => item.child === child); addLeaf(parent, child, hit[0].x, hit[1], hit[0].side, dir); }); }; const placeInternal = (n, x, y, dir, parent, isRootChild) => {
    addPillBox(n, x, y); if (isRootChild) rootBranches.push(n); if (parent && !isRootChild) edges.push({ x1: parent.x, y1: parent.y, x2: x, y2: y, color: G }); const leafKids = n.children.filter(c => !c.children.length), intKids = n.children.filter(c => c.children.length);
    placeLeaves(n, leafKids, dir); if (intKids.length) { const spacing = 132, start = x - (intKids.length - 1) * spacing / 2; intKids.forEach((c, i) => { const cx = Math.max(c.w / 2 + 4, Math.min(W - c.w / 2 - 4, start + i * spacing)); const cy = y + dir * (n.h / 2 + 18 + c.h / 2); placeInternal(c, cx, cy, dir, n, false); });
    } }; const rootLeaf = (child, cx, dir) => { const y = dir * (root.h / 2 + 32), x = cx;
    const maxW = Math.max(20, W - 4 - (x + 11)); const lines = v6Wrap(child.label, 16, maxW), ys = lines.map((_, i) => y + 5 + (i - (lines.length - 1) / 2) * 22); for (let i = 0; i < lines.length; i++) textBox(x + 11, ys[i], [lines[i]], 16, "start", 22); grow(x - 5, y - 5, x + 5, y + 5);
    leaves.push({ parent: root, child, x, y, side: 1, dir, lines, textX: x + 11, anchor: "start", ys, direct: true }); }; const upper = [], lower = []; root.children.forEach((c, i) => (i % 2 === 0 ? upper : lower).push(c));
  for (const [list, dir] of [[upper, -1], [lower, 1]]) { const m = list.length, xs = m === 1 ? [210] : Array.from({ length: m }, (_, i) => 210 - (m - 1) * 71 + i * 142); list.forEach((c, i) => { if (c.children.length) placeInternal(c, xs[i], dir * (root.h / 2 + 9 + c.h / 2), dir, root, true);
      else rootLeaf(c, xs[i], dir); }); } const half = Math.ceil(Math.max(-minY, maxY) + 14), H = half * 2, rootY = half;
  const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "mindmap" }); for (const lf of leaves) { const parentY = lf.parent.y + rootY, leafY = lf.y + rootY, parentX = lf.parent.x; svg.appendChild(v6Path(doc, `M${parentX} ${parentY}C${lf.x} ${parentY} ${parentX} ${leafY} ${lf.x} ${leafY}`, lf.dir < 0 ? V6C.M : G, 2));
    svg.appendChild(v6Dot(doc, lf.x, leafY, 5, litLabel != null && lf.child.label === litLabel ? V6C.W : V6C.M)); lf.lines.forEach((line, i) => svg.appendChild(v6Text(doc, lf.textX, leafY + 5 + (i - (lf.lines.length - 1) / 2) * 22, line, 16, V6C.W, lf.anchor))); } if (rootBranches.length === 2 && rootBranches[0].x === rootBranches[1].x) {
    const a = rootBranches[0], b = rootBranches[1], yA = a.y + rootY, yB = b.y + rootY; svg.appendChild(v6Line(doc, a.x, Math.min(yA, yB), a.x, Math.max(yA, yB), G, 2)); } else for (const b of rootBranches) svg.appendChild(v6Line(doc, root.x || 210, rootY, b.x, b.y + rootY, G, 2)); for (const e of edges) svg.appendChild(v6Line(doc, e.x1, e.y1 + rootY, e.x2, e.y2 + rootY, e.color, 2));
  for (const n of pills) { const lit = litLabel != null && n.label === litLabel, fill = lit ? V6C.W : V6C.F, tx = n.x, ty = n.y + rootY; svg.appendChild(v6Box(doc, tx - n.w / 2, ty - n.h / 2, n.w, n.h, n.rx, fill)); n.lines.forEach((line, i) => svg.appendChild(v6Text(doc, tx, ty + n.textOff + (i - (n.lines.length - 1) / 2) * n.lh, line, n.fs, lit ? K : V6C.W, "middle", false, lit ? 700 : 530)));
  } const rootLit = litLabel != null && root.label === litLabel; svg.appendChild(v6Box(doc, 210 - root.w / 2, rootY - root.h / 2, root.w, root.h, root.rx, rootLit ? V6C.W : V6C.F)); root.lines.forEach((line, i) => { const ty = rootY + root.textOff + (i - (root.lines.length - 1) / 2) * root.lh; if (root.lines.length === 1) svg.appendChild(v6Bold(doc, 210, ty, line, root.fs, rootLit ? K : V6C.W)); else svg.appendChild(v6Text(doc, 210, ty, line, root.fs, rootLit ? K : V6C.W, "middle", false, 700)); });
  svg._figW = W; return svg; }
return drawMind;
})();
export default drawMindV6;
