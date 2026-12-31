// figure-gallery.js — mounts the hand-written A7 figure fixtures through figstyle.js.
import { figure, label, node, edge, diamond, countAmber } from "./figstyle.js";

const doc = document;

function buildElement(spec) {
  switch (spec.type) {
    case "label": return label(doc, spec);
    case "node": return node(doc, spec);
    case "edge": return edge(doc, spec);
    case "diamond": return diamond(doc, spec);
    default: throw new Error(`unknown fixture element: ${String(spec.type)}`);
  }
}

function buildFixture(fixture) {
  const children = (fixture.elements || []).map(buildElement);
  const built = figure(doc, {
    id: fixture.id,
    title: fixture.title,
    vbW: fixture.vbW,
    vbH: fixture.vbH,
    children,
  });
  const amber = countAmber(built.svg);
  if (amber !== 1) throw new Error(`${fixture.id}: expected one amber mark, got ${amber}`);
  built.card.setAttribute("data-amber", String(amber));
  return built.card;
}

const host = doc.getElementById("figures");
const data = doc.getElementById("fig-fixtures");
if (!host || !data) throw new Error("gallery host or fixture data missing");

const fixtures = JSON.parse(data.textContent || "{}").figures || [];
for (const fixture of fixtures) {
  const item = doc.createElement("section");
  item.setAttribute("class", "fig2-gallery-item");
  const caption = doc.createElement("h2");
  caption.setAttribute("class", "fig2-gallery-caption");
  caption.textContent = fixture.title;
  item.append(caption, buildFixture(fixture));
  host.append(item);
}

document.fonts.ready.then(() => {
  document.documentElement.dataset.ready = "1";
});
