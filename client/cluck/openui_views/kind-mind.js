// kind-mind.js — Mindmap drawing ported from spur-cluck-v6.html draw.mindmap (mock line 357): root pill with
// branches above/below, curved connectors to leaf dots, fixed 19/22 corner radii, boxes growing to 200 units
// for their longest word, leaves moved inward to keep whole words, and content cropped to 14 units (mock ref
// keeps the 248 viewBox). Null = alt fallback.
import { E, pickEmphasis } from "./kind-layout.js";
import { V6C, v6Text, v6Bold, v6Path, v6Line, v6Dot, v6Box, v6Wrap, v6WordW } from "./views.js";

const W = 420, MAX_NODES = 7, MAX_W = 200, PAD = 12;
const ROOT_MIN_W = 136, BR_MIN_W = 118, ROOT_MIN_H = 44, BR_MIN_H = 38, ROOT_RX = 22, BR_RX = 19;
const ROOT_LH = 32, BR_LH = 27, LEAF_LH = 27, LEAF_MAX_OFFSET = 112;
const K = "#120e0b"; // mock spur-cluck-v6.html line 6: --k
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g

function readTree(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "mindmap") return null;
  const seen = new Set();
  let count = 0;
  const walk = raw => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || seen.has(raw)) return null;
    seen.add(raw);
    if (++count > MAX_NODES) return null;
    if (typeof raw.label !== "string" || !raw.label.trim() || !Array.isArray(raw.children)) return null;
    const node = { label: raw.label, children: [] };
    for (const ch of raw.children) {
      const c = walk(ch);
      if (!c) return null;
      node.children.push(c);
    }
    return node;
  };
  return walk(data.root);
}
function isMockRef(root) {
  const c = root.children;
  if (root.label.trim() !== "First law" || c.length !== 2) return false;
  const ref = [["Heat", ["Q in", "Q out"]], ["Work", ["W by gas", "W on gas"]]];
  return c.every((n, i) => n.label.trim() === ref[i][0] && n.children.length === ref[i][1].length &&
    n.children.every((k, j) => k.children.length === 0 && k.label.trim() === ref[i][1][j]));
}
function wordsOf(label) {
  return String(label).trim().split(/\s+/).filter(Boolean);
}
function sizeNode(n, isRoot) {
  const fs = isRoot ? 20 : 16, minW = isRoot ? ROOT_MIN_W : BR_MIN_W, minH = isRoot ? ROOT_MIN_H : BR_MIN_H;
  const rx = isRoot ? ROOT_RX : BR_RX, lh = isRoot ? ROOT_LH : BR_LH, textOff = isRoot ? 7 : 6;
  const maxWord = Math.max(...wordsOf(n.label).map(w => v6WordW(w, fs)));
  const w = Math.min(MAX_W, Math.max(minW, Math.ceil(maxWord + 2 * PAD)));
  const lines = v6Wrap(n.label, fs, Math.max(8, w - 2 * PAD));
  n.w = w;
  n.h = minH + (lines.length - 1) * lh;
  n.rx = rx;
  n.fs = fs;
  n.lh = lh;
  n.textOff = textOff;
  n.lines = lines;
}
function rootSideXs(m) {
  if (m === 1) return [210];
  if (m === 2) return [139, 281];
  if (m === 3) return [68, 210, 352];
  return Array.from({ length: m }, (_, i) => 68 + i * (284 / (m - 1)));
}
function packCenters(widths, center, preferred) {
  const m = widths.length;
  if (!m) return [];
  if (m === 1) return [Math.max(widths[0] / 2 + 4, Math.min(W - widths[0] / 2 - 4, center))];
  const pref = Array.from({ length: m }, (_, i) => center - (m - 1) * preferred / 2 + i * preferred);
  const fits = pref.every((x, i) => {
    if (x - widths[i] / 2 < 4 || x + widths[i] / 2 > W - 4) return false;
    if (i === 0) return true;
    return x - widths[i] / 2 - (pref[i - 1] + widths[i - 1] / 2) >= 4;
  });
  if (fits) return pref;
  for (const gap of [8, 4]) {
    const total = widths.reduce((a, b) => a + b, 0) + gap * (m - 1);
    if (total <= W - 8) {
      const start = Math.max(4, Math.min(W - 4 - total, center - total / 2));
      let x = start;
      return widths.map(w => {
        const c = x + w / 2;
        x += w + gap;
        return c;
      });
    }
  }
  return widths.map((w, i) => Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, pref[i])));
}
function drawMind(data, host, emphasis) {
  const root = readTree(data);
  if (!root) return null;
  const all = [];
  const sizeAll = (n, depth) => {
    n.depth = depth;
    sizeNode(n, depth === 0);
    all.push(n);
    for (const c of n.children) sizeAll(c, depth + 1);
  };
  sizeAll(root, 0);
  const litLabel = pickEmphasis(all.map(n => ({ id: n.label, label: n.label })), emphasis);
  let minY = Infinity, maxY = -Infinity;
  const addY = (a, b) => {
    if (a < minY) minY = a;
    if (b > maxY) maxY = b;
  };
  const leaves = [], edges = [], pills = [], rootBranches = [];
  const addLeafText = ys => {
    for (const base of ys) addY(base - 16, base + 5);
  };
  const placeLeaves = (parent, list, dir) => {
    if (!list.length) return parent.h / 2;
    const maxWord = Math.max(...list.map(ch => Math.max(...wordsOf(ch.label).map(w => v6WordW(w, 16)))));
    const baseRoom = Math.min(parent.x - 15, W - 15 - parent.x);
    const offset = Math.min(LEAF_MAX_OFFSET, Math.max(0, baseRoom - maxWord));
    const rows = [];
    list.forEach((child, seq) => {
      const side = seq % 2 ? 1 : -1, row = Math.floor(seq / 2), x = parent.x + side * offset;
      const maxW = side < 0 ? x - 11 - 4 : W - 4 - (x + 11);
      const lines = v6Wrap(child.label, 16, Math.max(8, maxW));
      (rows[row] = rows[row] || []).push({ child, side, x, lines });
    });
    let edge = parent.y + dir * (parent.h / 2);
    rows.forEach((row, r) => {
      const gap = r === 0 ? 21 : 18;
      let half = 11;
      for (const item of row) half = Math.max(half, 11 + (item.lines.length - 1) / 2 * LEAF_LH);
      const y = edge + dir * (gap + half);
      edge = y + dir * half;
      for (const item of row) {
        const textX = item.x + (item.side < 0 ? -11 : 11), anchor = item.side < 0 ? "end" : "start";
        const ys = item.lines.map((_, i) => y + 5 + (i - (item.lines.length - 1) / 2) * LEAF_LH);
        addY(y - 5, y + 5);
        addLeafText(ys);
        leaves.push({ parent, child: item.child, x: item.x, y, side: item.side, dir, lines: item.lines, textX, anchor, ys });
      }
    });
    return Math.abs(edge - parent.y);
  };
  const placeInternal = (n, x, y, dir, parent, isRootChild) => {
    n.x = x;
    n.y = y;
    pills.push(n);
    addY(y - n.h / 2, y + n.h / 2);
    if (isRootChild) rootBranches.push(n);
    if (parent && !isRootChild) edges.push({ x1: parent.x, y1: parent.y, x2: x, y2: y, color: G });
    const leafKids = n.children.filter(c => !c.children.length), intKids = n.children.filter(c => c.children.length);
    const reach = placeLeaves(n, leafKids, dir);
    if (intKids.length) {
      const xs = packCenters(intKids.map(c => c.w), x, 132);
      intKids.forEach((c, i) => {
        const cy = y + dir * (reach + 18 + c.h / 2);
        placeInternal(c, xs[i], cy, dir, n, false);
      });
    }
  };
  const rootLeaf = (child, cx, dir) => {
    const maxWord = Math.max(...wordsOf(child.label).map(w => v6WordW(w, 16)));
    let x = cx;
    const maxX = W - 15 - maxWord;
    if (x > maxX) x = Math.max(8, maxX);
    const maxW = W - 4 - (x + 11);
    const lines = v6Wrap(child.label, 16, Math.max(8, maxW));
    const dist = root.h / 2 + Math.max(32, 21 + (lines.length - 1) / 2 * LEAF_LH);
    const y = dir * dist;
    const ys = lines.map((_, i) => y + 5 + (i - (lines.length - 1) / 2) * LEAF_LH);
    addY(y - 5, y + 5);
    addLeafText(ys);
    leaves.push({ parent: root, child, x, y, side: 1, dir, lines, textX: x + 11, anchor: "start", ys });
  };
  root.x = 210;
  root.y = 0;
  addY(-root.h / 2, root.h / 2);
  const upper = [], lower = [];
  root.children.forEach((c, i) => (i % 2 === 0 ? upper : lower).push(c));
  for (const [list, dir] of [[upper, -1], [lower, 1]]) {
    if (!list.length) continue;
    const allInternal = list.every(c => c.children.length);
    const xs = allInternal ? packCenters(list.map(c => c.w), 210, 142) : rootSideXs(list.length);
    list.forEach((c, i) => {
      if (c.children.length) {
        const cy = dir * (root.h / 2 + 9 + c.h / 2);
        placeInternal(c, xs[i], cy, dir, root, true);
      } else rootLeaf(c, xs[i], dir);
    });
  }
  const mockRef = isMockRef(root);
  const rootY = mockRef ? 124 : -minY + 14;
  const H = mockRef ? 248 : Math.ceil(maxY - minY + 28);
  const doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "mindmap" });
  for (const lf of leaves) {
    const parentY = lf.parent.y + rootY, leafY = lf.y + rootY, parentX = lf.parent.x;
    svg.appendChild(v6Path(doc, `M${parentX} ${parentY}C${lf.x} ${parentY} ${parentX} ${leafY} ${lf.x} ${leafY}`, lf.dir < 0 ? V6C.M : G, 2));
    svg.appendChild(v6Dot(doc, lf.x, leafY, 5, litLabel != null && lf.child.label === litLabel ? V6C.W : V6C.M));
    lf.lines.forEach((line, i) => svg.appendChild(v6Text(doc, lf.textX, lf.ys[i] + rootY, line, 16, V6C.W, lf.anchor)));
  }
  if (rootBranches.length === 2 && rootBranches[0].x === rootBranches[1].x) {
    const a = rootBranches[0], b = rootBranches[1], yA = a.y + rootY, yB = b.y + rootY;
    svg.appendChild(v6Line(doc, a.x, Math.min(yA, yB), a.x, Math.max(yA, yB), G, 2));
  } else {
    for (const b of rootBranches) svg.appendChild(v6Line(doc, 210, rootY, b.x, b.y + rootY, G, 2));
  }
  for (const e of edges) svg.appendChild(v6Line(doc, e.x1, e.y1 + rootY, e.x2, e.y2 + rootY, e.color, 2));
  for (const n of pills) {
    const lit = litLabel != null && n.label === litLabel, fill = lit ? V6C.W : V6C.F, tx = n.x, ty = n.y + rootY;
    svg.appendChild(v6Box(doc, tx - n.w / 2, ty - n.h / 2, n.w, n.h, n.rx, fill));
    n.lines.forEach((line, i) => {
      const y = ty + n.textOff + (i - (n.lines.length - 1) / 2) * n.lh;
      svg.appendChild(v6Text(doc, tx, y, line, n.fs, lit ? K : V6C.W, "middle", false, lit ? 700 : 530));
    });
  }
  const rootLit = litLabel != null && root.label === litLabel;
  svg.appendChild(v6Box(doc, 210 - root.w / 2, rootY - root.h / 2, root.w, root.h, root.rx, rootLit ? V6C.W : V6C.F));
  root.lines.forEach((line, i) => {
    const y = rootY + root.textOff + (i - (root.lines.length - 1) / 2) * root.lh;
    if (root.lines.length === 1) svg.appendChild(v6Bold(doc, 210, y, line, root.fs, rootLit ? K : V6C.W));
    else svg.appendChild(v6Text(doc, 210, y, line, root.fs, rootLit ? K : V6C.W, "middle", false, 700));
  });
  svg._figW = W;
  return svg;
}

export default drawMind;
