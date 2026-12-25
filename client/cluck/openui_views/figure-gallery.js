// figure-gallery.js — mounts the drawings Tony picked. State and Flowchart: the app's own drawers (kind-state.js, kind-flow.js)
// with the case text of tests/fixtures/kind-mock/cases.mjs; Wardley: figstyle.js parts. tests/figure-gallery.probe.mjs lays each over its reference.
import { figure, label, edge, bead, countAmber } from "./figstyle.js";
import drawState from "./kind-state.js";
import drawFlow from "./kind-flow.js";

const doc = document;
const DRAW = { state: drawState, flowchart: drawFlow };
const PART = { label, edge, bead };

function buildElement(spec) {
  const part = PART[spec.type];
  if (!part) throw new Error(`unknown fixture element: ${String(spec.type)}`);
  return part(doc, spec);
}

async function buildFixture(fixture, fonts) {
  let built;
  if (fixture.data) {
    const svg = await DRAW[fixture.data.kind]({ ...fixture.data }, { ownerDocument: doc, __kfFonts: fonts }, []);
    if (!svg) throw new Error(`${fixture.id}: the drawer gave no drawing`);
    const { width, height } = svg.viewBox.baseVal;
    built = figure(doc, { id: fixture.id, vbW: width, vbH: height, svg });
    built.fig.setAttribute("role", "img");   // the drawer hides its svg from screen readers
    built.fig.setAttribute("aria-label", fixture.alt);
  } else {
    built = figure(doc, { id: fixture.id, title: fixture.alt, vbW: fixture.vbW, vbH: fixture.vbH, children: fixture.elements.map(buildElement) });
  }
  // one amber mark per figure; a drawer figure at rest has nothing picked, so it has none (its reference has none)
  const amber = countAmber(built.svg) + built.svg.querySelectorAll('[fill="var(--fig2-acc)"]').length;
  const want = fixture.data ? 0 : 1;
  if (amber !== want) throw new Error(`${fixture.id}: expected ${want} amber marks, got ${amber}`);
  built.card.setAttribute("data-amber", String(amber));
  return built.card;
}

const host = doc.getElementById("figures");
const data = doc.getElementById("fig-fixtures");
if (!host || !data) throw new Error("gallery host or fixture data missing");

const fonts = doc.fonts.load('530 1rem "Space Grotesk"');
for (const fixture of JSON.parse(data.textContent).figures) {
  const item = doc.createElement("section");
  item.setAttribute("class", "fig2-gallery-item");
  const caption = doc.createElement("h2");
  caption.setAttribute("class", "fig2-gallery-caption");
  caption.textContent = fixture.title;
  const about = doc.createElement("p");
  about.setAttribute("class", "fig2-gallery-lede");
  about.textContent = fixture.alt;
  item.append(caption, about, await buildFixture(fixture, fonts));
  host.append(item);
}

await doc.fonts.ready;
doc.documentElement.dataset.ready = "1";
