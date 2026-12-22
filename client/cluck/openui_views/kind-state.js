// kind-state.js — state drawing, v4 grammar (page 06): start/end marks, filled nodes, filled arrow heads; null = alt fallback.
import { layout, E, nodeTexts, edgeText } from "./kind-layout.js";
export default function drawState(data, host, emphasis) {
  const scene = layout(data, "state", emphasis); if (!scene) return null;
  const doc = host.ownerDocument, svg = E(doc, "svg", { viewBox: `0 0 ${scene.w} ${scene.h}`, "aria-hidden": "true", focusable: "false", class: "kf-svg" });
  for (const e of scene.edges) {
    const g = E(doc, "g", { class: "kf-edge-g" });
    g.appendChild(E(doc, "path", { class: "kf-edge", d: e.d, "stroke-width": 3 }));
    const { x, y, ux, uy } = e.head, nx = -uy, ny = ux, bx = x - ux * 11, by = y - uy * 11;
    g.appendChild(E(doc, "polygon", { class: "kf-head", points: `${x.toFixed(2)},${y.toFixed(2)} ${(bx + nx * 6).toFixed(2)},${(by + ny * 6).toFixed(2)} ${(bx - nx * 6).toFixed(2)},${(by - ny * 6).toFixed(2)}` }));
    for (const t of edgeText(doc, e)) g.appendChild(t);
    svg.appendChild(g);
  }
  for (const n of scene.nodes) {
    const l = n.cx - n.w / 2, t = n.cy - n.h / 2;
    if (n.isMark) {
      const g = E(doc, "g", { class: "kf-mark" }), inset = n.w * 0.27, iw = n.w - 2 * inset;
      g.appendChild(E(doc, "rect", { class: "kf-shape kf-mark-o", x: l, y: t, width: n.w, height: n.h, rx: n.w * 0.32 }));
      g.appendChild(E(doc, "rect", { class: "kf-shape kf-mark-i", x: l + inset, y: t + inset, width: iw, height: iw, rx: iw * 0.32 }));
      svg.appendChild(g); continue;
    }
    const lit = n.id === scene.litId, g = E(doc, "g", { class: "kf-node" + (lit ? " lit" : "") });
    g.appendChild(E(doc, "rect", { class: `kf-shape ${lit ? "lit" : "plain"}`, x: l, y: t, width: n.w, height: n.h, rx: n.r }));
    for (const tx of nodeTexts(doc, n, lit, lit)) g.appendChild(tx);
    svg.appendChild(g);
  }
  svg._figW = scene.w; return svg;
}
