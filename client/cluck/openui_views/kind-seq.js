// kind-seq.js — Sequence drawing ported from spur-cluck-v6.html draw.sequence + darken (mock lines 76, 349).
// 20 units = 1rem, canvas 420 wide. Pills 104x38 rx14, life lines 1 unit quiet grey dash 1 7, reply dash 10 8.
// Wrapped rows reserve their lines above the arrow; height follows the last arrow + 18. Null = alt fallback.
import { E, textW, pickEmphasis } from "./kind-layout.js";
import { V6C, v6Text, v6Path, v6Line, v6Wrap } from "./views.js";

const W = 420, TOP = 6, PILL_W = 104, PILL_MIN_H = 38, LIFE_TOP_GAP = 7, MSG_TOP_GAP = 45;
const ROW_STEP = 47, LINE_STEP = 28, LOOPW = 24, LOOPH = 14;
const K = "#120e0b"; // mock spur-cluck-v6.html line 6: --k
const G = "#8a7d70"; // mock spur-cluck-v6.html line 6: --g
const arrowPath = (x, y, dir) => `M${x - dir * 7} ${y - 6}l${dir * 7} 6 ${-dir * 7} 6`;

export default function drawSeq(data, host, emphasis) {
  if (!data || typeof data !== "object" || data.kind !== "sequence" || !Array.isArray(data.actors) || !Array.isArray(data.messages)) return null;
  const actors = data.actors, msgs = data.messages;
  if (actors.length < 1 || actors.length > 3 || msgs.length > 6) return null;
  const ids = new Map();
  for (const a of actors) {
    if (!a || typeof a !== "object" || typeof a.id !== "string" || !a.id || ids.has(a.id) || typeof a.label !== "string" || !a.label.trim()) return null;
    ids.set(a.id, ids.size);
  }
  for (const m of msgs) {
    if (!m || typeof m !== "object" || !ids.has(m.from) || !ids.has(m.to) || typeof m.text !== "string" || (m.type != null && typeof m.type !== "string")) return null;
  }
  const litId = pickEmphasis(actors, emphasis), n = actors.length;
  const centers = n === 1 ? [W / 2] : actors.map((_, i) => 62 + i * (296 / (n - 1)));
  const wrapped = actors.map(a => v6Wrap(a.label, 16, PILL_W - 20));
  const ah = Math.max(PILL_MIN_H, ...wrapped.map(lines => PILL_MIN_H + (lines.length - 1) * LINE_STEP));
  const nodes = actors.map((a, i) => ({ id: a.id, lines: wrapped[i], cx: centers[i], lit: a.id === litId }));
  const lifeTop = TOP + ah + LIFE_TOP_GAP;
  let cursor = TOP + ah + MSG_TOP_GAP, lastArrowY = TOP + ah;
  const rows = [];
  for (const m of msgs) {
    const fi = ids.get(m.from), ti = ids.get(m.to), xf = nodes[fi].cx, xt = nodes[ti].cx;
    const self = fi === ti, dotted = m.type === "dotted";
    const dir = self ? (xf + LOOPW <= W - 4 ? 1 : -1) : (xt >= xf ? 1 : -1);
    const span = self ? 120 : Math.max(40, Math.abs(xt - xf) - 8);
    const lines = m.text ? v6Wrap(m.text, 16, span) : [];
    const above = Math.max(0, lines.length - 1) * LINE_STEP;
    const y = cursor + above;
    const lw = lines.length ? Math.max(...lines.map(l => textW(l, 16))) : 0;
    let cx = self ? xf + dir * LOOPW / 2 : (xf + xt) / 2;
    cx = Math.max(26 + lw / 2, Math.min(W - 26 - lw / 2, cx));
    rows.push({ xf, xt, self, dotted, dir, lines, cx, y });
    lastArrowY = self ? y + LOOPH : y;
    cursor = y + ROW_STEP + (self ? LOOPH : 0);
  }
  const H = Math.ceil(rows.length ? lastArrowY + 18 : Math.max(248, lifeTop + 18));
  const doc = host.ownerDocument;
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "sequence" });
  nodes.forEach((nd, ai) => {
    const tone = nd.lit ? V6C.A : V6C.F, tfill = nd.lit ? K : V6C.W;
    svg.appendChild(E(doc, "rect", { class: "v6-pill", "data-actor": ai, x: nd.cx - PILL_W / 2, y: TOP, width: PILL_W, height: ah, rx: 14, fill: tone }));
    nd.lines.forEach((line, i) => svg.appendChild(v6Text(doc, nd.cx, TOP + ah / 2 + 6 + (i - (nd.lines.length - 1) / 2) * LINE_STEP, line, 16, tfill)));
    svg.appendChild(v6Path(doc, `M${nd.cx} ${lifeTop}L${nd.cx} ${H - 9}`, G, 1, "1 7"));
  });
  for (const r of rows) {
    if (r.self) {
      const x = r.xf, xo = x + r.dir * LOOPW, y1 = r.y + LOOPH;
      const d = `M${x} ${r.y}L${xo} ${r.y}L${xo} ${y1}L${x} ${y1}`;
      svg.appendChild(v6Path(doc, d, V6C.M, 2, r.dotted ? "10 8" : ""));
      svg.appendChild(v6Path(doc, arrowPath(x, y1, -r.dir), V6C.M, 2));
    } else {
      svg.appendChild(v6Line(doc, r.xf, r.y, r.xt, r.y, V6C.M, 2, r.dotted ? "10 8" : ""));
      svg.appendChild(v6Path(doc, arrowPath(r.xt, r.y, r.dir), V6C.M, 2));
    }
    r.lines.forEach((line, i) => svg.appendChild(v6Text(doc, r.cx, r.y - 11 - (r.lines.length - 1 - i) * LINE_STEP, line, 16, V6C.W)));
  }
  svg._figW = W;
  return svg;
}
