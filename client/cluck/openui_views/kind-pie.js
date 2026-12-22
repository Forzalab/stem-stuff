// kind-pie.js — Pie drawing ported from spur-cluck-v6.html draw.pie (mock line 393): 40 rim ticks,
// hole number + name, and a swatch list. Right-hand list at x=269 (mock) only when every name fits two
// lines with whole words; otherwise the ring is centred at x=210 and the list runs full width under it.
// 20 units = 1rem, canvas 420 wide. Null = alt fallback.
import { E } from "./kind-layout.js";
import { V6C, v6Text, v6Bold, v6Line, v6Box, v6Wrap, v6WordW } from "./views.js";

const W = 420, CX_RIGHT = 136, CY = 124, R_OUT = 109, R_IN = 72, TICK_IN = 114, TICK_OUT = 117, TICK_MAJOR = 122;
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const LIST_TOP = 63, LIST_STEP = 55, LIST_LINE_STEP = 30, HOLE_LINE_STEP = 31, UNDER_TOP = CY + TICK_MAJOR + 24;

function compass(x, y, r, i, n = 100) {
  return [x + Math.sin(i * 2 * Math.PI / n) * r, y - Math.cos(i * 2 * Math.PI / n) * r];
}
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
function pickLit(slices, emphasis) {
  const list = Array.isArray(emphasis) ? emphasis : typeof emphasis === "string" ? [emphasis] : [];
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue;
    const hits = slices.map((s, i) => ({ s, i })).filter(x => x.s.label === raw);
    if (hits.length === 1) return hits[0].i;
  }
  return 0;
}
function greyTones(n, lit) {
  const greys = [];
  for (let i = 0; i < n; i++) if (i !== lit) greys.push(i);
  const m = greys.length;
  if (!m) return [];
  const adj = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (i !== lit && j !== lit) {
      adj[i].push(j);
      adj[j].push(i);
    }
  }
  let best = null, bestScore = -1;
  for (let mask = 0; mask < (1 << m); mask++) {
    const col = new Map();
    let ok = true;
    greys.forEach((idx, k) => col.set(idx, (mask >> k) & 1));
    for (const i of greys) for (const j of adj[i]) if (col.get(i) === col.get(j)) ok = false;
    if (!ok) continue;
    let score = 0;
    greys.forEach((idx, k) => { if (col.get(idx) === (k % 2)) score++; });
    if (score > bestScore) {
      bestScore = score;
      best = col;
    }
  }
  if (!best) {
    best = new Map();
    greys.forEach((idx, k) => best.set(idx, k % 2));
  }
  return greys.map(idx => ({ idx, tone: best.get(idx) ? G : V6C.D }));
}
const numWOf = num => [...num].length * 18 * 0.62;
const rawW = (s, fs, mono = false) => v6WordW(s, fs, mono) / 1.03;
function cornersFit(baselines, fs, widths, cx) {
  for (let i = 0; i < baselines.length; i++) {
    const half = widths[i] / 2, top = baselines[i] - fs, bottom = baselines[i] + fs * 0.3;
    for (const x of [cx - half, cx + half]) for (const y of [top, bottom]) {
      if (Math.hypot(x - cx, y - CY) > 65.5) return false;
    }
  }
  return true;
}
function holeNumSize(num, baseY, cx) {
  for (let size = 39; size >= 16; size--) {
    if (cornersFit([baseY], size, [rawW(num, size)], cx)) return size;
  }
  return 16;
}
function holeLayout(label, num, cx) {
  let lines = v6Wrap(label, 20, 112);
  if (lines.length > 2) lines = [];
  let shift = lines.length === 2 ? 20 : 0;
  let baseNum = 131 - shift, numSize = holeNumSize(num, baseNum, cx);
  if (lines.length) {
    const base = lines.map((_, i) => 167 - shift + i * HOLE_LINE_STEP);
    const widths = lines.map(line => rawW(line, 20));
    const gap = base[0] - 20 - (baseNum + numSize * 0.3);
    if (!cornersFit(base, 20, widths, cx) || gap < 4) {
      lines = [];
      shift = 0;
      baseNum = 131;
      numSize = holeNumSize(num, baseNum, cx);
    }
  }
  return { lines, shift, numSize };
}
function drawPie(data, host, emphasis) {
  if (!data || typeof data !== "object" || data.kind !== "pie" || typeof data.title !== "string" || !Array.isArray(data.slices)) return null;
  const slices = data.slices;
  if (slices.length < 1 || slices.length > 5) return null;
  let total = 0;
  for (const s of slices) {
    if (!s || typeof s !== "object" || typeof s.label !== "string" || !s.label.trim()) return null;
    if (typeof s.value !== "number" || !Number.isFinite(s.value) || s.value <= 0) return null;
    total += s.value;
  }
  if (!Number.isFinite(total) || total <= 0) return null;
  const lit = pickLit(slices, emphasis), percent = sumIs100(slices.map(s => s.value));
  const fmt = v => plain(v) + (percent ? "%" : "");
  const tones = slices.map((_, i) => (i === lit ? V6C.W : null));
  for (const g of greyTones(slices.length, lit)) tones[g.idx] = g.tone;
  const nums = slices.map(s => fmt(s.value)), numWs = nums.map(numWOf);
  const rightCols = numWs.map(nw => 405 - nw - 8 - 295);
  const rightLines = slices.map((s, i) => v6Wrap(s.label, 18, Math.max(36, rightCols[i])));
  const rightFits = slices.every((s, i) => {
    const col = rightCols[i];
    if (col <= 0 || rightLines[i].length > 2) return false;
    return s.label.trim().split(/\s+/).every(word => v6WordW(word, 18) <= col);
  });
  const under = !rightFits;
  const cx = under ? W / 2 : CX_RIGHT, cy = CY;
  const pt = (r, i) => compass(cx, cy, r, i);
  const doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} 248`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "pie" });
  if (slices.length === 1) {
    const d = `M${pt(R_OUT, 0)}A${R_OUT} ${R_OUT} 0 1 1 ${pt(R_OUT, 50)}A${R_OUT} ${R_OUT} 0 1 1 ${pt(R_OUT, 0)}Z ` +
      `M${pt(R_IN, 0)}A${R_IN} ${R_IN} 0 1 0 ${pt(R_IN, 50)}A${R_IN} ${R_IN} 0 1 0 ${pt(R_IN, 0)}Z`;
    svg.appendChild(E(doc, "path", { d, fill: V6C.A, "fill-rule": "evenodd" }));
  } else {
    const spans = [];
    let cur = 0;
    for (const s of slices) {
      const span = s.value / total * 100;
      spans.push({ a: cur, b: cur + span, span });
      cur += span;
    }
    spans.forEach((g, i) => {
      const gap = Math.min(0.35, g.span * 0.25), a = g.a + gap, b = g.b - gap, flag = (g.b - g.a) > 50 ? 1 : 0;
      const d = `M${pt(R_OUT, a)}A${R_OUT} ${R_OUT} 0 ${flag} 1 ${pt(R_OUT, b)}` +
        `L${pt(R_IN, b)}A${R_IN} ${R_IN} 0 ${flag} 0 ${pt(R_IN, a)}Z`;
      svg.appendChild(E(doc, "path", { d, fill: tones[i] === V6C.W ? V6C.A : tones[i] }));
    });
  }
  for (let i = 0; i < 40; i++) {
    const rOut = i % 4 ? TICK_OUT : TICK_MAJOR;
    svg.appendChild(v6Line(doc, ...pt(TICK_IN, i * 2.5), ...pt(rOut, i * 2.5), G, i % 4 ? 1 : 2));
  }
  const holeValue = fmt(slices[lit].value), hole = holeLayout(slices[lit].label, holeValue, cx);
  svg.appendChild(v6Bold(doc, cx, 131 - hole.shift, holeValue, hole.numSize, V6C.W));
  hole.lines.forEach((line, i) => svg.appendChild(v6Text(doc, cx, 167 - hole.shift + i * HOLE_LINE_STEP, line, 20, V6C.M)));
  let y = under ? UNDER_TOP : LIST_TOP, H = 248;
  for (let i = 0; i < slices.length; i++) {
    const s = slices[i], tone = tones[i], num = nums[i];
    const col = under ? 396 - numWs[i] - 8 - 50 : Math.max(36, rightCols[i]);
    const lines = under ? v6Wrap(s.label, 18, Math.max(36, col)) : rightLines[i];
    const swatchX = under ? 24 : 269, nameX = under ? 50 : 295, numX = under ? 396 : 405;
    svg.appendChild(v6Box(doc, swatchX, y, 16, 16, 4, tone));
    lines.forEach((line, k) => svg.appendChild(v6Text(doc, nameX, y + 15 + k * LIST_LINE_STEP, line, 18, V6C.W, "start")));
    svg.appendChild(v6Text(doc, numX, y + 15, num, 18, V6C.W, "end", true));
    H = Math.max(H, y + 15 + (lines.length - 1) * LIST_LINE_STEP + 12 + 30);
    y += under ? 34 + (lines.length - 1) * LIST_LINE_STEP : Math.max(LIST_STEP, 18 + (lines.length - 1) * LIST_LINE_STEP + 17);
  }
  if (H !== 248) svg.setAttribute("viewBox", `0 0 ${W} ${Math.ceil(H)}`);
  svg._figW = W;
  return svg;
}

export default drawPie;
