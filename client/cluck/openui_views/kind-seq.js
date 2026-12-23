// kind-seq.js — Sequence drawing, Dec 23 mock look: named pills, dotted life lines, lines between actors,
// open arrow heads, one amber (asked), one pattern (next to it), white way messages. Canvas 420 units wide.
import { E, label, wire, head, softPath, arrowPath, wrapByWidth, measureText, pickTwo, patternDef, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420, PILL_W = 116, PILL_H = 44, LINE_STEP = 28, PILL_LS = 28, ROW_STEP = 48, MSG0 = 96, LIFE_GAP = 10;

export default async function drawSeq(data, host, emphasis) {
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
  await awaitFonts(host);
  const doc = host.ownerDocument, { one, near } = pickTwo(actors, emphasis);
  const n = actors.length, cxOf = n === 1 ? [W / 2] : actors.map((_, i) => 60 + i * 300 / (n - 1));
  const wrapped = actors.map(a => wrapByWidth(doc, a.label, 18, 560, PILL_W - 16));
  const pillH = PILL_H + (Math.max(...wrapped.map(x => x.length)) - 1) * PILL_LS, lifeTop = pillH + LIFE_GAP;
  const msg0 = lifeTop + 42;
  const rows = [];
  let cursor = msg0, prevBottom = pillH;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i], fi = ids.get(m.from), ti = ids.get(m.to), xf = cxOf[fi], xt = cxOf[ti];
    const self = fi === ti, dir = self ? (xf + 24 <= W - 10 ? 1 : -1) : (xt >= xf ? 1 : -1), dotted = m.type === "dotted";
    const maxW = self ? Math.max(60, Math.min(160, dir > 0 ? W - 8 - xf : xf - 8)) : Math.max(60, Math.abs(xt - xf) - 12);
    const lines = m.text ? wrapByWidth(doc, m.text, 17, 450, maxW) : [];
    let y = i === 0 ? msg0 : cursor;
    const top = y - 10 - Math.max(0, lines.length - 1) * LINE_STEP - 13, minTop = prevBottom + 16;
    if (top < minTop) y += minTop - top;
    const way = one != null && near != null && ((m.from === one && m.to === near) || (m.from === near && m.to === one));
    rows.push({ m, xf, xt, self, dir, dotted, lines, y, way, fi, ti });
    prevBottom = y + (self ? 14 : 0); cursor = y + ROW_STEP + (self ? 14 : 0);
  }
  const lastBottom = rows.length ? rows.at(-1).y + (rows.at(-1).self ? 14 : 0) : lifeTop;
  const H = Math.max(262, lastBottom + 22);
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "sequence" });
  let pid = null;
  if (near != null) { const p = patternDef(doc, "sequence"); svg.appendChild(p.defs); pid = p.id; }
  actors.forEach((a, ai) => {
    const x = cxOf[ai];
    svg.appendChild(wire(doc, `M${r2(x)},${r2(lifeTop)}L${r2(x)},${r2(H - 4)}`, TOK.line, "0 8"));
  });
  for (const r of rows) {
    const color = r.way ? TOK.w : one != null ? TOK.line : TOK.m, dash = r.dotted ? "8 8" : null;
    if (r.self) {
      const x = r.xf, xo = x + r.dir * 24, y1 = r.y + 14, P = [[x, r.y], [xo, r.y], [xo, y1], [x, y1]];
      svg.appendChild(wire(doc, softPath(P), color, dash));
      svg.appendChild(head(doc, arrowPath(P), color));
      const lw = r.lines.length ? Math.max(...r.lines.map(l => measureText(doc, l, 17, 450))) : 0;
      const lx = Math.max(6 + lw / 2, Math.min(W - 6 - lw / 2, x + r.dir * 26));
      r.lines.forEach((line, i) => svg.appendChild(label(doc, line, lx, r.y - 10 - (r.lines.length - 1 - i) * LINE_STEP, { size: 17, weight: r.way ? 650 : 450, fill: r.way ? TOK.w : TOK.m, anchor: "middle", cls: "kf-word" })));
    } else {
      const x0 = r.xf + (r.dir > 0 ? 5 : -5), x1 = r.xt + (r.dir > 0 ? -5 : 5), P = [[x0, r.y], [x1, r.y]];
      svg.appendChild(wire(doc, `M${r2(x0)},${r2(r.y)}L${r2(x1)},${r2(r.y)}`, color, dash));
      svg.appendChild(head(doc, arrowPath(P), color));
      const cx = (r.xf + r.xt) / 2;
      r.lines.forEach((line, i) => svg.appendChild(label(doc, line, cx, r.y - 10 - (r.lines.length - 1 - i) * LINE_STEP, { size: 17, weight: r.way ? 650 : 450, fill: r.way ? TOK.w : TOK.m, anchor: "middle", cls: "kf-word" })));
    }
  }
  actors.forEach((a, ai) => {
    const x = cxOf[ai], on = a.id === one, nr = a.id === near;
    const fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box, lines = wrapped[ai];
    svg.appendChild(E(doc, "rect", { x: r2(x - PILL_W / 2), y: 0, width: PILL_W, height: pillH, rx: 14, fill }));
    lines.forEach((line, i) => svg.appendChild(label(doc, line, x, pillH / 2 + 6.3 + (i - (lines.length - 1) / 2) * PILL_LS, { size: 18, weight: on || nr ? 650 : 560, fill: on || nr ? TOK.ink : TOK.w, anchor: "middle", cls: "kf-name" })));
  });
  svg._figW = W;
  return svg;
}
