// kind-time.js — timeline drawing: one straight grey rail, grey beads, periods and events in text order; null = alt fallback.
// 20 units = 1rem, canvas 420 wide (21rem), max 640 tall (32rem). Text nodes only.
import { E, TXT, textW, wrapLabel, pickEmphasis } from "./kind-layout.js";
import { V6C, v6Text, v6Line, v6Dot, v6Wrap } from "./views.js";
const W = 420, MAXH = 640, M = 26, TOP = 20, FS = 20, LH = 25, RAIL = 44, BEAD = 7, CX = 70, MAXW = W - M - CX, GAP = 22, EVGAP = 8, EVI = 6, LGAP = 8;
const blockH = lines => FS + (lines.length - 1) * LH;
const wrap = (s, max = MAXW) => { const lines = wrapLabel(s, FS, max); return lines.every(l => textW(l, FS) <= max + 0.01) ? lines : null; };
function drawTimeOld(data, host, emphasis) {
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
const drawTimeV6 = (() => {
const W = 420, X0 = 62, X1 = 354, SPAN = X1 - X0, TICKS = 21, TICK_X = 14.6, TOP_RAIL_Y = 134, PLH = 35, NLH = 24, ELH = 23;
const K = "#120e0b"; // mock spur-cluck-v6.html line 6: --k
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const mw = (s, fs, mono) => mono ? [...String(s)].length * fs * 0.62 : textW(s, fs); const positions = m => m === 1 ? [208] : Array.from({ length: m }, (_, i) => X0 + i * (SPAN / (m - 1))); const colWidth = (x, m) => Math.min(m === 1 ? SPAN : SPAN / (m - 1), 2 * (x - 4), 2 * (W - 4 - x)); function rowModel(periods, start, m) {
  const xs = positions(m); return periods.slice(start, start + m).map((p, i) => { const x = xs[i], maxW = Math.max(24, colWidth(x, m)), label = p.label.trim(), events = p.events; const plines = v6Wrap(label, 25, maxW, true);
    const name = events[0] || "", nlines = name ? v6Wrap(name, 17, maxW) : []; const extras = events.slice(1).map(e => v6Wrap(e, 16, maxW)); return { p, x, maxW, plines, nlines, extras }; });
} function maxLines(st) { let p = 0, n = 0, e = 0; for (const s of st) { p = Math.max(p, s.plines.length); n = Math.max(n, s.nlines.length); e = Math.max(e, s.extras.reduce((a, ls) => a + ls.length, 0)); }
  return { p, n, e }; } function fits3(periods, m) { const st = rowModel(periods, 0, m), lim = periods.slice(0, m).length; const out = []; for (let i = 0; i < periods.length; i += lim) out.push(...rowModel(periods, i, lim)); return out.every(s => s.plines.length <= 3 && s.nlines.length <= 3 && s.extras.every(ls => ls.length <= 3)); } function tooWideWord(periods) {
  const lim = (W - 16) / 2; const wordsOf = p => [[p.label.trim(), 25, true], ...p.events.map((e, i) => [e, i === 0 ? 17 : 16, false])]; for (const p of periods) for (const [text, fs, mono] of wordsOf(p)) for (const word of String(text).split(/\s+/)) if (word && mw(word, fs, mono) > lim) return true; return false;
} function drawTime(data, host, emphasis) { if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "timeline" || typeof data.title !== "string" || !Array.isArray(data.periods)) return null; const periods = data.periods;
  if (periods.length < 1 || periods.length > 16) return null; for (const p of periods) { if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.label !== "string" || !p.label.trim() || !Array.isArray(p.events) || p.events.length > 64) return null; for (const e of p.events) if (typeof e !== "string" || !e.trim()) return null;
  } if (tooWideWord(periods)) return drawTimeOld(data, host, emphasis); const n = periods.length; let cols = n;
  for (; cols >= 2; cols--) if (fits3(periods, cols)) break; if (cols < 2) cols = 2; const rowCount = cols >= n ? 1 : Math.ceil(n / cols), base = Math.floor(n / rowCount), extra = n % rowCount; const rows = []; let at = 0;
  for (let r = 0; r < rowCount; r++) { const m = base + (r < extra ? 1 : 0); const st = rowModel(periods, at, m), ml = maxLines(st); rows.push({ st, ...ml, topRel: Math.max(28, 54 + (ml.p - 1) * PLH + 20) }); at += m; } const filled = periods.map(p => ({ id: p.label, label: p.label })), litLabel = pickEmphasis(filled, emphasis); let grey = 0, railY = Math.max(TOP_RAIL_Y, rows[0].topRel + 8); for (let r = 0; r < rows.length; r++) {
    const row = rows[r]; row.railY = railY; for (const s of row.st) s.lit = litLabel != null && s.p.label === litLabel; for (const s of row.st) { if (s.lit) s.tone = V6C.W; else { s.tone = grey ? V6C.M : V6C.D; grey = 1 - grey; } }
    const nameBottom = 56 + (Math.max(1, row.n) - 1) * NLH; const evStart = 56 + (Math.max(1, row.n) - 1) * NLH + 22; const evBottom = row.e ? evStart + (row.e - 1) * ELH : nameBottom - 9; row.bottomRel = Math.max(28, nameBottom + 6, evBottom + 6);
    if (r + 1 < rows.length) railY = railY + row.bottomRel + 18 + rows[r + 1].topRel; } const H = Math.ceil(railY + rows.at(-1).bottomRel + 30); const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "timeline" });
  for (const row of rows) { const y = row.railY; for (let i = 0; i < TICKS; i++) { const x = X0 + i * TICK_X; svg.appendChild(v6Line(doc, x, y - 17, x, y + (i % 5 ? -12 : -4), G, 1)); } svg.appendChild(v6Line(doc, X0, y, X1, y, G, 4));
    for (const s of row.st) { const lit = s.lit, tone = s.tone; svg.appendChild(v6Dot(doc, s.x, y, lit ? 28 : 19, V6C.F)); svg.appendChild(v6Dot(doc, s.x, y, lit ? 17 : 10, tone));
      svg.appendChild(v6Dot(doc, s.x, y, 4, K)); s.plines.forEach((line, i) => svg.appendChild(v6Text(doc, s.x, y - 54 - (s.plines.length - 1 - i) * PLH, line, 25, lit ? V6C.W : V6C.M, "middle", true))); s.nlines.forEach((line, i) => svg.appendChild(v6Text(doc, s.x, y + 56 + i * NLH, line, 17, V6C.W))); let ey = y + 56 + (Math.max(1, s.nlines.length) - 1) * NLH + 22;
      for (const ls of s.extras) for (const line of ls) { svg.appendChild(v6Text(doc, s.x, ey, line, 16, V6C.M)); ey += ELH; } } } svg._figW = W; return svg;
}
return drawTime;
})();
export default drawTimeV6;
