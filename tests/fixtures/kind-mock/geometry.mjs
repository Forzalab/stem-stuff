// Real-geometry check for general Flowchart/State/Sequence drawings: every word box stays >=4 from
// every line/arrow head, every wire leg is either straight or >=20 (no 0.5..20 jog), and (Flowchart, State) the word of a
// line is nearer to its own line than to every other line, and the word of a line back up stands beside its longest leg (<=20). Own line = the last wire before the word in drawing order.
export function measureGeometry() {
  const svg = document.querySelector(".vw-fig svg"); if (!svg) return { missing: true };
  const texts = [...svg.querySelectorAll("text")].map((el, i) => { const b = el.getBBox(); return { i, text: el.textContent, cls: el.getAttribute("class") || "", x: b.x, y: b.y, w: b.width, h: b.height }; });
  const paths = [...svg.querySelectorAll("path.kf-wire,path.kf-arrow")].map((el, i) => {
    const L = el.getTotalLength(), n = Math.max(2, Math.ceil(L / 0.5)), pts = [];
    for (let k = 0; k <= n; k++) { const q = el.getPointAtLength(L * k / n); pts.push([q.x, q.y]); }
    return { i, cls: el.classList.contains("kf-wire") ? "line" : "head", d: el.getAttribute("d") || "", pts };
  });
  const ptRect = (x, y, t) => Math.hypot(Math.max(t.x - x, 0, x - (t.x + t.w)), Math.max(t.y - y, 0, y - (t.y + t.h)));
  const wordClose = []; let minWordDist = Infinity;
  for (const t of texts) for (const p of paths) {
    let dmin = Infinity;
    for (const [x, y] of p.pts) { const d = ptRect(x, y, t); if (d < dmin) dmin = d; if (!dmin) break; }
    if (dmin < minWordDist) minWordDist = dmin;
    if (dmin < 4 - 1e-6) wordClose.push(`${t.text}:${p.cls}@${p.i}:${dmin.toFixed(2)}`);
  }
  const parseSubpaths = d => {
    const toks = d.match(/[MLQmlq]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [], subs = [];
    let j = 0, cur = null, last = null;
    const num = () => +toks[j++];
    while (j < toks.length) {
      const c = toks[j++];
      if (c === "M" || c === "m") { if (cur) subs.push({ pts: cur, end: last }); const x = num(), y = num(); cur = [[x, y]]; last = [x, y]; }
      else if (c === "L" || c === "l") last = [num(), num()];
      else if (c === "Q" || c === "q") { const x1 = num(), y1 = num(), x2 = num(), y2 = num(); if (cur) cur.push([x1, y1]); last = [x2, y2]; }
      else throw new Error("unexpected wire path command " + c);
    }
    if (cur) subs.push({ pts: cur, end: last });
    return subs.map(s => s.pts.length === 1 && Math.abs(s.end[0] - s.pts[0][0]) < 1e-6 && Math.abs(s.end[1] - s.pts[0][1]) < 1e-6 ? [] : [...s.pts, s.end]);
  };
  const shortLegs = [];
  for (const p of paths) if (p.cls === "line") for (const poly of parseSubpaths(p.d)) for (let k = 1; k < poly.length; k++) {
    const a = poly[k - 1], b = poly[k], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > 0.5 && len < 20 - 1e-6) shortLegs.push(`line${p.i}:${len.toFixed(1)}@${a.map(v => v.toFixed(1)).join(",")}-${b.map(v => v.toFixed(1)).join(",")}`);
  }
  const wordOwn = [], marks = [...svg.querySelectorAll("path.kf-wire,path.kf-arrow,text.kf-word")], groups = new Map(); let own = -1, pi = -1, ti = -1;
  const allTexts = [...svg.querySelectorAll("text")], ownerOf = [];
  for (const el of marks) { if (el.tagName.toLowerCase() === "path") { pi++; if (el.classList.contains("kf-wire")) own = pi; ownerOf[pi] = own; } else { ti = allTexts.indexOf(el); if (!groups.has(own)) groups.set(own, []); groups.get(own).push(texts[ti]); } }
  if (/^(flowchart|state)$/.test(svg.getAttribute("data-kind") || "")) for (const [o, words] of groups) {
    const dist = p => Math.min(...words.map(t => Math.min(...p.pts.map(([x, y]) => ptRect(x, y, t))))), mine = Math.min(...paths.filter(p => ownerOf[p.i] === o).map(dist)), rest = Math.min(Infinity, ...paths.filter(p => ownerOf[p.i] !== o).map(dist));
    if (!(mine < rest)) wordOwn.push(`${words.map(t => t.text).join(" ")}: own ${mine.toFixed(1)} other ${rest.toFixed(1)}`);
    const poly = paths[o] ? parseSubpaths(paths[o].d)[0] : [], legs = poly.slice(1).map((b, k) => [poly[k], b]).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]));
    if (legs.length > 1 && poly.at(-1)[1] < poly[0][1] - 1) {
      const [a, b] = legs[0], far = Math.min(...words.map(t => Math.min(...Array.from({ length: 101 }, (_, k) => ptRect(a[0] + (b[0] - a[0]) * k / 100, a[1] + (b[1] - a[1]) * k / 100, t)))));
      if (far > 20) wordOwn.push(`${words.map(t => t.text).join(" ")}: ${far.toFixed(1)} from the long leg of its back line`);
    }
  }
  // Flowchart, State: does a student see which word belongs to which line? Units of the drawing.
  // (i) rows of two different lines in one text row need 32 between them (1.5 text boxes), unless a line runs between them over the whole shared row
  // (ii) each row is nearer to its own wire than to any other wire, by 0.2 or more: less is a tie (heads do not count)  (iii) a label is no farther than 24 from its own line
  const stats = { own: [], gap: [] };
  if (/^(flowchart|state)$/.test(svg.getAttribute("data-kind") || "")) {
    const wires = paths.filter(p => p.cls === "line"), far = (t, p) => Math.min(...p.pts.map(([x, y]) => ptRect(x, y, t))), all = [...groups];
    for (const [o, words] of all) {
      const mine = Math.min(...paths.filter(p => ownerOf[p.i] === o).flatMap(p => words.map(t => far(t, p)))); stats.own.push(+mine.toFixed(1));
      if (mine > 24) wordOwn.push(`(iii) ${words.map(t => t.text).join(" ")}: ${mine.toFixed(1)} from its own line`);
      for (const t of words) {
        const own = far(t, paths[o]), rest = Math.min(Infinity, ...wires.filter(p => p.i !== o).map(p => far(t, p)));
        if (!(own < rest - 0.2)) wordOwn.push(`(ii) ${t.text}: own ${own.toFixed(1)} other ${rest.toFixed(1)}`);
      }
    }
    all.forEach(([, A], i) => all.slice(i + 1).forEach(([, B]) => { for (const a of A) for (const b of B) {
      const top = Math.max(a.y, b.y), bottom = Math.min(a.y + a.h, b.y + b.h); if (bottom - top <= 1) continue;
      const [l, r] = a.x <= b.x ? [a, b] : [b, a], from = l.x + l.w, gap = r.x - from;
      const between = gap > 0 && wires.some(p => { for (let y = top; y <= bottom; y += 1) if (!p.pts.some(([px, py]) => Math.abs(py - y) <= 0.75 && px > from && px < r.x)) return false; return true; });
      if (between) continue;
      stats.gap.push(+gap.toFixed(1));
      if (gap < 32) wordOwn.push(`(i) ${l.text} | ${r.text}: one row, ${gap.toFixed(1)} apart`);
    } }));
  }
  return { wordClose, shortLegs, wordOwn, minWordDist: +minWordDist.toFixed(2), stats };
}
// Rules of the look that hold for EVERY drawing of the 4 kinds, with or without a reference. Returns one line per fault, [] = clean.
// corner 14 on each box, no pill; halo on each word on a pattern and on no other; names 1.4 times brighter than helper words; code words in
// Geist Mono; no box over a box, no word outside its box or the figure; Mindmap: no line through a box or a word, no word cut with "-".
export function measureRules() {
  const svg = document.querySelector(".vw-fig svg"); if (!svg) return ["no drawing"];
  const out = [], cs = el => getComputedStyle(el), kind = svg.getAttribute("data-kind"), vb = svg.viewBox.baseVal, box = el => { const b = el.getBBox(); return { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height }; };
  const hit = (a, b, m = .5) => a.x < b.r - m && b.x < a.r - m && a.y < b.b - m && b.y < a.b - m;
  const isLine = el => el.classList.contains("kf-wire") || el.classList.contains("kf-arrow"), boxes = [...svg.querySelectorAll("rect,path")].filter(el => !el.closest("defs") && !isLine(el)).map(el => ({ el, ...box(el), fill: el.getAttribute("fill") || "" }));
  const words = [...svg.querySelectorAll("text")].map(el => { const p = box(el); return { el, t: el.textContent, ...p, home: boxes.find(b => el.classList.contains("kf-name") && (p.x + p.r) / 2 > b.x && (p.x + p.r) / 2 < b.r && (p.y + p.b) / 2 > b.y && (p.y + p.b) / 2 < b.b) }; });
  const lum = f => { const v = f.match(/[\d.]+/g).slice(0, 3).map(n => { const c = +n / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] + .05; };
  boxes.forEach((b, i) => {
    if (b.el.tagName.toLowerCase() === "rect" && b.el.getAttribute("rx") !== "14") out.push(`corner ${b.el.getAttribute("rx")}`);
    for (const c of boxes.slice(i + 1)) if (hit(b, c)) out.push("box over box");
    if (b.x < -.5 || b.y < -.5 || b.r > vb.width + .5 || b.b > vb.height + .5) out.push("box outside the figure");
  });
  for (const w of words) {
    const s = cs(w.el), pat = w.home && /^url\(/.test(w.home.fill), code = /\w\(.*\)|\(\)|\[\]|\{\}/.test(w.t);
    if (pat) { const ground = cs(svg.querySelector("defs pattern rect")).fill; if (s.stroke !== ground || parseFloat(s.strokeWidth) !== 3 || !s.paintOrder.startsWith("stroke") || s.strokeLinejoin !== "round") out.push(`no halo: ${w.t}`); } else if (s.stroke !== "none") out.push(`outline: ${w.t}`);
    if (code !== s.fontFamily.includes("Geist Mono")) out.push(`font of ${w.t}: ${s.fontFamily}`);
    if (w.x < -.5 || w.r > vb.width + .5 || w.y < -.5 || w.b > vb.height + .5) out.push(`word outside the figure: ${w.t}`);
    if (w.home && w.home.el.tagName.toLowerCase() === "rect" && (w.x < w.home.x + 2 || w.r > w.home.r - 2)) out.push(`word wider than its box: ${w.t}`);
    if (kind === "mindmap" && /-$/.test(w.t)) out.push(`cut word: ${w.t}`);
  }
  words.forEach((a, i) => words.slice(i + 1).forEach(b => { if (hit(a, b, a.el.nextElementSibling === b.el && a.el.getAttribute("x") === b.el.getAttribute("x") ? 1.5 : .5)) out.push(`word over word: ${a.t} | ${b.t}`); }));   // two lines of one name: 22 apart in the mock, the font box is 23 high
  const quiet = words.filter(w => w.el.classList.contains("kf-word") && w.el.getAttribute("fill") === "var(--fig2-d)"), names = words.filter(w => w.el.classList.contains("kf-name") && w.el.getAttribute("fill") !== "var(--fig2-ink)");
  for (const q of quiet) for (const n of names) if (lum(cs(n.el).fill) / lum(cs(q.el).fill) < 1.4) out.push(`same brightness: ${n.t} | ${q.t}`);
  if (kind === "mindmap") for (const l of svg.querySelectorAll(".kf-wire")) {
    const L = l.getTotalLength(), found = new Set(), end = l.getPointAtLength(L), on2 = b => end.x > b.x + 2 && end.x < b.r && Math.abs(end.y - (b.y + b.b) / 2) < 1;   // a leaf line ends under the box of its own leaf
    for (let q = 0; q <= L; q += 1.5) {
      const p = l.getPointAtLength(q), on = (r, m) => p.x > r.x + m && p.x < r.r - m && p.y > r.y + m && p.y < r.b - m;
      for (const w of words) if (on(w, -1)) found.add(`line through ${w.t}`);
      if (q > 3 && q < L - 3) for (const b of boxes) if (on(b, 1) && !on2(b)) found.add("line through a box");
    }
    out.push(...found);
  }
  return out;
}
// place of every box and word, to prove that nothing moves when a part is picked
export const measurePlaces = () => { const svg = document.querySelector(".vw-fig svg"); return { view: svg.getAttribute("viewBox"), words: [...svg.querySelectorAll("text")].map(t => [t.textContent, t.getAttribute("x"), t.getAttribute("y")].join("|")), lines: [...svg.querySelectorAll(".kf-wire")].map(l => l.getAttribute("d")) }; };
// planted faults for measureRules: each changes the finished drawing and must be found
export const plantFault = name => {
  const svg = document.querySelector(".vw-fig svg"), rects = [...svg.querySelectorAll("rect")].filter(r => !r.closest("defs"));
  if (name === "pill") rects[0].setAttribute("rx", +rects[0].getAttribute("height") / 2);
  if (name === "halo") svg.querySelector('text[paint-order]').removeAttribute("stroke");
  if (name === "bright") svg.querySelectorAll(".kf-name").forEach(t => t.setAttribute("fill", "var(--fig2-d)"));
  if (name === "moved") { const r = rects.at(-1); r.setAttribute("x", +r.getAttribute("x") - 60); r.setAttribute("y", +r.getAttribute("y") - 30); }
};
// REPAIR RULES (brief point 4b), one line per fault, [] = clean. names = every name, message and label of the source.
// a: a row ends or starts inside a source word. b: two parallel runs nearer than 12, or more crossings than the best order of the side lines has
// (every side and order is tried here, on its own), or a crossing within 12 of a head or a word. c: a line starts inside the arrow head of another line.
export function measureRepair(names) {
  const svg = document.querySelector(".vw-fig svg"); if (!svg) return ["no drawing"];
  const out = [], split = s => String(s).trim().split(/\s+/).filter(Boolean), sorted = a => a.flatMap(split).sort();
  const want = sorted(names), got = sorted([...svg.querySelectorAll("text")].map(t => t.textContent)), left = want.slice(), extra = got.filter(w => { const i = left.indexOf(w); if (i < 0) return true; left.splice(i, 1); return false; });
  for (const w of extra) out.push(`a cut: ${w}`); if (!extra.length) for (const w of left) out.push(`a missing: ${w}`);
  const poly = d => { const n = d.match(/[MLQ]|-?\d*\.?\d+/g) || [], P = []; let c = "", i = 0; while (i < n.length) { if (/[MLQ]/.test(n[i])) c = n[i++]; if (c === "Q") { P.push([+n[i], +n[i + 1]]); i += 4; } else { P.push([+n[i], +n[i + 1]]); i += 2; } } return tidy(P); };
  const eq = (a, b) => Math.abs(a - b) < .03, same = (p, q) => eq(p[0], q[0]) && eq(p[1], q[1]);
  function tidy(P) { const o = []; for (const p of P) { if (o.length && same(o.at(-1), p)) continue; if (o.length > 1 && ((eq(o.at(-1)[0], p[0]) && eq(o.at(-2)[0], p[0])) || (eq(o.at(-1)[1], p[1]) && eq(o.at(-2)[1], p[1])))) o.pop(); o.push(p); } return o; }
  const marks = [...svg.querySelectorAll(".kf-wire,.kf-arrow")].filter(el => el.getAttribute("stroke-dasharray") !== "0 8"), lines = [];
  for (const el of marks) if (el.classList.contains("kf-wire")) lines.push({ P: poly(el.getAttribute("d")), arrow: false }); else lines.at(-1).arrow = true;
  const segs = P => P.slice(1).map((b, k) => [P[k], b]), vert = s => eq(s[0][0], s[1][0]), lo = Math.min, hi = Math.max;
  // the bit two lines of one box share exactly at their start is no fault: both are looked at from the point where they part
  const part = (A, B) => { if (!same(A[0], B[0])) return [A, B]; let a = A.slice(), b = B.slice(); for (;;) { if (a.length < 2 || b.length < 2) return [a, b]; const u = [a[1][0] - a[0][0], a[1][1] - a[0][1]], v = [b[1][0] - b[0][0], b[1][1] - b[0][1]], lu = Math.hypot(...u), lv = Math.hypot(...v); if ((u[0] * v[0] + u[1] * v[1]) / (lu * lv) < .999) return [a, b]; if (eq(lu, lv)) { a = a.slice(1); b = b.slice(1); } else if (lu < lv) { b = [a[1], ...b.slice(1)]; a = a.slice(1); } else { a = [b[1], ...a.slice(1)]; b = b.slice(1); } } };
  const crosses = (A, B) => { const [a, b] = part(A, B), r = []; for (const s of segs(a)) for (const t of segs(b)) { if (vert(s) === vert(t)) continue; const [v, h] = vert(s) ? [s, t] : [t, s], x = v[0][0], y = h[0][1]; if (x > lo(h[0][0], h[1][0]) - .5 && x < hi(h[0][0], h[1][0]) + .5 && y > lo(v[0][1], v[1][1]) - .5 && y < hi(v[0][1], v[1][1]) + .5 && !(same(a[0], b[0]) && same([x, y], a[0]))) r.push([x, y]); } return r; };
  const all = L => { const r = []; L.forEach((a, i) => L.slice(i + 1).forEach(b => r.push(...crosses(a, b)))); return r; };
  lines.forEach((l, i) => lines.slice(i + 1).forEach((m, k) => { const [a, b] = part(l.P, m.P); for (const s of segs(a)) for (const t of segs(b)) if (vert(s) === vert(t)) { const o = vert(s) ? 0 : 1, d = Math.abs(s[0][o] - t[0][o]), run = lo(hi(s[0][1 - o], s[1][1 - o]), hi(t[0][1 - o], t[1][1 - o])) - hi(lo(s[0][1 - o], s[1][1 - o]), lo(t[0][1 - o], t[1][1 - o])); if (d < 12 - .02 && run > 1) out.push(`b near: line ${i} and ${i + 1 + k}, ${d.toFixed(1)} apart for ${run.toFixed(0)}`); } }));
  lines.forEach((l, i) => lines.forEach((m, k) => { if (i === k || !m.arrow) return; const T = m.P.at(-1), p = m.P.at(-2), L = Math.hypot(T[0] - p[0], T[1] - p[1]), u = [(T[0] - p[0]) / L, (T[1] - p[1]) / L], d = [T[0] - l.P[0][0], T[1] - l.P[0][1]], along = d[0] * u[0] + d[1] * u[1], off = Math.abs(d[0] * u[1] - d[1] * u[0]); if (along > -1 && along < 9.5 && off < 7) out.push(`c start of line ${i} in the head of ${k}`); }));
  const X = all(lines.map(l => l.P)); if (!X.length || svg.getAttribute("data-kind") === "sequence") return out;
  const boxes = [...svg.querySelectorAll("rect,path,circle")].filter(el => !el.closest("defs") && !el.classList.contains("kf-wire") && !el.classList.contains("kf-arrow")).map(el => { const b = el.getBBox(); return { x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height, cy: b.y + b.height / 2 }; });
  const home = p => boxes.map(b => [Math.hypot(hi(b.x - p[0], 0, p[0] - b.r), hi(b.y - p[1], 0, p[1] - b.b)), b]).sort((a, b) => a[0] - b[0])[0][1];
  const isSide = P => { const n = P.length; return n > 3 && !vert([P[n - 2], P[n - 1]]) && vert([P[n - 3], P[n - 2]]) && !vert([P[n - 4], P[n - 3]]) && (P[n - 1][0] - P[n - 2][0]) * (P[n - 3][0] - P[n - 4][0]) < 0; };
  const side = lines.filter(l => isSide(l.P)).map(l => ({ P: l.P, stem: l.P.length > 4 || !eq(l.P[0][1], home(l.P[0]).cy) && l.P[0][1] > home(l.P[0]).b, A: home(l.P[0]), B: home(l.P.at(-1)) })), rest = lines.filter(l => !isSide(l.P)).map(l => l.P), maxR = hi(...boxes.map(b => b.r)), minL = lo(...boxes.map(b => b.x));
  let best = side.length > 6 ? 0 : X.length;
  const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
  if (side.length && side.length <= 6) for (const order of perms(side)) for (let bits = 0; bits < 1 << side.length && best; bits++) {
    const ends = [], L = order.map((s, k) => { const right = !(bits >> k & 1), x = right ? maxR + 38 + 14 * k : minL - 38 - 14 * k, at = (b, y) => [right ? b.r + 6 : b.x - 6, y], P = s.stem ? [...s.P.slice(0, -3), [x, s.P.at(-4)[1]], [x, s.B.cy], at(s.B, s.B.cy)] : [at(s.A, s.A.cy), [x, s.A.cy], [x, s.B.cy], at(s.B, s.B.cy)]; const up = s.B.cy < s.A.cy; if (!s.stem) ends.push({ b: s.A, right, up, k, P, i: [0, 1] }); ends.push({ b: s.B, right, up: !up, k, P, i: [P.length - 2, P.length - 1] }); return P; });
    for (const e of ends) { const g = ends.filter(o => o.b === e.b && o.right === e.right).sort((p, q) => q.up - p.up || (p.up ? p.k - q.k : q.k - p.k)), y = e.b.cy + (g.indexOf(e) - (g.length - 1) / 2) * 14; for (const i of e.i) e.P[i] = [e.P[i][0], y]; }
    const hit = L.some(P => segs(P).some(([a, b]) => boxes.some(q => hi(a[0], b[0]) > q.x + 1 && lo(a[0], b[0]) < q.r - 1 && hi(a[1], b[1]) > q.y + 1 && lo(a[1], b[1]) < q.b - 1)));
    if (!hit) best = lo(best, all([...L, ...rest]).length);
  }
  if (X.length > best) out.push(`b cross: ${X.length} crossings, ${best} are possible`);
  const words = [...svg.querySelectorAll("text")].map(t => t.getBBox());
  for (const [x, y] of X) { if (lines.some(l => l.arrow && Math.hypot(l.P.at(-1)[0] - x, l.P.at(-1)[1] - y) < 12)) out.push("b cross: near an arrow head"); if (words.some(w => Math.hypot(hi(w.x - x, 0, x - w.x - w.width), hi(w.y - y, 0, y - w.y - w.height)) < 12)) out.push("b cross: near a word"); }
  return out;
}
// planted faults for measureRepair: "cut" splits a word in two rows, "near" puts a second line 5 beside the first, "start" starts a line in the head of the first
export const plantRepair = name => {
  const svg = document.querySelector(".vw-fig svg"), put = (el, at) => { at.after(el); return el; };
  if (name === "cut") { const t = [...svg.querySelectorAll("text")].find(x => x.textContent.length > 4), b = put(t.cloneNode(true), t); b.textContent = t.textContent.slice(3); t.textContent = t.textContent.slice(0, 3); return; }
  const w = svg.querySelector('.kf-wire:not([stroke-dasharray="0 8"])'), a = w.nextElementSibling, n = w.getAttribute("d").match(/-?\d*\.?\d+/g).map(Number), end = n.slice(-2), v = Math.abs(n[0] - n[2]) < .1, c = put(w.cloneNode(true), a);
  if (name === "near") c.setAttribute("d", v ? `M${n[0] + 5},${n[1]}L${n[0] + 5},${n[3]}` : `M${n[0]},${n[1] + 5}L${n[2]},${n[1] + 5}`);
  if (name === "start") c.setAttribute("d", v ? `M${end}L${end[0] + 40},${end[1]}` : `M${end}L${end[0]},${end[1] + 40}`);
};
// runs in the page: number of wrong pixels between two png pictures (base64). Wrong = more than 3 apart, at an edge more than 40. kind-pixel and kind-draw
export async function pixelDiff({ a, b, onepx }) {
  const L = async s => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); return i; };
  const x = await L(a), y = await L(b), W = Math.max(x.width, y.width), H = Math.max(x.height, y.height);
  const G = i => { const c = new OffscreenCanvas(W, H).getContext("2d"); c.fillStyle = "rgb(255, 0, 255)"; c.fillRect(0, 0, W, H); c.drawImage(i, 0, 0); return c.getImageData(0, 0, W, H).data; };
  const P = G(x), Q = G(y); let n = 0; if (onepx) { const at = (Math.floor(H / 2) * W + 2) * 4; Q[at] = P[at] > 127 ? 0 : 255; }
  const edge = (S, X, Y, c) => { let lo = 255, hi = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = X + i, v = Y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const z = S[(v * W + u) * 4 + c]; if (z < lo) lo = z; if (z > hi) hi = z; } return hi - lo > 40; };
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) for (let c = 0; c < 3; c++) { const d = Math.abs(P[(Y * W + X) * 4 + c] - Q[(Y * W + X) * 4 + c]); if (d > 3 && (d > 40 || !edge(P, X, Y, c))) { n++; break; } }
  return n;
}
