// kind-flow.js — flowchart TD drawing, v6 Agent flow marks (page 06) on the shared layout. Text nodes only; null = alt fallback.
import { layout, E, nodeTexts, edgeText } from "./kind-layout.js";
export default function drawFlow(data, host, emphasis) {
  const scene = layout(data, "flowchart", emphasis); if (!scene) return null;
  const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${scene.w} ${scene.h}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  for (const e of scene.edges) {
    const g = E(doc, "g", { class: "kf-edge-g" }), attrs = { class: "kf-edge", d: e.d, "stroke-width": e.style === "thick" ? 4 : 2 };
    if (e.style === "dotted") attrs["stroke-dasharray"] = "2 9";
    g.appendChild(E(doc, "path", attrs));
    if (e.arrow !== false) {
      const { x, y, ux, uy } = e.head, nx = -uy, ny = ux, ax = x - ux * 8 + nx * 5.5, ay = y - uy * 8 + ny * 5.5, bx = x - ux * 8 - nx * 5.5, by = y - uy * 8 - ny * 5.5;
      g.appendChild(E(doc, "path", { class: "kf-head open", d: `M${ax.toFixed(2)} ${ay.toFixed(2)} L${x.toFixed(2)} ${y.toFixed(2)} L${bx.toFixed(2)} ${by.toFixed(2)}`, "stroke-width": e.style === "thick" ? 4 : 2 }));
    }
    for (const t of edgeText(doc, e)) g.appendChild(t);
    svg.appendChild(g);
  }
  for (const n of scene.nodes) {
    const lit = n.id === scene.litId, fill = lit ? "lit" : n.shape === "diamond" ? "given" : "plain", g = E(doc, "g", { class: "kf-node" + (lit ? " lit" : "") });
    const l = n.cx - n.w / 2, t = n.cy - n.h / 2;
    g.appendChild(n.shape === "diamond" ? E(doc, "polygon", { class: `kf-shape ${fill}`, points: `${n.cx},${t} ${l + n.w},${n.cy} ${n.cx},${t + n.h} ${l},${n.cy}` })
      : n.shape === "circle" ? E(doc, "circle", { class: `kf-shape ${fill}`, cx: n.cx, cy: n.cy, r: n.w / 2 })
      : E(doc, "rect", { class: `kf-shape ${fill}`, x: l, y: t, width: n.w, height: n.h, rx: n.r }));
    for (const tx of nodeTexts(doc, n, lit, fill !== "plain")) g.appendChild(tx);
    svg.appendChild(g);
  }
  svg._figW = scene.w; return svg;
}
