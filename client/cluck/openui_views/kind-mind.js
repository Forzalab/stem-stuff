// kind-mind.js — Mindmap drawing, Dec 23 mock look: named pills for root/branches, bare leaf words in a box only when emphasized, curved connectors, one amber (asked), one pattern (next to it), white tree-path way.
import { E, label, wire, measureText, wrapByWidth, patternDef, treePathEdges, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420, MAX_NODES = 7, PAD = 16, MAX_PILL = 220, LEAF_LH = 28, LH = 28;

function readTree(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "mindmap") return null;
  const seen = new Set(); let count = 0;
  const walk = raw => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || seen.has(raw)) return null;
    seen.add(raw);
    if (++count > MAX_NODES) return null;
    if (typeof raw.label !== "string" || !raw.label.trim() || !Array.isArray(raw.children)) return null;
    const node = { label: raw.label, children: [] };
    for (const ch of raw.children) { const c = walk(ch); if (!c) return null; node.children.push(c); }
    return node;
  };
  return walk(data.root);
}
const wordsOf = s => String(s).trim().split(/\s+/).filter(Boolean);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rootSideXs(m) {
  if (m === 1) return [210];
  if (m === 2) return [139, 281];
  if (m === 3) return [68, 210, 352];
  return Array.from({ length: m }, (_, i) => 68 + i * (284 / (m - 1)));
}
function packCenters(widths, center, preferred) {
  const m = widths.length; if (!m) return [];
  if (m === 1) return [clamp(center, widths[0] / 2 + 4, W - widths[0] / 2 - 4)];
  const pref = Array.from({ length: m }, (_, i) => center - (m - 1) * preferred / 2 + i * preferred);
  const fits = pref.every((x, i) => x - widths[i] / 2 >= 4 && x + widths[i] / 2 <= W - 4 && (i === 0 || x - widths[i] / 2 - (pref[i - 1] + widths[i - 1] / 2) >= 4));
  if (fits) return pref;
  for (const gap of [8, 4]) {
    const total = widths.reduce((a, b) => a + b, 0) + gap * (m - 1);
    if (total <= W - 8) { let x = clamp(center - total / 2, 4, W - 4 - total); return widths.map(w => { const c = x + w / 2; x += w + gap; return c; }); }
  }
  return widths.map((w, i) => clamp(pref[i], w / 2 + 4, W - w / 2 - 4));
}

function sizePill(doc, n, isRoot) {
  const minW = isRoot ? 128 : 100, minH = isRoot ? 50 : 42, rx = isRoot ? 25 : 21, tw = measureText(doc, n.label, 18, 560); n.tw = tw; n.rx = rx;
  if (tw + 2 * PAD <= MAX_PILL) { n.w = Math.max(minW, Math.ceil(tw + 2 * PAD)); n.lines = [n.label]; } else { n.w = MAX_PILL; n.lines = wrapByWidth(doc, n.label, 18, 560, n.w - 2 * PAD); }
  n.h = minH + (n.lines.length - 1) * LH;
}

function tryRefFrame(doc, root, nodes, one, near) {
  const bs = root.children; if (bs.length !== 2 || !bs.every(b => b.children.length === 2 && b.children.every(c => c.children.length === 0))) return null;
  const rootPos = [210, 125], bPos = [[210, 43], [210, 207]], lPos = [[54, 22], [366, 22], [54, 228], [366, 228]];
  for (const n of nodes) n.tw = measureText(doc, n.label, 18, 560); const rootW = Math.max(128, Math.ceil(root.tw + 2 * PAD)), bWs = bs.map(b => Math.max(100, Math.ceil(b.tw + 2 * PAD)));
  if (rootW > W || bWs.some(w => w > W)) return null;
  const leaves = bs.flatMap(b => b.children), leafTw = leaves.map(n => n.tw);
  for (let i = 0; i < 4; i++) {
    const left = i % 2 === 0, tw = leafTw[i], box = leaves[i].key === one || leaves[i].key === near, boxW = Math.max(104, Math.ceil(tw + 24));
    if (box && boxW > (left ? 108 : 108)) return null; if (!box && (left ? lPos[i][0] - tw / 2 < 4 : lPos[i][0] + tw / 2 > W - 4)) return null;
  }
  for (const j of [0, 2]) {
    const lTw = leafTw[j], rTw = leafTw[j + 1], lBox = leaves[j].key === one || leaves[j].key === near, rBox = leaves[j + 1].key === one || leaves[j + 1].key === near;
    const lEdge = lBox ? Math.max(104, Math.ceil(lTw + 24)) / 2 : lTw / 2, rEdge = rBox ? Math.max(104, Math.ceil(rTw + 24)) / 2 : rTw / 2;
    if (lPos[j][0] + lEdge + 4 > lPos[j + 1][0] - rEdge) return null;
  }
  root.x = rootPos[0]; root.y = rootPos[1]; root.w = rootW; root.h = 50; root.rx = 25; root.lines = [root.label];
  bs.forEach((b, i) => { b.x = bPos[i][0]; b.y = bPos[i][1]; b.w = bWs[i]; b.h = 42; b.rx = 21; b.lines = [b.label]; });
  leaves.forEach((lf, i) => { lf.x = lPos[i][0]; lf.y = lPos[i][1]; lf.lw = leafTw[i]; lf.w = Math.max(104, Math.ceil(leafTw[i] + 24)); lf.h = 38; lf.rx = 14; lf.lines = [lf.label]; lf.leaf = true; });
  return { H: 250, frame: true };
}

function layoutGeneral(doc, root, nodes, one, near) {
  for (const n of nodes) if (n === root || n.children.length) sizePill(doc, n, n === root);
  let minY = Infinity, maxY = -Infinity;
  const addY = (a, b) => { if (a < minY) minY = a; if (b > maxY) maxY = b; };
  root.x = 210; root.y = 0; addY(-root.h / 2, root.h / 2);
  const placeLeaves = (parent, leafKids, dir) => {
    if (!leafKids.length) return parent.h / 2;
    const off = Math.max(24, Math.min(112, Math.min(parent.x - 70, W - 70 - parent.x)));
    const rows = [];
    leafKids.forEach((child, seq) => {
      const side = seq % 2 ? 1 : -1, row = Math.floor(seq / 2), x = clamp(parent.x + side * off, 54, W - 54);
      const edgeW = side < 0 ? 2 * (x - 16) : 2 * (W - 16 - x), centerW = 2 * Math.max(20, Math.abs(x - parent.x) - 12);
      const maxW = Math.max(36, Math.min(edgeW, centerW)), lines = wrapByWidth(doc, child.label, 18, 560, maxW);
      (rows[row] = rows[row] || []).push({ child, side, x, lines, lw: Math.max(...lines.map(l => measureText(doc, l, 18, 560))) });
    });
    let edge = parent.y + dir * (parent.h / 2);
    rows.forEach((row, r) => {
      const gap = r === 0 ? 21 : 18, half = Math.max(19, ...row.map(it => 19 + (it.lines.length - 1) * LEAF_LH / 2));
      const y = edge + dir * (gap + half);
      edge = y + dir * half;
      for (const it of row) {
        const c = it.child; c.x = it.x; c.y = y; c.lines = it.lines; c.leaf = true; c.lw = it.lw;
        c.h = 38 + (it.lines.length - 1) * LEAF_LH; c.w = Math.max(104, Math.ceil(it.lw + 24)); addY(y - half, y + half);
      }
    });
    return Math.abs(edge - parent.y);
  };
  const placeInternal = (n, x, y, dir, parent, isRootChild) => {
    n.x = x; n.y = y; addY(y - n.h / 2, y + n.h / 2);
    const leafKids = n.children.filter(c => !c.children.length), intKids = n.children.filter(c => c.children.length);
    const reach = placeLeaves(n, leafKids, dir);
    if (intKids.length) {
      const xs = packCenters(intKids.map(c => c.w), x, 132);
      intKids.forEach((c, i) => { const cy = y + dir * (reach + 36 + c.h / 2); placeInternal(c, xs[i], cy, dir, n, false); });
    }
  };
  const rootLeaf = (child, cx, dir) => {
    const x = clamp(cx, 54, W - 54), maxW = Math.max(36, sideMaxW(x));
    const lines = wrapByWidth(doc, child.label, 18, 560, maxW), lw = Math.max(...lines.map(l => measureText(doc, l, 18, 560)));
    const h = 38 + (lines.length - 1) * LEAF_LH, half = h / 2, y = dir * (root.h / 2 + 21 + half);
    child.x = x; child.y = y; child.lines = lines; child.leaf = true; child.lw = lw; child.h = h; child.w = Math.max(104, Math.ceil(lw + 24)); addY(y - half, y + half);
    return { parent: root, child, x, y, side: x < root.x ? -1 : x > root.x ? 1 : 0, dir, lines };
  };
  function sideMaxW(x) { return Math.max(36, Math.min(2 * (x - 16), 2 * (W - 16 - x))); }
  const upper = [], lower = [];
  root.children.forEach((c, i) => (i % 2 === 0 ? upper : lower).push(c));
  for (const [list, dir] of [[upper, -1], [lower, 1]]) {
    if (!list.length) continue;
    const allInternal = list.every(c => c.children.length);
    const xs = allInternal ? packCenters(list.map(c => c.w), 210, 142) : rootSideXs(list.length);
    list.forEach((c, i) => {
      if (c.children.length) { const cy = dir * (root.h / 2 + 36 + c.h / 2); placeInternal(c, xs[i], cy, dir, root, true); } else rootLeaf(c, xs[i], dir);
    });
  }
  const rootY = -minY + 14, H = Math.ceil(maxY - minY + 28);
  return { H, rootY, frame: false };
}

export default async function drawMind(data, host, emphasis) {
  const root = readTree(data); if (!root) return null;
  await awaitFonts(host);
  const doc = host.ownerDocument, nodes = [];
  const prep = (n, depth, parent) => { n.key = "n" + nodes.length; n.depth = depth; n.parent = parent; nodes.push(n); n.children.forEach(c => prep(c, depth + 1, n)); }; prep(root, 0, null);
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [], picked = [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    const hit = nodes.filter(n => n.label === raw); if (hit.length === 1 && !picked.includes(hit[0].key)) picked.push(hit[0].key);
    if (picked.length === 2) break;
  }
  const one = picked[0] ?? null, near = picked[1] ?? null;
  const ref = tryRefFrame(doc, root, nodes, one, near) || layoutGeneral(doc, root, nodes, one, near);
  const rootY = ref.rootY ?? 0, H = ref.H; for (const n of nodes) n.ay = n.y + rootY;
  const edges = []; for (const p of nodes) for (const c of p.children) edges.push({ from: p.key, to: c.key, parent: p, child: c, isLeaf: !c.children.length });
  const way = one != null && near != null ? treePathEdges(edges, near, one) : new Set();
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "mindmap" });
  let pid = null; if (near != null) { const p = patternDef(doc, "mindmap"); svg.appendChild(p.defs); pid = p.id; }
  const blocked = one != null;
  edges.forEach((e, ei) => {
    const p = e.parent, c = e.child, color = way.has(ei) ? TOK.w : blocked ? TOK.line : TOK.m;
    if (e.isLeaf) {
      const tw = c.lw ?? measureText(doc, c.label, 18, 560), side = c.x < p.x ? -1 : c.x > p.x ? 1 : 0;
      if (side === 0) {
        const y0 = p.y + Math.sign(c.y - p.y) * p.h / 2, y1 = c.y - Math.sign(c.y - p.y) * (c.h ? c.h / 2 : 10); svg.appendChild(wire(doc, `M${r2(p.x)},${r2(y0 + rootY)}L${r2(p.x)},${r2(y1 + rootY)}`, color));
      } else {
        const x0 = side < 0 ? p.x - p.w / 2 : p.x + p.w / 2, y0 = p.y + rootY, x1 = r2(c.x - side * (tw / 2 + 9)), y1 = c.y + rootY; svg.appendChild(wire(doc, `M${x0} ${y0}C${(x0 + x1) / 2} ${y0} ${(x0 + x1) / 2} ${y1} ${x1} ${y1}`, color));
      }
    } else {
      const dx = c.x - p.x, dy = c.y - p.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const dist = (n, sx, sy) => Math.min(Math.abs(ux) > 1e-6 ? (n.w / 2) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? (n.h / 2) / Math.abs(uy) : Infinity), d1 = dist(p, ux, uy), d2 = dist(c, -ux, -uy);
      const x1 = p.x + ux * d1, y1 = p.y + uy * d1 + rootY, x2 = c.x - ux * d2, y2 = c.y - uy * d2 + rootY; svg.appendChild(wire(doc, `M${r2(x1)},${r2(y1)}L${r2(x2)},${r2(y2)}`, color));
    }
  });
  const pills = nodes.filter(n => !n.leaf), leaves = nodes.filter(n => n.leaf);
  for (const n of pills) {
    const on = n.key === one, nr = n.key === near, fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box;
    svg.appendChild(E(doc, "rect", { x: r2(n.x - n.w / 2), y: r2(n.ay - n.h / 2), width: n.w, height: n.h, rx: n.rx, fill }));
    n.lines.forEach((line, i) => svg.appendChild(label(doc, line, n.x, n.ay + 6.3 + (i - (n.lines.length - 1) / 2) * LH, { size: 18, weight: on || nr ? 650 : 560, fill: on ? TOK.ink : nr ? TOK.twoW : TOK.w, anchor: "middle", cls: "kf-name" })));
  }
  for (const n of leaves) {
    const on = n.key === one, nr = n.key === near, showBox = on || nr;
    if (showBox) { const fill = on ? TOK.acc : `url(#${pid})`; svg.appendChild(E(doc, "rect", { x: r2(n.x - n.w / 2), y: r2(n.ay - n.h / 2), width: n.w, height: n.h, rx: 14, fill })); }
    const fill = on ? TOK.ink : nr ? TOK.twoW : blocked ? TOK.m : TOK.w, weight = on || nr ? 650 : 560; n.lines.forEach((line, i) => svg.appendChild(label(doc, line, n.x, n.ay + 6.3 + (i - (n.lines.length - 1) / 2) * LEAF_LH, { size: 18, weight, fill, anchor: "middle", cls: "kf-name" })));
  }
  svg._figW = W; return svg;
}
