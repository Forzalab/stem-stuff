// kind-mind.js — Mindmap drawing, Dec 23 mock look: 2 branches with 2 leaves each = the mock frame, every other shape = the FAN. Named boxes for root/branches, bare leaf words in a box only when picked, one amber (asked), one pattern (next to it), white tree-path way.
import { E, nameWords, wire, measureText, WN, WP, CORNER, patternDef, treePathEdges, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420, MAX_NODES = 7, PAD = 32, LH = 22;
const MAX_LEVELS = 3;   // root, branch, leaf. Deeper = null, the reply shows its alt text; a node is never dropped

function readTree(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "mindmap") return null;
  const seen = new Set(); let count = 0;
  const walk = (raw, level) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || seen.has(raw) || level > MAX_LEVELS) return null;
    seen.add(raw);
    if (++count > MAX_NODES) return null;
    if (typeof raw.label !== "string" || !raw.label.trim() || !Array.isArray(raw.children)) return null;
    const node = { label: raw.label, children: [] };
    for (const ch of raw.children) { const c = walk(ch, level + 1); if (!c) return null; node.children.push(c); }
    return node;
  };
  return walk(data.root, 1);
}

// Greedy wrap of the mock: a word wider than the column would be cut with "-"; `cut` is set, and drawMind takes a smaller size instead (18 down to 15, then text).
function wrapWords(s, max, tw, cut) {
  const out = []; let l = "";
  for (let x of String(s).trim().split(/\s+/)) {
    while (tw(x) > max && x.length > 1) { cut.any = true; let n = x.length - 1; while (n > 1 && tw(x.slice(0, n) + "-") > max) n--; if (l) { out.push(l); l = ""; } out.push(x.slice(0, n) + "-"); x = x.slice(n); }
    const t = l ? l + " " + x : x; if (tw(t) <= max) l = t; else { if (l) out.push(l); l = x; }
  }
  if (l) out.push(l); return out;
}

// Both layouts set on each node x, y, w, h, lines (and leaf) and return { H, edges: [{ from, to, d }] } in drawing order. Widths at the picked weight, so nothing moves when a part is picked.
function frame(root, tw, twName) {
  const B = root.children; if (B.length !== 2 || !B.every(b => b.children.length === 2 && b.children.every(c => !c.children.length))) return null;
  const leaves = B.flatMap(b => b.children), boxW = (n, min) => Math.max(min, Math.ceil(tw(n.label) + PAD));
  if (boxW(root, 128) > 260 || B.some(b => boxW(b, 100) > 152) || leaves.some(l => tw(l.label) + 24 > 104)) return null;
  const put = (n, x, y, w, h) => Object.assign(n, { x, y, w, h, lines: [n.label] });
  put(root, 210, 125, boxW(root, 128), 50); B.forEach((b, i) => put(b, 210, [43, 207][i], boxW(b, 100), 42));
  leaves.forEach((l, i) => { put(l, i % 2 ? 366 : 54, i < 2 ? 22 : 228, 104, 38); l.leaf = true; });
  const edges = [{ from: root.key, to: B[0].key, d: "M210,100L210,64" }, { from: root.key, to: B[1].key, d: "M210,150L210,186" }];
  for (const b of B) b.children.forEach((l, i) => { const s = i ? 1 : -1, x0 = 210 + s * b.w / 2, x1 = r2(l.x - s * (twName(l.label) / 2 + 9)), m = (x0 + x1) / 2; edges.push({ from: b.key, to: l.key, d: `M${x0} ${b.y}C${m} ${b.y} ${m} ${l.y} ${x1} ${l.y}` }); });
  return { H: 250, edges };
}

// FAN (Tony, Dec 23): root left, branches in ONE column in source order, leaves in the next column beside their branch. Lines live only in the empty space between two columns, so no line can cross a box or a word.
function fan(root, tw, cut) {
  const GAP = 28, MINGAP = 16, MAXGAP = 64, CAP = 96, IN = 24, B = root.children, leaves = B.flatMap(b => b.children), add = a => a.reduce((p, q) => p + q, 0);
  if (!B.length) { root.lines = wrapWords(root.label, 260 - PAD, tw, cut); Object.assign(root, { w: Math.max(128, Math.ceil(Math.max(...root.lines.map(tw)) + PAD)), h: root.lines.length * LH + 28, x: 210 }); root.y = root.h / 2 + 2; return { H: root.h + 4, edges: [] }; }
  // Whole words first (fan.js of the mock pack): when three columns can not hold their longest words with gaps of 16, the leaves go UNDER their branch, IN to the right (two columns)
  const own = c => Math.max(...c.map(n => tw(n.label))) + PAD, long = c => Math.max(...c.flatMap(n => n.label.trim().split(/\s+/)).map(tw)) + PAD;
  const three = [[root], B, leaves].filter(c => c.length), under = leaves.length > 0 && add(three.map(long)) + MINGAP * (three.length - 1) > W, cols = under ? [[root], B] : three, n1 = cols.length - 1;
  const nat = cols.map(own), word = cols.map(long); if (under) { nat[1] = Math.max(nat[1], own(leaves) + IN); word[1] = Math.max(word[1], long(leaves) + IN); }
  // widths: what the words need; when that is too wide only the widest columns shrink, all to one cap (never under CAP)
  const room = W - GAP * n1, capped = c => nat.map(v => Math.min(v, c)); let cap = Math.max(...nat); while (add(capped(cap)) > room && cap > CAP) cap -= 1;
  // a column gets at least its longest word, paid by the free room, then by the wider columns, then by the gap (28 down to 16). Still too wide = a word would be cut (marked in cut)
  const wide = c => nat.map((v, i) => Math.max(Math.min(word[i], v), Math.min(v, c))); let c2 = cap; while (add(wide(c2)) > room && c2 > 60) c2 -= 1;
  const w = (add(wide(c2)) <= W - MINGAP * n1 ? wide(c2) : capped(cap)).map(v => Math.ceil(v)), G = Math.min(MAXGAP, (W - add(w)) / n1), X = []; let x = (W - add(w) - G * n1) / 2;
  for (const v of w) { X.push(x); x += v + G; }
  const box = (n, c, pad) => { const u = under && c === 2, max = u ? w[1] - IN : w[c]; n.lines = wrapWords(n.label, max - PAD + .5, tw, cut); n.tw = Math.max(...n.lines.map(tw)); n.leaf = c === 2; n.w = n.leaf ? Math.min(max, Math.ceil(n.tw) + PAD) : max; n.x = r2((u ? X[1] + IN : X[c]) + n.w / 2); n.h = n.lines.length * LH + pad; };
  box(root, 0, 28); let y = 2;
  for (const b of B) {
    const K = b.children; box(b, 1, 20); K.forEach(k => box(k, 2, 16));
    const stack = q => { for (const k of K) { k.y = r2(q + k.h / 2); q += k.h + 4; } return q; };
    if (under) { b.y = r2(y + b.h / 2); y = stack(y + b.h + 4) + 12; continue; }
    const kh = add(K.map(k => k.h)) + 4 * Math.max(0, K.length - 1), h = Math.max(b.h, kh); b.y = r2(y + h / 2); stack(b.y - kh / 2); y += h + 16;
  }
  const mid = (B[0].y + B.at(-1).y) / 2, up = Math.max(0, root.h / 2 + 2 - mid); if (up) for (const n of [...B, ...leaves]) n.y = r2(n.y + up); root.y = r2(mid + up);
  const edges = [], link = (a, b) => { const x0 = r2(a.x + a.w / 2), xb = r2(b.x - b.w / 2), m = r2((x0 + b.x - b.w / 2) / 2); edges.push({ from: a.key, to: b.key, d: `M${x0} ${a.y}C${m} ${a.y} ${m} ${b.y} ${xb} ${b.y}` + (b.leaf ? `L${r2(b.x - b.tw / 2 - 9)} ${b.y}` : "") }); };
  const x0 = r2(X[1] + 12), corner = (b, k) => edges.push({ from: b.key, to: k.key, d: `M${x0} ${r2(b.y + b.h / 2)}V${r2(k.y - 10)}Q${x0} ${k.y} ${r2(x0 + 10)} ${k.y}H${r2(k.x - k.tw / 2 - 9)}` });
  for (const b of B) { link(root, b); b.children.forEach(k => under ? corner(b, k) : link(b, k)); }
  return { H: r2(Math.max(y - 14 + up, root.y + root.h / 2 + 2)), edges };
}

export default async function drawMind(data, host, emphasis) {
  const root = readTree(data); if (!root) return null;
  await awaitFonts(host);
  const doc = host.ownerDocument, nodes = [], prep = n => { n.key = "n" + nodes.length; nodes.push(n); n.children.forEach(prep); }; prep(root);
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [], picked = [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    const hit = nodes.filter(n => n.label === raw); if (hit.length === 1 && !picked.includes(hit[0].key)) picked.push(hit[0].key);
    if (picked.length === 2) break;
  }
  const one = picked[0] ?? null, near = picked[1] ?? null;
  // WHOLE WORDS: one size for the whole figure, the largest that cuts no word; none = null, the reply shows its alt text
  const drawn = [18, 17, 16, 15].reduce((got, size) => {
    if (got) return got;
    const cut = { any: false }, tw = s => measureText(doc, s, size, WP), at = frame(root, tw, s => measureText(doc, s, size, WN)) || fan(root, tw, cut); return cut.any ? null : { ...at, size };
  }, null);
  if (!drawn) return null;
  const { H, edges, size } = drawn;
  const way = one != null && near != null ? treePathEdges(edges, near, one) : new Set();
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "mindmap" });
  let pid = null; if (near != null) { const p = patternDef(doc, "mindmap"); svg.appendChild(p.defs); pid = p.id; }
  edges.forEach((e, i) => svg.appendChild(wire(doc, e.d, way.has(i) ? TOK.w : one != null ? TOK.line : TOK.m)));
  for (const n of nodes) {
    const state = n.key === one ? "one" : n.key === near ? "near" : "";
    if (!n.leaf || state) svg.appendChild(E(doc, "rect", { x: r2(n.x - n.w / 2), y: r2(n.y - n.h / 2), width: n.w, height: n.h, rx: CORNER, fill: state === "one" ? TOK.acc : state ? `url(#${pid})` : TOK.box }));
    svg.append(...nameWords(doc, n.lines, n.x, n.y, LH, state, n.leaf && one != null ? TOK.m : TOK.w, size));
  }
  svg._figW = W; return svg;
}
