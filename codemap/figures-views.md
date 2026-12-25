---
name: codemap-figures-views
description: What Cluck draws (graph.js figures, draw-in, figcheck, the figure language prototype) and the OpenUI Lang view renderer (views.js + shared/openui registry), with edges, blast radius and tests.
type: codemap-area
status: active
verified: 2026-12-01 @ 7884d04
aliases: [figures, graph.js, drawin, figcheck, OpenUI views, views.js, registry.json, library.json, figure language]
up: ../CODEMAP.md
---

> **Follow the pointers.** One-line answers here are summaries. For anything you will change, open the linked record first: reading beats guessing from assumptions.

# figures-views: figures and reply views

Purpose: the client half of what Cluck renders: graph blocks drawn as SVG (graph.js), checked (figcheck.js), drawn in (drawin.js), and ```openui fences rendered by views.js from shared/openui/.
Non-goals: no parsing / gating / leak checks of replies (oui.py + views_gate.py in [server](server.md)); no reply stream or cache ([cluck](cluck.md)); no new reply format (OpenUI Lang only).

## Files

| path | owns | open when you touch |
|---|---|---|
| `client/cluck/figures/graph.js` | SVG renderer of graph blocks, `Graph.render(el, block)`: JSON prep, marks (surface, incline, poly), scene pre-pass (surfacesOf), label layout (mount, drawMarks), cartesian, circuit, network. Writes `data-tier` (FIG-DRAW-IN tier 0 frame, 1 shape, 2 detail), never the semantic `ly1/ly2/ly3` layer. Has a CODEMAP header. | a figure looks wrong: a mark, axis, circuit, network or label placement |
| `client/cluck/figures/drawin.js` | FIG-DRAW-IN: pen-trace draw-in of a FRESH Cluck reply figure, `drawIn(root, { fresh }) -> { total, cancel }`: tiers 0 -> 3, timing rules, focus pull blur; pure `orderTier` + `timelineOf`; one figure animates once (`data-drawn`); reduced motion, hidden page, Steps anchor and the static `<img>` never animate; >60 marks = one fade. Fresh Diagram svgs (lazy) use the v6 mock DOM-order/word-tspan draw (spur-in/spur-draw, 700/500/380 ms, no blur), skip top-level `<defs>` in `diagramMotion` (pattern defs cost no step), leave a final-DOM-clean restore, and get the pending-host fresh mark when the svg is still on its way. | a reply figure draws in wrong or must not animate; the tier table |
| `client/cluck/figures/figcheck.js` | Figure invariants: checks a drawn figure and picks auto hues (`globalThis.FigCheck`). | figure rules, auto colours |
| `client/cluck/figure_language/layout-core.mjs` | The streamed, constraint-checked figure language (prototype): parseStatement, createSession (DAG of points + shapes), overlap findings + push vectors, Layer/Union, ghosts, sceneSummary for the LLM, layoutView (labels). Plain ESM, no DOM. Has a CODEMAP header; § list in [files/layout-core.mjs.md](files/layout-core.mjs.md). | layout engine, figure placement rules, a parse or overlap finding, label placement |
| `client/cluck/figure_language/layout-docs.mjs` | The figure language's LLM docs (progressive disclosure) + the built-in scenes of the Figure Lab mockup. | figure language docs or lab scenes |
| `client/cluck/figures/formula-figs.js` | Small pictures for formula-sheet rows (`FormulaFigs`). | formula sheet figures |
| `client/cluck/openui_views/views.js` | OpenUI Lang renderer in the browser: register / render / stream / mountView, class Session (per-statement paint + error boundary), drawGraph, drawGeometry, components View Head Text Table Graph Geometry Diagram Callout Answer Steps Hints Predict Reveal Doodle; mutable `diagram` hook map (async/lazy kind modules keep alt until drawn); a drawn Diagram loads `client/vendor/fonts/v6-diagram.css` once (300 ms cap) and runs `drawIn` for a pending fresh host. Has a CODEMAP header. | a Cluck reply view renders wrong; add or change a view component |
| `client/cluck/openui_views/views-lib.js` | Component list of the stem view library (from shared/openui/library.json). | add a view component |
| `client/cluck/openui_views/views.css` | Styles of the views. Mermaid kind marks read the locked `--fig2-*` tokens (mirrored in app.css from figstyle.css) and `.kf-svg` strokes scale with root text; old figures stay non-scaling. | view look |
| `client/cluck/openui_views/kind-layout.js` | Deterministic shared layout for Mermaid flowchart/state data (flowchart <=6 nodes, state <=6 plain + start/end marks): node sizing, Flowchart column-constraint placement (unary children centred, diamond first child below and others off side corners), orthogonal routing with all legs >=20 and side/back lanes, wrapped label fitting, every width measured at the picked weight (`measureText`, geometricPrecision) so nothing moves when picked, the word of a line nearest to its own line and beside the long leg of a back line, soft paths and open arrow heads, a repair pass only for a drawing that cuts a word or has side lines nearer than 12, crossing or starting in an arrow head (`isFaulty` -> `repair`: every side and order of the side lines, lanes 14 apart, ports 8 above/below, figure moved sideways for a long label, names 18 down to 15, else null), a graph that still has none gets `roomier` (`ROOMY` list, `more` in `place`: 16-18 names, rows split when too wide, wider row gaps, `routeAnySide` = lines take any side of a box, word lines 23 apart; old drawings never reach it), last `mendWords` re-places only a line word that reads wrong (not beside its own line, far from a back line's long leg), sets two-line words 22 apart, then moves a word at `wordFault` (another line's word in the same row under 32 apart, a row not nearer its own wire than any other, more than 24 from its line; no free place = it stays; same rules in `measureGeometry`), a very last `roomier` try breaks line words into rows 70 wide (`WRAP`), one pattern def, `pickTwo` first/second (id then unique label), shortest-way `wayEdges` (tie = earlier arrow, reverse fallback) and `treePathEdges`. Holds once for all 4 kinds: word weights `WQ` 530 / `WN` 620 / `WP` 700, box corner `CORNER` 14 (no pill), code words like grade() in Geist Mono, the halo writer (`nameWords`) and `lineWord`. | flow/state layout, edge routing, label fit, emphasis pairs/way |
| `client/cluck/openui_views/kind-flow.js` | Flowchart TD SVG renderer, Dec 23 mock look: ref frame for the 4-node diamond branch/join shape, else general layout; boxes/diamond rx14 fill --fig2-box (no border), Space Grotesk names, 2-wide soft wires with open arrow heads, one amber first, patterned second, white way edges; returns SVG or null for alt fallback. Loaded lazily by views.js. | flowchart marks/shapes |
| `client/cluck/openui_views/kind-state.js` | State diagram SVG renderer, Dec 23 mock look: start ring r6.1 on panel disc r12 and end ring r13, boxes rx14, ref frame for the 4-state branch shape else general layout (up to 8 nodes incl. marks); same amber/pattern/way rules; returns SVG or null. Loaded lazily by views.js. | state marks |
| `client/cluck/openui_views/kind-seq.js` | Sequence diagram SVG renderer, Dec 23 mock look: named actor boxes (corner 14), dotted life lines cut with a 4.3-unit gap each side around crossing words, ordered messages with open arrow heads, dashed 8 8 replies, whole words only (`columns`: boxes 116 or as wide as their longest word, gaps grow for a long message word, else it stands over the cut life line, 18 down to 15, then short boxes under 116 but not under 72, else null), one amber first, olive-patterned second with `--fig2-two-w` words, white way messages; returns SVG or null. Loaded lazily by views.js. | sequence marks/order |
| `client/cluck/openui_views/kind-pie.js` | Pie diagram SVG renderer, Dec 23 mock look, works without colour: ring left, legend right ([pattern] name, number); each part its own mark x size x turn (`LOOKS`, parts that touch always another mark) in warm greys; rest = no accent, first name solid amber with its number in the hole, second name its own marks in olive; all gaps of a pie equal; "%" only when the given values add up to 100; names 18 down to 15, then the legend under the ring; pattern ids new for each drawing (`newId`); returns SVG or null. Loaded lazily by views.js. | pie marks/labels/gaps/emphasis |
| `client/cluck/openui_views/kind-time.js` | Timeline diagram SVG renderer, Dec 23 mock look: one track of 5 thin lines top to bottom, reach of a loop = time of the gap (112 units = longest gap; labels that are not all years in rising order = equal loops), ring per stop, year + name + details at the right, "n years" per gap (under 9 stops, no year 0); a label too wide for its column stands above the name; one amber stop, two = patterned second and the time between them as one text, three or more = the first; returns SVG or null. Loaded lazily by views.js. | timeline track/loops/labels/emphasis |
| `client/cluck/openui_views/kind-mind.js` | Mindmap diagram SVG renderer, Dec 23 mock look: named boxes (corner 14) for root/branches, bare leaf words (box only when first/second), curved connectors, ref frame for a 2x2 tree, root only = one box, else the fan (root, branch column, leaf column; lines only between columns; a column gets at least its longest word, and when three columns can not hold them the leaves go under their branch with a corner line); deeper than `MAX_LEVELS` 3 = null, alt text, one amber first, patterned second, white tree-path way; returns SVG or null. Loaded lazily by views.js. | mindmap tree/fills/labels/emphasis |
| `client/cluck/openui_views/figstyle.css` | A7 figure style base (FIG_STYLE_V2, unwired): card, 3-part rem drop-shadow, tone and layer classes for the new figures; bead, chain / drop line and mock text (`.fig2-dia`, Space Grotesk) of the Wardley drawing; rem only. Declares the Dec 23 `--fig2-line`, `--fig2-box`, `--fig2-two`, `--fig2-two-d`, `--fig2-two-w` token values mirrored in `client/answer/drill_core/app.css`. | new figure look (A8/A9 wire it); a locked fig2 token value |
| `client/cluck/openui_views/figstyle.js` | A7 figure style base: 20 viewBox units = 1rem, unitless SVG type and stroke sizes (guide 1.875u, connector 3.125u, lit 3.75u, Wardley chain 2u and dotted drop 1u), `bead()`, `label({ face: "diagram", rotate })`, roles and layers; each coloured mark group / standalone label carries `data-role="tone=… layer=…"` in the drawn SVG. | new figure strokes, type, roles |
| `client/cluck/openui_views/figure-gallery.html` | Standalone gallery of the drawings Tony picked (opened directly, not linked from the app): State and Flowchart = case text + parsed data of `State-rest` / `Flowchart-rest` in tests/fixtures/kind-mock/cases.mjs, Wardley map = figstyle parts in viewBox units (no px). `<body class="fig2">` carries the `--fig2-k` page background; dark color-scheme + Dark Reader lock in `<head>`. | the drawings Tony judges |
| `client/cluck/openui_views/figure-gallery.js` | Mounts the gallery: State and Flowchart through kind-state.js / kind-flow.js, Wardley through figstyle.js; checks the amber count (Wardley 1, a drawing at rest 0). Test: tests/figure-gallery.probe.mjs (0 wrong pixels against the references at 390 and 1280; reference of Wardley = tests/fixtures/gallery-mock/ref-Wardley.svg; `--fault state|flowchart|wardley`). | change the gallery drawings |
| `shared/openui/` | OpenUI view registry (registry.json, the source), library.json (generated), checkers.json, prompts. `Steps` takes an optional anchor figure plus optional per-step `Step.fig` figures (Graph/Geometry/Doodle; 0/1/several figures allowed, behind `FIG_DIAGRAM` default off). `Diagram` holds an empty source, checked alt, resolved emphasis and parsed JSON data (FIG_DIAGRAM gate; page hook `diagram[kind](data, host)`; ids are server-made `n0, n1...`). | view components |
| `client/labs/views_demo/` | The views demo only (views-demo*). Old prototype pages are in `archive/try/`. | views demo |

### Diagram outgoing data shape (`FIG_DIAGRAM=1`)

Ids are `n0, n1, ...` in first-use order (state `[*]` start/end included); model ids and raw emphasis never leave. `emphasis` resolves to those ids for id-bearing kinds (or the unique checked label for pie/timeline/mindmap), else `null`; a leaky or unknown raw word gives `null` and the Diagram stays. A flowchart branch reads `data.nodes[].id`, `data.edges[].from/to` and `emphasis`.

```json
flowchart: {"ok":true,"v":1,"kind":"flowchart","dir":"TB","nodes":[{"id":"n0","label":"Start","shape":"rect"},{"id":"n1","label":"End","shape":"rect"}],"edges":[{"from":"n0","to":"n1","label":"","style":"solid","arrow":true}]}
state: {"ok":true,"v":1,"kind":"state","nodes":[{"id":"n0","label":"","type":"start"},{"id":"n1","label":"Idle","type":"plain"},{"id":"n2","label":"","type":"end"}],"edges":[{"from":"n0","to":"n1","label":""},{"from":"n1","to":"n2","label":""}]}
sequence: {"ok":true,"v":1,"kind":"sequence","actors":[{"id":"n0","label":"Alice"},{"id":"n1","label":"Bob"}],"messages":[{"from":"n0","to":"n1","text":"Hi","type":"solid"}]}
pie: {"ok":true,"v":1,"kind":"pie","title":"Pets","slices":[{"label":"Dogs","value":3},{"label":"Cats","value":2}]}
timeline: {"ok":true,"v":1,"kind":"timeline","title":"History","periods":[{"label":"2020","events":["Alpha"]}]}
mindmap: {"ok":true,"v":1,"kind":"mindmap","root":{"label":"Root","children":[{"label":"Branch","children":[]}]}}
```

graph.js sections (`grep -n '== §name ==' client/cluck/figures/graph.js`): §json-prep (numify, fnOf, prepMark, norm) · §marks (the S table: surface, incline, poly, seg, arc, circle, dim, rope; LAYER) · §scene-model (surfacesOf, inclines, forces) · §layout (mount, drawMarks, axisMinOf: label overlap / clip) · §axis-cross (crossesOf, crossPlan) · §figcheck (figModel, figFindings) · §degrade (degrade, figReport, niceStep, ticks) · §cartesian (cartesian, bars) · §circuit (circuitLayout, place, gateBody, pinStop, circuit) · §network (networkLayout, network) · §entry (prep, render).

views.js sections (`grep -n '== §name ==' client/cluck/openui_views/views.js`): §dom-helpers (register, h, fill, rich, icon, button; no innerHTML) · §statements (splitStatements, rootIds, capError) · §session (Session, mountView, render, stream; Reveal patch merge) · §figure-marks (graphModel, drawGraph, geoModel, drawGeometry, sample, chips, table) · §l0 (View, Head, Text, Legend, Table with Tug / Flip fallbacks, Graph, Geometry) · §l1 (Callout, Answer) · §steps (litMarks, sayMap, texHue, texNode, Steps) · §hints · §predict-reveal · §doodle.

## Entry points
- `Graph.render(el, block)` (graph.js §entry); `drawIn(root, { fresh })` (drawin.js); `FigCheck.*` (figcheck.js).
- views.js `mountView` / `render` / `stream` (§session); `createSession` (layout-core.mjs §session).

## Edges out
- graph.js -[calls]-> figcheck.js:FigCheck | figModel / figFindings; FigCheck.qmark is set by app.js from texfix.mjs
- graph.js -[calls]-> telemetry.js:stemT | §degrade figReport
- graph.js -[writes]-> DOM svg data-tier | read by drawin.js
- drawin.js -[reads]-> DOM svg data-tier, data-drawn
- views.js -[calls]-> openui-lang.mjs:createParser, mergeStatements | client/vendor (vendored lang-core)
- views.js -[calls]-> texfix.mjs, figcheck.js, views-lib.js | imports
- views-lib.js -[reads]-> shared/openui/library.json | JSON import
- layout-core.mjs -[calls]-> client/cluck/figures/figcheck.js | the only import (SAT/MTV collide, contactGap, autoHues); layout-docs.mjs is data (generated by tools/client_generators/gen_figure_docs.mjs, read by tests), not imported here
- tools/client_generators/gen_views.py -[writes]-> shared/openui/library.json, shared/openui/prompt/*.md, shared/openui/checkers.json, SCHEMA.md views block | from registry.json; it does NOT write views-lib.js — edit the registry, never the JSON

## Edges in (top cross-area; full list: `grep -rn -- "-> views.js" codemap/`)
- cluck.js -[calls]-> views.js (dynamic import), drawin.js (import), graph.js:Graph.render
- app.js -[calls]-> graph.js:Graph.render | question figures; repair.js, welcome.js -[calls]-> graph.js:Graph.tex | ladder math only (not render)
- app.js -[calls]-> formula-figs.js:FormulaFigs, figcheck.js:FigCheck
- minicluck.js -[calls]-> views.js | dynamic import (lab page only)
- views_gate.py -[reads]-> shared/openui/registry.json, shared/openui/library.json | the server gate's registry() opens both; oui.py gets the compiled schema from it, it does not read these files ([server](server.md))
- oui.py -[mirrors]-> openui-lang.mjs | Python port of lang-core 1.0.2
- index.html -[loads]-> figcheck.js (module), graph.js, formula-figs.js; modulepreload views.js, drawin.js

## Tests
- Closest PW: tests/views.pw.mjs, tests/views-static.pw.mjs, tests/views-oui.pw.mjs (real serve.py + fake Claude), tests/livefig.pw.mjs, tests/axis-cross.pw.mjs, tests/geomarks.pw.mjs, tests/layers.pw.mjs, tests/figstream.pw.mjs, tests/kind-flow.pw.mjs, tests/kind-seq.pw.mjs, tests/kind-time.pw.mjs, tests/kind-pixel.pw.mjs (git mv from kind-pixel.check.mjs; 35 flat refs + 10 Pie + 9 Timeline, a ref without a case or a case without a ref is red, number of refs pinned per kind, mock fonts fixture vs real gate/views path at root 16/32, token mirror check, 10 planted faults, `--onepx`, self mode), tests/kind-draw.pw.mjs (real cluck.js fresh draw-in, cleanup, old timing, lazy fonts), tests/kind-plain.pw.mjs (100 plain Flowcharts + 100 plain States, fixed list: 95+ drawn each, every drawing clean, 6 planted faults), tests/kind-touch.smoke.mjs (pie: parts that touch never look the same, equal gaps, space between marks with two pinned exceptions, two pies on one page, hard samples at 390 and 1280, 4 planted faults). kind-flow/kind-seq/kind-time also cover the step-6 hard samples, same-length word mutations, the AC6 way checks and `measureRules` (tests/fixtures/kind-mock/geometry.mjs: corner, halo, brightness, code font, overlaps, with planted faults). Smokes: fig-drawin, figcard.
- Closest unit: tests/figcheck.test.mjs, tests/scene.test.mjs, tests/layout-core.test.mjs, tests/views.test.mjs, tests/views-render.test.mjs, tests/formula-figs.test.mjs, tests/openui.test.mjs, tests/layers.test.mjs, tests/test_diagram_gate.py.
- Harness/Seam: figcheck / layout-core / drawin orderTier + timelineOf = pure node; views.js unit tests run on tests/views-dom.mjs (a tiny fake DOM, exactly the calls views.js makes); graph.js is reached by PW (axis-cross, geomarks, layers) and tests/livefig.test.mjs.
- Mermaid 13 parser proof: `node tools/mermaid-parser-proof.mjs` (pinned mermaid 13.0.0 + esbuild 0.25.10 test-only in tests/package.json): imports the six `@mermaid-js/diagram-{flowchart,sequence,state,mindmap,timeline,pie}/language` parser exports in Node with no window/document, parses one fixture each, prints raw + gzip bytes per parser and all six together, and exits 1 if any renderer path enters the dependency graph.
- Relative-size CI gate: `tests/figure-relative.probe.mjs` (job `figure-relative`, a need of `all`): greps views.js/views.css/figstyle/kind-*.js figure sources for px or bare pixel constants and rejects `vector-effect` in kind-*.js; renders tests/fixtures/figure-relative.json through a local serve.py build at 200% root font and asserts a diagram label height growth >= 1.9 at 1280 and 390; kind-flow/seq/time also assert locked colours and screen line-width growth >= 1.9 at 390 + 1280. Existing Geometry/Graph/Doodle are allow-listed with TODO TQ-453EB3 in tests/fixtures/figure-relative.allowlist.json; a new failing figure is red.
- NOT COVERED: layout-core.mjs in a page (no importer outside tests and the docs generator).

## Invariants
- figcheck never mutates its input (tests/INVARIANTS.md I12).
- Figures use palette hues + 3 shade layers only; auto-hue never green / red (CLAUDE.md figure amendment).
- library.json is generated from registry.json (views-lib.js header).
- `Step.fig` and Steps with 0/1/several figures are schema/prompt only here; `FIG_DIAGRAM` gates runtime (default off). Plan: brain:projects/calc/_files/mailbox-p1p2/r3-verdict-card-comments/plans/r3-a8-plan.md §6.
- A figure animates once; reduced motion never animates (drawin.js).
- No live widget/visual codegen: students never trigger it; live LLM output is data only from the loaded kits, gaps only (brain:projects/calc/topics/stem-stuff-invariants.md §1).

## Change checklist
- Component in registry.json -> rerun tools/client_generators/gen_views.py (library.json + prompts + checkers + SCHEMA block; views-lib.js is hand-kept), views.js component, oui.py / views_gate.py schema -> tests/views.test.mjs + tests/test_views_gate.py.
- Graph block field -> graph.js §json-prep, SCHEMA.md "graph blocks", banks using it, serve.py livefig -> tests/livefig.test.mjs + tests/test_livefig.py.
- `data-tier` values -> graph.js writers, drawin.js tier table, views.js drawGraph / drawGeometry -> fig-drawin smoke.
- figcheck rules or auto hues -> graph.js, views.js, layout-core.mjs -> tests/figcheck.test.mjs + tests/scene.test.mjs.
- Vendored openui-lang.mjs version -> oui.py port -> tests/openui-canon.mjs (1.0 conformance over the vendored lang-core) + tests/test_oui.py.

## Traps
- A layout-core.mjs change shows nowhere in the app -> it is a prototype no page loads -> test via tests/layout-core.test.mjs and labs.
- `FigCheck` undefined in graph.js -> figcheck.js (module) moved after graph.js (defer) in index.html -> keep figcheck.js first.
- library.json edit lost -> it is generated -> edit shared/openui/registry.json and rerun gen_views.py.

## Why
- OpenUI Lang = the one render standard — not a competing 15th format: Why -> brain:projects/calc/topics/openui-render-arch-plan-2026-10-18.md (2026-10-18) [accepted]
- Palette hues + 3 layers, auto-hue — hue = meaning, shade = importance, 3 steps only: Why -> CLAUDE.md "Figure amendment" (2026-11-01) [accepted]
- Steps with an optional anchor figure, optional per-step `Step.fig` figures, and lit parts — per-step diagrams, Prev/Next; nestable schema/prompt behind `FIG_DIAGRAM`: Why -> CLAUDE.md "Stepper amendment" (2026-11-08) · brain:projects/calc/_files/mailbox-p1p2/r3-verdict-card-comments/plans/r3-a8-plan.md §6 [accepted]
- FIG-DRAW-IN pen trace + focus pull: Why -> #751 (2026-11-26), #788 (2026-11-29) [accepted]
- Figure error rubric — first-hit levels PRESENT..LEAK, stream OpenUI Lang not JSON: Why -> brain:projects/calc/topics/figure-rubric.md (2026-11-01) [accepted]
- layout-core.mjs kept as an unwired prototype: Why -> (unrecorded)
