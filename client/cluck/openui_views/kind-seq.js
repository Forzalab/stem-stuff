// kind-seq.js — Sequence drawing, Dec 23 mock look: named pills, dotted life lines, lines between actors,
// open arrow heads, one amber (asked), one pattern (next to it), white way messages. Canvas 420 units wide.
import { E, nameWords, lineWord, WP, CORNER, wire, head, softPath, arrowPath, wrapByWidth, measureText, pickTwo, patternDef, awaitFonts, r2, TOK } from "./kind-layout.js";

const W = 420, PILL_W = 116, PILL_H = 44, LINE_STEP = 28, PILL_LS = 28, ROW_STEP = 48, MSG0 = 96, LIFE_GAP = 10, SELF_DROP = 22, WORD_GAP = 4.3, ASC17 = 17.2, DESC17 = 5.1, MIN_SEG = 20.1;

// WHOLE WORDS (brief point 4b): only when today's columns (116 wide, evenly spaced) would cut a word. Boxes grow to their longest word and stand 12 or more
// apart, the gap of a long message word grows; when it can not, the word stands over the life line (cut around it). No room: 18 down to 15, then short boxes under 116, then null = text.
const FRAME = 2, BOX_GAP = 12, MIN_W = 72, WORD_ROOM = 15;   // Chrome 141 draws a line up to 7 wider than it measures, and a word stays 4 from a life line
const longest = (doc, s, size) => Math.max(0, ...String(s).trim().split(/\s+/).map(w => measureText(doc, w, size, WP)));
function columns(doc, actors, msgs, ids) {
  const n = actors.length, even = n === 1 ? [W / 2] : actors.map((_, i) => 60 + i * 300 / (n - 1));
  const limit = (m, cx) => { const f = cx[ids.get(m.from)], t = cx[ids.get(m.to)]; return f === t ? Math.max(60, Math.min(160, f + 24 <= W - 10 ? W - 8 - f : f - 8)) : Math.max(60, Math.abs(t - f) - 12); };
  const today = { cx: even, wide: actors.map(() => PILL_W), room: actors.map(() => PILL_W - 16), size: 18, word: 17, limit: m => limit(m, even), air: 0 };
  if (actors.every(a => longest(doc, a.label, 18) <= PILL_W - 16) && msgs.every(m => longest(doc, m.text, 17) <= today.limit(m))) return today;
  const fit = (size, names, wide, room) => {
    const word = Math.max(15, size - 1); if (msgs.some(m => longest(doc, m.text, word) > W - 24)) return null;
    const min = wide.slice(1).map((w, i) => (wide[i] + w) / 2 + BOX_GAP), first = FRAME + wide[0] / 2, last = W - FRAME - wide[n - 1] / 2;
    let cx = [W / 2];
    if (n === 1 ? wide[0] > W - 2 * FRAME : last - first < min.reduce((s, d) => s + d, 0) - 0.01) return null;
    if (n === 2) cx = [first, last];
    if (n === 3) {
      const need = i => Math.max(min[i], ...msgs.filter(m => { const f = ids.get(m.from), t = ids.get(m.to); return Math.min(f, t) === i && Math.abs(f - t) === 1; }).map(m => longest(doc, m.text, word) + WORD_ROOM));
      const lo = first + need(0), hi = last - need(1), mid = (first + last) / 2, clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
      cx = [first, lo <= hi ? clampTo(mid, lo, hi) : clampTo((lo + hi) / 2, first + min[0], last - min[1]), last];
    }
    return { cx, wide, room: names.map((w, i) => Math.max(w, room[i])), size, word, limit: m => Math.max(limit(m, cx), longest(doc, m.text, word)), air: 4 };
  };
  const namesAt = size => actors.map(a => longest(doc, a.label, size));
  for (const size of [18, 17, 16, 15]) for (const pad of [16, 12, 8]) {
    const names = namesAt(size), wide = names.map(w => w <= PILL_W - 16 ? PILL_W : Math.ceil(w + 2 * pad)), got = fit(size, names, wide, wide.map(w => w - 2 * (w === PILL_W ? 8 : pad))); if (got) return got;
  }
  // last step before text: the short boxes give room, all to one width when that fits, else each to its own name; never under MIN_W
  const names = namesAt(15), short = names.map(w => w <= PILL_W - 16), many = short.filter(Boolean).length, free = W - 2 * FRAME - BOX_GAP * (n - 1);
  if (many) for (const one of [true, false]) for (const pad of [16, 12, 8]) {
    const own = names.map(w => Math.ceil(w + 2 * pad)), low = own.map(w => Math.max(MIN_W, w)), need = Math.max(...low.filter((_, i) => short[i])), same = Math.min(PILL_W, Math.floor((free - own.reduce((s, w, i) => s + (short[i] ? 0 : w), 0)) / many));
    if (one && same < need) continue;
    const wide = own.map((w, i) => !short[i] ? w : one ? same : low[i]), got = fit(15, names, wide, wide.map(w => w - 2 * pad)); if (got) return got;
  }
  return null;
}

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
  const n = actors.length, cols = columns(doc, actors, msgs, ids); if (!cols) return null;
  const { cx: cxOf, wide, size, word, air } = cols, wrapped = actors.map((a, i) => wrapByWidth(doc, a.label, size, WP, cols.room[i]));
  const pillH = PILL_H + (Math.max(...wrapped.map(x => x.length)) - 1) * PILL_LS, lifeTop = pillH + LIFE_GAP;
  const msg0 = lifeTop + 42;
  const buildRows = start => {
    const rows = []; let cursor = start, prevBottom = pillH;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i], fi = ids.get(m.from), ti = ids.get(m.to), xf = cxOf[fi], xt = cxOf[ti];
      const self = fi === ti, dir = self ? (xf + 24 <= W - 10 ? 1 : -1) : (xt >= xf ? 1 : -1), dotted = m.type === "dotted";
      const maxW = cols.limit(m);
      const lines = m.text ? wrapByWidth(doc, m.text, word, WP, maxW) : [];
      // a word nearer than 4 to its own arrow head stands a little higher. In today's columns (air 0) that begins 34.5 under the gap, measured in Chrome 141, and only the row beside the head counts
      const reach = Math.max(0, ...(air ? lines : lines.slice(-1)).map(l => measureText(doc, l, word, WP) + (air && 0.4 * l.length))), up = !self && reach > Math.abs(xt - xf) - (air ? 34 : 34.5) ? 16 : 10;
      let y = i === 0 ? start : cursor;
      const top = y - up - Math.max(0, lines.length - 1) * LINE_STEP - 13, minTop = prevBottom + 16;
      if (top < minTop) y += minTop - top;
      const way = one != null && near != null && ((m.from === one && m.to === near) || (m.from === near && m.to === one));
      rows.push({ m, up, xf, xt, self, dir, dotted, lines, y, way, fi, ti });
      prevBottom = y + (self ? SELF_DROP : 0); cursor = y + ROW_STEP + (self ? SELF_DROP : 0);
    }
    return rows;
  };
  const labelCentre = r => {
    if (!r.self && !air) return (r.xf + r.xt) / 2;
    const lw = r.lines.length ? Math.max(...r.lines.map(l => measureText(doc, l, word, WP) + (air && 0.4 * l.length))) : 0;
    if (!r.self) return Math.max(6 + lw / 2, Math.min(W - 6 - lw / 2, (r.xf + r.xt) / 2));
    return Math.max(6 + lw / 2, Math.min(W - 6 - lw / 2, r.xf + r.dir * 26));
  };
  const gapsOf = rows => {
    const gaps = actors.map(() => []);
    for (const r of rows) {
      const cx = labelCentre(r);
      r.lines.forEach((line, i) => {
        const lw = measureText(doc, line, word, WP) + 2 * (air + (air && 0.2 * line.length)), x1 = cx - lw / 2, x2 = cx + lw / 2;
        const base = r.y - r.up - (r.lines.length - 1 - i) * LINE_STEP, y0 = base - ASC17 - WORD_GAP, y1 = base + DESC17 + WORD_GAP;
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
      r.lines.forEach((line, i) => svg.appendChild(lineWord(doc, line, lx, r.y - r.up - (r.lines.length - 1 - i) * LINE_STEP, r.way, one != null, "middle", word)));
    } else {
      const x0 = r.xf + (r.dir > 0 ? 5 : -5), x1 = r.xt + (r.dir > 0 ? -5 : 5), P = [[x0, r.y], [x1, r.y]];
      svg.appendChild(wire(doc, `M${r2(x0)},${r2(r.y)}L${r2(x1)},${r2(r.y)}`, color, dash));
      svg.appendChild(head(doc, arrowPath(P), color));
      const cx = labelCentre(r);
      r.lines.forEach((line, i) => svg.appendChild(lineWord(doc, line, cx, r.y - r.up - (r.lines.length - 1 - i) * LINE_STEP, r.way, one != null, "middle", word)));
    }
  }
  actors.forEach((a, ai) => {
    const x = cxOf[ai], on = a.id === one, nr = a.id === near;
    const fill = on ? TOK.acc : nr ? `url(#${pid})` : TOK.box, lines = wrapped[ai];
    svg.appendChild(E(doc, "rect", { x: r2(x - wide[ai] / 2), y: 0, width: wide[ai], height: pillH, rx: CORNER, fill }));
    svg.append(...nameWords(doc, lines, x, pillH / 2, PILL_LS, on ? "one" : nr ? "near" : "", TOK.w, size));
  });
  svg._figW = W;
  return svg;
}
