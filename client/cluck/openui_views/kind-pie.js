// kind-pie.js — round pie drawing: slices in text order, grey (given) fills parted by a ground gap, one amber lit slice.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Amber only a single uniquely named slice; null = alt fallback.
import { E, TXT, textW, wrapLabel } from "./kind-layout.js";
import { V6C, v6Text, v6Bold, v6Line, v6Box, v6Wrap } from "./views.js";
const W = 420, MAXH = 640, M = 26, TOP = 20, FS = 20, MLH = 29, TLH = 36, TFS = 25, GAPW = 2.5, RADII = [132, 124, 116, 108, 100, 92, 80, 68, 56, 44, 32];
let gapSeq = 0;
const norm = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function pickSlice(slices, emphasis) {
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [];
  for (const raw of list) { if (typeof raw !== "string" || !raw) continue; const hits = slices.map((s, i) => ({ s, i })).filter(x => x.s.label === raw); if (hits.length === 1) return hits[0].i; }
  return -1;
}
function insideBox(box, a0, span, R, full) {
  const pts = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h], [box.x + box.w / 2, box.y], [box.x + box.w / 2, box.y + box.h], [box.x, box.y + box.h / 2], [box.x + box.w, box.y + box.h / 2], [box.x + box.w / 2, box.y + box.h / 2]];
  if (full) return pts.every(([x, y]) => Math.hypot(x, y) <= R - 5);
  const ex = Math.cos(a0) * R, ey = Math.sin(a0) * R, fx = Math.cos(a0 + span) * R, fy = Math.sin(a0 + span) * R;
  return pts.every(([x, y]) => { const r = Math.hypot(x, y), t = norm(Math.atan2(y, x) - a0); return r <= R - 5 && t <= span - 0.0005 && distSeg(x, y, 0, 0, ex, ey) >= 3 && distSeg(x, y, 0, 0, fx, fy) >= 3; });
}
function drawPieOld(data, host, emphasis) {
  if (!data || typeof data !== "object" || data.kind !== "pie" || typeof data.title !== "string" || !Array.isArray(data.slices)) return null;
  const slices = data.slices; if (slices.length < 1 || slices.length > 5) return null;
  let total = 0;
  for (const s of slices) { if (!s || typeof s !== "object" || typeof s.label !== "string" || !s.label.trim() || typeof s.value !== "number" || !Number.isFinite(s.value) || s.value <= 0) return null; total += s.value; }
  if (!Number.isFinite(total) || total <= 0) return null;
  const title = data.title.trim();
  let titleLines = [], titleH = 0;
  if (title) { titleLines = wrapLabel(title, TFS, W - 2 * M - 8); if (titleLines.some(l => textW(l, TFS) > W - 2 * M - 8 + 0.01)) return null; titleH = (titleLines.length - 1) * TLH + 42; }
  const labels = slices.map((s, i) => {
    const nameLines = wrapLabel(s.label, FS, 110), value = String(s.value), texts = [...nameLines, value];
    if (texts.some(l => textW(l, FS) > 136 + 0.01)) return null;
    return { i, nameLines, texts, w: Math.ceil(Math.max(...texts.map(l => textW(l, FS)))) + 8, h: (texts.length - 1) * MLH + 34 };
  });
  if (labels.some(l => !l)) return null;
  const litIdx = pickSlice(slices, emphasis), angles = []; let cur = -Math.PI / 2;
  for (const s of slices) { const span = s.value / total * 2 * Math.PI; angles.push({ a0: cur, span, a1: cur + span, mid: cur + span / 2 }); cur += span; }
  const gapTop = title ? 18 : 0, contentTop = TOP + (title ? titleH + gapTop : 0);
  const place = (R) => {
    const boxes = labels.map(li => ({ ...li, place: "in", box: null }));
    for (const b of boxes) {
      const g = angles[b.i], full = slices.length === 1;
      if (full) { const box = { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }; if (insideBox(box, g.a0, g.span, R, true)) { b.box = box; continue; } }
      else {
        let found = null;
        for (const d of [0.5, 0.55, 0.45, 0.6, 0.4, 0.65, 0.35, 0.7, 0.3, 0.75, 0.25, 0.78, 0.22]) {
          const cx = Math.cos(g.mid) * d * R, cy = Math.sin(g.mid) * d * R, box = { x: cx - b.w / 2, y: cy - b.h / 2, w: b.w, h: b.h };
          if (insideBox(box, g.a0, g.span, R, false)) { found = box; break; }
        }
        if (found) { b.box = found; continue; }
      }
      b.place = "out";
      const side = Math.cos(g.mid) >= 0 ? "right" : "left";
      b.box = { x: side === "right" ? R + 14 : -(R + 14) - b.w, y: Math.sin(g.mid) * R - b.h / 2, w: b.w, h: b.h };
    }
    for (const side of ["left", "right"]) {
      const list = boxes.filter(b => b.place === "out" && (b.box.x >= 0) === (side === "right")).sort((a, b) => a.box.y - b.box.y);
      for (const b of list) if (b.box.x < -184 || b.box.x + b.box.w > 184) return null;
      for (let i = 1; i < list.length; i++) { const p = list[i - 1].box, b = list[i].box; if (b.y < p.y + p.h + 6) b.y = p.y + p.h + 6; }
    }
    const all = boxes.map(b => b.box), minY = Math.min(-R, ...all.map(b => b.y)), maxY = Math.max(R, ...all.map(b => b.y + b.h));
    const H = Math.ceil(contentTop + (maxY - minY) + M); if (H > MAXH) return null;
    return { R, boxes, cy: contentTop - minY, H };
  };
  let best = null; for (const R of RADII) { best = place(R); if (best) break; }
  if (!best) return null;
  const { R, boxes, cy, H } = best, cx = W / 2, doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  titleLines.forEach((line, i) => svg.appendChild(TXT(doc, { class: "kf-text", "data-role": "title", x: cx, y: TOP + 21 + i * TLH, "font-size": TFS, "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "central" }, line)));
  const tones = boxes.map((b, i) => i === litIdx ? "lit" : "given");
  let maskId = null;
  if (slices.length > 1) {
    maskId = `kp-gap-${++gapSeq}`;
    const defs = E(doc, "defs"), mask = E(doc, "mask", { id: maskId, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H });
    mask.appendChild(E(doc, "rect", { x: 0, y: 0, width: W, height: H, fill: "#fff" }));
    angles.forEach(g => mask.appendChild(E(doc, "line", { class: "kp-gap", x1: cx, y1: cy, x2: (cx + Math.cos(g.a0) * R).toFixed(2), y2: (cy + Math.sin(g.a0) * R).toFixed(2), stroke: "#000", "stroke-width": GAPW })));
    defs.appendChild(mask); svg.appendChild(defs);
  }
  boxes.forEach((b, i) => {
    const g = angles[i], tone = tones[i];
    if (slices.length === 1) { svg.appendChild(E(doc, "circle", { class: `kf-shape kp-slice ${tone}`, "data-slice": i, cx, cy, r: R })); return; }
    const x0 = cx + Math.cos(g.a0) * R, y0 = cy + Math.sin(g.a0) * R, x1 = cx + Math.cos(g.a1) * R, y1 = cy + Math.sin(g.a1) * R, large = g.span > Math.PI ? 1 : 0;
    svg.appendChild(E(doc, "path", { class: `kf-shape kp-slice ${tone}`, "data-slice": i, mask: `url(#${maskId})`, d: `M${cx} ${cy} L${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z` }));
  });
  let sideIdx = { left: 0, right: 0 };
  boxes.forEach((b, i) => {
    if (b.place !== "in") {
      const g = angles[i], right = b.box.x >= 0, k = sideIdx[right ? "right" : "left"]++, ax = cx + Math.cos(g.mid) * R, ay = cy + Math.sin(g.mid) * R, bx = b.box.x + cx, by = b.box.y + cy, off = 6 + k * 2.5;
      const bend = right ? Math.min(bx - 2, cx + R + off) : Math.max(bx + b.w + 2, cx - R - off), edgeX = right ? bx : bx + b.w, edgeY = by + b.h / 2;
      svg.appendChild(E(doc, "path", { class: "kf-edge kp-lead", "data-slice": i, d: `M${ax.toFixed(2)} ${ay.toFixed(2)} L${bend.toFixed(2)} ${ay.toFixed(2)} L${bend.toFixed(2)} ${edgeY.toFixed(2)} L${edgeX.toFixed(2)} ${edgeY.toFixed(2)}`, "stroke-width": 2 }));
    }
    const tone = tones[i], inPlace = b.place === "in", bx = b.box.x + cx, by = b.box.y + cy;
    b.texts.forEach((line, j) => svg.appendChild(TXT(doc, { class: "kf-text" + (inPlace ? " on-light" : ""), "data-slice": i, "data-label": j < b.nameLines.length ? "name" : "value", "data-place": inPlace ? "in" : "out", x: bx + b.w / 2, y: by + 17 + j * MLH, "font-size": FS, "font-weight": i === litIdx ? 700 : 530, "text-anchor": "middle", "dominant-baseline": "central" }, line)));
  });
  svg._figW = W; return svg;
}
const drawPieV6 = (() => {
const W = 420, CX = 136, CY = 124, R_OUT = 109, R_IN = 72;
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const compass = (x, y, r, i, n = 100) => [x + Math.sin(i * 2 * Math.PI / n) * r, y - Math.cos(i * 2 * Math.PI / n) * r]; const pt = (r, i) => compass(CX, CY, r, i); function plain(v) { let s = String(v); if (!/e/i.test(s)) return s;
  const [m, e] = s.toLowerCase().split("e"), ex = +e, sign = m[0] === "-" ? "-" : "", [ip, fp = ""] = m.replace("-", "").split("."), digits = ip + fp, at = ip.length + ex; return sign + (at <= 0 ? "0." + "0".repeat(-at) + digits : at >= digits.length ? digits + "0".repeat(at - digits.length) : digits.slice(0, at) + "." + digits.slice(at)); } function sumIs100(values) {
  const strs = values.map(plain), maxD = Math.max(...strs.map(s => (s.split(".")[1] || "").length)); let sum = 0n; for (const s of strs) { const [ip, fp = ""] = s.split("."); sum += BigInt(ip + fp.padEnd(maxD, "0")); } return sum === 100n * 10n ** BigInt(maxD);
} function pickLit(slices, emphasis) { const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : []; for (const raw of list) { if (typeof raw !== "string" || !raw) continue; const hits = slices.map((s, i) => ({ s, i })).filter(x => x.s.label === raw); if (hits.length === 1) return hits[0].i; }
  return 0; } function greyTones(n, lit) { const greys = []; for (let i = 0; i < n; i++) if (i !== lit) greys.push(i);
  const m = greys.length; if (!m) return [];
  const adj = Array.from({ length: n }, () => []); // ring adjacency among non-lit slices
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (i !== lit && j !== lit) { adj[i].push(j); adj[j].push(i); } } let best = null, bestScore = -1; for (let mask = 0; mask < (1 << m); mask++) { const col = new Map(); let ok = true;
    greys.forEach((idx, k) => col.set(idx, (mask >> k) & 1)); // 0 = D, 1 = G
    for (const i of greys) for (const j of adj[i]) if (col.get(i) === col.get(j)) ok = false; if (!ok) continue; let score = 0; greys.forEach((idx, k) => { if (col.get(idx) === (k % 2)) score++; }); if (score > bestScore) { bestScore = score; best = col; }
  } if (!best) greys.forEach((idx, k) => best.set(idx, k % 2)); return greys.map(idx => ({ idx, tone: best.get(idx) ? G : V6C.D })); }
function drawPie(data, host, emphasis) { if (!data || typeof data !== "object" || data.kind !== "pie" || typeof data.title !== "string" || !Array.isArray(data.slices)) return null; const slices = data.slices; if (slices.length < 1 || slices.length > 5) return null;
  let total = 0; for (const s of slices) { if (!s || typeof s !== "object" || typeof s.label !== "string" || !s.label.trim() || typeof s.value !== "number" || !Number.isFinite(s.value) || s.value <= 0) return null; total += s.value; } if (!Number.isFinite(total) || total <= 0) return null; const lit = pickLit(slices, emphasis), percent = sumIs100(slices.map(s => s.value));
  const fmt = v => plain(v) + (percent ? "%" : ""); const tones = slices.map((_, i) => i === lit ? V6C.W : null); for (const g of greyTones(slices.length, lit)) tones[g.idx] = g.tone; const spans = []; let cur = 0;
  for (const s of slices) { const span = s.value / total * 100; spans.push({ a: cur, b: cur + span, span }); cur += span; } const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} 248`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "pie" }); if (slices.length === 1) { const d = `M${pt(R_OUT, 0)}A${R_OUT} ${R_OUT} 0 1 1 ${pt(R_OUT, 50)}A${R_OUT} ${R_OUT} 0 1 1 ${pt(R_OUT, 0)}Z M${pt(R_IN, 0)}A${R_IN} ${R_IN} 0 1 0 ${pt(R_IN, 50)}A${R_IN} ${R_IN} 0 1 0 ${pt(R_IN, 0)}Z`;
    svg.appendChild(E(doc, "path", { d, fill: V6C.A, "fill-rule": "evenodd" })); } else { spans.forEach((g, i) => { const gap = Math.min(0.35, g.span * 0.25), a = g.a + gap, b = g.b - gap, flag = (g.b - g.a) > 50 ? 1 : 0;
      const d = `M${pt(R_OUT, a)}A${R_OUT} ${R_OUT} 0 ${flag} 1 ${pt(R_OUT, b)}L${pt(R_IN, b)}A${R_IN} ${R_IN} 0 ${flag} 0 ${pt(R_IN, a)}Z`; svg.appendChild(E(doc, "path", { d, fill: tones[i] === V6C.W ? V6C.A : tones[i] })); }); }
  for (let i = 0; i < 40; i++) svg.appendChild(v6Line(doc, ...pt(114, i * 2.5), ...pt(i % 4 ? 117 : 122, i * 2.5), G, i % 4 ? 1 : 2)); const holeValue = fmt(slices[lit].value); const hl = v6Wrap(slices[lit].label, 20, 112), hshift = Math.max(0, hl.length - 1) * 14; svg.appendChild(v6Bold(doc, 136, 131 - hshift, holeValue, 39, V6C.W));
  hl.forEach((line, i) => svg.appendChild(v6Text(doc, 136, 167 - hshift + i * 27, line, 20, V6C.M))); let y = 63, H = 248; for (let i = 0; i < slices.length; i++) { const s = slices[i], tone = tones[i] === V6C.W ? V6C.A : tones[i], num = fmt(s.value);
    const numW = [...num].length * 18 * 0.62; const maxW = Math.max(36, 405 - numW - 8 - 295); const lines = v6Wrap(s.label, 18, maxW); svg.appendChild(v6Box(doc, 269, y, 16, 16, 4, tone));
    lines.forEach((line, k) => svg.appendChild(v6Text(doc, 295, y + 15 + k * 27, line, 18, V6C.W, "start"))); svg.appendChild(v6Text(doc, 405, y + 15, num, 18, V6C.W, "end", true)); H = Math.max(H, y + 15 + (lines.length - 1) * 27 + 12 + 30); const step = Math.max(55, 18 + (lines.length - 1) * 27 + 17);
    y += step; } if (H !== 248) svg.setAttribute("viewBox", `0 0 ${W} ${Math.ceil(H)}`); svg._figW = W; return svg;
}
return drawPie;
})();
export default drawPieV6;
