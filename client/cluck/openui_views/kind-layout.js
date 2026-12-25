// kind-layout.js — deterministic shared layout for Mermaid flowchart/state data + shared SVG text helpers (no library).
// Word levels (WQ/WN/WP), code words in Geist Mono, the halo writer and all width measuring live here once, for all 4 kinds.
// 20 units = 1rem; canvas 420 units wide (21rem), max 640 tall (32rem). Returns a scene or null (alt stays).
export const NS = "http://www.w3.org/2000/svg";
export const E = (doc, tag, attrs = {}) => { const el = doc.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, String(v)); return el; };
export const TXT = (doc, attrs, s) => { const el = E(doc, "text", attrs); el.textContent = String(s); return el; };
const W = 420, MAXH = 640, M = 8, TOP = 20, VGAP = 66, STATE_GAP = 68, MARK_GAP = 42, GAPX = 28, EDGE_GAP = 6, FS = 18, EFS = 17, LH = 26, ELH = 20, PADX = 16, PADY = 11, STEM_LEG = 21, TEXT_H = 21.3;
// balanced wrap for the general Flowchart / State layout; tw(text) = measured width of that text
function wrapLabel(label, tw, maxLine) {
  const s = String(label ?? ""); if (!s || tw(s) <= maxLine) return [s];
  let at = -1, score = Infinity;
  for (let i = 0; i < s.length; i++) if (s[i] === " ") {
    const a = s.slice(0, i), b = s.slice(i + 1); if (!a || !b || !b.trim()) continue;
    const sc = Math.max(tw(a), tw(b)); if (sc < score) { score = sc; at = i; }
  }
  if (at >= 0) return [...wrapLabel(s.slice(0, at), tw, maxLine), ...wrapLabel(s.slice(at + 1), tw, maxLine)];
  const out = []; let chunk = "";
  for (const ch of s) { if (chunk && tw(chunk + ch) > maxLine) { out.push(chunk); chunk = ch; } else chunk += ch; }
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
function sizeNode(n, kind, tw18, maxLine, size = FS, wordMax = 260) {
  if (n.isMark) { const w = 28; return { ...n, w, h: n.type === "start" ? 17.2 : w, lines: [], fs: size }; }
  const word = Math.max(...n.label.split(/\s+/).map(tw18)), lines = wrapLabel(n.label, tw18, Math.max(maxLine, Math.min(wordMax, word))), tw = Math.max(...lines.map(tw18)), blockH = (lines.length - 1) * LH + size, shape = kind === "flowchart" ? n.shape : "rect";
  let w, h;
  if (shape === "circle") w = h = 2 * Math.ceil(Math.hypot(tw / 2 + 6, blockH / 2 + 6));
  else if (shape === "diamond") { const R = 3, pad = 0.125 * size, b = (tw / 2) / R + ((lines.length - 1) * LH + 23) / 2 + pad * Math.hypot(1 / R, 1); w = Math.ceil(2 * R * b); h = Math.ceil(2 * b); }
  else { w = Math.ceil(Math.max(56, tw + 2 * PADX)); h = Math.ceil(Math.max(kind === "state" ? 48 : 44, blockH + 2 * PADY)); }
  return { ...n, shape, w, h, lines, fs: size, tw, cut: word > wordMax };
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
function sideLoop(node, nodes, W, avoid, up) {
  const l = node.cx - node.w / 2, r = node.cx + node.w / 2, cy = node.cy, d = 10, LOOP = 40;
  const free = dir => {
    const x0 = dir > 0 ? r : l, x1 = x0 + dir * LOOP; if (x1 < 4 || x1 > W - 4) return false;
    return !nodes.some(n => n !== node && n.cy + n.h / 2 > cy - d - 2 && n.cy - n.h / 2 < cy + d + 2 && (dir > 0 ? n.cx - n.w / 2 > x0 - 1 && n.cx - n.w / 2 < x1 + 2 : n.cx + n.w / 2 < x0 + 1 && n.cx + n.w / 2 > x1 - 2));
  };
  const pref = W - 4 - r >= l - 4 ? [1, -1] : [-1, 1], dir = pref.filter(d => !avoid || !avoid.has(d > 0 ? "right" : "left")).find(free) || (up ? 0 : pref.find(free));
  if (!dir) return null; const x = dir > 0 ? r : l, X = x + dir * LOOP;
  if (node.shape === "diamond") { const v = up ? -1 : 1, b = cy + v * (node.h / 2 + 40); return [[x + dir * EDGE_GAP, cy], [X, cy], [X, b], [node.cx, b], [node.cx, cy + v * (node.h / 2 + EDGE_GAP)]]; }
  return [[x + dir * EDGE_GAP, cy - d], [X, cy - d], [X, cy + d], [x + dir * EDGE_GAP, cy + d]];
}
function placeFlowX(nodes, layers, rank, edges, W, M, GAPX) {
  const byId = new Map(nodes.map(n => [n.id, n])), kids = new Map(nodes.map(n => [n.id, []])), pars = new Map(nodes.map(n => [n.id, []]));
  edges.forEach((e, i) => {
    if (e.from === e.to) return; const p = byId.get(e.from), c = byId.get(e.to); if (!p || !c || rank.get(c.id) !== rank.get(p.id) + 1) return;
    if (!kids.get(p.id).includes(c.id)) kids.get(p.id).push(c.id); pars.get(c.id).push({ p, i });
  });
  const cols = [], order = [], colOf = new Map(), cons = [];
  const newCol = n => { const id = cols.length, c = { nodes: [n], min: 0, max: W }; cols.push(c); colOf.set(n.id, id); return id; };
  for (const layer of layers) for (const n of layer) {
    if (!layer.length) continue;
    const ps = pars.get(n.id).sort((a, b) => a.i - b.i);
    if (!ps.length) { if (!colOf.has(n.id)) order.push(newCol(n)); continue; }
    const p = ps[0].p, pc = colOf.get(p.id), j = kids.get(p.id).indexOf(n.id);
    if (j === 0) { colOf.set(n.id, pc); cols[pc].nodes.push(n); continue; }
    const cc = newCol(n), right = j % 2 === 1, pi = order.indexOf(pc);
    order.splice(right ? pi + 1 : pi, 0, cc);
    const sep = p.shape === "diamond" ? p.w / 2 + 6 + 20 : 20;
    cons.push(right ? { a: pc, b: cc, gap: sep } : { a: cc, b: pc, gap: sep });
  }
  for (const layer of layers) {
    if (layer.length < 2) continue;
    const seq = layer.slice().sort((a, b) => order.indexOf(colOf.get(a.id)) - order.indexOf(colOf.get(b.id)));
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1], b = seq[i]; if (a === b) continue;
      const ca = colOf.get(a.id), cb = colOf.get(b.id); if (ca === cb) continue;
      cons.push({ a: ca, b: cb, gap: a.w / 2 + GAPX + b.w / 2 });
    }
  }
  for (const c of cols) {
    const half = Math.max(...c.nodes.map(n => n.w / 2)); c.min = M + half; c.max = W - M - half; if (c.min > c.max) return false;
  }
  const X = cols.map(c => clamp(W / 2, c.min, c.max));
  for (let it = 0; it < 500; it++) {
    let moved = false;
    for (const c of cons) {
      let d = c.gap - (X[c.b] - X[c.a]); if (d <= 1e-6) continue;
      const ma = Math.min(d / 2, X[c.a] - cols[c.a].min), mb = Math.min(d / 2, cols[c.b].max - X[c.b]);
      X[c.a] -= ma; X[c.b] += mb; let rem = d - ma - mb;
      const ra = Math.min(rem, X[c.a] - cols[c.a].min); X[c.a] -= ra; rem -= ra;
      const rb = Math.min(rem, cols[c.b].max - X[c.b]); X[c.b] += rb; rem -= rb;
      if (ma + mb + ra + rb > 1e-9) moved = true;
      if (rem > 1e-5) return false;
    }
    if (!moved) break;
  }
  for (const c of cons) if (X[c.b] - X[c.a] < c.gap - 1e-4) return false;
  let lo = Infinity, hi = -Infinity;
  cols.forEach((c, i) => { for (const n of c.nodes) { lo = Math.min(lo, X[i] - n.w / 2); hi = Math.max(hi, X[i] + n.w / 2); } });
  const sl = Math.max(...cols.map((c, i) => c.min - X[i])), sh = Math.min(...cols.map((c, i) => c.max - X[i]));
  const shift = clamp(W / 2 - (lo + hi) / 2, sl, sh);
  for (const n of nodes) { n.cx = X[colOf.get(n.id)] + shift; n.x = n.cx - n.w / 2; }
  return true;
}
const ORTHO_MIN = 20 - 1e-3, TAIL_MIN = 31;
function routeValid(pts, nodes, W, H) {
  const p = simplify(pts); if (p.length < 2) return null;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dx) > 0.01 && Math.abs(dy) > 0.01) return null;
    const len = Math.hypot(dx, dy);
    if (len < ORTHO_MIN || (i === p.length - 1 && p.length > 2 && len < TAIL_MIN)) return null;
    if (Math.min(a[0], b[0]) < 0.01 || Math.max(a[0], b[0]) > W - 0.01 || Math.min(a[1], b[1]) < 0.01 || Math.max(a[1], b[1]) > H - 0.01) return null;
    const x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
    for (const n of nodes) {
      const l = n.cx - n.w / 2, r = n.cx + n.w / 2, t = n.cy - n.h / 2, bo = n.cy + n.h / 2;
      if (x2 > l - 1 && x1 < r + 1 && y2 > t - 1 && y1 < bo + 1) return null;
    }
  }
  return p;
}
function topPaths(P, T, fromSide) {
  const [sx, sy] = P, [tx, ty] = T, dx = tx - sx, dy = ty - sy, adx = Math.abs(dx), out = [];
  if (adx < 0.01 && Math.abs(dy) > 0.01) { out.push([[sx, sy], [tx, ty]]); return out; }
  if (fromSide) {
    if (dy >= ORTHO_MIN && adx >= ORTHO_MIN) out.push([[sx, sy], [tx, sy], [tx, ty]]);
    if (dy >= 51 && adx >= ORTHO_MIN) out.push([[sx, sy], [sx, sy + 20], [tx, sy + 20], [tx, ty]]);
    return out;
  }
  if (dy >= 51 && adx >= ORTHO_MIN) out.push([[sx, sy], [sx, sy + 20], [tx, sy + 20], [tx, ty]]);
  if (dy >= TAIL_MIN && adx >= ORTHO_MIN) out.push([[sx, sy], [tx, sy], [tx, ty]]);
  return out;
}
function sidePaths(P, T, ds, lanes) {
  const [sx, sy] = P, [tx, ty] = T, dir = ds === "right" ? 1 : -1, out = [];
  const outDist = dir > 0 ? sx - tx : tx - sx, ady = Math.abs(ty - sy);
  if (ady < 0.01 && outDist >= ORTHO_MIN) out.push([[sx, sy], [tx, ty]]);
  if (ady >= ORTHO_MIN && outDist >= TAIL_MIN) out.push([[sx, sy], [sx, ty], [tx, ty]]);
  const local = dir > 0 ? Math.max(sx, tx) + 32 : Math.min(sx, tx) - 32, outer = dir > 0 ? lanes.right : lanes.left;
  if (ady >= ORTHO_MIN) {
    out.push([[sx, sy], [local, sy], [local, ty], [tx, ty]]);
    if (Math.abs(outer - local) > 0.01) out.push([[sx, sy], [outer, sy], [outer, ty], [tx, ty]]);
  }
  return out;
}
function routeOrtho(e, nodes, W, H, lanes) {
  const S = e.anchors[0], T = e.anchors[1], ss = e.ss, ds = e.ds, cands = [];
  const add = raw => { const p = routeValid(raw, nodes, W, H); if (p) cands.push(p); };
  if (e.routeKind === "back" && (ss === "left" || ss === "right")) {
    const [sx, sy] = S, [tx, ty] = T, dir = ss === "right" ? 1 : -1;
    if (ds === ss) {
      const lane = dir > 0 ? lanes.right : lanes.left;
      add([[sx, sy], [lane, sy], [lane, ty], [tx, ty]]);
      const local = dir > 0 ? Math.max(sx, tx) + 32 : Math.min(sx, tx) - 32;
      if (Math.abs(local - lane) > 0.01) add([[sx, sy], [local, sy], [local, ty], [tx, ty]]);
    }
    return cands[0] || null;
  }
  const fromSide = ss === "left" || ss === "right";
  const starts = [];
  if (e.stem && ss === "bottom" && e.routeKind === "fwd") starts.push({ prefix: [S], P: e.stem, spine: true });
  starts.push({ prefix: [], P: S, spine: false });
  for (const st of starts) {
    const P = st.P;
    if (ds === "top") {
      const paths = topPaths(P, T, fromSide && !st.spine);
      // shared stems prefer the horizontal branch at the stem over a centred 3-leg elbow
      const ordered = st.spine ? [...paths].sort((a, b) => a.length - b.length) : paths;
      for (const path of ordered) add([...st.prefix, ...path]);
    } else if (ds === "left" || ds === "right") {
      for (const path of sidePaths(P, T, ds, lanes)) add([...st.prefix, ...path]);
    }
    if (cands.length) break;
  }
  return cands[0] || null;
}
function ptSegDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}
function ptRectDist(px, py, r) {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w)), dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
}
function segHitsRect(a, b, r) {
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.x], [dx, r.x + r.w - a[0]], [-dy, a[1] - r.y], [dy, r.y + r.h - a[1]]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; }
    else { const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
  }
  return true;
}
function segRectDist(a, b, r) {
  if (segHitsRect(a, b, r)) return 0;
  let d = Math.min(ptRectDist(a[0], a[1], r), ptRectDist(b[0], b[1], r));
  for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) d = Math.min(d, ptSegDist(x, y, a, b));
  return d;
}
function headSegs(e) {
  const P = e.pts; if (!P || P.length < 2) return [];
  const a = P.at(-2), b = P.at(-1), t = Math.atan2(b[1] - a[1], b[0] - a[0]), q = o => [b[0] - Math.cos(t + o) * 9.5, b[1] - Math.sin(t + o) * 9.5];
  return [[q(.68), b], [b, q(-.68)]];
}
function rectDist(a, b) {
  const dx = Math.max(b.x - a.x - a.w, a.x - b.x - b.w, 0), dy = Math.max(b.y - a.y - a.h, a.y - b.y - b.h, 0);
  return Math.hypot(dx, dy);
}
// call after awaitFonts(host): every width is measured at the PICKED weight, so a box keeps its place and size when it is picked
// A graph that finds no room with names up to 260 wide gets a second and third try with narrower lines; a word is never cut for that
export function layout(data, kind, doc) {
  const scene = oldWays(data, kind, doc) || roomier(data, kind, doc) || roomier(data, kind, doc, WRAP);
  if (scene) mendWords(scene, kind, doc);
  return scene;
}
// last look at the words on the lines: only a word a student would read wrong is touched, every other drawing stays as it is
const APART = 22;   // two lines of one word group: the font box of 17 is nearly 22 high
function mendWords({ edges, nodes, h }, kind, doc) {
  for (const e of edges) if (e.labelBox && readsWrong(e, edges)) {
    const size = e.labelBox.fs, tw = s => measureText(doc, s, size, WP), cross = flaws(edges).cross;   // on its rows first, then one word per row
    [false, true].some(narrow => placeLabels(edges, nodes, W, h, kind, tw, size, { only: e, narrow, cross, loose: false, elh: APART }));   // no free place: the word stays
  }
  for (const { labelBox: b } of edges) if (b && b.lines.length > 1 && b.fs >= 17 && !(b.elh >= APART)) {
    const more = (b.lines.length - 1) * (APART - ELH); b.y -= more / 2; b.h += more; b.elh = APART;
  }
  // a word that does not show which line it belongs to (wordFault) moves to a place that passes every rule; no such place: it stays
  for (const e of edges) if (e.labelBox && wordFault(e, edges, e.labelBox, s => measureText(doc, s, e.labelBox.fs, WP), 0)) {
    const size = e.labelBox.fs, tw = s => measureText(doc, s, size, WP), cross = flaws(edges).cross;
    [{}, { one: true }, { narrow: true }].some(how => placeLabels(edges, nodes, W, h, kind, tw, size, { only: e, clear: true, ...how, cross, loose: false, elh: APART }));
  }
}
// (i) rows of two lines in one text row need ROW_GAP between them, unless a line runs between them over the whole shared row
// (ii) each row is nearer to its own wire than to any other wire  (iii) the word is no farther than FAR from its own line
const ROW_GAP = 32, FAR = 24, TIE = 0.2;
const rowsOf = (b, tw) => b.lines.map((s, k) => { const w = tw(s); return { x: b.side === "end" ? b.x + b.w - w : b.x, y: b.y + k * (b.elh || ELH), w, h: TEXT_H }; });
// the line as softPath draws it: corners rounded, so a word beside a corner is measured against what is on the screen
const drawnSegs = P => {
  const out = [P[0]], L = (u, v) => Math.hypot(v[0] - u[0], v[1] - u[1]);
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]], k = Math.min(12, L(a, b) / 2, L(b, c) / 2), q = v => [b[0] + (v[0] - b[0]) * k / L(b, v), b[1] + (v[1] - b[1]) * k / L(b, v)], p0 = q(a), p2 = q(c);
    for (let n = 0; n <= 8; n++) { const t = n / 8, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * b[1] + t * t * p2[1]]); }
  }
  out.push(P.at(-1));
  return segsOf(out);
};
// slack 0 = is the word at fault; above 0 = a new place must pass with that much to spare
function wordFault(e, edges, box, tw, slack) {
  const rows = rowsOf(box, tw), own = drawnSegs(e.pts), rest = edges.filter(o => o !== e).flatMap(o => drawnSegs(o.pts)), upright = edges.flatMap(o => segsOf(o.pts)).filter(isVert);
  const near = (segs, r) => Math.min(Infinity, ...segs.map(g => segRectDist(g[0], g[1], r)));
  if (Math.min(...rows.map(r => near([...own, ...headSegs(e)], r))) > FAR - 0.1 - slack) return true;
  if (rows.some(r => !(near(own, r) < near(rest, r) - TIE - slack))) return true;
  const others = edges.filter(o => o !== e && o.labelBox).flatMap(o => rowsOf(o.labelBox, tw));
  return rows.some(a => others.some(b => {
    const top = Math.max(a.y, b.y), bottom = Math.min(a.y + a.h, b.y + b.h); if (bottom - top <= 1 - slack) return false;
    const [l, r] = a.x <= b.x ? [a, b] : [b, a], from = l.x + l.w; if (r.x - from >= ROW_GAP + slack) return false;
    return !upright.some(([p, q]) => p[0] > from && p[0] < r.x && Math.min(p[1], q[1]) <= top + 0.5 && Math.max(p[1], q[1]) >= bottom - 0.5);
  }));
}
// no nearer to its own line than to another one, or far from the long leg of a line that goes back up
function readsWrong(e, edges, box = e.labelBox) {
  const near = o => Math.min(...[...segsOf(o.pts), ...headSegs(o)].map(([a, b]) => segRectDist(a, b, box)));
  if (!(near(e) < Math.min(Infinity, ...edges.filter(o => o !== e).map(near)) - 0.2)) return true;
  if (e.pts.length < 3 || !(e.pts.at(-1)[1] < e.pts[0][1] - 1)) return false;
  const long = segsOf(e.pts).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0];
  return segRectDist(long[0], long[1], box) > 20;
}
function oldWays(data, kind, doc) {
  // a diamond that loops to itself and has a line at its bottom corner gets one more try, with the loop over its top corner
  const self = Array.isArray(data?.edges) && data.edges.some(e => e && e.from === e.to);
  return attempt(data, kind, doc) || loopsLast(data, kind, doc) || (self ? attempt(data, kind, doc, true) || loopsLast(data, kind, doc, true) : null);
}
// a graph with no drawing so far: whole words only, smaller letters (never under 15), narrower boxes and the "more" room of place()
// [name size, width where a name wraps, gap between rows (0 = as before)]
// WRAP: the very last try also breaks a word on a line into rows this wide (never inside a word), so it fits between two lines
const ROOMY = [[18, 180, 0], [16, 100, 80], [16, 180, 0]], ROOMY_ELH = 23, WRAP = 70;
function roomier(data, kind, doc, wrap) {
  for (const [fs, maxLine, gap] of ROOMY) { const scene = place(data, kind, doc, maxLine, { fs, efs: 15 }, false, { gap, wrap }); if (scene) return scene; }
  return null;
}
// a row wider than the canvas goes on in a row of its own under it; returns the last row number and renumbers the ranks
function splitRows(layers, rank) {
  const rows = [];
  for (const layer of layers) {
    let row = [], width = 0;
    for (const n of layer) {
      if (row.length && width + GAPX + n.w > W - 2 * M) { rows.push(row); row = []; width = 0; }
      width += (row.length ? GAPX : 0) + n.w; row.push(n);
    }
    if (row.length) rows.push(row);
  }
  layers.splice(0, layers.length, ...rows);
  rows.forEach((row, r) => { for (const n of row) rank.set(n.id, r); });
  return rows.length - 1;
}
// a graph with no room in its own line order gets the lines of its loops last: then the way out of a loop goes down, the way in to the side
function loopsLast(data, kind, doc, up) {
  const order = loopLast(data); if (!order) return null;
  const again = attempt({ ...data, edges: order.map(i => data.edges[i]) }, kind, doc, up); if (!again) return null;
  const edges = []; order.forEach((i, k) => { edges[i] = again.edges[k]; });
  return { ...again, edges };
}
// the edge order with the lines that are part of a loop last, or null when that changes nothing
function loopLast(data) {
  const all = data && data.edges; if (!Array.isArray(all) || !all.every(e => e && typeof e === "object")) return null;
  const inLoop = e => { const seen = new Set(), todo = [e.to]; while (todo.length) { const id = todo.pop(); if (id === e.from) return true; if (seen.has(id)) continue; seen.add(id); for (const x of all) if (x.from === id) todo.push(x.to); } return false; };
  const loop = all.map(inLoop), order = all.map((_, i) => i).sort((a, b) => loop[a] - loop[b]);
  return order.some((i, k) => i !== k) ? order : null;
}
function attempt(data, kind, doc, up) {
  let first = null;
  for (const maxLine of [260, 180, 120]) { const scene = place(data, kind, doc, maxLine, null, up); if (!scene) continue; if (!isFaulty(scene)) return scene; first ||= scene; }
  if (!first) return null;
  for (const fs of [18, 17, 16, 15]) for (const maxLine of [260, 180, 120]) {
    const scene = place(data, kind, doc, maxLine, { fs, efs: Math.max(15, fs - 1) }, up); if (!scene) continue;
    const old = flaws(first.edges); return !first.cut && !old.bad && old.cross.length <= flaws(scene.edges).cross.length ? first : scene;
  }
  return null;
}
/* == repair: only for a drawing that cuts a word or has side lines too near, crossing, or starting in an arrow head (brief point 4b) == */
const LANE = 14, NEAR = 12, isVert = ([a, b]) => Math.abs(a[0] - b[0]) < 0.01, samePt = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02;
// lines of one box may share their first bit exactly: both are looked at from the point where they part
function partOf(A, B) {
  if (!samePt(A[0], B[0])) return [A, B];
  let a = A, b = B;
  while (a.length > 1 && b.length > 1) {
    const u = [a[1][0] - a[0][0], a[1][1] - a[0][1]], v = [b[1][0] - b[0][0], b[1][1] - b[0][1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if ((u[0] * v[0] + u[1] * v[1]) / (lu * lv) < 0.999) break;
    if (Math.abs(lu - lv) < 0.02) { a = a.slice(1); b = b.slice(1); } else if (lu < lv) { b = [a[1], ...b.slice(1)]; a = a.slice(1); } else { a = [b[1], ...a.slice(1)]; b = b.slice(1); }
  }
  return [a, b];
}
// bad = runs nearer than 12 + starts inside a foreign arrow head + crossings within 12 of a head; cross = the points where two lines cross
function flaws(edges) {
  let bad = 0; const cross = [], tips = edges.filter(e => e.arrow !== false).map(e => e.pts.at(-1));
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const [a, b] = partOf(edges[i].pts, edges[j].pts), joint = samePt(a[0], b[0]);
    for (const s of segsOf(a)) for (const t of segsOf(b)) {
      const sv = isVert(s), tv = isVert(t);
      if (sv === tv) {
        const o = sv ? 0 : 1, k = 1 - o, run = Math.min(Math.max(s[0][k], s[1][k]), Math.max(t[0][k], t[1][k])) - Math.max(Math.min(s[0][k], s[1][k]), Math.min(t[0][k], t[1][k]));
        if (run > 1 && Math.abs(s[0][o] - t[0][o]) < NEAR - 0.01) bad++;
      } else {
        const [v, h] = sv ? [s, t] : [t, s], x = v[0][0], y = h[0][1];
        if (x > Math.min(h[0][0], h[1][0]) - 0.5 && x < Math.max(h[0][0], h[1][0]) + 0.5 && y > Math.min(v[0][1], v[1][1]) - 0.5 && y < Math.max(v[0][1], v[1][1]) + 0.5 && !(joint && samePt([x, y], a[0]))) cross.push([x, y]);
      }
    }
    for (const [l, m] of [[edges[i], edges[j]], [edges[j], edges[i]]]) {
      if (m.arrow === false) continue;
      const T = m.pts.at(-1), p = m.pts.at(-2), L = Math.hypot(T[0] - p[0], T[1] - p[1]), ux = (T[0] - p[0]) / L, uy = (T[1] - p[1]) / L, dx = T[0] - l.pts[0][0], dy = T[1] - l.pts[0][1], along = dx * ux + dy * uy;
      if (along > -1 && along < 9.5 && Math.abs(dx * uy - dy * ux) < 7) bad++;
    }
  }
  for (const c of cross) if (tips.some(t => Math.hypot(t[0] - c[0], t[1] - c[1]) < NEAR)) bad++;
  return { bad, cross };
}
const isFaulty = scene => { if (scene.cut) return true; const f = flaws(scene.edges); return f.bad > 0 || f.cross.length > 0; };
// a side line leaves the boxes, runs up or down beside them and comes back to the same side
const isSideLine = P => { const n = P.length; return n > 3 && !isVert([P[n - 2], P[n - 1]]) && isVert([P[n - 3], P[n - 2]]) && !isVert([P[n - 4], P[n - 3]]) && (P[n - 1][0] - P[n - 2][0]) * (P[n - 3][0] - P[n - 4][0]) < 0; };
const ordersOf = a => a.length < 2 ? [a] : a.flatMap((x, i) => ordersOf([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
const portX = (n, right) => n.cx + (right ? 1 : -1) * (n.w / 2 + EDGE_GAP);
// one arrangement: every side line has a side and a place in the order (0 = inner). Returns the points per edge, or null when a rule is broken
function arrange(edges, nodes, order, local, wide) {
  const pts = new Map(), ends = [], level = new Map(order.map((o, k) => [o.e, k]));
  for (const e of edges) if (!level.has(e) && e.routeKind !== "self") {
    const P = e.pts.map(p => p.slice()), n = P.length; pts.set(e, P);
    if (e.ss === "left" || e.ss === "right") ends.push({ n: e.a, right: e.ss === "right", up: n > 2 ? Math.sign(P[1][1] - P[2][1]) : 0, k: -1, P, i: [0, 1] });
    if (e.ds === "left" || e.ds === "right") ends.push({ n: e.b, right: e.ds === "right", up: n > 2 ? Math.sign(P[n - 2][1] - P[n - 3][1]) : 0, k: -1, P, i: [n - 1, n - 2] });
  }
  for (const { e, right } of order) {
    const k = level.get(e), stem = e.ss === "bottom" || e.ss === "top" ? e.pts.slice(0, -3).map(p => p.slice()) : null, y0 = stem ? stem.at(-1)[1] : e.a.cy, up = Math.sign(y0 - e.b.cy);
    const P = [...(stem || [[0, y0]]), [0, y0], [0, e.b.cy], [0, e.b.cy]]; pts.set(e, P);
    if (!stem) ends.push({ n: e.a, right, up, k, P, i: [0, 1] });
    ends.push({ n: e.b, right, up: -up, k, P, i: [P.length - 1, P.length - 2] });
  }
  for (const n of nodes) for (const right of [true, false]) {
    const list = ends.filter(q => q.n === n && q.right === right); if (list.length > 3 || (list.length > 1 && n.isMark)) return null;
    list.sort((p, q) => q.up - p.up || (p.up > 0 ? p.k - q.k : q.k - p.k)); const gap = list.length > 2 ? LANE : 16;
    for (const [i, q] of list.entries()) {
      const off = (i - (list.length - 1) / 2) * gap; if (!q.up && off) return null;
      for (const j of q.i) q.P[j][1] = n.cy + off; q.P[q.i[0]][0] = portX(n, right);
    }
  }
  const span = P => { const a = P.at(-3)[1], b = P.at(-2)[1]; return [Math.min(a, b), Math.max(a, b)]; }, done = [];
  for (const { e, right } of order) {
    const P = pts.get(e), [lo, hi] = span(P), dir = right ? 1 : -1; let far = -Infinity;
    for (const n of nodes) if (!local || (n.cy + n.h / 2 > lo - 4 && n.cy - n.h / 2 < hi + 4)) far = Math.max(far, dir * n.cx + n.w / 2);
    let x = far + EDGE_GAP + 32;
    for (const d of done) if (d.right === right && Math.min(hi, d.hi) - Math.max(lo, d.lo) > -NEAR + 1) x = Math.max(x, d.x + (wide && d.word ? d.word + 24 : LANE));
    P.at(-3)[0] = P.at(-2)[0] = dir * x; done.push({ right, lo, hi, x, word: e.wordW || 0 });
  }
  for (const e of edges) if (e.routeKind === "self") {
    const at = new Set(ends.filter(q => q.n === e.a).map(q => q.right ? "right" : "left")), P = sideLoop(e.a, nodes, 420, at, e.up); if (!P) return null; pts.set(e, P);
  }
  for (const e of edges) {
    const P = simplify(pts.get(e)), S = segsOf(P); pts.set(e, P); if (P.length < 2) return null;
    for (const [i, [a, b]] of S.entries()) {
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < (i && i === S.length - 1 && e.routeKind !== "self" ? TAIL_MIN : ORTHO_MIN)) return null;
      for (const n of nodes) if (!((n === e.a && !i) || (n === e.b && i === S.length - 1)) && segNearRect([a, b], { x: n.cx - n.w / 2, y: n.cy - n.h / 2, w: n.w, h: n.h }, 1)) return null;
    }
  }
  return pts;
}
// tries the sides and orders of the side lines, fewest crossings first, and moves the figure sideways until every label has its room
// the search is complete up to 5 side lines; with more, the order is by length only
function repair(edges, nodes, W, H, label) {
  const side = edges.filter(e => e.routeKind !== "self" && isSideLine(e.pts)), len = e => Math.abs(e.a.cy - e.b.cy), found = [];
  side.sort((a, b) => len(a) - len(b));
  const orders = side.length > 5 ? () => l => [l] : () => ordersOf, was = new Map(side.map(e => [e, e.ds === "right"]));
  for (let bits = 0; bits < 1 << side.length; bits++) {
    const on = side.map((e, i) => ({ e, right: was.get(e) !== !!(bits >> i & 1) })), other = on.filter(o => o.right !== was.get(o.e)).length;
    for (const R of orders()(on.filter(o => o.right))) for (const L of orders()(on.filter(o => !o.right))) for (const local of [false, true]) for (const wide of side.some(e => e.wordW) ? [false, true] : [false]) {
      const pts = arrange(edges, nodes, [...R, ...L], local, wide); if (!pts) continue;
      const list = edges.map(e => ({ arrow: e.arrow, pts: pts.get(e) })), f = flaws(list); if (f.bad) continue;
      const xs = list.flatMap(l => l.pts.map(p => p[0])), lo = Math.max(4 - Math.min(...xs), M - Math.min(...nodes.map(n => n.cx - n.w / 2))), hi = Math.min(W - 4 - Math.max(...xs), W - M - Math.max(...nodes.map(n => n.cx + n.w / 2)));
      if (lo > hi) continue;
      const run = list.reduce((s, l) => s + segsOf(l.pts).reduce((t, [a, b]) => t + Math.hypot(b[0] - a[0], b[1] - a[1]), 0), 0);
      found.push({ pts, cross: f.cross, lo, hi, score: f.cross.length * 1e5 + other * 60 + run * 0.1 + Math.abs(clamp(0, lo, hi)) + (local ? 5 : 0) + (wide ? 10 : 0) });
    }
  }
  found.sort((a, b) => a.score - b.score);
  const home = nodes.map(n => n.cx);
  for (const loose of [false, true]) for (const f of found.slice(0, 40)) {
    const steps = [clamp(0, f.lo, f.hi)]; for (let d = Math.ceil(f.lo / 14) * 14; d < f.hi; d += 14) steps.push(d); steps.push(f.lo, f.hi); steps.sort((a, b) => Math.abs(a) - Math.abs(b));
    for (const dx of steps) {
      nodes.forEach((n, i) => { n.cx = home[i] + dx; n.x = n.cx - n.w / 2; });
      for (const e of edges) { e.pts = f.pts.get(e).map(p => [p[0] + dx, p[1]]); setHead(e); }
      if (label(f.cross.map(c => [c[0] + dx, c[1]]), loose)) return true;
    }
  }
  return false;
}
function setHead(e) { e.d = pathD(e.pts); const p0 = e.pts.at(-2), p1 = e.pts.at(-1), dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1; e.head = { x: p1[0], y: p1[1], ux: dx / L, uy: dy / L }; }
// words of a label: 120 is the limit for a break between words, one long word takes the free room. A width has 0.4 per letter to spare: Chrome 141 draws wider than it measures
const labelLines = (s, tw) => wrapLabel(s, tw, Math.max(120, ...s.split(/\s+/).map(tw))), drawnW = (s, tw) => tw(s) + 0.4 * s.length;
// more = only for a graph that got no drawing the old way: rows that are too wide are split, lines take any side of a box,
// two-line words on a line stand further apart
function place(data, kind, doc, maxLine, fix = null, up = false, more = null) {
  if (!data || typeof data !== "object" || data.kind !== kind || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || !data.nodes.length || data.nodes.length > (kind === "state" ? 8 : 6)) return null;
  const fs = fix ? fix.fs : FS, efs = fix ? fix.efs : EFS, tw18 = s => measureText(doc, s, fs, WP), twE = s => measureText(doc, s, efs, WP);
  const nodes = [], byId = new Map(), shapes = ["rect", "round", "diamond", "circle", "stadium", "other"]; let plain = 0;
  for (const raw of data.nodes) {
    if (!raw || typeof raw !== "object") return null;
    const id = typeof raw.id === "string" ? raw.id : raw.id == null ? "" : String(raw.id); if (!id || byId.has(id)) return null;
    const type = kind === "state" && ["start", "end", "plain"].includes(raw.type) ? raw.type : "plain", isMark = kind === "state" && (type === "start" || type === "end");
    if (!isMark) plain++;
    const shape = kind === "flowchart" ? (shapes.includes(raw.shape) ? raw.shape : "other") : "rect", label = isMark ? "" : typeof raw.label === "string" ? raw.label : raw.label == null ? "" : String(raw.label);
    if (!isMark && !label) return null; const n = sizeNode({ id, label, type, shape, isMark }, kind, tw18, maxLine, fs, fix ? W - 2 * M - 2 * PADX : 260); nodes.push(n); byId.set(id, n);
  }
  if (kind === "state" && plain > 6) return null;
  const edges = [];
  for (const raw of data.edges) {
    if (!raw || typeof raw !== "object") return null;
    const a = byId.get(String(raw.from)), b = byId.get(String(raw.to)); if (!a || !b) return null;
    edges.push({ a, b, from: a.id, to: b.id, label: typeof raw.label === "string" ? raw.label : "", style: raw.style, arrow: raw.arrow });
  }
  const fan = new Map(nodes.map(n => [n.id, 0]));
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
  let maxRank = Math.max(0, ...nodes.map(n => rank.get(n.id)));
  const layers = Array.from({ length: maxRank + 1 }, () => []);
  for (const n of nodes) { layers[rank.get(n.id)].push(n); if (n.w > W - 2 * M) return null; }
  if (more) maxRank = splitRows(layers, rank);
  const live = layers.filter(l => l.length), lhOf = l => Math.max(...l.map(n => n.h)), sumLh = live.reduce((s, l) => s + lhOf(l), 0);
  const rawGaps = live.slice(1).map((l, i) => more?.gap || (kind === "state" ? (live[i].every(n => n.isMark) || l.every(n => n.isMark) ? MARK_GAP : STATE_GAP) : VGAP));
  const room = MAXH - 2 * TOP - sumLh, wantSum = rawGaps.reduce((s, g) => s + g, 0), fitGap = rawGaps.length ? Math.max(kind === "state" ? 18 : 34, Math.floor(room / rawGaps.length)) : VGAP;
  const gaps = rawGaps.map(g => wantSum > room ? Math.min(g, fitGap) : g);
  const hasBack = edges.some(e => { const r1 = rank.get(e.from), r2 = rank.get(e.to); return e.from !== e.to && r2 <= r1; });
  const hasSelf = edges.some(e => e.from === e.to);
  const columns = kind === "flowchart" && placeFlowX(nodes, layers, rank, edges, W, Math.max(M, hasSelf ? 46 : hasBack ? 44 : M), GAPX);
  if (kind === "flowchart" && !columns && !more) return null;
  if (!columns) {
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
  }
  if (kind === "flowchart") {
    let cursor = TOP, liveAt = 0;
    for (let r = 0; r <= maxRank; r++) {
      const layer = layers[r]; if (!layer.length) continue;
      const lh = lhOf(layer); for (const n of layer) n.cy = cursor + lh / 2; cursor += lh + (gaps[liveAt++] ?? 0);
    }
  }
  let H = Math.ceil(TOP + sumLh + gaps.reduce((s, g) => s + g, 0) + TOP); if (H > MAXH) return null;
  for (const e of edges) e.routeKind = e.from === e.to ? "self" : rank.get(e.to) > rank.get(e.from) ? "fwd" : "back";
  const maxRight = Math.max(...nodes.map(n => n.cx + n.w / 2)) + EDGE_GAP, minLeft = Math.min(...nodes.map(n => n.cx - n.w / 2)) - EDGE_GAP;
  const lanes = { right: maxRight + 32, left: minLeft - 32 };
  const roomR = (W - 4) - lanes.right, roomL = lanes.left - 4;
  const backDir = roomR >= roomL && roomR >= 0 ? 1 : roomL >= 0 ? -1 : roomR >= roomL ? 1 : -1;
  const outBy = new Map(nodes.map(n => [n.id, []])), inBy = new Map(nodes.map(n => [n.id, []]));
  for (const e of edges) if (e.from !== e.to) { outBy.get(e.from).push(e); inBy.get(e.to).push(e); }
  for (const n of nodes) {
    const os = outBy.get(n.id);
    if (kind === "flowchart" && n.shape === "diamond") os.forEach((e, i) => { e.ss = i === 0 ? "bottom" : os.length === 2 && i === 1 ? (e.b.cx < n.cx ? "left" : "right") : i === 1 ? "right" : i === 2 ? "left" : ["bottom", "right", "left"][i % 3]; e.soff = 0; });
    else {
      const fw = os.filter(e => e.routeKind === "fwd").map((e, i) => ({ e, i })).sort((a, b) => (a.e.b.cx - b.e.b.cx) || (a.i - b.i));
      const share = fw.length > 1;
      const anchorY = n.cy + n.h / 2 + EDGE_GAP, fitsStem = fw.every(({ e }) => e.b.cy - e.b.h / 2 - EDGE_GAP - anchorY >= STEM_LEG + ORTHO_MIN);
      fw.forEach(({ e }) => { e.ss = "bottom"; e.soff = 0; if (share && fitsStem) e.stem = [n.cx, anchorY + STEM_LEG]; });
      if (share && !fitsStem) fw.slice(1).forEach(({ e }) => { e.ss = e.b.cx < n.cx ? "left" : "right"; e.soff = 0; });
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
      const horiz = side === "top" || side === "bottom", roomS = (horiz ? n.w : n.h) - 20, gap = list.length > 1 && n.shape !== "diamond" ? Math.max(0, Math.min(20, roomS / (list.length - 1))) : 0;
      list.sort((a, b) => (horiz ? a.a.cx - b.a.cx : a.a.cy - b.a.cy) || edges.indexOf(a) - edges.indexOf(b)); list.forEach((e, i) => { e.doff = gap ? (i - (list.length - 1) / 2) * gap : 0; });
    }
    const bos = outBy.get(n.id).filter(e => e.routeKind === "back");
    if (n.shape !== "diamond" && bos.length > 1) { const gap = Math.max(0, Math.min(20, (n.h - 20) / (bos.length - 1))); bos.sort((a, b) => a.b.cy - b.b.cy || edges.indexOf(a) - edges.indexOf(b)); bos.forEach((e, i) => { e.soff = gap ? (i - (bos.length - 1) / 2) * gap : 0; }); }
  }
  // a loop over the top needs that corner free, and head room: the whole figure moves down for it
  let lift = 0;
  for (const e of edges) if (up && e.routeKind === "self" && e.a.shape === "diamond") {
    const used = new Set([...outBy.get(e.a.id).map(o => o.ss), ...inBy.get(e.a.id).map(o => o.ds)]); if (!used.has("bottom")) continue;
    if (used.has("top")) return null;
    e.up = true; lift = Math.max(lift, Math.ceil(TOP + 40 - (e.a.cy - e.a.h / 2)));
  }
  if (lift) { for (const n of nodes) n.cy += lift; for (const e of edges) if (e.stem) e.stem = [e.stem[0], e.stem[1] + lift]; H += lift; if (H > MAXH) return null; }
  const anchorAt = (n, side, off) => {
    let x = n.cx, y = n.cy, nx = 0, ny = 0;
    if (side === "bottom") { y += n.h / 2; ny = 1; x += off; } else if (side === "top") { y -= n.h / 2; ny = -1; x += off; } else if (side === "right") { x += n.w / 2; nx = 1; y += off; } else { x -= n.w / 2; nx = -1; y += off; }
    x += nx * EDGE_GAP; y += ny * EDGE_GAP;
    return [[x, y], [nx, ny]];
  };
  if (more) {
    if (!routeAnySide(edges, nodes, W)) return null;
    H = Math.ceil(Math.max(H - TOP, ...edges.flatMap(e => e.pts.map(p => p[1]))) + TOP); if (H > MAXH) return null;
    const cross = flaws(edges).cross;
    const scene = { w: W, h: H, nodes, edges, cut: nodes.some(n => n.cut) };
    return !scene.cut && placeLabels(edges, nodes, W, H, kind, twE, efs, { cross, loose: false, elh: ROOMY_ELH, wrap: more.wrap }) ? scene : null;
  }
  for (const e of edges) {
    if (e.routeKind === "self") { e.avoid = new Set([...outBy.get(e.a.id).map(o => o.ss), ...inBy.get(e.a.id).map(o => o.ds)]); continue; }
    // two columns a few units apart: one end slides along its box, so the line is straight instead of a jog under 20 (which has no route)
    if (e.ss === "bottom" && e.ds === "top" && !e.stem) {
      const d = e.b.cx + e.doff - e.a.cx - e.soff, slides = (n, off) => !n.isMark && n.shape !== "diamond" && Math.abs(off) <= n.w / 2 - CORNER;
      if (Math.abs(d) > 0.01 && Math.abs(d) < 20) { if (slides(e.a, e.soff + d)) e.soff += d; else if (slides(e.b, e.doff - d)) e.doff -= d; }
    }
    const [[sx, sy], [snx, sny]] = anchorAt(e.a, e.ss, e.soff), [[tx, ty], [tnx, tny]] = anchorAt(e.b, e.ds, e.doff);
    e.anchors = [[sx, sy], [tx, ty]]; e.stubs = [e.stem || [sx + snx * 6, sy + sny * 6], [tx + tnx * 20, ty + tny * 20]];
  }
  for (const e of edges) {
    let pts = null;
    if (e.routeKind === "self") pts = sideLoop(e.a, nodes, W, e.avoid, e.up);
    else pts = routeOrtho(e, nodes, W, H, lanes);
    if (!pts) return null;
    e.pts = simplify(pts); setHead(e);
  }
  // a loop under the lowest diamond ends below the frame: that figure gets taller, with the same room under it as under a box
  const low = Math.max(0, ...edges.filter(e => e.routeKind === "self").flatMap(e => e.pts.map(p => p[1])));
  if (low > H - 1) { H = Math.ceil(low + TOP); if (H > MAXH) return null; }
  if (fix) for (const e of edges) e.wordW = e.label ? Math.max(...labelLines(e.label, twE).map(l => drawnW(l, twE))) : 0;
  const scene = { w: W, h: H, nodes, edges, cut: nodes.some(n => n.cut) || (!fix && edges.some(e => e.label && Math.max(...e.label.split(/\s+/).map(twE)) > 120)) };
  if (fix) return !scene.cut && repair(edges, nodes, W, H, (cross, loose) => placeLabels(edges, nodes, W, H, kind, twE, efs, { cross, loose })) ? scene : null;
  return placeLabels(edges, nodes, W, H, kind, twE, efs, null) ? scene : null;
}
/* == any side: only for a graph that got no drawing above. Each line, shortest first, takes the best free path from any side of its box == */
const SIDES = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
function portsOf(n) {
  return Object.entries(SIDES).flatMap(([side, [nx, ny]]) => {
    const half = ny ? n.w / 2 - CORNER : n.h / 2 - 10, step = ny ? 16 : 12, point = n.isMark || n.shape === "diamond" || n.shape === "circle";
    return (point || half < step ? [0] : [0, -step, step]).map(off => ({ side, nx, ny, off, x: n.cx + nx * (n.w / 2 + EDGE_GAP) + (ny ? off : 0), y: n.cy + ny * (n.h / 2 + EDGE_GAP) + (nx ? off : 0) }));
  });
}
// paths with at most 4 bends that leave p outwards and arrive at q from outside
function anyPaths(p, q, xs, ys) {
  const S = [p.x, p.y], T = [q.x, q.y], out = [];
  if (Math.abs(p.x - q.x) < 0.01 || Math.abs(p.y - q.y) < 0.01) out.push([S, T]);
  if (p.ny && q.ny) { for (const y of ys) out.push([S, [p.x, y], [q.x, y], T]); for (const x of xs) out.push([S, [p.x, p.y + 20 * p.ny], [x, p.y + 20 * p.ny], [x, q.y + 31 * q.ny], [q.x, q.y + 31 * q.ny], T]); }
  else if (p.nx && q.nx) { for (const x of xs) out.push([S, [x, p.y], [x, q.y], T]); }
  else if (p.ny) { out.push([S, [p.x, q.y], T]); for (const x of xs) out.push([S, [p.x, p.y + 20 * p.ny], [x, p.y + 20 * p.ny], [x, q.y], T]); }
  else { out.push([S, [q.x, p.y], T]); for (const x of xs) out.push([S, [x, p.y], [x, q.y + 31 * q.ny], [q.x, q.y + 31 * q.ny], T]); }
  return out.filter(P => P.length < 2 || ((P[1][0] - S[0]) * p.nx + (P[1][1] - S[1]) * p.ny > 0 && (P.at(-2)[0] - T[0]) * q.nx + (P.at(-2)[1] - T[1]) * q.ny > 0));
}
function routeAnySide(edges, nodes, W) {
  const low = Math.max(...nodes.map(n => n.cy + n.h / 2)), right = Math.max(...nodes.map(n => n.cx + n.w / 2)), left = Math.min(...nodes.map(n => n.cx - n.w / 2));
  const xs = new Set(), ys = new Set([low + 26, low + 40]);
  for (let k = 0; k < 4; k++) { xs.add(right + 26 + 14 * k); xs.add(left - 26 - 14 * k); }
  for (const n of nodes) { for (const x of [n.cx, n.cx - n.w / 2 - 20, n.cx + n.w / 2 + 20]) xs.add(x); ys.add(n.cy - n.h / 2 - 26); ys.add(n.cy + n.h / 2 + 26); ys.add(n.cy + n.h / 2 + 40); }
  const X = [...xs].filter(x => x >= 4 && x <= W - 4), Y = [...ys].filter(y => y >= 4 && y <= MAXH - TOP);
  const far = e => Math.hypot(e.a.cx - e.b.cx, e.a.cy - e.b.cy), done = [];
  for (const e of [...edges].sort((a, b) => far(a) - far(b))) {
    const found = [];
    for (const p of portsOf(e.a)) for (const q of portsOf(e.b)) {
      if (e.a === e.b && p.side === q.side && p.off === q.off) continue;
      // a line down leaves the bottom and enters the top; every other choice costs a little
      const odd = (p.side === "bottom" ? 0 : 25) + (q.side === "top" ? 0 : 25) + Math.abs(p.off) + Math.abs(q.off);
      for (const raw of anyPaths(p, q, X, Y)) {
        let score = odd + (raw.length - 2) * 30;
        for (let i = 1; i < raw.length; i++) score += Math.abs(raw[i][0] - raw[i - 1][0]) + Math.abs(raw[i][1] - raw[i - 1][1]);
        found.push({ raw, score });
      }
    }
    found.sort((a, b) => a.score - b.score);
    let best = null, least = Infinity;
    for (const f of found) {
      if (f.score >= least) break;
      const pts = routeValid(f.raw, nodes, W, MAXH); if (!pts) continue;
      // 10 free beside every box (a diamond's stroke reaches 4 past its tips), but for the first leg out and the last leg in
      const S = segsOf(pts); if (nodes.some(n => S.some((s, i) => !(n === e.a && !i) && !(n === e.b && i === S.length - 1) && segNearRect(s, { x: n.cx - n.w / 2, y: n.cy - n.h / 2, w: n.w, h: n.h }, 10)))) continue;
      const line = { pts, arrow: e.arrow }; let bad = 0, cross = 0;
      for (const other of done) { const r = flaws([other, line]); bad += r.bad; cross += r.cross.length; if (bad) break; }
      if (!bad && f.score + cross * 500 < least) { least = f.score + cross * 500; best = pts; }
    }
    if (!best) return false;
    e.pts = best; setHead(e); done.push({ pts: best, arrow: e.arrow });
  }
  return true;
}
// fix = null: the look of today. fix = { cross, loose }: whole words, 12 free around a crossing; loose = also a place that is not the best for its line
// fix.only = one edge: only its word is placed again, with more gaps to try; false leaves its old place
function placeLabels(edges, nodes, W, H, kind, twE, efs, fix) {
  if (!fix?.only) for (const e of edges) e.labelBox = null;
  for (const e of fix?.only ? [fix.only] : edges) {
    if (!e.label) continue;
    const lines = fix?.wrap ? wrapLabel(e.label, twE, Math.max(fix.wrap, ...e.label.split(/\s+/).map(twE))) : fix?.one ? [e.label] : fix?.narrow ? wrapLabel(e.label, twE, Math.max(...e.label.split(/\s+/).map(twE))) : fix ? labelLines(e.label, twE) : wrapLabel(e.label, twE, 120), lw = Math.max(...lines.map(l => fix ? drawnW(l, twE) : twE(l))), lh = (lines.length - 1) * (fix?.elh || ELH) + TEXT_H, cand = [];
    const legs = segsOf(e.pts), segLen = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]); if (e.routeKind === "back" || (fix?.elh && e.pts.at(-1)[1] < e.pts[0][1] - 1)) { legs.sort((p, q) => segLen(q) - segLen(p)); if (fix && !fix.loose) legs.length = 1; }   // a back line: beside its long leg first
    for (const [a, b] of legs) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 12) continue;
      const vertical = Math.abs(dx) < 0.01, horizontal = Math.abs(dy) < 0.01; if (!vertical && !horizontal) continue;
      const ts = L >= 60 ? [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85] : L >= 36 ? [0.5, 0.35, 0.65, 0.25, 0.75] : L >= 20 ? [0.5, 0.3, 0.7] : [0.5];
      for (const gap of fix?.clear ? [8, 10, 12, 14, 18, 24, 28] : fix?.only ? [8, 10, 12, 14, 18, 24] : fix && !fix.loose ? [10, 14, 18] : [10, 14, 18, 24, 32]) for (const t of ts) {
        const px = a[0] + dx * t, py = a[1] + dy * t;
        if (fix?.clear) for (const f of [0, 0.5, 1]) {   // a word that moves may also hang off either end of its leg
          if (horizontal) cand.push({ x: px - lw * f, y: py - gap - lh, w: lw, h: lh }, { x: px - lw * f, y: py + gap, w: lw, h: lh });
          else cand.push({ x: px + gap, y: py - lh * f, w: lw, h: lh }, { x: px - gap - lw, y: py - lh * f, w: lw, h: lh, side: "end" });
        }
        if (vertical) cand.push({ x: px + gap, y: py - lh / 2, w: lw, h: lh }, { x: px - gap - lw, y: py - lh / 2, w: lw, h: lh, side: "end" });
        else cand.push({ x: px - lw / 2, y: py - gap - lh, w: lw, h: lh }, { x: px - lw / 2, y: py + gap, w: lw, h: lh });
      }
    }
    const placed = edges.filter(x => x !== e && x.labelBox).map(x => x.labelBox), marksOf = o => [...segsOf(o.pts), ...headSegs(o)], obs = edges.flatMap(marksOf), mine = marksOf(e), others = edges.filter(o => o !== e).flatMap(marksOf);
    const nearest = (segs, r) => Math.min(Infinity, ...segs.map(g => segRectDist(g[0], g[1], r)));
    let box = null, best = Infinity, spare = null, gain = -Infinity;
    for (const b of cand) {
      if (b.x < 4 || b.y < 4 || b.x + b.w > W - 6 || b.y + b.h > H - 4) continue;
      const cb = { x: b.x - 1, y: b.y - 1, w: b.w + 5, h: b.h + 3 };
      if (nodes.some(n => rectDist(cb, { x: n.cx - n.w / 2, y: n.cy - n.h / 2, w: n.w, h: n.h }) < 3)) continue;
      if (placed.some(p => rectDist(cb, p) < 4 || rectHit(cb, p))) continue;
      if (obs.some(seg => segRectDist(seg[0], seg[1], cb) < 6.4)) continue;
      if (fix && fix.cross.some(c => ptRectDist(c[0], c[1], cb) < 14)) continue;
      const lead = nearest(others, b) - nearest(mine, b); if (fix?.only && readsWrong(e, edges, b)) continue;
      if (lead < (fix?.elh && !fix.only ? 3 : 1)) { if (!fix?.clear && lead > gain) { gain = lead; spare = b; } continue; }   // the word belongs to the line it stands next to
      if (fix?.clear) {   // of the places that pass, the one closest to its line, then the one closest to where it stood
        const cost = nearest(segsOf(e.pts), b) + 0.02 * rectDist(b, e.labelBox);
        if (cost < best && !wordFault(e, edges, { ...b, lines, elh: fix.elh }, twE, 0.3)) { best = cost; box = b; }
        continue;
      }
      if (!(kind === "flowchart" && e.a.shape === "diamond")) { box = b; break; }
      const d = (b.x + b.w / 2 - e.pts[0][0]) ** 2 + (b.y + b.h / 2 - e.pts[0][1]) ** 2; if (d < best) { best = d; box = b; }
    }
    box ||= !fix || fix.loose ? spare : null; if (!box) return false; e.labelBox = { ...box, lines, fs: efs, elh: fix?.elh };
  }
  return true;
}

/* == shared mock marks (Dec 23 look): tokens, measured words, soft wires, open heads, pattern, two-way pick == */
export const FONT = '"Space Grotesk", sans-serif';
export const TOK = { box: "var(--fig2-box)", line: "var(--fig2-line)", two: "var(--fig2-two)", twoD: "var(--fig2-two-d)", twoW: "var(--fig2-two-w)", w: "var(--fig2-w)", m: "var(--fig2-m)", d: "var(--fig2-d)", ink: "var(--fig2-ink)", acc: "var(--fig2-acc)", panel: "var(--fig2-panel)" };
export const r2 = v => +Number(v).toFixed(2);
// WORD LEVELS (Tony, Dec 23): the only place that holds the weights. quiet word, name, picked name / word of the way
export const WQ = 530, WN = 620, WP = 700;
// ONE corner for every box of every kind, whatever shape the source asks for (Tony, Dec 23: no oval, no pill). Only the decision diamond and the State rings differ
export const CORNER = 14;
// CODE RULE (Tony, Dec 23): in Space Grotesk () closes into a zero, so a word with a call or an empty pair is always Geist Mono; drawn (label) and measured (measureText) by this one rule
const faceOf = s => /\w\(.*\)|\(\)|\[\]|\{\}/.test(s) ? '"Geist Mono"' : FONT;
const TWC = new WeakMap();
export function measureText(doc, s, size, weight) {   // geometricPrecision: Chrome 141 else rounds a width to whole px, newer Chrome does not
  let cache = TWC.get(doc); if (!cache) { cache = new Map(); TWC.set(doc, cache); }
  const font = weight + " " + size + "px " + faceOf(String(s)); let ready = true; try { ready = doc.fonts.check(font); } catch { /* no FontFaceSet */ }
  const key = ready + "|" + font + "|" + s, hit = cache.get(key); if (hit != null) return hit;   // a width of the stand-in font is never kept for the real one
  let w = 0;
  try { const cv = doc.createElement("canvas"), cx = cv.getContext("2d"); cx.font = font; cx.textRendering = "geometricPrecision"; w = cx.measureText(String(s)).width; } catch { w = String(s).length * size * 0.56; }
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
function label(doc, s, x, y, o) {
  const attrs = { x: r2(x), y: r2(y), "font-family": faceOf(String(s)), "font-size": o.size, "font-weight": o.weight, fill: o.fill, "paint-order": o.halo && "stroke", stroke: o.halo, "stroke-width": o.halo && 3, "stroke-linejoin": o.halo && "round" };
  if (o.anchor && o.anchor !== "start") attrs["text-anchor"] = o.anchor;
  const el = E(doc, "text", attrs); el.setAttribute("class", o.cls); el.textContent = String(s); return el;
}
// the ONE writer of a word on a patterned part: always with the halo in the ground colour of the pattern
const patternWord = (doc, s, x, y, size) => label(doc, s, x, y, { size, weight: WP, fill: TOK.twoW, halo: TOK.two, anchor: "middle", cls: "kf-name" });
// name lines of a part, centred on (x, y). state "one" = asked, "near" = second, else quiet; quiet = tone of a quiet name (leaves dim, boxes do not)
export function nameWords(doc, lines, x, y, lineH, state, quiet = TOK.w, size = 18) {
  return lines.map((s, i) => { const by = y + 0.35 * size + (i - (lines.length - 1) / 2) * lineH; return state === "near" ? patternWord(doc, s, x, by, size) : label(doc, s, x, by, { size, weight: state === "one" ? WP : WN, fill: state === "one" ? TOK.ink : quiet, anchor: "middle", cls: "kf-name" }); });
}
// a word on a line: bright on the way, one step quieter at rest, a helper word (--fig2-d) while a part is picked
export const lineWord = (doc, s, x, y, way, any, anchor, size = 17) => label(doc, s, x, y, { size, weight: way ? WP : WQ, fill: way ? TOK.w : any ? TOK.d : TOK.m, anchor, cls: "kf-word" });
export const boxWords = (doc, b, way, any) => b.lines.map((s, k) => lineWord(doc, s, b.side === "end" ? b.x + b.w : b.x, b.y + 16.3 + k * (b.elh || ELH), way, any, b.side, b.fs));
const TILE = 10;   // side of one pattern tile in drawing units (they grow with the figure); the dark bar is 0.4 of it
export function patternDef(doc, kind) {
  let n = 1, id = "kf-p-" + kind + "-1";
  while (doc.getElementById(id)) id = "kf-p-" + kind + "-" + (++n);
  const defs = E(doc, "defs"), pat = E(doc, "pattern", { id, width: TILE, height: TILE, patternUnits: "userSpaceOnUse", patternTransform: "rotate(-45)" });
  pat.appendChild(E(doc, "rect", { width: TILE, height: TILE, fill: TOK.two }));
  pat.appendChild(E(doc, "rect", { y: 0.3 * TILE, width: TILE, height: 0.4 * TILE, fill: TOK.twoD }));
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
