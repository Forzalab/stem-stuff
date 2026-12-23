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
  return { wordClose, shortLegs, wordOwn, minWordDist: +minWordDist.toFixed(2) };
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
