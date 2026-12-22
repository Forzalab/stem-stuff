// kind-time.js — timeline drawing: one straight grey rail, grey beads, periods and events in text order; null = alt fallback.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Text nodes only.
import { E, TXT, textW, wrapLabel, pickEmphasis } from "./kind-layout.js";
const W = 420, MAXH = 640, M = 26, TOP = 20, FS = 20, LH = 25, RAIL = 44, BEAD = 7, CX = 70, MAXW = W - M - CX, GAP = 22, EVGAP = 8, EVI = 6, LGAP = 8;
const blockH = lines => FS + (lines.length - 1) * LH;
const wrap = (s, max = MAXW) => { const lines = wrapLabel(s, FS, max); return lines.every(l => textW(l, FS) <= max + 0.01) ? lines : null; };
export default function drawTime(data, host, emphasis) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "timeline" || typeof data.title !== "string" || !Array.isArray(data.periods)) return null;
  const periods = data.periods;
  if (periods.length < 1 || periods.length > 6) return null;
  const title = data.title.trim();
  let titleLines = [], y = TOP;
  if (title) {
    const lines = wrapLabel(title, FS, W - 2 * M);
    if (lines.some(l => textW(l, FS) > W - 2 * M + 0.01)) return null;
    titleLines = lines; y += blockH(lines) + LGAP;
  }
  const rows = [];
  for (const p of periods) {
    if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.label !== "string" || !p.label.trim() || !Array.isArray(p.events) || p.events.length > 64) return null;
    const labelLines = wrap(p.label); if (!labelLines) return null;
    const events = [];
    let h = blockH(labelLines);
    for (let k = 0; k < p.events.length; k++) {
      const ev = p.events[k];
      if (typeof ev !== "string" || !ev.trim()) return null;
      const lines = wrap(ev); if (!lines) return null;
      events.push(lines); h += (k === 0 ? EVGAP : EVI) + blockH(lines);
    }
    rows.push({ labelLines, events, y, h });
    y += h + GAP;
  }
  const H = Math.ceil(y - GAP + M);
  if (H > MAXH) return null;
  const litLabel = pickEmphasis(periods.map(p => ({ id: p.label, label: p.label })), emphasis);
  const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  const txt = (attrs, s) => svg.appendChild(TXT(doc, { class: "kf-text", "font-size": FS, "font-weight": 530, "dominant-baseline": "central", ...attrs }, s));
  if (title) titleLines.forEach((line, i) => txt({ x: W / 2, y: TOP + FS / 2 + i * LH, "font-weight": 700, "text-anchor": "middle" }, line));
  const railTop = rows[0].y + 2, railBottom = rows.at(-1).y + rows.at(-1).h - 2;
  svg.appendChild(E(doc, "path", { class: "kf-edge kt-rail", d: `M${RAIL} ${railTop.toFixed(2)} L${RAIL} ${railBottom.toFixed(2)}`, "stroke-width": 2 }));
  rows.forEach((r, i) => {
    const p = periods[i], lit = litLabel != null && p.label === litLabel, beadY = r.y + blockH(r.labelLines) / 2;
    svg.appendChild(E(doc, "circle", { class: "kf-shape " + (lit ? "lit" : "given"), cx: RAIL, cy: beadY.toFixed(2), r: BEAD, "data-period": i }));
    r.labelLines.forEach((line, l) => txt({ x: CX, y: r.y + FS / 2 + l * LH, "font-weight": lit ? 700 : 530, "text-anchor": "start", "data-role": "period", "data-period": i }, line));
    let evY = r.y + blockH(r.labelLines) + EVGAP;
    r.events.forEach((lines, k) => {
      lines.forEach((line, l) => txt({ x: CX, y: evY + FS / 2 + l * LH, "text-anchor": "start", "data-role": "event", "data-period": i, "data-event": k }, line));
      evY += blockH(lines) + EVI;
    });
  });
  svg._figW = W; return svg;
}
