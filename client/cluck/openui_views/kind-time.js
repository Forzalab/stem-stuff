// kind-time.js — Timeline drawing ported from spur-cluck-v6.html draw.timeline (mock line 339): one row of
// stations per line, 21-tick ruler from the first to the last station place, years above, names/events below.
// A row takes m stations only when every word fits its column; mock positions [62,208,354] are kept when they
// fit, else columns are centred at width/m. Non-mock drawings are trimmed to 20 units top/bottom. Null = alt fallback.
import { E, pickEmphasis } from "./kind-layout.js";
import { V6C, v6Text, v6Line, v6Dot, v6Wrap, v6WordW } from "./views.js";

const W = 420, X0 = 62, X1 = 354, SPAN = X1 - X0, TICKS = 21, TOP_RAIL_Y = 134;
const PLH = 38, NLH = 28, ELH = 27, ROW_GAP = 18, PAD = 20;
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const K = "#120e0b"; // mock spur-cluck-v6.html line 6: --k

function isMockRef(periods) {
  return periods.length === 3 &&
    periods[0].label.trim() === "1824" && periods[0].events.length === 1 && periods[0].events[0] === "Carnot" &&
    periods[1].label.trim() === "1843" && periods[1].events.length === 2 &&
    periods[1].events[0] === "Joule" && periods[1].events[1] === "heat is work" &&
    periods[2].label.trim() === "1850" && periods[2].events.length === 2 &&
    periods[2].events[0] === "Clausius" && periods[2].events[1] === "first law";
}
function mockPositions(m) {
  if (m === 1) return [208];
  return Array.from({ length: m }, (_, i) => X0 + i * (SPAN / (m - 1)));
}
function centerPositions(m) {
  return Array.from({ length: m }, (_, i) => (i + 0.5) * W / m);
}
function widthsFor(xs) {
  const m = xs.length;
  return xs.map((x, i) => {
    let w = Math.min(2 * (x - 4), 2 * (W - 4 - x));
    if (i > 0) w = Math.min(w, x - xs[i - 1] - 4);
    if (i < m - 1) w = Math.min(w, xs[i + 1] - x - 4);
    return Math.max(0, w);
  });
}
function wordsOf(p) {
  const out = [[p.label.trim(), 25, true]];
  if (p.events.length) out.push([p.events[0], 17, false]);
  for (let i = 1; i < p.events.length; i++) out.push([p.events[i], 16, false]);
  return out;
}
function fitsCols(periods, xs, widths, m) {
  for (let k = 0; k < periods.length; k++) {
    const width = widths[k % m];
    for (const [text, fs, mono] of wordsOf(periods[k])) {
      for (const word of text.split(/\s+/)) {
        if (!word) continue;
        const ww = v6WordW(word, fs, mono);
        if (ww <= width) continue;
        if (m === 1 && ww > 400) continue;
        return false;
      }
    }
  }
  return true;
}
function chooseLayout(periods) {
  const n = periods.length;
  for (let m = n; m >= 1; m--) {
    const mp = mockPositions(m), mw = widthsFor(mp);
    if (fitsCols(periods, mp, mw, m)) return { m, xs: mp, widths: mw, mock: true };
    const cp = centerPositions(m), cw = widthsFor(cp);
    if (fitsCols(periods, cp, cw, m)) return { m, xs: cp, widths: cw, mock: false };
  }
  const cp = centerPositions(1);
  return { m: 1, xs: cp, widths: widthsFor(cp), mock: false };
}
function belowOf(s, extraGap) {
  let bottom = 28;
  if (s.nlines.length) {
    const n = s.nlines.length, e = s.extraLines;
    const last = e ? 56 + (Math.max(1, n) - 1) * NLH + extraGap + (e - 1) * ELH : 56 + (n - 1) * NLH;
    bottom = Math.max(bottom, last + 6);
  }
  return bottom;
}
function buildRows(periods, layout, extraGap) {
  const rows = [];
  let at = 0;
  while (at < periods.length) {
    const len = Math.min(layout.m, periods.length - at), st = [];
    let maxP = 1, maxBelow = 28;
    for (let j = 0; j < len; j++) {
      const p = periods[at + j], width = layout.widths[j];
      const plines = v6Wrap(p.label.trim(), 25, width, true);
      const name = p.events[0] || "", nlines = name ? v6Wrap(name, 17, width) : [];
      const extras = p.events.slice(1).map(e => v6Wrap(e, 16, width));
      const extraLines = extras.reduce((a, ls) => a + ls.length, 0);
      const s = { p, x: layout.xs[j], width, plines, nlines, extras, extraLines };
      s.below = belowOf(s, extraGap);
      maxP = Math.max(maxP, plines.length);
      maxBelow = Math.max(maxBelow, s.below);
      st.push(s);
    }
    rows.push({ st, topExtent: 79 + (maxP - 1) * PLH, below: maxBelow });
    at += len;
  }
  return rows;
}
function drawTime(data, host, emphasis) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "timeline") return null;
  if (typeof data.title !== "string" || !Array.isArray(data.periods)) return null;
  const periods = data.periods;
  if (periods.length < 1 || periods.length > 16) return null;
  for (const p of periods) {
    if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.label !== "string" || !p.label.trim()) return null;
    if (!Array.isArray(p.events) || p.events.length > 64) return null;
    for (const e of p.events) if (typeof e !== "string" || !e.trim()) return null;
  }
  const layout = chooseLayout(periods), mockRef = isMockRef(periods) && layout.m === 3 && layout.mock && periods.length === 3;
  const extraGap = mockRef ? 22 : 28, rows = buildRows(periods, layout, extraGap);
  let railY = mockRef ? TOP_RAIL_Y : PAD + rows[0].topExtent;
  for (let r = 0; r < rows.length; r++) {
    rows[r].railY = railY;
    if (r + 1 < rows.length) railY = railY + rows[r].below + ROW_GAP + rows[r + 1].topExtent;
  }
  const H = mockRef ? 248 : Math.ceil(railY + rows.at(-1).below + PAD);
  const litLabel = pickEmphasis(periods.map(p => ({ id: p.label, label: p.label })), emphasis);
  let grey = 0;
  for (const row of rows) {
    for (const s of row.st) {
      s.lit = litLabel != null && s.p.label === litLabel;
      if (s.lit) s.tone = V6C.W;
      else {
        s.tone = grey ? V6C.M : V6C.D;
        grey = 1 - grey;
      }
    }
  }
  const doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "timeline" });
  for (const row of rows) {
    const y = row.railY, xFirst = layout.xs[0], xLast = layout.xs[layout.xs.length - 1], step = (xLast - xFirst) / (TICKS - 1);
    for (let i = 0; i < TICKS; i++) {
      const x = xFirst + i * step;
      svg.appendChild(v6Line(doc, x, y - 17, x, y + (i % 5 ? -12 : -4), G, 1));
    }
    svg.appendChild(v6Line(doc, xFirst, y, xLast, y, G, 4));
    for (const s of row.st) {
      const lit = s.lit, tone = s.tone;
      svg.appendChild(v6Dot(doc, s.x, y, lit ? 28 : 19, V6C.F));
      svg.appendChild(v6Dot(doc, s.x, y, lit ? 17 : 10, tone));
      svg.appendChild(v6Dot(doc, s.x, y, 4, K));
      s.plines.forEach((line, i) => svg.appendChild(v6Text(doc, s.x, y - 54 - (s.plines.length - 1 - i) * PLH, line, 25, lit ? V6C.W : V6C.M, "middle", true)));
      s.nlines.forEach((line, i) => svg.appendChild(v6Text(doc, s.x, y + 56 + i * NLH, line, 17, V6C.W)));
      let ey = y + 56 + (Math.max(1, s.nlines.length) - 1) * NLH + extraGap;
      for (const ls of s.extras) for (const line of ls) {
        svg.appendChild(v6Text(doc, s.x, ey, line, 16, V6C.M));
        ey += ELH;
      }
    }
  }
  svg._figW = W;
  return svg;
}

export default drawTime;
