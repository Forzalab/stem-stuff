// kind-seq.js — Sequence drawing, Dec 23 mock look: named pills, dotted life lines, lines between actors,
// open arrow heads, one amber (asked), one pattern (next to it), white way messages. Canvas 420 units wide.
import { E, label, wire, head, softPath, arrowPath, wrapByWidth, measureText, pickTwo, patternDef, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420, PILL_W = 116, PILL_H = 44, LINE_STEP = 28, PILL_LS = 28, ROW_STEP = 48, MSG0 = 96, LIFE_GAP = 10, SELF_DROP = 22, WORD_GAP = 4.0, ASC17 = 17.2, DESC17 = 5.1, MIN_SEG = 20.1;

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
  const buildRows = start => {
    const rows = []; let cursor = start, prevBottom = pillH;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i], fi = ids.get(m.from), ti = ids.get(m.to), xf = cxOf[fi], xt = cxOf[ti];
      const self = fi === ti, dir = self ? (xf + 24 <= W - 10 ? 1 : -1) : (xt >= xf ? 1 : -1), dotted = m.type === "dotted";
      const maxW = self ? Math.max(60, Math.min(160, dir > 0 ? W - 8 - xf : xf - 8)) : Math.max(60, Math.abs(xt - xf) - 12);
      const lines = m.text ? wrapByWidth(doc, m.text, 17, 450, maxW) : [];
      let y = i === 0 ? start : cursor;
      const top = y - 10 - Math.max(0, lines.length - 1) * LINE_STEP - 13, minTop = prevBottom + 16;
      if (top < minTop) y += minTop - top;
      const way = one != null && near != null && ((m.from === one && m.to === near) || (m.from === near && m.to === one));
      rows.push({ m, xf, xt, self, dir, dotted, lines, y, way, fi, ti });
      prevBottom = y + (self ? SELF_DROP : 0); cursor = y + ROW_STEP + (self ? SELF_DROP : 0);
    }
    return rows;
  };
  const labelCentre = r => {
    if (!r.self) return (r.xf + r.xt) / 2;
    const lw = r.lines.length ? Math.max(...r.lines.map(l => measureText(doc, l, 17, r.way ? 650 : 450))) : 0;
    return Math.max(6 + lw / 2, Math.min(W - 6 - lw / 2, r.xf + r.dir * 26));
  };
  const gapsOf = rows => {
    const gaps = actors.map(() => []);
    for (const r of rows) {
      const cx = labelCentre(r);
      r.lines.forEach((line, i) => {
        const lw = measureText(doc, line, 17, r.way ? 650 : 450), x1 = cx - lw / 2, x2 = cx + lw / 2;
        const base = r.y - 10 - (r.lines.length - 1 - i) * LINE_STEP, y0 = base - ASC17 - WORD_GAP, y1 = base + DESC17 + WORD_GAP;
        for (let ai = 0; ai < n; ai++) if (cxOf[ai] > x1 && cxOf[ai] < x2) gaps[ai].push([y0, y1]);
      });
    }
    return gaps;
  };
  let shift = 0, rows = buildRows(msg0), gaps = gapsOf(rows);
  for (let tries = 0; tries < 3; tries++) {
    let need = 0;
    for (const list of gaps) for (const [a] of list) if (a > lifeTop && a - lifeTop < MIN_SEG) need = Math.max(need, MIN_SEG - (a - lifeTop) + 0.05);
    if (!need) break;
    shift += need; rows = buildRows(msg0 + shift); gaps = gapsOf(rows);
  }
  const lastBottom = rows.length ? rows.at(-1).y + (rows.at(-1).self ? SELF_DROP : 0) : lifeTop;
  let H = Math.ceil(Math.max(262, lastBottom + 22));
  for (const list of gaps) for (const [, b] of list) { const tail = H - 4 - b; if (tail > 0 && tail < MIN_SEG) H = Math.max(H, Math.ceil(b + 24 + 0.05)); }
  const mergedGaps = list => {
    const out = [];
    for (const [a, b] of list.map(([a, b]) => [Math.max(lifeTop, a), Math.min(H - 4, b)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
      const last = out.at(-1);
      if (last && a - last[1] < MIN_SEG) last[1] = Math.max(last[1], b); else out.push([a, b]);
    }
    return out;
  };
  const segsOfActor = ai => {
    const gs = mergedGaps(gaps[ai]), segs = []; let y = lifeTop;
    for (const [a, b] of gs) { if (a - y >= MIN_SEG) segs.push([y, a]); y = Math.max(y, b); }
    if (H - 4 - y >= MIN_SEG) segs.push([y, H - 4]);
    return gs.length ? segs : [[lifeTop, H - 4]];
  };
  const svg = E(doc, "svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false", class: "kf-svg", "data-kind": "sequence" });
  let pid = null;
  if (near != null) { const p = patternDef(doc, "sequence"); svg.appendChild(p.defs); pid = p.id; }
  actors.forEach((a, ai) => {
    const x = cxOf[ai], segs = segsOfActor(ai);
    const d = (gaps[ai].length ? segs.map(([y0, y1]) => `M${r2(x)},${r2(y0)}L${r2(x)},${r2(y1)}`).join(" ") : `M${r2(x)},${r2(lifeTop)}L${r2(x)},${r2(H - 4)}`);
    svg.appendChild(wire(doc, d, TOK.line, "0 8"));
  });
  for (const r of rows) {
    const color = r.way ? TOK.w : one != null ? TOK.line : TOK.m, dash = r.dotted ? "8 8" : null;
    if (r.self) {
      const x = r.xf, xo = x + r.dir * 24, y1 = r.y + SELF_DROP, P = [[x, r.y], [xo, r.y], [xo, y1], [x, y1]];
      svg.appendChild(wire(doc, softPath(P), color, dash));
      svg.appendChild(head(doc, arrowPath(P), color));
      const lx = labelCentre(r);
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
    lines.forEach((line, i) => svg.appendChild(label(doc, line, x, pillH / 2 + 6.3 + (i - (lines.length - 1) / 2) * PILL_LS, { size: 18, weight: on || nr ? 650 : 560, fill: on ? TOK.ink : nr ? TOK.twoW : TOK.w, anchor: "middle", cls: "kf-name" })));
  });
  svg._figW = W;
  return svg;
}
