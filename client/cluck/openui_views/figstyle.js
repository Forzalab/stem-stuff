// figstyle.js — A7 figure style base helpers (standalone; gallery and future figure components).
// Units: 20 viewBox units = 1rem. Type sizes and stroke widths are unitless SVG presentation attributes.
// Roles are strings such as "tone=c1 layer=2"; colours live only in figstyle.css tokens.

const SVG_NS = "http://www.w3.org/2000/svg";

export const UNIT = 20;
export const TYPE = Object.freeze({ tick: 16, base: 20, h1: 25, h2: 31, h3: 39, h4: 49 });
// chain / drop = the two Wardley lines of the v6 mock: solid 2, dotted 1.
export const STROKE = Object.freeze({ guide: 1.875, connector: 3.125, lit: 3.75, chain: 2, drop: 1 });
const DASH = Object.freeze({ guide: "0.1 6.5", drop: "1 7" });
// Same 14 role names as views.js TONES (AUTO_HUES = sky, amber, orange, violet, pink, cyan).
export const TONES = Object.freeze([
  "ink", "muted", "c1", "c2", "c3", "ok", "bad", "mark",
  "sky", "amber", "orange", "violet", "pink", "cyan",
]);

const TYPE_VALUES = Object.freeze(Object.values(TYPE));
const WEIGHTS = new Set([530, 700]);
const ANCHORS = new Set(["start", "middle", "end"]);
const LAYERS = new Set([1, 2, 3]);
const EDGE_KINDS = new Set(Object.keys(STROKE));
const SHAPES = new Set(["rect", "square", "pill"]);
const FACES = new Set(["text", "diagram"]);

function badValue(message) {
  return Object.assign(new Error(message), { code: "bad-value" });
}

function requireNumber(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) throw badValue(`${name} must be a finite number`);
  return value;
}

function resolveType(size) {
  if (typeof size === "number") {
    if (!TYPE_VALUES.includes(size)) throw badValue(`type size ${String(size).slice(0, 12)}`);
    return size;
  }
  if (typeof size === "string" && Object.prototype.hasOwnProperty.call(TYPE, size)) return TYPE[size];
  throw badValue(`type size ${String(size).slice(0, 12)}`);
}

function validateRole(tone, layer) {
  if (tone != null && tone !== "" && !TONES.includes(tone)) throw badValue(`tone ${String(tone).slice(0, 12)}`);
  const n = Number(layer);
  if (!LAYERS.has(n)) throw badValue(`layer ${String(layer).slice(0, 12)}`);
  return { tone: tone ? String(tone) : null, layer: n };
}

/** Parse a role string ("tone=c1 layer=2") into { tone, layer } with validation. */
export function parseRole(role = "") {
  if (role && typeof role === "object") return validateRole(role.tone ?? null, role.layer ?? 1);
  const text = String(role ?? "").trim();
  let tone = null;
  let layer = 1;
  if (text) {
    for (const token of text.split(/[\s,;]+/).filter(Boolean)) {
      const at = token.indexOf("=");
      if (at <= 0) throw badValue(`role token ${token.slice(0, 12)}`);
      const key = token.slice(0, at);
      const value = token.slice(at + 1);
      if (key === "tone") {
        if (!TONES.includes(value)) throw badValue(`tone ${value.slice(0, 12)}`);
        tone = value;
      } else if (key === "layer") {
        const n = Number(value);
        if (!LAYERS.has(n)) throw badValue(`layer ${value.slice(0, 12)}`);
        layer = n;
      } else {
        throw badValue(`role key ${key.slice(0, 12)}`);
      }
    }
  }
  return validateRole(tone, layer);
}

/** Role classes like views.js lyc: " tn-<hue>" plus " ly2"/" ly3" when layer > 1. */
export function roleClasses(tone, layer = 1) {
  if (tone && typeof tone === "object") {
    layer = tone.layer ?? 1;
    tone = tone.tone ?? null;
  }
  const parsed = validateRole(tone, layer);
  return (parsed.tone ? ` tn-${parsed.tone}` : "") + (parsed.layer > 1 ? ` ly${parsed.layer}` : "");
}

function withRole(base, role) {
  return `${base}${roleClasses(parseRole(role))}`.trim();
}

/** The role as a data attribute ("tone=c1 layer=1") on the mark itself, so the drawn SVG carries its tone. */
function roleData(role) {
  const { tone, layer } = parseRole(role);
  if (tone) return `tone=${tone} layer=${layer}`;
  return layer > 1 ? `layer=${layer}` : null;
}

/** Build an SVG root: viewBox only (no width/height attrs), role img and aria-label. */
export function figSvg(doc, spec = {}) {
  const vbW = requireNumber(spec.vbW, "vbW");
  const vbH = requireNumber(spec.vbH, "vbH");
  if (vbW <= 0 || vbH <= 0) throw badValue("viewBox must be positive");
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${vbW} ${vbH}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", String(spec.title || "Figure"));
  const children = Array.isArray(spec.children) ? spec.children : [];
  for (const child of children.flat(Infinity)) {
    if (child) svg.appendChild(child);
  }
  return svg;
}

/** Text label; size is a TYPE key or number, written as a unitless font-size attribute.
    face "diagram" = mock text: Space Grotesk, y is the baseline, slightly tight from base size up. rotate = degrees around (x, y). */
export function label(doc, spec = {}) {
  const units = resolveType(spec.size ?? "base");
  const weight = spec.weight ?? 530;
  if (!WEIGHTS.has(weight)) throw badValue(`weight ${String(weight).slice(0, 12)}`);
  const anchor = spec.anchor ?? "middle";
  if (!ANCHORS.has(anchor)) throw badValue(`anchor ${String(anchor).slice(0, 12)}`);
  const face = spec.face ?? "text";
  if (!FACES.has(face)) throw badValue(`face ${String(face).slice(0, 12)}`);
  const mock = face === "diagram";
  const textEl = doc.createElementNS(SVG_NS, "text");
  textEl.setAttribute("class", withRole(`fig2-txt${mock ? " fig2-dia" : ""}${spec.knock ? " fig2-knock" : ""}`, spec.role));
  const dataRole = roleData(spec.role);
  if (dataRole) textEl.setAttribute("data-role", dataRole);
  const x = requireNumber(spec.x ?? 0, "x");
  const y = requireNumber(spec.y ?? 0, "y");
  const turn = requireNumber(spec.rotate ?? 0, "rotate");
  textEl.setAttribute("x", String(turn ? 0 : x));
  textEl.setAttribute("y", String(turn ? 0 : y));
  if (turn) textEl.setAttribute("transform", `translate(${x} ${y}) rotate(${turn})`);
  textEl.setAttribute("font-size", String(units));
  textEl.setAttribute("font-weight", String(weight));
  textEl.setAttribute("text-anchor", anchor);
  if (!mock) textEl.setAttribute("dominant-baseline", "central");
  else if (units >= TYPE.base) textEl.setAttribute("letter-spacing", "-0.014em");
  textEl.textContent = String(spec.text ?? "");
  return textEl;
}

/** Filled rounded rect node with centred label; rx = 0.6 x label units by default. */
export function node(doc, spec = {}) {
  const x = requireNumber(spec.x, "x");
  const y = requireNumber(spec.y, "y");
  const w = requireNumber(spec.w, "w");
  const h = requireNumber(spec.h, "h");
  const shape = spec.shape ?? "rect";
  if (!SHAPES.has(shape)) throw badValue(`shape ${String(shape).slice(0, 12)}`);
  const parsed = parseRole(spec.role);
  const labelUnits = resolveType(spec.labelSize ?? "base");
  const weight = spec.labelWeight ?? (parsed.tone === "c1" ? 700 : 530);
  if (!WEIGHTS.has(weight)) throw badValue(`weight ${String(weight).slice(0, 12)}`);
  const rxValue = spec.rx ?? (shape === "square" ? 0 : shape === "pill" ? h / 2 : 0.6 * labelUnits);
  const group = doc.createElementNS(SVG_NS, "g");
  group.setAttribute("class", withRole(`fig2-mark fig2-node fig2-node-${shape}`, spec.role));
  const dataRole = roleData(spec.role);
  if (dataRole) group.setAttribute("data-role", dataRole);
  const rect = doc.createElementNS(SVG_NS, "rect");
  rect.setAttribute("class", "fig2-node-fill");
  rect.setAttribute("x", String(x));
  rect.setAttribute("y", String(y));
  rect.setAttribute("width", String(w));
  rect.setAttribute("height", String(h));
  rect.setAttribute("rx", String(rxValue));
  group.appendChild(rect);
  if (spec.label != null && String(spec.label) !== "") {
    group.appendChild(label(doc, {
      x: x + w / 2, y: y + h / 2, text: spec.label,
      size: labelUnits, weight, anchor: "middle", knock: true,
    }));
  }
  return group;
}

/** Bead: a filled dot with a hole in the page ground (hole = 0.36 of the radius); no box, no label of its own. */
export function bead(doc, spec = {}) {
  const cx = requireNumber(spec.x, "x");
  const cy = requireNumber(spec.y, "y");
  const r = requireNumber(spec.r, "r");
  const group = doc.createElementNS(SVG_NS, "g");
  group.setAttribute("class", withRole("fig2-mark fig2-bead", spec.role));
  const dataRole = roleData(spec.role);
  if (dataRole) group.setAttribute("data-role", dataRole);
  for (const [cls, radius] of [["fig2-bead-fill", r], ["fig2-bead-hole", r * 0.36]]) {
    const dot = doc.createElementNS(SVG_NS, "circle");
    dot.setAttribute("class", cls);
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", String(+radius.toFixed(2)));
    group.appendChild(dot);
  }
  return group;
}

/** Filled diamond with centred label; neutral fill by default, role classes supported. */
export function diamond(doc, spec = {}) {
  const cx = requireNumber(spec.cx, "cx");
  const cy = requireNumber(spec.cy, "cy");
  const w = requireNumber(spec.w, "w");
  const h = requireNumber(spec.h, "h");
  const parsed = parseRole(spec.role);
  const labelUnits = resolveType(spec.labelSize ?? "base");
  const weight = spec.labelWeight ?? (parsed.tone === "c1" ? 700 : 530);
  if (!WEIGHTS.has(weight)) throw badValue(`weight ${String(weight).slice(0, 12)}`);
  const group = doc.createElementNS(SVG_NS, "g");
  group.setAttribute("class", withRole("fig2-mark fig2-diamond", spec.role));
  const dataRole = roleData(spec.role);
  if (dataRole) group.setAttribute("data-role", dataRole);
  const poly = doc.createElementNS(SVG_NS, "polygon");
  poly.setAttribute("class", "fig2-diamond-fill");
  poly.setAttribute("points", [
    `${cx},${cy - h / 2}`,
    `${cx + w / 2},${cy}`,
    `${cx},${cy + h / 2}`,
    `${cx - w / 2},${cy}`,
  ].join(" "));
  group.appendChild(poly);
  if (spec.label != null && String(spec.label) !== "") {
    group.appendChild(label(doc, {
      x: cx, y: cy, text: spec.label,
      size: labelUnits, weight, anchor: "middle", knock: true,
    }));
  }
  return group;
}

/** Connector, lit edge, guide, chain or drop: stroke-width is a unitless SVG attribute from STROKE. */
export function edge(doc, spec = {}) {
  const x1 = requireNumber(spec.x1, "x1");
  const y1 = requireNumber(spec.y1, "y1");
  const x2 = requireNumber(spec.x2, "x2");
  const y2 = requireNumber(spec.y2, "y2");
  const kind = spec.kind ?? "connector";
  if (!EDGE_KINDS.has(kind)) throw badValue(`edge kind ${String(kind).slice(0, 12)}`);
  const group = doc.createElementNS(SVG_NS, "g");
  group.setAttribute("class", withRole("fig2-mark fig2-edge-group", spec.role));
  const dataRole = roleData(spec.role);
  if (dataRole) group.setAttribute("data-role", dataRole);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 0 ? dx / dist : 0;
  const uy = dist > 0 ? dy / dist : 0;
  let lineX2 = x2;
  let lineY2 = y2;
  let head = null;
  if (spec.arrow) {
    const length = Math.min(requireNumber(spec.arrowLength ?? 11, "arrowLength"), dist * 0.6);
    const halfWidth = requireNumber(spec.arrowWidth ?? 5.5, "arrowWidth");
    const bx = x2 - ux * length;
    const by = y2 - uy * length;
    head = { tipX: x2, tipY: y2, bx, by, nx: -uy, ny: ux, halfWidth: halfWidth };
    lineX2 = bx;
    lineY2 = by;
  }
  const line = doc.createElementNS(SVG_NS, "line");
  line.setAttribute("class", `fig2-edge fig2-edge-${kind}`);
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(lineX2));
  line.setAttribute("y2", String(lineY2));
  line.setAttribute("stroke-width", String(STROKE[kind]));
  line.setAttribute("stroke-linecap", "round");
  line.setAttribute("stroke-linejoin", "round");
  if (DASH[kind] && spec.dashed !== false) {
    line.setAttribute("stroke-dasharray", String(spec.dash ?? DASH[kind]));
  }
  group.appendChild(line);
  if (head) {
    const arrow = doc.createElementNS(SVG_NS, "polygon");
    arrow.setAttribute("class", "fig2-arrow");
    arrow.setAttribute("points", [
      `${head.tipX},${head.tipY}`,
      `${head.bx + head.nx * head.halfWidth},${head.by + head.ny * head.halfWidth}`,
      `${head.bx - head.nx * head.halfWidth},${head.by - head.ny * head.halfWidth}`,
    ].join(" "));
    group.appendChild(arrow);
  }
  if (spec.label != null && String(spec.label) !== "") {
    const lx = requireNumber(spec.labelX ?? spec.lx ?? (x1 + x2) / 2, "labelX");
    const ly = requireNumber(spec.labelY ?? spec.ly ?? (y1 + y2) / 2, "labelY");
    const anchor = spec.labelAnchor ?? spec.anchor ?? "middle";
    group.appendChild(label(doc, {
      x: lx, y: ly, text: spec.label,
      size: "tick", weight: spec.labelWeight ?? 530, anchor,
    }));
  }
  return group;
}

/** Build .fig2-card > .fig2-scroll > .fig2-fig > svg and set unitless --fig2-vbw. */
export function figure(doc, spec = {}) {
  const vbW = requireNumber(spec.vbW, "vbW");
  const vbH = requireNumber(spec.vbH, "vbH");
  const svg = spec.svg ?? figSvg(doc, { vbW, vbH, title: spec.title, children: spec.children });
  const card = doc.createElement("figure");
  card.setAttribute("class", "fig2-card");
  if (spec.id) card.setAttribute("data-figure", String(spec.id));
  const scroll = doc.createElement("div");
  scroll.setAttribute("class", "fig2-scroll");
  const fig = doc.createElement("div");
  fig.setAttribute("class", "fig2-fig");
  fig.style.setProperty("--fig2-vbw", String(vbW));
  fig.appendChild(svg);
  scroll.appendChild(fig);
  card.appendChild(scroll);
  return { card, scroll, fig, svg };
}

/** Count marks whose role resolves to the ONE amber tone (c1), from a DOM node or fixture spec. */
export function countAmber(input) {
  if (!input) return 0;
  if (typeof input.querySelectorAll === "function") {
    let count = input.querySelectorAll(".tn-c1").length;
    if (input.classList && input.classList.contains("tn-c1")) count += 1;
    return count;
  }
  let count = 0;
  const visit = (item) => {
    if (!item) return;
    if (Array.isArray(item)) {
      for (const part of item) visit(part);
      return;
    }
    if (typeof item === "string") {
      if (parseRole(item).tone === "c1") count += 1;
      return;
    }
    if (typeof item === "object") {
      if (item.role != null && parseRole(item.role).tone === "c1") count += 1;
      if (Array.isArray(item.elements)) visit(item.elements);
      if (Array.isArray(item.children)) visit(item.children);
      if (Array.isArray(item.figures)) visit(item.figures);
    }
  };
  visit(input);
  return count;
}
