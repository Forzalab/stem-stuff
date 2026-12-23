// Real-geometry check for general Flowchart/State/Sequence drawings: every word box stays >=4 from
// every line/arrow head, and every wire leg is either straight or >=20 (no 0.5..20 jog).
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
  return { wordClose, shortLegs, minWordDist: +minWordDist.toFixed(2) };
}
