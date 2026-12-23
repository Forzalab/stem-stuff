// kind-layout.js — deterministic shared layout for Mermaid flowchart/state data + shared SVG text helpers (no library).
// 20 units = 1rem; canvas 420 units wide (21rem), max 640 tall (32rem). Returns a scene or null (alt stays).
export const NS = "http://www.w3.org/2000/svg";
export const E = (doc, tag, attrs = {}) => { const el = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, String(v)); return el; };
export const TXT = (doc, attrs, s) => { const el = E(doc, "text", attrs); el.textContent = String(s); return el; };
export const nodeTexts = (doc, n, lit, dark) => n.lines.map((line, i) => TXT(doc, { class: "kf-text" + (dark ? " on-light" : ""), x: n.cx, y: n.cy + (i - (n.lines.length - 1) / 2) * (n.fs * 1.25), "font-size": n.fs, "font-weight": lit ? 700 : 530, "text-anchor": "middle", "dominant-baseline": "central" }, line));
export const edgeText = (doc, e) => e.labelBox ? e.labelBox.lines.map((line, i) => TXT(doc, { class: "kf-text kf-elabel", x: e.labelBox.x, y: e.labelBox.y + 8 + i * 20, "font-size": 16, "font-weight": 530, "text-anchor": "start", "dominant-baseline": "central" }, line)) : [];
const W = 420, MAXH = 640, M = 8, TOP = 20, VGAP = 48, STATE_GAP = 68, MARK_GAP = 42, GAPX = 28, EDGE_GAP = 6, FS = 18, EFS = 16, LH = 26, ELH = 20, PADX = 16, PADY = 11;
function charW(ch) {
  if (ch === " ") return 0.30; if ("ilI1.,:;'|!".includes(ch)) return 0.34; if ("mwMWΔΩ".includes(ch)) return 0.88;
  if (ch >= "A" && ch <= "Z") return 0.68; return ch >= "0" && ch <= "9" ? 0.62 : 0.58;
}
export function textW(s, fs = FS) { let u = 0; for (const ch of String(s)) u += charW(ch); return u * fs * 1.06; }
export function wrapLabel(label, fs = FS, maxLine = 200) {
  const s = String(label ?? ""); if (!s || textW(s, fs) <= maxLine) return [s];
  let at = -1, score = Infinity;
  for (let i = 0; i < s.length; i++) if (s[i] === " ") {
    const a = s.slice(0, i), b = s.slice(i + 1); if (!a || !b || !b.trim()) continue;
    const sc = Math.max(textW(a, fs), textW(b, fs)); if (sc < score) { score = sc; at = i; }
  }
  if (at >= 0) return [...wrapLabel(s.slice(0, at), fs, maxLine), ...wrapLabel(s.slice(at + 1), fs, maxLine)];
  const out = []; let chunk = "";
  for (const ch of s) { if (chunk && textW(chunk + ch, fs) > maxLine) { out.push(chunk); chunk = ch; } else chunk += ch; }
  if (chunk) out.push(chunk);
  return out.length ? out : [s];
}
export function pickEmphasis(nodes, emphasis) {
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    const id = nodes.filter(n => n.id === raw), label = nodes.filter(n => n.label === raw);
    if (id.length === 1) return id[0].id; if (label.length === 1) return label[0].id;
  }
  return null;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), round2 = v => Math.round(v * 100) / 100, segsOf = pts => pts.slice(1).map((p, i) => [pts[i], p]);
const rectHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function segNearRect(seg, r, gap) {
  const x1 = Math.min(seg[0][0], seg[1][0]), x2 = Math.max(seg[0][0], seg[1][0]), y1 = Math.min(seg[0][1], seg[1][1]), y2 = Math.max(seg[0][1], seg[1][1]);
  return x2 >= r.x - gap && x1 <= r.x + r.w + gap && y2 >= r.y - gap && y1 <= r.y + r.h + gap;
}
function simplify(pts) {
  const out = [];
  for (const p of pts) {
    if (out.length && Math.hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) < 0.05) continue;
    while (out.length >= 2) { const a = out.at(-2), b = out.at(-1), h = Math.abs(b[0] - a[0]) < 0.05 && Math.abs(p[0] - b[0]) < 0.05, v = Math.abs(b[1] - a[1]) < 0.5 * 0.1 && Math.abs(p[1] - b[1]) < 0.05; if (!(h || v)) break; out.pop(); }
    out.push(p);
  }
  return out;
}
const pathD = pts => pts.map((p, i) => `${i ? "L" : "M"}${round2(p[0])} ${round2(p[1])}`).join(" ");
function sizeNode(n, kind) {
  if (n.isMark) { const w = 28; return { ...n, w, h: n.type === "start" ? 17.2 : w, lines: [], fs: FS }; }
  const lines = wrapLabel(n.label, FS, 260), tw = Math.max(...lines.map(l => textW(l, FS))), blockH = (lines.length - 1) * LH + FS, shape = kind === "flowchart" ? n.shape : "rect";
  let w, h, r = 0;
  if (shape === "circle") { r = Math.ceil(Math.hypot(tw / 2 + 6, blockH / 2 + 6)); w = h = 2 * r; }
  else if (shape === "diamond") { const R = 3, pad = 0.125 * FS, b = (tw / 2) / R + blockH / 2 + pad * Math.hypot(1 / R, 1); w = Math.ceil(2 * R * b); h = Math.ceil(2 * b); }
  else { w = Math.ceil(Math.max(56, tw + 2 * PADX)); h = Math.ceil(Math.max(kind === "state" ? 48 : 44, blockH + 2 * PADY)); r = shape === "stadium" ? h / 2 : shape === "round" ? 16 : kind === "state" ? 14 : 10; }
  return { ...n, shape, w, h, r, lines, fs: FS, tw };
}
function heapPush(h, v) { h.push(v); let i = h.length - 1; while (i) { const p = (i - 1) >> 1; if (h[p][0] <= v[0]) break; h[i] = h[p]; i = p; } h[i] = v; }
function heapPop(h) {
  const top = h[0], last = h.pop();
  if (h.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= last[0]) break; h[i] = h[c]; i = c; } h[i] = last; }
  return top;
}
function routeEdge(edge, nodes, W, H, avoid = []) {
  const clear = 4, xs = new Set([clear, W - clear, W / 2]), ys = new Set([clear, H - clear]);
  for (const n of nodes) {
    const l = n.cx - n.w / 2, r = n.cx + n.w / 2, t = n.cy - n.h / 2, b = n.cy + n.h / 2;
    for (const x of [l, r, n.cx, l - 6, r + 6, l - 14, r + 14, n.cx - 6, n.cx + 6, n.cx - 12, n.cx + 12]) xs.add(clamp(x, clear, W - clear));
    for (const y of [t, b, n.cy, t - 6, b + 6, t - 14, b + 14, n.cy - 10, n.cy + 10, n.cy - 12, n.cy + 12]) ys.add(clamp(y, clear, H - clear));
  }
  const yE = nodes.flatMap(n => [n.cy - n.h / 2, n.cy + n.h / 2]).sort((a, b) => a - b);
  for (let i = 1; i < yE.length; i++) if (yE[i] - yE[i - 1] > 2) ys.add(clamp((yE[i] + yE[i - 1]) / 2, clear, H - clear));
  for (const p of edge.stubs) { xs.add(clamp(p[0], 0, W)); ys.add(clamp(p[1], 0, H)); }
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), nx = X.length, ny = Y.length;
  const near = (arr, v) => arr.reduce((best, x, i) => Math.abs(x - v) < Math.abs(arr[best] - v) ? i : best, 0);
  const sx = near(X, edge.stubs[0][0]), sy = near(Y, edge.stubs[0][1]), gx = near(X, edge.stubs[1][0]), gy = near(Y, edge.stubs[1][1]);
  const blocked = (ix, iy) => {
    const x = X[ix], y = Y[iy];
    for (const n of nodes) if (x > n.cx - n.w / 2 - clear && x < n.cx + n.w / 2 + clear && y > n.cy - n.h / 2 - clear && y < n.cy + n.h / 2 + clear) return true;
    return false;
  };
  if (blocked(sx, sy) || blocked(gx, gy)) return null;
  const nearPen = (p, q) => {
    let pen = 0;
    for (const [a, b] of avoid) {
      const pv = Math.abs(p[0] - q[0]) < 0.01, av = Math.abs(a[0] - b[0]) < 0.01;
      if (pv && av) {
        if (Math.abs(p[0] - a[0]) < 11) { const lo = Math.max(Math.min(p[1], q[1]), Math.min(a[1], b[1])), hi = Math.min(Math.max(p[1], q[1]), Math.max(a[1], b[1])); if (hi - lo > 1) pen += 600; }
      } else if (!pv && !av) {
        if (Math.abs(p[1] - a[1]) < 11) { const lo = Math.max(Math.min(p[0], q[0]), Math.min(a[0], b[0])), hi = Math.min(Math.max(p[0], q[0]), Math.max(a[0], b[0])); if (hi - lo > 1) pen += 600; }
      } else if (pv) {
        const x = p[0], yl = Math.min(p[1], q[1]), yh = Math.max(p[1], q[1]), y = a[1], xl = Math.min(a[0], b[0]), xh = Math.max(a[0], b[0]);
        if (x > xl - 10 && x < xh + 10 && y > yl - 10 && y < yh + 10) pen += 400;
      } else {
        const y = p[1], xl = Math.min(p[0], q[0]), xh = Math.max(p[0], q[0]), x = a[0], yl = Math.min(a[1], b[1]), yh = Math.max(a[1], b[1]);
        if (y > yl - 10 && y < yh + 10 && x > xl - 10 && x < xh + 10) pen += 400;
      }
    }
    return pen;
  };
  const st = (ix, iy, ax) => (iy * nx + ix) * 2 + ax, g = new Float64Array(nx * ny * 2).fill(Infinity), prev = new Int32Array(nx * ny * 2).fill(-1), heap = [];
  for (let ax = 0; ax < 2; ax++) { const s = st(sx, sy, ax), g0 = ax ? 0.1 : 0; g[s] = g0; heapPush(heap, [g0, s]); }
  const goal = [st(gx, gy, 0), st(gx, gy, 1)], dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 1], [0, -1, 1]];
  let end = -1;
  while (heap.length) {
    const [, cur] = heapPop(heap); if (goal.includes(cur)) { end = cur; break; }
    const ax = cur & 1, cell = cur >> 1, cx = cell % nx, cy = (cell / nx) | 0, x = X[cx], y = Y[cy];
    for (const [dx, dy, nax] of dirs) {
      const jx = cx + dx, jy = cy + dy; if (jx < 0 || jx >= nx || jy < 0 || jy >= ny || blocked(jx, jy)) continue;
      const ns = st(jx, jy, nax), ng = g[cur] + Math.hypot(X[jx] - x, Y[jy] - y) + (ax === nax ? 0 : 18) + nearPen([x, y], [X[jx], Y[jy]]);
      if (ng < g[ns]) { g[ns] = ng; prev[ns] = cur; heapPush(heap, [ng, ns]); }
    }
  }
  if (end < 0) return null;
  const cells = []; for (let s = end; s >= 0; s = prev[s]) { const cell = s >> 1; cells.push([X[cell % nx], Y[(cell / nx) | 0]]); if (prev[s] < 0) break; }
  cells.reverse(); const pts = simplify([edge.anchors[0], ...cells, edge.anchors[1]]); return pts.length >= 2 ? pts : null;
}
function sideLoop(node, nodes, W, avoid) {
  const l = node.cx - node.w / 2, r = node.cx + node.w / 2, cy = node.cy, d = Math.min(10, node.h * 0.22);
  const free = dir => {
    const x0 = dir > 0 ? r : l, x1 = x0 + dir * 28; if (x1 < 4 || x1 > W - 4) return false;
    return !nodes.some(n => n !== node && n.cy + n.h / 2 > cy - d - 2 && n.cy - n.h / 2 < cy + d + 2 && (dir > 0 ? n.cx - n.w / 2 > x0 - 1 && n.cx - n.w / 2 < x1 + 2 : n.cx + n.w / 2 < x0 + 1 && n.cx + n.w / 2 > x1 - 2));
  };
  const pref = W - 4 - r >= l - 4 ? [1, -1] : [-1, 1], dir = pref.filter(d => !avoid || !avoid.has(d > 0 ? "right" : "left")).find(free) || pref.find(free);
  if (!dir) return null; const x = dir > 0 ? r : l, X = x + dir * 28;
  if (node.shape === "diamond") { const b = cy + node.h / 2 + 26; return [[x + dir * EDGE_GAP, cy], [X, cy], [X, b], [node.cx, b], [node.cx, cy + node.h / 2 + EDGE_GAP]]; }
  return [[x + dir * EDGE_GAP, cy - d], [X, cy - d], [X, cy + d], [x + dir * EDGE_GAP, cy + d]];
}
export function layout(data, kind, emphasis) {
  if (!data || typeof data !== "object" || data.kind !== kind || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || !data.nodes.length || data.nodes.length > (kind === "state" ? 8 : 6)) return null;
  const nodes = [], byId = new Map(), shapes = ["rect", "round", "diamond", "circle", "stadium", "other"]; let plain = 0;
  for (const raw of data.nodes) {
    if (!raw || typeof raw !== "object") return null;
    const id = typeof raw.id === "string" ? raw.id : raw.id == null ? "" : String(raw.id); if (!id || byId.has(id)) return null;
    const type = kind === "state" && ["start", "end", "plain"].includes(raw.type) ? raw.type : "plain", isMark = kind === "state" && (type === "start" || type === "end");
    if (!isMark) plain++;
    const shape = kind === "flowchart" ? (shapes.includes(raw.shape) ? raw.shape : "other") : "rect", label = isMark ? "" : typeof raw.label === "string" ? raw.label : raw.label == null ? "" : String(raw.label);
    if (!isMark && !label) return null; const n = sizeNode({ id, label, type, shape, isMark }, kind); nodes.push(n); byId.set(id, n);
  }
  if (kind === "state" && plain > 6) return null;
  const edges = [];
  for (const raw of data.edges) {
    if (!raw || typeof raw !== "object") return null;
    const a = byId.get(String(raw.from)), b = byId.get(String(raw.to)); if (!a || !b) return null;
    edges.push({ a, b, from: a.id, to: b.id, label: typeof raw.label === "string" ? raw.label : "", style: raw.style, arrow: raw.arrow });
  }
  const fan = new Map(nodes.map(n => [n.id, 0])), litId = pickEmphasis(nodes, emphasis);
  for (const e of edges) if (e.from !== e.to) fan.set(e.from, fan.get(e.from) + 1);
  for (const n of nodes) if (n.shape !== "diamond" && fan.get(n.id) > 1) n.w = Math.max(n.w, 20 + (fan.get(n.id) - 1) * 11);
  const adj = new Map(nodes.map(n => [n.id, []])); edges.forEach((e, i) => { if (e.from !== e.to) adj.get(e.from).push(i); });
  const color = new Map(nodes.map(n => [n.id, 0])), back = new Set();
  const dfs = id => { color.set(id, 1); for (const i of adj.get(id)) { const e = edges[i]; if (color.get(e.to) === 1) back.add(i); else if (color.get(e.to) === 0) dfs(e.to); } color.set(id, 2); };
  for (const n of nodes) if (color.get(n.id) === 0) dfs(n.id);
  const dagIdx = edges.map((_, i) => i).filter(i => edges[i].from !== edges[i].to && !back.has(i)), indeg = new Map(nodes.map(n => [n.id, 0])), out = new Map(nodes.map(n => [n.id, []]));
  for (const i of dagIdx) { const e = edges[i]; indeg.set(e.to, indeg.get(e.to) + 1); out.get(e.from).push(i); }
  const rank = new Map(nodes.map(n => [n.id, 0])), q = nodes.filter(n => !indeg.get(n.id)).map(n => n.id);
  while (q.length) { const id = q.shift(); for (const i of out.get(id)) { const e = edges[i]; rank.set(e.to, Math.max(rank.get(e.to), rank.get(id) + 1)); indeg.set(e.to, indeg.get(e.to) - 1); if (!indeg.get(e.to)) q.push(e.to); } }
  const maxRank = Math.max(0, ...nodes.map(n => rank.get(n.id))), layers = Array.from({ length: maxRank + 1 }, () => []);
  for (const n of nodes) { layers[rank.get(n.id)].push(n); if (n.w > W - 2 * M) return null; }
  const live = layers.filter(l => l.length), lhOf = l => Math.max(...l.map(n => n.h)), sumLh = live.reduce((s, l) => s + lhOf(l), 0);
  const rawGaps = live.slice(1).map((l, i) => kind === "state" ? (live[i].every(n => n.isMark) || l.every(n => n.isMark) ? MARK_GAP : STATE_GAP) : VGAP);
  const room = MAXH - 2 * TOP - sumLh, wantSum = rawGaps.reduce((s, g) => s + g, 0), fitGap = rawGaps.length ? Math.max(18, Math.floor(room / rawGaps.length)) : VGAP;
  const gaps = rawGaps.map(g => wantSum > room ? Math.min(g, fitGap) : g);
  let cursor = TOP, liveAt = 0;
  for (let r = 0; r <= maxRank; r++) {
    const layer = layers[r]; if (!layer.length) continue;
    const pos = []; let prevRight = -Infinity, anyParent = false;
    for (const n of layer) {
      const ps = dagIdx.filter(i => edges[i].to === n.id).map(i => edges[i].a).filter(p => p.x != null); if (ps.length) anyParent = true;
      const cx = ps.length ? Math.min(...ps.map(p => p.cx)) : W / 2; let x = clamp(cx - n.w / 2, M, W - M - n.w); if (prevRight > -Infinity && x < prevRight + GAPX) x = prevRight + GAPX;
      pos.push({ n, x }); prevRight = x + n.w;
    }
    const total = pos.reduce((s, p) => s + p.n.w, 0) + GAPX * (pos.length - 1); if (total > W - 2 * M) return null;
    const last = pos.at(-1).x + pos.at(-1).n.w;
    if (last > W - M) { const shift = last - (W - M); if (pos[0].x - shift >= M) for (const p of pos) p.x -= shift; else { let x = (W - total) / 2; for (const p of pos) { p.x = x; x += p.n.w + GAPX; } } }
    if (!anyParent && pos.length > 1) { let x = (W - total) / 2; for (const p of pos) { p.x = x; x += p.n.w + GAPX; } }
    for (const p of pos) { p.n.x = p.x; p.n.cx = p.x + p.n.w / 2; }
    const lh = lhOf(layer); for (const n of layer) n.cy = cursor + lh / 2; cursor += lh + (gaps[liveAt++] ?? 0);
  }
  const H = Math.ceil(TOP + sumLh + gaps.reduce((s, g) => s + g, 0) + TOP); if (H > MAXH) return null;
  const backDir = W - Math.max(...nodes.map(n => n.cx + n.w / 2)) >= Math.min(...nodes.map(n => n.cx - n.w / 2)) ? 1 : -1;
  for (const e of edges) e.routeKind = e.from === e.to ? "self" : rank.get(e.to) > rank.get(e.from) ? "fwd" : "back";
  const outBy = new Map(nodes.map(n => [n.id, []])), inBy = new Map(nodes.map(n => [n.id, []]));
  for (const e of edges) if (e.from !== e.to) { outBy.get(e.from).push(e); inBy.get(e.to).push(e); }
  for (const n of nodes) {
    const os = outBy.get(n.id);
    if (kind === "flowchart" && n.shape === "diamond") os.forEach((e, i) => { e.ss = i === 0 ? "bottom" : os.length === 2 && i === 1 ? (e.b.cx < n.cx ? "left" : "right") : i === 1 ? "right" : i === 2 ? "left" : ["bottom", "right", "left"][i % 3]; e.soff = 0; });
    else {
      const fw = os.filter(e => e.routeKind === "fwd").map((e, i) => ({ e, i })).sort((a, b) => (a.e.b.cx - b.e.b.cx) || (a.i - b.i));
      const share = fw.length > 1;   // state + plain flowchart nodes: one stem, then split (diamonds keep their corner rule)
      fw.forEach(({ e }) => { e.ss = "bottom"; e.soff = 0; if (share) e.stem = [n.cx, n.cy + n.h / 2 + 16]; });
      for (const e of os.filter(e => e.routeKind === "back")) { e.ss = backDir > 0 ? "right" : "left"; e.soff = 0; }
    }
    const used = { top: 0, bottom: 0, left: 0, right: 0 }; let topUsed = false;
    for (const e of inBy.get(n.id)) {
      let side;
      if (e.routeKind === "back") { side = backDir > 0 ? "right" : "left"; if (used[side]) side = side === "right" ? "left" : "right"; }
      else if (!topUsed) { side = "top"; topUsed = true; }
      else { const want = e.a.cx < n.cx - 0.5 ? "left" : "right", alt = want === "left" ? "right" : "left"; side = !used[want] ? want : !used[alt] ? alt : !used.bottom ? "bottom" : want; }
      e.ds = side; used[side]++;
    }
    for (const side of ["top", "bottom", "left", "right"]) {
      const list = inBy.get(n.id).filter(e => e.ds === side); if (!list.length) continue;
      const horiz = side === "top" || side === "bottom", room = (horiz ? n.w : n.h) - 20, gap = list.length > 1 && n.shape !== "diamond" ? Math.max(0, Math.min(20, room / (list.length - 1))) : 0;
      list.sort((a, b) => (horiz ? a.a.cx - b.a.cx : a.a.cy - b.a.cy) || edges.indexOf(a) - edges.indexOf(b)); list.forEach((e, i) => { e.doff = gap ? (i - (list.length - 1) / 2) * gap : 0; });
    }
    const bos = outBy.get(n.id).filter(e => e.routeKind === "back");
    if (n.shape !== "diamond" && bos.length > 1) { const gap = Math.max(0, Math.min(20, (n.h - 20) / (bos.length - 1))); bos.sort((a, b) => a.b.cy - b.b.cy || edges.indexOf(a) - edges.indexOf(b)); bos.forEach((e, i) => { e.soff = gap ? (i - (bos.length - 1) / 2) * gap : 0; }); }
  }
  const anchorAt = (n, side, off) => {
    let x = n.cx, y = n.cy, nx = 0, ny = 0;
    if (side === "bottom") { y += n.h / 2; ny = 1; x += off; } else if (side === "top") { y -= n.h / 2; ny = -1; x += off; } else if (side === "right") { x += n.w / 2; nx = 1; y += off; } else { x -= n.w / 2; nx = -1; y += off; }
    if (n.shape === "circle" && off) { const rr = Math.sqrt(Math.max(0, (n.w / 2) ** 2 - off * off)); if (side === "top" || side === "bottom") { x = n.cx + off; y = n.cy + ny * rr; } else { x = n.cx + nx * rr; y = n.cy + off; } }
    x += nx * EDGE_GAP; y += ny * EDGE_GAP;
    return [[x, y], [nx, ny]];
  };
  for (const e of edges) {
    if (e.routeKind === "self") { e.avoid = new Set([...outBy.get(e.a.id).map(o => o.ss), ...inBy.get(e.a.id).map(o => o.ds)]); continue; }
    const [[sx, sy], [snx, sny]] = anchorAt(e.a, e.ss, e.soff), [[tx, ty], [tnx, tny]] = anchorAt(e.b, e.ds, e.doff);
    e.anchors = [[sx, sy], [tx, ty]]; e.stubs = [e.stem || [sx + snx * 6, sy + sny * 6], [tx + tnx * 20, ty + tny * 20]];
  }
  const routed = [];
  for (const e of edges) {
    const pts = e.routeKind === "self" ? sideLoop(e.a, nodes, W, e.avoid) : routeEdge(e, nodes, W, H, routed); if (!pts) return null;
    e.pts = simplify(pts); e.d = pathD(e.pts); routed.push(...segsOf(e.pts));
    const p0 = e.pts.at(-2), p1 = e.pts.at(-1), dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1; e.head = { x: p1[0], y: p1[1], ux: dx / L, uy: dy / L };
  }
  for (const e of edges) {
    if (!e.label) { e.labelBox = null; continue; }
    const lines = wrapLabel(e.label, EFS, 120), lw = Math.max(...lines.map(l => textW(l, EFS))), lh = (lines.length - 1) * ELH + EFS, cand = [];
    for (const [a, b] of segsOf(e.pts)) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 12) continue;
      const vertical = Math.abs(dx) < 0.01, horizontal = Math.abs(dy) < 0.01; if (!vertical && !horizontal) continue;
      for (const t of (L >= 36 ? [0.5, 0.35, 0.65, 0.22, 0.78] : [0.5])) {
        const px = a[0] + dx * t, py = a[1] + dy * t, gap = 0.325 * EFS;
        if (vertical) cand.push({ x: px + gap, y: py - lh / 2, w: lw, h: lh }, { x: px - gap - lw, y: py - lh / 2, w: lw, h: lh });
        else cand.push({ x: px - lw / 2, y: py - gap - lh, w: lw, h: lh }, { x: px - lw / 2, y: py + gap, w: lw, h: lh });
      }
    }
    const placed = edges.filter(x => x.labelBox).map(x => x.labelBox); let box = null, best = Infinity;
    for (const b of cand) {
      if (b.x < 4 || b.y < 4 || b.x + b.w > W - 4 || b.y + b.h > H - 4) continue;
      if (nodes.some(n => rectHit(b, { x: n.cx - n.w / 2 - 2, y: n.cy - n.h / 2 - 2, w: n.w + 4, h: n.h + 4 }))) continue;
      if (edges.some(o => segsOf(o.pts).some(seg => segNearRect(seg, b, 2.2)))) continue;
      if (placed.some(p => rectHit({ x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 }, p))) continue;
      if (!(kind === "flowchart" && e.a.shape === "diamond")) { box = b; break; }
      const d = (b.x + b.w / 2 - e.pts[0][0]) ** 2 + (b.y + b.h / 2 - e.pts[0][1]) ** 2; if (d < best) { best = d; box = b; }
    }
    if (!box) return null; e.labelBox = { ...box, lines };
  }
  return { w: W, h: H, nodes, edges, litId };
}

/* == shared mock marks (Dec 23 look): tokens, measured words, soft wires, open heads, pattern, two-way pick == */
export const FONT = '"Space Grotesk", sans-serif';
export const TOK = { box: "var(--fig2-box)", line: "var(--fig2-line)", two: "var(--fig2-two)", twoD: "var(--fig2-two-d)", w: "var(--fig2-w)", m: "var(--fig2-m)", ink: "var(--fig2-ink)", acc: "var(--fig2-acc)", panel: "var(--fig2-panel)" };
export const r2 = v => +Number(v).toFixed(2);
const TWC = new WeakMap();
export function measureText(doc, s, size, weight) {
  let cache = TWC.get(doc); if (!cache) { cache = new Map(); TWC.set(doc, cache); }
  const key = weight + "|" + size + "|" + s, hit = cache.get(key); if (hit != null) return hit;
  let w = 0;
  try { const cv = doc.createElement("canvas"), cx = cv.getContext("2d"); cx.font = weight + " " + size + 'px "Space Grotesk", sans-serif'; w = cx.measureText(String(s)).width; } catch { w = String(s).length * size * 0.56; }
  cache.set(key, w); return w;
}
export function wrapByWidth(doc, s, size, weight, maxW) {
  const words = String(s ?? "").trim().split(/\s+/).filter(Boolean), out = [];
  if (!words.length) return [];
  let cur = "";
  const push = w => { if (cur) { out.push(cur); cur = ""; } const chars = [...w]; let chunk = ""; for (const ch of chars) { if (chunk && measureText(doc, chunk + ch, size, weight) > maxW) { out.push(chunk); chunk = ch; } else chunk += ch; } cur = chunk; };
  for (const w of words) {
    if (measureText(doc, w, size, weight) > maxW) { push(w); continue; }
    const cand = cur ? cur + " " + w : w;
    if (cur && measureText(doc, cand, size, weight) > maxW) { out.push(cur); cur = w; } else cur = cand;
  }
  if (cur) out.push(cur);
  return out.length ? out : [String(s)];
}
export function softPath(P, r = 12) {
  let d = `M${P[0]}`;
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]], L = (u, v) => Math.hypot(v[0] - u[0], v[1] - u[1]);
    const k = Math.min(r, L(a, b) / 2, L(b, c) / 2), q = (u, v, t) => [r2(u[0] + (v[0] - u[0]) * t / L(u, v)), r2(u[1] + (v[1] - u[1]) * t / L(u, v))];
    d += `L${q(b, a, k)}Q${b} ${q(b, c, k)}`;
  }
  return d + `L${P.at(-1)}`;
}
export function arrowPath(P) {
  const [a, b] = [P.at(-2), P.at(-1)], t = Math.atan2(b[1] - a[1], b[0] - a[0]), q = o => [r2(b[0] - Math.cos(t + o) * 9.5), r2(b[1] - Math.sin(t + o) * 9.5)];
  return `M${q(.68)}L${b}L${q(-.68)}`;
}
export function wire(doc, d, color, dash) {
  const attrs = { d, fill: "none", stroke: color, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", style: "" };
  if (dash) attrs["stroke-dasharray"] = dash;
  const el = E(doc, "path", attrs); el.setAttribute("class", "kf-wire"); return el;
}
export function head(doc, d, color) {
  const el = E(doc, "path", { d, fill: "none", stroke: color, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", style: "" }); el.setAttribute("class", "kf-arrow"); return el;
}
export function label(doc, s, x, y, o = {}) {
  const attrs = { x: r2(x), y: r2(y), "font-family": FONT, "font-size": o.size ?? 18, "font-weight": o.weight ?? 560, fill: o.fill ?? TOK.w };
  if (o.anchor && o.anchor !== "start") attrs["text-anchor"] = o.anchor;
  const el = E(doc, "text", attrs); el.setAttribute("class", o.cls || "kf-label"); el.textContent = String(s); return el;
}
export function patternDef(doc, kind) {
  let n = 1, id = "kf-p-" + kind + "-1";
  while (doc.getElementById(id)) id = "kf-p-" + kind + "-" + (++n);
  const defs = E(doc, "defs"), pat = E(doc, "pattern", { id, width: 10, height: 10, patternUnits: "userSpaceOnUse", patternTransform: "rotate(-45)" });
  pat.appendChild(E(doc, "rect", { width: 10, height: 10, fill: TOK.two }));
  pat.appendChild(E(doc, "rect", { y: 3, width: 10, height: 4, fill: TOK.twoD }));
  defs.appendChild(pat); return { defs, id };
}
export function pickTwo(items, emphasis) {
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [], out = [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    const id = items.filter(n => n.id === raw), lab = items.filter(n => n.label === raw), hit = id.length === 1 ? id[0] : lab.length === 1 ? lab[0] : null;
    if (hit && !out.includes(hit.id)) out.push(hit.id);
    if (out.length === 2) break;
  }
  return { one: out[0] ?? null, near: out[1] ?? null };
}
export function wayEdges(nodes, edges, nearId, oneId) {
  if (nearId == null || oneId == null || nearId === oneId) return new Set();
  const ids = new Set(nodes.map(n => n.id));
  if (!ids.has(nearId) || !ids.has(oneId)) return new Set();
  const adj = new Map(nodes.map(n => [n.id, []]));
  edges.forEach((e, i) => { if (e.from !== e.to && adj.has(e.from)) adj.get(e.from).push({ i, to: e.to }); });
  const path = (from, to) => {
    const prev = new Map([[from, null]]), q = [from];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const { i, to: v } of adj.get(u) || []) {
        if (prev.has(v)) continue;
        prev.set(v, { u, i });
        if (v === to) { const out = new Set(); let at = to; while (prev.get(at)) { const p = prev.get(at); out.add(p.i); at = p.u; } return out; }
        q.push(v);
      }
    }
    return null;
  };
  return path(nearId, oneId) || path(oneId, nearId) || new Set();
}
export function treePathEdges(edges, nearId, oneId) {
  if (nearId == null || oneId == null || nearId === oneId) return new Set();
  const par = new Map([[nearId, null]]), q = [nearId], adj = new Map();
  edges.forEach((e, i) => {
    if (!adj.has(e.from)) adj.set(e.from, []); if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from).push({ to: e.to, i }); adj.get(e.to).push({ to: e.from, i });
  });
  let hit = false;
  for (let qi = 0; qi < q.length && !hit; qi++) {
    const u = q[qi];
    for (const { to: v, i } of adj.get(u) || []) { if (par.has(v)) continue; par.set(v, { u, i }); if (v === oneId) { hit = true; break; } q.push(v); }
  }
  if (!par.has(oneId)) return new Set();
  const out = new Set(); let at = oneId;
  while (par.get(at)) { const p = par.get(at); out.add(p.i); at = p.u; }
  return out;
}
export async function awaitFonts(host) { try { if (host && host.__kfFonts && typeof host.__kfFonts.then === "function") await host.__kfFonts; } catch { /* ignore */ } }
