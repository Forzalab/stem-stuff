// ===== CODEMAP HEADER (comment only, no logic). Map of all files: CODEMAP.md at the repo root. =====
// FILE: graph.js
// WHAT: Renders a problem 'graph' block (SCHEMA.md) to SVG: cartesian, scene (forces, inclines), circuit, network.
//       Browser global: Graph.render(el, block). One IIFE; needs math.js and KaTeX.
// START HERE: a mark looks wrong -> §marks; physics scene -> §scene-model; plot axes -> §cartesian; circuit or network -> §circuit, §network; label placement -> §layout.
// FIND A SECTION: grep -n "== §<name> ==" graph.js   (names below; line numbers are never kept)
// SECTIONS (in file order):
//   §json-prep     JSON to drawable, expressions
//   §marks         marks shared by scene and cartesian
//   §scene-model   scene pre-pass: inclines, forces
//   §layout        draw, measure labels, place, grow padding
//   §axis-cross    axis crosses
//   §figcheck      figcheck on the final model
//   §degrade       degrade + telemetry
//   §cartesian     cartesian plots
//   §circuit       kind: circuit
//   §network       kind: network
//   §entry         prep + render + export
// RELATED:
//   figcheck.js      figure invariants checked after render
//   formula-figs.js  small formula-sheet figures
//   SCHEMA.md        the graph block format
//   livefig.py       server side of live figures
// ===== END CODEMAP HEADER =====
/* graph.js: renders a problem "graph" block (SCHEMA.md) into an element.
   Ported from archive/design/specimen.html; every number comes from docs/design/DESIGN-LANGUAGE.md.
   Needs math.js (expressions) and KaTeX (labels) as globals; draws plain-text labels if KaTeX is missing.

   Graph.render(el, block)   draws (again) at el's current width
*/
(function (root) {
  "use strict";
  const SW = { grid: 1, axis: 1.5, con: 1.5, rope: 1.5, out: 2, curve: 2.5, vec: 2.5, force: 3 };
  const DASH = { asym: "6 4", guide: "2 4", ghost: "8 5", traj: "0 7" };
  const HATCH = { len: 10, gap: 8, inset: 4 };
  const OFF = 6, PAD = 16, FILL = 0.22;
  const deg = Math.PI / 180;
  const AUTO = (root.FigCheck && root.FigCheck.AUTO_HUES) || ["sky", "amber", "orange", "violet", "pink", "cyan"];   // W163 palette hues: --fig-<hue>-<layer>
  const FIGHUE = [...AUTO, "ok", "bad", "mark"];   // hues with real --fig-<hue>-1..3 steps (ok / bad / mark have no bare --ok token)
  const col = (c, n = 1) => (FIGHUE.includes(c) ? `var(--fig-${c}-${n})` : `var(--${c || "ink"})`);
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

  function tex(s) {
    if (typeof katex === "undefined") return esc(String(s).replace(/\$/g, ""));
    return String(s).split("$").map((t, i) => i % 2 ? katex.renderToString(((root.FigCheck && root.FigCheck.qmark) || (x => x))(t), { throwOnError: false }) : esc(t)).join("");
  }

// == §json-prep ==
  /* ---- JSON -> drawable: numbers may be math.js strings, expressions become functions ---- */
  const STR = new Set(["mark", "label", "text", "color", "anchor", "shape", "side", "alt", "kind", "type", "unit", "var", "sty"]);
  const EXPR = { fn: { y: "x" }, param: { x: "t", y: "t" }, shade: { f: 1, g: 1 }, tangent: { of: "x" }, path: { x: "t", y: "t", fn: "x" } };
  const evalNum = v => { const r = math.evaluate(String(v)); return typeof r === "number" ? r : math.number(r); };
  function numify(v, key) {
    if (Array.isArray(v)) return v.map(x => numify(x, key));
    if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = numify(v[k], k); return o; }
    if (typeof v === "string" && !STR.has(key)) return evalNum(v);
    return v;
  }
  function fnOf(expr, name) {
    const c = math.compile(String(expr));
    return x => { try { const r = c.evaluate({ [name]: x }); return typeof r === "number" ? r : NaN; } catch { return NaN; } };
  }
  function prepMark(m, kind) {
    const ex = EXPR[m.mark] || {}, out = {};
    for (const k in m) {
      if (k in ex && !(m.mark === "path" && k !== "fn" && !m.t)) {
        const v = m.mark === "shade" ? (m.var || "x") : ex[k];
        out[k] = fnOf(m[k], v);
      } else out[k] = m.mark === "axes" && (k === "x" || k === "y") ? m[k] : numify(m[k], k);   // the axes mark's x / y are its labels
    }
    if (m.mark === "shade" && !out.g) out.g = () => 0;
    return out;
  }

  const n2 = v => +(+v).toFixed(2);
  const P = a => a.map(p => n2(p[0]) + "," + n2(p[1])).join(" ");
  const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const fin = p => Number.isFinite(p[0]) && Number.isFinite(p[1]);
  /* stroke recorder (U3, I-LBL-1): while a figure is built, every drawn stroke is kept as screen-px segments tagged with the mark
     that drew it, so mount() can place labels off them (figcheck.js place()). Grid lines are not obstacles. */
  let REC = null, CUR = -1, LAY = 1, TIER = 1;   // LAY: the emphasis layer (1 main, 2 given, 3 context) of the mark being drawn; its labels take it too. TIER: FIG-DRAW-IN's construction tier, written as data-tier (NOT the layer)
  function rec(pts, closed, dash) {
    if (!REC) return;
    const q = pts.filter(fin), d = dash ? { dash: true } : {};
    for (let i = 0; i + 1 < q.length; i++) REC.push({ id: CUR, pts: [q[i], q[i + 1]], ...d });
    if (closed && q.length > 2) REC.push({ id: CUR, pts: [q[q.length - 1], q[0]], ...d });
  }
  const ring = (c, r, a0 = 0, a1 = 360, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * deg; return [c[0] + r * Math.cos(a), c[1] - r * Math.sin(a)]; });
  /* FIG-DRAW-IN tier of a mark: 0 frame/axes, 1 main shape/curve, 2 detail (arc, guide, point). Text marks are labels. */
  const tierOf = m => (m === "axes" ? 0 : m === "right" || m === "angle" || m === "dim" || m === "point" ? 2 : 1);
  function line(pts, st, w, dash) {
    if (st !== "var(--grid)") rec(pts, false, dash);
    return `<polyline points="${P(pts)}" fill="none" data-tier="${st === "var(--grid)" ? 0 : TIER}" style="stroke:${st}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  }
  /* split a sampled curve at non-finite points and big jumps (asymptotes) */
  function curve(pts, st, w, dash, H) {
    let s = "", run = [];
    const flush = () => { if (run.length > 1) s += line(run, st, w, dash); run = []; };
    for (const p of pts) {
      if (!fin(p) || Math.abs(p[1]) > 20 * H) { flush(); continue; }
      if (run.length && Math.abs(p[1] - run[run.length - 1][1]) > 2 * H) flush();
      run.push(p);
    }
    flush();
    return s;
  }
  function arrow(a, b, w, st, head = "fill", dash) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uy] = norm(b[0] - a[0], b[1] - a[1]), nx = -uy, ny = ux;
    let L = Math.max(8, 4 * w); if (len < 1.6 * L) L = len / 1.6;
    const W = 0.75 * L;
    const wedge = t => { const bx = t[0] - L * ux, by = t[1] - L * uy;
      rec([t, [bx + W / 2 * nx, by + W / 2 * ny], [bx - W / 2 * nx, by - W / 2 * ny]], true);
      return `<polygon data-tier="${TIER}" points="${P([t, [bx + W / 2 * nx, by + W / 2 * ny], [bx - W / 2 * nx, by - W / 2 * ny]])}" style="fill:${st};stroke:${st}" stroke-width="1"/>`; };
    const cut = head === "fill" ? 0.6 * L : head === "double" ? 1.35 * L : head === "open" ? 0.3 * w : 0;
    let s = line([a, [b[0] - cut * ux, b[1] - cut * uy]], st, w, dash);
    if (head === "fill") s += wedge(b);
    if (head === "double") s += wedge(b) + wedge([b[0] - 0.75 * L * ux, b[1] - 0.75 * L * uy]);
    if (head === "open") { const bx = b[0] - L * ux, by = b[1] - L * uy;
      s += line([[bx + W / 2 * nx, by + W / 2 * ny], b, [bx - W / 2 * nx, by - W / 2 * ny]], st, w); }
    return s;
  }
  function dirAnchor(dx, dy) {
    const a = (Math.atan2(-dy, dx) / deg + 360 + 22.5) % 360;
    return ["e", "ne", "n", "nw", "w", "sw", "s", "se"][Math.floor(a / 45)];
  }
  /* emphasis layers (W157): `layer` 1 (default) draws as always; 2 / 3 wrap the mark in <g class="ly2|ly3">, which re-points the ink tokens
     to their contrast-checked blends (app.css --*-mix2 / --*-mix3). Never opacity. Anything but 2 or 3 is layer 1. */
  const layerOf = m => (m && (m.layer === 2 || m.layer === 3) ? m.layer : 1);
  const lyr = (n, svg) => (n > 1 && svg ? `<g class="ly${n}">${svg}</g>` : svg);
  const labelColor = (c, n = 1) => FIGHUE.includes(c) ? col(c, n) : ["c1", "c2", "c3"].includes(c) ? col(c) : col("ink");
  /* Force arrows (W163, supersedes "every force arrow is c1"): a force / vector with no colour of its own gets its own palette hue, keyed by its
     label (or id / name), so each force reads as its own colour. An explicit palette hue, ok, bad, mark, ink or muted wins; c1 / c2 / c3 on a force
     were always ignored (the old locked rule), so they now mean "no opinion" and join the auto-hues. Velocity (\vec v) and acceleration (\vec a)
     keep their c2 open / c3 double heads when they name that colour. data-kind stays "force" (filled head) unless the arrow is a c2 / c3 kinematic. */
  const KIN = /^\$?\\vec\s*\{?\s*[va](?![a-zA-Z])/;
  const LEGACY = ["c1", "c2", "c3"];
  const forceKey = m => String(m.id ?? m.name ?? (typeof m.label === "string" && m.label.trim() ? sym(m.label) : `@${m.at}>${m.angle}:${m.len}`));
  const wantsAuto = m => !(m.color && !LEGACY.includes(m.color));
  function vecStyle(m, hues) {
    const kin = typeof m.label === "string" && KIN.test(m.label.trim());
    const c = kin ? (m.color || "c1") : "c1";
    const hue = !wantsAuto(m) ? m.color : c === "c1" && hues && hues.get(forceKey(m));
    if (c === "c2") return { c, hue: null, w: SW.vec, head: "open" };
    if (c === "c3") return { c, hue: null, w: SW.vec, head: "double" };
    return { c, hue: hue || null, w: m.dash ? SW.out : SW.force, head: "fill" };
  }
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
  function forceTip(m) { const a = (m.angle + (m.frame || 0)) * deg; return add(m.at, [m.len * Math.cos(a), m.len * Math.sin(a)]); }
  function inclinePts(m) {
    const sx = m.flip ? -1 : 1, B = add(m.at, [sx * m.base, 0]);
    return [m.at, B, add(B, [0, m.base * Math.tan(m.angle * deg)])];
  }
  function sample(m, n = 160) {
    if (m.pts) return m.pts;
    const out = [];
    if (typeof m.fn === "function") { const [a, b] = m.domain; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; out.push([x, m.fn(x)]); } return out; }
    const [t0, t1] = m.t;
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; out.push([m.x(t), m.y(t)]); }
    return out.filter(fin);
  }
  function pointSvg(x, y, m) {
    return m.open
      ? `<circle data-tier="${TIER}" cx="${n2(x)}" cy="${n2(y)}" r="4.5" style="fill:var(--body);stroke:${col(m.color)}" stroke-width="${SW.out}"/>`
      : `<circle data-tier="${TIER}" cx="${n2(x)}" cy="${n2(y)}" r="4.5" style="fill:${col(m.color)}"/>`;
  }
  function arcPath(c, r, a0, a1, st, w, dash = "") {
    const p = a => [c[0] + r * Math.cos(a * deg), c[1] - r * Math.sin(a * deg)];
    rec(ring(c, r, a0, Math.abs(a1 - a0) >= 359.99 ? a0 + 360 : a1, Math.max(4, Math.ceil(Math.abs(a1 - a0) / 15))));
    if (Math.abs(a1 - a0) >= 359.99) return `<circle data-tier="${TIER}" cx="${n2(c[0])}" cy="${n2(c[1])}" r="${n2(r)}" fill="none" style="stroke:${st}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
    const [s, e] = [p(a0), p(a1)], big = Math.abs(a1 - a0) > 180 ? 1 : 0, sweep = a1 > a0 ? 0 : 1;
    return `<path data-tier="${TIER}" d="M${n2(s[0])} ${n2(s[1])}A${n2(r)} ${n2(r)} 0 ${big} ${sweep} ${n2(e[0])} ${n2(e[1])}" fill="none" style="stroke:${st}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  }
  function hatch(a, b, side) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), [ux, uy] = norm(b[0] - a[0], b[1] - a[1]);
    const sg = side === "left" ? -1 : 1, nx = -uy * sg, ny = ux * sg;
    const hx = (nx - ux) * Math.SQRT1_2, hy = (ny - uy) * Math.SQRT1_2;
    let s = "";
    for (let t = HATCH.inset + HATCH.len * Math.SQRT1_2; t <= L - HATCH.inset + 0.01; t += HATCH.gap) {
      const q = [a[0] + t * ux, a[1] + t * uy];
      rec([q, [q[0] + HATCH.len * hx, q[1] + HATCH.len * hy]]);
      s += `<line x1="${n2(q[0])}" y1="${n2(q[1])}" x2="${n2(q[0] + HATCH.len * hx)}" y2="${n2(q[1] + HATCH.len * hy)}" style="stroke:var(--muted)" stroke-width="${SW.con}"/>`;
    }
    return s;
  }

// == §marks ==
  /* ---- marks shared by scene and cartesian: pts(m) in world units, draw(m, k) -> svg ---- */
  const LAYER = { surface: 0, incline: 1, poly: 2, seg: 2, arc: 2, circle: 2, right: 2, angle: 2, dim: 2, path: 3, rope: 4, spring: 4, pulley: 5, body: 6, pivot: 7, point: 8, axes: 8, force: 9, arrow: 9, text: 10 };
  const S = {
    surface: { pts: m => [m.from, m.to], draw: (m, k) => { const a = k.X(m.from), b = k.X(m.to); return line([a, b], col(m.color), SW.out) + hatch(a, b, m.side); } },
    incline: {
      pts: inclinePts,
      draw(m, k) {
        const v = inclinePts(m).map(k.X);
        rec(v, true);
        let s = `<polygon data-mark="incline" points="${P(v)}" style="fill:var(--body);stroke:${col(m.color)}" stroke-width="${SW.out}"/>`;
        s += hatch(v[0], v[1], m.flip ? "left" : "right");
        const r = 30, a0 = m.flip ? 180 - m.angle : 0, a1 = m.flip ? 180 : m.angle;
        s += arcPath(v[0], r, a0, a1, col("muted"), SW.con);
        const mid = (a0 + a1) / 2 * deg, d = [Math.cos(mid), -Math.sin(mid)];
        if (m.label) k.label(m.label, [v[0][0] + d[0] * (r + 2), v[0][1] + d[1] * (r + 2)], m.anchor || dirAnchor(d[0], d[1]), "ink");
        return s;
      }
    },
    body: {
      pts: m => { const h = m.h || 2 * (m.r || 0), w = m.w || 2 * (m.r || 0);
        return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => add(m.at, rot(p, (m.angle || 0) * deg))); },
      draw(m, k) {
        const [x, y] = k.X(m.at), st = col(m.color);
        /* outline only (DESIGN-LANGUAGE.md 6): the card's own fill (--body) so the body covers lines behind it */
        const fill = m.fill ? `fill:${col(m.color || "c1")};fill-opacity:${FILL}` : "fill:var(--body)";
        let s;
        if (m.shape === "box" || m.shape === "rod") {
          const w = m.w * k.s, h = Math.max(m.h * k.s, m.shape === "rod" ? 6 : 0), rx = m.shape === "rod" ? Math.min(h / 2, 3) : 2;
          const ca = Math.cos((m.angle || 0) * deg), sa = Math.sin((m.angle || 0) * deg);   // = the rect's translate + rotate(-angle)
          rec([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => [x + px * ca + py * sa, y - px * sa + py * ca]), true);
          s = `<rect data-mark="body" x="${n2(-w / 2)}" y="${n2(-h / 2)}" width="${n2(w)}" height="${n2(h)}" rx="${rx}" transform="translate(${n2(x)} ${n2(y)}) rotate(${-(m.angle || 0)})" style="${fill};stroke:${st}" stroke-width="${SW.out}"/>`;
        } else if (m.shape === "dot") {
          s = `<circle data-mark="body" cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(6, (m.r || 0) * k.s))}" style="fill:${st}"/>`;
        } else {
          const r = m.r * k.s;
          rec(ring([x, y], r));
          s = `<circle data-mark="body" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" style="${fill};stroke:${st}" stroke-width="${SW.out}"/>`;
          if (m.shape === "ring") s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(1, r - 5))}" style="fill:var(--body);stroke:${st}" stroke-width="${SW.out}"/>`;
          s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="2.5" style="fill:${st}"/>`;
        }
        if (m.label) k.label(m.label, [x, y], m.anchor || (m.shape === "dot" ? "ne" : "c"), m.color);
        return s;
      }
    },
    force: {
      pts: m => [m.at, forceTip(m)],
      draw(m, k) {
        const v = vecStyle(m, k.hues), a = k.X(m.at), b = k.X(forceTip(m)), n = layerOf(m), hue = v.hue || v.c;
        if (m.label) k.label(m.label, b, m.anchor || dirAnchor(b[0] - a[0], b[1] - a[1]), hue);
        return `<g data-mark="force" data-kind="${v.c === "c1" ? "force" : "kin"}"${v.hue ? ` data-hue="${v.hue}"` : ""}>${arrow(a, b, v.w, col(hue, n), v.head, m.dash ? DASH.ghost : "")}</g>`;
      }
    },
    arrow: {
      pts: m => [m.from, m.to],
      draw(m, k) {
        const q = k.cross && k.cross.get(m);
        const a = k.X(m.from), b = q ? q.tip : k.X(m.to), c = col(m.color || "ink");
        if (m.label) k.label(m.label, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m.anchor || "n", m.color);
        let s = arrow(a, b, SW.out, c, "fill", m.dash ? DASH.ghost : "");
        if (m.both) s += arrow(b, a, SW.out, c, "fill", m.dash ? DASH.ghost : "");
        return s;
      }
    },
    spring: {
      pts: m => [m.from, m.to],
      draw(m, k) {
        const a = k.X(m.from), b = k.X(m.to), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [ux, uy] = norm(b[0] - a[0], b[1] - a[1]), nx = -uy, ny = ux;
        const A = Math.min(10, Math.max(5, (m.width || 0.2) * k.s / 2)), lead = Math.min(16, Math.max(6, 0.12 * L));
        const n = 2 * (m.coils || 8), pts = [a, [a[0] + lead * ux, a[1] + lead * uy]];
        for (let i = 0; i < n; i++) { const t = lead + (L - 2 * lead) * (i + 0.5) / n, sg = i % 2 ? -1 : 1;
          pts.push([a[0] + t * ux + sg * A * nx, a[1] + t * uy + sg * A * ny]); }
        pts.push([b[0] - lead * ux, b[1] - lead * uy], b);
        if (m.label) { const side = (m.anchor === "se" || m.anchor === "s" || m.anchor === "sw") ? -1 : 1;
          k.label(m.label, [(a[0] + b[0]) / 2 - side * (A + 2) * nx, (a[1] + b[1]) / 2 - side * (A + 2) * ny], m.anchor || dirAnchor(-nx, -ny), m.color); }
        return line(pts, col(m.color), SW.out);
      }
    },
    pulley: {
      pts: m => [add(m.at, [-m.r, -m.r]), add(m.at, [m.r, m.r])].concat(m.mount ? [m.mount] : []),
      draw(m, k) {
        const [x, y] = k.X(m.at), r = m.r * k.s, st = col(m.color);
        let s = "";
        rec(ring([x, y], r));
        if (m.mount) { const q = k.X(m.mount), [ux, uy] = norm(q[0] - x, q[1] - y);
          s += `<polygon points="${P([[x, y], [q[0] - 7 * uy, q[1] + 7 * ux], [q[0] + 7 * uy, q[1] - 7 * ux]])}" style="fill:var(--body);stroke:${st}" stroke-width="${SW.out}"/>`; }
        s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" style="fill:var(--body);stroke:${st}" stroke-width="${SW.out}"/>`;
        s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(1, r - 4))}" fill="none" style="stroke:var(--muted)" stroke-width="${SW.con}"/>`;
        s += `<circle cx="${n2(x)}" cy="${n2(y)}" r="3.5" style="fill:${st}"/>`;
        if (m.label) k.label(m.label, [x + r, y - r], m.anchor || "ne", m.color);
        return s;
      }
    },
    rope: { pts: m => m.pts, draw: (m, k) => line(m.pts.map(k.X), col(m.color), SW.rope) },
    pivot: {
      pts: m => [m.at],
      draw(m, k) {
        const [x, y] = k.X(m.at); let d = [0, 1], h = 14;
        for (const o of k.marks.filter(o => o.mark === "surface")) {
          const a = k.X(o.from), b = k.X(o.to), [ux, uy] = norm(b[0] - a[0], b[1] - a[1]);
          const t = (x - a[0]) * ux + (y - a[1]) * uy, c = [a[0] + t * ux, a[1] + t * uy], dist = Math.hypot(c[0] - x, c[1] - y);
          if (dist > 0.5 && dist < 40) { d = norm(c[0] - x, c[1] - y); h = Math.max(10, dist); }
        }
        const bx = x + h * d[0], by = y + h * d[1], hw = Math.max(8, 0.6 * h);
        rec([[x, y], [bx - hw * d[1], by + hw * d[0]], [bx + hw * d[1], by - hw * d[0]]], true);
        return `<polygon points="${P([[x, y], [bx - hw * d[1], by + hw * d[0]], [bx + hw * d[1], by - hw * d[0]]])}" style="fill:var(--body);stroke:${col(m.color)}" stroke-width="${SW.out}"/>` +
          `<circle cx="${n2(x)}" cy="${n2(y)}" r="3.5" style="fill:var(--body);stroke:${col(m.color)}" stroke-width="${SW.out}"/>`;
      }
    },
    path: {
      pts: m => sample(m),
      draw(m, k) {
        const pts = sample(m).map(k.X), c = col(m.color || "muted");
        let s = line(pts, c, 3, DASH.traj);
        if (m.arrow && pts.length > 2) { const b = pts[pts.length - 1], a = pts[pts.length - 3]; const [ux, uy] = norm(b[0] - a[0], b[1] - a[1]); s += arrow([b[0] - 12 * ux, b[1] - 12 * uy], b, SW.vec, c); }
        if (m.label) { const i = Math.min(pts.length - 1, Math.floor(pts.length * (m.labelAt ?? 0.5))); k.label(m.label, pts[i], m.anchor || "n", m.color); }
        return s;
      }
    },
    seg: {
      pts: m => [m.from, m.to],
      draw(m, k) {
        const a = k.X(m.from), b = k.X(m.to);
        if (m.label) k.label(m.label, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m.anchor || "n", m.color);
        return line([a, b], col(m.color || (m.dash ? "muted" : "ink")), m.dash ? SW.con : SW.out, m.dash ? DASH.guide : "");
      }
    },
    arc: {
      pts: m => [add(m.at, [-m.r, -m.r]), add(m.at, [m.r, m.r])],
      draw(m, k) {
        const c = k.X(m.at), r = m.r * k.s, st = col(m.color || "muted");
        const mid = (m.from + m.to) / 2 * deg, d = [Math.cos(mid), -Math.sin(mid)];
        if (m.label) k.label(m.label, [c[0] + d[0] * (r + 2), c[1] + d[1] * (r + 2)], m.anchor || dirAnchor(d[0], d[1]), m.color);
        let s = arcPath(c, r, m.from, m.to, st, SW.con, m.dash ? DASH.guide : "");
        if (m.arrow) { const e = m.to * deg, sg = m.to >= m.from ? 1 : -1, tip = [c[0] + r * Math.cos(e), c[1] - r * Math.sin(e)], tg = [-Math.sin(e) * sg, -Math.cos(e) * sg];
          s += arrow([tip[0] - 10 * tg[0], tip[1] - 10 * tg[1]], tip, SW.con, st); }
        return s;
      }
    },
    poly: {
      pts: m => m.pts,
      draw(m, k) {
        const v = m.pts.map(k.X), c = col(m.color || "ink");
        if (m.label) { const cx = v.reduce((a, p) => a + p[0], 0) / v.length, cy = v.reduce((a, p) => a + p[1], 0) / v.length; k.label(m.label, [cx, cy], m.anchor || "c", m.color); }
        rec(v, true);
        return `<polygon points="${P(v)}" style="fill:${m.fill ? c : "none"};fill-opacity:${FILL};stroke:${c}" stroke-width="${SW.out}"${m.dash ? ` stroke-dasharray="${DASH.guide}"` : ""}/>`;
      }
    },
    point: {
      pts: m => [m.at],
      draw(m, k) { const [x, y] = k.X(m.at); if (m.label) k.label(m.label, [x, y], m.anchor || "ne", m.color); return pointSvg(x, y, m); }
    },
    axes: {
      pts: m => [m.at, add(m.at, rot([m.len || 1, 0], (m.angle || 0) * deg)), add(m.at, rot([0, m.len || 1], (m.angle || 0) * deg))],
      draw(m, k) {
        const a = (m.angle || 0) * deg, o = k.X(m.at), len = Math.max((m.len || 1) * k.s, k.axisMin || 0);   // todo 136: never shorter than axisMin px
        const ex = [o[0] + len * Math.cos(a), o[1] - len * Math.sin(a)], ey = [o[0] - len * Math.sin(a), o[1] - len * Math.cos(a)];
        if (m.x) k.label(m.x, ex, dirAnchor(ex[0] - o[0], ex[1] - o[1]), "muted");
        if (m.y) k.label(m.y, ey, dirAnchor(ey[0] - o[0], ey[1] - o[1]), "muted");
        return arrow(o, ex, SW.axis, col("muted")) + arrow(o, ey, SW.axis, col("muted"));
      }
    },
    text: { pts: m => [m.at], draw(m, k) { const q = k.cross && k.cross.get(m); if (q) k.label(m.text, q.at, q.anchor, m.color, "", false, q.dirs); else k.label(m.text, k.X(m.at), m.anchor || "c", m.color); return ""; } },
    /* geometry marks (H bridge, Oct 22): angles are taken on screen, so they stay true with or without equal: true */
    right: {
      pts: m => [m.at, m.from, m.to],
      draw(m, k) {
        const a = k.X(m.at), p = k.X(m.from), q = k.X(m.to), u = norm(p[0] - a[0], p[1] - a[1]), v = norm(q[0] - a[0], q[1] - a[1]);
        const z = m.size ? m.size * k.s : 12;
        if (m.label) k.label(m.label, [a[0] + z * (u[0] + v[0]), a[1] + z * (u[1] + v[1])], m.anchor || dirAnchor(u[0] + v[0], u[1] + v[1]), m.color);
        return `<g data-mark="right">${line([[a[0] + z * u[0], a[1] + z * u[1]], [a[0] + z * (u[0] + v[0]), a[1] + z * (u[1] + v[1])], [a[0] + z * v[0], a[1] + z * v[1]]], col(m.color || "muted"), SW.con, m.dash ? DASH.guide : "")}</g>`;
      }
    },
    dim: {
      pts: m => [m.from, m.to],
      draw(m, k) {
        const a = k.X(m.from), b = k.X(m.to), [ux, uy] = norm(b[0] - a[0], b[1] - a[1]), sg = m.side === "r" ? -1 : 1;
        const n = [sg * uy, -sg * ux], off = 14, t = 5, c = col(m.color || "muted"), at = (p, d) => [p[0] + d * n[0], p[1] + d * n[1]];
        let s = line([at(a, 3), at(a, off + t)], c, SW.grid) + line([at(b, 3), at(b, off + t)], c, SW.grid);
        s += arrow(at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off), at(a, off), SW.con, c) + arrow(at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off), at(b, off), SW.con, c);
        if (m.label) k.label(m.label, at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off + 2), m.anchor || dirAnchor(n[0], n[1]), m.color);
        return `<g data-mark="dim">${s}</g>`;
      }
    },
    angle: {
      pts: m => [m.at, m.from, m.to],
      draw(m, k) {
        const a = k.X(m.at), p = k.X(m.from), q = k.X(m.to), sa = v => Math.atan2(-(v[1] - a[1]), v[0] - a[0]) / deg;
        let a0 = sa(p), d = ((sa(q) - a0) % 360 + 360) % 360;
        if (d > 180) { a0 = sa(q); d = 360 - d; }
        const r = m.r ? m.r * k.s : 22, mid = (a0 + d / 2) * deg, u = [Math.cos(mid), -Math.sin(mid)];
        if (m.label) k.label(m.label, [a[0] + u[0] * (r + 3), a[1] + u[1] * (r + 3)], m.anchor || dirAnchor(u[0], u[1]), m.color);
        return `<g data-mark="angle">${arcPath(a, r, a0, a0 + d, col(m.color || "muted"), SW.con, m.dash ? DASH.guide : "")}</g>`;
      }
    },
    circle: {
      pts: m => [add(m.c, [-m.r, -m.r]), add(m.c, [m.r, m.r])],
      draw(m, k) {
        const q = k.cross && k.cross.get(m), [x, y] = k.X(m.c), r = q ? q.r : m.r * k.s, c = col(m.color || "ink");
        rec(ring([x, y], r, 0, 360, 24));
        if (q) return `<g data-mark="axis-z"><circle data-mark="circle" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" style="fill:none;stroke:${c}" stroke-width="${SW.out}"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(1.5, r / 3))}" style="fill:${c}"/></g>`;
        if (m.label) k.label(m.label, [x + r * Math.SQRT1_2, y - r * Math.SQRT1_2], m.anchor || "ne", m.color);
        return `<circle data-mark="circle" cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" style="fill:${m.fill ? c : "none"};fill-opacity:${FILL};stroke:${c}" stroke-width="${SW.out}"${m.dash ? ` stroke-dasharray="${DASH.guide}"` : ""}/>`;
      }
    }
  };

// == §scene-model ==
  /* ---- the scene model pre-pass (fable audit 2026-10-29 U1: I-INC-1/2, I-FORCE-1/2/3): the renderer owns contact, not the author.
     fix(marks) -> { marks, codes }: a box/disk whose bottom is within 0.6 h of a ramp (incline hypotenuse), a surface or a solid seg
     is snapped along that surface's normal so its bottom edge rests on it (offset h/2 or r), a box at the surface's angle. Points on a
     body (force tails, arrow/spring/rope ends) ride along with it; a force tail just off a body (within 0.25 of its size) is
     re-anchored to its centre. Weight (mg, W, F_g) points straight down; on a resting body the normal (N, F_N) is perpendicular to
     the surface and friction (f, f_k, f_s) along it. Only unambiguous labels are turned; a body far from every surface never moves.
     codes: "contact" (moved > 0.02 h or turned > 1 deg), "anchor" (a tail re-anchored), "direction" (an arrow turned). livefig.fix
     is the same code in Python (conformance vectors: tests/fixtures/livefig.json "contact"). */
  const FIX = { snap: 0.6, tol: 0.02, near: 0.25, turn: 1, down: 0.5 };
  const WEIGHT = new Set(["mg", "W", "w", "F_g", "F_G", "F_grav"]), NORMAL = new Set(["N", "n", "F_N", "F_n"]), FRICTION = new Set(["f", "f_k", "f_s", "F_f", "F_fr"]);
  function sym(label) {
    return typeof label !== "string" ? "" : label.replace(/\$/g, "").split("=")[0]
      .replace(/\\(vec|mathbf|boldsymbol|overrightarrow|mathrm|text)(?![a-zA-Z])/g, "").replace(/\\[,;: !]/g, "").replace(/[{}\s]/g, "");
  }
  const angOf = v => Math.atan2(v[1], v[0]) / deg;
  const mod = (a, n) => ((a % n) + n) % n;
  const turnBy = (a, b, n = 360) => { const d = mod(a - b, n); return Math.min(d, n - d); };
  function solid(m) {
    if (m.mark !== "body" || !Array.isArray(m.at) || !fin(m.at)) return null;
    if (m.shape === "box") return m.w > 0 && m.h > 0 ? { box: true, hw: m.w / 2, hh: m.h / 2, H: m.h, size: Math.max(m.w, m.h) } : null;
    if (m.shape === "dot" || m.shape === "rod" || !(m.r > 0)) return null;     // a point mass or a rod (a ladder leans on purpose)
    return { box: false, hw: m.r, hh: m.r, H: 2 * m.r, size: 2 * m.r };
  }
  function surfacesOf(marks) {
    const out = [];
    for (const m of marks) {
      let a, b, up;                                           // up: +1 free side = left normal of a->b, -1 = right, 0 = the body's side
      if (m.mark === "incline") { const v = inclinePts(m); a = v[0]; b = v[2]; up = m.flip ? -1 : 1; }
      else if (m.mark === "surface") { a = m.from; b = m.to; up = m.side === "left" ? -1 : 1; }
      else if (m.mark === "seg" && !m.dash) { a = m.from; b = m.to; up = 0; }
      else continue;
      if (!Array.isArray(a) || !Array.isArray(b) || !fin(a) || !fin(b)) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 0) out.push({ a, b, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], L, up });
    }
    return out;
  }
  const local = (p, q) => rot([p[0] - q.c[0], p[1] - q.c[1]], -q.ang * deg);
  function outside(l, k) { return k.box ? Math.hypot(Math.max(Math.abs(l[0]) - k.hw, 0), Math.max(Math.abs(l[1]) - k.hh, 0)) : Math.max(Math.hypot(l[0], l[1]) - k.hw, 0); }
  function fix(marks) {
    const codes = new Set(), out = marks.map(m => ({ ...m }));
    const surf = surfacesOf(out), bodies = [];
    /* I-BODY-1: a steep surface (a wall, a piston face, > 60 deg) is no support: the body is never turned or pulled onto it. It only
       pushes a body out of it (along the support when there is one, so the body keeps resting), by the depth of the overlap. */
    const steep = s => { const a = Math.abs(angOf(s.u)); return Math.min(a, 180 - a) > 60; };
    const wallOut = q => {
      const k = q.k, ca = Math.cos(q.ang1 * deg), sa = Math.sin(q.ang1 * deg);
      for (const s of surf) {
        if (!steep(s)) continue;
        const rx = q.c1[0] - s.a[0], ry = q.c1[1] - s.a[1], t = rx * s.u[0] + ry * s.u[1], dl = s.u[0] * ry - s.u[1] * rx;
        if (t < 0 || t > s.L) continue;
        if (!s.up && [s.a, s.b].some(p => outside(local(p, q), k) <= FIX.tol * k.size)) continue;
        const side = s.up || (dl >= 0 ? 1 : -1), n = [-side * s.u[1], side * s.u[0]];
        const ext = k.box ? k.hw * Math.abs(n[0] * ca + n[1] * sa) + k.hh * Math.abs(-n[0] * sa + n[1] * ca) : k.hw;
        const gap = side * dl - ext;
        if (gap >= -FIX.tol * k.H) continue;
        const p = q.prim, along = p && Math.abs(n[0] * p.u[0] + n[1] * p.u[1]) > 0.3;
        const d = along ? [p.u[0] * Math.sign(n[0] * p.u[0] + n[1] * p.u[1]), p.u[1] * Math.sign(n[0] * p.u[0] + n[1] * p.u[1])] : n, k2 = -gap / (along ? Math.abs(n[0] * p.u[0] + n[1] * p.u[1]) : 1);
        q.c1 = [q.c1[0] + d[0] * k2, q.c1[1] + d[1] * k2];
        q.m.at = q.c1; codes.add("contact");
      }
    };
    const paths = out.filter(m => m.mark === "path").flatMap(m => { try { return sample(m).filter(fin); } catch { return []; } });
    for (const m of out) {
      const k = solid(m);
      if (!k) continue;
      const q = { m, k, c: m.at, ang: m.angle || 0 };
      q.c1 = q.c; q.ang1 = q.ang;
      bodies.push(q);
      if (paths.some(p => Math.hypot(p[0] - q.c[0], p[1] - q.c[1]) <= FIX.near * k.size)) continue;   // a body on its trajectory flies
      let best = null;
      for (const s of surf) {
        if (steep(s)) continue;                                // a wall is a side contact: resolved after the support below (I-BODY-1)
        const rx = q.c[0] - s.a[0], ry = q.c[1] - s.a[1], t = rx * s.u[0] + ry * s.u[1], dl = s.u[0] * ry - s.u[1] * rx;
        if (t < 0 || t > s.L) continue;
        const side = s.up || (dl >= 0 ? 1 : -1), gap = side * dl - k.hh;
        if (Math.abs(gap) > FIX.snap * k.H) continue;
        if (!s.up && [s.a, s.b].some(p => outside(local(p, q), k) <= FIX.tol * k.size)) continue;   // a seg that starts on the body (a radius, a rope)
        if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { s, side, t, gap };
      }
      if (!best) { wallOut(q); continue; }
      const { s, side, t, gap } = best, n = [-side * s.u[1], side * s.u[0]];
      q.c1 = [s.a[0] + t * s.u[0] + k.hh * n[0], s.a[1] + t * s.u[1] + k.hh * n[1]];
      let tilt = angOf(s.u); if (tilt > 90) tilt -= 180; if (tilt <= -90) tilt += 180;
      if (k.box) q.ang1 = tilt;
      q.rest = { n, u: s.u };
      if (Math.abs(gap) > FIX.tol * k.H || (k.box && turnBy(q.ang, q.ang1, 180) > FIX.turn)) codes.add("contact");
      q.prim = s;
      wallOut(q);
      m.at = q.c1; if (k.box) m.angle = q.ang1;
    }
    /* which body a point is on (inside its outline, or within near x size of it), in the body's authored pose */
    const owner = p => {
      let best = null;
      if (!Array.isArray(p) || !fin(p)) return null;
      for (const q of bodies) { const l = local(p, q), d = outside(l, q.k); if (d <= FIX.near * q.k.size && (!best || d < best.d)) best = { q, l, d }; }
      return best;
    };
    const ride = o => { const r = rot(o.l, o.q.ang1 * deg); return [o.q.c1[0] + r[0], o.q.c1[1] + r[1]]; };
    const on = o => o && o.d <= FIX.tol * o.q.k.size;
    for (const m of out) {
      if (m.mark === "force") {
        const o = owner(m.at);
        if (o) {
          if (on(o)) m.at = ride(o);
          else { m.at = o.q.c1; codes.add("anchor"); }
        }
        const s = sym(m.label), dir = (m.angle || 0) + (m.frame || 0), rest = o && o.q.rest;
        let want = null, tol = FIX.turn;
        if (WEIGHT.has(s)) { want = 270; tol = FIX.down; }
        else if (rest && NORMAL.has(s)) want = angOf(rest.n);
        else if (rest && FRICTION.has(s)) { const a = angOf(rest.u); want = turnBy(dir, a) <= turnBy(dir, a + 180) ? a : a + 180; }
        if (want !== null && turnBy(dir, want) > tol) { m.angle = mod(want - (m.frame || 0), 360); codes.add("direction"); }
      } else if (m.mark === "arrow") {
        const o = owner(m.from);
        if (on(o)) { const p = ride(o), dx = p[0] - m.from[0], dy = p[1] - m.from[1]; m.from = p; if (Array.isArray(m.to)) m.to = [m.to[0] + dx, m.to[1] + dy]; }
      } else if (m.mark === "spring") {
        for (const e of ["from", "to"]) { const o = owner(m[e]); if (on(o)) m[e] = ride(o); }
      } else if (m.mark === "rope" && Array.isArray(m.pts) && m.pts.length) {
        m.pts = m.pts.slice();
        for (const i of new Set([0, m.pts.length - 1])) { const o = owner(m.pts[i]); if (on(o)) m.pts[i] = ride(o); }
      }
    }
    return { marks: out, codes: [...codes].sort() };
  }

// == §layout ==
  /* ---- layout: draw, measure labels, place them, grow padding, redraw (max 3 passes) ----
     Labels (fable audit 2026-10-29 U3, I-LBL-1/2): every label with a side (anchor other than "c") goes through figcheck.js place()
     (= scene.js's packer): its own side first at OFF px, then the other 7 sides, a 2nd and 3rd ring with a leader line, then a free
     spot, scored by overlap with the labels already placed and the strokes drawn (REC; a label crossing its own mark's stroke costs
     less). Centred labels (on a body, a node) and tick labels keep their spot and are placed first, as obstacles. A label left on a
     stroke is marked knock (its --knock background covers the line). The first two passes may place a label up to 60 px outside the
     svg, so the padding grows as before; the last pass keeps every label inside the svg. Without FigCheck: the anchors as given. */
  const SLACK = 60;
  /* the shortest axis-cross arrow on screen (todo 136): 1.5 label heights, never under 25 px (a 15 px label: 25 px);
     W = the width of the figure, read in the same style pass */
  function axisMinOf(el) {
    const sp = document.createElement("span"); sp.className = "lbl"; sp.style.visibility = "hidden"; el.appendChild(sp);
    const fs = parseFloat(getComputedStyle(sp).fontSize) || 15, W = el.clientWidth; sp.remove();
    return { axisMin: Math.max(25, 1.5 * fs), W };
  }
  function mount(el, build) {
    const pad = { l: PAD, r: PAD, t: PAD, b: PAD }, FC = root.FigCheck; let { axisMin, W: next } = axisMinOf(el);
    for (let pass = 0; pass < 3; pass++) {
      const W = next, labels = [], strokes = [];
      const k = { axisMin, label: (text, at, anchor, color, cls = "", html = false, dirs = null) => labels.push({ text, at, anchor, color, cls, html, dirs, id: CUR, layer: LAY }) };
      REC = strokes; CUR = -1;
      let built;
      try { built = build(W, pad, k); } finally { REC = null; }
      const { svg, H } = built;
      el._X = k.X;                                                     // world -> px, for live figures (drag)
      el.style.height = H + "px";
      el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${svg}</svg>`;
      const grow = { l: 0, r: 0, t: 0, b: 0 }, items = [], made = [];
      for (const L of labels) {
        if (!L.at || !fin(L.at)) continue;
        const sp = document.createElement("span");
        sp.className = "lbl " + L.cls + (L.layer > 1 ? " ly" + L.layer : ""); sp.setAttribute("aria-hidden", "true");
        sp.innerHTML = L.html ? L.text : tex(L.text); sp.style.color = L.cls ? "" : labelColor(L.color, L.layer);
        el.appendChild(sp); made.push([L, sp]);
      }
      for (const [L, sp] of made) {                                    // all labels in first, then measure: one style pass, not one per label
        const w = sp.offsetWidth, h = sp.offsetHeight, a = L.anchor || "c", o = a === "c" ? 0 : a.length === 2 ? OFF * 0.7 : OFF;
        const fx = a.includes("e") ? 0 : a.includes("w") ? -1 : -0.5, fy = a.includes("n") ? -1 : a.includes("s") ? 0 : -0.5;
        const dx = a.includes("e") ? o : a.includes("w") ? -o : 0, dy = a.includes("n") ? -o : a.includes("s") ? o : 0;
        items.push({ L, sp, w, h, a, fixed: a === "c" || !!L.cls || !DIRS8.includes(a), x: L.at[0] + dx + fx * w, y: L.at[1] + dy + fy * h });
      }
      next = el.clientWidth;                                           // the width for the next round, still the same style pass
      let placed = null;
      if (FC && items.length) {
        const R = pass < 2 ? { x: -SLACK, y: -SLACK, w: W + 2 * SLACK, h: H + 2 * SLACK } : { x: 0, y: 0, w: W, h: H };
        const fixedFirst = items.map((it, i) => [it.fixed ? 0 : 1, i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(p => items[p[1]]);
        /* the packer's box is the span + 3 px each side: a fixed label's box sits 3 px left of its span */
        const reqs = fixedFirst.map((it, i) => ({ key: i, id: it.L.id, w: it.w, h: it.h, t: { pt: it.L.at }, ...(it.fixed ? { spot: [it.x - 3, it.y] } : { dirs: it.L.dirs || [it.a, ...DIRS8.filter(d => d !== it.a)] }) }));
        try { placed = FC.place(reqs, strokes, [], R, null, { GAP: OFF }); } catch (e) { console.warn("labels", e); placed = null; }
        if (placed) placed.forEach((p, i) => { const it = fixedFirst[i]; it.x = p.box[0] + 3; it.y = p.box[1]; it.knock = p.knock && !it.fixed; it.lead = p.lead; });
      }
      let leads = "";
      for (const it of items) {
        it.sp.style.transform = `translate(${n2(it.x)}px, ${n2(it.y)}px)`;
        if (it.knock) it.sp.classList.add("knock");
        if (it.lead) leads += `<line class="lead" x1="${n2(it.lead[0][0])}" y1="${n2(it.lead[0][1])}" x2="${n2(it.lead[1][0])}" y2="${n2(it.lead[1][1])}" style="stroke:var(--muted)" stroke-width="${SW.grid}"/>`;
        grow.l = Math.max(grow.l, 4 - it.x); grow.r = Math.max(grow.r, it.x + it.w - W + 4);
        grow.t = Math.max(grow.t, 4 - it.y); grow.b = Math.max(grow.b, it.y + it.h - H + 4);
      }
      if (leads) el.firstElementChild.insertAdjacentHTML("beforeend", leads);
      el._labels = items.map(it => ({ id: String(it.L.id), box: [it.x, it.y, it.w, it.h], knock: !!it.knock }));
      el._strokes = strokes;
      el._R = { x: 0, y: 0, w: W, h: H };
      if (grow.l <= 0.5 && grow.r <= 0.5 && grow.t <= 0.5 && grow.b <= 0.5) break;
      for (const s in pad) pad[s] += Math.max(0, Math.ceil(grow[s]));
    }
  }
  const DIRS8 = ["n", "e", "s", "w", "ne", "nw", "se", "sw"];

  function drawMarks(marks, k) {
    if (root.FigCheck && root.FigCheck.autoHues) k.hues = root.FigCheck.autoHues(marks.filter(m => m.mark === "force" && wantsAuto(m)).map(forceKey));   // the whole figure's keys, not the draw order
    return marks.filter(m => S[m.mark]).map((m, i) => [LAYER[m.mark] ?? 5, i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map(([, i, m]) => { CUR = i; LAY = layerOf(m); TIER = tierOf(m.mark); try { return lyr(LAY, S[m.mark].draw(m, k)); } catch (e) { console.warn("mark", m.mark, e); return ""; } finally { LAY = 1; } }).join("");
  }

// == §axis-cross ==
  /* ---- axis crosses (todo 136): two or three arrows from one tail, at right angles, each named by a short text mark near its tip,
     maybe a small circle on the tail named by a text near it (z out of the page). Authored in world units, so on a phone (the 28svh
     cap) the cross came out ~10 px with its letters on the arrows and the origin. The renderer owns it: crossesOf() finds each cross
     once; crossPlan() then, at the drawn scale, gives every arrow at least axisMin px, puts each letter past its tip (anchored away
     from the tail, so the label packer starts there), grows the z ring to >= 11 px with a dot (⊙) and puts z in the empty quadrant.
     A cross already axisMin long or more is drawn as authored (desktop unchanged). */
  const shortText = m => m.mark === "text" && typeof m.text === "string" && m.text.replace(/\$|\\[a-z]+|[{}\s]/g, "").length <= 3;
  function crossesOf(marks) {
    const out = [], arrows = marks.filter(m => m.mark === "arrow" && !m.both && !m.label && Array.isArray(m.from) && Array.isArray(m.to) && fin(m.from) && fin(m.to));
    const used = new Set();
    for (const a of arrows) {
      if (used.has(a)) continue;
      const len = v => Math.hypot(v.to[0] - v.from[0], v.to[1] - v.from[1]), L = len(a);
      if (!(L > 0)) continue;
      const eq = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-6 * (1 + L);
      const grp = arrows.filter(b => !used.has(b) && eq(b.from, a.from) && len(b) > 0 && len(b) < 2 * L && 2 * len(b) > L);
      const u = b => [(b.to[0] - b.from[0]) / len(b), (b.to[1] - b.from[1]) / len(b)];
      if (grp.length < 2 || !grp.every((b, i) => grp.every((c, j) => i === j || Math.abs(u(b)[0] * u(c)[0] + u(b)[1] * u(c)[1]) < 0.2))) continue;
      const o = a.from, R = Math.max(...grp.map(len));
      const ring = marks.find(m => m.mark === "circle" && Array.isArray(m.c) && eq(m.c, o) && m.r > 0 && m.r <= 0.4 * R) || null;
      const names = new Map();
      for (const t of marks.filter(m => shortText(m) && Array.isArray(m.at) && fin(m.at) && Math.hypot(m.at[0] - o[0], m.at[1] - o[1]) <= 1.6 * R)) {
        let best = null;
        for (const b of grp) { const d = Math.hypot(t.at[0] - b.to[0], t.at[1] - b.to[1]); if (d <= 0.6 * len(b) && (!best || d < best.d)) best = { b, d }; }
        if (best) names.set(t, best.b);
        else if (ring && Math.hypot(t.at[0] - o[0], t.at[1] - o[1]) <= 0.6 * R) names.set(t, ring);
      }
      if (![...names.values()].some(v => v !== ring)) continue;     // no letter on any arrow: two arrows, not a cross
      grp.forEach(b => used.add(b));
      out.push({ o, arrows: grp, ring, names });
    }
    return out;
  }
  const RING8 = ["e", "ne", "n", "nw", "w", "sw", "s", "se"], fan = a => { const i = RING8.indexOf(a); return [RING8[(i + 1) % 8], RING8[(i + 7) % 8]]; };
  function crossPlan(crosses, k) {
    const plan = new Map(), min = k.axisMin || 0;
    for (const c of crosses) {
      const O = k.X(c.o), dirs = new Map();
      for (const b of c.arrows) { const e = k.X(b.to); dirs.set(b, { u: norm(e[0] - O[0], e[1] - O[1]), px: Math.hypot(e[0] - O[0], e[1] - O[1]) }); }
      if (Math.min(...[...dirs.values()].map(d => d.px)) >= min) continue;   // long enough: as authored
      for (const [b, d] of dirs) plan.set(b, { tip: [O[0] + d.u[0] * Math.max(d.px, min), O[1] + d.u[1] * Math.max(d.px, min)] });
      const r = c.ring ? Math.max(c.ring.r * k.s, 5.5) : 0;
      if (c.ring) plan.set(c.ring, { r });
      /* z goes where no arrow points: opposite the sum of the arrow directions (x right + y up -> lower left) */
      const sum = [...dirs.values()].reduce((s, d) => [s[0] + d.u[0], s[1] + d.u[1]], [0, 0]), w = norm(-sum[0], -sum[1]);
      for (const [t, b] of c.names) {
        if (b === c.ring) plan.set(t, { at: [O[0] + w[0] * r, O[1] + w[1] * r], anchor: dirAnchor(w[0], w[1]) });
        else { const p = plan.get(b).tip, d = dirs.get(b), a = dirAnchor(d.u[0], d.u[1]);   // the packer may only slide it round the tip, never back over the arrow
          plan.set(t, { at: [p[0] + 2 * d.u[0], p[1] + 2 * d.u[1]], anchor: a, dirs: [a, ...fan(a)] }); }
      }
    }
    return plan;
  }

  function scene(g) {
    const pre = fix(g.marks), marks = pre.marks;         // contact, anchors and arrow directions first: the renderer owns them
    const crosses = crossesOf(marks);
    const build = (W, pad, k) => {
      const pts = marks.filter(m => S[m.mark]).flatMap(m => S[m.mark].pts(m)).filter(fin);
      const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0]));
      const y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
      /* scenes are capped (320px tall, 560px wide) and centred, so a diagram never outweighs the text on desktop */
      const maxH = Math.min(320, 0.9 * W), maxW = Math.min(W, 560);
      const s = Math.min((maxW - pad.l - pad.r) / (x1 - x0 || 1), (maxH - pad.t - pad.b) / (y1 - y0 || 1));
      const ox = pad.l + ((W - pad.l - pad.r) - (x1 - x0) * s) / 2;
      const H = Math.round((y1 - y0) * s + pad.t + pad.b);
      Object.assign(k, { s, marks, X: p => [ox + (p[0] - x0) * s, pad.t + (y1 - p[1]) * s] });
      k.cross = crosses.length ? crossPlan(crosses, k) : null;
      return { svg: drawMarks(marks, k), H };
    };
    build.marks = marks;                                 // the final model, for figcheck (render)
    build.fixed = pre.codes;                             // what the pre-pass fixed (contact / anchor / direction), counted in fig_check
    return build;
  }

// == §figcheck ==
  /* ---- figcheck on the final model (fable audit 2026-10-29 U3; §2 hooks: graph.js render()): after Graph.fix, the scene's bodies,
     ramps / surfaces, solids and forces in world units plus the placed label boxes in px go through FigCheck.checkAll; the finding
     codes (only the codes, never label text) are left on the figure as data-fig-findings="I-… I-…" ("" = clean) for tests and U7's
     degrade / telemetry. No behaviour change on a finding yet. A force is judged against the nearest body whose outline is within
     half its size of the tail (I-FORCE-1 then flags what fix() did not re-anchor); weight by its label (I-FORCE-2). */
  function figModel(marks) {
    const FC = root.FigCheck, bodies = [], surfaces = [], solids = [], forces = [], owners = [];
    const paths = marks.filter(m => m.mark === "path").flatMap(m => { try { return sample(m).filter(fin); } catch { return []; } });
    marks.forEach((m, i) => {
      const id = "m" + i;
      if (m.mark === "incline" && Array.isArray(m.at) && fin(m.at)) { const inc = FC.incline({ ...m, id }); solids.push(inc.shape); surfaces.push(inc.surface); }
      else if (m.mark === "surface" && Array.isArray(m.from) && Array.isArray(m.to) && fin(m.from) && fin(m.to)) {
        const u = norm(m.to[0] - m.from[0], m.to[1] - m.from[1]), up = m.side === "left" ? -1 : 1;
        surfaces.push(FC.surface(id, m.from, m.to, [-up * u[1], up * u[0]]));
      }
      const k = solid(m);
      if (!k || paths.some(p => Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) <= FIX.near * k.size)) return;   // a body on its trajectory flies
      const shape = k.box ? FC.box(id, m.at, m.w, m.h, m.angle || 0) : FC.circle(id, m.at, m.r);
      bodies.push({ id, shape, size: k.H });
      owners.push({ id, m, k, q: { c: m.at, ang: m.angle || 0 } });
    });
    marks.forEach((m, i) => {
      if (m.mark !== "force" || !Array.isArray(m.at) || !fin(m.at)) return;
      let best = null;
      for (const o of owners) { const d = outside(local(m.at, o.q), o.k); if (d <= 0.5 * o.k.size && (!best || d < best.d)) best = { o, d }; }
      forces.push({ id: "m" + i, at: m.at, angle: m.angle || 0, frame: m.frame || 0, body: best && best.o.id, ...(WEIGHT.has(sym(m.label)) ? { role: "weight" } : { role: "other" }) });
    });
    return { bodies, solids, surfaces, forces };
  }
  function figFindings(el, build) {
    const FC = root.FigCheck;
    if (!FC) return;
    try {
      const m = build.marks ? figModel(build.marks) : {};
      const fs = FC.checkAll({ ...m, labels: el._labels || [], R: el._R, strokes: el._strokes });
      /* soft findings (a label over another mark's stroke, or hiding a solid mark: I-LBL-1 stroke / mask) are seen, not degraded: the
         figure still teaches, the label's knock-out background covers the line. They sit in data-fig-soft and in fig_check, not in
         data-fig-findings (a tick label under a curve must not turn a graph into its alt text). */
      const soft = f => f.id === "I-LBL-1" && (f.kind === "stroke" || f.kind === "mask");
      const codes = [...new Set(fs.filter(f => !soft(f)).map(f => f.id))].sort(), warn = [...new Set(fs.filter(soft).map(f => f.id + ":" + f.kind))].sort();
      el.dataset.figFindings = codes.join(" ");
      if (warn.length) el.dataset.figSoft = warn.join(" "); else delete el.dataset.figSoft;
      return { codes, warn };
    } catch (e) { console.warn("figcheck", e); return { codes: [], warn: [] }; }
  }
// == §degrade ==
  /* ---- degrade + telemetry (fable audit 2026-10-29 U7, §2 verdict ladder: ok -> fixed -> degrade -> telemetry). Every finding
     checkAll still reports is one nothing fixed: the pre-pass (fix) and the label packer (mount) have run, and the RJ rows have no
     fix at all. So any finding left = a broken figure, and the student never sees it: the svg goes and the figure's alt text stands
     in a plain box (.fig-off.fig-alt). The static image path (app.js viewImage) is OpenUI views only; a graph block has no image of its
     own. A finding-free figure is untouched. Telemetry: one fig_check per figure render that found or fixed something, through the app's
     sender (window.stemT: a no-op when recording is off), codes and counts only: never a label, the alt, or any of the figure. The
     same result on a redraw (resize) is not sent twice. */
  function degrade(el, block) {
    el.replaceChildren();
    el.textContent = block.alt || "";
    el.classList.add("fig-off", "fig-alt");
    el.dataset.figDegraded = "1";
    el.style.height = ""; el.style.maxWidth = ""; el.style.marginInline = "";
    if (el.closest(".wtext")) {   // in Cluck's reply (Nov 3 prod, PHYS_NYT: a bordered box of description text over no drawing): nothing at all, 0 height
      el.replaceChildren(); el.style.display = "none"; el.setAttribute("aria-hidden", "true"); el.removeAttribute("role"); el.removeAttribute("aria-label");
    }
  }
  function figReport(el, rules, fixed, degraded) {
    if (!rules.length && !fixed.length) return;
    const p = { path: "graph", rules, fixed: fixed.length, degraded, step: null }, key = JSON.stringify(p);
    if (el._figSent === key) return;
    el._figSent = key;
    try { root.stemT?.("fig_check", p); } catch { /* telemetry is never the figure's problem */ }
  }

  function niceStep(span, px) {
    const raw = span / Math.max(2, Math.floor(px / 56)), p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map(f => f * p).find(v => v >= raw);
  }
  const niceBelow = v => { const p = 10 ** Math.floor(Math.log10(v)); return [5, 2, 1].map(f => f * p).find(f => f <= v + 1e-9); };   // the 1-2-5 step at or under v
  function ticks(min, max, step) { const out = []; for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10)); return out; }
  const fmt = v => v < 0 ? "−" + Math.abs(v) : String(v);

// == §cartesian ==
  function cartesian(g) {
    return (W, pad, k) => {
      const grid = g.grid !== false, axesOn = g.axes !== false;
      const xr = g.x.max - g.x.min, yr = g.y.max - g.y.min;
      let pl = pad.l + (axesOn ? 14 : 0), pr = pad.r, pt = pad.t, pb = pad.b + (axesOn ? 6 : 0);
      let H = Math.round(Math.max(240, Math.min(420, W * 0.72))), sx = (W - pl - pr) / xr, sy = (H - pt - pb) / yr;
      if (g.equal) {
        const s = Math.min(sx, (Math.min(440, 0.9 * W) - pt - pb) / yr);
        sx = sy = s; H = Math.round(yr * s + pt + pb);
        const extra = (W - pl - pr) - xr * s; pl += extra / 2; pr += extra / 2;
      }
      const X = p => [pl + (p[0] - g.x.min) * sx, pt + (g.y.max - p[1]) * sy];
      Object.assign(k, { s: sx, marks: g.marks, X });
      const xs = g.x.step === 0 ? 0 : g.x.step || niceStep(xr, W - pl - pr), ys = g.y.step === 0 ? 0 : g.y.step || niceStep(yr, H - pt - pb);
      const xt = xs ? ticks(g.x.min, g.x.max, xs) : [], yt = ys ? ticks(g.y.min, g.y.max, ys) : [];
      const ax = Math.min(Math.max(0, g.x.min), g.x.max), ay = Math.min(Math.max(0, g.y.min), g.y.max);
      const id = "clip" + Math.random().toString(36).slice(2, 8);
      let s = `<defs><clipPath id="${id}"><rect x="${n2(pl)}" y="${n2(pt)}" width="${n2(W - pl - pr)}" height="${n2(H - pt - pb)}"/></clipPath></defs>`;
      if (grid) {
        for (const v of xt) { const [x] = X([v, 0]); s += line([[x, pt], [x, H - pb]], "var(--grid)", SW.grid); }
        for (const v of yt) { const [, y] = X([0, v]); s += line([[pl, y], [W - pr, y]], "var(--grid)", SW.grid); }
      }
      let body = "", top = "";
      const other = [];
      for (const [i, m] of g.marks.entries()) {
        const c = col(m.color || "c1");
        CUR = "c" + i; TIER = tierOf(m.mark);
        if (m.mark === "shade") {
          const n = 120, up = [], dn = [], vy = m.var === "y";
          for (let i = 0; i <= n; i++) { const t = m.from + (m.to - m.from) * i / n;
            up.push(X(vy ? [m.f(t), t] : [t, m.f(t)])); dn.unshift(X(vy ? [m.g(t), t] : [t, m.g(t)])); }
          body += `<polygon points="${P(up.concat(dn).filter(fin))}" style="fill:${c}" fill-opacity="${FILL}"/>`;
          if (m.label) { let cx = 0, cy = 0; up.concat(dn).forEach(p => { cx += p[0]; cy += p[1]; }); k.label(m.label, [cx / (2 * n + 2), cy / (2 * n + 2)], m.anchor || "c", m.color || "c1"); }
        } else if (m.mark === "fn") {
          const [a, b] = m.domain || [g.x.min, g.x.max], n = 360, pts = [];
          for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; pts.push(X([x, m.y(x)])); }
          top += curve(pts, c, SW.curve, m.dash ? DASH.asym : "", H);
          if (m.label) { const x = m.labelAt ?? a + 0.85 * (b - a); k.label(m.label, X([x, m.y(x)]), m.anchor || "n", m.color || "c1"); }
        } else if (m.mark === "param") {
          const [a, b] = m.t, n = 360, pts = [];
          for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; pts.push(X([m.x(t), m.y(t)])); }
          top += curve(pts, c, SW.curve, m.dash ? DASH.asym : "", H);
          if (m.label) { const t = m.labelAt ?? a + 0.85 * (b - a); k.label(m.label, X([m.x(t), m.y(t)]), m.anchor || "n", m.color || "c1"); }
        } else if (m.mark === "tangent") {
          const a = m.at, h = 1e-4 * (xr || 1), y0 = m.of(a), sl = (m.of(a + h) - m.of(a - h)) / (2 * h);
          const L = (m.len ?? 0.4 * xr) / 2, dx = L / Math.sqrt(1 + sl * sl);
          const tc = col(m.color || "c2");
          top += line([X([a - dx, y0 - sl * dx]), X([a + dx, y0 + sl * dx])], tc, SW.curve, m.dash ? DASH.asym : "");
          if (m.point !== false) top += pointSvg(...X([a, y0]), { color: m.color || "c2" });
          if (m.label) k.label(m.label, X([a + dx, y0 + sl * dx]), m.anchor || "e", m.color || "c2");
        } else if (m.mark === "vline" || m.mark === "hline") {
          const e = m.mark === "vline" ? [X([m.x, g.y.min]), X([m.x, g.y.max])] : [X([g.x.min, m.y]), X([g.x.max, m.y])];
          body += line(e, col(m.color || "muted"), SW.con, m.dash ? DASH.asym : "");
          if (m.label) k.label(m.label, e[1], m.anchor || (m.mark === "vline" ? "e" : "n"), m.color);
        } else other.push(m);
      }
      top += drawMarks(other.map(m => m.mark === "point" ? { ...m, color: m.color || "ink" } : m), k);
      CUR = "axes"; TIER = 0;                          // FIG-DRAW-IN tier 0: the frame, axes + their ticks, before any shape
      let axes = "";
      if (axesOn) {
        const O = X([ax, ay]);
        axes = arrow([pl, O[1]], [W - pr, O[1]], SW.axis, col("muted")) + arrow([O[0], H - pb], [O[0], pt], SW.axis, col("muted"));
        const xl = g.x.ticks ? g.x.ticks.map(t => [t.at, t.label]) : xt.map(v => [v, fmt(v)]);
        const yl = g.y.ticks ? g.y.ticks.map(t => [t.at, t.label]) : yt.map(v => [v, fmt(v)]);
        for (const [v, lab] of xl) { if (Math.abs(v - ax) < 1e-9 || X([v, 0])[0] > W - pr - 12) continue; const [x] = X([v, 0]); axes += line([[x, O[1] - 3], [x, O[1] + 3]], col("muted"), SW.axis); k.label(lab, [x, O[1] + 3], "s", "", "tick"); }
        for (const [v, lab] of yl) { if (Math.abs(v - ay) < 1e-9 || X([0, v])[1] < pt + 12) continue; const [, y] = X([0, v]); axes += line([[O[0] - 3, y], [O[0] + 3, y]], col("muted"), SW.axis); k.label(lab, [O[0] - 3, y], "w", "", "tick"); }
        if (g.x.label) k.label(g.x.label, [W - pr, O[1]], "e", "ink");
        if (g.y.label) k.label(g.y.label, [O[0], pt], "n", "ink");
      }
      s += `<g clip-path="url(#${id})">${body}</g>` + axes + `<g clip-path="url(#${id})">${top}</g>`;
      TIER = 1;
      return { svg: s, H };
    };
  }

  function bars(g) {
    return (W, pad, k) => {
      TIER = 1;                                        // a bar is a shape; its grid lines carry their own data-tier 0
      const H = 240, pl = pad.l + 18, pr = pad.r, pt = pad.t + 4 + (g.unit ? 22 : 0), pb = pad.b + 48;   // a unit gets its own row above the top tick label (TQ-035D5F: it sat on it, I-LBL-1)
      const n = g.groups.reduce((a, gr) => a + gr.bars.length, 0), gaps = g.groups.length - 1;
      const bw = Math.max(20, Math.min(48, (W - pl - pr - gaps * 24 - n * 8) / n));
      const inner = n * (bw + 8) + gaps * 24, x0 = pl + ((W - pl - pr) - inner) / 2 + 4;
      const sy = (H - pt - pb) / (g.max - g.min), Y = v => pt + (g.max - v) * sy;
      let step = niceStep(g.max - g.min, H - pt - pb);
      /* a floor below zero must show a tick below zero: a step wider than |min| left only 0 and 10 for min -2 .. max 10 (TQ-035D5F).
         Drop to the 1-2-5 step that fits under |min| when its ticks still sit >= 22 px apart; else keep the wide step. */
      if (g.min < 0 && step > -g.min) { const f = niceBelow(-g.min); if (f * sy >= 22) step = f; }
      let s = "", x = x0;
      const zeros = [];
      for (const v of ticks(g.min, g.max, step)) { s += line([[pl, Y(v)], [W - pr, Y(v)]], "var(--grid)", SW.grid); k.label(fmt(v), [pl - 4, Y(v)], "w", "", "tick"); }
      if (g.unit) k.label(g.unit, [pl - 4, pt - 14], "nw", "", "tick");
      g.groups.forEach((gr, gi) => {
        const start = x;
        gr.bars.forEach((b, i) => {
          const cc = b.color || ["c1", "c2", "c3", "ink"][i % 4], c = col(cc), y = Math.min(Y(b.value), Y(0)), h = Math.abs(Y(b.value) - Y(0));
          if (h < 0.5) zeros.push([x + bw / 2, cc]);        // a zero value: no bar body, an open point on the zero line (below), not a 2px sliver
          else s += `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(bw)}" height="${n2(h)}" rx="2" style="fill:${c}"/>`;
          k.label(b.label, [x + bw / 2, H - pb + 4], "s", cc);
          x += bw + 8;
        });
        k.label(gr.label, [(start + x - 8) / 2, H - pb + 30], "s", "", "tick");
        if (gi < gaps) { s += line([[x + 8, pt], [x + 8, H - pb + 44]], "var(--grid)", SW.grid); x += 24; }
      });
      TIER = 0;                                        // the zero line is a frame line, after the bars
      s += line([[pl, Y(0)], [W - pr, Y(0)]], col("ink"), SW.axis);
      TIER = 1;
      for (const [zx, zc] of zeros) s += pointSvg(zx, Y(0), { open: true, color: zc });   // drawn over the zero line, in the bar's own colour
      return { svg: s, H };
    };
  }

// == §circuit ==
  /* ---- kind: circuit (logic gates, SCHEMA.md). Layered layout: Kahn topo sort -> columns, dummy nodes for long edges,
     rows by barycenter (left->right), one right->left reorder, then left->right again; wires are orthogonal, one vertical
     track per net in the gap before its target column. Throws on a bad circuit (the caller then shows alt). ---- */
  const OPS = { and: { b: "and" }, nand: { b: "and", inv: 1 }, or: { b: "or" }, nor: { b: "or", inv: 1 },
    xor: { b: "xor" }, xnor: { b: "xor", inv: 1 }, not: { b: "not", inv: 1, one: 1 }, buf: { b: "not", one: 1 } };
  const SYM = /^[A-Za-z][A-Za-z0-9_]*$/;
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const stableSort = (a, key) => a.map((n, i) => [key(n), i, n]).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(p => p[2]);

  function circuitLayout(g) {
    const fail = m => { throw new Error("circuit: " + m); };
    const ins = (g.inputs || []).map(i => typeof i === "string" ? { name: i } : i), gates = g.gates || [], outs = g.outputs || [];
    if (!ins.length || !gates.length || !outs.length) fail("needs inputs, gates and outputs");
    const N = new Map();
    ins.forEach((i, r) => {
      if (!SYM.test(i.name) || N.has(i.name)) fail(`bad or repeated name ${i.name}`);
      N.set(i.name, { id: i.name, kind: "in", col: 0, row: r, src: [], value: i.value });
    });
    for (const q of gates) {
      const op = OPS[q.op], n = (q.in || []).length;
      if (!op) fail(`unknown op ${q.op}`);
      if (!SYM.test(q.id) || N.has(q.id)) fail(`bad or repeated name ${q.id}`);
      if (op.one ? n !== 1 : n < 2 || n > 4) fail(`${q.op} ${q.id} has ${n} inputs`);
      N.set(q.id, { id: q.id, kind: "gate", src: q.in.slice(), q, op });
    }
    for (const s of gates.flatMap(q => q.in).concat(outs.map(o => o.from))) if (!N.has(s)) fail(`unknown id ${s}`);
    /* Kahn: a gate is ready once every gate feeding it is placed */
    const deg = new Map(), users = new Map();
    for (const q of gates) {
      deg.set(q.id, 0);
      for (const s of q.in) if (N.get(s).kind === "gate") { deg.set(q.id, deg.get(q.id) + 1); users.set(s, (users.get(s) || []).concat(q.id)); }
    }
    const queue = gates.filter(q => !deg.get(q.id)).map(q => q.id), order = [];
    while (queue.length) {
      const id = queue.shift(); order.push(id);
      for (const v of users.get(id) || []) { deg.set(v, deg.get(v) - 1); if (!deg.get(v)) queue.push(v); }
    }
    if (order.length < gates.length) fail("cycle");
    let maxCol = 1;
    for (const id of order) {
      const n = N.get(id);
      n.col = Math.max(Number.isInteger(n.q.col) ? n.q.col : 0, 1 + Math.max(...n.src.map(s => N.get(s).col)));
      maxCol = Math.max(maxCol, n.col);
    }
    outs.forEach((o, i) => N.set("\u0000out" + i, { id: "\u0000out" + i, kind: "out", col: maxCol + 1, src: [o.from], o }));
    /* dummies: an edge spanning >1 column passes through one shared dummy per (source, column) */
    for (const n of [...N.values()]) n.src = n.src.map(s => {
      let prev = s;
      for (let c = N.get(s).col + 1; c < n.col; c++) {
        const id = `${s}\u0000${c}`;
        if (!N.has(id)) N.set(id, { id, kind: "dummy", col: c, src: [prev] });
        prev = id;
      }
      return prev;
    });
    const layers = Array.from({ length: maxCol + 2 }, () => []);
    for (const n of N.values()) layers[n.col].push(n);
    for (const n of N.values()) n.succ = [];
    for (const n of N.values()) for (const s of n.src) N.get(s).succ.push(n);
    const gap = (a, b) => [1, 0.6, 0.4][(a.kind === "dummy") + (b.kind === "dummy")];
    /* least-squares rows in a fixed order with minimum gaps (pool adjacent violators) */
    const place = (list, want, w) => {
      const off = [0];
      for (let i = 1; i < list.length; i++) off[i] = off[i - 1] + gap(list[i - 1], list[i]);
      const bl = [];
      list.forEach((n, i) => {
        bl.push({ w: w[i], s: w[i] * (want[i] - off[i]), n: 1 });
        while (bl.length > 1 && bl[bl.length - 2].s / bl[bl.length - 2].w > bl[bl.length - 1].s / bl[bl.length - 1].w) {
          const b = bl.pop(), a = bl.pop(); bl.push({ w: a.w + b.w, s: a.s + b.s, n: a.n + b.n });
        }
      });
      let i = 0;
      for (const b of bl) for (let j = 0; j < b.n; j++, i++) list[i].row = b.s / b.w + off[i];
    };
    const pinned = n => n.kind === "gate" && typeof n.q.row === "number";
    const wantL = n => pinned(n) ? n.q.row : mean(n.src.map(s => N.get(s).row));
    const weights = list => list.map(n => pinned(n) ? 1e3 : 1);
    for (let c = 1; c <= maxCol + 1; c++) {
      layers[c] = stableSort(layers[c], wantL);
      place(layers[c], layers[c].map(wantL), weights(layers[c]));
    }
    for (let c = maxCol; c >= 1; c--) {
      const key = n => pinned(n) ? n.q.row : n.succ.length ? mean(n.succ.map(s => s.row)) : n.row;
      layers[c] = stableSort(layers[c], key);
      place(layers[c], layers[c].map(key), weights(layers[c]));
    }
    for (let c = 1; c <= maxCol + 1; c++) {
      if (c === maxCol + 1) layers[c] = stableSort(layers[c], wantL);
      place(layers[c], layers[c].map(wantL), weights(layers[c]));
    }
    const lo = Math.min(...[...N.values()].map(n => n.row));
    for (const n of N.values()) n.row -= lo;
    return { N, layers, maxCol, maxRow: Math.max(...[...N.values()].map(n => n.row)) };
  }

  /* gate bodies in a unit box (x right, y down), scaled to u px */
  function gateBody(b, x, y, u) {
    const p = (a, c) => n2(x + a * u) + "," + n2(y + c * u);
    if (b === "and") return `M${p(0, 0)} H${n2(x + 0.5 * u)} A${n2(u / 2)},${n2(u / 2)} 0 0 1 ${p(0.5, 1)} H${n2(x)} Z`;
    if (b === "not") return `M${p(0, 0.15)} L${p(0.75, 0.5)} L${p(0, 0.85)} Z`;
    const or = `M${p(0, 0)} Q${p(0.6, 0)} ${p(1, 0.5)} Q${p(0.6, 1)} ${p(0, 1)} Q${p(0.25, 0.5)} ${p(0, 0)} Z`;
    return b === "xor" ? or + ` M${p(-0.15, 0)} Q${p(0.1, 0.5)} ${p(-0.15, 1)}` : or;
  }
  /* where an input wire stops, as a fraction of u from the body's left edge (OR family: on the back curve) */
  const pinStop = (b, t) => b === "or" ? 0.5 * t * (1 - t) : b === "xor" ? -0.15 + 0.5 * t * (1 - t) : 0;
  const texName = s => /^[A-Za-z]$/.test(s) ? `$${s}$` : /^[A-Za-z]_?\d+$/.test(s) ? `$${s[0]}_{${s.replace(/^[A-Za-z]_?/, "")}}$` : s;

  function circuit(g) {
    const L = circuitLayout(g), { N, layers, maxCol } = L;
    return (W, pad, k) => {
      const span = 4 + 2.6 * (maxCol - 1), avail = W - pad.l - pad.r;
      const u = Math.min(40, avail / span), RP = 1.4 * u, br = Math.max(0.09 * u, 3);
      const x0 = pad.l + Math.max(0, (avail - span * u) / 2);
      const colL = c => c === 0 ? x0 : x0 + 1.6 * u + (Math.min(c, maxCol) - 1) * 2.6 * u + (c > maxCol ? 2.1 * u : 0);
      const Y = r => pad.t + u / 2 + r * RP;
      const H = Math.round(Y(L.maxRow) + u / 2 + pad.b);
      const ink = col("ink");
      /* geometry: every node gets an out point; gates and dummies get in pins */
      const out = new Map(), pins = new Map();
      for (const n of N.values()) {
        const x = colL(n.col), y = Y(n.row);
        if (n.kind === "in") out.set(n.id, [x, y]);
        else if (n.kind === "dummy") { pins.set(n.id, [[x, y, n.src[0]]]); out.set(n.id, [x + 1.2 * u, y]); }
        else if (n.kind === "out") pins.set(n.id, [[x, y, n.src[0]]]);
        else {
          const srcs = n.op.one ? n.src : stableSort(n.src, s => N.get(s).row), m = srcs.length;   // multi-input ops commute: sort pins by source height
          pins.set(n.id, srcs.map((s, i) => { const t = (i + 1) / (m + 1); return [x + pinStop(n.op.b, t) * u, y - u / 2 + t * u, s]; }));
          out.set(n.id, [x + ((n.op.b === "not" ? 0.75 : 1) * u) + (n.op.inv ? 2 * br : 0), y]);
        }
      }
      let wires = "", dots = "";
      for (let c = 1; c <= maxCol + 1; c++) {
        const nets = new Map();   // source id -> target pins in column c
        for (const n of layers[c]) for (const [px, py, s] of pins.get(n.id)) nets.set(s, (nets.get(s) || []).concat([[px, py]]));
        const gl = colL(c - 1) + (c === 1 ? 0 : 1.2 * u) + 4, gr = colL(c) - (c > maxCol ? 0 : 0.15 * u) - 4;
        const straight = [], routed = [];
        for (const [s, ts] of nets) {
          const [sx, sy] = out.get(s);
          if (ts.length === 1 && Math.abs(ts[0][1] - sy) < 0.5) straight.push([sx, sy, ts[0][0]]);
          else routed.push({ sx, sy, ts, lo: Math.min(sy, ...ts.map(t => t[1])), hi: Math.max(sy, ...ts.map(t => t[1])) });
        }
        for (const [sx, sy, tx] of straight) wires += `M${n2(sx)} ${n2(sy)}H${n2(tx)}`;
        /* one vertical track per routed net, ~6px apart; try orders of the tracks, keep the one with the fewest crossings */
        const m = routed.length, step = m > 1 ? Math.min(6, (gr - gl) / (m - 1)) : 0, mid = (gl + gr) / 2;
        const xs = i => mid + (i - (m - 1) / 2) * step;
        const cross = ord => {
          let n = 0;
          ord.forEach((a, i) => ord.forEach((b, j) => {
            if (i === j) return;
            const xa = xs(i), xb = xs(j), hs = [[b.sx, xb, b.sy], ...b.ts.map(t => [xb, t[0], t[1]])];
            for (const [h0, h1, hy] of hs) if (xa > Math.min(h0, h1) + 0.1 && xa < Math.max(h0, h1) - 0.1 && hy > a.lo + 0.1 && hy < a.hi - 0.1) n++;
          }));
          return n;
        };
        const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x, ...p]));
        const asc = stableSort(routed, r => r.sy);
        let best = asc, bestN = cross(asc);
        if (m <= 6) for (const p of perms(asc)) { const n = cross(p); if (n < bestN) { best = p; bestN = n; } }
        best.forEach((r, i) => {
          const x = xs(i);
          wires += `M${n2(r.sx)} ${n2(r.sy)}H${n2(x)}M${n2(x)} ${n2(r.lo)}V${n2(r.hi)}`;
          for (const [tx, ty] of r.ts) wires += `M${n2(x)} ${n2(ty)}H${n2(tx)}`;
          /* junction dot wherever 3+ segments meet on the trunk */
          for (const y of new Set([r.sy, ...r.ts.map(t => t[1])])) {
            const segs = (Math.abs(y - r.sy) < 0.5 ? 1 : 0) + r.ts.filter(t => Math.abs(t[1] - y) < 0.5).length + (y > r.lo + 0.5 ? 1 : 0) + (y < r.hi - 0.5 ? 1 : 0);
            if (segs >= 3) dots += `<circle cx="${n2(x)}" cy="${n2(y)}" r="3" style="fill:${ink}"/>`;
          }
        });
      }
      let bodies = "";
      for (const n of N.values()) {
        const x = colL(n.col), y = Y(n.row);
        if (n.kind === "dummy") wires += `M${n2(x)} ${n2(y)}H${n2(x + 1.2 * u)}`;
        else if (n.kind === "out") {
          const e = x + 0.3 * u; wires += `M${n2(x)} ${n2(y)}H${n2(e)}`;
          const src = N.get(n.o.from);
          k.label(n.o.label || (src.kind === "gate" && src.q.label) || texName(n.o.from), [e, y], "e", "c1");
        } else if (n.kind === "in") {
          const v = n.value === 0 || n.value === 1 ? `<span style="color:var(--c2);font-size:0.8em;margin-left:0.3em">= ${n.value}</span>` : "";
          k.label(tex(texName(n.id)) + v, [x, y], "w", "ink", "", true);
        } else {
          const top = y - u / 2, bx = x + (n.op.b === "not" ? 0.75 : 1) * u;
          let s = `<path d="${gateBody(n.op.b, x, top, u)}" style="fill:var(--bg, var(--body));stroke:${ink}" stroke-width="${SW.out}"/>`;
          if (n.op.inv) s += `<circle cx="${n2(bx + br)}" cy="${n2(y)}" r="${n2(br)}" style="fill:var(--bg, var(--body));stroke:${ink}" stroke-width="${SW.out}"/>`;
          bodies += `<g data-gate="${esc(n.id)}" data-op="${esc(n.q.op)}">${s}</g>`;
          if (n.q.label) k.label(n.q.label, [x + 0.5 * u, top], "n", "", "tick");
        }
      }
      const svg = `<path d="${wires}" fill="none" style="stroke:${ink}" stroke-width="${SW.con}"/>` + bodies + dots;
      return { svg, H };
    };
  }

// == §network ==
  /* ---- kind: network (graph theory: vertices + edges, SCHEMA.md). World positions from the layout (circle, tree, free),
     fit 1:1 like a scene. Parallel edges bow apart, loops hang off the node away from the centre.
     Throws on a bad network (the caller then shows alt). ---- */
  function networkLayout(g) {
    const fail = m => { throw new Error("network: " + m); };
    const nodes = (g.nodes || []).map(n => typeof n === "string" ? { id: n } : n), edges = g.edges || [];
    if (!nodes.length) fail("needs nodes");
    const ids = new Map(nodes.map((n, i) => [n.id, i]));
    if (ids.size < nodes.length) fail("repeated node id");
    for (const e of edges) for (const s of [e.from, e.to]) if (!ids.has(s)) fail("unknown node " + s);
    const layout = g.layout || "circle", n = nodes.length;
    let at;
    if (layout === "free") {
      if (nodes.some(v => !v.at)) fail("free layout: every node needs at");
      at = nodes.map(v => v.at);
    } else if (layout === "tree") {
      if (!ids.has(g.root)) fail("tree layout: root is not a node");
      const kids = new Map(nodes.map(v => [v.id, []])), depth = new Map([[g.root, 0]]), q = [g.root];
      while (q.length) {
        const u = q.shift();
        for (const e of edges) {
          const v = e.from === u ? e.to : e.to === u ? e.from : null;
          if (v != null && !depth.has(v)) { depth.set(v, depth.get(u) + 1); kids.get(u).push(v); q.push(v); }
        }
      }
      if (depth.size < n) fail("tree layout: not every node hangs off the root");
      const x = new Map();
      let leaf = 0;
      const place = u => { const c = kids.get(u); c.forEach(place); x.set(u, c.length ? mean(c.map(v => x.get(v))) : leaf++); };
      place(g.root);
      at = nodes.map(v => [x.get(v.id), -depth.get(v.id)]);
    } else {
      const a0 = n === 2 ? 180 : 90;   // K2 lies flat; otherwise start at the top, clockwise
      at = n === 1 ? [[0, 0]] : nodes.map((_, i) => [Math.cos((a0 - 360 * i / n) * deg), Math.sin((a0 - 360 * i / n) * deg)]);
    }
    return { nodes, edges, at, ids };
  }

  function network(g) {
    const L = networkLayout(g), { nodes, edges, ids } = L, dir = !!g.directed;
    const hasLoop = edges.some(e => e.from === e.to);
    return (W, pad, k) => {
      const R = 14, AH = 9, E = R + (hasLoop ? 2 * R : 0) + 2;   // node radius, arrowhead length, room for loops
      const xs = L.at.map(p => p[0]), ys = L.at.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const maxH = Math.min(320, 0.9 * W), maxW = Math.min(W, 560);
      const pl = pad.l + E, pr = pad.r + E, pt = pad.t + E, pb = pad.b + E;
      const s = Math.min((maxW - pl - pr) / (x1 - x0 || 1), (maxH - pt - pb) / (y1 - y0 || 1));
      const ox = pl + ((W - pl - pr) - (x1 - x0) * s) / 2;
      const H = Math.round((y1 - y0) * s + pt + pb);
      const X = L.at.map(p => [ox + (p[0] - x0) * s, pt + (y1 - p[1]) * s]);
      const cen = [mean(X.map(p => p[0])), mean(X.map(p => p[1]))];
      const pos = id => X[ids.get(id)];
      const head = (tip, from, st) => {
        const [ux, uy] = norm(tip[0] - from[0], tip[1] - from[1]), b = [tip[0] - AH * ux, tip[1] - AH * uy], w = 0.38 * AH;
        return `<polygon points="${P([tip, [b[0] - w * uy, b[1] + w * ux], [b[0] + w * uy, b[1] - w * ux]])}" style="fill:${st};stroke:${st}" stroke-width="1"/>`;
      };
      const tag = e => e.label ?? (typeof e.w === "number" ? String(e.w) : null);
      /* group edges by unordered pair: m edges between the same two nodes bow out symmetrically */
      const groups = new Map(), loops = new Map();
      for (const e of edges) {
        if (e.from === e.to) { loops.set(e.from, (loops.get(e.from) || []).concat([e])); continue; }
        const key = ids.get(e.from) < ids.get(e.to) ? e.from + "\u0000" + e.to : e.to + "\u0000" + e.from;
        groups.set(key, (groups.get(key) || []).concat([e]));
      }
      let svg = "";
      for (const [key, es] of groups) {
        const [lo, hi] = key.split("\u0000").map(pos), [ux, uy] = norm(hi[0] - lo[0], hi[1] - lo[1]);
        let nx = -uy, ny = ux;   // one normal per pair (lo -> hi), so the bows of a group never cross
        const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
        es.forEach((e, i) => {
          LAY = layerOf(e);
          const bend = (i - (es.length - 1) / 2) * 1.6 * R, a = pos(e.from), b = pos(e.to), st = col(e.color);
          const c = [mid[0] + 2 * bend * nx, mid[1] + 2 * bend * ny];   // quadratic control: the curve peaks at bend
          const [sx, sy] = norm(c[0] - a[0], c[1] - a[1]), [tx, ty] = norm(b[0] - c[0], b[1] - c[1]);
          const p0 = [a[0] + R * sx, a[1] + R * sy], tip = [b[0] - R * tx, b[1] - R * ty];
          const p1 = dir ? [tip[0] - 0.6 * AH * tx, tip[1] - 0.6 * AH * ty] : tip;
          svg += lyr(LAY, `<g data-edge="${esc(e.from)}-${esc(e.to)}"><path d="M${n2(p0[0])} ${n2(p0[1])}Q${n2(c[0])} ${n2(c[1])} ${n2(p1[0])} ${n2(p1[1])}" fill="none" style="stroke:${st}" stroke-width="${SW.out}"${e.dash ? ` stroke-dasharray="${DASH.asym}"` : ""}/>${dir ? head(tip, c, st) : ""}</g>`);
          const t = tag(e);
          if (t != null) {
            const peak = [mid[0] + bend * nx, mid[1] + bend * ny];
            let [lx, ly] = bend ? norm(bend * nx, bend * ny) : [nx, ny];
            if (!bend && (peak[0] - cen[0]) * lx + (peak[1] - cen[1]) * ly < 0) { lx = -lx; ly = -ly; }   // straight edge: tag on the outer side
            k.label(t, peak, dirAnchor(lx, ly), e.color);
          }
          LAY = 1;
        });
      }
      for (const [id, es] of loops) {
        const c = pos(id), [dx, dy] = Math.hypot(c[0] - cen[0], c[1] - cen[1]) < 1 ? [0, -1] : norm(c[0] - cen[0], c[1] - cen[1]);
        const th = Math.atan2(dy, dx), u = a => [Math.cos(th + a), Math.sin(th + a)];
        es.forEach((e, j) => {
          /* a circle through two points on the node rim, centre pushed outward; nested loops grow */
          LAY = layerOf(e);
          const rl = 0.75 * R * (1 + 0.5 * j), st = col(e.color), at = (r, a) => [c[0] + r * u(a)[0], c[1] + r * u(a)[1]];
          const p0 = at(R, -0.5), tip = at(R, 0.5), Q = at(R * Math.cos(0.5) + Math.sqrt(rl * rl - (R * Math.sin(0.5)) ** 2), 0);
          let [tx, ty] = [-(tip[1] - Q[1]), tip[0] - Q[0]];
          if (tx * (c[0] - tip[0]) + ty * (c[1] - tip[1]) < 0) { tx = -tx; ty = -ty; }   // tangent at the tip, heading into the node
          svg += lyr(LAY, `<g data-edge="${esc(id)}-${esc(id)}"><path d="M${n2(p0[0])} ${n2(p0[1])}A${n2(rl)} ${n2(rl)} 0 1 1 ${n2(tip[0])} ${n2(tip[1])}" fill="none" style="stroke:${st}" stroke-width="${SW.out}"${e.dash ? ` stroke-dasharray="${DASH.asym}"` : ""}/>${dir ? head(tip, [tip[0] - tx, tip[1] - ty], st) : ""}</g>`);
          const t = tag(e);
          if (t != null) k.label(t, [Q[0] + rl * dx, Q[1] + rl * dy], dirAnchor(dx, dy), e.color);
          LAY = 1;
        });
      }
      nodes.forEach((v, i) => {
        const [x, y] = X[i], st = col(v.color);
        LAY = layerOf(v);
        svg += lyr(LAY, `<g data-node="${esc(v.id)}"><circle cx="${n2(x)}" cy="${n2(y)}" r="${R}" style="fill:var(--body);stroke:${st}" stroke-width="${SW.out}"/>` +
          (v.color ? `<circle cx="${n2(x)}" cy="${n2(y)}" r="${R}" style="fill:${st}" fill-opacity="${FILL}"/>` : "") + "</g>");
        k.label(v.label || texName(v.id), [x, y], "c", v.color);
        LAY = 1;
      });
      return { svg, H };
    };
  }

// == §entry ==
  function prep(block) {
    if (block.kind === "network") {
      const g = structuredClone(block);
      g.nodes = g.nodes.map(v => typeof v === "object" && v.at ? { ...v, at: numify(v.at, "at") } : v);
      return g;
    }
    if (block.kind === "circuit") return structuredClone(block);   // names like "a" are not math.js numbers
    const g = {};
    for (const k in block) g[k] = k === "marks" ? block.marks.map(m => prepMark(m, block.kind)) : numify(block[k], k);
    return g;
  }

  function render(el, block) {
    const tierWas = TIER;
    TIER = 1;                                          // FIG-DRAW-IN: never inherit the previous figure's tier (bars() ends at 0)
    try {
      if (typeof math === "undefined") { el.textContent = block.alt || ""; el.classList.add("fig-off"); return; }
      if (!el._g) el._g = prep(block);
      if (el.dataset.figDegraded) { el.classList.remove("fig-off", "fig-alt"); delete el.dataset.figDegraded; el.style.display = ""; el.removeAttribute("aria-hidden"); }   // a redraw starts clean
      const g = el._g;
      const build = g.kind === "scene" ? scene(g) : g.kind === "bars" ? bars(g) : g.kind === "circuit" ? circuit(g) : g.kind === "network" ? network(g) : cartesian(g);
      el.style.maxWidth = ""; el.style.marginInline = "";
      mount(el, build);
      /* phones: a figure never takes more than 28svh, so the first choice peeks above the fold (docs/design/STYLE.md "Question box height").
         Redrawn narrower and centred (not scaled), so labels keep their size and sit where they were placed; never below 60% of the width. */
      const cap = window.matchMedia && matchMedia("(max-width: 34rem)").matches ? 0.28 * innerHeight : 0, W0 = el.clientWidth;
      for (let i = 0; i < 2 && cap && W0; i++) {
        const H = parseFloat(el.style.height);
        if (!(H > cap + 1)) break;
        const w = Math.max(0.6 * W0, Math.floor((el.clientWidth || W0) * cap / H));
        if (w >= el.clientWidth) break;
        el.style.maxWidth = w + "px"; el.style.marginInline = "auto";
        mount(el, build);
      }
      const fc = figFindings(el, build) || { codes: [], warn: [] }, degraded = fc.codes.length > 0;
      if (degraded) degrade(el, block);
      figReport(el, [...fc.codes, ...fc.warn], build.fixed || [], degraded);
    } finally { TIER = tierWas; }
  }

  root.Graph = { render, tex, fix };
})(window);
