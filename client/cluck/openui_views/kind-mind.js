// kind-mind.js — mindmap drawing: indented tree, root at left, grey fills (given root, plain branches), no arrow heads; null = alt fallback.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Text nodes only.
import { E, textW, wrapLabel, pickEmphasis, nodeTexts } from "./kind-layout.js";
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
export default function drawMind(data, host, emphasis) {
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
