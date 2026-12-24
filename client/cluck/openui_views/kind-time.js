// kind-time.js — Timeline drawing, Dec 23 mock look: one track of 5 thin lines from the first stop to the last, top to bottom.
// LAW: a loop reaches out as far as the time between its two stops (labels that are not all years in rising order: equal loops).
// Right of the track: year, name, details, "n years" in each gap. A long label stands above its name (stack). One picked stop = amber,
// two = the second with the pattern and one text with the time between them. Canvas 420 units wide. Null = alt fallback.
import { E, FONT, TOK, WQ, WN, WP, lineWord, nameWords, measureText, patternDef, pickTwo, awaitFonts, r2 } from "./kind-layout.js";
import { v6WordW } from "./views.js";

const W = 420, MONO = '"Geist Mono"', REACH = 112, EVEN = 64, STOP_X = 126, TEXT_X = 158;   // EVEN = reach of each loop without years
const YEAR = 24, NAME = 20, MORE = 17, NAME_LH = 23, MORE_LH = 21, YEAR_LH = 32, COL_GAP = 16, MIN_COL = 150, EDGE = 4, MORE_EDGE = 8;   // free on the right. Chrome 141 draws a line up to 3.5% wider than it measures; names have more air, they are measured at 700
const LINES = 5, LINE_GAP = 4.5, LINE_W = 1.4, MIN_GAP = 62, DISC = 12, RING = 6.1, RING_W = 5, BIG = 1.6;
const PLATE_PAD = 8, PLATE_H = 32, PLATE_UP = 24.4, PLATE_R = 10, STACK_PAD = 5, STACK_TOP = 27, STACK_DROP = 8, STACK_FIRST = 4, MANY = 9, MAX_STOPS = 16;
const FREE = 4, UP = 13, DOWN = 3, MONO_UP = 1.005, NAME_DOWN = 0.292;   // "n years": its letters reach 13 over and 3 under the line; font box of Geist Mono over the line, of Space Grotesk under it (em)

/* == words: measured widths, breaks between words; "-" only inside a word that is wider than the column == */
const monoW = (s, size) => [...s].length * size * 0.6;   // Geist Mono: 0.60 em per letter
function textW(doc, s, size, weight) {
  let ready = true; try { ready = doc.fonts.check(`${weight} 1em ${FONT}`); } catch { /* no FontFaceSet */ }
  return ready ? measureText(doc, s, size, weight) : v6WordW(s, size);
}
function wrap(text, max, width) {
  const out = []; let line = "";
  for (const word of String(text).trim().split(/\s+/).filter(Boolean)) {
    let rest = [...word];
    while (width(rest.join("")) > max && rest.length > 1) {
      let n = rest.length - 1; while (n > 1 && width(rest.slice(0, n).join("") + "-") > max) n--;
      if (line) { out.push(line); line = ""; }
      out.push(rest.slice(0, n).join("") + "-"); rest = rest.slice(n);
    }
    const w = rest.join(""), both = line ? line + " " + w : w;
    if (width(both) <= max || !line) line = both; else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}

/* == years: 3 or 4 digits, or 1 to 4 digits with BC, or 1 to 4 digits beside another label with BC; "c." in front allowed. There is no year 0 == */
function yearOf(label, besideBC) {
  const m = /^\s*(?:c\.?\s*)?(\d{1,4})\s*(BC)?\s*$/i.exec(label);
  return !m || (!m[2] && !besideBC && m[1].length < 3) ? NaN : m[2] ? -m[1] : +m[1];
}
const between = (a, b) => b - a - (a < 0 && b > 0 ? 1 : 0);
const yearsText = n => n + (n === 1 ? " year" : " years");

/* == track: arcs and straights, so each line beside the middle one is exact == */
const normal = f => [Math.sin(f), -Math.cos(f)];
// one loop from a stop straight down to the next: small reach = a soft bow of 4 arcs, big reach = a full U
function loopParts(h, reach) {
  if (!(reach > 0)) return [{ line: h }];
  const full = reach >= h / 2, t = full ? Math.PI / 2 : 2 * Math.atan(2 * reach / h), r = h / (4 * Math.sin(t)), s = full ? reach - h / 2 : 0;
  return [{ r, t }, { line: s }, { r, t: -t }, { r, t: -t }, { line: s }, { r, t }].filter(p => p.r || p.line > 1e-6);
}
function trackPath(parts, x, y, off) {
  let f = Math.PI / 2;
  const at = () => { const [a, b] = normal(f); return r2(x + a * off) + " " + r2(y + b * off); };
  let d = "M" + at();
  for (const p of parts) {
    if (p.line) { x += Math.cos(f) * p.line; y += Math.sin(f) * p.line; d += "L" + at(); continue; }
    const q = Math.sign(p.t), [a, b] = normal(f), cx = x - a * p.r * q, cy = y - b * p.r * q;
    f += p.t; const [c, e] = normal(f); x = cx + c * p.r * q; y = cy + e * p.r * q;
    const r = r2(p.r + off * q); d += `A${r} ${r} 0 0 ${q > 0 ? 1 : 0} ${at()}`;
  }
  return d;
}

/* == layout: one row per stop, years beside the names or (long labels) above them == */
function layoutRows(doc, periods) {
  const side = TEXT_X + Math.max(...periods.map(p => monoW(p.label.trim(), YEAR))) + COL_GAP, nameW = s => textW(doc, s, NAME, WP), moreW = s => textW(doc, s, MORE, WQ);
  const cut = periods.some(p => p.events.some((e, i) => e.trim().split(/\s+/).some(w => (i ? moreW : nameW)(w) > W - side - (i ? MORE_EDGE : EDGE))));
  const stack = W - side < MIN_COL || cut, nameX = stack ? TEXT_X : side, max = W - nameX - EDGE, moreMax = W - nameX - MORE_EDGE, labelMax = W - TEXT_X - PLATE_PAD - 1 - STACK_PAD;
  const rows = periods.map(p => {
    const label = stack ? wrap(p.label, labelMax, s => monoW(s, YEAR)) : [p.label.trim()], names = wrap(p.events[0] || "", max, nameW), more = p.events.slice(1).flatMap(e => wrap(e, moreMax, moreW));
    const top = stack ? STACK_TOP + STACK_DROP + (label.length - 1) * YEAR_LH : 0;
    return { label, names, more, top, h: Math.max(NAME_LH, top + names.length * NAME_LH + more.length * MORE_LH) };
  });
  return { rows, stack, nameX };
}

function valid(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || data.kind !== "timeline" || typeof data.title !== "string" || !Array.isArray(data.periods)) return false;
  if (data.periods.length < 1 || data.periods.length > MAX_STOPS) return false;
  return data.periods.every(p => p && typeof p === "object" && !Array.isArray(p) && typeof p.label === "string" && p.label.trim() &&
    Array.isArray(p.events) && p.events.length <= 64 && p.events.every(e => typeof e === "string" && e.trim()));
}
// 1 name = that stop; 2 = first and second; 3 or more = the first one. A name that fits no label or two labels does not count
function picked(periods, emphasis) {
  const fits = new Set([emphasis].flat().filter(t => periods.filter(p => p.label === t).length === 1));
  const { one, near } = pickTwo(periods.map((p, i) => ({ id: i, label: p.label })), emphasis);
  return { one, near: fits.size > 2 ? null : near };
}

export default async function drawTime(data, host, emphasis) {
  if (!valid(data)) return null;
  await awaitFonts(host);
  const doc = host.ownerDocument, periods = data.periods, n = periods.length, { one, near } = picked(periods, emphasis), { rows, stack, nameX } = layoutRows(doc, periods);
  const besideBC = periods.some(p => yearOf(p.label) < 0), years = periods.map(p => yearOf(p.label, besideBC)), real = years.every((y, i) => !Number.isNaN(y) && (!i || y >= years[i - 1])), told = real && n < MANY;
  const gaps = years.slice(1).map((y, i) => between(years[i], y)), longest = Math.max(...(real ? gaps : []), 1);
  const Y = [Math.max(18, rows[0].h / 2 + 2 + (stack ? STACK_FIRST : 0))], parts = [];
  for (let i = 1; i < n; i++) {
    const h = Math.max(MIN_GAP, (rows[i - 1].h + rows[i].h) / 2 + (told ? 34 : 16));
    parts.push(...loopParts(h, real ? REACH * gaps[i - 1] / longest : EVEN)); Y.push(Y[i - 1] + h);
  }
  const H = Y[n - 1] + Math.max(18, rows[n - 1].h / 2 + 4);
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${r2(H)}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "timeline" });
  const put = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); svg.appendChild(el); };
  const write = (s, x, y, size, weight, fill, cls, mono) => put(lineWord(doc, s, x, y, false, true), { "font-size": size, "font-weight": weight, fill, class: cls, ...(mono && { "font-family": MONO }) });
  let pattern = null; if (near != null) { const p = patternDef(doc, "timeline"); svg.appendChild(p.defs); pattern = `url(#${p.id})`; }
  if (n > 1) for (let k = 0; k < LINES; k++) svg.appendChild(E(doc, "path", { d: trackPath(parts, STOP_X, Y[0], (k - (LINES - 1) / 2) * LINE_GAP), fill: "none", stroke: TOK.line, "stroke-width": LINE_W, class: "kf-track" }));

  const lo = near != null ? Math.min(one, near) : -1, hi = near != null ? Math.max(one, near) : -1;
  const baseOf = i => stack ? Y[i] - rows[i].h / 2 + 19 : Y[i] + 8.4, isOn = i => i === one || i === near;
  // "n years" stands in the middle of its gap. Its letters nearer than 4 to the plate of a picked stop below: it moves up to the middle of its room,
  // between 4 under the lowest mark of the stop above (year, plate, name or detail) and 4 over the plate. No room for both: it stays
  const gapY = i => {
    const mid = (Y[i] + rows[i].h / 2 + Y[i + 1] - rows[i + 1].h / 2) / 2 + 5.8, low = baseOf(i + 1) - PLATE_UP - FREE - DOWN;
    if (!isOn(i + 1) || mid <= low) return mid;
    const { label, names, more, h } = rows[i], year = baseOf(i) + (label.length - 1) * YEAR_LH, text = names.length + more.length ? Y[i] + h / 2 - (stack ? 10 : 5) + (more.length ? MORE : NAME) * NAME_DOWN + MORE * MONO_UP : 0;
    const high = Math.max(text, year + (isOn(i) ? PLATE_H - PLATE_UP : YEAR * 0.16) + UP) + FREE;
    return high <= low ? (high + low) / 2 : mid;
  };
  if (told) {
    gaps.forEach((g, i) => { if (i < lo || i >= hi) write(yearsText(g), TEXT_X, gapY(i), MORE, WQ, TOK.d, "kf-word", true); });
    if (near != null) write(yearsText(between(years[lo], years[hi])), TEXT_X, gapY(hi - lo > 1 ? lo + ((hi - lo) >> 1) : lo), MORE, WN, TOK.w, "kf-name", true);
  }
  rows.forEach((row, i) => {
    const on = i === one || i === near, fill = i === one ? TOK.acc : pattern, dim = one != null && !on && !(i > lo && i < hi), top = Y[i] - row.h / 2, base = baseOf(i);
    if (on) svg.appendChild(E(doc, "rect", { x: TEXT_X - PLATE_PAD, y: r2(base - PLATE_UP), width: r2(Math.max(...row.label.map(s => monoW(s, YEAR))) + 2 * PLATE_PAD + (stack ? STACK_PAD : 0)), height: PLATE_H + (row.label.length - 1) * YEAR_LH, rx: PLATE_R, fill, class: "kf-plate" }));
    row.label.forEach((s, k) => {
      const y = base + k * YEAR_LH;
      if (i !== near) { write(s, TEXT_X, y, YEAR, on ? WP : WQ, on ? TOK.ink : dim ? TOK.d : TOK.m, "kf-year", true); return; }
      const el = nameWords(doc, [s], TEXT_X, y, YEAR_LH, "near")[0]; el.removeAttribute("text-anchor");   // the one writer of a word on a pattern (halo)
      put(el, { y: r2(y), "font-family": MONO, "font-size": YEAR, class: "kf-year" });
    });
    let y = top + row.top - 5 - (stack ? 5 : 0);
    for (const s of row.names) write(s, nameX, y += NAME_LH, NAME, on ? WP : WN, dim ? TOK.m : TOK.w, "kf-name");
    for (const s of row.more) write(s, nameX, y += MORE_LH, MORE, WQ, TOK.d, "kf-word");
    const k = on ? BIG : 1, transform = `translate(${STOP_X} ${r2(Y[i])})`;   // drawn at its real size, so the pattern keeps its tile
    svg.appendChild(E(doc, "circle", { r: r2(DISC * k), fill: TOK.panel, transform, class: "kf-disc" }));
    svg.appendChild(E(doc, "circle", { r: r2(RING * k), fill: on ? fill : TOK.panel, stroke: on ? fill : TOK.m, "stroke-width": RING_W * k, transform, class: "kf-stop" }));
  });
  svg._figW = W;
  return svg;
}
