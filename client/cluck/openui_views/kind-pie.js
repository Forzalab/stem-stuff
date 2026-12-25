// kind-pie.js: Pie drawing, Dec 23 2026 look (mock pie3.js, patternPie): works without colour. Ring left, legend right: [pattern] name, number.
// Each part has its own mark x size x turn; two looks differ in 2 of the 3 or more, parts that touch always in the mark. Rest = no accent.
// First name in `emphasis` = solid amber, its number stands in the hole. Second name = its own marks in olive. Quiet parts = warm greys.
// A part of 0: legend line only (next free look, dim grey), no slice, ring number or gap. Ring, looks and greys count the parts above 0.
// LAW: all gaps of one pie are equal, no part moves. "%" only when the given values add up to 100 exactly, else the values as given.
// A name too wide for its column: all names 18 down to 15, then the legend goes under the ring. Canvas 420 units wide. Null = alt fallback.
import { E, FONT, TOK, WQ, WN, WP, lineWord, nameWords, measureText, pickTwo, awaitFonts, r2 } from "./kind-layout.js";
import { v6WordW } from "./views.js";

const W = 420, RO = 86, RI = 38, RING_H = 2 * RO + 44, RING_X = 107, ROUND = 5, GAP = 5, TURN = 2 * Math.PI, MONO = '"Geist Mono"';
const SIDE_X = 218, UNDER_X = 1.5, SW_W = 28, SW_H = 20, SW_R = 5, NAME_DX = SW_W + 10, NUM_X = W - 1.5, LINE_H = 21, ROW_GAP = 13, UNDER_GAP = 8, NAME = 18, NAME_MIN = 15, MIN_COL = 60;
const COL_GAP = 3, DRAW_ROOM = 7;   // free between name and number, 10 as in the mock. Chrome 141 draws a line up to 7 units wider than it measures
const NUM = 17, PLATE_H = 22, PLATE_R = 7, HOLE_MIN = 16;

/* == numbers: as the reply gives them == */
function plain(v) {
  const s = String(v);
  if (!/e/i.test(s)) return s;
  const [m, e] = s.toLowerCase().split("e"), ex = +e;
  const sign = m[0] === "-" ? "-" : "", [ip, fp = ""] = m.replace("-", "").split(".");
  const digits = ip + fp, at = ip.length + ex;
  if (at <= 0) return sign + "0." + "0".repeat(-at) + digits;
  if (at >= digits.length) return sign + digits + "0".repeat(at - digits.length);
  return sign + digits.slice(0, at) + "." + digits.slice(at);
}
function sumIs100(values) {
  const strs = values.map(plain), maxD = Math.max(...strs.map(s => (s.split(".")[1] || "").length));
  let sum = 0n;
  for (const s of strs) {
    const [ip, fp = ""] = s.split(".");
    sum += BigInt(ip + fp.padEnd(maxD, "0"));
  }
  return sum === 100n * 10n ** BigInt(maxD);
}

/* == words: measured at the picked weight, so nothing moves when a part is picked; "-" only in a word wider than the full width == */
const monoW = (s, size) => [...s].length * size * 0.6;   // Geist Mono: 0.60 em per letter
function textW(doc, s, size) {
  let ready = true; try { ready = doc.fonts.check(`${WP} 1em ${FONT}`); } catch { /* no FontFaceSet */ }
  return ready ? measureText(doc, s, size, WP) : v6WordW(s, size);
}
const wordsOf = s => s.trim().split(/\s+/);
function wrap(text, max, width) {
  const out = []; let line = "";
  for (const word of wordsOf(text)) {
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
function legendOf(doc, slices, nums) {
  const col = (i, x, size) => NUM_X - monoW(nums[i], size) - COL_GAP - DRAW_ROOM - x - NAME_DX, width = size => s => textW(doc, s, size);
  const place = (x, size) => ({ x, size, lines: slices.map((s, i) => wrap(s.label, col(i, x, size), width(size))) });
  for (let size = NAME; size >= NAME_MIN; size--) if (slices.every((s, i) => col(i, SIDE_X, size) >= MIN_COL && wordsOf(s.label).every(w => textW(doc, w, size) <= col(i, SIDE_X, size)))) return place(SIDE_X, size);
  return slices.every((_, i) => col(i, UNDER_X, NAME) >= MIN_COL) ? { ...place(UNDER_X, NAME), under: true } : null;
}

/* == looks: [mark, size, turn]. mark 0 line, 1 dot, 2 dash; turn = (mark + size) mod 3 == */
const LOOKS = [[0, 0], [1, 1], [2, 2], [0, 1], [1, 2], [2, 0], [0, 2], [1, 0], [2, 1]].map(([m, z]) => [m, z, (m + z) % 3]), TILE = 13, WEIGHT = [7.8, 6, 4.2];
const lookAt = (i, n) => LOOKS[n > 1 && n % 3 === 1 && i === n - 1 ? 7 : i % 9];   // the last part touches the first: never the same mark
function patternOf(doc, id, [m, z, t], at, ground, mark) {
  const w = WEIGHT[z], y = (TILE - w) / 2, a = w + 3.8;
  const bar = (x, top, width, rx) => E(doc, "rect", { x: r2(x), y: r2(top), width: r2(width), height: r2(w), rx, fill: mark }), dot = (x, cy) => E(doc, "circle", { cx: r2(x), cy: r2(cy), r: r2(w / 2 + 0.3), fill: mark });
  const turn = m === 0 ? [-45, 90, 45][t] : m === 2 ? [90, 0, -45][t] : 0;
  const [tw, th, ...marks] = m === 0 ? [TILE, TILE, bar(0, y, TILE)]
    : m === 2 ? [18, TILE * 2, bar(2.7, y, 12.6, 1), bar(-6.3, y + TILE, 12.6, 1), bar(11.7, y + TILE, 12.6, 1)]
    : t === 0 ? [TILE, TILE, dot(TILE / 2, TILE / 2)] : t === 1 ? [TILE * 1.3, TILE * 1.3, dot(TILE * 0.325, TILE * 0.325), dot(TILE * 0.975, TILE * 0.975)] : [a, TILE, dot(a / 2, TILE / 2)];
  const pat = E(doc, "pattern", { id, width: r2(tw), height: r2(th), patternUnits: "userSpaceOnUse", patternTransform: `translate(${r2(at[0])} ${r2(at[1])})${turn ? ` rotate(${turn})` : ""}` });
  pat.append(E(doc, "rect", { x: 0, y: 0, width: r2(tw), height: r2(th), fill: ground }), ...marks);
  return pat;
}
// new for each drawing, also for two that are drawn at the same moment: neither is on the page yet, so asking the page alone is not enough
let drawn = 0;
function newId(doc) { let id; do id = `kf-p-pie-${++drawn}`; while (doc.getElementById(id + "-0")); return id; }

/* == quiet colours: warm greys by contrast to the panel, brightest = largest part == */
const DARK = [30, 24, 19], LIGHT = [255, 246, 234], REST = [12.4, 3.2], CALM = [5.2, 3];   // DARK = --fig2-panel
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = c => `rgb(${c.map(v => Math.round(v)).join(", ")})`;
const lum = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) + 0.05; };
function grey(want) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (lum(mix(DARK, LIGHT, t)) / lum(DARK) < want) lo = t; else hi = t; }
  return mix(DARK, LIGHT, hi);
}

/* == ring: parts with parallel edges; the round corner is a stroke of the same fill == */
function partPath(cx, cy, a, b, gap) {
  const mid = (a + b) / 2, half = (b - a) / 2, g = Math.min(gap / 2, half * RI * 0.61), rr = Math.max(0, Math.min(ROUND, (half * RI - g) * 0.6)), o = RO - rr, i = RI + rr;
  if (half > Math.PI - 0.001) return { d: `M${cx} ${cy - o}A${o} ${o} 0 1 1 ${cx - 0.01} ${cy - o}ZM${cx} ${cy - i}A${i} ${i} 0 1 0 ${cx + 0.01} ${cy - i}Z`, stroke: rr * 2 };
  const reach = r => Math.max(0.0005, half - Math.asin(Math.min(0.99, (g + rr) / r))), at = (r, t) => `${r2(cx + Math.sin(t) * r)} ${r2(cy - Math.cos(t) * r)}`, ho = reach(o), hi = reach(i);
  return { d: `M${at(o, mid - ho)}A${r2(o)} ${r2(o)} 0 ${ho * 2 > Math.PI ? 1 : 0} 1 ${at(o, mid + ho)}L${at(i, mid + hi)}A${r2(i)} ${r2(i)} 0 ${hi * 2 > Math.PI ? 1 : 0} 0 ${at(i, mid - hi)}Z`, stroke: r2(rr * 2) };
}
// where the number of each part stands: on the part when plate and all fit, else outside the ring; null = no room, the legend has it
function placeNumbers(nums, parts, cx, cy, maxX) {
  const placed = [];
  return parts.map(({ a, b }, i) => {
    const w = monoW(nums[i], NUM), mid = (a + b) / 2, at = r => [cx + Math.sin(mid) * r, cy - Math.cos(mid) * r], [ix, iy] = at((RI + RO) / 2), half = w / 2 + 4;
    const inside = parts.length === 1 ? ix - half > cx - RO && w + 8 < 2 * RO : [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].every(([u, v]) => {
      const x = ix + u * half - cx, y = iy + v * PLATE_H / 2 - cy, q = Math.hypot(x, y); let t = Math.atan2(x, -y); if (t < 0) t += TURN;
      return q > RI + 1 && q < RO - 1 && t > a + 3.5 / q && t < b - 3.5 / q;
    });
    const [x, y] = inside ? [ix, iy] : at(RO + 9 + Math.abs(Math.sin(mid)) * (w / 2 - 4)), box = [x - w / 2 - 1.5, y - 9, x + w / 2 + 1.5, y + 9];
    const offRing = Math.hypot(Math.max(Math.abs(x - cx) - w / 2, 0), Math.max(Math.abs(y - cy) - 6, 0)) > RO + 1;
    if (!inside && !(offRing && box[0] > 1 && box[2] < maxX && !placed.some(q => box[0] < q[2] && q[0] < box[2] && box[1] < q[3] && q[1] < box[3]))) return null;
    placed.push(box); return { x, y, inside, half };
  });
}
function holeSize(doc, s) {
  for (let size = s.length > 3 ? 24 : 30; size >= HOLE_MIN; size--) if (Math.hypot(textW(doc, s, size) / 2 + 1, size * 0.35) <= RI - 1) return size;
  return null;
}

function valid(data) {
  return !!data && typeof data === "object" && data.kind === "pie" && typeof data.title === "string" && Array.isArray(data.slices) && data.slices.length >= 1 && data.slices.length <= 5 &&
    data.slices.every(s => s && typeof s === "object" && typeof s.label === "string" && s.label.trim() && typeof s.value === "number" && Number.isFinite(s.value) && s.value >= 0) &&
    data.slices.some(s => s.value > 0) && Number.isFinite(data.slices.reduce((sum, s) => sum + s.value, 0));
}

export default async function drawPie(data, host, emphasis) {
  if (!valid(data)) return null;
  await awaitFonts(host);
  const doc = host.ownerDocument, slices = data.slices, n = slices.length, sum = slices.reduce((t, s) => t + s.value, 0), unit = sumIs100(slices.map(s => s.value)) ? "%" : "", nums = slices.map(s => plain(s.value) + unit);
  const legend = legendOf(doc, slices, nums); if (!legend) return null;
  const { one, near } = pickTwo(slices.map((s, i) => ({ id: i, label: s.label })), emphasis), any = one != null, { x: LX, size, under } = legend;
  const listH = legend.lines.reduce((h, l) => h + l.length * LINE_H + ROW_GAP, -ROW_GAP), H = under ? RING_H + UNDER_GAP + listH + 4 : Math.max(RING_H, listH + 8), cx = under ? W / 2 : RING_X, cy = under ? RING_H / 2 : H / 2;
  const on0 = slices.map((_, i) => i).filter(i => slices[i].value > 0), m = on0.length;   // the parts on the ring: those above 0
  const at0 = []; on0.forEach((i, k) => { at0[i] = k; });
  let free = m; const look = slices.map((_, i) => i in at0 ? lookAt(at0[i], m) : LOOKS[Math.min(free++, LOOKS.length - 1)]);
  let acc = 0; const parts = on0.map(i => { const a = acc * TURN; acc += slices[i].value / sum; return { a, b: acc * TURN }; });
  const gap = Math.min(GAP, Math.min(...parts.map(p => p.b - p.a)) * RI * 0.6), spots = placeNumbers(on0.map(i => nums[i]), parts, cx, cy, under ? W - 1 : SIDE_X - 6);
  const rank = []; [...on0].sort((a, b) => slices[b].value - slices[a].value || a - b).forEach((i, r) => { rank[i] = r; });
  const [bright, dim] = any ? CALM : REST, tone = i => grey(bright * (dim / bright) ** (i in at0 ? (m > 1 ? rank[i] / (m - 1) : 0) : 1));

  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${r2(H)}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "pie", "data-cx": r2(cx), "data-cy": r2(cy) }), defs = svg.appendChild(E(doc, "defs")), id = newId(doc);
  const put = (el, attrs) => { for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); svg.appendChild(el); };
  const write = (s, x, y, fs, weight, fill, cls, anchor, mono) => put(lineWord(doc, s, x, y, false, true, anchor), { "font-size": fs, "font-weight": weight, fill, class: cls, ...(mono && { "font-family": MONO }) });
  const paint = (i, k, at) => {
    if (i === one) return TOK.acc;
    const c = tone(i), pid = `${id}-${k}`; defs.appendChild(i === near ? patternOf(doc, pid, look[i], at, TOK.two, TOK.twoD) : patternOf(doc, pid, look[i], at, css(mix(DARK, c, any ? 0.16 : 0.2)), css(c)));
    return `url(#${pid})`;
  };
  let y = under ? RING_H + UNDER_GAP : (H - listH) / 2;
  slices.forEach((_, i) => {
    const on = i === one || i === near, k0 = at0[i], spot = spots[k0], num = nums[i], lines = legend.lines[i];
    if (k0 != null) {
      const ring = partPath(cx, cy, parts[k0].a, parts[k0].b, gap), fill = paint(i, 2 * i, [0, 0]);
      svg.appendChild(E(doc, "path", { d: ring.d, fill, stroke: fill, "stroke-width": ring.stroke, "stroke-linejoin": "round", class: "kf-part", "data-part": i }));
    }
    if (spot && i !== one) {
      const by = spot.y + 6;
      if (i === near && spot.inside) put(nameWords(doc, [num], spot.x, by, LINE_H, "near")[0], { y: r2(by), "font-family": MONO, "font-size": NUM, class: "kf-num" });   // the one writer of a word on a pattern (halo)
      else {
        if (spot.inside) svg.appendChild(E(doc, "rect", { x: r2(spot.x - spot.half), y: r2(spot.y - PLATE_H / 2), width: r2(2 * spot.half), height: PLATE_H, rx: PLATE_R, fill: TOK.panel, class: "kf-plate" }));
        write(num, spot.x, by, NUM, on ? WP : any ? WQ : WN, on ? TOK.twoW : any ? TOK.d : TOK.w, "kf-num", "middle", true);
      }
    }
    lines.forEach((s, k) => write(s, LX + NAME_DX, y + 17 + k * LINE_H, size, on ? WP : WN, on || !any ? TOK.w : TOK.m, "kf-name"));
    write(num, NUM_X, y + 17, size, on ? WP : WN, on ? TOK.w : any ? TOK.d : TOK.m, "kf-value", "end", true);
    const top = y + 0.5, side = SW_H - 2 * SW_R, arc = (dx, dy) => `a${SW_R} ${SW_R} 0 0 1 ${dx} ${dy}`;
    svg.appendChild(E(doc, "path", { d: `M${LX + SW_R} ${r2(top)}h${SW_W - 2 * SW_R}${arc(SW_R, SW_R)}v${side}${arc(-SW_R, SW_R)}h${2 * SW_R - SW_W}${arc(-SW_R, -SW_R)}v${-side}${arc(SW_R, -SW_R)}Z`, fill: paint(i, 2 * i + 1, [LX, top + 0.5]), class: "kf-swatch", "data-part": i }));
    y += lines.length * LINE_H + ROW_GAP;
  });
  const hole = any ? holeSize(doc, nums[one]) : null;
  if (hole) { write(nums[one], cx, cy + hole * 0.35, hole, WP, TOK.w, "kf-hole", "middle"); svg.lastChild.setAttribute("letter-spacing", r2(hole * -0.02)); }
  svg._figW = W;
  return svg;
}
