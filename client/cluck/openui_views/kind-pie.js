// kind-pie.js — round pie drawing: slices in text order, grey (given) fills parted by a ground gap, one amber lit slice.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Amber only a single uniquely named slice; null = alt fallback.
import { E, TXT, textW, wrapLabel } from "./kind-layout.js";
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
export default function drawPie(data, host, emphasis) {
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
